# 예정 경기 구매 스키마 재구축 PRD 및 작업 계획

작성일: 2026-12-05

대상: 예정 경기(UPCOMING) 구매, 구매 내역, 구매 상세 조회

기준 문서: [purchase_schema_draft.md](purchase_schema_draft.md)

기준 자료: `db/init/01_schema.sql`, `db/init/02_reference.sql`, 현재 구매 구현 및 SQL 초기화 설정

## 1. 기획 배경과 목표

현재 구매 내역은 `racing.bet_purchase.payload` JSONB 구조를 조회 코드가 직접 해석한다. 개발 단계이며 데이터 초기화가 가능하므로 과거 구매 테이블을 rename하거나 데이터를 이관하지 않는다. `purchase_schema_draft.md`의 구조 초안을 기준으로 새 정규화 테이블을 Flyway로 생성하고 구매 쓰기와 조회를 이 구조로 전환한다. 구매 데이터의 원본은 관계형 테이블이며 조회 원본으로 사용하는 구매 payload JSONB는 두지 않는다.

개발 앱 테이블은 초기화 대상이다. 단, `db/init/01_schema.sql`이 관리하는 테이블 구조와 `db/init/02_reference.sql`이 넣는 기준 데이터는 그대로 보존한다.

Flyway가 애플리케이션 소유 테이블의 생성·버전을 단독 관리하도록 전환한다. 기존 `spring.sql.init`의 구매 DDL 반복 실행과 Hibernate `ddl-auto: update`를 정리한다.

## 2. 용어와 관계

```text
bet_purchase (구매 확정 1건, 클라이언트 purchase_id UUID)
  └─ bet_purchase_slot (한 구매 내 티켓 그룹, 서버 slot_id BIGINT IDENTITY)
       └─ bet_ticket (개별 마권 1장, 서버 ticket_id BIGINT IDENTITY)
            └─ bet_ticket_selection (마권이 선택한 출전마 1행씩)
```

- **구매**는 한 번의 구매 확정 요청이다. `purchase_id`는 클라이언트가 요청 전에 생성하고, 같은 요청의 재시도와 재접속 복구에 재사용한다.
- **슬롯**은 구매 요청 안에서 티켓을 묶는 경계다. 요청의 슬롯 배열 항목마다 서버가 `slot_id`를 발급한다. 한 슬롯은 `mode`, 표시 순서, 티켓 목록을 가진다.
- **구매 방식(`mode`)**은 티켓 입력 방식을 나타낸다. `INDIVIDUAL`은 선택 입력에서 각 티켓을 개별 생성하고, `COMBINATION`은 그룹/라인 입력으로 복수 티켓을 생성한다. DB 저장은 `text + CHECK ('INDIVIDUAL', 'COMBINATION')`를 사용한다.
- **마권**은 개별 조합 한 건이며 서버 발급 `ticket_id`로 식별한다.
- **선택 출전마**는 마권 한 건이 선택한 말 한 마리다. `bet_ticket_selection`은 `(ticket_id, chul_no)` 복합 PK를 사용한다.
- `position`은 클릭 순서가 아니라 EXACTA/TRIFECTA 같은 순서형 승식에서 해당 말이 맡은 예측 착순이다. 순서 없는 승식에서는 NULL이다. 순서형 승식은 `position` 오름차순, 그 외는 `chul_no` 오름차순으로 표시한다.
- 슬롯 경계와 조회 그룹은 `slot_id`로 판단한다. 승식이나 `mode`로 슬롯을 합치거나 나누지 않는다.

## 3. 완료 기준

- `purchase_id`는 클라이언트 생성 UUID이며, `slot_id`와 `ticket_id`는 서버/DB 생성 `bigint GENERATED ALWAYS AS IDENTITY`다.
- 동일 `purchase_id`와 동일 요청 내용은 기존 구매 결과를 반환하고, 같은 ID에 다른 요청 내용은 충돌 처리한다. 별도 `idempotency_key`는 두지 않는다.
- 한 구매 요청은 슬롯 목록으로 표현된다. 슬롯마다 `mode`, `slot_order`, 티켓 목록을 담아 서버가 슬롯 경계를 명확히 알 수 있다.
- 구매 내역 카드형은 마권마다 카드 하나를 표시한다. 그룹과 상세 범위는 슬롯 경계 기준으로 처리한다.
- 선택 출전마에는 `race_id`, `chul_no`, `hr_no`, nullable `jk_no`, nullable `position`을 저장한다. `(ticket_id, chul_no)`가 PK이며, 복합 FK로 티켓 경주와 출전마 경주가 일치하도록 한다.
- 말 이름, 기수 이름, 마체중은 구매 선택 테이블에 중복 저장하지 않고 `race_entry`에서 조회한다. 기준 정보가 바뀌면 해당 표시 값은 현재 값으로 보인다.
- 신규 구매 간 동일 티켓(같은 사용자·경주·승식·마번·순위, 금액 제외)이 탐지되면 기존 구매 금액과 함께 확인 안내를 제공한다. 사용자가 원하면 반복 구매를 허용한다.
- 구매, 슬롯, 마권, 선택, 포인트 차감과 원장 기록은 한 트랜잭션으로 처리한다.
- 향후 구매 취소/환불은 참고 구성만 정의한다. 이번 구현 범위에는 취소·환불 로직이나 환불 테이블을 포함하지 않는다.
- 새 구매 저장·목록·상세·예정 경기 마권 플로팅 조회가 정규화 테이블을 원본으로 사용한다.

