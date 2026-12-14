import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// 로그인이 필요한 화면에 쿠키 없이 들어오면 로그인 화면으로 보낸다. (1차 차단 · UX 용)
// 여기서는 쿠키 유무만 본다. JWT 서명·만료 검증과 실제 권한 검사는 백엔드 API 가 요청마다 한다.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("access_token")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

// 지난 경주 모의베팅(/challenge/past, /betting/pastBlind/...)은 비로그인 체험으로 열어 둔다.
// 포인트·구매 기록은 아직 브라우저(localStorage)에만 저장한다. 서버 저장이 생기면 다시 막는다.
export const config = {
  // 예정 경주 상세는 공개하고, 개인 구매 결과 화면만 로그인으로 보호한다.
  matcher: ["/dashboard/:path*", "/betting/upcoming/:raceId/result/:path*"],
};
