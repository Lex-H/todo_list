// === 手機版新頁面不捲動 ===
// 加上 .fit-flow 的區塊固定成一屏高，超出的內容用 CSS 分欄排到下一頁，下方出現翻頁鈕。
// data-fit-key：重新畫面時用來記住停在第幾頁。
// data-fit-here="值"：值改變時自動翻到這個元件所在的頁（例如教練問了下一題）。
(function () {
    const GAP = 32; // 和 fit.css 的 column-gap 一致
    const pages = new Map();   // fit-key → 目前頁
    const jumped = new Map();  // fit-key → 上次看過的 data-fit-here
    const mobile = window.matchMedia('(max-width: 1023px)');
    let queued = false;

    const keyOf = flow => flow.dataset.fitKey || flow.className;
    const stepOf = flow => flow.clientWidth + GAP;
    const countOf = flow => Math.max(1, Math.round((flow.scrollWidth + GAP) / stepOf(flow)));

    function show(flow, index) {
        const count = countOf(flow);
        const page = Math.min(Math.max(0, index), count - 1);
        pages.set(keyOf(flow), page);
        const left = page * stepOf(flow);
        if (Math.abs(flow.scrollLeft - left) > 1) flow.scrollLeft = left;
        const pager = flow.nextElementSibling;
        pager.classList.toggle('single', count < 2);
        const [prev, label, next] = pager.children;
        if (label.textContent !== `${page + 1} / ${count}`) label.textContent = `${page + 1} / ${count}`;
        prev.disabled = page === 0;
        next.disabled = page === count - 1;
    }

    function turn(flow, amount) {
        show(flow, (pages.get(keyOf(flow)) || 0) + amount);
        window.sfx?.nav?.();
    }

    function setup(flow) {
        const pager = document.createElement('div');
        pager.className = 'fit-pager';
        pager.setAttribute('data-no-i18n', '');
        pager.innerHTML = '<button type="button" aria-label="<">‹</button><span></span><button type="button" aria-label=">">›</button>';
        pager.children[0].addEventListener('click', () => turn(flow, -1));
        pager.children[2].addEventListener('click', () => turn(flow, 1));
        flow.after(pager);
        if (flow.dataset.fitReady) return;
        flow.dataset.fitReady = '1';
        // 游標移到別頁的欄位時，瀏覽器會自己捲過去：跟著更新頁碼
        flow.addEventListener('scroll', () => {
            if (!mobile.matches || !flow.clientWidth) return;
            const page = Math.round(flow.scrollLeft / stepOf(flow));
            if (page !== pages.get(keyOf(flow))) show(flow, page);
        });
        let start = null;
        flow.addEventListener('touchstart', event => {
            const touch = event.touches[0];
            start = event.target.closest('input, textarea, select') ? null : { x: touch.clientX, y: touch.clientY, at: Date.now() };
        }, { passive: true });
        flow.addEventListener('touchend', event => {
            if (!start) return;
            const touch = event.changedTouches[0];
            const dx = touch.clientX - start.x;
            // 快速橫滑才翻頁；慢的是長按拖曳
            if (Date.now() - start.at < 500 && Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(touch.clientY - start.y)) turn(flow, dx < 0 ? 1 : -1);
            start = null;
        }, { passive: true });
    }

    function scan() {
        queued = false;
        document.querySelectorAll('.fit-pager').forEach(pager => {
            if (!pager.previousElementSibling?.classList.contains('fit-flow')) pager.remove();
        });
        const flows = [...document.querySelectorAll('#mobile-ui .fit-flow, .gm-dialog .fit-flow')];
        const visible = mobile.matches ? flows.filter(flow => flow.clientHeight || flow.getClientRects().length) : [];
        document.body.classList.toggle('fit-on', mobile.matches && flows.some(flow => flow.closest('#mobile-ui') && !flow.closest('[hidden]')));
        flows.forEach(flow => { if (!flow.nextElementSibling?.classList.contains('fit-pager')) setup(flow); });
        visible.forEach(flow => {
            const here = flow.querySelector('[data-fit-here]');
            const key = keyOf(flow);
            if (here && here.clientWidth && jumped.get(key) !== here.dataset.fitHere) {
                jumped.set(key, here.dataset.fitHere);
                const offset = here.getClientRects()[0].left - flow.getBoundingClientRect().left + flow.scrollLeft;
                pages.set(key, Math.floor((offset + 1) / stepOf(flow)));
            }
            show(flow, pages.get(key) || 0);
        });
    }
    function schedule() {
        if (queued) return;
        queued = true;
        setTimeout(scan, 16); // 分頁在背景時 requestAnimationFrame 不會執行
    }

    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'open', 'data-fit-here'] });
    window.addEventListener('resize', schedule);
    document.fonts?.ready.then(schedule);
    schedule();
})();