## 4. 목표 스키마 방향

세부 컬럼과 DDL 스케치는 `purchase_schema_draft.md`를 기준으로 한다. 아래는 작업 전제다.

### 4.1 `racing.bet_purchase`

- 클라이언트 생성 `purchase_id UUID`를 PK로 사용한다. 구매 요청 시작 시 생성하고 재시도에는 같은 ID를 보낸다.
- `user_id`, `race_id`, `race_kind`, 총액, 상태, 요청 hash, 생성 시각을 저장한다.
- 별도 `idempotency_key`는 두지 않는다. 동일 ID 조회 후 request hash가 같으면 기존 결과를 반환하고, 다르면 충돌로 처리한다.
- `race_id`는 `racing.race(race_id)`를 참조한다. `race_key`는 구매 테이블에 저장하지 않는다.
- `race_kind`는 PostgreSQL enum `racing.race_kind` 및 Java enum을 사용하며 초안 값은 `UPCOMING`, `PAST_BLIND`다.
- 구매 payload JSONB와 단일 `bet_kind`는 두지 않는다. 승식은 티켓별 `bet_type`으로 저장한다.

### 4.2 `racing.bet_purchase_slot`

- `slot_id BIGINT GENERATED ALWAYS AS IDENTITY` PK, `purchase_id` FK, `slot_order`, `mode`를 둔다.
- `mode`는 `text + CHECK`로 `INDIVIDUAL` 또는 `COMBINATION`만 허용한다.
- 클라이언트 요청은 슬롯을 중첩 구조로 표현하고 서버가 저장 시 `slot_id`를 발급한다. 요청 예시:

```json
{
  "purchaseId": "client-generated-uuid",
  "raceId": 123,
  "raceKind": "UPCOMING",
  "slots": [
    { "slotOrder": 1, "mode": "INDIVIDUAL", "tickets": [] },
    { "slotOrder": 2, "mode": "COMBINATION", "tickets": [] }
  ]
}
```

- `UNIQUE (purchase_id, slot_order)`로 구매 안에서 순서를 고정한다. 슬롯 ID는 클라이언트가 보내지 않는다.

### 4.3 `racing.bet_ticket`

- `ticket_id BIGINT GENERATED ALWAYS AS IDENTITY` PK, `slot_id` FK, `ticket_order`, `bet_type`, `unit_stake`를 저장한다.
- `bet_type`은 기준 테이블 `racing.bet_pool(pool_code)`를 참조한다.
- 티켓 순서는 슬롯 순서와 `ticket_order`로 결정한다.

### 4.4 `racing.bet_ticket_selection`

- 복합 PK `(ticket_id, chul_no)`를 사용한다. 한 티켓에 여러 선택 행이 있고 같은 출주번호는 한 티켓 안에서 중복될 수 없다.
- `race_id`는 티켓 및 구매 경주의 일치 여부를 복합 FK로 검증하기 위해 선택 행에 둔다.
- `(race_id, chul_no)`는 `racing.race_entry`의 복합 PK를 참조한다.
- `hr_no`, nullable `jk_no`는 구매 시 `race_entry`에서 읽은 ID 스냅샷이다. 이름과 마체중은 중복 저장하지 않는다.
- `position`은 순서형 승식에서만 저장하며 선택된 말의 착순 예측 순위를 뜻한다. 클릭 순서는 저장하지 않는다.
- 순서형 승식은 `(ticket_id, position)` 유일성을 보장하고, 승식별 position 개수·범위는 서버가 검증한다. 순서 없는 승식은 position을 NULL로 저장하고 `chul_no` 순으로 표시한다.

### 4.5 향후 취소·환불 고려

