// 讓機器人依序打四位，量出傷害，用來決定每關魔王血量：node tools/guild-balance.js
// 機器人照著遊戲的方式一位一位錄：先坦克，再弓手、補師、刺客，後面的看得到前面的自己。
const fs = require('fs'), path = require('path');
const load = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
global.window = {}; global.Image = class {};
new Function(load('art.js'))();
global.Art = global.window.Art;
const Guild = new Function(load('guild.js').replace("typeof Arcade !== 'undefined'", 'false') + ';return Guild;')();
const { BX, BY, BODY, AREA } = Guild;

// 想站的位置：依角色決定；有危險就往最近的安全點走。react = 反應要幾格，sloppy = 手抖
function want(s, i, react, random, sloppy) {
    const h = s.heroes[i], face = s.boss.face, tank = s.heroes[0];
    let p;
    if (i === 0) p = { x: BX, y: BY + BODY + 18 };
    if (i === 1) p = { x: 70, y: 400 };
    if (i === 2) p = { x: BX - 74, y: BY + 78 };
    if (i === 3) p = { x: BX + Math.cos(face + Math.PI) * (BODY + 18), y: BY + Math.sin(face + Math.PI) * (BODY + 18) };
    const seen = s.dangers.filter(d => s.tick - d.born >= react);
    const bad = q => seen.some(d => Guild.covers(d, q));
    if (bad(h) || bad(p)) {
        if (!bad(h) && i !== 3) return { x: h.x, y: h.y };
        let best = null;
        for (let k = 0; k < 24; k++) for (const r of [20, 45, 75, 110, 150]) {
            const q = { x: Art.clamp(h.x + Math.cos(k * Math.PI / 12) * r, AREA.x1, AREA.x2), y: Art.clamp(h.y + Math.sin(k * Math.PI / 12) * r, AREA.y1, AREA.y2) };
            if (Math.hypot(q.x - BX, q.y - BY) < BODY + 10 || bad(q)) continue;
            if (!best || r < best.r) best = { ...q, r };
        }
        return best || h;
    }
    if (Math.hypot(h.x - p.x, h.y - p.y) < 6 + sloppy) return { x: h.x, y: h.y };      // 站定就不亂動，弓手才射得出來
    return { x: p.x + (random() - 0.5) * sloppy, y: p.y + (random() - 0.5) * sloppy };
}
function play(conf, react, sloppy, seed, idle) {
    const random = Art.rng(seed), tracks = [];
    let s;
    for (let role = 0; role < 4; role++) {
        s = Guild.create(conf, [0, 1, 2, 3].slice(0, role + 1));
        const track = []; let goal = null;
        for (let t = 0; t < Guild.TICKS; t++) {
            if (t % 12 === 0) goal = idle ? { x: s.heroes[role].x, y: s.heroes[role].y } : want(s, role, react, random, sloppy);
            track.push(goal);
            Guild.step(s, [0, 1, 2, 3].map(i => i === role ? goal : tracks[i]?.[t]));
        }
        tracks.push(track);
    }
    // 重播一次，確認結果一模一樣
    const again = Guild.create(conf, [0, 1, 2, 3]);
    for (let t = 0; t < Guild.TICKS; t++) Guild.step(again, tracks.map(k => k[t]));
    if (JSON.stringify(again.heroes) !== JSON.stringify(s.heroes) || again.boss.hp !== s.boss.hp) throw new Error('重播結果不同');
    return { total: s.heroes.reduce((a, h) => a + h.damage, 0), each: s.heroes.map(h => Math.round(h.damage)), healed: Math.round(s.heroes[2].healed), up: s.heroes.map(h => h.hp > 0 ? 1 : 0).join('') };
}
module.exports = { Guild, play };
if (require.main === module) {
    const table = [];
    for (let level = 1; level <= 20; level++) {
        const conf = { ...Guild.setup(Math.min(level, 20)), hp: 1e9 };
        const runs = (react, sloppy) => Array.from({ length: 30 }, (_, k) => play(conf, react, sloppy, k * 17 + level)).sort((a, b) => a.total - b.total);
        const trio = Math.max(...runs(14, 6).map(x => x.each[0] + x.each[1]));
        const good = runs(14, 6), slow = runs(34, 26), still = play(conf, 0, 0, 1, true), stand = play(conf, 1e9, 0, 1);
        const mid = a => a[a.length >> 1], hp = Math.round(mid(good).total * Math.min(0.92, 0.6 + level * 0.025) / 10) * 10;
        table.push(hp);
        const rate = a => Math.round(a.filter(x => x.total >= hp).length / a.length * 100);
        console.log(`第 ${level} 關 血 ${hp}｜熟練 ${Math.round(mid(good).total)} [${mid(good).each}] 補 ${mid(good).healed} 存活 ${mid(good).up} 過 ${rate(good)}% 沒刺客最多 ${trio}｜手慢 ${Math.round(mid(slow).total)} [${mid(slow).each}] 存活 ${mid(slow).up} 過 ${rate(slow)}%｜站好但不閃 ${Math.round(stand.total)} ${stand.up}｜不動 ${Math.round(still.total)} ${still.up}`);
    }
    console.log(`const HP = [${table.join(', ')}];`);
}
