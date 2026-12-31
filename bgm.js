// === 背景音樂 (BGM) ===
// 全部旋律與雨聲都由 Web Audio 即時合成，沒有使用任何外部音檔或既有樂曲，因此沒有授權問題。
// 與 app.js 沒有相依：語音對話視窗開啟時自動暫停（避免錄進麥克風、蓋過 AI 語音），關閉後恢復。
(function () {
    const TRACK_KEY = 'sw_bgm_track';
    const VOLUME_KEY = 'sw_bgm_volume';
    const DEFAULT_VOLUME = 50;
    const LOOKAHEAD = 2;      // 秒：提前排程多少音符
    const FADE = 0.25;        // 秒：暫停時淡出

    const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);
    const pick = list => list[Math.floor(Math.random() * list.length)];

    // --- 發聲元件 ---
    function pad(ctx, out, midi, t, dur, vol) {
        const g = ctx.createGain(), f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 900;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
        g.gain.setValueAtTime(vol, t + dur * 0.65);
        g.gain.linearRampToValueAtTime(0, t + dur * 1.25);
        f.connect(g); g.connect(out);
        [-5, 5].forEach(detune => {
            const o = ctx.createOscillator();
            o.type = 'triangle'; o.frequency.value = hz(midi); o.detune.value = detune;
            o.connect(f); o.start(t); o.stop(t + dur * 1.25 + 0.05);
        });
    }

    function bell(ctx, out, midi, t, dur, vol) {
        [[1, 1], [2, 0.25], [4, 0.06]].forEach(([ratio, level]) => {
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.frequency.value = hz(midi) * ratio;
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(vol * level, t + 0.012);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur / Math.sqrt(ratio));
            o.connect(g); g.connect(out);
            o.start(t); o.stop(t + dur + 0.05);
        });
    }

    function noiseBuffer(ctx, seconds) {
        const len = Math.floor(ctx.sampleRate * seconds), blend = Math.floor(ctx.sampleRate * 0.5);
        const raw = new Float32Array(len + blend);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < raw.length; i++) {   // 粉紅噪音
            const w = Math.random() * 2 - 1;
            b0 = 0.99765 * b0 + w * 0.099046;
            b1 = 0.963 * b1 + w * 0.2965164;
            b2 = 0.57 * b2 + w * 1.0526913;
            raw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
        }
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate), data = buffer.getChannelData(0);
        data.set(raw.subarray(0, len));
        for (let i = 0; i < blend; i++) {        // 頭尾交疊，循環時聽不出接縫
            const x = i / blend;
            data[i] = raw[i] * Math.sqrt(x) + raw[len + i] * Math.sqrt(1 - x);
        }
        return buffer;
    }

    function reverb(ctx) {
        const len = Math.floor(ctx.sampleRate * 2.4), buffer = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
            const data = buffer.getChannelData(ch);
            for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
        }
        const node = ctx.createConvolver();
        node.buffer = buffer;
        return node;
    }

    // --- 曲目：每次排程一小節 ---
    const TRACKS = {
        night: {
            bar: 8, level: 1,
            chords: [[48, 55, 59, 64], [45, 52, 60, 67], [41, 53, 57, 64], [43, 50, 57, 62]],
            scale: [72, 74, 76, 79, 81, 84, 86],
            play(ctx, out, t, i) {
                this.chords[i % 4].forEach(n => pad(ctx, out, n, t, this.bar, 0.07));
                for (let beat = 0; beat < 8; beat++) {
                    if (Math.random() < 0.42) bell(ctx, out, pick(this.scale), t + beat + Math.random() * 0.08, 3.2, 0.075);
                }
            },
        },
        morning: {
            bar: 3.2, level: 1,
            chords: [[53, 60, 64, 69], [55, 59, 62, 67], [52, 59, 64, 67], [57, 60, 64, 72],
                     [53, 57, 60, 64], [55, 62, 65, 71], [48, 55, 64, 67], [48, 60, 62, 67]],
            pattern: [0, 2, 1, 3, 2, 1, 3, 2],
            play(ctx, out, t, i) {
                const chord = this.chords[i % 8], step = this.bar / 8;
                pad(ctx, out, chord[0] - 12, t, this.bar, 0.1);
                chord.slice(1).forEach(n => pad(ctx, out, n, t, this.bar, 0.025));
                this.pattern.forEach((n, k) => {
                    if (k > 0 && Math.random() < 0.18) return;
                    bell(ctx, out, chord[n] + 12, t + k * step, 1.5, k % 4 === 0 ? 0.1 : 0.065);
                });
            },
        },
        rain: {
            bar: 10, level: 1,
            chords: [[45, 52, 59], [41, 52, 57], [48, 55, 62], [43, 50, 59]],
            start(ctx, out) {
                const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
                src.buffer = noiseBuffer(ctx, 8); src.loop = true;
                hp.type = 'highpass'; hp.frequency.value = 350;
                lp.type = 'lowpass'; lp.frequency.value = 5200;
                g.gain.value = 0.32;
                src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(out);
                src.start();
                return () => src.stop();
            },
            play(ctx, out, t, i) {
                this.chords[i % 4].forEach(n => pad(ctx, out, n, t, this.bar, 0.045));
                for (let k = 0; k < 14; k++) {   // 零星水滴
                    bell(ctx, out, 84 + Math.random() * 16, t + Math.random() * this.bar, 0.12, 0.012 + Math.random() * 0.02);
                }
            },
        },
    };

    // 在指定的 AudioContext 上播放一首；回傳 { schedule(until), stop() }
    function startTrack(ctx, id, dest) {
        const track = TRACKS[id];
        const bus = ctx.createGain(), wet = ctx.createGain(), room = reverb(ctx);
        bus.gain.setValueAtTime(0, ctx.currentTime);
        bus.gain.linearRampToValueAtTime(track.level, ctx.currentTime + 1.2);
        wet.gain.value = 0.22;
        bus.connect(dest); bus.connect(room); room.connect(wet); wet.connect(dest);
        const stopLoop = track.start?.(ctx, bus);
        let next = ctx.currentTime + 0.1, index = 0;
        return {
            schedule(until) {
                while (next < until) { track.play(ctx, bus, next, index++); next += track.bar; }
            },
            stop() {
                const now = ctx.currentTime;
                bus.gain.cancelScheduledValues(now);
                bus.gain.setTargetAtTime(0, now, 0.15);
                setTimeout(() => { stopLoop?.(); bus.disconnect(); wet.disconnect(); }, 1200);
            },
        };
    }

    // --- 播放狀態 ---
    let trackId = localStorage.getItem(TRACK_KEY);
    if (trackId !== 'off' && !Object.prototype.hasOwnProperty.call(TRACKS, trackId)) trackId = 'night';   // 沒選過的人預設播放星夜
    const savedVolume = localStorage.getItem(VOLUME_KEY);
    let volume = savedVolume !== null && Number(savedVolume) >= 0 && Number(savedVolume) <= 100 ? Number(savedVolume) : DEFAULT_VOLUME;

    const chatDialog = document.querySelector('[data-chat-dialog]');
    let ctx = null, master = null, playing = null, playingId = null, timer = null, suspendTimer = null;

    const save = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
    const masterGain = () => Math.pow(volume / 100, 2) * 1.6;
    const shouldPlay = () => trackId !== 'off' && !document.hidden && !chatDialog?.open
        && !document.body.classList.contains('voice-active') // 教練或日記正在聽、正在說
        && !document.body.classList.contains('games-open') // 小遊戲有自己的音效
        && !document.body.classList.contains('auth-locked'); // 登入畫面沒有音樂開關，先不播放

    function fadeMaster(value, seconds) {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(value, ctx.currentTime, seconds / 3);
    }

    // fromGesture：瀏覽器規定要有使用者操作才能發聲，第一次建立必須在點擊／按鍵中進行
    function update(fromGesture) {
        if (!shouldPlay()) {
            clearInterval(timer); timer = null;
            if (!ctx || suspendTimer) return;
            fadeMaster(0, FADE);
            suspendTimer = setTimeout(() => {
                if (trackId === 'off' && playing) { playing.stop(); playing = null; playingId = null; }
                ctx.suspend();
            }, FADE * 1000 + 50);
            return;
        }
        if (!ctx) {
            if (!fromGesture) return;
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            ctx = new AudioCtx();
            master = ctx.createGain();
            master.gain.value = 0;
            const limiter = ctx.createDynamicsCompressor();
            master.connect(limiter); limiter.connect(ctx.destination);
        }
        clearTimeout(suspendTimer); suspendTimer = null;
        if (ctx.state !== 'running') ctx.resume().catch(() => {});
        if (playingId !== trackId) {
            playing?.stop();
            playing = startTrack(ctx, trackId, master);
            playingId = trackId;
        }
        fadeMaster(masterGain(), FADE);
        const tick = () => playing.schedule(ctx.currentTime + LOOKAHEAD);
        tick();
        if (!timer) timer = setInterval(tick, 500);
    }

    // 開啟網頁後尚未發聲時，第一次任何操作就開始播放（瀏覽器不允許載入即播）
    ['pointerdown', 'click', 'touchend', 'keydown'].forEach(type => document.addEventListener(type, () => {
        if (shouldPlay() && ctx?.state !== 'running') update(true);
    }, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', () => update(false));
    new MutationObserver(() => update(false)).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    if (chatDialog) new MutationObserver(() => update(false)).observe(chatDialog, { attributes: true, attributeFilter: ['open'] });

    // --- 設定介面 ---
    const picker = document.querySelector('[data-bgm-picker]');
    const slider = document.querySelector('[data-bgm-volume]');

    function render() {
        picker?.querySelectorAll('[data-bgm]').forEach(btn => {
            btn.setAttribute('aria-pressed', btn.dataset.bgm === trackId ? 'true' : 'false');
        });
        if (slider) { slider.value = volume; slider.disabled = trackId === 'off'; }
    }

    picker?.addEventListener('click', e => {
        const btn = e.target.closest('[data-bgm]');
        if (!btn) return;
        trackId = btn.dataset.bgm;
        save(TRACK_KEY, trackId);
        render();
        update(true);
    });
    slider?.addEventListener('input', () => {
        volume = Number(slider.value);
        save(VOLUME_KEY, String(volume));
        if (ctx && shouldPlay()) fadeMaster(masterGain(), 0.1);
    });

    render();
    window.StarwishBgm = {
        startTrack,
        state: () => ({ trackId, volume, playingId, context: ctx ? ctx.state : 'none' }),
    };
})();