- 구매 단위 전액 취소, 경기 시작 전만 취소 가능, 정산 완료 구매는 취소 불가라는 업무 방향만 참고로 유지한다.
- 환불 내역은 별도 환불 테이블 및 전용 원장으로 구성하는 안을 검토한다. 이들 테이블·컬럼은 현재 구매 스키마 migration 범위에 포함하지 않는다.
- 환불 내역에서 재구매할 수 있도록 원 구매의 슬롯·티켓 구성을 새 구매 요청으로 복사하는 구상이다. 재구매는 새 `purchase_id`를 사용하고 현재 경주·출전마·잔액 검증을 다시 거친다.

## 5. ID, 재시도 및 중복 티켓 안내

- `purchase_id`: 클라이언트 생성 UUID. 구매 확정 시 한 번 만들고, 성공 여부가 불명확한 재시도에서 같은 값을 쓴다.
- `slot_id`, `ticket_id`: DB가 생성하는 bigint identity PK. 클라이언트 요청에서 이 값을 요구하지 않는다.
- `request_hash`: 같은 `purchase_id`로 다른 요청 내용을 보내는 경우를 검출한다. 슬롯 순서/경계, mode, 티켓 순서, 승식, 금액, 선택 마번과 순위처럼 저장 결과를 결정하는 요청 데이터를 정규화해 계산한다. 서버 생성 ID, 생성 시각, 현재 잔액, 서버가 조회하는 `hr_no`/`jk_no`는 포함하지 않는다.
- 재시도 조회는 인증 사용자와 `purchase_id`로 한다. 기존 건이 있고 hash가 같으면 기존 결과를 반환하고 다르면 충돌 처리한다. 같은 hash의 과거 구매를 이유로 새 `purchase_id`를 자동 차단하지 않는다.
- 새 구매에서 같은 티켓이 있는지 별도로 검사한다. 비교는 동일 사용자·동일 경주에서 `bet_type`, 선택 마번 집합/순위가 같은 경우이며 `unit_stake`는 비교에서 제외한다. 일치 티켓이 있으면 기존 구매 시각과 금액을 안내하고 사용자 확인 후 구매를 허용한다.
- 순서 없는 승식은 선택 마번 집합을 정렬해 비교한다. 순서형 승식은 마번과 `position` 대응이 같아야 한다.
- 동일 구매 요청 재전송 방지와 별도 신규 구매 중복 안내는 서로 다른 기능이며 처리도 분리한다.

## 6. 범위와 제약 조건

### 포함 범위

- 예정 경기 구매 API, 검증, DB 저장, 포인트 차감 및 원장 기록
- 예정 경기 구매 내역 목록·카드·요약·필터·상세
- 예정 경기 마권 플로팅 데이터 조회
- 개발 앱 테이블 초기화, Flyway 도입, 새 정규화 테이블 생성 및 구매 쓰기·조회 전환
- 재접속 시 진행 중 구매 시도 복구 UX와 동일 티켓 사전 안내

### 제외 및 보호 경계

- 과거 경기 실제 구매 및 경기 시작 후 구매, 정산·배당·환급·환수 구현
- 취소·환불 처리 로직과 환불 전용 테이블 구현 (설계 고려만 포함)
- 무관한 인증·가입 기능 변경 및 포인트 정책 변경
- `db/init/01_schema.sql` 관리 테이블 구조 및 데이터의 수정·삭제·초기화
- 운영 DB 데이터 삭제 또는 초기화

### 구현 제약

- 앱 소유 개발 테이블은 초기화 가능하나 기준 테이블과 `02_reference.sql` 데이터는 보존한다.
- 앱 소유 테이블의 생성·변경은 Flyway가 단독 관리한다. JPA는 schema validation을 사용한다.
- 초기화는 명시적으로 목록화한 앱 테이블 및 Flyway 이력만 대상으로 하며 racing schema 전체 drop/cascade를 금지한다.
- 인증 테이블 migration은 현행 JPA·인증 계약을 보존한다.
- 새 구조로 전환하며 구 구매 테이블 rename 또는 데이터 backfill은 하지 않는다.
- 구매 시 경주와 출전마 상태는 서버에서 검증한다. `hr_no`, `jk_no`도 서버가 `race_entry`에서 읽는다.

## 7. 초기화 및 Flyway 전환 전략

