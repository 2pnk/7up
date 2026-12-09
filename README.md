# LONG NGUYEN · www.vinduongkinh.com

A static Vietnamese real-estate listings website branded **LONG NGUYEN**. The public description is **Mua Bán Chuyển Nhượng Bất Động Sản Hải Phòng**. The source of truth is the Excel workbook named **`LongNguyen.xlsx`** in this project root.

The website is generated as plain HTML pages. The homepage and every property detail page are built before publishing, so visitors and search engines can read the listing text without waiting for browser-side spreadsheet loading.

## Homepage experience

The homepage follows the listing-first layout of the supplied Vinhomes reference site. There is **no hero/banner section**: visitors see the property search and filters immediately below the compact header, followed by the live result count and property cards.

- Search by listing code, title, project, location, amenities, legal information, orientation, or description.
- Tap project chips to switch between all projects, Vin Dương Kinh, and Vin Vũ Yên.
- Tap price chips for the ranges under 3, 3–10, 10–30, 30–60, 60–100, and over 100 billion VND.
- Tap property-type chips for the property types found in the workbook.
- Open **Bộ lọc** for availability and land-area filters.
- Sort by estimated price per square metre, featured listings, update date, price, or land area. The price-per-square-metre figure is calculated from `price_min` and `land_area_sqm`, so treat it as an indicative comparison rather than a confirmed transaction price.
- On phones, filter chips scroll horizontally and listing cards switch to a compact image-and-details layout.

These controls are generated from the Excel data at build time and filter the pre-rendered cards in the browser; no Google Sheets, Supabase, or external database service is used.

## The easy way to update property listings

You only need to update one file: **`LongNguyen.xlsx`**.

1. Open `LongNguyen.xlsx` on your computer.
2. Edit the property rows in the `Sheet1` worksheet. Keep the first row (column headers) unchanged. You can add new property rows at the bottom.
3. Save the workbook with exactly the same name: `LongNguyen.xlsx`.
4. Open your GitHub repository and upload the replacement `LongNguyen.xlsx` to the repository's top level. Confirm **Commit changes**.
5. GitHub automatically runs the workflow named **Build and publish LONG NGUYEN**. It reads the workbook, regenerates the site, and publishes it.
6. Open the **Actions** tab. Wait for the latest run to show a green check mark, then visit `https://www.vinduongkinh.com`.

You do not need to edit generated HTML, `dist`, the sitemap, or the robots file. Those files are rebuilt from the workbook on every publish.

### Important workbook rules

- Keep the main worksheet named `Sheet1` or `Properties`. The build script can also read the first worksheet if neither name exists.
- Row 1 must contain the column names. Do not merge the header cells or add a title row above them.
- Every listing should have a unique `id` and a non-empty `title`.
- Keep the column names as they are in the supplied workbook. Add new columns only when needed; existing columns remain supported.
- For multiple photo URLs, put the direct image URLs in `image_urls`, separated by commas. Use complete `https://...` image links.
- Use `is_featured` and `is_highlight` values such as `TRUE` or `FALSE`.
- `price_min` and `price_max` can be stored as VND values (for example `41251000000`) or as billions (for example `41.25`). `display_price_range` is the exact price label shown on the website.
- `land_area_sqm` is shown as land area. `area_sqm` is shown as built/construction area.
- The `Inquiries` worksheet is not read by the website. The site does not write visitor enquiries into Excel or into an online spreadsheet. Contact buttons open the phone dialer or Zalo.

## Publish it on GitHub Pages

### Important: enable Pages once before the first deployment

The workflow builds the site in one job and deploys it in a second job. GitHub requires Pages to be enabled for the repository before the first deployment. This is a one-time setting and cannot be switched on by the default `GITHUB_TOKEN`.

1. Open your repository on GitHub.
2. Select **Settings → Pages**. (You need repository admin or maintainer permission.)
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Save the setting if GitHub displays a Save button.
5. Open **Actions → Build and publish LONG NGUYEN → Run workflow**. Choose `main`, then run it.

If this one-time Pages setting is missing, the `Configure GitHub Pages` step can stop with **Get Pages site failed** or **Not Found**. This is not caused by the Excel file or the website build.


### 1. Upload the project

1. Create a new GitHub repository. On a Free account, make it **Public** for GitHub Pages.
2. Extract the ZIP you received.
3. Upload the contents of the extracted project folder to the **root** of the repository (not the ZIP file itself and not an extra nested folder).
4. Make sure `LongNguyen.xlsx`, `package.json`, `scripts/`, `src/`, and `.github/workflows/deploy.yml` are at the repository root/paths shown here.
5. The workflow is set to deploy from the `main` branch and uses Node.js 24-compatible GitHub Actions. If your repository's default branch is named something else, update the branch name in `.github/workflows/deploy.yml`.

### 2. Enable GitHub Pages deployment

1. Open the repository on GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Open the **Actions** tab and run **Build and publish LONG NGUYEN** if it has not started automatically.

### 3. Connect `www.vinduongkinh.com`

First, add the custom domain in GitHub, then set the DNS records with the company where you bought the domain.

In your repository, open **Settings → Pages → Custom domain**, enter:

`www.vinduongkinh.com`

Click **Save**. Then add these DNS records at your domain provider:

