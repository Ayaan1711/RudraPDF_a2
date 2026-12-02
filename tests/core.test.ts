import { describe, expect, it } from 'vitest';
import { parsePageRanges } from '../src/lib/pdf';

 describe('PDF page range parser', () => {
  it('parses individual pages and inclusive ranges in sorted order', () => {
    expect(parsePageRanges('5, 1-3, 3', 6)).toEqual([0, 1, 2, 4]);
  });

  it('rejects ranges outside the document', () => {
    expect(() => parsePageRanges('2-8', 6)).toThrow('Invalid page range');
    expect(() => parsePageRanges('0', 6)).toThrow('Invalid page number');
  });

  it('returns no indices for an empty expression', () => {
    expect(parsePageRanges(' , ', 4)).toEqual([]);
  });
});



import { PDFDocument } from 'pdf-lib';
import { addFormFields } from '../src/lib/formBuilder';

describe('PDF form field creation', () => {
  it('writes a standard PDF signature field rather than a text field', async () => {
    const source = await PDFDocument.create();
    source.addPage([612, 792]);
    const bytes = await addFormFields(await source.save(), [{
      id: 'signature-test', name: 'Signer_Signature', type: 'signature', page: 0,
      x: 0.1, y: 0.75, w: 0.4, h: 0.06,
    }]);
    const reopened = await PDFDocument.load(bytes);
    expect(reopened.getForm().getSignature('Signer_Signature').getName()).toBe('Signer_Signature');
  });
});



import { base64ToBytes, bytesToBase64 } from '../src/lib/sync';

describe('Cloud sync byte encoding', () => {
  it('round-trips binary PDF bytes without changing their values', () => {
    const source = new Uint8Array([0, 37, 80, 68, 70, 45, 255, 128, 10]);
    expect(base64ToBytes(bytesToBase64(source))).toEqual(source);
  });
});
