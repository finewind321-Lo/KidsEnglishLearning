# 專案程式碼索引地圖 (CODE_INDEX.md)

> **AI 協作省 Token 指南**：後續修改任何功能前，請**只先讀本索引檔**，再依據下表精準讀取**單一對應模組**，無須一次讀取全部檔案。規則見 `AGENTS.md`。

---

## 1. 快速定位表（要改什麼 ➔ 只讀哪一個檔案）

| 修改需求 | 目標檔案 | 約略行數 | 說明 |
| --- | --- | --- | --- |
| 修改 **EngL1** 故事句子、單字、例句、拼字題 | `data/engl1-data.js` | ~151 行 | 《A Happy Day at Home》Day 1～5 資料 (`levelOffset: 0`) |
| 修改 **EngL2** 故事句子、單字、新例句、拼字題 | `data/engl2-data.js` | ~152 行 | 《Weekend Party with My Family》Day 1～5 資料 (`levelOffset: 5`) |
| 查詢原始 **63 單字分類規格表** | `單字表.md` | ~83 行 | `ENGL1` 六大分類共 63 個基礎生活單字定義 |
| 修改 **語音朗讀 (TTS) 或麥克風收音 (STT)** | `js/speech-engine.js` | ~946 行 | `window.SpeechEngine`：Gemini TTS（記憶體快取＋瀏覽器備援）、iOS `MediaRecorder` + Gemini STT、桌機/Android Web Speech API |
| 修改 **73% 發音比對演算法、逐字紅綠燈、麥克風音量條** | `js/pronunciation-coach.js` | ~337 行 | `window.PronunciationCoach`：`PASS_THRESHOLD_PCT = 73`、數字與括號字正規化、防競態音量檢測 |
| 修改 **四維闖關 (聽說讀寫)、單字卡、聽音選詞測驗** | `js/course-app.js` | ~650 行 | `window.CourseApp`：EngL1 / EngL2 共用的五天切換、第 3 關一鍵重排與三大分頁互動邏輯 |
| 修改 **註冊／登入／切換使用者、右上角管理者 `10010227`、清除資料** | `js/learning-tracker.js` | ~790 行 | `window.LearningTracker`：前端帳號記憶、管理者模式、單元防偷跑鎖定與雲端同步 |
| 修改 **顏色主題、按鈕、卡片排版樣式** | `css/app.css` | ~326 行 | 共用 CSS（預設藍色 EngL1；`body.theme-engl2` 翠綠 EngL2） |
| 修改 **頁面標題或 HTML 骨架** | `EngL1.html` / `EngL2.html` | ~187 行 | 純 HTML 結構殼層（不含內嵌 CSS / 大型 JS）；每次更新靜態 JS/CSS 請同步遞增 `?v=...` |
| 修改 **GAS 後端 API 網址** | `config.js` | ~7 行 | `window.APP_CONFIG.GAS_API_URL` |
| 修改 **試算表欄位、帳號 API、Gemini STT / TTS 與 Drive 快取** | `程式碼.gs` | ~916 行 | Google Apps Script 後端（`doGet` / `doPost`），更新後需「建立新版本」重新部署 |

---

## 2. 前端模組載入順序與全域物件介面

`EngL1.html` 與 `EngL2.html` 依序載入以下腳本（目前快取版本：`?v=20261223m14`）：

1. **`config.js`** ➔ `window.APP_CONFIG`
   - `GAS_API_URL`: Google Apps Script 部署之 `/exec` 網址
2. **`js/pronunciation-coach.js`** ➔ `window.PronunciationCoach`
   - `PASS_THRESHOLD_PCT` (`73`)
   - `evaluate(targetSentence, spokenTranscript)` ➔ `{ pct, ratio, passed, matchedCount, totalCount, tokens }`
   - `renderCard(containerId, evalResult, { onSpeakWord, onSpeakSentence, onNextStage })`
   - `clearCard(containerId)`
   - `isMicTesting()` / `toggleMicTest()` / `stopMicTest()`
3. **`js/speech-engine.js`** ➔ `window.SpeechEngine`
   - **TTS**：`speakText(text, rate)`（先查本次頁面記憶體快取 → 呼叫後端 `tts_audio` → PCM 自動轉 WAV 播放，`playbackRate` 支援 `0.65x` 慢速；失敗退回瀏覽器 `speechSynthesis`）
   - **STT**：`toggleRecognition({ getTargetSentence, onNextStage, showFeedback })`
     - iOS / iPadOS：`MediaRecorder`（24kbps 壓縮）→ 後端 `transcribe_audio`
     - 桌機 Chrome / Android：瀏覽器原生 `SpeechRecognition`
   - 其他：`initIosAudioTip()` / `isIOSDevice()` / `isRecording()` / `cancelRecognition()` / `resetStageAttempts()` / `getStageAttempts()` / `setStageAttempts(n)`
