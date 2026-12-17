/**
 * EngL1 課程資料模組 (data/engl1-data.js)
 * - 主題：A Happy Day at Home（五天漸進家庭英文單字，共 63 字）
 * - 進度關卡對應：關卡 1～5 (levelOffset: 0)
 * - 若需修改 EngL1 單字、例句或故事，僅需編輯此檔案即可（大幅節省 Token）
 */
window.COURSE_DATA = {
  pageId: "EngL1",
  storyTitle: "A Happy Day at Home",
  levelOffset: 0,
  dayPrefix: "Day",
  vocabTodayBadge: "今日新增",
  scopeOnlySummaryLabel: "今日新增",
  exampleMetaLabel: "例句",
  hasEngL2NavGuard: true,
  categories: ["全部", "家人稱謂", "居家空間", "家具與日常用品", "居家常見動作", "常吃的水果", "睡覺與時間"],
  dayModules: {
    1: {
      day: 1,
      title: "早上起床",
      storyEn: "In the morning, I wake up in my bedroom. I look at the clock. It is eight o'clock, and I am not late! I open the window and the door to say good morning to my family.",
      storyZh: "早上，我在我的臥室裡醒來。我看了一下時鐘。現在八點整，我沒有遲到！我打開窗戶和門，向我的家人說早安。",
      storySentences: [
        { en: "In the morning, I wake up in my bedroom.", zh: "早上，我在我的臥室裡醒來。", targetWord: "bedroom" },
        { en: "I look at the clock.", zh: "我看了一下時鐘。", targetWord: "clock" },
        { en: "It is eight o'clock, and I am not late!", zh: "現在八點整，我沒有遲到！", targetWord: "late" },
        { en: "I open the window and the door to say good morning to my family.", zh: "我打開窗戶和門，向我的家人說早安。", targetWord: "family" }
      ],
      words: [
        { id: 1, day: 1, category: "睡覺與時間", en: "morning", zh: "早上", exampleEn: "In the morning, I wake up early.", exampleZh: "早上，我很早起床。" },
        { id: 2, day: 1, category: "居家空間", en: "bedroom", zh: "臥室／房間", exampleEn: "I wake up in my bedroom.", exampleZh: "我在我的臥室裡醒來。" },
        { id: 3, day: 1, category: "家具與日常用品", en: "clock", zh: "時鐘", exampleEn: "I look at the clock.", exampleZh: "我看著時鐘。" },
        { id: 4, day: 1, category: "睡覺與時間", en: "o'clock", zh: "……點鐘（整點）", exampleEn: "It is eight o'clock.", exampleZh: "現在是八點鐘。" },
        { id: 5, day: 1, category: "睡覺與時間", en: "late", zh: "晚了／遲到", exampleEn: "I am not late!", exampleZh: "我沒有遲到！" },
        { id: 6, day: 1, category: "居家常見動作", en: "open", zh: "打開", exampleEn: "I open the window and the door.", exampleZh: "我打開窗戶和門。" },
        { id: 7, day: 1, category: "居家空間", en: "window", zh: "窗戶", exampleEn: "I open the window in the morning.", exampleZh: "我在早上打開窗戶。" },
        { id: 8, day: 1, category: "居家空間", en: "door", zh: "門", exampleEn: "Please open the door.", exampleZh: "請打開門。" },
        { id: 9, day: 1, category: "家人稱謂", en: "family", zh: "家人／家庭", exampleEn: "I say good morning to my family.", exampleZh: "我向我的家人說早安。" }
      ]
    },
    2: {
      day: 2,
      title: "客廳與家人",
      storyEn: "My house is a warm home. In the living room, my father (dad) sits on the sofa to read a book, and my grandfather (grandpa) watches TV. My grandmother (grandma) holds my baby brother, and my sister likes to play with her toy. I put my bag on the chair.",
      storyZh: "我的房子是一個溫暖的家。在客廳裡，我的爸爸坐在沙發上看書，爺爺在看電視。奶奶抱著我的小寶寶弟弟，姊姊喜歡玩她的玩具。我把我的書包放在椅子上。",
      storySentences: [
        { en: "My house is a warm home.", zh: "我的房子是一個溫暖的家。", targetWord: "house" },
        { en: "In the living room, my father (dad) sits on the sofa to read a book, and my grandfather (grandpa) watches TV.", zh: "在客廳裡，我的爸爸坐在沙發上看書，爺爺在看電視。", targetWord: "father" },
        { en: "My grandmother (grandma) holds my baby brother, and my sister likes to play with her toy.", zh: "奶奶抱著我的小寶寶弟弟，姊姊喜歡玩她的玩具。", targetWord: "sister" },
        { en: "I put my bag on the chair.", zh: "我把我的書包放在椅子上。", targetWord: "chair" }
      ],
      words: [
        { id: 10, day: 2, category: "居家空間", en: "house", zh: "房子", exampleEn: "My house is a warm home.", exampleZh: "我的房子是一個溫暖的家。" },
        { id: 11, day: 2, category: "居家空間", en: "home", zh: "家", exampleEn: "Welcome to my home.", exampleZh: "歡迎來到我的家。" },
        { id: 12, day: 2, category: "居家空間", en: "living room", zh: "客廳", exampleEn: "We sit in the living room.", exampleZh: "我們坐在客廳裡。" },
        { id: 13, day: 2, category: "家人稱謂", en: "father", zh: "爸爸", exampleEn: "My father sits on the sofa.", exampleZh: "我的爸爸坐在沙發上。" },
        { id: 14, day: 2, category: "家人稱謂", en: "dad", zh: "爸爸（口語）", exampleEn: "My dad reads a book.", exampleZh: "我爸爸在看書。" },
        { id: 15, day: 2, category: "家具與日常用品", en: "sofa", zh: "沙發", exampleEn: "He sits on the sofa.", exampleZh: "他坐在沙發上。" },
        { id: 16, day: 2, category: "居家常見動作", en: "read", zh: "閱讀", exampleEn: "I like to read a book.", exampleZh: "我喜歡看書。" },
        { id: 17, day: 2, category: "家具與日常用品", en: "book", zh: "書", exampleEn: "My dad reads a book.", exampleZh: "我爸爸在看一本書。" },
        { id: 18, day: 2, category: "家人稱謂", en: "grandfather", zh: "爺爺／外公", exampleEn: "My grandfather watches TV.", exampleZh: "我的爺爺在看電視。" },
        { id: 19, day: 2, category: "家人稱謂", en: "grandpa", zh: "爺爺／外公（口語）", exampleEn: "Grandpa is in the living room.", exampleZh: "爺爺在客廳裡。" },
        { id: 20, day: 2, category: "家具與日常用品", en: "TV", zh: "電視", exampleEn: "My grandpa watches TV.", exampleZh: "我爺爺在看電視。" },
        { id: 21, day: 2, category: "家人稱謂", en: "grandmother", zh: "奶奶／外婆", exampleEn: "My grandmother holds the baby.", exampleZh: "我的奶奶抱著小寶寶。" },
        { id: 22, day: 2, category: "家人稱謂", en: "grandma", zh: "奶奶／外婆（口語）", exampleEn: "Grandma is very kind.", exampleZh: "奶奶非常親切。" },
        { id: 23, day: 2, category: "家人稱謂", en: "baby", zh: "小寶寶", exampleEn: "Grandma holds my baby brother.", exampleZh: "奶奶抱著我的小寶寶弟弟。" },
        { id: 24, day: 2, category: "家人稱謂", en: "brother", zh: "哥哥／弟弟", exampleEn: "I love my baby brother.", exampleZh: "我愛我的小寶寶弟弟。" },
        { id: 25, day: 2, category: "家人稱謂", en: "sister", zh: "姊姊／妹妹", exampleEn: "My sister likes to play.", exampleZh: "我的姊姊喜歡玩。" },
        { id: 26, day: 2, category: "居家常見動作", en: "play", zh: "玩", exampleEn: "She likes to play with her toy.", exampleZh: "她喜歡玩她的玩具。" },
        { id: 27, day: 2, category: "家具與日常用品", en: "toy", zh: "玩具", exampleEn: "My sister plays with her toy.", exampleZh: "我姊姊在玩她的玩具。" },
        { id: 28, day: 2, category: "家具與日常用品", en: "bag", zh: "書包／袋子", exampleEn: "I put my bag on the chair.", exampleZh: "我把我的書包放在椅子上。" },
        { id: 29, day: 2, category: "家具與日常用品", en: "chair", zh: "椅子", exampleEn: "My bag is on the chair.", exampleZh: "我的書包在椅子上。" }
      ]
    },
    3: {
      day: 3,
      title: "廚房用餐與水果",
      storyEn: "Soon, it is time to eat in the kitchen. My mother (mom) puts a bowl, a spoon, a cup, and a glass on the table. We drink water and eat yummy fruit: a red apple, a yellow banana, a sweet orange, a purple grape, and a big watermelon.",
      storyZh: "很快地，到了在廚房吃飯的時間。我的媽媽把碗、湯匙、馬克杯和玻璃杯放在餐桌上。我們喝水，也吃美味的水果：紅蘋果、黃香蕉、甜橘子、紫葡萄和大西瓜。",
      storySentences: [
        { en: "Soon, it is time to eat in the kitchen.", zh: "很快地，到了在廚房吃飯的時間。", targetWord: "kitchen" },
        { en: "My mother (mom) puts a bowl, a spoon, a cup, and a glass on the table.", zh: "我的媽媽把碗、湯匙、馬克杯和玻璃杯放在餐桌上。", targetWord: "table" },
        { en: "We drink water and eat yummy fruit: a red apple, a yellow banana, a sweet orange, a purple grape, and a big watermelon.", zh: "我們喝水，也吃美味的水果：紅蘋果、黃香蕉、甜橘子、紫葡萄和大西瓜。", targetWord: "apple" }
      ],
      words: [
        { id: 30, day: 3, category: "睡覺與時間", en: "time", zh: "時間", exampleEn: "It is time to eat.", exampleZh: "吃飯的時間到了。" },
        { id: 31, day: 3, category: "居家常見動作", en: "eat", zh: "吃", exampleEn: "We eat in the kitchen.", exampleZh: "我們在廚房吃飯。" },
        { id: 32, day: 3, category: "居家空間", en: "kitchen", zh: "廚房", exampleEn: "My mom is in the kitchen.", exampleZh: "我媽媽在廚房裡。" },
        { id: 33, day: 3, category: "家人稱謂", en: "mother", zh: "媽媽", exampleEn: "My mother puts a bowl on the table.", exampleZh: "我的媽媽把碗放在桌上。" },
        { id: 34, day: 3, category: "家人稱謂", en: "mom", zh: "媽媽（口語）", exampleEn: "Thank you, Mom!", exampleZh: "謝謝妳，媽媽！" },
        { id: 35, day: 3, category: "家具與日常用品", en: "bowl", zh: "碗", exampleEn: "Mom puts a bowl on the table.", exampleZh: "媽媽把一個碗放在桌上。" },
        { id: 36, day: 3, category: "家具與日常用品", en: "spoon", zh: "湯匙", exampleEn: "I eat with a spoon.", exampleZh: "我用湯匙吃飯。" },
        { id: 37, day: 3, category: "家具與日常用品", en: "cup", zh: "有把手的杯子／馬克杯", exampleEn: "This is my cup.", exampleZh: "這是我的馬克杯。" },
        { id: 38, day: 3, category: "家具與日常用品", en: "glass", zh: "玻璃杯", exampleEn: "I drink water from a glass.", exampleZh: "我用玻璃杯喝水。" },
        { id: 39, day: 3, category: "家具與日常用品", en: "table", zh: "餐桌／桌子", exampleEn: "The cup is on the table.", exampleZh: "杯子在餐桌上。" },
        { id: 40, day: 3, category: "居家常見動作", en: "drink", zh: "喝", exampleEn: "We drink water.", exampleZh: "我們喝水。" },
        { id: 41, day: 3, category: "常吃的水果", en: "apple", zh: "蘋果", exampleEn: "I eat a red apple.", exampleZh: "我吃一顆紅蘋果。" },
        { id: 42, day: 3, category: "常吃的水果", en: "banana", zh: "香蕉", exampleEn: "I like a yellow banana.", exampleZh: "我喜歡黃香蕉。" },
        { id: 43, day: 3, category: "常吃的水果", en: "orange", zh: "柳丁／橘子", exampleEn: "This is a sweet orange.", exampleZh: "這是一顆甜橘子。" },
        { id: 44, day: 3, category: "常吃的水果", en: "grape", zh: "葡萄", exampleEn: "I eat a purple grape.", exampleZh: "我吃一顆紫葡萄。" },
        { id: 45, day: 3, category: "常吃的水果", en: "watermelon", zh: "西瓜", exampleEn: "We eat a big watermelon.", exampleZh: "我們吃一顆大西瓜。" }
      ]
    },
    4: {
      day: 4,
      title: "飯後與浴室",
      storyEn: "After that, we clean the table together. Then I go to the bathroom. I wash my hands with soap, dry them with a towel, and brush my teeth with my toothbrush.",
      storyZh: "在那之後，我們一起清理餐桌。接著我去浴室。我用肥皂洗手、用毛巾擦乾，並用我的牙刷刷牙。",
      storySentences: [
        { en: "After that, we clean the table together.", zh: "在那之後，我們一起清理餐桌。", targetWord: "clean" },
        { en: "Then I go to the bathroom.", zh: "接著我去浴室。", targetWord: "bathroom" },
        { en: "I wash my hands with soap, dry them with a towel, and brush my teeth with my toothbrush.", zh: "我用肥皂洗手、用毛巾擦乾，並用我的牙刷刷牙。", targetWord: "towel" }
      ],
      words: [
        { id: 46, day: 4, category: "居家常見動作", en: "clean", zh: "打掃／清理", exampleEn: "We clean the table together.", exampleZh: "我們一起清理餐桌。" },
        { id: 47, day: 4, category: "居家空間", en: "bathroom", zh: "浴室／廁所", exampleEn: "I go to the bathroom.", exampleZh: "我去浴室。" },
        { id: 48, day: 4, category: "居家常見動作", en: "wash", zh: "洗（臉／手）", exampleEn: "I wash my hands with soap.", exampleZh: "我用肥皂洗手。" },
        { id: 49, day: 4, category: "家具與日常用品", en: "soap", zh: "肥皂", exampleEn: "I use soap to wash my hands.", exampleZh: "我用肥皂洗手。" },
        { id: 50, day: 4, category: "家具與日常用品", en: "towel", zh: "毛巾", exampleEn: "I dry my hands with a towel.", exampleZh: "我用毛巾擦乾雙手。" },
        { id: 51, day: 4, category: "居家常見動作", en: "brush", zh: "刷（牙）", exampleEn: "I brush my teeth every day.", exampleZh: "我每天刷牙。" },
        { id: 52, day: 4, category: "家具與日常用品", en: "toothbrush", zh: "牙刷", exampleEn: "I brush my teeth with my toothbrush.", exampleZh: "我用我的牙刷刷牙。" }
      ]
    },
    5: {
      day: 5,
      title: "睡前時光",
      storyEn: "At night, it is bedtime. I turn on the lamp and turn off the big light. I put on my pajamas, jump on my bed, hug my pillow, and pull up my blanket. I close my eyes and go to sleep. Good night, and have a sweet dream!",
      storyZh: "到了晚上，是睡覺時間了。我打開檯燈並關掉大電燈。我穿上睡衣、跳上我的床、抱著枕頭，並拉起棉被。我閉上眼睛去睡覺。晚安，祝你有個甜美的夢！",
      storySentences: [
        { en: "At night, it is bedtime.", zh: "到了晚上，是睡覺時間了。", targetWord: "bedtime" },
        { en: "I turn on the lamp and turn off the big light.", zh: "我打開檯燈並關掉大電燈。", targetWord: "light" },
        { en: "I put on my pajamas, jump on my bed, hug my pillow, and pull up my blanket.", zh: "我穿上睡衣、跳上我的床、抱著枕頭，並拉起棉被。", targetWord: "pillow" },
        { en: "I close my eyes and go to sleep.", zh: "我閉上眼睛去睡覺。", targetWord: "sleep" },
        { en: "Good night, and have a sweet dream!", zh: "晚安，祝你有個甜美的夢！", targetWord: "dream" }
      ],
      words: [
        { id: 53, day: 5, category: "睡覺與時間", en: "night", zh: "晚上／夜晚", exampleEn: "Good night, Mom and Dad!", exampleZh: "晚安，媽媽和爸爸！" },
        { id: 54, day: 5, category: "睡覺與時間", en: "bedtime", zh: "睡覺時間", exampleEn: "At night, it is bedtime.", exampleZh: "晚上就是睡覺時間。" },
        { id: 55, day: 5, category: "家具與日常用品", en: "lamp", zh: "檯燈／燈", exampleEn: "I turn on the lamp.", exampleZh: "我打開檯燈。" },
        { id: 56, day: 5, category: "家具與日常用品", en: "light", zh: "電燈／光", exampleEn: "I turn off the big light.", exampleZh: "我關掉大電燈。" },
        { id: 57, day: 5, category: "睡覺與時間", en: "pajamas", zh: "睡衣", exampleEn: "I put on my pajamas.", exampleZh: "我穿上我的睡衣。" },
        { id: 58, day: 5, category: "家具與日常用品", en: "bed", zh: "床", exampleEn: "I jump on my bed.", exampleZh: "我跳上我的床。" },
        { id: 59, day: 5, category: "睡覺與時間", en: "pillow", zh: "枕頭", exampleEn: "I hug my pillow.", exampleZh: "我抱著我的枕頭。" },
        { id: 60, day: 5, category: "睡覺與時間", en: "blanket", zh: "棉被／毯子", exampleEn: "I pull up my blanket.", exampleZh: "我拉起我的棉被。" },
        { id: 61, day: 5, category: "居家常見動作", en: "close", zh: "關上", exampleEn: "I close my eyes.", exampleZh: "我閉上眼睛。" },
        { id: 62, day: 5, category: "居家常見動作", en: "sleep", zh: "睡覺", exampleEn: "I go to sleep at night.", exampleZh: "我晚上去睡覺。" },
        { id: 63, day: 5, category: "睡覺與時間", en: "dream", zh: "夢／做夢", exampleEn: "Have a sweet dream!", exampleZh: "祝你有個甜美的夢！" }
      ]
    }
  }
};
