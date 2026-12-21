# aa-controls v0.25.0

The shared UI kit, copied in unchanged from [artlzo/aa-design-system](https://github.com/artlzo/aa-design-system/tree/v0.25.0). Don't edit these files here: change the kit, then run this with the new version:

```bash
V=v0.25.0; for f in aa-controls.css aa.js; do curl -fsSL "https://raw.githubusercontent.com/artlzo/aa-design-system/$V/$f" -o "src/aa/$f"; done
```

Icons use the kit's `<i data-icon="name">` markup, but `src/core/icons.js` draws them from the `lucide-static` package instead of the kit's `icons.js`, so they ship with the page and don't wait on a CDN.
