// === 免費 AI 額度（唯一的計數器） ===
// 一輪語音對話算 1 次，念出回覆不另外計算，當地時間半夜重置。自己填 API Key 的人不受限制。
// 紀錄存在瀏覽器裡，清除網站資料就會重置（伺服器端限制尚未做）。
window.StarwishQuota = (() => {
    const STORAGE = 'starwish_ai_quota';
    const BASE = typeof BRANCH_LABEL !== 'undefined' && BRANCH_LABEL === 'launch' ? 3 : 5;
    const REWARD = 3;       // 每看完一支廣告增加的次數
    const MAX_REWARDS = 3;  // 每天最多換幾次

    // 廣告商：{ show(): Promise<'viewed' | 'dismissed' | 'unavailable'> }
    // show() 被呼叫時（使用者同意看廣告後）才載入廣告；只有 'viewed' 會加次數。
    // 目前沒有廣告帳號，所以是 null，畫面顯示「即將推出」。接上時呼叫 setAdProvider()。
    let provider = null;

    function today() {
        const d = new Date();
        return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    }
    function load() {
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(STORAGE)); } catch {}
        if (saved?.date !== today()) return { date: today(), used: 0, rewards: 0 };
        return { date: saved.date, used: Number(saved.used) || 0, rewards: Number(saved.rewards) || 0 };
    }
    function save(state) {
        localStorage.setItem(STORAGE, JSON.stringify(state));
    }

    function status() {
        const { used, rewards } = load();
        const total = BASE + rewards * REWARD;
        return { used, total, remaining: Math.max(0, total - used), rewardsLeft: Math.max(0, MAX_REWARDS - rewards) };
    }

    return {
        BASE, REWARD,
        status,
        use() {
            const state = load();
            state.used += 1;
            save(state);
        },
        hasAdProvider: () => !!provider,
        setAdProvider(next) { provider = next; },
        // 回傳 'viewed'（已加次數）、'dismissed'、'unavailable' 或 'limit'
        async watchAd() {
            if (!provider) return 'unavailable';
            if (!status().rewardsLeft) return 'limit';
            let result;
            try { result = await provider.show(); } catch { return 'unavailable'; }
            if (result !== 'viewed') return result === 'dismissed' ? 'dismissed' : 'unavailable';
            const state = load();
            if (state.rewards >= MAX_REWARDS) return 'limit';
            state.rewards += 1;
            save(state);
            return 'viewed';
        }
    };
})();
