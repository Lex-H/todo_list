// === 小遊戲入口 ===
// 設定最上面的按鈕打開 games/（獨立網頁，放在全螢幕的 iframe）。
// 點了才載入，離開就整個移除，所以不影響待辦清單的啟動和記憶體。
window.I18N.extend(Object.fromEntries(Object.entries({
    '小遊戲': 'Mini games|ミニゲーム|小游戏|Minispiele|Mini-jeux|Minijuegos|미니 게임|Minijogos|Мини-игры|Gim mini|Trò chơi nhỏ|Minigiochi',
    '九款小遊戲，隨時可以玩一局': 'Nine mini games for a quick break (in Chinese)|気軽に遊べる9種類のミニゲーム（中国語）|九款小游戏，随时可以玩一局|Neun Minispiele für zwischendurch (auf Chinesisch)|Neuf mini-jeux pour une pause (en chinois)|Nueve minijuegos para un descanso (en chino)|잠깐 즐기는 미니 게임 9종(중국어)|Nove minijogos para uma pausa (em chinês)|Девять мини-игр для перерыва (на китайском)|Sembilan gim mini untuk rehat sejenak (bahasa Tionghoa)|Chín trò chơi nhỏ để giải lao (tiếng Trung)|Nove minigiochi per una pausa (in cinese)',
}).map(([key, row]) => [key, row.split('|')])));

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
