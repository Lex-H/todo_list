// 清單上的點擊，以及直接在清單上改文字。

// === 點擊事件 ===
function handleListClick(event) {
    const row = event.target.closest('.todo-item');
    if (!row) return;
    const todo = todos.find(item => String(item.id) === row.dataset.id);
    if (!todo) return;

    if (event.target.closest('.check-box')) {
        const cb = event.target.closest('.check-box');
        const willComplete = cb.getAttribute('aria-pressed') !== 'true';
        willComplete ? sfx.complete() : sfx.uncheck();
        toggleTodo(todo.id);
        const newCb = document.querySelector(`.todo-item[data-id="${CSS.escape(String(todo.id))}"] .check-box`);
        if (newCb) {
            newCb.classList.add('check-burst-anim');
            newCb.addEventListener('animationend', () => newCb.classList.remove('check-burst-anim'), { once: true });
        }
        return;
    }
    if (event.target.closest('.delete-action')) {
        sfx.delete();
        deleteTodo(row, todo.id);
        return;
    }
    const text = event.target.closest('.item-text');
    if (text) {
        const caret = event.detail === 0 ? todo.summary.length : caretOffsetAtPoint(text, event.clientX, event.clientY);
        beginEdit(row, todo, caret);
        return;
    }
    if (!todo.summary.trim() && !event.target.closest('button')) beginEdit(row, todo);
}

function caretOffsetAtPoint(element, clientX, clientY) {
    const text = element.textContent ?? '';
    const segmenter = typeof Intl.Segmenter === 'function'
        ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
        : null;
    let fallbackOffset = 0;
    const segments = segmenter
        ? [...segmenter.segment(text)].map(part => ({ segment: part.segment, index: part.index }))
        : Array.from(text, segment => {
            const part = { segment, index: fallbackOffset };
            fallbackOffset += segment.length;
            return part;
        });
    const range = document.createRange();
    let closest = { score: Infinity, offset: text.length };
    for (const { segment, index } of segments) {
        range.setStart(element.firstChild, index);
        range.setEnd(element.firstChild, index + segment.length);
        for (const rect of range.getClientRects()) {
            const verticalDistance = clientY < rect.top ? rect.top - clientY : clientY > rect.bottom ? clientY - rect.bottom : 0;
            const horizontalDistance = clientX < rect.left ? rect.left - clientX : clientX > rect.right ? clientX - rect.right : 0;
            const score = verticalDistance * 1000 + horizontalDistance;
            if (score < closest.score) {
                closest = { score, offset: clientX < rect.left + rect.width / 2 ? index : index + segment.length };
            }
        }
    }
    return closest.offset;
}

