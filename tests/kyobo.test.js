"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { readExt, boot, settle, waitFor, click } = require("./helpers");

function loadKyobo(html, { pathname = "/", host = "www.kyobobook.co.kr" } = {}) {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, {
    url: `https://${host}${pathname}`,
    runScripts: "outside-only"
  });
  const { window } = dom;
  window.eval(readExt("adapters/registry.js"));
  window.eval(readExt("adapters/kyobo.js"));
  const adapter = window.NoSlopBooks.getAdapter(window.location.hostname);
  return { window, adapter, document: window.document };
}

const COVER = "https://image.kyobobook.co.kr/images/book/001/cover.jpg";

test("book id rules: product hosts only, gift/event/culture links rejected", () => {
  const w = loadKyobo("<div>page</div>");
  assert.equal(w.adapter.getBookId("https://product.kyobobook.co.kr/detail/S000200000001"), "kyobo:S000200000001");
  assert.equal(w.adapter.getBookId("https://ebook-product.kyobobook.co.kr/dig/epd/ebook/E000000123"), "kyobo:E000000123");
  assert.equal(w.adapter.getBookId("/detail/S000200000002"), "kyobo:S000200000002", "host-relative book path on a book host");
  // Non-book hosts share the /detail/ path shape.
  assert.equal(w.adapter.getBookId("https://event.kyobobook.co.kr/detail/250808"), null);
  assert.equal(w.adapter.getBookId("https://hottracks.kyobobook.co.kr/gift/detail/S000222142747"), null);
  // Gift/event/culture paths never qualify even on book hosts.
  assert.equal(w.adapter.getBookId("https://www.kyobobook.co.kr/event/detail/250808"), null);
  assert.equal(w.adapter.getBookId("/gift/detail/S000222142747"), null);
  assert.equal(w.adapter.getBookId("/culture/detail/S000222142747"), null);
  assert.equal(w.adapter.getBookId("https://www.example.com/detail/S000200000001"), null);
});

test("isDetailPage is false on non-book hosts", () => {
  const hottracks = loadKyobo("<div>gift</div>", { host: "hottracks.kyobobook.co.kr", pathname: "/gift/detail/S000222142747" });
  assert.equal(hottracks.adapter.isDetailPage(), false);
  const event = loadKyobo("<div>event</div>", { host: "event.kyobobook.co.kr", pathname: "/detail/250808" });
  assert.equal(event.adapter.isDetailPage(), false);
  const product = loadKyobo("<div>book</div>", { host: "product.kyobobook.co.kr", pathname: "/detail/S000200000001" });
  assert.equal(product.adapter.isDetailPage(), true);
});

test("text-only ranking rows (no cover img) are never matched as cards", () => {
  const rows = Array.from({ length: 5 }, (_, i) =>
    `<li class="flex items-center gap-2"><a href="/detail/S00010000000${i}">랭킹 ${i}위 책 제목이 길게 들어갑니다</a></li>`
  ).join("");
  const w = loadKyobo(`<ol>${rows}</ol>`, { host: "store.kyobobook.co.kr", pathname: "/category/domestic/33/home" });
  assert.equal(w.adapter.findCards(w.document).length, 0, "no img → no card → no hide button over the title");
});

test("non-book pages (event, hottracks gift) match no cards", () => {
  const giftPage = `
    <li class="flex items-center gap-2"><a href="/gift/detail/S000222142747">기프트 상품 이름이 깁니다</a></li>
    <div><a href="https://event.kyobobook.co.kr/detail/250808"><img src="${COVER}" alt="배너">이벤트 배너 텍스트</a></div>`;
  const hottracks = loadKyobo(giftPage, { host: "hottracks.kyobobook.co.kr", pathname: "/gift/detail/S000222142747" });
  assert.equal(hottracks.adapter.findCards(hottracks.document).length, 0);

  const eventPage = `<div><a href="/detail/250808"><img src="${COVER}" alt="배너">이벤트 상세</a></div>`;
  const event = loadKyobo(eventPage, { host: "event.kyobobook.co.kr", pathname: "/detail/250808" });
  assert.equal(event.adapter.findCards(event.document).length, 0);
});

