import { useState, useEffect, useMemo } from "react";
import {
  Sunrise, Calendar, RefreshCw, Loader2, Sparkles, TrendingUp,
  TrendingDown, AlertTriangle, ChevronLeft, ChevronRight, Clock
} from "lucide-react";
import { RSS_SOURCES, fetchMultipleSources } from "./rssSources.js";
import { analyzeFeed } from "./sentiment.js";

const BRIEFINGS_KEY = "portfolio:briefings:v1";

// 取得「今日」的晨報日期(早上 8:00 前算昨天)
function getBriefingDate(now = new Date()) {
  const hour = now.getHours();
  const date = new Date(now);
  if (hour < 8) {
    date.setDate(date.getDate() - 1);
  }
  return date.toISOString().slice(0, 10);
}

export default function DailyBriefing({ holdings, macroData }) {
  const [briefings, setBriefings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);

  // 載入所有歷史晨報
  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get(BRIEFINGS_KEY);
        if (res?.value) {
          const list = JSON.parse(res.value);
          setBriefings(list);
          if (list.length > 0) {
            setSelectedDate(list[0].date);
          }
        }
      } catch {}
      setLoading(false);
    })();
  }, []);

  // 初次開 App:檢查今日晨報是否存在
  useEffect(() => {
    if (loading || generating) return;
    const today = getBriefingDate();
    const hasToday = briefings.some(b => b.date === today);
    if (!hasToday && holdings && holdings.length > 0) {
      // 自動生成今日晨報
      generateTodayBriefing();
    }
  }, [loading, holdings]);

  const saveBriefings = async (list) => {
    setBriefings(list);
    try {
      await window.storage.set(BRIEFINGS_KEY, JSON.stringify(list));
    } catch {}
  };

  const generateTodayBriefing = async () => {
    if (!holdings || holdings.length === 0) {
      setError("請先新增持股後才能生成晨報");
      return;
    }

    setGenerating(true);
    setError(null);

    try {
      // 1. 抓最新新聞
      const news = await fetchMultipleSources(RSS_SOURCES, 8);
      const recent = news.slice(0, 30); // 只取最近 30 則

      // 2. 找跟持股相關的新聞
      const relatedNews = recent.filter(item => {
        const text = `${item.title} ${item.description || ""}`;
        return holdings.some(h => text.includes(h.symbol) || text.includes(h.name));
      });

      // 3. 情緒分析
      const analysis = analyzeFeed(recent);

      // 4. 呼叫 AI 生成晨報
      const holdingList = holdings.map(h => `${h.symbol}(${h.name})`).join("、");
      const newsSummary = recent.slice(0, 20).map((n, i) => `${i + 1}. [${n.source}] ${n.title}`).join("\n");
      const macroSummary = macroData && Object.keys(macroData).length > 0
        ? Object.entries(macroData).map(([, q]) => `${q.symbol}: ${q.close?.toFixed(2)} (${q.changePct >= 0 ? "+" : ""}${q.changePct?.toFixed(2)}%)`).join(" / ")
        : "";

      const prompt = `請為投資人生成一份繁體中文的「今日市場晨報」(JSON 格式回傳,不要加 markdown 反引號):

今日日期:${getBriefingDate()}

投資人持股:${holdingList}

近期新聞(共 ${recent.length} 則):
${newsSummary}

總體指標:${macroSummary || "無資料"}

整體新聞情緒:利多 ${analysis.bullish} 則、中立 ${analysis.neutral} 則、利空 ${analysis.bearish} 則

請回傳 JSON:
{
  "headline": "一句話總結今日市場重點(20字內)",
  "summary": "2-3 句摘要今日最重要的市場事件",
  "keyEvents": ["3-5 個今日關鍵事件,每個 10-30 字"],
  "holdingImpact": "2-3 句說明對這位投資人持股可能的影響(具體提到相關持股代號)",
  "watchPoints": ["今日到下個交易日需要留意的 2-3 件事"],
  "sentiment": "bullish|neutral|bearish",
  "sentimentReason": "一句話說明整體市場情緒原因"
}

重要:請根據新聞內容生成,不要捏造資訊。若新聞中沒有關於某持股的訊息,holdingImpact 可說明「今日新聞未直接提及您的持股」。`;

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1500,
          messages: [{ role: "user", content: prompt }],
        }),
      });

      const data = await response.json();
      const text = data.content
        ?.filter(b => b.type === "text")
        .map(b => b.text)
        .join("\n")
        .replace(/```json|```/g, "")
        .trim();

      const parsed = JSON.parse(text);

      const newBriefing = {
        date: getBriefingDate(),
        generatedAt: new Date().toISOString(),
        ...parsed,
        stats: {
          totalNews: recent.length,
          relatedNews: relatedNews.length,
          bullish: analysis.bullish,
          bearish: analysis.bearish,
          neutral: analysis.neutral,
        },
        relatedHeadlines: relatedNews.slice(0, 5).map(n => ({
          title: n.title,
          source: n.source,
          link: n.link,
        })),
      };

      // 插入最新晨報(日期最新在前)
      const updated = [newBriefing, ...briefings.filter(b => b.date !== newBriefing.date)];
      updated.sort((a, b) => b.date.localeCompare(a.date));
      saveBriefings(updated);
      setSelectedDate(newBriefing.date);
    } catch (e) {
      console.error("[Briefing] generate failed:", e);
      setError(`生成失敗:${e.message}。請檢查 AI API 設定或稍後再試。`);
    } finally {
      setGenerating(false);
    }
  };

  const currentBriefing = briefings.find(b => b.date === selectedDate);
  const currentIdx = briefings.findIndex(b => b.date === selectedDate);

  const goPrev = () => {
    if (currentIdx < briefings.length - 1) {
      setSelectedDate(briefings[currentIdx + 1].date);
    }
  };
  const goNext = () => {
    if (currentIdx > 0) {
      setSelectedDate(briefings[currentIdx - 1].date);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 標題 */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <Sunrise className="w-6 h-6 text-slate-400" />
          <div>
            <h2 className="text-2xl font-light tracking-tight">每日晨報</h2>
            <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-0.5">
              Daily Briefing · 共 {briefings.length} 篇歷史紀錄
            </div>
          </div>
        </div>
        <button
          onClick={generateTodayBriefing}
          disabled={generating || !holdings || holdings.length === 0}
          className="shrink-0 inline-flex items-center gap-2 px-3 py-2 bg-slate-900 text-white text-sm hover:bg-slate-700 disabled:opacity-50"
        >
          {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          {briefings.some(b => b.date === getBriefingDate()) ? "重新生成今日" : "生成今日晨報"}
        </button>
      </div>

      {error && (
        <div className="border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {briefings.length === 0 && !generating ? (
        <div className="border hairline py-16 text-center text-slate-400">
          <Sunrise className="w-10 h-10 mx-auto mb-3 opacity-30" strokeWidth={1} />
          <div className="text-sm">尚未生成任何晨報</div>
          <div className="text-xs mt-1 mono uppercase tracking-wider">
            Click 「生成今日晨報」 to start
          </div>
          <div className="text-[11px] mt-3 text-slate-400 leading-relaxed max-w-sm mx-auto">
            每天早上 8:00 後第一次打開 App,系統會自動產生當日晨報。所有歷史晨報永久保留在雲端。
          </div>
        </div>
      ) : generating && !currentBriefing ? (
        <div className="border hairline py-16 text-center">
          <Loader2 className="w-8 h-8 animate-spin text-slate-400 mx-auto mb-3" />
          <div className="text-sm text-slate-500">正在抓取新聞、分析情緒、生成晨報...</div>
          <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-1">可能需要 10-20 秒</div>
        </div>
      ) : currentBriefing && (
        <>
          {/* 日期選擇器 */}
          {briefings.length > 1 && (
            <div className="flex items-center justify-between border hairline bg-slate-50 px-3 py-2">
              <button
                onClick={goPrev}
                disabled={currentIdx >= briefings.length - 1}
                className="p-1 disabled:opacity-30 hover:bg-white"
              >
                <ChevronLeft className="w-4 h-4 text-slate-500" />
              </button>
              <select
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="flex-1 mx-2 px-2 py-1 bg-white border hairline text-sm mono text-center"
              >
                {briefings.map(b => (
                  <option key={b.date} value={b.date}>
                    {b.date} · {b.headline?.slice(0, 20)}
                  </option>
                ))}
              </select>
              <button
                onClick={goNext}
                disabled={currentIdx <= 0}
                className="p-1 disabled:opacity-30 hover:bg-white"
              >
                <ChevronRight className="w-4 h-4 text-slate-500" />
              </button>
            </div>
          )}

          {/* 晨報內容 */}
          <article className="border hairline bg-white">
            {/* Header */}
            <header className="px-6 py-5 border-b hairline bg-slate-50">
              <div className="flex items-center justify-between text-xs text-slate-500 mono mb-2">
                <span className="uppercase tracking-wider flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {currentBriefing.date}
                </span>
                <span className="uppercase tracking-wider flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {new Date(currentBriefing.generatedAt).toLocaleString("zh-TW", {
                    month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit"
                  })}
                </span>
              </div>
              <h1 className="text-xl font-semibold text-slate-900 leading-tight">
                {currentBriefing.headline}
              </h1>
            </header>

            {/* Body */}
            <div className="px-6 py-5 space-y-6">
              {/* 情緒徽章 */}
              <SentimentBadge sentiment={currentBriefing.sentiment} reason={currentBriefing.sentimentReason} />

              {/* 摘要 */}
              <section>
                <SectionTitle icon={<Sparkles className="w-3.5 h-3.5" />}>今日摘要</SectionTitle>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {currentBriefing.summary}
                </p>
              </section>

              {/* 關鍵事件 */}
              {currentBriefing.keyEvents?.length > 0 && (
                <section>
                  <SectionTitle>關鍵事件</SectionTitle>
                  <ul className="space-y-2">
                    {currentBriefing.keyEvents.map((e, i) => (
                      <li key={i} className="text-sm text-slate-700 flex gap-3 leading-relaxed">
                        <span className="text-slate-400 mono text-xs mt-0.5 shrink-0">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="flex-1">{e}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* 對持股影響 */}
              {currentBriefing.holdingImpact && (
                <section className="border hairline bg-slate-50 p-4">
                  <SectionTitle icon={<TrendingUp className="w-3.5 h-3.5" />}>對您持股影響</SectionTitle>
                  <p className="text-sm text-slate-700 leading-relaxed mt-2">
                    {currentBriefing.holdingImpact}
                  </p>
                </section>
              )}

              {/* 留意事項 */}
              {currentBriefing.watchPoints?.length > 0 && (
                <section>
                  <SectionTitle icon={<AlertTriangle className="w-3.5 h-3.5" />}>留意事項</SectionTitle>
                  <ul className="space-y-2">
                    {currentBriefing.watchPoints.map((w, i) => (
                      <li key={i} className="text-sm text-slate-700 flex gap-3 leading-relaxed">
                        <span className="text-amber-600 mono text-xs mt-1 shrink-0">!</span>
                        <span className="flex-1">{w}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* 相關頭條 */}
              {currentBriefing.relatedHeadlines?.length > 0 && (
                <section>
                  <SectionTitle>相關頭條</SectionTitle>
                  <div className="space-y-2">
                    {currentBriefing.relatedHeadlines.map((h, i) => (
                      <a
                        key={i}
                        href={h.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-sm text-slate-600 leading-relaxed border-l-2 border-slate-200 pl-3 hover:text-slate-900 hover:border-slate-900 transition-colors"
                      >
                        {h.title}
                        <span className="text-[10px] text-slate-400 mono ml-1 uppercase tracking-wider">· {h.source}</span>
                      </a>
                    ))}
                  </div>
                </section>
              )}

              {/* 統計 */}
              {currentBriefing.stats && (
                <section className="pt-4 border-t hairline grid grid-cols-4 gap-2 text-center">
                  <Stat label="新聞" value={currentBriefing.stats.totalNews} />
                  <Stat label="相關" value={currentBriefing.stats.relatedNews} />
                  <Stat label="利多" value={currentBriefing.stats.bullish} color="text-emerald-700" />
                  <Stat label="利空" value={currentBriefing.stats.bearish} color="text-red-700" />
                </section>
              )}
            </div>

            {/* Footer */}
            <footer className="px-6 py-3 border-t hairline bg-slate-50 text-[11px] text-slate-400 leading-relaxed">
              ※ 此晨報由 AI 根據當日新聞生成,僅供參考,不構成投資建議。請搭配自身判斷使用。
            </footer>
          </article>
        </>
      )}

      <div className="text-[11px] text-slate-400 leading-relaxed">
        ※ 每天早上 8:00 後第一次打開 App 會自動生成新晨報。歷史晨報永久保留,可從上方下拉選單切換日期。
      </div>
    </div>
  );
}

function SectionTitle({ icon, children }) {
  return (
    <div className="text-xs uppercase tracking-wider text-slate-500 mono flex items-center gap-1 mb-2 font-semibold">
      {icon}
      {children}
    </div>
  );
}

function Stat({ label, value, color = "text-slate-900" }) {
  return (
    <div>
      <div className={`text-2xl font-light num mono ${color}`}>{value}</div>
      <div className="text-[10px] text-slate-400 mono uppercase tracking-wider">{label}</div>
    </div>
  );
}

function SentimentBadge({ sentiment, reason }) {
  const map = {
    bullish: { label: "市場偏多", color: "text-emerald-700", bg: "bg-emerald-50", border: "border-emerald-200", icon: <TrendingUp className="w-4 h-4" /> },
    bearish: { label: "市場偏空", color: "text-red-700", bg: "bg-red-50", border: "border-red-200", icon: <TrendingDown className="w-4 h-4" /> },
    neutral: { label: "市場中性", color: "text-slate-700", bg: "bg-slate-50", border: "border-slate-200", icon: <AlertTriangle className="w-4 h-4" /> },
  };
  const s = map[sentiment] || map.neutral;
  return (
    <div className={`border ${s.border} ${s.bg} p-3 flex items-start gap-3`}>
      <div className={s.color}>{s.icon}</div>
      <div className="flex-1">
        <div className={`text-sm font-semibold ${s.color}`}>{s.label}</div>
        {reason && <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">{reason}</div>}
      </div>
    </div>
  );
}
