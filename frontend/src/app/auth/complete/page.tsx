"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { consumeAuthReturnTo } from "@/lib/google-login";
import styles from "./page.module.css";

export default function AuthCompletePage() {
  const router = useRouter();
  const redirected = useRef(false);

  useEffect(() => {
    if (redirected.current) return;
    redirected.current = true;
    router.replace(consumeAuthReturnTo());
    router.refresh();
  }, [router]);

  return <main className={styles.page}>
    <section className={styles.card} role="status" aria-live="polite" aria-busy="true">
      <span className={styles.spinner} aria-hidden="true" />
      <div className={styles.progress} role="progressbar" aria-label="Loading">
        <span />
      </div>
    </section>
  </main>;
}
