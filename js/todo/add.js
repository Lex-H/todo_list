// 新增、完成、刪除待辦，以及文字裡的 #標籤。

// === 新增任務 ===
function newTodoBase() {
    const now = new Date().toISOString();
    const timeBucket = currentView === 'labels' ? 'inbox' : (currentView in TIME_BUCKET_LABELS ? currentView : 'inbox');
    const categories = currentView === 'labels' && activeLabel !== ALL_LABELS ? [activeLabel] : [];
    return {
        uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}@starwish`,
        type: 'todo',
        description: '', location: '',
        dtstart: null, dtend: null, due: null, allDay: false,
        timeBucket, categories,
        priority: null,
        status: 'NEEDS-ACTION', completed: false, percentComplete: 0,
        rrule: null, parentId: null,
        planId: null, stageId: null, estimateMinutes: null,
        created: now, lastModified: now,
        gcalCalendarId: null, gcalEventId: null,
        transp: 'OPAQUE', visibility: 'PRIVATE', sequence: 0,
        valarm: [], exdate: [], recurrenceId: null,
        gcalColorId: null, completedAt: null,
    };
}

function addBlankTodo() {
    if (currentView === 'calendar') { window.StarwishCalendar?.focusAdd(); return; }
    sfx.add();
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const todo = { id, summary: '', ...newTodoBase() };
    recordUndo();
    todos.unshift(todo);
    persistTodos();
    renderList();
    const row = document.querySelector(`#mobile-ui [data-id="${CSS.escape(String(todo.id))}"]`);
    if (row) beginEdit(row, todo);
}

function addBlankTodoAfter(todoId, listContainer) {
    const currentIndex = todos.findIndex(item => String(item.id) === String(todoId));
    const currentTodo = todos[currentIndex];
    if (!currentTodo) return;
    const blankTodo = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        summary: '',
        ...newTodoBase(),
        timeBucket: StarwishDates.bucketOf(currentTodo), // 上一筆可能是依日期歸到這個視圖的
        categories: [...currentTodo.categories],
        completed: currentTodo.completed,
    };
    recordUndo();
    todos.splice(currentIndex + 1, 0, blankTodo);
    persistTodos();
    renderList();
    const row = listContainer.querySelector(`.todo-item[data-id="${CSS.escape(String(blankTodo.id))}"]`);
    if (row) beginEdit(row, blankTodo);
}