test("event/hottracks links inside a book card do not count as a second book", () => {
  const w = loadKyobo(
    `<li class="prod_item">
       <a class="prod_info" href="https://product.kyobobook.co.kr/detail/S000200000003"><img src="${COVER}" alt="표지"></a>
       <a class="prod_link" href="https://product.kyobobook.co.kr/detail/S000200000003">검색 결과 책의 아주 긴 제목입니다</a>
       <a href="https://event.kyobobook.co.kr/detail/250808">이벤트</a>
       <div class="prod_publish"><a class="text" href="#">문학동네</a></div>
     </li>`,
    { host: "search.kyobobook.co.kr", pathname: "/search" }
  );
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 1, "event link is not a book: card keeps exactly one book");
  assert.equal(w.adapter.getCardPublisher(cards[0]), "문학동네", "search prod_item publisher extraction preserved");
});

test("home swiper slides: one card per slide, wrapper rejected", () => {
  const slides = Array.from({ length: 3 }, (_, i) => `
    <div class="swiper-slide">
      <a class="prod_link relative" href="/detail/S00010000000${i}">
        <img src="${COVER}" alt="표지">
        <span>홈 추천 책 ${i}의 꽤 긴 제목 텍스트</span>
      </a>
    </div>`).join("");
  const w = loadKyobo(
    `<div class="swiper"><div class="swiper-wrapper">${slides}</div></div>`,
    { host: "www.kyobobook.co.kr", pathname: "/" }
  );
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 3, "one card per slide, not one for the wrapper");
  for (const card of cards) {
    assert.equal(card.classList.contains("swiper-slide"), true);
    const ids = new Set(cards.map((c) => w.adapter.getBookId(w.adapter.getBookLink(c))));
    assert.equal(ids.size, 3, "each card resolves to its own book id");
  }
  // The wrapper holding all books must never itself be a card.
  assert.equal(cards.some((c) => c.classList.contains("swiper-wrapper")), false);
});

test("category Tailwind card: cover + title links collapse into one card", () => {
  const w = loadKyobo(
    `<div class="min-w-0 flex-[0_0_100%]">
       <div class="flex gap-4">
         <a class="prod_cover" href="/detail/S000100000010"><img src="${COVER}" alt="표지" style="width:228px;height:330px"></a>
         <div class="info">
           <a class="line-clamp-2" href="/detail/S000100000010">카테고리 책의 아주 긴 제목이 여기 들어갑니다</a>
           <p>강다은 · 부키 · 2026.01.01</p>
         </div>
       </div>
     </div>`,
    { host: "store.kyobobook.co.kr", pathname: "/category/domestic/33/home" }
  );
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 1, "cover link and title link are one book, one card");
  const card = cards[0];
  assert.ok(card.contains(w.document.querySelector("a.prod_cover")), "card wraps the cover link");
  assert.ok(card.contains(w.document.querySelector("a.line-clamp-2")), "card wraps the title link");
  assert.equal(w.adapter.getBookLink(card), "/detail/S000100000010");
  assert.equal(w.adapter.getCardPublisher(card), "부키");
});

test("category row of several books: each cell is its own card", () => {
  const cells = Array.from({ length: 4 }, (_, i) => `
    <div class="min-w-0 flex-[0_0_100%]">
      <div class="flex gap-4">
        <a href="/detail/S0001000000${i}"><img src="${COVER}" alt="표지"></a>
        <div class="info"><a class="line-clamp-2" href="/detail/S0001000000${i}">여러 권 중 ${i}번째 책의 긴 제목</a></div>
      </div>
    </div>`).join("");
  const w = loadKyobo(`<div class="list">${cells}</div>`, { host: "store.kyobobook.co.kr", pathname: "/category/domestic/33/home" });
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 4);
  assert.equal(new Set(cards.map((c) => w.adapter.getBookId(w.adapter.getBookLink(c)))).size, 4);
  for (const card of cards) assert.equal(card.classList.contains("min-w-0"), true, "single-book cell is the card");
});

