// 從一份排程文件挑出現在該送的提醒，並算出更新後的 sent / nextAt（純函式）
const LOOKBACK = 15 * 60 * 1000; // 函式中斷超過這段時間的舊提醒直接略過

function claimDue(data, now) {
    const items = (Array.isArray(data?.items) ? data.items : [])
        .filter(i => i && Number.isFinite(i.at) && typeof i.todoId === 'string')
        .slice(0, 200);
    const sentBefore = new Set(Array.isArray(data?.sent) ? data.sent : []);
    const keyOf = i => `${i.todoId}|${i.at}`;
    const due = items.filter(i => i.at <= now && i.at > now - LOOKBACK && !sentBefore.has(keyOf(i)));
    const sent = items.filter(i => i.at <= now && i.at > now - LOOKBACK).map(keyOf);
    const future = items.filter(i => i.at > now).map(i => i.at);
    return { due, sent, nextAt: future.length ? Math.min(...future) : null };
}

module.exports = { claimDue };
