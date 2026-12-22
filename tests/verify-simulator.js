/**
 * 政大選課練習模擬器 — 零依賴自動化驗證套件（Node.js 內建模組）
 * 用法：node tests/verify-simulator.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

function createSandbox(clock) {
  const storage = {};
  const events = [];
  let lastBlobText = '';
  const ctx = {
    ...(clock ? { Date: class extends Date { static now() { return clock.value; } } } : {}),
    console,
    setTimeout: fn => fn(),
    Blob: class { constructor(parts) { lastBlobText = parts.join(''); } },
    URL: { createObjectURL: () => 'blob:mock' },
    FormData: class {
      constructor(e = {}) { this._e = e; }
      get(k) { return this._e[k] ?? null; }
      getAll(k) { return this._e[k] != null ? [].concat(this._e[k]) : []; }
    },
    Response: class {
      constructor(body, init) { this._body = body; this.ok = true; this.headers = init && init.headers; }
      text() { return Promise.resolve(this._body); }
      json() { return Promise.resolve(JSON.parse(this._body)); }
    },
    CustomEvent: class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } },
    localStorage: {
      getItem: k => storage[k] ?? null,
      setItem: (k, v) => { storage[k] = String(v); },
      removeItem: k => { delete storage[k]; },
    },
    location: { reload: () => {} },
    document: {
      addEventListener: () => {},
      getElementById: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ click: () => {}, href: '', download: '' }),
    },
    XMLHttpRequest: function () {},
    _storage: storage,
    _events: events,
    _getLastBlobText: () => lastBlobText,
  };
  ctx.XMLHttpRequest.prototype = { open: () => {}, send: () => {} };
  ctx.window = ctx;
  ctx.window.fetch = () => Promise.reject(new Error('unexpected realFetch'));
  ctx.window.dispatchEvent = ev => {
    events.push({ type: ev.type, detail: ev.detail, persisted: storage['nccu-adddrop-practice-v3'] ? JSON.parse(storage['nccu-adddrop-practice-v3']) : null });
  };

  vm.createContext(ctx);
  vm.runInContext(read('Scripts/data/courses.js'), ctx);
  vm.runInContext(read('Scripts/simulator-config.js'), ctx);
  vm.runInContext(read('Scripts/data/data.js'), ctx);
  vm.runInContext(read('Scripts/mock-server.js'), ctx);
  return ctx;
}

async function snapshotForm(ctx, view, fields = {}) {
  const html = await (await ctx.fetch('/RegCourseMVCD/Main/' + view)).text();
  const match = html.match(/name="practiceSnapshot" value="([^"]*)"/);
  assert(match, 'Missing list snapshot in ' + view);
  const value = match[1].replace(/&(amp|lt|gt|quot|#39);/g, (_, entity) =>
    ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[entity]));
  return new ctx.FormData({ ...fields, practiceSnapshot: value });
}

async function main() {
  console.log('Running NCCU Add/Drop Simulator Verification Suite...\n');

  const ctx = createSandbox();
  const catalog = vm.runInContext('COURSE_CATALOG', ctx);
  const P = ctx.window.PracticeStore;
  const api = (name, body) => ctx.window.fetch('/RegCourseMVCD/Main/' + name, { body });

  await test('Static: all course codes in practice-ui.js exist in merged catalog', () => {
    const uiSrc = read('Scripts/practice-ui.js');
    const codes = [...new Set(uiSrc.match(/\b\d{9}\b/g) || [])];
    const missing = codes.filter(c => !catalog[c]);
    assert.strictEqual(missing.length, 0, 'Missing codes: ' + missing.join(', '));
  });

  await test('Static: all local relative assets and links exist on disk', () => {
    const htmlFiles = ['index.html', 'Home/Index.html', 'Main/RegSub.html', 'Teacher/index.html', 'Qry/index.html'];
    const missing = [];
    for (const hf of htmlFiles) {
      const html = read(hf);
      const dir = path.dirname(path.join(ROOT, hf));
      const re = /(?:src|href)="([^"]+)"/g;
      let m;
      while ((m = re.exec(html))) {
        const val = m[1];
        if (/^(https?:|mailto:|javascript:|#|\/RegCourseMVCD\/)/i.test(val)) continue;
        const resolved = path.resolve(dir, val.split('#')[0].split('?')[0]);
        if (!fs.existsSync(resolved)) missing.push(`${hf} -> ${val}`);
      }
    }
    assert.strictEqual(missing.length, 0, 'Missing paths: ' + missing.join(', '));
    assert(fs.existsSync(path.join(ROOT, 'favicon.ico')), 'favicon.ico missing');
    assert(fs.existsSync(path.join(ROOT, 'favicon.svg')), 'favicon.svg missing');
  });

  await test('Static: inline JavaScript parses and all four pages share one custom asset cache version', () => {
    const versions = new Set();
    for (const file of ['Home/Index.html', 'Main/RegSub.html', 'Teacher/index.html', 'Qry/index.html']) {
      const html = read(file);
      for (const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
        new vm.Script(match[1], { filename: file });
      }
      const assets = [...html.matchAll(/(?:src|href)="([^"?]+(?:practice\.css|login\.css|simulator-config\.js|mock-server\.js|practice-ui\.js|data\/data\.js))([^" ]*)"/g)];
      assert(assets.length >= 3, 'Missing custom assets in ' + file);
      for (const asset of assets) {
        assert(/^\?v=\d+\.\d+(?:\.\d+)?$/.test(asset[2]), 'Missing cache version: ' + asset[1]);
        versions.add(asset[2]);
      }
    }
    assert.strictEqual(versions.size, 1, 'Custom asset cache versions differ between pages');
  });

  await test('Static: MISSIONS use SIMULATOR_CONFIG message constants', () => {
    const uiSrc = read('Scripts/practice-ui.js');
    const missionsBlock = uiSrc.slice(uiSrc.indexOf('const MISSIONS ='), uiSrc.indexOf('const MATRIX_ROWS ='));
    assert(!missionsBlock.includes("'課程已成功加簽'"), 'Hardcoded ADD_OK in MISSIONS');
    assert(!missionsBlock.includes("'退課成功'"), 'Hardcoded DROP_OK in MISSIONS');
  });

  await test('Core: csView displays 不得退選 note for 206050002', async () => {
    P.reset();
    const html = await (await api('_CoursesSelected')).text();
    assert(html.includes('不得退選，可申請退課後洽開課單位或教師審核'));
  });

  await test('Core: swap-retry preset, 退選成功 modal, separate counts, and event-after-save', async () => {
    ctx._events.length = 0;
    assert(P.loadPreset('swap-retry'));
    const dropRes = await (await api('confirmCourseDelete', JSON.stringify({ colSub: '101067021' }))).json();
    assert(dropRes.alertMessage.includes('退選成功。'), dropRes.alertMessage);
    const ev = ctx._events.find(e => e.type === 'practice:autoretried');
    assert(ev, 'practice:autoretried should fire');
    assert.strictEqual(ev.persisted.cdl.find(x => x.code === '101067021').confirm, '退課成功');
    assert.strictEqual(ev.persisted.cal.find(x => x.code === '101067011').confirm, '課程已成功加簽');
    const calHtml = await (await api('_CourseAddingList')).text();
    const cdlHtml = await (await api('_CourseDeletingList')).text();
    assert(calHtml.includes('已異動科目數 1'), 'cal count should be 1');
    assert(cdlHtml.includes('已異動科目數 1'), 'cdl count should be 1');
  });

  await test('Core: conflict report includes 115 學年第 2 學期, 重疊節次, and sets downloadedConflicts', async () => {
    P.loadPreset('swap-retry');
    assert.strictEqual(P.get().downloadedConflicts, false);
    ctx.window.practiceDownloadConflicts();
    const txt = ctx._getLastBlobText();
    assert(txt.includes('115 學年第 2 學期'), 'missing semester');
    assert(txt.includes('重疊節次：三2,三3,三4'), 'missing overlap slots');
    assert.strictEqual(P.get().downloadedConflicts, true);
  });

  await test('Core: completed course cannot be re-applied in same stage', async () => {
    P.loadPreset('swap-retry');
    await api('confirmCourseDelete', JSON.stringify({ colSub: '101067021' }));
    P.setStage('register');
    const reAdd = await (await api('addCourseAddingList', new ctx.FormData({ calAddTB: '101067011', calAddReasonTB: 'x' }))).json();
    const reDrop = await (await api('addCourseDeletingList', new ctx.FormData({ cdlAddTB: '101067021', cdlAddReasonTB: 'x' }))).json();
    assert(reAdd.alertMessage.includes('本階段已完成'));
    assert(reDrop.alertMessage.includes('本階段已完成'));
  });

  await test('v1.2: dual-system overlap 17:00 allocation & priority reserve protection', () => {
    P.reset();
    P.setStage('overlap');
    // Without unchecking reserve: blocked
    const s0 = P.get();
    s0.csl.push({ code: '101067011', reserve: false, note: '' });
    ctx._storage['nccu-adddrop-practice-v3'] = JSON.stringify(s0);
    const blocked = P.runAllocation();
    assert.strictEqual(blocked.blocked.length, 1);

    // Preset overlap-swap-ready: reserve already unchecked, cal & cdl seeded
    assert(P.loadPreset('overlap-swap-ready'));
    const ok = P.runAllocation();
    assert.strictEqual(ok.enrolled.length, 1);
    const st = P.get();
    assert(st.selected.some(s => s.code === '101067011' && s.channel === '遞補分發'));
    assert(!st.selected.some(s => s.code === '101067021'));
    assert.strictEqual(st.cal.length, 0);
    assert.strictEqual(st.cdl.length, 0);
    assert(st.fdl.some(f => f.code === '101067021' && f.how.includes('擠退；遞補分發')));
    assert.strictEqual(st.log.filter(l => l.how.includes('加退選分發成功')).length, 2);
  });

  await test('v1.2: PE full-course waitlist & releaseSeat persists before event', async () => {
    P.reset();
    ctx._events.length = 0;
    await api('addCourseAddingList', new ctx.FormData({ calAddTB: '002348001', calAddReasonTB: '體育候補' }));
    P.review('cal', '002348001', true);
    assert.strictEqual(P.get().cal.find(r => r.code === '002348001').confirm, '核定同意，候補中：課程人數已額滿。');
    P.releaseSeat('002348001');
    const ev = ctx._events.find(e => e.type === 'practice:autoretried');
    assert(ev && ev.persisted.cal.find(r => r.code === '002348001').confirm === '課程已成功加簽');
  });

  await test('v1.2: 6 rigid restrictions, grad/undergrad toggle, PE/defense 3-cap, reason charset', async () => {
    P.reset();
    for (const code of ['206075001', '921001001', '041999001', '781001001', '601999001', '206050091']) {
      const r = await (await api('addCourseAddingList', new ctx.FormData({ calAddTB: code, calAddReasonTB: 'ok' }))).json();
      assert.strictEqual(r.alertTag, '1', `${code} should be blocked`);
    }
    P.setLevel('grad');
    assert.strictEqual(P.activeLimit(), 4);
    const allowed = await (await api('addCourseAddingList', new ctx.FormData({ calAddTB: '921001001', calAddReasonTB: '碩班' }))).json();
    assert.strictEqual(allowed.alertTag, '0');
    const badReason = await (await api('addCourseAddingList', new ctx.FormData({ calAddTB: '206057001', calAddReasonTB: 'hi<script>' }))).json();
    assert.strictEqual(badReason.alertTag, '1');
    for (const c of ['003001001', '003002001', '003003001']) {
      const r = await (await api('addCourseAddingList', new ctx.FormData({ calAddTB: c, calAddReasonTB: 'def' }))).json();
      assert.strictEqual(r.alertTag, '0');
    }
    const def4 = await (await api('addCourseAddingList', new ctx.FormData({ calAddTB: '003004001', calAddReasonTB: 'def4' }))).json();
    assert.strictEqual(def4.alertTag, '1');
  });

  await test('v1.3: credit-cap-retry preset auto-retries on drop & quota-and-under-credit triggers warnings', async () => {
    assert(P.loadPreset('credit-cap-retry'));
    assert.strictEqual(P.totalCredits(), 24);
    assert.strictEqual(P.get().cal.find(r => r.code === '000219022').confirm, '核定同意，待完成加簽：超過學分上限。退課成功後將自動重試。');
    await api('confirmCourseDelete', JSON.stringify({ colSub: '101066001' }));
    assert.strictEqual(P.get().cal.find(r => r.code === '000219022').confirm, '課程已成功加簽');

    assert(P.loadPreset('quota-and-under-credit'));
    const addErr = await (await api('confirmCourseAdd', JSON.stringify({ colSub: '206057001' }))).json();
    assert(addErr.alertMessage.includes('上限'), addErr.alertMessage);
    const dropWarn = await (await api('confirmCourseDelete', JSON.stringify({ colSub: '101066001' }))).json();
    assert(dropWarn.alertMessage.includes('低於學分下限。'), dropWarn.alertMessage);
  });

  await test('v1.3: teacher previewApproveOutcome & undoReview reverse instant drop cleanly', () => {
    assert(P.loadPreset('double-loss-trap'));
    assert(P.previewApproveOutcome('cdl', '206050002').includes('立即退選'));
    P.review('cdl', '206050002', true);
    assert(!P.get().selected.some(s => s.code === '206050002'));
    assert.strictEqual(P.get().dropDone, 1);
    assert(P.undoReview('cdl', '206050002'));
    assert(P.get().selected.some(s => s.code === '206050002'));
    assert.strictEqual(P.get().dropDone, 0);
    assert.strictEqual(P.get().cdl.find(r => r.code === '206050002').result, '');
  });

  await test('v1.3: auditCoursesSelected report and stlView timetable conflict overlay', async () => {
    assert(P.loadPreset('credit-cap-retry'));
    const audit = await (await api('checkCoursesSelected')).json();
    assert(audit.alertMessage.includes('24 學分') && audit.alertMessage.includes('待重試加簽 1 門'), audit.alertMessage);
    assert(P.loadPreset('swap-retry'));
    const stlHtml = await (await api('_StuTimeList')).text();
    assert(stlHtml.includes('practiceStlPreviewCB') && stlHtml.includes('衝堂・待加簽') && stlHtml.includes('申請退課中'));
    P.toggleTimetablePreview(false);
    const plainHtml = await (await api('_StuTimeList')).text();
    assert(!plainHtml.includes('衝堂・待加簽'));
  });

  await test('v1.3: shared SIMULATOR_CONFIG.clashCourses works across modules', () => {
    const clashFn = ctx.window.SIMULATOR_CONFIG.clashCourses;
    assert(clashFn('101067011', '101067021', catalog).includes('科目衝堂'));
    assert(clashFn('002348001', '002362021', catalog).includes('必修體育衝突'));
    assert.strictEqual(clashFn('002348001', '206050002', catalog), null);
  });

  await test('v1.4: confirm selected results reflects persisted credits and under-credit warning', async () => {
    P.reset();
    const normal = await (await api('confirmCourseSelected')).json();
    assert.strictEqual(normal.success, true);
    assert.strictEqual(normal.alertTag, '1');
    assert(normal.alertMessage.includes(`${P.get().selected.length} 門課`));
    assert(normal.alertMessage.includes(`${P.totalCredits()} 學分`));
    assert(!normal.alertMessage.includes('皆不採計'));
    const state = P.get();
    state.selected = [];
    ctx._storage[ctx.SIMULATOR_CONFIG.storageKey] = JSON.stringify(state);
    const low = await (await api('confirmCourseSelected')).json();
    assert(low.alertMessage.includes('0 門課，共 0 學分'));
    assert(low.alertMessage.includes('本學期修課之學分成績皆不採計'));
  });

  await test('v1.4: batch import replaces, deduplicates, validates, and respects stage and shared 50 cap', async () => {
    P.reset();
    const key = ctx.SIMULATOR_CONFIG.storageKey;
    const form = value => new ctx.FormData({ cslAddBatchTB: value });
    const blocked = await (await api('addBatchCourseSelectingList', form('002348001'))).json();
    assert(blocked.alertMessage.includes('併行'));
    assert.strictEqual(P.get().csl.length, 0);
    P.setStage('overlap');
    let state = P.get();
    const available = Object.keys(catalog).filter(code => !catalog[code].ended && !state.selected.some(s => s.code === code));
    const ended = Object.keys(catalog).find(code => catalog[code].ended);
    const [waiting, first, second, old] = available;
    state.wl = [{ code: waiting, reserve: true, note: '保留候補' }];
    state.csl = [{ code: old, reserve: true, note: '舊登記' }];
    ctx._storage[key] = JSON.stringify(state);
    const imported = await (await api('addBatchCourseSelectingList', form(
      `${first}, ${second}\n${first}，${waiting}\t${state.selected[0].code} ${ended} 999999999 123 bad`
    ))).json();
    assert.strictEqual(imported.alertTag, '1');
    assert(imported.alertMessage.includes('匯入 2 門，略過 7 筆'), imported.alertMessage);
    assert.strictEqual(P.get().csl.map(x => x.code).join(','), [first, second].join(','));
    assert.strictEqual(P.get().wl[0].note, '保留候補');
    assert(P.get().csl.every(x => x.reserve === false));
    const before = JSON.stringify(P.get().csl);
    await api('addBatchCourseSelectingList', form('  \n '));
    assert.strictEqual(JSON.stringify(P.get().csl), before);
    await api('addBatchCourseSelectingList', form(available.join(' ')));
    assert.strictEqual(P.get().csl.length + P.get().wl.length, 50);
    assert.strictEqual(new Set(P.get().csl.map(x => x.code)).size, 49);
    await api('addBatchCourseSelectingList', form('bad'));
    assert.strictEqual(P.get().csl.length, 0);
    assert.strictEqual(P.get().wl.length, 1);
  });

  await test('v1.4: csl ranks use original row IDs across dragging, deletion, reserves, and missing fields', async () => {
    P.reset();
    P.setStage('overlap');
    const codes = ['002348001', '032002021', '101067011'];
    for (const code of codes) await api('addCourseSelectingList', new ctx.FormData({ cslAddTB: code }));
    const html = await (await api('_CourseSelectingList')).text();
    assert(html.includes('<tbody id="cslSortable">') && html.includes('<tr data-id="3">'));
    await api('saveCourseSelectingList', await snapshotForm(ctx, '_CourseSelectingList', {
      cslSeqDDL1: '3', cslSeqDDL2: '1', cslSeqDDL3: '2', cslReserveCB: codes[2],
    }));
    assert.strictEqual(P.get().csl.map(x => x.code).join(','), [codes[1], codes[2], codes[0]].join(','));
    assert.strictEqual(P.get().csl[1].reserve, true);
    await api('saveCourseSelectingList', await snapshotForm(ctx, '_CourseSelectingList', {
      cslSeqDDL1: '3', cslSeqDDL2: '2', cslSeqDDL3: '1', cslDelCB: codes[2], cslReserveCB: codes[0],
    }));
    assert.strictEqual(P.get().csl.map(x => x.code).join(','), [codes[0], codes[1]].join(','));
    assert.strictEqual(P.get().csl[0].reserve, true);
    await api('saveCourseSelectingList', await snapshotForm(ctx, '_CourseSelectingList', { cslSeqDDL1: '-1', cslSeqDDL2: 'NaN' }));
    assert.strictEqual(P.get().csl.map(x => x.code).join(','), [codes[0], codes[1]].join(','));
  });

  await test('v1.4: full allocation preserves old course and applications until a seat is released', () => {
    P.loadPreset('overlap-swap-ready');
    const state = P.get();
    state.fullCourses.push('101067011'); // 一般課也必須遵守額滿狀態
    ctx._storage[ctx.SIMULATOR_CONFIG.storageKey] = JSON.stringify(state);
    const result = P.runAllocation();
    assert.strictEqual(result.enrolled.length, 0);
    assert.strictEqual(result.blocked.length, 1);
    let saved = P.get();
    assert(saved.selected.some(s => s.code === '101067021'));
    assert.strictEqual(saved.cal.length, state.cal.length);
    assert.strictEqual(saved.cdl.length, state.cdl.length);
    assert(saved.wl.some(s => s.code === '101067011'));
    assert(saved.fdl.some(s => s.code === '101067011' && s.how.includes('額滿')));
    assert.strictEqual(P.runAllocation().enrolled.length, 0);
    saved = P.get();
    assert.strictEqual(saved.wl.length, 1);
    saved.fullCourses = saved.fullCourses.filter(code => code !== '101067011');
    ctx._storage[ctx.SIMULATOR_CONFIG.storageKey] = JSON.stringify(saved);
    assert.strictEqual(P.runAllocation().enrolled.length, 1);
    assert.strictEqual(P.get().wl.length, 0);
  });

  await test('v1.4: save selected retries approved adds, persists before event, and warns after final credits', async () => {
    P.loadPreset('swap-retry');
    P.setStage('overlap');
    let state = P.get();
    const form = {};
    state.selected.forEach((s, i) => { form['csReserveCB' + (i + 1)] = 'true'; });
    const row = state.selected.findIndex(s => s.code === '101067021') + 1;
    form['csDropCB' + row] = 'true';
    ctx._events.length = 0;
    const result = await (await api('saveCoursesSelected', await snapshotForm(ctx, '_CoursesSelected', form))).json();
    assert(result.alertMessage.includes('已退選'));
    const event = ctx._events.find(e => e.type === 'practice:autoretried');
    assert(event && event.persisted.cal.some(r => r.code === '101067011' && r.confirm === '課程已成功加簽'));
    assert(!event.persisted.selected.some(s => s.code === '101067021'));
    assert.strictEqual(event.persisted.cdl.length, 0);
    P.loadPreset('quota-and-under-credit');
    P.setStage('overlap');
    state = P.get();
    const dropRow = state.selected.findIndex(s => s.code === '101066001') + 1;
    const low = await (await api('saveCoursesSelected', await snapshotForm(ctx, '_CoursesSelected', { ['csDropCB' + dropRow]: 'true' }))).json();
    assert(low.alertMessage.includes('本學期修課之學分成績皆不採計'));
  });

  await test('v1.4: Qry renders all list badges and updates on storage, including reset and corrupt data', () => {
    const elements = {};
    const listeners = {};
    const element = id => elements[id] || (elements[id] = { value: '', textContent: '', innerHTML: '', addEventListener() {} });
    const qry = {
      window: null, console, Set, INITIAL_SELECTED: [{ code: '101066001' }],
      COURSE_CATALOG: catalog, DAYS: [], PERIODS: [],
      bootstrap: { Modal: class {} },
      document: { getElementById: element, querySelectorAll: () => [] },
      localStorage: ctx.localStorage,
      SIMULATOR_CONFIG: ctx.SIMULATOR_CONFIG,
      addEventListener: (name, fn) => { listeners[name] = fn; },
    };
    qry.window = qry;
    vm.createContext(qry);
    const scripts = [...read('Qry/index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.strictEqual(scripts.length, 1);
    ctx.localStorage.setItem(ctx.SIMULATOR_CONFIG.storageKey, JSON.stringify({
      selected: [{ code: '101066001' }], cal: [{ code: '101067011' }], cdl: [{ code: '101066001' }],
    }));
    vm.runInContext(scripts[0][1], qry);
    const row = code => element('rows').innerHTML.split('<tr>').find(s => s.includes('<div>' + code + '</div>'));
    assert(row('101066001').includes('已選上') && row('101066001').includes('已在退課清單'));
    assert(row('101067011').includes('已在加簽清單'));
    assert(!row('101067011').includes('?fillCal='));
    assert(row('101067011').includes('?fillCsl=101067011'));
    assert(!row('101066001').includes('?fillCal=') && !row('101066001').includes('?fillCsl='));
    const ended = Object.keys(catalog).find(code => catalog[code].ended);
    assert(!row(ended).includes('?fillCal=') && !row(ended).includes('?fillCsl='));
    ctx.localStorage.setItem(ctx.SIMULATOR_CONFIG.storageKey, JSON.stringify({ selected: [], cal: [], cdl: [] }));
    listeners.storage({ key: ctx.SIMULATOR_CONFIG.storageKey });
    assert(!element('rows').innerHTML.includes('已選上'));
    assert(!element('rows').innerHTML.includes('已在加簽清單'));
    assert(!element('rows').innerHTML.includes('已在退課清單'));
    ctx.localStorage.removeItem(ctx.SIMULATOR_CONFIG.storageKey);
    listeners.storage({ key: null });
    assert(row('101066001').includes('已選上'));
    ctx.localStorage.setItem(ctx.SIMULATOR_CONFIG.storageKey, '{');
    listeners.pageshow();
    assert(row('101066001').includes('已選上'));
  });

  await test('v1.4: query fill waits for initialization, preserves reload intent, and never submits', () => {
    const els = {};
    let clicks = 0;
    let stage = 'register';
    let accepted = false;
    let switched = '';
    let callback;
    const ui = {
      URL, Set, console,
      location: { href: 'https://example.test/nccu/Main/RegSub.html?keep=yes&fillCal=206057001#form' },
      history: { state: { test: true }, replaceState(state, _, path) { this.path = path; } },
      document: { getElementById: id => els[id] || null, addEventListener() {} },
      confirm: () => accepted,
      loadCourseAndRole: fn => { callback = fn; },
      practiceSetStage: value => { switched = value; },
      PracticeStore: { get: () => ({ stage }), course: code => catalog[code] },
    };
    ui.window = ui;
    ['calForm', 'cdlForm', 'calAddTB', 'calAddReasonTB', 'cslAddTB', 'cslAddCB'].forEach(id => {
      els[id] = { value: '', checked: false, scrollIntoView() {}, focus() {} };
    });
    els.calLoadBtn = els.cslLoadBtn = { click() { clicks++; } };
    vm.createContext(ui);
    vm.runInContext(read('Scripts/practice-ui.js'), ui);
    ui.PracticeUI.initQueryFill();
    assert.strictEqual(els.calAddTB.value, '');
    assert.strictEqual(clicks, 0);
    callback();
    assert.strictEqual(els.calAddTB.value, '206057001');
    assert.strictEqual(els.calAddReasonTB.value, '');
    assert.strictEqual(clicks, 1); // 只點擊分頁，沒有送出表單
    assert.strictEqual(ui.history.path, '/nccu/Main/RegSub.html?keep=yes#form');

    ui.location.href = 'https://example.test/nccu/Main/RegSub.html?fillCsl=101067011';
    ui.history.path = undefined;
    ui.PracticeUI.initQueryFill();
    callback(); // 拒絕切換，保留 URL 供稍後重試
    assert.strictEqual(els.cslAddTB.value, '');
    assert.strictEqual(ui.history.path, undefined);
    assert.strictEqual(switched, '');
    accepted = true;
    ui.PracticeUI.initQueryFill();
    callback();
    assert.strictEqual(switched, 'overlap');
    assert.strictEqual(ui.history.path, undefined);
    stage = 'overlap';
    ui.PracticeUI.initQueryFill();
    callback();
    assert.strictEqual(els.cslAddTB.value, '101067011');
    assert.strictEqual(els.cslAddCB.checked, true);
    assert.strictEqual(ui.history.path, '/nccu/Main/RegSub.html');

    for (const query of ['fillCal=bad', 'fillCal=999999999', 'fillCal=206057001&fillCsl=101067011', 'fillCal=206057001&fillCal=101067011']) {
      ui.location.href = 'https://example.test/nccu/Main/RegSub.html?' + query;
      callback = null;
      const beforeClicks = clicks;
      ui.PracticeUI.initQueryFill();
      assert.strictEqual(callback, null);
      assert.strictEqual(clicks, beforeClicks);
      assert.strictEqual(ui.history.path, '/nccu/Main/RegSub.html');
    }
  });

  await test('v1.4 P1: initial schedule preview validates atomically and reports conflicts and credit limits', () => {
    const c = createSandbox();
    const store = c.PracticeStore;
    const before = JSON.stringify(store.get());
    for (const text of ['', 'bad', '999999999', '101067011 206075001']) {
      assert.strictEqual(store.previewInitialSchedule(text).success, false);
      assert.strictEqual(store.importInitialSchedule(text).success, false);
      assert.strictEqual(JSON.stringify(store.get()), before);
    }
    const preview = store.previewInitialSchedule('101067011,101067021\n101067011');
    assert(preview.success);
    assert.strictEqual(preview.codes.length, 2);
    assert.strictEqual(preview.credits, 6);
    assert(preview.conflicts.some(x => x.includes('科目衝堂')));
    assert(preview.warnings.some(x => x.includes('皆不採計')));
    const codes = Object.keys(catalog).filter(code => !catalog[code].ended).slice(0, 15);
    assert(store.previewInitialSchedule(codes.join('，')).warnings.some(x => x.includes('學分上限')));
    assert.strictEqual(JSON.stringify(store.get()), before, 'preview must not mutate state');
  });

  await test('v1.4 P1: custom baseline survives reset and presets, and default restore removes it', async () => {
    const c = createSandbox();
    const store = c.PracticeStore;
    store.loadPreset('swap-retry');
    store.setLevel('grad');
    assert(store.importInitialSchedule('101067011, 206057001\n101067011').success);
    let state = store.get();
    assert.strictEqual(state.stage, 'register');
    assert.strictEqual(state.level, 'grad');
    assert.strictEqual(state.selected.map(x => x.code).join(','), '101067011,206057001');
    assert(state.selected.every(x => x.reserve && x.channel === '自訂初始課表'));
    for (const key of ['csl', 'wl', 'cal', 'cdl', 'fdl', 'log']) assert.strictEqual(state[key].length, 0);
    assert.strictEqual(state.addDone + state.dropDone, 0);
    const snapshot = JSON.stringify(state.initialSelected);
    store.setStage('overlap');
    await c.fetch('/RegCourseMVCD/Main/saveCoursesSelected', { body: await snapshotForm(c, '_CoursesSelected', { csDropCB1: 'true' }) });
    assert.strictEqual(store.get().selected.length, 1);
    assert.strictEqual(JSON.stringify(store.get().initialSelected), snapshot);
    store.reset();
    assert.strictEqual(store.get().selected.length, 2);
    assert.strictEqual(JSON.stringify(store.get().initialSelected), snapshot);
    assert(store.loadPreset('overlap-swap-ready'));
    assert(store.get().selected.some(x => x.code === '101067021'));
    assert.strictEqual(store.runAllocation().enrolled.length, 1);
    store.reset();
    assert.strictEqual(store.get().selected.map(x => x.code).join(','), '101067011,206057001');
    store.restoreDefaultSchedule();
    assert.strictEqual(store.get().initialSelected, null);
    assert.strictEqual(store.get().selected.length, vm.runInContext('INITIAL_SELECTED.length', c));
    store.reset();
    assert(store.get().selected.some(x => x.code === '101067021'));
  });

  await test('v1.4 P1: custom schedule is visible to timetable and Qry persisted selected state', async () => {
    const c = createSandbox();
    c.PracticeStore.importInitialSchedule('101067011');
    const key = c.SIMULATOR_CONFIG.storageKey;
    const saved = JSON.parse(c._storage[key]);
    assert.strictEqual(saved.selected[0].code, '101067011');
    const selected = await (await c.fetch('/RegCourseMVCD/Main/_CoursesSelected')).text();
    const timetable = await (await c.fetch('/RegCourseMVCD/Main/_StuTimeList')).text();
    assert(selected.includes('101067011') && !selected.includes('101067021'));
    assert(timetable.includes(catalog['101067011'].name));
  });

  await test('v1.4 P1: six-question quiz grades complete answers, rejects partial input, and keeps course state', () => {
    const c = createSandbox();
    vm.runInContext(read('Scripts/practice-ui.js'), c);
    const before = JSON.stringify(c.PracticeStore.get());
    const quiz = c.PracticeUI.quiz;
    assert.strictEqual(quiz.questions.length, 6);
    const correct = { practiceQuiz0: '1', practiceQuiz1: '0', practiceQuiz2: '1', practiceQuiz3: '0', practiceQuiz4: '1', practiceQuiz5: '0' };
    const result = quiz.grade(new c.FormData(correct));
    assert.strictEqual(result.complete, true);
    assert.strictEqual(result.score, 6);
    assert.strictEqual(result.total, 6);
    const incorrect = Object.fromEntries(Object.entries(correct).map(([k, v]) => [k, v === '1' ? '0' : '1']));
    assert.strictEqual(quiz.grade(new c.FormData(incorrect)).score, 0);
    assert.strictEqual(quiz.grade(new c.FormData()).missing, 6);
    assert.strictEqual(quiz.grade(new c.FormData({ ...correct, practiceQuiz0: '2' })).complete, false);
    assert.strictEqual(JSON.stringify(c.PracticeStore.get()), before);
  });

  await test('v1.4: stale selected rows cannot drop or change another course after external update', async () => {
    const c = createSandbox(), store = c.PracticeStore;
    const old = await snapshotForm(c, '_CoursesSelected', { csDropCB1: 'true' });
    store.importInitialSchedule('101067011 206057001');
    const before = JSON.stringify(store.get());
    const stale = await (await c.fetch('/RegCourseMVCD/Main/saveCoursesSelected', { body: old })).json();
    assert(stale.alertMessage.includes('清單已更新'));
    assert.strictEqual(JSON.stringify(store.get()), before);
    const missing = await (await c.fetch('/RegCourseMVCD/Main/saveCoursesSelected', { body: new c.FormData({ csDropCB1: 'true' }) })).json();
    assert(missing.alertMessage.includes('清單已更新'));
    assert.strictEqual(JSON.stringify(store.get()), before);
    store.setStage('overlap');
    const fresh = await snapshotForm(c, '_CoursesSelected', { csDropCB1: 'true' });
    await c.fetch('/RegCourseMVCD/Main/saveCoursesSelected', { body: fresh });
    assert.strictEqual(store.get().selected.map(x => x.code).join(','), '206057001');
    const priorStage = await snapshotForm(c, '_CoursesSelected', { csDropCB1: 'true' });
    store.setStage('review');
    const stage = await (await c.fetch('/RegCourseMVCD/Main/saveCoursesSelected', { body: priorStage })).json();
    assert(stage.alertMessage.includes('清單已更新'));
    assert.strictEqual(store.get().selected.length, 1);
  });

  await test('v1.4: stale csl row IDs cannot reorder or overwrite reservations after replacement', async () => {
    const c = createSandbox(), store = c.PracticeStore;
    store.setStage('overlap');
    const call = (route, body) => c.fetch('/RegCourseMVCD/Main/' + route, { body });
    await call('addBatchCourseSelectingList', new c.FormData({ cslAddBatchTB: '101067011,002348001' }));
    const old = await snapshotForm(c, '_CourseSelectingList', { cslSeqDDL1: '2', cslSeqDDL2: '1' });
    await call('addBatchCourseSelectingList', new c.FormData({ cslAddBatchTB: '032002021,206057001' }));
    const before = JSON.stringify(store.get());
    const stale = await (await call('saveCourseSelectingList', old)).json();
    assert(stale.alertMessage.includes('清單已更新'));
    assert.strictEqual(JSON.stringify(store.get()), before);
    const fresh = await snapshotForm(c, '_CourseSelectingList', { cslSeqDDL1: '2', cslSeqDDL2: '1', cslReserveCB: '032002021' });
    await call('saveCourseSelectingList', fresh);
    assert.strictEqual(store.get().csl.map(x => x.code).join(','), '206057001,032002021');
    assert.strictEqual(store.get().csl[1].reserve, true);
  });

  await test('v1.4: undo a drop restores original metadata and reverses dependent automatic adds', async () => {
    const c = createSandbox(), store = c.PracticeStore;
    store.loadPreset('swap-retry');
    const original = JSON.stringify(store.get().selected.find(x => x.code === '101067021'));
    await c.fetch('/RegCourseMVCD/Main/confirmCourseDelete', { body: JSON.stringify({ colSub: '101067021' }) });
    assert(store.get().selected.some(x => x.code === '101067011'));
    assert(store.undoReview('cdl', '101067021'));
    const restored = store.get();
    assert(!restored.selected.some(x => x.code === '101067011'), 'dependent automatic add must roll back');
    assert.strictEqual(JSON.stringify(restored.selected.find(x => x.code === '101067021')), original);
    assert.strictEqual(restored.addDone, 0);
    assert.strictEqual(restored.dropDone, 0);
    assert(restored.cal.find(x => x.code === '101067011').confirm.includes('衝堂'));
  });

  await test('v1.4: unsafe drop undo keeps later course changes and counters intact', async () => {
    const c = createSandbox(), store = c.PracticeStore;
    store.loadPreset('swap-retry');
    await c.fetch('/RegCourseMVCD/Main/confirmCourseDelete', { body: JSON.stringify({ colSub: '101067021' }) });
    const row = store.get().selected.findIndex(x => x.code === '101067011') + 1;
    store.setStage('overlap');
    await c.fetch('/RegCourseMVCD/Main/saveCoursesSelected', { body: await snapshotForm(c, '_CoursesSelected', { ['csDropCB' + row]: 'true' }) });
    const before = JSON.stringify(store.get());
    assert.strictEqual(store.previewUndoReview('cdl', '101067021').allowed, false);
    assert.strictEqual(store.undoReview('cdl', '101067021'), false);
    assert.strictEqual(JSON.stringify(store.get()), before);
  });

  await test('v1.4: dependent add can be undone first, then the original drop can be restored safely', async () => {
    const c = createSandbox(), store = c.PracticeStore;
    store.loadPreset('swap-retry');
    const original = JSON.stringify(store.get().selected);
    await c.fetch('/RegCourseMVCD/Main/confirmCourseDelete', { body: JSON.stringify({ colSub: '101067021' }) });
    assert(store.undoReview('cal', '101067011'));
    assert(store.previewUndoReview('cdl', '101067021').allowed);
    assert(store.undoReview('cdl', '101067021'));
    assert.strictEqual(JSON.stringify(store.get().selected), original);
    assert.strictEqual(store.get().addDone + store.get().dropDone, 0);
    assert.strictEqual(store.get().cal.find(x => x.code === '101067011').result, '');
  });

  await test('v1.4: delayed confirmation requests cannot mutate courses after a stage change', async () => {
    const c = createSandbox(), store = c.PracticeStore;
    store.loadPreset('swap-retry');
    const request = c.fetch('/RegCourseMVCD/Main/confirmCourseDelete', { body: JSON.stringify({ colSub: '101067021' }) });
    store.setStage('review');
    const before = JSON.stringify(store.get());
    const late = await (await request).json();
    assert(late.alertMessage.includes('非學生確認期間'));
    assert.strictEqual(JSON.stringify(store.get()), before);
    for (const stage of ['overlap', 'register', 'review']) {
      store.setStage(stage);
      const snapshot = JSON.stringify(store.get());
      const add = await (await c.fetch('/RegCourseMVCD/Main/confirmCourseAdd', { body: JSON.stringify({ colSub: '101067011' }) })).json();
      assert(add.alertMessage.includes('非學生確認期間'));
      assert.strictEqual(JSON.stringify(store.get()), snapshot);
    }
  });

  await test('v1.4: registration deletion and allocation respect their allowed stages', async () => {
    const c = createSandbox(), store = c.PracticeStore;
    store.loadPreset('overlap-swap-ready');
    store.setStage('confirm');
    const before = JSON.stringify(store.get());
    for (const kind of ['cal', 'cdl']) {
      const code = store.get()[kind][0].code;
      const result = await (await c.fetch('/RegCourseMVCD/Main/' + (kind === 'cal' ? 'saveCourseAddingList' : 'saveCourseDeletingList'), { body: new c.FormData({ [kind + 'DelCB']: code }) })).json();
      assert(result.alertMessage.includes('非加簽暨退課登記期間'));
    }
    assert(store.runAllocation().summary.includes('併行'));
    assert.strictEqual(JSON.stringify(store.get()), before);
    store.setStage('overlap');
    assert.strictEqual(store.runAllocation().enrolled.length, 1);
  });

  await test('v1.4: old drop undo cannot overwrite a dependent add that was reviewed again', async () => {
    const c = createSandbox(), store = c.PracticeStore;
    store.loadPreset('swap-retry');
    await c.fetch('/RegCourseMVCD/Main/confirmCourseDelete', { body: JSON.stringify({ colSub: '101067021' }) });
    assert(store.undoReview('cal', '101067011'));
    store.review('cal', '101067011', true);
    assert(store.get().selected.some(x => x.code === '101067011'));
    const before = JSON.stringify(store.get());
    assert.strictEqual(store.undoReview('cdl', '101067021'), false);
    assert.strictEqual(JSON.stringify(store.get()), before);
  });

  await test('v1.4: allocation honors saved preferences and never bumps an earlier success in the same round', async () => {
    for (const reverse of [false, true]) {
      const c = createSandbox(), store = c.PracticeStore;
      store.setStage('overlap');
      await c.fetch('/RegCourseMVCD/Main/addBatchCourseSelectingList', { body: new c.FormData({ cslAddBatchTB: '032002011 032002031' }) });
      if (reverse) await c.fetch('/RegCourseMVCD/Main/saveCourseSelectingList', { body: await snapshotForm(c, '_CourseSelectingList', { cslSeqDDL1: '2', cslSeqDDL2: '1' }) });
      const first = reverse ? '032002031' : '032002011';
      const second = reverse ? '032002011' : '032002031';
      const result = store.runAllocation();
      assert(store.get().selected.some(x => x.code === first), 'earlier preference must remain selected');
      assert(!store.get().selected.some(x => x.code === second));
      assert.strictEqual(result.enrolled.length, 1);
      assert.strictEqual(result.blocked.length, 1);
      assert(store.get().wl.some(x => x.code === second));
      assert(store.get().fdl.some(x => x.code === second && x.how.includes('本梯次')));
      assert.strictEqual(store.get().selected.find(x => x.code === first).reserve, false);
    }
  });

  await test('v1.4: stale waiting-list settings cannot overwrite a newer reserve selection', async () => {
    const c = createSandbox(), store = c.PracticeStore;
    store.setStage('overlap');
    await c.fetch('/RegCourseMVCD/Main/addCourseSelectingList', { body: new c.FormData({ cslAddTB: '002348001' }) });
    store.runAllocation();
    const old = await snapshotForm(c, '_WaitingList');
    const current = await snapshotForm(c, '_WaitingList', { wlReserveCB: '002348001' });
    await c.fetch('/RegCourseMVCD/Main/saveWaitingList', { body: current });
    assert.strictEqual(store.get().wl[0].reserve, true);
    const before = JSON.stringify(store.get());
    const stale = await (await c.fetch('/RegCourseMVCD/Main/saveWaitingList', { body: old })).json();
    assert(stale.alertMessage.includes('清單已更新'));
    assert.strictEqual(JSON.stringify(store.get()), before);
  });


  await test('Manual I: days 1-3 import initial failures once, keep add applications separate, and carry to overlap', async () => {
    const c = createSandbox(), p = c.PracticeStore;
    p.setStage('adddrop');
    let state = p.get();
    assert.equal(state.wl.length, 2);
    assert.equal(state.cal.length, 0);
    assert.equal((await (await c.fetch('/RegCourseMVCD/Main/getCourseRole')).json()).courseSelect, 'secondon');
    assert.equal(p.importInitialFailures('032002021 032002021').success, true);
    assert.equal(p.get().wl.length, 1);
    const prior = JSON.stringify(p.get());
    assert.equal(p.importInitialFailures('000000000').success, false);
    assert.equal(JSON.stringify(p.get()), prior);
    await c.fetch('/RegCourseMVCD/Main/addCourseAddingList', {body:new c.FormData({calAddTB:'002348001',calAddReasonTB:'尚未開放'})});
    assert.equal(p.get().cal.length, 0);
    await c.fetch('/RegCourseMVCD/Main/addBatchCourseSelectingList', {body:new c.FormData({cslAddBatchTB:'032002011'})});
    assert.equal(p.get().csl.length, 1);
    const result=p.runAllocation();
    assert.equal(result.enrolled.length, 1);
    assert(p.get().selected.some(x=>x.code==='032002011'));
    assert(p.get().wl.some(x=>x.code==='032002021'));
    p.setStage('overlap'); p.setStage('adddrop');
    assert.equal(p.get().wl.length, 1, 'stage switching must not re-import removed failures');
    assert.equal(p.get().cal.length, 0);
    const html=await (await c.fetch('/RegCourseMVCD/Main/_WaitingList')).text();
    assert(html.includes('初選落選資料'));
  });

  // Fixture identity, times and credits are deliberately synthetic; expected outcomes come from manual IV-6.
  for (const [dropAuto,addAuto] of [[false,false],[true,true],[false,true],[true,false]]) {
    for (const [dropAgree,addAgree] of [[true,true],[true,false],[false,true]]) {
      await test(`Manual IV-6 matrix: drop ${dropAuto?'auto':'confirm'}, add ${addAuto?'auto':'confirm'}, approvals ${dropAgree}/${addAgree}`, async () => {
        for (const confirmDrop of [false,true]) {
          for (const addFirst of [false,true]) {
            const c=createSandbox(), p=c.PracticeStore;
            const catalog=vm.runInContext('COURSE_CATALOG',c);
            catalog['101067021'].dropConfirm=dropAuto?'核定即退課':'學生確認退課';
            catalog['101067011'].addConfirm=addAuto?'核定即加簽':'學生確認加簽';
            // Isolate a real conflicting pair; keep credits out of the way of the matrix's conflict condition.
            const state=p.get();state.selected=state.selected.filter(x=>x.code==='101067021');
            c._storage['nccu-adddrop-practice-v3']=JSON.stringify(state);
            for (const [kind,code] of [['cal','101067011'],['cdl','101067021']]) {
              await c.fetch('/RegCourseMVCD/Main/'+(kind==='cal'?'addCourseAddingList':'addCourseDeletingList'), {body:new c.FormData({[kind+'AddTB']:code,[kind+'AddReasonTB']:'手冊組合驗證'})});
            }
            assert.equal(p.get().cal.length,1);assert.equal(p.get().cdl.length,1);
            p.setStage('review');
            for (const kind of (addFirst?['cal','cdl']:['cdl','cal'])) p.review(kind,kind==='cal'?'101067011':'101067021',kind==='cal'?addAgree:dropAgree);
            p.setStage('confirm');
            // Trying to add before dropping must never select conflicting courses.
            const add=()=>c.fetch('/RegCourseMVCD/Main/confirmCourseAdd',{body:JSON.stringify({colSub:'101067011'})});
            await add();
            assert(p.get().selected.length<=1);
            if (confirmDrop) await c.fetch('/RegCourseMVCD/Main/confirmCourseDelete',{body:JSON.stringify({colSub:'101067021'})});
            await add();
            const dropped=dropAgree&&(dropAuto||confirmDrop);
            const added=addAgree&&dropped;
            const actual=p.get();
            assert.equal(actual.selected.some(x=>x.code==='101067021'),!dropped);
            assert.equal(actual.selected.some(x=>x.code==='101067011'),added);
            assert.equal(actual.addDone,Number(added));assert.equal(actual.dropDone,Number(dropped));
            assert.equal(actual.cal[0].confirm,added?'課程已成功加簽':!addAgree?'':addAuto?'核定同意，待完成加簽：衝堂。退課成功後將自動重試。':'pending');
            assert.equal(actual.cdl[0].confirm,dropped?'退課成功':!dropAgree?'':'pending');
          }
        }
      });
    }
  }

  await test('Manual III: eligible approval keeps its queue time and a released seat serves only the earliest waiter', async () => {
    const clock={value:1000},c=createSandbox(clock),p=c.PracticeStore;
    p.addDemoWaiter('002348001');
    clock.value=2000;
    await c.fetch('/RegCourseMVCD/Main/addCourseAddingList',{body:new c.FormData({calAddTB:'002348001',calAddReasonTB:'候補演練'})});
    p.review('cal','002348001',true);
    assert.equal(p.get().cal[0].approvedAt,2000);
    assert.equal(p.get().cal[0].queueEnteredAt,2000);
    assert.equal(p.limitedQueueInfo('002348001').position,2);
    clock.value=3000;p.addDemoWaiter('002348001');
    assert.equal(p.get().cal[0].queueEnteredAt,2000);
    assert.equal(p.limitedQueueInfo('002348001').waiting,3);
    p.releaseSeat('002348001');
    assert.equal(p.limitedQueueInfo('002348001').position,1);
    assert.equal(p.limitedQueueInfo('002348001').demoEnrolled,1);
    assert(!p.get().selected.some(x=>x.code==='002348001'));
    p.releaseSeat('002348001');
    assert(p.get().selected.some(x=>x.code==='002348001'));
    assert.equal(p.limitedQueueInfo('002348001').available,0);
    assert.equal(p.limitedQueueInfo('002348001').waiting,1);
  });

  await test('Manual III: conflict blocks queue admission; resolving it starts a new time behind already eligible waiters', async () => {
    const clock={value:1000},c=createSandbox(clock),p=c.PracticeStore;
    const catalog=vm.runInContext('COURSE_CATALOG',c);
    const state=p.get(); state.selected=[{code:'206079001',reserve:true,channel:'示範'}];
    catalog['002348001'].time=catalog['206079001'].time;
    c._storage['nccu-adddrop-practice-v3']=JSON.stringify(state);
    await c.fetch('/RegCourseMVCD/Main/addCourseAddingList',{body:new c.FormData({calAddTB:'002348001',calAddReasonTB:'先核定但衝堂'})});
    p.review('cal','002348001',true);
    assert.equal(p.get().cal[0].queueEnteredAt,undefined);
    assert.equal(p.limitedQueueInfo('002348001').waiting,0);
    clock.value=2000;p.addDemoWaiter('002348001');
    clock.value=3000;p.setStage('overlap');
    await c.fetch('/RegCourseMVCD/Main/saveCoursesSelected',{body:await snapshotForm(c,'_CoursesSelected',{csDropCB1:'true'})});
    assert.equal(p.get().cal[0].approvedAt,1000);
    assert.equal(p.get().cal[0].queueEnteredAt,3000);
    assert.equal(p.limitedQueueInfo('002348001').position,2);
    p.releaseSeat('002348001');assert(!p.get().selected.some(x=>x.code==='002348001'));
    p.releaseSeat('002348001');assert(p.get().selected.some(x=>x.code==='002348001'));
  });

  await test('Queue reload, undo and legacy waiting records never invent approval times or leave ghost waiters', async () => {
    const c=createSandbox(),p=c.PracticeStore;
    await c.fetch('/RegCourseMVCD/Main/addCourseAddingList',{body:new c.FormData({calAddTB:'002348001',calAddReasonTB:'候補'})});
    p.review('cal','002348001',true);
    const joined=p.get().cal[0].queueEnteredAt;
    assert.equal(p.get().cal[0].queueEnteredAt,joined);
    assert(p.undoReview('cal','002348001'));
    assert.equal(p.limitedQueueInfo('002348001').waiting,0);
    p.releaseSeat('002348001');assert(!p.get().selected.some(x=>x.code==='002348001'));
    const state=p.get();state.fullCourses.push('002348001');state.seatAvailability['002348001']=0;
    state.cal[0].result='同意。';state.cal[0].confirm='核定同意，候補中：課程人數已額滿。';
    delete state.cal[0].approvedAt;c._storage['nccu-adddrop-practice-v3']=JSON.stringify(state);
    p.releaseSeat('002348001');
    assert.equal(p.get().cal[0].approvedAt,undefined);
    assert(p.get().selected.some(x=>x.code==='002348001'));
  });


  await test('Manual I/II: self-drop and waiting-list changes reject closed periods even with a fresh snapshot', async () => {
    const c=createSandbox(),p=c.PracticeStore;
    for (const stage of ['register','review','confirm']) {
      p.setStage(stage);
      const before=JSON.stringify(p.get());
      const r=await (await c.fetch('/RegCourseMVCD/Main/saveCoursesSelected',{body:await snapshotForm(c,'_CoursesSelected',{csDropCB2:'true'})})).json();
      assert(r.alertMessage.includes('加退選'));
      const wl=await (await c.fetch('/RegCourseMVCD/Main/saveWaitingList',{body:await snapshotForm(c,'_WaitingList')})).json();
      assert(wl.alertMessage.includes('加退選'));
      assert.equal(JSON.stringify(p.get()),before);
    }
  });

  await test('Limited seats and dependent queue metadata roll back atomically, and later queue changes block undo', async () => {
    for (const undoAddFirst of [false,true]) {
      const c=createSandbox(),p=c.PracticeStore,catalog=vm.runInContext('COURSE_CATALOG',c);
      catalog['002348001'].time=catalog['206079001'].time;
      catalog['206079001'].dropConfirm='學生確認退課';
      const state=p.get();state.selected=[{code:'206079001',reserve:true,channel:'示範'}];state.fullCourses=[];
      c._storage['nccu-adddrop-practice-v3']=JSON.stringify(state);
      for (const [kind,code] of [['cal','002348001'],['cdl','206079001']]) await c.fetch('/RegCourseMVCD/Main/'+(kind==='cal'?'addCourseAddingList':'addCourseDeletingList'),{body:new c.FormData({[kind+'AddTB']:code,[kind+'AddReasonTB']:'還原候補'})});
      p.reviewAll('cal',true);p.reviewAll('cdl',true);p.setStage('confirm');
      await c.fetch('/RegCourseMVCD/Main/confirmCourseDelete',{body:JSON.stringify({colSub:'206079001'})});
      assert.equal(p.limitedQueueInfo('002348001').available,0);
      assert(p.get().selected.some(x=>x.code==='002348001'));
      if (undoAddFirst) assert(p.undoReview('cal','002348001'));
      assert(p.undoReview('cdl','206079001'));
      assert.equal(p.limitedQueueInfo('002348001').available,1);
      assert.equal(p.limitedQueueInfo('002348001').waiting,0);
      assert.equal(p.get().cal[0].queueEnteredAt,undefined);
      assert.equal(p.get().selected[0].code,'206079001');
      if (!undoAddFirst) {
        p.review('cdl','206079001',true);
        await c.fetch('/RegCourseMVCD/Main/confirmCourseDelete',{body:JSON.stringify({colSub:'206079001'})});
        p.addDemoWaiter('002348001');
        const before=JSON.stringify(p.get());
        assert.equal(p.previewUndoReview('cdl','206079001').allowed,false);
        assert.equal(p.undoReview('cdl','206079001'),false);
        assert.equal(JSON.stringify(p.get()),before);
      }
    }
  });

  await test('Manual III: credit-blocked approval has no queue priority until sufficient credits become available', async () => {
    const clock={value:1000},c=createSandbox(clock),p=c.PracticeStore;
    const catalog=vm.runInContext('COURSE_CATALOG',c);
    const state=p.get();
    const codes=Object.keys(catalog).filter(x=>x!=='002348001').slice(0,9);
    codes.forEach(x=>catalog[x].time='');catalog['002348001'].time='';
    state.selected=codes.map(code=>({code,reserve:true,channel:'示範'}));
    c._storage['nccu-adddrop-practice-v3']=JSON.stringify(state);
    await c.fetch('/RegCourseMVCD/Main/addCourseAddingList',{body:new c.FormData({calAddTB:'002348001',calAddReasonTB:'學分待排除'})});
    p.review('cal','002348001',true);
    assert(p.get().cal[0].confirm.includes('超過學分'));
    assert.equal(p.limitedQueueInfo('002348001').position,0);
    clock.value=2000;p.addDemoWaiter('002348001');
    clock.value=3000;p.setStage('overlap');
    const form={};codes.slice(0,3).forEach((code,i)=>{catalog[code].canDrop=true;form['csDropCB'+(i+1)]='true';});
    await c.fetch('/RegCourseMVCD/Main/saveCoursesSelected',{body:await snapshotForm(c,'_CoursesSelected',form)});
    assert.equal(p.get().cal[0].queueEnteredAt,3000);
    assert.equal(p.limitedQueueInfo('002348001').position,2);
  });


  await test('Synthetic seat releases respect capacity, can replace a demo occupant, and never remove the practice student', async () => {
    const c=createSandbox(),p=c.PracticeStore,catalog=vm.runInContext('COURSE_CATALOG',c);
    catalog['002348001'].limit='1';p.addDemoWaiter('002348001');
    await c.fetch('/RegCourseMVCD/Main/addCourseAddingList',{body:new c.FormData({calAddTB:'002348001',calAddReasonTB:'一席名額'})});
    p.review('cal','002348001',true);p.releaseSeat('002348001');
    assert.equal(p.limitedQueueInfo('002348001').demoEnrolled,1);
    assert.equal(p.limitedQueueInfo('002348001').position,1);
    p.releaseSeat('002348001');assert(p.get().selected.some(x=>x.code==='002348001'));
    assert.equal(p.limitedQueueInfo('002348001').demoEnrolled,0);
    p.releaseSeat('002348001');assert.equal(p.get().addDone,1);
    assert.equal(p.limitedQueueInfo('002348001').available,0);
    assert(p.undoReview('cal','002348001'));
    p.releaseSeat('002348001');p.releaseSeat('002348001');
    assert.equal(p.limitedQueueInfo('002348001').available,1);
  });

  await test('Legacy limited-course drop journals without seat metadata refuse unsafe rollback', async () => {
    const c=createSandbox(),p=c.PracticeStore,catalog=vm.runInContext('COURSE_CATALOG',c);
    catalog['002348001'].time=catalog['206079001'].time;catalog['206079001'].dropConfirm='核定即退課';
    const state=p.get();state.selected=[{code:'206079001',reserve:true,channel:'示範'}];state.fullCourses=[];
    c._storage['nccu-adddrop-practice-v3']=JSON.stringify(state);
    for (const [kind,code] of [['cal','002348001'],['cdl','206079001']]) await c.fetch('/RegCourseMVCD/Main/'+(kind==='cal'?'addCourseAddingList':'addCourseDeletingList'),{body:new c.FormData({[kind+'AddTB']:code,[kind+'AddReasonTB']:'舊版名額'})});
    p.reviewAll('cal',true);p.reviewAll('cdl',true);
    const legacy=p.get();delete legacy.cdl[0].undoDrop.limitedBefore;
    c._storage['nccu-adddrop-practice-v3']=JSON.stringify(legacy);
    const before=JSON.stringify(p.get());
    assert.equal(p.previewUndoReview('cdl','206079001').allowed,false);
    assert.equal(p.undoReview('cdl','206079001'),false);
    assert.equal(JSON.stringify(p.get()),before);
  });


  await test('Local queue rechecks eligibility after another approval and removes newly conflicting waiters', async () => {
    const clock={value:1000},c=createSandbox(clock),p=c.PracticeStore,catalog=vm.runInContext('COURSE_CATALOG',c);
    const state=p.get();state.selected=[];c._storage['nccu-adddrop-practice-v3']=JSON.stringify(state);
    catalog['206057001'].time=catalog['002348001'].time;catalog['206057001'].addConfirm='核定即加簽';catalog['206057001'].canDrop=true;
    for (const code of ['002348001','206057001']) await c.fetch('/RegCourseMVCD/Main/addCourseAddingList',{body:new c.FormData({calAddTB:code,calAddReasonTB:'重新檢核候補資格'})});
    p.review('cal','002348001',true);assert.equal(p.limitedQueueInfo('002348001').position,1);
    clock.value=2000;p.review('cal','206057001',true);
    assert.equal(p.limitedQueueInfo('002348001').position,0);
    assert.equal(p.get().cal[0].queueEnteredAt,undefined);
    assert(p.get().cal[0].confirm.includes('衝堂'));
    clock.value=3000;p.addDemoWaiter('002348001');
    clock.value=4000;p.setStage('overlap');
    await c.fetch('/RegCourseMVCD/Main/saveCoursesSelected',{body:await snapshotForm(c,'_CoursesSelected',{csDropCB1:'true'})});
    assert.equal(p.limitedQueueInfo('002348001').position,2);
    assert.equal(p.get().cal[0].queueEnteredAt,4000);
  });

  console.log(`\n=== ALL ${passed} TESTS PASSED ===`);
}

main().catch(err => {
  console.error('\nFAILED:', err);
  process.exit(1);
});
