// 產生「流星築牆」的關卡種子：隨機排關，亂射大量三連發，留下過得了、而且難度剛好的關卡。
// 用法：node tools/meteor-levels.js（結果直接寫回 meteor.js）
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '..');
const box = { Math, console };
vm.createContext(box);
const art = fs.readFileSync(path.join(dir, 'art.js'), 'utf8').replace('window.Art =', 'var Art =').replace(/for \(const who of[^\n]*\n/, '\n');
const file = path.join(dir, 'meteor.js');
const source = fs.readFileSync(file, 'utf8');
vm.runInContext(art + '\n' + source.replace('const MeteorSim', 'var MeteorSim').replace('const METEOR_LEVELS', 'var METEOR_LEVELS'), box);
const { MeteorSim: S, Art } = box;
function rate(seed, tier, tries) {
    const r = Art.rng(seed + 99), first = S.build(seed, tier);
    let wins = 0, oneTwo = 0;
    for (let i = 0; i < tries; i++) {
        let state = first;
        while (state.shots && state.monsters.length) state = S.after(state, S.fly(state, -0.1 - r() * (Math.PI - 0.2)));
        if (!state.monsters.length) { wins++; if (state.shots) oneTwo++; }
    }
    return { p: wins / tries, quick: oneTwo / tries };
}
const out = [];
let seed = 1;
for (let level = 1; level <= 30; level++) {
    const tier = level - 1;
    const goal = 0.22 * 0.86 ** (level - 1) + 0.002;       // 亂射也會過的機率，越後面越低
    for (;; seed++) {
        const quick = rate(seed, tier, 300);
        if (quick.p > goal * 2.2 || (goal > 0.02 && quick.p < goal * 0.4)) continue;
        const full = rate(seed, tier, 4000);
        if (full.p > goal * 1.5 || full.p < goal * 0.5) continue;
        out.push([seed, tier]);
        const s = S.build(seed, tier);
        console.log(level, 'seed', seed, 'p', full.p.toFixed(4), '怪', s.monsters.length, '石', s.blocks.length);
        seed++;
        break;
    }
}
fs.writeFileSync(file, source.replace(/const METEOR_LEVELS = \[.*?\];/s, `const METEOR_LEVELS = [${out.map(([a, b]) => `[${a}, ${b}]`).join(', ')}];`));
