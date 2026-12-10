# 예정 경기 구매 전환 — Phase 0 조사 결과

조사일: 2026-12-05
범위: `my_tasks.md` Phase 0. 애플리케이션 코드와 DB는 변경하지 않았다.

## 1. 현재 구매 흐름 (Task 0.1)

| 구간 | 현재 구현 | 전환 영향 |
|---|---|---|
| 구매 입력 | `frontend/src/components/betting/PurchaseController.tsx`가 확인 시 UUID `request.id`와 슬립 스냅샷을 `sessionStorage`에 보존하고 `createServerPurchase` 호출 | 재시도에서 같은 UUID와 같은 전체 슬롯 요청을 보존해야 함. 현재는 아이템 배열을 평탄화해 그룹 경계를 `ticketId=item.id`로 보냄 |
| 구매 API/DTO | `POST /api/bet-purchases`; `PurchaseRequest(requestId, raceId, raceKind, lines[])`. 각 `Line`은 `lineId`, `betType`, `selections`, `unitStake`, 옵션 `ticketId` | `requestId`를 `purchaseId`로 이름·의미 변경. `lines[]`를 `slots[]/tickets[]`로 중첩. 응답의 `id` 및 UI 참조도 구매 ID 의미를 명확히 하도록 정리 필요 |
| 구매 서비스 | `BettingService.purchase`: 요청 UUID 검증, 사용자별 advisory lock, `(user_id,idempotency_key)` 재시도 탐색 및 hash 비교, 예정 경주/출전마/금액 검증, 잔액 차감, 구매 JSONB와 원장 저장을 트랜잭션으로 처리 | 잠금 키와 기존 구매 검색을 `(user_id,purchase_id)`로 맞춤. UUID가 전역 PK이므로 다른 사용자 소유 ID 재사용 시 정보 노출 없이 충돌/권한 오류 처리 필요. 검증과 포인트 원자성은 유지 |
| 상세 | `GET /api/bet-purchases/{purchaseId}`; 본인 소유 조건으로 구매·경주·잔액을 읽고 JSONB를 응답 | 슬롯 ID 기준 선택 상세 필터가 추가될 예정. 본인 소유 검증 유지 |
| 목록 | `GET /api/bet-purchases` 페이지/커서, 경주·기간·승식·상태 필터, 정렬, 선택적 조합 포함 | JSONB 집계/필터를 정규화 테이블 조인 또는 `exists`로 옮김. 구매 행 중복 없이 요약해야 함 |
| 요약 | `GET /api/bet-purchases/summary`; 구매 수/금액은 구매행, 티켓 수는 JSONB 요소를 집계 | 티켓 수를 `bet_ticket` 기준으로 집계. 슬롯 수 개념은 현재 응답에 없음 |
| 경주 플로팅 | `RaceTicketsFloating.tsx`가 위 summary 및 목록 API를 호출하고 현재 `combinations`를 티켓 그룹화해 영수증 렌더링 | 응답에서 slot 경계를 명시하고 UI 그룹화가 slot ID를 따르도록 변경 필요 |

기존 요청은 이미 클라이언트가 UUID `requestId`를 만든다. 다만 DB `purchase_id`는 `@GeneratedValue(UUID)`로 서버가 별도 생성하고, 요청 UUID는 `idempotency_key`에 저장된다. 따라서 요청/응답/경로에서 UUID를 사용하는 사실만으로 현재 구매 ID가 클라이언트 생성이라고 볼 수 없다.

## 2. 스키마 비교와 전환 기준 (Task 0.2)

기준은 `purchase_schema_draft.md`의 `bet_purchase`, `bet_purchase_slot`, `bet_ticket`, `bet_ticket_selection` 제안이다. 취소/환불 테이블은 범위 밖이다.

