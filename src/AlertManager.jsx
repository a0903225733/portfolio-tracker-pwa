import { useState, useEffect } from "react";
import {
  Bell, BellOff, Plus, Trash2, AlertTriangle, X, Check,
  ChevronRight, Clock, Settings2
} from "lucide-react";
import {
  getAlerts, saveAlerts, getTriggeredHistory,
  ALERT_TYPES, MACRO_TARGETS,
  requestNotificationPermission, sendBrowserNotification
} from "./alerts.js";

/**
 * 警示觸發橫幅(顯示在頂部)
 */
export function AlertBanner({ triggered, onDismiss }) {
  if (!triggered || triggered.length === 0) return null;

  return (
    <div className="border border-red-200 bg-red-50 mb-8">
      <div className="px-5 py-3 border-b border-red-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600" />
          <span className="text-xs uppercase tracking-wider text-red-700 mono font-semibold">
            警示觸發 · {triggered.length} 則
          </span>
        </div>
        <button onClick={onDismiss} className="text-red-400 hover:text-red-700">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="divide-y divide-red-100">
        {triggered.map((t, i) => {
          const typeInfo = ALERT_TYPES.find(x => x.id === t.alert.type);
          const target = MACRO_TARGETS.find(x => x.id === t.alert.target);
          return (
            <div key={i} className="px-5 py-3">
              <div className="text-sm font-medium text-red-900">{t.alert.name}</div>
              <div className="text-xs text-red-700 mono mt-1 flex items-center gap-2 flex-wrap">
                <span>{target?.label}</span>
                <span className="text-red-400">·</span>
                <span>
                  現值 <strong>{t.context.value?.toFixed(2)}</strong>
                </span>
                {t.context.changePct !== undefined && (
                  <>
                    <span className="text-red-400">·</span>
                    <span>
                      {t.context.changePct >= 0 ? "+" : ""}{t.context.changePct.toFixed(2)}%
                    </span>
                  </>
                )}
                <span className="text-red-400">·</span>
                <span>條件:{typeInfo?.label} {t.alert.threshold}{typeInfo?.unit}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * 警示管理面板(從設定中打開)
 */
export default function AlertManager({ onClose }) {
  const [alerts, setAlertsState] = useState([]);
  const [history, setHistory] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [notifPermission, setNotifPermission] = useState("default");

  useEffect(() => {
    (async () => {
      setAlertsState(await getAlerts());
      setHistory(await getTriggeredHistory());
      if ("Notification" in window) {
        setNotifPermission(Notification.permission);
      }
    })();
  }, []);

  const handleSave = async (alert) => {
    const next = [...alerts, { ...alert, id: Date.now().toString(), enabled: true }];
    setAlertsState(next);
    await saveAlerts(next);
    setShowForm(false);
  };

  const handleToggle = async (id) => {
    const next = alerts.map(a => a.id === id ? { ...a, enabled: !a.enabled } : a);
    setAlertsState(next);
    await saveAlerts(next);
  };

  const handleDelete = async (id) => {
    if (!confirm("確定刪除此警示?")) return;
    const next = alerts.filter(a => a.id !== id);
    setAlertsState(next);
    await saveAlerts(next);
  };

  const handleEnableNotif = async () => {
    const result = await requestNotificationPermission();
    setNotifPermission(result);
    if (result === "granted") {
      sendBrowserNotification("通知已啟用", "警示觸發時會收到推播");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-slate-500" />
          <h3 className="text-xl font-light">警示管理</h3>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-900 text-white text-sm hover:bg-slate-700"
        >
          <Plus className="w-3.5 h-3.5" /> 新增
        </button>
      </div>

      {/* 推播通知 */}
      {"Notification" in window && (
        <div className="border hairline p-4 bg-slate-50">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-medium mb-1">瀏覽器推播通知</div>
              <div className="text-xs text-slate-500 leading-relaxed">
                啟用後,即使 App 沒開啟也能收到警示推播。iOS 需將 App 加到主畫面後才支援。
              </div>
            </div>
            {notifPermission === "granted" ? (
              <span className="text-xs mono uppercase tracking-wider text-emerald-700 border border-emerald-200 bg-emerald-50 px-2 py-1 shrink-0 flex items-center gap-1">
                <Check className="w-3 h-3" /> 已啟用
              </span>
            ) : notifPermission === "denied" ? (
              <span className="text-xs mono uppercase tracking-wider text-red-700 border border-red-200 bg-red-50 px-2 py-1 shrink-0">
                已拒絕
              </span>
            ) : (
              <button
                onClick={handleEnableNotif}
                className="text-xs px-3 py-1 bg-slate-900 text-white hover:bg-slate-700 shrink-0"
              >
                啟用
              </button>
            )}
          </div>
        </div>
      )}

      {/* 新增表單 */}
      {showForm && <AlertForm onSave={handleSave} onCancel={() => setShowForm(false)} />}

      {/* 警示列表 */}
      {alerts.length === 0 ? (
        <div className="border hairline py-12 text-center text-slate-400">
          <BellOff className="w-8 h-8 mx-auto mb-2 opacity-30" strokeWidth={1} />
          <div className="text-sm">尚未設定任何警示</div>
          <div className="text-xs mt-1 mono uppercase tracking-wider">
            Click 新增 to add your first alert
          </div>
        </div>
      ) : (
        <div className="border hairline divide-y">
          {alerts.map(a => {
            const typeInfo = ALERT_TYPES.find(x => x.id === a.type);
            const target = MACRO_TARGETS.find(x => x.id === a.target);
            return (
              <div key={a.id} className={`px-5 py-3 flex items-center gap-3 ${a.enabled ? "" : "opacity-50"}`}>
                <button
                  onClick={() => handleToggle(a.id)}
                  className={`w-10 h-5 rounded-full relative transition-colors ${a.enabled ? "bg-emerald-500" : "bg-slate-300"}`}
                >
                  <div
                    className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${
                      a.enabled ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
                <div className="flex-1 min-w-0">
                  <div className="text-sm truncate">{a.name}</div>
                  <div className="text-[11px] text-slate-500 mono mt-0.5 truncate">
                    {target?.label} · {typeInfo?.label} {a.threshold}{typeInfo?.unit}
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(a.id)}
                  className="text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* 觸發歷史 */}
      {history.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-slate-600 mb-3 flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-400" />
            觸發歷史
            <span className="text-xs text-slate-400 mono font-normal">近 {history.length} 則</span>
          </h4>
          <div className="border hairline divide-y max-h-60 overflow-y-auto">
            {history.slice(0, 20).map((h, i) => (
              <div key={i} className="px-4 py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium truncate">{h.alertName}</span>
                  <span className="text-slate-400 mono shrink-0">
                    {new Date(h.triggeredAt).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
                {h.context?.value !== undefined && (
                  <div className="text-slate-500 mono mt-0.5">
                    值:{h.context.value?.toFixed(2)}
                    {h.context.changePct !== undefined && ` · ${h.context.changePct >= 0 ? "+" : ""}${h.context.changePct.toFixed(2)}%`}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="text-[11px] text-slate-400 leading-relaxed pt-4 border-t hairline">
        ※ App 每次打開或重新整理時自動檢查。警示設定存在本機,不會跨裝置同步(若需同步請聯絡開發者)。
      </div>
    </div>
  );
}

function AlertForm({ onSave, onCancel }) {
  const [type, setType] = useState(ALERT_TYPES[0].id);
  const [target, setTarget] = useState(MACRO_TARGETS[0].id);
  const [threshold, setThreshold] = useState("");
  const [name, setName] = useState("");

  const typeInfo = ALERT_TYPES.find(x => x.id === type);
  const targetInfo = MACRO_TARGETS.find(x => x.id === target);

  // 自動產生名稱
  useEffect(() => {
    if (!name && targetInfo && typeInfo && threshold) {
      const autoName = `${targetInfo.label} ${typeInfo.label.replace("總體指標", "")} ${threshold}${typeInfo.unit}`;
      setName(autoName.trim());
    }
  }, [type, target, threshold]);

  const handleSubmit = () => {
    if (!threshold || isNaN(parseFloat(threshold))) {
      alert("請輸入有效的門檻數值");
      return;
    }
    onSave({
      name: name || `${targetInfo.label} ${typeInfo.label}`,
      type,
      target,
      threshold: parseFloat(threshold),
    });
  };

  return (
    <div className="border hairline p-4 bg-slate-50 space-y-3">
      <div>
        <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">條件類型</label>
        <select
          value={type}
          onChange={e => setType(e.target.value)}
          className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
        >
          {ALERT_TYPES.map(t => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>
        <div className="text-[11px] text-slate-500 mt-1">{typeInfo?.desc}</div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">觀察指標</label>
          <select
            value={target}
            onChange={e => setTarget(e.target.value)}
            className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
          >
            {MACRO_TARGETS.map(t => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">
            門檻{typeInfo?.unit && ` (${typeInfo.unit})`}
          </label>
          <input
            type="number"
            step="0.01"
            value={threshold}
            onChange={e => setThreshold(e.target.value)}
            placeholder={typeInfo?.unit === "%" ? "例:0.5" : "例:4.5"}
            className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900 mono"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs uppercase tracking-wider text-slate-500 mono mb-1">警示名稱(選填)</label>
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="自動產生"
          className="w-full px-3 py-2 border hairline bg-white text-sm focus:outline-none focus:border-slate-900"
        />
      </div>

      <div className="flex gap-2">
        <button onClick={handleSubmit} className="flex-1 px-4 py-2 bg-slate-900 text-white text-sm hover:bg-slate-700">
          儲存
        </button>
        <button onClick={onCancel} className="px-4 py-2 border hairline text-sm hover:bg-white">
          取消
        </button>
      </div>
    </div>
  );
}
