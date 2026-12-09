# SEO and custom-domain checklist

## Before the first publish

- [ ] `LongNguyen.xlsx` is at the repository root.
- [ ] Listing IDs are unique and listing titles are not blank.
- [ ] Each listing has a useful `short_intro` and a complete `description` where available.
- [ ] The first image in `image_urls` is the intended cover image.
- [ ] Price, availability, area and legal-status values have been checked.
- [ ] GitHub Pages is enabled and its source is set to **GitHub Actions** (one-time repository setting).
- [ ] Repository Pages settings contain `www.vinduongkinh.com`.
- [ ] DNS has the `www` CNAME and the four apex A records.
- [ ] HTTPS is enabled after the certificate becomes available.

## After publishing

- [ ] Open the homepage and test search, project filters, property-type filters, sorting, and contact links.
- [ ] Open at least one detail page directly in a new browser tab.
- [ ] Open `https://www.vinduongkinh.com/robots.txt`.
- [ ] Open `https://www.vinduongkinh.com/sitemap.xml`.
- [ ] Add the site in Google Search Console and submit `https://www.vinduongkinh.com/sitemap.xml`.
- [ ] Use URL Inspection in Search Console to request indexing for the homepage and important property pages.

## When a property is no longer available

Update the `status` value in `LongNguyen.xlsx` and rebuild. Do not leave a listing marked available if it has already been sold or withdrawn. If the listing should no longer be public, remove that row from the workbook; its static page and sitemap entry will be removed at the next build.
