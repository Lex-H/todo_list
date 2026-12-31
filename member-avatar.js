// === 會員動態頭像 ===
// 沒有上傳照片、也沒有 Google 頭像時，用程式畫的三個角色（女生、男生、小兔子）。
// 全部畫在 Canvas 上，不需要圖片檔。照片也放在同一個框裡，一樣有慶祝與逾期特效。
(() => {
'use strict';

const CHARACTERS = [['girl', '女生'], ['boy', '男生'], ['bunny', '小兔子']];
const DEFAULT_CHARACTER = 'girl';
const FRAME_MS = 1000 / 30;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

window.I18N?.extend(Object.fromEntries(Object.entries({
    '選擇頭像角色': 'Choose your avatar|アバターを選ぶ|选择头像角色|Avatar wählen|Choisir un avatar|Elige tu avatar|아바타 선택|Escolha seu avatar|Выберите аватар|Pilih avatar|Chọn ảnh đại diện|Scegli il tuo avatar',
    '女生': 'Girl|女の子|女生|Mädchen|Fille|Chica|여자아이|Menina|Девочка|Perempuan|Bạn nữ|Ragazza',
    '男生': 'Boy|男の子|男生|Junge|Garçon|Chico|남자아이|Menino|Мальчик|Laki-laki|Bạn nam|Ragazzo',
    '小兔子': 'Bunny|うさぎ|小兔子|Häschen|Lapin|Conejito|토끼|Coelhinho|Зайчик|Kelinci|Thỏ con|Coniglietto',
    'Google 照片': 'Google photo|Google の写真|Google 照片|Google-Foto|Photo Google|Foto de Google|Google 사진|Foto do Google|Фото Google|Foto Google|Ảnh Google|Foto Google',
    '上傳照片': 'Upload photo|写真をアップロード|上传照片|Foto hochladen|Importer une photo|Subir foto|사진 업로드|Enviar foto|Загрузить фото|Unggah foto|Tải ảnh lên|Carica foto',
    '移除照片': 'Remove photo|写真を削除|移除照片|Foto entfernen|Supprimer la photo|Quitar foto|사진 삭제|Remover foto|Удалить фото|Hapus foto|Xóa ảnh|Rimuovi foto',
    '頭像已更新。': 'Avatar updated.|アバターを更新しました。|头像已更新。|Avatar aktualisiert.|Avatar mis à jour.|Avatar actualizado.|아바타를 업데이트했어요.|Avatar atualizado.|Аватар обновлён.|Avatar diperbarui.|Đã cập nhật ảnh đại diện.|Avatar aggiornato.',
    '頭像儲存失敗，請稍後再試。': 'Could not save the avatar. Please try again later.|アバターを保存できませんでした。後でもう一度お試しください。|头像保存失败，请稍后再试。|Avatar konnte nicht gespeichert werden. Bitte später erneut versuchen.|Impossible d’enregistrer l’avatar. Réessayez plus tard.|No se pudo guardar el avatar. Inténtalo más tarde.|아바타를 저장하지 못했어요. 나중에 다시 시도해 주세요.|Não foi possível salvar o avatar. Tente novamente mais tarde.|Не удалось сохранить аватар. Повторите позже.|Avatar gagal disimpan. Coba lagi nanti.|Không lưu được ảnh đại diện. Vui lòng thử lại sau.|Impossibile salvare l’avatar. Riprova più tardi.',
    '我的會員資料': 'My profile|マイプロフィール|我的会员资料|Mein Profil|Mon profil|Mi perfil|내 프로필|Meu perfil|Мой профиль|Profil saya|Hồ sơ của tôi|Il mio profilo',
}).map(([key, value]) => [key, value.split('|')])));

// ---- 角色繪圖：座標系 100 x 100 ----
function ellipse(c, x, y, rx, ry, fill, rot = 0) {
    c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
}
function stroke(c, color, width, path) {
    c.beginPath(); path(c); c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.stroke();
}
const SKIN = '#ffe3d3', LINE = '#6b4a46';

function blush(c) {
    ellipse(c, 33, 63, 5, 2.8, 'rgba(240,130,140,.45)');
    ellipse(c, 67, 63, 5, 2.8, 'rgba(240,130,140,.45)');
}

const faces = {
    openEyes(c, state, iris, dark) {
        for (const x of [39, 61]) {
            ellipse(c, x, 55, 4.6, 5.8, dark);
            ellipse(c, x, 56.5, 3, 3.6, iris);
            ellipse(c, x - 1.4, 52.8, 1.7, 1.7, '#fff');
        }
        if (state === 'worried') {
            stroke(c, LINE, 1.4, p => { p.moveTo(33, 47); p.lineTo(43, 44); p.moveTo(67, 47); p.lineTo(57, 44); });
        }
    },
    closedEyes(c, state) {
        const up = state === 'happy' || state === 'laugh';   // 笑眼 ^ ^
        stroke(c, LINE, 2, p => {
            for (const x of [39, 61]) { p.moveTo(x - 5, up ? 57 : 55); p.quadraticCurveTo(x, up ? 50 : 59, x + 5, up ? 57 : 55); }
        });
    },
    mouth(c, state) {
        if (state === 'laugh') {
            c.beginPath(); c.moveTo(42, 66); c.quadraticCurveTo(50, 82, 58, 66); c.closePath();
            c.fillStyle = '#a8434f'; c.fill();
            ellipse(c, 50, 72, 3.6, 2, '#f08f98');
        } else if (state === 'happy') {
            stroke(c, LINE, 2, p => { p.moveTo(43, 67); p.quadraticCurveTo(50, 75, 57, 67); });
        } else if (state === 'worried') {
            stroke(c, LINE, 1.8, p => { p.moveTo(44, 71); p.quadraticCurveTo(47, 66, 50, 69); p.quadraticCurveTo(53, 72, 56, 68); });
        } else {
            stroke(c, LINE, 1.6, p => { p.moveTo(46, 68); p.quadraticCurveTo(50, 71, 54, 68); });
        }
    },
};

// 每個角色三段：back（身體與後面）、eyes／mouth、front（前髮，會晚半拍搖晃）
const ART = {
    girl: {
        eyes: ['#d9789f', '#7a3f62'],
        back(c) {
            ellipse(c, 50, 54, 35, 39, '#a8907f');
            ellipse(c, 50, 104, 31, 22, '#f5f0f7');
            ellipse(c, 50, 54, 26, 28, SKIN);
            blush(c);
        },
        front(c) {
            c.beginPath();
            c.moveTo(20, 55);
            c.bezierCurveTo(14, 8, 86, 8, 80, 55);
            c.bezierCurveTo(76, 44, 72, 40, 69, 36);
            c.quadraticCurveTo(66, 47, 57, 47);
            c.quadraticCurveTo(60, 41, 56, 35);
            c.quadraticCurveTo(50, 48, 36, 48);
            c.quadraticCurveTo(41, 43, 39, 37);
            c.quadraticCurveTo(27, 43, 20, 55);
            c.fillStyle = '#a8907f'; c.fill();
            stroke(c, '#c4ae9d', 1.6, p => { p.moveTo(34, 26); p.quadraticCurveTo(45, 19, 60, 23); });
            c.save(); c.translate(72, 28); c.rotate(.5);
            ellipse(c, -5, 0, 5.5, 3.5, '#f2a7bd'); ellipse(c, 5, 0, 5.5, 3.5, '#f2a7bd'); ellipse(c, 0, 0, 2.4, 2.4, '#d97a99');
            c.restore();
        },
    },
    boy: {
        eyes: ['#5b86c9', '#2c3a63'],
        back(c) {
            ellipse(c, 50, 49, 30, 32, '#3b3440');
            ellipse(c, 24, 57, 4, 5.5, SKIN); ellipse(c, 76, 57, 4, 5.5, SKIN);
            ellipse(c, 50, 104, 32, 22, '#4f7fb5');
            stroke(c, '#dfe9f5', 1.8, p => { p.moveTo(44, 86); p.lineTo(43, 97); p.moveTo(56, 86); p.lineTo(57, 97); });
            ellipse(c, 50, 55, 26, 27, SKIN);
            blush(c);
        },
        front(c) {
            c.beginPath();
            c.moveTo(23, 52);
            c.bezierCurveTo(16, 22, 34, 14, 47, 17);
            c.quadraticCurveTo(52, 8, 64, 12);
            c.quadraticCurveTo(59, 15, 60, 18);
            c.bezierCurveTo(78, 21, 82, 34, 77, 52);
            c.quadraticCurveTo(73, 40, 68, 37);
            c.lineTo(66, 44);
            c.quadraticCurveTo(61, 36, 55, 35);
            c.lineTo(50, 43);
            c.quadraticCurveTo(49, 36, 45, 36);
            c.quadraticCurveTo(38, 45, 30, 42);
            c.quadraticCurveTo(26, 45, 23, 52);
            c.fillStyle = '#3b3440'; c.fill();
            stroke(c, '#655a6d', 1.6, p => { p.moveTo(33, 25); p.quadraticCurveTo(44, 19, 58, 23); });
        },
    },
    bunny: {
        eyes: ['#7a4a5a', '#3f2a33'],
        back(c) {
            ellipse(c, 50, 101, 29, 21, '#fbf6f2');
            ellipse(c, 50, 59, 30, 26, '#fbf6f2');
            blush(c);
            ellipse(c, 50, 63, 2.6, 1.8, '#e98fa3');
            stroke(c, '#d8cbc4', .8, p => {
                p.moveTo(29, 66); p.lineTo(17, 64); p.moveTo(29, 69); p.lineTo(18, 71);
                p.moveTo(71, 66); p.lineTo(83, 64); p.moveTo(71, 69); p.lineTo(82, 71);
            });
        },
        front(c) {   // 耳朵跟著晃
            ellipse(c, 37, 22, 8, 21, '#fbf6f2', -.18); ellipse(c, 37, 23, 3.8, 15, '#f6b9c6', -.18);
            ellipse(c, 65, 22, 8, 21, '#fbf6f2', .28); ellipse(c, 65, 23, 3.8, 15, '#f6b9c6', .28);
            ellipse(c, 50, 38, 17, 6, '#fbf6f2');
        },
    },
};

// ---- 頭像框 ----
class Frame {
    constructor(host) {
        this.host = host;
        this.canvas = document.createElement('canvas');
        host.textContent = '';
        host.append(this.canvas);
        this.ctx = this.canvas.getContext('2d');
        this.character = host.dataset.fixedCharacter || DEFAULT_CHARACTER;
        this.photo = null;
        this.mood = 'idle';         // 平常的表情：idle 或 worried
        this.flash = null;          // 暫時的表情：happy 或 laugh
        this.flashEnd = 0;
        this.time = 0;
        this.blinkAt = 1500 + Math.random() * 3500;
        this.last = null;
        this.raf = 0;
        this.visible = !('IntersectionObserver' in window);
        this.tick = this.tick.bind(this);
        if (!this.visible) {
            new IntersectionObserver(entries => {
                this.visible = entries[entries.length - 1].isIntersecting;
                this.sync();
            }).observe(host);
        }
        this.sync();
    }

    get state() { return this.flash || this.mood; }

    sync() {
        const run = !document.hidden && this.visible;
        if (run && !this.raf) { this.last = null; this.raf = requestAnimationFrame(this.tick); }
        else if (!run) { cancelAnimationFrame(this.raf); this.raf = 0; this.flash = null; }   // 看不到時，暫時的表情直接結束
    }

    react(state) {
        if (!this.raf) return;
        this.flash = state;
        this.flashAt = this.time;
        this.flashEnd = this.time + 2000;
    }

    tick(now) {
        this.raf = requestAnimationFrame(this.tick);
        if (this.last !== null && now - this.last < FRAME_MS - 2) return;
        if (this.last !== null) this.time += Math.min(now - this.last, 100);
        this.last = now;
        if (this.flash && this.time >= this.flashEnd) this.flash = null;
        if (this.time >= this.blinkAt + 120) this.blinkAt = this.time + 3000 + Math.random() * 2000;
        this.draw();
    }

    draw() {
        const c = this.ctx;
        const size = Math.round(this.canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2));
        if (!c || !size) return;
        if (this.canvas.width !== size) this.canvas.width = this.canvas.height = size;
        const t = this.time / 1000;
        const state = this.state;
        const still = reduceMotion.matches;
        const breath = phase => still || this.photo ? 0 : Math.sin(t * Math.PI * 2 / 3.6 - phase);
        const since = (this.time - (this.flashAt || 0)) / 1000;
        let y = breath(0) * 1.2;
        if (!still && state === 'laugh') y -= Math.abs(Math.sin(since * Math.PI * 4)) * 3.5;
        if (!still && state === 'happy') y -= Math.abs(Math.sin(Math.min(since, .5) * Math.PI * 2)) * 4;
        if (!still && state === 'worried' && !this.photo) y += 1.5;

        c.setTransform(size / 100, 0, 0, size / 100, 0, 0);
        const bg = c.createLinearGradient(0, 0, 0, 100);
        const [top, bottom] = { idle: ['#3b4272', '#1f2140'], happy: ['#7a5a86', '#3a2c55'], laugh: ['#8a6a4a', '#4a2f4a'], worried: ['#2f4258', '#1a2233'] }[state];
        bg.addColorStop(0, top); bg.addColorStop(1, bottom);
        c.fillStyle = bg; c.fillRect(0, 0, 100, 100);

        if (this.photo) {
            const { naturalWidth: w, naturalHeight: h } = this.photo;
            const side = Math.min(w, h);
            c.drawImage(this.photo, (w - side) / 2, (h - side) / 2, side, side, -5, -5 + y, 110, 110);
        } else {
            const art = ART[this.character];
            const scale = 1.04 + breath(0) * 0.008;
            c.save();
            c.translate(50, 100 + y); c.scale(scale, scale); c.translate(-50, -100);
            art.back(c);
            faces.mouth(c, state);
            const blinking = this.time >= this.blinkAt && this.time < this.blinkAt + 120;
            if (blinking || state === 'laugh' || (state === 'happy' && since > .15)) faces.closedEyes(c, state);
            else faces.openEyes(c, state, ...art.eyes);
            const swing = still ? 0 : Math.sin(t * Math.PI * 2 / 4.2 - 0.9);
            c.translate(50 + swing * 0.5, 40 + (breath(0.7) - breath(0)) * 1.1);
            c.rotate(swing * 0.022);
            c.translate(-50, -40);
            art.front(c);
            c.restore();
        }
        this.effects(c, state, t);
    }

    effects(c, state, t) {
        if (state === 'happy' || state === 'laugh') {
            [[17, 30, 0], [83, 42, 2], [78, 17, 4]].forEach(([x, y, p]) => {
                const r = 4 + Math.sin(t * 8 + p) * 2;
                c.beginPath();
                c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r);
                c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r);
                c.fillStyle = '#ffe08a'; c.fill();
            });
        }
        if (state === 'worried') {
            const fall = (t % 1.4) / 1.4 * 5;
            c.beginPath(); c.moveTo(81, 36 + fall);
            c.bezierCurveTo(88, 45 + fall, 86, 51 + fall, 81, 51 + fall);
            c.bezierCurveTo(76, 51 + fall, 74, 45 + fall, 81, 36 + fall);
            c.fillStyle = '#8fd0ff'; c.fill();
        }
    }
}

