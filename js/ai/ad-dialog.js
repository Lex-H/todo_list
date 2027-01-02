// AI 次數用完時的視窗。

// === 看廣告換額度 ===
const adDialog = document.querySelector('[data-ad-reward-dialog]');
const watchAdButton = adDialog.querySelector('[data-watch-ad]');
const adResult = adDialog.querySelector('[data-ad-result]');
let adPlaying = false;

function renderAdDialog() {
    const { used, total, rewardsLeft } = StarwishQuota.status();
    const ready = StarwishQuota.hasAdProvider();
    adDialog.querySelector('[data-ad-usage-text]').textContent = t('今日已使用 {used} / {total} 次', { used, total });
    adDialog.querySelector('[data-ad-offer]').textContent = !ready ? t('看廣告換額度即將推出。')
        : rewardsLeft ? t('觀看廣告可再得 {n} 次（今天還可以換 {left} 次）。', { n: StarwishQuota.REWARD, left: rewardsLeft })
        : t('今天看廣告換額度的次數已達上限。');
    watchAdButton.textContent = ready ? t('觀看廣告') : t('即將推出');
    watchAdButton.disabled = !ready || !rewardsLeft || adPlaying;
}
// Pro 視窗裡的方案說明
function updateQuotaPlanText() {
    const free = document.querySelector('[data-quota-free]');
    if (free) free.textContent = t('AI 語音對話每日 {n} 次', { n: StarwishQuota.BASE });
    const price = document.querySelector('[data-quota-ad-price]');
    if (price) price.textContent = StarwishQuota.hasAdProvider() ? t('免費') : t('即將推出');
}
let afterAdReward = openVoiceChat; // 看完廣告後接著做的事
function showAdDialog(next) {
    afterAdReward = typeof next === 'function' ? next : openVoiceChat;
    adResult.textContent = '';
    renderAdDialog();
    if (!adDialog.open) adDialog.showModal();
}
watchAdButton.addEventListener('click', async () => {
    if (adPlaying) return;
    adPlaying = true;
    renderAdDialog();
    adResult.textContent = t('廣告載入中…');
    const result = await StarwishQuota.watchAd();
    adPlaying = false;
    updateProxyUsageUI();
    renderAdDialog();
    adResult.textContent = result === 'dismissed' ? t('廣告沒有看完，這次沒有增加次數。')
        : result === 'unavailable' ? t('目前沒有廣告可以播放，這次沒有增加次數。請晚點再試。')
        : '';
    // 看完時對話框還開著，才接著開始錄音
    if (result === 'viewed' && adDialog.open) {
        adDialog.close();
        afterAdReward();
    }
});
adDialog.querySelectorAll('[data-close-ad-dialog]').forEach(button => button.addEventListener('click', () => adDialog.close()));
updateQuotaPlanText();
document.querySelector('[data-close-chat]').addEventListener('click', () => { chatDialog.close(); });
chatDialog.addEventListener('close', () => { teardownChat(); });
retryVoiceButton.addEventListener('click', () => { if (lastReplyText) speakReply(lastReplyText); });
stopVoiceButton.addEventListener('click', () => {
    if (!currentAudio) return;
    stopTtsPlayback();
    setChatStatus(t('已停止語音播放。'));
});
