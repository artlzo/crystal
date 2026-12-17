// The crystal page's settings. Loads before everything else.
import {page} from '../core/state.js';
import PLANES from './crystal_planes.json';   // the crystal's flat faces, exported from Blender

Object.assign(page, {kind:'crystal', planes:PLANES, startYaw:.35});
