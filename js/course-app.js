/**
 * 共用五天漸進四維課程核心控制器 (js/course-app.js)
 * - 讀取 window.COURSE_DATA（由 data/engl1-data.js 或 data/engl2-data.js 提供）
 * - 驅動：五天選擇器、累積／當日切換、故事四維闖關（聽說讀寫）、黃色高亮故事點擊發音、單字卡遮罩複習、聽音選詞測驗
 */
(function () {
  const COURSE = window.COURSE_DATA;
  if (!COURSE) {
    console.error("COURSE_DATA is not loaded.");
    return;
  }

  const DAY_MODULES = COURSE.dayModules;
  const LEVEL_OFFSET = COURSE.levelOffset || 0;
  const DAY_PREFIX = COURSE.dayPrefix || "Day";
  const CATEGORIES = COURSE.categories || ["全部"];
  const TOTAL_DAYS = Object.keys(DAY_MODULES).length;
  const ALL_WORDS = Object.values(DAY_MODULES).flatMap(m => m.words);
  const SS_IOS_RESUME_KEY = "kids_eng_ios_mic_resume_v1";

  let selectedDay = 1;
  let activeStudentKey = "";
  let scopeMode = "cumulative";
  let activeTab = "story";
  let activeCategory = "全部";
  let showStoryZh = false;
  let maskVocabZh = true;
  let showFourZh = false;
  let storyUnlocked = false;

  let quizTarget = null;
  let quizAnswered = false;
  let quizCount = 0;
  let quizCorrect = 0;

  let fourIndex = 0;
  let fourStage = 0;
  let hasListened = false;
  let selectedWords = [];
  let bankWords = [];
  let targetBlankWord = "";
  let scrambledLetters = [];

  function getUnitLevelForDay(day) {
    return LEVEL_OFFSET + day;
  }

  function getMaxUnlockedDay() {
    if (!window.LearningTracker) return TOTAL_DAYS;
    return COURSE.pageId === "EngL2"
      ? window.LearningTracker.getMaxEngL2Day()
      : window.LearningTracker.getMaxEngL1Day();
  }

  function getActiveDays() {
    const days = [];
    const start = scopeMode === "only" ? selectedDay : 1;
    for (let d = start; d <= selectedDay; d++) {
      if (DAY_MODULES[d]) days.push(DAY_MODULES[d]);
    }
    return days;
  }

  function getActiveWords() {
    return getActiveDays().flatMap(m => m.words);
  }

  function getActiveStorySentences() {
    return getActiveDays().flatMap(m =>
      m.storySentences.map(s => ({ ...s, day: m.day, dayTitle: m.title }))
    );
  }

  function getCumulativeCount(day) {
    let total = 0;
    for (let d = 1; d <= day; d++) {
      if (DAY_MODULES[d]) total += DAY_MODULES[d].words.length;
    }
    return total;
  }

  function cleanMicQueryParam() {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("_mic")) {
        url.searchParams.delete("_mic");
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      }
    } catch (e) {}
  }

  function saveAndReloadForIosMic(reason, overrides) {
    try {
      const payload = {
        pageId: COURSE.pageId,
        selectedDay: selectedDay,
        scopeMode: scopeMode,
        fourIndex: (overrides && typeof overrides.fourIndex === "number") ? overrides.fourIndex : fourIndex,
        fourStage: (overrides && typeof overrides.fourStage === "number") ? overrides.fourStage : fourStage,
        showFourZh: showFourZh,
        speakAttempts: (overrides && typeof overrides.speakAttempts === "number")
          ? overrides.speakAttempts
          : (window.SpeechEngine && window.SpeechEngine.getStageAttempts ? window.SpeechEngine.getStageAttempts() : 0),
        speechScores: (window.LearningTracker && window.LearningTracker.getSpeechScores)
          ? window.LearningTracker.getSpeechScores()
          : [],
        reason: reason || "retry",
        ts: Date.now()
      };
      sessionStorage.setItem(SS_IOS_RESUME_KEY, JSON.stringify(payload));
    } catch (e) {}
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("_mic", String(Date.now()));
      window.location.replace(url.toString());
      return;
    } catch (e) {}
    window.location.reload();
  }

  function consumeIosMicResume() {
    try {
      const raw = sessionStorage.getItem(SS_IOS_RESUME_KEY);
      if (!raw) return null;
      sessionStorage.removeItem(SS_IOS_RESUME_KEY);
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.pageId !== COURSE.pageId) return null;
      if (Date.now() - (parsed.ts || 0) > 60000) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function showFeedback(id, msg, isOk) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = msg;
    el.className = `feedback ${isOk ? "ok" : "err"}`;
  }

  function hideFeedback(id) {
    const el = document.getElementById(id);
    if (el) el.className = "feedback hidden";
  }

  function speakText(text, rate = 1.0) {
    if (window.SpeechEngine) window.SpeechEngine.speakText(text, rate);
  }

  // ================= 五天控制列與分頁 =================
  function renderDayControls() {
    const container = document.getElementById("day-selector");
    if (!container) return;
    container.innerHTML = "";
    const maxUnlockedDay = getMaxUnlockedDay();

    for (let d = 1; d <= TOTAL_DAYS; d++) {
      const mod = DAY_MODULES[d];
      const lv = getUnitLevelForDay(d);
      const isUnlocked = d <= maxUnlockedDay;
      const isCompleted = window.LearningTracker ? window.LearningTracker.isLevelCompleted(lv) : false;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `day-btn ${d === selectedDay && isUnlocked ? "active" : ""} ${!isUnlocked ? "locked" : ""} ${isCompleted ? "completed" : ""}`;
      const iconPrefix = !isUnlocked ? "🔒 " : (isCompleted ? "✅ " : "");
      btn.innerHTML = `
        <span class="day-label">${iconPrefix}Day ${d}</span>
        <span class="day-count">${mod.title}</span>
        <span class="day-count">${isUnlocked ? `+${mod.words.length}字` : "未解鎖"}</span>
      `;
      btn.onclick = () => {
        if (!isUnlocked) {
          if (window.LearningTracker) window.LearningTracker.showLockedNotice(lv);
          return;
        }
        selectedDay = d;
        onPoolChanged();
      };
      container.appendChild(btn);
    }

    document.getElementById("scope-day-num").textContent = selectedDay;
    document.getElementById("scope-cumulative").classList.toggle("active", scopeMode === "cumulative");
    document.getElementById("scope-only").classList.toggle("active", scopeMode === "only");

    const cumCount = getCumulativeCount(selectedDay);
    const activeCount = getActiveWords().length;
    const onlyLabel = COURSE.scopeOnlySummaryLabel || "今日新增";
    const summaryText = scopeMode === "cumulative"
      ? `累積 Day 1～${selectedDay}：${cumCount} / ${ALL_WORDS.length} 個單字`
      : `Day ${selectedDay} ${onlyLabel}：${activeCount} 個單字（累積 ${cumCount} / ${ALL_WORDS.length}）`;
    document.getElementById("progress-summary").textContent = summaryText;
    document.getElementById("progress-fill").style.width = `${Math.round((cumCount / ALL_WORDS.length) * 100)}%`;
  }

  function setScopeMode(mode) {
    scopeMode = mode;
    onPoolChanged();
  }

  function switchTab(tab) {
    if (tab !== activeTab && window.SpeechEngine) {
      window.SpeechEngine.cancelRecognition();
    }
    activeTab = tab;
    ["story", "vocab", "practice"].forEach(t => {
      document.getElementById(`tab-${t}`).classList.toggle("active", t === tab);
      document.getElementById(`view-${t}`).classList.toggle("hidden", t !== tab);
    });
    if (tab === "practice" && !quizTarget) nextQuizQuestion();
    if (tab === "story") renderStoryTab();
  }

  function onPoolChanged() {
    fourIndex = 0;
    fourStage = 0;
    showFourZh = false;
    storyUnlocked = window.LearningTracker ? window.LearningTracker.isLevelCompleted(getUnitLevelForDay(selectedDay)) : false;
    if (window.LearningTracker) window.LearningTracker.resetSpeechScores();
    renderDayControls();
    if (!(window.SpeechEngine && window.SpeechEngine.isRecording())) {
      renderStoryTab();
    }
    renderVocab();
    if (activeTab === "practice") nextQuizQuestion();
    else quizTarget = null;
  }

  function renderStoryTab() {
    document.getElementById("story-challenge-view").classList.toggle("hidden", storyUnlocked);
    document.getElementById("story-unlocked-view").classList.toggle("hidden", !storyUnlocked);
    if (storyUnlocked) {
      const total = getActiveStorySentences().length;
      document.getElementById("story-unlocked-banner").textContent =
        `🎉 太棒了！已完成全部 ${total} 句闖關，完整故事已解鎖！`;
      renderStory();
    } else {
      renderFourState();
    }
  }

  function restartStoryChallenge() {
    storyUnlocked = false;
    fourIndex = 0;
    fourStage = 0;
    showFourZh = false;
    if (window.LearningTracker) window.LearningTracker.resetSpeechScores();
    renderStoryTab();
  }

  function adminUnlockStory() {
    storyUnlocked = true;
    renderStoryTab();
  }

  function toggleFourZh() {
    showFourZh = !showFourZh;
    const hintEl = document.getElementById("four-zh-hint");
    const btnEl = document.getElementById("btn-toggle-four-zh");
    hintEl.classList.toggle("hidden", !showFourZh);
    btnEl.textContent = showFourZh ? "👁️ 隱藏中文提示" : "👁️ 顯示中文提示";
  }

  // ================= 分頁 1：完整故事對照 =================
  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function highlightStoryWords(paragraphText, dayWords) {
    const sorted = [...dayWords].sort((a, b) => b.en.length - a.en.length);
    const wordMap = new Map();
    sorted.forEach(w => wordMap.set(w.en.toLowerCase(), w));
    const pattern = sorted.map(w => escapeRegExp(w.en)).join("|");
    if (!pattern) return paragraphText;
    const regex = new RegExp(`(?<![a-zA-Z])(${pattern})(?![a-zA-Z])`, "gi");
    return paragraphText.replace(regex, (match) => {
      const w = wordMap.get(match.toLowerCase());
      return w ? `<span class="story-word-hit" onclick="onStoryWordClick(${w.id})">${match}</span>` : match;
    });
  }

  function renderStory() {
    const container = document.getElementById("story-container");
    container.innerHTML = "";
    getActiveDays().forEach(mod => {
      const block = document.createElement("div");
      block.className = `story-block ${mod.day === selectedDay ? "today-block" : ""}`;
      const highlightedEn = highlightStoryWords(mod.storyEn, mod.words);
      block.innerHTML = `
        <div class="story-block-head">
          <span class="story-day-tag">${DAY_PREFIX} ${mod.day}｜${mod.title}（${mod.words.length} 字）</span>
          <button class="btn-outline btn-sm" onclick="CourseApp.speakDayStory(${mod.day})">🔊 聽這一段</button>
        </div>
        <div class="story-en">${highlightedEn}</div>
        <div class="story-zh ${showStoryZh ? "" : "hidden"}">${mod.storyZh}</div>
      `;
      container.appendChild(block);
    });
  }

  function speakDayStory(day) {
    if (DAY_MODULES[day]) speakText(DAY_MODULES[day].storyEn, 0.95);
  }

  function onStoryWordClick(wordId) {
    const w = ALL_WORDS.find(item => item.id === wordId);
    if (!w) return;
    speakText(w.en, 0.9);
    const toast = document.getElementById("story-word-toast");
    document.getElementById("toast-en").textContent = w.en;
    document.getElementById("toast-zh").textContent = w.zh;
    const exLabel = COURSE.exampleMetaLabel || "例句";
    document.getElementById("toast-meta").textContent = `${DAY_PREFIX} ${w.day}・${w.category}｜${exLabel}：${w.exampleEn}`;
    document.getElementById("toast-speak-btn").onclick = () => speakText(w.en, 0.85);
    toast.classList.remove("hidden");
  }

  function speakVisibleStory(rate) {
    speakText(getActiveDays().map(m => m.storyEn).join(" "), rate);
  }

  function toggleStoryZh() {
    showStoryZh = !showStoryZh;
    document.getElementById("btn-toggle-story-zh").textContent = showStoryZh ? "👁️ 隱藏中文" : "👁️ 顯示中文";
    renderStory();
  }

  // ================= 分頁 2：單字卡總覽 =================
  function renderCategoryFilters() {
    const bar = document.getElementById("category-filters");
    bar.innerHTML = "";
    const pool = getActiveWords();
    CATEGORIES.forEach(cat => {
      const count = cat === "全部" ? pool.length : pool.filter(w => w.category === cat).length;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `pill-btn ${activeCategory === cat ? "active" : ""}`;
      btn.textContent = `${cat} (${count})`;
      btn.onclick = () => { activeCategory = cat; renderVocab(); };
      bar.appendChild(btn);
    });
  }

  function renderVocab() {
    renderCategoryFilters();
    const pool = getActiveWords();
    const filtered = activeCategory === "全部" ? pool : pool.filter(w => w.category === activeCategory);
    document.getElementById("vocab-count-label").textContent = `目前顯示 ${filtered.length} 個單字`;
    const grid = document.getElementById("vocab-grid");
    grid.innerHTML = "";
    const todaySuffix = COURSE.vocabTodayBadge || "今日新增";

    filtered.forEach(w => {
      const isToday = w.day === selectedDay;
      const card = document.createElement("div");
      card.className = `vocab-card ${isToday ? "is-today" : ""}`;
      card.innerHTML = `
        <div class="vocab-card-top">
          <span class="badge-day ${isToday ? "today" : ""}">${isToday ? `Day ${w.day} ${todaySuffix}` : `Day ${w.day}`}</span>
          <span class="badge-cat">${w.category}</span>
        </div>
        <div class="vocab-en">${w.en}</div>
        <div class="vocab-zh ${maskVocabZh ? "masked" : ""}" data-zh="${w.zh}" onclick="revealCardZh(this)">
          ${maskVocabZh ? "👆 點我看中文" : w.zh}
        </div>
        <div class="vocab-example">
          <div>${w.exampleEn}</div>
          <div class="vocab-example-zh ${maskVocabZh ? "hidden" : ""}" style="color: #64748b; margin-top: 2px;">${w.exampleZh}</div>
        </div>
        <div class="vocab-actions">
          <button class="btn-secondary btn-sm" style="flex: 1;" onclick="speakText('${w.en.replace(/'/g, "\\'")}', 1.0)">🔊 單字</button>
          <button class="btn-outline btn-sm" style="flex: 1;" onclick="speakText('${w.exampleEn.replace(/'/g, "\\'")}', 0.95)">💬 例句</button>
        </div>
      `;
      grid.appendChild(card);
    });
  }

  function toggleMaskZh() {
    maskVocabZh = !maskVocabZh;
    document.getElementById("btn-mask-zh").textContent = maskVocabZh ? "👁️ 全部顯示中文" : "🙈 遮住中文自我測驗";
    renderVocab();
  }

  function revealCardZh(el) {
    if (el.classList.contains("masked")) {
      el.classList.remove("masked");
      el.textContent = el.getAttribute("data-zh");
      const card = el.closest(".vocab-card");
      const exZh = card ? card.querySelector(".vocab-example-zh") : null;
      if (exZh) exZh.classList.remove("hidden");
    }
  }

  // ================= 分頁 3：聽音選詞小測驗 =================
  function nextQuizQuestion() {
    const pool = getActiveWords();
    if (pool.length === 0) return;

    quizTarget = pool[Math.floor(Math.random() * pool.length)];
    quizAnswered = false;
    quizCount++;

    document.getElementById("quiz-progress").textContent = `第 ${quizCount} 題（題庫：${pool.length} 字）`;
    document.getElementById("quiz-score").textContent = `答對 ${quizCorrect} / ${quizCount - 1}`;
    document.getElementById("quiz-hint-text").textContent = `分類提示：${quizTarget.category}（${DAY_PREFIX} ${quizTarget.day}）`;
    hideFeedback("quiz-feedback");
    document.getElementById("btn-quiz-next").classList.add("hidden");

    const distractors = pool.filter(w => w.id !== quizTarget.id).sort(() => Math.random() - 0.5).slice(0, 3);
    const options = [quizTarget, ...distractors].sort(() => Math.random() - 0.5);

    const box = document.getElementById("quiz-options");
    box.innerHTML = "";
    options.forEach(opt => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-opt-btn";
      btn.dataset.id = opt.id;
      btn.innerHTML = `<span>${opt.en}</span><span style="font-size: 0.85rem; color: var(--muted);">${opt.zh}</span>`;
      btn.onclick = () => checkQuizAnswer(opt, btn);
      box.appendChild(btn);
    });

    speakQuizWord(0.95);
  }

  function speakQuizWord(rate) {
    if (quizTarget) speakText(quizTarget.en, rate);
  }

  function checkQuizAnswer(chosen, btnEl) {
    if (quizAnswered) return;
    quizAnswered = true;
    if (chosen.id === quizTarget.id) {
      quizCorrect++;
      btnEl.classList.add("correct");
      showFeedback("quiz-feedback", `🎉 答對了！${quizTarget.en} = ${quizTarget.zh}`, true);
    } else {
      btnEl.classList.add("wrong");
      document.querySelectorAll(".quiz-opt-btn").forEach(b => {
        if (Number(b.dataset.id) === quizTarget.id) b.classList.add("correct");
      });
      showFeedback("quiz-feedback", `💪 加油！正確答案是「${quizTarget.en}（${quizTarget.zh}）」`, false);
    }
    document.getElementById("quiz-score").textContent = `答對 ${quizCorrect} / ${quizCount}`;
    document.getElementById("btn-quiz-next").classList.remove("hidden");
    if (window.LearningTracker && quizCount > 0 && quizCount % 5 === 0) {
      window.LearningTracker.reportQuizProgress({
        unitTitle: `${COURSE.pageId} Day 1~${selectedDay} 單字庫`,
        correct: quizCorrect,
        total: quizCount
      });
    }
  }

  // ================= 故事逐句四維闖關 =================
  function getCurrentFourItem() {
    const pool = getActiveStorySentences();
    if (fourIndex >= pool.length) fourIndex = 0;
    return pool[fourIndex];
  }

  function renderFourState() {
    if (window.SpeechEngine) window.SpeechEngine.cancelRecognition();

    const pool = getActiveStorySentences();
    const item = getCurrentFourItem();
    if (!item) return;

    document.getElementById("four-counter").textContent = `第 ${fourIndex + 1} / ${pool.length} 關`;
    document.getElementById("four-day-badge").textContent = `${DAY_PREFIX} ${item.day}｜${item.dayTitle}`;
    document.getElementById("story-lock-status").textContent =
      `🔒 已完成 ${fourIndex} / ${pool.length} 句（全部完成後解鎖完整故事！）`;
    document.getElementById("story-unlock-fill").style.width =
      `${Math.round((fourIndex / pool.length) * 100)}%`;

    const hintEl = document.getElementById("four-zh-hint");
    hintEl.textContent = `中文提示：${item.zh}`;
    hintEl.classList.toggle("hidden", !showFourZh);
    document.getElementById("btn-toggle-four-zh").textContent = showFourZh ? "👁️ 隱藏中文提示" : "👁️ 顯示中文提示";

    for (let i = 0; i < 4; i++) {
      const badge = document.getElementById(`badge-${i}`);
      badge.classList.remove("active", "done");
      if (i < fourStage) badge.classList.add("done");
      if (i === fourStage) badge.classList.add("active");
      document.getElementById(`stage-${i}`).classList.toggle("hidden", i !== fourStage);
    }

    if (fourStage === 0) {
      hasListened = false;
      const btn = document.getElementById("btn-listen-next");
      btn.disabled = true;
      btn.textContent = "🔒 請先點擊上方按鈕聽發音";
    } else if (fourStage === 1) {
      if (window.SpeechEngine) window.SpeechEngine.resetStageAttempts();
      document.getElementById("speak-target").textContent = item.en;
      document.getElementById("btn-speak-assist").classList.add("hidden");
      hideFeedback("speak-feedback");
      if (window.PronunciationCoach) window.PronunciationCoach.clearCard("speak-compare-box");
    } else if (fourStage === 2) {
      setupReadingStage(item.en);
      hideFeedback("read-feedback");
    } else if (fourStage === 3) {
      setupWritingStage(item);
      hideFeedback("write-feedback");
    }
  }

  function handleListenClick(rate) {
    const item = getCurrentFourItem();
    if (!item) return;
    if (window.SpeechEngine && window.SpeechEngine.isRecording()) {
      window.SpeechEngine.cancelRecognition();
    }
    speakText(item.en, rate);
    if (fourStage === 0 && !hasListened) {
      hasListened = true;
      const btn = document.getElementById("btn-listen-next");
      btn.disabled = false;
      btn.textContent = "✅ 我聽清楚了，進入「說」練習 ➔";
    }
  }

  function nextStage() {
    if (window.SpeechEngine) window.SpeechEngine.cancelRecognition();

    const pool = getActiveStorySentences();
    if (fourStage === 0 && window.SpeechEngine && window.SpeechEngine.needsIosFreshReset && window.SpeechEngine.needsIosFreshReset()) {
      saveAndReloadForIosMic("next_sentence", { fourIndex: fourIndex, fourStage: 1, speakAttempts: 0 });
      return;
    }
    if (fourStage < 3) {
      fourStage++;
      renderFourState();
    } else if (fourIndex < pool.length - 1) {
      fourStage = 0;
      fourIndex++;
      showFourZh = false;
      renderFourState();
    } else {
      storyUnlocked = true;
      fourStage = 0;
      renderStoryTab();
      const dayMod = DAY_MODULES[selectedDay];
      if (window.LearningTracker) {
        window.LearningTracker.reportUnitComplete({
          unitLevel: getUnitLevelForDay(selectedDay),
          unitTitle: `${DAY_PREFIX} ${selectedDay}｜${dayMod ? dayMod.title : ""}`,
          detail: `完成 ${pool.length} 句四維故事闖關（模式：${scopeMode === "only" ? "當日重點" : "累積 Day 1~" + selectedDay}）`
        });
      }
    }
  }

  function toggleSpeechRecognition() {
    if (!window.SpeechEngine) return;
    window.SpeechEngine.toggleRecognition({
      getTargetSentence: () => {
        const item = getCurrentFourItem();
        return item ? item.en : "";
      },
      onNextStage: nextStage,
      onIosResetMic: () => saveAndReloadForIosMic("retry", { fourStage: 1 }),
      showFeedback: showFeedback
    });
  }

  function toggleMicTestSafe() {
    if (window.SpeechEngine && window.SpeechEngine.isRecording()) return;
    if (window.PronunciationCoach) window.PronunciationCoach.toggleMicTest();
  }

  // --- 第 3 關：句子重組 ---
  function setupReadingStage(sentence) {
    selectedWords = [];
    bankWords = sentence.split(/\s+/).sort(() => Math.random() - 0.5);
    renderWordChips();
  }

  function renderWordChips() {
    const answerBox = document.getElementById("read-answer");
    const bankBox = document.getElementById("read-bank");
    answerBox.innerHTML = "";
    bankBox.innerHTML = "";

    selectedWords.forEach((word, idx) => {
      const chip = document.createElement("div");
      chip.className = "word-chip";
      chip.textContent = word;
      chip.onclick = () => { selectedWords.splice(idx, 1); bankWords.push(word); renderWordChips(); };
      answerBox.appendChild(chip);
    });

    bankWords.forEach((word, idx) => {
      const chip = document.createElement("div");
      chip.className = "word-chip";
      chip.textContent = word;
      chip.onclick = () => { bankWords.splice(idx, 1); selectedWords.push(word); renderWordChips(); };
      bankBox.appendChild(chip);
    });
  }

  function checkReadingOrder() {
    const item = getCurrentFourItem();
    if (selectedWords.join(" ") === item.en) {
      showFeedback("read-feedback", "✅ 順序完全正確！解鎖第 4 關拼字...", true);
      setTimeout(nextStage, 1000);
    } else {
      showFeedback("read-feedback", "❌ 順序還差一點點，點上方單字可以退回重排喔！", false);
    }
  }

  // --- 第 4 關：重點單字拼寫 ---
  function setupWritingStage(item) {
    targetBlankWord = item.targetWord;
    const wordObj = ALL_WORDS.find(w => w.en.toLowerCase() === item.targetWord.toLowerCase());
    const wordZh = wordObj ? wordObj.zh : "";
    const regex = new RegExp(`(?<![a-zA-Z])(${escapeRegExp(targetBlankWord)})(?![a-zA-Z])`, "i");
    const blankHtml = `<span class="blank-slot" id="blank-display">${"_ ".repeat(targetBlankWord.replace(/\s/g, "").length).trim()}</span>`;
    const cloze = regex.test(item.en) ? item.en.replace(regex, blankHtml) : `${item.en} （請拼出：${blankHtml}）`;

    document.getElementById("write-cloze-sentence").innerHTML = cloze;
    document.getElementById("write-desc").textContent = wordZh
      ? `請拼出重點單字「${wordZh}」（共 ${targetBlankWord.length} 個字元）：`
      : `請拼出畫底線的重點單字（共 ${targetBlankWord.length} 個字元）：`;
    resetWriteTiles();
  }

  function resetWriteTiles() {
    document.getElementById("write-input").value = "";
    const letters = targetBlankWord.toLowerCase().split("");
    let shuffled = [...letters].sort(() => Math.random() - 0.5);
    if (letters.length >= 2 && shuffled.join("") === letters.join("")) shuffled.reverse();
    scrambledLetters = shuffled.map((ch, idx) => ({ id: idx, char: ch, used: false }));
    renderLetterTiles();
    updateBlankPreview();
  }

  function renderLetterTiles() {
    const box = document.getElementById("letter-tiles-box");
    box.innerHTML = "";
    scrambledLetters.forEach(item => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `letter-chip ${item.used ? "used" : ""}`;
      btn.textContent = item.char === " " ? "␣" : item.char;
      btn.onclick = () => {
        if (item.used) return;
        item.used = true;
        document.getElementById("write-input").value += item.char;
        renderLetterTiles();
        updateBlankPreview();
      };
      box.appendChild(btn);
    });
  }

  function updateBlankPreview() {
    const val = document.getElementById("write-input").value;
    const slot = document.getElementById("blank-display");
    if (slot) slot.textContent = val.trim() ? val : "_ ".repeat(targetBlankWord.replace(/\s/g, "").length).trim();
  }

  function checkWriting() {
    const userAns = document.getElementById("write-input").value.trim().toLowerCase();
    const expected = targetBlankWord.toLowerCase();
    if (userAns === expected) {
      showFeedback("write-feedback", `🎉 太厲害了！「${targetBlankWord}」拼寫完全正確！進入下一題...`, true);
      setTimeout(nextStage, 1100);
    } else {
      showFeedback("write-feedback", `❌ 拼字還不對喔！提示：第一個字母是「${expected[0].toUpperCase()}」，按「↺ 重排」再試一次！`, false);
    }
  }

  // ================= 與進度系統同步 =================
  function syncWithStudentState(student) {
    const isAdmin = window.LearningTracker ? window.LearningTracker.isAdmin() : false;

    if (COURSE.hasEngL2NavGuard) {
      const navL2 = document.getElementById("nav-engl2");
      if (navL2) {
        const l2Unlocked = window.LearningTracker ? window.LearningTracker.isLevelUnlocked(6) : false;
        if (l2Unlocked) {
          navL2.href = "./EngL2.html";
          navL2.classList.remove("top-nav-locked");
          navL2.textContent = "📗 切換到 EngL2";
          navL2.onclick = null;
        } else {
          const doneDays = student ? Math.min(5, student.completedLevel || 0) : 0;
          navL2.href = "javascript:void(0)";
          navL2.classList.add("top-nav-locked");
          navL2.textContent = `🔒 EngL2（需完成 EngL1 ${doneDays}/5）`;
          navL2.onclick = (ev) => {
            ev.preventDefault();
            if (window.LearningTracker) window.LearningTracker.showLockedNotice(6);
            return false;
          };
        }
      }
    }

    const adminStoryBtn = document.getElementById("btn-admin-unlock-story");
    if (adminStoryBtn) adminStoryBtn.classList.toggle("hidden", !isAdmin);

    const maxDay = getMaxUnlockedDay();
    if (maxDay <= 0) return;

    const studentKey = (student ? student.name : "__guest__") + (isAdmin ? ":admin" : ":user");
    if (activeStudentKey !== studentKey) {
      activeStudentKey = studentKey;
      const resume = consumeIosMicResume();
      if (resume) {
        selectedDay = Math.min(maxDay, Math.max(1, Number(resume.selectedDay) || maxDay));
        scopeMode = resume.scopeMode === "only" ? "only" : "cumulative";
        fourIndex = Math.max(0, Number(resume.fourIndex) || 0);
        fourStage = Math.max(0, Math.min(3, Number(resume.fourStage) || 0));
        showFourZh = Boolean(resume.showFourZh);
        storyUnlocked = false;
        if (window.LearningTracker && window.LearningTracker.setSpeechScores) {
          window.LearningTracker.setSpeechScores(resume.speechScores || []);
        }
        renderDayControls();
        renderStoryTab();
        renderVocab();
        if (fourStage === 1) {
          if (window.SpeechEngine && window.SpeechEngine.setStageAttempts) {
            window.SpeechEngine.setStageAttempts(resume.speakAttempts || 0);
          }
          if (resume.reason === "retry") {
            showFeedback("speak-feedback", "✅ 麥克風已重置回第一次狀態，請點上方「🎤 開始收音」念英文！", true);
          }
        }
        return;
      }
      selectedDay = isAdmin ? TOTAL_DAYS : maxDay;
      onPoolChanged();
      return;
    }

    if (selectedDay > maxDay) {
      selectedDay = maxDay;
      onPoolChanged();
      return;
    }

    if (!isAdmin && storyUnlocked && window.LearningTracker && !window.LearningTracker.isLevelCompleted(getUnitLevelForDay(selectedDay))) {
      storyUnlocked = false;
    }

    renderDayControls();
    if (!(fourStage === 1 && !storyUnlocked) && !(window.SpeechEngine && window.SpeechEngine.isRecording())) {
      renderStoryTab();
    }
    renderVocab();
  }

  // 匯出 HTML 事件綁定函式與公開介面
  window.speakText = speakText;
  window.setScopeMode = setScopeMode;
  window.switchTab = switchTab;
  window.handleListenClick = handleListenClick;
  window.nextStage = nextStage;
  window.toggleFourZh = toggleFourZh;
  window.toggleSpeechRecognition = toggleSpeechRecognition;
  window.toggleMicTestSafe = toggleMicTestSafe;
  window.checkReadingOrder = checkReadingOrder;
  window.resetWriteTiles = resetWriteTiles;
  window.checkWriting = checkWriting;
  window.speakVisibleStory = speakVisibleStory;
  window.toggleStoryZh = toggleStoryZh;
  window.restartStoryChallenge = restartStoryChallenge;
  window.adminUnlockStory = adminUnlockStory;
  window.onStoryWordClick = onStoryWordClick;
  window.toggleMaskZh = toggleMaskZh;
  window.revealCardZh = revealCardZh;
  window.speakQuizWord = speakQuizWord;
  window.nextQuizQuestion = nextQuizQuestion;

  window.CourseApp = {
    speakDayStory: speakDayStory,
    syncWithStudentState: syncWithStudentState
  };

  document.addEventListener("DOMContentLoaded", () => {
    const writeInput = document.getElementById("write-input");
    if (writeInput) writeInput.addEventListener("input", updateBlankPreview);
  });

  cleanMicQueryParam();
  if (window.SpeechEngine) window.SpeechEngine.initIosAudioTip();
  if (window.LearningTracker) {
    window.LearningTracker.init({
      page: COURSE.pageId,
      onStateUpdate: syncWithStudentState
    });
  } else {
    renderDayControls();
    if (!(window.SpeechEngine && window.SpeechEngine.isRecording())) {
      renderStoryTab();
    }
    renderVocab();
  }
})();
