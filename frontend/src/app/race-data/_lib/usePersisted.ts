import { useCallback, useEffect, useRef, useState } from "react";

/**
 * useState 처럼 쓰되 값을 sessionStorage 에 남겨, 다른 탭·페이지에 갔다 와도(새로고침 포함) 이어서 쓴다.
 * 저장된 값이 더는 유효하지 않으면(옵션이 사라진 경우 등) valid 로 걸러 initial 로 돌아간다.
 */
export function usePersistedState<T>(key: string, initial: T, valid?: (v: unknown) => boolean) {
  const k = `race-data:${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = typeof window === "undefined" ? null : window.sessionStorage.getItem(k);
      if (raw == null) return initial;
      const v = JSON.parse(raw) as unknown;
      return !valid || valid(v) ? (v as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try { window.sessionStorage.setItem(k, JSON.stringify(value)); } catch { /* 저장 공간이 없으면 건너뛴다 */ }
  }, [k, value]);
  return [value, setValue] as const;
}

/**
 * 목록 ↔ 상세 전환. 상세로 갈 때는 맨 위로, 목록으로 돌아올 때는 떠났던 스크롤 위치로 되돌린다.
 */
export function useDetailNav(initial: string | null = null) {
  const [selected, setSelected] = useState<string | null>(initial);
  const scrollY = useRef(0);
  const restore = useRef(false);

  const open = useCallback((no: string | null) => {
    if (no) { scrollY.current = window.scrollY; window.scrollTo({ top: 0 }); }
    else restore.current = true;
    setSelected(no);
  }, []);

  useEffect(() => {
    if (selected == null && restore.current) {
      restore.current = false;
      window.scrollTo({ top: scrollY.current });
    }
  }, [selected]);

  return [selected, open] as const;
}
