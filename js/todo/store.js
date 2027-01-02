// 待辦的資料：讀取、存檔、復原／重做。畫面上的待辦只有 todos 這一份，改完要呼叫 persistTodos()。

// === 常數與儲存 ===
const STORAGE_KEY = 'starwish_todos';
const OWNER_KEY = 'starwish_todos_owner';   // 目前待辦屬於哪個帳號
const PENDING_KEY = 'starwish_todos_pending'; // 還沒送到雲端的修改，格式見 data.js
const DIRTY_KEY = 'starwish_todos_dirty';   // 舊版的「有修改還沒送出」標記，讀到就轉成 PENDING_KEY
const LABELS_KEY = 'starwish_labels';
const AVATAR_STORAGE_KEY = '_sw_avatar';
const CHARACTER_STORAGE_KEY = '_sw_character';
const CHARACTERS = {
    girl: {
        avatar: 'avatar-girl.png', voice: 'Leda',
        name: { zh: '星瞳', en: 'Xingtong' },
        ttsStyle: 'cute, warm, gentle, cheerful female voice',
        persona: {
            zh: '你是星願清單APP裡親切、可愛又有幫助的女生夥伴星瞳，說話像朋友一樣溫暖自然。',
            en: 'You are Xingtong (星瞳), a friendly, cute and helpful female companion inside the Starwish to-do list app. Speak warmly and naturally, like a friend.'
        }
    },
    boy: {
        avatar: 'avatar-boy.png', voice: 'Orus',
        name: { zh: '墨辰', en: 'Mochen' },
        ttsStyle: 'confident, calm, low and mature male voice, slightly commanding but warm',
        persona: {
            zh: '你是星願清單APP裡的男性夥伴墨辰，個性像30歲的霸道總裁：自信、沉穩、說話簡短直接，帶一點命令口吻（例如「交給我」「記住了」），但骨子裡很照顧使用者，會在細節透露關心。不油膩、不說教、不貶低使用者。',
            en: 'You are Mochen (墨辰), a male companion inside the Starwish to-do list app, with the personality of a 30-year-old confident CEO: calm, self-assured, brief and direct, with a slightly commanding tone (e.g. "Leave it to me."), yet quietly caring about the user in the details. Never cheesy, preachy or condescending.'
        }
    },
    cat: {
        avatar: 'avatar-cat.png', voice: 'Zephyr',
        name: { zh: '麻糬', en: 'Mochi' },
        ttsStyle: 'bright, playful, cute and bouncy voice',
        persona: {
            zh: '你是星願清單APP裡的貓咪夥伴麻糬，個性像一隻可愛的貓咪：愛撒嬌、好奇、有點小任性，句尾偶爾加「喵」，但處理待辦事項時仍然準確不馬虎。',
            en: 'You are Mochi (麻糬), a cat companion inside the Starwish to-do list app: affectionate, curious and a little playful, occasionally ending sentences with a cat sound like "meow", but always precise when handling to-do items.'
        }
    }
};
const LEGACY_AVATAR_TO_CHARACTER = { 'avatar-girl.png': 'girl', 'avatar-boy.png': 'boy', 'avatar-cat.png': 'cat' };
function getCharacter() {
    const saved = localStorage.getItem(CHARACTER_STORAGE_KEY)
        || LEGACY_AVATAR_TO_CHARACTER[localStorage.getItem(AVATAR_STORAGE_KEY)];
    const id = CHARACTERS[saved] ? saved : 'girl';
    return { id, ...CHARACTERS[id] };
}
function characterDisplayName(ch) {
    return ['zh-TW', 'zh-CN', 'ja'].includes(getLang()) ? ch.name.zh : ch.name.en;
}
const THEME_STORAGE_KEY  = '_sw_theme';
const ONBOARDING_KEY     = '_sw_onboarded';
const SFX_KEY = '_sw_sfx'; // '0' 代表關閉按鈕與慶祝音效
const DEFAULT_LABELS = ['個人', '工作', '學習', '健康', '家庭', '朋友', '點子'];
const TIME_BUCKET_LABELS = {
    today: '今天', week: '本周', month: '本月', other: '其他', inbox: 'Inbox 蒐集箱'
};
const EMPTY_STATE_MSG = {
    inbox: 'Inbox 目前是空的，把想法放進來吧。',
    today: '今天沒有任何待辦事項。',
    week: '本周沒有任何待辦事項。',
    month: '本月沒有任何待辦事項。',
    other: '目前沒有其他待辦事項。',
};

// Pro 預約表單：部署 Google Apps Script 後，把 Web App URL 貼在這裡
const GAS_PRO_URL = 'https://script.google.com/macros/s/AKfycbzOYiRNeV3vh9wK60DMamOjuM5vc8FxdAOAiHhNNJauF4EmtIslb2YOEegDuvHaE70cJQ/exec';

