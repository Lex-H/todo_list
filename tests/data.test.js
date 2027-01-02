// 待辦的同步規則與日期歸類
const test = require('node:test');
const assert = require('node:assert/strict');
const { StarwishSchema: Schema } = require('../js/core/data.js');
const { StarwishDates: Dates } = require('../js/core/dates.js');

const clean = item => { const { changedAt, ...rest } = item; return rest; };
const snapshot = items => new Map(items.map(item => [item.id, Schema.stable(item)]));

test('只記錄改過的欄位、新增與刪除', () => {
    const saved = snapshot([{ id: 'a', summary: '舊' }, { id: 'b', summary: '刪掉' }]);
    const pending = Schema.recordChanges({}, saved, [{ id: 'a', summary: '新' }, { id: 'c', summary: '新增' }]);
    assert.deepEqual(pending.a.fields, ['summary']);
    assert.equal(pending.b.del, true);
    assert.equal(pending.c.fields, null);
});

test('兩台裝置改同一筆的不同欄位，兩邊都保留', () => {
    const cloud = [{ id: 'a', summary: '雲端改名', completed: false, changedAt: { all: '2027-01-01', summary: '2027-01-03' } }];
    const pending = { a: { at: '2027-01-02', rev: '1', fields: ['completed'] } };
    const [item] = Schema.applyPending(cloud, [{ id: 'a', summary: '舊名', completed: true }], pending, clean);
    assert.deepEqual(item, { id: 'a', summary: '雲端改名', completed: true });
});

test('同一個欄位以較新的修改為準', () => {
    const cloud = [{ id: 'a', summary: '雲端較新', changedAt: { all: '2027-01-01', summary: '2027-01-03' } }];
    const pending = { a: { at: '2027-01-02', rev: '1', fields: ['summary'] } };
    const [item] = Schema.applyPending(cloud, [{ id: 'a', summary: '本機較舊' }], pending, clean);
    assert.equal(item.summary, '雲端較新');
    assert.deepEqual(pending, {});
});

test('移動一筆時只改那一筆的 order', () => {
    const items = Schema.assignOrder([{ id: 'b', order: 2048 }, { id: 'a', order: 1024 }, { id: 'c', order: 3072 }]);
    assert.ok(items[0].order < items[1].order && items[1].order < items[2].order);
    assert.equal(items.filter((item, i) => item.order === [2048, 1024, 3072][i]).length, 2);
});

test('有日期的待辦依日期歸類，沒有日期的用手動選的分類', () => {
    const today = '2027-01-06'; // 星期三
    const bucket = todo => Dates.bucketOf({ id: '1', ...todo }, today);
    assert.equal(bucket({ timeBucket: 'month' }), 'month');
    assert.equal(bucket({ due: '2027-01-06' }), 'today');
    assert.equal(bucket({ due: '2027-01-02' }), 'today'); // 過期還沒做完
    assert.equal(bucket({ due: '2027-01-10' }), 'week');  // 星期日是這週最後一天
    assert.equal(bucket({ due: '2027-01-11' }), 'month');
    assert.equal(bucket({ due: '2027-02-01' }), 'other');
    assert.equal(bucket({ dtstart: '2027-01-05T09:00', dtend: '2027-01-07T09:00' }), 'today'); // 跨好幾天
});

test('跨月、跨年的日期計算', () => {
    assert.equal(Dates.addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(Dates.weekStart('2027-01-03'), '2026-12-28');
    assert.equal(Dates.daysBetween('2026-12-31', '2027-01-02'), 2);
});
