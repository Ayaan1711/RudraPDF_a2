import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getPageLines, loadPdf } from './pdf';

export type OfficeFormat = 'docx' | 'xlsx' | 'csv' | 'pptx';
const xmlEscape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cleanPdfText = (text: string) => Array.from(text, (char) => char.codePointAt(0)! <= 255 ? char : '?').join('');

function docxPackage(lines: string[][]): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  const body = lines.map((page, pageIndex) => `${pageIndex ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : ''}${page.map((line) => `<w:p><w:r><w:t xml:space="preserve">${xmlEscape(line)}</w:t></w:r></w:p>`).join('')}`).join('');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="900" w:right="900" w:bottom="900" w:left="900"/></w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

async function pptxPackage(pages: string[][]): Promise<Uint8Array> {
  const zip = new JSZip();
  const relNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const pNs = 'http://schemas.openxmlformats.org/presentationml/2006/main';
  const aNs = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>${pages.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>`);
  zip.file('_rels/.rels', `<Relationships xmlns="${relNs}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`);
  zip.file('ppt/presentation.xml', `<p:presentation xmlns:p="${pNs}" xmlns:a="${aNs}"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/></p:sldMasterIdLst><p:sldIdLst>${pages.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="wide"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  zip.file('ppt/_rels/presentation.xml.rels', `<Relationships xmlns="${relNs}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>${pages.map((_, i) => `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join('')}</Relationships>`);
  zip.file('ppt/slideMasters/slideMaster1.xml', `<p:sldMaster xmlns:p="${pNs}" xmlns:a="${aNs}"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" tx1="dk1" tx2="dk2" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="1" r:id="rId1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/></p:sldLayoutIdLst></p:sldMaster>`);
  zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', `<Relationships xmlns="${relNs}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`);
  zip.file('ppt/slideLayouts/slideLayout1.xml', `<p:sldLayout xmlns:p="${pNs}" xmlns:a="${aNs}" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
  zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', `<Relationships xmlns="${relNs}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`);
  pages.forEach((lines, index) => {
    const shapes = lines.slice(0, 24).map((line, lineIndex) => {
      const y = 450000 + lineIndex * 230000;
      const fontSize = lineIndex === 0 ? 2600 : 1700;
      return `<p:sp><p:nvSpPr><p:cNvPr id="${lineIndex + 2}" name="Text ${lineIndex + 1}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="650000" y="${y}"/><a:ext cx="10900000" cy="210000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square"/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="${fontSize}"/><a:t>${xmlEscape(line)}</a:t></a:r><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>`;
    }).join('');
    zip.file(`ppt/slides/slide${index + 1}.xml`, `<p:sld xmlns:p="${pNs}" xmlns:a="${aNs}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
    zip.file(`ppt/slides/_rels/slide${index + 1}.xml.rels`, `<Relationships xmlns="${relNs}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`);
  });
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function convertPdfToOffice(bytes: Uint8Array, format: OfficeFormat): Promise<Uint8Array | string> {
  const doc = await loadPdf(bytes);
  const pages: string[][] = [];
  for (let page = 1; page <= doc.numPages; page += 1) pages.push((await getPageLines(doc, page)).map((line) => line.text));
  if (format === 'docx') return docxPackage(pages);
  const rows = pages.flatMap((lines, pageIndex) => [ ...(pageIndex ? [['']] : []), ...lines.map((line) => line.split(/\t+|\s{2,}/).map((cell) => cell.trim()).filter(Boolean).length > 1 ? line.split(/\t+|\s{2,}/).map((cell) => cell.trim()) : [line]) ]);
  if (format === 'csv') return rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\r\n');
  if (format === 'xlsx') {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(workbook, sheet, 'PDF content');
    return XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  }
  return pptxPackage(pages);
}

function decodeXml(value: string) {
  return value.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

async function officeText(file: File): Promise<string[][]> {
  const ext = file.name.toLowerCase().split('.').pop();
  if (ext === 'csv') return (await file.text()).split(/\r?\n/).map((line) => line.split(',').map((part) => part.replace(/^"|"$/g, '').replace(/""/g, '"')));
  if (ext === 'xlsx' || ext === 'xls') {
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    return workbook.SheetNames.flatMap((name) => XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, raw: false }) as string[][]);
  }
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  if (ext === 'docx') {
    const xml = await zip.file('word/document.xml')?.async('text');
    if (!xml) throw new Error('This Word document has no readable document.xml.');
    return xml.split('</w:p>').map((paragraph) => [...paragraph.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((match) => decodeXml(match[1])).join('')).filter(Boolean).map((line) => [line]);
  }
  if (ext === 'pptx') {
    const slideFiles = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).sort((a, b) => Number(a.match(/slide(\d+)/)?.[1]) - Number(b.match(/slide(\d+)/)?.[1]));
    const result: string[][] = [];
    for (const name of slideFiles) {
      const xml = await zip.file(name)!.async('text');
      const paragraphs = xml.match(/<a:p[\s\S]*?<\/a:p>/g) ?? [];
      result.push(...paragraphs.map((paragraph) => [...paragraph.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((match) => decodeXml(match[1])).join('')).filter(Boolean).map((line) => [line]));
      if (!paragraphs.length) result.push(['']);
    }
    if (result.length) return result;
  }
  throw new Error('Supported inputs are DOCX, XLSX, CSV, and PPTX.');
}

export async function convertOfficeToPdf(file: File): Promise<Uint8Array> {
  const rows = await officeText(file);
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([612, 792]);
  let y = 742;
  for (const row of rows) {
    const text = cleanPdfText(row.join('    ')).trim();
    if (!text) { y -= 10; continue; }
    const isHeading = text.length < 80 && (text === text.toUpperCase() || /^slide\s+\d+/i.test(text));
    const size = isHeading ? 15 : 10.5;
    const activeFont = isHeading ? bold : font;
    const wrapped = text.match(/.{1,95}(?:\s|$)/g) ?? [text];
    for (const part of wrapped) {
      if (y < 50) { page = doc.addPage([612, 792]); y = 742; }
      page.drawText(part.trim(), { x: 52, y, size, font: activeFont, color: isHeading ? rgb(0.12, 0.18, 0.3) : rgb(0.18, 0.2, 0.24), maxWidth: 500 });
      y -= isHeading ? 24 : 16;
    }
  }
  doc.setTitle(file.name.replace(/\.[^.]+$/, ''));
  return doc.save({ useObjectStreams: true });
}
