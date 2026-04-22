/**
 * 警示系統
 *
 * 支援的觸發條件:
 *   macro_pct_abs - 總體指標單日漲跌幅絕對值超過 X%
 *   macro_value_above - 總體指標數值高於 X
 *   macro_value_below - 總體指標數值低於 X
 *   holding_pct_abs - 持股當日漲跌幅超過 X%
 */

const ALERTS_KEY = "portfolio:alerts:v1";
const TRIGGERED_KEY = "portfolio:alerts:triggered:v1";

export const ALERT_TYPES = [
  {
    id: "macro_pct_abs",
    label: "總體指標單日波動",
    desc: "例:USD/TWD 單日漲跌超過 0.5%",
    needsTarget: true,
    needsThreshold: true,
    unit: "%",
  },
  {
    id: "macro_value_above",
    label: "總體指標數值高於",
    desc: "例:美債 10Y 殖利率高於 4.5%",
    needsTarget: true,
    needsThreshold: true,
    unit: "",
  },
  {
    id: "macro_value_below",
    label: "總體指標數值低於",
    desc: "例:S&P 500 低於 5500",
    needsTarget: true,
    needsThreshold: true,
    unit: "",
  },
];

export const MACRO_TARGETS = [
  { id: "10ustnote.b", label: "美債 10Y" },
  { id: "dx.c", label: "美元指數" },
  { id: "usdtwd", label: "USD/TWD" },
  { id: "^spx", label: "S&P 500" },
  { id: "^twii", label: "加權指數" },
];

export async function getAlerts() {
  try {
    const res = await window.storage.get(ALERTS_KEY);
    return res?.value ? JSON.parse(res.value) : [];
  } catch {
    return [];
  }
}

export async function saveAlerts(alerts) {
  try {
    await window.storage.set(ALERTS_KEY, JSON.stringify(alerts));
    return true;
  } catch {
    return false;
  }
}

export async function getTriggeredHistory() {
  try {
    const res = await window.storage.get(TRIGGERED_KEY);
    return res?.value ? JSON.parse(res.value) : [];
  } catch {
    return [];
  }
}

async function recordTriggered(alert, context) {
  try {
    const history = await getTriggeredHistory();
    const next = [
      {
        alertId: alert.id,
        alertName: alert.name,
        triggeredAt: new Date().toISOString(),
        context,
      },
      ...history,
    ].slice(0, 50); // 最多保留 50 筆

    await window.storage.set(TRIGGERED_KEY, JSON.stringify(next));
  } catch {}
}

/**
 * 檢查所有啟用的警示,回傳觸發中的警示
 * @param macroData - { [symbol]: { close, changePct, ... } }
 * @returns [{ alert, context }]
 */
export async function checkAlerts(macroData) {
  const alerts = await getAlerts();
  const triggered = [];

  for (const alert of alerts) {
    if (!alert.enabled) continue;

    const quote = macroData[alert.target];
    if (!quote) continue;

    let isTriggered = false;
    let context = {};

    switch (alert.type) {
      case "macro_pct_abs":
        if (Math.abs(quote.changePct) >= parseFloat(alert.threshold)) {
          isTriggered = true;
          context = {
            value: quote.close,
            changePct: quote.changePct,
            threshold: alert.threshold,
          };
        }
        break;
      case "macro_value_above":
        if (quote.close > parseFloat(alert.threshold)) {
          isTriggered = true;
          context = {
            value: quote.close,
            threshold: alert.threshold,
          };
        }
        break;
      case "macro_value_below":
        if (quote.close < parseFloat(alert.threshold)) {
          isTriggered = true;
          context = {
            value: quote.close,
            threshold: alert.threshold,
          };
        }
        break;
    }

    if (isTriggered) {
      triggered.push({ alert, context });
      // 避免短時間重複記錄同一則
      const history = await getTriggeredHistory();
      const lastSame = history.find(h => h.alertId === alert.id);
      if (!lastSame || (Date.now() - new Date(lastSame.triggeredAt).getTime()) > 60 * 60 * 1000) {
        await recordTriggered(alert, context);
      }
    }
  }

  return triggered;
}

/**
 * 瀏覽器推播(選配,iOS 16.4+ 支援,需使用者授權)
 */
export async function requestNotificationPermission() {
  if (!("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  const result = await Notification.requestPermission();
  return result;
}

export function sendBrowserNotification(title, body) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    new Notification(title, {
      body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: "portfolio-alert",
    });
  } catch (e) {
    console.error("[Alert] notification failed:", e);
  }
}
