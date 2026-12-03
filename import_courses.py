"""Generate courses.js from a Korean SNU export and an optional matching English export."""
import json
import re
import sys
from pathlib import Path

import xlrd

source = Path(sys.argv[1])
sheet = xlrd.open_workbook(source).sheet_by_index(0)
header = sheet.row_values(2)
fields = ["주담당교수", "개설대학", "개설학과", "교과목명", "교과목번호", "강좌번호", "수업교시", "개설상태", "부제명", "이수과정"]
columns = [header.index(name) for name in fields]
types_column = header.index("수업형태")
term = re.search(r"(\d{4})학년도,\s*학기\s*:\s*(\d)학기", sheet.cell_value(1, 0))
if not term:
    raise ValueError("학년도와 학기 표기를 확인하세요.")
english_names = {}
if len(sys.argv) > 2:
    english = xlrd.open_workbook(sys.argv[2]).sheet_by_index(0)
    english_term = re.search(r"Year\s*:\s*(\d{4}),\s*Semester\s*:\s*(\d)", english.cell_value(1, 0))
    if not english_term or english_term.groups() != term.groups():
        raise ValueError("국문 편람과 영문 편람의 학기가 다릅니다.")
    labels = english.row_values(2)
    code_col, section_col, name_col = map(labels.index, ["Course Number", "Lecture Number", "Instructor"])
    for i in range(3, english.nrows):
        key = (english.cell_value(i, code_col), english.cell_value(i, section_col))
        if key in english_names:
            raise ValueError(f"영문 편람에 중복 분반이 있습니다: {key}")
        english_names[key] = str(english.cell_value(i, name_col)).strip()
rows = []
unassigned = []
for i in range(3, sheet.nrows):
    values = [str(sheet.cell_value(i, col)).strip() for col in columns]
    english_name = ""
    if len(sys.argv) > 2:
        english_name = english_names.pop((values[4], values[5]))
    values.extend([english_name, str(sheet.cell_value(i, types_column)).strip()])
    if values[0]:
        rows.append(values)
    elif values[7] == "설강":
        unassigned.append(values)
if english_names:
    raise ValueError("영문 편람에만 있는 강좌가 있습니다.")
data = {"term": f"{term[1]}학년도 {term[2]}학기", "rows": rows, "unassigned": unassigned}
output = Path(__file__).parent / "docs" / "courses.js"
output.write_text("const COURSE_DATA=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
print(f"{len(rows)} course rows, {sheet.nrows - 3 - len(rows)} without an instructor")

