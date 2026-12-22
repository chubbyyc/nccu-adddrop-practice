# 開發交接文件（HANDOFF）

本文件供後續接手的開發工具或 AI Agent 快速掌握現況、架構邊界與待辦項目，無需重讀完整對話歷史。

## 1. 倉庫與部署現況
- **主要工作倉庫（Fork）**：`https://github.com/chubbyyc/nccu-adddrop-practice`（分支 `main`，commit `44379d6` 之後即為本次交接提交）
- **線上 GitHub Pages**：`https://chubbyyc.github.io/nccu-adddrop-practice/`（由 `main /` 自動部署）
- **上游倉庫（唯讀，請勿推送）**：`https://github.com/miketsao0106/nccu-adddrop-practice`
  - **未經使用者明確指示前，絕對不要 push 或發 PR 至上游 `miketsao0106/nccu-adddrop-practice`。**
- **目前版本**：`v1.4（封測參考版・完整互動演練）`
  - 已合併 PR #1、PR #2、PR #3（全部在 `chubbyyc/nccu-adddrop-practice`）
  - GitHub Actions CI（`.github/workflows/verify.yml`）：v1.3 已通過；v1.4 已建立 PR #4，最新結果請見 PR 檢查
  - 自動化驗證套件（`tests/verify-simulator.js`）：`21 / 21 PASS`（本機）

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
| `Main/RegSub.html` | 學生端主頁（官方骨架＋響應式學生基本資料＋可收合頁尾＋`?v=1.4.1`） |
| `Home/Index.html` | 登入頁（非官方警告框＋`?v=1.4.1`） |
| `Teacher/index.html` | 教師審核示意頁（批次同意／不同意、核定預覽、`撤銷重審`、1280px 無水平裁切） |
| `Qry/index.html` | 課程查詢頁（`⋯` 雙語選課設定彈窗、示範課篩選、`與課表衝堂` 紅標與 `不與課表衝堂` 篩選） |
| `tests/verify-simulator.js` | 零依賴 Node 自動化測試套件（21 項測試） |
| `.github/workflows/verify.yml` | push / PR 至 `main` 時逐檔 `node --check` 並執行測試 |

## 4. 後續待辦清單（v1.4+）

### P0：v1.4 已完成
1. `confirmCourseSelected`：回傳門數／學分摘要與低學分警告；本機確認不會傳送到學校。
2. `addBatchCourseSelectingList`：以空白／逗號（含全形）／換行解析九碼科號並取代 `S.csl`。略過格式錯誤、查無科號、重複、已選上、已結束、已在遞補清單及超過合計上限的項目；空白輸入不清空清單，全數無效的非空輸入會取代為空清單。上限集中於 `rules.selectingWaitingLimit`（50）。
3. `saveCsl`：依原始列 ID 對應 `cslSeqDDL1..N`，保存新的志願序，同時支援刪除與保留設定。
4. `runAllocation`：額滿時移入 `S.wl`、寫入 `S.fdl`，保留原課與加退課申請；自行退選後先重試加簽，再儲存、派送事件並依最終學分警告。學生端同步更新加簽／退課分頁。
5. Qry：依本機狀態顯示已選上／已在加簽清單／已在退課清單，支援 storage、pageshow 與本頁更新事件。已提供「帶入加簽／帶入登記」連結：以 `fillCal`／`fillCsl` query 帶入學生端，等待階段初始化後切換分頁並填入科號；需要切換階段時，重載後保留待填科號。成功帶入後移除 query，不自動送出申請。

已新增 7 項回歸測試，總計 21 項。本次三個官方原始檔與 `upstream/main` 完全一致；HTML 自訂資源快取參數已升至 `?v=1.4.1`。目前工作分支為 `codex/v1.4-p0`，變更持續推送至 Fork 的 [PR #4](https://github.com/chubbyyc/nccu-adddrop-practice/pull/4)。尚未合併或部署；未向 upstream 推送或發 PR。使用者已要求後續完成的工作一律推送至 PR，供跨電腦接續。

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
