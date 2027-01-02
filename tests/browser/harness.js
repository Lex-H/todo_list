// 瀏覽器測試的共用工具：開一個本機伺服器，外部服務全部換成假的，不會碰到真的資料。
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json' };
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');

function serve(root) {
    const server = http.createServer((request, response) => {
        const file = path.join(root, decodeURIComponent(new URL(request.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
        if (!file.startsWith(root) || !fs.existsSync(file)) { response.writeHead(404).end(); return; }
        response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(response);
    });
    return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({
        url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close(),
    })));
}

// options：uid 已登入的帳號；lang 語言；now 固定的時間；storage 其他 localStorage；cloud 雲端資料；mobile 手機尺寸；seedRandom 固定亂數
async function openApp(browser, url, options = {}) {
    const context = await browser.newContext({
        viewport: options.mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 },
        locale: 'zh-TW', timezoneId: 'Asia/Taipei', reducedMotion: 'reduce', serviceWorkers: 'block',
    });
    await context.route(target => !target.href.startsWith(url), route => {
        const fake = route.request().url().includes('firebase-app-compat');
        return fake ? route.fulfill({ contentType: 'text/javascript', body: FAKE }) : route.abort();
    });
    const storage = {
        sw_lang: options.lang || 'zh-TW', sw_lang_chosen: '1', _sw_onboarded: '1', _sw_fs_prompted: '1', _sw_sfx: '0',
        ...(options.uid && { __uid: options.uid, [`starwish-age-ok-${options.uid}`]: '1' }),
        ...(options.cloud && { __cloud: JSON.stringify(options.cloud) }),
        ...options.storage,
    };
    await context.addInitScript(items => {
        if (sessionStorage.getItem('__seeded')) return; // 重新整理時保留目前的資料
        sessionStorage.setItem('__seeded', '1');
        Object.entries(items).forEach(([key, value]) => { if (value !== null) localStorage.setItem(key, value); });
    }, storage);
    if (options.seedRandom) await context.addInitScript(() => { let n = 7; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647; });
    const page = await context.newPage();
    if (options.now) await page.clock.setFixedTime(new Date(options.now));
    const errors = [];
    page.on('pageerror', error => errors.push(error.stack || error.message));
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    return { page, context, errors };
}

module.exports = { serve, openApp };
