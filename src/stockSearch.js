/**
 * 股票搜尋模組 v2
 *
 * 架構:
 * 1. 內建精選清單(約 500 檔熱門,啟動即可用)
 * 2. 首次連網時自動下載完整清單:
 *    - 台股:從證交所公開 ISIN 表抓(約 2000 檔)
 *    - 美股:從 Nasdaq Trader 公開清單抓(約 7000 檔)
 * 3. 下載完存 localStorage,7 天內不重抓
 * 4. 離線時用內建 + 上次下載的清單
 */

const FULL_LIST_CACHE_KEY = "portfolio:fullStockList:v1";
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 天

// ========== 內建精選清單(始終可用)==========

export const TW_BUILTIN = [
  // 半導體
  ["2330","台積電","半導體"],["2303","聯電","半導體"],["2454","聯發科","半導體"],
  ["3008","大立光","光學"],["3034","聯詠","半導體"],["2379","瑞昱","半導體"],
  ["3711","日月光投控","半導體"],["6488","環球晶","半導體"],["6415","矽力-KY","半導體"],
  ["3443","創意","半導體"],["5274","信驊","半導體"],["2344","華邦電","半導體"],
  ["2408","南亞科","半導體"],["3661","世芯-KY","半導體"],["8069","元太","電子紙"],
  ["6669","緯穎","伺服器"],["3017","奇鋐","散熱"],["3533","嘉澤","連接器"],
  ["2449","京元電子","半導體"],["2441","超豐","半導體"],["3529","力旺","半導體"],
  ["3035","智原","半導體"],["3014","聯陽","半導體"],["2458","義隆","半導體"],
  ["3227","原相","半導體"],["3545","敦泰","半導體"],
  // AI 伺服器 / 電子
  ["2317","鴻海","電子"],["2308","台達電","電子"],["2382","廣達","AI伺服器"],
  ["2357","華碩","電子"],["2353","宏碁","電子"],["2376","技嘉","AI伺服器"],
  ["2356","英業達","伺服器"],["2377","微星","電子"],["3231","緯創","伺服器"],
  ["2395","研華","工業電腦"],["3515","華擎","電子"],["2324","仁寶","電子"],
  ["2354","鴻準","電子"],["3005","神基","工業電腦"],["3022","威強電","工業電腦"],
  ["2301","光寶科","電子"],["2312","金寶","電子"],["3023","信邦","電子"],
  ["3706","神達","電子"],["2385","群光","電子"],
  // PCB
  ["2313","華通","PCB"],["2383","台光電","PCB"],["3037","欣興","PCB"],
  ["8046","南電","PCB"],["2316","楠梓電","PCB"],["2367","燿華","PCB"],
  ["2368","金像電","PCB"],["3044","健鼎","PCB"],["3189","景碩","IC載板"],
  ["4958","臻鼎-KY","PCB"],
  // 網通
  ["2345","智邦","網通"],["3596","智易","網通"],["3380","明泰","網通"],
  ["3704","合勤控","網通"],["3491","昇達科","網通"],["3558","神準","網通"],
  // 被動元件
  ["2327","國巨","被動元件"],["2375","凱美","被動元件"],["2492","華新科","被動元件"],
  ["2428","興勤","被動元件"],["2456","奇力新","被動元件"],["3026","禾伸堂","被動元件"],
  ["3042","晶技","被動元件"],
  // 光電/面板/LED
  ["2409","友達","面板"],["3481","群創","面板"],["2448","晶電","LED"],
  ["2393","億光","LED"],["3406","玉晶光","光學"],["3019","亞光","光學"],
  // 金融
  ["2882","國泰金","金融"],["2881","富邦金","金融"],["2891","中信金","金融"],
  ["2884","玉山金","金融"],["2886","兆豐金","金融"],["2885","元大金","金融"],
  ["2892","第一金","金融"],["2880","華南金","金融"],["2883","開發金","金融"],
  ["5880","合庫金","金融"],["2887","台新金","金融"],["2890","永豐金","金融"],
  ["2888","新光金","金融"],["2889","國票金","金融"],["5876","上海商銀","金融"],
  ["2812","台中銀","金融"],["2801","彰銀","金融"],["2834","臺企銀","金融"],
  ["2823","中壽","金融"],["2867","三商壽","金融"],
  // 傳產/塑化/食品
  ["1301","台塑","塑化"],["1303","南亞","塑化"],["1326","台化","塑化"],
  ["6505","台塑化","塑化"],["1101","台泥","水泥"],["1102","亞泥","水泥"],
  ["2002","中鋼","鋼鐵"],["1216","統一","食品"],["1227","佳格","食品"],
  ["2201","裕隆","汽車"],["2207","和泰車","汽車"],["1476","儒鴻","紡織"],
  ["1477","聚陽","紡織"],["1504","東元","機電"],["2049","上銀","機械"],
  ["1590","亞德客-KY","機電"],["1519","華城","機電"],["1513","中興電","機電"],
  // 電信/民生
  ["2412","中華電","電信"],["3045","台灣大","電信"],["4904","遠傳","電信"],
  ["2609","陽明","航運"],["2603","長榮","航運"],["2615","萬海","航運"],
  ["2618","長榮航","航空"],["2610","華航","航空"],["2634","漢翔","航太"],
  ["2912","統一超","零售"],["2915","潤泰全","百貨"],
  // 生技/醫療
  ["4105","東洋","生技"],["4174","浩鼎","生技"],["6446","藥華藥","生技"],
  ["1795","美時","生技"],["4736","泰博","生技"],["1707","葡萄王","生技"],
  ["1789","神隆","生技"],
  // 熱門 ETF
  ["0050","元大台灣50","ETF"],["0056","元大高股息","ETF"],["00878","國泰永續高股息","ETF"],
  ["00919","群益台灣精選高息","ETF"],["00929","復華台灣科技優息","ETF"],
  ["00940","元大台灣價值高息","ETF"],["006208","富邦台50","ETF"],
  ["00692","富邦公司治理","ETF"],["00713","元大台灣高息低波","ETF"],
  ["00757","統一FANG+","ETF"],["00670L","富邦NASDAQ正2","ETF"],
  ["00679B","元大美債20年","ETF"],["00687B","國泰20年美債","ETF"],
  ["00891","中信關鍵半導體","ETF"],["00892","富邦台灣半導體","ETF"],
  ["00900","富邦特選高股息30","ETF"],["00904","新光臺灣半導體30","ETF"],
  ["00915","凱基優選高股息30","ETF"],["00918","大華優利高填息30","ETF"],
  ["00922","國泰台灣領袖50","ETF"],["00923","群益台ESG低碳50","ETF"],
  ["00927","群益半導體收益","ETF"],["00930","永豐ESG低碳高息","ETF"],
  ["00932","兆豐永續高息等權","ETF"],["00934","中信成長高股息","ETF"],
  ["00936","台新永續高息中小","ETF"],["00939","統一台灣高息動能","ETF"],
  ["00943","兆豐台灣電子成長","ETF"],["00946","群益科技高息成長","ETF"],
  ["00947","台新臺灣IC設計動能","ETF"],
];

