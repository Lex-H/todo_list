const { onSchedule } = require('firebase-functions/v2/scheduler');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { claimDue } = require('./claim');

const DEAD_TOKEN = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'];

async function sendFor(ref, now) {
    const db = getFirestore();
    // 先在交易中標記為已送，避免重疊執行時重複推播
    const job = await db.runTransaction(async tx => {
        const data = (await tx.get(ref)).data();
        if (!data) return null;
        const { due, sent, nextAt } = claimDue(data, now);
        tx.update(ref, { sent, nextAt: nextAt ?? FieldValue.delete() });
        return { due, tokens: (data.tokens || []).slice(-20) };
    });
    if (!job || !job.tokens.length) return;

    const dead = new Set();
    for (const item of job.due) {
        const result = await getMessaging().sendEachForMulticast({
            tokens: job.tokens,
            data: {
                title: String(item.title || '星願清單').slice(0, 200),
                body: String(item.body || '⏰ 星願清單提醒').slice(0, 500),
                tag: `${item.todoId}|${item.at}`,
            },
            webpush: { headers: { Urgency: 'high', TTL: '600' } },
        });
        result.responses.forEach((r, i) => {
            if (!r.success && DEAD_TOKEN.includes(r.error?.code)) dead.add(job.tokens[i]);
            else if (!r.success) console.warn('[reminders] 發送失敗：', r.error?.code);
        });
    }
    if (dead.size) await ref.update({ tokens: FieldValue.arrayRemove(...dead) });
}

exports.sendReminders = onSchedule(
    { schedule: 'every 1 minutes', region: 'asia-east1', maxInstances: 1 },
    async () => {
        const now = Date.now();
        const snapshot = await getFirestore().collection('pushSchedules')
            .where('nextAt', '<=', now).limit(200).get();
        const results = await Promise.allSettled(snapshot.docs.map(doc => sendFor(doc.ref, now)));
        results.filter(r => r.status === 'rejected')
            .forEach(r => console.error('[reminders]', r.reason?.message));
    }
);
