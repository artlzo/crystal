// Which pictures exist for the ...Still components, and how each was taken. scripts/render-stills.mjs draws them from these lists.
const BASE = 'https://crystal.liranzo.art/stills';
const MATERIALS = ['chrome', 'brushed-metal', 'titanium', 'obsidian', 'glass', 'frosted-glass', 'acrylic', 'iridescent', 'pearlescent', 'ceramic', 'concrete', 'stone',
  'fabric', 'carbon-fiber', 'holographic', 'gold', 'wood', 'marble', 'leather', 'rubble', 'oil', 'plastic', 'soap'];

const CRYSTALS = {
  shape:['classic', 'shard', 'stubby', 'spindle', 'octahedron', 'broken', 'raw', 'sphere', 'faceted-sphere'],
  material:MATERIALS,
  angle:{left:-.35, front:0, right:.35},          // yaw, in radians
};
// front faces you squarely and its screen is a hole, to put a design behind. The others show a wallpaper
const LAPTOP_LIGHT = {height:28, fill:.2};       // so the keyboard side has something to reflect
const DEVICES = {
  type:{
    'phone':{front:{yaw:0}, left:{yaw:.35}, right:{yaw:-.35}, back:{yaw:2.79}},
    'phone-landscape':{front:{yaw:0}},
    'tablet':{front:{yaw:0}, left:{yaw:.35}, right:{yaw:-.35}, back:{yaw:2.79}},
    'tablet-landscape':{front:{yaw:0}},
    'laptop':{front:{yaw:0, pitch:.3, light:LAPTOP_LIGHT}, left:{yaw:.28, light:LAPTOP_LIGHT}, right:{yaw:-.28, light:LAPTOP_LIGHT}},
  },
  material:MATERIALS,
};
// where the hole is in a front picture: left, top, width, height and corner radius, as parts of the picture's width
const SCREENS = {
  'phone':[.32402, .11761, .35195, .76478, .04052],
  'phone-landscape':[.15632, .34184, .68736, .31632, .03642],
  'tablet':[.23516, .14956, .52552, .70505, .02089],
  'tablet-landscape':[.18482, .26555, .6341, .47264, .01879],
  'laptop':[.19934, .23722, .60133, .38215, .01236],
};
const LETTERS = {
  letter:[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'],
  material:['glass', 'holographic', 'chrome', 'gold'],
  view:{yaw:.2, pitch:.12},
  frame:{width:1040, height:800}, tall:.5545,     // tall: a letter's height, as part of the picture's
};
// each letter's width, height and how far its middle sits above a capital's, measured in capital heights
const INK = {
  0:[.894, 1.043, 0], 1:[.511, 1, 0], 2:[.787, 1.021, .011], 3:[.83, 1.043, 0], 4:[.872, 1, 0], 5:[.809, 1.021, -.011], 6:[.83, 1.043, 0],
  7:[.766, 1, 0], 8:[.851, 1.043, 0], 9:[.83, 1.043, 0],
  A:[1.043, 1, 0], B:[.83, 1, 0], C:[.936, 1.043, 0], D:[.894, 1, 0], E:[.723, 1, 0], F:[.702, 1, 0], G:[.936, 1.043, 0], H:[.894, 1, 0],
  I:[.277, 1, 0], J:[.745, 1.021, -.011], K:[.957, 1, 0], L:[.681, 1, 0], M:[1.191, 1, 0], N:[.936, 1, 0], O:[.979, 1.043, 0], P:[.809, 1, 0],
  Q:[1, 1.106, -.032], R:[.83, 1, 0], S:[.851, 1.043, 0], T:[.894, 1, 0], U:[.872, 1.021, -.011], V:[1.043, 1, 0], W:[1.426, 1, 0],
  X:[1.021, 1, 0], Y:[1.021, 1, 0], Z:[.83, 1, 0],
};
const BACKGROUNDS = ['glacial-light', 'mineral-suede', 'silver-grain', 'frosted-glass', 'mineral-wash', 'mesh-gradient'];

export {BACKGROUNDS, BASE, CRYSTALS, DEVICES, INK, LETTERS, SCREENS};
