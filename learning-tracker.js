/**
 * ============================================================================
 * 兒童英文學習進度控制與雲端紀錄模組（共用前端模組）
 * - 支援多位學習者切換（記憶於本機 localStorage，免登入 Google）
 * - 依據 Google 試算表「開始日期」與「前一關完成度」鎖定未開放單元，防止提早學習
 * - 過關與測驗完成時自動透過 CORS-safe POST (text/plain JSON) 回寫至 Google 試算表
 * ============================================================================
 */
(function () {
  const LS_STUDENT_KEY = "kids_eng_selected_student";
  const LS_CACHE_KEY = "kids_eng_students_cache_v1";
  const LS_OVERRIDE_URL_KEY = "kids_eng_gas_api_url";

  let currentPage = "EngL1"; // "EngL1" | "EngL2"
  let onStateUpdateCb = null;
  let studentsList = [];
  let currentStudent = null;
  let speechScores = [];
  let isSyncing = false;
  let toastTimer = null;

  function getApiUrl() {
    const cfgUrl = (window.APP_CONFIG && window.APP_CONFIG.GAS_API_URL) ? String(window.APP_CONFIG.GAS_API_URL).trim() : "";
    if (cfgUrl) return cfgUrl;
    try {
      return (localStorage.getItem(LS_OVERRIDE_URL_KEY) || "").trim();
    } catch (e) {
      return "";
    }
  }

  function injectStyles() {
    if (document.getElementById("lt-styles")) return;
    const style = document.createElement("style");
    style.id = "lt-styles";
    style.textContent = `
      .lt-bar {
        background: #ffffff; border: 1.5px solid #bfdbfe; border-radius: 14px;
        padding: 10px 12px; margin-bottom: 12px; box-shadow: 0 2px 8px rgba(37, 99, 235, 0.06);
      }
      .lt-bar-top {
        display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;
      }
      .lt-user-chip {
        display: inline-flex; align-items: center; gap: 6px; font-weight: 800;
        color: #1e3a8a; font-size: 0.92rem;
      }
      .lt-actions { display: flex; gap: 6px; align-items: center; }
      .lt-mini-btn {
        border: 1px solid #cbd5e1; background: #f8fafc; color: #334155;
        border-radius: 8px; padding: 5px 9px; font-size: 0.78rem; font-weight: 700; cursor: pointer;
      }
      .lt-mini-btn:hover { background: #e2e8f0; }
      .lt-banner {
        margin-top: 6px; font-size: 0.8rem; color: #1d4ed8; background: #eff6ff;
        padding: 6px 9px; border-radius: 8px; line-height: 1.45; font-weight: 600;
      }
      .lt-guard-card {
        background: #ffffff; border: 2px dashed #f59e0b; border-radius: 16px;
        padding: 24px 18px; text-align: center; margin-bottom: 14px;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.05);
      }
      .lt-guard-icon { font-size: 2.4rem; margin-bottom: 8px; }
      .lt-guard-title { font-size: 1.12rem; font-weight: 800; color: #1e293b; margin-bottom: 8px; }
      .lt-guard-desc { font-size: 0.92rem; color: #475569; line-height: 1.6; margin-bottom: 16px; }
      .lt-modal-backdrop {
        position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55);
        display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 9999;
      }
      .lt-modal-backdrop.hidden { display: none !important; }
      .lt-modal {
        background: #ffffff; border-radius: 18px; padding: 22px 18px; width: 100%; max-width: 400px;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.2); text-align: center;
      }
      .lt-student-grid {
        display: flex; flex-direction: column; gap: 10px; margin-top: 14px;
      }
      .lt-student-btn {
        width: 100%; padding: 13px 14px; border-radius: 12px; border: 2px solid #bfdbfe;
        background: #eff6ff; color: #1d4ed8; font-size: 1rem; font-weight: 800;
        cursor: pointer; display: flex; justify-content: space-between; align-items: center;
      }
      .lt-student-btn:hover { background: #dbeafe; border-color: #2563eb; }
      .lt-student-meta { font-size: 0.78rem; font-weight: 600; color: #475569; }
      .lt-toast {
        position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%);
        background: #0f172a; color: #ffffff; padding: 11px 16px; border-radius: 12px;
        font-size: 0.88rem; font-weight: 700; box-shadow: 0 8px 24px rgba(0,0,0,0.22);
        z-index: 10000; max-width: 92vw; text-align: center; line-height: 1.45;
      }
      .lt-toast.hidden { display: none !important; }
      .day-btn.locked {
        background: #f1f5f9 !important; color: #94a3b8 !important;
        border-color: #e2e8f0 !important; opacity: 0.82;
      }
      .day-btn.locked .day-count { color: #94a3b8 !important; }
      .day-btn.completed:not(.active) {
        border-color: #86efac; background: #f0fdf4;
      }
      .top-nav-locked {
        background: #f1f5f9 !important; color: #64748b !important;
        border: 1px dashed #cbd5e1;
      }
    `;
    document.head.appendChild(style);
  }

  function injectUIContainers() {
    const appContainer = document.querySelector(".app-container");
    if (!appContainer) return;

    // 1. 頂部學習者狀態列（插在 header 之後或第一個元素之後）
    if (!document.getElementById("lt-status-bar")) {
      const bar = document.createElement("div");
      bar.id = "lt-status-bar";
      bar.className = "lt-bar";
      bar.innerHTML = `
        <div class="lt-bar-top">
          <div class="lt-user-chip">
            <span>👤 學習者：</span>
            <span id="lt-student-name">載入中...</span>
          </div>
          <div class="lt-actions">
            <button type="button" class="lt-mini-btn" onclick="LearningTracker.openStudentPicker()">🔄 切換學習者</button>
            <button type="button" class="lt-mini-btn" id="lt-sync-btn" onclick="LearningTracker.refreshStatus(true)">☁️ 同步進度</button>
          </div>
        </div>
        <div class="lt-banner" id="lt-schedule-banner">⏳ 正在連線讀取學習紀錄表與開放單元...</div>
      `;
      const headerEl = appContainer.querySelector("header");
      if (headerEl && headerEl.nextSibling) {
        appContainer.insertBefore(bar, headerEl.nextSibling);
      } else {
        appContainer.prepend(bar);
      }
    }

    // 2. 頁面未解鎖防護卡
    if (!document.getElementById("lt-page-guard")) {
      const guard = document.createElement("div");
      guard.id = "lt-page-guard";
      guard.className = "lt-guard-card";
      guard.innerHTML = `
        <div class="lt-guard-icon" id="lt-guard-icon">⏳</div>
        <div class="lt-guard-title" id="lt-guard-title">正在同步學習排程...</div>
        <div class="lt-guard-desc" id="lt-guard-desc">系統正在確認你的開始日期與目前解鎖單元，請稍候一下喔！</div>
        <div id="lt-guard-actions" style="display: flex; gap: 8px; justify-content: center; flex-wrap: wrap;"></div>
      `;
      const mainContent = document.getElementById("app-main-content");
      if (mainContent && mainContent.parentNode) {
        mainContent.parentNode.insertBefore(guard, mainContent);
      } else {
        appContainer.appendChild(guard);
      }
    }

    // 3. 選擇學習者 Modal
    if (!document.getElementById("lt-picker-backdrop")) {
      const backdrop = document.createElement("div");
      backdrop.id = "lt-picker-backdrop";
      backdrop.className = "lt-modal-backdrop hidden";
      backdrop.innerHTML = `
        <div class="lt-modal">
          <div style="font-size: 1.8rem; margin-bottom: 4px;">👋</div>
          <div style="font-size: 1.15rem; font-weight: 800; color: #1e293b;">請問今天是誰要學習？</div>
          <div style="font-size: 0.85rem; color: #64748b; margin-top: 4px;">選擇你的名字，系統會載入你的專屬進度喔！</div>
          <div class="lt-student-grid" id="lt-student-grid"></div>
        </div>
      `;
      document.body.appendChild(backdrop);
    }

    // 4. 浮動提示 Toast
    if (!document.getElementById("lt-toast")) {
      const toast = document.createElement("div");
      toast.id = "lt-toast";
      toast.className = "lt-toast hidden";
      document.body.appendChild(toast);
    }
  }

  function showToast(msg, durationMs = 3600) {
    const el = document.getElementById("lt-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.add("hidden");
    }, durationMs);
  }

  function saveStudentsCache(serverDate, students) {
    try {
      localStorage.setItem(LS_CACHE_KEY, JSON.stringify({ serverDate, students, ts: Date.now() }));
    } catch (e) {}
  }

  function loadStudentsCache() {
    try {
      const raw = localStorage.getItem(LS_CACHE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function getSavedStudentName() {
    try {
      return (localStorage.getItem(LS_STUDENT_KEY) || "").trim();
    } catch (e) {
      return "";
    }
  }

  function setSavedStudentName(name) {
    try {
      localStorage.setItem(LS_STUDENT_KEY, name);
    } catch (e) {}
  }

  function renderTopBarAndGuard(errorMsg) {
    const nameEl = document.getElementById("lt-student-name");
    const bannerEl = document.getElementById("lt-schedule-banner");
    const guardEl = document.getElementById("lt-page-guard");
    const mainEl = document.getElementById("app-main-content");
    const guardIcon = document.getElementById("lt-guard-icon");
    const guardTitle = document.getElementById("lt-guard-title");
    const guardDesc = document.getElementById("lt-guard-desc");
    const guardActions = document.getElementById("lt-guard-actions");

    const apiUrl = getApiUrl();
    if (!apiUrl) {
      if (nameEl) nameEl.textContent = "尚未綁定試算表";
      if (bannerEl) bannerEl.textContent = "⚠️ 尚未設定 Google Apps Script 紀錄表網址（config.js）";
      if (mainEl) mainEl.classList.add("hidden");
      if (guardEl) {
        guardEl.classList.remove("hidden");
        guardIcon.textContent = "⚙️";
        guardTitle.textContent = "請先綁定學習紀錄表 API 網址";
        guardDesc.innerHTML = "家長請先部署 Google Apps Script Web App，並將取得的 <code>https://script.google.com/macros/s/.../exec</code> 網址填入 <code>config.js</code>（或點下方按鈕直接貼上測試）。";
        guardActions.innerHTML = `<button type="button" class="btn-primary" onclick="LearningTracker.promptApiUrl()">🔗 貼上 GAS Web App 網址</button>`;
      }
      return;
    }

    if (errorMsg && !currentStudent) {
      if (nameEl) nameEl.textContent = "連線失敗";
      if (bannerEl) bannerEl.textContent = "❌ 無法讀取學習紀錄表：" + errorMsg;
      if (mainEl) mainEl.classList.add("hidden");
      if (guardEl) {
        guardEl.classList.remove("hidden");
        guardIcon.textContent = "📡";
        guardTitle.textContent = "無法連線至學習紀錄表";
        guardDesc.textContent = "為確保依開始日期學習、不提早跳關，請確認家長已在 Google Apps Script 點擊一次「初始化建立學習紀錄表」完成授權，並確認網路連線正常。（提示：" + errorMsg + "）";
        guardActions.innerHTML = `
          <button type="button" class="btn-primary" onclick="LearningTracker.refreshStatus(true)">🔄 重新連線同步</button>
          <button type="button" class="lt-mini-btn" style="padding: 10px 12px;" onclick="LearningTracker.promptApiUrl()">🔗 更換 API 網址</button>
        `;
      }
      return;
    }

    if (!currentStudent) {
      if (nameEl) nameEl.textContent = "請選擇學習者";
      if (bannerEl) bannerEl.textContent = "👆 請先選擇你的名字以載入學習進度";
      if (mainEl) mainEl.classList.add("hidden");
      if (guardEl) guardEl.classList.remove("hidden");
      return;
    }

    if (nameEl) nameEl.textContent = currentStudent.name + `（已完成 ${currentStudent.completedLevel}/6 關）`;
    if (bannerEl) bannerEl.textContent = currentStudent.banner || "";

    // 判斷目前頁面是否可進入
    if (currentPage === "EngL1") {
      if (currentStudent.unlockedLevel <= 0) {
        if (mainEl) mainEl.classList.add("hidden");
        if (guardEl) {
          guardEl.classList.remove("hidden");
          guardIcon.textContent = "⏳";
          guardTitle.textContent = "還沒到開始學習日期喔！";
          guardDesc.textContent = `「${currentStudent.name}」的開始日期設定為 ${currentStudent.startDate}（目前日期：${currentStudent.today}），不能提早學習喔！等開始日期到了再回來挑戰 Day 1 吧！`;
          guardActions.innerHTML = `
            <button type="button" class="btn-secondary" onclick="LearningTracker.openStudentPicker()">👤 切換其他學習者</button>
            <button type="button" class="btn-primary" onclick="LearningTracker.refreshStatus(true)">🔄 重新檢查日期</button>
          `;
        }
      } else {
        if (guardEl) guardEl.classList.add("hidden");
        if (mainEl) mainEl.classList.remove("hidden");
      }
    } else if (currentPage === "EngL2") {
      if (currentStudent.unlockedLevel < 6) {
        if (mainEl) mainEl.classList.add("hidden");
        if (guardEl) {
          guardEl.classList.remove("hidden");
          guardIcon.textContent = "🔒";
          guardTitle.textContent = "EngL2 進階闖關尚未解鎖";
          guardDesc.textContent = getLockReason(6);
          guardActions.innerHTML = `
            <a href="./EngL1.html" style="padding: 11px 18px; border-radius: 10px; background: #2563eb; color: #fff; text-decoration: none; font-weight: 700;">📘 返回 EngL1 繼續闖關</a>
            <button type="button" class="lt-mini-btn" style="padding: 11px 14px;" onclick="LearningTracker.openStudentPicker()">👤 切換學習者</button>
          `;
        }
      } else {
        if (guardEl) guardEl.classList.add("hidden");
        if (mainEl) mainEl.classList.remove("hidden");
      }
    }

    if (typeof onStateUpdateCb === "function") {
      onStateUpdateCb(currentStudent);
    }
  }

  function openStudentPicker() {
    if (!studentsList || studentsList.length === 0) {
      refreshStatus(true);
      return;
    }
    const backdrop = document.getElementById("lt-picker-backdrop");
    const grid = document.getElementById("lt-student-grid");
    if (!backdrop || !grid) return;

    grid.innerHTML = "";
    studentsList.forEach(st => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lt-student-btn";
      const progressLabel = st.unlockedLevel <= 0
        ? `⏳ ${st.startDate} 開始`
        : (st.completedLevel >= 6 ? "🏆 全部完成" : `開放至第 ${st.unlockedLevel} 關`);
      btn.innerHTML = `
        <span>🎓 ${st.name}</span>
        <span class="lt-student-meta">${progressLabel}</span>
      `;
      btn.onclick = () => {
        selectStudent(st.name);
        backdrop.classList.add("hidden");
      };
      grid.appendChild(btn);
    });
    backdrop.classList.remove("hidden");
  }

  function selectStudent(name) {
    const found = studentsList.find(s => s.name === name);
    if (!found) return;
    currentStudent = found;
    speechScores = [];
    setSavedStudentName(found.name);
    renderTopBarAndGuard();
  }

  async function refreshStatus(manual = false) {
    const apiUrl = getApiUrl();
    if (!apiUrl) {
      renderTopBarAndGuard();
      return;
    }
    if (isSyncing) return;
    isSyncing = true;

    const syncBtn = document.getElementById("lt-sync-btn");
    if (syncBtn) syncBtn.textContent = "⏳ 同步中...";

    try {
      const sep = apiUrl.includes("?") ? "&" : "?";
      const res = await fetch(`${apiUrl}${sep}action=status&_t=${Date.now()}`, {
        method: "GET",
        cache: "no-store"
      });
      const data = await res.json();
      if (!data || !data.ok) {
        throw new Error((data && data.error) || "回傳格式錯誤");
      }

      studentsList = Array.isArray(data.students) ? data.students : [];
      saveStudentsCache(data.serverDate, studentsList);

      const savedName = getSavedStudentName();
      const matched = studentsList.find(s => s.name === savedName);

      if (matched) {
        currentStudent = matched;
        renderTopBarAndGuard();
      } else if (studentsList.length === 1) {
        selectStudent(studentsList[0].name);
      } else if (studentsList.length > 1) {
        currentStudent = null;
        renderTopBarAndGuard();
        openStudentPicker();
      } else {
        throw new Error("試算表「學生設定」目前沒有任何學生資料，請先新增一列學生姓名與開始日期。");
      }

      if (manual) showToast("✅ 已同步最新學習排程與紀錄！");
    } catch (err) {
      // 若網路短暫失敗，僅在「快取日期等於今天」時才允許使用本機快取，避免調時間或斷網偷跑隔天進度
      const cached = loadStudentsCache();
      const localToday = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD
      if (cached && cached.serverDate === localToday && Array.isArray(cached.students)) {
        studentsList = cached.students;
        const savedName = getSavedStudentName();
        currentStudent = studentsList.find(s => s.name === savedName) || null;
        if (currentStudent) {
          renderTopBarAndGuard();
          showToast("⚠️ 離線使用今日已驗證之進度快取");
        } else {
          renderTopBarAndGuard(err.message || String(err));
        }
      } else {
        renderTopBarAndGuard(err.message || String(err));
      }
    } finally {
      isSyncing = false;
      if (syncBtn) syncBtn.textContent = "☁️ 同步進度";
    }
  }

  function getLockReason(level) {
    if (!currentStudent) return "🔒 請先選擇學習者並完成進度同步。";
    const lockInfo = currentStudent.unitLocks && currentStudent.unitLocks[level];
    if (lockInfo && lockInfo.reason) return lockInfo.reason;
    return "🔒 此單元尚未解鎖，不能提早學習喔！";
  }

  function showLockedNotice(level) {
    showToast(getLockReason(level), 4200);
  }

  function recordSpeechScore(similarity0to1) {
    const pct = Math.max(0, Math.min(100, Math.round(Number(similarity0to1) * 100)));
    if (!isNaN(pct)) speechScores.push(pct);
  }

  function resetSpeechScores() {
    speechScores = [];
  }

  function getAverageSpeechScore() {
    if (!speechScores.length) return "";
    const sum = speechScores.reduce((a, b) => a + b, 0);
    return Math.round(sum / speechScores.length);
  }

  async function postEvent(payload) {
    const apiUrl = getApiUrl();
    if (!apiUrl || !currentStudent) return null;

    const bodyObj = {
      ...payload,
      studentName: currentStudent.name
    };

    // 使用 text/plain 傳送 JSON，避免瀏覽器對 Google Apps Script 發送 OPTIONS 預檢請求造成 CORS 失敗
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(bodyObj)
    });
    return await res.json();
  }

  async function reportUnitComplete({ unitLevel, unitTitle, detail }) {
    if (!currentStudent) return;
    const avgSpeech = getAverageSpeechScore();
    showToast("☁️ 正在將過關紀錄寫入 Google 試算表...", 3000);
    try {
      const data = await postEvent({
        eventType: "complete_unit",
        unitLevel: unitLevel,
        unitTitle: unitTitle,
        detail: detail,
        speechAccuracy: avgSpeech
      });
      speechScores = [];
      if (data && data.ok) {
        if (Array.isArray(data.students)) {
          studentsList = data.students;
          saveStudentsCache(data.serverDate, studentsList);
        }
        if (data.student) {
          currentStudent = data.student;
          renderTopBarAndGuard();
        }
        showToast("🎉 過關紀錄已成功存入 Google 學習紀錄表！", 4000);
      } else {
        showToast("⚠️ 紀錄上傳提示：" + ((data && data.error) || "未知錯誤"), 4500);
      }
    } catch (err) {
      showToast("⚠️ 紀錄寫入失敗，請檢查網路連線：" + (err.message || err), 4500);
    }
  }

  async function reportQuizProgress({ unitTitle, correct, total }) {
    if (!currentStudent) return;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    try {
      const data = await postEvent({
        eventType: "quiz_record",
        unitLevel: currentStudent.unlockedLevel,
        unitTitle: unitTitle,
        detail: `聽音選詞累計答對 ${correct} / ${total} 題（正確率 ${pct}%）`,
        speechAccuracy: ""
      });
      if (data && data.ok) {
        showToast(`☁️ 已自動記錄測驗成績（${correct}/${total}）至試算表！`, 3000);
      }
    } catch (e) {}
  }

  function promptApiUrl() {
    const current = getApiUrl();
    const input = window.prompt("請貼上 Google Apps Script 部署後的網頁應用程式網址（以 /exec 結尾）：", current);
    if (input === null) return;
    const trimmed = input.trim();
    try {
      if (trimmed) {
        localStorage.setItem(LS_OVERRIDE_URL_KEY, trimmed);
      } else {
        localStorage.removeItem(LS_OVERRIDE_URL_KEY);
      }
    } catch (e) {}
    refreshStatus(true);
  }

  window.LearningTracker = {
    init: function (opts) {
      currentPage = (opts && opts.page) ? opts.page : "EngL1";
      onStateUpdateCb = (opts && opts.onStateUpdate) ? opts.onStateUpdate : null;
      injectStyles();
      injectUIContainers();
      renderTopBarAndGuard();
      refreshStatus(false);
    },
    getStudent: function () { return currentStudent; },
    getMaxEngL1Day: function () {
      if (!currentStudent || currentStudent.unlockedLevel <= 0) return 0;
      return Math.min(5, currentStudent.unlockedLevel);
    },
    isLevelUnlocked: function (level) {
      return Boolean(currentStudent && currentStudent.unlockedLevel >= level);
    },
    isLevelCompleted: function (level) {
      return Boolean(currentStudent && currentStudent.completedLevel >= level);
    },
    getLockReason: getLockReason,
    showLockedNotice: showLockedNotice,
    recordSpeechScore: recordSpeechScore,
    resetSpeechScores: resetSpeechScores,
    reportUnitComplete: reportUnitComplete,
    reportQuizProgress: reportQuizProgress,
    openStudentPicker: openStudentPicker,
    refreshStatus: refreshStatus,
    promptApiUrl: promptApiUrl
  };
})();
