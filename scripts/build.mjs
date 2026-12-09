import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const BASE_URL = "https://www.vinduongkinh.com";
const SITE_NAME = "LandNow";
const SITE_TITLE = "Bất động sản Vinhomes Vũ Yên & Dương Kinh | LandNow";
const SITE_DESCRIPTION = "Khám phá quỹ căn biệt thự và liền kề tại Vinhomes Royal Island Vũ Yên, Vinhomes Golden City Dương Kinh, Hải Phòng. Tham khảo giá, diện tích, thông tin căn và liên hệ tư vấn.";
const PLACEHOLDER = "/assets/no-photo.svg";

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[ch]));
const xmlEsc = (value) => esc(value).replace(/&#39;/g, "&apos;");
const clean = (value) => String(value ?? "").replace(/\u0000/g, "").trim();
const num = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  let normalized = String(value).trim().replace(/[^0-9,.-]/g, "");
  if (!normalized) return null;
  const comma = normalized.lastIndexOf(",");
  const dot = normalized.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    normalized = comma > dot
      ? normalized.replace(/\./g, "").replace(",", ".")
      : normalized.replace(/,/g, "");
  } else if (comma >= 0) {
    normalized = /,\d{3}$/.test(normalized) ? normalized.replace(/,/g, "") : normalized.replace(",", ".");
  } else if ((normalized.match(/\./g) || []).length > 1) {
    normalized = normalized.replace(/\./g, "");
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
};
const toBillions = (value) => {
  const n = num(value);
  if (n === null) return null;
  return n >= 1_000_000 ? n / 1_000_000_000 : n;
};
const asBool = (value) => /^(true|yes|1|x|có|co)$/i.test(String(value ?? "").trim());
const splitList = (value) => String(value ?? "")
  .split(/[,\n|;]+/)
  .map((item) => item.trim())
  .filter(Boolean);
const safeHttpUrl = (value) => {
  const input = clean(value);
  if (!input) return "";
  try {
    const url = new URL(input);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
};
const excelDate = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === "number" && value > 20000 && value < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + value * 86400000).toISOString().slice(0, 10);
  }
  const text = clean(value);
  if (!text) return "";
  const serial = Number(text);
  if (/^\d+(?:\.\d+)?$/.test(text) && serial > 20000 && serial < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + serial * 86400000).toISOString().slice(0, 10);
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
};
const dateText = (iso) => {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "long", timeZone: "UTC" }).format(d);
};
const noEmoji = (value) => String(value ?? "")
  .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "")
  .replace(/^[\s\-–—|•·]+|[\s\-–—|•·]+$/g, "")
  .replace(/\s{2,}/g, " ")
  .trim();
