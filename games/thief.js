// === 麻糬偷了什麼 ===
// 出門前把東西一樣樣放進包包。麻糬會伸手偷，拍到就救回來；蓋上包包時牠一定還會再偷一樣。
// 最後點出少掉的東西。越後面東西越多、掉得越快、貓掌越多，還會混進很像的東西。
const THIEF_SETS = [
    ['🔑', '📱', '👛', '🎧', '☂️', '🕶️'],
    ['📕', '📗', '📘', '📙', '✏️', '🖊️'],
    ['🍎', '🍅', '🍊', '🍑', '🍙', '🍘'],
    ['🧢', '👒', '🧣', '🧤', '🧦', '👟'],
    ['💊', '🩹', '🧴', '🪥', '💄', '🪞'],
    ['🔋', '🔌', '💾', '💿', '📷', '📹'],
    ['⌚', '⏰', '🧭', '🪙', '💳', '🎫'],
];
const THIEF_NAMES = { '🔑': '鑰匙', '📱': '手機', '👛': '零錢包', '🎧': '耳機', '☂️': '雨傘', '🕶️': '墨鏡' };

if (typeof Arcade !== 'undefined') Arcade.add({
    id: 'thief', name: '麻糬偷了什麼', stall: '失物招領攤', who: 'cat', color: '#3fae8a', unit: '關',
    rule: '記住放進包包的東西。貓掌伸進來就拍掉它！最後點出少了哪幾樣。',
    keys: '空白鍵拍貓掌、數字鍵 1–9 選答案',
    icon(c) {
        Art.round(c, 20, 40, 56, 46, 10, '#d9645a', '#4a2530', 3);
        c.strokeStyle = '#4a2530'; c.lineWidth = 5; c.beginPath(); c.arc(48, 40, 15, Math.PI, 0); c.stroke();
        Art.round(c, 62, 56, 30, 18, 9, '#fff6e6', '#4a3540', 3);
        Art.cat(c, 30, 26, 17, '#fff6e6', 'happy');
    },
    start(g) {
        const count = Math.min(12, 5 + Math.floor((g.level - 1) * 0.7));
        const gap = Math.max(0.6, 1.15 - (g.level - 1) * 0.06);
        const paws = Math.min(3, 1 + Math.floor(g.level / 3));
        const sets = Math.max(2, THIEF_SETS.length - Math.floor(g.level / 3));    // 越後面越常抽同一組
        const pool = Art.shuffle(THIEF_SETS).slice(0, g.level < 4 ? THIEF_SETS.length : sets).flat();
        const bag = Art.shuffle(pool).slice(0, count);
        const extras = Art.shuffle(pool.filter(x => !bag.includes(x))).slice(0, 6);
        // 哪幾樣之後有貓掌（不在第一樣之前）
        const pawAt = new Set(Art.shuffle(Array.from({ length: count - 2 }, (_, i) => i + 2)).slice(0, paws));
        const inside = [], stolen = [], sent = new Set();
        let lastTaken = false;
        let t = 0, shown = 0, phase = 'drop', clock = 0.6, paw = null, drop = null, choices = [], picked = [], slaps = 0, flash = 0, lid = 0, reveal = 0;

        const NEED = () => stolen.length;
        function takeOne() {
            const i = Math.floor(Math.random() * inside.length);
            stolen.push(...inside.splice(i, 1));
        }
        function slap() {
            if (!paw || paw.hit) return;
            paw.hit = true; slaps++; flash = 0.35;
            g.sfx('meow'); g.shake(8); g.burst(paw.x, paw.y, ['#fff6e6', '#ffd166'], 14, 160); g.float('拍到了！', paw.x, paw.y - 40, '#ffe7a8', 24);
        }
        function ask() {
            phase = 'ask'; picked = [];
            const present = Art.shuffle(inside).slice(0, Math.max(0, 6 - stolen.length));
            choices = Art.shuffle([...stolen, ...present, ...extras.slice(0, 9 - stolen.length - present.length)]);
            g.sfx('swish');
        }
        const cell = i => ({ x: 40 + (i % 3) * 100, y: 250 + Math.floor(i / 3) * 92, w: 80, h: 80 });
        function pick(i) {
            if (phase !== 'ask' || i < 0 || i >= choices.length || picked.includes(i)) return;
            picked.push(i);
            const right = stolen.includes(choices[i]);
            if (!right) {
                phase = 'reveal'; reveal = 0; g.sfx('bad'); g.shake(10);
                return;
            }
            g.sfx('good'); g.burst(cell(i).x + 40, cell(i).y + 40, ['#8fe3b0', '#fff'], 12);
            if (picked.length === NEED()) {
                phase = 'done';
                g.sfx('win');
                g.end({ score: g.level, next: true, title: '全部找回來了！', line: slaps ? `還拍掉 ${slaps} 次貓掌，手很快嘛。` : '記性真好喵。下次本喵會偷得更小心。' });
            }
        }
        const emoji = (c, ch, x, y, size) => Art.text(c, ch, x, y, size, '#fff');
        return {
            hud: () => `第 ${g.level} 關`,
            get phase() { return phase; }, get paw() { return paw; }, get stolen() { return stolen; }, get choices() { return choices; }, pick, slap,
            update(dt) {
                t += dt; flash = Math.max(0, flash - dt);
                if (phase === 'drop') {
                    clock -= dt;
                    if (drop) { drop.age += dt; if (drop.age >= gap * 0.75) { inside.push(drop.item); g.tone(300, 0.08, { type: 'sine', vol: 0.2 }); drop = null; } }
                    if (paw) {
                        paw.age += dt;
                        if (paw.hit) { if (paw.age > paw.until + 0.3) paw = null; else paw.x += 300 * dt; }
                        else if (paw.age >= paw.until) { takeOne(); g.sfx('pop'); g.float('被偷走一樣！', 180, 330, '#ff9aa8', 20); paw = null; }
                    }
                    if (clock <= 0 && !drop && !paw) {
                        if (shown && pawAt.has(shown) && !sent.has(shown) && inside.length) {
                            sent.add(shown);
                            paw = { age: 0, until: Math.max(0.75, 1.3 - g.level * 0.05), x: 300, y: 470, hit: false };
                            g.tone(180, 0.2, { type: 'sine', slide: 260, vol: 0.2 });
                        } else if (shown < count) {
                            drop = { item: bag[shown], age: 0 }; shown++; clock = gap;
                            g.sfx('tap');
                        } else { phase = 'close'; }
                    }
                } else if (phase === 'close') {
                    lid += dt;
                    if (lid > 0.5 && !lastTaken) { lastTaken = true; takeOne(); g.sfx('pop'); }
                    if (lid > 1.6) ask();
                } else if (phase === 'reveal') {
                    reveal += dt;
                    if (reveal > 1.6) { phase = 'done'; g.sfx('lose'); g.end({ score: null, text: `少了 ${stolen.join(' ')}`, title: '猜錯了喵', line: '本喵藏得很好吧？看一次就記住，需要一點練習喵。' }); }
                }
            },
            down(x, y) {
                if (phase === 'drop' && paw && Math.abs(x - paw.x) < 90 && Math.abs(y - paw.y) < 60) slap();
                if (phase === 'ask') pick(choices.findIndex((_, i) => Art.inside(x, y, cell(i))));
            },
            key(name, isDown) {
                if (!isDown) return;
                if (name === 'space') slap();
                if (/^[1-9]$/.test(name)) pick(Number(name) - 1);
            },
            draw(c) {
                Art.sky(c, '#1f6f68', '#0f3b47');
                for (let x = 0; x < 360; x += 40) { c.fillStyle = '#ffffff0d'; c.fillRect(x, 0, 20, 600); }
                Art.round(c, 16, 20, 328, 56, 16, '#fff3dc');
                const msg = { drop: `記住這些東西！${shown} / ${count}`, close: '蓋起來……咦？', ask: `少了 ${NEED()} 樣，點出來（${picked.length} / ${NEED()}）`, reveal: '其實被偷走的是……', done: '' }[phase];
                Art.text(c, msg, 180, 48, 18, '#2a3b35', { bold: true });

                if (phase === 'ask') {
                    choices.forEach((ch, i) => {
                        const b = cell(i), on = picked.includes(i);
                        Art.round(c, b.x, b.y + 5, b.w, b.h, 18, '#0b2a31');
                        Art.round(c, b.x, b.y, b.w, b.h, 18, on ? '#8fe3b0' : '#fff3dc');
                        emoji(c, ch, b.x + 40, b.y + 42, 40);
                    });
                    Art.face(c, 'cat', 180, 164, 46);
                    Art.text(c, '本喵什麼都沒拿喵', 180, 228, 16, '#fff3dc', { bold: true });
                    return;
                }
                if (phase === 'reveal' || phase === 'done') {
                    Art.cat(c, 180, 250, 80, '#fff6e6', 'happy');
                    Art.round(c, 70, 360, 220, 90, 20, '#fff3dc');
                    emoji(c, stolen.join(' '), 180, 406, 38);
                    return;
                }
                // 包包
                Art.cat(c, 316, 138, 26, '#fff6e6', paw && !paw.hit ? 'happy' : 'calm');
                c.strokeStyle = '#3a1f2a'; c.lineWidth = 12; c.beginPath(); c.arc(180, 410, 56, Math.PI, 0); c.stroke();
                Art.round(c, 70, 404, 220, 150, 26, '#d9645a', '#3a1f2a', 4);
                Art.round(c, 92, 430, 176, 14, 7, '#b84c46');
                Art.text(c, '包包', 180, 500, 30, '#fff3dc', { bold: true });
                if (phase === 'close') Art.round(c, 70, 404 - Math.max(0, 0.45 - lid) * 140, 220, 56, 20, '#b84c46', '#3a1f2a', 4);
                if (drop) {
                    const k = Math.min(1, drop.age / (gap * 0.75)), y = 150 + k * k * 270, size = 60 - k * 18;
                    Art.circle(c, 180, y, size * 0.75, '#fff3dc');
                    emoji(c, drop.item, 180, y + 3, size);
                    if (THIEF_NAMES[drop.item] && k < 0.7) Art.text(c, THIEF_NAMES[drop.item], 180, y + 60, 16, '#fff3dc', { bold: true });
                }
                if (paw) {
                    const slide = paw.hit ? 1 : Math.min(1, paw.age / 0.25), x = 360 - (360 - paw.x) * slide, y = paw.y;
                    paw.drawX = x;
                    Art.round(c, x, y - 22, 420 - x, 44, 22, '#fff6e6', '#4a3540', 3);
                    Art.circle(c, x + 4, y, 30, '#fff6e6', '#4a3540', 3);
                    for (const [dx, dy] of [[-14, -12], [-19, 3], [-12, 16]]) Art.circle(c, x + dx, y + dy, 6, '#f7a8a8');
                    if (!paw.hit) Art.text(c, '快拍！', x, y - 46, 20, '#ffd166', { bold: true, stroke: '#3a1f2a' });
                }
                if (flash) { c.globalAlpha = flash; c.fillStyle = '#fff'; c.fillRect(0, 0, 360, 600); c.globalAlpha = 1; }
            },
        };
    },
});
