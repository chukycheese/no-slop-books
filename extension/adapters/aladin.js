(() => {
  const { register, utils } = globalThis.NoSlopBooks;

  // Aladin's GNB (top menu) <li> items embed hover layers whose promo banners
  // link to wproduct.aspx, and they use plain <li>/<div> markup (no semantic
  // <nav>/<header> tags). Exclude those containers explicitly.
  const NON_CARD_SELECTOR =
    "header, nav, footer, .header_layer_box, [id^='head_'], [id^='#head_']";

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
      const boxes = [...scope.querySelectorAll(".ss_book_box")].filter((el) => !el.closest(NON_CARD_SELECTOR));
      if (boxes.length) return boxes;

      const cards = new Set();
      scope.querySelectorAll('a[href*="wproduct.aspx"]').forEach((a) => {
        const card = findListCard(a);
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

  // Cards outside .ss_book_box (grid view ul.b-booklist rows and similar) are
  // plain <li> elements. A real card always shows the product cover behind a
  // product link (image.aladin.co.kr/product/...), while GNB banner links wrap
  // /img/bn/ artwork and sidebar widgets wrap author images — so require the
  // cover link before accepting a generic <li> ancestor as a card.
  function hasProductCoverLink(node) {
    for (const a of node.querySelectorAll('a[href*="wproduct.aspx"]')) {
      if (a.querySelector('img[src*="/product/"]')) return true;
    }
    return false;
  }

  function findListCard(link) {
    if (link.closest(NON_CARD_SELECTOR)) return null;
    let node = link;
    for (let i = 0; i < 8 && node && node !== document.body; i++) {
      if (node.nodeType !== 1) {
        node = node.parentElement;
        continue;
      }
      if (node.classList.contains("ss_book_box")) return node;
      if (node.tagName === "LI" && hasProductCoverLink(node)) return node;
      node = node.parentElement;
    }
    return null;
  }
})();
