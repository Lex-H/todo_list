// === 待辦提醒：網頁推播與 App 內響鈴鬧鐘 ===
// 只讀取待辦現有欄位（valarm / dtstart / due / allDay / completed），不改資料結構。
// 提醒時間在裝置上換算成絕對時間後寫到 pushSchedules/{uid}，Cloud Function 到點發送推播，
// 因此伺服器不需要知道使用者的時區。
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
                if (localStorage.getItem(ALARM_OFF_KEY) !== '1' || !data) return;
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
        const items = schedule(todos, now).slice(0, MAX_ITEMS);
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

    window.StarwishReminders = {
        schedule,
        // 登出前移除這台裝置的 token，之後不再收到此帳號的提醒
        async beforeSignOut() {
            stopRinging();
            if (registeredUid) await unregister();
        },
    };

    setInterval(tick, 1000);
})();
