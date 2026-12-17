"use strict";

// Regression tests for CKCZ-238 (RIDI select short-title cards missing).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { doc, el, ridiGridItem } = require("./adapter-dom");

const EXT_DIR = path.resolve(__dirname, "..", "extension");

function boot(url) {
  const document = doc();
  globalThis.document = document;
  globalThis.window = { document };
  globalThis.location = new URL(url);
  delete globalThis.NoSlopBooks;
  const registrySrc = fs.readFileSync(path.join(EXT_DIR, "adapters/registry.js"), "utf8");
  const ridiSrc = fs.readFileSync(path.join(EXT_DIR, "adapters/ridi.js"), "utf8");
  // eslint-disable-next-line no-new-func
  new Function("globalThis", `${registrySrc}\n${ridiSrc}`)(globalThis);
  const adapter = globalThis.NoSlopBooks.getAdapter("select.ridibooks.com");
  assert.ok(adapter, "ridi adapter registered");
  return { document, adapter, utils: globalThis.NoSlopBooks.utils };
}

test("select new-releases: every GridBookList_Item matches regardless of title length (bug 2-A)", () => {
  const { document, adapter } = boot("https://select.ridibooks.com/new-releases");
  const list = el("ul", { class: "GridBookList" }, document.body);
  // Live-measured titles: short ones (4-15 chars) were all dropped before.
  const fixtures = [
    { bookId: 852003723, title: "Gift" },
    { bookId: 3165000037, title: "돌이 온다" },
    { bookId: 291000277, title: "이너뷰티 리추얼" },
    { bookId: 3852000535, title: "매경이코노미 2388호" },
    { bookId: 1054000223, title: "7살의 나를 다시 만난다면" },
    { bookId: 852003724, title: "동아시아, 그 일상의 지형학" },
    { bookId: 6423000003, title: "위대한 투자자, J.P.모건" },
    { bookId: 852003728, title: "호주 시골에서 닭꼬치를 팝니다" },
    { bookId: 6423000001, title: "어느 주식투자자의 회상 (개정판)" },
    { bookId: 486001769, title: "주간조선 2937호 (2026년 12월 07일)" }
  ];
  const items = fixtures.map((f) => ridiGridItem(list, f));

  const cards = adapter.findCards(document);
  assert.equal(cards.length, fixtures.length, "all 10 grid items must match");
  for (const item of items) assert.ok(cards.includes(item), `card matched: ${item.querySelector("a.GridBookList_ItemLink").textContent}`);

  const short = items[0];
  assert.equal((short.querySelector("a.GridBookList_ItemLink").textContent || "").length, 4);
  assert.equal(adapter.getBookLink(short), "/book/852003723");
  assert.equal(adapter.getBookId(adapter.getBookLink(short), short), "ridi:852003723");
  assert.equal(adapter.getBookId("/book/1054000223"), "ridi:1054000223");
});

test("select new-releases: cards expose links and tolerate missing publisher/detail data", () => {
  const { document, adapter } = boot("https://select.ridibooks.com/new-releases");
  const list = el("ul", { class: "GridBookList" }, document.body);
  const item = ridiGridItem(list, { bookId: 2719005896, title: "구원 방정식 1권" });

  assert.equal(adapter.getBookLink(item), "/book/2719005896");
  assert.equal(adapter.getBookId(adapter.getBookLink(item), item), "ridi:2719005896");
  assert.doesNotThrow(() => adapter.getCardPublisher(item));
  assert.equal(adapter.getCardPublisher(item), null, "grid items carry no publisher text");
  assert.equal(adapter.isDetailPage(), false);
});

