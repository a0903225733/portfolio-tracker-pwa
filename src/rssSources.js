/**
 * RSS 新聞來源設定
 *
 * 所有來源都是公開 RSS feed,透過 rss2json 代理解 CORS。
 * 分類:
 *   tw_general - 台灣綜合財經
 *   tw_tech    - 台股科技
 *   intl       - 國際市場
 *   crypto     - 加密貨幣
 */

export const RSS_SOURCES = [
  // 台灣綜合財經
  {
    id: "cnyes_headline",
    name: "鉅亨網 · 頭條",
    url: "https://api.cnyes.com/media/api/v1/newslist/rss/headline",
    category: "tw_general",
    language: "zh-TW",
  },
  {
    id: "cnyes_tw_stock",
    name: "鉅亨網 · 台股",
    url: "https://api.cnyes.com/media/api/v1/newslist/rss/tw_stock",
    category: "tw_general",
    language: "zh-TW",
  },
  {
    id: "cnyes_tw_market",
    name: "鉅亨網 · 台灣股市",
    url: "https://api.cnyes.com/media/api/v1/newslist/rss/tw_market",
    category: "tw_general",
    language: "zh-TW",
  },
  {
    id: "udn_money",
    name: "經濟日報",
    url: "https://money.udn.com/rssfeed/news/1001/5590?ch=money",
    category: "tw_general",
    language: "zh-TW",
  },
  {
    id: "udn_stock",
    name: "經濟日報 · 股市",
    url: "https://money.udn.com/rssfeed/news/1001/5591/5612?ch=money",
    category: "tw_general",
    language: "zh-TW",
  },
  {
    id: "ctee",
    name: "工商時報",
    url: "https://ctee.com.tw/feed",
    category: "tw_general",
    language: "zh-TW",
  },
  {
    id: "ctee_stock",
    name: "工商時報 · 股市",
    url: "https://ctee.com.tw/category/real-time/stock/feed",
    category: "tw_general",
    language: "zh-TW",
  },
  {
    id: "chinatimes_money",
    name: "中時財經",
    url: "https://www.chinatimes.com/rss/realtimenews-money.xml",
    category: "tw_general",
    language: "zh-TW",
  },
  {
    id: "ltn_business",
    name: "自由財經",
    url: "https://news.ltn.com.tw/rss/business.xml",
    category: "tw_general",
    language: "zh-TW",
  },
  {
    id: "anue_us_market",
    name: "鉅亨網 · 美股",
    url: "https://api.cnyes.com/media/api/v1/newslist/rss/us_stock",
    category: "intl",
    language: "zh-TW",
  },

  // 加密貨幣
  {
    id: "cnyes_crypto",
    name: "鉅亨網 · 加密",
    url: "https://api.cnyes.com/media/api/v1/newslist/rss/crypto",
    category: "crypto",
    language: "zh-TW",
  },
  {
    id: "blocktempo",
    name: "動區動趨 BlockTempo",
    url: "https://www.blocktempo.com/feed/",
    category: "crypto",
    language: "zh-TW",
  },
];

export const CATEGORIES = [
  { id: "all", label: "全部" },
  { id: "tw_general", label: "台股" },
  { id: "intl", label: "美股國際" },
  { id: "crypto", label: "加密貨幣" },
];

const RSS2JSON = "https://api.rss2json.com/v1/api.json?rss_url=";

/**
 * 抓取單一 RSS feed
 */
export async function fetchRssSource(source, limit = 15) {
  try {
    const url = `${RSS2JSON}${encodeURIComponent(source.url)}&count=${limit}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    if (data.status !== "ok") throw new Error(data.message || "RSS parse error");

    return (data.items || []).map(item => ({
      title: item.title,
      link: item.link,
      description: item.description?.replace(/<[^>]+>/g, "").slice(0, 200),
      pubDate: item.pubDate,
      source: source.name,
      sourceId: source.id,
      category: source.category,
    }));
  } catch (e) {
    console.error(`[RSS] ${source.name} failed:`, e);
    return [];
  }
}

/**
 * 抓取多個來源並合併排序
 */
export async function fetchMultipleSources(sources, limitPerSource = 10) {
  const results = await Promise.all(
    sources.map(s => fetchRssSource(s, limitPerSource))
  );

  const all = results.flat();

  // 依發布時間排序(新的在前)
  all.sort((a, b) => {
    const da = new Date(a.pubDate).getTime() || 0;
    const db = new Date(b.pubDate).getTime() || 0;
    return db - da;
  });

  // 去重(相同標題只留一份)
  const seen = new Set();
  const unique = [];
  for (const item of all) {
    const key = item.title?.slice(0, 40);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }

  return unique;
}
