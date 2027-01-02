// === Google 日曆雙向同步 ===
// - Google 主日曆今天的行程自動變成「今天」的待辦；其他日子的行程顯示在日曆頁，點開或拖曳時才變成待辦。
// - 有日期的待辦自動寫進 Google 主日曆。之後任何一邊修改、刪除，另一邊都會跟著變。
// - 網頁開著時每分鐘同步一次；切回這個分頁、修改待辦後也會同步。網頁關著時不會同步。
// 哪一邊的修改優先，見 gcal-merge.js。
//
// 使用者同意一次後，長期憑證留在後端（functions/calendar.js）；這裡只在記憶體保存約 1 小時有效的短期憑證。
//
// Google Cloud Console（專案 todo-list-launch-test）需要：
//   1. 啟用 Google Calendar API
//   2. OAuth 同意畫面加入下方 SCOPE，並發布為正式版（測試狀態下授權 7 天就失效）
//   3. 這個 OAuth 用戶端的「已授權的 JavaScript 來源」加入網站網址
//   4. 用戶端密鑰存成 Functions 的 GOOGLE_OAUTH_CLIENT_SECRET，並部署 calendarAuth
(function () {
    const CLIENT_ID = '828270363227-1claot3d33vqdrpig3m9rv389k9lhh4q.apps.googleusercontent.com'; // 同 functions/calendar.js
    const SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned';
    const AUTH_URL = 'https://asia-east1-todo-list-launch-test.cloudfunctions.net/calendarAuth';
    const EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
    const EVENT_FIELDS = 'id,status,summary,description,location,start,end,created,updated,iCalUID,eventType,'
        + 'organizer(self),guestsCanModify,locked,attendees(self,responseStatus),transparency,colorId,recurrence';
    const STATE_KEY = 'starwish_gcal';
    const MINUTE = 60 * 1000;
    const SYNC_EVERY = MINUTE;
    const FULL_EVERY = 15 * MINUTE; // 中間只讀有改變的行程
    const DAYS_BACK = 7;
    const DAYS_AHEAD = 90;
    const CLEAR_LIMIT = 10; // 一次少掉這麼多筆，當成清空清單，不去刪 Google 的行程
    const M = window.StarwishGcalMerge;

    // --- 翻譯（欄位順序同 i18n.js：en, ja, zh-CN, de, fr, es, ko, pt, ru, id, vi, it） ---
    window.I18N.extend({
        '連結後，Google 日曆和這裡有日期的待辦會自動雙向同步，今天的行程會出現在「今天」。語音對話時，行程標題會和其他待辦一起傳給 AI。': ['Once connected, Google Calendar and your dated to-dos sync both ways automatically, and today\'s events appear in Today. During voice chat, event titles are sent to the AI along with your other to-dos.', '連携すると、Google カレンダーと日付のある ToDo が自動で双方向に同期され、今日の予定が「今日」に表示されます。音声チャットでは、予定のタイトルが他の ToDo と一緒に AI へ送信されます。', '连接后，Google 日历和这里有日期的待办会自动双向同步，今天的日程会出现在「今天」。语音对话时，日程标题会和其他待办一起传给 AI。', 'Nach dem Verbinden werden Google Kalender und deine Aufgaben mit Datum automatisch in beide Richtungen synchronisiert; heutige Termine erscheinen unter „Heute“. Beim Sprachchat werden Termintitel zusammen mit deinen anderen Aufgaben an die KI gesendet.', 'Une fois connecté, Google Agenda et vos tâches datées se synchronisent automatiquement dans les deux sens, et les événements du jour apparaissent dans « Aujourd\'hui ». Lors du chat vocal, les titres des événements sont envoyés à l\'IA avec vos autres tâches.', 'Al conectar, Google Calendar y tus tareas con fecha se sincronizan automáticamente en ambos sentidos y los eventos del día aparecen en «Hoy». En el chat de voz, los títulos de los eventos se envían a la IA junto con tus demás tareas.', '연결하면 Google 캘린더와 날짜가 있는 할 일이 자동으로 양방향 동기화되고, 오늘 일정이 \'오늘\'에 표시됩니다. 음성 대화 시 일정 제목이 다른 할 일과 함께 AI로 전송됩니다.', 'Ao conectar, o Google Agenda e suas tarefas com data são sincronizados automaticamente nos dois sentidos, e os eventos do dia aparecem em “Hoje”. No chat de voz, os títulos dos eventos são enviados à IA junto com suas outras tarefas.', 'После подключения Google Календарь и задачи с датой автоматически синхронизируются в обе стороны, а события дня появляются в «Сегодня». В голосовом чате названия событий отправляются ИИ вместе с другими задачами.', 'Setelah terhubung, Google Kalender dan tugas bertanggal disinkronkan otomatis dua arah, dan acara hari ini muncul di Hari Ini. Saat obrolan suara, judul acara dikirim ke AI bersama tugas lainnya.', 'Sau khi kết nối, Google Lịch và việc có ngày sẽ tự động đồng bộ hai chiều, lịch hôm nay hiện trong Hôm nay. Khi trò chuyện bằng giọng nói, tiêu đề sự kiện được gửi đến AI cùng các việc cần làm khác.', 'Dopo il collegamento, Google Calendar e le attività con data si sincronizzano automaticamente in entrambe le direzioni e gli eventi di oggi compaiono in Oggi. Nella chat vocale, i titoli degli eventi vengono inviati all\'IA insieme alle altre attività.'],
        '立即同步': ['Sync now', '今すぐ同期', '立即同步', 'Jetzt synchronisieren', 'Synchroniser', 'Sincronizar ahora', '지금 동기화', 'Sincronizar agora', 'Синхронизировать', 'Sinkronkan', 'Đồng bộ ngay', 'Sincronizza ora'],
        '同步中…': ['Syncing…', '同期中…', '同步中…', 'Synchronisiert…', 'Synchronisation…', 'Sincronizando…', '동기화 중…', 'Sincronizando…', 'Синхронизация…', 'Menyinkronkan…', 'Đang đồng bộ…', 'Sincronizzazione…'],
        '已連結 {email}': ['Connected: {email}', '連携済み：{email}', '已连接 {email}', 'Verbunden: {email}', 'Connecté : {email}', 'Conectado: {email}', '연결됨: {email}', 'Conectado: {email}', 'Подключено: {email}', 'Terhubung: {email}', 'Đã kết nối: {email}', 'Collegato: {email}'],
        '已同步 {email}（{time}）': ['Synced {email} ({time})', '同期済み {email}（{time}）', '已同步 {email}（{time}）', 'Synchronisiert: {email} ({time})', 'Synchronisé : {email} ({time})', 'Sincronizado: {email} ({time})', '동기화됨: {email} ({time})', 'Sincronizado: {email} ({time})', 'Синхронизировано: {email} ({time})', 'Tersinkron: {email} ({time})', 'Đã đồng bộ {email} ({time})', 'Sincronizzato: {email} ({time})'],
        '要連結 Google 日曆嗎？連結後兩邊會自動同步。': ['Connect Google Calendar? Both sides will then sync automatically.', 'Google カレンダーと連携しますか？連携後は自動で同期されます。', '要连接 Google 日历吗？连接后两边会自动同步。', 'Google Kalender verbinden? Danach wird automatisch synchronisiert.', 'Connecter Google Agenda ? La synchronisation sera automatique.', '¿Conectar Google Calendar? Después se sincronizará automáticamente.', 'Google 캘린더를 연결할까요? 연결하면 자동으로 동기화됩니다.', 'Conectar o Google Agenda? Depois a sincronização é automática.', 'Подключить Google Календарь? Дальше всё синхронизируется автоматически.', 'Hubungkan Google Kalender? Setelah itu sinkron otomatis.', 'Kết nối Google Lịch? Sau đó hai bên tự động đồng bộ.', 'Collegare Google Calendar? Poi la sincronizzazione è automatica.'],
        'Google 日曆的連結已失效，請重新連結。': ['The Google Calendar connection expired. Please reconnect.', 'Google カレンダーの連携が切れました。もう一度連携してください。', 'Google 日历的连接已失效，请重新连接。', 'Die Verbindung zu Google Kalender ist abgelaufen. Bitte neu verbinden.', 'La connexion à Google Agenda a expiré. Reconnectez-vous.', 'La conexión con Google Calendar caducó. Vuelve a conectar.', 'Google 캘린더 연결이 만료되었습니다. 다시 연결해 주세요.', 'A conexão com o Google Agenda expirou. Conecte novamente.', 'Подключение к Google Календарю истекло. Подключите снова.', 'Koneksi Google Kalender kedaluwarsa. Hubungkan lagi.', 'Kết nối Google Lịch đã hết hạn. Vui lòng kết nối lại.', 'Il collegamento a Google Calendar è scaduto. Ricollegalo.'],
        '連結': ['Connect', '連携', '连接', 'Verbinden', 'Connecter', 'Conectar', '연결', 'Conectar', 'Подключить', 'Hubungkan', 'Kết nối', 'Collega'],
        'Google 請你再同意一次，請再按一次「連結」。': ['Google needs your consent once more. Please press Connect again.', 'Google でもう一度同意が必要です。もう一度「連携」を押してください。', 'Google 需要你再同意一次，请再按一次「连接」。', 'Google benötigt noch einmal deine Zustimmung. Bitte erneut auf „Verbinden“ tippen.', 'Google demande votre accord une nouvelle fois. Appuyez encore sur Connecter.', 'Google necesita tu permiso otra vez. Pulsa Conectar de nuevo.', 'Google에서 한 번 더 동의가 필요합니다. 연결을 다시 눌러 주세요.', 'O Google precisa do seu consentimento novamente. Toque em Conectar outra vez.', 'Google просит подтвердить ещё раз. Нажмите «Подключить» снова.', 'Google memerlukan persetujuan sekali lagi. Tekan Hubungkan lagi.', 'Google cần bạn đồng ý lần nữa. Hãy nhấn Kết nối lại.', 'Google richiede di nuovo il consenso. Premi ancora Collega.'],
        '無法連線到同步服務，請稍後再試。': ['Could not reach the sync service. Please try again later.', '同期サービスに接続できません。しばらくしてからお試しください。', '无法连接到同步服务，请稍后再试。', 'Synchronisierungsdienst nicht erreichbar. Bitte später erneut versuchen.', 'Service de synchronisation injoignable. Réessayez plus tard.', 'No se pudo conectar con el servicio de sincronización. Inténtalo más tarde.', '동기화 서비스에 연결할 수 없습니다. 나중에 다시 시도해 주세요.', 'Não foi possível acessar o serviço de sincronização. Tente mais tarde.', 'Служба синхронизации недоступна. Попробуйте позже.', 'Layanan sinkronisasi tidak dapat dijangkau. Coba lagi nanti.', 'Không kết nối được dịch vụ đồng bộ. Vui lòng thử lại sau.', 'Servizio di sincronizzazione non raggiungibile. Riprova più tardi.'],
        'Google 日曆同步失敗：{msg}': ['Google Calendar sync failed: {msg}', 'Google カレンダーの同期に失敗しました：{msg}', 'Google 日历同步失败：{msg}', 'Google-Kalender-Synchronisierung fehlgeschlagen: {msg}', 'Échec de la synchronisation Google Agenda : {msg}', 'Error al sincronizar Google Calendar: {msg}', 'Google 캘린더 동기화 실패: {msg}', 'Falha ao sincronizar o Google Agenda: {msg}', 'Ошибка синхронизации Google Календаря: {msg}', 'Gagal menyinkronkan Google Kalender: {msg}', 'Đồng bộ Google Lịch thất bại: {msg}', 'Sincronizzazione di Google Calendar non riuscita: {msg}'],
        '已同步刪除 Google 日曆的行程，按「復原」可以找回。': ['Also deleted from Google Calendar. Use Undo to restore it.', 'Google カレンダーの予定も削除しました。「元に戻す」で復元できます。', '已同步删除 Google 日历的日程，按「撤销」可以找回。', 'Auch aus Google Kalender gelöscht. Mit „Rückgängig“ wiederherstellen.', 'Supprimé aussi de Google Agenda. Annulez pour le restaurer.', 'También se eliminó de Google Calendar. Usa Deshacer para recuperarlo.', 'Google 캘린더에서도 삭제했습니다. 실행 취소로 복원할 수 있습니다.', 'Também excluído do Google Agenda. Use Desfazer para restaurar.', 'Удалено и из Google Календаря. Можно вернуть через «Отменить».', 'Dihapus juga dari Google Kalender. Gunakan Urungkan untuk memulihkan.', 'Đã xóa cả trên Google Lịch. Dùng Hoàn tác để khôi phục.', 'Eliminato anche da Google Calendar. Usa Annulla per ripristinarlo.'],
        'Google 日曆刪除了 {n} 個行程，待辦也一起移除了。': ['{n} event(s) deleted in Google Calendar were removed here too.', 'Google カレンダーで削除された {n} 件を、ここでも削除しました。', 'Google 日历删除了 {n} 个日程，待办也一起移除了。', '{n} in Google Kalender gelöschte Termine wurden auch hier entfernt.', '{n} événement(s) supprimé(s) dans Google Agenda ont aussi été retirés ici.', 'Se quitaron aquí {n} evento(s) eliminados en Google Calendar.', 'Google 캘린더에서 삭제된 일정 {n}개를 여기에서도 제거했습니다.', '{n} evento(s) excluído(s) no Google Agenda também foram removidos aqui.', 'Удалено здесь событий, удалённых в Google Календаре: {n}.', '{n} acara yang dihapus di Google Kalender juga dihapus di sini.', 'Đã xóa ở đây {n} sự kiện bị xóa trên Google Lịch.', 'Rimossi anche qui {n} eventi eliminati in Google Calendar.'],
        '這個行程由別人主辦，不能在這裡修改。': ['This event is organized by someone else and can\'t be changed here.', 'この予定は他の人が主催しているため、ここでは変更できません。', '这个日程由别人主办，不能在这里修改。', 'Dieser Termin wird von jemand anderem organisiert und kann hier nicht geändert werden.', 'Cet événement est organisé par quelqu\'un d\'autre et ne peut pas être modifié ici.', 'Este evento lo organiza otra persona y no se puede cambiar aquí.', '다른 사람이 주최한 일정이라 여기에서 수정할 수 없습니다.', 'Este evento é organizado por outra pessoa e não pode ser alterado aqui.', 'Это событие организовано другим человеком, изменить его здесь нельзя.', 'Acara ini diselenggarakan orang lain dan tidak bisa diubah di sini.', 'Sự kiện này do người khác tổ chức nên không thể sửa ở đây.', 'Questo evento è organizzato da un\'altra persona e non può essere modificato qui.'],
    });

    let token = null;          // { value, expiresAt }
    let connected = null;      // null 代表還沒問過後端
    let account = '';          // 連結的 Google 帳號
    let expired = false;       // 授權失效，要重新連結
    let session = 0;           // 換帳號或中斷連結就加一，讓進行中的同步作廢
    let syncing = false;
    let syncAgain = false;
    let lastSync = null;
    let lastError = '';
    let retryAt = 0;           // 失敗後等到這個時間才自動重試
    let failures = 0;
    let syncTimer = null;
    let promptToast = null;

    let events = new Map();    // 行程 id → 行程（讀取範圍內的，加上個別查過的）
    let syncToken = null;
    let lastFull = null;       // { at, day }
    let links = new Map();     // 待辦 id → { eventId, completed, last }：上次存檔時連動中的待辦
    let keepNext = false;
    let skipped = [];          // 雲端記住的「不要再匯入」：['行程id|最後一天']
    let stopPrefs = null;

    const cloud = () => window.StarwishFirebase;
    const today = () => M.localDate(new Date());
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    // --- 這台裝置上、每個帳號各自的狀態 ---
    // declined：不要再問要不要連結；seen：匯入過的行程 { id: 最後一天 }；deletes：等著從 Google 刪除的行程 id
    const ownerKey = () => todosOwner || 'guest';
    function readAll() {
        try { return JSON.parse(localStorage.getItem(STATE_KEY)) || {}; } catch { return {}; }
    }
    const getState = () => ({ declined: false, seen: {}, deletes: [], ...readAll()[ownerKey()] });
    function setState(patch) {
        const all = readAll();
        const { declined, seen, deletes } = { ...getState(), ...patch };
        all[ownerKey()] = { declined, seen, deletes };
        try { localStorage.setItem(STATE_KEY, JSON.stringify(all)); } catch {}
    }

    // === 授權 ===
    class AuthError extends Error {}

    async function callAuth(action, extra = {}) {
        const idToken = await cloud()?.getIdToken();
        if (!idToken) throw new AuthError(t('無法連線到同步服務，請稍後再試。'));
        let response, data;
        try {
            response = await fetch(AUTH_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
                body: JSON.stringify({ action, ...extra }),
            });
            data = await response.json();
        } catch (error) {
            console.warn('[gcal]', error);
            throw new AuthError(t('無法連線到同步服務，請稍後再試。'));
        }
        if (response.ok) return data;
        console.warn('[gcal] calendarAuth', response.status, data.error);
        throw new AuthError(data.error === 'scope_missing' ? t('沒有取得讀取日曆的權限，請在 Google 視窗勾選日曆權限。')
            : data.error === 'consent_again' ? t('Google 請你再同意一次，請再按一次「連結」。')
                : t('無法連線到同步服務，請稍後再試。'));
    }

    function applyGrant(data) {
        connected = Boolean(data.connected);
        expired = Boolean(data.expired);
        account = data.email || '';
        token = connected ? { value: data.accessToken, expiresAt: Date.now() + (Number(data.expiresIn) - 60) * 1000 } : null;
        if (connected && !stopPrefs) {
            stopPrefs = cloud().watchPrefs(prefs => { skipped = Array.isArray(prefs.gcalSkip) ? prefs.gcalSkip : []; });
        }
        updateUI();
    }

    async function ensureToken() {
        if (token && token.expiresAt > Date.now()) return true;
        const mine = session;
        const data = await callAuth('token');
        if (mine !== session) return false;
        applyGrant(data);
        return connected;
    }

    // 必須由點擊直接呼叫，否則瀏覽器會擋住 Google 視窗。使用者自己關掉視窗時回傳 null。
    function requestCode() {
        return new Promise((resolve, reject) => {
            const oauth = window.google?.accounts?.oauth2;
            if (!oauth) { reject(new Error(t('無法載入 Google 服務，請檢查網路或廣告阻擋程式。'))); return; }
            const profile = cloud()?.getProfile();
            const hint = profile && !profile.isEmailProvider ? profile.email : '';
            oauth.initCodeClient({
                client_id: CLIENT_ID,
                scope: `openid email ${SCOPE}`,
                ux_mode: 'popup',
                include_granted_scopes: false,
                ...(hint ? { login_hint: hint } : { select_account: true }),
                callback: response => {
                    if (response.code) resolve(response.code);
                    else if (response.error === 'access_denied') reject(new Error(t('沒有取得讀取日曆的權限，請在 Google 視窗勾選日曆權限。')));
                    else reject(new Error(response.error_description || response.error));
                },
                error_callback: error => {
                    if (error.type === 'popup_closed') { resolve(null); return; }
                    reject(new Error(error.type === 'popup_failed_to_open'
                        ? t('瀏覽器擋住了 Google 視窗，請允許彈出視窗後再試一次。')
                        : error.message || error.type));
                },
            }).requestCode();
        });
    }

    async function connect() {
        closePrompt();
        const mine = session;
        try {
            const code = await requestCode();
            if (!code || mine !== session) return;
            const data = await callAuth('connect', { code });
            if (mine !== session) return;
            applyGrant(data);
            setState({ declined: false });
            await sync({ force: true });
        } catch (error) { reportError(error); }
    }

    async function disconnect() {
        try { await callAuth('disconnect'); } catch (error) { reportError(error); return; }
        resetSession();
        connected = false;
        setState({ declined: true, deletes: [], seen: {} });
        updateUI();
        window.StarwishCalendar?.reset();
        if (document.body.classList.contains('calendar-open')) renderList();
        setSettingsStatus('');
    }

    function reportError(error) {
        const message = t('Google 日曆同步失敗：{msg}', { msg: error.message });
        console.warn('[gcal]', error);
        if (document.querySelector('[data-settings-dialog]')?.open) setSettingsStatus(message);
        else alert(message);
    }

    // === Google Calendar API ===
    class ApiError extends Error {
        constructor(status, message) { super(message); this.status = status; }
    }

    async function api(path, { method = 'GET', params = {}, body } = {}) {
        if (!await ensureToken()) throw new AuthError(t('Google 日曆的連結已失效，請重新連結。'));
        const query = new URLSearchParams(params).toString();
        const response = await fetch(`${EVENTS_URL}${path}${query ? `?${query}` : ''}`, {
            method,
            headers: { Authorization: `Bearer ${token.value}`, ...(body && { 'Content-Type': 'application/json' }) },
            ...(body && { body: JSON.stringify(body) }),
        });
        if (response.status === 204) return null;
        const data = await response.json().catch(() => ({}));
        if (response.ok) return data;
        if (response.status === 401) token = null;
        throw new ApiError(response.status, data.error?.message || `HTTP ${response.status}`);
    }

    async function list(params) {
        const items = [];
        let pageToken, page;
        do {
            page = await api('', {
                params: {
                    singleEvents: 'true', maxResults: '2500',
                    fields: `items(${EVENT_FIELDS}),nextPageToken,nextSyncToken`,
                    ...params, ...(pageToken && { pageToken }),
                },
            });
            items.push(...(page.items || []));
            pageToken = page.nextPageToken;
        } while (pageToken);
        return { items, syncToken: page.nextSyncToken || null };
    }

    // 查單一行程；已經不存在的也當成取消
    async function fetchEvent(id) {
        try { return await api(`/${encodeURIComponent(id)}`, { params: { fields: EVENT_FIELDS } }); } catch (error) {
            if (error.status === 404 || error.status === 410) return { id, status: 'cancelled' };
            throw error;
        }
    }

    const dayStart = date => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d).toISOString(); };

    // 讀取行程。回傳這次有沒有讀到改變。
    async function loadEvents() {
        const day = today();
        if (syncToken && lastFull?.day === day && Date.now() - lastFull.at < FULL_EVERY) {
            try {
                const result = await list({ syncToken });
                syncToken = result.syncToken;
                result.items.forEach(event => events.set(event.id, event));
                // 整個重複行程改了，個別日期可能沒有一一列出，重新讀一次
                if (!result.items.some(event => event.recurrence)) return result.items.length > 0;
            } catch (error) {
                if (error.status !== 410) throw error; // 410：同步記號過期，要整批重讀
            }
        }
        const result = await list({
            timeMin: dayStart(M.addDays(day, -DAYS_BACK)),
            timeMax: dayStart(M.addDays(day, DAYS_AHEAD)),
        });
        events = new Map(result.items.map(event => [event.id, event]));
        syncToken = result.syncToken;
        lastFull = { at: Date.now(), day };
        return true;
    }

    // === 待辦與行程的對應 ===
    const isFromGoogle = todo => String(todo.id).startsWith('gcal_');
    // 連到另一個 Google 帳號的待辦不處理，避免換帳號時誤刪
    const isLinked = todo => Boolean(todo.gcalEventId)
        && (!todo.gcalCalendarId || todo.gcalCalendarId === 'primary' || todo.gcalCalendarId === account);

    // 由待辦寫進 Google 的行程，id 由會員與待辦 id 決定，兩台裝置同時送出也只會有一個。
    // Google 只接受 0-9 和 a-v，所以轉成 16 進位。
    const hex = value => [...new TextEncoder().encode(String(value))].map(b => b.toString(16).padStart(2, '0')).join('');
    const unhex = value => new TextDecoder().decode(new Uint8Array((value.match(/../g) || []).map(h => parseInt(h, 16))));
    const ownPrefix = () => `star${hex(todosOwner)}r`;
    const eventIdFor = todo => ownPrefix() + hex(todo.id);

    // 還沒連動、要寫進 Google 的待辦：有標題、有日期、未完成，而且還沒過去
    function shouldCreate(todo) {
        if (todo.completed || !todo.summary.trim()) return false;
        if (todo.gcalEventId && (isLinked(todo) || isFromGoogle(todo))) return false;
        const when = M.whenOf(todo);
        return Boolean(when) && M.lastDay(when) >= today();
    }

    const needsPush = todo => (isLinked(todo) ? Object.keys(M.unsent(todo)).length > 0 : shouldCreate(todo));
    const hasLocalWork = () => getState().deletes.length > 0 || todos.some(needsPush);

    function toTodo(event) {
        const ours = event.id.startsWith(ownPrefix());
        const fields = M.eventFields(event);
        return migrateTodo({
            // 待辦 id 由行程 id 決定，在另一台裝置匯入也會對到同一筆
            id: ours ? unhex(event.id.slice(ownPrefix().length)) : `gcal_${event.id}`,
            uid: event.iCalUID,
            ...fields,
            timeBucket: 'today',
            gcalCalendarId: account || 'primary',
            gcalEventId: event.id,
            gcalColorId: event.colorId,
            gcalUpdated: event.updated,
            gcalBase: M.wire(fields),
            // 用行程自己的時間，跨裝置合併時才不會蓋掉另一台已完成的狀態
            created: event.created,
            lastModified: event.updated,
        });
    }

    const UNLINK = { gcalEventId: null, gcalCalendarId: null, gcalUpdated: null, gcalBase: null };

    // === 找出使用者刪掉的待辦 ===
    function snapshotLinks() {
        links = new Map(todos.filter(isLinked).map(todo => {
            const when = M.whenOf(todo);
            return [String(todo.id), { eventId: todo.gcalEventId, completed: todo.completed, last: when ? M.lastDay(when) : '' }];
        }));
    }

    function rememberSkip(ids) {
        if (!ids.length) return;
        const day = today();
        const keep = skipped.filter(entry => entry.split('|')[1] >= day);
        skipped = [...new Set([...keep, ...ids.map(({ eventId, last }) => `${eventId}|${last}`)])];
        cloud()?.savePrefs({ gcalSkip: skipped }).catch(error => console.warn('[gcal]', error));
    }

    // app.js 每次存檔後呼叫
    function onSaved() {
        const before = links;
        snapshotLinks();
        const keep = keepNext;
        keepNext = false;
        if (!connected) return;
        const present = new Set(todos.map(todo => String(todo.id)));
        const gone = [...before].filter(([id]) => !present.has(id)).map(([, link]) => link).filter(link => link.last >= today());
        if (gone.length) {
            // 收掉已完成的、清空整份清單時，Google 的行程留著，只是不再匯入
            const bulk = keep || gone.length > CLEAR_LIMIT;
            const remove = bulk ? [] : gone.filter(link => !link.completed);
            rememberSkip(gone.filter(link => bulk || link.completed));
            if (remove.length) setState({ deletes: [...new Set([...getState().deletes, ...remove.map(link => link.eventId)])] });
        }
        if (hasLocalWork()) scheduleSync(2500);
    }

    // === 套用到清單 ===
    // 內容有變時，復原紀錄已經對不上，和雲端更新時一樣清掉
    function commit(next, contentChanged) {
        todos = next;
        snapshotLinks();
        if (contentChanged) { undoStack = []; redoStack = []; }
        persistTodos();
        if (contentChanged) renderList();
        updateHistoryButtons();
    }

    // 連動資料變了也要寫進復原紀錄，否則復原後會誤以為 Google 那邊改過
    function patchHistory(matches, patch) {
        const apply = entry => JSON.stringify(JSON.parse(entry).map(todo => (matches(todo) ? { ...todo, ...patch } : todo)));
        undoStack = undoStack.map(apply);
        redoStack = redoStack.map(apply);
    }

    async function whenIdle() {
        // 正在輸入、拖曳或開著編輯視窗時重繪清單會打斷使用者
        while (activeEditInput || activeDrag || window.StarwishCalendar?.isDragging()
            || document.querySelector('[data-edit-dialog]')?.open) await sleep(300);
    }

    function applyRemote() {
        const day = today();
        const before = todos;
        const removed = new Set();
        let blocked = false;
        let next = todos.map(todo => {
            const event = isLinked(todo) && events.get(todo.gcalEventId);
            if (!event) return todo;
            if (!M.isGone(event)) {
                if (!M.canEdit(event) && Object.keys(M.unsent(todo)).length && todo.gcalBase) blocked = true;
                return M.reconcile(todo, event);
            }
            if (todo.gcalCalendarId === 'primary' && !todo.gcalBase) return todo; // 舊版匯入的，不確定屬於哪個帳號
            // 完成的留作紀錄；有子項目的只拿掉日期，免得子項目跟著不見
            if (todo.completed) return { ...todo, ...UNLINK };
            if (todos.some(child => String(child.parentId) === String(todo.id))) {
                return { ...todo, ...UNLINK, dtstart: null, dtend: null, due: null, lastModified: new Date().toISOString() };
            }
            removed.add(todo.id);
            return todo;
        });
        const contentChanged = next.some((todo, i) => JSON.stringify(M.wire(todo)) !== JSON.stringify(M.wire(before[i])));
        next = next.filter(todo => !removed.has(todo.id));

        // 今天的行程變成待辦
        const { seen, deletes } = getState();
        const linkedEvents = new Set(next.map(todo => todo.gcalEventId).filter(Boolean));
        const ids = new Set(next.map(todo => String(todo.id)));
        const skip = new Set(skipped.map(entry => entry.split('|')[0]));
        const nextSeen = Object.fromEntries(Object.entries(seen).filter(([, last]) => last >= day));
        const added = [];
        events.forEach(event => {
            if (M.isGone(event)) { delete nextSeen[event.id]; return; }
            const when = M.whenOf(M.eventFields(event));
            if (M.firstDay(when) > day || M.lastDay(when) < day) return;
            const wasSeen = event.id in nextSeen;
            nextSeen[event.id] = M.lastDay(when);
            if (wasSeen || skip.has(event.id) || deletes.includes(event.id) || linkedEvents.has(event.id)) return;
            if (event.id.startsWith(ownPrefix())) return; // 由待辦寫過去的；待辦不在代表已經刪掉
            const todo = toTodo(event);
            if (!ids.has(String(todo.id))) added.push(todo);
        });
        added.sort((a, b) => a.dtstart.localeCompare(b.dtstart));
        setState({ seen: nextSeen });

        const same = !added.length && !removed.size && next.every((todo, i) => todo === before[i]);
        if (!same) {
            commit([...added, ...next], contentChanged || added.length > 0 || removed.size > 0);
            if (removed.size) {
                // 讓使用者能復原：找回的待辦當成新的，會重新寫進 Google
                undoStack = [JSON.stringify([...added, ...before.map(todo => (removed.has(todo.id) ? { ...todo, ...UNLINK } : todo))])];
                updateHistoryButtons();
                showViewChangeToast(t('Google 日曆刪除了 {n} 個行程，待辦也一起移除了。', { n: removed.size }));
            }
        }
        if (blocked) showViewChangeToast(t('這個行程由別人主辦，不能在這裡修改。'));
    }

    // === 寫進 Google ===
    async function deleteEvent(eventId) {
        const event = events.get(eventId) || await fetchEvent(eventId);
        if (M.isGone(event)) return true;
        if (!M.canEdit(event)) {
            rememberSkip([{ eventId, last: M.lastDay(M.whenOf(M.eventFields(event))) }]);
            return false;
        }
        try { await api(`/${encodeURIComponent(eventId)}`, { method: 'DELETE' }); } catch (error) {
            if (error.status !== 404 && error.status !== 410) throw error;
        }
        events.set(eventId, { id: eventId, status: 'cancelled' });
        // 之後按復原（或刪除途中就按了），會當成新的待辦重新寫回去
        const matches = todo => todo.gcalEventId === eventId;
        patchHistory(matches, UNLINK);
        if (todos.some(matches)) commit(todos.map(todo => (matches(todo) ? { ...todo, ...UNLINK } : todo)), false);
        return true;
    }

    async function pushDeletes(alive) {
        for (const eventId of getState().deletes) {
            const restored = todos.some(todo => todo.gcalEventId === eventId); // 已經按了復原
            const deleted = !restored && await deleteEvent(eventId);
            if (!alive()) return;
            setState({ deletes: getState().deletes.filter(id => id !== eventId) });
            if (deleted) showViewChangeToast(t('已同步刪除 Google 日曆的行程，按「復原」可以找回。'));
        }
    }

    async function createEvent(todo) {
        const fields = M.unsent({ ...todo, gcalBase: null });
        const body = { ...M.eventBody(fields), status: 'confirmed' };
        const params = { fields: EVENT_FIELDS };
        const restore = id => api(`/${encodeURIComponent(id)}`, { method: 'PATCH', params, body });
        if (isFromGoogle(todo)) {
            // 刪掉又復原的 Google 行程：把原本那個救回來
            try { return [await restore(String(todo.id).slice(5)), fields]; } catch (error) {
                if (![400, 403, 404, 410].includes(error.status)) throw error;
            }
        }
        const id = eventIdFor(todo);
        try {
            const transparency = M.isAllDay(fields.when) ? 'transparent' : 'opaque'; // 整天的待辦不把整天標成忙碌
            return [await api('', { method: 'POST', params, body: { ...body, id, transparency } }), fields];
        } catch (error) {
            if (error.status !== 409) throw error; // 409：另一台裝置已經送出，或刪掉後又復原
            return [await restore(id), fields];
        }
    }

    async function pushTodos(alive) {
        const done = new Map(); // 待辦 id → { event, sent }
        let failure = null;
        for (const todo of todos.filter(needsPush)) {
            try {
                const sent = isLinked(todo) ? M.unsent(todo) : null;
                if (sent && 'when' in sent && !sent.when) {
                    await deleteEvent(todo.gcalEventId); // 拿掉日期，就不再是日曆上的行程
                } else if (sent) {
                    const event = await api(`/${encodeURIComponent(todo.gcalEventId)}`, {
                        method: 'PATCH', params: { fields: EVENT_FIELDS }, body: M.eventBody(sent),
                    });
                    done.set(String(todo.id), { event, sent });
                } else {
                    const [event, fields] = await createEvent(todo);
                    done.set(String(todo.id), { event, sent: fields });
                }
            } catch (error) {
                failure = error;
                // 這一筆不被接受就先跳過，其他的繼續；其餘錯誤（斷線、次數限制）先停下來
                if (!(error instanceof ApiError) || ![400, 403, 404, 410].includes(error.status) || /rate|quota/i.test(error.message)) break;
            }
            if (!alive()) return;
        }
        if (done.size) {
            await whenIdle();
            if (!alive()) return;
            linkPushed(done);
        }
        if (failure) throw failure;
    }

    function linkPushed(done) {
        let contentChanged = false;
        const meta = new Map();
        const next = todos.map(todo => {
            const result = done.get(String(todo.id));
            if (!result) return todo;
            events.set(result.event.id, result.event);
            const updated = M.reconcile({ ...todo, gcalEventId: result.event.id, gcalCalendarId: account || 'primary' }, result.event, result.sent);
            if (JSON.stringify(M.wire(updated)) !== JSON.stringify(M.wire(todo))) contentChanged = true;
            meta.set(String(todo.id), Object.fromEntries(Object.keys(UNLINK).map(key => [key, updated[key]])));
            return updated;
        });
        meta.forEach((patch, id) => patchHistory(todo => String(todo.id) === id, patch));
        // 送出期間待辦被刪掉了：剛建立的行程也要跟著刪
        const orphans = [...done].filter(([id]) => !meta.has(id)).map(([, { event }]) => event.id);
        if (orphans.length) { setState({ deletes: [...new Set([...getState().deletes, ...orphans])] }); syncAgain = true; }
        commit(next, contentChanged);
    }

    // === 同步流程 ===
    function scheduleSync(delay) {
        clearTimeout(syncTimer);
        syncTimer = setTimeout(() => sync(), delay);
    }

    async function sync({ force = false } = {}) {
        if (syncing) { syncAgain = true; return; }
        if (!cloud()?.getUid() || !cloud().isSynced() || connected === false) return;
        if (!force && (Date.now() < retryAt || document.visibilityState !== 'visible' || navigator.onLine === false)) return;
        const mine = session;
        const alive = () => mine === session;
        syncing = true;
        syncAgain = false;
        updateUI();
        try {
            if (!await ensureToken()) {
                if (alive()) offerConnect();
                return;
            }
            const changed = await loadEvents();
            // 連動的行程不在讀取範圍裡（日期很遠，或已經刪除）就個別查
            const oldest = M.addDays(today(), -DAYS_BACK);
            for (const todo of todos.filter(isLinked)) {
                const when = M.whenOf(todo);
                if (!events.has(todo.gcalEventId) && (!when || M.lastDay(when) >= oldest)) {
                    events.set(todo.gcalEventId, await fetchEvent(todo.gcalEventId));
                }
            }
            await whenIdle();
            if (!alive()) return;
            applyRemote();
            const pushed = hasLocalWork();
            await pushDeletes(alive);
            if (alive()) await pushTodos(alive);
            if (!alive()) return;
            lastSync = new Date();
            lastError = '';
            failures = 0;
            if (changed || pushed) window.StarwishCalendar?.refreshEvents();
        } catch (error) {
            if (!alive()) return;
            console.warn('[gcal]', error);
            lastError = error.message;
            failures++;
            retryAt = Date.now() + Math.min(15, 2 ** (failures - 1)) * MINUTE;
            if (force) throw error;
        } finally {
            if (alive()) {
                syncing = false;
                updateUI();
                if (syncAgain) scheduleSync(1000);
            }
        }
    }

    function resetSession() {
        session++;
        clearTimeout(syncTimer);
        stopPrefs?.();
        stopPrefs = null;
        token = null; connected = null; account = ''; expired = false;
        syncing = false; syncAgain = false; lastSync = null; lastError = ''; retryAt = 0; failures = 0;
        events = new Map(); syncToken = null; lastFull = null; skipped = []; keepNext = false;
        closePrompt();
    }

    // === 畫面 ===
    // 登入後還沒連結時問一次；略過就不再問，之後可以在設定連結
    function offerConnect() {
        if (promptToast || (getState().declined && !expired)) return;
        const toast = document.createElement('div');
        toast.className = 'tag-confirm-toast';
        toast.dataset.gcalPrompt = '';
        const message = document.createElement('span');
        message.textContent = t(expired ? 'Google 日曆的連結已失效，請重新連結。' : '要連結 Google 日曆嗎？連結後兩邊會自動同步。');
        const actions = document.createElement('div');
        actions.className = 'toast-actions';
        const accept = document.createElement('button');
        accept.type = 'button'; accept.className = 'toast-btn-add'; accept.textContent = t('連結');
        accept.addEventListener('click', connect);
        const skip = document.createElement('button');
        skip.type = 'button'; skip.className = 'toast-btn-skip'; skip.textContent = t('略過');
        skip.addEventListener('click', () => { expired = false; closePrompt(); setState({ declined: true }); });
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

    const statusEl = document.querySelector('[data-gcal-status]');
    const syncBtn = document.querySelector('[data-gcal-sync]');
    const disconnectBtn = document.querySelector('[data-gcal-disconnect]');

    function updateUI() {
        statusEl.textContent = !connected ? t('尚未連結')
            : syncing ? t('同步中…')
                : lastError ? t('Google 日曆同步失敗：{msg}', { msg: lastError })
                    : lastSync ? t('已同步 {email}（{time}）', { email: account, time: lastSync.toLocaleTimeString(getLang(), { hour: '2-digit', minute: '2-digit' }) })
                        : t('已連結 {email}', { email: account });
        syncBtn.textContent = connected ? t('立即同步') : t('連結 Google 日曆');
        syncBtn.disabled = Boolean(connected && syncing);
        disconnectBtn.hidden = !connected;
    }

    syncBtn.addEventListener('click', () => (connected ? sync({ force: true }).catch(reportError) : connect()));
    disconnectBtn.addEventListener('click', disconnect);
    document.addEventListener('visibilitychange', () => sync());
    window.addEventListener('online', () => sync());
    setInterval(() => sync(), SYNC_EVERY);
    snapshotLinks();
    updateUI();

    window.StarwishGcal = {
        onLangChange() { if (promptToast) { closePrompt(); offerConnect(); } updateUI(); },
        onOwnerChange() { resetSession(); updateUI(); window.StarwishCalendar?.reset(); },
        // 雲端或換帳號造成的清單變動，不是使用者刪除
        onReplaced: snapshotLinks,
        onSaved,
        onSynced() { scheduleSync(0); },
        // 下一次存檔是整份清空或取代，不要去刪 Google 的行程
        keepEvents() { keepNext = true; },
        // 以下給日曆頁使用
        isConnected: () => Boolean(connected),
        connect, // 要由點擊直接呼叫
        async listRange(from, to) {
            const mine = session;
            const { items } = await list({ timeMin: from.toISOString(), timeMax: to.toISOString() });
            if (mine !== session) return [];
            return items.filter(event => !M.isGone(event)).map(event => ({ raw: event, id: event.id, ...M.eventFields(event) }));
        },
        // 剛刪除、日曆頁還沒重新讀取的行程
        isDeleted: id => getState().deletes.includes(id) || events.get(id)?.status === 'cancelled',
        // 把只存在 Google 的行程變成待辦，之後就能在這裡修改
        adopt(event) {
            const existing = todos.find(todo => todo.gcalEventId === event.id);
            if (existing) return existing;
            events.set(event.id, event);
            const todo = toTodo(event);
            skipped = skipped.filter(entry => entry.split('|')[0] !== event.id);
            commit([...todos.filter(item => String(item.id) !== String(todo.id)), todo], true);
            return todo;
        },
    };
})();
