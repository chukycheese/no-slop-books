"use strict";

// CKCZ-243: popup badge and blocklist export carry the manifest version.
// CKCZ-246: import merges disabledDefaultPublishers (normalised).
// CKCZ-247: failed sync writes show a visible popup warning.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const { readExt, waitFor, click } = require("./helpers");

const EXT_DIR = path.resolve(__dirname, "..", "extension");

async function bootPopup({ sync = {}, local = {}, manifestVersion = "1.1.0" } = {}) {
  const html = fs.readFileSync(path.join(EXT_DIR, "popup.html"), "utf8");
  const dom = new JSDOM(html, {
    url: "chrome-extension://test/popup.html",
    runScripts: "outside-only",
    pretendToBeVisual: true
  });
  const { window } = dom;
  const { document } = window;

  const syncStore = {
    enabled: true, mode: "hide", detailCheck: true, keywords: [], authors: [],
    publishers: [], hiddenBooks: [], disabledDefaultPublishers: [], ...sync
  };
  const localStore = { aiCache: {}, ...local };
  const listeners = [];
  const writeLogs = { sync: [], local: [] };
  const mkStorage = (store, log) => ({
    get: async (defaults) => {
      const out = { ...defaults };
      for (const k of Object.keys(defaults)) {
        if (k in store) out[k] = store[k];
      }
      return out;
    },
    set: async (items) => {
      log.push({ ...items });
      Object.assign(store, items);
    }
  });

  window.chrome = {
    runtime: {
      getURL: (p) => `chrome-extension://test/${p}`,
      getManifest: () => ({ version: manifestVersion })
    },
    storage: {
      sync: mkStorage(syncStore, writeLogs.sync),
      local: mkStorage(localStore, writeLogs.local),
      onChanged: { addListener: (fn) => listeners.push(fn) }
    }
  };
  window.fetch = async (input) => {
    const href = String(input);
    if (href.endsWith("defaults.json")) {
      return { ok: true, json: async () => ({ publishers: [] }), text: async () => "{}" };
    }
    return { ok: false, json: async () => ({}), text: async () => "" };
  };
  // jsdom does not implement URL.createObjectURL, and its Blob lacks .text().
  const capturedBlobs = [];
  window.URL.createObjectURL = (blob) => {
    const reader = new window.FileReader();
    reader.onload = () => capturedBlobs.push(reader.result);
    reader.readAsText(blob);
    return "blob:captured";
  };
  window.URL.revokeObjectURL = () => {};

  window.eval(readExt("popup.js"));
  await waitFor(() => document.getElementById("versionBadge").textContent !== "", 2000, "badge rendered");

  return { window, document, dom, syncStore, localStore, writeLogs, listeners, capturedBlobs };
}

test("badge and exported blocklist carry the manifest version (CKCZ-243)", async () => {
  const { document, capturedBlobs } = await bootPopup({ manifestVersion: "1.1.0" });
  assert.equal(document.getElementById("versionBadge").textContent, "v1.1.0", "badge uses the manifest version");

  click(document.getElementById("exportList"));
  await waitFor(() => capturedBlobs.length > 0, 2000, "export blob captured");
  const data = JSON.parse(capturedBlobs[0]);
  assert.equal(data.version, "1.1.0", "export version comes from the manifest");
  assert.deepEqual(
    ["publishers", "hiddenBooks", "authors", "disabledDefaultPublishers"].every((k) => Array.isArray(data[k])),
    true,
    "export still contains all four lists"
  );
});

test("import merges disabledDefaultPublishers, normalised like content.js (CKCZ-246)", async () => {
  const { window, document, syncStore } = await bootPopup({
    sync: {
      publishers: ["기존출판사"],
      hiddenBooks: ["millie:old"],
      authors: ["기존저자"],
      disabledDefaultPublishers: ["기존허용"]
    }
  });

  const payload = {
    publishers: ["새출판사"],
    hiddenBooks: ["kyobo:9"],
    authors: ["새저자"],
    disabledDefaultPublishers: ["  Aladin   Books ", "기존허용"]
  };
  const file = new window.File([JSON.stringify(payload)], "blocklist.json", { type: "application/json" });
  const input = document.getElementById("importFile");
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  input.dispatchEvent(new window.Event("change", { bubbles: true }));

  await waitFor(
    () => document.getElementById("importMsg").textContent.includes("가져오기 완료"),
    2000,
    "import finished"
  );
  assert.deepEqual([...syncStore.disabledDefaultPublishers], ["기존허용", "aladin books"], "merged and normalised");
  assert.deepEqual([...syncStore.publishers], ["기존출판사", "새출판사"], "publishers still merged");
  assert.match(document.getElementById("importMsg").textContent, /허용한 기본 출판사 2개/);
});

test("import without the allowed-defaults list still merges and leaves it untouched (CKCZ-246)", async () => {
  const { window, document, syncStore } = await bootPopup({
    sync: { disabledDefaultPublishers: ["기존허용"] }
  });
  const payload = { publishers: ["새출판사"] };
  const file = new window.File([JSON.stringify(payload)], "blocklist.json", { type: "application/json" });
  const input = document.getElementById("importFile");
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  input.dispatchEvent(new window.Event("change", { bubbles: true }));

  await waitFor(() => document.getElementById("importMsg").textContent.includes("가져오기 완료"), 2000, "import finished");
  assert.deepEqual([...syncStore.disabledDefaultPublishers], ["기존허용"], "untouched when absent from the file");
});

test("a failed sync write shows the popup warning (CKCZ-247)", async () => {
  const flagged = await bootPopup({ local: { syncWriteFailedAt: 1700000000000 } });
  await waitFor(
    () => flagged.document.getElementById("syncWarn").style.display === "block",
    2000,
    "warning visible after a failed write"
  );

  const clear = await bootPopup({});
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(clear.document.getElementById("syncWarn").style.display, "none", "no warning without a failure");

  // The popup also reacts live when the flag appears via storage.onChanged.
  assert.ok(flagged.listeners.length > 0, "popup listens for storage changes");
  for (const fn of flagged.listeners) {
    fn({ syncWriteFailedAt: { newValue: 123 } }, "local");
  }
  await waitFor(
    () => flagged.document.getElementById("syncWarn").style.display === "block",
    2000,
    "warning appears live"
  );

  // And it disappears again once a save succeeds and the flag is removed.
  delete flagged.localStore.syncWriteFailedAt;
  for (const fn of flagged.listeners) {
    fn({ syncWriteFailedAt: { oldValue: 123 } }, "local");
  }
  await waitFor(
    () => flagged.document.getElementById("syncWarn").style.display === "none",
    2000,
    "warning clears live"
  );
});
