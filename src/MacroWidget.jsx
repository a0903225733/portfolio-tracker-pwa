import { useState, useEffect } from "react";
import { TrendingUp, TrendingDown, Minus, RefreshCw, Loader2 } from "lucide-react";

const MACRO_INSTRUMENTS = [
  { id: "10ustnote.b", label: "美債 10Y", unit: "%", category: "rate", desc: "殖利率" },
  { id: "dx.c", label: "美元指數", unit: "", category: "fx", desc: "DXY" },
  { id: "usdtwd", label: "USD/TWD", unit: "", category: "fx", desc: "台幣匯率" },
  { id: "^spx", label: "S&P 500", unit: "", category: "index", desc: "美股大盤" },
];

const MACRO_CACHE_KEY = "portfolio:macro:v1";

async function fetchStooqQuote(symbol) {
  // 用 Stooq 的 light quote API(返回 CSV 格式)
  try {
    const url = `https://stooq.com/q/l/?s=${encodeURIComponent(symbol)}&f=sd2t2ohlcv&h&e=csv`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const text = await resp.text();
    const lines = text.trim().split("\n");
    if (lines.length < 2) return null;

    const headers = lines[0].toLowerCase().split(",");
    const values = lines[1].split(",");

    const row = {};
    headers.forEach((h, i) => { row[h.trim()] = values[i]?.trim(); });

    const close = parseFloat(row.close);
    const open = parseFloat(row.open);
    if (isNaN(close)) return null;

    const change = !isNaN(open) ? close - open : 0;
    const changePct = !isNaN(open) && open !== 0 ? (change / open) * 100 : 0;

    return {
      symbol,
      close,
      open,
      high: parseFloat(row.high),
      low: parseFloat(row.low),
      date: row.date,
      change,
      changePct,
    };
  } catch (e) {
    console.error(`[Macro] fetch ${symbol} failed:`, e);
    return null;
  }
}

export default function MacroWidget({ onDataUpdate }) {
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [error, setError] = useState(null);

  const loadData = async (forceRefresh = false) => {
    // 先讀快取(15 分鐘有效)
    if (!forceRefresh) {
      try {
        const res = await window.storage.get(MACRO_CACHE_KEY);
        if (res?.value) {
          const cached = JSON.parse(res.value);
          const age = Date.now() - cached.timestamp;
          if (age < 15 * 60 * 1000) {
            setData(cached.data);
            setLastUpdate(cached.timestamp);
            setLoading(false);
            if (onDataUpdate) onDataUpdate(cached.data);
            return;
          }
        }
      } catch {}
    }

    setLoading(true);
    setError(null);
    const results = {};
    let success = 0;

    await Promise.all(
      MACRO_INSTRUMENTS.map(async (inst) => {
        const quote = await fetchStooqQuote(inst.id);
        if (quote) {
          results[inst.id] = quote;
          success++;
        }
      })
    );

    if (success === 0) {
      setError("資料暫時無法取得");
    } else {
      setData(results);
      setLastUpdate(Date.now());
      if (onDataUpdate) onDataUpdate(results);
      try {
        await window.storage.set(
          MACRO_CACHE_KEY,
          JSON.stringify({ data: results, timestamp: Date.now() })
        );
      } catch {}
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const updatedStr = lastUpdate
    ? new Date(lastUpdate).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" })
    : "";

  return (
    <section className="border hairline mb-12">
      <div className="px-5 py-3 border-b hairline flex items-center justify-between bg-slate-50">
        <div className="flex items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-slate-500 mono font-semibold">總體指標</span>
          <span className="text-[10px] text-slate-400 mono uppercase tracking-wider">Macro</span>
        </div>
        <button
          onClick={() => loadData(true)}
          disabled={loading}
          className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1 disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          {updatedStr && <span className="mono">{updatedStr}</span>}
        </button>
      </div>

      {error ? (
        <div className="py-8 text-center text-sm text-slate-400">
          {error} · <button onClick={() => loadData(true)} className="underline">重試</button>
        </div>
      ) : loading && Object.keys(data).length === 0 ? (
        <div className="py-8 text-center">
          <Loader2 className="w-5 h-5 mx-auto animate-spin text-slate-400" />
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-y md:divide-y-0 hairline">
          {MACRO_INSTRUMENTS.map(inst => (
            <MacroCard key={inst.id} instrument={inst} quote={data[inst.id]} />
          ))}
        </div>
      )}
    </section>
  );
}

function MacroCard({ instrument, quote }) {
  if (!quote) {
    return (
      <div className="px-5 py-4">
        <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-1">{instrument.label}</div>
        <div className="text-lg text-slate-300 num mono">—</div>
      </div>
    );
  }

  const up = quote.change > 0;
  const flat = Math.abs(quote.change) < 0.001;
  const color = flat ? "text-slate-500" : up ? "text-emerald-700" : "text-red-700";
  const Icon = flat ? Minus : up ? TrendingUp : TrendingDown;

  const precision = instrument.unit === "%" || quote.close < 100 ? 2 : 2;
  const pctStr = flat ? "0.00%" : `${up ? "+" : ""}${quote.changePct.toFixed(2)}%`;

  return (
    <div className="px-5 py-4">
      <div className="flex items-center justify-between mb-1">
        <div>
          <div className="text-xs uppercase tracking-wider text-slate-500 mono">{instrument.label}</div>
          <div className="text-[10px] text-slate-400 mono tracking-wider">{instrument.desc}</div>
        </div>
        <Icon className={`w-3.5 h-3.5 ${color}`} />
      </div>
      <div className="text-xl num mono mt-1">
        {quote.close.toLocaleString("en-US", { minimumFractionDigits: precision, maximumFractionDigits: precision })}
        {instrument.unit && <span className="text-sm text-slate-400 ml-0.5">{instrument.unit}</span>}
      </div>
      <div className={`text-xs num mono mt-0.5 ${color}`}>{pctStr}</div>
    </div>
  );
}
