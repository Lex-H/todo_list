// === 共用資料格式 ===
// 所有功能共用的資料定義。這個檔案只有純函式，不碰畫面、localStorage 或網路。
//
// 雲端位置（Firestore）：
//   users/{uid}/todos/{待辦id}        待辦，一筆一份文件
//   users/{uid}/goals/{id}            目標
//   users/{uid}/plans/{id}            計畫（goalId 指向目標，階段放在 stages）
//   users/{uid}/timeEntries/{id}      時間紀錄（todoId 指向待辦；end 為 null 代表計時中）
//   users/{uid}/timeCategories/{id}   時間紀錄的自訂類別
//   users/{uid}/diary/{YYYY-MM-DD}    日記，一天一篇
//   users/{uid}/chats/{YYYY-MM-DD}    和角色的對話，一天一份
//   users/{uid}/stars/{待辦id}        星星；文件 id 就是待辦 id，所以一筆待辦最多一次
//   users/{uid}/reviews/{YYYY-MM-DD}  教練的每週檢討，一天最多一份
//   users/{uid}/data/prefs            跟著帳號走的設定（每天固定的提醒）
//   users/{uid}/data/meta             資料格式版本
//   users/{uid}/data/todos            舊格式（全部待辦擠在一份文件），轉換後保留不動
//   pushSchedules/{uid}               提醒佇列與裝置代碼（由推播功能使用）
//
// 待辦只有一份。計畫不另外存待辦，而是待辦用 planId / stageId 指回計畫。
// 每筆待辦的文件另有 changedAt = { 欄位: 修改時間, all: 整筆寫入的時間 }，兩台裝置改到同一欄位時較新的優先。
// 時刻（created、start、completedAt…）存 UTC 的 ISO 字串；日期（due、date…）存 'YYYY-MM-DD'。
(function (root) {
    const SCHEMA_VERSION = 2;

    const str = value => (typeof value === 'string' ? value : '');
    const list = value => (Array.isArray(value) ? value : []);
    const num = value => (Number.isFinite(value) ? value : null);

    // 待辦以外的資料。每個欄位對應一個把任意輸入整理成正確型別的函式。
    const orNull = value => value || null;
    const COLLECTIONS = {
        goals: {
            title: str, reason: str, dueDate: orNull,
            doneWhen: str,                                   // 怎樣算完成
            status: value => value || 'active',              // active / done / archived
            completedAt: orNull, order: num,
        },
        plans: {
            goalId: orNull, title: str, description: str,
            // 各階段的起訖日；進度由底下待辦的完成數計算，不另外存
            stages: value => list(value).map(stage => ({
                id: String(stage.id), title: str(stage.title),
                startDate: stage.startDate || null, endDate: stage.endDate || null,
            })),
            status: value => value || 'active',
            order: num,
        },
        timeEntries: {
            todoId: value => (value == null ? null : String(value)),
            category: value => value || 'other',
            start: orNull, end: orNull,
            pausedAt: orNull, pausedMs: value => num(value) || 0, // 暫停中的起點、已累計的暫停毫秒數
            note: str,
        },
        timeCategories: {   // 時間紀錄的自訂類別；name 空白代表沿用內建名稱
            name: str, icon: str, color: str, order: num, hidden: value => !!value,
        },
        diary: {
            date: orNull, content: str, mood: orNull, tags: list,
            source: value => value || 'manual',              // manual / ai
            previousContent: orNull,                         // AI 重新整理前保留的版本
        },
        chats: {
            date: orNull,
            messages: list,                                  // { kind, text, timestamp, character }
        },
        stars: {
            todoId: value => (value == null ? null : String(value)),
            count: value => num(value) || 1, earnedAt: orNull,
        },
        reviews: {
            date: orNull, message: str, wins: list,
            changes: list,                                   // 建議的調整，格式見 coach.js；applied 代表已套用
        },
    };
    // 依日期範圍讀取時使用的欄位
    const RANGE_FIELD = { timeEntries: 'start', diary: 'date', chats: 'date' };

    // 補齊缺少的欄位，去掉不認識的
    function normalize(name, raw) {
        const now = new Date().toISOString();
        const item = { id: String(raw.id), created: raw.created || raw.lastModified || now, lastModified: raw.lastModified || now };
        for (const [field, clean] of Object.entries(COLLECTIONS[name])) item[field] = clean(raw[field]);
        return item;
    }

    // 只整理有給的欄位，用於部分更新
    function pick(name, patch) {
        const out = { id: String(patch.id) };
        if (patch.created) out.created = patch.created;
        for (const [field, clean] of Object.entries(COLLECTIONS[name])) {
            if (field in patch) out[field] = clean(patch[field]);
        }
        return out;
    }

    // Firestore 文件 id 不能有「/」，也不能是 . 或 .. 或 __x__
    function docId(id) {
        const safe = String(id).replace(/[%/]/g, encodeURIComponent);
        return /^(\.\.?|__.*__)$/.test(safe) ? `%${safe}` : safe;
    }

    // --- 比對 ---
    // 欄位順序不影響結果；null 和沒有這個欄位視為相同
    function stable(value) {
        if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
        if (value && typeof value === 'object') {
            return `{${Object.keys(value).filter(key => value[key] != null).sort()
                .map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
        }
        return JSON.stringify(value ?? null);
    }

    function changedFields(before, after) {
        return [...new Set([...Object.keys(before), ...Object.keys(after)])]
            .filter(key => stable(before[key]) !== stable(after[key]));
    }

    // --- 排序 ---
    // 陣列的順序就是畫面順序，存到雲端時用 order 欄位記住。
    // 只改真正移動過的項目：保留最長的一段遞增 order，其他的插進前後兩個值中間。
    const ORDER_STEP = 1024;
    function assignOrder(items) {
        const tails = [];           // tails[k] = 長度 k+1 的遞增序列中，結尾最小者的索引
        const previous = [];
        items.forEach((item, i) => {
            if (!Number.isFinite(item.order)) return;
            let low = 0, high = tails.length;
            while (low < high) {
                const mid = (low + high) >> 1;
                if (items[tails[mid]].order < item.order) low = mid + 1; else high = mid;
            }
            previous[i] = low ? tails[low - 1] : -1;
            tails[low] = i;
        });
        const keep = new Set();
        for (let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = previous[i]) keep.add(i);

        let start = 0;
        while (start < items.length) {
            if (keep.has(start)) { start++; continue; }
            let end = start;
            while (end < items.length && !keep.has(end)) end++;
            const count = end - start;
            const before = start > 0 ? items[start - 1].order : null;
            const after = end < items.length ? items[end].order : null;
            let step = ORDER_STEP;
            let first;
            if (before === null && after === null) first = 0;
            else if (before === null) first = after - step * count;
            else if (after === null) first = before + step;
            else {
                step = (after - before) / (count + 1);
                first = before + step;
                if (step < 1e-6) { // 中間塞不下了，全部重新編號
                    items.forEach((item, i) => { item.order = i * ORDER_STEP; });
                    return items;
                }
            }
            for (let i = start; i < end; i++) items[i].order = first + step * (i - start);
            start = end;
        }
        return items;
    }

    // 沒有 order 的（例如其他功能直接寫進雲端的）排最前面，和新增待辦的位置一致
    function sortByOrder(items) {
        const rank = item => (Number.isFinite(item.order) ? item.order : -Infinity);
        return [...items].sort((a, b) => {
            const x = rank(a), y = rank(b);
            if (x !== y) return x < y ? -1 : 1;
            if (x === -Infinity) return 0; // 維持原本的先後
            return String(a.id) < String(b.id) ? -1 : 1;
        });
    }

    // 子項目只能有一層；上層不存在就變回一般項目
    function fixHierarchy(items) {
        const byId = new Map(items.map(item => [String(item.id), item]));
        items.forEach(item => {
            const parent = item.parentId == null ? null : byId.get(String(item.parentId));
            if (!parent || parent === item || parent.parentId != null) item.parentId = null;
        });
        return items;
    }

    // --- 尚未送到雲端的修改 ---
    // pending = { 待辦id: { at, rev, del?, fields? } }
    //   at      修改時間；rev 每次修改都不同，用來確認送達的是不是最新一次
    //   del     已刪除
    //   fields  改過的欄位；null 代表整筆（新增的，或不知道改了哪裡）
    let revision = 0;
    const nextRev = () => `${Date.now()}-${++revision}-${Math.random().toString(36).slice(2, 6)}`;

    // saved 是上次存檔時每筆待辦的內容（Map：id → stable 字串），比對後更新 pending 與 saved
    function recordChanges(pending, saved, items) {
        const at = new Date().toISOString();
        const seen = new Set();
        items.forEach(item => {
            const id = String(item.id);
            seen.add(id);
            const key = stable(item);
            const before = saved.get(id);
            if (before === key) return;
            const entry = pending[id];
            const fields = before === undefined || entry?.del || entry?.fields === null
                ? null
                : [...new Set([...(entry?.fields || []), ...changedFields(JSON.parse(before), item)])];
            // 新項目用它自己的時間：重複匯入同一個行程時，才不會蓋掉另一台已完成的狀態
            pending[id] = { at: before === undefined ? item.lastModified || at : at, rev: nextRev(), fields };
            saved.set(id, key);
        });
        [...saved.keys()].forEach(id => {
            if (seen.has(id)) return;
            pending[id] = { at, rev: nextRev(), del: true };
            saved.delete(id);
        });
        return pending;
    }

    // 不知道改了哪裡時，整筆標成待送出；時間用該筆自己的修改時間，合併時較新的一方優先
    function markAll(pending, items) {
        items.forEach(item => {
            pending[String(item.id)] = { at: item.lastModified || '', rev: nextRev(), fields: null };
        });
        return pending;
    }

    // 把還沒送出的修改套到雲端版本上，同一欄位取較新的。已經送達或輸給雲端的修改會從 pending 移除。
    // cloudDocs 是雲端文件的原始內容，clean 把它整理成待辦。
    function applyPending(cloudDocs, localItems, pending, clean) {
        const merged = new Map();
        const times = new Map();
        cloudDocs.forEach(doc => {
            if (!doc || (typeof doc.id !== 'string' && typeof doc.id !== 'number')) return;
            merged.set(String(doc.id), clean(doc));
            times.set(String(doc.id), doc.changedAt || {});
        });
        const local = new Map(localItems.map(item => [String(item.id), item]));
        Object.entries(pending).forEach(([id, entry]) => {
            const cloud = merged.get(id);
            const mine = local.get(id);
            if (entry.del ? !cloud : !mine) { delete pending[id]; return; }
            if (!cloud) { entry.fields = null; merged.set(id, mine); return; }

            const changedAt = times.get(id);
            if (!entry.fields) {
                const cloudTime = Object.values(changedAt).reduce((a, b) => (a > b ? a : b), cloud.lastModified || '');
                if (cloudTime > entry.at) delete pending[id];
                else if (entry.del) merged.delete(id);
                else merged.set(id, mine);
                return;
            }
            entry.fields = entry.fields.filter(field => entry.at > (changedAt[field] || changedAt.all || ''));
            if (!entry.fields.length) { delete pending[id]; return; }
            const result = { ...cloud };
            entry.fields.forEach(field => { result[field] = mine[field] ?? null; });
            merged.set(id, result);
        });
        return [...merged.values()];
    }

    // 依 id 合併，兩邊都有時取較新的，時間相同則以 base 為準
    function mergeNewest(base, extra) {
        const merged = new Map(base.map(item => [String(item.id), item]));
        extra.forEach(item => {
            const existing = merged.get(String(item.id));
            if (!existing || (item.lastModified || '') > (existing.lastModified || '')) merged.set(String(item.id), item);
        });
        return [...merged.values()];
    }

    root.StarwishSchema = {
        SCHEMA_VERSION, COLLECTIONS, RANGE_FIELD, normalize, pick, docId,
        stable, assignOrder, sortByOrder, fixHierarchy,
        recordChanges, markAll, applyPending, mergeNewest,
    };
})(typeof window === 'undefined' ? module.exports : window);