// ---- 接到網站 ----
// [data-member-avatar] 顯示目前帳號的頭像；[data-fixed-character] 是選擇按鈕裡的固定角色
const frames = [...document.querySelectorAll('[data-member-avatar], [data-fixed-character]')].map(host => new Frame(host));
const mine = frames.filter(frame => frame.host.matches('[data-member-avatar]'));
document.addEventListener('visibilitychange', () => frames.forEach(frame => frame.sync()));

let profile = { custom: null, character: null, google: null };
let photoRequest = 0;

function setPhoto(src) {
    const request = ++photoRequest;
    mine.forEach(frame => { frame.photo = null; });
    if (!src) return;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';   // Google 照片帶 referrer 有時會被拒
    img.onload = () => { if (request === photoRequest) mine.forEach(frame => { frame.photo = img; }); };
    img.src = src;                        // 載入失敗就維持畫出來的角色
}

// 顯示順序：自己上傳的照片 → 自己選的角色 → Google 照片 → 預設角色
function show(next) {
    profile = { custom: null, character: null, google: null, ...next };
    const chosen = ART[profile.character] ? profile.character : null;
    mine.forEach(frame => { frame.character = chosen || DEFAULT_CHARACTER; });
    setPhoto(profile.custom || (chosen ? null : profile.google));
    const active = profile.custom ? null : chosen || (profile.google ? 'google' : DEFAULT_CHARACTER);
    document.querySelectorAll('[data-avatar-choice]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.avatarChoice === active));
    });
    const google = document.querySelector('[data-avatar-choice="google"]');
    if (google) {
        google.hidden = !profile.google;
        const img = google.querySelector('img');
        if (profile.google && img.getAttribute('src') !== profile.google) img.src = profile.google;
    }
}