test("bestseller Tailwind rows: publisher parsed from '저자 · 출판사 · 발행일'", () => {
  const rows = Array.from({ length: 3 }, (_, i) => {
    const pubs = ["부키", "민음사", "문학동네"];
    return `
    <li class="mt-9 flex items-center gap-6">
      <span class="rank">${i + 1}</span>
      <a href="/detail/S00030000000${i}"><img src="${COVER}" alt="표지"></a>
      <div>
        <a class="line-clamp-2" href="/detail/S00030000000${i}">베스트셀러 ${i}위 책의 긴 제목입니다</a>
        <p>저자${i} · ${pubs[i]} · 2026.0${i + 1}.01</p>
        <div class="buttons"><button>찜하기</button><button>장바구니</button><button>바로구매</button></div>
      </div>
    </li>`;
  }).join("");
  const w = loadKyobo(`<ol>${rows}</ol>`, { host: "store.kyobobook.co.kr", pathname: "/bestseller/online/daily" });
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 3, "bestseller rows become cards");
  for (const card of cards) assert.equal(card.tagName, "LI");
  // Spread into a host-realm array: values built inside jsdom carry jsdom's
  // Array.prototype, which deepStrictEqual would treat as a mismatch.
  const pubs = [...cards].map((c) => c.dataset.nsbPublisher || w.adapter.getCardPublisher(c));
  assert.deepEqual(pubs, ["부키", "민음사", "문학동네"], "author · publisher · date → middle token");
});

test("bestseller publisher without a date: '저자 · 출판사' still parses", () => {
  const w = loadKyobo(
    `<li class="mt-9 flex items-center gap-6">
       <a href="/detail/S000300000009"><img src="${COVER}" alt="표지"></a>
       <div><a class="line-clamp-2" href="/detail/S000300000009">데미안 같은 오래된 책의 긴 제목</a><p>헤르만 헤세 · 민음사</p></div>
     </li>`,
    { host: "store.kyobobook.co.kr", pathname: "/bestseller/online/daily" }
  );
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 1);
  assert.equal(w.adapter.getCardPublisher(cards[0]), "민음사");
});

test("getCardPublisher ignores price separators when reading the meta line", () => {
  const w = loadKyobo(
    `<li class="mt-9 flex items-center gap-6">
       <a href="/detail/S000300000008"><img src="${COVER}" alt="표지"></a>
       <div><a class="line-clamp-2" href="/detail/S000300000008">가격 표시가 있는 책의 긴 제목</a>
       <p>15,000원 · 13,900원</p><p class="meta2">강다은 · 부키 · 2026.01.01</p></div>
     </li>`,
    { host: "store.kyobobook.co.kr", pathname: "/bestseller/online/daily" }
  );
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 1);
  assert.equal(w.adapter.getCardPublisher(cards[0]), "부키", "price '·' line is not read as the meta line");
});

// ---------------------------------------------------------------------------
// content.js integration (boot with the kyobo adapter)
// ---------------------------------------------------------------------------

const SEARCH_URL = "https://search.kyobobook.co.kr/search?keyword=test";

function searchCardHtml(id = "S000200000001") {
  return `
    <li class="prod_item">
      <a class="prod_info" href="https://product.kyobobook.co.kr/detail/${id}"><img src="${COVER}" alt="표지"></a>
      <div class="prod_title"><a href="https://product.kyobobook.co.kr/detail/${id}">검색 결과 책 제목이 꽤 길게 들어갑니다</a></div>
      <div class="prod_publish"><a class="text" href="#">문학동네</a></div>
      <div class="prod_buttons"><button class="btn_wish_icon">관심 등록 999+</button><button class="btn_cart_icon">담기</button></div>
    </li>`;
}

test("(kyobo) search wide row: toolbar anchors bottom-right, clear of 관심 등록/담기", async () => {
  const { document } = await boot({ url: SEARCH_URL, html: searchCardHtml(), adapters: ["adapters/kyobo.js"] });
  await settle(200);
  const li = document.querySelector("li.prod_item");
  await waitFor(() => li.querySelector(":scope > .nsb-tools"), 2000, "toolbar on search row");
  const bar = li.querySelector(":scope > .nsb-tools");
  assert.equal(bar.dataset.nsbPlacement, "1", "placement marker applied");
  assert.equal(bar.style.top, "auto");
  assert.equal(bar.style.bottom, "8px");
  assert.equal(bar.style.right, "8px");
  assert.equal(bar.style.zIndex, "9999");
});