export const US_BUILTIN = [
  // Magnificent 7 + 大型科技
  ["AAPL","Apple","科技"],["MSFT","Microsoft","科技"],["GOOGL","Alphabet","科技"],
  ["GOOG","Alphabet","科技"],["AMZN","Amazon","科技"],["META","Meta","科技"],
  ["NVDA","NVIDIA","半導體"],["TSLA","Tesla","電動車"],
  // 半導體
  ["AMD","AMD","半導體"],["INTC","Intel","半導體"],["AVGO","Broadcom","半導體"],
  ["QCOM","Qualcomm","半導體"],["TXN","Texas Instruments","半導體"],
  ["MU","Micron","半導體"],["ASML","ASML","半導體"],["TSM","TSMC ADR","半導體"],
  ["ARM","ARM Holdings","半導體"],["SMCI","Super Micro","伺服器"],
  ["MRVL","Marvell","半導體"],["ADI","Analog Devices","半導體"],
  ["NXPI","NXP","半導體"],["LRCX","Lam Research","半導體設備"],
  ["AMAT","Applied Materials","半導體設備"],["KLAC","KLA","半導體設備"],
  ["MCHP","Microchip","半導體"],["ON","ON Semiconductor","半導體"],
  // 軟體 / SaaS
  ["ORCL","Oracle","軟體"],["CRM","Salesforce","軟體"],["ADBE","Adobe","軟體"],
  ["NOW","ServiceNow","軟體"],["INTU","Intuit","軟體"],["SAP","SAP","軟體"],
  ["PANW","Palo Alto","資安"],["CRWD","CrowdStrike","資安"],["FTNT","Fortinet","資安"],
  ["SNOW","Snowflake","雲端"],["NET","Cloudflare","雲端"],["DDOG","Datadog","軟體"],
  ["MDB","MongoDB","軟體"],["ZS","Zscaler","資安"],["TEAM","Atlassian","軟體"],
  ["SHOP","Shopify","電商"],["SQ","Block","金融科技"],["PYPL","PayPal","金融科技"],
  ["UBER","Uber","共享"],["LYFT","Lyft","共享"],["ABNB","Airbnb","旅遊"],
  ["NFLX","Netflix","串流"],["SPOT","Spotify","串流"],["DIS","Disney","娛樂"],
  ["RBLX","Roblox","遊戲"],["EA","EA","遊戲"],["TTWO","Take-Two","遊戲"],
  // AI 相關
  ["PLTR","Palantir","AI"],["AI","C3.ai","AI"],["PATH","UiPath","AI"],
  ["SOUN","SoundHound","AI"],
  // 金融
  ["BRK.B","Berkshire Hathaway","金融"],["JPM","JPMorgan","金融"],
  ["BAC","Bank of America","金融"],["WFC","Wells Fargo","金融"],
  ["GS","Goldman Sachs","金融"],["MS","Morgan Stanley","金融"],
  ["C","Citigroup","金融"],["V","Visa","金融"],["MA","Mastercard","金融"],
  ["AXP","American Express","金融"],["BLK","BlackRock","金融"],
  ["SCHW","Schwab","金融"],["COF","Capital One","金融"],
  ["HOOD","Robinhood","金融科技"],["COIN","Coinbase","加密"],
  // 消費/零售
  ["WMT","Walmart","零售"],["COST","Costco","零售"],["HD","Home Depot","零售"],
  ["LOW","Lowe's","零售"],["TGT","Target","零售"],["NKE","Nike","運動"],
  ["LULU","Lululemon","運動"],["SBUX","Starbucks","餐飲"],["MCD","McDonald's","餐飲"],
  ["CMG","Chipotle","餐飲"],["BKNG","Booking","旅遊"],["MAR","Marriott","觀光"],
  ["F","Ford","汽車"],["GM","General Motors","汽車"],["RIVN","Rivian","電動車"],
  ["LCID","Lucid","電動車"],["NIO","蔚來","電動車"],["XPEV","小鵬","電動車"],
  ["LI","理想","電動車"],
  // 消費必需
  ["PG","P&G","消費"],["KO","Coca-Cola","飲料"],["PEP","PepsiCo","飲料"],
  ["CL","Colgate","消費"],["MDLZ","Mondelez","食品"],["MO","Altria","菸草"],
  ["PM","Philip Morris","菸草"],
  // 醫療/生技
  ["JNJ","Johnson & Johnson","醫療"],["LLY","Eli Lilly","生技"],["UNH","UnitedHealth","醫療"],
  ["PFE","Pfizer","生技"],["MRK","Merck","生技"],["ABBV","AbbVie","生技"],
  ["TMO","Thermo Fisher","醫療"],["DHR","Danaher","醫療"],["ABT","Abbott","醫療"],
  ["BMY","Bristol-Myers","生技"],["GILD","Gilead","生技"],["AMGN","Amgen","生技"],
  ["REGN","Regeneron","生技"],["VRTX","Vertex","生技"],["MRNA","Moderna","生技"],
  ["NVO","Novo Nordisk","生技"],
  // 能源
  ["XOM","ExxonMobil","能源"],["CVX","Chevron","能源"],["COP","ConocoPhillips","能源"],
  ["SLB","Schlumberger","能源"],["OXY","Occidental","能源"],
  // 工業
  ["BA","Boeing","航空製造"],["CAT","Caterpillar","機械"],["DE","Deere","農機"],
  ["LMT","Lockheed Martin","國防"],["RTX","Raytheon","國防"],["NOC","Northrop","國防"],
  ["HON","Honeywell","工業"],["MMM","3M","工業"],["GE","GE","工業"],
  ["UPS","UPS","物流"],["FDX","FedEx","物流"],
  // 電信/媒體
  ["T","AT&T","電信"],["VZ","Verizon","電信"],["TMUS","T-Mobile","電信"],
  ["CMCSA","Comcast","媒體"],
  // 熱門 ETF
  ["SPY","SPDR S&P 500","ETF"],["QQQ","Invesco QQQ","ETF"],
  ["VOO","Vanguard S&P 500","ETF"],["VTI","Vanguard Total Stock","ETF"],
  ["IVV","iShares Core S&P 500","ETF"],["DIA","SPDR Dow Jones","ETF"],
  ["IWM","iShares Russell 2000","ETF"],["EFA","iShares MSCI EAFE","ETF"],
  ["EEM","iShares Emerging Markets","ETF"],["AGG","iShares Aggregate Bond","ETF"],
  ["BND","Vanguard Total Bond","ETF"],["TLT","iShares 20+ Year Treasury","ETF"],
  ["GLD","SPDR Gold","ETF"],["SLV","iShares Silver","ETF"],
  ["XLK","Technology Select","ETF"],["XLF","Financial Select","ETF"],
  ["XLE","Energy Select","ETF"],["XLV","Health Care Select","ETF"],
  ["SOXX","iShares Semi","ETF"],["SMH","VanEck Semi","ETF"],
  ["ARKK","ARK Innovation","ETF"],["TQQQ","ProShares UltraPro QQQ","ETF"],
  ["SCHD","Schwab US Dividend","ETF"],["JEPI","JPMorgan Equity Premium","ETF"],
  ["JEPQ","JPMorgan Nasdaq Premium","ETF"],["VNQ","Vanguard Real Estate","ETF"],
];

