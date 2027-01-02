// 完整編輯視窗：日期、提醒、標籤、優先順序。

// === 完整編輯 Modal ===
const editDialog = document.querySelector('[data-edit-dialog]');

function openEditModal(todoId) {
    const todo = todos.find(t => String(t.id) === String(todoId));
    if (!todo || !editDialog) return;
    currentEditId = String(todoId);

    document.getElementById('edit-summary').value = todo.summary || '';
    document.getElementById('edit-description').value = todo.description || '';
    document.getElementById('edit-due').value = todo.due || '';
    document.getElementById('edit-dtstart').value = todo.dtstart ? todo.dtstart.slice(0, 16) : '';
    document.getElementById('edit-dtend').value = todo.dtend ? todo.dtend.slice(0, 16) : '';
    document.getElementById('edit-allday').checked = todo.allDay || false;
    document.getElementById('edit-priority').value = todo.priority ? String(todo.priority) : '';
    document.getElementById('edit-location').value = todo.location || '';

    syncBucketOptions(todo);

    renderEditCategoryChips(todo.categories || []);
    renderEditAlarmChips(todo.valarm || []);
    // 原本沒日期也沒提醒、或只有「前一天 20:00」預設值的待辦，改日期時跟著換預設提醒
    editAutoAlarms = todo.valarm?.length
        ? todo.valarm.length === 1 && todo.valarm[0].trigger === StarwishReminders.DATE_ONLY_TRIGGER
        : !StarwishDates.hasDate(todo);
    document.getElementById('edit-transp').checked = todo.transp === 'TRANSPARENT';
    document.getElementById('edit-visibility').value = todo.visibility || 'PUBLIC';
    sfx.open(); editDialog.showModal();
}

// 有填日期時，時間分類由日期決定，不能手動選；清掉日期後回到原本手動選的分類
function syncBucketOptions(todo) {
    const value = id => document.getElementById(id).value || null;
    const form = { ...todo, due: value('edit-due'), dtstart: value('edit-dtstart'), dtend: value('edit-dtend') };
    const dated = StarwishDates.hasDate(form);
    const bucket = StarwishDates.bucketOf(form);
    editDialog.querySelectorAll('input[name="timeBucket"]').forEach(radio => {
        radio.disabled = dated;
        radio.checked = radio.value === bucket;
    });
    editDialog.querySelector('[data-bucket-hint]').hidden = !dated;
}

['edit-due', 'edit-dtstart', 'edit-dtend'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => {
        const todo = todos.find(item => String(item.id) === currentEditId);
        if (todo) syncBucketOptions(todo);
    });
});

let editAutoAlarms = false;

const ALARM_LABELS = {
    '-PT0M': '事件當下',
    '-PT15M': '15 分鐘前',
    '-PT30M': '30 分鐘前',
    '-PT60M': '1 小時前',
    '-PT120M': '2 小時前',
    '-PT180M': '3 小時前',
    '-PT1440M': '1 天前',
};

// 表單目前填的日期時間
function editFormDates() {
    const value = id => document.getElementById(id).value || null;
    return { due: value('edit-due'), dtstart: value('edit-dtstart'), allDay: document.getElementById('edit-allday').checked };
}

function alarmLabel(trigger) {
    if (ALARM_LABELS[trigger]) return t(ALARM_LABELS[trigger]);
    const form = editFormDates();
    if (trigger === StarwishReminders.DATE_ONLY_TRIGGER && !StarwishDates.isTimed(form)) return t('前一天 20:00');
    const at = StarwishReminders.baseTime(form) + StarwishReminders.offsetMs(trigger);
    return Number.isFinite(at) ? formatWhen(new Date(at), true) : trigger;
}

function alarmChips() {
    return [...document.querySelectorAll('#edit-valarm-list .alarm-chip')];
}

function addAlarmChip(alarm) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-chip selected alarm-chip';
    btn.dataset.trigger = alarm.trigger;
    btn.dataset.action = alarm.action || 'DISPLAY';
    btn.textContent = alarmLabel(alarm.trigger);
    btn.addEventListener('click', () => {
        editAutoAlarms = false;
        btn.remove();
        syncAlarmControls();
    });
    document.getElementById('edit-valarm-list').append(btn);
}

function showAlarmMessage(text) {
    const el = editDialog.querySelector('[data-alarm-message]');
    el.textContent = text;
    el.hidden = !text;
}

function syncAlarmControls() {
    const full = alarmChips().length >= StarwishReminders.MAX_ALARMS;
    document.getElementById('edit-valarm-add').disabled = full;
    if (full) editDialog.querySelector('[data-alarm-custom]').hidden = true;
    showAlarmMessage(full ? t('每個待辦最多 {n} 個提醒。', { n: StarwishReminders.MAX_ALARMS }) : '');
}

function renderEditAlarmChips(alarms) {
    document.getElementById('edit-valarm-list').replaceChildren();
    alarms.forEach(addAlarmChip);
    editDialog.querySelector('[data-alarm-custom]').hidden = true;
    syncAlarmControls();
}

function syncAlarmsWithDates() {
    if (editAutoAlarms) renderEditAlarmChips(StarwishReminders.defaultAlarms(editFormDates()));
    else alarmChips().forEach(chip => { chip.textContent = alarmLabel(chip.dataset.trigger); });
}

['edit-due', 'edit-dtstart', 'edit-allday'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', syncAlarmsWithDates);
});

