// Sinh BÁO CÁO ĐỒ ÁN bản 2 (viết mới hoàn toàn) bằng thư viện docx.
// Chạy: NODE_PATH=<thư mục có node_modules> node baocao/build_v2.js BaoCao_DoAn_v2.docx
// Hình: baocao/img2/*.png (chụp bằng baocao/shoot_v2.py) và kien_truc.png.
// Số liệu: đo thật trên hệ thống, lần chạy DAG scheduled__2026-12-10 (xem agent.md).
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
  WidthType, ShadingType, BorderStyle, ImageRun, Footer, PageNumber, TableOfContents,
  LevelFormat, VerticalAlign, StyleLevel,
} = require("docx");

const ROOT = path.join(__dirname, "..");
const IMG = path.join(__dirname, "img2");
const OUT = process.argv[2] || path.join(ROOT, "BaoCao_DoAn_v2.docx");
const FONT = "Times New Roman";
const CONTENT_W = 9071; // A4 11906 - lề trái 1701 (3 cm) - lề phải 1134 (2 cm)

// ------------------------------------------------------------------ helpers
function runs(text, base = {}) {
  // **đậm**, `mã`, ~nghiêng~
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|~[^~]+~)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    if (t.startsWith("**")) out.push(new TextRun({ text: t.slice(2, -2), ...base, bold: true }));
    else if (t.startsWith("`")) out.push(new TextRun({ text: t.slice(1, -1), ...base, font: "Consolas", size: (base.size || 26) - 4 }));
    else out.push(new TextRun({ text: t.slice(1, -1), ...base, italics: true }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}
const P = (text, opts = {}) => new Paragraph({
  children: runs(text), alignment: opts.align || AlignmentType.JUSTIFIED,
  spacing: { after: 120, line: 312 }, indent: opts.noIndent ? undefined : { firstLine: 567 },
});
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)], pageBreakBefore: true });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const H3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });
const para = (children, extra = {}) => new Paragraph({ children, spacing: { after: 60, line: 300 }, alignment: AlignmentType.JUSTIFIED, ...extra });
const bullets = (items, level = 0) => items.map((t) => para(runs(t), { numbering: { reference: "bullets", level } }));
let numRef = 0;
const numbered = (items) => {
  const ref = `num${numRef++ % 12}`;
  return items.map((t) => para(runs(t), { numbering: { reference: ref, level: 0 } }));
};
const code = (lines) => lines.split("\n").map((l, i, a) => new Paragraph({
  children: [new TextRun({ text: l || " ", font: "Consolas", size: 18 })],
  shading: { type: ShadingType.CLEAR, color: "auto", fill: "F3F2EE" },
  spacing: { before: i === 0 ? 60 : 0, after: i === a.length - 1 ? 160 : 0, line: 260 },
  indent: { left: 200, right: 200 },
}));
const caption = (t, before = false) => new Paragraph({
  style: before ? "BangCaption" : "HinhCaption",
  alignment: AlignmentType.CENTER, keepNext: before,
  spacing: before ? { before: 160, after: 80 } : { before: 60, after: 240 },
  children: [new TextRun({ text: t, italics: true, size: 22 })],
});
function png(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), data: b };
}
let figNo = {};
function figure(chap, file, cap, maxW = 600) {
  figNo[chap] = (figNo[chap] || 0) + 1;
  const full = file.includes("/") || file.includes("\\") ? file : path.join(IMG, file + ".png");
  const { w, h, data } = png(full);
  let width = Math.min(maxW, 600), height = Math.round((h / w) * width);
  if (height > 620) { height = 620; width = Math.round((w / h) * height); }
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 40 },
      children: [new ImageRun({ type: "png", data, transformation: { width, height } })] }),
    caption(`Hình ${chap}.${figNo[chap]}. ${cap}`),
  ];
}
let tabNo = {};
const border = { style: BorderStyle.SINGLE, size: 4, color: "A6A6A6" };
const borders = { top: border, bottom: border, left: border, right: border };
function table(chap, cap, headers, rows, widths) {
  tabNo[chap] = (tabNo[chap] || 0) + 1;
  const total = widths.reduce((a, b) => a + b, 0);
  const ws = widths.map((x) => Math.round((x / total) * CONTENT_W));
  ws[ws.length - 1] += CONTENT_W - ws.reduce((a, b) => a + b, 0);
  const isNum = (s) => /^[-+−]?[\d.,]+\s?(%|s|×)?$/.test(s.replace(/\*\*/g, "").trim());
  const cell = (t, i, head, keep = true) => new TableCell({
    width: { size: ws[i], type: WidthType.DXA }, borders, verticalAlign: VerticalAlign.CENTER,
    margins: { top: 50, bottom: 50, left: 90, right: 90 },
    shading: head ? { type: ShadingType.CLEAR, color: "auto", fill: "DCE6F2" } : undefined,
    children: String(t).split("\n").map((line) => new Paragraph({
      spacing: { after: 0, line: 260 }, keepNext: keep,
      alignment: !head && isNum(line) ? AlignmentType.RIGHT : AlignmentType.LEFT,
      children: runs(line, { size: 22, ...(head ? { bold: true } : {}) }),
    })),
  });
  return [
    caption(`Bảng ${chap}.${tabNo[chap]}. ${cap}`, true),
    new Table({
      width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: ws,
      rows: [new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((h, i) => cell(h, i, true)) }),
        // Bảng ngắn (≤ 12 dòng) giữ liền một khối: mọi dòng trừ dòng cuối "giữ với dòng sau"
        ...rows.map((r, k) => new TableRow({ cantSplit: true,
          children: r.map((c, i) => cell(c, i, false, rows.length <= 12 && k < rows.length - 1)) }))],
    }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}
const center = (t, size, bold = false, after = 120) => new Paragraph({
  alignment: AlignmentType.CENTER, spacing: { after },
  children: [new TextRun({ text: t, size, bold })],
});
const coverLine = (t, after = 100) => new Paragraph({ indent: { left: 2600 }, spacing: { after }, children: runs(t, { size: 26 }) });

// ================================================================== BÌA
const cover = [
  center("[TÊN TRƯỜNG ĐẠI HỌC]", 28, true, 60),
  center("[TÊN KHOA]", 28, true, 60),
  center("──────────────", 26, false, 1300),
  center("BÁO CÁO ĐỒ ÁN CUỐI KỲ", 36, true, 200),
  center("Môn học: Kho dữ liệu và Khai phá dữ liệu", 28, false, 600),
  center("ĐỀ TÀI", 28, true, 120),
  center("XÂY DỰNG DATA PIPELINE ĐA NGUỒN VÀ ỨNG DỤNG", 32, true, 60),
  center("HỌC MÁY / HỌC SÂU TRONG KHAI PHÁ CẢM XÚC", 32, true, 60),
  center("ĐÁNH GIÁ SẢN PHẨM THƯƠNG MẠI ĐIỆN TỬ", 32, true, 1100),
  coverLine("**Giảng viên hướng dẫn:** [Họ và tên]"),
  coverLine("**Nhóm thực hiện:** [Tên nhóm]"),
  coverLine("[Họ tên – MSSV thành viên 1]"),
  coverLine("[Họ tên – MSSV thành viên 2]"),
  coverLine("[Họ tên – MSSV thành viên 3]", 1500),
  center("[Địa điểm], tháng 12 năm 2026", 26, false, 0),
];

