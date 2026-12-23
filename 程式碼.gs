/**
 * ============================================================================
 * 兒童英文聽說讀寫四維訓練 — Google 試算表學習進度控制、帳號密碼與管理員後端 API
 * - 時區：Asia/Taipei
 * - 功能：
 *   1. 自動建立／升級「📘 兒童英文學習進度與紀錄表」（含登入密碼欄位）
 *   2. 支援前端第一次登入建立使用者與密碼（create_user）、切換使用者密碼驗證（login_user）
 *   3. 支援管理員密碼（10010227）驗證並清除／刪除指定使用者資料（admin_clear_user）
 *   4. 依據每位學生的「開始日期」＋「前一單元完成狀態」＋「每日限過一關」防止提早學習
 * ============================================================================
 */

const TIMEZONE = "Asia/Taipei";
const PROP_SHEET_ID = "LEARNING_SPREADSHEET_ID";
const PROP_GEMINI_API_KEY = "GEMINI_API_KEY";
const PROP_TTS_FOLDER_ID = "TTS_CACHE_FOLDER_ID";
const TTS_CACHE_FOLDER_NAME = "KidsEng_TTS_Cache";
const ADMIN_PIN = "10010227";

const UNIT_CATALOG = [
  { level: 1,  code: "EngL1-Day1", title: "EngL1 Day 1｜早上起床（9 字）" },
  { level: 2,  code: "EngL1-Day2", title: "EngL1 Day 2｜客廳與家人（20 字）" },
  { level: 3,  code: "EngL1-Day3", title: "EngL1 Day 3｜廚房用餐與水果（16 字）" },
  { level: 4,  code: "EngL1-Day4", title: "EngL1 Day 4｜飯後與浴室（7 字）" },
  { level: 5,  code: "EngL1-Day5", title: "EngL1 Day 5｜睡前時光（11 字）" },
  { level: 6,  code: "EngL2-Day1", title: "EngL2 Day 1｜週末大掃除（13 字）" },
  { level: 7,  code: "EngL2-Day2", title: "EngL2 Day 2｜阿公阿嬤來作客（15 字）" },
  { level: 8,  code: "EngL2-Day3", title: "EngL2 Day 3｜廚房水果派對（12 字）" },
  { level: 9,  code: "EngL2-Day4", title: "EngL2 Day 4｜午後遊戲與洗刷刷（11 字）" },
  { level: 10, code: "EngL2-Day5", title: "EngL2 Day 5｜溫馨睡衣故事夜（12 字）" }
];
const MAX_LEVEL = UNIT_CATALOG.length;

/**
 * 【第一次設定請執行此函式】
 * 自動在你的 Google 雲端硬碟建立學習紀錄試算表，並在下方執行紀錄印出試算表網址。
 */
function 初始化建立學習紀錄表() {
  const ss = getOrCreateSpreadsheet();
  Logger.log("✅ 學習紀錄試算表已就緒！");
  Logger.log("📄 試算表名稱：" + ss.getName());
  Logger.log("🔗 試算表網址：" + ss.getUrl());
  return ss.getUrl();
}

/**
 * 【開啟 Gemini 語音辨識前請執行一次此函式】
 * 直接呼叫 UrlFetchApp 強制觸發「連線至外部服務」授權，並驗證 GEMINI_API_KEY 是否有效。
 */
function 授權並測試Gemini語音() {
  const apiKey = String(PropertiesService.getScriptProperties().getProperty(PROP_GEMINI_API_KEY) || "").trim();
  if (!apiKey) {
    Logger.log("❌ 尚未在「專案設定 → 指令碼屬性」新增 GEMINI_API_KEY！");
    return;
  }
  const url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest?key=" + encodeURIComponent(apiKey);
  const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  Logger.log("✅ UrlFetchApp 授權成功！HTTP 狀態碼：" + resp.getResponseCode());
  Logger.log("回應摘要：" + resp.getContentText().slice(0, 200));
}

/**
 * GET API：供前端讀取所有學生名單與各自目前的解鎖單元狀態（不含密碼明文）
 */
function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : "status";
    const ss = getOrCreateSpreadsheet();

    if (action === "status" || action === "students") {
      const students = readAllStudentsStatus(ss);
      return jsonResponse({
        ok: true,
        serverDate: getTodayYMD(),
        units: UNIT_CATALOG,
        students: students
      });
    }

    return jsonResponse({ ok: true, message: "KidsEnglishLearning GAS API is running.", serverDate: getTodayYMD() });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * POST API：處理建立帳號、登入驗證、管理員清除資料、以及過關／測驗紀錄上傳
 */
