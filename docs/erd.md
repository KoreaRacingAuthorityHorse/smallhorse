# TRACK:ON ERD

범위: `racing` 스키마 전체. 두 부분으로 나뉜다.
- **경주 데이터**: 마사회 공공데이터. DDL `db/init/01_schema.sql`, 시드로만 바뀐다.
- **서비스 데이터**: 유저·포인트·구매. 백엔드 Flyway(`backend/src/main/resources/db/migration` V1~V3)가 만들고, 앱이 쓴다.

실행 방법은 `db/README.md`, 개발 DB 초기화는 `docs/flyway-development-db.md`에 있다. ERD클라우드 가져오기용 DDL은 `docs/erd/erdcloud.sql`. 기능별 데이터는 `docs/feature-list.md`, 원천 API는 `docs/kra-api-plan.md` 참고.

![ERD](erd.png)

```mermaid
erDiagram
  racecourse ||--o{ race : "개최"
  race ||--o{ race_entry : "출전"
  horse ||--o{ race_entry : "출전"
  jockey |o--o{ race_entry : "기승"
  trainer |o--o{ race_entry : "관리"
  owner |o--o{ race_entry : "소유"
  trainer |o--o{ horse : "현재 관리"
  owner |o--o{ horse : "현재 소유"
  entry_status ||--o{ race_entry : "결과 상태"
  race_entry ||--o{ entry_checkpoint : "지점 기록"
  race_entry ||--o| entry_career_snapshot : "경주 시점 성적"
  race_entry ||--o{ entry_change : "기수변경·출전취소"
  race ||--o{ race_split : "선두 구간기록"
  race ||--o{ race_corner_order : "통과 순서"
  race ||--o{ race_payout : "확정 배당"
  bet_pool ||--o{ race_payout : "승식"
  race ||--o{ race_odds : "모든 조합 배당"
  bet_pool ||--o{ race_odds : "승식"
  horse ||--o{ horse_rating_history : "레이팅 이력"
  horse ||--o{ horse_treatment : "진료"
  users ||--o{ bet_purchase : "구매"
  users ||--o{ point_ledger : "포인트 내역"
  bet_purchase |o--o{ point_ledger : "구매·지급"
  race ||--o{ bet_purchase : "대상 경주"
  bet_purchase ||--|{ bet_purchase_slot : "묶음"
  bet_purchase_slot ||--|{ bet_ticket : "마권"
  bet_pool ||--o{ bet_ticket : "승식"
  bet_ticket ||--|{ bet_ticket_selection : "고른 말"
  race_entry ||--o{ bet_ticket_selection : "출전마"

  racecourse { smallint meet_code PK "1 서울 2 제주 3 부산경남 4 영천" }
  race {
    bigint race_id PK
    text race_key UK "경마장-YYYYMMDD-번호"
    smallint meet_code FK
    date race_date
    smallint race_no
    text status "SCHEDULED FINISHED CANCELLED"
    boolean is_final "결과 확정"
    integer distance_m
    text grade_raw
    text weather
    text track_state
    numeric water_pct
  }
  race_entry {
    bigint race_id PK,FK
    smallint chul_no PK "출주번호"
    text hr_no FK
    text horse_name "경주 당시 이름"
    text jk_no FK
    text tr_no FK
    text ow_no FK
    text status_code FK
    smallint finish_pos
    numeric finish_time
    numeric win_odds
    smallint popularity_rank
    smallint body_weight_kg
    text equipment
    smallint bleeding_count
  }
  horse {
    text hr_no PK "마번"
    text name "최신 이름"
    text sire_hr_no
    text dam_hr_no
    text trainer_no FK
    text owner_no FK
    boolean is_active
    integer starts_total
    bigint prize_total
  }
  jockey { text jk_no PK }
  trainer { text tr_no PK }
  owner { text ow_no PK }
  entry_status { text status_code PK "ENTERED FINISHED SCRATCHED ..." }
  bet_pool { text pool_code PK "WIN ... TRIFECTA" }
  entry_checkpoint {
    bigint race_id PK,FK
    smallint chul_no PK,FK
    text checkpoint PK "S1F 1C G3F ..."
    smallint pass_rank
    numeric cum_time
  }
  entry_career_snapshot { bigint race_id PK,FK }
  entry_change { bigint change_id PK }
  race_split { bigint race_id PK,FK }
  race_corner_order { bigint race_id PK,FK }
  race_payout {
    bigint race_id PK,FK
    text pool_code PK,FK
    smallint hit_no PK
    text combination
    numeric odds
  }
  horse_rating_history { text hr_no PK,FK }
  horse_treatment { bigint treatment_id PK }
  race_odds {
    bigint race_id PK,FK
    text pool_code PK,FK
    text combination PK
    numeric odds
  }
  users {
    bigint id PK
    varchar provider "GOOGLE"
    varchar provider_id
    varchar nickname UK
    bigint point_balance "현재 포인트"
    timestamptz terms_agreed_at
  }
  point_ledger {
    bigint ledger_id PK
    bigint user_id FK
    uuid purchase_id FK
    bigint delta "구매 -, 지급 +"
    bigint balance_after
    text transaction_type "BET_PURCHASE BET_PAYOUT"
  }
  bet_purchase {
    uuid purchase_id PK "클라이언트 생성"
    bigint user_id FK
    bigint race_id FK
    race_kind race_kind "UPCOMING PAST_BLIND"
    bigint total_stake
    text status "PENDING SETTLED CANCELLED"
    varchar request_hash "재시도 판별"
  }
  bet_purchase_slot {
    bigint slot_id PK
    uuid purchase_id FK
    int slot_order
    text mode "INDIVIDUAL COMBINATION"
  }
  bet_ticket {
    bigint ticket_id PK
    bigint slot_id FK
    bigint race_id FK
    text bet_type FK "bet_pool"
    bigint unit_stake
    text outcome "HIT MISS REFUND"
    bigint return_amount
  }
  bet_ticket_selection {
    bigint ticket_id PK,FK
    smallint chul_no PK "race_entry와 복합 FK"
    text hr_no
    smallint position "순서형 승식의 예측 착순"
  }
```

