import type { Recorder } from './recorder';

// Canvas level meter driven by requestAnimationFrame, polling Recorder.getLevel().
// Kept entirely outside any UI-state mechanism so it never triggers re-renders.

export class LevelMeter {
  private raf = 0;
  private ctx: CanvasRenderingContext2D | null;
  private readonly bars = 16;

  constructor(private canvas: HTMLCanvasElement, private recorder: Recorder) {
    this.ctx = canvas.getContext('2d');
  }

  start(): void {
    const draw = () => {
      this.render(this.recorder.getLevel());
      this.raf = requestAnimationFrame(draw);
    };
    this.raf = requestAnimationFrame(draw);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.render(0);
  }

  private render(level: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const { width: w, height: h } = this.canvas;
    ctx.clearRect(0, 0, w, h);

    const lit = Math.round(level * this.bars);
    const gap = 3;
    const barW = (w - gap * (this.bars - 1)) / this.bars;
    for (let i = 0; i < this.bars; i++) {
      const on = i < lit;
      ctx.fillStyle = on ? '#34d399' : 'rgba(255,255,255,0.10)';
      const x = i * (barW + gap);
      ctx.fillRect(x, 0, barW, h);
    }
  }
}

// Centre-out spectrum bars that dance with the voice during recording, giving the
// participant unmistakable confirmation that audio is being captured. Like the
// LevelMeter it lives outside any UI-state mechanism (pure rAF + canvas).
export class Visualizer {
  private raf = 0;
  private ctx: CanvasRenderingContext2D | null;
  private readonly bars = 32;
  /** Smoothed bar heights for a less jittery look. */
  private smooth: number[] = new Array(32).fill(0);

  constructor(private canvas: HTMLCanvasElement, private recorder: Recorder) {
    this.ctx = canvas.getContext('2d');
  }

  start(): void {
    const draw = () => {
      this.render(this.recorder.getSpectrum(this.bars));
      this.raf = requestAnimationFrame(draw);
    };
    this.raf = requestAnimationFrame(draw);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.smooth.fill(0);
    this.render(this.smooth);
  }

  private render(spectrum: number[]): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const { width: w, height: h } = this.canvas;
    ctx.clearRect(0, 0, w, h);

    const gap = 2;
    const barW = (w - gap * (this.bars - 1)) / this.bars;
    const mid = h / 2;
    for (let i = 0; i < this.bars; i++) {
      // Ease toward the new value so bars fall smoothly rather than flicker.
      this.smooth[i] += (spectrum[i] - this.smooth[i]) * 0.35;
      const barH = Math.max(2, this.smooth[i] * h);
      const x = i * (barW + gap);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(x, mid - barH / 2, barW, barH);
    }
  }
}
