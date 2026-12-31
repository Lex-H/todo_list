// FCM 背景推播的 Service Worker（必須放在網站根目錄）
importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging-compat.js');

// 與 firebase.js 的設定相同
firebase.initializeApp({
    apiKey: 'AIzaSyAJHA6F0NrxCkUxPdIHwOLkimQzeM4psc8',
    authDomain: 'todo-list-launch-test.firebaseapp.com',
    projectId: 'todo-list-launch-test',
    storageBucket: 'todo-list-launch-test.firebasestorage.app',
    messagingSenderId: '828270363227',
    appId: '1:828270363227:web:1c1cb4a2ea7b62332b357e'
});

firebase.messaging().onBackgroundMessage(({ data }) => {
    if (!data) return;
    return self.registration.showNotification(data.title, {
        body: data.body,
        tag: data.tag,
        icon: 'assets/avatar-cat.png',
        requireInteraction: true,
    });
});

// 每天固定的提醒，tag 是「daily:頁面:日期|時間」，點了直接打開那一頁
self.addEventListener('notificationclick', event => {
    const page = /^daily:(\w+):/.exec(event.notification.tag)?.[1];
    event.notification.close();
    event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
        const open = list.find(c => c.url.startsWith(self.registration.scope));
        if (!open) return self.clients.openWindow(self.registration.scope + (page ? `#${page}` : ''));
        if (page) open.postMessage({ page });
        return open.focus();
    }));
});
