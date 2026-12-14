import { h, clear } from '../ui/dom';
import type { Screen } from '../ui/router';
import type { AppContext } from '../ui/context';
import { LevelMeter } from '../audio/meter';
import { storagePath } from '../storage/r2';
import { detectBrowser, detectOs } from '../ui/env';
import { AUDIO, ENV } from '../config';
import type { RecorderInfo, Take } from '../audio/recorder';

// Screen 3 — Microphone Setup & Test. Requests permission, verifies the real
// sample rate, then runs a 4 s self-check recording with a live level meter.

export function micSetupScreen(ctx: AppContext, onPass: () => void): Screen {
  return (root) => {
    let meter: LevelMeter | null = null;
    let playbackUrl: string | null = null;

    const wrap = h('div', { class: 'screen stack' });
    const status = h('div', { class: 'stack' });
    wrap.append(h('h2', {}, 'Microphone Setup'), status);
    root.append(wrap);

    status.append(h('p', { class: 'muted' }, 'Requesting microphone access…'));

    void init();

    async function init(): Promise<void> {
      try {
        const info = await ctx.recorder.init();
        recordDeviceInfo(info);
        renderConnected(info);
      } catch {
        renderDenied();
      }
    }

    function recordDeviceInfo(info: RecorderInfo): void {
      ctx.state.device = {
        browser: detectBrowser(),
        os: detectOs(),
        audio_input_device: info.deviceLabel,
        hardware_sample_rate: info.hardwareSampleRate,
        context_sample_rate: info.contextSampleRate,
      };
    }

    function renderDenied(): void {
      clear(status);
      status.append(
        h('p', { class: 'fail' }, '✕ We couldn’t access a microphone.'),
        h(
          'p',
          { class: 'muted' },
          'A working microphone is required for this study. If your microphone is ' +
            'connected, allow microphone access in your browser settings and try again. ' +
            'If you don’t have one available, you can return to Prolific.'
        ),
        h(
          'div',
          { class: 'radio-row' },
          h('button', { on: { click: () => void init() } }, 'Try Again'),
          h('a', { class: 'btn btn-secondary', href: ENV.prolificScreenoutUrl }, 'Return to Prolific')
        )
      );
    }

    function renderConnected(info: RecorderInfo): void {
      clear(status);

      const warnings: Node[] = [];
      if (!info.acceptable) {
        warnings.push(
          h(
            'div',
            { class: 'warning-box' },
            `Your microphone reports ${fmtRate(info.hardwareSampleRate)}, below ` +
              `${AUDIO.MIN_ACCEPTABLE_RATE / 1000} kHz. Audio quality may be reduced, ` +
              'but you can still continue.'
          )
        );
      } else if (!info.trueTargetRate) {
        warnings.push(
          h(
            'div',
            { class: 'warning-box' },
            `Your device runs at ${fmtRate(info.hardwareSampleRate)}; audio will be ` +
              'resampled to 48 kHz. This is fine to continue.'
          )
        );
      }

      const canvas = h('canvas', { class: 'meter-canvas', width: '600', height: '44' }) as HTMLCanvasElement;
      const testBtn = h('button', { on: { click: () => void runTest() } }, 'Record Test');
      const testArea = h('div', { class: 'stack' }, testBtn);

      status.append(
        h('p', { class: 'checkmark' }, '✓ Microphone connected'),
        h(
          'p',
          { class: 'device-info' },
          `${info.deviceLabel} · context ${fmtRate(info.contextSampleRate)}` +
            (info.hardwareSampleRate ? ` · hardware ${fmtRate(info.hardwareSampleRate)}` : '')
        ),
        ...warnings,
        h(
          'div',
          { class: 'card stack' },
          h('strong', {}, 'Test your microphone'),
          h(
            'p',
            { class: 'muted' },
            "Press the button, then say: “Hello, testing one two three.”"
          ),
          canvas,
          testArea
        )
      );

      // Reset the test area to its initial state: the Record Test button, ready to
      // press. Used on first render and whenever the participant chooses Try Again.
      function showRecordButton(): void {
        clear(testArea);
        testBtn.disabled = false;
        testBtn.textContent = 'Record Test';
        testArea.append(testBtn);
      }

      let testing = false;
      async function runTest(): Promise<void> {
        if (testing) return; // ignore double-clicks / re-entry while recording
        testing = true;
        // Swap the button for a live "recording" indicator (clears any stale UI).
        clear(testArea);
        testArea.append(
          h('p', { class: 'muted' }, 'Recording… say: “Hello, testing one two three.”')
        );
        try {
          await ctx.recorder.resume();
          meter?.stop();
          meter = new LevelMeter(canvas, ctx.recorder);
          meter.start();
          const take = await ctx.recorder.record(AUDIO.TEST_RECORD_MS);
          meter.stop();
          // Save as the QC reference file (§3).
          void ctx.uploader.enqueue(
            storagePath(ctx.state.prolificPid, 'mic_test.wav'),
            take.blob,
            'audio/wav'
          );
          // Try Again from here returns to the Record Test button (matches the
          // "press the button" instruction) rather than auto-recording.
          renderPlayback(take, testArea, showRecordButton);
        } finally {
          testing = false;
        }
      }
    }

    function renderPlayback(take: Take, area: HTMLElement, retry: () => void): void {
      clear(area);
      if (playbackUrl) URL.revokeObjectURL(playbackUrl);
      playbackUrl = URL.createObjectURL(take.blob);
      const audio = h('audio', { html: '' }) as HTMLAudioElement;
      audio.src = playbackUrl;
      audio.controls = true;
      audio.style.width = '100%';

      const yesBtn = h(
        'button',
        { on: { click: () => onPass() } },
        'Yes, sounds good'
      );
      const noBtn = h(
        'button',
        { class: 'btn-secondary', on: { click: showTrouble } },
        'No, there was a problem'
      );

      area.append(
        h('button', { class: 'btn-secondary', on: { click: () => void audio.play() } }, 'Play Back'),
        audio,
        h('p', {}, 'Could you hear yourself clearly?'),
        h('div', { class: 'radio-row' }, yesBtn, noBtn)
      );

      function showTrouble(): void {
        area.append(
          h(
            'div',
            { class: 'card stack' },
            h('strong', {}, 'Troubleshooting'),
            h(
              'ul',
              {},
              h('li', {}, 'Make sure you are in a quiet room.'),
              h('li', {}, 'Check that the correct microphone is selected in your browser settings.'),
              h('li', {}, 'Try moving closer to your microphone.'),
              h('li', {}, 'Try using Chrome if you are using a different browser.')
            ),
            h('button', { on: { click: retry } }, 'Try Again')
          )
        );
        noBtn.disabled = true;
        yesBtn.disabled = true;
      }
    }

    // Teardown: stop meter loop and free playback URL. The Recorder stays alive —
    // later screens reuse the same mic/AudioContext.
    return () => {
      meter?.stop();
      if (playbackUrl) URL.revokeObjectURL(playbackUrl);
    };
  };
}

function fmtRate(rate: number | null): string {
  return rate ? `${(rate / 1000).toFixed(rate % 1000 === 0 ? 0 : 1)} kHz` : 'unknown rate';
}
