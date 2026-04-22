# Portfolio Tracker · PWA

多市場投資組合追蹤器 · iOS 主畫面 App 版本

---

## ✨ 這個專案能做什麼

- ✅ 新增/刪除持股(台股、美股、港股、加密貨幣)
- ✅ 即時損益計算、報酬率追蹤
- ✅ 圓餅圖、趨勢圖、資產配置分析
- ✅ 點持股查看 AI 分析(Claude 生成的市場情緒、催化因素、風險、社群風向推測)
- ✅ RSS 即時新聞(鉅亨、工商、經濟日報)
- ✅ 外部連結(Google News、Threads、PTT、TradingView 等)
- ✅ **可選擇**接自己的爬蟲後端拿 PTT + Dcard 真實討論
- ✅ **資料持久化儲存**,資料換裝置都在
- ✅ **離線可用**(Service Worker 快取)
- ✅ **加到 iPhone / iPad / Mac 主畫面** → 全螢幕 App 體驗
- ✅ **跨裝置雲端同步**(Supabase 免費方案,iPhone 改的持股 Mac / iPad 自動看得到)

---

## 🚀 快速開始(5 步驟上線)

### 第 1 步 · 本機跑起來看看

```bash
# 1. 安裝相依
npm install

# 2. 本機開發(Vite 熱重載)
npm run dev

# 打開 http://localhost:5173 看看
```

### 第 2 步 · 建置生產版本

```bash
npm run build
npm run preview   # 用 build 後的版本預覽,PWA 只在 build 後才會生效
```

### 第 3 步 · 推到 GitHub

```bash
git init
git add .
git commit -m "Initial PWA setup"
# 在 GitHub 建一個新 repo,然後:
git remote add origin https://github.com/你的帳號/portfolio-tracker.git
git push -u origin main
```

### 第 4 步 · 部署到 Vercel(免費、自動 HTTPS)

