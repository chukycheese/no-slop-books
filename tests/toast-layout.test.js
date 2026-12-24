"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, settle, waitFor, click } = require("./helpers");

const LIST_URL = "https://www.millie.co.kr/v4/now/new-books/total";

function gridHtml(entries) {
  return `<article data-article-value="total"><div class="grid items-start gap-x-12 pb-20">${entries
    .map(
      ([id, publisher]) =>
        `<a id="${id}" href="/v4/book/${id}" data-content-type="book-link"><span class="publisher">${publisher}</span> book ${id} with a long title</a>`
    )
    .join("")}</div></article>`;
}

function assertNonWrappingButton(window, btn, label) {
  assert.equal(btn.style.whiteSpace, "nowrap", `${label}: inline white-space: nowrap`);
  assert.equal(btn.style.wordBreak, "keep-all", `${label}: inline word-break: keep-all`);
  assert.equal(btn.style.overflowWrap, "normal", `${label}: inline overflow-wrap: normal`);
  assert.equal(btn.style.flexShrink, "0", `${label}: inline flex-shrink: 0`);
  assert.equal(btn.style.boxSizing, "border-box", `${label}: inline box-sizing: border-box`);
  assert.equal(btn.style.width, "auto", `${label}: inline width: auto`);
  assert.equal(btn.style.height, "auto", `${label}: inline height: auto`);

  const cs = window.getComputedStyle(btn);
  assert.equal(cs.whiteSpace, "nowrap", `${label}: computed white-space stays nowrap`);
  assert.equal(cs.wordBreak, "keep-all", `${label}: computed word-break stays keep-all`);
  assert.equal(cs.overflowWrap, "normal", `${label}: computed overflow-wrap stays normal`);
  assert.equal(cs.flexShrink, "0", `${label}: computed flex-shrink stays 0`);
  assert.equal(cs.boxSizing, "border-box", `${label}: computed box-sizing stays border-box`);
  assert.equal(cs.lineHeight, "1.4", `${label}: computed line-height stays 1.4`);
  assert.equal(cs.letterSpacing, "normal", `${label}: computed letter-spacing stays normal`);
  assert.equal(cs.textTransform, "none", `${label}: computed text-transform stays none`);
}

function assertResilientToastLayout(window, toast, expectedClass) {
  assert.ok(toast.classList.contains("nsb-toast"), `${expectedClass}: has .nsb-toast`);
  assert.ok(toast.classList.contains(expectedClass), `${expectedClass}: has variant class`);
  assert.equal(toast.getAttribute("role"), "status", `${expectedClass}: role="status"`);
  assert.equal(toast.style.flexWrap, "wrap", `${expectedClass}: host flex-wrap: wrap`);
  assert.equal(toast.style.boxSizing, "border-box", `${expectedClass}: host box-sizing`);
  assert.match(toast.style.maxWidth, /^min\(760px,\s*100%\)$/, `${expectedClass}: host max-width`);

  const msg = toast.querySelector(".nsb-toast-msg");
  assert.ok(msg, `${expectedClass}: has .nsb-toast-msg`);
  assert.equal(msg.style.minWidth, "0", `${expectedClass}: msg min-width: 0`);
  assert.equal(msg.style.overflowWrap, "anywhere", `${expectedClass}: msg overflow-wrap: anywhere`);
  assert.equal(msg.style.wordBreak, "normal", `${expectedClass}: msg word-break: normal`);

  const actions = toast.querySelector(".nsb-toast-actions");
  assert.ok(actions, `${expectedClass}: has .nsb-toast-actions`);
  assert.equal(actions.style.display, "flex", `${expectedClass}: actions flex`);
  assert.equal(actions.style.flexWrap, "wrap", `${expectedClass}: actions flex-wrap: wrap`);
  assert.equal(actions.style.flexShrink, "0", `${expectedClass}: actions flex-shrink: 0`);
  assert.equal(actions.style.maxWidth, "100%", `${expectedClass}: actions max-width: 100%`);

  const buttons = [...actions.querySelectorAll("button.nsb-toast-btn")];
  assert.ok(buttons.length >= 1, `${expectedClass}: contains toast action buttons`);
  for (const btn of buttons) {
    assertNonWrappingButton(window, btn, `${expectedClass} [${btn.textContent}]`);
  }
}

