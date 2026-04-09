export type NewsMode = "keyword" | "today" | "week";

export interface NaverNewsItem {
  title: string;
  description: string;
  originallink: string;
  link: string;
  pubDate: string;
}

interface NaverNewsResponse {
  lastBuildDate?: string;
  total?: number;
  start?: number;
  display?: number;
  items?: Array<{
    title: string;
    description: string;
    originallink: string;
    link: string;
    pubDate: string;
  }>;
}

const NAVER_NEWS_URL = "https://openapi.naver.com/v1/search/news.json";

/** HTML 태그·일부 엔티티 제거 (네이버 응답용) */
export function stripNewsHtml(raw: string): string {
  const noTags = raw.replace(/<[^>]*>/g, " ");
  return noTags
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function seoulYmd(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function articleSeoulYmd(pubDateStr: string): string {
  const t = Date.parse(pubDateStr);
  if (Number.isNaN(t)) return "";
  return seoulYmd(new Date(t));
}

/** 서울 기준 해당 주의 월요일 00:00 (+09:00) */
export function startOfWeekMondaySeoul(ref: Date = new Date()): Date {
  let cur = new Date(startOfTodaySeoul(ref));
  for (let i = 0; i < 7; i++) {
    const weekdayLong = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Seoul",
      weekday: "long",
    }).format(cur);
    if (weekdayLong === "Monday") {
      const ds = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(cur);
      return new Date(`${ds}T00:00:00+09:00`);
    }
    cur = new Date(cur.getTime() - 24 * 60 * 60 * 1000);
  }
  throw new Error("Could not find Monday in Seoul timezone");
}

export function startOfTodaySeoul(ref: Date = new Date()): Date {
  const ds = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ref);
  return new Date(`${ds}T00:00:00+09:00`);
}

export function filterNewsByMode(
  items: NaverNewsItem[],
  mode: NewsMode,
): NaverNewsItem[] {
  if (mode === "keyword") return items;

  const now = Date.now();
  if (mode === "today") {
    const todayYmd = seoulYmd(new Date());
    return items.filter((i) => {
      const ymd = articleSeoulYmd(i.pubDate);
      return ymd === todayYmd;
    });
  }

  const weekStart = startOfWeekMondaySeoul(new Date()).getTime();
  return items.filter((i) => {
    const t = Date.parse(i.pubDate);
    if (Number.isNaN(t)) return false;
    return t >= weekStart && t <= now;
  });
}

function resolveQuery(mode: NewsMode, keyword?: string): string {
  if (mode === "keyword") {
    const q = (keyword ?? "").trim();
    if (!q) throw new Error("키워드를 입력해 주세요.");
    return q;
  }
  // 최신 다양 뉴스 확보용 광역 쿼리 (날짜는 서버에서 필터)
  return "주요뉴스";
}

export async function fetchNaverNewsPages(options: {
  mode: NewsMode;
  keyword?: string;
  clientId: string;
  clientSecret: string;
  /** 페이지당 건수 (최대 100) */
  displayPerPage?: number;
  /** 최대 페이지 수 (start 1, 101, …) */
  maxPages?: number;
}): Promise<NaverNewsItem[]> {
  const {
    mode,
    keyword,
    clientId,
    clientSecret,
    displayPerPage = 100,
    maxPages = 3,
  } = options;

  const query = resolveQuery(mode, keyword);
  const display = Math.min(100, Math.max(1, displayPerPage));
  const collected: NaverNewsItem[] = [];

  for (let page = 0; page < maxPages; page++) {
    const start = page * display + 1;
    const url = new URL(NAVER_NEWS_URL);
    url.searchParams.set("query", query);
    url.searchParams.set("display", String(display));
    url.searchParams.set("start", String(start));
    url.searchParams.set("sort", "date");

    const res = await fetch(url.toString(), {
      headers: {
        "X-Naver-Client-Id": clientId,
        "X-Naver-Client-Secret": clientSecret,
      },
      cache: "no-store",
    });

    if (res.status === 401) {
      throw new Error("네이버 API 인증에 실패했습니다. Client ID/Secret을 확인하세요.");
    }
    if (res.status === 429) {
      throw new Error("네이버 API 호출 한도를 초과했습니다. 잠시 후 다시 시도하세요.");
    }
    if (!res.ok) {
      throw new Error(`네이버 뉴스 검색 오류 (${res.status})`);
    }

    const data = (await res.json()) as NaverNewsResponse;
    const batch = data.items ?? [];
    for (const it of batch) {
      collected.push({
        title: stripNewsHtml(it.title),
        description: stripNewsHtml(it.description),
        originallink: it.originallink,
        link: it.link,
        pubDate: it.pubDate,
      });
    }

    if (batch.length < display) break;
  }

  return collected;
}

/** 검색 → (키워드 모드 외) 날짜 필터까지 적용 */
export async function fetchNewsForSummary(options: {
  mode: NewsMode;
  keyword?: string;
  clientId: string;
  clientSecret: string;
}): Promise<NaverNewsItem[]> {
  const raw = await fetchNaverNewsPages(options);
  const filtered = filterNewsByMode(raw, options.mode);

  if (options.mode !== "keyword" && filtered.length === 0 && raw.length > 0) {
    // 한 페이지만으로는 오늘/주간 기사가 없을 수 있어 추가 페이지는 이미 fetchNaverNewsPages에서 처리됨
    return filtered;
  }
  return filtered;
}