// ================================================================== NỘI DUNG
const body = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [new TextRun({ text: "MỤC LỤC", bold: true, size: 32 })] }),
  new TableOfContents("Mục lục", { hyperlink: true, headingStyleRange: "1-2" }),

  H1("DANH MỤC HÌNH"),
  new TableOfContents("Danh mục hình", { hyperlink: true, stylesWithLevels: [new StyleLevel("Hinh Caption", 1)] }),

  H1("DANH MỤC BẢNG"),
  new TableOfContents("Danh mục bảng", { hyperlink: true, stylesWithLevels: [new StyleLevel("Bang Caption", 1)] }),

  // -------------------------------------------------------------- Viết tắt
  H1("DANH MỤC TỪ VIẾT TẮT"),
  ...table(0, "Các từ viết tắt dùng trong báo cáo", ["Viết tắt", "Diễn giải"], [
    ["ETL", "Extract – Transform – Load (trích xuất – biến đổi – tải)"],
    ["DW", "Data Warehouse (kho dữ liệu)"],
    ["OLAP", "Online Analytical Processing (xử lý phân tích trực tuyến)"],
    ["DAG", "Directed Acyclic Graph (đồ thị có hướng không chu trình) – cách Airflow biểu diễn luồng tác vụ"],
    ["S3", "Simple Storage Service – giao thức lưu trữ đối tượng mà MinIO tương thích"],
    ["NLP", "Natural Language Processing (xử lý ngôn ngữ tự nhiên)"],
    ["TF-IDF", "Term Frequency – Inverse Document Frequency"],
    ["NB, LR", "Naive Bayes, Logistic Regression"],
    ["LSTM, BiLSTM", "Long Short-Term Memory; LSTM hai chiều"],
    ["OOF", "Out-of-fold – dự đoán trên phần dữ liệu không tham gia huấn luyện"],
    ["SSE", "Server-Sent Events – cơ chế máy chủ đẩy sự kiện tới trình duyệt"],
    ["ASIN", "Amazon Standard Identification Number – mã định danh sản phẩm của Amazon"],
  ], [2, 7]),

  // ================================================================ CHƯƠNG 1
  H1("CHƯƠNG 1. TỔNG QUAN ĐỀ TÀI"),
  H2("1.1. Bối cảnh và lý do chọn đề tài"),
  P("Trên các sàn thương mại điện tử, mỗi đánh giá của người mua gồm hai thành phần: điểm số có cấu trúc trên thang 1–5 sao và một đoạn văn bản tự do. Phần văn bản phản ánh trải nghiệm cụ thể của khách hàng, chẳng hạn chất lượng, mùi hương, bao bì hay tác dụng phụ của sản phẩm, là những thông tin mà điểm số không biểu diễn được. Khi số lượng đánh giá lên tới hàng trăm nghìn, việc đọc thủ công không còn khả thi, do đó cần một hệ thống thu thập, tổ chức và phân tích dữ liệu một cách tự động."),
  P("Một hệ thống như vậy đòi hỏi hai lớp năng lực. Lớp thứ nhất là hạ tầng dữ liệu, gồm thu thập từ nhiều nguồn, lưu trữ bản gốc, làm sạch, tích hợp và tổ chức thành kho dữ liệu phục vụ phân tích. Lớp thứ hai là các kỹ thuật khai phá dữ liệu, gồm phân loại cảm xúc bằng học máy và học sâu, khai phá luật kết hợp và phát hiện biến động. Hai lớp này tương ứng với hai nội dung chính của học phần Kho dữ liệu và Khai phá dữ liệu, vì vậy nhóm lựa chọn đề tài để vận dụng đồng thời cả hai."),
  H2("1.2. Bài toán và câu hỏi nghiên cứu"),
  P("Bài toán trung tâm của đề tài là phân loại cảm xúc ba lớp dựa trên nội dung đánh giá: tiêu cực (1–2 sao), trung tính (3 sao) và tích cực (4–5 sao). Bên cạnh đó, đề tài khai thác kho dữ liệu để trả lời các câu hỏi phục vụ ra quyết định sau:"),
  ...numbered([
    "Có thể dự đoán cảm xúc của khách hàng từ nội dung văn bản với độ chính xác như thế nào, và mô hình học sâu khác biệt ra sao so với các mô hình học máy truyền thống?",
    "Mức độ hài lòng của khách hàng biến động thế nào theo thời gian, theo thương hiệu và theo phân khúc giá?",
    "Những sản phẩm nào có dấu hiệu bị đánh giá xấu đi và các vấn đề nào gắn liền với đánh giá tiêu cực?",
    "Nếu một vấn đề cụ thể được khắc phục, tỷ lệ đánh giá tích cực có thể thay đổi trong phạm vi nào theo các giả định khác nhau?",
  ]),
  H2("1.3. Mục tiêu"),
  ...bullets([
    "Xây dựng một data pipeline tự động thu thập ba nguồn dữ liệu khác nhau về đơn vị cung cấp, phương thức thu thập và cấu trúc.",
    "Tổ chức Data Lake gồm ba vùng raw, staging, curated và kho dữ liệu theo lược đồ hình sao trên PostgreSQL.",
    "Khai thác kho dữ liệu bằng các phép OLAP: roll-up, drill-down, slice, dice và CUBE.",
    "Huấn luyện, đánh giá và so sánh Naive Bayes, Logistic Regression và BiLSTM trên cùng một tập kiểm thử.",
    "Mở rộng khai phá sang mức sản phẩm: phát hiện biến động, khai phá luật kết hợp bằng Apriori và mô phỏng kịch bản cải tiến.",
    "Xây dựng một Portal web thống nhất để vận hành hệ thống và tra cứu kết quả.",
  ]),
  H2("1.4. Phạm vi"),
  P("Bộ dữ liệu Amazon Reviews 2023 có khoảng 571 triệu đánh giá, vượt quá khả năng xử lý của một máy tính cá nhân. Đề tài giới hạn ở toàn bộ danh mục All_Beauty (mỹ phẩm và làm đẹp), gồm 701.528 đánh giá và 112.590 sản phẩm, kết hợp với dữ liệu tỷ giá USD/VND của Ngân hàng Thế giới. Nội dung đánh giá là tiếng Anh. Hệ thống được triển khai cục bộ bằng Docker; riêng mô hình học sâu được huấn luyện trên Google Colab có GPU."),
  H2("1.5. Bố cục báo cáo"),
  P("Ngoài chương này, báo cáo gồm chín chương. Chương 2 trình bày cơ sở lý thuyết. Chương 3 mô tả dữ liệu. Chương 4 trình bày kiến trúc và cách triển khai hệ thống. Chương 5 mô tả quy trình ETL. Chương 6 trình bày kết quả khai thác kho dữ liệu bằng OLAP. Chương 7 trình bày bài toán phân loại cảm xúc. Chương 8 trình bày các kỹ thuật khai phá ở mức sản phẩm. Chương 9 giới thiệu Portal. Chương 10 đánh giá kết quả, phạm vi áp dụng và hướng phát triển."),

  // ================================================================ CHƯƠNG 2
  H1("CHƯƠNG 2. CƠ SỞ LÝ THUYẾT"),
  H2("2.1. Data Lake và phân vùng dữ liệu"),
  P("Data Lake là kho lưu trữ dữ liệu ở dạng nguyên bản, cấu trúc của dữ liệu chỉ được áp đặt khi đọc (schema-on-read). Để dữ liệu không bị lưu trữ hỗn loạn, Data Lake thường được chia thành các vùng theo mức độ xử lý. Đề tài sử dụng ba vùng. Vùng raw lưu nguyên bản dữ liệu từ nguồn, cho phép xử lý lại khi cần mà không phải tải lại. Vùng staging lưu dữ liệu đã làm sạch và tích hợp. Vùng curated lưu dữ liệu đã sẵn sàng cho mô hình cùng kết quả của mô hình. Hệ thống lưu trữ được sử dụng là MinIO, một hệ lưu trữ đối tượng tương thích giao thức S3."),
  H2("2.2. Kho dữ liệu, lược đồ hình sao và OLAP"),
  P("Kho dữ liệu là cơ sở dữ liệu được thiết kế cho mục đích phân tích thay vì xử lý giao dịch. Theo phương pháp mô hình hóa chiều của Kimball, dữ liệu được tổ chức thành bảng sự kiện chứa các độ đo và các bảng chiều chứa thông tin ngữ cảnh. Lược đồ hình sao đặt bảng sự kiện ở trung tâm và liên kết trực tiếp với các bảng chiều thông qua khóa đại diện (surrogate key), giúp câu truy vấn phân tích ngắn gọn và thực thi hiệu quả."),
  P("OLAP là tập hợp các phép phân tích đa chiều trên kho dữ liệu, bao gồm:"),
  ...bullets([
    "Roll-up: tổng hợp dữ liệu lên mức khái quát hơn, ví dụ từ tháng lên quý hoặc năm.",
    "Drill-down: phân rã dữ liệu xuống mức chi tiết hơn, ví dụ từ năm xuống quý hoặc tới từng đánh giá.",
    "Slice: cố định một giá trị trên một chiều, ví dụ chỉ xét năm 2021.",
    "Dice: chọn một khối con theo điều kiện trên nhiều chiều, ví dụ giai đoạn 2020–2022 và phân khúc giá 200 nghìn đến 1 triệu đồng.",
    "CUBE và ROLLUP: các mở rộng của mệnh đề GROUP BY trong SQL, cho phép tính đồng thời nhiều mức tổng hợp trong một câu truy vấn.",
  ]),
  H2("2.3. ETL và điều phối luồng dữ liệu"),
  P("ETL gồm ba bước: trích xuất dữ liệu từ nguồn, biến đổi dữ liệu cho sạch và nhất quán, sau đó tải vào kho. Khi quy trình có nhiều bước phụ thuộc nhau và cần chạy định kỳ, cần một công cụ điều phối. Apache Airflow biểu diễn quy trình dưới dạng DAG, trong đó mỗi nút là một tác vụ và mỗi cạnh là một quan hệ phụ thuộc. Airflow đảm nhận việc lập lịch, thực thi song song các tác vụ độc lập, tự động thử lại khi có lỗi và lưu nhật ký của từng lần chạy."),
  H2("2.4. Tiền xử lý văn bản và biểu diễn TF-IDF"),
  P("Văn bản cần được chuẩn hóa trước khi đưa vào mô hình, bao gồm chuyển về chữ thường, loại bỏ thẻ HTML và đường dẫn, tách từ, loại bỏ từ dừng và đưa từ về dạng gốc (lemmatization). Sau đó văn bản được biểu diễn thành vectơ số. Phương pháp TF-IDF gán trọng số cho từ t trong văn bản d theo công thức tf(t, d) × log(N / df(t)), trong đó N là số văn bản và df(t) là số văn bản chứa t. Theo đó, một từ xuất hiện nhiều trong một đánh giá nhưng hiếm trong toàn bộ tập dữ liệu sẽ có trọng số cao. Đề tài sử dụng cả unigram và bigram để giữ lại các cụm hai từ như \"not good\"."),
  H2("2.5. Các mô hình phân loại"),
  P("Multinomial Naive Bayes là mô hình xác suất dựa trên định lý Bayes với giả định các từ độc lập có điều kiện khi biết lớp. Mô hình huấn luyện nhanh và thường được dùng làm mốc cơ sở trong phân loại văn bản."),
  P("Logistic Regression là mô hình tuyến tính ước lượng xác suất của từng lớp thông qua hàm softmax. Hệ số gắn với mỗi đặc trưng cho biết đặc trưng đó làm tăng hay giảm khả năng thuộc về một lớp, nhờ đó mô hình có tính diễn giải cao."),
  P("LSTM là một dạng mạng nơ-ron hồi quy có cơ chế cổng, cho phép lưu giữ thông tin qua các chuỗi dài. Mạng xử lý văn bản theo trình tự từ, kết hợp với lớp nhúng từ (word embedding) được học trong quá trình huấn luyện. BiLSTM gồm hai LSTM đọc chuỗi theo hai chiều ngược nhau, nhờ đó mỗi vị trí trong câu được biểu diễn dựa trên cả ngữ cảnh phía trước và phía sau."),
  H2("2.6. Độ đo đánh giá"),
  P("Với mỗi lớp, Precision là tỷ lệ dự đoán đúng trong số các mẫu được dự đoán thuộc lớp đó, Recall là tỷ lệ mẫu thuộc lớp đó được mô hình nhận ra, và F1 là trung bình điều hòa của hai đại lượng trên. Macro-F1 là trung bình cộng F1 của các lớp, trong đó mọi lớp có trọng số như nhau. Do dữ liệu mất cân bằng (khoảng 71% đánh giá tích cực), đề tài chọn Macro-F1 làm độ đo chính. Tính trên phân bố của tập kiểm thử, một bộ phân loại luôn dự đoán lớp tích cực đạt Accuracy khoảng 0,71 nhưng Macro-F1 chỉ khoảng 0,28. Ma trận nhầm lẫn được dùng để xác định cụ thể các cặp lớp bị nhầm lẫn."),
  P("Khi cần sinh dự đoán cho chính tập dữ liệu dùng để huấn luyện, đề tài sử dụng dự đoán out-of-fold: dữ liệu được chia thành k phần, mỗi phần được dự đoán bởi mô hình huấn luyện trên k − 1 phần còn lại. Cách làm này tránh việc mô hình đánh giá trên chính những mẫu đã học."),
  H2("2.7. Luật kết hợp và thuật toán Apriori"),
  P("Luật kết hợp có dạng X ⇒ Y, biểu diễn mối liên hệ giữa sự xuất hiện của tập mục X và tập mục Y trong cùng một giao dịch. Chất lượng của luật được đánh giá qua ba độ đo:"),
  ...bullets([
    "Support = P(X ∪ Y): tỷ lệ giao dịch chứa đồng thời X và Y.",
    "Confidence = P(Y | X): tỷ lệ giao dịch chứa Y trong số các giao dịch chứa X.",
    "Lift = Confidence / P(Y): lift lớn hơn 1 cho biết X làm tăng khả năng xuất hiện của Y so với mức chung; lift bằng 1 tương ứng với X và Y độc lập.",
  ]),
  P("Thuật toán Apriori tìm các tập mục phổ biến theo từng kích thước tăng dần, dựa trên tính chất mọi tập con của một tập phổ biến cũng phổ biến, nhờ đó loại bỏ sớm phần lớn tập ứng viên. Trong đề tài, mỗi đánh giá được xem là một giao dịch, các mục là những khía cạnh bị phàn nàn được nhắc tới trong văn bản, và vế phải của luật được cố định là sự kiện đánh giá 1–2 sao."),
  H2("2.8. Phát hiện biến động và kiểm thử hồi cứu"),
  P("Phát hiện biến động (change detection) so sánh giá trị của một chỉ số giữa giai đoạn gần đây và giai đoạn đối chiếu trước đó nhằm phát hiện các thay đổi bất thường. Để đánh giá một quy tắc cảnh báo, đề tài sử dụng kiểm thử hồi cứu (backtesting): áp dụng quy tắc tại nhiều mốc thời gian trong quá khứ, đối chiếu cảnh báo với diễn biến thực tế sau mốc, rồi tính Precision và Recall của cảnh báo."),

  // ================================================================ CHƯƠNG 3
  H1("CHƯƠNG 3. DỮ LIỆU"),
  H2("3.1. Tổng quan các nguồn dữ liệu"),
  P("Hệ thống tích hợp ba nguồn dữ liệu độc lập, khác nhau về đơn vị cung cấp, phương thức thu thập và cấu trúc dữ liệu. Thông tin tổng quát được trình bày trong Bảng 3.1."),
  ...table(3, "Các nguồn dữ liệu của hệ thống", ["STT", "Nguồn", "Định dạng và cách thu thập", "Quy mô", "Vai trò"], [
    ["1", "Amazon Reviews 2023 – đánh giá người dùng (McAuley Lab, UCSD)", "JSON Lines nén gzip, tải qua HTTP", "90,1 MB; 701.528 đánh giá", "Dữ liệu động, chứa văn bản phi cấu trúc"],
    ["2", "Amazon Reviews 2023 – siêu dữ liệu sản phẩm", "JSON Lines nén gzip, tải qua HTTP", "38,0 MB; 112.590 sản phẩm", "Dữ liệu tĩnh mô tả sản phẩm"],
    ["3", "World Bank API – tỷ giá chính thức VND/USD (chỉ số PA.NUS.FCRF)", "REST API, JSON", "30 năm (1995–2024)", "Dữ liệu tham chiếu bên ngoài"],
  ], [1, 5, 4, 3, 4]),
  H2("3.2. Nguồn 1: Đánh giá của người dùng"),
  P("Mỗi dòng của tệp tương ứng với một đánh giá. Các trường được sử dụng gồm `rating` (1–5), `title` và `text` (tiêu đề và nội dung), `parent_asin` (mã sản phẩm), `user_id`, `timestamp` (thời điểm đánh giá tính bằng mili giây), `helpful_vote` (số lượt đánh giá là hữu ích) và `verified_purchase` (đã xác thực mua hàng). Các đánh giá trải dài từ ngày 01/11/2000 đến ngày 09/09/2023. Độ dài trung bình của một đánh giá là 33 từ, trung vị là 20 từ."),
  H2("3.3. Nguồn 2: Siêu dữ liệu sản phẩm"),
  P("Mỗi dòng mô tả một sản phẩm với các trường `title`, `main_category`, `store`, `categories`, `price`, `average_rating`, `rating_number` và đối tượng `details`. Trong phiên bản 2023 của bộ dữ liệu, thương hiệu không phải là trường cấp một mà nằm trong `details.Brand`; khi trường này vắng mặt, hệ thống sử dụng giá trị của `store`. Trường `price` bị thiếu ở 84,28% sản phẩm."),
  H2("3.4. Nguồn 3: Tỷ giá USD/VND"),
  P("API của Ngân hàng Thế giới cung cấp tỷ giá chính thức bình quân năm của Việt Nam. Dữ liệu tỷ giá được sử dụng theo hai cách: quy đổi giá sản phẩm sang đồng Việt Nam để phân khúc giá theo bối cảnh trong nước, và gắn vào chiều thời gian của kho để phục vụ phân tích theo năm. Tỷ giá tăng từ 14.167,75 đồng/USD năm 2000 lên 23.787,32 đồng/USD năm 2023."),
  H2("3.5. Đặc tả đa cấu trúc"),
  P("Dữ liệu gốc ở dạng bán cấu trúc (JSON Lines và JSON). Sau quá trình xử lý, dữ liệu có cấu trúc như điểm số, giá, thời gian và lượt hữu ích được đưa vào bảng sự kiện và các bảng chiều; dữ liệu phi cấu trúc là nội dung đánh giá được lưu trong một bảng văn bản riêng phục vụ khai phá."),
  H2("3.6. Phân bố nhãn"),
  P("Sau khi làm sạch còn 691.806 đánh giá. Nhãn cảm xúc được ánh xạ từ số sao theo quy tắc ở Mục 1.2. Phân bố nhãn mất cân bằng rõ rệt: lớp tích cực chiếm 71,3%, lớp tiêu cực chiếm 20,7% và lớp trung tính chỉ chiếm 8,0%; riêng các đánh giá 5 sao chiếm 60% (Bảng 3.2)."),
  ...table(3, "Phân bố số sao và nhãn cảm xúc", ["Số sao", "Số đánh giá", "Nhãn", "Số đánh giá theo nhãn", "Tỷ lệ"], [
    ["1", "100.620", "Tiêu cực", "143.138", "20,7%"],
    ["2", "42.518", "", "", ""],
    ["3", "55.608", "Trung tính", "55.608", "8,0%"],
    ["4", "78.405", "Tích cực", "493.060", "71,3%"],
    ["5", "414.655", "", "", ""],
  ], [2, 3, 3, 3, 2]),

  // ================================================================ CHƯƠNG 4
  H1("CHƯƠNG 4. KIẾN TRÚC VÀ TRIỂN KHAI HỆ THỐNG"),
  H2("4.1. Kiến trúc tổng thể"),
  P("Kiến trúc hệ thống được trình bày trong Hình 4.1, gồm sáu thành phần theo thứ tự xử lý: nguồn dữ liệu, thu thập, Data Lake, kho dữ liệu, khai phá dữ liệu và giao diện. Dữ liệu từ ba nguồn được trích xuất song song vào vùng raw của Data Lake, được biến đổi sang vùng staging rồi nạp vào kho dữ liệu theo lược đồ hình sao."),
  P("Từ kho dữ liệu, luồng xử lý chia thành hai nhánh. Nhánh thứ nhất truy vấn trực tiếp trên kho, gồm các phép OLAP và các kỹ thuật khai phá ở mức sản phẩm (Radar, luật kết hợp, mô phỏng); các phân tích này do máy chủ Portal thực thi khi người dùng mở phân hệ tương ứng. Nhánh thứ hai trích tập dữ liệu học máy sang vùng curated thông qua tác vụ `build_dataset`; từ tập này, Naive Bayes và Logistic Regression được huấn luyện trong Airflow, còn BiLSTM được huấn luyện trên Google Colab và tệp kết quả `metrics.json` được tải lên lại vùng curated qua Portal. Điểm cảm xúc do Logistic Regression dự đoán được ghi ngược vào bảng sự kiện của kho. Apache Airflow điều phối toàn bộ quy trình theo lịch hằng ngày."),
  ...figure(4, path.join(ROOT, "kien_truc.png"), "Kiến trúc tổng thể của hệ thống"),
  H2("4.2. Công nghệ sử dụng"),
  ...table(4, "Công nghệ sử dụng cho từng thành phần", ["Thành phần", "Công nghệ", "Lý do lựa chọn"], [
    ["Data Lake", "MinIO (image pgsty/minio)", "Tương thích S3, chạy cục bộ, có giao diện quản trị và cơ chế thông báo sự kiện"],
    ["Kho dữ liệu", "PostgreSQL 16", "Hỗ trợ CUBE/ROLLUP, lệnh COPY cho phép nạp dữ liệu khối lớn"],
    ["Điều phối", "Apache Airflow 3.3.2", "Lập lịch, thực thi song song, tự thử lại và lưu nhật ký từng lần chạy"],
    ["Xử lý dữ liệu", "Python, pandas, pyarrow (Parquet)", "Hệ sinh thái phân tích phổ biến; Parquet nén tốt và đọc nhanh"],
    ["Xử lý ngôn ngữ", "NLTK (WordNet), biểu thức chính quy", "Lemmatization tiếng Anh ổn định, tài nguyên nhẹ"],
    ["Học máy", "scikit-learn", "TF-IDF, Naive Bayes, Logistic Regression, kiểm định chéo"],
    ["Học sâu", "TensorFlow/Keras trên Google Colab (GPU T4)", "Rút ngắn thời gian huấn luyện BiLSTM khoảng 15 lần so với CPU của máy cá nhân"],
    ["Giao diện", "FastAPI, HTML/JavaScript, Chart.js", "Tập trung toàn bộ chức năng vào một Portal, cập nhật theo thời gian thực"],
    ["Triển khai", "Docker Compose", "Dựng toàn bộ hệ thống bằng một lệnh, dễ tái lập trên máy khác"],
  ], [3, 4, 6]),
  H2("4.3. Triển khai bằng Docker Compose"),
  P("Hệ thống gồm bốn dịch vụ (Bảng 4.2) và được khởi động bằng lệnh `docker compose up -d --build`. Dữ liệu của MinIO và PostgreSQL được lưu trên hai volume riêng nên không bị mất khi dừng hệ thống. Ở lần khởi động đầu tiên, DAG tự động chạy một lần để nạp dữ liệu."),
  ...table(4, "Các dịch vụ trong Docker Compose", ["Dịch vụ", "Container", "Cổng", "Vai trò"], [
    ["minio", "amz-minio", "9000, 9001", "Data Lake: API S3 và giao diện quản trị"],
    ["postgres", "amz-postgres", "5432", "Kho dữ liệu `dwh` và cơ sở dữ liệu metadata của Airflow"],
    ["airflow", "amz-airflow", "8080", "Điều phối pipeline (chế độ standalone)"],
    ["portal", "amz-portal", "8000", "Giao diện tổng hợp"],
  ], [2, 3, 2, 6]),
  P("Với toàn bộ dữ liệu của danh mục, Docker cần được cấp khoảng 8 GB bộ nhớ. Trong quá trình thử nghiệm với mức 4 GB, máy ảo Docker bị treo ở bước biến đổi dữ liệu; tiến trình Airflow sử dụng khoảng 3 GB tại thời điểm cao nhất."),
  H2("4.4. Tổ chức Data Lake trên MinIO"),
  P("Mỗi vùng dữ liệu tương ứng với một bucket. Vùng raw được phân vùng theo ngày nạp với đường dẫn dạng `ingest_date=YYYY-MM-DD`, mỗi tệp gốc kèm siêu dữ liệu ghi địa chỉ nguồn. Vùng staging và curated sử dụng định dạng Parquet. Dung lượng các vùng tại thời điểm đo được trình bày trong Bảng 4.3."),
  ...table(4, "Các vùng của Data Lake (đo ngày 10/12/2026)", ["Vùng", "Nội dung chính", "Số đối tượng", "Dung lượng"], [
    ["raw", "Tệp .jsonl.gz gốc của hai nguồn Amazon và tệp JSON tỷ giá, theo từng ngày nạp", "29", "806,0 MB"],
    ["staging", "reviews_clean.parquet, products_clean.parquet, fx_usd_vnd.parquet và các báo cáo chất lượng", "19", "234,1 MB"],
    ["curated", "Tập dữ liệu học máy có cột train/test, dự đoán out-of-fold, tệp metrics.json của ba mô hình", "5", "114,5 MB"],
  ], [2, 7, 2, 2]),
  ...figure(4, "fig_lake", "Phân hệ Data Lake trên Portal"),
  H2("4.5. Pipeline trên Apache Airflow"),
  P("DAG `amazon_reviews_pipeline` gồm tám tác vụ, chia thành hai nhóm `extract` và `mining` (Hình 4.3). Ba tác vụ trích xuất chạy song song, các tác vụ còn lại chạy tuần tự theo quan hệ phụ thuộc dữ liệu. DAG được lập lịch chạy lúc 0 giờ UTC (7 giờ sáng theo giờ Việt Nam) hằng ngày, mỗi thời điểm chỉ có một lần chạy hoạt động, và mỗi tác vụ được tự động thử lại một lần sau một phút nếu gặp lỗi. Kết quả trung gian giữa các tác vụ được truyền qua cơ chế XCom."),
  ...figure(4, "fig_dag", "Sơ đồ tác vụ của DAG trên Portal"),
  ...table(4, "Thời gian thực thi các tác vụ (lần chạy ngày 10/12/2026)", ["Tác vụ", "Công việc", "Thời gian"], [
    ["extract_reviews", "Truyền tệp đánh giá 94,4 MB từ nguồn vào vùng raw", "241,4 s"],
    ["extract_metadata", "Truyền tệp siêu dữ liệu 39,9 MB vào vùng raw", "110,5 s"],
    ["extract_fx", "Gọi API Ngân hàng Thế giới, lưu JSON vào vùng raw", "6,6 s"],
    ["transform", "Làm sạch, xử lý văn bản, tích hợp ba nguồn, ghi vùng staging", "36,8 s"],
    ["load_warehouse", "Nạp năm bảng vào kho bằng COPY, ghi nhật ký nạp", "35,5 s"],
    ["build_dataset", "Trích dữ liệu từ kho, chia train/test 80/20 có phân tầng", "5,6 s"],
    ["train_baselines", "Biểu diễn TF-IDF, huấn luyện và đánh giá Naive Bayes, Logistic Regression", "140,3 s"],
    ["score_reviews", "Tính điểm cảm xúc out-of-fold 5-fold, ghi ngược vào kho", "264,9 s"],
    ["Toàn bộ lần chạy", "Ba tác vụ trích xuất chạy song song", "588 s"],
  ], [3, 7, 2]),

  // ================================================================ CHƯƠNG 5
  H1("CHƯƠNG 5. QUY TRÌNH ETL"),
  H2("5.1. Trích xuất dữ liệu"),
  P("Hai tệp dữ liệu của Amazon được truyền trực tiếp (streaming) từ máy chủ nguồn vào MinIO theo từng phần 16 MB, không ghi ra ổ đĩa trung gian và không nạp toàn bộ vào bộ nhớ. Tệp nén được giữ nguyên bản gốc nhằm bảo toàn dữ liệu. Nếu trong ngày đã tồn tại tệp có cùng dung lượng, tác vụ bỏ qua bước tải lại. Dữ liệu tỷ giá được lấy qua REST API và lưu nguyên văn bản JSON. Do ba tác vụ trích xuất chạy song song và có thể cùng tạo bucket, mã nguồn xử lý trường hợp bucket đã tồn tại để tránh xung đột."),
  H2("5.2. Biến đổi dữ liệu"),
  H3("5.2.1. Đọc dữ liệu tuần tự"),
  P("Tệp đánh giá được giải nén và đọc lần lượt từng bản ghi JSON trực tiếp từ MinIO. Mã nguồn hỗ trợ lấy mẫu ngẫu nhiên với hạt giống cố định thông qua tham số `SAMPLE_FRAC` (seed 42); phiên bản cuối sử dụng toàn bộ dữ liệu với `SAMPLE_FRAC = 1,0`."),
  H3("5.2.2. Làm sạch cấu trúc"),
  ...bullets([
    "Loại các bản ghi thiếu một trong các trường bắt buộc: rating, text, parent_asin, user_id, timestamp.",
    "Chỉ giữ các bản ghi có rating trong khoảng từ 1 đến 5.",
    "Loại các bản ghi trùng lặp theo bộ ba user_id, parent_asin và timestamp.",
    "Chuyển timestamp từ mili giây sang kiểu ngày giờ; thay giá trị rỗng của helpful_vote bằng 0 và của verified_purchase bằng False.",
  ]),
  H3("5.2.3. Tiền xử lý văn bản"),
  P("Mỗi đánh giá được tạo thành hai phiên bản văn bản phục vụ hai nhóm mô hình khác nhau. Phiên bản `text_light` dùng cho BiLSTM: văn bản được giải mã ký tự HTML, loại bỏ thẻ HTML và đường dẫn, chuyển về chữ thường, tách hậu tố \"n't\" thành \" not\" và loại các ký tự không phải chữ cái; thứ tự và toàn bộ các từ được giữ nguyên để mô hình khai thác ngữ cảnh. Phiên bản `text_clean` dùng cho TF-IDF: từ `text_light`, hệ thống loại bỏ từ dừng và các từ một ký tự, sau đó lemmatize bằng WordNet theo thứ tự danh từ rồi động từ."),
  P("Khi loại bỏ từ dừng, hệ thống giữ lại các từ phủ định (not, no, nor, never, none, nothing, nobody, neither, nowhere, cannot, without). Nếu các từ này bị loại, cụm \"not good\" sẽ trở thành \"good\" và cảm xúc của câu bị đảo ngược. Ảnh hưởng của quyết định này lên mô hình được phân tích ở Mục 7.6. Các đánh giá có `text_clean` rỗng sau xử lý bị loại khỏi tập dữ liệu."),
  H3("5.2.4. Tích hợp đa nguồn"),
  ...bullets([
    "Đánh giá và siêu dữ liệu: kết nối LEFT JOIN theo `parent_asin`, chỉ giữ các sản phẩm có xuất hiện trong tập đánh giá. Sản phẩm không có siêu dữ liệu được bổ sung một dòng với giá trị \"Unknown\"; trong lần chạy được báo cáo, không có sản phẩm nào thuộc trường hợp này.",
    "Siêu dữ liệu và tỷ giá: giá quy đổi được tính bằng `price_usd` nhân với tỷ giá năm 2023 (23.787,32), làm tròn đến hàng trăm đồng, do giá trong siêu dữ liệu được ghi nhận vào năm 2023. Giá quy đổi được chia thành sáu phân khúc: dưới 200 nghìn, 200–500 nghìn, 500 nghìn–1 triệu, 1–2 triệu, trên 2 triệu và không rõ giá.",
    "Thời gian và tỷ giá: mỗi ngày trong chiều thời gian được gắn tỷ giá của năm tương ứng, hoặc của năm gần nhất nếu năm đó không có dữ liệu.",
  ]),
  H2("5.3. Báo cáo chất lượng dữ liệu"),
  P("Ở mỗi lần chạy, tác vụ biến đổi ghi một báo cáo chất lượng dạng JSON vào vùng staging, cho phép theo dõi số bản ghi bị loại ở từng bước. Báo cáo mới nhất cũng được hiển thị trên phân hệ Tổng quan của Portal. Kết quả của lần chạy ngày 10/12/2026 được trình bày trong Bảng 5.1."),
  ...table(5, "Báo cáo chất lượng dữ liệu lần chạy ngày 10/12/2026", ["Chỉ tiêu", "Giá trị"], [
    ["Số đánh giá đọc từ nguồn", "701.528"],
    ["Loại do thiếu trường bắt buộc", "0"],
    ["Loại do rating nằm ngoài khoảng 1–5", "0"],
    ["Loại do trùng lặp", "7.276"],
    ["Loại do văn bản rỗng sau xử lý", "2.446"],
    ["Số đánh giá sau làm sạch", "691.806"],
    ["Số sản phẩm (đọc / giữ lại)", "112.590 / 112.385"],
    ["Tỷ lệ sản phẩm thiếu giá", "84,28%"],
    ["Tỷ lệ sản phẩm không rõ thương hiệu", "9,94%"],
    ["Số người dùng", "629.831"],
    ["Khoảng thời gian của các đánh giá", "01/11/2000 – 09/09/2023"],
    ["Tỷ giá quy đổi (năm 2023)", "23.787,32 đồng/USD"],
  ], [6, 4]),
  H2("5.4. Tải dữ liệu vào kho"),
  P("Tác vụ nạp đọc ba tệp Parquet từ vùng staging, dựng các bảng chiều, gán khóa đại diện và nạp vào PostgreSQL bằng lệnh `COPY`, vốn nhanh hơn đáng kể so với chèn từng dòng. Toàn bộ thao tác được thực hiện trong một giao dịch theo chiến lược nạp lại toàn bộ (full refresh): các bảng được làm rỗng bằng TRUNCATE rồi nạp lại, nhờ đó mỗi lần chạy lại DAG cho cùng một kết quả. Mỗi lần nạp được ghi một dòng vào bảng `etl_load_log`. Lược đồ hình sao và cấu trúc các bảng được trình bày trong Hình 5.1 và Bảng 5.2."),
  ...figure(5, "fig_star", "Lược đồ hình sao của kho dữ liệu trên Portal"),
  ...table(5, "Các bảng của kho dữ liệu", ["Bảng", "Loại", "Các cột chính", "Số dòng"], [
    ["fact_reviews", "Sự kiện", "review_key; khóa ngoại product_key, user_key, time_key; rating, sentiment_label, sentiment_score, sentiment_pred, helpful_vote, verified_purchase, text_length, word_count", "691.806"],
    ["dim_product", "Chiều", "product_key, parent_asin, title, brand, store, main_category, categories, price_usd, price_vnd, price_segment, average_rating, rating_number", "112.385"],
    ["dim_user", "Chiều", "user_key, user_id, review_count, first_review_date", "629.831"],
    ["dim_time", "Chiều", "time_key (yyyymmdd), full_date, day, month, quarter, year, year_month, day_of_week, usd_vnd_rate", "6.557"],
    ["review_text", "Phụ trợ", "review_key, title, text_raw, text_clean, text_light", "691.806"],
    ["etl_load_log", "Nhật ký", "run_id, loaded_at, số dòng của từng bảng", "1 dòng mỗi lần nạp"],
  ], [3, 2, 9, 2]),
  P("Nội dung văn bản được tách sang bảng `review_text` để bảng sự kiện chỉ gồm các cột có kích thước nhỏ, giúp các truy vấn tổng hợp thực thi nhanh hơn. Hai cột `sentiment_score` và `sentiment_pred` được tác vụ khai phá ghi ngược vào bảng sự kiện, cho phép phân tích OLAP theo cảm xúc do mô hình dự đoán."),

  // ================================================================ CHƯƠNG 6
  H1("CHƯƠNG 6. KHAI THÁC KHO DỮ LIỆU BẰNG OLAP"),
  H2("6.1. Các chỉ số tổng quan"),
  P("Kho dữ liệu chứa 691.806 đánh giá của 112.385 sản phẩm từ 629.831 người dùng. Rating trung bình là 3,96; tỷ lệ đánh giá tích cực là 71,27%; điểm cảm xúc trung bình là 0,380 và 90,51% đánh giá đã được xác thực mua hàng. Có 93,2% người dùng chỉ viết đúng một đánh giá, do đó chiều người dùng có giá trị phân tích hạn chế (Hình 6.1)."),
  ...figure(6, "fig_overview", "Các chỉ số tổng quan và luồng dữ liệu trên Portal"),
  H2("6.2. Phân tích theo thời gian"),
  P("Số lượng đánh giá tăng mạnh từ năm 2018 (71.809 đánh giá), đạt mức cao nhất vào năm 2020 (125.118) và năm 2021 (122.980), sau đó giảm xuống 60.524 vào năm 2022. Dữ liệu năm 2023 chỉ kéo dài đến tháng 9. Tháng có nhiều đánh giá nhất là tháng 3/2021 với 13.885 đánh giá (Hình 6.2)."),
  ...figure(6, "fig_dw_time", "Số đánh giá và rating trung bình theo tháng"),
  P("Phép roll-up từ quý lên năm cho năm 2021 (Bảng 6.1) cho thấy rating trung bình giảm liên tục qua bốn quý, từ 3,89 ở quý 1 xuống 3,62 ở quý 4, đồng thời số lượng đánh giá cũng giảm dần."),
  ...table(6, "Roll-up năm 2021 theo quý (GROUP BY ROLLUP)", ["Năm", "Quý", "Số đánh giá", "Rating trung bình"], [
    ["2021", "1", "38.474", "3,89"],
    ["2021", "2", "35.089", "3,79"],
    ["2021", "3", "28.281", "3,69"],
    ["2021", "4", "21.136", "3,62"],
    ["2021", "Cả năm", "122.980", "3,77"],
  ], [2, 2, 3, 3]),
  P("Theo thứ trong tuần, thứ Ba có nhiều đánh giá nhất (105.899) và Chủ nhật có ít nhất (89.052), trong khi rating trung bình giữa các ngày chỉ dao động từ 3,95 đến 3,98. Thời điểm viết đánh giá trong tuần gần như không liên quan đến mức độ hài lòng."),
  H2("6.3. Phân tích theo thương hiệu và phân khúc giá"),
  P("Hình 6.3 trình bày phân bố số sao, phân bố nhãn theo năm, các thương hiệu có nhiều đánh giá nhất và rating trung bình theo phân khúc giá. Số liệu chi tiết được trình bày trong Bảng 6.2 và Bảng 6.3."),
  ...figure(6, "fig_dw_grid", "Phân bố số sao, nhãn theo năm, thương hiệu và phân khúc giá"),
  ...table(6, "Các thương hiệu có nhiều đánh giá nhất", ["Thương hiệu", "Số đánh giá", "Rating trung bình", "Điểm cảm xúc trung bình"], [
    ["PHILIPS", "2.938", "3,98", "0,364"],
    ["Segbeauty", "2.761", "4,46", "0,601"],
    ["SALUX", "2.167", "4,62", "0,667"],
    ["YMHPRIDE", "2.161", "4,04", "0,411"],
    ["Lume", "2.141", "3,42", "0,081"],
    ["Bath & Body Works", "2.121", "4,53", "0,624"],
  ], [4, 2, 3, 3]),
  P("Trong nhóm thương hiệu lớn, Lume có rating thấp nhất (3,42) với điểm cảm xúc gần trung lập (0,081), còn SALUX có rating cao nhất (4,62). Thứ tự xếp hạng theo điểm cảm xúc, vốn được mô hình tính từ nội dung văn bản, trùng với thứ tự xếp hạng theo rating."),
  ...table(6, "Rating trung bình theo phân khúc giá quy đổi", ["Phân khúc", "Số đánh giá", "Rating trung bình", "Điểm cảm xúc trung bình"], [
    ["Dưới 200 nghìn", "33.587", "3,96", "0,360"],
    ["200 – 500 nghìn", "88.345", "4,12", "0,434"],
    ["500 nghìn – 1 triệu", "44.583", "4,17", "0,452"],
    ["1 – 2 triệu", "11.186", "4,24", "0,490"],
    ["Trên 2 triệu", "5.254", "4,08", "0,420"],
    ["Không rõ giá", "508.851", "3,91", "0,362"],
  ], [4, 3, 3, 3]),
  P("Rating tăng dần theo giá đến phân khúc 1–2 triệu đồng rồi giảm ở phân khúc trên 2 triệu đồng, có thể do kỳ vọng của người mua đối với sản phẩm giá cao lớn hơn. Cần lưu ý rằng chỉ khoảng 26% đánh giá thuộc các sản phẩm có thông tin giá, nên nhận định này chỉ áp dụng cho phần dữ liệu đó."),
  H2("6.4. Phân tích đa chiều bằng CUBE"),
  P("Trên toàn bộ kho, nhóm đánh giá chưa xác thực mua hàng có rating trung bình 4,08 (65.684 đánh giá), cao hơn nhóm đã xác thực với 3,95 (626.122 đánh giá). Phép `GROUP BY CUBE` theo hai chiều phân khúc giá và trạng thái xác thực, giới hạn trong các sản phẩm có thông tin giá, cho kết quả như Bảng 6.4."),
  ...table(6, "CUBE theo phân khúc giá và trạng thái xác thực (sản phẩm có thông tin giá)", ["Phân khúc", "Chưa xác thực", "Đã xác thực", "Chung"], [
    ["Dưới 200 nghìn", "4,03 (1.977)", "3,96 (31.610)", "3,96"],
    ["200 – 500 nghìn", "4,03 (5.093)", "4,13 (83.252)", "4,12"],
    ["500 nghìn – 1 triệu", "4,11 (2.973)", "4,17 (41.610)", "4,16"],
    ["1 – 2 triệu", "4,08 (984)", "4,26 (10.202)", "4,24"],
    ["Trên 2 triệu", "3,94 (632)", "4,10 (4.622)", "4,08"],
    ["Mọi phân khúc", "4,05 (11.659)", "4,11 (171.296)", "4,11"],
  ], [4, 3, 3, 2]),
  P("Trong phạm vi các sản phẩm có thông tin giá, nhóm đã xác thực có rating cao hơn ở bốn trong năm phân khúc và cao hơn khi gộp chung (4,11 so với 4,05), ngược với xu hướng trên toàn kho. Hiện tượng xu hướng ở các nhóm con ngược với xu hướng gộp được gọi là nghịch lý Simpson, phát sinh do tỷ trọng đánh giá chưa xác thực khác nhau giữa các nhóm sản phẩm."),
  H2("6.5. Truy vấn OLAP trên Portal"),
  P("Phân hệ Kho dữ liệu của Portal cung cấp ô truy vấn SQL chỉ đọc, kèm các truy vấn mẫu cho từng phép OLAP (Hình 6.4). Để bảo vệ kho, hệ thống chỉ chấp nhận các câu lệnh SELECT, WITH và EXPLAIN, thực thi trong giao dịch chỉ đọc với thời gian chờ tối đa 15 giây và trả về tối đa 500 dòng. Ví dụ truy vấn roll-up theo năm và quý:"),
  ...code(`SELECT t.year, t.quarter, count(*) AS reviews, round(avg(f.rating), 2) AS avg_rating
FROM fact_reviews f JOIN dim_time t USING (time_key)
GROUP BY ROLLUP (t.year, t.quarter)
ORDER BY t.year NULLS LAST, t.quarter NULLS LAST;`),
  ...figure(6, "fig_dw_sql", "Ô truy vấn SQL và các truy vấn OLAP mẫu trên Portal"),

  // ================================================================ CHƯƠNG 7
  H1("CHƯƠNG 7. PHÂN LOẠI CẢM XÚC BẰNG HỌC MÁY VÀ HỌC SÂU"),
  H2("7.1. Chuẩn bị dữ liệu"),
  P("Dữ liệu được trích từ kho bằng phép kết nối `fact_reviews` với `review_text`, sau đó được chia theo tỷ lệ 80/20 có phân tầng theo nhãn với seed 42, thu được 553.444 mẫu huấn luyện và 138.362 mẫu kiểm thử (28.628 tiêu cực, 11.122 trung tính, 98.612 tích cực). Tập dữ liệu kèm cột `split` được lưu trong vùng curated, vì vậy cả ba mô hình được huấn luyện và đánh giá trên cùng một cách chia dữ liệu."),
  H2("7.2. Cấu hình mô hình"),
  ...table(7, "Cấu hình của ba mô hình", ["Mô hình", "Đầu vào", "Cấu hình chính"], [
    ["Multinomial Naive Bayes", "TF-IDF trên text_clean", "alpha = 0,3; không sử dụng xác suất tiên nghiệm theo tần suất lớp (fit_prior = False)"],
    ["Logistic Regression", "TF-IDF trên text_clean", "C = 2,0; class_weight = balanced; tối đa 2.000 vòng lặp"],
    ["BiLSTM", "Chuỗi từ text_light", "Từ điển 30.000 từ, độ dài chuỗi 150; Embedding 128 chiều, BiLSTM 64 đơn vị, Dropout 0,3, Dense 64 (ReLU), Dropout 0,3, Softmax 3 lớp; khoảng 3,95 triệu tham số"],
  ], [3, 3, 8]),
  P("Biểu diễn TF-IDF sử dụng unigram và bigram, bỏ các từ xuất hiện dưới ba lần, giữ tối đa 50.000 đặc trưng và áp dụng tần suất dạng logarit (sublinear_tf). BiLSTM được huấn luyện bằng thuật toán Adam với tốc độ học 0,001, kích thước lô 256, tối đa 8 epoch và trọng số lớp cân bằng; 10% tập huấn luyện (55.345 mẫu) được tách làm tập kiểm định, quá trình huấn luyện dừng sớm khi loss kiểm định không giảm sau hai epoch. Naive Bayes và Logistic Regression được huấn luyện trong Airflow; BiLSTM được huấn luyện trên Google Colab và kết quả được đưa về Data Lake dưới dạng tệp `metrics.json`."),
  H2("7.3. Kết quả đánh giá"),
  P("Kết quả của ba mô hình trên tập kiểm thử được trình bày trong Bảng 7.2 và Hình 7.1."),
  ...table(7, "Kết quả trên tập kiểm thử 138.362 mẫu", ["Mô hình", "Accuracy", "Precision macro", "Recall macro", "F1 macro", "F1 weighted", "Thời gian huấn luyện"], [
    ["Naive Bayes", "0,7702", "0,6463", "0,7065", "0,6480", "0,8032", "2,7 s"],
    ["Logistic Regression", "0,8114", "0,6642", "0,7125", "0,6735", "0,8329", "102,3 s"],
    ["BiLSTM", "0,8264", "0,7015", "0,7610", "0,7061", "0,8509", "174,7 s (GPU)"],
  ], [4, 2, 2, 2, 2, 2, 3]),
  ...figure(7, "fig_mn_compare", "So sánh ba mô hình, F1 theo lớp và phân bố điểm cảm xúc theo nhãn thực"),
  P("BiLSTM đạt kết quả cao nhất trên mọi độ đo, với Macro-F1 cao hơn Logistic Regression 0,033 và cao hơn Naive Bayes 0,058. Logistic Regression xếp thứ hai, không đòi hỏi GPU và có thể diễn giải qua hệ số. Naive Bayes có thời gian huấn luyện ngắn nhất (2,7 giây) nhưng cho kết quả thấp nhất. F1 của từng lớp được trình bày trong Bảng 7.3."),
  ...table(7, "F1 theo từng lớp", ["Mô hình", "Tiêu cực", "Trung tính", "Tích cực"], [
    ["Naive Bayes", "0,733", "0,335", "0,876"],
    ["Logistic Regression", "0,762", "0,351", "0,908"],
    ["BiLSTM", "0,794", "0,406", "0,917"],
  ], [4, 3, 3, 3]),
  H2("7.4. Phân tích ma trận nhầm lẫn"),
  ...figure(7, "fig_mn_cm", "Ma trận nhầm lẫn của ba mô hình"),
  P("Lớp trung tính có kết quả thấp nhất ở cả ba mô hình. BiLSTM nhận ra 66,0% số đánh giá trung tính, cao hơn mức 52,1% của Logistic Regression, nhưng Precision của lớp này chỉ là 0,294, nghĩa là khoảng 7 trên 10 đánh giá được dự đoán là trung tính thực chất thuộc lớp khác. Nguyên nhân chủ yếu là 11.484 đánh giá tích cực bị BiLSTM gán nhãn trung tính. Đây là hệ quả của việc sử dụng trọng số lớp cân bằng: mô hình được khuyến khích dự đoán lớp thiểu số, đổi lại số dự đoán sai vào lớp này tăng lên. Ở chiều ngược lại, BiLSTM ít nhầm lẫn giữa hai lớp đối cực: chỉ 756 đánh giá tiêu cực bị dự đoán là tích cực, so với 1.267 của Logistic Regression."),
  H2("7.5. Quá trình huấn luyện BiLSTM"),
  ...figure(7, "fig_mn_lstm", "Loss huấn luyện và loss kiểm định của BiLSTM theo epoch"),
  P("Loss huấn luyện giảm đều qua bốn epoch (0,628; 0,535; 0,481; 0,431). Loss kiểm định đạt giá trị nhỏ nhất ở epoch 2 (0,445) và tăng trở lại ở epoch 3 và 4 (0,477; 0,500), biểu hiện của hiện tượng quá khớp. Cơ chế dừng sớm kết thúc huấn luyện sau epoch 4 và khôi phục trọng số của epoch 2. Tổng thời gian huấn luyện trên GPU T4 là 174,7 giây. Một lần huấn luyện đối chứng trên CPU của máy cá nhân kéo dài khoảng 44 phút và cho Macro-F1 bằng 0,7042, xấp xỉ kết quả trên GPU."),
  H2("7.6. Diễn giải mô hình qua hệ số Logistic Regression"),
  ...figure(7, "fig_mn_terms", "Các đặc trưng có hệ số lớn nhất của Logistic Regression theo từng lớp"),
  ...table(7, "Các đặc trưng có hệ số lớn nhất của Logistic Regression", ["Lớp", "Đặc trưng (sau lemmatization)"], [
    ["Tiêu cực", "not recommend, worst, not worth, disappoint, horrible, not work, not happy, terrible"],
    ["Trung tính", "not worst, not, not amaze, better worse, light lotion, not best, recommend like, unfortunately"],
    ["Tích cực", "not disappoint, perfect, great, best, amaze, love, never disappoint, not greasy"],
  ], [2, 9]),
  P("Nhiều đặc trưng có trọng số lớn chứa từ phủ định. Cụm \"not recommend\" gắn với lớp tiêu cực, trong khi \"not disappoint\" và \"not greasy\" gắn với lớp tích cực; nếu từ phủ định bị loại trong bước tiền xử lý, các cụm này sẽ mang nghĩa ngược lại. Lớp trung tính đặc trưng bởi các cách diễn đạt mang tính dè dặt như \"not amaze\", \"not best\" và \"better worse\"."),
  H2("7.7. Điểm cảm xúc ghi ngược vào kho"),
  P("Mỗi đánh giá được gán điểm cảm xúc sentiment_score = P(tích cực) − P(tiêu cực), nhận giá trị trong đoạn [−1, 1], từ dự đoán out-of-fold 5-fold của Logistic Regression trên toàn bộ 691.806 đánh giá. Độ chính xác out-of-fold đạt 0,8113. Điểm cảm xúc được ghi vào bảng `fact_reviews` và được sử dụng trong các phân tích OLAP ở Chương 6. Giá trị trung bình theo nhãn thực được trình bày trong Bảng 7.5."),
  ...table(7, "Điểm cảm xúc trung bình theo nhãn thực", ["Nhãn thực", "Số đánh giá", "Điểm cảm xúc trung bình"], [
    ["Tiêu cực", "143.138", "−0,604"],
    ["Trung tính", "55.608", "−0,092"],
    ["Tích cực", "493.060", "0,718"],
  ], [4, 3, 4]),
  P("Giá trị trung bình của ba nhãn tách biệt rõ, trong đó nhãn trung tính có giá trị gần 0."),
  H2("7.8. Phân tích lỗi"),
  ...figure(7, "fig_mn_errors", "Một số đánh giá bị dự đoán sai trên Portal"),
  P("Khảo sát các đánh giá bị dự đoán sai cho thấy ba nhóm nguyên nhân chính. Thứ nhất, số sao không khớp với nội dung, chẳng hạn đánh giá có nội dung khen nhưng chỉ được chấm 3 sao. Thứ hai, đánh giá vừa khen vừa chê khiến mô hình nghiêng về một phía. Thứ ba, đánh giá quá ngắn nên chứa ít thông tin, trong khi trung vị độ dài chỉ là 20 từ. Nhóm nguyên nhân thứ nhất xuất phát từ việc gán nhãn tự động theo số sao, không phải từ bản thân mô hình."),
  H2("7.9. So sánh học máy và học sâu"),
  ...bullets([
    "Về chất lượng, BiLSTM khai thác được trình tự từ và biểu diễn từ học được, do đó xử lý tốt hơn các cấu trúc phủ định và phụ thuộc ngữ cảnh. Mức cải thiện lớn nhất nằm ở lớp trung tính, với F1 tăng từ 0,351 lên 0,406 so với Logistic Regression.",
    "Về chi phí, BiLSTM cần GPU; trên CPU của máy cá nhân, thời gian huấn luyện tăng khoảng 15 lần. Logistic Regression huấn luyện được trên CPU trong khoảng 100 giây nên phù hợp để đưa vào pipeline chạy hằng ngày.",
    "Về khả năng diễn giải, Logistic Regression cung cấp hệ số cho từng đặc trưng (Mục 7.6), trong khi BiLSTM không cho phép diễn giải trực tiếp. Vì vậy hệ thống sử dụng Logistic Regression để tính điểm cảm xúc ghi vào kho và để diễn giải, còn BiLSTM được dùng làm mô hình có chất lượng phân loại cao nhất.",
    "Cả ba mô hình đều gặp khó khăn với lớp trung tính do lớp này chỉ chiếm 8% dữ liệu và có nội dung mang tính trung lập, khó phân định.",
  ]),

  // ================================================================ CHƯƠNG 8
  H1("CHƯƠNG 8. KHAI PHÁ DỮ LIỆU Ở MỨC SẢN PHẨM"),
  H2("8.1. Mục đích"),
  P("Chương 7 giải quyết bài toán ở mức từng đánh giá. Đối với người quản lý sản phẩm, các câu hỏi cần trả lời thường ở mức sản phẩm: sản phẩm nào đang bị đánh giá xấu đi, vì những vấn đề gì, và cần ưu tiên khắc phục vấn đề nào. Chương này trình bày hai phân hệ khai thác trực tiếp kho dữ liệu nhằm trả lời các câu hỏi trên: Radar sản phẩm sử dụng kỹ thuật phát hiện biến động, và Mô phỏng cải tiến kết hợp nhận diện khía cạnh, luật kết hợp, mô hình giải thích và kịch bản giả định. Cả hai phân hệ chỉ đọc dữ liệu từ kho."),
  H2("8.2. Radar sản phẩm"),
  P("Với một mốc ngày do người dùng chọn, Radar so sánh tỷ lệ đánh giá 1–2 sao của từng sản phẩm trong 30 ngày tính đến mốc với 60 ngày liền trước đó. Phép tính được thực hiện bằng một truy vấn SQL trên `fact_reviews` kết nối với `dim_time` và `dim_product`, với các cửa sổ thời gian không chồng lấn. Các tham số được trình bày trong Bảng 8.1."),
  ...table(8, "Tham số của Radar", ["Tham số", "Giá trị", "Ý nghĩa"], [
    ["Cửa sổ gần đây", "30 ngày", "Giai đoạn quan sát, tính đến mốc"],
    ["Cửa sổ đối chiếu", "60 ngày", "Giai đoạn liền trước cửa sổ gần đây"],
    ["Ngưỡng cảnh báo", "15 điểm %", "Mức tăng tối thiểu của tỷ lệ đánh giá 1–2 sao"],
    ["Số đánh giá tối thiểu", "20 / 30", "Áp dụng cho cửa sổ gần đây và cửa sổ đối chiếu, nhằm tránh kết luận từ quá ít dữ liệu"],
  ], [3, 2, 7]),
  P("Tại mốc mặc định là ngày cuối cùng của dữ liệu (09/09/2023), không có sản phẩm nào đạt số đánh giá tối thiểu do dữ liệu ở giai đoạn cuối thưa. Chức năng tìm mốc có cảnh báo tự động chọn mốc có nhiều cảnh báo nhất là ngày 23/03/2021. Tại mốc này có 19 sản phẩm đủ điều kiện, trong đó 4 sản phẩm bị cảnh báo (Hình 8.1, Bảng 8.2)."),
  ...figure(8, "fig_radar_alerts", "Kết quả Radar tại mốc 23/03/2021"),
  ...table(8, "Các sản phẩm bị cảnh báo tại mốc 23/03/2021", ["Sản phẩm (thương hiệu)", "Tỷ lệ 1–2 sao giai đoạn đối chiếu", "Tỷ lệ 1–2 sao giai đoạn gần đây", "Số đánh giá gần đây"], [
    ["Máy duỗi tóc mini (Milantia)", "6%", "32%", "28"],
    ["Mi giả từ tính (LANKIZ)", "14%", "35%", "20"],
    ["Khung đỡ khẩu trang 3D (Voncasen)", "21%", "38%", "21"],
    ["Bộ gel đắp móng (opove)", "3%", "19%", "47"],
  ], [6, 3, 3, 2]),
  P("Khi chọn một sản phẩm, Portal hiển thị tỷ lệ đánh giá 1–2 sao theo từng khối 10 ngày, các chủ đề phàn nàn được nhắc tới và năm đánh giá tiêu cực gần nhất (Hình 8.2). Với máy duỗi tóc Milantia, tỷ lệ đánh giá 1–2 sao trong ba khối 10 ngày cuối lần lượt là 28,6%, 30,0% và 36,4%; các đánh giá gần nhất mô tả lỗi cụ thể như thiết bị không nóng khi cắm điện, dây nguồn không xoay được và công tắc dễ bị tắt ngoài ý muốn."),
  ...figure(8, "fig_radar_detail", "Chi tiết cảnh báo của một sản phẩm"),
  H2("8.3. Kiểm thử hồi cứu Radar"),
  P("Radar được thiết kế là công cụ giám sát: mục tiêu là đưa các sản phẩm có biến động bất thường, kèm bằng chứng cụ thể, tới người quản lý để xem xét. Để đánh giá thêm khả năng cảnh báo sớm, nhóm xây dựng chức năng kiểm thử hồi cứu ngay trên Portal. Radar được áp dụng tại sáu mốc trước mốc đang xét, mỗi mốc cách nhau 30 ngày. Một trường hợp sụt giảm được ghi nhận khi rating trung bình trong 30 ngày sau mốc thấp hơn ít nhất 0,5 sao so với 30 ngày trước mốc; chỉ các cặp sản phẩm–mốc có tối thiểu 20 đánh giá trong cửa sổ sau mốc được đưa vào đánh giá. Kết quả được so sánh với một quy tắc tham chiếu: cảnh báo khi rating đã giảm ít nhất 0,5 sao."),
  ...figure(8, "fig_radar_eval", "Kết quả kiểm thử hồi cứu tại mốc 23/03/2021"),
  P("Tại mốc 23/03/2021 có 66 cặp sản phẩm–mốc đủ dữ liệu, trong đó 7 trường hợp rating giảm từ 0,5 sao trở lên trong 30 ngày sau mốc. Bốn sản phẩm được Radar cảnh báo không thuộc nhóm này, và quy tắc tham chiếu theo rating cho kết quả tương tự. Do số trường hợp sụt giảm trong cửa sổ kiểm thử còn ít, các chỉ số Precision và Recall ở đây chưa mang ý nghĩa thống kê; việc mở rộng kiểm thử trên nhiều mốc thời gian được trình bày trong hướng phát triển (Mục 10.4). Ở vai trò giám sát, số liệu của các cảnh báo phản ánh đúng biến động của tỷ lệ đánh giá tiêu cực, được kiểm chứng bằng truy vấn SQL độc lập trong bộ kiểm thử tự động, và mỗi cảnh báo đi kèm bằng chứng cụ thể như trường hợp máy duỗi tóc Milantia ở Mục 8.2."),
  H2("8.4. Nhận diện khía cạnh phàn nàn"),
  P("Phân hệ Mô phỏng gắn mỗi đánh giá của một sản phẩm với năm khía cạnh phàn nàn bằng biểu thức chính quy trên văn bản tiếng Anh (Bảng 8.3). Việc gắn khía cạnh chỉ dựa vào nội dung văn bản và độc lập với số sao, nhằm tránh phụ thuộc vòng tròn khi khai phá luật kết hợp với vế phải là số sao."),
  ...table(8, "Các khía cạnh phàn nàn và ví dụ cụm từ nhận diện", ["Khía cạnh", "Ví dụ cụm từ tiếng Anh"], [
    ["Kích ứng da", "rash, break out, irritated, itchy, stinging, burned my skin"],
    ["Bao bì", "leak, broken bottle/pump/cap, pump stopped working, damaged packaging"],
    ["Mùi hương", "strong/awful/bad smell, smells terrible, stinks"],
    ["Độ thẩm thấu", "greasy, sticky, oily residue, doesn't absorb, sits on my skin"],
    ["Thành phần", "harsh ingredients, too much alcohol, changed the formula"],
  ], [3, 9]),
  H2("8.5. Khai phá luật kết hợp bằng Apriori"),
  P("Mỗi đánh giá được xem là một giao dịch gồm các khía cạnh được nhắc tới. Thuật toán Apriori do nhóm cài đặt tìm các tập gồm một và hai khía cạnh, với vế phải cố định là sự kiện đánh giá 1–2 sao. Một tập hai khía cạnh chỉ được xét khi cả hai tập con một khía cạnh của nó đều phổ biến, và chỉ các luật có ít nhất 3 đánh giá thỏa mãn đồng thời được giữ lại. Bảng 8.4 trình bày kết quả cho sản phẩm kem DMSO (mã B00J7QCNDU) với 920 đánh giá, gồm 746 tích cực, 62 trung tính và 112 tiêu cực."),
  ...table(8, "Luật kết hợp của sản phẩm B00J7QCNDU", ["Luật", "Số đánh giá thỏa mãn", "Support", "Confidence", "Lift"], [
    ["{Kích ứng da} ⇒ 1–2 sao", "11 / 34", "1,20%", "32,4%", "2,66"],
    ["{Mùi hương} ⇒ 1–2 sao", "4 / 13", "0,43%", "30,8%", "2,53"],
    ["{Độ thẩm thấu} ⇒ 1–2 sao", "3 / 11", "0,33%", "27,3%", "2,24"],
  ], [5, 3, 2, 2, 2]),
  P("Tỷ lệ đánh giá 1–2 sao chung của sản phẩm là 112/920, tức 12,2%. Trong 34 đánh giá nhắc tới kích ứng da có 11 đánh giá 1–2 sao, tương ứng confidence 32,4% và lift 2,66: khả năng một đánh giá bị chấm 1–2 sao khi có nhắc tới kích ứng da cao gấp 2,66 lần mức chung của sản phẩm. Không có luật nào gồm hai khía cạnh đạt ngưỡng 3 đánh giá, do các khía cạnh hiếm khi cùng xuất hiện trong một đánh giá."),
  ...figure(8, "fig_sim_rules", "Luật kết hợp và hệ số Logistic Regression trên Portal"),
  H2("8.6. Mô hình giải thích bằng Logistic Regression"),
  P("Để ước lượng mức liên hệ của từng khía cạnh khi các khía cạnh khác được giữ cố định, hệ thống huấn luyện một mô hình Logistic Regression trên riêng sản phẩm đang chọn, với đầu vào là các biến nhị phân biểu thị sự có mặt của từng khía cạnh và đầu ra là việc đánh giá có bị chấm 1–2 sao hay không. Hệ số log-odds thu được là 1,140 cho kích ứng da (tỷ số odds 3,13), 0,841 cho mùi hương (2,32) và 0,708 cho độ thẩm thấu (2,03). Thứ tự này trùng với thứ tự lift của các luật kết hợp ở Bảng 8.4. Mô hình chỉ được dùng để mô tả mối liên hệ trên một sản phẩm, không dùng để dự đoán."),
  H2("8.7. Mô phỏng kịch bản cải tiến"),
  P("Người dùng chọn khía cạnh cần khắc phục và đặt một tỷ lệ chuyển đổi giả định, tức tỷ lệ đánh giá 1–2 sao liên quan sẽ trở thành đánh giá 4–5 sao nếu vấn đề được giải quyết. Tỷ lệ tích cực mô phỏng được tính theo công thức sau, trong đó mỗi đánh giá chỉ được tính một lần dù khớp nhiều khía cạnh:"),
  P("Tỷ lệ tích cực mô phỏng = (số đánh giá tích cực hiện tại + tỷ lệ chuyển đổi × số đánh giá 1–2 sao liên quan) / tổng số đánh giá", { align: AlignmentType.CENTER, noIndent: true }),
  P("Với sản phẩm kem DMSO, kịch bản khắc phục vấn đề kích ứng da với tỷ lệ chuyển đổi 50% làm tỷ lệ tích cực tăng từ 81,1% lên 81,7%, tức 0,60 điểm phần trăm; mức tăng tối đa khi chuyển đổi toàn bộ là 1,20 điểm phần trăm (Hình 8.5). Mức tăng nhỏ do kích ứng da, mặc dù có lift cao, chỉ liên quan đến 11 trong số 112 đánh giá tiêu cực của sản phẩm; phần lớn các đánh giá tiêu cực còn lại thuộc những vấn đề nằm ngoài năm khía cạnh đang được nhận diện. Kết quả mô phỏng phụ thuộc hoàn toàn vào tỷ lệ chuyển đổi do người dùng đặt và mang tính kịch bản, không phải dự báo."),
  ...figure(8, "fig_sim_scenario", "Kịch bản khắc phục vấn đề kích ứng da với tỷ lệ chuyển đổi 50%"),
  H2("8.8. Điều kiện áp dụng"),
  ...bullets([
    "Khía cạnh phàn nàn được nhận diện bằng bộ từ khóa tiếng Anh, cho phép xử lý nhanh toàn bộ văn bản trong kho mà không cần dữ liệu gán nhãn; việc phân tích cấu trúc phủ định quanh từ khóa, chẳng hạn \"no irritation\", là nội dung mở rộng ở Mục 10.4.",
    "Luật kết hợp được khai phá riêng cho từng sản phẩm để phản ánh các vấn đề đặc thù của sản phẩm đó; với sản phẩm có ít đánh giá, luật mang tính gợi ý và được đọc cùng số đánh giá thỏa mãn hiển thị kèm theo.",
    "Radar phục vụ giám sát biến động; khả năng cảnh báo sớm được tiếp tục đánh giá khi mở rộng kiểm thử hồi cứu trên nhiều mốc thời gian.",
  ]),

  // ================================================================ CHƯƠNG 9
  H1("CHƯƠNG 9. PORTAL TỔNG HỢP"),
  H2("9.1. Mục đích"),
  P("Thay vì sử dụng riêng giao diện của Airflow, MinIO và một công cụ BI, nhóm xây dựng một Portal web thống nhất, với máy chủ viết bằng FastAPI và giao diện viết bằng HTML, JavaScript và Chart.js. Portal tập trung việc vận hành hệ thống và tra cứu kết quả vào một nơi."),
  H2("9.2. Các phân hệ"),
  ...table(9, "Các phân hệ của Portal", ["Phân hệ", "Chức năng chính"], [
    ["Tổng quan", "Sáu chỉ số chính, luồng dữ liệu kèm số liệu thực, lần chạy gần nhất, báo cáo chất lượng mới nhất"],
    ["Data Lake", "Dung lượng ba vùng; duyệt và xem trước đối tượng (jsonl.gz, Parquet kèm lược đồ, JSON); tải lên, tải về; sự kiện theo thời gian thực"],
    ["Pipeline", "Bật/tắt lịch, kích hoạt DAG, sơ đồ tác vụ theo trạng thái, thời lượng từng tác vụ, nhật ký và XCom"],
    ["Kho dữ liệu", "Lược đồ hình sao kèm số dòng, tám biểu đồ OLAP, danh sách sản phẩm tiêu biểu, ô truy vấn SQL chỉ đọc"],
    ["Khai phá dữ liệu", "So sánh ba mô hình, F1 theo lớp, ma trận nhầm lẫn, đặc trưng quyết định, loss của BiLSTM, đánh giá bị dự đoán sai"],
    ["Radar sản phẩm", "Cảnh báo sản phẩm theo mốc ngày, chi tiết xu hướng, chủ đề phàn nàn, kiểm thử hồi cứu"],
    ["Mô phỏng cải tiến", "Tìm sản phẩm, thống kê khía cạnh, luật kết hợp, hệ số Logistic Regression, kịch bản giả định"],
  ], [3, 10]),
  P("Mỗi biểu đồ có tùy chọn hiển thị số liệu dạng bảng. Portal hỗ trợ giao diện sáng và tối, hiển thị được trên thiết bị di động và sử dụng bảng màu phù hợp với người có rối loạn sắc giác."),
  H2("9.3. Cập nhật theo thời gian thực và tích hợp Airflow"),
  P("MinIO được cấu hình gửi thông báo mỗi khi một đối tượng được tạo hoặc xóa. Portal nhận các thông báo này và chuyển tiếp tới trình duyệt bằng Server-Sent Events, nhờ đó người dùng quan sát được dữ liệu được ghi vào Data Lake trong khi pipeline đang chạy. Đối với Airflow, Portal gọi REST API phiên bản 2 với xác thực bằng token để kích hoạt DAG, bật/tắt lịch, đọc trạng thái, nhật ký và XCom (Hình 9.1). Để tránh kích hoạt trùng, nút chạy DAG bị khóa khi đang có lần chạy hoạt động, và máy chủ từ chối yêu cầu trùng với mã HTTP 409."),
  ...figure(9, "fig_tasks", "Danh sách tác vụ của một lần chạy kèm thời lượng", 420),

  // ================================================================ CHƯƠNG 10
  H1("CHƯƠNG 10. ĐÁNH GIÁ VÀ HƯỚNG PHÁT TRIỂN"),
  H2("10.1. Mức độ đáp ứng yêu cầu đề tài"),
  P("Bảng 10.1 đối chiếu các yêu cầu trong đề cương với kết quả thực hiện. Toàn bộ yêu cầu đều được đáp ứng; ở hai nội dung là nguồn dữ liệu và mô hình học máy, kết quả vượt yêu cầu ban đầu, đồng thời đề tài bổ sung thêm phần điều phối, giao diện và khai phá ở mức sản phẩm."),
  ...table(10, "Đối chiếu yêu cầu đề cương và kết quả thực hiện", ["Yêu cầu trong đề cương", "Kết quả thực hiện", "Mức độ"], [
    ["Dữ liệu đa nguồn, đa cấu trúc", "Ba nguồn (hai nguồn Amazon và API Ngân hàng Thế giới); tách dữ liệu có cấu trúc và phi cấu trúc", "Vượt yêu cầu"],
    ["Data Lake lưu dữ liệu gốc", "MinIO tương thích S3, ba vùng raw/staging/curated, phân vùng theo ngày nạp", "Đạt"],
    ["Đọc tuần tự, không tràn bộ nhớ", "Truyền trực tiếp vào MinIO; đọc tệp gzip theo từng bản ghi", "Đạt"],
    ["Tích hợp theo parent_asin, làm sạch, xử lý ngôn ngữ", "Đầy đủ các bước; giữ từ phủ định; hai phiên bản văn bản", "Đạt"],
    ["Kho dữ liệu PostgreSQL theo lược đồ hình sao", "Một bảng sự kiện, ba bảng chiều, bảng văn bản và bảng nhật ký nạp", "Đạt"],
    ["Khai thác kho dữ liệu", "Truy vấn OLAP (roll-up, drill-down, slice, dice, CUBE), tám biểu đồ, ô truy vấn SQL", "Đạt"],
    ["Mô hình học máy làm mốc cơ sở", "Naive Bayes và Logistic Regression", "Vượt yêu cầu"],
    ["Mô hình học sâu LSTM", "BiLSTM với lớp Embedding, Macro-F1 0,7061", "Đạt"],
    ["Đánh giá bằng ma trận nhầm lẫn, Accuracy, Precision, Recall, F1", "Đầy đủ, bổ sung Macro-F1 làm độ đo chính", "Đạt"],
    ["Nội dung bổ sung", "Điều phối bằng Airflow, Portal bảy phân hệ, Radar, luật kết hợp Apriori, mô phỏng kịch bản", "Bổ sung"],
  ], [4, 6, 2]),
  H2("10.2. Đánh giá kết quả đạt được"),
  P("Về hạ tầng dữ liệu, hệ thống tự động hóa toàn bộ quy trình từ thu thập ba nguồn đến huấn luyện mô hình trong một DAG tám tác vụ, hoàn thành một lần chạy đầy đủ trong 588 giây, kể cả thời gian tải dữ liệu. Nhờ chiến lược nạp lại toàn bộ trong một giao dịch và hạt giống ngẫu nhiên cố định, các lần chạy lặp lại cho cùng một kết quả. Hệ thống được đóng gói bằng Docker Compose và có thể dựng lại trên máy khác bằng một lệnh."),
  P("Về kho dữ liệu, lược đồ hình sao với 691.806 dòng sự kiện đáp ứng tốt các truy vấn phân tích đa chiều. Các phép OLAP không chỉ mô tả dữ liệu mà còn làm rõ những hiện tượng khó nhận ra từ số liệu tổng hợp, chẳng hạn xu hướng giảm của rating theo quý năm 2021 và nghịch lý Simpson giữa nhóm đánh giá đã và chưa xác thực mua hàng."),
  P("Về khai phá dữ liệu, ba mô hình được so sánh trên cùng một tập kiểm thử 138.362 mẫu. BiLSTM đạt Macro-F1 0,7061 và Accuracy 0,8264, cao nhất trên mọi độ đo; Logistic Regression đạt Macro-F1 0,6735 với chi phí tính toán thấp và khả năng diễn giải qua hệ số. Việc giữ từ phủ định trong tiền xử lý được xác nhận qua các đặc trưng có trọng số lớn nhất. Điểm cảm xúc out-of-fold được ghi ngược vào kho, gắn kết phần khai phá với phần kho dữ liệu."),
  P("Ở mức sản phẩm, Radar và phân hệ Mô phỏng chuyển kết quả khai phá thành thông tin hỗ trợ ra quyết định: chỉ ra sản phẩm có biến động bất thường kèm bằng chứng, xác định khía cạnh gắn với đánh giá tiêu cực bằng luật kết hợp và ước lượng tác động của các kịch bản cải tiến. Hệ thống được kiểm thử bằng 54 ca kiểm thử tự động bao gồm API, đối chiếu số liệu bằng truy vấn độc lập và thao tác trên giao diện."),
  H2("10.3. Phạm vi và điều kiện áp dụng"),
  P("Kết quả của đề tài được đặt trong các điều kiện sau, xuất phát từ đặc điểm của bộ dữ liệu và các lựa chọn thiết kế phù hợp với quy mô đồ án:"),
  ...bullets([
    "Nhãn cảm xúc được suy ra từ số sao theo cách gán nhãn phổ biến trong các nghiên cứu về đánh giá sản phẩm, cho phép khai thác toàn bộ 691.806 đánh giá mà không cần gán nhãn thủ công.",
    "Lớp trung tính chỉ chiếm 8% dữ liệu và mang nội dung trung lập, là lớp khó trong mọi bài toán phân loại cảm xúc ba lớp; BiLSTM cho mức cải thiện rõ nhất ở lớp này, với F1 tăng từ 0,351 lên 0,406 so với Logistic Regression.",
    "Kho dữ liệu được nạp theo chiến lược nạp lại toàn bộ, phù hợp với bộ dữ liệu là ảnh chụp cố định năm 2023 và bảo đảm tính tái lập; với nguồn dữ liệu cập nhật liên tục, chiến lược nạp tăng dần sẽ thích hợp hơn.",
    "Phân tích theo giá áp dụng cho nhóm sản phẩm có thông tin giá trong siêu dữ liệu nguồn, tương ứng khoảng 26% đánh giá.",
    "Radar và phân hệ Mô phỏng là công cụ giám sát và hỗ trợ ra quyết định; kết quả được dùng để định hướng việc xem xét sản phẩm, kết hợp với đánh giá chuyên môn của người quản lý.",
    "Hệ thống được triển khai cục bộ cho một danh mục sản phẩm với khoảng 8 GB bộ nhớ cấp cho Docker; mô hình học sâu được huấn luyện trên GPU của Google Colab.",
  ]),
  H2("10.4. Hướng phát triển"),
  P("Trên nền tảng hiện có, hệ thống có thể được mở rộng theo các hướng trong Bảng 10.2."),
  ...table(10, "Hướng phát triển", ["Hướng mở rộng", "Nội dung"], [
    ["Nạp dữ liệu tăng dần", "Nạp bổ sung bằng INSERT … ON CONFLICT theo khóa tự nhiên và lưu mốc thời gian đã nạp; áp dụng SCD loại 2 cho dim_product với các cột valid_from, valid_to, is_current"],
    ["Tăng tốc truy vấn OLAP", "Xây dựng materialized view tổng hợp theo tháng và sản phẩm, làm mới sau mỗi lần nạp; tách chiều danh mục theo phân cấp để roll-up theo danh mục"],
    ["Nâng cao chất lượng phân loại", "Hiệu chỉnh ngưỡng quyết định cho từng lớp; thử nghiệm LinearSVC và các mô hình ngôn ngữ tiền huấn luyện như DistilBERT"],
    ["Nhận diện khía cạnh theo ngữ cảnh", "Xử lý cấu trúc phủ định quanh từ khóa; khai phá luật kết hợp trên toàn danh mục để mở rộng quy mô mẫu"],
    ["Mở rộng kiểm thử Radar", "Đánh giá trên nhiều mốc thời gian và nhiều ngưỡng cảnh báo để hiệu chỉnh tham số"],
    ["Kiểm soát chất lượng dữ liệu", "Bổ sung tác vụ kiểm tra tự động trước khi nạp; sử dụng bản mới nhất trong vùng raw khi nguồn tạm thời không truy cập được"],
    ["Vận hành", "Quy tắc vòng đời trên MinIO cho dữ liệu raw; giới hạn bộ nhớ theo từng container; cảnh báo tự động khi DAG thất bại; mở rộng sang các danh mục sản phẩm khác"],
  ], [3, 8]),

  // ================================================================ TÀI LIỆU
  H1("TÀI LIỆU THAM KHẢO"),
  ...[
    "Hou, Y., Li, J., He, Z., Yan, A., Chen, X., & McAuley, J. (2024). Bridging Language and Items for Retrieval and Recommendation. arXiv:2403.03952.",
    "World Bank. Official exchange rate (LCU per US$, period average) – PA.NUS.FCRF. World Development Indicators. https://data.worldbank.org/",
    "Kimball, R., & Ross, M. (2013). The Data Warehouse Toolkit: The Definitive Guide to Dimensional Modeling (3rd ed.). Wiley.",
    "Han, J., Kamber, M., & Pei, J. (2011). Data Mining: Concepts and Techniques (3rd ed.). Morgan Kaufmann.",
    "Agrawal, R., & Srikant, R. (1994). Fast Algorithms for Mining Association Rules. Proceedings of the 20th VLDB Conference, 487–499.",
    "Manning, C. D., Raghavan, P., & Schütze, H. (2008). Introduction to Information Retrieval. Cambridge University Press.",
    "Hochreiter, S., & Schmidhuber, J. (1997). Long Short-Term Memory. Neural Computation, 9(8), 1735–1780.",
    "Schuster, M., & Paliwal, K. K. (1997). Bidirectional Recurrent Neural Networks. IEEE Transactions on Signal Processing, 45(11), 2673–2681.",
    "Pedregosa, F. et al. (2011). Scikit-learn: Machine Learning in Python. Journal of Machine Learning Research, 12, 2825–2830.",
    "Bird, S., Klein, E., & Loper, E. (2009). Natural Language Processing with Python. O'Reilly Media.",
    "Apache Software Foundation. Apache Airflow Documentation. https://airflow.apache.org/docs/",
    "MinIO. MinIO Object Storage Documentation. https://min.io/docs/",
  ].map((t) => para(runs(t), { numbering: { reference: "refs", level: 0 }, spacing: { after: 80, line: 300 } })),

  // ================================================================ PHỤ LỤC
  H1("PHỤ LỤC"),
  H2("A. Hướng dẫn cài đặt và vận hành"),
  ...numbered([
    "Cài đặt Docker Desktop và cấp cho Docker khoảng 8 GB bộ nhớ. Trên Windows, đặt `memory=8GB` trong tệp `.wslconfig` rồi chạy lệnh `wsl --shutdown`.",
    "Tại thư mục dự án, chạy lệnh `docker compose up -d --build`; lần đầu mất khoảng 5–10 phút.",
    "Truy cập Portal tại địa chỉ http://localhost:8000. Ở lần khởi động đầu tiên, DAG tự động chạy trong khoảng 10 phút.",
    "Để chạy lại pipeline, mở phân hệ Pipeline và chọn chức năng chạy ngay.",
    "Để huấn luyện BiLSTM, tải tệp `sentiment_dataset.parquet` từ phân hệ Data Lake, chạy notebook `notebooks/train_lstm_colab.ipynb` trên Google Colab (GPU), sau đó tải tệp `metrics.json` lên `curated/models/lstm/`.",
    "Để dừng hệ thống nhưng vẫn giữ dữ liệu, chạy lệnh `docker compose stop`.",
  ]),
  H2("B. Cấu trúc mã nguồn"),
  ...code(`cuoiki/
├── docker-compose.yml, .env              # 4 dịch vụ và cấu hình
├── airflow/dags/amazon_reviews_pipeline.py   # DAG 8 tác vụ
├── pipeline/amz/
│   ├── config.py, lake.py                # cấu hình, thao tác MinIO
│   ├── extract.py, transform.py, load.py # ETL
│   └── mining.py                         # TF-IDF, NB, LR, điểm cảm xúc OOF
├── sql/dw_schema.sql                     # lược đồ hình sao
├── portal/
│   ├── app.py                            # máy chủ FastAPI
│   ├── radar.py, simulator.py            # Radar sản phẩm, Mô phỏng cải tiến
│   └── static/                           # giao diện HTML/JS/CSS
└── notebooks/train_lstm_colab.ipynb      # BiLSTM (TensorFlow)`),
  H2("C. Bảng phân công công việc"),
  ...table("C", "Phân công công việc", ["Thành viên", "Nhiệm vụ", "Mức độ hoàn thành"], [
    ["[Họ tên]", "[Nhiệm vụ]", "[%]"], ["[Họ tên]", "[Nhiệm vụ]", "[%]"], ["[Họ tên]", "[Nhiệm vụ]", "[%]"],
  ], [3, 6, 2]),
];