## 테이블

| 테이블 | 한 행의 의미 | 행 수(시드) | 원천 API |
|---|---|---:|---|
| `racecourse` | 경마장 | 4 | 코드 |
| `bet_pool` | 승식 | 7 | 코드 |
| `entry_status` | 출전 상태(출전예정·완주·취소 등) | 9 | 코드 |
| `glossary` | 입문자용 용어 | 75 | 자체 작성 |
| `race` | 경주 1건 (예정·종료) | 9,732 | 경주개요 API3_1, 결과종합 API299, 경주계획표 API72_2, 경주로정보 API189_1 |
| `race_entry` | 경주 × 출전마 | 101,898 | 경주성적정보 API214_1, 출전표 API26_2, 마체중 API25_1, 장구·폐출혈 API24_1 |
| `entry_checkpoint` | 경주 × 출전마 × 지점 | 535,587 | 경주성적정보 API214_1 (경마장별 필드 통일) |
| `entry_career_snapshot` | 경주 × 출전마 (경주 시점 통산 성적) | 101,898 | 결과종합 API299, 출전표 API26_2 |
| `race_split` | 경주 × 200m 구간 (선두 기준) | 64,364 | 구간별 성적 API6_1 |
| `race_corner_order` | 경주 × 지점 (통과 순서 원문) | 44,949 | 코너별순위 API303 |
| `race_payout` | 경주 × 승식 × 적중 조합 | 106,170 | 요약성적표 API34_1 |
| `race_odds` | 경주 × 승식 × 모든 조합 | 490,326 (2026-10~11) | 확정배당율 통합 API160_1 |
| `horse` | 경주마 | 9,120 (현역 4,056) | 경주성적정보, 경주마 상세 API8_2 |
| `jockey` / `trainer` / `owner` | 기수 / 조교사 / 마주 | 838 / 139 / 934 | 경주성적정보, API12_1·API11_1 / API19_1 / API14_1 |
| `entry_change` | 기수변경·출전취소 1건 | 3,331 | API10_1, API9_1 |
| `horse_rating_history` | 말 × 레이팅 수집일 | 22,968 | API77 |
| `horse_treatment` | 진료 1건 | 41,656 (최근 출전마 1,609두) | API141 |
| `ingest_log` | 원천 API 적재 이력 | 30 | 적재 스크립트 |

서비스 테이블 (Flyway, 시드 없음 · 앱이 채운다)

| 테이블 | 한 행의 의미 | 만드는 곳 |
|---|---|---|
| `users` | 유저 1명. 현재 포인트(`point_balance`)를 함께 둔다 | 구글 로그인·회원가입 |
| `point_ledger` | 포인트 변동 1건 (구매 차감, 적중·환불 지급) | 구매·정산 |
| `bet_purchase` | 구매 확정 1건 (예정 경주 / 지난 경주) | `POST /api/bet-purchases` |
| `bet_purchase_slot` | 한 구매 안의 묶음(개별·조합 입력 단위) | 〃 |
| `bet_ticket` | 마권 1장 (승식·금액, 정산 결과) | 〃, 지난 경주는 구매 즉시 정산 |
| `bet_ticket_selection` | 마권이 고른 출전마 1두 | 〃 |