export const CRYPTO_LIST = [
  ["BTC","Bitcoin","比特幣"],["ETH","Ethereum","以太幣"],["SOL","Solana","索拉納"],
  ["BNB","BNB","幣安幣"],["XRP","XRP","瑞波幣"],["ADA","Cardano","卡爾達諾"],
  ["DOGE","Dogecoin","狗狗幣"],["DOT","Polkadot","波卡"],["AVAX","Avalanche","雪崩"],
  ["MATIC","Polygon","多邊形"],["LINK","Chainlink","鏈結"],["LTC","Litecoin","萊特幣"],
  ["TRX","Tron","波場"],["ATOM","Cosmos","宇宙"],["UNI","Uniswap","Uniswap"],
  ["NEAR","NEAR Protocol","NEAR"],["ARB","Arbitrum","Arbitrum"],["OP","Optimism","Optimism"],
  ["APT","Aptos","Aptos"],["SUI","Sui","Sui"],["FIL","Filecoin","Filecoin"],
  ["SHIB","Shiba Inu","Shiba"],["PEPE","Pepe","Pepe"],["WIF","dogwifhat","dogwifhat"],
];

// ========== 完整清單動態載入 ==========

let _tw_full = null;
let _us_full = null;
let _loading = false;
let _loadPromise = null;

