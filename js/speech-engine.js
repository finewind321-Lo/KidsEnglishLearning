/**
 * 語音合成朗讀 (TTS) 與語音辨識收音 (STT) 模組 (js/speech-engine.js)
 * - 統一管理 EngL1 / EngL2 的發音播放與第 2 關麥克風收音
 * - 內建 iOS Safari 語音載入相容、行動裝置單次模式、以及 onend 後 450ms 硬體釋放冷卻保護（解決第二次重錄鎖死問題）
 */
(function () {
  let cachedEnVoice = null;
  let currentUtterance = null;
  let speakTimer = null;
  let ttsAudio = null;
  let ttsAudioUnlocked = false;
  let ttsSpeakSeq = 0;
  const ttsAudioCache = new Map();
  const ttsPendingMap = new Map();
  const SILENT_WAV_DATA_URI = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

  let activeRecognition = null;
  let activeMediaRecorder = null;
  let activeMediaStream = null;
  let activeMediaChunks = [];
  let activeMediaMimeType = "audio/mp4";
  let mediaMaxTimer = null;
  let recordingSessionId = 0;
  let isRecording = false;
  let isStopping = false;
  let isCoolingDown = false;
  let isPreparingStart = false;
  let recordingStartedAt = 0;
  let lastRecordingDurationMs = 0;
  let recordedFinalTranscript = "";
  let recordedInterimTranscript = "";
  let recordedAltTranscripts = [];
  let gotAudioStart = false;
  let gotSoundStart = false;
  let speechHasError = false;
  let stopSafetyTimer = null;
  let cooldownTimer = null;
  let startDelayTimer = null;
  let speakAttempts = 0;

  function isIOSDevice() {
    const ua = navigator.userAgent || "";
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function isMobileDevice() {
    const ua = navigator.userAgent || "";
    return /Android|iPad|iPhone|iPod|Mobile/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function getGasApiUrl() {
    const cfgUrl = (window.APP_CONFIG && window.APP_CONFIG.GAS_API_URL) ? String(window.APP_CONFIG.GAS_API_URL).trim() : "";
    if (cfgUrl) return cfgUrl;
    try { return (localStorage.getItem("kids_eng_gas_api_url") || "").trim(); } catch (e) { return ""; }
  }

  function shouldUseCloudMediaRecorder() {
    return (
      isIOSDevice() &&
      Boolean(getGasApiUrl()) &&
      Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) &&
      typeof window.MediaRecorder === "function"
    );
  }

  function pickBestRecorderMimeType() {
    if (typeof window.MediaRecorder !== "function" || typeof window.MediaRecorder.isTypeSupported !== "function") {
      return "";
    }
    const candidates = [
      "audio/mp4",
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/aac",
      "audio/ogg;codecs=opus"
    ];
    for (let i = 0; i < candidates.length; i++) {
      try {
        if (window.MediaRecorder.isTypeSupported(candidates[i])) return candidates[i];
      } catch (e) {}
    }
    return "";
  }

  function stopActiveMediaTracks() {
    if (activeMediaStream) {
      try { activeMediaStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      activeMediaStream = null;
    }
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || "");
        const idx = res.indexOf(",");
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error("讀取錄音檔失敗"));
      reader.readAsDataURL(blob);
    });
  }

  // ================= TTS 語音朗讀 =================
  function loadEnglishVoice() {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return cachedEnVoice;
    cachedEnVoice =
      voices.find(v => /^en[-_]US$/i.test(v.lang) && /samantha|alex|ava|allison|nicky/i.test(v.name)) ||
      voices.find(v => /^en[-_]US$/i.test(v.lang) && v.localService) ||
      voices.find(v => /^en[-_]US$/i.test(v.lang)) ||
      voices.find(v => /^en/i.test(v.lang)) ||
      null;
    return cachedEnVoice;
  }

  if ("speechSynthesis" in window) {
    loadEnglishVoice();
    if ("onvoiceschanged" in window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = loadEnglishVoice;
    }
  }

  function cancelTTS() {
    ttsSpeakSeq++;
    if (speakTimer) {
      clearTimeout(speakTimer);
      speakTimer = null;
    }
    if (ttsAudio) {
      try {
        ttsAudio.pause();
        ttsAudio.currentTime = 0;
      } catch (e) {}
    }
    if ("speechSynthesis" in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  }

  function ensureTtsAudioElement() {
    if (!ttsAudio) {
      ttsAudio = new Audio();
      ttsAudio.preload = "auto";
      ttsAudio.playsInline = true;
    }
    if (!ttsAudioUnlocked) {
      ttsAudioUnlocked = true;
      try {
        ttsAudio.src = SILENT_WAV_DATA_URI;
        const p = ttsAudio.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } catch (e) {}
    }
    return ttsAudio;
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function wrapPcmAsWavBlob(pcmBytes, sampleRate) {
    const sr = Number(sampleRate) || 24000;
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = sr * numChannels * (bitsPerSample / 8);
    const blockAlign = numChannels * (bitsPerSample / 8);
    const dataSize = pcmBytes.byteLength;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sr, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeStr(36, "data");
    view.setUint32(40, dataSize, true);

    new Uint8Array(buffer, 44).set(pcmBytes);
    return new Blob([buffer], { type: "audio/wav" });
  }

  function buildAudioBlob(audioBase64, mimeType) {
    const rawMime = String(mimeType || "audio/L16;codec=pcm;rate=24000");
    const lower = rawMime.toLowerCase();
    const bytes = base64ToBytes(audioBase64);
    if (lower.includes("pcm") || lower.includes("l16")) {
      const rateMatch = lower.match(/rate=(\d+)/);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
      return wrapPcmAsWavBlob(bytes, sampleRate);
    }
    const cleanMime = rawMime.split(";")[0].trim() || "audio/wav";
    return new Blob([bytes], { type: cleanMime });
  }

  function cacheAudioUrl(key, url) {
    if (ttsAudioCache.size >= 80) {
      const firstKey = ttsAudioCache.keys().next().value;
      const oldUrl = ttsAudioCache.get(firstKey);
      if (oldUrl) {
        try { URL.revokeObjectURL(oldUrl); } catch (e) {}
      }
      ttsAudioCache.delete(firstKey);
    }
    ttsAudioCache.set(key, url);
  }

  function fetchGeminiTtsUrl(text) {
    const cacheKey = String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
    // ① 先查本次頁面記憶體快取（0ms，重整後清空）
    if (ttsAudioCache.has(cacheKey)) {
      return Promise.resolve(ttsAudioCache.get(cacheKey));
    }
    if (ttsPendingMap.has(cacheKey)) {
      return ttsPendingMap.get(cacheKey);
    }

    // ② 向 Google Apps Script 請求（後端會先查 Google Drive，沒有才呼叫 Gemini 並存回 Drive）
    const apiUrl = getGasApiUrl();
    if (!apiUrl) return Promise.reject(new Error("no GAS_API_URL"));

    const promise = fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "tts_audio",
        text: text
      })
    })
      .then(res => res.json())
      .then(data => {
        if (!data || !data.ok || !data.audioBase64) {
          throw new Error((data && data.error) || "TTS failed");
        }
        const blob = buildAudioBlob(data.audioBase64, data.mimeType);
        const blobUrl = URL.createObjectURL(blob);
        cacheAudioUrl(cacheKey, blobUrl);
        return blobUrl;
      })
      .finally(() => {
        ttsPendingMap.delete(cacheKey);
      });

    ttsPendingMap.set(cacheKey, promise);
    return promise;
  }

  function speakWithBrowserTTS(text, rate = 1.0) {
    if (!("speechSynthesis" in window) || !text) return;
    const synth = window.speechSynthesis;
    if (speakTimer) {
      clearTimeout(speakTimer);
      speakTimer = null;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    const voice = cachedEnVoice || loadEnglishVoice();
    if (voice) utterance.voice = voice;
    utterance.lang = (voice && voice.lang) ? voice.lang : "en-US";
    utterance.rate = rate;
    utterance.volume = 1.0;
    currentUtterance = utterance;

    utterance.onend = () => { if (currentUtterance === utterance) currentUtterance = null; };
    utterance.onerror = () => { if (currentUtterance === utterance) currentUtterance = null; };

    if (synth.paused) synth.resume();
    if (synth.speaking || synth.pending) {
      synth.cancel();
      speakTimer = setTimeout(() => {
        if (synth.paused) synth.resume();
        synth.speak(utterance);
      }, 60);
    } else {
      synth.speak(utterance);
    }
  }

  function speakText(text, rate = 1.0) {
    const cleanText = String(text || "").trim();
    if (!cleanText) return;

    const apiUrl = getGasApiUrl();
    if (!apiUrl) {
      cancelTTS();
      speakWithBrowserTTS(cleanText, rate);
      return;
    }

    cancelTTS();
    const mySeq = ttsSpeakSeq;
    const audio = ensureTtsAudioElement();
    const safeRate = Math.max(0.5, Math.min(2.0, Number(rate) || 1.0));

    fetchGeminiTtsUrl(cleanText)
      .then(blobUrl => {
        if (mySeq !== ttsSpeakSeq) return;
        if ("preservesPitch" in audio) audio.preservesPitch = true;
        else if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = true;
        audio.defaultPlaybackRate = safeRate;
        audio.src = blobUrl;
        audio.playbackRate = safeRate;
        audio.volume = 1.0;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {
            if (mySeq === ttsSpeakSeq) speakWithBrowserTTS(cleanText, safeRate);
          });
        }
      })
      .catch(() => {
        if (mySeq === ttsSpeakSeq) speakWithBrowserTTS(cleanText, safeRate);
      });
  }

  function initIosAudioTip() {
    if (isIOSDevice()) {
      const tip = document.getElementById("ios-audio-tip");
      if (tip) tip.classList.remove("hidden");
    }
  }

  // ================= STT 麥克風語音辨識 =================
  function resetMicButton(label = "🎤 開始收音", withCooldown = false, customCooldownMs) {
    const micBtn = document.getElementById("mic-btn");
    if (!micBtn) return;
    micBtn.classList.remove("recording");

    if (cooldownTimer) {
      clearTimeout(cooldownTimer);
      cooldownTimer = null;
    }

    if (withCooldown) {
      const cooldownMs = typeof customCooldownMs === "number"
        ? customCooldownMs
        : (isIOSDevice() ? 600 : 450);
      isCoolingDown = true;
      micBtn.disabled = true;
      micBtn.textContent = "⏳ 麥克風準備中...";
      cooldownTimer = setTimeout(() => {
        cooldownTimer = null;
        isCoolingDown = false;
        micBtn.disabled = false;
        micBtn.textContent = label;
      }, cooldownMs);
    } else {
      isCoolingDown = false;
      micBtn.disabled = false;
      micBtn.textContent = label;
    }
  }

  function clearSpeechTimers() {
    if (stopSafetyTimer) {
      clearTimeout(stopSafetyTimer);
      stopSafetyTimer = null;
    }
    if (cooldownTimer) {
      clearTimeout(cooldownTimer);
      cooldownTimer = null;
    }
    if (startDelayTimer) {
      clearTimeout(startDelayTimer);
      startDelayTimer = null;
    }
    if (mediaMaxTimer) {
      clearTimeout(mediaMaxTimer);
      mediaMaxTimer = null;
    }
  }

  function cancelRecognition() {
    recordingSessionId++;
    clearSpeechTimers();
    isRecording = false;
    isStopping = false;
    isCoolingDown = false;
    isPreparingStart = false;
    recordingStartedAt = 0;
    recordedFinalTranscript = "";
    recordedInterimTranscript = "";
    recordedAltTranscripts = [];
    gotAudioStart = false;
    gotSoundStart = false;
    speechHasError = false;
    if (activeMediaRecorder) {
      const oldRec = activeMediaRecorder;
      activeMediaRecorder = null;
      activeMediaChunks = [];
      try {
        oldRec.ondataavailable = null;
        oldRec.onstop = null;
        oldRec.onerror = null;
        if (oldRec.state !== "inactive") oldRec.stop();
      } catch (e) {}
    }
    stopActiveMediaTracks();
    if (activeRecognition) {
      const old = activeRecognition;
      activeRecognition = null;
      try {
        old.onaudiostart = null;
        old.onsoundstart = null;
        old.onspeechstart = null;
        old.onresult = null;
        old.onerror = null;
        old.onend = null;
        old.abort();
      } catch (e) {}
    }
    if (window.PronunciationCoach) window.PronunciationCoach.stopMicTest();
    resetMicButton("🎤 開始收音", false);
  }

  function resetStageAttempts() {
    speakAttempts = 0;
  }

  function getStageAttempts() {
    return speakAttempts;
  }

  function setStageAttempts(count) {
    speakAttempts = Math.max(0, Number(count) || 0);
    revealAssistIfNeeded();
  }

  function getFullLiveTranscript() {
    return [recordedFinalTranscript, recordedInterimTranscript]
      .map(s => (s || "").trim())
      .filter(Boolean)
      .join(" ")
      .trim();
  }

  function revealAssistIfNeeded() {
    if (speakAttempts >= 3) {
      const assistBtn = document.getElementById("btn-speak-assist");
      if (assistBtn) assistBtn.classList.remove("hidden");
    }
  }

  function getDiagTag(errCode) {
    let reloads = 0;
    try { reloads = Number(sessionStorage.getItem("kids_eng_ios_reload_count_v1") || "0") || 0; } catch (e) {}
    const elapsed = recordingStartedAt ? (Date.now() - recordingStartedAt) : lastRecordingDurationMs;
    return `[diag a=${gotAudioStart ? 1 : 0} s=${gotSoundStart ? 1 : 0} e=${errCode || "none"} r=${reloads} t=${elapsed}ms]`;
  }

  function evaluateTranscript(transcript, ctx, altTranscripts) {
    const targetEn = ctx.getTargetSentence();
    if (!targetEn) return;

    const candidates = [];
    const seen = new Set();
    [transcript, ...(Array.isArray(altTranscripts) ? altTranscripts : [])].forEach(t => {
      const clean = String(t || "").trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        candidates.push(clean);
      }
    });

    if (!candidates.length) {
      speakAttempts++;
      if (window.PronunciationCoach) window.PronunciationCoach.clearCard("speak-compare-box");
      let diagMsg = "";
      const tag = getDiagTag("empty");
      if (!gotAudioStart) {
        diagMsg = `❌ 瀏覽器未能啟動麥克風串流（第 ${speakAttempts} 次）。請稍候一秒再按「🎤 再念一次」，或檢查網址列左側權限。${tag}`;
      } else if (!gotSoundStart) {
        diagMsg = `❌ 麥克風已開啟，但未收到音量（第 ${speakAttempts} 次）！請靠近麥克風大聲念，或點上方「🎚️ 測試麥克風音量」確認。${tag}`;
      } else {
        diagMsg = `❌ 有偵測到聲音，但瀏覽器未轉出英文字（第 ${speakAttempts} 次）。請確認使用 Google Chrome 或 Safari，念完停半秒再按結束！${tag}`;
      }
      ctx.showFeedback("speak-feedback", diagMsg, false);
      revealAssistIfNeeded();
      resetMicButton("🎤 再念一次", true);
      return;
    }

    if (window.PronunciationCoach) {
      let bestTranscript = candidates[0];
      let evalRes = window.PronunciationCoach.evaluate(targetEn, bestTranscript);
      for (let i = 1; i < candidates.length; i++) {
        const candRes = window.PronunciationCoach.evaluate(targetEn, candidates[i]);
        if (
          candRes.pct > evalRes.pct ||
          (candRes.pct === evalRes.pct && candRes.matchedCount > evalRes.matchedCount)
        ) {
          bestTranscript = candidates[i];
          evalRes = candRes;
        }
      }

      if (evalRes.passed) {
        if (window.LearningTracker) window.LearningTracker.recordSpeechScore(evalRes.ratio);
        ctx.showFeedback(
          "speak-feedback",
          `✅ 發音達標！聽到：「${bestTranscript}」（準確度 ${evalRes.pct}%，門檻 ${evalRes.thresholdPct}%）`,
          true
        );
        resetMicButton("🎤 想挑戰更高分可再念一次", true);
      } else {
        speakAttempts++;
        ctx.showFeedback(
          "speak-feedback",
          `⚠️ 聽到：「${bestTranscript}」（準確度 ${evalRes.pct}%，需達 ${evalRes.thresholdPct}% 過關｜第 ${speakAttempts} 次嘗試）`,
          false
        );
        revealAssistIfNeeded();
        resetMicButton("🎤 再念一次", true);
      }

      window.PronunciationCoach.renderCard("speak-compare-box", evalRes, {
        onSpeakWord: (w) => speakText(w, 0.8),
        onSpeakSentence: (rate) => speakText(targetEn, rate),
        onNextStage: ctx.onNextStage
      });
    }
  }

  function startRecognitionNow(ctx, SpeechRecognition) {
    try {
      const micBtn = document.getElementById("mic-btn");
      const wasSpeakingTTS = !!(
        "speechSynthesis" in window &&
        (window.speechSynthesis.speaking || window.speechSynthesis.pending)
      );
      cancelTTS();

      // iOS Safari 剛中斷 TTS 朗讀時，AVAudioSession 尚未從播放切回錄音，立即 start() 容易觸發 aborted
      if (isIOSDevice() && wasSpeakingTTS) {
        ctx.showFeedback("speak-feedback", "⏹️ 已停止語音朗讀，請等 1 秒再點「🎤 再念一次」開始收音！", true);
        resetMicButton("🎤 再念一次", true, 900);
        return;
      }

      const isIOS = isIOSDevice();
      const isMobile = isMobileDevice();
      const stopHint = isMobile ? "念完會自動結束，也可再按一次停止" : "念完再按一次紅色按鈕結束";

      const recognition = new SpeechRecognition();
      recognition.lang = "en-US";
      recognition.continuous = !isMobile;
      recognition.interimResults = true;
      recognition.maxAlternatives = isIOS ? 1 : 3;

      activeRecognition = recognition;
      isRecording = true;
      isStopping = false;
      recordingStartedAt = Date.now();
      recordedFinalTranscript = "";
      recordedInterimTranscript = "";
      recordedAltTranscripts = [];
      gotAudioStart = false;
      gotSoundStart = false;
      speechHasError = false;

      if (micBtn) {
        micBtn.classList.add("recording");
        micBtn.disabled = false;
        micBtn.textContent = isMobile
          ? "⏹️ 收音中...（念完會自動結束）"
          : "⏹️ 收音中...（念完再按一次結束）";
      }
      if (window.PronunciationCoach) window.PronunciationCoach.clearCard("speak-compare-box");
      ctx.showFeedback("speak-feedback", "⏳ 正在啟動麥克風...", true);

      recognition.onaudiostart = () => {
        if (activeRecognition !== recognition) return;
        gotAudioStart = true;
        if (!getFullLiveTranscript()) {
          ctx.showFeedback("speak-feedback", `🎙️ 麥克風收音中！請大聲念出英文句子，${stopHint}。`, true);
        }
      };

      recognition.onsoundstart = () => {
        if (activeRecognition !== recognition) return;
        gotSoundStart = true;
        if (!getFullLiveTranscript()) {
          ctx.showFeedback("speak-feedback", `🟢 已偵測到聲音，正在辨識英文字...（${stopHint}）`, true);
        }
      };

      recognition.onspeechstart = () => {
        if (activeRecognition !== recognition) return;
        gotSoundStart = true;
      };

      recognition.onresult = (event) => {
        if (activeRecognition !== recognition) return;
        gotSoundStart = true;
        let finalText = "";
        let interimText = "";
        const maxAlts = 3;
        const altFinals = new Array(maxAlts).fill("");
        const altInterims = new Array(maxAlts).fill("");

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const primaryPiece = (res[0] && res[0].transcript) || "";
          if (res.isFinal) finalText += primaryPiece + " ";
          else interimText += primaryPiece;

          for (let a = 0; a < maxAlts; a++) {
            const altPiece = (res[a] && res[a].transcript) || primaryPiece;
            if (res.isFinal) altFinals[a] += altPiece + " ";
            else altInterims[a] += altPiece;
          }
        }

        recordedFinalTranscript = finalText.trim();
        recordedInterimTranscript = interimText.trim();
        recordedAltTranscripts = altFinals
          .map((f, idx) => [f.trim(), altInterims[idx].trim()].filter(Boolean).join(" ").trim())
          .filter(Boolean);

        const preview = getFullLiveTranscript();
        if (preview) {
          ctx.showFeedback("speak-feedback", `🟢 聽到：「${preview}」（${stopHint}）`, true);
        }
      };

      recognition.onerror = (event) => {
        if (activeRecognition !== recognition) return;
        const err = event && event.error ? event.error : "unknown";
        if (err === "aborted" && (!isRecording || isStopping)) return;
        if ((err === "no-speech" || err === "aborted") && getFullLiveTranscript()) return;

        if (stopSafetyTimer) { clearTimeout(stopSafetyTimer); stopSafetyTimer = null; }
        speechHasError = true;
        speakAttempts++;

        const tag = getDiagTag(err);
        if (err === "not-allowed" || err === "service-not-allowed") {
          ctx.showFeedback("speak-feedback", `❌ 麥克風權限被阻擋（${err}），請點網址列左側鎖頭允許麥克風權限，或點下方輔助按鈕過關。${tag}`, false);
          const assistBtn = document.getElementById("btn-speak-assist");
          if (assistBtn) assistBtn.classList.remove("hidden");
        } else if (err === "audio-capture") {
          ctx.showFeedback("speak-feedback", `❌ 找不到可用麥克風（audio-capture），請檢查電腦／手機麥克風裝置設定。${tag}`, false);
          revealAssistIfNeeded();
        } else if (err === "network") {
          ctx.showFeedback("speak-feedback", `❌ 瀏覽器語音辨識網路服務連線失敗（network），請確認使用 Google Chrome 或 Safari 且網路正常。${tag}`, false);
          revealAssistIfNeeded();
        } else if (err === "no-speech") {
          ctx.showFeedback("speak-feedback", `❌ 沒有偵測到語音（第 ${speakAttempts} 次嘗試），請按「再念一次」後直接開口大聲念出句子！${tag}`, false);
          revealAssistIfNeeded();
        } else if (err === "aborted") {
          ctx.showFeedback("speak-feedback", `❌ 麥克風剛被系統重置（aborted，第 ${speakAttempts} 次嘗試），請稍候 1 秒再按「再念一次」！${tag}`, false);
          revealAssistIfNeeded();
        } else {
          ctx.showFeedback("speak-feedback", `❌ 收音發生錯誤（${err}，第 ${speakAttempts} 次嘗試），請再試一次！${tag}`, false);
          revealAssistIfNeeded();
        }
      };

      recognition.onend = () => {
        if (activeRecognition !== recognition) return;
        if (stopSafetyTimer) { clearTimeout(stopSafetyTimer); stopSafetyTimer = null; }

        const finalTranscript = getFullLiveTranscript();
        const altCandidates = recordedAltTranscripts.slice();
        const hadError = speechHasError;

        // 明確解除舊實例事件綁定，避免 iOS WebKit 殘留回呼干擾下一次收音
        try {
          recognition.onaudiostart = null;
          recognition.onsoundstart = null;
          recognition.onspeechstart = null;
          recognition.onresult = null;
          recognition.onerror = null;
          recognition.onend = null;
        } catch (e) {}

        activeRecognition = null;
        isRecording = false;
        isStopping = false;
        lastRecordingDurationMs = recordingStartedAt ? (Date.now() - recordingStartedAt) : 0;
        recordingStartedAt = 0;
        recordedFinalTranscript = "";
        recordedInterimTranscript = "";
        recordedAltTranscripts = [];

        if (hadError && !finalTranscript) {
          resetMicButton("🎤 再念一次", true, isIOSDevice() ? 1500 : 450);
          return;
        }
        evaluateTranscript(finalTranscript, ctx, altCandidates);
      };

      recognition.start();
    } catch (e) {
      clearSpeechTimers();
      activeRecognition = null;
      isRecording = false;
      isStopping = false;
      isPreparingStart = false;
      recordingStartedAt = 0;
      resetMicButton("🎤 開始收音", false);
      ctx.showFeedback("speak-feedback", `❌ 啟動收音失敗：${e && e.message ? e.message : e}`, false);
    }
  }

  // ================= iOS MediaRecorder + Gemini 雲端辨識 =================
  async function startCloudRecorder(ctx) {
    const micBtn = document.getElementById("mic-btn");
    const mySession = ++recordingSessionId;
    isPreparingStart = true;
    if (window.PronunciationCoach) window.PronunciationCoach.stopMicTest();
    cancelTTS();

    if (micBtn) {
      micBtn.disabled = true;
      micBtn.textContent = "⏳ 正在啟動麥克風...";
    }
    if (window.PronunciationCoach) window.PronunciationCoach.clearCard("speak-compare-box");
    ctx.showFeedback("speak-feedback", "⏳ 正在開啟麥克風...", true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (mySession !== recordingSessionId) {
        try { stream.getTracks().forEach(t => t.stop()); } catch (e) {}
        return;
      }

      const preferredMime = pickBestRecorderMimeType();
      let recorder = null;
      try {
        const recOpts = { audioBitsPerSecond: 24000 };
        if (preferredMime) recOpts.mimeType = preferredMime;
        recorder = new MediaRecorder(stream, recOpts);
      } catch (optErr) {
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);
      }

      activeMediaStream = stream;
      activeMediaRecorder = recorder;
      activeMediaChunks = [];
      activeMediaMimeType = (recorder.mimeType || preferredMime || "audio/mp4").split(";")[0].trim();

      isPreparingStart = false;
      isRecording = true;
      isStopping = false;
      recordingStartedAt = Date.now();
      gotAudioStart = true;
      gotSoundStart = true;
      speechHasError = false;

      recorder.ondataavailable = (ev) => {
        if (mySession !== recordingSessionId) return;
        if (ev && ev.data && ev.data.size > 0) {
          activeMediaChunks.push(ev.data);
        }
      };

      recorder.onerror = () => {
        if (mySession !== recordingSessionId) return;
        clearSpeechTimers();
        stopActiveMediaTracks();
        activeMediaRecorder = null;
        activeMediaChunks = [];
        isRecording = false;
        isStopping = false;
        speakAttempts++;
        ctx.showFeedback("speak-feedback", `❌ 錄音裝置發生錯誤（第 ${speakAttempts} 次嘗試），請再試一次！`, false);
        revealAssistIfNeeded();
        resetMicButton("🎤 再念一次", true);
      };

      recorder.onstop = async () => {
        clearSpeechTimers();
        stopActiveMediaTracks();
        const chunks = activeMediaChunks.slice();
        const mimeType = activeMediaMimeType || "audio/mp4";
        activeMediaRecorder = null;
        activeMediaChunks = [];
        lastRecordingDurationMs = recordingStartedAt ? (Date.now() - recordingStartedAt) : 0;
        recordingStartedAt = 0;

        if (mySession !== recordingSessionId) return;

        if (!chunks.length) {
          isRecording = false;
          isStopping = false;
          gotSoundStart = false;
          evaluateTranscript("", ctx, []);
          return;
        }

        if (micBtn) {
          micBtn.classList.remove("recording");
          micBtn.disabled = true;
          micBtn.textContent = "⏳ AI 正在辨識發音...";
        }
        ctx.showFeedback("speak-feedback", "⏳ 正在辨識你的英文發音，請稍候 1～2 秒...", true);

        try {
          const blob = new Blob(chunks, { type: mimeType });
          const base64 = await blobToBase64(blob);
          if (mySession !== recordingSessionId) return;

          const apiUrl = getGasApiUrl();
          const resp = await fetch(apiUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
              action: "transcribe_audio",
              mimeType: mimeType,
              audioBase64: base64
            })
          });
          const data = await resp.json();
          if (mySession !== recordingSessionId) return;

          isRecording = false;
          isStopping = false;

          if (!data || !data.ok) {
            speakAttempts++;
            const errMsg = (data && data.error) ? data.error : "雲端語音辨識失敗";
            ctx.showFeedback("speak-feedback", `❌ ${errMsg}`, false);
            revealAssistIfNeeded();
            resetMicButton("🎤 再念一次", true);
            return;
          }

          const transcript = String(data.transcript || "").trim();
          if (!transcript) gotSoundStart = false;
          evaluateTranscript(transcript, ctx, []);
        } catch (err) {
          if (mySession !== recordingSessionId) return;
          isRecording = false;
          isStopping = false;
          speakAttempts++;
          ctx.showFeedback(
            "speak-feedback",
            `❌ 雲端語音辨識連線失敗（${err && err.message ? err.message : err}），請確認網路後再試一次！`,
            false
          );
          revealAssistIfNeeded();
          resetMicButton("🎤 再念一次", true);
        }
      };

      recorder.start(250);

      if (micBtn) {
        micBtn.classList.add("recording");
        micBtn.disabled = false;
        micBtn.textContent = "⏹️ 收音中...（念完再按一次結束）";
      }
      ctx.showFeedback("speak-feedback", "🎙️ 麥克風收音中！請大聲念出英文句子，念完再按一次紅色按鈕結束。", true);

      // 安全上限：最長錄音 15 秒自動停止
      mediaMaxTimer = setTimeout(() => {
        mediaMaxTimer = null;
        if (mySession === recordingSessionId && isRecording && !isStopping && activeMediaRecorder) {
          stopCloudRecorder();
        }
      }, 15000);
    } catch (err) {
      if (mySession !== recordingSessionId) return;
      clearSpeechTimers();
      stopActiveMediaTracks();
      activeMediaRecorder = null;
      activeMediaChunks = [];
      isPreparingStart = false;
      isRecording = false;
      isStopping = false;
      speakAttempts++;
      ctx.showFeedback(
        "speak-feedback",
        `❌ 無法開啟麥克風（${err && err.message ? err.message : err}），請允許麥克風權限後再試一次！`,
        false
      );
      const assistBtn = document.getElementById("btn-speak-assist");
      if (assistBtn) assistBtn.classList.remove("hidden");
      resetMicButton("🎤 再念一次", true);
    }
  }

  function stopCloudRecorder() {
    if (!activeMediaRecorder || isStopping) return;
    isStopping = true;
    const micBtn = document.getElementById("mic-btn");
    if (micBtn) {
      micBtn.disabled = true;
      micBtn.textContent = "⏳ 正在處理錄音...";
    }
    try {
      if (activeMediaRecorder.state !== "inactive") {
        activeMediaRecorder.stop();
      }
    } catch (e) {
      cancelRecognition();
    }
  }

  function toggleRecognition(ctx) {
    try {
      const micBtn = document.getElementById("mic-btn");
      if (isCoolingDown || isStopping || isPreparingStart) return;

      // iPhone / iPad：使用 MediaRecorder 錄音 + Gemini 雲端語音轉文字（徹底避開 Safari 第二次靜音 Bug）
      if (shouldUseCloudMediaRecorder()) {
        if (isRecording) {
          if ((Date.now() - recordingStartedAt) < 550) return;
          stopCloudRecorder();
        } else {
          startCloudRecorder(ctx);
        }
        return;
      }

      if (isRecording) {
        // 避免剛按下開始時誤連點兩下，在麥克風尚未啟動前就立刻中斷
        if (!gotAudioStart && (Date.now() - recordingStartedAt) < 650) return;

        isStopping = true;
        if (micBtn) {
          micBtn.disabled = true;
          micBtn.textContent = "⏳ 正在完成辨識...";
        }

        stopSafetyTimer = setTimeout(() => {
          stopSafetyTimer = null;
          if (isRecording || isStopping) {
            const fallbackText = getFullLiveTranscript();
            const fallbackAlts = recordedAltTranscripts.slice();
            const stale = activeRecognition;
            activeRecognition = null;
            isRecording = false;
            isStopping = false;
            recordingStartedAt = 0;
            recordedFinalTranscript = "";
            recordedInterimTranscript = "";
            recordedAltTranscripts = [];
            if (stale) {
              try {
                stale.onaudiostart = null;
                stale.onsoundstart = null;
                stale.onspeechstart = null;
                stale.onresult = null;
                stale.onerror = null;
                stale.onend = null;
                stale.abort();
              } catch (e) {}
            }
            evaluateTranscript(fallbackText, ctx, fallbackAlts);
          }
        }, 6000);

        if (activeRecognition) {
          try {
            activeRecognition.stop();
          } catch (e) {
            if (stopSafetyTimer) { clearTimeout(stopSafetyTimer); stopSafetyTimer = null; }
            const fallbackText = getFullLiveTranscript();
            const fallbackAlts = recordedAltTranscripts.slice();
            activeRecognition = null;
            isRecording = false;
            isStopping = false;
            recordingStartedAt = 0;
            evaluateTranscript(fallbackText, ctx, fallbackAlts);
          }
        }
        return;
      }

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        speakAttempts++;
        ctx.showFeedback("speak-feedback", "❌ 此瀏覽器不支援語音辨識，請改用 Google Chrome 或 Safari，或點下方輔助按鈕進入下一關。", false);
        const assistBtn = document.getElementById("btn-speak-assist");
        if (assistBtn) assistBtn.classList.remove("hidden");
        return;
      }

      const wasMicTesting = !!(
        window.PronunciationCoach &&
        typeof window.PronunciationCoach.isMicTesting === "function" &&
        window.PronunciationCoach.isMicTesting()
      );
      if (window.PronunciationCoach) window.PronunciationCoach.stopMicTest();

      if (wasMicTesting) {
        if (isIOSDevice()) {
          ctx.showFeedback("speak-feedback", "⏹️ 已關閉麥克風測試，請再點一次「🎤 開始收音」開始念英文！", true);
          resetMicButton("🎤 開始收音", true);
          return;
        }
        isPreparingStart = true;
        if (micBtn) {
          micBtn.disabled = true;
          micBtn.textContent = "⏳ 正在切換麥克風...";
        }
        ctx.showFeedback("speak-feedback", "⏳ 正在釋放測試麥克風，即將開始收音...", true);
        startDelayTimer = setTimeout(() => {
          startDelayTimer = null;
          isPreparingStart = false;
          startRecognitionNow(ctx, SpeechRecognition);
        }, 260);
        return;
      }

      startRecognitionNow(ctx, SpeechRecognition);
    } catch (e) {
      clearSpeechTimers();
      activeRecognition = null;
      isRecording = false;
      isStopping = false;
      isPreparingStart = false;
      recordingStartedAt = 0;
      resetMicButton("🎤 開始收音", false);
      ctx.showFeedback("speak-feedback", `❌ 啟動收音失敗：${e && e.message ? e.message : e}`, false);
    }
  }

  window.addEventListener("pagehide", cancelRecognition);

  window.SpeechEngine = {
    speakText: speakText,
    initIosAudioTip: initIosAudioTip,
    isIOSDevice: isIOSDevice,
    isRecording: function () { return isRecording || isPreparingStart; },
    resetStageAttempts: resetStageAttempts,
    getStageAttempts: getStageAttempts,
    setStageAttempts: setStageAttempts,
    cancelRecognition: cancelRecognition,
    toggleRecognition: toggleRecognition
  };
})();
