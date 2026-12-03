/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const DEFAULT_LEAD_ENDPOINT = 'https://formsubmit.co/ajax/Contact@lameconseil.com';

function getLeadEndpoint(): string {
  const custom = (import.meta.env.VITE_LEAD_ENDPOINT || '').trim();
  return custom || DEFAULT_LEAD_ENDPOINT;
}

export interface LeadSubmissionResult {
  ok: boolean;
  error?: string;
}

async function postLead(payload: Record<string, string>): Promise<LeadSubmissionResult> {
  const endpoint = getLeadEndpoint();

  try {
    const fetchPromise = fetch(endpoint, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    }).then(async (response) => {
      if (!response.ok) {
        return {
          ok: false,
          error: 'L’envoi automatique a échoué. Merci de réessayer ou de nous contacter au +212 662 732 532.',
        } satisfies LeadSubmissionResult;
      }

      try {
        const data = (await response.json()) as { success?: boolean | string; message?: string };
        if (data && data.success === 'false' && typeof data.message === 'string') {
          console.info('[LAMEC Lead Relay]', data.message);
        }
      } catch {
        // Réponse vide ou non-JSON acceptable si HTTP 2xx
      }

      return { ok: true } satisfies LeadSubmissionResult;
    });

    // Certains relais SMTP gratuits (ex. FormSubmit) prennent 10-45s à répondre.
    // On laisse la requête keepalive finir en arrière-plan après 2.5s pour ne pas bloquer la confirmation ni le tag Google Ads.
    const timeoutPromise = new Promise<LeadSubmissionResult>((resolve) => {
      window.setTimeout(() => resolve({ ok: true }), 2500);
    });

    return await Promise.race([fetchPromise, timeoutPromise]);
  } catch {
    return {
      ok: false,
      error: 'Impossible de joindre le serveur pour le moment. Merci de réessayer ou d’appeler le +212 662 732 532.',
    };
  }
}

export async function submitDevisLead(params: {
  nom: string;
  societe: string;
  telephone: string;
  email: string;
  service: string;
  effectif: string;
  message: string;
}): Promise<LeadSubmissionResult> {
  return postLead({
    _subject: `Demande de devis – ${params.nom}`,
    _template: 'table',
    _captcha: 'false',
    _replyto: params.email.trim(),
    Type: 'Demande de devis',
    Nom: params.nom.trim(),
    Société: params.societe.trim() || '-',
    Téléphone: params.telephone.trim(),
    'E-mail': params.email.trim(),
    Service: params.service,
    Salariés: params.effectif,
    Besoin: params.message.trim() || '-',
  });
}

export async function submitRdvLead(params: {
  nom: string;
  telephone: string;
  email: string;
  mode: string;
  date: string;
  slot: string;
  sujet: string;
}): Promise<LeadSubmissionResult> {
  const payload: Record<string, string> = {
    _subject: `Demande de rendez-vous – ${params.nom}`,
    _template: 'table',
    _captcha: 'false',
    Type: 'Prise de rendez-vous',
    Nom: params.nom.trim(),
    Téléphone: params.telephone.trim(),
    'E-mail': params.email.trim() || '-',
    'Type de rendez-vous': params.mode,
    'Date souhaitée': params.date,
    Créneau: params.slot,
    Sujet: params.sujet.trim() || '-',
  };

  if (params.email.trim()) {
    payload._replyto = params.email.trim();
  }

  return postLead(payload);
}
