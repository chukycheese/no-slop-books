(() => {
  const { register, utils } = globalThis.NoSlopBooks;

  register({
    id: "aladin",
    label: "알라딘",
    matchHost: /(^|\.)aladin\.co\.kr$/,
    supportsDetailCheck: false,

    isDetailPage() {
      return /\/shop\/wproduct\.aspx/i.test(location.pathname);
    },

    findCards(root) {
      const scope = root || document;
      const boxes = [...scope.querySelectorAll(".ss_book_box")].filter((el) => !el.closest("header, nav, footer"));
      if (boxes.length) return boxes;

      const cards = new Set();
      scope.querySelectorAll('a[href*="wproduct.aspx"]').forEach((a) => {
        const card = utils.findAncestorCard(a, ".ss_book_box");
        if (card) cards.add(card);
      });
      return [...cards];
    },

    getBookLink(card) {
      const a = card.querySelector('a.bo3[href*="wproduct.aspx"], a[href*="wproduct.aspx?ItemId="]');
      return a ? a.getAttribute("href") : null;
    },

    getBookId(href, card) {
      const itemAttr = card?.getAttribute("itemid");
      if (itemAttr) return `aladin:${itemAttr.trim()}`;
      const m = (href || "").match(/[?&]ItemId=([A-Za-z0-9_-]+)/i);
      return m ? `aladin:${m[1]}` : null;
    },

    getCardPublisher(card) {
      const pubEl = card.querySelector('a[href*="PublisherSearch="]');
      const txt = (pubEl?.textContent || "").trim();
      return txt && txt.length <= 60 ? txt : null;
    }
  });
})();
