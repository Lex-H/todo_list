# 網頁版的程式放在哪裡

原生 HTML、CSS、JavaScript，沒有框架，也不用打包：改完存檔、重新整理就看得到。
`index.html` 依順序載入下面的檔案，**順序有意義**：後面的檔案會用到前面的。

| 資料夾 | 內容 |
| --- | --- |
| `core/` | 全站共用：翻譯 `i18n.js`、資料格式與同步規則 `data.js`、日期 `dates.js`、畫面小工具 `ui.js`、獨立頁面的開關 `pages.js`、音效 `sfx.js`、雲端 `firebase.js` |
| `todo/` | 待辦清單。資料只有 `store.js` 的 `todos` 這一份，改完呼叫 `persistTodos()` 和 `renderList()` |
| `ai/` | 和角色的語音對話、AI 請求、每日次數 |
| `app/` | 設定、登入、提醒、Google 日曆、備份、廣告等 |
| `pages/` | 日曆、時間、日記、計畫、教練、星星、小遊戲入口 |
| `../css/` | `base.css` 是全站樣式，其他檔案對應各頁 |
| `../i18n/` | 每個語言一個檔案，只下載使用者正在用的那一個 |
| `../games/` | 小遊戲，獨立的網頁 |
| `../functions/` | Firebase 後端 |

`todo/`、`app/`、`ai/` 裡由原本 `app.js` 拆出來的檔案共用同一個全域範圍，可以直接呼叫彼此的函式。
其他檔案各自包在函式裡，對外只留 `window.Starwish…`。

## 新增一頁

1. 新增 `js/pages/名稱.js` 和 `css/名稱.css`，加進 `index.html`。
2. 用共用工具做畫面，再登記到選單：

   ```js
   (function () {
       const { el, after } = window.StarwishUi;
       const page = el('section', { className: 'xx-page', hidden: true, 'data-no-i18n': '' });

       function render() {
           if (!nav.isOpen()) return;
           nav.place(); // 放進電腦版或手機版的版面
           page.replaceChildren(el('h2', {}, t('標題')));
       }

       const nav = window.StarwishPages.add({
           id: 'xx', icon: '✿', label: () => t('標題'), page,
           onOpen: render,
           onAdd() { /* 手機底部的「＋」 */ },
       });
       after('onLangChange', render);
       after('onFirebaseSignedOut', nav.close);
   })();
   ```

3. 要存雲端的資料，在 `core/data.js` 的 `COLLECTIONS` 加格式，用 `StarwishData.watch / save / remove` 讀寫。
4. 新的文字用 `t('繁體中文原文')`，並在 `i18n/` 的每個語言檔加上翻譯。

## 測試

```
node --test "tests/**/*.test.js"
```

不用安裝套件。電腦有 Playwright 時，會另外在真的瀏覽器裡操作一遍（登入、同步、提醒、每一頁、切換語言）；
雲端是假的，不會碰到真的資料。漏接檔案、漏翻譯也會在這裡被抓到。
