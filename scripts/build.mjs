import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const BASE_URL = "https://www.vinduongkinh.com";
const SITE_NAME = "LONG NGUYEN";
const SITE_TITLE = "LONG NGUYEN | Mua Bán Chuyển Nhượng Bất Động Sản Hải Phòng";
const SITE_DESCRIPTION = "Mua Bán Chuyển Nhượng Bất Động Sản Hải Phòng";
const PUBLIC_PHONE = "0902024519";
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
    if (usedIds.has(id)) throw new Error(`Duplicate listing id "${id}". Make IDs unique in LongNguyen.xlsx.`);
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
      isSold,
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
      description: clean(get("description")).replace(/(?<!\d)0902[ .-]?024[ .-]?519(?!\d)/g, PUBLIC_PHONE),
      images: imageUrls,
      videoUrl,
      agentName: clean(get("agent_name")),
      agentPhone: PUBLIC_PHONE,
      updatedAt,
      isFeatured: asBool(get("is_featured")),
      isHighlight: asBool(get("is_highlight")),
    };
    properties.push(property);
  }

  return properties;
}

async function readWorkbook(filePath) {
  if (!filePath) throw new Error("LongNguyen.xlsx was not found in the project root.");
  const XLSXModule = await import("xlsx");
  const XLSX = XLSXModule.default || XLSXModule;
  const workbook = XLSX.readFile(filePath, { cellDates: true });
  const preferred = workbook.Sheets.Properties || workbook.Sheets.Sheet1;
  const sheet = preferred || workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new Error("No worksheet found in LongNguyen.xlsx.");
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
  const area = p.landAreaSqm ? `${esc(p.landAreaSqm)} m²` : (p.areaSqm ? `${esc(p.areaSqm)} m² xây dựng` : "Diện tích liên hệ");
  const floor = p.floors ? `${esc(p.floors)} tầng` : "";
  const cleanCode = noEmoji(p.title).match(/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/)?.[0] || "";
  const pricePerSqm = p.priceMinVnd && num(p.landAreaSqm) ? p.priceMinVnd / num(p.landAreaSqm) / 1_000_000 : null;
  const pricePerSqmLabel = pricePerSqm ? `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(pricePerSqm)} triệu/m²` : "";
  const badges = [
    p.isHighlight ? '<span class="listing-badge listing-badge--hot">HOT DEAL</span>' : (p.isFeatured ? '<span class="listing-badge listing-badge--featured">Nổi bật</span>' : ""),
    p.isSold ? '<span class="listing-badge listing-badge--muted">Đã giao dịch</span>' : (p.isAvailable ? '<span class="listing-badge listing-badge--status">Còn hàng</span>' : '<span class="listing-badge listing-badge--muted">Liên hệ xác nhận</span>'),
  ].filter(Boolean).join("");
  const searchText = [p.title, p.shortIntro, p.propertyType, p.address, p.district, p.city, p.legalStatus, p.orientation, p.amenities.join(" "), p.nearby.join(" "), p.description].join(" ").toLocaleLowerCase("vi");
  return `
    <article class="property-card" data-property-card data-search="${esc(searchText)}" data-project="${esc(p.city || "Hải Phòng")}" data-type="${esc(p.propertyType)}" data-available="${p.isAvailable ? "1" : "0"}" data-sold="${p.isSold ? "1" : "0"}" data-featured="${p.isFeatured || p.isHighlight ? "1" : "0"}" data-price-min="${p.priceMin ?? ""}" data-price-max="${p.priceMax ?? p.priceMin ?? ""}" data-price-per-sqm="${pricePerSqm ?? ""}" data-land-area="${num(p.landAreaSqm) ?? 0}" data-updated="${esc(p.updatedAt)}">
      <a class="property-card__media" href="/properties/${esc(p.slug)}/" aria-label="Xem chi tiết ${esc(p.cleanTitle)}">
        <img src="${esc(image)}" alt="${esc(p.cleanTitle)} tại ${esc(project)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-image-fallback="${PLACEHOLDER}">
        <span class="property-card__badges">${badges}</span>
        ${cleanCode ? `<span class="property-card__code">${esc(cleanCode)}</span>` : ""}
      </a>
      <div class="property-card__body">
        <div class="property-card__location"><span aria-hidden="true">⌖</span>${esc(project)}</div>
        <h3><a href="/properties/${esc(p.slug)}/">${esc(p.cleanTitle)}</a></h3>
        <p class="property-card__intro">${esc(p.shortIntro || p.address || "Liên hệ để nhận thông tin chi tiết.")}</p>
        <div class="property-card__price-line"><div class="property-card__price">${esc(p.displayPriceRange)}</div>${pricePerSqmLabel ? `<div class="property-card__unit-price">~${esc(pricePerSqmLabel)}</div>` : ""}</div>
        <div class="property-card__facts">
          <span class="property-card__fact"><span aria-hidden="true">▧</span>${area}</span>
          ${floor ? `<span class="property-card__fact"><span aria-hidden="true">⌂</span>${floor}</span>` : ""}
          ${p.orientation ? `<span class="property-card__fact"><span aria-hidden="true">◇</span>${esc(p.orientation)}</span>` : ""}
        </div>
        <div class="property-card__bottom">
          <span class="property-card__type">${esc(p.propertyType || "Bất động sản")}</span>
          <a class="text-link" href="/properties/${esc(p.slug)}/">Chi tiết <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </article>`;
}

