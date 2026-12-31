// === 18 歲以上年齡確認 ===
// 登入後檢查一次；新註冊、Google 登入和原本的帳號都會經過這裡。
// 只記「已確認」和確認時間（users/{uid}/data/prefs 的 ageConfirmedAt），不儲存出生日期。
(function () {
    const MIN_AGE = 18;
    const OK_KEY = uid => `starwish-age-ok-${uid}`;
    const BLOCK_KEY = 'starwish-age-blocked'; // 填了未滿 18 歲：這台裝置 24 小時內不能重填
    const BLOCK_MS = 24 * 60 * 60 * 1000;

    const dialog = document.querySelector('[data-age-dialog]');
    if (!dialog) return;
    const $ = name => dialog.querySelector(`[data-age-${name}]`);
    const year = $('year'), month = $('month'), day = $('day');

    window.I18N?.extend({
        // 欄位順序：en, ja, zh-CN, de, fr, es, ko, pt, ru, id, vi, it
        '年齡確認': ['Age check', '年齢確認', '年龄确认', 'Altersprüfung', 'Vérification de l’âge', 'Verificación de edad', '나이 확인', 'Verificação de idade', 'Проверка возраста', 'Verifikasi usia', 'Xác nhận độ tuổi', 'Verifica dell’età'],
        '請填寫你的出生日期。只用來確認年齡，不會儲存。': ['Enter your date of birth. It is only used to check your age and is not saved.', '生年月日を入力してください。年齢の確認にのみ使い、保存しません。', '请填写你的出生日期。只用来确认年龄，不会保存。', 'Gib dein Geburtsdatum ein. Es dient nur der Altersprüfung und wird nicht gespeichert.', 'Indiquez votre date de naissance. Elle sert uniquement à vérifier votre âge et n’est pas enregistrée.', 'Introduce tu fecha de nacimiento. Solo se usa para comprobar tu edad y no se guarda.', '생년월일을 입력해 주세요. 나이 확인에만 쓰고 저장하지 않습니다.', 'Informe sua data de nascimento. Ela só é usada para confirmar a idade e não é salva.', 'Укажите дату рождения. Она нужна только для проверки возраста и не сохраняется.', 'Masukkan tanggal lahirmu. Hanya untuk memeriksa usia dan tidak disimpan.', 'Nhập ngày sinh của bạn. Chỉ dùng để kiểm tra độ tuổi và không được lưu.', 'Inserisci la tua data di nascita. Serve solo a verificare l’età e non viene salvata.'],
        '出生年': ['Year', '年', '出生年', 'Jahr', 'Année', 'Año', '년', 'Ano', 'Год', 'Tahun', 'Năm', 'Anno'],
        '出生月': ['Month', '月', '出生月', 'Monat', 'Mois', 'Mes', '월', 'Mês', 'Месяц', 'Bulan', 'Tháng', 'Mese'],
        '出生日': ['Day', '日', '出生日', 'Tag', 'Jour', 'Día', '일', 'Dia', 'День', 'Tanggal', 'Ngày', 'Giorno'],
        '確認年齡': ['Confirm', '確認する', '确认', 'Bestätigen', 'Confirmer', 'Confirmar', '확인', 'Confirmar', 'Подтвердить', 'Konfirmasi', 'Xác nhận', 'Conferma'],
        '請選擇完整且正確的日期。': ['Choose a complete, valid date.', '正しい日付をすべて選んでください。', '请选择完整且正确的日期。', 'Bitte ein vollständiges, gültiges Datum wählen.', 'Choisissez une date complète et valide.', 'Elige una fecha completa y válida.', '날짜를 빠짐없이 올바르게 선택해 주세요.', 'Escolha uma data completa e válida.', 'Выберите полную и правильную дату.', 'Pilih tanggal yang lengkap dan benar.', 'Hãy chọn ngày đầy đủ và hợp lệ.', 'Scegli una data completa e valida.'],
        '很抱歉，本服務僅限 18 歲以上使用。': ['Sorry, this service is only for people aged 18 and over.', '申し訳ありません。このサービスは18歳以上の方のみご利用いただけます。', '很抱歉，本服务仅限 18 岁以上使用。', 'Leider ist dieser Dienst erst ab 18 Jahren nutzbar.', 'Désolé, ce service est réservé aux 18 ans et plus.', 'Lo sentimos, este servicio es solo para mayores de 18 años.', '죄송합니다. 이 서비스는 만 18세 이상만 이용할 수 있습니다.', 'Desculpe, este serviço é apenas para maiores de 18 anos.', 'К сожалению, сервис доступен только с 18 лет.', 'Maaf, layanan ini hanya untuk usia 18 tahun ke atas.', 'Rất tiếc, dịch vụ này chỉ dành cho người từ 18 tuổi trở lên.', 'Spiacenti, il servizio è riservato ai maggiori di 18 anni.'],
    });

    const thisYear = new Date().getFullYear();
    const fill = (select, from, to) => {
        const step = from <= to ? 1 : -1;
        for (let n = from; n !== to + step; n += step) select.add(new Option(String(n), String(n)));
    };
    fill(year, thisYear, thisYear - 110);
    fill(month, 1, 12);
    fill(day, 1, 31);

    function ageOf(y, m, d) {
        const now = new Date();
        const before = now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d);
        return now.getFullYear() - y - (before ? 1 : 0);
    }

    let uid = null;  // 目前要確認的帳號
    let locked = false;

    const blocked = () => Date.now() - Number(localStorage.getItem(BLOCK_KEY) || 0) < BLOCK_MS;

    function lock(on) {
        locked = on;
        document.body.classList.toggle('age-locked', on);
        if (!on && dialog.open) dialog.close();
    }

    function showView(underage) {
        $('form').hidden = underage;
        $('underage').hidden = !underage;
        if (!dialog.open) dialog.showModal();
    }

    function record(forUid) {
        window.StarwishFirebase.savePrefs({ ageConfirmedAt: new Date().toISOString() })
            .catch(err => console.warn('[年齡確認] 寫入雲端失敗：', err.message));
        localStorage.setItem(OK_KEY(forUid), '1');
    }

    // 讀雲端紀錄；離線或太久沒回應就當作沒有
    function readCloud() {
        return new Promise(resolve => {
            let stop = () => {};
            const done = value => { clearTimeout(timer); stop(); resolve(value); };
            const timer = setTimeout(() => done(false), 5000);
            stop = window.StarwishFirebase.watchPrefs(prefs => done(!!prefs.ageConfirmedAt));
        });
    }

    async function check(nextUid) {
        uid = nextUid;
        if (!uid || localStorage.getItem(OK_KEY(uid))) { lock(false); return; }
        lock(true);
        [year, month, day].forEach(select => { select.value = ''; });
        $('error').hidden = true;
        const confirmed = await readCloud();
        if (uid !== nextUid) return; // 期間已登出或換帳號
        if (confirmed) {
            localStorage.setItem(OK_KEY(uid), '1');
            lock(false);
        } else {
            showView(blocked());
        }
    }

    $('form').addEventListener('submit', event => {
        event.preventDefault();
        const [y, m, d] = [year, month, day].map(select => Number(select.value));
        const date = new Date(y, m - 1, d);
        if (!y || !m || !d || date.getMonth() !== m - 1 || date > new Date()) {
            $('error').hidden = false;
            return;
        }
        if (ageOf(y, m, d) < MIN_AGE) {
            localStorage.setItem(BLOCK_KEY, String(Date.now()));
            showView(true);
            return;
        }
        record(uid);
        lock(false);
    });

    $('logout').addEventListener('click', () => window.StarwishFirebase.signOut());
    dialog.addEventListener('cancel', event => event.preventDefault());
    // Esc 連按兩次時瀏覽器仍會關掉對話框，重新打開
    dialog.addEventListener('close', () => { if (locked && !dialog.open) dialog.showModal(); });
    // 之後才打開的其他視窗（首次設定等）不能蓋在年齡確認上面
    new MutationObserver(records => {
        const other = records.some(r => r.target !== dialog && r.target.tagName === 'DIALOG' && r.target.open);
        if (locked && other && dialog.open) { dialog.close(); dialog.showModal(); }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });

    window.StarwishAgeGate = { check };
})();
