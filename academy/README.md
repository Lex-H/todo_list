# 浮空魔法學院（試作）

獨立網頁，還沒接進星願清單。開 `index.html` 就能看（要用本機伺服器，例如 `python3 -m http.server`）。

- `art.js`：所有圖都用程式畫，載入時畫成貼圖，之後可以換成正式美術。
- `academy.js`：場景、走路、九種怪事、怪事簿。
- `vendor/phaser-academy.min.js`：Phaser 4.3.0 自訂打包（壓縮後約 334 KB，完整版 408 KB）。
  從 npm 的 `phaser` 原始碼 `src/phaser-no-physics.js` 拿掉 `Tilemaps` 和 `Sound`，
  把 `typeof WEBGL_RENDERER`／`CANVAS_RENDERER` 換成 `true`、`typeof FEATURE_SOUND`／`WEBGL_DEBUG`／`PLUGIN_*` 換成 `false`，
  再用 esbuild `--bundle --minify --format=iife --define:global=window` 打包。
