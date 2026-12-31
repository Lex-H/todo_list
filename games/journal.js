// === 手帳小劇場 ===
// 在手帳格子裡貼貼紙，相鄰的貼紙會互相影響。照著今天的目標，演出一齣小劇場。
const Scrapbook = (() => {
    // [甲, 乙, 甲變成, 乙變成, 旁白]；null 代表消失
    const RULES = [
        ['🐱', '🧶', '😸', null, '貓玩起毛線，纏成一團'], ['😸', '🪟', '🙃', '🪟', '毛線貓掛到窗簾上了'],
        ['🐱', '🛏️', '😴', '🛏️', '貓鑽進被窩睡著了'], ['🐱', '📦', '😴', '📦', '紙箱的魔力，貓秒睡'],
        ['🐱', '🥛', '😺', null, '貓喝得飽飽的'], ['🐱', '🐟', '😺', null, '魚不見了，貓很滿意'],
        ['😺', '🌙', '😴', '🌙', '吃飽看月亮，睡著了'], ['🐱', '🌧️', '🙀', '🌧️', '貓討厭淋濕！'],
        ['🙀', '📦', '😴', '📦', '躲進紙箱才安心睡著'], ['🐱', '🐭', '🏃', '🐭', '貓追老鼠去了'],
        ['😴', '🐭', '🏃', '🐭', '老鼠經過，貓驚醒了'], ['😴', '🌧️', '😴', null, '雨聲好催眠'],
        ['🌧️', '☀️', '🌈', null, '雨過天晴，出彩虹了'], ['🌱', '🌧️', '🌿', null, '小苗喝飽水長高了'],
        ['🌿', '☀️', '🌻', '☀️', '曬曬太陽，開花了'], ['🌱', '🥛', '🌿', null, '澆了牛奶，居然長大了'],
        ['🌻', '🐝', '🌻', '🍯', '蜜蜂採出了蜂蜜'], ['🍯', '🫖', null, '☕', '泡出一杯蜂蜜茶'],
        ['🕯️', '🔥', '🪔', null, '蠟燭點亮了'], ['🪔', '🌧️', '🕯️', '🌧️', '雨把蠟燭澆熄了'],
        ['🍰', '🪔', '🎂', null, '插上蠟燭，生日快樂！'], ['🐭', '🍰', '🐭', null, '蛋糕被老鼠吃掉了'],
        ['☁️', '🧊', null, '❄️', '雲變冷，下雪了'], ['❄️', '❄️', '⛄', null, '堆出一個雪人'],
        ['⛄', '🎀', '🎅', null, '雪人打上蝴蝶結'], ['⛄', '🔥', '💧', '🔥', '雪人融化了……'],
        ['❄️', '🔥', '💧', '🔥', '雪融成水'], ['💧', '🌱', null, '🌿', '雪水把小苗灌大了'],
        ['📖', '💡', '🤓', null, '開燈讀書，好認真'], ['🤓', '🌙', '😪', '🌙', '讀到半夜打瞌睡'],
    ];
    const NAMES = { '🐱': '貓', '🧶': '毛線', '🪟': '窗戶', '🛏️': '床', '📦': '紙箱', '🥛': '牛奶', '🐟': '魚', '🌙': '月亮', '🌧️': '雨', '🐭': '老鼠', '☀️': '太陽', '🌱': '小苗', '🐝': '蜜蜂', '🫖': '茶壺', '🕯️': '蠟燭', '🔥': '火', '🍰': '蛋糕', '☁️': '雲', '🧊': '冰塊', '🎀': '緞帶', '📖': '書', '💡': '燈' };
    const GOALS = [
        { text: '讓貓睡著', want: ['😴'], need: ['🐱', '🛏️'], turns: 4, hint: '貓喜歡軟軟的或小小的地方。' },
        { text: '畫出一道彩虹', want: ['🌈'], need: ['🌧️', '☀️'], turns: 4, hint: '雨和太陽要貼在一起。' },
        { text: '讓花開出來', want: ['🌻'], need: ['🌱', '🌧️', '☀️'], turns: 6, hint: '先喝水，再曬太陽。' },
        { text: '辦一場生日會', want: ['🎂'], need: ['🕯️', '🔥', '🍰'], turns: 6, hint: '蠟燭要先點亮，再放到蛋糕旁邊。' },
        { text: '堆一個雪人', want: ['⛄'], need: ['☁️', '🧊', '☁️', '🧊'], turns: 8, hint: '雲加冰塊會下雪，兩片雪能堆雪人。' },
        { text: '泡一杯蜂蜜茶', want: ['☕'], need: ['🌱', '🌧️', '☀️', '🐝', '🫖'], turns: 9, hint: '開花、引蜜蜂，再放茶壺。' },
        { text: '彩虹下的午睡', want: ['🌈', '😴'], need: ['🌧️', '☀️', '🐱', '📦'], turns: 8, hint: '兩件事分開做，別讓貓淋到雨。' },
        { text: '雪人生日快樂', want: ['🎅', '🎂'], need: ['☁️', '🧊', '☁️', '🧊', '🎀', '🕯️', '🔥', '🍰'], turns: 12, hint: '雪人要離火遠一點。' },
    ];
    const SIZE = 4;
    const near = i => [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dx, dy]) => {
        const x = i % SIZE + dx, y = Math.floor(i / SIZE) + dy;
        return x >= 0 && x < SIZE && y >= 0 && y < SIZE ? y * SIZE + x : -1;
    }).filter(j => j >= 0);

    // 貼下一張後連鎖反應；回傳每一步反應（會直接改 board）
    function place(board, at, sticker) {
        board[at] = sticker;
        const events = [], queue = [at];
        while (queue.length && events.length < 12) {
            const i = queue.shift();
            if (!board[i]) continue;
            for (const j of near(i)) {
                if (!board[i] || !board[j]) continue;
                let a = i, b = j, rule = RULES.find(r => r[0] === board[i] && r[1] === board[j]);
                if (!rule) { rule = RULES.find(r => r[0] === board[j] && r[1] === board[i]); a = j; b = i; }
                if (!rule) continue;
                const [wasA, wasB, toA, toB, say] = rule;
                board[a] = toA; board[b] = toB;
                events.push({ a, b, say });
                if (toA && toA !== wasA) queue.push(a);
                if (toB && toB !== wasB) queue.push(b);
            }
        }
        return events;
    }
    // 第 turn 回合的三張貼紙：一定包含目標需要的其中一張
    function offer(goal, turn, random) {
        const key = goal.need[turn % goal.need.length];
        const others = Art.shuffle(Object.keys(NAMES).filter(s => s !== key), random).slice(0, 2);
        return Art.shuffle([key, ...others], random);
    }
    const done = (board, goal) => goal.want.every(w => board.includes(w));
    return { RULES, NAMES, GOALS, SIZE, place, offer, done };
})();

