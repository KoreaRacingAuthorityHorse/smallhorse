"use client";

import { createContext, use } from "react";
import type { CurrentUser } from "@/lib/auth";

export const AuthContext = createContext<Promise<CurrentUser | null> | null>(null);

// 로그인한 사용자(없으면 null). Promise 를 풀 때까지 suspend 하므로 <Suspense> 안에서만 쓴다.
export function useAuth(): CurrentUser | null {
  const promise = use(AuthContext);
  if (!promise) throw new Error("useAuth 는 AuthProvider 안에서만 쓸 수 있습니다.");
  return use(promise);
}