const status = (message, failed) => {
    const el = document.querySelector('[data-profile-status]');
    el.textContent = window.t?.(message) || message;
    el.style.color = failed ? '#ff7272' : '';
};
document.querySelectorAll('[data-avatar-choice]').forEach(button => button.addEventListener('click', () => {
    const choice = button.dataset.avatarChoice;
    status('頭像已更新。');
    window.StarwishFirebase.saveAvatarCharacter(choice === 'google' ? null : choice)
        .catch(() => status('頭像儲存失敗，請稍後再試。', true));
}));

// ---- 表情跟著待辦走：有逾期就擔心，完成一件就開心，今天到期的全做完就大笑 ----
const today = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const named = todo => todo.summary?.trim();
let wasDone = new Map();

function refreshMood() {
    const day = today();
    const overdue = todos.some(todo => named(todo) && !todo.completed && todo.due && todo.due.slice(0, 10) < day);
    mine.forEach(frame => { frame.mood = overdue ? 'worried' : 'idle'; });
}
const snapshot = () => { wasDone = new Map(todos.map(todo => [String(todo.id), todo.completed])); };

function onLocalChange() {
    const finished = todos.filter(todo => named(todo) && todo.completed && wasDone.get(String(todo.id)) === false);
    snapshot();
    refreshMood();
    if (!finished.length) return;
    const day = today();
    const dueToday = todos.filter(todo => named(todo) && todo.due?.slice(0, 10) === day);
    const allDone = dueToday.length >= 2 && dueToday.every(todo => todo.completed);
    mine.forEach(frame => frame.react(allDone ? 'laugh' : 'happy'));
}

const wrap = (name, after) => {
    const original = window[name];
    window[name] = (...args) => { const result = original?.(...args); after(); return result; };
};
wrap('persistTodos', onLocalChange);
wrap('replaceTodos', () => { snapshot(); refreshMood(); });
setInterval(refreshMood, 60_000);   // 過了午夜，昨天的待辦就逾期了
snapshot();
refreshMood();

window.StarwishMemberAvatar = { show, characters: CHARACTERS.map(([id]) => id), frames: mine };
})();
