// === 星環迴路 ===
// 八格的星環，每回合從三張牌選一張放上去，光會走 16 格觸發經過的牌。
// 這回合的分數 = 電力 × 倍率，八個回合都要達到目標。目標由 tools/orbit-balance.js 模擬後決定。
const Orbit = (() => {
    const SLOTS = 8, ROUNDS = 8, STEPS = 16, MAX_STEPS = 40;
    const CARDS = {
        star:   { name: '星塵', color: '#ffd34d', rare: 3, text: '電力 +6' },
        moon:   { name: '月亮', color: '#c9c2ff', rare: 3, text: '倍率 +1' },
        comet:  { name: '彗星', color: '#ff9b5e', rare: 3, text: '電力 +3，每次亮起永久再 +1' },
        echo:   { name: '回音', color: '#7be0d6', rare: 2, text: '重複上一張牌的效果' },
        mirror: { name: '鏡子', color: '#9fd0ff', rare: 2, text: '電力 +4，光掉頭往回走' },
        hole:   { name: '黑洞', color: '#a56bff', rare: 2, text: '吃掉下一格的牌，永久 +15 電力' },
        lone:   { name: '旅人', color: '#8fe39a', rare: 2, text: '每有一個空格，電力 +4' },
        twin:   { name: '雙子', color: '#ff8fc0', rare: 2, text: '電力 +5，左右每有一張雙子再 +10' },
        prism:  { name: '稜鏡', color: '#6ee7ff', rare: 2, text: '電力 + 目前倍率 × 4' },
        relay:  { name: '接力', color: '#ffe07a', rare: 1, text: '倍率 +1，光多走 1 格' },
        nova:   { name: '超新星', color: '#ff6b6b', rare: 1, text: '倍率 × 1.3' },
        seed:   { name: '星種', color: '#b7e36b', rare: 2, text: '電力 +2，放滿 3 回合後變成 +24' },
    };
    const make = (type, round) => ({ type, power: { comet: 3, hole: 0 }[type] || 0, born: round });

    // 觸發一張牌；回傳這次的說明
    function fire(ring, i, dir, card, s, round) {
        const before = s.charge, mult = s.mult;
        if (card.type === 'star') s.charge += 6;
        else if (card.type === 'moon') s.mult += 1;
        else if (card.type === 'comet') { s.charge += card.power; card.power += 1; }
        else if (card.type === 'mirror') s.charge += 4;
        else if (card.type === 'hole') s.charge += card.power;
        else if (card.type === 'lone') s.charge += 4 * ring.filter(c => !c).length;
        else if (card.type === 'twin') s.charge += 5 + 10 * [i + 1, i + SLOTS - 1].filter(j => ring[j % SLOTS]?.type === 'twin').length;
        else if (card.type === 'prism') s.charge += Math.round(s.mult * 4);
        else if (card.type === 'relay') { s.mult += 1; s.left = Math.min(s.left + 1, MAX_STEPS - s.walked); }
        else if (card.type === 'nova') s.mult = Math.round(s.mult * 13) / 10;
        else if (card.type === 'seed') s.charge += round - card.born >= 3 ? 24 : 2;
        const gain = Math.round(s.charge - before), up = Math.round((s.mult - mult) * 10) / 10;
        return gain ? `+${gain}` : up ? `倍率 +${up}` : '';
    }
    // 跑一回合。會改 ring（彗星長大、黑洞吃牌）；frames 給畫面播放
    function run(ring, round, dir = 1, blocked = [], frames) {
        const s = { charge: 0, mult: 1, left: STEPS, walked: 0 };
        let at = 0, last = null, lastAt = 0;
        while (s.left > 0) {
            s.left--; s.walked++;
            const card = ring[at];
            let label = '', eaten = -1;
            if (card && card.type === 'echo') { if (last) label = fire(ring, lastAt, dir, last, s, round); }
            else if (card) {
                if (card.type === 'hole') {
                    const next = (at + dir + SLOTS) % SLOTS;
                    if (ring[next] && ring[next].type !== 'hole') { ring[next] = null; card.power += 15; eaten = next; }
                }
                label = fire(ring, at, dir, card, s, round); last = card; lastAt = at;
                if (card.type === 'mirror') dir = -dir;
            }
            frames?.push({ at, label, eaten, charge: s.charge, mult: s.mult, left: s.left, ring: ring.map(c => c && { ...c }) });
            at = (at + dir + SLOTS) % SLOTS;
            while (blocked.includes(at)) at = (at + dir + SLOTS) % SLOTS;
        }
        return Math.round(s.charge * s.mult);
    }
    function draw(random, first) {
        const pool = Object.keys(CARDS).flatMap(k => Array(CARDS[k].rare).fill(k)), out = first ? ['star'] : [];
        while (out.length < 3) { const k = pool[Math.floor(random() * pool.length)]; if (!out.includes(k)) out.push(k); }
        return out;
    }
    const BASE = [8, 16, 42, 95, 165, 260, 380, 520];
    function setup(level) {
        const blocked = level >= 4 ? [level % 2 ? 3 : 5].concat(level >= 8 ? [level % 2 ? 6 : 2] : []) : [];
        const scale = Math.min(2.2, 1 + (level - 1) * 0.12) * (blocked.length ? 1.12 : 1);
        return { blocked, flip: level >= 3, targets: BASE.map((v, i) => { const x = i > 1 ? v * scale : i ? Math.min(24, v * scale) : v; return x < 40 ? Math.round(x) : Math.round(x / 5) * 5; }) };
    }
    const dirOf = (conf, round) => conf.flip && round % 2 ? -1 : 1;
    return { SLOTS, ROUNDS, CARDS, make, run, draw, setup, dirOf };
})();

