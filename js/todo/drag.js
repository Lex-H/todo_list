// 長按拖曳：調整順序、縮排成子項目。

// === 拖曳 ===
let activeDrag = null;
listContainers.forEach(container => {
    container.addEventListener('pointerdown', startDrag);
    container.addEventListener('click', handleListClick);
});
document.addEventListener('pointermove', moveDrag);
document.addEventListener('pointerup', finishDrag);
document.addEventListener('pointercancel', finishDrag);

function startDrag(event) {
    const handle = event.target.closest('.drag-handle');
    if (!handle || !event.isPrimary || (event.button !== undefined && event.button !== 0)) return;
    const row = handle.closest('.todo-item');
    const todo = todos.find(item => String(item.id) === handle.dataset.todoId);
    if (!row || !todo) return;

    event.preventDefault();
    const rowBounds = row.getBoundingClientRect();
    const viewport = row.closest('.task-main, .mobile-main') || row.parentElement;
    const hasChildren = todos.some(item => String(item.parentId) === String(todo.id));
    const draggedBlock = [row];
    if (todo.parentId === null) {
        for (let sibling = row.nextElementSibling; sibling?.dataset.parentId === String(todo.id); sibling = sibling.nextElementSibling) {
            draggedBlock.push(sibling);
        }
    }
    const listRows = [...row.parentElement.querySelectorAll('.todo-item')];
    const state = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startTop: rowBounds.top,
        rowHeight: rowBounds.height,
        viewport,
        axis: null,
        canIndent: todo.parentId === null && !hasChildren,
        canOutdent: todo.parentId !== null,
        horizontalDelta: 0,
        grabOffsetY: event.clientY - rowBounds.top,
        row,
        todo,
        draggedBlock,
        draggedIds: new Set(draggedBlock.map(item => item.dataset.id)),
        childRows: draggedBlock.slice(1).map(childRow => ({ row: childRow, height: childRow.getBoundingClientRect().height })),
        rowById: new Map(listRows.map(item => [item.dataset.id, item])),
        initialOrder: listRows.map(item => item.dataset.id),
        dragging: false,
        holdTimer: null,
        collapseTimer: null
    };
    activeDrag = state;
    state.holdTimer = window.setTimeout(() => {
        if (activeDrag !== state) return;
        state.dragging = true;
        row.classList.add('is-dragging');
        const initialParentBounds = row.getBoundingClientRect();
        state.childRows.forEach(child => {
            child.row.classList.add('is-dragged-child');
            child.row.style.setProperty('--parent-cover-height', `${initialParentBounds.height}px`);
            child.row.style.setProperty('--collapse-margin', `${-(Math.min(child.height, initialParentBounds.height) + 10)}px`);
        });
        if (state.childRows.length) {
            row.getBoundingClientRect();
            const parentBounds = row.getBoundingClientRect();
            state.childRows.forEach(child => {
                const bounds = child.row.getBoundingClientRect();
                child.row.style.setProperty('--drag-offset-x', `${parentBounds.left - bounds.left}px`);
                child.row.style.setProperty('--drag-offset-y', `${parentBounds.top - bounds.top}px`);
            });
            state.collapseTimer = window.setTimeout(() => {
                state.childRows.forEach(child => child.row.classList.add('is-collapsed-under-parent'));
            }, 240);
        }
    }, 350);
}

function moveDrag(event) {
    const state = activeDrag;
    if (!state || event.pointerId !== state.pointerId || !state.dragging || !state.row.isConnected) return;
    const { row, todo } = state;
    event.preventDefault();
    const deltaX = event.clientX - state.startX;
    const deltaY = event.clientY - state.startY;
    if (!state.axis) {
        if (Math.hypot(deltaX, deltaY) < 8) return;
        state.axis = Math.abs(deltaX) > Math.abs(deltaY) ? 'horizontal' : 'vertical';
    }

    let desiredTop = state.startTop;
    if (state.axis === 'horizontal') {
        const canMoveRight = state.canIndent && deltaX > 0;
        const canMoveLeft = state.canOutdent && deltaX < 0;
        state.horizontalDelta = canMoveRight
            ? Math.min(deltaX, 40)
            : canMoveLeft ? Math.max(deltaX, -40) : 0;
    } else {
        state.horizontalDelta = 0;
        const bounds = state.viewport.getBoundingClientRect();
        const minTop = bounds.top;
        const maxTop = Math.max(minTop, bounds.bottom - state.rowHeight);
        desiredTop = Math.max(minTop, Math.min(event.clientY - state.grabOffsetY, maxTop));
    }
    row.style.setProperty('--drag-offset-x', `${state.horizontalDelta}px`);
    const currentTransform = row.style.transform;
    row.style.transform = 'none';
    const naturalTop = row.getBoundingClientRect().top;
    row.style.transform = currentTransform;
    row.style.setProperty('--drag-offset-y', `${desiredTop - naturalTop}px`);

    if (state.childRows.length) {
        const parentBounds = row.getBoundingClientRect();
        state.childRows.forEach(child => {
            const bounds = child.row.getBoundingClientRect();
            const transform = getComputedStyle(child.row).transform;
            const matrix = transform === 'none' ? { m41: 0, m42: 0 } : new DOMMatrixReadOnly(transform);
            const naturalLeft = bounds.left - matrix.m41;
            const naturalChildTop = bounds.top - matrix.m42;
            child.row.style.setProperty('--drag-offset-x', `${parentBounds.left - naturalLeft}px`);
            child.row.style.setProperty('--drag-offset-y', `${parentBounds.top - naturalChildTop}px`);
        });
    }

    if (state.axis !== 'vertical') return;
    const viewportBounds = state.viewport.getBoundingClientRect();
    const targetX = Math.max(viewportBounds.left + 1, Math.min(state.startX, viewportBounds.right - 1));
    const targetY = Math.max(viewportBounds.top + 1, Math.min(event.clientY, viewportBounds.bottom - 1));
    const target = document.elementFromPoint(targetX, targetY)?.closest('.todo-item');
    if (!target || target === row || target.classList.contains('completed') !== todo.completed) return;
    const container = target.parentElement;
    const bounds = target.getBoundingClientRect();
    const after = event.clientY > bounds.top + bounds.height / 2;
    if (todo.parentId !== null) {
        if (target.dataset.parentId !== String(todo.parentId)) return;
        container.insertBefore(row, after ? target.nextSibling : target);
        return;
    }

    const targetId = target.dataset.parentId || target.dataset.id;
    const targetRoot = target.dataset.parentId ? state.rowById.get(target.dataset.parentId) : target;
    if (!targetRoot) return;
    const targetBlock = [targetRoot];
    for (let sibling = targetRoot.nextElementSibling; sibling?.dataset.parentId === targetId; sibling = sibling.nextElementSibling) {
        targetBlock.push(sibling);
    }
    if (targetBlock.some(item => state.draggedIds.has(item.dataset.id))) return;
    const reference = after ? targetBlock.at(-1).nextSibling : targetRoot;
    state.draggedBlock.forEach(item => container.insertBefore(item, reference));
}

