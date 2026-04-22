/**
 * Storage Shim
 *
 * 原本的 App.jsx 是寫給 Claude Artifact 環境的,用 window.storage 這個特殊 API。
 * 在 PWA 環境裡 window.storage 不存在,這個 shim 把同樣的 API 介面接到 localStorage。
 *
 * 使用方式:在 main.jsx 最早期 import,之後 App.jsx 的 window.storage.get/set/delete/list 就能正常用。
 */

if (typeof window !== "undefined" && !window.storage) {
  window.storage = {
    async get(key) {
      try {
        const value = localStorage.getItem(key);
        if (value === null) {
          // 模擬 Claude artifact 環境:不存在時 throw
          throw new Error(`Key not found: ${key}`);
        }
        return { key, value, shared: false };
      } catch (e) {
        if (e.message?.startsWith("Key not found")) throw e;
        // localStorage 被禁用或滿了
        console.error("[Storage] get failed:", e);
        throw e;
      }
    },

    async set(key, value) {
      try {
        localStorage.setItem(key, value);
        return { key, value, shared: false };
      } catch (e) {
        console.error("[Storage] set failed:", e);
        return null;
      }
    },

    async delete(key) {
      try {
        localStorage.removeItem(key);
        return { key, deleted: true, shared: false };
      } catch (e) {
        console.error("[Storage] delete failed:", e);
        return null;
      }
    },

    async list(prefix = "") {
      try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(prefix)) keys.push(k);
        }
        return { keys, prefix, shared: false };
      } catch (e) {
        console.error("[Storage] list failed:", e);
        return { keys: [], prefix, shared: false };
      }
    },
  };
}

export {};
