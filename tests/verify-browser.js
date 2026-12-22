/** Browser regression suite. Run npm ci, npx playwright install chromium, then npm run test:browser. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const engine = process.argv.find(arg => arg.startsWith('--browser='))?.slice(10) || process.env.PLAYWRIGHT_BROWSER || 'chromium';
if (!['chromium', 'webkit'].includes(engine)) throw new Error('Unsupported browser: ' + engine);
const ROOT = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(ROOT, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
    const body = await fs.readFile(file);
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
let browser;
async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const executablePath = engine === 'chromium' ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined;
  browser = await ({chromium, webkit})[engine].launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  let passed = 0;
  async function test(name, run, { dismissDialogs = false, ...options } = {}) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
    const errors = [];
    const dialogs = [];
    context.on('page', page => {
      page.on('pageerror', e => errors.push(e.message));
      page.on('dialog', dialog => {
        dialogs.push({ type: dialog.type(), message: dialog.message() });
        return dismissDialogs ? dialog.dismiss() : dialog.accept();
      });
    });
    // Use the same vendor versions as the HTML, from pinned dev dependencies; tests need no CDN.
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) { await route.continue(); return; }
      let asset;
      if (url.href.startsWith('https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/')) {
        asset = path.join(ROOT, 'node_modules/bootstrap/dist', url.pathname.split('/dist/')[1]);
      } else if (url.href.startsWith('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.6.0/')) {
        asset = path.join(ROOT, 'node_modules/@fortawesome/fontawesome-free', url.pathname.split('/6.6.0/')[1]);
      }
      if (!asset) { errors.push('Unexpected external request: ' + url.href); await route.abort(); return; }
      await route.fulfill({ path: asset, contentType: mime[path.extname(asset)] || 'application/octet-stream' });
    });
    try {
      await run(context, origin, dialogs);
      assert.deepEqual(errors, [], 'Browser runtime errors');
      console.log('  PASS  ' + name);
      passed++;
    } catch (error) {
      await fs.mkdir(path.join(ROOT, 'test-artifacts'), { recursive: true });
      for (const [i, page] of context.pages().entries()) {
        await page.screenshot({ path: path.join(ROOT, 'test-artifacts', `failure-${engine}-${passed}-${i}.png`) }).catch(() => {});
      }
      throw error;
    } finally { await context.close(); }
  }
  async function openGuide(page, tab) {
    await page.locator('#openPracticeGuideBtn').click();
    await page.locator(tab).click();
  }
  async function ready(page) { await page.waitForFunction(() => window.courseSelect); }

  await test('custom schedule preview, reload, quiz, mobile layout, and default restore', async (context, base) => {
    const page = await context.newPage();
    await page.goto(base + '/Main/RegSub.html');
    await ready(page);
    await openGuide(page, '#pg-schedule-tab');
    await page.locator('#practiceInitialCodes').fill('101067011, bad');
    await page.locator('#practiceInitialPreviewBtn').click();
    assert(await page.locator('#practiceInitialApplyBtn').isDisabled());
    assert((await page.locator('#practiceInitialResult').innerText()).includes('九碼'));
    await page.locator('#practiceInitialCodes').fill('101067011,101067021\n101067011');
    await page.locator('#practiceInitialPreviewBtn').click();
    assert((await page.locator('#practiceInitialResult').innerText()).includes('2 門課，共 6 學分'));
    assert((await page.locator('#practiceInitialResult').innerText()).includes('科目衝堂'));
    await page.locator('#practiceInitialCodes').fill('101067011');
    assert(await page.locator('#practiceInitialApplyBtn').isDisabled());
    await page.locator('#practiceInitialPreviewBtn').click();
    await Promise.all([page.waitForEvent('load'), page.locator('#practiceInitialApplyBtn').click()]);
    await ready(page);
    assert.equal(await page.evaluate(() => PracticeStore.get().selected.length), 1);
    await openGuide(page, '#pg-quiz-tab');
    await page.locator('#practiceQuizForm button[type="submit"]').click();
    assert((await page.locator('#practiceQuizResult').innerText()).includes('6 題未作答'));
    for (const [i, value] of [1, 0, 1, 0, 1, 0].entries()) await page.locator(`#practiceQuiz${i}-${value}`).check();
    await page.locator('#practiceQuizForm button[type="submit"]').click();
    assert((await page.locator('#practiceQuizResult').innerText()).includes('答對 6 / 6 題'));
    await page.locator('#practiceQuizForm button[type="reset"]').click();
    assert.equal(await page.locator('#practiceQuizForm input:checked').count(), 0);
    assert.equal(await page.locator('#practiceQuizResult').innerText(), '');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#pg-schedule-tab').click();
    await page.waitForFunction(() => document.getElementById('pg-schedule-pane').classList.contains('show'));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await Promise.all([page.waitForEvent('load'), page.locator('#practiceInitialDefaultBtn').click()]);
    await ready(page);
    assert.equal(await page.evaluate(() => PracticeStore.get().initialSelected), null);
    assert.equal(await page.evaluate(() => PracticeStore.get().selected.length), 6);
  });

  await test('Qry shortcuts fill without submitting and survive a stage-change reload', async (context, base) => {
    const page = await context.newPage();
    await page.goto(base + '/Qry/index.html');
    await page.locator('#q').fill('206057001');
    await page.locator('a[href="../Main/RegSub.html?fillCal=206057001"]').click();
    await page.waitForFunction(() => document.getElementById('calAddTB').value === '206057001');
    assert.equal(await page.evaluate(() => PracticeStore.get().cal.length), 0);
    assert(!page.url().includes('fillCal'));
    await page.evaluate(() => PracticeStore.setStage('confirm'));
    await page.goto(base + '/Qry/index.html');
    await page.locator('#q').fill('101067011');
    await page.locator('a[href="../Main/RegSub.html?fillCsl=101067011"]').click();
    await page.waitForFunction(() => document.getElementById('cslAddTB').value === '101067011' && PracticeStore.get().stage === 'overlap');
    assert.equal(await page.evaluate(() => PracticeStore.get().csl.length), 0);
    assert(!page.url().includes('fillCsl'));
  });

  await test('teacher update preserves drafts, rejects stale row settings, and reload synchronizes lists', async (context, base) => {
    const student = await context.newPage();
    await student.goto(base + '/Main/RegSub.html');
    await student.evaluate(() => PracticeStore.loadPreset('double-loss-trap'));
    await student.reload();
    await ready(student);
    await student.waitForSelector('#csTable tbody tr');
    const before = await student.locator('#csTable tbody tr').count();
    await student.evaluate(() => {
      window.oldSelectionForm = new FormData(document.getElementById('csForm'));
      window.oldSelectionForm.set('csDropCB2', 'true');
    });
    await openGuide(student, '#pg-schedule-tab');
    await student.locator('#practiceInitialCodes').fill('101067011');
    const teacher = await context.newPage();
    await teacher.goto(base + '/Teacher/index.html');
    await teacher.locator('[data-kind="cdl"]').click();
    await teacher.locator('[data-action="approve"][data-code="206050002"]').click();
    await student.locator('#practiceGuideDrawer .btn-close').click();
    await student.locator('#practiceExternalUpdate').waitFor({ state: 'visible' });
    assert.equal(await student.locator('#practiceInitialCodes').inputValue(), '101067011');
    assert.equal(await student.locator('#csTable tbody tr').count(), before, 'Do not erase drafts with an automatic reload');
    const result = await student.evaluate(async () => {
      const beforeState = JSON.stringify(PracticeStore.get());
      const response = await (await fetch('/RegCourseMVCD/Main/saveCoursesSelected', { method: 'POST', body: window.oldSelectionForm })).json();
      return { message: response.alertMessage, unchanged: beforeState === JSON.stringify(PracticeStore.get()) };
    });
    assert(result.message.includes('清單已更新'));
    assert(result.unchanged);
    await Promise.all([student.waitForEvent('load'), student.locator('#practiceExternalUpdate button').click()]);
    await ready(student);
    await student.waitForSelector('#csTable tbody tr');
    assert.equal(await student.locator('#csTable tbody tr').count(), before - 1);
    assert.equal(await student.locator('#practiceExternalUpdate').count(), 0);
    const query = await context.newPage();
    await query.goto(base + '/Qry/index.html');
    await query.locator('#q').fill('206050002');
    assert((await query.locator('#rows').innerText()).includes('已在退課清單'));
    assert(!(await query.locator('#rows').innerText()).includes('已選上'));
  });
  await test('teacher undo rolls back the original drop and its automatic add without a timetable clash', async (context, base) => {
    const student = await context.newPage();
    await student.goto(base + '/Main/RegSub.html');
    await student.evaluate(() => PracticeStore.loadPreset('swap-retry'));
    await student.reload();
    await ready(student);
    const original = await student.evaluate(() => JSON.stringify(PracticeStore.get().selected));
    await student.locator('#cdlLoadBtn').click();
    await student.locator('#cdlDiv a[onclick^="confirmCourseDelete"]').click();
    await student.waitForFunction(() => PracticeStore.get().cal.some(x => x.code === '101067011' && x.confirm === '課程已成功加簽'));
    const teacher = await context.newPage();
    await teacher.goto(base + '/Teacher/index.html');
    await teacher.locator('[data-kind="cdl"]').click();
    await teacher.locator('[data-action="undo"][data-code="101067021"]').click();
    assert.equal(await teacher.evaluate(() => JSON.stringify(PracticeStore.get().selected)), original);
    assert.equal(await teacher.evaluate(() => PracticeStore.get().addDone + PracticeStore.get().dropDone), 0);
    assert((await teacher.locator('#listDiv').innerText()).includes('尚未審核'));
    await teacher.locator('[data-kind="cal"]').click();
    assert((await teacher.locator('#listDiv').innerText()).includes('待完成加簽：衝堂'));
  });

  await test('confirmation from an old tab is rejected after another tab changes the stage', async (context, base) => {
    const student = await context.newPage();
    await student.goto(base + '/Main/RegSub.html');
    await student.evaluate(() => PracticeStore.loadPreset('swap-retry'));
    await student.reload();
    await ready(student);
    await student.locator('#cdlLoadBtn').click();
    await student.locator('#cdlDiv a[onclick^="confirmCourseDelete"]').waitFor();
    const teacher = await context.newPage();
    await teacher.goto(base + '/Teacher/index.html');
    await teacher.evaluate(() => PracticeStore.setStage('review'));
    await student.locator('#practiceExternalUpdate').waitFor();
    const before = await student.evaluate(() => JSON.stringify(PracticeStore.get()));
    await student.locator('#cdlDiv a[onclick^="confirmCourseDelete"]').click();
    await student.waitForFunction(() => document.getElementById('confirmMsgBody').innerText.includes('非學生確認期間'));
    assert.equal(await student.evaluate(() => JSON.stringify(PracticeStore.get())), before);
  });

  await test('batch allocation keeps the first successful preference and reports the other as waiting', async (context, base) => {
    const page = await context.newPage();
    await page.goto(base + '/Main/RegSub.html');
    await page.evaluate(() => PracticeStore.setStage('overlap'));
    await page.reload();
    await ready(page);
    await page.locator('#cslLoadBtn').click();
    await page.locator('#practiceCslBatchBlock summary').click();
    await page.locator('#cslAddBatchTB').fill('032002011 032002031');
    await page.locator('#cslAddBatchBtn').click();
    await page.waitForFunction(() => PracticeStore.get().csl.length === 2);
    assert.equal(await page.locator('#cslTotalCnt').innerText(), '2');
    await page.locator('#confirmMsgModal .btn-close').click();
    await page.locator('#cslTable').waitFor();
    await page.locator('#cslSeqEditBtn').click();
    await page.waitForFunction(() => [...document.querySelectorAll('#cslSortable tr')].every(row => row.draggable));
    await page.locator('#cslTable').evaluate(table => table.scrollIntoView({block:'center'}));
    const source = await page.locator('#cslSortable tr').nth(1).locator('td').first().boundingBox();
    const target = await page.locator('#cslSortable tr').nth(0).locator('td').first().boundingBox();
    await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
    await page.mouse.down();
    await page.mouse.move(source.x + source.width / 2 + 8, source.y + source.height / 2, {steps:3});
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, {steps:12});
    await page.mouse.up();
    assert((await page.locator('#cslSortable tr').first().innerText()).includes('032002031'));
    await page.locator('#cslSeqSaveBtn').click();
    await page.waitForFunction(() => PracticeStore.get().csl[0].code === '032002031');
    await page.locator('button[onclick="practiceRunAllocation()"]').click();
    await page.waitForFunction(() => document.getElementById('confirmMsgBody').innerText.includes('遞補分發模擬完成'));
    await page.locator('#confirmMsgModal.show').waitFor();
    const summary = await page.locator('#confirmMsgBody').innerText();
    const successLine = summary.split('\n').find(line => line.includes('分發選上：'));
    assert(successLine.includes('032002031'));
    assert(!successLine.includes('032002011'));
    assert(summary.includes('本梯次已選上科目衝堂'));
    await page.locator('#confirmMsgModal .btn-close').click();
    await page.locator('#csLoadBtn').click();
    await page.waitForFunction(() => document.getElementById('csDiv').innerText.includes('032002031'));
    assert(!(await page.locator('#csDiv').innerText()).includes('032002011'));
    await page.locator('#wlLoadBtn').click();
    await page.waitForFunction(() => document.getElementById('wlDiv').innerText.includes('032002011'));
    assert((await page.locator('#wlDiv').innerText()).includes('本梯次'));
  });

  await test('old waiting-list form cannot clear a reservation saved by another student tab', async (context, base) => {
    const first = await context.newPage();
    await first.goto(base + '/Main/RegSub.html');
    await first.evaluate(async () => {
      PracticeStore.setStage('overlap');
      const fd = new FormData(); fd.set('cslAddTB', '002348001');
      await fetch('/RegCourseMVCD/Main/addCourseSelectingList', { method: 'POST', body: fd });
      PracticeStore.runAllocation();
    });
    await first.reload();
    await ready(first);
    await first.locator('#wlLoadBtn').click();
    await first.locator('input[name="wlReserveCB"][value="002348001"]').waitFor();
    const second = await context.newPage();
    await second.goto(base + '/Main/RegSub.html');
    await ready(second);
    await second.locator('#wlLoadBtn').click();
    await second.locator('input[name="wlReserveCB"][value="002348001"]').check();
    await second.locator('#wlSaveBtn').click();
    await second.waitForFunction(() => PracticeStore.get().wl[0].reserve);
    await first.locator('#practiceExternalUpdate').waitFor();
    assert(!(await first.locator('input[name="wlReserveCB"][value="002348001"]').isChecked()));
    await first.locator('#wlSaveBtn').click();
    await first.waitForFunction(() => document.getElementById('confirmMsgBody').innerText.includes('清單已更新'));
    assert.equal(await first.evaluate(() => PracticeStore.get().wl[0].reserve), true);
  });

  await test('student query, apply, teacher approve, confirm add/drop, and final result', async (context, base) => {
    const page = await context.newPage();
    await page.goto(base + '/Qry/index.html');
    await page.locator('#q').fill('206057001');
    await page.locator('a[href="../Main/RegSub.html?fillCal=206057001"]').click();
    await page.waitForFunction(() => document.getElementById('calAddTB').value === '206057001');
    assert(await page.locator('#csCfmBtn').isHidden());
    await page.locator('#calAddReasonTB').fill('v1.4 發布流程驗證');
    await page.locator('#calAddBtn').click();
    await page.waitForFunction(() => PracticeStore.get().cal.some(x => x.code === '206057001'));
    const teacher = await context.newPage();
    await teacher.goto(base + '/Teacher/index.html');
    await teacher.locator('[data-action="approve"][data-code="206057001"]').click();
    await teacher.locator('#finishReviewBtn').click();
    await teacher.waitForURL('**/Main/RegSub.html');
    await page.reload(); await ready(page);
    await page.locator('#calLoadBtn').click();
    await page.locator('#calDiv a[onclick^="confirmCourseAdd"]').click();
    await page.waitForFunction(() => PracticeStore.get().selected.some(x => x.code === '206057001'));
    assert.equal(await page.evaluate(() => PracticeStore.totalCredits()), 21);
    await page.evaluate(() => PracticeStore.setStage('register'));
    await page.reload(); await ready(page);
    await page.locator('#cdlLoadBtn').click();
    await page.locator('#cdlAddTB').fill('101066001');
    await page.locator('#cdlAddReasonTB').fill('v1.4 發布退課驗證');
    await page.locator('#cdlAddBtn').click();
    await page.waitForFunction(() => PracticeStore.get().cdl.some(x => x.code === '101066001'));
    await teacher.goto(base + '/Teacher/index.html');
    await teacher.locator('[data-kind="cdl"]').click();
    await teacher.locator('[data-action="approve"][data-code="101066001"]').click();
    await teacher.locator('#finishReviewBtn').click();
    await teacher.waitForURL('**/Main/RegSub.html');
    await page.reload(); await ready(page);
    await page.locator('#cdlLoadBtn').click();
    await page.locator('#cdlDiv a[onclick^="confirmCourseDelete"]').click();
    await page.waitForFunction(() => !PracticeStore.get().selected.some(x => x.code === '101066001'));
    await page.locator('#confirmMsgModal.show').waitFor();
    await page.locator('#confirmMsgModal .btn-close').click();
    await page.locator('#csLoadBtn').click();
    await page.locator('#csCfmBtn').click();
    await page.waitForFunction(() => document.getElementById('cfmCsMsgBody').innerText.includes('6 門課，共 18 學分'));
    assert.equal(await page.evaluate(() => PracticeStore.get().addDone), 1);
    assert.equal(await page.evaluate(() => PracticeStore.get().dropDone), 1);
  });

  await test('upgrade reads legacy local data and safely refuses an incomplete old undo record', async (context, base) => {
    const page = await context.newPage();
    await page.goto(base + '/Main/RegSub.html');
    await ready(page);
    await page.evaluate(() => {
      const state = PracticeStore.get();
      const legacy = {
        stage: 'confirm', selected: state.selected.filter(x => x.code !== '101066001').map(x => ({code:x.code,channel:x.channel,room:x.room})),
        cal: [], cdl: [{code:'101066001', reason:'舊版資料升級驗證', time:'', channel:'網頁登記退課', note:{red:[],lines:[]}, result:'同意。', confirm:'退課成功'}],
        log: [], addDone:0, dropDone:1,
      };
      localStorage.setItem(SIMULATOR_CONFIG.storageKey, JSON.stringify(legacy));
    });
    await page.reload(); await ready(page);
    await page.waitForSelector('#csTable tbody tr');
    assert.equal(await page.locator('#csTable tbody tr').count(), 5);
    const teacher = await context.newPage();
    await teacher.goto(base + '/Teacher/index.html');
    await teacher.locator('[data-kind="cdl"]').click();
    await teacher.locator('[data-action="undo"][data-code="101066001"]').click();
    await teacher.waitForFunction(() => document.getElementById('practiceToastContainer').innerText.includes('舊版紀錄'));
    assert.equal(await teacher.evaluate(() => PracticeStore.get().selected.length), 5);
    assert.equal(await teacher.evaluate(() => PracticeStore.get().dropDone), 1);
  });

  await test('main layout fits phone, tablet, sidebar-width desktop, and wide desktop', async (context, base) => {
    for (const width of [320, 390, 768, 1024, 1280, 1600]) {
      const page = await context.newPage();
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base + '/Main/RegSub.html'); await ready(page);
      await page.waitForSelector('#csTable tbody tr');
      const layout = await page.evaluate(() => {
        const footer = document.getElementById('practiceFooter');
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          footerHeight: footer.getBoundingClientRect().height,
          firstRowTop: document.querySelector('#csTable tbody tr').getBoundingClientRect().top,
          footerTop: footer.getBoundingClientRect().top,
          collapsed: footer.classList.contains('is-footer-collapsed'),
        };
      });
      assert(!layout.overflow, 'Page overflow at ' + width);
      assert.equal(layout.collapsed, width < 768);
      assert(layout.footerHeight < 160, 'Footer dominates viewport at ' + width);
      assert(layout.firstRowTop < layout.footerTop - 30, 'List starts behind footer at ' + width);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForFunction(() => document.querySelector('#csTable tbody tr:last-child').getBoundingClientRect().bottom < document.getElementById('practiceFooter').getBoundingClientRect().top);
      if (width < 1200) {
        await page.locator('#mainNav .navbar-toggler').click();
        await page.locator('#navbarNav.show').waitFor();
        assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'Expanded navigation overflow at ' + width);
        await page.locator('#mainNav .navbar-toggler').click();
      }
      if (width < 768) {
        await page.locator('#togglePracticeFooterBtn').click();
        assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
        assert((await page.locator('#practiceFooter').boundingBox()).height < 450);
      }
      await page.close();
    }
  });

  await test('query, teacher, and login pages fit mobile; statement remains accessible', async (context, base) => {
    for (const route of ['Home/Index.html', 'Teacher/index.html', 'Qry/index.html']) {
      const page = await context.newPage(); await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(base + '/' + route);
      assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), route);
      await page.locator('#togglePracticeBannerBtn').click();
      assert.equal(await page.locator('#togglePracticeBannerBtn').getAttribute('aria-expanded'), 'true');
      assert(await page.locator('#practiceBannerDescription').isVisible());
      assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), route + ' expanded');
      await page.close();
    }
  });

  await test('mobile preference ordering also works with explicit move controls', async (context, base) => {
    const page = await context.newPage(); await page.setViewportSize({width:390,height:844});
    await page.goto(base + '/Main/RegSub.html');
    await page.evaluate(async () => {
      PracticeStore.setStage('overlap');
      const fd = new FormData(); fd.set('cslAddBatchTB', '032002011 032002031');
      await fetch('/RegCourseMVCD/Main/addBatchCourseSelectingList', {method:'POST',body:fd});
    });
    await page.reload(); await ready(page);
    await page.locator('#cslLoadBtn').click(); await page.locator('#cslTable').waitFor();
    await page.locator('#cslSeqEditBtn').click();
    const up = page.locator('#cslSortable tr').nth(1).locator('[data-order-move="up"]');
    await up.focus();
    assert((await up.boundingBox()).y + (await up.boundingBox()).height < (await page.locator('#practiceFooter').boundingBox()).y);
    await up.press('Enter');
    assert((await page.locator('#cslSortable tr').first().innerText()).includes('032002031'));
    await page.locator('#cslSeqSaveBtn').click();
    await page.waitForFunction(() => PracticeStore.get().csl[0].code === '032002031');
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  });

  await test('login heading, panel, and primary action fit the viewport instead of only avoiding overflow', async (context, base) => {
    for (const [width,height] of [[320,844],[390,844],[768,900],[1024,768],[1280,720],[1600,900]]) {
      const page=await context.newPage(); await page.setViewportSize({width,height});
      await page.goto(base + '/Home/Index.html');
      const layout=await page.evaluate(()=>{
        const panel=document.querySelector('.practice-login-panel').getBoundingClientRect();
        const heading=document.querySelector('.practice-login-heading').getBoundingClientRect();
        const button=document.getElementById('loginBtn').getBoundingClientRect();
        return {overflow:document.documentElement.scrollWidth>innerWidth,panel:{x:panel.x,width:panel.width},headingRight:heading.right,buttonBottom:button.bottom,buttonHeight:button.height};
      });
      assert(!layout.overflow, 'Login overflow at ' + width);
      assert(layout.buttonBottom < height - 8, 'Login button starts below viewport at ' + width);
      assert(layout.buttonHeight >= 44);
      if (width >= 1100) assert(layout.headingRight < layout.panel.x, 'Columns overlap at ' + width);
      await page.close();
    }
    const zoom=await context.newPage(); await zoom.setViewportSize({width:1280,height:900});
    await zoom.goto(base + '/Home/Index.html');
    await zoom.evaluate(()=>document.documentElement.style.fontSize='200%');
    assert(!(await zoom.evaluate(()=>document.documentElement.scrollWidth>innerWidth)), 'Login overflows with 200% text');
    await zoom.locator('#loginBtn').scrollIntoViewIfNeeded();
    assert(await zoom.locator('#loginBtn').isVisible());
  });

  await test('practice login supports Enter without posting to the static Pages URL', async (context, base) => {
    const page=await context.newPage(); await page.goto(base + '/Home/Index.html');
    assert.equal(await page.locator('#LDAPTB').inputValue(), '113999001');
    await page.locator('#passTB').press('Enter');
    await page.waitForURL('**/Main/RegSub.html'); await ready(page);
    await page.waitForSelector('#csTable tbody tr');
    assert.equal(await page.evaluate(()=>PracticeStore.get().selected.length), 6);
  });


  await test('days 1-3 use the real stage control, import initial failures, register and allocate on mobile', async (context, base) => {
    const page=await context.newPage();await page.setViewportSize({width:390,height:844});
    await page.goto(base+'/Main/RegSub.html');await ready(page);
    await page.locator('#togglePracticeFooterBtn').click();
    await Promise.all([page.waitForEvent('load'),page.locator('[data-practice-stage="adddrop"]').click()]);await ready(page);
    assert.equal(await page.evaluate(()=>courseSelect),'secondon');
    assert.equal(await page.evaluate(()=>PracticeStore.get().wl.length),2);
    await page.locator('#calLoadBtn').waitFor({state:'hidden'});
    await page.locator('#wlLoadBtn').click();
    await page.locator('#wlDiv summary').click();
    await page.locator('#practiceInitialFailuresTB').fill('032002021');
    await Promise.all([page.waitForEvent('load'),page.getByRole('button',{name:'取代遞補清單',exact:true}).click()]);await ready(page);
    assert.equal(await page.evaluate(()=>PracticeStore.get().wl.length),1);
    await page.locator('#cslLoadBtn').click();
    await page.locator('#practiceCslBatchBlock').waitFor({state:'visible'});
    await page.locator('#practiceCslBatchBlock summary').click();
    await page.locator('#cslAddBatchTB').fill('032002011');await page.locator('#cslAddBatchBtn').click();
    await page.locator('#confirmMsgModal.show').waitFor();await page.locator('#confirmMsgModal .btn-close').click();
    await page.locator('#cslTable').waitFor();
    await page.getByRole('button',{name:'模擬下午 5:00 遞補分發'}).click();
    await page.waitForFunction(()=>PracticeStore.get().selected.some(x=>x.code==='032002011'));
    assert.equal(await page.evaluate(()=>PracticeStore.get().cal.length),0);
    assert(await page.evaluate(()=>PracticeStore.get().wl.some(x=>x.code==='032002021')));
    assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)));
  });

  await test('teacher approval records queue time and student releases one seat per waiter using visible controls', async (context, base) => {
    const page=await context.newPage();await page.goto(base+'/Main/RegSub.html');await ready(page);
    await page.evaluate(()=>PracticeStore.addDemoWaiter('002348001'));
    await page.locator('#calLoadBtn').click();await page.locator('#calAddTB').fill('002348001');
    await page.locator('#calAddReasonTB').fill('候補時間演練');await page.locator('#calAddBtn').click();
    await page.waitForFunction(()=>PracticeStore.get().cal.length===1);
    const teacher=await context.newPage();await teacher.goto(base+'/Teacher/index.html');
    await teacher.locator('[data-action="approve"][data-code="002348001"]').click();
    assert.equal(await teacher.evaluate(()=>PracticeStore.limitedQueueInfo('002348001').position),2);
    await page.evaluate(()=>PracticeStore.setStage('confirm'));await page.reload();await ready(page);
    await page.setViewportSize({width:390,height:844});await page.locator('#calLoadBtn').click();
    await page.locator('#calDiv summary').click();
    assert((await page.locator('#calDiv details').innerText()).includes('目前第 2 位'));
    const approved=await page.evaluate(()=>PracticeStore.get().cal[0].approvedAt);
    await page.getByRole('button',{name:'模擬釋出 1 名額',exact:true}).click();
    await page.locator('#calDiv details:not([open])').waitFor();
    assert.equal(await page.evaluate(()=>PracticeStore.limitedQueueInfo('002348001').position),1);
    assert(!(await page.evaluate(()=>PracticeStore.get().selected.some(x=>x.code==='002348001'))));
    await page.locator('#calDiv summary').click();
    await page.getByRole('button',{name:'模擬釋出 1 名額',exact:true}).click();
    await page.waitForFunction(()=>PracticeStore.get().selected.some(x=>x.code==='002348001'));
    assert.equal(await page.evaluate(()=>PracticeStore.get().addDone),1);
    assert.equal(await page.evaluate(()=>PracticeStore.get().cal[0].approvedAt),approved);
    assert.equal(await page.evaluate(()=>PracticeStore.limitedQueueInfo('002348001').available),0);
    assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)));
  });

  await test('query and teacher pages fit all six widths with actual application rows', async (context, base) => {
    const seed=await context.newPage();await seed.goto(base+'/Main/RegSub.html');await ready(seed);
    await seed.evaluate(async()=>{const fd=new FormData();fd.set('calAddTB','002348001');fd.set('calAddReasonTB','版面驗證');await fetch('/RegCourseMVCD/Main/addCourseAddingList',{method:'POST',body:fd});});
    await seed.close();
    for (const width of [320,390,768,1024,1280,1600]) {
      for (const route of ['Teacher/index.html','Qry/index.html']) {
        const page=await context.newPage();await page.setViewportSize({width,height:900});await page.goto(base+'/'+route);
        if (route.startsWith('Qry')) {await page.locator('#q').fill('002348001');assert(await page.getByText('002348001',{exact:true}).first().isVisible());}
        else {
          const approve=page.locator('[data-action="approve"][data-code="002348001"]');
          assert(await approve.isVisible());
          if (width<768) assert((await approve.boundingBox()).height>=44);
          await approve.focus();
          const box=await approve.boundingBox();assert(box.x>=0&&box.x+box.width<=width,'Teacher action cannot be reached at '+width);
          assert((await page.locator('#listDiv tbody td:nth-child(2)').boundingBox()).width>=160);
          await page.locator('#listDiv .table-responsive').evaluate(el=>{el.scrollLeft=0;});
        }
        assert((await page.locator('.regcourse-table thead').boundingBox()).height<75,'Table heading too tall at '+width);
        assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)),route+' at '+width);
        await page.close();
      }
    }
  });


  await test('manual screenshots preserve registration and confirmation columns, and canceling confirmations changes nothing', async (context, base, dialogs) => {
    const page=await context.newPage();await page.goto(base+'/Main/RegSub.html');await ready(page);
    await page.evaluate(async()=>{
      for (const [kind,code] of [['cal','206057001'],['cdl','101066001']]) {
        const fd=new FormData();fd.set(kind+'AddTB',code);fd.set(kind+'AddReasonTB','手冊欄位核對');
        await fetch('/RegCourseMVCD/Main/'+(kind==='cal'?'addCourseAddingList':'addCourseDeletingList'),{method:'POST',body:fd});
      }
    });
    await page.reload();await ready(page);
    const headers=async(kind)=>(await page.locator('#'+kind+'Div thead th').allTextContents()).map(x=>x.replace(/\s+/g,''));
    for (const kind of ['cal','cdl']) {
      await page.locator('#'+kind+'LoadBtn').click();await page.locator('#'+kind+'Div tbody tr').waitFor();
      assert.deepEqual(await headers(kind),['序號','科目代號',kind==='cal'?'科目名稱上課時間':'科目名稱',kind==='cal'?'加簽理由':'退課理由','登記時間登記管道','備註','加退選異動','刪除']);
      assert((await page.locator('#'+kind+'Div').innerText()).includes('手冊欄位核對'));
      assert.equal(await page.locator('#'+kind+'Div input[name="'+kind+'DelCB"]').count(),1);
    }
    await page.evaluate(()=>{PracticeStore.setStage('review');PracticeStore.reviewAll('cal',true);PracticeStore.reviewAll('cdl',true);PracticeStore.setStage('confirm');});
    await page.reload();await ready(page);
    const before=await page.evaluate(()=>JSON.stringify(PracticeStore.get()));
    for (const kind of ['cal','cdl']) {
      await page.locator('#'+kind+'LoadBtn').click();await page.locator('#'+kind+'Div tbody tr').waitFor();
      assert.deepEqual(await headers(kind),['序號','科目代號',kind==='cal'?'科目名稱上課時間':'科目名稱',kind==='cal'?'加簽理由':'退課理由','登記時間登記管道','備註','加退選異動','教師核定結果',kind==='cal'?'加簽確認':'退課確認']);
      assert.equal(await page.locator('#'+kind+'Div input[type="checkbox"]').count(),0);
      await page.locator('#'+kind+'Div').getByRole('link',{name:'確認',exact:true}).click();
      await page.waitForFunction(()=>!document.getElementById('loadingModal').classList.contains('show'));
      assert.equal(await page.evaluate(()=>JSON.stringify(PracticeStore.get())),before);
    }
    assert(dialogs.some(x=>x.message.includes('206057001')&&x.message.includes('您確定要加入這門課程嗎')));
    assert(dialogs.some(x=>x.message.includes('101066001')&&x.message.includes('您確定要刪除這門課程嗎')));
  },{dismissDialogs:true});

  await test('manual confirmation status texts appear in the table and rejected courses never expose confirm actions', async (context, base) => {
    const page=await context.newPage();await page.goto(base+'/Main/RegSub.html');await ready(page);
    for (const [preset,text] of [
      ['swap-retry','核定同意，待完成加簽：衝堂。退課成功後將自動重試。'],
      ['credit-cap-retry','核定同意，待完成加簽：超過學分上限。退課成功後將自動重試。']
    ]) {
      await page.evaluate(p=>PracticeStore.loadPreset(p),preset);await page.reload();await ready(page);
      await page.locator('#calLoadBtn').click();await page.locator('#calDiv tbody tr').waitFor();
      assert((await page.locator('#calDiv').innerText()).includes(text));
      assert.equal(await page.locator('#calDiv').getByRole('link',{name:'確認',exact:true}).count(),0);
    }
    for (const outcome of ['full','over','reject']) {
      await page.evaluate(async outcome=>{
        PracticeStore.reset();
        const fd=new FormData();fd.set('calAddTB','002348001');fd.set('calAddReasonTB','狀態逐字核對');
        await fetch('/RegCourseMVCD/Main/addCourseAddingList',{method:'POST',body:fd});
        if(outcome==='over'){const state=PracticeStore.get();state.addDone=6;localStorage.setItem(SIMULATOR_CONFIG.storageKey,JSON.stringify(state));}
        PracticeStore.setStage('review');PracticeStore.review('cal','002348001',outcome!=='reject');PracticeStore.setStage('confirm');
      },outcome);
      await page.reload();await ready(page);await page.locator('#calLoadBtn').click();await page.locator('#calDiv tbody tr').waitFor();
      const cells=page.locator('#calDiv tbody tr').first().locator('td');
      if(outcome==='reject') {assert.equal((await cells.nth(7).innerText()).trim(),'不同意。');assert.equal((await cells.nth(8).innerText()).trim(),'');}
      else assert((await cells.nth(8).innerText()).includes(outcome==='full'?'核定同意，候補中：課程人數已額滿。':'加簽失敗，異動科目超過上限。'));
      assert.equal(await page.locator('#calDiv').getByRole('link',{name:'確認',exact:true}).count(),0);
    }
  });

  const {defaultBrowserType,...phone}=devices['iPhone 13'];
  await test('touch portrait and landscape can read long bilingual settings, close the modal, and submit the add form', async(context,base)=>{
    for (const viewport of [{width:390,height:844},{width:844,height:390}]) {
      const page=await context.newPage();await page.setViewportSize(viewport);
      await page.goto(base+'/Qry/index.html');await page.locator('#q').fill('002348001');
      await page.getByRole('button',{name:'檢視選課設定',exact:true}).tap();
      const modal=page.locator('#courseSettingModal');await modal.locator('.modal-dialog').waitFor();
      const labels=await modal.locator('.cs-label').allTextContents();
      for (const label of ['是否開放加簽','是否開放退課','加簽確認','退課確認','是否參加遞補']) assert(labels.some(x=>x.includes(label)),label);
      assert((await modal.innerText()).includes('遞補順序依據核定時間'));
      assert((await modal.innerText()).includes('Waitlist priority is determined by the time of approval'));
      const last=modal.locator('.cs-label').last();await last.scrollIntoViewIfNeeded();
      const box=await last.boundingBox();assert(box.y>=0&&box.y<viewport.height,'Last setting cannot be reached');
      assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)));
      await modal.locator('.btn-close').tap();await modal.waitFor({state:'hidden'});
      await page.goto(base+'/Main/RegSub.html');await ready(page);await page.evaluate(()=>PracticeStore.reset());
      await page.goto(base+'/Main/RegSub.html?fillCal=206057001');
      await page.waitForFunction(()=>document.getElementById('calAddTB').value==='206057001');
      assert((await page.locator('#calAddTB').boundingBox()).width >= (await page.locator('#calAddReasonTB').boundingBox()).width*0.9,'Course input remains a narrow Bootstrap column');
      assert((await page.locator('#practiceFillNotice').innerText()).includes('206057001'));
      await page.locator('#calAddReasonTB').tap();await page.locator('#calAddReasonTB').fill('觸控與橫向版面驗收');
      await page.locator('#calAddBtn').tap();await page.waitForFunction(()=>PracticeStore.get().cal.length===1);
      assert.equal(await page.evaluate(()=>PracticeStore.get().cal[0].reason),'觸控與橫向版面驗收');
      await page.locator('#calDiv tbody tr').waitFor();
      assert.equal(await page.locator('#practiceFillNotice').count(),0);
      await page.locator('#cdlLoadBtn').tap();
      assert((await page.locator('#cdlAddTB').boundingBox()).width >= (await page.locator('#cdlAddReasonTB').boundingBox()).width*0.9,'Drop input remains a narrow Bootstrap column');
      await page.locator('#cdlAddTB').fill('101066001');await page.locator('#cdlAddReasonTB').fill('觸控退課申請驗收');
      await page.locator('#cdlAddBtn').tap();await page.waitForFunction(()=>PracticeStore.get().cdl.length===1);
      await page.locator('#cdlDiv tbody tr').waitFor();
      assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)));
      if(process.env.PLAYWRIGHT_SCREENSHOT_DIR){await fs.mkdir(process.env.PLAYWRIGHT_SCREENSHOT_DIR,{recursive:true});await page.screenshot({scale:'css',path:path.join(process.env.PLAYWRIGHT_SCREENSHOT_DIR,engine+'-touch-'+viewport.width+'.png')});}
      await page.close();
    }
  },phone);

  console.log(`\n=== ALL ${passed} ${engine.toUpperCase()} BROWSER TESTS PASSED ===`);
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  if (server.listening) await new Promise(resolve => server.close(resolve));
});
