# Privacy Policy for NoSlopBooks

> Last Updated: 2026-12-19
>
> 공개 페이지 / Hosted at: <https://noslopbooks.chukycheese.dev/privacy.html> (GitHub Pages, `docs/` + `docs/CNAME` custom domain)

## 한국어 개인정보처리방침

**NoSlopBooks**(이하 "본 확장 프로그램")는 사용자의 개인정보를 일체 수집·판매·외부 전송하지 않으며, 모든 기능은 사용자의 브라우저 내에서만 동작합니다.

### 1. 수집 및 외부 전송하는 데이터 없음
- 본 확장 프로그램은 별도의 개발자 서버를 운영하지 않습니다.
- 사용자의 검색어, 열람한 도서 목록, 서점 계정 정보, IP 주소, 방문 기록 등 어떠한 개인정보나 이용 기록도 외부 서버로 전송하지 않습니다.
- Google Analytics 등 제3자 분석 도구, 광고 SDK, 추적 스크립트를 일체 사용하지 않습니다.
- **서점 페이지와의 통신**: 밀리의서재·교보문고처럼 목록 화면에 AI 제작 표시나 출판사명이 없는 서점에서는 도서 상세 정보를 확인하기 위해 **해당 서점의 상세 정보를 사용자의 브라우저에서 직접 불러옵니다**. 상세 페이지(same-origin 요청)이거나, 그 서점이 공개 상세 API를 제공하는 경우 같은 서점 도메인 안의 공개 API입니다(밀리의서재의 경우 `apis.millie.co.kr` 공개 엔드포인트를 쿠키 없이 호출). 이는 그 서점 사이트와의 직접 통신일 뿐이며, 개발자 서버나 다른 제3자에게는 아무 정보도 전송되지 않습니다. 요청은 이미 열려 있는 서점 도메인 안에서만 이뤄지고, 상세 페이지를 불러오는 경우 사용자가 그 서점에 로그인해 있다면 그 요청에 브라우저의 로그인 세션이 함께 쓰일 수 있습니다(공개 API 호출에는 쿠키를 보내지 않습니다). 요청 결과는 아래 2항의 로컬 캐시에만 보관됩니다.

### 2. 브라우저 내 저장 데이터
사용자가 직접 설정한 값과 확장 프로그램이 계산한 값만 브라우저 내부 저장소에 보관됩니다.
- **설정 및 차단 목록(`chrome.storage.sync`)**: 필터 사용 여부(`enabled`), 숨김/흐리게 모드(`mode`), 도서 상세 페이지 확인 활성화 여부(`detailCheck`), 사용자 지정 키워드·저자·출판사 목록(`keywords`·`authors`·`publishers`), 직접 숨긴 도서 ID(`hiddenBooks`, 최근 300개까지 보관), 기본 차단 출판사 중 허용한 항목(`disabledDefaultPublishers`). Chrome 동기화가 활성화된 경우 사용자의 Google 계정을 통해 본인 기기 간에만 동기화됩니다.
- **숨긴 도서 메타데이터(`chrome.storage.local` / `hiddenBookMeta`)**: 사용자가 직접 숨긴 도서의 제목과 서점 식별자(`site`), 숨긴 시각(`ts`)을 도서 ID별로 저장합니다. `hiddenBooks`에 남아 있는 도서만 유지하며(확장 프로그램 로드 시 자동 정리), `chrome.storage.sync`의 8KB/아이템 할당량을 피하기 위해 로컬 저장소에 둡니다. 외부로 전송되지 않습니다.
- **로컬 판별 캐시(`chrome.storage.local` / `aiCache`)**: 상세 페이지에서 확인한 AI 제작 표시 여부와 출판사명을 도서 ID별로 저장하며, 항목마다 확인 시각이 함께 기록됩니다. 확인한 지 7일이 지난 도서는 다음에 목록에 나타날 때 다시 확인하며, 확인한 지 7일이 지난 캐시 항목은 확장 프로그램이 자동으로 삭제합니다. 나머지 항목은 확장 프로그램을 삭제하거나 브라우저의 확장 프로그램 데이터를 지울 때까지 유지됩니다. 외부로 전송되지 않습니다.
- **필터링 통계(`chrome.storage.local` / `counts`)**: 서점별 통계(`bySite[site]`: `ai`·`publisher`·`keyword`·`manual`, 합계 `total`, 갱신 시각 `updatedAt`), 마지막으로 방문한 서점(`lastSite`), 그리고 하위 호환을 위한 평탄화 필드(`ai`, `publisher`, `keyword`, `manual`, `total`, `site`, `updatedAt`). 팝업에 숫자로 보여 주기 위한 값으로, 어떤 책을 보았는지 같은 개별 열람 기록은 담지 않습니다.
- **저장 실패 표시(`chrome.storage.local` / `syncWriteFailedAt`)**: 동기화 저장소 쓰기가 실패했음을 팝업 경고로 알리기 위한 시각값으로, 도서 정보는 담지 않으며 다음 성공한 저장에서 삭제됩니다.

