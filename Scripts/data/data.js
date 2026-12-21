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
const REGISTER_LIMIT = _simRules.registerLimit ?? 10;     // 加簽登記合計上限
const SAME_COURSE_LIMIT = _simRules.sameCourseLimit ?? 3;   // 相同名稱科目、體育必修（002）登記上限

// 測試資料裡沒有學分數，沒寫到的一律當 3 學分。
const CREDIT_OVERRIDE = { '206062001': 2, '206053001': 2, '206078001': 1 };

// 練習用的學生資料（虛構）
const STUDENT = { id: '113999001', name: '練習同學', dept: '公行二' };

// 練習同學一開始就選上的課（選課清單）。channel = 選課管道。
const INITIAL_SELECTED = [
  { code: '206050002', channel: '必修灌檔', room: '綜南270311' },
  { code: '206079001', channel: '必修灌檔', room: '綜南270312' },
  { code: '206080001', channel: '必修灌檔', room: '綜南270311' },
  { code: '101065021', channel: '初選分發', room: '百年330305' },
  { code: '101067021', channel: '初選分發', room: '研究250202' },
  { code: '101066001', channel: '初選分發', room: '研究250205' },
];