function renderEditCategoryChips(selected) {
    const container = document.getElementById('edit-categories');
    if (!container) return;
    container.replaceChildren();
    userLabels.forEach(label => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cat-chip${selected.includes(label) ? ' selected' : ''}`;
        btn.textContent = t(label);
        btn.dataset.label = label;
        btn.addEventListener('click', () => {
            btn.classList.toggle('selected');
            btn.classList.remove('chip-flash-anim');
            void btn.offsetWidth;
            btn.classList.add('chip-flash-anim');
            btn.addEventListener('animationend', () => btn.classList.remove('chip-flash-anim'), { once: true });
        });
        container.append(btn);
    });
}

function saveEditModal() {
    if (!currentEditId) return;
    const todo = todos.find(t => String(t.id) === currentEditId);
    if (!todo) return;
    const prevBucket = StarwishDates.bucketOf(todo);
    const prevCats = [...(todo.categories || [])];

    const summaryEl = document.getElementById('edit-summary');
    const rawSummary = summaryEl.value.trim();
    if (!rawSummary) { summaryEl.focus(); return; }
    const { cleanText: summary, finalCategories: hashTagCats, unknownTags: hashUnknown } = applyHashTagsSync(rawSummary, []);

    const bucketRadio = editDialog.querySelector('input[name="timeBucket"]:checked');
    const manualBucket = bucketRadio?.value || 'inbox';
    const chipCategories = [...editDialog.querySelectorAll('.cat-chip.selected')].map(b => b.dataset.label);
    const categories = [...new Set([...chipCategories, ...hashTagCats])];
    const priorityVal = document.getElementById('edit-priority').value;
    const due = document.getElementById('edit-due').value || null;
    const allDay = document.getElementById('edit-allday').checked;
    const dtstart = document.getElementById('edit-dtstart').value || null;
    const dtend = document.getElementById('edit-dtend').value || null;
    const location = document.getElementById('edit-location').value.trim();
    const description = document.getElementById('edit-description').value.trim();
    const dated = StarwishDates.hasDate({ due, dtstart, dtend });
    const timeBucket = dated ? todo.timeBucket : manualBucket;
    const nextBucket = StarwishDates.bucketOf({ ...todo, due, dtstart, dtend, timeBucket });
    const transp = document.getElementById('edit-transp').checked ? 'TRANSPARENT' : 'OPAQUE';
    const visibility = document.getElementById('edit-visibility').value || 'PUBLIC';
    const valarm = alarmChips().map(c => ({ trigger: c.dataset.trigger, action: c.dataset.action }));

    recordUndo();
    const now = new Date().toISOString();
    todos = todos.map(t => String(t.id) === currentEditId
        ? { ...t, summary, description, location, dtstart, dtend, due, allDay, timeBucket, categories, priority: priorityVal ? Number(priorityVal) : null, transp, visibility, valarm, sequence: (t.sequence || 0) + 1, lastModified: now }
        : t);
    persistTodos();
    sfx.save();
    const savedEditId = currentEditId;
    editDialog.close();
    currentEditId = null;
    renderList();
    const vcMessages = [];
    if (prevBucket !== nextBucket) vcMessages.push(t('移至「{b}」', { b: t(TIME_BUCKET_LABELS[nextBucket] || nextBucket) }));
    categories.filter(c => !prevCats.includes(c)).forEach(l => vcMessages.push(t('加入「{l}」', { l: t(l) })));
    prevCats.filter(c => !categories.includes(c)).forEach(l => vcMessages.push(t('移除「{l}」', { l: t(l) })));
    if (vcMessages.length) showViewChangeToast(t('任務已{msgs}', { msgs: vcMessages.join(t('、')) }));
    hashUnknown.forEach(tag => queueTagToast(savedEditId, tag));
}

document.querySelector('[data-edit-save]')?.addEventListener('click', saveEditModal);
document.querySelector('[data-edit-cancel]')?.addEventListener('click', () => {
    editDialog?.close();
    currentEditId = null;
});

function addUserAlarm(trigger) {
    if (alarmChips().some(c => c.dataset.trigger === trigger)) return;
    if (alarmChips().length >= StarwishReminders.MAX_ALARMS) return;
    editAutoAlarms = false;
    addAlarmChip({ trigger });
    syncAlarmControls();
}

document.getElementById('edit-valarm-add')?.addEventListener('change', function () {
    const trigger = this.value;
    if (!trigger) return;
    this.value = '';
    const custom = editDialog.querySelector('[data-alarm-custom]');
    custom.hidden = trigger !== 'custom';
    if (trigger !== 'custom') { addUserAlarm(trigger); return; }
    const base = StarwishReminders.baseTime(editFormDates());
    if (!Number.isFinite(base)) {
        custom.hidden = true;
        showAlarmMessage(t('請先填開始時間或截止日期。'));
        return;
    }
    showAlarmMessage('');
    custom.querySelector('input').value = StarwishDates.localDateTime(new Date(base - 60 * 60000));
});

// 自訂時間存成「距離事件多久」，之後改事件時間，提醒會跟著移動
document.querySelector('[data-alarm-custom-add]')?.addEventListener('click', () => {
    const custom = editDialog.querySelector('[data-alarm-custom]');
    const form = editFormDates();
    const base = StarwishReminders.baseTime(form);
    const at = new Date(custom.querySelector('input').value).getTime();
    if (!Number.isFinite(at) || !Number.isFinite(base)) return;
    if (at <= Date.now()) { showAlarmMessage(t('這個時間已經過了。')); return; }
    // 只有日期的待辦，當天任何時間都可以
    const latest = StarwishDates.isTimed(form) ? base : new Date(base).setHours(23, 59, 0, 0);
    if (at > latest) { showAlarmMessage(t('提醒時間不能晚於事件時間。')); return; }
    custom.hidden = true;
    showAlarmMessage('');
    addUserAlarm(StarwishReminders.trigger(Math.round((at - base) / 60000)));
});
