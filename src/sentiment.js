/**
 * 新聞標題情緒分類器
 *
 * 使用繁體中文財經關鍵字詞典,把標題分類為:
 *   bullish(利多) / bearish(利空) / neutral(中立)
 *
 * 演算法:
 * 1. 計算標題中出現的利多詞 vs 利空詞數量
 * 2. 考慮「不」「無」「未」等否定詞會翻轉情緒
 * 3. 多的那邊贏,平手或都沒有 → neutral
 */

// 利多關鍵字(按強度分組)
const BULLISH_KEYWORDS = {
  strong: [
    "暴漲", "狂漲", "飆漲", "噴出", "噴了", "大漲", "爆衝", "漲停",
    "創高", "歷史新高", "新高", "攻頂", "突破", "續強", "強攻",
    "大賺", "賺翻", "獲利爆棚", "獲利創高",
    "all in", "ALLIN", "賺爛",
  ],
  medium: [
    "上漲", "上攻", "走揚", "走高", "走強", "拉升", "拉抬", "彈升",
    "回升", "反彈", "收紅", "收漲", "翻紅", "翻揚",
    "利多", "樂觀", "看好", "看多", "買進", "建議買進", "加碼",
    "獲利成長", "營收成長", "財報亮眼", "超乎預期", "優於預期",
    "訂單滿載", "旺季", "產能滿載", "供不應求", "大單", "拿下訂單",
    "降息", "寬鬆", "轉骨", "谷底翻揚", "業績回溫",
  ],
  weak: [
    "紅盤", "止跌", "企穩", "穩健", "復甦", "回穩", "微升",
    "帶動", "受惠", "受益", "題材", "利基", "看俏", "看旺",
  ],
};

// 利空關鍵字(按強度分組)
const BEARISH_KEYWORDS = {
  strong: [
    "暴跌", "崩跌", "崩盤", "重挫", "大跌", "慘跌", "狂殺", "跌停",
    "創低", "歷史新低", "新低", "破底", "跳水", "探底", "跌破",
    "虧損", "大虧", "虧爆", "失利", "慘賠", "套牢",
    "救命", "跳樓", "完了", "慘了",
  ],
  medium: [
    "下跌", "下殺", "下挫", "走跌", "走低", "走弱", "回落", "回檔",
    "收黑", "收跌", "翻黑", "翻跌", "摜壓",
    "利空", "悲觀", "看淡", "看空", "賣壓", "賣出", "減碼", "調降",
    "獲利衰退", "營收衰退", "財報不如預期", "低於預期", "不如預期",
    "訂單縮減", "淡季", "砍單", "減產", "去庫存", "需求疲軟",
    "升息", "緊縮", "衰退", "衝擊", "拖累", "拉警報",
  ],
  weak: [
    "黑盤", "震盪", "拉回", "下修", "調整", "盤整", "觀望",
    "疑慮", "隱憂", "壓力", "壓回", "承壓",
  ],
};

// 否定詞(會反轉情緒強度減半)
const NEGATION_KEYWORDS = ["不", "無", "未", "沒", "非", "免"];

const STRENGTH_SCORE = { strong: 3, medium: 2, weak: 1 };

/**
 * 分析單一標題的情緒
 * @returns { sentiment, score, matchedBull, matchedBear }
 */
export function analyzeSentiment(title) {
  if (!title || typeof title !== "string") {
    return { sentiment: "neutral", score: 0, matched: [] };
  }

  let bullScore = 0;
  let bearScore = 0;
  const matched = [];

  // 利多詞配對
  for (const [level, words] of Object.entries(BULLISH_KEYWORDS)) {
    for (const w of words) {
      if (title.includes(w)) {
        // 檢查前一字是否為否定詞
        const idx = title.indexOf(w);
        const prevChar = idx > 0 ? title[idx - 1] : "";
        const isNegated = NEGATION_KEYWORDS.includes(prevChar);
        const score = STRENGTH_SCORE[level] * (isNegated ? -0.5 : 1);
        if (isNegated) {
          bearScore += Math.abs(score);
        } else {
          bullScore += score;
        }
        matched.push({ word: w, type: isNegated ? "bear" : "bull", level });
      }
    }
  }

  // 利空詞配對
  for (const [level, words] of Object.entries(BEARISH_KEYWORDS)) {
    for (const w of words) {
      if (title.includes(w)) {
        const idx = title.indexOf(w);
        const prevChar = idx > 0 ? title[idx - 1] : "";
        const isNegated = NEGATION_KEYWORDS.includes(prevChar);
        const score = STRENGTH_SCORE[level] * (isNegated ? -0.5 : 1);
        if (isNegated) {
          bullScore += Math.abs(score);
        } else {
          bearScore += score;
        }
        matched.push({ word: w, type: isNegated ? "bull" : "bear", level });
      }
    }
  }

  const diff = bullScore - bearScore;
  let sentiment;
  if (diff >= 1.5) sentiment = "bullish";
  else if (diff <= -1.5) sentiment = "bearish";
  else sentiment = "neutral";

  return {
    sentiment,
    score: diff,
    bullScore,
    bearScore,
    matched,
  };
}

/**
 * 批次分析一組新聞,回傳整體情緒統計
 */
export function analyzeFeed(items) {
  if (!items || items.length === 0) {
    return {
      total: 0,
      bullish: 0,
      bearish: 0,
      neutral: 0,
      bullishPct: 0,
      bearishPct: 0,
      neutralPct: 0,
      overall: "neutral",
      items: [],
    };
  }

  const analyzed = items.map(item => ({
    ...item,
    ...analyzeSentiment(item.title || ""),
  }));

  const bullish = analyzed.filter(x => x.sentiment === "bullish").length;
  const bearish = analyzed.filter(x => x.sentiment === "bearish").length;
  const neutral = analyzed.filter(x => x.sentiment === "neutral").length;
  const total = analyzed.length;

  const bullishPct = total > 0 ? (bullish / total) * 100 : 0;
  const bearishPct = total > 0 ? (bearish / total) * 100 : 0;
  const neutralPct = total > 0 ? (neutral / total) * 100 : 0;

  // 整體情緒:看多空比例
  let overall;
  if (bullishPct - bearishPct > 15) overall = "bullish";
  else if (bearishPct - bullishPct > 15) overall = "bearish";
  else overall = "neutral";

  return {
    total,
    bullish,
    bearish,
    neutral,
    bullishPct,
    bearishPct,
    neutralPct,
    overall,
    items: analyzed,
  };
}

/**
 * 給情緒取得顯示資訊
 */
export function getSentimentDisplay(sentiment) {
  const map = {
    bullish: {
      label: "利多",
      shortLabel: "多",
      color: "text-emerald-700",
      bg: "bg-emerald-50",
      border: "border-emerald-200",
      dot: "bg-emerald-500",
    },
    bearish: {
      label: "利空",
      shortLabel: "空",
      color: "text-red-700",
      bg: "bg-red-50",
      border: "border-red-200",
      dot: "bg-red-500",
    },
    neutral: {
      label: "中立",
      shortLabel: "中",
      color: "text-slate-600",
      bg: "bg-slate-50",
      border: "border-slate-200",
      dot: "bg-slate-400",
    },
  };
  return map[sentiment] || map.neutral;
}
