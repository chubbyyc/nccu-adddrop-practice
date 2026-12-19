"""把教務處的「測試資料.xlsx」轉成模擬系統用的 courses.js。

用法： uv run --with openpyxl python tools/build_courses.py 測試資料.xlsx
"""
import json, sys
import openpyxl

src = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else "Scripts/data/courses.js"
wb = openpyxl.load_workbook(src, data_only=True)
courses = {}
for ws in wb.worksheets:
    rows = [r for r in ws.iter_rows(values_only=True) if any(c is not None for c in r)]
    header = [str(h).strip() if h else "" for h in rows[1]]
    col = {h: i for i, h in enumerate(header) if h}
    for r in rows[2:]:
        g = lambda k: (str(r[col[k]]).strip() if k in col and r[col[k]] is not None else "")
        code = g("科目代號").replace("-", "")
        if len(code) != 9:
            continue
        courses[code] = {
            "name": g("科目名稱"),
            "teacher": g("授課教師"),
            "time": g("上課時間").replace(" ", ""),
            "canAdd": g("可否加選") == "是",
            "canDrop": g("可否退選") == "是",
            "openSign": g("是否開放加簽") == "是",
            "addConfirm": g("加簽確認方式"),
            "dropConfirm": g("退選確認方式"),
            "prereq": g("先修科目"),
            "ended": g("課程已結束") in ("✓", "V", "v", "是"),
            "limit": g("全校") or g("總限制人數"),
            "sheet": ws.title,
        }
with open(out, "w", encoding="utf-8") as f:
    f.write("// 由 tools/build_courses.py 從教務處測試資料自動產生，請勿手動修改。\n")
    f.write("const COURSE_CATALOG = ")
    json.dump(courses, f, ensure_ascii=False, indent=1)
    f.write(";\n")
print(f"寫入 {len(courses)} 門課 → {out}")
