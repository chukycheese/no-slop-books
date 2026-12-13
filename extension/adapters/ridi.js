(() => {
  const { register, utils } = globalThis.NoSlopBooks;

  function isSelectHost() {
    return location.hostname.toLowerCase().startsWith("select.");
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
        scope.querySelectorAll("li.SearchResultBookList_Item").forEach((li) => cards.add(li));
        if (cards.size > 0) return [...cards];
      }
      scope.querySelectorAll('a[href*="/books/"], a[href*="/book/"]').forEach((a) => {
        if (a.closest("header, nav, footer")) return;
        const href = a.getAttribute("href") || "";
        if (!/\/books?\/\d+/.test(href)) return;
        const card = utils.findAncestorCard(a, "li.SearchResultBookList_Item");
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
