import { h, clear } from '../ui/dom';
import type { Screen } from '../ui/router';
import type { AppContext } from '../ui/context';
import { storagePath } from '../storage/r2';
import { AUDIO } from '../config';
import { Visualizer } from '../audio/meter';

// Interstitial shown once, between the neutral and expressive recording blocks.
// Explains the broadcast-style register and runs one practice take on "hello" so
// the participant rehearses the expressive delivery before the real expressive
// words begin. Mirrors the neutral practice in instructions.ts.

type PracticePhase = 'ready' | 'recording' | 'review';

export function expressiveInstructionsScreen(ctx: AppContext, onStart: () => void): Screen {
  return (root) => {
    let phase: PracticePhase = 'ready';
    let practiceDone = false;
    let reviewAudio: HTMLAudioElement | null = null;
    let reviewUrl: string | null = null;

    const practiceWord = h('div', { class: 'rec__word' }, 'hello');
    const practiceHint = h('p', { class: 'muted' }, 'Press SPACEBAR and say the word below:');
    const practiceStatus = h('p', { class: 'muted small' }, '');
    const playbackArea = h('div', { class: 'stack center' });

    const vizCanvas = h('canvas', { width: '440', height: '70' }) as HTMLCanvasElement;
    vizCanvas.style.width = '100%';
    vizCanvas.style.maxWidth = '420px';
    vizCanvas.style.height = '70px';
    vizCanvas.style.opacity = '0';
    vizCanvas.style.transition = 'opacity 0.2s ease';
    const viz = new Visualizer(vizCanvas, ctx.recorder);

    const startBtn = h(
      'button',
      { class: 'btn-large', disabled: true, on: { click: () => onStart() } },
      'Start Expressive Round'
    );

    const practiceCard = h(
      'div',
      { class: 'card stack center' },
      h('strong', {}, 'Quick expressive practice'),
      practiceHint,
      practiceWord,
      vizCanvas,
      practiceStatus,
      playbackArea
    );

    async function startPractice(): Promise<void> {
      phase = 'recording';
      clearPlayback();
      practiceStatus.textContent = '';
      // Same lead-in as the real trials: "Get ready…" holds the cue so the
      // SPACEBAR click lands in the discardable pre-roll.
      practiceHint.textContent = 'Get ready…';
      await ctx.recorder.resume();
      const takePromise = ctx.recorder.record();
      await new Promise((r) => setTimeout(r, AUDIO.LEAD_IN_MS));
      if (phase !== 'recording') return; // torn down during the lead-in
      practiceHint.textContent = 'Speak now — expressively';
      practiceWord.style.color = 'var(--green)';
      vizCanvas.style.opacity = '1';
      viz.start();
      const take = await takePromise;
      viz.stop();
      vizCanvas.style.opacity = '0';
      practiceWord.style.color = '';
      void ctx.uploader.enqueue(
        storagePath(ctx.state.prolificPid, 'practice_expressive.wav'),
        take.blob,
        'audio/wav'
      );
      reviewUrl = URL.createObjectURL(take.blob);
      reviewAudio = new Audio(reviewUrl);
      phase = 'review';
      practiceHint.textContent = '';
      practiceStatus.innerHTML = '<span class="checkmark">✓ Recording complete</span>';
      renderPlaybackControls();
    }

    function renderPlaybackControls(): void {
      clear(playbackArea);
      playbackArea.append(
        h('button', { class: 'btn-secondary', on: { click: playBack } }, '▶ Play back'),
        h(
          'p',
          { class: 'muted small' },
          h('span', { class: 'kbd' }, 'SPACEBAR'),
          document.createTextNode(' continue · '),
          h('span', { class: 'kbd' }, 'R'),
          document.createTextNode(' re-record · '),
          h('span', { class: 'kbd' }, 'P'),
          document.createTextNode(' play back')
        )
      );
    }

    function playBack(): void {
      if (!reviewAudio) return;
      reviewAudio.currentTime = 0;
      void reviewAudio.play();
    }

    function clearPlayback(): void {
      if (reviewAudio) {
        reviewAudio.pause();
        reviewAudio = null;
      }
      if (reviewUrl) {
        URL.revokeObjectURL(reviewUrl);
        reviewUrl = null;
      }
      clear(playbackArea);
    }

    function acceptPractice(): void {
      clearPlayback();
      practiceDone = true;
      phase = 'ready';
      practiceStatus.textContent = "Great — that's the expressive style. Ready when you are.";
      practiceHint.textContent = '';
      startBtn.disabled = false;
      startBtn.focus();
    }

    function retryPractice(): void {
      clearPlayback();
      phase = 'ready';
      practiceStatus.textContent = '';
      practiceHint.textContent = 'Press SPACEBAR and say the word below:';
    }

    function onKey(e: KeyboardEvent): void {
      if (e.code === 'Space') {
        e.preventDefault();
        if (phase === 'ready' && !practiceDone) void startPractice();
        else if (phase === 'review') acceptPractice();
      } else if (phase === 'review' && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        retryPractice();
      } else if (phase === 'review' && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        playBack();
      }
    }
    window.addEventListener('keydown', onKey);

    root.append(
      h(
        'div',
        { class: 'screen stack' },
        h('h2', {}, 'Round 2 of 2 — Expressive'),
        h(
          'div',
          { class: 'mode-banner mode-banner--expressive' },
          h('strong', {}, 'Mode: Expressive · broadcast-style'),
          h(
            'p',
            { class: 'muted' },
            'Now record the same words again, but expressively. Imagine each word ' +
              'appears naturally in a TV or movie scene — say it with natural emphasis, ' +
              'as a reaction or dialogue line.'
          )
        ),
        h(
          'ul',
          {},
          h('li', {}, 'Say only the word on screen — do not read it flatly.'),
          h('li', {}, 'Do not shout, over-act, or add extra words.'),
          h('li', {}, 'Do not direct it at anyone.'),
          h('li', {}, 'You can still skip any word or pause at any time.')
        ),
        h(
          'p',
          { class: 'muted' },
          'Same controls as before: SPACEBAR to record/advance, R to re-record, ' +
            'S to skip, ESC to pause.'
        ),
        practiceCard,
        h('div', { class: 'center' }, startBtn)
      )
    );

    return () => {
      window.removeEventListener('keydown', onKey);
      viz.stop();
      clearPlayback();
    };
  };
}
