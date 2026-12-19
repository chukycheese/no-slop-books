"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, settle, waitFor, click } = require("./helpers");

const LIST_URL = "https://www.millie.co.kr/v4/now/new-books/total";

function gridListingHtml(count = 45) {
  const links = Array.from({ length: count }, (_, i) =>
    `<a href="/v4/book/b${i}" data-content-type="book-link">new book number ${i} with a long title</a>`
  ).join("");
  return `<article data-article-value="total"><div class="grid items-start gap-x-12 pb-20">${links}</div></article>`;
}

test("(a) listing: single hide icon per book; hiding one book keeps article and siblings", async () => {
  const { document, syncStore } = await boot({ url: LIST_URL, html: gridListingHtml() });
  await settle(200);

  const anchors = [...document.querySelectorAll("div.grid > a")];
  assert.equal(anchors.length, 45);
  await waitFor(
    () => anchors.every((a) => a.querySelector(":scope > .nsb-tools")),
    2000,
    "all toolbars"
  );
  assert.equal(anchors.filter((a) => a.querySelector(":scope > .nsb-tools")).length, 45, "every book gets its own toolbar");

  // One compact icon button per card; no publisher text button on listings.
  const btn = anchors[0].querySelector(".nsb-tools button");
  assert.equal(anchors[0].querySelectorAll(".nsb-tools button").length, 1, "exactly one toolbar button");
  assert.equal(btn.className, "nsb-hide-icon");
  assert.equal(btn.title, "이 책 숨기기", "hover tooltip names the single action");
  assert.equal(btn.getAttribute("aria-label"), "이 책 숨기기");
  assert.ok(!anchors[0].textContent.includes("출판사 숨기기"), "no publisher text button on cards");

  // Click the icon: the book hides immediately and an undo toast appears.
  click(btn);
  await waitFor(() => anchors[0].style.display === "none", 2000, "book hidden");
  assert.ok(syncStore.hiddenBooks.includes("millie:b0"), "hidden book persisted");
  await waitFor(() => document.querySelector(".nsb-undo-toast"), 2000, "undo toast");
  const undoBtn = document.querySelector(".nsb-undo-toast .nsb-toast-btn");
  assert.equal(undoBtn.textContent, "실행 취소");

  const article = document.querySelector("article[data-article-value='total']");
  assert.notEqual(article.style.display, "none", "the whole article must survive");
  const hiddenCount = anchors.filter((a) => a.style.display === "none").length;
  assert.equal(hiddenCount, 1, "exactly one book hidden");

  // Undo restores the card and the persisted state.
  click(undoBtn);
  await waitFor(() => anchors[0].style.display !== "none", 2000, "book restored");
  await waitFor(() => !syncStore.hiddenBooks.includes("millie:b0"), 2000, "hiddenBooks reverted");
  await waitFor(() => !document.querySelector(".nsb-undo-toast"), 2000, "toast dismissed");
  assert.equal(anchors.filter((a) => a.style.display === "none").length, 0, "no books hidden after undo");
});

test("(a) listing: 3 distinct hidden books of one publisher suggest blocking it (HTML detail fallback)", async () => {
  const detailHtml = "<html><body><div>출판사</div><div>칼리오페북스</div></body></html>";
  const detailHtmlByUrl = {};
  for (const id of ["b0", "b1", "b2"]) {
    detailHtmlByUrl[`https://www.millie.co.kr/v4/book/${id}`] = detailHtml;
  }
  const { document, syncStore } = await boot({ url: LIST_URL, html: gridListingHtml(), detailHtmlByUrl });
  await settle(200);

  const anchors = [...document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors.slice(0, 3).every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");

  // Hide three different books of the same (API-scraped) publisher.
  for (const anchor of anchors.slice(0, 3)) {
    click(anchor.querySelector(".nsb-tools button"));
    await waitFor(() => anchor.style.display === "none", 2000, "book hidden");
  }

  await waitFor(() => document.querySelector(".nsb-suggest-toast"), 3000, "suggestion toast");
  const toast = document.querySelector(".nsb-suggest-toast");
  assert.match(
    toast.textContent,
    /'칼리오페북스' 책을 3권 숨겼습니다\. 이 출판사 책을 모두 숨길까요\?/
  );

  // [출판사 숨기기] blocks the publisher.
  const pubBtn = [...toast.querySelectorAll("button")].find((b) => b.textContent === "출판사 숨기기");
  click(pubBtn);
  await waitFor(() => syncStore.publishers.includes("칼리오페북스"), 2000, "publisher saved");
  await waitFor(() => !document.querySelector(".nsb-suggest-toast"), 2000, "toast closed");

  const hidden = anchors.filter((a) => a.style.display === "none");
  assert.equal(hidden.length, 3, "only the three same-publisher books are hidden");
  const article = document.querySelector("article[data-article-value='total']");
  assert.notEqual(article.style.display, "none");
});
