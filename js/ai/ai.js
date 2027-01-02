// === 日記和教練共用的 AI 工具：送出請求、語音輸入、念出文字 ===
// 送出請求用 chat.js 的 geminiRequest / geminiProxyRequest，次數由 ai-quota.js 計算（成功一次扣 1 次，念出文字不扣）。
window.StarwishAi = (() => {
    const MODEL = 'gemini-3.5-flash-lite';
    const SMART_MODEL = 'gemini-3.8-flash';   // 拆解目標用；代理伺服器的允許清單在 functions/index.js
    const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
    // 出現這些字時顯示求助資訊
    const DISTRESS = /自殺|自杀|想死|不想活|輕生|轻生|自殘|自残|傷害自己|伤害自己|suicid|kill myself|end my life|self.?harm|死にたい|消えたい|자살|죽고 ?싶/i;

    let smartRefused = false;   // 代理伺服器還沒重新部署時不認得新模型，改用原本的

    const ownKey = () => localStorage.getItem(API_KEY_STORAGE);

    async function send(body) {
        const key = ownKey();
        return key ? geminiRequest(GEMINI_URL, key, body) : geminiProxyRequest(body);
    }

    // options：smart 用較強的模型；schema 是回傳 JSON 的格式
    async function ask(input, { smart, schema } = {}) {
        const body = { model: MODEL, input };
        if (schema) body.response_format = { type: 'text', mime_type: 'application/json', schema };
        let result;
        if (smart && !(smartRefused && !ownKey())) {
            try {
                result = await send({ ...body, model: SMART_MODEL, generation_config: { thinking_level: 'medium' } });
            } catch (error) {
                if (!/不支援的模型/.test(error.message)) throw error;
                smartRefused = true;
            }
        }
        result = result || await send(body);
        // 成功才扣，自己的 API Key 不計
        if (!ownKey()) { StarwishQuota.use(); updateProxyUsageUI(); }
        const text = result.output_text || result.steps?.flatMap(step => step.content || [])
            .filter(item => item.type === 'text').map(item => item.text || '').join('');
        if (!text?.trim()) throw new Error(t('Gemini 沒有回傳文字，請再試一次。'));
        return text.trim();
    }

    async function askJson(input, options) {
        const raw = await ask(input, options);
        try { return JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()); }
        catch { throw new Error(t('AI 回傳格式無法辨識，請再試一次。')); }
    }

    // --- 聽和說的時候讓背景音樂停下來（bgm.js 看 body 的 class） ---
    const active = new Set();
    function setActive(who, on) {
        if (on) active.add(who); else active.delete(who);
        document.body.classList.toggle('voice-active', active.size > 0);
    }

    // --- 語音輸入 ---
    // 優先用瀏覽器內建的語音辨識（不扣次數），不支援才錄音交給 AI 轉文字。
    // onText(文字)、onStatus(訊息)、onEnd() 停止時呼叫。回傳 { stop() }；次數用完時改問要不要看廣告，回傳 null。
    function startVoice(handlers) {
        stopSpeaking();
        const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (Recognition) return listen(Recognition, handlers);
        if (!hasAiQuota()) { showAdDialog(handlers.retry); return null; }
        return record(handlers);
    }

    function listen(Recognition, { onText, onStatus, onEnd }) {
        const recognition = new Recognition();
        recognition.lang = getLang();
        recognition.continuous = true;
        recognition.onresult = event => {
            for (let i = event.resultIndex; i < event.results.length; i++) {
                if (event.results[i].isFinal) onText(event.results[i][0].transcript.trim());
            }
        };
        recognition.onerror = event => {
            if (event.error !== 'aborted' && event.error !== 'no-speech') onStatus(t('語音辨識失敗：{msg}', { msg: event.error }));
        };
        recognition.onend = () => { setActive('listen', false); onEnd(); };
        recognition.start();
        setActive('listen', true);
        return { stop: () => recognition.stop() };
    }

    function record({ onText, onStatus, onEnd }) {
        let recorder = null;
        let stopped = false;
        (async () => {
            let stream;
            try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
            catch { onStatus(t('無法使用麥克風。')); onEnd(); return; }
            if (stopped) { stream.getTracks().forEach(track => track.stop()); onEnd(); return; }
            const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(x => MediaRecorder.isTypeSupported(x));
            recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
            const chunks = [];
            recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
            recorder.onstop = async () => {
                stream.getTracks().forEach(track => track.stop());
                setActive('listen', false);
                onEnd();
                onStatus(t('正在把語音轉成文字…'));
                try {
                    const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
                    const mime = blob.type.split(';')[0].toLowerCase();
                    const text = await ask([
                        { type: 'text', text: 'Transcribe this recording verbatim in the language spoken. Reply with the transcript only, no commentary.' },
                        { type: 'audio', data: await base64FromBlob(blob), mime_type: mime === 'audio/mp4' ? 'audio/aac' : mime },
                    ]);
                    onStatus('');
                    onText(text);
                } catch (error) { onStatus(t('整理失敗：{msg}', { msg: error.message })); }
            };
            recorder.start();
            setActive('listen', true);
        })();
        return { stop() { stopped = true; if (recorder?.state === 'recording') recorder.stop(); } };
    }

    // --- 用目前角色的聲音念出來 ---
    let speaking = null;    // 目前這次念的 { audio, url }
    function stopSpeaking() {
        const last = speaking;
        speaking = null;
        last?.audio?.pause();
        if (last?.url) URL.revokeObjectURL(last.url);
        setActive('speak', false);
    }
    async function speak(text) {
        stopSpeaking();
        const current = speaking = {};
        try {
            const blob = await synthesizeSpeech(text);
            if (speaking !== current) return;
            current.url = URL.createObjectURL(blob);
            current.audio = new Audio(current.url);
            current.audio.addEventListener('ended', () => { if (speaking === current) stopSpeaking(); });
            setActive('speak', true);
            await current.audio.play();
        } catch (error) {
            // 文字已經在畫面上，念不出來不影響使用
            console.warn('[ai]', error);
            if (speaking === current) stopSpeaking();
        }
    }

    return { DISTRESS, ask, askJson, startVoice, speak, stopSpeaking };
})();