function doPost(e) {
  const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
  let payload = {};
  try {
    payload = JSON.parse(raw);
  } catch (parseErr) {
    return jsonResponse({ ok: false, error: "無效的 JSON 請求格式" });
  }
  const action = String(payload.action || payload.eventType || "practice").trim();

  // ---------------- 0. Gemini 雲端語音轉文字 / 真人語音合成（不需鎖定試算表） ----------------
  if (action === "transcribe_audio") {
    return handleTranscribeAudio(payload);
  }
  if (action === "tts_audio") {
    return handleSynthesizeAudio(payload);
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const ss = getOrCreateSpreadsheet();
    const settingSheet = ss.getSheetByName("學生設定");
    const logSheet = ss.getSheetByName("學習紀錄明細");
    const today = getTodayYMD();
    const nowStr = Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd HH:mm:ss");

    // ---------------- 1. 建立新使用者與密碼 ----------------
    if (action === "create_user") {
      const newName = String(payload.studentName || "").trim();
      const newPwd = String(payload.password == null ? "" : payload.password).trim();

      if (!newName) {
        return jsonResponse({ ok: false, error: "請輸入使用者名稱！" });
      }
      if (!newPwd) {
        return jsonResponse({ ok: false, error: "請設定登入密碼！" });
      }

      const values = settingSheet.getDataRange().getValues();
      for (let i = 1; i < values.length; i++) {
        if (String(values[i][0] || "").trim().toLowerCase() === newName.toLowerCase()) {
          return jsonResponse({ ok: false, error: "使用者「" + newName + "」已經存在，請直接選擇該名稱登入，或換一個名字！" });
        }
      }

      const targetRow = settingSheet.getLastRow() + 1;
      settingSheet.getRange(targetRow, 2).setNumberFormat("yyyy-mm-dd");
      settingSheet.getRange(targetRow, 4).setNumberFormat("yyyy-mm-dd");
      settingSheet.getRange(targetRow, 7).setNumberFormat("@");

      const newRowData = [
        newName,
        today,
        0,
        "",
        "是",
        "網頁註冊建立（" + nowStr + "）",
        newPwd
      ];
      settingSheet.getRange(targetRow, 1, 1, newRowData.length).setValues([newRowData]);

      logSheet.appendRow([
        nowStr,
        newName,
        "帳號管理",
        "➕ 建立新使用者",
        "註冊成功（開始日期：" + today + "）",
        "-",
        "初始關卡 0（開放 Day 1）"
      ]);

      SpreadsheetApp.flush();
      const updatedStudents = readAllStudentsStatus(ss);
      const createdMe = updatedStudents.find(s => s.name === newName) || null;
      return jsonResponse({
        ok: true,
        serverDate: today,
        student: createdMe,
        students: updatedStudents
      });
    }

    // ---------------- 2. 使用者密碼登入驗證 ----------------
    if (action === "login_user") {
      const loginName = String(payload.studentName || "").trim();
      const inputPwd = String(payload.password == null ? "" : payload.password).trim();

      if (!loginName) {
        return jsonResponse({ ok: false, error: "請選擇使用者！" });
      }

      const values = settingSheet.getDataRange().getValues();
      let rowIdx = -1;
      for (let i = 1; i < values.length; i++) {
        if (String(values[i][0] || "").trim() === loginName) {
          rowIdx = i;
          break;
        }
      }

      if (rowIdx === -1) {
        return jsonResponse({ ok: false, error: "找不到使用者「" + loginName + "」！" });
      }

      const storedPwd = String(values[rowIdx][6] == null ? "" : values[rowIdx][6]).trim();
      if (storedPwd !== "") {
        if (inputPwd !== storedPwd && inputPwd !== ADMIN_PIN) {
          return jsonResponse({ ok: false, error: "密碼不正確，請重新輸入！" });
        }
      } else if (inputPwd !== "") {
        // 若試算表原本未設密碼，首次輸入密碼時自動記錄起來
        settingSheet.getRange(rowIdx + 1, 7).setNumberFormat("@").setValue(inputPwd);
        SpreadsheetApp.flush();
      }

      const updatedStudents = readAllStudentsStatus(ss);
      const matchedMe = updatedStudents.find(s => s.name === loginName) || null;
      return jsonResponse({
        ok: true,
        serverDate: today,
        student: matchedMe,
        students: updatedStudents
      });
    }

    // ---------------- 3. 管理者清除／刪除所選使用者資料 ----------------
    if (action === "admin_clear_user") {
      const adminPwd = String(payload.adminPassword || "").trim();
      if (adminPwd !== ADMIN_PIN) {
        return jsonResponse({ ok: false, error: "管理者密碼錯誤，無法執行清除！" });
      }

      const targetName = String(payload.targetStudentName || "").trim();
      const clearMode = String(payload.mode || "delete_user").trim(); // "delete_user" | "reset_progress"
      if (!targetName) {
        return jsonResponse({ ok: false, error: "請選擇要清除資料的使用者！" });
      }

      // 刪除「學習紀錄明細」中該使用者的所有紀錄（由下往上刪避免列號位移）
      const logValues = logSheet.getDataRange().getValues();
      let deletedLogs = 0;
      for (let j = logValues.length - 1; j >= 1; j--) {
        if (String(logValues[j][1] || "").trim() === targetName) {
          logSheet.deleteRow(j + 1);
          deletedLogs++;
        }
      }

      const settingValues = settingSheet.getDataRange().getValues();
      let foundUser = false;

      if (clearMode === "reset_progress") {
        for (let i = 1; i < settingValues.length; i++) {
          if (String(settingValues[i][0] || "").trim() === targetName) {
            settingSheet.getRange(i + 1, 3).setValue(0);  // 已完成最高關卡歸零
            settingSheet.getRange(i + 1, 4).setValue(""); // 清空最後過關日期
            foundUser = true;
          }
        }
      } else {
        // 完整刪除該使用者設定列
        for (let i = settingValues.length - 1; i >= 1; i--) {
          if (String(settingValues[i][0] || "").trim() === targetName) {
            settingSheet.deleteRow(i + 1);
            foundUser = true;
          }
        }
      }

      if (!foundUser && deletedLogs === 0) {
        return jsonResponse({ ok: false, error: "找不到使用者「" + targetName + "」的資料。" });
      }

      SpreadsheetApp.flush();
      const updatedStudents = readAllStudentsStatus(ss);
      return jsonResponse({
        ok: true,
        serverDate: today,
        clearedStudent: targetName,
        mode: clearMode,
        deletedLogs: deletedLogs,
        students: updatedStudents
      });
    }

    // ---------------- 4. 過關與測驗學習紀錄寫入 ----------------
    const studentName = String(payload.studentName || "").trim();
    if (!studentName) {
      return jsonResponse({ ok: false, error: "缺少學生姓名（studentName）" });
    }

    const values = settingSheet.getDataRange().getValues();
    let rowIdx = -1;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0] || "").trim() === studentName) {
        rowIdx = i;
        break;
      }
    }

    if (rowIdx === -1) {
      return jsonResponse({ ok: false, error: "在「學生設定」找不到使用者：" + studentName });
    }

    const row = values[rowIdx];
    const currentStatus = buildStudentStatusFromRow(row, today);
    const isAdminBypass = String(payload.adminPassword || "").trim() === ADMIN_PIN;
    const eventType = String(payload.eventType || action);
    const unitLevel = Number(payload.unitLevel || 0);
    const unitTitle = String(payload.unitTitle || getUnitTitle(unitLevel));
    const detailText = String(payload.detail || "");
    const speechScore = payload.speechAccuracy != null && payload.speechAccuracy !== ""
      ? (Math.round(Number(payload.speechAccuracy)) + "%")
      : "-";

    let progressNote = "維持關卡 " + currentStatus.completedLevel;

    if (eventType === "complete_unit" && unitLevel >= 1 && unitLevel <= MAX_LEVEL) {
      if (!isAdminBypass && unitLevel > currentStatus.unlockedLevel) {
        return jsonResponse({
          ok: false,
          error: "此單元（關卡 " + unitLevel + "）尚未解鎖，無法提早計入完成紀錄。",
          student: currentStatus
        });
      }

      if (unitLevel > currentStatus.completedLevel) {
        const newLevel = isAdminBypass ? Math.max(currentStatus.completedLevel, unitLevel) : (currentStatus.completedLevel + 1);
        settingSheet.getRange(rowIdx + 1, 3).setValue(newLevel);
        settingSheet.getRange(rowIdx + 1, 4).setValue(today);
        progressNote = "🎉 晉升完成關卡 " + currentStatus.completedLevel + " ➔ " + newLevel + (isAdminBypass ? "（管理者解鎖）" : "");
      } else {
        progressNote = "複習完成（已完成最高關卡 " + currentStatus.completedLevel + "）";
      }
    } else if (eventType === "quiz_record") {
      progressNote = "單字測驗練習";
    }

    logSheet.appendRow([
      nowStr,
      studentName,
      unitTitle,
      eventType === "complete_unit" ? "🏆 單元四維闖關完成" : "🎲 聽音選詞測驗",
      detailText,
      speechScore,
      progressNote
    ]);

    SpreadsheetApp.flush();
    const updatedStudents = readAllStudentsStatus(ss);
    const updatedMe = updatedStudents.find(s => s.name === studentName) || null;

    return jsonResponse({
      ok: true,
      serverDate: today,
      student: updatedMe,
      students: updatedStudents
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

// ================= 內部輔助與試算表初始化／自動升級 =================

function getOrCreateSpreadsheet() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty(PROP_SHEET_ID);
  let ss = null;

  if (savedId) {
    try {
      ss = SpreadsheetApp.openById(savedId);
    } catch (e) {
      ss = null;
    }
  }

  if (!ss) {
    ss = SpreadsheetApp.create("📘 兒童英文學習進度與紀錄表（KidsEnglishLearning）");
    props.setProperty(PROP_SHEET_ID, ss.getId());
  }

  ensureSheetsInitialized(ss);
  return ss;
}

function ensureSheetsInitialized(ss) {
  // 1. 學生設定工作表
  let settingSheet = ss.getSheetByName("學生設定");
  if (!settingSheet) {
    settingSheet = ss.getSheets()[0];
    settingSheet.setName("學生設定");
    settingSheet.clear();
    const headers = [
      "學生姓名",
      "開始日期 (YYYY-MM-DD)",
      "已完成最高關卡 (0~10)",
      "最後過關日期",
      "每日限過一關 (是/否)",
      "備註說明",
      "登入密碼"
    ];
    settingSheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    settingSheet.getRange(1, 1, 1, headers.length)
      .setBackground("#2563eb")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
    settingSheet.setFrozenRows(1);
    settingSheet.getRange("B2:B100").setNumberFormat("yyyy-mm-dd");
    settingSheet.getRange("D2:D100").setNumberFormat("yyyy-mm-dd");
    settingSheet.getRange("G2:G100").setNumberFormat("@");
    settingSheet.autoResizeColumns(1, headers.length);
  } else {
    // 自動無縫升級既有試算表：補上第 7 欄「登入密碼」標題與純文字格式
    const col7Header = String(settingSheet.getRange(1, 7).getValue() || "").trim();
    if (!col7Header) {
      settingSheet.getRange(1, 7)
        .setValue("登入密碼")
        .setBackground("#2563eb")
        .setFontColor("#ffffff")
        .setFontWeight("bold");
      settingSheet.getRange("G2:G100").setNumberFormat("@");
      settingSheet.autoResizeColumns(7, 1);
    }

    // 自動移除早期建立時預設寫入的範例帳號「孩子1」與「孩子2」
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty("CLEANED_DEFAULT_KIDS_V1") !== "1") {
      const existingVals = settingSheet.getDataRange().getValues();
      for (let i = existingVals.length - 1; i >= 1; i--) {
        const rowName = String(existingVals[i][0] || "").trim();
        if (rowName === "孩子1" || rowName === "孩子2") {
          settingSheet.deleteRow(i + 1);
        }
      }
      const existingLogSheet = ss.getSheetByName("學習紀錄明細");
      if (existingLogSheet) {
        const logVals = existingLogSheet.getDataRange().getValues();
        for (let j = logVals.length - 1; j >= 1; j--) {
          const logName = String(logVals[j][1] || "").trim();
          if (logName === "孩子1" || logName === "孩子2") {
            existingLogSheet.deleteRow(j + 1);
          }
        }
      }
      props.setProperty("CLEANED_DEFAULT_KIDS_V1", "1");
    }
  }

  // 2. 學習紀錄明細工作表
  let logSheet = ss.getSheetByName("學習紀錄明細");
  if (!logSheet) {
    logSheet = ss.insertSheet("學習紀錄明細");
    const logHeaders = [
      "紀錄時間",
      "學生姓名",
      "學習單元",
      "紀錄類型",
      "學習結果 / 分數",
      "口說平均準確度",
      "解鎖進度變化"
    ];
    logSheet.getRange(1, 1, 1, logHeaders.length).setValues([logHeaders]);
    logSheet.getRange(1, 1, 1, logHeaders.length)
      .setBackground("#16a34a")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
    logSheet.setFrozenRows(1);
    logSheet.autoResizeColumns(1, logHeaders.length);
  }

  // 3. 使用說明與單元表
  let infoSheet = ss.getSheetByName("使用說明與單元表");
  if (!infoSheet) {
    infoSheet = ss.insertSheet("使用說明與單元表");
    const rows = [
      ["📌 家長／管理者設定說明", "內容"],
      ["1. 第一次登入建立帳號", "使用者首次開啟網頁時，可直接建立「使用者名稱」與「登入密碼」，系統會自動寫入「學生設定」並以當天為開始日期。"],
      ["2. 管理者解鎖與清除資料", "點擊網頁右上角的小勾勾並輸入管理者密碼，即可解開所有鎖定單元，並出現「清除資料」可刪除所選使用者的帳號與紀錄。"],
      ["3. 不能提早學習如何運作？", "一般模式下採用雙重把關：① 日期必須到達（從開始日期算起第 N 天） ② 前一關必須完成故事四維闖關，才會開放下一關。"],
      ["4. 如何調整開始日期或手動跳關？", "直接在「學生設定」修改該學生的「開始日期 (YYYY-MM-DD)」或「已完成最高關卡 (0~10)」即可。"],
      ["", ""],
      ["📚 關卡編號對照表", "單元名稱"]
    ];
    UNIT_CATALOG.forEach(u => {
      rows.push(["關卡 " + u.level, u.title]);
    });
    infoSheet.getRange(1, 1, rows.length, 2).setValues(rows);
    infoSheet.getRange(1, 1, 1, 2).setBackground("#0f172a").setFontColor("#ffffff").setFontWeight("bold");
    infoSheet.getRange(7, 1, 1, 2).setBackground("#334155").setFontColor("#ffffff").setFontWeight("bold");
    infoSheet.autoResizeColumns(1, 2);
  }
}

