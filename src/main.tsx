import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { applyTheme, readStoredThemeId, themeById } from './lib/theme';
import { goToStudio, holdPendingDocument } from './lib/route';
import { trapDialogFocus } from './lib/focus';
import './styles.css';
import './theme.css';

applyTheme(themeById(readStoredThemeId()));
trapDialogFocus();

/* A PDF opened from Files, Mail or another app, as the manifest's file handler
   promises, is handed to the studio, which is told even when it is already open. */
interface LaunchParams { files?: { getFile: () => Promise<File> }[] }
const launchQueue = (window as unknown as { launchQueue?: { setConsumer: (consumer: (params: LaunchParams) => void) => void } }).launchQueue;
if (launchQueue) {
  launchQueue.setConsumer((params) => {
    void (async () => {
      const file = await params.files?.[0]?.getFile();
      if (!file) return;
      holdPendingDocument({ bytes: new Uint8Array(await file.arrayBuffer()), name: file.name });
      goToStudio();
    })().catch(() => { /* a file that cannot be read opens nothing */ });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><App /></React.StrictMode>,
);
