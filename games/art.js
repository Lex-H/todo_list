// === 小遊戲共用的畫圖工具 ===
window.Art = (() => {
    const FONT = "'Zen Maru Gothic', 'PingFang TC', 'Microsoft JhengHei', 'Noto Sans TC', system-ui, sans-serif";
    function text(c, str, x, y, size = 16, color = '#fff', { align = 'center', bold, stroke, base = 'middle', width } = {}) {
        c.font = `${bold ? 900 : 500} ${size}px ${FONT}`;
        c.textAlign = align;
        c.textBaseline = base;
        if (stroke) { c.lineJoin = 'round'; c.lineWidth = size / 4; c.strokeStyle = stroke; c.strokeText(str, x, y, width); }
        c.fillStyle = color;
        c.fillText(str, x, y, width);
    }
    // 依寬度折行，回傳每一行
    function wrap(c, str, size, width) {
        c.font = `500 ${size}px ${FONT}`;
        const lines = [''];
        for (const ch of str) {
            if (ch === '\n' || c.measureText(lines.at(-1) + ch).width > width) lines.push(ch === '\n' ? '' : ch);
            else lines[lines.length - 1] += ch;
        }
        return lines;
    }
    function round(c, x, y, w, h, r, fill, stroke, line = 2) {
        c.beginPath();
        c.roundRect(x, y, w, h, r);
        if (fill) { c.fillStyle = fill; c.fill(); }
        if (stroke) { c.strokeStyle = stroke; c.lineWidth = line; c.stroke(); }
    }
    function circle(c, x, y, r, fill, stroke, line = 2) {
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        if (fill) { c.fillStyle = fill; c.fill(); }
        if (stroke) { c.strokeStyle = stroke; c.lineWidth = line; c.stroke(); }
    }
    function star(c, x, y, r, fill, angle = 0, points = 5, inner = 0.48) {
        c.beginPath();
        for (let i = 0; i < points * 2; i++) {
            const a = angle - Math.PI / 2 + i * Math.PI / points, d = i % 2 ? r * inner : r;
            c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
        }
        c.closePath();
        c.fillStyle = fill;
        c.fill();
    }
    // 直向漸層背景
    function sky(c, top, bottom, w = 360, h = 600) {
        const grad = c.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, top);
        grad.addColorStop(1, bottom);
        c.fillStyle = grad;
        c.fillRect(-20, -20, w + 40, h + 40);
    }
    // 固定位置的星點，seed 相同就畫得一樣
    function stars(c, count, seed = 1, color = '#fff', h = 600) {
        const r = rng(seed);
        c.fillStyle = color;
        for (let i = 0; i < count; i++) {
            c.globalAlpha = 0.25 + r() * 0.6;
            c.beginPath(); c.arc(r() * 360, r() * h, 0.6 + r() * 1.3, 0, 7); c.fill();
        }
        c.globalAlpha = 1;
    }
    // 貓臉：mood = calm | happy | angry | sleep | shock
    function catFace(c, x, y, s, mood = 'calm', ink = '#4a3540', cheek = '#f7a8a8') {
        c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = s * 0.09; c.lineCap = 'round'; c.lineJoin = 'round';
        const ex = s * 0.42, ey = -s * 0.05;
        for (const side of [-1, 1]) {
            const px = x + ex * side, py = y + ey;
            c.beginPath();
            if (mood === 'happy') { c.arc(px, py + s * 0.08, s * 0.15, Math.PI, 0); c.stroke(); }
            else if (mood === 'sleep') { c.arc(px, py - s * 0.04, s * 0.15, 0, Math.PI); c.stroke(); }
            else if (mood === 'angry') { c.moveTo(px - s * 0.15 * side, py + s * 0.02); c.lineTo(px + s * 0.17 * side, py - s * 0.16); c.stroke(); c.beginPath(); c.arc(px, py + s * 0.05, s * 0.09, 0, 7); c.fill(); }
            else if (mood === 'shock') { c.arc(px, py, s * 0.17, 0, 7); c.fillStyle = '#fff'; c.fill(); c.stroke(); c.fillStyle = ink; c.beginPath(); c.arc(px, py, s * 0.06, 0, 7); c.fill(); }
            else { c.ellipse(px, py, s * 0.1, s * 0.13, 0, 0, 7); c.fill(); }
            c.fillStyle = cheek;
            c.globalAlpha *= 0.75;
            c.beginPath(); c.ellipse(x + s * 0.68 * side, y + s * 0.2, s * 0.16, s * 0.1, 0, 0, 7); c.fill();
            c.globalAlpha /= 0.75;
            c.fillStyle = ink;
        }
        c.beginPath();
        if (mood === 'shock') { c.ellipse(x, y + s * 0.3, s * 0.1, s * 0.15, 0, 0, 7); c.fill(); }
        else if (mood === 'angry') { c.moveTo(x - s * 0.14, y + s * 0.3); c.lineTo(x, y + s * 0.2); c.lineTo(x + s * 0.14, y + s * 0.3); c.stroke(); }
        else { c.arc(x - s * 0.1, y + s * 0.17, s * 0.1, 0, Math.PI); c.stroke(); c.beginPath(); c.arc(x + s * 0.1, y + s * 0.17, s * 0.1, 0, Math.PI); c.stroke(); }
    }
    // 坐著的圓貓，圖示和配角用
    function cat(c, x, y, r, color = '#fff6e6', mood = 'calm', ear = '#f7b7b2') {
        c.fillStyle = color; c.strokeStyle = '#4a3540'; c.lineWidth = r * 0.08; c.lineJoin = 'round';
        for (const side of [-1, 1]) {
            c.beginPath();
            c.moveTo(x + side * r * 0.85, y - r * 0.35);
            c.lineTo(x + side * r * 0.78, y - r * 1.15);
            c.lineTo(x + side * r * 0.2, y - r * 0.8);
            c.closePath();
            c.fillStyle = color; c.fill(); c.stroke();
            c.beginPath();
            c.moveTo(x + side * r * 0.72, y - r * 0.55);
            c.lineTo(x + side * r * 0.7, y - r * 0.95);
            c.lineTo(x + side * r * 0.38, y - r * 0.75);
            c.closePath();
            c.fillStyle = ear; c.fill();
        }
        c.beginPath(); c.ellipse(x, y, r, r * 0.88, 0, 0, 7); c.fillStyle = color; c.fill(); c.stroke();
        c.beginPath(); c.moveTo(x - r * 0.62, y - r * 0.55); c.quadraticCurveTo(x, y - r * 1.02, x + r * 0.62, y - r * 0.55); c.lineTo(x, y); c.closePath(); c.fill();
        catFace(c, x, y + r * 0.05, r * 0.85, mood);
    }
    // 角色頭像
    const faces = {};
    for (const who of ['girl', 'boy', 'cat']) { faces[who] = new Image(); faces[who].src = `img/${who}.webp`; }
    function face(c, who, x, y, r, ring = '#ffd98a') {
        circle(c, x, y, r + 3, ring);
        c.save();
        c.beginPath(); c.arc(x, y, r, 0, 7); c.clip();
        if (faces[who].complete && faces[who].naturalWidth) c.drawImage(faces[who], x - r, y - r, r * 2, r * 2);
        else { c.fillStyle = '#5a4a78'; c.fillRect(x - r, y - r, r * 2, r * 2); }
        c.restore();
    }
    // 可重現的亂數
    function rng(seed) {
        let a = (seed * 2654435761) >>> 0;
        return () => {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    const shuffle = (list, r = Math.random) => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const inside = (x, y, b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    return { FONT, text, wrap, round, circle, star, sky, stars, catFace, cat, face, rng, shuffle, clamp, inside };
})();
