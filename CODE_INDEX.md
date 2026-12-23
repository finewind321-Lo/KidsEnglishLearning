# 專案程式碼索引地圖 (CODE_INDEX.md)

> **AI 協作省 Token 指南**：後續修改任何功能前，請**只先讀本索引檔**，再依據下表精準讀取**單一對應模組**，無須一次讀取全部檔案。規則見 `AGENTS.md`。

---

## 1. 快速定位表（要改什麼 ➔ 只讀哪一個檔案）

| 修改需求 | 目標檔案 | 約略行數 | 說明 |
| --- | --- | --- | --- |
| 新增／調整 **篇章清單、導覽列、主題配色、對應資料檔** | `data/courses-manifest.js` | ~70 行 | `window.COURSES_MANIFEST`：統一管理 EngL1 / EngL2 / 未來 EngL3+ |
| 修改 **EngL1** 故事句子、單字、例句、拼字題 | `data/engl1-data.js` | ~151 行 | 《A Happy Day at Home》Day 1～5 資料 (`levelOffset: 0`) |
| 修改 **EngL2** 故事句子、單字、新例句、拼字題 | `data/engl2-data.js` | ~152 行 | 《Weekend Party with My Family》Day 1～5 資料 (`levelOffset: 5`) |
| 查詢原始 **63 單字分類規格表** | `單字表.md` | ~83 行 | `ENGL1` 六大分類共 63 個基礎生活單字定義 |
| 修改 **單一課程頁面骨架與動態載入** | `course.html` | ~220 行 | 依 `?id=EngL1` 動態載入對應資料檔；每次改 JS/CSS 只需遞增此檔的 `?v=...` 與 `CACHE_VER` |
| 舊網址相容轉址 | `index.html` / `EngL1.html` / `EngL2.html` | ~12~20 行 | 自動導轉至 `./course.html?id=...`，保留舊書籤可用 |
| 修改 **語音朗讀 (TTS) 或麥克風收音 (STT)** | `js/speech-engine.js` | ~882 行 | `window.SpeechEngine`：Gemini TTS（記憶體快取＋瀏覽器備援）、iOS `MediaRecorder` + Gemini STT、桌機/Android Web Speech API |
| 修改 **100% 發音比對演算法、滿分鼓勵彈窗、逐字紅綠燈、麥克風音量條** | `js/pronunciation-coach.js` | ~385 行 | `window.PronunciationCoach`：`PASS_THRESHOLD_PCT = 100`（無錯誤次數上限）、滿分「你很棒」彈窗、音量檢測 |
| 修改 **四維闖關 (聽說讀寫)、單字卡、聽音選詞測驗** | `js/course-app.js` | ~789 行 | `window.CourseApp`：依清單動態產生頂部導覽、五天切換、第 3 關一鍵重排與三大分頁互動邏輯 |
| 修改 **註冊／登入／切換使用者、右上角管理者 `10010227`、清除資料** | `js/learning-tracker.js` | ~911 行 | `window.LearningTracker`：通用關卡解鎖把關（依 `COURSES_MANIFEST`）、管理者模式與雲端同步 |
| 修改 **顏色主題、按鈕、卡片排版樣式** | `css/app.css` | ~326 行 | 共用 CSS（支援 3 篇以上 `.top-nav` 自動換行；`body.theme-engl2` 翠綠主題） |
| 修改 **GAS 後端 API 網址** | `config.js` | ~7 行 | `window.APP_CONFIG.GAS_API_URL` |
| 修改 **試算表欄位、帳號 API、Gemini STT / TTS 與 Drive 快取** | `程式碼.gs` | ~908 行 | Google Apps Script 後端（`doGet` / `doPost`），循序解鎖依 `UNIT_CATALOG` 自動計算 |

---

## 2. 前端模組載入順序與全域物件介面

`course.html` 依序載入以下腳本（目前快取版本：`?v=20261223m17`）：

1. **`config.js`** ➔ `window.APP_CONFIG`
   - `GAS_API_URL`: Google Apps Script 部署之 `/exec` 網址
2. **`data/courses-manifest.js`** ➔ `window.COURSES_MANIFEST`（陣列，每筆含 `id`, `title`, `levelOffset`, `days`, `dataFile`, `themeClass`, `tabs` 等）
   - `course.html` 依 `?id=` 選中並掛載為 `window.ACTIVE_COURSE_META`
