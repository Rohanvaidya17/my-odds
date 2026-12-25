// Fonts bundled with the app so they load offline.
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/dm-serif-display/latin-400.css';

// Offline support. Registration fails quietly where service workers aren't
// allowed (inside a Claude artifact, or during `npm run dev`).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Ask the browser not to clear this app's saved data when space runs low.
navigator.storage?.persist?.().catch(() => {});

export const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
