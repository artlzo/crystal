// Shared by every part of the app.

// What is on screen right now. Several parts change these, so they live here rather than in one part.
export const state = {
  mesh:null,          // the main object (the crystal, or the device's main body)
  wrap:null,          // the group that turns and floats
  current:null,       // the material showing (an entry of MATERIALS)
  shape:null,         // crystal page: the cut showing
  activePlanes:[],    // the flat faces the glass engine traces light through
  activeRound:null,   // crystal page: round shapes (sphere, faceted sphere)
  activeSpan:null,    // the shape's middle height and half height
  backdrop:null,      // the background scene
  liveOld:null,       // the material fading out during a switch
  output:null,        // while an export runs: {w, h}, the frame's size in place of the window's
  pr:1, prCeil:2,     // render sharpness (pixel ratio) and the level it may climb back to
};

// What differs between the crystal page and the devices page. Each page's config.js fills this in
// before anything else loads; the functions are filled in by the page's own code as it loads.
export const page = {
  kind:'crystal',
  planes:[],                      // the crystal's flat faces, for the glass engine
  startYaw:.35,                   // the turn it starts at
  spin:undefined,                 // auto spin at the start (undefined: on, unless the system asks for less motion)
  paint:mat => {},                // put a material on the object
  tags:m => m.tags.replace(/<br>| \/ /g, ' · '),   // the line under the material's name
  step:now => {},                 // per-frame work of the page's own (the crystal's morphing)
  busy:() => false,               // keep drawing while true
  steady:() => true,              // false while a change of sharpness would show (mid-morph)
  caustic:u => u ? 1 : 0,         // light focused through glass onto the background
  piece:() => ({}),               // for Copy code: {name, props, art, note}: the component for what is on screen, and its props
  fileName:() => 'crystal',       // what an export is called, without its ending
  shadowBox:() => null,           // [box, matrix]: where the object is, for its shadow on the background
};

// Functions that load later than the parts calling them, looked up at call time.
export const later = {};