### 3. 권한 사용 목적
- **`storage` 권한**: 위 2항의 설정·차단 목록·로컬 캐시·통계를 브라우저에 저장하기 위해 사용합니다.
- **사이트 접근 권한 (`millie.co.kr`, `kyobobook.co.kr`, `ridibooks.com`, `aladin.co.kr`, `yes24.com`)**: 지정된 5개 서점 페이지에서 도서 카드를 식별하고, 공식 AI 제작 표시 및 출판사명을 확인해 도서를 숨기거나 '출판사 숨기기'/'이 책 숨기기' 버튼을 표시하는 목적에만 사용됩니다. 그 밖의 사이트에서는 전혀 동작하지 않습니다.

### 4. 데이터 삭제 및 제어
- **개별 삭제**: 팝업의 목록에서 차단 출판사·숨긴 도서를 항목별로 삭제할 수 있고, 기본 차단 출판사는 '허용'/'차단 복원'으로 항목별 전환할 수 있습니다.
- **통계 초기화**: 팝업의 '초기화' 버튼으로 필터링 통계를 0으로 되돌릴 수 있습니다.
- **내보내기/가져오기**: 차단 목록(출판사·숨긴 도서·저자·허용한 기본 출판사)을 JSON 파일로 내보내거나 가져와 병합할 수 있습니다. 내보낸 파일은 사용자의 기기에만 저장되며 어디에도 전송되지 않습니다.
- **전체 삭제**: 캐시·통계·설정을 포함한 확장 프로그램의 모든 로컬 데이터는 확장 프로그램을 삭제(Chrome의 'Chrome에서 삭제')하면 브라우저에서 즉시 함께 완전히 삭제됩니다. Chrome 동기화로 본인 Google 계정에 동기화된 설정은 Chrome 동기화 설정에서 함께 관리·삭제할 수 있습니다.

### 5. 외부 링크
- 팝업의 후원 링크(Buy Me a Coffee)와 본 문서의 GitHub Issues 링크는 **사용자가 직접 클릭할 때만** 새 탭으로 열립니다. 확장 프로그램이 이 주소들로 백그라운드에서 자동으로 요청을 보내는 동작은 없습니다.
- 후원은 전적으로 자발적이며, 후원 여부와 관계없이 모든 기능을 동일하게 사용할 수 있습니다.

