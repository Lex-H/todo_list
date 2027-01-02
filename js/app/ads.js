// 支持開發者的廣告提示。

// === Direct Link 廣告 ===
const AD_LINK = 'https://uplcm.com/4/12475246';
const AD_DISABLED_KEY = 'sw_ads_disabled';
const ADMIN_UNLOCKED_KEY = 'sw_admin_unlocked';
const AI_UNLIMITED_KEY = 'sw_ai_unlimited';
const AD_FIRST_VISIT_KEY = 'sw_first_visit';
const AD_DATE_KEY = 'sw_ad_date';
const AD_COUNT_KEY = 'sw_ad_count';
const AD_LAST_KEY = 'sw_ad_last';
const ADS_PW_HASH = '02927efad17a63b96fc3a48cc8dc7ff42de17d20c8a96bd7defd01068425080c';

if (!localStorage.getItem(AD_FIRST_VISIT_KEY)) {
    localStorage.setItem(AD_FIRST_VISIT_KEY, Date.now());
}

async function hashString(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function _triggerAd() {
    const today = new Date().toISOString().slice(0, 10);
    const adDate = localStorage.getItem(AD_DATE_KEY);
    const count = adDate === today ? Number(localStorage.getItem(AD_COUNT_KEY) || 0) : 0;
    localStorage.setItem(AD_DATE_KEY, today);
    localStorage.setItem(AD_COUNT_KEY, count + 1);
    localStorage.setItem(AD_LAST_KEY, Date.now());
    _showAdToast();
}

let _adToastTimer = null;
function _showAdToast() {
    const toast = document.getElementById('ad-toast');
    if (!toast) return;
    const textEl = toast.querySelector('.ad-toast-text');
    if (textEl) textEl.textContent = t('🌟 喜歡星願清單？點此廣告支持開發者');
    const btn = document.getElementById('ad-toast-btn');
    if (btn) btn.textContent = t('前往');
    toast.hidden = false;
    requestAnimationFrame(() => toast.classList.add('show'));
    clearTimeout(_adToastTimer);
    _adToastTimer = setTimeout(_hideAdToast, 10000);
}

function _hideAdToast() {
    const toast = document.getElementById('ad-toast');
    if (!toast) return;
    toast.classList.remove('show');
    setTimeout(() => { toast.hidden = true; }, 300);
}

document.getElementById('ad-toast-btn')?.addEventListener('click', () => {
    window.open(AD_LINK, '_blank', 'noopener,noreferrer');
    _hideAdToast();
});
document.getElementById('ad-toast-close')?.addEventListener('click', _hideAdToast);

function maybeShowAd() {
    if (localStorage.getItem(AD_DISABLED_KEY) === '1') return;
    const firstVisit = Number(localStorage.getItem(AD_FIRST_VISIT_KEY));
    if (!firstVisit || (Date.now() - firstVisit) < 8 * 24 * 60 * 60 * 1000) return;
    const today = new Date().toISOString().slice(0, 10);
    const adDate = localStorage.getItem(AD_DATE_KEY);
    const count = adDate === today ? Number(localStorage.getItem(AD_COUNT_KEY) || 0) : 0;
    if (count >= 2) return;
    const last = Number(localStorage.getItem(AD_LAST_KEY) || 0);
    if (last && (Date.now() - last) < 4 * 60 * 60 * 1000) return;
    _triggerAd();
}
