import { Sticker } from './ui.jsx';

/** A small vintage postage stamp with a hand-stamped postmark. Purely decorative. */
export const PostStamp = ({ art, tone = 'dots', className = '' }) => (
  <span className={`post ${className}`} aria-hidden="true"><span className="perf"><span className={`post-face ${tone}`}><Sticker name={art} /><span className="post-word">Yarnery post</span></span></span>
    <svg className="postmark" viewBox="0 0 120 60"><circle cx="30" cy="30" r="24" /><circle cx="30" cy="30" r="17" /><path d="M56 18q8-6 16 0t16 0t16 0t16 0M56 28q8-6 16 0t16 0t16 0t16 0M56 38q8-6 16 0t16 0t16 0t16 0" /></svg></span>
);
/** A section heading with a little sticker beside it. */
export const Title = ({ sticker, children }) => <div className="title"><h2>{children}</h2><Sticker name={sticker} /></div>;
/** Dividers between sections: a torn paper edge, crochet lace, or a flower on a fine double line. */
export const Torn = ({ tone }) => <div className={`torn ${tone}`} aria-hidden="true" />;
export const Lace = () => <div className="lace-edge" aria-hidden="true" />;
export const Sprig = ({ sticker = 'blossom' }) => <div className="sprig" aria-hidden="true"><span /><Sticker name={sticker} /><span /></div>;
