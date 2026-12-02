import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addTerm,
  applyTagRules,
  exclusionMessage,
  filterTaggableTerms,
  listTaggableTerms,
  prepareTerm,
  removeTerm,
  resolveLinkTarget,
  sanitizeTermList,
} from "./tag-manager.ts";

describe("prepareTerm", () => {
  it("trims and collapses whitespace", () => {
    assert.deepEqual(prepareTerm("  get   notes  "), { term: "get notes", status: "ok" });
  });

  it("unwraps a pasted wikilink", () => {
    assert.deepEqual(prepareTerm("[[get]]"), { term: "get", status: "ok" });
    assert.deepEqual(prepareTerm("[[Get Things Done#heading|alias]]"), {
      term: "Get Things Done",
      status: "ok",
    });
  });

  it("rejects empty and broken link text", () => {
    assert.equal(prepareTerm("   ").status, "empty");
    assert.equal(prepareTerm("see [[get]] today").status, "invalid");
    assert.equal(prepareTerm("a|b").status, "invalid");
  });
});

describe("addTerm and removeTerm", () => {
  it("adds a word once and ignores a different-case duplicate", () => {
    const added = addTerm([], " get ", false);
    assert.equal(added.status, "added");
    assert.deepEqual(added.terms, ["get"]);

    const duplicate = addTerm(added.terms, "GET", false);
    assert.equal(duplicate.status, "duplicate");
    assert.deepEqual(duplicate.terms, ["get"]);
  });

  it("treats different case as distinct when matching is case-sensitive", () => {
    const added = addTerm(["get"], "Get", true);
    assert.equal(added.status, "added");
    assert.deepEqual(added.terms, ["get", "Get"]);
  });

  it("removes a word regardless of case when matching is case-insensitive", () => {
    assert.deepEqual(removeTerm(["Get", "Relay"], "get", false), ["Relay"]);
  });
});

describe("applyTagRules", () => {
  it("stops an indexed word such as get from being linked once it is excluded", () => {
    const vault = new Map<string, string>([
      ["get", "get"],
      ["project management", "Project Management"],
    ]);
    const excluded = ["get"];
    const index = applyTagRules(vault, [], excluded, false);

    assert.equal(index.has("get"), false);
    assert.equal(resolveLinkTarget("get", index, excluded, false), null);
    assert.equal(resolveLinkTarget("project management", index, excluded, false), "Project Management");
  });

  it("excludes an alias without removing the note it points at", () => {
    const vault = new Map<string, string>([
      ["retrieve", "Retrieve"],
      ["get", "Retrieve"],
    ]);
    const index = applyTagRules(vault, [], ["get"], false);

    assert.equal(index.get("retrieve"), "Retrieve");
    assert.equal(index.has("get"), false);
    assert.equal(resolveLinkTarget("get", index, ["get"], false), null);
    assert.equal(resolveLinkTarget("retrieve", index, ["get"], false), "Retrieve");
  });

  it("does not treat a shorter excluded word as a prefix ban", () => {
    const vault = new Map<string, string>([["get together", "Get Together"]]);
    const index = applyTagRules(vault, [], ["get"], false);
    assert.equal(resolveLinkTarget("get together", index, ["get"], false), "Get Together");
  });

  it("keeps a different-case title when matching is case-sensitive", () => {
    const vault = new Map<string, string>([
      ["Get", "Get"],
      ["get", "get"],
    ]);
    const index = applyTagRules(vault, [], ["get"], true);
    assert.equal(index.get("Get"), "Get");
    assert.equal(index.has("get"), false);
  });

  it("adds a custom backlink and lets an exclusion override it", () => {
    const added = applyTagRules(new Map(), ["relay"], [], false);
    assert.equal(added.get("relay"), "relay");
    assert.equal(resolveLinkTarget("Relay", added, [], false), "relay");

    const blocked = applyTagRules(new Map(), ["relay"], ["relay"], false);
    assert.equal(blocked.has("relay"), false);
    assert.equal(resolveLinkTarget("relay", blocked, ["relay"], false), null);
  });

  it("does not replace an existing note title with a custom backlink", () => {
    const index = applyTagRules(new Map([["relay", "Relay"]]), ["relay"], [], false);
    assert.equal(index.get("relay"), "Relay");
  });
});

describe("listTaggableTerms", () => {
  it("lists triggers in alphabetical order", () => {
    const terms = listTaggableTerms(new Map([["zeta", "Zeta"], ["alpha", "Alpha"]]));
    assert.deepEqual(terms.map((term) => term.trigger), ["alpha", "zeta"]);
  });
});

describe("filterTaggableTerms", () => {
  it("searches triggers and targets and limits the preview", () => {
    const terms = [
      { trigger: "get", target: "get" },
      { trigger: "budget", target: "Budget" },
      { trigger: "target date", target: "Planning" },
    ];
    assert.equal(filterTaggableTerms(terms, "budget").total, 1);
    assert.equal(filterTaggableTerms(terms, "BUDGET").matches[0]?.target, "Budget");
    assert.equal(filterTaggableTerms(terms, "plan").matches[0]?.trigger, "target date");
    assert.equal(filterTaggableTerms(terms, "", 2).matches.length, 2);
    assert.equal(filterTaggableTerms(terms, "", 2).total, 3);
  });
});

describe("sanitizeTermList", () => {
  it("drops junk and duplicate entries from saved settings", () => {
    assert.deepEqual(sanitizeTermList([" get ", "GET", 12, "[[relay]]", "a|b"], false), ["get", "relay"]);
    assert.deepEqual(sanitizeTermList(null, false), []);
  });
});

describe("exclusionMessage", () => {
  it("describes each result of adding an exclusion", () => {
    assert.match(exclusionMessage({ terms: ["get"], status: "added", term: "get" }), /Excluded "get"/);
    assert.match(exclusionMessage({ terms: ["get"], status: "duplicate", term: "get" }), /already excluded/);
    assert.match(exclusionMessage({ terms: [], status: "empty", term: "" }), /Enter a word/);
    assert.match(exclusionMessage({ terms: [], status: "invalid", term: "a|b" }), /can't be excluded/);
  });
});
