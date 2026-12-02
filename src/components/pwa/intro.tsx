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
const markup =
  `<div class="jk-word" aria-hidden="true">JK DI<span class="jk-gold">RE</span>CT<span class="jk-shine">JK DIRECT</span></div>` +
  `<div class="jk-line" aria-hidden="true"></div>`

const script = `(function(){try{
var calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var el=document.createElement('div');
el.className='jk-intro jk-night';el.setAttribute('role','status');el.setAttribute('aria-label','Opening JK Direct');
el.innerHTML=${JSON.stringify(markup)};
document.body.appendChild(el);
var done=false;
function leave(){if(done)return;done=true;el.classList.add('jk-out');setTimeout(function(){el.remove()},600)}
el.addEventListener('click',leave);
setTimeout(leave,calm?700:2300);
}catch(e){}})();`

export function Intro() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />
}
