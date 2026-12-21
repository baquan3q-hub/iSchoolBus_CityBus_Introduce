# Lays out the review .docx from the JSON written by script-docx.mjs.
#   python scripts/script_docx.py <data.json> <out.docx>
import json
import sys

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

NAVY = '1B2A4A'
VO_FILL = 'FFF4CC'
PHAO_FILL = 'EEF2F7'
GREY = RGBColor(0x6B, 0x72, 0x80)
FONT = 'Arial'

data = json.load(open(sys.argv[1], encoding='utf-8'))
doc = Document()

sec = doc.sections[0]
sec.orientation = WD_ORIENT.PORTRAIT
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
for side in ('left_margin', 'right_margin'):
    setattr(sec, side, Cm(1.8))
sec.top_margin = sec.bottom_margin = Cm(1.8)

st = doc.styles['Normal']
st.font.name = FONT
st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)
st.paragraph_format.space_after = Pt(3)
for name, size in (('Title', 22), ('Heading 1', 16), ('Heading 2', 13), ('Heading 3', 11.5)):
    s = doc.styles[name]
    s.font.name = FONT
    s.font.size = Pt(size)
    s.font.color.rgb = RGBColor.from_string(NAVY)
    s.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)
    s.element.rPr.rFonts.set(qn('w:ascii'), FONT)
    s.element.rPr.rFonts.set(qn('w:hAnsi'), FONT)


def shade(cell, fill):
    pr = cell._tc.get_or_add_tcPr()
    el = OxmlElement('w:shd')
    el.set(qn('w:val'), 'clear')
    el.set(qn('w:color'), 'auto')
    el.set(qn('w:fill'), fill)
    pr.append(el)


def repeat_header(row):
    pr = row._tr.get_or_add_trPr()
    el = OxmlElement('w:tblHeader')
    el.set(qn('w:val'), 'true')
    pr.append(el)


def keep_row(row):
    pr = row._tr.get_or_add_trPr()
    el = OxmlElement('w:cantSplit')
    el.set(qn('w:val'), 'true')
    pr.append(el)


def put(cell, text, bold=False, italic=False, color=None, size=None):
    cell.text = ''
    lines = str(text or '').split('\n')
    p = cell.paragraphs[0]
    for i, line in enumerate(lines):
        if i:
            p = cell.add_paragraph()
        p.paragraph_format.space_after = Pt(1)
        r = p.add_run(line)
        r.bold, r.italic = bold, italic
        if color:
            r.font.color.rgb = color
        if size:
            r.font.size = Pt(size)


def table(widths, header):
    tb = doc.add_table(rows=1, cols=len(widths))
    tb.style = 'Table Grid'
    tb.alignment = WD_TABLE_ALIGNMENT.CENTER
    tb.autofit = False
    lay = OxmlElement('w:tblLayout')
    lay.set(qn('w:type'), 'fixed')
    tb._tbl.tblPr.append(lay)
    for col, w in zip(tb._tbl.tblGrid.findall(qn('w:gridCol')), widths):
        col.set(qn('w:w'), str(int(w * 567)))
    for i, (w, h) in enumerate(zip(widths, header)):
        c = tb.rows[0].cells[i]
        c.width = Cm(w)
        put(c, h, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF), size=9.5)
        shade(c, NAVY)
    repeat_header(tb.rows[0])
    return tb


def add_row(tb, widths, values, fill=None, styles=None):
    row = tb.add_row()
    keep_row(row)
    for i, (w, v) in enumerate(zip(widths, values)):
        c = row.cells[i]
        c.width = Cm(w)
        put(c, v, **((styles or [{}] * len(values))[i]))
        if fill:
            shade(c, fill)
    return row


def bullet(text, bold_lead=None):
    p = doc.add_paragraph(style='List Bullet')
    if bold_lead:
        p.add_run(bold_lead).bold = True
    p.add_run(text)
    return p


W3 = [3.9, 7.6, 5.9]


def step_table(rows):
    tb = table(W3, ['Mục', 'Đang chạy trên web / video', 'Sửa thành / ghi chú'])
    for label, text, kind in rows:
        if kind == 'vo':
            add_row(tb, W3, [label, text, ''], VO_FILL, [{'bold': True}, {'bold': True}, {}])
        elif kind == 'phao':
            add_row(tb, W3, [label, text, ''], PHAO_FILL, [{'size': 9.5}, {'size': 9.5}, {}])
        elif kind == 'view':
            add_row(tb, W3, [label, text, ''], None, [{'italic': True, 'color': GREY, 'size': 9}] * 2 + [{}])
        else:
            add_row(tb, W3, [label, text, ''], None, [{}, {}, {}])
    doc.add_paragraph()


