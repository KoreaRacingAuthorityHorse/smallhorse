최종 판단은 머지 보류입니다. 예정 경기 구매 처리와 구매내역 목록·상세 조회만 검토했으며, High 2건과 Medium 3건을 발견했습니다. 코드는 수정하지 않았습니다.

PR #9의 대상 브랜치인 dev와 현재 HEAD(fccfa14)의 diff를 기준으로 관련 기존 호출 관계까지 확인했습니다. 아래 문제는 모두 이번 변경으로 새로 발생하는 문제 또는 위험입니다.

### 1. High — 동시 로그인으로 구매 후 잔액이 복원될 위험

- 위치: PurchaseController.java:89 (/Z:/myproject/HorseRacing/horse-racing-platform/backend/src/main/java/com/trackon/smallhorse/betting/PurchaseController.java:89), UserService.java:33 (/Z:/myproject/HorseRacing/horse-racing-platform/backend/src/main/java/com/trackon/smallhorse/user/UserService.java:33)
- 문제: 구매는 JDBC로 잔액을 직접 차감하지만, 기존 로그인 처리는 JPA로 사용자 프로필을 갱신합니다. PR에 커밋된 User에는 @DynamicUpdate나 버전 검증이 없어, 프로필 UPDATE에 이전 point_balance도 포함될 수 있습니다.
- 발생 조건·영향: 로그인 트랜잭션이 잔액을 읽은 뒤 구매가 차감되고, 이후 로그인 변경이 flush되면 차감 전 잔액으로 덮어쓸 수 있습니다. 구매·원장 기록과 실제 잔액이 불일치합니다.
- 권장 수정: 프로필 갱신이 잔액 컬럼을 쓰지 않도록 보장하고, 두 트랜잭션의 교차 실행을 검증해야 합니다.
- 구분: 코드상 확인한 동시성 위험이며 실제 경합 재현은 하지 않았습니다. 작업 폴더의 미커밋 @DynamicUpdate는 PR에는 포함되지 않았습니다.

### 2. High — 경주가 시작되거나 종료되면 구매 상세 조회 실패

- 위치: 구매 상세 page.tsx:63 (/Z:/myproject/HorseRacing/horse-racing-platform/frontend/src/app/betting/[kind]/[raceId]/result/[purchaseId]/page.tsx:63), UpcomingRaceDetailController.java:31 (/Z:/myproject/HorseRacing/horse-racing-platform/backend/src/main/java/com/trackon/smallhorse/race/UpcomingRaceDetailController.java:31)
- 문제: 구매 기록을 정상 조회한 뒤에도 getUpcomingRaceDetail()이 성공해야 상세를 표시합니다. 이 API는 경주 상태가 SCHEDULED가 아니면 404를 반환합니다.
- 발생 조건·영향: 구매했던 경주가 진행·종료 상태로 변경되면, 저장된 구매 기록이 있어도 상세 화면 전체가 오류로 전환됩니다.
- 권장 수정: 구매 상세는 경주 상태와 관계없이 조회하도록 구성하고, 말·기수 보조정보 조회 실패가 영수증 표시를 막지 않도록 처리해야 합니다.
- 구분: 확인된 로직 결함입니다.

### 3. Medium — 동일 구매 요청의 동시 재전송이 정상 재응답되지 않음

- 위치: PurchaseController.java:59 (/Z:/myproject/HorseRacing/horse-racing-platform/backend/src/main/java/com/trackon/smallhorse/betting/PurchaseController.java:59), PurchaseController.java:96 (/Z:/myproject/HorseRacing/horse-racing-platform/backend/src/main/java/com/trackon/smallhorse/betting/PurchaseController.java:96)
- 문제: 멱등키를 먼저 조회한 뒤 구매를 INSERT하는 사이에 동시 요청이 진입할 수 있습니다. 충돌 후 기존 구매를 반환하는 처리가 없습니다.
- 발생 조건·영향: 동일 요청 두 개가 최초 조회를 함께 통과하면, 후속 요청은 잔액 부족으로 409를 받거나 유니크 제약 위반으로 실패할 수 있습니다. 최초 구매가 성공했는데도 재요청에는 실패가 표시됩니다.
- 권장 수정: 동일 멱등키 요청을 직렬화하거나, 충돌 시 별도 트랜잭션에서 기존 구매와 요청 해시를 확인해 반환해야 합니다.
- 구분: 동시성 위험입니다. 트랜잭션과 유니크 제약이 있어 이 경로가 곧 이중 차감을 의미하지는 않습니다.

