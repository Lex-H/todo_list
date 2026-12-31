// === 日曆頁，以及依日期自動歸類「今天／本周／本月」 ===
// 日曆不另外存資料：顯示與修改的都是 app.js 裡同一份待辦。
// Google 行程由 gcal.js 讀取，沒有匯入成待辦的行程只顯示、不儲存。
// 這個檔案要排在 app.js 前面（app.js 一開始畫清單就會用到歸類），畫面部分等 DOMContentLoaded 才啟動。
(function () {
    // --- 日期（一律用裝置當地的 'YYYY-MM-DD'） ---
    const pad = n => String(n).padStart(2, '0');
    const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
    const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return key(d); };
    const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
    const todayKey = () => key(new Date());
    const weekStart = s => addDays(s, -((parse(s).getDay() + 6) % 7)); // 週一開始
    const isUtc = value => /(Z|[+-]\d\d:?\d\d)$/.test(value);
    // 匯入的資料可能帶時區，換成當地日期；其他直接取前 10 碼
    const dateOf = value => {
        if (!value) return null;
        return value.length > 10 && isUtc(value) ? key(new Date(value)) : value.slice(0, 10);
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
            // 過期的 Google 行程和已完成的待辦收到「其他」；今天才勾掉的先留著
            if (todo.completed) return todo.completedAt && key(new Date(todo.completedAt)) === today ? 'today' : 'other';
            return todo.gcalEventId ? 'other' : 'today';
        }
        const first = [start, due].filter(Boolean).sort()[0];
        if (first <= today) return 'today';
        if (first <= addDays(weekStart(today), 6)) return 'week';
        return first.slice(0, 7) === today.slice(0, 7) ? 'month' : 'other';
    }

    const hasDate = todo => Boolean(todo.due || todo.dtstart || todo.dtend);

    // 本機時間的 YYYY-MM-DDTHH:mm
    const localDateTime = date => `${key(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

    // 有指定幾點幾分（不是整天）
    const isTimed = todo => (todo.dtstart || '').length > 10 && !todo.allDay;

    window.StarwishDates = { bucketOf, hasDate, localDateTime, isTimed };

    // --- 翻譯（欄位順序同 i18n.js：en, ja, zh-CN, de, fr, es, ko, pt, ru, id, vi, it） ---
    window.I18N.extend({
        '日曆': ['Calendar', 'カレンダー', '日历', 'Kalender', 'Calendrier', 'Calendario', '캘린더', 'Calendário', 'Календарь', 'Kalender', 'Lịch', 'Calendario'],
        '月': ['Month', '月', '月', 'Monat', 'Mois', 'Mes', '월', 'Mês', 'Месяц', 'Bulan', 'Tháng', 'Mese'],
        '週': ['Week', '週', '周', 'Woche', 'Semaine', 'Semana', '주', 'Semana', 'Неделя', 'Minggu', 'Tuần', 'Settimana'],
        '日': ['Day', '日', '日', 'Tag', 'Jour', 'Día', '일', 'Dia', 'День', 'Hari', 'Ngày', 'Giorno'],
        '上一頁': ['Previous', '前へ', '上一页', 'Zurück', 'Précédent', 'Anterior', '이전', 'Anterior', 'Назад', 'Sebelumnya', 'Trước', 'Precedente'],
        '下一頁': ['Next', '次へ', '下一页', 'Weiter', 'Suivant', 'Siguiente', '다음', 'Próximo', 'Вперёд', 'Berikutnya', 'Sau', 'Successivo'],
        '回到今天': ['Today', '今日へ', '回到今天', 'Heute', 'Aujourd\'hui', 'Hoy', '오늘로', 'Hoje', 'Сегодня', 'Hari ini', 'Hôm nay', 'Oggi'],
        '在這天新增任務...': ['Add a task on this day...', 'この日にタスクを追加...', '在这天新增任务...', 'Aufgabe an diesem Tag hinzufügen...', 'Ajouter une tâche ce jour...', 'Añadir una tarea este día...', '이 날에 할 일 추가...', 'Adicionar tarefa neste dia...', 'Добавить задачу на этот день...', 'Tambah tugas di hari ini...', 'Thêm nhiệm vụ vào ngày này...', 'Aggiungi un\'attività in questo giorno...'],
        '這天沒有安排。': ['Nothing planned for this day.', 'この日の予定はありません。', '这天没有安排。', 'Nichts für diesen Tag geplant.', 'Rien de prévu ce jour.', 'Nada previsto para este día.', '이 날은 일정이 없습니다.', 'Nada planejado para este dia.', 'На этот день ничего нет.', 'Tidak ada rencana hari ini.', 'Không có kế hoạch cho ngày này.', 'Niente in programma per questo giorno.'],
        '截止': ['Due', '期限', '截止', 'Fällig', 'Échéance', 'Vence', '마감', 'Prazo', 'Срок', 'Tenggat', 'Hạn', 'Scadenza'],
        '全天': ['All day', '終日', '全天', 'Ganztägig', 'Journée', 'Todo el día', '종일', 'Dia todo', 'Весь день', 'Sehari penuh', 'Cả ngày', 'Tutto il giorno'],
        '實際紀錄': ['Tracked time', '実績', '实际记录', 'Erfasste Zeit', 'Temps suivi', 'Tiempo registrado', '실제 기록', 'Tempo registrado', 'Учтённое время', 'Waktu tercatat', 'Thời gian đã ghi', 'Tempo registrato'],
        '進行中': ['Running', '進行中', '进行中', 'Läuft', 'En cours', 'En curso', '진행 중', 'Em andamento', 'Идёт', 'Berjalan', 'Đang chạy', 'In corso'],
        '顯示 Google 行程': ['Show Google events', 'Google の予定を表示', '显示 Google 行程', 'Google-Termine anzeigen', 'Afficher les événements Google', 'Mostrar eventos de Google', 'Google 일정 표시', 'Mostrar eventos do Google', 'Показать события Google', 'Tampilkan acara Google', 'Hiện sự kiện Google', 'Mostra eventi Google'],
        'Google 行程讀取失敗：{msg}': ['Could not load Google events: {msg}', 'Google の予定を読み込めません：{msg}', 'Google 行程读取失败：{msg}', 'Google-Termine konnten nicht geladen werden: {msg}', 'Impossible de charger les événements Google : {msg}', 'No se pudieron cargar los eventos de Google: {msg}', 'Google 일정을 불러오지 못했습니다: {msg}', 'Falha ao carregar eventos do Google: {msg}', 'Не удалось загрузить события Google: {msg}', 'Gagal memuat acara Google: {msg}', 'Không tải được sự kiện Google: {msg}', 'Impossibile caricare gli eventi Google: {msg}'],
        '有日期的任務會依日期自動歸類。': ['Dated tasks are grouped automatically by date.', '日付のあるタスクは日付で自動的に分類されます。', '有日期的任务会按日期自动归类。', 'Aufgaben mit Datum werden automatisch eingeordnet.', 'Les tâches datées sont classées automatiquement.', 'Las tareas con fecha se agrupan automáticamente.', '날짜가 있는 할 일은 날짜에 따라 자동 분류됩니다.', 'Tarefas com data são agrupadas automaticamente.', 'Задачи с датой распределяются автоматически.', 'Tugas bertanggal dikelompokkan otomatis.', 'Nhiệm vụ có ngày được tự động phân loại.', 'Le attività con data sono raggruppate automaticamente.'],
    });

    document.addEventListener('DOMContentLoaded', () => {
        const state = {
            mode: 'month',
            selected: todayKey(),
            draft: '',
            events: [],        // 目前範圍的 Google 行程
            eventsRange: '',   // events 對應的範圍
            eventsError: '',
            entries: [],       // 選取那天的時間紀錄
            entriesKey: '',
            stopEntries: null,
        };
        const roots = new Map(); // 清單容器 → 日曆容器
        let root = null;

        function el(tag, className, text) {
            const node = document.createElement(tag);
            if (className) node.className = className;
            if (text !== undefined) node.textContent = text;
            return node;
        }
        function button(className, text, onClick, label) {
            const node = el('button', className, text);
            node.type = 'button';
            if (label) node.setAttribute('aria-label', label);
            node.addEventListener('click', onClick);
            return node;
        }
        const format = (s, options) => new Intl.DateTimeFormat(getLang(), options).format(parse(s));

        function visibleRange() {
            if (state.mode === 'day') return [state.selected, state.selected];
            if (state.mode === 'week') {
                const from = weekStart(state.selected);
                return [from, addDays(from, 6)];
            }
            const month = state.selected.slice(0, 7);
            const from = weekStart(`${month}-01`);
            const [y, m] = month.split('-').map(Number);
            const lastDay = key(new Date(y, m, 0));
            return [from, addDays(weekStart(lastDay), 6)];
        }

        // --- 整理每天要顯示的項目 ---
        function itemsByDay(from, to) {
            const days = new Map();
            const put = (date, item) => {
                if (date < from || date > to) return;
                if (!days.has(date)) days.set(date, []);
                days.get(date).push(item);
            };
            const spread = (start, end, item) => {
                for (let d = start < from ? from : start; d <= end && d <= to; d = addDays(d, 1)) {
                    put(d, { ...item, date: d, time: d === start ? item.time : '' });
                }
            };
            const imported = new Set();
            todos.forEach(todo => {
                if (todo.gcalEventId) imported.add(todo.gcalEventId);
                if (!todo.summary.trim()) return;
                const start = dateOf(todo.dtstart) || dateOf(todo.dtend);
                const end = dateOf(todo.dtend) || start;
                const due = dateOf(todo.due);
                const base = { todo, title: todo.summary, done: todo.completed };
                if (start) spread(start, end < start ? start : end, { ...base, kind: 'time', time: todo.allDay ? '' : timeOf(todo.dtstart) });
                if (due && !(start && due >= start && due <= end)) put(due, { ...base, kind: 'due', date: due, time: '' });
            });
            state.events.forEach(event => {
                if (imported.has(event.id)) return;
                const start = dateOf(event.dtstart);
                spread(start, dateOf(event.dtend) || start, {
                    kind: 'google', title: event.summary, time: event.allDay ? '' : timeOf(event.dtstart),
                });
            });
            days.forEach(list => list.sort((a, b) =>
                Number(Boolean(a.done)) - Number(Boolean(b.done)) || (a.time || '99').localeCompare(b.time || '99')));
            return days;
        }

        // --- Google 行程與時間紀錄 ---
        function loadEvents(from, to) {
            const gcal = window.StarwishGcal;
            const range = `${from}_${to}`;
            if (!gcal?.hasToken() || state.eventsRange === range) return;
            state.eventsRange = range;
            gcal.listRange(parse(from), parse(addDays(to, 1))).then(events => {
                if (state.eventsRange !== range) return;
                state.events = events;
                state.eventsError = '';
                redraw();
            }).catch(error => {
                console.warn('[calendar]', error);
                if (state.eventsRange !== range) return;
                state.events = [];
                state.eventsError = error.message;
                redraw();
            });
        }

        function stopEntries() {
            state.stopEntries?.();
            state.stopEntries = null;
            state.entries = [];
            state.entriesKey = '';
        }

        function loadEntries() {
            const uid = window.StarwishFirebase?.getUid?.();
            const wanted = state.mode === 'day' && uid ? `${uid}_${state.selected}` : '';
            if (state.entriesKey === wanted) return;
            stopEntries();
            if (!wanted) return;
            state.entriesKey = wanted;
            const from = parse(state.selected);
            const to = parse(addDays(state.selected, 1));
            state.stopEntries = window.StarwishData.watch('timeEntries', entries => {
                state.entries = entries.filter(e => e.start && new Date(e.start) < to)
                    .sort((a, b) => a.start.localeCompare(b.start));
                redraw();
            }, { from: from.toISOString(), to: new Date(to - 1).toISOString() });
        }

        // --- 修改待辦 ---
        function addOn(date, text) {
            const { cleanText, finalCategories, unknownTags } = applyHashTagsSync(text, []);
            const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const base = newTodoBase();
            recordUndo();
            const valarm = window.StarwishReminders?.defaultAlarms({ due: date }) || [];
            todos.unshift({ id, summary: cleanText, ...base, due: date, valarm, categories: [...new Set([...base.categories, ...finalCategories])] });
            persistTodos();
            sfx.add();
            renderList();
            unknownTags.forEach(tag => queueTagToast(id, tag));
        }

        function shift(value, days) {
            if (!value) return value;
            if (value.length > 10 && isUtc(value)) {
                const d = new Date(value);
                d.setDate(d.getDate() + days);
                return d.toISOString();
            }
            return addDays(value.slice(0, 10), days) + value.slice(10);
        }

        // 拖曳改日期：改的是原本那筆待辦。item.kind 為 'due' 時只改截止日。
        function moveItem(item, toDate) {
            const days = daysBetween(item.date, toDate);
            const todo = todos.find(t => String(t.id) === String(item.todo.id));
            if (!days || !todo) return;
            const patch = {};
            if (item.kind === 'due') patch.due = toDate;
            else {
                const start = dateOf(todo.dtstart) || dateOf(todo.dtend);
                patch.dtstart = shift(todo.dtstart, days);
                patch.dtend = shift(todo.dtend, days);
                if (todo.due && dateOf(todo.due) === start) patch.due = shift(todo.due, days);
            }
            recordUndo();
            todos = todos.map(t => (t === todo ? { ...t, ...patch, lastModified: new Date().toISOString() } : t));
            persistTodos();
            sfx.save();
            state.selected = toDate;
            renderList();
        }

        // --- 拖曳 ---
        // 滑鼠移動超過幾像素就開始；觸控要長按，避免和捲動打架。
        let drag = null;

        function draggable(node, item) {
            if (!item.todo) return;
            node.classList.add('cal-draggable');
            node.addEventListener('pointerdown', event => {
                if (event.button !== 0 || event.target.closest('.check-box') || drag) return;
                drag = { item, node, id: event.pointerId, x: event.clientX, y: event.clientY, active: false, over: null };
                if (event.pointerType !== 'mouse') drag.timer = setTimeout(() => liftDrag(drag?.x, drag?.y), 350);
                drag.mouse = event.pointerType === 'mouse';
            });
        }

        function liftDrag(x, y) {
            if (!drag || drag.active) return;
            drag.active = true;
            drag.ghost = el('div', 'cal-ghost', drag.item.title);
            document.body.append(drag.ghost);
            drag.node.classList.add('cal-dragging');
            placeGhost(x, y);
        }

        function placeGhost(x, y) {
            drag.ghost.style.left = `${x}px`;
            drag.ghost.style.top = `${y}px`;
            const over = document.elementFromPoint(x, y)?.closest('.calendar-view [data-cal-date]') || null;
            if (over === drag.over) return;
            drag.over?.classList.remove('cal-drop');
            over?.classList.add('cal-drop');
            drag.over = over;
        }

        function endDrag() {
            if (!drag) return;
            clearTimeout(drag.timer);
            drag.ghost?.remove();
            drag.over?.classList.remove('cal-drop');
            drag.node.classList.remove('cal-dragging');
            drag = null;
        }

        document.addEventListener('pointermove', event => {
            if (!drag || event.pointerId !== drag.id) return;
            const moved = Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 6;
            if (!drag.active) {
                if (!moved) return;
                if (!drag.mouse) { endDrag(); return; } // 觸控在長按前移動 = 捲動
                liftDrag(event.clientX, event.clientY);
            }
            placeGhost(event.clientX, event.clientY);
        });
        document.addEventListener('pointerup', event => {
            if (!drag || event.pointerId !== drag.id) return;
            const { active, over, item } = drag;
            endDrag();
            if (!active) return;
            // 放開後瀏覽器還會送出 click，擋掉才不會順便打開詳情
            const swallow = e => { e.stopPropagation(); e.preventDefault(); };
            document.addEventListener('click', swallow, { capture: true, once: true });
            setTimeout(() => document.removeEventListener('click', swallow, true), 0);
            if (over) moveItem(item, over.dataset.calDate);
        });
        document.addEventListener('pointercancel', endDrag);
        document.addEventListener('touchmove', event => { if (drag?.active) event.preventDefault(); }, { passive: false });
        document.addEventListener('contextmenu', event => { if (drag) event.preventDefault(); });

        // --- 畫面 ---
        function select(date, focusInput) {
            state.selected = date;
            redraw();
            if (focusInput && window.matchMedia('(min-width: 1024px)').matches) root.querySelector('.cal-add input')?.focus(); // 會順便捲到看得見
        }

        function step(direction) {
            if (state.mode === 'day') state.selected = addDays(state.selected, direction);
            else if (state.mode === 'week') state.selected = addDays(state.selected, 7 * direction);
            else {
                const [y, m] = state.selected.split('-').map(Number);
                state.selected = key(new Date(y, m - 1 + direction, 1));
            }
            sfx.nav();
            redraw();
        }

        function toolbar(from, to) {
            const bar = el('div', 'cal-toolbar');
            const title = state.mode === 'month' ? format(state.selected, { year: 'numeric', month: 'long' })
                : state.mode === 'day' ? format(state.selected, { month: 'long', day: 'numeric', weekday: 'short' })
                    : `${format(from, { month: 'short', day: 'numeric' })} – ${format(to, { month: 'short', day: 'numeric' })}`;
            const nav = el('div', 'cal-nav');
            nav.append(
                button('cal-btn', '‹', () => step(-1), t('上一頁')),
                el('h2', 'cal-title', title),
                button('cal-btn', '›', () => step(1), t('下一頁')),
                button('cal-btn cal-today-btn', t('回到今天'), () => { sfx.nav(); select(todayKey()); }));
            const modes = el('div', 'cal-modes');
            [['month', '月'], ['week', '週'], ['day', '日']].forEach(([mode, label]) => {
                const b = button(`cal-btn${state.mode === mode ? ' active' : ''}`, t(label), () => { state.mode = mode; sfx.nav(); redraw(); });
                b.setAttribute('aria-pressed', String(state.mode === mode));
                modes.append(b);
            });
            bar.append(nav, modes);
            return bar;
        }

        function chip(item) {
            const node = el('div', `cal-chip cal-${item.kind}${item.done ? ' done' : ''}`);
            if (item.time) node.append(el('span', 'cal-chip-time', item.time));
            node.append(el('span', 'cal-chip-title', item.title));
            if (item.todo) node.addEventListener('click', event => { event.stopPropagation(); openViewModal(item.todo.id); });
            draggable(node, item);
            return node;
        }

        function monthGrid(from, to, days) {
            const grid = el('div', 'cal-month');
            for (let i = 0; i < 7; i++) grid.append(el('div', 'cal-weekday', format(addDays(from, i), { weekday: 'narrow' })));
            const month = state.selected.slice(0, 7);
            for (let d = from; d <= to; d = addDays(d, 1)) {
                const list = days.get(d) || [];
                const cell = el('div', 'cal-cell');
                cell.dataset.calDate = d;
                cell.classList.toggle('outside', d.slice(0, 7) !== month);
                cell.classList.toggle('today', d === todayKey());
                cell.classList.toggle('selected', d === state.selected);
                const number = button('cal-date', String(parse(d).getDate()), () => {}, format(d, { month: 'long', day: 'numeric' }));
                cell.append(number);
                list.slice(0, 3).forEach(item => cell.append(chip(item)));
                if (list.length > 3) cell.append(el('span', 'cal-more', `+${list.length - 3}`));
                const date = d;
                cell.addEventListener('click', () => select(date, true));
                grid.append(cell);
            }
            return grid;
        }

        function weekList(from, days) {
            const week = el('div', 'cal-week');
            for (let i = 0; i < 7; i++) {
                const d = addDays(from, i);
                const column = el('div', 'cal-column');
                column.dataset.calDate = d;
                column.classList.toggle('today', d === todayKey());
                column.classList.toggle('selected', d === state.selected);
                column.append(button('cal-date', format(d, { weekday: 'short', day: 'numeric' }), () => {}));
                (days.get(d) || []).forEach(item => column.append(chip(item)));
                column.addEventListener('click', () => select(d, true));
                week.append(column);
            }
            return week;
        }

        function row(item) {
            const node = el('article', `todo-item cal-row cal-${item.kind}${item.done ? ' completed' : ''}`);
            if (item.todo) {
                const check = button('check-box', '', () => {
                    item.done ? sfx.uncheck() : sfx.complete();
                    toggleTodo(item.todo.id);
                }, item.done ? t('標記「{s}」為未完成', { s: item.title }) : t('完成「{s}」', { s: item.title }));
                check.setAttribute('aria-pressed', String(item.done));
                node.append(check);
            } else {
                node.append(el('span', 'cal-source', 'Google'));
            }
            const time = item.kind === 'due' ? t('截止') : item.time;
            if (time) node.append(el('span', 'item-time', time));
            if (item.todo) {
                node.append(button('item-text cal-open', item.title, () => openViewModal(item.todo.id)));
                draggable(node, item);
            } else {
                node.append(el('span', 'item-text', item.title));
            }
            return node;
        }

        function dayPanel(days) {
            const panel = el('section', 'cal-day');
            panel.dataset.calDate = state.selected;
            if (state.mode !== 'day') panel.append(el('h3', 'cal-day-title', format(state.selected, { month: 'long', day: 'numeric', weekday: 'long' })));
            const form = el('form', 'add-form cal-add');
            const input = el('input');
            input.type = 'text';
            input.autocomplete = 'off';
            input.placeholder = t('在這天新增任務...');
            input.setAttribute('aria-label', t('在這天新增任務...'));
            input.value = state.draft;
            input.addEventListener('input', () => { state.draft = input.value; });
            const submit = el('button', 'add-button', t('新增'));
            submit.type = 'submit';
            form.append(input, submit);
            form.addEventListener('submit', event => {
                event.preventDefault();
                const text = input.value.trim();
                if (!text) return;
                state.draft = '';
                addOn(state.selected, text);
                root.querySelector('.cal-add input')?.focus({ preventScroll: true });
            });
            panel.append(form);
            const list = days.get(state.selected) || [];
            if (!list.length) panel.append(el('p', 'empty-state', t('這天沒有安排。')));
            list.forEach(item => panel.append(row(item)));
            if (state.mode === 'day' && state.entries.length) {
                panel.append(el('h3', 'cal-day-title', t('實際紀錄')));
                state.entries.forEach(entry => {
                    const todo = todos.find(item => String(item.id) === entry.todoId);
                    const line = el('div', 'cal-entry');
                    line.append(
                        el('span', 'item-time', `${timeOf(entry.start)}–${entry.end ? timeOf(entry.end) : t('進行中')}`),
                        el('span', 'item-text', todo?.summary || entry.note || ''));
                    panel.append(line);
                });
            }
            return panel;
        }

        function redraw() {
            if (!root) return;
            endDrag();
            const focused = root.querySelector('.cal-add input');
            const caret = focused && document.activeElement === focused ? focused.selectionStart : null;
            const [from, to] = visibleRange();
            loadEvents(from, to);
            loadEntries();
            const days = itemsByDay(from, to);
            const parts = [toolbar(from, to)];
            const gcal = window.StarwishGcal;
            if (gcal && !gcal.hasToken()) {
                parts.push(button('secondary-button cal-connect', t('顯示 Google 行程'), async () => {
                    await gcal.connect();
                    state.eventsRange = '';
                    redraw();
                }));
            }
            if (state.eventsError) parts.push(el('p', 'cal-error', t('Google 行程讀取失敗：{msg}', { msg: state.eventsError })));
            if (state.mode === 'month') parts.push(monthGrid(from, to, days));
            if (state.mode === 'week') parts.push(weekList(from, days));
            parts.push(dayPanel(days));
            const flow = el('div', 'fit-flow');
            flow.dataset.fitKey = `cal-${state.mode}`;
            flow.append(...parts.slice(1));
            root.replaceChildren(parts[0], flow);
            if (caret !== null) {
                const input = root.querySelector('.cal-add input');
                input.focus({ preventScroll: true });
                input.setSelectionRange(caret, caret);
            }
        }

        window.StarwishCalendar = {
            // app.js 的 renderList() 會呼叫。回傳 true 代表目前顯示日曆，不用畫清單。
            render(list, view) {
                const active = view === 'calendar';
                document.body.classList.toggle('calendar-open', active);
                if (!active) {
                    stopEntries();
                    state.eventsRange = ''; // 下次打開時重新向 Google 讀取
                    roots.forEach(node => node.replaceChildren());
                    root = null;
                    return false;
                }
                root = roots.get(list);
                if (!root) {
                    root = el('div', 'calendar-view');
                    list.after(root);
                    roots.set(list, root);
                }
                roots.forEach(node => { if (node !== root) node.replaceChildren(); });
                redraw();
                return true;
            },
            // 手機版的「＋」按鈕：在日曆頁改成在選取的日期新增
            focusAdd() {
                const input = root?.querySelector('.cal-add input');
                input?.scrollIntoView({ block: 'center' });
                input?.focus({ preventScroll: true });
            },
            // 換帳號時清掉上一個帳號的行程
            reset() {
                state.events = [];
                state.eventsRange = '';
                state.eventsError = '';
                stopEntries();
            },
        };

        // 跨過午夜時重新歸類
        let shownDay = todayKey();
        const checkDay = () => {
            if (todayKey() === shownDay || activeEditInput || activeDrag || drag) return;
            if (state.selected === shownDay) state.selected = todayKey();
            shownDay = todayKey();
            updateDateText();
            renderList();
        };
        setInterval(checkDay, 60 * 1000);
        document.addEventListener('visibilitychange', checkDay);
    });
})();