1. 개발 DB 접속 대상과 schema를 확인하고 기준 테이블·참조 데이터를 보존 대상으로 고정한다.
2. 기준 init 스크립트에 없는 애플리케이션 소유 테이블과 엔티티 계약을 목록화한다.
3. 명시적으로 승인된 앱 테이블 및 Flyway 이력만 초기화한다. racing schema 전체 drop/cascade는 하지 않는다.
4. Flyway 및 PostgreSQL 지원 의존성을 추가하고 기준 스키마 이후 앱 migration을 적용한다.
5. 인증·사용자 테이블을 migration으로 관리해야 하면 현행 JPA 매핑과 인증 계약을 유지한다.
6. 구매 및 필요한 포인트 테이블을 새 정규화 구조로 생성한다. `payload` 구매 원본과 구 구매 테이블은 만들지 않는다.
7. 구매 DDL의 `spring.sql.init` 반복 실행을 중단하고 Hibernate `ddl-auto: update`를 비활성화한다.
8. 초기화 후 migration·기동·재기동을 확인하고 기준 테이블과 reference 데이터가 그대로인지 확인한다.
9. backfill은 하지 않고 새 구조로 테스트 구매를 생성해 목록·상세·잔액·원장 흐름을 확인한다.

## 8. 순차 작업 목록

### Phase 0 — 현재 구현 및 소유권 조사

- [x] **Task 0.1** 예정 구매 생성부터 내역·요약·상세·플로팅까지 DTO/API/서비스/쿼리 흐름을 기록한다. 기존 API의 서버 발급 구매 ID를 클라이언트 생성 `purchase_id`로 바꿀 영향도 확인한다. (`docs/purchase-phase0-inventory.md`)
- [x] **Task 0.2** `purchase_schema_draft.md`를 기준으로 새 테이블/컬럼/키/FK를 확정하고 기존 JSONB 및 구 테이블과 비교한다. (`docs/purchase-phase0-inventory.md`)
- [x] **Task 0.3** `01_schema.sql` 관리 테이블·데이터와 개발 앱 소유 테이블을 구분하고 초기화 대상을 목록화한다. (`docs/purchase-phase0-inventory.md`)
- [x] **Task 0.4** 구매 요청의 중첩 슬롯 구조와 request hash 정규화 규칙을 구체화한다. 슬롯 요청 순번이 저장 시 `slot_order` 및 서버 ID와 어떻게 연결되는지 정의한다. (`docs/purchase-phase0-inventory.md`)
- [x] **Task 0.5** 선택 행의 `(ticket_id, chul_no)` PK, `(race_id, chul_no)` 출전 FK, 티켓·구매 경주 일치 복합 FK 및 ordered 승식의 position 유일성을 설계 초안에 반영했다.
- [x] **Task 0.6** 기준 타입을 확인했다: `racing.users.id`는 `bigint`/Java `Long`, `racing.race.race_id`는 `bigint`, `race_entry` PK는 `(race_id, chul_no)`, `bet_pool.pool_code`는 `text`다. FK 컬럼은 참조 대상 타입을 그대로 사용한다.
- [x] **Task 0.7** 중복 티켓 정책을 정했다: 동일 사용자의 동일 경주에서 정산 전 구매만 비교하고, 동일 승식·선택 마번·순위 기준으로 금액은 제외한다. 최신 일치 1건과 “외 N건”을 표시하고 사용자 확인 후 신규 구매를 허용한다.
- [x] **Task 0.8** Flyway, `spring.sql.init`, Hibernate 및 앱 소유 테이블을 inventory한다. (`docs/purchase-phase0-inventory.md`)

### Phase 1 — 안전한 개발 DB 초기화와 Flyway 설정

- [x] **Task 1.1** Flyway/PostgreSQL 의존성과 설정을 추가하고 기준 init 이후 migration 순서를 정한다. (`docs/flyway-development-db.md`)
- [x] **Task 1.2** 기존 SQL init DDL을 잘못 migration으로 재사용하지 않고 신규 정규화 V1 기준을 정한다. (`V1__create_normalized_betting_schema.sql`)
- [x] **Task 1.3** `db/init/01_schema.sql` 테이블만 보존하고 나머지 개발 DB 테이블과 Flyway 이력을 먼저 초기화한다. Flyway migration 자체에는 drop을 넣지 않는다. (`db/scripts/reset-dev-app-tables.sql`)
- [x] **Task 1.4** 사용자·인증 테이블 현행 매핑 및 계약을 조사해 필요한 migration DDL을 준비한다. (`User` 매핑 및 V1의 누락 시 생성)
- [x] **Task 1.5** Hibernate `ddl-auto: update`를 중단하고 JPA schema validation을 설정한다. (`application.yaml`: `validate`)
- [x] **Task 1.6** 기준 테이블·reference 데이터 보존 상태에서 초기화, migration, 앱 기동이 되는지 확인한다. (보호 테이블 행 수 유지, Flyway baseline/V1/V2 적용 및 app context 기동; Phase 3 entity 전환 전까지 Hibernate validation은 별도 확인 필요)