if (typeof Arcade !== 'undefined') Arcade.add({
    id: 'orbit', name: '星環迴路', stall: '老機台攤', who: 'boy', color: '#3f6fd8', unit: '關',
    rule: '每回合挑一張牌放進星環，光會繞著跑，讓牌一張張亮起。電力 × 倍率要達到目標，撐過八回合！',
    keys: '1–3 選牌、方向鍵移動、空白鍵放下、上鍵換一批',
    icon(c) {
        c.strokeStyle = '#4a2530'; c.lineWidth = 5; c.beginPath(); c.arc(48, 48, 32, 0, Math.PI * 2); c.stroke();
        ['#ffd34d', '#ff6b6b', '#6ee7ff', '#a56bff', '#8fe39a', '#ff9b5e'].forEach((color, i) => {
            const a = i * Math.PI / 3; Art.circle(c, 48 + Math.cos(a) * 32, 48 + Math.sin(a) * 32, 10, color, '#4a2530', 3);
        });
        Art.star(c, 48, 48, 14, '#ffc83d');
    },
    start(g) {
        const conf = Orbit.setup(g.level), CX = 180, CY = 262, R = 116;
        let ring = Array(Orbit.SLOTS).fill(null), round = 0, phase = 'pick', offer = Orbit.draw(Math.random, true), rerolls = 2;
        let sel = -1, look = -1, cursor = 0, keyboard = false, frames = [], frame = 0, clock = 0, fast = false, total = 0, wait = 0, t = 0;
        const glow = Array(Orbit.SLOTS).fill(0);
        const pos = i => { const a = -Math.PI / 2 + i * Math.PI / 4; return { x: CX + Math.cos(a) * R, y: CY + Math.sin(a) * R }; };
        const box = i => ({ x: 12 + i * 114, y: 456, w: 108, h: 132 });
        const SWAP = { x: 254, y: 406, w: 96, h: 42 };

        function choose(i) { if (phase === 'pick') { sel = i; look = -1; g.sfx('tap'); } }
        function swap() {
            if (phase !== 'pick' || !rerolls) return;
            rerolls--; sel = -1; offer = Orbit.draw(Math.random); g.sfx('swish');
        }
        function put(i) {
            if (phase !== 'pick' || conf.blocked.includes(i)) return;
            if (sel < 0) { look = i; return; }
            ring[i] = Orbit.make(offer[sel], round);
            frames = [];
            total = Orbit.run(ring, round, Orbit.dirOf(conf, round), conf.blocked, frames);
            phase = 'run'; frame = -1; clock = 0.25; fast = false; sel = -1; look = -1;
            g.sfx('pop');
        }
        function next() {
            if (total < conf.targets[round]) {
                g.sfx('lose');
                g.end({ score: null, text: `${total} / ${conf.targets[round]}`, title: `停在第 ${round + 1} 回合`, line: ['倍率牌和電力牌要搭著放，只有一種長不大。', '兩面鏡子中間的牌，會被光來回照很多次。', '前面放彗星和星種，後面才追得上目標。'][round % 3] });
            } else if (round === Orbit.ROUNDS - 1) {
                g.end({ score: g.level, next: true, title: '星環全亮了！', line: `最後一回合 ${total} 分，目標 ${conf.targets[round]}。這個迴路接得漂亮。` });
            } else { round++; phase = 'pick'; offer = Orbit.draw(Math.random); }
        }
        // 十二種牌的圖案，畫在半徑 r 的圓裡
        function glyph(c, type, x, y, r) {
            const ink = '#1c1238';
            c.save(); c.translate(x, y); c.scale(r / 20, r / 20);
            Art.circle(c, 0, 0, 20, Orbit.CARDS[type].color, '#fff', 2);
            c.fillStyle = c.strokeStyle = ink; c.lineWidth = 3; c.lineCap = c.lineJoin = 'round';
            const line = (...p) => { c.beginPath(); p.forEach(([a, b], i) => i ? c.lineTo(a, b) : c.moveTo(a, b)); c.stroke(); };
            if (type === 'star') Art.star(c, 0, 1, 12, ink);
            if (type === 'moon') { Art.circle(c, 0, 0, 11, ink); Art.circle(c, 5, -4, 9, Orbit.CARDS.moon.color); }
            if (type === 'comet') { Art.circle(c, 5, 5, 6, ink); line([-10, -10], [0, 0]); line([-3, -12], [5, -4]); line([-12, -3], [-4, 5]); }
            if (type === 'echo') [5, 10].forEach(q => { c.beginPath(); c.arc(-5, 0, q, -0.9, 0.9); c.stroke(); Art.circle(c, -7, 0, 3, ink); });
            if (type === 'mirror') { line([-11, -5], [9, -5], [4, -10]); line([11, 5], [-9, 5], [-4, 10]); }
            if (type === 'hole') { Art.circle(c, 0, 0, 7, ink); c.beginPath(); c.ellipse(0, 0, 14, 5, -0.4, 0, Math.PI * 2); c.stroke(); }
            if (type === 'lone') { line([-5, 12], [-5, -11]); c.beginPath(); c.moveTo(-5, -11); c.lineTo(9, -6); c.lineTo(-5, 0); c.fill(); }
            if (type === 'twin') { Art.circle(c, -6, 0, 6, ink); Art.circle(c, 7, 0, 6, null, ink, 3); }
            if (type === 'prism') { c.beginPath(); c.moveTo(0, -12); c.lineTo(11, 0); c.lineTo(0, 12); c.lineTo(-11, 0); c.closePath(); c.stroke(); line([0, -12], [0, 12]); }
            if (type === 'relay') { line([-8, -8], [0, 0], [-8, 8]); line([2, -8], [10, 0], [2, 8]); }
            if (type === 'nova') Art.star(c, 0, 0, 14, ink, 0, 8, 0.45);
            if (type === 'seed') { line([0, 12], [0, -2]); c.beginPath(); c.ellipse(-5, -5, 7, 4, 0.7, 0, Math.PI * 2); c.fill(); c.beginPath(); c.ellipse(6, -8, 7, 4, -0.7, 0, Math.PI * 2); c.fill(); }
            c.restore();
        }
        const now = () => phase === 'run' && frame >= 0 ? frames[Math.min(frame, frames.length - 1)] : null;
        return {
            hud: () => `第 ${g.level} 關`,
            choose, put, swap, get state() { return { round, phase, offer, ring, total, targets: conf.targets, rerolls }; }, conf,
            update(dt) {
                t += dt;
                for (let i = 0; i < 8; i++) glow[i] = Math.max(0, glow[i] - dt * 3);
                if (phase !== 'run') return;
                if (wait > 0) { if ((wait -= dt * (fast ? 2.5 : 1)) <= 0) { wait = 0; next(); } return; }
                clock -= dt * (fast ? 4 : 1);
                if (clock > 0) return;
                frame++;
                const f = frames[frame];
                if (!f) {
                    const win = total >= conf.targets[round];
                    wait = 1.1; g.sfx(win ? 'good' : 'bad');
                    if (win) g.burst(CX, CY, ['#ffd34d', '#6ee7ff', '#ff8fc0'], 40, 280); else g.shake(8);
                    return;
                }
                clock = Math.max(0.09, 0.24 - frame * 0.008);
                glow[f.at] = 1;
                const p = pos(f.at);
                if (f.label) { g.float(f.label, p.x, p.y - 30, f.label[0] === '倍' ? '#ffb3d1' : '#ffe07a', 17); g.tone(330 * 2 ** (Math.min(frame, 24) / 12), 0.12, { vol: 0.2 }); }
                else g.tone(200, 0.04, { type: 'sine', vol: 0.1 });
                if (f.eaten >= 0) { const e = pos(f.eaten); g.burst(e.x, e.y, ['#a56bff', '#fff'], 16, 140); g.sfx('swish'); }
            },
            down(x, y) {
                keyboard = false;
                if (phase === 'run') { fast = true; return; }
                if (rerolls && Art.inside(x, y, SWAP)) return swap();
                for (let i = 0; i < 3; i++) if (Art.inside(x, y, box(i))) return choose(i);
                for (let i = 0; i < 8; i++) { const p = pos(i); if (Math.hypot(x - p.x, y - p.y) < 40) return put(i); }
                look = -1;
            },
            key(name, isDown) {
                if (!isDown) return;
                if (/^[1-3]$/.test(name)) choose(Number(name) - 1);
                if (name === 'left' || name === 'right') {
                    keyboard = true;
                    do cursor = (cursor + (name === 'right' ? 1 : 7)) % 8; while (conf.blocked.includes(cursor));
                    if (sel < 0) look = cursor;
                }
                if (name === 'up') swap();
                if (name === 'space' || name === 'enter') { if (phase === 'run') fast = true; else put(cursor); }
            },
            draw(c) {
                Art.sky(c, '#141a3d', '#0a0b1e'); Art.stars(c, 50, 9, '#8fa0ff', 440);
                const f = now(), cards = f ? f.ring : ring, dir = Orbit.dirOf(conf, round), goal = conf.targets[round];
                const sum = f ? Math.round(f.charge * f.mult) : 0, full = Math.min(1, sum / goal);
                Art.text(c, `第 ${round + 1} / 8 回合`, 20, 30, 18, '#c5ceff', { align: 'left', bold: true });
                Art.text(c, `目標 ${goal}`, 340, 30, 24, '#ffd34d', { align: 'right', bold: true });
                Art.round(c, 20, 54, 320, 16, 8, '#2a3166');
                if (full > 0.02) Art.round(c, 20, 54, 320 * full, 16, 8, full >= 1 ? '#8fe39a' : '#ffd34d');

                // 星環
                c.strokeStyle = '#36408a'; c.lineWidth = 14; c.beginPath(); c.arc(CX, CY, R, 0, Math.PI * 2); c.stroke();
                if (phase === 'pick') {                       // 光的起點與方向
                    const a = -Math.PI / 2 + dir * Math.PI / 8, x = CX + Math.cos(a) * R, y = CY + Math.sin(a) * R;
                    c.save(); c.translate(x, y); c.rotate(a + dir * Math.PI / 2); c.fillStyle = '#ffd34d';
                    c.beginPath(); c.moveTo(9, 0); c.lineTo(-6, -8); c.lineTo(-6, 8); c.fill(); c.restore();
                    Art.text(c, '起點', CX, CY - R - 46, 14, '#ffd34d', { bold: true });
                }
                for (let i = 0; i < 8; i++) {
                    const p = pos(i), card = cards[i];
                    if (conf.blocked.includes(i)) { Art.circle(c, p.x, p.y, 24, '#262a4d', '#4a5080', 2); Art.text(c, '✕', p.x, p.y + 1, 20, '#6f76ad'); continue; }
                    if (glow[i]) { c.globalAlpha = glow[i] * 0.7; Art.circle(c, p.x, p.y, 46, '#fff2a8'); c.globalAlpha = 1; }
                    const hot = (sel >= 0 && phase === 'pick') || (keyboard && cursor === i);
                    if (card) glyph(c, card.type, p.x, p.y, 30 + glow[i] * 5);
                    else Art.circle(c, p.x, p.y, 28, '#1c2350', hot ? '#ffd34d' : '#5a66b8', 2.5);
                    if (keyboard && cursor === i || look === i) Art.circle(c, p.x, p.y, 36, null, '#ffd34d', 3);
                    if (card && card.power) { Art.round(c, p.x + 8, p.y + 14, 32, 20, 10, '#0b0d22'); Art.text(c, String(card.power), p.x + 24, p.y + 25, 14, '#fff', { bold: true }); }
                    if (card && card.type === 'seed') { const left = 3 - (round - card.born); Art.round(c, p.x + 8, p.y + 14, 32, 20, 10, '#0b0d22'); Art.text(c, left > 0 ? `剩${left}` : '24', p.x + 24, p.y + 25, 13, '#fff', { bold: true }); }
                }
                // 中央：電力 × 倍率
                Art.text(c, '電力 × 倍率', CX, CY - 36, 14, '#aab4ff', { bold: true });
                Art.text(c, f ? `${Math.round(f.charge)} × ${Math.round(f.mult * 10) / 10}` : '0 × 1', CX, CY - 10, 22, '#fff', { bold: true, width: 150 });
                Art.text(c, String(sum), CX, CY + 28, 38, full >= 1 ? '#8fe39a' : '#ffd34d', { bold: true, width: 150 });

                // 說明列
                let info = sel >= 0 ? '點一格放下，可蓋掉舊牌' : '挑一張牌';
                if (look >= 0 && phase === 'pick') info = ring[look] ? `${Orbit.CARDS[ring[look].type].name}：${Orbit.CARDS[ring[look].type].text}` : '這格是空的，先挑一張牌';
                if (phase === 'run') info = wait ? (total >= goal ? '達標！' : '差一點……') : '點一下加速';
                Art.wrap(c, info, 15, phase === 'pick' && rerolls ? 222 : 330).forEach((s, i, all) => Art.text(c, s, 16, 428 + (i - (all.length - 1) / 2) * 20, 15, '#dfe4ff', { align: 'left', bold: true }));
                if (phase === 'pick' && rerolls) { Art.round(c, SWAP.x, SWAP.y, SWAP.w, SWAP.h, 14, '#36408a'); Art.text(c, `換一批 ${rerolls}`, SWAP.x + 48, SWAP.y + 22, 16, '#fff', { bold: true }); }

                offer.forEach((type, i) => {
                    const b = box(i), def = Orbit.CARDS[type];
                    if (phase !== 'pick') c.globalAlpha = 0.25;
                    Art.round(c, b.x, b.y, b.w, b.h, 16, sel === i ? '#fff3b8' : '#f4f1ff', sel === i ? '#ffd34d' : def.color, sel === i ? 5 : 3);
                    glyph(c, type, b.x + 26, b.y + 28, 17);
                    Art.text(c, def.name, b.x + 48, b.y + 29, 17, '#1c1238', { align: 'left', bold: true, width: 56 });
                    Art.wrap(c, def.text, 14, b.w - 16).forEach((s, k) => Art.text(c, s, b.x + 9, b.y + 64 + k * 19, 14, '#4a3d6b', { align: 'left' }));
                    c.globalAlpha = 1;
                });
            },
        };
    },
});
