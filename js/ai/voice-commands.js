// 把 AI 聽懂的指令（新增、修改、刪除、日期時間）套用到待辦。

// === 待辦的日期時間 ===
// 今天的只顯示時間；其他日子顯示日期（有時間就一起顯示）
function formatWhen(date, timed) {
    const sameDay = date.toDateString() === new Date().toDateString();
    const day = date.toLocaleDateString(getLang(), { month: 'numeric', day: 'numeric' });
    const time = timed ? date.toLocaleTimeString(getLang(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '';
    return [sameDay && timed ? '' : day, time].filter(Boolean).join(' ');
}

function rowWhen(todo) {
    const value = todo.dtstart || todo.due;
    if (!value) return '';
    const timed = StarwishDates.isTimed(todo);
    const date = new Date(timed ? value : `${value.slice(0, 10)}T00:00`);
    if (Number.isNaN(date.getTime()) || (!timed && date.toDateString() === new Date().toDateString())) return '';
    return formatWhen(date, timed);
}

// AI 回傳的 date / time，格式不對的當作沒說
function spokenWhen(action) {
    const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(action.time) ? action.time : '';
    let date = /^\d{4}-\d{2}-\d{2}$/.test(action.date) && !Number.isNaN(Date.parse(action.date)) ? action.date : '';
    return { date, time };
}

// 把說出的日期時間套到待辦上，回傳要更新的欄位
function applyWhen(todo, { date, time }) {
    const oldDate = (todo.dtstart || todo.due || '').slice(0, 10);
    const wasTimed = StarwishDates.isTimed(todo);
    const newTime = time || (wasTimed ? todo.dtstart.slice(11, 16) : '');
    let newDate = date || oldDate;
    if (!newDate) {
        const next = new Date();
        if (new Date(`${StarwishDates.localDateTime(next).slice(0, 10)}T${newTime}`) <= next) next.setDate(next.getDate() + 1);
        newDate = StarwishDates.localDateTime(next).slice(0, 10);
    }
    const patch = {};
    if (newTime) {
        patch.dtstart = `${newDate}T${newTime}`;
        patch.allDay = false;
        if (todo.due && todo.due.slice(0, 10) === oldDate) patch.due = null;
    } else if (todo.dtstart) {
        patch.dtstart = `${newDate}T00:00`;
    } else {
        patch.due = newDate;
    }
    if (todo.dtend && (patch.dtstart || '') !== todo.dtstart) patch.dtend = null;
    const next = { ...todo, ...patch };
    if (next.dtstart === todo.dtstart && next.due === todo.due) return null;
    const alarms = todo.valarm || [];
    const useDefault = alarms.length
        ? wasTimed !== Boolean(newTime) && alarms.length === 1 && alarms[0].trigger === StarwishReminders.DATE_ONLY_TRIGGER
        : !oldDate;
    if (useDefault) patch.valarm = StarwishReminders.defaultAlarms(next);
    return patch;
}

// 回覆裡說明排到什麼時候、何時提醒
function describeWhen(todo) {
    const value = todo.dtstart || todo.due;
    if (!value) return '';
    const timed = StarwishDates.isTimed(todo);
    const date = new Date(timed ? value : `${value.slice(0, 10)}T00:00`);
    const lines = [`📅 ${date.toLocaleDateString(getLang(), { month: 'numeric', day: 'numeric', weekday: 'short' })}${timed ? ` ${value.slice(11, 16)}` : ''}`];
    const base = StarwishReminders.baseTime(todo);
    const times = (todo.valarm || []).map(a => base + StarwishReminders.offsetMs(a.trigger))
        .filter(at => at > Date.now()).map(at => formatWhen(new Date(at), true));
    if (times.length) lines.push(`⏰ ${t('提醒：{times}', { times: times.join(t('、')) })}`);
    return '\n' + lines.join('\n');
}

function applyVoiceCommands(command) {
    const results = [];
    let changed = false;
    for (const action of command.actions) {
        if (action.type === 'clarify') {
            results.push(typeof action.question === 'string' && action.question.trim() ? action.question.trim() : t('我需要更多資訊才能處理這項待辦。'));
        } else if (action.type === 'add') {
            const text = typeof action.text === 'string' ? action.text.trim() : '';
            if (!text) results.push(t('有一項新增內容不完整，請再告訴我要新增什麼。'));
            else {
                recordUndo(); changed = true;
                const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                let todo = { id, summary: text, ...newTodoBase() };
                const when = spokenWhen(action);
                if (when.date || when.time) todo = { ...todo, ...applyWhen(todo, when) };
                todos.unshift(todo);
                results.push(t('已新增「{t}」。', { t: text }) + describeWhen(todo));
            }
        } else if (action.type === 'goal') {
            const text = typeof action.text === 'string' ? action.text.trim() : '';
            if (window.StarwishCoach?.start({ title: text })) results.push(t('關掉這個視窗，我們到教練頁一起把它拆成小步驟。'));
        } else if (action.type === 'delete' || action.type === 'update') {
            const matches = todos.filter(todo => String(todo.id) === String(action.target_id));
            if (matches.length !== 1) { results.push(t('我找不到唯一對應的待辦，請說得更具體一點。')); continue; }
            const target = matches[0];
            if (action.type === 'delete') {
                recordUndo(); changed = true;
                todos = todos.filter(todo => String(todo.id) !== String(target.id) && String(todo.parentId) !== String(target.id));
                results.push(t('已刪除「{t}」。', { t: target.summary }));
            } else {
                const newText = typeof action.new_text === 'string' ? action.new_text.trim() : '';
                const when = spokenWhen(action);
                const patch = when.date || when.time ? applyWhen(target, when) : null;
                const renamed = Boolean(newText) && newText !== target.summary;
                if (!renamed && !patch) {
                    results.push(newText || when.date || when.time
                        ? t('「{t}」目前就是這個內容。', { t: target.summary })
                        : t('我還不確定要改成什麼內容，請再說一次。'));
                } else {
                    recordUndo(); changed = true;
                    const now = new Date().toISOString();
                    const next = { ...target, ...patch, summary: renamed ? newText : target.summary, sequence: (target.sequence || 0) + 1, lastModified: now };
                    todos = todos.map(todo => String(todo.id) === String(target.id) ? next : todo);
                    const head = renamed ? t('已將「{a}」修改為「{b}」。', { a: target.summary, b: newText }) : t('已更新「{t}」。', { t: target.summary });
                    results.push(head + (patch ? describeWhen(next) : ''));
                }
            }
        } else if (action.type === 'search') {
            const rawQuery = typeof action.query === 'string' ? action.query.trim() : '';
            if (!rawQuery) { results.push(t('請告訴我要搜尋哪個關鍵字。')); continue; }
            const query = rawQuery.toLocaleLowerCase();
            const matches = todos.filter(todo => todo.summary.toLocaleLowerCase().includes(query));
            results.push(matches.length
                ? t('搜尋「{q}」的結果：', { q: rawQuery }) + '\n' + matches.map(todo => `• ${todo.summary}${todo.completed ? t('（已完成）') : ''}`).join('\n')
                : t('沒有找到符合「{q}」的待辦。', { q: rawQuery }));
        }
    }
    if (changed) { persistTodos(); renderList(); updateHistoryButtons(); }
    const answer = command.answer.trim();
    if (answer) results.push(answer);
    return results.join('\n\n') || t('我聽到了。');
}