### Phase 2 — 신규 정규화 스키마

- [x] **Task 2.1** `race_kind` PostgreSQL enum(`UPCOMING`, `PAST_BLIND`)과 정규화 `bet_purchase`를 생성한다. `purchase_id` UUID PK 및 `request_hash`를 둔다. 별도 `idempotency_key`는 만들지 않는다. (hash 재시도 판정은 Phase 3)
- [x] **Task 2.2** `bet_purchase_slot(slot_id bigint identity)`를 생성하고 구매 FK, `slot_order`, `mode text + CHECK` 및 유일 제약을 정의한다.
- [x] **Task 2.3** `bet_ticket(ticket_id bigint identity)`를 생성하고 슬롯·구매·경주 복합 FK, 티켓 순서, `bet_type`, 금액 및 유일 키를 정의한다.
- [x] **Task 2.4** `bet_ticket_selection`을 생성한다. PK는 `(ticket_id, chul_no)`로 하고 출전 FK 및 티켓 경주 일치 복합 FK를 정의한다. `hr_no`, nullable `jk_no`, nullable 승식 착순 `position`을 저장하며 이름·마체중은 중복 저장하지 않는다. `(ticket_id, position) WHERE position IS NOT NULL` 부분 유일 인덱스를 추가한다.
- [x] **Task 2.5** 승식 FK는 `bet_pool.pool_code`를 사용한다. `race_kind` enum과 `mode text + CHECK`의 DB/Java 표기를 일치시킨다.
- [x] **Task 2.6** 포인트 원장 등 현재 필요한 앱 테이블을 migration으로 생성하고 기준 DB에 적용해 FK/인덱스 유효성을 확인한다. (PostgreSQL 16.16 catalog 확인)
- [x] **Task 2.7** DB 제약과 서비스 검증의 분담을 정리한다. DB는 키/FK, NULL 금지, 양수·순서 CHECK, 허용된 mode, 슬롯/티켓 순서 중복, 티켓 내 말 중복, 경주 일치, non-NULL position 중복을 보장한다. 서비스 검증은 Phase 3의 중첩 요청에 적용한다.

### Phase 3 — 예정 경기 구매 저장 전환

- [x] **Task 3.1** API 요청을 purchase 정보와 중첩 `slots[]`/`tickets[]`로 표현한다. 클라이언트는 `purchase_id`를 보내고 서버는 `slot_id`, DB는 `ticket_id`를 발급한다.
- [x] **Task 3.2** 슬롯 순서/방식, 티켓 순서, 승식 선택 수, position 필수 여부·범위, 금액과 총액을 서버에서 검증한다.
- [x] **Task 3.3** 경주 및 `race_entry` 상태를 확인하고 `hr_no`, `jk_no`를 서버 기준 데이터에서 읽는다. 클라이언트의 ID·이름 값을 신뢰하지 않는다.
- [x] **Task 3.4** 저장 결과를 결정하는 요청 내용을 정규화해 hash로 계산한다. 같은 `purchase_id`·같은 hash는 기존 결과를 반환하고 다른 hash는 충돌 처리한다.
- [x] **Task 3.5** 새 구매의 기존 동일 티켓을 조회한다. 금액은 비교에서 제외하고 기존 티켓 금액을 안내하며 사용자 확인 이후 신규 구매를 허용한다.
- [x] **Task 3.6** 구매·슬롯·티켓·선택·포인트 차감·원장을 한 트랜잭션으로 처리하고 실패 시 전체 롤백한다.
- [x] **Task 3.7** 구매 응답에 `purchase_id`, 서버 발급 슬롯/티켓 ID, 선택 및 순위, 금액과 잔액을 반환하도록 API 계약을 정리한다.

### Phase 4 — 예정 경기 조회 전환

- [ ] **Task 4.1** 구매 상세를 정규화 테이블 조인으로 반환하고 사용자 소유권 검증을 유지한다.
- [ ] **Task 4.2** 슬롯 ID 기준 상세 필터를 적용해 해당 슬롯의 티켓 전체만 반환한다.
- [ ] **Task 4.3** 목록·승식 필터·마권/슬롯/구매 요약을 JSONB 연산 없이 조회한다.
- [ ] **Task 4.4** 조인으로 목록 개수·총액이 중복되지 않는지 확인하고 필요한 인덱스를 점검한다.
- [ ] **Task 4.5** 예정 경기 마권 플로팅 조회를 정규화 구조로 전환한다.
- [ ] **Task 4.6** purchase count, slot count, ticket count와 금액 정의를 API 및 UI 라벨에 반영한다.

