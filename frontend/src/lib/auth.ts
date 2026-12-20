import "server-only";
import { cookies } from "next/headers";

// 로그인 JWT 쿠키 이름 (백엔드 AuthCookies.LOGIN 과 같아야 한다)
export const ACCESS_COOKIE = "access_token";

// 헤더 등 화면에 넘겨도 되는 최소 정보만 담는다 (이메일 등은 제외)
export interface CurrentUser {
  id: number;
  name: string | null;
  nickname: string | null;
  profileImageUrl: string | null;
  pointBalance: number;
}

/**
 * 현재 로그인한 사용자를 백엔드에 물어 확인한다. 로그인하지 않았거나 토큰이 만료·위조되었으면 null.
 * 쿠키가 있다는 사실만 보지 않고 백엔드가 JWT 서명·만료를 검증한 결과를 쓴다.
 * 서버(Next)에서 호출하는 fetch 는 rewrites 를 거치지 않으므로 백엔드 주소로 직접 요청한다.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return null;

  try {
    const res = await fetch(`${process.env.API_URL ?? "http://localhost:8080"}/api/users/me`, {
      headers: { Cookie: `${ACCESS_COOKIE}=${token}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const me = (await res.json()) as { id: number; name?: string | null; nickname?: string | null; profileImageUrl?: string | null; pointBalance?: number };
    return { id: me.id, name: me.name ?? null, nickname: me.nickname ?? null, profileImageUrl: me.profileImageUrl ?? null, pointBalance: me.pointBalance ?? 0 };
  } catch {
    // 백엔드에 닿지 않으면 로그인 상태를 확인할 수 없으므로 비로그인으로 취급한다
    return null;
  }
}
