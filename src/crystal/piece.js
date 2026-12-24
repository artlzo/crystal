// What Copy code says about the crystal page's own part: the cut, the letters or the SVG.
import {page, state} from '../core/state.js';
import {calm} from '../core/transition.js';
import {slug} from '../materials/library.js';
import {SHAPES} from './shapes.js';
import {TEXT, TEXT_FONTS} from './text.js';
import {TEXT_DEF} from './letters.js';
import {MORPH_DEF} from './melt.js';
import {MORPH, morphable} from './morph.js';
import {svgNow} from './svg.js';

// depth and rounded edges, where they were changed
const solid = v => ({...(v.depth !== TEXT_DEF.depth && {depth:v.depth}), ...(v.bevel !== TEXT_DEF.bevel && {rounding:v.bevel / .14})});

page.piece = () => {
  const S = state.shape, out = {name:'Crystal', props:{}, seed:{}};
  if (S.svg) {
    const {src, keep, ...v} = svgNow();
    out.art = src; out.props.svg = {src:out, keep, ...solid(v)};   // out stands for the drawing, written above the component
  } else if (S.text) {
    out.props.text = TEXT.str.trim() || 'A';
    const letters = {...(TEXT.font !== TEXT_DEF.font && {font:slug(TEXT_FONTS[TEXT.font])}), ...solid(TEXT), ...(TEXT.track !== TEXT_DEF.track && {spacing:TEXT.track})};
    if (Object.keys(letters).length) out.props.letters = letters;
  } else if (MORPH.auto && !calm.matches) {
    const list = SHAPES.filter(morphable), i = list.indexOf(S);          // every cut in turn, from this one
    out.props.shape = [...list.slice(i), ...list.slice(0, i)].map(slug);
    const tuned = Object.fromEntries(['time', 'hold', 'bounce', 'puff'].filter(k => MORPH[k] !== MORPH_DEF[k]).map(k => [k, MORPH[k]]));
    if (!MORPH.on) out.props.morph = false; else if (Object.keys(tuned).length) out.props.morph = tuned;
  } else out.props.shape = slug(S);
  if (S.random) out.seed.shape = S.data.seed;
  return out;
};
