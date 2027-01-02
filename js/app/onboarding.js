// 第一次使用：選頭像、選主題。

// === 引導流程（頭像 → 主題） ===
document.querySelector('[data-onboard-avatar-confirm]')?.addEventListener('click', () => {
    document.querySelector('[data-onboard-avatar]').close();
    const themeDlg = document.querySelector('[data-onboard-theme]');
    if (themeDlg) themeDlg.showModal();
});

document.querySelector('[data-onboard-theme-confirm]')?.addEventListener('click', () => {
    localStorage.setItem(ONBOARDING_KEY, '1');
    document.querySelector('[data-onboard-theme]').close();
});

['[data-onboard-avatar]', '[data-onboard-theme]'].forEach(sel => {
    document.querySelector(sel)?.addEventListener('cancel', e => e.preventDefault());
});
