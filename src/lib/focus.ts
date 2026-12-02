/**
 * Dialogs take the screen, so they take the keyboard with them: Tab stays inside
 * the open dialog, Escape closes it, and focus goes back to the control that
 * opened it once the dialog is gone.
 */
const FOCUSABLE = 'a[href], button:not(:disabled), input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])';

export function trapDialogFocus() {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => { /* nothing to trap */ };
  let dialog: HTMLElement | null = null;
  let opener: HTMLElement | null = null;

  const visible = (item: HTMLElement) => item.offsetParent !== null || item === document.activeElement;
  const itemsIn = (open: HTMLElement) => [...open.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);
  const openDialog = () => document.querySelector<HTMLElement>('[aria-modal="true"]');

  const sync = () => {
    const open = openDialog();
    if (open === dialog) return;
    if (dialog) {
      const previous = opener;
      dialog = null; opener = null;
      previous?.focus?.();
    }
    if (!open) return;
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog = open;
    open.setAttribute('tabindex', '-1');
    const first = itemsIn(open)[0];
    (first ?? open).focus();
  };

  const keydown = (event: KeyboardEvent) => {
    if (!dialog) return;
    if (event.key === 'Escape') {
      // Every dialog shares its close button, which is the way out from the keyboard.
      dialog.querySelector<HTMLElement>('.close-button')?.click();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = itemsIn(dialog);
    if (!items.length) { event.preventDefault(); dialog.focus(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialog.contains(active))) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (active === last || !dialog.contains(active))) { event.preventDefault(); first.focus(); }
  };

  const observer = new MutationObserver(sync);
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('keydown', keydown, true);
  sync();
  return () => {
    observer.disconnect();
    window.removeEventListener('keydown', keydown, true);
  };
}
