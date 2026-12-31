(function () {
    // ════════════════════════════════════════════════════════
    // ★ 把下面的 null 替換成從 Firebase Console 複製的 config 物件
    //
    // 範例：
    // const FIREBASE_CONFIG = {
    //   apiKey: "AIzaSy...",
    //   authDomain: "my-project.firebaseapp.com",
    //   projectId: "my-project",
    //   storageBucket: "my-project.appspot.com",
    //   messagingSenderId: "1234567890",
    //   appId: "1:1234567890:web:abcdef123456"
    // };
    // ════════════════════════════════════════════════════════
    const FIREBASE_CONFIG = {
        apiKey: "AIzaSyAJHA6F0NrxCkUxPdIHwOLkimQzeM4psc8",
        authDomain: "todo-list-launch-test.firebaseapp.com",
        projectId: "todo-list-launch-test",
        storageBucket: "todo-list-launch-test.firebasestorage.app",
        messagingSenderId: "828270363227",
        appId: "1:828270363227:web:1c1cb4a2ea7b62332b357e"
    };

    // 網頁推播金鑰：Firebase Console → 專案設定 → Cloud Messaging → 網路推播憑證（公開金鑰，可放在前端）
    const VAPID_KEY = '';

    // Firestore 安全規則在 firestore.rules，資料放在哪裡見 data.js
    if (!FIREBASE_CONFIG) return;

    const app  = firebase.initializeApp(FIREBASE_CONFIG);
    const db   = firebase.firestore(app);
    const auth = firebase.auth(app);

    // 雲端資料的本機快取：離線時的修改會排隊，恢復連線後送出；短時間內重新開啟也不用重讀
    db.settings({ ignoreUndefinedProperties: true, merge: true });
    db.enablePersistence({ synchronizeTabs: true }).catch(err => {
        console.warn('[Firebase] 無法使用本機快取：', err.code); // 例如無痕模式，不影響連線時的同步
    });

    const Schema = window.StarwishSchema;
    const serverTimestamp = () => firebase.firestore.FieldValue.serverTimestamp();
    const BATCH_SIZE = 400;        // Firestore 一批最多 500 筆
    const RETRY_MIN = 15 * 1000;
    const RETRY_MAX = 10 * 60 * 1000;

    let currentUser = null;
    let session     = 0;     // 每次開始或停止監聽就加一，讓上一輪還沒結束的工作失效
    let listeners   = [];
    let synced      = false; // 這次登入是否已和雲端完成第一次同步
    let fresh       = false; // 雲端還沒有新格式的資料，第一次送出成功後才標記完成
    let saveTimer   = null;
    let retryTimer  = null;
    let retryDelay  = RETRY_MIN;
    let queued      = null;  // { items, pending }：最新的待辦與還沒送達的修改
    let inFlight    = new Map(); // 待辦 id → 已送出、等待確認的 rev
    let known       = new Set(); // 雲端已有的待辦文件

    const userDoc    = () => db.collection('users').doc(currentUser.uid);
    const collection = name => userDoc().collection(name);

    function stopListening() {
        session++;
        listeners.forEach(unsubscribe => unsubscribe());
        listeners = [];
        clearTimeout(saveTimer);
        clearTimeout(retryTimer);
        saveTimer = null;
        queued = null;
        inFlight = new Map();
        known = new Set();
        synced = false;
        fresh = false;
    }

    // 停下來，過一段時間從頭同步。沒送出的修改都記在本機，不會遺失。
    function restartLater(error, delay = retryDelay) {
        console.warn('[Firebase] 同步中斷，稍後重試：', error.message);
        stopListening();
        retryDelay = Math.min(retryDelay * 2, RETRY_MAX);
        retryTimer = setTimeout(startListening, delay);
    }

    function listen(ref, onNext) {
        const mine = session;
        listeners.push(ref.onSnapshot({ includeMetadataChanges: true },
            snapshot => { if (mine === session) onNext(snapshot); },
            error => { if (mine === session) restartLater(error); }));
    }

    // 離線時的空結果不代表雲端沒有資料，所以等到伺服器回覆為止
    function fromServer(ref) {
        return new Promise(resolve => {
            listen(ref, snapshot => { if (!snapshot.metadata.fromCache) resolve(snapshot); });
        });
    }

    async function startListening() {
        const mine = session;
        const meta = await fromServer(collection('data').doc('meta'));
        if (mine !== session) return;
        let legacy = null;
        if (!meta.exists) {
            const old = await fromServer(collection('data').doc('todos'));
            if (mine !== session) return;
            legacy = old.data()?.items;
            if (!Array.isArray(legacy)) legacy = null;
        }
        // 上面兩份只需要讀一次
        listeners.forEach(unsubscribe => unsubscribe());
        listeners = [];

        listen(collection('todos'), snapshot => {
            if (!synced && snapshot.metadata.fromCache) return;
            if (synced && !snapshot.docChanges().length) return; // 只有連線狀態改變
            known = new Set(snapshot.docs.map(doc => doc.id));
            const items = snapshot.docs.map(doc => doc.data());
            if (synced) { window.onFirebaseTodosUpdate?.(items); return; }
            synced = true;
            fresh = !meta.exists;
            // 沒有完成標記但已有文件，代表上次轉換到一半：兩邊合併後重做
            const nothingYet = fresh && !legacy && !items.length;
            window.onFirebaseInitialSync?.(nothingYet ? null : Schema.mergeNewest(items, legacy || []), fresh);
        });
    }

    function toCloud(item, at) {
        const data = {};
        Object.keys(item).forEach(key => { if (item[key] != null) data[key] = item[key]; });
        return { ...data, changedAt: { all: at }, updatedAt: serverTimestamp() };
    }

    // 只送出改過的待辦、改過的欄位，所以兩台裝置改同一筆的不同欄位也都會保留
    async function flushSave() {
        clearTimeout(saveTimer);
        saveTimer = null;
        if (!queued || !currentUser || !synced) return;
        const mine = session;
        const { items, pending } = queued;
        const byId = new Map(items.map(item => [String(item.id), item]));
        const work = Object.entries(pending).filter(([id, entry]) =>
            inFlight.get(id) !== entry.rev && (entry.del || byId.has(id)));
        try {
            const commits = [];
            for (let i = 0; i < work.length; i += BATCH_SIZE) {
                const batch = db.batch();
                const sent = work.slice(i, i + BATCH_SIZE).map(([id, entry]) => {
                    const key = Schema.docId(id);
                    const ref = collection('todos').doc(key);
                    const item = byId.get(id);
                    if (entry.del) {
                        batch.delete(ref);
                        known.delete(key);
                    } else if (entry.fields && known.has(key)) {
                        const patch = { updatedAt: serverTimestamp() };
                        entry.fields.forEach(field => {
                            patch[field] = item[field] ?? null;
                            patch[`changedAt.${field}`] = entry.at;
                        });
                        batch.update(ref, patch);
                    } else {
                        batch.set(ref, toCloud(item, entry.at));
                        known.add(key);
                    }
                    inFlight.set(id, entry.rev);
                    return [id, entry.rev];
                });
                commits.push(batch.commit().then(() => {
                    if (mine !== session) return;
                    sent.forEach(([id, rev]) => { if (inFlight.get(id) === rev) inFlight.delete(id); });
                    window.onFirebaseSaved?.(sent);
                }));
            }
            await Promise.all(commits);
            if (mine !== session) return;
            retryDelay = RETRY_MIN;
            if (fresh) {
                fresh = false;
                await collection('data').doc('meta').set({
                    schemaVersion: Schema.SCHEMA_VERSION, migratedAt: serverTimestamp(),
                }, { merge: true });
            }
        } catch (error) {
            // not-found：別台裝置剛刪掉這筆，馬上重新同步，把這裡的修改整筆寫回去
            if (mine === session) restartLater(error, error.code === 'not-found' ? 0 : retryDelay);
        }
    }

    // === 會員頭像 ===
    // 自己上傳的照片縮小後以 data URL 存在 users/{uid}/data/avatar，跟著帳號同步。
    // 顯示順序：上傳的照片 → 選的角色 → Google 帳號照片 → 預設角色（畫面在 member-avatar.js）
    const AVATAR_SIZE = 256;
    let customAvatar    = null;
    let avatarCharacter = null;
    let stopAvatar      = null;

    const avatarDoc = () => collection('data').doc('avatar');

    function renderAvatar() {
        window.StarwishMemberAvatar?.show({ custom: customAvatar, character: avatarCharacter, google: currentUser?.photoURL || null });
        document.querySelectorAll('[data-avatar-remove]').forEach(el => { el.hidden = !customAvatar; });
    }

    function watchAvatar() {
        stopAvatar?.();
        stopAvatar = null;
        customAvatar = null; // 換帳號時不能留著上一位的照片
        avatarCharacter = null;
        if (currentUser) {
            stopAvatar = avatarDoc().onSnapshot(doc => {
                const image = doc.data()?.image;
                customAvatar = typeof image === 'string' && image.startsWith('data:image/') ? image : null;
                avatarCharacter = doc.data()?.character || null;
                renderAvatar();
            }, error => console.warn('[Firebase] 讀取頭像失敗：', error.message));
        }
        renderAvatar();
    }

    // 從中間裁成正方形並縮小，手機照片會從幾 MB 變成幾十 KB（Firestore 一份文件上限 1 MB）
    async function shrinkImage(file) {
        const url = URL.createObjectURL(file);
        try {
            const img = new Image();
            img.src = url;
            await img.decode();
            const side = Math.min(img.naturalWidth, img.naturalHeight);
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = Math.min(AVATAR_SIZE, side);
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff'; // 透明背景的圖片轉成 JPEG 時不要變黑
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side,
                0, 0, canvas.width, canvas.height);
            return canvas.toDataURL('image/jpeg', 0.85);
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    function updateAuthUI(user) {
        document.querySelectorAll('[data-firebase-login]').forEach(el => { el.hidden = !!user; });
        document.querySelectorAll('[data-firebase-logout]').forEach(el => { el.hidden = !user; });
        document.querySelectorAll('[data-open-auth]').forEach(el => { el.hidden = !!user; });
        document.querySelectorAll('[data-open-profile]').forEach(el => { el.hidden = !user; });
        document.querySelectorAll('[data-sync-name]').forEach(el => {
            el.textContent = user ? (user.displayName?.split(' ')[0] || t('已登入')) : '';
        });
        document.querySelectorAll('[data-profile-nav-name]').forEach(el => {
            el.textContent = user ? (user.displayName?.split(' ')[0] || '會員') : '';
        });
        renderAvatar();
    }

    // 等 app.js 載入完成再監聽，確保下面的 callback 都已定義
    document.addEventListener('DOMContentLoaded', () => {
        auth.onAuthStateChanged(user => {
            stopListening();
            retryDelay = RETRY_MIN;
            currentUser = user;
            watchAvatar();
            updateAuthUI(user);
            window.onFirebaseAuthState?.(!!user);
            if (user) {
                window.onFirebaseSignedIn?.(user.uid);
                startListening();
            } else {
                window.onFirebaseSignedOut?.();
            }
        });
    });

    function scheduleDoc() {
        return db.collection('pushSchedules').doc(currentUser.uid);
    }

    window.StarwishFirebase = {
        vapidKey: VAPID_KEY,
        saveReminders(items) {
            if (!currentUser) return Promise.resolve();
            return scheduleDoc().set({
                items,
                nextAt: items.length ? items[0].at : firebase.firestore.FieldValue.delete()
            }, { merge: true });
        },
        addPushToken(token) {
            return scheduleDoc().set({ tokens: firebase.firestore.FieldValue.arrayUnion(token) }, { merge: true });
        },
        removePushToken(token) {
            return scheduleDoc().set({ tokens: firebase.firestore.FieldValue.arrayRemove(token) }, { merge: true });
        },
        // 跟著帳號走的設定，回傳取消監聽的函式
        watchPrefs(onPrefs) {
            return collection('data').doc('prefs').onSnapshot(doc => onPrefs(doc.data() || {}),
                error => console.warn('[Firebase] 讀取設定失敗：', error.message));
        },
        savePrefs(patch) {
            return collection('data').doc('prefs').set(patch, { merge: true });
        },
        signIn() {
            return auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
        },
        async signOut() {
            // 先送出最後的修改並移除這台裝置的推播 token；離線時最多等 3 秒，沒送達的待辦記在本機，下次登入再送
            await Promise.race([
                Promise.all([
                    flushSave(),
                    Promise.resolve(window.StarwishReminders?.beforeSignOut()).catch(() => {}),
                ]),
                new Promise(resolve => setTimeout(resolve, 3000))
            ]);
            return auth.signOut();
        },
        getUid() { return currentUser ? currentUser.uid : null; },
        isSynced() { return synced; },
        // 等第一次同步完成；連不上雲端時最多等 5 秒，讓本機功能仍可使用
        async whenSynced() {
            const deadline = Date.now() + 5000;
            while (currentUser && !synced && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
        },
        getIdToken() {
            return currentUser ? currentUser.getIdToken() : Promise.resolve(null);
        },
        async registerWithEmail(name, email, password) {
            const cred = await auth.createUserWithEmailAndPassword(email, password);
            if (name) await cred.user.updateProfile({ displayName: name });
            updateAuthUI(cred.user);
            return cred;
        },
        signInWithEmail(email, password) {
            return auth.signInWithEmailAndPassword(email, password);
        },
        async updateDisplayName(name) {
            if (!currentUser) throw new Error('未登入');
            await currentUser.updateProfile({ displayName: name });
            updateAuthUI(currentUser);
        },
        updatePassword(newPassword) {
            if (!currentUser) throw new Error('未登入');
            return currentUser.updatePassword(newPassword);
        },
        // 回傳的 Promise 要等伺服器確認才完成（離線時會一直等），畫面靠監聽立即更新
        async saveAvatar(file) {
            if (!currentUser) throw new Error('未登入');
            const uid = currentUser.uid;
            const image = await shrinkImage(file);
            if (currentUser?.uid !== uid) throw new Error('帳號已變更');
            return { saved: avatarDoc().set({ image, updatedAt: serverTimestamp() }) };
        },
        // 選角色會取代上傳的照片；傳 null 回到 Google 照片或預設角色
        saveAvatarCharacter(character) {
            if (!currentUser) return Promise.reject(new Error('未登入'));
            return character ? avatarDoc().set({ character, updatedAt: serverTimestamp() }) : avatarDoc().delete();
        },
        removeAvatar() {
            if (!currentUser) return Promise.reject(new Error('未登入'));
            return avatarDoc().delete();
        },
        getProfile() {
            if (!currentUser) return null;
            return {
                uid: currentUser.uid,
                displayName: currentUser.displayName,
                email: currentUser.email,
                photoURL: currentUser.photoURL,
                isEmailProvider: currentUser.providerData.some(p => p.providerId === 'password'),
                createdAt: currentUser.metadata.creationTime,
            };
        },
        // pending 的格式見 data.js
        saveTodos(items, pending) {
            // 第一次同步完成前不寫入，避免蓋掉還沒讀到的雲端資料；修改記在本機，同步時再合併
            if (!currentUser || !synced) return;
            queued = { items, pending };
            clearTimeout(saveTimer);
            saveTimer = setTimeout(flushSave, 400);
        }
    };

    // === 待辦以外的資料（目標、計畫、時間紀錄、日記、對話、星星） ===
    // name 是 data.js 裡 COLLECTIONS 的名稱。離線時寫入會先存在本機快取，
    // 但回傳的 Promise 要等伺服器確認才完成，所以畫面不要等它，用 watch 更新即可。
    function assertReady(name) {
        if (!Schema.COLLECTIONS[name]) throw new Error(`未知的資料：${name}`);
        if (!currentUser) throw new Error('未登入');
    }

    function write(batch, name, item) {
        const now = new Date().toISOString();
        batch.set(collection(name).doc(Schema.docId(item.id)),
            { lastModified: now, ...Schema.pick(name, item), updatedAt: serverTimestamp() }, { merge: true });
    }

    window.StarwishData = {
        // 持續監聽，資料一變就呼叫 onItems(陣列)。回傳取消監聽的函式。
        // range = { from, to }（含頭尾）只讀取某段日期，適用 timeEntries、diary、chats。
        watch(name, onItems, range, onError) {
            assertReady(name);
            let query = collection(name);
            const field = Schema.RANGE_FIELD[name];
            if (range?.from) query = query.where(field, '>=', range.from);
            if (range?.to) query = query.where(field, '<=', range.to);
            return query.onSnapshot(
                snapshot => onItems(snapshot.docs.map(doc => Schema.normalize(name, doc.data()))),
                error => {
                    console.warn(`[Firebase] 讀取 ${name} 失敗：`, error.message);
                    onError?.(error);
                });
        },
        // 新增或更新。只會改到有給的欄位；新增時記得給 created。
        async save(name, item) { return this.saveAll(name, [item]); },
        async saveAll(name, items) {
            assertReady(name);
            const commits = [];
            for (let i = 0; i < items.length; i += BATCH_SIZE) {
                const batch = db.batch();
                items.slice(i, i + BATCH_SIZE).forEach(item => write(batch, name, item));
                commits.push(batch.commit());
            }
            await Promise.all(commits);
        },
        // 把 values 接到陣列欄位後面，不會蓋掉別台裝置剛加的
        async append(name, id, field, values, patch) {
            assertReady(name);
            return collection(name).doc(Schema.docId(id)).set({
                ...patch, id: String(id), lastModified: new Date().toISOString(),
                [field]: firebase.firestore.FieldValue.arrayUnion(...values), updatedAt: serverTimestamp(),
            }, { merge: true });
        },
        async remove(name, id) {
            assertReady(name);
            return collection(name).doc(Schema.docId(id)).delete();
        },
        // 讀一次；連得上時讀雲端，離線時讀本機快取。range 同 watch。
        async all(name, range) {
            assertReady(name);
            let query = collection(name);
            const field = Schema.RANGE_FIELD[name];
            if (range?.from) query = query.where(field, '>=', range.from);
            if (range?.to) query = query.where(field, '<=', range.to);
            const snapshot = await query.get();
            return snapshot.docs.map(doc => Schema.normalize(name, doc.data()));
        },
    };

    document.addEventListener('click', event => {
        if (event.target.closest('[data-firebase-login]')) {
            window.StarwishFirebase.signIn().catch(err => {
                if (err.code !== 'auth/popup-closed-by-user') {
                    alert(t('Google 登入失敗：{msg}', { msg: err.message }));
                }
            });
        }
        if (event.target.closest('[data-firebase-logout]')) {
            if (window.confirm(t('確定要登出嗎？你的待辦會先收起來，重新登入後會再出現。'))) {
                document.querySelector('[data-profile-dialog]')?.close();
                window.StarwishFirebase.signOut();
            }
        }
    });
})();