test("(kyobo) bestseller wide row with 찜하기 gets the same bottom-right placement", async () => {
  const { document } = await boot({
    url: "https://store.kyobobook.co.kr/bestseller/online/daily",
    html: `
      <li class="mt-9 flex items-center gap-6">
        <a href="/detail/S000300000001"><img src="${COVER}" alt="표지"></a>
        <div><a class="line-clamp-2" href="/detail/S000300000001">베스트셀러 책의 긴 제목 텍스트</a><p>강다은 · 부키 · 2026.01.01</p></div>
        <div class="buttons"><button>찜하기</button><button>장바구니</button><button>바로구매</button></div>
      </li>`,
    adapters: ["adapters/kyobo.js"]
  });
  await settle(200);
  const li = document.querySelector("li.mt-9");
  await waitFor(() => li.querySelector(":scope > .nsb-tools"), 2000, "toolbar on bestseller row");
  const bar = li.querySelector(":scope > .nsb-tools");
  assert.equal(bar.dataset.nsbPlacement, "1");
  assert.equal(bar.style.bottom, "8px");
});

test("(kyobo) narrow home swiper slide keeps the default top-right toolbar", async () => {
  const { document } = await boot({
    url: "https://www.kyobobook.co.kr/",
    html: `
      <div class="swiper-wrapper">
        <div class="swiper-slide">
          <a class="prod_link relative" href="/detail/S000100000001"><img src="${COVER}" alt="표지"><span>홈 추천 책 제목 텍스트</span></a>
        </div>
      </div>`,
    adapters: ["adapters/kyobo.js"]
  });
  await settle(200);
  const slide = document.querySelector(".swiper-slide");
  await waitFor(() => slide.querySelector(":scope > .nsb-tools"), 2000, "toolbar on slide");
  const bar = slide.querySelector(":scope > .nsb-tools");
  assert.equal(bar.dataset.nsbPlacement, undefined, "no wide-placement marker on narrow slides");
  assert.equal(bar.style.top, "6px");
  assert.equal(bar.style.right, "6px");
  assert.equal(bar.style.bottom, "");
});

test("(kyobo) detail page: body publisher control, body never hidden, covered recommend slide gets a toolbar", async () => {
  const { document } = await boot({
    url: "https://product.kyobobook.co.kr/detail/S000200000009",
    html: `
      <main>
        <h1>상세 본체 책 제목이 깁니다</h1>
        <a href="/detail/S000200000009">본체 링크 텍스트도 길게 들어갑니다</a>
        <div class="detail_meta"><span>출판사</span><span>문학동네</span></div>
      </main>
      <section class="recommend">
        <div class="swiper-wrapper">
          <div class="swiper-slide">
            <a href="/detail/S000200000010"><img src="${COVER}" alt="표지"></a>
            <a href="/detail/S000200000010">추천 책의 아주 긴 제목 텍스트</a>
          </div>
        </div>
      </section>`,
    adapters: ["adapters/kyobo.js"]
  });
  await waitFor(() => document.querySelector(".nsb-detail-tools"), 2000, "detail panel");
  const meta = document.querySelector(".detail_meta");
  const panel = meta.querySelector(":scope > .nsb-detail-tools");
  assert.ok(panel, "panel sits inside the detail publisher row");
  assert.match(panel.querySelector("span").textContent, /출판사: 문학동네/);

  await settle(250);
  const main = document.querySelector("main");
  assert.notEqual(main.style.display, "none", "detail body must not be hidden");
  assert.equal(main.querySelector(".nsb-tools"), null, "body gets no hide toolbar");
  const slide = document.querySelector(".recommend .swiper-slide");
  await waitFor(() => slide.querySelector(":scope > .nsb-tools"), 2000, "toolbar on recommend slide");
});

