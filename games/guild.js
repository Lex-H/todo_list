// === 一人公會 ===
// 同一場 10 秒的戰鬥打四次：坦克、弓手、補師、刺客輪流由你操作，先前的自己會照原樣重演。
// 戰鬥完全由「每一格的拖曳目標」決定，所以同樣的操作一定得到同樣的結果。
// 倒下以後還是繼續錄動作：之後補師把那個自己救活，後半段就會接著打。
const Guild = (() => {
    const TICKS = 600, BX = 180, BY = 270, BODY = 44;
    const AREA = { x1: 24, x2: 336, y1: 88, y2: 478 };
    const ROLES = [
        { id: 'tank', name: '坦克', color: '#5b9dff', hp: 170, speed: 2.4, x: 180, y: 370, tip: '魔王會一直面向你。\n站穩別亂跑，還能替隊友擋子彈。' },
        { id: 'archer', name: '弓手', color: '#8fe36a', hp: 75, speed: 2.7, x: 70, y: 430, tip: '站著不動才會射箭，離遠一點更痛。\n紅色範圍出現再走。' },
        { id: 'healer', name: '補師', color: '#ffd34d', hp: 85, speed: 2.7, x: 180, y: 445, tip: '光圈裡的隊友會補血，攻擊也變強。\n去救那些快倒下的自己！' },
        { id: 'rogue', name: '刺客', color: '#ff7ba9', hp: 75, speed: 3.6, x: 290, y: 430, tip: '貼近魔王就會攻擊。\n繞到背後，傷害變兩倍！' },
    ];
    const AURA = 92, REACH = BODY + 32, FAR = 125;
    // 每一關魔王的血量，由 tools/guild-balance.js 用機器人試打後決定
    const HP = [550, 590, 600, 620, 630, 680, 690, 700, 720, 680, 650, 720, 780, 790, 760, 740, 810, 790, 780, 750];

    function setup(level) {
        const n = level <= HP.length ? level : HP.length - 9 + (level - HP.length - 1) % 10;
        const r = Art.rng(n * 131 + 7), tele = Math.max(0.78, 1.06 - n * 0.015), events = [];
        const kinds = ['ring', 'rain', ...(n >= 2 ? ['bolts'] : []), ...(n >= 3 ? ['beam'] : [])];
        for (let t = 80; t < TICKS - 40; t += Math.round(165 - Math.min(45, n * 4))) events.push({ t, type: 'cleave', wait: Math.round(50 * tele) });
        const gap = Math.max(66, 125 - n * 5);
        let k = 0;
        for (let t = 130; t < TICKS - 60; t += gap, k++) {
            const type = k < kinds.length ? kinds[k] : kinds[Math.floor(r() * kinds.length)];
            if (type === 'ring') events.push({ t, type, wait: Math.round(58 * tele) });
            if (type === 'beam') events.push({ t, type, wait: Math.round(58 * tele), a: r() * Math.PI });
            if (type === 'bolts') events.push({ t, type, wait: 0, a: r() * Math.PI * 2 });
            if (type === 'rain') events.push({ t, type, wait: Math.round(66 * tele), spots: Array.from({ length: Math.min(7, 3 + Math.floor(n / 2)) }, () => [AREA.x1 + r() * 312, AREA.y1 + r() * 390]) });
        }
        events.sort((a, b) => a.t - b.t);
        return { level, look: (level - 1) % 3, force: Math.min(1.5, 0.95 + n * 0.04), hp: HP[n - 1], events };
    }
    function create(conf, active) {
        const heroes = ROLES.map((role, i) => active.includes(i) ? { i, role, x: role.x, y: role.y, hp: role.hp, still: 0, cool: 0, damage: 0, healed: 0, downAt: 0 } : null);
        return { conf, tick: 0, heroes, boss: { hp: conf.hp, max: conf.hp, face: Math.PI / 2 }, dangers: [], bolts: [], next: 0 };
    }
    const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
    function covers(d, h) {
        const dx = h.x - BX, dy = h.y - BY, dist = Math.hypot(dx, dy);
        if (d.type === 'rain') return Math.hypot(h.x - d.x, h.y - d.y) < d.r + 4;
        if (d.type === 'ring') return dist < d.r + 4;
        if (d.type === 'cleave') return dist < d.r + 4 && Math.abs(turn(d.a, Math.atan2(dy, dx))) < 0.62;
        return Math.abs(dx * Math.sin(d.a) - dy * Math.cos(d.a)) < d.w / 2 + 6;
    }
    // targets[i] = 這一格第 i 位要走去哪；回傳這一格發生的事給畫面用
    function step(s, targets) {
        const out = [], { heroes, boss } = s;
        s.tick++;
        for (const h of heroes) {
            if (!h) continue;
            const to = targets[h.i] || h, dx = to.x - h.x, dy = to.y - h.y, d = Math.hypot(dx, dy), go = Math.min(d, h.role.speed);
            const ox = h.x, oy = h.y;
            if (d > 0.5) { h.x += dx / d * go; h.y += dy / d * go; }
            const bx = h.x - BX, by = h.y - BY, near = Math.hypot(bx, by);
            if (near < BODY + 10) { const a = near ? Math.atan2(by, bx) : Math.PI / 2; h.x = BX + Math.cos(a) * (BODY + 10); h.y = BY + Math.sin(a) * (BODY + 10); }
            h.x = Art.clamp(h.x, AREA.x1, AREA.x2); h.y = Art.clamp(h.y, AREA.y1, AREA.y2);
            h.still = Math.hypot(h.x - ox, h.y - oy) < 0.4 ? h.still + 1 : 0;
        }
        const alive = heroes.filter(h => h && h.hp > 0);
        const hurt = (h, amount) => {
            if (h.hp <= 0) return;
            const real = h.i === 0 ? amount * 0.55 : amount;
            h.hp -= real; out.push({ k: 'hurt', i: h.i, n: Math.round(real) });
            if (h.hp <= 0) { h.hp = 0; h.downAt = s.tick; out.push({ k: 'down', i: h.i }); }
        };
        // 魔王面向坦克；坦克倒下就看最近的人
        const dist = h => Math.hypot(h.x - BX, h.y - BY);
        const prey = heroes[0] && heroes[0].hp > 0 ? heroes[0] : alive.slice().sort((a, b) => dist(a) - dist(b))[0];
        if (prey && !s.dangers.some(d => d.type === 'cleave')) boss.face += Art.clamp(turn(boss.face, Math.atan2(prey.y - BY, prey.x - BX)), -0.06, 0.06);

        while (s.next < s.conf.events.length && s.conf.events[s.next].t <= s.tick) {
            const e = s.conf.events[s.next++], land = s.tick + e.wait, base = { type: e.type, born: s.tick, land };
            if (e.type === 'cleave') s.dangers.push({ ...base, a: boss.face, r: 128, hit: 62 });
            if (e.type === 'ring') s.dangers.push({ ...base, r: 104, hit: 54 * s.conf.force });
            if (e.type === 'beam') s.dangers.push({ ...base, a: e.a, w: 40, hit: 44 * s.conf.force });
            // 流星前兩顆瞄準弓手和補師（還沒上場就落在固定位置）
            if (e.type === 'rain') e.spots.map((p, i) => i < 2 && heroes[i + 1]?.hp > 0 ? [heroes[i + 1].x, heroes[i + 1].y] : p).forEach(([x, y]) => s.dangers.push({ ...base, x, y, r: 42, hit: 42 * s.conf.force }));
            if (e.type === 'bolts') { for (let q = -2; q <= 2; q++) { const a = e.a + q * 0.2; s.bolts.push({ x: BX + Math.cos(a) * BODY, y: BY + Math.sin(a) * BODY, vx: Math.cos(a) * 2.3, vy: Math.sin(a) * 2.3 }); } out.push({ k: 'shoot' }); }
        }
        s.dangers = s.dangers.filter(d => {
            if (s.tick < d.land) return true;
            alive.forEach(h => { if (covers(d, h)) hurt(h, d.hit); });
            out.push({ k: 'land', d });
            return false;
        });
        s.bolts = s.bolts.filter(b => {
            b.x += b.vx; b.y += b.vy;
            const h = alive.find(q => q.hp > 0 && Math.hypot(q.x - b.x, q.y - b.y) < (q.i === 0 ? 24 : 15));
            if (h) { hurt(h, 18); if (h.i === 0) out.push({ k: 'block' }); return false; }
            return b.x > 0 && b.x < 360 && b.y > 60 && b.y < 500;
        });

        const healer = heroes[2] && heroes[2].hp > 0 ? heroes[2] : null;
        for (const h of alive) {
            if (h.hp <= 0 || boss.hp <= 0) continue;
            const d = dist(h), buff = healer && h !== healer && Math.hypot(h.x - healer.x, h.y - healer.y) < AURA ? 1.4 : 1;
            let power = 0, back = false;
            if (h.cool > 0) h.cool--;
            if (h.i === 0 && !h.cool && d < REACH) { power = 7; h.cool = 30; }
            if (h.i === 1 && !h.cool && h.still >= 10) { power = d > FAR ? 11 : 6; h.cool = 26; }
            if (h.i === 3 && !h.cool && d < REACH) { back = Math.abs(turn(boss.face, Math.atan2(h.y - BY, h.x - BX))) > 1.9; power = back ? 10 : 5; h.cool = 13; }
            if (h.i === 2 && !h.cool) {
                const weak = alive.filter(q => q.hp > 0 && q.hp < q.role.hp && Math.hypot(q.x - h.x, q.y - h.y) < AURA).sort((a, b) => a.hp / a.role.hp - b.hp / b.role.hp)[0];
                if (weak) { const n = Math.min(9, weak.role.hp - weak.hp); weak.hp += n; h.healed += n; h.cool = 24; out.push({ k: 'heal', i: weak.i, n: Math.round(n) }); }
            }
            if (power) {
                power *= buff; boss.hp = Math.max(0, boss.hp - power); h.damage += power;
                out.push({ k: 'hit', i: h.i, n: Math.round(power), back, buff: buff > 1 });
                if (boss.hp <= 0) out.push({ k: 'win' });
            }
        }
        return out;
    }
    return { TICKS, BX, BY, BODY, AREA, ROLES, AURA, REACH, HP, setup, create, step, covers, turn };
})();

