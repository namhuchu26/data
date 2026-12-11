"""Sinh kien_truc.drawio: sơ đồ kiến trúc dạng cột (đen trắng) theo đúng luồng dự án.

Cấu trúc trong draw.io:
  - mỗi cột là một swimlane (vùng chứa); các ô của cột là phần tử CON của cột đó,
  - khung "MinIO" chứa Raw/Staging/Curated, khung "PostgreSQL (dwh)" chứa lược đồ hình sao,
  - mũi tên gắn source/target vào đúng ô, nên kéo ô hay kéo cột thì mũi tên đi theo.
Luồng: 3 nguồn → Extract → Raw → Staging → Kho (hình sao) → OLAP / Khai phá mở rộng
       Kho → build_dataset → Curated → Học máy (Airflow) / Học sâu (Colab)
       Học máy ghi điểm cảm xúc ngược vào kho; Học sâu tải metrics.json lên Curated qua Portal;
       Khai phá mở rộng do Portal thực thi khi mở tab; mọi kết quả hiển thị trên Portal 7 phân hệ.
Chạy: python baocao/make_arch_drawio.py kien_truc.drawio
      python baocao/render_drawio.py kien_truc.drawio kien_truc.png
"""
import sys
from xml.sax.saxutils import quoteattr

OUT = sys.argv[1] if len(sys.argv) > 1 else "kien_truc.drawio"
cells = []
ABS = {}        # id -> toạ độ tuyệt đối (x, y, w, h), để tính toạ độ tương đối và điểm gãy của mũi tên
_id = [1]


def nid():
    _id[0] += 1
    return f"n{_id[0]}"


def node(label, x, y, w, h, style, parent=None):
    """x, y là toạ độ tuyệt đối trên trang; nếu có parent thì ghi toạ độ tương đối với parent."""
    i = nid()
    px, py = (ABS[parent][0], ABS[parent][1]) if parent else (0, 0)
    cells.append(f'<mxCell id="{i}" value={quoteattr(label)} style="{style}" vertex="1" '
                 f'parent="{parent or 1}"><mxGeometry x="{x - px}" y="{y - py}" width="{w}" height="{h}" '
                 f'as="geometry"/></mxCell>')
    ABS[i] = (x, y, w, h)
    return i


def edge(src, dst, label="", style=None, pts=None, ex=None, ey=None, nx=None, ny=None):
    i = nid()
    st = style or ARROW
    if ex is not None:
        st += f"exitX={ex};exitY={ey};exitDx=0;exitDy=0;"
    if nx is not None:
        st += f"entryX={nx};entryY={ny};entryDx=0;entryDy=0;"
    geo = '<mxGeometry relative="1" as="geometry"/>'
    if pts:  # điểm gãy theo toạ độ tuyệt đối (mũi tên thuộc lớp gốc)
        geo = ('<mxGeometry relative="1" as="geometry"><Array as="points">'
               + "".join(f'<mxPoint x="{x}" y="{y}"/>' for x, y in pts) + "</Array></mxGeometry>")
    cells.append(f'<mxCell id="{i}" value={quoteattr(label)} style="{st}" edge="1" parent="1" '
                 f'source="{src}" target="{dst}">{geo}</mxCell>')


def frac(y, box):
    """Vị trí tương đối theo chiều dọc của toạ độ y trên một ô."""
    return round((y - ABS[box][1]) / ABS[box][3], 3)


F = "fontFamily=Arial;fontColor=#000000;"
LANE = ("swimlane;horizontal=1;collapsible=0;startSize=34;html=1;fontStyle=1;fontSize=13;" + F +
        "fillColor=#E6E6E6;swimlaneFillColor=#FFFFFF;strokeColor=#000000;rounded=0;")
BOX = "rounded=0;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#000000;fontSize=12;" + F
INNER = ("rounded=0;whiteSpace=wrap;html=1;fillColor=none;strokeColor=#000000;verticalAlign=top;"
         "fontStyle=1;fontSize=12;spacingTop=4;container=1;collapsible=0;" + F)
NOTE = "text;html=1;whiteSpace=wrap;align=center;verticalAlign=top;fontSize=10;" + F
ARROW = ("edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;strokeColor=#000000;"
         "strokeWidth=1.2;fontSize=10;labelBackgroundColor=#FFFFFF;" + F)
