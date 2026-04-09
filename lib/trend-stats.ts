import type { NaverNewsItem } from "@/lib/naver-news";

function seoulYmdFromPub(pubDateStr: string): string {
  const t = Date.parse(pubDateStr);
  if (Number.isNaN(t)) return "unknown";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(t));
}

/** 일자별 기사 수·간단 통계 문자열 (모델 트렌드 보조용) */
export function buildTrendStatsContext(items: NaverNewsItem[]): string {
  if (items.length === 0) return "기사 없음";

  const byDay = new Map<string, number>();
  for (const it of items) {
    const ymd = seoulYmdFromPub(it.pubDate);
    byDay.set(ymd, (byDay.get(ymd) ?? 0) + 1);
  }

  const sortedDays = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b));
  const lines = sortedDays.map(([d, n]) => `${d}: ${n}건`);

  return [
    `총 ${items.length}건`,
    "서울 기준 일자별 건수:",
    ...lines,
  ].join("\n");
}
