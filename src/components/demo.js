// The components page: each one with its own props, live ones first and the pictures that stand in for them after.
import {createElement as h, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Background} from './Background.js';
import {BackgroundStill} from './BackgroundStill.js';
import {Crystal} from './Crystal.js';
import {CrystalStill} from './CrystalStill.js';
import {Device} from './Device.js';
import {DeviceStill} from './DeviceStill.js';
import {WordStill} from './WordStill.js';

const box = {height:360}, base = './stills', SHOT = `${base}/backgrounds/mesh-gradient.webp`;
const card = (code, el, light) => h('figure', {key:code, className:light ? 'light' : ''}, el, h('figcaption', null, code));
const middle = el => h('div', {style:{...box, display:'grid', placeItems:'center', overflow:'hidden'}}, el);
const section = (title, note, cards) => h('section', {key:title}, h('h2', null, title), h('p', null, note), h('div', {className:'grid'}, cards));
// a live one that's only there while asked for: browsers allow about 16 live canvases
function Pick({options, children}){
  const [at, set] = useState(options[0]);
  return h('div', null, children(at), h('div', {className:'pick'}, options.map(o => h('button', {key:o, 'aria-pressed':o === at, onClick:() => set(o)}, o))));
}
createRoot(document.getElementById('root')).render([
  section('Live', 'Real 3D: drag to turn. For your own sites.', [
    card('<Crystal shape="shard" material="glass" settings={{IOR:1.3}} spin />',
      h(Crystal, {shape:'shard', material:'glass', settings:{IOR:1.3}, spin:true, style:box})),
    card('<Crystal shape={["classic", "sphere", "octahedron"]} material="gold" morph={{hold:1.5}} />',
      h(Crystal, {shape:['classic', 'sphere', 'octahedron'], material:'gold', morph:{hold:1.5}, style:box})),
    card('<Crystal text="HELLO" material="holographic" letters={{font:"bold-sans", depth:0.6}} />',
      h(Crystal, {text:'HELLO', material:'holographic', letters:{font:'bold-sans', depth:.6}, style:box})),
    card('<Crystal shape="octahedron" material="glass" background="glacial-light" />',
      h(Crystal, {shape:'octahedron', material:'glass', background:'glacial-light', style:box})),
    card('<Crystal shape="stubby" material="chrome" look="noir" effects={{grain:0.12, vignette:true}} background="studio-black" />',
      h(Crystal, {shape:'stubby', material:'chrome', look:'noir', effects:{grain:.12, vignette:true}, background:'studio-black', style:box})),
    card('<Crystal shape="sphere" material="plastic" settings={{Color:"#2f6bff", Translucency:0.8}} glow={false} />',
      h(Crystal, {shape:'sphere', material:'plastic', settings:{Color:'#2f6bff', Translucency:.8}, glow:false, style:box}), true),
    card('<Device type="phone" material="titanium" screenshot="/your-picture.png" />',
      h(Pick, {options:['phone', 'tablet', 'laptop']}, type => h(Device, {type, material:'titanium', screenshot:SHOT, style:box})), true),
    card('<Device type="laptop" material="gold" />', h(Device, {type:'laptop', material:'gold', style:box})),
    card('<Background name="mesh-gradient" color="#ff5c9d" />', h(Background, {name:'mesh-gradient', color:'#ff5c9d', style:box})),
  ]),
  section('Pictures', 'The same things as images, for places that can’t run 3D, such as Paper.', [
    card('<CrystalStill shape="classic" material="holographic" angle="right" />', middle(h(CrystalStill, {shape:'classic', material:'holographic', size:340, base}))),
    card('<DeviceStill type="phone" material="titanium">your design</DeviceStill>',
      middle(h(DeviceStill, {type:'phone', material:'titanium', size:350, base}, h('div', {className:'mine'}, 'Your design'))), true),
    card('<DeviceStill type="laptop" material="gold" angle="right" />', middle(h(DeviceStill, {type:'laptop', material:'gold', angle:'right', size:350, base}))),
    card('<WordStill text="ART" material="gold" size={90} />', middle(h(WordStill, {text:'ART', material:'gold', size:90, base}))),
    card('<BackgroundStill name="glacial-light" />', middle(h(BackgroundStill, {name:'glacial-light', base}))),
  ]),
]);