// === Inline 編輯 ===
function beginEdit(row, todo, caretOffset = todo.summary.length) {
    if (row.querySelector('.edit-input')) return;
    const input = document.createElement('input');
    input.className = 'edit-input';
    input.type = 'text';
    input.value = todo.summary;
    input.setAttribute('aria-label', t('編輯任務：{s}', { s: todo.summary }));
    activeEditInput = input;
    const text = row.querySelector('.item-text');
    text.replaceWith(input);
    SuggestionDropdown.attachTo(input);

    // 完整編輯提示按鈕（插入於 row 之後）
    const hintEl = document.createElement('div');
    hintEl.className = 'full-edit-hint';
    hintEl.dataset.hintFor = String(todo.id);
    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'full-edit-trigger view-trigger';
    viewBtn.textContent = t('查看詳情');
    const fullEditBtn = document.createElement('button');
    fullEditBtn.type = 'button';
    fullEditBtn.className = 'full-edit-trigger';
    fullEditBtn.textContent = t('完整編輯 ···');
    if (todo.description) {
        const descEl = document.createElement('div');
        descEl.className = 'hint-description';
        descEl.textContent = todo.description;
        hintEl.append(descEl);
    }
    if (userLabels.length) {
        const quickLabelsRow = document.createElement('div');
        quickLabelsRow.className = 'hint-quick-labels';
        userLabels.forEach(label => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = `cat-chip${todo.categories.includes(label) ? ' selected' : ''}`;
            chip.textContent = t(label);
            chip.addEventListener('mousedown', e => {
                e.preventDefault();
                chip.classList.remove('chip-flash-anim');
                void chip.offsetWidth;
                chip.classList.add('chip-flash-anim');
                chip.addEventListener('animationend', () => chip.classList.remove('chip-flash-anim'), { once: true });
                const prevCats = [...todo.categories];
                recordUndo();
                const idx = todo.categories.indexOf(label);
                if (idx === -1) todo.categories.push(label);
                else todo.categories.splice(idx, 1);
                persistTodos();
                const added = todo.categories.filter(c => !prevCats.includes(c));
                const removed = prevCats.filter(c => !todo.categories.includes(c));
                added.forEach(l => showViewChangeToast(t('任務已加入「{l}」', { l: t(l) })));
                removed.forEach(l => showViewChangeToast(t('任務已從「{l}」移除', { l: t(l) })));
                chip.classList.toggle('selected', todo.categories.includes(label));
            });
            quickLabelsRow.append(chip);
        });
        hintEl.append(quickLabelsRow);
    }
    const actionsRow = document.createElement('div');
    actionsRow.className = 'hint-actions';
    actionsRow.append(viewBtn, fullEditBtn);
    hintEl.append(actionsRow);
    row.after(hintEl);

    let openingFullEdit = false;
    let openingView = false;
    viewBtn.addEventListener('mousedown', () => { openingView = true; });
    fullEditBtn.addEventListener('mousedown', () => { openingFullEdit = true; });

    const finish = save => {
        hintEl.remove();
        if (!input.isConnected) return;
        const value = input.value.trim();
        if (save && value) {
            const { cleanText, finalCategories, unknownTags } = applyHashTagsSync(value, todo.categories || []);
            const catsDiffer = JSON.stringify(finalCategories.slice().sort()) !== JSON.stringify((todo.categories || []).slice().sort());
            if (cleanText !== todo.summary || catsDiffer) {
                recordUndo();
                const now = new Date().toISOString();
                todos = todos.map(item => item.id === todo.id
                    ? { ...item, summary: cleanText, categories: finalCategories, lastModified: now }
                    : item);
                persistTodos();
            }
            unknownTags.forEach(tag => queueTagToast(todo.id, tag));
        }
        if (activeEditInput === input) {
            activeEditInput = null;
            renderList();
            return;
        }
        const updatedText = document.createElement('span');
        updatedText.className = 'item-text';
        updatedText.textContent = todos.find(item => item.id === todo.id)?.summary ?? todo.summary;
        updatedText.title = t('點擊編輯任務');
        input.replaceWith(updatedText);
    };

    input.addEventListener('keydown', event => {
        if (event.repeat || event.isComposing || event.keyCode === 229) return;
        if (event.key === 'Enter') {
            event.preventDefault();
            const listContainer = row.parentElement;
            finish(true);
            addBlankTodoAfter(todo.id, listContainer);
        }
        if (event.key === 'Escape') finish(false);
    });

    input.addEventListener('blur', () => window.setTimeout(() => {
        const saveAndRestore = () => {
            if (activeEditInput === input) activeEditInput = null;
            const value = input.value.trim();
            if (value && value !== todo.summary) {
                recordUndo();
                todos = todos.map(item => item.id === todo.id
                    ? { ...item, summary: value, lastModified: new Date().toISOString() }
                    : item);
                persistTodos();
            }
            hintEl.remove();
            if (input.isConnected) {
                const restoredText = document.createElement('span');
                restoredText.className = 'item-text';
                restoredText.textContent = todos.find(item => item.id === todo.id)?.summary ?? todo.summary;
                restoredText.title = t('點擊編輯任務');
                input.replaceWith(restoredText);
            }
            activeEditInput = null;
        };
        if (openingView) {
            openingView = false;
            saveAndRestore();
            openViewModal(todo.id);
            return;
        }
        if (openingFullEdit) {
            openingFullEdit = false;
            saveAndRestore();
            openEditModal(todo.id);
            return;
        }
        finish(true);
    }, 0), { once: true });

    input.focus();
    const caret = Math.max(0, Math.min(caretOffset, input.value.length));
    input.setSelectionRange(caret, caret);
}
