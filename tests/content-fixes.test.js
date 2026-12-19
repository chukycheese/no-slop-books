"use strict";

// CKCZ-247: hiddenBooks FIFO cap, visible quota-failure flag, aiCache pruning.
// CKCZ-248: author matching uses whole tokens; keyword matching stays substring.

const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, settle, waitFor, click, sleep } = require("./helpers");

const LIST_URL = "https://www.millie.co.kr/v4/now/new-books/total";

function gridHtml(entries) {
  return `<article data-article-value="total"><div class="grid items-start gap-x-12 pb-20">${entries
    .map(([id, text]) =>
      `<a id="${id}" href="/v4/book/${id}" data-content-type="book-link">${text}</a>`)
    .join("")}</div></article>`;
}

test("hidden books are capped at the newest 300 (FIFO) (CKCZ-247)", async () => {
  const seed = Array.from({ length: 300 }, (_, i) => `millie:seed-${i}`);
  const { document, writeLogs } = await boot({
    url: LIST_URL,
    html: gridHtml([["h1", "새로 숨길 책 하나의 아주 긴 제목"]]),
    sync: { hiddenBooks: seed }
  });
  await settle(150);
  const anchor = document.querySelector("div.grid > a");
  await waitFor(() => anchor.querySelector(":scope > .nsb-tools"), 2000, "toolbar");

  click(anchor.querySelector(".nsb-tools button"));
  await waitFor(() => anchor.style.display === "none", 2000, "hidden");
  await waitFor(
    () => writeLogs.sync.some((l) => l.hiddenBooks && l.hiddenBooks.length === 300),
    2000,
    "capped write"
  );
  const written = writeLogs.sync.find((l) => l.hiddenBooks && l.hiddenBooks.length === 300).hiddenBooks;
  assert.equal(written[0], "millie:seed-1", "oldest seed dropped");
  assert.equal(written[299], "millie:h1", "newest hide appended");
});

test("a failed sync write is surfaced for the popup warning (CKCZ-247)", async () => {
  const { window, document, writeLogs } = await boot({
    url: LIST_URL,
    html: gridHtml([["q1", "새로 숨길 책 하나의 아주 긴 제목"]])
  });
  await settle(150);
  const anchor = document.querySelector("div.grid > a");
  await waitFor(() => anchor.querySelector(":scope > .nsb-tools"), 2000, "toolbar");

  // Simulate the 8KB item quota rejecting the write.
  window.chrome.storage.sync.set = async () => {
    throw new Error("QUOTA_BYTES_PER_ITEM exceeded");
  };
  click(anchor.querySelector(".nsb-tools button"));
  await waitFor(() => anchor.style.display === "none", 2000, "hidden despite quota error");
  await waitFor(
    () => writeLogs.local.some((l) => l.syncWriteFailedAt > 0),
    2000,
    "quota failure recorded for the popup"
  );
});

test("expired aiCache entries are pruned on load (CKCZ-247)", async () => {
  const now = Date.now();
  const { localStore } = await boot({
    url: LIST_URL,
    html: "<article></article>",
    local: {
      aiCache: {
        "millie:expired": { ai: false, publisher: "민음사", source: "api", checkedAt: now - 8 * 24 * 60 * 60 * 1000 },
        "millie:fresh": { ai: false, publisher: "칼리오페북스", source: "api", checkedAt: now - 1000 }
      }
    }
  });
  await settle(150);
  await waitFor(() => !("millie:expired" in localStore.aiCache), 2000, "expired entry pruned");
  assert.ok(localStore.aiCache["millie:fresh"], "fresh entry kept");
});

test("author matching uses whole tokens; keyword matching stays substring (CKCZ-248)", async () => {
  const { document } = await boot({
    url: LIST_URL,
    html: gridHtml([
      ["a1", "김영한 지음, 아주 긴 책 제목이 여기에 들어갑니다"],
      ["a2", "김영 지음, 아주 긴 책 제목이 여기에 들어갑니다"],
      ["a3", "ai생성된 이야기, 아주 긴 책 제목이 여기에 들어갑니다"]
    ]),
    sync: { authors: ["김영"], keywords: ["ai생성"] }
  });
  await settle(150);
  const anchors = [...document.querySelectorAll("div.grid > a")];
  // Keyword "ai생성" still hides "ai생성된..." (substring), and the author
  // "김영" hides the exact-name card.
  await waitFor(
    () => anchors[1].style.display === "none" && anchors[2].style.display === "none",
    2000,
    "author/keyword matches hidden"
  );
  assert.notEqual(anchors[0].style.display, "none", "author 김영 must not hide 김영한");
});
