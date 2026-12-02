import { PDFDocument } from '@cantoo/pdf-lib';

export interface ProtectOptions {
  userPassword: string;
  ownerPassword: string;
  printing: boolean | 'lowResolution' | 'highResolution';
  copying: boolean;
  modifying: boolean;
  annotating: boolean;
  fillingForms: boolean;
}

export async function protectPdf(bytes: Uint8Array, options: ProtectOptions): Promise<Uint8Array> {
  if (!options.userPassword && !options.ownerPassword) throw new Error('Enter a user or owner password.');
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  doc.encrypt({
    userPassword: options.userPassword || undefined,
    ownerPassword: options.ownerPassword || options.userPassword,
    algorithm: 'AES-256',
    permissions: {
      printing: options.printing,
      copying: options.copying,
      modifying: options.modifying,
      annotating: options.annotating,
      fillingForms: options.fillingForms,
      contentAccessibility: true,
      documentAssembly: options.modifying,
    },
  });
  return doc.save({ useObjectStreams: true });
}

export async function unlockPdf(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  if (!password) throw new Error('Enter the document password.');
  const doc = await PDFDocument.load(bytes, { password, updateMetadata: false });
  return doc.save({ useObjectStreams: true });
}

export async function fingerprint(bytes: Uint8Array): Promise<string> {
  const source = new Uint8Array(bytes.byteLength);
  source.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', source.buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0').toUpperCase()).join('').match(/.{1,4}/g)?.join(' ') ?? '';
}
