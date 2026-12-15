import { Svg, type IconProps } from '@/ui';

/** Icons the shared set does not have, drawn on the same 20×20 grid. */

export const SelectIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 3.25 15 9.5l-4.4 1.1L8.4 15 5 3.25Z" />
    <path d="m10.6 10.6 3.4 4.65" />
  </Svg>
);

export const HandIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6.25 10.5V5.25a1.25 1.25 0 0 1 2.5 0V9.5M8.75 9V3.75a1.25 1.25 0 0 1 2.5 0V9M11.25 9V4.75a1.25 1.25 0 0 1 2.5 0V10" />
    <path d="M13.75 7.25a1.25 1.25 0 0 1 2.5 0v4.5c0 3-2.25 5.25-5.25 5.25H9.75c-1.6 0-2.7-.6-3.6-1.75L3.4 11.6a1.2 1.2 0 0 1 1.85-1.55l1 .95" />
  </Svg>
);

export const TextIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 5.5V4h11v1.5M10 4v12M7.75 16h4.5" />
  </Svg>
);

export const EraserIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m8.25 16.25-4-4a1.5 1.5 0 0 1 0-2.1l6.4-6.4a1.5 1.5 0 0 1 2.1 0l3.5 3.5a1.5 1.5 0 0 1 0 2.1l-6.9 6.9H8.25Z" />
    <path d="m6.75 7.75 5.5 5.5M9.4 16.25h7.1" />
  </Svg>
);

export const ConnectorIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2.5" y="11.5" width="5" height="5" rx="1" />
    <path d="M7.5 14c4.5 0 4-8.5 8-8.5" />
    <path d="m13.25 3.5 2.5 2-2.25 2.5" />
  </Svg>
);

export const FitIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 7.5v-3c0-.55.45-1 1-1h3M12.5 3.5h3c.55 0 1 .45 1 1v3M16.5 12.5v3c0 .55-.45 1-1 1h-3M7.5 16.5h-3c-.55 0-1-.45-1-1v-3" />
    <rect x="7" y="7" width="6" height="6" rx=".75" />
  </Svg>
);

export const FrontIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.25" y="7.75" width="9" height="9" rx="1" strokeDasharray="2 2" />
    <rect x="7.75" y="3.25" width="9" height="9" rx="1" fill="currentColor" fillOpacity=".18" />
  </Svg>
);

export const BackIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="7.75" y="3.25" width="9" height="9" rx="1" fill="currentColor" fillOpacity=".18" />
    <rect x="3.25" y="7.75" width="9" height="9" rx="1" fill="var(--color-paper)" />
  </Svg>
);
