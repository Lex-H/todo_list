// 語言選單，以及切換語言後重畫畫面。

// === 多語系：切換語言後重繪動態內容 ===
const LANG_NATIVE_WORDS = {
    'zh-CN': '语言', ja: '言語', ko: '언어', de: 'Sprache',
    fr: 'Langue', es: 'Idioma', pt: 'Idioma', ru: 'Язык',
    id: 'Bahasa', vi: 'Ngôn ngữ', it: 'Lingua',
};
function updateLangLabel() {
    const el = document.querySelector('[data-lang-label]');
    if (!el) return;
    const native = LANG_NATIVE_WORDS[getLang()];
    el.textContent = native ? `${native} / 語言 / Language` : '語言 / Language';
}

function updateLangSelect() {
    const button = document.getElementById('lang-select');
    if (!button) return;
    const code = getLang();
    button.textContent = window.I18N.LANGS.find(l => l.code === code)?.name || code;
    document.querySelectorAll('#lang-select-list [data-lang-code]').forEach(option => {
        option.setAttribute('aria-selected', String(option.dataset.langCode === code));
    });
}

function onLanguageChanged() {
    if (!localStorage.getItem(STORAGE_KEY)) todos = makeStarterTodos();
    updateDateText();
    renderNavActive();
    renderList();
    renderLabelsInSettings();
    _updateFsUI();
    updateAdsUI();
    updateProxyUsageUI();
    updateQuotaPlanText();
    if (adDialog.open) renderAdDialog();
    setSettingsStatus('');
    if (mediaRecorder?.state !== 'recording') {
        recordButton.querySelector('span').textContent = t('點擊頭像開始錄音');
        recordButton.setAttribute('aria-label', t('開始錄音'));
        if (!chatBusy) setChatStatus(t('點擊下方按鈕開始錄音'));
    }
    if (!chatHistory.length) {
        const empty = chatMessages.querySelector('.chat-empty');
        if (empty) empty.textContent = t('點右下方頭像開始說話，再點一次送出。');
    }
    updateLangSelect();
    updateLangLabel();
    updateProPrice();
    applyCharacter();
    window.StarwishGcal?.onLangChange();
}
window.onLangChange = onLanguageChanged;

(function initLanguageUI() {
    const { LANGS, setLang, detectLang, isChosen, markChosen } = window.I18N;
    // 不用原生 <select>：它的彈出清單由瀏覽器繪製，在手機版面會超出螢幕且無法用 CSS 控制捲動
    const select = document.getElementById('lang-select');
    const list = document.getElementById('lang-select-list');
    if (select && list) {
        const setOpen = open => {
            list.hidden = !open;
            select.setAttribute('aria-expanded', String(open));
            if (!open) return;
            const selected = list.querySelector('[aria-selected="true"]');
            selected?.focus({ preventScroll: true });
            if (selected) list.scrollTop = selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2;
            list.scrollIntoView({ block: 'nearest' });
        };
        LANGS.forEach(l => {
            const option = document.createElement('button');
            option.type = 'button';
            option.className = 'lang-select-option';
            option.textContent = l.name;
            option.dataset.langCode = l.code;
            option.setAttribute('role', 'option');
            option.addEventListener('click', () => {
                markChosen();
                setLang(l.code);
                setOpen(false);
                select.focus();
            });
            list.append(option);
        });
        updateLangSelect();
        select.addEventListener('click', () => setOpen(list.hidden));
        list.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                e.preventDefault();
                setOpen(false);
                select.focus();
                return;
            }
            const items = [...list.children];
            const index = items.indexOf(document.activeElement);
            const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[e.key];
            if (next === undefined) return;
            e.preventDefault();
            items[Math.max(0, Math.min(items.length - 1, next))].focus();
        });
        settingsDialog.addEventListener('close', () => setOpen(false));
    }
    updateLangLabel();
    const dialog = document.querySelector('[data-lang-dialog]');
    const options = document.querySelector('[data-lang-options]');
    if (!dialog || !options || isChosen()) return;
    let picked = detectLang();
    const renderOptions = () => {
        options.replaceChildren();
        LANGS.forEach(l => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'lang-option' + (l.code === picked ? ' selected' : '');
            btn.textContent = l.name;
            btn.setAttribute('role', 'radio');
            btn.setAttribute('aria-checked', String(l.code === picked));
            btn.addEventListener('click', () => { picked = l.code; renderOptions(); });
            options.append(btn);
        });
    };
    renderOptions();
    dialog.addEventListener('cancel', e => e.preventDefault());
    dialog.querySelector('[data-lang-confirm]').addEventListener('click', () => {
        markChosen();
        setLang(picked);
        dialog.close();
        if (!localStorage.getItem(ONBOARDING_KEY)) {
            const avatarDlg = document.querySelector('[data-onboard-avatar]');
            if (avatarDlg) avatarDlg.showModal();
        }
    });
    dialog.showModal();
})();
