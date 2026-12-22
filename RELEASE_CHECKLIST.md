# v1.4 發布與正式版核對

## 目前可以發布的範圍

v1.4 是「封測參考版・非官方系統」。P0、P1 與已重現的整合問題均已完成，候選版本位於 [Fork PR #4](https://github.com/chubbyyc/nccu-adddrop-practice/pull/4)。36 項 Node 與 7 組瀏覽器測試已通過；三個官方原始檔維持零差異。

截至本次查核，PR 尚未合併；GitHub Pages 最新成功建置仍為 `3d0d2af`（v1.3）。本清單不表示新版已部署。

## v1.4 封測版發布剩餘步驟

- [ ] 合併 PR #4 至 **chubbyyc/nccu-adddrop-practice 的 main**。本次工作未執行合併。
- [ ] 等待 main 的 verify、browser 與 Pages 建置成功；比對部署 commit 與合併 commit，不能只看先前成功的建置。
- [ ] 在 Pages 開啟 `Home/Index.html`、`Main/RegSub.html`、`Teacher/index.html`、`Qry/index.html`，確認自訂資源載入 `?v=1.4.6`，版本說明顯示 v1.4。
- [ ] 使用隔離瀏覽器或新的練習狀態走一遍：查詢帶入 → 加簽／退課 → 教師審核 → 學生確認；另驗證批次匯入 → 拖曳排序 → 儲存 → 分發。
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
