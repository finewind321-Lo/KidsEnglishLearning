/**
 * 發音逐字比對與麥克風檢測模組 (js/pronunciation-coach.js)
 * - 過關門檻：PASS_THRESHOLD_PCT = 100 (100% 完全正確過關，錯誤無次數上限，滿分跳出鼓勵彈窗進第 3 關)
 * - 功能：
 *   1. 智慧正規化：時間(8:00->eight oclock)、縮寫、數字(0~12)、複合字、括號選念同義字如 (dad)
 *   2. 1 對 1 單字配對 + 詞尾近似容錯（>= 0.82），產生逐字紅綠燈按鈕（點擊可單獨慢速聽發音）
 *   3. 獨立麥克風音量與裝置檢測器（不與 SpeechRecognition 同時開啟，避免搶佔音訊串流）
 */
(function () {
  const PASS_THRESHOLD_PCT = 100;
  const DIGIT_MAP = {
    "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four",
    "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine",
    "10": "ten", "11": "eleven", "12": "twelve"
  };

  let mediaStream = null;
  let testAudioCtx = null;
  let testAnalyser = null;
  let testRafId = null;
  let isTestingMic = false;
  let isStartingMicTest = false;
  let micTestSessionId = 0;

  function notify(msg, ms) {
    if (window.LearningTracker && typeof window.LearningTracker.showToast === "function") {
      window.LearningTracker.showToast(msg, ms);
    }
  }

  function normalizeSpokenStream(text) {
    let s = String(text || "").toLowerCase();
    s = s.replace(/\b(\d{1,2}):00\b/g, "$1 oclock");
    s = s.replace(/o['’]?\s*clock/g, "oclock");
    s = s.replace(/\bit['’]s\b/g, "it is");
    s = s.replace(/\bi['’]m\b/g, "i am");
    s = s.replace(/\bthat['’]s\b/g, "that is");
    s = s.replace(/\bwhat['’]s\b/g, "what is");
    s = s.replace(/\bdon['’]t\b/g, "do not");
    s = s.replace(/\bcan['’]t\b/g, "cannot");
    s = s.replace(/[^\w\s]/g, " ");
    s = s.replace(/\bbed\s+time\b/g, "bedtime");
    s = s.replace(/\bbed\s+room\b/g, "bedroom");
    s = s.replace(/\bbath\s+room\b/g, "bathroom");
    s = s.replace(/\btooth\s+brush\b/g, "toothbrush");
    s = s.replace(/\bwater\s+melon\b/g, "watermelon");
    s = s.replace(/\bgrand\s+father\b/g, "grandfather");
    s = s.replace(/\bgrand\s+mother\b/g, "grandmother");
    s = s.replace(/\bt\s+v\b/g, "tv");
    s = s.replace(/\btelevision\b/g, "tv");

    return s.split(/\s+/).filter(Boolean).map(w => DIGIT_MAP[w] || w);
  }

  function cleanSingleWord(raw) {
    let s = String(raw || "").toLowerCase().trim();
    s = s.replace(/o['’]?\s*clock/g, "oclock");
    s = s.replace(/[^\w]/g, "");
    return DIGIT_MAP[s] || s;
  }

  function levenshteinSimilarity(a, b) {
    if (a === b) return 1;
    if (!a || !b) return 0;
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      }
    }
    return 1 - dp[m][n] / Math.max(m, n);
  }

  function parseTargetTokens(targetSentence) {
    const rawParts = String(targetSentence || "").trim().split(/\s+/).filter(Boolean);
    const tokens = [];

    rawParts.forEach(raw => {
      const parenMatch = raw.match(/^\(([^)]+)\)[.,!?:;]*$/);
      if (parenMatch) {
        const aliasClean = cleanSingleWord(parenMatch[1]);
        if (tokens.length > 0 && aliasClean) {
          const prev = tokens[tokens.length - 1];
          if (!prev.accepted.includes(aliasClean)) prev.accepted.push(aliasClean);
        }
        tokens.push({
          display: raw,
          speakWord: parenMatch[1],
          clean: aliasClean,
          accepted: aliasClean ? [aliasClean] : [],
          isOptional: true,
          matched: false
        });
      } else {
        const cleaned = cleanSingleWord(raw);
        const speakable = raw.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9']+$/g, "") || raw;
        tokens.push({
          display: raw,
          speakWord: speakable,
          clean: cleaned,
          accepted: cleaned ? [cleaned] : [],
          isOptional: false,
          matched: false
        });
      }
    });

    return tokens;
  }

  function evaluatePronunciation(targetSentence, spokenTranscript) {
    const tokens = parseTargetTokens(targetSentence);
    const spokenWords = normalizeSpokenStream(spokenTranscript).map(w => ({ word: w, used: false }));

    tokens.forEach(tok => {
      if (tok.isOptional || !tok.accepted.length) return;
      const found = spokenWords.find(sw => !sw.used && tok.accepted.includes(sw.word));
      if (found) {
        found.used = true;
        tok.matched = true;
      }
    });

    tokens.forEach(tok => {
      if (tok.isOptional || tok.matched || !tok.clean || tok.clean.length < 4) return;
      let bestIdx = -1;
      let bestSim = 0;
      spokenWords.forEach((sw, idx) => {
        if (sw.used) return;
        const sim = levenshteinSimilarity(tok.clean, sw.word);
        if (sim >= 0.82 && sim > bestSim) {
          bestSim = sim;
          bestIdx = idx;
        }
      });
      if (bestIdx !== -1) {
        spokenWords[bestIdx].used = true;
        tok.matched = true;
      }
    });

    tokens.forEach(tok => {
      if (!tok.isOptional || !tok.clean) return;
      if (spokenWords.some(sw => sw.word === tok.clean)) tok.matched = true;
    });

    const requiredTokens = tokens.filter(t => !t.isOptional && t.clean);
    const matchedCount = requiredTokens.filter(t => t.matched).length;
    const totalCount = requiredTokens.length || 1;
    const ratio = matchedCount / totalCount;
    const rawPct = Math.round(ratio * 100);
    const passed = matchedCount === totalCount && rawPct >= PASS_THRESHOLD_PCT;
    const pct = (!passed && rawPct >= 100) ? 99 : rawPct;

    return {
      pct: pct,
      ratio: ratio,
      passed: passed,
      thresholdPct: PASS_THRESHOLD_PCT,
      matchedCount: matchedCount,
      totalCount: totalCount,
      tokens: tokens
    };
  }

  function killStreamTracks() {
    if (mediaStream) {
      try { mediaStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      mediaStream = null;
    }
  }

  function stopMicTest() {
    micTestSessionId++;
    isTestingMic = false;
    isStartingMicTest = false;
    if (testRafId) {
      cancelAnimationFrame(testRafId);
      testRafId = null;
    }
    killStreamTracks();
    if (testAudioCtx) {
      const ctxToClose = testAudioCtx;
      testAudioCtx = null;
      try { ctxToClose.close(); } catch (e) {}
    }
    testAnalyser = null;
    const panel = document.getElementById("pc-mic-test-panel");
    const btn = document.getElementById("pc-mic-test-btn");
    if (panel) panel.classList.add("hidden");
    if (btn) btn.textContent = "🎚️ 沒收到聲音？點此測試麥克風音量";
  }

  async function toggleMicTest() {
    if (isTestingMic || isStartingMicTest) {
      stopMicTest();
      return;
    }

    const panel = document.getElementById("pc-mic-test-panel");
    const btn = document.getElementById("pc-mic-test-btn");
    const labelEl = document.getElementById("pc-mic-device-label");
    const fillEl = document.getElementById("pc-mic-meter-fill");
    const tipEl = document.getElementById("pc-mic-meter-tip");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      notify("❌ 此瀏覽器不支援麥克風硬體測試，請確認使用 HTTPS 網址與 Chrome / Safari。");
      return;
    }

    const mySession = ++micTestSessionId;
    isStartingMicTest = true;
    if (btn) btn.textContent = "⏳ 正在開啟麥克風測試...（再點一次可取消）";

    // 在使用者點擊手勢內同步建立 AudioContext，避免 iOS Safari 因 await 遺失手勢而維持 suspended
    let ctx = null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
        testAudioCtx = ctx;
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => {});
        }
      }
    } catch (e) {}

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // 若等待權限期間已被取消或啟動了正式收音，立刻釋放剛取得的串流避免搶佔麥克風
      if (mySession !== micTestSessionId) {
        try { stream.getTracks().forEach(t => t.stop()); } catch (e) {}
        return;
      }

      mediaStream = stream;
      isStartingMicTest = false;
      isTestingMic = true;

      const track = stream.getAudioTracks()[0];
      const deviceName = (track && track.label) ? track.label : "預設麥克風";
      if (panel) panel.classList.remove("hidden");
      if (btn) btn.textContent = "⏹️ 結束麥克風測試（測試完再按上方開始收音）";
      if (labelEl) labelEl.textContent = `🎙️ 目前使用裝置：${deviceName}`;
      if (tipEl) tipEl.textContent = "請對著麥克風說話，觀察下方綠色音量條是否會跳動...";

      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        ctx = new AudioCtx();
        testAudioCtx = ctx;
      }
      if (ctx.state === "suspended") {
        try { await ctx.resume(); } catch (e) {}
      }
      if (mySession !== micTestSessionId) return;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      testAnalyser = analyser;

      const dataArr = new Uint8Array(analyser.frequencyBinCount);
      let maxSeen = 0;

      const tick = () => {
        if (!isTestingMic || !testAnalyser || mySession !== micTestSessionId) return;
        testAnalyser.getByteTimeDomainData(dataArr);
        let sumSq = 0;
        for (let i = 0; i < dataArr.length; i++) {
          const v = (dataArr[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / dataArr.length);
        const pct = Math.min(100, Math.round(rms * 320));
        if (pct > maxSeen) maxSeen = pct;
        if (fillEl) fillEl.style.width = `${pct}%`;
        if (tipEl) {
          if (maxSeen >= 12) {
            tipEl.innerHTML = `<span style="color:#15803d;font-weight:800;">✅ 麥克風收音正常！（最高音量 ${maxSeen}%）</span> 請先點「結束麥克風測試」，再點上方紅色「🎤 開始收音」念英文。`;
          } else {
            tipEl.innerHTML = `<span style="color:#b91c1c;font-weight:700;">⚠️ 目前音量極小（${pct}%）</span>：若說話時綠條完全不動，代表系統選錯麥克風或被靜音，請點網址列左側圖示切換麥克風！`;
          }
        }
        testRafId = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      if (mySession === micTestSessionId) {
        stopMicTest();
        notify("❌ 無法開啟麥克風：" + (err.message || err), 4500);
      }
    }
  }

  let praiseNextCb = null;

  function closePraiseModal(triggerNext = false) {
    const backdrop = document.getElementById("pc-praise-backdrop");
    if (backdrop) backdrop.classList.add("hidden");
    const cb = praiseNextCb;
    praiseNextCb = null;
    if (triggerNext && typeof cb === "function") {
      cb();
    }
  }

  function showPraiseModal(spokenText, onNextStage) {
    praiseNextCb = typeof onNextStage === "function" ? onNextStage : null;
    let backdrop = document.getElementById("pc-praise-backdrop");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.id = "pc-praise-backdrop";
      backdrop.className = "lt-modal-backdrop hidden";
      backdrop.style.zIndex = "10008";
      backdrop.innerHTML = `
        <div class="lt-modal" style="max-width: 350px; padding: 26px 20px;">
          <div style="font-size: 3.4rem; line-height: 1.1; margin-bottom: 8px;">🎉</div>
          <div style="font-size: 1.32rem; font-weight: 900; color: #15803d; margin-bottom: 6px;">100% 完全正確！你很棒！</div>
          <div id="pc-praise-spoken" style="font-size: 0.94rem; color: #475569; margin-bottom: 18px; line-height: 1.5; word-break: break-word;"></div>
          <button type="button" id="pc-praise-ok-btn" class="pc-btn-next" style="margin-top: 0; font-size: 1.05rem; padding: 14px;">🌟 你很棒！（進入第 3 關 ➔）</button>
        </div>
      `;
      document.body.appendChild(backdrop);
      const okBtn = backdrop.querySelector("#pc-praise-ok-btn");
      if (okBtn) {
        okBtn.addEventListener("click", () => closePraiseModal(true));
      }
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) closePraiseModal(true);
      });
    }

    const spokenEl = document.getElementById("pc-praise-spoken");
    if (spokenEl) {
      spokenEl.textContent = spokenText ? `每個單字都念對了：「${spokenText}」` : "每個單字都念得超標準！";
    }
    backdrop.classList.remove("hidden");
    const okBtn = document.getElementById("pc-praise-ok-btn");
    if (okBtn) setTimeout(() => okBtn.focus(), 50);
  }

  function clearComparisonCard(containerId) {
    closePraiseModal(false);
    const box = document.getElementById(containerId);
    if (!box) return;
    box.innerHTML = "";
    box.classList.add("hidden");
  }

  function renderComparisonCard(containerId, evalResult, opts) {
    const box = document.getElementById(containerId);
    if (!box || !evalResult) return;

    const speakWordFn = (opts && opts.onSpeakWord) ? opts.onSpeakWord : null;
    const speakSentenceFn = (opts && opts.onSpeakSentence) ? opts.onSpeakSentence : null;
    const nextStageFn = (opts && opts.onNextStage) ? opts.onNextStage : null;

    box.innerHTML = "";

    const hint = document.createElement("div");
    hint.className = "pc-hint";
    hint.textContent = `📊 逐字發音對照（念對 ${evalResult.matchedCount} / ${evalResult.totalCount} 字｜點擊紅色單字可單獨聽發音）：`;
    box.appendChild(hint);

    const wordsWrap = document.createElement("div");
    wordsWrap.className = "pc-words";
    evalResult.tokens.forEach(tok => {
      const chip = document.createElement("button");
      chip.type = "button";
      if (tok.isOptional) {
        chip.className = `pc-chip ${tok.matched ? "pc-chip-ok" : "pc-chip-opt"}`;
        chip.textContent = tok.display;
      } else if (tok.matched) {
        chip.className = "pc-chip pc-chip-ok";
        chip.textContent = `✅ ${tok.display}`;
      } else {
        chip.className = "pc-chip pc-chip-miss";
        chip.textContent = `🔊 ${tok.display}`;
      }
      chip.title = "點擊聽此單字標準發音";
      chip.onclick = () => { if (speakWordFn) speakWordFn(tok.speakWord); };
      wordsWrap.appendChild(chip);
    });
    box.appendChild(wordsWrap);

    if (speakSentenceFn) {
      const actions = document.createElement("div");
      actions.className = "pc-actions";
      const btnOrig = document.createElement("button");
      btnOrig.type = "button";
      btnOrig.className = "pc-btn-audio";
      btnOrig.textContent = "🔊 聽標準原音對照";
      btnOrig.onclick = () => speakSentenceFn(0.9);
      actions.appendChild(btnOrig);
      box.appendChild(actions);
    }

    if (evalResult.passed && nextStageFn) {
      const btnNext = document.createElement("button");
      btnNext.type = "button";
      btnNext.className = "pc-btn-next";
      btnNext.textContent = `✅ 準確度 ${evalResult.pct}% 達標！進入第 3 關 ➔`;
      btnNext.onclick = nextStageFn;
      box.appendChild(btnNext);
    }

    box.classList.remove("hidden");
  }

  window.PronunciationCoach = {
    PASS_THRESHOLD_PCT: PASS_THRESHOLD_PCT,
    evaluate: evaluatePronunciation,
    isMicTesting: function () { return isTestingMic || isStartingMicTest; },
    toggleMicTest: toggleMicTest,
    stopMicTest: stopMicTest,
    cancelRecording: stopMicTest,
    renderCard: renderComparisonCard,
    clearCard: clearComparisonCard,
    showPraiseModal: showPraiseModal,
    closePraiseModal: closePraiseModal
  };
})();