test("(kyobo) detail page: text-only recommend links (no cover) stay untouched", async () => {
  const { document } = await boot({
    url: "https://product.kyobobook.co.kr/detail/S000200000009",
    html: `
      <main><h1>상세 본체 책 제목이 깁니다</h1><div class="detail_meta"><span>출판사</span><span>문학동네</span></div></main>
      <section class="recommend">
        <li class="flex items-center gap-2"><a href="/detail/S000200000011">텍스트만 있는 추천 링크 제목</a></li>
      </section>`,
    adapters: ["adapters/kyobo.js"]
  });
  await settle(300);
  const row = document.querySelector("li.flex");
  assert.equal(row.querySelector(".nsb-tools"), null, "no toolbar on cover-less text rows");
  assert.notEqual(row.style.display, "none");
});

test("(kyobo) detail page: carousel slide of the current book is never hideable", async () => {
  const { document } = await boot({
    url: "https://product.kyobobook.co.kr/detail/S000200000009",
    html: `
      <main><h1>상세 본체 책 제목이 깁니다</h1><div class="detail_meta"><span>출판사</span><span>문학동네</span></div></main>
      <section class="recommend">
        <div class="swiper-wrapper">
          <div class="swiper-slide">
            <a href="/detail/S000200000009"><img src="${COVER}" alt="표지"></a>
            <a href="/detail/S000200000009">본체와 같은 책 슬라이드의 긴 제목</a>
          </div>
        </div>
      </section>`,
    sync: { hiddenBooks: ["kyobo:S000200000009"] },
    adapters: ["adapters/kyobo.js"]
  });
  await settle(300);
  const slide = document.querySelector(".recommend .swiper-slide");
  assert.notEqual(slide.style.display, "none", "current-book slide must not be hidden");
  assert.equal(slide.querySelector(".nsb-tools"), null, "current-book slide gets no toolbar");
});

// ---------------------------------------------------------------------------
// Live-QA regressions (Dec 2026): middledot titles vs real publishers
// ---------------------------------------------------------------------------

test("(qa) search card: '.prod_publish a.text' beats '·' in the title (시프트, not 제미나이)", () => {
  const w = loadKyobo(
    `<li class="prod_item">
       <div class="prod_area">
         <a class="prod_info" href="https://product.kyobobook.co.kr/detail/S000220363675">
           <img src="${COVER}" alt="[국내도서] 챗GPT · 제미나이 · 클로드까지 모두를 위한 AI">
         </a>
         <div class="prod_name_group">
           <a class="prod_link" href="https://product.kyobobook.co.kr/detail/S000220363675">[국내도서] 챗GPT · 제미나이 · 클로드까지 모두를 위한 AI</a>
         </div>
         <div class="prod_publish">
           <a href="javascript:void(0);" class="text" onclick="goClickSearchPage('pbcm',&quot;PB50658&quot;,&quot;시프트&quot;);">시프트</a>
           <span class="gap">·</span>
           <span class="date">2026년 07월 30일</span>
         </div>
       </div>
     </li>`,
    { host: "search.kyobobook.co.kr", pathname: "/search" }
  );
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 1);
  assert.equal(w.adapter.getCardPublisher(cards[0]), "시프트", "explicit .prod_publish link wins over title tokens");
});

test("(qa) category card: '·' title link excluded, meta span wins (리코멘드, not 클로드)", () => {
  const w = loadKyobo(
    `<div class="min-w-0 flex-[0_0_100%]">
       <div class="flex gap-4">
         <a href="/detail/S000222184648"><img src="${COVER}" alt="챗GPT·클로드·제미나이 다 잘함"></a>
         <div class="info">
           <a class="line-clamp-2" href="/detail/S000222184648">챗GPT·클로드·제미나이 다 잘함</a>
           <span class="line-clamp-1 text-gray-800">이호정 · 리코멘드</span>
         </div>
       </div>
     </div>`,
    { host: "store.kyobobook.co.kr", pathname: "/category/domestic/33/home" }
  );
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 1);
  assert.equal(w.adapter.getCardPublisher(cards[0]), "리코멘드", "meta span is the publisher, title anchor never parsed");
});

