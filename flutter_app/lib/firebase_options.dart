import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

/// Firebase 專案 todo-list-launch-test，和網頁版 firebase.js 是同一個專案。
/// 這些值不是密碼，本來就公開在網頁裡；存取權限由 firestore.rules 控制。
FirebaseOptions get firebaseOptions => FirebaseOptions(
  apiKey: 'AIzaSyAJHA6F0NrxCkUxPdIHwOLkimQzeM4psc8',
  // TODO(Lex): 在 Firebase 登記 Android App 後，換成 google-services.json 的 mobilesdk_app_id
  appId: kIsWeb
      ? '1:828270363227:web:1c1cb4a2ea7b62332b357e'
      : '1:828270363227:web:1c1cb4a2ea7b62332b357e',
  messagingSenderId: '828270363227',
  projectId: 'todo-list-launch-test',
  authDomain: 'todo-list-launch-test.firebaseapp.com',
  storageBucket: 'todo-list-launch-test.firebasestorage.app',
);

/// 「網頁應用程式」的 OAuth 用戶端，Android 的 Google 登入要用它換 Firebase 憑證
const googleServerClientId =
    '828270363227-1claot3d33vqdrpig3m9rv389k9lhh4q.apps.googleusercontent.com';

/// Windows 的 Google 登入要用「電腦版應用程式」的 OAuth 用戶端。
/// Google 規定電腦版也要附 secret，但因為會隨程式發佈，並不當成機密；打包時用
/// --dart-define 帶入，不寫進 Git。
const googleDesktopClientId = String.fromEnvironment(
  'GOOGLE_DESKTOP_CLIENT_ID',
);
const googleDesktopClientSecret = String.fromEnvironment(
  'GOOGLE_DESKTOP_CLIENT_SECRET',
);
