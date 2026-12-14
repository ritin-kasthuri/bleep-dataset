import { h } from '../ui/dom';
import type { Screen } from '../ui/router';
import { ENV } from '../config';

// Terminal message screens for hard stops (§2, §4). No teardown needed.

function message(glyph: string, title: string, ...body: (string | Node)[]): Screen {
  return (root) => {
    root.append(
      h(
        'div',
        { class: 'blocker' },
        h('div', { class: 'glyph' }, glyph),
        h('h1', {}, title),
        ...body.map((b) => (b instanceof Node ? b : h('p', { class: 'muted' }, b)))
      )
    );
  };
}

// Genuinely incompatible setups (mobile, unsupported audio) route back to
// Prolific's screen-out completion code so the submission is handled as a
// screen-out (return without penalty), not a full completion. Fixable blockers
// below (wrong browser, no PID) stay as retry-guidance dead-ends. The mic-denied
// case is handled on the mic-setup screen itself (Try Again + Return to Prolific).
const returnToProlific = (): Node =>
  h('a', { class: 'btn', href: ENV.prolificScreenoutUrl }, 'Return to Prolific');

export const mobileBlocker = (): Screen =>
  message(
    '🖥️',
    'Desktop or laptop required',
    'This study requires a desktop or laptop computer with a microphone. Please return on a desktop device.',
    returnToProlific()
  );

export const browserBlocker = (): Screen =>
  message(
    '🌐',
    'Please use Google Chrome',
    'This study works best in Google Chrome on a desktop or laptop computer. Please switch to Chrome and try again.'
  );

export const noPidBlocker = (): Screen =>
  message(
    '🔗',
    "You didn't arrive from Prolific",
    "It looks like you didn't arrive from Prolific. Please access this study through your Prolific dashboard."
  );

export const audioUnsupportedBlocker = (): Screen =>
  message(
    '⚠️',
    'Browser not supported',
    'Your browser does not support the audio features this study needs. Please use the latest Google Chrome on a desktop or laptop.',
    returnToProlific()
  );

export const contactNote = (): Node =>
  h('p', { class: 'small muted' }, 'Questions? Contact ', h('em', {}, ENV.contactEmail), '.');
