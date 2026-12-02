import { useState } from 'react';

const SEEN_KEY = 'rudrapdf.studio.tour';

/** Shown once, the first time the studio opens, so the gestures are not invisible. */
export default function FirstRunCard() {
  const [seen, setSeen] = useState(() => {
    try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return true; }
  });
  if (seen) return null;
  const dismiss = () => {
    setSeen(true);
    try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* storage can be unavailable */ }
  };
  return <aside className="first-run" role="status" aria-label="Getting started">
    <div className="first-run-heading"><b>Three gestures do most of the work</b><button className="close-button" onClick={dismiss} aria-label="Dismiss the getting-started card">×</button></div>
    <ul>
      <li><span aria-hidden="true">☝</span><span><b>One finger draws.</b> Pick a tool, then drag on the page; the tool stays armed for the next mark.</span></li>
      <li><span aria-hidden="true">✌</span><span><b>Two fingers pinch.</b> Spread or close them to zoom, and tap with two to undo the last mark.</span></li>
      <li><span aria-hidden="true">▤</span><span><b>The dock swaps the pane.</b> Pages, Document or Tools, one at a time on a phone.</span></li>
    </ul>
    <button className="primary-button full-width" onClick={dismiss}>Got it</button>
  </aside>;
}
