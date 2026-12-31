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

    // ════════════════════════════════════════════════════════
    // Firestore 安全規則（貼到 Firebase Console → Firestore → 規則）：
    //
    // rules_version = '2';
    // service cloud.firestore {
    //   match /databases/{database}/documents {
    //     match /users/{userId}/data/{document} {
    //       allow read, write: if request.auth != null && request.auth.uid == userId;
    //     }
    //   }
    // }
    // ════════════════════════════════════════════════════════

    if (!FIREBASE_CONFIG) return;

    const app  = firebase.initializeApp(FIREBASE_CONFIG);
    const db   = firebase.firestore(app);
    const auth = firebase.auth(app);

    let currentUser    = null;
    let unsubscribe    = null;
    let saveTimer      = null;
    let pendingTodos   = null;
    let lastSavedKey   = null;
    let synced         = false; // 這次登入是否已和雲端完成第一次同步

    function todosDoc() {
        return db.collection('users').doc(currentUser.uid).collection('data').doc('todos');
    }

    // Firestore 回傳的欄位順序和本機不同，比對前先固定順序
    function itemsKey(items) {
        return JSON.stringify(items.map(item => Object.keys(item).sort().map(key => [key, item[key]])));
    }

    function stopListening() {
        if (unsubscribe) { unsubscribe(); unsubscribe = null; }
        clearTimeout(saveTimer);
        saveTimer = null;
        pendingTodos = null;
        lastSavedKey = null;
        synced = false;
    }

    function startListening() {
        unsubscribe = todosDoc().onSnapshot({ includeMetadataChanges: true }, snapshot => {
            if (snapshot.metadata.hasPendingWrites) return; // 自己剛寫入、還沒送達的版本
            if (!synced) {
                // 離線時的空結果不代表雲端沒有資料，等伺服器回覆後才合併
                if (snapshot.metadata.fromCache) return;
                const items = snapshot.exists ? snapshot.data()?.items : null;
                if (snapshot.exists && !Array.isArray(items)) return;
                synced = true;
                if (items) lastSavedKey = itemsKey(items);
                window.onFirebaseInitialSync?.(items);
                return;
            }
            const items = snapshot.data()?.items;
            if (!Array.isArray(items)) return;
            if (saveTimer) return; // 本機有更新的修改正要送出
            const key = itemsKey(items);
            if (key === lastSavedKey) return; // 內容沒變，不觸發更新
            lastSavedKey = key;
            window.onFirebaseTodosUpdate?.(items);
        }, error => {
            console.warn('[Firebase] 監聽失敗：', error.message);
        });
    }

    async function flushSave() {
        clearTimeout(saveTimer);
        saveTimer = null;
        const items = pendingTodos;
        pendingTodos = null;
        if (!items || !currentUser) return;
        const uid = currentUser.uid;
        try {
            lastSavedKey = itemsKey(items);
            await todosDoc().set({
                items,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            if (!pendingTodos && currentUser?.uid === uid) window.onFirebaseSaved?.();
        } catch (err) {
            console.warn('[Firebase] 儲存失敗：', err.message);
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
        document.querySelectorAll('[data-open-profile] [data-profile-photo]').forEach(el => {
            el.src = user?.photoURL || '';
            el.hidden = !user?.photoURL;
        });
    }

    // 等 app.js 載入完成再監聽，確保下面的 callback 都已定義
    document.addEventListener('DOMContentLoaded', () => {
        auth.onAuthStateChanged(user => {
            stopListening();
            currentUser = user;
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

    window.StarwishFirebase = {
        signIn() {
            return auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
        },
        async signOut() {
            // 先送出最後的修改；離線時最多等 3 秒，沒送出的會留在本機，下次登入再合併
            await Promise.race([flushSave(), new Promise(resolve => setTimeout(resolve, 3000))]);
            return auth.signOut();
        },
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
        saveTodos(todos) {
            // 第一次同步完成前不寫入，避免蓋掉還沒讀到的雲端資料
            if (!currentUser || !synced) return;
            pendingTodos = todos.map(item => ({ ...item }));
            clearTimeout(saveTimer);
            saveTimer = setTimeout(flushSave, 400);
        }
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
