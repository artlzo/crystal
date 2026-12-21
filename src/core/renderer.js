import * as THREE from 'three';
import {page, state} from './state.js';
import {$} from './util.js';

const stage = $('stage'), canvas = $('c');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- renderer, scene, camera
// no multisampling on the window itself: only full-screen effects draw there, so it would be pure cost
const renderer = new THREE.WebGLRenderer({canvas, antialias:false, alpha:page.alpha, powerPreference:'high-performance'});   // alpha: for transparent exports
const small = matchMedia('(max-width: 860px)').matches;
// sharpness adapts to the machine: start at 1.5x, step down while frames run slow, back up when there is room
// (an ordinary 1x monitor starts at 1x and climbs to 2x if there is room: finer than its pixels, so edges come out smooth)
const MAX_PR = small ? Math.min(devicePixelRatio, 1.5) : 2, MIN_PR = Math.min(0.75, MAX_PR);
state.pr = Math.min(devicePixelRatio, MAX_PR, 1.5); state.prCeil = MAX_PR + 0.25;   // never climb back to a level that ran slow
renderer.setPixelRatio(state.pr);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

export {MAX_PR, MIN_PR, camera, canvas, reduce, renderer, scene, stage};