test("(qa) detail recommendation cards: title dots never yield a publisher (null)", () => {
  const slides = `
    <div class="swiper-slide">
      <a href="/detail/S000220363675"><img src="${COVER}" alt="챗GPT · 제미나이 · 클로드까지 모두를 위한 AI"></a>
      <span>국내도서&gt;컴퓨터/모바일</span>
      <a class="line-clamp-2" href="/detail/S000220363675">챗GPT · 제미나이 · 클로드까지 모두를 위한 AI</a>
      <div class="flex"><span>지현이(디지털거북이)</span><span>·</span><span>15,000원</span></div>
    </div>
    <div class="swiper-slide">
      <a href="/detail/S000219435699"><img src="${COVER}" alt="제미나이로 구글·이미지·영상·자동화 진짜 잘함"></a>
      <a class="line-clamp-2" href="/detail/S000219435699">제미나이로 구글·이미지·영상·자동화 진짜 잘함</a>
      <span>이호정</span>
    </div>`;
  const w = loadKyobo(
    `<div class="swiper-wrapper">${slides}</div>`,
    { host: "product.kyobobook.co.kr", pathname: "/detail/S000000833256" }
  );
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 2);
  assert.equal(w.adapter.getCardPublisher(cards[0]), null, "no publisher in card → null, not a title token");
  assert.equal(w.adapter.getCardPublisher(cards[1]), null, "author-only cards stay null");
});

test("(qa) detail #publisher-info: publisher + controls host from the pbcmCode link", () => {
  const w = loadKyobo(
    `<main>
       <h1>챗GPT · 제미나이 · 클로드까지 모두를 위한 AI</h1>
       <div class="flex w-full flex-col gap-2">
         <div id="author-info" class="fz-14 flex w-full flex-col gap-1 font-medium">지현이(디지털거북이)</div>
         <div id="publisher-info" class="fz-14 flex flex-wrap items-center gap-1 text-gray-800">
           <a draggable="false" class="shrink-0 break-keep whitespace-nowrap" aria-disabled="false"
              href="https://search.kyobobook.co.kr/search?keyword=%EC%9D%BC%EB%A0%88%EB%B8%90&amp;pbcmCode=PB52590">일레븐</a>
           <span class="shrink-0">·</span>
           <span class="shrink-0 whitespace-nowrap">2026년 12월 22일</span>
         </div>
       </div>
     </main>`,
    { host: "product.kyobobook.co.kr", pathname: "/detail/S000222027854" }
  );
  assert.equal(w.adapter.isDetailPage(), true);
  assert.equal(w.adapter.getDetailBodyPublisher(), "일레븐", "pbcmCode link text is the publisher");
  assert.equal(w.adapter.getDetailControlsHost(), w.document.getElementById("publisher-info"));
});

test("(qa) detail #publisher-info: falls back to meta-line parse when the link is missing", () => {
  const w = loadKyobo(
    `<main><div id="publisher-info"><span>정보문화사</span><span>·</span><span>2025년 03월 14일</span></div></main>`,
    { host: "product.kyobobook.co.kr", pathname: "/detail/S000000833256" }
  );
  assert.equal(w.adapter.getDetailBodyPublisher(), "정보문화사");
  assert.equal(w.adapter.getDetailControlsHost(), w.document.getElementById("publisher-info"));
});