const slugify = (value) => String(value ?? "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/[đĐ]/g, (letter) => letter === "Đ" ? "D" : "d")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "")
  .slice(0, 64)
  .replace(/-+$/g, "");

function normalizeRows(rawRows) {
  const usedIds = new Set();
  const usedSlugs = new Set();
  const properties = [];

  for (const [index, row] of rawRows.entries()) {
    const get = (key) => {
      const foundKey = Object.keys(row).find((candidate) => candidate.trim().toLowerCase() === key);
      return foundKey ? row[foundKey] : "";
    };
    if (!Object.values(row).some((value) => clean(value) !== "")) continue;

    const title = clean(get("title"));
    if (!title) {
      console.warn(`Skipped spreadsheet row ${index + 2}: missing title.`);
      continue;
    }

    const suppliedId = clean(get("id"));
    const id = suppliedId || `listing-${index + 2}`;
    if (usedIds.has(id)) throw new Error(`Duplicate listing id "${id}". Make IDs unique in LandNow.xlsx.`);
    usedIds.add(id);

    const propertyType = clean(get("property_type"));
    const status = clean(get("status")) || "Available";
    const priceMinVnd = num(get("price_min"));
    const priceMaxVnd = num(get("price_max"));
    const priceMin = toBillions(get("price_min"));
    const priceMax = toBillions(get("price_max"));
    const imageUrls = splitList(get("image_urls")).map(safeHttpUrl).filter(Boolean);
    const videoUrl = safeHttpUrl(get("video_url"));
    const updatedAt = excelDate(get("updated_at"));
    const statusNorm = status.toLocaleLowerCase("vi").trim();
    const isSold = /sold|đã bán|đã giao dịch|hết hàng|closed|unavailable/.test(statusNorm);
    const isAvailable = !statusNorm || /^(available|còn|còn hàng|đang bán|đang chào bán|đang giao dịch|open)$/.test(statusNorm);
    const statusLabel = isSold ? "Đã giao dịch" : (isAvailable ? "Đang chào bán" : "Liên hệ xác nhận");
    const idShort = id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toLowerCase() || String(index + 1);
    const codeMatch = noEmoji(title).match(/^([A-Za-zÀ-ỹĐđ]{1,8}(?:\d+[A-Za-z]?(?:-\d+)?|-\d+[A-Za-z]?))/u);
    const codeSlug = codeMatch ? slugify(codeMatch[1]) : "";
    let slug = codeSlug || slugify(noEmoji(title).split(" ").slice(0, 8).join(" ")) || `listing-${idShort}`;
    if (usedSlugs.has(slug)) slug = `${slug}-${idShort}`;
    usedSlugs.add(slug);

    const property = {
      id,
      slug,
      title,
      cleanTitle: noEmoji(title),
      propertyType,
      status,
      isAvailable,
      statusLabel,
      displayPriceRange: clean(get("display_price_range")) || "Giá liên hệ",
      priceMin,
      priceMax,
      priceMinVnd,
      priceMaxVnd,
      currency: clean(get("currency")) || "VND",
      shortIntro: clean(get("short_intro")),
      bedrooms: clean(get("bedrooms")),
      bathrooms: clean(get("bathrooms")),
      areaSqm: clean(get("area_sqm")),
      landAreaSqm: clean(get("land_area_sqm")),
      floors: clean(get("floors")),
      address: clean(get("address")),
      district: clean(get("district")),
      city: clean(get("city")),
      latitude: clean(get("latitude")),
      longitude: clean(get("longitude")),
      yearBuilt: clean(get("year_built")),
      furnishing: clean(get("furnishing")),
      legalStatus: clean(get("legal_status")),
      orientation: clean(get("orientation")),
      amenities: splitList(get("amenities")),
      nearby: splitList(get("nearby")),
      description: clean(get("description")),
      images: imageUrls,
      videoUrl,
      agentName: clean(get("agent_name")),
      agentPhone: clean(get("agent_phone")),
      updatedAt,
      isFeatured: asBool(get("is_featured")),
      isHighlight: asBool(get("is_highlight")),
    };
    properties.push(property);
  }

  return properties;
}

async function readWorkbook(filePath) {
  if (!filePath) throw new Error("LandNow.xlsx was not found in the project root.");
  const XLSXModule = await import("xlsx");
  const XLSX = XLSXModule.default || XLSXModule;
  const workbook = XLSX.readFile(filePath, { cellDates: true });
  const preferred = workbook.Sheets.Properties || workbook.Sheets.Sheet1;
  const sheet = preferred || workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new Error("No worksheet found in LandNow.xlsx.");
  const sheetName = preferred ? (workbook.Sheets.Properties ? "Properties" : "Sheet1") : workbook.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: "", raw: true });
  if (!rows.length) throw new Error(`The "${sheetName}" worksheet has no listing rows.`);
  const headers = Object.keys(rows[0]).map((header) => header.trim().toLowerCase());
  if (!headers.includes("title")) throw new Error(`The "${sheetName}" worksheet must have a column named "title" in row 1.`);
  console.log(`Read ${rows.length} data row(s) from worksheet "${sheetName}".`);
  return normalizeRows(rows);
}

function cardMarkup(p) {
  const image = p.images[0] || PLACEHOLDER;
  const project = p.city || p.district || "Hải Phòng";
  const area = p.landAreaSqm ? `${esc(p.landAreaSqm)} m² đất` : (p.areaSqm ? `${esc(p.areaSqm)} m² xây dựng` : "Diện tích liên hệ");
  const floor = p.floors ? `${esc(p.floors)} tầng` : "";
  const badges = [
    p.isFeatured ? '<span class="pill pill--gold">Nổi bật</span>' : "",
    p.isHighlight ? '<span class="pill">Đáng chú ý</span>' : "",
    p.isAvailable ? '<span class="pill pill--light">Đang chào bán</span>' : '<span class="pill pill--light">Liên hệ xác nhận</span>',
  ].filter(Boolean).join("");
  const searchText = [p.title, p.shortIntro, p.propertyType, p.address, p.district, p.city, p.legalStatus, p.orientation, p.amenities.join(" "), p.nearby.join(" ")].join(" ").toLocaleLowerCase("vi");
  return `
    <article class="property-card" data-property-card data-search="${esc(searchText)}" data-project="${esc(project)}" data-type="${esc(p.propertyType)}" data-available="${p.isAvailable ? "1" : "0"}" data-featured="${p.isFeatured ? "1" : "0"}" data-price-min="${p.priceMin ?? ""}" data-price-max="${p.priceMax ?? p.priceMin ?? ""}" data-land-area="${num(p.landAreaSqm) ?? 0}" data-updated="${esc(p.updatedAt)}">
      <a class="property-card__media" href="/properties/${esc(p.slug)}/" aria-label="Xem chi tiết ${esc(p.cleanTitle)}">
        <img src="${esc(image)}" alt="${esc(p.cleanTitle)} tại ${esc(project)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-image-fallback="${PLACEHOLDER}">
        <span class="property-card__badges">${badges}</span>
      </a>
      <div class="property-card__body">
        <div class="property-card__location">⌖ ${esc(project)}</div>
        <h3><a href="/properties/${esc(p.slug)}/">${esc(p.cleanTitle)}</a></h3>
        <p class="property-card__intro">${esc(p.shortIntro || p.address || "Liên hệ để nhận thông tin chi tiết.")}</p>
        <div class="property-card__price">${esc(p.displayPriceRange)}</div>
        <div class="property-card__facts">
          <span class="property-card__fact">▧ ${area}</span>
          ${floor ? `<span class="property-card__fact">⌂ ${floor}</span>` : ""}
          ${p.orientation ? `<span class="property-card__fact">◇ ${esc(p.orientation)}</span>` : ""}
        </div>
        <div class="property-card__bottom">
          <span class="property-card__type">${esc(p.propertyType || "Bất động sản")}</span>
          <a class="text-link" href="/properties/${esc(p.slug)}/">Xem chi tiết <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </article>`;
}

