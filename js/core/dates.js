// === 日期工具，以及依日期自動歸類「今天／本周／本月」 ===
(function (root) {
    // --- 日期（一律用裝置當地的 'YYYY-MM-DD'） ---
    const pad = n => String(n).padStart(2, '0');
    const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
    const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return dateKey(d); };
    const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 86400000);
    const todayKey = () => dateKey(new Date());
    const weekStart = s => addDays(s, -((parseDay(s).getDay() + 6) % 7)); // 週一開始
    const isUtc = value => /(Z|[+-]\d\d:?\d\d)$/.test(value);
    // 匯入的資料可能帶時區，換成當地日期；其他直接取前 10 碼
    const dateOf = value => {
        if (!value) return null;
        return value.length > 10 && isUtc(value) ? dateKey(new Date(value)) : value.slice(0, 10);
    };
    const timeOf = value => {
        if (!value || value.length <= 10) return '';
        if (!isUtc(value)) return value.slice(11, 16);
        const d = new Date(value);
        return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    // --- 自動歸類 ---
    // 有日期的待辦依日期決定；沒有日期的沿用手動選的分類。只在顯示時計算，不改存檔內容。
    function bucketOf(todo, today = todayKey()) {
        const start = dateOf(todo.dtstart) || dateOf(todo.dtend);
        const end = dateOf(todo.dtend) || start;
        const due = dateOf(todo.due);
        if (!start && !due) return todo.timeBucket || 'inbox';
        const last = [end, due].filter(Boolean).sort().pop();
        if (last < today) {
            // 過期的 Google 行程（不含由待辦寫過去的）和已完成的待辦收到「其他」；今天才勾掉的先留著
            if (todo.completed) return todo.completedAt && dateKey(new Date(todo.completedAt)) === today ? 'today' : 'other';
            return String(todo.id).startsWith('gcal_') ? 'other' : 'today';
        }
        const first = [start, due].filter(Boolean).sort()[0];
        if (first <= today) return 'today';
        if (first <= addDays(weekStart(today), 6)) return 'week';
        return first.slice(0, 7) === today.slice(0, 7) ? 'month' : 'other';
    }

    const hasDate = todo => Boolean(todo.due || todo.dtstart || todo.dtend);

    // 本機時間的 YYYY-MM-DDTHH:mm
    const localDateTime = date => `${dateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

    // 有指定幾點幾分（不是整天）
    const isTimed = todo => (todo.dtstart || '').length > 10 && !todo.allDay;

    root.StarwishDates = {
        dateKey, parseDay, addDays, daysBetween, todayKey, weekStart, dateOf, timeOf,
        bucketOf, hasDate, localDateTime, isTimed,
    };
})(typeof window === 'undefined' ? module.exports : window);