### Phase 5 — 프런트 표시 및 재시도 전환

- [ ] **Task 5.1** 구매 요청의 중첩 슬롯 구조와 `mode`를 구현한다. `slot_id`는 클라이언트가 생성·전송하지 않는다.
- [ ] **Task 5.2** 구매 확정 시작 시 `purchase_id`와 전체 요청 스냅샷을 사용자별 저장소에 기록한다. 성공 확인 시 삭제하고 결과 불명확 시 모의 베팅 처리 상세 페이지의 복구 모달에서 같은 요청으로 재시도할 수 있게 한다.
- [ ] **Task 5.3** 초기화 선택 시 서버 구매 취소가 아님을 안내하고, 구매 내역과 잔액을 다시 조회한다.
- [ ] **Task 5.4** 카드 그룹과 번호는 슬롯 경계를 따른다. `mode`나 승식으로 서로 다른 슬롯을 합치지 않는다.
- [ ] **Task 5.5** 상세에서 순서형 승식은 position 오름차순, 비순서형 승식은 `chul_no` 오름차순으로 선택을 표시한다. 이름과 마체중은 `race_entry` 조회값을 표시한다.
- [ ] **Task 5.6** 목록·표·카드·플로팅·상세의 구매/슬롯/티켓 개수와 금액이 일치하는지 확인한다.

### Phase 6 — 검증과 전환 완료

- [ ] **Task 6.1** Flyway 빈 DB 적용, validate, 재기동을 확인한다.
- [ ] **Task 6.2** 초기화/migration 전후 기준 테이블과 reference 데이터가 유지되는지 확인한다.
- [ ] **Task 6.3** 여러 슬롯/방식의 한 구매 저장 시 구매·슬롯·티켓·선택 행 수와 식별 관계가 예상대로 생성되는지 확인한다.
- [ ] **Task 6.4** 상세는 해당 슬롯의 티켓만 반환하고 카드 번호도 슬롯 경계를 따르는지 확인한다.
- [ ] **Task 6.5** 동일 승식/상이 승식 및 `mode` 조합에서도 슬롯 경계가 유지되는지 확인한다.
- [ ] **Task 6.6** 잔액 부족, 경주 마감, 잘못된 선택, DB 오류 시 구매와 잔액/원장이 원자적으로 롤백되는지 확인한다.
- [ ] **Task 6.7** 같은 `purchase_id` 재시도, 다른 내용 재사용, 동시 요청 및 새 구매 중복 티켓 안내를 확인한다.
- [ ] **Task 6.8** backend/frontend/Flyway 검증을 실행하고 결과를 기록한다.
- [ ] **Task 6.9** 예정 구매→내역→상세→플로팅 흐름을 확인한다. 취소·환불 로직은 검증 범위에서 제외한다.

## 9. 완료 시나리오 예시

1. 개별 방식 슬롯 2개와 조합 방식 슬롯 1개를 한 구매 요청에 담아 확정한다.
2. 구매 1건, 슬롯 3건, 마권은 생성된 조합 수만큼, 선택 행은 각 마권의 선택 말 수만큼 저장된다.
3. 상세는 해당 슬롯의 티켓만 반환하고, 조합 슬롯의 모든 티켓을 함께 보여준다.
4. `bet_ticket_selection`은 `(ticket_id, chul_no)`로 식별되고 승식이 순서형일 때만 position을 보유한다.
5. 총액, 마권 금액 합, 포인트 차감 및 원장 delta가 일치한다.
6. 동일 `purchase_id` 재시도는 중복 차감하지 않는다. 새로운 구매에서 동일 티켓이 탐지되면 기존 금액을 안내하고 확인 후 구매할 수 있다.
7. 재초기화 때 `01_schema.sql` 기준 테이블과 reference data만 보존하고, 그 외 개발 앱 테이블/사용자 데이터는 제거한 뒤 Flyway가 새 구조를 생성한다.

## 10. 위험 및 유의사항