if (typeof Arcade !== 'undefined') Arcade.add({
    id: 'journal', name: '手帳小劇場', stall: '手帳貼紙攤', who: 'girl', color: '#e56f9c', unit: '關',
    rule: '每次從三張貼紙挑一張貼上，貼了就不能移。相鄰的貼紙會演起小劇場，照著今天的目標演吧！',
    keys: '1–3 選貼紙、方向鍵移動、空白鍵貼上',
    icon(c) {
        Art.round(c, 18, 12, 62, 74, 8, '#fff6e6', '#4a2530', 4);
        c.strokeStyle = '#e56f9c'; c.lineWidth = 4;
        for (let y = 24; y <= 72; y += 12) { c.beginPath(); c.moveTo(12, y); c.lineTo(24, y); c.stroke(); }
        Art.cat(c, 50, 40, 17, '#ffe2b8', 'sleep');
        Art.star(c, 52, 70, 11, '#ffc83d');
    },
    start(g) {
        const goal = Scrapbook.GOALS[(g.level - 1) % Scrapbook.GOALS.length];
        const board = Array(16).fill(null), pops = Array(16).fill(0);
        let turn = 0, tray = Scrapbook.offer(goal, 0, Math.random), sel = -1, cursor = 5, keyboard = false, lines = [], finish = null, t = 0;
        const cell = i => ({ x: 24 + (i % 4) * 79, y: 118 + Math.floor(i / 4) * 79, w: 75, h: 75 });
        const slot = i => ({ x: 33 + i * 102, y: 500, w: 90, h: 88 });
        function choose(i) { if (!finish && i >= 0 && i < 3) { sel = i; g.sfx('tap'); } }
        function stick(at) {
            if (finish || at < 0 || board[at]) return;
            if (sel < 0) { g.float('先挑一張貼紙', 180, 478, '#4a2530', 17); return; }
            const before = board.slice();
            const events = Scrapbook.place(board, at, tray[sel]);
            board.forEach((s, i) => { if (s !== before[i]) pops[i] = 0.35; });
            turn++; sel = -1;
            g.sfx(events.length ? 'good' : 'pop');
            events.forEach(e => { lines.push(e.say); const b = cell(e.a); g.burst(b.x + 37, b.y + 37, ['#ff8fa8', '#ffd166', '#fff'], 10); });
            if (events.some(e => /貓/.test(e.say))) g.sfx('meow');
            if (Scrapbook.done(board, goal)) finish = { win: true, wait: 1.4 };
            else if (turn >= goal.turns) finish = { win: false, wait: 1.4 };
            else tray = Scrapbook.offer(goal, turn, Math.random);
        }
        return {
            hud: () => `第 ${g.level} 關`,
            choose, stick, get board() { return board; }, get tray() { return tray; }, get goal() { return goal; },
            update(dt) {
                t += dt;
                for (let i = 0; i < 16; i++) pops[i] = Math.max(0, pops[i] - dt);
                if (finish && finish.wait > 0 && (finish.wait -= dt) <= 0) {
                    if (finish.win) { g.sfx('win'); g.end({ score: g.level, next: true, title: '演出成功！', line: `今天的小劇場：${lines.slice(-2).join('，').replace(/[！。…]+$/, '')}。` }); }
                    else { g.sfx('lose'); g.end({ score: null, text: `${goal.want.join(' ')} 還沒出現`, title: '貼紙用完了', line: `小提示：${goal.hint}` }); }
                }
            },
            down(x, y) {
                keyboard = false;
                for (let i = 0; i < 3; i++) if (Art.inside(x, y, slot(i))) return choose(i);
                for (let i = 0; i < 16; i++) if (Art.inside(x, y, cell(i))) return stick(i);
            },
            key(name, isDown) {
                if (!isDown) return;
                if (/^[1-3]$/.test(name)) choose(Number(name) - 1);
                const move = { left: -1, right: 1, up: -4, down: 4 }[name];
                if (move) { keyboard = true; cursor = (cursor + move + 16) % 16; }
                if (name === 'space' || name === 'enter') stick(cursor);
            },
            draw(c) {
                Art.sky(c, '#ffd9e4', '#ffc2d4');
                Art.round(c, 10, 8, 340, 476, 16, '#fffaf0', '#c9718f', 3);
                for (let y = 30; y < 480; y += 22) { c.fillStyle = '#e8d7c9'; c.fillRect(20, y, 320, 1); }
                Art.text(c, `今天的目標：${goal.text}`, 180, 34, 21, '#8a2f50', { bold: true });
                Art.text(c, `${goal.want.join(' ')}　還能貼 ${goal.turns - turn} 張`, 180, 64, 16, '#6d4a55', { bold: true });
                Art.text(c, lines.length ? lines[lines.length - 1] : '挑一張貼紙，再點格子', 180, 94, 16, '#6d4a55', { width: 310 });
                for (let i = 0; i < 16; i++) {
                    const b = cell(i);
                    Art.round(c, b.x, b.y, b.w, b.h, 12, board[i] ? '#ffffff' : '#fdf1e2', keyboard && i === cursor ? '#e56f9c' : '#e3c9b5', keyboard && i === cursor ? 4 : 1.5);
                    if (board[i]) Art.text(c, board[i], b.x + 37, b.y + 40, 42 * (1 + pops[i]), '#4a2530');
                }
                if (lines.length === 0) Art.text(c, '相鄰（上下左右）才會有反應', 180, 458, 13, '#a0808a');
                tray.forEach((s, i) => {
                    const b = slot(i), lift = sel === i ? -8 : 0;
                    Art.round(c, b.x, b.y + 5, b.w, b.h, 16, '#b25b7a');
                    Art.round(c, b.x, b.y + lift, b.w, b.h, 16, sel === i ? '#fff3b8' : '#fff', sel === i ? '#e56f9c' : null, 4);
                    Art.text(c, s, b.x + 45, b.y + 36 + lift, 40, '#4a2530');
                    Art.text(c, Scrapbook.NAMES[s], b.x + 45, b.y + 72 + lift, 14, '#6d4a55', { bold: true });
                });
            },
        };
    },
});
