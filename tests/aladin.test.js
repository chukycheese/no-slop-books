"use strict";

// Regression tests for CKCZ-238 (Aladin button overlap + GNB <li> matching).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { doc, el, aladinSsBookBox, aladinGridRow, aladinGnbItem } = require("./adapter-dom");

const EXT_DIR = path.resolve(__dirname, "..", "extension");

// Load the registry + aladin adapter against a stub document/window.
function boot(url) {
  const document = doc();
  const window = { document };
  globalThis.document = document;
  globalThis.window = window;
  globalThis.location = new URL(url);
  delete globalThis.NoSlopBooks;
  const registrySrc = fs.readFileSync(path.join(EXT_DIR, "adapters/registry.js"), "utf8");
  const aladinSrc = fs.readFileSync(path.join(EXT_DIR, "adapters/aladin.js"), "utf8");
  // eslint-disable-next-line no-new-func
  new Function("globalThis", `${registrySrc}\n${aladinSrc}`)(globalThis);
  const adapter = globalThis.NoSlopBooks.getAdapter("www.aladin.co.kr");
  assert.ok(adapter, "aladin adapter registered");
  return { document, adapter, utils: globalThis.NoSlopBooks.utils };
}

test("list pages: .ss_book_box cards are found with ids and publishers", () => {
  const { document, adapter } = boot("https://www.aladin.co.kr/shop/wbrowse.aspx?CID=336&BrowseTarget=List");
  const box = aladinSsBookBox(document.body, { itemId: 405996682, title: "공부의 종말", publisher: "부키" });
  const cards = adapter.findCards(document);
  assert.deepEqual(cards, [box]);
  assert.equal(adapter.getBookLink(box), "https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=405996682");
  assert.equal(adapter.getBookId(null, box), "aladin:405996682");
  assert.equal(adapter.getCardPublisher(box), "부키");
});

test("grid view: GNB menu <li> and sidebar widgets are not book cards (bug 1-B)", () => {
  const { document, adapter } = boot("https://www.aladin.co.kr/shop/wbrowse.aspx?CID=336&BrowseTarget=View");

  // GNB: 음반 / 블루레이 items whose hover layers embed product banner links.
  const gnb = el("div", { id: "wrap_gnb" }, document.body);
  const gnbUl = el("ul", {}, gnb);
  aladinGnbItem(gnbUl, { id: "#head_music_layer", label: "음반", bannerItemId: 407446693 });
  aladinGnbItem(gnbUl, { id: "#head_dvd_layer", label: "블루레이", bannerItemId: 253621950 });

  // Sidebar: 이주의 저자랭킹 rows whose product links wrap text only.
  const rank = el("div", { class: "author-rank" }, document.body);
  const ol = el("ol", {}, rank);
  const rankLi = el("li", {}, ol);
  el("em", {}, rankLi, "1위");
  el("a", { href: "/shop/wbrowse.aspx?CID=336&AuthorSearch=@6163567" }, rankLi).appendChild(
    el("img", { src: "https://image.aladin.co.kr/product/40599/66/cover150/k172131838_1.jpg" })
  );
  el("p", {}, rankLi, "").appendChild(
    el("a", { href: "https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=405996682" }, null, "<공부의 종말>")
  );

  // Real grid rows.
  const list = el("ul", { class: "b-booklist" }, document.body);
  const row1 = aladinGridRow(list, { itemId: 409014857, title: "당신의 성공을 돕는 응원의 문장들", publisher: "스마트비즈니스" });
  const row2 = aladinGridRow(list, { itemId: 408950055, title: "말빨의 달인", publisher: "시그마북스" });

  const cards = adapter.findCards(document);
  assert.deepEqual(cards, [row1, row2]);
  assert.ok(!cards.includes(gnbUl.childNodes[0]), "음반 nav <li> must not match");
  assert.ok(!cards.includes(gnbUl.childNodes[1]), "블루레이 nav <li> must not match");
  assert.ok(!cards.includes(rankLi), "author-rank <li> must not match");
  assert.equal(adapter.getBookId(adapter.getBookLink(row2), row2), "aladin:408950055");
});

test("grid view: real card rows keep working via id extraction", () => {
  const { document, adapter } = boot("https://www.aladin.co.kr/shop/wbrowse.aspx?CID=336&BrowseTarget=View");
  const list = el("ul", { class: "b-booklist" }, document.body);
  const row = aladinGridRow(list, { itemId: 408948692, title: "천재들의 무기", publisher: "쌤앤파커스" });
  const cards = adapter.findCards(document);
  assert.deepEqual(cards, [row]);
  assert.equal(adapter.getBookLink(row), "https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=408948692");
  assert.equal(adapter.getBookId(adapter.getBookLink(row), row), "aladin:408948692");
  assert.equal(adapter.isDetailPage(), false);
});

test("grid view: nav <li> that embeds a real product cover is still excluded", () => {
  const { document, adapter } = boot("https://www.aladin.co.kr/shop/wbrowse.aspx?CID=336&BrowseTarget=View");
  const gnb = el("div", {}, document.body);
  const gnbUl = el("ul", {}, gnb);
  const li = aladinGnbItem(gnbUl, { id: "#head_book_layer", label: "국내도서", bannerItemId: 407159124 });
  // Swap the banner artwork for a product cover image: still a GNB menu item.
  const bannerImg = li.querySelector("img");
  bannerImg.attributes.src = "https://image.aladin.co.kr/product/40715/91/cover200/k222131856_1.jpg";
  const cards = adapter.findCards(document);
  assert.deepEqual(cards, []);
});

test("adapters.css repositions the toolbar on .ss_book_box only", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT_DIR, "manifest.json"), "utf8"));
  const cssFiles = manifest.content_scripts.flatMap((cs) => cs.css || []);
  assert.ok(cssFiles.includes("adapters.css"), "manifest must inject adapters.css");
  assert.ok(fs.existsSync(path.join(EXT_DIR, "adapters.css")), "adapters.css must exist");

  const css = fs.readFileSync(path.join(EXT_DIR, "adapters.css"), "utf8");
  const rule = css.match(/\.ss_book_box\s*>\s*\.nsb-tools\s*\{([^}]*)\}/);
  assert.ok(rule, "adapters.css must scope the override to .ss_book_box > .nsb-tools");
  const body = rule[1];
  assert.match(body, /top:\s*auto\s*!important/);
  assert.match(body, /bottom:\s*8px\s*!important/);
  // The override must not unscope the toolbar for grid rows or other stores.
  assert.ok(!/^\s*\.nsb-tools\s*\{/m.test(css), "no unscoped .nsb-tools rule allowed");
});