DASHED = ARROW + "dashed=1;"

TOP, H = 60, 525
cols = [("Nguồn dữ liệu", 190), ("Thu thập", 160), ("Data Lake (MinIO)", 220),
        ("Kho dữ liệu (PostgreSQL)", 250), ("Khai phá dữ liệu", 270), ("Giao diện", 200)]
X = [20]
for _, w in cols:
    X.append(X[-1] + w)

node("KIẾN TRÚC HỆ THỐNG: DATA PIPELINE ĐA NGUỒN &amp; KHAI PHÁ CẢM XÚC ĐÁNH GIÁ SẢN PHẨM",
     X[0], 12, X[-1] - X[0], 36, "text;html=1;align=center;verticalAlign=middle;fontSize=18;fontStyle=1;" + F)
lane = [node(title, x, TOP, w, H, LANE) for (title, w), x in zip(cols, X)]

# Bốn hàng; mỗi ô cao BH. Hàng 1–2: luồng kho; hàng 3–4: luồng mô hình.
R = [140, 240, 360, 460]
BH = 72
mid = lambda r: R[r] + BH / 2  # noqa: E731

# ---- cột 1: nguồn
srcs = [node("<b>Amazon Reviews 2023</b><br>701.528 review<br>(.jsonl.gz)", X[0] + 20, R[0], 150, BH, BOX, lane[0]),
        node("<b>Item Metadata</b><br>112.590 sản phẩm<br>(.jsonl.gz)", X[0] + 20, R[1], 150, BH, BOX, lane[0]),
        node("<b>World Bank API</b><br>tỷ giá USD→VND<br>(JSON)", X[0] + 20, R[2], 150, BH, BOX, lane[0])]

# ---- cột 2: thu thập
ext = node("<b>Extract</b><br><br>extract_reviews<br>extract_metadata<br>extract_fx<br><br>"
           "<i>chạy song song,<br>stream thẳng<br>vào MinIO</i>",
           X[1] + 20, R[0], 120, R[2] + BH - R[0], BOX, lane[1])
for s, r in zip(srcs, range(3)):
    edge(s, ext, ex=1, ey=0.5, nx=0, ny=frac(mid(r), ext))

# ---- cột 3: data lake (khung MinIO chứa 3 vùng)
minio = node("MinIO", X[2] + 15, R[0] - 32, 190, R[3] + BH - R[0] + 47, INNER, lane[2])
raw = node("<b>Raw</b><br>file gốc, phân vùng<br>theo ngày nạp", X[2] + 35, R[0], 150, BH, BOX, minio)
stg = node("<b>Staging</b><br>Parquet đã làm sạch<br>+ báo cáo chất lượng", X[2] + 35, R[1], 150, BH, BOX, minio)
cur = node("<b>Curated</b><br><br>sentiment_dataset<br>(train/test 80/20)<br><br>dự đoán OOF<br>metrics.json<br>(NB · LR · BiLSTM)",
           X[2] + 35, R[2], 150, R[3] + BH - R[2], BOX, minio)
edge(ext, raw, ex=1, ey=frac(mid(0), ext), nx=0, ny=0.5)
edge(raw, stg, "Transform")

# ---- cột 4: kho (khung PostgreSQL chứa lược đồ hình sao)
pg = node("PostgreSQL (dwh)", X[3] + 15, R[0] - 32, 220, R[1] + BH - R[0] + 44, INNER, lane[3])
dw = node("<b>Lược đồ hình sao</b><br><br>fact_reviews<br>dim_product · dim_user<br>dim_time (kèm tỷ giá)<br><br>"
          "<i>+ review_text · etl_load_log</i>",
          X[3] + 30, R[0], 190, R[1] + BH - R[0], BOX, pg)
edge(stg, dw, "Load", ex=1, ey=0.5, nx=0, ny=frac(mid(1), dw))

# ---- cột 5: khai phá
olap = node("<b>OLAP / SQL</b><br>roll-up · drill-down · slice<br>dice · CUBE", X[4] + 20, R[0], 230, BH, BOX, lane[4])
ext2 = node("<b>Khai phá mở rộng</b><br>Radar sản phẩm · luật kết hợp Apriori<br>LR giải thích · mô phỏng cải tiến"
            "<br><i>chạy trong Portal khi mở tab</i>",
            X[4] + 20, R[1], 230, BH, BOX, lane[4])
