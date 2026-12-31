// === 待辦提醒：網頁推播與 App 內響鈴鬧鐘 ===
// 只讀取待辦現有欄位（valarm / dtstart / due / allDay / completed），不改資料結構。
// 提醒時間在裝置上換算成絕對時間後寫到 pushSchedules/{uid}，Cloud Function 到點發送推播，
// 因此伺服器不需要知道使用者的時區。
// 每天固定的提醒（教練的三件事、寫日記）也排進同一份排程，一次排好接下來 7 天，每次打開 App 會重算；
// 超過 7 天沒打開就不再打擾。
(function () {
    const DATE_ONLY_HOUR = '09:00';        // 只有日期的待辦，以當天這個時間為基準
    const RING_WINDOW = 10 * 60 * 1000;    // 超過這段時間的舊提醒不再響鈴
    const KEEP_PAST = 5 * 60 * 1000;       // 排程保留剛到點的項目，避免在伺服器送出前被覆蓋掉
    const SNOOZE = 10 * 60 * 1000;
    const MAX_ITEMS = 200;
    const ALARM_OFF_KEY = 'sw_alarm_off';
    const RUNG_KEY = 'sw_alarm_rung';
    const SNOOZE_KEY = 'sw_alarm_snooze';
    const pushKey = uid => `sw_push_on_${uid}`;

    function baseTime(todo) {
        const start = todo.dtstart || '';
        if (start.length > 10 && !todo.allDay) return new Date(start).getTime();
        const day = (start || todo.due || '').slice(0, 10);
        return day ? new Date(`${day}T${DATE_ONLY_HOUR}`).getTime() : NaN;
    }

    // iCal 期間字串（例如 -PT15M、-P1D）轉毫秒
    function offsetMs(trigger) {
        const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(trigger || '');
        if (!m) return NaN;
        const [, sign, w, d, h, min, s] = m;
        const sec = (+w || 0) * 604800 + (+d || 0) * 86400 + (+h || 0) * 3600 + (+min || 0) * 60 + (+s || 0);
        return (sign === '-' ? -1 : 1) * sec * 1000;
    }

    function schedule(list, now, keepPast = KEEP_PAST) {
        const items = [];
        for (const todo of list) {
            if (todo.completed || !todo.valarm?.length) continue;
            const base = baseTime(todo);
            for (const alarm of todo.valarm) {
                const at = base + offsetMs(alarm.trigger);
                if (!Number.isFinite(at) || at <= now - keepPast) continue;
                items.push({ todoId: String(todo.id), at, title: String(todo.summary || '').slice(0, 200) });
            }
        }
        return items.sort((a, b) => a.at - b.at);
    }

    // --- 每天固定的提醒 ---
    // 開關和時間存在帳號的 prefs.daily = { coach: { on, time }, diary: { on, time } }
    const DAILY_DAYS = 7;
    const DAILY = {
        coach: {
            time: '08:00', label: '每天早上提醒今天最該做的三件事', title: '今天最該做的三件事',
            // 沒有計畫、或那天的都做完了就不提醒
            body: date => window.StarwishCoach?.picksFor(date).filter(todo => !todo.completed)
                .map((todo, i) => `${i + 1}. ${todo.summary.slice(0, 80)}`).join('\n'),
        },
        diary: {
            time: '21:30', label: '每天晚上提醒寫日記', title: '今天過得怎麼樣？',
            body: date => (window.StarwishDiary?.hasEntry(date) ? '' : t('花一分鐘寫下今天的日記吧。')),
        },
    };
    let daily = {};
    let dailyCache = { at: 0, items: [] };
    const dailyPref = name => ({ on: false, time: DAILY[name].time, ...daily[name] });

    function dailyItems(now) {
        if (now - dailyCache.at < 5000) return dailyCache.items; // 主迴圈每秒執行，不用每次重算
        const items = [];
        const today = new Date(now);
        for (const [name, { title, body }] of Object.entries(DAILY)) {
            const { on, time } = dailyPref(name);
            if (!on) continue;
            const [hour, minute] = time.split(':').map(Number);
            for (let i = 0; i < DAILY_DAYS; i++) {
                const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i, hour, minute);
                if (day.getTime() <= now - KEEP_PAST) continue;
                const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(n => String(n).padStart(2, '0')).join('-');
                const text = body(date);
                if (text) items.push({ todoId: `daily:${name}:${date}`, at: day.getTime(), title: t(title), body: text });
            }
        }
        dailyCache = { at: now, items };
        return items;
    }

    const dailyBox = document.createElement('div');
    dailyBox.dataset.noI18n = '';
    document.querySelector('.settings-reminders').append(dailyBox);
    function renderDaily() {
        const hint = document.createElement('p');
        hint.className = 'dialog-hint';
        hint.textContent = t('這兩項用推播通知，要先開啟推播才收得到。');
        dailyBox.replaceChildren(...Object.entries(DAILY).map(([name, { label }]) => {
            const { on, time } = dailyPref(name);
            const row = document.createElement('div');
            row.className = 'daily-row';
            const text = document.createElement('label');
            text.className = 'checkbox-label';
            const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: on });
            box.dataset.daily = name;
            text.append(box, ` ${t(label)}`);
            const clock = Object.assign(document.createElement('input'), { type: 'time', value: time, className: 'edit-field-input', disabled: !on });
            clock.setAttribute('aria-label', t(label));
            const save = () => {
                daily = { ...daily, [name]: { on: box.checked, time: clock.value || DAILY[name].time } };
                dailyCache.at = 0;
                clock.disabled = !box.checked;
                cloud().savePrefs({ daily }).catch(err => {
                    console.warn('[提醒] 設定儲存失敗：', err.message);
                    message = '提醒設定儲存失敗，請稍後再試。';
                });
            };
            box.addEventListener('change', save);
            clock.addEventListener('change', save);
            row.append(text, clock);
            return row;
        }), hint);
    }

    // --- 預設提醒 ---
    // 有時間的待辦：開始前 N 分鐘（設定裡可改，預設 60）；不到 N 分鐘就在事件當下。
    // 只有日期的待辦：前一天 20:00。基準是當天 09:00，所以是往前 780 分鐘。
    // 時間已經過了就不加；設定選「不要提醒」時兩種都不加。
    const MAX_ALARMS = 5;
    const DATE_ONLY_TRIGGER = '-PT780M';
    const LEAD_KEY = 'sw_default_lead';   // 'off' 或分鐘數，存在這台裝置
    const { isTimed } = StarwishDates;
    const trigger = minutes => `${minutes > 0 ? '' : '-'}PT${Math.abs(minutes)}M`;

    function defaultAlarms(todo, now = Date.now()) {
        const lead = localStorage.getItem(LEAD_KEY) || '60';
        const base = baseTime(todo);
        if (lead === 'off' || !Number.isFinite(base)) return [];
        if (!isTimed(todo)) {
            return base + offsetMs(DATE_ONLY_TRIGGER) > now ? [{ trigger: DATE_ONLY_TRIGGER, action: 'DISPLAY' }] : [];
        }
        if (base <= now) return [];
        const minutes = base - lead * 60000 > now ? Number(lead) : 0;
        return [{ trigger: trigger(-minutes), action: 'DISPLAY' }];
    }

    const rules = { MAX_ALARMS, DATE_ONLY_TRIGGER, defaultAlarms, baseTime, offsetMs, trigger };

    window.I18N.extend({
        '預設提醒時間': ['Default reminder', 'デフォルトのリマインダー', '默认提醒时间', 'Standard-Erinnerung', 'Rappel par défaut', 'Recordatorio predeterminado', '기본 알림', 'Lembrete padrão', 'Напоминание по умолчанию', 'Pengingat bawaan', 'Nhắc nhở mặc định', 'Promemoria predefinito'],
        '不要提醒': ['No reminder', 'リマインダーなし', '不要提醒', 'Keine Erinnerung', 'Aucun rappel', 'Sin recordatorio', '알림 없음', 'Sem lembrete', 'Без напоминания', 'Tanpa pengingat', 'Không nhắc', 'Nessun promemoria'],
        '2 小時前': ['2 hours before', '2時間前', '2 小时前', '2 Stunden vorher', '2 heures avant', '2 horas antes', '2시간 전', '2 horas antes', 'За 2 часа', '2 jam sebelumnya', '2 giờ trước', '2 ore prima'],
        '3 小時前': ['3 hours before', '3時間前', '3 小时前', '3 Stunden vorher', '3 heures avant', '3 horas antes', '3시간 전', '3 horas antes', 'За 3 часа', '3 jam sebelumnya', '3 giờ trước', '3 ore prima'],
        '只有日期的待辦會在前一天晚上 8:00 提醒。': ['Tasks with only a date remind you at 8:00 PM the day before.', '日付のみのタスクは前日の午後8時にお知らせします。', '只有日期的待办会在前一天晚上 8:00 提醒。', 'Aufgaben nur mit Datum erinnern am Vortag um 20:00 Uhr.', 'Les tâches avec une date seule sont rappelées la veille à 20 h.', 'Las tareas solo con fecha se recuerdan el día anterior a las 20:00.', '날짜만 있는 할 일은 전날 오후 8시에 알려 줍니다.', 'Tarefas só com data são lembradas às 20h da véspera.', 'Задачи только с датой напоминают накануне в 20:00.', 'Tugas yang hanya bertanggal diingatkan pukul 20.00 sehari sebelumnya.', 'Việc chỉ có ngày sẽ được nhắc lúc 20:00 hôm trước.', 'Le attività con sola data avvisano alle 20:00 del giorno prima.'],
        '自訂時間…': ['Custom time…', '時刻を指定…', '自定义时间…', 'Eigene Zeit…', 'Heure personnalisée…', 'Hora personalizada…', '시간 직접 지정…', 'Horário personalizado…', 'Своё время…', 'Waktu khusus…', 'Giờ tùy chọn…', 'Orario personalizzato…'],
        '自訂提醒時間': ['Custom reminder time', 'リマインダーの時刻', '自定义提醒时间', 'Eigene Erinnerungszeit', 'Heure du rappel', 'Hora del recordatorio', '알림 시각', 'Horário do lembrete', 'Время напоминания', 'Waktu pengingat', 'Giờ nhắc', 'Orario del promemoria'],
        '加入': ['Add', '追加', '添加', 'Hinzufügen', 'Ajouter', 'Añadir', '추가', 'Adicionar', 'Добавить', 'Tambah', 'Thêm', 'Aggiungi'],
        '前一天 20:00': ['Day before, 20:00', '前日 20:00', '前一天 20:00', 'Vortag, 20:00', 'La veille à 20:00', 'Día anterior, 20:00', '전날 20:00', 'Véspera, 20:00', 'Накануне в 20:00', 'Sehari sebelumnya, 20.00', 'Hôm trước, 20:00', 'Giorno prima, 20:00'],
        '每個待辦最多 {n} 個提醒。': ['Up to {n} reminders per task.', '1つのタスクにつきリマインダーは{n}件までです。', '每个待办最多 {n} 个提醒。', 'Höchstens {n} Erinnerungen pro Aufgabe.', '{n} rappels maximum par tâche.', 'Máximo {n} recordatorios por tarea.', '할 일마다 알림은 최대 {n}개입니다.', 'No máximo {n} lembretes por tarefa.', 'Не более {n} напоминаний на задачу.', 'Maksimal {n} pengingat per tugas.', 'Tối đa {n} nhắc nhở mỗi việc.', 'Massimo {n} promemoria per attività.'],
        '請先填開始時間或截止日期。': ['Set a start time or due date first.', '先に開始時刻か期限を入力してください。', '请先填开始时间或截止日期。', 'Bitte zuerst Startzeit oder Fälligkeit angeben.', 'Indiquez d\'abord une heure de début ou une échéance.', 'Primero indica una hora de inicio o fecha límite.', '먼저 시작 시간이나 마감일을 입력하세요.', 'Primeiro informe o início ou o prazo.', 'Сначала укажите время начала или срок.', 'Isi waktu mulai atau tenggat dulu.', 'Hãy điền giờ bắt đầu hoặc hạn chót trước.', 'Imposta prima un orario di inizio o una scadenza.'],
        '這個時間已經過了。': ['That time has already passed.', 'その時刻はもう過ぎています。', '这个时间已经过了。', 'Dieser Zeitpunkt ist schon vorbei.', 'Cette heure est déjà passée.', 'Esa hora ya pasó.', '이미 지난 시각입니다.', 'Esse horário já passou.', 'Это время уже прошло.', 'Waktu itu sudah lewat.', 'Thời điểm đó đã qua.', 'Quell\'orario è già passato.'],
        '提醒時間不能晚於事件時間。': ['The reminder cannot be after the event.', '予定より後の時刻は指定できません。', '提醒时间不能晚于事件时间。', 'Die Erinnerung darf nicht nach dem Termin liegen.', 'Le rappel ne peut pas être après l\'événement.', 'El recordatorio no puede ser posterior al evento.', '일정보다 늦은 시각은 지정할 수 없습니다.', 'O lembrete não pode ser depois do evento.', 'Напоминание не может быть позже события.', 'Pengingat tidak boleh setelah acara.', 'Giờ nhắc không được sau sự kiện.', 'Il promemoria non può essere dopo l\'evento.'],
        '已更新「{t}」。': ['Updated "{t}".', '「{t}」を更新しました。', '已更新“{t}”。', '„{t}“ aktualisiert.', '« {t} » mis à jour.', '«{t}» actualizado.', '"{t}"을(를) 업데이트했습니다.', '"{t}" atualizado.', 'Задача «{t}» обновлена.', '"{t}" diperbarui.', 'Đã cập nhật "{t}".', '"{t}" aggiornato.'],
        '提醒：{times}': ['Reminder: {times}', 'リマインダー：{times}', '提醒：{times}', 'Erinnerung: {times}', 'Rappel : {times}', 'Recordatorio: {times}', '알림: {times}', 'Lembrete: {times}', 'Напоминание: {times}', 'Pengingat: {times}', 'Nhắc: {times}', 'Promemoria: {times}'],
    });

    const leadSelect = document.querySelector('[data-default-lead]');
    leadSelect.value = localStorage.getItem(LEAD_KEY) || '60';
    leadSelect.addEventListener('change', () => localStorage.setItem(LEAD_KEY, leadSelect.value));

    const keyOf = item => `${item.todoId}|${item.at}`;
    const readMap = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
    const writeMap = (key, map) => {
        const oldest = Date.now() - 86400000;
        Object.keys(map).forEach(k => { if (map[k] < oldest) delete map[k]; });
        localStorage.setItem(key, JSON.stringify(map));
    };

    // --- 響鈴 ---
    const dialog = document.querySelector('[data-alarm-dialog]');
    const listEl = dialog.querySelector('[data-alarm-list]');
    let ringing = [];
    let audio = null;
    let beepTimer = null;

    function unlockAudio() {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audio = audio || new Ctx();
        if (audio.state === 'suspended') audio.resume();
    }
    document.addEventListener('pointerdown', unlockAudio);
    document.addEventListener('keydown', unlockAudio);

    function beep() {
        navigator.vibrate?.([200, 100, 200]);
        if (!audio || audio.state !== 'running') return;
        [0, 0.18, 0.36].forEach(delay => {
            const t0 = audio.currentTime + delay;
            const osc = audio.createOscillator(), gain = audio.createGain();
            osc.frequency.value = 988;
            gain.gain.setValueAtTime(0.25, t0);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
            osc.connect(gain); gain.connect(audio.destination);
            osc.start(t0); osc.stop(t0 + 0.15);
        });
    }

    function renderRinging() {
        listEl.replaceChildren(...ringing.map(item => {
            const li = document.createElement('li');
            const time = new Date(item.at).toLocaleTimeString(getLang(), { hour: '2-digit', minute: '2-digit' });
            li.textContent = `${time}　${item.title || t('（未命名任務）')}`;
            return li;
        }));
    }

    function stopRinging() {
        clearInterval(beepTimer);
        beepTimer = null;
        ringing = [];
        navigator.vibrate?.(0);
        if (dialog.open) dialog.close();
    }

    function checkAlarm(now) {
        const off = localStorage.getItem(ALARM_OFF_KEY) === '1';
        const rung = readMap(RUNG_KEY);
        const snoozed = readMap(SNOOZE_KEY);
        // 保留一天內的項目：響鈴中與稍後提醒的項目要能持續比對
        const items = off ? [] : schedule(todos, now, 86400000);
        const live = new Set(items.map(keyOf));
        // 響鈴中的項目若已完成、刪除或改時間就移除，否則一直響到使用者按停止
        const kept = ringing.filter(item => live.has(keyOf(item)));
        const fresh = items.filter(item => {
            const k = keyOf(item);
            const at = snoozed[k] || item.at;
            return at <= now && now - at < RING_WINDOW && !rung[k] && !kept.some(r => keyOf(r) === k);
        });
        const changed = fresh.length || kept.length !== ringing.length;
        ringing = [...kept, ...fresh];
        if (!ringing.length) { if (beepTimer) stopRinging(); return; }
        if (changed) renderRinging();
        if (!dialog.open) dialog.showModal();
        if (!beepTimer) { beep(); beepTimer = setInterval(beep, 1200); }
    }

    function dismiss(snooze) {
        const rung = readMap(RUNG_KEY);
        const snoozed = readMap(SNOOZE_KEY);
        ringing.forEach(item => {
            const k = keyOf(item);
            if (snooze) snoozed[k] = Date.now() + SNOOZE;
            else { rung[k] = Date.now(); delete snoozed[k]; }
        });
        writeMap(RUNG_KEY, rung);
        writeMap(SNOOZE_KEY, snoozed);
        stopRinging();
    }
    dialog.querySelector('[data-alarm-stop]').addEventListener('click', () => dismiss(false));
    dialog.querySelector('[data-alarm-snooze]').addEventListener('click', () => dismiss(true));
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(false); });

    // --- 推播 ---
    const statusEl = document.querySelector('[data-push-status]');
    const toggleBtn = document.querySelector('[data-push-toggle]');
    const alarmToggle = document.querySelector('[data-alarm-toggle]');
    let lastUid = null;
    let lastSaved = '';
    let registeredUid = null;
    let busy = false;
    let message = '';

    const cloud = () => window.StarwishFirebase;
    const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
        && typeof firebase !== 'undefined' && !!firebase.messaging;

    async function worker() {
        await navigator.serviceWorker.register('firebase-messaging-sw.js');
        return navigator.serviceWorker.ready;
    }

    let listening = false;
    async function deviceToken() {
        const messaging = firebase.messaging();
        const registration = await worker();
        if (!listening) {
            listening = true;
            // 分頁在前景時 FCM 不會自動顯示通知；響鈴關閉時補上一則
            messaging.onMessage(({ data }) => {
                if (!data) return;
                if (localStorage.getItem(ALARM_OFF_KEY) !== '1' && !data.tag.startsWith('daily:')) return;
                registration.showNotification(data.title, { body: data.body, tag: data.tag, icon: 'assets/avatar-cat.png' });
            });
        }
        return messaging.getToken({ vapidKey: cloud().vapidKey, serviceWorkerRegistration: registration });
    }

    async function register(uid) {
        const token = await deviceToken();
        await cloud().addPushToken(token);
        registeredUid = uid;
    }

    async function unregister() {
        const token = await deviceToken();
        await cloud().removePushToken(token);
        await firebase.messaging().deleteToken();
        registeredUid = null;
    }

    function pushState() {
        const uid = cloud()?.getUid?.();
        if (!supported()) {
            const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
            return { text: ios ? 'iPhone／iPad 請先把網站「加到主畫面」，再從主畫面開啟。' : '這個瀏覽器不支援推播通知。' };
        }
        if (!cloud()?.vapidKey) return { text: '推播尚未設定完成（缺少 VAPID 金鑰）。' };
        if (!uid) return { text: '登入後才能開啟推播通知。' };
        if (Notification.permission === 'denied') return { text: '通知權限已被封鎖，請到瀏覽器的網站設定開啟。' };
        const on = localStorage.getItem(pushKey(uid)) === '1' && Notification.permission === 'granted';
        return on
            ? { text: '這台裝置的推播已開啟。', button: '關閉推播', on }
            : { text: '關掉網頁後也能收到提醒。', button: '開啟推播', on };
    }

    function renderSettings() {
        const state = pushState();
        const text = t(message || state.text);
        if (statusEl.textContent !== text) statusEl.textContent = text;
        toggleBtn.hidden = !state.button;
        toggleBtn.disabled = busy;
        if (state.button && toggleBtn.textContent !== t(state.button)) toggleBtn.textContent = t(state.button);
    }

    toggleBtn.addEventListener('click', async () => {
        const uid = cloud().getUid();
        const { on } = pushState();
        busy = true;
        message = '';
        renderSettings();
        try {
            if (on) {
                localStorage.removeItem(pushKey(uid));
                await unregister();
            } else if (await Notification.requestPermission() === 'granted') {
                await register(uid);
                localStorage.setItem(pushKey(uid), '1');
            }
        } catch (err) {
            console.warn('[提醒] 推播設定失敗：', err.message);
            message = '推播設定失敗，請稍後再試。';
        }
        busy = false;
        renderSettings();
    });

    alarmToggle.checked = localStorage.getItem(ALARM_OFF_KEY) !== '1';
    alarmToggle.addEventListener('change', () => {
        localStorage.setItem(ALARM_OFF_KEY, alarmToggle.checked ? '0' : '1');
    });

    // --- 主迴圈 ---
    function tick() {
        const now = Date.now();
        const items = [...schedule(todos, now), ...dailyItems(now)].sort((a, b) => a.at - b.at).slice(0, MAX_ITEMS);
        checkAlarm(now);
        renderSettings();

        const uid = cloud()?.getUid?.() || null;
        if (uid !== lastUid) {
            lastUid = uid;
            lastSaved = '';
            registeredUid = null;
            message = '';
        }
        // 等雲端待辦載入完成才寫排程，避免用這台裝置的舊資料蓋掉
        if (!uid || !cloud().isSynced()) return;
        const json = JSON.stringify(items);
        if (json !== lastSaved) {
            lastSaved = json;
            cloud().saveReminders(items).catch(err => console.warn('[提醒] 排程儲存失敗：', err.message));
        }
        // 重新開啟 App 時更新 token（token 可能已更換）
        if (!registeredUid && supported() && cloud().vapidKey && pushState().on) {
            registeredUid = uid;
            register(uid).catch(err => console.warn('[提醒] 推播註冊失敗：', err.message));
        }
    }

    // --- 點了每天固定的提醒，打開對應的頁面 ---
    function openPage(page) {
        if (Object.hasOwn(DAILY, page)) document.querySelector(`.pc-nav-item[data-page="${page}"]`)?.click();
    }
    navigator.serviceWorker?.addEventListener('message', event => { if (event.data?.page) openPage(event.data.page); });

    // --- 登入狀態 ---
    let stopPrefs = null;
    function watchPrefs(on) {
        stopPrefs?.();
        stopPrefs = null;
        const apply = prefs => { daily = prefs.daily || {}; dailyCache = { at: 0, items: [] }; if (!dailyBox.contains(document.activeElement)) renderDaily(); };
        apply({});
        if (on) stopPrefs = cloud().watchPrefs(apply);
    }
    const wrap = (name, after) => {
        const original = window[name];
        window[name] = (...args) => { original?.(...args); after(); };
    };
    wrap('onFirebaseSignedIn', () => {
        watchPrefs(true);
        const page = location.hash.slice(1);
        if (!Object.hasOwn(DAILY, page)) return;
        history.replaceState(null, '', location.pathname + location.search);
        openPage(page);
    });
    wrap('onFirebaseSignedOut', () => watchPrefs(false));
    wrap('onLangChange', () => { dailyCache.at = 0; renderDaily(); });

    window.StarwishReminders = {
        ...rules,
        schedule, dailyItems,
        // 登出前移除這台裝置的 token，之後不再收到此帳號的提醒
        async beforeSignOut() {
            stopRinging();
            if (registeredUid) await unregister();
        },
    };

    renderDaily();
    setInterval(tick, 1000);
})();