test("(qa) detail page boots .nsb-detail-tools inside #publisher-info (no legacy 출판사 row)", async () => {
  const { document } = await boot({
    url: "https://product.kyobobook.co.kr/detail/S000222027854",
    html: `
      <main>
        <h1>챗GPT · 제미나이 · 클로드까지 모두를 위한 AI</h1>
        <div class="flex w-full flex-col gap-2">
          <div id="author-info" class="fz-14 flex w-full flex-col gap-1 font-medium">지현이(디지털거북이)</div>
          <div id="publisher-info" class="fz-14 flex flex-wrap items-center gap-1 text-gray-800">
            <a draggable="false" class="shrink-0 break-keep whitespace-nowrap" aria-disabled="false"
               href="https://search.kyobobook.co.kr/search?keyword=%EC%9D%BC%EB%A0%88%EB%B8%90&amp;pbcmCode=PB52590">일레븐</a>
            <span class="shrink-0">·</span>
            <span class="shrink-0 whitespace-nowrap">2026년 12월 22일</span>
          </div>
        </div>
      </main>
      <section class="recommend">
        <div class="swiper-wrapper">
          <div class="swiper-slide">
            <a href="/detail/S000000833256"><img src="${COVER}" alt="정보문화사 책의 긴 제목 텍스트"></a>
            <a href="/detail/S000000833256">정보문화사 출간 추천 책의 아주 긴 제목</a>
          </div>
        </div>
      </section>`,
    adapters: ["adapters/kyobo.js"]
  });
  await waitFor(() => document.querySelector(".nsb-detail-tools"), 2000, "detail panel on #publisher-info");
  const info = document.getElementById("publisher-info");
  const panel = info.querySelector(":scope > .nsb-detail-tools");
  assert.ok(panel, "panel mounts inside #publisher-info");
  assert.match(panel.querySelector("span").textContent, /출판사: 일레븐/);
  const slide = document.querySelector(".recommend .swiper-slide");
  await waitFor(() => slide.querySelector(":scope > .nsb-tools"), 2000, "recommend slide still gets a toolbar");
});

// ---------------------------------------------------------------------------
// Regression: duplicate books across homepage carousel + bestseller 5-col grid
// ---------------------------------------------------------------------------

function homeBestsellerGridHtml() {
  const carouselBooks = [
    ["S000222178916", "흔한남매 24"],
    ["S000000620195", "싯다르타"],
    ["S000221505184", "가호"],
    ["S000220308313", "세네카, 오늘을 빼앗기고 있는 당신에게"],
    ["S000001632467", "모순"]
  ];
  const bestsellerTop10 = [
    ["S000222094716", "처음 만나는 국립중앙박물관 선사·고대관"],
    ["S000221565159", "서늘한 대화"],
    ["S000222178916", "흔한남매 24"],
    ["S000000620195", "싯다르타"],
    ["S000221505184", "가호"],
    ["S000220308313", "세네카, 오늘을 빼앗기고 있는 당신에게"],
    ["S000221875921", "공부의 종말"],
    ["S000220923380", "나는 당신이 빈틈없이 행복했으면 좋겠습니다"],
    ["S000001632467", "모순"],
    ["S000220636999", "마음의 어휘력"]
  ];

  const slides = carouselBooks.map(([id, title]) => `
    <div class="swiper-slide group !w-[180px]">
      <a href="https://product.kyobobook.co.kr/detail/${id}" aria-hidden="true" tabindex="-1">
        <img src="${COVER}" alt="${title}">
      </a>
      <a href="https://product.kyobobook.co.kr/detail/${id}" class="fz-16 mt-4 line-clamp-2 font-medium">${title}</a>
    </div>`).join("");

  const gridCards = bestsellerTop10.map(([id, title], idx) => `
    <div class="group w-[180px] overflow-hidden bg-gray-100" data-test-rank="${idx + 1}">
      <div class="relative overflow-hidden">
        <div class="flex justify-center">
          <a href="https://product.kyobobook.co.kr/detail/${id}" class="prod_link relative block overflow-hidden border border-gray-300 w-[180px] max-h-[260px]" aria-hidden="true" tabindex="-1">
            <div><img src="${COVER}" alt="${title}"></div>
          </a>
        </div>
      </div>
      <div class="pt-4">
        <div class="flex w-full flex-wrap justify-between gap-2"><span>${idx + 1}</span><span>-</span></div>
        <a href="https://product.kyobobook.co.kr/detail/${id}" class="prod_link line-clamp-2 font-medium text-black fz-16 mt-2">${title}</a>
      </div>
    </div>`).join("");

  return `
    <section class="flex-corner">
      <div class="swiper-wrapper">${slides}</div>
    </section>
    <section class="bestseller">
      <div class="flex-start flex flex-wrap items-start justify-start gap-x-6 gap-y-10">${gridCards}</div>
    </section>
    <section class="text-only-ranking">
      <ol><li class="flex items-center gap-2"><a href="https://product.kyobobook.co.kr/detail/S000222094716">텍스트 랭킹</a></li></ol>
    </section>`;
}

