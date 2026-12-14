// BLEEP — Participant Information, Consent & Speaker Release. Participant-facing
// terms shown on the consent screen. This is the rendered counterpart of
// ../BLEEP_Speaker_Participation_Agreement_v3.0.md; the two must be kept in sync.
//
// AGREEMENT_VERSION is logged per participant alongside the consent timestamp and
// the per-item checkbox responses (CONSENT_ITEMS) so that, if the rights grant is
// ever challenged, there is a record of exactly which version and which individual
// consents each participant accepted. Bump it here AND in the source .md (version
// field + date) whenever the terms change.

export const AGREEMENT_VERSION = '3.0';
export const AGREEMENT_DATE = '22 June 2026';

/** Document-level label logged with the consent record. The granular consents are
 *  logged separately as the per-item checkbox responses (see CONSENT_ITEMS). */
export const AGREEMENT_STATEMENT =
  `BLEEP — Participant Information, Consent & Speaker Release v${AGREEMENT_VERSION} (${AGREEMENT_DATE}).`;

/** A block of rendered agreement content. `text`/`items` support **bold** runs. */
export type AgreementBlock =
  | { t: 'h'; text: string } // section heading
  | { t: 'p'; text: string } // paragraph
  | { t: 'ul'; items: string[] } // bullet list
  | { t: 'ol'; items: string[] } // numbered list
  | { t: 'warn'; text: string }; // emphasised warning box

/** A single consent item the participant ticks. v3.0 requires items 1–7; the
 *  final item (voice cloning) is OPTIONAL and does not gate participation. Each
 *  checkbox response is logged verbatim as the record of consent. */
export interface ConsentItem {
  id: string;
  text: string;
  required: boolean;
}

export const CONSENT_ITEMS: ConsentItem[] = [
  {
    id: 'age_read_understood',
    required: true,
    text:
      `I am 18 years of age or older, and I have read and understood this document ` +
      `(v${AGREEMENT_VERSION}, ${AGREEMENT_DATE}).`,
  },
  {
    id: 'profanity_willing',
    required: true,
    text:
      'I understand the recordings involve profane and offensive language and I am willing to ' +
      'produce such language. I understand I may skip any word, stop at any time, or withdraw my data.',
  },
  {
    id: 'biometric_consent',
    required: true,
    text:
      'I give my explicit consent to the processing of my voice recordings as biometric data under ' +
      'UK GDPR Article 9(2)(a), including transfer to the researcher in India and to approved Data ' +
      'Use Agreement recipients under the contractual safeguards described above.',
  },
  {
    id: 'licence_grant',
    required: true,
    text: 'I grant the perpetual, worldwide, non-exclusive licence described under "Rights You Are Granting."',
  },
  {
    id: 'commercial_no_compensation',
    required: true,
    text:
      'I understand the dataset may be commercially licensed (excluding any synthetic derivatives of ' +
      'my voice) and that I will not receive additional compensation.',
  },
  {
    id: 'reidentification_risk',
    required: true,
    text: 'I understand the re-identification risk inherent in voice data and accept it.',
  },
  {
    id: 'demographics_disclosure',
    required: true,
    text:
      'I consent to the demographic information I provide (such as age range, gender, accent, and ' +
      'region) being collected, stored alongside my recordings, and disclosed — together with my ' +
      'recordings — to approved researchers and potential reviewers evaluating the dataset.',
  },
  {
    id: 'voice_clone_optional',
    required: false,
    text:
      'I additionally consent to my voice being used as a reference for synthetic speech generation ' +
      'for research purposes only, with synthetic outputs clearly labelled and excluded from ' +
      'commercial licensing.',
  },
];

/**
 * The full v3.0 agreement as renderable blocks (everything except the consent
 * checklist, which is rendered as interactive checkboxes from CONSENT_ITEMS).
 * `email` is injected so the single source of truth for the contact address stays
 * in env/config (see ENV.contactEmail).
 */
