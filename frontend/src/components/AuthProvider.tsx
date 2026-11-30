import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth";
import { AuthContext } from "./auth-context";

// 서버 컴포넌트. 사용자 조회 Promise 를 await 하지 않고 넘겨서, 페이지 본문은 기다리지 않고
// 이 값이 필요한 부분(헤더)만 Suspense 안에서 해결되게 한다. 반드시 <Suspense> 안에서 렌더링한다.
export default function AuthProvider({ children }: { children: ReactNode }) {
  const userPromise = getCurrentUser();
  return <AuthContext value={userPromise}>{children}</AuthContext>;
}
