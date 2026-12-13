# 星願清單 (Starwish) — 專案規則

## ⏳ 待完成事項

- [ ] **Firebase Functions CORS 更新**：Cloudflare 部署成功後，執行 `firebase deploy --only functions` 讓 `functions/index.js` 的白名單（含 `todo-list-launch.dream-huang-314.workers.dev`）生效。完成後刪除此條。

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
