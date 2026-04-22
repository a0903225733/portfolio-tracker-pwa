import { useState, useMemo, useEffect } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from "recharts";
import {
  TrendingUp, TrendingDown, Plus, Trash2, Calendar, DollarSign,
  Wallet, Activity, RefreshCw, Loader2
} from "lucide-react";

const fmt = (n) => {
  if (isNaN(n) || n === null) return "0";
  return Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
};

const fmtPct = (n) => {
  if (isNaN(n) || n === null) return "0.00%";
  const sign = n >= 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}%`;
};

// 用 Stooq 免費資料源取得指數歷史價(免 API key、支援 CORS)
// 資料欄位:Date,Open,High,Low,Close,Volume
const BENCHMARKS = [
  { id: "^twii", label: "加權指數", stooq: "^twii", color: "#0f172a" },
  { id: "0050.tw", label: "0050", stooq: "0050.tw", color: "#0891b2" },
  { id: "^spx", label: "S&P 500", stooq: "^spx", color: "#475569" },
];

const BENCH_CACHE_KEY = "portfolio:benchmarks:v1";

async function fetchBenchmarkHistory(stooq, startDate) {
  // 快取先
  try {
    const res = await window.storage.get(`${BENCH_CACHE_KEY}:${stooq}`);
    if (res?.value) {
      const cached = JSON.parse(res.value);
      const age = Date.now() - cached.timestamp;
      if (age < 4 * 60 * 60 * 1000) { // 4 小時快取
        return cached.data;
      }
    }
  } catch {}

  try {
    // Stooq 提供 CSV 格式的免費歷史資料,支援 CORS
    const url = `https://stooq.com/q/d/l/?s=${encodeURIComponent(stooq)}&i=d`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const text = await resp.text();

    const lines = text.trim().split("\n");
    if (lines.length < 2) return [];

    const headers = lines[0].toLowerCase().split(",");
    const dateIdx = headers.indexOf("date");
    const closeIdx = headers.indexOf("close");
    if (dateIdx < 0 || closeIdx < 0) return [];

    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",");
      const date = cols[dateIdx];
      const close = parseFloat(cols[closeIdx]);
      if (date && !isNaN(close) && date >= startDate) {
        rows.push({ date, close });
      }
    }

    // 存快取
    try {
      await window.storage.set(
        `${BENCH_CACHE_KEY}:${stooq}`,
        JSON.stringify({ data: rows, timestamp: Date.now() })
      );
    } catch {}

    return rows;
  } catch (e) {
    console.error(`[Benchmark] fetch ${stooq} failed:`, e);
    return [];
  }
}