# ---------- cover ----------
doc.add_paragraph('Kịch bản, lời đọc và chữ trên màn hình', style='Title')
p = doc.add_paragraph()
p.add_run('Web 3D City SchoolBus · iSchoolBus · bản để sửa · NỘI BỘ').bold = True
doc.add_paragraph(f'Xuất ngày {data["date"]} từ mã nguồn web (src/data/*). Đây là đúng chữ đang chạy trên TV, bảng điều khiển và video.')

tb = table([4.5, 12.9], ['Thông tin', ''])
for a, b in [
    ('Thời lượng một vòng', f'{data["total"]} (6 chương, 24 bước có giọng đọc)'),
    ('Giọng đọc', 'Gemini TTS, giọng Erinome (miền Bắc, nghiêm túc, chậm đều)'),
    ('Phụ đề', 'Trùng câu lời đọc, hiện trước giọng khoảng 0,6 giây'),
    ('Phần không có giọng', 'Tình huống K7–K12, Thiết lập T1–T6, mô tả vai và điểm Khám phá'),
]:
    add_row(tb, [4.5, 12.9], [a, b], None, [{'bold': True}, {}])
doc.add_paragraph()

doc.add_heading('Cách sửa', level=1)
bullet('bật Review → Track Changes rồi sửa thẳng vào cột giữa, hoặc ghi ý vào cột "Sửa thành / ghi chú". Cách nào cũng được.', 'Sửa trực tiếp: ')
bullet('giữ nguyên mã (S01, K7, T1…) và tên mục ở cột trái để đối chiếu khi đưa vào web.', 'Giữ mã: ')
bullet('dòng nền vàng là câu được đọc thành tiếng. Sửa dòng này thì phải thu giọng lại bước đó và xuất lại video; thời lượng bước tự đổi theo độ dài câu.', 'Lời đọc: ')
bullet('các dòng chữ khác chỉ hiện trên màn hình, sửa không ảnh hưởng giọng.', 'Chữ trên màn hình: ')
bullet('dòng nền xám nhạt là gợi ý nói cho người đứng gian, không hiện trên TV.', 'Phao: ')
bullet('dòng chữ xám nghiêng mô tả cảnh 3D và vai để biết chữ nằm trên hình nào. Muốn đổi cảnh thì ghi vào cột phải.', 'Chỉ xem: ')

doc.add_heading('Quy tắc nội dung (giữ khi sửa)', level=1)
for lead, text in [
    ('Bảo mật đối tác: ', 'không tên địa danh, không tên đơn vị hay đối tác vận hành, không số liệu dự án, không logo trên xe.'),
    ('Có nguồn: ', 'mỗi ý về tính năng phải khớp sổ claim. Khuôn mặt và Tap Card luôn kèm "(tùy chọn)". Không nói chạy offline.'),
    ('Lợi ích đô thị: ', 'viết "góp phần", "hướng tới"; không so sánh chê bên khác.'),
    ('AI: ', '"AI" và "tối ưu" chỉ dùng ở S22 và T6: "Liberal đã có thuật toán và AI hỗ trợ tối ưu tuyến; hệ thống đề xuất, người điều hành quyết định". Không nêu nơi áp dụng, không kèm số liệu, không nói AI tự quyết.'),
    ('Từ không dùng: ', 'hàng đầu, đột phá, tốt nhất, số 1, vượt trội, triệt để, tuyệt đối, 100%, duy nhất, then chốt, tự hào, độc quyền.'),
]:
    bullet(text, lead)

# ---------- overview ----------
doc.add_page_break()
doc.add_heading('Toàn bộ lời đọc trong một trang', level=1)
doc.add_paragraph('Đọc liền để nghe mạch kể. Chi tiết chữ trên màn hình của từng bước ở phần A.')
WO = [1.3, 2.0, 3.4, 10.7]
tb = table(WO, ['Mã', 'Thời điểm', 'Tên bước', 'Lời đọc'])
for ch in data['tour']:
    r = add_row(tb, WO, ['', '', '', ''], 'DDE3EC')
    put(r.cells[0].merge(r.cells[3]), f'Chương {ch["id"]}. {ch["name"]}', bold=True)
    for s in ch['steps']:
        add_row(tb, WO, [s['id'], s['start'], s['title'], s['vo']], None, [{'bold': True}, {'size': 9.5}, {}, {}])