function header(active = "home") {
  return `
  <div class="topline"><div class="container topline__inner"><span>TƯ VẤN BẤT ĐỘNG SẢN VINHOMES · HẢI PHÒNG</span><a data-site-tel href="tel:+84902024519">Hotline: <span data-site-phone>0902 024 519</span></a></div></div>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/" aria-label="LandNow - Trang chủ">
        <img class="brand__mark" src="/favicon.png" alt="" width="42" height="42">
        <span><span class="brand__name">LandNow</span><span class="brand__tag">Real Estate · Hải Phòng</span></span>
      </a>
      <nav class="main-nav" data-main-nav aria-label="Điều hướng chính">
        <a href="/" ${active === "home" ? 'aria-current="page"' : ""}>Trang chủ</a>
        <a href="/?project=${encodeURIComponent("Vin Vũ Yên")}#listings">Vin Vũ Yên</a>
        <a href="/?project=${encodeURIComponent("Vin Dương Kinh")}#listings">Vin Dương Kinh</a>
        <a href="/#contact">Liên hệ</a>
      </nav>
      <div class="header-actions"><a class="button button--small" data-site-tel href="tel:+84902024519">☎ <span data-site-phone>0902 024 519</span></a><button class="menu-toggle" type="button" data-menu-toggle aria-label="Mở menu" aria-expanded="false">☰</button></div>
    </div>
  </header>`;
}

function footer() {
  return `
  <footer class="site-footer" id="contact">
    <div class="container">
      <div class="footer-grid">
        <div><div class="footer-brand">LandNow</div><p class="footer-copy">Thông tin quỹ căn bất động sản tại Vinhomes Vũ Yên và Vinhomes Dương Kinh, Hải Phòng. Kết nối để nhận thông tin căn, giá tham khảo và lịch xem thực tế.</p><p class="disclaimer">LandNow là website giới thiệu thông tin bất động sản độc lập, không phải website chính thức của Vinhomes. Tên dự án và nhãn hiệu thuộc quyền sở hữu của các chủ thể tương ứng.</p></div>
        <div><div class="footer-title">Khu vực</div><div class="footer-links"><a href="/?project=${encodeURIComponent("Vin Vũ Yên")}#listings">Vinhomes Royal Island · Vũ Yên</a><a href="/?project=${encodeURIComponent("Vin Dương Kinh")}#listings">Vinhomes Golden City · Dương Kinh</a><a href="/#listings">Tất cả bất động sản</a></div></div>
        <div><div class="footer-title">Liên hệ</div><div class="footer-links"><a data-site-tel href="tel:+84902024519">Hotline: <span data-site-phone>0902 024 519</span></a><a data-site-zalo href="https://zalo.me/84902024519" target="_blank" rel="noopener noreferrer">Nhắn tin Zalo</a><a data-site-zalo href="https://zalo.me/84902024519" target="_blank" rel="noopener noreferrer">Liên hệ qua Zalo</a></div></div>
      </div>
      <div class="footer-bottom"><span>© ${new Date().getUTCFullYear()} LandNow. All rights reserved.</span><span>Website: www.vinduongkinh.com</span></div>
    </div>
  </footer>
  <a class="button button--gold floating-contact" data-site-zalo href="https://zalo.me/84902024519" target="_blank" rel="noopener noreferrer">Chat Zalo ↗</a>`;
}