function readAllStudentsStatus(ss) {
  const settingSheet = ss.getSheetByName("學生設定");
  const values = settingSheet.getDataRange().getValues();
  const today = getTodayYMD();
  const list = [];

  for (let i = 1; i < values.length; i++) {
    const name = String(values[i][0] || "").trim();
    if (!name) continue;
    list.push(buildStudentStatusFromRow(values[i], today));
  }
  return list;
}

function buildStudentStatusFromRow(row, today) {
  const name = String(row[0] || "").trim();
  const startDate = normalizeDateCell(row[1]) || today;
  const rawCompleted = parseInt(row[2], 10);
  const completedLevel = isNaN(rawCompleted) ? 0 : Math.max(0, Math.min(MAX_LEVEL, rawCompleted));
  const lastPassDate = normalizeDateCell(row[3]);
  const onePerDayText = String(row[4] == null ? "是" : row[4]).trim().toLowerCase();
  const oneUnitPerDay = !(onePerDayText === "否" || onePerDayText === "no" || onePerDayText === "false" || onePerDayText === "n");
  const hasPassword = String(row[6] == null ? "" : row[6]).trim() !== "";

  const calendarDay = diffDaysYMD(startDate, today) + 1;

  let unlockedLevel = 0;
  let globalBanner = "";

  if (calendarDay <= 0) {
    unlockedLevel = 0;
    globalBanner = "⏳ 尚未到達開始學習日期（" + startDate + "），目前所有單元皆未開放喔！";
  } else {
    const dateCap = Math.min(MAX_LEVEL, calendarDay);
    let progressCap = Math.min(MAX_LEVEL, completedLevel + 1);

    const passedToday = (oneUnitPerDay && lastPassDate === today && completedLevel >= 1);
    if (passedToday) {
      progressCap = Math.min(MAX_LEVEL, completedLevel);
    }

    unlockedLevel = Math.min(dateCap, progressCap);
    // 強制把關：EngL1 全部 5 天（關卡 1~5）未全部完成前，絕不開放 EngL2（關卡 6~10）
    if (completedLevel < 5 && unlockedLevel >= 6) {
      unlockedLevel = 5;
    }

    if (completedLevel >= MAX_LEVEL) {
      globalBanner = "🏆 太棒了！已完成 EngL1 與 EngL2 全部 10 個單元，所有課程皆可自由複習！";
    } else if (passedToday) {
      globalBanner = "🎉 今日闖關任務已完成！你可以複習已解鎖的單字與故事，下一關將於明天開放！";
    } else {
      globalBanner = "📅 開始日期：" + startDate + "（第 " + calendarDay + " 天）｜目前開放至：" + getUnitTitle(unlockedLevel);
    }
  }

  const unitLocks = {};
  for (let lv = 1; lv <= MAX_LEVEL; lv++) {
    if (lv <= unlockedLevel) {
      unitLocks[lv] = { unlocked: true, completed: lv <= completedLevel, reason: "" };
    } else {
      const scheduledDate = addDaysYMD(startDate, lv - 1);
      let reason = "";
      if (lv >= 6 && completedLevel < 5) {
        reason = "🔒 EngL2 尚未開放！必須先將 EngL1 全部 5 天課程完成（目前已完成 " + Math.min(5, completedLevel) + " / 5 天）才會開放喔！";
      } else if (calendarDay <= 0) {
        reason = "🔒 尚未到開始日期（" + startDate + " 才開始學習喔！）";
      } else if (completedLevel < lv - 1) {
        reason = "🔒 請先完成「" + getUnitTitle(lv - 1) + "」的故事四維闖關，才能解鎖這一關！";
      } else if (oneUnitPerDay && lastPassDate === today && completedLevel === lv - 1) {
        reason = lv === 6
          ? "🎉 恭喜完成 EngL1 全部 5 天！請先複習單字，EngL2 Day 1 將於明天自動開放！"
          : "🎉 今天已經完成一關囉！請先複習今日單字，下一關明天自動解鎖！";
      } else if (calendarDay < lv) {
        reason = "🔒 還沒到開放日期喔！預計 " + scheduledDate + "（且完成前一關後）開放，不能提早學習！";
      } else {
        reason = "🔒 尚未解鎖（預計開放日：" + scheduledDate + "）";
      }
      unitLocks[lv] = { unlocked: false, completed: false, scheduledDate: scheduledDate, reason: reason };
    }
  }

  return {
    name: name,
    hasPassword: hasPassword,
    startDate: startDate,
    today: today,
    calendarDay: calendarDay,
    completedLevel: completedLevel,
    unlockedLevel: unlockedLevel,
    lastPassDate: lastPassDate,
    oneUnitPerDay: oneUnitPerDay,
    banner: globalBanner,
    unitLocks: unitLocks
  };
}

