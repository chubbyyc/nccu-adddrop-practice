// 模擬器集中設定檔（版本資訊、學期、規則上限、系統訊息與確定／推測狀態）
// 日後電算中心更新正式版畫面、文字或規則上限時，優先修改此檔案即可同步全站。
(function () {
  window.SIMULATOR_CONFIG = {
    storageKey: 'nccu-adddrop-practice-v3',
    isLimitedCourse: function (code) {
      const s = String(code || '');
      return s.startsWith('002') || s.startsWith('032002');
    },
    isDefenseCourse: function (course) {
      return Boolean(course && course.name && course.name.indexOf('全民國防') >= 0);
    },

    meta: {
      version: 'v1.1（封測參考版）',
      betaDate: '2026/12/18',
      manualRef: '教務處〈115-2起加退選與加簽暨退課雙系統作業辦理期間及操作說明〉2026.12.16 v1',
      courseDataRef: '教務處課程測試資料（115.10.29，共 164 門課）',
      semester: '115 學年第 2 學期',
      semesterShort: '115/2',
      bannerTag: '封測參考版・非官方系統',
      bannerText: '本網站依據 2026/12/18 封測站與 12/16 v1 操作說明製作，電算中心仍持續調整中，最終畫面、文字與規則請以正式上線系統與教務處公告為準。所有練習資料僅存於您的瀏覽器本機。',
    },

    rules: {
      creditMax: 25,
      creditMin: 12,
      changeLimit: 6,
      gradChangeLimit: 4,
      registerLimit: 10,
      sameCourseLimit: 3,
    },

    // status: 'confirmed'（取自 12/18 封測站程式或 12/16 v1 手冊截圖）｜'inferred'（手冊未載明，由模擬器暫擬）
    messages: {
      // --- 教師核定與確認欄狀態 ---
      AGREE: { text: '同意。', status: 'confirmed' },
      DISAGREE: { text: '不同意。', status: 'confirmed' },
      ADD_OK: { text: '課程已成功加簽', status: 'confirmed' },
      WAIT_CLASH: { text: '核定同意，待完成加簽：衝堂。退課成功後將自動重試。', status: 'confirmed' },
      WAIT_CREDIT: { text: '核定同意，待完成加簽：超過學分上限。退課成功後將自動重試。', status: 'confirmed' },
      WAIT_FULL: { text: '核定同意，候補中：課程人數已額滿。', status: 'confirmed' },
      ADD_OVER: { text: '加簽失敗，異動科目超過上限。', status: 'confirmed' },
      DROP_OK: { text: '退課成功', status: 'confirmed' },
      DROP_MODAL_OK: { text: '退選成功', status: 'confirmed' },

      // --- 確認視窗與檢核訊息 ---
      CONFIRM_CLASH_ALERT: { text: '您有衝堂科目，請先將您的衝堂科目退選再重新按下確認', status: 'confirmed' },
      CREDIT_UNDER: { text: '低於學分下限。', status: 'confirmed' },
      CREDIT_OK: { text: '未低於學分下限。', status: 'confirmed' },
      PENDING_CONFLICT_SUBJECT_REASON: { text: '科目衝堂（依科目名稱、必選修、學分或特殊課程規則）', status: 'confirmed' },
      NO_DROP_CS_NOTE: { text: '不得退選，可申請退課後洽開課單位或教師審核', status: 'confirmed' },

      // --- 推測訊息（電算中心尚未公布原文） ---
      NON_REGISTER_PERIOD: { text: '目前非加簽暨退課登記期間。', status: 'inferred' },
      COURSE_NOT_FOUND: { text: '查無此科目代碼。', status: 'inferred' },
      ALREADY_SELECTED: { text: '此科目已在您的選課清單中。', status: 'inferred' },
      ALREADY_IN_CAL: { text: '此科目已在您的加簽清單中。', status: 'inferred' },
      ALREADY_IN_CDL: { text: '此科目已在您的退課清單中。', status: 'inferred' },
      NOT_IN_SELECTED: { text: '此科目不在您的選課清單中，無法登記退課。', status: 'inferred' },
      COURSE_ENDED: { text: '課程已結束，無法登記加簽。', status: 'inferred' },
      COMPLETED_NO_REAPPLY_ADD: { text: '本階段已完成加簽或退課異動之科目，無法再次申請加簽。', status: 'inferred' },
      COMPLETED_NO_REAPPLY_DROP: { text: '本階段已完成加簽或退課異動之科目，無法再次申請退課。', status: 'inferred' },
      CONFIRM_CREDIT_ALERT: { text: '加簽後將超過學分上限，請先退選其他科目再重新按下確認', status: 'inferred' },
      CONFIRM_LIMIT_ALERT: { text: '加簽科目數已達上限。', status: 'inferred' },
      DROP_NOT_OPEN_CONFIRM_CLAUSE: {
        text: '本科目系所另有規定不開放退課，欲退課請洽教師或系所(須學生確認科目)。',
        status: 'inferred',
      },
      CHECK_SELECTED_OK: { text: '檢核完成。', status: 'inferred' },
    },

    // 「版本差異與推測說明」視窗內容
    specStatus: {
      confirmed: [
        '主畫面版面、分頁、欄位、按鈕文字與送出前前端檢核（直接沿用 2026/12/18 封測站原始程式 RegCourseMainScript.js 與 RegCoursePartialViewScript.js）。',
        '三階段流程：1 登記（開學第 4–7 天）→ 2 教師／開課單位審核（第 8–12 天）→ 3 學生確認（第 13–14 天）。',
        '加簽清單、退課清單、異動紀錄欄位與備註欄文字（「登記成功」「成功登記但先修資格不符」「不開放加簽…」「衝堂提醒」「核定同意後,課程直接加選/退選…」）。',
        '「不開放加簽」「不可退選」科目仍可登記；「課程已結束」無法登記；已完成加簽／退課異動之科目本階段不可再申請。',
        '選課清單「科目備註」欄顯示「不得退選，可申請退課後洽開課單位或教師審核」。',
        '確認階段狀態文字（「課程已成功加簽」「核定同意，待完成加簽：衝堂/超過學分上限。退課成功後將自動重試。」「加簽失敗，異動科目超過上限。」「退課成功」），且退課彈窗顯示「退選成功。」與學分下限判斷。',
        '已異動科目數分別統計（加簽清單計加簽成功數；退課清單計退課成功數，退課不佔加簽額度）。',
        '確認加簽前的待確認科目衝堂預警對話框（「依科目名稱、必選修、學分或特殊課程規則」）。',
        '「衝堂科目檢視下載」格式，含「115 學年第 2 學期」與「重疊節次：」欄位。',
        '上限規則：加簽登記合計 10 門、同名／體育必修（002）／全民國防 3 門、確認階段加簽學士班 6 門（碩博班 4 門）。',
      ],
      inferred: [
        '教師端審核畫面整頁（Teacher/index.html）：學校尚未公布正式教師端介面，僅供模擬「同意／不同意」操作。',
        '登記被擋下與確認加簽失敗時的「超過學分上限」「加簽科目數已達上限」等提示文字原文。',
        '「不可退選」且為「學生確認退課」之科目，備註欄後半句「(須學生確認科目)。」。',
        '學分數與上限數字：教務處測試資料未附學分，預設以 3 學分計算（少數科目例外），本學期修習學分上限暫設 25 學分。',
        '封測版與最終正式版可能存在畫面細節、警告條文或檢核訊息差異（電算中心仍在修正中）。',
      ],
      notSimulated: [
        '開學第 4–6 天雙系統併行與每日下午 5:00 加退選遞補分發（分發成功後自動擠退衝堂課、自動移除加簽／退課清單申請並寫入異動紀錄）。',
        '體育（002，上限 60 人）與大學英文（032002，上限 46 人）額滿時的即時「核定同意，候補中：課程人數已額滿。」排隊與遞補順序。',
        '測試資料中未標記的剛性限制（如大一大二選碩博課、通識排除系所、特定學程 781、僅限特定系所、正課連結實習課）。',
        '碩博士班 4 門加簽上限切換（目前固定以學士班 6 門模擬）。',
        '加簽理由欄「中英數標點符號」字元集之伺服器端嚴格驗證。',
      ],
    },
  };
})();
