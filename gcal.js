// === Google 日曆：把當天行程匯入「今天」 ===
// 只讀取主日曆。授權憑證（約 1 小時有效）只放在記憶體，不寫入本機或雲端，
// 所以每天第一次匯入需要使用者按一下，讓 Google 重新發憑證。
//
// Google Cloud Console（專案 todo-list-launch-test）需要：
//   1. 啟用 Google Calendar API
//   2. OAuth 同意畫面加入下方 SCOPE；測試階段要把使用者加入測試名單
//   3. 這個 OAuth 用戶端的「已授權的 JavaScript 來源」加入網站網址
(function () {
    const CLIENT_ID = '828270363227-1claot3d33vqdrpig3m9rv389k9lhh4q.apps.googleusercontent.com';
    const SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned.readonly';
    const EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
    const STATE_KEY = 'starwish_gcal';

    let token = null;      // { value, expiresAt }
    let importing = false;
    let promptToast = null;

    // --- 每個帳號各自的狀態：{ connected, hint, importedOn, skippedOn, seen: { 行程id: 結束日 } } ---
    const ownerKey = () => todosOwner || 'guest';

    function readAll() {
        try { return JSON.parse(localStorage.getItem(STATE_KEY)) || {}; } catch { return {}; }
    }
    function getState() {
        return { seen: {}, ...readAll()[ownerKey()] };
    }
    function setState(patch) {
        const all = readAll();
        all[ownerKey()] = { ...getState(), ...patch };
        try { localStorage.setItem(STATE_KEY, JSON.stringify(all)); } catch {}
        updateUI();
    }

    // --- 日期 ---
    const pad = n => String(n).padStart(2, '0');
    const localDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const localDateTime = d => `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const today = () => localDate(new Date());

    // --- 授權 ---
    const hasToken = () => Boolean(token && token.expiresAt > Date.now());

    // 必須由點擊直接呼叫，否則瀏覽器會擋住 Google 視窗
    function requestToken(options) {
        return new Promise((resolve, reject) => {
            const oauth = window.google?.accounts?.oauth2;
            if (!oauth) { reject(new Error(t('無法載入 Google 服務，請檢查網路或廣告阻擋程式。'))); return; }
            oauth.initTokenClient({
                client_id: CLIENT_ID,
                scope: SCOPE,
                include_granted_scopes: false,
                callback: response => {
                    if (response.error === 'access_denied' || (!response.error && !oauth.hasGrantedAllScopes(response, SCOPE))) {
                        reject(new Error(t('沒有取得讀取日曆的權限，請在 Google 視窗勾選日曆權限。')));
                    } else if (response.error) {
                        reject(new Error(response.error_description || response.error));
                    } else {
                        resolve({ value: response.access_token, expiresAt: Date.now() + (Number(response.expires_in) - 60) * 1000 });
                    }
                },
                error_callback: error => {
                    if (error.type === 'popup_closed') { resolve(null); return; }
                    reject(new Error(error.type === 'popup_failed_to_open'
                        ? t('瀏覽器擋住了 Google 視窗，請允許彈出視窗後再試一次。')
                        : error.message || error.type));
                },
            }).requestAccessToken(options);
        });
    }

    // --- 讀取行程 ---
    function fetchTodayEvents() {
        const now = new Date();
        return fetchEvents(
            new Date(now.getFullYear(), now.getMonth(), now.getDate()),
            new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
    }

    async function fetchEvents(from, to) {
        const params = new URLSearchParams({
            timeMin: from.toISOString(),
            timeMax: to.toISOString(),
            singleEvents: 'true',
            orderBy: 'startTime',
        });
        const events = [];
        let calendarName = '';
        let pageToken;
        do {
            if (pageToken) params.set('pageToken', pageToken);
            const response = await fetch(`${EVENTS_URL}?${params}`, { headers: { Authorization: `Bearer ${token.value}` } });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                if (response.status === 401) token = null;
                throw new Error(data.error?.message || `HTTP ${response.status}`);
            }
            events.push(...(data.items || []));
            calendarName = data.summary || '';
            pageToken = data.nextPageToken;
        } while (pageToken);
        return { events: events.filter(isWanted), calendarName };
    }

    function isWanted(event) {
        return event.status !== 'cancelled'
            && event.eventType !== 'workingLocation'
            && !event.attendees?.some(person => person.self && person.responseStatus === 'declined');
    }

    function eventFields(event) {
        const allDay = Boolean(event.start.date);
        let dtstart, dtend;
        if (allDay) {
            // Google 的全天行程結束日是「隔天」，換成最後一天
            const last = new Date(`${event.end?.date || event.start.date}T00:00`);
            if (event.end?.date > event.start.date) last.setDate(last.getDate() - 1);
            dtstart = `${event.start.date}T00:00`;
            dtend = `${localDate(last)}T23:59`;
        } else {
            dtstart = localDateTime(new Date(event.start.dateTime));
            dtend = localDateTime(new Date(event.end?.dateTime || event.start.dateTime));
        }
        return {
            summary: event.summary?.trim() || t('（未命名行程）'),
            description: htmlToText(event.description),
            location: event.location || '',
            dtstart, dtend, allDay,
            transp: event.transparency === 'transparent' ? 'TRANSPARENT' : 'OPAQUE',
            gcalUpdated: event.updated || null,
        };
    }

    // Google 的說明欄可能含 HTML；DOMParser 不會執行其中的程式
    function htmlToText(html) {
        if (!html) return '';
        const withBreaks = html.replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '\n');
        return new DOMParser().parseFromString(withBreaks, 'text/html').body.textContent.trim();
    }

    // --- 合併 ---
    // 待辦 id 由行程 id 決定，重複匯入或在另一台裝置匯入都會對到同一筆。
    function mergeEvents(list, events, seen, date) {
        const now = new Date().toISOString();
        const incoming = new Map(events.map(event => [event.id, event]));
        const existing = new Set();
        let updated = 0;
        let moved = 0;
        const kept = list.map(item => {
            if (!item.gcalEventId) return item;
            existing.add(item.gcalEventId);
            const event = incoming.get(item.gcalEventId);
            if (event) {
                // 只有 Google 那邊改過才更新，不蓋掉使用者在這裡的修改
                if (!event.updated || event.updated === item.gcalUpdated) return item;
                const fields = eventFields(event);
                const rescheduled = fields.dtstart.slice(0, 10) !== item.dtstart?.slice(0, 10);
                updated++;
                return { ...item, ...fields, timeBucket: rescheduled ? 'today' : item.timeBucket, lastModified: now };
            }
            // 前幾天的行程移出「今天」，待辦本身保留
            const lastDay = (item.dtend || item.dtstart || '').slice(0, 10);
            if (item.timeBucket === 'today' && item.parentId === null && lastDay && lastDay < date) {
                moved++;
                return { ...item, timeBucket: 'other', lastModified: now };
            }
            return item;
        });
        const added = events
            .filter(event => !existing.has(event.id) && !(event.id in seen))
            .map(event => migrateTodo({
                id: `gcal_${event.id}`,
                uid: event.iCalUID,
                ...eventFields(event),
                timeBucket: 'today',
                gcalCalendarId: 'primary',
                gcalEventId: event.id,
                gcalColorId: event.colorId,
                // 用行程自己的時間，跨裝置合併時才不會蓋掉另一台已完成的狀態
                created: event.created,
                lastModified: event.updated,
            }));
        return { list: [...added, ...kept], added: added.length, updated, moved };
    }

    function whenIdle() {
        // 正在編輯或拖曳時重繪清單會打斷使用者
        return new Promise(resolve => {
            const check = () => (activeEditInput || activeDrag ? setTimeout(check, 300) : resolve());
            check();
        });
    }

    async function importToday() {
        if (importing) return;
        importing = true;
        updateUI();
        const owner = ownerKey();
        const date = today();
        try {
            const { events, calendarName } = await fetchTodayEvents();
            await window.StarwishFirebase?.whenSynced?.();
            await whenIdle();
            if (ownerKey() !== owner) return; // 等待期間換了帳號
            const { seen } = getState();
            const result = mergeEvents(todos, events, seen, date);
            if (result.added || result.updated || result.moved) {
                recordUndo();
                todos = result.list;
                persistTodos();
                renderList();
            }
            // 記住匯入過的行程，使用者刪掉後不會又跑回來；結束的行程不必再記
            const nextSeen = Object.fromEntries(Object.entries(seen).filter(([, end]) => end >= date));
            events.forEach(event => { nextSeen[event.id] = eventFields(event).dtend.slice(0, 10); });
            setState({
                connected: true, importedOn: date, seen: nextSeen,
                hint: calendarName.includes('@') ? calendarName : getState().hint,
            });
            const changed = result.added || result.updated;
            const message = changed
                ? t('Google 日曆：新增 {n} 個、更新 {m} 個行程', { n: result.added, m: result.updated })
                : t('今天的行程已是最新');
            setSettingsStatus(message);
            if (changed) showViewChangeToast(message);
        } finally {
            importing = false;
            updateUI();
        }
    }

    function reportError(error) {
        const message = t('Google 日曆匯入失敗：{msg}', { msg: error.message });
        console.warn('[gcal]', error);
        if (document.querySelector('[data-settings-dialog]')?.open) setSettingsStatus(message);
        else alert(message);
    }

    async function handleImportClick() {
        closePrompt();
        const owner = ownerKey();
        const { connected, hint } = getState();
        try {
            if (!hasToken()) {
                const fresh = await requestToken(connected ? { prompt: '', login_hint: hint } : { prompt: 'select_account' });
                if (!fresh || ownerKey() !== owner) return;
                token = fresh;
            }
            await importToday();
        } catch (error) { reportError(error); }
    }

    function disconnect() {
        if (token) window.google?.accounts?.oauth2?.revoke(token.value);
        token = null;
        closePrompt();
        setState({ connected: false, hint: null, importedOn: null, skippedOn: null });
        window.StarwishCalendar?.reset();
        if (document.body.classList.contains('calendar-open')) renderList();
        setSettingsStatus('');
    }

    // --- 每日提示 ---
    function checkDaily() {
        const { connected, importedOn, skippedOn } = getState();
        const date = today();
        if (!connected || importedOn === date || skippedOn === date) { closePrompt(); return; }
        if (importing || promptToast || document.visibilityState !== 'visible') return;
        if (hasToken()) {
            importToday().catch(error => {
                console.warn('[gcal]', error);
                token = null; // 改由提示請使用者按一下重試
            });
            return;
        }
        showPrompt();
    }

    function showPrompt() {
        const toast = document.createElement('div');
        toast.className = 'tag-confirm-toast';
        toast.dataset.gcalPrompt = '';
        const message = document.createElement('span');
        message.textContent = t('要匯入今天的 Google 日曆行程嗎？');
        const actions = document.createElement('div');
        actions.className = 'toast-actions';
        const accept = document.createElement('button');
        accept.type = 'button'; accept.className = 'toast-btn-add'; accept.textContent = t('匯入');
        accept.addEventListener('click', handleImportClick);
        const skip = document.createElement('button');
        skip.type = 'button'; skip.className = 'toast-btn-skip'; skip.textContent = t('略過');
        skip.addEventListener('click', () => { closePrompt(); setState({ skippedOn: today() }); });
        actions.append(accept, skip);
        toast.append(message, actions);
        promptToast = toast;
        document.getElementById('tag-toast-container').append(toast);
        requestAnimationFrame(() => toast.classList.add('toast-visible'));
    }

    function closePrompt() {
        promptToast?.remove();
        promptToast = null;
    }

    // --- 設定頁 ---
    const statusEl = document.querySelector('[data-gcal-status]');
    const importBtn = document.querySelector('[data-gcal-import]');
    const disconnectBtn = document.querySelector('[data-gcal-disconnect]');

    function updateUI() {
        const { connected, importedOn } = getState();
        statusEl.textContent = !connected ? t('尚未連結')
            : importedOn === today() ? t('今天的行程已匯入') : t('已連結，尚未匯入今天的行程');
        importBtn.textContent = connected ? t('立即匯入') : t('連結 Google 日曆');
        importBtn.disabled = importing;
        disconnectBtn.hidden = !connected;
    }

    importBtn.addEventListener('click', handleImportClick);
    disconnectBtn.addEventListener('click', disconnect);
    document.addEventListener('visibilitychange', checkDaily);
    setInterval(checkDaily, 60 * 1000); // 頁面開著跨過午夜時也會提示
    setTimeout(checkDaily, 1500);
    updateUI();

    window.StarwishGcal = {
        onLangChange() { closePrompt(); updateUI(); checkDaily(); },
        onOwnerChange() { token = null; closePrompt(); updateUI(); window.StarwishCalendar?.reset(); },
        // 以下給日曆頁使用
        hasToken,
        connect: handleImportClick, // 要由點擊直接呼叫
        async listRange(from, to) {
            const { events } = await fetchEvents(from, to);
            return events.map(event => ({ id: event.id, ...eventFields(event) }));
        },
    };
})();