function getUnitTitle(level) {
  const found = UNIT_CATALOG.find(u => u.level === level);
  return found ? found.title : ("關卡 " + level);
}

function getTodayYMD() {
  return Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd");
}

function normalizeDateCell(val) {
  if (!val) return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, TIMEZONE, "yyyy-MM-dd");
  }
  const str = String(val).trim().replace(/\//g, "-");
  const m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const yyyy = m[1];
    const mm = ("0" + parseInt(m[2], 10)).slice(-2);
    const dd = ("0" + parseInt(m[3], 10)).slice(-2);
    return yyyy + "-" + mm + "-" + dd;
  }
  return "";
}

function parseYMDToUTC(ymd) {
  const parts = String(ymd).split("-").map(Number);
  return Date.UTC(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
}

function diffDaysYMD(startYmd, endYmd) {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.floor((parseYMDToUTC(endYmd) - parseYMDToUTC(startYmd)) / msPerDay);
}

function addDaysYMD(startYmd, addDays) {
  const msPerDay = 24 * 60 * 60 * 1000;
  const targetUtc = new Date(parseYMDToUTC(startYmd) + addDays * msPerDay);
  const yyyy = targetUtc.getUTCFullYear();
  const mm = ("0" + (targetUtc.getUTCMonth() + 1)).slice(-2);
  const dd = ("0" + targetUtc.getUTCDate()).slice(-2);
  return yyyy + "-" + mm + "-" + dd;
}

function handleTranscribeAudio(payload) {
  try {
    const apiKey = String(PropertiesService.getScriptProperties().getProperty(PROP_GEMINI_API_KEY) || "").trim();
    if (!apiKey) {
      return jsonResponse({
        ok: false,
        error: "尚未在 Google Apps Script「指令碼屬性」設定 GEMINI_API_KEY。"
      });
    }

    const audioBase64 = String(payload.audioBase64 || "").trim();
    if (!audioBase64) {
      return jsonResponse({ ok: false, error: "未收到錄音資料（audioBase64 為空）。" });
    }
    if (audioBase64.length > 5 * 1024 * 1024) {
      return jsonResponse({ ok: false, error: "錄音檔過大，請縮短錄音時間（15 秒內）後再試。" });
    }

    const rawMime = String(payload.mimeType || "audio/mp4").trim();
    const cleanMime = rawMime.split(";")[0].trim() || "audio/mp4";

    const promptText =
      "Transcribe ONLY the exact English words spoken in this audio. " +
      "No translation, no quotes, no explanation. Return empty string if silent.";

    // 優先使用低延遲 Lite 模型並關閉思考模式（thinkingBudget: 0），大幅縮短辨識等待時間
    const attempts = [
      { model: "gemini-flash-lite-latest", genConfig: { temperature: 0, maxOutputTokens: 60, thinkingConfig: { thinkingBudget: 0 } } },
      { model: "gemini-flash-lite-latest", genConfig: { temperature: 0, maxOutputTokens: 60 } },
      { model: "gemini-flash-latest", genConfig: { temperature: 0, maxOutputTokens: 60, thinkingConfig: { thinkingBudget: 0 } } },
      { model: "gemini-flash-latest", genConfig: { temperature: 0, maxOutputTokens: 60 } }
    ];
    let lastError = "";

    for (let i = 0; i < attempts.length; i++) {
      const model = attempts[i].model;
      const requestBody = {
        contents: [
          {
            parts: [
              { text: promptText },
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: audioBase64
                }
              }
            ]
          }
        ],
        generationConfig: attempts[i].genConfig
      };
      const endpoint =
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        model +
        ":generateContent?key=" +
        encodeURIComponent(apiKey);

      const resp = UrlFetchApp.fetch(endpoint, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify(requestBody),
        muteHttpExceptions: true
      });

      const code = resp.getResponseCode();
      const text = resp.getContentText();
      let data = null;
      try { data = JSON.parse(text); } catch (e) {}

      if (code >= 200 && code < 300 && data) {
        const parts =
          data.candidates &&
          data.candidates[0] &&
          data.candidates[0].content &&
          data.candidates[0].content.parts
            ? data.candidates[0].content.parts
            : [];
        const transcript = parts
          .filter(function (p) { return p && !p.thought && p.text; })
          .map(function (p) { return String(p.text); })
          .join(" ")
          .replace(/^["'「『\s]+|["'」』\s]+$/g, "")
          .replace(/\s+/g, " ")
          .trim();

        return jsonResponse({
          ok: true,
          transcript: transcript,
          model: model
        });
      }

      const apiErrMsg =
        data && data.error && data.error.message
          ? data.error.message
          : ("HTTP " + code);
      lastError = model + ": " + apiErrMsg;

      // 401/403 為金鑰權限問題，直接回傳不重複嘗試；400 可能是 thinkingConfig 不相容，允許自動降級重試
      if (code === 401 || code === 403) break;
    }

    return jsonResponse({ ok: false, error: "Gemini 語音辨識失敗（" + lastError + "）" });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: "雲端語音辨識發生例外：" + String(err && err.message ? err.message : err)
    });
  }
}

