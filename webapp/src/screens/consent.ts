import { h } from '../ui/dom';
import type { Screen } from '../ui/router';
import type { AppContext } from '../ui/context';
import { ENV } from '../config';
import { fetchClientIp } from '../storage/r2';
import {
  AGREEMENT_VERSION,
  AGREEMENT_STATEMENT,
  CONSENT_ITEMS,
  agreementBlocks,
  type AgreementBlock,
} from '../agreement';

// Screen 2 — Content Warning & Speaker Participation Agreement (v3.0). The full
// agreement is shown in a scrollable box; the consent checkboxes stay locked until
// the participant scrolls to the end. v3.0 requires per-item consent: items 1–7
// are required to continue, the final item (voice cloning) is optional. Each
// response is logged verbatim, timestamped, and stamped with the version accepted.

export function consentScreen(
  ctx: AppContext,
  onConsent: () => void,
  onDecline: () => void
): Screen {
  return (root) => {
    const consentBtn = h(
      'button',
      { disabled: true, on: { click: doConsent } },
      'I Agree & Continue'
    );

    // One checkbox per consent item.
    const items = CONSENT_ITEMS.map((item, i) => {
      const cb = h('input', {
        type: 'checkbox',
        id: `consent-${item.id}`,
        disabled: true,
        on: { change: refreshButton },
      }) as HTMLInputElement;
      const label = h(
        'label',
        { for: `consent-${item.id}` },
        `${i + 1}. ${item.text}${item.required ? '' : ' (optional)'}`
      );
      return { item, cb, row: h('div', { class: 'consent-item' }, cb, label) };
    });
    const consentList = h('div', { class: 'consent-items' }, ...items.map((x) => x.row));

    const allRequiredChecked = (): boolean =>
      items.every((x) => !x.item.required || x.cb.checked);

    function refreshButton(): void {
      consentBtn.disabled = !allRequiredChecked();
    }

    // Gate 1: checkboxes unlock only after the agreement is scrolled to the end.
    // Gate 2: the button unlocks only once all required items are ticked.
    const scrollHint = h(
      'p',
      { class: 'small muted scroll-hint' },
      'Please scroll to the end of the agreement to continue.'
    );
    const scroll = agreementScroll();

    function unlockCheckboxes(): void {
      if (!items[0]?.cb.disabled) return;
      for (const x of items) x.cb.disabled = false;
      scrollHint.hidden = true;
    }
    function onScroll(): void {
      // 24px slack so sub-pixel rounding doesn't strand the participant.
      if (scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 24) unlockCheckboxes();
    }
    scroll.addEventListener('scroll', onScroll);
    // If the agreement already fits without scrolling, there's nothing to gate.
    requestAnimationFrame(() => {
      if (scroll.scrollHeight <= scroll.clientHeight + 1) unlockCheckboxes();
    });

    function doConsent(): void {
      if (!allRequiredChecked()) return;
      ctx.state.consentTimestamp = new Date().toISOString();
      ctx.state.agreementVersion = AGREEMENT_VERSION;
      ctx.state.agreementStatement = AGREEMENT_STATEMENT;
      ctx.state.consentItems = items.filter((x) => x.cb.checked).map((x) => x.item.text);
      ctx.state.voiceCloneConsent =
        items.find((x) => x.item.id === 'voice_clone_optional')?.cb.checked ?? false;
      // Best-effort, non-blocking: the IP folds into the final metadata if it
      // resolves before session end; consent never waits on it.
      void fetchClientIp().then((ip) => {
        ctx.state.consentIp = ip;
      });
      onConsent();
    }

    root.append(
      h(
        'div',
        { class: 'screen stack' },
        h('h1', {}, 'Participant Information & Consent'),
        h('p', { class: 'subtitle' }, `Please read the full agreement below (version ${AGREEMENT_VERSION}).`),
        h(
          'div',
          { class: 'warning-box' },
          h('span', { class: 'icon' }, '⚠'),
          h('strong', {}, 'CONTENT WARNING: '),
          'This study involves reading profane and offensive English words aloud, ' +
            'including strong swear words. You will see these words on screen and be ' +
            'asked to speak them into your microphone.'
        ),
        scroll,
        consentList,
        scrollHint,
        h('div', { class: 'stack' }, consentBtn),
        h(
          'button',
          { class: 'btn-ghost', on: { click: () => onDecline() } },
          'I Do Not Agree — Return to Prolific'
        )
      )
    );

    return () => scroll.removeEventListener('scroll', onScroll);
  };
}

function agreementScroll(): HTMLElement {
  return h(
    'div',
    { class: 'consent-scroll', tabindex: '0', role: 'document', 'aria-label': 'Participation agreement' },
    ...agreementBlocks(ENV.contactEmail).map(renderBlock)
  );
}

function renderBlock(b: AgreementBlock): HTMLElement {
  switch (b.t) {
    case 'h':
      return h('h3', {}, ...inline(b.text));
    case 'p':
      return h('p', {}, ...inline(b.text));
    case 'warn':
      return h('p', { class: 'consent-warn' }, ...inline(b.text));
    case 'ul':
      return h('ul', {}, ...b.items.map((it) => h('li', {}, ...inline(it))));
    case 'ol':
      return h('ol', {}, ...b.items.map((it) => h('li', {}, ...inline(it))));
  }
}

/** Render a string with **bold** runs into a flat list of text/strong nodes. */
function inline(text: string): (Node | string)[] {
  return text.split('**').map((part, i) => (i % 2 === 1 ? h('strong', {}, part) : part));
}
