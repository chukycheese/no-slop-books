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

test("(a) listing: toolbars per book; hiding one book keeps article and siblings", async () => {
  const { document } = await boot({ url: LIST_URL, html: gridListingHtml() });
  await settle(200);

  const anchors = [...document.querySelectorAll("div.grid > a")];
  assert.equal(anchors.length, 45);
  await waitFor(
    () => anchors.every((a) => a.querySelector(":scope > .nsb-tools")),
    2000,
    "all toolbars"
  );
  assert.equal(anchors.filter((a) => a.querySelector(":scope > .nsb-tools")).length, 45, "every book gets its own toolbar");

  // Click "이 책 숨기기" on the first card.
  const bookBtn = anchors[0].querySelector(".nsb-tools button:nth-child(2)");
  assert.equal(bookBtn.textContent, "이 책 숨기기");
  click(bookBtn);
  await waitFor(() => anchors[0].style.display === "none", 2000, "book hidden");

  assert.equal(anchors[0].style.display, "none", "clicked book is hidden");
  const article = document.querySelector("article[data-article-value='total']");
  assert.notEqual(article.style.display, "none", "the whole article must survive");
  const hiddenCount = anchors.filter((a) => a.style.display === "none").length;
  assert.equal(hiddenCount, 1, "exactly one book hidden");
});

test("(a) listing: publisher block via detail fetch fallback hides only that book", async () => {
  const detailHtml = "<html><body><div>출판사</div><div>칼리오페북스</div></body></html>";
  const detailHtmlByUrl = { "https://www.millie.co.kr/v4/book/b7": detailHtml };
  const { document, syncStore } = await boot({ url: LIST_URL, html: gridListingHtml(), detailHtmlByUrl });
  await settle(200);

  const anchors = [...document.querySelectorAll("div.grid > a")];
  const target = anchors[7];
  const pubBtn = target.querySelector(".nsb-tools button:nth-child(1)");
  click(pubBtn);
  await waitFor(() => target.style.display === "none", 2000, "publisher book hidden");

  assert.ok(
    syncStore.publishers.map((p) => p.toLowerCase()).includes("칼리오페북스"),
    "publisher parsed from fetched detail page is saved"
  );
  assert.equal(target.style.display, "none", "the matching book is hidden");
  const hiddenCount = anchors.filter((a) => a.style.display === "none").length;
  assert.equal(hiddenCount, 1, "only the matching book is hidden");
  const article = document.querySelector("article[data-article-value='total']");
  assert.notEqual(article.style.display, "none");
});
