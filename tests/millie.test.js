"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { readExt } = require("./helpers");

function loadMillie(html, pathname) {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, {
    url: `https://www.millie.co.kr${pathname}`,
    runScripts: "outside-only"
  });
  const { window } = dom;
  window.eval(readExt("adapters/registry.js"));
  window.eval(readExt("adapters/millie.js"));
  const adapter = window.NoSlopBooks.getAdapter(window.location.hostname);
  return { window, adapter, document: window.document };
}

test("isDetailPage is URL-based only", () => {
  // A detail page WITH a carousel of many book links still counts as detail.
  const carousel = Array.from({ length: 10 }, (_, i) =>
    `<div class="swiper-slide"><a href="/v4/book/d${i}">title ${i}</a></div>`
  ).join("");
  const w = loadMillie(`<main><h1>책 제목</h1><div class="swiper">${carousel}</div></main>`, "/v4/book/abc-123");
  assert.equal(w.adapter.isDetailPage(), true);

  const listing = loadMillie("<div>list</div>", "/v4/now/new-books/total");
  assert.equal(listing.adapter.isDetailPage(), false);

  const home = loadMillie("<div>home</div>", "/v4/library");
  assert.equal(home.adapter.isDetailPage(), false);
});

test("new-books grid: each anchor is its own card", () => {
  const links = Array.from({ length: 45 }, (_, i) =>
    `<a href="/v4/book/b${i}" data-content-type="book-link">book number ${i} with a long title</a>`
  ).join("");
  const w = loadMillie(
    `<article data-article-value="total"><div class="grid items-start gap-x-12 pb-20">${links}</div></article>`,
    "/v4/now/new-books/total"
  );
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 45, "one card per book, not one for the whole article");
  const ids = new Set(cards.map((c) => w.adapter.getBookId(w.adapter.getBookLink(c))));
  assert.equal(ids.size, 45);
  // The card is the anchor itself and getBookLink returns its own href.
  const first = cards[0];
  assert.equal(first.tagName, "A");
  assert.equal(w.adapter.getBookLink(first), "/v4/book/b0");
});

test("detail carousel: one card per book id, no duplicate containers", () => {
  // Each slide holds two links pointing at the same book (cover + title).
  const slide = (id, title) => `
    <div class="swiper-slide">
      <div class="Book__StyledBookWrapper">
        <div class="Book__StyledBookWrapperInner">
          <a href="/v4/book/${id}"><img alt="cover"></a>
          <a href="/v4/book/${id}">${title}</a>
        </div>
      </div>
    </div>`;
  const w = loadMillie(
    `<main><h1>본체 책 제목이 길어요</h1></main>
     <section class="carousel"><div class="swiper-wrapper">${slide("c1", "carousel book one long title")}${slide("c2", "carousel book two long title")}</div></section>`,
    "/v4/book/main1"
  );
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 2, "one card per carousel book");
  for (const card of cards) {
    assert.equal(card.classList.contains("swiper-slide"), true);
    // No nested duplicate toolbar containers: card must not contain another card
    const inner = card.querySelector(".Book__StyledBookWrapperInner");
    assert.equal(cards.includes(inner), false, "inner wrapper must not also be a card");
  }
});

test("getBookLink prefers the card's own href when the card is an anchor", () => {
  const w = loadMillie(`<a id="self" href="/v4/book/z9">card anchor with long text</a>`, "/v4/now/new-books/total");
  const a = w.document.getElementById("self");
  assert.equal(w.adapter.getBookLink(a), "/v4/book/z9");
  assert.equal(w.adapter.getBookId("/v4/book/z9"), "millie:z9");
});

test("getCardPublisher ignores publish-date filter widgets", () => {
  const w = loadMillie(
    `<a id="card" href="/v4/book/p1">
       <div class="PublishDateFilter__Wrapper">발행일 전체</div>
       <span class="book-title">some long book title text</span>
     </a>`,
    "/v4/now/new-books/total"
  );
  const a = w.document.getElementById("card");
  assert.equal(w.adapter.getCardPublisher(a), null, "publish-date filter must not be read as publisher");

  const w2 = loadMillie(
    `<div id="card2" class="BookCard">
       <a href="/v4/book/p2">some long book title text</a>
       <span class="Publisher__Name">칼리오페북스</span>
     </div>`,
    "/v4/library"
  );
  const card2 = w2.document.getElementById("card2");
  assert.equal(w2.adapter.getCardPublisher(card2), "칼리오페북스");
});

test("findDetailPublisherRow parses publisher from the body DOM", () => {
  const carousel = `<section class="swiper"><div class="swiper-slide"><a href="/v4/book/x1">carousel book long title</a></div></section>`;
  const w = loadMillie(
    `<main>
       <h1>어떤 책의 상세 페이지</h1>
       <div class="meta"><span>출판사</span><span>칼리오페북스</span></div>
     </main>
     ${carousel}`,
    "/v4/book/some-book"
  );
  const row = w.adapter.findDetailPublisherRow();
  assert.ok(row, "publisher row found");
  assert.equal(row.publisher, "칼리오페북스");
  assert.equal(w.adapter.getDetailBodyPublisher(), "칼리오페북스");
  assert.equal(w.adapter.getDetailControlsHost(), row.row);
});
