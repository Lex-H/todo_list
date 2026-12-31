// 用網頁版的合成程式（bgm.js、app.js 的 sfx）算出 App 用的音檔，所以兩邊聽起來一樣。
// 用法：node tool/render_audio.js（需要 playwright 和 ffmpeg）
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const web = path.join(__dirname, '..', '..');
const out = path.join(__dirname, '..', 'assets', 'audio');
const RATE = 44100;
// 長度是和弦循環的整數倍，接回開頭時和弦才會一致
const TRACKS = { night: 96, morning: 102.4, rain: 120 };
const SFX = ['complete', 'uncheck', 'add', 'delete', 'nav', 'open', 'close', 'save', 'undo', 'redo'];
const START = 4;   // 跳過開頭的淡入
const BLEND = 6;   // 結尾和開頭交疊的秒數
const GAIN = 1.6;  // 網頁版音量 100 時的倍率（bgm.js 的 masterGain）；App 的播放器最大只到 1，所以先放大

function writeWav(file, channels) {
    const n = channels[0].length, c = channels.length;
    const buf = Buffer.alloc(44 + n * c * 2);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * c * 2, 4); buf.write('WAVEfmt ', 8);
    buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(c, 22);
    buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * c * 2, 28);
    buf.writeUInt16LE(c * 2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * c * 2, 40);
    for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) {
        buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, channels[k][i])) * 32767), 44 + (i * c + k) * 2);
    }
    fs.writeFileSync(file, buf);
}

const decode = list => list.map(text => {
    const bytes = Buffer.from(text, 'base64');
    return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
});

(async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }));
    await page.goto('http://localhost/');
    await page.evaluate(() => {
        window.encode = buffer => Array.from({ length: buffer.numberOfChannels }, (_, k) => {
            const bytes = new Uint8Array(buffer.getChannelData(k).buffer);
            let text = '';
            for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
            return btoa(text);
        });
    });
    await page.addScriptTag({ content: fs.readFileSync(path.join(web, 'bgm.js'), 'utf8') });
    const app = fs.readFileSync(path.join(web, 'app.js'), 'utf8');
    const from = app.indexOf('const sfx = (() => {');
    const sfxSource = app.slice(from, app.indexOf('\n})();', from) + 6).replace('const sfx', 'window.sfx');

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'starwish-audio-'));
    for (const [id, length] of Object.entries(TRACKS)) {
        const [left, right] = decode(await page.evaluate(async ({ id, seconds, rate }) => {
            const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
            window.StarwishBgm.startTrack(ctx, id, ctx.destination).schedule(seconds);
            return window.encode(await ctx.startRendering());
        }, { id, seconds: START + length + BLEND, rate: RATE }));
        const n = Math.round(length * RATE), skip = START * RATE, blend = BLEND * RATE;
        const channels = [left, right].map(data => {
            const loop = data.slice(skip, skip + n);
            for (let i = 0; i < blend; i++) {
                const x = i / blend;
                loop[i] = data[skip + i] * Math.sqrt(x) + data[skip + n + i] * Math.sqrt(1 - x);
            }
            return loop.map(value => value * GAIN);
        });
        writeWav(path.join(tmp, `${id}.wav`), channels);
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(tmp, `${id}.wav`),
            '-c:a', 'libvorbis', '-q:a', '3', path.join(out, `bgm_${id}.ogg`)]);
    }
    for (const name of SFX) {
        const [mono] = decode(await page.evaluate(async ({ source, name, rate }) => {
            const ctx = new OfflineAudioContext(1, Math.ceil(0.45 * rate), rate);
            ctx.resume = () => {};
            window.AudioContext = function () { return ctx; };
            new Function(source)();
            window.sfx[name]();
            return window.encode(await ctx.startRendering());
        }, { source: sfxSource, name, rate: RATE }));
        writeWav(path.join(out, `sfx_${name}.wav`), [mono]);
    }
    await browser.close();
    fs.rmSync(tmp, { recursive: true });
})();
