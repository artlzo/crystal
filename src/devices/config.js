// The devices page's settings. Loads before everything else.
import {page} from '../core/state.js';

// starts turned a little the other way and still, then settles to its three-quarter view
Object.assign(page, {kind:'devices', planes:[], alpha:true, startYaw:-.35, spin:false});
