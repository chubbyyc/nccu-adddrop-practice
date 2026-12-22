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
    parseSlots: function (time, days, periods) {
      const out = new Set();
      const dList = days || ['一', '二', '三', '四', '五', '六', '日'];
      const pSet = new Set((periods || ['A', 'B', '1', '2', '3', '4', 'C', 'D', '5', '6', '7', '8', 'E', 'F', 'G', 'H']).map(p => (Array.isArray(p) ? p[0] : p)));
      let day = null;
      for (const ch of String(time || '')) {
        if (dList.includes(ch)) day = ch;
        else if (day && pSet.has(ch)) out.add(day + ch);
      }
      return out;
    },
    clashCourses: function (a, b, catalog, days, periods) {
      if (!a || !b || a === b) return null;
      const ca = catalog && catalog[a];
      const cb = catalog && catalog[b];
      if (!ca || !cb) return null;
      const types = [];
      const sa = window.SIMULATOR_CONFIG.parseSlots(ca.time, days, periods);
      const sb = window.SIMULATOR_CONFIG.parseSlots(cb.time, days, periods);
      if ([...sa].some(x => sb.has(x))) types.push('上課時間重疊');
      if (String(a).slice(0, 6) === String(b).slice(0, 6) || ca.name === cb.name) types.push('科目衝堂');
      else if (String(a).startsWith('002') && String(b).startsWith('002')) types.push('必修體育衝突');
      return types.length ? types.join('；') : null;
    },

    demoInitialFailedCodes: ['032002021', '002348001'],
    fullDemoCodes: ['002348001', '032002021'],

    meta: {
      version: 'v1.4（封測參考版・完整互動演練）',
      betaDate: '2026/12/18',
      manualRef: '教務處〈115-2起加退選與加簽暨退課雙系統作業辦理期間及操作說明〉2026.12.16 v1',
      courseDataRef: '教務處課程測試資料（115.10.29，共 164 門課）＋ 13 門規則示範課（標記「規則示範」）',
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
      selectingWaitingLimit: 50,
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
      CREDIT_UNDER_INVALID: { text: '低於學分下限，本學期修課之學分成績皆不採計。', status: 'inferred' },
      CREDIT_UNDER: { text: '低於學分下限。', status: 'confirmed' },
      CREDIT_OK: { text: '未低於學分下限。', status: 'confirmed' },
      PENDING_CONFLICT_SUBJECT_REASON: { text: '科目衝堂（依科目名稱、必選修、學分或特殊課程規則）', status: 'confirmed' },
      NO_DROP_CS_NOTE: { text: '不得退選，可申請退課後洽開課單位或教師審核', status: 'confirmed' },
      OVERLAP_AUTO_REMOVED: { text: '加退選分發成功，自動移除線上加簽／退課申請', status: 'confirmed' },

      // --- 推測訊息（電算中心尚未公布原文） ---
      ALLOCATION_ROUND_CLASH: { text: '與本梯次已分發選上的較高順位科目衝堂，留待下梯次遞補。', status: 'inferred' },
      NON_CONFIRM_PERIOD: { text: '目前非學生確認期間，請切換至「3 學生確認」後再操作。', status: 'inferred' },
      NON_OVERLAP_PERIOD: { text: '請先切換到「加退選(第1-3天)」或「0 併行(第4-6天)」再操作登記清單與分發。', status: 'inferred' },
      QUEUE_CHANGED_UNDO: { text: '候補或名額已有後續異動，無法安全還原本次退課。請重新載入情境。', status: 'inferred' },
      LEGACY_QUEUE_UNDO: { text: '舊版退課缺少候補及名額還原資料，請重新載入情境包或重設練習。', status: 'inferred' },
      INITIAL_FAILURES_CLOSED: { text: '請先切換至第 1–3 天加退選。', status: 'inferred' },
      STALE_LIST: { text: '清單已更新，本次設定未套用。請重新載入最新資料後再操作。', status: 'inferred' },
      NON_REGISTER_PERIOD: { text: '目前非加簽暨退課登記期間。', status: 'inferred' },
      COURSE_NOT_FOUND: { text: '查無此科目代碼。', status: 'inferred' },
      ALREADY_SELECTED: { text: '此科目已在您的選課清單中。', status: 'inferred' },
      ALREADY_IN_CAL: { text: '此科目已在您的加簽清單中。', status: 'inferred' },
      ALREADY_IN_CDL: { text: '此科目已在您的退課清單中。', status: 'inferred' },
      NOT_IN_SELECTED: { text: '此科目不在您的選課清單中，無法登記退課。', status: 'inferred' },
      COURSE_ENDED: { text: '課程已結束，無法登記加簽。', status: 'inferred' },
      REASON_INVALID_CHARS: { text: '理由僅限中英數及標點符號，請移除特殊符號或表情符號後再試。', status: 'inferred' },
      RIGID_GRAD_ONLY: { text: '學士班一、二年級學生不可登記碩、博士班及碩博合開課程（切換為「碩博班」即可登記）。', status: 'inferred' },
      RIGID_GE_EXCLUDED: { text: '本通識課程排除公行系（含雙主修、輔系）學生登記。', status: 'inferred' },
      RIGID_PROGRAM_781: { text: '數位內容學程（781）課程限該學程雙主修生登記。', status: 'inferred' },
      RIGID_DEPT_ONLY: { text: '本課程開課單位設定僅限特定系所學生登記。', status: 'inferred' },
      RIGID_LINKED_LAB: { text: '與正課連結的實習課（或副課）不可加簽登記。', status: 'inferred' },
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
        '五階段模擬流程：加退選（第 1–3 天）→ 0 雙系統併行（第 4–6 天）→ 1 登記（第 7 天）→ 2 教師／開課單位審核（第 8–12 天）→ 3 學生確認（第 13–14 天）。',
        '加簽清單、退課清單、落退選清單、異動紀錄欄位與備註欄文字（「登記成功」「成功登記但先修資格不符」「不開放加簽…」「衝堂提醒」「核定同意後,課程直接加選/退選…」）。',
        '開學第 4–6 天雙系統併行：支援「登記清單／遞補清單／追蹤清單／落退選清單」與模擬下午 5:00 遞補分發，分發成功自動擠退未保留的舊課、自動移除加簽／退課申請並寫入「加退選分發成功，自動移除線上加簽／退課申請」。',
        '「不開放加簽」「不可退選」科目仍可登記；「課程已結束」無法登記；已完成加簽／退課異動之科目本階段不可再申請。',
        '選課清單「科目備註」欄顯示「不得退選，可申請退課後洽開課單位或教師審核」及併行分發自動移除說明。',
        '確認階段狀態文字（「課程已成功加簽」「核定同意，待完成加簽：衝堂/超過學分上限。退課成功後將自動重試。」「核定同意，候補中：課程人數已額滿。」「加簽失敗，異動科目超過上限。」「退課成功」），退課彈窗顯示「退選成功。」與學分下限判斷。',
        '已異動科目數分別統計（加簽清單計加簽成功數；退課清單計退課成功數，退課不佔加簽額度）。',
        '確認加簽前的待確認科目衝堂預警對話框（「依科目名稱、必選修、學分或特殊課程規則」）。',
        '「衝堂科目檢視下載」格式，含「115 學年第 2 學期」與「重疊節次：」欄位。',
        '上限規則：加簽登記合計 10 門、同名／體育必修（002）／全民國防 3 門、確認階段加簽學士班 6 門／碩博班 4 門（頁尾可切換學制）。',
        '課程查詢「選課設定」彈窗含雙語「加簽暨退課選課設定」與「初選暨加退選選課設定：是否參加遞補」。',
      ],
      inferred: [
        '第 1–6 天的批次匯入與拖曳志願序是練習版額外開放的延伸工具；原始骨架會隱藏它們。',
        '單人分發依目前登記／遞補清單順序處理，同一梯次已選上的科目不會再被後續衝堂志願擠退；不模擬全校點數與身分排序。',
        '教師端審核畫面整頁（Teacher/index.html）：學校尚未公布正式教師端介面，僅供模擬「同意／不同意」操作。',
        '13 門規則示範課（標記「規則示範」）：教務處 115.10.29 測試資料未附體育必修（002）、全民國防與剛性限制欄位，故於 data.js 疊加示範課以供完整演練 6 項剛性限制與額滿候補。',
        '名額與其他候補者皆為虛構：可加入示範候補者，逐一釋出名額；核定時符合條件者依核定時間入隊，衝堂／學分排除者依排除時間入隊。同時入隊暫依本機操作順序；跨科目處理順序、限額但需學生確認課程的入隊時點待學校確認。',
        '登記被擋下（含剛性限制、理由字元檢核）與確認加簽失敗時的「超過學分上限」「加簽科目數已達上限」等提示文字原文。',
        '「不可退選」且為「學生確認退課」之科目，備註欄後半句「(須學生確認科目)。」。',
        '學分數與上限數字：教務處測試資料未附學分，預設以 3 學分計算（少數科目例外），本學期修習學分上限暫設 25 學分。',
        '封測版與最終正式版可能存在畫面細節、警告條文或檢核訊息差異（電算中心仍在修正中）。',
      ],
      notSimulated: [
        '多人同時在線的真實名額競爭；目前候補順序僅以本機學生與虛構候補者演練，不代表學校的實際佇列。',
        '後端 SSO 單一登入、1200 秒閒置強制登出、真實選課點數／遞補身分權重計算。',
        '全校 115-2 正式開課清單與真實學分數（需待教務處提供正式資料檔後以 tools/build_courses.py 重轉）。',
      ],
    },
  };
})();
