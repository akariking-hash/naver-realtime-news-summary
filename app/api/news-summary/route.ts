import { NextResponse } from "next/server";
import { z } from "zod";
import { fetchNewsForSummary, type NewsMode } from "@/lib/naver-news";
import { analyzeNewsWithOpenAI } from "@/lib/openai-analyze";

export const runtime = "nodejs";

const bodySchema = z.object({
  mode: z.enum(["keyword", "today", "week"]),
  keyword: z.string().optional(),
});

function modeLabel(mode: NewsMode): string {
  switch (mode) {
    case "keyword":
      return "키워드 검색";
    case "today":
      return "오늘의 뉴스";
    case "week":
      return "이번 주 뉴스";
    default:
      return mode;
  }
}

export async function POST(req: Request) {
  const clientId = process.env.NAVER_CLIENT_ID;
  const clientSecret = process.env.NAVER_CLIENT_SECRET;
  const openaiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

  if (!clientId || !clientSecret) {
    return NextResponse.json(
      { error: "NAVER_CLIENT_ID / NAVER_CLIENT_SECRET 환경 변수를 설정하세요." },
      { status: 500 },
    );
  }
  if (!openaiKey) {
    return NextResponse.json(
      { error: "OPENAI_API_KEY 환경 변수를 설정하세요." },
      { status: 500 },
    );
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 JSON 본문입니다." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "mode(keyword|today|week)와 선택적 keyword가 필요합니다." },
      { status: 400 },
    );
  }

  const { mode, keyword } = parsed.data;

  if (mode === "keyword" && !(keyword ?? "").trim()) {
    return NextResponse.json(
      { error: "키워드 모드에서는 keyword가 필요합니다." },
      { status: 400 },
    );
  }

  let items;
  try {
    items = await fetchNewsForSummary({
      mode: mode as NewsMode,
      keyword,
      clientId,
      clientSecret,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "뉴스 검색에 실패했습니다.";
    const status = msg.includes("인증") ? 401 : msg.includes("한도") ? 429 : 502;
    return NextResponse.json({ error: msg }, { status });
  }

  if (items.length === 0) {
    return NextResponse.json(
      {
        error:
          mode === "today"
            ? "오늘 날짜로 필터된 뉴스가 없습니다. 잠시 후 다시 시도하거나 키워드 검색을 이용해 보세요."
            : mode === "week"
              ? "이번 주 구간에 해당하는 뉴스가 없습니다. 잠시 후 다시 시도하세요."
              : "검색 결과가 없습니다. 다른 키워드를 입력해 보세요.",
        items: [],
      },
      { status: 404 },
    );
  }

  try {
    const analysis = await analyzeNewsWithOpenAI({
      items,
      modeLabel: modeLabel(mode as NewsMode),
      apiKey: openaiKey,
      model,
    });

    return NextResponse.json({
      mode,
      keyword: keyword ?? null,
      articleCount: items.length,
      articles: items.slice(0, 20).map((it) => ({
        title: it.title,
        pubDate: it.pubDate,
        link: it.originallink || it.link,
      })),
      analysis,
    });
  } catch (e) {
    const msg =
      e instanceof Error ? e.message : "인공지능 분석 중 오류가 발생했습니다.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