시드 데이터: 2023-01-06 ~ 2026-11-22. 확정 경주 9,706개, 예정 경주 22개(시드 생성 시점에 아직 달리지 않은 당일 경주).

## 설계 결정

1. **경주 식별자:** 내부 키는 `race_id`(숫자), 외부에 노출하는 키는 `race_key`(`경마장-YYYYMMDD-번호`, 예: `1-20261011-5`). 둘 다 유일하다.
2. **출전마 식별자:** `(race_id, chul_no)`. 출주번호는 그 경주 안에서만 쓰는 등번호라서 말 자체는 `hr_no`로 가리키고, `(race_id, hr_no)`도 유일하게 둔다.
3. **이름은 두 군데:** 마번 393두, 마주 16명, 조교사 1명이 기간 중 이름이 바뀌었다. 마스터(`horse` 등)는 최신 이름, `race_entry`는 경주 당시 이름을 저장한다.
4. **기수·조교사·마주 번호:** 전국에서 유일하고 여러 경마장에서 활동하므로 경마장을 키에 넣지 않는다. 가장 많이 활동한 경마장을 `home_meet`로 둔다.
5. **결과 상태 코드화:** 마사회 `ordBigo` 원문(출전취소 등)을 `entry_status` 코드로 바꾸고, 모의베팅 환불 여부(`refundable`)를 함께 둔다.
6. **경주 전 정보와 결과의 분리:** 블라인드 모의베팅이 결과를 미리 노출하지 않도록 경주 시점 통산 성적은 `entry_career_snapshot`에 따로 둔다. 예정 경주는 `race.status = 'SCHEDULED'`, 결과 컬럼이 비어 있는 상태로 들어온다.
7. **0은 값 없음:** 마사회 API가 "없음"을 0으로 주는 필드(레이팅, 구간 기록 등)는 NULL로 바꿔 저장한다.
8. **조회 시점 성적:** 기수·조교사·마주·경주마의 통산·1년 성적은 API 조회 시점 값이라 마스터에 두고 `stats_at`에 수집일을 남긴다. 블라인드 화면에는 경주 시점 값(`entry_career_snapshot`)만 쓴다.
9. **모든 조합 배당은 따로:** `race_payout`은 적중 조합만(정산용), `race_odds`는 모든 조합(학습용 "이 조합이었다면")이다. `race_odds`는 양이 많아 최근 2개월만 시드에 넣는다.
10. **새 테이블 최소화:** 경주로 정보(날씨·함수율)는 경주별 값이라 `race`에, 장구·폐출혈은 출전별 값이라 `race_entry`에 컬럼으로 넣었다.
11. **경주 데이터와 서비스 데이터의 소유 분리:** 같은 `racing` 스키마에 있지만 경주 테이블 20개는 `db/init`(시드)이, 서비스 테이블은 Flyway가 관리한다. 개발 DB 초기화 스크립트(`db/scripts/reset-dev-app-tables.sql`)는 경주 테이블만 남기고 서비스 테이블을 지운다.
12. **구매는 구매 → 묶음 → 마권 → 고른 말:** 승식은 마권마다(`bet_ticket.bet_type`) 두고, 고른 말은 `race_entry`와 복합 FK로 묶어 다른 경주의 말을 고를 수 없게 했다. 말 이름·기수 이름은 중복 저장하지 않고 `race_entry`에서 읽는다.
13. **포인트는 잔액 + 내역:** 현재 잔액은 `users.point_balance`, 변동은 모두 `point_ledger`에 남긴다. 구매 차감과 정산 지급이 한 트랜잭션에서 일어나고, 같은 구매에 같은 종류의 기록은 한 번만 생긴다(유일 인덱스).
14. **정산 결과는 마권에:** `bet_ticket.outcome`(HIT·MISS·REFUND)과 `return_amount`. 지난 경주는 구매 즉시 채우고, 예정 경주는 결과 확정 뒤 채울 자리다.

## 아직 없는 것

- 회원가입 보너스 같은 포인트 지급 규칙(지급 종류는 `point_ledger.transaction_type`에 추가하면 된다)
- 예정 경주 정산(결과 확정 후 `bet_ticket.outcome` 채우기)
- 랭킹
