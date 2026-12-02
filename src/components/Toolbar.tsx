import { Fragment } from 'react';
import type { Annotation, FontChoice, ToolKind } from '../lib/types';
import ToolIcon, { type IconName } from './ToolIcons';

interface Props {
  activeTool: ToolKind;
  onTool: (tool: ToolKind) => void;
  color: string;
  onColor: (color: string) => void;
  opacity: number;
  onOpacity: (value: number) => void;
  strokeWidth: number;
  onStrokeWidth: (value: number) => void;
  fill: boolean;
  onFill: (value: boolean) => void;
  font: FontChoice;
  onFont: (font: FontChoice) => void;
  bold: boolean;
  onBold: (value: boolean) => void;
  italic: boolean;
  onItalic: (value: boolean) => void;
  selected: Annotation | null;
  onDelete: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onToolkit: () => void;
  onExport: () => void;
  onPrint: () => void;
}

interface ToolSpec {
  key: ToolKind;
  label: string;
  title: string;
  shortcut: string;
}

// Tools are grouped as a document tool groups them: navigate, comment, draw,
// insert, then protect, with a divider between each family.
const groups: ToolSpec[][] = [
  [{ key: 'select', label: 'Select', title: 'Select, move or resize a mark-up', shortcut: 'V' }],
  [
    { key: 'highlight', label: 'Highlight', title: 'Highlight text', shortcut: 'H' },
    { key: 'text', label: 'Text', title: 'Add text to the page', shortcut: 'T' },
    { key: 'note', label: 'Note', title: 'Leave a sticky note', shortcut: 'N' },
    { key: 'ink', label: 'Ink', title: 'Draw freehand', shortcut: 'I' },
  ],
  [
    { key: 'rect', label: 'Rectangle', title: 'Draw a rectangle', shortcut: 'R' },
    { key: 'ellipse', label: 'Ellipse', title: 'Draw an ellipse', shortcut: 'E' },
    { key: 'line', label: 'Line', title: 'Draw a line', shortcut: 'L' },
    { key: 'arrow', label: 'Arrow', title: 'Draw an arrow', shortcut: 'A' },
  ],
  [
    { key: 'image', label: 'Image', title: 'Place an image', shortcut: 'G' },
    { key: 'signature', label: 'Sign', title: 'Place a signature', shortcut: 'S' },
  ],
  [{ key: 'redact', label: 'Redact', title: 'Redact, then apply it on export', shortcut: 'D' }],
];

// Only the controls the chosen tool uses are shown, the way a document toolbar
// keeps its property strip to what is being drawn.
const styleFor = (tool: ToolKind) => ({
  type: tool === 'text' || tool === 'note' || tool === 'signature',
  width: tool === 'highlight' || tool === 'rect' || tool === 'ellipse' || tool === 'line' || tool === 'arrow' || tool === 'ink',
  opacity: tool === 'highlight' || tool === 'rect' || tool === 'ellipse' || tool === 'line' || tool === 'arrow' || tool === 'ink',
  fill: tool === 'rect' || tool === 'ellipse',
});

export default function Toolbar(props: Props) {
  const style = styleFor(props.activeTool);
  return <div className="toolbar-wrap">
    <div className="toolbar-main">
      <div className="tool-groups" role="toolbar" aria-label="Mark-up tools">
        {groups.map((group, index) => <Fragment key={group[0].key}>
          {index > 0 && <span className="toolbar-divider" aria-hidden="true" />}
          <div className="tool-group">
            {group.map((tool) => <button
              key={tool.key}
              type="button"
              className={`tool-button ${props.activeTool === tool.key ? 'active' : ''}`}
              title={`${tool.title} (${tool.shortcut})`}
              aria-label={tool.title}
              aria-pressed={props.activeTool === tool.key}
              onClick={() => props.onTool(tool.key)}
            >
              <span className="tool-icon"><ToolIcon name={tool.key as IconName} /></span>
              <span className="tool-label">{tool.label}</span>
            </button>)}
          </div>
        </Fragment>)}
      </div>
      <span className="toolbar-divider" aria-hidden="true" />
      <div className="style-controls style-strip">
        <label className="swatch-control" title="Mark-up colour">
          <input aria-label="Mark-up colour" type="color" value={props.color} onChange={(event) => props.onColor(event.target.value)} />
          <span className="swatch-dot" style={{ background: props.color }} aria-hidden="true" />
        </label>
        {style.type && <>
          <label className="select-control" title="Text font"><select aria-label="Text font" value={props.font} onChange={(event) => props.onFont(event.target.value as FontChoice)}><option value="Helvetica">Helvetica</option><option value="TimesRoman">Times</option><option value="Courier">Courier</option></select></label>
          <div className="segmented-control" role="group" aria-label="Text style">
            <button type="button" className={`style-button ${props.bold ? 'active' : ''}`} title="Bold" aria-pressed={props.bold} onClick={() => props.onBold(!props.bold)}><b>B</b></button>
            <button type="button" className={`style-button ${props.italic ? 'active' : ''}`} title="Italic" aria-pressed={props.italic} onClick={() => props.onItalic(!props.italic)}><i>I</i></button>
          </div>
        </>}
        {style.width && <label className="slider-control" title={`Stroke width: ${props.strokeWidth}`}><ToolIcon name="weight" size={15} /><input aria-label="Stroke width" aria-valuetext={`${props.strokeWidth} pixels`} type="range" min="1" max="12" value={props.strokeWidth} onChange={(event) => props.onStrokeWidth(Number(event.target.value))} /><span className="slider-value">{props.strokeWidth}</span></label>}
        {style.opacity && <label className="slider-control" title={`Opacity: ${Math.round(props.opacity * 100)}%`}><ToolIcon name="opacity" size={15} /><input aria-label="Opacity" aria-valuetext={`${Math.round(props.opacity * 100)} percent`} type="range" min="10" max="100" value={Math.round(props.opacity * 100)} onChange={(event) => props.onOpacity(Number(event.target.value) / 100)} /><span className="slider-value">{Math.round(props.opacity * 100)}</span></label>}
        {style.fill && <label className="check-control"><input type="checkbox" checked={props.fill} onChange={(event) => props.onFill(event.target.checked)} /> Fill</label>}
      </div>
      <div className="toolbar-spacer" />
      <div className="document-actions">
        <div className="segmented-control" role="group" aria-label="History">
          <button type="button" className="icon-action" onClick={props.onUndo} disabled={!props.canUndo} title="Undo (Ctrl Z)" aria-label="Undo"><ToolIcon name="undo" size={17} /></button>
          <button type="button" className="icon-action" onClick={props.onRedo} disabled={!props.canRedo} title="Redo (Ctrl Shift Z)" aria-label="Redo"><ToolIcon name="redo" size={17} /></button>
        </div>
        <button type="button" className="icon-action" onClick={props.onDelete} disabled={!props.selected} title="Delete the selected mark-up" aria-label="Delete"><ToolIcon name="trash" size={17} /></button>
        <span className="toolbar-divider" aria-hidden="true" />
        <button type="button" className="ghost-action" onClick={props.onPrint} title="Print the page"><ToolIcon name="print" size={16} /><span>Print</span></button>
        <button type="button" className="ghost-action" onClick={props.onToolkit} title="Open the toolkit"><ToolIcon name="toolkit" size={16} /><span>Toolkit</span></button>
        <button type="button" className="primary-button export-button" onClick={props.onExport}>Export PDF</button>
      </div>
    </div>
  </div>;
}
