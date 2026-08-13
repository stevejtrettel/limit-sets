# GitHub Pages — outstanding work

This repo builds all its demos into one static site with a shared three.js chunk
(`npm run build:all` → `dist-pages/`), deployed by
`.github/workflows/pages.yml` on every push to `main`.

**Live:** https://stevejtrettel.github.io/limit-sets/ (22 demos)

## 3 demos are missing from the live site

- `demos/o22/`
- `demos/o22-flag-manifold/`
- `demos/o42-flag-manifold/`

These build locally but are not committed, so CI never sees them. The
site shows fewer demos than a local `npm run build:all` for exactly this reason.

```bash
git add demos/o22 demos/o22-flag-manifold demos/o42-flag-manifold
git commit -m "Add o22, o22-flag-manifold, o42-flag-manifold" && git push
```

---

Setup mirrored from `stevejtrettel/threejs-demos`. To re-sync the build script
and workflow after a change there:

```bash
node ../threejs-demos/scripts/add-pages.mjs ../limit-sets
```
