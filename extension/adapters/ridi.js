(() => {
  const { register } = globalThis.NoSlopBooks;

  function isSelectHost() {
    return location.hostname.toLowerCase().startsWith("select.");
  }

  // RIDI select grid cards (li.GridBookList_Item) carry nothing but the title
  // (4-15 characters is common), so the shared text-length heuristic in
  // registry.findAncestorCard drops them. RIDI cards are <li> elements whose
  // links all point at a single book, so resolve cards locally: climb to the
  // nearest card-like ancestor and require it to reference one book only, so
  // nav menus and multi-book containers never match.
  function ridiBookKey(a) {
    const m = (a.getAttribute("href") || "").match(/\/books?\/(\d+)/);
    return m ? m[1] : null;
  }

  function distinctBookKeys(node) {
    const keys = new Set();
    for (const a of node.querySelectorAll('a[href*="/books/"], a[href*="/book/"]')) {
      const key = ridiBookKey(a);
      if (!key) continue;
      keys.add(key);
      if (keys.size >= 2) return keys.size;
    }
    return keys.size;
  }

  function findRidiCard(link) {
    if (link.closest("header, nav, footer")) return null;
    let node = link;
    for (let i = 0; i < 8 && node && node !== document.body; i++) {
      if (node.nodeType !== 1) {
        node = node.parentElement;
        continue;
      }
      const cls = typeof node.className === "string" ? node.className : "";
      const isCard =
        node.tagName === "LI" ||
        /(^|[\s_-])(book|ebook|product|item|card|tile|result)([\s_-]|$)/i.test(cls) ||
        Boolean(node.dataset.bookId || node.dataset.bookid || node.dataset.productId || node.dataset.goodsNo);
      if (isCard) {
        // One book per card: an ancestor holding several different books is a
        // listing wrapper, and ancestors only contain more books, so bail out.
        if (distinctBookKeys(node) >= 2) return null;
        const len = (node.textContent || "").replace(/\s+/g, " ").trim().length;
        if (len > 0 && len < 3500) return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  register({
    id: "ridi",
    label: "리디",
    matchHost: /(^|\.)ridibooks\.com$/,
    supportsDetailCheck: false,

    isDetailPage() {
      if (isSelectHost()) {
        return /^\/book\/\d+/.test(location.pathname);
      }
      return /^\/books\/\d+/.test(location.pathname);
    },

    findCards(root) {
      const scope = root || document;
      const cards = new Set();
      if (isSelectHost()) {
        scope.querySelectorAll("li.SearchResultBookList_Item, li.GridBookList_Item").forEach((li) => cards.add(li));
      }
      scope.querySelectorAll('a[href*="/books/"], a[href*="/book/"]').forEach((a) => {
        if (!/\/books?\/\d+/.test(a.getAttribute("href") || "")) return;
        const card = findRidiCard(a);
        if (card) cards.add(card);
      });
      return [...cards];
    },

    getBookLink(card) {
      const a = card.querySelector('a.SearchResultBookList_Meta[href*="/book/"], a[href*="/books/"], a[href*="/book/"]');
      return a ? a.getAttribute("href") : null;
    },

    getBookId(href) {
      const m = (href || "").match(/\/books?\/(\d+)/);
      return m ? `ridi:${m[1]}` : null;
    },

    getCardPublisher(card) {
      const selectPub = card.querySelector(".SearchResultBookList_Publisher")?.textContent?.trim();
      if (selectPub) return selectPub;
      for (const a of card.querySelectorAll('a[href*="/search"]')) {
        const rawHref = a.getAttribute("href") || "";
        let decoded = rawHref;
        try {
          decoded = decodeURIComponent(rawHref);
        } catch {}
        if (/출판사\s*:/.test(decoded)) {
          const txt = (a.textContent || "").trim();
          if (txt && txt.length <= 60) return txt;
        }
      }
      return null;
    }
  });
})();
