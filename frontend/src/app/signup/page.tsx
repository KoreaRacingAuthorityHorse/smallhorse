"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import { consumeAuthReturnTo } from "@/lib/google-login";
import SiteFooter from "@/components/SiteFooter";

// 구글로 처음 로그인한 회원이 닉네임과 필수 약관 동의를 마치는 화면.
// 백엔드: GET /api/users/signup-info, GET /api/users/nickname-check, POST /api/users/signup (next.config.ts rewrites 로 전달)
// 구글 인증 직후에는 아직 회원이 아니라서 DB 에 행이 없다. 백엔드가 내려준 가입용 임시 쿠키로 정보를 읽고,
// 이 화면에서 제출할 때 비로소 회원이 만들어지며 곧바로 로그인된다.

interface Me {
  email: string;
  name: string | null;
  profileImageUrl: string | null;
}

type Check = { state: "idle" | "checking" | "ok" | "bad"; message: string };

const NICKNAME_RULE = /^[가-힣A-Za-z0-9_]{2,12}$/;
const NICKNAME_HINT = "한글·영문·숫자·밑줄(_) 2~12자";

const TERMS = [
  {
    key: "terms",
    title: "이용약관 동의",
    body: "TRACK:ON은 공공데이터 기반 경주 정보와 가상 포인트를 이용한 모의베팅을 제공하는 서비스입니다. 가상 포인트는 현금으로 환전되거나 실제 금전 거래에 사용되지 않으며, 서비스 운영 정책에 따라 지급·차감·초기화될 수 있습니다.",
  },
  {
    key: "privacy",
    title: "개인정보 수집·이용 동의",
    body: "수집 항목: Google 계정의 이메일, 이름, 프로필 이미지, 서비스 닉네임. 이용 목적: 회원 식별, 모의베팅 기록·포인트·랭킹 제공. 보유 기간: 회원 탈퇴 시까지. 동의를 거부할 수 있으나 거부 시 회원 가입이 제한됩니다.",
  },
] as const;

async function requestNicknameCheck(value: string, signal?: AbortSignal): Promise<Check | "unauthorized"> {
  try {
    const res = await fetch(`/api/users/nickname-check?nickname=${encodeURIComponent(value)}`, { signal });
    if (res.status === 401) return "unauthorized";
    if (!res.ok) throw new Error();
    const data: { available: boolean; message: string } = await res.json();
    return { state: data.available ? "ok" : "bad", message: data.message };
  } catch {
    return { state: "bad", message: "중복 확인에 실패했습니다. 잠시 후 다시 시도해 주세요." };
  }
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string" && data.detail && data.detail !== "Invalid request content.") return data.detail;
    if (typeof data?.message === "string" && data.message) return data.message;
  } catch {
    // JSON 이 아닌 응답이면 기본 문구를 쓴다
  }
  return fallback;
}

