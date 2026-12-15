import type { ReactNode } from 'react';
import { Svg, type IconProps } from '@/ui';

/**
 * Icons the editor needs that the shared set does not have. Same grid and
 * stroke as the shared ones (20×20, 1.5, round).
 */
const dot = (cx: number, cy: number) => <circle cx={cx} cy={cy} r=".9" fill="currentColor" stroke="none" />;

const PATHS = {
  alignLeft: <path d="M3.5 5h13M3.5 8.5h8M3.5 12h13M3.5 15.5h8" />,
  alignCenter: <path d="M3.5 5h13M6 8.5h8M3.5 12h13M6 15.5h8" />,
  alignRight: <path d="M3.5 5h13M8.5 8.5h8M3.5 12h13M8.5 15.5h8" />,
  alignJustify: <path d="M3.5 5h13M3.5 8.5h13M3.5 12h13M3.5 15.5h13" />,
  bulletList: (
    <>
      {dot(4.5, 5.5)}
      {dot(4.5, 10)}
      {dot(4.5, 14.5)}
      <path d="M8 5.5h8.5M8 10h8.5M8 14.5h8.5" />
    </>
  ),
  orderedList: (
    <>
      <path d="M8 5.5h8.5M8 10h8.5M8 14.5h8.5" />
      <path strokeWidth="1.1" d="M3.6 4.4 4.7 3.9v3.2M3.5 9.1c.25-.6 1.7-.65 1.7.2 0 .7-1.7 1.2-1.7 2h1.8M3.5 13.2h1.7l-1 1.15c.65 0 1.1.3 1.1.85 0 .55-.55.85-1.1.85-.3 0-.55-.1-.75-.25" />
    </>
  ),
  lineHeight: <path d="M5 4.25v11.5M3 6.25l2-2 2 2M3 13.75l2 2 2-2M10 5.5h6.5M10 10h6.5M10 14.5h6.5" />,
  rule: (
    <>
      <path d="M3 10h14" />
      <path opacity=".45" d="M6 5.5h8M6 14.5h8" />
    </>
  ),
  pageBreak: <path d="M5 3v3.75h10V3M5 17v-3.75h10V17M3 10h1.75M7 10h1.75M11.25 10H13M15.25 10H17" />,
  columns: (
    <>
      <rect x="3.25" y="4" width="5.75" height="12" rx=".9" />
      <rect x="11" y="4" width="5.75" height="12" rx=".9" />
    </>
  ),
  columns3: (
    <>
      <rect x="2.75" y="4" width="3.75" height="12" rx=".8" />
      <rect x="8.1" y="4" width="3.75" height="12" rx=".8" />
      <rect x="13.5" y="4" width="3.75" height="12" rx=".8" />
    </>
  ),
  clear: <path d="M4.5 4.5h9.5M9.75 4.5 7.5 15.5M5.75 15.5h3.5M12.25 11.75l4.25 4.25M16.5 11.75 12.25 16" />,
  firstLine: <path d="M8.5 5h8M3.5 8.5h13M3.5 12h13M3.5 15.5h9M3.25 5h2.5M4.5 3.6 5.9 5 4.5 6.4" />,
  letterSpacing: <path d="M4 11.5 6.5 4.5 9 11.5M4.9 9.25h3.2M11 4.5l2.5 7 2.5-7M4 15.5h12M5.5 14 4 15.5 5.5 17M14.5 14l1.5 1.5-1.5 1.5" />,
  quote: <path d="M4 13.5v-3.25C4 8 5.1 6.5 7.5 6M4 10.25h3.5v3.25H4ZM11 13.5v-3.25C11 8 12.1 6.5 14.5 6M11 10.25h3.5v3.25H11Z" />,
  paragraph: <path d="M13.5 3.5v13M10.5 3.5v13M15.5 3.5H9a3.25 3.25 0 0 0 0 6.5h1.5" />,
  at: (
    <>
      <circle cx="10" cy="10" r="2.75" />
      <path d="M12.75 7.25v3.5c0 1 .7 1.75 1.7 1.75 1.3 0 2.3-1.2 2.3-2.75A6.75 6.75 0 1 0 14 15.4" />
    </>
  ),
  entityAdd: (
    <>
      <circle cx="8" cy="6.5" r="2.75" />
      <path d="M2.75 16.5c.4-3 2.5-4.6 5.25-4.6 1.1 0 2.1.25 2.9.75M14.5 11.5v5M12 14h5" />
    </>
  ),
  fitWidth: <path d="M3 4v12M17 4v12M6 10h8M8 7.5 5.5 10 8 12.5M12 7.5l2.5 2.5-2.5 2.5" />,
  pageLayout: (
    <>
      <rect x="4.25" y="2.75" width="11.5" height="14.5" rx="1" />
      <path opacity=".6" strokeDasharray="1.5 1.5" d="M6.75 5.5h6.5v9h-6.5z" />
    </>
  ),
  imgLeft: (
    <>
      <path d="M3.5 4h13M3.5 16h13" />
      <rect x="3.5" y="6.75" width="7" height="6.5" rx=".8" />
    </>
  ),
  imgCenter: (
    <>
      <path d="M3.5 4h13M3.5 16h13" />
      <rect x="6.5" y="6.75" width="7" height="6.5" rx=".8" />
    </>
  ),
  imgRight: (
    <>
      <path d="M3.5 4h13M3.5 16h13" />
      <rect x="9.5" y="6.75" width="7" height="6.5" rx=".8" />
    </>
  ),
  floatLeft: (
    <>
      <rect x="3.5" y="4.25" width="6" height="6" rx=".8" />
      <path d="M12 5.25h4.5M12 9h4.5M3.5 13h13M3.5 16.25h9" />
    </>
  ),
  floatRight: (
    <>
      <rect x="10.5" y="4.25" width="6" height="6" rx=".8" />
      <path d="M3.5 5.25H8M3.5 9H8M3.5 13h13M3.5 16.25h9" />
    </>
  ),
  altText: (
    <>
      <rect x="2.75" y="4.25" width="14.5" height="11.5" rx="1.5" />
      <path d="M5.5 12.5 7.25 7.5 9 12.5M6.1 11h2.3M11 7.5v5h2.25M15 8.5v4" strokeWidth="1.2" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type EdIconName = keyof typeof PATHS;

export function EdIcon({ name, ...rest }: IconProps & { name: EdIconName }) {
  return <Svg {...rest}>{PATHS[name]}</Svg>;
}

/** "A" over a bar of the current text colour. */
export function TextColorIcon({ color }: { color: string | null }) {
  return (
    <Svg>
      <path d="M6.25 12.5 10 3.5l3.75 9M7.5 9.5h5" />
      <rect x="4" y="15" width="12" height="2.25" rx=".6" fill={color ?? 'currentColor'} stroke={color ? 'rgb(0 0 0 / 0.25)' : 'none'} strokeWidth=".5" />
    </Svg>
  );
}

/** A marker over a bar of the current highlight colour. */
export function HighlightIcon({ color }: { color: string | null }) {
  return (
    <Svg>
      <path d="m11.5 3.5 4 4-6 6H6.75L5.5 12.25V9.5l6-6ZM9 6l4 4" />
      <rect x="4" y="15" width="12" height="2.25" rx=".6" fill={color ?? '#f6e7a8'} stroke="rgb(0 0 0 / 0.25)" strokeWidth=".5" />
    </Svg>
  );
}
