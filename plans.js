// === 計畫頁：目標、計畫、階段 ===
// 待辦只有一份（app.js 的 todos）。這裡只用 planId / stageId 指回計畫，打勾、改名、改日期改的都是同一筆。
(function () {
    const VIEW = 'plans';

    let goals = [];
    let plans = [];
    let entries = [];               // 時間紀錄，用來算累計時間
    let loaded = { goals: false, plans: false };
    let unsubscribe = [];
    let failed = '';                // 讀不到雲端資料時的錯誤訊息（例如安全規則還沒更新）
    let openGoalId = null;          // null = 目標卡片；'none' = 沒有目標的計畫

    const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const data = () => window.StarwishData;

    // --- 畫面元件 ---
    function el(tag, props = {}, ...children) {
        const node = document.createElement(tag);
        Object.entries(props).forEach(([key, value]) => {
            if (value == null || value === false) return;
            if (key === 'onClick') node.addEventListener('click', value);
            else if (key === 'class') node.className = value;
            else if (key in node && typeof value !== 'string') node[key] = value;
            else node.setAttribute(key, value);
        });
        node.append(...children.filter(child => child != null && child !== false));
        return node;
    }
    const button = (className, text, onClick, label) =>
        el('button', { type: 'button', class: className, onClick, 'aria-label': label }, text);

    // --- 資料 ---
    function watch() {
        if (unsubscribe.length || !data() || !window.StarwishFirebase?.getUid()) return;
        const fail = error => { failed = error.message; refresh(); };
        unsubscribe = [
            data().watch('goals', items => {
                // 打開中的目標被刪掉（例如在另一台裝置）就回到清單；剛新增、還沒讀到的不算
                if (goals.some(goal => goal.id === openGoalId) && !items.some(goal => goal.id === openGoalId)) openGoalId = null;
                goals = items; loaded.goals = true; refresh();
            }, null, fail),
            data().watch('plans', items => { plans = items; loaded.plans = true; refresh(); }, null, fail),
            data().watch('timeEntries', items => { entries = items; refresh(); }),
        ];
    }

    function unwatch() {
        unsubscribe.forEach(stop => stop());
        unsubscribe = [];
        goals = []; plans = []; entries = [];
        loaded = { goals: false, plans: false };
        openGoalId = null;
        failed = '';
        document.querySelectorAll('.plan-dialog').forEach(dialog => dialog.close());
    }

    // 寫入會先進本機快取，watch 馬上就會更新畫面，所以不等伺服器回覆
    function persist(promise) {
        promise.catch(error => {
            console.warn('[plans]', error);
            showViewChangeToast(t('計畫沒有存到雲端：{msg}', { msg: error.message }));
        });
    }

    const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.created).localeCompare(String(b.created));
    const nextOrder = list => list.reduce((max, item) => Math.max(max, item.order ?? 0), 0) + 1;
    const plansOf = goalId => plans.filter(plan => (goalId === 'none'
        ? !goals.some(goal => goal.id === plan.goalId)
        : plan.goalId === goalId)).sort(byOrder);

    function todosOf(planList) {
        const ids = new Set(planList.map(plan => plan.id));
        return todos.filter(todo => todo.planId != null && ids.has(String(todo.planId)));
    }

    // 階段已被刪除的待辦歸到「未分階段」
    const stageTodos = (plan, stageId) => todosOf([plan]).filter(todo => (stageId
        ? todo.stageId === stageId
        : !plan.stages.some(stage => stage.id === todo.stageId)));

    function nextStep(planList) {
        for (const plan of planList) {
            for (const stageId of [...plan.stages.map(stage => stage.id), null]) {
                const open = stageTodos(plan, stageId).filter(todo => !todo.completed);
                // 有截止日的先做，越早越前面
                open.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
                if (open.length) return open[0];
            }
        }
        return null;
    }

    function spentMinutes(todoList) {
        const ids = new Set(todoList.map(todo => String(todo.id)));
        const ms = entries.reduce((sum, entry) => {
            if (!ids.has(entry.todoId) || !entry.start) return sum;
            const end = entry.end || entry.pausedAt || new Date().toISOString();
            return sum + Math.max(0, new Date(end) - new Date(entry.start) - entry.pausedMs);
        }, 0);
        return Math.round(ms / 60000);
    }

    function duration(minutes) {
        return minutes < 60 ? t('{n} 分鐘', { n: minutes })
            : t('{h} 小時 {m} 分', { h: Math.floor(minutes / 60), m: minutes % 60 });
    }

    function deadline(date) {
        if (!date) return t('沒有期限');
        const [y, m, d] = date.split('-').map(Number);
        const now = new Date();
        const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
        if (days === 0) return t('{date}（今天到期）', { date });
        return days > 0 ? t('{date}（剩 {n} 天）', { date, n: days }) : t('{date}（過期 {n} 天）', { date, n: -days });
    }

    function progressBar(todoList) {
        const done = todoList.filter(todo => todo.completed).length;
        const percent = todoList.length ? Math.round(done / todoList.length * 100) : 0;
        return el('div', { class: 'plan-progress' },
            el('div', { class: 'plan-bar', role: 'progressbar', 'aria-valuenow': String(percent), 'aria-valuemin': '0', 'aria-valuemax': '100' },
                el('span', { style: `width:${percent}%` })),
            el('span', { class: 'plan-count' }, `${done}/${todoList.length} · ${percent}%`));
    }

    // --- 對話框 ---
    function openDialog(title, body, actions) {
        const dialog = el('dialog', { class: 'app-dialog plan-dialog', 'data-no-i18n': '' });
        dialog.append(
            el('div', { class: 'dialog-top' }, el('h2', {}, title), button('dialog-close', '×', () => dialog.close(), t('關閉'))),
            el('div', { class: 'plan-dialog-body' }, ...body),
            el('div', { class: 'dialog-actions' }, ...actions(dialog)));
        dialog.addEventListener('close', () => dialog.remove());
        document.body.append(dialog);
        dialog.showModal();
        return dialog;
    }

    // fields = [{ key, label, type, value, required }]
    function openForm(title, fields, onSave) {
        const inputs = {};
        const body = fields.flatMap(field => {
            const id = `plan-field-${field.key}`;
            const input = field.type === 'textarea'
                ? el('textarea', { id, class: 'edit-field-textarea', rows: '2' })
                : el('input', { id, class: 'edit-field-input', type: field.type || 'text' });
            input.value = field.value || '';
            inputs[field.key] = input;
            return [el('label', { class: 'field-label', for: id }, field.label), input];
        });
        const submit = dialog => {
            const values = Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.value.trim()]));
            const missing = fields.find(field => field.required && !values[field.key]);
            if (missing) { inputs[missing.key].focus(); return; }
            dialog.close();
            onSave(values);
        };
        const dialog = openDialog(title, body, dialog => [
            button('secondary-button', t('取消'), () => dialog.close()),
            button('primary-button', t('儲存'), () => submit(dialog)),
        ]);
        dialog.addEventListener('keydown', event => {
            if (event.key === 'Enter' && !event.isComposing && event.target.tagName === 'INPUT') {
                event.preventDefault();
                submit(dialog);
            }
        });
    }

    // --- 待辦 ---
    function changeTodos(change) {
        recordUndo();
        const now = new Date().toISOString();
        todos = todos.map(todo => {
            const patch = change(todo);
            return patch ? { ...todo, ...patch, lastModified: now } : todo;
        });
        persistTodos();
        renderList();
    }

    function addTaskTo(plan, stageId, summary) {
        recordUndo();
        // 同一階段的待辦照輸入順序往下排（步驟有先後）；第一筆和清單其他地方一樣放最上面
        const last = todos.reduce((found, todo, i) => (todo.planId === plan.id && todo.stageId === stageId ? i : found), -1);
        todos.splice(last + 1, 0, { id: newId(), summary, ...newTodoBase(), planId: plan.id, stageId });
        sfx.add();
        persistTodos();
        renderList();
    }

    // 子項目跟著上層一起移入、移出
    function setLink(ids, planId, stageId) {
        const wanted = new Set(ids.map(String));
        changeTodos(todo => (wanted.has(String(todo.id)) || wanted.has(String(todo.parentId))
            ? { planId, stageId } : null));
    }

    function pickExisting(plan, stageId) {
        const known = new Set(plans.map(item => item.id));
        const free = todos.filter(todo => !todo.completed && todo.summary.trim()
            && (todo.planId == null || !known.has(String(todo.planId))));
        const boxes = free.map(todo => {
            const box = el('input', { type: 'checkbox', value: String(todo.id) });
            return el('label', { class: `plan-pick${todo.parentId !== null ? ' child' : ''}` }, box, el('span', {}, todo.summary));
        });
        openDialog(t('加入現有待辦'),
            boxes.length ? boxes : [el('p', { class: 'dialog-hint' }, t('沒有可以加入的待辦。'))],
            dialog => [
                button('secondary-button', t('取消'), () => dialog.close()),
                button('primary-button', t('加入'), () => {
                    const ids = [...dialog.querySelectorAll('input:checked')].map(box => box.value);
                    dialog.close();
                    if (ids.length) setLink(ids, plan.id, stageId);
                }),
            ]);
    }

    // --- 目標、計畫、階段 ---
    const goalFields = goal => [
        { key: 'title', label: t('目標名稱'), value: goal?.title, required: true },
        { key: 'reason', label: t('為什麼想達成'), value: goal?.reason, type: 'textarea' },
        { key: 'dueDate', label: t('期限'), value: goal?.dueDate, type: 'date' },
        { key: 'doneWhen', label: t('怎樣算完成'), value: goal?.doneWhen, type: 'textarea' },
    ];

    const newStage = title => ({ id: newId(), title, startDate: null, endDate: null });

    function createPlan(goalId, title) {
        const now = new Date().toISOString();
        persist(data().save('plans', {
            id: newId(), created: now, goalId, title, description: '',
            stages: [newStage(t('第 {n} 階段', { n: 1 }))], status: 'active', order: nextOrder(plans),
        }));
    }

    // 教練確認後的計畫一次存進來。goalId 是現有的目標；沒有就用 goal 新增一個
    // stages = [{ title, startDate, endDate, tasks: [{ title, due, minutes }] }]
    function importPlan({ goalId, goal, title, description, stages }) {
        const created = new Date().toISOString();
        const id = goalId || newId();
        if (!goalId) persist(data().save('goals', { id, created, ...goal, status: 'active', completedAt: null, order: nextOrder(goals) }));
        const plan = {
            id: newId(), created, goalId: id, title, description, status: 'active', order: nextOrder(plans),
            stages: stages.map(stage => ({ ...newStage(stage.title), startDate: stage.startDate, endDate: stage.endDate })),
        };
        persist(data().save('plans', plan));
        recordUndo();
        todos.unshift(...stages.flatMap((stage, i) => stage.tasks.map(task => ({
            id: newId(), summary: task.title, ...newTodoBase(), timeBucket: 'inbox', categories: [],
            due: task.due, estimateMinutes: task.minutes, planId: plan.id, stageId: plan.stages[i].id,
        }))));
        persistTodos();
        renderList();
        return id;
    }

    function addGoal() {
        openForm(t('新增目標'), goalFields(), values => {
            const id = newId();
            persist(data().save('goals', {
                id, created: new Date().toISOString(), ...values, status: 'active', completedAt: null, order: nextOrder(goals),
            }));
            createPlan(id, values.title);
            openGoalId = id;
            sfx.save();
            refresh();
        });
    }

    function editGoal(goal) {
        openForm(t('編輯目標'), goalFields(goal), values => persist(data().save('goals', { id: goal.id, ...values })));
    }

    function toggleGoal(goal) {
        const done = goal.status !== 'done';
        if (!done) sfx.uncheck();
        persist(data().save('goals', { id: goal.id, status: done ? 'done' : 'active', completedAt: done ? new Date().toISOString() : null }));
        if (done) window.StarwishGame.goalDone(goal, todosOf(plansOf(goal.id)));
    }

    // 刪除前詢問底下的待辦要保留還是一起刪
    function confirmDelete(title, planList, remove) {
        const linked = todosOf(planList);
        const run = (dialog, keep) => {
            dialog.close();
            const ids = new Set(linked.map(todo => String(todo.id)));
            if (keep && linked.length) {
                changeTodos(todo => (ids.has(String(todo.id)) ? { planId: null, stageId: null } : null));
            } else if (linked.length) {
                recordUndo();
                todos = StarwishSchema.fixHierarchy(todos.filter(todo => !ids.has(String(todo.id))));
                persistTodos();
            }
            sfx.delete();
            remove();
            renderList();
        };
        openDialog(t('刪除「{s}」', { s: title }),
            [el('p', { class: 'dialog-description' }, linked.length
                ? t('底下有 {n} 個待辦，要保留還是一起刪除？', { n: linked.length })
                : t('刪除後無法復原。'))],
            dialog => [
                button('secondary-button', t('取消'), () => dialog.close()),
                linked.length ? button('secondary-button plan-danger', t('待辦一起刪'), () => run(dialog, false)) : null,
                button('primary-button', linked.length ? t('保留待辦') : t('刪除'), () => run(dialog, true)),
            ].filter(Boolean));
    }

    function deleteGoal(goal) {
        const own = plansOf(goal.id);
        confirmDelete(goal.title, own, () => {
            own.forEach(plan => persist(data().remove('plans', plan.id)));
            persist(data().remove('goals', goal.id));
            openGoalId = null;
        });
    }

    function editPlan(plan) {
        openForm(t('編輯計畫'), [
            { key: 'title', label: t('計畫名稱'), value: plan.title, required: true },
            { key: 'description', label: t('說明'), value: plan.description, type: 'textarea' },
        ], values => persist(data().save('plans', { id: plan.id, ...values })));
    }

    const saveStages = (plan, stages) => persist(data().save('plans', { id: plan.id, stages }));

    function editStage(plan, stage) {
        openForm(stage ? t('編輯階段') : t('新增階段'), [
            { key: 'title', label: t('階段名稱'), value: stage ? stage.title : t('第 {n} 階段', { n: plan.stages.length + 1 }), required: true },
            { key: 'startDate', label: t('開始日'), value: stage?.startDate, type: 'date' },
            { key: 'endDate', label: t('結束日'), value: stage?.endDate, type: 'date' },
        ], values => saveStages(plan, stage
            ? plan.stages.map(item => (item.id === stage.id ? { ...item, ...values } : item))
            : [...plan.stages, { ...newStage(values.title), ...values }]));
    }

    function deleteStage(plan, stage) {
        if (!window.confirm(t('刪除階段「{s}」？裡面的待辦會留在計畫裡。', { s: stage.title }))) return;
        saveStages(plan, plan.stages.filter(item => item.id !== stage.id));
    }

    // --- 畫面 ---
    function goalCard(goal) {
        const id = goal ? goal.id : 'none';
        const own = plansOf(id);
        const linked = todosOf(own);
        const next = nextStep(own);
        const minutes = spentMinutes(linked);
        return el('button', {
            type: 'button', class: `plan-card${goal?.status === 'done' ? ' done' : ''}`,
            onClick: () => { sfx.nav(); openGoalId = id; refresh(); },
        },
            el('strong', {}, goal ? goal.title : t('沒有目標的計畫')),
            progressBar(linked),
            goal && el('span', { class: 'plan-meta' }, goal.status === 'done' ? t('已達成') : deadline(goal.dueDate)),
            minutes > 0 && el('span', { class: 'plan-meta' }, t('累計時間：{t}', { t: duration(minutes) })),
            el('span', { class: 'plan-next' }, next ? t('下一步：{s}', { s: next.summary }) : t('沒有未完成的待辦')));
    }

    function taskRow(todo) {
        const check = button('check-box', '', () => {
            todo.completed ? sfx.uncheck() : sfx.complete();
            toggleTodo(todo.id);
        }, todo.completed ? t('標記「{s}」為未完成', { s: todo.summary }) : t('完成「{s}」', { s: todo.summary }));
        check.setAttribute('aria-pressed', String(todo.completed));
        const spent = spentMinutes([todo]);
        const meta = [
            todo.due,
            spent > 0 && duration(spent),
            todo.estimateMinutes && t('預估 {t}', { t: duration(todo.estimateMinutes) }),
        ].filter(Boolean).join(' · ');
        return el('div', { class: `todo-item plan-task${todo.completed ? ' completed' : ''}${todo.parentId !== null ? ' child-item' : ''}` },
            check,
            el('button', { type: 'button', class: 'item-text plan-task-text', onClick: () => openEditModal(todo.id) },
                todo.summary, meta && el('small', {}, meta)),
            button('task-action', '−', () => setLink([todo.id], null, null), t('把「{s}」移出計畫', { s: todo.summary })));
    }

    function stageSection(plan, stage) {
        const list = stageTodos(plan, stage?.id ?? null);
        if (!stage && !list.length) return null;
        const input = el('input', { type: 'text', class: 'label-add-input', placeholder: t('新增一個任務...'), 'aria-label': t('新增任務'), 'data-plan-input': `${plan.id}/${stage?.id ?? ''}` });
        const form = el('form', { class: 'label-add-row' }, input, el('button', { type: 'submit', class: 'secondary-button' }, t('新增')));
        form.addEventListener('submit', event => {
            event.preventDefault();
            const text = input.value.trim();
            if (!text) return;
            input.value = '';
            addTaskTo(plan, stage?.id ?? null, text);
        });
        const range = stage && (stage.startDate || stage.endDate) ? `${stage.startDate || ''} ~ ${stage.endDate || ''}` : '';
        return el('section', { class: 'plan-stage' },
            el('div', { class: 'plan-row' },
                el('h4', {}, stage ? stage.title : t('未分階段')),
                range && el('span', { class: 'plan-meta' }, range),
                el('span', { class: 'plan-spacer' }),
                stage && button('task-action', '✎', () => editStage(plan, stage), t('編輯階段')),
                stage && button('task-action delete-plan', '×', () => deleteStage(plan, stage), t('刪除「{s}」', { s: stage.title }))),
            progressBar(list),
            el('div', { class: 'todo-list' }, ...getOrderedTodos().filter(todo => list.some(item => item.id === todo.id)).map(taskRow)),
            form,
            button('full-edit-trigger', t('＋ 加入現有待辦'), () => pickExisting(plan, stage?.id ?? null)));
    }

    function planSection(plan) {
        return el('section', { class: 'plan-block' },
            el('div', { class: 'plan-row' },
                el('h3', {}, plan.title),
                el('span', { class: 'plan-spacer' }),
                button('task-action', '✎', () => editPlan(plan), t('編輯計畫')),
                button('task-action delete-plan', '×', () => confirmDelete(plan.title, [plan],
                    () => persist(data().remove('plans', plan.id))), t('刪除「{s}」', { s: plan.title }))),
            plan.description && el('p', { class: 'dialog-description' }, plan.description),
            ...plan.stages.map(stage => stageSection(plan, stage)),
            stageSection(plan, null),
            button('secondary-button', t('＋ 新增階段'), () => editStage(plan)));
    }

    function goalDetail(goal) {
        const own = plansOf(goal ? goal.id : 'none');
        const linked = todosOf(own);
        const minutes = spentMinutes(linked);
        return [
            button('full-edit-trigger', t('← 回到所有目標'), () => { sfx.nav(); openGoalId = null; refresh(); }),
            el('div', { class: 'plan-summary' },
                el('h2', {}, goal ? goal.title : t('沒有目標的計畫')),
                goal && el('p', { class: 'plan-meta' }, deadline(goal.dueDate)),
                goal?.reason && el('p', { class: 'dialog-description' }, t('為什麼：{s}', { s: goal.reason })),
                goal?.doneWhen && el('p', { class: 'dialog-description' }, t('完成條件：{s}', { s: goal.doneWhen })),
                minutes > 0 && el('p', { class: 'plan-meta' }, t('累計時間：{t}', { t: duration(minutes) })),
                progressBar(linked),
                goal && el('div', { class: 'backup-actions' },
                    button('primary-button', goal.status === 'done' ? t('改回進行中') : t('標記為已達成'), () => toggleGoal(goal)),
                    button('secondary-button', t('編輯目標'), () => editGoal(goal)),
                    goal.status !== 'done' && button('secondary-button', t('請教練拆解'), () => window.StarwishCoach.start({ goal })),
                    button('secondary-button plan-danger', t('刪除目標'), () => deleteGoal(goal)))),
            ...own.map(planSection),
            goal && button('secondary-button', t('＋ 新增計畫'), () =>
                openForm(t('新增計畫'), [{ key: 'title', label: t('計畫名稱'), required: true }],
                    values => createPlan(goal.id, values.title))),
        ];
    }

    function goalList() {
        const sorted = [...goals].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || byOrder(a, b));
        const orphans = plansOf('none');
        return [
            button('primary-button', t('＋ 新增目標'), addGoal),
            !sorted.length && !orphans.length && el('p', { class: 'empty-state' }, t('還沒有目標。先寫下一個想達成的事。')),
            el('div', { class: 'plan-grid' }, ...sorted.map(goalCard), orphans.length ? goalCard(null) : null),
        ];
    }

    function visibleContainer() {
        const root = window.matchMedia('(min-width: 1024px)').matches ? '#desktop-ui .task-main' : '#mobile-ui .mobile-main';
        return document.querySelector(root);
    }

    function render() {
        const active = currentView === VIEW;
        document.body.classList.toggle('view-plans', active);
        // 重畫時保留正在打的字和游標
        const focused = document.activeElement?.dataset?.planInput;
        const drafts = new Map([...document.querySelectorAll('[data-plan-input]')]
            .filter(input => input.value).map(input => [input.dataset.planInput, input.value]));
        document.querySelectorAll('.plans-page').forEach(page => page.remove());
        if (!active) return;
        watch();

        const goal = goals.find(item => item.id === openGoalId);
        const content = failed
            ? [el('p', { class: 'empty-state' }, t('讀不到目標和計畫：{msg}', { msg: failed }))]
            : !loaded.goals || !loaded.plans
            ? [el('p', { class: 'empty-state' }, t('讀取中…'))]
            : goal ? goalDetail(goal) : openGoalId === 'none' ? goalDetail(null) : goalList();

        const page = el('div', { class: 'plans-page fit-flow', 'data-fit-key': `plans-${openGoalId || 'list'}`, 'data-no-i18n': '' }, ...content);
        visibleContainer().append(page);
        page.querySelectorAll('[data-plan-input]').forEach(input => {
            input.value = drafts.get(input.dataset.planInput) || '';
            if (input.dataset.planInput === focused) input.focus();
        });
    }

    const refresh = () => { if (currentView === VIEW) render(); };

    // --- 選單 ---
    const navText = el('span', { class: 'pc-nav-text' });
    const navButton = el('button', { type: 'button', class: 'pc-nav-item pc-nav-view', 'data-view': VIEW, 'data-no-i18n': '' },
        el('span', { class: 'nav-symbol', 'aria-hidden': 'true' }, '✦'), navText);
    const popupButton = el('button', { type: 'button', class: 'view-popup-item', 'data-view': VIEW, 'data-no-i18n': '' });
    function label() {
        navText.textContent = t('計畫');
        popupButton.textContent = `✦ ${t('計畫')}`;
    }
    document.querySelector('.pc-nav-menu .pc-nav-divider').before(navButton);
    document.querySelector('[data-view-popup]').append(popupButton); // 點擊由 app.js 的彈窗處理
    navButton.addEventListener('click', () => {
        // 讀取失敗過的話，重新點進來再試一次
        if (failed) unwatch();
        sfx.nav();
        switchView(VIEW);
    });
    label();

    // app.js 每次重畫清單、換帳號、換語言時，這一頁跟著更新
    const wrap = (name, after) => {
        const original = window[name];
        window[name] = (...args) => { original?.(...args); after(); };
    };
    wrap('renderList', render);
    wrap('onFirebaseSignedIn', () => { unwatch(); refresh(); });
    wrap('onFirebaseSignedOut', () => { unwatch(); refresh(); });
    wrap('onFirebaseInitialSync', refresh);
    wrap('onLangChange', () => { label(); refresh(); });

    window.StarwishPlans = {
        importPlan,
        // 走選單按鈕，其他開著的頁面才會一起關掉
        open(goalId) { navButton.click(); openGoalId = goalId || null; refresh(); },
    };
})();