# ---------- A. tour ----------
doc.add_page_break()
doc.add_heading('A. Quy trình: 24 bước có giọng đọc', level=1)
for ch in data['tour']:
    doc.add_heading(f'Chương {ch["id"]}. {ch["name"]}', level=2)
    for s in ch['steps']:
        meta = f'video {s["start"]}–{s["end"]} · {s["dur"]:g} giây'
        if s['hour']:
            meta += f' · giờ trong cảnh {s["hour"]}'
        h = doc.add_heading(f'{s["id"]} · {s["title"]}', level=3)
        h.paragraph_format.keep_with_next = True
        m = doc.add_paragraph()
        m.paragraph_format.keep_with_next = True
        rm = m.add_run(meta)
        rm.italic, rm.font.color.rgb, rm.font.size = True, GREY, Pt(9)
        step_table(s['rows'])

# ---------- B. scenarios ----------
doc.add_page_break()
doc.add_heading('B. Tình huống: 12 nút trên bảng điều khiển', level=1)
doc.add_paragraph('K1–K6 phát lại một bước của Quy trình (sửa chữ ở bước đó trong phần A). K7–K12 chỉ có trên web, không giọng đọc.')
WS = [1.5, 9.0, 3.4, 3.5]
tb = table(WS, ['Mã', 'Tên trên nút', 'Phát bước', 'Sửa thành / ghi chú'])
for k in data['scenarios']:
    add_row(tb, WS, [k['id'], k['name'], k['ref'] or 'riêng (dưới đây)', ''], None, [{'bold': True}, {}, {}, {}])
doc.add_paragraph()
for s in data['own']:
    h = doc.add_heading(f'{s["id"]} · {s["title"]}', level=3)
    h.paragraph_format.keep_with_next = True
    step_table(s['rows'])

# ---------- C. setup ----------
doc.add_page_break()
doc.add_heading('C. Thiết lập đầu năm học: 6 bước, không giọng đọc', level=1)
for s in data['setup']:
    h = doc.add_heading(f'{s["id"]} · {s["title"]}', level=3)
    h.paragraph_format.keep_with_next = True
    step_table(s['rows'])

# ---------- D. roles ----------
doc.add_heading('D. Theo vai: dòng mô tả hiện trên TV khi chọn vai', level=1)
WR = [3.6, 8.2, 5.6]
tb = table(WR, ['Vai', 'Dòng mô tả', 'Sửa thành / ghi chú'])
for r in data['roles']:
    add_row(tb, WR, [r['name'], r['line'], ''], None, [{'bold': True}, {}, {}])
doc.add_paragraph()

# ---------- E. places ----------
doc.add_heading('E. Khám phá: 7 điểm bấm trên bản đồ', level=1)
WP = [3.2, 8.6, 5.6]
tb = table(WP, ['Điểm', 'Mô tả hiện trên TV', 'Sửa thành / ghi chú'])
for pl in data['places']:
    add_row(tb, WP, [pl['name'], pl['text'], ''], None, [{'bold': True}, {}, {}])
    add_row(tb, WP, ['', f'Mở các bước: {pl["steps"]}', ''], None, [{}, {'italic': True, 'color': GREY, 'size': 9}, {}])

# footer page numbers
for s in doc.sections:
    fp = s.footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = fp.add_run('Web 3D City SchoolBus · bản để sửa · nội bộ · trang ')
    run.font.size, run.font.color.rgb = Pt(8), GREY
    for kind, txt in (('begin', None), (None, 'PAGE'), ('end', None)):
        r = fp.add_run()
        r.font.size, r.font.color.rgb = Pt(8), GREY
        if kind:
            el = OxmlElement('w:fldChar')
            el.set(qn('w:fldCharType'), kind)
        else:
            el = OxmlElement('w:instrText')
            el.set(qn('xml:space'), 'preserve')
            el.text = txt
        r._r.append(el)

doc.save(sys.argv[2])
print(f'wrote {sys.argv[2]}')
