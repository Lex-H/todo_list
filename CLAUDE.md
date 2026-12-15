# 星願清單 (Starwish) — 專案規則

## Firebase / GCP 帳戶說明

| 階段 | 帳戶 | 用途 |
|------|------|------|
| 開發／測試（現在） | `ckfly4014737@gmail.com` | Firebase 專案 `todo-list-launch-test`，Gemini API Key 也用此帳戶 |
| 正式 Launch 版 | `DREAM314` 帳戶 | **上線前必須遷移**：Firebase 專案、Gemini API Key、Cloud Functions、Firestore 全部換到這個帳戶 |

> ⚠️ `launch` 分支部署到正式環境前，記得把所有 GCP/Firebase 資源切換到 DREAM314 帳戶，包含更新 `app.js` 的 `GEMINI_PROXY_URL`、`firebase.js` 的 config、以及重新設定 Secret Manager 的 `GEMINI_API_KEY`。

## 互動設計規範（動畫 & 音效）

**每次新增按鈕或任何用戶互動功能時，必須詢問用戶：「要不要加動畫和音效？」**

- 完成任務打勾、刪除、新增、切換視圖、開關 Dialog… 等所有互動點都適用
- 詢問時簡短說明：這個互動可以加什麼動畫（例如彈跳、淡入、滑出）以及什麼音效（例如輕點聲、完成音、錯誤提示音）
- 如果用戶說要加，再討論細節；說不加就跳過，不要自作主張加進去
- 已有互動功能但還沒有動畫/音效的地方，不需要主動補回去——只針對「這次新增的」

## 多語系規則（i18n）

**任何新增 UI 文字，都必須同步更新 `i18n.js` 的 TABLE，加入全部 12 種語言翻譯（en, ja, zh-CN, de, fr, es, ko, pt, ru, id, vi, it）。**

- 靜態 HTML 文字：在 TABLE 加入對應 key → 值陣列（12 個元素）
- JS 動態產生的文字：用 `t('原文', {參數})` 而非直接寫字串
- TABLE key 必須與 HTML 文字**完全一致**（包含標點、符號）
- 若文字不需翻譯（如 logo、admin-only、`data-no-i18n` 區塊），在 PR 說明中標注理由
- 新增後以 `node --check i18n.js` 確認語法，以及 `Object.values(TABLE).filter(v=>v.length!==12)` 確認每筆都有 12 語

## ⏳ 待完成事項

- [ ] **感謝名單頁面**：商業化上線前，在設定頁加入「感謝名單」按鈕，開啟一個 Dialog，列出所有對這個 App 有貢獻的人、組織、模組與工具（Firebase、Gemini API、Cloudflare、開發工具、協作者等）。完成後刪除此條。
- [ ] **Firebase Functions CORS 更新**：Cloudflare 部署成功後，執行 `firebase deploy --only functions` 讓 `functions/index.js` 的白名單（含 `todo-list-launch.dream-huang-314.workers.dev`）生效。完成後刪除此條。
- [ ] **代理路徑 AI 功能全部失效（文字＋語音）**：清除 localStorage 的 API Key 後，文字 AI 回覆和語音 TTS 走代理路徑均失敗。有自己的 API Key 時功能正常。需排查方向：① ckfly 帳戶的 Gemini API Key 是否有權限存取 `v1beta/interactions` 端點及 `gemini-3.5-flash-lite`、`gemini-3.8-flash-tts` 模型；② proxy 的 `fetch` 轉發邏輯是否正確帶入 key 和 body；③ Firebase Cloud Function log 裡的實際錯誤訊息（Firebase Console → Functions → 記錄）。

## 角色設計規範（2D 轉 3D 預留空間版）

> 放入角色圖片時，必須逐一審視星瞳、墨辰、麻糬三個角色是否符合以下五點。

### 1. 基礎設定稿（三視圖）
- 必須繪製完整的「正面、側面、背面」全身三視圖（A-Pose 或 T-Pose，雙手自然微張、雙腳與肩同寬）
- 頭身比約 6.5～7 頭身，避免過度誇張透視變形，確保五官與身體結構在三維空間中合理

### 2. 髮型設計（避開物理穿模）
- 頭髮分層必須明確：前髮劉海、兩側鬢角、後髮主體要清楚區分，不能是一整團模糊髮絲
- 避免過長且極度蓬鬆的散髮，建議採用雙馬尾、單馬尾、短髮或中長直髮等有明確發束輪廓的造型

### 3. 服裝與配件（結構清晰）
- 服裝剪裁需貼合身體輪廓，避免過多層層疊疊、寬大且沒有支撐結構的長裙或斗篷
- 飾品（髮夾、項鍊、腰帶、包包）必須畫出「明確的固定點與連接處」，不要出現漂浮在空中或不知如何扣上的裝飾
- 減少細碎飄帶或複雜蕾絲邊，改用幾何色塊、拉鍊、鈕扣或俐落線條來呈現二次元時尚感

### 4. 臉部與表情系統（模組化）
- 五官（眼睛、眉毛、嘴巴）位置標準對稱，方便未來製作 Blendshapes
- 2D 階段需先拆出「表情差分組」（平靜、開心微笑、驚訝、認真傾聽、擔心皺眉、閉眼）

### 5. 材質與光影（三渲二標準）
- 採用乾淨的「賽璐璐平塗（Cel-shading）」風格，陰影邊界清晰
- 避免過度複雜的厚塗筆觸或環境光反射，確保未來轉換 3D Toon Shader 時視覺風格 95% 以上無縫銜接

## Windows 終端機注意事項

- 在本專案目錄執行 Firebase CLI 時，**一律用 `firebase.cmd`，不要用 `firebase`**。
  - 原因：專案目錄裡有 `firebase.js`，CMD/PowerShell 會誤找到它而不是 npm 全域安裝的 CLI，導致指令無輸出、靜默失敗。
  - 正確：`firebase.cmd login`、`firebase.cmd deploy --only functions`、`firebase.cmd functions:secrets:set ...`

## 分支工作流程

所有開發工作在 `main` 分支進行。測試通過後，視情況手動推送至以下分支：

| 分支 | 用途 | 備注 |
|------|------|------|
| `main` | 開發與測試 | 日常工作分支 |
| `private` | 自用穩定版 | 從 main merge，功能完整 |
| `launch` | 商業公開展示版 | 從 main merge，含 AI 用量限制與廣告換額度機制 |

**規則：**
- 不在 `private` 或 `launch` 直接開發
- 只有在 `main` 確認穩定後，才由使用者決定是否推送至其他分支
- merge 到 `launch` 後需確認 `IS_LAUNCH = true` 與廣告 Modal 邏輯完整

## launch 分支注意事項

- [app.js](app.js) 頂部有 `IS_LAUNCH = true` 旗標，`private`/`main` 分支不應有此設定
- AI 語音功能每日免費 3 次，超過需看廣告換 3 次額度
- Google AdSense 接入點在 [app.js:1997](app.js#L1997)（TODO 標記處）
