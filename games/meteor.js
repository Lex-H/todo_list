// === 流星築牆 ===
// 每關三發流星。飛過的軌跡會變成牆，下一發可以靠它反彈；最後一發碰到的牆會引爆。
// 規則全部在 MeteorSim（純計算，不畫圖），關卡是先用 tools/meteor-levels.js 模擬過、確定過得了的種子。
const MeteorSim = (() => {
    const FIELD = { x0: 14, x1: 346, y0: 20, y1: 560 };
    const LAUNCH = { x: 180, y: 535 };
    const MAX_BOUNCE = 5, HIT = 21, BLAST = 44, CLEAR = 70;

    // 由種子排出一關：怪物、石塊
    function build(seed, tier) {
        const r = Art.rng(seed);
        const monsters = [], blocks = [];
        const count = 3 + Math.min(4, Math.floor(tier / 3)) + (r() < 0.4 ? 1 : 0);
        const blockCount = tier < 3 ? 0 : 1 + Math.floor(r() * Math.min(3, tier / 4));
        const free = (x, y, gap) => monsters.every(m => Math.hypot(m.x - x, m.y - y) > gap && Math.hypot((m.x2 ?? m.x) - x, m.y - y) > gap)
            && blocks.every(b => x < b.x - 26 || x > b.x + b.w + 26 || y < b.y - 26 || y > b.y + b.h + 26);
        for (let tries = 0; blocks.length < blockCount && tries < 60; tries++) {
            const w = 40 + r() * 60, h = 18 + r() * 30, x = 30 + r() * (300 - w), y = 130 + r() * 230;
            if (blocks.every(b => Math.abs(b.x - x) > 90 || Math.abs(b.y - y) > 60)) blocks.push({ x, y, w, h });
        }
        for (let tries = 0; monsters.length < count && tries < 200; tries++) {
            const x = 40 + r() * 280, y = 55 + r() * 340;
            if (!free(x, y, 58)) continue;
            const m = { x, y, hp: 1 };
            if (tier >= 5 && r() < 0.28) m.hp = 2;
            if (tier >= 8 && r() < 0.3) {
                const x2 = x > 180 ? x - 90 : x + 90;
                if (free(x2, y, 50)) m.x2 = x2;
            }
            monsters.push(m);
        }
        return { monsters, blocks, walls: [], shots: 3 };
    }

    const edges = b => [[b.x, b.y, b.x + b.w, b.y], [b.x + b.w, b.y, b.x + b.w, b.y + b.h], [b.x + b.w, b.y + b.h, b.x, b.y + b.h], [b.x, b.y + b.h, b.x, b.y]];

    // 射線和線段的交點，回傳距離
    function cross(x, y, dx, dy, [ax, ay, bx, by]) {
        const ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) return Infinity;
        const s = ((ax - x) * ey - (ay - y) * ex) / den, u = ((ax - x) * dy - (ay - y) * dx) / den;
        return s > 0.01 && u >= 0 && u <= 1 ? s : Infinity;
    }
    const near = (px, py, [ax, ay, bx, by]) => {
        const ex = bx - ax, ey = by - ay, u = Art.clamp(((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1);
        return Math.hypot(px - ax - ex * u, py - ay - ey * u);
    };

    // 算出整條飛行路線。回傳 { path:[[x,y]…], events:[{ d, kind:'hit'|'bounce'|'blast', … }], length }
    function fly(state, angle, limit = MAX_BOUNCE) {
        const last = state.shots === 1;
        const borders = [[FIELD.x0, FIELD.y0, FIELD.x0, FIELD.y1 + 50], [FIELD.x1, FIELD.y0, FIELD.x1, FIELD.y1 + 50], [FIELD.x0, FIELD.y0, FIELD.x1, FIELD.y0]];
        const solid = [...borders, ...state.blocks.flatMap(edges)].map(seg => ({ seg }));
        const walls = state.walls.map((seg, index) => ({ seg, index }));
        const hp = state.monsters.map(m => m.hp);
        const inBody = state.monsters.map(() => false);
        let { x, y } = LAUNCH, dx = Math.cos(angle), dy = Math.sin(angle), total = 0;
        const path = [[x, y]], events = [];
        for (let bounce = 0; ; bounce++) {
            let best = Infinity, target = null;
            for (const item of [...solid, ...walls]) {
                const s = cross(x, y, dx, dy, item.seg);
                if (s < best) { best = s; target = item; }
            }
            const floor = dy > 0 ? (FIELD.y1 - y) / dy : Infinity;
            const landed = floor < best || !target;
            if (landed) best = Math.min(floor, 2000);
            // 這一段路上碰到的怪
            state.monsters.forEach((m, i) => {
                if (hp[i] <= 0) return;
                const along = Art.clamp((m.x - x) * dx + (m.y - y) * dy, 0, best);
                const hit = Math.hypot(m.x - x - dx * along, m.y - y - dy * along) < HIT;
                if (hit && !inBody[i]) { hp[i]--; events.push({ d: total + along, kind: 'hit', i, left: hp[i] }); }
                // 轉彎時仍在怪物身上，不重複計算
                inBody[i] = hit && Math.hypot(m.x - x - dx * best, m.y - y - dy * best) < HIT;
            });
            x += dx * best; y += dy * best; total += best;
            path.push([x, y]);
            if (landed || bounce >= limit) break;
            const [ax, ay, bx, by] = target.seg, len = Math.hypot(bx - ax, by - ay);
            const nx = (by - ay) / len, ny = -(bx - ax) / len, dot = dx * nx + dy * ny;
            dx -= 2 * dot * nx; dy -= 2 * dot * ny;
            events.push({ d: total, kind: 'bounce', x, y, wall: target.index });
            if (last && target.index != null) {
                walls.splice(walls.indexOf(target), 1);
                events.push({ d: total, kind: 'blast', wall: target.index, seg: target.seg });
                state.monsters.forEach((m, i) => {
                    if (hp[i] > 0 && near(m.x, m.y, target.seg) < BLAST) { hp[i] = 0; events.push({ d: total, kind: 'hit', i, left: 0 }); }
                });
            }
        }
        events.sort((a, b) => a.d - b.d);
        return { path, events, length: total, hp };
    }

    // 軌跡變成牆；太靠近發射台的部分去掉，免得下一發射不出去
    function harden(path) {
        const out = [];
        for (let i = 1; i < path.length; i++) {
            const [ax, ay] = path[i - 1], [bx, by] = path[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 6);
            let from = null;
            for (let k = 0; k <= n; k++) {
                const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n;
                const ok = Math.hypot(x - LAUNCH.x, y - LAUNCH.y) > CLEAR && y < FIELD.y1 - 20;
                if (ok && !from) from = [x, y];
                if (from && (!ok || k === n)) { if (Math.hypot(x - from[0], y - from[1]) > 24) out.push([...from, x, y]); from = null; }
            }
        }
        return out;
    }

    // 打完一發之後的狀態
    function after(state, shot) {
        return {
            blocks: state.blocks,
            shots: state.shots - 1,
            walls: [...state.walls, ...harden(shot.path)],
            monsters: state.monsters.map((m, i) => ({ ...m, hp: shot.hp[i], ...(m.x2 != null ? { x: m.x2, x2: m.x } : {}) })).filter(m => m.hp > 0),
        };
    }
    return { FIELD, LAUNCH, BLAST, build, fly, after };
})();
// 種子依難度排列，由 tools/meteor-levels.js 產生
const METEOR_LEVELS = [[1, 0], [2, 1], [4, 2], [8, 3], [9, 4], [16, 5], [24, 6], [37, 7], [38, 8], [95, 9], [98, 10], [99, 11], [277, 12], [294, 13], [318, 14], [320, 15], [326, 16], [351, 17], [353, 18], [356, 19], [357, 20], [361, 21], [364, 22], [369, 23], [372, 24], [374, 25], [375, 26], [377, 27], [380, 28], [381, 29]];

if (typeof Arcade !== 'undefined') Arcade.add({
    id: 'meteor', name: '流星築牆', stall: '射星星攤', who: 'girl', color: '#4f7cff', unit: '關',
    rule: '三發流星打掉所有小怪。飛過的軌跡會變成牆，下一發可以靠它反彈，最後一發還能把牆引爆。',
    keys: '左右鍵瞄準、空白鍵發射',
    icon(c) {
        Art.round(c, 6, 6, 84, 84, 14, '#1b1f52');
        c.lineCap = 'round'; c.strokeStyle = '#7fd4ff'; c.lineWidth = 7;
        c.beginPath(); c.moveTo(22, 78); c.lineTo(46, 22); c.stroke();
        c.strokeStyle = '#ffd166'; c.lineWidth = 4; c.beginPath(); c.moveTo(72, 80); c.lineTo(40, 48); c.lineTo(66, 28); c.stroke();
        Art.star(c, 68, 27, 14, '#ffd166', 0.2);
    },
    start(g) {
        const { FIELD, LAUNCH } = MeteorSim, SPEED = 640;
        const [seed, tier] = METEOR_LEVELS[(g.level - 1) % METEOR_LEVELS.length];
        let state = MeteorSim.build(seed, tier);
        let angle = -Math.PI / 2 + 0.25, aiming = false, turn = 0;
        let shot = null, gone = 0, next = 0, combo = 0, wait = 0, t = 0;
        let alive = state.monsters.map(m => ({ ...m, wob: m.x }));
        let shownWalls = [], flash = [], keyTurn = 0;
        const COLORS = ['#ff8fa8', '#8fe3b0', '#ffc46b', '#c39bff'];

        const setAim = (x, y) => { angle = Art.clamp(Math.atan2(Math.min(y, LAUNCH.y - 12) - LAUNCH.y, x - LAUNCH.x), -Math.PI + 0.1, -0.1); };
        function fire() {
            if (shot || wait > 0 || !state.shots) return;
            shot = MeteorSim.fly(state, angle);
            gone = 0; next = 0; combo = 0;
            g.sfx('swish'); g.tone(880, 0.3, { type: 'sine', slide: 300, vol: 0.2 });
        }
        function onEvent(e) {
            if (e.kind === 'bounce') { g.tone(500 + next * 60, 0.08, { vol: 0.2 }); g.burst(e.x, e.y, ['#cfe8ff'], 5, 90); }
            if (e.kind === 'blast') {
                flash.push({ seg: e.seg, age: 0 });
                shownWalls[e.wall] = null;
                g.sfx('boom'); g.shake(9);
                for (let k = 0; k <= 6; k++) g.burst(e.seg[0] + (e.seg[2] - e.seg[0]) * k / 6, e.seg[1] + (e.seg[3] - e.seg[1]) * k / 6, ['#ffd166', '#ff8a4c', '#fff'], 7, 170);
            }
            if (e.kind === 'hit') {
                const m = alive[e.i];
                m.hp = e.left;
                if (e.left > 0) { g.sfx('tap'); g.float('破殼', m.x, m.y - 26, '#fff', 16); return; }
                combo++;
                g.tone(520 * 1.12 ** combo, 0.14); g.burst(m.x, m.y, [COLORS[e.i % 4], '#fff'], 16);
                if (combo > 1) g.float(`${combo} 連擊`, m.x, m.y - 24, '#ffd166', 16 + combo * 3);
            }
        }
        function settle() {
            state = MeteorSim.after(state, shot);
            alive = state.monsters.map(m => ({ ...m, from: m.x2 ?? m.x }));
            turn = 1;
            shownWalls = state.walls.map(seg => seg);
            shot = null;
            if (!alive.length) {
                g.sfx('win');
                const used = 3 - state.shots;
                g.end({ score: g.level, next: true, title: ['一發清場！', '兩發清場！', '全部打掉了！'][used - 1], line: used < 3 ? '軌跡算得真準，好厲害！' : '最後一發漂亮！下一關更有趣喔。' });
            } else if (!state.shots) {
                g.sfx('lose');
                g.end({ score: null, text: `剩 ${alive.length} 隻`, title: '差一點點！', line: '第一發先想好牆要蓋在哪裡，再順便打怪。' });
            } else wait = 0.35;
        }
        return {
            hud: () => `第 ${g.level} 關`,
            update(dt) {
                t += dt;
                wait = Math.max(0, wait - dt);
                turn = Math.max(0, turn - dt * 3);
                flash.forEach(f => { f.age += dt; });
                flash = flash.filter(f => f.age < 0.35);
                if (keyTurn) angle = Art.clamp(angle + keyTurn * dt * 0.9, -Math.PI + 0.1, -0.1);
                if (!shot) return;
                gone = Math.min(gone + SPEED * dt, shot.length);
                while (next < shot.events.length && shot.events[next].d <= gone) onEvent(shot.events[next++]);
                if (gone >= shot.length) settle();
            },
            down(x, y) { aiming = true; setAim(x, y); },
            move(x, y) { if (!shot) setAim(x, y); },
            up(x, y) { if (aiming) { aiming = false; if (y < LAUNCH.y + 20) { setAim(x, y); fire(); } } },
            key(name, isDown) {
                if (name === 'left' || name === 'right') keyTurn = isDown ? (name === 'left' ? -1 : 1) : 0;
                if ((name === 'space' || name === 'up') && isDown) fire();
            },
            get state() { return state; }, fireAt(a) { angle = a; fire(); },
            draw(c) {
                Art.sky(c, '#141a4a', '#3b2a72');
                Art.stars(c, 70, g.level);
                // 遠山和屋頂
                c.fillStyle = '#231c52';
                c.beginPath(); c.moveTo(0, 600); c.lineTo(0, 500); c.quadraticCurveTo(80, 455, 160, 505); c.quadraticCurveTo(260, 440, 360, 495); c.lineTo(360, 600); c.fill();
                c.strokeStyle = '#8f9bff55'; c.lineWidth = 3;
                c.beginPath(); c.moveTo(FIELD.x0 - 5, 600); c.lineTo(FIELD.x0 - 5, FIELD.y0 - 5); c.lineTo(FIELD.x1 + 5, FIELD.y0 - 5); c.lineTo(FIELD.x1 + 5, 600); c.stroke();

                const last = state.shots === 1;
                // 牆
                c.lineCap = 'round';
                for (const seg of shownWalls) {
                    if (!seg) continue;
                    for (const [w, color] of [[11, last ? '#ff8a4c55' : '#6fd0ff44'], [5, last ? '#ffb27a' : '#8fdcff'], [2, '#fff']]) {
                        c.strokeStyle = color; c.lineWidth = w;
                        c.beginPath(); c.moveTo(seg[0], seg[1]); c.lineTo(seg[2], seg[3]); c.stroke();
                    }
                }
                flash.forEach(f => {
                    c.globalAlpha = 1 - f.age / 0.35; c.strokeStyle = '#ffdf9a'; c.lineWidth = MeteorSim.BLAST * 2 * Math.min(1, f.age * 8);
                    c.beginPath(); c.moveTo(f.seg[0], f.seg[1]); c.lineTo(f.seg[2], f.seg[3]); c.stroke(); c.globalAlpha = 1;
                });
                state.blocks.forEach(b => { Art.round(c, b.x, b.y + 4, b.w, b.h, 7, '#0d0f2e'); Art.round(c, b.x, b.y, b.w, b.h, 7, '#7c78b8'); Art.round(c, b.x + 5, b.y + 4, b.w - 10, 4, 2, '#a9a5de'); });

                // 怪物
                alive.forEach((m, i) => {
                    if (m.hp <= 0) return;
                    const ease = turn * turn * (3 - 2 * turn);
                    const x = m.x2 != null && turn ? m.x + (m.x2 - m.x) * ease : m.x, y = m.y + Math.sin(t * 3 + i) * 2;
                    if (m.x2 != null) {
                        c.setLineDash([3, 6]); c.strokeStyle = '#ffffff66'; c.lineWidth = 2;
                        c.beginPath(); c.moveTo(m.x, m.y); c.lineTo(m.x2, m.y); c.stroke();
                        c.beginPath(); c.arc(m.x2, m.y, 15, 0, 7); c.stroke(); c.setLineDash([]);
                    }
                    const color = COLORS[i % 4];
                    c.fillStyle = color;
                    c.beginPath();
                    c.arc(x, y - 2, 17, Math.PI, 0);
                    for (let k = 0; k < 3; k++) c.quadraticCurveTo(x + 17 - k * 11.4 - 2, y + 20, x + 17 - (k + 1) * 11.4, y + 12);
                    c.closePath(); c.fill();
                    c.beginPath(); c.moveTo(x - 9, y - 16); c.lineTo(x - 13, y - 26); c.lineTo(x - 2, y - 18); c.moveTo(x + 9, y - 16); c.lineTo(x + 13, y - 26); c.lineTo(x + 2, y - 18); c.fill();
                    Art.catFace(c, x, y - 1, 14, shot ? 'shock' : 'calm', '#2a1a4a', '#ffffff88');
                    if (m.hp > 1) { c.strokeStyle = '#e9f3ff'; c.lineWidth = 4; c.beginPath(); c.arc(x, y - 2, 23, 0, 7); c.stroke(); }
                });

                // 瞄準線：只預告到第一次反彈後一小段
                if (!shot && state.shots && wait <= 0) {
                    const plan = MeteorSim.fly(state, angle, 1).path;
                    c.fillStyle = '#ffe7a8';
                    let left = 0;
                    const first = Math.hypot(plan[1][0] - plan[0][0], plan[1][1] - plan[0][1]);
                    for (let d = 34; d < first + 70; d += 15) {
                        let rest = d, k = 1;
                        while (k < plan.length - 1 && rest > Math.hypot(plan[k][0] - plan[k - 1][0], plan[k][1] - plan[k - 1][1])) { rest -= Math.hypot(plan[k][0] - plan[k - 1][0], plan[k][1] - plan[k - 1][1]); k++; }
                        const len = Math.hypot(plan[k][0] - plan[k - 1][0], plan[k][1] - plan[k - 1][1]);
                        if (rest > len) break;
                        left++;
                        c.globalAlpha = Math.max(0.25, 1 - left * 0.02);
                        c.beginPath(); c.arc(plan[k - 1][0] + (plan[k][0] - plan[k - 1][0]) * rest / len, plan[k - 1][1] + (plan[k][1] - plan[k - 1][1]) * rest / len, 2.4, 0, 7); c.fill();
                    }
                    c.globalAlpha = 1;
                }
                // 流星和尾巴
                if (shot) {
                    let rest = gone;
                    c.strokeStyle = last ? '#ffb27a' : '#ffe7a8'; c.lineWidth = 5; c.lineJoin = 'round';
                    c.beginPath(); c.moveTo(...shot.path[0]);
                    let hx = LAUNCH.x, hy = LAUNCH.y;
                    for (let k = 1; k < shot.path.length && rest > 0; k++) {
                        const [ax, ay] = shot.path[k - 1], [bx, by] = shot.path[k], len = Math.hypot(bx - ax, by - ay) || 1, u = Math.min(1, rest / len);
                        hx = ax + (bx - ax) * u; hy = ay + (by - ay) * u;
                        c.lineTo(hx, hy);
                        rest -= len;
                    }
                    c.stroke();
                    Art.star(c, hx, hy, 19, '#ffffff55', t * 9); Art.star(c, hx, hy, 14, last ? '#ff8a4c' : '#ffd166', t * 9);
                }
                // 發射台
                Art.round(c, 0, 560, 360, 60, 0, '#d9485a');
                for (let x = 0; x < 360; x += 40) Art.round(c, x, 560, 20, 60, 0, '#fff3dc');
                Art.round(c, 0, 556, 360, 7, 0, '#7a2338');
                c.save(); c.translate(LAUNCH.x, LAUNCH.y); c.rotate(angle + Math.PI / 2);
                Art.round(c, -11, -30, 22, 38, 8, '#ffd98a', '#5a2d3a', 3); c.restore();
                Art.circle(c, LAUNCH.x, LAUNCH.y + 8, 21, '#5a2d3a'); Art.star(c, LAUNCH.x, LAUNCH.y + 8, 12, '#ffd98a');
                for (let i = 0; i < 3; i++) Art.star(c, 32 + i * 28, 580, 11, i < state.shots - (shot ? 1 : 0) ? '#ffb000' : '#0003');
                if (last && !shot) Art.text(c, '最後一發：碰到牆會引爆', 348, 581, 14, '#5a2338', { align: 'right', bold: true, stroke: '#fff3dc' });
                else if (!shot && state.shots === 3 && g.level === 1) Art.text(c, '指向想打的方向，放開發射', 348, 581, 14, '#5a2338', { align: 'right', bold: true, stroke: '#fff3dc' });
            },
        };


    },
});