4. **`js/learning-tracker.js`** ➔ `window.LearningTracker`
   - `init({ page, onStateUpdate })`（啟動時先從今日快取還原，再同步試算表）
   - `isAdmin()` / `getStudent()` / `getMaxEngL1Day()` / `getMaxEngL2Day()`
   - `isLevelUnlocked(level)` / `isLevelCompleted(level)` / `showLockedNotice(level)`
   - `recordSpeechScore(ratio)` / `resetSpeechScores()` / `getSpeechScores()` / `setSpeechScores(arr)`
   - `reportUnitComplete({ unitLevel, unitTitle, detail })` / `reportQuizProgress({ unitTitle, correct, total })`
   - `openAuthModal(tab)` / `confirmAdminPassword()` / `executeAdminClear(mode)`
5. **`data/engl1-data.js`** 或 **`data/engl2-data.js`** ➔ `window.COURSE_DATA`
   - `{ pageId, storyTitle, levelOffset, dayPrefix, vocabTodayBadge, scopeOnlySummaryLabel, hasEngL2NavGuard, categories, dayModules }`
6. **`js/course-app.js`** ➔ `window.CourseApp` + HTML 事件處理器
   - 分頁與範圍：`setScopeMode(mode)`, `switchTab(tab)`（切頁自動關閉麥克風）
   - 故事四維闖關：`handleListenClick(rate)`, `toggleSpeechRecognition()`, `toggleMicTestSafe()`, `checkReadingOrder()`, `resetReadingOrder()`, `resetWriteTiles()`, `checkWriting()`, `nextStage()`, `toggleFourZh()`
   - 故事與單字卡：`speakVisibleStory(rate)`, `toggleStoryZh()`, `restartStoryChallenge()`, `adminUnlockStory()`, `onStoryWordClick(id)`, `toggleMaskZh()`, `revealCardZh(el)`
   - 聽音選詞：`speakQuizWord(rate)`, `nextQuizQuestion()`

---

## 3. 後端與 Google 試算表結構 (`程式碼.gs`)

- **部署架構**：
  - 前端靜態網頁託管於 **GitHub Pages**（`https://finewind321-lo.github.io/KidsEnglishLearning/`）。
  - 後端透過 **Google Apps Script**（`timeZone: "Asia/Taipei"`，`ANYONE_ANONYMOUS`）以 `text/plain` JSON 免預檢 CORS 運作。
  - 必要指令碼屬性：`GEMINI_API_KEY`（Google AI Studio 金鑰，切勿放進前端 repo）；自動管理：`LEARNING_SPREADSHEET_ID`、`TTS_CACHE_FOLDER_ID`。
- **關卡編號 (`1`～`10`)**：
  - `1～5`：`EngL1` Day 1 ～ Day 5
  - `6～10`：`EngL2` Day 1 ～ Day 5（強制把關：`completedLevel < 5` 時絕不開放 `6～10`）
- **試算表三個分頁**：
  1. `學生設定`：`[學生姓名, 開始日期 (YYYY-MM-DD), 已完成最高關卡 (0~10), 最後過關日期, 每日限過一關 (是/否), 備註說明, 登入密碼]`
  2. `學習紀錄明細`：`[紀錄時間, 學生姓名, 學習單元, 紀錄類型, 學習結果 / 分數, 口說平均準確度, 解鎖進度變化]`
  3. `使用說明與單元表`：家長操作說明與關卡對照表
- **POST API Actions (`doPost`)**：
  - `transcribe_audio`：Gemini STT（優先 `gemini-flash-lite-latest` + `thinkingBudget: 0`，降級 `gemini-flash-latest`）
  - `tts_audio`：Gemini TTS（預設 `Kore`，優先 `gemini-2.5-flash-preview-tts` / `gemini-3.8-flash-tts`），並以 SHA-256 檔名讀寫 Google Drive `KidsEng_TTS_Cache` 資料夾共用快取（PCM 自動轉標準 `.wav`）
  - `create_user` / `login_user`：帳號建立與密碼驗證
  - `admin_clear_user`：驗證管理者密碼 `10010227`，執行 `delete_user` 或 `reset_progress`
  - `complete_unit` / `quiz_record`：寫入學習紀錄並推進已完成最高關卡
- **常用編輯器測試函式**：`初始化建立學習紀錄表()`、`授權並測試Gemini語音()`、`測試Gemini真人語音()`

---

## 4. 未來如何新增 `EngL3`？（僅需 2 個小檔案）

1. 複製 `data/engl2-data.js` 為 `data/engl3-data.js`，設定 `pageId: "EngL3"`、`levelOffset: 10`，填入新單字與故事。
2. 複製 `EngL2.html` 為 `EngL3.html`，將資料腳本改指到 `./data/engl3-data.js`，並在 `程式碼.gs` 的 `UNIT_CATALOG` 補上關卡 `11～15` 即可！
