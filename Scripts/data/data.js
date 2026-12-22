// 練習情境設定。課程本身的資料在 courses.js（由教務處測試資料轉出來）。
// 想調整練習情境，改這個檔案就好。

const PERIODS = [
  ['A', '0610~0700'], ['B', '0710~0800'], ['1', '0810~0900'], ['2', '0910~1000'],
  ['3', '1010~1100'], ['4', '1110~1200'], ['C', '1210~1300'], ['D', '1310~1400'],
  ['5', '1410~1500'], ['6', '1510~1600'], ['7', '1610~1700'], ['8', '1710~1800'],
  ['E', '1810~1900'], ['F', '1910~2000'], ['G', '2010~2100'], ['H', '2110~2200'],
];
const DAYS = ['一', '二', '三', '四', '五', '六', '日'];

const _simRules = (typeof window !== 'undefined' && window.SIMULATOR_CONFIG && window.SIMULATOR_CONFIG.rules) || {};
const CREDIT_MAX = _simRules.creditMax ?? 25;   // 本學期修習學分上限（練習用數字）
const CREDIT_MIN = _simRules.creditMin ?? 12;   // 本學期修習學分下限
// 以下三個數字出自教務處〈學生端加退選、加簽暨退課操作說明〉2026.12.16 v1
const CHANGE_LIMIT = _simRules.changeLimit ?? 6;        // 確認階段加簽科目上限（學士班 6 門，含核定即加簽）
const GRAD_CHANGE_LIMIT = _simRules.gradChangeLimit ?? 4; // 確認階段加簽科目上限（碩博班 4 門，含核定即加簽）
const REGISTER_LIMIT = _simRules.registerLimit ?? 10;     // 加簽登記合計上限
const SAME_COURSE_LIMIT = _simRules.sameCourseLimit ?? 3; // 相同名稱科目、體育必修（002）、全民國防登記上限

// 測試資料裡沒有學分數，沒寫到的一律當 3 學分。
const CREDIT_OVERRIDE = { '206062001': 2, '206053001': 2, '206078001': 1, '206050091': 0 };

// 練習用的學生資料（虛構）與學制設定
const STUDENT_PROFILES = {
  undergrad: { id: '113999001', name: '練習同學', dept: '公行二', label: '學士班', limit: CHANGE_LIMIT },
  grad: { id: '113999001', name: '練習同學', dept: '公行碩一', label: '碩博班', limit: GRAD_CHANGE_LIMIT },
};
const STUDENT = STUDENT_PROFILES.undergrad;

// 練習同學一開始就選上的課（選課清單）。channel = 選課管道。
const INITIAL_SELECTED = [
  { code: '206050002', channel: '必修灌檔', room: '綜南270311' },
  { code: '206079001', channel: '必修灌檔', room: '綜南270312' },
  { code: '206080001', channel: '必修灌檔', room: '綜南270311' },
  { code: '101065021', channel: '初選分發', room: '百年330305' },
  { code: '101067021', channel: '初選分發', room: '研究250202' },
  { code: '101066001', channel: '初選分發', room: '研究250205' },
];

