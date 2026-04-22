import { useState, useEffect, useMemo } from "react";
import {
  Flame, Gauge, TrendingUp, TrendingDown, Activity,
  Loader2, RefreshCw, MessageCircle, AlertTriangle,
  Server, ExternalLink, Hash, Info
} from "lucide-react";

const BACKEND_KEY = "portfolio:backend_api:v1";
const SENTIMENT_CACHE_KEY = "portfolio:sentiment:v1";

// 恐慌貪婪關鍵字
const PANIC_KEYWORDS = ["救命", "跳樓", "崩", "慘", "殺", "割肉", "套牢", "認賠", "跌停", "崩盤", "恐慌", "完了", "慘賠", "破底"];
const GREED_KEYWORDS = ["噴了", "all in", "allin", "賺爛", "賺翻", "爽", "噴", "漲停", "創高", "歷史新高", "ATH", "買爆", "抱緊", "梭哈"];

// 熱議主題關鍵字分類(用來對散戶貼文做主題分群)
const TOPIC_PATTERNS = [
  { id: "ai", label: "AI / 半導體", keywords: ["AI", "ai", "人工智慧", "GB200", "HBM", "CoWoS", "台積電", "2330", "nvda", "NVDA", "Nvidia", "輝達"] },
  { id: "rate", label: "利率 / 降息", keywords: ["降息", "升息", "Fed", "FED", "fomc", "FOMC", "聯準會", "利率", "通膨", "CPI"] },
  { id: "crypto", label: "加密貨幣", keywords: ["比特幣", "BTC", "btc", "乙太", "ETH", "加密", "crypto"] },
  { id: "fx", label: "匯率 / 台幣", keywords: ["台幣", "美元", "匯率", "貶值", "升值", "USD", "TWD"] },
  { id: "geopolitics", label: "地緣政治", keywords: ["中國", "兩岸", "關稅", "川普", "拜登", "選舉", "戰爭"] },
  { id: "dividend", label: "股息 / ETF", keywords: ["股息", "配息", "除權", "ETF", "etf", "0050", "00878", "00919"] },
];

