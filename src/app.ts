import bodyUrl from '../assets/snake/body.png';
import cornerUrl from '../assets/snake/corner.png';
import tailUrl from '../assets/snake/tail.png';
import eatUrl from '../assets/audio/eat.wav';
import comboUrl from '../assets/audio/combo.wav';
import deathUrl from '../assets/audio/death.wav';
import musicUrl from '../assets/audio/music.wav';

type Screen = 'title' | 'howto' | 'playing' | 'paused' | 'gameover' | 'cleared';
type Direction = 'up' | 'down' | 'left' | 'right';
type EndReason = 'dead' | 'cleared' | null;

interface Cell {
  col: number;
  row: number;
}

interface Snapshot {
  version: 1;
  screen: Screen;
  mode: 'classic';
  score: number;
  best: number;
  combo: number;
  comboWindow: number;
  comboFraction: number;
  muted: boolean;
  ticks: number;
  simTime: number;
  dir: Direction;
  snake: Cell[];
  length: number;
  pellet: Cell | null;
  obstacles: [];
  menuIndex: number;
  ended: boolean;
  endReason: EndReason;
}

interface ResetOptions {
  seed?: number;
}

interface CoilApi {
  version: 1;
  reset(options?: ResetOptions): void;
  step(ticks: number): void;
  snapshot(): Snapshot;
  setAutoStep(enabled: boolean): void;
  startRound(): void;
  setSnake(cells: Cell[], dir: Direction): void;
  setPellet(cell: Cell): void;
  setCombo(multiplier: number, windowSeconds: number): void;
  setScore(points: number): void;
  keyDown(code: string): void;
  keyUp(code: string): void;
  press(code: string): void;
}

declare global {
  interface Window {
    __coil?: CoilApi;
  }
}

const STAGE_WIDTH = 1280;
const STAGE_HEIGHT = 720;
const BOARD_X = 160;
const BOARD_Y = 120;
const CELL_SIZE = 32;
const COLS = 30;
const ROWS = 18;
const TICK_SECONDS = 0.125;
const COMBO_WINDOW_SECONDS = 3.5;
const MODE_LABEL = 'CLASSIC';
const BEST_KEY = 'coil-best-score';

const COLORS = {
  bg: '#0b0e14',
  board: '#0f1420',
  grid: '#161c28',
  wall: '#2a3550',
  head: '#5ef38c',
  body: '#2fd07a',
  pellet: '#ff5c8a',
  combo: '#ffd23f',
  text: '#e6edf3',
  textDim: '#8a94a6',
  textFaint: '#4a5567',
  panel: '#111827ee',
  panelStroke: '#1e2a42',
};

const TITLE_MENU = ['CLASSIC', 'HOW TO PLAY'];
const PAUSE_MENU = ['RESUME', 'RESTART', 'QUIT TO MENU'];
const END_MENU = ['PLAY AGAIN', 'MENU'];

const DIR_VECTORS: Record<Direction, Cell> = {
  up: { col: 0, row: -1 },
  down: { col: 0, row: 1 },
  left: { col: -1, row: 0 },
  right: { col: 1, row: 0 },
};

const INPUT_TO_DIR: Record<string, Direction> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

const HEAD_FRAME_URLS = Object.values(
  import.meta.glob('../assets/snake/head/frames/*.png', {
    eager: true,
    import: 'default',
  }) as Record<string, string>,
).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

function cellKey(cell: Cell): string {
  return `${cell.col},${cell.row}`;
}

function cloneCell(cell: Cell): Cell {
  return { col: cell.col, row: cell.row };
}

function sameCell(a: Cell | null, b: Cell | null): boolean {
  return !!a && !!b && a.col === b.col && a.row === b.row;
}