if (typeof Arcade !== 'undefined') Arcade.add({
    id: 'guild', name: '一人公會', stall: '打魔王擂台', who: 'boy', color: '#d2452f', unit: '關',
    rule: '同一場 10 秒的戰鬥打四次：坦克、弓手、補師、刺客都是你。先前的自己會重演，四個你一起打倒魔王！',
    keys: '方向鍵移動、數字鍵選角色',
    icon(c) {
        Art.round(c, 14, 14, 44, 52, 12, '#5b9dff', '#4a2530', 4);
        c.fillStyle = '#4a2530'; c.fillRect(33, 22, 6, 36); c.fillRect(22, 34, 28, 6);
        c.save(); c.translate(66, 56); c.rotate(0.7);
        Art.round(c, -5, -38, 10, 46, 4, '#f4f1ff', '#4a2530', 3); Art.round(c, -13, 6, 26, 7, 3, '#ffc83d', '#4a2530', 3); Art.round(c, -4, 12, 8, 16, 3, '#8a4b2d', '#4a2530', 3);
        c.restore();
    },
    start(g) {
        const { TICKS, BX, BY, BODY, AREA, ROLES } = Guild, conf = Guild.setup(g.level);
        const BOSS = [{ name: '拖延大魔王', color: '#8b5bd6', dark: '#5a3494' }, { name: '賴床巨獸', color: '#4f9bb5', dark: '#2c6379' }, { name: '滑不停怪', color: '#e06a4a', dark: '#98392a' }][conf.look];
        const tracks = [null, null, null, null];
        let active = [0], live = 0, phase = 'ready', sim = null, target = null, anchor = null, keys = {}, wait = 0, slow = 0, retries = 2, t = 0;
        let arrows = [], pulses = [], flash = Array(4).fill(0), bossHit = 0, usedRetry = false;

        function reset() {
            sim = Guild.create(conf, active);
            target = { x: ROLES[live].x, y: ROLES[live].y };
            tracks[live] = null; anchor = null; keys = {}; arrows = []; pulses = [];
            phase = 'ready';
        }
        const begin = () => { if (phase === 'ready') { phase = 'fight'; tracks[live] = []; g.sfx('swish'); } };
        const left = () => sim.boss.hp / sim.boss.max;
        function finish(win) {
            if (win) {
                const best = sim.heroes.filter(Boolean).sort((a, b) => (b.damage + b.healed) - (a.damage + a.healed))[0];
                g.end({ score: g.level, next: true, title: '討伐成功！', line: `這場的功臣是${best.role.name}的你。${usedRetry ? '重練過的自己果然比較強。' : '一次就搞定，默契真好。'}` });
            } else g.end({ score: null, text: `魔王剩 ${Math.max(1, Math.ceil(left() * 100))}%`, title: '公會解散……', line: '弓手站著不動才會射箭，刺客繞到背後傷害兩倍，補師的光圈能讓大家更痛。' });
        }
        function after() {
            if (sim.boss.hp <= 0) return finish(true);
            if (active.length < 4) { live = active.length; active = [...active, live]; return reset(); }
            if (!retries) return finish(false);
            phase = 'choose';
        }
        function redo(i) {
            if (phase !== 'choose' || i < 0 || i > 3) return;
            retries--; usedRetry = true; live = i; g.sfx('tap'); reset();
        }
        const pick = i => ({ x: 30 + (i % 2) * 154, y: 236 + Math.floor(i / 2) * 104, w: 146, h: 94 });
        const QUIT = { x: 110, y: 448, w: 140, h: 44 };

        function react(events) {
            for (const e of events) {
                const h = e.i === undefined ? null : sim.heroes[e.i], mine = e.i === live;
                if (e.k === 'hit') {
                    bossHit = 1;
                    if (e.i === 1) arrows.push({ x: h.x, y: h.y, age: 0 });
                    if (mine || e.back) g.float(String(e.n), BX + (e.i - 1.5) * 26, BY - 40, e.back ? '#ff9ac0' : '#fff', e.back ? 20 : 16);
                    if (mine) g.tone([200, 520, 400, 760][e.i], 0.05, { type: 'square', vol: 0.07 });
                }
                if (e.k === 'heal') { g.float(`+${e.n}`, h.x, h.y - 26, '#a8f59a', 17); if (live === 2) g.tone(880, 0.09, { type: 'sine', vol: 0.12 }); }
                if (e.k === 'hurt') { flash[e.i] = 1; g.float(`-${e.n}`, h.x, h.y - 26, '#ff8a80', 17); if (mine) { g.sfx('bad'); g.shake(5); } }
                if (e.k === 'down') { g.float('倒下了！', h.x, h.y - 46, '#ff8a80', 20); if (mine) g.sfx('lose'); }
                if (e.k === 'land') { pulses.push({ d: e.d, age: 0 }); g.noise(0.12, { vol: 0.14, freq: 400, type: 'lowpass' }); }
                if (e.k === 'win') { slow = 1.3; g.sfx('boom'); g.sfx('win'); g.shake(14); g.burst(BX, BY, [BOSS.color, '#ffd34d', '#fff'], 90, 340); }
            }
        }
        function hero(c, h) {
            const { x, y, role } = h, down = h.hp <= 0, bob = h.still > 3 ? 0 : Math.abs(Math.sin(sim.tick * 0.3 + h.i)) * 4;
            c.save();
            c.fillStyle = '#0005'; c.beginPath(); c.ellipse(x, y + 15, 14, 5, 0, 0, Math.PI * 2); c.fill();
            if (h.i === live) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.ellipse(x, y + 14, 21, 9, 0, 0, Math.PI * 2); c.stroke(); }
            if (down) c.globalAlpha = 0.4;
            c.translate(x, y - bob);
            const ink = '#1d1430', to = Math.sign(BX - x) || 1;
            Art.round(c, -11, -2, 22, 18, 8, role.color, ink, 2.5);
            Art.circle(c, 0, -10, 12, '#ffe3c8', ink, 2.5);
            c.fillStyle = role.color; c.strokeStyle = ink; c.lineWidth = 2.5;
            if (h.i === 0) { c.beginPath(); c.arc(0, -11, 13, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); Art.round(c, to * 13 - 6, -6, 12, 22, 4, '#dbe8ff', ink, 2.5); }
            if (h.i === 1) { c.beginPath(); c.moveTo(-14, -12); c.quadraticCurveTo(-4, -32, 14, -12); c.closePath(); c.fill(); c.stroke(); c.lineWidth = 3.5; c.strokeStyle = '#a4672f'; c.beginPath(); c.arc(to * 9, 2, 12, to > 0 ? -1.2 : Math.PI - 1.2, to > 0 ? 1.2 : Math.PI + 1.2); c.stroke(); }
            if (h.i === 2) { c.beginPath(); c.moveTo(-13, -11); c.lineTo(0, -34); c.lineTo(13, -11); c.closePath(); c.fill(); c.stroke(); c.strokeStyle = '#a4672f'; c.lineWidth = 4; c.beginPath(); c.moveTo(to * 15, 16); c.lineTo(to * 15, -12); c.stroke(); Art.star(c, to * 15, -16, 8, '#fff6c2'); }
            if (h.i === 3) { Art.round(c, -13, -15, 26, 8, 4, role.color, ink, 2.5); c.strokeStyle = '#f4f1ff'; c.lineWidth = 4; c.lineCap = 'round'; const s = h.cool > 8 ? 8 : 0; for (const q of [-1, 1]) { c.beginPath(); c.moveTo(q * 12, 6); c.lineTo(q * (18 + s), -6 - s / 2); c.stroke(); } }
            c.fillStyle = ink;
            if (down) { c.lineWidth = 2; c.strokeStyle = ink; for (const q of [-4, 4]) { c.beginPath(); c.moveTo(q - 2, -11); c.lineTo(q + 2, -7); c.moveTo(q + 2, -11); c.lineTo(q - 2, -7); c.stroke(); } }
            else { c.fillRect(-6 + to * 2, -10, 3, 5); c.fillRect(3 + to * 2, -10, 3, 5); }
            if (flash[h.i] > 0.4) Art.circle(c, 0, -2, 20, '#ff6b6b88');
            c.restore();
            const life = h.hp / role.hp;
            Art.round(c, x - 15, y - 34, 30, 6, 3, '#1d1430');
            if (life > 0) Art.round(c, x - 14, y - 33, Math.max(4, 28 * life), 4, 2, life > 0.35 ? '#8fe36a' : '#ff6b6b');
        }
        function boss(c) {
            const { face, hp } = sim.boss, dead = hp <= 0, puff = 1 + (g.calm ? 0 : Math.sin(t * 3) * 0.02) + bossHit * 0.03;
            const wind = sim.dangers.some(d => d.type !== 'rain');
            c.save(); c.translate(BX, BY);
            c.fillStyle = '#0006'; c.beginPath(); c.ellipse(0, 36, 44, 14, 0, 0, Math.PI * 2); c.fill();
            if (dead) { c.globalAlpha = Math.max(0, slow / 1.3); c.rotate((1.3 - slow) * 0.8); }
            c.scale(puff, puff);
            const ink = '#1d1430', body = bossHit > 0.6 ? '#fff' : BOSS.color;
            if (conf.look === 0) for (const q of [-1, 1]) { c.fillStyle = BOSS.dark; c.strokeStyle = ink; c.lineWidth = 3; c.beginPath(); c.moveTo(q * 14, -36); c.quadraticCurveTo(q * 42, -50, q * 36, -70); c.quadraticCurveTo(q * 58, -40, q * 34, -22); c.closePath(); c.fill(); c.stroke(); }
            if (conf.look === 1) { for (const q of [-1, 1]) Art.circle(c, q * 32, -32, 15, BOSS.dark, ink, 3); }
            if (conf.look === 2) { for (const q of [-1, 1]) { c.strokeStyle = BOSS.dark; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(q * 38, 6); c.quadraticCurveTo(q * 60, 0, q * 54, -26); c.stroke(); } }
            if (conf.look === 2) Art.round(c, -40, -46, 80, 90, 16, body, ink, 4); else Art.circle(c, 0, 0, BODY, body, ink, 4);
            if (conf.look === 1) { Art.round(c, -34, 14, 68, 26, 12, '#f4f1ff', ink, 3); c.fillStyle = '#9ed3e6'; for (let q = -24; q < 28; q += 14) c.fillRect(q, 16, 5, 22); }
            // 臉跟著面向的方向移動，看得出哪邊是背後
            const fx = Math.cos(face) * 15, fy = Math.sin(face) * 13;
            if (conf.look === 2) Art.round(c, -32 + fx * 0.3, -38 + fy * 0.3, 64, 62, 8, '#2a1b2e');
            for (const q of [-1, 1]) {
                const ex = fx + q * 13, ey = fy - 6, light = conf.look === 2 ? '#7be0ff' : '#fff';
                Art.circle(c, ex, ey, 9, light, ink, 2.5); Art.circle(c, ex + Math.cos(face) * 4, ey + Math.sin(face) * 4, 4, ink);
                if (conf.look === 1 && !wind) { c.fillStyle = BOSS.dark; c.beginPath(); c.arc(ex, ey, 9.5, Math.PI, 0); c.fill(); }
                if (wind) { c.strokeStyle = ink; c.lineWidth = 4; c.beginPath(); c.moveTo(ex - 9, ey - 9 - q * -5); c.lineTo(ex + 9, ey - 9 - q * 5); c.stroke(); }
            }
            c.fillStyle = conf.look === 2 ? '#7be0ff' : ink; c.beginPath(); c.ellipse(fx, fy + 12, 10, wind ? 8 : 4, 0, 0, Math.PI * 2); c.fill();
            c.restore();
        }
        function zone(c, d, fill) {
            c.fillStyle = fill;
            c.beginPath();
            if (d.type === 'cleave') { c.moveTo(BX, BY); c.arc(BX, BY, d.r, d.a - 0.62, d.a + 0.62); c.closePath(); }
            else if (d.type === 'ring') c.arc(BX, BY, d.r, 0, Math.PI * 2);
            else if (d.type === 'rain') c.arc(d.x, d.y, d.r, 0, Math.PI * 2);
            else { const nx = -Math.sin(d.a) * d.w / 2, ny = Math.cos(d.a) * d.w / 2, lx = Math.cos(d.a) * 420, ly = Math.sin(d.a) * 420; c.moveTo(BX + lx + nx, BY + ly + ny); c.lineTo(BX - lx + nx, BY - ly + ny); c.lineTo(BX - lx - nx, BY - ly - ny); c.lineTo(BX + lx - nx, BY + ly - ny); }
            c.fill();
        }
        reset();

        return {
            hud: () => `第 ${g.level} 關`,
            begin, redo, get state() { return { phase, live, active, retries, sim, tracks }; }, aim(x, y) { target = { x, y }; },
            update(dt) {
                t += dt;
                bossHit = Math.max(0, bossHit - dt * 7);
                for (let i = 0; i < 4; i++) flash[i] = Math.max(0, flash[i] - dt * 4);
                arrows.forEach(a => { a.age += dt * 5; }); arrows = arrows.filter(a => a.age < 1);
                pulses.forEach(p => { p.age += dt * 3.5; }); pulses = pulses.filter(p => p.age < 1);
                if (phase === 'over' && (wait -= dt) <= 0) return after();
                if (phase !== 'fight') return;
                if (slow > 0) { slow -= dt; if (slow <= 0) after(); return; }
                const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0), me = sim.heroes[live];
                if (dx || dy) target = { x: me.x + dx * 14, y: me.y + dy * 14 };
                target = { x: Art.clamp(target.x, AREA.x1, AREA.x2), y: Art.clamp(target.y, AREA.y1, AREA.y2) };
                tracks[live].push(target);
                react(Guild.step(sim, ROLES.map((_, i) => tracks[i]?.[sim.tick])));
                if (sim.tick >= TICKS && sim.boss.hp > 0) { phase = 'over'; wait = 0.9; g.tone(660, 0.3, { type: 'sine', vol: 0.2 }); }
            },
            down(x, y) {
                if (phase === 'choose') {
                    if (Art.inside(x, y, QUIT)) return finish(false);
                    return redo([0, 1, 2, 3].findIndex(i => Art.inside(x, y, pick(i))));
                }
                begin();
                if (phase === 'fight') anchor = { x, y, from: sim.heroes[live] };
                if (anchor) anchor.base = { x: anchor.from.x, y: anchor.from.y };
            },
            // 相對拖曳：手指放哪裡都可以，不會擋到角色
            move(x, y, pressed) {
                if (phase === 'fight' && pressed && anchor) target = { x: anchor.base.x + (x - anchor.x) * 1.3, y: anchor.base.y + (y - anchor.y) * 1.3 };
            },
            up() { anchor = null; },
            pause() { anchor = null; keys = {}; },
            key(name, isDown) {
                if (phase === 'choose') { if (isDown && /^[1-4]$/.test(name)) redo(Number(name) - 1); return; }
                if (['left', 'right', 'up', 'down'].includes(name)) { if (isDown) begin(); keys[name] = isDown; if (!isDown && phase === 'fight') target = { x: sim.heroes[live].x, y: sim.heroes[live].y }; }
                if (isDown && (name === 'space' || name === 'enter')) begin();
            },
            draw(c) {
                c.fillStyle = '#2b1c33'; c.fillRect(0, 0, 360, 600);
                // 擂台
                Art.round(c, 8, 70, 344, 426, 26, '#4a3350', '#1d1430', 4);
                for (let r = 0; r < 9; r++) for (let q = 0; q < 7; q++) if ((r + q) % 2) { c.fillStyle = '#ffffff08'; c.fillRect(12 + q * 48, 76 + r * 46, 48, 46); }
                c.strokeStyle = '#ffffff14'; c.lineWidth = 3; c.beginPath(); c.arc(BX, BY, 130, 0, Math.PI * 2); c.stroke();
                c.save(); c.beginPath(); c.rect(10, 72, 340, 422); c.clip();

                for (const d of sim.dangers) {
                    const k = Art.clamp((sim.tick - d.born) / (d.land - d.born), 0, 1);
                    zone(c, d, `rgba(255, 82, 82, ${0.16 + k * 0.34})`);
                    if (d.type === 'rain') { Art.circle(c, d.x, d.y, d.r, null, '#ff9d8a', 2); Art.circle(c, d.x, d.y - (1 - k) * 190, 8, '#ffd9a0', '#ff7a4a', 3); }
                }
                for (const p of pulses) zone(c, p.d, `rgba(255, 226, 170, ${0.7 * (1 - p.age)})`);
                const healer = sim.heroes[2];
                if (healer && healer.hp > 0) { c.fillStyle = '#ffe07a1c'; c.strokeStyle = '#ffe07a88'; c.lineWidth = 2; c.beginPath(); c.arc(healer.x, healer.y, Guild.AURA, 0, Math.PI * 2); c.fill(); c.stroke(); }
                // 刺客上場時標出背後
                if (live === 3 && phase !== 'choose') { const a = sim.boss.face + Math.PI; c.strokeStyle = '#ff7ba9'; c.lineWidth = 5; c.beginPath(); c.arc(BX, BY, Guild.REACH - 4, a - 1.2, a + 1.2); c.stroke(); }

                const row = [...sim.heroes.filter(Boolean).map(h => ({ y: h.y, go: () => hero(c, h) })), { y: BY + 12, go: () => boss(c) }];
                row.sort((a, b) => a.y - b.y).forEach(q => q.go());
                for (const b of sim.bolts) Art.circle(c, b.x, b.y, 7, '#ffb3f0', '#8b2f7a', 3);
                for (const a of arrows) { const x = a.x + (BX - a.x) * a.age, y = a.y + (BY - a.y) * a.age, q = Math.atan2(BY - a.y, BX - a.x); c.strokeStyle = '#d8ffb8'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x - Math.cos(q) * 18, y - Math.sin(q) * 18); c.stroke(); }
                c.restore();

                // 魔王血條與時間
                Art.text(c, BOSS.name, 14, 20, 17, '#ffd9c9', { align: 'left', bold: true });
                const secs = Math.max(0, (TICKS - sim.tick) / 60);
                Art.text(c, secs.toFixed(1), 346, 20, 22, secs < 3 && phase === 'fight' ? '#ff8a80' : '#fff', { align: 'right', bold: true });
                Art.round(c, 12, 38, 336, 20, 10, '#1d1430');
                if (left() > 0) Art.round(c, 15, 41, Math.max(10, 330 * left()), 14, 7, '#ff5f57');
                Art.text(c, `${Math.ceil(left() * 100)}%`, 180, 49, 13, '#fff', { bold: true });

                // 下方四個自己
                ROLES.forEach((role, i) => {
                    const h = sim.heroes[i], x = 10 + i * 86;
                    Art.round(c, x, 508, 82, 82, 14, i === live ? '#fff3dc' : '#3c2a45', role.color, i === live ? 4 : 2);
                    const ink = i === live ? '#3a2230' : '#e9dcf0';
                    Art.text(c, role.name, x + 41, 528, 17, h ? ink : '#8a7594', { bold: true });
                    if (h) {
                        Art.round(c, x + 9, 544, 64, 9, 4, '#1d1430');
                        if (h.hp > 0) Art.round(c, x + 9, 544, Math.max(6, 64 * h.hp / role.hp), 9, 4, h.hp / role.hp > 0.35 ? '#8fe36a' : '#ff6b6b');
                    }
                    Art.text(c, i === live && phase !== 'choose' ? '你' : h ? (h.hp > 0 ? '重演中' : '倒下') : '等你', x + 41, 572, 14, h ? ink : '#8a7594', { bold: true });
                });

                if (phase === 'ready') {
                    const role = ROLES[live];
                    Art.round(c, 34, 88, 292, 106, 20, '#fff3dcf2', role.color, 4);
                    Art.text(c, usedRetry ? `重練：${role.name}` : `第 ${live + 1} 位：${role.name}`, 180, 112, 22, '#3a2230', { bold: true });
                    role.tip.split('\n').forEach((line, i) => Art.text(c, line, 180, 142 + i * 22, 15, '#5c4450', { width: 276 }));
                    if (g.calm || Math.sin(t * 5) > -0.5) Art.text(c, '按住拖曳，開始 10 秒', 180, 482, 18, '#fff', { bold: true, stroke: '#1d1430' });
                }
                if (phase === 'over') Art.text(c, sim.heroes.filter(Boolean).length < 4 ? '下一位！' : '時間到！', 180, 150, 34, '#fff', { bold: true, stroke: '#1d1430' });
                if (phase === 'fight' && sim.heroes[live].hp <= 0 && slow <= 0) Art.text(c, live < 2 && !usedRetry ? '倒下了，但繼續走！補師會來救你' : '倒下了……', 180, 92, 17, '#ffd9c9', { bold: true, stroke: '#1d1430', width: 330 });
                if (phase === 'choose') {
                    c.fillStyle = '#1d1430d9'; c.fillRect(0, 62, 360, 538);
                    Art.text(c, `魔王只剩 ${Math.max(1, Math.ceil(left() * 100))}%！`, 180, 122, 30, '#ffd34d', { bold: true });
                    Art.text(c, `選一個自己重練（還有 ${retries} 次）`, 180, 164, 18, '#fff', { bold: true });
                    Art.text(c, '其他三個會照原樣重演', 180, 192, 15, '#cdbbd6');
                    ROLES.forEach((role, i) => {
                        const b = pick(i), h = sim.heroes[i];
                        Art.round(c, b.x, b.y, b.w, b.h, 18, '#fff3dc', role.color, 4);
                        Art.text(c, role.name, b.x + 73, b.y + 24, 20, '#3a2230', { bold: true });
                        Art.text(c, i === 2 ? `補血 ${Math.round(h.healed)}` : `傷害 ${Math.round(h.damage)}`, b.x + 73, b.y + 50, 16, '#5c4450', { bold: true });
                        Art.text(c, h.hp > 0 ? '撐到最後' : `${(h.downAt / 60).toFixed(1)} 秒倒下`, b.x + 73, b.y + 73, 14, h.hp > 0 ? '#3f8a4a' : '#c23b3b', { bold: true });
                    });
                    Art.round(c, QUIT.x, QUIT.y, QUIT.w, QUIT.h, 14, '#5c4468'); Art.text(c, '不練了', 180, 470, 17, '#fff', { bold: true });
                }
            },
        };
    },
});