test("(kyobo) bestseller grid cards keep hide icons even when books appear in earlier homepage sections", async () => {
  const { document, syncStore } = await boot({
    url: "https://www.kyobobook.co.kr/",
    html: homeBestsellerGridHtml(),
    adapters: ["adapters/kyobo.js"]
  });
  await settle(200);

  const gridCards = [...document.querySelectorAll(".bestseller [data-test-rank]")];
  assert.equal(gridCards.length, 10);
  await waitFor(
    () => gridCards.every((c) => c.querySelector(":scope > .nsb-tools > .nsb-hide-icon")),
    2000,
    "all 10 bestseller grid cards receive hide icon"
  );

  const slides = [...document.querySelectorAll(".flex-corner .swiper-slide")];
  assert.equal(slides.filter((s) => s.querySelector(":scope > .nsb-tools > .nsb-hide-icon")).length, 5, "earlier carousel slides also keep their hide icons");

  // Text-only ranking row remains excluded.
  const textRanking = document.querySelector(".text-only-ranking li");
  assert.equal(textRanking.querySelector(".nsb-tools"), null, "cover-less text ranking stays excluded");

  // Hiding a duplicated book from the bestseller grid hides both copies, and undo restores both.
  const rank4Card = gridCards[3]; // 싯다르타 (also in .flex-corner)
  const matchingSlide = slides[1];
  click(rank4Card.querySelector(".nsb-hide-icon"));
  await waitFor(
    () => rank4Card.style.display === "none" && matchingSlide.style.display === "none",
    2000,
    "hiding book hides both copies on the page"
  );
  assert.ok(syncStore.hiddenBooks.includes("kyobo:S000000620195"));

  const undoBtn = document.querySelector(".nsb-undo-toast .nsb-toast-btn");
  assert.ok(undoBtn, "undo toast visible");
  click(undoBtn);
  await waitFor(
    () => rank4Card.style.display !== "none" && matchingSlide.style.display !== "none",
    2000,
    "undo restores both copies"
  );
});

test("(kyobo) detail check hides all duplicate cards on the page for an AI book", async () => {
  const { document } = await boot({
    url: "https://www.kyobobook.co.kr/",
    html: homeBestsellerGridHtml(),
    detailHtmlByUrl: {
      "https://product.kyobobook.co.kr/detail/S000000620195":
        "<html><body><main><div>AI 활용 여부</div><div>예</div></main></body></html>"
    },
    adapters: ["adapters/kyobo.js"]
  });
  const gridCard = document.querySelector('.bestseller [data-test-rank="4"]');
  const slide = document.querySelectorAll(".flex-corner .swiper-slide")[1];
  await waitFor(
    () => gridCard.style.display === "none" && slide.style.display === "none",
    2000,
    "detail check hides both duplicate cards"
  );
});

test("(kyobo) long li.prod_item does not produce nested duplicate cards, and direct anchor cards work", () => {
  const w = loadKyobo(
    `<ul>
       <li class="prod_item">
         <div class="prod_area">
           <a class="prod_info" href="https://product.kyobobook.co.kr/detail/S000200000099"><img src="${COVER}" alt="표지"></a>
           <a class="prod_link" href="https://product.kyobobook.co.kr/detail/S000200000099">아주 긴 설명이 있는 검색 카드</a>
           <p>${"설명 ".repeat(1300)}</p>
         </div>
       </li>
     </ul>
     <div class="direct-grid">
       <a href="/detail/S000200000100"><img src="${COVER}" alt="표지"><span>직접 앵커 카드 제목</span></a>
       <a href="/detail/S000200000101"><img src="${COVER}" alt="표지"><span>두 번째 직접 앵커 카드</span></a>
     </div>`,
    { host: "search.kyobobook.co.kr", pathname: "/search" }
  );
  const cards = w.adapter.findCards(w.document);
  assert.equal(cards.length, 3, "1 li.prod_item + 2 direct anchor cards, no nested .prod_area");
  assert.equal(cards[0].tagName, "LI");
  assert.equal(cards[1].tagName, "A");
  assert.equal(w.adapter.getBookLink(cards[1]), "/detail/S000200000100");
});