function layout({ title, description, canonicalPath, image, body, jsonLd, type = "website" }) {
  const fullUrl = `${BASE_URL}${canonicalPath}`;
  const cover = safeHttpUrl(image) || `${BASE_URL}/favicon.png`;
  const structured = JSON.stringify(jsonLd || {}).replace(/<\/script/gi, "<\\/script");
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#153f35">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${esc(fullUrl)}">
  <link rel="icon" type="image/png" href="/favicon.png">
  <link rel="preconnect" href="https://i.postimg.cc" crossorigin>
  <meta property="og:locale" content="vi_VN">
  <meta property="og:type" content="${esc(type)}">
  <meta property="og:site_name" content="${SITE_NAME}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(fullUrl)}">
  <meta property="og:image" content="${esc(cover)}">
  <meta property="og:image:alt" content="${esc(title)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${esc(cover)}">
  <link rel="stylesheet" href="/assets/site.css">
  <script defer src="/assets/site-config.js"></script>
  <script defer src="/assets/site.js"></script>
  <script type="application/ld+json">${structured}</script>
</head>
<body>
${body}
</body>
</html>`;
}

function homePage(properties) {
  const sorted = [...properties].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const projects = [...new Set(properties.map((p) => p.city || "Hải Phòng").filter(Boolean))].sort();
  const types = [...new Set(properties.map((p) => p.propertyType).filter(Boolean))].sort();
  const featuredCount = properties.filter((p) => p.isFeatured || p.isHighlight).length;
  const cards = sorted.map(cardMarkup).join("\n");
  const projectOptions = projects.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("");
  const typeOptions = types.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("");
  const projectCounts = Object.fromEntries(projects.map((project) => [project, properties.filter((p) => (p.city || "Hải Phòng") === project).length]));
  const vuyenCount = projectCounts["Vin Vũ Yên"] || 0;
  const duongKinhCount = projectCounts["Vin Dương Kinh"] || 0;
  const cover = sorted.find((p) => p.images.length)?.images[0] || "";
  const itemList = sorted.map((p, index) => ({ "@type": "ListItem", position: index + 1, name: p.cleanTitle, url: `${BASE_URL}/properties/${p.slug}/` }));
  const jsonLd = [
    { "@context": "https://schema.org", "@type": "RealEstateAgent", name: SITE_NAME, url: `${BASE_URL}/`, telephone: "+84902024519", areaServed: [{ "@type": "City", name: "Hải Phòng" }, "Vinhomes Royal Island", "Vinhomes Golden City"], description: SITE_DESCRIPTION },
    { "@context": "https://schema.org", "@type": "ItemList", name: "Danh sách bất động sản LandNow tại Hải Phòng", numberOfItems: sorted.length, itemListElement: itemList },
  ];
  const body = `${header("home")}
  <main>
    <section class="hero"><div class="container hero__inner">
      <div class="eyebrow">Quỹ căn chuyển nhượng · Hải Phòng</div>
      <h1>Tìm bất động sản phù hợp tại <span>Vinhomes Hải Phòng</span></h1>
      <p class="hero__lead">Khám phá các căn biệt thự và liền kề tại Vinhomes Royal Island Vũ Yên và Vinhomes Golden City Dương Kinh.</p>
      <div class="hero__foot"><span><i class="dot"></i> Thông tin căn và giá tham khảo</span><span><i class="dot"></i> Kết nối tư vấn trực tiếp</span></div>
    </div></section>
    <section class="search-panel container" aria-label="Tìm kiếm bất động sản"><div class="search-panel__inner">
      <div class="search-field"><label for="listing-search">Tìm theo mã căn, từ khóa</label><input id="listing-search" type="search" placeholder="Ví dụ: HG9-31, biệt thự, Đảo Vua…" autocomplete="off"></div>
      <div class="search-field"><label for="filter-project">Dự án</label><select id="filter-project"><option value="all">Tất cả khu vực</option>${projectOptions}</select></div>
      <div class="search-field"><label for="filter-type">Loại hình</label><select id="filter-type"><option value="all">Tất cả loại hình</option>${typeOptions}</select></div>
      <div class="search-field"><label for="filter-price">Khoảng giá</label><select id="filter-price"><option value="all">Tất cả mức giá</option><option value="under10">Dưới 10 tỷ</option><option value="10to20">10 – 20 tỷ</option><option value="20to40">20 – 40 tỷ</option><option value="over40">Trên 40 tỷ</option></select></div>
      <a class="button search-submit" href="#listings">Tìm căn <span aria-hidden="true">→</span></a>
    </div></section>
    <div class="container">
      <section class="stats-row" aria-label="Tổng quan quỹ căn">
        <div class="stat"><span class="stat__icon">⌂</span><div><strong>${properties.length}</strong><small>Căn đang hiển thị</small></div></div>
        <div class="stat"><span class="stat__icon">✦</span><div><strong>${featuredCount}</strong><small>Căn nổi bật / đáng chú ý</small></div></div>
        <div class="stat"><span class="stat__icon">⌖</span><div><strong>${projects.length}</strong><small>Khu vực dự án</small></div></div>
      </section>
    </div>
    <section class="section" id="listings"><div class="container">
      <div class="section-heading"><div><div class="section-kicker">Danh sách bất động sản</div><h2>Quỹ căn đang giới thiệu</h2><p>Lọc theo dự án, loại hình hoặc mức giá. Mở từng căn để xem mô tả và thông tin chi tiết.</p></div><div class="result-meta"><strong data-result-count>${properties.length}</strong> kết quả</div></div>
      <div class="listing-toolbar" style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin:0 0 17px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:8px;color:#66766e;font-size:12px"><label for="filter-status">Trạng thái</label><select id="filter-status" style="padding:8px 11px;border:1px solid #e1e9e4;border-radius:9px;background:#fff;color:#263c33"><option value="all">Tất cả</option><option value="available">Đang chào bán</option></select><button type="button" data-reset-filters class="button button--outline button--small">Xóa bộ lọc</button></div>
        <div style="display:flex;align-items:center;gap:8px;color:#66766e;font-size:12px"><label for="filter-sort">Sắp xếp</label><select id="filter-sort" style="padding:8px 11px;border:1px solid #e1e9e4;border-radius:9px;background:#fff;color:#263c33"><option value="featured">Nổi bật trước</option><option value="newest">Cập nhật gần đây</option><option value="price-asc">Giá thấp đến cao</option><option value="price-desc">Giá cao đến thấp</option><option value="area-desc">Diện tích lớn trước</option></select></div>
      </div>
      <div class="property-grid" data-property-grid>${cards}</div>
      <div class="empty-state" data-empty-state><strong>Chưa tìm thấy căn phù hợp</strong>Thử đổi từ khóa hoặc xóa bớt bộ lọc để xem thêm kết quả.</div>
      <div class="load-more-wrap"><button class="button button--outline load-more" type="button" data-load-more hidden>Xem thêm bất động sản ↓</button></div>
    </div></section>
    <section class="project-band"><div class="container"><div class="section-heading"><div><div class="section-kicker">Hai khu vực trọng tâm</div><h2>Khám phá theo dự án</h2><p>Đi thẳng đến các sản phẩm đang được giới thiệu tại từng khu vực.</p></div></div>
      <div class="project-grid">
        <article class="project-card"><div class="project-card__kicker">Vũ Yên · Thủy Nguyên</div><h3>Vinhomes Royal Island</h3><p>${vuyenCount} sản phẩm trong danh sách LandNow, gồm biệt thự và nhà liền kề tại các phân khu.</p><a href="/?project=${encodeURIComponent("Vin Vũ Yên")}#listings">Xem quỹ căn Vũ Yên <span>→</span></a></article>
        <article class="project-card"><div class="project-card__kicker">Dương Kinh · Hải Phòng</div><h3>Vinhomes Golden City</h3><p>${duongKinhCount} sản phẩm trong danh sách LandNow tại khu vực Dương Kinh.</p><a href="/?project=${encodeURIComponent("Vin Dương Kinh")}#listings">Xem quỹ căn Dương Kinh <span>→</span></a></article>
      </div>
    </div></section>
    <section class="process-section"><div class="container"><div class="section-heading"><div><div class="section-kicker">Cách làm việc</div><h2>Bắt đầu từ nhu cầu của bạn</h2><p>Trao đổi rõ nhu cầu trước khi đi xem căn và kiểm tra hồ sơ.</p></div></div>
      <div class="process-grid"><article class="process-card"><span class="process-card__num">01</span><h3>Chọn căn phù hợp</h3><p>Gửi mã căn hoặc tiêu chí về dự án, loại hình, diện tích và ngân sách.</p></article><article class="process-card"><span class="process-card__num">02</span><h3>Trao đổi thông tin</h3><p>Liên hệ để xác nhận giá, tình trạng và các thông tin cần làm rõ.</p></article><article class="process-card"><span class="process-card__num">03</span><h3>Hẹn xem thực tế</h3><p>Thống nhất lịch xem căn và chủ động kiểm tra giấy tờ trước giao dịch.</p></article></div>
    </div></section>
    <section class="cta-band"><div class="container cta-band__inner"><div><h2>Cần tìm căn theo ngân sách?</h2><p>Gửi nhu cầu để được hỗ trợ tra cứu quỹ căn phù hợp.</p></div><a class="button button--gold" data-site-zalo href="https://zalo.me/84902024519" target="_blank" rel="noopener noreferrer">Nhắn tin Zalo ↗</a></div></section>
  </main>
  ${footer()}`;
  return layout({ title: SITE_TITLE, description: SITE_DESCRIPTION, canonicalPath: "/", image: cover, body, jsonLd });
}

function descriptionMarkup(text) {
  const input = clean(text);
  if (!input) return '<p>Liên hệ để nhận thêm thông tin chi tiết về bất động sản này.</p>';
  return input.split(/\n\s*\n/g).map((paragraph) => `<p>${esc(paragraph).replace(/\n/g, "<br>")}</p>`).join("");
}

function listMarkup(items) {
  if (!items.length) return '<p class="muted">Thông tin đang được cập nhật.</p>';
  return `<ul class="feature-list">${items.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`;
}

function propertyPage(p, all) {
  const pathName = `/properties/${p.slug}/`;
  const canonicalUrl = `${BASE_URL}${pathName}`;
  const project = p.city || "Hải Phòng";
  const cover = p.images[0] || PLACEHOLDER;
  const seoName = `${p.cleanTitle} tại ${project} | LandNow`;
  const description = [p.shortIntro, p.address, p.displayPriceRange].filter(Boolean).join(" · ").slice(0, 155);
  const photos = p.images.length ? p.images : [PLACEHOLDER];
  const thumbMarkup = photos.slice(0, 8).map((src, i) => `<button type="button" class="gallery-thumb" data-gallery-thumb data-src="${esc(src)}" data-alt="${esc(p.cleanTitle)} - ảnh ${i + 1}" aria-current="${i === 0 ? "true" : "false"}"><img src="${esc(src)}" alt="Ảnh ${i + 1} của ${esc(p.cleanTitle)}" loading="lazy" referrerpolicy="no-referrer" data-image-fallback="${PLACEHOLDER}"></button>`).join("");
  const facts = [
    ["Diện tích đất", p.landAreaSqm ? `${p.landAreaSqm} m²` : "Đang cập nhật"],
    ["Diện tích xây dựng", p.areaSqm ? `${p.areaSqm} m²` : "Đang cập nhật"],
    ["Số tầng", p.floors ? `${p.floors} tầng` : "Đang cập nhật"],
    ["Loại hình", p.propertyType || "Đang cập nhật"],
    ["Hướng", p.orientation || "Đang cập nhật"],
    ["Pháp lý", p.legalStatus || "Đang cập nhật"],
    ["Phòng ngủ", p.bedrooms || "Đang cập nhật"],
    ["Phòng tắm", p.bathrooms || "Đang cập nhật"],
    ["Nội thất / bàn giao", p.furnishing || "Đang cập nhật"],
    ["Năm xây dựng", p.yearBuilt || "Đang cập nhật"],
  ];
  const factMarkup = facts.map(([label, value]) => `<div class="detail-fact"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join("");
  const nearbyMarkup = p.nearby.length ? `<ul class="nearby-list">${p.nearby.map((v) => `<li>${esc(v)}</li>`).join("")}</ul>` : '<p class="muted">Thông tin tiện ích lân cận đang được cập nhật.</p>';
  const mapQuery = encodeURIComponent([p.address, p.city, "Hải Phòng", "Việt Nam"].filter(Boolean).join(", "));
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;
  const related = all.filter((item) => item.id !== p.id && (item.city === p.city || item.propertyType === p.propertyType)).slice(0, 3);
  const relatedHtml = related.length ? `<section class="section" style="padding-top:0"><div class="container"><div class="section-heading"><div><div class="section-kicker">Gợi ý thêm</div><h2>Bất động sản liên quan</h2></div></div><div class="related-grid">${related.map(cardMarkup).join("")}</div></div></section>` : "";
  const badges = `${p.isFeatured ? '<span class="pill pill--gold">Nổi bật</span>' : ""}${p.isHighlight ? '<span class="pill">Đáng chú ý</span>' : ""}<span class="pill pill--light">${esc(p.statusLabel)}</span>`;
  const lastUpdated = p.updatedAt ? `<div class="detail-fact"><span>Cập nhật dữ liệu</span><strong>${esc(dateText(p.updatedAt))}</strong></div>` : "";
  const jsonLd = [
    { "@context": "https://schema.org", "@type": "WebPage", name: seoName, description, url: canonicalUrl, inLanguage: "vi-VN", primaryImageOfPage: { "@type": "ImageObject", url: safeHttpUrl(cover) || `${BASE_URL}${PLACEHOLDER}` }, mainEntity: { "@type": "Place", name: p.cleanTitle, description: p.shortIntro || p.description.slice(0, 400), image: p.images, address: { "@type": "PostalAddress", streetAddress: p.address || p.district, addressLocality: "Hải Phòng", addressCountry: "VN" } } },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [ { "@type": "ListItem", position: 1, name: "Trang chủ", item: `${BASE_URL}/` }, { "@type": "ListItem", position: 2, name: project, item: `${BASE_URL}/?project=${encodeURIComponent(project)}` }, { "@type": "ListItem", position: 3, name: p.cleanTitle, item: canonicalUrl } ] },
  ];
  const body = `${header("property")}
  <main>
    <div class="container">
      <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Trang chủ</a><span>›</span><a href="/?project=${encodeURIComponent(project)}#listings">${esc(project)}</a><span>›</span><span>${esc(p.cleanTitle)}</span></nav>
      <div class="detail-top"><div><div class="detail-top__badges">${badges}</div><h1>${esc(p.cleanTitle)}</h1><div class="detail-top__location">⌖ ${esc([p.address, p.district].filter(Boolean).join(" · ") || project)}</div></div><a class="button button--outline button--small" href="/#listings">← Tất cả căn</a></div>
      <div class="detail-shell">
        <div>
          <div class="gallery"><div class="gallery-main"><img data-gallery-main src="${esc(cover)}" alt="${esc(p.cleanTitle)} tại ${esc(project)}" fetchpriority="high" referrerpolicy="no-referrer" data-image-fallback="${PLACEHOLDER}"></div>${thumbMarkup ? `<div class="gallery-thumbs" aria-label="Ảnh bất động sản">${thumbMarkup}</div>` : ""}</div>
          <div class="detail-content">
            <div>
              <section class="content-card"><h2>Thông tin bất động sản</h2><div class="property-description">${descriptionMarkup(p.description || p.shortIntro)}</div></section>
              <section class="content-card"><h2>Đặc điểm căn</h2>${listMarkup([p.propertyType, p.orientation ? `Hướng ${p.orientation}` : "", p.legalStatus, p.furnishing, p.yearBuilt ? `Năm xây dựng ${p.yearBuilt}` : ""].filter(Boolean))}</section>
              <section class="content-card"><h2>Tiện ích nội khu</h2>${listMarkup(p.amenities)}</section>
              <section class="content-card"><h2>Tiện ích lân cận</h2>${nearbyMarkup}</section>
              ${p.videoUrl ? `<section class="content-card"><h2>Video giới thiệu</h2><a class="button button--outline" href="${esc(p.videoUrl)}" target="_blank" rel="noopener noreferrer">Xem video ↗</a></section>` : ""}
            </div>
            <aside>
              <section class="content-card"><h2>Thông tin nhanh</h2><div class="detail-facts">${factMarkup}${lastUpdated}</div></section>
              <section class="content-card"><h2>Vị trí</h2><div class="location-box"><p>${esc([p.address, p.district].filter(Boolean).join(", ") || project)}</p><a class="text-link" href="${mapUrl}" target="_blank" rel="noopener noreferrer">Bản đồ ↗</a></div></section>
            </aside>
          </div>
        </div>
        <aside class="detail-panel">
          <div class="detail-price-label">Giá tham khảo</div><div class="detail-price">${esc(p.displayPriceRange)}</div>
          <div class="detail-facts">
            <div class="detail-fact"><span>Mã căn</span><strong>${esc(noEmoji(p.title).split(" ")[0] || p.slug)}</strong></div>
            <div class="detail-fact"><span>Dự án</span><strong>${esc(project)}</strong></div>
            <div class="detail-fact"><span>Diện tích đất</span><strong>${p.landAreaSqm ? `${esc(p.landAreaSqm)} m²` : "Đang cập nhật"}</strong></div>
            <div class="detail-fact"><span>Loại hình</span><strong>${esc(p.propertyType || "Đang cập nhật")}</strong></div>
          </div>
          <div class="detail-contact"><a class="button" data-site-tel href="tel:+84902024519">☎ Gọi <span data-site-phone>0902 024 519</span></a><a class="button button--gold" data-site-zalo href="https://zalo.me/84902024519" target="_blank" rel="noopener noreferrer">Nhắn tin Zalo ↗</a></div>
          <div class="agent-mini"><span class="agent-avatar">${esc((p.agentName || "L").trim().slice(0, 1).toUpperCase())}</span><div><strong>${esc(p.agentName || "LandNow")}</strong><small>Thông tin liên hệ bất động sản</small></div></div>
          <p class="disclaimer" style="color:#74837b">Giá và tình trạng căn có thể thay đổi. Vui lòng liên hệ để xác nhận trước khi giao dịch.</p>
        </aside>
      </div>
    </div>
    ${relatedHtml}
  </main>
  ${footer()}`;
  return layout({ title: seoName, description, canonicalPath: pathName, image: cover, body, jsonLd, type: "article" });
}

