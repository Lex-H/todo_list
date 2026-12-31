// === 全場跟我揮 ===
// 你是觀眾席裡的一根應援棒：跟著拍子往左、右、上揮，副歌前換成舞台的顏色，全黑時不要動。
// 三首原創曲子都用程式合成。時間一律以聲音的時鐘為準，並扣掉對拍測到的延遲。
const Cheer = (() => {
    const BARS = 32, VERSE = 2, CHORUS = 10, CALL = 18, DARK = 22, LAST = 23, END = 31;
    // 旋律用音階的第幾音寫（1 = 主音，8 = 高八度，0 = 休息），一小節八格
    const SONGS = [
        { name: '第一顆星', bpm: 104, root: 261.63, verse: [1, 5, 6, 4], chorus: [4, 5, 3, 6], density: [1, 2], colors: [[CHORUS, 1], [LAST, 2]],
            a: ['30500650', '20702050', '10603010', '40060400'], b: ['60806540', '70905700', '50703057', '60806000'] },
        { name: '夜市跑跑跑', bpm: 122, root: 293.66, verse: [6, 4, 1, 5], chorus: [1, 5, 6, 4], density: [2, 2.5], colors: [[6, 2], [CHORUS, 1], [LAST, 0], [27, 2]],
            a: ['60680860', '40640460', '35053010', '20520700'], b: ['80850580', '90750279', '80608068', '46080640'] },
        { name: '一百萬瓦的願望', bpm: 138, root: 329.63, verse: [6, 5, 4, 3], chorus: [4, 1, 5, 6], density: [2, 3], colors: [[6, 1], [CHORUS, 2], [14, 0], [LAST, 1], [27, 2]],
            a: ['68086080', '57075020', '46064010', '35073057'], b: ['86468080', '85358050', '97579070', '68608098'] },
    ];
    const PATTERNS = {
        1: ['L.R.', 'R.L.', 'L.U.', 'R.U.'],
        2: ['LRL.', 'RLRU', 'L.RU', 'LRUU', 'RLU.'],
        3: ['L.R.L.R.', 'L.R.LRU.', 'LRL.R.U.', 'U.L.R.LR', 'RLR.U.U.'],
    };
    const SCALE = [0, 2, 4, 5, 7, 9, 11];
    const pitch = (root, degree) => root * 2 ** ((SCALE[(degree - 1) % 7] + 12 * Math.floor((degree - 1) / 7)) / 12);
    const isChorus = bar => (bar >= CHORUS && bar < CALL) || (bar >= LAST && bar < END);

    // 譜面：{beat, dir, echo}，echo 是要憑記憶重複的拍子
    function chart(song, seed) {
        const r = Art.rng(seed), notes = [], calls = [];
        const pick = d => { const list = PATTERNS[d]; return list[Math.floor(r() * list.length)]; };
        const put = (list, bar, pattern, extra) => [...pattern].forEach((ch, i) => {
            if (ch !== '.') list.push({ beat: bar * 4 + i * 4 / pattern.length, dir: ch, ...extra });
        });
        for (let bar = VERSE; bar < END; bar++) {
            if (bar === DARK) continue;
            if (bar >= CALL && bar < DARK) {
                if ((bar - CALL) % 2 === 0) {
                    const p = pick(Math.min(2, Math.ceil(song.density[0])));
                    put(calls, bar, p); put(notes, bar + 1, p, { echo: true });
                }
                continue;
            }
            const d = song.density[isChorus(bar) ? 1 : 0];
            put(notes, bar, pick(d % 1 ? (r() < 0.5 ? Math.floor(d) : Math.ceil(d)) : d));
        }
        return { notes, calls };
    }

    // 合成第 step 個八分音符
    function sound(g, song, step, when, spb) {
        const bar = Math.floor(step / 8), s = step % 8;
        if (bar > END) return;
        if (bar === END) {
            if (s === 0) { [1, 3, 5, 8].forEach(d => g.tone(pitch(song.root, d), 2.4, { when, vol: 0.14 })); g.noise(1.2, { when, vol: 0.12, freq: 6000, type: 'highpass' }); }
            return;
        }
        if (bar === DARK) { if (s === 0) g.tone(pitch(song.root / 2, 5), spb * 3.8, { type: 'sine', when, vol: 0.12 }); if (s >= 6) g.noise(0.08, { when, vol: 0.16, freq: 1800 }); return; }
        const chorus = isChorus(bar), call = bar >= CALL && bar < DARK;
        const base = bar < VERSE ? 0 : chorus ? (bar >= LAST ? LAST : CHORUS) : VERSE;
        const k = (bar - base) % 4, chord = (chorus ? song.chorus : song.verse)[k];
        if (s % 4 === 0 || (chorus && s % 2 === 0)) g.tone(130, 0.16, { type: 'sine', slide: 42, vol: 0.5, when });
        if (s % 4 === 2 && bar >= 1) g.noise(0.12, { when, vol: 0.2, freq: 1900 });
        if (!call) g.noise(0.03, { when, vol: s % 2 ? 0.07 : 0.04, freq: 8000, type: 'highpass' });
        if (s % 2 === 0 || chorus) g.tone(pitch(song.root / 4, chord + (s === 6 ? 4 : 0)), spb * 0.45, { type: 'triangle', when, vol: 0.32 });
        if (s === 0 || (chorus && s === 4)) [0, 2, 4].forEach(d => g.tone(pitch(song.root / 2, chord + d), spb * (chorus ? 1.8 : 3.4), { type: 'triangle', when, vol: 0.07 }));
        const n = bar < VERSE || call ? 0 : Number((chorus ? song.b : song.a)[k][s]);
        if (n) { g.tone(pitch(song.root, n), spb * 0.62, { type: 'square', when, vol: chorus ? 0.085 : 0.065 }); if (chorus) g.tone(pitch(song.root * 2, n), spb * 0.4, { type: 'sine', when, vol: 0.05 }); }
    }
    return { BARS, VERSE, CHORUS, CALL, DARK, LAST, END, SONGS, chart, sound, pitch };
})();

