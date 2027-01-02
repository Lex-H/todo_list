// 只能看、不能改的詳情視窗。

// === 查看詳情 Modal (唯讀) ===
const viewDialog = document.querySelector('[data-view-dialog]');
let currentViewId = null;

const BUCKET_LABELS = { inbox: 'Inbox 蒐集箱', today: '今天', week: '本周', month: '本月', other: '其他' };
const PRIORITY_LABELS = { 1: '1 最高', 3: '3 高', 5: '5 中', 7: '7 低', 9: '9 最低' };

function openViewModal(todoId) {
    const todo = todos.find(t => String(t.id) === String(todoId));
    if (!todo || !viewDialog) return;
    currentViewId = String(todoId);

    const fmt = v => v ? new Date(v).toLocaleString(getLang(), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

    viewDialog.querySelector('[data-view-title]').textContent = todo.summary || '';
    viewDialog.querySelector('[data-view-description]').textContent = todo.description || '';
    viewDialog.querySelector('[data-view-bucket]').textContent = t(BUCKET_LABELS[StarwishDates.bucketOf(todo)] || todo.timeBucket || '');
    viewDialog.querySelector('[data-view-priority]').textContent = todo.priority ? t(PRIORITY_LABELS[todo.priority] || String(todo.priority)) : '';
    viewDialog.querySelector('[data-view-due]').textContent = todo.due || '';
    viewDialog.querySelector('[data-view-dtstart]').textContent = fmt(todo.dtstart);
    viewDialog.querySelector('[data-view-dtend]').textContent = fmt(todo.dtend);
    viewDialog.querySelector('[data-view-location]').textContent = todo.location || '';

    const catEl = viewDialog.querySelector('[data-view-categories]');
    catEl.replaceChildren();
    (todo.categories || []).forEach(c => {
        const chip = document.createElement('span');
        chip.className = 'view-chip';
        chip.textContent = t(c);
        catEl.append(chip);
    });

    const valarmSection = viewDialog.querySelector('#view-valarm-section');
    const valarmEl = viewDialog.querySelector('[data-view-valarm]');
    if (valarmSection && valarmEl) {
        if (todo.valarm && todo.valarm.length > 0) {
            valarmEl.textContent = t('{n} 個提醒', { n: todo.valarm.length });
            valarmSection.hidden = false;
        } else {
            valarmSection.hidden = true;
        }
    }

    const visibilitySection = viewDialog.querySelector('#view-visibility-section');
    const visibilityEl = viewDialog.querySelector('[data-view-visibility]');
    const VISIBILITY_LABELS = { PUBLIC: '公開', PRIVATE: '私人', CONFIDENTIAL: '機密' };
    if (visibilitySection && visibilityEl) {
        if (todo.visibility && todo.visibility !== 'PUBLIC') {
            visibilityEl.textContent = t(VISIBILITY_LABELS[todo.visibility] || todo.visibility);
            visibilitySection.hidden = false;
        } else {
            visibilitySection.hidden = true;
        }
    }

    sfx.open(); viewDialog.showModal();
}

viewDialog?.querySelectorAll('[data-close-view]').forEach(btn =>
    btn.addEventListener('click', () => { viewDialog.close(); currentViewId = null; }));

viewDialog?.querySelector('[data-view-to-edit]')?.addEventListener('click', () => {
    const id = currentViewId;
    viewDialog.close();
    currentViewId = null;
    if (id) openEditModal(id);
});
