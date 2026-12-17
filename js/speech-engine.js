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
  let recordedFinalTranscript = "";
  let recordedInterimTranscript = "";
  let gotAudioStart = false;
  let gotSoundStart = false;
  let speechHasError = false;
  let stopSafetyTimer = null;
  let cooldownTimer = null;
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
  function resetMicButton(label = "🎤 開始收音", withCooldown = false) {
    const micBtn = document.getElementById("mic-btn");
    if (!micBtn) return;
    micBtn.classList.remove("recording");

    if (cooldownTimer) {
      clearTimeout(cooldownTimer);
      cooldownTimer = null;
    }

    if (withCooldown) {
      isCoolingDown = true;
      micBtn.disabled = true;
      micBtn.textContent = "⏳ 麥克風準備中...";
      cooldownTimer = setTimeout(() => {
        cooldownTimer = null;
        isCoolingDown = false;
        micBtn.disabled = false;
        micBtn.textContent = label;
      }, 450);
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
  }

  function cancelRecognition() {
    clearSpeechTimers();
    isRecording = false;
    isStopping = false;
    isCoolingDown = false;
    recordedFinalTranscript = "";
    recordedInterimTranscript = "";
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

  function evaluateTranscript(transcript, ctx) {
    const targetEn = ctx.getTargetSentence();
    if (!targetEn) return;

    if (!transcript) {
      speakAttempts++;
      if (window.PronunciationCoach) window.PronunciationCoach.clearCard("speak-compare-box");
      let diagMsg = "";
      if (!gotAudioStart) {
        diagMsg = `❌ 瀏覽器未能啟動麥克風串流（第 ${speakAttempts} 次）。請稍候一秒再按「🎤 再念一次」，或檢查網址列左側權限。`;
      } else if (!gotSoundStart) {
        diagMsg = `❌ 麥克風已開啟，但未收到音量（第 ${speakAttempts} 次）！請靠近麥克風大聲念，或點上方「🎚️ 測試麥克風音量」確認。`;
      } else {
        diagMsg = `❌ 有偵測到聲音，但瀏覽器未轉出英文字（第 ${speakAttempts} 次）。請確認使用 Google Chrome 或 Safari，念完停半秒再按結束！`;
      }
      ctx.showFeedback("speak-feedback", diagMsg, false);
      revealAssistIfNeeded();
      resetMicButton("🎤 再念一次", true);
      return;
    }

    if (window.PronunciationCoach) {
      const evalRes = window.PronunciationCoach.evaluate(targetEn, transcript);
      if (evalRes.passed) {
        if (window.LearningTracker) window.LearningTracker.recordSpeechScore(evalRes.ratio);
        ctx.showFeedback(
          "speak-feedback",
          `✅ 發音達標！聽到：「${transcript}」（準確度 ${evalRes.pct}%，門檻 ${evalRes.thresholdPct}%）`,
          true
        );
        resetMicButton("🎤 想挑戰更高分可再念一次", true);
      } else {
        speakAttempts++;
        ctx.showFeedback(
          "speak-feedback",
          `⚠️ 聽到：「${transcript}」（準確度 ${evalRes.pct}%，需達 ${evalRes.thresholdPct}% 過關｜第 ${speakAttempts} 次嘗試）`,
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

  function toggleRecognition(ctx) {
    try {
      const micBtn = document.getElementById("mic-btn");
      if (isCoolingDown || isStopping) return;

      if (isRecording) {
        isStopping = true;
        micBtn.disabled = true;
        micBtn.textContent = "⏳ 正在完成辨識...";

        stopSafetyTimer = setTimeout(() => {
          stopSafetyTimer = null;
          if (isRecording || isStopping) {
            const fallbackText = getFullLiveTranscript();
            const stale = activeRecognition;
            activeRecognition = null;
            isRecording = false;
            isStopping = false;
            if (stale) {
              try { stale.onend = null; stale.onerror = null; stale.onresult = null; stale.stop(); } catch (e) {}
            }
            evaluateTranscript(fallbackText, ctx);
          }
        }, 6000);

        if (activeRecognition) {
          try {
            activeRecognition.stop();
          } catch (e) {
            if (stopSafetyTimer) { clearTimeout(stopSafetyTimer); stopSafetyTimer = null; }
            const fallbackText = getFullLiveTranscript();
            activeRecognition = null;
            isRecording = false;
            isStopping = false;
            evaluateTranscript(fallbackText, ctx);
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

      if (window.PronunciationCoach) window.PronunciationCoach.stopMicTest();
      cancelTTS();

      const recognition = new SpeechRecognition();
      recognition.lang = "en-US";
      recognition.continuous = !isMobileDevice();
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      activeRecognition = recognition;
      isRecording = true;
      isStopping = false;
      recordedFinalTranscript = "";
      recordedInterimTranscript = "";
      gotAudioStart = false;
      gotSoundStart = false;
      speechHasError = false;

      micBtn.classList.add("recording");
      micBtn.disabled = false;
      micBtn.textContent = "⏹️ 收音中...（念完再按一次結束）";
      if (window.PronunciationCoach) window.PronunciationCoach.clearCard("speak-compare-box");
      ctx.showFeedback("speak-feedback", "⏳ 正在啟動麥克風...", true);

      recognition.onaudiostart = () => {
        if (activeRecognition !== recognition) return;
        gotAudioStart = true;
        if (!getFullLiveTranscript()) {
          ctx.showFeedback("speak-feedback", "🎙️ 麥克風收音中！請大聲念出英文句子，念完再按一次紅色按鈕結束。", true);
        }
      };

      recognition.onsoundstart = () => {
        if (activeRecognition !== recognition) return;
        gotSoundStart = true;
        if (!getFullLiveTranscript()) {
          ctx.showFeedback("speak-feedback", "🟢 已偵測到聲音，正在辨識英文字...（念完再按一次結束）", true);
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
        for (let i = 0; i < event.results.length; i++) {
          const piece = (event.results[i][0] && event.results[i][0].transcript) || "";
          if (event.results[i].isFinal) finalText += piece + " ";
          else interimText += piece;
        }
        recordedFinalTranscript = finalText.trim();
        recordedInterimTranscript = interimText.trim();
        const preview = getFullLiveTranscript();
        if (preview) {
          ctx.showFeedback("speak-feedback", `🟢 聽到：「${preview}」（念完請再按一次按鈕結束）`, true);
        }
      };

      recognition.onerror = (event) => {
        if (activeRecognition !== recognition) return;
        const err = event && event.error ? event.error : "unknown";
        if (err === "no-speech" && getFullLiveTranscript()) return;
        if (err === "aborted" && !isRecording) return;

        if (stopSafetyTimer) { clearTimeout(stopSafetyTimer); stopSafetyTimer = null; }
        speechHasError = true;
        speakAttempts++;

        if (err === "not-allowed" || err === "service-not-allowed") {
          ctx.showFeedback("speak-feedback", `❌ 麥克風權限被阻擋（${err}），請點網址列左側鎖頭允許麥克風權限，或點下方輔助按鈕過關。`, false);
          const assistBtn = document.getElementById("btn-speak-assist");
          if (assistBtn) assistBtn.classList.remove("hidden");
        } else if (err === "audio-capture") {
          ctx.showFeedback("speak-feedback", "❌ 找不到可用麥克風（audio-capture），請檢查電腦／手機麥克風裝置設定。", false);
          revealAssistIfNeeded();
        } else if (err === "network") {
          ctx.showFeedback("speak-feedback", "❌ 瀏覽器語音辨識網路服務連線失敗（network），請確認使用 Google Chrome 或 Safari 且網路正常。", false);
          revealAssistIfNeeded();
        } else if (err === "no-speech") {
          ctx.showFeedback("speak-feedback", `❌ 沒有偵測到語音（第 ${speakAttempts} 次嘗試），請按「再念一次」後直接開口大聲念出句子！`, false);
          revealAssistIfNeeded();
        } else {
          ctx.showFeedback("speak-feedback", `❌ 收音發生錯誤（${err}，第 ${speakAttempts} 次嘗試），請再試一次！`, false);
          revealAssistIfNeeded();
        }
      };

      recognition.onend = () => {
        if (activeRecognition !== recognition) return;
        if (stopSafetyTimer) { clearTimeout(stopSafetyTimer); stopSafetyTimer = null; }

        const finalTranscript = getFullLiveTranscript();
        const hadError = speechHasError;

        activeRecognition = null;
        isRecording = false;
        isStopping = false;
        recordedFinalTranscript = "";
        recordedInterimTranscript = "";

        if (hadError) {
          resetMicButton("🎤 再念一次", true);
          return;
        }
        evaluateTranscript(finalTranscript, ctx);
      };

      recognition.start();
    } catch (e) {
      clearSpeechTimers();
      activeRecognition = null;
      isRecording = false;
      isStopping = false;
      resetMicButton("🎤 開始收音", false);
      ctx.showFeedback("speak-feedback", `❌ 啟動收音失敗：${e && e.message ? e.message : e}`, false);
    }
  }

  window.SpeechEngine = {
    speakText: speakText,
    initIosAudioTip: initIosAudioTip,
    isRecording: function () { return isRecording; },
    resetStageAttempts: resetStageAttempts,
    cancelRecognition: cancelRecognition,
    toggleRecognition: toggleRecognition
  };
})();
