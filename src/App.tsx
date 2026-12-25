/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useRef, useState } from 'react';
import { HelpCircle, Play, RefreshCw, Trophy, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { audioManager } from './services/AudioManager';
import { createGrid, refill, type Bubble, EXCLAMATION_WORDS, EPIC_EXCLAMATION_WORDS, TRASH_TALK } from './game';
import Board, { type Match } from './Board';

function drawWord(queue: string[], words: string[]) {
  if (!queue.length) queue.push(...[...words].sort(() => Math.random() - 0.5));
  return queue.pop()!;
}

function getBest() {
  try { return Number(localStorage.getItem('bubble-best')) || 0; }
  catch { return 0; }
}

export default function App() {
  const [round, setRound] = useState(0);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(false);
  const [grid, setGrid] = useState(createGrid);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(getBest);
  const [streak, setStreak] = useState(0);
  const [match, setMatch] = useState<Match | null>(null);
  const [popping, setPopping] = useState(false);
  const [quip, setQuip] = useState('');
  const [spinning, setSpinning] = useState(false);
  const help = useRef<HTMLDialogElement>(null);
  const words = useRef<string[]>([]);
  const samples = useRef<string[]>([]);
  const epic = useRef<string[]>([]);
  const longPress = useRef<number | undefined>(undefined);
  const triggered = useRef(false);
  const streakTimer = useRef<number | undefined>(undefined);
  const quipTimer = useRef<number | undefined>(undefined);
  const impactTimer = useRef<number | undefined>(undefined);
  const timers = useRef(new Set<number>());

  function later(fn: () => void, ms: number) {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
    return id;
  }

  function cancel(id?: number) {
    if (id !== undefined) {
      window.clearTimeout(id);
      timers.current.delete(id);
    }
  }

  function clearTimers() {
    timers.current.forEach(id => window.clearTimeout(id));
    timers.current.clear();
  }

  useEffect(() => clearTimers, []);

  function reset() {
    clearTimers();
    audioManager.stopVoice();
    setRound(r => r + 1);
    setGrid(createGrid());
    setSpinning(false);
    setScore(0);
    setMatch(null);
    setPopping(false);
    setStreak(0);
    setQuip('');
  }

  function onMatch(chain: Bubble[]) {
    const count = chain.length;
    const word = count >= 9 ? drawWord(epic.current, EPIC_EXCLAMATION_WORDS)
      : count >= 7 ? drawWord(words.current, EXCLAMATION_WORDS)
      : ['POP!', 'POW!', 'BAM!', 'BOOM!'][count - 3];
    setPopping(true);
    setMatch({ chain, word, id: Date.now() });
    cancel(impactTimer.current);
    impactTimer.current = later(() => setMatch(null), count * 60 + (count >= 5 ? 2050 : 800));
    if (count >= 7) {
      audioManager.playLegendaryPop();
      audioManager.speakExclamation(word);
      audioManager.playClapping();
    }
    chain.forEach((_, i) => later(() => audioManager.playPop(i), i * 60));
    later(() => {
      setGrid(refill(grid, chain));
      setPopping(false);
      audioManager.playRefill();
      audioManager.playBubbleRain(count);
      const next = score + count * 10;
      setScore(next);
      if (next > best) {
        setBest(next);
        try { localStorage.setItem('bubble-best', String(next)); } catch { /* Private browsing */ }
      }
      if (Math.floor(next / 150) > Math.floor(score / 150)) {
        setQuip(TRASH_TALK[Math.floor(Math.random() * TRASH_TALK.length)]);
        cancel(quipTimer.current);
        quipTimer.current = later(() => setQuip(''), 2500);
      }
      const level = Math.min(streak + 1, 3);
      setStreak(level);
      cancel(streakTimer.current);
      streakTimer.current = later(() => setStreak(0), level === 3 ? 6000 : 3500);
    }, count * 60 + 70);
  }

  function start() {
    void audioManager.resume();
    setStarted(true);
  }

  const controls = <div className="controls" onClick={e => e.stopPropagation()}>
    <button aria-label={muted ? 'Turn sound on' : 'Mute sound'} onClick={() => {
      audioManager.setMuted(!muted);
      setMuted(!muted);
    }}>{muted ? <VolumeX /> : <Volume2 />}</button>
    <button aria-label="How to play" onClick={() => help.current?.showModal()}><HelpCircle /></button>
    {started && <button aria-label="New grid" disabled={spinning}
      onContextMenu={e => e.preventDefault()}
      onPointerDown={() => {
        triggered.current = false;
        longPress.current = later(() => {
          triggered.current = true;
          audioManager.playFart();
          setSpinning(true);
          later(reset, 1100);
        }, 800);
      }}
      onPointerUp={() => cancel(longPress.current)}
      onPointerCancel={() => cancel(longPress.current)}
      onPointerLeave={() => cancel(longPress.current)}
      onClick={e => { if (!triggered.current || !e.detail) reset(); }}>
      <RefreshCw />
    </button>}
  </div>;

  const logo = <img className="logo" src="/art/logo.webp" alt="Bubble Buster" draggable={false} />;
  return <main className={streak === 3 ? 'fever' : ''}>
    <div className="space" aria-hidden />
    {!started ? <section className="intro" onClick={start}>
      {controls}
      <div className="floaters" aria-hidden>
        {['red', 'green', 'purple', 'blue', 'orange', 'yellow'].map(color =>
          <span className={'orb ' + color} key={color} />)}
      </div>
      {logo}
      <button className="play"><Play fill="white" /> Play</button>
      <p>Drag through <b>3+</b> matching bubbles</p>
    </section> : <section className="game">
      {logo}
      <div className="stats">
        <div className="score">Score <strong key={score}>{score.toLocaleString()}</strong></div>
        <div className="best"><Trophy /> Best <span>{best.toLocaleString()}</span></div>
      </div>
      <div className="meter">
        <div><Zap fill="currentColor" />{streak === 3 ? 'Fever mode!' : 'Fever'}</div>
        <div className="charge">{[1,2,3].map(i => <i key={i} className={streak >= i ? 'lit' : ''}/>)}</div>
      </div>
      {controls}
      <Board key={round}
        grid={grid} popping={popping} match={match} spinning={spinning} onMatch={onMatch}/>
      {quip && <aside>{quip}</aside>}
    </section>}
    <dialog ref={help} onClose={() => audioManager.stopVoice()}>
      <button aria-label="Close" onClick={() => help.current?.close()}><X /></button>
      <h2>How to play</h2>
      <div className="sample">{[1,2,3].map(n => <span key={n} className="orb blue" />)}</div>
      <p>Drag through <b>3 or more</b> bubbles of the same color. Go sideways, up, down or diagonally.</p>
      <p>Lift your finger to pop them. Each bubble earns <b>10 points</b>!</p>
      <p>Make three quick chains to light up <b>Fever mode</b>.</p>
      <button className="preview" onClick={() => {
        if (muted) { audioManager.setMuted(false); setMuted(false); }
        void audioManager.resume();
        void audioManager.speakExclamation(drawWord(samples.current, ['BUBBLE BOSS!', 'LEGENDARY!', 'COSMIC WAFFLES!', 'YOU ARE ON FIRE!']));
      }}><Volume2 />{muted ? 'Unmute & preview' : 'Hear announcer'}</button>
    </dialog>
  </main>;
}

