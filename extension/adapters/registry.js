(() => {
  const adapters = [];

  function normalise(s) {
    return (s || "").toLowerCase().replace(/\s+/g, " ").trim();
  }

  function stripToText(html) {
    return (html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, "\n")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");
  }

  function hasGenericAiDisclosure(text) {
    const flat = (text || "").replace(/\s+/g, " ");
    if (/본\s*도서는\s*생성형\s*인공지능\s*\(\s*AI\s*\)\s*기술을\s*활용하여\s*제작/.test(flat)) return true;
    if (/AI\s*\(\s*생성형\s*\)\s*활용\s*제작\s*도서/.test(flat)) return true;
    if (/AI\s*활용\s*제작\s*도서/.test(flat)) return true;
    if (/AI\s*생성\s*출판물/.test(flat)) return true;
    return false;
  }

  function extractPublisherFromText(text) {
    const idx = (text || "").search(/출판사/);
    if (idx === -1) return null;
    const lines = text.slice(idx, idx + 120).split("\n").map((s) => s.trim()).filter(Boolean);
    const after = (lines[0] || "").replace(/^출판사\s*[:：]?\s*/, "").trim();
    const name = after || lines[1] || "";
    const clean = name.replace(/[|·•].*$/, "").trim().slice(0, 60);
    return clean || null;
  }

  // Extract a stable book identity from a book-detail-ish link so that a
  // container holding several *different* books can be told apart from a
  // single-book card that merely repeats the same book link (cover + title).
  function bookLinkKeyOf(a) {
    const href = (a.getAttribute("href") || "").trim();
    if (!href || href.startsWith("#") || /^javascript:/i.test(href)) return null;
    let m;
    if ((m = href.match(/\/(?:v\d+\/)?book\/([^/?#]+)/))) return decodeURIComponent(m[1]); // millie, ridi select
    if ((m = href.match(/\/books\/(\d+)/))) return m[1]; // ridi
    if ((m = href.match(/\/product\/goods\/(\d+)/i))) return m[1]; // yes24
    if (/wproduct\.aspx/i.test(href) && (m = href.match(/[?&]ItemId=([A-Za-z0-9_-]+)/i))) return m[1]; // aladin
    if ((m = href.match(/\/detail\/([A-Za-z0-9_-]+)/))) return m[1]; // kyobo
    if ((m = href.match(/\/dig\/epd\/(?:ebook|sam)\/([A-Za-z0-9_-]+)/i))) return m[1]; // kyobo ebook
    return null;
  }

  function dataBookKeyOf(el) {
    const v = el.dataset.bookId || el.dataset.bookid || el.dataset.productId || el.dataset.goodsNo;
    return v ? v.trim() : null;
  }

  // Count distinct book identities referenced inside `node`. Anchors pointing
  // at the same book ID collapse into one entry.
  function countDistinctBookKeys(node) {
    const keys = new Set();
    const candidates = node.querySelectorAll("a[href], [data-book-id], [data-bookid], [data-product-id], [data-goods-no]");
    for (const el of candidates) {
      const key = el.tagName === "A" ? (bookLinkKeyOf(el) || dataBookKeyOf(el)) : dataBookKeyOf(el);
      if (key) {
        keys.add(key);
        if (keys.size >= 2) break;
      }
    }
    return keys.size;
  }

  function findAncestorCard(el, extraSelector) {
    let node = el;
    for (let i = 0; i < 8 && node && node !== document.body; i++) {
      if (node.nodeType !== 1) {
        node = node.parentElement;
        continue;
      }
      if (node.closest("header, nav, footer")) return null;
      const tag = node.tagName.toLowerCase();
      const cls = (node.className && typeof node.className === "string" ? node.className : "").toLowerCase();
      const isCard =
        (extraSelector && node.matches(extraSelector)) ||
        tag === "article" ||
        tag === "li" ||
        node.getAttribute("role") === "listitem" ||
        /(^|[\s_-])(book|ebook|product|item|card|tile|result)([\s_-]|$)/.test(cls) ||
        Boolean(node.dataset.bookId || node.dataset.bookid || node.dataset.productId || node.dataset.goodsNo);
      if (isCard) {
        // Reject multi-book containers (e.g. a listing <article> wrapping many
        // different books): hiding it would wipe unrelated cards. Ancestors
        // only contain more books, so bail out right away.
        if (countDistinctBookKeys(node) >= 2) return null;
        const len = normalise(node.textContent || "").length;
        if (len > 15 && len < 3500) return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  globalThis.NoSlopBooks = {
    register(adapter) {
      adapters.push(adapter);
    },
    getAdapter(hostname) {
      const host = (hostname || "").toLowerCase();
      return adapters.find((a) => a.matchHost.test(host)) || null;
    },
    utils: {
      normalise,
      stripToText,
      hasGenericAiDisclosure,
      extractPublisherFromText,
      findAncestorCard,
      bookLinkKeyOf
    }
  };
})();
