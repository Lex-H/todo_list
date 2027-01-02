// 設定視窗裡的 API Key、清除對話、刪除全部待辦。

document.querySelector('[data-save-key]').addEventListener('click', () => {
    const value = keyInput.value.trim();
    if (!value) { setSettingsStatus(t('請先輸入 API Key。')); keyInput.focus(); return; }
    localStorage.setItem(API_KEY_STORAGE, value);
    sfx.save();
    setSettingsStatus(t('已自動儲存在這台裝置。'));
});
let _apiKeyJustCleared = false;
keyInput.addEventListener('input', () => {
    if (_apiKeyJustCleared) { _apiKeyJustCleared = false; return; }
    if (keyInput.value.trim()) {
        localStorage.setItem(API_KEY_STORAGE, keyInput.value.trim());
        setSettingsStatus(t('輸入內容已自動儲存在這台裝置。'));
    }
});
document.querySelector('[data-clear-key]').addEventListener('click', () => {
    localStorage.removeItem(API_KEY_STORAGE);
    keyInput.value = '';
    _apiKeyJustCleared = true;
    setSettingsStatus(t('已清除本機 API Key。'));
});
document.querySelector('[data-clear-chat]').addEventListener('click', () => {
    if (!window.confirm(t('確定要清除過去的聊天對話嗎？'))) return;
    if (!window.confirm(t('再次確認：這會永久刪除本機儲存的聊天紀錄。要繼續嗎？'))) return;
    chatHistory = [];
    localStorage.removeItem(CHAT_STORAGE_KEY);
    chatMessages.replaceChildren();
    const empty = document.createElement('p');
    empty.className = 'chat-empty';
    empty.textContent = t('點右下方頭像開始說話，再點一次送出。');
    chatMessages.append(empty);
    setSettingsStatus(t('已清除過去對話。'));
});
document.querySelector('[data-delete-all-todos]').addEventListener('click', () => {
    if (!window.confirm(t('確定要刪除所有待辦事項嗎？'))) return;
    if (!window.confirm(t('再次確認：這會永久刪除全部待辦事項。要繼續嗎？'))) return;
    if (todos.length) recordUndo();
    todos = [];
    window.StarwishGcal?.keepEvents();
    persistTodos();
    renderList();
    updateHistoryButtons();
    setSettingsStatus(t('已刪除所有待辦事項。'));
});