export default function PerformanceTab({ performance, onChange, holdings, valueHistory }) {
  const [showAdd, setShowAdd] = useState(false);
  const [benchmarks, setBenchmarks] = useState({});
  const [loadingBench, setLoadingBench] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    amount: "",
    note: ""
  });

  useEffect(() => {
    if (!performance) {
      onChange({
        currency: "TWD",
        startDate: new Date().toISOString().slice(0, 10),
        deposits: [],
      });
    }
  }, []);

  const perf = performance || { currency: "TWD", startDate: new Date().toISOString().slice(0, 10), deposits: [] };

  const stats = useMemo(() => {
    const deposits = perf.deposits || [];
    const totalInvested = deposits.reduce((s, d) => s + (parseFloat(d.amount) || 0), 0);

    // 當前總市值(從 holdings 計算)
    const currentValue = (holdings || []).reduce((s, h) => s + h.shares * h.currentPrice, 0);

    // 總損益 = 市值 - 投入
    const totalPL = currentValue - totalInvested;
    const totalReturnPct = totalInvested > 0 ? (totalPL / totalInvested) * 100 : 0;

    // 本月投入
    const thisMonth = new Date().toISOString().slice(0, 7);
    const monthAmount = deposits
      .filter(d => (d.date || "").startsWith(thisMonth))
      .reduce((s, d) => s + parseFloat(d.amount || 0), 0);

    // 投入筆數
    const count = deposits.length;

    // 平均每週投入
    const firstDate = deposits.length > 0
      ? deposits.reduce((min, d) => d.date < min ? d.date : min, deposits[0].date)
      : null;
    let avgPerWeek = 0;
    if (firstDate) {
      const weeks = Math.max(1, (Date.now() - new Date(firstDate).getTime()) / (7 * 24 * 60 * 60 * 1000));
      avgPerWeek = totalInvested / weeks;
    }

    return { totalInvested, currentValue, totalPL, totalReturnPct, monthAmount, count, avgPerWeek };
  }, [perf.deposits, holdings]);

  // 載入大盤資料
  const loadBenchmarks = async () => {
    const deposits = perf.deposits || [];
    if (deposits.length === 0 && (!valueHistory || valueHistory.length === 0)) return;

    const startDate = deposits.length > 0
      ? deposits.reduce((min, d) => d.date < min ? d.date : min, deposits[0].date)
      : valueHistory?.[0]?.date || new Date().toISOString().slice(0, 10);

    setLoadingBench(true);
    const results = {};
    await Promise.all(
      BENCHMARKS.map(async (b) => {
        const data = await fetchBenchmarkHistory(b.stooq, startDate);
        results[b.id] = data;
      })
    );
    setBenchmarks(results);
    setLoadingBench(false);
  };

  useEffect(() => {
    loadBenchmarks();
  }, [perf.deposits?.length, valueHistory?.length]);

  // 績效比較圖資料:標準化成基期 0%,看相對漲跌
  const comparisonData = useMemo(() => {
    if (!valueHistory || valueHistory.length < 2) return [];

    // 取我的投資組合市值 - 投入金額的「淨報酬%」
    const deposits = perf.deposits || [];
    const myPerf = valueHistory.map(h => {
      // 到該日為止累積投入
      const invested = deposits
        .filter(d => d.date <= h.date)
        .reduce((s, d) => s + parseFloat(d.amount || 0), 0);
      const returnPct = invested > 0 ? ((h.value - invested) / invested) * 100 : 0;
      return { date: h.date, my: returnPct };
    });

    // 合併大盤資料(標準化:以第一天為基期)
    const result = myPerf.map(p => {
      const row = { date: p.date, my: p.my };
      for (const b of BENCHMARKS) {
        const series = benchmarks[b.id] || [];
        if (series.length === 0) continue;
        const basePrice = series[0].close;
        // 找當日或最近一天
        const dayData = series.find(s => s.date === p.date);
        if (dayData) {
          row[b.id] = ((dayData.close - basePrice) / basePrice) * 100;
        }
      }
      return row;
    });

    return result;
  }, [valueHistory, perf.deposits, benchmarks]);

  // 月度投入彙總
  const monthlyData = useMemo(() => {
    const map = {};
    (perf.deposits || []).forEach(d => {
      const month = (d.date || "").slice(0, 7);
      if (!month) return;
      map[month] = (map[month] || 0) + parseFloat(d.amount || 0);
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([month, amount]) => ({ month, amount }));
  }, [perf.deposits]);

  const addDeposit = () => {
    if (!form.amount || !form.date) return;
    const next = {
      ...perf,
      deposits: [
        ...(perf.deposits || []),
        {
          id: Date.now().toString(),
          date: form.date,
          amount: parseFloat(form.amount),
          note: form.note || ""
        }
      ]
    };
    onChange(next);
    setForm({ date: new Date().toISOString().slice(0, 10), amount: "", note: "" });
    setShowAdd(false);
  };

  const removeDeposit = (id) => {
    onChange({
      ...perf,
      deposits: (perf.deposits || []).filter(d => d.id !== id)
    });
  };

  const deposits = [...(perf.deposits || [])].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-10">
      {/* 統計卡片 */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-px bg-slate-200 border hairline">
        <PerfCard
          label="累積投入"
          value={`$${fmt(stats.totalInvested)}`}
          sub={`${stats.count} 筆紀錄`}
          icon={<Wallet className="w-4 h-4" />}
        />
        <PerfCard
          label="目前市值"
          value={`$${fmt(stats.currentValue)}`}
          sub="依持股現價"
        />
        <PerfCard
          label="總損益"
          value={`${stats.totalPL >= 0 ? "+" : ""}$${fmt(stats.totalPL)}`}
          sub={fmtPct(stats.totalReturnPct)}
          accent={stats.totalPL >= 0 ? "up" : "down"}
          icon={stats.totalPL >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
        />
        <PerfCard
          label="本月投入"
          value={`$${fmt(stats.monthAmount)}`}
          sub={`週平均 $${fmt(stats.avgPerWeek)}`}
        />
      </section>

      {/* 績效 vs 大盤比較圖 */}
      <section className="border hairline">
        <div className="px-6 py-5 border-b hairline flex items-center justify-between">
          <div>
            <h3 className="text-lg font-light tracking-tight flex items-center gap-2">
              <Activity className="w-4 h-4 text-slate-400" />
              報酬率比較
            </h3>
            <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-0.5">
              Portfolio vs Benchmarks · 淨報酬 %
            </div>
          </div>
          <button
            onClick={loadBenchmarks}
            disabled={loadingBench}
            className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1 disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${loadingBench ? "animate-spin" : ""}`} />
            更新大盤
          </button>
        </div>
        <div className="p-6 pt-4">
          {loadingBench && comparisonData.length === 0 ? (
            <div className="py-16 text-center text-slate-400">
              <Loader2 className="w-6 h-6 mx-auto animate-spin mb-2" />
              <div className="text-sm">載入大盤資料中...</div>
            </div>
          ) : comparisonData.length < 2 ? (
            <div className="py-16 text-center text-slate-400 text-sm">
              <div>需要至少 2 天的市值記錄才能比較</div>
              <div className="text-xs mt-1 mono uppercase tracking-wider">
                App 會每日自動記錄市值,過幾天後這裡就會有曲線
              </div>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={comparisonData} margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="2 4" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fontFamily: "JetBrains Mono", fill: "#64748b" }}
                  axisLine={{ stroke: "#e2e8f0" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fontFamily: "JetBrains Mono", fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`}
                />
                <Tooltip
                  formatter={(v, name) => [`${v >= 0 ? "+" : ""}${v.toFixed(2)}%`, name]}
                  contentStyle={{ border: "1px solid #e2e8f0", borderRadius: 0, fontFamily: "JetBrains Mono", fontSize: 11 }}
                />
                <Legend wrapperStyle={{ fontSize: 12, fontFamily: "JetBrains Mono" }} />
                <Line type="monotone" dataKey="my" name="我的組合" stroke="#059669" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
                {BENCHMARKS.map(b => (
                  <Line
                    key={b.id}
                    type="monotone"
                    dataKey={b.id}
                    name={b.label}
                    stroke={b.color}
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    dot={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
          <div className="text-[11px] text-slate-400 leading-relaxed mt-3 border-t hairline pt-3">
            ※ 大盤資料來自 Stooq 免費開放資料。報酬率以開始追蹤日為基期計算。
          </div>
        </div>
      </section>

      {/* 月度投入 */}
      {monthlyData.length > 0 && (
        <section className="border hairline">
          <div className="px-6 py-5 border-b hairline">
            <h3 className="text-lg font-light tracking-tight">月度投入</h3>
            <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-0.5">Monthly Deposits · 近 12 個月</div>
          </div>
          <div className="divide-y hairline">
            {monthlyData.slice().reverse().map((m, i) => {
              const max = Math.max(...monthlyData.map(d => d.amount));
              const pct = max > 0 ? (m.amount / max) * 100 : 0;
              return (
                <div key={i} className="px-6 py-3 flex items-center gap-4">
                  <div className="w-20 text-sm mono">{m.month}</div>
                  <div className="flex-1 h-1.5 bg-slate-100 overflow-hidden">
                    <div className="h-full bg-slate-900 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="w-24 text-right num mono text-sm">${fmt(m.amount)}</div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 投入紀錄 */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-light tracking-tight flex items-baseline gap-3">
            投入紀錄
            <span className="text-xs text-slate-400 mono uppercase tracking-widest">{stats.count} entries</span>
          </h3>
          <button
            onClick={() => setShowAdd(!showAdd)}
            className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-900 text-white text-sm hover:bg-slate-700"
          >
            <Plus className="w-3.5 h-3.5" /> 新增
          </button>
        </div>

        {showAdd && (
          <div className="border hairline p-4 mb-4 bg-slate-50">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">日期</label>
                <input
                  type="date"
                  value={form.date}
                  onChange={e => setForm({ ...form, date: e.target.value })}
                  className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">金額</label>
                <input
                  type="number"
                  value={form.amount}
                  onChange={e => setForm({ ...form, amount: e.target.value })}
                  placeholder="15000"
                  className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">備註(選填)</label>
                <input
                  type="text"
                  value={form.note}
                  onChange={e => setForm({ ...form, note: e.target.value })}
                  placeholder="買 2330"
                  className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>
            <div className="flex gap-2 mt-3">
              <button onClick={addDeposit} className="px-4 py-2 bg-slate-900 text-white text-sm hover:bg-slate-700">確認新增</button>
              <button onClick={() => setShowAdd(false)} className="px-4 py-2 border hairline text-sm hover:bg-slate-100">取消</button>
            </div>
          </div>
        )}

        {deposits.length === 0 ? (
          <div className="border hairline py-12 text-center text-slate-400 text-sm">
            <DollarSign className="w-8 h-8 mx-auto mb-2 opacity-30" strokeWidth={1} />
            尚未有投入紀錄
            <div className="text-xs mt-1 mono uppercase tracking-wider">Click 新增 to start tracking</div>
          </div>
        ) : (
          <div className="border hairline divide-y">
            {deposits.map(d => (
              <div key={d.id} className="px-5 py-3 flex items-center gap-4 hover:bg-slate-50">
                <div className="flex items-center gap-2 text-xs text-slate-500 mono">
                  <Calendar className="w-3.5 h-3.5" />
                  {d.date}
                </div>
                <div className="flex-1 text-sm text-slate-600 truncate">{d.note || "—"}</div>
                <div className="text-sm num mono font-medium">${fmt(d.amount)}</div>
                <button
                  onClick={() => removeDeposit(d.id)}
                  className="text-slate-400 hover:text-red-600"
                  aria-label="刪除"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function PerfCard({ label, value, sub, icon, accent }) {
  const color = accent === "up" ? "text-emerald-700" : accent === "down" ? "text-red-700" : "text-slate-900";
  return (
    <div className="bg-white px-5 py-5">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400 mono mb-2">
        {icon} {label}
      </div>
      <div className={`text-xl md:text-2xl font-light num mono ${color}`}>{value}</div>
      {sub && <div className="text-xs text-slate-400 mono uppercase tracking-wider mt-1">{sub}</div>}
    </div>
  );
}
