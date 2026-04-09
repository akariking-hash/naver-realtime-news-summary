import OpenAI from "openai";
import type { NaverNewsItem } from "@/lib/naver-news";
import { buildTrendStatsContext } from "@/lib/trend-stats";
import { newsAnalysisSchema, type NewsAnalysis } from "@/lib/schemas";

const MAX_ARTICLES = 45;
const MAX_DESC = 220;

const CATEGORY_LABELS = [
  "정치",
  "경제",
  "사회",
  "IT·과학",
  "세계",
  "생활·문화",
  "스포츠",
  "기타",
] as const;

function buildArticlesPayload(items: NaverNewsItem[]): string {
  const slice = items.slice(0, MAX_ARTICLES);
  return slice
    .map((it, i) => {
      const desc =
        it.description.length > MAX_DESC
          ? `${it.description.slice(0, MAX_DESC)}…`
          : it.description;
      return `[${i}] 제목: ${it.title}\n요약: ${desc}\n발행: ${it.pubDate}`;
    })
    .join("\n\n");
}

function buildSystemPrompt(): string {
  return [
    "당신은 한국어 뉴스 분석가입니다. 입력된 뉴스 기사 묶음을 바탕으로 JSON만 출력합니다.",
    "요약은 객관적이고 간결하게 작성합니다.",
    `키워드는 중요도(0-100)와 짧은 이유를 포함합니다. 중복·유사 키워드는 통합합니다.`,
    "감정(positive/neutral/negative/mixed)은 단어 사전이 아니라 전체 맥락과 톤을 고려합니다.",
    "evidence_snippets는 기사 인덱스 번호를 참고해 2~3개의 짧은 인용 또는 요지를 넣습니다.",
    `primary_category는 반드시 다음 중 하나: ${CATEGORY_LABELS.join(", ")}.`,
    "category.confidence는 0과 1 사이의 숫자(소수)로 반드시 포함합니다.",
    "trend_insights.watch_keywords는 반드시 문자열의 배열(JSON 배열)이며, 쉼표로 이어 붙인 단일 문자열이 아닙니다.",
    "trend_insights.bullets는 3~5개, 서버에서 제공한 일자별 통계와 제목 패턴을 반영합니다.",
    "반드시 유효한 JSON 객체만 출력하고, 마크다운이나 코드펜스는 사용하지 않습니다.",
  ].join("\n");
}

function buildUserPrompt(modeLabel: string, stats: string, articlesBlock: string): string {
  return [
    `분석 모드: ${modeLabel}`,
    "",
    "[일자별 통계]",
    stats,
    "",
    "[기사 목록]",
    articlesBlock,
    "",
    "다음 키를 가진 단일 JSON 객체로 응답하세요:",
    '{"summary":"string","keywords":[{"keyword":"string","importance_score_0_100":number,"reason_short":"string"}],"sentiment":{"overall_sentiment":"positive|neutral|negative|mixed","confidence":number,"evidence_snippets":[{"text":"string","article_index_hint":number}]},"category":{"primary_category":"string","secondary_category":"string","confidence":number},"trend_insights":{"bullets":["string"],"watch_keywords":["string"],"risk_or_opportunity":"string"}}',
    "secondary_category는 없으면 빈 문자열로 두지 말고 키를 생략하세요 (JSON에서 optional).",
    "category 객체에는 confidence 숫자 필드를 빠뜨리지 마세요.",
    "trend_insights.watch_keywords 예: [\"키워드1\",\"키워드2\"] (배열).",
    "evidence_snippets는 article_index_hint에 위 기사 인덱스 번호를 넣을 수 있습니다.",
  ].join("\n");
}

export async function analyzeNewsWithOpenAI(options: {
  items: NaverNewsItem[];
  modeLabel: string;
  apiKey: string;
  model: string;
}): Promise<NewsAnalysis> {
  const { items, modeLabel, apiKey, model } = options;

  if (items.length === 0) {
    throw new Error("분석할 기사가 없습니다.");
  }

  const stats = buildTrendStatsContext(items);
  const articlesBlock = buildArticlesPayload(items);
  const openai = new OpenAI({ apiKey });

  const completion = await openai.chat.completions.create({
    model,
    temperature: 0.35,
    messages: [
      { role: "system", content: buildSystemPrompt() },
      {
        role: "user",
        content: buildUserPrompt(modeLabel, stats, articlesBlock),
      },
    ],
    response_format: { type: "json_object" },
  });

  const raw = completion.choices[0]?.message?.content;
  if (!raw) {
    throw new Error("OpenAI 응답이 비어 있습니다.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("OpenAI JSON 파싱에 실패했습니다.");
  }

  const result = newsAnalysisSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(
      `분석 결과 형식이 올바르지 않습니다: ${result.error.message}`,
    );
  }

  return result.data;
}
