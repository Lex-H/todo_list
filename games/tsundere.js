// === 口是心非 ===
// 角色說了一句嘴硬的話，擦掉多餘的字，剩下的字照順序就是真心話。
// ok：過關答案；hidden：隱藏版心聲（也過關，另外收集）；funny：刪成這樣時的專屬回應。比對時不看標點。
const TSUNDERE_LEVELS = [
    { who: 'boy', s: '我才沒有在等你。', ok: ['我在等你'], hidden: [], reply: '……被發現了。下次早點回來。', funny: { 我沒有在等你: '這句跟原話有什麼不同。', 我才沒有等你: '嘴硬得更徹底了嗎。', 沒有你: '……那我走了。' } },
    { who: 'girl', s: '人家今天一點都不想你啦！', ok: ['人家今天想你'], hidden: ['人家想你'], reply: '嘿嘿，你聽到了喔？', funny: { 今天不想你: '嗚，你刪成什麼了啦！', 一點都不想: '過分！' } },
    { who: 'cat', s: '這條魚才不是我偷吃的喵。', ok: ['這條魚是我偷吃的喵'], hidden: ['魚是我吃的喵'], reply: '招了喵。很好吃喵。', funny: { 魚才不是我喵: '對，本喵是本喵喵。', 這條魚不是我喵: '當然不是，魚是魚喵。' } },
    { who: 'girl', s: '這個蛋糕不是特別做給你的，剩下的才給別人。', ok: ['這個蛋糕是特別做給你的'], hidden: ['蛋糕特別給你'], reply: '對啦，做了三次才成功的……快吃！', funny: { 這個蛋糕不給你: '那我自己吃掉喔！哼。' } },
    { who: 'boy', s: '你做的便當也沒有多好吃啦，我只是勉強吃完兩盒。', ok: ['你做的便當好吃我吃完兩盒'], hidden: ['你做的便當好吃'], reply: '……明天也要。', funny: { 便當沒有啦: '就是因為好吃才沒有了。' } },
    { who: 'cat', s: '本喵一點也不喜歡被你摸頭。', ok: ['本喵喜歡被你摸頭'], hidden: ['本喵喜歡你'], reply: '呼嚕呼嚕……不准停喵。', funny: { 本喵不喜歡你: '那本喵把爪子收回來……喵嗚。', 一點頭: '點頭喵。然後呢？' } },
    { who: 'girl', s: '我沒有很擔心你，只是每隔五分鐘看一次手機。', ok: ['我很擔心你'], hidden: ['我很擔心你每分鐘看手機'], reply: '下次要回我訊息啦！', funny: { 我很擔心手機: '手機是也要擔心啦，但不是重點！', 我沒有手機: '咦，那我剛剛在看什麼？' } },
    { who: 'boy', s: '誰會特地為了你熬夜，我是剛好睡不著。', ok: ['特地為了你熬夜'], hidden: ['為你熬夜'], reply: '知道就好。快去睡。', funny: { 誰會熬夜: '很多人。但我只說我自己。', 我睡: '好，晚安。……你真的要我睡？' } },
    { who: 'cat', s: '罐罐什麼的本喵才沒有很在意喵。', ok: ['罐罐本喵很在意喵'], hidden: ['本喵很在意喵'], reply: '那就開罐喵！現在！', funny: { 什麼本喵沒有: '沒有罐罐的世界不存在喵。' } },
    { who: 'girl', s: '被你稱讚我才不會開心得睡不著呢。', ok: ['被你稱讚我會開心得睡不著'], hidden: ['你稱讚我開心'], reply: '今晚又要失眠了啦……', funny: { 被你稱讚我會睡著: '你的稱讚很助眠……才怪！', 我不開心: '不是啦！刪錯了！' } },
    { who: 'boy', s: '別誤會，我送你回家不是因為想多陪你一下。', ok: ['我送你回家是因為想多陪你'], hidden: ['我想陪你'], reply: '走慢一點。', funny: { 別回家: '……你這是在留我？' } },
    { who: 'cat', s: '本喵才不是在等你開門，只是剛好躺在門口三小時。', ok: ['本喵是在等你開門'], hidden: ['本喵等你三小時'], reply: '腿都躺麻了喵。抱。', funny: { 本喵躺三小時: '那是正常行程喵。', 本喵是門: '……喵？' } },
    { who: 'girl', s: '天氣好不好跟我想約你出門完全沒有關係。', ok: ['我想約你出門'], hidden: ['好想約你'], reply: '那就說定了，不准放我鴿子！', funny: { 天氣不好: '現在是聊天氣的時候嗎！', 我想出門: '自己出門？那我呢？' } },
    { who: 'boy', s: '你的事我一件都懶得記，除了生日、口味和討厭的東西。', ok: ['你的事我都記', '你的事我一件都記', '你的事我記'], hidden: ['我記口味'], reply: '這種事，不用記也忘不掉。', funny: { 懶得記: '嗯，懶得記。所以直接背起來了。' } },
    { who: 'girl', s: '跟你聊天沒有很有趣，我只是忘了時間。', ok: ['跟你聊天很有趣'], hidden: ['跟你忘了時間'], reply: '咦，已經這麼晚了？再聊五分鐘就好。', funny: { 跟你聊天沒趣: '太過分了吧！' } },
    { who: 'cat', s: '晚上一起睡覺這種事，本喵死都不要喵。', ok: ['晚上一起睡覺本喵要喵'], hidden: ['一起睡喵'], reply: '本喵睡中間喵。', funny: { 本喵死喵: '呸呸呸，本喵有九條命喵！', 本喵不要喵: '那本喵去睡你的枕頭。' } },
    { who: 'boy', s: '你累不累都不關我的事，但熱水我已經放好了。', ok: ['你累不累都關我的事'], hidden: ['熱水放好了'], reply: '去泡一下。我等你。', funny: { 你不關我的事: '……手滑了吧。' } },
    { who: 'girl', s: '我才不想聽你說晚安呢，說完你就要走了。', ok: ['我想聽你說晚安'], hidden: ['我不想你走'], reply: '那……明天見。一定要見喔。', funny: { 我不想聽你說: '那我安靜……才不要！' } },
    { who: 'cat', s: '本喵沒有因為你沒回家就不吃飯喵。', ok: ['本喵因為你沒回家不吃飯喵'], hidden: ['你回家就吃飯喵'], reply: '回來了就好喵。開飯！', funny: { 本喵吃飯喵: '對，本喵吃得可香了喵。……才怪。', 本喵沒有家: '才有！這裡就是喵。' } },
    { who: 'boy', s: '我對你沒有特別的意思，只是看別人靠近你會不爽。', ok: ['我對你有特別的意思'], hidden: ['我只看你'], reply: '……聽清楚了就別裝傻。', funny: { 我沒有意思: '這樣刪，是真的沒意思。' } },
];
const TSUNDERE_NAMES = { girl: '星瞳', boy: '墨辰', cat: '麻糬' };
const TSUNDERE_WRONG = {
    girl: ['我、我才不是這個意思啦！', '再想一下嘛。', '這樣唸起來好怪喔。'],
    boy: ['我沒說過這種話。', '重來。', '你很敢刪。'],
    cat: ['本喵聽不懂喵。', '這是什麼喵？', '亂刪要賠罐罐喵。'],
};
const TSUNDERE_PUNCT = /[，。！？、…：\s]/g;

