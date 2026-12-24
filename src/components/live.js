// Turns a create...(element, props) function into a React component that fills its box: give it a height.
import {createElement, useEffect, useRef} from 'react';

export const live = (load, name) => function Live({className, style, label = name, ...props}){
  const host = useRef(null), shown = useRef(null), latest = useRef(props), known = useRef([]);
  latest.current = props;
  useEffect(() => {
    let gone = false;
    // three.js loads with the first one, in the browser only
    load().then(create => { if (!gone) shown.current = create(host.current, latest.current); })
      .catch(err => console.error(`${name} could not start.`, err));
    return () => { gone = true; shown.current?.dispose(); shown.current = null; };
  }, []);
  useEffect(() => {
    // a prop that was taken away goes back to its default
    const cleared = Object.fromEntries(known.current.filter(k => !(k in props)).map(k => [k, undefined]));
    known.current = Object.keys(props);
    shown.current?.update({...cleared, ...props});
  });
  return createElement('div', {ref:host, role:'img', 'aria-label':label, className, style:{position:'relative', ...style}});
};
