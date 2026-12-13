# Privacy Policy for NoSlopBooks

> Last Updated: 2026-12-13

## 한국어 개인정보처리방침

**NoSlopBooks**(이하 "본 확장 프로그램")는 사용자의 개인정보를 수집, 저장, 판매하거나 개발자 서버로 전송하지 않습니다.

### 1. 수집 및 외부 전송하는 데이터 없음
- 본 확장 프로그램은 별도의 개발자 서버를 운영하지 않습니다.
- 사용자의 검색어, 열람한 도서 목록, 서점 계정 정보, IP 주소, 방문 기록 등 어떠한 개인정보나 이용 기록도 외부 서버로 전송하지 않습니다.
- Google Analytics 등 제3자 분석 도구, 광고 SDK, 추적 스크립트를 일체 사용하지 않습니다.

### 2. 브라우저 내 저장 데이터
사용자가 직접 설정한 값만 브라우저 내부 저장소에 보관됩니다.
- **설정 및 차단 목록(`chrome.storage.sync`)**: 필터 사용 여부, 숨김/흐리게 모드, 사용자 지정 키워드·저자·출판사 목록, 직접 숨긴 도서 ID, 기본 차단 출판사 허용 설정. Chrome 동기화가 활성화된 경우 사용자의 Google 계정을 통해 본인 기기 간에만 동기화됩니다.
- **로컬 판별 캐시(`chrome.storage.local`)**: 상세 페이지의 AI 제작 표시 확인 결과를 최대 7일간 브라우저 내부에 임시 캐시하며, 외부로 전송되지 않습니다.

### 3. 권한 사용 목적
- **`storage` 권한**: 사용자 설정과 차단 목록, 7일 로컬 캐시를 브라우저에 저장하기 위해 사용합니다.
- **사이트 접근 권한 (`millie.co.kr`, `kyobobook.co.kr`, `ridibooks.com`, `aladin.co.kr`, `yes24.com`)**: 지정된 5개 서점 페이지에서 도서 카드를 식별하고, 공식 AI 제작 표시 및 출판사명을 확인해 도서를 숨기거나 '출판사 숨기기'/'이 책 숨기기' 버튼을 표시하는 목적에만 사용됩니다.

### 4. 데이터 삭제 및 제어
사용자는 확장 프로그램 팝업에서 차단 목록을 언제든지 수정·삭제하거나 내보내기/초기화할 수 있으며, 확장 프로그램을 삭제하면 브라우저에 저장된 로컬 데이터가 함께 제거됩니다.

### 5. 문의처
개인정보 관련 문의는 `chu.kyoyoung@gmail.com` 또는 [GitHub Issues](https://github.com/chukycheese/no-slop-books/issues)로 연락해 주세요.

---

## English Privacy Policy

**NoSlopBooks** does not collect, sell, or transmit any personal data or browsing history to the developer or any third party.

### 1. No External Data Collection
- NoSlopBooks operates entirely inside your browser and has no developer-operated backend server.
- No search queries, book views, bookstore credentials, IP addresses, or analytics telemetry are collected or transmitted off your device.
- No third-party analytics, advertising, or tracking libraries are used.

### 2. Data Stored in Your Browser
- **Preferences & Blocklists (`chrome.storage.sync`)**: Filter toggle, hide/dim mode, custom keywords, authors, publishers, manually hidden book IDs, and allowed-default publisher overrides. When Chrome Sync is enabled in your browser, these preferences sync only across your own devices via your Google Account.
- **Local Verification Cache (`chrome.storage.local`)**: Stores temporary 7-day verification results for book detail pages locally in your browser to avoid repeated page requests.

### 3. Permissions Usage
- **`storage`**: Saves your preferences, blocklists, and local 7-day cache.
- **Host permissions (`millie.co.kr`, `kyobobook.co.kr`, `ridibooks.com`, `aladin.co.kr`, `yes24.com`)**: Used strictly on those five bookstore domains to detect book cards, check official AI-production disclosures and publisher labels, and display per-card Hide buttons.

### 4. User Control & Deletion
You can view, export, modify, or clear your lists at any time from the extension popup. Uninstalling the extension removes its local storage from your browser.

### 5. Contact
For privacy questions, contact `chu.kyoyoung@gmail.com` or open an issue on [GitHub Issues](https://github.com/chukycheese/no-slop-books/issues).
