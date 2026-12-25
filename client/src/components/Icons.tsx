import type { SVGProps } from 'react';

const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24' } as const;

export const SearchIcon = (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>);
export const UserIcon = (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4.5 4.2-6.5 8-6.5s7 2 8 6.5" /></svg>);
export const BagIcon = (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 016 0v2" /></svg>);
export const HeartIcon = ({ filled, ...p }: SVGProps<SVGSVGElement> & { filled?: boolean }) => (<svg {...base} {...p} fill={filled ? 'currentColor' : 'none'}><path d="M12 20s-7-4.4-9-9.2C1.8 7.6 3.9 4.5 7 4.5c2 0 3.4 1 5 2.8 1.6-1.8 3-2.8 5-2.8 3.1 0 5.2 3.1 4 6.3-2 4.8-9 9.2-9 9.2z" /></svg>);
export const MenuIcon = (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M4 7h16M4 12h16M4 17h16" /></svg>);
export const CloseIcon = (p: SVGProps<SVGSVGElement>) => (<svg {...base} {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>);

/** Ajrakh-inspired glyphs for the Philosophy section (simple geometric marks, not reproductions of any specific textile). */
export const Glyph = ({ name }: { name: string }) => {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.2, viewBox: '0 0 48 48', className: 'glyph' } as const;
  switch (name) {
    case 'Heritage':
      return (<svg {...common}><path d="M24 4l20 20-20 20L4 24z" /><path d="M24 12l12 12-12 12-12-12z" /><circle cx="24" cy="24" r="3" fill="currentColor" /></svg>);
    case 'Creativity':
      return (<svg {...common}><circle cx="24" cy="24" r="6" />{[0, 45, 90, 135].map((a) => (<ellipse key={a} cx="24" cy="24" rx="19" ry="6" transform={`rotate(${a} 24 24)`} />))}</svg>);
    case 'Elegance':
      return (<svg {...common}><path d="M24 5c6 6 6 12 0 19-6-7-6-13 0-19z" /><path d="M24 24c7-2 13 0 19 5-6 5-12 5-19-5z" /><path d="M24 24c-7-2-13 0-19 5 6 5 12 5 19-5z" /><path d="M24 24v19" /></svg>);
    default:
      return (<svg {...common}><circle cx="24" cy="24" r="19" /><circle cx="24" cy="24" r="12" strokeDasharray="3 3" /><circle cx="24" cy="24" r="3" fill="currentColor" /></svg>);
  }
};
