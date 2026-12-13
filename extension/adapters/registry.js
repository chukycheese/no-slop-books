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
      findAncestorCard
    }
  };
})();
