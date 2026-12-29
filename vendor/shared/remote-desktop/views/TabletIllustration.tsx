import { useId } from 'react';

/** One panoramic wallpaper spans the two screens, with a separate window on each. */
export function TabletIllustration() {
  const id = useId();
  const fill = (name: string) => `url(#${id}-${name})`;
  return <svg className="td-illustration" aria-hidden="true" viewBox="0 0 386 140" fill="none">
    <defs>
      <linearGradient id={id + '-glass'} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#174364" /><stop offset=".5" stopColor="#237e9b" /><stop offset="1" stopColor="#61dec8" />
      </linearGradient>
      <linearGradient id={id + '-ridge'} x2="0.85" y2="0.35">
        <stop stopColor="#4ee2c5" /><stop offset="1" stopColor="#b0f3df" />
      </linearGradient>
      <linearGradient id={id + '-case'} x2="0.25" y2="1">
        <stop stopColor="#477081" /><stop offset=".56" stopColor="#1d3c4d" /><stop offset="1" stopColor="#102e3b" />
      </linearGradient>
      <linearGradient id={id + '-foot'} x2="0.2" y2="1">
        <stop stopColor="#486778" /><stop offset="1" stopColor="#9dbbc5" />
      </linearGradient>
      <radialGradient id={id + '-shadow'}>
        <stop stopColor="#035458" stopOpacity=".25" /><stop offset="1" stopColor="#035458" stopOpacity="0" />
      </radialGradient>
      <clipPath id={id + '-screens'}>
        <rect x="46" y="18" width="161" height="89" rx="4" />
        <rect x="238" y="47" width="110" height="72" rx="6" />
      </clipPath>
    </defs>
    <ellipse cx="185" cy="127" rx="185" ry="10" fill={fill('shadow')} />
    <path d="M110 108h33l2 15h-37z" fill={fill('foot')} />
    <rect x="87" y="122" width="79" height="4" rx="2" fill="#87a9b2" />
    <rect x="41" y="13" width="171" height="99" rx="8" fill={fill('case')} />
    <rect x="232" y="41" width="122" height="84" rx="11" fill={fill('case')} />
    <g clipPath={fill('screens')}>
      <path d="M40 10h318v115H40z" fill={fill('glass')} />
      <circle cx="179" cy="43" r="13" fill="#ffefbc" />
      <path d="M40 81Q85 46 128 67T223 69Q298 19 360 70V124H40Z" fill={fill('ridge')} />
      <path d="M40 94Q110 107 169 75T280 82Q316 97 358 76V125H40Z" fill="#16a299" />
      <path d="M40 102Q113 110 168 90T270 98Q308 113 360 86V125H40Z" fill="#11697a" />
      <path d="M40 118Q142 87 190 104T360 100V125H40Z" fill="#114960" />
      <rect x="67" y="34" width="71" height="48" rx="4" fill="#183f57" fillOpacity=".22" />
      <rect x="66" y="32" width="71" height="48" rx="4" fill="#f2fffd" />
      <path d="M66 40h71" stroke="#d7ebed" />
      {[71, 75, 79].map(cx => <circle key={cx} cx={cx} cy="36" r="1" fill="#67a5b2" />)}
      <rect x="72" y="46" width="16" height="28" rx="2" fill="#cceee9" />
      <path d="M95 50h24m-24 7h34m-34 7h26m-26 7h18" stroke="#70babc" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="268" y="60" width="55" height="40" rx="4" fill="#f4fffd" />
      <rect x="274" y="67" width="17" height="3" rx="1.5" fill="#92c9d0" />
      <path d="m275 91 10-10 9 5 14-11 7 3" stroke="#13b9a2" strokeWidth="3" strokeLinecap="round" />
    </g>
    <path d="M216 79h11m-4-4 4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>;
}
