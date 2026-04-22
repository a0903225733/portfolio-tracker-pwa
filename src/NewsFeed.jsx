import { useState, useEffect, useMemo } from "react";
import {
  Newspaper, RefreshCw, Clock, ExternalLink, Filter, Loader2,
  TrendingUp, TrendingDown, Minus, Search
} from "lucide-react";
import { RSS_SOURCES, CATEGORIES, fetchMultipleSources } from "./rssSources.js";
import { analyzeFeed, getSentimentDisplay } from "./sentiment.js";

const NEWS_CACHE_KEY = "portfolio:news_global:v1";
const CACHE_TTL = 15 * 60 * 1000; // 15 分鐘快取

export default function NewsFeed({ holdings }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");

  const loadNews = async (forceRefresh = false) => {
    // 先讀快取
    if (!forceRefresh) {
      try {
        const res = await window.storage.get(NEWS_CACHE_KEY);
        if (res?.value) {
          const cached = JSON.parse(res.value);
          const age = Date.now() - cached.timestamp;
          if (age < CACHE_TTL) {
            setItems(cached.items);
            setLastUpdate(cached.timestamp);
            setLoading(false);
            return;
          }
        }
      } catch {}
    }

    setLoading(true);
    setError(null);
    try {
      const results = await fetchMultipleSources(RSS_SOURCES, 10);
      if (results.length === 0) {
        setError("無法取得任何新聞,請稍後再試");
      } else {
        setItems(results);
        setLastUpdate(Date.now());
        try {
          await window.storage.set(NEWS_CACHE_KEY, JSON.stringify({
            items: results,
            timestamp: Date.now(),
          }));
        } catch {}
      }
    } catch (e) {
      setError(`載入失敗:${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNews();
  }, []);

  // 過濾:分類 + 搜尋
  const filtered = useMemo(() => {
    let result = items;
    if (category !== "all") {
      result = result.filter(i => i.category === category);
    }
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      result = result.filter(i =>
        (i.title || "").toLowerCase().includes(q) ||
        (i.description || "").toLowerCase().includes(q) ||
        (i.source || "").toLowerCase().includes(q)
      );
    }
    return result;
  }, [items, category, search]);

  // 情緒分析
  const analyzed = useMemo(() => analyzeFeed(filtered), [filtered]);

  // 把持股代號 / 名稱整理出來,用於標示相關持股
  const holdingKeywords = useMemo(() => {
    if (!holdings || holdings.length === 0) return [];
    return holdings.map(h => ({
      symbol: h.symbol,
      name: h.name,
    }));
  }, [holdings]);

  // 檢查一則新聞是否跟持股相關
  const findRelatedHoldings = (item) => {
    const text = `${item.title} ${item.description || ""}`;
    return holdingKeywords.filter(hk =>
      text.includes(hk.symbol) || text.includes(hk.name)
    );
  };

  return (
    <div className="space-y-6">
      {/* 標題區 */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <Newspaper className="w-6 h-6 text-slate-400" />
          <div>
            <h2 className="text-2xl font-light tracking-tight">即時新聞</h2>
            <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-0.5">
              {RSS_SOURCES.length} 個來源 · {items.length} 則{lastUpdate && ` · 更新於 ${new Date(lastUpdate).toLocaleTimeString("zh-TW")}`}
            </div>
          </div>
        </div>
        <button
          onClick={() => loadNews(true)}
          disabled={loading}
          className="shrink-0 inline-flex items-center gap-2 px-3 py-2 border hairline text-sm hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">重新整理</span>
        </button>
      </div>

      {/* 情緒統計 */}
      {analyzed.total > 0 && (
        <div className={`border p-3 ${getSentimentDisplay(analyzed.overall).bg} ${getSentimentDisplay(analyzed.overall).border}`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase tracking-wider mono font-semibold text-slate-600">
              當前新聞情緒
            </span>
            <span className={`text-xs mono font-semibold ${getSentimentDisplay(analyzed.overall).color}`}>
              {getSentimentDisplay(analyzed.overall).label}
            </span>
          </div>
          <div className="flex h-1.5 overflow-hidden mb-1.5 bg-white border hairline">
            <div className="bg-emerald-500" style={{ width: `${analyzed.bullishPct}%` }} />
            <div className="bg-slate-300" style={{ width: `${analyzed.neutralPct}%` }} />
            <div className="bg-red-500" style={{ width: `${analyzed.bearishPct}%` }} />
          </div>
          <div className="flex items-center justify-between text-[10px] mono">
            <span className="text-emerald-700">多 {analyzed.bullish}</span>
            <span className="text-slate-500">中 {analyzed.neutral}</span>
            <span className="text-red-700">空 {analyzed.bearish}</span>
          </div>
        </div>
      )}

      {/* 搜尋 */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="搜尋新聞標題或內容..."
          className="w-full pl-10 pr-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
        />
      </div>

      {/* 分類 tabs */}
      <div className="flex gap-1 border-b hairline overflow-x-auto">
        {CATEGORIES.map(cat => {
          const count = cat.id === "all"
            ? items.length
            : items.filter(i => i.category === cat.id).length;
          return (
            <button
              key={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`shrink-0 px-4 py-2 text-sm border-b-2 transition-colors mono ${
                category === cat.id
                  ? "border-slate-900 text-slate-900 font-semibold"
                  : "border-transparent text-slate-400 hover:text-slate-600"
              }`}
            >
              {cat.label}
              {count > 0 && <span className="ml-1 text-[10px] text-slate-400">({count})</span>}
            </button>
          );
        })}
      </div>

      {/* 新聞列表 */}
      {error ? (
        <div className="border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : loading && items.length === 0 ? (
        <div className="py-20 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto mb-2" />
          <div className="text-sm text-slate-500">載入新聞中...</div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="border hairline py-12 text-center text-slate-400 text-sm">
          沒有符合條件的新聞
        </div>
      ) : (
        <div className="space-y-px bg-slate-100 border hairline">
          {analyzed.items.map((item, i) => {
            const disp = getSentimentDisplay(item.sentiment);
            const related = findRelatedHoldings(item);
            return (
              <a
                key={i}
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="block bg-white px-4 py-3 hover:bg-slate-50 transition-colors group"
              >
                <div className="flex items-start justify-between gap-3 mb-1 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[10px] uppercase tracking-wider mono font-semibold px-1.5 py-0.5 border ${disp.border} ${disp.bg} ${disp.color}`}>
                      {disp.shortLabel}
                    </span>
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 mono">
                      {item.source}
                    </span>
                    {related.length > 0 && related.map(r => (
                      <span key={r.symbol} className="text-[10px] mono uppercase tracking-wider bg-slate-900 text-white px-1.5 py-0.5">
                        {r.symbol}
                      </span>
                    ))}
                  </div>
                  <span className="text-[10px] text-slate-400 mono shrink-0 flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5" />
                    {formatRelativeTime(item.pubDate)}
                  </span>
                </div>
                <div className="text-sm text-slate-900 leading-snug font-medium group-hover:underline">
                  {item.title}
                </div>
                {item.description && (
                  <div className="text-xs text-slate-500 mt-1 leading-relaxed line-clamp-2">
                    {item.description}
                  </div>
                )}
              </a>
            );
          })}
        </div>
      )}

      <div className="text-[11px] text-slate-400 leading-relaxed pt-2 border-t hairline">
        ※ 新聞透過 rss2json.com 公開代理抓取,每 15 分鐘快取。情緒標籤由中文財經關鍵字詞典分類,僅供參考。
      </div>
    </div>
  );
}

function formatRelativeTime(dateStr) {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (isNaN(date)) return "";
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "剛剛";
  if (mins < 60) return `${mins}分前`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}小時前`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}天前`;
  return date.toLocaleDateString("zh-TW", { month: "numeric", day: "numeric" });
}
