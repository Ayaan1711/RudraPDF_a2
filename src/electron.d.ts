export {};

declare global {
  interface Window {
    openPdfDesktop?: {
      openFile: () => Promise<{ name: string; bytes: Uint8Array } | null>;
      saveFile: (bytes: Uint8Array, defaultName: string) => Promise<boolean>;
      onOpen: (callback: () => void) => () => void;
      onSave: (callback: () => void) => () => void;
    };
  }
}
