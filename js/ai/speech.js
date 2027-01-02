// 錄音與播放角色的聲音。

// 用目前角色的聲音把文字變成語音檔
async function synthesizeSpeech(text) {
    const key = localStorage.getItem(API_KEY_STORAGE);
    const character = getCharacter();
    const ttsBody = {
        model: 'gemini-3.8-flash-tts',
        input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: character.ttsStyle + '; speak naturally in ' + (window.I18N?.LANG_EN_NAMES[getLang()] || 'Traditional Chinese') }] }] }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice: character.voice }] }
    };
    const result = key
        ? await geminiRequest('https://generativelanguage.googleapis.com/v1beta/interactions', key, ttsBody)
        : await geminiProxyRequest(ttsBody);
    const audioData = result.output_audio?.data || result.steps?.flatMap(step => step.content || []).find(item => item.type === 'audio')?.data;
    if (!audioData) throw new Error(t('沒有收到語音資料。'));
    return new Blob([Uint8Array.from(atob(audioData), char => char.charCodeAt(0))], { type: 'audio/wav' });
}

async function speakReply(text, ttsGen = chatGeneration) {
    if (ttsGen !== chatGeneration) return;
    stopTtsPlayback();
    setChatStatus(t('正在準備語音…'));
    retryVoiceButton.hidden = true;
    try {
        const blob = await synthesizeSpeech(text);
        if (ttsGen !== chatGeneration) return;
        if (currentAudioUrl) URL.revokeObjectURL(currentAudioUrl);
        currentAudioUrl = URL.createObjectURL(blob);
        const audio = new Audio(currentAudioUrl);
        currentAudio = audio;
        audio.addEventListener('ended', () => {
            if (currentAudio !== audio) return;
            currentAudio = null;
            stopVoiceButton.hidden = true;
            setChatStatus(t('語音播放完成。'));
        }, { once: true });
        if (ttsGen !== chatGeneration) {
            URL.revokeObjectURL(currentAudioUrl);
            currentAudioUrl = null;
            currentAudio = null;
            return;
        }
        await audio.play();
        stopVoiceButton.hidden = false;
        setChatStatus(t('正在播放語音…'));
    } catch (error) {
        if (ttsGen !== chatGeneration) return;
        setChatStatus(t('文字已保留；語音生成失敗：{msg}', { msg: error.message }));
        retryVoiceButton.hidden = false;
    }
}

async function submitRecording(blob) {
    if (chatBusy) return;
    const myGen = chatGeneration;
    chatBusy = true;
    recordButton.disabled = true;
    setChatStatus(t('正在聆聽並思考…'));
    try {
        const command = await askGemini(blob);
        addChatMessage('user', command.transcript.trim());
        const reply = applyVoiceCommands(command);
        lastReplyText = reply;
        addChatMessage('assistant', reply);
        const now = Date.now();
        window.StarwishDiary?.addChat([
            { kind: 'user', text: command.transcript.trim(), timestamp: now - 1, character: '' },
            { kind: 'assistant', text: reply, timestamp: now, character: getCharacter().name.zh },
        ]);
        if (myGen === chatGeneration) setChatStatus(t('文字回覆已送達。'));
        if (myGen === chatGeneration) speakReply(reply, myGen);
    } catch (error) {
        addChatMessage('assistant', t('發生問題：{msg}', { msg: error.message }));
        if (myGen === chatGeneration) setChatStatus(error.message);
        if (myGen === chatGeneration) recordButton.disabled = false;
    } finally {
        chatBusy = false;
        if (myGen === chatGeneration && mediaRecorder?.state !== 'recording') recordButton.disabled = false;
    }
}

async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        setChatStatus(t('此瀏覽器不支援錄音，或頁面未使用 HTTPS。'));
        return;
    }
    try {
        recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
        mediaRecorder = new MediaRecorder(recordingStream, mimeType ? { mimeType } : undefined);
        recordingChunks = [];
        mediaRecorder.addEventListener('dataavailable', event => { if (event.data.size) recordingChunks.push(event.data); });
        mediaRecorder.addEventListener('stop', () => {
            const discard = discardRecording;
            discardRecording = false;
            const blob = new Blob(recordingChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
            releaseRecordingTracks();
            resetRecordButtonUi();
            if (!discard && blob.size) submitRecording(blob);
        }, { once: true });
        mediaRecorder.start();
        recordButton.querySelector('span').textContent = t('錄音中，再點頭像送出');
        recordButton.setAttribute('aria-label', t('停止錄音並送出'));
        recordButton.classList.add('recording');
        setChatStatus(t('正在錄音，再點一次即可送出。'));
    } catch (error) {
        setChatStatus(error.name === 'NotAllowedError' ? t('需要允許麥克風權限才能錄音。') : t('無法開始錄音：{msg}', { msg: error.message }));
    }
}

function openVoiceChat() {
    if (!chatDialog.open) {
        discardRecording = false;
        sfx.open(); chatDialog.showModal();
        scrollChatToBottom();
    }
    startRecording();
}
document.querySelectorAll('[data-voice-chat]').forEach(button => button.addEventListener('click', () => {
    if (chatDialog.open) return;
    if (!hasAiQuota()) { showAdDialog(); return; }
    openVoiceChat();
}));
recordButton.addEventListener('click', () => {
    if (mediaRecorder?.state === 'recording') mediaRecorder.stop();
    else if (!hasAiQuota()) showAdDialog();
    else startRecording();
});
