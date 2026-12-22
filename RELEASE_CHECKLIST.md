# v1.4 發布與正式版核對

## 目前可以發布的範圍

v1.4 是「封測參考版・非官方系統」。P0、P1 與已重現的整合問題均已完成，初次發布由 [Fork PR #4](https://github.com/chubbyyc/nccu-adddrop-practice/pull/4) 合併至 main。初次發布的 36 項 Node 與 7 組瀏覽器測試已通過；三個官方原始檔維持零差異。

PR #4 已合併，GitHub Pages 已於 2026-12-22 成功部署初版 v1.4（`d1f61e55d17af95112afc24d35e66a9b53078383`），main 的 verify 與 browser 均通過。後續修正需再次核對 Pages 最新 commit，不能把這筆初次部署當成最新修正也已發布的證據。

## 每次封測版發布流程

以下是每次發布都要重新執行的檢查模板，不是尚未完成的功能待辦。

- [ ] 合併本次修正的 Fork PR 至 **chubbyyc/nccu-adddrop-practice 的 main**（PR #4 初次發布已完成）。
- [ ] 等待 main 的 verify、browser 與 Pages 建置成功；比對部署 commit 與合併 commit，不能只看先前成功的建置。
- [ ] 在 Pages 開啟 `Home/Index.html`、`Main/RegSub.html`、`Teacher/index.html`、`Qry/index.html`，確認自訂資源載入 `?v=1.4.10`，版本說明顯示 v1.4。
- [ ] 使用隔離瀏覽器或新的練習狀態走一遍：查詢帶入 → 加簽／退課 → 教師審核 → 學生確認 → 點擊「確認我的選課結果」確認門數／學分；另驗證批次匯入 → 拖曳排序 → 儲存 → 分發。
- [ ] 用既有瀏覽器狀態確認升級後可讀取清單；舊版已完成退課若無完整撤銷資料，應顯示需重新演練的提示，不能猜測還原。

查核建置：

```bash
gh api repos/chubbyyc/nccu-adddrop-practice/pages/builds/latest --jq '{status,commit,updated_at,error}'
```

## 正式版同步：需要新版官方依據

這些核對不阻擋以現有聲明發布封測版，但完成前不可宣稱規則已與正式系統完全一致。

| 核對項目 | 目前依據／限制 | 收到新版資料後的工作 |
| --- | --- | --- |
| 學期、操作期間與原文提示 | 2026/12/18 封測站、2026/12/16 v1 操作說明 | 核對 `simulator-config.js` 的 `meta`、`rules`、`messages`，保留每項來源與確定／推測標記 |
| 學分與異動上限 | 學分資料部分為練習假設；集中設定上限與學制額度 | 核對正式學分及限制，再調整自訂設定與測試 |
| 課程目錄 | 164 門測試課＋13 門規則示範課 | 新 Excel 先轉成獨立預覽檔比對，不覆寫受保護的 `Scripts/data/courses.js` |
| 額滿與遞補 | 單人模擬、手動釋出名額 | 核對正式排隊／分發說明，不能以單人結果推定全校排序 |
| 練習版延伸工具 | 批次匯入、拖曳排序、單梯次順序保護、小測驗與教師撤銷 | 持續明確標示為練習工具，不能當作官方介面或正式可撤銷操作 |

課程預覽輸出：

```bash
mkdir -p .local-preview
uv run --with openpyxl python tools/build_courses.py 新的測試資料.xlsx .local-preview/courses-preview.js
```

`.local-preview/` 不提交 Git。原本省略第二參數的轉檔指令會覆寫 `Scripts/data/courses.js`，不符合本分支的零修改邊界。

## 持續有效的邊界

- 不修改 `Scripts/RegCourseMainScript.js`、`Scripts/RegCoursePartialViewScript.js`、`Scripts/data/courses.js`。
- 不推送或發 PR 至 `miketsao0106/nccu-adddrop-practice`。
- 不提交外部參考文件、課程 Excel 或私人截圖。
- 正式版資料核對與 Fork 的發布是不同工作；發布封測版不代表正式版同步完成。

- [ ] 登入頁在 320／390／768／1024／1280／1600px 無橫向溢出，標題不拆開「系統」，登入按鈕在測試首屏可點；200% 文字放大後仍可捲動操作。
- [ ] 登入頁按 Enter 可進入學生頁，不向靜態 URL POST；非官方練習帳密提示在欄位前可見。

- [ ] 第 1–3 天自動帶入示範初選落選，手機可自訂取代、登記及分發；加簽／退課尚未開放，進出階段不重複匯入。
- [ ] 核定且符合條件者保留候補入隊時間；衝堂／學分排除後入隊，釋出一席只服務隊首。
- [ ] 十二格換課、48 次分支情境及候補／名額還原測試通過；正式未定規則仍列於 SCHOOL_DATA_REQUEST。
- [ ] 手機展開頁尾後，批次匯入實際點擊能送出；教師審核可橫向捲動至按鈕，標題不因折行撐高。

- [ ] Chromium／WebKit 各 20 組通過，含觸控直向／橫向；引擎失敗截圖分開上傳。
- [ ] 加簽／退課手機科號與理由欄等寬；帶入提示不遮擋送出，送出後移除。
- [ ] 手冊欄位與提示差異記錄於 MANUAL_UI_AUDIT；實體 Safari 仍獨立標示待驗收。
