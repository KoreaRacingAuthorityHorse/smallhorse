"use client";

import { use, useCallback, useState, type ReactNode } from "react";
import type { CurrentUser } from "@/lib/auth";
import { AuthBalanceContext, AuthContext } from "./auth-context";

/** Client context boundary. The server layout resolves the cookie-backed user and passes only its promise in. */
export default function AuthProvider({ children, userPromise }: { children: ReactNode; userPromise: Promise<CurrentUser | null> }) {
  const initialUser = use(userPromise);
  const [balance, setBalance] = useState<number | null>(null);
  const updateBalance = useCallback((next: number) => setBalance(next), []);
  const currentUser = initialUser && balance !== null ? { ...initialUser, pointBalance: balance } : initialUser;

  return (
    <AuthBalanceContext.Provider value={updateBalance}>
      <AuthContext.Provider value={currentUser}>{children}</AuthContext.Provider>
    </AuthBalanceContext.Provider>
  );
}
