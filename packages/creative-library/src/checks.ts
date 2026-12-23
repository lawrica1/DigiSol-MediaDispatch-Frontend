import { strings, type DesignDocument, type OverlayNode } from './document.js';
import type { CheckStatus, Master } from './types.js';

/**
 * Brand Check, data level. Rules and wording follow the Phase 4 brand check (usage4.py) and the Phase 0 decisions:
 * placeholder photos never publish, empty data fields (VERIFY items) block, consent is needed for people shown,
 * expired usage rights block, AI media is labelled and carries content credentials.
 * Render-level rules (contrast, size, safe zone, Signal Arc, overflow) come from the in-page audit (`renderChecks`).
 */

export const AVOID = [
  'cutting-edge',
  'cutting edge',
  'world-class',
  'world class',
  'synergy',
  'revolutionary',
  'cheap',
  'guaranteed 100',
  'replace your staff',
  'révolutionnaire',
  'pas cher',
  'de classe mondiale',
  'garanti à 100',
];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/u;
const FIELD = /\[[^\]]+\]/g;

export interface Check {
  rule: string;
  status: CheckStatus;
  detail: { en: string; fr: string };
  /** blocking or failing items stop export for publishing */
  blocks: boolean;
}

export interface PhotoFacts {
  id: string;
  isPlaceholder: boolean;
  aiGenerated: boolean;
  scanStatus: string;
  /** rights.consent: true when a consent record for every person shown is on file, or no person is shown */
  consent: boolean | null;
  rightsExpireAt: Date | null;
  deleted: boolean;
}

export interface CheckContext {
  photos: Map<string, PhotoFacts>;
  bannedWords: string[];
  now: Date;
  /** client (Ad Studio) designs: a logo is set in the workspace's default brand kit */
  clientLogo?: boolean;
}

function item(rule: string, status: CheckStatus, en: string, fr: string): Check {
  return { rule, status, detail: { en, fr }, blocks: status === 'blocking' || status === 'fail' };
}

export function lexiconHits(texts: string[], banned: string[] = []): string[] {
  const hits: string[] = [];
  for (const s of texts) {
    const low = s.toLowerCase();
    for (const w of [...AVOID, ...banned.map((b) => b.toLowerCase()).filter(Boolean)])
      if (low.includes(w)) hits.push(w);
    if (/\bDigisol\b/.test(s) || /\bdigiSol\b/.test(s)) hits.push('DigiSol spelling');
    if (EMOJI.test(s)) hits.push('emoji');
  }
  return [...new Set(hits)];
}

export function dataFields(texts: string[]): string[] {
  return [...new Set(texts.flatMap((s) => s.match(FIELD) ?? []))].sort();
}

function overlayTexts(doc: DesignDocument): string[] {
  return Object.values(doc.overlay)
    .flat()
    .filter((n): n is Extract<OverlayNode, { kind: 'note' }> => n.kind === 'note')
    .map((n) => n.text);
}

