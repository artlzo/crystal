# Crystal

A live 3D material library built with three.js: two pages that share one code base.

- **Crystal library** (`index.html`): a crystal in 23 materials and 11 cuts. You can type your own letters and morph between shapes.
- **Device frames** (`devices.html`): a phone, tablet or laptop in the same materials, with your own screenshot on the screen. It can export a PNG.

Both pages export video: an MP4, drawn frame by frame so it never drops one (Motion tab > Video for length, frame, 1080p or 4K, 30 or 60 fps). With a transparent background on the devices page it's a WebM.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (crystal) and /devices.html
npm run build      # a static site in dist/
```

## How it's organized

```
index.html, devices.html   the two pages (markup they share lives in src/partials/)
src/core/                  the shared app: renderer, backgrounds, effects, lighting, panel, turntable, render loop, video export
src/materials/             the 23 materials: the glass engine, soap film, plastic, PBR solids and their patterns
src/crystal/               crystal page only: shapes, your letters, morphing, the Blender model
src/devices/               devices page only: device models, screen, PNG export, material swaps for rounded bodies
src/aa/                    the UI kit, aa-controls: copied in, not edited here
src/styles/                CSS that lays the kit's controls out
blender/                   the Blender source and the script that exports the crystal to src/crystal/
```

Change something in `src/core` or `src/materials` and both pages get it.

How the parts connect:

- **`src/core/state.js`** holds what several parts share (the current material, the object on screen) and a `page` object. Each page fills `page` in to say what differs: how to paint the object, where its shadow falls, its starting view.
- **Load order matters.** Each page's `main.js` imports its `config.js` first, then `src/core/app.js` (the shared parts, in order), then its own parts.
