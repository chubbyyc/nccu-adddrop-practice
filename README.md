# 線上加退選練習網站（封測參考版・v1.4）

本專案 Fork 自政大學生會 [`miketsao0106/nccu-adddrop-practice`](https://github.com/miketsao0106/nccu-adddrop-practice)，讓同學在學校正式開放前，完整練習 115-2 新制「雙系統併行加退選」「線上加簽」與「線上退課」的操作。

> **重要聲明（非官方系統／封測參考版）**
> 本網站依據 **2026/12/18 學校選課系統封測站**、**教務處課程測試資料（115.10.29，共 164 門課，另疊加 13 門標記「規則示範」的示範課）** 與 **教務處〈115-2起加退選與加簽暨退課雙系統作業辦理期間及操作說明〉（2026.12.16 v1）** 製作。電算中心仍持續修正系統，**最終畫面、提示文字與細節請以正式上線系統與教務處公告為準**。所有練習資料僅存於瀏覽器本機（`localStorage`），不會傳送到學校或任何伺服器。

---

## 本次改版重點（v1.4）

### v1.4 官方按鈕與併行邊緣補齊
- **確認我的選課結果**：顯示已選門數與學分，低於 12 學分時明確提示「本學期修課之學分成績皆不採計」。
- **批次匯入登記清單**：支援空白、逗號及換行分隔的九碼科號，取代登記清單、排除重複與不可匯入科目，與遞補清單合計最多 50 門。
- **保存志願序**：拖曳排序可持久保存，並可同時刪除或調整保留設定。
- **併行分發與自動重試**：額滿課程移入遞補清單並留下落選紀錄；自行退選後自動重試核定加簽，更新相關分頁並檢查最終學分。
- **Qry 狀態聯動**：同步顯示已選上、已在加簽清單、已在退課清單，支援跨分頁與返回頁面更新，並可透過「帶入加簽／帶入登記」開啟學生端自動填入科號（申請仍須自行送出）。
- **驗證**：零依賴測試擴充至 21 項，涵蓋匯入上限、排序、分發額滿、退選重試與 Qry 狀態。

### v1.3 互動體驗與自動化品質
- **一鍵情境包（`Main/RegSub.html` 引導抽屜「一鍵情境包」分頁）**：內建 5 套實戰 Preset（衝堂換班自動重試、超過 25 學分上限自動重試、高風險「兩頭空」陷阱、加簽 6 門上限＋低於 12 學分警告、雙系統併行換班就緒）。
- **視覺化課表衝堂預覽**：在「課表」分頁新增開關，即時疊加 `申請退課中`、`待加簽` 與 `⚠ 衝堂・待加簽` 標示。
- **教師端「核定結果預覽」與「撤銷重審」**：審核前預告按下同意的後果；已審核列可一鍵撤銷還原（含自動回滾學分／選課清單），方便反覆演練 4×3 組合。
- **真實「更新課程檢核」診斷報告**：點擊後即時檢查學分上下限、課表衝堂、學制加簽額度與待處理清單。
- **課程查詢「與課表衝堂」即時標記**：共用 `SIMULATOR_CONFIG.clashCourses`，標示衝堂科目並新增 `不與課表衝堂` 篩選標籤。
- **手機友善可收合固定頁尾**：窄螢幕（`< 768px`）預設收合控制列避免遮擋表格，桌面版完整展開，並以 `ResizeObserver` 動態調整底部留白。
- **自動化驗證與 CI**：新增零依賴 Node 測試套件 `tests/verify-simulator.js` 與 GitHub Actions CI（`.github/workflows/verify.yml`）。

### v1.2 / v1.1 核心機制與聲明
- 全站頂部「**封測參考版・非官方系統**」可收合橫幅（動態避讓 `#mainNav.sticky-top`）、版本差異說明彈窗與集中設定檔 `Scripts/simulator-config.js`。
- 開學第 4–6 天雙系統併行（`0 併行(第4-6天)`）＋下午 5:00 遞補分發模擬、體育／大學英文額滿候補與釋出名額、6 項剛性限制＋13 門「規則示範」課程、學士（6 門）／碩博（4 門）學制切換、理由字元集驗證、`Qry` 雙語選課設定與「是否參加遞補」彈窗、`favicon.svg` / `favicon.ico`、9 大互動任務與 4×3 衝堂對照表。
- **學校原始檔案** `Scripts/RegCourseMainScript.js`、`Scripts/RegCoursePartialViewScript.js` 與 `Scripts/data/courses.js` **維持 100% 原封不動**。
- 後續開發與交接請見 [`HANDOFF.md`](HANDOFF.md)。

---

## 本機驗證指令

```bash
for f in Scripts/simulator-config.js Scripts/data/data.js Scripts/mock-server.js Scripts/practice-ui.js tests/verify-simulator.js; do
  node --check "$f" || exit 1
done
node tests/verify-simulator.js
```

## 日後如何同步最終正式版？

電算中心更新正式版文字、規則上限或學期時，優先編輯 **`Scripts/simulator-config.js`**。教務處提供新版課程 Excel 時：
```bash
uv run --with openpyxl python tools/build_courses.py 新的測試資料.xlsx
```

## 致謝

原始架構、封測站畫面重建與課程資料轉檔工具來自政大學生會 [`miketsao0106/nccu-adddrop-practice`](https://github.com/miketsao0106/nccu-adddrop-practice)。
