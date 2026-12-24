# NoSlopBooks (`v1.1.0`)

밀리의서재, 교보문고, 리디(리디북스·리디셀렉트), 알라딘, YES24에서 AI 생성 도서(일명 AI 슬롭/딸깍 도서)와 차단한 출판사의 책을 자동으로 숨기거나 흐리게 표시하는 Chrome Manifest V3 확장 프로그램입니다.

## 지원 서점 (5개 플랫폼)

| 플랫폼 | 도메인 | 동작 방식 |
| --- | --- | --- |
| **밀리의서재** | `millie.co.kr` | 카드 스캔 + 상세 페이지(`제작 방식: AI 생성`) 확인(도서별 7일 재확인, 확인 결과는 로컬 캐시) |
| **교보문고** | `kyobobook.co.kr` | 카드 내 출판사명 **즉시 차단** + 상세 페이지(`AI(생성형) 활용 제작 도서` 등) 확인 |
| **리디 / 리디셀렉트** | `ridibooks.com`, `select.ridibooks.com` | 카드 내 출판사명 **즉시 차단** (상세 페이지 fetch 없음) |
| **알라딘** | `aladin.co.kr` | 카드 내 출판사명 **즉시 차단** (상세 페이지 fetch 없음) |
| **YES24** | `yes24.com` | 카드 내 출판사명 **즉시 차단** + 저자란 `저 (AI 생성)` 표기 즉시 감지 |

## 주요 기능

- **사유별 숨김 처리**: 수동 숨김 · 카드 AI 표시 · 출판사 차단 · 키워드/저자 · 상세 페이지 공식 AI 제작 표시
- **카드 위 빠른 제어**: 각 도서 카드 우측 상단의 눈 아이콘으로 책을 바로 숨기고, 하단 알림에서 실행 취소할 수 있습니다. 출판사 차단은 책 상세 페이지의 버튼과 '이 출판사 책을 모두 숨길까요?' 알림에서 할 수 있습니다.
- **검증된 기본 차단 출판사**: 공개 서점 AI 제작 표시 데이터 기반으로 검증된 기본 목록을 포함하며([data/README.md](data/README.md)), 팝업에서 개별 출판사를 **허용/복원**할 수 있습니다.
- **차단 목록 공유**: 팝업에서 차단 목록을 JSON(`no-slop-books-blocklist.json`)으로 내보내거나 가져와 병합할 수 있습니다.
- **오탐 최소화**: ChatGPT 등 AI 주제를 다룬 인간 저자 도서를 가리지 않도록 기본 키워드와 출판사 정확 일치 기준을 적용합니다.
- **최소 권한**: `storage` 단일 권한만 사용하며(`tabs` 권한 미사용), 외부 서버로 어떠한 데이터도 전송하지 않습니다.

## 폴더 구조

```text
extension/
├── manifest.json
├── defaults.json
├── content.js
├── popup.html / popup.js
├── adapters/
│   ├── registry.js
│   ├── millie.js
│   ├── kyobo.js
│   ├── ridi.js
│   ├── aladin.js
│   └── yes24.js
├── _locales/ (ko, en)
└── icons/ (16, 32, 48, 128px PNG)
data/
├── publisher-audit.json
└── README.md
docs/
├── CNAME
└── privacy.html
store-assets/
scripts/
├── generate-icons.swift
└── package-extension.sh
```

## 로컬 설치 방법 (압축 해제된 확장 프로그램 로드)

1. Chrome에서 `chrome://extensions` 열기
2. 우측 상단 **개발자 모드** 활성화
3. **압축해제된 확장 프로그램을 로드합니다** 클릭 후 `extension/` 폴더 선택
4. 위 5개 서점에서 검색 결과를 탐색하며 동작 확인

## Chrome Web Store 제출용 패키징

```bash
chmod +x scripts/package-extension.sh
bash scripts/package-extension.sh
```

`dist/no-slop-books-v1.1.0.zip`이 생성됩니다. 스토어 등록 문구·권한 사유·체크리스트는 [CHROMEWEBSTORE.md](CHROMEWEBSTORE.md), 개인정보처리방침은 [PRIVACY.md](PRIVACY.md) 및 [docs/privacy.html](docs/privacy.html)을 참고하세요. 공개 개인정보처리방침 페이지는 GitHub Pages 커스텀 도메인인 <https://noslopbooks.chukycheese.dev/privacy.html> 에서 서비스됩니다.

## 후원 (선택)

NoSlopBooks는 무료로 제공되는 오픈 소스 확장 프로그램입니다. 유용하셨다면 [Buy Me a Coffee](https://buymeacoffee.com/chukyoyounx)를 통해 자발적으로 커피 한 잔을 후원해 주실 수 있습니다.
