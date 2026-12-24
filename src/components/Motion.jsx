import { useEffect, useRef, useState } from 'react';
import doll from '../assets/photos/doll.webp?url';
import { PostStamp } from './Decor.jsx';
import { Sticker } from './ui.jsx';

const KEY = 'yarnery-still', calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const saved = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

/** Lets anyone switch the moving decorations off. The choice is remembered. */
export function MotionSwitch() {
  const [still, setStill] = useState(saved);
  useEffect(() => { document.documentElement.classList.toggle('still', still); try { localStorage.setItem(KEY, still ? '1' : '0'); } catch { /* lasts for this visit */ } }, [still]);
  return <button className="motion-switch" onClick={() => setStill(!still)}>{still ? 'Play motion' : 'Pause motion'}</button>;
}

/** Little blossoms drifting down the hero. */
const FALL = [[6, 0, 13, 22], [19, -7, 16, 16], [37, -3, 14, 19], [52, -10, 17, 15], [66, -5, 13, 21], [81, -12, 16, 17], [94, -2, 15, 20]];
export const Blossoms = () => <div className="blossoms" aria-hidden="true">{FALL.map(([x, delay, time, size]) => <Sticker key={x} name="blossom" style={{ left: `${x}%`, width: size, animationDelay: `${delay}s`, animationDuration: `${time}s` }} />)}</div>;

/** A few blossoms and a butterfly that drift behind every page. Kept faint so forms stay easy to read. */
export const Ambient = ({ quiet }) => <div className={`ambient ${quiet ? 'quiet' : ''}`} aria-hidden="true">{[[2, -3, 24, 20], [95, -14, 27, 24], [8, -19, 30, 15], [90, -7, 25, 17]].map(([x, delay, time, size]) => <Sticker key={x} name="blossom" style={{ left: `${x}%`, width: size, animationDelay: `${delay}s`, animationDuration: `${time}s` }} />)}<span className="wander"><Sticker name="butterfly" /></span></div>;

/** The hero doll, stepping out of a giant postage stamp with yarn winding round her. Tap her and she hops. */
const BACK = 'M66 496C14 452 58 396 196 392C330 388 398 372 392 300C386 214 344 120 262 66C204 28 132 22 122 62C114 96 164 96 154 58C146 22 84 14 44 56';
const FRONT = 'M352 508C284 552 128 552 66 496';
const Yarn = ({ d, id, className }) => <svg className={`strand ${className}`} viewBox="0 0 430 570" aria-hidden="true"><mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="430" height="570"><path className="draw" d={d} pathLength="1" /></mask><g mask={`url(#${id})`}><path d={d} stroke="#A8687A" strokeWidth="7" /><path d={d} stroke="#E9C3C6" strokeWidth="5" strokeDasharray="3 5" /></g></svg>;
export function DollStage() {
  const [hops, setHops] = useState(0);
  return (
    <div className="doll-stage"><span className="big-stamp" aria-hidden="true"><span className="perf"><span className="big-face gingham" /></span></span>
      <Yarn d={BACK} id="yarn-back" className="back" />
      <button className="doll" aria-label="Say hello to our crochet doll" onClick={() => setHops(hops + 1)}><img key={hops} className={hops ? 'hop' : ''} src={doll} alt="Handmade crochet doll with long curly brown hair and a white flower clip, a blue top, a cream frilled skirt, a red shoulder bag and mustard boots" /></button>
      <Yarn d={FRONT} id="yarn-front" className="front" />
      {hops > 0 && <span className="hearts" key={`h${hops}`} aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <Sticker key={i} name="heart" style={{ '--x': `${(i - 2) * 46}px`, animationDelay: `${i * 70}ms` }} />)}</span>}
      <Sticker name="yarn" className="ball" aria-hidden="true" /><Sticker name="butterfly" className="flutter" aria-hidden="true" /><Sticker name="bow" className="d-bow" aria-hidden="true" /><PostStamp art="blossom" className="d-stamp" /></div>
  );
}

/** A yarn ball that rolls along as the page scrolls, leaving its thread behind. */
export function YarnRoll() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; let frame = 0;
    const place = () => {
      frame = 0; const box = el.getBoundingClientRect();
      const t = calm() || document.documentElement.classList.contains('still') ? .8 : Math.min(1, Math.max(0, (innerHeight - box.top) / (innerHeight * .95)));
      el.style.setProperty('--t', t.toFixed(4)); el.style.setProperty('--turn', `${(t * (box.width - 46) / 23 * 57.3).toFixed(1)}deg`);
    };
    const ask = () => { frame ||= requestAnimationFrame(place); };
    place(); addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask);
    return () => { cancelAnimationFrame(frame); removeEventListener('scroll', ask); removeEventListener('resize', ask); };
  }, []);
  return <div className="wrap" aria-hidden="true"><div className="yarn-roll" ref={ref}><span className="thread" /><span className="roller"><Sticker name="yarn" /></span></div></div>;
}