| 테이블 | 주요 컬럼 및 키 | 현재 상태 |
|---|---|---|
| `bet_purchase` | `purchase_id uuid PK`, `user_id bigint FK`, `race_id bigint FK`, `race_kind racing.race_kind`, `total_stake bigint`, `status`, `request_hash`, `created_at` | 기존 `purchase_id`는 서버 생성, 별도 `idempotency_key`, `race_key`, `bet_kind`, JSONB `payload`가 존재. `race_key`, `bet_kind`, payload를 신규 정규화 원본에서 제거하는 방향 |
| `bet_purchase_slot` | `slot_id bigint identity PK`, `purchase_id uuid FK`, `slot_order`, `mode text CHECK`; `(purchase_id,slot_order)` unique | 신규. 같은 구매 안의 사용자 표시/구매 입력 그룹 경계를 보존 |
| `bet_ticket` | `ticket_id bigint identity PK`, `slot_id bigint FK`, `ticket_order`, `bet_type text FK -> bet_pool(pool_code)`, `unit_stake` | 신규. 현재 payload line이 표현하는 개별 조합을 행으로 저장 |
| `bet_ticket_selection` | PK `(ticket_id,chul_no)`, `race_id`, `hr_no`, nullable `jk_no`, nullable `position`; race-entry FK와 경주 일치 복합 FK, non-null position 부분 unique | 신규. 현재 payload 내 selection을 정규화. horse/jockey ID는 서버가 `race_entry`에서 읽음 |
| `point_ledger` | 현행 `ledger_id`, `user_id`, `delta`, `balance_after`, transaction/reference 컬럼 | 구매 전환에서 유지·연결 대상. `purchase_id` 참조를 위한 text reference 현행 계약 확인 필요 |

기준 FK 타입은 초안 및 기존 DDL과 일치한다: `users.id`와 `race.race_id`는 bigint, `race_entry` PK는 `(race_id,chul_no)`, `bet_pool.pool_code`는 text. DB enum label은 `UPCOMING`, `PAST_BLIND` 대문자다. 기존 `bet_purchase.race_kind`는 text 소문자 `upcoming`이며 변환 대상이다.

### 요청 hash 규칙 제안 (Task 0.4)

1. hash 입력은 검증·저장 결과를 결정하는 요청 필드만 포함한다: `raceId`, `raceKind`, 슬롯 배열(순서 포함), 각 슬롯 `mode`, 티켓 배열(순서 포함), 티켓 `betType`, `unitStake`, 선택 목록.
2. 제외: 클라이언트가 만들지 않는 `slot_id`/`ticket_id`, 서버 조회값 `hr_no`/`jk_no`, 시간, 잔액, 표시용 이름.
3. 순서 의미: `slotOrder`와 `ticketOrder`는 배열 위치로 정하고 명시 순번 필드를 중복 전송하지 않는다. ordered 승식 선택은 position 오름차순으로 정규화하고, unordered 선택은 `chulNo` 오름차순으로 정규화한다. 슬롯/티켓 배열 순서는 유지한다. 이렇게 해야 그룹 경계와 카드 표시 순서가 해시에 반영된다.
4. canonical JSON은 필드 순서를 고정하고 UTF-8 SHA-256 hex로 계산한다. 같은 의미의 unordered 선택 입력 순열만 같은 hash가 된다. 구매 UUID는 조회 키이므로 hash 본문에는 넣지 않는다.
5. DB 저장 시 배열 인덱스 + 1이 각각 `slot_order`, `ticket_order`가 되고, 생성된 `slot_id`와 `ticket_id`는 다음 단계 FK 및 응답에서만 연결한다.

현재 hash는 flat line들을 `lineId` 정렬하며 selection을 승식에 따라 정렬한다. `requestId`는 canonical body에 포함하고 `ticketId` 그룹은 hash에서 제외한다. 신규 그룹 경계를 보존하는 hash와 의미가 다르므로 기존 요청 hash를 신규 요청과 상호 재사용할 수 없다. 기존 데이터 backfill이 금지되어 있으므로 이는 개발 데이터 초기화와 함께 경계 지어야 한다.

## 3. 테이블 소유권 및 초기화 (Task 0.3, 0.8)

