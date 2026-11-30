"use client";
import { useEffect, useState } from "react";
import { getProfile, searchProfiles, type ApiProfile } from "@/lib/race-api";

export default function PeopleTab() {
  const [kind, setKind] = useState<"jockeys" | "trainers">("jockeys"); const [query, setQuery] = useState(""); const [meet, setMeet] = useState(0);
  const [rows, setRows] = useState<ApiProfile[]>([]); const [selected, setSelected] = useState<ApiProfile | null>(null); const [attributes, setAttributes] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false); const [error, setError] = useState("");
  useEffect(() => { let active = true;
    const timer = window.setTimeout(() => setLoading(true), 0);
    searchProfiles(kind, query, meet || undefined).then((page) => { if (active) { setRows(page.content); setError(""); setLoading(false); } }).catch(() => { if (active) { setRows([]); setError("검색에 실패했습니다. API 연결을 확인해 주세요."); setLoading(false); } });
    return () => { active = false; window.clearTimeout(timer); };
  }, [kind, query, meet]);
  const open = async (profile: ApiProfile) => { setSelected(profile); setAttributes(null); try { const detail = await getProfile(kind, profile.id); setAttributes(detail.attributes); } catch { setAttributes({}); } };
  return <section className="rd-page"><header className="rd-ph"><h2>기수·조교사 검색</h2><p>DB에 적재된 기수와 조교사 누적 성적을 조회합니다.</p></header>
    {selected && <div className="rd-head"><div><h3>{selected.name}</h3><p>{selected.nameEn ?? ""} · {selected.meetCode ? `경마장 코드 ${selected.meetCode}` : "경마장 정보 없음"}</p><p>누적 {selected.startsTotal ?? "—"}회 · 1위 {selected.winsTotal ?? "—"}회 · 승률 {selected.winRateTotal == null ? "—" : `${selected.winRateTotal}%`}</p>{attributes && <pre>{JSON.stringify(attributes, null, 2)}</pre>}</div><button type="button" onClick={() => setSelected(null)}>검색 결과로</button></div>}
    <div className="rd-bar" role="search"><div className="rd-seg" role="group" aria-label="인물 종류"><button type="button" aria-pressed={kind === "jockeys"} onClick={() => { setKind("jockeys"); setSelected(null); }}>기수</button><button type="button" aria-pressed={kind === "trainers"} onClick={() => { setKind("trainers"); setSelected(null); }}>조교사</button></div><label className="rd-find"><input type="search" placeholder="이름 검색" aria-label="이름 검색" value={query} onChange={(event) => setQuery(event.target.value)} /></label><select aria-label="경마장" value={meet} onChange={(event) => setMeet(Number(event.target.value))}><option value={0}>전체 경마장</option><option value={1}>서울</option><option value={2}>제주</option><option value={3}>부산경남</option></select></div>
    {loading ? <p role="status" className="rd-empty">검색 중입니다…</p> : error ? <p role="alert" className="rd-empty">{error}</p> : rows.length ? <div className="rd-cards">{rows.map((person) => <button type="button" className="rd-pc" key={person.id} onClick={() => void open(person)}><span className="who"><b>{person.name}</b><span>{kind === "jockeys" ? "기수" : "조교사"} · {person.nameEn ?? ""}</span></span><span className="big-rate"><b>{person.winRateTotal == null ? "—" : `${person.winRateTotal}%`}</b><span>누적 승률</span></span><span className="mini"><span><b>{person.startsTotal ?? "—"}</b><span>출전</span></span><span><b>{person.winsTotal ?? "—"}</b><span>1위</span></span><span><b>{person.meetCode ?? "—"}</b><span>경마장 코드</span></span></span><span className="peek"><span>{person.active === false ? "은퇴" : "활동"}</span><em>상세 보기</em></span></button>)}</div> : <p className="rd-empty">검색 결과가 없습니다. 검색어를 바꾸거나 데이터 제공 기간을 확인해 주세요.</p>}
    <p className="rd-foot">출전 기록과 상세 항목은 DB에 저장된 정보만 표시합니다.</p>
  </section>;
}
