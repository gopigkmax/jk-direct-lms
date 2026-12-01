/**
 * Catches Chrome's `beforeinstallprompt` before React exists.
 *
 * The event fires early in page load and is never replayed, so a listener
 * registered when a client component hydrates routinely does not hear it —
 * which on Android means the install hint sees no held prompt and falls back to
 * telling the user nothing useful.
 *
 * A RAW inline `<script>`, not `next/script`. `next/script`'s
 * `beforeInteractive` strategy sounds like the right answer and is not: in the
 * App Router it renders an inline stub that pushes the script onto Next's
 * `self.__next_s` queue, to be run by the client runtime — i.e. around
 * hydration, which is exactly the moment we are trying to get ahead of. A plain
 * script tag in the document body is executed by the browser during parse,
 * which is what "before React" actually requires.
 *
 * Deliberately dumb: it parks the event and announces it. Every decision about
 * what to do with it lives in `src/modules/pwa/install-prompt.ts` (whose GLOBAL_KEY and
 * INSTALL_PROMPT_EVENT must match the literals below), so there is one
 * place to read and no logic stranded inside a string.
 *
 * `preventDefault()` suppresses the browser's own install chip — which is the
 * point. Chrome's is heuristic and frequently silent, so the trade is a prompt
 * we control for a prompt that often never appears at all.
 */
const CAPTURE = `(function () {
  window.__appInstallPrompt = null;
  var announce = function () {
    window.dispatchEvent(new Event('app:installprompt'));
  };
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__appInstallPrompt = e;
    announce();
  });
  window.addEventListener('appinstalled', function () {
    window.__appInstallPrompt = null;
    announce();
  });
})();`

export function InstallPromptCapture() {
  return <script dangerouslySetInnerHTML={{ __html: CAPTURE }} />
}
