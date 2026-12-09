# GitHub Pages deployment troubleshooting

This project builds the website from `LongNguyen.xlsx` and publishes the generated `dist/` folder to GitHub Pages.

## Current workflow design

The workflow deliberately uses **two separate jobs**:

1. `build` installs Node.js 24 dependencies, generates `dist/`, checks that the homepage, robots file, sitemap and property pages exist, then uploads an artifact named `github-pages`.
2. `deploy` waits for the build job (`needs: build`) and deploys the artifact named `github-pages`.

This prevents the artifact-visibility race that can occur when `upload-pages-artifact` and `deploy-pages` run back-to-back in one job. The artifact name is explicitly set to `github-pages` in both the upload and deploy steps.

## One-time repository setup

1. Open the repository on GitHub.
2. Open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Confirm the repository allows GitHub Actions to run.
5. Open **Actions → Build and publish LONG NGUYEN → Run workflow**, select `main`, and run it.

You need repository admin/maintainer permission. GitHub Pages on a GitHub Free account requires a public repository.

## “Node.js 20 is deprecated”

The workflow uses Node.js 24-compatible major versions:

- `actions/checkout@v5`
- `actions/setup-node@v5` with `node-version: 24`
- `actions/configure-pages@v6`
- `actions/upload-pages-artifact@v5`
- `actions/deploy-pages@v5`

## “Get Pages site failed”

`actions/configure-pages` reads the repository's Pages configuration. If Pages has not been enabled, GitHub may return `Not Found`. Enable Pages once using **Settings → Pages → Source → GitHub Actions**.

The build job requests `pages: read` for the Pages configuration lookup. The deploy job requests `pages: write` and `id-token: write` for deployment.

The `enablement: true` input is not a shortcut with the default `GITHUB_TOKEN`: enabling Pages through that input requires a separate Personal Access Token or GitHub App token with elevated permissions. Manually enabling Pages once in repository Settings is simpler.

## “No artifacts named github-pages were found”

The workflow uploads and deploys the same artifact name, `github-pages`, in separate jobs. The deploy job has `needs: build`, so it cannot start until the build job—including artifact upload—has completed.

When replacing the old workflow, make sure there is only one active Pages workflow deploying this site. Remove or disable any older workflow that also runs `actions/deploy-pages` to avoid competing deployments.

## Re-run after replacing the workflow

1. Replace `.github/workflows/deploy.yml` in the repository with the file from this package.
2. Commit and push to `main`, or manually run the workflow from the Actions tab.
3. Open the workflow run. First, the `build` job should complete successfully. Then the `deploy` job should start.
4. After both jobs show green checks, visit `https://www.vinduongkinh.com/`.

If the build job fails, open it and read the first failed step. If the deploy job fails, copy the full deploy error message for further diagnosis.