// 教務處測試資料（115.10.29）未含體育必修（002）、全民國防與 5 項剛性限制欄位，
// 以下 13 門課以「規則示範」疊加進課程目錄（不修改 courses.js），供完整演練手冊所有規則。
const DEMO_COURSES = {
  '002348001': { name: '體育[男女合班]—跆拳道與防身術初級', teacher: '王建民', time: '四12', canAdd: true, canDrop: true, openSign: true, addConfirm: '核定即加簽', dropConfirm: '核定即退課', prereq: '', ended: false, limit: '60', sheet: '規則示範', demo: true },
  '002112001': { name: '體育[女]—女體適能', teacher: '林怡君', time: '一12', canAdd: true, canDrop: true, openSign: true, addConfirm: '核定即加簽', dropConfirm: '核定即退課', prereq: '', ended: false, limit: '60', sheet: '規則示範', demo: true },
  '002362021': { name: '體育[男女合班]—瑜珈初級', teacher: '賴芳貞', time: '三78', canAdd: true, canDrop: true, openSign: true, addConfirm: '核定即加簽', dropConfirm: '核定即退課', prereq: '', ended: false, limit: '60', sheet: '規則示範', demo: true },
  '002377001': { name: '體育[男女合班]—綜合體能訓練', teacher: '陳冠宇', time: '四56', canAdd: true, canDrop: true, openSign: true, addConfirm: '核定即加簽', dropConfirm: '核定即退課', prereq: '', ended: false, limit: '60', sheet: '規則示範', demo: true },

  '003001001': { name: '全民國防教育軍事訓練—國際情勢', teacher: '李明哲', time: '二78', canAdd: true, canDrop: true, openSign: true, addConfirm: '學生確認加簽', dropConfirm: '學生確認退課', prereq: '', ended: false, limit: '50', sheet: '規則示範', demo: true },
  '003002001': { name: '全民國防教育軍事訓練—國防政策', teacher: '張偉明', time: '四78', canAdd: true, canDrop: true, openSign: true, addConfirm: '學生確認加簽', dropConfirm: '學生確認退課', prereq: '', ended: false, limit: '50', sheet: '規則示範', demo: true },
  '003003001': { name: '全民國防教育軍事訓練—全民國防', teacher: '林志豪', time: '一78', canAdd: true, canDrop: true, openSign: true, addConfirm: '學生確認加簽', dropConfirm: '學生確認退課', prereq: '', ended: false, limit: '50', sheet: '規則示範', demo: true },
  '003004001': { name: '全民國防教育軍事訓練—防衛動員', teacher: '黃俊傑', time: '三78', canAdd: true, canDrop: true, openSign: true, addConfirm: '學生確認加簽', dropConfirm: '學生確認退課', prereq: '', ended: false, limit: '50', sheet: '規則示範', demo: true },

  '921001001': { name: '公共政策專題研究（碩博合開）', teacher: '陳敦源', time: '二56', canAdd: false, canDrop: true, openSign: true, addConfirm: '學生確認加簽', dropConfirm: '學生確認退課', prereq: '', ended: false, limit: '25', sheet: '規則示範', demo: true, rigidRule: 'grad_only', rigidLabel: '大一／大二不可選碩博課' },
  '041999001': { name: '公共行政與民主治理（通識）', teacher: '吳重禮', time: '四56', canAdd: false, canDrop: true, openSign: true, addConfirm: '學生確認加簽', dropConfirm: '學生確認退課', prereq: '', ended: false, limit: '60', sheet: '規則示範', demo: true, rigidRule: 'ge_excluded', rigidLabel: '通識排除本系' },
  '781001001': { name: '互動媒體設計專題（數位內容學程）', teacher: '劉吉軒', time: '五56', canAdd: false, canDrop: true, openSign: true, addConfirm: '學生確認加簽', dropConfirm: '學生確認退課', prereq: '', ended: false, limit: '30', sheet: '規則示範', demo: true, rigidRule: 'program_781', rigidLabel: '781 學程限雙主修' },
  '601999001': { name: '法律倫理專題（限法律系）', teacher: '王千維', time: '一34', canAdd: false, canDrop: true, openSign: true, addConfirm: '學生確認加簽', dropConfirm: '學生確認退課', prereq: '', ended: false, limit: '40', sheet: '規則示範', demo: true, rigidRule: 'dept_only', rigidLabel: '限特定系所登記' },
  '206050091': { name: '行政學實習', teacher: '廖興中', time: '四7', canAdd: false, canDrop: false, openSign: false, addConfirm: '學生確認加簽', dropConfirm: '學生確認退課', prereq: '', ended: false, limit: '90', sheet: '規則示範', demo: true, rigidRule: 'linked_lab', rigidLabel: '正課連結實習課不可加簽' },
};

if (typeof COURSE_CATALOG !== 'undefined') {
  Object.keys(DEMO_COURSES).forEach(code => {
    if (!COURSE_CATALOG[code]) COURSE_CATALOG[code] = DEMO_COURSES[code];
  });
}

