import type { CountryCode } from '../content/types';
import { COUNTRIES } from '../content/countries';

/** Small inline SVG flags (Windows does not render flag emoji). Simplified designs, 3:2. */
function FlagArt({ code }: { code: CountryCode }) {
  switch (code) {
    case 'IN':
      return (
        <>
          <rect width="30" height="7" fill="#FF9933" />
          <rect y="7" width="30" height="6" fill="#FFFFFF" />
          <rect y="13" width="30" height="7" fill="#138808" />
          <circle cx="15" cy="10" r="2.4" fill="none" stroke="#000080" strokeWidth="0.8" />
        </>
      );
    case 'UK':
      return (
        <>
          <rect width="30" height="20" fill="#012169" />
          <path d="M0,0 30,20 M30,0 0,20" stroke="#fff" strokeWidth="4" />
          <path d="M0,0 30,20 M30,0 0,20" stroke="#C8102E" strokeWidth="1.4" />
          <path d="M15,0 v20 M0,10 h30" stroke="#fff" strokeWidth="6" />
          <path d="M15,0 v20 M0,10 h30" stroke="#C8102E" strokeWidth="3.4" />
        </>
      );
    case 'US':
      return (
        <>
          <rect width="30" height="20" fill="#fff" />
          {[0, 2, 4, 6].map((i) => (
            <rect key={i} y={(i * 20) / 7} width="30" height={20 / 7} fill="#B22234" />
          ))}
          <rect width="13" height={(20 / 7) * 4} fill="#3C3B6E" />
        </>
      );
    case 'DE':
      return (
        <>
          <rect width="30" height="7" fill="#000" />
          <rect y="7" width="30" height="6" fill="#DD0000" />
          <rect y="13" width="30" height="7" fill="#FFCE00" />
        </>
      );
    case 'SU':
      return (
        <>
          <rect width="30" height="20" fill="#CC0000" />
          <circle cx="6" cy="5" r="2" fill="#FFD700" />
        </>
      );
    case 'RU':
      return (
        <>
          <rect width="30" height="7" fill="#fff" />
          <rect y="7" width="30" height="6" fill="#0039A6" />
          <rect y="13" width="30" height="7" fill="#D52B1E" />
        </>
      );
    case 'FR':
      return (
        <>
          <rect width="10" height="20" fill="#0055A4" />
          <rect x="10" width="10" height="20" fill="#fff" />
          <rect x="20" width="10" height="20" fill="#EF4135" />
        </>
      );
    case 'CN':
      return (
        <>
          <rect width="30" height="20" fill="#DE2910" />
          <circle cx="6" cy="6" r="3" fill="#FFDE00" />
        </>
      );
    case 'JP':
      return (
        <>
          <rect width="30" height="20" fill="#fff" />
          <circle cx="15" cy="10" r="6" fill="#BC002D" />
        </>
      );
    case 'SE':
      return (
        <>
          <rect width="30" height="20" fill="#006AA7" />
          <path d="M11,0 v20 M0,10 h30" stroke="#FECC00" strokeWidth="4" />
        </>
      );
  }
}

export function Flag({ code, className = 'h-3 w-[18px]' }: { code: CountryCode; className?: string }) {
  return (
    <svg viewBox="0 0 30 20" className={`${className} inline-block shrink-0 rounded-[1px] ring-1 ring-white/15`} role="img" aria-label={COUNTRIES[code].name}>
      <title>{COUNTRIES[code].name}</title>
      <FlagArt code={code} />
    </svg>
  );
}

export function Flags({ codes, className }: { codes: CountryCode[]; className?: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {codes.map((c) => (
        <Flag key={c} code={c} className={className} />
      ))}
    </span>
  );
}
