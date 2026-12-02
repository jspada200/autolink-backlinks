# AutoLink Backlinks

A vibe coded Obsidian plugin that automatically wraps typed words in `[[ ]]` links as you type, creating seamless connections between your notes.

## ✨ Features

- **Smart Multi-Word Auto-Linking**: Checks the last N words for phrase matches (configurable)
- **Placeholder Links**: Auto-links words that match existing `[[placeholder]]` links in your vault
- **Intelligent Phrase Detection**: Finds longest matching phrases from your recent typing
- **Alias Recognition**: Links using note aliases defined in frontmatter
- **Code Block Awareness**: Ignores text inside code blocks and inline code
- **Configurable Triggers**: Customize which characters trigger auto-linking
- **Case Sensitivity**: Choose between case-sensitive or case-insensitive matching
- **Tag manager**: Exclude words you never want linked, add extra backlinks, and browse everything that can be tagged
- **Real-time Indexing**: Automatically updates when notes are created, renamed, or deleted

## 🚀 Quick Start

### Installation

#### Option 1: BRAT (recommended)

[BRAT](https://github.com/TfTHacker/obsidian42-brat) (Beta Reviewers Auto-update Tester) installs plugins straight from GitHub releases and keeps them up to date automatically.

1. Install **BRAT** from Settings → Community plugins → Browse, then enable it.
2. Open the command palette and run **BRAT: Add a beta plugin for testing**
   (or go to Settings → BRAT → **Add Beta plugin**).
3. Paste the repository URL: `https://github.com/jspada200/autolink-backlinks`
4. Choose the latest version and click **Add Plugin**.
5. Go to Settings → Community plugins and enable **AutoLink Backlinks**.

BRAT checks for new releases on startup and can update the plugin automatically. You can also run **BRAT: Check for updates to all beta plugins and UPDATE** at any time.

#### Option 2: Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/jspada200/autolink-backlinks/releases/latest).
2. Create a folder `<your-vault>/.obsidian/plugins/autolink-backlinks/` and copy the three files into it.
3. Restart Obsidian (or reload plugins), then enable **AutoLink Backlinks** in Settings → Community plugins.

> The plugin is not yet listed in the Obsidian community plugin directory, so it can't be found via "Browse".

### Releasing (maintainers)

BRAT installs from GitHub releases, so each release must satisfy:

- The release **tag** (no `v` prefix), the release **name**, and the `version` in `manifest.json` are identical (e.g. `1.0.0`).
- Assets attached to the release: `main.js`, `manifest.json`, and `styles.css`.

```bash
# 1. Bump "version" in manifest.json and package.json, then:
npm run build
gh release create <version> dist/main.js manifest.json styles.css \
  --title "<version>" --notes "Release notes here"
```

### Basic Usage

1. **Type any word or phrase** followed by a trigger character (space, comma, period, etc.)
2. **Smart phrase detection**: Plugin checks the last N words (configurable) for matches
3. **Longest match wins**: If multiple phrases match, the longest one is used
4. **Existing notes**: Matches existing note titles and aliases
5. **Existing placeholders**: If enabled, also matches existing `[[placeholder]]` links

### Example

```
# With maxWordsToCheck = 3 (default)

Type: "Daily Notes Journal " 
→ Checks: "Daily Notes Journal", "Notes Journal", "Journal"
→ If "Daily Notes Journal" exists → [[Daily Notes Journal]]

Type: "Project Management " 
→ Checks: "Project Management", "Management"  
→ If "Project Management" exists → [[Project Management]]

Type: "PM " 
→ Checks: "PM"
→ If "PM" exists → [[PM]]
```

## ⚙️ Settings

Access settings via **Settings → Community plugins → AutoLink Backlinks**:

| Setting | Description | Default |
|---------|-------------|---------|
| **Enable auto-linking** | Turn the plugin on/off | ✅ Enabled |
| **Trigger characters** | Characters that end a word/phrase | ` \t\n.,;:!?)]}\"'` |
| **Ignore fenced code blocks** | Skip text inside ```` blocks | ✅ Enabled |
| **Ignore inline code** | Skip text inside `backticks` | ✅ Enabled |
| **Case-sensitive matching** | Match exact case vs. ignore case | ❌ Case-insensitive |
| **Include existing placeholder links** | Auto-link words matching existing `[[placeholder]]` links | ✅ Enabled |
| **Maximum words to check** | How many words to check for matches (1-5) | 3 |
| **Tag manager** | Exclude words, add extra backlinks, and search everything that can be tagged | Empty |

## 🧪 Testing & Development

### Quick Test Setup

```bash
# Build the plugin
npm run build

# Set up test vault with sample notes
./setup-test-vault.sh
```

### Test Vault

The setup script creates a test vault at `~/Obsidian-Test-Vault` with:

- **Sample notes**: "Project Management", "Meeting Notes", "Daily Journal"
- **Alias testing**: "PM.md" with aliases `["Project Management", "PM", "Project Manager"]`
- **Various scenarios**: Different note titles and formats

### Development Workflow

```bash
# Watch for changes during development
npm run dev

# Build and copy to test vault
npm run dev:obsidian

# Reload Obsidian (Ctrl/Cmd+R) to see changes
```

### Debug Mode

The plugin includes comprehensive debug logging. To enable:

1. Open Obsidian Developer Tools (Ctrl/Cmd+Shift+I)
2. Check the Console tab
3. Type words and watch the debug output

Debug output shows:
- Index building process
- Multi-word phrase detection
- Phrase checking (longest to shortest)
- Match results
- Skip reasons (code blocks, already linked, etc.)

## 📝 Usage Examples

### Existing Notes

```
# Your vault has notes: "Project Management", "Meeting Notes", "Daily Journal"
# With maxWordsToCheck = 3

Type: "PM " → [[PM]] 
Type: "project management " → [[Project Management]] 
Type: "Meeting Notes " → [[Meeting Notes]] 
Type: "Daily Journal Notes " → Checks: "Daily Journal Notes", "Journal Notes", "Notes"
```

### Existing Placeholder Links

```
# If you have [[relay]] and [[machine learning]] somewhere in your vault
# With maxWordsToCheck = 3

Type: "relay " → [[relay]] 
Type: "machine learning " → [[machine learning]] 
Type: "advanced machine learning " → Checks: "advanced machine learning", "machine learning", "learning"
→ If "machine learning" exists → [[machine learning]]
```

### Aliases

```yaml
# In PM.md frontmatter:
---
aliases: ["Project Management", "PM", "Project Manager"]
---

# All of these will link to PM.md:
Type: "PM " → [[PM]] 
Type: "Project Management " → [[PM]] 
Type: "Project Manager " → [[PM]] 
```

## 🔧 Advanced Configuration

### Multi-Word Detection

The plugin intelligently checks phrases of different lengths:

- **maxWordsToCheck = 1**: Only single words ("Journal")
- **maxWordsToCheck = 2**: Single words + 2-word phrases ("Notes Journal", "Journal")  
- **maxWordsToCheck = 3**: Up to 3-word phrases ("Daily Notes Journal", "Notes Journal", "Journal")
- **Longest match wins**: If multiple phrases match, the longest one is used

### Trigger Characters

Customize which characters trigger auto-linking:

- **Default**: ` \t\n.,;:!?)]}\"'`
- **Space**: ` ` (most common)
- **Punctuation**: `.,;:!?`
- **Brackets**: `)]}`
- **Quotes**: `"'`
- **Backticks**: `` ` ``

### Case Sensitivity

- **Case-insensitive** (default): "relay" matches "Relay", "RELAY", etc.
- **Case-sensitive**: Only exact case matches

### Tag manager

Some words keep turning into links because a note, alias, or existing `[[placeholder]]` uses that word. A short word such as `get` is a common case: once `[[get]]` exists anywhere in the vault, typing `get` links it again.

The **Tag manager** section of the settings controls that list:

- **Exclude a word** to stop it from ever being auto-linked. `get`, `Get`, and a pasted `[[get]]` are the same exclusion when matching is case-insensitive. Remove an exclusion to allow that word again.
- **Add a backlink** to link a word even when no note has that name. Remove deletes only that extra entry. A real note with the same name can still be linked until you exclude the word.
- **Words that can be tagged** lists note titles, aliases, placeholders, and extra backlinks. Search for a word and choose **Exclude** to take it off the list.

Exclusions are applied every time the index rebuilds, so a leftover `[[get]]` in a note cannot put `get` back on the list. Existing links already in your notes are left as they are.

### Code Block Handling

The plugin intelligently ignores:
- **Fenced code blocks**: Text inside ```` blocks
- **Inline code**: Text inside `backticks`

## 🐛 Troubleshooting

### Common Issues

1. **Plugin not working**:
   - Check if plugin is enabled in Settings
   - Verify you're typing in a markdown file
   - Check trigger characters include space

2. **Wrong links created**:
   - Check case sensitivity setting
   - Verify note titles and aliases
   - Open **Tag manager** and exclude the word (for example `get`)
   - Look at debug console output

3. **Performance issues**:
   - Large vaults may take time to index
   - Check if debouncing is working (300ms delay)

### Debug Console

Open Developer Tools (Ctrl/Cmd+Shift+I) and check Console for:

```
AutoLink: Rebuilding index...
AutoLink: Added title "Note Title" -> "note title"
AutoLink: Last 3 words: [Daily, Notes, Journal]
AutoLink: Checking phrase "Daily Notes Journal" (normalized: "daily notes journal")
AutoLink: Found match! "Daily Notes Journal" -> "Daily Notes Journal"
```

## 🏗️ Development

### Project Structure

```
autolink-backlinks/
├── main.ts              # Main plugin code
├── tag-manager.ts       # Exclusion list, extra backlinks, and taggable-word rules
├── tag-manager.test.ts  # Tests for those rules
├── manifest.json        # Plugin metadata
├── styles.css          # Optional styling
├── package.json         # Dependencies and scripts
├── setup-test-vault.sh # Test vault setup script
└── README.md           # Complete documentation
```

### Build Commands

```bash
npm run build           # Build plugin
npm run dev             # Watch mode for development
npm run dev:obsidian    # Build and copy to test vault
```

### Key Components

- **AutoLinkPlugin**: Main plugin class
- **AutoLinkSettingTab**: Settings UI
- **Title Index**: Map of normalized titles to canonical titles (includes placeholders)
- **Tag manager**: Excluded words and extra backlinks applied on top of that index
- **Multi-Word Detection**: Logic for checking last N words for phrase matches
- **Phrase Matching**: Longest-match-wins algorithm
- **Trigger Detection**: Character-based activation

## 📄 License

Apache 2.0 License - see LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📞 Support

- **Issues**: Report bugs and feature requests on GitHub
- **Documentation**: Check this README for complete guide
- **Debug**: Use console logging for troubleshooting

---

**Happy note-taking!** 🎉