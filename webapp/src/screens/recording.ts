import { h } from '../ui/dom';
import type { Screen } from '../ui/router';
import type { AppContext } from '../ui/context';
import { storagePath } from '../storage/r2';
import { AUDIO, TIMING, TRIAL, BREAK_AFTER } from '../config';
import { TOTAL_TRIALS } from '../words';
import { Visualizer } from '../audio/meter';
import type { Take } from '../audio/recorder';

// Screen 6 — the main recording block. A per-trial state machine:
//   READY → RECORDING(2.5s) → REVIEW(≤3s) → TRANSITION(0.5s) → (next | break | done)
// with PAUSE reachable from READY/REVIEW. Keyboard input is gated per state
// exactly as §7 specifies; keys are ignored during RECORDING and TRANSITION.

type Phase = 'ready' | 'recording' | 'review' | 'transition' | 'paused' | 'break';

export function recordingScreen(
  ctx: AppContext,
  opts: { onComplete: () => void; onRegisterChange: () => void }
): Screen {
  return (root) => {
    const total = TOTAL_TRIALS;
    let phase: Phase = 'ready';
    let pendingTake: Take | null = null;
    let recStartTs = '';
    let pauseFrom: Phase = 'ready';
    // Early-finish (§ stop-anytime): a corner button lets the participant end the
    // session and go straight to the completion code instead of grinding to the
    // end or abandoning the tab. `finished` guards in-flight callbacks after we
    // navigate away; `confirmOpen` suppresses keyboard while the prompt is up.
    let finished = false;
    let confirmOpen = false;
    let finishOverlay: HTMLElement | null = null;

    // Playback of the just-recorded take during REVIEW (from the in-memory blob,
    // no storage round-trip). Lets the participant verify before retrying.
    let reviewAudio: HTMLAudioElement | null = null;
    let reviewUrl: string | null = null;
    let reviewHint = '';

    let transitionTimer = 0;
    let pauseTimer = 0;
    let leadInTimer = 0;

    // ---- DOM ----
    const word = h('div', { class: 'rec__word' });
    const vizCanvas = h('canvas', {
      class: 'rec__viz',
      width: '480',
      height: '90',
      'aria-hidden': 'true',
    }) as HTMLCanvasElement;
    const countdownFill = h('div', { class: 'rec__countdown-fill' });
    const countdown = h('div', { class: 'rec__countdown' }, countdownFill);
    const mic = h('span', { class: 'rec__mic', 'aria-label': 'microphone status' });
    const progressLabel = h('span', { class: 'rec__progress-label' });
    const progressFill = h('div', { class: 'rec__progress-fill' });
    const bottom = h('div', { class: 'rec__bottom' });
    const border = h('div', { class: 'rec__border' });
    // Persistent register indicator: Neutral vs Expressive (broadcast-style).
    const mode = h('div', { class: 'rec__mode' });

    // Small, always-visible secondary line for the escape-hatch controls. These
    // are deliberately kept out of the main prompt to avoid duplication.
    const aux = h('div', { class: 'rec__aux' });
    aux.innerHTML =
      `<span class="kbd">S</span> skip &nbsp;·&nbsp; <span class="kbd">ESC</span> pause`;

    const rec = h(
      'div',
      { class: 'rec' },
      border,
      h(
        'div',
        { class: 'rec__top' },
        progressLabel,
        h('div', { class: 'rec__progress-track' }, progressFill),
        mic
      ),
      h('div', { class: 'rec__center' }, mode, word, vizCanvas, countdown),
      bottom,
      aux
    );
    root.append(rec);

    // Always-visible escape hatch, pinned bottom-right. Red, with a confirm step.
    const finishBtn = h(
      'button',
      { class: 'rec__finish', on: { click: openFinishConfirm } },
      'Finish'
    );
    rec.append(finishBtn);

    const visualizer = new Visualizer(vizCanvas, ctx.recorder);

    let overlay: HTMLElement | null = null;

    // ---- helpers ----
    const curItem = () => ctx.state.trialOrder[ctx.state.currentIndex];
    const curRecord = () => ctx.state.trials[ctx.state.currentIndex];

    function setMic(state: 'idle' | 'rec' | 'upload'): void {
      mic.className =
        'rec__mic' + (state === 'rec' ? ' rec__mic--rec' : state === 'upload' ? ' rec__mic--upload' : '');
    }

    function updateProgress(): void {
      // Top bar spans the whole session (all 100 trials across both blocks); the
      // register is shown separately by the mode chip.
      const n = Math.min(ctx.state.currentIndex + 1, total);
      progressLabel.textContent = `Word ${n} of ${total}`;
      progressFill.style.width = `${(ctx.state.currentIndex / total) * 100}%`;
    }

    /** Update the persistent Neutral / Expressive chip for the current trial. */
    function setRegisterChip(): void {
      const expressive = curItem().block === 'expressive';
      mode.textContent = expressive ? 'Expressive · broadcast-style' : 'Neutral';
      mode.classList.toggle('rec__mode--expressive', expressive);
      mode.classList.toggle('rec__mode--neutral', !expressive);
    }

    function kbd(label: string): string {
      return label;
    }

    // ---- states ----
    function enterReady(): void {
      phase = 'ready';
      pendingTake = null;
      clearTimeout(leadInTimer);
      rec.classList.remove('rec--recording', 'rec--leadin');
      setMic('idle');
      countdownFill.style.transition = 'none';
      countdownFill.style.width = '0%';
      const silent = curItem().silence;
      word.textContent = silent ? 'stay silent' : curItem().word;
      word.classList.toggle('rec__word--silence', silent);
      word.style.visibility = 'visible';
      setRegisterChip();
      updateProgress();
      bottom.innerHTML = silent
        ? `Press <span class="kbd">SPACEBAR</span>, then stay quiet`
        : `Press <span class="kbd">SPACEBAR</span> to record`;
    }

    async function startRecording(): Promise<void> {
      phase = 'recording';
      setMic('rec');
      recStartTs = new Date().toISOString();
      const silent = curItem().silence;

      // Lead-in: capture starts on the keypress so the SPACEBAR press/release click
      // lands in the discardable pre-roll, but the "Speak now" cue is withheld for
      // LEAD_IN_MS so the participant's onset clears the click (§ keyboard noise).
      rec.classList.add('rec--leadin');
      bottom.textContent = silent ? 'Get ready… stay quiet' : 'Get ready…';
      countdownFill.style.transition = 'none';
      countdownFill.style.width = '0%';

      await ctx.recorder.resume();
      const takePromise = ctx.recorder.record(); // full RECORD_MS = lead-in + speak

      // After the lead-in, reveal the speak cue and run the visible SPEAK_MS bar.
      leadInTimer = window.setTimeout(() => {
        if (finished || phase !== 'recording') return;
        rec.classList.remove('rec--leadin');
        rec.classList.add('rec--recording');
        visualizer.start(); // live voice bars (§ feedback that audio is captured)
        bottom.textContent = silent ? 'Recording… stay quiet' : 'Speak now';
        countdownFill.style.transition = 'none';
        countdownFill.style.width = '0%';
        void countdownFill.offsetWidth; // force reflow so the transition applies
        countdownFill.style.transition = `width ${AUDIO.SPEAK_MS}ms linear`;
        countdownFill.style.width = '100%';
      }, AUDIO.LEAD_IN_MS);

      const take = await takePromise;
      if (finished) return; // finished early mid-take; screen is being torn down
      enterReview(take);
    }

    function enterReview(take: Take): void {
      phase = 'review';
      pendingTake = take;
      rec.classList.remove('rec--recording', 'rec--leadin');
      visualizer.stop();
      setMic('upload');

      // Prepare playback from the in-memory blob (no storage round-trip needed).
      clearPlayback();
      reviewUrl = URL.createObjectURL(take.blob);
      reviewAudio = new Audio(reviewUrl);

      const retryHint =
        curRecord().retry_count < TRIAL.MAX_RETRIES
          ? ` · <span class="kbd">R</span> to re-record`
          : '';
      reviewHint =
        `Press <span class="kbd">${kbd('SPACEBAR')}</span> for next word` +
        retryHint +
        ` · <span class="kbd">P</span> to hear it`;
      bottom.innerHTML = reviewHint;
      // Restore the hint once playback finishes (if still in review).
      reviewAudio.onended = () => {
        if (phase === 'review') bottom.innerHTML = reviewHint;
      };
      // No auto-advance: the participant decides when to move on (§6a). The take
      // sits safely in memory until they accept (SPACEBAR), re-record (R), or skip.
    }

    /** Replay the just-recorded take so the participant can check it. */
    function playBack(): void {
      if (phase !== 'review' || !reviewAudio) return;
      bottom.innerHTML = '♪ Playing back…';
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
    }

    function accept(): void {
      if (phase !== 'review' || !pendingTake) return;
      clearPlayback();
      const take = pendingTake;
      const item = curItem();
      const r = curRecord();
      const fileName = `${item.word}_${item.register}_${pad3(item.trialNumber)}.wav`;
      const path = storagePath(ctx.state.prolificPid, fileName);

      r.status = 'recorded';
      r.timestamp_start = recStartTs;
      r.timestamp_end = new Date().toISOString();
      r.duration_ms = take.durationMs;
      r.file_path = path;
      r.qc = take.qc;

      // Durable: lands in IndexedDB before any network work; retry overwrites the
      // same path so only the final accepted take survives (§6g).
      void ctx.uploader.enqueue(path, take.blob, 'audio/wav');

      pendingTake = null;
      advance();
    }

    function retry(): void {
      if (phase !== 'review') return;
      if (curRecord().retry_count >= TRIAL.MAX_RETRIES) return; // R disabled
      clearPlayback();
      curRecord().retry_count += 1;
      pendingTake = null;
      enterReady();
    }

    function skip(): void {
      if (phase !== 'ready') return;
      const r = curRecord();
      r.status = 'skipped';
      r.timestamp_start = new Date().toISOString();
      r.timestamp_end = r.timestamp_start;
      advance();
    }

    function advance(): void {
      const justCompleted = ctx.state.currentIndex + 1;
      const prevBlock = curItem().block; // the trial just completed
      ctx.state.currentIndex += 1;
      if (ctx.state.currentIndex >= total) {
        finish();
        return;
      }
      updateProgress();
      // Crossing from the neutral block into the expressive block routes through
      // the expressive instruction + practice screen, not a normal break.
      if (curItem().block !== prevBlock) {
        enterTransition(() => opts.onRegisterChange());
        return;
      }
      enterTransition(() => {
        if (BREAK_AFTER.includes(justCompleted)) enterBreak(justCompleted);
        else enterReady();
      });
    }

    function enterTransition(next: () => void): void {
      phase = 'transition';
      setMic('idle');
      word.style.visibility = 'hidden';
      bottom.textContent = '';
      transitionTimer = window.setTimeout(next, TIMING.TRANSITION_MS);
    }

    function enterBreak(justCompleted: number): void {
      phase = 'break';
      const blockLabel = curItem().block === 'expressive' ? 'expressive' : 'neutral';
      overlay = h(
        'div',
        { class: 'overlay' },
        h('h2', {}, 'Quick break'),
        h(
          'p',
          { class: 'muted' },
          `Halfway through the ${blockLabel} round — ${justCompleted} of ${total} recorded. ` +
            'Rest your voice for a moment.'
        ),
        h('p', {}, 'Press SPACEBAR to continue.')
      );
      root.append(overlay);
    }

    function enterPause(from: Phase): void {
      pauseFrom = from;
      phase = 'paused';
      if (from === 'review') {
        clearPlayback();
        pendingTake = null; // resume re-records this word (§6d → State 1)
      }
      const elapsed = h('p', { class: 'muted' }, 'Paused for 0:00');
      const start = Date.now();
      pauseTimer = window.setInterval(() => {
        elapsed.textContent = `Paused for ${fmtElapsed(Date.now() - start)}`;
      }, 1000);
      overlay = h(
        'div',
        { class: 'overlay' },
        h('h2', {}, 'Session paused'),
        h('p', { class: 'muted' }, 'Take a break if you need one.'),
        elapsed,
        h('p', {}, 'Press SPACEBAR to resume.')
      );
      root.append(overlay);
    }

    function dismissOverlay(): void {
      clearInterval(pauseTimer);
      overlay?.remove();
      overlay = null;
    }

    function resumeFromPause(): void {
      dismissOverlay();
      enterReady(); // both ESC-pause and focus-pause return to the current word
      void pauseFrom; // (kept for clarity; resume always re-presents READY)
    }

    function resumeFromBreak(): void {
      dismissOverlay();
      enterReady();
    }

    function finish(): void {
      dismissOverlay();
      opts.onComplete();
    }

    // ---- early finish (corner button) ----
    function openFinishConfirm(): void {
      if (confirmOpen || finished) return;
      confirmOpen = true;
      const recorded = ctx.state.trials.filter((t) => t.status === 'recorded').length;
      finishOverlay = h(
        'div',
        { class: 'overlay' },
        h('h2', {}, 'Finish and submit?'),
        h(
          'p',
          { class: 'muted' },
          `You've recorded ${recorded} of ${total} words. If you finish now you'll get your ` +
            "completion code to submit on Prolific — you won't be able to return to the recordings."
        ),
        h(
          'div',
          { class: 'stack center' },
          h('button', { class: 'btn-danger', on: { click: confirmFinish } }, 'Yes, finish & submit'),
          h('button', { class: 'btn-secondary', on: { click: closeFinishConfirm } }, 'Keep recording')
        )
      );
      root.append(finishOverlay);
    }

    function closeFinishConfirm(): void {
      confirmOpen = false;
      finishOverlay?.remove();
      finishOverlay = null;
    }

    function confirmFinish(): void {
      closeFinishConfirm();
      finished = true;
      finish();
    }

    // ---- keyboard (gated per phase, §7) ----
    function onKey(e: KeyboardEvent): void {
      const space = e.code === 'Space';
      const isR = e.key === 'r' || e.key === 'R';
      const isS = e.key === 's' || e.key === 'S';
      const isP = e.key === 'p' || e.key === 'P';
      const isEsc = e.key === 'Escape';

      // While the finish prompt is up, swallow all keys except Esc (= cancel) so
      // SPACEBAR can't fall through to accept/skip on the screen behind it.
      if (confirmOpen) {
        if (isEsc) { e.preventDefault(); closeFinishConfirm(); }
        return;
      }

      switch (phase) {
        case 'ready':
          if (space) { e.preventDefault(); void startRecording(); }
          else if (isS) { e.preventDefault(); skip(); }
          else if (isEsc) { e.preventDefault(); enterPause('ready'); }
          break;
        case 'review':
          if (space) { e.preventDefault(); accept(); }
          else if (isR) { e.preventDefault(); retry(); }
          else if (isP) { e.preventDefault(); playBack(); }
          else if (isEsc) { e.preventDefault(); enterPause('review'); }
          break;
        case 'paused':
          if (space) { e.preventDefault(); resumeFromPause(); }
          break;
        case 'break':
          if (space) { e.preventDefault(); resumeFromBreak(); }
          break;
        // 'recording' and 'transition': all keys ignored.
      }
    }
    window.addEventListener('keydown', onKey);

    // ---- tab focus: auto-pause when focus is lost in a pausable state (§4) ----
    function onBlur(): void {
      ctx.state.focusEvents.push({ type: 'blur', t: new Date().toISOString() });
      if (confirmOpen) return; // don't stack a pause overlay under the finish prompt
      if (phase === 'ready' || phase === 'review') enterPause(phase);
    }
    function onFocus(): void {
      ctx.state.focusEvents.push({ type: 'focus', t: new Date().toISOString() });
    }
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);

    // ---- start ----
    if (!ctx.state.sessionStart) ctx.state.sessionStart = new Date().toISOString();
    enterReady();

    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      visualizer.stop();
      clearPlayback();
      clearTimeout(transitionTimer);
      clearTimeout(leadInTimer);
      clearInterval(pauseTimer);
    };
  };
}

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function fmtElapsed(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
