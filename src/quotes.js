/**
 * 股價抓取模組
 *
 * 資料源:
 *   台股:   TwSE 公開 API(免 key,有 CORS)
 *           備援 Yahoo Finance 非官方 API
 *   美股:   Yahoo Finance 查詢 API(非官方但穩定)
 *   加密:   CoinGecko 免費 API
 */

const QUOTE_CACHE_KEY = "portfolio:quotes:v1";
const CACHE_TTL = 60 * 1000; // 1 分鐘快取

// --- Cache ---
const memCache = {};

function getCached(key) {
  const entry = memCache[key];
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL) return null;
  return entry.data;
}

function setCached(key, data) {
  memCache[key] = { data, timestamp: Date.now() };
}

// --- 台股 ---

/**
 * 台股即時行情 - 用證交所 MIS API
 * API: https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=tse_2330.tw|otc_6488.tw&json=1
 */
async function fetchTwStockBatch(symbols) {
  if (symbols.length === 0) return {};

  // 證交所 API 要用 tse_XXXX.tw(上市)或 otc_XXXX.tw(上櫃)
  // 我們不知道是上市還上櫃,兩個都試
  const queries = symbols.flatMap(s => [`tse_${s}.tw`, `otc_${s}.tw`]).join("|");
  const url = `https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${queries}&json=1`;

  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();

    const result = {};
    (data.msgArray || []).forEach(item => {
      const symbol = item.c; // 股票代號
      // z=當前價, y=昨收, o=開盤, h=最高, l=最低, v=成交量
      // 若休市時 z 可能是 "-",改用昨收
      const price = item.z !== "-" ? parseFloat(item.z) : parseFloat(item.y);
      const prevClose = parseFloat(item.y);
      if (!isNaN(price) && !isNaN(prevClose)) {
        const change = price - prevClose;
        const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;
        result[symbol] = {
          symbol,
          price,
          prevClose,
          change,
          changePct,
          name: item.n,
          source: "TwSE",
          timestamp: Date.now(),
        };
      }
    });
    return result;
  } catch (e) {
    console.error("[TwStock] batch fetch failed:", e);
    return {};
  }
}

// --- 美股(Yahoo 非官方 API)---

async function fetchUsStock(symbol) {
  // Yahoo 有個 quote API:https://query1.finance.yahoo.com/v7/finance/quote?symbols=AAPL
  // 有 CORS 問題,改用代理
  // 用 allorigins.win 做 CORS 代理(免費但有時慢)
  const yahooUrl = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbol)}`;
  const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(yahooUrl)}`;

  try {
    const resp = await fetch(proxyUrl);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const quote = data?.quoteResponse?.result?.[0];
    if (!quote) return null;

    return {
      symbol: quote.symbol,
      price: quote.regularMarketPrice,
      prevClose: quote.regularMarketPreviousClose,
      change: quote.regularMarketChange,
      changePct: quote.regularMarketChangePercent,
      name: quote.longName || quote.shortName,
      source: "Yahoo",
      timestamp: Date.now(),
    };
  } catch (e) {
    console.error(`[UsStock] ${symbol} failed:`, e);
    return null;
  }
}

// --- 加密貨幣(CoinGecko)---

// 常見加密幣代號 → CoinGecko ID
const CRYPTO_ID_MAP = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  BNB: "binancecoin",
  XRP: "ripple",
  ADA: "cardano",
  DOGE: "dogecoin",
  DOT: "polkadot",
  AVAX: "avalanche-2",
  MATIC: "matic-network",
  LINK: "chainlink",
  LTC: "litecoin",
  TRX: "tron",
  ATOM: "cosmos",
  UNI: "uniswap",
  NEAR: "near",
  ARB: "arbitrum",
  OP: "optimism",
  APT: "aptos",
  SUI: "sui",
};

async function fetchCryptoBatch(symbols) {
  const ids = symbols
    .map(s => CRYPTO_ID_MAP[s.toUpperCase()] || s.toLowerCase())
    .join(",");
  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`;

  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();

    const result = {};
    symbols.forEach(s => {
      const id = CRYPTO_ID_MAP[s.toUpperCase()] || s.toLowerCase();
      const info = data[id];
      if (info) {
        const price = info.usd;
        const changePct = info.usd_24h_change || 0;
        const prevClose = changePct !== 0 ? price / (1 + changePct / 100) : price;
        const change = price - prevClose;
        result[s.toUpperCase()] = {
          symbol: s.toUpperCase(),
          price,
          prevClose,
          change,
          changePct,
          source: "CoinGecko",
          timestamp: Date.now(),
        };
      }
    });
    return result;
  } catch (e) {
    console.error("[Crypto] batch fetch failed:", e);
    return {};
  }
}

// --- 公開介面 ---

/**
 * 批次更新所有持股的即時價格
 * @param holdings - 持股陣列
 * @returns { [symbol]: quote } 以及每檔的錯誤訊息
 */
export async function fetchAllQuotes(holdings) {
  if (!holdings || holdings.length === 0) return {};

  // 按市場分組
  const byMarket = { TW: [], US: [], HK: [], CRYPTO: [] };
  holdings.forEach(h => {
    const market = h.market || "US";
    if (byMarket[market]) byMarket[market].push(h.symbol);
  });

  const results = {};

  // 台股批次抓(證交所支援 batch)
  if (byMarket.TW.length > 0) {
    const cached = byMarket.TW.filter(s => getCached(`TW:${s}`));
    const fresh = byMarket.TW.filter(s => !getCached(`TW:${s}`));
    cached.forEach(s => {
      results[s] = getCached(`TW:${s}`);
    });
    if (fresh.length > 0) {
      const twData = await fetchTwStockBatch(fresh);
      Object.entries(twData).forEach(([sym, quote]) => {
        results[sym] = quote;
        setCached(`TW:${sym}`, quote);
      });
    }
  }

  // 美股(Yahoo)- 逐個抓(批次支援但有代理限制)
  if (byMarket.US.length > 0) {
    await Promise.all(
      byMarket.US.map(async s => {
        const cacheKey = `US:${s}`;
        const cached = getCached(cacheKey);
        if (cached) {
          results[s] = cached;
          return;
        }
        const quote = await fetchUsStock(s);
        if (quote) {
          results[s] = quote;
          setCached(cacheKey, quote);
        }
      })
    );
  }

  // 加密貨幣批次
  if (byMarket.CRYPTO.length > 0) {
    const cached = byMarket.CRYPTO.filter(s => getCached(`CRYPTO:${s}`));
    const fresh = byMarket.CRYPTO.filter(s => !getCached(`CRYPTO:${s}`));
    cached.forEach(s => {
      results[s] = getCached(`CRYPTO:${s}`);
    });
    if (fresh.length > 0) {
      const cryptoData = await fetchCryptoBatch(fresh);
      Object.entries(cryptoData).forEach(([sym, quote]) => {
        results[sym] = quote;
        setCached(`CRYPTO:${sym}`, quote);
      });
    }
  }

  // 港股(目前用 Yahoo)
  if (byMarket.HK.length > 0) {
    await Promise.all(
      byMarket.HK.map(async s => {
        const cacheKey = `HK:${s}`;
        const cached = getCached(cacheKey);
        if (cached) {
          results[s] = cached;
          return;
        }
        // Yahoo 港股要加 .HK 後綴
        const yahooSymbol = s.includes(".") ? s : `${s.padStart(4, "0")}.HK`;
        const quote = await fetchUsStock(yahooSymbol);
        if (quote) {
          results[s] = quote;
          setCached(cacheKey, quote);
        }
      })
    );
  }

  return results;
}
