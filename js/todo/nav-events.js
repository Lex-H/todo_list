// 新增表單、復原按鈕、選單按鈕的點擊。

// === 表單事件 ===
document.querySelectorAll('[data-add-form]').forEach(form => {
    form.addEventListener('submit', event => {
        event.preventDefault();
        const input = form.elements.task;
        const text = input.value.trim();
        if (!text) return;
        sfx.add();
        const { cleanText: ct, finalCategories: fc, unknownTags: ut } = applyHashTagsSync(text, []);
        const newId = addTodo(ct, fc);
        ut.forEach(tag => queueTagToast(newId, tag));
        input.value = '';
        input.focus();
    });
});

document.querySelector('[data-add-blank]').addEventListener('click', addBlankTodo);
document.querySelectorAll('[data-undo]').forEach(b => b.addEventListener('click', undo));
document.querySelectorAll('[data-redo]').forEach(b => b.addEventListener('click', redo));

// === 視圖導覽事件 ===
document.querySelectorAll('.pc-nav-view').forEach(btn => {
    btn.addEventListener('click', () => { sfx.nav(); switchView(btn.dataset.view); });
});

const viewPopup = document.querySelector('[data-view-popup]');
document.querySelector('[data-view-toggle]')?.addEventListener('click', e => {
    e.stopPropagation();
    if (viewPopup) {
        const willShow = viewPopup.hidden;
        viewPopup.hidden = !viewPopup.hidden;
        if (willShow) sfx.nav();
    }
});
viewPopup?.addEventListener('click', e => {
    const btn = e.target.closest('[data-view]');
    if (!btn) return;
    sfx.nav();
    switchView(btn.dataset.view);
});
document.addEventListener('click', e => {
    if (viewPopup && !viewPopup.hidden
        && !e.target.closest('[data-view-popup]')
        && !e.target.closest('[data-view-toggle]')) {
        viewPopup.hidden = true;
    }
});
