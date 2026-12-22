// 練習版的「假伺服器」。
// 頁面上的按鈕、檢查與訊息都是學校原本的程式（RegCourseMainScript.js 等，原封不動），
// 它們原本會把資料送到學校伺服器；這個檔案攔下那些請求，改用存在瀏覽器裡的練習資料回應。
// 所有資料只存在使用者自己的瀏覽器（localStorage），不會傳到任何地方。
//
// 規則、欄位、文字依據：
//   [程式] 學校選課系統原始程式（2026/12/18 測試站）
//   [說明] 教務處〈115-2起加退選與加簽暨退課雙系統作業辦理期間及操作說明〉2026.12.16 v1（含系統截圖）
//   [推測] 兩者都沒有寫到，由練習網站自訂
(function () {
  const CFG = (typeof window !== 'undefined' && window.SIMULATOR_CONFIG) || {};
  const STORE_KEY = CFG.storageKey || 'nccu-adddrop-practice-v3';
  const DEFAULT_FULL = Array.isArray(CFG.fullDemoCodes) ? CFG.fullDemoCodes : ['002348001', '032002021'];

  // 五個階段 [說明]：加退選（第1~3天）→ 雙系統併行（第4~6天）→ 登記補登（第7天）→ 教師／開課單位審核（第8~12天）→ 學生確認（第13~14天）
  // 對應學校程式裡的選課階段代碼 [程式]
  const STAGES = {
    adddrop: { code: 'secondon', label: '加退選（第1–3天）' },
    overlap: { code: 'adddropoverlapping', label: '雙系統併行（第4–6天）' },
    register: { code: 'onlineadddropon', label: '登記（第7天）' },
    review: { code: 'onlineadddropoff', label: '教師審核（第8–12天）' },
    confirm: { code: 'onlineadddropcfm', label: '學生確認（第13–14天）' },
  };

  const msg = (key, fallback) => (CFG.messages && CFG.messages[key] && CFG.messages[key].text) || fallback;
  const SELECTING_WAITING_LIMIT = (CFG.rules && CFG.rules.selectingWaitingLimit) || 50;
  const SEMESTER = (CFG.meta && CFG.meta.semester) || '115 學年第 2 學期';

  // 教師核定結果與確認欄位文字 [說明]
  const T = {
    AGREE: msg('AGREE', '同意。'),
    DISAGREE: msg('DISAGREE', '不同意。'),
    ADD_OK: msg('ADD_OK', '課程已成功加簽'),
    WAIT_CLASH: msg('WAIT_CLASH', '核定同意，待完成加簽：衝堂。退課成功後將自動重試。'),
    WAIT_CREDIT: msg('WAIT_CREDIT', '核定同意，待完成加簽：超過學分上限。退課成功後將自動重試。'),
    WAIT_FULL: msg('WAIT_FULL', '核定同意，候補中：課程人數已額滿。'),
    ADD_OVER: msg('ADD_OVER', '加簽失敗，異動科目超過上限。'),
    DROP_OK: msg('DROP_OK', '退課成功'),
    DROP_MODAL_OK: msg('DROP_MODAL_OK', '退選成功'),
    CONFIRM_CLASH_ALERT: msg('CONFIRM_CLASH_ALERT', '您有衝堂科目，請先將您的衝堂科目退選再重新按下確認'),
    CREDIT_UNDER: msg('CREDIT_UNDER', '低於學分下限。'),
    CREDIT_OK: msg('CREDIT_OK', '未低於學分下限。'),
    PENDING_CONFLICT_SUBJECT_REASON: msg('PENDING_CONFLICT_SUBJECT_REASON', '科目衝堂（依科目名稱、必選修、學分或特殊課程規則）'),
    NO_DROP_CS_NOTE: msg('NO_DROP_CS_NOTE', '不得退選，可申請退課後洽開課單位或教師審核'),
    OVERLAP_AUTO_REMOVED: msg('OVERLAP_AUTO_REMOVED', '加退選分發成功，自動移除線上加簽／退課申請'),
  };

  // ---------------- 資料 ----------------
  function fresh() {
    return {
      initialSelected: null,
      stage: 'register',
      level: 'undergrad',
      selected: INITIAL_SELECTED.map(s => ({ ...s, reserve: true, note: '' })),
      csl: [],
      wl: [],
      tl: [],
      fdl: [],
      cal: [],
      cdl: [],
      log: [],
      addDone: 0,
      dropDone: 0,
      downloadedConflicts: false,
      fullCourses: DEFAULT_FULL.slice(),
      allocationRan: false,
      initialFailuresImported: false,
      seatAvailability: {},
      seatQueues: {},
      queueSequence: 0,
      demoEnrollments: {},
      timetablePreview: true,
    };
  }
  const CATALOG_CODE = code => /^\d{9}$/.test(code) && Boolean(COURSE_CATALOG[code]);
  function normalizeState(raw) {
    const base = fresh();
    if (!raw || typeof raw !== 'object') return base;
    const merged = { ...base, ...raw };
    if (!STAGES[merged.stage]) merged.stage = 'register';
    if (merged.level !== 'grad' && merged.level !== 'undergrad') merged.level = 'undergrad';
    merged.selected = Array.isArray(raw.selected)
      ? raw.selected.map(s => ({ ...s, reserve: s.reserve !== false, note: s.note || '' }))
      : base.selected;
    ['csl', 'wl', 'tl', 'fdl', 'cal', 'cdl', 'log'].forEach(k => {
      merged[k] = Array.isArray(raw[k]) ? raw[k] : [];
    });
    merged.initialSelected = Array.isArray(raw.initialSelected) && raw.initialSelected.length &&
      raw.initialSelected.every(s => s && /^\d{9}$/.test(s.code) && COURSE_CATALOG[s.code])
      ? raw.initialSelected.map(s => ({ code: s.code, channel: '自訂初始課表', room: '', reserve: true, note: '' })) : null;
    merged.fullCourses = Array.isArray(raw.fullCourses) ? raw.fullCourses : DEFAULT_FULL.slice();
    merged.initialFailuresImported = Boolean(raw.initialFailuresImported);
    merged.seatAvailability = Object.fromEntries(Object.entries(raw.seatAvailability || {}).filter(([code, n]) => CATALOG_CODE(code) && Number.isInteger(n) && n >= 0));
    merged.seatQueues = Object.fromEntries(Object.entries(raw.seatQueues || {}).filter(([code, q]) => CATALOG_CODE(code) && Array.isArray(q)).map(([code, q]) => [code, q.filter(x => x && typeof x.id === 'string' && Number.isFinite(x.enteredAt) && Number.isInteger(x.order) && x.order > 0).sort((a, b) => a.enteredAt - b.enteredAt || a.order - b.order)]));
    merged.queueSequence = Math.max(0, Number.isSafeInteger(raw.queueSequence) ? raw.queueSequence : 0, ...Object.values(merged.seatQueues).flat().map(x => x.order));
    merged.demoEnrollments = Object.fromEntries(Object.entries(raw.demoEnrollments || {}).filter(([code, n]) => CATALOG_CODE(code) && Number.isInteger(n) && n >= 0));
    merged.downloadedConflicts = Boolean(raw.downloadedConflicts);
    merged.allocationRan = Boolean(raw.allocationRan);
    merged.timetablePreview = raw.timetablePreview !== false;
    return merged;
  }
  let S;
  // 學生端與教師端可能同時開在不同分頁，每次動作前都重新讀一次最新資料
  function load() {
    try { S = normalizeState(JSON.parse(localStorage.getItem(STORE_KEY))); } catch (e) { S = fresh(); }
  }
  load();
  const save = () => {
    localStorage.setItem(STORE_KEY, JSON.stringify(S));
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent('practice:updated', { detail: S }));
    }
  };

  const C = code => COURSE_CATALOG[code];
  const credit = code => CREDIT_OVERRIDE[code] ?? 3;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const now = () => {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  };
  const activeLimit = () => (S.level === 'grad' ? (typeof GRAD_CHANGE_LIMIT !== 'undefined' ? GRAD_CHANGE_LIMIT : 4) : CHANGE_LIMIT);
  const activeStudent = () => (typeof STUDENT_PROFILES !== 'undefined' && STUDENT_PROFILES[S.level]) || STUDENT;
  const isSelected = code => S.selected.some(s => s.code === code);
  const totalCredits = () => S.selected.reduce((n, s) => n + credit(s.code), 0);
  const isLimited = CFG.isLimitedCourse || (code => code.startsWith('002') || code.startsWith('032002')); // 體育、大學英文 [說明]
  const isDefense = code => (CFG.isDefenseCourse ? CFG.isDefenseCourse(C(code)) : Boolean(C(code)?.name?.includes('全民國防')));
  const isAddDropOpen = () => S.stage === 'adddrop' || S.stage === 'overlap';
  const isRegOpen = () => S.stage === 'register' || S.stage === 'overlap';

  function slots(time) {
    if (CFG.parseSlots) return CFG.parseSlots(time, DAYS, PERIODS);
    const out = new Set(); let day = null;
    for (const ch of time || '') {
      if (DAYS.includes(ch)) day = ch;
      else if (day && PERIODS.some(p => p[0] === ch)) out.add(day + ch);
    }
    return out;
  }
  // 衝堂：上課時間重疊、科目名稱相同（前六碼相同）、必修體育（002）[程式][說明]
  // 回傳衝堂類型文字（取自「加簽衝堂科目檢視」與確認視窗截圖 [說明]），不衝堂回傳 null
  function clash(a, b) {
    if (CFG.clashCourses) return CFG.clashCourses(a, b, COURSE_CATALOG, DAYS, PERIODS);
    if (a === b) return null;
    const types = [];
    const sa = slots(C(a)?.time), sb = slots(C(b)?.time);
    if ([...sa].some(x => sb.has(x))) types.push('上課時間重疊');
    if (a.slice(0, 6) === b.slice(0, 6) || C(a)?.name === C(b)?.name) types.push('科目衝堂');
    else if (a.startsWith('002') && b.startsWith('002')) types.push('必修體育衝突');
    return types.length ? types.join('；') : null;
  }
  const clashWithSelected = code => S.selected.find(s => clash(code, s.code));
  const clashesWithSelectedAll = code => S.selected.filter(s => clash(code, s.code));
  // 計算兩門課重疊節次字串（如「三2,三3,三4」）；無時間重疊（如同名或體育衝突）回傳 '-'
  function overlapSlots(a, b) {
    const sa = slots(C(a)?.time), sb = slots(C(b)?.time);
    const hits = [...sa].filter(x => sb.has(x));
    return hits.length ? hits.join(',') : '-';
  }
  const completedInStage = code =>
    S.cal.some(r => r.code === code && r.confirm === T.ADD_OK) ||
    S.cdl.some(r => r.code === code && r.confirm === T.DROP_OK);

  // 理由字元集檢查（中英數、空白及常見中英文標點；阻擋 < > 與表情符號等）
  const REASON_RE = /^[\u4e00-\u9fff\u3400-\u4dbf\u3000-\u303f\uff00-\uffefA-Za-z0-9\s.,!?;:'"()\[\]{}\-_/\\+*&@#%=~·—–…「」『』《》〈〉【】（）]+$/;
  const isValidReason = reason => {
    const t = String(reason || '');
    return t.length > 0 && REASON_RE.test(t);
  };

  // 6 項剛性限制檢查 [說明二-1-A]
  function rigidError(code) {
    const c = C(code);
    if (!c) return null;
    if (c.ended) return msg('COURSE_ENDED', '課程已結束，無法登記加簽。');
    if (c.rigidRule === 'grad_only' && S.level !== 'grad') return msg('RIGID_GRAD_ONLY', '學士班一、二年級學生不可登記碩、博士班及碩博合開課程（切換為「碩博班」即可登記）。');
    if (c.rigidRule === 'ge_excluded') return msg('RIGID_GE_EXCLUDED', '本通識課程排除公行系（含雙主修、輔系）學生登記。');
    if (c.rigidRule === 'program_781') return msg('RIGID_PROGRAM_781', '數位內容學程（781）課程限該學程雙主修生登記。');
    if (c.rigidRule === 'dept_only') return msg('RIGID_DEPT_ONLY', '本課程開課單位設定僅限特定系所學生登記。');
    if (c.rigidRule === 'linked_lab') return msg('RIGID_LINKED_LAB', '與正課連結的實習課（或副課）不可加簽登記。');
    return null;
  }

  // 異動紀錄：記錄從加簽／退課清單移除的申請 [說明]
  function addLog(kind, code, channel, how) {
    const c = C(code) || {};
    S.log.push({ time: now(), kind, code, name: c.name, channel, how });
  }
  function addFdl(code, origChannel, reason, how) {
    const c = C(code) || {};
    S.fdl.push({
      code,
      name: c.name || '',
      teacher: c.teacher || '',
      time: c.time || '',
      points: 0,
      origChannel: origChannel || '',
      reason,
      how,
      at: now(),
    });
  }

  // ---------------- 備註欄文字 [說明] ----------------
  function addNote(code) {
    const c = C(code), red = [], lines = [];
    if (c.addConfirm === '核定即加簽') red.push('核定同意後,課程直接加選,學生無須再確認');
    if (c.prereq) lines.push('成功登記但先修資格不符');
    if (c.addConfirm === '核定即加簽' && isLimited(code)) {
      lines.push('本課程受限場地或規定選課人數設有上限且不得超過(如大學英文一、二上限46人及體育上限60人)，若有餘額經老師同意加簽即選上，惟若同意當下選課人數已達上限，雖獲同意但仍無法選上，將進入遞補序，俟有缺額系統依遞補序順遞補；遞補順序依據核定時間依序排序；若有衝堂及學分問題等未排除無法排列遞補，俟排除後再進入遞補序，遞補序之順序才依排除時間依序排序)，請再次確認是否登記。');
    }
    if (!c.openSign) {
      lines.push(c.addConfirm === '核定即加簽'
        ? '本科目系所另有規定不開放加簽，欲加簽請洽教師或系所，若獲同意即加簽，請再次確認是否登記。'
        : '本科目系所另有規定不開放加簽，欲加簽請洽教師或系所(須學生確認科目)。');
    }
    if (clashWithSelected(code)) lines.push('您有衝堂科目，請於加簽暨退課確認時自行排除衝堂科目。');
    if (!lines.length) lines.push('登記成功');
    return { red, lines };
  }
  function dropNote(code) {
    const c = C(code), red = [], lines = [];
    if (c.dropConfirm === '核定即退課') red.push('核定同意後,課程直接退選,學生無須再確認');
    if (!c.canDrop) {
      lines.push(c.dropConfirm === '核定即退課'
        ? '本科目系所另有規定不開放退課，欲退課請洽教師或系所，若獲同意即退課，請再次確認是否登記'
        : msg('DROP_NOT_OPEN_CONFIRM_CLAUSE', '本科目系所另有規定不開放退課，欲退課請洽教師或系所(須學生確認科目)。')); // 後半句 [推測]
    } else {
      lines.push('登記成功');
    }
    return { red, lines };
  }
  const noteHtml = n => n.red.map(t => `<div class="text-danger">${esc(t)}</div>`).join('') + n.lines.map(t => `<div>${esc(t)}</div>`).join('');

  // ---------------- 部分畫面（Partial View） ----------------
  const emptyBox = text => `
    <div class="mx-lg-1 px-4"><div class="border rounded bg-light text-center my-3" style="padding: 3.5rem 1rem;">${text}</div></div>`;

  // 表單使用列序對應科目，必須拒絕從其他分頁更新前的清單送出的設定。
  const listSnapshot = kind => JSON.stringify({ stage: S.stage, level: S.level, items: S[kind] });
  const snapshotInput = kind => `<input type="hidden" name="practiceSnapshot" value="${esc(listSnapshot(kind))}">`;
  const isCurrentSnapshot = (kind, fd) => fd.get('practiceSnapshot') === listSnapshot(kind);
  const staleListResult = () => ok(msg('STALE_LIST', '清單已更新，本次設定未套用。請重新載入最新資料後再操作。'));

  function csView() {
    const rows = S.selected.map((s, i) => {
      const c = C(s.code) || {}, n = i + 1;
      const checkedAttr = s.reserve !== false ? 'checked="checked"' : '';
      const notes = [c.canDrop === false ? T.NO_DROP_CS_NOTE : '', s.note || ''].filter(Boolean).join('；');
      return `<tr>
        <td class="sort-index text-center" data-index="${n}">${n}</td>
        <td class="cell-s">${s.code}</td>
        <td>${esc(c.name)}</td>
        <td class="cell-s">${credit(s.code).toFixed(1)}</td>
        <td class="cell-s">${esc(c.teacher)}</td>
        <td>${esc(c.time)} / ${esc(s.room || '')}</td>
        <td class="cell-s">正常</td>
        <td>${esc(s.channel)}</td>
        <td class="text-center disabledCtrl"><input ${checkedAttr} id="csReserveCB${n}" name="csReserveCB${n}" type="checkbox" value="true"><input name="csReserveCB${n}" type="hidden" value="false"></td>
        <td class="firstOffDisCtrl secondOffDisCtrl secondOffCfmDisCtrl printedAddDelDisCtrl printedWithdrawalDisCtrl"><input id="csDropCB${n}" name="csDropCB${n}" type="checkbox" value="true"><input name="csDropCB${n}" type="hidden" value="false"></td>
        <td class="firstOnDisCtrl firstOffDisCtrl secondOnDisCtrl secondOffDisCtrl secondOffCfmDisCtrl printedAddDelDisCtrl addDropOverlappingDisCtrl"></td>
        <td>${esc(notes)}</td>
      </tr>`;
    }).join('');
    return snapshotInput('selected') + `
    <div class="table-responsive my-3">
      <table id="csTable" class="table regcourse-table table-striped table-sort table-arrows">
        <thead><tr>
          <th class="order-by-desc cell-xs">序號</th>
          <th class="order-by-desc cell-s">科目代號</th>
          <th>科目名稱</th>
          <th class="cell-s">學分</th>
          <th class="cell-s">授課教師</th>
          <th class="data-sort">上課時間 / 地點</th>
          <th class="cell-s">課程狀態</th>
          <th>選課管道</th>
          <th class="disable-sort cell-s disabledCtrl">優先保留本課程
            <a class="text-success reserveInfoIcon" href="javascript:void(0)"><i class="fa-solid fa-circle-info"></i></a></th>
          <th class="disable-sort firstOffDisCtrl secondOffDisCtrl secondOffCfmDisCtrl printedAddDelDisCtrl printedWithdrawalDisCtrl">退選</th>
          <th class="disable-sort firstOnDisCtrl firstOffDisCtrl secondOnDisCtrl secondOffDisCtrl secondOffCfmDisCtrl printedAddDelDisCtrl addDropOverlappingDisCtrl">停修單</th>
          <th>科目備註</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }

  function cslView() {
    const allocBar = isAddDropOpen()
      ? `<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mx-lg-1 px-4 mt-2">
           <div class="small text-muted">提示：第 1–6 天加退選若要換班，請先在「選課清單」取消原課的「優先保留本課程」並儲存，再按右側按鈕模擬分發。</div>
           <button type="button" class="btn btn-warning btn-sm fw-bold" onclick="practiceRunAllocation()">
             <i class="fa-solid fa-bolt me-1"></i>模擬下午 5:00 遞補分發
           </button>
         </div>`
      : '';
    if (!S.csl.length) return snapshotInput('csl') + allocBar + emptyBox('目前尚未有任何資料。');
    const rows = S.csl.map((item, i) => {
      const c = C(item.code) || {};
      const limitStr = c.limit || '-';
      const regCnt = S.fullCourses.includes(item.code) ? (Number(limitStr) || 50) : 3;
      const statusText = S.fullCourses.includes(item.code) ? '已額滿' : '有餘額';
      return `<tr data-id="${i + 1}">
        <td class="text-center">${i + 1}</td>
        <td class="text-nowrap">${item.code}</td>
        <td>${esc(c.name)}</td>
        <td class="text-nowrap">${credit(item.code).toFixed(1)}</td>
        <td class="text-nowrap">${esc(c.teacher)}</td>
        <td class="text-nowrap">${esc(c.time)}</td>
        <td class="text-nowrap">${statusText}</td>
        <td class="text-center">${esc(limitStr)}</td>
        <td class="text-center">${regCnt}</td>
        <td class="text-nowrap">本系同年級(非大四)</td>
        <td class="text-center"><input class="form-check-input" type="checkbox" name="cslReserveCB" value="${item.code}" ${item.reserve ? 'checked' : ''}></td>
        <td class="text-center"><input class="form-check-input" type="checkbox" name="cslDelCB" value="${item.code}"></td>
        <td class="small">${esc(item.note || '')}</td>
      </tr>`;
    }).join('');
    return snapshotInput('csl') + allocBar + `
    <div class="table-responsive my-3">
      <table id="cslTable" class="table regcourse-table table-striped">
        <thead><tr>
          <th class="text-nowrap">志願序</th>
          <th class="text-nowrap">科目代號</th>
          <th>科目名稱</th>
          <th class="text-nowrap">學分</th>
          <th class="text-nowrap">授課教師</th>
          <th class="text-nowrap">上課時間 / 地點</th>
          <th class="text-nowrap">課程狀態</th>
          <th class="text-nowrap">選課限制人數</th>
          <th class="text-nowrap">登記人數</th>
          <th class="text-nowrap">遞補身份</th>
          <th class="text-nowrap text-center">優先保留本課程</th>
          <th class="text-center">刪除</th>
          <th>科目備註</th>
        </tr></thead>
        <tbody id="cslSortable">${rows}</tbody>
      </table>
    </div>`;
  }

  function initialFailuresTools() {
    if (S.stage !== 'adddrop') return '';
    return `<details class="m-3"><summary>初選落選資料（練習設定）</summary>
      <p class="small mt-2">首度進入本階段會帶入至多兩門示範落選課（略過已選上或已在清單的課，合計最多 50 科）。可貼上本站九碼科號，取代遞補清單；不會加入加簽清單。</p>
      <label for="practiceInitialFailuresTB">初選落選科號</label>
      <textarea id="practiceInitialFailuresTB" class="form-control" rows="2">${esc(S.wl.map(x => x.code).join(' '))}</textarea>
      <button type="button" class="btn btn-sm btn-outline-secondary mt-2" onclick="practiceImportInitialFailures()">取代遞補清單</button></details>`;
  }
  function importInitialFailures(text) {
    load();
    if (S.stage !== 'adddrop') return { success: false, message: msg('INITIAL_FAILURES_CLOSED', '請先切換至第 1–3 天加退選。') };
    const codes = [...new Set(String(text || '').trim().split(/[\s,，]+/).filter(Boolean))];
    const invalid = codes.filter(code => !CATALOG_CODE(code) || C(code).ended || isSelected(code) || S.csl.some(x => x.code === code));
    if (invalid.length || codes.length + S.csl.length > SELECTING_WAITING_LIMIT) return { success: false, message: invalid.length ? '無效、已選上、已結束或已登記的科號：' + invalid.join('、') : '登記與遞補合計超過 50 科。' };
    S.wl = codes.map(code => ({ code, reserve: false, note: '自訂示範初選落選，自動帶入遞補' }));
    S.initialFailuresImported = true;
    save();
    return { success: true, message: `已帶入 ${codes.length} 門初選落選課至遞補清單。` };
  }

  function wlView() {
    if (!S.wl.length) return snapshotInput('wl') + initialFailuresTools() + emptyBox('目前尚未有任何資料。');
    const rows = S.wl.map((item, i) => {
      const c = C(item.code) || {};
      return `<tr>
        <td>${i + 1}</td>
        <td class="text-nowrap">${item.code}</td>
        <td>${esc(c.name)}</td>
        <td>${credit(item.code).toFixed(1)}</td>
        <td class="text-nowrap">${esc(c.teacher)}</td>
        <td class="text-nowrap">${esc(c.time)}</td>
        <td class="text-center"><input class="form-check-input" type="checkbox" name="wlReserveCB" value="${item.code}" ${item.reserve ? 'checked' : ''}></td>
        <td class="text-center"><input class="form-check-input" type="checkbox" name="wlDelCB" value="${item.code}"></td>
        <td class="small">${esc(item.note || '')}</td>
      </tr>`;
    }).join('');
    return snapshotInput('wl') + initialFailuresTools() + `
    <div class="table-responsive my-3">
      <table class="table regcourse-table table-striped">
        <thead><tr>
          <th>序號</th><th>科目代號</th><th>科目名稱</th><th>學分</th><th>授課教師</th><th>上課時間</th>
          <th class="text-center">優先保留本課程</th><th class="text-center">刪除</th><th>科目備註</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }

  function tlView() {
    if (!S.tl.length) return emptyBox('目前尚未有任何資料。');
    const rows = S.tl.map((code, i) => {
      const c = C(code) || {};
      return `<tr>
        <td>${i + 1}</td>
        <td class="text-nowrap">${code}</td>
        <td>${esc(c.name)}</td>
        <td class="text-nowrap">${esc(c.teacher)}</td>
        <td class="text-nowrap">${esc(c.time)}</td>
        <td class="text-center"><input class="form-check-input" type="checkbox" name="tlDelCB" value="${code}"></td>
      </tr>`;
    }).join('');
    return `
    <div class="table-responsive my-3">
      <table class="table regcourse-table table-striped">
        <thead><tr><th>序號</th><th>科目代號</th><th>科目名稱</th><th>授課教師</th><th>上課時間</th><th class="text-center">刪除</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }

  function fdlView() {
    if (!S.fdl.length) return emptyBox('目前尚未有任何資料。');
    const rows = S.fdl.slice().reverse().map((f, i) => `<tr>
      <td>${i + 1}</td>
      <td class="text-nowrap">${f.code}</td>
      <td>${esc(f.name)}</td>
      <td class="text-nowrap">${esc(f.teacher)}</td>
      <td class="text-nowrap">${esc(f.time)}</td>
      <td class="text-center">${f.points ?? 0}</td>
      <td class="text-nowrap">${esc(f.origChannel)}</td>
      <td class="text-nowrap">${esc(f.reason)}</td>
      <td style="min-width: 240px;">${esc(f.how)}</td>
      <td class="text-nowrap small">${esc(f.at)}</td>
    </tr>`).join('');
    return `
    <div class="table-responsive my-3">
      <table class="table regcourse-table table-striped">
        <thead><tr>
          <th class="text-nowrap">序號</th><th class="text-nowrap">科目代號</th><th>科目名稱</th><th class="text-nowrap">授課教師</th>
          <th class="text-nowrap">上課時間</th><th class="text-nowrap">選課分發點數</th><th class="text-nowrap">原選課管道</th>
          <th class="text-nowrap">落退選原因</th><th>處理方式</th><th class="text-nowrap">處理時間</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }

  function stlView() {
    const preview = S.timetablePreview !== false;
    const droppingCodes = new Set(S.cdl.filter(r => r.confirm !== T.DROP_OK && r.result !== T.DISAGREE).map(r => r.code));
    const pendingAdds = preview
      ? S.cal.filter(r => r.confirm !== T.ADD_OK && r.result !== T.DISAGREE)
      : [];

    const enrolledGrid = {};
    S.selected.forEach(s => slots(C(s.code)?.time).forEach(k => {
      if (!enrolledGrid[k]) enrolledGrid[k] = [];
      enrolledGrid[k].push(s);
    }));
    const pendingGrid = {};
    pendingAdds.forEach(r => slots(C(r.code)?.time).forEach(k => {
      if (!pendingGrid[k]) pendingGrid[k] = [];
      pendingGrid[k].push(r);
    }));

    const toolbar = `
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2 mb-1 px-1">
        <div class="form-check form-switch mb-0 small">
          <input class="form-check-input" type="checkbox" id="practiceStlPreviewCB" ${preview ? 'checked' : ''} onchange="practiceToggleTimetablePreview(this.checked)">
          <label class="form-check-label fw-semibold" for="practiceStlPreviewCB">顯示待加簽／待退課衝堂預覽</label>
        </div>
        <div class="d-flex flex-wrap gap-2 small">
          <span class="stl-legend stl-legend-enrolled">已選上</span>
          <span class="stl-legend stl-legend-dropping">申請退課中</span>
          <span class="stl-legend stl-legend-pending">待加簽</span>
          <span class="stl-legend stl-legend-conflict">⚠ 衝堂衝突</span>
        </div>
      </div>`;

    const body = PERIODS.map(([p, label]) => `<tr><td class="text-center align-middle small">${label}</td>${DAYS.map(d => {
      const key = d + p;
      const enr = enrolledGrid[key] || [];
      const pnd = pendingGrid[key] || [];
      if (!preview) {
        const s = enr[0];
        return s ? `<td>${esc(C(s.code).name)} [${credit(s.code).toFixed(2)}] (${esc(s.room || '')})</td>` : '<td></td>';
      }
      const hasConflict = (enr.length + pnd.length) > 1;
      const parts = [];
      enr.forEach(s => {
        const isDropping = droppingCodes.has(s.code);
        const cls = isDropping ? 'stl-cell-item stl-dropping' : (hasConflict ? 'stl-cell-item stl-conflict-base' : 'stl-cell-item stl-enrolled');
        parts.push(`<div class="${cls}">${esc(C(s.code)?.name || s.code)} [${credit(s.code).toFixed(1)}]${s.room ? ` <span class="text-muted">(${esc(s.room)})</span>` : ''}${isDropping ? ' <span class="badge bg-warning text-dark">申請退課中</span>' : ''}</div>`);
      });
      pnd.forEach(r => {
        const cls = hasConflict ? 'stl-cell-item stl-conflict' : 'stl-cell-item stl-pending';
        const tag = hasConflict ? '⚠ 衝堂・待加簽' : '待加簽';
        parts.push(`<div class="${cls}"><span class="badge ${hasConflict ? 'bg-danger' : 'bg-primary'} me-1">${tag}</span>${esc(C(r.code)?.name || r.code)}</div>`);
      });
      return `<td class="${hasConflict ? 'stl-cell-has-conflict' : ''}">${parts.join('')}</td>`;
    }).join('')}</tr>`).join('');
    return toolbar + `
    <div class="table-responsive my-2">
      <table class="table table-bordered" style="table-layout: fixed;">
        <thead><tr class="text-center"><th></th>${DAYS.map(d => `<th>星期${d}</th>`).join('')}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
  }

  // 加簽清單／退課清單：欄位依操作說明截圖 [說明]
  // 併行或登記階段有「刪除」欄；確認階段改為「教師核定結果」與「加簽確認／退課確認」欄
  function listTable(kind) {
    const isCal = kind === 'cal';
    const confirmStage = S.stage === 'confirm';
    const registerStage = isRegOpen();
    const rows = S[kind].map((r, i) => {
      const c = C(r.code) || {};
      let tail = '';
      if (confirmStage) {
        let actionHtml = '';
        if (r.result === T.AGREE && r.confirm === 'pending') {
          const name = esc(c.name).replace(/'/g, '');
          actionHtml = `<a href="javascript:void(0)" onclick="${isCal ? 'confirmCourseAdd' : 'confirmCourseDelete'}('${r.code}', '${name}')">確認</a>`;
        } else {
          actionHtml = esc(r.confirm || '');
        }
        if (isCal && isLimited(r.code) && r.result === T.AGREE) {
          const queue = S.seatQueues[r.code] || [];
          const pos = queue.findIndex(x => x.id === 'self') + 1;
          actionHtml += `<details class="small mt-2"><summary>候補演練設定</summary>
            <p>示範可用名額 ${seatCount(r.code)}／${seatCapacity(r.code)}；候補 ${queue.length} 人；${pos ? '目前第 ' + pos + ' 位' : '目前未在候補序列'}。</p>
            <p>核定時間：${Number.isFinite(r.approvedAt) ? esc(new Date(r.approvedAt).toLocaleString('zh-TW', { hour12: false })) : '舊資料未記錄'}<br>入隊時間：${r.queueEnteredAt !== undefined ? esc(new Date(r.queueEnteredAt).toLocaleString('zh-TW', { hour12: false })) : '尚未入隊'}</p>
            <button type="button" class="btn btn-outline-secondary btn-sm" onclick="practiceAddDemoWaiter('${r.code}')">加入一名示範候補者</button>
            <button type="button" class="btn btn-outline-success btn-sm mt-1" onclick="practiceReleaseSeat('${r.code}')">模擬釋出 1 名額</button>
            <p>皆為虛構名額與候補者；同時入隊暫依操作順序排列。</p></details>`;
        }
        tail = `<td class="text-nowrap">${esc(r.result || '')}</td><td style="min-width: 170px;">${actionHtml}</td>`;
      } else if (registerStage) {
        tail = `<td class="text-center"><input class="form-check-input" type="checkbox" name="${kind}DelCB" value="${r.code}"></td>`;
      }
      return `<tr>
        <td>${i + 1}</td>
        <td class="text-nowrap">${r.code}</td>
        <td>${esc(c.name)}${isCal ? `<br>${esc(c.time)}` : ''}</td>
        <td style="min-width: 110px;">${esc(r.reason)}</td>
        <td class="text-nowrap">${esc(r.time)}<br>${esc(r.channel)}</td>
        <td style="min-width: 260px;">${noteHtml(r.note)}</td>
        <td></td>
        ${tail}
      </tr>`;
    }).join('');
    const head = confirmStage
      ? `<th class="text-nowrap">教師核定結果</th><th class="text-nowrap">${isCal ? '加簽確認' : '退課確認'}</th>`
      : registerStage ? '<th>刪除</th>' : '';
    return `
    <div class="table-responsive my-3">
      <table class="table regcourse-table table-striped">
        <thead><tr>
          <th class="text-nowrap">序號</th><th class="text-nowrap">科目代號</th><th>${isCal ? '科目名稱<br>上課時間' : '科目名稱'}</th><th>${isCal ? '加簽理由' : '退課理由'}</th>
          <th class="text-nowrap">登記時間<br>登記管道</th><th>備註</th><th class="text-nowrap">加退選異動</th>${head}
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }

  function calView() {
    return `
    <div class="text-center my-3">
      <span class="text-primary mx-2">已登記 ${S.cal.length} 門課程</span>
      <span class="text-danger mx-2">異動額度上限 ${activeLimit()}</span>
      <span class="text-primary mx-2">已異動科目數 ${S.addDone}</span>
    </div>
    <div class="text-end mx-lg-1 px-4">
      <button type="button" class="btn btn-outline-primary btn-sm" onclick="practiceDownloadConflicts()">衝堂科目檢視下載</button>
    </div>
    ${S.cal.length ? listTable('cal') : emptyBox('目前尚未有任何資料。')}`;
  }

  function cdlView() {
    const extra = isRegOpen() ? '' :
      `<span class="text-primary mx-2">已異動科目數 ${S.dropDone}</span>` +
      (totalCredits() < CREDIT_MIN ? '<span class="text-danger mx-2">目前學分總數已低於學分下限！</span>' : '');
    return `
    <div class="text-center my-3">
      <span class="text-primary mx-2">已登記${S.cdl.length}門課程</span>${extra}
    </div>
    ${S.cdl.length ? listTable('cdl') : emptyBox('目前尚未有任何資料。')}`;
  }

  function calcView() {
    if (!S.log.length) return '<p>查無資料</p>';
    const rows = S.log.slice().reverse().map((l, i) => `<tr>
      <td>${i + 1}</td><td class="text-nowrap">${l.time}</td><td>${l.kind}</td><td>${l.code}</td>
      <td>${esc(l.name)}</td><td>${esc(l.channel)}</td><td>${esc(l.how)}</td></tr>`).join('');
    return `
    <div class="table-responsive my-3">
      <table class="table regcourse-table table-striped">
        <thead><tr><th>序號</th><th>異動時間</th><th>加簽 / 退課</th><th>科目代號</th>
          <th>科目名稱</th><th>原申請管道</th><th>處理方式</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }

  // ---------------- 各項操作 ----------------
  const ok = msgText => (msgText ? { success: true, alertTag: '1', alertMessage: msgText } : { success: true, alertTag: '0' });
  const label = code => `${code} ${C(code).name}`;

  const lowCreditWarning = () => totalCredits() < CREDIT_MIN
    ? msg('CREDIT_UNDER_INVALID', '低於學分下限，本學期修課之學分成績皆不採計。') : '';

  function confirmCourseSelected() {
    const lines = [`【${SEMESTER} 選課結果】`, `目前已選上 ${S.selected.length} 門課，共 ${totalCredits()} 學分。`];
    const warning = lowCreditWarning();
    if (warning) lines.push(warning);
    return ok(lines.join('\n'));
  }

  function saveCoursesSelected(fd) {
    if (!isCurrentSnapshot('selected', fd)) return staleListResult();
    if (!isAddDropOpen()) return ok(msg('NON_OVERLAP_PERIOD', '目前非加退選期間。'));
    const blocked = [];
    const dropped = [];
    S.selected.forEach((s, i) => {
      const n = i + 1;
      s.reserve = fd.getAll('csReserveCB' + n).includes('true');
      const wantDrop = fd.getAll('csDropCB' + n).includes('true');
      if (!wantDrop) return;
      const c = C(s.code) || {};
      if (c.canDrop === false) blocked.push(label(s.code));
      else dropped.push(s);
    });
    if (dropped.length) {
      const dropCodes = new Set(dropped.map(x => x.code));
      dropped.forEach(s => {
        addFdl(s.code, s.channel, '自行退選', 'Web 退選');
        const cdlIdx = S.cdl.findIndex(r => r.code === s.code);
        if (cdlIdx >= 0) {
          addLog('退課', s.code, S.cdl[cdlIdx].channel, '加退選自行退選，系統自動移除退課申請');
          S.cdl.splice(cdlIdx, 1);
        }
      });
      S.selected = S.selected.filter(s => !dropCodes.has(s.code));
      dropped.forEach(s => { if (isLimited(s.code)) setSeatCount(s.code, seatCount(s.code) + 1); });
      if (typeof loadedViews !== 'undefined') loadedViews.cdl = false;
    }
    const retried = dropped.length ? retryAutoAdds() : [];
    save();
    emitAutoRetried(retried);
    const notes = [];
    if (dropped.length && lowCreditWarning()) notes.push(lowCreditWarning());
    if (blocked.length) notes.push(`以下科目設定不得退選，請改至「退課清單」申請：${blocked.join('、')}`);
    if (dropped.length) notes.push(`已退選：${dropped.map(s => label(s.code)).join('、')}。`);
    return notes.length ? ok(notes.join('\n')) : ok('已儲存選課清單設定。');
  }

  function addToCsl(fd) {
    if (!isAddDropOpen()) return ok(msg('NON_OVERLAP_PERIOD', '目前非加退選期間。'));
    const code = String(fd.get('cslAddTB') || '').trim();
    const alsoTrack = fd.getAll('cslAddCB').includes('true');
    const c = C(code);
    if (!c) return ok(`${code} --> ${msg('COURSE_NOT_FOUND', '查無此科目代碼。')}`);
    if (isSelected(code)) return ok(`${label(code)} --> ${msg('ALREADY_SELECTED', '此科目已在您的選課清單中。')}`);
    if (c.ended) return ok(`${label(code)} --> 課程已結束，無法加入登記清單。`);
    if (S.csl.some(x => x.code === code) || S.wl.some(x => x.code === code)) return ok(`${label(code)} --> 此科目已在您的登記清單或遞補清單中。`);
    if (S.csl.length + S.wl.length >= SELECTING_WAITING_LIMIT) return ok(`${label(code)} --> 遞補科目＋登記科目合計已達 ${SELECTING_WAITING_LIMIT} 科上限。`);
    S.csl.push({ code, reserve: false, note: '' });
    if (alsoTrack && !S.tl.includes(code)) S.tl.push(code);
    save();
    return ok();
  }

  function addBatchToCsl(fd) {
    if (!isAddDropOpen()) return ok(msg('NON_OVERLAP_PERIOD', '目前非加退選期間。'));
    const tokens = String(fd.get('cslAddBatchTB') || '').trim().split(/[\s,，]+/).filter(Boolean);
    if (!tokens.length) return ok('請輸入完整科目代碼（九碼）。');
    const next = [];
    const seen = new Set();
    const skipped = [];
    const capacity = Math.max(0, SELECTING_WAITING_LIMIT - S.wl.length);
    tokens.forEach(code => {
      let reason = '';
      if (!/^\d{9}$/.test(code)) reason = '科號須為九碼數字';
      else if (!C(code)) reason = msg('COURSE_NOT_FOUND', '查無此科目代碼。');
      else if (seen.has(code)) reason = '重複科號';
      else if (isSelected(code)) reason = '已選上';
      else if (C(code).ended) reason = '課程已結束';
      else if (S.wl.some(x => x.code === code)) reason = '已在遞補清單';
      else if (next.length >= capacity) reason = `遞補科目＋登記科目合計已達 ${SELECTING_WAITING_LIMIT} 科上限`;
      seen.add(code);
      if (reason) skipped.push(`${code}（${reason}）`);
      else next.push({ code, reserve: false, note: '' });
    });
    S.csl = next;
    save();
    return ok(`已取代登記清單：匯入 ${next.length} 門，略過 ${skipped.length} 筆；遞補清單 ${S.wl.length} 門。` +
      (skipped.length ? `\n略過：${skipped.join('、')}` : ''));
  }

  function saveCsl(fd) {
    if (!isAddDropOpen()) return ok(msg('NON_OVERLAP_PERIOD', '目前非雙系統併行期間。'));
    if (!isCurrentSnapshot('csl', fd)) return staleListResult();
    const del = new Set(fd.getAll('cslDelCB').map(String));
    const reserves = new Set(fd.getAll('cslReserveCB').map(String));
    // 欄位尾碼對應拖曳前的 data-id，欄位值才是新的志願序；刪除前先建立對照。
    S.csl = S.csl.map((item, i) => {
      const value = String(fd.get('cslSeqDDL' + (i + 1)) || '').trim();
      const rank = /^\d+$/.test(value) ? Number(value) : 0;
      return { item, rank: rank >= 1 && rank <= S.csl.length ? rank : i + 1, index: i };
    }).filter(({ item }) => !del.has(item.code))
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map(({ item }) => ({ ...item, reserve: reserves.has(item.code) }));
    save();
    return ok();
  }

  function saveWl(fd) {
    if (!isCurrentSnapshot('wl', fd)) return staleListResult();
    if (!isAddDropOpen()) return ok(msg('NON_OVERLAP_PERIOD', '目前非加退選期間。'));
    const del = fd.getAll('wlDelCB').map(String);
    const reserves = new Set(fd.getAll('wlReserveCB').map(String));
    S.wl = S.wl.filter(item => !del.includes(item.code));
    S.wl.forEach(item => { item.reserve = reserves.has(item.code); });
    save();
    return ok();
  }

  function addToTl(fd) {
    const code = String(fd.get('tlAddTB') || '').trim();
    if (!C(code)) return ok(`${code} --> ${msg('COURSE_NOT_FOUND', '查無此科目代碼。')}`);
    if (!S.tl.includes(code)) { S.tl.push(code); save(); }
    return ok();
  }

  function saveTl(fd) {
    const del = fd.getAll('tlDelCB').map(String);
    S.tl = S.tl.filter(c => !del.includes(c));
    save();
    return ok();
  }

  function addToList(kind, fd) {
    if (!isRegOpen()) return ok(msg('NON_REGISTER_PERIOD', '目前非加簽暨退課登記期間。')); // [推測]
    const code = String(fd.get(kind + 'AddTB') || '').trim();
    const reason = String(fd.get(kind + 'AddReasonTB') || '');
    if (!isValidReason(reason)) return ok(msg('REASON_INVALID_CHARS', '理由僅限中英數及標點符號，請移除特殊符號或表情符號後再試。'));
    const c = C(code);
    const inList = S[kind].some(r => r.code === code);
    // 以下各錯誤訊息的文字為 [推測]；擋下的條件依 [說明]
    if (kind === 'cal') {
      if (!c) return ok(`${code} --> ${msg('COURSE_NOT_FOUND', '查無此科目代碼。')}`);
      if (completedInStage(code)) return ok(`${label(code)} --> ${msg('COMPLETED_NO_REAPPLY_ADD', '本階段已完成加簽或退課異動之科目，無法再次申請加簽。')}`);
      if (isSelected(code)) return ok(`${label(code)} --> ${msg('ALREADY_SELECTED', '此科目已在您的選課清單中。')}`);
      if (inList) return ok(`${label(code)} --> ${msg('ALREADY_IN_CAL', '此科目已在您的加簽清單中。')}`);
      const rErr = rigidError(code);
      if (rErr) return ok(`${label(code)} --> ${rErr}`);
      if (S.cal.length >= REGISTER_LIMIT) return ok(`${label(code)} --> 加簽登記已達 ${REGISTER_LIMIT} 門上限。`);
      const same = S.cal.filter(r => r.code.slice(0, 6) === code.slice(0, 6) || C(r.code).name === c.name || (code.startsWith('002') && r.code.startsWith('002')) || (isDefense(code) && isDefense(r.code))).length;
      if (same >= SAME_COURSE_LIMIT) return ok(`${label(code)} --> 相同名稱科目（含體育必修、全民國防）登記已達 ${SAME_COURSE_LIMIT} 門上限。`);
    } else {
      if (completedInStage(code)) return ok(`${c ? label(code) : code} --> ${msg('COMPLETED_NO_REAPPLY_DROP', '本階段已完成加簽或退課異動之科目，無法再次申請退課。')}`);
      if (!c || !isSelected(code)) return ok(`${code} --> ${msg('NOT_IN_SELECTED', '此科目不在您的選課清單中，無法登記退課。')}`);
      if (inList) return ok(`${label(code)} --> ${msg('ALREADY_IN_CDL', '此科目已在您的退課清單中。')}`);
    }
    S[kind].push({
      code, reason, time: now(),
      channel: kind === 'cal' ? '網頁登記加簽' : '網頁登記退課',
      note: kind === 'cal' ? addNote(code) : dropNote(code),
      result: '', confirm: '',
    });
    save();
    return ok(); // 登記成功時只更新清單，請同學看備註欄 [說明]
  }

  function saveList(kind, fd) {
    if (!isRegOpen()) return ok(msg('NON_REGISTER_PERIOD', '目前非加簽暨退課登記期間。'));
    const del = fd.getAll(kind + 'DelCB').map(String);
    if (del.length) {
      S[kind].filter(r => del.includes(r.code)).forEach(r => addLog(kind === 'cal' ? '加簽' : '退課', r.code, r.channel, '學生端刪除申請'));
      S[kind] = S[kind].filter(r => !del.includes(r.code));
      save();
    }
    return ok();
  }

  // 模擬下午 5:00 加退選遞補分發 [說明四-5]
  function runAllocation() {
    load();
    if (!isAddDropOpen()) return { summary: msg('NON_OVERLAP_PERIOD', '目前非雙系統併行期間。'), enrolled: [], blocked: [] };
    const queue = [
      ...S.csl.map(item => ({ ...item, from: 'csl' })),
      ...S.wl.map(item => ({ ...item, from: 'wl' })),
    ];
    if (!queue.length) return { summary: '目前「登記清單」與「遞補清單」皆無待分發科目。', enrolled: [], blocked: [] };

    const allocatedThisRound = new Set();
    const nextCsl = [];
    const nextWl = [];
    const enrolled = [];
    const blocked = [];

    queue.forEach(item => {
      if (isSelected(item.code)) return;
      if (S.fullCourses.includes(item.code)) {
        addFdl(item.code, item.from === 'wl' ? '遞補清單' : '登記清單', '系統處理', '課程人數已額滿，未分發上');
        nextWl.push({ code: item.code, reserve: Boolean(item.reserve), note: '課程人數已額滿，留待下梯次遞補' });
        blocked.push(label(item.code) + '（課程人數已額滿）');
        return;
      }
      const hits = clashesWithSelectedAll(item.code);
      const allocatedHit = hits.find(s => allocatedThisRound.has(s.code));
      if (allocatedHit) {
        const reason = msg('ALLOCATION_ROUND_CLASH', '與本梯次已分發選上的較高順位科目衝堂，留待下梯次遞補。');
        addFdl(item.code, item.from === 'wl' ? '遞補清單' : '登記清單', '系統處理', `${reason}（${allocatedHit.code}）`);
        nextWl.push({ code: item.code, reserve: Boolean(item.reserve), note: reason });
        blocked.push(label(item.code) + '（與本梯次已選上科目衝堂）');
        return;
      }
      const reservedHit = hits.find(s => s.reserve !== false);
      if (reservedHit) {
        addFdl(item.code, item.from === 'wl' ? '遞補清單' : '登記清單', '系統處理', `衝堂（已選科目 ${reservedHit.code} ${C(reservedHit.code)?.name || ''} 設為優先保留），未分發上`);
        nextWl.push({ code: item.code, reserve: Boolean(item.reserve), note: '與已保留科目衝堂，留待下梯次遞補' });
        blocked.push(label(item.code) + '（因原課設為優先保留）');
        return;
      }
      const bumpedCredits = hits.reduce((sum, s) => sum + credit(s.code), 0);
      if (totalCredits() - bumpedCredits + credit(item.code) > CREDIT_MAX) {
        addFdl(item.code, item.from === 'wl' ? '遞補清單' : '登記清單', '系統處理', '超過學分上限，未分發上');
        nextWl.push({ code: item.code, reserve: Boolean(item.reserve), note: '超過學分上限，留待下梯次遞補' });
        blocked.push(label(item.code) + '（超過學分上限）');
        return;
      }

      // 分發成功：檢查並自動移除加簽清單與衝堂舊課之退課清單
      let removedCal = false;
      const calIdx = S.cal.findIndex(r => r.code === item.code);
      if (calIdx >= 0) {
        if (isLimited(item.code)) leaveQueue(S.cal[calIdx]);
        addLog('加簽', item.code, S.cal[calIdx].channel, T.OVERLAP_AUTO_REMOVED);
        S.cal.splice(calIdx, 1);
        removedCal = true;
      }
      let anyRemovedCdl = false;
      const hitCodes = new Set(hits.map(s => s.code));
      hits.forEach(old => {
        const cdlIdx = S.cdl.findIndex(r => r.code === old.code);
        let removedThisCdl = false;
        if (cdlIdx >= 0) {
          addLog('退課', old.code, S.cdl[cdlIdx].channel, T.OVERLAP_AUTO_REMOVED);
          S.cdl.splice(cdlIdx, 1);
          removedThisCdl = true;
          anyRemovedCdl = true;
        }
        const how = `${item.code}${C(item.code)?.name || ''} 擠退；遞補分發` + (removedThisCdl ? `；${T.OVERLAP_AUTO_REMOVED}` : '');
        addFdl(old.code, old.channel, '系統處理', how);
      });
      S.selected = S.selected.filter(s => !hitCodes.has(s.code));
      hits.forEach(old => { if (isLimited(old.code)) setSeatCount(old.code, seatCount(old.code) + 1); });
      if (isLimited(item.code)) setSeatCount(item.code, seatCount(item.code) - 1);
      S.selected.push({
        code: item.code,
        channel: '遞補分發',
        room: '',
        reserve: Boolean(item.reserve),
        note: (removedCal || anyRemovedCdl) ? T.OVERLAP_AUTO_REMOVED : '',
      });
      allocatedThisRound.add(item.code);
      enrolled.push(label(item.code));
    });

    S.csl = nextCsl;
    S.wl = nextWl;
    S.allocationRan = true;
    const retried = retryAutoAdds();
    save();
    emitAutoRetried(retried);

    const lines = ['【下午 5:00 遞補分發模擬完成】'];
    if (enrolled.length) lines.push(`✅ 分發選上：${enrolled.join('、')}`);
    if (blocked.length) lines.push(`⏳ 未分發上（已移入遞補清單）：${blocked.join('、')}`);
    lines.push('請切換查看「選課清單」「落退選清單」「加簽清單」「退課清單」與「加簽暨退課異動紀錄」。');
    return { summary: lines.join('\n'), enrolled, blocked };
  }

  // 「確認」前的衝堂預查，學校程式會把結果組成確認視窗 [程式]；欄位文字依截圖 [說明]
  function pendingConflicts(body) {
    const code = body.colSub;
    const conflicts = S.cal
      .filter(r => r.code !== code && r.result === T.AGREE && r.confirm === 'pending' && clash(code, r.code))
      .map(r => {
        const types = clash(code, r.code).replace('科目衝堂', T.PENDING_CONFLICT_SUBJECT_REASON);
        return { courseKey: r.code, courseName: C(r.code).name, courseTime: C(r.code).time, status: '已核定，待學生確認', reason: types };
      });
    return { success: true, hasConflict: conflicts.length > 0, conflicts };
  }

  // 加入選課清單前的檢核：衝堂、學分上限、加簽科目數上限 [說明]
  function enrollCheck(code) {
    if (S.addDone >= activeLimit()) return 'over';
    if (clashWithSelected(code)) return 'clash';
    if (totalCredits() + credit(code) > CREDIT_MAX) return 'credit';
    return null;
  }
  function enroll(code) {
    S.selected.push({ code, channel: '線上加簽', room: '', reserve: true, note: '' });
    S.addDone++;
  }

  function confirmAdd(body) {
    if (S.stage !== 'confirm') return ok(msg('NON_CONFIRM_PERIOD', '目前非學生確認期間。'));
    const r = S.cal.find(x => x.code === body.colSub && x.result === T.AGREE && x.confirm === 'pending');
    if (!r) return ok();
    const err = enrollCheck(r.code);
    // 確認失敗時狀態不變，仍可再按「確認」[說明]；衝堂訊息原文取自截圖，其餘兩則 [推測]
    if (err === 'clash') return ok(`${label(r.code)} --> ${T.CONFIRM_CLASH_ALERT}`);
    if (err === 'credit') return ok(`${label(r.code)} --> ${msg('CONFIRM_CREDIT_ALERT', '加簽後將超過學分上限，請先退選其他科目再重新按下確認')}`);
    if (err === 'over') return ok(`${label(r.code)} --> ${msg('CONFIRM_LIMIT_ALERT', '加簽科目數已達上限。')}`);
    if (isLimited(r.code) && (seatCount(r.code) === 0 || queueFor(r.code).length)) return ok(T.WAIT_FULL);
    if (isLimited(r.code)) setSeatCount(r.code, seatCount(r.code) - 1);
    enroll(r.code);
    r.confirm = T.ADD_OK;
    const retried = retryAutoAdds();
    save();
    emitAutoRetried(retried);
    return ok(`${label(r.code)} --> ${T.ADD_OK}。`);
  }

  function emitAutoRetried(codes) {
    if (codes && codes.length && typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent('practice:autoretried', { detail: { codes } }));
    }
  }
  function drop(code, record) {
    const index = S.selected.findIndex(s => s.code === code);
    const waiting = new Map(S.cal.map(r => [r.code, { confirm: r.confirm, queueEnteredAt: r.queueEnteredAt, queueOrder: r.queueOrder }]));
    const before = record && index >= 0 ? {
      course: { ...S.selected[index] }, index, credits: totalCredits(),
      selectedCodes: S.selected.map(s => s.code), autoAdds: [], limitedBefore: limitedState(),
    } : null;
    S.selected = S.selected.filter(s => s.code !== code);
    if (index >= 0 && isLimited(code)) setSeatCount(code, seatCount(code) + 1);
    S.dropDone++;
    const retried = retryAutoAdds();
    if (before) {
      before.autoAdds = retried.map(code => ({
        code, ...waiting.get(code), reviewVersion: S.cal.find(r => r.code === code).reviewVersion || 0,
        selected: { ...S.selected.find(s => s.code === code) },
      }));
      before.limitedAfter = limitedState();
      record.undoDrop = before;
    }
    return retried;
  }
  // 手冊三：核定時可排隊者依核定時間；衝堂／學分排除後才進入遞補序。
  // 同一時間以本機操作序穩定排序是練習假設，正式平手規則待學校確認。
  function limitedState() {
    return JSON.parse(JSON.stringify({ seatAvailability: S.seatAvailability, seatQueues: S.seatQueues, fullCourses: S.fullCourses, demoEnrollments: S.demoEnrollments }));
  }
  const seatCapacity = code => /^\d+$/.test(String(C(code)?.limit || '')) && Number(C(code).limit) > 0 ? Number(C(code).limit) : 1;
  const seatCount = code => S.seatAvailability[code] ?? (S.fullCourses.includes(code) ? 0 : 1);
  function setSeatCount(code, count) {
    count = Math.max(0, Math.min(count, seatCapacity(code) - Number(isSelected(code)) - (S.demoEnrollments[code] || 0)));
    S.seatAvailability[code] = count;
    S.fullCourses = S.fullCourses.filter(x => x !== code);
    if (count === 0) S.fullCourses.push(code);
  }
  const queueFor = code => S.seatQueues[code] || (S.seatQueues[code] = []);
  function leaveQueue(r) {
    if (S.seatQueues[r.code]) S.seatQueues[r.code] = S.seatQueues[r.code].filter(x => x.id !== 'self');
    delete r.queueEnteredAt;
    delete r.queueOrder;
  }
  function joinQueue(r, enteredAt = Date.now()) {
    const queue = queueFor(r.code);
    if (!queue.some(x => x.id === 'self')) {
      const item = { id: 'self', enteredAt, order: ++S.queueSequence };
      queue.push(item);
      r.queueEnteredAt = item.enteredAt;
      r.queueOrder = item.order;
      // 舊版資料沒有核定時間；保留未知，不以現在時間冒充核定時間。
    }
    queue.sort((a, b) => a.enteredAt - b.enteredAt || a.order - b.order);
  }
  function drainQueue(code) {
    const succeeded = [];
    const queue = queueFor(code);
    while (seatCount(code) > 0 && queue.length) {
      const head = queue.shift();
      if (head.id !== 'self') {
        setSeatCount(code, seatCount(code) - 1);
        S.demoEnrollments[code] = (S.demoEnrollments[code] || 0) + 1;
        continue;
      }
      const r = S.cal.find(x => x.code === code && x.result === T.AGREE && x.confirm === T.WAIT_FULL);
      if (!r) continue;
      const err = enrollCheck(code);
      if (err) {
        r.confirm = err === 'over' ? T.ADD_OVER : err === 'clash' ? T.WAIT_CLASH : T.WAIT_CREDIT;
        delete r.queueEnteredAt;
        delete r.queueOrder;
        continue;
      }
      setSeatCount(code, seatCount(code) - 1);
      enroll(code);
      r.confirm = T.ADD_OK;
      succeeded.push(code);
    }
    return succeeded;
  }
  function retryAutoAdds() {
    const succeeded = [];
    S.cal.filter(r => r.result === T.AGREE && (r.confirm === T.WAIT_CLASH || r.confirm === T.WAIT_CREDIT || r.confirm === T.WAIT_FULL)).forEach(r => {
      const err = enrollCheck(r.code);
      if (err) {
        if (isLimited(r.code)) leaveQueue(r);
        r.confirm = err === 'over' ? T.ADD_OVER : err === 'clash' ? T.WAIT_CLASH : T.WAIT_CREDIT;
      } else if (isLimited(r.code)) {
        r.confirm = T.WAIT_FULL;
        joinQueue(r);
        succeeded.push(...drainQueue(r.code));
      } else {
        enroll(r.code);
        r.confirm = T.ADD_OK;
        succeeded.push(r.code);
      }
    });
    return succeeded;
  }
  function releaseSeat(code) {
    load();
    if (!C(code) || !isLimited(code)) return [];
    const background = seatCapacity(code) - Number(isSelected(code)) - (S.demoEnrollments[code] || 0) - seatCount(code);
    // 虛構背景名額用完時，可模擬已選上的示範候補者退課；不會退掉練習學生。
    if (background <= 0 && S.demoEnrollments[code]) S.demoEnrollments[code]--;
    setSeatCount(code, seatCount(code) + 1);
    // 先重檢資格，不能讓重新衝堂者佔用候補位置。
    const retried = retryAutoAdds();
    retried.push(...drainQueue(code));
    save();
    emitAutoRetried(retried);
    return retried;
  }
  function addDemoWaiter(code) {
    load();
    if (!C(code) || !isLimited(code)) return false;
    const order = ++S.queueSequence;
    queueFor(code).push({ id: 'demo-' + order, enteredAt: Date.now(), order });
    const retried = retryAutoAdds();
    retried.push(...drainQueue(code));
    save();
    emitAutoRetried(retried);
    return true;
  }
  function limitedQueueInfo(code) {
    load();
    const queue = S.seatQueues[code] || [];
    return { capacity: seatCapacity(code), available: seatCount(code), position: queue.findIndex(x => x.id === 'self') + 1, waiting: queue.length,
      demoEnrolled: S.demoEnrollments[code] || 0, entries: queue.map(x => ({ ...x })) };
  }

  function confirmDelete(body) {
    if (S.stage !== 'confirm') return ok(msg('NON_CONFIRM_PERIOD', '目前非學生確認期間。'));
    const r = S.cdl.find(x => x.code === body.colSub && x.result === T.AGREE && x.confirm === 'pending');
    if (!r) return ok();
    const retried = drop(r.code, r);
    r.confirm = T.DROP_OK;
    save();
    emitAutoRetried(retried);
    // 學校程式確認退課後只重新載入退課清單、選課清單、課表；
    // 練習版讓加簽清單下次點開時也重新載入，才看得到「自動重試」的結果
    if (typeof loadedViews !== 'undefined') loadedViews.cal = false;
    // 不論是否低於學分下限都會退課成功，並提醒 [說明]；彈窗原文依截圖為「退選成功。」
    return ok(`${label(r.code)} --> ${T.DROP_MODAL_OK}。\n${totalCredits() < CREDIT_MIN ? T.CREDIT_UNDER : T.CREDIT_OK}`);
  }

  // 真實檢核選課狀態（學分上下限、衝堂、學制額度、待處理與候補科目）
  function auditCoursesSelected() {
    const cr = totalCredits();
    const stu = activeStudent();
    const lim = activeLimit();
    const lines = [
      `【課程檢核結果】`,
      `學制系級：${stu.label}（${stu.dept}）`,
      `已選課程：${S.selected.length} 門，合計 ${cr} 學分（上限 ${CREDIT_MAX}／下限 ${CREDIT_MIN}）`,
      `加簽額度：已使用 ${S.addDone} / ${lim} 門（退課已異動 ${S.dropDone} 門，不佔加簽額度）`,
    ];
    if (cr < CREDIT_MIN) lines.push(`⚠ 目前學分低於下限 ${CREDIT_MIN} 學分！若結算時仍低於下限，本學期學分成績皆不採計。`);
    else if (cr > CREDIT_MAX) lines.push(`⚠ 目前學分超過上限 ${CREDIT_MAX} 學分！`);
    else lines.push(`✓ 學分數符合規定範圍（${CREDIT_MIN}–${CREDIT_MAX} 學分）。`);

    const clashes = [];
    for (let i = 0; i < S.selected.length; i++) {
      for (let j = i + 1; j < S.selected.length; j++) {
        const reason = clash(S.selected[i].code, S.selected[j].code);
        if (reason) clashes.push(`${S.selected[i].code} ↔ ${S.selected[j].code}（${reason}）`);
      }
    }
    lines.push(clashes.length ? `⚠ 課表衝堂：${clashes.join('、')}` : '✓ 目前已選課表無衝堂。');

    const pendingAdd = S.cal.filter(r => r.result === T.AGREE && r.confirm === 'pending').length;
    const waitingAdd = S.cal.filter(r => r.confirm === T.WAIT_CLASH || r.confirm === T.WAIT_CREDIT || r.confirm === T.WAIT_FULL).length;
    const pendingDrop = S.cdl.filter(r => r.result === T.AGREE && r.confirm === 'pending').length;
    if (pendingAdd || waitingAdd || pendingDrop) {
      lines.push(`待辦摘要：待確認加簽 ${pendingAdd} 門、候補／待重試加簽 ${waitingAdd} 門、待確認退課 ${pendingDrop} 門。`);
    }
    return ok(lines.join('\n'));
  }

  // ---------------- 請求對應表 ----------------
  const ROUTES = {
    getCourseRole: () => ({ success: true, courseSelect: STAGES[S.stage].code, role: 'Student' }),
    getStuNum: () => ({ success: true, stuNum: activeStudent().id }),
    getWaitingListCount: () => ({ success: true, total: S.wl.length }),
    getRegisterListCount: () => ({ success: true, total: S.csl.length }),
    LogoutOldUser: () => ({ success: true }),
    checkCoursesSelected: auditCoursesSelected,
    confirmCourseSelected,
    _CoursesSelected: csView,
    saveCoursesSelected,
    _CourseSelectingList: cslView,
    addCourseSelectingList: addToCsl,
    addBatchCourseSelectingList: addBatchToCsl,
    saveCourseSelectingList: saveCsl,
    _WaitingList: wlView,
    saveWaitingList: saveWl,
    _TrackingList: tlView,
    addTrackingList: addToTl,
    saveTrackingList: saveTl,
    _FailingDroppingList: fdlView,
    _StuTimeList: stlView,
    _CourseAddingList: calView,
    _CourseDeletingList: cdlView,
    _CourseAddDropChangeLog: calcView,
    addCourseAddingList: (fd) => addToList('cal', fd),
    saveCourseAddingList: (fd) => saveList('cal', fd),
    checkPendingCourseConflict: pendingConflicts,
    confirmCourseAdd: confirmAdd,
    addCourseDeletingList: (fd) => addToList('cdl', fd),
    saveCourseDeletingList: (fd) => saveList('cdl', fd),
    confirmCourseDelete: confirmDelete,
  };

  const realFetch = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    const name = String(url).split('?')[0].split('/').pop();
    const handler = ROUTES[name];
    if (!handler) {
      if (/\/Main\/|^[A-Za-z_]+$/.test(String(url))) return Promise.resolve(new Response(JSON.stringify(ok()), { headers: { 'Content-Type': 'application/json' } }));
      return realFetch(url, opts);
    }
    let body = opts && opts.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { /* ignore */ } }
    return new Promise(resolve => setTimeout(resolve, 250)).then(() => {
      load();
      const res = handler(body || new FormData());
      return typeof res === 'string'
        ? new Response(res, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
        : new Response(JSON.stringify(res), { headers: { 'Content-Type': 'application/json' } });
    });
  };

  // 保持登入用的 Heartbeat，練習版不需要
  const realSend = XMLHttpRequest.prototype.send, realOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) { this._practiceSkip = /Heartbeat/.test(u); return realOpen.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () { if (!this._practiceSkip) return realSend.apply(this, arguments); };

  // ---------------- 教師端（示意頁）使用 ----------------
  function previewApproveOutcome(kind, code) {
    load();
    const c = C(code);
    if (!c) return '';
    if (kind === 'cdl') {
      return c.dropConfirm === '核定即退課'
        ? '同意將立即退選（無法撤回）'
        : '同意後待第 3 階段學生確認';
    }
    if (c.addConfirm !== '核定即加簽') return '同意後待第 3 階段學生確認';
    const err = enrollCheck(code);
    if (err === 'over') return '同意將超過加簽額度上限';
    if (err === 'clash') return '同意將因衝堂進入待完成重試';
    if (err === 'credit') return '同意將因超學分進入待完成重試';
    if (isLimited(code) && (seatCount(code) === 0 || (S.seatQueues[code] || []).length)) return '同意將因額滿或前方有候補者進入候補中';
    return '同意將直接加入選課清單';
  }

  function applyReview(kind, code, approve) {
    const r = S[kind].find(x => x.code === code && !x.result);
    if (!r) return { changed: false, retried: [] };
    const c = C(code);
    let retried = [];
    r.reviewVersion = (r.reviewVersion || 0) + 1;
    if (!approve) { r.result = T.DISAGREE; r.confirm = ''; return { changed: true, retried }; }
    r.result = T.AGREE;
    r.approvedAt = Date.now();
    if (kind === 'cal' && c.addConfirm === '核定即加簽') {
      const err = enrollCheck(code);
      if (!err) {
        if (isLimited(code)) { r.confirm = T.WAIT_FULL; joinQueue(r, r.approvedAt); retried = drainQueue(code); }
        else { enroll(code); r.confirm = T.ADD_OK; }
      } else {
        r.confirm = err === 'over' ? T.ADD_OVER : err === 'clash' ? T.WAIT_CLASH : T.WAIT_CREDIT;
      }
    } else if (kind === 'cdl' && c.dropConfirm === '核定即退課') {
      retried = drop(code, r); r.confirm = T.DROP_OK;
    } else {
      r.confirm = 'pending';
    }
    if (kind === 'cal') retried.push(...retryAutoAdds());
    return { changed: true, retried };
  }
  function review(kind, code, approve) {
    load();
    const res = applyReview(kind, code, approve);
    if (res.changed) {
      save();
      emitAutoRetried(res.retried);
    }
  }
  function reviewAll(kind, approve) {
    load();
    let changed = false;
    const retried = [];
    S[kind].filter(x => !x.result).forEach(x => {
      const res = applyReview(kind, x.code, approve);
      if (res.changed) {
        changed = true;
        retried.push(...res.retried);
      }
    });
    if (changed) {
      save();
      emitAutoRetried(retried);
    }
  }
  function planUndoReview(kind, code) {
    const r = (S[kind] || []).find(x => x.code === code && x.result);
    if (!r) return { allowed: false, message: '找不到可撤銷的審核紀錄。' };
    const plan = { allowed: true, record: r, autoAdds: [], message: '撤銷後會回到尚未審核。' };
    if (kind === 'cal' && r.confirm === T.ADD_OK && (!isSelected(code) || S.cdl.some(x => x.code === code))) {
      return { allowed: false, message: '這門加簽課程之後已有退課異動或申請，請先處理後續異動或重設練習。' };
    }
    if (kind !== 'cdl' || r.confirm !== T.DROP_OK) return plan;
    const undo = r.undoDrop;
    if (!undo) return { allowed: false, message: '這筆退課來自舊版紀錄，缺少完整還原資料。請重新載入情境包或重設練習後再演練。' };
    if (!undo.limitedBefore && (isLimited(code) || (undo.autoAdds || []).some(x => isLimited(x.code)))) return { allowed: false, message: msg('LEGACY_QUEUE_UNDO', '舊版退課缺少候補及名額還原資料，請重新載入情境包或重設練習。') };
    if (isSelected(code)) return { allowed: false, message: '原課已重新選上，無法再撤銷這筆退課。' };
    for (const added of undo.autoAdds) {
      const current = S.cal.find(x => x.code === added.code);
      const selected = S.selected.find(x => x.code === added.code);
      // 使用者已先撤銷相依的加簽審核，不必再次扣除或覆寫其結果。
      if (current && !selected && (!current.result || current.result === T.DISAGREE)) continue;
      if (!current || current.confirm !== T.ADD_OK || (current.reviewVersion || 0) !== added.reviewVersion || JSON.stringify(selected) !== JSON.stringify(added.selected)) {
        return { allowed: false, message: `${label(added.code)} 在退課後已有其他異動，無法安全回滾。請先重設練習或重新載入情境包。` };
      }
      plan.autoAdds.push(added);
    }
    if (undo.limitedAfter && JSON.stringify(limitedState()) !== JSON.stringify(undo.limitedAfter)) {
      // 允許先單獨撤銷相依加簽，但不得覆蓋其他候補者或釋出名額的後續操作。
      const expected = JSON.parse(JSON.stringify(undo.limitedAfter));
      for (const added of undo.autoAdds.filter(x => isLimited(x.code) && !plan.autoAdds.some(a => a.code === x.code))) {
        const n = (expected.seatAvailability[added.code] ?? (expected.fullCourses.includes(added.code) ? 0 : 1)) + 1;
        expected.seatAvailability[added.code] = n;
        expected.fullCourses = expected.fullCourses.filter(x => x !== added.code);
        expected.seatQueues[added.code] = (expected.seatQueues[added.code] || []).filter(x => x.id !== 'self');
      }
      if (JSON.stringify(limitedState()) !== JSON.stringify(expected)) return { allowed: false, message: msg('QUEUE_CHANGED_UNDO', '候補或名額已有後續異動，無法安全還原本次退課。請重新載入情境。') };
    }
    const rollingBack = new Set(plan.autoAdds.map(x => x.code));
    const remaining = S.selected.filter(x => !rollingBack.has(x.code));
    if (remaining.some(x => !undo.selectedCodes.includes(x.code) && clash(code, x.code))) {
      return { allowed: false, message: '還原原課會與後續選上的課程衝堂，無法撤銷。請先處理後續異動或重設練習。' };
    }
    const restoredCredits = remaining.reduce((sum, x) => sum + credit(x.code), 0) + credit(code);
    if (restoredCredits > Math.max(CREDIT_MAX, undo.credits)) {
      return { allowed: false, message: '還原原課會超過學分上限，無法撤銷。請先處理後續異動或重設練習。' };
    }
    plan.selected = remaining.slice();
    plan.selected.splice(Math.min(undo.index, plan.selected.length), 0, { ...undo.course });
    plan.message = `撤銷將還原 ${label(code)}` + (plan.autoAdds.length
      ? `，並回滾本次退課觸發的 ${plan.autoAdds.length} 門自動加簽。` : '。');
    return plan;
  }
  function previewUndoReview(kind, code) {
    load();
    const plan = planUndoReview(kind, code);
    return { allowed: plan.allowed, message: plan.message };
  }
  function undoReview(kind, code) {
    load();
    const plan = planUndoReview(kind, code);
    if (!plan.allowed) return false;
    const r = plan.record;
    if (kind === 'cal' && r.confirm === T.ADD_OK) {
      S.selected = S.selected.filter(s => s.code !== code);
      S.addDone = Math.max(0, S.addDone - 1);
      if (isLimited(code)) setSeatCount(code, seatCount(code) + 1);
    } else if (kind === 'cdl' && r.confirm === T.DROP_OK) {
      S.selected = plan.selected;
      plan.autoAdds.forEach(added => {
        const current = S.cal.find(x => x.code === added.code);
        current.confirm = added.confirm;
        for (const field of ['queueEnteredAt', 'queueOrder']) {
          if (added[field] === undefined) delete current[field]; else current[field] = added[field];
        }
      });
      if (r.undoDrop.limitedBefore) {
        const restored = r.undoDrop.limitedBefore;
        Object.assign(S, JSON.parse(JSON.stringify(restored)));
        // 已先撤銷的相依加簽不得回到候補隊列。
        for (const added of r.undoDrop.autoAdds.filter(x => !plan.autoAdds.some(a => a.code === x.code))) {
          if (isLimited(added.code)) S.seatQueues[added.code] = (S.seatQueues[added.code] || []).filter(x => x.id !== 'self');
        }
      }
      S.addDone = Math.max(0, S.addDone - plan.autoAdds.length);
      S.dropDone = Math.max(0, S.dropDone - 1);
    }
    if (kind === 'cal') { leaveQueue(r); delete r.approvedAt; }
    delete r.undoDrop;
    r.reviewVersion = (r.reviewVersion || 0) + 1;
    r.result = '';
    r.confirm = '';
    save();
    return true;
  }

  // ---------------- 一鍵情境包（5 大實戰 Preset） ----------------
  const PRESET_IDS = ['swap-retry', 'credit-cap-retry', 'double-loss-trap', 'quota-and-under-credit', 'overlap-swap-ready'];
  function makeEntry(kind, code, reason, result, confirm) {
    return {
      code,
      reason,
      time: now(),
      channel: kind === 'cal' ? '網頁登記加簽' : '網頁登記退課',
      note: kind === 'cal' ? addNote(code) : dropNote(code),
      result: result || '',
      confirm: confirm || '',
    };
  }
  function loadPreset(presetId) {
    if (!PRESET_IDS.includes(presetId)) return false;
    load();
    const initialSelected = S.initialSelected;
    S = fresh();
    S.initialSelected = initialSelected;
    if (presetId === 'swap-retry') {
      S.stage = 'confirm';
      S.cal.push(makeEntry('cal', '101067011', '換班改選陳英傑老師', T.AGREE, T.WAIT_CLASH));
      S.cdl.push(makeEntry('cdl', '101067021', '換班退掉原班級', T.AGREE, 'pending'));
    } else if (presetId === 'credit-cap-retry') {
      S.stage = 'confirm';
      S.selected.push({ code: '000604031', channel: '初選分發', room: '綜南270101', reserve: true, note: '' });
      S.selected.push({ code: '206057001', channel: '初選分發', room: '綜南270312', reserve: true, note: '' });
      S.cal.push(makeEntry('cal', '000219022', '超學分自動重試演練', T.AGREE, T.WAIT_CREDIT));
      S.cdl.push(makeEntry('cdl', '101066001', '騰出學分空間', T.AGREE, 'pending'));
    } else if (presetId === 'double-loss-trap') {
      S.stage = 'review';
      S.cal.push(makeEntry('cal', '301040001', '想改選同時段國際經貿法', '', ''));
      S.cdl.push(makeEntry('cdl', '206050002', '退掉行政學（核定即退課高風險）', '', ''));
    } else if (presetId === 'quota-and-under-credit') {
      S.stage = 'confirm';
      S.selected = [
        { code: '206050002', channel: '必修灌檔', room: '綜南270311', reserve: true, note: '' },
        { code: '206079001', channel: '必修灌檔', room: '綜南270312', reserve: true, note: '' },
        { code: '101067021', channel: '初選分發', room: '研究250202', reserve: true, note: '' },
        { code: '101066001', channel: '初選分發', room: '研究250205', reserve: true, note: '' },
      ];
      S.addDone = 6;
      S.cal.push(makeEntry('cal', '206057001', '測試加簽額度上限', T.AGREE, 'pending'));
      S.cdl.push(makeEntry('cdl', '101066001', '測試低於學分下限警告', T.AGREE, 'pending'));
    } else if (presetId === 'overlap-swap-ready') {
      S.stage = 'overlap';
      const oldCourse = S.selected.find(s => s.code === '101067021');
      if (oldCourse) oldCourse.reserve = false;
      S.csl.push({ code: '101067011', reserve: false, note: '已取消原課保留，可立即模擬分發' });
      S.tl.push('101067011');
      S.cal.push(makeEntry('cal', '101067011', '雙系統併行備案', '', ''));
      S.cdl.push(makeEntry('cdl', '101067021', '雙系統併行退舊班', '', ''));
    }
    save();
    return true;
  }

  function setStage(stage) {
    if (!STAGES[stage]) return;
    load();
    S.stage = stage;
    if (stage === 'adddrop' && !S.initialFailuresImported) {
      const codes = CFG.demoInitialFailedCodes || [];
      codes.filter(code => C(code) && !C(code).ended && !isSelected(code) && !S.csl.some(x => x.code === code) && !S.wl.some(x => x.code === code)).forEach(code => {
        if (S.csl.length + S.wl.length < SELECTING_WAITING_LIMIT) S.wl.push({ code, reserve: false, note: '示範初選落選，自動帶入遞補' });
      });
      S.initialFailuresImported = true;
    }
    save();
  }
  function setLevel(level) {
    if (level !== 'undergrad' && level !== 'grad') return;
    load();
    S.level = level;
    save();
  }
  function toggleTimetablePreview(enabled) {
    load();
    S.timetablePreview = Boolean(enabled);
    save();
    return S.timetablePreview;
  }
  function previewInitialSchedule(text) {
    const codes = [...new Set(String(text || '').trim().split(/[\s,，]+/).filter(Boolean))];
    const errors = [];
    if (!codes.length) errors.push('請輸入至少一門課程的九碼科號。');
    codes.forEach(code => {
      if (!/^\d{9}$/.test(code)) errors.push(`${code}：科號須為九碼數字。`);
      else if (!C(code)) errors.push(`${code}：查無此課，請先從課程查詢頁確認科號。`);
      else if (C(code).ended) errors.push(`${code}：課程已結束。`);
    });
    if (errors.length) return { success: false, errors };
    const credits = codes.reduce((sum, code) => sum + credit(code), 0);
    const conflicts = [];
    codes.forEach((code, i) => codes.slice(i + 1).forEach(other => {
      const reason = clash(code, other);
      if (reason) conflicts.push(`${label(code)}／${label(other)}：${reason}`);
    }));
    const warnings = [];
    if (credits < CREDIT_MIN) warnings.push(msg('CREDIT_UNDER_INVALID', '低於學分下限，本學期修課之學分成績皆不採計。'));
    if (credits > CREDIT_MAX) warnings.push(`超過 ${CREDIT_MAX} 學分上限，請在演練時調整。`);
    return { success: true, codes, credits, conflicts, warnings };
  }
  function importInitialSchedule(text) {
    const result = previewInitialSchedule(text);
    if (!result.success) return result;
    load();
    const level = S.level;
    S = fresh();
    S.level = level;
    S.initialSelected = result.codes.map(code => ({ code, channel: '自訂初始課表', room: '', reserve: true, note: '' }));
    S.selected = S.initialSelected.map(s => ({ ...s }));
    save();
    return result;
  }
  function resetAll(useDefault = false) {
    load();
    const initialSelected = useDefault ? null : S.initialSelected;
    S = fresh();
    if (initialSelected) {
      S.initialSelected = initialSelected;
      S.selected = initialSelected.map(s => ({ ...s }));
    }
    save();
  }
  window.PracticeStore = {
    get: () => { load(); return S; },
    previewInitialSchedule,
    importInitialSchedule,
    restoreDefaultSchedule: () => resetAll(true),
    review,
    reviewAll,
    undoReview,
    previewApproveOutcome,
    previewUndoReview,
    loadPreset,
    toggleTimetablePreview,
    setStage,
    setLevel,
    activeLimit: () => { load(); return activeLimit(); },
    activeStudent: () => { load(); return activeStudent(); },
    releaseSeat,
    addDemoWaiter,
    limitedQueueInfo,
    importInitialFailures,
    isAddDropOpen: () => { load(); return isAddDropOpen(); },
    runAllocation,
    course: C,
    credit,
    totalCredits: () => { load(); return totalCredits(); },
    isLimited,
    slots,
    clash,
    STAGES,
    PRESET_IDS,
    reset: resetAll,
  };

  // ---------------- 練習版專用：切換階段、學制、課表預覽、情境包、釋出名額、分發、重設 ----------------
  window.practiceSetStage = function (stage) {
    setStage(stage);
    location.reload();
  };
  window.practiceSetLevel = function (level) {
    setLevel(level);
    location.reload();
  };
  window.practiceLoadPreset = function (presetId) {
    if (!loadPreset(presetId)) return;
    location.reload();
  };
  window.practiceToggleTimetablePreview = function (enabled) {
    toggleTimetablePreview(enabled);
    const stlDiv = document.getElementById('stlDiv');
    if (stlDiv) stlDiv.innerHTML = stlView();
  };
  window.practiceImportInitialFailures = function () {
    const input = document.getElementById('practiceInitialFailuresTB');
    if (!input || !confirm('要以輸入科號取代目前遞補清單嗎？')) return;
    const result = importInitialFailures(input.value);
    alert(result.message);
    if (result.success) location.reload();
  };
  window.practiceAddDemoWaiter = function (code) {
    addDemoWaiter(code);
    if (typeof loadPartialViews === 'function') loadPartialViews(['cal'], () => {});
  };
  window.practiceReleaseSeat = function (code) {
    releaseSeat(code);
    if (typeof loadPartialViews === 'function') {
      loadPartialViews(['cal', 'cs', 'stl'], () => {});
    } else {
      location.reload();
    }
  };
  window.practiceRunAllocation = function () {
    const res = runAllocation();
    if (typeof updateAndShowModal === 'function') {
      updateAndShowModal('confirmMsgModal', '遞補分發模擬結果', res.summary);
    } else {
      alert(res.summary);
    }
    if (typeof loadPartialViews === 'function') {
      loadPartialViews(['cs', 'wl', 'csl', 'fdl', 'cal', 'cdl', 'calc', 'stl'], () => {
        if (typeof loadRegisterListCount === 'function') loadRegisterListCount();
        if (typeof loadWaitingListCount === 'function') loadWaitingListCount();
      });
    } else {
      location.reload();
    }
  };
  window.practiceReset = function () {
    load();
    const start = S.initialSelected ? '自訂初始課表' : '網站預設課表';
    if (!confirm(`要清除所有練習紀錄，從${start}重新開始嗎？`)) return;
    resetAll();
    location.reload();
  };

  // 「衝堂科目檢視下載」：格式依截圖 [說明]
  window.practiceDownloadConflicts = function () {
    load();
    const bar = '='.repeat(60);
    const lines = ['加簽衝堂科目檢視', '學年學期：' + SEMESTER, '學號：' + activeStudent().id, '產生時間：' + now(), ''];
    let n = 0;
    S.cal.forEach(r => {
      const hits = S.selected.filter(s => clash(r.code, s.code));
      if (!hits.length) return;
      n++;
      lines.push(bar, `[${n}] 待加簽科目：${r.code} ${C(r.code).name}`, `    上課時間：${C(r.code).time}`, `    衝堂已選科目：${hits.length} 門`, '');
      hits.forEach((s, i) => {
        lines.push(
          `    (${i + 1}) ${s.code} ${C(s.code).name}`,
          `        上課時間：${C(s.code).time}`,
          `        衝堂類型：${clash(r.code, s.code)}`,
          `        重疊節次：${overlapSlots(r.code, s.code)}`,
          ''
        );
      });
    });
    if (!n) lines.push(bar, '加簽清單中沒有與選課清單衝堂的科目。');
    S.downloadedConflicts = true;
    save();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/plain' }));
    a.download = '加簽衝堂科目檢視.txt';
    a.click();
  };

  document.addEventListener('DOMContentLoaded', () => {
    load();
    const div = document.getElementById('csDiv');
    if (div) div.innerHTML = csView();
    const deptEl = document.getElementById('studentDeptDisplay');
    if (deptEl) deptEl.textContent = activeStudent().dept;
    document.querySelectorAll('[data-practice-stage]').forEach(b => {
      b.classList.toggle('active', b.dataset.practiceStage === S.stage);
    });
    document.querySelectorAll('[data-practice-level]').forEach(b => {
      b.classList.toggle('active', b.dataset.practiceLevel === S.level);
    });
  });
})();
