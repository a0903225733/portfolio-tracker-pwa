# Supabase 雲端同步 · 設定步驟

跟著這 10 分鐘的流程,你的 iPhone、iPad、Mac 就能自動同步持股資料。全程**免費**,不需要信用卡。

---

## 為什麼選 Supabase?

- ✅ **永久免費方案**(每月 500MB 資料庫 + 5GB 流量,你自用一輩子用不完)
- ✅ 不用信用卡
- ✅ 設定比 Firebase 簡單,介面友善
- ✅ 資料存在你自己的 Supabase 帳號,不經過任何第三方

---

## 第 1 步 · 建立 Supabase 專案(3 分鐘)

1. 開啟 [supabase.com](https://supabase.com)
2. 點右上「**Start your project**」
3. 用 GitHub 或 Email 註冊(**不需要信用卡**)
4. 建立 Organization(隨便填名字,例如「Personal」)
5. 點「**New Project**」,填:
   - **Name**:`portfolio-tracker`(隨便)
   - **Database Password**:自動產生或自己設定(記下來,但一般用不到)
   - **Region**:**Singapore** 或 **Tokyo**(台灣人選這兩個最快)
   - **Pricing Plan**:**Free**
6. 點「**Create new project**」→ 等約 1-2 分鐘讓資料庫建起來

---

## 第 2 步 · 建立資料表(1 分鐘)

專案建好後,左邊選單點 **SQL Editor**(⚡ icon),貼入以下 SQL,按右下 **Run**:

```sql
-- 持股資料表
create table portfolio_holdings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- 歷史市值表
create table portfolio_history (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- 績效追蹤表(投入紀錄)
create table portfolio_performance (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- 交易日誌表
create table portfolio_journal (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- 每日晨報表
create table portfolio_briefings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- 啟用 Row Level Security(很重要:沒這個別人可能看到你的資料!)
alter table portfolio_holdings enable row level security;
alter table portfolio_history enable row level security;
alter table portfolio_performance enable row level security;
alter table portfolio_journal enable row level security;
alter table portfolio_briefings enable row level security;

-- 使用者只能讀寫自己的資料
create policy "own_holdings" on portfolio_holdings
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "own_history" on portfolio_history
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "own_performance" on portfolio_performance
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "own_journal" on portfolio_journal
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "own_briefings" on portfolio_briefings
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

看到「Success. No rows returned」就是成功了。

---

## 第 3 步 · 設定 Email 登入(2 分鐘)

1. 左邊選單點 **Authentication**(👤 icon)
2. 點 **Providers** 分頁
3. **Email** 預設已啟用,確認 **Enable Email provider** 是開的即可
4. 往下找到 **Confirm email** —— **把它關掉**(這樣你用 magic link 登入不需要確認信)
5. 點 **Save**

接著設定可以登入的 URL:

6. 左邊選單點 **Authentication** → **URL Configuration**
7. **Site URL** 填你的 Vercel 網址:`https://portfolio-xxx.vercel.app`
8. **Redirect URLs** 加上:
   - `https://portfolio-xxx.vercel.app/**`(生產環境)
   - `http://localhost:5173/**`(本機開發用)
9. 點 **Save**

---

## 第 4 步 · 拿到 URL 與 Key(30 秒)

1. 左邊選單點 **Project Settings**(⚙️ icon,左下角)
2. 點 **API**
3. 你會看到:
   - **Project URL**:`https://xxxxx.supabase.co`
   - **Project API Keys** → **anon** **public**:一長串以 `eyJ...` 開頭的字串

**這兩個值是你要貼進 App 的**。

> ⚠️ **注意**:anon key 是公開 key,被看到沒關係(有 RLS 保護)。但 **service_role key** 絕對不要貼進 App 或上傳 GitHub!

---

## 第 5 步 · 在 App 裡設定(1 分鐘)

1. 打開你的 Portfolio Tracker(Vercel 部署好的網址)
2. 右上角點 **⚙️ 設定按鈕**
3. 貼入:
   - **Supabase URL**:第 4 步拿到的 Project URL
   - **Anon Public Key**:第 4 步拿到的 anon key
4. 點「**儲存設定**」
5. 輸入你的 Email,點「**寄送登入連結**」
6. **到你的信箱**,點開 Supabase 寄來的登入信(標題是「Confirm Your Signup」或「Magic Link」)
7. **重要:**必須**在同一個裝置**上點連結,不然不會登入到這個裝置
8. 點完連結會跳回 App,看到右上角變成「✓ 已同步」就成功了!

---

## 第 6 步 · 其他裝置也登入(每個裝置只要做一次)

iPhone、iPad、Mac 分別重複這個流程:

1. 打開你的 Portfolio Tracker
2. 點 ⚙️ 設定 → 貼上**同樣的** Supabase URL 和 Key
3. 輸入**同一個** Email,點寄送登入連結
4. 在那個裝置上的信箱點連結
5. 登入後會自動從雲端拉下所有資料

搞定!以後在任一裝置改持股,其他裝置打開就會自動同步。

---

## 常見問題

**Q: 收不到登入信?**
- 檢查垃圾信件匣
- 確認 Supabase 的 Redirect URLs 有加入你的網址
- 免費方案的信件有每小時 4 封的限制,等 15 分鐘再試

**Q: 點了連結沒反應?**
- 一定要**在同一個裝置**的同一個瀏覽器點連結
- 例如:在 iPhone App 裡寄出連結,就要在 iPhone **Safari** 打開信件點連結
- 若你在 Gmail App 點,可能會在 Gmail 內建瀏覽器打開導致失敗 → 長按連結選「在 Safari 開啟」

**Q: 兩個裝置同時改持股會衝突嗎?**
- 會以**最後修改時間**為準
- 實際上你很少兩個裝置同時改,所以不太會遇到
- 如果真的遇到,重新整理會拉最新的(另一台的修改可能被覆蓋,目前是 last-write-wins)

**Q: 停用同步會刪資料嗎?**
- 不會。停用只是不再同步,**本機資料保留**,**雲端資料也保留**(除非你去 Supabase 手動刪)

**Q: 想要完全刪掉雲端資料?**
- 到 Supabase → Table Editor → `portfolio_holdings` 和 `portfolio_history` 把自己那筆刪掉
- 或刪掉整個 Supabase 專案(在 Project Settings → General 最下面)

**Q: 要錢嗎?**
- 免費方案用到天長地久都不會收費(除非你每月流量爆 5GB,但你自用根本達不到)
- Supabase 只有在你「**主動升級**」付費方案才會收錢

---

## 資料結構(給想深入了解的人)

每個使用者在兩個表裡各有一筆 row:

```
portfolio_holdings:
  user_id: 你的 Supabase user ID
  data: [
    { id, symbol, name, market, shares, avgCost, currentPrice, addedAt },
    ...
  ]
  updated_at: 最後修改時間

portfolio_history:
  user_id: 你的 Supabase user ID
  data: [
    { date: "2026-04-20", value: 123456.78 },
    ...
  ]
  updated_at: 最後修改時間
```

以 JSON 整包存,更新時全量覆蓋。對於自用規模(幾十檔持股、30 天歷史)完全夠用,而且簡單好維護。

---

## 備份建議

雖然 Supabase 很穩,但為了防呆:

- Supabase Dashboard → Database → Backups(付費才有自動備份)
- 免費版建議:每月手動到 Table Editor → 按「Export → CSV」下載備份一次

資料就幾 KB,備份不難。