### 6. 문의처
개인정보 관련 문의는 [GitHub Issues](https://github.com/chukycheese/no-slop-books/issues)로 남겨 주세요.

---

## English Privacy Policy

**NoSlopBooks** collects nothing, sells nothing, and transmits nothing to the developer or any third party; every feature runs entirely inside your own browser.

### 1. No External Data Collection
- NoSlopBooks operates entirely inside your browser and has no developer-operated backend server.
- No search queries, book views, bookstore credentials, IP addresses, or browsing history are collected or transmitted off your device.
- No third-party analytics, advertising, or tracking libraries are used.
- **Communication with bookstore pages**: On stores whose listing pages do not show an AI-production disclosure or publisher name (for example Millie's Library and Kyobo Book Centre), the extension fetches book details directly from that store's own website — either the store's book detail page (a same-origin request) or, where the store provides one, its own public detail API on the same bookstore domain (for Millie's Library: the public `apis.millie.co.kr` endpoint, called without cookies). This is direct communication with that bookstore site only — nothing is sent to any developer server or other third party. Requests stay within the store domain you already have open; when a detail page is fetched while you are signed in to that store, your browser's existing session may accompany that request (public API calls never send cookies). The result is kept only in the local cache described in section 2.

### 2. Data Stored in Your Browser
Only values you set yourself and values the extension computes are stored in your browser.
- **Preferences & Blocklists (`chrome.storage.sync`)**: Filter toggle (`enabled`), hide/dim mode (`mode`), detail-page check toggle (`detailCheck`), custom keywords/authors/publishers (`keywords`, `authors`, `publishers`), manually hidden book IDs (`hiddenBooks`, the newest 300 are kept), and allowed-default publisher overrides (`disabledDefaultPublishers`). When Chrome Sync is enabled in your browser, these preferences sync only across your own devices via your Google Account.
- **Hidden Book Metadata (`chrome.storage.local`, key `hiddenBookMeta`)**: Stores the title, bookstore identifier (`site`), and timestamp (`ts`) for each manually hidden book, keyed by book ID. Only entries whose ID is still in `hiddenBooks` are kept (pruned on load). Kept in local storage to avoid the 8KB-per-item quota of `chrome.storage.sync`. Never transmitted anywhere.
- **Local Verification Cache (`chrome.storage.local`, key `aiCache`)**: Stores, per book ID, whether the detail page showed an official AI-production disclosure and what publisher name it showed, each with the time it was checked. A book is re-checked only after 7 days have passed since its entry was written; cache entries older than 7 days are deleted automatically, and the remaining entries stay stored until you remove the extension or clear its extension data. Never transmitted anywhere.
- **Filtering Counters (`chrome.storage.local`, key `counts`)**: Per-site counters in `bySite[site]` (`ai`, `publisher`, `keyword`, `manual`, `total`, `updatedAt`), the last visited bookstore (`lastSite`), and flat fields for backward compatibility (`ai`, `publisher`, `keyword`, `manual`, `total`, `site`, `updatedAt`). These exist only to display numbers in the popup and contain no per-book browsing record.
- **Write-failure flag (`chrome.storage.local`, key `syncWriteFailedAt`)**: a timestamp recorded when a `chrome.storage.sync` write fails so the popup can show a visible warning. It contains no book data and is deleted on the next successful save.

### 3. Permissions Usage
- **`storage`**: Saves the preferences, blocklists, local cache, and counters described in section 2.
- **Host permissions (`millie.co.kr`, `kyobobook.co.kr`, `ridibooks.com`, `aladin.co.kr`, `yes24.com`)**: Used strictly on those five bookstore domains to detect book cards, check official AI-production disclosures and publisher labels, and display per-card Hide buttons. It does nothing on any other site.

### 4. User Control & Deletion
- **Remove individual items**: In the popup you can delete blocked publishers and hidden books one by one, and toggle each default-blocked publisher between "allow" and "restore block".
- **Reset counters**: The popup's reset button returns the filtering counters to zero.
- **Export / import**: You can export your blocklists (publishers, hidden books, authors, allowed default publishers) to a JSON file, or import one and merge it. The exported file is saved on your device only and is never transmitted.
- **Delete everything**: All local data — cache, counters, and settings — is erased from your browser at once when you remove the extension ("Remove from Chrome"). Settings synced to your own Google Account via Chrome Sync can be managed or deleted in your Chrome Sync settings.

### 5. External Links
- The voluntary support link (Buy Me a Coffee) in the popup and the GitHub Issues link in this document open in a new tab **only when you click them**. The extension never contacts these addresses automatically in the background.
- Support is entirely voluntary, and every feature is available the same way regardless of whether you contribute.

### 6. Contact
For privacy questions, please open an issue on [GitHub Issues](https://github.com/chukycheese/no-slop-books/issues).
