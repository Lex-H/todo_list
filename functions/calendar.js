// Google 日曆授權：使用者同意一次後，把長期憑證（refresh token）留在伺服器，
// 之後網頁每次打開都能換到約 1 小時有效的短期憑證，不必再按一次同意。
// 行程本身由網頁（gcal.js）直接和 Google 讀寫，不經過這裡。
//
// 長期憑證放在 calendarTokens/{uid}。firestore.rules 沒有開放這個位置，所以網頁讀不到。
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

const CLIENT_ID = '828270363227-1claot3d33vqdrpig3m9rv389k9lhh4q.apps.googleusercontent.com'; // 同 gcal.js
const SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

const tokenDoc = uid => getFirestore().collection('calendarTokens').doc(uid);

async function callGoogle(params) {
    const response = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: CLIENT_ID,
            client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET.trim(),
            ...params,
        }),
    });
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, data };
}

const revoke = token => fetch(REVOKE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }),
}).catch(error => console.warn('[calendar] 撤銷授權失敗：', error.message));

// id_token 直接由 Google 透過 HTTPS 回傳，不需要再驗章
function emailOf(idToken) {
    try { return JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString()).email || ''; } catch { return ''; }
}

const grant = (data, email) => ({
    connected: true, email, accessToken: data.access_token, expiresIn: data.expires_in,
});

async function connect(uid, code, origin) {
    // 彈出視窗取得的 code，redirect_uri 固定是 postmessage；Google 文件另外寫成網站來源，所以不符時再試一次
    let result = await callGoogle({ grant_type: 'authorization_code', code, redirect_uri: 'postmessage' });
    if (result.data.error === 'redirect_uri_mismatch') {
        result = await callGoogle({ grant_type: 'authorization_code', code, redirect_uri: origin });
    }
    const { ok, data } = result;
    if (!ok) {
        console.error('[calendar] 交換授權碼失敗：', data.error, data.error_description);
        return [502, { error: data.error || 'exchange_failed' }];
    }
    if (!String(data.scope).split(' ').includes(SCOPE)) {
        await revoke(data.refresh_token || data.access_token);
        return [403, { error: 'scope_missing' }];
    }
    if (!data.refresh_token) {
        // 以前同意過就可能不再給長期憑證；撤銷後重新同意一次就會有
        await revoke(data.access_token);
        return [409, { error: 'consent_again' }];
    }
    const email = emailOf(data.id_token);
    await tokenDoc(uid).set({ refreshToken: data.refresh_token, email, connectedAt: new Date().toISOString() });
    return [200, grant(data, email)];
}

async function refresh(uid) {
    const saved = (await tokenDoc(uid).get()).data();
    if (!saved) return [200, { connected: false }];
    const { ok, data } = await callGoogle({ grant_type: 'refresh_token', refresh_token: saved.refreshToken });
    if (ok) return [200, grant(data, saved.email)];
    console.error('[calendar] 更新憑證失敗：', data.error, data.error_description);
    if (data.error !== 'invalid_grant') return [502, { error: data.error || 'refresh_failed' }];
    // 使用者在 Google 那邊取消授權，或憑證過期
    await tokenDoc(uid).delete();
    return [200, { connected: false, expired: true }];
}

async function disconnect(uid) {
    const saved = (await tokenDoc(uid).get()).data();
    await tokenDoc(uid).delete();
    if (saved) await revoke(saved.refreshToken);
    return [200, { connected: false }];
}

// 呼叫前已檢查過來源與 POST。身分只看 Firebase 登入憑證，不看請求內容。
async function handleCalendarAuth(req) {
    let uid;
    try {
        uid = (await getAuth().verifyIdToken((req.headers.authorization || '').replace(/^Bearer /, ''))).uid;
    } catch {
        return [401, { error: 'signed_out' }];
    }
    const { action, code } = req.body || {};
    if (action === 'connect' && typeof code === 'string') return connect(uid, code, req.headers.origin);
    if (action === 'token') return refresh(uid);
    if (action === 'disconnect') return disconnect(uid);
    return [400, { error: 'bad_request' }];
}

module.exports = { handleCalendarAuth };
