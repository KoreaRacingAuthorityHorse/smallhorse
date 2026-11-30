"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { useWallet } from "@/lib/demo-wallet";
import { useAuth } from "./auth-context";
import styles from "./AppHeader.module.css";

// 서비스 화면 공통 헤더. 구조와 반응형 배치는 CSS Module로 격리한다.
// "모의베팅" 메뉴는 랜딩(src/app/page.tsx)과 같은 하위 메뉴(예정 경주 예측 / 지난 경주 도전)를 쓴다.
// 기존 페이지들은 아직 각자 헤더를 복사해 쓰고 있어, 이후 이 컴포넌트로 합칠 수 있다.
type Section = "race-data" | "races" | "bet-upcoming" | "bet-past" | "guide" | "ranking" | "dashboard";

// 로그인 여부는 서버가 백엔드로 검증한 값(useAuth)을 따른다. 로그인했을 때만 포인트와 로그아웃을 보여준다.
function HeaderTools() {
  const user = useAuth();
  const wallet = useWallet();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  // 서버가 로그인·가입용 쿠키를 지운다. 요청이 실패해도 화면은 로그인으로 보낸다.
  const logout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      sessionStorage.removeItem("trackon-demo-login");
    } catch {
      // 네트워크 오류·저장소 접근 제한은 무시하고 로그인 화면으로 이동한다
    }
    router.replace("/login");
    router.refresh(); // 레이아웃에서 읽은 로그인 상태를 다시 가져온다
    setLoggingOut(false);
  };

  if (!user) {
    return <Link className={styles.loginLink} href="/login">로그인</Link>;
  }
  return (
    <>
      <span className={styles.points} aria-label="보유 체험 포인트">
        <span className={styles.coin}>P</span>
        {wallet ? wallet.balance.toLocaleString("ko-KR") : "-"} P
      </span>
      <button type="button" className={styles.logout} onClick={logout} disabled={loggingOut} aria-label="로그아웃" title="로그아웃">
        <LogOut size={18} strokeWidth={2.2} aria-hidden="true" />
      </button>
    </>
  );
}

export default function AppHeader({ active }: { active?: Section }) {
  const [open, setOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const cls = (key: Section) => (active === key ? "active" : undefined);
  const betActive = active === "bet-upcoming" || active === "bet-past";

  const closeAll = () => {
    setOpen(false);
    navRef.current?.querySelectorAll("details").forEach((d) => (d.open = false));
  };

  const closeOtherDropdowns = (current: HTMLElement) => {
    navRef.current?.querySelectorAll("details").forEach((detail) => {
      if (detail !== current) detail.open = false;
    });
  };

  // 바깥을 누르거나 Esc를 누르면 하위 메뉴를 닫는다
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        navRef.current.querySelectorAll("details").forEach((d) => (d.open = false));
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") navRef.current?.querySelectorAll("details").forEach((d) => (d.open = false));
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <>
      <div className={styles.notice}>
        RACE DATA, YOUR INSIGHT　·　<strong>DESIGN PROTOTYPE / SAMPLE DATA</strong>
      </div>
      <header className={styles.header}>
        <div className={styles.inner}>
          <Link className={styles.brand} href="/" aria-label="TRACK:ON 홈" onClick={closeAll}>
            <span>
              <span className={styles.brandMain}>TRACK:<em>ON</em></span>
              <small>RACE DATA × YOUR INSIGHT</small>
            </span>
          </Link>
          <nav ref={navRef} className={`${styles.nav} ${open ? styles.navOpen : ""}`} id="mainNav" aria-label="주요 메뉴">
            <Link className={`${styles.navLink} ${cls("races") ? styles.activeLink : ""}`} href="/#races" onClick={closeAll}>경주정보</Link>
            <details className={styles.dropdown}>
              <summary className={`${styles.summary} ${active === "race-data" ? styles.active : ""}`}>
                경주 데이터 <span className={styles.chevron}></span>
              </summary>
              <div className={styles.panel}>
                <Link href="/race-data#race" onClick={closeAll}>경주</Link>
                <Link href="/race-data#people" onClick={closeAll}>기수·조교사</Link>
                <Link href="/race-data#horse" onClick={closeAll}>경주마</Link>
                <Link href="/race-data#data" onClick={closeAll}>데이터 소개</Link>
              </div>
            </details>
            <details className={styles.dropdown}>
              <summary className={`${styles.summary} ${betActive ? styles.active : ""}`}>
                모의베팅 <span className={styles.chevron}></span>
              </summary>
              <div className={styles.panel}>
                <Link href="/#races" onClick={closeAll} aria-current={active === "bet-upcoming" ? "page" : undefined}>
                  예정 경주 예측<small>경주 전 결과 예측하기</small>
                </Link>
                <Link href="/challenge/past" onClick={closeAll} aria-current={active === "bet-past" ? "page" : undefined}>
                  지난 경주 도전<small>이전 경주로 연습하기</small>
                </Link>
              </div>
            </details>
            <Link className={`${styles.navLink} ${cls("guide") ? styles.activeLink : ""}`} href="/tutorial" onClick={closeAll}>이용가이드</Link>
            <Link className={`${styles.navLink} ${cls("ranking") ? styles.activeLink : ""}`} href="/#ranking" onClick={closeAll}>랭킹</Link>
            <Link className={`${styles.navLink} ${cls("dashboard") ? styles.activeLink : ""}`} href="/dashboard" onClick={closeAll}>MY DASHBOARD</Link>
          </nav>
          <div className={styles.tools}>
            <Suspense fallback={null}>
              <HeaderTools />
            </Suspense>
          </div>
          <button
            className={styles.mobileToggle}
            type="button"
            aria-controls="mainNav"
            aria-expanded={open}
            aria-label={open ? "메뉴 닫기" : "메뉴 열기"}
            onClick={() => setOpen(!open)}
          >
            {open ? "×" : "☰"}
          </button>
        </div>
      </header>
    </>
  );
}
