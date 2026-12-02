import {
    App,
    Editor,
    MarkdownView,
    Notice,
    Plugin,
    PluginSettingTab,
    Setting,
    TextComponent,
  } from "obsidian";
  import {
    addTerm,
    applyTagRules,
    backlinkMessage,
    exclusionMessage,
    filterTaggableTerms,
    isExcludedTerm,
    listTaggableTerms,
    normalizeTerm,
    removeTerm,
    resolveLinkTarget,
    sanitizeTermList,
    type TagTerm,
  } from "./tag-manager";
  
  /** ---------------- Settings ---------------- */
  interface AutoLinkSettings {
    enabled: boolean;
    triggerChars: string; // characters that count as "end of word"
    ignoreCodeBlocks: boolean;
    ignoreInlineCode: boolean;
    caseSensitive: boolean; // match behavior; inserted title still uses canonical note title
    linkNonExisting: boolean; // include existing [[placeholder]] links in auto-linking
    maxWordsToCheck: number; // maximum number of words to check for matches
    excludedTerms: string[]; // words and phrases that must never be auto-linked
    extraTerms: string[]; // backlinks to add even when no note has that name
  }
  
  const DEFAULT_SETTINGS: AutoLinkSettings = {
    enabled: true,
    triggerChars: " \t\n.,;:!?)]}\"'`",
    ignoreCodeBlocks: true,
    ignoreInlineCode: true,
    caseSensitive: false,
    linkNonExisting: true, // Default to creating links for non-existing notes
    maxWordsToCheck: 3, // Check up to 3 words for matches
    excludedTerms: [],
    extraTerms: [],
  };

  // Debug flag - set to true for development testing
  const DEBUG = true;
  
  /** ---------------- Plugin ---------------- */
  export default class AutoLinkPlugin extends Plugin {
    settings: AutoLinkSettings;
  
    /** Map from normalized key -> canonical note title */
    private titleIndex: Map<string, string> = new Map();
  
    /** Debounce timer for index rebuilds */
    private indexTimer: number | null = null;
  
    async onload() {
      await this.loadSettings();
  
      // Build first index
      await this.rebuildIndex();
  
      // Rebuild when files change (create/rename/delete/metadata changes)
      this.registerEvent(this.app.vault.on("create", this.scheduleIndexRebuild));
      this.registerEvent(this.app.vault.on("rename", this.scheduleIndexRebuild));
      this.registerEvent(this.app.vault.on("delete", this.scheduleIndexRebuild));
      this.registerEvent(this.app.metadataCache.on("resolved", this.scheduleIndexRebuild));
      this.registerEvent(this.app.metadataCache.on("changed", this.scheduleIndexRebuild));
  
      // Listen for editor changes
      this.registerEvent(
        this.app.workspace.on("editor-change", (editor: Editor, view: MarkdownView) => {
          if (DEBUG) console.log('AutoLink: Editor change event fired!');
          if (!this.settings.enabled) {
            if (DEBUG) console.log('AutoLink: Plugin disabled, skipping');
            return;
          }
          if (!view || !(view instanceof MarkdownView)) {
            if (DEBUG) console.log('AutoLink: Not in markdown view, skipping');
            return;
          }
          if (DEBUG) console.log('AutoLink: Editor change detected, checking for auto-link...');
          this.maybeAutolink(editor, view);
        })
      );
  
      // Settings tab
      this.addSettingTab(new AutoLinkSettingTab(this.app, this));
    }
  
    onunload() {
      // nothing special
    }
  
    private scheduleIndexRebuild = () => {
      if (this.indexTimer) window.clearTimeout(this.indexTimer);
      this.indexTimer = window.setTimeout(() => {
        this.rebuildIndex();
        this.indexTimer = null;
      }, 300);
    };
  
    private async rebuildIndex() {
      if (DEBUG) console.log('AutoLink: Rebuilding index...');
      const files = this.app.vault.getMarkdownFiles();
      const newIndex: Map<string, string> = new Map();

      const normalize = (s: string) => normalizeTerm(s, this.settings.caseSensitive);

      for (const file of files) {
        const title = file.basename; // canonical title
        newIndex.set(normalize(title), title);
        if (DEBUG) console.log(`AutoLink: Added title "${title}" -> "${normalize(title)}"`);

        // include aliases from frontmatter
        const cache = this.app.metadataCache.getFileCache(file);
        const fm = cache?.frontmatter;
        const aliases = fm?.aliases;
        if (aliases) {
          if (Array.isArray(aliases)) {
            for (const a of aliases) {
              if (typeof a === "string" && a.trim().length) {
                newIndex.set(normalize(a.trim()), title);
                if (DEBUG) console.log(`AutoLink: Added alias "${a.trim()}" -> "${title}"`);
              }
            }
          } else if (typeof aliases === "string" && aliases.trim().length) {
            newIndex.set(normalize(aliases.trim()), title);
            if (DEBUG) console.log(`AutoLink: Added alias "${aliases.trim()}" -> "${title}"`);
          }
        }

        // Scan file content for existing [[placeholder]] links
        if (this.settings.linkNonExisting) {
          const content = await this.app.vault.read(file);
          const linkMatches = content.match(/\[\[([^\]]+)\]\]/g);
          if (linkMatches) {
            for (const match of linkMatches) {
              const linkText = match.slice(2, -2); // Remove [[ and ]]
              // Only add if it's not already in the index (i.e., it's a placeholder)
              const normalizedLink = normalize(linkText);
              if (!newIndex.has(normalizedLink)) {
                newIndex.set(normalizedLink, linkText);
                if (DEBUG) console.log(`AutoLink: Added placeholder "${linkText}" -> "${normalizedLink}"`);
              }
            }
          }
        }
      }

      // Apply exclusions after the vault scan so a leftover [[get]] cannot
      // put that word back into the set of words that can be tagged.
      this.titleIndex = applyTagRules(
        newIndex,
        this.settings.extraTerms,
        this.settings.excludedTerms,
        this.settings.caseSensitive
      );
      if (DEBUG) console.log(`AutoLink: Index rebuilt with ${this.titleIndex.size} entries`);
    }

    getTaggableTerms(): TagTerm[] {
      return listTaggableTerms(this.titleIndex);
    }

    async reloadTagIndex(): Promise<void> {
      await this.rebuildIndex();
    }
  
    private isWordChar(ch: string): boolean {
      // letters, numbers, underscore, hyphen, and space (for multi-word titles)
      return /[A-Za-z0-9_\- ]/.test(ch);
    }
  
    private inFencedCode(view: MarkdownView, lineNo: number, ch: number): boolean {
      if (!this.settings.ignoreCodeBlocks) return false;
      // lightweight check: count fenced code markers ``` before cursor; odd means "inside"
      // (This is a heuristic; Obsidian's parser is more nuanced.)
      const doc = view.editor.getValue();
      let count = 0;
      const upto = view.editor.posToOffset({ line: lineNo, ch });
      const regex = /^```/gm;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(doc)) && m.index < upto) count++;
      return count % 2 === 1;
    }
  
    private inInlineCode(editor: Editor, lineNo: number, ch: number): boolean {
      if (!this.settings.ignoreInlineCode) return false;
      const line = editor.getLine(lineNo);
      // Count backticks before ch; odd count = inside inline code span
      let ticks = 0;
      for (let i = 0; i < ch && i < line.length; i++) {
        if (line[i] === "`") ticks++;
      }
      return ticks % 2 === 1;
    }
  
    private wordAlreadyLinked(line: string, start: number, end: number): boolean {
      // Check if selection is already inside [[...]]
      // Look left for "[[" and right for "]]" with only word chars between
      const left = line.lastIndexOf("[[", start);
      const right = line.indexOf("]]", end);
      return left !== -1 && right !== -1 && left < start && right >= end;
    }
  
    private lastTypedTriggered(editor: Editor): boolean {
      // Return true if the last typed char is one of the trigger chars
      const cursor = editor.getCursor();
      const prev = { line: cursor.line, ch: Math.max(0, cursor.ch - 1) };
      const lastChar = editor.getRange(prev, cursor);
      const triggered = this.settings.triggerChars.includes(lastChar);
      if (DEBUG) console.log(`AutoLink: Last char "${lastChar}" (code: ${lastChar.charCodeAt(0)}) triggered: ${triggered}`);
      return triggered;
    }
  
    private maybeAutolink(editor: Editor, view: MarkdownView) {
      if (DEBUG) console.log('AutoLink: maybeAutolink called');
      if (!this.lastTypedTriggered(editor)) {
        if (DEBUG) console.log('AutoLink: Last typed did not trigger, returning');
        return;
      }
      if (DEBUG) console.log('AutoLink: Last typed triggered, proceeding...');

      const cursor = editor.getCursor();
      const lineText = editor.getLine(cursor.line);
      if (DEBUG) console.log(`AutoLink: Cursor at line ${cursor.line}, ch ${cursor.ch}, line text: "${lineText}"`);

      // Find the end position (just before the trigger character)
      let end = Math.max(0, cursor.ch - 1);
      
      // Find the start position by going back to find word boundaries
      let start = end;
      while (start > 0 && this.isWordChar(lineText[start - 1])) {
        start--;
      }

      // Extract the text before the cursor
      const textBeforeCursor = lineText.slice(0, end + 1);
      if (DEBUG) console.log(`AutoLink: Text before cursor: "${textBeforeCursor}"`);

      // Split into words and get the last N words
      const words = textBeforeCursor.split(/\s+/).filter(word => word.length > 0);
      const wordsToCheck = Math.min(this.settings.maxWordsToCheck, words.length);
      const lastWords = words.slice(-wordsToCheck);
      
      if (DEBUG) console.log(`AutoLink: Last ${wordsToCheck} words: [${lastWords.join(', ')}]`);

      // Check each phrase from longest to shortest
      for (let i = lastWords.length; i > 0; i--) {
        const phrase = lastWords.slice(-i).join(' ');
        const normalizedPhrase = normalizeTerm(phrase, this.settings.caseSensitive);
        
        if (DEBUG) console.log(`AutoLink: Checking phrase "${phrase}" (normalized: "${normalizedPhrase}")`);
        
        const canonical = resolveLinkTarget(
          phrase,
          this.titleIndex,
          this.settings.excludedTerms,
          this.settings.caseSensitive
        );
        if (!canonical) {
          if (DEBUG && isExcludedTerm(phrase, this.settings.excludedTerms, this.settings.caseSensitive)) {
            console.log(`AutoLink: Phrase "${phrase}" is excluded, skipping`);
          }
          continue;
        }

        if (DEBUG) console.log(`AutoLink: Found match! "${phrase}" -> "${canonical}"`);

        // Calculate the position of this phrase in the text
        const phraseStart = textBeforeCursor.lastIndexOf(phrase);
        const phraseEnd = phraseStart + phrase.length;

        // Skip if already inside [[...]] or code
        if (this.wordAlreadyLinked(lineText, phraseStart, phraseEnd)) {
          if (DEBUG) console.log(`AutoLink: Phrase "${phrase}" already linked, skipping`);
          continue;
        }
        if (this.inFencedCode(view, cursor.line, phraseStart)) {
          if (DEBUG) console.log(`AutoLink: Phrase "${phrase}" in fenced code, skipping`);
          continue;
        }
        if (this.inInlineCode(editor, cursor.line, phraseStart)) {
          if (DEBUG) console.log(`AutoLink: Phrase "${phrase}" in inline code, skipping`);
          continue;
        }

        // Replace the phrase with [[canonical]]
        editor.replaceRange(`[[${canonical}]] `,
          { line: cursor.line, ch: phraseStart },
          { line: cursor.line, ch: phraseEnd }
        );
        return; // Found a match, stop checking
      }
      
      if (DEBUG) console.log(`AutoLink: No matches found for any phrase`);
    }
  
    async loadSettings() {
      const data = await this.loadData();
      this.settings = Object.assign({}, DEFAULT_SETTINGS, data);
      const caseSensitive = this.settings.caseSensitive;
      this.settings.excludedTerms = sanitizeTermList(this.settings.excludedTerms, caseSensitive);
      this.settings.extraTerms = sanitizeTermList(this.settings.extraTerms, caseSensitive);
    }
  
    async saveSettings() {
      await this.saveData(this.settings);
    }
  }
  
  /** ---------------- Settings UI ---------------- */
  class AutoLinkSettingTab extends PluginSettingTab {
    plugin: AutoLinkPlugin;
  
    constructor(app: App, plugin: AutoLinkPlugin) {
      super(app, plugin);
      this.plugin = plugin;
    }
  
    display(): void {
      const { containerEl } = this;
      containerEl.empty();
  
      containerEl.createEl("h2", { text: "AutoLink Backlinks" });
  
      new Setting(containerEl)
        .setName("Enable auto-linking")
        .setDesc("Automatically wrap typed words in [[ ]] when they match existing note titles or aliases.")
        .addToggle(t =>
          t.setValue(this.plugin.settings.enabled)
            .onChange(async (v) => {
              this.plugin.settings.enabled = v;
              await this.plugin.saveSettings();
              new Notice(v ? "AutoLink enabled" : "AutoLink disabled", 1500);
            })
        );
  
      new Setting(containerEl)
        .setName("Trigger characters")
        .setDesc("Characters that signal the end of a word (space, punctuation, etc.).")
        .addText(t => {
          t.setPlaceholder(" \t\n.,;:!?)]}\"'`")
            .setValue(this.plugin.settings.triggerChars)
            .onChange(async (val) => {
              this.plugin.settings.triggerChars = val || DEFAULT_SETTINGS.triggerChars;
              await this.plugin.saveSettings();
            });
        });
  
      new Setting(containerEl)
        .setName("Ignore fenced code blocks (```)")
        .addToggle(t =>
          t.setValue(this.plugin.settings.ignoreCodeBlocks)
            .onChange(async (v) => {
              this.plugin.settings.ignoreCodeBlocks = v;
              await this.plugin.saveSettings();
            })
        );
  
      new Setting(containerEl)
        .setName("Ignore inline code (`backticks`)")
        .addToggle(t =>
          t.setValue(this.plugin.settings.ignoreInlineCode)
            .onChange(async (v) => {
              this.plugin.settings.ignoreInlineCode = v;
              await this.plugin.saveSettings();
            })
        );
  
      new Setting(containerEl)
        .setName("Case-sensitive matching")
        .setDesc("If off, typing 'relay' links to 'Relay' and vice versa.")
        .addToggle(t =>
          t.setValue(this.plugin.settings.caseSensitive)
            .onChange(async (v) => {
              this.plugin.settings.caseSensitive = v;
              this.plugin.settings.excludedTerms = sanitizeTermList(this.plugin.settings.excludedTerms, v);
              this.plugin.settings.extraTerms = sanitizeTermList(this.plugin.settings.extraTerms, v);
              await this.plugin.saveSettings();
              await this.plugin.reloadTagIndex();
              this.refreshTagLists();
            })
        );

      new Setting(containerEl)
        .setName("Include existing placeholder links")
        .setDesc("Also auto-link words that match existing [[placeholder]] links in your vault (useful for reusing placeholder concepts).")
        .addToggle(t =>
          t.setValue(this.plugin.settings.linkNonExisting)
            .onChange(async (v) => {
              this.plugin.settings.linkNonExisting = v;
              await this.plugin.saveSettings();
              await this.plugin.reloadTagIndex();
              this.refreshTagLists();
              new Notice(v ? "Will include existing placeholder links" : "Only links existing notes", 1500);
            })
        );

      new Setting(containerEl)
        .setName("Maximum words to check")
        .setDesc("How many words to check for matches (e.g., 3 = check 'Daily Notes Journal', 'Notes Journal', and 'Journal').")
        .addSlider(t =>
          t.setLimits(1, 5, 1)
            .setValue(this.plugin.settings.maxWordsToCheck)
            .setDynamicTooltip()
            .onChange(async (v) => {
              this.plugin.settings.maxWordsToCheck = v;
              await this.plugin.saveSettings();
              new Notice(`Will check up to ${v} words for matches`, 1500);
            })
        );

      this.renderTagManager(containerEl);
    }

    private excludeInput: TextComponent | null = null;
    private backlinkInput: TextComponent | null = null;
    private excludedListEl: HTMLElement | null = null;
    private extraListEl: HTMLElement | null = null;
    private indexedListEl: HTMLElement | null = null;
    private indexedCountEl: HTMLElement | null = null;
    private tagSearch = "";

    private renderTagManager(containerEl: HTMLElement): void {
      new Setting(containerEl)
        .setName("Tag manager")
        .setDesc("Choose which words become [[backlinks]]. Exclude a word such as \"get\" to stop it from being linked while you type. Add a backlink when a word should be linked even if no note has that name.")
        .setHeading();

      new Setting(containerEl)
        .setName("Exclude a word")
        .setDesc("Excluded words and phrases are never wrapped in [[ ]]. Paste a link such as [[get]] to exclude that word.")
        .addText((text) => {
          this.excludeInput = text;
          text.setPlaceholder("get");
          text.inputEl.addEventListener("keydown", (event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void this.commitExcluded(text.getValue());
          });
        })
        .addButton((button) =>
          button
            .setButtonText("Exclude")
            .setCta()
            .onClick(() => {
              void this.commitExcluded(this.excludeInput?.getValue() ?? "");
            })
        );

      this.excludedListEl = containerEl.createDiv({ cls: "autolink-tag-results" });

      new Setting(containerEl)
        .setName("Add a backlink")
        .setDesc("Always auto-link this word or phrase. Removing it here deletes only this extra entry, not a real note of the same name.")
        .addText((text) => {
          this.backlinkInput = text;
          text.setPlaceholder("machine learning");
          text.inputEl.addEventListener("keydown", (event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void this.commitBacklink(text.getValue());
          });
        })
        .addButton((button) =>
          button
            .setButtonText("Add")
            .setCta()
            .onClick(() => {
              void this.commitBacklink(this.backlinkInput?.getValue() ?? "");
            })
        );

      this.extraListEl = containerEl.createDiv({ cls: "autolink-tag-results" });

      new Setting(containerEl)
        .setName("Words that can be tagged")
        .setDesc("Notes, aliases, placeholders, and backlinks you added. Exclude a word to take it off this list.")
        .addText((text) => {
          text
            .setPlaceholder("Search")
            .setValue(this.tagSearch)
            .onChange((value) => {
              this.tagSearch = value;
              this.renderIndexedTerms();
            });
        });

      this.indexedCountEl = containerEl.createDiv({ cls: "autolink-tag-count" });
      this.indexedListEl = containerEl.createDiv({ cls: "autolink-tag-results" });
      this.refreshTagLists();
    }

    private refreshTagLists(): void {
      this.renderExcludedTerms();
      this.renderExtraTerms();
      this.renderIndexedTerms();
    }

    private renderExcludedTerms(): void {
      const list = this.excludedListEl;
      if (!list) return;
      list.empty();
      const terms = this.plugin.settings.excludedTerms;
      if (terms.length === 0) {
        list.createDiv({ cls: "setting-item-description", text: "No excluded words." });
        return;
      }
      for (const term of terms) {
        new Setting(list)
          .setClass("autolink-tag-row")
          .setName(term)
          .setDesc("Not tagged. Remove to allow it again.")
          .addButton((button) =>
            button
              .setButtonText("Remove")
              .setWarning()
              .onClick(() => {
                void this.restoreExcluded(term);
              })
          );
      }
    }

    private renderExtraTerms(): void {
      const list = this.extraListEl;
      if (!list) return;
      list.empty();
      const terms = this.plugin.settings.extraTerms;
      if (terms.length === 0) {
        list.createDiv({ cls: "setting-item-description", text: "No extra backlinks." });
        return;
      }
      for (const term of terms) {
        new Setting(list)
          .setClass("autolink-tag-row")
          .setName(term)
          .setDesc(`Links as [[${term}]]`)
          .addButton((button) =>
            button
              .setButtonText("Remove")
              .setWarning()
              .onClick(() => {
                void this.removeBacklink(term);
              })
          );
      }
    }

    private renderIndexedTerms(): void {
      const list = this.indexedListEl;
      const countEl = this.indexedCountEl;
      if (!list || !countEl) return;
      list.empty();
      const { matches, total } = filterTaggableTerms(this.plugin.getTaggableTerms(), this.tagSearch);
      if (total === 0) {
        countEl.setText(this.tagSearch.trim() ? "No matching words." : "Nothing can be tagged yet.");
        return;
      }
      const noun = total === 1 ? "word" : "words";
      countEl.setText(
        total > matches.length
          ? `Showing ${matches.length} of ${total} ${noun}. Search to narrow the list.`
          : `${total} ${noun} can be tagged.`
      );
      for (const term of matches) {
        const same = term.trigger.toLowerCase() === term.target.toLowerCase();
        new Setting(list)
          .setClass("autolink-tag-row")
          .setName(term.trigger)
          .setDesc(same ? `Links as [[${term.target}]]` : `Links to [[${term.target}]]`)
          .addButton((button) =>
            button.setButtonText("Exclude").onClick(() => {
              void this.commitExcluded(term.trigger);
            })
          );
      }
    }

    private async commitExcluded(raw: string): Promise<void> {
      const caseSensitive = this.plugin.settings.caseSensitive;
      const change = addTerm(this.plugin.settings.excludedTerms, raw, caseSensitive);
      new Notice(exclusionMessage(change), 1600);
      if (change.status !== "added") return;
      this.plugin.settings.excludedTerms = change.terms;
      this.plugin.settings.extraTerms = removeTerm(this.plugin.settings.extraTerms, change.term, caseSensitive);
      if (
        this.excludeInput &&
        normalizeTerm(this.excludeInput.getValue(), caseSensitive) === normalizeTerm(change.term, caseSensitive)
      ) {
        this.excludeInput.setValue("");
      }
      await this.persistTagLists();
    }

    private async restoreExcluded(term: string): Promise<void> {
      const caseSensitive = this.plugin.settings.caseSensitive;
      this.plugin.settings.excludedTerms = removeTerm(this.plugin.settings.excludedTerms, term, caseSensitive);
      new Notice(`"${term}" can be tagged again`, 1600);
      await this.persistTagLists();
    }

    private async commitBacklink(raw: string): Promise<void> {
      const caseSensitive = this.plugin.settings.caseSensitive;
      const change = addTerm(this.plugin.settings.extraTerms, raw, caseSensitive);
      new Notice(backlinkMessage(change), 1600);
      if (change.status !== "added") return;
      this.plugin.settings.extraTerms = change.terms;
      this.plugin.settings.excludedTerms = removeTerm(
        this.plugin.settings.excludedTerms,
        change.term,
        caseSensitive
      );
      this.backlinkInput?.setValue("");
      await this.persistTagLists();
    }

    private async removeBacklink(term: string): Promise<void> {
      const caseSensitive = this.plugin.settings.caseSensitive;
      this.plugin.settings.extraTerms = removeTerm(this.plugin.settings.extraTerms, term, caseSensitive);
      new Notice(`Removed backlink "${term}"`, 1600);
      await this.persistTagLists();
    }

    private async persistTagLists(): Promise<void> {
      await this.plugin.saveSettings();
      await this.plugin.reloadTagIndex();
      this.refreshTagLists();
    }
  }
  