function getOrCreateTtsCacheFolder() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty(PROP_TTS_FOLDER_ID);
  if (savedId) {
    try {
      const f = DriveApp.getFolderById(savedId);
      if (f && !f.isTrashed()) return f;
    } catch (e) {}
  }

  const existing = DriveApp.getFoldersByName(TTS_CACHE_FOLDER_NAME);
  if (existing.hasNext()) {
    const folder = existing.next();
    props.setProperty(PROP_TTS_FOLDER_ID, folder.getId());
    return folder;
  }

  const folder = DriveApp.createFolder(TTS_CACHE_FOLDER_NAME);
  props.setProperty(PROP_TTS_FOLDER_ID, folder.getId());
  return folder;
}

function buildTtsCacheKey(voiceName, text) {
  const normalized = String(voiceName || "Kore").trim().toLowerCase() + "|" + String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, normalized, Utilities.Charset.UTF_8);
  let hex = "";
  for (let i = 0; i < digest.length; i++) {
    const b = (digest[i] < 0 ? digest[i] + 256 : digest[i]);
    hex += ("0" + b.toString(16)).slice(-2);
  }
  return "tts_" + hex.slice(0, 24);
}

function buildSafeWavFileName(cacheKey, mimeType) {
  const lower = String(mimeType || "").toLowerCase();
  if (lower.includes("mpeg") || lower.includes("mp3")) return cacheKey + ".mp3";
  if (lower.includes("ogg")) return cacheKey + ".ogg";
  return cacheKey + ".wav";
}