1. 到 [vercel.com](https://vercel.com),用 GitHub 登入
2. 點「Add New Project」→ 選剛剛推上去的 repo
3. 其他不用改,點「Deploy」
4. 大約 1 分鐘,部署完成拿到網址,例如:
   `https://portfolio-tracker-你.vercel.app`

> 💡 PWA 必須是 HTTPS 才能運作,Vercel 自動提供,零設定

### 第 5 步 · 加到 iPhone 主畫面 📱

1. iPhone 上用 **Safari 開啟**你的 Vercel 網址(其他瀏覽器不行)
2. 點下方的 **分享按鈕**(方塊向上箭頭)
3. 往下滑,點 **「加入主畫面」**
4. 名稱可改,點右上「加入」
5. **完成!** 主畫面出現 App 圖示,點開全螢幕,沒網址列,跟原生 App 一樣

---

## 📁 專案結構

```
portfolio-pwa/
├── public/                 # 靜態資源
│   ├── favicon.svg         # 可編輯的 SVG 圖示來源
│   ├── icon-192.png        # PWA 圖示(Android / 通用)
│   ├── icon-512.png        # PWA 圖示(大尺寸)
│   └── apple-touch-icon.png  # iOS 主畫面圖示
├── src/
│   ├── App.jsx             # 主應用(整個 Portfolio Tracker)
│   ├── main.jsx            # React 入口
│   └── index.css           # 全域樣式 + iOS 安全區域
├── index.html              # 含 iOS PWA meta tags
├── vite.config.js          # Vite + PWA plugin 設定
├── vercel.json             # Vercel 部署設定
├── tailwind.config.js
├── postcss.config.js
└── package.json
```

---

## 🎨 自訂 App 圖示

`public/favicon.svg` 是可編輯的向量圖示。改完後重新產 PNG:

**方法 1 · 線上轉換(最簡單)**

用 [https://realfavicongenerator.net](https://realfavicongenerator.net) 上傳 SVG,下載 PNG 覆蓋 `public/` 裡的三個檔案即可。

**方法 2 · 用 Mac 本機工具**

```bash
# 安裝 librsvg
brew install librsvg

# 轉換
rsvg-convert -w 192 -h 192 public/favicon.svg > public/icon-192.png
rsvg-convert -w 512 -h 512 public/favicon.svg > public/icon-512.png
rsvg-convert -w 180 -h 180 public/favicon.svg > public/apple-touch-icon.png
```

---

## ⚙️ 進階設定

### 想讓資料在雲端同步而不只是單機?

**已經做好了!** 請參考 [SUPABASE-SETUP.md](./SUPABASE-SETUP.md) 跟著設定 10 分鐘,iPhone / iPad / Mac 就能自動同步持股資料。Supabase 免費方案用到天荒地老都免費。

簡易流程:
1. 到 supabase.com 建免費專案
2. 照 SUPABASE-SETUP.md 的 SQL 建表
3. 複製 URL + Anon Key,貼到 App 右上角 ⚙️ 設定
4. Email 登入一次,大功告成

### 想接後端爬蟲取得 PTT / Dcard 真實資料?

在 App 內「點持股 → 後端爬蟲」分頁,填入你部署好的 API URL(參考前面給你的 `scraper-backend.zip`)。

### 想改主題顏色(目前深藍 #0f172a)?

改三個地方讓顏色一致:
1. `vite.config.js` 裡的 `theme_color`
2. `index.html` 裡的 `<meta name="theme-color">`
3. `public/favicon.svg` 裡的背景色

---

## 🔧 常見問題

**Q: 加到主畫面後打開是白畫面?**
確認你用 Safari 加(不能用 Chrome、Firefox on iOS)。如果還是白的,可能要 build 後部署(PWA 在 dev 模式有時不完整)。

**Q: 部署後看不到圖示?**
檢查 `public/` 資料夾裡三個 PNG 都在。`vite build` 會自動把它們複製到 `dist/`。

**Q: 改了程式碼,加到主畫面的版本沒更新?**
PWA 有快取。解決方法:Safari 裡先打開網址、下拉重新整理,新版 Service Worker 會自動更新,下次打開主畫面 App 就是新版。

**Q: AI 分析功能一直失敗?**
那個功能是呼叫 Anthropic API,需要在 Claude.ai 的 Artifact 環境才能免金鑰使用。部署到 Vercel 後會失敗,需要另外接自己的 Anthropic API key,或把那段功能改成呼叫你自己的後端。詳見下方「部署後 AI 功能」。

**Q: 在 iPhone 主畫面開啟後狀態列看起來怪?**
確認 `index.html` 裡有 `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`(已內建)。

---

## ⚠️ 部署後 AI 功能需要調整

原本的 AI 分析在 Claude.ai Artifact 裡呼叫 `https://api.anthropic.com/v1/messages` 是免金鑰的特殊環境。**部署到 Vercel 後必須做其中一件事:**

### 選項 A · 直接拿掉 AI 分析功能
在 `src/App.jsx` 把 AI 分頁相關程式碼註解掉,保留 RSS 新聞與外部連結。

### 選項 B · 接自己的 Anthropic API key
1. 到 [console.anthropic.com](https://console.anthropic.com) 申請 API key(有免費額度)
2. 建 Vercel Serverless Function 代理 API 呼叫(避免金鑰外洩)
3. 修改 `App.jsx` 的 `fetchAnalysis` 改打你的 Serverless endpoint

需要詳細步驟可以再問 Claude,他可以幫你寫這個代理。

### 選項 C · 接到前面給的後端爬蟲
在後端爬蟲加一個 `/api/ai-analysis` endpoint 呼叫 Anthropic API,前端改指向那裡。

---

## 📱 iOS PWA 體驗細節

已內建的 iOS 優化:
- ✅ 全螢幕(沒網址列、沒狀態列)
- ✅ 黑色狀態列文字(搭配白底)
- ✅ 安全區域自動 padding(避開瀏海、Home 指示器)
- ✅ 點擊沒有藍色 highlight
- ✅ 輸入 input 不會自動縮放(font-size: 16px)
- ✅ 離線可用(Service Worker 快取所有資源)
- ✅ 開啟動畫(從圖示放大)

---

## 🎯 給自己用的小提醒

- 這是**自用專案**,不要公開分享(裡面可能會存你的持股資訊)
- 如果你的 Vercel 網址讓別人知道,**他們會看到自己的空 App**(資料是存每個人自己的瀏覽器),但還是建議設定 Vercel 的密碼保護
- 設密碼:Vercel Dashboard → Project → Settings → Deployment Protection → 啟用 Password

---

## 📜 技術棧

- **React 18** + **Vite 5**(快到爆)
- **Tailwind CSS 3**
- **Recharts**(圖表)
- **lucide-react**(圖示)
- **vite-plugin-pwa**(Workbox 包裝,自動生成 Service Worker)

自用愉快 🎉
