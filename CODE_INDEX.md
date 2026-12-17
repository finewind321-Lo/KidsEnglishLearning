# 專案程式碼索引地圖 (CODE_INDEX.md)

> **AI 協作省 Token 指南**：後續修改任何功能前，請**只先讀本索引檔**，再依據下表精準讀取**單一對應模組**，無須一次讀取全部檔案。

---

## 1. 快速定位表（要改什麼 ➔ 只讀哪一個檔案）

| 修改需求 | 目標檔案 | 約略行數 | 說明 |
| --- | --- | --- | --- |
| 修改 **EngL1** 故事句子、單字、例句、拼字題 | `data/engl1-data.js` | ~150 行 | 《A Happy Day at Home》Day 1～5 資料 (`levelOffset: 0`) |
| 修改 **EngL2** 故事句子、單字、新例句、拼字題 | `data/engl2-data.js` | ~150 行 | 《Weekend Party with My Family》Day 1～5 資料 (`levelOffset: 5`) |
| 查詢原始 **63 單字分類規格表** | `單字表.md` | ~96 行 | `ENGL1` 六大分類共 63 個基礎生活單字定義 |
| 修改 **語音朗讀 (TTS) 或麥克風收音 (STT)** | `js/speech-engine.js` | ~320 行 | `window.SpeechEngine`：iOS 相容發音、開始／結束收音切換、450ms 硬體釋放冷卻 |
| 修改 **73% 發音比對演算法、逐字紅綠燈、麥克風音量條** | `js/pronunciation-coach.js` | ~290 行 | `window.PronunciationCoach`：`PASS_THRESHOLD_PCT = 73`、數字與括號字正規化、音量檢測 |
| 修改 **四維闖關 (聽說讀寫)、單字卡、聽音選詞測驗** | `js/course-app.js` | ~390 行 | `window.CourseApp`：EngL1 / EngL2 共用的五天切換與三大分頁互動邏輯 |
| 修改 **註冊／登入／切換使用者、右上角管理者 `10010227`、清除資料** | `js/learning-tracker.js` | ~530 行 | `window.LearningTracker`：前端帳號記憶、管理者模式、單元防偷跑鎖定與雲端同步 |
| 修改 **顏色主題、按鈕、卡片排版樣式** | `css/app.css` | ~260 行 | 共用 CSS（預設藍色 EngL1；`body.theme-engl2` 翠綠 EngL2） |
| 修改 **頁面標題或 HTML 骨架** | `EngL1.html` / `EngL2.html` | ~195 行 | 純 HTML 結構殼層（不含內嵌 CSS / 大型 JS）；每次更新靜態 JS/CSS 請同步遞增 `?v=...` |
| 修改 **GAS 後端 API 網址** | `config.js` | ~7 行 | `window.APP_CONFIG.GAS_API_URL` |
| 修改 **Google 試算表欄位、解鎖規則、帳號／清除後端 API** | `程式碼.gs` | ~600 行 | Google Apps Script 後端（`doGet` / `doPost`），透過 `clasp push -f` 與 `clasp deploy -i <ID>` 更新 |

---

## 2. 前端模組載入順序與全域物件介面

`EngL1.html` 與 `EngL2.html` 依序載入以下腳本：

1. **`config.js`** ➔ `window.APP_CONFIG`
   - `GAS_API_URL`: Google Apps Script 部署之 `/exec` 網址
2. **`js/pronunciation-coach.js`** ➔ `window.PronunciationCoach`
   - `PASS_THRESHOLD_PCT` (`73`)
   - `evaluate(targetSentence, spokenTranscript)` ➔ `{ pct, ratio, passed, matchedCount, totalCount, tokens }`
   - `renderCard(containerId, evalResult, { onSpeakWord, onSpeakSentence, onNextStage })`
   - `clearCard(containerId)`
   - `toggleMicTest()` / `stopMicTest()`
3. **`js/speech-engine.js`** ➔ `window.SpeechEngine`
   - `speakText(text, rate)` / `initIosAudioTip()`
   - `toggleRecognition({ getTargetSentence, onNextStage, showFeedback })`
   - `cancelRecognition()` / `resetStageAttempts()` / `isRecording()`