/**
 * 台股完整清單(證交所 + 櫃買中心 ISIN)
 */
async function fetchTwFullList() {
  try {
    const proxy = "https://api.allorigins.win/raw?url=";
    const urls = [
      "https://isin.twse.com.tw/isin/C_public.jsp?strMode=2", // 上市
      "https://isin.twse.com.tw/isin/C_public.jsp?strMode=4", // 上櫃
    ];

    const lists = [];
    for (const url of urls) {
      try {
        const resp = await fetch(proxy + encodeURIComponent(url));
        if (!resp.ok) continue;
        // ISIN API 是 Big5 編碼,透過 arrayBuffer 轉碼
        const buffer = await resp.arrayBuffer();
        const decoder = new TextDecoder("big5");
        const html = decoder.decode(buffer);

        const parser = new DOMParser();
        const doc = parser.parseFromString(html, "text/html");
        const rows = doc.querySelectorAll("tr");
        rows.forEach(row => {
          const cells = row.querySelectorAll("td");
          if (cells.length < 5) return;
          const codeName = cells[0]?.textContent?.trim() || "";
          const category = cells[4]?.textContent?.trim() || "";
          const match = codeName.match(/^(\S+?)[\s　]+(.+)$/);
          if (!match) return;
          const [, code, name] = match;
          // 只保留 4-6 位純數字(一般股票、ETF)
          if (/^\d{4,6}[A-Z]?$/.test(code)) {
            lists.push([code, name, category]);
          }
        });
      } catch (e) {
        console.error(`[StockList] TW ${url} failed:`, e);
      }
    }
    return lists;
  } catch (e) {
    console.error("[StockList] TW fetch failed:", e);
    return [];
  }
}

