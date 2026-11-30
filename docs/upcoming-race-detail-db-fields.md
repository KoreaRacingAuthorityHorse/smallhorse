# 예정 경주 예측 상세 화면: DB 조회 항목

대상 화면: `모의배팅 > 예정 경주 예측 > UPCOMING RACE / RACE DETAIL`

화면 진입 경로는 `/betting/upcoming/{raceId}`이다. 현재 경주와 출전마 정보는 `frontend/src/data/races.ts`의 샘플 데이터로 표시하고 있다. 아래 목록은 화면 코드, DB 스키마(`db/init/01_schema.sql`), ERD와 KRA API 적재 계획을 대조해 정리했다.

## 1. 화면 연동에 필요한 항목

### 경주 기본 정보

| 화면 항목 | DB 테이블.컬럼 | 용도 / 처리 |
|---|---|---|
| 경주 식별자 | `race.race_key` (내부 조인: `race.race_id`) | URL의 `{raceId}`를 실제 DB 식별자로 전환해야 한다. 기존 샘플 `u1` 같은 ID는 DB 키가 아니다. 외부 노출 키는 `race_key`를 사용한다. |
| 경마장 | `race.meet_code` → `racecourse.name` | 서울·부산경남·제주 표시 및 프런트 `trackCode` 매핑. 현재 프런트 타입에는 영천이 없으므로 화면 지원 범위를 정해야 한다. |
| 경주일 | `race.race_date` | 상세 헤더 날짜 표시. |
| 경주 번호 | `race.race_no` | 제목의 `NNR` 표시. |
| 출발 예정 시각 | `race.scheduled_start` | 상세 헤더의 시각. 시간대 변환과 날짜 표시 기준을 API에서 통일한다. |
| 거리 | `race.distance_m` | 상세 헤더의 거리(m). |
| 등급 / 경주 조건 | `race.grade_raw` (필요하면 `grade`, `origin_cond`, `age_cond`, `sex_cond`, `weight_rule`) | 현재 `className` 자리에 우선 `grade_raw`를 표시한다. 나머지는 조건을 더 자세히 보여줄 때 사용한다. |
| 경주 상태 | `race.status` | DB 값은 `SCHEDULED`, `FINISHED`, `CANCELLED`. 화면의 베팅 가능 여부(`OPEN`, `CLOSED`)는 이 상태만으로 알 수 없으므로 접수 기간/운영 정책의 별도 규칙이 필요하다. |
| 출전 예정 수 | `race.n_entries` 또는 출전마 조회 결과 수 | 출전표에 등록된 말 수. |
| 실제 출전 수 | `race.n_starters` 또는 취소·제외 상태를 반영한 수 | 출전취소가 발생하면 예정 수와 달라질 수 있다. 화면의 `출전 n두`가 어느 수를 뜻하는지 API 계약에서 고정한다. |

### 출전마 목록

화면의 출전마 표와 선택/베팅 가능 여부에 사용한다. 목록은 `race_entry.race_id`로 조회하며, 출주 번호 순으로 정렬한다.

| 화면 항목 | DB 테이블.컬럼 | 용도 / 처리 |
|---|---|---|
| 출주 번호 | `race_entry.chul_no` | 번호와 안장색 표시, 베팅 조합 선택 값. 말의 영구 ID가 아니며 해당 경주 안에서만 유효하다. |
| 마명 | `race_entry.horse_name` | 경주 당시 출전표의 이름을 사용한다. `horse.name`은 최신 이름이라 과거/시점 일관성이 필요한 경우 대체하지 않는다. |
| 기수 | `race_entry.jockey_name` | 출전표의 기수 이름. 기수 변경 정보를 반영한 최종 이름이어야 한다. 필요할 때 `jk_no`로 `jockey`와 연결한다. |
| 출전 상태 | `race_entry.status_code` → `entry_status.name_ko`, `entry_status.refundable` | 출전예정/취소/제외 표시와 선택 비활성화 및 환불 판단. 예정 경주는 정상 출전 상태인 말만 선택 가능하게 한다. |
| 단승 배당 | `race_entry.win_odds` | 현재 표에 표시되는 값. 이 컬럼은 확정 결과 배당이므로 예정 경주의 예측 배당으로 사용하면 안 된다. 별도 제공 값이 없으면 미제공 표시 또는 컬럼 숨김이 필요하다. |

## 2. 상세 보기 확장 항목

현재 `EntryTable`의 상세 표에는 최근 5전, 스타일, 전적, 부담중량 열이 있지만 값은 모두 “미제공”으로 고정되어 있다. 연동 범위에 포함할 경우 아래 데이터가 필요하다.

