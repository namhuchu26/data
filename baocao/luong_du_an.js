// Dựng luong_du_an.docx: luồng (flow) của dự án kèm lời giải thích từng bước.
// Chạy: NODE_PATH=<thư mục có node_modules/docx> node baocao/luong_du_an.js luong_du_an.docx
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
  WidthType, BorderStyle, ShadingType, LevelFormat, Footer, PageNumber, ImageRun, PageOrientation,
} = require("docx");

const FONT = "Times New Roman";
const OUT = process.argv[2] || "luong_du_an.docx";
const IMG = path.join(__dirname, "..", "kien_truc.png");

function runs(text, base = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|~[^~]+~|`[^`]+`)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    if (t.startsWith("**")) out.push(new TextRun({ text: t.slice(2, -2), bold: true, ...base }));
    else if (t.startsWith("~")) out.push(new TextRun({ text: t.slice(1, -1), italics: true, ...base }));
    else out.push(new TextRun({ text: t.slice(1, -1), font: "Consolas", size: 22, ...base }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}
const P = (t) => new Paragraph({ children: runs(t), spacing: { after: 100, line: 300 }, alignment: AlignmentType.JUSTIFIED });
const B = (t) => new Paragraph({ children: runs(t), numbering: { reference: "bul", level: 0 }, spacing: { after: 60, line: 290 } });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: runs(t) });
const CAP = (t) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: t, italics: true, size: 24 })] });
const QUOTE = (t) => new Paragraph({ children: runs(t, { italics: true }), spacing: { before: 80, after: 160, line: 300 },
  indent: { left: 400, right: 400 }, border: { left: { style: BorderStyle.SINGLE, size: 18, color: "808080", space: 10 } } });
const CODE = (lines) => lines.map((l, i) => new Paragraph({
  children: [new TextRun({ text: l || " ", font: "Consolas", size: 19 })],
  shading: { fill: "F2F2F2", type: ShadingType.CLEAR, color: "auto" },
  spacing: { before: i === 0 ? 80 : 0, after: i === lines.length - 1 ? 160 : 0 },
}));

const border = { style: BorderStyle.SINGLE, size: 4, color: "A6A6A6" };
const borders = { top: border, bottom: border, left: border, right: border };
function table(head, rows, widths) {
  const total = 9354;
  const w = widths.map((x) => Math.round((x / widths.reduce((a, b) => a + b, 0)) * total));
  const cell = (t, i, hdr) => new TableCell({
    borders, width: { size: w[i], type: WidthType.DXA },
    shading: hdr ? { fill: "E6E6E6", type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 50, bottom: 50, left: 90, right: 90 },
    children: [new Paragraph({ children: runs(hdr ? `**${t}**` : t, { size: 23 }) })],
  });
  return [new Table({
    width: { size: total, type: WidthType.DXA }, columnWidths: w,
    rows: [new TableRow({ tableHeader: true, children: head.map((h, i) => cell(h, i, true)) }),
      ...rows.map((r) => new TableRow({ children: r.map((c, i) => cell(c, i, false)) }))],
  }), new Paragraph({ spacing: { after: 80 }, children: [] })];
}

// Kích thước ảnh đọc từ file PNG, đặt rộng 16 cm (khổ dọc, lề 2,5/2 cm)
const _png = fs.readFileSync(IMG);
const imgW = 605, imgH = Math.round(605 * _png.readUInt32BE(20) / _png.readUInt32BE(16));

const body = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 },
    children: [new TextRun({ text: "LUỒNG XỬ LÝ CỦA DỰ ÁN", bold: true, size: 36 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 300 },
    children: [new TextRun({ text: "Data Pipeline đa nguồn và khai phá cảm xúc đánh giá sản phẩm (Amazon Reviews 2023, danh mục All_Beauty)", italics: true, size: 26 })] }),

  H1("1. Sơ đồ tổng quát"),
  P("Dự án đi qua 6 bước: **nguồn dữ liệu → thu thập → Data Lake → kho dữ liệu → khai phá → giao diện**. Apache Airflow điều phối toàn bộ các bước, chạy tự động hằng ngày."),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 60 },
    children: [new ImageRun({ type: "png", data: fs.readFileSync(IMG), transformation: { width: imgW, height: imgH } })] }),
  CAP("Hình 1. Kiến trúc và luồng dữ liệu của dự án"),
  P("Dạng rút gọn:"),
  ...CODE([
    "3 nguồn ─► Extract ─► raw ─► Transform ─► staging ─► Load ─► KHO HÌNH SAO",
    "                                                                  │",
    "        ┌───────────────────────┬─────────────────────────────────┤",
    "        ▼                       ▼                                 ▼ build_dataset",
    "   OLAP / SQL           Khai phá mở rộng                  curated (dataset)",
    "  roll-up, CUBE…    Radar · Apriori · mô phỏng            │              │",
    "                                                          ▼              ▼",
    "                                                 NB, LR (Airflow)   BiLSTM (Colab)",
    "                                                 ghi điểm cảm xúc   chạy thủ công",
    "                                                 ngược vào kho",
    "",
    "Mọi kết quả ─► PORTAL (7 phân hệ)",
  ]),

  H1("2. Giải thích từng bước"),

  H2("Bước 1. Nguồn dữ liệu: lấy dữ liệu từ đâu"),
  ...table(["Nguồn", "Dạng", "Nội dung"], [
    ["Amazon Reviews 2023 (All_Beauty)", "File `.jsonl.gz`", "701.528 review: số sao, nội dung, người viết, thời gian"],
    ["Amazon Item Metadata", "File `.jsonl.gz`", "112.590 sản phẩm: tên, thương hiệu, giá, danh mục"],
    ["World Bank API", "JSON qua REST API", "Tỷ giá VND/USD theo năm (1995–2024), để quy đổi giá sang tiền Việt"],
  ], [2.4, 1.6, 4]),
  P("Ba nguồn với hai cách lấy khác nhau (tải file và gọi API) tạo nên tính **đa nguồn** của dự án."),

  H2("Bước 2. Thu thập (Extract): đưa dữ liệu vào hệ thống"),
  B("Airflow chạy **song song 3 task**: `extract_reviews`, `extract_metadata`, `extract_fx`."),
  B("File được **stream thẳng** từ Internet vào MinIO, không ghi ra ổ đĩa và không nạp hết vào RAM, nên file lớn cũng không tràn bộ nhớ."),
  B("Nếu trong ngày đã có file cùng dung lượng thì bỏ qua việc tải lại."),

  H2("Bước 3. Data Lake MinIO: kho chứa file, chia 3 vùng"),
  ...table(["Vùng", "Chứa gì", "Ý nghĩa"], [
    ["**raw**", "File gốc giữ nguyên, phân theo ngày nạp", "Bản gốc. Nếu xử lý sai thì chạy lại từ đây, không cần tải lại từ nguồn"],
    ["**staging**", "Dữ liệu đã làm sạch (Parquet)", "Kết quả của bước Transform"],
    ["**curated**", "Dataset học máy, kết quả mô hình (`metrics.json`)", "Sẵn sàng cho khai phá"],
  ], [1.2, 3, 3.8]),
  P("Bước **Transform** (từ raw sang staging) làm các việc:"),
  B("Bỏ **7.276** review trùng và **2.446** review rỗng, còn **691.806 review** sạch."),
  B("Làm sạch văn bản: bỏ thẻ HTML, URL, ký tự đặc biệt, stopword, nhưng **giữ các từ phủ định** như ~not~, ~no~, ~never~ để không đảo nghĩa câu."),
  B("Nối review với thông tin sản phẩm theo mã `parent_asin`."),
  B("Quy đổi giá sang VND theo tỷ giá World Bank và chia phân khúc giá."),
  B("Ghi báo cáo chất lượng dữ liệu cho mỗi lần chạy."),

  H2("Bước 4. Kho dữ liệu PostgreSQL: tổ chức để phân tích"),
  P("Bước **Load** nạp dữ liệu từ staging vào kho theo **lược đồ hình sao**:"),
  ...table(["Bảng", "Loại", "Nội dung", "Số dòng"], [
    ["`fact_reviews`", "Bảng sự kiện", "Mỗi review một dòng: số sao, nhãn, điểm cảm xúc, lượt hữu ích…", "691.806"],
    ["`dim_product`", "Bảng chiều", "Sản phẩm: tên, thương hiệu, giá USD/VND, phân khúc giá", "112.385"],
    ["`dim_user`", "Bảng chiều", "Người dùng", "629.831"],
    ["`dim_time`", "Bảng chiều", "Ngày, tháng, quý, năm, kèm tỷ giá của năm", "6.557"],
  ], [1.8, 1.4, 3.8, 1.2]),

  H2("Bước 5. Khai phá: phân tích và huấn luyện mô hình"),
  P("Có 4 hướng, đều bắt nguồn từ kho:"),
  B("**OLAP / SQL:** thống kê theo tháng, thương hiệu, phân khúc giá bằng các phép roll-up, drill-down, slice, dice, CUBE."),
  B("**Khai phá mở rộng (truy vấn thẳng trên kho):** **Radar sản phẩm** cảnh báo sản phẩm có tỷ lệ review 1–2 sao tăng đột biến; **luật kết hợp Apriori** tìm vấn đề (kích ứng, mùi hương…) đi kèm review xấu; **mô phỏng** tỷ lệ tích cực nếu khắc phục một vấn đề."),
  B("**Học máy (chạy trong Airflow):** task `build_dataset` trích dữ liệu từ kho, chia train/test và lưu vào vùng **curated**; sau đó biến văn bản thành vector TF-IDF rồi huấn luyện **Naive Bayes** và **Logistic Regression**. Logistic Regression còn tính **điểm cảm xúc** (−1 đến 1) cho từng review và **ghi ngược vào kho**."),
  B("**Học sâu (chạy thủ công trên Google Colab GPU):** đọc cùng tập dữ liệu ở vùng curated, huấn luyện **BiLSTM**, rồi đưa `metrics.json` về vùng curated."),
  ...table(["Mô hình", "Accuracy", "Macro-F1"], [
    ["Naive Bayes", "0,7702", "0,6480"],
    ["Logistic Regression", "0,8114", "0,6735"],
    ["**BiLSTM**", "**0,8264**", "**0,7061**"],
  ], [3, 2, 2]),
  P("BiLSTM tốt nhất ở mọi chỉ số. Cả 3 mô hình được đánh giá trên cùng tập kiểm tra 138.362 review."),

  H2("Bước 6. Giao diện Portal: xem và điều khiển mọi thứ"),
  P("Trang web http://localhost:8000 gồm 7 phân hệ:"),
  ...table(["Tab", "Chức năng"], [
    ["Tổng quan", "Tóm tắt toàn hệ thống"],
    ["Data Lake", "Xem file trong 3 vùng, cập nhật theo thời gian thực"],
    ["Pipeline", "Xem trạng thái các task, bấm chạy, xem log"],
    ["Kho dữ liệu", "Dashboard OLAP và ô truy vấn SQL"],
    ["Khai phá dữ liệu", "Dashboard so sánh 3 mô hình"],
    ["Radar sản phẩm", "Cảnh báo sản phẩm bị đánh giá xấu đi, kèm bằng chứng và kiểm thử hồi cứu"],
    ["Mô phỏng cải tiến", "Luật kết hợp Apriori, hệ số Logistic Regression, kịch bản khắc phục"],
  ], [2, 6]),

  H1("3. Airflow điều phối toàn bộ"),
  P("Các bước 2 đến 5 (trừ BiLSTM) nằm trong **một DAG gồm 8 task**:"),
  ...CODE([
    "extract_reviews  ─┐",
    "extract_metadata ─┼→ transform → load_warehouse → build_dataset ─┬→ train_baselines",
    "extract_fx       ─┘                                              └→ score_reviews",
  ]),
  B("Chạy tự động **hằng ngày lúc 07:00**, hoặc bấm ▶ Chạy ngay trên Portal."),
  B("Chạy trên toàn bộ dữ liệu mất khoảng **10 phút**."),
  B("Task lỗi được tự thử lại 1 lần. Nếu vẫn lỗi, các bước phía sau dừng để không nạp dữ liệu hỏng vào kho."),

  H1("4. Tóm tắt khi thuyết trình"),
  QUOTE("Dữ liệu từ 3 nguồn được Airflow thu thập vào Data Lake MinIO (vùng raw), làm sạch sang vùng staging, rồi nạp vào kho PostgreSQL theo lược đồ hình sao. Từ kho, nhóm phân tích OLAP và huấn luyện 3 mô hình phân loại cảm xúc; BiLSTM tốt nhất với Macro-F1 0,706. Nhóm còn dùng luật kết hợp Apriori và Radar để chỉ ra sản phẩm nào đang xấu đi và vì sao. Toàn bộ kết quả hiển thị trên Portal 7 phân hệ."),
];

const doc = new Document({
  creator: "Nhóm đồ án",
  title: "Luồng xử lý của dự án",
  styles: {
    default: { document: { run: { font: FONT, size: 26 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 30, bold: true, font: FONT }, paragraph: { spacing: { before: 280, after: 160 }, outlineLevel: 0, keepNext: true } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 26, bold: true, font: FONT }, paragraph: { spacing: { before: 220, after: 100 }, outlineLevel: 1, keepNext: true } },
    ],
  },
  numbering: { config: [{ reference: "bul", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•",
    alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] }] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838, orientation: PageOrientation.PORTRAIT },
      margin: { top: 1134, bottom: 1134, left: 1418, right: 1134 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
      children: [new TextRun({ children: [PageNumber.CURRENT], size: 22 })] })] }) },
    children: body,
  }],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(OUT, b); console.log("written", OUT); });
