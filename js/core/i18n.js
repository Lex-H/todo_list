// === 多語系 (i18n) ===
// 以繁體中文原文作為 key；zh-TW 直接回傳原文，其他語言查 i18n/ 資料夾裡的表，查不到就退回原文。
// 靜態 HTML 文字由 applyI18n() 掃描 DOM 自動替換（不需在 HTML 加標記）；
// 程式動態產生的文字用 t('原文 {參數}', { 參數: 值 })。
(function () {
    const LANGS = [
        { code: 'zh-TW', name: '繁體中文' },
        { code: 'zh-CN', name: '简体中文' },
        { code: 'en',    name: 'English' },
        { code: 'ja',    name: '日本語' },
        { code: 'ko',    name: '한국어' },
        { code: 'de',    name: 'Deutsch' },
        { code: 'fr',    name: 'Français' },
        { code: 'es',    name: 'Español' },
        { code: 'pt',    name: 'Português' },
        { code: 'ru',    name: 'Русский' },
        { code: 'id',    name: 'Indonesia' },
        { code: 'vi',    name: 'Tiếng Việt' },
        { code: 'it',    name: 'Italiano' },
    ];
    const LANG_EN_NAMES = {
        'zh-TW': 'Traditional Chinese', 'zh-CN': 'Simplified Chinese', en: 'English',
        ja: 'Japanese', ko: 'Korean', de: 'German', fr: 'French', es: 'Spanish',
        pt: 'Portuguese', ru: 'Russian', id: 'Indonesian', vi: 'Vietnamese', it: 'Italian',
    };
    const STORAGE = 'sw_lang';
    const CHOSEN = 'sw_lang_chosen';
    // 每個語言的翻譯在 i18n/<語言>.js，只下載正在用的那一個；檔案裡呼叫 I18N.load() 交回來。
    const LANG_FILES = new URL('../../i18n/', document.currentScript.src);
    const TABLES = { 'zh-TW': {} };   // 語言 → { 原文: 翻譯 }；原文就是繁體中文，不需要表
    const SCOPED = { 'zh-TW': {} };   // 語言 → { 頁面: { 原文: 翻譯 } }，同一個中文在某一頁要翻得不一樣時用

    function normalize(code) {
        if (!code) return null;
        const c = String(code).replace('_', '-');
        const lower = c.toLowerCase();
        if (lower.startsWith('zh')) {
            if (/(tw|hk|mo|hant)/.test(lower)) return 'zh-TW';
            if (/(cn|sg|hans)/.test(lower)) return 'zh-CN';
            return 'zh-TW';
        }
        const base = lower.split('-')[0];
        return LANGS.some(l => l.code === base) ? base : null;
    }

    function detectLang() {
        const list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
        for (const code of list) {
            const found = normalize(code);
            if (found) return found;
        }
        return 'en';
    }

    function getLang() {
        const saved = localStorage.getItem(STORAGE);
        return LANGS.some(l => l.code === saved) ? saved : detectLang();
    }

    let current = getLang();

    function tr(key) {
        return TABLES[current]?.[key] || key;
    }

    const fill = (text, params) => (params
        ? text.replace(/\{(\w+)\}/g, (m, name) => (name in params ? params[name] : m))
        : text);
    const t = (key, params) => fill(tr(key), params);
    // 某一頁專用的 t()，只查那一頁的表
    const scope = name => (key, params) => fill(SCOPED[current]?.[name]?.[key] || key, params);

    // --- DOM 掃描翻譯 ---
    const origText = new WeakMap();
    const origAttr = new WeakMap();
    const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
    const HAS_KEY = key => Object.hasOwn(TABLES[current] || {}, key);

    function translateText(orig) {
        const m = orig.match(/^(\s*)([\s\S]*?)(\s*)$/);
        const core = m[2];
        if (!core) return orig;
        if (HAS_KEY(core)) return m[1] + tr(core) + m[3];
        const p = core.match(/^(\S{1,2}\s+)([\s\S]+)$/);
        if (p && HAS_KEY(p[2])) return m[1] + p[1] + tr(p[2]) + m[3];
        return orig;
    }

    function isKeyText(s) {
        const core = s.trim();
        if (!core) return false;
        if (HAS_KEY(core)) return true;
        const p = core.match(/^(\S{1,2}\s+)([\s\S]+)$/);
        return !!(p && HAS_KEY(p[2]));
    }

    function applyI18n(root) {
        root = root || document.body;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                const parent = node.parentElement;
                if (!parent || parent.closest('script,style,textarea,[data-no-i18n]')) return NodeFilter.FILTER_REJECT;
                return NodeFilter.FILTER_ACCEPT;
            }
        });
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        nodes.forEach(node => {
            let orig = origText.get(node);
            if (orig === undefined) {
                if (!isKeyText(node.nodeValue)) return;
                orig = node.nodeValue;
                origText.set(node, orig);
            }
            const next = translateText(orig);
            if (node.nodeValue !== next) node.nodeValue = next;
        });
        root.querySelectorAll('[placeholder],[aria-label],[title],[alt]').forEach(el => {
            if (el.closest('[data-no-i18n]')) return;
            let saved = origAttr.get(el);
            ATTRS.forEach(attr => {
                if (!el.hasAttribute(attr)) return;
                saved = saved || {};
                if (!(attr in saved)) {
                    if (!HAS_KEY(el.getAttribute(attr))) return;
                    saved[attr] = el.getAttribute(attr);
                }
                el.setAttribute(attr, tr(saved[attr]));
            });
            if (saved) origAttr.set(el, saved);
        });
        document.documentElement.lang = current;
        const label = typeof BRANCH_LABEL !== 'undefined' ? BRANCH_LABEL : '';
        document.title = (tr('星願清單') + ' ' + label).trim();
    }

    // 由 i18n/<語言>.js 呼叫
    function load(code, table, scoped) {
        TABLES[code] = table;
        SCOPED[code] = scoped;
        // 其他檔案開始畫畫面前就設定，瀏覽器才會選對這個語言的字型
        if (code === current) document.documentElement.lang = code;
    }

    let wanted = current; // 連續切換時，只套用最後選的語言
    function setLang(code) {
        if (!LANGS.some(l => l.code === code)) return;
        wanted = code;
        if (TABLES[code]) { applyLang(code); return; }
        const script = document.createElement('script');
        script.src = new URL(`${code}.js`, LANG_FILES);
        script.onload = () => { if (wanted === code) applyLang(code); };
        script.onerror = () => { script.remove(); console.warn('[i18n] 無法下載翻譯：', code); };
        document.head.append(script);
    }

    function applyLang(code) {
        current = code;
        localStorage.setItem(STORAGE, code);
        applyI18n();
        if (typeof window.onLangChange === 'function') window.onLangChange(code);
    }

    window.I18N = {
        LANGS, LANG_EN_NAMES, detectLang, getLang, setLang, applyI18n, load, scope,
        isChosen: () => localStorage.getItem(CHOSEN) === '1',
        markChosen: () => localStorage.setItem(CHOSEN, '1'),
    };
    window.t = t;
    window.getLang = getLang;
    // 這個檔案沒有 defer，所以可以在這裡插入目前語言的翻譯，排在其他 defer 的檔案前面執行
    if (current !== 'zh-TW') document.write(`<script defer src="${new URL(`${current}.js`, LANG_FILES)}"><\/script>`);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => applyI18n());
    else applyI18n();
})();