// ================================================================== DOCUMENT
const numConfigs = Array.from({ length: 12 }, (_, i) => ({
  reference: `num${i}`,
  levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 720, hanging: 360 } } } }],
}));
const PAGE = { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1701, right: 1134 } };
const doc = new Document({
  creator: "Nhóm đồ án", title: "Báo cáo đồ án – Data Pipeline đa nguồn và khai phá cảm xúc",
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: 26 } } },
    paragraphStyles: [
      { id: "HinhCaption", name: "Hinh Caption", basedOn: "Normal", quickFormat: true,
        run: { font: FONT, size: 22, italics: true } },
      { id: "BangCaption", name: "Bang Caption", basedOn: "Normal", quickFormat: true,
        run: { font: FONT, size: 22, italics: true } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 30, bold: true, color: "000000" },
        paragraph: { spacing: { before: 120, after: 240 }, alignment: AlignmentType.CENTER, outlineLevel: 0, keepNext: true } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 28, bold: true, color: "000000" },
        paragraph: { spacing: { before: 240, after: 120 }, outlineLevel: 1, keepNext: true } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 26, bold: true, italics: true, color: "000000" },
        paragraph: { spacing: { before: 160, after: 80 }, outlineLevel: 2, keepNext: true } },
    ],
  },
  numbering: {
    config: [
      { reference: "bullets", levels: [
        { level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } },
        { level: 1, format: LevelFormat.BULLET, text: "–", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1440, hanging: 360 } } } },
      ] },
      ...numConfigs,
      { reference: "refs", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "[%1]", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 560 } } } }] },
    ],
  },
  sections: [
    { properties: { page: PAGE }, children: cover },
    { properties: { page: { ...PAGE, pageNumbers: { start: 1 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 24 })] })] }) },
      children: body },
  ],
});

Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(OUT, buf); console.log("written", OUT, buf.length, "bytes"); });
