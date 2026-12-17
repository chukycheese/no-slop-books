(() => {
  const { register, utils } = globalThis.NoSlopBooks;

  const BOOK_HREF = /\/book\/[^/?#]+/;
  const GRID_CARD_SELECTOR = "div.grid > a[href*='/book/']";
  const CAROUSEL_CARD_SELECTOR = ".Book__StyledBookWrapperInner, .swiper-slide";

  function isBookAnchor(el) {
    return Boolean(el) && el.tagName === "A" && BOOK_HREF.test(el.getAttribute("href") || "");
  }

  function firstBookAnchorIn(container) {
    return [...container.querySelectorAll("a[href*='/book/']")].find((a) =>
      BOOK_HREF.test(a.getAttribute("href") || "")
    );
  }

  // Distinct book identities referenced inside a container. Links that point
  // at the same book (cover + title) collapse into one entry.
  function distinctBookIds(container) {
    const ids = new Set();
    for (const a of container.querySelectorAll("a[href*='/book/']")) {
      const id = utils.bookLinkKeyOf(a);
      if (id) ids.add(id);
    }
    return ids;
  }

  register({
    id: "millie",
    label: "밀리의서재",
    matchHost: /(^|\.)millie\.co\.kr$/,
    supportsDetailCheck: true,

    // URL-only decision: detail pages legitimately contain many /book/ links
    // (bottom carousel), so DOM link counting is unreliable here.
    isDetailPage() {
      return /\/(?:v\d+\/)?book\/[^/?#]+/.test(location.pathname);
    },

    findCards(root) {
      const scope = root || document;
      const byBookId = new Map(); // bookId -> card (first container wins)

      const add = (el) => {
        if (!el || el.closest("header, nav, footer")) return false;
        const a = isBookAnchor(el) ? el : firstBookAnchorIn(el);
        if (!a) return false;
        const href = a.getAttribute("href") || "";
        const id = utils.bookLinkKeyOf(a);
        if (!id) return false;
        if (byBookId.has(id)) return false;
        byBookId.set(id, el);
        return true;
      };

      // 1. New-books style list: <div class="grid"> with direct-child anchors,
      //    one book per anchor. The anchor itself is the card.
      scope.querySelectorAll(GRID_CARD_SELECTOR).forEach((a) => add(a));

      // 2. Detail/home carousels: single-book containers such as
      //    .Book__StyledBookWrapperInner and .swiper-slide. Containers holding
      //    more than one distinct book are skipped; their inner elements are
      //    matched instead, so exactly one card per book id survives.
      scope.querySelectorAll(CAROUSEL_CARD_SELECTOR).forEach((el) => {
        const ids = distinctBookIds(el);
        if (ids.size === 1) add(el);
      });

      // 3. Fallback for other layouts: walk up to a plausible single-book card.
      scope.querySelectorAll("a[href*='/book/']").forEach((a) => {
        if (a.closest("header, nav, footer")) return;
        const card = utils.findAncestorCard(a);
        if (card) add(card);
      });

      return [...byBookId.values()];
    },

    getBookLink(card) {
      if (card && card.matches && card.matches("a[href*='/book/']")) {
        const href = card.getAttribute("href");
        return BOOK_HREF.test(href || "") ? href : null;
      }
      const a = card?.querySelector("a[href*='/book/']");
      return a ? a.getAttribute("href") : null;
    },

    getBookId(href) {
      const m = (href || "").match(/\/book\/([^/?#]+)/);
      return m ? `millie:${decodeURIComponent(m[1])}` : null;
    },

    getCardPublisher(card) {
      // Tight selectors only: a loose [class*="publish"] used to match the
      // publish-date filter widgets on list pages.
      const el = card.querySelector("[class*='publisher'], [class*='Publisher']");
      const txt = (el?.textContent || "").trim();
      return txt && txt.length <= 60 ? txt : null;
    },

    // Find the detail body's publisher row: the leaf element whose exact text
    // is the "출판사" label plus the value rendered next to it.
    findDetailPublisherRow() {
      for (const el of document.querySelectorAll("body *")) {
        if (el.children.length > 0) continue;
        if (el.closest("header, nav, footer")) continue;
        if (el.closest(".swiper, .swiper-slide, .Book__StyledBookWrapper")) continue;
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

    // Publisher parsed from the visible detail body DOM, if any.
    getDetailBodyPublisher() {
      return this.findDetailPublisherRow()?.publisher || null;
    },

    resolveDetailUrl(href) {
      try {
        return new URL(href, location.origin).href;
      } catch {
        return null;
      }
    },

    getRawBookId(href) {
      const m = (href || "").match(/\/book\/([^/?#]+)/);
      return m ? decodeURIComponent(m[1]) : null;
    },

    // Millie's v4 pages are client-rendered, so the HTML response of a detail
    // URL contains no publisher data. The public JSON API does, without any
    // login cookie (covered by the existing *.millie.co.kr host permissions).
    getDetailFetchSpec(href, bookId) {
      const rawId = this.getRawBookId(href) ||
        (bookId ? String(bookId).replace(/^millie:/, "") : null);
      if (!rawId) return null;
      return {
        url: `https://apis.millie.co.kr/v3/content/detail/book/${encodeURIComponent(rawId)}/`,
        init: { credentials: "omit" },
        parse: (payload) => this.parseDetailApiResponse(payload)
      };
    },

    parseDetailApiResponse(payload) {
      if (!payload || typeof payload !== "object") return null;
      const sections = ["book_report", "publisher_review", "author_report", "toc", "ai_content_info"];
      const text = sections
        .map((key) => {
          const v = payload[key];
          if (typeof v === "string") return v;
          if (v == null) return "";
          try {
            return JSON.stringify(v);
          } catch {
            return "";
          }
        })
        .join("\n");
      // NOTE: is_ai_use refers to Millie's own AI features (AI chat/docent)
      // and is deliberately NOT used as an AI-authored-book signal.
      return {
        ai: this.isAiDetail(text),
        publisher: typeof payload.publisher === "string" ? payload.publisher.trim() || null : null,
        source: "api"
      };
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
