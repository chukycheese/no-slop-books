# Changelog

All notable changes to NoSlopBooks are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Hidden book titles & per-book unhide in popup** (#10): Store book title, bookstore label, and timestamp locally (`hiddenBookMeta`) when hiding a book from a listing card or detail page, and display readable titles with a bookstore badge and one-click unhide button in the popup (pruned to match the 300-book FIFO cap).
- **6-second undo toast for publisher blocking** (#10): Blocking a publisher from the detail page button or the 3-book suggestion toast now shows a 6-second confirmation toast with an undo (`되돌리기`) button that restores the previous blocked publisher list and rescans immediately.

### Changed
- **Flicker-free settings rescan** (#10): Evaluate each book card atomically during a full rescan so switching Hide/Dim modes or editing blocklists no longer causes frame-by-frame flicker.

### Fixed
- **Multi-tab popup hide counts** (#10): Persist per-bookstore counts (`counts.bySite`) in local storage so browsing one bookstore in another tab no longer overwrites another store's popup statistics; resetting statistics clears all store counts, and blocklist export/import preserves per-site stats and hidden book metadata.
- **Kyobo duplicate-book hide icons** (#11): Deduplicate detected cards by card element rather than book ID so books shown in earlier homepage sections keep their hide icon in bestseller and subsequent sections while still preventing nested overlap within a single card.
- **Toast button single-line wrap & host-CSS protection** (#12): Enforce `white-space: nowrap` and explicit box-sizing, font, and line-height rules on toast layers and buttons so host bookstore stylesheets cannot cramp messages or wrap button labels across multiple lines.

## [1.1.0] - 2026-12-19

### Added
- **Single hide icon, undo toast & 3-book publisher-block suggestion** (#7): Replaced the two text buttons on listing/carousel cards with a single 26px eye-off hide icon and a 6-second undo toast (`실행 취소`); after hiding 3 distinct books from the same publisher across bookstores, a non-blocking toast suggests blocking that publisher (`출판사 숨기기` / `닫기` / `이 출판사는 묻지 않기`). Detail pages keep the inline publisher/book control bar.
- **Sync quota guard & expired cache pruning** (#8): Capped synced `hiddenBooks` at the newest 300 entries (FIFO), added a visible popup warning banner when a `chrome.storage.sync` write fails (`syncWriteFailedAt`), and pruned expired (>7 days) `aiCache` entries on load.
- **Chrome Web Store API v2 auto-release workflow & guide** (#9): Added `.github/workflows/release-cws.yml` and setup instructions in `CHROMEWEBSTORE.md` for automated packaging, GitHub Release asset upload, and Chrome Web Store submission on `v*` tags.

### Changed
- **Author boundary matching** (#8): Author blocklist rules now match using whole-token boundaries (consistent with publisher matching), while keyword rules continue to use substring matching.
- **Popup & import/export polish** (#8): Popup version badge and exported JSON blocklists read the version from `manifest.json`; blocklist import merges allowed-default publisher overrides (`disabledDefaultPublishers`).

### Fixed
- **Millie adapter** (#4): Accurate per-book card detection on new-books grids and detail-page carousels (excluding multi-book containers and navigation elements), publisher lookup via Millie's public detail JSON API (`credentials: "omit"`), batch same-page hiding, compact narrow-cover controls, and collapse of fully hidden Virtuoso rows and Swiper carousel gaps.
- **Aladin & Ridi Select adapters** (#5): Anchored Aladin list card toolbars to the bottom-right so cart/buy buttons stay visible, prevented GNB hover menu items from matching as cards, and fixed Ridi Select short-title (1–15 character) grid card detection.
- **Kyobo adapter** (#6): Added product-link host/path guards (excluding event/hottracks/gift links), structural card detection for Tailwind/Swiper layouts, `#publisher-info` detail-page support, middle-dot title vs. publisher disambiguation, and wide-row toolbar placement.
- **Suggestion, unhide & cache correctness** (#8): Skip publisher suggestions when the publisher is already blocked, re-evaluate immediately after unhiding a card to avoid brief flashes on rule-matched books, and refresh stale HTML-scraped Millie cache entries lacking publisher info.

## [1.0.0] - 2026-12-13

### Added
- **Initial NoSlopBooks Chrome Manifest V3 release**: Automatic AI-disclosure filtering and fast publisher blocking across 5 Korean bookstore platforms — Millie (`millie.co.kr`), Kyobo (`kyobobook.co.kr`), Ridi & Ridi Select (`ridibooks.com`, `select.ridibooks.com`), Aladin (`aladin.co.kr`), and YES24 (`yes24.com`).
- **Hide / Dim modes & custom rules**: Toggle between hiding and dimming matched books, configure custom keywords, authors, and publishers without false positives on AI-topic books, and allow or restore individual publishers from the curated default blocklist (`defaults.json`).
- **Minimal-permission local-first design**: Uses only the `storage` permission (no `tabs` permission, no external backend or analytics), plus JSON blocklist export/import and an optional Buy Me a Coffee footer link.
- **CI & Privacy documentation** (#1, #2, #3): GitHub Actions extension validation workflow (`ci.yml`), bilingual privacy policy (`PRIVACY.md`, `docs/privacy.html`), and Chrome Web Store listing package (`CHROMEWEBSTORE.md`, `store-assets/`).

[Unreleased]: https://github.com/chukycheese/no-slop-books/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/chukycheese/no-slop-books/compare/7d8bb52...v1.1.0
[1.0.0]: https://github.com/chukycheese/no-slop-books/commit/7d8bb52
