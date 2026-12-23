// The components page: a few crystals side by side, each with its own props.
import {createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {Crystal} from './Crystal.js';
import {CrystalStill} from './CrystalStill.js';

const box = {height:360};
const card = (code, el, light) => h('figure', {key:code, className:light ? 'light' : ''}, el, h('figcaption', null, code));
createRoot(document.getElementById('root')).render([
  card('<Crystal shape="shard" material="glass" settings={{IOR:1.3}} spin />',
    h(Crystal, {shape:'shard', material:'glass', settings:{IOR:1.3}, spin:true, style:box})),
  card('<Crystal shape="octahedron" material="gold" yaw={-0.4} glow={false} />',
    h(Crystal, {shape:'octahedron', material:'gold', yaw:-.4, glow:false, style:box}), true),
  card('<Crystal shape="sphere" material="plastic" settings={{Color:"#2f6bff", Translucency:0.8}} />',
    h(Crystal, {shape:'sphere', material:'plastic', settings:{Color:'#2f6bff', Translucency:.8}, style:box})),
  card('<CrystalStill shape="classic" material="holographic" angle="right" />',
    h('div', {style:{...box, display:'grid', placeItems:'center'}}, h(CrystalStill, {shape:'classic', material:'holographic', size:340, base:'./stills'}))),
]);
