// 檔案有沒有漏接：index.html 的引用、每個語言的翻譯
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const list = (dir, ext) => fs.readdirSync(path.join(ROOT, dir), { recursive: true })
    .map(file => `${dir}/${file}`.replaceAll('\\', '/')).filter(file => file.endsWith(ext));

test('index.html 引用的檔案都存在，js/ 和 css/ 的檔案都有引用', () => {
    const used = [...html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^":]+\.(?:js|css))"/g)].map(match => match[1]);
    used.forEach(file => assert.ok(fs.existsSync(path.join(ROOT, file)), `找不到 ${file}`));
    assert.equal(new Set(used).size, used.length, '有檔案重複引用');
    [...list('js', '.js'), ...list('css', '.css')].forEach(file => assert.ok(used.includes(file), `index.html 沒有引用 ${file}`));
});

const languages = {};
global.I18N = { load: (code, common, scoped) => { languages[code] = { common, ...scoped }; } };
list('i18n', '.js').forEach(file => require(path.join(ROOT, file)));

test('每個語言都有同樣的文字，而且保留 {參數}', () => {
    const params = text => (text.match(/\{\w+\}/g) || []).sort().join();
    assert.equal(Object.keys(languages).length, 12);
    for (const [code, tables] of Object.entries(languages)) {
        for (const [name, table] of Object.entries(languages.en)) {
            assert.deepEqual(Object.keys(table).filter(key => !(key in tables[name])), [], `${code} 缺少翻譯`);
            assert.deepEqual(Object.keys(tables[name]).filter(key => !(key in table)), [], `en 缺少翻譯（${code} 有）`);
        }
        for (const table of Object.values(tables)) {
            for (const [key, text] of Object.entries(table)) assert.equal(params(text), params(key), `${code}：${key}`);
        }
    }
});

test('程式裡 t(\'…\') 用到的文字都有翻譯', () => {
    const missing = [];
    list('js', '.js').filter(file => file !== 'js/app/admin.js').forEach(file => { // 管理員模式只有開發者會看到，不翻譯
        const source = fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/^\s*\/\/.*$/gm, '');
        for (const [, name, key] of source.matchAll(/(?<![\w.])(tx?)\('((?:[^'\\\n]|\\.)+)'/g)) {
            const table = languages.en[name === 'tx' ? 'time' : 'common'];
            if (/[\u4e00-\u9fff]/.test(key) && !(key in table)) missing.push(`${file}：${key}`);
        }
    });
    assert.deepEqual(missing, []);
});