export function agreementBlocks(email: string): AgreementBlock[] {
  return [
    { t: 'p', text: '**BLEEP — Participant Information, Consent & Speaker Release**' },
    {
      t: 'p',
      text:
        `**Version ${AGREEMENT_VERSION} · ${AGREEMENT_DATE}.** Researcher / Data Controller: ` +
        `Ritin Raveendran Kasthuri (based in India). Contact: ${email} (subject "BLEEP question") — ` +
        'you are welcome to ask anything before deciding to participate.',
    },

    { t: 'h', text: 'What This Study Is About' },
    {
      t: 'p',
      text:
        'You are being invited to contribute voice recordings to **BLEEP**, a research dataset for ' +
        'detecting profanity in broadcast audio. The dataset will be used to train and evaluate speech ' +
        'technology that identifies swear words in TV, radio, and streaming content.',
    },
    {
      t: 'p',
      text:
        'Your recordings will become part of a research dataset distributed to approved researchers ' +
        'under a Data Use Agreement and, potentially, licensed to companies developing broadcast ' +
        'compliance technology (see "Commercial licensing" below). Please read this document carefully ' +
        'before deciding whether to participate.',
    },

    { t: 'h', text: 'What You Will Be Asked To Do' },
    { t: 'p', text: 'The session lasts approximately **8–10 minutes**:' },
    {
      t: 'ol',
      items: [
        '**Microphone check** (~1 minute). A short test recording to verify your audio quality.',
        '**Word recording** (~6–8 minutes). You will see prompts on screen one at a time and read ' +
          'each one aloud, first in a neutral voice and then in a more expressive, broadcast-style ' +
          'voice. Prompts appear in a randomised order, split into short blocks with brief breaks.',
        '**Short questionnaire** (~1 minute). Your accent, region of upbringing, first language, age ' +
          'range, and gender. This is recorded as metadata alongside your voice recordings.',
      ],
    },

    {
      t: 'warn',
      text: 'This study involves reading profane and offensive language aloud.',
    },
    {
      t: 'p',
      text:
        'The words include strong swear words (e.g. "fuck," "shit," "cunt") and milder offensive ' +
        'language. You will also record non-offensive words that sound similar to profanity (e.g. ' +
        '"duck," "ship," "beach"), included to help the technology distinguish profanity from ' +
        'similar-sounding clean words. In the second round you will be asked to say words with natural ' +
        'expression, as they might occur in a TV or film scene — never shouted or directed at anyone.',
    },
    {
      t: 'p',
      text:
        '**If you are uncomfortable producing profane language, please do not participate.** There is ' +
        'no penalty for declining.',
    },

    { t: 'h', text: 'Your Rights During the Session' },
    {
      t: 'ul',
      items: [
        '**You may skip any word.** Press "Skip" to move to the next prompt. Skipped items do not ' +
          'affect your payment.',
        '**You may stop at any time.** Press "Finish" to end early and receive your completion code. ' +
          'As long as you have completed the microphone check and made a genuine attempt at the ' +
          'recording task, you will receive full payment regardless of how many words you completed.',
        '**You may withdraw after the session.** Email ' +
          email +
          ' with subject "BLEEP withdrawal — [your Prolific ID]" at any time up to public release; all ' +
          'your recordings, metadata, and derived data will be permanently deleted within 30 days. ' +
          'After public release, withdrawal is handled through the erasure mechanism under "Your Data ' +
          'Protection Rights" below.',
      ],
    },

    { t: 'h', text: 'What Happens To Your Recordings' },
    {
      t: 'p',
      text:
        '**Research dataset.** Your recordings will be included in the BLEEP dataset, distributed to ' +
        'approved researchers and institutions under a Data Use Agreement (DUA), and described in ' +
        'academic publications. The public release will be under a **research-only, non-commercial ' +
        'licence with gated access**.',
    },
    {
      t: 'p',
      text:
        '**Demographic information.** The accent, region of upbringing, first language, age range, and ' +
        'gender you provide are stored as metadata alongside your recordings and form part of the ' +
        'dataset. This information — together with your recordings — will be shared with approved ' +
        'researchers and DUA recipients, and may be disclosed to potential reviewers evaluating the ' +
        'dataset (for example, peer reviewers of academic publications or prospective licensees ' +
        'assessing the data), under the same confidentiality and use restrictions. It is never ' +
        'published with your name or Prolific ID attached.',
    },
    {
      t: 'p',
      text:
        '**Computational processing.** Your recordings will be processed by automated tools: forced ' +
        'alignment software to generate timestamps, speech quality analysis tools, speech recognition ' +
        'software for transcription verification, and speaker embedding models to verify recording ' +
        'consistency.',
    },
    {
      t: 'p',
      text:
        '**Voice cloning for data augmentation (OPTIONAL — separate consent below).** If, and only if, ' +
        'you opt in, your voice will be used as a reference for synthetic speech generation. Text-to-' +
        'speech systems will generate additional synthetic recordings approximating your voice ' +
        'characteristics, clearly labelled as synthetic and included in the research training ' +
        'supplement only. **Synthetic recordings derived from your voice will never be included in any ' +
        'commercial licence.** If you do not opt in, your participation and payment are entirely ' +
        'unaffected.',
    },
    {
      t: 'p',
      text:
        '**Commercial licensing.** The researcher retains the right to separately license the dataset ' +
        '— including your original recordings, but excluding any voice-cloned or synthetic derivatives ' +
        '— to commercial entities for a fee. Commercial licensees will be bound by contractual use ' +
        'restrictions that prohibit speaker re-identification, voice cloning, surveillance, and ' +
        'harassment. You will not receive additional compensation beyond the session payment if the ' +
        'dataset is commercially licensed. This dual model (non-commercial public release; separate ' +
        'commercial licences administered by the researcher) will be disclosed in the dataset ' +
        'documentation.',
    },

    { t: 'h', text: 'Rights You Are Granting' },
    { t: 'p', text: 'By participating, you grant the researcher, Ritin Raveendran Kasthuri:' },
    {
      t: 'p',
      text:
        'A perpetual, worldwide, **non-exclusive** licence to use, copy, modify, process, distribute, ' +
        'sublicense, and commercially license your recordings and any data derived from them, for any ' +
        'lawful purpose related to speech technology research, development, evaluation, or deployment — ' +
        'including commercial licensing to third parties, subject to the exclusions and restrictions in ' +
        'this document.',
    },
    {
      t: 'p',
      text:
        '**Non-exclusive** means you keep all rights to your own voice and recordings; you are not ' +
        'giving up the ability to make or license your own recordings elsewhere.',
    },
    {
      t: 'p',
      text:
        '**The licence and your consent are different things.** The copyright/usage licence above ' +
        'governs the recordings as creative/usage material. Your *data protection consent* (below) ' +
        'governs the processing of your voice as personal data, and that consent is always withdrawable. ' +
        'If you withdraw consent, the researcher will stop processing and delete your personal data as ' +
        'described under "Erasure" — withdrawal does not affect the lawfulness of processing that ' +
        'happened before it.',
    },
    {
      t: 'p',
      text:
        '**Moral rights.** To the extent permitted by applicable law (including the UK Copyright, ' +
        'Designs and Patents Act 1988), you agree not to assert moral rights over your recordings in a ' +
        'way that would prevent the uses described in this agreement.',
    },

    { t: 'h', text: 'Your Data Protection Rights' },
    {
      t: 'p',
      text:
        'Your voice recordings are **biometric data** — data that can potentially be used to identify you.',
    },
    {
      t: 'p',
      text:
        '**Who is processing your data, and where.** The data controller is Ritin Raveendran Kasthuri, ' +
        'based in **India**. UK participants’ data is therefore transferred outside the UK. India is ' +
        'not covered by a UK adequacy decision, so transfers are safeguarded contractually: the ' +
        'researcher processes UK participants’ data under terms equivalent to the UK International ' +
        'Data Transfer Agreement (IDTA), and every Data Use Agreement recipient — wherever located — is ' +
        'bound to equivalent safeguards before receiving any data. UK participants are protected by the ' +
        'UK GDPR and the Data Protection Act 2018; the researcher applies the same protections to all ' +
        'participants regardless of location.',
    },
    {
      t: 'p',
      text:
        '**Lawful basis.** The lawful basis for processing your biometric data is your **explicit ' +
        'consent** under UK GDPR Article 9(2)(a), given via the consent checkboxes below.',
    },
    {
      t: 'p',
      text:
        '**What identifies you in our systems.** Recordings are stored under a random speaker code. The ' +
        'mapping between speaker codes and Prolific IDs is kept in a separate, encrypted file accessible ' +
        'only to the researcher, used solely for payment administration and withdrawal requests. ' +
        'Prolific IDs are never included in the distributed dataset.',
    },
    { t: 'p', text: '**Your rights:**' },
    {
      t: 'ul',
      items: [
        '**Access** (Art. 15): request a copy of all personal data held about you.',
        '**Erasure** (Art. 17): request deletion of your recordings and all associated personal data — ' +
          '**including speaker embeddings, voice-clone reference models, and any synthetic recordings ' +
          'derived from your voice**. The researcher will (a) delete from all copies under direct ' +
          'control within 30 days, and (b) notify all DUA recipients, who are contractually required to ' +
          'delete within 30 days. Completion will be confirmed to you in writing.',
        '**Withdraw consent** (Art. 7(3)): at any time, without affecting the lawfulness of prior ' +
          'processing.',
        '**Complaint**: UK participants may complain to the Information Commissioner’s Office ' +
          '(ico.org.uk). Participants elsewhere may complain to their local data protection authority, ' +
          'or raise the matter directly with the researcher, who will respond within 30 days.',
      ],
    },
    {
      t: 'p',
      text:
        '**Limitations on erasure.** Once recordings have been distributed, the researcher relies on ' +
        'contractual obligations to enforce deletion by recipients. The researcher cannot technically ' +
        'guarantee every distributed copy is deleted, although failure to delete is a breach of the DUA.',
    },
    {
      t: 'p',
      text:
        '**Re-identification risk.** Voice recordings are inherently identifiable. Even without your ' +
        'name attached, someone who knows your voice could recognise you. Full de-identification of ' +
        'voice data is not technically possible. By participating, you acknowledge this risk.',
    },
    {
      t: 'p',
      text:
        '**Storage and security.** Recordings and metadata are stored on encrypted, access-controlled ' +
        'storage. Access is limited to the researcher and approved DUA recipients.',
    },
    {
      t: 'p',
      text:
        '**Retention.** Recordings are retained for the lifetime of the dataset, with a documented ' +
        'retention review every **3 years** to confirm continued necessity, unless you exercise your ' +
        'right to erasure sooner.',
    },

    { t: 'h', text: 'Payment' },
    {
      t: 'p',
      text:
        'You will be paid the amount shown on the Prolific study listing. The rate is based on an ' +
        'estimated session duration of 8–10 minutes and meets or exceeds Prolific’s recommended ' +
        'minimum hourly rate.',
    },
    {
      t: 'p',
      text:
        'Payment is **not** contingent on completing all recordings. Stopping early (after the ' +
        'microphone check) or skipping words does not affect your payment. Submissions showing no ' +
        'good-faith attempt — for example, recording little or nothing after the microphone check — may ' +
        'be returned on Prolific as incomplete.',
    },

    { t: 'h', text: 'Risks' },
    {
      t: 'ul',
      items: [
        '**Emotional discomfort.** You will produce profane and offensive language repeatedly. You may ' +
          'skip any word or stop at any time.',
        '**Re-identification.** Your voice is inherently identifiable. Distribution is controlled-access ' +
          'with contractual prohibitions on re-identification, but the risk cannot be fully eliminated.',
        '**Commercial use.** Your original recordings may be licensed to commercial entities as ' +
          'described above, with no additional compensation to you.',
      ],
    },

    { t: 'h', text: 'Consent — please confirm each item below' },
    {
      t: 'p',
      text:
        'Items 1–7 are required to participate. Item 8 is optional and does not affect your ' +
        'participation or payment. Your responses are logged with a timestamp as the record of your ' +
        'consent.',
    },
  ];
}
