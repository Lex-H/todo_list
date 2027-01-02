'use strict';
(() => {
const app = document.getElementById('app');
const SAVE = 'carddemo_v1';
const XP_NEED = [0, 15, 45];
const need = id => CARDS[id].xp || XP_NEED;

// ---- 永久收藏（養成） ----
let dex = {};
try { dex = JSON.parse(localStorage.getItem(SAVE)) || {}; } catch (e) { /* 無法存檔就只在本次遊玩保留 */ }
const saveDex = () => { try { localStorage.setItem(SAVE, JSON.stringify(dex)); } catch (e) { /* ignore */ } };
const entry = id => dex[id] || (dex[id] = { xp: 0 });
const level = id => { const x = dex[id]?.xp || 0; return x >= need(id)[2] ? 2 : x >= need(id)[1] ? 1 : 0; };

// 牌組中的一張牌 = { id, up }。up：本局工坊強化
const cardLevel = c => Math.min(2, level(c.id) + (c.up ? 1 : 0));
const val = (c, k) => CARDS[c.id][k]?.[cardLevel(c)] || 0;
const form = c => CARDS[c.id].forms?.[cardLevel(c)] || [CARDS[c.id].name, CARDS[c.id].art || c.id];

const rand = n => Math.floor(Math.random() * n);
const pick = a => a[rand(a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

let run = null, fight = null, sel = [], modal = '';

function describe(c) {
    const p = [];
    if (val(c, 'atk')) p.push(`傷害 ${val(c, 'atk')}`);
    if (val(c, 'blk')) p.push(`防禦 ${val(c, 'blk')}`);
    if (val(c, 'heal')) p.push(`回復 ${val(c, 'heal')}`);
    if (val(c, 'draw')) p.push(`抽 ${val(c, 'draw')} 張`);
    if (val(c, 'str')) p.push(`本場每次傷害 +${val(c, 'str')}`);
    if (val(c, 'weak')) p.push(`敵人虛弱 ${val(c, 'weak')}`);
    if (val(c, 'vul')) p.push(`敵人易傷 ${val(c, 'vul')}`);
    return p.join('、');
}

function cardHTML(c, attrs = '', extra = '') {
    const d = CARDS[c.id], [name, art] = form(c);
    const nums = [val(c, 'atk') ? `<b class="a">⚔${val(c, 'atk')}</b>` : '', val(c, 'blk') ? `<b class="b">🛡${val(c, 'blk')}</b>` : ''].join('')
        || `<b class="f">${val(c, 'str') ? '增傷' : '效果'}</b>`;
    return `<button class="card el-${d.el}${d.partner ? ' partner' : ''}" ${attrs}>
        <span class="cost">${d.cost}</span><span class="el">${ELEMENTS[d.el].icon}</span>
        <span class="pic">${ART(art)}</span>
        <span class="nm">${name}</span><span class="nums">${nums}</span>
        <span class="lv">${'◆'.repeat(cardLevel(c) + 1)}</span>${extra}</button>`;
}

// ---- 牌型 ----
function combo(cards) {
    const n = {};
    cards.forEach(c => { const e = CARDS[c.id].el; n[e] = (n[e] || 0) + 1; });
    const counts = Object.values(n).sort((a, b) => b - a);
    let r = { name: '單出', mult: 1 };
    if (counts[0] >= 4) r = { name: '滿天星', mult: 3 };
    else if (counts[0] === 3) r = { name: '三連星', mult: 2 };
    else if (counts.length >= 3) r = { name: '星座', mult: 1.7 };
    else if (counts[0] === 2 && counts[1] === 2) r = { name: '雙重雙星', mult: 1.7 };
    else if (counts[0] === 2) r = { name: '雙星', mult: 1.4, pair: true };
    if (r.mult > 1 && run.charms.includes('grimoire')) r.mult = +(r.mult + .4).toFixed(1);
    return r;
}

function preview(cards) {
    const k = combo(cards), has = id => run.charms.includes(id);
    let atk = 0, blk = 0;
    cards.forEach(c => {
        const el = CARDS[c.id].el;
        let a = val(c, 'atk'), b = val(c, 'blk');
        if (el === 'beast' && has('paw') && a) a += 3;
        if (el === 'leaf' && has('sakura')) b += 3;
        atk += a; blk += b;
    });
    const str = fight.str + cards.reduce((s, c) => s + val(c, 'str'), 0);
    const attacks = atk > 0;
    atk = Math.round(atk * k.mult);
    blk = Math.round(blk * k.mult);
    if (attacks) {
        atk += str;
        if (k.pair && has('ribbon')) atk += 6;
        if (!fight.casts && has('comet')) atk += 5;
        if (fight.e.vul > 0 || cards.some(c => val(c, 'vul'))) atk = Math.round(atk * 1.5);
    }
    return { ...k, atk, blk, cost: cards.reduce((s, c) => s + CARDS[c.id].cost, 0) };
}

// ---- 一局 ----
function newRun() {
    run = { hp: 60, max: 60, gold: 40, step: 0, charms: [], deck: STARTER.map(id => ({ id })), choices: null };
    STARTER.forEach(entry);
    saveDex();
    fight = null; modal = '';
    nextStep();
}

function nextStep() {
    sel = []; fight = null; modal = '';
    if (run.step >= STEPS) { run.choices = ['boss']; return render('map'); }
    let pool;
    if (run.step === 0) pool = ['fight', 'fight', 'fight'];
    else if (run.step === STEPS - 1) pool = ['rest', 'shop', 'forge'];
    else {
        pool = ['fight', 'shop', 'forge', 'rest', 'mystery'];
        if (run.step >= 3) pool.push('elite', 'elite');
        pool = shuffle(pool).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
        if (!pool.includes('fight') && !pool.includes('elite')) pool[0] = 'fight';
        shuffle(pool);
    }
    run.choices = pool;
    render('map');
}

function startFight(kind) {
    let id;
    if (kind === 'boss') id = 'eclipse';
    else if (kind === 'elite') id = 'spirit';
    else id = run.step < 2 ? pick(['slime', 'bat']) : pick(['slime', 'bat', 'golem']);
    const d = ENEMIES[id], scale = kind === 'fight' ? 1 + Math.max(0, run.step - 2) * .08 : 1;
    const hp = Math.round(d.hp * scale);
    fight = {
        kind, str: 0, block: 0, energy: 3, turn: 0, casts: 0, redraws: 0, busy: false, msg: '',
        e: { id, hp, max: hp, block: 0, str: 0, weak: 0, vul: 0, i: 0 },
        draw: shuffle(run.deck.slice()), hand: [], discard: [],
    };
    startTurn();
}

function drawCards(n) {
    while (n-- > 0 && fight.hand.length < 8) {
        if (!fight.draw.length) { fight.draw = shuffle(fight.discard); fight.discard = []; }
        if (!fight.draw.length) return;
        fight.hand.push(fight.draw.pop());
    }
}

function startTurn() {
    sel = [];
    Object.assign(fight, { energy: 3, block: 0, casts: 0, redraws: run.charms.includes('hourglass') ? 2 : 1, busy: false });
    fight.turn++;
    drawCards(5);
    render('fight');
}

const move = () => ENEMIES[fight.e.id].moves[fight.e.i % ENEMIES[fight.e.id].moves.length];
function hitDamage(m) {
    if (!m.atk) return 0;
    let d = m.atk + fight.e.str;
    if (fight.e.weak > 0) d = Math.floor(d * .75);
    return d;
}

function cast() {
    const cards = sel.map(i => fight.hand[i]);
    if (!cards.length || fight.busy) return;
    const p = preview(cards);
    if (p.cost > fight.energy) return;
    const e = fight.e, levelled = [];
    fight.energy -= p.cost;
    fight.casts++;
    let draw = 0;
    cards.forEach(c => {
        fight.str += val(c, 'str');
        e.weak += val(c, 'weak');
        e.vul += val(c, 'vul');
        run.hp = Math.min(run.max, run.hp + val(c, 'heal'));
        draw += val(c, 'draw');
        const before = level(c.id);
        entry(c.id).xp++;
        if (level(c.id) > before) levelled.push(CARDS[c.id].forms?.[level(c.id)]?.[0] || CARDS[c.id].name);
    });
    saveDex();
    const dealt = Math.max(0, p.atk - e.block);
    e.block = Math.max(0, e.block - p.atk);
    e.hp = Math.max(0, e.hp - dealt);
    fight.block += p.blk;
    fight.hand = fight.hand.filter(c => !cards.includes(c));
    fight.discard.push(...cards);
    sel = [];
    drawCards(draw);
    fight.msg = levelled.length ? `✨ ${levelled.join('、')} 升級了！` : '';
    render('fight');
    flash(`${p.mult > 1 ? `<small>${p.name} ×${p.mult}</small>` : ''}${p.atk ? `-${dealt}` : `🛡+${p.blk}`}`, 'foe');
    if (e.hp <= 0) { fight.busy = true; setTimeout(win, 800); }
}

function redraw() {
    if (fight.busy || !fight.redraws || !sel.length) return;
    const cards = sel.map(i => fight.hand[i]);
    fight.redraws--;
    fight.hand = fight.hand.filter(c => !cards.includes(c));
    fight.discard.push(...cards);
    sel = [];
    drawCards(cards.length);
    render('fight');
}

function endTurn() {
    if (fight.busy) return;
    fight.busy = true;
    const e = fight.e, m = move();
    let hurt = 0;
    for (let i = 0; i < (m.hits || 1); i++) {
        const d = hitDamage(m), blocked = Math.min(fight.block, d);
        fight.block -= blocked;
        hurt += d - blocked;
    }
    run.hp = Math.max(0, run.hp - hurt);
    e.block = m.blk || 0;
    e.str += m.str || 0;
    e.weak = Math.max(0, e.weak - 1);
    e.vul = Math.max(0, e.vul - 1);
    e.i++;
    fight.discard.push(...fight.hand);
    fight.hand = [];
    fight.msg = '';
    sel = [];
    render('fight');
    if (m.atk) flash(hurt ? `-${hurt}` : '擋下！', 'me');
    setTimeout(() => (run.hp <= 0 ? render('lose') : startTurn()), 750);
}

function flash(html, who) {
    const d = document.createElement('div');
    d.className = `float ${who}`;
    d.innerHTML = html;
    app.appendChild(d);
    document.querySelector(who === 'foe' ? '.enemy .sprite' : '.me .face')?.classList.add('hit');
    setTimeout(() => d.remove(), 900);
}

// ---- 獎勵與事件 ----
const POOL = Object.keys(CARDS).filter(id => !['stardust', 'sprout', 'egg', 'mochi'].includes(id));
const offer = n => shuffle(POOL.slice()).slice(0, n);
const freeCharms = () => Object.keys(CHARMS).filter(k => !run.charms.includes(k));

function win() {
    if (fight.kind === 'boss') return render('win');
    const gold = fight.kind === 'elite' ? 50 : 22 + rand(10);
    run.gold += gold;
    run.reward = { gold, cards: offer(3), charm: fight.kind === 'elite' ? pick(freeCharms()) : null };
    if (run.reward.charm) run.charms.push(run.reward.charm);
    run.step++;
    render('reward');
}

function gain(id) { run.deck.push({ id }); entry(id); saveDex(); }

function enter(kind) {
    if (kind === 'fight' || kind === 'elite' || kind === 'boss') return startFight(kind);
    if (kind === 'shop') {
        const charms = shuffle(freeCharms()).slice(0, 2);
        run.shop = [...offer(3).map(id => ({ id, price: CARDS[id].partner ? 70 : 40 })), ...charms.map(k => ({ charm: k, price: 75 }))];
        return render('shop');
    }
    if (kind === 'forge') { run.forge = ''; return render('forge'); }
    if (kind === 'rest') return render('rest');
    run.mystery = pick(['egg', 'stranger', 'wishing']);
    render('mystery');
}
const done = () => { run.step++; nextStep(); };

const MYSTERY = {
    egg: {
        art: 'egg', title: '星空掉下一顆蛋', text: '牠還熱熱的。要怎麼做？',
        options: [['帶回去孵（星蛋加入牌組）', () => gain('egg')], ['幫牠保暖（星蛋熟練 +4）', () => { entry('egg').xp += 4; saveDex(); }]],
    },
    stranger: {
        art: 'boy', title: '墨辰在圖書館門口', text: '「要幫忙就說。別逞強。」',
        options: [['請他同行（生命 -8，墨辰入隊）', () => { run.hp = Math.max(1, run.hp - 8); gain('mochen'); }], ['收下零用錢（星幣 +35）', () => { run.gold += 35; }]],
    },
    wishing: {
        art: 'wish', title: '許願池', text: '水面映著整片星空。',
        options: [['投 20 星幣，得到一個星飾', () => { const k = pick(freeCharms()); if (k) { run.gold -= 20; run.charms.push(k); } }, () => run.gold >= 20], ['喝一口池水（回復 14）', () => { run.hp = Math.min(run.max, run.hp + 14); }]],
    },
};

// ---- 畫面 ----
const hpBar = (hp, max, block) => `<div class="hp${block ? ' shielded' : ''}"><i style="width:${hp / max * 100}%"></i><span>${block ? `🛡${block}　` : ''}${hp} / ${max}</span></div>`;
const charmRow = () => `<div class="charms">${run.charms.map(k => `<button class="charm" data-act="charm" data-k="${k}" aria-label="${CHARMS[k].name}">${ART(CHARMS[k].art)}</button>`).join('')}</div>`;
const topBar = () => `<header class="top"><span>❤ ${run.hp}/${run.max}</span><span>✦ ${run.gold}</span><span>第 ${Math.min(run.step + 1, STEPS + 1)}/${STEPS + 1} 步</span><button data-act="deck">牌組 ${run.deck.length}</button></header>`;

const screens = {
    home: () => `<section class="home">
        <div class="hero">${ART('girl')}</div>
        <div class="title"><h1>星落學院</h1><p>卡牌養成 demo</p></div>
        <div class="menu">
            <button class="big" data-act="new">開始冒險</button>
            <button data-act="dex">卡片圖鑑（${Object.keys(dex).length}/${Object.keys(CARDS).length}）</button>
            <button data-act="help">玩法</button>
        </div></section>`,

    map: () => `${topBar()}<section class="map">
        <div class="guide"><span class="face">${ART('girl')}</span><p>${run.step >= STEPS ? '蝕星獸就在前面，準備好了嗎？' : run.step === 0 ? '星蛋掉進學院了！挑一張事件牌出發吧。' : '下一步想去哪裡？'}</p></div>
        <div class="events">${run.choices.map(k => {
            const e = k === 'boss' ? { name: '首領：蝕星獸', text: '打倒牠就過關', art: 'eclipse' } : EVENTS[k];
            return `<button class="event" data-act="enter" data-k="${k}"><span class="pic">${ART(e.art)}</span><b>${e.name}</b><small>${e.text}</small></button>`;
        }).join('')}</div>
        ${charmRow()}</section>`,

    fight: () => {
        const e = fight.e, d = ENEMIES[e.id], m = move();
        const intent = [m.atk ? `${m.charge ? '💥蓄力重擊' : '⚔攻擊'} ${hitDamage(m)}${m.hits ? `×${m.hits}` : ''}` : '', m.blk ? '🛡防禦' : '', m.str ? '⬆強化' : ''].filter(Boolean).join('　');
        const cards = sel.map(i => fight.hand[i]), p = cards.length ? preview(cards) : null;
        const info = !p ? (fight.msg || '點卡片組牌型，一起施放')
            : `<b>${p.name}${p.mult > 1 ? ` ×${p.mult}` : ''}</b>　⚔${p.atk}　🛡${p.blk}${cards.length === 1 ? `<small>${form(cards[0])[0]}：${describe(cards[0])}</small>` : ''}`;
        return `${topBar()}<section class="fight">
        <div class="enemy">
            <div class="intent">${fight.busy && e.hp > 0 ? '…' : `下一步：${intent}`}</div>
            <div class="sprite${e.hp <= 0 ? ' gone' : ''}">${ART(e.id)}</div>
            <div class="ename">${d.name}${e.str ? `　力量+${e.str}` : ''}${e.weak ? `　虛弱${e.weak}` : ''}${e.vul ? `　易傷${e.vul}` : ''}</div>
            ${hpBar(e.hp, e.max, e.block)}
        </div>
        <div class="preview${p && p.mult > 1 ? ' on' : ''}">${info}</div>
        <div class="me">
            <span class="face">${ART('girl')}</span>
            <div class="stats">${hpBar(run.hp, run.max, fight.block)}<div class="energy">星力 ${'<i class="on"></i>'.repeat(fight.energy)}${'<i></i>'.repeat(3 - fight.energy)}${fight.str ? `<em>增傷+${fight.str}</em>` : ''}</div></div>
            ${charmRow()}
        </div>
        <div class="hand n${fight.hand.length}">${fight.hand.map((c, i) => cardHTML(c, `data-act="sel" data-k="${i}" aria-pressed="${sel.includes(i)}"`)).join('')}</div>
        <div class="actions">
            <button data-act="redraw" ${!sel.length || !fight.redraws || fight.busy ? 'disabled' : ''}>換牌 ${fight.redraws}</button>
            <button class="big" data-act="cast" ${!p || p.cost > fight.energy || fight.busy ? 'disabled' : ''}>${p && p.cost > fight.energy ? '星力不足' : `施放${p ? `（${p.cost}）` : ''}`}</button>
            <button data-act="end" ${fight.busy ? 'disabled' : ''}>結束回合</button>
        </div></section>`;
    },

    reward: () => `${topBar()}<section class="panel">
        <h2>勝利！</h2><p>星幣 +${run.reward.gold}${run.reward.charm ? `<br>得到星飾「${CHARMS[run.reward.charm].name}」：${CHARMS[run.reward.charm].text}` : ''}</p>
        <p>挑一張卡加入牌組</p>
        <div class="choices">${run.reward.cards.map(id => `<div>${cardHTML({ id }, `data-act="take" data-k="${id}"`)}<small>${describe({ id })}</small></div>`).join('')}</div>
        <button data-act="done">不拿，繼續</button></section>`,

    shop: () => `${topBar()}<section class="panel">
        <h2>星幣商店</h2>
        <div class="goods">${run.shop.map((g, i) => g.sold ? '<div class="sold">已售出</div>' : `<button class="good" data-act="buy" data-k="${i}" ${run.gold < g.price ? 'disabled' : ''}>
            <span class="pic">${ART(g.id ? form({ id: g.id })[1] : CHARMS[g.charm].art)}</span>
            <span><b>${g.id ? CARDS[g.id].name : CHARMS[g.charm].name}</b><small>${g.id ? `${ELEMENTS[CARDS[g.id].el].name}・星力${CARDS[g.id].cost}・${describe({ id: g.id })}` : CHARMS[g.charm].text}</small></span>
            <em>✦${g.price}</em></button>`).join('')}</div>
        <button data-act="leave">離開商店</button></section>`,

    forge: () => {
        const list = run.deck.map((c, i) => ({ c, i }));
        return `${topBar()}<section class="panel"><h2>工坊</h2>
        ${!run.forge ? `<p>選一件事</p><button class="big" data-act="fmode" data-k="up">強化一張牌（本局 +1 級）</button><button class="big" data-act="fmode" data-k="cut" ${run.deck.length <= 6 ? 'disabled' : ''}>移除一張牌</button><button data-act="leave">離開</button>`
        : `<p>${run.forge === 'up' ? '要強化哪一張？' : '要移除哪一張？'}</p>
            <div class="grid">${list.map(({ c, i }) => cardHTML(c, `data-act="forge" data-k="${i}" ${run.forge === 'up' && cardLevel(c) >= 2 ? 'disabled' : ''}`)).join('')}</div>
            <button data-act="fmode" data-k="">返回</button>`}</section>`;
    },

    rest: () => `${topBar()}<section class="panel"><div class="scene">${ART('evRest')}</div><h2>溫室</h2><p>花香讓人放鬆下來。</p>
        <button class="big" data-act="heal">休息（回復 20）</button>
        <button class="big" data-act="water">替植物澆水（植物卡熟練 +2）</button></section>`,

    mystery: () => { const m = MYSTERY[run.mystery]; return `${topBar()}<section class="panel"><div class="scene">${ART(m.art)}</div><h2>${m.title}</h2><p>${m.text}</p>
        ${m.options.map((o, i) => `<button class="big" data-act="option" data-k="${i}" ${o[2]?.() === false ? 'disabled' : ''}>${o[0]}</button>`).join('')}</section>`; },

    win: () => `<section class="panel end"><div class="scene">${ART('girl')}</div><h2>過關！</h2><p>蝕星獸散成了滿天星光。<br>卡片的熟練度會保留到下一局。</p>
        <button class="big" data-act="dex">看圖鑑</button><button data-act="home">回首頁</button></section>`,
    lose: () => `<section class="panel end"><div class="scene">${ART('girl')}</div><h2>「沒關係，再一次！」</h2><p>這局結束了，但卡片的熟練度都留著。</p>
        <button class="big" data-act="new">再挑戰</button><button data-act="home">回首頁</button></section>`,
};

function modalHTML() {
    if (!modal) return '';
    let body = '';
    if (modal === 'help') body = `<h2>玩法</h2><ul>
        <li>每一步從三張事件牌挑一張，第 9 步打首領。</li>
        <li>每回合 3 點星力，抽 5 張。點選多張後按「施放」一起打出。</li>
        <li>牌型加倍傷害和防禦：雙星（兩張同屬性）×1.4、星座（三種屬性）×1.7、三連星 ×2、滿天星（四張同屬性）×3。</li>
        <li>每回合可「換牌」一次，丟掉選的牌再抽。</li>
        <li>敵人上方寫著牠下一步要做什麼。</li>
        <li>每出一次牌，那種卡的熟練 +1。熟練 15 升 Lv2、45 升 Lv3（星蛋是 5 和 15），永久保留。</li></ul>`;
    else if (modal === 'dex') body = `<h2>卡片圖鑑</h2><div class="grid">${Object.keys(CARDS).map(id => dex[id]
        ? `<div>${cardHTML({ id }, 'tabindex="-1"')}<small>熟練 ${dex[id].xp}${level(id) < 2 ? `/${need(id)[level(id) + 1]}` : '（滿級）'}</small></div>`
        : '<div><div class="card unknown">？</div><small>還沒遇到</small></div>').join('')}</div>`;
    else if (modal === 'deck') body = `<h2>本局牌組</h2><div class="grid">${run.deck.map(c => `<div>${cardHTML(c, 'tabindex="-1"')}<small>${describe(c)}</small></div>`).join('')}</div><button data-act="home">放棄這局，回首頁</button>`;
    else if (CHARMS[modal]) body = `<h2>${CHARMS[modal].name}</h2><p>${CHARMS[modal].text}</p>`;
    return `<div class="modal"><div class="box">${body}<button class="big" data-act="close">關閉</button></div></div>`;
}

let screen = 'home';
function render(name = screen) {
    screen = name;
    const scroll = app.querySelector('.box')?.scrollTop || 0;
    app.innerHTML = screens[name]() + modalHTML();
    if (scroll) { const b = app.querySelector('.box'); if (b) b.scrollTop = scroll; }
}

const actions = {
    new: newRun,
    home: () => { modal = ''; fight = null; render('home'); },
    dex: () => { modal = 'dex'; render(); },
    help: () => { modal = 'help'; render(); },
    deck: () => { modal = 'deck'; render(); },
    charm: k => { modal = k; render(); },
    close: () => { modal = ''; render(); },
    enter,
    sel: k => {
        if (fight.busy) return;
        const i = +k;
        sel = sel.includes(i) ? sel.filter(x => x !== i) : [...sel, i];
        fight.msg = '';
        render();
    },
    cast, redraw, end: endTurn,
    take: id => { gain(id); nextStep(); },
    done: () => nextStep(),
    buy: k => {
        const g = run.shop[+k];
        if (g.sold || run.gold < g.price) return;
        run.gold -= g.price; g.sold = true;
        if (g.id) gain(g.id); else run.charms.push(g.charm);
        render();
    },
    leave: done,
    fmode: k => { run.forge = k; render(); },
    forge: k => {
        if (run.forge === 'up') run.deck[+k].up = true; else run.deck.splice(+k, 1);
        done();
    },
    heal: () => { run.hp = Math.min(run.max, run.hp + 20); done(); },
    water: () => { Object.keys(CARDS).filter(id => CARDS[id].el === 'leaf' && run.deck.some(c => c.id === id)).forEach(id => { entry(id).xp += 2; }); saveDex(); done(); },
    option: k => { MYSTERY[run.mystery].options[+k][1](); done(); },
};

app.addEventListener('click', ev => {
    const b = ev.target.closest('[data-act]');
    if (b && !b.disabled) actions[b.dataset.act](b.dataset.k);
});

render('home');
})();
