"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { readExt } = require("./helpers");

function loadRegistry(html, url = "https://www.example.com/") {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, {
    url,
    runScripts: "outside-only"
  });
  dom.window.eval(readExt("adapters/registry.js"));
  return dom.window;
}

test("findAncestorCard rejects a multi-book container", () => {
  const w = loadRegistry(`
    <article id="list">
      <div class="grid">
        <a id="a1" href="/v4/book/1111">book one</a>
        <a id="a2" href="/v4/book/2222">book two</a>
      </div>
    </article>
  `);
  const { findAncestorCard } = w.NoSlopBooks.utils;
  const a1 = w.document.getElementById("a1");
  assert.equal(findAncestorCard(a1), null, "article wrapping 45-style grid must be rejected");
  const a2 = w.document.getElementById("a2");
  assert.equal(findAncestorCard(a2), null);
});

test("findAncestorCard allows a single-book card with repeated links", () => {
  const w = loadRegistry(`
    <div class="book-card" id="card">
      <a id="cover" href="/v4/book/3333"><img alt="cover"></a>
      <a id="title" href="/v4/book/3333">a rather long book title text</a>
    </div>
  `);
  const { findAncestorCard } = w.NoSlopBooks.utils;
  const cover = w.document.getElementById("cover");
  const card = findAncestorCard(cover);
  assert.ok(card, "card should be found");
  assert.equal(card.id, "card");
  // The title link resolves to the same single card.
  const title = w.document.getElementById("title");
  assert.equal(findAncestorCard(title), card);
});

test("findAncestorCard allows same book referenced with different href shapes", () => {
  const w = loadRegistry(`
    <li id="card">
      <a id="cover" href="/web/book/4444">some long cover alt text</a>
      <a id="title" href="/v4/book/4444?utm=x">a rather long book title text</a>
    </li>
  `);
  const { findAncestorCard } = w.NoSlopBooks.utils;
  const card = findAncestorCard(w.document.getElementById("cover"));
  assert.ok(card, "same-id links across /web/book and /v4/book collapse to one book");
  assert.equal(card.id, "card");
});

test("findAncestorCard rejects containers mixing two different book links", () => {
  const w = loadRegistry(`
    <div class="book-list-item" id="wrapper">
      <a id="cover" href="/v4/book/5555">cover</a>
      <a id="also" href="/v4/book/6666">another book</a>
    </div>
  `);
  const { findAncestorCard } = w.NoSlopBooks.utils;
  assert.equal(findAncestorCard(w.document.getElementById("cover")), null);
});

test("findAncestorCard still honours the text-length guard", () => {
  const w = loadRegistry(`
    <div class="book-card"><a href="/v4/book/7777">short</a></div>
  `);
  const { findAncestorCard } = w.NoSlopBooks.utils;
  assert.equal(
    findAncestorCard(w.document.querySelector("a")),
    null,
    "cards with <= 15 chars of text stay rejected"
  );
});

test("findAncestorCard unifies data-attribute ids with link ids", () => {
  const w = loadRegistry(`
    <li data-goods-no="9090" id="card">
      <a id="cover" href="/product/goods/9090">some long cover alt text</a>
      <a id="title" href="/product/goods/9090">a rather long book title text</a>
    </li>
  `);
  const { findAncestorCard } = w.NoSlopBooks.utils;
  const card = findAncestorCard(w.document.getElementById("cover"));
  assert.ok(card, "data-goods-no + matching /product/goods link is one book");
  assert.equal(card.id, "card");
});
