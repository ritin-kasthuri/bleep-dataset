import { h } from '../ui/dom';
import type { Screen } from '../ui/router';
import type { AppContext } from '../ui/context';

// Screen 1 — Welcome & Device Check. Mobile/no-PID gating already happened in the
// controller (those route straight to blockers); this screen just introduces the
// study and gates Continue.

export function welcomeScreen(_ctx: AppContext, onContinue: () => void): Screen {
  return (root) => {
    root.append(
      h(
        'div',
        { class: 'screen screen--center stack' },
        h('div', { class: 'eyebrow' }, 'Research study'),
        h('h1', {}, 'BLEEP — Speech Recording Study'),
        h('p', { class: 'subtitle' }, 'Broadcast Language Evaluation and Elicitation for Profanity'),
        h(
          'div',
          { class: 'card' },
          h(
            'p',
            {},
            'You will read and record English words for a research dataset used in ' +
              'broadcast content moderation. Some words are common English words. Some are profanity.'
          )
        ),
        h(
          'div',
          {},
          h(
            'button',
            { class: 'btn-large', on: { click: () => onContinue() } },
            'Continue'
          )
        )
      )
    );
  };
}
