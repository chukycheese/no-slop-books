"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, settle, waitFor, click } = require("./helpers");

const LIST_URL = "https://www.millie.co.kr/v4/now/new-books/total";

test("(d) narrow cover (<150px): single compact icon button stays usable", async () => {
  const html = `
    <article data-article-value="total"><div class="grid items-start gap-x-12 pb-20">
      <a id="narrow" href="/v4/book/n1" data-content-type="book-link">narrow cover book with a long title</a>
      <a id="wide" href="/v4/book/w1" data-content-type="book-link">wide cover book with a long title</a>
    </div></article>`;
  const { document, syncStore } = await boot({ url: LIST_URL, html });

  // Simulate rendered widths before the first scan runs.
  document.getElementById("narrow").getBoundingClientRect = () => ({ width: 100 });
  document.getElementById("wide").getBoundingClientRect = () => ({ width: 320 });

  await waitFor(
    () => document.getElementById("narrow").querySelector(":scope > .nsb-tools") &&
      document.getElementById("wide").querySelector(":scope > .nsb-tools"),
    2000,
    "toolbars injected"
  );

  for (const id of ["narrow", "wide"]) {
    const bar = document.getElementById(id).querySelector(".nsb-tools");
    const btns = bar.querySelectorAll("button");
    assert.equal(btns.length, 1, `${id}: one icon button only`);
    const btn = btns[0];
    assert.equal(btn.className, "nsb-hide-icon");
    assert.equal(btn.style.width, "26px", `${id}: compact 26px icon`);
    assert.equal(btn.style.height, "26px", `${id}: compact 26px icon`);
    assert.equal(btn.title, "이 책 숨기기", `${id}: tooltip names the action`);
    assert.equal(bar.style.top, "6px", `${id}: default top-right anchor`);
  }

  // The icon still hides the book on a narrow cover.
  const narrowBtn = document.getElementById("narrow").querySelector(".nsb-tools button");
  click(narrowBtn);
  await waitFor(() => document.getElementById("narrow").style.display === "none", 2000, "narrow book hidden");
  await waitFor(() => document.querySelector(".nsb-undo-toast"), 2000, "undo toast shown");
  assert.ok(syncStore.hiddenBooks.includes("millie:n1"));
});

test("(d) icon button hover/focus emphasis is provided via injected stylesheet", async () => {
  const html = `
    <article data-article-value="total"><div class="grid items-start gap-x-12 pb-20">
      <a href="/v4/book/n1" data-content-type="book-link">narrow cover book with a long title</a>
    </div></article>`;
  const { document } = await boot({ url: LIST_URL, html });
  await waitFor(() => document.querySelector(".nsb-hide-icon"), 2000, "icon button");

  const style = document.getElementById("nsb-toast-styles");
  assert.ok(style, "content.js injects a style block");
  assert.match(style.textContent, /\.nsb-hide-icon:hover/, "hover emphasis rule exists");
  assert.match(style.textContent, /rgba\(15,\s*23,\s*42,\s*0\.85\)/, "hover uses the stronger emphasis background");
});
