// Copy code: what is on screen, written as the component that draws it live on another site (src/components).
import {page, state} from './state.js';
import {$} from './util.js';
import {toast} from './save.js';
import {LIGHTU} from './uniforms.js';
import {LDEF} from './light-rig.js';
import {BACKDROPS, BGP} from './backdrop.js';
import {LCTL, LSET, camLens} from './lighting.js';
import {FX} from './looks.js';
import {fx} from './effects.js';
import {MOTION_DEF, motion} from './transition.js';
import {HOME, goal, view} from './turntable.js';
import {cycleAt} from './library-ui.js';
import {slug} from '../materials/library.js';

const COLORS = new Map(BACKDROPS.map(B => [B, B.color])), BG_SEED = BGP.uSeed.value;   // as they start
const near = (a, b) => Math.abs(a - b) < 5e-4;
const any = o => Object.keys(o).length > 0;

// every prop that differs from what the component does by itself
function describe(){
  const m = state.current, {name, props, seed = {}, art, note} = page.piece();
  const P = {...props, material:slug(m)};
  const settings = Object.fromEntries(m.controls.map(c => [c, c.get(m.mat)]).filter(([c, v]) => c.color ? v !== m.fresh[c.id] : !near(v, m.fresh[c.id]))
    .map(([c, v]) => [c.label, v]));
  if (any(settings)) P.settings = settings;

  P.background = slug(state.backdrop);
  if (state.backdrop.color !== COLORS.get(state.backdrop)) P.backgroundColor = state.backdrop.color;

  const D = LDEF[state.shape?.round ? 'round' : 'crystal'], light = {};
  for (const [c, as] of LCTL.map((c, i) => [c, ['intensity', 'softness', 'rim', 'fill'][i]])) if (!near(LIGHTU[c.k].value, D[c.k])) light[as] = LIGHTU[c.k].value;
  if (Math.round(LSET.az)) light.around = Math.round(LSET.az);
  if (Math.round(LSET.el)) light.height = Math.round(LSET.el);
  if (LSET.mode !== D.mode) light.follow = LSET.mode === 'orbit';
  if (any(light)) P.light = light;

  const turn = Math.PI * 2, yaw = goal.yaw - turn * Math.round(goal.yaw / turn);
  if (!view.spin && Math.abs(yaw - HOME.yaw) > .01) P.yaw = yaw;          // spinning, any angle is only passing
  if (Math.abs(goal.pitch - HOME.pitch) > .01) P.pitch = goal.pitch;
  if (Math.abs(HOME.dist / goal.dist - 1) > .01) P.zoom = HOME.dist / goal.dist;
  if (camLens.mm !== 45) P.lens = camLens.mm;
  if (view.spin && motion.rpm) P.spin = motion.rpm === MOTION_DEF.rpm || motion.rpm;
  if (motion.float) P.float = motion.float;

  const [adjust] = fx.stack, look = adjust.on ? fx.look : 'raw', effects = {};
  if (look !== 'vivid') P.look = look;
  for (const e of fx.stack) {
    if (!e.on) continue;
    const moved = Object.fromEntries(FX[e.t].params.filter(p => e.v[p.k] !== p.v).map(p => [p.label, e.v[p.k]]));
    if (any(moved)) effects[e.t] = moved; else if (e !== adjust) effects[e.t] = true;
  }
  if (any(effects)) P.effects = effects;

  if (m.mat.userData.u) seed.pattern = m.mat.userData.u.uSeed.value;       // each visit starts with a pattern of its own
  if (state.backdrop.id && !near(BGP.uSeed.value, BG_SEED)) seed.background = BGP.uSeed.value;
  if (any(seed)) P.seed = seed;
  return {name, props:P, art, note};
}

// ---------- as code
const key = k => /^[a-z_$][\w$]*$/i.test(k) ? k : `'${k}'`;
function value(v, art){
  if (v?.art) return art;
  if (typeof v === 'number') return String(+v.toFixed(3));
  if (typeof v === 'string') return `'${v.replace(/[\\']/g, '\\$&').replace(/\n/g, '\\n')}'`;
  if (Array.isArray(v)) return `[${v.map(x => value(x, art)).join(', ')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `${key(k)}: ${value(x, art)}`).join(', ')}}`;
  return String(v);
}
const attribute = ([k, v]) => v === true ? k : typeof v === 'string' && !/["\\&\n]/.test(v) ? `${k}="${v}"` : `${k}={${value(v, 'drawing')}}`;
function write({name, props, art, note}){
  const lines = Object.entries({...props, style:{height:480}}).map(attribute);
  return `// Once: npm install github:artlzo/crystal
import {${name}} from 'crystal/${name}';
${art ? `\nconst drawing = \`${art.trim().replace(/[\\`]|\$\{/g, '\\$&')}\`;\n` : ''}
${note ? `// ${note}\n` : ''}// To let your page show through behind it, take out background
export default function My${name}() {
  return (
    <${name}
${lines.map(l => '      ' + l).join('\n')}
    />
  );
}
`;
}

$('copycode').addEventListener('click', async () => {
  if (!state.mesh || !state.current) return;
  try {
    await navigator.clipboard.writeText(write(describe()));
    toast(cycleAt ? 'Code copied, with this material only' : 'Code copied');
  } catch { toast('This browser did not allow copying'); }
});
