{
  const WHO = { girl: '星瞳', boy: '墨辰', cat: '麻糬' };
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // 示範對話：三句話、對應的清單變化、各角色的回應
  const SAY = ['明天早上十點要交報告', '買牛奶，還有回媽媽電話', '報告改到下午三點'];
  const REPLY = {
    girl: ['收到！明天十點交報告，記好了。今晚早點睡喔。', '牛奶和電話都加進去了！回家路上順便買，剛剛好。', '改好了，下午三點。多出來的時間，先去吃早餐！', '咦，清單裡還沒有報告耶，要先加一個嗎？', '這個我已經記好囉，放心。'],
    boy: ['記住了。明天十點，今晚別熬夜。', '兩件都記了。牛奶順路買，電話別拖。', '改成三點了。早餐記得吃。', '清單裡沒有報告。先告訴我是哪一份。', '已經記著了，放心。'],
    cat: ['記好了喵。交完報告要來摸我。', '牛奶！好啦，是你的。兩件都記好了。', '改成下午三點了喵，可以多睡一下。', '找不到報告耶，是被你藏起來了嗎？', '這個記過了喵，我記性很好的。']
  };
  const START = {
    girl: ['看完線性代數第三章', '社團海報定稿'],
    boy: ['準備週五的簡報', '預約牙醫'],
    cat: ['倒垃圾', '運動三十分鐘']
  };

  for (const who of Object.keys(WHO)) {
    const view = document.getElementById('view-' + who);
    const list = START[who].map(text => ({ text }));
    const app = view.querySelector('[data-app]');
    const demo = view.querySelector('[data-demo]');
    const draw = () => {
      app.innerHTML = `<div class="screen" role="group" aria-label="app 示範畫面">
        <p class="t"><i></i><b>星願清單</b></p>
        <p class="tabs"><span class="on">今天</span><span>本周</span><span>本月</span><span>其他</span></p>
        <ul>${list.map(i => `<li class="${i.fresh ? 'fresh' : ''}"><i></i>${i.text}</li>`).join('')}</ul>
        <img src="assets/${who}-s.webp" alt="${WHO[who]}的頭像"></div>`;
      list.forEach(i => { i.fresh = false; });
    };
    const add = text => {
      if (list.some(i => i.text === text)) return false;
      list.push({ text, fresh: true });
      return true;
    };
    const act = n => {
      if (n === 0) return list.some(i => i.report) ? 4 : (list.push({ text: '明天 10:00 交報告', report: true, fresh: true }), 0);
      if (n === 1) { const a = add('買牛奶'), b = add('回媽媽電話'); return a || b ? 1 : 4; }
      const r = list.find(i => i.report);
      if (!r) return 3;
      if (r.moved) return 4;
      Object.assign(r, { text: '明天 15:00 交報告', moved: true, fresh: true });
      return 2;
    };
    demo.querySelector('.choices').innerHTML = SAY.map((s, i) => `<button type="button" data-n="${i}">${s}</button>`).join('');
    demo.addEventListener('click', e => {
      const b = e.target.closest('button[data-n]');
      if (!b) return;
      const n = +b.dataset.n, answer = REPLY[who][act(n)], log = demo.querySelector('.log');
      if (log) {
        log.insertAdjacentHTML('beforeend', `<p class="me">${SAY[n]}</p><p class="him">${answer}</p>`);
        log.scrollTop = log.scrollHeight;
      } else demo.querySelector('.line').textContent = answer;
      draw();
    });
    draw();

    view.querySelector('.swap').innerHTML = Object.entries(WHO).map(([k, n]) =>
      `<a href="#${k}"${k === who ? ' aria-current="page"' : ''} aria-label="${n}" title="${n}"><img src="assets/${k}-s.webp" alt=""></a>`).join('');
    view.querySelector('.foot').innerHTML = `<b>星願清單</b><nav aria-label="頁尾"><a href="#pick">重新選夥伴</a><a href="https://lex-h.github.io/todo_list/" target="_blank" rel="noopener">前往 app</a></nav>`;
  }

  // 網址 #girl、#boy、#cat 可以直接分享到對應風格；其他 # 是頁內錨點
  let now = null;
  const show = () => {
    const h = location.hash.slice(1);
    const anchor = h.includes('-') && document.getElementById(h);
    const who = anchor ? anchor.closest('.world').id.slice(5) : WHO[h] ? h : 'pick';
    if (who === now) return;
    const swap = () => {
      $$('.world').forEach(w => { w.hidden = w.id !== 'view-' + who; });
      document.body.dataset.who = who;
      document.title = who === 'pick' ? '星願清單' : `星願清單與${WHO[who]}`;
      if (anchor) anchor.scrollIntoView(); else scrollTo({ top: 0, behavior: 'instant' });
    };
    const first = now === null;
    now = who;
    if (!first && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(swap);
    else swap();
  };
  addEventListener('hashchange', show);
  show();
}
