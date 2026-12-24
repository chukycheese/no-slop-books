(() => {
  const { register, utils } = globalThis.NoSlopBooks;

  const DETAIL_LINK_SELECTOR = [
    'a.prod_info[href]',
    'a.prod_link[href]',
    'a[href*="product.kyobobook.co.kr/detail/"]',
    'a[href*="ebook-product.kyobobook.co.kr/dig/epd/"]'
  ].join(", ");

  // Hosts that actually serve book product pages. event. and hottracks. share
  // the same /detail/ path shape for non-book goods, so they never qualify.
  const BOOK_HOST_RE = /^(?:www|store|search|product|ebook-product)\.kyobobook\.co\.kr$/i;
  // Gift/event/culture paths are promotions even when they embed /detail/.
  const NON_BOOK_PATH_RE = /\/(?:gift|event|culture)\//i;
  const BOOK_PATH_RE = /\/detail\/[A-Za-z0-9_-]+|\/dig\/epd\/(?:ebook|sam)\/[A-Za-z0-9_-]+/i;
  // "2026.01.01" and "2026년 12월 22일" both end meta lines.
  const DATE_LIKE_RE = /^(?:\d{4}[.\-]\d{1,2}[.\-]\d{1,2}|\d{4}\s*년\s*\d{1,2}\s*월)/;
  const PRICE_LIKE_RE = /^(?:[\d,]+\s*원?|무료)$/;

  function currentHost() {
    try {
      return (typeof location !== "undefined" && location.hostname) || null;
    } catch {
      return null;
    }
  }

  function isProductHref(href, hostOverride) {
    if (!href || href === "#" || href.startsWith("javascript:")) return false;
    if (NON_BOOK_PATH_RE.test(href)) return false;
    if (!BOOK_PATH_RE.test(href)) return false;
    const m = href.match(/^https?:\/\/([^/?#]+)/i);
    if (m) return BOOK_HOST_RE.test(m[1]);
    // Host-relative /detail/ links only qualify on book hosts; hottracks pages
    // expose their goods under /gift/detail/..., already rejected above.
    return BOOK_HOST_RE.test(hostOverride || currentHost() || "");
  }

  function isProductAnchor(a, hostOverride) {
    return Boolean(a) && a.tagName === "A" && isProductHref(a.getAttribute("href"), hostOverride);
  }

  // Book identity only for links that pass the product-host/path guards, so
  // event/gift links inside a card never count as a second book.
  function anchorBookId(a, hostOverride) {
    if (!isProductAnchor(a, hostOverride)) return null;
    return utils.bookLinkKeyOf(a);
  }

  function distinctBookIds(node, hostOverride) {
    const ids = new Set();
    if (node.tagName === "A") {
      const self = anchorBookId(node, hostOverride);
      if (self) ids.add(self);
    }
    for (const a of node.querySelectorAll("a[href]")) {
      const key = anchorBookId(a, hostOverride);
      if (key) ids.add(key);
      if (ids.size >= 2) return ids;
    }
    return ids;
  }

  function isUsableCardNode(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.closest("header, nav, footer")) return false;
    const tag = node.tagName.toLowerCase();
    if (tag === "ul" || tag === "ol" || tag === "table" || tag === "tbody" || tag === "body" || tag === "html") return false;
    if (node.getAttribute("role") === "list") return false;
    const len = utils.normalise(node.textContent || "").length;
    return len >= 2 && len <= 3500;
  }

  function hasCoverImage(node) {
    return Boolean(node.querySelector("img"));
  }

  // A book card must carry a title-ish book link (text or a label), so a
  // pure-image promo banner whose one link points at /detail/ never qualifies.
  function hasTitleishBookLink(node, anchorHost) {
    const anchors = node.tagName === "A" ? [node] : node.querySelectorAll("a[href]");
    for (const a of anchors) {
      if (!isProductHref(a.getAttribute("href"), anchorHost)) continue;
      const label =
        (a.textContent || "").trim() ||
        (a.getAttribute("aria-label") || "").trim() ||
        (a.getAttribute("title") || "").trim();
      if (label) return true;
    }
    return false;
  }

  function firstProductAnchor(card, anchorHost) {
    if (isProductAnchor(card, anchorHost)) return card;
    for (const a of card.querySelectorAll("a[href]")) {
      if (isProductHref(a.getAttribute("href"), anchorHost)) return a;
    }
    return null;
  }

  // Visual card units: the slide/list-item shell itself is the card, so the
  // climb must not float above it even when it is the only book around.
  function isCardUnit(node) {
    if (node.tagName === "LI") return true;
    const cls = typeof node.className === "string" ? node.className : "";
    return /(?:^|\s)swiper-slide(?:$|\s)/.test(cls);
  }

  // Climb from a book anchor to the outermost container that still holds
  // exactly one book. Listing wrappers (multiple distinct books) stop the
  // climb, so one container maps to one card.
  function climbToSingleBookContainer(anchor, anchorHost) {
    let node = anchor;
    if (isCardUnit(node)) return node;
    for (let i = 0; i < 10; i++) {
      const parent = node.parentElement;
      if (!parent || parent === document.body) break;
      if (!isUsableCardNode(parent)) break;
      if (distinctBookIds(parent, anchorHost).size !== 1) break;
      node = parent;
      if (isCardUnit(node)) break;
    }
    return node;
  }

  function validateStructuralCard(node, anchorHost) {
    if (!node || node.nodeType !== 1) return null;
    if (node.closest("header, nav, footer")) return null;
    if (!isUsableCardNode(node)) return null;
    if (distinctBookIds(node, anchorHost).size !== 1) return null;
    if (!hasCoverImage(node)) return null;
    if (!hasTitleishBookLink(node, anchorHost)) return null;
    return node;
  }

  // Semantic rows keep their historical behaviour: any li.prod_item outside
  // chrome is a card (addCard still requires a product-book link).
  function semanticRowCard(li) {
    if (li.closest("header, nav, footer")) return null;
    return li;
  }

  register({
    id: "kyobo",
    label: "교보문고",
    matchHost: /(^|\.)kyobobook\.co\.kr$/,
    supportsDetailCheck: true,

    isDetailPage() {
      const host = location.hostname.toLowerCase();
      if (!BOOK_HOST_RE.test(host)) return false;
      if ((host === "product.kyobobook.co.kr" || host === "search.kyobobook.co.kr") && /\/detail\/[^/?#]+/.test(location.pathname)) {
        return true;
      }
      if (host === "ebook-product.kyobobook.co.kr" && /\/dig\/epd\/(?:ebook|sam)\/[^/?#]+/.test(location.pathname)) {
        return true;
      }
      return false;
    },

    findCards(root) {
      const scope = root || document;
      const anchorHost = currentHost();
      const cards = new Set();

      // Deduplicate by card element (not bookId): a book shown in an earlier
      // carousel/corner and again in the bestseller grid must keep its own
      // card and hide icon in every section, while preventing nested overlap
      // within a single card.
      const addCard = (card) => {
        if (!card || card.closest("header, nav, footer")) return;
        if (cards.has(card)) return;
        const link = firstProductAnchor(card, anchorHost);
        if (!link) return;
        const id = anchorBookId(link, anchorHost) || card.dataset?.nsbBookId;
        if (!id) return;
        for (let p = card.parentElement; p; p = p.parentElement) {
          if (cards.has(p)) return;
          if (p === scope) break;
        }
        for (const existing of cards) {
          if (card.contains(existing)) {
            if (existing.matches?.("li.prod_item")) return;
            cards.delete(existing);
          }
        }
        cards.add(card);
      };

      // 1. Semantic list rows (search results, legacy listings): one row per
      //    book regardless of markup drift.
      scope.querySelectorAll("li.prod_item").forEach((li) => addCard(semanticRowCard(li)));

      // 2. Structural pass for the Tailwind/Swiper layouts (home swiper
      //    slides, category grids, bestseller rows): cover-bearing,
      //    single-book containers only. Text-only ranking rows have no <img>
      //    and never validate; promo banners lack a title-ish text link.
      const anchors = new Set();
      scope.querySelectorAll("a[href]").forEach((a) => {
        if (!a.closest("header, nav, footer") && isProductHref(a.getAttribute("href"), anchorHost)) anchors.add(a);
      });
      for (const a of anchors) {
        addCard(validateStructuralCard(climbToSingleBookContainer(a, anchorHost), anchorHost));
      }

      return [...cards];
    },

    getBookLink(card) {
      if (isProductAnchor(card)) return card.getAttribute("href");
      const candidates = card.querySelectorAll(DETAIL_LINK_SELECTOR);
      for (const a of candidates) {
        const href = a.getAttribute("href");
        if (isProductHref(href)) return href;
      }
      for (const a of card.querySelectorAll("a[href]")) {
        const href = a.getAttribute("href");
        if (isProductHref(href)) return href;
      }
      return null;
    },

    getBookId(href) {
      if (!isProductHref(href)) return null;
      const m = href.match(/\/(?:detail|dig\/epd\/(?:ebook|sam))\/([A-Za-z0-9_-]+)/i);
      if (m) return `kyobo:${decodeURIComponent(m[1])}`;
      const q = href.match(/[?&](?:barcode|productId|goodsNo)=([A-Za-z0-9_-]+)/i);
      return q ? `kyobo:${q[1]}` : null;
    },

    getCardPublisher(card) {
      if (!card || card.nodeType !== 1) return null;
      // 1. Explicit publisher markup always beats any text heuristic: the
      //    search rows' .prod_publish link and pbcmCode publisher-search
      //    links (Tailwind cards, detail body).
      const explicit = findExplicitPublisher(card);
      if (explicit) return explicit;
      // 2. Search-style .prod_publish wrapper text ("시프트 · 2026년 07월 30일").
      const wrapText = card.querySelector(".prod_publish")?.textContent?.trim() || "";
      if (wrapText) {
        const parsed = publisherFromMetaLine(utils.normalise(wrapText));
        if (parsed) return parsed;
      }
      // 3. Tailwind meta-line fallback ("이호정 · 리코멘드"), title/price-safe.
      const metaText = findMetaLineText(card);
      if (!metaText) return null;
      return publisherFromMetaLine(metaText);
    },

    // Kyobo wide list rows (search `li.prod_item`, bestseller rows) keep their
    // own 관심 등록/찜하기/장바구니/바로구매 buttons in the top-right corner;
    // anchor our toolbar to the empty bottom-right corner instead. Narrow
    // cover cards (home swiper, category) have no such buttons and keep the
    // default top-right placement.
    getToolbarPlacement(card) {
      if (!card || card.nodeType !== 1) return null;
      const hasOwnActionButtons =
        card.querySelector("button.btn_wish_icon, button.btn_cart_icon") ||
        [...card.querySelectorAll("button, a")].some((el) => /찜\s*하기|장바구니|바로구매|관심\s*등록|담기/.test(el.textContent || ""));
      if (!hasOwnActionButtons) return null;
      return { top: "auto", bottom: "8px", right: "8px" };
    },

    // The current book's own links always sit in the detail body; those cards
    // must never get hide toolbars (content.js consults this on detail pages).
    isBodyCard(card, currentBookId) {
      if (!currentBookId || !card) return false;
      if (isProductAnchor(card) && this.getBookId(card.getAttribute("href")) === currentBookId) return true;
      return [...card.querySelectorAll("a[href]")].some(
        (a) => this.getBookId(a.getAttribute("href")) === currentBookId
      );
    },

    // Publisher row on the product detail body. Live Next.js pages render
    // #publisher-info (pbcmCode publisher link + date, no "출판사" label);
    // legacy pages keep the "출판사" label row, handled below.
    findDetailPublisherRow() {
      const fromInfo = publisherInfoRow();
      if (fromInfo) return fromInfo;
      for (const el of document.querySelectorAll("body *")) {
        if (el.children.length > 0) continue;
        if (el.closest("header, nav, footer")) continue;
        if (el.closest(".swiper-slide, li.prod_item, .nsb-tools")) continue;
        if ((el.textContent || "").trim() !== "출판사") continue;
        const row = el.parentElement;
        if (!row || row.closest("header, nav, footer")) continue;

        let publisher = null;
        const sib = el.nextElementSibling;
        const sibTxt = sib ? (sib.textContent || "").trim() : "";
        if (sibTxt && sibTxt !== "출판사" && sibTxt.length <= 60) {
          publisher = sibTxt.split("\n")[0].trim();
        }
        if (!publisher) {
          const parsed = utils.extractPublisherFromText(row.textContent || "");
          if (parsed && parsed !== "출판사") publisher = parsed;
        }
        if (publisher) return { row, publisher: publisher.trim(), label: el };
      }
      return null;
    },

    getDetailControlsHost() {
      return this.findDetailPublisherRow()?.row || null;
    },

    getDetailBodyPublisher() {
      return this.findDetailPublisherRow()?.publisher || null;
    },

    resolveDetailUrl(href) {
      try {
        const url = new URL(href, location.origin);
        if (/^\/detail\//.test(url.pathname) && url.hostname !== "product.kyobobook.co.kr" && BOOK_HOST_RE.test(url.hostname)) {
          url.hostname = "product.kyobobook.co.kr";
        }
        return url.href;
      } catch {
        return null;
      }
    },

    isAiDetail(text) {
      if (utils.hasGenericAiDisclosure(text)) return true;
      const flat = (text || "").replace(/\s+/g, " ");
      const usageIdx = flat.search(/AI\s*활용/);
      if (usageIdx !== -1 && /AI\s*미사용/.test(flat.slice(usageIdx, usageIdx + 120))) return false;
      const labelIdx = flat.search(/AI\s*활용\s*여부/);
      if (labelIdx !== -1) {
        const windowText = flat.slice(labelIdx, labelIdx + 200);
        if (/\bYes\b/.test(windowText) || /(^|\s)예(\s|$)/.test(windowText) || /활용\s*함/.test(windowText)) {
          return true;
        }
      }
      if (/AI\s*도구\s*활용(?!법|가이드|방법|서)/.test(flat)) return true;
      if (/AI\s*협업(?!법|가이드|방법)/.test(flat)) return true;
      return false;
    }
  });

  // Anchors/elements that point at the publisher by construction: the search
  // rows' .prod_publish link and pbcmCode publisher-search links on Tailwind
  // cards and the detail body. They always beat the "·" text heuristic.
  const EXPLICIT_PUB_SELECTOR = [
    ".prod_publish a.text",
    'a[href*="pbcmCode="]',
    '[onclick*="pbcm"]'
  ].join(", ");

  function findExplicitPublisher(card) {
    for (const el of card.querySelectorAll(EXPLICIT_PUB_SELECTOR)) {
      if (el.tagName === "A" && isProductAnchor(el)) continue;
      const txt = (el.textContent || "").trim().split("\n")[0].trim();
      if (txt && txt.length <= 60 && txt !== "출판사") return txt;
    }
    return null;
  }

  // "저자 · 출판사 · 발행일" meta parsing shared by Tailwind cards that render
  // the meta line as plain text instead of .prod_publish markup.
  function publisherFromMetaLine(metaText) {
    const parts = metaText.split("·").map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) {
      const only = parts[0] || "";
      return only && only.length <= 60 ? only : null;
    }
    const last = parts[parts.length - 1];
    const idx = DATE_LIKE_RE.test(last) ? parts.length - 2 : 1;
    const pub = parts[idx];
    return pub && pub.length <= 60 ? pub : null;
  }

  // The detail body's #publisher-info row: pbcmCode publisher link plus the
  // publication date ("일레븐 · 2026년 12월 22일"). The .nsb-detail-tools
  // control mounts inside this flex row.
  function publisherInfoRow() {
    const info = document.getElementById("publisher-info");
    if (!info) return null;
    if (info.closest("header, nav, footer")) return null;
    if (info.closest(".swiper-slide, li.prod_item, .nsb-tools, .nsb-detail-tools")) return null;
    let publisher = null;
    const link = info.querySelector('a[href*="pbcmCode="]') || info.querySelector("a");
    if (link && !isProductAnchor(link)) {
      const txt = (link.textContent || "").trim().split("\n")[0].trim();
      if (txt && txt.length <= 60 && txt !== "출판사") publisher = txt;
    }
    if (!publisher) publisher = publisherFromMetaLine(utils.normalise(info.textContent || ""));
    if (!publisher || publisher === "출판사") return null;
    return { row: info, publisher, label: link || info };
  }

  // Titles, badges, prices and form controls never hold the meta line, and
  // neither does anything that is or wraps a product (book) link: Tailwind
  // titles themselves are full of dots ("챗GPT · 제미나이 · 클로드까지 ...").
  const NON_META_SEL = ".prod_name, .prod_title, .prod_name_group, input, button, select, textarea, label";

  function titleTextsOf(card, anchorHost) {
    const titles = new Set();
    for (const a of card.querySelectorAll("a[href]")) {
      if (!isProductAnchor(a, anchorHost)) continue;
      const t = utils.normalise(a.textContent || "");
      if (t) titles.add(t);
    }
    for (const img of card.querySelectorAll("img[alt]")) {
      const t = utils.normalise(img.getAttribute("alt") || "");
      if (t) titles.add(t);
    }
    return titles;
  }

  function isMetaLineCandidate(el, anchorHost, titles) {
    if (el.closest(NON_META_SEL)) return false;
    if (el.querySelector("input, button, select, textarea")) return false;
    if (el.tagName === "A" && isProductAnchor(el, anchorHost)) return false;
    for (const a of el.querySelectorAll("a[href]")) {
      if (isProductAnchor(a, anchorHost)) return false;
    }
    return !titles.has(utils.normalise(el.textContent || ""));
  }

  // Bestseller/Tailwind rows render "강다은 · 부키 · 2026.01.01" as plain
  // text. Take the deepest short element holding the "·" separator line,
  // preferring full "저자 · 출판사 · 발행일" lines (date-like last part) over
  // stray separators in titles or prices.
  function findMetaLineText(card) {
    const anchorHost = currentHost();
    const titles = titleTextsOf(card, anchorHost);
    let withDate = null;
    let fallback = null;
    for (const el of card.querySelectorAll("*")) {
      const text = utils.normalise(el.textContent || "");
      if (!text || text.length > 120) continue;
      const parts = text.split("·").map((s) => s.trim()).filter(Boolean);
      if (parts.length < 2) continue;
      // Price/discount separators ("15,000원 · 13,900원", "저자 · 15,000원")
      // are not meta lines.
      if (parts.some((p) => PRICE_LIKE_RE.test(p))) continue;
      if (!isMetaLineCandidate(el, anchorHost, titles)) continue;
      if (DATE_LIKE_RE.test(parts[parts.length - 1])) {
        if (!withDate || withDate.contains(el)) withDate = el;
      } else if (!fallback || fallback.contains(el)) {
        fallback = el;
      }
    }
    const chosen = withDate || fallback;
    return chosen ? utils.normalise(chosen.textContent || "") : null;
  }
})();
