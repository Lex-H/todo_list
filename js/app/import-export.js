// 匯出與匯入 JSON、iCal。

// === 匯入 / 匯出 ===
function _triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
}

// 目標、計畫、時間紀錄等存在雲端的資料；讀不到時回傳 null
async function readCloudCollections() {
    const names = Object.keys(StarwishSchema.COLLECTIONS);
    try {
        const lists = await Promise.all(names.map(name => window.StarwishData.all(name)));
        return Object.fromEntries(names.map((name, i) => [name, lists[i]]));
    } catch (e) { console.warn('[starwish] 讀取雲端資料失敗', e); return null; }
}

async function exportJSON() {
    const dateStr = new Date().toISOString().slice(0, 10);
    const cloud = await readCloudCollections();
    const data = { version: StarwishSchema.SCHEMA_VERSION, exportedAt: new Date().toISOString(), todos, labels: userLabels, ...cloud };
    _triggerDownload(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `starwish-${dateStr}.json`);
    setSettingsStatus(cloud ? t('已匯出 {n} 筆任務。', { n: todos.length })
        : t('已匯出 {n} 筆任務。計畫、時間紀錄、日記等雲端資料讀取失敗，沒有包含在檔案裡。', { n: todos.length }));
}

// 待辦整份取代（可以復原）；其他資料依 id 新增或更新，不會刪除現有的
function importJSON(file) {
    const reader = new FileReader();
    reader.onload = e => {
        try {
            const data = JSON.parse(e.target.result);
            if (!Array.isArray(data.todos)) throw new Error(t('格式錯誤'));
            const imported = [...new Map(data.todos.filter(item => item && item.id != null)
                .map(item => [String(item.id), migrateTodo(item)])).values()];
            recordUndo();
            todos = StarwishSchema.fixHierarchy(imported);
            window.StarwishGcal?.keepEvents();
            if (Array.isArray(data.labels)) { userLabels = data.labels.filter(l => typeof l === 'string' && l.trim()); persistLabels(); }
            persistTodos(); renderList();
            setSettingsStatus(t('已匯入 {n} 筆任務。', { n: todos.length }));
            Promise.all(Object.keys(StarwishSchema.COLLECTIONS).map(name => {
                const items = Array.isArray(data[name]) ? data[name].filter(item => item && item.id != null) : [];
                return items.length ? window.StarwishData.saveAll(name, items) : null;
            })).catch(err => {
                console.warn('[starwish] 匯入失敗', err);
                setSettingsStatus(t('待辦已匯入，但計畫、時間紀錄、日記等資料匯入失敗。'));
            });
        } catch { setSettingsStatus(t('匯入失敗：格式不正確。')); }
    };
    reader.readAsText(file);
}

