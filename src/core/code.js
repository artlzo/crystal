// A component and its props, written as the code that draws it on another site. Used by Copy code and the gallery.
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

export {write};