- 초기화 시 `01_schema.sql` 기준 테이블만 보호하고 나머지 개발 테이블은 재생성한다. 운영 DB에는 reset 스크립트를 실행하지 않는다.
- 앱 DDL은 Flyway가 단독 관리하며 SQL init 반복 DDL과 Hibernate schema update를 제거한다.
- `purchase_id`는 클라이언트 생성이므로 사용자 소유권을 반드시 확인하고, 사용자별 기존 구매 조회에서 다른 사용자의 결과를 노출하지 않는다.
- 선택 행의 `race_id` 중복은 티켓 경주와 출전마 경주가 같음을 DB FK로 보장하기 위한 목적이다.
- 이름·마체중은 스냅샷으로 저장하지 않으므로 과거 구매 표시가 기준 테이블의 현재 값에 의존한다.
- 개발 환경 초기화만 허용한다. 운영 DB에는 실행하지 않는다.

## 11. 진행 원칙

- 이 문서는 계획과 진행 결과를 기록한다. 체크된 Phase의 DB·애플리케이션 변경은 해당 작업 범위에 따라 수행한다.
- 구현 기준 테이블 구조는 `purchase_schema_draft.md`이며, 둘 사이에 차이가 생기면 해당 설계 차이를 해결한 뒤 작업한다.
- 과거 구매 테이블 rename 또는 데이터 backfill은 하지 않는다.
- 기준 테이블과 참조 데이터는 초기화 중에도 보존한다.
- 각 작업은 변경 파일과 검증 결과를 기록한다.

## Phase 0 조사 결과 (2026-12-05)

상세 조사 기록: [`docs/purchase-phase0-inventory.md`](docs/purchase-phase0-inventory.md)

### 현재 구매 흐름

- 구매 화면은 확인 시 클라이언트에서 UUID `requestId`를 만들고 구매 요청 스냅샷과 함께 `sessionStorage`에 보존한다. 현재 API 요청은 `lines[]`로 평탄화되고, 프런트의 항목 ID가 `ticketId`로 전달되어 그룹을 나타낸다.
- `POST /api/bet-purchases`는 `requestId`, `raceId`, `raceKind`, `lines[]`를 받는다. 서비스는 사용자별 advisory lock 후 같은 `idempotency_key`와 hash를 조회하고, 경주·출전마·승식·금액·잔액을 검증한 뒤 구매와 포인트 원장을 한 트랜잭션으로 기록한다.
- 현재 요청 UUID는 `idempotency_key`이고 DB `purchase_id`는 서버가 별도로 생성한다. 전환 시 클라이언트 UUID를 `purchase_id`로 승격하고, 요청/응답/상세 경로 및 소유권 확인을 함께 정리한다.
- 구매 상세 `GET /api/bet-purchases/{purchaseId}`, 목록 `GET /api/bet-purchases`, 요약 `GET /api/bet-purchases/summary`는 현재 JSONB payload를 직접 해석한다. 플로팅 마권 패널도 요약과 목록 API를 호출하고 payload에서 티켓 그룹을 구성한다. 정규화 후에는 슬롯 ID가 그룹 경계가 된다.

### 스키마 및 요청 정규화 기준

- 새 구매 스키마는 `bet_purchase`(클라이언트 UUID PK), `bet_purchase_slot`(서버 identity ID·순서·mode), `bet_ticket`(서버 identity ID·승식·금액·순서), `bet_ticket_selection`((`ticket_id`, `chul_no`) PK·말/기수 스냅샷·nullable position)으로 구성한다. 구매 원본 JSONB payload, 단일 `bet_kind`, `race_key`는 신규 구조에서 제외한다.
- 기준 FK 타입은 `users.id`/`race.race_id` bigint, `race_entry` PK `(race_id, chul_no)`, `bet_pool.pool_code` text다. `race_kind` DB enum은 `UPCOMING`, `PAST_BLIND`로 제안한다.
- API 요청은 순서를 가진 `slots[]` 안에 `tickets[]`를 둔다. 배열 순번 + 1을 각각 `slot_order`, `ticket_order`에 저장하고 생성된 `slot_id`/`ticket_id`는 서버가 발급한다.
- request hash는 경주, 슬롯 경계와 mode, 티켓 순서·승식·금액, 선택 및 position을 포함해 UTF-8 SHA-256으로 계산한다. 슬롯·티켓 배열 순서는 유지하고, unordered 승식 선택은 `chul_no` 오름차순, ordered 승식 선택은 position 오름차순으로 정규화한다. 서버 발급 ID와 서버 조회 말/기수 값은 hash에서 제외한다.
- 같은 `purchase_id`와 hash 재요청은 기존 결과를 반환하고, hash가 다르면 충돌(409) 처리한다. 신규 요청 hash는 현재 flat line/`lineId` 기반 hash와 호환되지 않으므로 기존 데이터 backfill 없이 개발 초기화 경계에서 전환한다.

### DB 소유권과 현재 초기화 설정