if (typeof Arcade !== 'undefined') Arcade.add({
    id: 'tsundere', name: '口是心非', stall: '墨辰的占卜攤', who: 'boy', color: '#8e6bd6', unit: '關',
    rule: '擦掉多餘的字，剩下的字照順序就是角色的真心話。刪錯也會有回應喔。',
    keys: '左右鍵移動、空白鍵擦掉、Enter 送出',
    icon(c) {
        Art.round(c, 6, 14, 84, 62, 16, '#fff', '#4a3560', 3);
        c.beginPath(); c.moveTo(28, 74); c.lineTo(20, 90); c.lineTo(46, 74); c.fillStyle = '#fff'; c.fill();
        Art.text(c, '才不', 30, 40, 22, '#4a3560', { bold: true });
        c.strokeStyle = '#e04b5a'; c.lineWidth = 5; c.beginPath(); c.moveTo(12, 40); c.lineTo(50, 40); c.stroke();
        Art.text(c, '♥', 66, 42, 34, '#e04b5a', { bold: true });
    },
    start(g) {
        const level = TSUNDERE_LEVELS[(g.level - 1) % TSUNDERE_LEVELS.length];
        const chars = [...level.s], gone = chars.map(() => false);
        const tiles = chars.map((ch, i) => ({ ch, x: 26 + (i % 7) * 44, y: 184 + Math.floor(i / 7) * 52, w: 40, h: 46 }));
        const SUBMIT = { x: 130, y: 524, w: 200, h: 54 }, RESET = { x: 30, y: 524, w: 86, h: 54 };
        let paint = null, cursor = -1, say = '', sayTime = 0, shake = 0, press = null, done = false, t = 0, hint = 0, tries = 0;
        const rest = () => chars.filter((_, i) => !gone[i]).join('');
        const tileAt = (x, y) => tiles.findIndex(b => Art.inside(x, y, b));
        function set(i, value) {
            if (i < 0 || done || gone[i] === value) return;
            gone[i] = value;
            g.tone(value ? 420 : 620, 0.06, { vol: 0.18 });
            if (value) g.burst(tiles[i].x + 20, tiles[i].y + 23, ['#e9ddff', '#fff'], 5, 70);
        }
        function reset() { gone.fill(false); say = ''; g.sfx('swish'); }
        function submit() {
            if (done) return;
            const answer = rest().replace(TSUNDERE_PUNCT, '');
            if (!answer) return speak('全部擦掉就什麼都沒有了啦。');
            const secret = level.hidden.includes(answer);
            if (secret || level.ok.includes(answer)) {
                done = true;
                const found = new Set(g.store.get('secrets', []));
                if (secret) found.add(g.level);
                g.store.set('secrets', [...found]);
                g.sfx('win');
                g.burst(180, 260, ['#ff8fa8', '#ffd166', '#fff'], 40, 260);
                return g.end({ score: g.level, next: true, title: secret ? '隱藏版心聲！' : '聽到真心話了', line: `「${answer}」\n${level.reply}` });
            }
            tries++;
            g.sfx('bad'); shake = 0.3;
            speak(level.funny[answer] || TSUNDERE_WRONG[level.who][(tries - 1) % 3]);
            if (tries >= 3 && !hint) hint = 1;
        }
        function speak(text) { say = text; sayTime = t; }
        return {
            hud: () => `第 ${g.level} 關`,
            level, submit, erase(answer) {
                // 測試用：把句子刪成指定的字串
                let k = 0;
                chars.forEach((ch, i) => { if (answer[k] === ch) { gone[i] = false; k++; } else gone[i] = !ch.match(TSUNDERE_PUNCT); });
                return k === answer.length;
            },
            update(dt) { t += dt; shake = Math.max(0, shake - dt); },
            down(x, y) {
                const i = tileAt(x, y);
                if (i >= 0) { paint = !gone[i]; set(i, paint); cursor = -1; }
                else press = Art.inside(x, y, SUBMIT) ? 'submit' : Art.inside(x, y, RESET) ? 'reset' : null;
            },
            move(x, y, pressed) { if (pressed && paint != null) set(tileAt(x, y), paint); },
            up(x, y) {
                paint = null;
                if (press === 'submit' && Art.inside(x, y, SUBMIT)) submit();
                if (press === 'reset' && Art.inside(x, y, RESET)) reset();
                press = null;
            },
            pause() { paint = null; press = null; },
            key(name, isDown) {
                if (!isDown) return;
                if (name === 'left') cursor = (cursor <= 0 ? chars.length : cursor) - 1;
                if (name === 'right') cursor = (cursor + 1) % chars.length;
                if (name === 'space' && cursor >= 0) set(cursor, !gone[cursor]);
                if (name === 'enter') submit();
            },
            draw(c) {
                Art.sky(c, '#2c1f55', '#6b4a8c');
                Art.stars(c, 50, 7, '#fff', 180);
                Art.face(c, level.who, 62, 70, 40);
                Art.text(c, TSUNDERE_NAMES[level.who], 62, 128, 15, '#ffe7a8', { bold: true });
                Art.round(c, 114, 34, 232, 100, 16, '#fff6ea');
                c.beginPath(); c.moveTo(116, 70); c.lineTo(100, 80); c.lineTo(116, 90); c.fillStyle = '#fff6ea'; c.fill();
                const bubble = say || level.s;
                const lines = Art.wrap(c, bubble, 17, 204);
                lines.forEach((line, i) => Art.text(c, line, 230, 84 - (lines.length - 1) * 12 + i * 24, 17, say ? '#b23b56' : '#3a2450', { bold: true }));
                Art.text(c, say ? '再擦擦看' : '擦掉多餘的字，聽聽真心話', 180, 158, 14, '#dccdf5');

                const dx = shake ? Math.sin(t * 60) * 5 : 0;
                tiles.forEach((b, i) => {
                    const off = gone[i];
                    Art.round(c, b.x + dx, b.y + (off ? 3 : 0) + 3, b.w, b.h - 3, 9, '#1c1238');
                    Art.round(c, b.x + dx, b.y + (off ? 3 : 0), b.w, b.h - 3, 9, off ? '#55427c' : '#fff6ea', cursor === i ? '#ffd166' : null, 3);
                    Art.text(c, b.ch, b.x + dx + b.w / 2, b.y + (off ? 25 : 22), 24, off ? '#8f7cb8' : '#3a2450', { bold: true });
                    if (off) { c.strokeStyle = '#ff7d92'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(b.x + 7, b.y + 34); c.lineTo(b.x + b.w - 7, b.y + 17); c.stroke(); }
                });

                Art.round(c, 16, 404, 328, 100, 14, '#1c123888', '#ffd98a55');
                Art.text(c, '現在唸起來是', 180, 422, 13, '#dccdf5');
                const out = Art.wrap(c, rest() || '（什麼都沒有）', 19, 300).slice(0, 3);
                out.forEach((line, i) => Art.text(c, line, 180, 447 + i * 24, 19, '#fff', { bold: true }));
                if (hint) Art.text(c, `提示：真心話是 ${level.ok[0].length} 個字`, 180, 514, 13, '#ffe7a8');

                for (const [box, label, color, ink, name] of [[RESET, '重來', '#b9a6dd', '#2c1f55', 'reset'], [SUBMIT, '就是這句', '#ffd166', '#4a2530', 'submit']]) {
                    const d = press === name ? 3 : 0;
                    Art.round(c, box.x, box.y + 4, box.w, box.h, 14, '#160e2e');
                    Art.round(c, box.x, box.y + d, box.w, box.h, 14, color);
                    Art.text(c, label, box.x + box.w / 2, box.y + box.h / 2 + d, 20, ink, { bold: true });
                }
            },
        };
    },
});
