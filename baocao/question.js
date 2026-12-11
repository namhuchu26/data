// Dựng question.docx: trả lời 66 câu hỏi về dự án theo 8 giai đoạn.
// Chạy: NODE_PATH=<thư mục có node_modules/docx> node baocao/question.js question.docx
const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
  WidthType, BorderStyle, ShadingType, LevelFormat, Footer, PageNumber, TableOfContents,
} = require("docx");

const FONT = "Times New Roman";
const OUT = process.argv[2] || "question.docx";

// **đậm**, ~nghiêng~, `code`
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
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)], pageBreakBefore: true });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: runs(t) });

const border = { style: BorderStyle.SINGLE, size: 4, color: "A6A6A6" };
const borders = { top: border, bottom: border, left: border, right: border };
function table(head, rows, widths) {
  const total = 9360;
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

function render(blocks) {
  const out = [];
  for (const b of blocks) {
    if (typeof b === "string") out.push(P(b));
    else if (b.ul) b.ul.forEach((t) => out.push(B(t)));
    else if (b.table) out.push(...table(b.table.head, b.table.rows, b.table.w));
  }
  return out;
}

// ------------------------------------------------------------------ NỘI DUNG
const phases = [
  ["Giai đoạn 1. Xác định bài toán", [
    ["Dự án đang giải quyết vấn đề gì trong thực tế?", [
      "Trên các sàn thương mại điện tử, mỗi sản phẩm có hàng nghìn đánh giá (review) dạng văn bản. Người bán và nhà quản lý sàn không thể đọc hết để biết khách hàng đang hài lòng hay không hài lòng, và vì sao. Điểm số sao cũng không phản ánh đủ: có review 3★ nhưng nội dung chê, có review 5★ nhưng chỉ khen giao hàng.",
      "Dự án giải quyết hai vấn đề:",
      { ul: [
        "**Về dữ liệu:** dữ liệu review nằm rải rác ở nhiều nguồn, nhiều định dạng (file JSON Lines nén, API tỷ giá). Cần một **đường ống dữ liệu (data pipeline)** tự động thu thập, làm sạch, tích hợp và lưu vào kho dữ liệu để phân tích được.",
        "**Về phân tích:** cần **tự động nhận biết cảm xúc** (tiêu cực, trung tính, tích cực) từ nội dung review, để theo dõi mức độ hài lòng theo sản phẩm, thương hiệu, phân khúc giá và thời gian.",
      ] },
      "Dữ liệu thực nghiệm là danh mục **All_Beauty** (mỹ phẩm, làm đẹp) của bộ Amazon Reviews 2023.",
    ]],
    ["Mục tiêu cụ thể của dự án là gì?", [
      { ul: [
        "Xây dựng pipeline **đa nguồn** (3 nguồn: Amazon Reviews, Amazon Metadata, World Bank API) chạy tự động bằng **Apache Airflow**.",
        "Lưu dữ liệu theo 3 vùng trong **Data Lake MinIO**: raw (gốc), staging (đã làm sạch), curated (sẵn sàng cho học máy).",
        "Xây dựng **kho dữ liệu PostgreSQL theo lược đồ hình sao** để phân tích OLAP (roll-up, drill-down, slice, dice).",
        "Huấn luyện và so sánh **3 mô hình phân loại cảm xúc**: Naive Bayes, Logistic Regression (học máy) và BiLSTM (học sâu), lấy **Macro-F1** làm chỉ số chính.",
        "Tính **điểm cảm xúc** (−1 đến 1) cho từng review và ghi ngược vào kho.",
        "Xây dựng **Portal** (giao diện web 5 tab) để theo dõi Data Lake theo thời gian thực, điều khiển pipeline, xem dashboard kho và kết quả mô hình.",
      ] },
    ]],
    ["Dự án cần dự đoán kết quả, phân nhóm dữ liệu, tìm quy luật hay chỉ phân tích và thống kê dữ liệu?", [
      "Dự án làm hai việc:",
      { ul: [
        "**Dự đoán (chính):** dự đoán nhãn cảm xúc của một review từ nội dung văn bản.",
        "**Phân tích, thống kê (phụ):** dùng kho dữ liệu để thống kê rating, nhãn cảm xúc, điểm cảm xúc theo thời gian, thương hiệu, phân khúc giá, trạng thái xác thực mua hàng.",
      ] },
      "Dự án **không** làm phân nhóm (clustering) hay tìm luật kết hợp (association rules). Phần \"từ khóa quyết định\" (hệ số của Logistic Regression) chỉ là diễn giải mô hình, không phải khai phá luật.",
    ]],
    ["Đầu vào của bài toán là gì? Đầu ra mong muốn là gì?", [
      { table: { head: ["", "Mức hệ thống (pipeline)", "Mức mô hình (phân loại)"], w: [1.2, 3, 3], rows: [
        ["**Đầu vào**", "File review và metadata `.jsonl.gz` của Amazon; JSON tỷ giá từ World Bank API", "Nội dung văn bản review (`text`) đã tiền xử lý"],
        ["**Đầu ra**", "Kho dữ liệu hình sao; dataset ML; dashboard trên Portal", "Nhãn cảm xúc: `negative` / `neutral` / `positive`, kèm xác suất từng lớp và điểm cảm xúc = P(tích cực) − P(tiêu cực)"],
      ] } },
    ]],
    ["Ai sẽ sử dụng kết quả của dự án và kết quả đó có ý nghĩa gì?", [
      { ul: [
        "**Người bán, nhãn hàng:** biết sản phẩm nào bị chê nhiều, từ khóa tiêu cực nào hay xuất hiện (ví dụ ~not worth~, ~disappoint~) để cải thiện sản phẩm.",
        "**Nhà quản lý sàn:** theo dõi mức độ hài lòng theo thời gian, theo phân khúc giá; phát hiện review có rating không khớp nội dung.",
        "**Nhà phân tích dữ liệu:** có sẵn kho dữ liệu sạch và ô truy vấn SQL để tự phân tích.",
        "**Kỹ sư dữ liệu:** có pipeline tái lập được, chạy theo lịch, dễ mở rộng sang danh mục khác.",
      ] },
      "Ý nghĩa: biến hàng trăm nghìn review văn bản thành con số đo được (nhãn, điểm cảm xúc) và biểu đồ dễ đọc, giúp ra quyết định nhanh mà không cần đọc từng review.",
    ]],
    ["Đây là bài toán thuộc nhóm nào?", [
      "Bài toán chính là **Classification (phân loại) đa lớp** (3 lớp), cụ thể là **phân tích cảm xúc văn bản (sentiment analysis)**, một bài toán phân loại văn bản trong xử lý ngôn ngữ tự nhiên (NLP).",
      "Bên cạnh đó có phần **phân tích dữ liệu OLAP** trên kho dữ liệu (thống kê mô tả, tổng hợp nhiều chiều). Không có Regression, Clustering hay Association Rules.",
    ]],
  ]],

  ["Giai đoạn 2. Tìm hiểu nguồn và loại dữ liệu", [
    ["Dữ liệu của dự án được lấy từ đâu? Nêu nguồn cụ thể.", [
      { table: { head: ["#", "Nguồn", "Địa chỉ", "Kích thước"], w: [0.4, 2, 4.6, 1.6], rows: [
        ["1", "Amazon Reviews 2023 (McAuley Lab, UCSD), danh mục All_Beauty", "`mcauleylab.ucsd.edu/public_datasets/data/amazon_2023/raw/review_categories/All_Beauty.jsonl.gz`", "90,1 MB nén; 701.528 review"],
        ["2", "Amazon Item Metadata 2023, danh mục All_Beauty", "`.../raw/meta_categories/meta_All_Beauty.jsonl.gz`", "38,0 MB nén; 112.590 sản phẩm"],
        ["3", "World Bank Open Data API, chỉ số PA.NUS.FCRF (tỷ giá chính thức VND/USD, bình quân năm)", "`api.worldbank.org/v2/country/VNM/indicator/PA.NUS.FCRF?format=json&date=1995:2030&per_page=200`", "7,9 KB; các năm 1995–2024"],
      ] } },
    ]],
    ["Dữ liệu lấy từ database, file CSV, JSON, API, website hay nguồn nào khác?", [
      { ul: [
        "Nguồn 1 và 2: **file JSON Lines nén gzip** (`.jsonl.gz`, mỗi dòng là một đối tượng JSON), tải qua HTTP.",
        "Nguồn 3: **REST API** trả về **JSON**.",
        "Dự án không crawl website và không lấy từ database bên ngoài. PostgreSQL là nơi **lưu** dữ liệu sau xử lý, không phải nguồn.",
      ] },
    ]],
    ["Nếu dữ liệu lấy từ API, API nào được sử dụng và dữ liệu được lấy bằng cách nào?", [
      "API là **World Bank Indicators API v2**, chỉ số `PA.NUS.FCRF` (Official exchange rate, LCU per US$, period average) của Việt Nam (`VNM`). API công khai, không cần khóa.",
      "Cách lấy: task Airflow `extract.extract_fx` gọi `requests.get(...)` với tham số `format=json`, `date=1995:2030`, `per_page=200`. Phản hồi là mảng JSON gồm phần thông tin trang và danh sách bản ghi `{date, value, ...}`. Toàn bộ JSON gốc được ghi nguyên vào MinIO: `raw/worldbank/usd_vnd/ingest_date=YYYY-MM-DD/PA.NUS.FCRF_HHMMSS.json`. Bước transform mới lọc các năm có giá trị.",
      "Hai file Amazon cũng được lấy qua HTTP nhưng là tải file tĩnh: dữ liệu được **stream thẳng** từ HTTP vào MinIO (multipart upload) mà không ghi ra đĩa trung gian, tránh tràn bộ nhớ.",
    ]],
    ["Nếu dữ liệu lấy từ database, sử dụng hệ quản trị nào và lấy từ những bảng nào?", [
      "Dữ liệu **nguồn** không lấy từ database. Tuy nhiên ở bước khai phá, dữ liệu huấn luyện được **trích từ kho dữ liệu của chính dự án** (PostgreSQL 16, database `dwh`):",
      { ul: [
        "Bảng `fact_reviews` (lấy `review_key`, `rating`, `sentiment_label`) JOIN bảng `review_text` (lấy `text_clean`, `text_light`) theo khóa `review_key`.",
        "Kết quả được chia train/test rồi lưu thành `curated/ml/All_Beauty/sentiment_dataset.parquet` trong MinIO.",
      ] },
    ]],
    ["Nếu sử dụng CSV hoặc JSON, mỗi file chứa thông tin gì?", [
      { table: { head: ["File", "Mỗi dòng/bản ghi chứa"], w: [2.2, 5], rows: [
        ["`All_Beauty.jsonl.gz`", "Một review: `rating` (1–5), `title`, `text` (nội dung), `images`, `asin`, `parent_asin` (mã sản phẩm), `user_id`, `timestamp` (mili giây), `helpful_vote`, `verified_purchase`"],
        ["`meta_All_Beauty.jsonl.gz`", "Một sản phẩm: `main_category`, `title`, `average_rating`, `rating_number`, `features`, `description`, `price`, `images`, `videos`, `store`, `categories`, `details` (chứa `Brand`), `parent_asin`, `bought_together`"],
        ["`PA.NUS.FCRF_*.json`", "Danh sách theo năm: `date` (năm), `value` (số VND đổi 1 USD), kèm mã quốc gia và tên chỉ số"],
      ] } },
      "Ngoài ra, dự án tự sinh các file **Parquet** (dữ liệu đã làm sạch, dataset ML, dự đoán) và **JSON** (báo cáo chất lượng, `metrics.json` của từng mô hình).",
    ]],
    ["Dữ liệu thuộc loại có cấu trúc, bán cấu trúc hay phi cấu trúc? Vì sao?", [
      { ul: [
        "**Bán cấu trúc (semi-structured):** file JSON Lines và JSON từ API. Có tên trường nhưng không có lược đồ cố định: trường có thể thiếu, `details` là đối tượng lồng nhau với khóa thay đổi theo sản phẩm, `categories` là mảng, `price` lúc là số lúc là chuỗi hoặc null.",
        "**Phi cấu trúc (unstructured):** nội dung `text` và `title` của review là ngôn ngữ tự nhiên. Đây chính là phần mô hình cần khai thác.",
        "**Có cấu trúc (structured):** sau khi xử lý, dữ liệu thành bảng Parquet và các bảng quan hệ trong kho PostgreSQL với kiểu dữ liệu và khóa rõ ràng.",
      ] },
      "Như vậy dự án đi từ dữ liệu bán cấu trúc và phi cấu trúc đến dữ liệu có cấu trúc.",
    ]],
    ["Dữ liệu có bao nhiêu bản ghi và bao nhiêu thuộc tính?", [
      { table: { head: ["Dữ liệu", "Số bản ghi", "Số thuộc tính"], w: [3, 2, 2.5], rows: [
        ["Review gốc", "701.528", "10"],
        ["Metadata sản phẩm gốc", "112.590", "14 (một số lồng nhau)"],
        ["Tỷ giá World Bank", "30 năm có giá trị (1995–2024)", "2 trường dùng: năm, tỷ giá"],
        ["Review sau làm sạch (`fact_reviews`)", "691.806", "12 cột"],
        ["Sản phẩm trong kho (`dim_product`)", "112.385", "12 cột"],
        ["Người dùng (`dim_user`)", "629.831", "4 cột"],
        ["Ngày (`dim_time`)", "6.557", "9 cột"],
        ["Dataset ML", "691.806 (553.444 train / 138.362 test)", "6 cột"],
      ] } },
    ]],
    ["Mỗi bản ghi đại diện cho đối tượng hoặc sự kiện nào?", [
      { ul: [
        "Một bản ghi review = **một sự kiện**: một người dùng viết đánh giá cho một sản phẩm tại một thời điểm. Đây là hạt (grain) của bảng sự kiện `fact_reviews`.",
        "Một bản ghi metadata = **một sản phẩm** (theo `parent_asin`, gộp các biến thể màu và kích cỡ).",
        "Một bản ghi tỷ giá = **tỷ giá VND/USD bình quân của một năm**.",
      ] },
    ]],
    ["Ý nghĩa của từng thuộc tính quan trọng là gì? Thuộc tính nào là đầu vào, thuộc tính nào là nhãn?", [
      { table: { head: ["Thuộc tính", "Ý nghĩa", "Vai trò"], w: [2, 4, 1.8], rows: [
        ["`text`, `title`", "Nội dung và tiêu đề review", "**Đầu vào** của mô hình (dùng `text`)"],
        ["`rating`", "Số sao 1–5", "Dùng để **tạo nhãn**, không đưa vào mô hình"],
        ["`sentiment_label`", "Nhãn suy từ rating: 1–2★ tiêu cực, 3★ trung tính, 4–5★ tích cực", "**Nhãn cần dự đoán**"],
        ["`parent_asin`", "Mã sản phẩm, khóa nối review với metadata", "Khóa tích hợp"],
        ["`user_id`", "Mã người viết", "Chiều phân tích (Dim_User)"],
        ["`timestamp`", "Thời điểm viết (mili giây Unix)", "Chiều phân tích (Dim_Time)"],
        ["`helpful_vote`", "Số lượt thấy hữu ích", "Phân tích"],
        ["`verified_purchase`", "Đã xác thực mua hàng hay chưa", "Phân tích"],
        ["`price`, `store`, `details.Brand`, `categories`", "Giá (USD), cửa hàng, thương hiệu, cây danh mục", "Thuộc tính Dim_Product"],
        ["`value` (World Bank)", "Tỷ giá VND/USD theo năm", "Quy đổi giá sang VND, phân khúc giá"],
      ] } },
    ]],
    ["Dữ liệu có đủ lớn, đủ đa dạng và phù hợp với mục tiêu bài toán không?", [
      { ul: [
        "**Đủ lớn:** 691.806 review sạch, 553.444 mẫu huấn luyện. Lượng này đủ để BiLSTM vượt các mô hình TF-IDF. Toàn bộ Amazon Reviews 2023 có khoảng 571 triệu review, vượt khả năng máy cá nhân, nên chọn một danh mục.",
        "**Đa dạng:** review trải dài 2000-11-01 đến 2023-09-09, từ 629.831 người dùng, cho 112.385 sản phẩm của nhiều thương hiệu và phân khúc giá. Ba nguồn có định dạng khác nhau (JSON Lines, JSON qua API).",
        "**Phù hợp:** có sẵn văn bản và số sao, nên tạo được nhãn cảm xúc mà không cần gán nhãn tay.",
        "**Điểm chưa tốt:** nhãn **mất cân bằng** (71,3% tích cực, 20,7% tiêu cực, chỉ 8,0% trung tính); **84,28% sản phẩm thiếu giá**; gần như mỗi người dùng chỉ có 1 review; chỉ một danh mục, văn bản tiếng Anh.",
      ] },
    ]],
  ]],

  ["Giai đoạn 3. Tiền xử lý dữ liệu", [
    ["Dữ liệu ban đầu có những vấn đề gì?", [
      "Báo cáo chất lượng tự động của lần chạy 100% (2026-10-25) ghi nhận:",
      { table: { head: ["Vấn đề", "Mức độ thực tế"], w: [3.5, 4], rows: [
        ["Trùng lặp (cùng người, cùng sản phẩm, cùng thời điểm)", "**7.276 review**"],
        ["Văn bản rỗng sau khi làm sạch (chỉ có ký hiệu, emoji, stopword)", "**2.446 review**"],
        ["Thiếu rating/text/mã sản phẩm/người dùng/thời gian", "0"],
        ["Rating ngoài khoảng 1–5", "0"],
        ["Sản phẩm thiếu giá", "**84,28%**"],
        ["Sản phẩm không rõ thương hiệu", "9,94%"],
        ["Review không có metadata sản phẩm", "0"],
      ] } },
      "Các vấn đề về định dạng:",
      { ul: [
        "`timestamp` là số mili giây Unix, chưa phải ngày giờ.",
        "`price` có lúc là số, lúc là chuỗi (ví dụ \"$12.99\"), lúc là null.",
        "`brand` không phải trường cấp 1 mà nằm trong `details.Brand` hoặc phải lấy từ `store`.",
        "`categories` là mảng.",
        "Văn bản chứa thẻ HTML (`<br />`), URL, ký tự mã hóa HTML (`&amp;`), chữ hoa lẫn thường, dạng viết tắt (~don't~).",
        "`helpful_vote` và `verified_purchase` có thể null.",
      ] },
    ]],
    ["Dự án đã làm sạch dữ liệu bằng những phương pháp cụ thể nào?", [
      "Bước `transform` (file `pipeline/amz/transform.py`) làm theo thứ tự:",
      { ul: [
        "**Làm sạch cấu trúc:** bỏ dòng thiếu trường bắt buộc; chỉ giữ rating 1–5; bỏ trùng; đổi `timestamp` sang datetime; điền giá trị mặc định cho `helpful_vote`, `verified_purchase`, `title`.",
        "**Làm sạch văn bản (NLP)**, tạo 2 phiên bản:",
        "`text_light` (cho BiLSTM): giải mã HTML, bỏ thẻ HTML và URL, chuyển chữ thường, đổi ~n't~ thành ~ not~, bỏ ký tự không phải chữ cái, gộp khoảng trắng. Giữ nguyên thứ tự và gần như mọi từ.",
        "`text_clean` (cho TF-IDF): từ `text_light`, bỏ stopword tiếng Anh **nhưng giữ các từ phủ định** (not, no, never, nor, none, nothing, nobody, neither, nowhere, cannot, without), bỏ từ 1 ký tự, đưa từ về dạng gốc bằng **WordNet Lemmatizer** của NLTK.",
        "Bỏ review có `text_clean` rỗng.",
        "**Chuẩn hóa metadata:** lấy thương hiệu theo thứ tự `details.Brand` → `store` → \"Unknown\"; nối `categories` bằng \" > \"; tách số từ chuỗi giá.",
        "**Tích hợp nguồn 3:** `price_vnd = price_usd × tỷ giá năm 2023` (làm tròn đến trăm đồng), rồi chia **phân khúc giá**.",
        "**Tích hợp nguồn 1 và 2:** review LEFT JOIN metadata theo `parent_asin`.",
      ] },
    ]],
    ["Các giá trị bị thiếu được xử lý ra sao?", [
      { table: { head: ["Trường thiếu", "Cách xử lý", "Lý do"], w: [2.2, 2.6, 3.2], rows: [
        ["`rating`, `text`, `parent_asin`, `user_id`, `timestamp`", "**Xóa bản ghi**", "Thiếu thì không tạo được nhãn, đầu vào hoặc khóa; không có cách điền hợp lý"],
        ["`helpful_vote`", "Điền **0**", "Không có lượt bình chọn nghĩa là 0"],
        ["`verified_purchase`", "Điền **False**", "Không có xác nhận thì coi là chưa xác thực"],
        ["`title` của review", "Điền chuỗi rỗng", "Không dùng làm đầu vào mô hình"],
        ["Thương hiệu", "Lấy `store`, nếu vẫn thiếu thì \"Unknown\"", "Tận dụng trường gần nghĩa"],
        ["`price`", "**Giữ null**, phân khúc \"Không rõ\"", "Không điền trung bình hay trung vị vì 84% thiếu: điền sẽ tạo ra giá giả, làm sai phân tích"],
        ["Sản phẩm không có metadata", "Thêm dòng \"Unknown\" vào Dim_Product", "Giữ được review và khóa ngoại hợp lệ (thực tế: 0 sản phẩm)"],
      ] } },
      "Dự án không dùng điền trung bình, trung vị hay giá trị phổ biến, vì các trường bị thiếu đều không phù hợp với cách đó.",
    ]],
    ["Dữ liệu trùng lặp được phát hiện và loại bỏ bằng cách nào?", [
      "Hai review được coi là trùng khi có **cùng `user_id`, cùng `parent_asin` và cùng `timestamp`**, tức cùng một người, cùng sản phẩm, cùng thời điểm. Dùng `pandas.drop_duplicates(subset=[\"user_id\", \"parent_asin\", \"timestamp\"])`, giữ bản đầu tiên. Kết quả: loại **7.276** review trùng.",
      "Không so trùng theo nội dung `text`, vì nhiều người khác nhau có thể viết cùng một câu ngắn (ví dụ ~Great product~). Đó là review hợp lệ.",
      "Metadata bỏ trùng theo `parent_asin`. Trong kho, `dim_product.parent_asin` và `dim_user.user_id` có ràng buộc UNIQUE.",
    ]],
    ["Những thuộc tính không cần thiết được loại bỏ dựa trên tiêu chí nào?", [
      "Tiêu chí: thuộc tính **không phục vụ bài toán phân loại cảm xúc hoặc phân tích OLAP**, hoặc **quá nặng mà không có giá trị phân tích**.",
      { ul: [
        "Bỏ `images`, `videos`: là đường dẫn ảnh/video, dự án không xử lý ảnh.",
        "Bỏ `asin` (mã biến thể): dùng `parent_asin` để gộp các biến thể về một sản phẩm.",
        "Bỏ `features`, `description`, `bought_together`: mô tả của người bán, không phải ý kiến khách hàng; `bought_together` gần như rỗng.",
        "`details` chỉ lấy `Brand`.",
      ] },
      "`rating` được giữ trong kho nhưng **không** làm đặc trưng đầu vào, vì nhãn được suy ra từ rating. Đưa vào sẽ gây rò rỉ nhãn.",
    ]],
    ["Dữ liệu dạng chữ hoặc dữ liệu phân loại được chuyển đổi thành số như thế nào?", [
      { ul: [
        "**Văn bản cho học máy:** **TF-IDF** trên `text_clean`, unigram và bigram (`ngram_range=(1,2)`), từ xuất hiện ít nhất 3 lần (`min_df=3`), tối đa 50.000 đặc trưng, `sublinear_tf=True`. Mỗi review thành một vector thưa 50.000 chiều. Bigram giúp giữ cụm như ~not good~, ~not worth~.",
        "**Văn bản cho BiLSTM:** `TextVectorization` của Keras biến `text_light` thành dãy số nguyên (chỉ số của từ trong từ điển 30.000 từ, dài tối đa 150). Lớp `Embedding` biến mỗi chỉ số thành vector 128 chiều, học trong quá trình huấn luyện.",
        "**Nhãn:** giữ dạng chuỗi `negative/neutral/positive`; scikit-learn tự mã hóa thành số. Trong BiLSTM, nhãn được ánh xạ thành 0, 1, 2.",
        "**Thuộc tính phân loại trong kho** (thương hiệu, phân khúc giá, tháng, quý…) giữ dạng chữ trong bảng chiều để phân tích OLAP, không cần chuyển thành số vì không đưa vào mô hình.",
      ] },
    ]],
    ["Có cần chuẩn hóa dữ liệu không? Min-Max Scaling hay Standardization?", [
      "Dự án **không dùng Min-Max Scaling hay Standardization**, vì đầu vào mô hình chỉ là văn bản, không có thuộc tính số dạng liên tục.",
      "Tuy vậy, có những bước \"chuẩn hóa\" phù hợp với văn bản:",
      { ul: [
        "TF-IDF của scikit-learn mặc định **chuẩn hóa L2** từng vector review (độ dài vector = 1), để review dài và review ngắn so sánh được với nhau.",
        "`sublinear_tf=True` dùng 1 + log(tf) thay cho tần suất thô, giảm ảnh hưởng của từ lặp lại nhiều lần.",
        "Chuẩn hóa văn bản: chữ thường, lemmatize (đưa ~loved~, ~loving~ về ~love~).",
        "Chuẩn hóa đơn vị: giá USD quy đổi sang VND; `timestamp` mili giây sang ngày.",
      ] },
      "Naive Bayes đa thức cần đặc trưng không âm, nên Standardization (tạo giá trị âm) không dùng được với nó.",
    ]],
    ["Có cần xử lý dữ liệu ngoại lệ (outliers) không? Xác định bằng phương pháp nào?", [
      "Dự án xử lý ngoại lệ ở mức cần thiết, không dùng IQR hay Z-score vì không có đặc trưng số đưa vào mô hình:",
      { ul: [
        "**Giá trị không hợp lệ:** kiểm tra miền giá trị, chỉ giữ rating trong khoảng 1–5 (thực tế không có dòng nào sai).",
        "**Văn bản bất thường:** review rỗng sau làm sạch (chỉ có ký hiệu hoặc emoji) bị loại (2.446 dòng).",
        "**Review quá dài:** BiLSTM cắt về 150 từ đầu, TF-IDF dùng `sublinear_tf` và chuẩn hóa L2, nên review rất dài không lấn át.",
        "**Giá rất cao hoặc rất thấp:** không xóa, vì đó là giá thật. Giá được **chia khoảng** thành phân khúc (< 200K, 200K–500K, 500K–1 triệu, 1–2 triệu, > 2 triệu, Không rõ), nên phân tích theo phân khúc không bị giá cực đoan làm lệch.",
      ] },
      "Mất cân bằng nhãn (lớp trung tính chỉ 8%) không phải ngoại lệ, mà được xử lý ở bước mô hình (xem câu 59).",
    ]],
    ["Sau tiền xử lý, dữ liệu thay đổi như thế nào so với ban đầu?", [
      { table: { head: ["", "Trước", "Sau"], w: [2.2, 2.8, 3], rows: [
        ["Số review", "701.528", "**691.806** (bỏ 7.276 trùng, 2.446 rỗng; giảm 1,39%)"],
        ["Sản phẩm", "112.590", "112.385 (chỉ giữ sản phẩm có review)"],
        ["Định dạng", "JSON Lines nén, bán cấu trúc", "Parquet và bảng quan hệ có kiểu dữ liệu"],
        ["Văn bản", "Có HTML, URL, chữ hoa, viết tắt", "2 bản: `text_light`, `text_clean`"],
        ["Thời gian", "Số mili giây", "Ngày giờ + bảng chiều thời gian"],
        ["Giá", "USD, lẫn chuỗi và null", "USD, VND, phân khúc giá"],
        ["Thương hiệu", "Lồng trong `details`", "Cột `brand` riêng"],
        ["Cột mới", "–", "`sentiment_label`, `text_length`, `word_count`, `price_vnd`, `price_segment`, `usd_vnd_rate`"],
      ] } },
      "Ví dụ một câu: ~\"I don't love it &amp; would not buy again<br />\"~ → `text_light`: ~i do not love it would not buy again~ → `text_clean`: ~not love not buy~ (bỏ stopword nhưng giữ ~not~).",
    ]],
    ["Làm thế nào để kiểm tra dữ liệu sau xử lý vẫn chính xác và không làm mất thông tin quan trọng?", [
      { ul: [
        "**Báo cáo chất lượng tự động** mỗi lần chạy (`staging/_reports/quality_*.json`): số dòng đọc vào, số dòng bị loại theo từng lý do, tỷ lệ thiếu giá và thương hiệu, phân bố nhãn, khoảng thời gian. Có thể đối chiếu: 701.528 − 7.276 − 2.446 = 691.806.",
        "**Nhật ký nạp kho** `etl_load_log`: số dòng từng bảng mỗi lần nạp, đối chiếu với số dòng trong staging.",
        "**Ràng buộc trong kho:** khóa chính, khóa ngoại, UNIQUE. Nếu dữ liệu sai thì lệnh COPY báo lỗi.",
        "**Giữ văn bản gốc** (`review_text.text_raw`) cạnh bản đã làm sạch để so sánh khi cần.",
        "**Giữ từ phủ định:** hệ số Logistic Regression cho thấy các cụm quan trọng nhất đều chứa ~not~ (~not recommend~, ~not worth~, ~not disappoint~). Đây là bằng chứng bước làm sạch không làm mất thông tin then chốt.",
        "**Tái lập:** cùng hạt giống ngẫu nhiên 42, chạy lại DAG cho cùng số liệu.",
        "**Kiểm tra mẫu:** đối chiếu thủ công một số review với dữ liệu gốc trên Portal (xem trước file trong Data Lake).",
      ] },
    ]],
  ]],

  ["Giai đoạn 4. Xây dựng và lưu trữ dữ liệu", [
    ["Dự án sử dụng database thông thường hay có xây dựng Data Warehouse?", [
      "Dự án **xây dựng Data Warehouse** trên PostgreSQL 16 (database `dwh`), tổ chức theo **lược đồ hình sao**, tách biệt với database `airflow` (lưu metadata của Airflow). Ngoài kho, dự án có **Data Lake MinIO** lưu file theo 3 vùng.",
    ]],
    ["Tại sao chọn hệ quản trị cơ sở dữ liệu hoặc công nghệ lưu trữ đó?", [
      { table: { head: ["Công nghệ", "Lý do chọn"], w: [1.8, 6], rows: [
        ["**PostgreSQL 16**", "Mã nguồn mở, miễn phí; hỗ trợ SQL đầy đủ (CTE, hàm cửa sổ, GROUPING) cho OLAP; lệnh `COPY` nạp nhanh hàng trăm nghìn dòng; chạy bằng Docker; dùng chung cho Airflow."],
        ["**MinIO**", "Tương thích API Amazon S3 nhưng chạy trên máy (đề cương gốc định dùng S3/Google Cloud Storage, cần tài khoản đám mây); có giao diện quản trị; hỗ trợ thông báo sự kiện để Portal hiển thị thời gian thực. Image chính thức đã bị gỡ khỏi Docker Hub nên dùng bản fork cộng đồng `pgsty/minio`."],
        ["**Parquet**", "Định dạng cột, nén tốt (review sạch 212,8 MB), giữ kiểu dữ liệu, đọc nhanh bằng pandas/pyarrow."],
      ] } },
    ]],
    ["Dữ liệu được tổ chức thành những bảng, file hoặc khu vực lưu trữ nào?", [
      "**Data Lake MinIO**, mỗi vùng là một bucket:",
      { table: { head: ["Vùng", "Nội dung"], w: [1.4, 6.4], rows: [
        ["`raw`", "File gốc giữ nguyên, phân vùng theo ngày nạp: review (90,1 MB), metadata (38,0 MB), JSON tỷ giá (7,9 KB)"],
        ["`staging`", "Parquet đã làm sạch: `reviews_clean.parquet` (212,8 MB), `products_clean.parquet` (10,4 MB), `fx_usd_vnd.parquet`; báo cáo chất lượng"],
        ["`curated`", "`sentiment_dataset.parquet` (có cột train/test, 104,8 MB), `predictions_oof.parquet`, `metrics.json` của 3 mô hình"],
      ] } },
      "**Kho PostgreSQL** (`dwh`): `fact_reviews`, `dim_product`, `dim_user`, `dim_time`, `review_text`, `etl_load_log`.",
    ]],
    ["Nếu có nhiều bảng, chúng liên kết với nhau bằng khóa nào?", [
      { ul: [
        "`fact_reviews.product_key` → `dim_product.product_key`",
        "`fact_reviews.user_key` → `dim_user.user_key`",
        "`fact_reviews.time_key` → `dim_time.time_key` (dạng số `yyyymmdd`, ví dụ 20210315)",
        "`review_text.review_key` → `fact_reviews.review_key` (quan hệ 1–1)",
      ] },
      "Các khóa là **khóa thay thế (surrogate key)** dạng số nguyên do pipeline sinh ra. Khóa tự nhiên (`parent_asin`, `user_id`) được giữ trong bảng chiều với ràng buộc UNIQUE.",
    ]],
    ["Dự án có sử dụng mô hình Star Schema hoặc Snowflake Schema không?", [
      "Dự án dùng **Star Schema (lược đồ hình sao)**: một bảng sự kiện ở giữa nối trực tiếp với 3 bảng chiều, các bảng chiều không chuẩn hóa thêm. Ví dụ thương hiệu, danh mục, phân khúc giá nằm ngay trong `dim_product` chứ không tách bảng riêng như Snowflake.",
      "Lý do: truy vấn chỉ cần một lần JOIN từ fact sang mỗi chiều, đơn giản và nhanh cho OLAP; số chiều ít nên không cần Snowflake.",
      "Bảng `review_text` tách riêng văn bản dài khỏi fact để bảng sự kiện gọn, truy vấn tổng hợp nhanh.",
    ]],
    ["Đâu là Fact Table, đâu là Dimension Table và mỗi bảng lưu thông tin gì?", [
      { table: { head: ["Bảng", "Loại", "Thông tin", "Số dòng"], w: [1.7, 1.2, 4.2, 1.2], rows: [
        ["`fact_reviews`", "Fact", "Mỗi review một dòng. Độ đo: `rating`, `helpful_vote`, `text_length`, `word_count`, `sentiment_score`; thuộc tính: `sentiment_label`, `sentiment_pred`, `verified_purchase`; 3 khóa ngoại", "691.806"],
        ["`dim_product`", "Dimension", "`parent_asin`, tên, thương hiệu, cửa hàng, danh mục chính, cây danh mục, giá USD, giá VND, phân khúc giá, rating trung bình và số lượt đánh giá trên Amazon", "112.385"],
        ["`dim_user`", "Dimension", "`user_id`, số review, ngày review đầu tiên", "629.831"],
        ["`dim_time`", "Dimension", "Ngày, thứ, tháng, quý, năm, năm-tháng, **tỷ giá USD/VND của năm** (từ World Bank)", "6.557"],
        ["`review_text`", "Bảng phụ (1–1 với fact)", "Tiêu đề, văn bản gốc, `text_clean`, `text_light`", "691.806"],
        ["`etl_load_log`", "Bảng nhật ký", "Mã lần chạy, thời điểm nạp, số dòng từng bảng", "1 dòng/lần nạp"],
      ] } },
    ]],
    ["Dự án có quy trình ETL hoặc ELT không? Mô tả cụ thể từng bước.", [
      "Dự án dùng **ETL**, kết hợp lưu file gốc vào Data Lake trước khi biến đổi. Toàn bộ là một DAG Airflow gồm 8 task:",
      { table: { head: ["Bước", "Task", "Việc làm cụ thể", "Thời gian (100%)"], w: [1.1, 2, 4, 1.2], rows: [
        ["**Extract**", "`extract_reviews`, `extract_metadata`, `extract_fx` (song song)", "Stream 2 file `.jsonl.gz` từ HTTP thẳng vào `raw`; gọi World Bank API, lưu JSON vào `raw`. Bỏ qua tải lại nếu trong ngày đã có file cùng dung lượng.", "6–7 s mỗi task (file đã có)"],
        ["**Transform**", "`transform`", "Đọc gz tuần tự từ `raw`, làm sạch, NLP, tích hợp 3 nguồn, quy đổi giá, ghi Parquet vào `staging` kèm báo cáo chất lượng.", "42,1 s"],
        ["**Load**", "`load_warehouse`", "Tạo lược đồ nếu chưa có; TRUNCATE; sinh khóa thay thế; `COPY` vào 5 bảng; ghi `etl_load_log`.", "53,0 s"],
        ["Khai phá", "`build_dataset`", "Trích dữ liệu từ kho, chia 80/20 phân tầng → `curated`", "7,6 s"],
        ["", "`train_baselines`", "TF-IDF + Naive Bayes, Logistic Regression → `metrics.json`", "269,1 s"],
        ["", "`score_reviews`", "Điểm cảm xúc out-of-fold 5-fold, ghi ngược vào `fact_reviews`", "482,4 s"],
      ] } },
      "Tổng khoảng 10 phút cho toàn bộ dữ liệu (không tính thời gian tải). BiLSTM huấn luyện riêng trên Google Colab, kết quả đưa về `curated/models/lstm/`.",
    ]],
    ["Dữ liệu được cập nhật thủ công, chạy bằng script, lập lịch hay đồng bộ tự động?", [
      { ul: [
        "**Lập lịch tự động:** DAG chạy `@daily` lúc 00:00 UTC (07:00 giờ Việt Nam), và tự chạy một lần khi hệ thống khởi động.",
        "**Kích hoạt thủ công:** nút ▶ \"Chạy ngay\" trên Portal hoặc Airflow UI. Portal chặn bấm trùng khi DAG đang chạy (trả lỗi HTTP 409).",
        "**Bật/tắt lịch** bằng công tắc trên Portal.",
        "Mỗi task tự thử lại 1 lần sau 1 phút nếu lỗi. Nạp kho kiểu **full refresh** (xóa rồi nạp lại), nên chạy lại bao nhiêu lần cũng cho cùng kết quả.",
        "Riêng BiLSTM chạy thủ công trên Colab, rồi tải `metrics.json` lên Data Lake qua Portal.",
      ] },
    ]],
    ["Dự án có sử dụng Data Lake, Data Lakehouse hoặc CDC không? Chúng giải quyết vấn đề gì?", [
      "Dự án **có Data Lake** (MinIO, 3 vùng raw/staging/curated). Data Lake giải quyết:",
      { ul: [
        "**Lưu dữ liệu gốc bất biến:** nếu code làm sạch có lỗi, chỉ cần chạy lại transform từ `raw` mà không phải tải lại từ nguồn.",
        "**Lưu được mọi định dạng:** JSON Lines nén, JSON, Parquet, file kết quả mô hình.",
        "**Tách lớp xử lý:** mỗi vùng ứng với một mức chất lượng, dễ truy vết.",
        "**Trao đổi với môi trường ngoài:** dataset trong `curated` được tải lên Colab để huấn luyện BiLSTM, kết quả được đưa ngược lại.",
        "**Theo dõi thời gian thực:** MinIO gửi sự kiện mỗi khi có file mới, Portal hiển thị ngay.",
      ] },
      "Dự án **không** dùng Data Lakehouse (Delta Lake, Iceberg) và **không** dùng CDC, vì nguồn là file tĩnh và API công khai, không phải database nguồn có thay đổi liên tục. Kho đang nạp kiểu full refresh; nạp tăng dần là hướng phát triển.",
    ]],
  ]],

  ["Giai đoạn 5. Khám phá và phân tích dữ liệu", [
    ["Trước khi xây dựng mô hình, dự án đã thống kê và khám phá dữ liệu bằng cách nào?", [
      { ul: [
        "**Báo cáo chất lượng** sinh tự động ở bước transform: số dòng, số dòng bị loại, tỷ lệ thiếu, phân bố nhãn, khoảng thời gian.",
        "**Truy vấn OLAP bằng SQL** trên kho: roll-up (ngày → tháng → năm), drill-down, slice (một năm), dice (phân khúc giá × nhãn). Portal có ô SQL chỉ đọc với 6 truy vấn mẫu.",
        "**Dashboard kho dữ liệu** trên Portal: 8 biểu đồ, bảng top sản phẩm, so sánh review đã và chưa xác thực.",
        "**Xem trước dữ liệu** trong Data Lake (JSON, Parquet kèm schema) trên Portal.",
      ] },
    ]],
    ["Những thuộc tính nào có mối quan hệ đáng chú ý với nhau?", [
      { ul: [
        "**Xác thực mua hàng và rating:** review đã xác thực có rating trung bình **3,95** (626.122 review), thấp hơn review chưa xác thực **4,08** (65.684 review). Review chưa xác thực có xu hướng khen nhiều hơn.",
        "**Phân khúc giá và rating:** <200K: 3,96; 200–500K: 4,12; 500K–1 triệu: 4,17; **1–2 triệu: 4,24 (cao nhất)**; >2 triệu: 4,08; Không rõ giá: 3,91. Sản phẩm rẻ được đánh giá thấp hơn.",
        "**Nội dung văn bản và nhãn:** các cụm có ~not~ mang tính quyết định (~not recommend~, ~not worth~ cho tiêu cực; ~not disappoint~ cho tích cực).",
        "**Điểm cảm xúc và nhãn thật:** histogram cho thấy review tích cực tập trung gần +1, tiêu cực gần −1, trung tính trải dài ở giữa. Đây là lý do lớp trung tính khó phân loại.",
      ] },
    ]],
    ["Dự án sử dụng biểu đồ nào để hiểu dữ liệu và tại sao chọn biểu đồ đó?", [
      { table: { head: ["Biểu đồ", "Loại", "Lý do chọn"], w: [2.8, 1.6, 3.6], rows: [
        ["Số review theo tháng", "Đường", "Thấy xu hướng theo thời gian"],
        ["Rating trung bình theo tháng", "Đường", "Theo dõi mức hài lòng theo thời gian"],
        ["Phân bố số sao", "Cột", "So sánh số lượng giữa 5 mức, thấy mất cân bằng"],
        ["Nhãn cảm xúc theo năm", "Cột chồng", "Thấy tỷ lệ 3 nhãn thay đổi theo năm"],
        ["Top thương hiệu", "Cột ngang", "Tên thương hiệu dài, cột ngang dễ đọc"],
        ["Rating theo phân khúc giá", "Cột", "So sánh giữa các nhóm rời rạc"],
        ["Review theo thứ trong tuần", "Cột", "So sánh 7 nhóm"],
        ["Tỷ giá USD/VND theo năm", "Đường", "Chuỗi thời gian từ nguồn 3"],
        ["Histogram điểm cảm xúc theo nhãn thật", "Histogram", "Xem phân phối của biến liên tục và mức tách biệt giữa các lớp"],
        ["Ma trận nhầm lẫn", "Bản đồ nhiệt", "Thấy mô hình nhầm lớp nào sang lớp nào"],
      ] } },
      "Mọi biểu đồ có nút \"Bảng\" để xem số liệu. Bảng màu đã kiểm tra với người mù màu; không dùng biểu đồ hai trục y để tránh hiểu nhầm.",
    ]],
    ["Có phát hiện xu hướng, sự khác biệt hoặc quy luật nào từ dữ liệu ban đầu không?", [
      { ul: [
        "**Mất cân bằng mạnh:** 5★ chiếm 414.655 review (60%); tích cực 71,3%, tiêu cực 20,7%, trung tính chỉ 8,0%.",
        "**Xu hướng thời gian:** số review tăng mạnh những năm gần đây, **đỉnh vào tháng 3/2021 (13.885 review)**.",
        "**Rating trung bình toàn bộ 3,96**; điểm cảm xúc trung bình 0,380; 90,51% review đã xác thực mua hàng.",
        "**Review chưa xác thực khen nhiều hơn** (4,08 so với 3,95).",
        "**Sản phẩm giá 1–2 triệu đồng được đánh giá cao nhất**, sản phẩm dưới 200K thấp hơn.",
        "**Thương hiệu nhiều review nhất:** PHILIPS (2.938), Segbeauty (2.761), SALUX (2.167).",
        "**Gần như mỗi người chỉ viết 1 review** (629.831 người / 691.806 review), nên không phù hợp để phân tích hành vi người dùng.",
      ] },
    ]],
    ["Kết quả khám phá dữ liệu có ảnh hưởng đến việc lựa chọn thuật toán không?", [
      "Có, ảnh hưởng trực tiếp:",
      { ul: [
        "**Mất cân bằng nhãn** → dùng `class_weight=\"balanced\"` (Logistic Regression, BiLSTM), `fit_prior=False` (Naive Bayes); chia tập có `stratify`; chọn **Macro-F1** thay vì Accuracy làm chỉ số chính.",
        "**Từ phủ định mang tính quyết định** → giữ ~not/no/never~ khi bỏ stopword; dùng bigram trong TF-IDF; thêm BiLSTM để học thứ tự từ.",
        "**Đầu vào chủ yếu là văn bản, đặc trưng thưa và nhiều chiều** → chọn mô hình hợp với văn bản (Naive Bayes, Logistic Regression) thay vì cây quyết định hay KNN.",
        "**Dữ liệu lớn (hơn 550 nghìn mẫu train)** → đủ để thử học sâu (BiLSTM).",
        "**Mỗi người dùng chỉ 1 review, 84% thiếu giá** → không dùng thông tin người dùng và giá làm đặc trưng.",
      ] },
    ]],
  ]],

  ["Giai đoạn 6. Khai phá dữ liệu và xây dựng mô hình", [
    ["Dự án thực sự sử dụng thuật toán khai phá dữ liệu nào?", [
      { ul: [
        "**Multinomial Naive Bayes** (scikit-learn), trên đặc trưng TF-IDF.",
        "**Logistic Regression đa lớp** (scikit-learn), trên đặc trưng TF-IDF. Dùng thêm để tính điểm cảm xúc out-of-fold cho toàn bộ review.",
        "**BiLSTM** (mạng LSTM hai chiều, TensorFlow/Keras), trên chuỗi từ.",
      ] },
      "Hỗ trợ: **TF-IDF** (trích đặc trưng), **StratifiedKFold 5-fold** (kiểm định chéo để tính điểm cảm xúc).",
    ]],
    ["Thuật toán đó thuộc nhóm Classification, Regression, Clustering hay Association Rules?", [
      "Cả 3 thuật toán đều thuộc nhóm **Classification** (phân loại có giám sát, đa lớp). Naive Bayes là mô hình xác suất sinh (generative), Logistic Regression là mô hình tuyến tính phân biệt (discriminative), BiLSTM là mạng nơ-ron hồi quy (học sâu).",
    ]],
    ["Tại sao lựa chọn thuật toán đó thay vì thuật toán khác?", [
      { table: { head: ["Thuật toán", "Lý do chọn"], w: [2, 6], rows: [
        ["Naive Bayes", "Baseline kinh điển cho phân loại văn bản; huấn luyện cực nhanh (5,2 s); hợp với đặc trưng đếm từ / TF-IDF"],
        ["Logistic Regression", "Mạnh với dữ liệu văn bản thưa nhiều chiều; cho **xác suất** từng lớp (cần cho điểm cảm xúc); **hệ số diễn giải được** (biết từ nào đẩy về lớp nào); hỗ trợ `class_weight`"],
        ["BiLSTM", "Học **thứ tự từ và ngữ cảnh** hai chiều (ví dụ ~not … good~ cách xa nhau), điều TF-IDF bỏ qua; đại diện cho học sâu theo đề cương"],
      ] } },
      "Thuật toán không chọn:",
      { ul: [
        "**Cây quyết định, Random Forest:** kém và chậm với 50.000 đặc trưng thưa.",
        "**KNN:** quá chậm với 550 nghìn mẫu.",
        "**SVM (LinearSVC):** chất lượng gần Logistic Regression nhưng không trả xác suất trực tiếp; để làm hướng phát triển.",
        "**BERT, DistilBERT:** chính xác hơn nhưng cần GPU mạnh và thời gian dài, vượt khuôn khổ đồ án.",
      ] },
    ]],
    ["Đầu vào của thuật toán là những thuộc tính nào? Đầu ra là gì?", [
      { table: { head: ["Mô hình", "Đầu vào", "Đầu ra"], w: [2, 3.2, 3], rows: [
        ["Naive Bayes, Logistic Regression", "Vector TF-IDF 50.000 chiều của `text_clean`", "Nhãn `negative/neutral/positive` và xác suất 3 lớp"],
        ["BiLSTM", "Dãy tối đa 150 chỉ số từ của `text_light`", "Xác suất 3 lớp (softmax), lấy lớp có xác suất cao nhất"],
        ["Điểm cảm xúc (Logistic Regression out-of-fold)", "Như Logistic Regression", "`sentiment_score` = P(tích cực) − P(tiêu cực), từ −1 đến 1; `sentiment_pred`"],
      ] } },
    ]],
    ["Nếu là Classification hoặc Regression, nhãn cần dự đoán được xác định như thế nào?", [
      "Nhãn được **suy ra tự động từ số sao** người viết đã chọn (gán nhãn yếu, không cần gán tay):",
      { table: { head: ["Rating", "Nhãn", "Số review", "Tỷ lệ"], w: [1.5, 2.5, 2, 1.5], rows: [
        ["1–2★", "`negative` (tiêu cực)", "143.138", "20,7%"],
        ["3★", "`neutral` (trung tính)", "55.608", "8,0%"],
        ["4–5★", "`positive` (tích cực)", "493.060", "71,3%"],
      ] } },
      "Giả định: số sao phản ánh cảm xúc trong nội dung. Giả định này không luôn đúng (có review 5★ nhưng nội dung chê), đây là một nguồn nhiễu nhãn và là lý do lớp trung tính khó.",
    ]],
    ["Nếu là Clustering, dữ liệu được chia thành các cụm dựa trên tiêu chí nào?", [
      "**Không áp dụng.** Dự án không dùng thuật toán phân cụm, vì đã có nhãn từ số sao nên chọn học có giám sát.",
    ]],
    ["Nếu là Association Rules, các quy luật kết hợp được tìm bằng thuật toán nào?", [
      "**Không áp dụng.** Dự án không dùng Apriori hay FP-Growth. Trường `bought_together` (mua kèm) trong metadata gần như rỗng nên không đủ dữ liệu giỏ hàng để tìm luật kết hợp.",
    ]],
    ["Thuật toán hoạt động theo nguyên lý nào và có những tham số quan trọng nào?", [
      { table: { head: ["Thuật toán", "Nguyên lý", "Tham số quan trọng"], w: [1.6, 3.8, 2.8], rows: [
        ["TF-IDF", "Trọng số của từ = tần suất trong review × độ hiếm trên toàn tập (từ xuất hiện ở mọi review có trọng số thấp)", "`ngram_range=(1,2)`, `min_df=3`, `max_features=50000`, `sublinear_tf=True`"],
        ["Multinomial Naive Bayes", "Định lý Bayes với giả định các từ độc lập khi biết lớp: chọn lớp có P(lớp) × ∏ P(từ | lớp) lớn nhất", "`alpha=0.3` (làm trơn Laplace, tránh xác suất 0); `fit_prior=False` (không ưu tiên lớp đông)"],
        ["Logistic Regression", "Mỗi lớp có một vector trọng số; xác suất lớp tính bằng hàm softmax của tổng có trọng số các đặc trưng; học bằng cực tiểu hóa log-loss có điều chuẩn L2", "`C=2.0` (nghịch đảo độ điều chuẩn); `class_weight=\"balanced\"`; `max_iter=2000`"],
        ["BiLSTM", "Đọc chuỗi từ theo cả hai chiều; các cổng (quên, vào, ra) của LSTM giữ thông tin dài hạn, nắm được ngữ cảnh", "Từ điển 30.000 từ, độ dài 150, Embedding 128, LSTM 64 mỗi chiều, Dropout 0,3, Adam lr 1e-3, batch 256, tối đa 8 epoch, EarlyStopping (patience 2), `class_weight` cân bằng; khoảng 3,95 triệu tham số"],
      ] } },
    ]],
    ["Dự án sử dụng thư viện nào để triển khai thuật toán?", [
      { ul: [
        "**scikit-learn:** `TfidfVectorizer`, `MultinomialNB`, `LogisticRegression`, `train_test_split`, `StratifiedKFold`, `cross_val_predict`, các hàm đánh giá.",
        "**TensorFlow / Keras:** `TextVectorization`, `Embedding`, `Bidirectional(LSTM)`, `EarlyStopping`.",
        "**NLTK:** WordNet Lemmatizer. Danh sách stopword lấy từ scikit-learn (`ENGLISH_STOP_WORDS`).",
        "**pandas, NumPy, pyarrow:** xử lý dữ liệu và Parquet. **psycopg2:** kết nối PostgreSQL. **minio:** SDK của Data Lake.",
      ] },
    ]],
    ["Có so sánh nhiều thuật toán hoặc phương pháp khác nhau không? Dựa vào tiêu chí nào để chọn?", [
      "Có, so sánh 3 mô hình trên **cùng một tập kiểm tra** 138.362 mẫu. Tiêu chí chính là **Macro-F1** (trung bình F1 của 3 lớp, mỗi lớp có trọng số bằng nhau), vì dữ liệu mất cân bằng: Accuracy cao vẫn có thể là do đoán toàn \"tích cực\". Tiêu chí phụ: F1 từng lớp (nhất là lớp trung tính), Accuracy, thời gian huấn luyện, khả năng diễn giải.",
      "Kết quả: **BiLSTM tốt nhất ở mọi chỉ số** (Macro-F1 0,706). Logistic Regression đứng thứ hai (0,673) nhưng dễ diễn giải và chạy được trên CPU, nên được dùng để tính điểm cảm xúc trong pipeline.",
    ]],
  ]],

  ["Giai đoạn 7. Huấn luyện và đánh giá kết quả", [
    ["Dự án có chia dữ liệu thành tập huấn luyện và tập kiểm tra không? Tỷ lệ chia và vì sao?", [
      { ul: [
        "Chia **80% train / 20% test**, **phân tầng** theo nhãn (`stratify`), hạt giống 42: **553.444 train / 138.362 test** (test: tiêu cực 28.628, trung tính 11.122, tích cực 98.612). Tập test dùng chung cho cả 3 mô hình.",
        "Lý do 80/20: tỷ lệ phổ biến; với gần 700 nghìn mẫu, 20% (hơn 138 nghìn) đủ lớn để đánh giá ổn định, kể cả lớp trung tính (11 nghìn mẫu). Phân tầng giữ tỷ lệ nhãn giống nhau giữa 2 tập.",
        "BiLSTM lấy thêm **10% tập train làm validation** (498.099 mẫu train còn lại) để dừng sớm.",
        "Điểm cảm xúc dùng **kiểm định chéo 5-fold** trên toàn bộ dữ liệu.",
      ] },
    ]],
    ["Dự án sử dụng phương pháp nào để đánh giá mô hình?", [
      { ul: [
        "**Hold-out:** huấn luyện trên tập train, đánh giá một lần trên tập test chưa từng thấy.",
        "**Kiểm định chéo 5-fold phân tầng** (`StratifiedKFold`) để tính điểm cảm xúc out-of-fold; Accuracy out-of-fold trên 691.806 review là 0,8112.",
        "**Validation và EarlyStopping** cho BiLSTM: theo dõi `val_loss` qua từng epoch.",
        "**Phân tích lỗi:** xem các review bị dự đoán sai trên Portal để tìm nguyên nhân.",
      ] },
    ]],
    ["Có sử dụng Accuracy, Precision, Recall, F1-score hoặc Confusion Matrix không?", [
      "Có, dùng đủ cả 5, cộng thêm Macro-F1 và F1 có trọng số:",
      { table: { head: ["Mô hình", "Accuracy", "Precision macro", "Recall macro", "F1 macro", "F1 weighted"], w: [2.2, 1.2, 1.3, 1.2, 1.2, 1.2], rows: [
        ["Naive Bayes", "0,7702", "0,6463", "0,7065", "0,6480", "0,8032"],
        ["Logistic Regression", "0,8112", "0,6640", "0,7122", "0,6732", "0,8328"],
        ["**BiLSTM**", "**0,8264**", "**0,7015**", "**0,7610**", "**0,7061**", "**0,8509**"],
      ] } },
      { table: { head: ["Mô hình", "F1 tiêu cực", "F1 trung tính", "F1 tích cực", "Thời gian train"], w: [2.2, 1.4, 1.4, 1.4, 2], rows: [
        ["Naive Bayes", "0,733", "0,335", "0,876", "5,2 s"],
        ["Logistic Regression", "0,761", "0,351", "0,908", "204 s"],
        ["**BiLSTM**", "**0,794**", "**0,406**", "**0,917**", "175 s (Colab GPU)"],
      ] } },
      "Ma trận nhầm lẫn của BiLSTM (hàng = nhãn thật, cột = dự đoán; thứ tự tiêu cực, trung tính, tích cực): `[[21700, 6172, 756], [2477, 7340, 1305], [1824, 11484, 85304]]`. Mô hình nhận đúng 66% review trung tính, nhưng cũng đẩy 11.484 review tích cực sang trung tính, nên Precision lớp trung tính chỉ 0,294.",
    ]],
    ["Nếu là Regression, có sử dụng MAE, MSE hoặc RMSE không?", [
      "**Không áp dụng**, vì đây là bài toán phân loại. Dự án không dự đoán số sao như một giá trị liên tục.",
    ]],
    ["Nếu là Clustering, có sử dụng Silhouette Score hoặc phương pháp đánh giá cụm khác không?", [
      "**Không áp dụng**, vì dự án không phân cụm.",
    ]],
    ["Nếu là Association Rules, Support, Confidence và Lift được tính và diễn giải như thế nào?", [
      "**Không áp dụng**, vì dự án không khai phá luật kết hợp.",
    ]],
    ["Kết quả thực tế của mô hình là gì? Những con số đó có ý nghĩa gì?", [
      { ul: [
        "BiLSTM đoán đúng **82,6%** review trong 138.362 review kiểm tra.",
        "**Macro-F1 0,706:** tính đều cho cả 3 lớp, mô hình cân bằng tốt giữa việc bắt đúng và không báo nhầm.",
        "Lớp **tích cực** (F1 0,917) và **tiêu cực** (F1 0,794) được nhận diện tốt. Trong thực tế, mô hình đủ tin cậy để lọc ra review chê để người bán xử lý.",
        "Lớp **trung tính** yếu (F1 0,406): review 3★ thường vừa khen vừa chê, ranh giới mờ. Kết quả cho lớp này chỉ nên xem là tham khảo.",
        "Lỗi phổ biến nhất là nhầm giữa trung tính và hai lớp còn lại; rất ít khi nhầm tiêu cực thành tích cực (756 trên 28.628 review tiêu cực, khoảng 2,6%).",
      ] },
    ]],
    ["Làm thế nào biết mô hình hoạt động tốt hơn một phương pháp cơ bản?", [
      "So sánh với hai mốc:",
      { ul: [
        "**Mốc ngây thơ: luôn đoán \"tích cực\"** (lớp đông nhất). Tính từ phân bố tập test: Accuracy = 98.612 / 138.362 ≈ 0,713, nhưng Macro-F1 chỉ khoảng **0,277** (F1 lớp tích cực ≈ 0,832, hai lớp còn lại bằng 0). Cả 3 mô hình đều vượt xa mốc này về Macro-F1 (0,648–0,706).",
        "**Mốc baseline học máy: Naive Bayes** (Macro-F1 0,648). Logistic Regression hơn 0,025; BiLSTM hơn 0,058 và vượt ở mọi lớp.",
      ] },
      "Đây cũng là lý do không dùng Accuracy làm chỉ số chính: mốc ngây thơ đã đạt Accuracy 71%.",
    ]],
    ["Dự án có nguy cơ overfitting, dữ liệu mất cân bằng hoặc data leakage không?", [
      { table: { head: ["Nguy cơ", "Có không", "Cách xử lý"], w: [1.6, 2.6, 4], rows: [
        ["**Overfitting**", "Có, ở BiLSTM: `val_loss` giảm đến epoch 2 (0,445) rồi tăng (0,477; 0,500) trong khi loss train vẫn giảm", "EarlyStopping (patience 2, khôi phục trọng số tốt nhất), Dropout 0,3. Logistic Regression có điều chuẩn L2 (`C=2.0`); TF-IDF giới hạn 50.000 đặc trưng, `min_df=3`"],
        ["**Mất cân bằng**", "Có: 71,3% / 20,7% / 8,0%", "`class_weight=\"balanced\"`, `fit_prior=False`, chia phân tầng, báo cáo Macro-F1 và F1 từng lớp"],
        ["**Data leakage**", "Đã chủ động phòng tránh", "(1) `rating` không làm đặc trưng; (2) TF-IDF chỉ `fit` trên tập train, tập test chỉ `transform`; (3) điểm cảm xúc tính **out-of-fold** (TF-IDF và mô hình nằm trong một pipeline, fit lại ở từng fold), nên mô hình không chấm điểm dữ liệu nó đã học; (4) bỏ trùng trước khi chia tập"],
      ] } },
    ]],
    ["Kết quả có đáp ứng được mục tiêu ban đầu của dự án không?", [
      { ul: [
        "**Pipeline đa nguồn tự động:** đạt. 3 nguồn, 8 task, chạy toàn bộ dữ liệu khoảng 10 phút, cả 8 task thành công ngay lần đầu, kết quả tái lập được.",
        "**Data Lake, kho hình sao, OLAP:** đạt. 3 vùng MinIO, 4 bảng chính + 2 bảng phụ, dashboard và truy vấn SQL.",
        "**So sánh học máy và học sâu:** đạt. BiLSTM tốt nhất (Macro-F1 0,706).",
        "**Portal tổng hợp:** đạt. 5 tab, cập nhật thời gian thực.",
        "**Chưa đạt hoàn toàn:** lớp trung tính còn yếu (F1 0,41). Đây là giới hạn của nhãn suy từ số sao.",
      ] },
    ]],
  ]],

  ["Giai đoạn 8. Kết quả đầu ra và ứng dụng", [
    ["Sau khi xử lý và khai phá dữ liệu, dự án tạo ra kết quả gì?", [
      { ul: [
        "**Kho dữ liệu hình sao** 691.806 review sạch, có nhãn cảm xúc, **điểm cảm xúc** và **nhãn dự đoán** cho từng review.",
        "**Data Lake** 3 vùng với dữ liệu gốc, dữ liệu sạch, dataset ML.",
        "**3 mô hình** đã đánh giá, kết quả lưu trong `metrics.json`; danh sách từ khóa quyết định cho từng lớp.",
        "**Báo cáo chất lượng dữ liệu** tự động mỗi lần chạy.",
        "**Portal** web 5 tab; **báo cáo đồ án** `BaoCao_DoAn.docx`.",
      ] },
    ]],
    ["Kết quả được hiển thị bằng bảng, biểu đồ, dashboard, file báo cáo hay ứng dụng?", [
      "Tất cả các dạng trên, tập trung trong **ứng dụng web Portal** (http://localhost:8000):",
      { table: { head: ["Tab", "Hiển thị"], w: [1.6, 6.4], rows: [
        ["Tổng quan", "6 chỉ số chính, luồng 5 bước, lần chạy gần nhất, báo cáo chất lượng"],
        ["Data Lake", "3 vùng, duyệt và xem trước file, tải lên/tải về, sự kiện thời gian thực"],
        ["Pipeline", "Sơ đồ DAG tô màu theo trạng thái, lịch sử chạy, log, nút chạy ngay"],
        ["Kho dữ liệu", "Sơ đồ hình sao, 8 biểu đồ, top sản phẩm, ô SQL chỉ đọc"],
        ["Khai phá dữ liệu", "So sánh mô hình, F1 theo lớp, ma trận nhầm lẫn, histogram điểm cảm xúc, từ khóa, biểu đồ loss BiLSTM, review dự đoán sai"],
      ] } },
      "Ngoài ra: file báo cáo Word, file JSON/Parquet trong Data Lake.",
    ]],
    ["Nếu có dashboard, dữ liệu được lấy từ đâu và các chỉ số được tính như thế nào?", [
      "Backend FastAPI của Portal gom 3 nguồn:",
      { ul: [
        "**PostgreSQL `dwh`** (tab Kho dữ liệu): chỉ số tính bằng SQL tại thời điểm xem. Ví dụ rating trung bình theo tháng: `AVG(f.rating)` từ `fact_reviews` JOIN `dim_time`, `GROUP BY year_month`; tỷ lệ tích cực: `COUNT(*) FILTER (WHERE sentiment_label='positive') / COUNT(*)`; rating theo phân khúc giá: JOIN `dim_product`, `GROUP BY price_segment`.",
        "**MinIO** (tab Data Lake, Khai phá): đọc danh sách object, dung lượng; đọc `metrics.json` (Accuracy, F1… do scikit-learn tính khi huấn luyện); đọc `predictions_oof.parquet` để vẽ histogram điểm cảm xúc và lấy review dự đoán sai.",
        "**Airflow REST API v2** (tab Pipeline): trạng thái DAG, task, thời lượng, log, XCom.",
      ] },
      "Dashboard tự làm mới 4–30 giây tùy tab; sự kiện Data Lake đẩy về ngay qua Server-Sent Events.",
    ]],
    ["Người dùng có thể sử dụng kết quả để đưa ra quyết định gì?", [
      { ul: [
        "**Người bán:** tìm sản phẩm có điểm cảm xúc thấp hoặc nhiều review tiêu cực để cải thiện; đọc từ khóa tiêu cực (~not worth~, ~disappoint~) để biết khách chê gì.",
        "**Định giá, nhập hàng:** phân khúc 1–2 triệu đồng có mức hài lòng cao nhất; sản phẩm dưới 200K bị đánh giá thấp hơn, cần kiểm soát chất lượng.",
        "**Quản lý sàn:** review chưa xác thực khen nhiều hơn, nên ưu tiên hiển thị review đã xác thực; phát hiện review có số sao mâu thuẫn với nội dung (mô hình dự đoán khác hẳn rating) để kiểm duyệt.",
        "**Vận hành:** gắn nhãn cảm xúc tự động cho review mới, ưu tiên chăm sóc khách viết review tiêu cực.",
      ] },
    ]],
    ["Kết quả của dự án có hạn chế gì và có thể cải tiến như thế nào?", [
      { table: { head: ["Hạn chế", "Hướng cải tiến"], w: [4, 4], rows: [
        ["Lớp trung tính yếu (F1 0,41; Precision 0,294)", "Dùng embedding tiền huấn luyện (GloVe, fastText) hoặc DistilBERT; chỉnh ngưỡng quyết định và trọng số lớp"],
        ["Nhãn suy từ số sao, có nhiễu", "Gán nhãn tay một tập nhỏ để kiểm tra; học theo khía cạnh (giá, chất lượng, giao hàng)"],
        ["84% sản phẩm thiếu giá", "Bổ sung nguồn giá khác"],
        ["Chỉ một danh mục, tiếng Anh", "Thêm danh mục khác bằng biến `AMZ_CATEGORY`; dữ liệu tiếng Việt"],
        ["Kho nạp full refresh", "Nạp tăng dần (incremental), SCD cho bảng chiều"],
        ["Raw tăng 134 MB mỗi ngày do lịch hằng ngày", "Chính sách vòng đời (lifecycle) xóa bản cũ trên MinIO"],
        ["BiLSTM cần GPU, huấn luyện ngoài Airflow", "Tích hợp vào DAG với máy có GPU; lưu và phục vụ mô hình qua API"],
        ["Lemmatizer đôi khi cắt sai (~hoping~ → ~hop~)", "Dùng spaCy hoặc bỏ lemmatize cho TF-IDF"],
        ["Tài khoản mặc định, Airflow chế độ standalone", "Đổi mật khẩu, tách thành phần Airflow khi triển khai thật"],
      ] } },
    ]],
    ["Nếu dữ liệu đầu vào thay đổi hoặc tăng lên nhiều lần, dự án cần thay đổi những gì?", [
      "Hiện tại pipeline đã chịu được toàn bộ danh mục All_Beauty (gần 700 nghìn review) trong khoảng 10 phút, nhờ stream và đọc tuần tự. Nếu dữ liệu tăng nhiều lần (nhiều danh mục, hàng chục triệu review):",
      { ul: [
        "**Đổi quy mô dễ:** chỉ cần sửa `AMZ_CATEGORY` / `SAMPLE_FRAC` trong `.env` rồi chạy lại DAG.",
        "**Xử lý:** thay pandas bằng xử lý theo lô (chunk) hoặc **Spark/Dask**; ghi Parquet phân vùng theo danh mục và năm.",
        "**Nạp kho:** chuyển từ full refresh sang **nạp tăng dần** (chỉ nạp review mới theo `timestamp`); phân vùng bảng `fact_reviews` theo năm; cân nhắc kho dạng cột (ClickHouse, BigQuery).",
        "**Điều phối:** Airflow từ standalone sang CeleryExecutor hoặc KubernetesExecutor, chạy song song theo danh mục.",
        "**Học máy:** `HashingVectorizer` hoặc `SGDClassifier` học từng phần (partial_fit) để không phải nạp hết vào RAM; huấn luyện BiLSTM/Transformer trên GPU, theo lô.",
        "**Lưu trữ:** MinIO chạy nhiều node; chính sách vòng đời cho vùng raw.",
        "**Nếu dữ liệu thay đổi định dạng** (đổi tên trường, nguồn mới): chỉ sửa hàm đọc ở `extract.py` / `transform.py`; lược đồ kho và Portal giữ nguyên. Báo cáo chất lượng sẽ cảnh báo khi tỷ lệ bị loại tăng bất thường.",
      ] },
    ]],
  ]],
];

// ------------------------------------------------------------------ DỰNG FILE
const body = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 2400, after: 200 },
    children: [new TextRun({ text: "TRẢ LỜI CÂU HỎI VỀ DỰ ÁN", bold: true, size: 40 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 400 },
    children: [new TextRun({ text: "Xây dựng Data Pipeline đa nguồn và ứng dụng Học máy/Học sâu trong khai phá cảm xúc đánh giá sản phẩm thương mại điện tử", italics: true, size: 28 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Môn Kho dữ liệu và Khai phá dữ liệu", size: 26 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 600 },
    children: [new TextRun({ text: "Số liệu lấy từ lần chạy trên toàn bộ danh mục All_Beauty (701.528 review gốc, 691.806 review sau làm sạch).", size: 24 })] }),
  new Paragraph({ pageBreakBefore: true, children: [new TextRun({ text: "MỤC LỤC", bold: true, size: 28 })], alignment: AlignmentType.CENTER, spacing: { after: 200 } }),
  new TableOfContents("Mục lục", { hyperlink: true, headingStyleRange: "1-2" }),
];
let n = 0;
for (const [title, qs] of phases) {
  body.push(H1(title));
  for (const [q, a] of qs) {
    n += 1;
    body.push(H2(`Câu ${n}. ${q}`));
    body.push(...render(a));
  }
}
if (n !== 66) throw new Error("Số câu = " + n);

const doc = new Document({
  creator: "Nhóm đồ án",
  title: "Trả lời câu hỏi về dự án",
  styles: {
    default: { document: { run: { font: FONT, size: 26 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 32, bold: true, font: FONT }, paragraph: { spacing: { before: 120, after: 240 }, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 26, bold: true, font: FONT }, paragraph: { spacing: { before: 240, after: 100 }, outlineLevel: 1, keepNext: true } },
    ],
  },
  numbering: { config: [{ reference: "bul", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•",
    alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] }] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1418, right: 1134 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
      children: [new TextRun({ children: [PageNumber.CURRENT], size: 22 })] })] }) },
    children: body,
  }],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(OUT, b); console.log("written", OUT, n, "câu"); });
