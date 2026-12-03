/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// ▼▼ CONVERSION GOOGLE ADS – CONFIGURATION LAMEC ▼▼
// Remplacez ces valeurs par votre vrai Google Ads ID et vos 4 labels de conversion
// (ou définissez les variables VITE_GOOGLE_ADS_ID et VITE_ADS_LABEL_* dans .env / Vercel).
export const GOOGLE_ADS_CONFIG = {
  ADS_ID: (import.meta.env.VITE_GOOGLE_ADS_ID || 'AW-17899968763').trim(),
  GTM_ID: (import.meta.env.VITE_GTM_ID || '').trim(),
  LABELS: {
    // 1. "Devis soumis" (Submit lead form | One | Primary | Enhanced conversions ON)
    DEVIS: (import.meta.env.VITE_ADS_LABEL_DEVIS || 'wrWtCNXjt8QdEPuxr9dC').trim(),
    // 2. "RDV réservé" (Submit lead form | One | Primary | Enhanced conversions ON)
    RDV: (import.meta.env.VITE_ADS_LABEL_RDV || 'izUPCNLjt8QdEPuxr9dC').trim(),
    // 3. "Clic téléphone" (Calls | One | Secondary)
    CALL: (import.meta.env.VITE_ADS_LABEL_CALL || '78r2COaNucQdEPuxr9dC').trim(),
    // 4. "Devis simulateur" (Other | One | Secondary)
    SIM: (import.meta.env.VITE_ADS_LABEL_SIM || 'yOjQCNjjt8QdEPuxr9dC').trim(),
  },
} as const;
// ▲▲ FIN CONFIGURATION GOOGLE ADS ▲▲

declare global {
  interface Window {
    dataLayer: Array<Record<string, unknown> | unknown[] | IArguments>;
    gtag?: (...args: unknown[]) => void;
    __lamecTrackingInit?: boolean;
  }
}

let simulatorUsedTracked = false;
let devisViewedTracked = false;

function ensureGtag(): (...args: unknown[]) => void {
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer.push(arguments);
    };
  }
  return window.gtag;
}

/**
 * Initialise le suivi Google Ads / GTM côté client (sans impact visuel).
 * Supporte à la fois le tag gtag.js dans index.html et les variables VITE_*.
 */
export function initGoogleAdsTracking(): void {
  if (typeof window === 'undefined' || window.__lamecTrackingInit) return;
  window.__lamecTrackingInit = true;

  const gtag = ensureGtag();
  const { ADS_ID, GTM_ID } = GOOGLE_ADS_CONFIG;

  // Si un ID différent de celui d'index.html est fourni via VITE_GOOGLE_ADS_ID, charger et configurer dynamiquement gtag.js
  if (ADS_ID) {
    const existingScript = document.querySelector(`script[src*="googletagmanager.com/gtag/js?id=${ADS_ID}"]`);
    if (!existingScript) {
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ADS_ID)}`;
      document.head.appendChild(script);
      gtag('js', new Date());
      gtag('config', ADS_ID, { allow_enhanced_conversions: true });
    }
  }

  // Support optionnel Google Tag Manager si VITE_GTM_ID est renseigné
  if (GTM_ID && !document.querySelector(`script[src*="googletagmanager.com/gtm.js?id=${GTM_ID}"]`)) {
    window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
    const gtmScript = document.createElement('script');
    gtmScript.async = true;
    gtmScript.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`;
    document.head.appendChild(gtmScript);
  }
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

/**
 * Normalise un numéro marocain ou international au format E.164 pour Enhanced Conversions.
 */
export function normalizePhoneE164(raw: string): string | undefined {
  const cleaned = raw.replace(/[^\d+]/g, '');
  if (!cleaned) return undefined;

  if (cleaned.startsWith('+')) {
    return cleaned.length >= 9 ? cleaned : undefined;
  }
  if (cleaned.startsWith('00')) {
    const intl = `+${cleaned.slice(2)}`;
    return intl.length >= 9 ? intl : undefined;
  }
  if (cleaned.startsWith('0') && cleaned.length === 10) {
    return `+212${cleaned.slice(1)}`;
  }
  if (cleaned.startsWith('212') && cleaned.length >= 11) {
    return `+${cleaned}`;
  }
  return cleaned.length >= 9 ? `+${cleaned}` : undefined;
}

function fireConversionWithLog(labelName: string, sendTo: string): void {
  const gtag = ensureGtag();
  console.info(`[LAMEC Ads] Triggering "${labelName}" -> ${sendTo}`);

  gtag('event', 'conversion', {
    send_to: sendTo,
    event_timeout: 2000,
    event_callback: () => {
      console.info(`[LAMEC Ads] Confirmed by gtag.js: "${labelName}" (${sendTo})`);
    },
  });
}

