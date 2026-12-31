// === 浮空魔法學院的美術 ===
// 2.5D 斜角：地面格子 (gx, gy) 與高度 z 換成畫面座標。所有圖在載入時畫一次，之後只搬動貼圖。
const Art = (() => {
    const HW = 52, HH = 26;                       // 一格的半寬、半高
    const ISLAND_R = 4.6;
    const iso = (x, y, z = 0) => [(x - y) * HW, (x + y) * HH - z];
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    let quality = 1;                               // 依螢幕決定貼圖大小，由 academy.js 設定
    function make(w, h, s, fn) {
        s *= quality;
        const cv = document.createElement('canvas');
        cv.width = Math.ceil(w * s); cv.height = Math.ceil(h * s);
        const c = cv.getContext('2d');
        c.scale(s, s); c.lineJoin = c.lineCap = 'round';
        fn(c);
        return cv;
    }
    function poly(c, pts, fill, stroke, line = 1.5) {
        c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath();
        if (fill) { c.fillStyle = fill; c.fill(); }
        if (stroke) { c.strokeStyle = stroke; c.lineWidth = line; c.stroke(); }
    }
    function disc(c, x, y, rx, ry, fill, stroke, line = 1.5) {
        c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        if (fill) { c.fillStyle = fill; c.fill(); }
        if (stroke) { c.strokeStyle = stroke; c.lineWidth = line; c.stroke(); }
    }
    function grad(c, x1, y1, x2, y2, ...stops) {
        const g = c.createLinearGradient(x1, y1, x2, y2);
        stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
        return g;
    }
    function starPath(c, x, y, r, n = 5, inner = 0.45, a0 = -Math.PI / 2) {
        c.beginPath();
        for (let i = 0; i < n * 2; i++) { const a = a0 + i * Math.PI / n, q = i % 2 ? r * inner : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
        c.closePath();
    }
    function star(c, x, y, r, fill, n, inner) { starPath(c, x, y, r, n, inner); c.fillStyle = fill; c.fill(); }

    const LINE = '#4b3340', STONE = ['#f7e9cb', '#d5bd98'], WARM = '#ffcf66';

    // --- 立體零件 ---
    function box(c, x, y, w, d, z, h, [lit, shade, top]) {
        poly(c, [iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], lit, LINE);
        poly(c, [iso(x + w, y + d, z), iso(x + w, y, z), iso(x + w, y, z + h), iso(x + w, y + d, z + h)], shade, LINE);
        if (top) poly(c, [iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], top, LINE);
    }
    // 在牆面上畫圖：u 往右、v 往上為負，會自動傾斜
    function face(c, side, x, y, z, fn) {
        const [px, py] = iso(x, y, z);
        c.save(); c.transform(1, side === 'L' ? 0.5 : -0.5, 0, 1, px, py); fn(); c.restore();
    }
    function windowAt(c, u, v, w, h, fill = WARM, lineColor = LINE) {
        c.beginPath(); c.moveTo(u - w / 2, v); c.lineTo(u - w / 2, v - h + w / 2); c.arc(u, v - h + w / 2, w / 2, Math.PI, 0); c.lineTo(u + w / 2, v); c.closePath();
        c.fillStyle = fill; c.fill();
        if (lineColor) { c.strokeStyle = lineColor; c.lineWidth = 2; c.stroke(); c.lineWidth = 1.2; c.beginPath(); c.moveTo(u, v); c.lineTo(u, v - h); c.moveTo(u - w / 2, v - h * 0.45); c.lineTo(u + w / 2, v - h * 0.45); c.stroke(); }
    }
    function door(c, u, v, w, h, color) {
        c.beginPath(); c.moveTo(u - w / 2, v); c.lineTo(u - w / 2, v - h + w / 2); c.arc(u, v - h + w / 2, w / 2, Math.PI, 0); c.lineTo(u + w / 2, v); c.closePath();
        c.fillStyle = color; c.fill(); c.strokeStyle = LINE; c.lineWidth = 2.5; c.stroke();
        c.lineWidth = 1.2; c.beginPath(); c.moveTo(u, v); c.lineTo(u, v - h); c.stroke();
        disc(c, u - 3, v - h * 0.42, 1.6, 1.6, '#ffd97a'); disc(c, u + 3, v - h * 0.42, 1.6, 1.6, '#ffd97a');
    }
    function bricks(c, u1, u2, v1, v2, color, r) {
        c.fillStyle = color;
        for (let i = 0; i < (u2 - u1) * (v2 - v1) / 420; i++) { const u = u1 + 4 + r() * (u2 - u1 - 18), v = v1 + 4 + Math.floor(r() * (v2 - v1 - 8) / 7) * 7; c.fillRect(u, v, 9, 4); }
    }
    // 屋頂斜面：四個角 A(左下) B(右下) C(右上) D(左上)，一排排瓦片
    function slope(c, A, B, C, D, colors, rows, cols) {
        poly(c, [A, B, C, D], colors[0]);
        for (let i = rows - 1; i >= 0; i--) {
            const a = mix(A, D, i / rows), b = mix(B, C, i / rows), a2 = mix(A, D, (i + 1) / rows), b2 = mix(B, C, (i + 1) / rows);
            for (let k = 0; k < cols; k++) {
                const p = mix(a, b, k / cols), q = mix(a, b, (k + 1) / cols), m = mix(p, q, 0.5), up = mix(a2, b2, (k + 0.5) / cols);
                const drop = [m[0] + (m[0] - up[0]) * 0.32, m[1] + (m[1] - up[1]) * 0.32];
                c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo(drop[0], drop[1], q[0], q[1]); c.lineTo(...mix(a2, b2, (k + 1) / cols)); c.lineTo(...mix(a2, b2, k / cols)); c.closePath();
                c.fillStyle = colors[1 + (i * 5 + k * 3) % (colors.length - 1)]; c.fill();
                c.strokeStyle = colors[0]; c.lineWidth = 1; c.stroke();
            }
        }
        poly(c, [A, B, C, D], null, LINE, 2);
    }
    const TEAL = ['#1d5560', '#2f8088', '#35898f', '#2a7781'], TEAL_D = ['#173f4b', '#22616c', '#266974', '#1f5863'];
    // 人字屋頂，屋脊沿 x；山牆在右邊
    function gable(c, x, y, w, d, z, rise, o, roof, wall) {
        const R1 = iso(x - o, y + d / 2, z + rise), R2 = iso(x + w + o, y + d / 2, z + rise);
        if (wall) poly(c, [iso(x + w, y + d, z), iso(x + w, y, z), iso(x + w, y + d / 2, z + rise * 0.94)], wall, LINE);
        const A = iso(x - o, y + d + o, z - 7), B = iso(x + w + o, y + d + o, z - 7), E = iso(x + w + o, y - o, z - 7);
        slope(c, A, B, R2, R1, roof, 6, 13);
        // 右側屋簷的厚度
        const t = 8;
        poly(c, [B, R2, [R2[0], R2[1] + t], [B[0], B[1] + t]], '#fbeecf', LINE);
        poly(c, [R2, E, [E[0], E[1] + t], [R2[0], R2[1] + t]], '#e2cda6', LINE);
        poly(c, [A, B, [B[0], B[1] + 5], [A[0], A[1] + 5]], '#fbeecf', LINE, 1.2);
        return { R1, R2, A, B };
    }
    function tower(c, x, y, r, z, h, cone, seed, flag) {
        const [px, py] = iso(x, y, z), rx = r * 73.5, ry = r * 36.8, rand = rng(seed);
        c.beginPath(); c.moveTo(px - rx, py - h); c.lineTo(px - rx, py); c.ellipse(px, py, rx, ry, 0, Math.PI, 0, true); c.lineTo(px + rx, py - h); c.closePath();
        c.fillStyle = grad(c, px - rx, 0, px + rx, 0, '#fff4da', '#f1dfbb', '#cfb48e', '#b8987a'); c.fill();
        c.save(); c.clip(); c.fillStyle = '#c9a98055';
        for (let i = 0; i < h * rx / 130; i++) { const u = px - rx + rand() * rx * 2; c.fillRect(u, py - h + Math.floor(rand() * (h + ry) / 8) * 8, 10, 4); }
        c.restore();
        c.strokeStyle = LINE; c.lineWidth = 2; c.stroke();
        // 圓錐屋頂
        const ex = rx * 1.25, ey = ry * 1.25, top = py - h - cone, by = py - h + 2;
        c.beginPath(); c.moveTo(px, top); c.quadraticCurveTo(px - ex * 0.42, by - cone * 0.38, px - ex, by); c.ellipse(px, by, ex, ey, 0, Math.PI, 0, true); c.quadraticCurveTo(px + ex * 0.42, by - cone * 0.38, px, top); c.closePath();
        c.fillStyle = grad(c, px - ex, 0, px + ex, 0, '#43a0a2', '#2f8088', '#1d5560'); c.fill();
        c.save(); c.clip(); c.strokeStyle = '#1b4d5899'; c.lineWidth = 1.4;
        for (let i = 1; i < 6; i++) { const k = i / 6, w = ex * k; for (let q = -3; q < 3; q++) { c.beginPath(); c.arc(px + (q + 0.5 + (i % 2) * 0.5) * w / 3, by - cone * (1 - k) + ey * k * 0.5, w / 6, 0, Math.PI); c.stroke(); } }
        c.restore(); c.strokeStyle = LINE; c.lineWidth = 2; c.stroke();
        c.beginPath(); c.moveTo(px, top); c.lineTo(px, top - 14); c.stroke(); star(c, px, top - 20, 8, '#ffd35a');
        if (flag) { c.beginPath(); c.moveTo(px, top - 10); c.lineTo(px + 24, top - 4); c.lineTo(px, top + 3); c.fillStyle = '#ef6f5e'; c.fill(); c.stroke(); }
        return { px, py, top };
    }

    // --- 島 ---
    const edge = a => ISLAND_R + Math.sin(a * 3 + 0.6) * 0.16 + Math.sin(a * 5 + 2) * 0.1;
    function outline(scale = 1) { return Array.from({ length: 97 }, (_, i) => { const a = i / 96 * Math.PI * 2, r = edge(a) * scale; return [Math.cos(a) * r, Math.sin(a) * r]; }); }
    const ISLAND = { w: 760, h: 670, ox: 380, oy: 210 };
    const PATHS = [[[1.1, 1.1], [0.2, 0.2], [-0.4, -0.3]], [[1.1, 1.1], [0.1, 1.8], [-0.4, 1.95]], [[1.1, 1.1], [1.8, 0.1], [1.95, -0.3]], [[1.1, 1.1], [2.9, 2.9]]];
    function island() {
        return make(ISLAND.w, ISLAND.h, 1.8, c => {
            c.translate(ISLAND.ox, ISLAND.oy);
            const r = rng(11), rim = outline().map(([x, y]) => iso(x, y));
            const left = rim.reduce((m, p) => p[0] < m[0] ? p : m), right = rim.reduce((m, p) => p[0] > m[0] ? p : m);
            const front = rim.filter(p => p[1] >= Math.min(left[1], right[1]) - 2).sort((a, b) => a[0] - b[0]);
            // 岩壁：幾根往下尖的岩柱，從後往前疊
            const layer = (depth, color, shade, seed, amp) => {
                const q = rng(seed), pts = front.map(p => [...p]);
                const under = [];
                for (let i = front.length - 1; i >= 0; i -= 2) {
                    const k = (front[i][0] - left[0]) / (right[0] - left[0]), bell = Math.sin(k * Math.PI) ** 1.5;
                    under.push([front[i][0] * (0.95 - 0.2 * bell), front[i][1] + 22 + depth * bell * (0.72 + q() * amp)]);
                }
                poly(c, [...pts, ...under], grad(c, 0, 60, 0, 60 + depth, color, shade));
                return under;
            };
            layer(285, '#8a5a58', '#3d2a45', 3, 0.42);
            layer(205, '#a56f5e', '#5b3a4c', 7, 0.5);
            const low = layer(125, '#c08a68', '#85534f', 21, 0.5);
            // 岩面的亮暗切面
            c.save(); poly(c, [...front, ...low]); c.clip();
            for (let i = 0; i < 46; i++) { const k = r(), x = left[0] + k * (right[0] - left[0]), y = 60 + r() * 220, s = 10 + r() * 22; poly(c, [[x, y], [x + s, y + s * 0.3], [x + s * 0.7, y + s * 1.7], [x - s * 0.2, y + s]], r() < 0.5 ? '#e0aa7f55' : '#6b414866'); }
            c.restore();
            // 垂下的藤蔓
            for (let i = 0; i < 17; i++) { const p = front[4 + Math.floor(r() * (front.length - 8))], len = 24 + r() * 60; c.strokeStyle = '#5f8f4b'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(p[0], p[1] + 4); c.quadraticCurveTo(p[0] + 6, p[1] + len * 0.5, p[0] - 2, p[1] + len); c.stroke(); for (let q = 0.3; q < 1; q += 0.24) disc(c, p[0] + (q * 20 % 2 ? 4 : -3), p[1] + len * q, 3.6, 2.6, '#7fb357'); }
            // 草皮側邊，邊緣像流下來的樣子
            c.beginPath(); front.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p));
            for (let i = front.length - 1; i >= 0; i--) c.quadraticCurveTo(front[i][0] + 3, front[i][1] + (i % 2 ? 30 : 17), front[i][0] - 3, front[i][1] + 13);
            c.fillStyle = '#5c8f4a'; c.fill();
            poly(c, rim, grad(c, 0, -160, 0, 170, '#b5d977', '#8fc261', '#79b155'));
            // 地面花樣：用格子座標畫，會自動壓扁
            c.save(); poly(c, rim); c.clip(); c.transform(HW, HH, -HW, HH, 0, 0);
            for (let i = 0; i < 26; i++) { const a = r() * 7, d = r() * 4.5; disc(c, Math.cos(a) * d, Math.sin(a) * d, 0.35 + r() * 0.6, 0.35 + r() * 0.5, r() < 0.5 ? '#a4d06a66' : '#6ba34d44'); }
            const road = (w, color) => { c.strokeStyle = color; c.lineWidth = w; PATHS.forEach(p => { c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); }); };
            road(0.66, '#c9a870'); road(0.54, '#f0dcae');
            disc(c, 1.1, 1.1, 1.02, 1.02, '#c9a870'); disc(c, 1.1, 1.1, 0.95, 0.95, '#f6e6bf');
            disc(c, 1.1, 1.1, 0.8, 0.8, null, '#d8b97f', 0.05); star(c, 1.1, 1.1, 0.74, '#5aa5a3', 8, 0.4); star(c, 1.1, 1.1, 0.42, '#ffd97a', 8, 0.45);
            for (let i = 0; i < 60; i++) { const p = PATHS[i % 4], k = r(), n = Math.floor(r() * (p.length - 1)), q = mix(p[n], p[n + 1], k); disc(c, q[0] + (r() - 0.5) * 0.4, q[1] + (r() - 0.5) * 0.4, 0.07, 0.05, '#d9bd86'); }
            // 建築地基（飄起來時會露出泥土）
            for (const [x, y, w, d] of [[-2.9, -2.7, 2.6, 2], [-2.7, 1, 2.2, 1.9]]) { c.fillStyle = '#8c6047'; c.fillRect(x, y, w, d); c.strokeStyle = '#6d4839'; c.lineWidth = 0.08; c.strokeRect(x, y, w, d); }
            disc(c, 1.95, -1.7, 1.2, 1.2, '#8c6047', '#6d4839', 0.08);
            c.restore();
            // 草叢、小花
            for (let i = 0; i < 90; i++) {
                const a = r() * Math.PI * 2, d = 1 + r() * 3.3, gx = Math.cos(a) * d, gy = Math.sin(a) * d, [x, y] = iso(gx, gy);
                if (Math.hypot(gx - 1.1, gy - 1.1) < 1.15 || Math.hypot(gx - 1.95, gy + 1.7) < 1.35 || (gx > -3 && gx < -0.2 && gy > -2.8 && gy < -0.6) || (gx > -2.8 && gx < -0.4 && gy > 0.9 && gy < 3) || PATHS.some(p => p.some((q, k) => k && Array.from({ length: 6 }, (_, s) => mix(p[k - 1], q, s / 5)).some(z => Math.hypot(z[0] - gx, z[1] - gy) < 0.45)))) continue;
                if (i % 4) { c.strokeStyle = i % 2 ? '#5f9a48' : '#c5e58c'; c.lineWidth = 1.8; for (const q of [-3, 0, 3]) { c.beginPath(); c.moveTo(x + q, y); c.lineTo(x + q * 1.7, y - 7); c.stroke(); } }
                else { disc(c, x, y, 2.6, 2.2, ['#fff6e0', '#ffd0d6', '#ffe08a'][i % 3]); disc(c, x, y, 1, 0.9, '#f2a33c'); }
            }
            c.beginPath(); rim.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.strokeStyle = '#d9f0a066'; c.lineWidth = 3; c.stroke();
        });
    }

    // --- 建築（ox, oy 是地面中心在圖上的位置） ---
    const HALL = { w: 360, h: 430, ox: 180, oy: 350 }, LIB = { w: 300, h: 270, ox: 150, oy: 195 }, GREEN = { w: 240, h: 230, ox: 120, oy: 165 };
    const HALL_WINDOWS = c => {                       // 校舍的窗，點燈術會單獨疊一層顏色
        const all = [];
        all.push(['L', -1.3, 1, 0, [[26, -26, 20, 34], [104, -26, 20, 34]]], ['R', 1.3, 1, 0, [[24, -26, 18, 32], [54, -26, 18, 32], [80, -26, 18, 32]]]);
        return all;
    };
    function hallLights(c, fill, line) {
        for (const [side, x, y, z, list] of HALL_WINDOWS()) face(c, side, x, y, z, () => list.forEach(([u, v, w, h]) => windowAt(c, u, v, w, h, fill, line)));
        const [px, py] = iso(-0.75, -0.55); windowAt(c, px - 4, py - 118, 15, 26, fill, line);
    }
    function hall() {
        return make(HALL.w, HALL.h, 1.9, c => {
            c.translate(HALL.ox, HALL.oy); const r = rng(5);
            tower(c, -0.75, -0.55, 0.62, 0, 208, 92, 31, true);
            // 鐘面
            const [px, py] = iso(-0.75, -0.55), cy = py - 172;
            disc(c, px, cy, 25, 26, '#d8a63e', LINE, 2.5); disc(c, px, cy, 20, 21, '#fffaf0', LINE, 1.5);
            for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; disc(c, px + Math.cos(a) * 16, cy + Math.sin(a) * 17, 1.3, 1.3, LINE); }
            c.strokeStyle = LINE; c.lineWidth = 2.6; c.beginPath(); c.moveTo(px, cy); c.lineTo(px - 7, cy - 6); c.moveTo(px, cy); c.lineTo(px + 6, cy - 13); c.stroke();
            box(c, -1.38, -1.08, 2.76, 2.16, 0, 8, ['#c9b08c', '#a98c71', '#e2cda6']);
            box(c, -1.3, -1, 2.6, 2, 6, 80, STONE);
            face(c, 'L', -1.3, 1, 0, () => bricks(c, 2, 133, -84, -10, '#dfc79c88', r));
            face(c, 'R', 1.3, 1, 0, () => bricks(c, 2, 102, -84, -10, '#b99a7a88', r));
            hallLights(c, WARM, LINE);
            face(c, 'L', -1.3, 1, 0, () => { door(c, 65, -6, 28, 46, '#a4503f'); c.fillStyle = '#e2cda6'; c.fillRect(45, -7, 40, 7); c.fillRect(41, -1, 48, 5); star(c, 65, -62, 9, '#ffd35a'); });
            gable(c, -1.3, -1, 2.6, 2, 86, 66, 0.16, TEAL, STONE[1]);
            face(c, 'R', 1.3, 1, 86, () => { disc(c, 52, -20, 12, 12, WARM, LINE, 2); c.lineWidth = 1.2; c.beginPath(); c.moveTo(40, -20); c.lineTo(64, -20); c.moveTo(52, -32); c.lineTo(52, -8); c.stroke(); });
            // 屋頂上的老虎窗
            const m = iso(-0.1, 0.62, 112); poly(c, [[m[0] - 13, m[1] - 4], [m[0], m[1] - 22], [m[0] + 13, m[1] + 9], [m[0] + 13, m[1] + 22], [m[0] - 13, m[1] + 9]], '#f7e9cb', LINE); disc(c, m[0], m[1] + 3, 6, 8, WARM, LINE);
            tower(c, 1.32, -0.98, 0.3, 0, 112, 56, 8); tower(c, -1.3, 1.02, 0.3, 0, 112, 56, 9);
            for (const [gx, gy] of [[1.32, -0.98], [-1.3, 1.02]]) { const [x, y] = iso(gx, gy); windowAt(c, x, y - 64, 11, 20); }
        });
    }
    function library() {
        return make(LIB.w, LIB.h, 1.9, c => {
            c.translate(LIB.ox, LIB.oy); const r = rng(9);
            box(c, -1.17, -1.02, 2.34, 2.04, 0, 8, ['#c9b08c', '#a98c71', '#e2cda6']);
            box(c, -1.1, -0.95, 2.2, 1.9, 6, 62, STONE);
            face(c, 'L', -1.1, 0.95, 0, () => { bricks(c, 2, 112, -66, -10, '#dfc79c88', r); door(c, 57, -6, 30, 44, '#2f6f77'); c.fillStyle = '#e2cda6'; c.fillRect(36, -7, 42, 7); windowAt(c, 20, -22, 19, 32); windowAt(c, 95, -22, 19, 32); });
            face(c, 'R', 1.1, 0.95, 0, () => { bricks(c, 2, 97, -66, -10, '#b99a7a88', r);
                // 牆上直接是一排書背
                c.fillStyle = '#6d4a3d'; c.fillRect(14, -56, 72, 36); const cols = ['#c8524a', '#e2a63c', '#3e8b88', '#f0dcae', '#7a5a86', '#d97a4e']; let u = 17; while (u < 80) { const w = 5 + r() * 5, h = 22 + r() * 9; c.fillStyle = cols[Math.floor(r() * 6)]; c.fillRect(u, -22 - h, w, h); u += w + 1; } c.strokeStyle = LINE; c.lineWidth = 2; c.strokeRect(14, -56, 72, 36); });
            // 屋頂是一本攤開倒蓋的大書：先畫書頁，再蓋書皮
            const z = 68, rise = 60, y0 = -0.95, d = 1.9, x1 = 1.18, o = 0.22;
            const E1 = iso(x1, y0 + d + 0.08, z), E2 = iso(x1, y0 - 0.08, z), T = iso(x1, 0, z + rise);
            poly(c, [E1, E2, T], '#fff6dc', LINE);
            for (let i = 1; i < 7; i++) { const k = i / 7; c.strokeStyle = '#d9c396'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(...mix(E1, E2, k * 0.5)); c.lineTo(...mix(T, mix(E1, E2, 0.5), k)); c.lineTo(...mix(E2, E1, k * 0.5)); c.stroke(); }
            const A = iso(-1.32, y0 + d + o, z - 8), B = iso(1.32, y0 + d + o, z - 8), C = iso(1.32, 0, z + rise + 4), D = iso(-1.32, 0, z + rise + 4), F = iso(1.32, y0 - 0.02, z + 2);
            poly(c, [A, B, C, D], grad(c, A[0], A[1], C[0], C[1], '#a93c3c', '#c9524a', '#d9665a'), LINE, 2);
            const inset = (p, q, s, t2, k) => mix(mix(p, q, k), mix(t2, s, k), k);
            poly(c, [inset(A, B, C, D, 0.08), mix(mix(B, A, 0.08), mix(C, D, 0.08), 0.08), mix(mix(C, D, 0.08), mix(B, A, 0.08), 0.08), mix(mix(D, C, 0.08), mix(A, B, 0.08), 0.08)], null, '#f3c65f', 2.4);
            poly(c, [B, C, [C[0], C[1] + 9], [B[0], B[1] + 9]], '#7f2b33', LINE); poly(c, [C, F, [F[0], F[1] + 9], [C[0], C[1] + 9]], '#6b2430', LINE); poly(c, [A, B, [B[0], B[1] + 7], [A[0], A[1] + 7]], '#7f2b33', LINE);
            const m = mix(mix(A, B, 0.5), mix(D, C, 0.5), 0.52); c.save(); c.translate(...m); c.transform(1, 0.5, -0.45, 0.72, 0, 0); disc(c, 0, 0, 25, 25, null, '#f3c65f', 2.6); star(c, 0, 0, 19, '#f3c65f'); c.restore();
            c.strokeStyle = '#7f2b33'; c.lineWidth = 7; c.beginPath(); c.moveTo(...D); c.lineTo(...C); c.stroke();
            // 門口的書堆
            const pile = (x, y, set) => set.forEach(([w, dd, col, shade], i) => { box(c, x + (i % 2) * 0.04, y, w, dd, i * 9, 9, ['#fff3d4', shade, col]); });
            pile(-0.75, 1.12, [[0.5, 0.36, '#3e8b88', '#2a6468'], [0.44, 0.34, '#e2a63c', '#b57d25'], [0.36, 0.3, '#c8524a', '#943636']]);
            pile(0.78, 1.14, [[0.46, 0.34, '#7a5a86', '#573d63'], [0.4, 0.3, '#d97a4e', '#a45433']]);
        });
    }
    function greenhouse() {
        return make(GREEN.w, GREEN.h, 1.9, c => {
            c.translate(GREEN.ox, GREEN.oy); const R = 1.12, rx = R * 73.5, ry = R * 36.8, wall = 26, H = 108, r = rng(4);
            const wallPath = () => { c.beginPath(); c.moveTo(-rx, -wall); c.lineTo(-rx, 0); c.ellipse(0, 0, rx, ry, 0, Math.PI, 0, true); c.lineTo(rx, -wall); c.ellipse(0, -wall, rx, ry, 0, 0, Math.PI); c.closePath(); };
            disc(c, 0, -wall, rx, ry, '#4f7f4b');
            // 裡面的植物
            for (let i = 0; i < 26; i++) { const a = r() * 6.3, q = r() * 0.8, x = Math.cos(a) * rx * q, y = -wall + Math.sin(a) * ry * q, h = 26 + r() * 50 * (1 - q * 0.6); c.strokeStyle = '#3d7a47'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 5, y - h / 2, x, y - h); c.stroke(); for (let k = 0.35; k <= 1; k += 0.22) { c.save(); c.translate(x, y - h * k); c.rotate(k * 9 % 2 < 1 ? -0.6 : 0.6); disc(c, k * 9 % 2 < 1 ? -7 : 7, 0, 9, 4.6, i % 2 ? '#5fa457' : '#86c065'); c.restore(); } if (i % 3 === 0) { for (let k = 0; k < 5; k++) disc(c, x + Math.cos(k * 1.26) * 5, y - h + Math.sin(k * 1.26) * 5, 4, 4, ['#ff9fae', '#ffd35a', '#fff2f5'][i % 9 / 3]); disc(c, x, y - h, 3, 3, '#e98a3a'); } }
            // 玻璃圓頂
            const dome = () => { c.beginPath(); c.moveTo(-rx, -wall); c.bezierCurveTo(-rx, -wall - H * 0.85, -rx * 0.55, -wall - H, 0, -wall - H); c.bezierCurveTo(rx * 0.55, -wall - H, rx, -wall - H * 0.85, rx, -wall); c.ellipse(0, -wall, rx, ry, 0, 0, Math.PI); c.closePath(); };
            dome(); c.fillStyle = grad(c, -rx, 0, rx, 0, '#e9fff388', '#bfeedd44', '#7fc3c077'); c.fill();
            c.save(); dome(); c.clip(); c.strokeStyle = '#fdfaf0'; c.lineWidth = 3;
            for (const k of [-0.62, 0, 0.62]) { c.beginPath(); c.moveTo(0, -wall - H); c.bezierCurveTo(k * rx * 1.3, -wall - H * 0.9, k * rx * 1.25, -wall - H * 0.2, k * rx * 1.16, -wall + ry * Math.sqrt(Math.max(0, 1 - (k * 1.16) ** 2))); c.stroke(); }
            c.beginPath(); c.ellipse(0, -wall - H * 0.52, rx * 0.93, ry * 0.86, 0, 0, Math.PI); c.stroke();
            c.fillStyle = '#ffffff66'; c.beginPath(); c.ellipse(-rx * 0.5, -wall - H * 0.6, 9, 28, 0.42, 0, 7); c.fill(); c.restore();
            dome(); c.strokeStyle = LINE; c.lineWidth = 2; c.stroke();
            wallPath(); c.fillStyle = grad(c, -rx, 0, rx, 0, '#f7e9cb', '#e6d0a8', '#b8987a'); c.fill(); c.strokeStyle = LINE; c.lineWidth = 2; c.stroke();
            c.strokeStyle = '#fdfaf0'; c.lineWidth = 5; c.beginPath(); c.ellipse(0, -wall, rx, ry, 0, 0, Math.PI); c.stroke();
            // 門（在前方偏左，對著廣場）
            c.save(); c.translate(-rx * 0.55, ry * 0.78); c.transform(1, 0.32, 0, 1, 0, 0); door(c, 0, 0, 26, 48, '#5a8f5c'); c.restore();
            star(c, 0, -wall - H - 12, 10, '#ffd35a'); c.strokeStyle = LINE; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -wall - H); c.lineTo(0, -wall - H - 4); c.stroke();
        });
    }

    // --- 小東西 ---
    function tree(kind) {
        const C = [['#3f7a5a', '#5a9c67', '#86c37a'], ['#c9676b', '#e78b87', '#ffb9ab'], ['#c98a2e', '#e7ad45', '#ffd67c']][kind];
        return make(100, 130, 2, c => { c.translate(50, 118); disc(c, 0, 0, 26, 9, '#35603a44'); c.fillStyle = '#7d5542'; c.strokeStyle = LINE; c.lineWidth = 2; c.beginPath(); c.moveTo(-7, 0); c.quadraticCurveTo(-3, -22, -5, -44); c.lineTo(5, -44); c.quadraticCurveTo(4, -20, 8, 0); c.closePath(); c.fill(); c.stroke();
            const blob = [[-20, -48, 20], [20, -50, 19], [0, -60, 25], [-12, -76, 19], [12, -80, 18], [0, -92, 14]];
            blob.forEach(([x, y, r]) => disc(c, x, y, r + 2, r + 2, LINE)); blob.forEach(([x, y, r]) => disc(c, x, y, r, r, C[0])); blob.forEach(([x, y, r]) => disc(c, x - 3, y - 4, r * 0.82, r * 0.78, C[1])); blob.forEach(([x, y, r]) => disc(c, x - 6, y - 8, r * 0.42, r * 0.34, C[2])); });
    }
    const lamp = () => make(30, 80, 2, c => { c.translate(15, 74); disc(c, 0, 0, 9, 4, '#35603a55'); c.strokeStyle = LINE; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -44); c.stroke(); c.strokeStyle = '#3e6f78'; c.lineWidth = 2.5; c.stroke(); poly(c, [[-8, -46], [8, -46], [6, -62], [-6, -62]], '#ffe39a', LINE, 2); poly(c, [[-10, -62], [10, -62], [0, -72]], '#2f8088', LINE, 2); });
    const pumpkin = () => make(44, 40, 2, c => { c.translate(22, 30); disc(c, 0, 4, 17, 6, '#35603a44'); for (const [x, w] of [[-9, 9], [9, 9], [0, 10]]) disc(c, x, -7, w, 12, x ? '#e07f33' : '#f39a45', LINE, 1.6); c.strokeStyle = '#5a7d3e'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, -18); c.quadraticCurveTo(1, -25, 6, -25); c.stroke(); });
    const stem = () => make(30, 60, 2, c => { c.translate(15, 57); c.strokeStyle = '#4d8a47'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -52); c.stroke(); for (const q of [-1, 1]) { c.save(); c.translate(0, -18 - q * 5); c.rotate(q * 0.5); disc(c, q * 8, 0, 8, 4, '#6fb158'); c.restore(); } });
    const sunflower = () => make(40, 40, 2, c => { c.translate(20, 20); for (let i = 0; i < 12; i++) { c.save(); c.rotate(i * Math.PI / 6); disc(c, 12, 0, 6.5, 3.6, i % 2 ? '#ffc93c' : '#ffdf78', '#c98a2e', 0.8); c.restore(); } disc(c, 0, 0, 8.5, 8.5, '#7a4a30', LINE, 1.2); disc(c, -3, -1, 1.3, 1.6, '#fff'); disc(c, 3, -1, 1.3, 1.6, '#fff'); });
    const flower = color => make(26, 34, 2, c => { c.translate(13, 32); c.strokeStyle = '#4d8a47'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -18); c.stroke(); for (let i = 0; i < 5; i++) disc(c, Math.cos(i * 1.257 - 1.57) * 5.5, -20 + Math.sin(i * 1.257 - 1.57) * 5.5, 4.8, 4.8, color); disc(c, 0, -20, 3.2, 3.2, '#ffd35a'); });
    const sprout = () => make(34, 34, 2, c => { c.translate(17, 32); c.strokeStyle = '#4d8a47'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(2, -10, 0, -18); c.stroke(); for (const q of [-1, 1]) { c.save(); c.translate(0, -18); c.rotate(q * 0.55); disc(c, q * 8, -2, 8.5, 5, '#8fd06a', '#4d8a47', 1.2); c.restore(); } });
    const book = color => make(40, 30, 2, c => { c.translate(20, 16); for (const q of [-1, 1]) { poly(c, [[0, 2], [q * 17, -5], [q * 17, 7], [0, 13]], color, LINE, 1.5); poly(c, [[0, -1], [q * 8, -7], [q * 15, -7], [q * 15, 4], [0, 10]], '#fff8e4', LINE, 1); c.strokeStyle = '#cbb68b'; c.lineWidth = 1; for (const k of [0, 4]) { c.beginPath(); c.moveTo(q * 4, 1 + k); c.lineTo(q * 12, -3 + k); c.stroke(); } } });
    const cat = () => make(50, 46, 2, c => { c.translate(25, 40); c.strokeStyle = LINE; c.lineWidth = 2; c.fillStyle = '#fff9ef'; c.beginPath(); c.moveTo(12, -6); c.quadraticCurveTo(24, -8, 19, -20); c.lineWidth = 6; c.stroke(); c.strokeStyle = '#fff9ef'; c.lineWidth = 3; c.stroke(); disc(c, 0, -7, 13, 9, '#fff9ef', LINE, 2); for (const q of [-1, 1]) poly(c, [[q * 5, -29], [q * 13, -34], [q * 13, -22]], '#fff9ef', LINE, 2); disc(c, 0, -20, 14, 11.5, '#fff9ef', LINE, 2); for (const q of [-1, 1]) { disc(c, q * 5, -20, 1.8, 2.4, LINE); disc(c, q * 9, -16, 2.6, 1.6, '#ffb9b0'); } c.strokeStyle = LINE; c.lineWidth = 1.5; c.beginPath(); c.arc(-2, -17, 2, 0, Math.PI); c.stroke(); c.beginPath(); c.arc(2, -17, 2, 0, Math.PI); c.stroke(); });

    // --- 星瞳：front/back × 站、左腳、右腳、施法、眨眼 ---
    function girl(pose) {
        const back = pose[0] === 'b', step = { 1: 1, 2: -1 }[pose[1]] || 0, cast = pose[1] === 'c', blink = pose[1] === 'k';
        return make(64, 88, 2.4, c => {
            c.translate(30, 82); const HAIR = '#b98f6d', HAIR_D = '#94694f', SKIN = '#ffe6d4', CAPE = '#2f7f88', CAPE_D = '#1f5f69', bob = step ? -1.5 : 0;
            // 腳
            for (const q of [-1, 1]) { const lift = step === q ? 4 : 0, dx = q * 5 + step * q * 1.5; c.fillStyle = '#4b3b55'; c.fillRect(dx - 2.8, -15 - lift, 5.6, 11); disc(c, dx + 1, -3 - lift, 5, 3.4, '#8a4b3d', LINE, 1.4); }
            c.translate(0, bob);
            const hairBack = () => { c.beginPath(); c.moveTo(-15, -52); c.bezierCurveTo(-22, -34, -18, -20, -14, -15); c.quadraticCurveTo(0, -9, 14, -15); c.bezierCurveTo(18, -20, 21, -34, 15, -52); c.closePath(); c.fillStyle = back ? HAIR : HAIR_D; c.fill(); c.strokeStyle = LINE; c.lineWidth = 1.6; c.stroke(); };
            if (!back) hairBack();
            // 斗篷
            c.beginPath(); c.moveTo(-6, -34); c.quadraticCurveTo(-15, -24, -14, -13); c.quadraticCurveTo(0, -8, 14, -13); c.quadraticCurveTo(15, -24, 6, -34); c.closePath(); c.fillStyle = grad(c, -14, 0, 14, 0, CAPE, CAPE_D); c.fill(); c.strokeStyle = LINE; c.lineWidth = 1.8; c.stroke();
            c.strokeStyle = '#ffd35a'; c.lineWidth = 2; c.beginPath(); c.moveTo(-13, -15.5); c.quadraticCurveTo(0, -10.5, 13, -15.5); c.stroke();
            if (!back) { c.strokeStyle = CAPE_D; c.lineWidth = 1.4; c.beginPath(); c.moveTo(2, -31); c.lineTo(3, -12); c.stroke(); poly(c, [[-7, -34], [2, -29], [9, -34], [5, -37], [-4, -37]], '#fff8ec', LINE, 1.2); star(c, 2.5, -29, 4.4, '#ffd35a'); }
            // 手
            if (cast) { c.strokeStyle = LINE; c.lineWidth = 7.5; c.beginPath(); c.moveTo(10, -26); c.lineTo(21, -39); c.stroke(); c.strokeStyle = CAPE; c.lineWidth = 5; c.stroke(); disc(c, 22, -40.5, 3, 3, SKIN, LINE, 1); c.strokeStyle = '#7d5542'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(21, -39); c.lineTo(27, -58); c.stroke(); star(c, 28, -62, 5.5, '#ffe07a'); }
            else for (const q of [-1, 1]) disc(c, q * 13.5, -17 + step * q * 2, 2.8, 2.8, SKIN, LINE, 1.1);
            if (back) hairBack();
            // 頭
            if (!back) {
                disc(c, 0, -48, 15.5, 14.5, SKIN, LINE, 1.7);
                for (const q of [-1, 1]) {
                    const x = 3 + q * 6.2;
                    if (blink) { c.strokeStyle = LINE; c.lineWidth = 1.8; c.beginPath(); c.arc(x, -47, 2.6, 0.2, Math.PI - 0.2); c.stroke(); }
                    else { disc(c, x, -46.5, 2.7, 3.7, '#6b4332'); disc(c, x + 0.8, -48, 1.1, 1.3, '#fff'); disc(c, x - 0.7, -45, 0.6, 0.7, '#ffd9b0'); }
                    disc(c, 3 + q * 9.6, -42.3, 2.4, 1.4, '#ffb3a6');
                }
                c.strokeStyle = LINE; c.lineWidth = 1.4; c.beginPath(); c.arc(3, -42.5, 1.9, 0.2, Math.PI - 0.2); c.stroke();
                // 瀏海與鬢髮
                c.beginPath(); c.moveTo(-15.5, -46); c.bezierCurveTo(-17, -64, 16, -66, 16, -46); c.quadraticCurveTo(14, -53, 9, -54); c.quadraticCurveTo(8, -51, 5, -50.5); c.quadraticCurveTo(4, -54, 1, -55); c.quadraticCurveTo(-2, -50, -7, -49.5); c.quadraticCurveTo(-7, -53, -9, -54); c.quadraticCurveTo(-13, -51, -15.5, -46); c.closePath(); c.fillStyle = HAIR; c.fill(); c.strokeStyle = LINE; c.lineWidth = 1.5; c.stroke();
                for (const q of [-1, 1]) { c.beginPath(); c.moveTo(q * 14.5, -50); c.quadraticCurveTo(q * 19, -38, q * 14.5, -26); c.quadraticCurveTo(q * 11, -36, q * 13, -50); c.closePath(); c.fillStyle = HAIR; c.fill(); c.stroke(); }
            } else { disc(c, 0, -49, 15.5, 14, HAIR, LINE, 1.6); c.beginPath(); c.moveTo(-14.5, -46); c.bezierCurveTo(-19, -34, -16, -22, -13, -16); c.quadraticCurveTo(0, -11, 13, -16); c.bezierCurveTo(16, -22, 19, -34, 14.5, -46); c.fillStyle = HAIR; c.fill(); c.strokeStyle = HAIR_D; c.lineWidth = 1.4; for (const x of [-7, 0, 7]) { c.beginPath(); c.moveTo(x, -44); c.quadraticCurveTo(x * 1.25, -30, x, -17); c.stroke(); } }
            // 白色報童帽
            c.beginPath(); c.moveTo(-17, -55); c.bezierCurveTo(-24, -70, -8, -77, 2, -76); c.bezierCurveTo(16, -76, 22, -66, 17, -55); c.quadraticCurveTo(0, -62, -17, -55); c.closePath(); c.fillStyle = grad(c, -18, 0, 18, 0, '#fffdf6', '#efe3d2'); c.fill(); c.strokeStyle = LINE; c.lineWidth = 1.8; c.stroke();
            c.strokeStyle = '#d3c3ad'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(1, -75); c.quadraticCurveTo(-6, -68, -7, -60); c.moveTo(1, -75); c.quadraticCurveTo(8, -68, 8, -60); c.stroke(); disc(c, 1, -76, 2.4, 1.8, '#efe3d2', LINE, 1.2);
            if (!back) { c.beginPath(); c.moveTo(-12, -57.5); c.quadraticCurveTo(4, -65, 19, -56); c.quadraticCurveTo(6, -57, -12, -57.5); c.fillStyle = '#e3d3bd'; c.fill(); c.strokeStyle = LINE; c.lineWidth = 1.5; c.stroke(); star(c, 12, -65, 4.2, '#ffd35a'); }
        });
    }

    // --- 天空與遠方 ---
    const sky = () => make(16, 512, 1, c => { const g = c.createLinearGradient(0, 0, 0, 512); [[0, '#28527a'], [0.3, '#4d86a4'], [0.56, '#9fc0bd'], [0.74, '#f6d2a4'], [0.88, '#f7b089'], [1, '#e08e83']].forEach(s => g.addColorStop(...s)); c.fillStyle = g; c.fillRect(-2, -2, 24, 520); });
    function cloud(seed) {
        return make(300, 120, 1.3, c => { const r = rng(seed), b = Array.from({ length: 13 }, (_, i) => [40 + i * 18 + r() * 8, 78 - Math.sin(i / 12 * Math.PI) * 30 - r() * 12, 18 + Math.sin(i / 12 * Math.PI) * 18 + r() * 6]);
            b.forEach(([x, y, q]) => disc(c, x, y + 6, q, q * 0.82, '#e9a99b')); b.forEach(([x, y, q]) => disc(c, x, y, q, q * 0.84, '#ffe3cd')); b.forEach(([x, y, q]) => disc(c, x - 3, y - 5, q * 0.8, q * 0.62, '#fff6ea')); });
    }
    function far(kind) {                               // 霧裡的島：書海島、風之島
        return make(220, 230, 1.5, c => { c.translate(110, 96); const r = rng(kind + 60), rx = 84, ry = 26;
            const pts = [[-rx, 0]]; for (let i = 1; i < 12; i++) { const k = i / 12; pts.push([-rx + k * rx * 2, 14 + Math.sin(k * Math.PI) * (62 + r() * 44)]); } pts.push([rx, 0]);
            poly(c, pts, grad(c, 0, 0, 0, 110, '#7d8fa0', '#9fb3b8')); disc(c, 0, 0, rx, ry, '#a9c6a8');
            if (kind === 0) for (const [x, h, w] of [[-44, 46, 20], [-14, 74, 24], [22, 54, 22], [50, 32, 18]]) { c.fillStyle = '#b48f86'; c.fillRect(x - w / 2, -h, w, h + 6); for (let y = -h + 4; y < 0; y += 11) for (let u = x - w / 2 + 2; u < x + w / 2 - 3; u += 4) { c.fillStyle = ['#d8a08c', '#e6c79b', '#8fb0ac', '#efe2c6'][Math.floor(r() * 4)]; c.fillRect(u, y, 3, 8); } }
            else { poly(c, [[-14, 4], [14, 4], [9, -52], [-9, -52]], '#efe0cb'); poly(c, [[-13, -52], [13, -52], [0, -72]], '#c98f86'); disc(c, -46, -8, 15, 13, '#93b795'); disc(c, 46, -7, 17, 14, '#93b795'); disc(c, 58, -14, 11, 11, '#a5c5a2'); } });
    }
    const blades = () => make(110, 110, 1.5, c => { c.translate(55, 55); for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * Math.PI / 2); poly(c, [[0, -2], [46, -9], [46, 5], [0, 2]], '#fbf3e4', '#b99a8c', 1.4); c.restore(); } disc(c, 0, 0, 5, 5, '#c98f86'); });
    const rock = seed => make(60, 60, 1.6, c => { c.translate(30, 22); const r = rng(seed); poly(c, [[-20, 0], [-12, 16 + r() * 8], [0, 32], [10, 15 + r() * 8], [20, 0]], grad(c, 0, 0, 0, 30, '#a87563', '#5f3f4e')); disc(c, 0, 0, 20, 8, '#93c463', '#5c8f4a', 1.5); });

    // --- 特效貼圖 ---
    const glow = () => make(128, 128, 1, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#ffffffff'); g.addColorStop(0.25, '#ffffff99'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    const dot = () => make(24, 24, 1, c => { const g = c.createRadialGradient(12, 12, 0, 12, 12, 12); g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#ffffffdd'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(0, 0, 24, 24); });
    const spark = () => make(36, 36, 1, c => star(c, 18, 18, 17, '#fff', 4, 0.2));
    const drop = () => make(14, 26, 1.5, c => { c.beginPath(); c.moveTo(7, 1); c.quadraticCurveTo(14, 15, 7, 24); c.quadraticCurveTo(0, 15, 7, 1); c.fillStyle = '#bfe9ff'; c.fill(); disc(c, 5.5, 17, 1.6, 3, '#fff'); });
    const petal = () => make(16, 12, 1.5, c => disc(c, 8, 6, 7, 4.4, '#fff'));
    const clod = () => make(20, 18, 1.5, c => poly(c, [[3, 6], [10, 1], [17, 6], [15, 14], [6, 16]], '#8c6047', '#5f3f35'));
    const beam = () => make(120, 320, 0.8, c => { c.globalAlpha = 1; const g = c.createLinearGradient(0, 320, 0, 0); g.addColorStop(0, '#ffffffcc'); g.addColorStop(1, '#ffffff00'); poly(c, [[56, 320], [64, 320], [120, 0], [0, 0]], g); });
    const circle = () => make(260, 260, 1.5, c => { c.translate(130, 130); c.strokeStyle = '#fff'; c.fillStyle = '#fff'; for (const [r, w] of [[122, 4], [108, 2], [66, 2.5]]) { c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); } c.lineWidth = 2.5; starPath(c, 0, 0, 107, 8, 0.62); c.stroke(); starPath(c, 0, 0, 64, 5, 0.42); c.stroke(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + 0.2, x = Math.cos(a) * 92, y = Math.sin(a) * 92; if (i % 2) star(c, x, y, 7, '#fff', 4, 0.3); else { c.beginPath(); c.arc(x, y, 5, a, a + 4.2); c.stroke(); } } });
    const raincloud = () => make(190, 90, 1.5, c => { const b = [[40, 56, 24], [70, 44, 32], [108, 40, 34], [142, 52, 27], [92, 60, 30]]; b.forEach(([x, y, r]) => disc(c, x, y + 4, r, r * 0.8, '#5f86a0')); b.forEach(([x, y, r]) => disc(c, x, y, r, r * 0.8, '#8fb4c6')); b.forEach(([x, y, r]) => disc(c, x - 4, y - 6, r * 0.66, r * 0.46, '#c4dee6')); });
    const shade = () => make(80, 40, 1, c => { c.save(); c.scale(1, 0.5); const g = c.createRadialGradient(40, 40, 0, 40, 40, 40); g.addColorStop(0, '#23402b88'); g.addColorStop(0.6, '#23402b55'); g.addColorStop(1, '#23402b00'); c.fillStyle = g; c.fillRect(0, 0, 80, 80); c.restore(); });
    const lightsOnly = () => make(HALL.w, HALL.h, 1.9, c => { c.translate(HALL.ox, HALL.oy); hallLights(c, '#fff', null); });

    return { iso, rng, setQuality: q => { quality = q; }, ISLAND, ISLAND_R, HALL, LIB, GREEN, edge, island, hall, library, greenhouse, tree, lamp, pumpkin, stem, sunflower, flower, sprout, book, cat, girl, sky, cloud, far, blades, rock, glow, dot, spark, drop, petal, clod, beam, circle, raincloud, shade, lightsOnly };
})();
