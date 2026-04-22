import { useEffect, useRef, useState } from "react";
import { BarChart3, ExternalLink, Loader2 } from "lucide-react";

/**
 * TradingView 符號格式:
 * - 台股: TWSE:2330
 * - 美股: NASDAQ:AAPL / NYSE:JPM
 * - 港股: HKEX:0700
 * - 加密: BINANCE:BTCUSDT
 *
 * 我們沒辦法完美對應所有市場,用啟發式猜:
 */
function buildTvSymbol(holding) {
  const { symbol, market } = holding;
  const s = symbol.toUpperCase();

  switch (market) {
    case "TW":
      return `TWSE:${s.replace(".TW", "")}`;
    case "HK":
      return `HKEX:${s.replace(".HK", "").padStart(4, "0")}`;
    case "CRYPTO":
      // 試 Binance 的 USDT 交易對
      return `BINANCE:${s}USDT`;
    case "US":
    default:
      // 美股沒寫交易所也能用,TradingView 會自己判斷
      return s;
  }
}

export default function TradingViewChart({ holding, interval = "D" }) {
  const containerRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [mode, setMode] = useState("advanced"); // advanced | mini

  useEffect(() => {
    if (!containerRef.current) return;

    const tvSymbol = buildTvSymbol(holding);
    setLoading(true);
    setError(false);

    // 清空容器
    containerRef.current.innerHTML = "";

    // 建立 TradingView Widget
    const script = document.createElement("script");
    script.type = "text/javascript";

    if (mode === "advanced") {
      script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
      script.async = true;
      script.innerHTML = JSON.stringify({
        autosize: true,
        symbol: tvSymbol,
        interval: interval,
        timezone: "Asia/Taipei",
        theme: "light",
        style: "1",
        locale: "zh_TW",
        enable_publishing: false,
        allow_symbol_change: false,
        studies: ["MASimple@tv-basicstudies", "MACD@tv-basicstudies"],
        support_host: "https://www.tradingview.com"
      });
    } else {
      script.src = "https://s3.tradingview.com/external-embedding/embed-widget-mini-symbol-overview.js";
      script.async = true;
      script.innerHTML = JSON.stringify({
        symbol: tvSymbol,
        width: "100%",
        height: "100%",
        locale: "zh_TW",
        dateRange: "3M",
        colorTheme: "light",
        isTransparent: false,
        autosize: true,
        largeChartUrl: ""
      });
    }

    // 包一層 wrapper(TradingView 需要特定結構)
    const widgetContainer = document.createElement("div");
    widgetContainer.className = "tradingview-widget-container__widget";
    widgetContainer.style.height = "100%";
    widgetContainer.style.width = "100%";

    containerRef.current.appendChild(widgetContainer);
    containerRef.current.appendChild(script);

    // 簡單的 loading 機制
    const timer = setTimeout(() => setLoading(false), 1500);
    return () => clearTimeout(timer);
  }, [holding.symbol, holding.market, interval, mode]);

  const tvSymbol = buildTvSymbol(holding);
  const tvUrl = `https://www.tradingview.com/symbols/${tvSymbol.replace(":", "-")}/`;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-1">TradingView 技術分析</div>
          <div className="text-sm text-slate-600">
            {holding.symbol} · {holding.name}
            <span className="text-xs text-slate-400 ml-2 mono">{tvSymbol}</span>
          </div>
        </div>
        <div className="flex gap-1">
          <button
            onClick={() => setMode("advanced")}
            className={`text-xs px-3 py-1 border hairline mono uppercase tracking-wider transition-colors ${
              mode === "advanced" ? "bg-slate-900 text-white border-slate-900" : "hover:bg-slate-50"
            }`}
          >
            完整圖
          </button>
          <button
            onClick={() => setMode("mini")}
            className={`text-xs px-3 py-1 border hairline mono uppercase tracking-wider transition-colors ${
              mode === "mini" ? "bg-slate-900 text-white border-slate-900" : "hover:bg-slate-50"
            }`}
          >
            迷你
          </button>
        </div>
      </div>

      <div className="border hairline relative bg-white" style={{ height: mode === "advanced" ? "500px" : "280px" }}>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white z-10">
            <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
          </div>
        )}
        <div
          ref={containerRef}
          className="tradingview-widget-container w-full h-full"
        />
      </div>

      <div className="flex items-center justify-between text-xs">
        <div className="text-slate-400 leading-relaxed">
          {mode === "advanced" ? "含 MA 均線 + MACD 指標" : "近 3 個月走勢"}
        </div>
        <a
          href={tvUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-slate-500 hover:text-slate-900"
        >
          在 TradingView 開啟 <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      <div className="bg-slate-50 border hairline p-3 text-[11px] text-slate-500 leading-relaxed">
        💡 若圖表顯示「Invalid Symbol」,表示 TradingView 不支援此代號。加密貨幣需確認在 Binance 有 USDT 交易對;港股代號需為 4 位數(例:0700)。可點右上「在 TradingView 開啟」手動搜尋。
      </div>
    </div>
  );
}
