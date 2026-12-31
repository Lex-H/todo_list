// 從網頁版的 i18n.js 產生 assets/i18n.json，讓兩邊共用同一份翻譯。
// 用法：node tool/extract_i18n.js（在 flutter_app 底下執行）
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, '..', 'i18n.js'), 'utf8');
const literal = name => {
    const start = source.indexOf(`const ${name} = `) + `const ${name} = `.length;
    const open = source[start];
    const end = source.indexOf(open === '[' ? '\n    ];' : '\n    };', start);
    const inline = source.indexOf('];', start);
    const stop = name === 'ORDER' ? inline + 1 : end + 6;
    return new Function(`return ${source.slice(start, stop)}`)();
};
const extra = require('./i18n_extra.js');
const table = { ...literal('TABLE'), ...extra };
const order = literal('ORDER');
for (const [key, row] of Object.entries(table)) {
    if (row.length !== order.length) throw new Error(`翻譯數量不對：${key}`);
}
fs.writeFileSync(path.join(root, 'assets', 'i18n.json'), JSON.stringify({ order, table }));
console.log(`${Object.keys(table).length} 筆翻譯`);
