import { z } from "zod";

export const keywordItemSchema = z.object({
  keyword: z.string(),
  importance_score_0_100: z.number().min(0).max(100),
  reason_short: z.string(),
});

/** 모델이 생략·문자열로 줄 때 대비 */
const confidence01 = z.preprocess((val) => {
  if (typeof val === "number" && !Number.isNaN(val)) {
    return Math.min(1, Math.max(0, val));
  }
  if (typeof val === "string") {
    const n = Number.parseFloat(val);
    if (!Number.isNaN(n)) return Math.min(1, Math.max(0, n));
  }
  return 0.75;
}, z.number().min(0).max(1));

const stringArrayFlexible = z.preprocess((val) => {
  if (Array.isArray(val)) {
    return val.map((x) => String(x).trim()).filter(Boolean);
  }
  if (typeof val === "string") {
    return val
      .split(/[,，、]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}, z.array(z.string()));

export const sentimentSchema = z.object({
  overall_sentiment: z.enum([
    "positive",
    "neutral",
    "negative",
    "mixed",
  ]),
  confidence: confidence01,
  evidence_snippets: z.array(
    z.object({
      text: z.string(),
      article_index_hint: z.number().int().optional(),
    }),
  ),
});

export const categorySchema = z.object({
  primary_category: z.string(),
  secondary_category: z
    .string()
    .nullish()
    .transform((v) => (v == null || v === "" ? undefined : v)),
  confidence: confidence01,
});

export const trendInsightsSchema = z.object({
  bullets: z.array(z.string()).min(1).max(6),
  watch_keywords: stringArrayFlexible,
  risk_or_opportunity: z.string(),
});

export const newsAnalysisSchema = z.object({
  summary: z.string(),
  keywords: z.array(keywordItemSchema).max(15),
  sentiment: sentimentSchema,
  category: categorySchema,
  trend_insights: trendInsightsSchema,
});

export type NewsAnalysis = z.infer<typeof newsAnalysisSchema>;