function wrapPcmBytesAsWav(pcmBytes, sampleRate) {
  const sr = Number(sampleRate) || 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sr * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = pcmBytes.length;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = function (offset, str) {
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

  const outBytes = new Uint8Array(buffer);
  for (let i = 0; i < dataSize; i++) {
    outBytes[44 + i] = pcmBytes[i] & 0xff;
  }

  // Utilities.newBlob 接受有號 byte array (-128 ~ 127)
  const signed = new Array(outBytes.length);
  for (let i = 0; i < outBytes.length; i++) {
    signed[i] = outBytes[i] > 127 ? outBytes[i] - 256 : outBytes[i];
  }
  return signed;
}

function readTtsFromDriveCache(cacheKey) {
  try {
    const folder = getOrCreateTtsCacheFolder();
    const candidates = [cacheKey + ".wav", cacheKey + ".mp3", cacheKey + ".ogg"];
    for (let i = 0; i < candidates.length; i++) {
      const files = folder.getFilesByName(candidates[i]);
      if (files.hasNext()) {
        const file = files.next();
        if (!file.isTrashed()) {
          const blob = file.getBlob();
          const bytes = blob.getBytes();
          const mime = String(file.getDescription() || blob.getContentType() || "audio/wav").trim() || "audio/wav";
          return {
            audioBase64: Utilities.base64Encode(bytes),
            mimeType: mime,
            fileName: file.getName()
          };
        }
      }
    }
  } catch (e) {
    Logger.log("⚠️ Drive TTS 快取讀取略過：" + e);
  }
  return null;
}

function saveTtsToDriveCache(cacheKey, audioBase64, rawMimeType, textPreview) {
  try {
    const folder = getOrCreateTtsCacheFolder();
    const lower = String(rawMimeType || "").toLowerCase();
    const decoded = Utilities.base64Decode(audioBase64);
    let finalBytes = decoded;
    let finalMime = String(rawMimeType || "audio/wav").split(";")[0].trim() || "audio/wav";

    if (lower.includes("pcm") || lower.includes("l16")) {
      const rateMatch = lower.match(/rate=(\d+)/);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
      finalBytes = wrapPcmBytesAsWav(decoded, sampleRate);
      finalMime = "audio/wav";
    }

    const fileName = buildSafeWavFileName(cacheKey, finalMime);
    const existing = folder.getFilesByName(fileName);
    if (existing.hasNext()) {
      return {
        audioBase64: Utilities.base64Encode(finalBytes),
        mimeType: finalMime,
        fileName: fileName
      };
    }

    const blob = Utilities.newBlob(finalBytes, finalMime, fileName);
    const created = folder.createFile(blob);
    created.setDescription(finalMime);
    return {
      audioBase64: Utilities.base64Encode(finalBytes),
      mimeType: finalMime,
      fileName: created.getName()
    };
  } catch (e) {
    Logger.log("⚠️ Drive TTS 快取寫入略過（" + String(textPreview || "").slice(0, 20) + "）：" + e);
    return null;
  }
}

function handleSynthesizeAudio(payload) {
  try {
    const text = String(payload.text || "").trim();
    if (!text) {
      return jsonResponse({ ok: false, error: "缺少要朗讀的文字（text）。" });
    }
    if (text.length > 800) {
      return jsonResponse({ ok: false, error: "單次朗讀文字過長（上限 800 字元）。" });
    }

    const voiceName = String(payload.voiceName || "Kore").trim() || "Kore";
    const cacheKey = buildTtsCacheKey(voiceName, text);

    // ① 先查 Google Drive 共用快取：命中就直接回傳，完全不消耗 Gemini API 額度
    const cachedHit = readTtsFromDriveCache(cacheKey);
    if (cachedHit) {
      return jsonResponse({
        ok: true,
        audioBase64: cachedHit.audioBase64,
        mimeType: cachedHit.mimeType,
        cached: true,
        source: "drive",
        voiceName: voiceName
      });
    }

    // ② Drive 沒有才呼叫 Gemini TTS 生成
    const apiKey = String(PropertiesService.getScriptProperties().getProperty(PROP_GEMINI_API_KEY) || "").trim();
    if (!apiKey) {
      return jsonResponse({
        ok: false,
        error: "尚未在 Google Apps Script「指令碼屬性」設定 GEMINI_API_KEY。"
      });
    }

    const ttsPrompt = "Read the following English text clearly and naturally for an elementary school learner:\n" + text;

    const requestBody = {
      contents: [
        {
          parts: [
            { text: ttsPrompt }
          ]
        }
      ],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: voiceName
            }
          }
        }
      }
    };

    const models = ["gemini-2.5-flash-preview-tts", "gemini-3.8-flash-tts"];
    let lastError = "";

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      const endpoint =
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        model +
        ":generateContent?key=" +
        encodeURIComponent(apiKey);

      const resp = UrlFetchApp.fetch(endpoint, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify(requestBody),
        muteHttpExceptions: true
      });

      const code = resp.getResponseCode();
      const respText = resp.getContentText();
      let data = null;
      try { data = JSON.parse(respText); } catch (e) {}

      if (code >= 200 && code < 300 && data) {
        const parts =
          data.candidates &&
          data.candidates[0] &&
          data.candidates[0].content &&
          data.candidates[0].content.parts
            ? data.candidates[0].content.parts
            : [];
        const audioPart = parts.find(function (p) {
          return p && p.inlineData && p.inlineData.data;
        });

        if (audioPart) {
          const rawB64 = audioPart.inlineData.data;
          const rawMime = audioPart.inlineData.mimeType || "audio/L16;codec=pcm;rate=24000";

          // ③ 同步存進 Google Drive 共用快取（若為 PCM 會先轉成標準可播 WAV）
          const saved = saveTtsToDriveCache(cacheKey, rawB64, rawMime, text);

          return jsonResponse({
            ok: true,
            audioBase64: saved ? saved.audioBase64 : rawB64,
            mimeType: saved ? saved.mimeType : rawMime,
            cached: false,
            source: "gemini",
            savedToDrive: Boolean(saved),
            model: model,
            voiceName: voiceName
          });
        }
        lastError = model + ": 回應中未包含音訊資料";
        continue;
      }

      const apiErrMsg =
        data && data.error && data.error.message
          ? data.error.message
          : ("HTTP " + code);
      lastError = model + ": " + apiErrMsg;

      if (code === 401 || code === 403) break;
    }

    return jsonResponse({ ok: false, error: "Gemini 真人語音合成失敗（" + lastError + "）" });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: "雲端語音合成發生例外：" + String(err && err.message ? err.message : err)
    });
  }
}

function 測試Gemini真人語音() {
  const folder = getOrCreateTtsCacheFolder();
  Logger.log("📁 Drive 快取資料夾：" + folder.getName() + "（" + folder.getUrl() + "）");
  const res = handleSynthesizeAudio({ text: "Hello! Good morning!" });
  Logger.log(res.getContent().slice(0, 300));
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
