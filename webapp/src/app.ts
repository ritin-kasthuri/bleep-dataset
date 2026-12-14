import { Router } from './ui/router';
import type { Screen } from './ui/router';
import type { AppContext } from './ui/context';
import { Recorder } from './audio/recorder';
import { Uploader } from './storage/uploader';
import { createSessionState } from './state';
import { buildTrialOrder } from './shuffle';
import {
  readUrlParams,
  isMobileOrTablet,
  isChrome,
  audioSupported,
} from './ui/env';

import {
  mobileBlocker,
  noPidBlocker,
  browserBlocker,
  audioUnsupportedBlocker,
} from './screens/blockers';
import { welcomeScreen } from './screens/welcome';
import { consentScreen } from './screens/consent';
import { micSetupScreen } from './screens/micsetup';
import { demographicsScreen } from './screens/demographics';
import { instructionsScreen } from './screens/instructions';
import { recordingScreen } from './screens/recording';
import { expressiveInstructionsScreen } from './screens/expressive-instructions';
import { completeScreen } from './screens/complete';
import { ENV } from './config';

// Top-level flow controller. Owns shared services and the linear screen sequence;
// each screen reports completion via a callback so screens stay decoupled.
export class AppController {
  private router: Router;
  private recorder = new Recorder();
  private uploader = new Uploader();
  private ctx: AppContext;
  /** Recordings still pending upload — gates the beforeunload guard. */
  private pendingUploads = 0;

  constructor(root: HTMLElement) {
    this.router = new Router(root);
    const { prolificPid, studyId, sessionId } = readUrlParams();
    const pid = prolificPid ?? '';
    this.ctx = {
      state: createSessionState(pid, studyId, sessionId, buildTrialOrder(pid)),
      recorder: this.recorder,
      uploader: this.uploader,
    };
    this.installUnloadGuard(prolificPid);
  }

  start(): void {
    // Hard gates first (§2). Order matters: device/browser support before PID.
    if (isMobileOrTablet()) return this.router.show(mobileBlocker());
    if (!audioSupported()) return this.router.show(audioUnsupportedBlocker());
    if (!isChrome()) return this.router.show(browserBlocker());
    if (!this.ctx.state.prolificPid) return this.router.show(noPidBlocker());
    this.showWelcome();
  }

  /** Render a screen and log per-screen timing. Closes the previous screen's entry
   *  so the metadata carries an ordered per-page breakdown of time taken. */
  private show(name: string, screen: Screen, track = true): void {
    const nowIso = new Date().toISOString();
    const timings = this.ctx.state.screenTimings;
    const prev = timings[timings.length - 1];
    if (prev && prev.exit === null) {
      prev.exit = nowIso;
      prev.duration_ms = Date.parse(nowIso) - Date.parse(prev.enter);
    }
    // `track` is false for the final screen: its own time can't be measured (the
    // metadata is written as it loads), so we close the previous entry but add none.
    if (track) {
      timings.push({ screen: name, enter: nowIso, exit: null, duration_ms: null });
    }
    this.router.show(screen);
  }

  private showWelcome(): void {
    this.show('welcome', welcomeScreen(this.ctx, () => this.showConsent()));
  }

  private showConsent(): void {
    this.show(
      'consent',
      consentScreen(
        this.ctx,
        () => this.showMicSetup(),
        () => {
          // Decline → return to Prolific via the no-consent screen-out code
          // (set cc=… on VITE_PROLIFIC_NOCONSENT_URL) so it's handled as a
          // return without penalty, never a full completion.
          window.location.href = ENV.prolificNoConsentUrl;
        }
      )
    );
  }

  private showMicSetup(): void {
    this.show('mic_setup', micSetupScreen(this.ctx, () => this.showDemographics()));
  }

  private showDemographics(): void {
    this.show('demographics', demographicsScreen(this.ctx, () => this.showInstructions()));
  }

  private showInstructions(): void {
    this.show('instructions_neutral', instructionsScreen(this.ctx, () => this.showRecording()));
  }

  private showRecording(): void {
    // One screen serves both register blocks. It resumes at state.currentIndex,
    // so on the neutral→expressive boundary it hands off to the expressive
    // instructions screen and is re-entered to continue into the expressive block.
    const block = this.ctx.state.trialOrder[this.ctx.state.currentIndex]?.block ?? 'neutral';
    this.show(
      `recording_${block}`,
      recordingScreen(this.ctx, {
        onComplete: () => this.showComplete(),
        onRegisterChange: () => this.showExpressiveInstructions(),
      })
    );
  }

  private showExpressiveInstructions(): void {
    this.show(
      'instructions_expressive',
      expressiveInstructionsScreen(this.ctx, () => this.showRecording())
    );
  }

  private showComplete(): void {
    void this.recorder.close();
    this.show(
      'complete',
      completeScreen(this.ctx, (n) => {
        this.pendingUploads = n;
      }),
      false
    );
  }

  // Warn before unload only while recordings remain un-uploaded, and during the
  // active session (so closing the tab mid-task is flagged). §7 design note.
  private installUnloadGuard(prolificPid: string | null): void {
    window.addEventListener('beforeunload', (e) => {
      const inSession = !!this.ctx.state.sessionStart && !this.ctx.state.sessionEnd;
      if (prolificPid && (this.pendingUploads > 0 || inSession)) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }
}
