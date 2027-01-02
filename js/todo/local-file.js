// 把待辦同時寫進使用者選的本機檔案（只有部分瀏覽器支援）。

// === 本機檔案儲存 (File System Access API + IndexedDB) ===
const _FS_IDB = 'starwish_fs_db';
const _FS_STORE = 'handles';
const _FS_KEY = 'dataFile';
let fsHandle = null;
let _fsPersistTimer = null;

function _idbOpen() {
    return new Promise((res, rej) => {
        const req = indexedDB.open(_FS_IDB, 1);
        req.onupgradeneeded = e => e.target.result.createObjectStore(_FS_STORE);
        req.onsuccess = e => res(e.target.result);
        req.onerror = () => rej(req.error);
    });
}
async function _idbGet() {
    try { const db = await _idbOpen(); return await new Promise((res, rej) => { const r = db.transaction(_FS_STORE).objectStore(_FS_STORE).get(_FS_KEY); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); }); } catch { return null; }
}
async function _idbSet(handle) {
    try { const db = await _idbOpen(); await new Promise((res, rej) => { const r = db.transaction(_FS_STORE,'readwrite').objectStore(_FS_STORE).put(handle, _FS_KEY); r.onsuccess = res; r.onerror = () => rej(r.error); }); } catch {}
}
async function _idbDel() {
    try { const db = await _idbOpen(); await new Promise((res, rej) => { const r = db.transaction(_FS_STORE,'readwrite').objectStore(_FS_STORE).delete(_FS_KEY); r.onsuccess = res; r.onerror = () => rej(r.error); }); } catch {}
}

function _updateFsUI() {
    const info = document.getElementById('fs-file-info');
    const btn = document.getElementById('fs-link-btn');
    if (!info || !btn) return;
    if (fsHandle === 'lost') {
        info.textContent = t('⚠️ 需要重新授權才能繼續寫入');
        info.className = 'fs-warn';
        btn.textContent = t('重新授權');
        btn.dataset.fsAction = 'relink';
    } else if (fsHandle) {
        info.textContent = '💾 ' + (fsHandle.name || 'starwish-data.json');
        info.className = 'fs-linked';
        btn.textContent = t('取消連結');
        btn.dataset.fsAction = 'unlink';
    } else {
        info.textContent = t('使用瀏覽器暫存');
        info.className = '';
        btn.textContent = t('啟用本機儲存');
        btn.dataset.fsAction = 'link';
    }
}

async function _writeFsData() {
    if (!fsHandle || fsHandle === 'lost') return;
    // 先固定內容與檔案，等待期間登出也不會寫錯資料
    const handle = fsHandle;
    const content = JSON.stringify({ version: 1, savedAt: new Date().toISOString(), todos, labels: userLabels }, null, 2);
    try {
        const perm = await handle.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted') { if (fsHandle === handle) { fsHandle = 'lost'; _updateFsUI(); } return; }
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
    } catch (e) { console.warn('[starwish] fs write error', e); }
}

function _scheduleFsPersist() {
    clearTimeout(_fsPersistTimer);
    _fsPersistTimer = setTimeout(_writeFsData, 600);
}

async function linkLocalFile() {
    if (!window.showSaveFilePicker) return;
    try {
        const h = await window.showSaveFilePicker({
            suggestedName: 'starwish-data.json',
            types: [{ description: t('JSON 資料'), accept: { 'application/json': ['.json'] } }],
        });
        fsHandle = h;
        await _idbSet(h);
        await _writeFsData();
        _updateFsUI();
        setSettingsStatus(t('已啟用本機儲存：{name}', { name: h.name }));
    } catch (e) { if (e.name !== 'AbortError') console.warn('[starwish] linkLocalFile', e); }
}

async function unlinkLocalFile() {
    fsHandle = null;
    await _idbDel();
    _updateFsUI();
    setSettingsStatus(t('已取消本機儲存，改用瀏覽器暫存。'));
}

async function relinkLocalFile() {
    const h = await _idbGet();
    if (!h) { fsHandle = null; _updateFsUI(); return; }
    try {
        const perm = await h.requestPermission({ mode: 'readwrite' });
        if (perm === 'granted') { fsHandle = h; _updateFsUI(); await _writeFsData(); setSettingsStatus(t('重新授權成功。')); }
    } catch {}
}

async function initFileStorage() {
    if (!window.showSaveFilePicker) { _updateFsUI(); return; }
    const h = await _idbGet();
    if (!h) { _updateFsUI(); return; }
    try {
        const perm = await h.queryPermission({ mode: 'readwrite' });
        if (perm === 'granted') {
            // 本機檔案優先 — 覆蓋 localStorage 資料
            const file = await h.getFile();
            const data = JSON.parse(await file.text());
            // 已和雲端同步過就不再套用檔案，否則較舊的檔案會被當成使用者的修改送上雲端
            if (data && Array.isArray(data.todos) && !window.StarwishFirebase?.isSynced()) {
                todos = data.todos.map(migrateTodo);
                savedTodos = snapshotTodos();
                if (Array.isArray(data.labels)) userLabels = data.labels.filter(l => typeof l === 'string' && l.trim());
                try { localStorage.setItem(STORAGE_KEY, JSON.stringify(todos)); } catch {}
                try { localStorage.setItem(LABELS_KEY, JSON.stringify(userLabels)); } catch {}
                renderList();
            }
            fsHandle = h;
        } else {
            fsHandle = 'lost';
        }
    } catch { fsHandle = 'lost'; }
    _updateFsUI();
}
