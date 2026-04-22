/**
 * Supabase 雲端同步模組
 *
 * 策略:
 * - 本地先讀(即時顯示)→ 背景從雲端拉最新 → 合併以最新更新時間為準
 * - 本地變更 → 立即寫本地 → 背景推送雲端 → 失敗自動重試
 * - 離線能用,連回網自動補同步
 */

import { createClient } from "@supabase/supabase-js";

const CONFIG_KEY = "portfolio:sync:config:v1";

// --- 設定管理 ---

export async function getSyncConfig() {
  try {
    const res = await window.storage.get(CONFIG_KEY);
    return res?.value ? JSON.parse(res.value) : null;
  } catch {
    return null;
  }
}

export async function saveSyncConfig(config) {
  try {
    await window.storage.set(CONFIG_KEY, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}

export async function clearSyncConfig() {
  try {
    await window.storage.delete(CONFIG_KEY);
    return true;
  } catch {
    return false;
  }
}

// --- Supabase Client 管理 ---

let _client = null;
let _currentConfig = null;

export function getClient(config) {
  if (!config?.url || !config?.anonKey) return null;

  // 設定變了才重建 client
  if (
    !_client ||
    _currentConfig?.url !== config.url ||
    _currentConfig?.anonKey !== config.anonKey
  ) {
    _client = createClient(config.url, config.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
    _currentConfig = config;
  }

  return _client;
}

// --- 認證 ---

export async function signInWithEmail(config, email) {
  const client = getClient(config);
  if (!client) throw new Error("Supabase 未設定");

  const { error } = await client.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: window.location.origin,
    },
  });

  if (error) throw error;
  return { success: true };
}

export async function signOut(config) {
  const client = getClient(config);
  if (!client) return;
  await client.auth.signOut();
}

export async function getSession(config) {
  const client = getClient(config);
  if (!client) return null;

  const { data } = await client.auth.getSession();
  return data?.session || null;
}

export function subscribeAuthChanges(config, callback) {
  const client = getClient(config);
  if (!client) return () => {};

  const { data } = client.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });

  return () => data.subscription.unsubscribe();
}

// --- 資料同步 ---

/**
 * 從雲端拉取持股
 * @returns { holdings, history } 或 null(未登入 / 失敗)
 */
export async function pullFromCloud(config) {
  const client = getClient(config);
  if (!client) return null;

  const session = await getSession(config);
  if (!session?.user) return null;

  const userId = session.user.id;

  try {
    const [holdingsRes, historyRes] = await Promise.all([
      client
        .from("portfolio_holdings")
        .select("data, updated_at")
        .eq("user_id", userId)
        .maybeSingle(),
      client
        .from("portfolio_history")
        .select("data, updated_at")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

    return {
      holdings: holdingsRes.data?.data || null,
      holdingsUpdatedAt: holdingsRes.data?.updated_at || null,
      history: historyRes.data?.data || null,
      historyUpdatedAt: historyRes.data?.updated_at || null,
    };
  } catch (e) {
    console.error("[Sync] Pull failed:", e);
    return null;
  }
}

/**
 * 推送持股到雲端
 */
export async function pushHoldings(config, holdings) {
  const client = getClient(config);
  if (!client) return false;

  const session = await getSession(config);
  if (!session?.user) return false;

  const userId = session.user.id;

  try {
    const { error } = await client.from("portfolio_holdings").upsert(
      {
        user_id: userId,
        data: holdings,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (error) throw error;
    return true;
  } catch (e) {
    console.error("[Sync] Push holdings failed:", e);
    return false;
  }
}

/**
 * 推送歷史市值到雲端
 */
export async function pushHistory(config, history) {
  const client = getClient(config);
  if (!client) return false;

  const session = await getSession(config);
  if (!session?.user) return false;

  const userId = session.user.id;

  try {
    const { error } = await client.from("portfolio_history").upsert(
      {
        user_id: userId,
        data: history,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (error) throw error;
    return true;
  } catch (e) {
    console.error("[Sync] Push history failed:", e);
    return false;
  }
}

/**
 * 推送績效設定與投入紀錄
 */
export async function pushPerformance(config, performance) {
  const client = getClient(config);
  if (!client) return false;

  const session = await getSession(config);
  if (!session?.user) return false;

  try {
    const { error } = await client.from("portfolio_performance").upsert(
      {
        user_id: session.user.id,
        data: performance,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
    if (error) throw error;
    return true;
  } catch (e) {
    console.error("[Sync] Push performance failed:", e);
    return false;
  }
}

/**
 * 推送交易日誌筆記
 */
export async function pushJournal(config, journal) {
  const client = getClient(config);
  if (!client) return false;

  const session = await getSession(config);
  if (!session?.user) return false;

  try {
    const { error } = await client.from("portfolio_journal").upsert(
      {
        user_id: session.user.id,
        data: journal,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
    if (error) throw error;
    return true;
  } catch (e) {
    console.error("[Sync] Push journal failed:", e);
    return false;
  }
}

/**
 * 推送晨報資料
 */
export async function pushBriefings(config, briefings) {
  const client = getClient(config);
  if (!client) return false;

  const session = await getSession(config);
  if (!session?.user) return false;

  try {
    const { error } = await client.from("portfolio_briefings").upsert(
      {
        user_id: session.user.id,
        data: briefings,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
    if (error) throw error;
    return true;
  } catch (e) {
    console.error("[Sync] Push briefings failed:", e);
    return false;
  }
}

/**
 * 從雲端拉取所有資料(持股 + 歷史 + 績效 + 日誌 + 晨報)
 */
export async function pullAllFromCloud(config) {
  const client = getClient(config);
  if (!client) return null;

  const session = await getSession(config);
  if (!session?.user) return null;

  const userId = session.user.id;

  try {
    const [holdings, history, performance, journal, briefings] = await Promise.all([
      client.from("portfolio_holdings").select("data, updated_at").eq("user_id", userId).maybeSingle(),
      client.from("portfolio_history").select("data, updated_at").eq("user_id", userId).maybeSingle(),
      client.from("portfolio_performance").select("data, updated_at").eq("user_id", userId).maybeSingle(),
      client.from("portfolio_journal").select("data, updated_at").eq("user_id", userId).maybeSingle(),
      client.from("portfolio_briefings").select("data, updated_at").eq("user_id", userId).maybeSingle(),
    ]);

    return {
      holdings: holdings.data?.data || null,
      holdingsUpdatedAt: holdings.data?.updated_at || null,
      history: history.data?.data || null,
      historyUpdatedAt: history.data?.updated_at || null,
      performance: performance.data?.data || null,
      performanceUpdatedAt: performance.data?.updated_at || null,
      journal: journal.data?.data || null,
      journalUpdatedAt: journal.data?.updated_at || null,
      briefings: briefings.data?.data || null,
      briefingsUpdatedAt: briefings.data?.updated_at || null,
    };
  } catch (e) {
    console.error("[Sync] Pull all failed:", e);
    return null;
  }
}
