// 輸入時的標籤與歷史建議。

// === 自動完成建議下拉 ===
const SuggestionDropdown = (() => {
    const dropdown = document.getElementById('suggestion-dropdown');
    let currentInput = null;
    let activeIndex = -1;
    let currentSuggestions = [];

    function getSuggestions(query) {
        if (!query.trim()) return [];
        const q = query.trim().toLowerCase();
        const hashIdx = query.lastIndexOf('#');
        let labelSuggestions = [];
        if (hashIdx !== -1) {
            const tagQuery = query.slice(hashIdx + 1).toLowerCase();
            const prefix = query.slice(0, hashIdx);
            labelSuggestions = userLabels
                .filter(l => l.toLowerCase().includes(tagQuery) && l.toLowerCase() !== tagQuery.toLowerCase())
                .map(l => ({ text: prefix + '#' + l, type: 'label' }))
                .slice(0, 3);
        }
        const titleSuggestions = [...new Set(
            todos.map(t => t.summary)
                .filter(s => s && s.toLowerCase().includes(q) && s.toLowerCase() !== q.toLowerCase())
        )].map(s => ({ text: s, type: 'title' })).slice(0, 5 - labelSuggestions.length);
        return [...labelSuggestions, ...titleSuggestions].slice(0, 5);
    }

    function positionDropdown() {
        if (!currentInput || dropdown.hidden) return;
        const rect = currentInput.getBoundingClientRect();
        dropdown.style.left = rect.left + 'px';
        dropdown.style.top = (rect.bottom + 4) + 'px';
        dropdown.style.width = Math.max(rect.width, 220) + 'px';
    }

    function render(suggestions) {
        dropdown.replaceChildren();
        currentSuggestions = suggestions;
        activeIndex = -1;
        if (!suggestions.length) { dropdown.hidden = true; return; }
        suggestions.forEach((item, i) => {
            const el = document.createElement('div');
            el.className = 'suggestion-item' + (item.type === 'label' ? ' suggestion-label' : '');
            el.textContent = item.text;
            el.addEventListener('mousedown', e => { e.preventDefault(); selectItem(i); });
            dropdown.append(el);
        });
        dropdown.hidden = false;
        positionDropdown();
    }

    function hide() {
        dropdown.hidden = true;
        activeIndex = -1;
        currentSuggestions = [];
    }

    function setActive(index) {
        const items = dropdown.querySelectorAll('.suggestion-item');
        items.forEach((el, i) => el.classList.toggle('active', i === index));
        activeIndex = index;
    }

    function selectItem(index) {
        const item = currentSuggestions[index];
        if (!item || !currentInput) return;
        currentInput.value = item.text;
        currentInput.dispatchEvent(new Event('input', { bubbles: true }));
        hide();
        currentInput.focus();
    }

    function attachTo(input) {
        input.addEventListener('input', () => { currentInput = input; render(getSuggestions(input.value)); });
        input.addEventListener('keydown', e => {
            if (dropdown.hidden) return;
            const count = currentSuggestions.length;
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((activeIndex + 1) % count); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((activeIndex - 1 + count) % count); }
            else if (e.key === 'Enter' && activeIndex >= 0) { e.preventDefault(); e.stopImmediatePropagation(); selectItem(activeIndex); }
            else if (e.key === 'Escape') { hide(); }
        }, true);
        input.addEventListener('blur', () => setTimeout(hide, 150));
        input.addEventListener('focus', () => { currentInput = input; });
    }

    window.addEventListener('resize', positionDropdown);
    window.addEventListener('scroll', positionDropdown, true);

    return { attachTo, hide };
})();