/**
 * 美股完整清單(Nasdaq Trader)
 */
async function fetchUsFullList() {
  try {
    const proxy = "https://api.allorigins.win/raw?url=";
    const urls = [
      "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt",
      "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt",
    ];

    const list = [];
    for (const url of urls) {
      try {
        const resp = await fetch(proxy + encodeURIComponent(url));
        if (!resp.ok) continue;
        const text = await resp.text();

        const lines = text.split("\n");
        if (lines.length < 2) continue;
        const header = lines[0].split("|");
        const symbolIdx = header.indexOf("Symbol") >= 0 ? header.indexOf("Symbol") : header.indexOf("ACT Symbol");
        const nameIdx = header.indexOf("Security Name");
        const etfIdx = header.indexOf("ETF");
        if (symbolIdx < 0 || nameIdx < 0) continue;

        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split("|");
          const symbol = cols[symbolIdx]?.trim();
          const name = cols[nameIdx]?.trim();
          const isEtf = cols[etfIdx]?.trim() === "Y";
          if (symbol && name && !symbol.includes("$") && !symbol.includes("File Creation") && symbol.length < 10) {
            list.push([symbol, name, isEtf ? "ETF" : ""]);
          }
        }
      } catch (e) {
        console.error(`[StockList] US ${url} failed:`, e);
      }
    }
    return list;
  } catch (e) {
    console.error("[StockList] US fetch failed:", e);
    return [];
  }
}

/**
 * 確保完整清單已載入
 */
export async function ensureFullLists() {
  if (_tw_full && _us_full) return;
  if (_loadPromise) return _loadPromise;

  _loadPromise = (async () => {
    _loading = true;

    // 快取優先
    try {
      const cached = await window.storage.get(FULL_LIST_CACHE_KEY);
      if (cached?.value) {
        const parsed = JSON.parse(cached.value);
        const age = Date.now() - parsed.timestamp;
        if (age < CACHE_TTL) {
          _tw_full = parsed.tw || [];
          _us_full = parsed.us || [];
          _loading = false;
          return;
        }
      }
    } catch {}

    // 從網路抓
    try {
      const [twList, usList] = await Promise.all([
        fetchTwFullList(),
        fetchUsFullList(),
      ]);

      _tw_full = twList;
      _us_full = usList;

      try {
        await window.storage.set(FULL_LIST_CACHE_KEY, JSON.stringify({
          tw: twList,
          us: usList,
          timestamp: Date.now(),
        }));
      } catch (e) {
        // storage quota 可能不夠,就算沒存快取也無所謂
        console.warn("[StockList] cache save failed:", e);
      }
    } catch (e) {
      console.error("[StockList] load failed:", e);
      _tw_full = _tw_full || [];
      _us_full = _us_full || [];
    } finally {
      _loading = false;
    }
  })();

  return _loadPromise;
}

