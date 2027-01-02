// 前面的檔案都載入後，第一次畫出畫面。

// === 初始化 ===
function updateDateText() {
    const dateText = new Intl.DateTimeFormat(getLang(), { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(new Date());
    document.querySelectorAll('.date-string').forEach(element => { element.textContent = dateText; });
}
updateDateText();
renderNavActive();
renderList();
updateHistoryButtons();
SuggestionDropdown.attachTo(document.getElementById('desktop-todo-input'));
renderChatHistory();
scrollChatToBottom();
initFileStorage();
initCharacterPicker();
initThemePicker();
