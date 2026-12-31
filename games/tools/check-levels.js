// 檢查「口是心非」每個答案都能從原句刪字得到。用法：node tools/check-levels.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const box = {};
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'tsundere.js'), 'utf8').replace('const TSUNDERE_LEVELS', 'var TSUNDERE_LEVELS'), box);
let bad = 0;
box.TSUNDERE_LEVELS.forEach((level, n) => {
    for (const answer of [...level.ok, ...level.hidden, ...Object.keys(level.funny)]) {
        let k = 0;
        for (const ch of level.s) if (ch === answer[k]) k++;
        if (k !== answer.length) { bad++; console.log(`第 ${n + 1} 關做不出：${answer}`); }
    }
});
console.log(`${box.TSUNDERE_LEVELS.length} 關，${bad} 個做不出的答案`);
process.exit(bad ? 1 : 0);
