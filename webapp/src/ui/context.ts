import type { SessionState } from '../state';
import type { Recorder } from '../audio/recorder';
import type { Uploader } from '../storage/uploader';

// Shared services handed to every screen. Screens receive this plus a per-screen
// completion callback from the controller, keeping screens decoupled from each
// other and from navigation order.
export interface AppContext {
  state: SessionState;
  recorder: Recorder;
  uploader: Uploader;
}
