"use strict";

// CKCZ-240: single hide icon, immediate hide + undo toast, and the
// "3 distinct hidden books of one publisher" suggestion flow.

const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, settle, waitFor, click, sleep } = require("./helpers");

const LIST_URL = "https://www.millie.co.kr/v4/now/new-books/total";
const DETAIL_URL = "https://www.millie.co.kr/v4/book/main-book-1";

function gridHtml(entries, { withPublisher = false } = {}) {
  return `<article data-article-value="total"><div class="grid items-start gap-x-12 pb-20">${entries
    .map(([id, publisher]) =>
      withPublisher
        ? `<a id="${id}" href="/v4/book/${id}" data-content-type="book-link"><span class="publisher">${publisher}</span> book ${id} with a long title</a>`
        : `<a id="${id}" href="/v4/book/${id}" data-content-type="book-link">new book ${id} with a long title</a>`
    )
    .join("")}</div></article>`;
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

async function clickHideAndWait(anchor, document) {
  click(anchor.querySelector(".nsb-tools button"));
  await waitFor(() => anchor.style.display === "none", 2000, "book hidden");
}

function suggestToastButtons(document) {
  const toast = document.querySelector(".nsb-suggest-toast");
  return toast ? [...toast.querySelectorAll("button")] : [];
}

test("counting is per distinct book: hide→undo→re-hide of one book never overcounts", async () => {
  // DOM publishers make the counting synchronous and deterministic.
  const books = [["d1", "민음사"], ["d2", "민음사"], ["d3", "민음사"]];
  const { document, syncStore } = await boot({
    url: LIST_URL,
    html: gridHtml(books, { withPublisher: true })
  });
  await settle(150);
  const anchors = [...document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors.every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");

  // Hide d1, undo, hide it again: still one distinct book.
  await clickHideAndWait(anchors[0], document);
  click(document.querySelector(".nsb-undo-toast .nsb-toast-btn"));
  await waitFor(() => anchors[0].style.display !== "none", 2000, "book restored");
  await waitFor(() => !syncStore.hiddenBooks.includes("millie:d1"), 2000, "hiddenBooks reverted");
  await clickHideAndWait(anchors[0], document);
  await clickHideAndWait(anchors[1], document);

  await sleep(250);
  assert.equal(document.querySelector(".nsb-suggest-toast"), null, "2 distinct books: no suggestion yet");

  await clickHideAndWait(anchors[2], document);
  await waitFor(() => document.querySelector(".nsb-suggest-toast"), 2000, "suggestion at 3 distinct books");
  const toast = document.querySelector(".nsb-suggest-toast");
  assert.match(toast.textContent, /'민음사' 책을 3권 숨겼습니다\. 이 출판사 책을 모두 숨길까요\?/);
  const labels = suggestToastButtons(document).map((b) => b.textContent);
  assert.deepEqual(labels, ["출판사 숨기기", "닫기", "이 출판사는 묻지 않기"]);
});

test("undo drops the count back and retires the open suggestion", async () => {
  const books = [["u1", "민음사"], ["u2", "민음사"], ["u3", "민음사"]];
  const { document } = await boot({ url: LIST_URL, html: gridHtml(books, { withPublisher: true }) });
  await settle(150);
  const anchors = [...document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors.every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");

  await clickHideAndWait(anchors[0], document);
  await clickHideAndWait(anchors[1], document);
  await clickHideAndWait(anchors[2], document);
  await waitFor(() => document.querySelector(".nsb-suggest-toast"), 2000, "suggestion shown");

  // Undo the last hide: the question no longer applies.
  click(document.querySelector(".nsb-undo-toast .nsb-toast-btn"));
  await waitFor(() => !document.querySelector(".nsb-suggest-toast"), 2000, "suggestion retired on undo");
  await waitFor(() => anchors[2].style.display !== "none", 2000, "card restored");

  // Re-hiding the same book re-reaches 3 distinct books and asks again
  // (the shown marker was cleared, the undo did not silently swallow it).
  await clickHideAndWait(anchors[2], document);
  await waitFor(() => document.querySelector(".nsb-suggest-toast"), 2000, "suggestion re-shown at 3");
});

test("cards without a DOM publisher hide immediately and join the count when the lookup resolves", async () => {
  const books = [["g1", "칼리오페북스"], ["g2", "칼리오페북스"], ["g3", "칼리오페북스"]];
  const { window, document } = await boot({ url: LIST_URL, html: gridHtml(books), detailHtmlByUrl: apiFor(books) });

  // Gate the publisher API so lookups stay pending while we assert.
  let releaseGate;
  const gate = new Promise((resolve) => { releaseGate = resolve; });
  const realFetch = window.fetch;
  window.fetch = async (input, init) => {
    if (String(input).includes("apis.millie.co.kr")) await gate;
    return realFetch(input, init);
  };

  await settle(100);
  const anchors = [...document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors.every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");

  await clickHideAndWait(anchors[0], document);
  await clickHideAndWait(anchors[1], document);
  assert.equal(document.querySelector(".nsb-suggest-toast"), null, "no publisher resolved yet: no suggestion");

  releaseGate();
  await clickHideAndWait(anchors[2], document);
  await waitFor(() => document.querySelector(".nsb-suggest-toast"), 3000, "suggestion after async lookups");
  assert.match(document.querySelector(".nsb-suggest-toast").textContent, /'칼리오페북스' 책을 3권/);
});

test("an undo during a pending lookup keeps the book out of the count", async () => {
  const books = [["w1", "칼리오페북스"], ["w2", "칼리오페북스"], ["w3", "칼리오페북스"], ["w4", "칼리오페북스"]];
  const { window, document } = await boot({ url: LIST_URL, html: gridHtml(books), detailHtmlByUrl: apiFor(books) });

  let releaseGate;
  const gate = new Promise((resolve) => { releaseGate = resolve; });
  const realFetch = window.fetch;
  window.fetch = async (input, init) => {
    if (String(input).includes("apis.millie.co.kr")) await gate;
    return realFetch(input, init);
  };

  await settle(100);
  const anchors = [...document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors.slice(0, 3).every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");

  await clickHideAndWait(anchors[0], document);
  // Undo while w1's publisher lookup is still pending.
  click(document.querySelector(".nsb-undo-toast .nsb-toast-btn"));
  await waitFor(() => anchors[0].style.display !== "none", 2000, "w1 restored");
  releaseGate();

  // w2, w3 resolve now (2 distinct). w4 brings it to exactly 3 distinct
  // books; if the undone w1 leaked into the count, the toast would fire
  // early at w3.
  await clickHideAndWait(anchors[1], document);
  await clickHideAndWait(anchors[2], document);
  await sleep(300);
  assert.equal(document.querySelector(".nsb-suggest-toast"), null, "undone book not counted");

  await clickHideAndWait(anchors[3], document);
  await waitFor(() => document.querySelector(".nsb-suggest-toast"), 3000, "suggestion at true 3rd book");
});

test("[닫기] persists the dismissal; the same count stays quiet, a higher count asks again", async () => {
  const books = [["c1", "칼리오페북스"], ["c2", "칼리오페북스"], ["c3", "칼리오페북스"], ["c4", "칼리오페북스"]];
  const first = await boot({ url: LIST_URL, html: gridHtml(books), detailHtmlByUrl: apiFor(books) });
  await settle(150);
  const anchors = [...first.document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors.every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");

  await clickHideAndWait(anchors[0], first.document);
  await clickHideAndWait(anchors[1], first.document);
  await clickHideAndWait(anchors[2], first.document);
  await waitFor(() => first.document.querySelector(".nsb-suggest-toast"), 3000, "suggestion shown");

  const closeBtn = suggestToastButtons(first.document).find((b) => b.textContent === "닫기");
  click(closeBtn);
  await waitFor(() => !first.document.querySelector(".nsb-suggest-toast"), 2000, "toast closed");
  const saved = first.writeLogs.sync.find((l) => l.publisherSuggestionState)?.publisherSuggestionState;
  assert.ok(saved, "dismissal persisted to storage");
  assert.equal(saved["칼리오페북스"].action, "dismissed");
  assert.equal(saved["칼리오페북스"].count, 3);

  // Fresh session, same persisted state: hiding 3 books stays quiet...
  const state = { "칼리오페북스": { action: "dismissed", count: 3, at: Date.now() } };
  const second = await boot({
    url: LIST_URL,
    html: gridHtml(books),
    detailHtmlByUrl: apiFor(books),
    sync: { publisherSuggestionState: state }
  });
  await settle(150);
  const anchors2 = [...second.document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors2.every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");
  for (const anchor of anchors2.slice(0, 3)) {
    await clickHideAndWait(anchor, second.document);
  }
  await sleep(350);
  assert.equal(second.document.querySelector(".nsb-suggest-toast"), null, "dismissed count stays quiet");

  // ...but the 4th distinct book asks again.
  await clickHideAndWait(anchors2[3], second.document);
  await waitFor(() => second.document.querySelector(".nsb-suggest-toast"), 3000, "higher count asks again");
  assert.match(second.document.querySelector(".nsb-suggest-toast").textContent, /책을 4권 숨겼습니다/);
});

test("[이 출판사는 묻지 않기] persists and suppresses the suggestion across sessions", async () => {
  const books = [["n1", "칼리오페북스"], ["n2", "칼리오페북스"], ["n3", "칼리오페북스"], ["n4", "민음사"]];
  const first = await boot({ url: LIST_URL, html: gridHtml(books), detailHtmlByUrl: apiFor(books) });
  await settle(150);
  const anchors = [...first.document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors.every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");

  await clickHideAndWait(anchors[0], first.document);
  await clickHideAndWait(anchors[1], first.document);
  await clickHideAndWait(anchors[2], first.document);
  await waitFor(() => first.document.querySelector(".nsb-suggest-toast"), 3000, "suggestion shown");

  const neverBtn = suggestToastButtons(first.document).find((b) => b.textContent === "이 출판사는 묻지 않기");
  click(neverBtn);
  await waitFor(() => !first.document.querySelector(".nsb-suggest-toast"), 2000, "toast closed");
  const saved = first.writeLogs.sync.find((l) => l.publisherSuggestionState)?.publisherSuggestionState;
  assert.ok(saved, "don't-ask persisted to storage");
  assert.equal(saved["칼리오페북스"].action, "dontAsk");

  // A 4th book of the same publisher in the same session stays quiet too.
  await clickHideAndWait(anchors[3], first.document);
  await sleep(300);
  assert.equal(first.document.querySelector(".nsb-suggest-toast"), null);

  // Fresh session with the persisted don't-ask state: no toast, ever.
  const second = await boot({
    url: LIST_URL,
    html: gridHtml(books),
    detailHtmlByUrl: apiFor(books),
    sync: { publisherSuggestionState: saved }
  });
  await settle(150);
  const anchors2 = [...second.document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors2.every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");
  for (const anchor of anchors2.slice(0, 3)) {
    await clickHideAndWait(anchor, second.document);
  }
  await sleep(350);
  assert.equal(second.document.querySelector(".nsb-suggest-toast"), null, "don't-ask suppresses across sessions");
});

test("[출판사 숨기기] in the suggestion blocks the publisher immediately", async () => {
  const books = [["s1", "칼리오페북스"], ["s2", "칼리오페북스"], ["s3", "칼리오페북스"], ["s4", "민음사"]];
  const { document, syncStore } = await boot({
    url: LIST_URL,
    html: gridHtml(books, { withPublisher: true })
  });
  await settle(150);
  const anchors = [...document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors.every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");

  for (const anchor of anchors.slice(0, 3)) {
    await clickHideAndWait(anchor, document);
  }
  await waitFor(() => document.querySelector(".nsb-suggest-toast"), 2000, "suggestion shown");

  const pubBtn = suggestToastButtons(document).find((b) => b.textContent === "출판사 숨기기");
  click(pubBtn);
  await waitFor(() => syncStore.publishers.includes("칼리오페북스"), 2000, "publisher persisted");
  await waitFor(() => !document.querySelector(".nsb-suggest-toast"), 2000, "toast closed");
  // The fourth book (민음사) stays visible; the blocked publisher's card is
  // already hidden.
  assert.equal(anchors[3].style.display, "");
  assert.equal(anchors.filter((a) => a.style.display === "none").length, 3);
});

test("counts accumulate across bookstores (seeded kyobo + millie hides)", async () => {
  const books = [["m1", "민음사"]];
  const { document } = await boot({
    url: LIST_URL,
    html: gridHtml(books),
    detailHtmlByUrl: apiFor(books),
    sync: { hiddenBooks: ["millie:seed-a", "kyobo:seed-b"] },
    local: {
      aiCache: {
        "millie:seed-a": { ai: false, publisher: "민음사", source: "api", checkedAt: Date.now() },
        "kyobo:seed-b": { ai: false, publisher: "민음사", source: "api", checkedAt: Date.now() }
      }
    }
  });
  await settle(200);
  const anchor = document.querySelector("div.grid > a");
  await waitFor(() => anchor.querySelector(":scope > .nsb-tools"), 2000, "toolbar");

  await clickHideAndWait(anchor, document);
  await waitFor(() => document.querySelector(".nsb-suggest-toast"), 3000, "cross-store 3rd distinct book");
  assert.match(document.querySelector(".nsb-suggest-toast").textContent, /'민음사' 책을 3권 숨겼습니다/);
});

test("a publisher that is already blocked never triggers the suggestion (CKCZ-244)", async () => {
  const books = [
    ["b1", "민음사"], ["b2", "민음사"], ["b3", "민음사"],
    ["b4", "칼리오페북스"], ["b5", "칼리오페북스"], ["b6", "칼리오페북스"]
  ];
  const { document } = await boot({
    url: LIST_URL,
    html: gridHtml(books, { withPublisher: true }),
    sync: { publishers: ["민음사"] }
  });
  await settle(150);
  const anchors = [...document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors.every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");
  // 민음사 cards are hidden by the pre-blocked publisher; hiding their books
  // again is expected behaviour and must not ask to block them.
  for (const anchor of anchors.slice(0, 3)) {
    click(anchor.querySelector(".nsb-tools button"));
    await waitFor(() => document.querySelector(".nsb-undo-toast"), 2000, "undo toast");
  }
  await sleep(400);
  assert.equal(document.querySelector(".nsb-suggest-toast"), null, "blocked publisher stays quiet");

  // Control: an unblocked publisher still suggests at 3 distinct books.
  for (const anchor of anchors.slice(3, 6)) {
    await clickHideAndWait(anchor, document);
  }
  await waitFor(() => document.querySelector(".nsb-suggest-toast"), 2000, "unblocked publisher suggests");
  assert.match(document.querySelector(".nsb-suggest-toast").textContent, /'칼리오페북스' 책을 3권/);
});

test("undo re-evaluates the card at once when a rule now matches it (CKCZ-245)", async () => {
  const books = [["r1", "민음사"], ["r2", "민음사"], ["r3", "민음사"]];
  const { document } = await boot({ url: LIST_URL, html: gridHtml(books, { withPublisher: true }) });
  await settle(150);
  const anchors = [...document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors.every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");

  for (const anchor of anchors) {
    await clickHideAndWait(anchor, document);
  }
  await waitFor(() => document.querySelector(".nsb-suggest-toast"), 2000, "suggestion shown");

  // Block the publisher while the manual hides are still undoable.
  const pubBtn = suggestToastButtons(document).find((b) => b.textContent === "출판사 숨기기");
  click(pubBtn);
  await waitFor(() => !document.querySelector(".nsb-suggest-toast"), 2000, "suggestion applied");
  // Let the scan scheduled by the toast's own DOM mutations flush, so the
  // re-hide we observe below can only come from the undo itself.
  await sleep(500);

  // Undo the last hide: the card matches the fresh publisher rule, so it
  // must be re-hidden in the same batch instead of flashing visible until
  // the MutationObserver scan (350ms) re-applies the rule.
  click(document.querySelector(".nsb-undo-toast .nsb-toast-btn"));
  await waitFor(
    () => anchors[2].dataset.nsbHidden === "publisher" && anchors[2].style.display === "none",
    200,
    "re-hidden immediately"
  );
  await sleep(600);
  assert.equal(anchors[2].dataset.nsbHidden, "publisher", "rule reason sticks after the delayed scan");
  assert.equal(anchors[2].style.display, "none", "card stays hidden");
});

test("detail page keeps the publisher button and gains no regression; slides use the icon", async () => {
  const slide = (id, title) => `
    <div class="swiper-slide">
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
      <p>책 소개가 여기에 아주 길게 들어갑니다. 내용이 충분히 길어야 합니다.</p>
    </main>
    <section class="carousel">
      <div class="swiper-wrapper">${slide("c1", "캐러셀 책 하나의 긴 제목")}${slide("c2", "캐러셀 책 둘의 긴 제목")}</div>
    </section>`;
  const { document, syncStore } = await boot({ url: DETAIL_URL, html });
  await waitFor(() => document.querySelector(".nsb-detail-tools"), 2000, "detail panel");

  // Detail control bar keeps its text buttons (hybrid requirement).
  const panel = document.querySelector(".nsb-detail-tools");
  const panelBtns = [...panel.querySelectorAll("button")];
  assert.deepEqual(panelBtns.map((b) => b.textContent), ["출판사 숨기기", "이 책 숨기기"]);
  assert.equal(panel.querySelector(".nsb-hide-icon"), null, "no icon button inside the detail control bar");

  // Carousel slides get the single icon button.
  const slides = [...document.querySelectorAll(".swiper-slide")];
  await waitFor(() => slides.every((s) => s.querySelector(":scope > .nsb-tools button")), 2000, "slide icons");
  for (const s of slides) {
    const btn = s.querySelector(".nsb-tools button");
    assert.equal(btn.className, "nsb-hide-icon");
    assert.equal(btn.title, "이 책 숨기기");
    assert.equal(s.querySelectorAll(".nsb-tools button").length, 1);
  }

  // Icon on a slide hides immediately with the undo toast; the detail body
  // and its control bar are untouched.
  click(slides[0].querySelector(".nsb-tools button"));
  await waitFor(() => slides[0].style.display === "none", 2000, "slide hidden");
  await waitFor(() => document.querySelector(".nsb-undo-toast"), 2000, "undo toast");
  assert.ok(document.querySelector("main .nsb-detail-tools"), "detail control bar survives");

  // Undo restores the slide.
  click(document.querySelector(".nsb-undo-toast .nsb-toast-btn"));
  await waitFor(() => slides[0].style.display !== "none", 2000, "slide restored");
  assert.equal(syncStore.hiddenBooks.length, 0, "no book persisted after undo");

  // The detail panel's own publisher button still one-click blocks.
  const pubBtn = panelBtns[0];
  click(pubBtn);
  await waitFor(() => syncStore.publishers.includes("칼리오페북스"), 2000, "publisher blocked from detail page");
});

test("Ridi Select listings (no publisher, no detail check) hide instantly without counting", async () => {
  const items = Array.from({ length: 3 }, (_, i) => `
    <li class="GridBookList_Item">
      <div class="pass-through"><div style="width: 120px;">
        <div class="RSGBookThumbnail GridBookList_ItemThumbnail" style="width:120px;height:184px">
          <a class="RSGBookThumbnail_Link" href="/book/${100 + i}"></a>
        </div>
        <a class="GridBookList_ItemLink" href="/book/${100 + i}">리디 셀렉트 도서 ${i} 제목</a>
      </div></div>
    </li>`).join("");
  const { document, syncStore } = await boot({
    url: "https://select.ridibooks.com/select/books",
    html: `<ul class="GridBookList">${items}</ul>`,
    adapters: ["adapters/ridi.js"]
  });
  await settle(200);
  const items2 = [...document.querySelectorAll("li.GridBookList_Item")];
  assert.equal(items2.length, 3);
  await waitFor(() => items2.every((li) => li.querySelector(":scope > .nsb-tools")), 2000, "toolbars");

  for (const li of items2) {
    click(li.querySelector(".nsb-tools button"));
    await waitFor(() => li.style.display === "none", 2000, "ridi card hidden");
  }
  await sleep(300);
  assert.equal(document.querySelector(".nsb-suggest-toast"), null, "no publisher name: no suggestion possible");
  // Spread: arrays built inside jsdom carry jsdom's Array.prototype, which
  // deepStrictEqual would treat as a mismatch.
  assert.deepEqual([...syncStore.hiddenBooks], ["ridi:100", "ridi:101", "ridi:102"], "hides still persist");
});
