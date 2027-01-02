// 登入、註冊、會員資料視窗。

// ════════════════════════════════════════════
// 登入 / 註冊 / 會員資料 UI
// ════════════════════════════════════════════
function authErrMsg(code) {
    const map = {
        'auth/user-not-found': '找不到此帳號',
        'auth/wrong-password': '密碼錯誤',
        'auth/invalid-email': '電子郵件格式不正確',
        'auth/email-already-in-use': '此電子郵件已被使用',
        'auth/weak-password': '密碼強度不足',
        'auth/too-many-requests': '嘗試次數過多，請稍後再試',
        'auth/requires-recent-login': '請重新登入後再執行此操作',
        'auth/invalid-credential': '電子郵件或密碼錯誤',
        'auth/operation-not-allowed': '此登入方式尚未啟用',
    };
    return map[code] || `發生錯誤（${code}）`;
}

function showAuthError(el, msg) {
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
}

function initAuthUI() {
    const authDialog = document.querySelector('[data-auth-dialog]');
    const profileDialog = document.querySelector('[data-profile-dialog]');
    if (!authDialog || !profileDialog) return;

    // ── 開啟登入 dialog ──
    document.querySelectorAll('[data-open-auth]').forEach(btn => {
        btn.addEventListener('click', () => { sfx.open(); authDialog.showModal(); });
    });

    // ── 開啟會員資料 dialog ──
    document.querySelectorAll('[data-open-profile]').forEach(btn => {
        btn.addEventListener('click', () => {
            const p = window.StarwishFirebase?.getProfile?.();
            if (!p) return;
            const photo = profileDialog.querySelector('[data-profile-photo]');
            if (photo) { photo.src = p.photoURL || ''; photo.hidden = !p.photoURL; }
            const nameEl = profileDialog.querySelector('[data-profile-display-name]');
            if (nameEl) nameEl.textContent = p.displayName || '（未設定暱稱）';
            const emailEl = profileDialog.querySelector('[data-profile-email]');
            if (emailEl) emailEl.textContent = p.email || '';
            const joinedEl = profileDialog.querySelector('[data-profile-joined]');
            if (joinedEl) joinedEl.textContent = p.createdAt ? `加入於 ${new Date(p.createdAt).toLocaleDateString('zh-TW')}` : '';
            const nameInput = profileDialog.querySelector('[data-profile-name-input]');
            if (nameInput) nameInput.value = p.displayName || '';
            const pwSection = profileDialog.querySelector('[data-profile-password-section]');
            if (pwSection) pwSection.hidden = !p.isEmailProvider;
            const statusEl = profileDialog.querySelector('[data-profile-status]');
            if (statusEl) { statusEl.textContent = ''; statusEl.style.color = ''; }
            sfx.open(); profileDialog.showModal();
        });
    });

    // ── 必須登入才能使用 ──
    let locked = false; // 登入狀態確認前，畫面先由 body.auth-locked 遮住
    const showGate = () => {
        // 有其他對話框（語言、首次設定）開著時，等它關閉再顯示登入畫面
        if (locked && !document.querySelector('dialog[open]')) authDialog.showModal();
    };
    window.onFirebaseAuthState = signedIn => {
        locked = !signedIn;
        document.body.classList.toggle('auth-locked', locked);
        if (signedIn) { if (authDialog.open) authDialog.close(); return; }
        // 清掉上一位使用者輸入的內容
        authDialog.querySelectorAll('input').forEach(input => { input.value = ''; });
        authDialog.querySelector('[data-auth-tab="login"]')?.click();
        [profileDialog, document.querySelector('[data-settings-dialog]'), document.querySelector('[data-chat-dialog]'),
            document.querySelector('[data-edit-dialog]'), document.querySelector('[data-view-dialog]'),
            document.querySelector('[data-pro-dialog]')].forEach(d => { if (d?.open) d.close(); });
        showGate();
    };
    authDialog.addEventListener('cancel', e => { if (locked) e.preventDefault(); });
    document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', () => setTimeout(showGate)));
    if (!window.StarwishFirebase) {
        window.onFirebaseAuthState(false);
        showAuthError(authDialog.querySelector('[data-auth-error]'), '無法連線到登入服務，請檢查網路後重新整理。');
    }

    // ── 關閉按鈕 ──
    authDialog.querySelector('[data-close-auth]')?.addEventListener('click', () => authDialog.close());
    profileDialog.querySelector('[data-close-profile]')?.addEventListener('click', () => profileDialog.close());

    // ── Tab 切換 ──
    authDialog.querySelectorAll('[data-auth-tab]').forEach(tab => {
        tab.addEventListener('click', () => {
            const target = tab.dataset.authTab;
            authDialog.querySelectorAll('[data-auth-tab]').forEach(t => t.classList.toggle('auth-tab-active', t === tab));
            authDialog.querySelectorAll('[data-auth-panel]').forEach(p => { p.hidden = p.dataset.authPanel !== target; });
            authDialog.querySelectorAll('[data-auth-error],[data-auth-reg-error]').forEach(e => { e.hidden = true; e.textContent = ''; });
        });
    });

    // ── Google 登入（兩個 panel 共用） ──
    authDialog.querySelectorAll('[data-auth-google]').forEach(btn => {
        btn.addEventListener('click', async () => {
            const errorEl = btn.closest('[data-auth-panel]')?.querySelector('[data-auth-error],[data-auth-reg-error]');
            try {
                btn.disabled = true;
                await window.StarwishFirebase.signIn();
                authDialog.close();
            } catch (err) {
                if (err.code !== 'auth/popup-closed-by-user') showAuthError(errorEl, authErrMsg(err.code));
            } finally {
                btn.disabled = false;
            }
        });
    });

    // ── Email 登入 ──
    authDialog.querySelector('[data-auth-submit-login]')?.addEventListener('click', async () => {
        const email    = authDialog.querySelector('[data-auth-email]')?.value.trim();
        const password = authDialog.querySelector('[data-auth-password]')?.value;
        const errorEl  = authDialog.querySelector('[data-auth-error]');
        if (!email || !password) { showAuthError(errorEl, '請填入電子郵件與密碼'); return; }
        const btn = authDialog.querySelector('[data-auth-submit-login]');
        try {
            btn.disabled = true;
            await window.StarwishFirebase.signInWithEmail(email, password);
            authDialog.close();
        } catch (err) {
            showAuthError(errorEl, authErrMsg(err.code));
        } finally {
            btn.disabled = false;
        }
    });

    // ── Email 註冊 ──
    authDialog.querySelector('[data-auth-submit-register]')?.addEventListener('click', async () => {
        const name     = authDialog.querySelector('[data-auth-name]')?.value.trim();
        const email    = authDialog.querySelector('[data-auth-reg-email]')?.value.trim();
        const password = authDialog.querySelector('[data-auth-reg-password]')?.value;
        const confirm  = authDialog.querySelector('[data-auth-reg-confirm]')?.value;
        const errorEl  = authDialog.querySelector('[data-auth-reg-error]');
        if (!name)                          { showAuthError(errorEl, '請填入暱稱'); return; }
        if (!email)                         { showAuthError(errorEl, '請填入電子郵件'); return; }
        if (!password || password.length < 6) { showAuthError(errorEl, '密碼至少需要 6 位'); return; }
        if (password !== confirm)           { showAuthError(errorEl, '兩次密碼不一致'); return; }
        const btn = authDialog.querySelector('[data-auth-submit-register]');
        try {
            btn.disabled = true;
            await window.StarwishFirebase.registerWithEmail(name, email, password);
            authDialog.close();
        } catch (err) {
            showAuthError(errorEl, authErrMsg(err.code));
        } finally {
            btn.disabled = false;
        }
    });

    // ── Enter 鍵提交登入 ──
    authDialog.querySelector('[data-auth-password]')?.addEventListener('keydown', e => {
        if (e.key === 'Enter') authDialog.querySelector('[data-auth-submit-login]')?.click();
    });

    // ── 修改暱稱 ──
    profileDialog.querySelector('[data-profile-save-name]')?.addEventListener('click', async () => {
        const input    = profileDialog.querySelector('[data-profile-name-input]');
        const name     = input?.value.trim();
        const statusEl = profileDialog.querySelector('[data-profile-status]');
        if (!name) { statusEl.textContent = '請輸入暱稱'; statusEl.style.color = '#e06060'; return; }
        try {
            await window.StarwishFirebase.updateDisplayName(name);
            profileDialog.querySelector('[data-profile-display-name]').textContent = name;
            statusEl.textContent = '暱稱已更新 ✓'; statusEl.style.color = '';
        } catch (err) {
            statusEl.textContent = authErrMsg(err.code) || err.message; statusEl.style.color = '#e06060';
        }
    });

    // ── 修改密碼 ──
    profileDialog.querySelector('[data-profile-save-password]')?.addEventListener('click', async () => {
        const input    = profileDialog.querySelector('[data-profile-new-password]');
        const pw       = input?.value;
        const statusEl = profileDialog.querySelector('[data-profile-status]');
        if (!pw || pw.length < 6) { statusEl.textContent = '密碼至少需要 6 位'; statusEl.style.color = '#e06060'; return; }
        try {
            await window.StarwishFirebase.updatePassword(pw);
            if (input) input.value = '';
            statusEl.textContent = '密碼已更新 ✓'; statusEl.style.color = '';
        } catch (err) {
            statusEl.textContent = authErrMsg(err.code); statusEl.style.color = '#e06060';
        }
    });
}

initAuthUI();
