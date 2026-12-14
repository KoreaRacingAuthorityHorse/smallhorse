"use client";

import { createContext, useContext } from "react";
import type { CurrentUser } from "@/lib/auth";

// A null fallback keeps independently rendered routes/slots usable as signed-out pages.
export const AuthContext = createContext<CurrentUser | null>(null);
export const AuthBalanceContext = createContext<((balance: number) => void) | null>(null);

export function useUpdatePointBalance(): (balance: number) => void {
  const update = useContext(AuthBalanceContext);
  return update ?? (() => undefined);
}

// 로그인한 사용자(없으면 null). Promise 를 풀 때까지 suspend 하므로 <Suspense> 안에서만 쓴다.
export function useAuth(): CurrentUser | null {
  return useContext(AuthContext);
}