4. **`js/learning-tracker.js`** ➔ `window.LearningTracker`
   - `init({ page, onStateUpdate })`
   - `isAdmin()` / `getStudent()` / `getMaxEngL1Day()` / `getMaxEngL2Day()`
   - `isLevelUnlocked(level)` / `isLevelCompleted(level)` / `showLockedNotice(level)`
   - `recordSpeechScore(ratio)` / `resetSpeechScores()`
   - `reportUnitComplete({ unitLevel, unitTitle, detail })` / `reportQuizProgress({ unitTitle, correct, total })`
   - `openAuthModal(tab)` / `confirmAdminPassword()` / `executeAdminClear(mode)`
5. **`data/engl1-data.js`** 或 **`data/engl2-data.js`** ➔ `window.COURSE_DATA`
   - `{ pageId, storyTitle, levelOffset, dayPrefix, vocabTodayBadge, scopeOnlySummaryLabel, hasEngL2NavGuard, categories, dayModules }`
6. **`js/course-app.js`** ➔ `window.CourseApp` + HTML 事件處理器
   - 分頁與範圍：`setScopeMode(mode)`, `switchTab(tab)`
   - 故事四維闖關：`handleListenClick(rate)`, `toggleSpeechRecognition()`, `toggleMicTestSafe()`, `checkReadingOrder()`, `resetWriteTiles()`, `checkWriting()`, `nextStage()`, `toggleFourZh()`
   - 故事與單字卡：`speakVisibleStory(rate)`, `toggleStoryZh()`, `restartStoryChallenge()`, `adminUnlockStory()`, `onStoryWordClick(id)`, `toggleMaskZh()`, `revealCardZh(el)`
   - 聽音選詞：`speakQuizWord(rate)`, `nextQuizQuestion()`

---

## 3. 後端與 Google 試算表結構 (`程式碼.gs`)

- **部署架構**：
  - 前端靜態網頁託管於 **GitHub Pages**（`https://finewind321-lo.github.io/KidsEnglishLearning/`），確保瀏覽器可正常取得麥克風權限。
  - 後端透過 **Google Apps Script**（`timeZone: "Asia/Taipei"`，`ANYONE_ANONYMOUS`）以 `text/plain` JSON 免預檢 CORS 方式讀寫 Google 試算表（手機端免登入 Google）。
- **關卡編號 (`1`～`10`)**：
  - `1～5`：`EngL1` Day 1 ～ Day 5
  - `6～10`：`EngL2` Day 1 ～ Day 5（強制把關：`completedLevel < 5` 時絕不開放 `6～10`）
- **試算表三個分頁**：
  1. `學生設定`：`[學生姓名, 開始日期 (YYYY-MM-DD), 已完成最高關卡 (0~10), 最後過關日期, 每日限過一關 (是/否), 備註說明, 登入密碼]`
  2. `學習紀錄明細`：`[紀錄時間, 學生姓名, 學習單元, 紀錄類型, 學習結果 / 分數, 口說平均準確度, 解鎖進度變化]`
  3. `使用說明與單元表`：家長操作說明與關卡對照表
- **POST API Actions (`doPost`)**：
  - `create_user`：建立新帳號與密碼（開始日期預設為當日）
  - `login_user`：驗證既有使用者密碼
  - `admin_clear_user`：驗證管理者密碼 `10010227`，執行 `delete_user`（刪除帳號與紀錄）或 `reset_progress`（僅進度歸零）
  - `complete_unit` / `quiz_record`：寫入學習紀錄並推進已完成最高關卡

---

## 4. 未來如何新增 `EngL3`？（僅需 2 個小檔案）

1. 複製 `data/engl2-data.js` 為 `data/engl3-data.js`，設定 `pageId: "EngL3"`、`levelOffset: 10`，填入新單字與故事。
2. 複製 `EngL2.html` 為 `EngL3.html`，將資料腳本改指到 `./data/engl3-data.js`，並在 `程式碼.gs` 的 `UNIT_CATALOG` 補上關卡 `11～15` 即可！
