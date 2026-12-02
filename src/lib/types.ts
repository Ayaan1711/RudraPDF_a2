export type AnnotationKind = 'highlight' | 'redact' | 'rect' | 'ellipse' | 'line' | 'arrow' | 'ink' | 'text' | 'note' | 'image' | 'signature';
export type ToolKind = 'select' | AnnotationKind | 'form-text' | 'form-checkbox' | 'form-dropdown' | 'form-radio';
export type FontChoice = 'Helvetica' | 'TimesRoman' | 'Courier';

export interface Annotation {
  id: string;
  page: number;
  kind: AnnotationKind;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  opacity: number;
  strokeWidth: number;
  fill?: boolean;
  text?: string;
  points?: { x: number; y: number }[];
  imageData?: string;
  font?: FontChoice;
  bold?: boolean;
  italic?: boolean;
  comment?: string;
}

export interface FormFieldSpec {
  id: string;
  name: string;
  type: 'text' | 'checkbox' | 'dropdown' | 'radio' | 'signature';
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
  options?: string[];
  /** Why the field was signed or filled in, written into a signature field. */
  reason?: string;
}

export interface DocumentMetadata {
  title: string;
  author: string;
  subject: string;
  keywords: string;
}

/** Where the watermark sits on the page: across the middle, upright in the middle, or along the foot. */
export type WatermarkPosition = 'diagonal' | 'center' | 'bottom';
/** “3” or “3 of 12”. */
export type PageNumberFormat = 'plain' | 'of';
export type PageNumberCorner = 'bottom-center' | 'bottom-right' | 'top-right';

export interface ExportOptions {
  flattenForms: boolean;
  pageNumbers: boolean;
  /** Skip the cover: numbering starts on page 2, and page 1 is left bare. */
  pageNumberSkipFirst: boolean;
  pageNumberFormat: PageNumberFormat;
  pageNumberCorner: PageNumberCorner;
  watermark: string;
  /** Any colour; the default is the studio's muted grey. */
  watermarkColor: string;
  /** 0.03 to 0.8, how faint the mark is. */
  watermarkOpacity: number;
  /** The mark's height as a share of the page's shorter side, 0.03 to 0.16. */
  watermarkSize: number;
  watermarkPosition: WatermarkPosition;
  metadata: DocumentMetadata;
}
