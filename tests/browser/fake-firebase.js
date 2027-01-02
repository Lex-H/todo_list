// 測試用的假 Firebase：在瀏覽器裡取代 firebase-*-compat.js。
// 資料放在 localStorage 的 __cloud，所以重新整理後還在，也可以用同一份資料模擬「另一台裝置」。
(function () {
    const read = () => JSON.parse(localStorage.getItem('__cloud') || '{}');
    const watchers = new Set();
    const SERVER_TIME = { __op: 'time' };

    function write(change) {
        const cloud = read();
        change(cloud);
        localStorage.setItem('__cloud', JSON.stringify(cloud));
        setTimeout(() => watchers.forEach(notify => notify()));
    }

    function applyValue(target, key, value) {
        if (value?.__op === 'delete') delete target[key];
        else if (value?.__op === 'time') target[key] = { seconds: Math.floor(Date.now() / 1000) };
        else if (value?.__op === 'union') target[key] = [...(target[key] || []), ...value.values];
        else if (value?.__op === 'remove') target[key] = (target[key] || []).filter(item => !value.values.includes(item));
        else if (value !== undefined) target[key] = value;
    }

    function setDoc(cloud, path, data, merge) {
        const target = merge ? cloud[path] || {} : {};
        Object.entries(data).forEach(([key, value]) => applyValue(target, key, value));
        cloud[path] = target;
    }

    function updateDoc(cloud, path, patch) {
        if (!cloud[path]) throw Object.assign(new Error('not found'), { code: 'not-found' });
        Object.entries(patch).forEach(([key, value]) => {
            const parts = key.split('.');
            const last = parts.pop();
            applyValue(parts.reduce((node, part) => (node[part] ??= {}), cloud[path]), last, value);
        });
    }

    const docSnapshot = (path, data) => ({
        id: path.split('/').pop(), exists: data !== undefined, data: () => data, metadata: { fromCache: false },
    });

    function watch(getValue, toSnapshot, args) {
        const onNext = args.find(arg => typeof arg === 'function');
        let last = null;
        const notify = () => {
            const value = getValue();
            const key = JSON.stringify(value);
            if (key === last) return;
            last = key;
            onNext(toSnapshot(value));
        };
        watchers.add(notify);
        setTimeout(() => { if (watchers.has(notify)) notify(); });
        return () => watchers.delete(notify);
    }

    function doc(path) {
        return {
            path,
            collection: name => collection(`${path}/${name}`),
            set: async (data, options) => write(cloud => setDoc(cloud, path, data, options?.merge)),
            delete: async () => write(cloud => { delete cloud[path]; }),
            get: async () => docSnapshot(path, read()[path]),
            onSnapshot: (...args) => watch(() => read()[path], data => docSnapshot(path, data), args),
        };
    }

    function collection(path, filters = []) {
        const rows = () => Object.entries(read()).filter(([key, data]) =>
            key.startsWith(`${path}/`) && !key.slice(path.length + 1).includes('/')
            && filters.every(([field, op, value]) => (op === '>=' ? data[field] >= value : data[field] <= value)));
        const toSnapshot = list => ({
            docs: list.map(([key, data]) => docSnapshot(key, data)),
            docChanges: () => list, metadata: { fromCache: false },
        });
        return {
            doc: id => doc(`${path}/${id}`),
            where: (...filter) => collection(path, [...filters, filter]),
            get: async () => toSnapshot(rows()),
            onSnapshot: (...args) => watch(rows, toSnapshot, args),
        };
    }

    const db = {
        settings() {},
        enablePersistence: async () => {},
        collection,
        batch() {
            const steps = [];
            return {
                set: (ref, data, options) => steps.push(cloud => setDoc(cloud, ref.path, data, options?.merge)),
                update: (ref, patch) => steps.push(cloud => updateDoc(cloud, ref.path, patch)),
                delete: ref => steps.push(cloud => { delete cloud[ref.path]; }),
                commit: async () => write(cloud => steps.forEach(step => step(cloud))),
            };
        },
    };

    const toUser = uid => uid && {
        uid, displayName: `${uid} 測試`, email: `${uid}@example.com`, photoURL: '',
        providerData: [{ providerId: 'password' }], metadata: { creationTime: '2026-01-01T00:00:00Z' },
        getIdToken: async () => 'token', updateProfile: async () => {}, updatePassword: async () => {},
    };
    let authListener = null;
    const signIn = uid => {
        if (uid) localStorage.setItem('__uid', uid); else localStorage.removeItem('__uid');
        authListener?.(toUser(uid));
        return { user: toUser(uid) };
    };
    const auth = {
        onAuthStateChanged(listener) {
            authListener = listener;
            setTimeout(() => listener(toUser(localStorage.getItem('__uid'))));
        },
        signInWithEmailAndPassword: async email => signIn(email.split('@')[0]),
        createUserWithEmailAndPassword: async email => signIn(email.split('@')[0]),
        signOut: async () => { signIn(null); },
    };

    const firestore = () => db;
    firestore.FieldValue = {
        serverTimestamp: () => SERVER_TIME,
        delete: () => ({ __op: 'delete' }),
        arrayUnion: (...values) => ({ __op: 'union', values }),
        arrayRemove: (...values) => ({ __op: 'remove', values }),
    };
    window.firebase = { initializeApp: () => ({}), firestore, auth: () => auth };
})();
