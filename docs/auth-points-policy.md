# 인증 및 초기 포인트 정책

## 계정 인증

- 로그인 제공자는 Google OAuth 2.0 / OpenID Connect다. 계정 연결 키는 이메일이 아니라 Google의 안정적인 `sub` 값이다.
- 첫 로그인 때 `GOOGLE` 제공자와 `sub` 조합으로 계정을 생성한다. 이후 로그인은 같은 계정을 갱신하며 내부 `users.id`를 JWT subject로 사용한다.
- 액세스 JWT는 기본 60분 유효하며 `access_token` HttpOnly 쿠키에 저장한다. 브라우저 JavaScript에서 토큰을 읽을 수 없다.
- 상태가 `ACTIVE`가 아닌 계정은 API 접근을 거부한다. 로그아웃은 인증 쿠키를 즉시 만료한다. 로그아웃 전 발급된 JWT는 만료 또는 계정 상태 검증까지 유효할 수 있으므로 민감 작업은 사용자 상태를 DB에서 확인한다.
- 닉네임은 2~20자 한글/영문/숫자/밑줄/하이픈으로 제한하며 중복을 대소문자 무시 기준으로 검사한다.

## 쿠키와 배포 설정

- 쿠키 기반 상태 변경은 Spring Security CSRF 보호를 사용한다. 서버가 `XSRF-TOKEN` 쿠키를 발급하고 프런트가 변경 요청에 `X-XSRF-TOKEN` 헤더를 보낸다.
- 같은 사이트 배포(권장): HTTPS, `JWT_COOKIE_SECURE=true`, `JWT_COOKIE_SAME_SITE=Lax`, `CORS_ALLOWED_ORIGINS`에 정확한 프런트 origin 지정.
- 프런트와 API가 서로 다른 사이트인 배포: 양쪽 HTTPS, `JWT_COOKIE_SECURE=true`, `JWT_COOKIE_SAME_SITE=None`, 정확한 origin allowlist와 credential CORS 사용. `*` origin은 credentials와 함께 사용할 수 없다.
- 로컬 HTTP 개발 기본값은 Secure=false, SameSite=Lax이며 운영 값은 배포 환경 설정으로 반드시 덮어쓴다.
- OAuth 등록 redirect URI는 `${API_ORIGIN}/login/oauth2/code/google`이어야 하며 프런트 반환 주소는 `FRONTEND_URL`이다.

## 포인트 초기 지급

- 신규 계정 초기 잔액은 **0P**다. 사용자가 가입했다는 이유만으로 포인트를 발행하지 않는다.
- 재로그인, 닉네임 변경, 계정 복구를 이유로 초기 포인트를 다시 지급하지 않는다.
- 기존 `12480P` 브라우저 데모 잔액은 샘플 UI 데이터일 뿐 서버 계정으로 이전되지 않는다.
- 3단계 포인트 원장과 지급 기능이 적용되기 전까지 서버 잔액은 0P로 유지한다. 추후 가입 보너스나 정기 지급을 도입할 경우 정책 버전, 지급 사유, 멱등성 규칙을 먼저 확정하고 원장 기록과 함께 처리한다.
- 포인트는 가상 체험 단위이며 현금 또는 실제 마권으로 교환되지 않는다.
