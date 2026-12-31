# 星願清單 Flutter 版

功能以網頁版 `main` 為準；待辦的資料格式和合併規則與網頁版的 `data.js` 相同，兩邊共用同一個 Firebase 專案。

## 開發

```sh
flutter test
flutter run
flutter run --dart-define=FIREBASE_EMULATOR=10.0.2.2   # 連本機 Firebase 模擬器，不碰正式資料
```

## 打包 Android

簽署金鑰不在 Git 裡。先建立 `android/key.properties`（storeFile、storePassword、keyAlias、keyPassword），再執行：

```sh
flutter build apk --release
```

沒有這個檔案時會用 debug 金鑰，裝不進已經安裝正式版的手機，Google 登入也不會過。

## 打包 Windows

Windows 版只能在 Windows 上編譯。推送到 PR 分支後，GitHub Actions 的「Flutter Windows」會打包 `StarwishSetup.exe`，並實際安裝、開啟、測試鬧鐘。

Google 登入需要「電腦版應用程式」的 OAuth 用戶端，編譯時用 `--dart-define=GOOGLE_DESKTOP_CLIENT_ID=…` 和 `GOOGLE_DESKTOP_CLIENT_SECRET=…` 帶入；沒有的話只能用電子郵件登入。

## 提醒與鬧鐘

存在待辦的 `valarm`，和網頁版相同；`action` 是 `DISPLAY`（通知）或 `AUDIO`（鬧鐘）。時間到由系統執行，不需要開著程式：Android 用精準鬧鐘，Windows 用排程通知和工作排程器的「Starwish Alarm」。

## 從網頁版更新

```sh
node tool/extract_i18n.js     # 翻譯：../i18n.js → assets/i18n.json
node tool/render_audio.js     # 背景音樂和音效：../bgm.js、../app.js → assets/audio
node tool/schema_cases.js     # 測試的期望值：data.js → test/fixtures
```