test("select detail pages are still detected and nav menus never match", () => {
  const { document, adapter } = boot("https://select.ridibooks.com/book/2719005896");
  assert.equal(adapter.isDetailPage(), true);

  const { adapter: listAdapter } = boot("https://select.ridibooks.com/new-releases");
  const header = el("header", {}, document.body);
  const gnb = el("li", { class: "GNBService" }, header);
  el("a", { href: "/categories" }, gnb, "카테고리");
  const lnb = el("li", { class: "LnbMenu LnbMenu_Home" }, el("nav", {}, document.body));
  // A nav item that embeds a single book link still must not become a card.
  el("a", { href: "/book/2719005896" }, lnb, "홈");

  const cards = listAdapter.findCards(document);
  assert.deepEqual(cards, []);
});

test("select search: SearchResultBookList_Item path keeps working with publishers", () => {
  const { document, adapter } = boot("https://select.ridibooks.com/search?q=ai");
  const li = el("li", { class: "SearchResultBookList_Item" }, document.body);
  const meta = el("a", { class: "SearchResultBookList_Meta", href: "/book/291000277" }, li);
  el("div", { class: "SearchResultBookList_Publisher" }, meta, "위즈덤하우스");

  const cards = adapter.findCards(document);
  assert.deepEqual(cards, [li]);
  assert.equal(adapter.getBookLink(li), "/book/291000277");
  assert.equal(adapter.getCardPublisher(li), "위즈덤하우스");
});

test("www ridibooks: hashed-class <li> cards match, including title-only short cards", () => {
  const { document, adapter } = boot("https://ridibooks.com/comics/ebook");
  const ol = el("ol", { class: "fig-1q861a9" }, document.body);
  const mk = (bookId, title, extra) => {
    const li = el("li", { class: "fig-r2ml1c" }, ol);
    const cell = el("div", { class: "fig-1vap3sc e1kq3zvn1" }, li);
    const section = el("section", { class: "fig-kb9xbf e1pyfawy25" }, cell);
    el("a", { class: "fig-1q776eq e1pyfawy26", href: `/books/${bookId}` }, section).appendChild(
      el("img", { src: `https://img.ridicdn.net/cover/${bookId}/large` })
    );
    el("a", { class: "fig-xziupo e1pyfawy45", href: `/books/${bookId}` }, cell, title);
    if (extra) el("div", { class: "e1kq3zvn4" }, cell, extra);
    return li;
  };
  const a = mk(123456, "돌이 온다", "김성원 | 영상출판미디어");
  const b = mk(291000277, "아주 작은 습관의 힘"); // title-only, 10 chars

  const cards = adapter.findCards(document);
  assert.deepEqual(cards, [a, b]);
  assert.equal(adapter.getBookLink(a), "/books/123456");
  assert.equal(adapter.getBookId(adapter.getBookLink(a), a), "ridi:123456");
  assert.equal(adapter.getBookId("/books/291000277"), "ridi:291000277");
});

test("www ridibooks: multi-book containers and nav <li> are rejected", () => {
  const { document, adapter } = boot("https://ridibooks.com/comics/ebook");
  // A list-item-like <li> that references two different books (e.g. a
  // ranking row or recommendation blurb) is a container, not a card.
  const rankLi = el("li", { class: "RankingList_Item" }, document.body);
  el("a", { href: "/books/111111" }, rankLi, "책 하나");
  el("a", { href: "/books/222222" }, rankLi, "책 둘");

  // Nav-embedded book link inside a semantic <nav>.
  const nav = el("nav", {}, document.body);
  const navLi = el("li", {}, nav);
  el("a", { href: "/books/333333" }, navLi, "베스트");

  const cards = adapter.findCards(document);
  assert.deepEqual(cards, []);
});

test("ridi walk rejects text-less containers and giant wrappers", () => {
  const { document, adapter } = boot("https://ridibooks.com/comics/ebook");
  const emptyLi = el("li", {}, document.body);
  el("a", { href: "/books/444444" }, emptyLi); // no text at all

  const giant = el("li", {}, document.body);
  el("a", { href: "/books/555555" }, giant, "제목");
  giant.appendChild(el("div", {}, null, "설명 ".repeat(1200))); // > 3500 chars

  const cards = adapter.findCards(document);
  assert.deepEqual(cards, []);
});
