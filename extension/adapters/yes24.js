(() => {
  const { register, utils } = globalThis.NoSlopBooks;

  register({
    id: "yes24",
    label: "YES24",
    matchHost: /(^|\.)yes24\.com$/,
    supportsDetailCheck: false,

    isDetailPage() {
      return /^\/product\/goods\/\d+/i.test(location.pathname);
    },

    findCards(root) {
      const scope = root || document;
      const cards = new Set();
      scope.querySelectorAll("#yesSchList > li[data-goods-no], li[data-goods-no]").forEach((li) => {
        if (!li.closest("header, nav, footer")) cards.add(li);
      });
      if (cards.size === 0) {
        scope.querySelectorAll(".itemUnit").forEach((el) => {
          if (!el.closest("li[data-goods-no]") && !el.closest("header, nav, footer")) {
            cards.add(el);
          }
        });
      }
      if (cards.size === 0) {
        scope.querySelectorAll('a[href*="/product/goods/"]').forEach((a) => {
          const card = utils.findAncestorCard(a, "li[data-goods-no], .itemUnit");
          if (card) cards.add(card);
        });
      }
      return [...cards];
    },

    getBookLink(card) {
      const a = card.querySelector('a.gd_name[href*="/product/goods/"], a[href*="/product/goods/"]');
      return a ? a.getAttribute("href") : null;
    },

    getBookId(href, card) {
      const gno = card?.dataset?.goodsNo;
      if (gno) return `yes24:${gno.trim()}`;
      const m = (href || "").match(/\/product\/goods\/(\d+)/i);
      return m ? `yes24:${m[1]}` : null;
    },

    getCardPublisher(card) {
      const pubEl = card.querySelector('.info_pub a, .info_pub, a[href*="mkEntrNo="]');
      const txt = (pubEl?.textContent || "").trim();
      return txt && txt.length <= 60 ? txt : null;
    },

    isAiCard(card) {
      const authText = (card.querySelector(".info_auth")?.textContent || "").replace(/\s+/g, " ");
      if (!authText) return false;
      return /저\s*\(\s*AI\s*생성\s*\)|\(\s*AI\s*생성\s*\)/i.test(authText);
    }
  });
})();
