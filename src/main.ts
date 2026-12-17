import './styles.css';
import './match.css';
import './features';
import { App, debugApi } from './app';
// V10: the component layer loads after every screen stylesheet so it alone sets a control's look
import './ui/components.css';
// V23: the design layer (tokens, buttons, header) and the one delegated press/ripple/haptic listener
import './ui/ui-v23.css';
// V23 wave 2 (D1): the menu screens' refresh (Home, Career, Club, Quests, Settings, Academy, Nights)
import './ui/screens-v23.css';
import './ui/press';
import { audio } from './audio/engine';
import { installNoBounce } from './ui/nobounce';
import { installNoLoupe } from './ui/no-loupe';
import './ui/anim-pause';

declare const __BUILD_TARGET__: string;

const root = document.getElementById('app')!;
const app = new App(root);
installNoBounce(root);
installNoLoupe();
(window as unknown as { __rackside: unknown }).__rackside = debugApi(app);

// Hosted build: register the offline worker. The single-file artifact skips it.
if (__BUILD_TARGET__ === 'hosted' && 'serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        // once the worker controls the page, fetch every audio file in idle time so music plays offline
        const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 3000));
        idle(() => void audio.warmCache().then((n) => (app.offlineAudio = n)));
      })
      .catch(() => {
        /* offline support is optional */
      });
  });
}
