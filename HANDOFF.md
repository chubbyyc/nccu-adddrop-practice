# 開發交接文件（HANDOFF）

本文件供後續接手的開發工具或 AI Agent 快速掌握現況、架構邊界與待辦項目，無需重讀完整對話歷史。

## 1. 倉庫與部署現況
- **主要工作倉庫（Fork）**：`https://github.com/chubbyyc/nccu-adddrop-practice`（分支 `main`，commit `44379d6` 之後即為本次交接提交）
- **線上 GitHub Pages**：`https://chubbyyc.github.io/nccu-adddrop-practice/`（由 `main /` 自動部署）
- **上游倉庫（唯讀，請勿推送）**：`https://github.com/miketsao0106/nccu-adddrop-practice`
  - **未經使用者明確指示前，絕對不要 push 或發 PR 至上游 `miketsao0106/nccu-adddrop-practice`。**
- **目前版本**：`v1.4（封測參考版・完整互動演練）`
  - 已合併 PR #1、PR #2、PR #3、PR #4（全部在 `chubbyyc/nccu-adddrop-practice`）
  - GitHub Actions CI（`.github/workflows/verify.yml`）：v1.3 已通過；v1.4 PR #4 已合併，main 的 verify／browser 通過；後續修正結果請見對應 Fork PR
  - 自動化驗證套件（`tests/verify-simulator.js`）：`58 / 58 PASS`（另有 20 組瀏覽器測試，Chromium／WebKit 各執行）（本機）

## 2. 不可違反的邊界與慣例
1. **官方原始檔案維持 0 diff**：**絕對不要修改**以下三個檔案（維持與 `upstream/main` 完全一致）：
   - `Scripts/RegCourseMainScript.js`
   - `Scripts/RegCoursePartialViewScript.js`
   - `Scripts/data/courses.js`
2. **不要提交私人或參考文件**：勿將外部 `.docx` 操作說明或截圖提交進 Git。
3. **集中設定**：學期名稱、規則上限、確定／推測提示文字、版本資訊與衝堂解析共用工具統一放在 `Scripts/simulator-config.js`。
4. **靜態資源快取破壞參數**：每次更新自訂 CSS/JS 時，同步更新 `Home/Index.html`、`Main/RegSub.html`、`Teacher/index.html`、`Qry/index.html` 的 `?v=1.x` 查詢參數，避免 GitHub Pages 舊訪客吃到快取。
5. **登記清單 DOM 相容性**：`#cslTable` 的第 0 欄必須保留為 `志願序`，且表身為 `<tbody id="cslSortable"><tr data-id="...">`，以相容官方 `RegCourseMainScript.js`。
6. **頁尾響應式行為**：桌面（`>= 768px`）預設展開 `#practiceFooterControls`；手機（`< 768px`）預設收合為精簡列（`#practiceFooter.is-footer-collapsed`）。

## 3. 檔案架構一覽
| 檔案 | 職責 |
|---|---|
| `Scripts/simulator-config.js` | 版本資訊、規則上限、`messages`（標記 `confirmed` / `inferred`）、`fullDemoCodes`、共用 `parseSlots` / `clashCourses` |
| `Scripts/data/data.js` | 在 `courses.js`（164 門）上疊加 13 門「規則示範」課（共 177 門）、學制設定（`STUDENT_PROFILES`）、初始選課清單 |
| `Scripts/mock-server.js` | 攔截 `/RegCourseMVCD/Main/*` 的 `fetch` 請求；實作 `localStorage` 狀態、五階段流程、併行遞補分發、自動重試、教師審核／預覽／撤銷重審、5 組一鍵情境包、課表衝堂預覽、`auditCoursesSelected` |
| `Scripts/practice-ui.js` | 全站非官方聲明橫幅、`版本差異說明` 彈窗、`練習引導 & 衝堂對照表` 抽屜（含 `一鍵情境包`、`我的課表`、6 題小測驗、9 任務、4×3 對照表、三階段時程）、頁尾收合與 `ResizeObserver` 留白同步 |
| `Styles/practice.css` | 練習版附加樣式（橫幅、對照表、課表衝堂覆蓋層、情境包卡片、頁尾收合） |
| `Main/RegSub.html` | 學生端主頁（官方骨架＋響應式學生基本資料＋可收合頁尾＋`?v=1.4.10`） |
| `Home/Index.html` | 登入頁（響應式登入表單＋`?v=1.4.10`） |
| `Teacher/index.html` | 教師審核示意頁（批次同意／不同意、核定預覽、`撤銷重審`、1280px 無水平裁切） |
| `Qry/index.html` | 課程查詢頁（`⋯` 雙語選課設定彈窗、示範課篩選、`與課表衝堂` 紅標與 `不與課表衝堂` 篩選） |
| `tests/verify-simulator.js` | 零依賴 Node 自動化測試套件（58 項測試） |
| `tests/verify-browser.js` | Playwright 瀏覽器回歸（20 組，雙引擎） |
| `.github/workflows/verify.yml` | push / PR 至 `main` 時逐檔 `node --check` 並執行測試 |

