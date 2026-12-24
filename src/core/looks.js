// ---------- the looks and effects laid over the finished picture, and how each sets the final pass (post-chain.js)
const LOOKS = {
  raw:{name:'None (Raw)', uGrade:0, uCurve:0, uFade:0, uSplit:0, uMono:0},
  vivid:{name:'Vivid', uGrade:1, uCurve:0, uFade:0, uSplit:0, uMono:0},
  punchy:{name:'Punchy', uGrade:1, uCurve:.45, uFade:0, uSplit:0, uMono:0},
  warm:{name:'Warm film', uGrade:.6, uCurve:.15, uFade:.05, uSplit:.9, uMono:0},
  cool:{name:'Cool chrome', uGrade:.7, uCurve:.25, uFade:0, uSplit:-.9, uMono:0},
  faded:{name:'Faded', uGrade:.35, uCurve:-.25, uFade:.1, uSplit:.3, uMono:0},
  mono:{name:'Mono', uGrade:0, uCurve:.3, uFade:.02, uSplit:0, uMono:1},
  noir:{name:'Noir', uGrade:0, uCurve:.85, uFade:0, uSplit:0, uMono:1},
};
const deg = v => v * Math.PI / 180;
const FX = {
  adjust:{name:'Adjustments', fixed:true, params:[
    {k:'uExp', label:'Exposure', min:-2, max:2, step:.05, v:0},
    {k:'uBri', label:'Brightness', min:-1, max:1, step:.01, v:0},
    {k:'uCon', label:'Contrast', min:-1, max:1, step:.01, v:0},
    {k:'uSat', label:'Saturation', min:-1, max:1, step:.01, v:0},
    {k:'uHue', label:'Hue', min:0, max:360, step:1, v:0, map:deg, fmt:v => Math.round(v) + '°'},
    {k:'uTemp', label:'Temperature', min:-1, max:1, step:.01, v:0},
    {k:'uTint', label:'Tint', min:-1, max:1, step:.01, v:0}]},
  grain:{name:'Film grain', params:[
    {k:'uAmt', label:'Amount', min:0, max:.2, step:.005, v:.06},
    {k:'uSize', label:'Size', min:.6, max:3, step:.05, v:1.2, keep:1}]},
  noise:{name:'Noise', params:[{k:'uNoise', label:'Amount', min:0, max:.15, step:.005, v:.03}]},
  vignette:{name:'Vignette', params:[
    {k:'uVig', label:'Amount', min:0, max:.8, step:.01, v:.22},
    {k:'uVigIn', label:'Size', min:.05, max:.8, step:.01, v:.35, keep:1}]},
  chroma:{name:'Aberration', params:[{k:'uCA', label:'Amount', min:0, max:1, step:.01, v:.35}]},
  sharpen:{name:'Sharpen', params:[{k:'uSharp', label:'Amount', min:0, max:1, step:.01, v:.4}]},
  duotone:{name:'Duotone', params:[
    {k:'uDuo', label:'Amount', min:0, max:1, step:.01, v:.85},
    {k:'uDuoA', label:'Shadows', color:1, v:'#2b0b6b'},
    {k:'uDuoB', label:'Highlights', color:1, v:'#ff9a62'}]},
  leak:{name:'Light leak', params:[
    {k:'uLeak', label:'Amount', min:0, max:1, step:.01, v:.45},
    {k:'uLeakHue', label:'Hue', min:0, max:360, step:1, v:22, map:v => v / 360, fmt:v => Math.round(v) + '°', keep:1}]},
};
const hex3 = (h, out) => out.set(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
// push every effect into the shader: missing or hidden effects fall back to "no change".
// valuesOf(type): an effect's settings by uniform, with on:false if it's hidden, or nothing if it isn't used
function applyLook(U, look, valuesOf){
  for (const k of ['uGrade', 'uCurve', 'uFade', 'uSplit', 'uMono']) U[k].value = LOOKS[look][k];
  for (const [t, D] of Object.entries(FX)) {
    const e = valuesOf(t), live = e && e.on !== false;
    for (const p of D.params) {
      const v = e?.v[p.k] ?? p.v;
      if (p.color) hex3(v, U[p.k].value);
      else U[p.k].value = live || p.keep ? (p.map ? p.map(v) : v) : 0;
    }
  }
}

export {FX, LOOKS, applyLook};
