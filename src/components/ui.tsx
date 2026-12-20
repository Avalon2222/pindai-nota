"use client";

import { createContext, useContext } from "react";
import type { ReactNode, SVGProps } from "react";
import { translate } from "@/lib/i18n";
import type { Key } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

export const LangContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void }>({ lang: "id", setLang: () => {} });

export function useT() {
  const { lang } = useContext(LangContext);
  return { lang, t: (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars) };
}

type IconProps = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 18): SVGProps<SVGSVGElement> => ({ width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true });

function icon(paths: ReactNode) {
  return function Icon({ size, ...props }: IconProps) {
    return (
      <svg {...base(size)} {...props}>
        {paths}
      </svg>
    );
  };
}

export const IconScan = icon(<><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><path d="M7 12h10" /></>);
export const IconBook = icon(<><path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5M8 7h6M8 11h6" /></>);
export const IconBell = icon(<><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></>);
export const IconCamera = icon(<><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>);
export const IconPlay = icon(<path d="M8 5v14l11-7z" fill="currentColor" stroke="none" />);
export const IconCheck = icon(<path d="m5 12 4.5 4.5L19 7" />);
export const IconAlert = icon(<><path d="M12 3 2.5 20h19z" /><path d="M12 10v4M12 17.5v.01" /></>);
export const IconCopy = icon(<><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>);
export const IconWa = icon(<><path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8z" /><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8c-.8-.4-1.4-1-1.8-1.8l.8-1-1-2z" /></>);
export const IconCalendar = icon(<><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>);
export const IconDownload = icon(<><path d="M12 4v11M7 10l5 5 5-5" /><path d="M5 20h14" /></>);
export const IconTrendUp = icon(<><path d="m4 16 6-6 4 4 6-6" /><path d="M15 8h5v5" /></>);
export const IconTrendDown = icon(<><path d="m4 8 6 6 4-4 6 6" /><path d="M15 16h5v-5" /></>);
export const IconCopyDoc = icon(<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /><path d="M10 13h6M10 17h4" /></>);
export const IconX = icon(<path d="M6 6l12 12M18 6 6 18" />);
export const IconSparkle = icon(<path d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z" />);
export const IconUpload = icon(<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M5 20h14" /></>);
export const IconSearch = icon(<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>);
export const IconClock = icon(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
export const IconShield = icon(<><path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z" /><path d="m9 12 2 2 4-4" /></>);

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="url(#lg)" />
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="32" y2="32">
          <stop offset="0" stopColor="#5ef2b5" />
          <stop offset="1" stopColor="#1fb6ff" />
        </linearGradient>
      </defs>
      <path d="M10 8h8.5a5.5 5.5 0 0 1 0 11H13v5h-3z" fill="#06121c" />
      <path d="M13 11v5h5.3a2.5 2.5 0 0 0 0-5z" fill="#5ef2b5" />
      <path d="M6 15.5h20" stroke="#06121c" strokeWidth="1.6" opacity=".55" />
    </svg>
  );
}