// === #標籤解析 ===
function parseHashTags(text) {
    const tags = [];
    const cleanText = text
        .replace(/(^|\s)#(\S+)/g, (_, space, tag) => { if (tag) tags.push(tag); return space; })
        .replace(/\s+/g, ' ')
        .trim();
    return { cleanText, tags };
}

function applyHashTagsSync(rawText, currentCategories) {
    const { cleanText, tags } = parseHashTags(rawText);
    if (!tags.length) return { cleanText, finalCategories: [...currentCategories], unknownTags: [] };
    const knownTags = tags.filter(t => userLabels.includes(t));
    const unknownTags = tags.filter(t => !userLabels.includes(t));
    const finalCategories = [...new Set([...currentCategories, ...knownTags])];
    return { cleanText, finalCategories, unknownTags };
}

let _tagToastQueue = [];
let _tagToastActive = false;

function queueTagToast(todoId, tagName) {
    _tagToastQueue.push({ todoId, tagName });
    if (!_tagToastActive) processTagToastQueue();
}

function processTagToastQueue() {
    if (!_tagToastQueue.length) { _tagToastActive = false; return; }
    _tagToastActive = true;
    const { todoId, tagName } = _tagToastQueue.shift();
    showTagConfirmToast(todoId, tagName, processTagToastQueue);
}

function showTagConfirmToast(todoId, tagName, onComplete) {
    const container = document.getElementById('tag-toast-container');
    const toast = document.createElement('div');
    toast.className = 'tag-confirm-toast';
    const toastMsg = document.createElement('span');
    toastMsg.textContent = t('發現新標籤 {tag}，要加入清單嗎？', { tag: '#' + tagName });
    const toastActions = document.createElement('div');
    toastActions.className = 'toast-actions';
    const toastAdd = document.createElement('button');
    toastAdd.className = 'toast-btn-add'; toastAdd.type = 'button'; toastAdd.textContent = t('新增');
    const toastSkip = document.createElement('button');
    toastSkip.className = 'toast-btn-skip'; toastSkip.type = 'button'; toastSkip.textContent = t('略過');
    toastActions.append(toastAdd, toastSkip);
    toast.append(toastMsg, toastActions);
    let resolved = false;
    let timer;
    const resolve = doAdd => {
        if (resolved) return;
        resolved = true;
        clearTimeout(timer);
        if (doAdd) {
            addLabel(tagName);
            const idx = todos.findIndex(t => String(t.id) === String(todoId));
            if (idx !== -1 && !todos[idx].categories.includes(tagName)) {
                todos = todos.map((t, i) => i === idx
                    ? { ...t, categories: [...t.categories, tagName], lastModified: new Date().toISOString() }
                    : t);
                persistTodos();
                renderList();
            }
        }
        toast.classList.add('toast-leaving');
        setTimeout(() => { toast.remove(); onComplete(); }, 300);
    };
    toast.querySelector('.toast-btn-add').addEventListener('click', () => resolve(true));
    toast.querySelector('.toast-btn-skip').addEventListener('click', () => resolve(false));
    timer = setTimeout(() => resolve(false), 5000);
    container.append(toast);
    requestAnimationFrame(() => toast.classList.add('toast-visible'));
}

// === 視圖移動通知 Toast ===
let _vcToastTimer = null;
let _vcToastEl = null;

function hideViewChangeToast() {
    if (!_vcToastEl) return;
    clearTimeout(_vcToastTimer);
    const el = _vcToastEl;
    _vcToastEl = null;
    el.classList.remove('toast-visible');
    el.classList.add('toast-leaving');
    setTimeout(() => el.remove(), 250);
}

function showViewChangeToast(message) {
    hideViewChangeToast();
    const container = document.getElementById('view-change-toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'view-change-toast';
    const msgEl = document.createElement('span');
    msgEl.className = 'vc-toast-msg';
    msgEl.textContent = message;
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'vc-toast-undo';
    undoBtn.textContent = t('撤銷');
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'vc-toast-close';
    closeBtn.setAttribute('aria-label', t('關閉'));
    closeBtn.textContent = '×';
    toast.append(msgEl, undoBtn, closeBtn);
    undoBtn.addEventListener('click', () => { hideViewChangeToast(); undo(); });
    closeBtn.addEventListener('click', () => hideViewChangeToast());
    let touchStartX = 0;
    toast.addEventListener('touchstart', e => { touchStartX = e.touches[0].clientX; }, { passive: true });
    toast.addEventListener('touchend', e => {
        if (Math.abs(e.changedTouches[0].clientX - touchStartX) > 60) hideViewChangeToast();
    }, { passive: true });
    _vcToastEl = toast;
    container.append(toast);
    requestAnimationFrame(() => toast.classList.add('toast-visible'));
    _vcToastTimer = setTimeout(hideViewChangeToast, 3000);
}

function addTodo(text, extraCategories = []) {
    recordUndo();
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const base = newTodoBase();
    const categories = [...new Set([...base.categories, ...extraCategories])];
    todos.unshift({ id, summary: text, ...base, categories });
    persistTodos();
    renderList();
    return id;
}

function toggleTodo(id) {
    recordUndo();
    const current = todos.find(todo => String(todo.id) === String(id));
    if (!current) return;
    const completed = !current.completed;
    const status = completed ? 'COMPLETED' : 'NEEDS-ACTION';
    const now = new Date().toISOString();
    todos = todos.map(todo => String(todo.id) === String(id) || String(todo.parentId) === String(id)
        ? { ...todo, completed, status, percentComplete: completed ? 100 : 0, completedAt: completed ? now : null, lastModified: now }
        : todo);
    persistTodos();
    renderList();
    if (completed) maybeShowAd();
}

function deleteTodo(row, id) {
    row.classList.add('is-removing');
    window.setTimeout(() => {
        recordUndo();
        todos = todos.filter(todo => String(todo.id) !== String(id) && String(todo.parentId) !== String(id));
        persistTodos();
        renderList();
    }, 160);
}