## 4. 後續待辦清單（v1.4+）

### P0：v1.4 已完成
1. `confirmCourseSelected`：回傳門數／學分摘要與低學分警告；本機確認不會傳送到學校。
2. `addBatchCourseSelectingList`：以空白／逗號（含全形）／換行解析九碼科號並取代 `S.csl`。略過格式錯誤、查無科號、重複、已選上、已結束、已在遞補清單及超過合計上限的項目；空白輸入不清空清單，全數無效的非空輸入會取代為空清單。上限集中於 `rules.selectingWaitingLimit`（50）。
3. `saveCsl`：依原始列 ID 對應 `cslSeqDDL1..N`，保存新的志願序，同時支援刪除與保留設定。
4. `runAllocation`：額滿時移入 `S.wl`、寫入 `S.fdl`，保留原課與加退課申請；自行退選後先重試加簽，再儲存、派送事件並依最終學分警告。學生端同步更新加簽／退課分頁。
5. Qry：依本機狀態顯示已選上／已在加簽清單／已在退課清單，支援 storage、pageshow 與本頁更新事件。已提供「帶入加簽／帶入登記」連結：以 `fillCal`／`fillCsl` query 帶入學生端，等待階段初始化後切換分頁並填入科號；需要切換階段時，重載後保留待填科號。成功帶入後移除 query，不自動送出申請。

