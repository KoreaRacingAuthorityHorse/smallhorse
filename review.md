## 최종 판정 · 머지 보류

예정 경기 모의베팅 구매 요청이 잔액 차감 전에 실패하는 결함을 확인했습니다. 구매 응답이 유실된 뒤 세션이 만료되면 같은 구매가 다시 차감될 수 있는 경로도 있습니다. 두 항목을 수정하고 PostgreSQL에서 구매·재시도 흐름을 검증한 뒤 머지하는 것을 권장합니다.

원격 PR의 대상 브랜치를 확인할 수 없어 로컬 origin/dev(47c2b5f)를 기준으로 현재 브랜치 2796b2a의 변경 파일 60개를 확인하고, 예정 경기 구매와 구매내역 목록·상세에 연결된 코드를 검토했습니다. 로컬 브랜치는 원격 작업 브랜치보다 2커밋 앞서 있으며, 미커밋 변경도 별도로 확인했습니다. 지난 경기, 경기 시작·종료 이후 처리, 정산은 리뷰 범위에서 제외했습니다. 소스 코드는 수정하지 않았습니다.

## 발견 사항

### Critical · 구매 잠금 SQL에서 정상 요청도 실패

PurchaseController.java:68 (backend/src/main/java/com/trackon/smallhorse/betting/PurchaseController.java:68)

- 문제 및 영향 — 로컬 커밋 2796b2a는 반환형이 void인 pg_advisory_xact_lock을 Long으로 읽습니다. 미커밋 변경은 같은 SELECT를 update()로 실행하는데, pgjdbc 42.7.14의 executeUpdate()는 결과 집합이 반환되면 예외를 발생시킵니다. 두 경로 모두 인증과 입력 검증을 통과한 구매가 기존 구매 조회나 잔액 차감에 도달하기 전에 실패합니다. PR 변경에서 생긴 결함이며, PostgreSQL과 드라이버 소스로 확인했습니다. 실제 HTTP 요청은 실행하지 못했습니다. PostgreSQL 잠금 함수 명세 · pgjdbc 42.7.14 구현 · 결과 집합 처리
- 권장 수정 — 쿼리로 잠금을 실행하고 void 결과는 숫자로 변환하지 않고 소비하세요. PostgreSQL에서 정상 구매 1건과 동일 요청 ID의 동시 제출을 검증하고, 구매·원장·잔액에 각각 한 번만 반영되는지 확인하세요.

### High · 응답 유실 뒤 인증이 만료되면 중복 구매 가능

프런트엔드 구매 재시도 처리:72 (frontend/src/components/betting/PurchaseController.tsx:72) · 오류 분기:82 (frontend/src/components/betting/PurchaseController.tsx:82)

- 문제 및 영향 — 최초 구매가 DB에 커밋됐지만 응답을 잃은 뒤, 같은 요청을 재시도하다 401을 받으면 프런트엔드가 저장된 구매 요청을 지웁니다. 재로그인 후 남아 있는 슬립을 다시 제출하면 새 요청 ID가 발급되어 같은 조합이 다시 구매되고 포인트가 한 번 더 차감될 수 있습니다. PR에서 추가된 경로이며 브라우저에서 재현하지는 않았습니다.
- 권장 수정 — 결과가 불확실한 요청은 재인증 후에도 같은 계정의 동일 요청 ID와 구매 내용을 복구하도록 유지하세요. 해당 구매 결과가 확인된 뒤 대기 요청을 정리하세요.

### Medium · 동시 재시도가 차감 전 잔액을 화면에 반영

잔액 조회와 기존 구매 응답:64 (backend/src/main/java/com/trackon/smallhorse/betting/PurchaseController.java:64) · 프런트엔드 잔액 반영:75 (frontend/src/components/betting/PurchaseController.tsx:75)

