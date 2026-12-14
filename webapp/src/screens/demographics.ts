import { h } from '../ui/dom';
import type { Screen } from '../ui/router';
import type { AppContext } from '../ui/context';
import { storagePath } from '../storage/r2';
import type { Demographics } from '../state';

// Screen 4 — Demographic Questionnaire. One page. Required: age, gender, region
// (where the speaker grew up) and accent/dialect. Country and first language are
// NOT asked — Prolific supplies those. The remaining optional fields are compact
// single-selects to keep the form short; accent is kept separate from ethnicity
// by design. Saved to {PID}/demographics.json.

const AGE = ['18-25', '26-35', '36-45', '46-55', '56-65', '65+'];
const GENDER = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];

// Controlled vocabulary — [value, label]. Values are stable; labels are display.
const ACCENT_US: [string, string][] = [
  ['general_american', 'General American (US broadcast standard)'],
  ['southern_us', 'Southern US'],
  ['new_york_northeast_us', 'New York / Northeastern'],
  ['midwest_us', 'Midwestern'],
  ['western_us_california', 'Western / California'],
  ['african_american_english', 'African American English (AAVE)'],
  ['hispanic_latino_english', 'Hispanic / Latino English'],
  ['asian_american_english', 'Asian American English'],
];
const ACCENT_UK: [string, string][] = [
  ['standard_southern_british_rp_like', 'Standard Southern British (‘BBC’ English)'],
  ['london_estuary', 'London / Estuary (incl. Cockney)'],
  ['northern_england', 'Northern England'],
  ['midlands_english', 'Midlands'],
  ['scottish_english', 'Scottish'],
  ['welsh_english', 'Welsh'],
  ['northern_irish_english', 'Northern Irish'],
];
const ACCENT_OTHER: [string, string][] = [
  ['mixed_us_uk', 'Mixed US/UK English'],
  ['not_sure', 'Not sure'],
  ['prefer_not_to_say', 'Prefer not to say'],
];
// Trimmed single-select lists for the optional questions.
const BACKGROUND: [string, string][] = [
  ['white', 'White'],
  ['black', 'Black'],
  ['hispanic_latino', 'Hispanic / Latino'],
  ['asian', 'Asian'],
  ['south_asian', 'South Asian'],
  ['middle_eastern_north_african', 'Middle Eastern / North African'],
  ['mixed_multiracial', 'Mixed / multiracial'],
  ['other', 'Other'],
  ['prefer_not_to_say', 'Prefer not to say'],
];
const MEDIA: [string, string][] = [
  ['mostly_us_media', 'Mostly US media'],
  ['mostly_uk_media', 'Mostly UK media'],
  ['mixed_us_uk_media', 'Mixed US/UK media'],
  ['other_global_english_media', 'Other global English media'],
  ['prefer_not_to_say', 'Prefer not to say'],
];
const LANGUAGES_SPOKEN: [string, string][] = [
  ['english_only', 'English only'],
  ['english_plus', 'English + other language(s)'],
  ['prefer_not_to_say', 'Prefer not to say'],
];
const ENGLISH_ACQUISITION: [string, string][] = [
  ['from_birth', 'From birth (native English)'],
  ['before_5', 'Before age 5'],
  ['age_5_10', 'Age 5–10'],
  ['age_11_17', 'Age 11–17'],
  ['age_18_plus', 'Age 18 or older'],
  ['prefer_not_to_say', 'Prefer not to say'],
];
const YEARS_IN_REGION: [string, string][] = [
  ['lt_1', 'Less than 1 year'],
  ['1_5', '1–5 years'],
  ['6_10', '6–10 years'],
  ['11_20', '11–20 years'],
  ['gt_20', 'More than 20 years'],
  ['prefer_not_to_say', 'Prefer not to say'],
];

