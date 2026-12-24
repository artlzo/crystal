// A word in solid letters, put together from one picture a letter, for places that can't run 3D. A to Z and 0 to 9; anything else is a space.
//   <WordStill text="HELLO" material="gold" size={120} />
import {createElement as h} from 'react';
import {BASE, INK, LETTERS} from './stills.js';

// size: a capital's height; spacing: the gap between letters, as a part of it
export function WordStill({text = 'HELLO', material = 'glass', size = 120, spacing = .08, base = BASE}){
  const {frame, tall} = LETTERS, letters = [];
  let x = 0;
  for (const [i, c] of [...String(text).toUpperCase()].entries()) {
    if (!INK[c]) { x += .35 * size; continue; }
    const [w, high, up] = INK[c], height = size * high / tall, width = height * frame.width / frame.height;
    letters.push(h('img', {key:i, src:`${base}/letters/${c.toLowerCase()}-${material}.webp`, alt:'', width, height,
      style:{position:'absolute', left:x + (w * size - width) / 2, top:(size - height) / 2 - up * size, maxWidth:'none'}}));
    x += (w + spacing) * size;
  }
  return h('div', {role:'img', 'aria-label':text, style:{position:'relative', width:Math.max(x - spacing * size, 0), height:size}}, letters);
}
