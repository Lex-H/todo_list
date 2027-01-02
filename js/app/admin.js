// 管理員模式。

// === 管理員模式 ===
function updateAdsUI() {
    const disabled = localStorage.getItem(AD_DISABLED_KEY) === '1';
    const statusEl = document.getElementById('ads-status-text');
    const btn = document.getElementById('ads-toggle-btn');
    if (!statusEl || !btn) return;
    statusEl.textContent = disabled ? t('廣告已關閉（下次重新整理後生效）') : t('廣告已開啟（預設）');
    btn.textContent = disabled ? t('重新開啟廣告') : t('關閉廣告');
}

function openAdminPanel() {
    document.getElementById('admin-panel').hidden = false;
    document.getElementById('admin-unlock-section').hidden = true;
    updateAdsUI();
    updateAiUnlimitedUI();
}

function updateAiUnlimitedUI() {
    const unlimited = localStorage.getItem(AI_UNLIMITED_KEY) === '1';
    const btn = document.getElementById('admin-ai-unlimited-btn');
    if (!btn) return;
    btn.textContent = unlimited ? t('取消 AI 無限制') : t('AI 使用無限制');
}

if (localStorage.getItem(ADMIN_UNLOCKED_KEY) === '1') {
    openAdminPanel();
}

document.getElementById('admin-unlock-btn')?.addEventListener('click', async () => {
    const pw = window.prompt(t('請輸入管理員密碼：'));
    if (pw === null) return;
    const hash = await hashString(pw);
    if (hash !== ADS_PW_HASH) {
        setSettingsStatus(t('密碼錯誤，無法開啟管理員模式。'));
        return;
    }
    localStorage.setItem(ADMIN_UNLOCKED_KEY, '1');
    openAdminPanel();
    setSettingsStatus(t('管理員模式已開啟。'));
});

document.getElementById('ads-toggle-btn')?.addEventListener('click', () => {
    const disabled = localStorage.getItem(AD_DISABLED_KEY) === '1';
    if (disabled) {
        localStorage.removeItem(AD_DISABLED_KEY);
    } else {
        localStorage.setItem(AD_DISABLED_KEY, '1');
    }
    updateAdsUI();
    setSettingsStatus(disabled ? t('廣告已重新開啟，重新整理後生效。') : t('廣告已關閉，重新整理後生效。'));
});

document.getElementById('admin-test-ad-btn')?.addEventListener('click', () => {
    _showAdToast();
    setSettingsStatus(t('廣告已觸發。'));
});

document.getElementById('admin-ai-unlimited-btn')?.addEventListener('click', () => {
    const unlimited = localStorage.getItem(AI_UNLIMITED_KEY) === '1';
    if (unlimited) {
        localStorage.removeItem(AI_UNLIMITED_KEY);
    } else {
        localStorage.setItem(AI_UNLIMITED_KEY, '1');
    }
    updateAiUnlimitedUI();
    updateProxyUsageUI();
    setSettingsStatus(unlimited ? t('AI 使用限制已恢復。') : t('AI 使用無限制已開啟，不受每日次數限制。'));
});

document.getElementById('fs-link-btn')?.addEventListener('click', async () => {
    const action = document.getElementById('fs-link-btn').dataset.fsAction;
    if (action === 'unlink') await unlinkLocalFile();
    else if (action === 'relink') await relinkLocalFile();
    else await linkLocalFile();
});
document.querySelector('[data-toggle-key]').addEventListener('click', event => {
    keyInput.type = keyInput.type === 'password' ? 'text' : 'password';
    event.currentTarget.textContent = t(keyInput.type === 'password' ? '顯示' : '隱藏');
});
