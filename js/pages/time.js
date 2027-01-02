// === 時間紀錄頁：計時、時間軸、明細、統計 ===
// 資料存在 users/{uid}/timeEntries（見 data.js），計時中的紀錄 end 為 null，所以在另一台裝置也能停止。
// 時長 = (end 或 暫停起點 或 現在) - start - pausedMs。
// 自訂或改過的類別存在 users/{uid}/timeCategories；內建類別不用寫進雲端。
(function () {
    const { el, button, toast, after, newId } = window.StarwishUi;
    const tx = window.I18N.scope('time'); // 這一頁自己的翻譯

    const MIN = 60000;
    const HOUR_PX = 48;
    const COLORS = ['#E8B07A', '#9DB8E8', '#C3A6F0', '#F08A7C', '#E58FB3', '#8E8BD9', '#6FD0C2', '#F2D58A', '#F4A261', '#A9B2C3', '#8FC9E8', '#9BD68F'];
    const ICONS = ['💼', '📚', '🎮', '🍽️', '🚌', '🌙', '🏃', '☕', '✅', '🚽', '🚶', '✨', '💻', '🎨', '🎵', '🛒', '🧹', '💖'];
    // [id, 名稱, 圖示, 顏色]；id 與 time_logger 相同，匯入舊紀錄時可以直接對應
    const DEFAULTS = [['work', '工作', 0, 0], ['study', '學習', 1, 1], ['fun', '娛樂', 2, 2], ['eat', '吃飯', 3, 3], ['commute', '通勤', 4, 4],
        ['sleep', '睡覺', 5, 5], ['sport', '運動', 6, 6], ['rest', '休息', 7, 7], ['task', '任務', 8, 8], ['toilet', '廁所', 9, 10], ['walk', '散步', 10, 11], ['other', '其他', 11, 9]];

    let entries = [];
    let customCats = [];
    let watching = [];
    let tab = 'timer';
    let day = startOfDay(Date.now());
    let range = 'week';
    let query = '';
    let editingCats = false;

    // --- 小工具 ---
    const pad = n => String(n).padStart(2, '0');
    function startOfDay(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
    function addDays(t, n) { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); }
    const clock = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
    const stopwatch = ms => { const s = Math.floor(ms / 1000); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
    function duration(ms) {
        const m = Math.round(ms / MIN);
        return m < 60 ? tx('{m} 分', { m }) : tx('{h} 小時 {m} 分', { h: Math.floor(m / 60), m: m % 60 });
    }
    const localInput = t => new Date(t - new Date(t).getTimezoneOffset() * MIN).toISOString().slice(0, 16);
    const iso = t => new Date(t).toISOString();
    const sound = name => { try { sfx[name](); } catch {} };

    // --- 資料 ---
    const startMs = e => Date.parse(e.start);
    const endMs = (e, now = Date.now()) => Date.parse(e.end || e.pausedAt || '') || now;
    const spent = (e, now = Date.now()) => Math.max(0, endMs(e, now) - startMs(e) - (e.pausedMs || 0));
    // 落在某段時間內的時長；暫停的時間平均分攤
    function spentWithin(e, from, to) {
        const s = startMs(e), f = endMs(e);
        const overlap = Math.min(f, to) - Math.max(s, from);
        return overlap > 0 ? spent(e) * overlap / Math.max(1, f - s) : 0;
    }
    const active = () => entries.filter(e => !e.end).sort((a, b) => startMs(b) - startMs(a))[0] || null;
    const inDay = (d = day) => entries.filter(e => endMs(e) > d && startMs(e) < addDays(d, 1)).sort((a, b) => startMs(a) - startMs(b));
    const todoOf = id => (id == null ? null : todos.find(item => String(item.id) === String(id)) || null);
    const todoTotal = id => entries.reduce((sum, e) => (String(e.todoId) === String(id) ? sum + spent(e) : sum), 0);

    function categories(includeHidden) {
        const all = new Map(DEFAULTS.map(([id, name, icon, color], order) =>
            [id, { id, name: tx(name), icon: ICONS[icon], color: COLORS[color], order, builtin: true }]));
        customCats.forEach(c => {
            const base = all.get(c.id);
            all.set(c.id, {
                id: c.id, name: c.name || base?.name || tx('其他'), icon: c.icon || base?.icon || '✨', color: c.color || base?.color || COLORS[9],
                order: c.order ?? base?.order ?? Date.parse(c.created), hidden: c.hidden, builtin: !!base,
            });
        });
        return [...all.values()].filter(c => includeHidden || !c.hidden).sort((a, b) => a.order - b.order);
    }
    const category = id => categories(true).find(c => c.id === id) || { id, name: tx('其他'), icon: '✨', color: COLORS[9] };

    // 不等伺服器回覆：離線時 Promise 要連上線才完成，畫面由 watch 更新
    function run(action) {
        try { action().catch(fail); } catch (error) { fail(error); }
    }
    function fail(error) { console.warn('[time]', error); toast(tx('儲存失敗，請稍後再試。')); }
    const save = entry => run(() => window.StarwishData.save('timeEntries', entry));
    const saveAll = list => run(() => window.StarwishData.saveAll('timeEntries', list));
    const remove = id => run(() => window.StarwishData.remove('timeEntries', id));

    // --- 計時 ---
    // 結束一筆計時中的紀錄；暫停中的就停在暫停的時間點
    const stopped = e => ({ id: e.id, end: e.pausedAt || iso(Date.now()), pausedAt: null });

    function start(categoryId, todoId = null) {
        const running = entries.filter(e => !e.end);
        const now = iso(Date.now());
        const entry = { id: newId(), created: now, todoId, category: categoryId, start: now, end: null, pausedAt: null, pausedMs: 0, note: '' };
        saveAll([...running.map(stopped), entry]);
        sound('timerStart');
    }

    function togglePause() {
        const e = active();
        if (!e) return;
        if (e.pausedAt) save({ id: e.id, pausedAt: null, pausedMs: e.pausedMs + Math.max(0, Date.now() - Date.parse(e.pausedAt)) });
        else save({ id: e.id, pausedAt: iso(Date.now()) });
        sound(e.pausedAt ? 'timerStart' : 'timerPause');
    }

    function stop() {
        const e = active();
        if (!e) return;
        saveAll(entries.filter(item => !item.end).map(stopped));
        sound('timerStop');
        const todo = todoOf(e.todoId);
        if (todo && !todo.completed) askCompleted(todo);
    }

    function askCompleted(todo) {
        const dialog = sheet(tx('這件事完成了嗎？'), el('p', { className: 'tt-sheet-todo' }, todo.summary),
            el('div', { className: 'dialog-actions' },
                button('secondary-button', tx('還沒'), () => dialog.close()),
                button('primary-button', tx('完成了'), () => {
                    dialog.close();
                    if (!todoOf(todo.id)?.completed) { sound('complete'); toggleTodo(todo.id); }
                })));
    }

    // --- 對話框 ---
    function sheet(title, ...content) {
        document.querySelectorAll('.tt-sheet').forEach(d => d.close());
        const dialog = el('dialog', { className: 'app-dialog tt-sheet' });
        dialog.append(el('div', { className: 'dialog-top' }, el('h2', {}, title),
            button('dialog-close', '×', () => dialog.close())), el('div', { className: 'tt-sheet-body' }, ...content));
        dialog.addEventListener('close', () => dialog.remove());
        document.body.append(dialog);
        dialog.showModal();
        return dialog;
    }
    const field = (label, control) => el('label', { className: 'tt-field' }, el('span', {}, label), control);

    function entrySheet(entry) {
        const isNew = !entry;
        let draft = entry;
        if (isNew) {
            const end = Math.min(Date.now(), addDays(day, 1) - MIN);
            const last = inDay().filter(e => e.end && endMs(e) <= end).pop();
            draft = { category: 'work', todoId: null, start: iso(last ? endMs(last) : end - 60 * MIN), end: iso(end), note: '', pausedMs: 0 };
        }
        const cats = categories();
        if (!cats.some(c => c.id === draft.category)) cats.push(category(draft.category));
        const catSelect = el('select', { className: 'tt-input' }, cats.map(c => el('option', { value: c.id }, `${c.icon} ${c.name}`)));
        catSelect.value = draft.category;
        const todoSelect = el('select', { className: 'tt-input' }, el('option', { value: '' }, tx('不綁定')),
            todos.filter(item => item.summary.trim() && (!item.completed || String(item.id) === String(draft.todoId)))
                .map(item => el('option', { value: String(item.id) }, item.summary)));
        todoSelect.value = todoOf(draft.todoId) ? String(draft.todoId) : '';
        const from = el('input', { type: 'datetime-local', className: 'tt-input', value: localInput(startMs(draft)) });
        const to = el('input', { type: 'datetime-local', className: 'tt-input', value: localInput(endMs(draft)) });
        const note = el('textarea', { className: 'tt-input', rows: 3, value: draft.note || '' });

        const submit = () => {
            // 沒改過時間就保留原本的秒數
            const read = (input, original) => (input.value === localInput(original) ? original : new Date(input.value).getTime());
            const s = read(from, startMs(draft)), f = read(to, endMs(draft));
            if (!(f > s)) { toast(tx('結束時間必須晚於開始時間')); return; }
            const running = active();
            if (running && f > startMs(running)) { toast(tx('和正在計時的紀錄重疊，請先停止計時。')); return; }
            const others = entries.filter(e => e.end && e.id !== draft.id && startMs(e) < f && endMs(e) > s);
            if (others.length && !window.confirm(tx('和其他紀錄重疊，要覆蓋重疊的部分嗎？'))) return;
            others.forEach(o => trim(o, s, f));
            save({
                id: draft.id || newId(), ...(isNew ? { created: iso(Date.now()) } : {}),
                category: catSelect.value, todoId: todoSelect.value || (todoOf(draft.todoId) ? null : draft.todoId),
                start: iso(s), end: iso(f), pausedAt: null, pausedMs: Math.min(draft.pausedMs || 0, f - s), note: note.value.trim(),
            });
            dialog.close();
        };
        const dialog = sheet(tx(isNew ? '補登時段' : '編輯紀錄'),
            field(tx('類別'), catSelect), field(tx('待辦（選填）'), todoSelect), field(tx('開始'), from), field(tx('結束'), to), field(tx('備註'), note),
            el('div', { className: 'dialog-actions' },
                !isNew && button('secondary-button tt-danger', tx('刪除'), () => {
                    if (!window.confirm(tx('確定刪除這筆紀錄？'))) return;
                    remove(draft.id);
                    dialog.close();
                }),
                button('primary-button', tx('儲存'), submit)));
    }

    // 把紀錄 o 和 [s, f] 重疊的部分挖掉
    function trim(o, s, f) {
        const os = startMs(o), of = endMs(o);
        const ratio = (o.pausedMs || 0) / Math.max(1, of - os); // 暫停時間按比例留下
        const piece = (id, a, b) => ({ id, start: iso(a), end: iso(b), pausedMs: Math.round((b - a) * ratio) });
        const keepHead = os < s, keepTail = of > f;
        if (!keepHead && !keepTail) { remove(o.id); return; }
        if (keepHead) save(piece(o.id, os, s));
        if (keepTail) {
            save(keepHead
                ? { ...o, ...piece(newId(), f, of), created: iso(Date.now()) }
                : piece(o.id, f, of));
        }
    }

    function categorySheet(cat) {
        const draft = cat ? { ...cat } : { id: `c${newId()}`, name: '', icon: '✨', color: COLORS[9] };
        const name = el('input', { className: 'tt-input', maxLength: 12, value: draft.name });
        const picker = (values, key, render) => {
            const box = el('div', { className: 'tt-picker' });
            values.forEach(value => {
                const item = render(value);
                item.classList.toggle('on', draft[key] === value);
                item.addEventListener('click', () => {
                    draft[key] = value;
                    [...box.children].forEach(child => child.classList.toggle('on', child === item));
                });
                box.append(item);
            });
            return box;
        };
        const store = patch => {
            const exists = customCats.some(c => c.id === draft.id);
            run(() => window.StarwishData.save('timeCategories', { id: draft.id, ...(exists ? {} : { created: iso(Date.now()) }), ...patch }));
            dialog.close();
        };
        const dialog = sheet(tx(cat ? '管理類別' : '新增類別'),
            field(tx('名稱'), name),
            el('p', { className: 'tt-label' }, tx('顏色')),
            picker(COLORS, 'color', value => button('tt-swatch', '', null, { style: `background:${value}`, 'aria-label': `${tx('顏色')} ${value}` })),
            el('p', { className: 'tt-label' }, tx('圖示')),
            picker(ICONS, 'icon', value => button('tt-icon', value, null)),
            el('div', { className: 'dialog-actions' },
                cat && button('secondary-button tt-danger', tx('刪除'), () => store({ hidden: true })),
                button('primary-button', tx('儲存'), () => {
                    const value = name.value.trim();
                    if (!value) { toast(tx('請輸入類別名稱')); return; }
                    // 內建類別名稱沒改就不存，切換語言時才會跟著翻譯
                    store({ name: cat?.builtin && value === cat.name ? '' : value, icon: draft.icon, color: draft.color, hidden: false });
                })));
    }

    // --- 匯入 time_logger 的舊紀錄（同一個網域的瀏覽器資料） ---
    function oldData() {
        try {
            const data = JSON.parse(localStorage.getItem('tl_v1'));
            return Array.isArray(data?.recs) && Array.isArray(data?.cats) ? data : null;
        } catch { return null; }
    }
    function importOld() {
        const data = oldData();
        // id 固定由舊紀錄產生，重複匯入不會多出一份
        const list = data.recs.filter(r => r.id && r.e > r.s).map(r => ({
            id: `tl_${r.id}`, created: iso(r.s), todoId: null, category: String(r.c || 'other'),
            start: iso(r.s), end: iso(r.e), pausedAt: null, pausedMs: 0, note: String(r.n || ''),
        }));
        if (!list.length) { toast(tx('沒有可匯入的紀錄。')); return; }
        if (!window.confirm(tx('要匯入 {n} 筆舊紀錄嗎？請注意裡面可能有 time_logger 的範例紀錄。', { n: list.length }))) return;
        const known = new Set(categories(true).map(c => c.id));
        const extra = data.cats.filter(c => c.id && !known.has(c.id)).map(c => ({ id: String(c.id), created: iso(Date.now()), name: String(c.n || ''), color: COLORS.includes(c.c) ? c.c : COLORS[9] }));
        if (extra.length) run(() => window.StarwishData.saveAll('timeCategories', extra));
        saveAll(list);
        toast(tx('已匯入 {n} 筆紀錄。', { n: list.length }));
    }

    // --- 畫面 ---
    const page = el('section', { className: 'tt-page', hidden: true });

    function dateBar(showTotal = true) {
        const total = inDay().reduce((sum, e) => sum + spentWithin(e, day, addDays(day, 1)), 0);
        const picker = el('input', {
            type: 'date', className: 'tt-date', value: localInput(day).slice(0, 10),
            onchange: event => {
                if (!event.target.value) return;
                const [y, m, d] = event.target.value.split('-').map(Number);
                day = new Date(y, m - 1, d).getTime();
                render();
            },
        });
        return el('div', { className: 'tt-datebar' },
            button('tt-arrow', '‹', () => { day = addDays(day, -1); render(); }),
            picker,
            el('span', { className: 'tt-muted' }, new Date(day).toLocaleDateString(getLang(), { weekday: 'short' })),
            button('tt-arrow', '›', () => { day = addDays(day, 1); render(); }),
            showTotal && el('span', { className: 'tt-total' }, duration(total)));
    }

    function timerView() {
        const e = active();
        const cat = e && category(e.category);
        const todo = e && todoOf(e.todoId);
        const hero = el('div', { className: `tt-hero${e && !e.pausedAt ? ' tt-running' : ''}`, style: `--c:${cat?.color || 'var(--border-color)'}` },
            el('div', { className: 'tt-hero-name' }, e ? `${cat.icon} ${cat.name}` : tx('目前沒有進行中的計時')),
            todo && el('div', { className: 'tt-hero-todo' }, todo.summary),
            el('div', { className: 'tt-orbit' }, el('span', { className: 'tt-big', 'data-tt-clock': '' }, stopwatch(e ? spent(e) : 0))),
            el('div', { className: 'tt-muted' }, e ? tx(e.pausedAt ? '已暫停' : '記錄中') : tx('點選類別開始計時')),
            e && el('input', {
                className: 'tt-input', id: 'tt-note', placeholder: tx('備註'), value: e.note,
                onchange: event => save({ id: e.id, note: event.target.value.trim() }),
            }),
            e && el('div', { className: 'tt-buttons' },
                button('secondary-button', tx(e.pausedAt ? '繼續' : '暫停'), togglePause),
                button('primary-button', tx('停止並儲存'), stop)));
        const tiles = categories().map(c => button(`tt-tile${e?.category === c.id ? ' on' : ''}`,
            [el('span', { className: 'tt-tile-icon' }, c.icon), el('span', {}, c.name)],
            () => {
                if (editingCats) categorySheet(c);
                else if (active()?.category !== c.id || active()?.todoId != null) start(c.id);
                else if (active().pausedAt) togglePause();
            }, { style: `--c:${c.color}` }));
        return [hero,
            el('div', { className: `tt-grid${editingCats ? ' tt-editing' : ''}` }, tiles,
                editingCats && button('tt-tile', [el('span', { className: 'tt-tile-icon' }, '＋'), el('span', {}, tx('新增類別'))], () => categorySheet(null))),
            el('div', { className: 'tt-links' },
                button('tt-link', tx(editingCats ? '完成編輯' : '管理類別'), () => { editingCats = !editingCats; render(); }),
                oldData() && button('tt-link', tx('匯入霧境時光紀錄'), importOld))];
    }

    const openEntry = e => (e.end ? entrySheet(e) : (tab = 'timer', render()));

    function timelineView() {
        const next = addDays(day, 1);
        const track = el('div', { className: 'tt-track', style: `height:calc(var(--h) * 24)` });
        for (let h = 0; h < 24; h++) track.append(el('div', { className: 'tt-hour', style: `top:calc(var(--h) * ${h})` }, `${pad(h)}:00`));
        inDay().forEach(e => {
            const cat = category(e.category);
            const s = Math.max(startMs(e), day), f = Math.min(endMs(e), next);
            const hours = (f - s) / MIN / 60;
            const height = Math.max(20, hours * HOUR_PX - 2); // 只用來決定放不放得下第二行
            const label = todoOf(e.todoId)?.summary || e.note;
            track.append(button('tt-block', [el('b', {}, `${cat.icon} ${cat.name}`), ` ${clock(startMs(e))}–${e.end ? clock(endMs(e)) : ''}`,
                height >= 36 && label && el('div', {}, label)], () => openEntry(e),
            { style: `--c:${cat.color};top:calc(var(--h) * ${(s - day) / MIN / 60});height:max(var(--block-min, 20px), calc(var(--h) * ${hours} - 2px))` }));
        });
        if (day === startOfDay(Date.now())) track.append(el('div', { className: 'tt-now', style: `top:calc(var(--h) * ${(Date.now() - day) / MIN / 60})` }));
        return [dateBar(), track];
    }

    function listView() {
        const rows = el('div', { className: 'tt-list' });
        const fill = () => {
            const k = query.trim().toLowerCase();
            const list = inDay().reverse().filter(e => !k
                || `${category(e.category).name} ${e.note} ${todoOf(e.todoId)?.summary || ''}`.toLowerCase().includes(k));
            rows.replaceChildren(...(list.length ? list.map(e => {
                const cat = category(e.category);
                const todo = todoOf(e.todoId);
                return button('tt-row', [el('span', { className: 'tt-row-icon' }, cat.icon),
                    el('span', { className: 'tt-row-main' }, el('b', {}, cat.name),
                        el('small', {}, `${clock(startMs(e))} – ${e.end ? clock(endMs(e)) : tx(e.pausedAt ? '已暫停' : '記錄中')}`),
                        todo && el('small', { className: 'tt-row-todo' }, todo.summary),
                        e.note && el('small', {}, e.note)),
                    el('span', { className: 'tt-row-time' }, duration(spent(e)))], () => openEntry(e), { style: `--c:${cat.color}` });
            }) : [el('p', { className: 'empty-state' }, tx('這天還沒有紀錄'))]));
        };
        fill();
        return [dateBar(), el('input', {
            type: 'search', className: 'tt-input', id: 'tt-search', placeholder: tx('搜尋類別、備註或待辦'), value: query,
            oninput: event => { query = event.target.value; fill(); },
        }), rows];
    }

    function statsView() {
        const count = range === 'day' ? 1 : range === 'week' ? 7 : 30;
        const from = addDays(day, -(count - 1)), to = addDays(day, 1);
        const totals = new Map();
        entries.forEach(e => {
            const ms = spentWithin(e, from, to);
            if (ms >= MIN / 2) totals.set(e.category, (totals.get(e.category) || 0) + ms);
        });
        const sorted = [...totals].sort((a, b) => b[1] - a[1]);
        const sum = sorted.reduce((total, [, ms]) => total + ms, 0);

        const segments = el('div', { className: 'tt-seg' }, [['day', '日'], ['week', '週'], ['month', '月']].map(([key, label]) =>
            button(range === key ? 'on' : '', tx(label), () => { range = key; render(); })));

        // 長條：一天看每小時，其他看每天
        const buckets = count === 1
            ? Array.from({ length: 24 }, (_, h) => [day + h * 60 * MIN, day + (h + 1) * 60 * MIN, h % 6 === 0 ? h : ''])
            : Array.from({ length: count }, (_, i) => [addDays(from, i), addDays(from, i + 1), count <= 7 || i % 5 === 0 ? new Date(addDays(from, i)).getDate() : '']);
        const stacks = buckets.map(([a, b, label]) => ({ label, parts: sorted.map(([id]) => [id, entries.reduce((t, e) => (e.category === id ? t + spentWithin(e, a, b) : t), 0)]).filter(([, ms]) => ms) }));
        const max = Math.max(1, ...stacks.map(s => s.parts.reduce((t, [, ms]) => t + ms, 0)));

        let angle = 0;
        const gradient = sorted.map(([id, ms]) => `${category(id).color} ${angle}% ${angle += ms / sum * 100}%`).join(',');
        const chart = sum ? [
            el('div', { className: 'tt-card tt-pie-card' },
                el('div', { className: 'tt-pie', style: `background:conic-gradient(${gradient})` }, el('span', {}, duration(sum))),
                el('div', { className: 'tt-legend' }, sorted.map(([id, ms]) => el('div', {},
                    el('i', { style: `background:${category(id).color}` }), el('span', {}, category(id).name),
                    el('span', { className: 'tt-muted' }, `${duration(ms)} · ${Math.round(ms / sum * 100)}%`))))),
            el('div', { className: 'tt-card tt-bars' }, stacks.map(s => el('div', { className: 'tt-col' },
                el('div', { className: 'tt-stack' }, s.parts.map(([id, ms]) => el('u', { title: category(id).name, style: `height:${ms / max * 100}%;background:${category(id).color}` }))),
                el('i', {}, String(s.label))))),
        ] : [el('p', { className: 'empty-state' }, tx('這段期間沒有紀錄'))];

        // 累計時間和預估分鐘數比較（不受日期範圍限制）
        const linked = todos.map(item => [item, todoTotal(item.id)]).filter(([, ms]) => ms).sort((a, b) => b[1] - a[1]);
        const perTodo = linked.length ? el('div', { className: 'tt-card' }, el('h3', {}, tx('各待辦累計時間')),
            linked.map(([item, ms]) => el('div', { className: `tt-todo-total${item.estimateMinutes && ms > item.estimateMinutes * MIN ? ' over' : ''}` },
                el('span', { className: 'tt-todo-name' }, item.summary),
                el('span', { className: 'tt-todo-time' }, duration(ms)),
                el('label', {}, el('span', {}, tx('預估（分）')), el('input', {
                    type: 'number', min: 0, className: 'tt-input', id: `tt-est-${item.id}`, value: item.estimateMinutes ?? '',
                    onchange: event => setEstimate(item.id, event.target.value),
                }))))) : null;
        return [dateBar(false), segments, ...chart, perTodo];
    }

    function setEstimate(id, value) {
        const minutes = Math.round(Number(value));
        recordUndo();
        todos = todos.map(item => (item.id === id
            ? { ...item, estimateMinutes: minutes > 0 ? minutes : null, lastModified: iso(Date.now()) } : item));
        persistTodos();
        renderList();
        render();
    }

    function render() {
        if (!nav.isOpen()) return;
        nav.place();
        // 雲端資料更新時不要打斷正在輸入的欄位
        const focused = page.contains(document.activeElement) && document.activeElement.id
            ? { id: document.activeElement.id, value: document.activeElement.value } : null;
        const scroll = page.scrollTop;
        const views = { timer: timerView, timeline: timelineView, list: listView, stats: statsView };
        page.replaceChildren(
            el('div', { className: 'tt-head' }, el('h2', {}, `◷ ${tx('時間')}`), button('secondary-button', `＋ ${tx('補登時段')}`, () => entrySheet(null))),
            el('div', { className: 'tt-tabs', role: 'tablist' }, [['timer', '計時'], ['timeline', '時間軸'], ['list', '明細'], ['stats', '統計']].map(([key, label]) =>
                button(tab === key ? 'on' : '', tx(label), () => {
                    tab = key;
                    render();
                    if (key === 'timeline' && window.matchMedia('(min-width: 1024px)').matches) page.querySelector(day === startOfDay(Date.now()) ? '.tt-now' : '.tt-hour:nth-child(8)')?.scrollIntoView({ block: 'center' });
                }))),
            el('div', { className: `fit-flow${tab === 'timeline' ? ' tt-fill' : ''}`, 'data-fit-key': `time-${tab}` }, ...views[tab]().flat().filter(Boolean)));
        page.scrollTop = scroll;
        if (focused) {
            const input = document.getElementById(focused.id);
            if (input) { input.value = focused.value; input.focus(); }
        }
    }

    // --- 待辦清單上的計時按鈕與累計時間（list.js 的 renderList 呼叫） ---
    function decorateRow(row, todo) {
        const e = active();
        const running = e && String(e.todoId) === String(todo.id);
        const total = todoTotal(todo.id);
        if (total || running) {
            const estimate = todo.estimateMinutes;
            row.querySelector('.item-text').after(el('span', {
                className: `tt-chip${running ? ' running' : ''}${estimate && total > estimate * MIN ? ' over' : ''}`,
                'data-tt-todo': String(todo.id),
            }, chipText(todo, total)));
        }
        if ((todo.completed && !running) || !window.StarwishFirebase?.getUid()) return;
        const label = tx(running ? '停止計時' : '開始計時');
        row.querySelector('.delete-action').before(button(`task-action tt-play${running ? ' running' : ''}`, running ? '■' : '▶', event => {
            event.stopPropagation();
            if (String(active()?.todoId) === String(todo.id)) stop();
            else start('task', String(todo.id));
        }, { 'aria-label': `${label}：${todo.summary}`, title: label }));
    }
    const chipText = (todo, total) => `⏱ ${duration(total)}${todo.estimateMinutes ? ` / ${duration(todo.estimateMinutes * MIN)}` : ''}`;

    function tick() {
        const e = active();
        if (!e || e.pausedAt) return;
        const big = page.querySelector('[data-tt-clock]');
        if (big) big.textContent = stopwatch(spent(e));
        const todo = todoOf(e.todoId);
        if (todo) document.querySelectorAll(`[data-tt-todo="${CSS.escape(String(todo.id))}"]`)
            .forEach(node => { node.textContent = chipText(todo, todoTotal(todo.id)); });
    }

    // --- 開關這一頁 ---
    const nav = window.StarwishPages.add({
        id: 'time', icon: '◷', label: () => tx('時間'), page,
        onOpen: render,
        onAdd: () => entrySheet(null), // 補登時段
    });

    // --- 登入狀態與資料監聽 ---
    function unwatch() {
        watching.forEach(stopWatching => stopWatching());
        watching = [];
        entries = [];
        customCats = [];
        document.querySelectorAll('.tt-sheet').forEach(d => d.close());
    }
    function refresh() {
        render();
        // 正在改待辦文字時不重畫清單
        if (!nav.isOpen() && !activeEditInput && !activeDrag) renderList();
    }
    function watch() {
        unwatch();
        watching = [
            window.StarwishData.watch('timeEntries', list => { entries = list.filter(e => Date.parse(e.start)); refresh(); }),
            window.StarwishData.watch('timeCategories', list => { customCats = list; refresh(); }),
        ];
    }
    after('onFirebaseSignedIn', watch);
    after('onFirebaseSignedOut', () => { unwatch(); nav.close(); });
    after('onLangChange', render);

    window.matchMedia('(min-width: 1024px)').addEventListener('change', render);
    setInterval(tick, 1000);
    window.StarwishTime = { decorateRow, categoryName: id => category(id).name };
})();
