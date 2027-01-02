// 設定視窗：標籤、角色、主題。

// === 設定 ===
const API_KEY_STORAGE = 'starwish_gemini_api_key';
const CHAT_STORAGE_KEY = 'starwish_chat_history';
const CHAT_HISTORY_DAYS = 3;
// 部署 Firebase Function 後，把下方空字串換成你的 Function URL
// 格式：https://geminiproxy-XXXXXXXX-de.a.run.app
const GEMINI_PROXY_URL = 'https://asia-east1-todo-list-launch-test.cloudfunctions.net/geminiProxy';
const settingsDialog = document.querySelector('[data-settings-dialog]');
const chatDialog = document.querySelector('[data-chat-dialog]');
const keyInput = document.querySelector('#api-key-input');
const chatMessages = document.querySelector('[data-chat-messages]');
const chatStatus = document.querySelector('[data-chat-status]');
const recordButton = document.querySelector('[data-record]');
const retryVoiceButton = document.querySelector('[data-retry-voice]');
const stopVoiceButton = document.querySelector('[data-stop-voice]');

// === 標籤管理 ===
function renderLabelsInSettings() {
    const container = document.getElementById('labels-list');
    if (!container) return;
    container.replaceChildren();
    userLabels.forEach(label => {
        const item = document.createElement('div');
        item.className = 'label-item';
        const nameSpan = document.createElement('span');
        nameSpan.textContent = t(label);
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'label-delete-btn';
        delBtn.textContent = '×';
        delBtn.setAttribute('aria-label', t('刪除標籤「{l}」', { l: t(label) }));
        delBtn.addEventListener('click', () => deleteLabel(label));
        item.append(nameSpan, delBtn);
        container.append(item);
    });
}

function addLabel(name) {
    const trimmed = name.trim();
    if (!trimmed || userLabels.includes(trimmed)) return false;
    userLabels.push(trimmed);
    persistLabels();
    renderLabelsInSettings();
    if (currentView === 'labels') renderList();
    return true;
}

function deleteLabel(label) {
    if (!window.confirm(t('確定要刪除標籤「{l}」嗎？此操作無法復原。', { l: t(label) }))) return;
    if (!window.confirm(t('再次確認：永久刪除標籤「{l}」。要繼續嗎？', { l: t(label) }))) return;
    userLabels = userLabels.filter(l => l !== label);
    if (activeLabel === label) activeLabel = ALL_LABELS;
    persistLabels();
    renderLabelsInSettings();
    if (currentView === 'labels') renderList();
}

document.getElementById('label-add-btn')?.addEventListener('click', () => {
    const input = document.getElementById('label-input');
    if (addLabel(input.value)) { input.value = ''; input.focus(); }
});
document.getElementById('label-input')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); document.getElementById('label-add-btn')?.click(); }
});

function setSettingsStatus(msg) {
    document.querySelector('[data-settings-status]').textContent = msg;
}

// === 角色選擇（頭像＋聲音＋語氣） ===
function applyCharacter() {
    const ch = getCharacter();
    const src = `assets/${ch.avatar}`;
    document.querySelectorAll('img.avatar, .voice-avatar-control img, .chat-title img').forEach(img => { img.src = src; });
    document.querySelectorAll('[data-chat-title]').forEach(el => {
        el.textContent = t('和{name}聊聊', { name: characterDisplayName(ch) });
    });
    document.querySelectorAll('[data-avatar-picker] .avatar-pick-btn').forEach(btn => {
        btn.setAttribute('aria-pressed', btn.dataset.character === ch.id ? 'true' : 'false');
    });
}

function initCharacterPicker() {
    applyCharacter();
    document.querySelectorAll('[data-avatar-picker]').forEach(picker => {
        picker.addEventListener('click', e => {
            const btn = e.target.closest('[data-character]');
            if (!btn) return;
            localStorage.setItem(CHARACTER_STORAGE_KEY, btn.dataset.character);
            applyCharacter();
        });
    });
}

// === 主題選擇 ===
function applyTheme(theme) {
    document.body.classList.remove('theme-light', 'theme-healing');
    if (theme === 'light')   document.body.classList.add('theme-light');
    if (theme === 'healing') document.body.classList.add('theme-healing');
    document.querySelectorAll('[data-theme-picker] .theme-pick-btn').forEach(btn => {
        btn.setAttribute('aria-pressed', btn.dataset.theme === theme ? 'true' : 'false');
    });
}

function initThemePicker() {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) || 'dark';
    applyTheme(saved);
    document.querySelectorAll('[data-theme-picker]').forEach(picker => {
        picker.addEventListener('click', e => {
            const btn = e.target.closest('[data-theme]');
            if (!btn) return;
            localStorage.setItem(THEME_STORAGE_KEY, btn.dataset.theme);
            applyTheme(btn.dataset.theme);
        });
    });
}

function showSettings() {
    keyInput.value = localStorage.getItem(API_KEY_STORAGE) || '';
    setSettingsStatus(keyInput.value ? t('API Key 已儲存在本機。') : '');
    renderLabelsInSettings();
    _updateFsUI();
    // 第一次開啟設定且支援本機儲存 → 自動彈出選擇對話框
    if (!localStorage.getItem('_sw_fs_prompted') && window.showSaveFilePicker && !fsHandle) {
        localStorage.setItem('_sw_fs_prompted', '1');
        setTimeout(linkLocalFile, 300);
    }
    updateAdsUI();
    updateProxyUsageUI();
    sfx.open(); settingsDialog.showModal();
}

document.querySelectorAll('[data-open-settings]').forEach(button => button.addEventListener('click', showSettings));
