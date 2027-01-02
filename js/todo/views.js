// 排序、過濾，以及「今天／本周／標籤…」等清單的切換。

// === 排序與過濾 ===
function getOrderedTodos() {
    const sorted = [...todos].sort((a, b) => Number(a.completed) - Number(b.completed));
    const byId = new Map(sorted.map(todo => [String(todo.id), todo]));
    const childrenByParent = new Map();
    const roots = sorted.filter(todo => todo.parentId === null || !byId.has(String(todo.parentId)));
    sorted.forEach(todo => {
        if (todo.parentId === null || !byId.has(String(todo.parentId))) return;
        const parentKey = String(todo.parentId);
        if (!childrenByParent.has(parentKey)) childrenByParent.set(parentKey, []);
        childrenByParent.get(parentKey).push(todo);
    });
    return roots.flatMap(root => [root, ...(childrenByParent.get(String(root.id)) || [])]);
}

function filterByView(orderedList) {
    const rootFilter = currentView === 'labels'
        ? t => t.parentId === null && (activeLabel === ALL_LABELS || t.categories.includes(activeLabel))
        : t => t.parentId === null && StarwishDates.bucketOf(t) === currentView;
    const matchingRootIds = new Set(orderedList.filter(rootFilter).map(t => String(t.id)));
    return orderedList.filter(t =>
        matchingRootIds.has(String(t.id)) ||
        (t.parentId !== null && matchingRootIds.has(String(t.parentId)))
    );
}

// === 視圖切換 ===
function switchView(view) {
    currentView = view;
    if (view === 'labels' && activeLabel !== ALL_LABELS && !userLabels.includes(activeLabel)) {
        activeLabel = ALL_LABELS;
    }
    renderNavActive();
    renderList();
    // 關閉 mobile 彈窗
    const popup = document.querySelector('[data-view-popup]');
    if (popup) popup.hidden = true;
}

function switchLabel(label) {
    activeLabel = label;
    renderList();
}

function renderNavActive() {
    document.querySelectorAll('.pc-nav-view').forEach(btn => {
        const wasActive = btn.classList.contains('pc-nav-active');
        const isActive = btn.dataset.view === currentView;
        btn.classList.toggle('pc-nav-active', isActive);
        if (isActive && !wasActive) {
            btn.classList.remove('nav-just-activated');
            void btn.offsetWidth;
            btn.classList.add('nav-just-activated');
            btn.addEventListener('animationend', () => btn.classList.remove('nav-just-activated'), { once: true });
        }
    });
    document.querySelectorAll('.view-popup-item').forEach(btn => {
        btn.classList.toggle('view-popup-active', btn.dataset.view === currentView);
    });
}
