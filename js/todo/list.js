// 畫出待辦清單。

// === 渲染輔助 ===
function makeButton(className, label, symbol) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.setAttribute('aria-label', label);
    button.textContent = symbol;
    return button;
}

function renderLabelBar(parent) {
    parent.querySelectorAll('.label-bar').forEach(el => el.remove());
    if (currentView !== 'labels') return;
    const bar = document.createElement('div');
    bar.className = 'label-bar';
    [ALL_LABELS, ...userLabels].forEach(label => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `label-bar-btn${label === activeLabel ? ' active' : ''}`;
        btn.textContent = t(label === ALL_LABELS ? '全部' : label);
        btn.addEventListener('click', () => switchLabel(label));
        bar.append(btn);
    });
    const listEl = parent.querySelector('[data-todo-list]');
    parent.insertBefore(bar, listEl);
}

function renderList() {
    const isMobile = !window.matchMedia('(min-width: 1024px)').matches;
    const container = isMobile
        ? document.querySelector('#mobile-ui [data-todo-list]')
        : document.querySelector('#desktop-ui [data-todo-list]');

    renderLabelBar(container.parentElement);
    if (window.StarwishCalendar?.render(container, currentView)) return;

    const ordered = getOrderedTodos();
    const filtered = filterByView(ordered);

    container.replaceChildren();
    if (!filtered.length) {
        const empty = document.createElement('p');
        empty.className = 'empty-state';
        empty.textContent = currentView === 'labels'
            ? (activeLabel === ALL_LABELS
                ? t('目前沒有任何待辦事項。')
                : t('「{label}」目前沒有任何待辦事項。', { label: t(activeLabel) }))
            : t(EMPTY_STATE_MSG[currentView] || '這個視圖目前是空的。');
        container.append(empty);
        return;
    }

    const fragment = document.createDocumentFragment();
    filtered.forEach(todo => {
        const row = document.createElement('article');
        row.className = `todo-item${todo.completed ? ' completed' : ''}${todo.parentId !== null ? ' child-item' : ''}`;
        row.dataset.id = String(todo.id);
        if (todo.parentId !== null) row.dataset.parentId = String(todo.parentId);

        const checkbox = makeButton('check-box', todo.completed ? t('標記「{s}」為未完成', { s: todo.summary }) : t('完成「{s}」', { s: todo.summary }), '');
        checkbox.setAttribute('aria-pressed', String(todo.completed));

        const handleLabel = todo.parentId === null
            ? t('長按拖曳「{s}」調整順序，向右拖曳可縮排為子項目', { s: todo.summary })
            : t('長按拖曳「{s}」調整順序，向左拖曳可取消縮排', { s: todo.summary });
        const handle = makeButton('drag-handle', handleLabel, '⠿');
        handle.dataset.todoId = String(todo.id);

        const text = document.createElement('span');
        text.className = 'item-text';
        text.textContent = todo.summary;
        text.title = t('點擊編輯任務');

        const deleteButton = makeButton('task-action delete-action', t('刪除「{s}」', { s: todo.summary }), '×');

        row.append(handle, checkbox, text, deleteButton);
        const when = rowWhen(todo);
        if (when) {
            const time = document.createElement('span');
            time.className = 'item-time';
            time.textContent = when;
            text.before(time);
        }
        window.StarwishTime?.decorateRow(row, todo);
        fragment.append(row);
    });
    container.append(fragment);
}

window.matchMedia('(min-width: 1024px)').addEventListener('change', () => {
    if (activeEditInput) activeEditInput.blur();
    else renderList();
});
