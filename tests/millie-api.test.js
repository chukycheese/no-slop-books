"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, waitFor, click, sleep } = require("./helpers");

const LIST_URL = "https://www.millie.co.kr/v4/now/new-books/total";

function gridHtml(entries) {
  return `<article data-article-value="total"><div class="grid items-start gap-x-12 pb-20">${entries
    .map(([id]) => `<a id="${id}" href="/v4/book/${id}" data-content-type="book-link">new book ${id} with a long title</a>`)
    .join("")}</div></article>`;
}

test("millie getDetailFetchSpec targets the public JSON API with credentials omitted", async () => {
  const { window } = await boot({ url: LIST_URL, html: "<div>empty</div>" });
  const adapter = window.NoSlopBooks.getAdapter(window.location.hostname);

  const spec = adapter.getDetailFetchSpec("/v4/book/칼리오페1", "millie:칼리오페1");
  assert.equal(spec.url, `https://apis.millie.co.kr/v3/content/detail/book/${encodeURIComponent("칼리오페1")}/`);
  assert.equal(spec.init.credentials, "omit");

  const specFromBookId = adapter.getDetailFetchSpec(null, "millie:abc123");
  assert.equal(specFromBookId.url, "https://apis.millie.co.kr/v3/content/detail/book/abc123/");
});

test("millie parseDetailApiResponse extracts publisher and AI disclosure, ignores is_ai_use", async () => {
  const { window } = await boot({ url: LIST_URL, html: "<div>empty</div>" });
  const adapter = window.NoSlopBooks.getAdapter(window.location.hostname);

  const plain = adapter.parseDetailApiResponse({
    publisher: "칼리오페북스",
    book_report: "좋은 책입니다.",
    is_ai_use: true // Millie's own AI features — must not trigger AI-book hiding
  });
  assert.equal(plain.publisher, "칼리오페북스");
  assert.equal(plain.ai, false, "is_ai_use alone must not flag AI-authored");
  assert.equal(plain.source, "api");

  const disclosed = adapter.parseDetailApiResponse({
    publisher: "열린책들",
    book_report: "본 도서는 생성형 인공지능(AI) 기술을 활용하여 제작되었습니다."
  });
  assert.equal(disclosed.ai, true, "generic AI disclosure in report text is detected");

  const empty = adapter.parseDetailApiResponse({ publisher: "" });
  assert.equal(empty.publisher, null);
  assert.equal(adapter.parseDetailApiResponse(null), null);
});

test("stale { publisher: null } cache entries are invalidated and refetched via API", async () => {
  const { document, fetchLog, localStore } = await boot({
    url: LIST_URL,
    html: gridHtml([["stale1"]]),
    detailHtmlByUrl: {
      "https://apis.millie.co.kr/v3/content/detail/book/stale1/": {
        publisher: "칼리오페북스",
        book_report: "책 소개",
        is_ai_use: true
      }
    },
    sync: { publishers: ["칼리오페북스"] }
  });
  // Simulate an entry cached by the old HTML scraper: no publisher, not api-sourced.
  localStore.aiCache["millie:stale1"] = { ai: false, publisher: null, checkedAt: Date.now() - 1000 };
  await waitFor(
    () => document.getElementById("stale1").style.display === "none",
    2000,
    "stale-cached book refetched and hidden"
  );
  const apiCalls = fetchLog.filter((c) => c.url.includes("apis.millie.co.kr"));
  assert.equal(apiCalls.length, 1, "exactly one API refetch happened");
  assert.equal(apiCalls[0].credentials, "omit");
  assert.equal(localStore.aiCache["millie:stale1"].source, "api", "cache upgraded to api source");
});

test("fresh api-sourced cache entries are NOT refetched", async () => {
  const { document, fetchLog } = await boot({
    url: LIST_URL,
    html: gridHtml([["fresh1"]]),
    detailHtmlByUrl: {
      "https://apis.millie.co.kr/v3/content/detail/book/fresh1/": { publisher: "칼리오페북스" }
    },
    sync: { publishers: ["칼리오페북스"] },
    local: {
      aiCache: {
        "millie:fresh1": { ai: false, publisher: "칼리오페북스", source: "api", checkedAt: Date.now() }
      }
    }
  });
  await waitFor(() => document.getElementById("fresh1").style.display === "none", 2000, "hidden from fresh cache");
  assert.equal(
    fetchLog.filter((c) => c.url.includes("apis.millie.co.kr")).length,
    0,
    "fresh api cache answers without any network call"
  );
});

test("(e2e) hiding 3 books of a publisher via the icon suggests blocking it; blocking keeps others", async () => {
  const books = [
    ["b1", "칼리오페북스"],
    ["b2", "칼리오페북스"],
    ["b3", "칼리오페북스"],
    ["b4", "열린책들"],
    ["b5", "열린책들"]
  ];
  const detailHtmlByUrl = {};
  for (const [id, publisher] of books) {
    detailHtmlByUrl[`https://apis.millie.co.kr/v3/content/detail/book/${id}/`] = {
      publisher,
      book_report: `${id} 책 소개 텍스트입니다.`,
      is_ai_use: true
    };
  }
  const { document, fetchLog, syncStore } = await boot({
    url: LIST_URL,
    html: gridHtml(books),
    detailHtmlByUrl
  });

  const anchors = [...document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors.every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");

  // Hide the three 칼리오페북스 books one by one with the single icon; the
  // publisher is unknown in the DOM and joins the count via the JSON API.
  for (const anchor of anchors.slice(0, 3)) {
    click(anchor.querySelector(".nsb-tools button"));
    await waitFor(() => anchor.style.display === "none", 2000, "book hidden");
  }

  await waitFor(() => document.querySelector(".nsb-suggest-toast"), 3000, "suggestion toast after 3 distinct books");
  const toast = document.querySelector(".nsb-suggest-toast");
  assert.match(toast.textContent, /'칼리오페북스' 책을 3권 숨겼습니다/);

  const pubBtn = [...toast.querySelectorAll("button")].find((b) => b.textContent === "출판사 숨기기");
  click(pubBtn);
  await waitFor(() => syncStore.publishers.includes("칼리오페북스"), 2000, "publisher saved");
  await sleep(120);

  const hidden = anchors.filter((a) => a.style.display === "none");
  assert.equal(hidden.length, 3, "exactly the three 칼리오페북스 books are hidden");
  assert.deepEqual(
    anchors.map((a, i) => [books[i][1], a.style.display === "none"]),
    [["칼리오페북스", true], ["칼리오페북스", true], ["칼리오페북스", true], ["열린책들", false], ["열린책들", false]],
    "same-publisher books hidden, others kept"
  );
  assert.ok(
    fetchLog.filter((c) => c.url.includes("apis.millie.co.kr")).length >= 5,
    "all five cards got background publisher lookups"
  );
  assert.ok(
    fetchLog.every((c) => !c.url.includes("apis.millie.co.kr") || c.credentials === "omit"),
    "API calls never send cookies"
  );
});
