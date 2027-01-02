const { onRequest } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { handleCalendarAuth } = require('./calendar');

admin.initializeApp();

Object.assign(exports, require('./reminders'));

// main 分支：true；merge 到 launch/private 時改為 false（同 IS_LAUNCH 慣例）
const IS_DEV = true;

const ALLOWED_ORIGINS = [
    'https://lex-h.github.io',
    'https://todo-list-launch.dream-huang-314.workers.dev',
    ...(IS_DEV ? [
        'http://localhost:5500',
        'http://127.0.0.1:5500',
        'http://localhost:5501',
        'http://127.0.0.1:5501',
        'http://localhost',
        'http://127.0.0.1'
    ] : [])
];

const ALLOWED_MODELS = [
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',         // 教練拆解目標
    'gemini-3.8-flash-tts'
];

const MAX_BODY_BYTES = 12 * 1024 * 1024; // 12 MiB
const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';

function isAllowedOrigin(origin) {
    return ALLOWED_ORIGINS.some(o => origin === o || origin.startsWith(o + '/'));
}

function setCorsHeaders(req, res) {
    const origin = req.headers.origin || '';
    if (isAllowedOrigin(origin)) {
        res.set('Access-Control-Allow-Origin', origin);
    }
    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.set('Vary', 'Origin');
}

// 只接受網站自己送來的 POST；其他情況直接回應並回傳 false
function isAllowedRequest(req, res) {
    setCorsHeaders(req, res);

    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return false;
    }

    if (req.method !== 'POST') {
        res.status(405).json({ error: '只接受 POST 請求。' });
        return false;
    }

    const origin = req.headers.origin || '';
    if (!isAllowedOrigin(origin)) {
        res.status(403).json({ error: '不允許的來源。' });
        return false;
    }
    return true;
}

exports.geminiProxy = onRequest(
    { secrets: ['GEMINI_API_KEY'], region: 'asia-east1', timeoutSeconds: 120 },
    async (req, res) => {
        if (!isAllowedRequest(req, res)) return;

        const bodyStr = JSON.stringify(req.body);
        if (bodyStr.length > MAX_BODY_BYTES) {
            res.status(413).json({ error: '請求內容過大。' });
            return;
        }

        const model = req.body?.model;
        if (!ALLOWED_MODELS.includes(model)) {
            res.status(400).json({ error: '不支援的模型。' });
            return;
        }

        try {
            const apiKey = process.env.GEMINI_API_KEY;
            const geminiRes = await fetch(GEMINI_API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': apiKey
                },
                body: bodyStr
            });
            const data = await geminiRes.json().catch(() => ({}));
            console.log('[gemini] status:', geminiRes.status, JSON.stringify(data).slice(0, 500));
            res.status(geminiRes.status).json(data);
        } catch (e) {
            console.error('[gemini] fetch error:', e.message);
            res.status(502).json({ error: 'AI 服務暫時無法連線，請稍後再試。' });
        }
    }
);

// Google 日曆雙向同步的授權，說明見 calendar.js
exports.calendarAuth = onRequest(
    { secrets: ['GOOGLE_OAUTH_CLIENT_SECRET'], region: 'asia-east1' },
    async (req, res) => {
        if (!isAllowedRequest(req, res)) return;
        try {
            const [status, body] = await handleCalendarAuth(req);
            res.set('Cache-Control', 'no-store');
            res.status(status).json(body);
        } catch (e) {
            console.error('[calendar]', e.message);
            res.status(502).json({ error: 'unavailable' });
        }
    }
);
