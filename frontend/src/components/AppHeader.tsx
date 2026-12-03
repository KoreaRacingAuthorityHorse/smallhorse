"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ChevronDown, FileClock, LayoutDashboard, LogOut } from "lucide-react";
import { useAuth } from "./auth-context";
import styles from "./AppHeader.module.css";

// 서비스 화면 공통 헤더. 구조와 반응형 배치는 CSS Module로 격리한다.
// "모의베팅" 메뉴는 랜딩(src/app/page.tsx)과 같은 하위 메뉴(예정 경주 예측 / 지난 경주 도전)를 쓴다.
// 기존 페이지들은 아직 각자 헤더를 복사해 쓰고 있어, 이후 이 컴포넌트로 합칠 수 있다.
type Section = "race-data" | "races" | "bet-upcoming" | "bet-past" | "guide" | "ranking" | "dashboard";

// 로그인 여부는 서버가 백엔드로 검증한 값(useAuth)을 따른다. 로그인했을 때만 포인트와 로그아웃을 보여준다.
function HeaderTools({ onAccountOpen }: { onAccountOpen: (current: HTMLDetailsElement) => void }) {
  const user = useAuth();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);

  // 서버가 로그인·가입용 쿠키를 지운다. 요청이 실패해도 화면은 로그인으로 보낸다.
  const logout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError(false);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
      if (!response.ok) throw new Error("로그아웃 요청에 실패했습니다.");
    } catch {
      setLoggingOut(false);
      setLogoutError(true);
      return;
    }
    try { sessionStorage.removeItem("trackon-demo-login"); } catch { /* 저장소 접근은 로그아웃 결과에 영향 주지 않는다 */ }
    router.replace("/login");
    router.refresh(); // 레이아웃에서 읽은 로그인 상태를 다시 가져온다
    setLoggingOut(false);
  };

  if (!user) {
    return <Link className={styles.loginLink} href="/login">로그인</Link>;
  }
  const accountName = user.nickname?.trim() || user.name?.trim() || "내 계정";
  const avatarInitial = accountName.slice(0, 1).toUpperCase();

  return (
    <>
      <span className={styles.points} aria-label="보유 체험 포인트">
        <span className={styles.coin}>P</span>
        {user.pointBalance.toLocaleString("ko-KR")} P
      </span>
      <details className={styles.accountMenu} onToggle={(event) => { if ((event.currentTarget as HTMLDetailsElement).open) onAccountOpen(event.currentTarget as HTMLDetailsElement); }}>
        <summary className={styles.accountSummary} aria-label={`${accountName} 계정 메뉴`}>
          <span className={styles.avatar} aria-hidden="true">
            {user.profileImageUrl ? <Image src={user.profileImageUrl} alt="" width={30} height={30} unoptimized /> : avatarInitial}
          </span>
          <span className={styles.accountName}>{accountName}</span>
          <ChevronDown className={styles.accountChevron} size={15} aria-hidden="true" />
        </summary>
        <div className={styles.accountPanel}>
          <div className={styles.accountIdentity}>
            <span className={styles.accountIdentityName}>{accountName}</span>
            <span className={styles.accountBalance}>{user.pointBalance.toLocaleString("ko-KR")} P 보유</span>
          </div>
          <Link href="/account/purchases" className={styles.accountLink} onClick={() => (document.activeElement as HTMLElement | null)?.blur()}>
            <FileClock size={16} aria-hidden="true" /> 구매 내역
          </Link>
          <Link href="/dashboard" className={styles.accountLink} onClick={() => (document.activeElement as HTMLElement | null)?.blur()}>
            <LayoutDashboard size={16} aria-hidden="true" /> 내 대시보드
          </Link>
          {logoutError && <p className={styles.logoutError} role="alert">로그아웃하지 못했습니다. 다시 시도해 주세요.</p>}
          <button type="button" className={styles.accountLogout} onClick={logout} disabled={loggingOut}>
            <LogOut size={16} aria-hidden="true" /> {loggingOut ? "로그아웃 중…" : "로그아웃"}
          </button>
        </div>
      </details>
    </>
  );
}

export default function AppHeader({ active }: { active?: Section }) {
  const user = useAuth();
  const [open, setOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const cls = (key: Section) => (active === key ? "active" : undefined);
  const betActive = active === "bet-upcoming" || active === "bet-past";

  const closeAll = () => {
    setOpen(false);
    navRef.current?.querySelectorAll("details").forEach((d) => (d.open = false));
    toolsRef.current?.querySelectorAll("details").forEach((d) => (d.open = false));
  };

  const closeOtherDropdowns = (current: HTMLDetailsElement) => {
    [...(navRef.current?.querySelectorAll("details") ?? []), ...(toolsRef.current?.querySelectorAll("details") ?? [])]
      .forEach((detail) => { if (detail !== current) detail.open = false; });
  };

  // 바깥을 누르거나 Esc를 누르면 하위 메뉴를 닫는다
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!navRef.current?.contains(target) && !toolsRef.current?.contains(target)) closeAll();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAll();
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
      <details className={styles.dropdown} onToggle={(event) => { if ((event.currentTarget as HTMLDetailsElement).open) closeOtherDropdowns(event.currentTarget as HTMLDetailsElement); }}>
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
      <details className={styles.dropdown} onToggle={(event) => { if ((event.currentTarget as HTMLDetailsElement).open) closeOtherDropdowns(event.currentTarget as HTMLDetailsElement); }}>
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
            {user && <Link className={`${styles.navLink} ${cls("dashboard") ? styles.activeLink : ""}`} href="/dashboard" onClick={closeAll}>MY DASHBOARD</Link>}
          </nav>
      <div ref={toolsRef} className={styles.tools}>
            <Suspense fallback={null}>
          <HeaderTools onAccountOpen={closeOtherDropdowns} />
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
