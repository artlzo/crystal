// The pieces on the gallery's wall, in hanging order. props are the component's own (src/components), so a piece is drawn, copied
// as code and opened in the editor from the same few lines. After changing one, redraw its picture: npm run pictures -- its-id
//   ratio: width over height on the wall; ground: 'light' where its background is, so words over it stay readable
const crystal = (id, title, ratio, props, ground) => ({id, title, ratio, name:'Crystal', props, ground});
const device = (id, title, ratio, props, ground) => ({id, title, ratio, name:'Device', props, ground});

export const PIECES = [
  crystal('first-light', 'First light', 1.5, {shape:'classic', material:'holographic', background:'studio-black', yaw:.5, pitch:.12, zoom:1.3, spin:2}),
  crystal('tangerine', 'Tangerine', .8, {shape:'faceted-sphere', material:'plastic', settings:{Color:'#ff4a12', Translucency:.6}, background:'mineral-suede', backgroundColor:'#ff7a2e', spin:2}),
  crystal('cold-snap', 'Cold snap', .8, {shape:'shard', material:'glass', settings:{IOR:1.4}, background:'mineral-suede', backgroundColor:'#2f5bd8', yaw:.2, pitch:.1, zoom:1.15, spin:2}),
  crystal('heirloom', 'Heirloom', 1, {shape:'octahedron', material:'gold', background:'mineral-suede', backgroundColor:'#6b1f1a', yaw:.55, zoom:1.15, spin:2}),
  crystal('slick', 'Slick', 1.4, {shape:'sphere', material:'oil', background:'studio-black', zoom:2.1, spin:2}),
  crystal('hello', 'Hello', 1.9, {text:'hello', material:'chrome', letters:{font:'script', depth:.5}, background:'mesh-gradient', backgroundColor:'#7a5cff', yaw:-.3, pitch:.08, zoom:1.45}),
  device('carry-on', 'Carry-on', .75, {type:'phone', material:'titanium', background:'silver-grain', yaw:-.5, pitch:.06, zoom:1.1, seed:{wallpaper:11}}, 'light'),
  crystal('quarry', 'Quarry', 1, {shape:'raw', material:'marble', settings:{'Stone (white / black / green)':2}, background:'mineral-suede', backgroundColor:'#d8cbb8', yaw:.9, zoom:1.2, spin:2}, 'light'),
  crystal('bath-time', 'Bath time', 1.2, {shape:'stubby', material:'soap', background:'mineral-suede', backgroundColor:'#58b7da', yaw:.3, pitch:.2, zoom:1.2, spin:2}, 'light'),
  crystal('night-shift', 'Night shift', .8, {shape:'spindle', material:'obsidian', background:'mineral-suede', backgroundColor:'#4a3f78', light:{intensity:1.6, rim:1.4}, yaw:.4, zoom:1.15, spin:2}),
  crystal('seaglass', 'Seaglass', 1.4, {shape:'broken', material:'frosted-glass', settings:{Tint:'#9fe3d0'}, background:'mineral-suede', backgroundColor:'#0f7a70', yaw:.7, pitch:.1, zoom:1.25, spin:2}),
  crystal('lustre', 'Lustre', 1, {shape:'sphere', material:'pearlescent', background:'mineral-suede', backgroundColor:'#2c4a6e', zoom:1.2, spin:2}),
  device('desk-set', 'Desk set', 1.5, {type:'laptop', material:'gold', background:'mineral-suede', backgroundColor:'#7d2f1c', zoom:1.25, seed:{wallpaper:4}}),
  crystal('prism', 'Prism', .8, {shape:'octahedron', material:'acrylic', settings:{'Color split':.09}, background:'studio-black', yaw:.35, pitch:.1, zoom:1.2, spin:2}),
  crystal('kiln', 'Kiln', 1.2, {shape:'faceted-sphere', material:'ceramic', background:'mineral-suede', backgroundColor:'#c96f4a', zoom:1.15, spin:2}),
  crystal('ok', 'OK', 1.4, {text:'OK', material:'plastic', letters:{font:'heavy', depth:1.1, rounding:1}, settings:{Color:'#2f6bff'}, background:'mineral-suede', backgroundColor:'#ffc21f', yaw:-.45, pitch:.2, zoom:1.05}, 'light'),
  crystal('contraband', 'Contraband', .8, {shape:'shard', material:'carbon-fiber', background:'silver-grain', yaw:.6, zoom:1.3, spin:2}, 'light'),
  crystal('silver-screen', 'Silver screen', 1.5, {shape:'classic', material:'chrome', look:'noir', effects:{grain:.12, vignette:.4}, background:'silver-grain', backgroundColor:'#77777a', yaw:.8, zoom:2, spin:2}),
  crystal('old-growth', 'Old growth', 1, {shape:'stubby', material:'wood', background:'mineral-suede', backgroundColor:'#2f5a3a', yaw:.5, pitch:.12, zoom:1.2, spin:2}),
  device('sunday-paper', 'Sunday paper', 1.2, {type:'tablet', material:'iridescent', landscape:true, background:'mesh-gradient', backgroundColor:'#ff7a59', yaw:-.4, zoom:1.2, seed:{wallpaper:2}}, 'light'),
  crystal('saddle', 'Saddle', .8, {shape:'classic', material:'leather', background:'mineral-suede', backgroundColor:'#e3c79a', yaw:.4, zoom:1.2, spin:2}, 'light'),
  crystal('open-late', 'Open late', 1.9, {text:'open', material:'holographic', letters:{font:'neon-lines', depth:.35}, background:'studio-black', yaw:-.25, zoom:1.45}),
  crystal('foil', 'Foil', 1, {shape:'spindle', material:'iridescent', background:'mineral-suede', backgroundColor:'#b7a4e8', yaw:.5, pitch:.1, zoom:1.2, spin:2}, 'light'),
  crystal('cobble', 'Cobble', 1.2, {shape:'sphere', material:'rubble', background:'silver-grain', zoom:1.9, spin:2}, 'light'),
];
