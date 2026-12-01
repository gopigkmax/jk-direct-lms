/**
 * The JK DIRECT opening animation (styles: `.jk-intro` in globals.css).
 *
 * It must paint before anything else — before React, before the session is resolved — so it is a
 * tiny inline script in the first chunk the server sends, not a component. The script builds the
 * overlay itself (outside React's tree, which React 19 tolerates in <body>), so hydration never
 * sees it. It plays on every full page load — opening the site, a reload, each launch of the
 * installed app. Moving between pages inside the app is not a page load, so it never replays. A tap skips.
 *
 * The wordmark is the brand's own: bold capitals, the R and E together in gold. Don't restyle it.
 */
const LETTERS: [string, boolean][] = [
  ['J', false],
  ['K', false],
  [' ', false],
  ['D', false],
  ['I', false],
  ['R', true],
  ['E', true],
  ['C', false],
  ['T', false],
]

const word = LETTERS.map(([ch, gold], n) => (ch === ' ' ? `<span class="jk-gap" style="--n:${n}"></span>` : `<span style="--n:${n}"${gold ? ' class="jk-gold"' : ''}>${ch}</span>`)).join('')

const markup =
  `<div class="jk-glow"></div>` +
  `<div class="jk-mark"><svg class="jk-ring" viewBox="0 0 112 112" aria-hidden="true"><circle cx="56" cy="56" r="54"/></svg><img src="/brand/logo.png" alt=""></div>` +
  `<div class="jk-word" aria-hidden="true">${word}</div>` +
  `<div class="jk-since" aria-hidden="true">SINCE 2019</div>` +
  `<div class="jk-bar" aria-hidden="true"><i></i></div>`

const script = `(function(){try{
var calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var el=document.createElement('div');
el.className='jk-intro';el.setAttribute('role','status');el.setAttribute('aria-label','Opening JK Direct');
el.innerHTML=${JSON.stringify(markup)};
document.body.appendChild(el);
var done=false;
function leave(){if(done)return;done=true;el.classList.add('jk-out');setTimeout(function(){el.remove()},600)}
el.addEventListener('click',leave);
setTimeout(leave,calm?700:3300);
}catch(e){}})();`

export function Intro() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />
}
