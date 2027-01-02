// === 小遊戲入口 ===
// 設定最上面的按鈕打開 games/（獨立網頁，放在全螢幕的 iframe）。
// 點了才載入，離開就整個移除，所以不影響待辦清單的啟動和記憶體。

(function () {
    const dialog = document.querySelector('[data-games-dialog]');

    function open() {
        if (dialog.open) return;
        const frame = document.createElement('iframe');
        frame.src = 'games/index.html?app';
        frame.title = window.t('小遊戲');
        frame.allow = 'autoplay';
        frame.addEventListener('load', () => frame.contentWindow?.focus());
        dialog.replaceChildren(frame);
        dialog.showModal();
        document.body.classList.add('games-open');   // 背景音樂看到這個 class 會暫停
        history.pushState({ games: true }, '');       // 手機的返回鍵只關掉小遊戲，不離開 App
    }
    function shut() {
        if (dialog.open) dialog.close();
        dialog.replaceChildren();
        document.body.classList.remove('games-open');
    }
    const leave = () => { if (history.state?.games) history.back(); else shut(); };

    addEventListener('popstate', shut);
    addEventListener('message', event => {
        if (event.origin === location.origin && event.data === 'starwish-games:close') leave();
    });
    // 有些手機的返回鍵會直接關掉 dialog，不會先問；這裡補做收拾
    dialog.addEventListener('close', () => { if (dialog.firstChild) leave(); });
    dialog.addEventListener('cancel', event => { event.preventDefault(); leave(); });
    document.querySelector('[data-open-games]').addEventListener('click', open);
})();
