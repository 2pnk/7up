# LONG NGUYEN homepage UI update

This version updates the homepage to a listing-first layout based on the supplied reference at https://vinhomes.lovable.app/.

## What changed

- Removed the large hero/banner area. The homepage opens with the compact header, search and filters.
- Added live keyword search across listing codes, titles, project names, location, amenities and descriptions.
- Added quick filter chips for project, price band and property type.
- Added a collapsible advanced filter for availability and land area.
- Added sorting by estimated price per square metre, featured status, update date, total price and land area.
- Added a live count of visible matches and total matches, plus a load-more control.
- Changed phone layouts to horizontally scrollable filter rows and compact listing cards with the photo beside the key details.
- Preserved the Excel-powered static build, individual property pages, SEO metadata, `robots.txt`, `sitemap.xml`, custom domain and the two-job GitHub Pages workflow.

## Update the site

Edit `LongNguyen.xlsx`, save it with the same filename, and commit the replacement workbook to the repository. GitHub Actions rebuilds the homepage and property pages from that workbook. Do not edit `dist/` manually; it is generated during each build.
