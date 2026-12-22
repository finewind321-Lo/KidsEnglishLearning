/**
 * 語音合成朗讀 (TTS) 與語音辨識收音 (STT) 模組 (js/speech-engine.js)
 * - 統一管理 EngL1 / EngL2 的發音播放與第 2 關麥克風收音
 * - 內建 iOS Safari 語音載入相容、行動裝置單次模式、以及 onend 後 450ms 硬體釋放冷卻保護（解決第二次重錄鎖死問題）
 */
(function () {
  let cachedEnVoice = null;
  let currentUtterance = null;
  let speakTimer = null;

  let activeRecognition = null;
  let isRecording = false;
  let isStopping = false;
  let isCoolingDown = false;
  let isPreparingStart = false;
  let iosHasCompletedOnce = false;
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
    if (speakTimer) {
      clearTimeout(speakTimer);
      speakTimer = null;
    }
    if ("speechSynthesis" in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  }

  function speakText(text, rate = 1.0) {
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
  }

  function cancelRecognition() {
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

  function needsIosFreshReset() {
    return isIOSDevice() && iosHasCompletedOnce;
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
      resetMicButton(needsIosFreshReset() ? "🎤 重置麥克風再念一次" : "🎤 再念一次", true);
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
        resetMicButton(needsIosFreshReset() ? "🎤 重置麥克風再挑戰" : "🎤 想挑戰更高分可再念一次", true);
      } else {
        speakAttempts++;
        ctx.showFeedback(
          "speak-feedback",
          `⚠️ 聽到：「${bestTranscript}」（準確度 ${evalRes.pct}%，需達 ${evalRes.thresholdPct}% 過關｜第 ${speakAttempts} 次嘗試）`,
          false
        );
        revealAssistIfNeeded();
        resetMicButton(needsIosFreshReset() ? "🎤 重置麥克風再念一次" : "🎤 再念一次", true);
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
        if (isIOSDevice()) iosHasCompletedOnce = true;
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
        if (isIOSDevice()) iosHasCompletedOnce = true;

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

  function toggleRecognition(ctx) {
    try {
      const micBtn = document.getElementById("mic-btn");
      if (isCoolingDown || isStopping || isPreparingStart) return;

      // iPhone Safari 同一頁面第二次收音容易被系統靜音，按下同顆按鈕時無縫重置回第一次乾淨狀態
      if (!isRecording && needsIosFreshReset() && ctx && typeof ctx.onIosResetMic === "function") {
        if (micBtn) {
          micBtn.disabled = true;
          micBtn.textContent = "⏳ 正在重置麥克風...";
        }
        ctx.onIosResetMic();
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
    needsIosFreshReset: needsIosFreshReset,
    isRecording: function () { return isRecording || isPreparingStart; },
    resetStageAttempts: resetStageAttempts,
    getStageAttempts: getStageAttempts,
    setStageAttempts: setStageAttempts,
    cancelRecognition: cancelRecognition,
    toggleRecognition: toggleRecognition
  };
})();
