import { h, clear } from '../ui/dom';
import type { Screen } from '../ui/router';
import type { AppContext } from '../ui/context';
import { storagePath } from '../storage/r2';
import { ENV, AUDIO } from '../config';
import { TOTAL_TRIALS } from '../words';

/** Seconds to wait on the final screen before auto-forwarding to Prolific if the
 *  participant doesn't click the button themselves. */
const AUTO_REDIRECT_SECONDS = 15;

// Screen 7 — Upload & Completion. Flushes any cached recordings, uploads the
// final session_metadata.json, then shows the Prolific completion code.

export function completeScreen(ctx: AppContext, setUploadsPending: (n: number) => void): Screen {
  return (root) => {
    ctx.state.sessionEnd = new Date().toISOString();
    const summary = computeSummary(ctx);

    // Final metadata artefact (§7).
    void ctx.uploader.enqueueJson(
      storagePath(ctx.state.prolificPid, 'session_metadata.json'),
      buildMetadata(ctx, summary)
    );

    const wrap = h('div', { class: 'screen screen--center stack center' });
    const body = h('div', { class: 'stack' });
    wrap.append(h('h1', {}, 'All done! Thank you.'), body);
    root.append(wrap);

    let poll = 0;
    let redirectTimer = 0;
    void drainUploads();

    async function drainUploads(): Promise<void> {
      renderUploading(await ctx.uploader.pendingCount());
      poll = window.setInterval(async () => {
        const remaining = await ctx.uploader.flush();
        setUploadsPending(remaining);
        if (remaining === 0) {
          clearInterval(poll);
          renderDone();
        } else {
          renderUploading(remaining);
        }
      }, 1500);
    }

    function renderUploading(remaining: number): void {
      if (remaining === 0) return;
      clear(body);
      body.append(
        h('p', { class: 'upload-status' }, "Uploading your recordings… please don't close this tab."),
        h('p', { class: 'upload-status' }, `Uploading ${remaining} of ${TOTAL_TRIALS} remaining…`)
      );
    }

    function renderDone(): void {
      setUploadsPending(0);
      clear(body);
      const code = ENV.prolificCompletionCode;
      const codeEl = h('span', { class: 'code' }, code);
      const copyBtn = h(
        'button',
        {
          class: 'btn-secondary',
          on: {
            click: () => {
              void navigator.clipboard?.writeText(code);
              copyBtn.textContent = 'Copied!';
            },
          },
        },
        'Copy'
      );

      const returnUrl = `${ENV.prolificCompleteUrl}?cc=${encodeURIComponent(code)}`;
      const redirectNote = h('p', { class: 'small muted' }, '');

      body.append(
        h('p', { class: 'checkmark' }, 'All recordings saved successfully!'),
        h(
          'div',
          { class: 'summary' },
          `Words recorded: ${summary.recorded} of ${summary.total}\n` +
            `Words skipped: ${summary.skipped}\n` +
            `Words re-recorded: ${summary.retriedTrials}`
        ),
        h('p', {}, 'Your completion code:'),
        h('div', { class: 'code-box' }, codeEl, copyBtn),
        h('p', {}, 'Please paste this code into Prolific to confirm your submission and receive payment.'),
        h(
          'p',
          { class: 'small muted' },
          `Your participant ID is: ${ctx.state.prolificPid}. If you wish to withdraw your ` +
            'data at any time, email ',
          h('em', {}, ENV.contactEmail),
          ' with this ID.'
        ),
        h('p', { class: 'muted' }, 'Thank you for contributing to open speech research.'),
        h('a', { class: 'btn btn-large', href: returnUrl }, 'Return to Prolific'),
        redirectNote
      );

      // Auto-forward to Prolific if the participant doesn't click. Safe here:
      // renderDone only runs once uploads have drained, so nothing is lost.
      let secs = AUTO_REDIRECT_SECONDS;
      const tick = (): void => {
        redirectNote.textContent =
          `Returning to Prolific automatically in ${secs}s — or use the button above to go now.`;
        if (secs <= 0) {
          clearInterval(redirectTimer);
          window.location.href = returnUrl;
          return;
        }
        secs -= 1;
      };
      tick();
      redirectTimer = window.setInterval(tick, 1000);
    }

    return () => {
      clearInterval(poll);
      clearInterval(redirectTimer);
    };
  };
}

interface Summary {
  total: number;
  recorded: number;
  skipped: number;
  retriedTrials: number;
  totalRetries: number;
  durationSeconds: number;
  skippedWords: string[];
}

function computeSummary(ctx: AppContext): Summary {
  const trials = ctx.state.trials;
  const recorded = trials.filter((t) => t.status === 'recorded').length;
  const skipped = trials.filter((t) => t.status === 'skipped').length;
  const retriedTrials = trials.filter((t) => t.retry_count > 0).length;
  const totalRetries = trials.reduce((s, t) => s + t.retry_count, 0);
  const skippedWords = trials.filter((t) => t.status === 'skipped').map((t) => t.word);
  const start = ctx.state.sessionStart ? Date.parse(ctx.state.sessionStart) : Date.now();
  const end = ctx.state.sessionEnd ? Date.parse(ctx.state.sessionEnd) : Date.now();
  return {
    total: TOTAL_TRIALS,
    recorded,
    skipped,
    retriedTrials,
    totalRetries,
    durationSeconds: Math.max(0, Math.round((end - start) / 1000)),
    skippedWords,
  };
}

function buildMetadata(ctx: AppContext, s: Summary): unknown {
  const st = ctx.state;
  return {
    prolific_pid: st.prolificPid,
    study_id: st.studyId,
    session_id: st.sessionId,
    consent_timestamp: st.consentTimestamp,
    agreement_version: st.agreementVersion,
    agreement_statement: st.agreementStatement,
    consent_items: st.consentItems,
    voice_clone_consent: st.voiceCloneConsent,
    consent_ip: st.consentIp,
    session_start: st.sessionStart,
    session_end: st.sessionEnd,
    session_duration_seconds: s.durationSeconds,
    // Capture layout: each WAV is LEAD_IN_MS of pre-roll (containing the SPACEBAR
    // click) followed by the SPEAK_MS speak window. Trim the first lead_in_ms
    // offline before alignment/QC. total = lead_in_ms + speak_window_ms.
    lead_in_ms: AUDIO.LEAD_IN_MS,
    speak_window_ms: AUDIO.SPEAK_MS,
    total_trials: s.total,
    recorded_trials: s.recorded,
    skipped_trials: s.skipped,
    retried_trials: s.retriedTrials,
    total_retries: s.totalRetries,
    skipped_words: s.skippedWords,
    browser: st.device.browser,
    os: st.device.os,
    audio_input_device: st.device.audio_input_device,
    hardware_sample_rate: st.device.hardware_sample_rate,
    sample_rate: st.device.context_sample_rate,
    demographics: st.demographics,
    word_order: st.trialOrder.map((t) => t.word),
    focus_events: st.focusEvents,
    screen_timings: st.screenTimings,
    trial_log: st.trials,
  };
}