function header(active = "home") {
  return `
  <div class="topline"><div class="container topline__inner"><span>MUA BÁN CHUYỂN NHƯỢNG BẤT ĐỘNG SẢN HẢI PHÒNG</span><a data-site-tel href="tel:+84902024519">Hotline: <span data-site-phone>0902024519</span></a></div></div>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/" aria-label="LONG NGUYEN - Trang chủ">
        <img class="brand__mark" src="/favicon.png" alt="" width="42" height="42">
        <span><span class="brand__name">LONG NGUYEN</span><span class="brand__tag">Mua Bán Chuyển Nhượng Bất Động Sản Hải Phòng</span></span>
      </a>
      <nav class="main-nav" data-main-nav aria-label="Điều hướng chính">
        <a href="/" ${active === "home" ? 'aria-current="page"' : ""}>Trang chủ</a>
        <a href="/?project=${encodeURIComponent("Vin Vũ Yên")}#listings">Vin Vũ Yên</a>
        <a href="/?project=${encodeURIComponent("Vin Dương Kinh")}#listings">Vin Dương Kinh</a>
        <a href="/#contact">Liên hệ</a>
      </nav>
      <div class="header-actions"><a class="button button--small" data-site-tel href="tel:+84902024519">☎ <span data-site-phone>0902024519</span></a><button class="menu-toggle" type="button" data-menu-toggle aria-label="Mở menu" aria-expanded="false">☰</button></div>
    </div>
  </header>`;
}

