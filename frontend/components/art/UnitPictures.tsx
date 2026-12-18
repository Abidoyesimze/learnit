import type { ReactNode } from "react";
import { Book3D } from "./Objects";

/** Small raised pictures for the Today card, one for each unit. Drawn like the other 3D objects: a soft shadow, a lighter top and a darker lower edge. */
function Pic({ size, className, children }: { size: number; className?: string; children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className={className} style={{ display: "block", flex: "none" }}>
      <ellipse cx="32" cy="58" rx="17" ry="3.2" fill="#0f172a" opacity=".18" />
      {children}
    </svg>
  );
}
type P = { size?: number; className?: string };

const Wave = ({ size = 76, className }: P) => (
  <Pic size={size} className={className}>
    <path d="M10 20c-3 3-3 8 0 11M6 24c-2 2-2 5 0 7" stroke="#fff" strokeOpacity=".8" strokeWidth="2.6" strokeLinecap="round" fill="none" />
    <g transform="rotate(14 32 36)">
      <rect x="17" y="30" width="30" height="26" rx="13" fill="#e7e2d8" />
      {[[19, 12, 26], [27, 8, 30], [35, 9, 29], [43, 14, 24]].map(([x, y, h]) => <rect key={x} x={x} y={y} width="8" height={h} rx="4" fill="#fff" />)}
      <rect x="17" y="28" width="30" height="26" rx="13" fill="#fff" />
      <rect x="9" y="33" width="20" height="9" rx="4.5" transform="rotate(-28 14 37)" fill="#fff" />
    </g>
  </Pic>
);
const Numbers = ({ size = 76, className }: P) => (
  <Pic size={size} className={className}>
    <rect x="8" y="18" width="48" height="36" rx="10" fill="#e7e2d8" /><rect x="8" y="14" width="48" height="36" rx="10" fill="#fff" />
    <text x="32" y="40" textAnchor="middle" fontFamily="Fraunces,serif" fontWeight="600" fontSize="22" fill="#0f172a">123</text>
  </Pic>
);
const Badge = ({ size = 76, className }: P) => (
  <Pic size={size} className={className}>
    <rect x="27" y="4" width="10" height="10" rx="3" fill="#8f3f2c" /><rect x="10" y="16" width="44" height="40" rx="9" fill="#e7e2d8" /><rect x="10" y="12" width="44" height="40" rx="9" fill="#fff" />
    <path d="M10 21a9 9 0 0 1 9-9h26a9 9 0 0 1 9 9v6H10z" fill="#b9563e" /><rect x="18" y="36" width="28" height="4" rx="2" fill="#0f172a" opacity=".75" /><rect x="22" y="44" width="20" height="3.4" rx="1.7" fill="#0f172a" opacity=".3" />
  </Pic>
);
const Coffee = ({ size = 76, className }: P) => (
  <Pic size={size} className={className}>
    <path d="M24 10c-3 4 3 6 0 10M32 8c-3 4 3 6 0 10M40 10c-3 4 3 6 0 10" stroke="#fff" strokeOpacity=".75" strokeWidth="2.6" strokeLinecap="round" fill="none" />
    <ellipse cx="32" cy="54" rx="24" ry="5" fill="#b8d9c2" /><ellipse cx="32" cy="51" rx="24" ry="5" fill="#fff" />
    <path d="M15 26h34v10a14 14 0 0 1-14 14h-6A14 14 0 0 1 15 36z" fill="#e7e2d8" /><path d="M15 24h34v10a14 14 0 0 1-14 14h-6A14 14 0 0 1 15 34z" fill="#fff" />
    <ellipse cx="32" cy="24" rx="17" ry="4.5" fill="#8f3f2c" /><ellipse cx="32" cy="23.2" rx="14" ry="3" fill="#b9563e" />
    <path d="M49 28h3a6 6 0 0 1 0 12h-5" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
  </Pic>
);
const Pin = ({ size = 76, className }: P) => (
  <Pic size={size} className={className}>
    <path d="M32 58C18 42 12 34 12 26a20 20 0 0 1 40 0c0 8-6 16-20 32z" fill="#8f3f2c" /><path d="M32 54C19 40 14 33 14 25a18 18 0 0 1 36 0c0 8-5 15-18 29z" fill="#d9775c" />
    <circle cx="32" cy="25" r="8" fill="#fff" /><path d="M19 15a16 16 0 0 1 11-8" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" fill="none" />
  </Pic>
);
const House = ({ size = 76, className }: P) => (
  <Pic size={size} className={className}>
    <rect x="12" y="32" width="40" height="24" rx="3" fill="#e7e2d8" /><rect x="12" y="29" width="40" height="24" rx="3" fill="#fff" />
    <path d="M6 32L32 9l26 23z" fill="#8f3f2c" /><path d="M6 29L32 6l26 23z" fill="#d9775c" />
    <rect x="27" y="37" width="11" height="16" rx="2.5" fill="#0f172a" /><rect x="16" y="35" width="8" height="8" rx="2" fill="#b8d9c2" />
  </Pic>
);
const Smile = ({ size = 76, className }: P) => (
  <Pic size={size} className={className}>
    <circle cx="32" cy="34" r="25" fill="#c99a2e" /><circle cx="32" cy="30" r="25" fill="#f2c14e" />
    <circle cx="23" cy="26" r="3.2" fill="#0f172a" /><circle cx="41" cy="26" r="3.2" fill="#0f172a" />
    <path d="M21 36c3 8 19 8 22 0" stroke="#0f172a" strokeWidth="3.4" strokeLinecap="round" fill="none" />
    <path d="M14 18a20 20 0 0 1 12-9" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" fill="none" />
  </Pic>
);
const Case = ({ size = 76, className }: P) => (
  <Pic size={size} className={className}>
    <path d="M24 20v-6a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v6" stroke="#8f3f2c" strokeWidth="4" fill="none" />
    <rect x="8" y="24" width="48" height="32" rx="8" fill="#8f3f2c" /><rect x="8" y="20" width="48" height="32" rx="8" fill="#d9775c" />
    <rect x="20" y="20" width="5" height="32" fill="#b9563e" /><rect x="39" y="20" width="5" height="32" fill="#b9563e" />
    <path d="M13 27a6 6 0 0 1 5-3" stroke="#fff" strokeOpacity=".5" strokeWidth="3" strokeLinecap="round" fill="none" />
  </Pic>
);
const Back = ({ size = 76, className }: P) => (
  <Pic size={size} className={className}>
    <circle cx="34" cy="35" r="22" fill="#e7e2d8" /><circle cx="34" cy="31" r="22" fill="#fff" />
    <path d="M34 18v13l9 6" stroke="#0f172a" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <path d="M9 22A26 26 0 0 1 24 8" stroke="#d9775c" strokeWidth="4.4" strokeLinecap="round" fill="none" />
    <path d="M9 11v12h12" stroke="#d9775c" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Pic>
);
const Calendar = ({ size = 76, className }: P) => (
  <Pic size={size} className={className}>
    <rect x="8" y="14" width="48" height="42" rx="9" fill="#e7e2d8" /><rect x="8" y="10" width="48" height="42" rx="9" fill="#fff" />
    <path d="M8 19a9 9 0 0 1 9-9h30a9 9 0 0 1 9 9v7H8z" fill="#b9563e" />
    <rect x="19" y="5" width="5" height="10" rx="2.5" fill="#0f172a" /><rect x="40" y="5" width="5" height="10" rx="2.5" fill="#0f172a" />
    {[0, 1].flatMap((r) => [0, 1, 2, 3].map((c) => {
      const on = r === 1 && c === 2;
      return <rect key={`${r}${c}`} x={15 + c * 10} y={32 + r * 9} width="6" height="5" rx="1.6" fill={on ? "#d9775c" : "#0f172a"} opacity={on ? 1 : 0.25} />;
    }))}
  </Pic>
);

const BY_UNIT = [Wave, Numbers, Badge, Coffee, Pin, House, Smile, Case, Back, Calendar];

/** The picture for a unit (1 to 10). A unit without one keeps the book. */
export function UnitPicture({ unit, size = 76, className }: { unit: number; size?: number; className?: string }) {
  const C = BY_UNIT[unit - 1];
  return C ? <C size={size} className={className} /> : <Book3D size={size} className={className} />;
}
