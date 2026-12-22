# Claude Code 接手用 Prompt

以下內容可以直接貼給 Claude Code。這是一份專案交接指令，不是要求從頭重做。

---

請接手 `chubbyyc/nccu-adddrop-practice` 的 v1.4 收尾工作。請先讀 `HANDOFF.md`、`README.md`、`MANUAL_UI_AUDIT.md`、`DOC_COMPARISON.md`、`SCHOOL_DATA_REQUEST.md` 及 `RELEASE_CHECKLIST.md`，再檢查實際 Git 狀態與 GitHub PR／部署狀態。若工作區有 AGENTS.md 或 CLAUDE.md，也請先讀。

## 目標與工作方式

使用者希望依教務處 2026/12/16 v1 操作手冊，盡量還原學生端的畫面、操作流程與相同條件下的判斷結果。手冊沒有要求串接真實身分或校方 SSO，也沒有練習站的像素驗收規格。缺資料的正式規則不可以猜成已確認。

使用繁體中文溝通。使用者要求直接完成已授權的工作，不要反覆詢問是否繼續；但不要擅自做會失去 PR 歷史等不可逆的倉庫變更。所有變更都必須推到使用者的 Fork 並開 PR，方便跨電腦接續。不要只留在本機。這段對話先前已按「Fork PR → CI 通過 → 合併 → Pages → 線上確認」發布；純交接文件 PR 可保留供使用者檢閱。

## 絕對邊界

1. 不得修改以下三個官方原始檔，即使要修相容性也必須在自訂檔或 HTML 補強：
   - `Scripts/RegCourseMainScript.js`
   - `Scripts/RegCoursePartialViewScript.js`
   - `Scripts/data/courses.js`
2. 不得推送或發 PR 至 upstream `miketsao0106/nccu-adddrop-practice`。只操作 `chubbyyc/nccu-adddrop-practice`。可唯讀 fetch upstream 做零差異檢查。
3. 不提交外部 Word、PDF、截圖、私人參考資料或本機瀏覽器依賴。原始手冊是 `2026_12.16_v1 (1).docx`，之前已讀正文與 24 張內嵌圖；目前 Git 裡有完整核對摘要。新機器不一定有原檔，請先依核對紀錄繼續，不能假裝自己已重新讀過原檔。
4. 更新自訂 CSS／JS 時，同步升級 `Home/Index.html`、`Main/RegSub.html`、`Teacher/index.html`、`Qry/index.html` 的資源 query 版本。目前為 `?v=1.4.10`，產品版本仍為 v1.4。
5. `#cslTable` 第 0 欄必須是純數字志願序；保留 `<tbody id="cslSortable"><tr data-id="...">` 與原始列 ID 對應。
6. 頁尾預設維持桌面 >=768px 展開、手機 <768px 收合，並保留 ResizeObserver 的底部留白。不要重引入點擊時捲動造成 pointerup 落到其他元素的問題。
7. 倉庫目前仍是公開 Fork。使用者曾問能否 private，但沒有選定轉換方案；不可自行脫離 Fork、刪除倉庫或清掉 PR 歷史。

## 已發布狀態

- Repo： https://github.com/chubbyyc/nccu-adddrop-practice
- Pages： https://chubbyyc.github.io/nccu-adddrop-practice/
- 目前功能 main：`fba94ad59fd68c1fbe1a01b8ad712282c2130c71`
- PR #9 已合併： https://github.com/chubbyyc/nccu-adddrop-practice/pull/9
- PR #10 已合併： https://github.com/chubbyyc/nccu-adddrop-practice/pull/10
- PR #10 head：`e2a8021be5b08e0ff73265b10f557d845f8e0bd1`
- 交接時，PR #10 與上述 main 的 Verify Simulator 均成功，main Pages 部署亦成功（Pages run `51024864930`，main verify run `51024867252`）。請查最新狀態，不要把舊 SHA 當永遠最新。
- 最新測試：58 項核心；20 組瀏覽器流程於 Chromium、WebKit 各跑一次，共 40 次案例。兩引擎本機與 GitHub CI 都已通過。
- PR #10 部署後，新的線上互動回歸尚未執行；這是接手後第一項可做工作。之前版本已有線上驗證，不可將舊結果冒充 PR #10 的部署後結果。

## 已完成，不要重做

