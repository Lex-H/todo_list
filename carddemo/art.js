'use strict';
// 插畫：角色沿用星願清單的立繪；怪物、植物、藥水等是依同一畫風（暖色細線、賽璐璐上色、大眼）用程式畫的佔位圖。
const ART = (() => {
    const LINE = '#8a4250';
    const svg = (body, bg) => `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${bg ? `<rect width="100" height="100" fill="${bg}"/>` : ''}<g stroke="${LINE}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
    const eye = (x, y, r = 6, c = '#c45c93') => `<ellipse cx="${x}" cy="${y}" rx="${r * .8}" ry="${r}" fill="${c}"/><ellipse cx="${x}" cy="${y + r * .3}" rx="${r * .45}" ry="${r * .5}" fill="#4a2140" stroke="none"/><circle cx="${x - r * .25}" cy="${y - r * .35}" r="${r * .32}" fill="#fff" stroke="none"/>`;
    const blush = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="2.6" fill="#ff9db0" opacity=".7" stroke="none"/>`;
    const face = (cx, cy, gap = 13, r = 6, c) => eye(cx - gap, cy, r, c) + eye(cx + gap, cy, r, c) + blush(cx - gap - 5, cy + r + 3) + blush(cx + gap + 5, cy + r + 3) + `<path d="M${cx - 4} ${cy + r + 2}q4 4 8 0" fill="none"/>`;
    const star = (x, y, r, f = '#ffe27a') => {
        let p = '';
        for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .48 : r;
            p += `${(x + Math.cos(a) * q).toFixed(1)},${(y + Math.sin(a) * q).toFixed(1)} `;
        }
        return `<polygon points="${p}" fill="${f}"/>`;
    };
    const sparkle = (x, y, s = 4) => `<path d="M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z" fill="#fff" stroke="none"/>`;
    const leaf = (x, y, rot, f = '#9fd98b') => `<path transform="translate(${x} ${y}) rotate(${rot})" d="M0 0Q10 -12 24 -2Q12 10 0 0Z" fill="${f}"/>`;
    const bottle = (f, extra = '') => `<path d="M40 22h20v14q20 10 20 30q0 22-30 22t-30-22q0-20 20-30z" fill="#eef8ff"/><path d="M24 64q8-8 20-2t32-2q2 24-26 24t-26-20z" fill="${f}"/><rect x="37" y="13" width="26" height="10" rx="3" fill="#d9a06b"/><path d="M28 56q3-8 10-12" fill="none" stroke="#fff" stroke-width="4"/>${extra}`;

    const art = {
        stardust: () => svg(star(50, 54, 30) + star(22, 24, 10, '#ffc4dc') + star(80, 76, 8, '#c9b6ff') + sparkle(76, 24, 9) + sparkle(20, 74, 6), '#8fc3f7'),
        meteor: () => svg(`<path d="M6 14L58 48M20 6L68 36M8 40L46 66" stroke="#fff" stroke-width="5"/>` + star(64, 62, 26) + sparkle(82, 20, 8), '#5f6fd1'),
        wish: () => svg(star(50, 48, 28, '#fff1a8') + face(50, 48, 7, 4) + `<path d="M30 80q20-14 40 0" fill="none" stroke="#fff"/>` + sparkle(18, 24, 8) + sparkle(84, 62, 6), '#b9a7f5'),
        sprout: () => svg(`<path d="M22 66h56l-7 24H29z" fill="#e59a72"/><path d="M50 66V42" fill="none" stroke="#5f9e63" stroke-width="4"/>` + leaf(50, 46, -30) + leaf(50, 46, -150) + sparkle(78, 26, 7), '#d9f1ff'),
        bloom: () => svg(`<path d="M50 92V52" fill="none" stroke="#5f9e63" stroke-width="4"/>` + leaf(50, 78, -20) + leaf(50, 78, -160) + [0, 72, 144, 216, 288].map(a => `<ellipse cx="50" cy="24" rx="11" ry="17" fill="#ffb7cf" transform="rotate(${a} 50 42)"/>`).join('') + `<circle cx="50" cy="42" r="11" fill="#ffe27a"/>` + face(50, 40, 4, 2.6), '#d9f1ff'),
        sunflower: () => svg(Array.from({ length: 12 }, (_, i) => `<ellipse cx="50" cy="20" rx="7" ry="15" fill="#ffd24d" transform="rotate(${i * 30} 50 45)"/>`).join('') + `<circle cx="50" cy="45" r="21" fill="#b97a4a"/>` + face(50, 42, 8, 4, '#7a4a2a') + leaf(52, 86, -20) + leaf(48, 86, -160), '#bfe4ff'),
        rose: () => svg(`<path d="M50 94Q40 70 52 52" fill="none" stroke="#5f9e63" stroke-width="4"/><path d="M45 72l-9-4M50 82l10-5" fill="none"/>` + `<circle cx="52" cy="38" r="25" fill="#f26b86"/><path d="M52 38q8-2 6 6q-6 8-14 0q-4-14 12-16q18 2 12 20q-10 16-30 4" fill="none"/>` + leaf(50, 66, -160), '#ffe3ec'),
        moonflower: () => svg(`<path d="M74 10a22 22 0 1 0 12 36a18 18 0 0 1-12-36z" fill="#fff1a8"/>` + [0, 60, 120, 180, 240, 300].map(a => `<path d="M50 60Q38 40 50 30Q62 40 50 60Z" fill="#e4dcff" transform="rotate(${a} 50 60)"/>`).join('') + `<circle cx="50" cy="60" r="8" fill="#ffe27a"/>` + sparkle(20, 24, 7), '#4b5aa8'),
        glimmer: () => svg(bottle('#8ee6d8', sparkle(54, 72, 8) + sparkle(36, 78, 4)), '#fdf0ff'),
        courage: () => svg(bottle('#ff8f7a', star(50, 74, 10)), '#fff0dc'),
        mist: () => svg(bottle('#b9a7f5') + `<circle cx="70" cy="18" r="8" fill="#e4dcff"/><circle cx="80" cy="30" r="6" fill="#e4dcff"/><circle cx="22" cy="20" r="6" fill="#e4dcff"/>`, '#e9f3ff'),
        flare: () => svg(bottle('#ffb347', `<path d="M50 84q-14-6-4-22q2 10 8 6q-2-10 6-14q-2 12 8 20q2 12-18 10z" fill="#ff6b5b"/>`), '#ffeadb'),
        egg: () => svg(`<path d="M50 14C28 14 20 52 20 64c0 18 14 28 30 28s30-10 30-28C80 52 72 14 50 14z" fill="#fff6e8"/>` + star(38, 42, 8, '#ffc4dc') + star(62, 62, 10) + star(40, 74, 6, '#c9b6ff') + sparkle(82, 20, 8), '#6b7bd6'),
        cub: () => svg(`<path d="M22 46L18 12L44 30zM78 46L82 12L56 30z" fill="#ffd9a0"/><ellipse cx="50" cy="58" rx="33" ry="30" fill="#ffe8c2"/>` + face(50, 54, 13, 7) + star(50, 34, 7) + `<path d="M22 86q6-10 14 0M64 86q8-10 14 0" fill="#fff"/>`, '#bfe4ff'),
        fox: () => svg(`<path d="M72 70q30-6 18-40q-4 22-24 22z" fill="#ffb56b"/><path d="M20 48L14 10L42 30zM80 48L86 10L58 30z" fill="#ffb56b"/><path d="M50 26c24 0 36 20 34 38q-14 24-34 24T16 64c-2-18 10-38 34-38z" fill="#ffc98a"/><path d="M18 66q18-2 32 16q14-18 32-16q-12 22-32 22t-32-22z" fill="#fff"/>` + face(50, 54, 14, 7, '#d9822b') + star(50, 36, 6), '#cfe9ff'),
        whale: () => svg(`<path d="M8 56q2-30 40-30q30 0 34 28q10-4 12-18q10 14-2 26q-10 24-46 24T8 56z" fill="#a9d4ff"/><path d="M14 68q30 12 62-2q-12 20-32 20T14 68z" fill="#fff"/>` + eye(28, 52, 7, '#4a7ad6') + blush(38, 64) + `<path d="M46 24q-6-14-14-8M46 24q6-14 14-8" fill="none" stroke="#fff" stroke-width="3"/>`, '#e8dcff'),
        dragon: () => svg(`<path d="M10 40q20-24 30 6zM90 40q-20-24-30 6z" fill="#c9b6ff"/><path d="M30 20l8 18M70 20l-8 18" stroke="#ffd24d" stroke-width="5"/><ellipse cx="50" cy="56" rx="28" ry="26" fill="#a99bf0"/><ellipse cx="50" cy="76" rx="16" ry="12" fill="#fff1c9"/>` + face(50, 50, 11, 7, '#f0a62b') + star(82, 16, 9) + sparkle(16, 18, 7), '#2f3a7a'),
        slime: () => svg(`<path d="M12 84q-4-14 12-30q10-34 28-36q16 0 26 30q16 22 10 36q-36 10-76 0z" fill="#9d8ce0"/><path d="M28 50q6-16 18-20" fill="none" stroke="#fff" stroke-width="4"/>` + face(50, 60, 13, 7, '#ffd24d')),
        bat: () => svg(`<path d="M38 46Q10 12 2 40q10-2 12 10q8-6 12 8q8-4 14 2zM62 46Q90 12 98 40q-10-2-12 10q-8-6-12 8q-8-4-14 2z" fill="#6f5aa8"/><path d="M30 34L28 12L44 26zM70 34L72 12L56 26z" fill="#8a72c4"/><circle cx="50" cy="52" r="25" fill="#8a72c4"/>` + face(50, 48, 10, 6, '#ff8fb3') + `<path d="M45 62l3 6 3-6" fill="#fff"/>`),
        golem: () => svg(`<path d="M24 30h52l10 30-8 32H22l-8-32z" fill="#b8a48c"/><path d="M4 46l16-6 4 34-16 4zM96 46l-16-6-4 34 16 4z" fill="#a08c74"/>` + face(50, 52, 12, 6, '#7ad68c') + leaf(40, 30, -130) + leaf(52, 30, -40) + `<circle cx="66" cy="28" r="7" fill="#f26b86"/><path d="M30 78l8-8M70 82l-6-10" fill="none"/>`),
        spirit: () => svg(`<path d="M50 30Q28 16 8 24v46q22-6 42 8q20-14 42-8V24Q72 16 50 30z" fill="#fff6e8"/><path d="M50 30v48M16 38q12-2 24 4M16 52q12-2 24 4M60 42q12-6 24-4M60 56q12-6 24-4" fill="none"/>` + face(50, 52, 14, 7, '#4a7ad6') + `<path d="M30 20q20-22 40 0q-20-8-40 0z" fill="#c9b6ff"/>` + sparkle(20, 12, 8) + sparkle(82, 86, 7)),
        eclipse: () => svg(`<circle cx="50" cy="50" r="46" fill="#3a2a5e"/><circle cx="50" cy="50" r="46" fill="none" stroke="#ffd24d" stroke-width="3"/><path d="M18 40L12 6L40 24zM82 40L88 6L60 24z" fill="#5b3f86"/><path d="M50 22c24 0 34 18 32 36q-12 26-32 26T18 58c-2-18 8-36 32-36z" fill="#6d4a9c"/><path d="M58 24a10 10 0 1 0 8 14a9 9 0 0 1-8-14z" fill="#fff1a8"/>` + face(50, 54, 14, 8, '#ffb02e') + `<path d="M40 74l4 8 5-7 5 7 5-8" fill="#fff"/>`),
        // 事件牌
        evFight: () => svg(`<path d="M22 14l44 52-10 10L12 30zM78 14L34 66l10 10 44-46z" fill="#eef4ff"/><path d="M48 70l14 14M52 70L38 84" stroke="#d9a06b" stroke-width="7"/>` + sparkle(50, 20, 8), '#8fc3f7'),
        evElite: () => svg(`<path d="M16 70L10 26l24 18L50 14l16 30 24-18-6 44z" fill="#ffd24d"/><rect x="16" y="72" width="68" height="12" rx="3" fill="#ffb347"/>` + face(50, 56, 11, 5), '#c9b6ff'),
        evShop: () => svg(`<path d="M14 40h72v46H14z" fill="#fff6e8"/><path d="M8 40l10-22h64l10 22q-8 10-17 0q-8 10-17 0q-8 10-17 0q-8 10-17 0q-8 10-16 0z" fill="#f26b86"/><rect x="38" y="58" width="24" height="28" fill="#d9a06b"/>`, '#bfe4ff'),
        evForge: () => svg(`<path d="M20 58h60l-8 14H60v14h10v6H30v-6h10V72q-16 0-20-14z" fill="#8b93b8"/><path d="M52 14l26 14-8 14-26-14z" fill="#b8c0e0"/><path d="M50 34L26 56" stroke="#d9a06b" stroke-width="7"/>` + sparkle(72, 52, 9), '#ffe3c2'),
        evRest: () => svg(`<path d="M10 90V46l40-32 40 32v44z" fill="#d9f5e4"/><path d="M50 14v76M10 60h80" stroke="#fff" stroke-width="4"/>` + leaf(40, 90, -60) + leaf(62, 90, -120) + `<circle cx="32" cy="74" r="8" fill="#ffb7cf"/><circle cx="70" cy="70" r="9" fill="#ffe27a"/>`, '#bfe4ff'),
        evMystery: () => svg(`<circle cx="50" cy="50" r="34" fill="#c9b6ff"/><path d="M38 40q2-14 14-14t12 12q0 8-12 12v8" fill="none" stroke="#fff" stroke-width="7"/><circle cx="52" cy="72" r="4" fill="#fff"/>` + sparkle(16, 18, 9) + sparkle(84, 82, 8), '#6b7bd6'),
        // 星飾
        ribbon: () => svg(`<path d="M50 50L16 30v40zM50 50l34-20v40z" fill="#ffb7cf"/><circle cx="50" cy="50" r="9" fill="#f58cb0"/><path d="M46 58L34 88M54 58l12 30" stroke="#f58cb0" stroke-width="6"/>`, '#fff'),
        sakura: () => svg([0, 72, 144, 216, 288].map(a => `<path d="M50 50Q30 30 44 14l6 8 6-8q14 16-6 36z" fill="#ffc4dc" transform="rotate(${a} 50 50)"/>`).join('') + `<circle cx="50" cy="50" r="7" fill="#ffe27a"/>`, '#fff'),
        paw: () => svg(`<circle cx="50" cy="50" r="42" fill="#ffe8c2"/><ellipse cx="50" cy="62" rx="18" ry="14" fill="#f58cb0"/><circle cx="28" cy="44" r="8" fill="#f58cb0"/><circle cx="43" cy="30" r="8" fill="#f58cb0"/><circle cx="60" cy="30" r="8" fill="#f58cb0"/><circle cx="74" cy="44" r="8" fill="#f58cb0"/>`, '#fff'),
        grimoire: () => svg(`<rect x="20" y="14" width="60" height="72" rx="6" fill="#7a6bd1"/><path d="M30 14v72" stroke="#ffd24d" stroke-width="4"/>` + star(56, 48, 16), '#fff'),
        hourglass: () => svg(`<path d="M28 14h44q0 24-16 36q16 12 16 36H28q0-24 16-36q-16-12-16-36z" fill="#eef8ff"/><path d="M36 80q14-24 28 0z" fill="#ffd24d"/><path d="M22 14h56M22 86h56" stroke="#d9a06b" stroke-width="8"/>`, '#fff'),
        comet: () => svg(bottle('#6b7bd6', star(50, 72, 13)), '#fff'),
    };

    const PHOTO = {
        girl: ['img/girl.webp', '50% 35%'],
        boy: ['img/boy.webp', '45% 30%'],
        cat: ['img/cat.webp', '50% 50%'],
    };
    return id => PHOTO[id]
        ? `<img src="${PHOTO[id][0]}" style="object-position:${PHOTO[id][1]}" alt="" draggable="false">`
        : (art[id] || art.stardust)();
})();
