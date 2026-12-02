import JSZip from 'jszip';
import { addFormFields } from './formBuilder';
import type { FormFieldSpec } from './types';

export async function buildSigningPackage(bytes: Uint8Array, baseName: string): Promise<Uint8Array> {
  const doc = await (await import('pdf-lib')).PDFDocument.load(bytes, { updateMetadata: false });
  const fields: FormFieldSpec[] = [];
  const pages = doc.getPages();
  const page = pages[0];
  const { width, height } = page.getSize();
  const fieldHeight = 0.035;
  fields.push({ id: crypto.randomUUID(), name: 'Signer_Signature', type: 'signature', page: 0, x: 0.1, y: 0.78, w: 0.42, h: fieldHeight });
  fields.push({ id: crypto.randomUUID(), name: 'Signer_Date', type: 'text', page: 0, x: 0.57, y: 0.78, w: 0.25, h: fieldHeight });
  fields.push({ id: crypto.randomUUID(), name: 'Signer_Initials', type: 'text', page: 0, x: 0.84, y: 0.78, w: 0.12, h: fieldHeight });
  // Keep clear labels beside standard AcroForm signature/date/initial fields.
  page.drawText('Signature', { x: width * 0.1, y: height * 0.79, size: 9 });
  page.drawText('Date', { x: width * 0.57, y: height * 0.79, size: 9 });
  page.drawText('Initials', { x: width * 0.84, y: height * 0.79, size: 9 });
  const labeled = await doc.save();
  const signed = await addFormFields(labeled, fields);
  const zip = new JSZip();
  const filename = `${baseName.replace(/\.pdf$/i, '') || 'document'}-signing-copy.pdf`;
  zip.file(filename, signed);
  zip.file('instructions.txt', [
    'LOCAL SIGNING REQUEST',
    '',
    'Open the enclosed PDF in a signing-capable PDF reader. Apply a digital signature to the empty Signer_Signature field, fill Signer_Date and Signer_Initials, then save a copy and return it to the requester.',
    '',
    'This package was prepared locally. It is not hosted or tracked by RudraPDF. Signer_Signature is a standard empty AcroForm /Sig field; RudraPDF does not create a certificate-based digital signature or validate the signature applied by another PDF signing tool.'
  ].join('\n'));
  zip.file('request.json', JSON.stringify({ version: 1, document: filename, createdAt: new Date().toISOString(), fields: ['Signer_Signature', 'Signer_Date', 'Signer_Initials'], hosted: false, tracked: false }, null, 2));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export function openEmailDraft(subject: string, body: string) {
  window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export async function shareFile(file: File, text: string): Promise<boolean> {
  if (!navigator.share || !navigator.canShare?.({ files: [file] })) return false;
  await navigator.share({ files: [file], title: file.name, text });
  return true;
}