function addCell(a: Cell, b: Cell): Cell {
  return { col: a.col + b.col, row: a.row + b.row };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function directionOpposite(dir: Direction): Direction {
  switch (dir) {
    case 'up':
      return 'down';
    case 'down':
      return 'up';
    case 'left':
      return 'right';
    case 'right':
      return 'left';
  }
}

function directionFromTo(from: Cell, to: Cell): Direction {
  if (to.col > from.col) return 'right';
  if (to.col < from.col) return 'left';
  if (to.row > from.row) return 'down';
  return 'up';
}

function isPerpendicular(a: Direction, b: Direction): boolean {
  const horizontal = a === 'left' || a === 'right';
  const horizontalB = b === 'left' || b === 'right';
  return horizontal !== horizontalB;
}

function isWall(cell: Cell): boolean {
  return cell.col <= 0 || cell.col >= COLS - 1 || cell.row <= 0 || cell.row >= ROWS - 1;
}

function formatScore(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(4, '0');
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class AudioSystem {
  private context: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private started = false;

  constructor(private readonly getMuted: () => boolean) {}

  async unlock(): Promise<void> {
    if (!this.context) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) {
        return;
      }

      this.context = new Ctx();
      this.masterGain = this.context.createGain();
      this.musicGain = this.context.createGain();
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.context.destination);
      this.syncMute();
      void this.loadBuffers();
    }

    if (this.context.state === 'suspended') {
      await this.context.resume().catch(() => undefined);
    }

    this.started = true;
    this.ensureMusic();
  }

  syncMute(): void {
    if (!this.masterGain) return;
    this.masterGain.gain.value = this.getMuted() ? 0 : 0.9;
  }

  play(name: string): void {
    if (!this.context || !this.started || this.getMuted()) {
      return;
    }

    const buffer = this.buffers.get(name);
    if (!buffer) {
      return;
    }

    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    gain.gain.value = 0.92;
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(this.masterGain!);
    source.start();
  }

  private async loadBuffers(): Promise<void> {
    const entries = {
      eat: eatUrl,
      combo: comboUrl,
      death: deathUrl,
      music: musicUrl,
    };

    await Promise.all(
      Object.entries(entries).map(async ([name, url]) => {
        try {
          const response = await fetch(url);
          const arrayBuffer = await response.arrayBuffer();
          const buffer = await this.context!.decodeAudioData(arrayBuffer.slice(0));
          this.buffers.set(name, buffer);
        } catch {
          // Keep the game running even if audio cannot load or decode.
        }
      }),
    );

    this.ensureMusic();
  }

  private ensureMusic(): void {
    if (!this.context || !this.started || this.getMuted()) {
      return;
    }

    if (this.musicSource || !this.buffers.has('music')) {
      return;
    }

    const source = this.context.createBufferSource();
    source.buffer = this.buffers.get('music')!;
    source.loop = true;
    this.musicGain!.gain.value = 0.34;
    source.connect(this.musicGain!);
    source.start();
    this.musicSource = source;
  }
}

export class CoilApp {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly audio: AudioSystem;
  private readonly sprites = new Map<string, HTMLImageElement>();
  private readonly heldKeys = new Set<string>();
  private readonly decorativeSnake: Cell[] = [
    { col: 13, row: 8 },
    { col: 12, row: 8 },
    { col: 11, row: 8 },
    { col: 11, row: 9 },
    { col: 11, row: 10 },
    { col: 10, row: 10 },
    { col: 9, row: 10 },
    { col: 9, row: 9 },
    { col: 9, row: 8 },
    { col: 8, row: 8 },
    { col: 7, row: 8 },
    { col: 7, row: 9 },
    { col: 7, row: 10 },
    { col: 7, row: 11 },
    { col: 8, row: 11 },
    { col: 9, row: 11 },
  ];

