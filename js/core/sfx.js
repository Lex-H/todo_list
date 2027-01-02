// 按鈕與慶祝音效。

// ════════════════════════════════════════════
// 音效引擎 (SoundEngine)
// ════════════════════════════════════════════
const sfx = (() => {
    let ctx = null;

    function getCtx() {
        if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
    }

    function tone(c, freq, type, t, dur, vol = 0.22) {
        const o = c.createOscillator(), g = c.createGain();
        o.connect(g); g.connect(c.destination);
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.start(t); o.stop(t + dur + 0.01);
    }

    function glide(c, f1, f2, type, t, dur, vol = 0.18) {
        const o = c.createOscillator(), g = c.createGain();
        o.connect(g); g.connect(c.destination);
        o.type = type;
        o.frequency.setValueAtTime(f1, t);
        o.frequency.exponentialRampToValueAtTime(f2, t + dur);
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.start(t); o.stop(t + dur + 0.01);
    }

    // 短促的雜訊，用在點燃、翻頁、蓋章；freq 從 f1 掃到 f2
    function noise(c, f1, f2, t, dur, vol) {
        const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = buffer; f.type = 'bandpass'; f.Q.value = 0.8;
        s.connect(f); f.connect(g); g.connect(c.destination);
        f.frequency.setValueAtTime(f1, t);
        f.frequency.exponentialRampToValueAtTime(f2, t + dur);
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        s.start(t);
    }

    // notes = [[頻率, 開始秒數, 長度], …]
    const tune = (notes, type = 'triangle', vol = 0.16) => run(c => {
        notes.forEach(([freq, at, dur]) => tone(c, freq, type, c.currentTime + at, dur, vol));
    });

    const enabled = () => localStorage.getItem(SFX_KEY) !== '0';
    function run(fn) { if (!enabled()) return; try { const c = getCtx(); fn(c); } catch {} }

    // 8 秒內連續完成，音階沿五聲音階一次高一級
    const COMBO_STEPS = [0, 2, 4, 7, 9, 12, 14];
    let combo = 0, lastComplete = 0;

    return {
        enabled,
        setEnabled(on) { localStorage.setItem(SFX_KEY, on ? '1' : '0'); },
        complete() {
            combo = Date.now() - lastComplete < 8000 ? Math.min(combo + 1, COMBO_STEPS.length - 1) : 0;
            lastComplete = Date.now();
            const up = 2 ** (COMBO_STEPS[combo] / 12);
            run(c => { const t = c.currentTime;
                tone(c, 523 * up, 'sine', t,        0.13, 0.2);
                tone(c, 659 * up, 'sine', t + 0.08, 0.13, 0.17);
                tone(c, 784 * up, 'sine', t + 0.16, 0.18, 0.2);
            });
        },
        victory()    { tune([[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.45]]); },
        // 星座：每點亮一顆響一個音
        starNote(i)  { tune([[523 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19][i % 9] / 12), 0, 0.4]], 'sine', 0.15); },
        levelUp()    { run(c => { glide(c, 220, 880, 'sine', c.currentTime, 0.5, 0.12); });
            tune([[659, 0.4, 0.16], [784, 0.52, 0.16], [988, 0.64, 0.16], [1319, 0.76, 0.6]]); },
        fanfare()    { tune([[523, 0, 0.16], [523, 0.16, 0.1], [523, 0.26, 0.1], [698, 0.38, 0.3], [659, 0.68, 0.16], [698, 0.84, 0.16],
            [784, 1, 0.3], [880, 1.3, 0.16], [988, 1.46, 0.16], [1047, 1.62, 0.9], [784, 1.62, 0.9], [659, 1.62, 0.9]], 'triangle', 0.13); },
        ignite()     { run(c => { noise(c, 300, 2400, c.currentTime, 0.35, 0.25); glide(c, 200, 520, 'sine', c.currentTime + 0.05, 0.3, 0.12); }); },
        page()       { run(c => { noise(c, 3800, 1200, c.currentTime, 0.22, 0.16); }); },
        stamp()      { run(c => { glide(c, 170, 55, 'sine', c.currentTime, 0.18, 0.4); noise(c, 900, 300, c.currentTime, 0.07, 0.2); }); },
        timerStart() { tune([[587, 0, 0.1], [880, 0.09, 0.2]], 'sine'); },
        timerPause() { tune([[659, 0, 0.1], [659, 0.13, 0.12]], 'sine', 0.13); },
        timerStop()  { tune([[880, 0, 0.1], [587, 0.1, 0.12], [440, 0.21, 0.24]], 'sine'); },
        uncheck() { run(c => { const t = c.currentTime;
            tone(c, 659, 'sine', t,        0.09, 0.14);
            tone(c, 523, 'sine', t + 0.07, 0.13, 0.13);
        }); },
        add()     { run(c => { glide(c, 580, 310, 'sine', c.currentTime, 0.14, 0.2); }); },
        delete()  { run(c => { glide(c, 260, 110, 'sine', c.currentTime, 0.17, 0.17); }); },
        nav()     { run(c => { tone(c, 880, 'sine', c.currentTime, 0.07, 0.1); }); },
        open()    { run(c => { glide(c, 360, 560, 'sine', c.currentTime, 0.14, 0.13); }); },
        close()   { run(c => { glide(c, 540, 360, 'sine', c.currentTime, 0.09, 0.11); }); },
        save()    { run(c => { const t = c.currentTime;
            tone(c, 784,  'sine', t,       0.11, 0.18);
            tone(c, 1047, 'sine', t + 0.1, 0.18, 0.2);
        }); },
        undo()    { run(c => { glide(c, 640, 440, 'sine', c.currentTime, 0.13, 0.13); }); },
        redo()    { run(c => { glide(c, 440, 640, 'sine', c.currentTime, 0.11, 0.13); }); },
    };
})();