if (typeof Arcade !== 'undefined') Arcade.add({
    id: 'cheer', name: '全場跟我揮', stall: '星瞳的露天舞台', who: 'girl', color: '#c06bf0', unit: '關',
    rule: '箭頭到圓圈時，照方向滑一下！舞台變色就換成一樣的顏色，全場變暗時不要動。',
    keys: '方向鍵揮棒、1–3 換顏色',
    icon(c) {
        c.save(); c.translate(48, 88);
        [[-0.5, '#ff6fa5'], [0, '#ffd34d'], [0.5, '#59c8ff']].forEach(([a, color]) => {
            c.save(); c.rotate(a);
            Art.round(c, -5, -34, 10, 32, 4, '#4a2530'); Art.round(c, -9, -78, 18, 48, 9, color, '#4a2530', 3);
            c.restore();
        });
        c.restore();
    },
    start(g) {
        const COLORS = ['#ff6fa5', '#ffd34d', '#59c8ff'], NAMES = ['粉紅', '黃色', '藍色'];
        const ARROW = { L: Math.PI, R: 0, U: -Math.PI / 2 }, WORD = { L: '左', R: '右', U: '上' };
        const WINDOW = 0.18, RING = 74, LANE = 268;
        const index = (g.level - 1) % 3, song = Cheer.SONGS[index];
        const bpm = song.bpm * Math.min(1.25, 1 + Math.floor((g.level - 1) / 3) * 0.07), spb = 60 / bpm;
        const { notes, calls } = Cheer.chart(song, g.level * 97 + 5);
        const LEAD = 1.2;                                   // 第一拍之前的準備時間
        const SHAPES = [                                    // 謝幕時燈海排出的圖案（17 × 7）
            ['...###...###.....', '..#####.#####....', '..###########....', '...#########.....', '.....#####.......', '......###........', '.......#.........'],
            ['..#.........#....', '..##.......##....', '..###########....', '..##.#####.##....', '..#####.#####....', '...#########.....', '....#######......'],
            ['.......#.........', '......###........', '.#############...', '...#########.....', '....#######......', '...####.####.....', '..##.......##....'],
        ].map(rows => rows.map(r => '.' + r.slice(0, 16)));
        const total = notes.length + song.colors.length * 2 + 3;
        let offset = g.store.get('cheer_offset', null);
        let phase = offset === null ? 'calib' : 'song';
        let t = 0, origin = g.now(), lastNow = origin, stuck = 0, step = 0;
        let taps = [], clicks = 0;
        let points = 0, seen = 0, heat = 0.35, combo = 0, color = 0, stage = 0, moved = false, darkDone = false, ended = false;
        let wave = { dir: 'U', age: 9 }, word = null, anchor = null, fresh = false, lastDir = null;
        const colorDone = new Set();
        const inst = { manual: false };
        const heard = () => t - (offset || 0);              // 玩家現在「聽到」的時間
        const beat = () => (heard() - LEAD) / spb;

        function restart(next) { phase = next; t = 0; origin = g.now(); step = 0; }
        function clock(dt) {
            if (inst.manual) { t += dt; return; }
            const n = g.now();
            if (n !== lastNow) { if (stuck > 0.3) origin = n - t; stuck = 0; lastNow = n; t = Math.max(t, n - origin); }
            else if ((stuck += dt) > 0.3) t += dt;          // 聲音的時鐘沒在走（沒有音效裝置）就用畫面時間
        }
        function say(text, tint) { word = { text, tint, age: 0 }; }
        function score(value, weight = 1) {
            points += value * weight; seen += weight;
            heat = Art.clamp(heat + (value > 0 ? 0.05 * value : -0.09) * weight, 0.08, 1);
            combo = value > 0 ? combo + 1 : 0;
        }
        function hit(note, gap) {
            note.done = true;
            const perfect = Math.abs(gap) < 0.085 && !note.spoiled;
            score(perfect ? 1 : 0.7);
            say(perfect ? '超準！' : gap > 0 ? '慢一點點' : '快一點點', perfect ? '#fff3a8' : '#c9f0ff');
            g.noise(0.05, { vol: 0.12, freq: 4000 });
            g.burst(RING, LANE, [COLORS[color], '#fff'], perfect ? 12 : 6, 170);
        }
        function inDark() { const b = beat(); return b > Cheer.DARK * 4 + 0.6 && b < Cheer.LAST * 4 - 0.4; }
        function gesture(dir, first) {
            if (phase !== 'song' || ended) return;
            wave = { dir, age: 0 };
            if (inDark()) {
                if (!moved) { moved = true; say('噓！別動！', '#ff9aa8'); g.sfx('bad'); }
                return;
            }
            const now = heard();
            const open = notes.filter(n => !n.done && Math.abs(now - LEAD - n.beat * spb) < WINDOW);
            const match = open.find(n => n.dir === dir);
            if (match) return hit(match, now - LEAD - match.beat * spb);
            if (!open.length) return;
            if (first) { open[0].done = true; score(0); say(`是往${WORD[open[0].dir]}`, '#ff9aa8'); }
            else open[0].spoiled = true;                    // 揮回來的動作不算錯，但拿不到最高分
        }
        function dye(i) { if (phase === 'song' && i !== color) { color = i; g.sfx('tap'); } }
        function calibTap() {
            const gap = ((t - 0.6) % 0.6 + 0.6) % 0.6;      // 每 0.6 秒一聲，從 0.6 秒開始
            if (t > 1.5) taps.push(gap > 0.42 ? gap - 0.6 : gap);
            wave = { dir: 'U', age: 0 };
        }
        function calibEnd(skip) {
            const list = taps.slice().sort((a, b) => a - b);
            offset = !skip && list.length >= 4 ? Art.clamp(list[Math.floor(list.length / 2)], -0.03, 0.4) : 0.03;
            g.store.set('cheer_offset', offset);
            say(skip ? '直接開始！' : '對好拍了！', '#fff3a8');
            restart('song');
        }
        const dyeBox = i => ({ x: 20 + i * 110, y: 536, w: 100, h: 52 });
        const SKIP = { x: 110, y: 530, w: 140, h: 50 }, AGAIN = { x: 254, y: 60, w: 96, h: 44 };

        function arrow(c, x, y, dir, r, fill, ink = '#2a1240') {
            Art.circle(c, x, y, r, fill, '#fff', 2.5);
            c.save(); c.translate(x, y); c.rotate(ARROW[dir]);
            c.fillStyle = ink; c.beginPath(); c.moveTo(r * 0.62, 0); c.lineTo(-r * 0.1, -r * 0.55); c.lineTo(-r * 0.1, -r * 0.2); c.lineTo(-r * 0.55, -r * 0.2); c.lineTo(-r * 0.55, r * 0.2); c.lineTo(-r * 0.1, r * 0.2); c.lineTo(-r * 0.1, r * 0.55); c.fill();
            c.restore();
        }
        function stick(c, x, y, size, angle, tint) {
            c.save(); c.translate(x, y); c.rotate(angle);
            Art.round(c, -size * 0.12, -size * 0.35, size * 0.24, size * 0.4, size * 0.08, '#f2e9ff');
            c.shadowColor = tint; c.shadowBlur = 18;
            Art.round(c, -size * 0.17, -size, size * 0.34, size * 0.7, size * 0.17, tint);
            c.restore();
        }

        return Object.assign(inst, {
            hud: () => phase === 'calib' ? '對拍' : `${seen ? Math.round(points / seen * 100) : 0}%`,
            gesture, dye, notes, total, beat,
            get state() { return { phase, t, points, seen, heat, color, stage, offset, moved }; },
            pause() { anchor = null; },
            resume() { origin = g.now() - t; lastNow = g.now(); stuck = 0; },
            update(dt) {
                clock(dt);
                wave.age += dt;
                if (word && (word.age += dt) > 0.7) word = null;
                if (phase === 'calib') {
                    while (0.6 + clicks * 0.6 < t + 0.15 && clicks < 12) { g.tone(clicks % 4 ? 880 : 1320, 0.06, { type: 'square', vol: 0.2, when: Math.max(0, 0.6 + clicks * 0.6 - t) }); clicks++; }
                    if (t > 0.6 + 12 * 0.6) calibEnd(false);
                    return;
                }
                // 往前排 0.2 秒的聲音；落後太多（剛從暫停回來）就跳過
                for (;;) {
                    const at = LEAD + step * spb / 2;
                    if (at > t + 0.2) break;
                    if (at > t - 0.05) Cheer.sound(g, song, step, Math.max(0, at - t), spb);
                    step++;
                }
                const b = beat(), now = heard() - LEAD;
                for (const n of notes) if (!n.done && now - n.beat * spb > WINDOW) { n.done = true; score(0); say('漏拍', '#ff9aa8'); }
                for (const n of calls) if (!n.shown && b >= n.beat) { n.shown = true; g.tone(Cheer.pitch(song.root * 2, { L: 3, R: 5, U: 8 }[n.dir]), 0.18, { type: 'sine', vol: 0.25 }); }
                for (const [bar, want] of song.colors) {
                    if (b >= bar * 4 - 7) { if (!colorDone.has(bar)) stage = want; }
                    if (b >= bar * 4 + 0.3 && !colorDone.has(bar)) {
                        colorDone.add(bar);
                        const ok = color === want;
                        score(ok ? 1 : 0, 2);
                        say(ok ? '全場同色！' : `要換${NAMES[want]}喔`, ok ? '#fff3a8' : '#ff9aa8');
                        if (ok) g.burst(180, 420, [COLORS[want], '#fff'], 40, 300);
                    }
                }
                if (!darkDone && b >= Cheer.LAST * 4 - 0.4) { darkDone = true; score(moved ? 0 : 1, 3); if (!moved) say('忍住了！', '#fff3a8'); }
                if (!ended && b > Cheer.END * 4 + 7) {
                    ended = true;
                    const pct = Math.round(points / total * 100), pass = pct >= 60;
                    g.end({ score: pass ? g.level : null, next: pass, text: pass ? undefined : `${pct}%`, title: pass ? (pct >= 90 ? '全場為你發光！' : '好棒的燈海！') : '燈海差一點點', line: pass ? `《${song.name}》完成度 ${pct}%。我在台上看到你了！` : '完成度到 60% 就過關。覺得一直偏快或偏慢，開頭可以按「重新對拍」。' });
                }
            },
            down(x, y) {
                if (phase === 'calib') { if (Art.inside(x, y, SKIP)) calibEnd(true); else calibTap(); return; }
                if (beat() < 6 && Art.inside(x, y, AGAIN)) { taps = []; clicks = 0; restart('calib'); return; }
                for (let i = 0; i < 3; i++) if (Art.inside(x, y, dyeBox(i))) return dye(i);
                anchor = { x, y }; fresh = true; lastDir = null;
            },
            move(x, y, pressed) {
                if (!pressed || !anchor) return;
                // 同方向繼續滑時把起點往前帶，往回揮 24 像素就算下一下
                if (lastDir === 'L') anchor.x = Math.min(anchor.x, x);
                if (lastDir === 'R') anchor.x = Math.max(anchor.x, x);
                if (lastDir === 'U') anchor.y = Math.min(anchor.y, y);
                const dx = x - anchor.x, dy = y - anchor.y;
                if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
                const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'L' : 'R') : dy < 0 ? 'U' : 'D';
                anchor = { x, y }; lastDir = dir;
                if (dir !== 'D') { gesture(dir, fresh); fresh = false; }
            },
            up() { anchor = null; },
            key(name, isDown) {
                if (!isDown) return;
                if (phase === 'calib') { if (name === 'space') calibTap(); if (name === 'enter') calibEnd(true); return; }
                const dir = { left: 'L', right: 'R', up: 'U' }[name];
                if (dir) gesture(dir, true);
                if (/^[1-3]$/.test(name)) dye(Number(name) - 1);
            },
            draw(c) {
                const b = beat(), bar = Math.floor(b / 4), pulse = 1 - (((b % 1) + 1) % 1);
                const dark = phase === 'song' && b >= Cheer.DARK * 4 && b < Cheer.LAST * 4 - 0.1, finale = phase === 'song' && b >= Cheer.END * 4;
                const tint = COLORS[stage];
                Art.sky(c, dark ? '#04030a' : '#241046', dark ? '#04030a' : '#0f0726');
                // 舞台燈光
                if (!dark) {
                    c.save(); c.globalCompositeOperation = 'lighter';
                    for (let i = 0; i < 5; i++) {
                        const x = 36 + i * 72, sway = g.calm ? 0 : Math.sin(b * Math.PI / 4 + i) * 60;
                        const beam = c.createLinearGradient(x, 0, x + sway, 235);
                        beam.addColorStop(0, tint + '88'); beam.addColorStop(1, tint + '00');
                        c.fillStyle = beam; c.beginPath(); c.moveTo(x - 6, 0); c.lineTo(x + 6, 0); c.lineTo(x + sway + 44, 235); c.lineTo(x + sway - 44, 235); c.fill();
                    }
                    c.restore();
                    Art.round(c, 0, 206, 360, 14, 0, tint); Art.round(c, 0, 218, 360, 10, 0, '#1a0b33');
                    Art.face(c, 'girl', 180, 142 - (g.calm ? 0 : pulse * 5), 56, tint);
                }

                // 觀眾席燈海；謝幕時排出圖案
                const lit = finale ? Math.max(0.15, points / total) : heat, shape = SHAPES[index];
                for (let row = 0; row < 7; row++) for (let col = 0; col < 17; col++) {
                    const order = ((col * 7 + row * 11) % 17 + Math.hypot(col - 8, (row - 6) * 1.4) * 1.6) / 31;
                    let on = order < lit, hue = COLORS[(col + row) % 3 === 0 ? (stage + 1) % 3 : stage];
                    if (finale) { const inShape = shape[row][col] === '#'; on = order < lit + 0.25; hue = inShape ? '#fff6c2' : tint; if (!inShape) c.globalAlpha = 0.28; }
                    const sway = g.calm || dark ? 0 : Math.sin(b * Math.PI + col * 0.25) * 4, x = 20 + col * 20 + sway, y = 336 + row * 21;
                    if (dark) c.globalAlpha = 0.25;
                    Art.round(c, x - 3, y - 8, 6, 14, 3, on ? hue : '#3a2a5c');
                    c.globalAlpha = 1;
                }

                if (phase === 'calib') {
                    Art.round(c, 20, 236, 320, 74, 18, '#fff3dc');
                    Art.text(c, '先對個拍：聽到「嗒」就點一下', 180, 260, 18, '#3a1c55', { bold: true, width: 300 });
                    Art.text(c, `還有 ${Math.max(0, Math.ceil((0.6 + 12 * 0.6 - t) / 0.6))} 下，藍牙耳機也能對準`, 180, 288, 15, '#6b5580');
                    stick(c, 180, 500, 110, 0, wave.age < 0.15 ? '#fff' : COLORS[0]);
                    Art.round(c, SKIP.x, SKIP.y, SKIP.w, SKIP.h, 16, '#4b2f78'); Art.text(c, '跳過', 180, 556, 18, '#fff', { bold: true });
                    return;
                }

                // 節拍軌道
                if (!dark && !finale) {
                    Art.round(c, 8, LANE - 34, 344, 68, 34, '#160a2ee6', '#6d4aa8', 2);
                    Art.circle(c, RING, LANE, 28 + (g.calm ? 0 : pulse * 3), null, '#fff', 4);
                    for (const n of notes) {
                        const x = RING + (n.beat - b) * 92;
                        if (n.done || x > 384 || x < 12) continue;
                        if (n.echo) { Art.circle(c, x, LANE, 23, '#8d6bd1', '#fff', 2.5); Art.text(c, '?', x, LANE + 1, 26, '#fff', { bold: true }); }
                        else arrow(c, x, LANE, n.dir, 23, { L: '#ff9ec2', R: '#8fdcff', U: '#ffe07a' }[n.dir]);
                    }
                }

                // 提示字
                const next = song.colors.find(([at]) => b >= at * 4 - 7 && b < at * 4 + 0.3);
                let tip = '';
                if (b < 4) tip = `《${song.name}》`;
                else if (b < 8) tip = '箭頭到圓圈就揮！';
                if (next) tip = color === next[1] ? `${NAMES[next[1]]}，準備好了！` : `換${NAMES[next[1]]}！`;
                if (bar === Cheer.CALL || bar === Cheer.CALL + 2) tip = '看我揮，記起來！';
                if (bar === Cheer.CALL + 1 || bar === Cheer.CALL + 3) tip = '換你！';
                if (dark) tip = '全場熄燈，別動！';
                if (finale) tip = '謝謝大家！';
                if (tip) Art.text(c, tip, 180, dark ? 268 : 40, 26, '#fff', { bold: true, stroke: '#1a0b33' });
                if (bar === Cheer.CALL || bar === Cheer.CALL + 2) {
                    const group = calls.filter(n => Math.floor(n.beat / 4) === bar);
                    group.forEach((n, i) => { if (b >= n.beat - 0.05) arrow(c, 180 + (i - (group.length - 1) / 2) * 66, 196, n.dir, 29, '#ffe07a'); });
                }
                if (b < 6 && b > -9) { Art.round(c, AGAIN.x, AGAIN.y, AGAIN.w, AGAIN.h, 14, '#4b2f78'); Art.text(c, '重新對拍', AGAIN.x + 48, AGAIN.y + 23, 15, '#fff', { bold: true }); }

                // 自己的應援棒
                const swing = Math.max(0, 1 - wave.age / 0.28), lean = { L: -1.05, R: 1.05, U: 0 }[wave.dir] * swing;
                if (!finale) stick(c, 180, 526 - (wave.dir === 'U' ? swing * 36 : 0), 100, lean, dark ? '#4a3a70' : COLORS[color]);
                if (word) Art.text(c, word.text, 180, 392 - word.age * 26, 26, word.tint, { bold: true, stroke: '#1a0b33' });
                if (combo >= 5 && !dark && !finale) Art.text(c, `連續 ${combo}`, 52, 214 - 24, 16, '#fff', { bold: true, stroke: '#1a0b33' });

                COLORS.forEach((tone, i) => {
                    const box = dyeBox(i);
                    if (dark) c.globalAlpha = 0.25;
                    Art.round(c, box.x, box.y, box.w, box.h, 16, tone, i === color ? '#fff' : null, 5);
                    Art.text(c, NAMES[i], box.x + 50, box.y + 27, 18, '#2a1240', { bold: true });
                    c.globalAlpha = 1;
                });
            },
        });
    },
});
