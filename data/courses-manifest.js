/**
 * 統一課程清單 (data/courses-manifest.js)
 * - 未來新增 EngL3、EngL4... 只需：
 *   1. 新增 data/englX-data.js
 *   2. 在下方陣列多加一筆設定
 *   3. 在 程式碼.gs 的 UNIT_CATALOG 補上對應關卡編號
 */
window.COURSES_MANIFEST = [
  {
    id: "EngL1",
    icon: "📘",
    headerIcon: "🏡",
    title: "A Happy Day at Home",
    subtitle: "小二家庭英文單字｜五天漸進累積・完整 63 字互動學習",
    levelOffset: 0,
    days: 5,
    dataFile: "./data/engl1-data.js",
    themeClass: "",
    activeBg: "#2563eb",
    idleBg: "#e0e7ff",
    idleColor: "#2563eb",
    iosTestPhrase: "Hello! Good morning!",
    tabs: { story: "🎯 故事闖關", vocab: "🗂️ 單字卡", practice: "🎲 聽音選詞" },
    listenDesc: "先點上方發音按鈕仔細聽這一句，聽完即可解鎖「說」練習！",
    lockHint: "🔒 全部關卡完成後，才會解鎖完整故事給你看喔！",
    unlockedBanner: "🎉 太棒了！全部關卡挑戰成功，完整故事已解鎖！"
  },
  {
    id: "EngL2",
    icon: "📗",
    headerIcon: "🎉",
    title: "Weekend Party with My Family",
    subtitle: "同樣 63 個生活單字｜全新第二篇故事・週末家庭派對五天挑戰",
    levelOffset: 5,
    days: 5,
    dataFile: "./data/engl2-data.js",
    themeClass: "theme-engl2",
    activeBg: "#16a34a",
    idleBg: "#dcfce7",
    idleColor: "#16a34a",
    iosTestPhrase: "Welcome to our weekend party!",
    tabs: { story: "🎯 新篇闖關", vocab: "🗂️ 單字新例句", practice: "🎲 聽音選詞" },
    listenDesc: "先點上方發音按鈕仔細聽這一句新故事，聽完即可解鎖「說」練習！",
    lockHint: "🔒 全部關卡完成後，才會解鎖完整新篇故事給你看喔！",
    unlockedBanner: "🎉 太棒了！全部關卡挑戰成功，完整新篇故事已解鎖！"
  }
  /* 範例：未來新增 EngL3 只需取消註解並建立 data/engl3-data.js
  , {
    id: "EngL3",
    icon: "📙",
    headerIcon: "⛺",
    title: "Camping Trip Story",
    subtitle: "第三篇故事｜五天漸進挑戰",
    levelOffset: 10,
    days: 5,
    dataFile: "./data/engl3-data.js",
    themeClass: "",
    activeBg: "#d97706",
    idleBg: "#fef3c7",
    idleColor: "#b45309",
    iosTestPhrase: "Let's go camping!",
    tabs: { story: "🎯 故事闖關", vocab: "🗂️ 單字卡", practice: "🎲 聽音選詞" },
    listenDesc: "先點上方發音按鈕仔細聽這一句，聽完即可解鎖「說」練習！",
    lockHint: "🔒 全部關卡完成後，才會解鎖完整故事給你看喔！",
    unlockedBanner: "🎉 太棒了！全部關卡挑戰成功，完整故事已解鎖！"
  }
  */
];