| 상세 항목 | 현재 스키마에서 참고할 데이터 | 주의점 |
|---|---|---|
| 부담중량 | `race_entry.carried_kg`, `race_entry.carried_note`, `race_entry.jockey_allowance_kg` | 출전표의 해당 경주 시점 값을 사용한다. |
| 마체중 / 증감 | `race_entry.body_weight_kg`, `race_entry.body_weight_delta` | 계측 전에는 NULL일 수 있다. |
| 성별 / 나이 / 산지 | `race_entry.sex`, `race_entry.age`, `race_entry.birth_country` | 해당 경주 출전 당시 스냅샷 값. |
| 레이팅 | `race_entry.rating` | 해당 출전표에 기록된 값. |
| 말·기수·조교사 경주 시점 전적 | `entry_career_snapshot`의 `hr_*`, `jk_*`, `tr_*` 컬럼 | 현재 예정 경주 출전표의 스냅샷 적재 여부를 확인하고, 값이 없는 경우 미제공 처리한다. 최신 마스터 통산 성적으로 임의 대체하지 않는다. |
| 최근 5전 | 직접 제공되는 전용 컬럼 없음. `race_entry`에서 해당 말의 과거 경주를 시간 역순 조회 | 취소·미완주 포함 여부, 경주 결과 노출 정책, 응답 개수/표기 규칙을 정해야 한다. |
| 각질/주행 스타일 | 직접 저장된 컬럼 없음 | 과거 구간/코너 기록으로 추정할지, 외부 원천을 추가할지 결정이 필요하다. 단순히 DB 기존 값으로 가져올 수 없다. |
| 장구 / 폐출혈 | `race_entry.equipment`, `bleeding_count`, `last_bleeding_date`, `medical_note` | 제공 범위와 화면 공개 여부를 먼저 확인한다. |

## 3. DB에 현재 없는 예정 경주 배당

현재 화면은 `RaceEntry.odds`를 `단승 배당`으로 출력하지만, 스키마상 `race_entry.win_odds`는 확정 배당이고 `race_odds`도 확정된 전체 조합 배당을 저장한다. 예정 경주의 실시간/예상 배당 컬럼이나 테이블은 없다. 따라서 과거 확정 배당을 예정 경주 배당처럼 반환하지 않아야 한다.

연동 시 가능한 선택지는 다음과 같다.

1. 예정 경주에서는 배당을 “미제공”으로 보여주거나 표의 배당 열을 숨긴다.
2. 별도의 모의 예측 배당을 제공하기로 결정하면 산출 기준과 갱신 시점을 정한 뒤 API 필드/데이터 출처를 추가한다.

## 4. 조회 응답 권장 구조

상세 페이지가 한 번의 API 호출로 렌더링되도록 경주 1건과 출전마 목록을 묶는다.

```json
{
  "race": {
    "raceKey": "1-20261128-3",
    "venue": "서울",
    "raceDate": "2026-11-28",
    "raceNo": 3,
    "scheduledStart": "2026-11-28T06:30:00Z",
    "distanceM": 1400,
    "grade": "국6등급",
    "status": "SCHEDULED",
    "entryCount": 12,
    "starterCount": 11
  },
  "entries": [
    {
      "horseNo": 1,
      "horseName": "예시마",
      "jockeyName": "예시기수",
      "entryStatus": "ENTERED",
      "winOdds": null,
      "carriedKg": null
    }
  ]
}
```

`carriedKg`는 숫자 또는 `null`이다. `race_key`를 URL에 쓸지 내부 `race_id`를 쓸지는 백엔드 엔드포인트 설계 때 일관되게 확정한다.

## 5. 원천 데이터와 연동 전 확인

- 예정 경주 기본 일정/조건: 경주계획표 `API72_2` → `race`.
- 예정 경주 출전표/기수: 출전표 상세 `API26_2` → `race_entry`, `entry_career_snapshot`.
- 출전마 체중: `API25_1` → `race_entry.body_weight_kg`, `body_weight_delta`.
- 출전취소 및 기수 변경: `API9_1`, `API10_1` → `entry_change` 및 최종 `race_entry` 상태/기수.
- DB 문서상 2026-11-22 수집 기준으로 예정 경주 22건과 출전마 1,730두가 시드에 있다. 향후 일정은 자동 갱신이 필요하며 프런트에서 `SCHEDULED` 데이터만 조회한다고 최신 경주가 생기지는 않는다.
- 현재 웹 앱은 상세 경주 데이터를 로컬 mock에서 읽는다. 백엔드 API 주소, 인증/접속 설정, 최신 데이터 적재 상태를 확인한 뒤 실제 엔드포인트를 연결해야 한다.

## 6. 첫 연동 범위 제안

최초 연동은 **경주 기본 정보 + 출주 번호/마명/기수/출전 상태**로 제한한다. 배당은 DB 값의 의미가 예정 경주와 맞지 않아 분리하고, 상세 전적 항목은 값의 출처와 노출 정책을 정한 다음 단계로 둔다. API 응답에는 취소 말도 포함하되 선택 가능 여부를 함께 표현하면 화면의 출전 표시와 베팅 검증이 같은 상태를 사용할 수 있다.
