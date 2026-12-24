// The components page: each one with its own props.
import {createElement as h, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Background} from './Background.js';
import {Crystal} from './Crystal.js';
import {Device} from './Device.js';

const box = {height:360};
// something to put on a device's screen
const SHOT = Object.assign(document.createElement('canvas'), {width:900, height:1900});
{ const g = SHOT.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, 1900);
  sky.addColorStop(0, '#ff8a5c'); sky.addColorStop(1, '#ff5c9d'); g.fillStyle = sky; g.fillRect(0, 0, 900, 1900);
  g.fillStyle = '#fff'; g.font = '600 90px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('Your picture', 450, 980); }
const card = (code, el, light) => h('figure', {key:code, className:light ? 'light' : ''}, el, h('figcaption', null, code));
const section = (title, note, cards) => h('section', {key:title}, h('h2', null, title), h('p', null, note), h('div', {className:'grid'}, cards));
// a live one that's only there while asked for: browsers allow about 16 live canvases
function Pick({options, children}){
  const [at, set] = useState(options[0]);
  return h('div', null, children(at), h('div', {className:'pick'}, options.map(o => h('button', {key:o, 'aria-pressed':o === at, onClick:() => set(o)}, o))));
}
createRoot(document.getElementById('root')).render([
  section('Components', 'Real 3D: drag to turn.', [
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
]);
