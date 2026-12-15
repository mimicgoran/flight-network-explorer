import { useState } from 'react';
import { palette } from '../globe/style';
import type { Dict } from '../i18n';

export function Legend({ t }: { t: Dict }) {
  const [open, setOpen] = useState(() => window.innerWidth > 720);
  const items: [string, string, 'dot' | 'line' | 'muted'][] = [
    [t.legendOrigin, palette.origin, 'dot'],
    [t.legendLevel1, palette.level1, 'line'],
    [t.legendLevel2, palette.level2, 'line'],
    [t.legendActive, palette.active, 'line'],
    [t.legendPlace, palette.pin, 'dot'],
  ];
  return (
    <div className={`legend ${open ? '' : 'closed'}`}>
      <button className="legend-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        {t.legend}
      </button>
      {open && (
        <ul>
          {items.map(([label, color, kind]) => (
            <li key={label}>
              <span className={`swatch ${kind}`} style={{ background: color }} />
              {label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