export function getListStatus() {
  return {
    twCount: _tw_full?.length || 0,
    usCount: _us_full?.length || 0,
    loaded: !!_tw_full && !!_us_full,
    loading: _loading,
  };
}

// ========== 搜尋入口 ==========

export async function searchStocks(query, markets = ["TW", "US", "CRYPTO"]) {
  if (!query || query.length < 1) return [];

  const q = query.trim().toLowerCase();
  const results = [];
  const seen = new Set();

  const pushUnique = (item) => {
    const key = `${item.market}:${item.symbol}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push(item);
  };

  // 背景觸發完整清單載入
  ensureFullLists();

  // 1. 先搜內建
  if (markets.includes("TW")) {
    TW_BUILTIN.forEach(([symbol, name, category]) => {
      if (symbol.toLowerCase().includes(q) || name.toLowerCase().includes(q)) {
        pushUnique({
          symbol, name, market: "TW", category,
          displayName: `${symbol} ${name}`, isBuiltin: true,
        });
      }
    });
  }

  if (markets.includes("US")) {
    US_BUILTIN.forEach(([symbol, name, category]) => {
      if (symbol.toLowerCase().includes(q) || name.toLowerCase().includes(q)) {
        pushUnique({
          symbol, name, market: "US", category,
          displayName: `${symbol} ${name}`, isBuiltin: true,
        });
      }
    });
  }

  if (markets.includes("CRYPTO")) {
    CRYPTO_LIST.forEach(([symbol, nameEn, nameZh]) => {
      if (
        symbol.toLowerCase().includes(q) ||
        nameEn.toLowerCase().includes(q) ||
        nameZh.toLowerCase().includes(q)
      ) {
        pushUnique({
          symbol, name: nameEn, market: "CRYPTO",
          displayName: `${symbol} ${nameEn} (${nameZh})`, isBuiltin: true,
        });
      }
    });
  }

  // 2. 搜完整清單(若已載入)
  if (markets.includes("TW") && _tw_full) {
    _tw_full.forEach(([symbol, name, category]) => {
      if (symbol.toLowerCase().includes(q) || name.toLowerCase().includes(q)) {
        pushUnique({
          symbol, name, market: "TW", category,
          displayName: `${symbol} ${name}`,
        });
      }
    });
  }

  if (markets.includes("US") && _us_full) {
    _us_full.forEach(([symbol, name, category]) => {
      if (symbol.toLowerCase().includes(q) || name.toLowerCase().includes(q)) {
        pushUnique({
          symbol, name, market: "US", category,
          displayName: `${symbol} ${name}`,
        });
      }
    });
  }

  // 3. 完整清單還沒載入,美股 fallback 到 Yahoo 線上搜尋
  if (markets.includes("US") && !_us_full && q.length >= 1) {
    try {
      const yahooUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`;
      const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(yahooUrl)}`;
      const resp = await fetch(proxyUrl);
      if (resp.ok) {
        const data = await resp.json();
        (data.quotes || []).forEach(item => {
          if (item.quoteType === "EQUITY") {
            pushUnique({
              symbol: item.symbol,
              name: item.longname || item.shortname || item.symbol,
              market: "US",
              category: item.sector || "",
              displayName: `${item.symbol} ${item.longname || item.shortname || ""}`,
            });
          }
        });
      }
    } catch {}
  }

  // 排序
  results.sort((a, b) => {
    const aExact = a.symbol.toLowerCase() === q ? 1 : 0;
    const bExact = b.symbol.toLowerCase() === q ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    const aBuiltin = a.isBuiltin ? 1 : 0;
    const bBuiltin = b.isBuiltin ? 1 : 0;
    if (aBuiltin !== bBuiltin) return bBuiltin - aBuiltin;
    return a.symbol.length - b.symbol.length;
  });

  return results.slice(0, 20);
}
