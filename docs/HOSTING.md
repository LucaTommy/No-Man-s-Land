# Hosting guide (works even if Claude is out of usage)

Your game is a static website: a folder of files. Anything that serves files can host it.

## Where it is now
- Repo: https://github.com/LucaTommy/No-Man-s-Land
- Site: https://tommi.ink/No-Man-s-Land
- `vite.config.js` has `base: './'`, so it works from any subfolder.

## Update the game (every time you change something)
Open a terminal in the project folder:
```
npm install          # only the first time, or after package.json changed
npm run build        # makes the folder dist/ (about 49 MB)
git add -A
git commit -m "What I changed"
git push
```
`.github/workflows/pages.yml` then builds and publishes by itself after each push to `main`. Watch it in the repo's **Actions** tab (green tick = live in about 2 minutes).

## First-time setup (if the site ever shows 404)
1. Repo → **Settings → Pages → Source: GitHub Actions**.
2. Custom domain: Settings → Pages → enter `tommi.ink`, and keep your DNS records as they are now.
3. Push again, or Actions → *Publish game* → **Run workflow**.

## Common problems
- **Blank page / 404 on sounds**: the build was made with an absolute base. Keep `base: './'` in `vite.config.js`.
- **Old version shows**: hard refresh (Ctrl+Shift+R).
- **Push rejected, file over 100 MB**: GitHub refuses single files that big. Keep each sound or model under that.
- **Repo over 1 GB**: GitHub gets unhappy. Do not commit `dist/` or `node_modules/` (already in `.gitignore`).
- **Actions fail on `npm ci`**: run `npm install` locally, commit the new `package-lock.json`.
- **Test a build locally**: `npm run build` then `npm run preview`.

## Before CrazyGames
- Check their current size limit for the first load. Our build is about 49 MB, mostly sounds, and probably needs lazy loading.
- They want a unique name and your own art/sound rights. Licences for the assets are covered by the receipts you have; keep them somewhere safe.
- Their SDK (ads, game events) is added later in one small file.
