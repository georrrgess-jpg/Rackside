import './styles.css';
import { App, debugApi } from './app';

declare const __BUILD_TARGET__: string;

const root = document.getElementById('app')!;
const app = new App(root);
(window as unknown as { __rackside: unknown }).__rackside = debugApi(app);

// Hosted build: register the offline worker. The single-file artifact skips it.
if (__BUILD_TARGET__ === 'hosted' && 'serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline support is optional */
    });
  });
}
