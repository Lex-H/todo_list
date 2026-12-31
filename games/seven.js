// === 心裡數七秒 ===
// 按住按鈕，覺得過了指定秒數就放開。五題的總誤差越小越好，中間的東西都在害你數錯。
if (typeof Arcade !== 'undefined') Arcade.add({
    id: 'seven', name: '心裡數七秒', stall: '準時挑戰攤', who: 'girl', color: '#e0a321', unit: '秒', low: true,
    rule: '按住按鈕，覺得秒數到了就放開。一局五題，總誤差越小越好。小心有人搗亂！',
    keys: '按住空白鍵也可以',
    icon(c) {
        Art.circle(c, 48, 52, 36, '#fff', '#4a2530', 5);
        Art.round(c, 41, 6, 14, 10, 4, '#4a2530');
        c.strokeStyle = '#d63d3d'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(48, 52); c.lineTo(64, 34); c.stroke();
        Art.text(c, '7', 48, 68, 24, '#4a2530', { bold: true });
    },
    start(g) {
        const ROUNDS = [
            { s: 7, tip: '熱身：安靜地數' },
            { s: 5, tip: '麻糬要來亂喊了', shout: true },
            { s: 10, tip: '牆上的鐘怪怪的', clock: true },
            { s: 8, tip: '燈要熄了，按鈕會跑', dark: true, move: true },
            { s: 7, tip: '全部一起上', shout: true, clock: true, move: true },
        ];
        const CALLS = ['三！', '九！', '五喵！', '一！', '十二！', '快到了喵', '太久了喵', '二！', '七！'];
        let index = 0, holding = false, began = 0, t = 0, shown = null, total = 0, signed = 0, shout = null, nextShout = 0, spin = 0, spinSpeed = 1;
        const spot = () => {
            const r = ROUNDS[index];
            const e = holding && r.move ? (performance.now() - began) / 1000 : 0;
            return { x: 180 + Math.sin(e * 0.9) * (r.move ? 90 : 0), y: 456 + Math.sin(e * 1.7) * (r.move ? 36 : 0) };
        };
        function press() {
            if (holding || shown || index >= ROUNDS.length) return;
            holding = true; began = performance.now(); shout = null; nextShout = 1;
            g.sfx('tap');
        }
        function release() {
            if (!holding) return;
            holding = false;
            const took = (performance.now() - began) / 1000;
            if (took < 0.6) { g.float('要按住喔', 180, 380, '#fff', 18); return; }
            const off = took - ROUNDS[index].s;
            total += Math.abs(off); signed += off / ROUNDS[index].s;
            shown = { took, off };
            g.sfx(Math.abs(off) < 0.5 ? 'win' : Math.abs(off) < 1.2 ? 'good' : 'bad');
            if (Math.abs(off) < 0.5) g.burst(180, 270, ['#ffd166', '#fff', '#ff8fa8'], 40, 260);
        }
        function goNext() {
            if (!shown) return;
            shown = null; index++;
            if (index < ROUNDS.length) return g.sfx('tap');
            const bias = Math.round(signed / ROUNDS.length * 100);
            const score = Number(total.toFixed(2));
            g.end({ score, title: score < 3 ? '人體時鐘！' : score < 8 ? '時間感不錯' : '時間好難抓', line: bias === 0 ? '你的時間感剛剛好。' : bias < 0 ? `你的時間感快了 ${-bias}%，實際上還沒過那麼久喔。` : `你的時間感慢了 ${bias}%，出門時間記得抓寬一點喔。` });
        }
        return {
            hud: () => `第 ${Math.min(index + 1, 5)} / 5 題`,
            press, release, goNext, get index() { return index; }, get shown() { return shown; },
            update(dt) {
                t += dt;
                const r = ROUNDS[index];
                if (!r) return;
                if (r.clock && holding) { if (Math.random() < dt * 1.2) spinSpeed = [0.3, 0.6, 2, 3.2, -1][Math.floor(Math.random() * 5)]; }
                else spinSpeed = 1;
                if (holding) spin += dt * spinSpeed;
                if (holding && r.shout) {
                    nextShout -= dt;
                    if (nextShout <= 0) {
                        nextShout = 0.5 + Math.random() * 0.9;
                        shout = { text: CALLS[Math.floor(Math.random() * CALLS.length)], x: 70 + Math.random() * 220, y: 150 + Math.random() * 220, age: 0 };
                        g.tone(400 + Math.random() * 500, 0.1, { vol: 0.15 });
                    }
                }
                if (shout) { shout.age += dt; if (shout.age > 0.7) shout = null; }
            },
            down(x, y) {
                if (shown) return goNext();
                const s = spot();
                if (Math.hypot(x - s.x, y - s.y) < 84) press();
            },
            move(x, y, pressed) {
                if (!holding || !pressed) return;
                const s = spot();
                if (Math.hypot(x - s.x, y - s.y) > 120) release();
            },
            up() { release(); },
            pause() { holding = false; },
            key(name, isDown) {
                if (name !== 'space' && name !== 'enter') return;
                if (shown) { if (isDown) goNext(); return; }
                if (isDown) press(); else release();
            },
            draw(c) {
                const r = ROUNDS[Math.min(index, 4)];
                const dark = r.dark && holding;
                Art.sky(c, dark ? '#05040c' : '#ffcf6b', dark ? '#0b0918' : '#f08a5d');
                if (!dark) for (let i = 0; i < 12; i++) { c.fillStyle = '#ffffff1a'; c.beginPath(); c.moveTo(180, 250); c.arc(180, 250, 500, i * Math.PI / 6, i * Math.PI / 6 + 0.26); c.fill(); }
                Art.text(c, r.tip, 180, 40, 17, dark ? '#8a80b0' : '#5a2330', { bold: true });
                Art.text(c, `目標 ${r.s} 秒`, 180, 88, 44, dark ? '#fff3dc' : '#4a1d28', { bold: true });
                // 牆上的鐘
                const cy = 250;
                Art.circle(c, 180, cy, 82, dark ? '#1b1730' : '#fff8ea', '#4a1d28', 8);
                for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; Art.circle(c, 180 + Math.sin(a) * 68, cy - Math.cos(a) * 68, 3, '#4a1d28'); }
                if (shown) {
                    Art.text(c, `${shown.took.toFixed(2)}`, 180, cy - 8, 46, '#4a1d28', { bold: true });
                    Art.text(c, shown.off > 0 ? `多了 ${shown.off.toFixed(2)} 秒` : `少了 ${(-shown.off).toFixed(2)} 秒`, 180, cy + 34, 16, '#b23b56', { bold: true });
                } else if (r.clock && holding) {
                    c.save(); c.translate(180, cy); c.rotate(spin * Math.PI * 2 / 10);
                    c.strokeStyle = '#d63d3d'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -62); c.stroke(); c.restore();
                    Art.circle(c, 180, cy, 8, '#4a1d28');
                } else Art.text(c, holding ? '？' : '⏱', 180, cy + 4, 60, dark ? '#fff3dc' : '#4a1d28', { bold: true });
                if (shout && !shown) {
                    Art.round(c, shout.x - 56, shout.y - 22, 112, 44, 16, '#fff', '#4a3540', 3);
                    Art.text(c, shout.text, shout.x, shout.y + 1, 20, '#d63d3d', { bold: true });
                }
                if (r.shout) Art.cat(c, 46, 560, 30, '#fff6e6', holding ? 'happy' : 'calm');
                if (shown) {
                    Art.round(c, 80, 430, 200, 60, 18, '#4a1d28');
                    Art.text(c, index < 4 ? '下一題' : '看總成績', 180, 460, 22, '#fff3dc', { bold: true });
                    Art.text(c, `累計誤差 ${total.toFixed(2)} 秒`, 180, 520, 16, '#4a1d28', { bold: true });
                } else {
                    const s = spot(), size = holding ? 66 : 72;
                    Art.circle(c, s.x, s.y + 8, size, '#7a1f2c');
                    Art.circle(c, s.x, s.y + (holding ? 5 : 0), size, '#e8505b', '#fff3dc', 6);
                    Art.text(c, holding ? '數著…' : '按住', s.x, s.y + (holding ? 5 : 0), 30, '#fff', { bold: true });
                }
            },
        };
    },
});