/**
 * ▼▼ CONVERSION GOOGLE ADS – DEVIS SOUMIS ▼▼
 */
export function trackDevisConversion(params: {
  email: string;
  phone: string;
  fullName?: string;
  service?: string;
}): void {
  const gtag = ensureGtag();
  const normalizedEmail = params.email.trim().toLowerCase();
  const e164Phone = normalizePhoneE164(params.phone);

  if (!isValidEmail(normalizedEmail)) return;

  const userData: Record<string, string> = {
    email: normalizedEmail,
  };
  if (e164Phone) {
    userData.phone_number = e164Phone;
  }

  // Enhanced Conversions (Google Ads)
  gtag('set', 'user_data', userData);

  // Gold upgrade dataLayer (GTM Route A)
  window.dataLayer.push({
    event: 'lead_form_success',
    form_name: 'devis',
    service: params.service || '',
    user_data: userData,
  });

  // Conversion Google Ads directe (gtag.js)
  fireConversionWithLog(
    'Devis soumis',
    `${GOOGLE_ADS_CONFIG.ADS_ID}/${GOOGLE_ADS_CONFIG.LABELS.DEVIS}`
  );
}

/**
 * ▼▼ CONVERSION GOOGLE ADS – RDV RÉSERVÉ ▼▼
 */
export function trackRdvConversion(params: {
  email?: string;
  phone: string;
  fullName?: string;
  mode?: string;
  date?: string;
  slot?: string;
}): void {
  const gtag = ensureGtag();
  const trimmedEmail = (params.email || '').trim().toLowerCase();
  const hasValidEmail = trimmedEmail ? isValidEmail(trimmedEmail) : false;
  const e164Phone = normalizePhoneE164(params.phone);

  // Si un e-mail a été saisi mais est invalide, ne pas déclencher la conversion
  if (trimmedEmail && !hasValidEmail) return;

  const userData: Record<string, string> = {};
  if (hasValidEmail) userData.email = trimmedEmail;
  if (e164Phone) userData.phone_number = e164Phone;

  if (Object.keys(userData).length > 0) {
    // Enhanced Conversions (Google Ads)
    gtag('set', 'user_data', userData);
  }

  // Gold upgrade dataLayer (GTM Route A)
  window.dataLayer.push({
    event: 'lead_form_success',
    form_name: 'rdv',
    rdv_mode: params.mode || '',
    rdv_date: params.date || '',
    rdv_slot: params.slot || '',
    ...(Object.keys(userData).length > 0 ? { user_data: userData } : {}),
  });

  // Conversion Google Ads directe (gtag.js)
  fireConversionWithLog(
    'RDV réservé',
    `${GOOGLE_ADS_CONFIG.ADS_ID}/${GOOGLE_ADS_CONFIG.LABELS.RDV}`
  );
}

/**
 * ▼▼ CONVERSION GOOGLE ADS – CLIC TÉLÉPHONE ▼▼
 */
export function trackPhoneClick(href: string): void {
  window.dataLayer.push({
    event: 'phone_click',
    link_url: href,
  });

  fireConversionWithLog(
    'Clic téléphone',
    `${GOOGLE_ADS_CONFIG.ADS_ID}/${GOOGLE_ADS_CONFIG.LABELS.CALL}`
  );
}

/**
 * ▼▼ CONVERSION GOOGLE ADS – DEVIS SIMULATEUR CTA ▼▼
 */
export function trackSimulatorCtaClick(meta?: { status?: string; ca?: number }): void {
  window.dataLayer.push({
    event: 'simulator_cta_click',
    ...(meta || {}),
  });

  fireConversionWithLog(
    'Devis simulateur',
    `${GOOGLE_ADS_CONFIG.ADS_ID}/${GOOGLE_ADS_CONFIG.LABELS.SIM}`
  );
}

/**
 * Segment d'audience (Block 5) : "Simulator users" (1 fois par session)
 */
export function trackSimulatorUsed(): void {
  if (simulatorUsedTracked) return;
  simulatorUsedTracked = true;
  const gtag = ensureGtag();
  window.dataLayer.push({ event: 'simulator_used' });
  gtag('event', 'simulator_used');
}

/**
 * Segment d'audience (Block 5) : "Devis section visitors" (1 fois par session)
 */
export function trackDevisSectionViewed(): void {
  if (devisViewedTracked) return;
  devisViewedTracked = true;
  const gtag = ensureGtag();
  window.dataLayer.push({ event: 'devis_section_viewed' });
  gtag('event', 'devis_section_viewed');
}
