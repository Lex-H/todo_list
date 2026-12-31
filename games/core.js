// === 小遊戲共用框架 ===
// 每款遊戲用 Arcade.add({...}) 註冊，畫在 360×600 的虛擬畫面上，由這裡負責縮放、輸入、音效、開始與結算畫面。
//
// 遊戲定義：{ id, name, stall, who: 'girl'|'boy'|'cat', rule: '一句話玩法', keys?: 'PC 按鍵說明',
//             unit?: '分', low?: true（分數越低越好）, start(g) → 實體 }
// 實體：{ update(dt), draw(c), down(x,y), move(x,y), up(x,y), key(name, isDown), hud?: () => '右上角文字' }，都可以省略。
// update 固定每 1/60 秒呼叫一次，同樣的操作會得到同樣的結果。
// 結束時呼叫 g.end({ score, title, line, next?: true })；level 由 g.level 讀取，過關後按「下一關」會加一。
window.Arcade = (() => {
    const W = 360, H = 600, STEP = 1 / 60;
    const games = [];
    const $ = id => document.getElementById(id);
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const store = {
        get(key, fallback) { try { return JSON.parse(localStorage.getItem('sw_games_' + key)) ?? fallback; } catch { return fallback; } },
        set(key, value) { try { localStorage.setItem('sw_games_' + key, JSON.stringify(value)); } catch {} },
    };

    const fmt = (def, v) => (def.unit === '關' ? `第 ${v} 關` : `${v}${def.unit || '分'}`);

    // --- 音效：全部即時合成，不載入檔案 ---
    let audio = null, master = null, muted = store.get('muted', false);
    function wake() {
        if (!audio) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            audio = new Ctx();
            master = audio.createGain();
            master.gain.value = muted ? 0 : 0.5;
            master.connect(audio.destination);
        }
        if (audio.state === 'suspended') audio.resume().catch(() => {});
    }
    // when：幾秒後播放；slide：結束時的頻率
    function tone(freq, length = 0.12, { type = 'triangle', vol = 0.3, when = 0, slide } = {}) {
        if (!audio) return;
        const at = audio.currentTime + when;
        const osc = audio.createOscillator(), gain = audio.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, at);
        if (slide) osc.frequency.exponentialRampToValueAtTime(slide, at + length);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(vol, at + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
        osc.connect(gain).connect(master);
        osc.start(at);
        osc.stop(at + length + 0.02);
    }
    let noiseBuffer = null;
    function noise(length = 0.1, { vol = 0.2, when = 0, freq = 1800, type = 'bandpass' } = {}) {
        if (!audio) return;
        if (!noiseBuffer) {
            noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
            const data = noiseBuffer.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        }
        const at = audio.currentTime + when;
        const src = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
        src.buffer = noiseBuffer;
        filter.type = type;
        filter.frequency.value = freq;
        gain.gain.setValueAtTime(vol, at);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
        src.connect(filter).connect(gain).connect(master);
        src.start(at, Math.random() * 0.5, length + 0.02);
    }
    const SFX = {
        tap: () => tone(520, 0.07, { vol: 0.18 }),
        good: () => { tone(660, 0.1); tone(990, 0.16, { when: 0.07 }); },
        bad: () => tone(200, 0.25, { type: 'sawtooth', vol: 0.12, slide: 90 }),
        win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { when: i * 0.09 })),
        lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.26, { when: i * 0.13, vol: 0.2 })),
        meow: () => { tone(620, 0.16, { type: 'sine', slide: 880 }); tone(860, 0.22, { type: 'sine', when: 0.14, slide: 480 }); },
        pop: () => tone(300, 0.09, { type: 'sine', slide: 720 }),
        boom: () => { noise(0.35, { vol: 0.4, freq: 300, type: 'lowpass' }); tone(120, 0.3, { type: 'sine', slide: 40, vol: 0.5 }); },
        swish: () => noise(0.12, { vol: 0.12, freq: 3000 }),
    };
    const sfx = name => SFX[name]?.();
    function setMuted(value) {
        muted = value;
        store.set('muted', muted);
        if (master) master.gain.value = muted ? 0 : 0.5;
        $('mute').textContent = muted ? '靜音' : '音效';
        $('mute').setAttribute('aria-pressed', String(!muted));
    }

    // --- 畫布 ---
    const canvas = $('stage'), c = canvas.getContext('2d');
    let scale = 1;
    function resize() {
        const box = $('play').getBoundingClientRect();
        if (!box.width) return;
        const pad = 2 * parseFloat(getComputedStyle($('play')).paddingTop);      // 桌機版外框要留的空間
        const fit = Math.min((box.width - pad) / W, (box.height - pad) / H);
        const ratio = Math.min(devicePixelRatio || 1, 2);
        scale = fit * ratio;
        canvas.style.width = W * fit + 'px';
        canvas.style.height = H * fit + 'px';
        canvas.width = Math.round(W * scale);
        canvas.height = Math.round(H * scale);
        $('housing').style.width = W * fit + 'px';
        $('housing').style.height = H * fit + 'px';
        if (inst) render();
    }
    new ResizeObserver(resize).observe($('play'));

    // --- 執行中的遊戲 ---
    let game = null, inst = null, g = null, running = false, last = 0, bank = 0, frame = 0;
    let parts = [], quake = 0, floats = [];

    function makeContext(def, level) {
        return {
            W, H, level, sfx, tone, noise, calm: calm.matches,
            now: () => (audio ? audio.currentTime : performance.now() / 1000),
            store: { get: (k, f) => store.get(def.id + '_' + k, f), set: (k, v) => store.set(def.id + '_' + k, v) },
            shake(power = 6) { if (!calm.matches) quake = Math.max(quake, power); },
            burst(x, y, colors = ['#ffd166', '#fff'], count = 14, speed = 150) {
                if (calm.matches) count = Math.ceil(count / 3);
                for (let i = 0; i < count; i++) {
                    const a = Math.random() * 7, v = speed * (0.3 + Math.random() * 0.7);
                    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.5 + Math.random() * 0.4, age: 0, r: 2 + Math.random() * 3, color: colors[i % colors.length] });
                }
                if (parts.length > 400) parts.splice(0, parts.length - 400);
            },
            float(text, x, y, color = '#ffe7a8', size = 20) { floats.push({ text, x, y, color, size, age: 0 }); },
            end(result) { finish(result); },
        };
    }

    function launch(def, level = 1) {
        game = def;
        g = makeContext(def, level);
        parts = []; floats = []; quake = 0;
        inst = def.start(g);
        $('street').hidden = true;
        $('room').hidden = false;
        $('gname').textContent = def.name;
        resize();
    }

    function open(id) {
        const def = games.find(item => item.id === id);
        if (!def) return;
        launch(def, store.get(id + '_level', 1));
        running = false;
        const best = store.get(id + '_best', null);
        card({
            who: def.who, title: def.name, text: def.rule,
            note: [def.keys, best != null && `最佳紀錄 ${fmt(def, best)}`].filter(Boolean).join('　'),
            buttons: [['開始', play, true]],
        });
        render();
    }
    function play() {
        wake();
        hideCard();
        sfx('tap');
        running = true;
        last = performance.now();
        bank = 0;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(tick);
        canvas.focus({ preventScroll: true });
    }
    function finish({ score, title, line, next, text }) {
        if (!running) return;
        running = false;
        const key = game.id + '_best', best = store.get(key, null);
        let record = false;
        if (score != null) {
            record = best == null || (game.low ? score < best : score > best);
            if (record) store.set(key, score);
        }
        const level = g.level;
        if (next) store.set(game.id + '_level', level + 1);
        const def = game;
        setTimeout(() => {
            if (game !== def || running) return;
            card({
                who: def.who, title, text: line, big: score == null ? text || '' : fmt(def, score),
                note: score == null ? '' : record ? '新紀錄！' : `最佳紀錄 ${fmt(def, best)}`,
                buttons: next
                    ? [['下一關', () => { launch(def, level + 1); play(); }, true], ['再玩這關', () => { launch(def, level); play(); }]]
                    : [['再玩一次', () => { launch(def, level); play(); }, true], ['換一攤', home]],
            });
        }, 500);
        drain();
    }
    // 結束後讓粒子動畫播完
    function drain() {
        const until = performance.now() + 900;
        const def = game;
        let prev = performance.now();
        const go = now => {
            if (running || game !== def || !inst) return;
            effects(Math.min((now - prev) / 1000, 0.05));
            prev = now;
            render();
            if (now < until) requestAnimationFrame(go);
        };
        requestAnimationFrame(go);
    }
    function home() {
        running = false;
        cancelAnimationFrame(frame);
        inst?.stop?.();
        inst = null; game = null;
        hideCard();
        $('room').hidden = true;
        $('street').hidden = false;
        paintStreet();
    }

    function effects(dt) {
        quake = Math.max(0, quake - dt * 24);
        parts.forEach(p => { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; });
        parts = parts.filter(p => p.age < p.life);
        floats.forEach(f => { f.age += dt; f.y -= 34 * dt; });
        floats = floats.filter(f => f.age < 1);
    }
    function tick(now) {
        if (!running) return;
        bank += Math.min((now - last) / 1000, 0.1);
        last = now;
        while (bank >= STEP && running) { inst.update?.(STEP); effects(STEP); bank -= STEP; }
        render();
        if (running) frame = requestAnimationFrame(tick);
    }
    function render() {
        c.setTransform(scale, 0, 0, scale, 0, 0);
        c.clearRect(0, 0, W, H);
        c.save();
        if (quake) c.translate((Math.random() - 0.5) * quake, (Math.random() - 0.5) * quake);
        inst.draw(c);
        parts.forEach(p => {
            c.globalAlpha = 1 - p.age / p.life;
            c.fillStyle = p.color;
            c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill();
        });
        c.globalAlpha = 1;
        floats.forEach(f => { c.globalAlpha = Math.min(1, 2 - f.age * 2); Art.text(c, f.text, f.x, f.y, f.size, f.color, { stroke: '#1a1430', bold: true }); });
        c.globalAlpha = 1;
        c.restore();
        const hud = inst.hud?.() ?? '';
        if ($('hud').textContent !== hud) $('hud').textContent = hud;
    }

    // --- 說明與結算卡片 ---
    function card({ who, title, text, big, note, buttons }) {
        $('face').src = `img/${who}.webp`;
        $('ctitle').textContent = title;
        $('cbig').textContent = big || '';
        $('cbig').hidden = !big;
        $('ctext').textContent = text || '';
        $('cnote').textContent = note || '';
        $('cbtns').replaceChildren(...buttons.map(([label, run, main]) => {
            const b = document.createElement('button');
            b.textContent = label;
            if (main) b.className = 'main';
            b.addEventListener('click', run);
            return b;
        }));
        $('card').hidden = false;
        $('cbtns').firstChild.focus({ preventScroll: true });
    }
    const hideCard = () => { $('card').hidden = true; };

    // --- 輸入 ---
    let held = false;
    const at = e => {
        const box = canvas.getBoundingClientRect();
        return [(e.clientX - box.left) / box.width * W, (e.clientY - box.top) / box.height * H];
    };
    canvas.addEventListener('pointerdown', e => {
        if (!running || held) return;
        e.preventDefault();
        held = e.pointerId;
        try { canvas.setPointerCapture(e.pointerId); } catch {}
        inst.down?.(...at(e));
    });
    canvas.addEventListener('pointermove', e => {
        if (!running) return;
        if (held === false ? e.pointerType === 'mouse' : e.pointerId === held) inst.move?.(...at(e), held !== false);
    });
    const release = e => {
        if (e.pointerId !== held) return;
        held = false;
        if (running) inst.up?.(...at(e));
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', ' ': 'space', Enter: 'enter' };
    function onKey(e, isDown) {
        if (isDown && e.key === 'Escape' && game) return home();
        const name = KEYS[e.key] || (/^[0-9a-z]$/i.test(e.key) ? e.key.toLowerCase() : '');
        if (!name || !running || !inst.key || e.repeat || e.target.closest?.('button')) return;
        e.preventDefault();
        inst.key(name, isDown);
    }
    addEventListener('keydown', e => onKey(e, true));
    addEventListener('keyup', e => onKey(e, false));
    // 切到別的視窗時暫停
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden || !running) return;
        running = false;
        held = false;
        inst.pause?.();
        card({ who: game.who, title: '先休息一下', text: '遊戲暫停中，回來隨時可以繼續。', buttons: [['繼續', () => { play(); inst.resume?.(); }, true], ['換一攤', home]] });
    });

    // --- 夜市街（選單） ---
    const SOON = ['麻糬偷了什麼', '心裡數七秒', '手帳小劇場', '全場跟我揮', '星環迴路', '一人公會'];
    function paintStreet() {
        const waiting = SOON.filter(name => !games.some(def => def.name === name)).map(name => {
            const el = Object.assign(document.createElement('div'), { className: 'stall soon' });
            el.append(Object.assign(document.createElement('b'), { textContent: name }), Object.assign(document.createElement('small'), { textContent: '準備開攤' }));
            return el;
        });
        $('stalls').replaceChildren(...games.map(def => {
            const b = document.createElement('button');
            b.className = 'stall';
            b.style.setProperty('--awning', def.color);
            const best = store.get(def.id + '_best', null);
            const icon = document.createElement('canvas');
            icon.width = icon.height = 144;
            const ic = icon.getContext('2d');
            ic.scale(1.5, 1.5);
            def.icon?.(ic);
            icon.setAttribute('aria-hidden', 'true');
            const name = Object.assign(document.createElement('b'), { textContent: def.name });
            const sub = Object.assign(document.createElement('small'), { textContent: best == null ? def.stall : `最佳 ${fmt(def, best)}` });
            b.append(icon, name, sub);
            b.addEventListener('click', () => { wake(); open(def.id); });
            return b;
        }), ...waiting);
    }
    $('back').addEventListener('click', home);
    $('mute').addEventListener('click', () => { wake(); setMuted(!muted); });
    setMuted(muted);

    return {
        add(def) { games.push(def); },
        ready() { paintStreet(); const id = location.hash.slice(1); if (id) open(id); },
        open, home, play, games,
        // 測試用：直接推進時間
        debug: { get inst() { return inst; }, get g() { return g; }, get running() { return running; }, step(n) { for (let i = 0; i < n && running; i++) { inst.update?.(STEP); effects(STEP); } if (inst) render(); } },
    };
})();