export default function SignupPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [loadError, setLoadError] = useState("");
  const [nickname, setNickname] = useState("");
  const [mode, setMode] = useState<"google" | "custom">("custom");
  const [check, setCheck] = useState<Check>({ state: "idle", message: NICKNAME_HINT });
  const [agree, setAgree] = useState({ terms: false, privacy: false });
  const [open, setOpen] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const ac = new AbortController();
    fetch("/api/users/signup-info", { signal: ac.signal, headers: { Accept: "application/json" } })
      .then(async (res) => {
        if (res.status === 401) return router.replace("/login");
        if (!res.ok) throw new Error(await readError(res, "회원 정보를 불러오지 못했습니다."));
        const data: Me = await res.json();
        setMe(data);
        // 구글 이름이 닉네임 규칙에 맞으면 기본으로 "Google 이름 그대로 사용"을 선택해 두고 중복 확인까지 한다.
        const name = data.name?.trim() ?? "";
        if (!NICKNAME_RULE.test(name)) return;
        setMode("google");
        setNickname(name);
        setCheck({ state: "checking", message: "확인하는 중입니다…" });
        const result = await requestNicknameCheck(name, ac.signal);
        if (ac.signal.aborted) return;
        if (result === "unauthorized") router.replace("/login");
        else setCheck(result);
      })
      .catch((e: unknown) => {
        if (ac.signal.aborted) return;
        setLoadError(e instanceof Error ? e.message : "회원 정보를 불러오지 못했습니다.");
      });
    return () => ac.abort();
  }, [router]);

  const trimmed = nickname.trim();
  const formatOk = NICKNAME_RULE.test(trimmed);
  const allAgreed = agree.terms && agree.privacy;
  const canSubmit = formatOk && allAgreed && check.state !== "bad" && !submitting;

  const onNickname = (value: string) => {
    setNickname(value);
    setError("");
    const v = value.trim();
    if (!v) setCheck({ state: "idle", message: NICKNAME_HINT });
    else if (!NICKNAME_RULE.test(v)) setCheck({ state: "bad", message: `닉네임은 ${NICKNAME_HINT}로 입력해 주세요.` });
    else setCheck({ state: "idle", message: "중복 확인을 눌러 사용 가능 여부를 확인해 보세요." });
  };

  const googleName = me?.name?.trim() ?? "";
  const googleUsable = NICKNAME_RULE.test(googleName);

  // 구글 이름을 그대로 쓰거나 직접 새로 짓는 방식을 고른다. 구글 이름도 중복 확인을 거친다.
  const chooseMode = (next: "google" | "custom") => {
    setMode(next);
    setError("");
    if (next === "google") {
      setNickname(googleName);
      void checkNickname(googleName);
    } else {
      setNickname("");
      setCheck({ state: "idle", message: NICKNAME_HINT });
    }
  };

  const checkNickname = async (value: string = trimmed) => {
    if (!NICKNAME_RULE.test(value)) {
      setCheck({ state: "bad", message: `닉네임은 ${NICKNAME_HINT}로 입력해 주세요.` });
      return;
    }
    setCheck({ state: "checking", message: "확인하는 중입니다…" });
    const result = await requestNicknameCheck(value);
    if (result === "unauthorized") router.replace("/login");
    else setCheck(result);
  };

  const setAll = (checked: boolean) => setAgree({ terms: checked, privacy: checked });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/users/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ nickname: trimmed, agreeTerms: agree.terms, agreePrivacy: agree.privacy }),
      });
      if (res.status === 401) return router.replace("/login");
      if (!res.ok) {
        const message = await readError(res, "가입을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.");
        if (res.status === 409) setCheck({ state: "bad", message });
        setError(message);
        return;
      }
      router.replace(consumeAuthReturnTo());
      router.refresh(); // 가입으로 로그인 쿠키가 생겼으니 헤더의 로그인 상태를 다시 가져온다
    } catch {
      setError("서버와 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div data-page="signup" className="app-root">
      <AppHeader />

      <main className="auth-wrap">
        <section className="auth-art">
          <div>
            <div className="eyebrow">ONE LAST STEP / TRACK:ON</div>
            <h1>
              경주의 순간을,
              <br />
              <em>당신의 기록으로.</em>
            </h1>
            <p>
              닉네임을 정하고 약관에 동의하면 가입이 끝납니다.
              <br />
              랭킹과 포인트 기록에 쓰일 이름이니 신중하게 정해 주세요.
            </p>
          </div>
          <div className="auth-art-foot">
            <span>RACE INFORMATION</span>
            <span>VIRTUAL POINTS</span>
            <span>YOUR HISTORY</span>
          </div>
        </section>

        <section className="auth-main">
          <div className="su-card">
            <div className="eyebrow">WELCOME TO TRACK:ON</div>
            <h2>
              환영합니다.
              <br />
              몇 가지만 더 알려 주세요.
            </h2>
            <p>Google 계정으로 로그인되었습니다. 아래 정보를 입력하면 서비스를 바로 이용할 수 있습니다.</p>

            {loadError ? (
              <div className="su-error" role="alert" style={{ marginTop: 26 }}>
                {loadError}
              </div>
            ) : !me ? (
              <div className="su-wait" role="status">
                회원 정보를 확인하는 중입니다…
              </div>
            ) : (
              <>
                <div className="su-profile">
                  <span className="av" aria-hidden="true">
                    {me.profileImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={me.profileImageUrl} alt="" referrerPolicy="no-referrer" />
                    ) : (
                      (me.name ?? me.email).charAt(0).toUpperCase()
                    )}
                  </span>
                  <div>
                    <b>{me.name || "Google 회원"}</b>
                    <span>{me.email}</span>
                  </div>
                </div>

                <form className="su-form" onSubmit={submit} noValidate>
                  <div className="su-field">
                    <label htmlFor="nickname">
                      닉네임 <span className="su-req">필수</span>
                    </label>
                    <div className="su-choice" role="radiogroup" aria-label="닉네임 설정 방식">
                      <label className={`opt ${mode === "google" ? "on" : ""} ${googleUsable ? "" : "off"}`}>
                        <input
                          type="radio"
                          name="nickmode"
                          checked={mode === "google"}
                          disabled={!googleUsable}
                          onChange={() => chooseMode("google")}
                        />
                        <span>
                          <b>Google 이름 그대로 사용</b>
                          <small>
                            {googleUsable
                              ? `“${googleName}”`
                              : "Google 이름이 닉네임 규칙에 맞지 않아 쓸 수 없어요"}
                          </small>
                        </span>
                      </label>
                      <label className={`opt ${mode === "custom" ? "on" : ""}`}>
                        <input
                          type="radio"
                          name="nickmode"
                          checked={mode === "custom"}
                          onChange={() => chooseMode("custom")}
                        />
                        <span>
                          <b>새 닉네임 만들기</b>
                          <small>랭킹에 노출되니 실명 대신 별명을 추천해요</small>
                        </span>
                      </label>
                    </div>
                    <div className="su-row">
                      <input
                        id="nickname"
                        className="su-input"
                        value={nickname}
                        maxLength={12}
                        autoComplete="off"
                        readOnly={mode === "google"}
                        placeholder="예) 달리는말"
                        aria-invalid={check.state === "bad"}
                        aria-describedby="nicknameHint"
                        onChange={(e) => onNickname(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn border"
                        disabled={!trimmed || check.state === "checking"}
                        onClick={() => checkNickname()}
                      >
                        중복 확인
                      </button>
                    </div>
                    <p
                      id="nicknameHint"
                      className={`su-hint ${check.state === "ok" ? "ok" : check.state === "bad" ? "err" : ""}`}
                      role="status"
                    >
                      {check.message}
                    </p>
                  </div>

                  <div className="su-field">
                    <label>
                      약관 동의 <span className="su-req">필수</span>
                    </label>
                    <div className="su-terms">
                      <div className="all">
                        <label className="su-chk">
                          <input type="checkbox" checked={allAgreed} onChange={(e) => setAll(e.target.checked)} />
                          전체 동의
                        </label>
                      </div>
                      {TERMS.map((t) => (
                        <div className="item" key={t.key}>
                          <label className="su-chk">
                            <input
                              type="checkbox"
                              checked={agree[t.key]}
                              onChange={(e) => setAgree((a) => ({ ...a, [t.key]: e.target.checked }))}
                            />
                            <span>
                              <span className="tag">[필수]</span> {t.title}
                            </span>
                          </label>
                          <button
                            type="button"
                            className="toggle"
                            aria-expanded={open === t.key}
                            onClick={() => setOpen(open === t.key ? null : t.key)}
                          >
                            {open === t.key ? "닫기" : "보기"}
                          </button>
                          {open === t.key && <div className="body">{t.body}</div>}
                        </div>
                      ))}
                    </div>
                  </div>

                  {error && (
                    <div className="su-error" role="alert">
                      {error}
                    </div>
                  )}

                  <button type="submit" className="btn block su-submit" disabled={!canSubmit}>
                    {submitting ? "가입하는 중…" : "가입 완료하고 시작하기"}
                  </button>
                </form>
              </>
            )}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