- P0 五項：確認選課結果／低學分警告、批次取代登記清單、拖曳／上下移排序持久化、併行額滿／退選重試、Qry 狀態聯動與快捷帶入。
- 自訂初始課表、六題小測驗、五套情境、教師結果預覽與撤銷重審、跨分頁提示與過期表單保護。
- 第 1–3 天 `adddrop` 對應官方 `secondon`；首度進入帶入至多兩門示範初選落選，遞補可自訂取代。第 4–6 天併行、第 7 天補登、第 8–12 天審核、第 13–14 天確認均有練習階段。
- 本機候補名額／時間模型：核定時合格者依核定時間入隊；先被衝堂／學分阻擋者於排除後入隊。可加入虛構候補者，逐一釋席；撤銷重審保護後續名額與候補異動，舊紀錄缺少必要還原資料會安全拒絕。
- 手冊十二種換課組合，每格另測兩種審核順序與是否確認退課，共 48 次分支執行。
- 登入 RWD、320–1600px 檢查、200% 文字大小、Enter 登入；手機排序、教師／Qry 表格可捲動並可操作。
- PR #10 完成手冊欄位／主要狀態／確認取消核對，詳見 MANUAL_UI_AUDIT。Qry 列表統一為「退課確認」。
- PR #10 修正巢狀 Bootstrap col-4 導致加簽／退課科號欄在窄螢幕仍只有三分之一寬；<=991.98px 為全寬。
- 查詢／任務帶入提示改成欄位旁的 `practiceFillNotice`，編輯或送出後移除；其他 Toast 會避開頁尾，內容不攔截點擊。
- CI 已加入 Chromium／WebKit matrix；含 iPhone 參數的直向／橫向觸控、長篇雙語設定、加簽及退課送出，以及取消確認不改資料。

## 請接著做的事

1. 確認已取得最新 main，或以隔離分支／worktree 工作，不覆蓋使用者修改。
2. 優先對已部署的 PR #10 做線上驗收：
   - 四個 HTML 與自訂 JS／CSS 是否確實為本次版本（尤其 `?v=1.4.10`）。
   - Qry 的「退課確認」、設定視窗五個欄位、中英限額說明可捲至末項並關閉。
   - 390×844 直向、844×390 橫向觸控，加簽／退課科號與理由欄等寬，送出有效，帶入提示移除。
   - 登記／確認欄位切換、取消不改資料、不同意的確認欄空白、待衝堂／學分／額滿／超額度狀態。
   - 可用 Playwright 對公開 Pages 執行，但勿假設任何學校登入或連到學校後端。測試只動本機瀏覽器 localStorage。
3. 若重現實際問題，修自訂檔，補必要回歸、升四頁快取、開 Fork PR；若通過則記錄驗證結果，無須為了繼續而新增功能或重跑全部測試。
4. 把收尾狀態更新於 HANDOFF／RELEASE_CHECKLIST，清楚分開「程式已完成」「需校方補件」「需真機驗收」。

## 仍保留的外部項目

- 學校補件：逐課學分、學期／學制／開課單位、完整資格／雙輔修／先修資料、個人學分上下限及例外、正式名額，以及候補平手／跨科目優先序／限額學生確認入隊時點等未知規則。詳見 SCHOOL_DATA_REQUEST，不要擅自填答案。
- 所有名額、其他候補者、固定學生與少數規則課皆為示範；真實多人競爭與 SSO 不在目前已確認範圍。
- WebKit 測試不等於實體 iPhone Safari。真機軟鍵盤、瀏覽器工具列收合、手勢及縮放仍未驗收。沒有裝置就如實標明，不能稱已通過。
- 最終正式站的逐字逐圖一致，需要正式版本來源；12/16 手冊與 12/18 封測站措辭不一致或疑似筆誤已列核對紀錄，勿盲目改回舊字句。

## 本機指令

```bash
# 在已登入 GitHub 的環境取得 Fork；若已存在就先看 git status 再同步
# gh repo clone chubbyyc/nccu-adddrop-practice
# cd nccu-adddrop-practice

git status --short --branch

git fetch origin main
# 工作區乾淨且位於 main 時才做 ff-only；不要 reset --hard
# git merge --ff-only origin/main

for f in Scripts/simulator-config.js Scripts/data/data.js Scripts/mock-server.js Scripts/practice-ui.js tests/verify-simulator.js tests/verify-browser.js; do
  node --check "$f" || exit 1
done
node tests/verify-simulator.js

npm ci
npx playwright install --with-deps chromium webkit
npm run test:browser
npm run test:webkit

# 若有現成 Chromium，可只對 Chromium 指定執行檔
# PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:browser

# upstream/main 若不存在，可新增唯讀 remote 並 fetch；絕對不 push
# git remote add upstream https://github.com/miketsao0106/nccu-adddrop-practice.git
# git fetch upstream main
git diff upstream/main -- Scripts/RegCourseMainScript.js Scripts/RegCoursePartialViewScript.js Scripts/data/courses.js

gh api repos/chubbyyc/nccu-adddrop-practice/pages/builds/latest --jq '{status,commit,updated_at,error}'
```

WebKit 缺依賴時請使用受支援的環境或安裝相應系統依賴，不要把測試標為通過、移除 WebKit 或降低斷言來掩蓋環境問題。先前 Cloud 的特殊本機依賴都在 repo 外，不需要複製進專案。

請先簡短回報你讀到的實際版本與待辦，然後直接做線上驗收與必要修正；所有對外結果需帶 Fork PR 連結及真實測試結果。
