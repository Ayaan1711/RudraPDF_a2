import type { ReactNode } from 'react';

export type IconName =
  | 'select' | 'highlight' | 'redact' | 'text' | 'note' | 'rect' | 'ellipse'
  | 'line' | 'arrow' | 'ink' | 'image' | 'signature'
  | 'undo' | 'redo' | 'trash' | 'print' | 'toolkit' | 'weight' | 'opacity';

// One drawing style for every tool: 24-unit grid, 1.7 stroke, round ends, and
// currentColor, so the row reads as one set the way a document toolbar should.
const icons: Record<IconName, ReactNode> = {
  select: <path d="M6 3.6v14.9l3.8-3.7 2.3 5.1 2.5-1.1-2.3-5.1H17z" />,
  highlight: <>
    <path d="M4.6 16.4l7.5-7.5 3 3-7.5 7.5H4.6z" />
    <path d="M13.5 6.5l1.3-1.3a1.7 1.7 0 012.4 0l1.6 1.6a1.7 1.7 0 010 2.4l-1.3 1.3" />
  </>,
  redact: <>
    <rect x="3.8" y="8.6" width="16.4" height="6.8" rx="1.3" fill="currentColor" stroke="none" />
    <path d="M6.5 5.4h11M6.5 18.6h11" opacity=".45" />
  </>,
  text: <>
    <path d="M5.4 6.6V5.2h13.2v1.4" />
    <path d="M12 5.2v13.6M9 18.8h6" />
  </>,
  note: <>
    <path d="M5.4 4.4h8.9l4.3 4.3v11h-13.2z" />
    <path d="M14.3 4.4v4.3h4.3" />
    <path d="M8.4 12.6h7.2M8.4 15.6h4.8" opacity=".55" />
  </>,
  rect: <rect x="4.4" y="6.4" width="15.2" height="11.2" rx="1.7" />,
  ellipse: <ellipse cx="12" cy="12" rx="7.7" ry="5.7" />,
  line: <>
    <path d="M5.2 18.8L18.8 5.2" />
    <circle cx="5.2" cy="18.8" r="1" fill="currentColor" stroke="none" />
    <circle cx="18.8" cy="5.2" r="1" fill="currentColor" stroke="none" />
  </>,
  arrow: <>
    <path d="M5.2 18.8L18.8 5.2" />
    <path d="M11.6 5.2h7.2v7.2" />
  </>,
  ink: <>
    <path d="M4.2 19.6l2.3-5.5L15.6 5a2.2 2.2 0 013.1 3.1L9.6 17.2z" />
    <path d="M13.4 7.4l3.2 3.2" />
  </>,
  image: <>
    <rect x="3.6" y="5.4" width="16.8" height="13.2" rx="2.1" />
    <circle cx="8.9" cy="10.3" r="1.6" />
    <path d="M4.6 17.1l4.9-4.4 4.1 3.6 2.6-2.2 3.2 3" />
  </>,
  signature: <>
    <path d="M4 17.6c4.6-.4 6.1-9 8.7-9 2 0 1.6 3.4 3.6 3.4 1.4 0 2.2-1.3 3.3-2.5" />
    <path d="M3.6 20.4h16.8" opacity=".55" />
  </>,
  undo: <>
    <path d="M8.4 7.8L3.9 12l4.5 4.2" />
    <path d="M3.9 12h9.6a5 5 0 015 5v2.6" />
  </>,
  redo: <>
    <path d="M15.6 7.8L20.1 12l-4.5 4.2" />
    <path d="M20.1 12h-9.6a5 5 0 00-5 5v2.6" />
  </>,
  trash: <>
    <path d="M4.4 7h15.2M9.4 7V4.4h5.2V7" />
    <path d="M6.5 7l1.1 13h8.8l1.1-13" />
    <path d="M10 11v5.2M14 11v5.2" opacity=".6" />
  </>,
  print: <>
    <path d="M7 8V4.4h10V8" />
    <path d="M7 17H5.3V9.4h13.4V17H17" />
    <rect x="7" y="13.8" width="10" height="5.8" rx=".8" />
  </>,
  toolkit: <>
    <rect x="3.8" y="3.8" width="6.9" height="6.9" rx="1.6" />
    <rect x="13.3" y="3.8" width="6.9" height="6.9" rx="1.6" />
    <rect x="3.8" y="13.3" width="6.9" height="6.9" rx="1.6" />
    <rect x="13.3" y="13.3" width="6.9" height="6.9" rx="1.6" />
  </>,
  weight: <>
    <path d="M4 6.6h16" strokeWidth="2.6" />
    <path d="M4 12h16" strokeWidth="1.7" />
    <path d="M4 17.4h16" strokeWidth="1" />
  </>,
  opacity: <>
    <circle cx="12" cy="12" r="7.8" />
    <path d="M12 4.2a7.8 7.8 0 010 15.6z" fill="currentColor" stroke="none" />
  </>,
};

export default function ToolIcon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}
