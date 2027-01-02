// === Google 行程與待辦的對照與合併 ===
// 只有純函式，不碰畫面、儲存或網路；同步流程在 gcal.js。
//
// 已連動的待辦有這些欄位：
//   gcalEventId     對應的 Google 行程
//   gcalCalendarId  哪個 Google 帳號的日曆（舊資料是 'primary'）
//   gcalUpdated     上次同步時，行程在 Google 的修改時間
//   gcalBase        上次同步時兩邊一致的內容 { summary, description, location, when }
// 和 gcalBase 比對，就知道哪一邊改了哪個欄位，所以兩邊改不同欄位時都會保留。
(function () {
    const FIELDS = ['summary', 'description', 'location', 'when'];
    const HOUR = 60 * 60 * 1000;

    // --- 日期 ---
    const pad = n => String(n).padStart(2, '0');
    const localDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const localDateTime = d => `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const isUtc = value => /(Z|[+-]\d\d:?\d\d)$/.test(value);
    // 待辦的時間大多是當地時間；匯入的資料可能帶時區，換成當地的
    const local = value => (value.length > 10 && isUtc(value) ? localDateTime(new Date(value)) : value.slice(0, 16));
    const addDays = (date, n) => {
        const [y, m, d] = date.split('-').map(Number);
        return localDate(new Date(y, m - 1, d + n));
    };

    const text = value => (value || '').replace(/\r\n?/g, '\n').trim();

    // --- 兩邊共同的寫法，比對時才不會因為格式不同而誤判 ---
    // when：整天是 '起日/迄日'（含迄日），有時刻是 '起/迄'，沒有日期是 null
    function whenOf(todo) {
        const start = todo.dtstart || todo.dtend;
        if (!start) {
            if (!todo.due) return null;
            const day = local(todo.due).slice(0, 10);
            return `${day}/${day}`;
        }
        const from = local(start);
        const to = todo.dtend ? local(todo.dtend) : '';
        if (todo.allDay || from.length <= 10) {
            const first = from.slice(0, 10);
            const last = to.slice(0, 10);
            return `${first}/${last > first ? last : first}`;
        }
        // 沒有結束時間的待辦，在 Google 顯示成一小時
        return `${from}/${to.length > 10 && to > from ? to : localDateTime(new Date(new Date(from).getTime() + HOUR))}`;
    }

    const wire = todo => ({
        summary: text(todo.summary),
        description: text(todo.description),
        location: text(todo.location),
        when: whenOf(todo),
    });

    const isAllDay = when => when.indexOf('/') === 10;
    const lastDay = when => when.split('/')[1].slice(0, 10);
    const firstDay = when => when.slice(0, 10);

    // --- Google 行程 → 待辦欄位 ---
    function eventFields(event) {
        const allDay = Boolean(event.start.date);
        let dtstart, dtend;
        if (allDay) {
            // Google 的全天行程結束日是「隔天」，換成最後一天
            const last = event.end?.date > event.start.date ? addDays(event.end.date, -1) : event.start.date;
            dtstart = `${event.start.date}T00:00`;
            dtend = `${last}T23:59`;
        } else {
            dtstart = localDateTime(new Date(event.start.dateTime));
            dtend = localDateTime(new Date(event.end?.dateTime || event.start.dateTime));
        }
        return {
            summary: event.summary?.trim() || t('（未命名行程）'),
            description: htmlToText(event.description),
            location: event.location || '',
            dtstart, dtend, allDay,
            transp: event.transparency === 'transparent' ? 'TRANSPARENT' : 'OPAQUE',
        };
    }

    // Google 的說明欄可能含 HTML；DOMParser 不會執行其中的程式
    function htmlToText(html) {
        if (!html) return '';
        const withBreaks = html.replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '\n');
        return new DOMParser().parseFromString(withBreaks, 'text/html').body.textContent.trim();
    }

    const eventWire = event => wire(eventFields(event));

    function applyWhen(todo, when) {
        const [start, end] = when.split('/');
        const allDay = isAllDay(when);
        const onlyDue = !todo.dtstart && !todo.dtend;
        if (onlyDue && allDay && start === end) return { due: start }; // 只有截止日的待辦維持原樣
        let due = onlyDue ? null : todo.due;
        // 截止日原本和開始日同一天的，跟著移動
        const before = whenOf(todo);
        if (due && before && due.slice(0, 10) === firstDay(before)) due = firstDay(when);
        return allDay
            ? { dtstart: `${start}T00:00`, dtend: `${end}T23:59`, allDay, due }
            : { dtstart: start, dtend: end, allDay, due };
    }

    // --- 待辦欄位 → Google 行程 ---
    function eventBody(fields) {
        const body = {};
        if ('summary' in fields) body.summary = fields.summary;
        if ('location' in fields) body.location = fields.location;
        if ('description' in fields) {
            body.description = /[<>&]/.test(fields.description)
                ? fields.description.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                : fields.description;
        }
        if (fields.when) {
            const [start, end] = fields.when.split('/');
            const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
            // 全天和有時刻的互換時，要把另一種寫法清成 null
            const point = (value, date) => (isAllDay(fields.when)
                ? { date, dateTime: null, timeZone: null }
                : { date: null, dateTime: new Date(value).toISOString(), timeZone });
            body.start = point(start, start);
            body.end = point(end, isAllDay(fields.when) ? addDays(end, 1) : null);
        }
        return body;
    }

    // --- 行程的狀態 ---
    // 取消、婉拒的行程，以及「工作地點」，都當作不存在
    const isGone = event => event.status === 'cancelled'
        || event.eventType === 'workingLocation'
        || Boolean(event.attendees?.some(person => person.self && person.responseStatus === 'declined'));

    // 別人主辦的會議、生日等特殊行程不能由這裡修改
    const canEdit = event => !event.locked
        && (!event.eventType || event.eventType === 'default')
        && (!event.organizer || Boolean(event.organizer.self) || Boolean(event.guestsCanModify));

    // --- 三方合併 ---
    // sent 是剛寫進 Google 的欄位：以送出的內容為準，不再把 Google 整理過的格式寫回來。
    // 回傳新的待辦；沒有任何改變時回傳原本的物件。
    function reconcile(todo, event, sent = {}) {
        const remote = eventWire(event);
        const mine = wire(todo);
        const changed = event.updated !== todo.gcalUpdated;
        const wasSent = Object.keys(sent).length > 0;
        // 舊版匯入的沒有 gcalBase：Google 沒改過就以 Google 為基準，改過就採用 Google 的
        const base = todo.gcalBase || (changed && !wasSent ? mine : remote);
        const readOnly = !canEdit(event);
        const newerHere = (todo.lastModified || '') > (event.updated || '');
        const nextBase = { ...base };
        let result = todo;
        FIELDS.forEach(field => {
            if (field in sent) { nextBase[field] = sent[field]; return; }
            const changedHere = mine[field] !== base[field];
            const changedThere = changed && remote[field] !== base[field];
            if (changed) nextBase[field] = remote[field];
            const takeRemote = readOnly ? changedHere || changedThere : changedThere && !(changedHere && newerHere);
            if (!takeRemote || remote[field] === mine[field]) return;
            result = { ...result, ...(field === 'when' ? applyWhen(todo, remote.when) : { [field]: remote[field] }) };
        });
        const contentChanged = result !== todo;
        if (!contentChanged && todo.gcalBase && !changed && !wasSent) return todo;
        return {
            ...result,
            gcalBase: nextBase,
            gcalUpdated: event.updated || null,
            lastModified: contentChanged ? event.updated : todo.lastModified,
        };
    }

    // 這裡改過、還沒寫進 Google 的欄位。標題清空時先不送，等使用者打完。
    function unsent(todo) {
        const mine = wire(todo);
        const base = todo.gcalBase || {};
        const fields = {};
        FIELDS.forEach(field => {
            if (mine[field] !== base[field] && !(field === 'summary' && !mine.summary)) fields[field] = mine[field];
        });
        return fields;
    }

    window.StarwishGcalMerge = {
        localDate, addDays, wire, whenOf, firstDay, lastDay, isAllDay,
        eventFields, eventBody, isGone, canEdit, reconcile, unsent,
    };
})();
