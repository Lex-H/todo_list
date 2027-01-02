'use strict';
const ELEMENTS = {
    star: { name: '星', icon: '★' },
    leaf: { name: '植', icon: '❀' },
    potion: { name: '藥', icon: '♦' },
    beast: { name: '獸', icon: '♥' },
};

// v: 各等級數值（Lv1 / Lv2 / Lv3）。forms: 各等級的名字與插畫（養成後變樣子）。
const CARDS = {
    stardust: { name: '星屑', el: 'star', cost: 1, atk: [6, 8, 10] },
    meteor: { name: '流星雨', el: 'star', cost: 2, atk: [14, 17, 21] },
    wish: { name: '許願星', el: 'star', cost: 1, atk: [5, 7, 9], draw: [1, 1, 2] },
    sprout: {
        name: '嫩芽盾', el: 'leaf', cost: 1, blk: [6, 8, 11], heal: [0, 0, 2],
        forms: [['嫩芽盾', 'sprout'], ['花苞盾', 'sprout'], ['盛開之盾', 'bloom']],
    },
    sunflower: { name: '向日葵', el: 'leaf', cost: 1, blk: [4, 5, 7], heal: [2, 3, 4] },
    rose: { name: '荊棘薔薇', el: 'leaf', cost: 1, atk: [4, 6, 8], blk: [4, 6, 8] },
    moonflower: { name: '月光花', el: 'leaf', cost: 2, blk: [14, 17, 21] },
    glimmer: { name: '微光藥水', el: 'potion', cost: 0, atk: [2, 3, 4], draw: [1, 1, 2] },
    courage: { name: '勇氣藥劑', el: 'potion', cost: 1, str: [2, 3, 4] },
    mist: { name: '迷霧藥水', el: 'potion', cost: 1, blk: [4, 5, 6], weak: [1, 2, 2] },
    flare: { name: '焰火藥水', el: 'potion', cost: 1, atk: [7, 9, 11], vul: [1, 2, 2] },
    egg: {
        name: '星蛋', el: 'beast', cost: 1, atk: [2, 8, 13], blk: [4, 4, 5],
        forms: [['星蛋', 'egg'], ['小星獸', 'cub'], ['星翼獸', 'dragon']],
        note: '出牌累積熟練就會孵化',
        xp: [0, 5, 15],
    },
    fox: { name: '星狐', el: 'beast', cost: 1, atk: [8, 10, 13] },
    whale: { name: '雲鯨', el: 'beast', cost: 2, atk: [8, 10, 13], blk: [10, 12, 15] },
    dragon: { name: '彗星龍', el: 'beast', cost: 3, atk: [26, 31, 37] },
    mochi: { name: '麻糬', el: 'beast', cost: 0, atk: [3, 4, 6], blk: [3, 4, 6], art: 'cat', partner: true },
    mochen: { name: '墨辰', el: 'star', cost: 2, atk: [16, 19, 23], blk: [5, 7, 9], art: 'boy', partner: true },
};

const STARTER = ['stardust', 'stardust', 'stardust', 'stardust', 'sprout', 'sprout', 'sprout', 'glimmer', 'mochi', 'egg'];

const CHARMS = {
    ribbon: { name: '櫻色蝴蝶結', text: '「雙星」牌型傷害再 +6', art: 'ribbon' },
    sakura: { name: '櫻花耳環', text: '每張植物牌防禦 +3', art: 'sakura' },
    paw: { name: '貓爪徽章', text: '每張星獸牌傷害 +3', art: 'paw' },
    grimoire: { name: '舊魔法書', text: '所有牌型倍率 +0.4', art: 'grimoire' },
    hourglass: { name: '星沙漏', text: '每回合多換牌 1 次', art: 'hourglass' },
    comet: { name: '流星瓶', text: '每回合第一次施放傷害 +5', art: 'comet' },
};

const ENEMIES = {
    slime: { name: '影子史萊姆', hp: 42, moves: [{ atk: 8 }, { atk: 6, blk: 6 }, { atk: 12 }] },
    bat: { name: '偷夢蝙蝠', hp: 38, moves: [{ atk: 3, hits: 3 }, { str: 2 }, { atk: 10 }] },
    golem: { name: '荊棘傀儡', hp: 64, moves: [{ blk: 10, str: 1 }, { atk: 14 }, { atk: 9, blk: 7 }] },
    spirit: { name: '迷途書靈（菁英）', hp: 95, moves: [{ atk: 13 }, { str: 3, blk: 10 }, { atk: 7, hits: 3 }] },
    eclipse: { name: '蝕星獸（首領）', hp: 220, moves: [{ atk: 14 }, { blk: 16, str: 2 }, { atk: 7, hits: 3 }, { atk: 28, charge: true }] },
};

const EVENTS = {
    fight: { name: '戰鬥', text: '打贏拿星幣和新卡', art: 'evFight' },
    elite: { name: '菁英', text: '較強，打贏拿星飾', art: 'evElite' },
    shop: { name: '星幣商店', text: '買卡片和星飾', art: 'evShop' },
    forge: { name: '工坊', text: '強化或移除一張牌', art: 'evForge' },
    rest: { name: '溫室', text: '回復生命', art: 'evRest' },
    mystery: { name: '奇遇', text: '不知道會遇到什麼', art: 'evMystery' },
};
const STEPS = 8; // 首領之前的步數