function _icalEscape(s) { return String(s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\n/g,'\\n'); }
function _icalUnescape(s) { return s.replace(/\\n/gi,'\n').replace(/\\,/g,',').replace(/\\;/g,';').replace(/\\\\/g,'\\'); }
function _toIcalDT(iso) { if (!iso) return null; return iso.replace(/[-:]/g,'').replace(/\.\d+/,'').replace(/Z$/,'Z'); }
function _fromIcalDT(s) {
    if (!s) return null;
    const m = s.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?/);
    if (!m) return null;
    if (!m[4]) return `${m[1]}-${m[2]}-${m[3]}`;
    return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7]||''}`;
}
function _fromIcalDue(s) {
    const clean = (s || '').split(';')[0].replace(/VALUE=DATE:/i,'');
    if (clean.length === 8) return `${clean.slice(0,4)}-${clean.slice(4,6)}-${clean.slice(6,8)}`;
    return _fromIcalDT(clean)?.slice(0,10) || null;
}
function _foldLine(line) {
    const bytes = new TextEncoder().encode(line);
    if (bytes.length <= 75) return line;
    const parts = []; let pos = 0;
    while (pos < line.length) { parts.push((parts.length ? ' ' : '') + line.slice(pos, pos+74)); pos += 74; }
    return parts.join('\r\n');
}

function exportIcal() {
    const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Starwish//Todo List//ZH','CALSCALE:GREGORIAN'];
    for (const t of todos) {
        lines.push('BEGIN:VTODO');
        lines.push(`UID:${t.uid||t.id+'@starwish'}`);
        const dtstamp = _toIcalDT(t.created||new Date().toISOString());
        lines.push(`DTSTAMP:${dtstamp}`);
        lines.push(`CREATED:${dtstamp}`);
        lines.push(`LAST-MODIFIED:${_toIcalDT(t.lastModified||new Date().toISOString())}`);
        lines.push(_foldLine(`SUMMARY:${_icalEscape(t.summary||'')}`));
        if (t.description) lines.push(_foldLine(`DESCRIPTION:${_icalEscape(t.description)}`));
        if (t.location) lines.push(_foldLine(`LOCATION:${_icalEscape(t.location)}`));
        if (t.due) lines.push(`DUE;VALUE=DATE:${t.due.replace(/-/g,'')}`);
        if (t.dtstart) lines.push(`DTSTART:${_toIcalDT(t.dtstart)}`);
        if (t.dtend) lines.push(`DTEND:${_toIcalDT(t.dtend)}`);
        lines.push(`STATUS:${t.status||(t.completed?'COMPLETED':'NEEDS-ACTION')}`);
        if (t.priority) lines.push(`PRIORITY:${t.priority}`);
        if (t.percentComplete !== undefined) lines.push(`PERCENT-COMPLETE:${t.percentComplete}`);
        if (t.categories?.length) lines.push(`CATEGORIES:${t.categories.map(_icalEscape).join(',')}`);
        if (t.rrule) lines.push(`RRULE:${t.rrule}`);
        if (t.completedAt) lines.push(`COMPLETED:${_toIcalDT(t.completedAt)}`);
        (t.valarm||[]).forEach(a => { lines.push('BEGIN:VALARM',`TRIGGER:${a.trigger}`,`ACTION:${a.action||'DISPLAY'}`,'END:VALARM'); });
        lines.push('END:VTODO');
    }
    lines.push('END:VCALENDAR');
    const dateStr = new Date().toISOString().slice(0,10);
    _triggerDownload(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}), `starwish-${dateStr}.ics`);
    setSettingsStatus(t('已匯出 {n} 筆任務 (.ics)。', { n: todos.length }));
}

function _parseIcalBlock(block) {
    const lines = block.replace(/\r\n[ \t]/g,'').replace(/\n[ \t]/g,'').split(/\r\n|\n/);
    const f = {};
    for (const line of lines) {
        const sep = line.indexOf(':');
        if (sep < 1) continue;
        const key = line.slice(0,sep).split(';')[0].toUpperCase();
        f[key] = line.slice(sep+1);
    }
    if (!f['SUMMARY']) return null;
    return migrateTodo({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        uid: f['UID'],
        summary: _icalUnescape(f['SUMMARY']||''),
        description: _icalUnescape(f['DESCRIPTION']||''),
        location: _icalUnescape(f['LOCATION']||''),
        due: f['DUE'] ? _fromIcalDue(f['DUE']) : null,
        dtstart: f['DTSTART'] ? _fromIcalDT(f['DTSTART'].replace(/;.*/,'')) : null,
        dtend: f['DTEND'] ? _fromIcalDT(f['DTEND'].replace(/;.*/,'')) : null,
        status: f['STATUS']||'NEEDS-ACTION',
        completed: f['STATUS']==='COMPLETED',
        priority: f['PRIORITY'] ? parseInt(f['PRIORITY']) : null,
        percentComplete: f['PERCENT-COMPLETE'] ? parseInt(f['PERCENT-COMPLETE']) : 0,
        categories: f['CATEGORIES'] ? f['CATEGORIES'].split(',').map(s=>_icalUnescape(s.trim())) : [],
        rrule: f['RRULE']||null,
        created: f['CREATED'] ? _fromIcalDT(f['CREATED']) : new Date().toISOString(),
        lastModified: f['LAST-MODIFIED'] ? _fromIcalDT(f['LAST-MODIFIED']) : new Date().toISOString(),
        completedAt: f['COMPLETED'] ? _fromIcalDT(f['COMPLETED']) : null,
    });
}

function importIcal(file) {
    const reader = new FileReader();
    reader.onload = e => {
        try {
            const text = e.target.result;
            const blocks = text.split(/BEGIN:VTODO/i).slice(1).map(b => b.split(/END:VTODO/i)[0]);
            const parsed = blocks.map(_parseIcalBlock).filter(Boolean);
            if (!parsed.length) throw new Error(t('無有效 VTODO 資料'));
            recordUndo();
            todos = [...todos, ...parsed];
            persistTodos(); renderList();
            setSettingsStatus(t('已匯入 {n} 筆任務（附加）。', { n: parsed.length }));
        } catch (err) { setSettingsStatus(t('iCal 匯入失敗：{msg}', { msg: err.message })); }
    };
    reader.readAsText(file);
}

document.querySelector('[data-export-json]')?.addEventListener('click', exportJSON);
document.querySelector('[data-export-ical]')?.addEventListener('click', exportIcal);
document.querySelector('[data-import-json]')?.addEventListener('change', e => {
    const f = e.target.files?.[0]; if (f) importJSON(f); e.target.value = '';
});
document.querySelector('[data-import-ical]')?.addEventListener('change', e => {
    const f = e.target.files?.[0]; if (f) importIcal(f); e.target.value = '';
});