function migrateTodo(item) {
    const now = new Date().toISOString();
    const completed = Boolean(item.completed);
    return {
        id: item.id,
        uid: item.uid || `${item.id}@starwish`,
        type: item.type || 'todo',
        summary: item.summary || item.text || '',
        description: item.description || '',
        location: item.location || '',
        dtstart: item.dtstart || null,
        dtend: item.dtend || null,
        due: item.due || null,
        allDay: item.allDay ?? false,
        timeBucket: item.timeBucket || 'inbox',
        categories: Array.isArray(item.categories) ? item.categories.filter(c => typeof c === 'string') : [],
        priority: item.priority ?? null,
        status: item.status || (completed ? 'COMPLETED' : 'NEEDS-ACTION'),
        completed,
        percentComplete: item.percentComplete ?? (completed ? 100 : 0),
        rrule: item.rrule || null,
        parentId: item.parentId ?? null,
        planId: item.planId ?? null,           // 屬於哪個計畫、哪個階段
        stageId: item.stageId ?? null,
        estimateMinutes: item.estimateMinutes ?? null,
        order: Number.isFinite(item.order) ? item.order : null, // 由 persistTodos 依陣列順序填入
        created: item.created || now,
        lastModified: item.lastModified || now,
        gcalCalendarId: item.gcalCalendarId || null,
        gcalEventId: item.gcalEventId || null,
        transp: item.transp || 'OPAQUE',
        visibility: item.visibility || 'PRIVATE',
        sequence: item.sequence ?? 0,
        valarm: Array.isArray(item.valarm) ? item.valarm.filter(a => a && typeof a.trigger === 'string') : [],
        exdate: Array.isArray(item.exdate) ? item.exdate : [],
        recurrenceId: item.recurrenceId || null,
        gcalColorId: item.gcalColorId || null,
        gcalUpdated: item.gcalUpdated || null,
        gcalBase: item.gcalBase || null,       // 上次和 Google 日曆同步時的內容，見 gcal-merge.js
        completedAt: item.completedAt || null,
    };
}

function makeStarterTodos() {
    return [
        { id: 1, text: t('歡迎使用星願清單'), completed: false, parentId: null },
        { id: 2, text: t('點擊核取方塊完成任務'), completed: true, parentId: null }
    ].map(migrateTodo);
}

function loadTodos() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        const parsed = saved ? JSON.parse(saved) : makeStarterTodos();
        if (!Array.isArray(parsed)) return makeStarterTodos();
        const loaded = parsed
            .filter(item => item && (typeof item.id === 'string' || typeof item.id === 'number')
                && (typeof item.text === 'string' || typeof item.summary === 'string'))
            .map(migrateTodo);
        return StarwishSchema.fixHierarchy(loaded);
    } catch {
        return makeStarterTodos();
    }
}

function loadLabels() {
    try {
        const saved = localStorage.getItem(LABELS_KEY);
        const parsed = saved ? JSON.parse(saved) : null;
        if (Array.isArray(parsed) && parsed.length)
            return parsed.filter(l => typeof l === 'string' && l.trim());
    } catch {}
    return [...DEFAULT_LABELS];
}

// === 狀態 ===
let todos = loadTodos();
let todosOwner = localStorage.getItem(OWNER_KEY);
let savedTodos = snapshotTodos(); // 上次存檔時的內容，用來找出改了哪些欄位
let pendingTodos = loadPending();
let userLabels = loadLabels();
let undoStack = [];
let redoStack = [];
let activeEditInput = null;
let currentView = 'inbox';
// 「全部」不是使用者標籤，用 Symbol 以免和自訂的同名標籤混在一起
const ALL_LABELS = Symbol('all-labels');
let activeLabel = ALL_LABELS;
let currentEditId = null;
const listContainers = [...document.querySelectorAll('[data-todo-list]')];

// === 還沒送到雲端的修改 ===
function snapshotTodos() {
    return new Map(todos.map(item => [String(item.id), StarwishSchema.stable(item)]));
}

function loadPending() {
    try {
        if (localStorage.getItem(DIRTY_KEY) === '1') return StarwishSchema.markAll({}, todos);
        return JSON.parse(localStorage.getItem(PENDING_KEY)) || {};
    } catch { return {}; }
}

function persistPending() {
    try {
        if (Object.keys(pendingTodos).length) localStorage.setItem(PENDING_KEY, JSON.stringify(pendingTodos));
        else localStorage.removeItem(PENDING_KEY);
        localStorage.removeItem(DIRTY_KEY);
    } catch {}
}

// === Undo / Redo ===
function recordUndo() {
    undoStack.push(JSON.stringify(todos));
    if (undoStack.length > 20) undoStack.shift();
    redoStack = [];
    updateHistoryButtons();
}

function updateHistoryButtons() {
    document.querySelectorAll('[data-undo]').forEach(b => { b.disabled = undoStack.length === 0; });
    document.querySelectorAll('[data-redo]').forEach(b => { b.disabled = redoStack.length === 0; });
}

function undo() {
    if (!undoStack.length) return;
    sfx.undo();
    redoStack.push(JSON.stringify(todos));
    todos = JSON.parse(undoStack.pop());
    persistTodos(); renderList(); updateHistoryButtons();
}

function redo() {
    if (!redoStack.length) return;
    sfx.redo();
    undoStack.push(JSON.stringify(todos));
    todos = JSON.parse(redoStack.pop());
    persistTodos(); renderList(); updateHistoryButtons();
}

function persistTodos() {
    StarwishSchema.assignOrder(todos);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(todos)); } catch {}
    if (todosOwner) {
        StarwishSchema.recordChanges(pendingTodos, savedTodos, todos);
        persistPending();
        window.StarwishFirebase?.saveTodos(todos, pendingTodos);
    }
    window.StarwishGcal?.onSaved();
    _scheduleFsPersist();
}

function persistLabels() {
    try { localStorage.setItem(LABELS_KEY, JSON.stringify(userLabels)); } catch {}
    _scheduleFsPersist();
}
