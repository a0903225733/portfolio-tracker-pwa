import { useState, useMemo } from "react";
import {
  BookOpen, Plus, Trash2, Edit3, Search, Tag, X, Save,
  Calendar, Filter, TrendingUp, TrendingDown, Activity
} from "lucide-react";

const MOOD_OPTIONS = [
  { id: "bullish", label: "偏多", color: "text-emerald-700 bg-emerald-50 border-emerald-200" },
  { id: "neutral", label: "中性", color: "text-slate-700 bg-slate-50 border-slate-200" },
  { id: "bearish", label: "偏空", color: "text-red-700 bg-red-50 border-red-200" },
];

const PRESET_TAGS = [
  "盤勢觀察", "買進決策", "賣出決策", "停損", "停利",
  "錯誤反省", "技術面", "基本面", "消息面", "心理",
  "台股", "美股", "AI 類股", "半導體", "金融股"
];

export default function JournalTab({ journal, onChange, holdings }) {
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [filterTag, setFilterTag] = useState(null);
  const [filterMood, setFilterMood] = useState(null);

  const entries = journal?.entries || [];

  const filteredEntries = useMemo(() => {
    return [...entries]
      .filter(e => {
        if (filterTag && !(e.tags || []).includes(filterTag)) return false;
        if (filterMood && e.mood !== filterMood) return false;
        if (search) {
          const q = search.toLowerCase();
          const haystack = `${e.title || ""} ${e.content || ""} ${(e.tags || []).join(" ")}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [entries, search, filterTag, filterMood]);

  const allTags = useMemo(() => {
    const s = new Set();
    entries.forEach(e => (e.tags || []).forEach(t => s.add(t)));
    return Array.from(s).sort();
  }, [entries]);

  const stats = useMemo(() => {
    const last30Days = entries.filter(e => {
      const days = (Date.now() - new Date(e.date).getTime()) / (1000 * 60 * 60 * 24);
      return days <= 30;
    });
    const bull = last30Days.filter(e => e.mood === "bullish").length;
    const bear = last30Days.filter(e => e.mood === "bearish").length;
    const neutral = last30Days.filter(e => e.mood === "neutral").length;
    return { total: entries.length, last30: last30Days.length, bull, bear, neutral };
  }, [entries]);

  const saveEntry = (entry) => {
    let nextEntries;
    if (editingId) {
      nextEntries = entries.map(e => e.id === editingId ? { ...entry, id: editingId, updatedAt: new Date().toISOString() } : e);
    } else {
      nextEntries = [
        ...entries,
        { ...entry, id: Date.now().toString(), createdAt: new Date().toISOString() }
      ];
    }
    onChange({ entries: nextEntries });
    setShowEditor(false);
    setEditingId(null);
  };

  const deleteEntry = (id) => {
    if (!confirm("確定刪除這篇日誌?")) return;
    onChange({ entries: entries.filter(e => e.id !== id) });
  };

  const editEntry = (id) => {
    setEditingId(id);
    setShowEditor(true);
  };

  const editingEntry = editingId ? entries.find(e => e.id === editingId) : null;

  return (
    <div className="space-y-8">
      {/* KPI */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-px bg-slate-200 border hairline">
        <JStat label="總筆記數" value={stats.total} />
        <JStat label="近 30 天" value={stats.last30} />
        <JStat label="偏多" value={stats.bull} accent="up" />
        <JStat label="偏空" value={stats.bear} accent="down" />
      </section>

      {/* 操作列 */}
      <section className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="搜尋標題、內容、標籤..."
            className="w-full pl-10 pr-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
          />
        </div>
        <button
          onClick={() => { setEditingId(null); setShowEditor(true); }}
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm hover:bg-slate-700 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> 新增筆記
        </button>
      </section>

      {/* Filter tabs */}
      {(allTags.length > 0 || filterMood) && (
        <section className="flex flex-wrap gap-2 items-center">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <button
            onClick={() => { setFilterTag(null); setFilterMood(null); }}
            className={`text-xs px-2 py-1 border hairline mono uppercase tracking-wide ${!filterTag && !filterMood ? "bg-slate-900 text-white" : "hover:bg-slate-50"}`}
          >
            全部
          </button>
          {MOOD_OPTIONS.map(m => (
            <button
              key={m.id}
              onClick={() => setFilterMood(filterMood === m.id ? null : m.id)}
              className={`text-xs px-2 py-1 border mono uppercase tracking-wide ${filterMood === m.id ? m.color : "hairline hover:bg-slate-50"}`}
            >
              {m.label}
            </button>
          ))}
          {allTags.slice(0, 10).map(t => (
            <button
              key={t}
              onClick={() => setFilterTag(filterTag === t ? null : t)}
              className={`text-xs px-2 py-1 border hairline ${filterTag === t ? "bg-slate-900 text-white" : "hover:bg-slate-50"}`}
            >
              #{t}
            </button>
          ))}
        </section>
      )}

      {/* 日誌列表 */}
      {filteredEntries.length === 0 ? (
        <div className="border hairline py-20 text-center text-slate-400">
          <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-30" strokeWidth={1} />
          <div className="text-sm">
            {entries.length === 0 ? "尚無日誌筆記" : "沒有符合條件的筆記"}
          </div>
          <div className="text-xs mt-1 mono uppercase tracking-wider">
            {entries.length === 0 ? "Click 新增筆記 to start" : "Try adjusting filters"}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredEntries.map(e => (
            <JournalEntry
              key={e.id}
              entry={e}
              holdings={holdings}
              onEdit={() => editEntry(e.id)}
              onDelete={() => deleteEntry(e.id)}
            />
          ))}
        </div>
      )}

      {showEditor && (
        <JournalEditor
          initial={editingEntry}
          holdings={holdings}
          onSave={saveEntry}
          onClose={() => { setShowEditor(false); setEditingId(null); }}
        />
      )}
    </div>
  );
}

function JStat({ label, value, accent }) {
  const color = accent === "up" ? "text-emerald-700" : accent === "down" ? "text-red-700" : "text-slate-900";
  return (
    <div className="bg-white px-6 py-5">
      <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-2">{label}</div>
      <div className={`text-2xl font-light num mono ${color}`}>{value}</div>
    </div>
  );
}

function JournalEntry({ entry, holdings, onEdit, onDelete }) {
  const moodCfg = MOOD_OPTIONS.find(m => m.id === entry.mood);
  const relatedHoldings = (entry.relatedHoldings || [])
    .map(id => holdings.find(h => h.id === id))
    .filter(Boolean);

  return (
    <article className="border hairline p-5 hover:border-slate-900 transition-colors group">
      <header className="flex items-start justify-between mb-3 gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400 mono mb-1">
            <Calendar className="w-3 h-3" />
            <span>{entry.date}</span>
            {moodCfg && (
              <span className={`ml-1 px-1.5 py-0.5 border text-[10px] ${moodCfg.color}`}>
                {moodCfg.label}
              </span>
            )}
          </div>
          {entry.title && (
            <h3 className="text-lg font-medium tracking-tight text-slate-900 mb-1">{entry.title}</h3>
          )}
        </div>
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={onEdit} className="p-1.5 hover:bg-slate-100" aria-label="編輯">
            <Edit3 className="w-3.5 h-3.5 text-slate-500" />
          </button>
          <button onClick={onDelete} className="p-1.5 hover:bg-red-50 hover:text-red-600" aria-label="刪除">
            <Trash2 className="w-3.5 h-3.5 text-slate-500" />
          </button>
        </div>
      </header>

      {entry.content && (
        <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap mb-3">
          {entry.content}
        </div>
      )}

      {relatedHoldings.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {relatedHoldings.map(h => (
            <span key={h.id} className="text-xs px-2 py-0.5 border hairline mono">
              {h.symbol} · {h.name}
            </span>
          ))}
        </div>
      )}

      {(entry.tags || []).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {entry.tags.map(t => (
            <span key={t} className="text-xs text-slate-500">#{t}</span>
          ))}
        </div>
      )}
    </article>
  );
}

function JournalEditor({ initial, holdings, onSave, onClose }) {
  const [date, setDate] = useState(initial?.date || new Date().toISOString().slice(0, 10));
  const [title, setTitle] = useState(initial?.title || "");
  const [content, setContent] = useState(initial?.content || "");
  const [mood, setMood] = useState(initial?.mood || "neutral");
  const [tags, setTags] = useState(initial?.tags || []);
  const [newTag, setNewTag] = useState("");
  const [relatedHoldings, setRelatedHoldings] = useState(initial?.relatedHoldings || []);

  const addTag = (t) => {
    const trimmed = t.trim();
    if (trimmed && !tags.includes(trimmed)) {
      setTags([...tags, trimmed]);
    }
    setNewTag("");
  };

  const handleSave = () => {
    if (!content.trim() && !title.trim()) {
      alert("請至少填寫標題或內容");
      return;
    }
    onSave({ date, title, content, mood, tags, relatedHoldings });
  };

  return (
    <>
      <div
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-sm z-40"
        onClick={onClose}
        style={{ animation: "fadeIn 0.2s ease" }}
      />
      <aside
        className="fixed right-0 top-0 h-full w-full md:w-[640px] bg-white z-50 overflow-y-auto border-l hairline"
        style={{ animation: "slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1)" }}
      >
        <div className="sticky top-0 bg-white border-b hairline px-6 py-5 flex items-start justify-between z-10">
          <div>
            <div className="text-xs uppercase tracking-wider text-slate-400 mono mb-1">
              {initial ? "Edit Entry" : "New Entry"}
            </div>
            <h2 className="text-2xl font-light tracking-tight">
              {initial ? "編輯筆記" : "新增筆記"}
            </h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 -mr-2"><X className="w-5 h-5 text-slate-500" /></button>
        </div>

        <div className="px-6 py-6 space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">日期</label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="w-full px-3 py-2 border hairline text-sm focus:outline-none focus:border-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">盤勢看法</label>
              <div className="flex gap-1">
                {MOOD_OPTIONS.map(m => (
                  <button
                    key={m.id}
                    onClick={() => setMood(m.id)}
                    className={`flex-1 px-2 py-2 text-xs border transition-colors ${mood === m.id ? m.color : "hairline hover:bg-slate-50"}`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">標題(選填)</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="例:台積電法說後加碼"
              className="w-full px-3 py-2 border hairline text-sm focus:outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">內容</label>
            <textarea
              value={content}
              onChange={e => setContent(e.target.value)}
              rows={10}
              placeholder="今日盤勢觀察、操作決策、心得反省..."
              className="w-full px-3 py-2 border hairline text-sm focus:outline-none focus:border-slate-900 leading-relaxed resize-y"
            />
          </div>

          {/* 關聯持股 */}
          {holdings.length > 0 && (
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-2">關聯持股(選填)</label>
              <div className="flex flex-wrap gap-1.5">
                {holdings.map(h => {
                  const selected = relatedHoldings.includes(h.id);
                  return (
                    <button
                      key={h.id}
                      onClick={() => setRelatedHoldings(selected
                        ? relatedHoldings.filter(x => x !== h.id)
                        : [...relatedHoldings, h.id])}
                      className={`text-xs px-2 py-1 border mono ${selected ? "bg-slate-900 text-white border-slate-900" : "hairline hover:bg-slate-50"}`}
                    >
                      {h.symbol}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 標籤 */}
          <div>
            <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-2">標籤</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {tags.map(t => (
                <span key={t} className="text-xs px-2 py-1 border hairline flex items-center gap-1">
                  #{t}
                  <button onClick={() => setTags(tags.filter(x => x !== t))} className="text-slate-400 hover:text-red-600">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={newTag}
                onChange={e => setNewTag(e.target.value)}
                onKeyDown={e => e.key === "Enter" && (e.preventDefault(), addTag(newTag))}
                placeholder="輸入標籤,按 Enter 加入"
                className="flex-1 px-3 py-2 border hairline text-sm focus:outline-none focus:border-slate-900"
              />
              <button onClick={() => addTag(newTag)} className="px-3 py-2 border hairline text-sm hover:bg-slate-50">加入</button>
            </div>
            <div className="flex flex-wrap gap-1">
              {PRESET_TAGS.filter(t => !tags.includes(t)).map(t => (
                <button
                  key={t}
                  onClick={() => addTag(t)}
                  className="text-xs px-1.5 py-0.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                >
                  +{t}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-4 border-t hairline">
            <button
              onClick={handleSave}
              className="flex-1 px-4 py-2.5 bg-slate-900 text-white text-sm hover:bg-slate-700 flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" /> 儲存
            </button>
            <button onClick={onClose} className="px-4 py-2.5 border hairline text-sm hover:bg-slate-50">取消</button>
          </div>
        </div>
      </aside>
    </>
  );
}
