// <Crystal shape="shard" material="glass" settings={{IOR:1.3}} spin style={{height:400}} />
// The props are listed in create-crystal.js (DEFAULTS). Give it a height: it fills its box.
import {createElement, useEffect, useRef} from 'react';

export function Crystal({className, style, label = '3D crystal', ...props}){
  const host = useRef(null), live = useRef(null), latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    let gone = false;
    // three.js loads with the first crystal, in the browser only
    import('./create-crystal.js').then(({createCrystal}) => { if (!gone) live.current = createCrystal(host.current, latest.current); })
      .catch(err => console.error('Crystal could not start.', err));
    return () => { gone = true; live.current?.dispose(); live.current = null; };
  }, []);
  const known = useRef([]);
  useEffect(() => {
    // a prop that was taken away goes back to its default
    const cleared = Object.fromEntries(known.current.filter(k => !(k in props)).map(k => [k, undefined]));
    known.current = Object.keys(props);
    live.current?.update({...cleared, ...props});
  });
  return createElement('div', {ref:host, role:'img', 'aria-label':label, className, style:{position:'relative', ...style}});
}
