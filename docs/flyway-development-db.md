# 개발 DB 초기화와 Flyway

## 적용 순서

1. 개발 DB 접속 대상(`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`)을 확인한다.
2. `db/scripts/reset-dev-app-tables.sql`을 실행한다. `db/init/01_schema.sql`이 관리하는 racing 기준 테이블 20개만 남기고 나머지 사용자 테이블과 기존 Flyway history를 제거한다.
3. `FLYWAY_BASELINE_ON_MIGRATE=true`로 애플리케이션을 한 번 기동한다. racing 기준 테이블이 이미 존재하는 DB를 version 0으로 baseline하고 V1 정규화 스키마와 V2 조회 인덱스를 적용한다.
4. baseline 설정을 끄고 Flyway validation으로 후속 재기동을 확인한다.

Reset은 개발 DB 전용이며 app 테이블·사용자 데이터·기존 migration history를 삭제한다. 스크립트는 `trackon` DB와 `trackon` 사용자만 허용하고, 보호할 init 테이블 20개가 모두 있는지 확인한다. 비보호 테이블이 보호 테이블을 참조하면 `DROP TABLE`이 실패해 트랜잭션이 롤백된다. `CASCADE`나 schema-wide drop은 사용하지 않는다.

## 소유권과 DDL

- 보호되는 기준 테이블 목록은 `db/init/01_schema.sql`의 20개 테이블과 일치해야 한다. 목록이 달라지면 reset 스크립트의 allowlist를 함께 갱신한다.
- `db/init/02_reference.sql` 및 seed 데이터는 reset 대상이 아니다.
- Reset 후 Flyway `V1__create_normalized_betting_schema.sql`이 `users`, `bet_purchase`, 슬롯/티켓/선택, `point_ledger`를 생성하고 V2가 선택 경주 조회 인덱스를 추가한다. migration 파일 자체에는 `DROP`, rename, backfill이 없다.
- `spring.sql.init`은 `never`, Hibernate `ddl-auto`는 `validate`다. Flyway는 `racing` schema의 DDL과 `flyway_schema_history`만 관리한다.
- 기본 설정에서 baseline 자동화는 꺼져 있다. 비어 있지 않은 기준 DB를 최초 적용할 때만 개발 환경에서 `FLYWAY_BASELINE_ON_MIGRATE=true`로 실행한다. Flyway 문서는 이 설정이 잘못된 DB에 migration하는 안전장치를 낮출 수 있다고 설명하므로 배포 환경에서 상시 켜지 않는다. [Flyway baseline 설정](https://documentation.red-gate.com/flyway/reference/configuration/flyway-namespace/flyway-baseline-on-migrate-setting)

## 로컬 적용 기록 (2026-12-05)

대상은 `localhost:5433/trackon`, PostgreSQL 16.16이었다. reset 전 20개 보호 테이블의 행 수를 기록했고 reset 후 같은 개수임을 확인했다. 대표 값은 `race=9,733`, `race_entry=101,909`, `bet_pool=7`이다. 비보호 테이블을 제거한 뒤 Flyway baseline 0 및 V1이 성공했다. DB catalog에서 enum label, 테이블, FK, CHECK, 유일/부분 인덱스를 확인했다.

Phase 2 스키마 적용 뒤 기존 Java 구매 엔티티는 아직 legacy 컬럼을 매핑한다. 앱 시작 시 `ddl-auto=validate`를 통과시키는 전체 통합은 Phase 3 저장 전환에서 마무리한다. migration 적용 확인 때는 해당 검증을 일시적으로 끄고 Flyway 실행 후 DB catalog를 확인했다.