export default function SentimentDashboard({ holdings }) {
  const [backendApi, setBackendApi] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get(BACKEND_KEY);
        if (res?.value) {
          setBackendApi(res.value);
        }
      } catch {}

      // 讀快取
      try {
        const res = await window.storage.get(SENTIMENT_CACHE_KEY);
        if (res?.value) {
          const cached = JSON.parse(res.value);
          const age = Date.now() - cached.timestamp;
          if (age < 30 * 60 * 1000) {
            setData(cached);
          }
        }
      } catch {}
    })();
  }, []);

  // 抓取社群資料:針對所有持股呼叫後端
  const fetchAllSocial = async (force = false) => {
    if (!backendApi) {
      setError("請先在任一持股的「後端爬蟲」分頁設定 API URL");
      return;
    }
    if (!holdings || holdings.length === 0) {
      setError("請先加入持股才能分析社群討論");
      return;
    }

    setLoading(true);
    setError(null);

    const allPosts = [];
    const tickerHeat = {};

    try {
      // 針對每檔持股個別抓
      await Promise.all(
        holdings.map(async (h) => {
          const query = h.symbol;
          const url = `${backendApi.replace(/\/$/, "")}/api/social?q=${encodeURIComponent(query)}&limit=50`;
          try {
            const resp = await fetch(url);
            if (!resp.ok) return;
            const result = await resp.json();
            (result.posts || []).forEach(p => {
              allPosts.push({ ...p, relatedSymbol: h.symbol, relatedName: h.name });
            });
            tickerHeat[h.symbol] = {
              name: h.name,
              heat: result.heat_score || 0,
              count: result.total || 0
            };
          } catch (e) {
            console.error(`[Sentiment] ${query} fetch failed:`, e);
          }
        })
      );

      // 計算 24 小時內貼文
      const now = Date.now();
      const recent24h = allPosts.filter(p => {
        try {
          const t = new Date(p.published_at).getTime();
          return now - t < 24 * 60 * 60 * 1000;
        } catch { return false; }
      });

      // 主題分群
      const topicCounts = {};
      TOPIC_PATTERNS.forEach(t => { topicCounts[t.id] = { ...t, count: 0 }; });
      allPosts.forEach(p => {
        const text = `${p.title || ""} ${p.content || ""}`.toLowerCase();
        TOPIC_PATTERNS.forEach(topic => {
          if (topic.keywords.some(k => text.includes(k.toLowerCase()))) {
            topicCounts[topic.id].count++;
          }
        });
      });

      // 恐慌/貪婪計數
      let panicCount = 0;
      let greedCount = 0;
      allPosts.forEach(p => {
        const text = `${p.title || ""} ${p.content || ""}`;
        PANIC_KEYWORDS.forEach(k => {
          if (text.includes(k)) panicCount++;
        });
        GREED_KEYWORDS.forEach(k => {
          if (text.includes(k)) greedCount++;
        });
      });

      const totalEmotion = panicCount + greedCount;
      // 0-100:0 極度恐慌,100 極度貪婪
      const fearGreedIndex = totalEmotion > 0
        ? Math.round((greedCount / totalEmotion) * 100)
        : 50;

      const result = {
        timestamp: Date.now(),
        totalPosts: allPosts.length,
        recent24hCount: recent24h.length,
        topics: Object.values(topicCounts).sort((a, b) => b.count - a.count),
        panicCount,
        greedCount,
        fearGreedIndex,
        tickerHeat,
        samplePanicPosts: allPosts.filter(p => {
          const text = `${p.title || ""} ${p.content || ""}`;
          return PANIC_KEYWORDS.some(k => text.includes(k));
        }).slice(0, 3),
        sampleGreedPosts: allPosts.filter(p => {
          const text = `${p.title || ""} ${p.content || ""}`;
          return GREED_KEYWORDS.some(k => text.includes(k));
        }).slice(0, 3),
      };

      setData(result);
      try {
        await window.storage.set(SENTIMENT_CACHE_KEY, JSON.stringify(result));
      } catch {}
    } catch (e) {
      setError(`分析失敗: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  // 沒有後端設定的狀態
  if (!backendApi) {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="市場情緒儀表板"
          subtitle="Social Sentiment · 散戶熱度 · 恐慌貪婪指數"
          icon={<Gauge className="w-5 h-5 text-slate-400" />}
        />

        <div className="border border-amber-200 bg-amber-50 p-6">
          <div className="flex items-start gap-3">
            <Server className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-amber-900 mb-2">需要部署爬蟲後端</h3>
              <p className="text-sm text-amber-800 leading-relaxed mb-3">
                此儀表板需要即時抓取 PTT / Dcard 等社群資料。請先:
              </p>
              <ol className="text-sm text-amber-800 space-y-1 ml-4 list-decimal">
                <li>部署我們提供的 <code className="px-1 py-0.5 bg-amber-100 text-xs mono">scraper-backend</code> 專案到 Railway / Render</li>
                <li>拿到部署後的 API URL(例如 <code className="px-1 py-0.5 bg-amber-100 text-xs mono">https://xxx.railway.app</code>)</li>
                <li>到任一持股的「<strong>後端爬蟲</strong>」分頁貼入 URL 並儲存</li>
                <li>回到這裡重新整理,就會開始分析</li>
              </ol>
            </div>
          </div>
        </div>

        <UIPreview />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-3">
        <SectionHeader
          title="市場情緒儀表板"
          subtitle={data ? `最後更新 ${new Date(data.timestamp).toLocaleTimeString("zh-TW")}` : "等待資料"}
          icon={<Gauge className="w-5 h-5 text-slate-400" />}
        />
        <button
          onClick={() => fetchAllSocial(true)}
          disabled={loading}
          className="shrink-0 inline-flex items-center gap-2 px-3 py-2 bg-slate-900 text-white text-sm hover:bg-slate-700 disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          {data ? "重新分析" : "開始分析"}
        </button>
      </div>

      {error && (
        <div className="border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {!data && !loading && !error && (
        <div className="border hairline py-16 text-center text-slate-400">
          <Activity className="w-10 h-10 mx-auto mb-3 opacity-30" strokeWidth={1} />
          <div className="text-sm">尚未分析</div>
          <div className="text-xs mt-1 mono uppercase tracking-wider">點擊「開始分析」從後端抓取資料</div>
        </div>
      )}

      {loading && !data && (
        <div className="border hairline py-20 text-center">
          <Loader2 className="w-8 h-8 animate-spin text-slate-400 mx-auto mb-3" />
          <div className="text-sm text-slate-500">分析中...</div>
          <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-1">
            正在向後端查詢 {holdings?.length || 0} 檔持股
          </div>
        </div>
      )}

      {data && <ResultView data={data} />}
    </div>
  );
}

function SectionHeader({ title, subtitle, icon }) {
  return (
    <div className="flex items-center gap-3">
      {icon}
      <div>
        <h2 className="text-2xl font-light tracking-tight">{title}</h2>
        <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-0.5">{subtitle}</div>
      </div>
    </div>
  );
}

function ResultView({ data }) {
  return (
    <div className="space-y-10">
      {/* 恐慌貪婪指數 */}
      <section className="border hairline">
        <div className="px-6 py-5 border-b hairline">
          <h3 className="text-lg font-light tracking-tight flex items-center gap-2">
            <Gauge className="w-4 h-4 text-slate-400" />
            恐慌貪婪指數
          </h3>
          <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-0.5">
            Fear & Greed Index · 反向指標參考
          </div>
        </div>
        <div className="p-6">
          <FearGreedGauge index={data.fearGreedIndex} panic={data.panicCount} greed={data.greedCount} />

          {(data.samplePanicPosts.length > 0 || data.sampleGreedPosts.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6 pt-6 border-t hairline">
              {data.samplePanicPosts.length > 0 && (
                <div>
                  <div className="text-xs uppercase tracking-wider text-red-700 mono mb-2 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> 恐慌樣本
                  </div>
                  <div className="space-y-1.5">
                    {data.samplePanicPosts.map((p, i) => (
                      <a key={i} href={p.url} target="_blank" rel="noopener noreferrer"
                        className="block text-xs text-slate-600 leading-relaxed border-l-2 border-red-200 pl-2 hover:text-slate-900">
                        {p.title?.slice(0, 60)}
                        {p.title?.length > 60 ? "..." : ""}
                        <span className="text-[10px] text-slate-400 mono ml-1">· {p.source}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
              {data.sampleGreedPosts.length > 0 && (
                <div>
                  <div className="text-xs uppercase tracking-wider text-emerald-700 mono mb-2 flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" /> 貪婪樣本
                  </div>
                  <div className="space-y-1.5">
                    {data.sampleGreedPosts.map((p, i) => (
                      <a key={i} href={p.url} target="_blank" rel="noopener noreferrer"
                        className="block text-xs text-slate-600 leading-relaxed border-l-2 border-emerald-200 pl-2 hover:text-slate-900">
                        {p.title?.slice(0, 60)}
                        {p.title?.length > 60 ? "..." : ""}
                        <span className="text-[10px] text-slate-400 mono ml-1">· {p.source}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="mt-6 pt-4 border-t hairline bg-slate-50 -mx-6 -mb-6 px-6 py-4">
            <div className="flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <div className="text-[11px] text-slate-500 leading-relaxed">
                <strong>作為反向指標使用:</strong>指數超過 75(極度貪婪)時,市場可能接近短期高點;低於 25(極度恐慌)時,可能接近短期低點。這是情緒參考,不是交易訊號。
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 熱議主題 */}
      <section className="border hairline">
        <div className="px-6 py-5 border-b hairline">
          <h3 className="text-lg font-light tracking-tight flex items-center gap-2">
            <Flame className="w-4 h-4 text-slate-400" />
            熱議主題統計
          </h3>
          <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-0.5">
            Hot Topics · 共分析 {data.totalPosts} 篇 · 近 24h {data.recent24hCount} 篇
          </div>
        </div>
        <div className="divide-y hairline">
          {data.topics.filter(t => t.count > 0).map((t, i) => {
            const max = data.topics[0]?.count || 1;
            const pct = max > 0 ? (t.count / max) * 100 : 0;
            return (
              <div key={t.id} className="px-6 py-3 flex items-center gap-4">
                <div className="w-8 text-xs text-slate-400 mono">#{i + 1}</div>
                <div className="w-32 text-sm">{t.label}</div>
                <div className="flex-1 h-1.5 bg-slate-100 overflow-hidden">
                  <div className="h-full bg-slate-900 transition-all duration-500" style={{ width: `${pct}%` }} />
                </div>
                <div className="w-16 text-right num mono text-sm">{t.count}</div>
              </div>
            );
          })}
          {data.topics.every(t => t.count === 0) && (
            <div className="px-6 py-8 text-center text-sm text-slate-400">
              此次抓取的貼文中未命中預設主題
            </div>
          )}
        </div>
      </section>

      {/* 個股熱度排行 */}
      {Object.keys(data.tickerHeat).length > 0 && (
        <section className="border hairline">
          <div className="px-6 py-5 border-b hairline">
            <h3 className="text-lg font-light tracking-tight flex items-center gap-2">
              <Hash className="w-4 h-4 text-slate-400" />
              個股討論熱度
            </h3>
            <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-0.5">
              Per-Symbol Heat · 0-100 分
            </div>
          </div>
          <div className="divide-y hairline">
            {Object.entries(data.tickerHeat)
              .sort(([, a], [, b]) => b.heat - a.heat)
              .map(([symbol, info], i) => {
                const color = info.heat >= 70 ? "bg-red-500" : info.heat >= 40 ? "bg-amber-500" : "bg-slate-400";
                return (
                  <div key={symbol} className="px-6 py-3 flex items-center gap-4">
                    <div className="w-16 mono text-sm font-semibold">{symbol}</div>
                    <div className="w-32 text-sm text-slate-600 truncate">{info.name}</div>
                    <div className="flex-1 h-1.5 bg-slate-100 overflow-hidden">
                      <div className={`h-full ${color} transition-all duration-500`} style={{ width: `${info.heat}%` }} />
                    </div>
                    <div className="w-16 text-right num mono text-sm">{info.heat.toFixed(0)}</div>
                    <div className="w-20 text-right num mono text-xs text-slate-400">{info.count} 篇</div>
                  </div>
                );
              })}
          </div>
        </section>
      )}
    </div>
  );
}

function FearGreedGauge({ index, panic, greed }) {
  // 指標位置:0 極度恐慌 (紅) → 50 中性 → 100 極度貪婪 (綠)
  const getLabel = (idx) => {
    if (idx < 25) return { text: "極度恐慌", color: "text-red-700", bg: "bg-red-50", border: "border-red-200" };
    if (idx < 45) return { text: "恐慌", color: "text-red-600", bg: "bg-red-50", border: "border-red-100" };
    if (idx < 55) return { text: "中性", color: "text-slate-600", bg: "bg-slate-50", border: "border-slate-200" };
    if (idx < 75) return { text: "貪婪", color: "text-emerald-600", bg: "bg-emerald-50", border: "border-emerald-100" };
    return { text: "極度貪婪", color: "text-emerald-700", bg: "bg-emerald-50", border: "border-emerald-200" };
  };

  const label = getLabel(index);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
      <div className="md:col-span-1 text-center">
        <div className={`inline-flex items-baseline gap-1 px-4 py-2 border ${label.border} ${label.bg}`}>
          <span className={`text-5xl font-light num mono ${label.color}`}>{index}</span>
          <span className="text-sm text-slate-400 mono">/ 100</span>
        </div>
        <div className={`mt-2 text-sm font-semibold ${label.color}`}>{label.text}</div>
      </div>

      <div className="md:col-span-2 space-y-3">
        <div>
          <div className="flex items-center justify-between text-xs mono uppercase tracking-wider text-slate-400 mb-1.5">
            <span>恐慌 ←</span>
            <span>→ 貪婪</span>
          </div>
          <div className="relative h-3 bg-gradient-to-r from-red-500 via-slate-300 to-emerald-500">
            <div
              className="absolute top-1/2 -translate-y-1/2 w-1 h-5 bg-slate-900 -translate-x-1/2 transition-all duration-500"
              style={{ left: `${index}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-slate-400 mono mt-1">
            <span>0</span>
            <span>25</span>
            <span>50</span>
            <span>75</span>
            <span>100</span>
          </div>
        </div>
        <div className="flex items-center justify-between text-xs mono text-slate-500 pt-2 border-t hairline">
          <span>恐慌詞次數:<strong className="text-red-700">{panic}</strong></span>
          <span>貪婪詞次數:<strong className="text-emerald-700">{greed}</strong></span>
        </div>
      </div>
    </div>
  );
}

function UIPreview() {
  return (
    <div className="border hairline opacity-60 pointer-events-none">
      <div className="bg-slate-50 px-5 py-2 border-b hairline text-xs mono uppercase tracking-wider text-slate-500">
        部署後看起來會像這樣 ↓
      </div>
      <div className="p-6 space-y-4">
        <div className="grid grid-cols-3 gap-4">
          <div className="border hairline p-3">
            <div className="text-[10px] mono uppercase text-slate-400 mb-1">恐慌貪婪指數</div>
            <div className="text-3xl font-light mono num text-slate-300">??</div>
          </div>
          <div className="border hairline p-3 col-span-2">
            <div className="text-[10px] mono uppercase text-slate-400 mb-2">熱議主題</div>
            <div className="space-y-1">
              <div className="h-1 bg-slate-200 w-3/4" />
              <div className="h-1 bg-slate-200 w-1/2" />
              <div className="h-1 bg-slate-200 w-2/5" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