| Type | Host / Name | Value |
|---|---|---|
| CNAME | `www` | `YOUR-GITHUB-USERNAME.github.io` |
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |

Replace `YOUR-GITHUB-USERNAME` with the GitHub account or organization that owns the site. Do **not** add the repository name to the CNAME target. If your DNS provider uses a different label for the root domain, use its equivalent of `@`.

The four `A` records let the root domain (`vinduongkinh.com`) reach GitHub Pages; the `www` CNAME points directly to the GitHub Pages hostname. With both configured and `www.vinduongkinh.com` set as the custom domain, GitHub Pages can redirect the root domain to `www`. DNS changes may take up to 24 hours to propagate. Once GitHub makes it available, return to **Settings → Pages** and turn on **Enforce HTTPS**.

GitHub Pages uses the custom-domain setting in the repository. The included `CNAME` file is retained as a reference, but the GitHub Actions deployment is not configured by that file alone.

## Build the website on your own computer (optional)

You only need this if you want to check the generated site before publishing.

1. Install Node.js 22 or newer.
2. Open a terminal in the project folder.
3. Run:

   ```bash
   npm install
   npm run build
   ```

4. The finished website will be inside the `dist/` folder.

To preview it locally, run a static web server from the project folder:

```bash
python -m http.server 8080 --directory dist
```

Then open `http://localhost:8080` in your browser.

## What the build creates

- `dist/index.html` — searchable and filterable property index.
- `dist/properties/<listing-slug>/index.html` — a separate, crawlable page for each property.
- `dist/robots.txt` — allows public crawling and points crawlers to the sitemap.
- `dist/sitemap.xml` — includes the homepage, individual property URLs, update dates when provided, and listing photos.
- `dist/404.html` — a simple not-found page.
- `dist/data/properties.json` — public, normalized data used as a readable build output.
- `dist/CNAME` — the preferred website hostname.

## Edit the contact details

The public contact number is **0902024519**. Phone links use `tel:+84902024519`, and Zalo links use `https://zalo.me/84902024519`. These are configured in `src/site-config.js`; the workbook `agent_phone` column is normalized to the same mobile during each build. Commit any contact update to GitHub to publish it.

## Important notes

- This is a static website. It has no server, login, database write access, or visitor enquiry form.
- The public website displays property information and contact details from the workbook. Do not put private notes, customer data, identity documents, or confidential information in the workbook.
- Images are loaded from the URLs stored in `image_urls`. If a third-party image host removes a photo or blocks hotlinking, replace that URL in the workbook with a working public image URL.
- Search-engine optimization includes crawlable listing pages, page-specific titles and descriptions, canonical URLs, Open Graph metadata, structured data, `robots.txt`, and an XML sitemap. These are technical foundations, not a guarantee of ranking or indexing.
- Review price, availability, and legal information before publishing. The website adds a reminder that listing data should be reconfirmed before a transaction.

## Project structure

```text
.
├── .github/workflows/deploy.yml
├── DEPLOYMENT-FIX.md
├── LongNguyen.xlsx
├── CNAME
├── package.json
├── scripts/build.mjs
├── src/
│   ├── assets/
│   │   ├── favicon.png
│   │   └── no-photo.svg
│   ├── css/site.css
│   ├── js/site.js
│   └── site-config.js
└── dist/                  # generated output; do not edit by hand
```


## Troubleshooting deployment

### “Node.js 20 is deprecated”

The workflow uses Node.js 24-compatible action versions: `actions/checkout@v5`, `actions/setup-node@v5`, `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5`, and `actions/deploy-pages@v5`. Replace `.github/workflows/deploy.yml` in your repository with the version in this package, then commit and push.

### “Get Pages site failed”

1. Confirm **Settings → Pages → Build and deployment → Source** is set to **GitHub Actions**.
2. Confirm you have repository admin/maintainer permission and that GitHub Pages is available for this repository and plan. On GitHub Free, the repository must be public.
3. In **Settings → Actions → General → Workflow permissions**, allow the workflow to run. The workflow itself requests `contents: read`, `pages: write`, and `id-token: write`.
4. Re-run the workflow from **Actions → Build and publish LONG NGUYEN → Run workflow**.

The `enablement: true` option in `actions/configure-pages` is not a shortcut with the default `GITHUB_TOKEN`: GitHub requires a separate Personal Access Token with the necessary repository/Pages permissions, or a GitHub App token with administration and Pages write permissions. For a non-technical setup, enabling Pages once in **Settings → Pages** is the simplest and safer method.

If the error text ends with **Resource not accessible by integration**, check repository access and Pages permissions. If it ends with **Not Found**, Pages is usually not enabled yet or the selected publishing source is not GitHub Actions.


### “No artifacts named `github-pages` were found”

The workflow is structured as two separate jobs to avoid a GitHub artifact-visibility race: `build` generates the website and uploads an artifact named `github-pages`; `deploy` has `needs: build` and deploys that same named artifact only after the build job is complete. The upload step and deployment step both explicitly use the name `github-pages`. Replace the entire `.github/workflows/deploy.yml` file rather than copying only individual lines. Also disable any older workflow that deploys this same Pages site. See `DEPLOYMENT-FIX.md` for the exact steps.
