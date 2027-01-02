// 在真的瀏覽器裡操作一遍。需要 Playwright；沒有安裝時略過。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { serve, openApp } = require('./harness.js');

let chromium;
try { ({ chromium } = require('playwright')); } catch { /* 下面會略過 */ }

const ROOT = path.join(__dirname, '../..');
const TODOS = 'users/amy/todos/';
const cloudOf = page => page.evaluate(() => JSON.parse(localStorage.getItem('__cloud') || '{}'));
const rows = page => page.locator('#desktop-ui .todo-item .item-text').allTextContents();

test('瀏覽器', { skip: !chromium && '沒有安裝 Playwright' }, async t => {
    const server = await serve(ROOT);
    const browser = await chromium.launch();
    t.after(async () => { await browser.close(); server.close(); });
    const check = (name, options, run) => t.test(name, async () => {
        const { page, context, errors } = await openApp(browser, server.url, { uid: 'amy', ...options });
        page.setDefaultTimeout(5000);
        page.on('dialog', dialog => dialog.accept());
        await run(page);
        assert.deepEqual(errors, []);
        await context.close();
    });
    const add = async (page, text) => { await page.fill('#desktop-todo-input', text); await page.keyboard.press('Enter'); };

    await check('新增、完成、刪除、復原都會同步到雲端', {}, async page => {
        await add(page, '買牛奶');
        await page.waitForTimeout(700);
        let [item] = Object.entries(await cloudOf(page)).filter(([key]) => key.startsWith(TODOS)).map(([, value]) => value)
            .filter(value => value.summary === '買牛奶');
        assert.equal(item.completed, false);
        const row = page.locator(`#desktop-ui [data-id="${item.id}"]`);
        await row.locator('.check-box').click();
        await page.waitForTimeout(700);
        assert.equal((await cloudOf(page))[TODOS + item.id].completed, true);
        await row.locator('.delete-action').click();
        await page.waitForTimeout(1000);
        assert.equal((await cloudOf(page))[TODOS + item.id], undefined);
        await page.click('#pc-nav [data-undo]');
        await page.waitForTimeout(700);
        assert.equal((await cloudOf(page))[TODOS + item.id].summary, '買牛奶');
    });

    await check('別台裝置的修改會出現；登出後看不到，換帳號也不會混在一起', {}, async page => {
        await add(page, '只屬於 amy');
        await page.waitForTimeout(700);
        await page.evaluate(key => firebase.firestore().collection('users').doc('amy').collection('todos').doc('x')
            .set({ id: 'x', summary: '別台新增的', changedAt: { all: key } }), '2027-01-02T02:00:00Z');
        await page.waitForTimeout(300);
        assert.ok((await rows(page)).includes('別台新增的'));
        await page.evaluate(() => StarwishFirebase.signOut());
        await page.waitForTimeout(300);
        assert.deepEqual(await rows(page), []);
        await page.evaluate(() => StarwishFirebase.signInWithEmail('bob@example.com', 'x'));
        await page.waitForTimeout(700);
        assert.ok(!(await rows(page)).includes('只屬於 amy'));
        assert.ok(!Object.entries(await cloudOf(page)).some(([key, value]) => key.startsWith('users/bob/todos/') && value.summary === '只屬於 amy'));
    });

    await check('有時間的待辦會排進提醒；只有日期的在前一晚提醒', { now: '2027-01-02T10:00:00+08:00' }, async page => {
        const at = await page.evaluate(() => {
            const todo = extra => ({ id: '1', summary: '看牙醫', completed: false, ...extra });
            const withAlarm = item => ({ ...item, valarm: StarwishReminders.defaultAlarms(item) });
            return [{ dtstart: '2027-01-03T15:00' }, { due: '2027-01-04' }]
                .map(extra => StarwishReminders.schedule([withAlarm(todo(extra))])[0]?.at);
        });
        assert.deepEqual(at.map(time => new Date(time).toISOString()), ['2027-01-03T06:00:00.000Z', '2027-01-03T12:00:00.000Z']);
    });

    await check('每一頁都打得開，同時只開一頁', {}, async page => {
        for (const id of ['time', 'diary', 'coach', 'time']) {
            await page.click(`#pc-nav [data-page="${id}"]`);
            assert.deepEqual(await page.evaluate(() => [...document.body.classList].filter(name => name.startsWith('page-'))), [`page-${id}`]);
        }
        for (const view of ['plans', 'calendar', 'labels', 'inbox']) {
            await page.click(`#pc-nav [data-view="${view}"]`);
            assert.ok(await page.evaluate(() => !document.body.className.includes('page-')));
            assert.equal(await page.locator('#pc-nav .pc-nav-active').getAttribute('data-view'), view);
        }
    });

    await check('只下載正在用的語言，切換後全部換掉', { lang: 'en' }, async page => {
        const files = () => page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name).filter(n => n.includes('/i18n/')).map(n => n.split('/').pop()));
        const today = page.locator('#pc-nav [data-view="today"] .pc-nav-text');
        assert.equal(await today.textContent(), 'Today');
        assert.deepEqual(await files(), ['en.js']);
        await page.evaluate(() => I18N.setLang('ja'));
        await page.waitForFunction(() => document.documentElement.lang === 'ja');
        assert.equal(await today.textContent(), '今日');
        assert.equal(await page.locator('#pc-nav [data-page="diary"] .pc-nav-text').textContent(), '日記');
        await page.evaluate(() => I18N.setLang('zh-TW'));
        assert.equal(await today.textContent(), '今天');
    });
});
