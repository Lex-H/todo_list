// === 18 歲以上年齡確認 ===
// 登入後檢查一次；新註冊、Google 登入和原本的帳號都會經過這裡。
// 只記「已確認」和確認時間（users/{uid}/data/prefs 的 ageConfirmedAt），不儲存出生日期。
(function () {
    const MIN_AGE = 18;
    const OK_KEY = uid => `starwish-age-ok-${uid}`;
    const BLOCK_KEY = 'starwish-age-blocked'; // 填了未滿 18 歲：這台裝置 24 小時內不能重填
    const BLOCK_MS = 24 * 60 * 60 * 1000;

    const dialog = document.querySelector('[data-age-dialog]');
    if (!dialog) return;
    const $ = name => dialog.querySelector(`[data-age-${name}]`);
    const year = $('year'), month = $('month'), day = $('day');

    const thisYear = new Date().getFullYear();
    const fill = (select, from, to) => {
        const step = from <= to ? 1 : -1;
        for (let n = from; n !== to + step; n += step) select.add(new Option(String(n), String(n)));
    };
    fill(year, thisYear, thisYear - 110);
    fill(month, 1, 12);
    fill(day, 1, 31);

    function ageOf(y, m, d) {
        const now = new Date();
        const before = now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d);
        return now.getFullYear() - y - (before ? 1 : 0);
    }

    let uid = null;  // 目前要確認的帳號
    let locked = false;

    const blocked = () => Date.now() - Number(localStorage.getItem(BLOCK_KEY) || 0) < BLOCK_MS;

    function lock(on) {
        locked = on;
        document.body.classList.toggle('age-locked', on);
        if (!on && dialog.open) dialog.close();
    }

    function showView(underage) {
        $('form').hidden = underage;
        $('underage').hidden = !underage;
        if (!dialog.open) dialog.showModal();
    }

    function record(forUid) {
        window.StarwishFirebase.savePrefs({ ageConfirmedAt: new Date().toISOString() })
            .catch(err => console.warn('[年齡確認] 寫入雲端失敗：', err.message));
        localStorage.setItem(OK_KEY(forUid), '1');
    }

    // 讀雲端紀錄；離線或太久沒回應就當作沒有
    function readCloud() {
        return new Promise(resolve => {
            let stop = () => {};
            const done = value => { clearTimeout(timer); stop(); resolve(value); };
            const timer = setTimeout(() => done(false), 5000);
            stop = window.StarwishFirebase.watchPrefs(prefs => done(!!prefs.ageConfirmedAt));
        });
    }

    async function check(nextUid) {
        uid = nextUid;
        if (!uid || localStorage.getItem(OK_KEY(uid))) { lock(false); return; }
        lock(true);
        [year, month, day].forEach(select => { select.value = ''; });
        $('error').hidden = true;
        const confirmed = await readCloud();
        if (uid !== nextUid) return; // 期間已登出或換帳號
        if (confirmed) {
            localStorage.setItem(OK_KEY(uid), '1');
            lock(false);
        } else {
            showView(blocked());
        }
    }

    $('form').addEventListener('submit', event => {
        event.preventDefault();
        const [y, m, d] = [year, month, day].map(select => Number(select.value));
        const date = new Date(y, m - 1, d);
        if (!y || !m || !d || date.getMonth() !== m - 1 || date > new Date()) {
            $('error').hidden = false;
            return;
        }
        if (ageOf(y, m, d) < MIN_AGE) {
            localStorage.setItem(BLOCK_KEY, String(Date.now()));
            showView(true);
            return;
        }
        record(uid);
        lock(false);
    });

    $('logout').addEventListener('click', () => window.StarwishFirebase.signOut());
    dialog.addEventListener('cancel', event => event.preventDefault());
    // Esc 連按兩次時瀏覽器仍會關掉對話框，重新打開
    dialog.addEventListener('close', () => { if (locked && !dialog.open) dialog.showModal(); });
    // 之後才打開的其他視窗（首次設定等）不能蓋在年齡確認上面
    new MutationObserver(records => {
        const other = records.some(r => r.target !== dialog && r.target.tagName === 'DIALOG' && r.target.open);
        if (locked && other && dialog.open) { dialog.close(); dialog.showModal(); }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });

    window.StarwishAgeGate = { check };
})();
