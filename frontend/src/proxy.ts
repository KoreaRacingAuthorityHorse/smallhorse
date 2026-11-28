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

export const config = {
  matcher: ["/dashboard/:path*", "/betting/:path*", "/challenge/:path*"],
};
