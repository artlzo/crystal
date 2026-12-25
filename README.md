# Crystal

A live 3D material library built with three.js: a gallery and two editors that share one code base.

- **Gallery** (`index.html`): finished pieces on a wall. Open one to turn it live, open it in the editor or copy its code.
- **Crystal editor** (`editor.html`): a crystal in 23 materials and 12 cuts. You can type your own letters, import an SVG and morph between shapes.
- **Device frames** (`devices.html`): a phone, tablet or laptop in the same materials, with your own screenshot on the screen.

The Export tab in both editors saves PNG, JPG, MP4, WebM or GIF. Pick the frame (window, 16:9, 1:1, 4:5, 9:16) and resolution; PNG and WebM can have a transparent background. Video and GIFs are drawn frame by frame, so none are dropped.

To turn an SVG into a crystal, use Import SVG under Shape, drop the file on the page, or paste it. "Solid parts" picks which colors become solid, for logos on a background. Text in an SVG should be converted to outlines first, or it is drawn in a system font.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (gallery), /editor.html and /devices.html
npm run build      # a static site in dist/
```

## Change what hangs in the gallery

The pieces are a list in `src/gallery/pieces.js`, each with a title and the component's own props, so what Copy code gives you can go straight in. Then draw its picture: `npm run pictures -- its-id` (needs Playwright; without an id it draws them all). The wall shows these pictures and loads 3D only for the piece you point at or open.

## Use a crystal in another project

Set it up in the app, press **Copy code**, and paste the result into a file of your React project: it draws the same piece, live.

`src/components/` has everything as components. `/components.html` shows them all. Give the live ones a height: they fill their box.

```jsx
// npm install github:artlzo/crystal
import {Crystal} from 'crystal/Crystal';
import {Device} from 'crystal/Device';
import {Background} from 'crystal/Background';

<Crystal shape="shard" material="glass" settings={{IOR: 1.3, Tint: '#9cf'}} spin style={{height: 400}} />
<Crystal text="HELLO" material="gold" letters={{font: 'serif', depth: 0.4}} style={{height: 400}} />
<Device type="phone" material="titanium" screenshot="/home.png" style={{height: 600}} />
<Background name="mesh-gradient" color="#ff5c9d" style={{position: 'absolute', inset: 0}} />
```

**Crystal**
- `shape`, `material`: names as in the library, in lower case (`faceted-sphere`, `carbon-fiber`). A list of shapes takes turns.
- `text`: your own letters instead of a shape, with `letters={{font, weight, depth, rounding, spacing}}`. `font` is one of the app's (`bold-sans`, `heavy`, `serif`, `script`, `rounded`, `neon-lines`; these load from Google Fonts) or any font your page has loaded.
- `svg`: your own drawing instead of a shape: an SVG's code or address, or `{src, keep, depth, rounding}`. `keep` picks the solid parts: `all`, `dark` or `light`.
- `morph`: on by default, a new `shape` melts out of the old one. `false` switches at once; `{time, hold, bounce, puff}` tunes it.

**Device**
- `type`: `phone`, `tablet` or `laptop`; `landscape` for the first two.
- `screenshot`: a picture's address (on another site, that site has to allow it), or an `<img>` or `<canvas>`; `fit` is `cover` or `contain`. Without one, a wallpaper (`seed` picks which).
- `clearScreen`: a hole where the screen is, to put something of your own behind.

**Crystal and Device**
- `settings`: the material's sliders, by the label you see in the app.
- `yaw`, `pitch` (radians), `spin` (true, or turns a minute), `float` (0 to 1), `drag`, `zoom`, `lens` (mm), `glow` (light spilling around it: for dark pages), `light`, `seed`, `onReady`.
- `background`, `backgroundColor`: one of the app's backgrounds behind it. Without one, your page shows through.
- `look` (`vivid`, `warm`, `noir`...) and `effects={{grain: 0.1, vignette: true, duotone: {Shadows: '#102', Highlights: '#fc8'}}}`.

All props and their defaults are at the top of `viewer.js`, `create-crystal.js`, `create-device.js` and `create-background.js`. Without React: `createCrystal(element, props)` and the others, with `update`, `snapshot` and `dispose`.

Each live component uses one WebGL canvas, and browsers allow about 16 on a page.

## How it's organized

```
index.html                 the gallery
editor.html, devices.html  the two editors (markup they share lives in src/partials/)
src/core/                  the shared app: renderer, backgrounds, effects, lighting, panel, turntable, render loop, export
src/materials/             the 23 materials: the glass engine, soap film, plastic, PBR solids and their patterns
src/crystal/               crystal page only: shapes, your letters, your SVG, morphing, the Blender model
src/devices/               devices page only: device models, screen, material swaps for rounded bodies
src/gallery/               the gallery: its pieces, their pictures, the page
src/components/            crystal, device and background as live components
src/aa/                    the UI kit, aa-controls: copied in, not edited here
src/styles/                CSS that lays the kit's controls out
tools/                     draws the gallery's pictures
blender/                   the Blender source and the script that exports the crystal to src/crystal/
```

Change something in `src/core` or `src/materials` and both pages get it.

How the parts connect:

- **`src/core/state.js`** holds what several parts share (the current material, the object on screen) and a `page` object. Each page fills `page` in to say what differs: how to paint the object, where its shadow falls, its starting view.
- **Load order matters.** Each page's `main.js` imports its `config.js` first, then `src/core/app.js` (the shared parts, in order), then its own parts.

## License

MIT. See [LICENSE](LICENSE).