- 문제 및 영향 — 재시도 요청이 잠금 대기 전에 사용자 잔액을 읽습니다. 대기 중 첫 요청이 차감을 커밋하면, 재시도는 저장된 구매와 차감 전 잔액을 함께 반환할 수 있습니다. 화면 잔액과 다음 구매의 프런트엔드 검증에 영향을 줍니다. DB 차감은 조건부 UPDATE로 보호됩니다. PR 변경에서 확인한 동시성 위험이며 통합 재현은 하지 못했습니다.
- 권장 수정 — 기존 구매를 확인한 뒤 잔액을 DB에서 새로 읽어 응답하세요.

### Medium · 잘못된 구매 금액과 상세 ID가 서버 오류로 처리됨

금액 합산:83 (backend/src/main/java/com/trackon/smallhorse/betting/PurchaseController.java:83) · 상세 조회의 UUID 캐스팅:145 (backend/src/main/java/com/trackon/smallhorse/betting/PurchaseController.java:145)

- 문제 및 영향 — 구매 금액은 합산 후에 한도를 확인하므로, 매우 큰 금액 여러 개가 들어오면 Math.addExact에서 예외가 발생합니다. 상세 조회는 형식이 잘못된 ID를 DB에 넘겨 UUID 캐스팅 오류를 일으킵니다. 두 경로 모두 PR에서 추가됐으며 일반 UI가 생성하는 입력에는 영향이 없습니다.
- 권장 수정 — 합산 전에 남은 구매 한도를 검증하고, 상세 ID는 SQL 실행 전에 UUID로 검증해 잘못된 입력을 400으로 반환하세요.

### Medium · 경기별 구매내역에서 더 보기 중 마권이 중복 표시될 수 있음

RaceTicketsFloating.tsx:122 (frontend/src/components/betting/RaceTicketsFloating.tsx:122)

- 문제 및 영향 — 최신순 목록에 오프셋 페이지를 이어 붙입니다. 첫 페이지를 연 뒤 같은 계정의 다른 탭에서 구매하면 다음 페이지의 시작점이 밀려 이전 페이지의 마권이 다시 표시될 수 있습니다. PR에서 추가된 목록 동작이며 DB 기록과 차감에는 영향이 없습니다.
- 권장 수정 — (created_at, purchase_id) 커서를 사용해 페이지 경계를 고정하세요.

## 종합 및 검증

- 머지 전 필수 — 잠금 SQL 실행 방식과 인증 만료 후 구매 복구를 수정하세요. PostgreSQL에서 정상 구매, 동일 ID 동시 요청, 응답 유실 후 재로그인, 구매 목록·상세 조회를 검증해야 합니다.
- 머지 이후 개선 가능 — 재시도 응답의 잔액, 잘못된 입력의 400 처리, 더 보기 페이지 경계입니다. 커밋본의 구매 상세에는 경주 API 실패 시 영수증까지 숨기는 문제가 있으며, 미커밋 변경은 이 실패를 처리합니다. 해당 변경을 포함할 경우 장애 응답에서도 영수증이 표시되는지 확인할 가치가 있습니다. 구매 상세 페이지:62 (frontend/src/app/betting/[kind]/[raceId]/result/[purchaseId]/page.tsx:62)
- 머지 및 배포 — 로컬 origin/dev는 HEAD의 조상이며 git diff --check를 통과했습니다. 실제 원격 PR의 충돌·CI 상태는 미확인입니다. 구매를 활성화하려면 기본값이 false인 BETTING_ENABLED를 켜고, 구매 검증에 사용할 잔액이 있는 계정이 필요합니다.
- 빌드 및 테스트 — 잠금 파일 기준 Next.js 16.4.3 프로덕션 빌드와 타입 검사가 통과했습니다. ESLint는 오류 0건, 경고 4건입니다. 베팅 계산·데모 저장소 단위 테스트는 18건 통과했습니다. 백엔드 Java 컴파일은 통과했으나 Maven 의존성 접근 오류로 JAR 빌드와 테스트 실행은 완료하지 못했습니다. 실제 DB 마이그레이션, 구매 API 통합 테스트, 브라우저의 반응형·접근성 동작은 검증하지 못했습니다.