### 4. Medium — URL의 경주와 구매 기록의 경주 일치 검증이 무효

- 위치: 구매 상세 page.tsx:48 (/Z:/myproject/HorseRacing/horse-racing-platform/frontend/src/app/betting/[kind]/[raceId]/result/[purchaseId]/page.tsx:48)
- 문제: 응답의 saved.raceId 대신 URL의 raceId로 구매 객체를 생성합니다. 이후 purchase.raceId !== raceId 검증은 항상 통과합니다.
- 발생 조건·영향: 본인의 구매 ID와 다른 예정 경주 ID를 URL에 조합하면, 구매 조합에 다른 경주의 말·기수 정보와 상세 링크가 붙습니다.
- 권장 수정: 서버가 반환한 raceId를 사용하고 URL 값과 비교한 뒤 경주 정보를 조회해야 합니다.
- 구분: 확인된 데이터 표시 결함입니다. 타인 구매 조회 권한 우회는 확인되지 않았습니다.

### 5. Medium — 배열 내부 null 입력 검증 누락

- 위치: PurchaseController.java:307 (/Z:/myproject/HorseRacing/horse-racing-platform/backend/src/main/java/com/trackon/smallhorse/betting/PurchaseController.java:307)
- 문제: List<@Valid Line>과 List<@Valid Selection>은 배열 원소의 null을 금지하지 않습니다. 이후 루프와 스트림에서 원소를 바로 참조합니다.
- 발생 조건·영향: lines: [null] 또는 selections: [null] 요청이 검증을 통과해 처리 중 예외가 발생합니다. 잘못된 입력이 400 대신 서버 오류가 됩니다.
- 권장 수정: 원소에도 @NotNull을 적용해야 합니다.
- 구분: 확인된 입력 검증 결함입니다. HTTP 요청으로 직접 재현하지는 않았습니다.

### 종합 결과

- 머지 전 반드시 수정: 잔액 덮어쓰기 위험, 경주 상태 변경 후 구매 상세 조회 실패.
- 머지 이후 개선 가능: 동시 재요청 응답 처리, 경주 ID 일치 검증, 배열 원소 검증. 다만 구매 API 안정성을 위해 함께 수정하는 편을 권장합니다.
- 사용자별 구매 조회 조건과 파라미터 바인딩은 확인했습니다. 검토 범위에서 별도의 인증 우회나 SQL 인젝션 문제는 발견하지 못했습니다.

| 검증 항목 | 결과 |
|---|---|
| 프론트엔드 타입 검사 | 통과 |
| 프론트엔드 프로덕션 빌드 | 통과 |
| ESLint | 오류 0개, 경고 4개 |
| 백엔드 빌드·테스트 | 통과 |
| 구매 기능 자동 테스트 | 없음 — 기존 테스트는 컨텍스트 로딩 테스트 |
| diff 공백 검사 | 통과 |
| 브랜치 관계 | 로컬 dev가 현재 HEAD의 조상 |
| 브라우저 E2E·동시 요청 재현 | 미실행 |

검증 한계: 실행 결과는 미커밋 변경 4개가 포함된 작업 폴더 기준입니다. 따라서 PR 커밋만의 통과를 보장하지 않습니다. 또한 설치된 Next.js는 빌드 출력상 16.4.6으로, package.json의 16.4.3과 달라 깨끗한 의존성 설치 환경의 재검증이 필요합니다.

High 2건을 수정하고 커밋된 상태에서 다시 검증하기 전까지는 머지 보류를 권고합니다.