function finishDrag(event) {
    const state = activeDrag;
    if (!state || (event && event.pointerId !== state.pointerId)) return;
    activeDrag = null;
    window.clearTimeout(state.holdTimer);
    window.clearTimeout(state.collapseTimer);
    if (!state.dragging || !state.row.isConnected) return;

    const { row, todo } = state;
    row.classList.remove('is-dragging');
    row.style.removeProperty('--drag-offset-x');
    row.style.removeProperty('--drag-offset-y');
    state.childRows.forEach(child => {
        child.row.classList.remove('is-collapsed-under-parent');
        child.row.classList.remove('is-dragged-child');
        child.row.style.removeProperty('--drag-offset-x');
        child.row.style.removeProperty('--drag-offset-y');
        child.row.style.removeProperty('--collapse-margin');
        child.row.style.removeProperty('--parent-cover-height');
    });
    const container = row.parentElement;
    const orderedIds = [...container.querySelectorAll('.todo-item')].map(item => item.dataset.id);
    const byId = new Map(todos.map(item => [String(item.id), item]));
    const visibleSet = new Set(orderedIds);
    const slots = [];
    todos.forEach((item, index) => { if (visibleSet.has(String(item.id))) slots.push(index); });
    const reorderedTodos = [...todos];
    orderedIds.forEach((id, k) => { reorderedTodos[slots[k]] = byId.get(id); });
    const reordered = orderedIds.some((id, index) => id !== state.initialOrder[index]);
    let hierarchyUpdate = null;
    if (state.axis === 'horizontal' && state.canIndent && state.horizontalDelta > 20) {
        const previousRow = row.previousElementSibling;
        const parentId = previousRow?.dataset.parentId || previousRow?.dataset.id;
        const parent = parentId ? byId.get(parentId) : null;
        if (parent && String(parent.id) !== String(todo.id) && parent.parentId === null && parent.completed === todo.completed) {
            hierarchyUpdate = { id: String(todo.id), parentId: parent.id, completed: parent.completed };
        }
    } else if (state.axis === 'horizontal' && state.canOutdent && state.horizontalDelta < -20) {
        hierarchyUpdate = { id: String(todo.id), parentId: null };
    }
    if (!reordered && !hierarchyUpdate) return;
    recordUndo();
    if (hierarchyUpdate) {
        const item = byId.get(hierarchyUpdate.id);
        item.parentId = hierarchyUpdate.parentId;
        const parent = byId.get(String(item.parentId));
        if (parent?.planId != null) Object.assign(item, { planId: parent.planId, stageId: parent.stageId });
        if (hierarchyUpdate.completed !== undefined) item.completed = hierarchyUpdate.completed;
        if (hierarchyUpdate.parentId === null) {
            row.classList.remove('child-item');
            delete row.dataset.parentId;
        } else {
            row.classList.add('child-item');
            row.dataset.parentId = String(hierarchyUpdate.parentId);
        }
        const handle = row.querySelector('.drag-handle');
        handle?.setAttribute('aria-label', hierarchyUpdate.parentId === null
            ? t('長按拖曳「{s}」調整順序，向右拖曳可縮排為子項目', { s: todo.summary })
            : t('長按拖曳「{s}」調整順序，向左拖曳可取消縮排', { s: todo.summary }));
    }
    todos = reorderedTodos;
    persistTodos();
}
