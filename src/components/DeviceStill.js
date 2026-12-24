// A device as a picture, for places that can't run 3D. angle: front, left, right or back (phone and tablet).
// From the front its screen is a hole: whatever is inside the component shows there.
//   <DeviceStill type="phone" material="gold"><img src="/home.png" style={{width:'100%'}} /></DeviceStill>
import {createElement as h} from 'react';
import {BASE, SCREENS} from './stills.js';

export function DeviceStill({type = 'phone', material = 'titanium', angle = 'front', landscape = false, size = 400, base = BASE, children}){
  const name = landscape && type !== 'laptop' ? `${type}-landscape` : type, side = landscape && type !== 'laptop' ? 'front' : angle;   // on its side, there is only a front
  const [x, y, w, tall, r] = SCREENS[name], px = v => v * size, over = 1;   // a pixel under the frame, so no gap shows
  return h('div', {role:'img', 'aria-label':`${material} ${type}`, style:{position:'relative', width:size, height:size}},
    side === 'front' && h('div', {style:{position:'absolute', left:px(x) - over, top:px(y) - over, width:px(w) + 2 * over, height:px(tall) + 2 * over,
      borderRadius:px(r), overflow:'hidden', background:'#000'}}, children),
    h('img', {src:`${base}/devices/${name}-${material}-${side}.webp`, alt:'', width:size, height:size, style:{position:'absolute', left:0, top:0, pointerEvents:'none'}}));
}
