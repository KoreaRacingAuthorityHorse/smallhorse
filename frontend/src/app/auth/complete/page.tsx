"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { consumeAuthReturnTo } from "@/lib/google-login";

export default function AuthCompletePage() {
  const router = useRouter();
  const redirected = useRef(false);

  useEffect(() => {
    if (redirected.current) return;
    redirected.current = true;
    router.replace(consumeAuthReturnTo());
    router.refresh();
  }, [router]);

  return <main className="bet-main"><div className="bet-container"><p role="status">로그인 후 원래 화면으로 이동하고 있습니다.</p></div></main>;
}
