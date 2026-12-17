"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, settle, waitFor, click } = require("./helpers");

const DETAIL_URL = "https://www.millie.co.kr/v4/book/main-book-1";

function slide(id, title) {
  return `
    <div class="swiper-slide">
      <div class="Book__StyledBookWrapper">
        <div class="Book__StyledBookWrapperInner">
          <a href="/v4/book/${id}"><img alt="cover"></a>
          <a href="/v4/book/${id}">${title}</a>
        </div>
      </div>
    </div>`;
}

function detailHtml() {
  return `
    <main>
      <h1>어떤 책의 상세 페이지 제목</h1>
      <div class="meta"><span>출판사</span><span>칼리오페북스</span></div>
      <p>책 소개가 여기에 아주 길게 들어갑니다. 내용이 충분히 길어야 합니다.</p>
    </main>
    <section class="carousel">
      <div class="swiper-wrapper">${slide("c1", "캐러셀 책 하나의 긴 제목")}${slide("c2", "캐러셀 책 둘의 긴 제목")}</div>
    </section>`;
}

test("(b) detail: body control attaches with DOM-parsed publisher; carousel cards scanned", async () => {
  const { window, document, syncStore } = await boot({ url: DETAIL_URL, html: detailHtml() });
  const adapter = window.NoSlopBooks.getAdapter(window.location.hostname);
  assert.equal(adapter.isDetailPage(), true);
  await waitFor(() => document.querySelector(".nsb-detail-tools"), 2000, "detail panel");

  const meta = document.querySelector(".meta");
  const panel = meta.querySelector(":scope > .nsb-detail-tools");
  assert.ok(panel, "panel sits inside the publisher meta row");
  const status = panel.querySelector("span");
  assert.match(status.textContent, /출판사: 칼리오페북스/);
  const pubBtn0 = panel.querySelectorAll("button")[0];
  assert.equal(pubBtn0.textContent, "출판사 숨기기");

  // Carousel slides each get exactly one toolbar; no nested duplicate toolbars.
  await waitFor(
    () => [...document.querySelectorAll(".swiper-slide")].every((s) => s.querySelector(":scope > .nsb-tools")),
    2000,
    "carousel toolbars"
  );
  const bars = document.querySelectorAll(".nsb-tools");
  assert.equal(bars.length, 2, "one toolbar per carousel book");
  for (const bar of bars) {
    assert.equal(bar.parentElement.querySelectorAll(".nsb-tools").length, 1, "no duplicate toolbar");
  }

  // The detail body itself is not a hideable card and stays visible.
  const h1 = document.querySelector("h1");
  assert.notEqual(h1.closest("main").style.display, "none");

  // "출판사 숨기기" in the panel uses the DOM-parsed publisher.
  const pubBtn = panel.querySelectorAll("button")[0];
  click(pubBtn);
  await settle(150);
  assert.ok(syncStore.publishers.includes("칼리오페북스"), "publisher saved from body DOM (no fetch needed)");
});

test("(b) detail: '이 책 숨기기' records the book and never hides the body", async () => {
  const { document, syncStore } = await boot({ url: DETAIL_URL, html: detailHtml() });
  await waitFor(() => document.querySelector(".nsb-detail-tools"), 2000, "detail panel");

  const panel = document.querySelector(".nsb-detail-tools");
  const bookBtn = panel.querySelectorAll("button")[1];
  click(bookBtn);
  await settle(150);

  assert.ok(syncStore.hiddenBooks.includes("millie:main-book-1"), "current book recorded as hidden");
  const main = document.querySelector("main");
  assert.notEqual(main.style.display, "none", "detail body must not be hidden");
  await waitFor(() => bookBtn.textContent === "숨김 해제", 2000, "toggle label");
  assert.match(panel.querySelector("span").textContent, /이 책 숨김/);

  // Toggle back.
  click(bookBtn);
  await settle(150);
  assert.ok(!syncStore.hiddenBooks.includes("millie:main-book-1"), "unhide removes the book");
});

test("(b) detail: carousel cards of the current book are excluded from hiding", async () => {
  // A carousel that repeats the current book must not become a hideable card.
  const html = detailHtml().replace(
    slide("c1", "캐러셀 책 하나의 긴 제목"),
    slide("main-book-1", "지금 보고 있는 책 자신의 긴 제목")
  );
  const { document, syncStore } = await boot({ url: DETAIL_URL, html });
  syncStore.hiddenBooks = ["millie:main-book-1"];
  await settle(300);

  const main = document.querySelector("main");
  assert.notEqual(main.style.display, "none", "body with current-book links is not hidden");
  const currentBookSlides = [...document.querySelectorAll(".swiper-slide")].filter((s) =>
    s.querySelector("a[href='/v4/book/main-book-1']")
  );
  for (const s of currentBookSlides) {
    assert.notEqual(s.style.display, "none", "slide showing the current book is not hidden");
  }
});
