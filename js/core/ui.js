// === 各頁共用的小工具 ===
(function () {
    // 建立元件：el('div', { className: 'x', onclick: fn, 'aria-label': '…' }, 子元件或文字…)
    // 屬性或子元件是 null、undefined、false 時略過，所以可以直接寫 條件 && el(…)。
    function el(tag, props, ...children) {
        const node = document.createElement(tag);
        Object.entries(props || {}).forEach(([key, value]) => {
            if (value == null || value === false) return;
            if (key === 'style') node.style.cssText = value;
            else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
            else if (key in node) node[key] = value;
            else node.setAttribute(key, value);
        });
        node.append(...children.flat().filter(child => child != null && child !== false));
        return node;
    }

    const button = (className, label, onclick, props) => el('button', { type: 'button', className, onclick, ...props }, label);

    // 畫面下方短暫出現的訊息
    function toast(message, duration = 3200) {
        const node = el('div', { className: 'simple-toast' }, message);
        document.body.append(node);
        setTimeout(() => node.remove(), duration);
    }

    // 某個全域函式每次執行完，接著執行 run。各功能用它跟著全站的變化更新，不必去改原本的函式：
    //   onFirebaseSignedIn / onFirebaseSignedOut  登入、登出
    //   onLangChange                              切換語言
    //   renderList、persistTodos、replaceTodos    重畫清單、存檔、換掉整份待辦
    function after(name, run) {
        const original = window[name];
        window[name] = (...args) => {
            const result = original?.(...args);
            run();
            return result;
        };
    }

    const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    window.StarwishUi = { el, button, toast, after, newId };
})();
