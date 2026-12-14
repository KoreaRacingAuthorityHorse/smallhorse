import { useEffect, useRef, useState } from "react";

/**
 * 긴 목록을 처음엔 step 개만 보여 주고, sentinel 이 화면 근처에 오면 step 개씩 더 보여 준다.
 * resetKey 가 바뀌면(필터·정렬·검색 변경) 처음 개수로 돌아간다.
 */
export function useIncremental<T>(rows: T[], resetKey: string, step = 48) {
  const [s, setS] = useState({ key: resetKey, n: step });
  const sentinel = useRef<HTMLDivElement>(null);
  const n = s.key === resetKey ? s.n : step;
  const hasMore = n < rows.length;

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) setS({ key: resetKey, n: n + step }); },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, n, resetKey, step]);

  return { visible: hasMore ? rows.slice(0, n) : rows, sentinel, hasMore };
}
