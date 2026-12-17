"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, settle, waitFor, click } = require("./helpers");

const LIST_URL = "https://www.millie.co.kr/v4/now/new-books/total";
const DETAIL_URL = "https://www.millie.co.kr/v4/book/main-book-1";

function virtuosoRow(books) {
  return `<div data-testid="virtuoso-item-list" style="height: 800px; position: relative;">
    <div data-index="0" data-known-size="212">
      <div class="grid items-start gap-x-12 pb-20" style="padding-bottom: 80px;">
        ${books
          .map(([id]) => `<a id="${id}" href="/v4/book/${id}" data-content-type="book-link">new book ${id} with a long title</a>`)
          .join("")}
      </div>
    </div>
  </div>`;
}

function apiFor(books) {
  const map = {};
  for (const [id, publisher] of books) {
    map[`https://apis.millie.co.kr/v3/content/detail/book/${id}/`] = {
      publisher,
      book_report: `${id} 책 소개 텍스트입니다.`,
      is_ai_use: true
    };
  }
  return map;
}

test("(A안) Virtuoso row: grid collapses only when every book is hidden, restores on unblock", async () => {
  const books = [["v1", "칼리오페북스"], ["v2", "칼리오페북스"], ["v3", "칼리오페북스"]];
  const { document, syncStore, notifyStorageChange } = await boot({
    url: LIST_URL,
    html: virtuosoRow(books),
    detailHtmlByUrl: apiFor(books),
    sync: { publishers: ["칼리오페북스"] }
  });

  const grid = document.querySelector('[data-index] .grid');
  const row = grid.closest("[data-index]");
  const anchors = [...document.querySelectorAll("div.grid > a")];

  await waitFor(() => anchors.every((a) => a.style.display === "none"), 2000, "all books hidden");
  await waitFor(() => grid.dataset.nsbEmptyRow === "1", 2000, "empty row collapsed");

  assert.equal(grid.style.getPropertyPriority("display"), "important");
  assert.equal(grid.style.getPropertyPriority("padding"), "important");
  // Forbidden moves must not happen: the row itself stays a plain block.
  assert.equal(row.style.display, "");
  assert.notEqual(row.getAttribute("style"), "display: contents");

  // Unblock the publisher -> every card returns and the grid must restore.
  syncStore.publishers = [];
  notifyStorageChange("sync", { publishers: { newValue: [] } });
  await waitFor(() => grid.dataset.nsbEmptyRow === undefined, 2000, "row restored");
  await waitFor(() => anchors.every((a) => a.style.display !== "none"), 2000, "books visible");
  assert.equal(grid.style.getPropertyValue("padding-bottom"), "80px", "original padding restored");
  assert.equal(grid.style.display, "");
});

test("(A안) Virtuoso row with a surviving book is never touched", async () => {
  const books = [["p1", "칼리오페북스"], ["p2", "칼리오페북스"], ["q1", "열린책들"]];
  const { document } = await boot({
    url: LIST_URL,
    html: virtuosoRow(books),
    detailHtmlByUrl: apiFor(books),
    sync: { publishers: ["칼리오페북스"] }
  });

  const grid = document.querySelector('[data-index] .grid');
  const anchors = [...document.querySelectorAll("div.grid > a")];

  await waitFor(() => anchors.slice(0, 2).every((a) => a.style.display === "none"), 2000, "blocked books hidden");
  await settle(200);

  assert.equal(grid.dataset.nsbEmptyRow, undefined, "row keeps at least one card: no collapse");
  assert.equal(grid.style.display, "");
  assert.equal(anchors[2].style.display, "");
});

test("(A안) Swiper slide collapses cleanly on hide and restores its inline style", async () => {
  const slide = (id, title, style) => `
    <div class="swiper-slide" id="slide-${id}" style="${style}">
      <div class="Book__StyledBookWrapper">
        <div class="Book__StyledBookWrapperInner">
          <a href="/v4/book/${id}"><img alt="cover"></a>
          <a href="/v4/book/${id}">${title}</a>
        </div>
      </div>
    </div>`;
  const html = `
    <main>
      <h1>어떤 책의 상세 페이지 제목</h1>
      <div class="meta"><span>출판사</span><span>칼리오페북스</span></div>
    </main>
    <section class="carousel">
      <div class="swiper-wrapper">
        ${slide("c1", "캐러셀 책 하나의 긴 제목", "margin-right: 12px; width: 150px;")}
        ${slide("c2", "캐러셀 책 둘의 긴 제목", "margin-right: 12px;")}
      </div>
    </section>`;

  const { document, syncStore, notifyStorageChange } = await boot({ url: DETAIL_URL, html });
  const s1 = document.getElementById("slide-c1");
  const s2 = document.getElementById("slide-c2");

  await waitFor(() => s1.querySelector(":scope > .nsb-tools") && s2.querySelector(":scope > .nsb-tools"), 2000, "toolbars");
  click(s1.querySelector(".nsb-tools button:nth-child(2)")); // 이 책 숨기기

  await waitFor(() => s1.style.display === "none", 2000, "slide hidden");
  assert.equal(s1.style.getPropertyPriority("display"), "important", "display collapses with !important");
  assert.equal(s1.style.getPropertyValue("margin-right"), "0px");
  assert.equal(s1.style.getPropertyPriority("margin-right"), "important");
  assert.equal(s1.style.getPropertyPriority("margin-left"), "important");
  // The untouched slide keeps its own inline margin.
  assert.equal(s2.style.display, "");
  assert.equal(s2.style.getPropertyValue("margin-right"), "12px");

  // Unblock the book -> the slide must come back with its original inline style.
  syncStore.hiddenBooks = [];
  notifyStorageChange("sync", { hiddenBooks: { newValue: [] } });
  await waitFor(() => s1.style.display !== "none", 2000, "slide restored");
  assert.equal(s1.getAttribute("style"), "margin-right: 12px; width: 150px;", "original inline style restored verbatim");
  assert.equal(s1.style.getPropertyValue("margin-right"), "12px");
});
