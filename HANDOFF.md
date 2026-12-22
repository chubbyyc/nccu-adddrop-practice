# 開發交接文件（HANDOFF）

本文件供後續接手的開發工具或 AI Agent 快速掌握現況、架構邊界與待辦項目，無需重讀完整對話歷史。

## 1. 倉庫與部署現況
- **主要工作倉庫（Fork）**：`https://github.com/chubbyyc/nccu-adddrop-practice`（分支 `main`，commit `44379d6` 之後即為本次交接提交）
- **線上 GitHub Pages**：`https://chubbyyc.github.io/nccu-adddrop-practice/`（由 `main /` 自動部署）
- **上游倉庫（唯讀，請勿推送）**：`https://github.com/miketsao0106/nccu-adddrop-practice`
  - **未經使用者明確指示前，絕對不要 push 或發 PR 至上游 `miketsao0106/nccu-adddrop-practice`。**
- **目前版本**：`v1.3（封測參考版・完整互動演練）`
  - 已合併 PR #1、PR #2、PR #3（全部在 `chubbyyc/nccu-adddrop-practice`）
  - GitHub Actions CI（`.github/workflows/verify.yml`）：通過
  - 自動化驗證套件（`tests/verify-simulator.js`）：`14 / 14 PASS`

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
| `Scripts/mock-server.js` | 攔截 `/RegCourseMVCD/Main/*` 的 `fetch` 請求；實作 `localStorage` 狀態、四階段流程、併行遞補分發、自動重試、教師審核／預覽／撤銷重審、5 組一鍵情境包、課表衝堂預覽、`auditCoursesSelected` |
| `Scripts/practice-ui.js` | 全站非官方聲明橫幅、`版本差異說明` 彈窗、`練習引導 & 衝堂對照表` 抽屜（含 `一鍵情境包` 分頁、9 任務、4×3 對照表、三階段時程）、頁尾收合與 `ResizeObserver` 留白同步 |
| `Styles/practice.css` | 練習版附加樣式（橫幅、對照表、課表衝堂覆蓋層、情境包卡片、頁尾收合） |
| `Main/RegSub.html` | 學生端主頁（官方骨架＋響應式學生基本資料＋可收合頁尾＋`?v=1.3`） |
| `Home/Index.html` | 登入頁（非官方警告框＋`?v=1.3`） |
| `Teacher/index.html` | 教師審核示意頁（批次同意／不同意、核定預覽、`撤銷重審`、1280px 無水平裁切） |
| `Qry/index.html` | 課程查詢頁（`⋯` 雙語選課設定彈窗、示範課篩選、`與課表衝堂` 紅標與 `不與課表衝堂` 篩選） |
| `tests/verify-simulator.js` | 零依賴 Node 自動化測試套件（14 項測試） |
| `.github/workflows/verify.yml` | push / PR 至 `main` 時逐檔 `node --check` 並執行測試 |

## 4. 後續待辦清單（v1.4+）

### P0：畫面上已存在但尚未接完的官方按鈕與併行邊緣（建議優先）
1. **`確認我的選課結果`（`#csCfmBtn`）**：
   - 在 `Scripts/mock-server.js` 的 `ROUTES` 新增 `confirmCourseSelected`（`Main/RegSub.html` 約 L795 會以 `GET` 呼叫並用 `cfmCsMsgModal` 顯示 `data.alertMessage`）。
   - 回傳 `{ success: true, alertTag: '1', alertMessage: ... }`，包含最終選課門數／學分摘要，並在低於 `CREDIT_MIN`（12 學分）時明確警示「本學期修課之學分成績皆不採計」。
2. **`匯入並取代我的登記清單`（`#cslAddBatchBtn`）**：
   - 在 `Scripts/mock-server.js` 的 `ROUTES` 新增 `addBatchCourseSelectingList`（`Main/RegSub.html` 約 L905）。
   - 從 `fd.get('cslAddBatchTB')` 解析以空白／逗號／換行分隔的 9 碼科號，依 `csl + wl <= 50` 限制取代 `S.csl`，跳過查無此課、已選上或已結束科目，回傳 `alertTag: '1'` 與匯入摘要。
3. **保存「登記清單」拖曳排序**：
   - `Main/RegSub.html` 的 `#cslSaveBtn`（L982–988）與 `#cslSeqSaveBtn`（L1055–1061）會送出 `cslSeqDDL1..N`。
   - 更新 `Scripts/mock-server.js` 的 `saveCsl(fd)`（約 L598–605）讀取並依序重排 `S.csl`。
4. **第 4–6 天雙系統併行邊緣條件**（`Scripts/mock-server.js`）：
   - `runAllocation()`（約 L674–750）：加入 `S.fullCourses.includes(item.code)` 判斷，額滿課程分發落選後移入 `S.wl` 並寫入 `S.fdl`。
   - `saveCoursesSelected()`（約 L550–580）：在退選成功後補呼 `retryAutoAdds()` 與 `emitAutoRetried()`，若 `totalCredits() < CREDIT_MIN` 附上低學分警示。
5. **`Qry/index.html` 狀態聯動與快捷帶入**：
   - 讀取 `localStorage[STORE_KEY]`，在課程列顯示 `已選上`／`已在加簽清單`／`已在退課清單` 標記。
   - 可選加「一鍵帶入加簽／登記清單」按鈕，透過 URL query（如 `?fillCal=CODE` / `?fillCsl=CODE`）跳轉 `Main/RegSub.html` 後由 `Scripts/practice-ui.js` 自動填入。

### P1：加值體驗（選做）
- **自訂初始課表匯入**：貼上多筆 9 碼科號覆寫預設 `INITIAL_SELECTED`，讓學生用自己的真實課表演練衝堂與學分上下限。
- **2 分鐘防踩雷小測驗分頁**：於 `#practiceGuideDrawer` 新增 5–6 題情境快問快答（兩頭空陷阱、核定即加簽自動重試、學分下限、併行優先保留）。

### P2：封測 → 正式版同步與上游 PR
- 正式系統上線後，逐項核對 `Scripts/simulator-config.js` 內的 `meta`、`rules`、`fullDemoCodes` 以及標記 `status: 'inferred'` 的 `messages`；若有新版課程 Excel，可執行：
  ```bash
  uv run --with openpyxl python tools/build_courses.py 新的測試資料.xlsx
  ```
- 等使用者確認或與學生會對齊後，再決定是否開 PR 回推 `miketsao0106/nccu-adddrop-practice`。

## 5. 常用驗證指令
```bash
# 確認官方原始檔零更動
git diff upstream/main -- Scripts/RegCourseMainScript.js Scripts/RegCoursePartialViewScript.js Scripts/data/courses.js

# 逐檔語法檢查（注意：node --check 一次只能檢查一個檔案）
for f in Scripts/simulator-config.js Scripts/data/data.js Scripts/mock-server.js Scripts/practice-ui.js tests/verify-simulator.js; do
  node --check "$f" || exit 1
done

# 執行自動化驗證套件
node tests/verify-simulator.js

# 本機預覽
python3 -m http.server 8765

# 查詢 GitHub Pages 最新建置狀態
gh api repos/chubbyyc/nccu-adddrop-practice/pages/builds/latest --jq '{status, commit, updated_at, error}'
```
