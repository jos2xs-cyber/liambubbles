import { memo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { audioManager } from './services/AudioManager';
import { GRID_SIZE, type Bubble } from './game';

export interface Match {
  chain: Bubble[];
  word: string;
  id: number;
}

interface BoardProps {
  grid: Bubble[];
  popping: boolean;
  match: Match | null;
  spinning: boolean;
  onMatch: (chain: Bubble[]) => void;
}

const center = (cell: number) => (cell + 0.5) * 100 / GRID_SIZE;

const Dot = memo(function Dot({ b, selected, order }: { b: Bubble; selected: boolean; order: number }) {
  return <div className={'dot ' + b.color + (selected ? ' selected' : '') + (order >= 0 ? ' popped' : '')}
    data-row={b.row} data-col={b.col}
    style={{
      transform: `translate(${b.col * 100}%, ${b.row * 100}%)`,
      '--delay': order >= 0 ? order * 60 + 'ms' : (b.row + b.col) * 13 + 'ms'
    } as CSSProperties}>
    <span className="orb" />
  </div>;
});

function Impact({ match }: { match: Match }) {
  const { chain, word } = match;
  const last = chain[chain.length - 1];
  const big = chain.length >= 7;
  const limit = big ? 35 : 20;
  const left = Math.min(100 - limit, Math.max(limit, center(last.col)));
  const top = Math.min(82, Math.max(17, center(last.row)));
  return <div className="effects" aria-hidden>
    {chain.map((b, i) => <div key={b.id} className={'shock ' + b.color}
      style={{ left: center(b.col) + '%', top: center(b.row) + '%', animationDelay: i * 60 + 'ms' }} />)}
    <div className={'impact' + (big ? ' huge' : '')}
      style={{ left: left + '%', top: top + '%', animationDelay: (chain.length - 1) * 60 + 'ms' }}>
      <svg viewBox="0 0 300 220" preserveAspectRatio="none">
        <path stroke="#070523" strokeWidth="6" fill="#ff1968" d="M8 108 67 91 22 43 100 62 97 10 134 45 191 6 180 54 270 21 232 79 291 75 255 115 291 158 212 149 237 204 169 169 128 211 119 167 39 196 70 145 16 157 47 119Z"/>
        <path fill="#ffdf32" d="M46 105 93 94 63 68 119 84 111 44 136 63 174 33 162 77 239 48 209 94 267 86 226 111 254 136 191 129 214 179 156 146 138 182 125 149 67 172 89 135 38 144 79 114Z"/>
      </svg>
      <strong>{word}</strong>
      <span>+{chain.length * 10}</span>
    </div>
    {chain.length >= 5 && [15, 78, 42, 88, 24].map((x, i) =>
      <div className="firework" key={x} style={{ left: x + '%', top: [27, 68, 52, 17, 76][i] + '%' }}>
        {Array.from({length: 12}, (_, p) =>
          <i key={p} style={{ '--angle': p * 30 + 'deg', animationDelay: (i * 230 + 100) + 'ms',
            background: ['#ff547b','#fcf57e','#49ffff','#fff'][p % 4] } as CSSProperties} />)}
      </div>)}
  </div>;
}

export default function Board({ grid, popping, match, spinning, onMatch }: BoardProps) {
  const pointer = useRef<number | null>(null);
  const chain = useRef<Bubble[]>([]);
  const [active, setActive] = useState<Bubble[]>([]);
  const [tip, setTip] = useState({ x: 0, y: 0 });
  const change = (next: Bubble[]) => {
    chain.current = next;
    setActive(next);
  };

  function trace(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTip({ x: 100 * x, y: 100 * y });
    const bubble = grid.find(b => b.row === Math.floor(y * GRID_SIZE) && b.col === Math.floor(x * GRID_SIZE));
    if (!bubble) return;
    const path = chain.current;
    const last = path[path.length - 1];
    if (last === bubble) return;
    if (path[path.length - 2] === bubble) {
      change(path.slice(0, -1));
      return;
    }
    if (last && (last.color !== bubble.color || path.includes(bubble) ||
        Math.abs(last.row - bubble.row) > 1 || Math.abs(last.col - bubble.col) > 1)) return;
    change([...path, bubble]);
    audioManager.playConnect(path.length);
    if (path.length >= 3) audioManager.playPowerUp();
  }

  function finish(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    const path = chain.current;
    change([]);
    if (e.type === 'pointerup' && path.length >= 3) onMatch(path);
  }

  const points = active.map(b => center(b.col) + ',' + center(b.row)).join(' ');
  const last = active.at(-1);
  return <div className={'board' + (spinning ? ' spinning' : '')} aria-label="Bubble grid">
    <div className="grid-area" onContextMenu={e => e.preventDefault()}
      onPointerDown={e => {
        if (pointer.current !== null || e.button !== 0 || popping || spinning) return;
        // Reacquire audio on a gesture after iPadOS interrupts a session.
        void audioManager.resume();
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        trace(e);
      }}
      onPointerMove={trace} onPointerUp={finish} onLostPointerCapture={finish} onPointerCancel={finish}>
      {grid.map(b => <Dot key={b.id} b={b} selected={active.includes(b)}
        order={popping && match ? match.chain.indexOf(b) : -1} />)}
      {last && <svg className={'trail ' + last.color} viewBox="0 0 100 100">
        <polyline points={points} stroke="var(--body)" strokeWidth="3.2" />
        <polyline points={points} stroke="white" strokeWidth="1.5" />
        <line x1={center(last.col)} y1={center(last.row)} x2={tip.x} y2={tip.y}
          stroke="#ffffffbb" strokeDasharray="0.6 1.5" strokeWidth="0.8" />
      </svg>}
      {match && <Impact key={match.id} match={match} />}
    </div>
  </div>;
}
