import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import type { FormFieldSpec } from './types';

export async function addFormFields(bytes: Uint8Array, fields: FormFieldSpec[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const form = doc.getForm();
  const radioGroups = new Map<string, ReturnType<typeof form.createRadioGroup>>();
  const usedNames = new Set(form.getFields().map((item) => item.getName()));
  for (const field of fields) {
    if (field.page < 0 || field.page >= doc.getPageCount()) continue;
    const page = doc.getPage(field.page);
    const { width, height } = page.getSize();
    const rect = { x: field.x * width, y: height - (field.y + field.h) * height, width: Math.max(18, field.w * width), height: Math.max(14, field.h * height) };
    const baseName = field.name.trim().replace(/[^\w.-]/g, '_') || `field_${field.id.slice(0, 8)}`;
    let safeName = baseName;
    let suffix = 2;
    while (usedNames.has(safeName)) safeName = `${baseName}_${suffix++}`;
    usedNames.add(safeName);
    if (field.type === 'signature') {
      const signature = form.createTextField(safeName);
      signature.addToPage(page, rect);
      signature.acroField.dict.set(PDFName.of('FT'), PDFName.of('Sig'));
      // A signature field carries why it was signed and when, so the reader of the
      // file is told the name it was signed with and the day, not only the mark.
      signature.acroField.dict.set(PDFName.of('Reason'), PDFString.of(field.reason ?? 'Signed in RudraPDF'));
      signature.acroField.dict.set(PDFName.of('M'), PDFString.of(new Date().toISOString().slice(0, 10)));
    } else if (field.type === 'text') {
      const input = form.createTextField(safeName);
      input.addToPage(page, rect);
    } else if (field.type === 'checkbox') {
      form.createCheckBox(safeName).addToPage(page, rect);
    } else if (field.type === 'dropdown') {
      const dropdown = form.createDropdown(safeName);
      dropdown.addOptions(field.options?.length ? field.options : ['Option 1', 'Option 2']);
      dropdown.addToPage(page, rect);
    } else {
      const groupName = safeName;
      let group = radioGroups.get(groupName);
      if (!group) { group = form.createRadioGroup(groupName); radioGroups.set(groupName, group); }
      const options = field.options?.length ? field.options : ['Choice'];
      options.forEach((option, index) => group!.addOptionToPage(option, page, { x: rect.x + index * 20, y: rect.y, width: 14, height: 14 }));
    }
  }
  return doc.save({ useObjectStreams: true });
}

export async function inspectFormFields(bytes: Uint8Array): Promise<{ name: string; type: string }[]> {
  try {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    return doc.getForm().getFields().map((field) => ({ name: field.getName(), type: field.constructor.name.replace('PDF', '').replace('Field', '') }));
  } catch {
    return [];
  }
}