ml = node("<b>Học máy</b> (trong Airflow)<br>TF-IDF → Naive Bayes,<br>Logistic Regression", X[4] + 20, R[2], 230, BH, BOX, lane[4])
dl = node("<b>Học sâu</b> (Google Colab, GPU)<br>BiLSTM · Macro-F1 0,706<br><i>chạy thủ công</i>", X[4] + 20, R[3], 230, BH, BOX, lane[4])
edge(dw, olap, ex=1, ey=frac(mid(0), dw), nx=0, ny=0.5)
edge(dw, ext2, ex=1, ey=frac(mid(1), dw), nx=0, ny=0.5)

# Kho → Curated (build_dataset): đi xuống, sang trái, xuống đỉnh ô Curated
gap = (R[1] + BH + R[2]) / 2
dwx, dwy, dww, dwh = ABS[dw]
curx, cury, curw, _ = ABS[cur]
edge(dw, cur, "build_dataset", ex=0.25, ey=1, nx=0.5, ny=0,
     pts=[(dwx + dww * 0.25, gap), (curx + curw / 2, gap)])
# Curated → học máy, học sâu (đường thẳng ngang)
edge(cur, ml, ex=1, ey=frac(mid(2), cur), nx=0, ny=0.5)
edge(cur, dl, ex=1, ey=frac(mid(3), cur), nx=0, ny=0.5)
# Học sâu: metrics.json tải ngược lên Curated qua Portal (nét đứt, nằm dưới mũi tên đi)
y_up = R[3] + BH - 12
edge(dl, cur, "metrics.json (tải lên qua Portal)", style=DASHED, ex=0, ey=frac(y_up, dl), nx=1, ny=frac(y_up, cur))
# Học máy ghi điểm cảm xúc ngược vào kho (nét đứt)
y_back = R[2] + 14
edge(ml, dw, "sentiment_score (OOF)", style=DASHED, ex=0, ey=round(14 / BH, 3), nx=0.75, ny=1,
     pts=[(dwx + dww * 0.75, y_back)])

# ---- cột 6: giao diện
po = node("<b>Portal</b><br>FastAPI + Chart.js<br><br>1. Tổng quan<br>2. Data Lake<br>3. Pipeline<br>4. Kho dữ liệu<br>"
          "5. Khai phá dữ liệu<br>6. Radar sản phẩm<br>7. Mô phỏng cải tiến<br><br>"
          "<i>đọc MinIO, PostgreSQL<br>và Airflow REST API</i>",
          X[5] + 20, R[0], 160, R[3] + BH - R[0], BOX, lane[5])
for b, r in ((olap, 0), (ext2, 1), (ml, 2), (dl, 3)):
    edge(b, po, ex=1, ey=0.5, nx=0, ny=frac(mid(r), po))

# ---- dải điều phối và chú thích
node("Apache Airflow điều phối hằng ngày (07:00): extract → transform → load → build_dataset → học máy + điểm cảm xúc",
     X[1], TOP + H + 12, X[5] - X[1], 30, BOX + "fontStyle=2;fillColor=#F2F2F2;")
node("Mũi tên liền: luồng dữ liệu · Mũi tên nét đứt: ghi kết quả ngược (điểm cảm xúc vào kho, metrics.json vào Curated) · "
     "Toàn bộ chạy bằng Docker Compose: MinIO · PostgreSQL · Airflow · Portal",
     X[0], TOP + H + 50, X[-1] - X[0], 20, NOTE + "fontSize=11;")

W, HP = X[-1] + 40, TOP + H + 90
xml = ('<mxfile host="app.diagrams.net"><diagram id="arch" name="Kiến trúc">'
       f'<mxGraphModel dx="1400" dy="700" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" '
       f'fold="1" page="1" pageScale="1" pageWidth="{W}" pageHeight="{HP}" math="0" shadow="0"><root>'
       '<mxCell id="0"/><mxCell id="1" parent="0"/>' + "".join(cells) + "</root></mxGraphModel></diagram></mxfile>")
with open(OUT, "w", encoding="utf-8") as f:
    f.write(xml)
print("written", OUT, len(cells), "cells")
