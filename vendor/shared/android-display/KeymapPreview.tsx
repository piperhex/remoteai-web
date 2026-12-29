import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { sourceName, type Location, type Mapping } from './keymap';
import { label, scaledSize } from './model';
import styles from './keymap.module.less';

export interface Draft {
  id: number;
  source: string;
  target?: Mapping['target'];
}

interface Props {
  canvas: HTMLCanvasElement;
  rows: Draft[];
  active?: Draft;
  pick: (point: Location) => void;
  select: (id: number) => void;
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const center = { x: .5, y: .5 };
const labelSpace = 48;

function Marker({ row, active, select, height }: {
  row: Draft; active: boolean; select: () => void; height: number;
}) {
  if (typeof row.target !== 'object') return null;
  const { x, y } = row.target;
  const name = sourceName(row.source);
  return <button type="button" className={styles.marker} data-active={active} aria-pressed={active}
    style={{ left: 100 * x + '%', top: 100 * y + '%' }} onFocus={select} onClick={select}
    aria-label={name || label('keymapUnset')}>
    <span data-left={x < .3} data-right={x > .7} data-below={y < .5 && y * height < labelSpace}>{name || '+'}</span>
  </button>;
}

export function KeymapPreview({ canvas, rows, active, pick, select }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    // Keep a private still frame while editing. A click here never reaches the live Android surface.
    const image = frame.current!;
    image.width = canvas.width;
    image.height = canvas.height;
    image.getContext('2d')?.drawImage(canvas, 0, 0);
    const observer = new ResizeObserver(([entry]) => setSize(scaledSize(image, entry.contentRect, 0)));
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, [canvas]);
  const point = typeof active?.target === 'object' ? active.target : center;
  const move = (event: KeyboardEvent) => {
    const x = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
    const y = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
    if (!x && !y) return;
    event.preventDefault();
    pick({ x: clamp(point.x + x / canvas.width), y: clamp(point.y + y / canvas.height) });
  };
  return <div className={styles.preview} ref={area}>
    <div className={styles.frame} style={size} onKeyDown={move}>
      <button type="button" aria-label={label('keymapPreview')} className={styles.pick}
        onClick={event => {
          if (!event.detail) return pick(point);
          const box = event.currentTarget.getBoundingClientRect();
          pick({ x: clamp((event.clientX - box.left) / box.width), y: clamp((event.clientY - box.top) / box.height) });
        }}>
        <canvas ref={frame} aria-hidden="true" />
      </button>
      {rows.map(row => <Marker key={row.id} row={row} height={size.height} active={row.id === active?.id}
        select={() => select(row.id)} />)}
    </div>
  </div>;
}
