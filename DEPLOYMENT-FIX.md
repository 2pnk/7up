# Fixing the first GitHub Pages deployment

This package now uses GitHub Actions that support Node.js 24:

- `actions/checkout@v5`
- `actions/setup-node@v5` with `node-version: 24`
- `actions/configure-pages@v6`
- `actions/upload-pages-artifact@v5`
- `actions/deploy-pages@v5`

## One-time repository setup

1. Open the repository on GitHub.
2. Open **Settings → Pages**.
3. In **Build and deployment**, set **Source** to **GitHub Actions**.
4. Open **Actions** and run **Build and publish LandNow** manually.

You need repository admin/maintainer permission. GitHub Pages on a GitHub Free account requires a public repository.

## Why “Get Pages site failed” appears

`actions/configure-pages` asks GitHub's Pages API for the repository's Pages site. If Pages has not been enabled, GitHub returns `Not Found`. This happens before the deployment step and is not a problem with `LandNow.xlsx`.

The workflow uses the standard `GITHUB_TOKEN` with `pages: write` and `id-token: write`. The `enablement: true` input cannot create Pages using that default token. It requires a separate Personal Access Token or GitHub App token with elevated permissions. For a simple setup, enable Pages manually once in Settings as described above.

If the API error is `Resource not accessible by integration` rather than `Not Found`, verify the account has sufficient repository permissions, that the repository allows GitHub Actions, and that the Pages feature is available for the repository/plan.

## After changing the repository setting

Go to **Actions → Build and publish LandNow → Run workflow**, choose `main`, and start the workflow. Later changes to `LandNow.xlsx` on `main` deploy automatically.
