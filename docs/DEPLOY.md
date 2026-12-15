# Deploying

Poet builds to a folder of static files (`dist/`). Any static host can serve
it. It must be served over HTTPS (or from `localhost`) for installation,
offline use and folder access to work.

## GitHub Pages

GitHub Pages is free for public repositories. For a private repository it
needs a paid plan (Pro, Team or Enterprise); the site itself is public either
way. There is nothing to provision and no server to run.

This repository already contains the workflow
(`.github/workflows/deploy.yml`). It runs on every push to `main`: installs,
runs the tests, builds, and publishes `dist/`.

One-time setup:

1. On GitHub open the repository, then **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push to `main` (or open the **Actions** tab, pick **Deploy to GitHub
   Pages**, and press **Run workflow**).
4. When the run finishes, the address is shown on the run's summary and under
   **Settings → Pages**. For this repository it is
   `https://gogurtprime.github.io/poet/`.

After that, every push to `main` redeploys. A run takes about a minute.

Notes:

- The build uses relative asset paths (`base: './'` in `vite.config.ts`), so it
  works under `/poet/` without configuration, and equally at a domain root.
- People who already have the app open or installed pick up a new version the
  next time they load it: the service worker updates itself in the background.
- If a run fails at the deploy step with a permissions error, check that the
  Pages source is set to **GitHub Actions** (step 2).

### A custom domain (optional)

In **Settings → Pages → Custom domain** enter the domain, then create a `CNAME`
DNS record at your registrar pointing it to `gogurtprime.github.io`. GitHub
issues the certificate. Nothing in the build needs to change.

## Anywhere else

```
npm ci
npm run build
```

Upload the contents of `dist/` to the host. Netlify, Cloudflare Pages, Azure
Static Web Apps and an nginx container in a cluster all work the same way: no
rewrite rules are needed, because the app has a single page and no routes.

## Running locally

```
npm install
npm run dev        # development server with hot reload
npm run build      # type-check and build to dist/
npm run preview    # serve the built app, with the service worker
npm test           # unit tests
```