function footer() {
  return `
  <footer class="site-footer" id="contact">
    <div class="container">
      <div class="footer-grid">
        <div><div class="footer-brand">LONG NGUYEN</div><p class="footer-copy">Mua Bán Chuyển Nhượng Bất Động Sản Hải Phòng. Kết nối để nhận thông tin căn, giá tham khảo và lịch xem thực tế tại Vũ Yên và Dương Kinh.</p><p class="disclaimer">LONG NGUYEN là kênh giới thiệu thông tin bất động sản độc lập, không phải website chính thức của Vinhomes. Tên dự án và nhãn hiệu thuộc quyền sở hữu của các chủ thể tương ứng.</p></div>
        <div><div class="footer-title">Khu vực</div><div class="footer-links"><a href="/?project=${encodeURIComponent("Vin Vũ Yên")}#listings">Vinhomes Royal Island · Vũ Yên</a><a href="/?project=${encodeURIComponent("Vin Dương Kinh")}#listings">Vinhomes Golden City · Dương Kinh</a><a href="/#listings">Tất cả bất động sản</a></div></div>
        <div><div class="footer-title">Liên hệ</div><div class="footer-links"><a data-site-tel href="tel:+84902024519">Hotline: <span data-site-phone>0902024519</span></a><a data-site-zalo href="https://zalo.me/84902024519" target="_blank" rel="noopener noreferrer">Nhắn tin Zalo</a><a data-site-zalo href="https://zalo.me/84902024519" target="_blank" rel="noopener noreferrer">Liên hệ qua Zalo</a></div></div>
      </div>
      <div class="footer-bottom"><span>© ${new Date().getUTCFullYear()} LONG NGUYEN. All rights reserved.</span><span>Website: www.vinduongkinh.com</span></div>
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
  <meta name="google-site-verification" content="D9TFmaW_d9XPMJr_t5y1rMdKAb_nB0PljaMLP-GuLlc" />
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
  const sorted = [...properties].sort((a, b) => Number(b.isFeatured || b.isHighlight) - Number(a.isFeatured || a.isHighlight) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const projects = [...new Set(properties.map((p) => p.city || "Hải Phòng").filter(Boolean))].sort();
  const knownTypeOrder = ["BT Song Lập", "BT Tứ Lập", "BT Đơn Lập", "Liền Kề", "Liền Kề Xẻ Khe"];
  const types = [...new Set(properties.map((p) => p.propertyType).filter(Boolean))].sort((a, b) => {
    const ai = knownTypeOrder.indexOf(a), bi = knownTypeOrder.indexOf(b);
    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi) || a.localeCompare(b, "vi");
  });
  const cards = sorted.map(cardMarkup).join("\n");
  const projectChips = [`<button class="filter-chip is-active" type="button" data-filter-chip data-filter-group="project" data-filter-value="all" aria-pressed="true">Tất cả dự án</button>`, ...projects.map((p) => `<button class="filter-chip" type="button" data-filter-chip data-filter-group="project" data-filter-value="${esc(p)}" aria-pressed="false">${esc(p)}</button>`)].join("");
  const priceChips = [
    ["all", "Tất cả mức giá"], ["under3", "Dưới 3 tỷ"], ["3to10", "3 – 10 tỷ"], ["10to30", "10 – 30 tỷ"],
    ["30to60", "30 – 60 tỷ"], ["60to100", "60 – 100 tỷ"], ["over100", "Trên 100 tỷ"],
  ].map(([value, label], i) => `<button class="filter-chip${i === 0 ? " is-active" : ""}" type="button" data-filter-chip data-filter-group="price" data-filter-value="${value}" aria-pressed="${i === 0 ? "true" : "false"}">${label}</button>`).join("");
  const typeChips = [`<button class="filter-chip is-active" type="button" data-filter-chip data-filter-group="type" data-filter-value="all" aria-pressed="true">Tất cả loại hình</button>`, ...types.map((p) => `<button class="filter-chip" type="button" data-filter-chip data-filter-group="type" data-filter-value="${esc(p)}" aria-pressed="false">${esc(p)}</button>`)].join("");
  const cover = sorted.find((p) => p.images.length)?.images[0] || "";
  const itemList = sorted.map((p, index) => ({ "@type": "ListItem", position: index + 1, name: p.cleanTitle, url: `${BASE_URL}/properties/${p.slug}/` }));
  const jsonLd = [
    { "@context": "https://schema.org", "@type": "RealEstateAgent", name: SITE_NAME, url: `${BASE_URL}/`, telephone: "+84902024519", areaServed: [{ "@type": "City", name: "Hải Phòng" }, "Vinhomes Royal Island", "Vinhomes Golden City"], description: SITE_DESCRIPTION },
    { "@context": "https://schema.org", "@type": "ItemList", name: "Danh sách bất động sản của LONG NGUYEN tại Hải Phòng", numberOfItems: sorted.length, itemListElement: itemList },
  ];
  const body = `${header("home")}
  <main>
    <section class="directory container" aria-label="Tìm kiếm và lọc bất động sản">
      <div class="directory-heading">
        <div class="directory-heading__eyebrow">QUỸ CĂN CHUYỂN NHƯỢNG · HẢI PHÒNG</div>
        <h1>Danh sách bất động sản Vinhomes</h1>
        <p>Tìm nhanh căn phù hợp tại Vũ Yên và Dương Kinh.</p>
      </div>
      <div class="filter-panel">
        <label class="listing-search" for="listing-search">
          <span class="listing-search__icon" aria-hidden="true">⌕</span>
          <input id="listing-search" type="search" placeholder="Tìm theo mã căn, dự án, khu vực, tiện ích…" autocomplete="off" aria-label="Tìm theo mã căn, dự án, khu vực, tiện ích">
          <button class="listing-search__clear" type="button" data-clear-search aria-label="Xóa từ khóa" hidden>×</button>
        </label>
        <div class="quick-filter">
          <div class="quick-filter__label">DỰ ÁN</div>
          <div class="quick-filter__chips" role="group" aria-label="Lọc theo dự án">${projectChips}</div>
        </div>
        <div class="quick-filter">
          <div class="quick-filter__label">KHOẢNG GIÁ</div>
          <div class="quick-filter__chips" role="group" aria-label="Lọc theo khoảng giá">${priceChips}</div>
        </div>
        <div class="quick-filter quick-filter--last">
          <div class="quick-filter__label">LOẠI HÌNH</div>
          <div class="quick-filter__chips" role="group" aria-label="Lọc theo loại hình">${typeChips}</div>
        </div>
        <div class="filter-panel__bottom">
          <button class="advanced-toggle" type="button" data-advanced-toggle aria-expanded="false" aria-controls="advanced-filters"><span aria-hidden="true">☷</span> Bộ lọc <span class="advanced-toggle__chevron" aria-hidden="true">⌄</span></button>
          <div class="sort-control"><label for="filter-sort">Sắp xếp</label><select id="filter-sort"><option value="unit-asc">Giá/m² tốt nhất</option><option value="featured">Nổi bật trước</option><option value="newest">Mới cập nhật</option><option value="price-asc">Giá thấp đến cao</option><option value="price-desc">Giá cao đến thấp</option><option value="area-desc">Diện tích lớn nhất</option></select></div>
        </div>
        <div class="advanced-filters" id="advanced-filters" data-advanced-panel hidden>
          <div class="advanced-field"><label for="filter-status">Tình trạng</label><select id="filter-status"><option value="all">Tất cả tình trạng</option><option value="available">Còn hàng</option><option value="other">Liên hệ xác nhận</option><option value="sold">Đã giao dịch</option></select></div>
          <div class="advanced-field"><label for="filter-area">Diện tích đất</label><select id="filter-area"><option value="all">Tất cả diện tích</option><option value="under150">Dưới 150 m²</option><option value="150to300">150 – 300 m²</option><option value="300to500">300 – 500 m²</option><option value="over500">Trên 500 m²</option></select></div>
          <button class="reset-filters" type="button" data-reset-filters>Xóa tất cả bộ lọc</button>
        </div>
      </div>
    </section>
    <section class="section listing-section" id="listings" aria-labelledby="listings-title"><div class="container">
      <div class="listing-results-head">
        <div><h2 id="listings-title">Bất động sản đang chào bán</h2><p class="result-meta" data-results-summary>Đang hiển thị <strong data-visible-count>${Math.min(12, properties.length)}</strong> / <strong data-result-count>${properties.length}</strong> căn phù hợp <span>(${properties.length} tổng số)</span></p></div>
        <div class="listing-results-head__note">Giá và tình trạng được cập nhật thường xuyên</div>
      </div>
      <div class="property-grid" data-property-grid>${cards}</div>
      <div class="empty-state" data-empty-state><strong>Chưa tìm thấy căn phù hợp</strong>Thử đổi từ khóa hoặc xóa bớt bộ lọc để xem thêm kết quả.</div>
      <div class="load-more-wrap"><button class="button button--outline load-more" type="button" data-load-more hidden>Xem thêm bất động sản ↓</button></div>
    </div></section>
    <section class="directory-contact"><div class="container directory-contact__inner"><div><strong>Cần tìm căn theo ngân sách?</strong><p>Gửi nhu cầu để được hỗ trợ tra cứu quỹ căn phù hợp.</p></div><a class="button" data-site-zalo href="https://zalo.me/84902024519" target="_blank" rel="noopener noreferrer">Nhắn tin Zalo ↗</a></div></section>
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
  const seoName = `${p.cleanTitle} tại ${project} | LONG NGUYEN`;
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
          <div class="detail-contact"><a class="button" data-site-tel href="tel:+84902024519">☎ Gọi <span data-site-phone>0902024519</span></a><a class="button button--gold" data-site-zalo href="https://zalo.me/84902024519" target="_blank" rel="noopener noreferrer">Nhắn tin Zalo ↗</a></div>
          <div class="agent-mini"><span class="agent-avatar">${esc((p.agentName || "L").trim().slice(0, 1).toUpperCase())}</span><div><strong>${esc(p.agentName || "LONG NGUYEN")}</strong><small>Thông tin liên hệ bất động sản</small></div></div>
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
  return layout({ title: "Không tìm thấy trang | LONG NGUYEN", description: "Trang bạn đang tìm không tồn tại.", canonicalPath: "/404.html", body, jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: "Không tìm thấy trang" } });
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
    const workbookPath = path.join(ROOT, "LongNguyen.xlsx");
    await fs.access(workbookPath).catch(() => { throw new Error("LongNguyen.xlsx is missing. Put the workbook in the project root next to package.json."); });
    properties = await readWorkbook(workbookPath);
  }
  await buildSite(properties);
}

main().catch((error) => {
  console.error(`\nBuild failed: ${error.stack || error.message}`);
  process.exitCode = 1;
});