  private screen: Screen = 'title';
  private menuIndex = 0;
  private snake: Cell[] = [];
  private pellet: Cell | null = null;
  private dir: Direction = 'right';
  private turnQueue: Direction[] = [];
  private ticks = 0;
  private score = 0;
  private best = 0;
  private combo = 1;
  private comboWindow = 0;
  private simTime = 0;
  private ended = false;
  private endReason: EndReason = null;
  private muted = false;
  private autoStep = true;
  private debugOverlay = false;
  private headAnimTime = 0;
  private rngSeed = 1;
  private rng = mulberry32(this.rngSeed);
  private accumulator = 0;
  private lastTime = 0;
  private running = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context not available');
    }

    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
    this.audio = new AudioSystem(() => this.muted);
    this.loadBest();
    this.resetRoundState();
    this.installApi();
    this.loadSprites();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('pointerdown', this.handleInteraction, { passive: true });
    window.addEventListener('keydown', this.handleInteraction, { passive: true });
    requestAnimationFrame(this.loop);
  }

  private loop = (time: number): void => {
    if (!this.lastTime) {
      this.lastTime = time;
    }

    const deltaSeconds = Math.min(0.25, (time - this.lastTime) / 1000);
    this.lastTime = time;
    this.headAnimTime = Math.max(0, this.headAnimTime - deltaSeconds);

    if (this.autoStep && this.screen === 'playing') {
      this.accumulator += deltaSeconds;
      while (this.accumulator >= TICK_SECONDS) {
        this.accumulator -= TICK_SECONDS;
        this.advanceOneTick();
      }
    } else {
      this.accumulator = 0;
    }

    this.render(time / 1000);
    requestAnimationFrame(this.loop);
  };

  private handleInteraction = (): void => {
    void this.audio.unlock();
    window.removeEventListener('pointerdown', this.handleInteraction);
    window.removeEventListener('keydown', this.handleInteraction);
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat && event.code !== 'Backquote') {
      return;
    }

    this.keyDown(event.code);
    const handled =
      event.code in INPUT_TO_DIR ||
      ['ArrowUp', 'ArrowDown', 'Enter', 'Space', 'Escape', 'KeyP', 'KeyM', 'Backquote'].includes(event.code);

    if (handled) {
      event.preventDefault();
    }
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.keyUp(event.code);
  };

  private installApi(): void {
    window.__coil = {
      version: 1,
      reset: (options?: ResetOptions) => this.resetToTitle(options),
      step: (ticks: number) => this.step(ticks),
      snapshot: () => this.snapshot(),
      setAutoStep: (enabled: boolean) => {
        this.autoStep = !!enabled;
        this.accumulator = 0;
      },
      startRound: () => this.startRound(),
      setSnake: (cells: Cell[], dir: Direction) => this.setSnake(cells, dir),
      setPellet: (cell: Cell) => {
        this.pellet = cloneCell(cell);
      },
      setCombo: (multiplier: number, windowSeconds: number) => {
        this.combo = clamp(Math.round(multiplier), 1, 5);
        this.comboWindow = Math.max(0, windowSeconds);
      },
      setScore: (points: number) => {
        this.score = Math.max(0, Math.floor(points));
      },
      keyDown: (code: string) => this.keyDown(code),
      keyUp: (code: string) => this.keyUp(code),
      press: (code: string) => {
        this.keyDown(code);
        this.keyUp(code);
      },
    };
  }

  private loadSprites(): void {
    const assets: Record<string, string> = {
      body: bodyUrl,
      corner: cornerUrl,
      tail: tailUrl,
    };

    for (const [key, url] of Object.entries(assets)) {
      this.sprites.set(key, this.makeImage(url));
    }

    HEAD_FRAME_URLS.forEach((url, index) => {
      this.sprites.set(`head-${index}`, this.makeImage(url));
    });
  }

  private makeImage(url: string): HTMLImageElement {
    const image = new Image();
    image.src = url;
    return image;
  }

  private resetToTitle(options?: ResetOptions): void {
    const seed = options?.seed ?? this.rngSeed;
    this.rngSeed = seed;
    this.rng = mulberry32(seed);
    this.screen = 'title';
    this.menuIndex = 0;
    this.ended = false;
    this.endReason = null;
    this.autoStep = false;
    this.accumulator = 0;
    this.turnQueue = [];
    this.loadBest();
    this.resetRoundState();
  }

  private resetRoundState(): void {
    this.snake = [
      { col: 15, row: 8 },
      { col: 14, row: 8 },
      { col: 13, row: 8 },
    ];
    this.pellet = null;
    this.dir = 'right';
    this.turnQueue = [];
    this.ticks = 0;
    this.score = 0;
    this.combo = 1;
    this.comboWindow = 0;
    this.simTime = 0;
    this.ended = false;
    this.endReason = null;
    this.headAnimTime = 0;
  }

  private startRound(): void {
    this.resetRoundState();
    this.screen = 'playing';
    this.menuIndex = 0;
    this.spawnPellet();
  }

  private step(ticks: number): void {
    if (!Number.isInteger(ticks) || ticks < 0) {
      throw new Error('step(ticks) requires a non-negative whole number of ticks');
    }

    this.autoStep = false;
    this.accumulator = 0;

    for (let i = 0; i < ticks; i += 1) {
      if (this.screen !== 'playing') {
        break;
      }
      this.advanceOneTick();
    }
  }

  private snapshot(): Snapshot {
    return {
      version: 1,
      screen: this.screen,
      mode: 'classic',
      score: this.score,
      best: this.best,
      combo: this.combo,
      comboWindow: Number(this.comboWindow.toFixed(3)),
      comboFraction: Number(this.getComboFraction().toFixed(3)),
      muted: this.muted,
      ticks: this.ticks,
      simTime: Number(this.simTime.toFixed(3)),
      dir: this.dir,
      snake: this.snake.map(cloneCell),
      length: this.snake.length,
      pellet: this.pellet ? cloneCell(this.pellet) : null,
      obstacles: [],
      menuIndex: this.menuIndex,
      ended: this.ended,
      endReason: this.endReason,
    };
  }

  private keyDown(code: string): void {
    if (this.heldKeys.has(code) && code !== 'Backquote') {
      return;
    }

    this.heldKeys.add(code);

    if (code === 'KeyM') {
      this.muted = !this.muted;
      this.audio.syncMute();
      if (!this.muted) {
        void this.audio.unlock();
      }
      return;
    }

    if (code === 'Backquote') {
      this.debugOverlay = !this.debugOverlay;
      return;
    }

    const requestedDir = INPUT_TO_DIR[code];
    if (requestedDir && this.screen === 'playing') {
      this.requestTurn(requestedDir);
      return;
    }

    if (this.screen === 'playing') {
      if (code === 'Escape' || code === 'KeyP') {
        this.screen = 'paused';
        this.menuIndex = 0;
      }
      return;
    }

    if (this.screen === 'title') {
      if (code === 'ArrowUp' || code === 'KeyW') {
        this.menuIndex = (this.menuIndex + TITLE_MENU.length - 1) % TITLE_MENU.length;
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        this.menuIndex = (this.menuIndex + 1) % TITLE_MENU.length;
      } else if (code === 'Enter' || code === 'Space') {
        if (this.menuIndex === 0) {
          this.startRound();
        } else {
          this.screen = 'howto';
          this.menuIndex = 0;
        }
      }
      return;
    }

    if (this.screen === 'howto') {
      if (code === 'Escape' || code === 'Enter' || code === 'Space') {
        this.screen = 'title';
        this.menuIndex = 0;
      }
      return;
    }

    if (this.screen === 'paused') {
      if (code === 'Escape' || code === 'KeyP') {
        this.screen = 'playing';
        this.menuIndex = 0;
      } else if (code === 'ArrowUp' || code === 'KeyW') {
        this.menuIndex = (this.menuIndex + PAUSE_MENU.length - 1) % PAUSE_MENU.length;
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        this.menuIndex = (this.menuIndex + 1) % PAUSE_MENU.length;
      } else if (code === 'Enter' || code === 'Space') {
        if (this.menuIndex === 0) {
          this.screen = 'playing';
        } else if (this.menuIndex === 1) {
          this.startRound();
        } else {
          this.screen = 'title';
          this.menuIndex = 0;
          this.resetRoundState();
        }
      }
      return;
    }

    if (this.screen === 'gameover' || this.screen === 'cleared') {
      if (code === 'ArrowUp' || code === 'KeyW') {
        this.menuIndex = (this.menuIndex + END_MENU.length - 1) % END_MENU.length;
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        this.menuIndex = (this.menuIndex + 1) % END_MENU.length;
      } else if (code === 'Escape') {
        this.screen = 'title';
        this.menuIndex = 0;
        this.resetRoundState();
      } else if (code === 'Enter' || code === 'Space') {
        if (this.menuIndex === 0) {
          this.startRound();
        } else {
          this.screen = 'title';
          this.menuIndex = 0;
          this.resetRoundState();
        }
      }
    }
  }

  private keyUp(code: string): void {
    this.heldKeys.delete(code);
  }

  private requestTurn(dir: Direction): void {
    if (this.turnQueue.length >= 2) {
      return;
    }
    this.turnQueue.push(dir);
  }

  private setSnake(cells: Cell[], dir: Direction): void {
    this.snake = cells.map(cloneCell);
    this.dir = dir;
    this.turnQueue = [];
  }

  private advanceOneTick(): void {
    if (this.screen !== 'playing') return;

    this.applyBufferedTurn();

    const currentHead = this.snake[0];
    const nextHead = addCell(currentHead, DIR_VECTORS[this.dir]);
    const pelletEaten = sameCell(nextHead, this.pellet);

    const occupied = new Set<string>();
    const solidSegments = pelletEaten ? this.snake : this.snake.slice(0, -1);
    solidSegments.forEach((cell) => occupied.add(cellKey(cell)));

    if (isWall(nextHead) || occupied.has(cellKey(nextHead))) {
      this.endRound('dead');
      this.audio.play('death');
      return;
    }

    this.snake = [nextHead, ...this.snake];
    if (!pelletEaten) {
      this.snake.pop();
    } else {
      const comboWasOpen = this.comboWindow > 0;
      this.combo = comboWasOpen ? Math.min(5, this.combo + 1) : 1;
      this.score += 10 * this.combo;
      this.refreshBest();
      this.comboWindow = COMBO_WINDOW_SECONDS;
      this.headAnimTime = 0.45;
      this.audio.play('eat');
      if (comboWasOpen && this.combo > 1) {
        this.audio.play('combo');
      }
      this.spawnPellet();
    }

    this.ticks += 1;
    this.simTime = this.ticks * TICK_SECONDS;

    if (this.comboWindow > 0) {
      this.comboWindow = Math.max(0, this.comboWindow - TICK_SECONDS);
      if (this.comboWindow === 0) {
        this.combo = 1;
      }
    }
  }

  private applyBufferedTurn(): void {
    const next = this.turnQueue.shift();
    if (!next) return;
    if (next === this.dir) return;
    if (next === directionOpposite(this.dir)) return;
    if (!isPerpendicular(this.dir, next)) return;
    this.dir = next;
  }

  private spawnPellet(): void {
    const options: Cell[] = [];
    const occupied = new Set(this.snake.map(cellKey));

    for (let row = 1; row < ROWS - 1; row += 1) {
      for (let col = 1; col < COLS - 1; col += 1) {
        const candidate = { col, row };
        if (!occupied.has(cellKey(candidate))) {
          options.push(candidate);
        }
      }
    }

    if (options.length === 0) {
      this.pellet = null;
      this.endRound('cleared');
      return;
    }

    const index = Math.floor(this.rng() * options.length);
    this.pellet = options[index];
  }

  private endRound(reason: EndReason): void {
    this.ended = true;
    this.endReason = reason;
    this.screen = reason === 'cleared' ? 'cleared' : 'gameover';
    this.menuIndex = 0;
  }

  private getComboFraction(): number {
    return clamp(this.comboWindow / COMBO_WINDOW_SECONDS, 0, 1);
  }

  private loadBest(): void {
    try {
      this.best = Math.max(0, Number(window.localStorage.getItem(BEST_KEY) ?? '0')) || 0;
    } catch {
      this.best = 0;
    }
  }

  private refreshBest(): void {
    if (this.score <= this.best) return;
    this.best = this.score;
    try {
      window.localStorage.setItem(BEST_KEY, String(this.best));
    } catch {
      // Ignore storage failures.
    }
  }

  private render(timeSeconds: number): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    this.drawAmbient(timeSeconds);

    if (this.screen === 'title') {
      this.drawSnake(this.decorativeSnake, 'up', 0.16);
      this.drawPellet({ col: 22, row: 5 }, timeSeconds, 0.9);
      this.drawTitleScreen();
    } else {
      if (this.screen !== 'howto') {
        this.drawHud();
      }
      this.drawBoard();
      if (this.pellet) {
        this.drawPellet(this.pellet, timeSeconds, this.screen === 'playing' ? 1 : 0.45);
      }
      this.drawSnake(this.snake, this.dir, this.screen === 'playing' ? 1 : 0.32);
      if (this.screen === 'howto') {
        this.drawHowTo();
      } else if (this.screen === 'paused') {
        this.drawPauseScreen();
      } else if (this.screen === 'gameover' || this.screen === 'cleared') {
        this.drawEndScreen(this.screen === 'cleared');
      }
    }

    if (this.debugOverlay) {
      this.drawDebugOverlay();
    }
  }

  private drawAmbient(timeSeconds: number): void {
    const ctx = this.ctx;
    const pulse = 0.45 + Math.sin(timeSeconds * 0.6) * 0.04;

    ctx.save();
    ctx.globalAlpha = pulse;
    const gradient = ctx.createRadialGradient(640, 80, 10, 640, 80, 320);
    gradient.addColorStop(0, 'rgba(94,243,140,0.12)');
    gradient.addColorStop(1, 'rgba(94,243,140,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, STAGE_WIDTH, 240);
    ctx.restore();
  }

  private drawHud(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = '24px monospace';
    ctx.fillStyle = COLORS.textDim;
    ctx.textAlign = 'left';
    ctx.fillText('SCORE', 200, 44);
    ctx.textAlign = 'right';
    ctx.fillText('BEST', 1080, 44);
    ctx.textAlign = 'left';
    ctx.fillText(MODE_LABEL, 40, 68);
    ctx.textAlign = 'right';
    ctx.fillStyle = this.muted ? COLORS.textDim : COLORS.textFaint;
    ctx.fillText(this.muted ? 'MUTED [M]' : 'SOUND [M]', 1238, 106);

    ctx.font = 'bold 58px monospace';
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = 'left';
    ctx.fillText(formatScore(this.score), 198, 88);
    ctx.textAlign = 'right';
    ctx.fillText(formatScore(this.best), 1082, 88);

    if (this.combo >= 2) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 42px monospace';
      ctx.fillStyle = COLORS.combo;
      ctx.shadowColor = 'rgba(255, 210, 63, 0.6)';
      ctx.shadowBlur = 22;
      ctx.fillText(`x${this.combo}`, 640, 70);
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#473f1f';
      ctx.fillRect(565, 86, 150, 4);
      ctx.fillStyle = COLORS.combo;
      ctx.fillRect(565, 86, 150 * this.getComboFraction(), 4);
    }

    ctx.restore();
  }

  private drawBoard(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = COLORS.wall;
    ctx.fillRect(BOARD_X, BOARD_Y, COLS * CELL_SIZE, ROWS * CELL_SIZE);
    ctx.fillStyle = COLORS.board;
    ctx.fillRect(
      BOARD_X + CELL_SIZE,
      BOARD_Y + CELL_SIZE,
      (COLS - 2) * CELL_SIZE,
      (ROWS - 2) * CELL_SIZE,
    );

    ctx.strokeStyle = COLORS.grid;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1;
    for (let col = 1; col <= COLS - 1; col += 1) {
      const x = BOARD_X + col * CELL_SIZE + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, BOARD_Y + CELL_SIZE);
      ctx.lineTo(x, BOARD_Y + (ROWS - 1) * CELL_SIZE);
      ctx.stroke();
    }
    for (let row = 1; row <= ROWS - 1; row += 1) {
      const y = BOARD_Y + row * CELL_SIZE + 0.5;
      ctx.beginPath();
      ctx.moveTo(BOARD_X + CELL_SIZE, y);
      ctx.lineTo(BOARD_X + (COLS - 1) * CELL_SIZE, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPellet(cell: Cell, timeSeconds: number, alpha: number): void {
    const ctx = this.ctx;
    const x = BOARD_X + cell.col * CELL_SIZE + CELL_SIZE / 2;
    const y = BOARD_Y + cell.row * CELL_SIZE + CELL_SIZE / 2;
    const pulse = 5 + Math.sin(timeSeconds * 4) * 1.4;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(255, 92, 138, 0.9)';
    ctx.shadowBlur = 26;
    ctx.fillStyle = COLORS.pellet;
    ctx.beginPath();
    ctx.arc(x, y, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSnake(snake: Cell[], dir: Direction, alpha: number): void {
    if (snake.length === 0) return;

    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(47, 208, 122, 0.55)';
    ctx.shadowBlur = 18;

    for (let i = snake.length - 1; i >= 0; i -= 1) {
      const cell = snake[i];
      const x = BOARD_X + cell.col * CELL_SIZE;
      const y = BOARD_Y + cell.row * CELL_SIZE;

      if (i === 0) {
        const headImage = this.sprites.get(`head-${this.getHeadFrameIndex()}`);
        if (headImage) {
          this.drawRotatedSprite(headImage, x, y, this.angleForDirection(dir));
        }
        continue;
      }

      if (i === snake.length - 1) {
        const tailImage = this.sprites.get('tail');
        if (tailImage) {
          const tailDir = directionFromTo(snake[i - 1], snake[i]);
          this.drawRotatedSprite(tailImage, x, y, this.angleForDirection(tailDir));
        }
        continue;
      }

      const towardHead = directionFromTo(cell, snake[i - 1]);
      const towardTail = directionFromTo(cell, snake[i + 1]);
      if (isPerpendicular(towardHead, towardTail)) {
        const corner = this.sprites.get('corner');
        if (corner) {
          this.drawRotatedSprite(corner, x, y, this.cornerAngle(towardHead, towardTail));
        }
      } else {
        const body = this.sprites.get('body');
        if (body) {
          const angle = towardHead === 'left' || towardHead === 'right' ? 0 : Math.PI / 2;
          this.drawRotatedSprite(body, x, y, angle);
        }
      }
    }

    ctx.restore();
  }

  private angleForDirection(dir: Direction): number {
    switch (dir) {
      case 'right':
        return 0;
      case 'down':
        return Math.PI / 2;
      case 'left':
        return Math.PI;
      case 'up':
        return -Math.PI / 2;
    }
  }

  private cornerAngle(a: Direction, b: Direction): number {
    const set = new Set([a, b]);
    if (set.has('right') && set.has('down')) return 0;
    if (set.has('down') && set.has('left')) return Math.PI / 2;
    if (set.has('left') && set.has('up')) return Math.PI;
    return -Math.PI / 2;
  }

  private drawRotatedSprite(image: HTMLImageElement, x: number, y: number, angle: number): void {
    if (!image.complete || image.naturalWidth === 0 || image.naturalHeight === 0) {
      return;
    }
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x + CELL_SIZE / 2, y + CELL_SIZE / 2);
    ctx.rotate(angle);
    ctx.drawImage(image, -CELL_SIZE / 2, -CELL_SIZE / 2, CELL_SIZE, CELL_SIZE);
    ctx.restore();
  }

  private getHeadFrameIndex(): number {
    if (this.headAnimTime <= 0) return 0;
    const elapsed = 0.45 - this.headAnimTime;
    return Math.min(3, Math.max(0, Math.floor(elapsed / 0.1)));
  }

  private drawTitleScreen(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';

    this.neonText('COIL', 640, 262, 110, COLORS.head, 46);

    ctx.fillStyle = COLORS.textDim;
    ctx.font = '22px monospace';
    ctx.fillText('GRID SERPENT', 640, 388);
    ctx.fillStyle = COLORS.textFaint;
    ctx.fillText(`BEST ${formatScore(this.best)}`, 640, 424);

    TITLE_MENU.forEach((item, index) => {
      const y = 512 + index * 60;
      const selected = index === this.menuIndex;
      ctx.font = selected ? 'bold 34px monospace' : '34px monospace';
      ctx.fillStyle = selected ? COLORS.text : COLORS.textDim;
      if (selected) {
        this.neonText(item, 640, y, 34, COLORS.head, 14, false);
        ctx.fillStyle = COLORS.head;
        ctx.fillText('◂', 532, y);
        ctx.fillText('▸', 748, y);
      } else {
        ctx.fillText(item, 640, y);
      }
    });

    ctx.fillStyle = COLORS.textFaint;
    ctx.font = '18px monospace';
    ctx.fillText('▲ ▼ MOVE     ENTER SELECT', 640, 686);
    ctx.restore();
  }

  private drawHowTo(): void {
    this.drawPanel(345, 145, 590, 420);
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 34px monospace';
    ctx.fillText('HOW TO PLAY', 640, 208);
    ctx.font = '22px monospace';
    ctx.fillStyle = COLORS.textDim;
    ctx.fillText('Thread the grid, chain pellets, and hold the combo.', 640, 248);

    ctx.textAlign = 'left';
    ctx.font = '20px monospace';
    ctx.fillStyle = COLORS.text;
    const lines = [
      'ARROWS / WASD  steer on tick boundaries',
      'ESC or P       pause the round',
      'M              mute or unmute audio',
      '',
      'Each pellet scores 10 x M.',
      'Eat again before 3.5 simulated seconds lapse',
      'to raise M up to x5. If the bar drains out,',
      'the combo resets to x1.',
      '',
      'Walls are fatal. Your own body is solid',
      'except for the tail cell on normal moves.',
    ];

    lines.forEach((line, index) => {
      ctx.fillStyle = line ? COLORS.text : COLORS.textFaint;
      ctx.fillText(line, 420, 300 + index * 28);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.textFaint;
    ctx.fillText('ESC / ENTER / SPACE  BACK', 640, 530);
    ctx.restore();
  }

  private drawPauseScreen(): void {
    this.drawPanel(360, 150, 560, 400);
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.textDim;
    ctx.font = '26px monospace';
    ctx.fillText('SIMULATION HALTED', 640, 220);
    this.neonText('PAUSED', 640, 292, 74, COLORS.head, 24);
    this.drawMenuList(PAUSE_MENU, this.menuIndex, 640, 390, 52);
    ctx.fillStyle = COLORS.textFaint;
    ctx.font = '18px monospace';
    ctx.fillText('ESC RESUME', 640, 505);
    ctx.restore();
  }

  private drawEndScreen(cleared: boolean): void {
    this.drawPanel(360, 150, 560, 420);
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.textDim;
    ctx.font = '24px monospace';
    ctx.fillText(cleared ? 'GRID SEALED' : 'ROUND ENDED', 640, 212);
    this.neonText(cleared ? 'BOARD CLEARED' : 'GAME OVER', 640, 292, cleared ? 58 : 74, COLORS.head, 28);
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 34px monospace';
    ctx.fillText(`SCORE ${formatScore(this.score)}`, 640, 360);
    ctx.fillStyle = COLORS.textDim;
    ctx.font = '24px monospace';
    ctx.fillText(`BEST ${formatScore(this.best)}`, 640, 406);
    this.drawMenuList(END_MENU, this.menuIndex, 640, 478, 48);
    ctx.restore();
  }

  private drawMenuList(items: string[], selectedIndex: number, x: number, startY: number, gap: number): void {
    const ctx = this.ctx;
    items.forEach((item, index) => {
      const selected = index === selectedIndex;
      const y = startY + index * gap;
      ctx.font = selected ? 'bold 32px monospace' : '32px monospace';
      ctx.fillStyle = selected ? COLORS.text : COLORS.textDim;
      if (selected) {
        this.neonText(item, x, y, 32, COLORS.head, 12, false);
        ctx.fillStyle = COLORS.head;
        ctx.fillText('◂', x - 150, y);
        ctx.fillText('▸', x + 150, y);
      } else {
        ctx.fillText(item, x, y);
      }
    });
  }

  private drawPanel(x: number, y: number, width: number, height: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = COLORS.panel;
    ctx.strokeStyle = COLORS.panelStroke;
    ctx.lineWidth = 1.5;
    this.roundRect(x, y, width, height, 18);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private roundRect(x: number, y: number, width: number, height: number, radius: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  }

  private neonText(
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    blur: number,
    bold = true,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `${bold ? 'bold ' : ''}${size}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  private drawDebugOverlay(): void {
    const snapshot = this.snapshot();
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(6, 8, 12, 0.82)';
    ctx.fillRect(18, 18, 280, 220);
    ctx.strokeStyle = COLORS.panelStroke;
    ctx.strokeRect(18.5, 18.5, 279, 219);
    ctx.fillStyle = COLORS.text;
    ctx.font = '16px monospace';
    ctx.textAlign = 'left';
    const lines = [
      `screen: ${snapshot.screen}`,
      `mode: ${snapshot.mode}`,
      `score: ${snapshot.score}  best: ${snapshot.best}`,
      `combo: x${snapshot.combo}  window: ${snapshot.comboWindow.toFixed(2)}s`,
      `dir: ${snapshot.dir}`,
      `length: ${snapshot.length}`,
      `head: ${snapshot.snake[0]?.col ?? '-'},${snapshot.snake[0]?.row ?? '-'}`,
      `pellet: ${snapshot.pellet ? `${snapshot.pellet.col},${snapshot.pellet.row}` : 'none'}`,
      `ticks: ${snapshot.ticks}`,
      `autoStep: ${this.autoStep}`,
      `muted: ${snapshot.muted}`,
      `end: ${snapshot.endReason ?? 'none'}`,
    ];
    lines.forEach((line, index) => ctx.fillText(line, 32, 48 + index * 16));
    ctx.restore();
  }
}
