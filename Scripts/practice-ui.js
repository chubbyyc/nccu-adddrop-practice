// 共用練習輔助介面：頂部封測聲明橫幅、版本差異說明彈窗、即時狀態列、
// 互動練習任務引導（6 大情境＋一鍵填入表單）、衝堂 4×3 交叉對照表、三階段時程速查、自動重試提示 Toast。
(function () {
  const CFG = window.SIMULATOR_CONFIG || { meta: {}, rules: {}, messages: {}, specStatus: { confirmed: [], inferred: [], notSimulated: [] } };
  const msgText = (key, fallback) => (CFG.messages && CFG.messages[key] && CFG.messages[key].text) || fallback;
  const ADD_OK_TEXT = msgText('ADD_OK', '課程已成功加簽');
  const DROP_OK_TEXT = msgText('DROP_OK', '退課成功');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BANNER_KEY = 'nccu-practice-banner-collapsed';

  // 頁面判斷：只有主畫面（有 #calForm 與 #cdlForm）啟用互動引導抽屜與即時狀態列
  const isRegSubPage = () => Boolean(document.getElementById('calForm') && document.getElementById('cdlForm'));

  // ---------------- 6 大練習任務定義 ----------------
  const MISSIONS = [
    {
      id: 'standard-add',
      title: '1. 標準三階段加簽（需學生確認）',
      goal: '練習「登記 → 教師同意 → 學生確認」完整流程。',
      fills: [{ kind: 'cal', code: '206057001', reason: '想修習數位治理相關課程', label: '填入加簽：206057001 科技與政府' }],
      steps: [
        '在「1 登記」階段，填入 206057001 科技與政府（三D56，開放加簽、學生確認）並送出。',
        '前往「切換為授課教師」按「同意」，再切到「3 學生確認」階段。',
        '在「加簽清單」按「確認」並確定，觀察狀態變為「' + ADD_OK_TEXT + '」。',
      ],
      status(S) {
        const r = S.cal.find(x => x.code === '206057001');
        if (!r) return 'todo';
        return r.confirm === ADD_OK_TEXT ? 'done' : 'progress';
      },
    },
    {
      id: 'pending-conflict',
      title: '2. 兩門同意科目衝堂，二選一預警',
      goal: '體驗同時獲同意的衝堂科目，在按「確認」前跳出的預警視窗。',
      fills: [
        { kind: 'cal', code: '206057001', reason: '練習衝堂二選一（A）', label: '填入：206057001 科技與政府' },
        { kind: 'cal', code: '305009011', reason: '練習衝堂二選一（B）', label: '填入：305009011 人力資源管理' },
      ],
      steps: [
        '在「1 登記」階段先後加簽 206057001 科技與政府（三D56）與 305009011 人力資源管理（三D56，注意先修資格備註）。',
        '在教師端兩門皆按「同意」，切到「3 學生確認」。',
        '任選一門點「確認」，查看「與下列尚未完成的『需學生確認』加簽科目衝堂」提示視窗。',
      ],
      status(S) {
        const a = S.cal.find(x => x.code === '206057001');
        const b = S.cal.find(x => x.code === '305009011');
        if (!a && !b) return 'todo';
        if (a && b && (a.confirm === ADD_OK_TEXT || b.confirm === ADD_OK_TEXT)) return 'done';
        return 'progress';
      },
    },
    {
      id: 'instant-add',
      title: '3. 核定即加簽（無須學生確認）',
      goal: '觀察教師一按同意就直接進入選課清單且計入加簽額度的課程。',
      fills: [{ kind: 'cal', code: '000604031', reason: '想加強法學基礎', label: '填入加簽：000604031 商事法' }],
      steps: [
        '登記 000604031 商事法（一78，注意備註第一行紅字「核定同意後,課程直接加選,學生無須再確認」）。',
        '切換為授課教師按「同意」。',
        '無須進確認階段按確認，選課清單與已異動科目數立即更新！',
      ],
      status(S) {
        const r = S.cal.find(x => x.code === '000604031');
        if (!r) return 'todo';
        return r.confirm === ADD_OK_TEXT ? 'done' : 'progress';
      },
    },
    {
      id: 'swap-auto-retry',
      title: '4. 衝堂換班＋退課後自動重試',
      goal: '體驗「核定即加簽」先卡在待完成衝堂，確認退掉舊班後自動加簽成功。',
      fills: [
        { kind: 'cal', code: '101067011', reason: '改選同時段陳英傑老師班級', label: '填入加簽新班：101067011 詞選' },
        { kind: 'cdl', code: '101067021', reason: '換班退掉原班級', label: '填入退課舊班：101067021 詞選' },
      ],
      steps: [
        '在「1 登記」階段，加簽新班 101067011 詞選（核定即加簽，三234）並退課已選舊班 101067021 詞選（學生確認退課，三234）。',
        '在教師端將兩筆都按「同意」，前往「3 學生確認」。',
        '先看加簽清單顯示「核定同意，待完成加簽：衝堂。退課成功後將自動重試。」；再至退課清單確認退掉 101067021（彈窗顯示「退選成功。」）。',
        '切回加簽清單：101067011 已自動變為「' + ADD_OK_TEXT + '」，且兩張清單的「已異動科目數」各自獨立計算為 1！',
      ],
      status(S) {
        const add = S.cal.find(x => x.code === '101067011');
        const drp = S.cdl.find(x => x.code === '101067021');
        if (!add && !drp) return 'todo';
        return add && drp && add.confirm === ADD_OK_TEXT && drp.confirm === DROP_OK_TEXT ? 'done' : 'progress';
      },
    },
    {
      id: 'special-settings',
      title: '5. 不開放加簽／不可退選 vs 課程已結束',
      goal: '分辨「備註提醒但仍可登記」與「剛性阻擋無法登記」的差異。',
      fills: [
        { kind: 'cal', code: '206786001', reason: '已洽老師詢問是否可加簽', label: '填入加簽（不開放但可登）：206786001' },
        { kind: 'cdl', code: '206050002', reason: '測試不可退選但可登記', label: '填入退課（不可退選）：206050002' },
        { kind: 'cal', code: '206075001', reason: '測試課程已結束阻擋', label: '填入加簽（已結束會擋）：206075001' },
      ],
      steps: [
        '嘗試加簽 206786001 永續社群發展與管理：可成功登記，但備註會提醒「不開放加簽，請洽教師或系所」。',
        '嘗試退課 206050002 行政學：選課清單原本即標註「不得退選…」，退課清單仍可登記且標示紅字「核定即退課」。',
        '嘗試加簽 206075001 組織理論與管理：因「課程已結束」，會跳訊息阻擋登記。',
      ],
      status(S) {
        const hasOpenNo = S.cal.some(x => x.code === '206786001');
        const hasDropNo = S.cdl.some(x => x.code === '206050002');
        if (hasOpenNo && hasDropNo) return 'done';
        if (hasOpenNo || hasDropNo) return 'progress';
        return 'todo';
      },
    },
    {
      id: 'limited-and-export',
      title: '6. 限額課程提醒與衝堂報表下載',
      goal: '查看大學英文／體育限額與候補說明，並下載「加簽衝堂科目檢視.txt」。',
      fills: [{ kind: 'cal', code: '032002011', reason: '練習限額課程與衝堂報表', label: '填入加簽：032002011 大學英文（二）' }],
      steps: [
        '登記 032002011 大學英文（二）（三D56，核定即加簽），觀察長篇 46 人限額與遞補序說明。',
        '點擊加簽清單右上角的「衝堂科目檢視下載」，檢查產出的文字檔是否含「115 學年第 2 學期」與「重疊節次：」。',
      ],
      status(S) {
        const r = S.cal.find(x => x.code === '032002011');
        if (!r) return 'todo';
        return S.downloadedConflicts ? 'done' : 'progress';
      },
    },
    {
      id: 'dual-system-overlap',
      title: '7. 雙系統併行換班＋17:00 遞補分發（第 4–6 天）',
      goal: '演練同時在「登記清單」與「加簽清單」登記新班、「退課清單」登記舊班後，下午 5:00 分發成功如何自動移除兩邊申請並寫入異動紀錄。',
      fills: [
        { kind: 'csl', code: '101067011', reason: '', label: '填入登記清單：101067011 詞選' },
        { kind: 'cal', code: '101067011', reason: '併行備案同時加簽新班', label: '填入加簽清單：101067011' },
        { kind: 'cdl', code: '101067021', reason: '併行換班退舊班', label: '填入退課清單：101067021' },
      ],
      switchBtns: [{ stage: 'overlap', label: '切到 0 併行(第4-6天)' }],
      steps: [
        '切到「0 併行(第4-6天)」階段，先到「選課清單」取消 101067021 詞選的「優先保留本課程」勾選並按「儲存並執行目前設定」。',
        '分別將 101067011 加入「登記清單」與「加簽清單」，並將 101067021 加入「退課清單」。',
        '在「登記清單」點擊「模擬下午 5:00 遞補分發」，觀察新課選上、舊課擠退至「落退選清單」，且加簽／退課清單自動移除並寫入「加簽暨退課異動紀錄」！',
      ],
      status(S) {
        const logs = S.log || [];
        if (logs.some(l => l.how && l.how.includes('加退選分發成功'))) return 'done';
        if ((S.csl || []).length || S.allocationRan) return 'progress';
        return 'todo';
      },
    },
    {
      id: 'full-course-waitlist',
      title: '8. 體育／大學英文額滿候補與釋出遞補',
      goal: '模擬核定即加簽但「當下額滿」進入候補序，名額釋出後自動加簽成功。',
      fills: [
        { kind: 'cal', code: '002348001', reason: '練習體育額滿候補遞補', label: '填入額滿體育：002348001 跆拳道' },
        { kind: 'cal', code: '032002021', reason: '練習大學英文額滿候補', label: '填入額滿英文：032002021 大學英文(二)' },
      ],
      steps: [
        '登記 002348001 體育—跆拳道（規則示範，預設模擬額滿）或 032002021 大學英文（二）。',
        '切換為授課教師按「同意」，再前往「3 學生確認」。',
        '在加簽清單看到「核定同意，候補中：課程人數已額滿。」後，點「模擬釋出 1 名額」觀察自動加簽成功！',
      ],
      status(S) {
        const targets = (S.cal || []).filter(x => x.code === '002348001' || x.code === '032002021');
        if (!targets.length) return 'todo';
        return targets.some(x => x.confirm === ADD_OK_TEXT) ? 'done' : 'progress';
      },
    },
    {
      id: 'rigid-and-level',
      title: '9. 剛性限制阻擋＋碩博班 4 門上限切換',
      goal: '體驗 6 項剛性限制被系統擋下，並切換學制觀察碩博合開課與 4 門額度變化。',
      fills: [
        { kind: 'cal', code: '921001001', reason: '測試碩博合開限制', label: '填入碩博課：921001001' },
        { kind: 'cal', code: '781001001', reason: '測試781學程雙主修限制', label: '填入781學程課：781001001' },
        { kind: 'cal', code: '206050091', reason: '測試正課連結實習課限制', label: '填入實習課：206050091' },
      ],
      levelBtns: [{ level: 'grad', label: '切換為碩博班（4門上限）' }],
      steps: [
        '在「學士班」身分下嘗試加簽 921001001（碩博合開）、781001001（781學程）或 206050091（連結實習課），確認皆被剛性限制擋下。',
        '點「切換為碩博班（4門上限）」，確認頁尾上限變為 4 門且系級變為「公行碩一」，此時再次加簽 921001001 即可成功登記！',
      ],
      status(S) {
        if ((S.cal || []).some(x => x.code === '921001001') || S.level === 'grad') return 'done';
        return 'todo';
      },
    },
  ];

  // ---------------- 4×3 衝堂組合對照表資料（忠實重現 2026_12.16_v1.docx image24.png） ----------------
  const MATRIX_ROWS = [
    {
      id: 'sc-sc',
      drop: 'student',
      add: 'student',
      label: '1. 兩科皆「需學生確認」',
      sub: 'A 退課：學生確認<br>B 加簽：學生確認',
      cells: {
        'agree-agree': {
          desc: '先辦 A 科退課確認，再辦 B 科加簽確認',
          outcome: '→ A 退課完成、B 選上',
          tone: 'ok',
          risk: false,
        },
        'agree-disagree': {
          desc: '・有辦 A 退課確認 → A 退課完成、B 未選上<br>・未辦 A 退課確認 → A 維持、B 未選上',
          outcome: '依學生是否確認 A 科決定',
          tone: 'warn',
          risk: false,
        },
        'disagree-agree': {
          desc: 'A 無法退課；B 因衝堂存在無法點選加簽「確認」',
          outcome: '→ A 維持、B 無法選上',
          tone: 'danger',
          risk: false,
        },
      },
    },
    {
      id: 'auto-auto',
      drop: 'auto',
      add: 'auto',
      label: '2. 兩科皆「不需學生確認」',
      sub: 'A 退課：核定即退課<br>B 加簽：核定即加簽',
      cells: {
        'agree-agree': {
          desc: '無需學生確認（系統自動處理）',
          outcome: '→ A 退課完成、B 選上',
          tone: 'ok',
          risk: false,
        },
        'agree-disagree': {
          desc: '無需學生確認（系統自動處理）',
          outcome: '→ A 退課完成、B 未選上（⚠ 兩頭空！）',
          tone: 'danger',
          risk: true,
        },
        'disagree-agree': {
          desc: 'A 無法退課，B 因衝堂存在',
          outcome: '→ A 維持、B 無法選上',
          tone: 'danger',
          risk: false,
        },
      },
    },
    {
      id: 'sc-auto',
      drop: 'student',
      add: 'auto',
      label: '3. A 科「需學生確認」<br>B 科「核定即加簽」',
      sub: 'A 退課：學生確認<br>B 加簽：核定即加簽',
      cells: {
        'agree-agree': {
          desc: '・先辦 A 退課確認（自動重試無誤）→ A 退課完成、B 選上<br>・未辦 A 退課確認 → A 維持、B 無法選上',
          outcome: '依學生是否確認 A 科決定',
          tone: 'ok',
          risk: false,
        },
        'agree-disagree': {
          desc: '・有辦 A 退課確認 → A 退課完成、B 未選上<br>・未辦 A 退課確認 → A 維持、B 未選上',
          outcome: '依學生是否確認 A 科決定',
          tone: 'warn',
          risk: false,
        },
        'disagree-agree': {
          desc: 'A 無法退課，B 因衝堂存在',
          outcome: '→ A 維持、B 無法選上',
          tone: 'danger',
          risk: false,
        },
      },
    },
    {
      id: 'auto-sc',
      drop: 'auto',
      add: 'student',
      label: '4. A 科「核定即退課」<br>B 科「需學生確認」',
      sub: 'A 退課：核定即退課<br>B 加簽：學生確認',
      cells: {
        'agree-agree': {
          desc: 'A 核定即退課完成；再辦 B 科加簽確認',
          outcome: '→ A 退課完成、B 選上',
          tone: 'ok',
          risk: false,
        },
        'agree-disagree': {
          desc: 'A 核定即退課完成，無法撤回',
          outcome: '→ A 退課完成、B 無法選上（⚠ 兩頭空！）',
          tone: 'danger',
          risk: true,
        },
        'disagree-agree': {
          desc: 'A 無法退課；B 因衝堂存在無法辦理加簽「確認」',
          outcome: '→ A 維持、B 無法選上',
          tone: 'danger',
          risk: false,
        },
      },
    },
  ];

  // ---------------- 頂部橫幅 ----------------
  function syncBannerOffset() {
    const banner = document.getElementById('practiceVersionBanner');
    if (!banner) return;
    const h = Math.ceil(banner.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--practice-banner-h', `${h}px`);
  }

  function injectBanner() {
    if (document.getElementById('practiceVersionBanner')) return;
    const collapsed = sessionStorage.getItem(BANNER_KEY) !== '0';
    const meta = CFG.meta || {};
    const banner = document.createElement('div');
    banner.id = 'practiceVersionBanner';
    if (collapsed) banner.classList.add('is-collapsed');

    const guideBtn = isRegSubPage()
      ? `<button type="button" class="btn btn-sm btn-outline-secondary" data-bs-toggle="offcanvas" data-bs-target="#practiceGuideDrawer" id="openPracticeGuideBtn" aria-label="開啟練習說明與衝堂對照表">練習說明</button>`
      : '';

    banner.innerHTML = `
      <div class="practice-banner-inner">
        <strong class="practice-badge-unofficial">${esc(meta.bannerTag || '封測參考版・非官方系統')}</strong>
        <div class="practice-banner-actions">
          ${guideBtn}
          <button type="button" class="btn btn-sm btn-outline-secondary" data-bs-toggle="modal" data-bs-target="#practiceSpecModal">版本與依據</button>
          <button type="button" class="btn btn-sm btn-outline-secondary" id="togglePracticeBannerBtn" aria-expanded="${!collapsed}" aria-controls="practiceBannerDescription">${collapsed ? '網站聲明' : '收合聲明'}</button>
        </div>
        <div class="practice-banner-text" id="practiceBannerDescription">${esc(meta.bannerText || '本網站依據封測版製作，最終畫面與規則請以正式系統為準。')}</div>
      </div>`;
    document.body.prepend(banner);
    syncBannerOffset();
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => syncBannerOffset()).observe(banner);
    }
    window.addEventListener('resize', syncBannerOffset);

    document.getElementById('togglePracticeBannerBtn').addEventListener('click', function () {
      const isNowCollapsed = banner.classList.toggle('is-collapsed');
      this.textContent = isNowCollapsed ? '網站聲明' : '收合聲明';
      this.setAttribute('aria-expanded', String(!isNowCollapsed));
      sessionStorage.setItem(BANNER_KEY, isNowCollapsed ? '1' : '0');
      syncBannerOffset();
      if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(syncBannerOffset);
    });
  }

  // ---------------- 「版本差異說明」Modal ----------------
  function injectSpecModal() {
    if (document.getElementById('practiceSpecModal')) return;
    const meta = CFG.meta || {};
    const spec = CFG.specStatus || { confirmed: [], inferred: [], notSimulated: [] };
    const listHtml = arr => arr.map(item => `<li class="mb-1">${esc(item)}</li>`).join('');

    const el = document.createElement('div');
    el.innerHTML = `
      <div class="modal fade" id="practiceSpecModal" tabindex="-1" aria-labelledby="practiceSpecModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-scrollable">
          <div class="modal-content">
            <div class="modal-header bg-warning-subtle">
              <h5 class="modal-title fw-bold" id="practiceSpecModalLabel">
                <i class="fa-solid fa-code-compare me-2"></i>版本差異與推測說明（${esc(meta.version || '封測參考版')}）
              </h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="關閉"></button>
            </div>
            <div class="modal-body">
              <div class="alert alert-warning small mb-3">
                <strong>重要提醒：</strong>電算中心仍在修正正式選課系統，封測版畫面、提示文字與細節可能與最終上線版不同。本模擬器將所有設定集中於 <code>Scripts/simulator-config.js</code>，日後可快速同步最終版公告。
                <hr class="my-2">
                <div><strong>依據來源：</strong></div>
                <ul class="mb-0 ps-3">
                  <li>封測站原始畫面與前端檢核程式：${esc(meta.betaDate || '2026/12/18')}</li>
                  <li>${esc(meta.manualRef || '')}</li>
                  <li>${esc(meta.courseDataRef || '')}</li>
                </ul>
              </div>

              <h6 class="fw-bold text-success"><i class="fa-solid fa-circle-check me-1"></i>已確定（與封測程式 / 12/16 v1 手冊截圖對齊）</h6>
              <ul class="small mb-3">${listHtml(spec.confirmed)}</ul>

              <h6 class="fw-bold text-warning-emphasis"><i class="fa-solid fa-circle-question me-1"></i>推測／待電算中心確認（可能隨最終版調整）</h6>
              <ul class="small mb-3">${listHtml(spec.inferred)}</ul>

              <h6 class="fw-bold text-secondary"><i class="fa-solid fa-clock me-1"></i>尚未模擬（正式系統另有之機制）</h6>
              <ul class="small mb-0">${listHtml(spec.notSimulated)}</ul>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">關閉</button>
            </div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(el.firstElementChild);
  }

  // ---------------- 練習引導 Offcanvas（僅主畫面） ----------------
  let matrixState = { drop: 'auto', add: 'student', result: 'agree-disagree' };

  function renderMissionsHtml(S) {
    const isReg = S.stage === 'register' || S.stage === 'overlap';
    const stageNotice = isReg
      ? ''
      : `<div class="alert alert-info py-2 px-3 small d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
           <span>目前在「${esc((window.PracticeStore.STAGES[S.stage] || {}).label || S.stage)}」階段，需切回登記／併行階段才能送出申請。</span>
           <span class="d-flex gap-1">
             <button type="button" class="btn btn-sm btn-outline-primary text-nowrap" data-switch-stage="overlap">切到 0 併行</button>
             <button type="button" class="btn btn-sm btn-primary text-nowrap" data-switch-stage="register">切回 1 登記</button>
           </span>
         </div>`;
    let doneCount = 0;
    const cards = MISSIONS.map(m => {
      const st = m.status(S);
      if (st === 'done') doneCount++;
      const badge = st === 'done'
        ? '<span class="badge bg-success">已完成</span>'
        : st === 'progress'
          ? '<span class="badge bg-warning text-dark">進行中</span>'
          : '<span class="badge bg-secondary">未開始</span>';
      const swBtns = (m.switchBtns || []).map(b =>
        `<button type="button" class="btn btn-sm btn-warning" data-switch-stage="${esc(b.stage)}">
          <i class="fa-solid fa-arrows-rotate me-1"></i>${esc(b.label)}
        </button>`
      ).join(' ');
      const lvBtns = (m.levelBtns || []).map(b =>
        `<button type="button" class="btn btn-sm btn-dark" data-switch-level="${esc(b.level)}">
          <i class="fa-solid fa-user-graduate me-1"></i>${esc(b.label)}
        </button>`
      ).join(' ');
      const fillBtns = m.fills.map(f => {
        const btnCls = f.kind === 'cal' ? 'btn-outline-primary' : f.kind === 'csl' ? 'btn-outline-success' : 'btn-outline-danger';
        return `<button type="button" class="btn btn-sm ${btnCls}"
          data-fill-kind="${esc(f.kind)}" data-fill-code="${esc(f.code)}" data-fill-reason="${esc(f.reason)}">
          <i class="fa-solid fa-wand-magic-sparkles me-1"></i>${esc(f.label)}
        </button>`;
      }).join(' ');
      return `
        <div class="practice-mission-card mb-3 ${st === 'done' ? 'is-done' : st === 'progress' ? 'is-progress' : ''}">
          <div class="d-flex justify-content-between align-items-start gap-2">
            <div class="fw-bold">${esc(m.title)}</div>
            ${badge}
          </div>
          <div class="small text-muted mt-1">${esc(m.goal)}</div>
          <ol class="practice-mission-steps">${m.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
          <div class="d-flex flex-wrap gap-2">${swBtns}${lvBtns}${fillBtns}</div>
        </div>`;
    }).join('');
    return { html: stageNotice + cards, doneCount };
  }

  function renderMatrixTab() {
    const activeRow = MATRIX_ROWS.find(r => r.drop === matrixState.drop && r.add === matrixState.add) || MATRIX_ROWS[0];
    const activeCell = activeRow.cells[matrixState.result];
    const alertCls = activeCell.risk ? 'alert-danger' : activeCell.tone === 'ok' ? 'alert-success' : activeCell.tone === 'warn' ? 'alert-warning' : 'alert-secondary';

    const rowsHtml = MATRIX_ROWS.map(r => {
      const cols = ['agree-agree', 'agree-disagree', 'disagree-agree'].map(colKey => {
        const c = r.cells[colKey];
        const isHi = r.id === activeRow.id && colKey === matrixState.result;
        const toneCls = c.tone === 'ok' ? 'cm-outcome-ok' : c.tone === 'warn' ? 'cm-outcome-warn' : 'cm-outcome-danger';
        return `<td class="cm-cell ${c.risk ? 'is-risk' : ''} ${isHi ? 'is-highlighted' : ''}"
          data-cm-drop="${r.drop}" data-cm-add="${r.add}" data-cm-result="${colKey}" style="cursor:pointer;">
          <div>${c.desc}</div>
          <span class="cm-outcome-pill ${toneCls}">${esc(c.outcome)}</span>
        </td>`;
      }).join('');
      return `<tr><td class="cm-row-head">${r.label}<div class="small fw-normal text-muted mt-1">${r.sub}</div></td>${cols}</tr>`;
    }).join('');

    return `
      <div class="border rounded bg-light p-3 mb-3">
        <div class="small fw-bold mb-2">情境互動試算（點擊選項或下方任一表格）</div>
        <div class="row g-2 small">
          <div class="col-sm-4">
            <label class="form-label mb-1 fw-semibold">A 科退課確認方式</label>
            <select class="form-select form-select-sm" id="cmDropSel">
              <option value="student" ${matrixState.drop === 'student' ? 'selected' : ''}>需學生確認退課</option>
              <option value="auto" ${matrixState.drop === 'auto' ? 'selected' : ''}>核定即退課（免確認）</option>
            </select>
          </div>
          <div class="col-sm-4">
            <label class="form-label mb-1 fw-semibold">B 科加簽確認方式</label>
            <select class="form-select form-select-sm" id="cmAddSel">
              <option value="student" ${matrixState.add === 'student' ? 'selected' : ''}>需學生確認加簽</option>
              <option value="auto" ${matrixState.add === 'auto' ? 'selected' : ''}>核定即加簽（免確認）</option>
            </select>
          </div>
          <div class="col-sm-4">
            <label class="form-label mb-1 fw-semibold">教師／系所審核結果</label>
            <select class="form-select form-select-sm" id="cmResultSel">
              <option value="agree-agree" ${matrixState.result === 'agree-agree' ? 'selected' : ''}>① A 同意、B 同意</option>
              <option value="agree-disagree" ${matrixState.result === 'agree-disagree' ? 'selected' : ''}>② A 同意、B 不同意</option>
              <option value="disagree-agree" ${matrixState.result === 'disagree-agree' ? 'selected' : ''}>③ A 不同意、B 同意</option>
            </select>
          </div>
        </div>
        <div class="alert ${alertCls} py-2 px-3 mt-3 mb-0 small">
          <strong>試算結果：</strong>${esc(activeCell.outcome)}
          ${activeCell.risk ? '<div class="mt-1"><strong>高風險提醒：</strong>若 A 科設定為「核定即退課」，教師一同意 A 就會直接退掉；此時若 B 科不同意，您將同時失去 A 與 B 兩門課！登記前務必先去「課程查詢 → ⋯ → 選課設定」確認。</div>' : ''}
        </div>
      </div>
      <div class="table-responsive">
        <table class="conflict-matrix-table">
          <thead>
            <tr>
              <th class="cm-corner">科目確認方式組合<br><span class="small fw-normal">（A 科退課 ／ B 科加簽）</span></th>
              <th class="cm-col-1">① A 同意、B 同意</th>
              <th class="cm-col-2">② A 同意、B 不同意</th>
              <th class="cm-col-3">③ A 不同意、B 同意</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="small text-muted mt-2">對照來源：${esc((CFG.meta && CFG.meta.manualRef) || '教務處 2026.12.16 v1 操作說明')}。</div>`;
  }

  function renderTimelineTab() {
    const r = CFG.rules || {};
    return `
      <div class="row g-2 mb-3">
        <div class="col-md-6">
          <div class="practice-timeline-card">
            <div class="badge bg-secondary mb-1">開學第 1–6 天</div>
            <div class="fw-bold">加退選（作業不變、時程縮短）</div>
            <div class="small text-muted mt-1">第 1–3 天可在頁尾選擇「加退選」，首度進入帶入兩門示範初選落選課至遞補；可於遞補清單展開設定取代。「遞補＋登記」合計上限 50 科；每日 17:00 系統關閉 2 小時進行遞補分發。第 4–6 天與加簽暨退課登記併行。</div>
          </div>
        </div>
        <div class="col-md-6">
          <div class="practice-timeline-card border-primary">
            <div class="badge bg-primary mb-1">開學第 4–7 天（模擬器階段 1）</div>
            <div class="fw-bold">加簽暨退課登記階段</div>
            <div class="small text-muted mt-1">加退選結束後第 7 天仍可補登加簽／退課。加簽登記合計上限 <strong>${r.registerLimit ?? 10} 門</strong>（同名／體育必修 002／全民國防限 <strong>${r.sameCourseLimit ?? 3} 門</strong>）；退課不限門數。</div>
          </div>
        </div>
        <div class="col-md-6">
          <div class="practice-timeline-card border-warning">
            <div class="badge bg-warning text-dark mb-1">開學第 8–12 天（模擬器階段 2）</div>
            <div class="fw-bold">教師／開課單位線上核定</div>
            <div class="small text-muted mt-1">學生登記端關閉，由教師／系所審查（含行政端最後清查）。「核定即加簽／核定即退課」科目會在此階段直接處理。</div>
          </div>
        </div>
        <div class="col-md-6">
          <div class="practice-timeline-card border-success">
            <div class="badge bg-success mb-1">開學第 13–14 天（模擬器階段 3）</div>
            <div class="fw-bold">學生加簽暨退課確認階段</div>
            <div class="small text-muted mt-1">需學生親自按「確認」。加簽額度上限：<strong>學士班 ${r.changeLimit ?? 6} 門／碩博班 ${r.gradChangeLimit ?? 4} 門</strong>（含核定即加簽）。退課無上限，但低於學分下限（${r.creditMin ?? 12}）本學期修課成績皆不採計。</div>
          </div>
        </div>
      </div>

      <h6 class="fw-bold mb-2">6 項「剛性限制」不可登記課程（行政單位亦無權限）</h6>
      <ol class="small text-body mb-3 ps-3">
        <li>學士班一、二年級學生登記碩、博士班及碩博合開課程。</li>
        <li>課程已結束之科目（如寒暑假提前授課、自主實踐學習）。</li>
        <li>通識課程設定排除之學系（含雙主修、輔系）學生。</li>
        <li>特定學程限制（數位內容學程 781 限雙主修生）。</li>
        <li>開課單位設定僅限特定系所登記之課程。</li>
        <li>與正課連結的實習課（或副課）不可加簽登記。</li>
      </ol>

      <h6 class="fw-bold mb-2">雙系統併行提醒（第 4–6 天）</h6>
      <div class="alert alert-light border small mb-0">
        若同時在「加退選登記／遞補清單」與「加簽清單」登記換班，且下午 5:00 加退選分發成功並擠退原課時，系統會自動：
        <ul class="mb-0 mt-1 ps-3">
          <li>自「加簽清單」移除已選上的新課申請。</li>
          <li>自「退課清單」移除已被擠退的原課申請。</li>
          <li>將兩筆移除紀錄寫入「加簽暨退課異動紀錄」（註明系統移除），原課紀錄至「落退選清單」。</li>
        </ul>
      </div>`;
  }

  // ---------------- 一鍵情境包（5 大實戰情境） ----------------
  const PRESETS = [
    {
      id: 'swap-retry',
      title: '1. 衝堂換班＋退課後自動重試',
      tag: '階段 3 學生確認',
      trap: false,
      desc: '已預設「101067011 詞選（核定即加簽）」因衝堂卡在待完成重試，「101067021 詞選（舊班）」已核定待確認退課。',
      expect: '至退課清單確認退掉 101067021 → 加簽清單的 101067011 自動重試加簽成功，且兩張清單已異動數各自為 1。',
    },
    {
      id: 'credit-cap-retry',
      title: '2. 超過 25 學分上限 → 退課自動重試',
      tag: '階段 3 學生確認',
      trap: false,
      desc: '目前已選 24 學分；「000219022 經濟學（核定即加簽，3 學分）」卡在「超過學分上限。退課成功後將自動重試。」。',
      expect: '先到「課表」看預覽，再到退課清單確認退掉 101066001 語言學概論（降至 21 學分）→ 經濟學立即自動加簽成功！',
    },
    {
      id: 'double-loss-trap',
      title: '3.「兩頭空」風險',
      tag: '階段 2 教師審核',
      trap: true,
      desc: '已申請退課「206050002 行政學（核定即退課）」與加簽衝堂的「301040001 國際經貿法（學生確認）」。',
      expect: '前往教師端按「行政學：同意」＋「國際經貿法：不同意」→ 行政學直接退掉且新課沒選上！可按「撤銷重審」反覆測試 4×3 組合。',
      teacherLink: true,
    },
    {
      id: 'quota-and-under-credit',
      title: '4. 加簽 6 門額度已滿＋退課低於 12 學分下限',
      tag: '階段 3 學生確認',
      trap: false,
      desc: '目前已達 6 門加簽額度且僅 12 學分；另有待確認加簽（206057001）與待確認退課（101066001）。',
      expect: '點確認加簽會被擋下（額度上限）；點確認退課仍成功，但彈窗提醒「低於學分下限。」且頂部顯示紅字警告。',
    },
    {
      id: 'overlap-swap-ready',
      title: '5. 雙系統併行換班',
      tag: '階段 0 雙系統併行',
      trap: false,
      desc: '已取消舊班 101067021 保留勾選，並同時將新班 101067011 加入登記／加簽清單、舊班加入退課清單。',
      expect: '切到「登記清單」直接點「模擬下午 5:00 遞補分發」，一次看懂擠退舊課＋自動移除加簽／退課申請＋雙紀錄寫入！',
    },
  ];

  function renderPresetsTab() {
    const cards = PRESETS.map(p => `
      <div class="practice-preset-card mb-3 ${p.trap ? 'is-trap' : ''}">
        <div class="d-flex justify-content-between align-items-start gap-2">
          <div class="fw-bold">${esc(p.title)}</div>
          <span class="badge ${p.trap ? 'bg-danger' : 'bg-secondary'} text-nowrap">${esc(p.tag)}</span>
        </div>
        <div class="small text-muted mt-1">${esc(p.desc)}</div>
        <div class="small mt-2"><strong>預期觀察：</strong>${esc(p.expect)}</div>
        <div class="d-flex flex-wrap gap-2 mt-2">
          <button type="button" class="btn btn-sm ${p.trap ? 'btn-danger' : 'btn-primary'}" data-load-preset="${esc(p.id)}">
            <i class="fa-solid fa-play me-1"></i>載入此情境
          </button>
          ${p.teacherLink ? '<a class="btn btn-sm btn-outline-secondary" href="../Teacher/index.html"><i class="fa-solid fa-chalkboard-user me-1"></i>前往教師端</a>' : ''}
        </div>
      </div>`).join('');
    return `
      <div class="alert alert-warning small py-2 mb-3">
        <strong>注意：</strong>載入情境包會重置目前的練習資料（僅影響瀏覽器本機 <code>localStorage</code>），載入後可從指定步驟開始練習。
      </div>
      ${cards}`;
  }

  const QUIZ = [
    {
      question: '原課是「核定即退課」，新課仍待教師審核。原課先獲同意，會發生什麼事？',
      options: ['等新課成功才退掉原課', '原課立即退掉，新課若失敗可能兩頭空'], answer: 1,
      explanation: '核定即退課會立即移除原課，新課尚未成功就可能兩頭空；送出前先確認風險。',
    },
    {
      question: '核定即加簽因衝堂或超學分暫時無法完成，排除限制後怎麼辦？',
      options: ['系統會自動重試待完成的加簽', '必須先刪除申請再重填'], answer: 0,
      explanation: '核定即加簽的待完成申請會在退課成功等條件排除後自動重試；仍須確認最終狀態。',
    },
    {
      question: `退課後低於 ${(CFG.rules && CFG.rules.creditMin) || 12} 學分，該注意什麼？`,
      options: ['退課一定會被系統阻擋', '退課可能成功，但本學期修課之學分成績皆不採計'], answer: 1,
      explanation: '低學分警告不等於退課失敗。請確認選課結果與學分下限；正式規則以教務處公告為準。',
    },
    {
      question: '併行期間想用登記新班擠退原班，原班的「優先保留」應如何處理？',
      options: ['先取消勾選並儲存，再模擬分發', '只要登記新班就會自動取消'], answer: 0,
      explanation: '原班仍設優先保留時，衝堂新班無法擠退原班；必須先取消並儲存。',
    },
    {
      question: '限額體育課已獲教師同意，但人數已滿，是否已選上？',
      options: ['教師同意就一定選上', '仍在候補，須等名額與其他限制排除'], answer: 1,
      explanation: '核定同意不等於成功加簽；額滿時進入候補，請看確認狀態與選課清單。',
    },
    {
      question: '加簽及退課的已異動科目數如何計算？',
      options: ['分開計算，退課不佔加簽額度', '合併計算，退一門會用掉一門加簽額度'], answer: 0,
      explanation: `加簽與退課分開統計；練習版加簽上限為學士 ${(CFG.rules && CFG.rules.changeLimit) || 6} 門、碩博 ${(CFG.rules && CFG.rules.gradChangeLimit) || 4} 門。`,
    },
  ];
  function gradeQuiz(fd) {
    const answers = QUIZ.map((q, i) => fd.get('practiceQuiz' + i));
    const missing = answers.filter((value, i) => !/^[01]$/.test(String(value)) || !QUIZ[i].options[Number(value)]).length;
    if (missing) return { complete: false, missing };
    const correct = QUIZ.map((q, i) => Number(answers[i]) === q.answer);
    return { complete: true, correct, score: correct.filter(Boolean).length, total: QUIZ.length };
  }
  function renderQuizTab() {
    return `<p class="small text-muted">約 2 分鐘，先選完 6 題，再看答案解析。僅供非官方練習，正式規則以教務處公告為準。</p>
      <form id="practiceQuizForm">
        ${QUIZ.map((q, i) => `<fieldset class="border rounded p-3 mb-3">
          <legend class="float-none w-auto fs-6">${i + 1}. ${esc(q.question)}</legend>
          ${q.options.map((option, j) => `<div class="form-check">
            <input class="form-check-input" type="radio" name="practiceQuiz${i}" id="practiceQuiz${i}-${j}" value="${j}">
            <label class="form-check-label" for="practiceQuiz${i}-${j}">${esc(option)}</label>
          </div>`).join('')}
        </fieldset>`).join('')}
        <button class="btn btn-primary" type="submit">看成績與解析</button>
        <button class="btn btn-outline-secondary" type="reset">重新作答</button>
      </form>
      <div id="practiceQuizResult" class="mt-3" role="status" tabindex="-1"></div>`;
  }
  function renderScheduleTab() {
    const state = window.PracticeStore.get();
    const initial = state.initialSelected;
    return `<p class="small text-muted">貼上本網站課程目錄中的九碼科號，以空白、逗號或換行分隔，重複科號會自動合併。學分採練習版設定，請勿視為正式學分證明。</p>
      <label class="form-label" for="practiceInitialCodes">我的初始課表</label>
      <textarea class="form-control" id="practiceInitialCodes" rows="6" aria-describedby="practiceInitialHelp">${esc(initial ? initial.map(s => s.code).join('\n') : '')}</textarea>
      <p class="small mt-2" id="practiceInitialHelp">目前起點：${initial ? `自訂課表（${initial.length} 門）` : '網站預設課表'}。套用會清除本機加簽、退課及分發紀錄，回到登記階段。重設練習會保留自訂起點；情境包仍使用固定課表。</p>
      <div class="d-flex flex-wrap gap-2">
        <button type="button" class="btn btn-outline-primary" id="practiceInitialPreviewBtn">檢查課表</button>
        <button type="button" class="btn btn-primary" id="practiceInitialApplyBtn" disabled>套用並重新開始</button>
        <button type="button" class="btn btn-outline-secondary" id="practiceInitialDefaultBtn">還原網站預設課表</button>
      </div>
      <div id="practiceInitialResult" class="mt-3" role="status"></div>`;
  }
  function initGuideExercises() {
    const input = document.getElementById('practiceInitialCodes');
    const output = document.getElementById('practiceInitialResult');
    const apply = document.getElementById('practiceInitialApplyBtn');
    let checkedText = null;
    input.addEventListener('input', () => { checkedText = null; apply.disabled = true; output.textContent = '科號已變更，請重新檢查課表。'; });
    document.getElementById('practiceInitialPreviewBtn').addEventListener('click', () => {
      const result = window.PracticeStore.previewInitialSchedule(input.value);
      checkedText = result.success ? input.value : null;
      apply.disabled = !result.success;
      output.innerHTML = result.success
        ? `<div class="alert alert-info">${result.codes.length} 門課，共 ${result.credits} 學分（練習版）。</div>` +
          result.warnings.map(w => `<p class="text-danger">${esc(w)}</p>`).join('') +
          (result.conflicts.length ? `<p class="fw-bold">課表衝堂（仍可套用供演練）：</p><ul>${result.conflicts.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : '<p>未偵測到課表衝堂。</p>')
        : `<div class="alert alert-danger"><ul class="mb-0">${result.errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>`;
    });
    apply.addEventListener('click', () => {
      if (checkedText === null || checkedText !== input.value) return;
      if (!confirm('確定套用自訂初始課表並清除目前所有加簽、退課、分發及異動紀錄？')) return;
      const result = window.PracticeStore.importInitialSchedule(input.value);
      if (result.success) window.location.reload();
    });
    document.getElementById('practiceInitialDefaultBtn').addEventListener('click', () => {
      if (!confirm('確定還原網站預設課表並清除目前練習紀錄？')) return;
      window.PracticeStore.restoreDefaultSchedule();
      window.location.reload();
    });
    const form = document.getElementById('practiceQuizForm');
    const feedback = document.getElementById('practiceQuizResult');
    form.addEventListener('submit', e => {
      e.preventDefault();
      const result = gradeQuiz(new FormData(form));
      feedback.innerHTML = result.complete
        ? `<p class="fw-bold">答對 ${result.score} / ${result.total} 題</p>` + QUIZ.map((q, i) =>
          `<p><strong>${i + 1}. ${result.correct[i] ? '答對' : '再想想'}：${esc(q.options[q.answer])}</strong><br>${esc(q.explanation)}</p>`).join('')
        : `<p>還有 ${result.missing} 題未作答，請完成後再看解析。</p>`;
      feedback.focus();
    });
    form.addEventListener('reset', () => { feedback.textContent = ''; });
    form.addEventListener('change', () => { feedback.textContent = ''; });
  }

  function injectGuideDrawer() {
    if (!isRegSubPage() || document.getElementById('practiceGuideDrawer')) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="offcanvas offcanvas-end" tabindex="-1" id="practiceGuideDrawer" aria-labelledby="practiceGuideDrawerLabel">
        <div class="offcanvas-header bg-light border-bottom">
          <div>
            <h5 class="offcanvas-title fw-bold mb-0" id="practiceGuideDrawerLabel">
              練習說明
            </h5>
            <div class="small text-muted" id="practiceDrawerSummary">載入中...</div>
          </div>
          <button type="button" class="btn-close" data-bs-dismiss="offcanvas" aria-label="關閉"></button>
        </div>
        <div class="offcanvas-body">
          <ul class="nav nav-tabs mb-3" role="tablist">
            <li class="nav-item" role="presentation">
              <button class="nav-link active" id="pg-missions-tab" data-bs-toggle="tab" data-bs-target="#pg-missions-pane" type="button" role="tab">操作練習</button>
            </li>
            <li class="nav-item" role="presentation">
              <button class="nav-link" id="pg-presets-tab" data-bs-toggle="tab" data-bs-target="#pg-presets-pane" type="button" role="tab">情境練習</button>
            </li>
            <li class="nav-item" role="presentation">
              <button class="nav-link" id="pg-matrix-tab" data-bs-toggle="tab" data-bs-target="#pg-matrix-pane" type="button" role="tab">衝堂 4×3 對照表</button>
            </li>
            <li class="nav-item" role="presentation">
              <button class="nav-link" id="pg-timeline-tab" data-bs-toggle="tab" data-bs-target="#pg-timeline-pane" type="button" role="tab">時程與規則速查</button>
            </li>
            <li class="nav-item" role="presentation">
              <button class="nav-link" id="pg-schedule-tab" data-bs-toggle="tab" data-bs-target="#pg-schedule-pane" type="button" role="tab" aria-controls="pg-schedule-pane" aria-selected="false">我的課表</button>
            </li>
            <li class="nav-item" role="presentation">
              <button class="nav-link" id="pg-quiz-tab" data-bs-toggle="tab" data-bs-target="#pg-quiz-pane" type="button" role="tab" aria-controls="pg-quiz-pane" aria-selected="false">規則小測驗</button>
            </li>
          </ul>
          <div class="tab-content">
            <div class="tab-pane fade show active" id="pg-missions-pane" role="tabpanel"></div>
            <div class="tab-pane fade" id="pg-presets-pane" role="tabpanel">${renderPresetsTab()}</div>
            <div class="tab-pane fade" id="pg-matrix-pane" role="tabpanel"></div>
            <div class="tab-pane fade" id="pg-timeline-pane" role="tabpanel">${renderTimelineTab()}</div>
            <div class="tab-pane fade" id="pg-schedule-pane" role="tabpanel" aria-labelledby="pg-schedule-tab">${renderScheduleTab()}</div>
            <div class="tab-pane fade" id="pg-quiz-pane" role="tabpanel" aria-labelledby="pg-quiz-tab">${renderQuizTab()}</div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(wrap.firstElementChild);

    // 委派點擊與選單事件（避免內嵌字串逃脫風險）
    const drawer = document.getElementById('practiceGuideDrawer');
    initGuideExercises();
    drawer.addEventListener('click', function (e) {
      const preset = e.target.closest('[data-load-preset]');
      if (preset && window.practiceLoadPreset) {
        if (confirm('要清除目前練習紀錄並載入此情境包嗎？')) {
          window.practiceLoadPreset(preset.dataset.loadPreset);
        }
        return;
      }
      const sw = e.target.closest('[data-switch-stage]');
      if (sw && window.practiceSetStage) {
        window.practiceSetStage(sw.dataset.switchStage);
        return;
      }
      const lv = e.target.closest('[data-switch-level]');
      if (lv && window.practiceSetLevel) {
        window.practiceSetLevel(lv.dataset.switchLevel);
        return;
      }
      const fill = e.target.closest('[data-fill-kind]');
      if (fill) {
        handleOneClickFill(fill.dataset.fillKind, fill.dataset.fillCode, fill.dataset.fillReason);
        return;
      }
      const cell = e.target.closest('[data-cm-result]');
      if (cell) {
        matrixState = { drop: cell.dataset.cmDrop, add: cell.dataset.cmAdd, result: cell.dataset.cmResult };
        refreshMatrixPane();
      }
    });
    drawer.addEventListener('change', function (e) {
      if (e.target.id === 'cmDropSel') { matrixState.drop = e.target.value; refreshMatrixPane(); }
      if (e.target.id === 'cmAddSel') { matrixState.add = e.target.value; refreshMatrixPane(); }
      if (e.target.id === 'cmResultSel') { matrixState.result = e.target.value; refreshMatrixPane(); }
    });

    refreshMatrixPane();
  }

  function refreshMatrixPane() {
    const pane = document.getElementById('pg-matrix-pane');
    if (pane) pane.innerHTML = renderMatrixTab();
  }

  function handleOneClickFill(kind, code, reason) {
    const S = window.PracticeStore ? window.PracticeStore.get() : null;
    if (kind === 'csl' && S && S.stage !== 'overlap' && S.stage !== 'adddrop') {
      if (confirm('操作「登記清單」需在「0 併行(第4-6天)」階段，要立即切換並重新載入嗎？')) {
        window.practiceSetStage('overlap');
      }
      return false;
    }
    if ((kind === 'cal' || kind === 'cdl') && S && S.stage !== 'register' && S.stage !== 'overlap') {
      if (confirm('目前不在登記或併行階段，要立即切換到「1 登記」階段並重新載入嗎？')) {
        window.practiceSetStage('register');
      }
      return false;
    }
    const tabBtn = document.getElementById(kind + 'LoadBtn');
    if (tabBtn) tabBtn.click();
    const tb = document.getElementById(kind + 'AddTB');
    if (tb) tb.value = code;
    if (kind === 'csl') {
      const cb = document.getElementById('cslAddCB');
      if (cb) cb.checked = true;
    } else {
      const rtb = document.getElementById(kind + 'AddReasonTB');
      if (rtb) rtb.value = reason;
    }
    const offcanvasEl = document.getElementById('practiceGuideDrawer');
    if (offcanvasEl && window.bootstrap) {
      const oc = bootstrap.Offcanvas.getInstance(offcanvasEl) || new bootstrap.Offcanvas(offcanvasEl);
      oc.hide();
    }
    if (tb) {
      tb.scrollIntoView({ behavior: 'smooth', block: 'center' });
      tb.focus();
    }
    const targetName = kind === 'csl' ? '登記' : kind === 'cal' ? '加簽' : '退課';
    // 帶入提示留在欄位旁，避免浮動提示蓋住手機的送出按鈕。
    document.getElementById('practiceFillNotice')?.remove();
    if (tb && tb.parentElement) {
      const notice = document.createElement('p');
      notice.id = 'practiceFillNotice';
      notice.setAttribute('role', 'status');
      notice.textContent = `已帶入 ${code}。${kind === 'cal' && !reason ? '請填寫理由後送出。' : `請按「加入我的${targetName}清單」。`}`;
      tb.parentElement.appendChild(notice);
      const clear = () => notice.remove();
      tb.addEventListener('input', clear, { once: true });
      document.getElementById(kind + 'AddBtn')?.addEventListener('click', clear, { once: true });
    }
    return Boolean(tb);
  }

  // 等官方初始化選課階段／預設分頁完成後帶入；切換階段重載時保留 query。
  function initQueryFill() {
    if (!isRegSubPage()) return;
    const url = new URL(window.location.href);
    const values = [...url.searchParams.getAll('fillCal'), ...url.searchParams.getAll('fillCsl')];
    if (!values.length) return;
    const kind = url.searchParams.has('fillCal') ? 'cal' : 'csl';
    const code = values[0];
    const clearQuery = () => {
      url.searchParams.delete('fillCal');
      url.searchParams.delete('fillCsl');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    };
    if (values.length !== 1 || !/^\d{9}$/.test(code) || !window.PracticeStore || !window.PracticeStore.course(code)) {
      clearQuery();
      showToast('無法帶入科號', '請從課程查詢頁選擇一門有效課程。', 'warning');
      return;
    }
    if (typeof loadCourseAndRole !== 'function') return;
    loadCourseAndRole(() => {
      if (handleOneClickFill(kind, code, '')) clearQuery();
    });
  }

  function initOverlapTools() {
    const container = document.getElementById('cslDiv');
    if (!container || !window.PracticeStore) return;
    const apply = () => {
      if (!window.PracticeStore.isAddDropOpen()) return;
      // 官方腳本在併行階段隱藏此區；練習版額外顯示，並明確標示延伸工具。
      const batch = document.getElementById('practiceCslBatchBlock');
      const sequence = document.getElementById('cslSeqDiv');
      if (batch) batch.style.display = 'block';
      if (sequence) sequence.style.display = 'block';
      container.querySelectorAll('#cslTable th:first-child, #cslTable td:first-child').forEach(cell => cell.style.removeProperty('display'));
      const saveButton = document.getElementById('cslSeqSaveBtn');
      const dragging = saveButton && !saveButton.classList.contains('d-none');
      const rows = [...container.querySelectorAll('#cslSortable tr')];
      rows.forEach((row, index) => {
        row.draggable = Boolean(dragging);
        let actions = row.querySelector('.practice-order-actions');
        if (!dragging) { if (actions) actions.remove(); return; }
        if (!actions) {
          actions = document.createElement('div');
          actions.className = 'practice-order-actions';
          const code = row.cells[1].textContent.trim();
          ['up', 'down'].forEach(direction => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'btn btn-sm btn-outline-secondary';
            button.dataset.orderMove = direction;
            button.textContent = direction === 'up' ? '上移' : '下移';
            button.setAttribute('aria-label', `將 ${code} ${direction === 'up' ? '上移' : '下移'}一位`);
            actions.appendChild(button);
          });
          row.cells[row.cells.length - 1].appendChild(actions);
        }
        actions.querySelector('[data-order-move="up"]').disabled = index === 0;
        actions.querySelector('[data-order-move="down"]').disabled = index === rows.length - 1;
      });
    };
    container.addEventListener('click', e => {
      const button = e.target.closest('[data-order-move]');
      if (!button) return;
      const row = button.closest('tr');
      const other = button.dataset.orderMove === 'up' ? row.previousElementSibling : row.nextElementSibling;
      if (!other) return;
      if (button.dataset.orderMove === 'up') row.parentNode.insertBefore(row, other);
      else row.parentNode.insertBefore(other, row);
      container.querySelectorAll('#cslSortable tr').forEach((item, index) => { item.cells[0].textContent = index + 1; });
    });
    if (typeof MutationObserver !== 'undefined') new MutationObserver(apply).observe(container, { childList: true, subtree: true });
    apply();
  }

  function initExternalStateNotice() {
    if (!isRegSubPage()) return;
    const key = CFG.storageKey || 'nccu-adddrop-practice-v3';
    let seen = localStorage.getItem(key);
    const check = () => {
      const current = localStorage.getItem(key);
      if (current === seen) return;
      seen = current;
      if (document.getElementById('practiceExternalUpdate')) return;
      const notice = document.createElement('div');
      notice.id = 'practiceExternalUpdate';
      notice.className = 'alert alert-warning m-3';
      notice.setAttribute('role', 'alert');
      const text = document.createElement('p');
      text.textContent = '其他分頁已更新練習資料，目前清單可能過期。未送出的輸入仍保留在此頁；重新載入會清除這些輸入並同步最新資料。';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-warning';
      button.textContent = '重新載入最新資料';
      button.addEventListener('click', () => window.location.reload());
      notice.append(text, button);
      const nav = document.getElementById('mainNav');
      if (nav) nav.insertAdjacentElement('afterend', notice);
      else document.body.prepend(notice);
    };
    window.addEventListener('storage', e => { if (e.key === key || e.key === null) check(); });
    window.addEventListener('focus', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('practice:updated', () => { seen = localStorage.getItem(key); });
  }

  // ---------------- 即時狀態列（頁尾）與任務進度同步 ----------------
  function refreshLiveState() {
    if (!window.PracticeStore) return;
    const S = window.PracticeStore.get();
    const credits = window.PracticeStore.totalCredits();
    const registerCount = document.getElementById('cslTotalCnt');
    const waitingCount = document.getElementById('wlTotalCnt');
    if (registerCount) registerCount.textContent = S.csl.length;
    if (waitingCount) waitingCount.textContent = S.wl.length;
    const rules = CFG.rules || {};
    const cMax = rules.creditMax ?? 25;
    const cMin = rules.creditMin ?? 12;
    const addLimit = window.PracticeStore.activeLimit ? window.PracticeStore.activeLimit() : (rules.changeLimit ?? 6);
    const stu = window.PracticeStore.activeStudent ? window.PracticeStore.activeStudent() : { label: '學士班' };
    const stageLabel = (window.PracticeStore.STAGES[S.stage] || {}).label || S.stage;

    const strip = document.getElementById('practiceLiveStatus');
    if (strip) {
      const lowCls = credits < cMin ? 'text-danger fw-bold' : '';
      const shortStage = { adddrop: '加退選', overlap: '併行', register: '登記', review: '教師審核', confirm: '學生確認' }[S.stage] || stageLabel;
      strip.innerHTML =
        `<span class="practice-current-stage">階段：${esc(shortStage)}</span>` +
        `<span>${esc(stu.label || (S.level === 'grad' ? '碩博班' : '學士班'))}</span>` +
        `<span class="${lowCls}">學分 <strong>${credits}</strong> / ${cMax}（下限 ${cMin}）</span>` +
        `<span>已加簽 ${S.addDone} / ${addLimit} 門</span>` +
        `<span>已退課 ${S.dropDone} 門</span>` +
        (lowCls ? `<span class="${lowCls}">低於學分下限</span>` : '');
    }

    if (isRegSubPage()) {
      const { html, doneCount } = renderMissionsHtml(S);
      const pane = document.getElementById('pg-missions-pane');
      if (pane) pane.innerHTML = html;
      const badge = document.getElementById('practiceMissionBadge');
      if (badge) badge.textContent = `${doneCount}/${MISSIONS.length}`;
      const summary = document.getElementById('practiceDrawerSummary');
      if (summary) summary.textContent = `已完成 ${doneCount} / ${MISSIONS.length} 項情境・目前學分 ${credits} / ${cMax}`;
    }
  }

  // ---------------- Toast 提示（自動重試成功 / 一鍵填入） ----------------
  function ensureToastContainer() {
    let c = document.getElementById('practiceToastContainer');
    if (!c) {
      c = document.createElement('div');
      c.id = 'practiceToastContainer';
      c.className = 'toast-container';
      document.body.appendChild(c);
      syncFooterOffset();
    }
    return c;
  }

  function showToast(title, body, variant) {
    if (!window.bootstrap || !bootstrap.Toast) return;
    const container = ensureToastContainer();
    const headerCls = variant === 'success' ? 'bg-success text-white' : variant === 'warning' ? 'bg-warning text-dark' : 'bg-primary text-white';
    const toastEl = document.createElement('div');
    toastEl.className = 'toast shadow';
    toastEl.setAttribute('role', 'status');
    toastEl.innerHTML = `
      <div class="toast-header ${headerCls}">
        <strong class="me-auto">${esc(title)}</strong>
        <button type="button" class="btn-close ${variant === 'warning' ? '' : 'btn-close-white'}" data-bs-dismiss="toast" aria-label="關閉"></button>
      </div>
      <div class="toast-body small">${esc(body)}</div>`;
    container.appendChild(toastEl);
    const t = new bootstrap.Toast(toastEl, { delay: 6500 });
    toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
    t.show();
  }

  function syncQuotaNotice() {
    const el = document.getElementById('practiceQuotaNotice');
    if (!el) return;
    const sem = (CFG.meta && CFG.meta.semesterShort) || '115/2';
    const cMax = (CFG.rules && CFG.rules.creditMax) ?? 25;
    const cMin = (CFG.rules && CFG.rules.creditMin) ?? 12;
    el.textContent = `${sem}開放線上填問卷的科目數共8科、所填問卷份數共8份、初選加點總計800點。初選分發學分上限${cMax}學分，本學期修習學分上限${cMax}學分、下限${cMin}學分。`;
  }

  const FOOTER_KEY = 'nccu-practice-footer-collapsed';
  function syncFooterOffset() {
    const footer = document.getElementById('practiceFooter');
    if (!footer) return;
    const h = Math.ceil(footer.getBoundingClientRect().height);
    document.body.style.paddingBottom = `${h + 16}px`;
    const toast = document.getElementById('practiceToastContainer');
    if (toast) toast.style.bottom = `${h + 12}px`;
  }
  function initFooterToggle() {
    const footer = document.getElementById('practiceFooter');
    const btn = document.getElementById('togglePracticeFooterBtn');
    if (!footer || !btn) return;
    const saved = sessionStorage.getItem(FOOTER_KEY);
    const shouldCollapse = saved === '1' || (saved === null && window.innerWidth < 768);
    footer.classList.toggle('is-footer-collapsed', shouldCollapse);
    btn.textContent = shouldCollapse ? '練習設定' : '收合設定';
    btn.setAttribute('aria-expanded', shouldCollapse ? 'false' : 'true');
    syncFooterOffset();
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => syncFooterOffset()).observe(footer);
    }
    window.addEventListener('resize', syncFooterOffset);
    // 點擊中捲動會讓 pointerup 落到其他元素，取消原本的 click。
    // 指標操作沿用使用者點擊位置，鍵盤／程式焦點仍避讓固定導覽與頁尾。
    let pointerFocusTarget = null;
    document.addEventListener('pointerdown', e => { pointerFocusTarget = e.target; }, true);
    document.addEventListener('pointerup', () => { setTimeout(() => { pointerFocusTarget = null; }, 0); }, true);
    document.addEventListener('pointercancel', () => { pointerFocusTarget = null; }, true);
    document.addEventListener('focusin', e => {
      if (pointerFocusTarget && e.target.contains(pointerFocusTarget)) return;
      if (!e.target.matches('input, select, textarea, button, a[href]') || !e.target.closest('#practiceMainContent')) return;
      const rect = e.target.getBoundingClientRect();
      const nav = document.getElementById('mainNav');
      const top = nav ? nav.getBoundingClientRect().bottom : 0;
      if (rect.bottom > footer.getBoundingClientRect().top - 8 || rect.top < top + 8) {
        e.target.scrollIntoView({ block: 'center', behavior: 'auto' });
      }
    });
    btn.addEventListener('click', function () {
      const collapsed = footer.classList.toggle('is-footer-collapsed');
      sessionStorage.setItem(FOOTER_KEY, collapsed ? '1' : '0');
      this.textContent = collapsed ? '練習設定' : '收合設定';
      this.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      syncFooterOffset();
      if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(syncFooterOffset);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    injectBanner();
    injectSpecModal();
    injectGuideDrawer();
    syncQuotaNotice();
    refreshLiveState();
    initFooterToggle();
    initQueryFill();
    initExternalStateNotice();
    initOverlapTools();

    window.addEventListener('practice:updated', refreshLiveState);
    window.addEventListener('storage', refreshLiveState);
    window.addEventListener('practice:autoretried', e => {
      const codes = (e.detail && e.detail.codes) || [];
      if (!codes.length) return;
      const names = codes.map(c => {
        const info = window.PracticeStore && window.PracticeStore.course(c);
        return info ? `${c} ${info.name}` : c;
      }).join('、');
      showToast('加簽已完成', `限制解除後已加選：${names}。可至加簽清單查看。`, 'success');
    });
  });

  window.PracticeUI = { quiz: { questions: QUIZ, grade: gradeQuiz }, initQueryFill, refresh: refreshLiveState, showToast, syncFooterOffset };
})();
