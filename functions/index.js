const { onRequest } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();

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
    'gemini-3.8-flash-tts'
];

const MAX_BODY_BYTES = 12 * 1024 * 1024; // 12 MiB
const DAILY_LIMIT = 10;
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

async function getUserId(req) {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
        try {
            const token = authHeader.slice(7);
            const decoded = await admin.auth().verifyIdToken(token);
            return `uid_${decoded.uid}`;
        } catch {}
    }
    // 未登入：用 IP（防止完全無保護）
    const forwarded = req.headers['x-forwarded-for'];
    const ip = (forwarded ? forwarded.split(',')[0] : req.ip || 'unknown').trim();
    return `ip_${ip.replace(/[^a-zA-Z0-9]/g, '_')}`;
}

async function checkRateLimit(userId) {
    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD UTC
    const ref = db.collection('rateLimits').doc(userId);

    return await db.runTransaction(async (tx) => {
        const doc = await tx.get(ref);
        if (!doc.exists || doc.data().date !== today) {
            tx.set(ref, {
                dailyCount: 1,
                date: today,
                lastUpdated: admin.firestore.FieldValue.serverTimestamp()
            });
            return { allowed: true, remaining: DAILY_LIMIT - 1 };
        }
        const count = doc.data().dailyCount || 0;
        if (count >= DAILY_LIMIT) {
            return { allowed: false, remaining: 0 };
        }
        tx.update(ref, {
            dailyCount: count + 1,
            lastUpdated: admin.firestore.FieldValue.serverTimestamp()
        });
        return { allowed: true, remaining: DAILY_LIMIT - count - 1 };
    });
}

exports.geminiProxy = onRequest(
    { secrets: ['GEMINI_API_KEY'], region: 'asia-east1' },
    async (req, res) => {
        setCorsHeaders(req, res);

        if (req.method === 'OPTIONS') {
            res.status(204).send('');
            return;
        }

        if (req.method !== 'POST') {
            res.status(405).json({ error: '只接受 POST 請求。' });
            return;
        }

        const origin = req.headers.origin || '';
        if (!isAllowedOrigin(origin)) {
            res.status(403).json({ error: '不允許的來源。' });
            return;
        }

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

        let rateLimitResult = { allowed: true, remaining: DAILY_LIMIT };
        try {
            const userId = await getUserId(req);
            rateLimitResult = await checkRateLimit(userId);
        } catch (e) {
            // Firestore 未就緒時跳過速率限制，不影響功能
            console.warn('[rateLimits] Firestore unavailable, skipping:', e.message);
        }
        if (!rateLimitResult.allowed) {
            res.status(429).json({
                error: `今日免費次數已用完（每天 ${DAILY_LIMIT} 次）。請在設定中填入自己的 Gemini API Key 繼續使用。`,
                remaining: 0
            });
            return;
        }
        const remaining = rateLimitResult.remaining;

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
            res.set('X-Proxy-Remaining', String(remaining));
            res.status(geminiRes.status).json(data);
        } catch {
            res.status(502).json({ error: 'AI 服務暫時無法連線，請稍後再試。' });
        }
    }
);
