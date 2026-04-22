import { useState, useEffect, useMemo, useRef } from "react";
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  LineChart, Line, XAxis, YAxis, CartesianGrid
} from "recharts";
import {
  Plus, Trash2, TrendingUp, TrendingDown, Wallet,
  PieChart as PieIcon, Activity, Loader2, X, ExternalLink,
  Sparkles, Newspaper, BarChart3, RefreshCw, MessageCircle, Users,
  Rss, Clock, Server, Cloud, CloudOff, Settings, Mail, LogOut, Check,
  Target, BookOpen, Bell, Gauge, Search, Zap, Sunrise
} from "lucide-react";
import {
  getSyncConfig, saveSyncConfig, clearSyncConfig,
  getClient, signInWithEmail, signOut, getSession, subscribeAuthChanges,
  pullFromCloud, pushHoldings, pushHistory, pullAllFromCloud, pushPerformance, pushJournal
} from "./sync.js";
import PerformanceTab from "./PerformanceTab.jsx";
import JournalTab from "./JournalTab.jsx";
import MacroWidget from "./MacroWidget.jsx";
import TradingViewChart from "./TradingViewChart.jsx";
import SentimentDashboard from "./SentimentDashboard.jsx";
import AlertManager, { AlertBanner } from "./AlertManager.jsx";
import DailyBriefing from "./DailyBriefing.jsx";
import NewsFeed from "./NewsFeed.jsx";
import { analyzeFeed, getSentimentDisplay } from "./sentiment.js";
import { checkAlerts, sendBrowserNotification } from "./alerts.js";
import { fetchAllQuotes } from "./quotes.js";
import { searchStocks, ensureFullLists, getListStatus, TW_BUILTIN, US_BUILTIN } from "./stockSearch.js";

const TW_BUILTIN_COUNT = TW_BUILTIN.length;
const US_BUILTIN_COUNT = US_BUILTIN.length;

const STORAGE_KEY = "portfolio:holdings:v1";
const HISTORY_KEY = "portfolio:history:v1";
const PERFORMANCE_KEY = "portfolio:performance:v1";
const JOURNAL_KEY = "portfolio:journal:v1";
const ANALYSIS_CACHE_KEY = "portfolio:analysis:v1";
const NEWS_CACHE_KEY = "portfolio:news:v1";

// RSS 新聞來源(鉅亨、工商、經濟日報、聯合等)
const RSS_FEEDS = [
  { name: "鉅亨網 · 台股", url: "https://feeds.cnyes.com/v3/tw/tw-stock/headline.xml", market: "TW" },
  { name: "鉅亨網 · 美股", url: "https://feeds.cnyes.com/v3/tw/us-stock/headline.xml", market: "US" },
  { name: "經濟日報", url: "https://money.udn.com/rssfeed/news/1001/5591/5612?ch=money", market: "TW" },
  { name: "工商時報", url: "https://www.chinatimes.com/rss/realtimenews-money.xml", market: "TW" },
  { name: "鉅亨網 · 加密", url: "https://feeds.cnyes.com/v3/tw/crypto/headline.xml", market: "CRYPTO" },
];

// RSS2JSON 公開代理(解 CORS)
const RSS2JSON = "https://api.rss2json.com/v1/api.json?rss_url=";

// 後端爬蟲 API(可選,若使用者有自建後端可填)
const BACKEND_API_KEY = "portfolio:backend_api:v1";

const MARKETS = [
  { id: "TW", label: "台股", currency: "TWD", symbol: "NT$", suffix: ".TW" },
  { id: "US", label: "美股", currency: "USD", symbol: "$", suffix: "" },
  { id: "HK", label: "港股", currency: "HKD", symbol: "HK$", suffix: ".HK" },
  { id: "CRYPTO", label: "加密貨幣", currency: "USD", symbol: "$", suffix: "-USD" },
];

const PALETTE = ["#0f172a", "#475569", "#64748b", "#94a3b8", "#cbd5e1", "#1e293b", "#334155", "#0369a1", "#0891b2", "#059669"];

const fmt = (n, symbol = "") => {
  if (isNaN(n) || n === null) return `${symbol}0.00`;
  return `${symbol}${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const fmtPct = (n) => {
  if (isNaN(n) || n === null) return "0.00%";
  const sign = n >= 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}%`;
};

const getNewsLinks = (holding) => {
  const { symbol, market, name } = holding;
  const m = MARKETS.find(x => x.id === market);
  const yahooSymbol = symbol + (m?.suffix || "");
  const query = encodeURIComponent(`${symbol} ${name}`);
  const symbolOnly = encodeURIComponent(symbol);

  return [
    {
      label: "Google News",
      desc: "最新新聞彙整",
      url: `https://news.google.com/search?q=${query}&hl=zh-TW`,
      icon: <Newspaper className="w-4 h-4" />,
      group: "news"
    },
    {
      label: "Yahoo Finance",
      desc: "股價 · 新聞 · 財報",
      url: `https://finance.yahoo.com/quote/${yahooSymbol}`,
      icon: <BarChart3 className="w-4 h-4" />,
      group: "news"
    },
    {
      label: "TradingView",
      desc: "技術線圖 · 社群觀點",
      url: `https://www.tradingview.com/symbols/${yahooSymbol.replace(".", "-")}/`,
      icon: <Activity className="w-4 h-4" />,
      group: "news"
    },
    ...(market === "TW" ? [{
      label: "Goodinfo 台股",
      desc: "台股基本面資料",
      url: `https://goodinfo.tw/tw/StockInfo/StockDetail.asp?STOCK_ID=${symbol}`,
      icon: <BarChart3 className="w-4 h-4" />,
      group: "news"
    }] : []),
    ...(market === "CRYPTO" ? [{
      label: "CoinGecko",
      desc: "加密貨幣數據",
      url: `https://www.coingecko.com/en/search?query=${symbol}`,
      icon: <BarChart3 className="w-4 h-4" />,
      group: "news"
    }] : []),
    // 社群平台
    {
      label: "Threads(脆)",
      desc: "即時社群討論",
      url: `https://www.threads.net/search?q=${query}`,
      icon: <MessageCircle className="w-4 h-4" />,
      group: "social"
    },
    {
      label: "Stocktwits",
      desc: "即時散戶情緒",
      url: `https://stocktwits.com/symbol/${symbol}`,
      icon: <MessageCircle className="w-4 h-4" />,
      group: "social"
    },
    ...(market === "TW" ? [{
      label: "PTT Stock 板",
      desc: "台股鄉民風向",
      url: `https://www.google.com/search?q=site%3Aptt.cc+Stock+${symbolOnly}+${encodeURIComponent(name)}`,
      icon: <MessageCircle className="w-4 h-4" />,
      group: "social"
    }] : []),
    ...(market === "US" ? [{
      label: "Reddit",
      desc: "r/stocks · r/wallstreetbets",
      url: `https://www.reddit.com/search/?q=${symbolOnly}&sort=new`,
      icon: <MessageCircle className="w-4 h-4" />,
      group: "social"
    }] : []),
    ...(market === "CRYPTO" ? [{
      label: "Reddit",
      desc: "r/cryptocurrency",
      url: `https://www.reddit.com/search/?q=${symbolOnly}&sort=new`,
      icon: <MessageCircle className="w-4 h-4" />,
      group: "social"
    }] : []),
  ];
};