test("suggestion, undo, and publisher-undo toasts prevent mid-word button wrapping and resist hostile CSS", async () => {
  const books = [
    ["t1", "e퍼플"],
    ["t2", "e퍼플"],
    ["t3", "e퍼플"]
  ];
  const hostileHeadCss = `
    <style id="hostile-site-css">
      * { box-sizing: content-box !important; word-break: break-all !important; }
      button {
        display: block !important;
        width: 100% !important;
        min-width: 160px !important;
        max-width: 64px !important;
        height: 44px !important;
        line-height: 44px !important;
        white-space: normal !important;
        word-break: break-all !important;
        letter-spacing: 4px !important;
        text-transform: uppercase !important;
        margin: 8px !important;
      }
      span { display: inline !important; }
    </style>
  `;
  const { window, document } = await boot({
    url: LIST_URL,
    html: `${hostileHeadCss}${gridHtml(books)}`
  });
  await settle(150);

  const anchors = [...document.querySelectorAll("div.grid > a")];
  await waitFor(() => anchors.every((a) => a.querySelector(":scope > .nsb-tools")), 2000, "toolbars");

  for (const anchor of anchors) {
    click(anchor.querySelector(".nsb-tools button"));
    await waitFor(() => anchor.style.display === "none", 2000, "card hidden");
  }

  // 1. Undo toast (.nsb-undo-toast)
  await waitFor(() => document.querySelector(".nsb-undo-toast"), 2000, "undo toast");
  const undoToast = document.querySelector(".nsb-undo-toast");
  assertResilientToastLayout(window, undoToast, "nsb-undo-toast");
  assert.deepEqual(
    [...undoToast.querySelectorAll("button")].map((b) => b.textContent),
    ["실행 취소"]
  );

  // 2. Publisher-hide suggestion toast (.nsb-suggest-toast)
  await waitFor(() => document.querySelector(".nsb-suggest-toast"), 2000, "suggestion toast");
  const suggestToast = document.querySelector(".nsb-suggest-toast");
  assertResilientToastLayout(window, suggestToast, "nsb-suggest-toast");
  assert.deepEqual(
    [...suggestToast.querySelectorAll("button")].map((b) => b.textContent),
    ["출판사 숨기기", "닫기", "이 출판사는 묻지 않기"]
  );

  // 3. Publisher-block undo toast (.nsb-publisher-undo-toast)
  const pubBtn = [...suggestToast.querySelectorAll("button")].find((b) => b.textContent === "출판사 숨기기");
  click(pubBtn);
  await waitFor(() => document.querySelector(".nsb-publisher-undo-toast"), 2000, "publisher undo toast");
  const pubUndoToast = document.querySelector(".nsb-publisher-undo-toast");
  assertResilientToastLayout(window, pubUndoToast, "nsb-publisher-undo-toast");
  assert.deepEqual(
    [...pubUndoToast.querySelectorAll("button")].map((b) => b.textContent),
    ["되돌리기"]
  );

  // 4. Defensive stylesheet rules exist in #nsb-toast-styles
  const styleEl = document.getElementById("nsb-toast-styles");
  assert.ok(styleEl, "#nsb-toast-styles injected");
  assert.match(styleEl.textContent, /\.nsb-toast-layer\s+\.nsb-toast-btn/);
  assert.match(styleEl.textContent, /white-space:\s*nowrap\s*!important/);
  assert.match(styleEl.textContent, /word-break:\s*keep-all\s*!important/);
  assert.match(styleEl.textContent, /\.nsb-toast-btn:focus-visible/);
});
