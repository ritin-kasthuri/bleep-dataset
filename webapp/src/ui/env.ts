// Environment & device detection for gating (mobile block, browser warning) and
// for the metadata record (§3 design notes, §7 session_metadata).

export interface UrlParams {
  prolificPid: string | null;
  studyId: string | null;
  sessionId: string | null;
}

export function readUrlParams(): UrlParams {
  const p = new URLSearchParams(window.location.search);
  return {
    prolificPid: p.get('PROLIFIC_PID'),
    studyId: p.get('STUDY_ID'),
    sessionId: p.get('SESSION_ID'),
  };
}

/** Coarse mobile/tablet detection — desktop/laptop only (§2). */
export function isMobileOrTablet(): boolean {
  const ua = navigator.userAgent;
  const mobileUa = /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  // iPadOS 13+ masquerades as desktop Safari; catch it via touch + platform.
  const iPadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return mobileUa || iPadOs;
}

export function isChrome(): boolean {
  const ua = navigator.userAgent;
  // Chrome/Chromium but not Edge/Opera/Samsung wrappers.
  return /Chrome\//.test(ua) && !/Edg\/|OPR\/|SamsungBrowser/.test(ua);
}

/** Web Audio + getUserMedia + worklet availability. */
export function audioSupported(): boolean {
  return (
    typeof AudioContext !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof AudioWorkletNode !== 'undefined'
  );
}

export function detectBrowser(): string {
  const ua = navigator.userAgent;
  const m =
    ua.match(/(Edg|OPR|SamsungBrowser|Chrome|Firefox|Safari)\/(\d+)/) ?? null;
  if (!m) return 'Unknown';
  const name = { Edg: 'Edge', OPR: 'Opera' }[m[1]] ?? m[1];
  return `${name} ${m[2]}`;
}

export function detectOs(): string {
  const ua = navigator.userAgent;
  if (/Windows NT 10/.test(ua)) return 'Windows 10/11';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Mac OS X/.test(ua)) return 'macOS';
  if (/CrOS/.test(ua)) return 'ChromeOS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Unknown';
}
