import type { ReactNode, SVGProps } from 'react';

/**
 * Icons are hand-drawn line SVGs on a 20×20 grid, 1.5 stroke, round joins.
 * Sized in em so they follow the text around them. To add one, add an entry
 * to PATHS here (shared) or use <Svg> directly in a feature for one-offs.
 */
export type IconProps = SVGProps<SVGSVGElement> & { size?: string | number };

export function Svg({ size = '1.25em', children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

const PATHS = {
  // tools
  pages: <><path d="M5.5 2.75h6.25L15 6v10.5a.75.75 0 0 1-.75.75H5.5a.75.75 0 0 1-.75-.75v-13a.75.75 0 0 1 .75-.75Z" /><path d="M11.5 2.75V6.25H15" /><path d="M7.5 10h5M7.5 13h5" /></>,
  story: <><circle cx="10" cy="3.75" r="1.5" /><circle cx="4.5" cy="16.25" r="1.5" /><circle cx="10" cy="16.25" r="1.5" /><circle cx="15.5" cy="16.25" r="1.5" /><path d="M10 5.25v9.5" /><path d="M10 8c0 3-5.5 2.5-5.5 6.75" /><path d="M10 8c0 3 5.5 2.5 5.5 6.75" /></>,
  entities: <><circle cx="10" cy="6.5" r="3" /><path d="M4 17c.4-3.2 2.9-5 6-5s5.6 1.8 6 5" /></>,
  boards: <><rect x="2.75" y="3.25" width="14.5" height="13.5" rx="1.5" /><rect x="5.25" y="5.75" width="4" height="4" rx=".6" /><path d="M11.75 6.5h3M11.75 9h2M5.5 13.25c1.5-1.5 2.5 1 4 0s2-1.5 5 0" /></>,
  search: <><circle cx="8.75" cy="8.75" r="5" /><path d="m12.5 12.5 4.25 4.25" /></>,
  export: <><path d="M10 12.5v-9M6.75 6.25 10 3l3.25 3.25" /><path d="M4 11.5v4.25c0 .7.55 1.25 1.25 1.25h9.5c.7 0 1.25-.55 1.25-1.25V11.5" /></>,
  settings: <><path d="M3 5.5h7M14 5.5h3M3 10h3M10 10h7M3 14.5h8M15 14.5h2" /><circle cx="12" cy="5.5" r="1.75" /><circle cx="8" cy="10" r="1.75" /><circle cx="13" cy="14.5" r="1.75" /></>,
  // actions
  plus: <path d="M10 4v12M4 10h12" />,
  minus: <path d="M4 10h12" />,
  close: <path d="m5 5 10 10M15 5 5 15" />,
  check: <path d="m4.5 10.5 3.5 3.5 7.5-8" />,
  trash: <><path d="M3.75 5.5h12.5M8 5.5V3.75h4V5.5M5.5 5.5l.6 10.1c.04.65.58 1.15 1.23 1.15h5.34c.65 0 1.19-.5 1.23-1.15l.6-10.1" /><path d="M8.5 8.5v5M11.5 8.5v5" /></>,
  edit: <><path d="m12.75 3.75 3.5 3.5L7.5 16H4v-3.5l8.75-8.75Z" /><path d="m11 5.5 3.5 3.5" /></>,
  copy: <><rect x="7" y="7" width="9.5" height="9.5" rx="1.25" /><path d="M13 7V4.75c0-.7-.55-1.25-1.25-1.25h-7C4.05 3.5 3.5 4.05 3.5 4.75v7c0 .7.55 1.25 1.25 1.25H7" /></>,
  more: <><circle cx="4.5" cy="10" r=".9" fill="currentColor" /><circle cx="10" cy="10" r=".9" fill="currentColor" /><circle cx="15.5" cy="10" r=".9" fill="currentColor" /></>,
  menu: <path d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13" />,
  chevronDown: <path d="m5 7.5 5 5 5-5" />,
  chevronUp: <path d="m5 12.5 5-5 5 5" />,
  chevronLeft: <path d="m12.5 5-5 5 5 5" />,
  chevronRight: <path d="m7.5 5 5 5-5 5" />,
  arrowLeft: <path d="M16 10H4M8.5 5.5 4 10l4.5 4.5" />,
  arrowRight: <path d="M4 10h12M11.5 5.5 16 10l-4.5 4.5" />,
  arrowUp: <path d="M10 16V4M5.5 8.5 10 4l4.5 4.5" />,
  arrowDown: <path d="M10 4v12M5.5 11.5 10 16l4.5-4.5" />,
  indent: <><path d="M3.5 4.5h13M9 8.5h7.5M9 12h7.5M3.5 15.5h13" /><path d="m3.75 8 2.5 2.25-2.5 2.25" /></>,
  outdent: <><path d="M3.5 4.5h13M9 8.5h7.5M9 12h7.5M3.5 15.5h13" /><path d="M6.25 8 3.75 10.25 6.25 12.5" /></>,
  drag: <><circle cx="7.5" cy="5" r=".9" fill="currentColor" /><circle cx="12.5" cy="5" r=".9" fill="currentColor" /><circle cx="7.5" cy="10" r=".9" fill="currentColor" /><circle cx="12.5" cy="10" r=".9" fill="currentColor" /><circle cx="7.5" cy="15" r=".9" fill="currentColor" /><circle cx="12.5" cy="15" r=".9" fill="currentColor" /></>,
  folder: <path d="M2.75 5.5c0-.7.55-1.25 1.25-1.25h3.4c.35 0 .68.15.92.4L9.5 6h6.5c.7 0 1.25.55 1.25 1.25v7.5c0 .7-.55 1.25-1.25 1.25H4c-.7 0-1.25-.55-1.25-1.25V5.5Z" />,
  folderOpen: <><path d="M2.75 14.5v-9c0-.7.55-1.25 1.25-1.25h3.4c.35 0 .68.15.92.4L9.5 6h5.25c.7 0 1.25.55 1.25 1.25V8.5" /><path d="M2.9 15.2 4.7 9.4c.16-.53.65-.9 1.2-.9h10.35c.84 0 1.44.8 1.2 1.6l-1.5 5c-.16.53-.65.9-1.2.9H4.1c-.84 0-1.44-.8-1.2-1.6Z" /></>,
  browser: <><rect x="2.75" y="3.75" width="14.5" height="12.5" rx="1.5" /><path d="M2.75 7.25h14.5M5.25 5.5h.01M7.5 5.5h.01" /></>,
  save: <><path d="M4.25 3.25h9.5l3 3v9.5c0 .55-.45 1-1 1H4.25c-.55 0-1-.45-1-1V4.25c0-.55.45-1 1-1Z" /><path d="M6.5 3.25v4h6v-4M6.25 16.75v-5.5h7.5v5.5" /></>,
  warning: <><path d="M10 3 2.5 16.25h15L10 3Z" /><path d="M10 8.25v3.75M10 14.25h.01" /></>,
  info: <><circle cx="10" cy="10" r="7.25" /><path d="M10 9v5M10 6.25h.01" /></>,
  help: <><circle cx="10" cy="10" r="7.25" /><path d="M7.75 8c0-1.25 1-2.25 2.25-2.25s2.25 1 2.25 2.25c0 1.5-2.25 1.75-2.25 3.5M10 14.25h.01" /></>,
  image: <><rect x="2.75" y="3.75" width="14.5" height="12.5" rx="1.5" /><circle cx="7" cy="7.75" r="1.25" /><path d="m3 14 3.75-3.5 3 2.75 2.75-2.5L17 14.5" /></>,
  mic: <><rect x="7.5" y="2.75" width="5" height="9" rx="2.5" /><path d="M4.75 9.5c0 2.9 2.35 5.25 5.25 5.25s5.25-2.35 5.25-5.25M10 14.75v2.5" /></>,
  audio: <><path d="M3.5 8v4M6.75 5.5v9M10 3.5v13M13.25 6.5v7M16.5 8.5v3" /></>,
  play: <path d="M6.5 4.25v11.5L15.5 10l-9-5.75Z" />,
  pause: <path d="M6.75 4.5v11M13.25 4.5v11" />,
  stop: <rect x="5.25" y="5.25" width="9.5" height="9.5" rx="1" />,
  link: <><path d="M8.5 11.5a3 3 0 0 0 4.25 0l2.5-2.5A3 3 0 0 0 11 4.75l-.75.75" /><path d="M11.5 8.5a3 3 0 0 0-4.25 0l-2.5 2.5A3 3 0 0 0 9 15.25l.75-.75" /></>,
  undo: <><path d="M4 7.5h7.5a4 4 0 0 1 0 8H7" /><path d="M7 4.5 4 7.5l3 3" /></>,
  redo: <><path d="M16 7.5H8.5a4 4 0 0 0 0 8H13" /><path d="m13 4.5 3 3-3 3" /></>,
  zoomIn: <><circle cx="8.75" cy="8.75" r="5" /><path d="m12.5 12.5 4.25 4.25M8.75 6.75v4M6.75 8.75h4" /></>,
  zoomOut: <><circle cx="8.75" cy="8.75" r="5" /><path d="m12.5 12.5 4.25 4.25M6.75 8.75h4" /></>,
  home: <><path d="M3 9.5 10 3.5l7 6" /><path d="M5 8.25v7.5c0 .4.35.75.75.75h8.5c.4 0 .75-.35.75-.75v-7.5" /></>,
  panel: <><rect x="2.75" y="3.75" width="14.5" height="12.5" rx="1.5" /><path d="M7.5 3.75v12.5" /></>,
  eye: <><path d="M2.25 10S5 4.75 10 4.75 17.75 10 17.75 10 15 15.25 10 15.25 2.25 10 2.25 10Z" /><circle cx="10" cy="10" r="2.25" /></>,
  eyeOff: <><path d="M8 5.1A7 7 0 0 1 10 4.75c5 0 7.75 5.25 7.75 5.25a13 13 0 0 1-1.9 2.6M12.6 14.7a7 7 0 0 1-2.6.55C5 15.25 2.25 10 2.25 10a13 13 0 0 1 3-3.6" /><path d="m3.5 3.5 13 13" /></>,
  character: <><circle cx="10" cy="6.5" r="3" /><path d="M4 17c.4-3.2 2.9-5 6-5s5.6 1.8 6 5" /></>,
  location: <><path d="M10 17.5s5.25-4.6 5.25-8.75a5.25 5.25 0 1 0-10.5 0C4.75 12.9 10 17.5 10 17.5Z" /><circle cx="10" cy="8.75" r="1.9" /></>,
  event: <><rect x="3.25" y="4.25" width="13.5" height="12.5" rx="1.5" /><path d="M3.25 8h13.5M6.75 2.75v3M13.25 2.75v3" /></>,
  item: <><path d="M10 2.75 16.5 6.4v7.2L10 17.25 3.5 13.6V6.4L10 2.75Z" /><path d="M3.75 6.5 10 10l6.25-3.5M10 10v7" /></>,
  group: <><circle cx="7" cy="7.25" r="2.5" /><circle cx="13.75" cy="8" r="2" /><path d="M2.25 16c.3-2.6 2.2-4 4.75-4s4.45 1.4 4.75 4M13 12.2c2.4-.2 4.4 1.1 4.75 3.55" /></>,
  term: <><path d="M4.25 3.5h9.5c1.1 0 2 .9 2 2v11H6.25c-1.1 0-2-.9-2-2v-11Z" /><path d="M4.25 14.5c0-1.1.9-2 2-2h9.5M7.5 6.75h5M7.5 9.5h3" /></>,
  note: <><path d="M3.75 3.75h12.5v8.5l-4 4h-8.5V3.75Z" /><path d="M12.25 16.25v-4h4" /></>,
  pen: <><path d="M3.5 16.5c1-3.5 2-5 3.5-6.5l6.75-6.75a1.75 1.75 0 0 1 2.5 2.5L9.5 12.5c-1.5 1.5-3 2.5-6 4Z" /><path d="m12.25 4.75 3 3" /></>,
  footnote: <><path d="M3.5 5h9M3.5 8.5h9M3.5 12h5" /><path d="M14.75 11.5 16 10.75v5.75M14.75 16.5h2.5" /></>,
  flag: <><path d="M4.5 17.5v-14" /><path d="M4.5 4.25c3.5-2 5.5 2 9.5 0v6.5c-4 2-6-2-9.5 0" /></>,
  download: <><path d="M10 3.5v9M6.75 9.25 10 12.5l3.25-3.25" /><path d="M4 13.5v2.25c0 .7.55 1.25 1.25 1.25h9.5c.7 0 1.25-.55 1.25-1.25V13.5" /></>,
  upload: <><path d="M10 12.5v-9M6.75 6.75 10 3.5l3.25 3.25" /><path d="M4 13.5v2.25c0 .7.55 1.25 1.25 1.25h9.5c.7 0 1.25-.55 1.25-1.25V13.5" /></>,
  print: <><path d="M5.75 7V3.25h8.5V7" /><rect x="2.75" y="7" width="14.5" height="7" rx="1.25" /><path d="M5.75 11.75h8.5v5h-8.5v-5Z" /></>,
  book: <><path d="M10 5.25c-1.5-1.25-3.75-1.5-6.5-1.5v11c2.75 0 5 .25 6.5 1.5 1.5-1.25 3.75-1.5 6.5-1.5v-11c-2.75 0-5 .25-6.5 1.5Z" /><path d="M10 5.25v11" /></>,
  dialog: <><path d="M3.25 4.75c0-.55.45-1 1-1h11.5c.55 0 1 .45 1 1v8c0 .55-.45 1-1 1H9l-3.75 3v-3h-1c-.55 0-1-.45-1-1v-8Z" /><path d="M6.5 7.5h7M6.5 10.25h4.5" /></>,
  branch: <><circle cx="5.5" cy="4.5" r="1.5" /><circle cx="5.5" cy="15.5" r="1.5" /><circle cx="14.5" cy="7" r="1.5" /><path d="M5.5 6v8M14.5 8.5c0 3-9 1.5-9 5.5" /></>,
  lock: <><rect x="4.25" y="8.75" width="11.5" height="8" rx="1.25" /><path d="M6.75 8.75V6.5a3.25 3.25 0 0 1 6.5 0v2.25" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, ...rest }: IconProps & { name: IconName }) {
  return <Svg {...rest}>{PATHS[name]}</Svg>;
}
