"use client";

import { useState } from "react";
import type { NewsAnalysis } from "@/lib/schemas";

type Mode = "keyword" | "today" | "week";

interface SuccessPayload {
  mode: Mode;
  keyword: string | null;
  articleCount: number;
  articles: Array<{ title: string; pubDate: string; link: string }>;
  analysis: NewsAnalysis;
}

export default function Home() {
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<SuccessPayload | null>(null);

  async function run(mode: Mode) {
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const res = await fetch("/api/news-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          ...(mode === "keyword" ? { keyword } : {}),
        }),
      });
      const payload = (await res.json()) as {
        error?: string;
        analysis?: NewsAnalysis;
        articles?: SuccessPayload["articles"];
        articleCount?: number;
        mode?: Mode;
        keyword?: string | null;
      };

      if (!res.ok) {
        setError(payload.error ?? "요청에 실패했습니다.");
        return;
      }

      if (!payload.analysis || !payload.articles) {
        setError("응답 형식이 올바르지 않습니다.");
        return;
      }

      setData({
        mode: payload.mode ?? mode,
        keyword: payload.keyword ?? null,
        articleCount: payload.articleCount ?? payload.articles.length,
        articles: payload.articles,
        analysis: payload.analysis,
      });
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  const a = data?.analysis;

  return (
    <div className="min-h-full bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10 sm:px-6">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            실시간 뉴스 요약
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            네이버 뉴스 검색과 인공지능으로 요약·키워드·감정·분류·트렌드를 한 번에
            확인합니다.
          </p>
        </header>

        <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-2">
              <span className="text-sm font-medium">키워드</span>
              <input
                type="search"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="예: 반도체, 금리, AI …"
                className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-600 dark:bg-zinc-950"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={loading || !keyword.trim()}
                onClick={() => run("keyword")}
                className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
              >
                키워드로 요약
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => run("today")}
                className="rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-medium transition hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-900 dark:hover:bg-zinc-800"
              >
                오늘의 뉴스
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => run("week")}
                className="rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-medium transition hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-900 dark:hover:bg-zinc-800"
              >
                이번 주 뉴스
              </button>
            </div>
            {loading && (
              <p className="text-sm text-zinc-500" aria-live="polite">
                뉴스를 불러오고 분석 중입니다…
              </p>
            )}
            {error && (
              <p
                className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/50 dark:text-red-200"
                role="alert"
              >
                {error}
              </p>
            )}
          </div>
        </section>

        {a && data && (
          <div className="flex flex-col gap-6">
            <p className="text-xs text-zinc-500">
              모드: {data.mode === "keyword" ? `키워드 (${data.keyword ?? ""})` : data.mode === "today" ? "오늘" : "이번 주"} · 참고 기사{" "}
              {data.articleCount}건
            </p>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
              <h2 className="mb-3 text-lg font-semibold">요약</h2>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                {a.summary}
              </p>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
              <h2 className="mb-3 text-lg font-semibold">키워드 (중요도)</h2>
              <ul className="space-y-3">
                {a.keywords
                  .slice()
                  .sort(
                    (x, y) =>
                      y.importance_score_0_100 - x.importance_score_0_100,
                  )
                  .map((k) => (
                    <li
                      key={k.keyword + k.importance_score_0_100}
                      className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/50"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-medium">{k.keyword}</span>
                        <span className="text-xs tabular-nums text-zinc-500">
                          {k.importance_score_0_100}점
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                        {k.reason_short}
                      </p>
                    </li>
                  ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
              <h2 className="mb-3 text-lg font-semibold">감정 분석</h2>
              <p className="text-sm">
                <span className="font-medium capitalize">
                  {a.sentiment.overall_sentiment}
                </span>
                <span className="ml-2 text-zinc-500">
                  (신뢰도 {(a.sentiment.confidence * 100).toFixed(0)}%)
                </span>
              </p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
                {a.sentiment.evidence_snippets.map((ev, i) => (
                  <li key={i}>
                    {ev.text}
                    {ev.article_index_hint != null && (
                      <span className="ml-1 text-xs text-zinc-400">
                        [기사 #{ev.article_index_hint}]
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
              <h2 className="mb-3 text-lg font-semibold">카테고리</h2>
              <div className="flex flex-wrap gap-2 text-sm">
                <span className="rounded-full bg-emerald-100 px-3 py-1 font-medium text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100">
                  {a.category.primary_category}
                </span>
                {a.category.secondary_category && (
                  <span className="rounded-full bg-zinc-100 px-3 py-1 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                    {a.category.secondary_category}
                  </span>
                )}
                <span className="text-zinc-500">
                  신뢰도 {(a.category.confidence * 100).toFixed(0)}%
                </span>
              </div>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
              <h2 className="mb-3 text-lg font-semibold">트렌드 인사이트</h2>
              <ul className="list-decimal space-y-2 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
                {a.trend_insights.bullets.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
              <p className="mt-4 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                주목 키워드:{" "}
                {a.trend_insights.watch_keywords.join(", ") || "—"}
              </p>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                {a.trend_insights.risk_or_opportunity}
              </p>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
              <h2 className="mb-3 text-lg font-semibold">참고 링크</h2>
              <ul className="space-y-2 text-sm">
                {data.articles.map((art, i) => (
                  <li key={i} className="truncate">
                    <a
                      href={art.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 underline decoration-blue-600/30 underline-offset-2 hover:text-blue-800 dark:text-blue-400"
                    >
                      {art.title}
                    </a>
                    <span className="ml-2 text-xs text-zinc-400">
                      {art.pubDate}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
