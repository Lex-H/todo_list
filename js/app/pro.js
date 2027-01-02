// Pro 方案：價格換算與預約表單。

// === Pro 訂閱價格：動態匯率換算 ===
async function fetchUsdRates() {
    const CACHE_KEY = 'sw_usd_rates';
    try {
        const cached = sessionStorage.getItem(CACHE_KEY);
        if (cached) return JSON.parse(cached);
        const res = await fetch('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json');
        const data = await res.json();
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(data.usd));
        return data.usd;
    } catch { return null; }
}

async function updateProPrice() {
    const amountEl = document.querySelector('[data-pro-price-amount]');
    const noteEl = document.querySelector('[data-pro-price-note]');
    if (!amountEl || !noteEl) return;
    const BASE_USD = 3;
    const LANG_CFG = {
        'zh-TW': { code: 'TWD', rateKey: 'twd', locale: 'zh-TW', decimals: 0 },
        'ja':    { code: 'JPY', rateKey: 'jpy', locale: 'ja-JP', decimals: 0 },
        'zh-CN': { code: 'CNY', rateKey: 'cny', locale: 'zh-CN', decimals: 1 },
        'de':    { code: 'EUR', rateKey: 'eur', locale: 'de-DE', decimals: 2 },
        'fr':    { code: 'EUR', rateKey: 'eur', locale: 'fr-FR', decimals: 2 },
        'es':    { code: 'EUR', rateKey: 'eur', locale: 'es-ES', decimals: 2 },
    };
    const FALLBACK = { twd: 32, jpy: 155, cny: 7.3, eur: 0.92 };
    const lang = getLang();
    const cfg = LANG_CFG[lang];
    if (!cfg) { amountEl.textContent = '$3'; noteEl.textContent = ''; return; }
    const rates = await fetchUsdRates() || FALLBACK;
    const rate = rates[cfg.rateKey] || FALLBACK[cfg.rateKey];
    if (!rate) { amountEl.textContent = '$3'; noteEl.textContent = ''; return; }
    const localAmount = BASE_USD * rate;
    let formatted;
    try {
        formatted = new Intl.NumberFormat(cfg.locale, {
            style: 'currency', currency: cfg.code,
            minimumFractionDigits: cfg.decimals, maximumFractionDigits: cfg.decimals,
        }).format(localAmount);
    } catch { formatted = localAmount.toFixed(cfg.decimals); }
    amountEl.textContent = formatted;
    noteEl.textContent = '≈ $3';
}

// === Pro 訂閱預約 ===
const proDialog = document.querySelector('[data-pro-dialog]');
document.querySelectorAll('[data-open-pro]').forEach(button => button.addEventListener('click', () => {
    sfx.open(); proDialog.showModal(); updateProPrice();
}));

document.querySelector('[data-pro-form]').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('[data-pro-submit]');
    const statusEl = document.querySelector('[data-pro-status]');
    const name = form.elements.proName.value.trim();
    const email = form.elements.proEmail.value.trim();
    const lineId = form.elements.proLineId.value.trim();
    statusEl.style.color = '';
    if (!name) { statusEl.textContent = t('請填寫姓名或暱稱。'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { statusEl.textContent = t('請填寫正確的 Email。'); return; }
    if (!GAS_PRO_URL) { statusEl.textContent = t('預約功能尚未設定完成。'); return; }
    button.disabled = true;
    statusEl.textContent = t('送出中…');
    try {
        await fetch(GAS_PRO_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ name, email, lineId }),
        });
        statusEl.textContent = '';
        form.reset();
        proDialog.close();
        sfx.save();
        const toast = document.createElement('div');
        toast.className = 'simple-toast';
        toast.setAttribute('role', 'status');
        toast.textContent = t('已送出');
        document.body.append(toast);
        setTimeout(() => toast.classList.add('simple-toast-hide'), 2200);
        setTimeout(() => toast.remove(), 2600);
    } catch {
        statusEl.style.color = '#ff7777';
        statusEl.textContent = t('送出失敗，請稍後再試。');
    } finally {
        button.disabled = false;
    }
});
