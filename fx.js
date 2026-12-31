// === 星空特效 ===
// 只負責畫面：一張蓋在最上層、不擋點擊的畫布，加上角色台詞卡片。何時播放由 game.js 決定。
// 強度：full 華麗、simple 簡單（只有台詞卡片，不晃動）、off 關閉。裝置設成「減少動態效果」時，full 會變成 simple。
(function () {
    const MODE_KEY = '_sw_fx';
    const GOLD = ['#ffe7a8', '#ffd166', '#dfb36b', '#ffffff'];
    const PARTY = ['#ffd166', '#ff8fab', '#8ecae6', '#b8f2a6', '#cdb4ff', '#ffffff'];
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const rand = (min, max) => min + Math.random() * (max - min);
    const pick = list => list[Math.floor(Math.random() * list.length)];

    const saved = () => (['simple', 'off'].includes(localStorage.getItem(MODE_KEY)) ? localStorage.getItem(MODE_KEY) : 'full');
    const mode = () => (saved() === 'full' && reduced.matches ? 'simple' : saved());

    // --- 圖層 ---
    const layer = document.createElement('div');
    layer.className = 'fx-layer';
    layer.dataset.noI18n = '';
    layer.hidden = true;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const card = document.createElement('div');
    card.className = 'fx-card';
    card.setAttribute('role', 'status');
    layer.append(canvas, card);
    document.body.append(layer);
    const ctx = canvas.getContext('2d');
    // popover 會進到瀏覽器的最上層，才不會被打開中的對話框蓋住；不支援時就只靠 z-index
    const topLayer = typeof layer.showPopover === 'function';
    if (topLayer) layer.setAttribute('popover', 'manual');

    let width = 0, height = 0;
    function resize() {
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = width * ratio;
        canvas.height = height * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    function raise() {
        layer.hidden = false;
        if (topLayer) {
            if (layer.matches(':popover-open')) layer.hidePopover();
            layer.showPopover();
        }
        resize();
    }
    window.addEventListener('resize', () => { if (!layer.hidden) resize(); });

    // --- 動畫迴圈：沒有東西要畫就停下來 ---
    let particles = [];
    let flights = [];
    let scene = null;           // { draw(秒數, 間隔), end() }
    let frame = 0, last = 0;

    function star(x, y, size, color, angle = 0) {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const r = i % 2 ? size * 0.45 : size;
            const a = angle - Math.PI / 2 + i * Math.PI / 5;
            ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        ctx.fill();
    }
    function burst(x, y, count, speed, colors, size = 3) {
        for (let i = 0; i < count; i++) {
            const angle = rand(0, Math.PI * 2), v = speed * rand(0.3, 1);
            particles.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, life: rand(0.5, 1.1), age: 0, size: size * rand(0.6, 1.3), color: pick(colors) });
        }
    }

    function step(now) {
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        ctx.clearRect(0, 0, width, height);
        if (scene) { scene.time += dt; scene.draw?.(scene.time, dt); }
        particles = particles.filter(p => (p.age += dt) < p.life);
        particles.forEach(p => {
            p.vy += 140 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            ctx.globalAlpha = 1 - p.age / p.life;
            star(p.x, p.y, p.size, p.color, p.age * 4);
        });
        flights = flights.filter(f => {
            f.time += dt;
            if (f.time < 0) return true;
            const k = Math.min(f.time / 0.75, 1), e = k * k * (3 - 2 * k);
            const x = (1 - e) ** 2 * f.from.x + 2 * (1 - e) * e * f.mid.x + e * e * f.to.x;
            const y = (1 - e) ** 2 * f.from.y + 2 * (1 - e) * e * f.mid.y + e * e * f.to.y;
            if (Math.random() < 0.7) particles.push({ x, y, vx: rand(-20, 20), vy: rand(-20, 20), life: 0.45, age: 0, size: 2.5, color: pick(GOLD) });
            ctx.globalAlpha = 1;
            star(x, y, 6 + Math.sin(k * Math.PI) * 9, '#ffd166', k * 7);
            if (k < 1) return true;
            burst(x, y, 8, 90, GOLD, 2.5);
            f.arrive?.();
            return false;
        });
        ctx.globalAlpha = 1;
        if (scene || particles.length || flights.length) frame = requestAnimationFrame(step);
        else { frame = 0; close(); }
    }
    function start() {
        if (frame) return;
        last = performance.now();
        frame = requestAnimationFrame(step);
    }
    function close() {
        if (scene || flights.length || particles.length) return;
        if (topLayer && layer.matches(':popover-open')) layer.hidePopover();
        layer.hidden = true;
    }

    // 星星從 from 蹦出來飛到 to（沒有 to 就只在原地散開）
    function fly(from, to, index, arrive) {
        if (mode() !== 'full' || !from) { arrive?.(); return; }
        if (!scene && !index) raise();
        burst(from.x, from.y, 14, 170, GOLD);
        if (to) {
            const mid = { x: (from.x + to.x) / 2 + rand(-60, 60), y: Math.min(from.y, to.y) - rand(30, 110) };
            flights.push({ from, to, mid, time: -index * 0.12, arrive });
        } else arrive?.();
        start();
    }

    // --- 全螢幕場景 ---
    // 同一個階段每次都排出同一個形狀；回傳 0 到 1 之間的座標
    function constellation(count, seed) {
        let state = [...String(seed)].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) >>> 0, 7);
        const next = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 2 ** 32; };
        return Array.from({ length: count }, (_, i) => [
            count === 1 ? 0.5 : 0.08 + 0.84 * (i + (next() - 0.5) * 0.4) / (count - 1) * 0.96,
            0.12 + 0.76 * ((i % 2 ? 0.55 : 0.05) + next() * 0.4),
        ]);
    }

    const SCENES = {
        today() {
            const meteors = Array.from({ length: 22 }, (_, i) => ({ at: i * 0.09 + rand(0, 0.15), x: rand(0.1, 1.3), y: rand(-0.15, 0.35), speed: rand(700, 1100), size: rand(1.5, 3.5) }));
            return { seconds: 2.6, sound: () => sfx.victory(), draw(time) {
                ctx.lineCap = 'round';
                meteors.forEach(m => {
                    const t = time - m.at;
                    if (t < 0) return;
                    const x = m.x * width - t * m.speed * 0.75, y = m.y * height + t * m.speed * 0.6;
                    const tail = ctx.createLinearGradient(x, y, x + 120, y - 96);
                    tail.addColorStop(0, '#fff4d0');
                    tail.addColorStop(1, '#ffd16600');
                    ctx.strokeStyle = tail;
                    ctx.lineWidth = m.size;
                    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 120, y - 96); ctx.stroke();
                    star(x, y, m.size * 2.2, '#ffffff', t * 6);
                });
            } };
        },
        stage({ count, seed }) {
            const n = Math.max(3, Math.min(9, count));
            const box = { w: Math.min(width * 0.8, 620), h: Math.min(height * 0.3, 240) };
            const points = constellation(n, seed).map(([x, y]) => ({ x: (width - box.w) / 2 + x * box.w, y: height * 0.1 + y * box.h }));
            const gap = 1.5 / n;
            let lit = 0;
            return { seconds: 3, draw(time) {
                while (lit < n && time > 0.15 + lit * gap) { sfx.starNote(lit); burst(points[lit].x, points[lit].y, 10, 110, GOLD, 2.5); lit++; }
                ctx.strokeStyle = '#ffe7a8b0';
                ctx.lineWidth = 2;
                ctx.beginPath();
                points.slice(0, lit).forEach((p, i) => {
                    if (!i) { ctx.moveTo(p.x, p.y); return; }
                    const k = i === lit - 1 ? Math.min((time - 0.15 - i * gap) / Math.min(gap, 0.15), 1) : 1;
                    const q = points[i - 1];
                    ctx.lineTo(q.x + (p.x - q.x) * k, q.y + (p.y - q.y) * k);
                });
                ctx.stroke();
                points.forEach((p, i) => star(p.x, p.y, i < lit ? 10 + Math.sin(time * 5 + i) * 2 : 4, i < lit ? '#ffd166' : '#ffffff50'));
            } };
        },
        level() {
            const x = width / 2, y = height * 0.42;
            return { seconds: 2.8, sound: () => sfx.levelUp(), draw(time) {
                for (let i = 0; i < 4; i++) {
                    const k = (time - i * 0.3) / 1.4;
                    if (k <= 0 || k >= 1) continue;
                    ctx.globalAlpha = 1 - k;
                    ctx.strokeStyle = GOLD[i % 3];
                    ctx.lineWidth = 10 * (1 - k) + 1;
                    ctx.beginPath(); ctx.arc(x, y, k * Math.max(width, height) * 0.55, 0, Math.PI * 2); ctx.stroke();
                }
                ctx.globalAlpha = 1;
                if (time < 1.6) burst(x, y, 3, 420, GOLD);
            } };
        },
        goal() {
            let next = 0;
            return { seconds: 3, sound: () => sfx.fanfare(), draw(time) {
                if (time < next || time > 2.5) return;
                next = time + rand(0.14, 0.26);
                burst(rand(0.12, 0.88) * width, rand(0.1, 0.5) * height, 42, 300, [pick(PARTY), pick(PARTY), '#ffffff'], 3.2);
            } };
        },
    };

    // --- 排隊播放；點一下或按任何鍵跳過目前這個 ---
    const queue = [];
    // info = { avatar, title, line, count, seed }；done 在播完或跳過後執行
    function celebrate(kind, info, done) {
        if (mode() === 'off') {
            // 只關畫面，聲音由音效開關決定
            ({ today: sfx.victory, stage: sfx.victory, level: sfx.levelUp, goal: sfx.fanfare })[kind]();
            done?.();
            return;
        }
        queue.push({ kind, info, done });
        if (!scene) playNext();
    }
    function playNext() {
        const item = queue.shift();
        if (!item) return;
        const full = mode() === 'full';
        raise();
        const made = full ? SCENES[item.kind](item.info)
            : { seconds: 2.2, sound: { today: sfx.victory, stage: sfx.victory, level: sfx.levelUp, goal: sfx.fanfare }[item.kind] };
        const image = document.createElement('img');
        image.src = item.info.avatar;
        image.alt = '';
        const title = document.createElement('strong');
        title.textContent = item.info.title;
        const line = document.createElement('span');
        line.textContent = item.info.line;
        card.replaceChildren(image, title, line);
        layer.classList.toggle('fx-full', full);
        layer.classList.add('fx-scene');
        made.sound?.();
        const current = { time: 0, draw: made.draw, end() {
            if (scene !== current) return;
            clearTimeout(timer);
            scene = null;
            layer.classList.remove('fx-scene');
            card.replaceChildren();
            item.done?.();
            if (queue.length) playNext(); else if (!frame) close();
        } };
        // 分頁在背景時 requestAnimationFrame 會停，所以用計時器結束
        const timer = setTimeout(current.end, made.seconds * 1000);
        scene = current;
        if (full) start();
    }
    const skip = () => scene?.end();
    document.addEventListener('pointerdown', skip, true);
    document.addEventListener('keydown', skip, true);

    // --- 日記寫好：文字一行行浮現，最後蓋上心情印章 ---
    function writeDiary(textarea, text, stamp) {
        sfx.page();
        if (mode() !== 'full') { if (stamp) setTimeout(sfx.stamp, 350); return; }
        const lines = text.match(/[^。！？!?\n]+[。！？!?]*\n*|\n+/g) || [text];
        const gap = Math.min(0.25, 1.8 / lines.length);
        textarea.parentElement.classList.add('fx-diary-host'); // 先成為定位基準，下面的 offset 才會相對於它
        const cover = document.createElement('div');
        cover.className = 'fx-diary';
        cover.setAttribute('aria-hidden', 'true');
        cover.style.cssText = `left:${textarea.offsetLeft}px;top:${textarea.offsetTop}px;width:${textarea.offsetWidth}px;height:${textarea.offsetHeight}px`;
        lines.forEach((line, i) => {
            const span = document.createElement('span');
            span.textContent = line;
            span.style.animationDelay = `${i * gap}s`;
            cover.append(span);
        });
        const written = lines.length * gap * 1000 + 300;
        const timers = [setTimeout(() => {
            if (!stamp) return;
            const mark = document.createElement('b');
            mark.textContent = stamp;
            cover.append(mark);
            sfx.stamp();
        }, written)];
        const finish = () => {
            timers.forEach(clearTimeout);
            cover.remove();
            textarea.classList.remove('fx-writing');
            document.removeEventListener('pointerdown', finish, true);
            document.removeEventListener('keydown', finish, true);
        };
        timers.push(setTimeout(finish, written + 1500));
        textarea.classList.add('fx-writing');
        textarea.after(cover);
        document.addEventListener('pointerdown', finish, true);
        document.addEventListener('keydown', finish, true);
    }

    window.StarwishFx = {
        mode, saved, setMode(value) { localStorage.setItem(MODE_KEY, value); },
        fly, celebrate, writeDiary, constellation,
    };
})();