3. **`js/pronunciation-coach.js`** ➔ `window.PronunciationCoach`
   - `PASS_THRESHOLD_PCT` (`100`) / `evaluate()` / `renderCard()` / `clearCard()` / `showPraiseModal()` / `closePraiseModal()` / `isMicTesting()` / `toggleMicTest()` / `stopMicTest()`
4. **`js/speech-engine.js`** ➔ `window.SpeechEngine`
   - **TTS**：`speakText(text, rate)`（先查本次頁面記憶體快取 → 呼叫後端 `tts_audio` → PCM 自動轉 WAV 播放，`playbackRate` 支援 `0.65x` 慢速；失敗退回瀏覽器 `speechSynthesis`）
   - **STT**：`toggleRecognition({ getTargetSentence, onNextStage, showFeedback })`
     - iOS / iPadOS：`MediaRecorder`（24kbps 壓縮）→ 後端 `transcribe_audio`
     - 桌機 Chrome / Android：瀏覽器原生 `SpeechRecognition`
   - 其他：`initIosAudioTip()` / `isIOSDevice()` / `isRecording()` / `cancelRecognition()` / `resetStageAttempts()` / `getStageAttempts()` / `setStageAttempts(n)`
5. **`js/learning-tracker.js`** ➔ `window.LearningTracker`
   - `init({ page, onStateUpdate })`（啟動時先從今日快取還原，再同步試算表）
   - `getMaxDayForCourse(levelOffset, totalDays)`（另保留 `getMaxEngL1Day()` / `getMaxEngL2Day()` 相容介面）
   - `isAdmin()` / `getStudent()` / `isLevelUnlocked(level)` / `isLevelCompleted(level)` / `showLockedNotice(level)`
   - `recordSpeechScore(ratio)` / `resetSpeechScores()` / `getSpeechScores()` / `setSpeechScores(arr)`
   - `reportUnitComplete()` / `reportQuizProgress()` / `openAuthModal(tab)` / `confirmAdminPassword()` / `executeAdminClear(mode)`
6. **動態載入 `data/englX-data.js`** ➔ `window.COURSE_DATA`
7. **動態載入 `js/course-app.js`** ➔ `window.CourseApp` + HTML 事件處理器
   - 依 `ACTIVE_COURSE_META` 自動填入標題／分頁／iOS 測試句，依 `COURSES_MANIFEST` 自動產生 `#top-nav` 導覽列

---

## 3. 後端與 Google 試算表結構 (`程式碼.gs`)

- **部署架構**：
  - 前端靜態網頁託管於 **GitHub Pages**（`https://finewind321-lo.github.io/KidsEnglishLearning/`）。
  - 後端透過 **Google Apps Script**（`timeZone: "Asia/Taipei"`，`ANYONE_ANONYMOUS`）以 `text/plain` JSON 免預檢 CORS 運作。
  - 必要指令碼屬性：`GEMINI_API_KEY`（Google AI Studio 金鑰，切勿放進前端 repo）；自動管理：`LEARNING_SPREADSHEET_ID`、`TTS_CACHE_FOLDER_ID`。
- **關卡編號**：動態由 `UNIT_CATALOG.length` 決定（目前 `1～5` 為 EngL1、`6～10` 為 EngL2；循序解鎖：`completedLevel >= lv - 1`）。
- **POST API Actions (`doPost`)**：
  - `transcribe_audio`：Gemini STT（優先 `gemini-flash-lite-latest` + `thinkingBudget: 0`，降級 `gemini-flash-latest`）
  - `tts_audio`：Gemini TTS（預設 `Kore`，優先 `gemini-2.5-flash-preview-tts` / `gemini-3.8-flash-tts`），並以 SHA-256（`voiceName|text`）讀寫 Google Drive `KidsEng_TTS_Cache` 共用快取（跨篇章重複單字自動共用，不重扣額度）
  - `create_user` / `login_user`：帳號建立與密碼驗證
  - `admin_clear_user`：驗證管理者密碼 `10010227`，執行 `delete_user` 或 `reset_progress`
  - `complete_unit` / `quiz_record`：寫入學習紀錄並推進已完成最高關卡

---

## 4. 未來如何新增 `EngL3` / `EngL4`？（不需再新增 HTML）

1. 複製 `data/engl2-data.js` 為 `data/engl3-data.js`，設定 `pageId: "EngL3"`、`levelOffset: 10`，填入新單字與故事。
2. 在 `data/courses-manifest.js` 取消註解（或新增一筆）`EngL3` 設定。
3. 在 `程式碼.gs` 的 `UNIT_CATALOG` 補上關卡 `11～15`，並「建立新版本」重新部署即可！
