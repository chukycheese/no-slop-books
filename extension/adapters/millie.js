(() => {
  const { register, utils } = globalThis.NoSlopBooks;

  register({
    id: "millie",
    label: "밀리의서재",
    matchHost: /(^|\.)millie\.co\.kr$/,
    supportsDetailCheck: true,

    isDetailPage() {
      return /\/(?:v\d+\/)?book\/[^/?#]+/.test(location.pathname) &&
        document.querySelectorAll('a[href*="/book/"]').length <= 1;
    },

    findCards(root) {
      const cards = new Set();
      (root || document).querySelectorAll('a[href*="/book/"]').forEach((a) => {
        const card = utils.findAncestorCard(a);
        if (card) cards.add(card);
      });
      return [...cards];
    },

    getBookLink(card) {
      const a = card.querySelector('a[href*="/book/"]');
      return a ? a.getAttribute("href") : null;
    },

    getBookId(href) {
      const m = (href || "").match(/\/book\/([^/?#]+)/);
      return m ? `millie:${decodeURIComponent(m[1])}` : null;
    },

    getCardPublisher(card) {
      const el = card.querySelector('[class*="publisher"], [class*="publish"]');
      const txt = (el?.textContent || "").trim();
      return txt && txt.length <= 60 ? txt : null;
    },

    resolveDetailUrl(href) {
      try {
        return new URL(href, location.origin).href;
      } catch {
        return null;
      }
    },

    isAiDetail(text) {
      if (utils.hasGenericAiDisclosure(text)) return true;
      const idx = (text || "").search(/제작\s*방식/);
      if (idx === -1) return false;
      const windowText = text.slice(idx, idx + 300);
      return /AI\s*생성/.test(windowText);
    }
  });
})();