/** `rendered` is the master after applyDocument(); checks run on the language being exported. */
export function dataChecks(rendered: Master, doc: DesignDocument, ctx: CheckContext): Check[] {
  const c = rendered.content[doc.lang] ?? rendered.content.en;
  const texts = [...strings(c).map((x) => x.text), ...overlayTexts(doc)];
  const out: Check[] = [];

  const lx = lexiconHits(texts, ctx.bannedWords);
  out.push(
    lx.length
      ? item('lexicon', 'fail', `Words to avoid: ${lx.join(', ')}`, `Mots à éviter : ${lx.join(', ')}`)
      : item(
          'lexicon',
          'pass',
          'No avoid-list or banned words, no emoji, “DigiSol” spelled correctly',
          'Aucun mot à éviter ou interdit, aucun émoji, « DigiSol » bien écrit',
        ),
  );

  const df = dataFields(texts);
  out.push(
    df.length
      ? item(
          'verify_block',
          'blocking',
          `Fill these campaign fields before export: ${df.join(', ')}`,
          `Remplissez ces champs avant l’export : ${df.join(', ')}`,
        )
      : item('verify_block', 'pass', 'Every data field is filled', 'Tous les champs sont remplis'),
  );

  const photoSlots = rendered.slots.filter((s) => s.type === 'photo');
  const placed = photoSlots.map((s) => ({
    slot: s.key,
    facts: doc.photos[s.key] ? ctx.photos.get(doc.photos[s.key]!) : undefined,
  }));
  const missing = placed.filter((p) => !p.facts || p.facts.deleted || p.facts.isPlaceholder);
  out.push(
    !photoSlots.length
      ? item(
          'placeholder_block',
          'not applicable',
          'No photo in this template',
          'Pas de photo dans ce modèle',
        )
      : missing.length
        ? item(
            'placeholder_block',
            'blocking',
            'Photo placeholder: replace it with a real photo from the Media Library',
            'Photo provisoire : remplacez-la par une vraie photo de la médiathèque',
          )
        : item('placeholder_block', 'pass', 'Real photo placed', 'Vraie photo en place'),
  );

  const real = placed
    .filter((p) => p.facts && !p.facts.isPlaceholder && !p.facts.deleted)
    .map((p) => p.facts!);
  const unscanned = real.filter((f) => f.scanStatus !== 'clean');
  if (unscanned.length)
    out.push(
      item(
        'virus_scan',
        'blocking',
        'A photo has not passed the virus scan yet',
        'Une photo n’a pas encore passé l’analyse antivirus',
      ),
    );
  const noConsent = real.filter((f) => f.consent !== true);
  out.push(
    !photoSlots.length
      ? item('consent', 'not applicable', 'No people shown', 'Aucune personne montrée')
      : !real.length
        ? item(
            'consent',
            'blocking',
            'Consent record needed for every person shown when the real photo is added',
            'Consentement requis pour chaque personne montrée lorsque la vraie photo est ajoutée',
          )
        : noConsent.length
          ? item(
              'consent',
              'blocking',
              'Record consent for the people in this photo (Media Library › Usage Rights)',
              'Enregistrez le consentement des personnes sur cette photo (Médiathèque › Droits d’usage)',
            )
          : item('consent', 'pass', 'Consent on file', 'Consentement enregistré'),
  );

  const expired = real.filter((f) => f.rightsExpireAt && f.rightsExpireAt.getTime() <= ctx.now.getTime());
  out.push(
    expired.length
      ? item(
          'rights',
          'blocking',
          'Usage rights for a photo have expired',
          'Les droits d’usage d’une photo ont expiré',
        )
      : item('rights', 'pass', 'Usage rights valid', 'Droits d’usage valides'),
  );

  const ai = real.some((f) => f.aiGenerated);
  out.push(
    ai
      ? item(
          'ai_label',
          'pass',
          'AI-generated image: export adds the AI label and content credentials (C2PA)',
          'Image générée par IA : l’export ajoute la mention IA et les identifiants de contenu (C2PA)',
        )
      : item(
          'ai_label',
          'not applicable',
          'No AI-generated media in this design',
          'Aucun média généré par IA dans ce design',
        ),
  );

  out.push(
    rendered.kit
      ? ctx.clientLogo
        ? item(
            'logo_source',
            'pass',
            'Client logo from the client brand kit',
            'Logo du client depuis sa charte',
          )
        : item(
            'logo_source',
            'blocking',
            'Add the client logo to the workspace brand kit (Brand Kits › Logos)',
            'Ajoutez le logo du client à la charte de l’espace (Chartes › Logos)',
          )
      : item(
          'logo_source',
          'pass',
          'Approved vector logo (DigiSol Group v1.0, CVO 8 Dec 2026)',
          'Logo vectoriel approuvé (DigiSol Group v1.0, CVO 8 déc. 2026)',
        ),
  );
  return out;
}

/** Result of the in-page audit (assets/brand-audit.js) for one rendered frame. */
export interface AuditResult {
  texts: number;
  contrast_fail: number;
  size_fail: number;
  arc_fail: number;
  safe_fail: number;
  overflow_fail: number;
  min_ratio: number;
  issues: string[];
}

export function renderChecks(frames: AuditResult[]): Check[] {
  const sum = (k: keyof AuditResult) => frames.reduce((s, f) => s + (f[k] as number), 0);
  const min = frames.filter((f) => f.texts).reduce((m, f) => Math.min(m, f.min_ratio), 99);
  const issues = frames.flatMap((f) => f.issues).slice(0, 6);
  const tail = issues.length ? `: ${issues.join('; ')}` : '';
  return [
    sum('contrast_fail')
      ? item(
          'contrast_aa',
          'fail',
          `Text below WCAG AA contrast${tail}`,
          `Texte sous le contraste WCAG AA${tail}`,
        )
      : item(
          'contrast_aa',
          'pass',
          `Lowest contrast ${min === 99 ? 'n/a' : `${min.toFixed(2)}:1`}`,
          `Contraste le plus faible ${min === 99 ? 'n/a' : `${min.toFixed(2)}:1`}`,
        ),
    sum('size_fail')
      ? item(
          'min_size',
          'fail',
          `Text smaller than the format minimum${tail}`,
          `Texte plus petit que le minimum du format${tail}`,
        )
      : item(
          'min_size',
          'pass',
          'Text sizes meet the format minimum',
          'Tailles de texte conformes au format',
        ),
    sum('safe_fail')
      ? item('safe_zone', 'fail', `Outside the safe zone${tail}`, `Hors de la zone de sécurité${tail}`)
      : item(
          'safe_zone',
          'pass',
          'Text, logo and CTA inside the safe zone',
          'Texte, logo et CTA dans la zone de sécurité',
        ),
    sum('arc_fail')
      ? item('signal_arc', 'fail', `Text behind the Signal Arc${tail}`, `Texte derrière l’arc Signal${tail}`)
      : item('signal_arc', 'pass', 'Signal Arc clear of text', 'Arc Signal sans texte dessous'),
    sum('overflow_fail')
      ? item(
          'overflow',
          'fail',
          `Text overflows or collides${tail}`,
          `Texte qui déborde ou se chevauche${tail}`,
        )
      : item('overflow', 'pass', 'No overflow or collisions', 'Aucun débordement ni chevauchement'),
  ];
}

export function blocked(checks: Check[]): boolean {
  return checks.some((c) => c.blocks);
}