function notFoundPage() {
  const body = `${header()}<main class="container" style="min-height:58vh;display:grid;place-items:center;text-align:center;padding:70px 0"><div><div class="section-kicker">404 · Không tìm thấy trang</div><h1 style="font-family:Georgia,serif;font-size:48px;font-weight:500">Trang này không tồn tại</h1><p style="color:#64736e">Đường dẫn có thể đã thay đổi hoặc bất động sản không còn trong danh sách hiện tại.</p><a class="button" href="/">Về trang chủ</a></div></main>${footer()}`;
  return layout({ title: "Không tìm thấy trang | LandNow", description: "Trang bạn đang tìm không tồn tại.", canonicalPath: "/404.html", body, jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: "Không tìm thấy trang" } });
}

function sitemap(properties) {
  const entries = [
    `<url><loc>${BASE_URL}/</loc>${properties.some((p) => p.updatedAt) ? `<lastmod>${xmlEsc(properties.map((p) => p.updatedAt).filter(Boolean).sort().at(-1))}</lastmod>` : ""}</url>`,
    ...properties.map((p) => {
      const images = p.images.slice(0, 20).map((src) => `<image:image><image:loc>${xmlEsc(src)}</image:loc><image:title>${xmlEsc(p.cleanTitle)}</image:title></image:image>`).join("");
      return `<url><loc>${BASE_URL}/properties/${xmlEsc(p.slug)}/</loc>${p.updatedAt ? `<lastmod>${xmlEsc(p.updatedAt)}</lastmod>` : ""}${images}</url>`;
    }),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.map((item) => `  ${item}`).join("\n")}\n</urlset>\n`;
}

async function writeFile(filePath, contents) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, contents, "utf8");
}

async function buildSite(properties) {
  if (!properties.length) throw new Error("No valid property listings were found. Check the workbook's title column and data rows.");
  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(DIST, { recursive: true });
  await fs.mkdir(path.join(DIST, "assets"), { recursive: true });
  await fs.copyFile(path.join(ROOT, "src/css/site.css"), path.join(DIST, "assets/site.css"));
  await fs.copyFile(path.join(ROOT, "src/js/site.js"), path.join(DIST, "assets/site.js"));
  await fs.copyFile(path.join(ROOT, "src/site-config.js"), path.join(DIST, "assets/site-config.js"));
  await fs.copyFile(path.join(ROOT, "src/assets/favicon.png"), path.join(DIST, "favicon.png"));
  await fs.copyFile(path.join(ROOT, "src/assets/no-photo.svg"), path.join(DIST, "assets/no-photo.svg"));
  await writeFile(path.join(DIST, "index.html"), homePage(properties));
  await writeFile(path.join(DIST, "404.html"), notFoundPage());
  await writeFile(path.join(DIST, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${BASE_URL}/sitemap.xml\n`);
  await writeFile(path.join(DIST, "sitemap.xml"), sitemap(properties));
  await writeFile(path.join(DIST, "CNAME"), "www.vinduongkinh.com\n");
  await writeFile(path.join(DIST, ".nojekyll"), "");
  await writeFile(path.join(DIST, "data/properties.json"), JSON.stringify(properties, null, 2));
  for (const property of properties) {
    await writeFile(path.join(DIST, "properties", property.slug, "index.html"), propertyPage(property, properties));
  }
  console.log(`Built ${properties.length} static property page(s) in ${path.relative(ROOT, DIST)}/.`);
  console.log(`Homepage: ${path.join(DIST, "index.html")}`);
  console.log(`Sitemap: ${path.join(DIST, "sitemap.xml")}`);
}

async function main() {
  const jsonInput = process.argv.find((arg) => arg.endsWith(".json"));
  let properties;
  if (jsonInput) {
    const input = JSON.parse(await fs.readFile(path.resolve(jsonInput), "utf8"));
    properties = Array.isArray(input) && Array.isArray(input[0]?.images) ? input : normalizeRows(Array.isArray(input) ? input : (input.rows || input));
    console.log(`Loaded ${properties.length} normalized listing(s) from JSON test input.`);
  } else {
    const workbookPath = path.join(ROOT, "LandNow.xlsx");
    await fs.access(workbookPath).catch(() => { throw new Error("LandNow.xlsx is missing. Put the workbook in the project root next to package.json."); });
    properties = await readWorkbook(workbookPath);
  }
  await buildSite(properties);
}

main().catch((error) => {
  console.error(`\nBuild failed: ${error.stack || error.message}`);
  process.exitCode = 1;
});