- `db/init/01_schema.sql`의 경주·출전·말·기수·승식 및 관련 수집 테이블과 `02_reference.sql`/seed 기준 데이터는 보존 대상이다. 앱 구매/포인트 테이블은 `racing.bet_purchase`, `racing.point_ledger`다. 사용자 및 인증 데이터도 초기화 대상으로 간주하지 않는다.
- 현재 Flyway dependency/configuration은 없다. `V1__purchase_and_points.sql`은 이름만 migration 형식이며 `spring.sql.init.mode: always`의 `schema-locations`로 실행된다. Hibernate `ddl-auto: update`도 활성화돼 있다.
- 향후 초기화는 앱 소유 테이블과 migration 이력으로 범위를 한정하고 기준 스키마 전체 drop/cascade를 금지한다. 개발 환경에서만 수행하고 운영 DB에는 적용하지 않는다.

### 남은 구현 확인

- 포인트 원장과 구매 ID의 FK, 상태 허용값, 기본 삭제 정책은 Phase 2 migration에 반영했다. 개발 DB reset은 `db/scripts/reset-dev-app-tables.sql`이 담당한다.
- 로컬 `localhost:5433/trackon`에서 사용자의 지시에 따라 `db/scripts/reset-dev-app-tables.sql`로 기준 20개 외 테이블을 정리했다. 기준 테이블은 reset 전후 행 수가 같았고 Flyway baseline/V1/V2 적용 및 FK·인덱스 catalog 확인을 완료했다.

## Phase 1–2 적용 결과 (2026-12-05)

- 요청대로 reset 전에 `01_schema.sql`의 보호 대상 20개 테이블 전체 행 수를 확인했고, reset 후에도 각 테이블 행 수가 동일했다. 다른 racing/public 테이블과 Flyway history는 제거했다. 당시 확인된 `bet_purchase` 21건과 `point_ledger` 23건도 함께 삭제됐다.
- Flyway baseline version 0, V1 정규화 스키마, V2 선택 경주 인덱스가 적용됐고 후속 기동에서 3개 migration validation이 통과했다. catalog에서 race_kind enum, composite FK, PK/unique/check 제약 및 부분 인덱스를 확인했다.
- backend `compileJava`가 성공했다. Phase 2 스키마는 정규화됐지만 Java 구매 엔티티/서비스는 Phase 3에서 새 스키마에 맞춰 전환해야 하므로, 이번 migration 기동 확인은 Hibernate validation을 일시적으로 끈 app context로 수행했다.

## Phase 3 구현 결과 (2026-12-05)

- `POST /api/bet-purchases`를 `purchaseId`와 중첩 `slots[]/tickets[]` 요청으로 전환했다. 프런트는 슬롯/티켓 순서와 mode를 전송하며, 서버는 `slot_id`와 `ticket_id`를 생성한다.
- 서버 검증은 연속된 1 기반 슬롯·티켓 순서, 승식별 선택 수/중복 말, ordered 승식 position의 필수·범위·중복, 단위 베팅금 100P, 구매 총액 100,000P 한도를 확인한다.
- 경주 진행 상태와 출전 상태를 검증하고 `race_entry`의 `hr_no`/`jk_no`만 저장한다. 클라이언트는 말/기수 식별자를 지정할 수 없다.
- 슬롯/티켓 경계와 mode, 순서, 승식, 금액, 선택·position을 정규화한 SHA-256을 저장한다. 같은 소유자의 동일 `purchaseId`·hash 재요청은 기존 구매와 잔액을 반환하고 hash 불일치는 409다. 재구매 확인 플래그는 hash에서 제외한다.
- 새 구매 전 같은 사용자·경주의 기존 티켓과 승식/선택/position을 비교하고 stake는 비교에서 제외한다. 일치 시 기존 티켓 ID와 베팅 금액을 포함한 409를 반환하며, 화면에서 사용자 확인 후 같은 `purchaseId`로 재요청하면 구매한다.
- 구매/슬롯/티켓/선택, 잔액 차감, 원장 기록은 단일 Spring 트랜잭션으로 처리한다. 실패 시 전부 rollback 된다. 응답은 purchase/slot/ticket ID, 선택/순위, 총액, 생성 시각, 잔액을 제공한다.
- 기존 JSONB `BetPurchase` entity/repository write 경로를 제거하고 구매 저장을 정규화 SQL로 옮겼다. 조회 API의 JSONB 전환은 Phase 4 범위로 남아 있다.
- 검증: `backend/gradlew compileJava --no-daemon --offline` 성공, `frontend/node_modules/.bin/tsc.cmd --noEmit` 성공. 테스트는 실행하지 않았다.
