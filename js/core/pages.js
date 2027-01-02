// === 獨立頁面（時間、日記、教練）的選單按鈕與開關 ===
// 新增一頁：StarwishPages.add({ … })，電腦版和手機版的選單按鈕、切換、登出時關閉都會處理好。
(function () {
    const { el, button, after } = window.StarwishUi;
    const pages = new Map();
    let current = null;
    const popup = document.querySelector('[data-view-popup]');

    // id      用在 data-page 和 body 的 class（page-<id>）
    // icon    選單上的符號；label() 回傳選單文字
    // page    這一頁的元件
    // onOpen(wasOpen)  打開時（已經開著又點一次時 wasOpen 為 true）；onClose() 關閉前
    // onAdd() 手機底部的「＋」在這一頁要做的事
    function add(options) {
        const text = el('span', { className: 'pc-nav-text' });
        const attributes = { 'data-page': options.id, 'data-no-i18n': '' };
        const entry = {
            ...options,
            navButton: button('pc-nav-item', [el('span', { className: 'nav-symbol', 'aria-hidden': 'true' }, options.icon), text], null, attributes),
            popupButton: button('view-popup-item', '', null, attributes),
        };
        const previous = [...pages.values()].pop()?.navButton || document.querySelector('.pc-nav-view[data-view="labels"]');
        previous.after(entry.navButton);
        popup.append(entry.popupButton);
        pages.set(options.id, entry);

        const updateLabel = () => {
            text.textContent = options.label();
            entry.popupButton.textContent = `${options.icon} ${options.label()}`;
        };
        updateLabel();
        after('onLangChange', updateLabel);
        return {
            isOpen: () => current === entry,
            open: () => open(options.id),
            close: () => { if (current === entry) close(); },
            // 把頁面放進電腦版或手機版的版面，重畫前呼叫
            place() {
                const desktop = window.matchMedia('(min-width: 1024px)').matches;
                const host = document.querySelector(desktop ? '.pc-main-content' : '#mobile-ui');
                if (options.page.parentElement === host) return;
                if (desktop) host.append(options.page);
                else host.querySelector('.mobile-main').after(options.page);
            },
        };
    }

    function toggle(entry, on) {
        document.body.classList.toggle(`page-${entry.id}`, on);
        entry.page.hidden = !on;
        entry.navButton.classList.toggle('pc-nav-active', on);
        entry.popupButton.classList.toggle('view-popup-active', on);
    }

    // 接著要打開另一頁時，不用重畫底下的清單
    function close(openingOther = false) {
        const entry = current;
        entry.onClose?.();
        current = null;
        toggle(entry, false);
        if (openingOther) return;
        renderNavActive();
        renderList();
    }

    function open(id) {
        const entry = pages.get(id);
        const wasOpen = current === entry;
        if (current && !wasOpen) close(true);
        sfx.nav();
        popup.hidden = true;
        current = entry;
        toggle(entry, true);
        document.querySelectorAll('[data-view]').forEach(item => item.classList.remove('pc-nav-active', 'view-popup-active'));
        entry.onOpen(wasOpen);
    }

    document.addEventListener('click', event => {
        const target = event.target.closest('[data-view], [data-page]');
        if (target && pages.has(target.dataset.page)) open(target.dataset.page);
        else if (target && current) close();
        else if (current && event.target.closest('[data-add-blank]')) {
            event.stopPropagation(); // 不要新增空白待辦
            current.onAdd();
        }
    }, true);

    window.StarwishPages = { add, open };
})();
