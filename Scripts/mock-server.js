// 練習版的「假伺服器」。
// 頁面上的按鈕、檢查與訊息都是學校原本的程式（RegCourseMainScript.js 等，原封不動），
// 它們原本會把資料送到學校伺服器；這個檔案攔下那些請求，改用存在瀏覽器裡的練習資料回應。
// 所有資料只存在使用者自己的瀏覽器（localStorage），不會傳到任何地方。
(function () {
  const STORE_KEY = 'nccu-adddrop-practice-v2';
  const STAGE = 'onlineadddropon'; // 線上加退選開放期間

  const ST = {
    PENDING: '待授課教師審核',
    NEED_CONFIRM: '需學生確認',
    REJECTED: '授課教師不同意',
    ADD_OK: '加簽成功',
    ADD_FAIL: '加簽失敗',
    DROP_OK: '退課成功',
  };
  const DONE = [ST.ADD_OK, ST.DROP_OK];

  // ---------------- 資料 ----------------
  function fresh() {
    return { selected: INITIAL_SELECTED.map(s => ({ ...s })), cal: [], cdl: [], log: [], changes: 0 };
  }
  let S;
  // 學生端與教師端可能同時開在不同分頁，每次動作前都重新讀一次最新資料
  function load() {
    try { S = JSON.parse(localStorage.getItem(STORE_KEY)) || fresh(); } catch (e) { S = fresh(); }
  }
  load();
  const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(S));

  const C = code => COURSE_CATALOG[code];
  const credit = code => CREDIT_OVERRIDE[code] ?? 3;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const now = () => {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  };
  const isSelected = code => S.selected.some(s => s.code === code);
  const totalCredits = () => S.selected.reduce((n, s) => n + credit(s.code), 0);

  function slots(time) {
    const out = new Set(); let day = null;
    for (const ch of time || '') {
      if (DAYS.includes(ch)) day = ch;
      else if (day && PERIODS.some(p => p[0] === ch)) out.add(day + ch);
    }
    return out;
  }
  // 衝堂規則取自正式系統「遞補衝堂時優先保留本課程（說明）」：
  // (1) 上課時間重複 (2) 科目代碼前六碼相同 (3) 體育必修（002）前三碼相同
  function clashReason(a, b) {
    if (a === b) return null;
    if (a.slice(0, 6) === b.slice(0, 6)) return '同一科目不同組衝堂';
    if (a.slice(0, 3) === '002' && b.slice(0, 3) === '002') return '同一科目不同組衝堂';
    const sa = slots(C(a)?.time), sb = slots(C(b)?.time);
    if ([...sa].some(x => sb.has(x))) return '時間衝堂';
    return null;
  }
  function addLog(kind, code, action, note) {
    const c = C(code) || {};
    S.log.push({ time: now(), kind, code, name: c.name, teacher: c.teacher, action, note: note || '' });
  }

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
        <td></td>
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

  function statusCell(r, kind) {
    const color = r.status === ST.PENDING ? 'text-secondary'
      : r.status === ST.NEED_CONFIRM ? 'text-primary'
      : DONE.includes(r.status) ? 'text-success' : 'text-danger';
    let html = `<span class="fw-bold ${color}">${esc(r.status)}</span>`;
    if (r.note) html += `<div class="small text-muted">${esc(r.note)}</div>`;
    if (r.status === ST.NEED_CONFIRM) {
      const name = esc(C(r.code).name).replace(/'/g, '');
      html += kind === 'cal'
        ? `<div class="mt-1"><button type="button" class="btn btn-sm btn-outline-primary" onclick="confirmCourseAdd('${r.code}', '${name}')">確認加簽</button></div>`
        : `<div class="mt-1"><button type="button" class="btn btn-sm btn-outline-danger" onclick="confirmCourseDelete('${r.code}', '${name}')">確認退課</button></div>`;
    }
    return html;
  }

  function listTable(kind) {
    const list = S[kind];
    const word = kind === 'cal' ? '加簽' : '退課';
    const rows = list.map((r, i) => {
      const c = C(r.code) || {};
      return `<tr>
        <td class="text-center"><input class="form-check-input" type="checkbox" name="${kind}DelCB" value="${r.code}" ${DONE.includes(r.status) ? 'disabled' : ''}></td>
        <td class="text-center">${i + 1}</td>
        <td class="text-nowrap">${r.code}</td>
        <td>${esc(c.name)}</td>
        <td class="text-nowrap">${credit(r.code).toFixed(1)}</td>
        <td class="text-nowrap">${esc(c.teacher)}</td>
        <td class="text-nowrap">${esc(c.time)}</td>
        <td style="min-width: 160px;">${esc(r.reason)}</td>
        <td class="text-nowrap">${esc(r.time).replace(' ', '<br>')}</td>
        <td class="last-col-wide">${statusCell(r, kind)}</td>
      </tr>`;
    }).join('');
    return `
    <div class="table-responsive my-3">
      <table class="table regcourse-table table-striped">
        <thead><tr>
          <th class="text-nowrap">刪除</th><th class="text-nowrap">序號</th><th class="text-nowrap">科目代號</th><th>科目名稱</th>
          <th class="text-nowrap">學分</th><th class="text-nowrap">授課教師</th><th class="text-nowrap">上課時間</th><th>${word}理由</th>
          <th>申請時間</th><th class="last-col-wide">審核狀態</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }

  function calView() {
    return `
    <div class="text-center fw-bold my-3">
      <span class="text-primary mx-2">已登記 ${S.cal.length} 門課程</span>
      <span class="text-danger mx-2">異動額度上限 ${CHANGE_LIMIT}</span>
      <span class="text-primary mx-2">已異動科目數 ${S.changes}</span>
    </div>
    <div class="text-end mx-lg-1 px-4">
      <button type="button" class="btn btn-outline-primary btn-sm" onclick="practiceDownloadConflicts()">衝堂科目檢視下載</button>
    </div>
    ${S.cal.length ? listTable('cal') : emptyBox('目前尚未有任何資料。')}`;
  }

  function cdlView() {
    return `
    <div class="text-center fw-bold my-3">
      <span class="text-primary mx-2">已登記${S.cdl.length}門課程</span>
      <span class="text-primary mx-2">已異動科目數 ${S.changes}</span>
    </div>
    ${S.cdl.length ? listTable('cdl') : emptyBox('目前尚未有任何資料。')}`;
  }

  function calcView() {
    if (!S.log.length) return '<p>查無資料</p>';
    const rows = S.log.slice().reverse().map((l, i) => `<tr>
      <td class="text-center">${i + 1}</td><td class="text-nowrap">${l.time}</td><td class="text-nowrap">${l.kind}</td><td class="text-nowrap">${l.code}</td>
      <td>${esc(l.name)}</td><td>${esc(l.teacher)}</td><td>${esc(l.action)}</td><td>${esc(l.note)}</td></tr>`).join('');
    return `
    <div class="table-responsive my-3">
      <table class="table regcourse-table table-striped">
        <thead><tr><th class="cell-xs">序號</th><th>異動時間</th><th>類別</th><th class="cell-s">科目代號</th>
          <th>科目名稱</th><th class="cell-s">授課教師</th><th>處理結果</th><th>說明</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }

  // ---------------- 各項操作 ----------------
  const ok = msg => (msg ? { success: true, alertTag: '1', alertMessage: msg } : { success: true, alertTag: '0' });

  function addToList(kind, fd) {
    const code = String(fd.get(kind + 'AddTB') || '').trim();
    const reason = String(fd.get(kind + 'AddReasonTB') || '');
    const c = C(code);
    const active = S[kind].some(r => r.code === code && (r.status === ST.PENDING || r.status === ST.NEED_CONFIRM));
    if (kind === 'cal') {
      if (!c) return ok('查無此科目代碼，請重新確認。');
      if (isSelected(code)) return ok('此科目已在您的選課清單中。');
      if (active) return ok('此科目已在您的加簽清單中。');
      if (c.ended) return ok('此科目課程已結束，無法加簽。');
      if (!c.openSign) return ok('此科目未開放加簽。');
    } else {
      if (!c || !isSelected(code)) return ok('此科目不在您的選課清單中。');
      if (active) return ok('此科目已在您的退課清單中。');
      if (c.ended) return ok('此科目課程已結束，無法退課。');
      if (!c.canDrop) return ok('此科目不可退選。');
    }
    if (S.changes >= CHANGE_LIMIT) return ok('已達異動額度上限，無法再申請。');
    S[kind] = S[kind].filter(r => r.code !== code);
    S[kind].push({ code, reason, time: now(), status: ST.PENDING, note: '' });
    addLog(kind === 'cal' ? '加簽' : '退課', code, kind === 'cal' ? '申請加簽' : '申請退課', '');
    save();
    return ok(kind === 'cal' ? '已加入加簽清單，請待授課教師審核。' : '已加入退課清單，請待授課教師審核。');
  }

  function saveList(kind, fd) {
    const del = fd.getAll(kind + 'DelCB').map(String);
    if (del.length) {
      S[kind] = S[kind].filter(r => !del.includes(r.code));
      del.forEach(code => addLog(kind === 'cal' ? '加簽' : '退課', code, '刪除申請', ''));
      save();
    }
    return ok('儲存成功。');
  }

  function pendingConflicts(body) {
    const code = body.colSub;
    const conflicts = S.cal
      .filter(r => r.code !== code && r.status === ST.NEED_CONFIRM && clashReason(code, r.code))
      .map(r => ({ courseKey: r.code, courseName: C(r.code).name, courseTime: C(r.code).time, status: r.status, reason: clashReason(code, r.code) }));
    return { success: true, hasConflict: conflicts.length > 0, conflicts };
  }

  function enroll(code) {
    const clash = S.selected.find(s => clashReason(code, s.code));
    if (clash) return `與選課清單中的「${C(clash.code).name}」${clashReason(code, clash.code)}`;
    if (totalCredits() + credit(code) > CREDIT_MAX) return `超過本學期修習學分上限 ${CREDIT_MAX} 學分`;
    if (S.changes >= CHANGE_LIMIT) return '已達異動額度上限';
    S.selected.push({ code, channel: '線上加簽', room: '' });
    S.changes++;
    return null;
  }

  function confirmAdd(body) {
    const row = S.cal.find(r => r.code === body.colSub && r.status === ST.NEED_CONFIRM);
    if (!row) return ok('此科目目前無法確認加簽。');
    const err = enroll(row.code);
    if (err) {
      row.status = ST.ADD_FAIL; row.note = err;
      addLog('加簽', row.code, '加簽失敗', err); save();
      return ok('加簽失敗：' + err + '。');
    }
    row.status = ST.ADD_OK; row.note = '';
    addLog('加簽', row.code, '加簽成功', '學生確認加簽'); save();
    return ok('加簽成功。');
  }

  function drop(code) {
    S.selected = S.selected.filter(s => s.code !== code);
    S.changes++;
  }
  function confirmDelete(body) {
    const row = S.cdl.find(r => r.code === body.colSub && r.status === ST.NEED_CONFIRM);
    if (!row) return ok('此科目目前無法確認退課。');
    drop(row.code);
    row.status = ST.DROP_OK; row.note = '';
    addLog('退課', row.code, '退課成功', '學生確認退課'); save();
    return ok('退課成功。');
  }

  // ---------------- 請求對應表 ----------------
  const ROUTES = {
    getCourseRole: () => ({ success: true, courseSelect: STAGE, role: 'Student' }),
    getStuNum: () => ({ success: true, stuNum: STUDENT.id }),
    getWaitingListCount: () => ({ success: true, total: 0 }),
    getRegisterListCount: () => ({ success: true, total: 0 }),
    LogoutOldUser: () => ({ success: true }),
    checkCoursesSelected: () => ok('檢核完成，目前選課清單無異常。'),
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
      // 練習版沒有的功能（登記清單、追蹤清單等加退選期間不開放的功能）一律回「成功、無訊息」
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

  // ---------------- 練習版專用：模擬授課教師審核、重設、衝堂下載 ----------------
  // 授課教師審核一筆申請（教師端示意頁使用）。approve = true 同意 / false 不同意。
  function review(kind, code, approve, note) {
    load();
    const r = S[kind].find(x => x.code === code && x.status === ST.PENDING);
    if (!r) return;
    const c = C(code), word = kind === 'cal' ? '加簽' : '退課';
    if (!approve) {
      r.status = ST.REJECTED; r.note = note || '';
      addLog(word, code, '授課教師不同意', r.note);
    } else if (kind === 'cal' && c.addConfirm === '核定即加簽') {
      const err = enroll(code);
      if (err) { r.status = ST.ADD_FAIL; r.note = err; addLog('加簽', code, '加簽失敗', err); }
      else { r.status = ST.ADD_OK; r.note = '核定即加簽'; addLog('加簽', code, '加簽成功', '核定即加簽'); }
    } else if (kind === 'cdl' && c.dropConfirm === '核定即退課') {
      drop(code); r.status = ST.DROP_OK; r.note = '核定即退課';
      addLog('退課', code, '退課成功', '核定即退課');
    } else {
      r.status = ST.NEED_CONFIRM;
      addLog(word, code, '授課教師同意', '需學生確認');
    }
    save();
  }
  window.PracticeStore = { get: () => { load(); return S; }, review, course: C, credit, ST };

  window.practiceReset = function () {
    if (!confirm('要清除所有練習紀錄，從頭開始嗎？')) return;
    localStorage.removeItem(STORE_KEY);
    location.reload();
  };

  window.practiceDownloadConflicts = function () {
    const rows = [['加簽科目代號', '加簽科目名稱', '上課時間', '衝堂科目代號', '衝堂科目名稱', '上課時間', '衝堂原因']];
    S.cal.filter(r => !DONE.includes(r.status)).forEach(r => {
      S.selected.forEach(s => {
        const why = clashReason(r.code, s.code);
        if (why) rows.push([r.code, C(r.code).name, C(r.code).time, s.code, C(s.code).name, C(s.code).time, why]);
      });
    });
    const csv = '﻿' + rows.map(r => r.join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = '衝堂科目檢視.csv';
    a.click();
  };

  // 頁面一開始的選課清單，正式系統是伺服器直接畫好的
  document.addEventListener('DOMContentLoaded', () => {
    load();
    const div = document.getElementById('csDiv');
    if (div) div.innerHTML = csView();
  });
})();
