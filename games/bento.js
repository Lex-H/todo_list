// === 麻糬塞便當 ===
// 把軟貓一隻隻放進便當盒，隨時可以蓋蓋子。每多一隻分數加倍；壓太大力會噴貓，整盒歸零。
// 每隻貓是一圈有面積的點（位置約束），擠在一起時會真的變形。
const BentoSim = (() => {
    const BOX = { x0: 78, x1: 282, rim: 350, floor: 512 };
    const N = 14, SUB = 2, ITER = 4, G = 900;
    const KINDS = {
        white: { name: '白麻糬', r: 34, color: '#fff6e6' },
        orange: { name: '大橘', r: 43, color: '#ffb566' },
        gray: { name: '愛睡灰', r: 36, color: '#b9bfd0', note: '睡著會變小' },
        black: { name: '怕生黑', r: 32, color: '#5b5470', note: '兩隻黑貓碰到會氣膨' },
    };
    const area = p => { let a = 0; for (let i = 0; i < N; i++) { const j = (i + 1) % N; a += p[i].x * p[j].y - p[j].x * p[i].y; } return a / 2; };

    function cat(kind, x, y) {
        const { r } = KINDS[kind];
        const pts = Array.from({ length: N }, (_, i) => {
            const a = i / N * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
            return { x: px, y: py, ox: px, oy: py };
        });
        const rest = area(pts);
        return { kind, r, pts, rest, base: rest, grow: 1, edge: 2 * r * Math.sin(Math.PI / N), age: 0, landed: 0, squash: 0, touch: new Set(), x, y, out: false };
    }

    function measure(b) {
        let x = 0, y = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (const p of b.pts) { x += p.x; y += p.y; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
        Object.assign(b, { x: x / N, y: y / N, x0, x1, y0, y1 });
    }

    // a 的點跑進 b 裡面時，推回最近的邊
    function collide(a, b) {
        if (a.x0 > b.x1 || b.x0 > a.x1 || a.y0 > b.y1 || b.y0 > a.y1) return;
        for (const p of a.pts) {
            if (p.x < b.x0 || p.x > b.x1 || p.y < b.y0 || p.y > b.y1) continue;
            let inside = false, best = 1e9, bi = 0, bu = 0, bx = 0, by = 0;
            for (let i = 0, j = N - 1; i < N; j = i++) {
                const s = b.pts[j], e = b.pts[i];
                if ((e.y > p.y) !== (s.y > p.y) && p.x < (s.x - e.x) * (p.y - e.y) / (s.y - e.y) + e.x) inside = !inside;
                const ex = e.x - s.x, ey = e.y - s.y;
                const u = Math.max(0, Math.min(1, ((p.x - s.x) * ex + (p.y - s.y) * ey) / (ex * ex + ey * ey || 1)));
                const dx = s.x + ex * u - p.x, dy = s.y + ey * u - p.y, d = dx * dx + dy * dy;
                if (d < best) { best = d; bi = i; bu = u; bx = dx; by = dy; }
            }
            if (!inside) continue;
            a.touch.add(b); b.touch.add(a);
            p.x += bx * 0.5; p.y += by * 0.5;
            const e = b.pts[bi], s = b.pts[(bi + N - 1) % N];
            s.x -= bx * 0.5 * (1 - bu); s.y -= by * 0.5 * (1 - bu);
            e.x -= bx * 0.5 * bu; e.y -= by * 0.5 * bu;
            // 摩擦：慢慢停下來
            p.ox += (p.x - p.ox) * 0.06; p.oy += (p.y - p.oy) * 0.06;
        }
    }

    // world = { cats, lid: null | y }
    function step(world, dt) {
        const h = dt / SUB;
        for (const b of world.cats) b.touch.clear();
        for (let s = 0; s < SUB; s++) {
            for (const b of world.cats) {
                for (const p of b.pts) {
                    const vx = (p.x - p.ox) * 0.992, vy = (p.y - p.oy) * 0.992;
                    p.ox = p.x; p.oy = p.y;
                    p.x += vx; p.y += vy + G * h * h;
                }
            }
            for (let it = 0; it < ITER; it++) {
                for (const b of world.cats) {
                    const edge = b.edge * Math.sqrt(b.grow);
                    for (let i = 0; i < N; i++) {
                        const p = b.pts[i], q = b.pts[(i + 1) % N];
                        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, k = (d - edge) / d * 0.5 * (d > edge ? 0.55 : 0.25);
                        p.x += dx * k; p.y += dy * k; q.x -= dx * k; q.y -= dy * k;
                    }
                    const now = area(b.pts), want = b.rest * b.grow, push = (want - now) / (N * b.edge) * 0.55;
                    for (let i = 0; i < N; i++) {
                        const a = b.pts[(i + N - 1) % N], q = b.pts[(i + 1) % N];
                        const nx = q.y - a.y, ny = a.x - q.x, d = Math.hypot(nx, ny) || 1;
                        b.pts[i].x += nx / d * push; b.pts[i].y += ny / d * push;
                    }
                    measure(b);
                }
                for (let i = 0; i < world.cats.length; i++) for (let j = 0; j < i; j++) { collide(world.cats[i], world.cats[j]); collide(world.cats[j], world.cats[i]); }
                for (const b of world.cats) if (!b.out) bound(b, world.lid);
            }
        }
        for (const b of world.cats) {
            measure(b);
            b.age += dt;
            if (b.y1 > BOX.floor - 3 || b.touch.size) b.landed += dt;
            b.squash += (Math.max(0, 1 - area(b.pts) / (b.rest * b.grow)) - b.squash) * 0.2;
            if (b.kind === 'gray' && b.landed > 1.2) b.grow = Math.max(0.68, b.grow - dt * 0.25);
            if (b.kind === 'black') {
                b.mad = [...b.touch].some(o => o.kind === 'black');
                if (b.mad) b.grow = Math.min(1.5, b.grow + dt * 0.8);
            }
        }
    }
    function bound(b, lid) {
        for (const p of b.pts) {
            if (p.y > BOX.floor) { p.y = BOX.floor; p.ox += (p.x - p.ox) * 0.5; }
            // 盒壁；蓋蓋子時蓋子的側邊也會擋著
            const walled = lid != null || p.y > BOX.rim;
            if (walled) { if (p.x < BOX.x0) p.x = BOX.x0; if (p.x > BOX.x1) p.x = BOX.x1; }
            if (lid != null && p.y < lid) { p.y = lid; p.ox += (p.x - p.ox) * 0.3; }
        }
        // 從盒口外側滑下去的貓
        if (lid == null && b.y > BOX.rim - 10 && (b.x < BOX.x0 - 6 || b.x > BOX.x1 + 6)) b.out = true;
    }
    const pressure = world => { const s = world.cats.filter(b => !b.out).map(b => b.squash).sort((a, b) => b - a); return s.length ? (s[0] + (s[1] ?? s[0])) / 2 : 0; };
    const top = world => Math.min(BOX.floor, ...world.cats.filter(b => !b.out).map(b => b.y0));
    return { BOX, KINDS, N, cat, step, area, pressure, top };
})();

if (typeof Arcade !== 'undefined') Arcade.add({
    id: 'bento', name: '麻糬塞便當', stall: '麻糬便當攤', who: 'cat', color: '#ff6b57',
    rule: '把軟貓丟進便當盒，每多一隻分數加倍。隨時可以蓋蓋子，但壓太大力會噴貓，整盒歸零。',
    keys: '左右鍵移動、空白鍵丟貓、向下鍵蓋蓋子',
    icon(c) {
        Art.round(c, 8, 40, 80, 46, 10, '#c4413c', '#4a2530', 3);
        Art.cat(c, 32, 46, 18, '#fff6e6', 'happy'); Art.cat(c, 64, 48, 19, '#ffb566', 'calm');
        Art.round(c, 8, 62, 80, 24, 8, '#d9534a', '#4a2530', 3);
        Art.round(c, 6, 8, 84, 11, 5, '#c4413c', '#4a2530', 3);
    },
    start(g) {
        const { BOX, KINDS } = BentoSim, BUTTON = { x: 96, y: 540, w: 168, h: 50 };
        const LIMIT = 0.2, TIME = 9;
        const world = { cats: [], lid: null };
        let hand = 180, cool = 0, mode = 'drop', holding = false, timer = TIME, stress = 0, steer = 0, t = 0, over = 0, popped = null, lidFrom = 0, pressBtn = false;
        const bag = [];
        const draw1 = () => { if (!bag.length) bag.push(...Art.shuffle(['white', 'white', 'orange', 'gray', 'black', 'white', 'black', 'orange'])); return bag.pop(); };
        let current = 'white', next = draw1();
        const inBox = () => world.cats.filter(b => !b.out);
        const worth = n => (n ? 10 * 2 ** (n - 1) : 0);
        const clampHand = x => Art.clamp(x, BOX.x0 + KINDS[current].r, BOX.x1 - KINDS[current].r);

        function drop() {
            if (mode !== 'drop' || cool > 0) return;
            const y = Math.min(150, BentoSim.top(world) - 60);
            world.cats.push(BentoSim.cat(current, clampHand(hand), Math.max(-20, y)));
            current = next; next = draw1(); cool = 0.65;
            g.sfx('pop');
        }
        function startLid() {
            if (mode !== 'drop' || inBox().length < 1) return;
            mode = 'lid'; holding = false;
            world.lid = lidFrom = Math.min(BOX.rim - 60, BentoSim.top(world) - 24);
            g.sfx('swish');
        }
        function burst() {
            mode = 'over'; over = 1.3;
            const list = inBox().sort((a, b) => b.squash - a.squash);
            popped = list[0];
            world.lid = null;
            list.forEach((b, i) => {
                b.out = true;
                b.pts.forEach(p => { p.ox = p.x - (i ? (b.x - 180) * 0.012 : 0.6); p.oy = p.y + (i ? 5 + Math.random() * 5 : 13); });
            });
            g.sfx('boom'); g.sfx('meow'); g.shake(14);
            g.burst(180, BOX.rim, ['#fff6e6', '#ffb566', '#ff8fa8'], 40, 320);
        }
        function closed() {
            mode = 'done';
            const n = inBox().length;
            world.lid = BOX.rim;
            g.sfx('win'); g.shake(5); g.burst(180, BOX.rim, ['#ffd166', '#fff', '#ff8fa8'], 34, 240);
            g.end({ score: worth(n), title: `${n} 隻，蓋好了！`, line: n < 4 ? '還很空喵，下次再多塞幾隻。' : n < 7 ? '塞得剛剛好，是專業的便當喵。' : '這是便當，還是貓山喵？太厲害了！' });
        }
        return {
            hud: () => (mode === 'over' ? '噴貓了！' : `${inBox().length} 隻 ${worth(inBox().length)}`),
            world, startLid, drop, get mode() { return mode; }, get stress() { return stress; }, set hand(v) { hand = v; }, set holding(v) { holding = v; },
            update(dt) {
                t += dt;
                cool = Math.max(0, cool - dt);
                if (steer) hand = clampHand(hand + steer * 240 * dt);
                if (mode === 'lid') {
                    timer -= dt;
                    const p = BentoSim.pressure(world);
                    // 貓越擠，蓋子越難往下
                    world.lid += holding ? Math.max(6, 62 * (1 - p / LIMIT * 0.8)) * dt : -(p > 0.05 ? 26 : 0) * dt;
                    world.lid = Math.max(lidFrom - 10, Math.min(BOX.rim, world.lid));
                    stress = Art.clamp(p / LIMIT, 0, 1);
                    if (p > LIMIT) return burst();
                    if (world.lid >= BOX.rim) return closed();
                    if (timer <= 0) {
                        mode = 'done'; g.sfx('lose');
                        return g.end({ score: null, text: '蓋不起來', title: '時間到喵', line: '貓太多了，蓋子關不上。這盒不算分喵。' });
                    }
                }
                BentoSim.step(world, dt);
                const lost = world.cats.filter(b => b.out && b.y0 > 640);
                if (lost.length && mode !== 'over') { g.sfx('meow'); g.float('溜走了一隻', 180, 250, '#fff', 20); }
                world.cats = world.cats.filter(b => b.y0 <= 640);
                if (mode === 'over') {
                    over -= dt;
                    if (over <= 0) { mode = 'done'; g.end({ score: null, text: '0 分', title: '噴貓了！', line: '壓的時候看壓力條，快紅了就先放手，讓貓喬一下位置喵。' }); }
                }
            },
            down(x, y) {
                if (mode === 'lid') { holding = true; return; }
                pressBtn = Art.inside(x, y, BUTTON);
                if (!pressBtn) hand = clampHand(x);
            },
            move(x, y, pressed) { if (mode === 'drop' && !pressBtn && (pressed || y < BUTTON.y)) hand = clampHand(x); },
            up(x, y) {
                if (mode === 'lid') { holding = false; return; }
                if (pressBtn) { pressBtn = false; if (Art.inside(x, y, BUTTON)) startLid(); return; }
                hand = clampHand(x); drop();
            },
            pause() { holding = false; },
            key(name, isDown) {
                if (name === 'left' || name === 'right') steer = isDown ? (name === 'left' ? -1 : 1) : 0;
                if (name === 'space' && isDown && mode === 'drop') drop();
                else if (name === 'down' || name === 'space') { if (mode === 'lid') holding = isDown; else if (isDown && name === 'down') startLid(); }
            },
            draw(c) {
                Art.sky(c, '#ffd9a0', '#ff9f7a');
                // 攤子背景：木牆和布簾
                for (let x = 0; x < 360; x += 45) { c.fillStyle = x / 45 % 2 ? '#f7b98a' : '#f3ad7c'; c.fillRect(x, 0, 45, 600); }
                Art.round(c, 0, 516, 360, 90, 0, '#8a4b3c'); Art.round(c, 0, 512, 360, 9, 0, '#b06a50');
                c.fillStyle = '#c4413c'; c.fillRect(0, 0, 360, 26);
                for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(i * 60, 24); c.lineTo(i * 60 + 58, 24); c.lineTo(i * 60 + 56, 52); c.quadraticCurveTo(i * 60 + 29, 60, i * 60 + 2, 52); c.fill(); }
                ['麻', '糬', '便', '當', '好', '吃'].forEach((ch, i) => Art.text(c, ch, i * 60 + 29, 36, 22, '#fff3dc', { bold: true }));

                // 便當盒後壁
                Art.round(c, BOX.x0 - 12, BOX.rim - 4, BOX.x1 - BOX.x0 + 24, BOX.floor - BOX.rim + 18, 16, '#7d2430');
                Art.round(c, BOX.x0, BOX.rim, BOX.x1 - BOX.x0, BOX.floor - BOX.rim, 10, '#3c1a26');
                Art.round(c, BOX.x0 + 6, BOX.floor - 8, BOX.x1 - BOX.x0 - 12, 8, 4, '#5f8f4e');

                if (mode === 'drop') {
                    const x = clampHand(hand), k = KINDS[current], y = Math.min(150, BentoSim.top(world) - 60);
                    c.setLineDash([4, 8]); c.strokeStyle = '#8a4b3c88'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y + k.r); c.lineTo(x, BOX.floor); c.stroke(); c.setLineDash([]);
                    if (cool < 0.35) Art.cat(c, x, y + Math.sin(t * 4) * 3, k.r, k.color, 'calm', current === 'black' ? '#a07aa0' : undefined);
                }
                for (const b of world.cats) blob(c, b);

                // 盒子前緣
                c.strokeStyle = '#c4413c'; c.lineWidth = 11; c.lineJoin = 'round';
                c.beginPath(); c.moveTo(BOX.x0 - 6, BOX.rim); c.lineTo(BOX.x0 - 6, BOX.floor + 7); c.lineTo(BOX.x1 + 6, BOX.floor + 7); c.lineTo(BOX.x1 + 6, BOX.rim); c.stroke();

                if (world.lid != null) {
                    const y = world.lid, jit = mode === 'lid' && stress > 0.7 ? Math.sin(t * 70) * 2 : 0;
                    Art.round(c, BOX.x0 - 16, y - 20 + jit, BOX.x1 - BOX.x0 + 32, 22, 9, '#d9534a', '#7d2430', 3);
                    Art.round(c, 150, y - 32 + jit, 60, 14, 7, '#ffd98a', '#7d2430', 3);
                }
                if (mode === 'drop') {
                    const ready = inBox().length > 0;
                    Art.round(c, BUTTON.x, BUTTON.y + 4, BUTTON.w, BUTTON.h, 14, '#4a2530');
                    Art.round(c, BUTTON.x, BUTTON.y + (pressBtn ? 3 : 0), BUTTON.w, BUTTON.h, 14, ready ? '#ffd166' : '#b98a72');
                    Art.text(c, '蓋蓋子', 180, BUTTON.y + 26 + (pressBtn ? 3 : 0), 22, '#4a2530', { bold: true });
                    Art.text(c, '下一隻', 316, 546, 13, '#fff3dc');
                    Art.cat(c, 316, 576, 15, KINDS[next].color, 'calm');
                    if (KINDS[current].note) Art.text(c, `${KINDS[current].name}：${KINDS[current].note}`, 180, 78, 15, '#6b2c33', { bold: true });
                    if (!world.cats.length) Art.text(c, '放開就會丟下去', 180, 236, 17, '#8a3b34', { bold: true });
                } else if (mode === 'lid') {
                    Art.round(c, 40, 552, 280, 20, 10, '#4a2530');
                    Art.round(c, 43, 555, Math.max(14, 274 * stress), 14, 7, stress > 0.8 ? '#ff4d4d' : stress > 0.5 ? '#ffb545' : '#8fd17a');
                    Art.text(c, holding ? '壓……' : '按住往下壓，快紅了就放手', 180, 588, 15, '#fff3dc', { bold: true });
                    Art.text(c, Math.ceil(timer), 180, 92, 34, '#8a2b2b', { bold: true, stroke: '#fff3dc' });
                }
                if (popped && mode === 'over') Art.text(c, '噴！', 180, 200, 64, '#ff4d4d', { bold: true, stroke: '#fff' });
            },
        };
        function blob(c, b) {
            const { color } = KINDS[b.kind], ink = '#4a3540', p = b.pts, n = p.length;
            // 耳朵：找最上面的兩側
            const s = Math.sqrt(b.grow) * b.r, wide = (b.x1 - b.x0) / 2;
            c.lineWidth = 2.6; c.strokeStyle = ink; c.lineJoin = 'round';
            for (const side of [-1, 1]) {
                let best = p[0], score = -1e9;
                for (const q of p) { const v = side * (q.x - b.x) / wide * 0.75 - (q.y - b.y) / s; if (v > score) { score = v; best = q; } }
                const ex = best.x, ey = best.y;
                c.beginPath(); c.moveTo(ex - side * s * 0.42, ey + s * 0.02); c.lineTo(ex + side * s * 0.14, ey - s * 0.42); c.lineTo(ex + side * s * 0.24, ey + s * 0.25); c.closePath();
                c.fillStyle = color; c.fill(); c.stroke();
                c.beginPath(); c.moveTo(ex - side * s * 0.18, ey); c.lineTo(ex + side * s * 0.08, ey - s * 0.24); c.lineTo(ex + side * s * 0.12, ey + s * 0.1); c.closePath();
                c.fillStyle = b.kind === 'black' ? '#a07aa0' : '#f7b7b2'; c.fill();
            }
            c.beginPath();
            c.moveTo((p[n - 1].x + p[0].x) / 2, (p[n - 1].y + p[0].y) / 2);
            for (let i = 0; i < n; i++) { const q = p[(i + 1) % n]; c.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + q.x) / 2, (p[i].y + q.y) / 2); }
            c.closePath(); c.fillStyle = color; c.fill(); c.stroke();
            const mood = b.out || b.squash > 0.13 ? 'shock' : b.mad ? 'angry' : b.kind === 'gray' && b.landed > 1.2 ? 'sleep' : b.landed > 0.3 && b.squash < 0.04 ? 'happy' : 'calm';
            c.save();
            c.translate(b.x, b.y);
            const tall = (b.y1 - b.y0) / 2;
            c.scale(Art.clamp(wide / s, 0.6, 1.5), Art.clamp(tall / s, 0.55, 1.4));
            Art.catFace(c, 0, 0, s * 0.72, mood, b.kind === 'black' ? '#1d1626' : ink, b.kind === 'black' ? '#d78fae' : '#f7a8a8');
            c.restore();
        }
    },
});
