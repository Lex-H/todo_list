// === 浮空魔法學院：場景、走路、九種怪事 ===
(() => {
    const $ = id => document.getElementById(id);
    const T0 = performance.now();                                 // 引擎下載並解析完的時間
    const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const iso = Art.iso, DPR = Math.min(2, window.devicePixelRatio || 1);
    const rand = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];

    // --- 資料 ---
    const SPELLS = {
        water: { name: '澆水術', note: '萬物都渴', color: '#2f7fa8', tint: 0x9fe0ff, icon: '<path d="M15 3c5 7 8 11 8 15a8 8 0 0 1-16 0c0-4 3-8 8-15z" fill="#bfe9ff"/>' },
        float: { name: '飄浮術', note: '重量請假', color: '#7a5a86', tint: 0xf0c8ff, icon: '<path d="M4 24c4-3 7 3 11 0s7 3 11 0" stroke="#f0dcff" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M15 4l7 8h-4v7h-6v-7H8z" fill="#f0dcff"/>' },
        light: { name: '點燈術', note: '天黑免驚', color: '#b9722a', tint: 0xffdf8a, icon: '<path d="M15 2l3 9 9 3-9 3-3 10-3-10-9-3 9-3z" fill="#ffe79a"/>' },
    };
    // at 是中心，stand 是施法時站的位置，hit 是點擊範圍（以中心為原點）
    const PLACES = {
        hall: { name: '主校舍', at: [-1.6, -1.7], stand: [0.05, -0.05], hit: [-120, -330, 120, 60], look: -120, size: Art.HALL },
        library: { name: '圖書館', at: [-1.6, 1.95], stand: [0.05, 2.05], hit: [-125, -155, 125, 65], look: -40, size: Art.LIB },
        garden: { name: '溫室花園', at: [1.95, -1.7], stand: [1.75, 0.0], hit: [-92, -160, 92, 48], look: -45, size: Art.GREEN },
    };
    const ODD = {
        'water.hall': ['鐘樓變噴水池', '鐘樓以為自己是噴水池。全校提早下課，因為大家都在洗頭。'],
        'water.library': ['書架發芽', '圖書館發芽了。《植物圖鑑》自己長出第二集，還催作者交稿。'],
        'water.garden': ['向日葵長過頭', '向日葵喝太多，長得比溫室還高，正低頭數星瞳帽子上有幾顆星。'],
        'float.hall': ['校舍飄走了', '校舍飄起來了。這節改上高空課，遲到的同學請用跳的。'],
        'float.library': ['書本集體散步', '書說它們關太久，要出來放風。其中一本趁機逾期。'],
        'float.garden': ['南瓜氣球', '南瓜以為自己是氣球。有一顆已經飛去風之島報到。'],
        'light.hall': ['教室開派對', '每間教室都搶著選燈光顏色，吵到最後，乾脆開起派對。'],
        'light.library': ['星座逃出書本', '星座從書裡跑出來了。圖書館要閉館，星星說再五分鐘。'],
        'light.garden': ['花朵值夜班', '花全部變成路燈，螢火蟲跑來應徵，自備燈泡。'],
    };
    const KEY = 'starwish-academy-trial';
    let found = new Set(), muted = false;
    try { const s = JSON.parse(localStorage.getItem(KEY)) || {}; found = new Set((s.found || []).filter(k => ODD[k])); muted = !!s.muted; } catch { /* 沒有紀錄就從頭開始 */ }
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ found: [...found], muted })); } catch { /* 無痕模式存不了，不影響玩 */ } };

    // --- 音效 ---
    let audio;
    function note(freq, at = 0, len = 0.2, type = 'sine', vol = 0.12, to = freq) {
        if (muted) return;
        try {
            audio ||= new AudioContext(); if (audio.state === 'suspended') audio.resume();
            const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
            o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
            g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
            o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + 0.03);
        } catch { /* 沒有聲音也能玩 */ }
    }
    const SFX = {
        tap: () => note(520, 0, 0.08, 'triangle', 0.07),
        cast: () => [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, i * 0.06, 0.3, 'triangle', 0.08)),
        water: () => { for (let i = 0; i < 12; i++) note(rand(700, 1500), i * 0.1, 0.1, 'sine', 0.05, rand(300, 600)); },
        float: () => note(180, 0, 1.2, 'sine', 0.13, 620),
        light: () => [1047, 1319, 1568, 2093].forEach((f, i) => note(f, i * 0.12, 0.7, 'sine', 0.06)),
        thud: () => note(130, 0, 0.35, 'triangle', 0.3, 45),
        found: () => [784, 988, 1175, 1568].forEach((f, i) => note(f, i * 0.09, 0.35, 'triangle', 0.1)),
        meow: () => { note(620, 0, 0.14, 'triangle', 0.1, 900); note(900, 0.13, 0.25, 'triangle', 0.1, 520); },
    };

    // --- 走路：0.25 格的網格找路，再把轉角拉直 ---
    const TREES = [[-3.75, -0.6, 0], [-3.9, 0.45, 1], [0.35, -3.75, 0], [0.95, -3.95, 2], [3.75, -1.6, 1], [3.95, -0.6, 0], [1.35, 3.95, 2], [-3.4, 2.5, 0]];
    const LAMPS = [[0.05, 1.15], [1.15, 0.0], [2.65, 2.05], [2.05, 2.65]];
    const PUMPKINS = [[3.35, 0.35], [3.75, 0.65], [3.3, 0.95]];
    const open = (x, y) => {
        const r = Math.hypot(x, y);
        if (r > Art.edge(Math.atan2(y, x)) - 0.4) return false;
        if (x > -3.15 && x < -0.12 && y > -2.95 && y < -0.42) return false;
        if (x > -2.95 && x < -0.25 && y > 0.75 && y < 3.2) return false;
        if (Math.hypot(x - 1.95, y + 1.7) < 1.45) return false;
        return ![...TREES, ...LAMPS, ...PUMPKINS].some(p => Math.hypot(p[0] - x, p[1] - y) < 0.27);
    };
    const STEP = 0.25, N = 37, idx = v => Math.round(v / STEP) + 18, pos = i => (i - 18) * STEP;
    const GRID = Array.from({ length: N * N }, (_, i) => open(pos(i % N), pos(Math.floor(i / N))));
    function nearest(x, y) {
        let best = null, d = 1e9;
        GRID.forEach((ok, i) => { if (!ok) return; const q = Math.hypot(pos(i % N) - x, pos(Math.floor(i / N)) - y); if (q < d) { d = q; best = i; } });
        return best;
    }
    const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.08); for (let i = 1; i < n; i++) if (!open(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; };
    function route(from, to) {
        const s = nearest(...from), e = nearest(...to), dist = new Float32Array(N * N).fill(1e9), prev = new Int16Array(N * N).fill(-1), queue = [s];
        dist[s] = 0;
        while (queue.length) {
            let m = 0; for (let i = 1; i < queue.length; i++) if (dist[queue[i]] < dist[queue[m]]) m = i;
            const c = queue.splice(m, 1)[0]; if (c === e) break;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const x = c % N + dx, y = Math.floor(c / N) + dy, n = y * N + x;
                if ((!dx && !dy) || x < 0 || y < 0 || x >= N || y >= N || !GRID[n]) continue;
                const d = dist[c] + Math.hypot(dx, dy); if (d < dist[n] - 1e-4) { if (dist[n] > 1e8) queue.push(n); dist[n] = d; prev[n] = c; }
            }
        }
        if (dist[e] > 1e8) return [];
        const pts = []; for (let i = e; i !== -1; i = prev[i]) pts.unshift([pos(i % N), pos(Math.floor(i / N))]);
        const out = [from]; let k = 0;
        while (k < pts.length) { let j = pts.length - 1; while (j > k && !clear(out[out.length - 1], pts[j])) j--; out.push(pts[j]); k = j + 1; }
        return out.slice(1);
    }

    // --- 畫面大小 ---
    const view = () => ({ w: innerWidth, h: innerHeight });
    const homeY = () => innerWidth > innerHeight ? -78 : -28;
    const baseZoom = () => { const { w, h } = view(); return Math.min(w / 655, (h - 120) / 700) * DPR; };

    // --- 天空（用螢幕座標，跟島分開） ---
    class Sky extends Phaser.Scene {
        constructor() { super('sky'); }
        create() {
            this.bg = this.add.image(0, 0, 'sky').setOrigin(0);
            this.sun = this.add.image(0, 0, 'glow').setBlendMode('ADD').setTint(0xffdca0);
            this.far = [this.add.image(0, 0, 'far0'), this.add.image(0, 0, 'far1')];
            this.mill = this.add.image(0, 0, 'blades');
            this.clouds = Array.from({ length: 9 }, (_, i) => Object.assign(this.add.image(0, 0, 'cloud' + i % 3), { k: Math.random(), row: i / 8, v: 0.004 + (i % 4) * 0.0018 }));
            this.motes = this.add.particles(0, 0, 'dot', { x: () => Math.random() * this.scale.width, y: () => Math.random() * this.scale.height, lifespan: 6000, speedY: { min: -14 * DPR, max: -4 * DPR }, speedX: { min: -8 * DPR, max: 8 * DPR }, scale: { min: 0.12 * DPR, max: 0.32 * DPR }, alpha: { onEmit: () => 0, onUpdate: (p, k, t) => Math.sin(t * Math.PI) * 0.7 }, frequency: 420, tint: 0xfff1c9, blendMode: 'ADD' });
            this.layout(); this.scale.on('resize', () => this.layout());
        }
        layout() {
            const { width: W, height: H } = this.scale, u = Math.min(W, H * 0.9) / 400;
            this.u = u; this.bg.setDisplaySize(W, H);
            this.sun.setPosition(W * 0.76, H * 0.63).setDisplaySize(620 * u, 620 * u).setAlpha(0.6);
            this.spots = W > H ? [[0.13, 0.42], [0.88, 0.34]] : [[0.17, 0.2], [0.84, 0.17]];
            const s = (W > H ? 0.8 : 0.5) * u;
            this.far.forEach((f, i) => f.setPosition(W * this.spots[i][0], H * this.spots[i][1]).setDisplaySize(220 * s, 230 * s).setAlpha(0.88));
            this.mill.setDisplaySize(110 * s, 110 * s).setAlpha(0.88); this.fs = s;
            this.clouds.forEach((c, i) => { const q = (0.5 + (i % 3) * 0.28) * u * (0.7 + c.row * 0.7); c.setDisplaySize(300 * q, 120 * q).setAlpha(0.5 + c.row * 0.4); c.py = H * (0.12 + c.row * 0.84); });
        }
        update(t, dt) {
            const { width: W, height: H } = this.scale;
            this.clouds.forEach(c => { c.k = (c.k + c.v * dt / 1000) % 1; c.setPosition(-c.displayWidth / 2 + c.k * (W + c.displayWidth), c.py); });
            this.far.forEach((f, i) => { f.y = H * this.spots[i][1] + Math.sin(t / 2600 + i * 2) * 5 * this.u; });
            this.mill.setPosition(this.far[1].x, this.far[1].y - 74 * this.fs); this.mill.rotation += dt / 2600;
        }
    }

    // --- 島 ---
    let S;
    class World extends Phaser.Scene {
        constructor() { super('world'); }
        create() {
            S = this; this.places = {}; this.busy = false; this.selected = null; this.idleAt = 3000; this.tasks = new Set();
            const [ix, iy] = [Art.ISLAND.ox / Art.ISLAND.w, Art.ISLAND.oy / Art.ISLAND.h];
            [[-300, 215, 2], [312, 190, 3], [-235, 330, 4], [250, 325, 5]].forEach(([x, y, k], i) => { const r = this.img('rock' + k % 2, x, y, 60, 60, 0.5, 0.4).setDepth(-1001); this.tweens.add({ targets: r, y: y + 9, duration: 2400 + i * 400, yoyo: true, repeat: -1, ease: 'Sine.inOut' }); });
            this.img('island', 0, 0, Art.ISLAND.w, Art.ISLAND.h, ix, iy).setDepth(-1000);
            for (const [k, p] of Object.entries(PLACES)) {
                const [x, y] = iso(...p.at), z = p.size;
                const b = { ...p, key: k, x, y, base: this.shade(x, y + 6, 280, 130) };
                b.img = this.img(k, x, y, z.w, z.h, z.ox / z.w, z.oy / z.h).setDepth(y);
                b.mark = this.img('spark', x, y - z.oy + (k === 'hall' ? 0 : k === 'library' ? 28 : 4), 26, 26).setTint(0xfff2b8).setDepth(3000);
                if (!REDUCED) this.tweens.add({ targets: b.mark, y: b.mark.y - 9, angle: 45, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
                this.places[k] = b;
            }
            this.hallLights = this.img('lights', this.places.hall.x, this.places.hall.y, Art.HALL.w, Art.HALL.h, Art.HALL.ox / Art.HALL.w, Art.HALL.oy / Art.HALL.h).setDepth(this.places.hall.y + 0.1).setAlpha(0);
            TREES.forEach(([gx, gy, k], i) => { const [x, y] = iso(gx, gy), t = this.img('tree' + k, x, y, 100, 130, 0.5, 118 / 130).setDepth(y); if (!REDUCED) this.tweens.add({ targets: t, angle: { from: -1.2, to: 1.2 }, duration: 2200 + i * 170, yoyo: true, repeat: -1, ease: 'Sine.inOut' }); });
            this.lamps = LAMPS.map(([gx, gy]) => { const [x, y] = iso(gx, gy); this.img('lamp', x, y, 30, 80, 0.5, 74 / 80).setDepth(y); return this.img('glow', x, y - 54, 70, 70).setTint(0xffd98a).setBlendMode('ADD').setAlpha(0.45).setDepth(4100); });
            this.pumpkins = PUMPKINS.map(([gx, gy]) => { const [x, y] = iso(gx, gy); return this.img('pumpkin', x, y, 44, 40, 0.5, 0.78).setDepth(y); });
            const [cx, cy] = iso(2.25, 0.85);
            this.cat = this.img('cat', cx, cy, 42, 39, 0.5, 0.87).setDepth(cy);
            this.tweens.add({ targets: this.cat, scaleY: this.cat.scaleY * 0.96, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
            // 星瞳
            const start = [1.4, 1.5], [sx, sy] = iso(...start);
            this.girl = { at: start, path: [], shadow: this.shade(sx, sy, 44, 20), sprite: this.img('girl-f0', sx, sy, 64, 88, 30 / 64, 82 / 88), back: false, left: false, walked: 0, done: null, cast: false };
            this.dark = this.add.rectangle(0, 0, 4000, 4000, 0x39427c).setBlendMode('MULTIPLY').setDepth(4000).setAlpha(0);
            this.ripple = this.img('circle', 0, 0, 46, 23).setDepth(-900).setAlpha(0);
            this.bits = {};
            this.input.on('pointerdown', p => this.tap(p));
            this.look = { x: 0, y: homeY(), zoom: 1 }; this.fit(); this.scale.on('resize', () => this.fit());
        }
        img(key, x, y, w, h, ox = 0.5, oy = 0.5) { return this.add.image(x, y, key).setOrigin(ox, oy).setDisplaySize(w, h); }
        shade(x, y, w, h) { return this.img('shade', x, y, w, h).setDepth(-950); }
        fit() { this.base = baseZoom(); if (!this.selected && !this.busy) this.look.y = homeY(); }
        wait(ms) { return new Promise(r => this.time.delayedCall(ms, r)); }
        tw(targets, props) { return new Promise(r => this.tweens.add({ targets, ...props, onComplete: r })); }
        focus(x, y, zoom) { this.tweens.killTweensOf(this.look); this.tweens.add({ targets: this.look, x, y, zoom, duration: REDUCED ? 1 : 650, ease: 'Sine.inOut' }); }

        tap(p) {
            wake();
            if (this.busy) return;
            const { x, y } = this.cameras.main.getWorldPoint(p.x, p.y);
            if (Math.abs(x - this.cat.x) < 24 && y > this.cat.y - 38 && y < this.cat.y + 8) return this.pet();
            for (const k of ['library', 'garden', 'hall']) {
                const b = this.places[k], [l, t, r, d] = b.hit;
                if (x > b.x + l && x < b.x + r && y > b.y + t && y < b.y + d) return this.select(k);
            }
            this.select(null);
            const gx = (x / 52 + y / 26) / 2, gy = (y / 26 - x / 52) / 2;
            if (Math.hypot(gx, gy) > 5.2) return;
            SFX.tap(); const i = nearest(gx, gy), to = open(gx, gy) ? [gx, gy] : [pos(i % N), pos(Math.floor(i / N))], [rx, ry] = iso(...to);
            this.ripple.setPosition(rx, ry).setDisplaySize(18, 9).setAlpha(0.95); this.tweens.killTweensOf(this.ripple);
            this.tweens.add({ targets: this.ripple, displayWidth: 60, displayHeight: 30, alpha: 0, duration: 520 });
            this.walk(to); tip(null);
        }
        pet() {
            SFX.meow(); const y0 = iso(2.25, 0.85)[1]; this.tweens.killTweensOf(this.cat, 'y');
            this.tweens.add({ targets: this.cat, y: { from: y0, to: y0 - 26 }, duration: 190, yoyo: true, ease: 'Quad.out' });
            this.burst('spark', this.cat.x, this.cat.y - 40, 6, { tint: 0xffb3c0, speed: { min: 20, max: 60 }, scale: { start: 0.35, end: 0 } });
        }
        select(k) {
            if (this.selected) this.places[this.selected].img.filters?.internal.clear();
            this.selected = k; $('sheet').classList.toggle('open', !!k); $('sheet').inert = !k;
            if (!k) { this.focus(0, homeY(), 1); return; }
            const b = this.places[k]; SFX.tap(); tip(null); $('place').textContent = b.name;
            if (this.renderer.type === Phaser.WEBGL) { b.img.enableFilters(); b.img.filters.internal.clear(); b.img.filters.internal.addGlow(0xffe9a8, 5).setPaddingOverride(null); }
            this.focus(b.x * 0.8, b.y + b.look - (k === 'hall' ? 10 : 50), view().w > view().h ? 1.15 : 1.32);
            this.walk(b.stand);
        }
        walk(to) {
            const g = this.girl; g.done?.(false); g.path = route(g.at, to);
            return new Promise(r => { g.done = r; if (!g.path.length) { g.done = null; r(true); } });
        }
        burst(key, x, y, n, cfg) { const e = this.add.particles(0, 0, key, { emitting: false, lifespan: 900, speed: { min: 40, max: 150 }, scale: { start: 0.6, end: 0 }, ...cfg }).setDepth(cfg.depth || 4200); e.explode(n, x, y); this.time.delayedCall((cfg.life || 2200), () => e.destroy()); }

        async cast(spell) {
            const k = this.selected; if (!k || this.busy) return;
            this.busy = true; const b = this.places[k], sp = SPELLS[spell], g = this.girl, id = `${spell}.${k}`;
            $('sheet').classList.remove('open'); $('sheet').inert = true; $('story').classList.remove('open');
            for (const q of Object.values(this.places)) q.mark.setVisible(false);
            b.img.filters?.internal.clear();
            await this.walk(b.stand);
            g.cast = true; g.left = b.x < g.sprite.x; g.back = false; SFX.cast();
            const ring = this.img('circle', b.x, b.y, 60, 30).setTint(sp.tint).setBlendMode('ADD').setDepth(-800).setAlpha(0);
            const wand = this.img('glow', g.sprite.x + (g.left ? -28 : 28), g.sprite.y - 62, 20, 20).setTint(sp.tint).setBlendMode('ADD').setDepth(4300);
            this.tweens.add({ targets: wand, displayWidth: 90, displayHeight: 90, duration: 380, yoyo: true, onComplete: () => wand.destroy() });
            this.tweens.add({ targets: ring, displayWidth: 330, displayHeight: 165, alpha: 1, duration: 620, ease: 'Back.out' });
            const orbs = this.add.particles(0, 0, 'spark', { emitting: false, lifespan: 700, scale: { start: 0.7, end: 0 }, tint: sp.tint, blendMode: 'ADD', speed: { min: 5, max: 40 }, rotate: { min: 0, max: 180 } }).setDepth(4300);
            const from = [wand.x, wand.y], to = [b.x, b.y + b.look], arc = { t: 0 };
            await this.wait(260);
            await this.tw(arc, { t: 1, duration: 480, ease: 'Sine.in', onUpdate: () => orbs.emitParticleAt(from[0] + (to[0] - from[0]) * arc.t, from[1] + (to[1] - from[1]) * arc.t - Math.sin(arc.t * Math.PI) * 70, 3) });
            this.burst('spark', to[0], to[1], 26, { tint: sp.tint, blendMode: 'ADD', scale: { start: 1, end: 0 } });
            this.time.delayedCall(400, () => { g.cast = false; });
            SFX[spell]();
            const fresh = !found.has(id); found.add(id); save(); drawBook();
            const [title, text] = ODD[id]; $('story-title').textContent = title; $('story-title').className = fresh ? 'new' : ''; $('story-text').textContent = text;
            this.time.delayedCall(900, () => { $('story').classList.add('open'); if (fresh) SFX.found(); });
            this.tweens.add({ targets: ring, alpha: 0, delay: 900, duration: 900, onComplete: () => ring.destroy() });
            const trash = [];
            try { await EFFECT[id](this, b, trash); } catch (e) { console.error(e); }
            if (trash.length) await this.tw(trash, { alpha: 0, duration: 500 });
            trash.forEach(o => o.destroy()); orbs.destroy();
            this.busy = false; this.selected = null; $('story').classList.remove('open'); this.focus(0, homeY(), 1);
            for (const q of Object.values(this.places)) q.mark.setVisible(Object.keys(SPELLS).some(s => !found.has(`${s}.${q.key}`)));
            this.idleAt = this.time.now + 5000;
            if (found.size === 9 && fresh) tip('九件怪事全部找到，學院宣布今天放假');
            else if (fresh) tip('換個魔法，或換棟建築試試');
        }
        night(on, a = 0.92) { return this.tw(this.dark, { alpha: on ? a : 0, duration: 800 }); }

        update(t, dt) {
            const g = this.girl, s = g.sprite, speed = 1.9 * Math.min(dt, 60) / 1000;
            if (g.path.length) {
                let left = speed;
                while (left > 0 && g.path.length) {
                    const [tx, ty] = g.path[0], dx = tx - g.at[0], dy = ty - g.at[1], d = Math.hypot(dx, dy);
                    if (d > 1e-3) { const sx = dx - dy, sy = dx + dy; if (Math.abs(sx) > 0.02) g.left = sx < 0; g.back = sy < -Math.abs(sx) * 0.25; }
                    if (d <= left) { g.at = [tx, ty]; g.path.shift(); left -= d; } else { g.at = [g.at[0] + dx / d * left, g.at[1] + dy / d * left]; left = 0; }
                }
                g.walked += dt; if (!g.path.length) { const f = g.done; g.done = null; g.walked = 0; g.back = false; f?.(true); }
            } else if (!this.busy && !this.selected && t > this.idleAt) {     // 沒事就自己逛
                this.idleAt = t + rand(5000, 9000); const a = rand(0, 7), r = rand(0.3, 2); this.walk([1.1 + Math.cos(a) * r, 1.1 + Math.sin(a) * r]);
            }
            const [x, y] = iso(...g.at), step = g.path.length ? [1, 0, 2, 0][Math.floor(g.walked / 120) % 4] : 0;
            const key = 'girl-' + (g.cast ? 'fc' : (g.back ? 'b' : 'f') + (step || (!g.back && t % 3800 < 130 ? 'k' : 0)));
            if (s.texture.key !== key) s.setTexture(key);
            s.setFlipX(g.left).setOrigin((g.left ? 34 : 30) / 64, 82 / 88).setPosition(x, y).setDepth(y); g.shadow.setPosition(x, y);
            this.lamps.forEach((l, i) => l.setAlpha(0.42 + Math.sin(t / 600 + i) * 0.06 + this.dark.alpha * 0.45));
            const c = this.cameras.main, bob = REDUCED ? 0 : Math.sin(t / 1900) * 5, up = $('sheet').classList.contains('open') || $('story').classList.contains('open') ? 1 : 0;
            this.lift = (this.lift || 0) + (up - (this.lift || 0)) * Math.min(1, dt / 220);
            c.setZoom(this.base * this.look.zoom); c.centerOn(this.look.x, this.look.y + bob + this.lift * 62 * DPR / c.zoom);
            this.dark.setPosition(this.look.x, this.look.y);
        }
    }

    // --- 九種怪事 ---
    async function rain(s, b, trash) {
        const y = b.y + (b.key === 'hall' ? -400 : b.key === 'library' ? -215 : -225), c = s.img('raincloud', b.x, y, 60, 28).setDepth(4150).setAlpha(0); trash.push(c);
        await s.tw(c, { displayWidth: 210, displayHeight: 100, alpha: 1, duration: 380, ease: 'Back.out' });
        const e = s.add.particles(b.x, y + 26, 'drop', { x: { min: -78, max: 78 }, lifespan: 620, speedY: { min: 260, max: 330 }, scale: { min: 0.3, max: 0.55 }, alpha: { start: 0.95, end: 0.3 }, frequency: 14 }).setDepth(4140);
        await s.wait(1100); e.stop(); s.time.delayedCall(900, () => e.destroy());
        s.tweens.add({ targets: c, alpha: 0, y: y - 30, duration: 500 });
    }
    const grow = (s, o, w, h, delay = 0) => { o.setDisplaySize(1, 1); s.tweens.add({ targets: o, displayWidth: w, displayHeight: h, delay, duration: 520, ease: 'Back.out' }); return o; };
    const wobble = (s, img) => { const x = img.scaleX, y = img.scaleY; return s.tw(img, { scaleX: x * 1.05, scaleY: y * 0.94, duration: 110, yoyo: true, repeat: 2 }).then(() => img.setScale(x, y)); };

    const EFFECT = {
        async 'water.garden'(s, b, trash) {
            await rain(s, b, trash); wobble(s, b.img);
            const spots = [[-100, -16, 170], [-46, 70, 90], [88, 44, 175], [40, 70, 120], [112, 8, 130]];
            spots.forEach(([dx, dy, h], i) => {
                const stem = s.add.image(b.x + dx, b.y + dy, 'stem').setOrigin(0.5, 0.95).setDepth(b.y + dy), head = s.add.image(b.x + dx, b.y + dy - 10, 'sunflower').setDepth(b.y + dy + 1);
                stem.setDisplaySize(16, 4); head.setDisplaySize(4, 4); trash.push(stem, head);
                s.tweens.add({ targets: stem, displayWidth: 30, displayHeight: h, delay: i * 160, duration: 900, ease: 'Back.out' });
                s.tweens.add({ targets: head, y: b.y + dy - h * 0.96, displayWidth: 62, displayHeight: 62, delay: i * 160, duration: 900, ease: 'Back.out' });
                s.tweens.add({ targets: head, angle: { from: -9, to: 9 }, delay: 1000 + i * 100, duration: 700, yoyo: true, repeat: 5, ease: 'Sine.inOut' });
            });
            for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, x = b.x + Math.cos(a) * rand(98, 128), y = b.y + Math.sin(a) * rand(50, 66); if (y > b.y - 20) trash.push(grow(s, s.add.image(x, y, 'flower' + i % 3).setOrigin(0.5, 0.95).setDepth(y), 24, 32, 300 + i * 60)); }
            await s.wait(1000); s.burst('petal', b.x, b.y - 130, 36, { tint: [0xffd35a, 0xff9fae, 0xfff2f5], gravityY: 60, lifespan: 2400, rotate: { min: 0, max: 360 }, scale: { start: 0.8, end: 0.4 }, life: 2600 });
            await s.wait(4300);
        },
        async 'water.library'(s, b, trash) {
            await rain(s, b, trash); wobble(s, b.img);
            const roof = [[-95, -62], [-58, -44], [-20, -26], [-62, -82], [-24, -62], [14, -44], [-30, -100], [8, -80], [44, -60]];
            roof.forEach(([dx, dy], i) => trash.push(grow(s, s.add.image(b.x + dx, b.y + dy, 'sprout').setOrigin(0.5, 0.95).setDepth(b.y + 2 + i * 0.01), 30, 30, i * 90)));
            await s.wait(1100);
            const stem = s.add.image(b.x - 5, b.y - 88, 'stem').setOrigin(0.5, 0.95).setDepth(b.y + 3).setDisplaySize(10, 4); trash.push(stem);
            const bk = s.add.image(b.x - 5, b.y - 92, 'book1').setDepth(b.y + 4).setDisplaySize(6, 5); trash.push(bk);
            s.tweens.add({ targets: stem, displayWidth: 34, displayHeight: 96, duration: 800, ease: 'Back.out' });
            await s.tw(bk, { y: b.y - 184, displayWidth: 74, displayHeight: 56, duration: 800, ease: 'Back.out' });
            s.burst('petal', bk.x, bk.y, 22, { tint: 0x9be07a, gravityY: 90, lifespan: 1600, rotate: { min: 0, max: 360 }, scale: { start: 0.8, end: 0.3 } });
            await s.tw(bk, { angle: { from: -7, to: 7 }, duration: 420, yoyo: true, repeat: 4, ease: 'Sine.inOut' });
        },
        async 'water.hall'(s, b, trash) {
            await rain(s, b, trash);
            const x = b.x + 104 * -0.1, top = b.y - 340;
            const jet = s.add.particles(x, top, 'drop', { lifespan: 1700, speedY: { min: -250, max: -170 }, speedX: { min: -85, max: 85 }, gravityY: 330, scale: { min: 0.45, max: 0.9 }, alpha: { start: 1, end: 0.5 }, frequency: 9, quantity: 2 }).setDepth(4150);
            const mist = s.add.particles(x, top, 'dot', { lifespan: 900, speed: { min: 10, max: 60 }, scale: { start: 1.6, end: 0 }, alpha: { start: 0.5, end: 0 }, tint: 0xd8f4ff, frequency: 40 }).setDepth(4151);
            const bow = s.add.graphics().setDepth(4120).setAlpha(0); trash.push(bow);
            [0xf08a8a, 0xf7b96a, 0xf9e58a, 0x9ddc9a, 0x8fc9ec, 0xb9a2e0].forEach((c, i) => { bow.lineStyle(7, c, 0.75); bow.beginPath(); bow.arc(b.x, b.y - 150, 178 - i * 7, Math.PI * 1.08, Math.PI * 1.92); bow.strokePath(); });
            s.tweens.add({ targets: bow, alpha: 0.9, delay: 700, duration: 900 }); SFX.water();
            await s.wait(4300); jet.stop(); mist.stop(); await s.wait(900); jet.destroy(); mist.destroy();
        },
        async 'float.hall'(s, b) {
            const y0 = b.img.y, clods = s.add.particles(b.x, b.y + 12, 'clod', { x: { min: -95, max: 95 }, y: { min: -20, max: 34 }, lifespan: 800, speedY: { min: 10, max: 60 }, gravityY: 260, scale: { min: 0.3, max: 0.8 }, rotate: { min: 0, max: 360 }, frequency: 60 }).setDepth(b.y + 1);
            const mv = o => ({ targets: b.img, ...o });
            s.tweens.add({ targets: b.base, alpha: 0.45, duration: 1200 });
            await new Promise(r => s.tweens.add(mv({ y: y0 - 62, duration: 1500, ease: 'Sine.inOut', onComplete: r }))); clods.stop();
            await new Promise(r => s.tweens.add(mv({ angle: { from: 0, to: 4 }, y: y0 - 76, duration: 650, ease: 'Sine.inOut', yoyo: true, onComplete: r })));
            await new Promise(r => s.tweens.add(mv({ angle: { from: 0, to: -4 }, y: y0 - 54, duration: 650, ease: 'Sine.inOut', yoyo: true, repeat: 1, onComplete: r })));
            b.img.setAngle(0); s.tweens.add({ targets: b.base, alpha: 1, duration: 300 });
            await new Promise(r => s.tweens.add(mv({ y: y0, duration: 420, ease: 'Quad.in', onComplete: r })));
            SFX.thud(); if (!REDUCED) s.cameras.main.shake(260, 0.008);
            for (const q of [-1, 1]) s.burst('dot', b.x + q * 70, b.y + 34, 18, { tint: 0xe9d3a8, speed: { min: 20, max: 90 }, scale: { start: 1.6, end: 0.2 }, alpha: { start: 0.8, end: 0 }, depth: b.y + 40 });
            clods.destroy(); await wobble(s, b.img); await s.wait(700);
        },
        async 'float.library'(s, b, trash) {
            const books = Array.from({ length: 11 }, (_, i) => { const o = s.add.image(b.x, b.y - 20, 'book' + i % 4).setDisplaySize(4, 3); trash.push(o); return { o, a: i / 11 * 6.28, r: 0 }; });
            const st = { r: 0, t: 0 }, W = 46;
            const run = () => books.forEach((k, i) => { const a = k.a + st.t, d = Math.sin(a), q = 1 + d * 0.22; k.o.setPosition(b.x + Math.cos(a) * 158 * st.r, b.y - 62 + d * 58 * st.r + Math.sin(st.t * 5 + i) * 9 - i % 3 * 14 * st.r).setDisplaySize(W * q * Math.max(0.1, st.r), 35 * q * Math.max(0.1, st.r) * (0.72 + Math.abs(Math.sin(st.t * 7 + i)) * 0.32)).setAngle(Math.cos(a) * 14).setDepth(d > 0 ? b.y + 60 : b.y - 30); });
            s.tweens.add({ targets: st, r: 1, duration: 1200, ease: 'Back.out' });
            await s.tw(st, { t: 6.6, duration: 5200, ease: 'Sine.inOut', onUpdate: run });
            // 一本自己飛走
            const run2 = books.shift(); s.tweens.add({ targets: run2.o, x: b.x + 420, y: b.y - 420, angle: 40, duration: 1100, ease: 'Quad.in' });
            await s.tw(st, { r: 0, t: 8.2, duration: 900, ease: 'Quad.in', onUpdate: run });
        },
        async 'float.garden'(s, b, trash) {
            const list = s.pumpkins.map(o => ({ o, x: o.x, y: o.y, d: o.depth }));
            const more = [[-60, 50], [-100, 20], [70, 46], [10, 62], [108, 14]].map(([dx, dy], i) => { const o = s.add.image(b.x + dx, b.y + dy, 'pumpkin').setDepth(b.y + dy); grow(s, o, 40, 36, i * 60); trash.push(o); return o; });
            await s.wait(650);
            const ropes = s.add.graphics().setDepth(4010); trash.push(ropes);
            const all = [...list.map(l => l.o), ...more], st = all.map((o, i) => ({ x: o.x, y: o.y, h: rand(120, 210), p: rand(0, 6) })), k = { up: 0, t: 0 };
            all.forEach(o => o.setDepth(4020));
            const run = () => { ropes.clear(); all.forEach((o, i) => { const q = st[i], x = q.x + Math.sin(k.t * 2 + q.p) * 16 * k.up, y = q.y - q.h * k.up + Math.sin(k.t * 3 + q.p) * 7 * k.up; o.setPosition(x, y).setAngle(Math.sin(k.t * 2 + q.p) * 12 * k.up); if (k.up > 0.05) { ropes.lineStyle(1.6, 0xfff3d4, 0.9); ropes.beginPath(); ropes.moveTo(x, y + 6); ropes.lineTo((x + q.x) / 2 + Math.sin(k.t * 3 + i) * 8, (y + q.y) / 2); ropes.lineTo(q.x, y + (q.y - y) * 0.75); ropes.strokePath(); } }); };
            s.tweens.add({ targets: k, up: 1, duration: 1600, ease: 'Sine.inOut' });
            await s.tw(k, { t: 5, duration: 5000, onUpdate: run });
            await s.tw(k, { up: 0, t: 6, duration: 800, ease: 'Bounce.out', onUpdate: run }); SFX.thud();
            list.forEach(l => l.o.setPosition(l.x, l.y).setAngle(0).setDepth(l.d));
        },
        async 'light.hall'(s, b, trash) {
            await s.night(true);
            const COL = [0xff8a8a, 0xffd35a, 0x8fe08a, 0x7fd4ff, 0xe0a0ff]; s.hallLights.setDepth(4050).setAlpha(1);
            const beams = [-70, 0, 70].map((dx, i) => { const o = s.add.image(b.x + dx, b.y - [100, 300, 100][i], 'beam').setOrigin(0.5, 1).setDisplaySize(90, 280).setBlendMode('ADD').setTint(COL[i * 2 % 5]).setAlpha(0.55).setDepth(4040); trash.push(o); s.tweens.add({ targets: o, angle: { from: -28 + i * 10, to: 28 - i * 10 }, duration: 800 + i * 150, yoyo: true, repeat: 4, ease: 'Sine.inOut' }); return o; });
            const conf = s.add.particles(b.x, b.y - 300, 'petal', { x: { min: -130, max: 130 }, lifespan: 2400, speedY: { min: 60, max: 120 }, speedX: { min: -30, max: 30 }, rotate: { start: 0, end: 540 }, scale: { min: 0.4, max: 0.9 }, tint: COL, frequency: 45 }).setDepth(4060);
            const w = b.img.scaleX, h = b.img.scaleY;
            for (let i = 0; i < 12; i++) { s.hallLights.setTint(COL[i % 5]); beams.forEach((o, q) => o.setTint(COL[(i + q * 2) % 5])); note([262, 330, 392, 330][i % 4], 0, 0.16, 'square', 0.035); s.tweens.add({ targets: [b.img, s.hallLights], scaleX: w * 1.02, scaleY: h * 0.975, duration: 130, yoyo: true }); await s.wait(390); }
            conf.stop(); b.img.setScale(w, h); s.hallLights.setScale(w, h); await s.tw(s.hallLights, { alpha: 0, duration: 300 }); s.night(false); await s.wait(700); s.time.delayedCall(1500, () => conf.destroy());
        },
        async 'light.library'(s, b, trash) {
            await s.night(true);
            // 貓形星座
            const P = [[-60, -16], [-66, -78], [-36, -50], [36, -50], [66, -78], [60, -16], [28, 14], [-28, 14]], ox = b.x + 14, oy = b.y - 205;
            const beam = s.add.image(b.x, b.y - 60, 'beam').setOrigin(0.5, 1).setDisplaySize(170, 230).setBlendMode('ADD').setTint(0xffe2a0).setAlpha(0).setDepth(4040); trash.push(beam); s.tweens.add({ targets: beam, alpha: 0.5, duration: 500 });
            const lines = s.add.graphics().setDepth(4055); trash.push(lines);
            for (const [i, [x, y]] of [...P, [-24, -22], [24, -22]].entries()) {
                const o = s.img('spark', b.x, b.y - 60, 8, 8).setBlendMode('ADD').setTint(0xfff3c4).setDepth(4060), gl = s.img('glow', b.x, b.y - 60, 8, 8).setBlendMode('ADD').setTint(0xffd98a).setDepth(4056); trash.push(o, gl);
                s.tweens.add({ targets: [o, gl], x: ox + x, y: oy + y, displayWidth: i > 7 ? 26 : 34, displayHeight: i > 7 ? 26 : 34, duration: 800, delay: i * 90, ease: 'Cubic.out' });
                s.tweens.add({ targets: o, angle: 90, duration: 900, delay: 900 + i * 60, yoyo: true, repeat: 3 });
            }
            await s.wait(1800);
            for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; lines.lineStyle(2, 0xffe9b0, 0.9); lines.lineBetween(ox + a[0], oy + a[1], ox + c[0], oy + c[1]); note(880 + i * 110, 0, 0.25, 'sine', 0.05); await s.wait(110); }
            await s.wait(2900); s.night(false); await s.wait(300);
        },
        async 'light.garden'(s, b, trash) {
            await s.night(true); const COL = [0xff8fa4, 0xffc850, 0xc8b890];
            const inner = s.img('glow', b.x, b.y - 65, 260, 220).setBlendMode('ADD').setTint(0xb8ffb0).setAlpha(0).setDepth(4030); trash.push(inner); s.tweens.add({ targets: inner, alpha: 0.6, duration: 900, yoyo: true, repeat: 2 });
            for (let i = 0; i < 13; i++) { const a = 0.1 + i / 12 * 2.95, r = i % 2 ? 1 : 1.24, x = b.x + Math.cos(a) * 112 * r, y = b.y + 6 + Math.sin(a) * 60 * r, h = i % 2 ? 40 : 54; trash.push(grow(s, s.add.image(x, y, 'flower' + i % 3).setOrigin(0.5, 0.95).setDepth(4020 + i * 0.1), h * 0.77, h, i * 80)); const gl = s.img('glow', x, y - h * 0.6, 92, 92).setBlendMode('ADD').setTint(COL[i % 3]).setAlpha(0).setDepth(4010); trash.push(gl); s.tweens.add({ targets: gl, alpha: 0.6, delay: 300 + i * 80, duration: 300 }); }
            const fire = s.add.particles(b.x, b.y - 50, 'glow', { x: { min: -170, max: 170 }, y: { min: -120, max: 100 }, lifespan: 2600, speed: { min: 6, max: 26 }, scale: { min: 0.05, max: 0.13 }, alpha: { onEmit: () => 0, onUpdate: (p, k, t) => Math.sin(t * Math.PI) }, tint: 0xe6ff8a, blendMode: 'ADD', frequency: 45 }).setDepth(4070);
            await s.wait(5000); fire.stop(); s.night(false); await s.wait(500); s.time.delayedCall(2600, () => fire.destroy());
        },
    };

    // --- 介面 ---
    let tipTimer;
    function tip(text) { clearTimeout(tipTimer); const el = $('tip'); if (text) { el.textContent = text; tipTimer = setTimeout(() => el.classList.add('gone'), 5000); } el.classList.toggle('gone', !text); }
    $('spells').innerHTML = Object.entries(SPELLS).map(([k, s]) => `<button type="button" data-spell="${k}" style="background:${s.color}"><svg viewBox="0 0 30 30" aria-hidden="true">${s.icon}</svg>${s.name}<small>${s.note}</small></button>`).join('');
    $('spells').onclick = e => { const b = e.target.closest('[data-spell]'); if (b) { wake(); S.cast(b.dataset.spell); } };
    $('sheet-close').onclick = () => S.select(null);
    function drawBook() {
        $('count').textContent = found.size + '/9';
        $('table').innerHTML = '<span class="h"></span>' + Object.values(PLACES).map(p => `<span class="h">${p.name}</span>`).join('') + Object.entries(SPELLS).map(([s, v]) => `<span class="h">${v.name}</span>` + Object.keys(PLACES).map(p => { const id = `${s}.${p}`; return found.has(id) ? `<span class="cell got">${ODD[id][0]}</span>` : '<span class="cell">還沒發生</span>'; }).join('')).join('');
    }
    $('book-open').onclick = () => { drawBook(); $('book').showModal(); }; $('book-close').onclick = () => $('book').close();
    const drawMute = () => { $('mute').setAttribute('aria-pressed', muted); $('mute').setAttribute('aria-label', muted ? '開啟音效' : '關閉音效'); };
    $('mute').onclick = () => { muted = !muted; save(); drawMute(); SFX.tap(); };
    for (const d of document.querySelectorAll('dialog')) d.onclick = e => { if (e.target === d) d.close(); };

    // --- 省電與量測：20 秒沒碰就降到每秒 30 格 ---
    let game, lastTouch = 0, saving = false, loadMs = 0, artMs = 0; const samples = [];
    function wake() { lastTouch = performance.now(); if (saving) { saving = false; game.loop.setFPSLimit(0); } }
    let frames = 0, slow = 0, mark = 0, prev = 0;
    function measure() {
        const now = performance.now(), d = now - prev; prev = now; frames++; if (d > 34 && d < 1000 && !saving) slow++;
        if (now - mark < 1000) return;
        if (now - mark < 1600) { const fps = Math.round(frames * 1000 / (now - mark)); if (!saving) { samples.push(fps); if (samples.length > 600) samples.shift(); } $('meter').textContent = saving ? `省電 ${fps} 格` : `每秒 ${fps} 格・載入 ${(loadMs / 1000).toFixed(1)} 秒`; if ($('detail').open) drawDetail(); }
        frames = 0; mark = now;
        if (!saving && !S.busy && now - lastTouch > 20000) { saving = true; game.loop.setFPSLimit(30); }
    }
    function drawDetail() {
        const s = samples.slice(1), avg = s.length ? Math.round(s.reduce((a, b) => a + b, 0) / s.length) : 0;
        const rows = [['平均每秒格數', avg], ['最低一秒', s.length ? Math.min(...s) : 0], ['卡頓的格數', slow], ['開啟到看見島', (loadMs / 1000).toFixed(2) + ' 秒'], ['其中畫圖', (artMs / 1000).toFixed(2) + ' 秒'], ['畫面', `${innerWidth}×${innerHeight}，${window.devicePixelRatio} 倍`], ['顯示方式', game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas（較慢）']];
        $('numbers').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    }
    $('meter').onclick = () => { wake(); drawDetail(); $('detail').showModal(); }; $('detail-close').onclick = () => $('detail').close();

    // --- 啟動：先畫貼圖，再開場景 ---
    class Boot extends Phaser.Scene {
        constructor() { super('boot'); }
        create() {
            const t = performance.now(), add = (k, cv) => this.textures.addCanvas(k, cv);
            Art.setQuality(Math.max(0.45, Math.min(1.1, baseZoom() * 1.35 / 1.9)));
            add('island', Art.island()); add('hall', Art.hall()); add('library', Art.library()); add('garden', Art.greenhouse()); add('lights', Art.lightsOnly());
            ['f0', 'f1', 'f2', 'fc', 'fk', 'b0', 'b1', 'b2'].forEach(p => add('girl-' + p, Art.girl(p)));
            [0, 1, 2].forEach(i => { add('tree' + i, Art.tree(i)); add('cloud' + i, Art.cloud(i + 1)); add('flower' + i, Art.flower(['#ff9fae', '#ffc94d', '#fff2f5'][i])); });
            ['#c8524a', '#3e8b88', '#e2a63c', '#7a5a86'].forEach((c, i) => add('book' + i, Art.book(c)));
            [0, 1].forEach(i => { add('far' + i, Art.far(i)); add('rock' + i, Art.rock(i + 1)); });
            for (const k of ['lamp', 'pumpkin', 'stem', 'sunflower', 'sprout', 'cat', 'sky', 'blades', 'raincloud', 'shade', 'circle', 'beam']) add(k, Art[k]());
            Art.setQuality(1); for (const k of ['glow', 'dot', 'spark', 'drop', 'petal', 'clod']) add(k, Art[k]());
            artMs = performance.now() - t;
            this.scene.launch('sky'); this.scene.launch('world');
            this.game.events.once('postrender', () => requestAnimationFrame(() => {
                loadMs = performance.now(); mark = prev = lastTouch = loadMs; $('loading').classList.add('done'); this.game.events.on('postrender', measure);
                tipTimer = setTimeout(() => $('tip').classList.add('gone'), 12000);
            }));
            this.scene.stop();
        }
    }
    drawBook(); drawMute();
    const size = () => ({ width: Math.round(innerWidth * DPR), height: Math.round(innerHeight * DPR) });
    game = new Phaser.Game({ type: Phaser.AUTO, parent: 'stage', ...size(), backgroundColor: '#28527a', banner: false, scale: { mode: Phaser.Scale.NONE, zoom: 1 / DPR }, input: { activePointers: 1 }, render: { antialias: true, powerPreference: 'low-power' }, scene: [Boot, Sky, World] });
    addEventListener('resize', () => { const s = size(); game.scale.resize(s.width, s.height); });
    window.__academy = { get scene() { return S; }, ODD, route, open, engineMs: T0 };       // 測試用
})();
