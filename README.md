# Crystal

A live 3D material library built with three.js: two pages that share one code base.

- **Crystal library** (`index.html`): a crystal in 23 materials and 12 cuts. You can type your own letters, import an SVG and morph between shapes.
- **Device frames** (`devices.html`): a phone, tablet or laptop in the same materials, with your own screenshot on the screen.

The Export tab on both pages saves PNG, JPG, MP4, WebM or GIF. Pick the frame (window, 16:9, 1:1, 4:5, 9:16) and resolution; PNG and WebM can have a transparent background. Video and GIFs are drawn frame by frame, so none are dropped.

To turn an SVG into a crystal, use Import SVG under Shape, drop the file on the page, or paste it. "Solid parts" picks which colors become solid, for logos on a background. Text in an SVG should be converted to outlines first, or it is drawn in a system font.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (crystal) and /devices.html
npm run build      # a static site in dist/
```

## Use a crystal in another project

`src/components/` has the crystal as a component. Several can sit on one page, each with its own settings. `/components.html` shows a few.

```jsx
// npm install github:artlzo/crystal
import {Crystal} from 'crystal/Crystal';

<Crystal shape="shard" material="glass" settings={{IOR: 1.3, Tint: '#9cf'}} spin style={{height: 400}} />
```

- `shape`, `material`: names as in the library, in lower case (`faceted-sphere`, `carbon-fiber`). Your own letters and SVGs aren't available yet.
- `settings`: the material's sliders, by the label you see in the app.
- `yaw`, `pitch` (radians), `spin` (true, or turns a minute), `drag`, `zoom`, `glow` (light spilling around it: for dark backgrounds), `light`, `seed`, `onReady`. Defaults are at the top of `create-crystal.js`.
- Without React: `createCrystal(element, props)` from `crystal/create-crystal`, with `update`, `snapshot` and `dispose`.
- `CrystalStill` is the same crystal as a picture, for places that can't run 3D. `npm run stills` draws its pictures into `public/stills/`.

Each live crystal uses one WebGL canvas, and browsers allow about 16 on a page.

## How it's organized

```
index.html, devices.html   the two pages (markup they share lives in src/partials/)
src/core/                  the shared app: renderer, backgrounds, effects, lighting, panel, turntable, render loop, export
src/materials/             the 23 materials: the glass engine, soap film, plastic, PBR solids and their patterns
src/crystal/               crystal page only: shapes, your letters, your SVG, morphing, the Blender model
src/devices/               devices page only: device models, screen, material swaps for rounded bodies
src/components/            the crystal as a component, live and as a picture
src/aa/                    the UI kit, aa-controls: copied in, not edited here
src/styles/                CSS that lays the kit's controls out
blender/                   the Blender source and the script that exports the crystal to src/crystal/
```

Change something in `src/core` or `src/materials` and both pages get it.

How the parts connect:

- **`src/core/state.js`** holds what several parts share (the current material, the object on screen) and a `page` object. Each page fills `page` in to say what differs: how to paint the object, where its shadow falls, its starting view.
- **Load order matters.** Each page's `main.js` imports its `config.js` first, then `src/core/app.js` (the shared parts, in order), then its own parts.
