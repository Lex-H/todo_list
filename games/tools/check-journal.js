// 檢查每一關在只用目標貼紙時解得出來：node tools/check-journal.js
const fs = require('fs'), path = require('path');
const Scrapbook = new Function(fs.readFileSync(path.join(__dirname, '..', 'journal.js'), 'utf8').replace("typeof Arcade !== 'undefined'", 'false') + ';return Scrapbook;')();
let bad = 0;
Scrapbook.GOALS.forEach((goal, n) => {
    const seen = new Set();
    const search = (board, turn) => {
        if (Scrapbook.done(board, goal)) return true;
        if (turn >= goal.turns) return false;
        const key = turn + board.join('|');
        if (seen.has(key) || seen.size > 300000) return false;
        seen.add(key);
        // 這一回合保證拿得到的貼紙；跳過不需要時貼在任何空格（視為隨便一張不反應的貼紙）
        const sticker = goal.need[turn % goal.need.length];
        for (let i = 0; i < 16; i++) {
            if (board[i]) continue;
            const b = board.slice();
            Scrapbook.place(b, i, sticker);
            if (search(b, turn + 1)) return true;
        }
        return false;
    };
    const ok = search(Array(16).fill(null), 0);
    if (!ok) bad++;
    console.log(n + 1, goal.text, ok ? 'ok' : '解不出來');
});
console.log(`${Scrapbook.GOALS.length} 關，${bad} 個解不出來`);
