/**
 * ============================================================================
 * 兒童英文學習進度控制、帳號登入註冊與管理者解鎖模組（共用前端模組）
 * - 右上角小勾勾：打勾輸入 10010227 解鎖所有鎖定功能並切換為管理者，顯示「清除資料」可刪除所選使用者
 * - 第一次登入：可建立（Create）使用者與密碼並記錄至 Google 試算表與本機；之後自動記住原使用者，亦可隨時切換使用者
 * ============================================================================
 */
(function () {
  const ADMIN_PIN = "10010227";
  const LS_AUTH_USER_KEY = "kids_eng_auth_user_v2";
  const LS_CACHE_KEY = "kids_eng_students_cache_v2";
  const LS_OVERRIDE_URL_KEY = "kids_eng_gas_api_url";
  const SS_ADMIN_KEY = "kids_eng_admin_unlocked";

  let currentPage = "EngL1"; // "EngL1" | "EngL2"
  let onStateUpdateCb = null;
  let studentsList = [];
  let currentStudent = null;
  let speechScores = [];
  let isSyncing = false;
  let isAdminMode = false;
  let authModalTab = "login"; // "login" | "create"
  let selectedLoginCandidate = "";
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

  function loadAdminSession() {
    try {
      return sessionStorage.getItem(SS_ADMIN_KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  function saveAdminSession(active) {
    try {
      if (active) sessionStorage.setItem(SS_ADMIN_KEY, "1");
      else sessionStorage.removeItem(SS_ADMIN_KEY);
    } catch (e) {}
  }

  function getRememberedUser() {
    try {
      const raw = localStorage.getItem(LS_AUTH_USER_KEY);
      if (!raw) return "";
      const parsed = JSON.parse(raw);
      return (parsed && parsed.name) ? String(parsed.name).trim() : "";
    } catch (e) {
      return "";
    }
  }

  function setRememberedUser(name) {
    try {
      if (name) {
        localStorage.setItem(LS_AUTH_USER_KEY, JSON.stringify({ name: name, ts: Date.now() }));
      } else {
        localStorage.removeItem(LS_AUTH_USER_KEY);
      }
    } catch (e) {}
  }

  function saveStudentsCache(serverDate, students) {
    try {
      localStorage.setItem(LS_CACHE_KEY, JSON.stringify({ serverDate, students, ts: Date.now() }));
    } catch (e) {}
  }

  function loadStudentsCache() {
    try {
      const raw = localStorage.getItem(LS_CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function injectStyles() {
    if (document.getElementById("lt-styles")) return;
    const style = document.createElement("style");
    style.id = "lt-styles";
    style.textContent = `
      /* 右上角小小管理者勾勾 */
      .lt-admin-corner {
        position: fixed; top: 8px; right: 10px; z-index: 10005;
        display: inline-flex; align-items: center; justify-content: center;
        background: rgba(255, 255, 255, 0.75); border: 1px solid #cbd5e1;
        border-radius: 6px; padding: 3px 5px; cursor: pointer;
        opacity: 0.45; transition: opacity 0.2s, box-shadow 0.2s, background 0.2s;
      }
      .lt-admin-corner:hover, .lt-admin-corner.active {
        opacity: 1; background: #fffbeb; border-color: #f59e0b;
        box-shadow: 0 2px 8px rgba(245, 158, 11, 0.25);
      }
      .lt-admin-corner input[type="checkbox"] {
        width: 15px; height: 15px; margin: 0; cursor: pointer; accent-color: #d97706;
      }

      /* 頂部使用者狀態列 */
      .lt-bar {
        background: #ffffff; border: 1.5px solid #bfdbfe; border-radius: 14px;
        padding: 10px 12px; margin-bottom: 10px; box-shadow: 0 2px 8px rgba(37, 99, 235, 0.06);
      }
      .lt-bar-top {
        display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;
      }
      .lt-user-chip {
        display: inline-flex; align-items: center; gap: 6px; font-weight: 800;
        color: #1e3a8a; font-size: 0.92rem;
      }
      .lt-actions { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
      .lt-mini-btn {
        border: 1px solid #cbd5e1; background: #f8fafc; color: #334155;
        border-radius: 8px; padding: 5px 9px; font-size: 0.78rem; font-weight: 700; cursor: pointer;
      }
      .lt-mini-btn:hover { background: #e2e8f0; }
      .lt-banner {
        margin-top: 6px; font-size: 0.8rem; color: #1d4ed8; background: #eff6ff;
        padding: 6px 9px; border-radius: 8px; line-height: 1.45; font-weight: 600;
      }

      /* 管理者控制列（打勾解鎖後出現） */
      .lt-admin-bar {
        background: #fffbeb; border: 1.5px solid #f59e0b; border-radius: 14px;
        padding: 10px 12px; margin-bottom: 12px; box-shadow: 0 2px 10px rgba(245, 158, 11, 0.12);
      }
      .lt-admin-bar.hidden { display: none !important; }
      .lt-admin-head {
        display: flex; justify-content: space-between; align-items: center;
        gap: 8px; flex-wrap: wrap; margin-bottom: 8px;
      }
      .lt-admin-badge {
        font-size: 0.85rem; font-weight: 800; color: #b45309;
      }
      .lt-admin-controls {
        display: flex; gap: 8px; align-items: center; flex-wrap: wrap;
      }
      .lt-admin-select {
        flex: 1; min-width: 130px; padding: 7px 10px; border-radius: 8px;
        border: 1.5px solid #fcd34d; background: #ffffff; font-size: 0.88rem;
        font-weight: 700; color: #1e293b;
      }
      .lt-btn-danger {
        border: none; background: #dc2626; color: #ffffff; border-radius: 8px;
        padding: 7px 12px; font-size: 0.84rem; font-weight: 800; cursor: pointer;
      }
      .lt-btn-danger:hover { background: #b91c1c; }

      /* 頁面防護卡 */
      .lt-guard-card {
        background: #ffffff; border: 2px dashed #f59e0b; border-radius: 16px;
        padding: 24px 18px; text-align: center; margin-bottom: 14px;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.05);
      }
      .lt-guard-card.hidden { display: none !important; }
      .lt-guard-icon { font-size: 2.3rem; margin-bottom: 8px; }
      .lt-guard-title { font-size: 1.12rem; font-weight: 800; color: #1e293b; margin-bottom: 8px; }
      .lt-guard-desc { font-size: 0.9rem; color: #475569; line-height: 1.6; margin-bottom: 16px; }

      /* 彈窗 Modal */
      .lt-modal-backdrop {
        position: fixed; inset: 0; background: rgba(15, 23, 42, 0.58);
        display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 10000;
      }
      .lt-modal-backdrop.hidden { display: none !important; }
      .lt-modal {
        background: #ffffff; border-radius: 18px; padding: 20px 18px; width: 100%; max-width: 400px;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22); text-align: center; max-height: 90vh; overflow-y: auto;
      }
      .lt-auth-tabs {
        display: grid; grid-template-columns: 1fr 1fr; gap: 6px;
        background: #f1f5f9; padding: 4px; border-radius: 10px; margin-bottom: 14px;
      }
      .lt-auth-tab {
        border: none; border-radius: 8px; padding: 8px 6px; font-size: 0.86rem;
        font-weight: 800; cursor: pointer; background: transparent; color: #64748b;
      }
      .lt-auth-tab.active {
        background: #ffffff; color: #2563eb; box-shadow: 0 1px 4px rgba(0,0,0,0.08);
      }
      .lt-input {
        width: 100%; padding: 11px 12px; border-radius: 10px; border: 1.5px solid #cbd5e1;
        font-size: 0.96rem; margin-bottom: 10px; outline: none; box-sizing: border-box;
      }
      .lt-input:focus { border-color: #2563eb; }
      .lt-user-list {
        display: flex; flex-direction: column; gap: 7px; margin-bottom: 12px;
        max-height: 180px; overflow-y: auto; text-align: left;
      }
      .lt-user-item {
        width: 100%; padding: 10px 12px; border-radius: 10px; border: 1.5px solid #e2e8f0;
        background: #f8fafc; color: #1e293b; font-size: 0.94rem; font-weight: 700;
        cursor: pointer; display: flex; justify-content: space-between; align-items: center;
      }
      .lt-user-item.selected {
        border-color: #2563eb; background: #eff6ff; color: #1d4ed8;
      }
      .lt-student-meta { font-size: 0.76rem; font-weight: 600; color: #64748b; }
      .lt-err-text {
        color: #dc2626; font-size: 0.84rem; font-weight: 700; margin-bottom: 10px; min-height: 18px;
      }

      /* 浮動提示 Toast */
      .lt-toast {
        position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%);
        background: #0f172a; color: #ffffff; padding: 11px 16px; border-radius: 12px;
        font-size: 0.88rem; font-weight: 700; box-shadow: 0 8px 24px rgba(0,0,0,0.22);
        z-index: 10010; max-width: 92vw; text-align: center; line-height: 1.45;
      }
      .lt-toast.hidden { display: none !important; }

      /* 逐字發音對照與錄音回放卡片 */
      .pc-box {
        margin-top: 10px; padding: 12px; border-radius: 12px;
        background: #f8fafc; border: 1.5px solid #cbd5e1; text-align: left;
      }
      .pc-box.hidden { display: none !important; }
      .pc-hint {
        font-size: 0.78rem; color: #64748b; font-weight: 700; margin-bottom: 8px;
      }
      .pc-words {
        display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px;
      }
      .pc-chip {
        border-radius: 8px; padding: 5px 9px; font-size: 0.92rem; font-weight: 700;
        cursor: pointer; border: 1.5px solid transparent; transition: transform 0.1s;
        display: inline-flex; align-items: center; gap: 4px;
      }
      .pc-chip:active { transform: scale(0.96); }
      .pc-chip-ok {
        background: #dcfce7; color: #15803d; border-color: #86efac;
      }
      .pc-chip-miss {
        background: #fee2e2; color: #b91c1c; border-color: #fca5a5;
      }
      .pc-chip-opt {
        background: #f1f5f9; color: #64748b; border: 1.5px dashed #cbd5e1; font-size: 0.84rem;
      }
      .pc-actions {
        display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px;
      }
      .pc-btn-audio {
        flex: 1; min-width: 135px; padding: 9px 10px; border-radius: 9px;
        border: 1.5px solid #bfdbfe; background: #eff6ff; color: #1d4ed8;
        font-size: 0.86rem; font-weight: 800; cursor: pointer;
      }
      .pc-btn-audio.my-voice {
        border-color: #ddd6fe; background: #f5f3ff; color: #6d28d9;
      }
      .pc-btn-next {
        width: 100%; margin-top: 10px; padding: 12px; border-radius: 10px;
        border: none; background: #16a34a; color: #ffffff; font-size: 0.96rem;
        font-weight: 800; cursor: pointer; box-shadow: 0 3px 10px rgba(22, 163, 74, 0.25);
      }
      .pc-mic-test-wrap {
        margin-top: 8px; text-align: center;
      }
      .pc-mic-test-panel {
        margin-top: 8px; padding: 10px 12px; border-radius: 10px;
        background: #f1f5f9; border: 1px solid #cbd5e1; text-align: left; font-size: 0.82rem;
      }
      .pc-meter-track {
        width: 100%; height: 12px; background: #e2e8f0; border-radius: 999px;
        overflow: hidden; margin: 6px 0;
      }
      .pc-meter-fill {
        height: 100%; width: 0%; background: linear-gradient(90deg, #22c55e, #16a34a);
        transition: width 0.06s linear; border-radius: 999px;
      }

      /* 天數鎖定與完成樣式 */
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
    // 0. 右上角小小勾勾
    if (!document.getElementById("lt-admin-corner")) {
      const corner = document.createElement("label");
      corner.id = "lt-admin-corner";
      corner.className = "lt-admin-corner" + (isAdminMode ? " active" : "");
      corner.title = "管理者模式";
      corner.innerHTML = `<input type="checkbox" id="lt-admin-checkbox" ${isAdminMode ? "checked" : ""} />`;
      document.body.appendChild(corner);

      const cb = corner.querySelector("#lt-admin-checkbox");
      cb.addEventListener("change", function () {
        if (cb.checked) {
          // 先維持未勾選，跳出密碼視窗驗證 10010227
          cb.checked = false;
          openAdminPasswordModal();
        } else {
          exitAdminMode();
        }
      });
    }

    const appContainer = document.querySelector(".app-container");
    if (!appContainer) return;

    // 1. 頂部學習者狀態列
    if (!document.getElementById("lt-status-bar")) {
      const bar = document.createElement("div");
      bar.id = "lt-status-bar";
      bar.className = "lt-bar";
      bar.innerHTML = `
        <div class="lt-bar-top">
          <div class="lt-user-chip">
            <span>👤 使用者：</span>
            <span id="lt-student-name">載入中...</span>
          </div>
          <div class="lt-actions">
            <button type="button" class="lt-mini-btn" onclick="LearningTracker.openAuthModal('login')">🔄 切換使用者</button>
            <button type="button" class="lt-mini-btn" onclick="LearningTracker.openAuthModal('create')">➕ 新增帳號</button>
            <button type="button" class="lt-mini-btn" id="lt-sync-btn" onclick="LearningTracker.refreshStatus(true)">☁️ 同步</button>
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

    // 2. 管理者功能列（打勾輸入 10010227 後顯示「清除資料」）
    if (!document.getElementById("lt-admin-bar")) {
      const adminBar = document.createElement("div");
      adminBar.id = "lt-admin-bar";
      adminBar.className = "lt-admin-bar hidden";
      adminBar.innerHTML = `
        <div class="lt-admin-head">
          <span class="lt-admin-badge">🛠️ 管理者模式（已解開全部鎖定單元）</span>
          <button type="button" class="lt-mini-btn" onclick="LearningTracker.exitAdminMode()">退出管理者</button>
        </div>
        <div class="lt-admin-controls">
          <select id="lt-admin-user-select" class="lt-admin-select"></select>
          <button type="button" class="lt-btn-danger" onclick="LearningTracker.openClearDataModal()">🗑️ 清除資料</button>
        </div>
      `;
      const statusBar = document.getElementById("lt-status-bar");
      if (statusBar && statusBar.parentNode) {
        statusBar.parentNode.insertBefore(adminBar, statusBar.nextSibling);
      } else {
        appContainer.prepend(adminBar);
      }
    }

    // 3. 頁面未解鎖防護卡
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

    // 4. 使用者登入／建立新帳號 Modal
    if (!document.getElementById("lt-auth-backdrop")) {
      const backdrop = document.createElement("div");
      backdrop.id = "lt-auth-backdrop";
      backdrop.className = "lt-modal-backdrop hidden";
      backdrop.innerHTML = `
        <div class="lt-modal">
          <div class="lt-auth-tabs">
            <button type="button" class="lt-auth-tab active" id="lt-tab-create" onclick="LearningTracker.switchAuthTab('create')">➕ 建立新使用者</button>
            <button type="button" class="lt-auth-tab" id="lt-tab-login" onclick="LearningTracker.switchAuthTab('login')">🔑 切換既有使用者</button>
          </div>

          <div id="lt-pane-login">
            <div style="font-size: 0.85rem; color: #64748b; margin-bottom: 8px;">點選你的名字並輸入密碼（登入後會自動記住你）：</div>
            <div class="lt-user-list" id="lt-user-list"></div>
            <input type="password" class="lt-input" id="lt-login-pwd" placeholder="請輸入你的密碼..." autocomplete="current-password" />
            <div class="lt-err-text" id="lt-login-err"></div>
            <button type="button" class="btn-primary" id="lt-btn-do-login" style="width: 100%; padding: 12px; border-radius: 10px; font-weight: 800;" onclick="LearningTracker.submitLogin()">🚀 登入開始學習</button>
          </div>

          <div id="lt-pane-create" class="hidden">
            <div style="font-size: 0.85rem; color: #64748b; margin-bottom: 10px;">第一次使用請建立你的名稱與密碼，系統會自動記錄到學習表：</div>
            <input type="text" class="lt-input" id="lt-create-name" placeholder="請輸入使用者名稱（例如：小明）" autocomplete="off" />
            <input type="password" class="lt-input" id="lt-create-pwd" placeholder="請設定登入密碼" autocomplete="new-password" />
            <div class="lt-err-text" id="lt-create-err"></div>
            <button type="button" class="btn-success" id="lt-btn-do-create" style="width: 100%; padding: 12px; border-radius: 10px; font-weight: 800; background: #16a34a; color: #fff; border: none; cursor: pointer;" onclick="LearningTracker.submitCreateUser()">✅ 建立帳號並開始學習</button>
          </div>

          <button type="button" class="lt-mini-btn hidden" id="lt-auth-cancel-btn" style="width: 100%; margin-top: 10px; padding: 9px;" onclick="LearningTracker.closeAuthModal()">取消（繼續使用目前帳號）</button>
        </div>
      `;
      document.body.appendChild(backdrop);

      document.getElementById("lt-login-pwd").addEventListener("keydown", (e) => {
        if (e.key === "Enter") submitLogin();
      });
      document.getElementById("lt-create-pwd").addEventListener("keydown", (e) => {
        if (e.key === "Enter") submitCreateUser();
      });
    }

    // 5. 管理者密碼驗證 Modal
    if (!document.getElementById("lt-admin-pwd-backdrop")) {
      const adminModal = document.createElement("div");
      adminModal.id = "lt-admin-pwd-backdrop";
      adminModal.className = "lt-modal-backdrop hidden";
      adminModal.style.zIndex = "10006";
      adminModal.innerHTML = `
        <div class="lt-modal" style="max-width: 340px;">
          <div style="font-size: 1.8rem; margin-bottom: 4px;">🔐</div>
          <div style="font-size: 1.08rem; font-weight: 800; color: #1e293b; margin-bottom: 6px;">管理者驗證</div>
          <div style="font-size: 0.84rem; color: #64748b; margin-bottom: 12px;">請輸入管理者密碼以解開所有鎖定功能：</div>
          <input type="password" class="lt-input" id="lt-admin-pwd-input" inputmode="numeric" placeholder="請輸入管理者密碼..." />
          <div class="lt-err-text" id="lt-admin-pwd-err"></div>
          <div style="display: flex; gap: 8px;">
            <button type="button" class="lt-mini-btn" style="flex: 1; padding: 10px;" onclick="LearningTracker.closeAdminPasswordModal()">取消</button>
            <button type="button" class="btn-primary" style="flex: 1; padding: 10px; border-radius: 8px; background: #d97706; color: #fff; border: none; font-weight: 800; cursor: pointer;" onclick="LearningTracker.confirmAdminPassword()">確認解鎖</button>
          </div>
        </div>
      `;
      document.body.appendChild(adminModal);

      document.getElementById("lt-admin-pwd-input").addEventListener("keydown", (e) => {
        if (e.key === "Enter") confirmAdminPassword();
        if (e.key === "Escape") closeAdminPasswordModal();
      });
    }

    // 6. 管理者清除資料確認 Modal
    if (!document.getElementById("lt-clear-backdrop")) {
      const clearModal = document.createElement("div");
      clearModal.id = "lt-clear-backdrop";
      clearModal.className = "lt-modal-backdrop hidden";
      clearModal.style.zIndex = "10006";
      clearModal.innerHTML = `
        <div class="lt-modal" style="max-width: 380px;">
          <div style="font-size: 1.9rem; margin-bottom: 4px;">🗑️</div>
          <div style="font-size: 1.1rem; font-weight: 800; color: #1e293b; margin-bottom: 6px;">清除使用者資料</div>
          <div style="font-size: 0.9rem; color: #475569; line-height: 1.5; margin-bottom: 14px;" id="lt-clear-target-desc"></div>
          <div style="display: flex; flex-direction: column; gap: 8px;">
            <button type="button" class="lt-btn-danger" id="lt-btn-delete-all" style="padding: 11px; font-size: 0.9rem;" onclick="LearningTracker.executeAdminClear('delete_user')">🗑️ 完整刪除此使用者（刪除帳號、密碼與所有紀錄）</button>
            <button type="button" class="lt-mini-btn" id="lt-btn-reset-only" style="padding: 11px; font-size: 0.88rem; background: #fef3c7; color: #b45309; border-color: #fcd34d;" onclick="LearningTracker.executeAdminClear('reset_progress')">🧹 僅清除學習進度與紀錄（保留帳號與密碼）</button>
            <button type="button" class="lt-mini-btn" style="padding: 10px;" onclick="LearningTracker.closeClearDataModal()">取消</button>
          </div>
        </div>
      `;
      document.body.appendChild(clearModal);
    }

    // 7. 浮動 Toast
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

  // ================= 管理者勾勾與清除資料 =================

  function openAdminPasswordModal() {
    const modal = document.getElementById("lt-admin-pwd-backdrop");
    const input = document.getElementById("lt-admin-pwd-input");
    const err = document.getElementById("lt-admin-pwd-err");
    if (!modal || !input) return;
    input.value = "";
    if (err) err.textContent = "";
    modal.classList.remove("hidden");
    setTimeout(() => input.focus(), 60);
  }

  function closeAdminPasswordModal() {
    const modal = document.getElementById("lt-admin-pwd-backdrop");
    const cb = document.getElementById("lt-admin-checkbox");
    if (modal) modal.classList.add("hidden");
    if (cb) cb.checked = isAdminMode;
  }

  function confirmAdminPassword() {
    const input = document.getElementById("lt-admin-pwd-input");
    const err = document.getElementById("lt-admin-pwd-err");
    const val = input ? input.value.trim() : "";
    if (val !== ADMIN_PIN) {
      if (err) err.textContent = "❌ 密碼錯誤，請重新輸入！";
      if (input) input.select();
      return;
    }

    isAdminMode = true;
    saveAdminSession(true);
    const modal = document.getElementById("lt-admin-pwd-backdrop");
    if (modal) modal.classList.add("hidden");
    closeAuthModal(true);
    syncAdminBarUI();
    renderTopBarAndGuard();
    showToast("🛠️ 已進入管理者模式！所有鎖定單元已解開。");
  }

  function exitAdminMode() {
    isAdminMode = false;
    saveAdminSession(false);
    syncAdminBarUI();
    renderTopBarAndGuard();
    if (!currentStudent && studentsList.length >= 0 && getApiUrl()) {
      openAuthModal("create");
    }
    showToast("🔒 已退出管理者模式，恢復一般學習排程管制。");
  }

  function syncAdminBarUI() {
    const cb = document.getElementById("lt-admin-checkbox");
    const corner = document.getElementById("lt-admin-corner");
    const adminBar = document.getElementById("lt-admin-bar");
    const selectEl = document.getElementById("lt-admin-user-select");

    if (cb) cb.checked = isAdminMode;
    if (corner) corner.classList.toggle("active", isAdminMode);
    if (adminBar) adminBar.classList.toggle("hidden", !isAdminMode);

    if (selectEl) {
      const prevVal = selectEl.value;
      selectEl.innerHTML = "";
      if (!studentsList || studentsList.length === 0) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "（目前尚無使用者資料）";
        selectEl.appendChild(opt);
      } else {
        studentsList.forEach(st => {
          const opt = document.createElement("option");
          opt.value = st.name;
          opt.textContent = `${st.name}（已完成 ${st.completedLevel}/10 關｜開始：${st.startDate}）`;
          selectEl.appendChild(opt);
        });
        if (currentStudent && studentsList.some(s => s.name === currentStudent.name)) {
          selectEl.value = currentStudent.name;
        } else if (prevVal && studentsList.some(s => s.name === prevVal)) {
          selectEl.value = prevVal;
        }
      }
    }
  }

  function openClearDataModal() {
    if (!isAdminMode) return;
    const selectEl = document.getElementById("lt-admin-user-select");
    const targetName = selectEl ? selectEl.value : "";
    if (!targetName) {
      showToast("⚠️ 目前沒有可清除的使用者資料！");
      return;
    }
    const descEl = document.getElementById("lt-clear-target-desc");
    if (descEl) {
      descEl.innerHTML = `即將對所選使用者 <strong>「${escapeHtml(targetName)}」</strong> 執行清除，請選擇清除方式：`;
    }
    document.getElementById("lt-clear-backdrop").classList.remove("hidden");
  }

  function closeClearDataModal() {
    const el = document.getElementById("lt-clear-backdrop");
    if (el) el.classList.add("hidden");
  }

  async function executeAdminClear(mode) {
    if (!isAdminMode) return;
    const selectEl = document.getElementById("lt-admin-user-select");
    const targetName = selectEl ? selectEl.value : "";
    if (!targetName) return;

    const btnDel = document.getElementById("lt-btn-delete-all");
    const btnReset = document.getElementById("lt-btn-reset-only");
    if (btnDel) btnDel.disabled = true;
    if (btnReset) btnReset.disabled = true;

    try {
      showToast(`⏳ 正在清除「${targetName}」的資料...`, 4000);
      const data = await rawPost({
        action: "admin_clear_user",
        adminPassword: ADMIN_PIN,
        targetStudentName: targetName,
        mode: mode
      });

      if (!data || !data.ok) {
        throw new Error((data && data.error) || "清除失敗");
      }

      studentsList = Array.isArray(data.students) ? data.students : [];
      saveStudentsCache(data.serverDate, studentsList);

      if (mode === "delete_user") {
        if (getRememberedUser() === targetName) {
          setRememberedUser("");
        }
        if (currentStudent && currentStudent.name === targetName) {
          currentStudent = null;
        }
        showToast(`✅ 已完整刪除使用者「${targetName}」與所有學習紀錄！`, 4000);
      } else {
        if (currentStudent && currentStudent.name === targetName) {
          currentStudent = studentsList.find(s => s.name === targetName) || null;
        }
        showToast(`✅ 已清除「${targetName}」的學習進度與紀錄（帳號已保留）！`, 4000);
      }

      closeClearDataModal();
      syncAdminBarUI();
      renderTopBarAndGuard();
    } catch (err) {
      showToast("❌ 清除失敗：" + (err.message || err), 4500);
    } finally {
      if (btnDel) btnDel.disabled = false;
      if (btnReset) btnReset.disabled = false;
    }
  }

  // ================= 使用者登入／建立新帳號／切換使用者 =================

  function openAuthModal(preferTab) {
    const backdrop = document.getElementById("lt-auth-backdrop");
    if (!backdrop) return;

    // 預設若無特別指定（例如本機沒有記住上次是誰），直接顯示「建立新使用者（create）」
    const tab = preferTab || "create";
    switchAuthTab(tab);

    // 若目前已有登入使用者或處於管理者模式，允許點擊取消關閉視窗
    const cancelBtn = document.getElementById("lt-auth-cancel-btn");
    if (cancelBtn) {
      cancelBtn.classList.toggle("hidden", !(currentStudent || isAdminMode));
    }

    backdrop.classList.remove("hidden");
  }

  function closeAuthModal(force) {
    if (!force && !currentStudent && !isAdminMode) return;
    const backdrop = document.getElementById("lt-auth-backdrop");
    if (backdrop) backdrop.classList.add("hidden");
  }

  function switchAuthTab(tab) {
    authModalTab = tab;
    const isLogin = (tab === "login");
    document.getElementById("lt-tab-login").classList.toggle("active", isLogin);
    document.getElementById("lt-tab-create").classList.toggle("active", !isLogin);
    document.getElementById("lt-pane-login").classList.toggle("hidden", !isLogin);
    document.getElementById("lt-pane-create").classList.toggle("hidden", isLogin);

    document.getElementById("lt-login-err").textContent = "";
    document.getElementById("lt-create-err").textContent = "";

    if (isLogin) {
      renderAuthUserList();
      document.getElementById("lt-login-pwd").value = "";
    } else {
      document.getElementById("lt-create-name").value = "";
      document.getElementById("lt-create-pwd").value = "";
      setTimeout(() => document.getElementById("lt-create-name").focus(), 60);
    }
  }

  function renderAuthUserList() {
    const box = document.getElementById("lt-user-list");
    if (!box) return;
    box.innerHTML = "";

    if (!studentsList || studentsList.length === 0) {
      box.innerHTML = `<div style="text-align: center; padding: 14px; color: #64748b; font-size: 0.88rem;">目前還沒有任何使用者，請點上方「➕ 建立新使用者」建立第一個帳號！</div>`;
      selectedLoginCandidate = "";
      return;
    }

    if (!selectedLoginCandidate || !studentsList.some(s => s.name === selectedLoginCandidate)) {
      selectedLoginCandidate = currentStudent ? currentStudent.name : studentsList[0].name;
    }

    studentsList.forEach(st => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `lt-user-item ${st.name === selectedLoginCandidate ? "selected" : ""}`;
      const progressLabel = st.unlockedLevel <= 0
        ? `⏳ ${st.startDate} 開始`
        : (st.completedLevel >= 10 ? "🏆 全部完成" : `進度 ${st.completedLevel}/10 關`);
      btn.innerHTML = `
        <span>🎓 ${escapeHtml(st.name)}</span>
        <span class="lt-student-meta">${progressLabel}</span>
      `;
      btn.onclick = () => {
        selectedLoginCandidate = st.name;
        renderAuthUserList();
        document.getElementById("lt-login-pwd").focus();
      };
      box.appendChild(btn);
    });
  }

  async function submitLogin() {
    const errEl = document.getElementById("lt-login-err");
    const pwdEl = document.getElementById("lt-login-pwd");
    const btn = document.getElementById("lt-btn-do-login");

    if (!selectedLoginCandidate) {
      errEl.textContent = "請先建立或選擇一位使用者！";
      return;
    }

    const candidateObj = studentsList.find(s => s.name === selectedLoginCandidate);
    const pwd = pwdEl ? pwdEl.value.trim() : "";
    if (candidateObj && candidateObj.hasPassword && !pwd) {
      errEl.textContent = "請輸入密碼！";
      pwdEl.focus();
      return;
    }

    btn.disabled = true;
    btn.textContent = "⏳ 驗證登入中...";
    errEl.textContent = "";

    try {
      const data = await rawPost({
        action: "login_user",
        studentName: selectedLoginCandidate,
        password: pwd
      });

      if (!data || !data.ok) {
        errEl.textContent = (data && data.error) || "登入失敗，請檢查密碼！";
        return;
      }

      studentsList = Array.isArray(data.students) ? data.students : studentsList;
      saveStudentsCache(data.serverDate, studentsList);
      currentStudent = data.student || studentsList.find(s => s.name === selectedLoginCandidate) || null;
      speechScores = [];

      if (currentStudent) {
        setRememberedUser(currentStudent.name);
      }

      closeAuthModal(true);
      syncAdminBarUI();
      renderTopBarAndGuard();
      showToast(`👋 歡迎回來，${currentStudent ? currentStudent.name : selectedLoginCandidate}！已記住你的登入狀態。`);
    } catch (err) {
      errEl.textContent = "連線失敗：" + (err.message || err);
    } finally {
      btn.disabled = false;
      btn.textContent = "🚀 登入開始學習";
    }
  }

  async function submitCreateUser() {
    const nameEl = document.getElementById("lt-create-name");
    const pwdEl = document.getElementById("lt-create-pwd");
    const errEl = document.getElementById("lt-create-err");
    const btn = document.getElementById("lt-btn-do-create");

    const newName = nameEl ? nameEl.value.trim() : "";
    const newPwd = pwdEl ? pwdEl.value.trim() : "";

    if (!newName) {
      errEl.textContent = "請輸入使用者名稱！";
      nameEl.focus();
      return;
    }
    if (!newPwd) {
      errEl.textContent = "請設定登入密碼！";
      pwdEl.focus();
      return;
    }

    btn.disabled = true;
    btn.textContent = "⏳ 正在建立並記錄帳號...";
    errEl.textContent = "";

    try {
      const data = await rawPost({
        action: "create_user",
        studentName: newName,
        password: newPwd
      });

      if (!data || !data.ok) {
        errEl.textContent = (data && data.error) || "建立帳號失敗";
        return;
      }

      studentsList = Array.isArray(data.students) ? data.students : [];
      saveStudentsCache(data.serverDate, studentsList);
      currentStudent = data.student || studentsList.find(s => s.name === newName) || null;
      speechScores = [];

      if (currentStudent) {
        setRememberedUser(currentStudent.name);
      }

      closeAuthModal(true);
      syncAdminBarUI();
      renderTopBarAndGuard();
      showToast(`🎉 帳號「${newName}」建立成功並已自動記住！開始 Day 1 學習吧！`, 4200);
    } catch (err) {
      errEl.textContent = "連線失敗：" + (err.message || err);
    } finally {
      btn.disabled = false;
      btn.textContent = "✅ 建立帳號並開始學習";
    }
  }

  // ================= 主畫面狀態渲染與同步 =================

  function renderTopBarAndGuard(errorMsg) {
    const nameEl = document.getElementById("lt-student-name");
    const bannerEl = document.getElementById("lt-schedule-banner");
    const guardEl = document.getElementById("lt-page-guard");
    const mainEl = document.getElementById("app-main-content");
    const guardIcon = document.getElementById("lt-guard-icon");
    const guardTitle = document.getElementById("lt-guard-title");
    const guardDesc = document.getElementById("lt-guard-desc");
    const guardActions = document.getElementById("lt-guard-actions");

    syncAdminBarUI();

    const apiUrl = getApiUrl();
    if (!apiUrl && !isAdminMode) {
      if (nameEl) nameEl.textContent = "尚未綁定試算表";
      if (bannerEl) bannerEl.textContent = "⚠️ 尚未設定 Google Apps Script 紀錄表網址（config.js）";
      if (mainEl) mainEl.classList.add("hidden");
      if (guardEl) {
        guardEl.classList.remove("hidden");
        guardIcon.textContent = "⚙️";
        guardTitle.textContent = "請先綁定學習紀錄表 API 網址";
        guardDesc.innerHTML = "請先部署 Google Apps Script Web App，並將 <code>/exec</code> 網址填入 <code>config.js</code>。";
        guardActions.innerHTML = `<button type="button" class="btn-primary" onclick="LearningTracker.promptApiUrl()">🔗 貼上 GAS Web App 網址</button>`;
      }
      return;
    }

    // 若處於管理者模式：無條件解開所有鎖定畫面！
    if (isAdminMode) {
      if (nameEl) {
        nameEl.textContent = currentStudent
          ? `${currentStudent.name}（🛠️ 管理者解鎖中）`
          : "🛠️ 管理者模式（未選學生）";
      }
      if (bannerEl) {
        bannerEl.textContent = "🛠️ 管理者模式啟用中：已解開所有日期與關卡限制，可自由瀏覽測試或清除使用者資料。";
      }
      if (guardEl) guardEl.classList.add("hidden");
      if (mainEl) mainEl.classList.remove("hidden");
      if (typeof onStateUpdateCb === "function") {
        onStateUpdateCb(currentStudent);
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
        guardDesc.textContent = "請確認網路連線正常，且家長已在 Google Apps Script 完成首次試算表授權與部署。（提示：" + errorMsg + "）";
        guardActions.innerHTML = `
          <button type="button" class="btn-primary" onclick="LearningTracker.refreshStatus(true)">🔄 重新連線同步</button>
          <button type="button" class="lt-mini-btn" style="padding: 10px 12px;" onclick="LearningTracker.promptApiUrl()">🔗 更換 API 網址</button>
        `;
      }
      return;
    }

    if (!currentStudent) {
      if (nameEl) nameEl.textContent = "尚未登入";
      if (bannerEl) bannerEl.textContent = "👆 請先登入或建立新使用者帳號";
      if (mainEl) mainEl.classList.add("hidden");
      if (guardEl) {
        guardEl.classList.remove("hidden");
        guardIcon.textContent = "👤";
        guardTitle.textContent = "歡迎！請先建立帳號或登入";
        guardDesc.textContent = "沒有記住上次的使用者時，可直接建立新帳號與密碼，建立後會自動記住你的帳號與學習進度！";
        guardActions.innerHTML = `
          <button type="button" class="btn-primary" onclick="LearningTracker.openAuthModal('create')">➕ 建立新使用者</button>
          <button type="button" class="btn-secondary" onclick="LearningTracker.openAuthModal('login')">🔑 切換既有使用者</button>
        `;
      }
      if (typeof onStateUpdateCb === "function") {
        onStateUpdateCb(null);
      }
      return;
    }

    if (nameEl) nameEl.textContent = `${currentStudent.name}（已完成 ${currentStudent.completedLevel}/10 關）`;
    if (bannerEl) bannerEl.textContent = currentStudent.banner || "";

    if (currentPage === "EngL1") {
      if (currentStudent.unlockedLevel <= 0) {
        if (mainEl) mainEl.classList.add("hidden");
        if (guardEl) {
          guardEl.classList.remove("hidden");
          guardIcon.textContent = "⏳";
          guardTitle.textContent = "還沒到開始學習日期喔！";
          guardDesc.textContent = `「${currentStudent.name}」的開始日期設定為 ${currentStudent.startDate}（目前日期：${currentStudent.today}），不能提早學習喔！等開始日期到了再回來挑戰 Day 1 吧！`;
          guardActions.innerHTML = `
            <button type="button" class="btn-secondary" onclick="LearningTracker.openAuthModal('login')">🔄 切換其他使用者</button>
            <button type="button" class="btn-primary" onclick="LearningTracker.refreshStatus(true)">🔄 重新檢查日期</button>
          `;
        }
      } else {
        if (guardEl) guardEl.classList.add("hidden");
        if (mainEl) mainEl.classList.remove("hidden");
      }
    } else if (currentPage === "EngL2") {
      if (currentStudent.completedLevel < 5 || currentStudent.unlockedLevel < 6) {
        if (mainEl) mainEl.classList.add("hidden");
        if (guardEl) {
          guardEl.classList.remove("hidden");
          guardIcon.textContent = "🔒";
          guardTitle.textContent = "EngL2 尚未開放（需先完成 EngL1 全部 5 天）";
          guardDesc.textContent = getLockReason(6);
          guardActions.innerHTML = `
            <a href="./EngL1.html" style="padding: 11px 18px; border-radius: 10px; background: #2563eb; color: #fff; text-decoration: none; font-weight: 700;">📘 返回 EngL1 繼續闖關</a>
            <button type="button" class="lt-mini-btn" style="padding: 11px 14px;" onclick="LearningTracker.openAuthModal('login')">🔄 切換使用者</button>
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

  async function refreshStatus(manual = false) {
    const apiUrl = getApiUrl();
    if (!apiUrl) {
      renderTopBarAndGuard();
      return;
    }
    if (isSyncing) return;
    isSyncing = true;

    const syncBtn = document.getElementById("lt-sync-btn");
    if (syncBtn) syncBtn.textContent = "⏳ 同步中";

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

      // 若本機曾殘留舊版範例名稱「孩子1／孩子2」，一併清除
      try { localStorage.removeItem("kids_eng_selected_student"); } catch (e) {}
      let rememberedName = getRememberedUser();
      if (rememberedName === "孩子1" || rememberedName === "孩子2") {
        setRememberedUser("");
        rememberedName = "";
      }
      const matched = rememberedName ? studentsList.find(s => s.name === rememberedName) : null;

      if (matched) {
        currentStudent = matched;
        renderTopBarAndGuard();
      } else {
        if (rememberedName) setRememberedUser("");
        currentStudent = null;
        renderTopBarAndGuard();
        if (!isAdminMode) {
          // 沒有記住上次是誰：直接顯示 Create 建立帳號畫面
          openAuthModal("create");
        }
      }

      if (manual) showToast("✅ 已同步最新學習排程與使用者清單！");
    } catch (err) {
      const cached = loadStudentsCache();
      const localToday = new Date().toLocaleDateString("sv-SE");
      if (cached && cached.serverDate === localToday && Array.isArray(cached.students)) {
        studentsList = cached.students;
        const rememberedName = getRememberedUser();
        currentStudent = rememberedName ? (studentsList.find(s => s.name === rememberedName) || null) : null;
        if (currentStudent || isAdminMode) {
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
      if (syncBtn) syncBtn.textContent = "☁️ 同步";
    }
  }

  function getLockReason(level) {
    if (isAdminMode) return "";
    if (!currentStudent) {
      return level >= 6
        ? "🔒 EngL2 需先登入並完成 EngL1 全部 5 天課程後才會開放喔！"
        : "🔒 請先登入使用者以確認學習進度。";
    }
    if (level >= 6 && currentStudent.completedLevel < 5) {
      return `🔒 EngL2 尚未開放！必須先完成 EngL1 全部 5 天課程（目前已完成 ${Math.min(5, currentStudent.completedLevel)} / 5 天）才會開放喔！`;
    }
    const lockInfo = currentStudent.unitLocks && currentStudent.unitLocks[level];
    if (lockInfo && lockInfo.reason) return lockInfo.reason;
    return "🔒 此單元尚未解鎖，不能提早學習喔！";
  }

  function showLockedNotice(level) {
    if (isAdminMode) return;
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

  async function rawPost(bodyObj) {
    const apiUrl = getApiUrl();
    if (!apiUrl) throw new Error("尚未設定 GAS_API_URL");
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(bodyObj)
    });
    return await res.json();
  }

  async function reportUnitComplete({ unitLevel, unitTitle, detail }) {
    if (!currentStudent) {
      if (isAdminMode) {
        showToast("🛠️ 管理者預覽過關（未選擇學生，不寫入學生紀錄）");
      }
      return;
    }
    const avgSpeech = getAverageSpeechScore();
    showToast("☁️ 正在將過關紀錄寫入 Google 試算表...", 3000);
    try {
      const payload = {
        action: "complete_unit",
        eventType: "complete_unit",
        studentName: currentStudent.name,
        unitLevel: unitLevel,
        unitTitle: unitTitle,
        detail: detail,
        speechAccuracy: avgSpeech
      };
      if (isAdminMode) payload.adminPassword = ADMIN_PIN;

      const data = await rawPost(payload);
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
      const data = await rawPost({
        action: "quiz_record",
        eventType: "quiz_record",
        studentName: currentStudent.name,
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
      if (trimmed) localStorage.setItem(LS_OVERRIDE_URL_KEY, trimmed);
      else localStorage.removeItem(LS_OVERRIDE_URL_KEY);
    } catch (e) {}
    refreshStatus(true);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  window.LearningTracker = {
    init: function (opts) {
      currentPage = (opts && opts.page) ? opts.page : "EngL1";
      onStateUpdateCb = (opts && opts.onStateUpdate) ? opts.onStateUpdate : null;
      isAdminMode = loadAdminSession();
      injectStyles();
      injectUIContainers();
      renderTopBarAndGuard();
      refreshStatus(false);
    },
    isAdmin: function () { return isAdminMode; },
    getStudent: function () { return currentStudent; },
    getMaxEngL1Day: function () {
      if (isAdminMode) return 5;
      if (!currentStudent || currentStudent.unlockedLevel <= 0) return 0;
      return Math.min(5, currentStudent.unlockedLevel);
    },
    getMaxEngL2Day: function () {
      if (isAdminMode) return 5;
      if (!currentStudent || currentStudent.completedLevel < 5 || currentStudent.unlockedLevel < 6) return 0;
      return Math.min(5, currentStudent.unlockedLevel - 5);
    },
    isLevelUnlocked: function (level) {
      if (isAdminMode) return true;
      if (!currentStudent) return false;
      if (level >= 6 && currentStudent.completedLevel < 5) return false;
      return currentStudent.unlockedLevel >= level;
    },
    isLevelCompleted: function (level) {
      if (isAdminMode && (!currentStudent || currentStudent.completedLevel < level)) {
        // 管理者模式下，若希望直接看故事或重玩闖關皆可；已完成的維持 true
        return Boolean(currentStudent && currentStudent.completedLevel >= level);
      }
      return Boolean(currentStudent && currentStudent.completedLevel >= level);
    },
    getLockReason: getLockReason,
    showLockedNotice: showLockedNotice,
    recordSpeechScore: recordSpeechScore,
    resetSpeechScores: resetSpeechScores,
    reportUnitComplete: reportUnitComplete,
    reportQuizProgress: reportQuizProgress,
    openAuthModal: openAuthModal,
    closeAuthModal: closeAuthModal,
    switchAuthTab: switchAuthTab,
    submitLogin: submitLogin,
    submitCreateUser: submitCreateUser,
    openAdminPasswordModal: openAdminPasswordModal,
    closeAdminPasswordModal: closeAdminPasswordModal,
    confirmAdminPassword: confirmAdminPassword,
    exitAdminMode: exitAdminMode,
    openClearDataModal: openClearDataModal,
    closeClearDataModal: closeClearDataModal,
    executeAdminClear: executeAdminClear,
    refreshStatus: refreshStatus,
    promptApiUrl: promptApiUrl
  };

  // ==========================================================================
  // 智慧發音逐字比對與原音／自錄音回放模組（過關門檻：73%）
  // ==========================================================================
  const PASS_THRESHOLD_PCT = 73;
  const DIGIT_MAP = {
    "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four",
    "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine",
    "10": "ten", "11": "eleven", "12": "twelve"
  };

  let mediaStream = null;
  let mediaRecorder = null;
  let audioChunks = [];
  let lastRecordingUrl = "";
  let currentPlaybackAudio = null;

  function isIOSDevice() {
    const ua = navigator.userAgent || "";
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function normalizeSpokenStream(text) {
    let s = String(text || "").toLowerCase();
    // 時間格式 8:00 -> 8 oclock
    s = s.replace(/\b(\d{1,2}):00\b/g, "$1 oclock");
    // 常見縮寫展開與統一
    s = s.replace(/o['’]?\s*clock/g, "oclock");
    s = s.replace(/\bit['’]s\b/g, "it is");
    s = s.replace(/\bi['’]m\b/g, "i am");
    s = s.replace(/\bthat['’]s\b/g, "that is");
    s = s.replace(/\bwhat['’]s\b/g, "what is");
    s = s.replace(/\bdon['’]t\b/g, "do not");
    s = s.replace(/\bcan['’]t\b/g, "cannot");
    // 移除標點
    s = s.replace(/[^\w\s]/g, " ");
    // 複合字自動合併（避免語音辨識拆成兩字被誤判）
    s = s.replace(/\bbed\s+time\b/g, "bedtime");
    s = s.replace(/\bbed\s+room\b/g, "bedroom");
    s = s.replace(/\bbath\s+room\b/g, "bathroom");
    s = s.replace(/\btooth\s+brush\b/g, "toothbrush");
    s = s.replace(/\bwater\s+melon\b/g, "watermelon");
    s = s.replace(/\bgrand\s+father\b/g, "grandfather");
    s = s.replace(/\bgrand\s+mother\b/g, "grandmother");
    s = s.replace(/\bt\s+v\b/g, "tv");
    s = s.replace(/\btelevision\b/g, "tv");

    return s
      .split(/\s+/)
      .filter(Boolean)
      .map(w => DIGIT_MAP[w] || w);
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
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + cost
        );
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
        // 將括號補充字（如 (dad)）設為選念同義字，綁定到前一個主要單字上，不額外扣分
        if (tokens.length > 0 && aliasClean) {
          const prev = tokens[tokens.length - 1];
          if (!prev.accepted.includes(aliasClean)) {
            prev.accepted.push(aliasClean);
          }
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

    // 第一輪：精確或括號同義字 1 對 1 配對
    tokens.forEach(tok => {
      if (tok.isOptional || !tok.accepted.length) return;
      const found = spokenWords.find(sw => !sw.used && tok.accepted.includes(sw.word));
      if (found) {
        found.used = true;
        tok.matched = true;
      }
    });

    // 第二輪：近似詞形容錯（例如單複數／詞尾輕音，長度 >= 4 且字母相似度 >= 0.82）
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

    // 若括號補充字本身也有被念出來，一併標示已匹配
    tokens.forEach(tok => {
      if (!tok.isOptional || !tok.clean) return;
      const found = spokenWords.find(sw => sw.word === tok.clean);
      if (found) tok.matched = true;
    });

    const requiredTokens = tokens.filter(t => !t.isOptional && t.clean);
    const matchedCount = requiredTokens.filter(t => t.matched).length;
    const totalCount = requiredTokens.length || 1;
    const ratio = matchedCount / totalCount;
    const pct = Math.round(ratio * 100);

    return {
      pct: pct,
      ratio: ratio,
      passed: pct >= PASS_THRESHOLD_PCT,
      thresholdPct: PASS_THRESHOLD_PCT,
      matchedCount: matchedCount,
      totalCount: totalCount,
      tokens: tokens
    };
  }

  function revokeLastRecording() {
    if (currentPlaybackAudio) {
      try { currentPlaybackAudio.pause(); } catch (e) {}
      currentPlaybackAudio = null;
    }
    if (lastRecordingUrl) {
      try { URL.revokeObjectURL(lastRecordingUrl); } catch (e) {}
      lastRecordingUrl = "";
    }
  }

  function killStreamTracks() {
    if (mediaStream) {
      try {
        mediaStream.getTracks().forEach(t => t.stop());
      } catch (e) {}
      mediaStream = null;
    }
  }

  function startParallelRecording() {
    // 重要修正：不可在 SpeechRecognition 進行時同時呼叫 getUserMedia，
    // 否則在 Windows Chrome / Edge 與 iOS 上會搶佔音訊輸入串流導致語音辨識收不到聲音！
    stopMicTest();
  }

  function stopParallelRecording() {
    return Promise.resolve("");
  }

  function cancelParallelRecording() {
    stopMicTest();
  }

  // ================= 獨立麥克風音量與裝置檢測工具（不與語音辨識同時執行） =================
  let testAudioCtx = null;
  let testAnalyser = null;
  let testRafId = null;
  let isTestingMic = false;

  function stopMicTest() {
    isTestingMic = false;
    if (testRafId) {
      cancelAnimationFrame(testRafId);
      testRafId = null;
    }
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      try {
        mediaRecorder.onstop = null;
        mediaRecorder.stop();
      } catch (e) {}
    }
    mediaRecorder = null;
    killStreamTracks();
    if (testAudioCtx) {
      try { testAudioCtx.close(); } catch (e) {}
      testAudioCtx = null;
    }
    testAnalyser = null;
    const panel = document.getElementById("pc-mic-test-panel");
    const btn = document.getElementById("pc-mic-test-btn");
    if (panel) panel.classList.add("hidden");
    if (btn) btn.textContent = "🎚️ 沒收到聲音？點此測試麥克風音量";
  }

  async function toggleMicTest() {
    if (isTestingMic) {
      stopMicTest();
      return;
    }

    const panel = document.getElementById("pc-mic-test-panel");
    const btn = document.getElementById("pc-mic-test-btn");
    const labelEl = document.getElementById("pc-mic-device-label");
    const fillEl = document.getElementById("pc-mic-meter-fill");
    const tipEl = document.getElementById("pc-mic-meter-tip");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast("❌ 此瀏覽器不支援麥克風硬體測試，請確認使用 HTTPS 網址與 Chrome / Safari。");
      return;
    }

    try {
      revokeLastRecording();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStream = stream;
      isTestingMic = true;

      const track = stream.getAudioTracks()[0];
      const deviceName = (track && track.label) ? track.label : "預設麥克風";
      if (panel) panel.classList.remove("hidden");
      if (btn) btn.textContent = "⏹️ 結束麥克風測試（測試完再按上方開始收音）";
      if (labelEl) labelEl.textContent = `🎙️ 目前使用裝置：${deviceName}`;
      if (tipEl) tipEl.textContent = "請對著麥克風說話，觀察下方綠色音量條是否會跳動...";

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      testAudioCtx = ctx;
      if (ctx.state === "suspended") {
        try { await ctx.resume(); } catch (e) {}
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      testAnalyser = analyser;

      const dataArr = new Uint8Array(analyser.frequencyBinCount);
      let maxSeen = 0;

      const tick = () => {
        if (!isTestingMic || !testAnalyser) return;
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
            tipEl.innerHTML = `<span style="color:#15803d;font-weight:800;">✅ 麥克風收音正常！（最高音量 ${maxSeen}%）</span> 請先點「結束麥克風測試」，再點上方紅色「🎤 開始收音」念英文。（若仍無法辨識文字，請確認使用 <strong>Google Chrome</strong> 或 <strong>Safari</strong>，勿用無語音服務的瀏覽器）`;
          } else {
            tipEl.innerHTML = `<span style="color:#b91c1c;font-weight:700;">⚠️ 目前音量極小（${pct}%）</span>：若說話時綠條完全不動，代表電腦選錯麥克風或被靜音，請點網址列左側圖示或系統音效設定切換麥克風！`;
          }
        }
        testRafId = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      stopMicTest();
      showToast("❌ 無法開啟麥克風：" + (err.message || err), 4500);
    }
  }

  function playMyVoice() {
    if (!lastRecordingUrl) {
      showToast("⚠️ 目前沒有可播放的錄音");
      return;
    }
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    if (currentPlaybackAudio) {
      try { currentPlaybackAudio.pause(); } catch (e) {}
    }
    const audio = new Audio(lastRecordingUrl);
    currentPlaybackAudio = audio;
    audio.play().catch(err => {
      showToast("⚠️ 無法播放錄音：" + (err.message || err));
    });
  }

  function clearComparisonCard(containerId) {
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
      chip.onclick = () => {
        if (speakWordFn) speakWordFn(tok.speakWord);
      };
      wordsWrap.appendChild(chip);
    });
    box.appendChild(wordsWrap);

    const actions = document.createElement("div");
    actions.className = "pc-actions";

    if (lastRecordingUrl) {
      const btnMine = document.createElement("button");
      btnMine.type = "button";
      btnMine.className = "pc-btn-audio my-voice";
      btnMine.textContent = "🎧 聽自己的發音";
      btnMine.onclick = playMyVoice;
      actions.appendChild(btnMine);
    }

    if (speakSentenceFn) {
      const btnOrig = document.createElement("button");
      btnOrig.type = "button";
      btnOrig.className = "pc-btn-audio";
      btnOrig.textContent = "🔊 聽標準原音對照";
      btnOrig.onclick = () => speakSentenceFn(0.9);
      actions.appendChild(btnOrig);
    }

    box.appendChild(actions);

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
    startRecording: startParallelRecording,
    stopRecording: stopParallelRecording,
    cancelRecording: cancelParallelRecording,
    toggleMicTest: toggleMicTest,
    stopMicTest: stopMicTest,
    playMyVoice: playMyVoice,
    renderCard: renderComparisonCard,
    clearCard: clearComparisonCard
  };
})();