export default function PortfolioTracker() {
  const [activeTab, setActiveTab] = useState("briefing"); // briefing | overview | news | performance | journal | sentiment
  const [holdings, setHoldings] = useState([]);
  const [history, setHistory] = useState([]);
  const [performance, setPerformance] = useState(null);
  const [journal, setJournal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [macroData, setMacroData] = useState({});
  const [triggeredAlerts, setTriggeredAlerts] = useState([]);
  const [alertsDismissed, setAlertsDismissed] = useState(false);
  const [selectedHolding, setSelectedHolding] = useState(null);
  const [form, setForm] = useState({
    symbol: "", name: "", market: "US",
    shares: "", avgCost: "", currentPrice: ""
  });

  // 雲端同步狀態
  const [syncConfig, setSyncConfigState] = useState(null);
  const [session, setSession] = useState(null);
  const [syncStatus, setSyncStatus] = useState("idle");
  const pushTimerRef = useRef(null);
  const perfPushTimerRef = useRef(null);
  const journalPushTimerRef = useRef(null);

  // 股價自動更新
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [quotesLastUpdate, setQuotesLastUpdate] = useState(null);
  const [quotesError, setQuotesError] = useState(null);

  // 自動抓取所有持股的即時價格
  const refreshQuotes = async (showLoading = true) => {
    if (!holdings || holdings.length === 0) return;
    if (showLoading) setQuotesLoading(true);
    setQuotesError(null);
    try {
      const quotes = await fetchAllQuotes(holdings);
      // 更新 holdings 的 currentPrice
      const updated = holdings.map(h => {
        const q = quotes[h.symbol];
        if (q && !isNaN(q.price)) {
          return { ...h, currentPrice: q.price, lastQuoteUpdate: q.timestamp };
        }
        return h;
      });
      const hasChange = updated.some((h, i) => h.currentPrice !== holdings[i].currentPrice);
      if (hasChange) {
        saveHoldings(updated);
      }
      setQuotesLastUpdate(Date.now());
      // 計算抓到的數量
      const fetchedCount = Object.keys(quotes).length;
      if (fetchedCount === 0 && holdings.length > 0) {
        setQuotesError("無法取得任何即時報價,請稍後再試");
      } else if (fetchedCount < holdings.length) {
        setQuotesError(`已更新 ${fetchedCount}/${holdings.length} 檔,部分代號抓取失敗`);
      }
    } catch (e) {
      setQuotesError(`更新失敗:${e.message}`);
    } finally {
      setQuotesLoading(false);
    }
  };

  // 打開 App 時自動抓一次(僅在 holdings 載入後)
  useEffect(() => {
    if (!loading && holdings.length > 0 && !quotesLastUpdate) {
      refreshQuotes(false);
    }
  }, [loading, holdings.length]);

  // App 啟動就預先抓完整股票清單(背景執行,不阻塞)
  useEffect(() => {
    ensureFullLists().catch(() => {});
  }, []);

  // 初次載入:本地資料先顯示,再拉雲端合併
  useEffect(() => {
    (async () => {
      // 1. 本地讀取
      try {
        const res = await window.storage.get(STORAGE_KEY);
        if (res?.value) setHoldings(JSON.parse(res.value));
      } catch (e) {}
      try {
        const res = await window.storage.get(HISTORY_KEY);
        if (res?.value) setHistory(JSON.parse(res.value));
      } catch (e) {}
      try {
        const res = await window.storage.get(PERFORMANCE_KEY);
        if (res?.value) setPerformance(JSON.parse(res.value));
      } catch (e) {}
      try {
        const res = await window.storage.get(JOURNAL_KEY);
        if (res?.value) setJournal(JSON.parse(res.value));
      } catch (e) {}

      // 2. 讀同步設定
      const config = await getSyncConfig();
      if (config) {
        setSyncConfigState(config);
        const s = await getSession(config);
        if (s) {
          setSession(s);
          pullAndMerge(config);
        }
      }

      setLoading(false);
    })();
  }, []);

  // 監聽認證狀態變化
  useEffect(() => {
    if (!syncConfig) return;
    const unsub = subscribeAuthChanges(syncConfig, (event, s) => {
      setSession(s);
      if (event === "SIGNED_IN" && s) {
        // 登入後立即拉雲端
        pullAndMerge(syncConfig);
      }
    });
    return unsub;
  }, [syncConfig]);

  // 網路狀態監聽
  useEffect(() => {
    const onOnline = () => {
      if (session && syncConfig) {
        // 回線立即推送本地未同步的資料
        pushHoldings(syncConfig, holdings).catch(() => {});
        pushHistory(syncConfig, history).catch(() => {});
      }
    };
    const onOffline = () => setSyncStatus("offline");
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [session, syncConfig, holdings, history]);

  // 從雲端拉取並與本地合併(最後更新時間勝出)
  const pullAndMerge = async (config) => {
    setSyncStatus("syncing");
    try {
      const cloud = await pullAllFromCloud(config);
      if (!cloud) {
        setSyncStatus("error");
        return;
      }

      // Holdings
      const localHoldingsTime = await getLocalUpdatedAt(STORAGE_KEY);
      if (cloud.holdings && (!localHoldingsTime ||
          new Date(cloud.holdingsUpdatedAt) > new Date(localHoldingsTime))) {
        setHoldings(cloud.holdings);
        await window.storage.set(STORAGE_KEY, JSON.stringify(cloud.holdings));
        await window.storage.set(STORAGE_KEY + ":updatedAt", cloud.holdingsUpdatedAt);
      }

      // History
      const localHistoryTime = await getLocalUpdatedAt(HISTORY_KEY);
      if (cloud.history && (!localHistoryTime ||
          new Date(cloud.historyUpdatedAt) > new Date(localHistoryTime))) {
        setHistory(cloud.history);
        await window.storage.set(HISTORY_KEY, JSON.stringify(cloud.history));
        await window.storage.set(HISTORY_KEY + ":updatedAt", cloud.historyUpdatedAt);
      }

      // Performance
      const localPerfTime = await getLocalUpdatedAt(PERFORMANCE_KEY);
      if (cloud.performance && (!localPerfTime ||
          new Date(cloud.performanceUpdatedAt) > new Date(localPerfTime))) {
        setPerformance(cloud.performance);
        await window.storage.set(PERFORMANCE_KEY, JSON.stringify(cloud.performance));
        await window.storage.set(PERFORMANCE_KEY + ":updatedAt", cloud.performanceUpdatedAt);
      }

      // Journal
      const localJournalTime = await getLocalUpdatedAt(JOURNAL_KEY);
      if (cloud.journal && (!localJournalTime ||
          new Date(cloud.journalUpdatedAt) > new Date(localJournalTime))) {
        setJournal(cloud.journal);
        await window.storage.set(JOURNAL_KEY, JSON.stringify(cloud.journal));
        await window.storage.set(JOURNAL_KEY + ":updatedAt", cloud.journalUpdatedAt);
      }

      setSyncStatus("synced");
      setTimeout(() => setSyncStatus("idle"), 2000);
    } catch (e) {
      console.error("[Sync] merge failed:", e);
      setSyncStatus("error");
    }
  };

  const getLocalUpdatedAt = async (key) => {
    try {
      const res = await window.storage.get(key + ":updatedAt");
      return res?.value || null;
    } catch {
      return null;
    }
  };

  // 寫本地 + 延遲推雲端(debounce 2 秒)
  const saveHoldings = async (next) => {
    setHoldings(next);
    const now = new Date().toISOString();
    try {
      await window.storage.set(STORAGE_KEY, JSON.stringify(next));
      await window.storage.set(STORAGE_KEY + ":updatedAt", now);
    } catch (e) {}

    // Debounce push
    if (session && syncConfig && navigator.onLine) {
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
      setSyncStatus("syncing");
      pushTimerRef.current = setTimeout(async () => {
        const ok = await pushHoldings(syncConfig, next);
        setSyncStatus(ok ? "synced" : "error");
        if (ok) setTimeout(() => setSyncStatus("idle"), 2000);
      }, 2000);
    }
  };

  const savePerformance = async (next) => {
    setPerformance(next);
    const now = new Date().toISOString();
    try {
      await window.storage.set(PERFORMANCE_KEY, JSON.stringify(next));
      await window.storage.set(PERFORMANCE_KEY + ":updatedAt", now);
    } catch (e) {}

    if (session && syncConfig && navigator.onLine) {
      if (perfPushTimerRef.current) clearTimeout(perfPushTimerRef.current);
      setSyncStatus("syncing");
      perfPushTimerRef.current = setTimeout(async () => {
        const ok = await pushPerformance(syncConfig, next);
        setSyncStatus(ok ? "synced" : "error");
        if (ok) setTimeout(() => setSyncStatus("idle"), 2000);
      }, 2000);
    }
  };

  const saveJournal = async (next) => {
    setJournal(next);
    const now = new Date().toISOString();
    try {
      await window.storage.set(JOURNAL_KEY, JSON.stringify(next));
      await window.storage.set(JOURNAL_KEY + ":updatedAt", now);
    } catch (e) {}

    if (session && syncConfig && navigator.onLine) {
      if (journalPushTimerRef.current) clearTimeout(journalPushTimerRef.current);
      setSyncStatus("syncing");
      journalPushTimerRef.current = setTimeout(async () => {
        const ok = await pushJournal(syncConfig, next);
        setSyncStatus(ok ? "synced" : "error");
        if (ok) setTimeout(() => setSyncStatus("idle"), 2000);
      }, 2000);
    }
  };

  useEffect(() => {
    if (loading || holdings.length === 0) return;
    const totalValue = holdings.reduce((sum, h) => sum + h.shares * h.currentPrice, 0);
    const today = new Date().toISOString().slice(0, 10);
    const now = new Date().toISOString();
    const lastEntry = history[history.length - 1];
    let updated;
    if (lastEntry?.date === today) {
      updated = [...history.slice(0, -1), { date: today, value: totalValue }];
    } else {
      updated = [...history, { date: today, value: totalValue }].slice(-30);
    }
    setHistory(updated);
    window.storage.set(HISTORY_KEY, JSON.stringify(updated)).catch(() => {});
    window.storage.set(HISTORY_KEY + ":updatedAt", now).catch(() => {});

    // 推雲端
    if (session && syncConfig && navigator.onLine) {
      pushHistory(syncConfig, updated).catch(() => {});
    }
  }, [holdings, loading]);

  // 設定更新
  // 監控總體指標變化 → 檢查警示
  useEffect(() => {
    if (!macroData || Object.keys(macroData).length === 0) return;
    (async () => {
      const triggered = await checkAlerts(macroData);
      setTriggeredAlerts(triggered);
      // 若有新觸發且已授權推播,就發通知
      if (triggered.length > 0 && "Notification" in window && Notification.permission === "granted") {
        triggered.forEach(t => {
          const body = `${t.alert.name} · 現值 ${t.context.value?.toFixed(2)}`;
          sendBrowserNotification("警示觸發", body);
        });
      }
    })();
  }, [macroData]);

  const handleSaveConfig = async (config) => {
    await saveSyncConfig(config);
    setSyncConfigState(config);
  };

  const handleDisableSync = async () => {
    if (syncConfig) await signOut(syncConfig);
    await clearSyncConfig();
    setSyncConfigState(null);
    setSession(null);
  };

  const addHolding = () => {
    if (!form.symbol || !form.shares || !form.avgCost || !form.currentPrice) return;
    const next = [...holdings, {
      id: Date.now().toString(),
      symbol: form.symbol.toUpperCase(),
      name: form.name || form.symbol.toUpperCase(),
      market: form.market,
      shares: parseFloat(form.shares),
      avgCost: parseFloat(form.avgCost),
      currentPrice: parseFloat(form.currentPrice),
      addedAt: new Date().toISOString()
    }];
    saveHoldings(next);
    setForm({ symbol: "", name: "", market: "US", shares: "", avgCost: "", currentPrice: "" });
    setShowForm(false);
  };

  const removeHolding = (id) => {
    saveHoldings(holdings.filter(h => h.id !== id));
    if (selectedHolding?.id === id) setSelectedHolding(null);
  };

  const updatePrice = (id, newPrice) => {
    const next = holdings.map(h => h.id === id ? { ...h, currentPrice: parseFloat(newPrice) || 0 } : h);
    saveHoldings(next);
  };

  const stats = useMemo(() => {
    const totalCost = holdings.reduce((s, h) => s + h.shares * h.avgCost, 0);
    const totalValue = holdings.reduce((s, h) => s + h.shares * h.currentPrice, 0);
    const totalPL = totalValue - totalCost;
    const totalPLPct = totalCost > 0 ? (totalPL / totalCost) * 100 : 0;
    return { totalCost, totalValue, totalPL, totalPLPct };
  }, [holdings]);

  const allocationByMarket = useMemo(() => {
    const map = {};
    holdings.forEach(h => {
      const v = h.shares * h.currentPrice;
      map[h.market] = (map[h.market] || 0) + v;
    });
    return Object.entries(map).map(([market, value]) => ({
      name: MARKETS.find(m => m.id === market)?.label || market,
      value: Math.round(value * 100) / 100
    }));
  }, [holdings]);

  const allocationByStock = useMemo(() => {
    return holdings.map(h => ({
      name: h.symbol,
      value: Math.round(h.shares * h.currentPrice * 100) / 100
    })).sort((a, b) => b.value - a.value);
  }, [holdings]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-slate-900" style={{ fontFamily: "'Fraunces', 'Noto Serif TC', serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300;9..144,400;9..144,500;9..144,600;9..144,700&family=JetBrains+Mono:wght@400;500;600&family=Noto+Serif+TC:wght@300;400;500;600;700&display=swap');
        .mono { font-family: 'JetBrains Mono', monospace; font-feature-settings: "tnum"; }
        .num { font-variant-numeric: tabular-nums; }
        .hairline { border-color: #e2e8f0; }
        @keyframes slideIn { from { transform: translateX(100%); } to { transform: translateX(0); } }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        .panel-in { animation: slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1); }
        .overlay-in { animation: fadeIn 0.2s ease; }
      `}</style>

      <header className="border-b hairline">
        <div className="max-w-6xl mx-auto px-6 py-8 flex items-end justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-xs tracking-[0.3em] text-slate-400 uppercase mb-2 mono">Portfolio · 投資組合</div>
            <h1 className="text-3xl md:text-5xl font-light tracking-tight">多市場資產追蹤器</h1>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <SyncBadge status={syncStatus} session={session} syncConfig={syncConfig} />
            <button
              onClick={() => setShowAlerts(true)}
              className="p-2 border hairline hover:bg-slate-50 transition-colors relative"
              aria-label="警示"
            >
              <Bell className="w-4 h-4 text-slate-600" />
              {triggeredAlerts.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center mono">
                  {triggeredAlerts.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="p-2 border hairline hover:bg-slate-50 transition-colors"
              aria-label="設定"
            >
              <Settings className="w-4 h-4 text-slate-600" />
            </button>
          </div>
        </div>
      </header>

      {showAlerts && (
        <div className="fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm"
            onClick={() => setShowAlerts(false)}
            style={{ animation: "fadeIn 0.2s ease" }}
          />
          <aside
            className="absolute right-0 top-0 h-full w-full md:w-[520px] bg-white overflow-y-auto border-l hairline"
            style={{ animation: "slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1)" }}
          >
            <div className="sticky top-0 bg-white border-b hairline px-6 py-5 flex items-start justify-between z-10">
              <div>
                <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-1">Alerts</div>
                <h2 className="text-2xl font-light tracking-tight">警示</h2>
              </div>
              <button onClick={() => setShowAlerts(false)} className="p-2 hover:bg-slate-100 -mr-2">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="px-6 py-6">
              <AlertManager onClose={() => setShowAlerts(false)} />
            </div>
          </aside>
        </div>
      )}

      {showSettings && (
        <SettingsPanel
          config={syncConfig}
          session={session}
          onSaveConfig={handleSaveConfig}
          onDisable={handleDisableSync}
          onClose={() => setShowSettings(false)}
          onPullNow={() => syncConfig && pullAndMerge(syncConfig)}
          syncStatus={syncStatus}
        />
      )}

      <main className="max-w-6xl mx-auto px-6 py-6">
        {/* 主分頁導覽 */}
        <nav className="flex border-b hairline mb-8 -mx-6 px-6 overflow-x-auto">
          <MainTab active={activeTab === "briefing"} onClick={() => setActiveTab("briefing")} icon={<Sunrise className="w-4 h-4" />}>
            晨報
          </MainTab>
          <MainTab active={activeTab === "overview"} onClick={() => setActiveTab("overview")} icon={<Wallet className="w-4 h-4" />}>
            資產總覽
          </MainTab>
          <MainTab active={activeTab === "news"} onClick={() => setActiveTab("news")} icon={<Newspaper className="w-4 h-4" />}>
            即時新聞
          </MainTab>
          <MainTab active={activeTab === "performance"} onClick={() => setActiveTab("performance")} icon={<Target className="w-4 h-4" />}>
            績效追蹤
          </MainTab>
          <MainTab active={activeTab === "journal"} onClick={() => setActiveTab("journal")} icon={<BookOpen className="w-4 h-4" />}>
            交易日誌
          </MainTab>
          <MainTab active={activeTab === "sentiment"} onClick={() => setActiveTab("sentiment")} icon={<Gauge className="w-4 h-4" />}>
            市場情緒
          </MainTab>
        </nav>

        {activeTab === "briefing" && (
          <DailyBriefing holdings={holdings} macroData={macroData} />
        )}

        {activeTab === "news" && (
          <NewsFeed holdings={holdings} />
        )}

        {activeTab === "performance" && (
          <PerformanceTab
            performance={performance}
            onChange={savePerformance}
            holdings={holdings}
            valueHistory={history}
          />
        )}

        {activeTab === "journal" && (
          <JournalTab
            journal={journal}
            onChange={saveJournal}
            holdings={holdings}
          />
        )}

        {activeTab === "sentiment" && (
          <SentimentDashboard holdings={holdings} />
        )}

        {activeTab === "overview" && (
        <>
        {triggeredAlerts.length > 0 && !alertsDismissed && (
          <AlertBanner triggered={triggeredAlerts} onDismiss={() => setAlertsDismissed(true)} />
        )}
        <MacroWidget onDataUpdate={setMacroData} />
        <section className="grid grid-cols-2 md:grid-cols-4 gap-px bg-slate-200 border hairline mb-12">
          <StatCard label="總市值" value={fmt(stats.totalValue, "$")} icon={<Wallet className="w-4 h-4" />} />
          <StatCard label="總成本" value={fmt(stats.totalCost, "$")} muted />
          <StatCard
            label="總損益"
            value={fmt(stats.totalPL, "$")}
            accent={stats.totalPL >= 0 ? "up" : "down"}
            icon={stats.totalPL >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
          />
          <StatCard
            label="報酬率"
            value={fmtPct(stats.totalPLPct)}
            accent={stats.totalPLPct >= 0 ? "up" : "down"}
          />
        </section>

        <section className="mb-16">
          <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
            <h2 className="text-2xl font-light tracking-tight flex items-baseline gap-3">
              持股明細
              <span className="text-xs text-slate-400 mono uppercase tracking-widest">{holdings.length} positions</span>
            </h2>
            <div className="flex items-center gap-2">
              {holdings.length > 0 && (
                <button
                  onClick={() => refreshQuotes(true)}
                  disabled={quotesLoading}
                  className="inline-flex items-center gap-2 px-3 py-2 border hairline text-sm hover:bg-slate-50 disabled:opacity-50"
                  title={quotesLastUpdate ? `最後更新 ${new Date(quotesLastUpdate).toLocaleTimeString("zh-TW")}` : ""}
                >
                  {quotesLoading
                    ? <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
                    : <Zap className="w-4 h-4 text-slate-500" />
                  }
                  <span className="hidden sm:inline">更新報價</span>
                </button>
              )}
              <button
                onClick={() => setShowForm(!showForm)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm hover:bg-slate-700 transition-colors"
              >
                <Plus className="w-4 h-4" /> 新增持股
              </button>
            </div>
          </div>

          {quotesError && (
            <div className="mb-4 border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
              ⚠️ {quotesError}
            </div>
          )}
          {quotesLastUpdate && !quotesError && (
            <div className="mb-4 text-[11px] text-slate-400 mono uppercase tracking-wider flex items-center gap-1">
              <Clock className="w-3 h-3" /> 報價更新於 {new Date(quotesLastUpdate).toLocaleTimeString("zh-TW")} · 台股約 15 分鐘延遲
            </div>
          )}

          {showForm && (
            <StockSearchForm
              onAdd={(payload) => {
                const next = [...holdings, {
                  id: Date.now().toString(),
                  ...payload,
                  addedAt: new Date().toISOString()
                }];
                saveHoldings(next);
                setShowForm(false);
                // 加入後立即拉最新價
                setTimeout(() => refreshQuotes(true), 100);
              }}
              onCancel={() => setShowForm(false)}
            />
          )}

          {holdings.length === 0 ? (
            <div className="border hairline py-16 text-center text-slate-400">
              <Wallet className="w-10 h-10 mx-auto mb-3 opacity-30" strokeWidth={1} />
              <div className="text-sm">尚未新增任何持股</div>
              <div className="text-xs mt-1 mono uppercase tracking-wider">Click "新增持股" to begin</div>
            </div>
          ) : (
            <div className="border hairline overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b hairline">
                  <tr className="text-xs uppercase tracking-wider text-slate-500 mono">
                    <th className="px-4 py-3 text-left">代號</th>
                    <th className="px-4 py-3 text-left">名稱</th>
                    <th className="px-4 py-3 text-left">市場</th>
                    <th className="px-4 py-3 text-right">股數</th>
                    <th className="px-4 py-3 text-right">均價</th>
                    <th className="px-4 py-3 text-right">現價</th>
                    <th className="px-4 py-3 text-right">市值</th>
                    <th className="px-4 py-3 text-right">損益</th>
                    <th className="px-4 py-3 text-right">報酬</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {holdings.map(h => {
                    const value = h.shares * h.currentPrice;
                    const cost = h.shares * h.avgCost;
                    const pl = value - cost;
                    const plPct = cost > 0 ? (pl / cost) * 100 : 0;
                    const up = pl >= 0;
                    return (
                      <tr
                        key={h.id}
                        onClick={() => setSelectedHolding(h)}
                        className="border-b hairline last:border-0 hover:bg-slate-50 cursor-pointer group"
                      >
                        <td className="px-4 py-3 font-semibold mono">
                          <div className="flex items-center gap-2">
                            {h.symbol}
                            <Sparkles className="w-3 h-3 text-slate-300 group-hover:text-slate-900 transition-colors" />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{h.name}</td>
                        <td className="px-4 py-3">
                          <span className="text-xs px-2 py-0.5 border hairline mono uppercase tracking-wide">
                            {MARKETS.find(m => m.id === h.market)?.label || h.market}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right num mono">{h.shares.toLocaleString()}</td>
                        <td className="px-4 py-3 text-right num mono text-slate-600">{fmt(h.avgCost)}</td>
                        <td className="px-4 py-3 text-right" onClick={e => e.stopPropagation()}>
                          <input
                            type="number"
                            value={h.currentPrice}
                            onChange={e => updatePrice(h.id, e.target.value)}
                            className="w-24 text-right border-b border-dashed hairline bg-transparent focus:outline-none focus:border-slate-900 num mono py-1"
                          />
                        </td>
                        <td className="px-4 py-3 text-right num mono font-medium">{fmt(value)}</td>
                        <td className={`px-4 py-3 text-right num mono font-medium ${up ? "text-emerald-700" : "text-red-700"}`}>
                          {up ? "+" : ""}{fmt(pl)}
                        </td>
                        <td className={`px-4 py-3 text-right num mono font-medium ${up ? "text-emerald-700" : "text-red-700"}`}>
                          {fmtPct(plPct)}
                        </td>
                        <td className="px-4 py-3 text-right" onClick={e => e.stopPropagation()}>
                          <button
                            onClick={() => removeHolding(h.id)}
                            className="text-slate-400 hover:text-red-600 transition-colors"
                            aria-label="刪除"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="bg-slate-50 border-t hairline px-4 py-2 text-xs text-slate-400 mono uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="w-3 h-3" />
                點擊任一持股 · 查看 AI 分析與即時新聞
              </div>
            </div>
          )}
        </section>

        {holdings.length > 0 && (
          <>
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-px bg-slate-200 border hairline mb-12">
              <ChartCard title="市場配置" subtitle="Allocation by Market" icon={<PieIcon className="w-4 h-4" />}>
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={allocationByMarket} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={95} innerRadius={55} paddingAngle={2}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                      {allocationByMarket.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v) => fmt(v, "$")} />
                  </PieChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="個股配置" subtitle="Allocation by Position" icon={<PieIcon className="w-4 h-4" />}>
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={allocationByStock} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={95} innerRadius={55} paddingAngle={2}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                      {allocationByStock.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v) => fmt(v, "$")} />
                  </PieChart>
                </ResponsiveContainer>
              </ChartCard>
            </section>

            {history.length > 1 && (
              <section className="border hairline mb-12">
                <div className="px-6 pt-6 pb-2">
                  <h3 className="text-lg font-light tracking-tight flex items-center gap-2">
                    <Activity className="w-4 h-4 text-slate-400" />市值走勢
                  </h3>
                  <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-0.5">Total Value Trend · Last {history.length} days</div>
                </div>
                <div className="p-6 pt-2">
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={history} margin={{ top: 10, right: 10, bottom: 0, left: 10 }}>
                      <CartesianGrid strokeDasharray="2 4" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fontFamily: "JetBrains Mono", fill: "#64748b" }} axisLine={{ stroke: "#e2e8f0" }} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fontFamily: "JetBrains Mono", fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                      <Tooltip formatter={(v) => fmt(v, "$")} contentStyle={{ border: "1px solid #e2e8f0", borderRadius: 0, fontFamily: "JetBrains Mono", fontSize: 12 }} />
                      <Line type="monotone" dataKey="value" stroke="#0f172a" strokeWidth={2} dot={{ r: 3, fill: "#0f172a" }} activeDot={{ r: 5 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}

            <section className="border hairline">
              <div className="px-6 py-6 border-b hairline">
                <h3 className="text-lg font-light tracking-tight">資產配置分析</h3>
                <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-0.5">Allocation Analysis</div>
              </div>
              <div className="divide-y hairline">
                {allocationByMarket.map((item, i) => {
                  const pct = (item.value / stats.totalValue) * 100;
                  return (
                    <div key={item.name} className="px-6 py-4 flex items-center gap-4">
                      <div className="w-24 text-sm">{item.name}</div>
                      <div className="flex-1 h-1.5 bg-slate-100 overflow-hidden">
                        <div className="h-full transition-all duration-500" style={{ width: `${pct}%`, background: PALETTE[i % PALETTE.length] }} />
                      </div>
                      <div className="w-24 text-right num mono text-sm">{fmt(item.value)}</div>
                      <div className="w-16 text-right num mono text-sm text-slate-500">{pct.toFixed(1)}%</div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        </>
        )}

        <footer className="mt-16 pt-8 border-t hairline text-xs text-slate-400 mono uppercase tracking-wider flex items-center justify-between">
          <span>Data stored locally · 資料已持久化儲存</span>
          <span>Portfolio Tracker v5</span>
        </footer>
      </main>

      {selectedHolding && (
        <DetailPanel
          holding={selectedHolding}
          onClose={() => setSelectedHolding(null)}
        />
      )}
    </div>
  );
}

function DetailPanel({ holding, onClose }) {
  const [tab, setTab] = useState("ai");
  const [analysis, setAnalysis] = useState(null);
  const [loadingAI, setLoadingAI] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [feedItems, setFeedItems] = useState(null);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [feedError, setFeedError] = useState(null);
  const [backendApi, setBackendApi] = useState("");
  const [backendData, setBackendData] = useState(null);
  const [loadingBackend, setLoadingBackend] = useState(false);
  const [backendError, setBackendError] = useState(null);

  // 載入使用者設定的後端 API URL
  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get(BACKEND_API_KEY);
        if (res?.value) setBackendApi(res.value);
      } catch (e) {}
    })();
  }, []);

  const value = holding.shares * holding.currentPrice;
  const cost = holding.shares * holding.avgCost;
  const pl = value - cost;
  const plPct = cost > 0 ? (pl / cost) * 100 : 0;
  const up = pl >= 0;
  const marketInfo = MARKETS.find(m => m.id === holding.market);
  const newsLinks = getNewsLinks(holding);

  const fetchAnalysis = async (forceRefresh = false) => {
    const cacheKey = `${ANALYSIS_CACHE_KEY}:${holding.id}`;

    if (!forceRefresh) {
      try {
        const cached = await window.storage.get(cacheKey);
        if (cached?.value) {
          const parsed = JSON.parse(cached.value);
          const age = Date.now() - parsed.timestamp;
          if (age < 60 * 60 * 1000) {
            setAnalysis(parsed);
            return;
          }
        }
      } catch (e) {}
    }

    setLoadingAI(true);
    setAiError(null);

    try {
      const prompt = `請針對以下股票做一份簡潔的即時分析報告(繁體中文),格式請嚴格回傳 JSON,不要加任何 markdown 反引號或前後說明文字:

股票: ${holding.symbol} (${holding.name})
市場: ${marketInfo?.label}

請回傳以下 JSON 結構:
{
  "summary": "用 2-3 句話說明這檔股票近期的市場焦點與關注重點",
  "catalysts": ["近期催化因素1", "催化因素2", "催化因素3"],
  "risks": ["主要風險1", "主要風險2"],
  "sentiment": "bullish | neutral | bearish",
  "sentimentReason": "用一句話說明整體市場情緒原因",
  "socialSentiment": {
    "retailMood": "散戶整體氛圍(一句話,例如:FOMO追高 / 觀望分歧 / 恐慌殺出 / 長抱信仰)",
    "commonBullViews": ["散戶看多常見論點1", "論點2"],
    "commonBearViews": ["散戶看空常見論點1", "論點2"],
    "hotTopics": ["近期社群熱議話題1", "話題2", "話題3"]
  }
}

socialSentiment 欄位請根據你對這檔股票長期以來散戶社群(如 Threads 脆、PTT 股板、Reddit r/stocks、Stocktwits、雪球等)常見的討論方向去推測,不要捏造具體貼文內容或人名。這是「合理推測」而非即時爬取的真實貼文。

請根據你對此公司的了解提供內容,但不要捏造具體的股價數字、財報數字或新聞日期。`;

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          messages: [{ role: "user", content: prompt }]
        })
      });

      const data = await response.json();
      const text = data.content
        ?.filter(b => b.type === "text")
        .map(b => b.text)
        .join("\n")
        .replace(/```json|```/g, "")
        .trim();

      const parsed = JSON.parse(text);
      const result = { ...parsed, timestamp: Date.now() };
      setAnalysis(result);

      try {
        await window.storage.set(cacheKey, JSON.stringify(result));
      } catch (e) {}
    } catch (e) {
      setAiError("AI 分析暫時無法取得,請稍後再試");
      console.error(e);
    } finally {
      setLoadingAI(false);
    }
  };

  useEffect(() => {
    if (tab === "ai" && !analysis && !loadingAI) {
      fetchAnalysis();
    }
    if (tab === "feed" && !feedItems && !loadingFeed) {
      fetchFeed();
    }
    if (tab === "backend" && backendApi && !backendData && !loadingBackend) {
      fetchBackend();
    }
  }, [tab]);

  // 抓 RSS 新聞並用股票關鍵字過濾
  const fetchFeed = async (forceRefresh = false) => {
    const cacheKey = `${NEWS_CACHE_KEY}:${holding.id}`;

    if (!forceRefresh) {
      try {
        const cached = await window.storage.get(cacheKey);
        if (cached?.value) {
          const parsed = JSON.parse(cached.value);
          const age = Date.now() - parsed.timestamp;
          if (age < 15 * 60 * 1000) { // 15 分鐘快取
            setFeedItems(parsed.items);
            return;
          }
        }
      } catch (e) {}
    }

    setLoadingFeed(true);
    setFeedError(null);

    try {
      // 依照持股市場挑選相關 RSS 來源
      const relevantFeeds = RSS_FEEDS.filter(f =>
        f.market === holding.market || f.market === "TW" // 台灣的財經媒體也會報美股
      );

      const results = await Promise.allSettled(
        relevantFeeds.map(async feed => {
          const res = await fetch(`${RSS2JSON}${encodeURIComponent(feed.url)}`);
          const data = await res.json();
          return (data.items || []).map(item => ({
            title: item.title,
            link: item.link,
            pubDate: item.pubDate,
            source: feed.name,
            description: (item.description || "").replace(/<[^>]*>/g, "").slice(0, 120)
          }));
        })
      );

      const allItems = results
        .filter(r => r.status === "fulfilled")
        .flatMap(r => r.value);

      // 關鍵字過濾:代號 或 公司名稱
      const keywords = [
        holding.symbol,
        holding.name,
        ...(holding.name?.length > 2 ? [holding.name.slice(0, 2)] : [])
      ].filter(Boolean).map(k => k.toLowerCase());

      const filtered = allItems.filter(item => {
        const text = `${item.title} ${item.description}`.toLowerCase();
        return keywords.some(k => text.includes(k));
      });

      // 按時間排序
      filtered.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));

      const topItems = filtered.slice(0, 20);
      setFeedItems(topItems);

      try {
        await window.storage.set(cacheKey, JSON.stringify({
          items: topItems,
          timestamp: Date.now()
        }));
      } catch (e) {}
    } catch (e) {
      setFeedError("RSS 新聞載入失敗,可能是 rss2json 服務暫時不可用");
      console.error(e);
    } finally {
      setLoadingFeed(false);
    }
  };

  // 呼叫自建後端 API
  const fetchBackend = async () => {
    if (!backendApi) return;
    setLoadingBackend(true);
    setBackendError(null);
    try {
      const url = `${backendApi.replace(/\/$/, "")}/api/news?symbol=${encodeURIComponent(holding.symbol)}&market=${holding.market}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setBackendData(data);
    } catch (e) {
      setBackendError(`無法連線後端 API: ${e.message}`);
    } finally {
      setLoadingBackend(false);
    }
  };

  const saveBackendApi = async (url) => {
    setBackendApi(url);
    try { await window.storage.set(BACKEND_API_KEY, url); } catch (e) {}
  };

  return (
    <>
      <div
        className="fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-40 overlay-in"
        onClick={onClose}
      />
      <aside className="fixed right-0 top-0 h-full w-full md:w-[560px] bg-white z-50 panel-in overflow-y-auto border-l hairline">
        <div className="sticky top-0 bg-white border-b hairline z-10">
          <div className="px-6 py-5 flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs px-2 py-0.5 border hairline mono uppercase tracking-wide">
                  {marketInfo?.label}
                </span>
                <span className="text-xs text-slate-400 mono uppercase tracking-wider">
                  {holding.symbol}
                </span>
              </div>
              <h2 className="text-2xl font-light tracking-tight">{holding.name}</h2>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-slate-100 transition-colors -mr-2"
              aria-label="關閉"
            >
              <X className="w-5 h-5 text-slate-500" />
            </button>
          </div>

          <div className="grid grid-cols-3 border-t hairline">
            <div className="px-6 py-4 border-r hairline">
              <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-1">市值</div>
              <div className="text-lg num mono">{fmt(value, "$")}</div>
            </div>
            <div className="px-6 py-4 border-r hairline">
              <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-1">損益</div>
              <div className={`text-lg num mono ${up ? "text-emerald-700" : "text-red-700"}`}>
                {up ? "+" : ""}{fmt(pl)}
              </div>
            </div>
            <div className="px-6 py-4">
              <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-1">報酬</div>
              <div className={`text-lg num mono ${up ? "text-emerald-700" : "text-red-700"}`}>
                {fmtPct(plPct)}
              </div>
            </div>
          </div>

          <div className="flex border-t hairline overflow-x-auto">
            <TabButton active={tab === "ai"} onClick={() => setTab("ai")} icon={<Sparkles className="w-3.5 h-3.5" />}>
              AI 分析
            </TabButton>
            <TabButton active={tab === "chart"} onClick={() => setTab("chart")} icon={<BarChart3 className="w-3.5 h-3.5" />}>
              K 線
            </TabButton>
            <TabButton active={tab === "feed"} onClick={() => setTab("feed")} icon={<Rss className="w-3.5 h-3.5" />}>
              RSS 新聞
            </TabButton>
            <TabButton active={tab === "news"} onClick={() => setTab("news")} icon={<Newspaper className="w-3.5 h-3.5" />}>
              外部連結
            </TabButton>
            <TabButton active={tab === "backend"} onClick={() => setTab("backend")} icon={<Server className="w-3.5 h-3.5" />}>
              後端爬蟲
            </TabButton>
          </div>
        </div>

        <div className="px-6 py-6">
          {tab === "ai" && (
            <AITab
              loading={loadingAI}
              error={aiError}
              analysis={analysis}
              onRefresh={() => fetchAnalysis(true)}
            />
          )}
          {tab === "chart" && (
            <TradingViewChart holding={holding} />
          )}
          {tab === "feed" && (
            <FeedTab
              loading={loadingFeed}
              error={feedError}
              items={feedItems}
              onRefresh={() => fetchFeed(true)}
              holding={holding}
            />
          )}
          {tab === "news" && (
            <NewsTab holding={holding} links={newsLinks} />
          )}
          {tab === "backend" && (
            <BackendTab
              apiUrl={backendApi}
              onSaveUrl={saveBackendApi}
              loading={loadingBackend}
              error={backendError}
              data={backendData}
              onRefresh={fetchBackend}
            />
          )}
        </div>
      </aside>
    </>
  );
}

function TabButton({ active, onClick, icon, children }) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 px-6 py-3 text-sm flex items-center justify-center gap-2 border-b-2 transition-colors ${
        active ? "border-slate-900 text-slate-900" : "border-transparent text-slate-400 hover:text-slate-600"
      }`}
    >
      {icon} {children}
    </button>
  );
}

function AITab({ loading, error, analysis, onRefresh }) {
  if (loading) {
    return (
      <div className="py-20 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto mb-3" />
        <div className="text-sm text-slate-500">AI 分析生成中...</div>
        <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-1">Analyzing...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-10 text-center">
        <div className="text-sm text-red-600 mb-3">{error}</div>
        <button onClick={onRefresh} className="text-xs mono uppercase tracking-wider text-slate-600 hover:text-slate-900 inline-flex items-center gap-1">
          <RefreshCw className="w-3 h-3" /> 重試
        </button>
      </div>
    );
  }

  if (!analysis) return null;

  const sentimentColor = {
    bullish: "text-emerald-700 bg-emerald-50 border-emerald-200",
    bearish: "text-red-700 bg-red-50 border-red-200",
    neutral: "text-slate-700 bg-slate-50 border-slate-200"
  }[analysis.sentiment] || "text-slate-700 bg-slate-50";

  const sentimentLabel = {
    bullish: "偏多",
    bearish: "偏空",
    neutral: "中性"
  }[analysis.sentiment] || "中性";

  const updatedAt = new Date(analysis.timestamp).toLocaleTimeString("zh-TW");

  return (
    <div className="space-y-6">
      <div className={`border p-4 ${sentimentColor}`}>
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs uppercase tracking-wider mono">市場情緒</div>
          <div className="text-xs font-semibold mono uppercase">{sentimentLabel}</div>
        </div>
        <div className="text-sm leading-relaxed">{analysis.sentimentReason}</div>
      </div>

      <div>
        <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-2">近期焦點</div>
        <p className="text-sm leading-relaxed text-slate-700">{analysis.summary}</p>
      </div>

      {analysis.catalysts?.length > 0 && (
        <div>
          <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-3 flex items-center gap-1">
            <TrendingUp className="w-3 h-3" /> 催化因素
          </div>
          <ul className="space-y-2">
            {analysis.catalysts.map((c, i) => (
              <li key={i} className="text-sm text-slate-700 flex gap-3 leading-relaxed">
                <span className="text-emerald-600 mono text-xs mt-1">+</span>
                <span className="flex-1">{c}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {analysis.risks?.length > 0 && (
        <div>
          <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-3 flex items-center gap-1">
            <TrendingDown className="w-3 h-3" /> 風險提醒
          </div>
          <ul className="space-y-2">
            {analysis.risks.map((r, i) => (
              <li key={i} className="text-sm text-slate-700 flex gap-3 leading-relaxed">
                <span className="text-red-600 mono text-xs mt-1">-</span>
                <span className="flex-1">{r}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {analysis.socialSentiment && (
        <div className="border hairline">
          <div className="px-4 py-3 bg-slate-50 border-b hairline flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-xs uppercase tracking-wider text-slate-600 mono font-semibold">社群情境推測</span>
            </div>
            <span className="text-[10px] text-slate-400 mono uppercase tracking-wider">Simulated</span>
          </div>

          <div className="p-4 space-y-4">
            {analysis.socialSentiment.retailMood && (
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400 mono mb-1.5">散戶氛圍</div>
                <div className="text-sm text-slate-800 italic leading-relaxed">
                  「{analysis.socialSentiment.retailMood}」
                </div>
              </div>
            )}

            {analysis.socialSentiment.hotTopics?.length > 0 && (
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400 mono mb-2">熱議話題</div>
                <div className="flex flex-wrap gap-1.5">
                  {analysis.socialSentiment.hotTopics.map((t, i) => (
                    <span key={i} className="text-xs px-2 py-1 border hairline bg-white text-slate-700">
                      #{t}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              {analysis.socialSentiment.commonBullViews?.length > 0 && (
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-emerald-700 mono mb-2 flex items-center gap-1">
                    <MessageCircle className="w-3 h-3" /> 看多聲浪
                  </div>
                  <ul className="space-y-1.5">
                    {analysis.socialSentiment.commonBullViews.map((v, i) => (
                      <li key={i} className="text-xs text-slate-600 leading-relaxed border-l-2 border-emerald-200 pl-2">
                        {v}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.socialSentiment.commonBearViews?.length > 0 && (
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-red-700 mono mb-2 flex items-center gap-1">
                    <MessageCircle className="w-3 h-3" /> 看空聲浪
                  </div>
                  <ul className="space-y-1.5">
                    {analysis.socialSentiment.commonBearViews.map((v, i) => (
                      <li key={i} className="text-xs text-slate-600 leading-relaxed border-l-2 border-red-200 pl-2">
                        {v}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="text-[11px] text-slate-400 leading-relaxed pt-2 border-t hairline">
              ※ 以上為 AI 根據此股票長期社群討論模式的「合理推測」,非即時爬取的真實貼文。若要看真實即時討論,請切換至「即時新聞」分頁查看 Threads / PTT 等外部連結。
            </div>
          </div>
        </div>
      )}

      <div className="pt-4 border-t hairline flex items-center justify-between text-xs mono uppercase tracking-wider text-slate-400">
        <span>Updated {updatedAt}</span>
        <button onClick={onRefresh} className="inline-flex items-center gap-1 hover:text-slate-900 transition-colors">
          <RefreshCw className="w-3 h-3" /> 重新分析
        </button>
      </div>

      <div className="text-xs text-slate-400 leading-relaxed pt-2">
        ※ AI 分析僅供參考,不構成投資建議。實際決策前請搭配即時新聞與專業資訊來源。
      </div>
    </div>
  );
}

function NewsTab({ holding, links }) {
  const newsLinks = links.filter(l => l.group === "news");
  const socialLinks = links.filter(l => l.group === "social");

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-2">即時資訊來源</div>
        <p className="text-sm text-slate-600 leading-relaxed">
          點擊連結於新分頁開啟,查看 <strong className="font-semibold">{holding.symbol} {holding.name}</strong> 的最新新聞與社群討論風向。
        </p>
      </div>

      <div>
        <div className="text-xs uppercase tracking-wider text-slate-500 mono mb-2 flex items-center gap-1.5">
          <Newspaper className="w-3 h-3" /> 財經新聞 · 數據
        </div>
        <div className="border hairline divide-y">
          {newsLinks.map((link, i) => (
            <LinkRow key={i} link={link} />
          ))}
        </div>
      </div>

      <div>
        <div className="text-xs uppercase tracking-wider text-slate-500 mono mb-2 flex items-center gap-1.5">
          <MessageCircle className="w-3 h-3" /> 社群風向 · 即時討論
        </div>
        <div className="border hairline divide-y">
          {socialLinks.map((link, i) => (
            <LinkRow key={i} link={link} />
          ))}
        </div>
        <div className="text-[11px] text-slate-400 leading-relaxed mt-2 px-1">
          ※ 這些連結會帶你跳轉到各平台的真實即時貼文。由於瀏覽器安全限制,無法直接在網頁內顯示內容。
        </div>
      </div>

      <div className="bg-slate-50 border hairline p-4">
        <div className="text-xs uppercase tracking-wider text-slate-500 mono mb-2 flex items-center gap-1">
          <Sparkles className="w-3 h-3" /> 搭配建議
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          先看「AI 分析」快速掌握情境與散戶常見觀點,再到 Google News 驗證新聞,最後到 Threads / PTT / Stocktwits 看即時鄉民風向。
        </p>
      </div>
    </div>
  );
}

function LinkRow({ link }) {
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50 transition-colors group"
    >
      <div className="w-9 h-9 border hairline flex items-center justify-center text-slate-600 group-hover:border-slate-900 group-hover:text-slate-900 transition-colors">
        {link.icon}
      </div>
      <div className="flex-1">
        <div className="text-sm font-medium">{link.label}</div>
        <div className="text-xs text-slate-500 mono uppercase tracking-wider mt-0.5">{link.desc}</div>
      </div>
      <ExternalLink className="w-4 h-4 text-slate-300 group-hover:text-slate-900 transition-colors" />
    </a>
  );
}

function StatCard({ label, value, icon, accent, muted }) {
  const color = accent === "up" ? "text-emerald-700" : accent === "down" ? "text-red-700" : muted ? "text-slate-500" : "text-slate-900";
  return (
    <div className="bg-white px-6 py-6">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400 mono mb-3">
        {icon} {label}
      </div>
      <div className={`text-2xl md:text-3xl font-light num mono ${color}`}>{value}</div>
    </div>
  );
}

function ChartCard({ title, subtitle, icon, children }) {
  return (
    <div className="bg-white">
      <div className="px-6 pt-6 pb-2 flex items-center gap-2">
        <span className="text-slate-400">{icon}</span>
        <div>
          <h3 className="text-lg font-light tracking-tight">{title}</h3>
          <div className="text-xs text-slate-400 mono uppercase tracking-wider">{subtitle}</div>
        </div>
      </div>
      <div className="p-2">{children}</div>
    </div>
  );
}

function Input({ label, value, onChange, placeholder, type = "text" }) {
  return (
    <div>
      <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
      />
    </div>
  );
}

function FeedTab({ loading, error, items, onRefresh, holding }) {
  if (loading) {
    return (
      <div className="py-20 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto mb-3" />
        <div className="text-sm text-slate-500">正在抓取 RSS 新聞...</div>
        <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-1">Fetching feeds...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-10 text-center">
        <div className="text-sm text-red-600 mb-3">{error}</div>
        <button onClick={onRefresh} className="text-xs mono uppercase tracking-wider text-slate-600 hover:text-slate-900 inline-flex items-center gap-1">
          <RefreshCw className="w-3 h-3" /> 重試
        </button>
      </div>
    );
  }

  // 分析情緒
  const analysis = analyzeFeed(items || []);
  const overallDisplay = getSentimentDisplay(analysis.overall);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-1">
            Aggregated Feed · {items?.length || 0} items
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            自動抓取鉅亨網、工商時報、經濟日報等 RSS,以「{holding.symbol} / {holding.name}」為關鍵字過濾。
          </p>
        </div>
        <button
          onClick={onRefresh}
          className="shrink-0 text-xs mono uppercase tracking-wider text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 border hairline px-2 py-1"
        >
          <RefreshCw className="w-3 h-3" /> 重抓
        </button>
      </div>

      {/* 多空風向計 */}
      {analysis.total > 0 && (
        <div className={`border p-4 ${overallDisplay.bg} ${overallDisplay.border}`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${overallDisplay.dot}`} />
              <span className={`text-xs uppercase tracking-wider mono font-semibold ${overallDisplay.color}`}>
                多空風向計
              </span>
            </div>
            <span className={`text-xs mono font-semibold ${overallDisplay.color}`}>
              整體 · {overallDisplay.label}
            </span>
          </div>

          {/* 比例條 */}
          <div className="flex h-2 overflow-hidden mb-2 bg-white border hairline">
            <div
              className="bg-emerald-500 transition-all"
              style={{ width: `${analysis.bullishPct}%` }}
              title={`利多 ${analysis.bullish}`}
            />
            <div
              className="bg-slate-300 transition-all"
              style={{ width: `${analysis.neutralPct}%` }}
              title={`中立 ${analysis.neutral}`}
            />
            <div
              className="bg-red-500 transition-all"
              style={{ width: `${analysis.bearishPct}%` }}
              title={`利空 ${analysis.bearish}`}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] mono">
            <span className="text-emerald-700">利多 {analysis.bullish} ({analysis.bullishPct.toFixed(0)}%)</span>
            <span className="text-slate-500">中立 {analysis.neutral} ({analysis.neutralPct.toFixed(0)}%)</span>
            <span className="text-red-700">利空 {analysis.bearish} ({analysis.bearishPct.toFixed(0)}%)</span>
          </div>

          <div className="text-[11px] text-slate-500 leading-relaxed mt-3 pt-3 border-t hairline">
            ※ 基於中文財經關鍵字詞典分類,僅供參考。單則標題可能被誤判,請以整體比例為準。
          </div>
        </div>
      )}

      {!items || items.length === 0 ? (
        <div className="border hairline py-12 text-center text-slate-400">
          <Rss className="w-8 h-8 mx-auto mb-2 opacity-30" strokeWidth={1} />
          <div className="text-sm">目前沒有相關新聞</div>
          <div className="text-xs mt-1 mono uppercase tracking-wider">
            試試到「外部連結」分頁用 Google News 搜尋
          </div>
        </div>
      ) : (
        <div className="border hairline divide-y">
          {analysis.items.map((item, i) => {
            const disp = getSentimentDisplay(item.sentiment);
            return (
              <a
                key={i}
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="block px-4 py-3 hover:bg-slate-50 transition-colors group"
              >
                <div className="flex items-start justify-between gap-3 mb-1">
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] uppercase tracking-wider mono font-semibold px-1.5 py-0.5 border ${disp.border} ${disp.bg} ${disp.color}`}>
                      {disp.shortLabel}
                    </span>
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 mono">
                      {item.source}
                    </span>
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

      <div className="text-[11px] text-slate-400 leading-relaxed pt-2">
        ※ 資料透過 rss2json.com 公開代理抓取,每 15 分鐘快取一次。若沒看到最新新聞,點「重抓」強制更新。
      </div>
    </div>
  );
}

function BackendTab({ apiUrl, onSaveUrl, loading, error, data, onRefresh }) {
  const [input, setInput] = useState(apiUrl || "");

  useEffect(() => { setInput(apiUrl || ""); }, [apiUrl]);

  if (!apiUrl) {
    return (
      <div className="space-y-4">
        <div className="border hairline p-5 bg-slate-50">
          <div className="flex items-center gap-2 mb-2">
            <Server className="w-4 h-4 text-slate-600" />
            <span className="text-sm font-medium">尚未設定後端爬蟲 API</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed mb-4">
            若你已經部署了自建的 Python 爬蟲後端,在此填入 API URL 即可啟用進階功能:PTT 討論熱度、Dcard 理財版監控、更多新聞來源聚合。
          </p>
          <div className="space-y-2">
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="https://your-backend.railway.app"
              className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900 mono"
            />
            <button
              onClick={() => onSaveUrl(input)}
              disabled={!input}
              className="w-full px-4 py-2 bg-slate-900 text-white text-sm hover:bg-slate-700 disabled:bg-slate-300"
            >
              儲存並連線
            </button>
          </div>
        </div>

        <div className="border hairline p-4">
          <div className="text-xs uppercase tracking-wider text-slate-500 mono mb-2 flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> 還沒有後端?
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            我已經幫你準備好完整的 Python FastAPI 爬蟲專案程式碼(包含鉅亨、工商、PTT Stock 板、Dcard),可以部署到 Railway / Render 的免費方案。請回到對話查看另外附上的後端檔案與部署說明。
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-1">後端爬蟲 · 已連線</div>
          <div className="text-xs text-slate-600 mono truncate">{apiUrl}</div>
        </div>
        <div className="flex gap-1 shrink-0">
          <button
            onClick={onRefresh}
            className="text-xs mono uppercase tracking-wider text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 border hairline px-2 py-1"
          >
            <RefreshCw className="w-3 h-3" /> 重抓
          </button>
          <button
            onClick={() => onSaveUrl("")}
            className="text-xs mono uppercase tracking-wider text-slate-400 hover:text-red-600 inline-flex items-center gap-1 border hairline px-2 py-1"
          >
            重設
          </button>
        </div>
      </div>

      {loading && (
        <div className="py-12 text-center">
          <Loader2 className="w-5 h-5 animate-spin text-slate-400 mx-auto mb-2" />
          <div className="text-xs text-slate-500 mono uppercase tracking-wider">Fetching from backend...</div>
        </div>
      )}

      {error && (
        <div className="border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <div className="text-xs mt-2 text-red-600">請確認後端已啟動、URL 正確、且 CORS 已開放。</div>
        </div>
      )}

      {data && (
        <div className="space-y-5">
          {data.news?.length > 0 && (
            <div>
              <div className="text-xs uppercase tracking-wider text-slate-500 mono mb-2 flex items-center gap-1">
                <Newspaper className="w-3 h-3" /> 新聞聚合 ({data.news.length})
              </div>
              <div className="border hairline divide-y">
                {data.news.slice(0, 10).map((n, i) => (
                  <a key={i} href={n.link} target="_blank" rel="noopener noreferrer" className="block px-4 py-3 hover:bg-slate-50 transition-colors">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 mono mb-1">{n.source} · {formatRelativeTime(n.pubDate)}</div>
                    <div className="text-sm text-slate-900 leading-snug font-medium">{n.title}</div>
                  </a>
                ))}
              </div>
            </div>
          )}

          {data.social?.length > 0 && (
            <div>
              <div className="text-xs uppercase tracking-wider text-slate-500 mono mb-2 flex items-center gap-1">
                <MessageCircle className="w-3 h-3" /> 社群討論熱度
              </div>
              <div className="border hairline divide-y">
                {data.social.map((s, i) => (
                  <a key={i} href={s.link} target="_blank" rel="noopener noreferrer" className="block px-4 py-3 hover:bg-slate-50 transition-colors">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 mono">{s.source}</span>
                      <span className="text-[10px] mono text-slate-500">
                        💬 {s.comments || 0} · 👍 {s.likes || 0}
                      </span>
                    </div>
                    <div className="text-sm text-slate-900 leading-snug">{s.title}</div>
                  </a>
                ))}
              </div>
            </div>
          )}

          {data.sentiment && (
            <div className="border hairline p-4 bg-slate-50">
              <div className="text-xs uppercase tracking-wider text-slate-500 mono mb-2">討論熱度總結</div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <div className="text-xl num mono font-light">{data.sentiment.posts || 0}</div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 mono mt-1">貼文數</div>
                </div>
                <div>
                  <div className="text-xl num mono font-light text-emerald-700">{data.sentiment.bullish || 0}%</div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 mono mt-1">看多</div>
                </div>
                <div>
                  <div className="text-xl num mono font-light text-red-700">{data.sentiment.bearish || 0}%</div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 mono mt-1">看空</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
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
  return date.toLocaleDateString("zh-TW", { month: "short", day: "numeric" });
}

function MainTab({ active, onClick, icon, children }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-3 text-sm flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
        active
          ? "border-slate-900 text-slate-900 font-medium"
          : "border-transparent text-slate-500 hover:text-slate-900"
      }`}
    >
      {icon} {children}
    </button>
  );
}

function StockSearchForm({ onAdd, onCancel }) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState(null);
  const [shares, setShares] = useState("");
  const [avgCost, setAvgCost] = useState("");
  const [listStatus, setListStatus] = useState(getListStatus());
  const searchTimerRef = useRef(null);

  // 每秒更新一次清單載入狀態
  useEffect(() => {
    const timer = setInterval(() => {
      setListStatus(getListStatus());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Debounced 搜尋
  useEffect(() => {
    if (!query || query.length < 1) {
      setSuggestions([]);
      return;
    }
    if (selected && query === selected.displayName) return;

    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const results = await searchStocks(query);
        setSuggestions(results);
      } catch (e) {
        console.error(e);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [query, selected]);

  const handleSelect = (item) => {
    setSelected(item);
    setQuery(item.displayName);
    setSuggestions([]);
  };

  const handleSubmit = () => {
    if (!selected) {
      alert("請先從下拉清單選擇股票");
      return;
    }
    if (!shares || !avgCost) {
      alert("請填寫股數與成本");
      return;
    }
    onAdd({
      symbol: selected.symbol,
      name: selected.name,
      market: selected.market,
      shares: parseFloat(shares),
      avgCost: parseFloat(avgCost),
      currentPrice: parseFloat(avgCost), // 先用成本當預設價,自動更新會馬上覆蓋
    });
  };

  const clearSelection = () => {
    setSelected(null);
    setQuery("");
  };

  return (
    <div className="border hairline p-6 mb-6 bg-slate-50">
      <div className="space-y-4">
        {/* 搜尋欄 */}
        <div>
          <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1 flex items-center gap-1">
            <Search className="w-3 h-3" /> 搜尋股票(代號或名稱)
          </label>
          <div className="relative">
            <input
              type="text"
              value={query}
              onChange={e => {
                setQuery(e.target.value);
                if (selected) setSelected(null);
              }}
              placeholder="例:2330、台積電、AAPL、Apple、BTC"
              className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
              autoFocus
            />
            {selected && (
              <button
                onClick={clearSelection}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* 下拉清單 */}
          {suggestions.length > 0 && !selected && (
            <div className="mt-1 border hairline bg-white max-h-64 overflow-y-auto">
              {suggestions.map((item, i) => (
                <button
                  key={i}
                  onClick={() => handleSelect(item)}
                  className="w-full px-3 py-2 text-left hover:bg-slate-100 border-b hairline last:border-0 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium flex items-center gap-2">
                      <span className="mono">{item.symbol}</span>
                      <span className="text-slate-600">{item.name}</span>
                    </div>
                    {item.category && (
                      <div className="text-[10px] text-slate-400 mono uppercase tracking-wider mt-0.5">
                        {item.category}
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] mono uppercase tracking-wider text-slate-500 border hairline px-1.5 py-0.5 shrink-0">
                    {MARKETS.find(m => m.id === item.market)?.label || item.market}
                  </span>
                </button>
              ))}
            </div>
          )}

          {searching && (
            <div className="mt-2 text-xs text-slate-400 flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" /> 搜尋中...
            </div>
          )}

          {query.length >= 1 && !searching && suggestions.length === 0 && !selected && (
            <div className="mt-2 text-xs text-slate-400">
              沒有找到相符的股票。請試試其他關鍵字,或直接輸入完整代號。
            </div>
          )}

          {/* 清單載入狀態 */}
          <div className="mt-2 text-[10px] text-slate-400 mono uppercase tracking-wider flex items-center gap-1">
            {listStatus.loaded ? (
              <>
                <Check className="w-2.5 h-2.5 text-emerald-600" />
                <span>完整清單已載入 · 台股 {listStatus.twCount} 檔 · 美股 {listStatus.usCount} 檔</span>
              </>
            ) : listStatus.loading ? (
              <>
                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                <span>背景載入完整清單中,稍後會有更多選擇</span>
              </>
            ) : (
              <>
                <Clock className="w-2.5 h-2.5" />
                <span>目前使用內建精選清單(含 {TW_BUILTIN_COUNT}+ 檔台股、{US_BUILTIN_COUNT}+ 檔美股)</span>
              </>
            )}
          </div>
        </div>

        {/* 已選股票預覽 */}
        {selected && (
          <div className="border hairline bg-white p-3 flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">
                <span className="mono">{selected.symbol}</span> · {selected.name}
              </div>
              <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-0.5">
                {MARKETS.find(m => m.id === selected.market)?.label} {selected.category && `· ${selected.category}`}
              </div>
            </div>
            <Check className="w-4 h-4 text-emerald-600" />
          </div>
        )}

        {/* 股數 + 成本 */}
        {selected && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">股數</label>
              <input
                type="number"
                value={shares}
                onChange={e => setShares(e.target.value)}
                placeholder="100"
                className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">平均成本</label>
              <input
                type="number"
                step="0.01"
                value={avgCost}
                onChange={e => setAvgCost(e.target.value)}
                placeholder="150.00"
                className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>
        )}

        <div className="text-[11px] text-slate-500 leading-relaxed bg-white border hairline p-2">
          💡 只要輸入<strong>股數</strong>與<strong>成本</strong>,現價會自動從網路抓取並持續更新
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleSubmit}
            disabled={!selected || !shares || !avgCost}
            className="px-4 py-2 bg-slate-900 text-white text-sm hover:bg-slate-700 disabled:bg-slate-400"
          >
            確認新增
          </button>
          <button onClick={onCancel} className="px-4 py-2 border hairline text-sm hover:bg-white">
            取消
          </button>
        </div>
      </div>
    </div>
  );
}

function SyncBadge({ status, session, syncConfig }) {
  if (!syncConfig) {
    return (
      <div className="text-xs mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5 border hairline px-2.5 py-1.5">
        <CloudOff className="w-3 h-3" />
        <span className="hidden sm:inline">僅本機</span>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="text-xs mono uppercase tracking-wider text-amber-700 flex items-center gap-1.5 border border-amber-200 bg-amber-50 px-2.5 py-1.5">
        <CloudOff className="w-3 h-3" />
        <span className="hidden sm:inline">未登入</span>
      </div>
    );
  }

  const statusConfig = {
    idle: { icon: Cloud, color: "text-slate-500", border: "hairline", bg: "", label: "已同步" },
    syncing: { icon: RefreshCw, color: "text-blue-600", border: "border-blue-200", bg: "bg-blue-50", label: "同步中" },
    synced: { icon: Check, color: "text-emerald-700", border: "border-emerald-200", bg: "bg-emerald-50", label: "已同步" },
    error: { icon: CloudOff, color: "text-red-600", border: "border-red-200", bg: "bg-red-50", label: "同步失敗" },
    offline: { icon: CloudOff, color: "text-slate-400", border: "hairline", bg: "", label: "離線中" },
  };
  const s = statusConfig[status] || statusConfig.idle;
  const Icon = s.icon;
  return (
    <div className={`text-xs mono uppercase tracking-wider ${s.color} flex items-center gap-1.5 border ${s.border} ${s.bg} px-2.5 py-1.5`}>
      <Icon className={`w-3 h-3 ${status === "syncing" ? "animate-spin" : ""}`} />
      <span className="hidden sm:inline">{s.label}</span>
    </div>
  );
}

function SettingsPanel({ config, session, onSaveConfig, onDisable, onClose, onPullNow, syncStatus }) {
  const [mode, setMode] = useState(config ? "configured" : "setup");
  const [url, setUrl] = useState(config?.url || "");
  const [anonKey, setAnonKey] = useState(config?.anonKey || "");
  const [email, setEmail] = useState("");
  const [loginSent, setLoginSent] = useState(false);
  const [loading2, setLoading2] = useState(false);
  const [error, setError] = useState(null);

  const handleSaveConfig = async () => {
    if (!url.trim() || !anonKey.trim()) {
      setError("請填寫 Supabase URL 與 Anon Key");
      return;
    }
    setError(null);
    await onSaveConfig({ url: url.trim(), anonKey: anonKey.trim() });
    setMode("configured");
  };

  const handleSendMagicLink = async () => {
    if (!email.trim() || !email.includes("@")) {
      setError("請輸入有效的 Email");
      return;
    }
    setError(null);
    setLoading2(true);
    try {
      await signInWithEmail(config, email.trim());
      setLoginSent(true);
    } catch (e) {
      setError(e.message || "登入連結寄送失敗");
    } finally {
      setLoading2(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-sm z-40"
        onClick={onClose}
        style={{ animation: "fadeIn 0.2s ease" }}
      />
      <aside
        className="fixed right-0 top-0 h-full w-full md:w-[520px] bg-white z-50 overflow-y-auto border-l hairline"
        style={{ animation: "slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1)" }}
      >
        <div className="sticky top-0 bg-white border-b hairline px-6 py-5 flex items-start justify-between z-10">
          <div>
            <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-1">Settings</div>
            <h2 className="text-2xl font-light tracking-tight">設定</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 -mr-2" aria-label="關閉">
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        <div className="px-6 py-6 space-y-8">
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-light flex items-center gap-2">
                <Cloud className="w-4 h-4 text-slate-500" />
                雲端同步
              </h3>
              {config && session && (
                <span className="text-xs mono uppercase tracking-wider text-emerald-700 border border-emerald-200 bg-emerald-50 px-2 py-0.5">
                  已啟用
                </span>
              )}
            </div>
            <p className="text-sm text-slate-600 leading-relaxed mb-4">
              啟用後,你在 iPhone 改的持股,Mac / iPad 自動看得到。資料存在你自己的 Supabase 帳號(免費方案免費用)。
            </p>

            {mode === "setup" && (
              <div className="space-y-3 border hairline p-4 bg-slate-50">
                <p className="text-xs text-slate-600 leading-relaxed mb-2">
                  請先到 <a href="https://supabase.com" target="_blank" rel="noopener noreferrer" className="underline">supabase.com</a> 建免費專案,照 README 的 SQL 建立資料表,然後從 Project Settings → API 複製以下兩個值貼進來:
                </p>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">Supabase URL</label>
                  <input
                    type="text"
                    value={url}
                    onChange={e => setUrl(e.target.value)}
                    placeholder="https://xxxxx.supabase.co"
                    className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900 mono"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">Anon Public Key</label>
                  <textarea
                    value={anonKey}
                    onChange={e => setAnonKey(e.target.value)}
                    placeholder="eyJhbGci..."
                    rows={3}
                    className="w-full px-3 py-2 border hairline bg-white text-xs focus:outline-none focus:border-slate-900 mono break-all"
                  />
                </div>
                {error && <div className="text-xs text-red-600">{error}</div>}
                <button
                  onClick={handleSaveConfig}
                  className="w-full px-4 py-2 bg-slate-900 text-white text-sm hover:bg-slate-700"
                >
                  儲存設定
                </button>
              </div>
            )}

            {mode === "configured" && !session && (
              <div className="space-y-3 border hairline p-4 bg-slate-50">
                <div className="text-xs uppercase tracking-wider text-slate-500 mono mb-1 flex items-center gap-1">
                  <Mail className="w-3 h-3" /> Email 登入
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  輸入 Email,系統會寄一封登入連結給你。點開就登入,不用密碼。每個裝置首次用時登入一次即可。
                </p>
                {loginSent ? (
                  <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 p-3">
                    ✓ 登入連結已寄出到 <strong>{email}</strong>
                    <br />
                    <span className="text-xs">請到信箱點擊連結,**請用這個裝置**打開連結才會登入成功。</span>
                  </div>
                ) : (
                  <>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
                    />
                    {error && <div className="text-xs text-red-600">{error}</div>}
                    <button
                      onClick={handleSendMagicLink}
                      disabled={loading2}
                      className="w-full px-4 py-2 bg-slate-900 text-white text-sm hover:bg-slate-700 disabled:bg-slate-400 flex items-center justify-center gap-2"
                    >
                      {loading2 && <Loader2 className="w-3 h-3 animate-spin" />}
                      寄送登入連結
                    </button>
                  </>
                )}

                <button
                  onClick={() => setMode("setup")}
                  className="w-full text-xs text-slate-500 hover:text-slate-900 mt-2"
                >
                  重新設定 Supabase 連線
                </button>
              </div>
            )}

            {mode === "configured" && session && (
              <div className="space-y-3">
                <div className="border hairline p-4 bg-emerald-50">
                  <div className="text-xs uppercase tracking-wider text-emerald-700 mono mb-1">已登入</div>
                  <div className="text-sm text-slate-800">{session.user.email}</div>
                </div>

                <button
                  onClick={onPullNow}
                  disabled={syncStatus === "syncing"}
                  className="w-full px-4 py-2 border hairline text-sm hover:bg-slate-50 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === "syncing" ? "animate-spin" : ""}`} />
                  從雲端強制同步
                </button>

                <button
                  onClick={async () => {
                    if (confirm("確定要停用雲端同步?本機資料會保留,但之後的變更不會再同步到雲端。")) {
                      await onDisable();
                      onClose();
                    }
                  }}
                  className="w-full px-4 py-2 border border-red-200 text-red-700 text-sm hover:bg-red-50 flex items-center justify-center gap-2"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  登出並停用同步
                </button>
              </div>
            )}
          </section>

          <section className="border-t hairline pt-6">
            <h3 className="text-lg font-light mb-2">關於</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Portfolio Tracker · PWA 自用版<br />
              資料本機優先儲存,雲端僅做同步備援。你的 Supabase URL 與 Key 只存在這個裝置上,不會傳到任何第三方。
            </p>
          </section>
        </div>
      </aside>
    </>
  );
}
