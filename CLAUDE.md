# 星願清單 (Starwish) — 專案規則

## Firebase / GCP 帳戶說明

| 階段 | 帳戶 | 用途 |
|------|------|------|
| 開發／測試（現在） | `ckfly4014737@gmail.com` | Firebase 專案 `todo-list-launch-test`，Gemini API Key 也用此帳戶 |
| 正式 Launch 版 | `DREAM314` 帳戶 | **上線前必須遷移**：Firebase 專案、Gemini API Key、Cloud Functions、Firestore 全部換到這個帳戶 |

> ⚠️ `launch` 分支部署到正式環境前，記得把所有 GCP/Firebase 資源切換到 DREAM314 帳戶，包含更新 `app.js` 的 `GEMINI_PROXY_URL`、`firebase.js` 的 config、以及重新設定 Secret Manager 的 `GEMINI_API_KEY`。

## ⏳ 待完成事項

- [ ] **Firebase Functions CORS 更新**：Cloudflare 部署成功後，執行 `firebase deploy --only functions` 讓 `functions/index.js` 的白名單（含 `todo-list-launch.dream-huang-314.workers.dev`）生效。完成後刪除此條。
- [ ] **代理路徑 AI 功能全部失效（文字＋語音）**：清除 localStorage 的 API Key 後，文字 AI 回覆和語音 TTS 走代理路徑均失敗。有自己的 API Key 時功能正常。需排查方向：① ckfly 帳戶的 Gemini API Key 是否有權限存取 `v1beta/interactions` 端點及 `gemini-3.5-flash-lite`、`gemini-3.8-flash-tts` 模型；② proxy 的 `fetch` 轉發邏輯是否正確帶入 key 和 body；③ Firebase Cloud Function log 裡的實際錯誤訊息（Firebase Console → Functions → 記錄）。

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
