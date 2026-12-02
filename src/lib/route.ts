/** RudraPDF has two pages: the home page at `#/` and the studio at `#/studio/<intent>`.
    Routing stays on the hash because the published build is served as plain files,
    where only `/` exists and any other path would not be found on a direct load. */

export type View = 'landing' | 'studio';

/** What a home-page card asks the studio to open once it is up. */
export type StudioIntent = 'open' | 'create' | 'organize' | 'convert' | 'compress' | 'secure' | 'sign' | 'sync' | 'handover';

const STUDIO_PREFIX = '#/studio';
const LANDING_HASH = '#/';
const INTENTS: StudioIntent[] = ['open', 'create', 'organize', 'convert', 'compress', 'secure', 'sign', 'sync', 'handover'];

export interface PendingDocument { bytes: Uint8Array; name: string }

/** The home page reads a chosen file itself; it is held here so the studio opens it
    instead of the sample document. Taken once, so a later visit starts fresh. */
let pending: PendingDocument | null = null;
const listeners = new Set<(document: PendingDocument) => void>();

export const holdPendingDocument = (document: PendingDocument) => {
  pending = document;
  // `launchQueue` hands a file to an app that is already open, so the studio, which
  // is mounted behind the home page, is told instead of finding it on a later visit.
  listeners.forEach((listener) => listener(document));
};
export const takePendingDocument = (): PendingDocument | null => { const held = pending; pending = null; return held; };
export const subscribeToPendingDocument = (listener: (document: PendingDocument) => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const parseView = (hash: string): View =>
  hash.trim().toLowerCase().startsWith(STUDIO_PREFIX) ? 'studio' : 'landing';

export const parseIntent = (hash: string): StudioIntent | null => {
  const trimmed = hash.trim().toLowerCase();
  if (!trimmed.startsWith(`${STUDIO_PREFIX}/`)) return null;
  const intent = trimmed.slice(STUDIO_PREFIX.length + 1) as StudioIntent;
  return INTENTS.includes(intent) ? intent : null;
};

export const studioHash = (intent?: StudioIntent): string => intent ? `${STUDIO_PREFIX}/${intent}` : STUDIO_PREFIX;

export const readView = (): View => parseView(typeof window === 'undefined' ? '' : window.location.hash);

export const readIntent = (): StudioIntent | null => parseIntent(typeof window === 'undefined' ? '' : window.location.hash);

export const goToStudio = (intent?: StudioIntent) => {
  const next = studioHash(intent);
  if (window.location.hash !== next) window.location.hash = next;
};

export const goToLanding = () => {
  if (window.location.hash !== LANDING_HASH) window.location.hash = LANDING_HASH;
};

/** Calls back on every hash change, so both pages follow the address bar and the back button. */
export const subscribeToView = (listener: () => void) => {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
};
