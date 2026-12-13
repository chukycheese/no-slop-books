(() => {
  const { register, utils } = globalThis.NoSlopBooks;

  const DETAIL_LINK_SELECTOR = [
    'a.prod_info[href]',
    'a.prod_link[href]',
    'a[href*="product.kyobobook.co.kr/detail/"]',
    'a[href*="ebook-product.kyobobook.co.kr/dig/epd/"]'
  ].join(", ");

  function isProductHref(href) {
    if (!href || href.startsWith("javascript:")) return false;
    if (/event\.kyobobook\.co\.kr/i.test(href)) return false;
    return /\/detail\/[A-Za-z0-9_-]+|\/dig\/epd\/(?:ebook|sam)\/[A-Za-z0-9_-]+/i.test(href);
  }

  register({
    id: "kyobo",
    label: "교보문고",
    matchHost: /(^|\.)kyobobook\.co\.kr$/,
    supportsDetailCheck: true,

    isDetailPage() {
      const host = location.hostname.toLowerCase();
      if (host === "product.kyobobook.co.kr" && /\/detail\/[^/?#]+/.test(location.pathname)) {
        return true;
      }
      if (host === "ebook-product.kyobobook.co.kr" && /\/dig\/epd\/(?:ebook|sam)\/[^/?#]+/.test(location.pathname)) {
        return true;
      }
      return false;
    },

    findCards(root) {
      const scope = root || document;
      const cards = new Set();
      scope.querySelectorAll("li.prod_item").forEach((li) => {
        if (!li.closest("header, nav, footer")) cards.add(li);
      });
      if (cards.size === 0) {
        scope.querySelectorAll('a[href*="product.kyobobook.co.kr/detail/"], a[href*="ebook-product.kyobobook.co.kr/dig/epd/"]').forEach((a) => {
          if (!isProductHref(a.getAttribute("href"))) return;
          const card = utils.findAncestorCard(a, "li.prod_item");
          if (card) cards.add(card);
        });
      }
      return [...cards];
    },

    getBookLink(card) {
      const candidates = card.querySelectorAll(DETAIL_LINK_SELECTOR);
      for (const a of candidates) {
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
      const anchorPub = card.querySelector(".prod_publish a.text")?.textContent?.trim();
      if (anchorPub) return anchorPub;
      const wrapText = card.querySelector(".prod_publish")?.textContent?.trim() || "";
      if (!wrapText) return null;
      const beforeDot = wrapText.split("·")[0].trim();
      return beforeDot && beforeDot.length <= 60 ? beforeDot : null;
    },

    resolveDetailUrl(href) {
      try {
        const url = new URL(href, location.origin);
        if (url.hostname === "search.kyobobook.co.kr" && url.pathname.startsWith("/detail/")) {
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
})();
