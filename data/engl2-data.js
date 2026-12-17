/**
 * EngL2 課程資料模組 (data/engl2-data.js)
 * - 主題：Weekend Party with My Family（同樣 63 字全新週末派對故事）
 * - 進度關卡對應：關卡 6～10 (levelOffset: 5，需完成 EngL1 全部 5 天才開放)
 * - 若需修改 EngL2 單字、新例句或新篇故事，僅需編輯此檔案即可（大幅節省 Token）
 */
window.COURSE_DATA = {
  pageId: "EngL2",
  storyTitle: "Weekend Party with My Family",
  levelOffset: 5,
  dayPrefix: "EngL2 Day",
  vocabTodayBadge: "本篇重點",
  scopeOnlySummaryLabel: "今日複習",
  exampleMetaLabel: "新例句",
  hasEngL2NavGuard: false,
  categories: ["全部", "家人稱謂", "居家空間", "家具與日常用品", "居家常見動作", "常吃的水果", "睡覺與時間"],
  dayModules: {
    1: {
      day: 1,
      title: "週末大掃除",
      storyEn: "On Sunday morning, I check the clock on the wall. It is nine o'clock, and it is time to clean our house! In the living room, I wipe the table, the chair, and the soft sofa. We open the big window to make our home bright and fresh.",
      storyZh: "星期天早上，我看了一下牆上的時鐘。現在九點整，是時候打掃我們的房子了！在客廳裡，我擦拭桌子、椅子和柔軟的沙發。我們打開大窗戶，讓我們的家明亮又清新。",
      storySentences: [
        { en: "On Sunday morning, I check the clock on the wall.", zh: "星期天早上，我看了一下牆上的時鐘。", targetWord: "morning" },
        { en: "It is nine o'clock, and it is time to clean our house!", zh: "現在九點整，是時候打掃我們的房子了！", targetWord: "time" },
        { en: "In the living room, I wipe the table, the chair, and the soft sofa.", zh: "在客廳裡，我擦拭桌子、椅子和柔軟的沙發。", targetWord: "sofa" },
        { en: "We open the big window to make our home bright and fresh.", zh: "我們打開大窗戶，讓我們的家明亮又清新。", targetWord: "window" }
      ],
      words: [
        { id: 1,  day: 1, category: "睡覺與時間",     en: "morning",     zh: "早上",       exampleEn: "On Sunday morning, we clean together.", exampleZh: "星期天早上，我們一起大掃除。" },
        { id: 2,  day: 1, category: "家具與日常用品", en: "clock",       zh: "時鐘",       exampleEn: "I check the clock on the wall.",        exampleZh: "我看了一下牆上的時鐘。" },
        { id: 3,  day: 1, category: "睡覺與時間",     en: "o'clock",     zh: "……點鐘（整點）", exampleEn: "It is nine o'clock now.",            exampleZh: "現在是九點整。" },
        { id: 4,  day: 1, category: "睡覺與時間",     en: "time",        zh: "時間",       exampleEn: "It is time to clean our house!",        exampleZh: "是打掃我們房子的時間了！" },
        { id: 5,  day: 1, category: "居家常見動作",   en: "clean",       zh: "打掃／清理", exampleEn: "We clean the room every weekend.",       exampleZh: "我們每個週末都會打掃房間。" },
        { id: 6,  day: 1, category: "居家空間",       en: "house",       zh: "房子",       exampleEn: "Our house looks very neat.",            exampleZh: "我們的房子看起來很整潔。" },
        { id: 7,  day: 1, category: "居家空間",       en: "living room", zh: "客廳",       exampleEn: "I help in the living room.",            exampleZh: "我在客廳裡幫忙。" },
        { id: 8,  day: 1, category: "家具與日常用品", en: "table",       zh: "餐桌／桌子", exampleEn: "I wipe the big table clean.",           exampleZh: "我把大桌子擦乾淨。" },
        { id: 9,  day: 1, category: "家具與日常用品", en: "chair",       zh: "椅子",       exampleEn: "Put the chair next to the table.",      exampleZh: "把椅子放到桌子旁邊。" },
        { id: 10, day: 1, category: "家具與日常用品", en: "sofa",        zh: "沙發",       exampleEn: "This soft sofa is very clean.",         exampleZh: "這張柔軟的沙發非常乾淨。" },
        { id: 11, day: 1, category: "居家常見動作",   en: "open",        zh: "打開",       exampleEn: "Let us open the big window.",           exampleZh: "讓我們打開大窗戶吧。" },
        { id: 12, day: 1, category: "居家空間",       en: "window",      zh: "窗戶",       exampleEn: "Fresh air comes through the window.",   exampleZh: "新鮮空氣從窗戶吹進來。" },
        { id: 13, day: 1, category: "居家空間",       en: "home",        zh: "家",         exampleEn: "We love our bright and sweet home.",    exampleZh: "我們愛我們明亮又溫馨的家。" }
      ]
    },
    2: {
      day: 2,
      title: "阿公阿嬤來作客",
      storyEn: "Ding-dong! Someone knocks on the door, and nobody is late. My grandfather (grandpa) and grandmother (grandma) bring a big bag for our family! My father (dad) and mother (mom) smile and welcome them in. My sister claps her hands, and my baby brother laughs happily.",
      storyZh: "叮咚！有人敲門，而且沒有人遲到。我的爺爺和奶奶帶了一個大袋子給我們全家人！我的爸爸和媽媽微笑著歡迎他們進來。我的姊姊拍拍手，我的小寶寶弟弟開心地笑著。",
      storySentences: [
        { en: "Ding-dong! Someone knocks on the door, and nobody is late.", zh: "叮咚！有人敲門，而且沒有人遲到。", targetWord: "door" },
        { en: "My grandfather (grandpa) and grandmother (grandma) bring a big bag for our family!", zh: "我的爺爺和奶奶帶了一個大袋子給我們全家人！", targetWord: "bag" },
        { en: "My father (dad) and mother (mom) smile and welcome them in.", zh: "我的爸爸和媽媽微笑著歡迎他們進來。", targetWord: "mother" },
        { en: "My sister claps her hands, and my baby brother laughs happily.", zh: "我的姊姊拍拍手，我的小寶寶弟弟開心地笑著。", targetWord: "brother" }
      ],
      words: [
        { id: 14, day: 2, category: "居家空間",       en: "door",        zh: "門",               exampleEn: "Someone knocks on the front door.",        exampleZh: "有人在敲前門。" },
        { id: 15, day: 2, category: "睡覺與時間",     en: "late",        zh: "晚了／遲到",       exampleEn: "Everyone is on time and nobody is late.",  exampleZh: "大家都準時，沒有人遲到。" },
        { id: 16, day: 2, category: "家人稱謂",       en: "grandfather", zh: "爺爺／外公",       exampleEn: "My grandfather visits us on Sunday.",      exampleZh: "我的爺爺星期天來看我們。" },
        { id: 17, day: 2, category: "家人稱謂",       en: "grandpa",     zh: "爺爺／外公（口語）", exampleEn: "Grandpa gives me a big hug.",            exampleZh: "爺爺給我一個大擁抱。" },
        { id: 18, day: 2, category: "家人稱謂",       en: "grandmother", zh: "奶奶／外婆",       exampleEn: "My grandmother brings yummy fruit.",       exampleZh: "我的奶奶帶來好吃的水果。" },
        { id: 19, day: 2, category: "家人稱謂",       en: "grandma",     zh: "奶奶／外婆（口語）", exampleEn: "Grandma has a warm smile.",              exampleZh: "奶奶有溫暖的笑容。" },
        { id: 20, day: 2, category: "家具與日常用品", en: "bag",         zh: "書包／袋子",       exampleEn: "They carry a big gift bag.",               exampleZh: "他們提著一個大禮物袋。" },
        { id: 21, day: 2, category: "家人稱謂",       en: "family",      zh: "家人／家庭",       exampleEn: "Our whole family is together today!",      exampleZh: "我們全家人今天聚在一起！" },
        { id: 22, day: 2, category: "家人稱謂",       en: "father",      zh: "爸爸",             exampleEn: "My father opens the door happily.",        exampleZh: "我爸爸開心地打開門。" },
        { id: 23, day: 2, category: "家人稱謂",       en: "dad",         zh: "爸爸（口語）",     exampleEn: "Dad helps carry the heavy bag.",           exampleZh: "爸爸幫忙提重重的袋子。" },
        { id: 24, day: 2, category: "家人稱謂",       en: "mother",      zh: "媽媽",             exampleEn: "My mother welcomes Grandpa and Grandma.",  exampleZh: "我媽媽歡迎爺爺和奶奶。" },
        { id: 25, day: 2, category: "家人稱謂",       en: "mom",         zh: "媽媽（口語）",     exampleEn: "Mom makes warm tea for everyone.",         exampleZh: "媽媽為大家泡了溫熱的茶。" },
        { id: 26, day: 2, category: "家人稱謂",       en: "sister",      zh: "姊姊／妹妹",       exampleEn: "My sister claps her hands with joy.",      exampleZh: "我姊姊開心地拍拍手。" },
        { id: 27, day: 2, category: "家人稱謂",       en: "baby",        zh: "小寶寶",           exampleEn: "The cute baby laughs out loud.",           exampleZh: "可愛的小寶寶開懷大笑。" },
        { id: 28, day: 2, category: "家人稱謂",       en: "brother",     zh: "哥哥／弟弟",       exampleEn: "My baby brother waves his little hand.",   exampleZh: "我的小寶寶弟弟揮揮小手。" }
      ]
    },
    3: {
      day: 3,
      title: "廚房水果派對",
      storyEn: "In the kitchen, I get a big bowl and a clean spoon. We cut an apple, a banana, an orange, a grape, and sweet watermelon. Grandma pours juice into a glass and warm tea into a cup. We sit together to eat the fruit salad and drink juice!",
      storyZh: "在廚房裡，我拿了一個大碗和一支乾淨的湯匙。我們切了蘋果、香蕉、橘子、葡萄和甜甜的西瓜。奶奶把果汁倒進玻璃杯，把溫茶倒進馬克杯。我們坐在一起吃水果沙拉、喝果汁！",
      storySentences: [
        { en: "In the kitchen, I get a big bowl and a clean spoon.", zh: "在廚房裡，我拿了一個大碗和一支乾淨的湯匙。", targetWord: "spoon" },
        { en: "We cut an apple, a banana, an orange, a grape, and sweet watermelon.", zh: "我們切了蘋果、香蕉、橘子、葡萄和甜甜的西瓜。", targetWord: "watermelon" },
        { en: "Grandma pours juice into a glass and warm tea into a cup.", zh: "奶奶把果汁倒進玻璃杯，把溫茶倒進馬克杯。", targetWord: "glass" },
        { en: "We sit together to eat the fruit salad and drink juice!", zh: "我們坐在一起吃水果沙拉、喝果汁！", targetWord: "drink" }
      ],
      words: [
        { id: 29, day: 3, category: "居家空間",       en: "kitchen",    zh: "廚房",               exampleEn: "We make fruit salad in the kitchen.",      exampleZh: "我們在廚房裡做水果沙拉。" },
        { id: 30, day: 3, category: "家具與日常用品", en: "bowl",       zh: "碗",                 exampleEn: "Put all the fruit into a big bowl.",       exampleZh: "把所有水果放進大碗裡。" },
        { id: 31, day: 3, category: "家具與日常用品", en: "spoon",      zh: "湯匙",               exampleEn: "Mix the fruit salad with a spoon.",        exampleZh: "用湯匙把水果沙拉拌一拌。" },
        { id: 32, day: 3, category: "常吃的水果",     en: "apple",      zh: "蘋果",               exampleEn: "Dad cuts a crunchy red apple.",            exampleZh: "爸爸切了一顆脆脆的紅蘋果。" },
        { id: 33, day: 3, category: "常吃的水果",     en: "banana",     zh: "香蕉",               exampleEn: "My brother loves soft yellow banana.",     exampleZh: "我弟弟喜歡軟軟的黃香蕉。" },
        { id: 34, day: 3, category: "常吃的水果",     en: "orange",     zh: "柳丁／橘子",         exampleEn: "This juicy orange smells so good.",        exampleZh: "這顆多汁的橘子聞起來好香。" },
        { id: 35, day: 3, category: "常吃的水果",     en: "grape",      zh: "葡萄",               exampleEn: "I put a sweet grape in my bowl.",          exampleZh: "我把一顆甜葡萄放進碗裡。" },
        { id: 36, day: 3, category: "常吃的水果",     en: "watermelon", zh: "西瓜",               exampleEn: "Cold watermelon is great for a party!",    exampleZh: "冰涼的西瓜最適合派對了！" },
        { id: 37, day: 3, category: "家具與日常用品", en: "glass",      zh: "玻璃杯",             exampleEn: "Grandma pours juice into a glass.",        exampleZh: "奶奶把果汁倒進玻璃杯裡。" },
        { id: 38, day: 3, category: "家具與日常用品", en: "cup",        zh: "有把手的杯子／馬克杯", exampleEn: "Grandpa holds a warm cup of tea.",       exampleZh: "爺爺拿著一杯溫熱的茶。" },
        { id: 39, day: 3, category: "居家常見動作",   en: "eat",        zh: "吃",                 exampleEn: "Let us eat the yummy fruit salad!",        exampleZh: "讓我們一起吃美味的水果沙拉吧！" },
        { id: 40, day: 3, category: "居家常見動作",   en: "drink",      zh: "喝",                 exampleEn: "I drink a full glass of juice.",           exampleZh: "我喝了一整杯果汁。" }
      ]
    },
    4: {
      day: 4,
      title: "午後遊戲與洗刷刷",
      storyEn: "After lunch, we play with a new toy and watch a funny show on TV. Then Grandpa sits with me to read a picture book. Before dinner, I walk into the bathroom to wash my hands with soap and dry them with a towel. Later, I also brush my teeth clean with my toothbrush.",
      storyZh: "午飯後，我們玩新玩具，還在電視上看有趣的節目。接著爺爺陪我一起坐下來閱讀圖畫書。晚餐前，我走進浴室用肥皂洗手，再用毛巾擦乾。晚一點，我也用我的牙刷把牙齒刷乾淨。",
      storySentences: [
        { en: "After lunch, we play with a new toy and watch a funny show on TV.", zh: "午飯後，我們玩新玩具，還在電視上看有趣的節目。", targetWord: "toy" },
        { en: "Then Grandpa sits with me to read a picture book.", zh: "接著爺爺陪我一起坐下來閱讀圖畫書。", targetWord: "book" },
        { en: "Before dinner, I walk into the bathroom to wash my hands with soap and dry them with a towel.", zh: "晚餐前，我走進浴室用肥皂洗手，再用毛巾擦乾。", targetWord: "soap" },
        { en: "Later, I also brush my teeth clean with my toothbrush.", zh: "晚一點，我也用我的牙刷把牙齒刷乾淨。", targetWord: "toothbrush" }
      ],
      words: [
        { id: 41, day: 4, category: "居家常見動作",   en: "play",       zh: "玩",         exampleEn: "We play fun games after lunch.",            exampleZh: "午飯後我們一起玩有趣的遊戲。" },
        { id: 42, day: 4, category: "家具與日常用品", en: "toy",        zh: "玩具",       exampleEn: "Grandpa gives us a cool new toy.",          exampleZh: "爺爺送給我們一個很酷的新玩具。" },
        { id: 43, day: 4, category: "家具與日常用品", en: "TV",         zh: "電視",       exampleEn: "We watch a funny cartoon on TV.",           exampleZh: "我們在電視上看好笑的卡通。" },
        { id: 44, day: 4, category: "居家常見動作",   en: "read",       zh: "閱讀",       exampleEn: "Grandpa likes to read stories to me.",      exampleZh: "爺爺喜歡念故事書給我聽。" },
        { id: 45, day: 4, category: "家具與日常用品", en: "book",       zh: "書",         exampleEn: "This picture book is very interesting.",    exampleZh: "這本圖畫書非常有趣。" },
        { id: 46, day: 4, category: "居家空間",       en: "bathroom",   zh: "浴室／廁所", exampleEn: "I walk into the clean bathroom.",           exampleZh: "我走進乾淨的浴室。" },
        { id: 47, day: 4, category: "居家常見動作",   en: "wash",       zh: "洗（臉／手）", exampleEn: "Always wash your hands before meals.",    exampleZh: "吃飯前一定要洗手。" },
        { id: 48, day: 4, category: "家具與日常用品", en: "soap",       zh: "肥皂",       exampleEn: "The white soap makes lots of bubbles.",     exampleZh: "白色的肥皂搓出好多泡泡。" },
        { id: 49, day: 4, category: "家具與日常用品", en: "towel",      zh: "毛巾",       exampleEn: "Dry your wet hands with a soft towel.",     exampleZh: "用柔軟的毛巾把溼溼的手擦乾。" },
        { id: 50, day: 4, category: "居家常見動作",   en: "brush",      zh: "刷（牙）",   exampleEn: "Remember to brush your teeth after eating.", exampleZh: "吃完東西要記得刷牙。" },
        { id: 51, day: 4, category: "家具與日常用品", en: "toothbrush", zh: "牙刷",       exampleEn: "My green toothbrush is by the sink.",       exampleZh: "我的綠色牙刷放在洗手台旁。" }
      ]
    },
    5: {
      day: 5,
      title: "溫馨睡衣故事夜",
      storyEn: "Night comes, and it is bedtime in my cozy bedroom. I wear my soft pajamas, switch off the room light, and keep a small lamp on. I climb into my bed, rest my head on the pillow, and cover up with a warm blanket. I close my eyes to sleep, and I have a wonderful dream!",
      storyZh: "夜晚來臨，在舒適的臥室裡到了睡覺時間。我穿上柔軟的睡衣，關掉房間電燈，只留下一盞小檯燈。我爬上床，把頭靠在枕頭上，蓋上溫暖的棉被。我閉上眼睛睡覺，做了一個美妙的夢！",
      storySentences: [
        { en: "Night comes, and it is bedtime in my cozy bedroom.", zh: "夜晚來臨，在舒適的臥室裡到了睡覺時間。", targetWord: "night" },
        { en: "I wear my soft pajamas, switch off the room light, and keep a small lamp on.", zh: "我穿上柔軟的睡衣，關掉房間電燈，只留下一盞小檯燈。", targetWord: "pajamas" },
        { en: "I climb into my bed, rest my head on the pillow, and cover up with a warm blanket.", zh: "我爬上床，把頭靠在枕頭上，蓋上溫暖的棉被。", targetWord: "blanket" },
        { en: "I close my eyes to sleep, and I have a wonderful dream!", zh: "我閉上眼睛睡覺，做了一個美妙的夢！", targetWord: "close" }
      ],
      words: [
        { id: 52, day: 5, category: "睡覺與時間",     en: "night",   zh: "晚上／夜晚", exampleEn: "Stars shine brightly at night.",             exampleZh: "星星在夜晚閃閃發亮。" },
        { id: 53, day: 5, category: "睡覺與時間",     en: "bedtime", zh: "睡覺時間",   exampleEn: "Nine o'clock is my bedtime.",               exampleZh: "九點鐘是我的睡覺時間。" },
        { id: 54, day: 5, category: "居家空間",       en: "bedroom", zh: "臥室／房間", exampleEn: "My cozy bedroom is quiet at night.",        exampleZh: "我舒適的臥室在夜晚很安靜。" },
        { id: 55, day: 5, category: "睡覺與時間",     en: "pajamas", zh: "睡衣",       exampleEn: "I wear my favorite blue pajamas.",          exampleZh: "我穿上我最喜歡的藍色睡衣。" },
        { id: 56, day: 5, category: "家具與日常用品", en: "light",   zh: "電燈／光",   exampleEn: "Please switch off the room light.",         exampleZh: "請關掉房間的電燈。" },
        { id: 57, day: 5, category: "家具與日常用品", en: "lamp",    zh: "檯燈／燈",   exampleEn: "A small yellow lamp stays on.",             exampleZh: "一盞黃色小檯燈還亮著。" },
        { id: 58, day: 5, category: "家具與日常用品", en: "bed",     zh: "床",         exampleEn: "I climb into my warm bed.",                 exampleZh: "我爬上我溫暖的床。" },
        { id: 59, day: 5, category: "睡覺與時間",     en: "pillow",  zh: "枕頭",       exampleEn: "I rest my head on the soft pillow.",        exampleZh: "我把頭靠在柔軟的枕頭上。" },
        { id: 60, day: 5, category: "睡覺與時間",     en: "blanket", zh: "棉被／毯子", exampleEn: "This warm blanket keeps me cozy.",          exampleZh: "這條溫暖的棉被讓我好舒服。" },
        { id: 61, day: 5, category: "居家常見動作",   en: "close",   zh: "關上",       exampleEn: "I close my eyes and relax.",                exampleZh: "我閉上眼睛放鬆休息。" },
        { id: 62, day: 5, category: "居家常見動作",   en: "sleep",   zh: "睡覺",       exampleEn: "Have a good sleep tonight!",                exampleZh: "今晚好好睡一覺吧！" },
        { id: 63, day: 5, category: "睡覺與時間",     en: "dream",   zh: "夢／做夢",   exampleEn: "I have a wonderful party dream!",           exampleZh: "我做了一個美妙的派對好夢！" }
      ]
    }
  }
};