P0 階段新增 7 項回歸測試（當時共 21 項）。本次三個官方原始檔與 `upstream/main` 完全一致；HTML 自訂資源快取參數已升至 `?v=1.4.7`。初次開發分支為 `codex/v1.4-p0`，透過 Fork 的 [PR #4](https://github.com/chubbyyc/nccu-adddrop-practice/pull/4) 整合。PR #4 已合併至 Fork main，初次 Pages 部署 commit 為 `d1f61e5`；未向 upstream 推送或發 PR。使用者已要求後續完成的工作一律推送至 PR，供跨電腦接續。後續變更另開 Fork PR。

### P1：v1.4 已完成
- **自訂初始課表匯入**：抽屜「我的課表」分頁，貼上九碼科號後先預覽學分／衝堂。格式錯誤、查無科號或已結束課程會整批擋下；去除重複後可套用，即使學分超限或有衝堂也允許用來演練。
- `PracticeStore.previewInitialSchedule(text)` 不寫入狀態；`importInitialSchedule(text)` 再次驗證，保留目前學制、清空演練紀錄並重回登記階段。自訂基準保存在同一 STORE_KEY 的 `initialSelected`；`reset()` 回到自訂基準，`restoreDefaultSchedule()` 清除基準並還原網站預設。五組情境包維持固定內容，載入情境包不會刪除自訂基準。
- **2 分鐘防踩雷小測驗**：同一抽屜新增 6 題，包含兩頭空、核定即加簽自動重試、學分下限、優先保留、額滿候補及異動額度。全部作答後顯示分數與解析；可重新作答，不影響選課狀態。題目與計分在 `Scripts/practice-ui.js`，規則數字取自集中設定。
- P1 階段新增 4 項 Node 回歸測試（當時共 25 項）；另以 Chromium 無頭瀏覽器檢查錯誤／有效匯入、預覽失效、套用重載、小測驗計分與重答、390px 手機排版及還原預設。HTML 自訂資源快取升至 `?v=1.4.7`，後續更動請繼續升版。

### v1.4 整合檢查：已完成
- 已重現跨分頁清單過期：另一分頁將課表改為 1 門，原學生分頁仍顯示舊的 6 門。
- `csView`／`cslView`／`wlView` 提供 `practiceSnapshot` 隱藏欄位；`saveCoursesSelected`／`saveCsl`／`saveWl` 在修改任何資料前檢查清單內容、階段與學制。缺少或過期快照會回傳 `messages.STALE_LIST`，不修改狀態。測試或外部工具直接呼叫這三個路由時，需先取得最新部分畫面的快照。
- 學生端透過 storage／focus／pageshow 偵測外部分頁更新並顯示重新載入提示，不自動清除草稿。同頁更新不觸發外部更新提示。
- 核心 Node 測試共 36 項，新增 HTML 內嵌語法與四頁快取版本一致性檢查、過期退選及排序回歸。
- `tests/verify-browser.js` 提供 14 組 Playwright 回歸；測試伺服器自行啟停，使用獨立瀏覽器 context 與鎖定版本的本機 vendor 套件，不影響網站正式資源載入。GitHub Actions 新增 `browser` job（固定 Ubuntu 24.04，與 Playwright 1.58.2 支援範圍一致），失敗截圖會上傳 artifact。
- 開發依賴與鎖檔為 `package.json`／`package-lock.json`；執行 `npm ci`、`npx playwright install chromium`、`npm run test:browser`。核心 `node tests/verify-simulator.js` 仍為零依賴。

### 撤銷重審與階段邊界：已完成
- `drop(code, record)` 在退課確認或核定即退課時記錄 `record.undoDrop`：原課完整欄位與順序、原學分／科號及觸發成功的自動加簽。撤銷會回滾這些相依加簽、還原狀態與計數，避免新舊課同時留在課表。
- `previewUndoReview(kind, code)` 提供可否撤銷與原因；教師端撤銷前顯示實際影響。若相依課程後續變更、重新審核或還原會造成新的衝堂／超學分，拒絕回滾並保留資料。可先撤銷相依加簽，再撤銷原退課。
- 審核紀錄新增 `reviewVersion`，防止舊的退課還原紀錄覆蓋新的審核。舊版已完成退課缺少 `undoDrop` 時不嘗試猜測還原，需重設或重新載入情境包。
- 確認加簽／退課限定 confirm 階段；申請刪除限定 register／overlap；登記排序與分發限定 overlap。拒絕操作不會修改狀態，提示文字集中於設定檔並標記 inferred。
- 新增撤銷相依回滾、後續異動保護、反向撤銷順序與延遲階段請求測試；目前核心 34 項、瀏覽器 5 組。

### 單梯次分發順序：已完成
- 已重現同梯次兩個衝堂志願依序成功、後者擠退前者，但摘要仍列出兩門都成功的問題。
- `runAllocation()` 以 `allocatedThisRound` 保留本梯次已選上的科目，後續衝堂志願寫入落選紀錄並移至遞補；不改寫使用者原本的 reserve 勾選。反向保存志願序後會選上反向的第一個可分發科目。
- 瀏覽器端另重現官方骨架在 overlap 階段會隱藏批次匯入／志願序，且原拖曳列缺少 draggable。`initOverlapTools()` 以 MutationObserver 在部分畫面重載後補顯明確標示的練習版工具、志願序欄與編輯中的 draggable 屬性，三個官方檔案未改動。
- 此為單人模擬規則，集中設定 `ALLOCATION_ROUND_CLASH` 與版本差異 inferred 區已明確標記，待正式資料核對；不聲稱模擬全校點數與身分分發。
- 新增排序影響分發結果的 Node 測試，以及實際批次匯入→原生拖曳→儲存志願序→分發→成功摘要→選課／遞補清單的瀏覽器測試。目前核心 35 項、瀏覽器 6 組。

### 遞補保留設定一致性：已完成
- `wlView`／`saveWl` 使用與選課、登記清單相同的快照檢查，避免舊表單將另一分頁剛儲存的 reserve 勾選清空。
- 新增 Node 回歸與兩個學生分頁實際勾選／儲存的瀏覽器流程；目前核心 36 項、瀏覽器 7 組，快取版本 `?v=1.4.7`。

### 發布驗證與結果確認按鈕：已完成修正
- PR #4 已合併並部署 v1.4。線上既有 7 組回歸通過，四個 HTML 與三支自訂腳本逐檔符合合併內容。
- 更完整的學生申請→教師審核→學生確認流程揭露 `#csCfmBtn` 在 confirm 階段仍被 `printedAddDelDisCtrl` 隱藏。修正 Main HTML 的階段類別，於 overlap／register／review 階段隱藏，confirm 階段可點擊；官方三個檔案不變。
- 瀏覽器回歸增加完整加退課與最終門數／學分確認，以及舊版 localStorage 讀取與缺少 undoDrop 的安全拒絕，總計 9 組。完整發布檢查模板見 RELEASE_CHECKLIST。

### 介面精簡與 RWD：已調整
- 使用者要求降低「AI 感」及修正導覽換行、留白與固定頁尾問題。保留青色選課系統與官方 DOM，相同功能的入口不再在頂部與頁尾重複。
- 網站聲明、加點說明、教師／Qry 說明及批次匯入採可展開區；非官方標示仍常駐。Banner 的 sessionStorage 值為 1 收合、0 展開；無值預設收合。
- 頁尾仍維持 >=768px 預設展開、手機預設收合；版權移到正常文件流，狀態改成文字，展開控制在手機有高度限制與內部捲動。ResizeObserver 繼續同步底部留白。
- `initOverlapTools()` 新增上移／下移按鈕，更新第 0 欄的純數字志願序及既有 data-id；不新增或改寫清單資料，仍交由 saveCsl 儲存。原生拖曳保留。
- Chromium 在 320–1600px 檢查頁面溢出、首／末列可見性、導覽與頁尾展開，並驗證手機視窗與鍵盤移動排序；目前核心 36 項、瀏覽器 12 組。實體裝置與 Safari 手勢仍未測試。
- 拖曳開始會指定來源列與 dataTransfer；焦點避讓限定真正的表單控制項，不處理分頁容器，避免拖曳中跳動。登記／遞補總筆數在本機狀態更新時同步，避免匯入後仍顯示舊值。
- 自訂 CSS/JS 快取版本更新至 v1.4.7。畫面用語由「練習引導」精簡為「練習說明」、情境包分頁為「情境練習」；API、任務與 preset ID 不變。
- 使用者已確認本次可先依交接紀錄整理 doc 差異。詳見 DOC_COMPARISON.md；沒有取得 12/16 v1 原始 Word，不能宣稱已重新逐頁審核。

### 登入頁 RWD 補驗證
- 原登入兩欄總寬加上 gap 超出容器，標題與語言連結互擠，面板固定高度也使主要操作位置過低。改成 Grid，1100px 以下改為校名→登入→其他系統；移除固定最小高度，保留原校方連結與說明。
- 新生密碼及原頁瀏覽器限制改為可展開說明；練習帳密提示放在欄位前。登入使用表單 submit 事件攔截，Enter 與按鈕都經本機模擬路由，避免向靜態 Pages URL POST。
- 新增登入首屏主要操作與 Enter 登入兩組瀏覽器回歸，總計 14 組；檢查 320、390、768、1024、1280、1600px 及 200% 文字大小。自訂資源與 login.css 快取版號為 v1.4.8。
- 使用者已提供 `2026_12.16_v1 (1).docx`，已讀正文、24 張內嵌圖並更新 DOC_COMPARISON；它是操作手冊，沒有練習站的 RWD／像素／SSO 驗收要求。尚缺對方原始範圍交代及完整逐課資格／學分資料。候補核定與排除時間排序、第 1–3 天流程、十二格逐項自動驗收仍未完整實作或驗證，不能全歸因於缺資料。原始外部檔案不提交。

### 手冊可實作部分補齊
- 新增 `adddrop`（第 1–3 天）對應官方 `secondon`；登記、排序、遞補與分發接受 adddrop／overlap，加簽登記仍限定 overlap／register。自行退選與遞補儲存也會驗證開放階段，避免新鮮表單繞過關閉期。既有退選測試改在合法的 overlap 執行。
- `demoInitialFailedCodes` 集中於 simulator-config。首度進入 adddrop 將可用示範初選落選科目帶入 wl，受 50 科合計限制，排除已選上／已在清單；`initialFailuresImported` 防重複。`importInitialFailures(text)` 原子驗證後取代 wl，不加入 cal。
- 候補狀態新增 `seatAvailability`、`seatQueues`、`queueSequence`、`demoEnrollments`；加簽紀錄另存 `approvedAt`、`queueEnteredAt`、`queueOrder`。舊資料無核定時間時保留未知，不以遷移時間冒充。
- 本機名額以課程 limit（未知上限暫用一席示範）限制可用席數；虛構背景席釋出後依隊首遞補，背景席用完可模擬已選上的示範候補者退課，不自動退掉練習學生。入隊／核定時間與虛構候補者可於確認清單的「候補演練設定」查看及操作。
- 符合條件者以核定時間入隊；先受衝堂／超學分阻擋者，排除後才入隊。新的衝堂或額度問題在本機異動／名額事件重檢；同時入隊及跨科目順序是練習假設。限額且需學生確認的課程，無名額時保留待確認，不擅自加入自動候補，待學校確認規則。
- `undoDrop` 新增名額／候補前後快照與相依入隊欄位，後續佇列異動時拒絕覆寫。舊版涉及限額課程且缺少名額還原資料的退課紀錄安全拒絕還原。一般舊版非限額紀錄仍可按原規則還原。
- 十二格換課驗證每格執行四個分支（兩種審核順序 × 確認／不確認退課），共 48 次；另補初選帶入、候補時間、容量、重入隊及撤銷保護測試，核心共 58 項。瀏覽器共 17 組，新增手機完整第 1–3 天流程、真實審核／逐一釋席，以及 Qry／教師 320–1600px 檢查。
- 手機焦點避讓會記錄指標目標，指標按下期間不移動目標；鍵盤／程式焦點仍避讓。已重現並修復 pointerdown 在按鈕、捲動後 pointerup 落到表單而取消點擊的問題。教師／Qry 表格可鍵盤捲動並有提示，教師標題不折行、課名欄至少 160px、手機審核按鈕至少 44px 高。
- 自訂資源版號 v1.4.9。三個官方原始檔不改；未向 upstream 推送。學校補件與保留假設獨立列於 SCHOOL_DATA_REQUEST.md；DOC_COMPARISON 已更新，實體裝置／Safari 與最終正式站逐字逐圖仍未完成驗收。

### 手冊畫面與跨引擎驗收
- 本次正文／24 張原始內嵌圖逐項核對已列 MANUAL_UI_AUDIT.md：含欄位、主要狀態、確認／取消操作及來源差異。Qry 列表「退選確認」已改為「退課確認」。資料缺項與最終正式版本仍列 SCHOOL_DATA_REQUEST。
- `tests/verify-browser.js` 支援 `--browser=webkit`／`PLAYWRIGHT_BROWSER=webkit`，預設 chromium。20 組案例在雙引擎各跑；新增手冊表頭／登記確認切換、取消不異動、不同意不顯示確認、主要狀態原文及 iPhone 參數觸控直向／橫向流程。CI 使用引擎 matrix，失敗截圖按引擎分開。
- 觸控截圖確認 cal／cdl 的階段容器內 col-4 未被原 RWD 覆蓋，新增 practice-application-fields 與 <=991.98px 欄寬覆蓋；測試要求科號與理由欄等寬，並實際觸控送出加簽與退課。
- 查詢／任務帶入提示改為 practiceFillNotice 欄位旁文字，編輯科號或按送出後移除；不遮住行動裝置主要操作。其他 Toast 建立時同步頁尾高度，內容不攔截點擊，關閉鈕仍可操作。
- 自訂資源升至 v1.4.10。三個受保護檔案不變；原始 Word、截圖、WebKit 本機依賴不提交。WebKit 是引擎測試，實體 iPhone 軟鍵盤、工具列收合與真機手勢仍需外部驗收。

### P2：封測 → 正式版同步與發布

詳見 [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md)。P0／P1 已完成，v1.4 已初次部署；後續修正仍須逐次驗證 Pages。正式資料核對需要新版官方依據。
- 新 Excel 先轉成 `.local-preview/` 獨立輸出，不覆寫受保護的 courses.js；預覽檔不提交 Git。
- 正式系統上線後，逐項核對 `Scripts/simulator-config.js` 內的 `meta`、`rules`、`fullDemoCodes` 以及標記 `status: 'inferred'` 的 `messages`；若有新版課程 Excel，可執行：
  ```bash
  mkdir -p .local-preview
uv run --with openpyxl python tools/build_courses.py 新的測試資料.xlsx .local-preview/courses-preview.js
  ```
- 等使用者確認或與學生會對齊後，再決定是否開 PR 回推 `miketsao0106/nccu-adddrop-practice`。

## 5. 常用驗證指令
```bash
# 確認官方原始檔零更動
git diff upstream/main -- Scripts/RegCourseMainScript.js Scripts/RegCoursePartialViewScript.js Scripts/data/courses.js

# 逐檔語法檢查（注意：node --check 一次只能檢查一個檔案）
for f in Scripts/simulator-config.js Scripts/data/data.js Scripts/mock-server.js Scripts/practice-ui.js tests/verify-simulator.js tests/verify-browser.js; do
  node --check "$f" || exit 1
done

# 執行自動化驗證套件
node tests/verify-simulator.js

# 本機預覽
python3 -m http.server 8765

# 查詢 GitHub Pages 最新建置狀態
gh api repos/chubbyyc/nccu-adddrop-practice/pages/builds/latest --jq '{status, commit, updated_at, error}'
```
