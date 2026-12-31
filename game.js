// === 星星、等級、連續天數 ===
// 星星由固定規則決定，不由 AI 決定：清單裡每一筆已完成的待辦有一顆星，取消完成就收回。
// 星星存在 users/{uid}/stars/{待辦id}，文件 id 就是待辦 id，所以同一筆反覆打勾、或在兩台裝置上打勾，都只有一顆。
// 刪除待辦不會收回星星。等級、連續天數、星座都從現有資料算出來，不另外存。
(function () {
    const Fx = window.StarwishFx;
    const LINES = {
        girl: { today: '今天的事都做完了，你好棒！', stage: '一顆顆星星連起來了，好漂亮！', level: '升級了！我就知道你可以！', goal: '你真的做到了！我好替你開心！', idle: '今天也一起慢慢來吧。', going: '今天已經有進展了，繼續加油！' },
        boy: { today: '今天的事都處理完了。去休息。', stage: '這個階段，做得漂亮。', level: '升級了。我沒看錯人。', goal: '說到做到。我以你為榮。', idle: '先挑一件開始，其他的之後再說。', going: '進度不錯，保持下去。' },
        cat: { today: '今天的全部抓到了喵！', stage: '星座亮晶晶的，好想撲上去喵！', level: '升級了喵！要摸摸頭慶祝！', goal: '大目標到手了喵！今晚加罐罐！', idle: '伸個懶腰，挑一件來玩喵。', going: '又抓到星星了，再來再來喵！' },
    };
    const TODAY_MIN = 3;            // 今天至少完成幾件，全部做完時才放流星雨
    const SETTLE = 3000;            // 別台裝置的待辦和星星會先後到達，等都到了再核對

    let stars = new Map();          // 待辦 id → 星星
    let goals = [];
    let plans = [];
    let loaded = false;             // 已經讀到雲端的星星
    let failed = false;             // 讀不到雲端的星星（例如安全規則還沒更新）：改用待辦計算，不寫入
    let unsubscribe = [];
    let settleTimer = null;
    let current = null;             // 目前的統計；還沒讀到資料時是 null
    let wasDone = new Map();        // 上次存檔時每筆待辦有沒有完成，用來找出剛完成的
    let pointer = null;             // 最近一次按下的位置，星星從這裡飛出來
    const litStages = new Set();    // 已經慶祝過的「階段:待辦數」

    // --- 小工具 ---
    function el(tag, props, ...children) {
        const node = document.createElement(tag);
        Object.entries(props || {}).forEach(([key, value]) => {
            if (value == null) return;
            if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
            else if (key in node) node[key] = value;
            else node.setAttribute(key, value);
        });
        node.append(...children.flat().filter(child => child != null && child !== false));
        return node;
    }
    const uid = () => window.StarwishFirebase?.getUid() || null;
    const pad = n => String(n).padStart(2, '0');
    const dateKey = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const character = () => { const { id, avatar } = getCharacter(); return { avatar: `assets/${avatar}`, lines: LINES[id] }; };
    const doneAt = todo => todo.completedAt || todo.lastModified;

    // --- 規則 ---
    // 等級 n 需要的總星數：0, 5, 15, 30, 50, 75…（每升一級多要 5 顆）
    const starsFor = level => 2.5 * level * (level - 1);
    const levelOf = total => Math.floor((1 + Math.sqrt(1 + 1.6 * total)) / 2 + 1e-9);

    // 從今天往回數。每週（週一開始）可以有一天沒完成任何事，那天不計入天數、也不中斷；
    // 今天還沒完成不算中斷，因為今天還沒過完。
    function countStreak(days, now = new Date()) {
        const day = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
        const back = () => day.setDate(day.getDate() - 1);
        const rested = new Set();
        const rests = [];           // 確定夾在連續紀錄中間的休息日
        let waiting = [];
        let count = 0;
        if (!days.has(dateKey(day))) back();
        for (;;) {
            const key = dateKey(day);
            if (days.has(key)) { count++; rests.push(...waiting); waiting = []; }
            else {
                const monday = new Date(day);
                monday.setDate(day.getDate() - (day.getDay() + 6) % 7);
                const week = dateKey(monday);
                if (rested.has(week)) break;
                rested.add(week);
                waiting.push(key);
            }
            back();
        }
        return { count, rests: new Set(rests) };
    }

    // 新帳號附的範例（id 2）一開始就是打勾的，沒有完成時間，不算
    const earned = todo => todo.completed && todo.summary.trim() && !(String(todo.id) === '2' && !todo.completedAt);
    const starList = () => (failed
        ? todos.filter(earned).map(todo => ({ count: 1, earnedAt: doneAt(todo) }))
        : [...stars.values()]);

    function measure() {
        if (!uid() || !(loaded || failed)) return null;
        const list = starList();
        const total = list.reduce((sum, item) => sum + item.count, 0);
        const days = new Set(list.filter(item => item.earnedAt).map(item => dateKey(new Date(item.earnedAt))));
        return { total, level: levelOf(total), days, streak: countStreak(days) };
    }

    // --- 對齊星星和待辦 ---
    // 完成了卻沒有星星就補上，沒完成卻有星星就收回。結果只看目前狀態，重複執行也一樣。
    function reconcile() {
        if (!loaded || !uid() || !window.StarwishFirebase.isSynced()) return;
        const add = [];
        const remove = [];
        todos.forEach(todo => {
            const id = String(todo.id);
            if (earned(todo) && !stars.has(id)) {
                const at = doneAt(todo);
                add.push({ id, todoId: id, count: 1, earnedAt: at, created: at });
            } else if (!todo.completed && stars.has(id)) remove.push(id);
        });
        // 先改畫面用的資料；寫入失敗時 watch 會把它改回來
        add.forEach(item => stars.set(item.id, item));
        remove.forEach(id => stars.delete(id));
        const warn = error => console.warn('[game]', error);
        if (add.length) window.StarwishData.saveAll('stars', add).catch(warn);
        remove.forEach(id => window.StarwishData.remove('stars', id).catch(warn));
    }
    function settle() {
        clearTimeout(settleTimer);
        settleTimer = setTimeout(() => { reconcile(); update(); }, SETTLE);
    }

    // --- 慶祝 ---
    // 記住這個帳號到過的最高等級、今天放過哪些特效，重新打勾時不重播
    const store = (name, fallback) => { try { return JSON.parse(localStorage.getItem(`_sw_${name}_${uid()}`)) ?? fallback; } catch { return fallback; } };
    const keep = (name, value) => { try { localStorage.setItem(`_sw_${name}_${uid()}`, JSON.stringify(value)); } catch {} };
    function firstToday(what) {
        const today = dateKey(new Date());
        const seen = store('fx_day', {});
        const list = seen.date === today ? seen.list : [];
        if (list.includes(what)) return false;
        keep('fx_day', { date: today, list: [...list, what] });
        return true;
    }

    function celebrate(kind, title, extra, done) {
        const { avatar, lines } = character();
        Fx.celebrate(kind, { avatar, title, line: t(lines[kind]), ...extra }, done);
    }

    const stageTodos = (plan, stage) => todos.filter(todo => String(todo.planId) === plan.id && todo.stageId === stage.id);

    // 有計畫時看教練挑的三件事；沒有的話，看清單裡今天的待辦是不是全部做完
    function allDoneToday() {
        const picks = window.StarwishCoach?.picksFor() || [];
        if (picks.length === 3 && picks.every(todo => todo.completed)) return true;
        const today = dateKey(new Date());
        const list = todos.filter(todo => todo.parentId === null && todo.summary.trim() && StarwishDates.bucketOf(todo) === 'today');
        return list.every(todo => todo.completed)
            && list.filter(todo => dateKey(new Date(doneAt(todo))) === today).length >= TODAY_MIN;
    }

    function onCompleted(list, gained) {
        const from = origin(list[0]);
        const chip = chips.find(item => item.getClientRects().length);
        const box = chip?.getBoundingClientRect();
        const to = box && box.bottom > 0 ? { x: box.left + 18, y: box.top + box.height / 2 } : null;
        list.slice(0, 6).forEach((todo, i) => Fx.fly(from, to, i, () => bump(chip)));

        const finished = new Map();
        list.forEach(todo => {
            const plan = plans.find(item => item.id === String(todo.planId));
            const stage = plan?.stages.find(item => item.id === todo.stageId);
            if (stage) finished.set(stage.id, { plan, stage });
        });
        finished.forEach(({ plan, stage }) => {
            const all = stageTodos(plan, stage);
            const key = `${stage.id}:${all.length}`;
            if (!all.every(todo => todo.completed) || litStages.has(key)) return;
            litStages.add(key);
            celebrate('stage', t('星座點亮：{s}', { s: stage.title }), { count: all.length, seed: stage.id });
        });
        const picked = new Set((window.StarwishCoach?.picksFor() || []).map(todo => todo.id));
        if (list.some(todo => picked.has(todo.id) || StarwishDates.bucketOf(todo) === 'today') && allDoneToday() && firstToday('today')) {
            celebrate('today', t('今天的事全部完成！'));
        }
        if (gained.level) celebrate('level', t('升到等級 {n}！', { n: gained.level }));
        if (gained.streak && firstToday('streak')) ignite(chip);
    }

    // 滑鼠或手指剛按下的位置；用鍵盤時改用那一列的打勾框
    function origin(todo) {
        if (pointer && Date.now() - pointer.at < 1000) return pointer;
        const box = [...document.querySelectorAll(`.todo-item[data-id="${CSS.escape(String(todo.id))}"] .check-box`)]
            .find(node => node.getClientRects().length)?.getBoundingClientRect();
        return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
    }
    document.addEventListener('pointerdown', event => { pointer = { x: event.clientX, y: event.clientY, at: Date.now() }; }, true);

    function replay(node, name) {
        if (!node || Fx.mode() !== 'full') return;
        node.classList.remove(name);
        void node.offsetWidth;
        node.classList.add(name);
        node.addEventListener('animationend', () => node.classList.remove(name), { once: true });
    }
    const bump = chip => replay(chip, 'gm-bump');
    function ignite(chip) {
        sfx.ignite();
        replay(chip?.querySelector('.gm-flame'), 'gm-ignite');
    }

    function goalDone(goal, linked) {
        const done = { ...goal, completedAt: new Date().toISOString() };
        celebrate('goal', t('目標達成！'), {}, () => { if (Fx.mode() !== 'off') openCard(done, linked); });
    }

    // --- 畫面：標題列的星星計數器 ---
    const flameLevel = days => (days >= 30 ? 4 : days >= 14 ? 3 : days >= 7 ? 2 : days >= 3 ? 1 : 0);
    const flame = days => el('span', { className: `gm-flame gm-flame-${flameLevel(days)}`, 'aria-hidden': 'true' }, '🔥');
    const chips = [];
    function addChip(place) {
        const chip = el('button', { type: 'button', className: 'gm-chip', hidden: true, 'data-no-i18n': '', onclick: openPanel });
        place.append(chip);
        chips.push(chip);
    }
    document.querySelectorAll('.pc-header, .mobile-header').forEach(addChip);

    function update() {
        current = measure();
        if (current) keep('level', Math.max(store('level', 1), current.level));
        chips.forEach(chip => {
            chip.hidden = !current;
            if (!current) return;
            const { total, level, streak } = current;
            const text = `${total}/${level}/${streak.count}/${getLang()}`;
            if (chip.dataset.shown === text) return; // 沒變就不重畫，動畫才不會中斷
            chip.dataset.shown = text;
            chip.setAttribute('aria-label', [t('星星與等級'), t('共 {n} 顆星', { n: total }), t('等級 {n}', { n: level }), t('連續 {n} 天', { n: streak.count })].join(' · '));
            chip.replaceChildren(el('span', { className: 'gm-star', 'aria-hidden': 'true' }, '★'), el('span', {}, String(total)),
                el('span', { className: 'gm-level' }, `Lv.${level}`),
                ...(streak.count ? [flame(streak.count), el('span', {}, String(streak.count))] : []));
        });
        if (panel.open) renderPanel();
    }

    // --- 畫面：星星與等級視窗 ---
    function makeDialog(className) {
        const dialog = el('dialog', { className: `app-dialog ${className}`, 'data-no-i18n': '' });
        dialog.addEventListener('close', () => sfx.close());
        document.body.append(dialog);
        return dialog;
    }
    const panel = makeDialog('gm-dialog');
    const cardDialog = makeDialog('gm-dialog gm-card-dialog');
    const top = (dialog, title) => el('div', { className: 'dialog-top' }, el('h2', {}, title),
        el('button', { type: 'button', className: 'dialog-close', 'aria-label': t('關閉'), onclick: () => dialog.close() }, '×'));

    function openPanel() {
        if (!current) return;
        renderPanel();
        sfx.open();
        panel.showModal();
    }

    const SVG = 'http://www.w3.org/2000/svg';
    function svg(tag, attrs) {
        const node = document.createElementNS(SVG, tag);
        Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
        return node;
    }
    function constellation(plan, stage) {
        const list = stageTodos(plan, stage);
        if (!list.length) return null;
        const done = list.filter(todo => todo.completed).length;
        const n = Math.max(3, Math.min(9, list.length));
        const lit = done === list.length ? n : Math.min(n - 1, Math.floor(done / list.length * n));
        const points = Fx.constellation(n, stage.id).map(([x, y]) => [x * 120, y * 64]);
        const picture = svg('svg', { viewBox: '0 0 120 64', 'aria-hidden': 'true' });
        if (lit > 1) picture.append(svg('polyline', { points: points.slice(0, lit).map(p => p.join()).join(' ') }));
        points.forEach(([cx, cy], i) => picture.append(svg('circle', { cx, cy, r: i < lit ? 3.4 : 2, class: i < lit ? 'lit' : '' })));
        return el('div', { className: `gm-sky${lit === n ? ' complete' : ''}` }, picture, el('strong', {}, stage.title), el('small', {}, `${done}/${list.length}`));
    }

    function renderPanel() {
        const { total, level, days, streak } = current;
        const { avatar, lines } = character();
        const today = new Date();
        const base = starsFor(level), next = starsFor(level + 1);
        const week = Array.from({ length: 7 }, (_, i) => {
            const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i, 12);
            const key = dateKey(date);
            const state = days.has(key) ? 'on' : streak.rests.has(key) ? 'rest' : '';
            return el('div', { className: `gm-day ${state}`, title: state === 'rest' ? t('休息日') : null },
                el('span', {}, state === 'on' ? '★' : state === 'rest' ? '☾' : '·'),
                el('small', {}, date.toLocaleDateString(getLang(), { weekday: 'narrow' })));
        });
        const skies = plans.flatMap(plan => plan.stages.map(stage => constellation(plan, stage))).filter(Boolean);
        const achieved = goals.filter(goal => goal.status === 'done').sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
        const scroll = panel.querySelector('.settings-scroll')?.scrollTop || 0;
        panel.replaceChildren(top(panel, t('星星與等級')), el('div', { className: 'settings-scroll gm-body fit-flow', 'data-fit-key': 'stars' },
            el('div', { className: 'gm-hero' },
                el('img', { src: avatar, alt: '' }),
                el('div', {}, el('strong', {}, t('等級 {n}', { n: level })), el('p', {}, t(lines[days.has(dateKey(today)) ? 'going' : 'idle'])))),
            el('div', { className: 'gm-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(next - base), 'aria-valuenow': String(total - base) },
                el('span', { style: `width:${(total - base) / (next - base) * 100}%` })),
            el('div', { className: 'gm-row' }, el('span', {}, `★ ${t('共 {n} 顆星', { n: total })}`), el('span', {}, t('再 {n} 顆星升級', { n: next - total }))),
            el('h3', {}, flame(streak.count), ' ', t('連續 {n} 天', { n: streak.count })),
            el('div', { className: 'gm-week' }, ...week),
            el('p', { className: 'dialog-hint' }, t('每週可以休息一天，連續天數不會中斷。')),
            el('h3', {}, `✦ ${t('星座')}`),
            skies.length ? el('div', { className: 'gm-skies' }, ...skies)
                : el('p', { className: 'dialog-hint' }, t('完成計畫裡一個階段的所有待辦，就會點亮一個星座。')),
            el('h3', {}, `🏆 ${t('紀念卡')}`),
            achieved.length ? el('div', { className: 'gm-cards' }, ...achieved.map(goal => el('button', { type: 'button', className: 'gm-mini', onclick: () => openCard(goal) },
                el('strong', {}, goal.title), el('small', {}, when(goal)))))
                : el('p', { className: 'dialog-hint' }, t('達成目標後，紀念卡會留在這裡。'))));
        panel.querySelector('.settings-scroll').scrollTop = scroll;
    }

    const when = goal => (goal.completedAt
        ? t('{date} 達成', { date: new Date(goal.completedAt).toLocaleDateString(getLang(), { year: 'numeric', month: 'long', day: 'numeric' }) }) : '');

    function openCard(goal, linked) {
        if (!uid()) return;
        const own = new Set(plans.filter(plan => plan.goalId === goal.id).map(plan => plan.id));
        const done = (linked || todos.filter(todo => own.has(String(todo.planId)))).filter(todo => todo.completed).length;
        const { avatar, lines } = character();
        cardDialog.replaceChildren(top(cardDialog, t('紀念卡')),
            el('div', { className: 'gm-card' }, el('img', { src: avatar, alt: '' }), el('h3', {}, goal.title),
                el('p', {}, when(goal)), done > 0 && el('p', {}, `★ ${t('完成的待辦：{n}', { n: done })}`), el('em', {}, t(lines.goal))),
            el('div', { className: 'dialog-actions' }, el('button', { type: 'button', className: 'primary-button', onclick: () => cardDialog.close() }, t('收下'))));
        if (!cardDialog.open) cardDialog.showModal();
    }

    // --- 設定 ---
    const settings = el('div', { className: 'settings-section', 'data-no-i18n': '' });
    document.querySelector('.settings-bgm').after(settings);
    function renderSettings() {
        settings.replaceChildren(
            el('div', { className: 'field-label gm-first' }, t('音效與特效')),
            el('label', { className: 'checkbox-label' }, el('input', { type: 'checkbox', checked: sfx.enabled(), onchange: event => { sfx.setEnabled(event.target.checked); sfx.save(); } }), ` ${t('按鈕與慶祝音效')}`),
            el('div', { className: 'field-label' }, t('特效強度')),
            el('div', { className: 'gm-modes', role: 'group', 'aria-label': t('特效強度') }, ...[['full', '華麗'], ['simple', '簡單'], ['off', '關閉特效']].map(([id, name]) =>
                el('button', { type: 'button', className: 'bgm-btn', 'aria-pressed': String(Fx.saved() === id), 'data-fx': id,
                    onclick: () => { Fx.setMode(id); sfx.nav(); renderSettings(); settings.querySelector(`[data-fx="${id}"]`).focus(); } }, t(name)))),
            el('p', { className: 'dialog-hint' }, t('裝置設成「減少動態效果」時，會自動改用簡單版。')));
    }

    // --- 登入狀態與資料監聽 ---
    function unwatch() {
        unsubscribe.forEach(stop => stop());
        unsubscribe = [];
        clearTimeout(settleTimer);
        stars = new Map();
        goals = []; plans = [];
        loaded = failed = false;
        litStages.clear();
        panel.close();
        cardDialog.close();
        update();
    }
    function watch() {
        unwatch();
        const data = window.StarwishData;
        unsubscribe = [
            data.watch('stars', list => {
                stars = new Map(list.map(item => [item.id, item]));
                loaded = true;
                update();
                settle();
            }, null, () => { loaded = false; failed = true; update(); }),
            data.watch('goals', list => { goals = list; if (panel.open) renderPanel(); }),
            data.watch('plans', list => { plans = list; if (panel.open) renderPanel(); }),
        ];
    }

    const snapshot = () => { wasDone = new Map(todos.map(todo => [String(todo.id), todo.completed])); };
    const wrap = (name, after) => {
        const original = window[name];
        window[name] = (...args) => { const result = original?.(...args); after(); return result; };
    };
    // 使用者在這台裝置上的修改都會經過 persistTodos；從雲端來的經過 replaceTodos，不慶祝
    wrap('persistTodos', () => {
        const completed = todos.filter(todo => earned(todo) && wasDone.get(String(todo.id)) === false);
        snapshot();
        if (!uid()) return;
        const before = current;
        const best = store('level', 1);
        reconcile();
        update();
        if (!completed.length) return;
        const gained = {
            level: before && current.level > Math.max(before.level, best) ? current.level : null,
            streak: before && current.streak.count > before.streak.count,
        };
        // toggleTodo 存檔後才重畫清單，等它畫完再放特效
        setTimeout(() => onCompleted(completed, gained));
    });
    wrap('replaceTodos', () => { snapshot(); update(); settle(); });
    wrap('onFirebaseSignedIn', watch);
    wrap('onFirebaseSignedOut', unwatch);
    wrap('onLangChange', () => { update(); renderSettings(); });
    snapshot();
    renderSettings();

    window.StarwishGame = {
        goalDone, countStreak, levelOf, starsFor,
        addChip(place) { addChip(place); update(); },   // 在別的頁面也放一個星星計數器
        line: kind => t(character().lines[kind]),
        stats: () => current && { stars: current.total, level: current.level, streak: current.streak.count },
    };
})();