export function demographicsScreen(ctx: AppContext, onComplete: () => void): Screen {
  return (root) => {
    const form = h('form', { class: 'screen stack' }) as HTMLFormElement;

    // ---- Required ----
    const age = radioField('age', 'What is your age range?', AGE, revalidate);
    const gender = radioField('gender', 'What is your gender?', GENDER, revalidate);
    const region = textInput('region', 'e.g., Yorkshire, Texas, Glasgow, London…');
    region.addEventListener('input', revalidate);

    // Accent / dialect — required, multi-select.
    const accentUs = checkboxGroup('accent_us', ACCENT_US, revalidate);
    const accentUk = checkboxGroup('accent_uk', ACCENT_UK, revalidate);
    const accentOther = checkboxGroup('accent_other', ACCENT_OTHER, revalidate);
    const accentOtherText = textInput('accent_other_text', 'Other English accent (describe)');
    accentOtherText.addEventListener('input', revalidate);

    // ---- Optional (compact single-selects) ----
    const background = optionalSelect('background', BACKGROUND);
    const mediaExposure = optionalSelect('media_exposure', MEDIA);
    const englishAcq = optionalSelect('english_acquisition', ENGLISH_ACQUISITION);
    const yearsInRegion = optionalSelect('years_in_region', YEARS_IN_REGION);

    const langSpokenOtherText = textInput('languages_other', 'Which other language(s)?');
    const langSpokenOtherField = wrapHidden(langSpokenOtherText);
    const langSpoken = optionalSelect('languages_spoken', LANGUAGES_SPOKEN, () => {
      langSpokenOtherField.hidden = langSpoken.value !== 'english_plus';
    });

    const continueBtn = h('button', { type: 'submit', disabled: true }, 'Continue');

    function accentAnswered(): boolean {
      return (
        accentUs.value().length + accentUk.value().length + accentOther.value().length > 0 ||
        accentOtherText.value.trim().length > 0
      );
    }

    // Required: age, gender, region, accent. Optional fields never block.
    function revalidate(): void {
      continueBtn.disabled = !(
        !!age.value &&
        !!gender.value &&
        region.value.trim().length > 0 &&
        accentAnswered()
      );
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (continueBtn.disabled) return;
      const demographics: Demographics = {
        age_range: age.value,
        gender: gender.value,
        region: region.value.trim(),
        accent_dialect: [...accentUs.value(), ...accentUk.value(), ...accentOther.value()],
        accent_dialect_other: accentOtherText.value.trim(),
        background: background.value,
        languages_spoken_comfortably: langSpoken.value,
        languages_other: langSpoken.value === 'english_plus' ? langSpokenOtherText.value.trim() : '',
        media_exposure: mediaExposure.value,
        english_acquisition_age: englishAcq.value,
        years_in_current_region: yearsInRegion.value,
      };
      ctx.state.demographics = demographics;
      void ctx.uploader.enqueueJson(
        storagePath(ctx.state.prolificPid, 'demographics.json'),
        demographics
      );
      onComplete();
    });

    form.append(
      h('h2', {}, 'About You'),
      h(
        'p',
        { class: 'subtitle' },
        'A few quick questions about your background. This helps us document the ' +
          'diversity of speakers in our dataset.'
      ),
      age.field,
      gender.field,
      field('Which region or area did you grow up in?', region),

      sectionHeading('Your English accent / dialect', 'Select all that apply — this one is required.'),
      h(
        'div',
        { class: 'accent-cols' },
        h('div', { class: 'accent-col' }, subLabel('US English'), accentUs.el),
        h('div', { class: 'accent-col' }, subLabel('UK English'), accentUk.el)
      ),
      subLabel('Other / uncertain'),
      accentOther.el,
      h('div', { class: 'field' }, accentOtherText),

      // ---- Optional block ----
      h('hr', { class: 'section-rule' }),
      h(
        'p',
        { class: 'subtitle' },
        'The remaining questions are optional and used only for aggregate analysis.'
      ),
      field('Background / ethnicity', background.el),
      field('Languages you speak comfortably', langSpoken.el),
      langSpokenOtherField,
      field('At what age did you start learning English?', englishAcq.el),
      field('How long have you lived in your current country / region?', yearsInRegion.el),
      field('Which English-language media do you most often hear?', mediaExposure.el),

      h('div', {}, continueBtn)
    );

    root.append(form);
    revalidate();
  };
}

// ---- small form builders ----

function field(labelText: string, control: HTMLElement): HTMLElement {
  return h('div', { class: 'field' }, h('label', {}, labelText), control);
}

function sectionHeading(title: string, hint: string): HTMLElement {
  return h(
    'div',
    { class: 'field' },
    h('h3', { class: 'demo-section' }, title),
    hint ? h('p', { class: 'small muted' }, hint) : ''
  );
}

function subLabel(text: string): HTMLElement {
  return h('p', { class: 'small muted demo-sublabel' }, text);
}

function radioField(name: string, labelText: string, opts: string[], onChange: () => void) {
  const inputs: HTMLInputElement[] = [];
  const row = h('div', { class: 'radio-row' });
  for (const opt of opts) {
    const input = h('input', { type: 'radio', name, value: opt, on: { change: onChange } }) as HTMLInputElement;
    inputs.push(input);
    row.append(h('label', {}, input, document.createTextNode(opt)));
  }
  const fieldEl = h('div', { class: 'field' }, h('label', {}, labelText), row);
  return {
    field: fieldEl,
    get value(): string {
      return inputs.find((i) => i.checked)?.value ?? '';
    },
  };
}

/** Multi-select checkbox group. Returns the selected controlled-vocab values. */
function checkboxGroup(name: string, opts: [string, string][], onChange?: () => void) {
  const inputs: HTMLInputElement[] = [];
  const grid = h('div', { class: 'check-grid' });
  for (const [value, label] of opts) {
    const input = h('input', {
      type: 'checkbox',
      name,
      value,
      ...(onChange ? { on: { change: onChange } } : {}),
    }) as HTMLInputElement;
    inputs.push(input);
    grid.append(h('label', { class: 'check-opt' }, input, document.createTextNode(label)));
  }
  return {
    el: grid,
    value(): string[] {
      return inputs.filter((i) => i.checked).map((i) => i.value);
    },
  };
}

/** Optional single-select dropdown (controlled vocab); '' when left unanswered. */
function optionalSelect(name: string, opts: [string, string][], onChange?: () => void) {
  const sel = h('select', { name }) as HTMLSelectElement;
  sel.append(h('option', { value: '' }, 'Select… (optional)') as HTMLOptionElement);
  for (const [value, label] of opts) {
    sel.append(h('option', { value }, label) as HTMLOptionElement);
  }
  if (onChange) sel.addEventListener('change', onChange);
  return {
    el: sel,
    get value(): string {
      return sel.value;
    },
  };
}

function textInput(name: string, placeholder: string): HTMLInputElement {
  return h('input', { type: 'text', name, placeholder }) as HTMLInputElement;
}

function wrapHidden(control: HTMLElement): HTMLElement {
  return h('div', { class: 'field', hidden: true }, control);
}
