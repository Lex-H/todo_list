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
    let lastSavedJson  = null;

    function todosDoc() {
        return db.collection('users').doc(currentUser.uid).collection('data').doc('todos');
    }

    function startListening() {
        if (unsubscribe) { unsubscribe(); unsubscribe = null; }
        unsubscribe = todosDoc().onSnapshot(snapshot => {
            if (!snapshot.exists) {
                // 第一次登入，Firestore 是空的：把本機資料上傳
                if (typeof window.onFirebaseFirstLogin === 'function') {
                    window.onFirebaseFirstLogin();
                }
                return;
            }
            const data = snapshot.data();
            if (!Array.isArray(data?.items)) return;
            const json = JSON.stringify(data.items);
            if (json === lastSavedJson) return; // 自己寫入的，不觸發更新
            if (typeof window.onFirebaseTodosUpdate === 'function') {
                window.onFirebaseTodosUpdate(data.items);
            }
        }, error => {
            console.warn('[Firebase] 監聽失敗：', error.message);
        });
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
    }

    auth.onAuthStateChanged(user => {
        currentUser = user;
        updateAuthUI(user);
        if (user) {
            startListening();
        } else {
            if (unsubscribe) { unsubscribe(); unsubscribe = null; }
        }
    });

    window.StarwishFirebase = {
        signIn() {
            return auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
        },
        signOut() {
            lastSavedJson = null;
            return auth.signOut();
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
            if (!currentUser) return;
            clearTimeout(saveTimer);
            saveTimer = setTimeout(async () => {
                try {
                    const json = JSON.stringify(todos);
                    lastSavedJson = json;
                    await todosDoc().set({
                        items: todos,
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                } catch (err) {
                    console.warn('[Firebase] 儲存失敗：', err.message);
                }
            }, 400);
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
            if (window.confirm(t('確定要登出嗎？資料仍保留在本機。'))) {
                document.querySelector('[data-profile-dialog]')?.close();
                window.StarwishFirebase.signOut();
            }
        }
    });
})();
