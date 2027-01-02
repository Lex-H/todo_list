// 登入、登出、雲端資料更新時，換掉畫面上的待辦。

// === 帳號與待辦的對應 ===
// 必須登入才能使用；todosOwner 為 null 時，localStorage 裡的待辦只可能是改版前留下的。
// 畫面上的待辦屬於 todosOwner。登出時把該帳號的待辦收進自己的
// 暫存，清空畫面，避免被下一個登入的帳號上傳。
const stashKey = uid => `${STORAGE_KEY}_${uid}`;

function setTodosOwner(uid) {
    todosOwner = uid;
    try {
        if (uid) localStorage.setItem(OWNER_KEY, uid); else localStorage.removeItem(OWNER_KEY);
    } catch {}
    persistPending();
    window.StarwishGcal?.onOwnerChange();
}

function replaceTodos(items) {
    todos = StarwishSchema.fixHierarchy(items);
    savedTodos = snapshotTodos();
    window.StarwishGcal?.onReplaced();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(todos)); } catch {}
    undoStack = [];
    redoStack = [];
    renderList();
    updateHistoryButtons();
}

// 改版前未登入時留下的待辦（第一次登入時併入，避免遺失），去掉沒改過的歡迎範例
function getGuestTodos() {
    const starters = makeStarterTodos();
    return todos.filter(item => !starters.some(s =>
        s.id === item.id && s.summary === item.summary && s.completed === item.completed)
        || todos.some(child => String(child.parentId) === String(item.id)));
}

function stashOwnerTodos() {
    try {
        localStorage.removeItem(STORAGE_KEY); // 先騰出空間，避免容量不足而存不進去
        localStorage.setItem(stashKey(todosOwner), JSON.stringify({ todos, pending: pendingTodos }));
    } catch (e) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(todos)); } catch {}
        console.warn('[starwish] 無法暫存登出帳號的待辦', e);
        return false;
    }
    // 連結的本機檔案屬於登出的帳號：寫入最後內容後解除連結，檔案本身保留
    if (fsHandle) {
        clearTimeout(_fsPersistTimer);
        _writeFsData();
        fsHandle = null;
        _idbDel();
        _updateFsUI();
    }
    return true;
}

window.onFirebaseSignedIn = function (uid) {
    if (todosOwner === uid) return;
    if (todosOwner) window.onFirebaseSignedOut();
    const guest = getGuestTodos();
    let stash = null;
    try { stash = JSON.parse(localStorage.getItem(stashKey(uid))); } catch {}
    const stashed = Array.isArray(stash?.todos) ? stash.todos.map(migrateTodo) : null;
    // 舊版暫存只有 dirty 標記，不知道改了哪些，整份都當成還沒送出
    pendingTodos = stash?.pending || (stashed && stash.dirty ? StarwishSchema.markAll({}, stashed) : {});
    StarwishSchema.markAll(pendingTodos, guest);
    setTodosOwner(uid);
    if (stashed) {
        replaceTodos(StarwishSchema.mergeNewest(stashed, guest));
        try { localStorage.removeItem(stashKey(uid)); } catch {}
    }
};

window.onFirebaseSignedOut = function () {
    if (!todosOwner || !stashOwnerTodos()) return;
    pendingTodos = {};
    setTodosOwner(null);
    replaceTodos([]);
};

// 登入後第一次讀到雲端資料。cloudTodos 為 null 代表雲端什麼都沒有；
// fresh 代表雲端還不是新格式，要把全部待辦重新寫一次。
window.onFirebaseInitialSync = function (cloudTodos, fresh) {
    if (!cloudTodos) StarwishSchema.markAll(pendingTodos, todos);
    const merged = StarwishSchema.applyPending(cloudTodos || [], todos, pendingTodos, migrateTodo);
    if (fresh) StarwishSchema.markAll(pendingTodos, merged);
    replaceTodos(StarwishSchema.sortByOrder(merged));
    persistTodos();
    window.StarwishGcal?.onSynced();
};

window.onFirebaseTodosUpdate = function (cloudTodos) {
    // 還沒送達的修改繼續留在畫面上；用副本，因為送達與否由 onFirebaseSaved 決定
    const pending = JSON.parse(JSON.stringify(pendingTodos));
    const merged = StarwishSchema.fixHierarchy(StarwishSchema.sortByOrder(
        StarwishSchema.applyPending(cloudTodos, todos, pending, migrateTodo)));
    if (StarwishSchema.stable(merged) !== StarwishSchema.stable(todos)) replaceTodos(merged);
};

window.onFirebaseSaved = function (sent) {
    sent.forEach(([id, rev]) => { if (pendingTodos[id]?.rev === rev) delete pendingTodos[id]; });
    persistPending();
};
