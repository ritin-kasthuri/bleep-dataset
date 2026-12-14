import { h, clear } from '../ui/dom';
import type { Screen } from '../ui/router';
import type { AppContext } from '../ui/context';
import { storagePath } from '../storage/r2';
import { AUDIO } from '../config';
import { TOTAL_TRIALS } from '../words';
import { Visualizer } from '../audio/meter';

// Screen 5 — Recording Instructions + a mandatory practice trial on the neutral
// word "hello" so the participant rehearses the spacebar/retry flow before real
// data collection (§5).

type PracticePhase = 'ready' | 'recording' | 'review';

export function instructionsScreen(ctx: AppContext, onStart: () => void): Screen {
  return (root) => {
    let phase: PracticePhase = 'ready';
    let practiceDone = false;
    let reviewAudio: HTMLAudioElement | null = null;
    let reviewUrl: string | null = null;

    const practiceWord = h('div', { class: 'rec__word' }, 'hello');
    const practiceHint = h('p', { class: 'muted' }, 'Press SPACEBAR and say the word below:');
    const practiceStatus = h('p', { class: 'muted small' }, '');
    const playbackArea = h('div', { class: 'stack center' });

    // Live voice visualiser during the practice take (hidden otherwise).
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
      'Start Recording Session'
    );

    const practiceCard = h(
      'div',
      { class: 'card stack center' },
      h('strong', {}, "Let's do a quick practice"),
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
      // Mirror the real flow: a short "Get ready…" lead-in (during which the
      // SPACEBAR click is captured into the pre-roll) before the "Speak now" cue.
      practiceHint.textContent = 'Get ready…';
      await ctx.recorder.resume();
      const takePromise = ctx.recorder.record(); // full RECORD_MS = lead-in + speak
      await new Promise((r) => setTimeout(r, AUDIO.LEAD_IN_MS));
      if (phase !== 'recording') return; // torn down during the lead-in
      practiceHint.textContent = 'Speak now';
      practiceWord.style.color = 'var(--green)';
      vizCanvas.style.opacity = '1';
      viz.start();
      const take = await takePromise;
      viz.stop();
      vizCanvas.style.opacity = '0';
      practiceWord.style.color = '';
      void ctx.uploader.enqueue(
        storagePath(ctx.state.prolificPid, 'practice.wav'),
        take.blob,
        'audio/wav'
      );
      // Let them check the take (from the in-memory blob) before the real session.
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
      practiceStatus.textContent = "Great! That's exactly how each word will work.";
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
        h('h2', {}, 'How This Works'),
        h(
          'div',
          { class: 'mode-banner mode-banner--neutral' },
          h('strong', {}, 'Round 1 of 2 · Neutral'),
          h(
            'p',
            { class: 'muted' },
            'Read only the word on screen clearly and calmly, as if reading from a ' +
              'list. Do not act or add emotion.'
          )
        ),
        h(
          'ol',
          { class: 'steps' },
          h('li', {}, 'A word will appear on screen in large text.'),
          h('li', {}, 'Read the word, then press SPACEBAR when you are ready to record.'),
          h(
            'li',
            {},
            'Wait for the green “Speak now” prompt — a brief moment after SPACEBAR — ' +
              'then say the word clearly in your normal speaking voice.'
          ),
          h('li', {}, 'Recording stops automatically.'),
          h(
            'li',
            {},
            'After each recording, you can press R to re-record if you made a mistake, ' +
              'or SPACEBAR to move to the next word.'
          )
        ),
        h(
          'p',
          {},
          `You will record about ${TOTAL_TRIALS} prompts across two rounds — a ` +
            'neutral round, then a more expressive one — each split in two with short ' +
            'breaks. This takes about 8–10 minutes. A few prompts will ask you to stay ' +
            'silent for a moment — just stay quiet until the recording ends.'
        ),
        h(
          'div',
          { class: 'card stack' },
          h('strong', {}, 'Tips'),
          h(
            'ul',
            {},
            h('li', {}, 'Speak at your normal volume and pace — do not whisper or shout.'),
            h('li', {}, 'Stay at a consistent distance from your microphone.'),
            h('li', {}, 'Try to maintain a quiet environment throughout.')
          )
        ),
        h(
          'div',
          { class: 'card stack' },
          h('strong', {}, 'Controls'),
          controlRow('SPACEBAR', 'Start recording / advance to next word'),
          controlRow('R', 'Re-record the last word'),
          controlRow('S', 'Skip (if needed)'),
          controlRow('ESC', 'Pause')
        ),
        h(
          'p',
          {},
          h('strong', {}, 'How to record this round: '),
          'Read each word in your normal speaking voice, clearly and calmly — as if ' +
            'reading from a list. Don’t act or add emotion yet; a second, more ' +
            'expressive round follows afterwards. Some prompts are everyday words and ' +
            'some are profanity — read each one the same way.'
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

function controlRow(key: string, desc: string): HTMLElement {
  return h('div', {}, h('span', { class: 'kbd' }, key), document.createTextNode(' — ' + desc));
}
