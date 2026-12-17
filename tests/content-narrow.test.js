"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, waitFor } = require("./helpers");

const LIST_URL = "https://www.millie.co.kr/v4/now/new-books/total";

test("(d) narrow cover (<150px) stacks .nsb-tools vertically, wide stays horizontal", async () => {
  const html = `
    <article data-article-value="total"><div class="grid items-start gap-x-12 pb-20">
      <a id="narrow" href="/v4/book/n1" data-content-type="book-link">narrow cover book with a long title</a>
      <a id="wide" href="/v4/book/w1" data-content-type="book-link">wide cover book with a long title</a>
    </div></article>`;
  const { document } = await boot({ url: LIST_URL, html });

  // Simulate rendered widths before the first scan runs.
  document.getElementById("narrow").getBoundingClientRect = () => ({ width: 100 });
  document.getElementById("wide").getBoundingClientRect = () => ({ width: 320 });

  await waitFor(
    () => document.getElementById("narrow").querySelector(":scope > .nsb-tools") &&
      document.getElementById("wide").querySelector(":scope > .nsb-tools"),
    2000,
    "toolbars injected"
  );

  const narrowBar = document.getElementById("narrow").querySelector(".nsb-tools");
  assert.equal(narrowBar.style.flexDirection, "column", "narrow bar stacks vertically");
  assert.equal(narrowBar.style.alignItems, "flex-end", "narrow bar right-aligns buttons");
  assert.equal(narrowBar.dataset.nsbNarrow, "1");
  const narrowBtns = narrowBar.querySelectorAll("button");
  assert.equal(narrowBtns[0].style.fontSize, "10px", "compact font on narrow bar");
  assert.equal(narrowBtns[0].style.padding, "1px 5px", "compact padding on narrow bar");

  const wideBar = document.getElementById("wide").querySelector(".nsb-tools");
  assert.equal(wideBar.style.flexDirection, "", "wide bar keeps horizontal row layout");
  assert.equal(wideBar.dataset.nsbNarrow, undefined);
  const wideBtns = wideBar.querySelectorAll("button");
  assert.equal(wideBtns[0].style.fontSize, "11px");
  assert.equal(wideBtns[0].style.padding, "2px 7px");
});