### 기준/수집 데이터 — 보존

`db/init/01_schema.sql`이 생성하는 테이블: `racecourse`, `bet_pool`, `entry_status`, `glossary`, `jockey`, `trainer`, `owner`, `horse`, `horse_rating_history`, `horse_treatment`, `race`, `race_entry`, `entry_checkpoint`, `race_split`, `race_corner_order`, `race_payout`, `race_odds`, `entry_change`, `entry_career_snapshot`, `ingest_log`. `02_reference.sql` 및 압축 seed의 lookup/reference 데이터도 보존 대상이다. Phase 0은 초기화나 DDL을 실행하지 않았다.

### 애플리케이션 소유

- 구매/포인트: `racing.bet_purchase`, `racing.point_ledger` — 현재 `backend/src/main/resources/db/migration/V1__purchase_and_points.sql`에서 생성.
- 사용자/인증은 `racing.users`와 인증 테이블/JPA mapping을 별도 inventory 해야 한다. 구매 전환의 초기화 대상으로 간주하지 않는다.
- 확인한 Java JPA 엔티티는 `BetPurchase`, `PointLedger`, `User`. `race` 조회는 JDBC 기반이며 `PastRaceRepository` 주석상 경주 테이블을 JPA entity로 매핑하지 않는다.

### 초기화/DDL 도구 현황

- 실제 Flyway 설정·dependency는 현재 확인되지 않았다 (`backend/build.gradle` 및 `application.yaml`). 파일 경로/이름 `db/migration/V1__purchase_and_points.sql`만으로 Flyway가 적용된다고 볼 수 없다.
- `spring.sql.init.mode: always`가 위 파일을 `schema-locations`로 지정하므로 Spring SQL init이 매 시작 시 실행한다. DDL은 `CREATE TABLE IF NOT EXISTS`이며 앱 테이블 두 개를 생성한다.
- Hibernate `ddl-auto: update`가 켜져 있어 JPA 엔티티 스키마를 별도 관리한다.
- `db/init/01_schema.sql`은 기준 테이블 DDL이며 앱 구매 테이블과 분리돼 있다. 개발 초기화 구현 시 명시적 앱 소유 목록만 대상으로 하고 기준 schema 전체 drop/cascade는 금지해야 한다.
- 2026-12-05 로컬 `localhost:5433/trackon`에는 init 스크립트에서 확인되지 않는 구형 앱 테이블도 존재하며, 조사 시 구매 21건/포인트 원장 23건이 확인됐다. 이는 사용자가 말한 실제 개발 서버와 다를 수 있어 제거 대상으로 삼지 않는다.
- Phase 1 실행 시 사용자 지시로 방침을 변경했다. `db/scripts/reset-dev-app-tables.sql`이 `01_schema.sql`에 선언된 racing 테이블만 보호하고 그 외 사용자 테이블·데이터와 Flyway 이력을 정리한다.

## 4. 확인이 남은 계약

초안의 `purchase_id` PK는 클라이언트 생성이고 별도 `idempotency_key`가 없다고 적혀 있다. 반면 기존 API에는 클라이언트 `requestId`와 서버 `purchase_id`가 동시에 존재한다. Phase 0 기준은 **클라이언트 UUID를 `purchase_id`로 승격하고 별도 `idempotency_key`를 제거**하는 것이다. 같은 ID + 같은 hash는 기존 결과, 같은 ID + 다른 hash는 409로 처리한다. 이는 현재 구조와의 차이를 명시한 구현 기준이며, 사용자별 재시도 탐색과 소유권 보호를 유지한다.

다른 남은 구현 확인은 포인트 원장 참조 FK 가능성, 상태 허용값, 삭제 정책, 배포 데이터베이스 초기화 안전장치다. 이들은 Task 1 migration 준비에서 현행 DDL/환경을 바탕으로 결정한다. Phase 0 조사만으로 앱 코드·DB를 수정하거나 개발 DB를 초기화하지 않았다.
