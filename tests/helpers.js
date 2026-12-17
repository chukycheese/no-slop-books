"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const EXT_DIR = path.resolve(__dirname, "..", "extension");

function readExt(rel) {
  return fs.readFileSync(path.join(EXT_DIR, rel), "utf8");
}

function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Boot a jsdom document as a millie (or other) page with the extension
 * scripts loaded. Returns the window plus controllable stubs.
 *
 * options:
 *   - url: page URL
 *   - html: initial markup
 *   - detailHtmlByUrl: { [href]: html | object } served by the fetch stub
 *     (strings are served as HTML text, objects as JSON)
 *   - publishers: default blocked publishers list
 *   - sync: extra initial chrome.storage.sync values
 *   - local: extra initial chrome.storage.local values (e.g. aiCache)
 *   - adapters: adapter files to load after registry.js (default millie)
 */
async function boot({
  url,
  html = "",
  detailHtmlByUrl = {},
  publishers = [],
  sync = {},
  local = {},
  adapters = ["adapters/millie.js"]
}) {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, {
    url,
    pretendToBeVisual: true,
    runScripts: "outside-only"
  });
  const { window } = dom;
  const { document } = window;

  // --- chrome.* stubs -------------------------------------------------------
  const syncStore = {
    enabled: true,
    mode: "hide",
    detailCheck: true,
    keywords: [],
    authors: [],
    publishers: [],
    hiddenBooks: [],
    disabledDefaultPublishers: []
  };
  const localStore = { aiCache: {} };
  Object.assign(localStore, local);
  Object.assign(syncStore, sync);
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
    runtime: { getURL: (p) => `chrome-extension://test/${p}` },
    storage: {
      sync: mkStorage(syncStore, writeLogs.sync),
      local: mkStorage(localStore, writeLogs.local),
      onChanged: { addListener: (fn) => listeners.push(fn) }
    }
  };

  // --- fetch stub -----------------------------------------------------------
  const fetchLog = [];
  const mkResponse = (body) => ({
    ok: true,
    json: async () => (typeof body === "string" ? JSON.parse(body) : body),
    text: async () => (typeof body === "string" ? body : JSON.stringify(body))
  });
  window.fetch = async (input, init) => {
    const href = String(input instanceof window.URL ? input.href : input);
    fetchLog.push({ url: href, credentials: init?.credentials });
    if (href.endsWith("defaults.json")) {
      return mkResponse({ publishers });
    }
    if (href in detailHtmlByUrl) {
      return mkResponse(detailHtmlByUrl[href]);
    }
    return { ok: false, json: async () => ({}), text: async () => "" };
  };

  // --- load extension scripts ----------------------------------------------
  for (const rel of ["adapters/registry.js", ...adapters, "content.js"]) {
    window.eval(readExt(rel));
  }

  return {
    window,
    document,
    dom,
    syncStore,
    localStore,
    writeLogs,
    fetchLog,
    notifyStorageChange(area, changes) {
      for (const fn of listeners) fn(changes, area);
    }
  };
}

/** Wait for loadDefaults/loadSettings/scan and rAF batches to settle. */
async function settle(ms = 60) {
  await sleep(ms);
}

/** Poll until `fn()` returns truthy (or fail after `timeout` ms). */
async function waitFor(fn, timeout = 2000, label = "condition") {
  const start = Date.now();
  for (;;) {
    const value = fn();
    if (value) return value;
    if (Date.now() - start > timeout) {
      throw new Error(`waitFor timed out after ${timeout}ms: ${label}`);
    }
    await sleep(25);
  }
}

/** Click a button like a user would. */
function click(el) {
  el.dispatchEvent(new el.ownerDocument.defaultView.MouseEvent("click", { bubbles: true, cancelable: true }));
}

module.exports = { boot, settle, waitFor, click, sleep, deferred, readExt };
