'use client';
// <Device type="phone" material="titanium" screenshot="/home.png" style={{height:500}} />
// The props are listed in create-device.js and viewer.js (DEFAULTS).
import {live} from './live.js';

export const Device = live(() => import('./create-device.js').then(m => m.createDevice), '3D device');
