// 練習版的「假伺服器」。
// 頁面上的按鈕、檢查與訊息都是學校原本的程式（RegCourseMainScript.js 等，原封不動），
// 它們原本會把資料送到學校伺服器；這個檔案攔下那些請求，改用存在瀏覽器裡的練習資料回應。
// 所有資料只存在使用者自己的瀏覽器（localStorage），不會傳到任何地方。
//
// 規則、欄位、文字依據：
//   [程式] 學校選課系統原始程式（2026/12/18 測試站）
//   [說明] 教務處〈學生端_加退選_加簽暨退課操作說明〉2026.12.16 v1（含系統截圖）
//   [推測] 兩者都沒有寫到，由練習網站自訂
(function () {
  const CFG = (typeof window !== 'undefined' && window.SIMULATOR_CONFIG) || {};
  const STORE_KEY = CFG.storageKey || 'nccu-adddrop-practice-v3';

  // 三個階段 [說明]：登記（開學第4~7天）→ 教師／開課單位審核（第8~12天）→ 學生確認（第13~14天）
  // 對應學校程式裡的選課階段代碼 [程式]
  const STAGES = {
    register: { code: 'onlineadddropon', label: '登記' },
    review: { code: 'onlineadddropoff', label: '教師審核' },
    confirm: { code: 'onlineadddropcfm', label: '學生確認' },
  };

  const msg = (key, fallback) => (CFG.messages && CFG.messages[key] && CFG.messages[key].text) || fallback;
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
  };

  // ---------------- 資料 ----------------
  function fresh() {
    return {
      stage: 'register',
      selected: INITIAL_SELECTED.map(s => ({ ...s })),
      cal: [],
      cdl: [],
      log: [],
      addDone: 0,
      dropDone: 0,
      downloadedConflicts: false,
    };
  }
  let S;
  // 學生端與教師端可能同時開在不同分頁，每次動作前都重新讀一次最新資料
  function load() {
    try { S = JSON.parse(localStorage.getItem(STORE_KEY)) || fresh(); } catch (e) { S = fresh(); }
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
  const isSelected = code => S.selected.some(s => s.code === code);
  const totalCredits = () => S.selected.reduce((n, s) => n + credit(s.code), 0);
  const isLimited = CFG.isLimitedCourse || (code => code.startsWith('002') || code.startsWith('032002')); // 體育、大學英文 [說明]
  const isDefense = code => (CFG.isDefenseCourse ? CFG.isDefenseCourse(C(code)) : Boolean(C(code)?.name?.includes('全民國防')));

  function slots(time) {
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
    if (a === b) return null;
    const types = [];
    const sa = slots(C(a)?.time), sb = slots(C(b)?.time);
    if ([...sa].some(x => sb.has(x))) types.push('上課時間重疊');
    if (a.slice(0, 6) === b.slice(0, 6) || C(a)?.name === C(b)?.name) types.push('科目衝堂');
    else if (a.startsWith('002') && b.startsWith('002')) types.push('必修體育衝突');
    return types.length ? types.join('；') : null;
  }
  const clashWithSelected = code => S.selected.find(s => clash(code, s.code));
  // 計算兩門課重疊節次字串（如「三2,三3,三4」）；無時間重疊（如同名或體育衝突）回傳 '-'
  function overlapSlots(a, b) {
    const sa = slots(C(a)?.time), sb = slots(C(b)?.time);
    const hits = [...sa].filter(x => sb.has(x));
    return hits.length ? hits.join(',') : '-';
  }
  const completedInStage = code =>
    S.cal.some(r => r.code === code && r.confirm === T.ADD_OK) ||
    S.cdl.some(r => r.code === code && r.confirm === T.DROP_OK);

  // 異動紀錄：記錄從加簽／退課清單移除的申請 [說明]
  function addLog(kind, code, channel, how) {
    const c = C(code) || {};
    S.log.push({ time: now(), kind, code, name: c.name, channel, how });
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

  function csView() {
    const rows = S.selected.map((s, i) => {
      const c = C(s.code) || {}, n = i + 1;
      return `<tr>
        <td class="sort-index text-center" data-index="${n}">${n}</td>
        <td class="cell-s">${s.code}</td>
        <td>${esc(c.name)}</td>
        <td class="cell-s">${credit(s.code).toFixed(1)}</td>
        <td class="cell-s">${esc(c.teacher)}</td>
        <td>${esc(c.time)} / ${esc(s.room || '')}</td>
        <td class="cell-s">正常</td>
        <td>${esc(s.channel)}</td>
        <td class="text-center disabledCtrl"><input checked="checked" id="csReserveCB${n}" name="csReserveCB${n}" type="checkbox" value="true"><input name="csReserveCB${n}" type="hidden" value="false"></td>
        <td class="firstOffDisCtrl secondOffDisCtrl secondOffCfmDisCtrl printedAddDelDisCtrl printedWithdrawalDisCtrl"><input id="csDropCB${n}" name="csDropCB${n}" type="checkbox" value="true"><input name="csDropCB${n}" type="hidden" value="false"></td>
        <td class="firstOnDisCtrl firstOffDisCtrl secondOnDisCtrl secondOffDisCtrl secondOffCfmDisCtrl printedAddDelDisCtrl addDropOverlappingDisCtrl"></td>
        <td>${c.canDrop === false ? esc(T.NO_DROP_CS_NOTE) : ''}</td>
      </tr>`;
    }).join('');
    return `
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

  function stlView() {
    const grid = {};
    S.selected.forEach(s => slots(C(s.code)?.time).forEach(k => { grid[k] = s; }));
    const body = PERIODS.map(([p, label]) => `<tr><td class="text-center align-middle">${label}</td>${DAYS.map(d => {
      const s = grid[d + p];
      return s ? `<td>${esc(C(s.code).name)} [${credit(s.code).toFixed(2)}] (${esc(s.room || '')})</td>` : '<td></td>';
    }).join('')}</tr>`).join('');
    return `
    <div class="table-responsive my-3">
      <table class="table table-bordered" style="table-layout: fixed;">
        <thead><tr class="text-center"><th></th>${DAYS.map(d => `<th>星期${d}</th>`).join('')}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
  }

  // 加簽清單／退課清單：欄位依操作說明截圖 [說明]
  // 登記階段有「刪除」欄；確認階段改為「教師核定結果」與「加簽確認／退課確認」欄
  function listTable(kind) {
    const isCal = kind === 'cal';
    const confirmStage = S.stage === 'confirm';
    const registerStage = S.stage === 'register';
    const rows = S[kind].map((r, i) => {
      const c = C(r.code) || {};
      let tail = '';
      if (confirmStage) {
        let action = r.confirm || '';
        if (r.result === T.AGREE && r.confirm === 'pending') {
          const name = esc(c.name).replace(/'/g, '');
          action = `<a href="javascript:void(0)" onclick="${isCal ? 'confirmCourseAdd' : 'confirmCourseDelete'}('${r.code}', '${name}')">確認</a>`;
        } else action = esc(action);
        tail = `<td class="text-nowrap">${esc(r.result || '')}</td><td style="min-width: 140px;">${action}</td>`;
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
      <span class="text-danger mx-2">異動額度上限 ${CHANGE_LIMIT}</span>
      <span class="text-primary mx-2">已異動科目數 ${S.addDone}</span>
    </div>
    <div class="text-end mx-lg-1 px-4">
      <button type="button" class="btn btn-outline-primary btn-sm" onclick="practiceDownloadConflicts()">衝堂科目檢視下載</button>
    </div>
    ${S.cal.length ? listTable('cal') : emptyBox('目前尚未有任何資料。')}`;
  }

  function cdlView() {
    const extra = S.stage === 'register' ? '' :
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

  function addToList(kind, fd) {
    if (S.stage !== 'register') return ok(msg('NON_REGISTER_PERIOD', '目前非加簽暨退課登記期間。')); // [推測]
    const code = String(fd.get(kind + 'AddTB') || '').trim();
    const reason = String(fd.get(kind + 'AddReasonTB') || '');
    const c = C(code);
    const inList = S[kind].some(r => r.code === code);
    // 以下各錯誤訊息的文字為 [推測]；擋下的條件依 [說明]
    if (kind === 'cal') {
      if (!c) return ok(`${code} --> ${msg('COURSE_NOT_FOUND', '查無此科目代碼。')}`);
      if (completedInStage(code)) return ok(`${label(code)} --> ${msg('COMPLETED_NO_REAPPLY_ADD', '本階段已完成加簽或退課異動之科目，無法再次申請加簽。')}`);
      if (isSelected(code)) return ok(`${label(code)} --> ${msg('ALREADY_SELECTED', '此科目已在您的選課清單中。')}`);
      if (inList) return ok(`${label(code)} --> ${msg('ALREADY_IN_CAL', '此科目已在您的加簽清單中。')}`);
      if (c.ended) return ok(`${label(code)} --> ${msg('COURSE_ENDED', '課程已結束，無法登記加簽。')}`);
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
    const del = fd.getAll(kind + 'DelCB').map(String);
    if (del.length) {
      S[kind].filter(r => del.includes(r.code)).forEach(r => addLog(kind === 'cal' ? '加簽' : '退課', r.code, r.channel, '學生端刪除申請'));
      S[kind] = S[kind].filter(r => !del.includes(r.code));
      save();
    }
    return ok();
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
    if (S.addDone >= CHANGE_LIMIT) return 'over';
    if (clashWithSelected(code)) return 'clash';
    if (totalCredits() + credit(code) > CREDIT_MAX) return 'credit';
    return null;
  }
  function enroll(code) {
    S.selected.push({ code, channel: '線上加簽', room: '' });
    S.addDone++;
  }

  function confirmAdd(body) {
    const r = S.cal.find(x => x.code === body.colSub && x.result === T.AGREE && x.confirm === 'pending');
    if (!r) return ok();
    const err = enrollCheck(r.code);
    // 確認失敗時狀態不變，仍可再按「確認」[說明]；衝堂訊息原文取自截圖，其餘兩則 [推測]
    if (err === 'clash') return ok(`${label(r.code)} --> ${T.CONFIRM_CLASH_ALERT}`);
    if (err === 'credit') return ok(`${label(r.code)} --> ${msg('CONFIRM_CREDIT_ALERT', '加簽後將超過學分上限，請先退選其他科目再重新按下確認')}`);
    if (err === 'over') return ok(`${label(r.code)} --> ${msg('CONFIRM_LIMIT_ALERT', '加簽科目數已達上限。')}`);
    enroll(r.code);
    r.confirm = T.ADD_OK;
    save();
    return ok(`${label(r.code)} --> ${T.ADD_OK}。`);
  }

  function emitAutoRetried(codes) {
    if (codes && codes.length && typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent('practice:autoretried', { detail: { codes } }));
    }
  }
  function drop(code) {
    S.selected = S.selected.filter(s => s.code !== code);
    S.dropDone++;
    return retryAutoAdds();
  }
  // 核定即加簽、但因衝堂或學分上限暫時無法加上的科目，退課成功後自動重試 [說明]
  function retryAutoAdds() {
    const succeeded = [];
    S.cal.filter(r => r.confirm === T.WAIT_CLASH || r.confirm === T.WAIT_CREDIT).forEach(r => {
      const err = enrollCheck(r.code);
      if (!err) { enroll(r.code); r.confirm = T.ADD_OK; succeeded.push(r.code); }
      else if (err === 'over') r.confirm = T.ADD_OVER;
      else r.confirm = err === 'clash' ? T.WAIT_CLASH : T.WAIT_CREDIT;
    });
    return succeeded;
  }

  function confirmDelete(body) {
    const r = S.cdl.find(x => x.code === body.colSub && x.result === T.AGREE && x.confirm === 'pending');
    if (!r) return ok();
    const retried = drop(r.code);
    r.confirm = T.DROP_OK;
    save();
    emitAutoRetried(retried);
    // 學校程式確認退課後只重新載入退課清單、選課清單、課表；
    // 練習版讓加簽清單下次點開時也重新載入，才看得到「自動重試」的結果
    if (typeof loadedViews !== 'undefined') loadedViews.cal = false;
    // 不論是否低於學分下限都會退課成功，並提醒 [說明]；彈窗原文依截圖為「退選成功。」
    return ok(`${label(r.code)} --> ${T.DROP_MODAL_OK}。\n${totalCredits() < CREDIT_MIN ? T.CREDIT_UNDER : T.CREDIT_OK}`);
  }

  // ---------------- 請求對應表 ----------------
  const ROUTES = {
    getCourseRole: () => ({ success: true, courseSelect: STAGES[S.stage].code, role: 'Student' }),
    getStuNum: () => ({ success: true, stuNum: STUDENT.id }),
    getWaitingListCount: () => ({ success: true, total: 0 }),
    getRegisterListCount: () => ({ success: true, total: 0 }),
    LogoutOldUser: () => ({ success: true }),
    checkCoursesSelected: () => ok(msg('CHECK_SELECTED_OK', '檢核完成。')), // [推測]
    _CoursesSelected: csView,
    _WaitingList: () => emptyBox('目前尚未有任何資料。'),
    _FailingDroppingList: () => emptyBox('目前尚未有任何資料。'),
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
      // 練習版沒有的功能（登記清單、追蹤清單等）一律回「成功、無訊息」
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
  // 教師核定：同意後依科目設定處理 [說明]
  //   核定即加簽：檢核學分、衝堂、加簽門數，無誤直接加入選課清單，否則顯示待完成或失敗
  //   核定即退課：立即退課
  //   學生確認：等學生在確認階段按「確認」
  function applyReview(kind, code, approve) {
    const r = S[kind].find(x => x.code === code && !x.result);
    if (!r) return { changed: false, retried: [] };
    const c = C(code);
    let retried = [];
    if (!approve) { r.result = T.DISAGREE; r.confirm = ''; return { changed: true, retried }; }
    r.result = T.AGREE;
    if (kind === 'cal' && c.addConfirm === '核定即加簽') {
      const err = enrollCheck(code);
      if (!err) { enroll(code); r.confirm = T.ADD_OK; }
      else r.confirm = err === 'over' ? T.ADD_OVER : err === 'clash' ? T.WAIT_CLASH : T.WAIT_CREDIT;
    } else if (kind === 'cdl' && c.dropConfirm === '核定即退課') {
      retried = drop(code); r.confirm = T.DROP_OK;
    } else {
      r.confirm = 'pending';
    }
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
  function setStage(stage) {
    if (!STAGES[stage]) return;
    load();
    S.stage = stage;
    save();
  }
  function resetAll() {
    localStorage.removeItem(STORE_KEY);
    load();
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent('practice:updated', { detail: S }));
    }
  }
  window.PracticeStore = {
    get: () => { load(); return S; },
    review,
    reviewAll,
    setStage,
    course: C,
    credit,
    totalCredits: () => { load(); return totalCredits(); },
    isLimited,
    slots,
    clash,
    STAGES,
    reset: resetAll,
  };

  // ---------------- 練習版專用：切換階段、重設 ----------------
  window.practiceSetStage = function (stage) {
    setStage(stage);
    location.reload();
  };
  window.practiceReset = function () {
    if (!confirm('要清除所有練習紀錄，從頭開始嗎？')) return;
    resetAll();
    location.reload();
  };

  // 「衝堂科目檢視下載」：格式依截圖 [說明]
  window.practiceDownloadConflicts = function () {
    load();
    const bar = '='.repeat(60);
    const lines = ['加簽衝堂科目檢視', '學年學期：' + SEMESTER, '學號：' + STUDENT.id, '產生時間：' + now(), ''];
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
    document.querySelectorAll('[data-practice-stage]').forEach(b => {
      b.classList.toggle('active', b.dataset.practiceStage === S.stage);
    });
  });
})();
