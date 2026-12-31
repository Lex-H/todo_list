// 模擬大量對局，看目標分數合不合理：node tools/orbit-balance.js [局數]
// 三種玩家：亂放、只看這回合分數、多想兩回合。
const fs = require('fs'), path = require('path');
const Orbit = new Function(fs.readFileSync(path.join(__dirname, '..', 'orbit.js'), 'utf8').replace("typeof Arcade !== 'undefined'", 'false') + ';return Orbit;')();
const copy = ring => ring.map(c => c && { ...c });
const GAMES = Number(process.argv[2]) || 300;
function best(ring, round, conf, offer, depth) {
    let top = { v: -1 };
    for (const type of offer) for (let i = 0; i < Orbit.SLOTS; i++) {
        if (conf.blocked.includes(i)) continue;
        const r = copy(ring); r[i] = Orbit.make(type, round);
        let v = Orbit.run(r, round, Orbit.dirOf(conf, round), conf.blocked);
        const miss = v < conf.targets[round];
        for (let k = 1; k <= depth && round + k < Orbit.ROUNDS; k++) v += Orbit.run(r, round + k, Orbit.dirOf(conf, round + k), conf.blocked);
        if (miss) v /= 1000;
        if (v > top.v) top = { v, type, i };
    }
    return top;
}
for (const level of [1, 2, 3, 4, 6, 8, 11]) {
    const conf = Orbit.setup(level), out = [];
    for (const [who, depth, n] of [['亂放', -1, GAMES], ['只看眼前', 0, GAMES], ['會想以後', 2, GAMES]]) {
        let wins = 0; const scores = Array.from({ length: 8 }, () => []), died = Array(8).fill(0);
        for (let g = 0; g < n; g++) {
            const ring = Array(8).fill(null); let alive = true;
            for (let round = 0; round < 8; round++) {
                const offer = Orbit.draw(Math.random, round === 0);
                let pick;
                if (depth < 0) { let i; do i = Math.floor(Math.random() * 8); while (conf.blocked.includes(i) || (ring[i] && ring.some((c, j) => !c && !conf.blocked.includes(j)))); pick = { type: offer[0], i }; }
                else pick = best(ring, round, conf, offer, depth);
                ring[pick.i] = Orbit.make(pick.type, round);
                const v = Orbit.run(ring, round, Orbit.dirOf(conf, round), conf.blocked);
                scores[round].push(v);
                if (alive && v < conf.targets[round]) { alive = false; died[round]++; }
            }
            if (alive) wins++;
        }
        const med = scores.map(a => a.sort((x, y) => x - y)[a.length >> 1]), low = scores.map(a => a[Math.floor(a.length * .1)]);
        out.push(`  ${who} 過關 ${(wins / n * 100).toFixed(0)}%  中位 ${med.join(' ')}  低一成 ${low.join(' ')}  死在 ${died.join(' ')}`);
    }
    console.log(`第 ${level} 關 目標 ${conf.targets.join(' ')}\n${out.join('\n')}`);
}
