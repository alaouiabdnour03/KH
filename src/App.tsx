/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import khalidAvatar from './assets/images/khalid_portrait.jpg';
import {
  initGoogleAdsTracking,
  isValidEmail,
  trackDevisConversion,
  trackDevisSectionViewed,
  trackPhoneClick,
  trackRdvConversion,
  trackSimulatorCtaClick,
  trackSimulatorUsed,
} from './tracking/googleAds';
import { submitDevisLead, submitRdvLead } from './services/leadSubmission';

// Format number in Moroccan Dirhams
const formatDH = (n: number) => {
  return Math.round(n).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ') + ' DH';
};

// Moroccan progressive IR calculation scale
function calculateIR(benefice: number) {
  const brackets = [
    [40000, 0],
    [60000, 0.1],
    [80000, 0.2],
    [100000, 0.3],
    [180000, 0.34],
    [Infinity, 0.37],
  ];
  let total = 0;
  let prev = 0;
  for (let i = 0; i < brackets.length; i++) {
    if (benefice > prev) {
      total += (Math.min(benefice, brackets[i][0]) - prev) * brackets[i][1];
      prev = brackets[i][0];
    }
  }
  return total;
}

export default function App() {
  // Navigation scroll state & mobile menu state
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Accordion state in "Le cabinet"
  const [openCabinetIndex, setOpenCabinetIndex] = useState<number | null>(0);

  // Simulator state
  const [status, setStatus] = useState<'is' | 'ir' | 'ae'>('is');
  const [activity, setActivity] = useState<number>(0.005);
  const [ca, setCa] = useState<number>(1500000);
  const [ch, setCh] = useState<number>(1100000);
  const [sal, setSal] = useState<string>('2');
  const [pc, setPc] = useState<number>(30);

  // Devis form state
  const [devisNom, setDevisNom] = useState('');
  const [devisSoc, setDevisSoc] = useState('');
  const [devisTel, setDevisTel] = useState('');
  const [devisMail, setDevisMail] = useState('');
  const [devisSrv, setDevisSrv] = useState('Comptabilité & reporting');
  const [devisEff, setDevisEff] = useState('1-5');
  const [devisMsg, setDevisMsg] = useState('');
  const [devisSubmitting, setDevisSubmitting] = useState(false);
  const [devisSubmitted, setDevisSubmitted] = useState(false);
  const [devisError, setDevisError] = useState<string | null>(null);

  // RDV form state
  const [rdvNom, setRdvNom] = useState('');
  const [rdvTel, setRdvTel] = useState('');
  const [rdvMail, setRdvMail] = useState('');
  const [rdvMode, setRdvMode] = useState('Appel téléphonique');
  const [rdvDate, setRdvDate] = useState('');
  const [rdvSlot, setRdvSlot] = useState('');
  const [rdvMsg, setRdvMsg] = useState('');
  const [rdvSubmitting, setRdvSubmitting] = useState(false);
  const [rdvSubmitted, setRdvSubmitted] = useState(false);
  const [rdvError, setRdvError] = useState<string | null>(null);
  const [rdvSlotError, setRdvSlotError] = useState(false);

  // Min date for RDV (tomorrow)
  const [minDate, setMinDate] = useState('');

  useEffect(() => {
    const t = new Date();
    t.setDate(t.getDate() + 1);
    setMinDate(t.toISOString().slice(0, 10));
  }, []);

  // Handle scroll for navbar styling
  useEffect(() => {
    const handleScroll = () => {
      const scrolled = window.scrollY > 40;
      setIsScrolled(scrolled);
      if (scrolled) {
        document.body.classList.add('lamec-scrolled-body');
      } else {
        document.body.classList.remove('lamec-scrolled-body');
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  // Tracking refs (garantit un déclenchement unique par soumission)
  const hasMountedSimRef = useRef(false);
  const devisTrackedRef = useRef(false);
  const rdvTrackedRef = useRef(false);

  // Initialisation Google Ads / GTM + suivi clics téléphone (tel:) + visibilité section #devis
  useEffect(() => {
    initGoogleAdsTracking();

    const handlePhoneLinkClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest('a[href^="tel:"]') as HTMLAnchorElement | null;
      if (anchor) {
        trackPhoneClick(anchor.getAttribute('href') || anchor.href);
      }
    };

    document.addEventListener('click', handlePhoneLinkClick);

    let observer: IntersectionObserver | null = null;
    const devisSection = document.getElementById('devis');
    if (devisSection && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            trackDevisSectionViewed();
            observer?.disconnect();
          }
        },
        { threshold: 0.2 }
      );
      observer.observe(devisSection);
    }

    return () => {
      document.removeEventListener('click', handlePhoneLinkClick);
      observer?.disconnect();
    };
  }, []);

  // Suivi d'utilisation du simulateur (segment d'audience "Simulator users")
  useEffect(() => {
    if (!hasMountedSimRef.current) {
      hasMountedSimRef.current = true;
      return;
    }
    trackSimulatorUsed();
  }, [status, activity, ca, ch, sal, pc]);

  // Simulator live calculations
  let imp = 0;
  let net = 0;
  let note = '';
  let rows: Array<{ label: string; value: string; isBig?: boolean }> = [];

  if (status === 'ae') {
    imp = ca * activity;
    net = ca - imp;
    rows = [
      { label: 'Chiffre d’affaires annuel', value: formatDH(ca) },
      { label: `Impôt libératoire (${(activity * 100).toString().replace('.', ',')} %)`, value: formatDH(imp) },
      { label: 'Taux effectif', value: (activity * 100).toFixed(1).replace('.', ',') + ' %' },
      { label: 'Chiffre d’affaires après impôt', value: formatDH(net), isBig: true },
    ];
    note = 'Régime de l’auto-entrepreneur : impôt libératoire calculé sur le chiffre d’affaires encaissé, hors cotisations sociales.';
  } else {
    const b = ca - ch;
    if (status === 'is') {
      imp = Math.max(0.2 * Math.max(b, 0), 0.0025 * ca, ca > 0 ? 3000 : 0);
      net = b - imp;
      const div = Math.max(net, 0) * (1 - 0.1125);
      rows = [
        { label: 'Résultat avant impôt', value: formatDH(b) },
        { label: 'IS estimé (20 %, cotisation minimale 0,25 %)', value: formatDH(imp) },
        { label: 'Taux effectif sur le résultat', value: b > 0 ? (imp / b * 100).toFixed(1).replace('.', ',') + ' %' : '–' },
        { label: 'Résultat net après IS', value: formatDH(net), isBig: true },
        { label: 'Dividendes nets si tout est distribué (RAS 11,25 %)', value: formatDH(div) },
      ];
      note = 'Estimation hors CSS (bénéfices ≥ 1 M DH), hors TVA et charges sociales. Les nouvelles sociétés peuvent bénéficier d’une exonération de la cotisation minimale.';
    } else {
      imp = calculateIR(Math.max(b, 0));
      net = b - imp;
      rows = [
        { label: 'Résultat avant impôt', value: formatDH(b) },
        { label: 'IR estimé (barème progressif 0 à 37 %)', value: formatDH(imp) },
        { label: 'Taux effectif', value: b > 0 ? (imp / b * 100).toFixed(1).replace('.', ',') + ' %' : '–' },
        { label: 'Résultat net après IR', value: formatDH(net), isBig: true },
      ];
      note = 'Estimation sans abattements pour charges de famille, hors TVA et cotisations sociales.';
    }
  }

  // Pre-fill devis form from simulation
  const handlePreFillDevis = (e: React.MouseEvent) => {
    e.preventDefault();
    // ▼▼ CONVERSION GOOGLE ADS – SIMULATEUR CTA ▼▼
    trackSimulatorCtaClick({ status, ca });
    const stName = { is: 'Société (IS)', ir: 'Entrepreneur individuel (IR)', ae: 'Auto-entrepreneur' }[status];
    const eCount = Number(sal);
    const effVal = eCount === 0 ? '0' : eCount <= 5 ? '1-5' : eCount <= 20 ? '6-20' : '20+';
    setDevisEff(effVal);
    setDevisMsg(
      `Simulation : ${stName}, CA ${formatDH(ca)}${status === 'ae' ? '' : ', charges ' + formatDH(ch)}, ${sal} salarié(s), ~${pc} pièces comptables/mois. Impôt estimé : ${formatDH(imp)}.`
    );
    const el = document.getElementById('devis');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Handle Devis submit
  const handleDevisSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (devisSubmitting) return;

    if (!devisNom.trim() || !devisTel.trim() || !isValidEmail(devisMail)) {
      setDevisError('Merci de renseigner un nom, un numéro de téléphone et une adresse e-mail valide.');
      setDevisSubmitted(false);
      return;
    }

    setDevisSubmitting(true);
    setDevisError(null);

    const result = await submitDevisLead({
      nom: devisNom,
      societe: devisSoc,
      telephone: devisTel,
      email: devisMail,
      service: devisSrv,
      effectif: devisEff,
      message: devisMsg,
    });

    setDevisSubmitting(false);

    if (!result.ok) {
      setDevisSubmitted(false);
      setDevisError(result.error || 'Une erreur est survenue lors de l’envoi.');
      return;
    }

    setDevisSubmitted(true);
    // ▼▼ CONVERSION GOOGLE ADS – DEVIS SOUMIS ▼▼
    if (!devisTrackedRef.current) {
      devisTrackedRef.current = true;
      trackDevisConversion({
        email: devisMail,
        phone: devisTel,
        fullName: devisNom,
        service: devisSrv,
      });
    }
  };

  // Handle RDV submit
  const handleRdvSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (rdvSubmitting) return;

    if (!rdvSlot) {
      setRdvSlotError(true);
      return;
    }
    setRdvSlotError(false);

    const trimmedEmail = rdvMail.trim();
    const emailIsOk = !trimmedEmail || isValidEmail(trimmedEmail);
    if (!rdvNom.trim() || !rdvTel.trim() || !rdvDate || !emailIsOk) {
      setRdvError('Merci de vérifier vos coordonnées (nom, téléphone, date et e-mail si renseigné).');
      setRdvSubmitted(false);
      return;
    }

    setRdvSubmitting(true);
    setRdvError(null);

    const result = await submitRdvLead({
      nom: rdvNom,
      telephone: rdvTel,
      email: trimmedEmail,
      mode: rdvMode,
      date: rdvDate,
      slot: rdvSlot,
      sujet: rdvMsg,
    });

    setRdvSubmitting(false);

    if (!result.ok) {
      setRdvSubmitted(false);
      setRdvError(result.error || 'Une erreur est survenue lors de l’envoi.');
      return;
    }

    setRdvSubmitted(true);
    // ▼▼ CONVERSION GOOGLE ADS – RDV RÉSERVÉ ▼▼
    if (!rdvTrackedRef.current) {
      rdvTrackedRef.current = true;
      trackRdvConversion({
        email: trimmedEmail,
        phone: rdvTel,
        fullName: rdvNom,
        mode: rdvMode,
        date: rdvDate,
        slot: rdvSlot,
      });
    }
  };

  return (
    <>
      <div className="page_wrapper">
        {/* Navigation Bar */}
        <div
          className={`navbar-block w-nav ${isScrolled ? 'lamec-scrolled' : ''}`}
          data-animation="default"
          data-collapse="medium"
          data-duration="400"
          data-easing="ease"
          role="banner"
        >
          <div className="nav-inner-block">
            <div className="container-main w-container">
              <div className="nav-content-block">
                <a
                  aria-label="La Maison de l’Expertise Comptable – Accueil"
                  className="brand-logo-block w-nav-brand"
                  href="#top"
                >
                  <svg
                    className="lamec-brand-img lamec-logo"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 1020 230"
                    role="img"
                    aria-hidden="true"
                    focusable="false"
                    style={{ overflow: 'visible' }}
                  >
                    <g fill="#FFFFFF">
                      <g transform="translate(-40,-88)">
                        <path d="M 50 220 L 220 125 L 285 190 L 385 100 L 385 125 L 285 215 L 220 150 L 50 245 Z" />
                        <rect x="190" y="225" width="22" height="22" rx="2" />
                        <rect x="222" y="225" width="22" height="22" rx="2" />
                        <rect x="190" y="257" width="22" height="22" rx="2" />
                        <rect x="222" y="257" width="22" height="22" rx="2" />
                        <rect x="300" y="225" width="22" height="80" rx="3" />
                        <rect x="337" y="195" width="22" height="110" rx="3" />
                        <rect x="374" y="165" width="22" height="140" rx="3" />
                      </g>
                      <text
                        x="392"
                        y="192"
                        fontSize="200"
                        fontWeight="500"
                        letterSpacing="-4"
                        style={{ fontFamily: 'inherit, "Helvetica Neue", Arial, sans-serif' }}
                      >
                        Lamec
                      </text>
                    </g>
                  </svg>
                </a>

                <nav
                  className={`nav-menu-content-block w-nav-menu ${mobileMenuOpen ? 'lamec-open' : ''}`}
                  role="navigation"
                >
                  <div className="nav-link-wrap">
                    <a className="nav-link w-nav-link" href="#top" onClick={() => setMobileMenuOpen(false)}>
                      Accueil
                    </a>
                    <a className="nav-link w-nav-link" href="#cabinet" onClick={() => setMobileMenuOpen(false)}>
                      Le cabinet
                    </a>
                    <a className="nav-link w-nav-link" href="#services" onClick={() => setMobileMenuOpen(false)}>
                      Services
                    </a>
                    <a className="nav-link w-nav-link" href="#simulateur" onClick={() => setMobileMenuOpen(false)}>
                      Simulateur
                    </a>
                    <div className="general-button-block is-1">
                      <a
                        className="primary-button w-variant-8ea51a26-ea24-0a44-deaa-2f63bc1d30be w-inline-block"
                        href="#devis"
                        onClick={() => setMobileMenuOpen(false)}
                      >
                        <div className="primary-button-text-block">
                          <div className="button-text is-01">Demander un devis</div>
                          <div className="button-text is-02">Demander un devis</div>
                        </div>
                        <div className="button-icon-block">
                          <div className="button-icon is-01 w-embed">
                            <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                              <path
                                d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                                fill="currentColor"
                              ></path>
                            </svg>
                          </div>
                          <div className="button-icon is-02 w-embed">
                            <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                              <path
                                d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                                fill="currentColor"
                              ></path>
                            </svg>
                          </div>
                        </div>
                      </a>
                    </div>
                    <a className="nav-link w-nav-link" href="#contact" onClick={() => setMobileMenuOpen(false)}>
                      Contact
                    </a>
                  </div>
                </nav>

                <div className="nav-main-button-block">
                  <div className="general-button-block is-2 white">
                    <a className="primary-button w-inline-block" href="#rdv">
                      <div className="primary-button-text-block">
                        <div className="button-text is-01">Prendre RDV</div>
                        <div className="button-text is-02">Prendre RDV</div>
                      </div>
                      <div className="button-icon-block">
                        <div className="button-icon is-01 w-embed">
                          <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                            <path
                              d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                              fill="currentColor"
                            ></path>
                          </svg>
                        </div>
                        <div className="button-icon is-02 w-embed">
                          <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                            <path
                              d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                              fill="currentColor"
                            ></path>
                          </svg>
                        </div>
                      </div>
                    </a>
                  </div>

                  <div className="menu-button-block">
                    <button
                      type="button"
                      aria-label="Menu"
                      className={`nav-menu-button-block w-nav-button ${mobileMenuOpen ? 'w--open' : ''}`}
                      onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                    >
                      <div className="menu-button-icon">
                        <div className="menu-button-line is-01"></div>
                        <div className="menu-button-line is-02"></div>
                        <div className="menu-button-line is-03"></div>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content Wrapper */}
        <div className="main_wrapper">
          {/* Hero Section */}
          <section className="hero-2-section">
            <div className="w-layout-blockcontainer container-fluid">
              <div className="hero-2-section-inner section-padding-bottom">
                <div className="hero-2-section-title-block">
                  <h1 className="hero-2-section-title">
                    Cabinet d’Expertise Comptable &amp; Conseil Stratégique au Maroc
                  </h1>
                </div>
                <div className="w-layout-grid hero-2-section-grid">
                  <div className="hero-2-list-wrap">
                    <ul className="hero-2-list">
                      <li className="hero-2-list-item">
                        <div className="hero-2-list-text">Conseil Stratégique</div>
                      </li>
                      <li className="hero-2-list-item">
                        <div className="hero-2-list-text">Audit &amp; Commissariat</div>
                      </li>
                    </ul>
                    <ul className="hero-2-list">
                      <li className="hero-2-list-item">
                        <div className="hero-2-list-text">Conseil Juridique</div>
                      </li>
                      <li className="hero-2-list-item">
                        <div className="hero-2-list-text">Fiscalité Marocaine</div>
                      </li>
                      <li className="hero-2-list-item">
                        <div className="hero-2-list-text">Tenue Comptable &amp; Paie</div>
                      </li>
                    </ul>
                  </div>
                  <div className="hero-2-content-block">
                    <div className="hero-2-text">
                      Nous offrons des solutions d’expertise comptable, fiscale et de commissariat aux comptes pour sécuriser et
                      optimiser la gestion de votre entreprise au Maroc.
                    </div>
                    <div className="hero-2-text-2">
                      Un accompagnement de proximité et sur-mesure pour maîtriser vos obligations légales (DGI, CNSS, Office des
                      Changes) et accélérer votre croissance.
                    </div>
                    <div className="hero-2-step-block">
                      <div className="hero-2-step">
                        <div className="hero-2-step-content">
                          <div className="hero-2-step-number">01</div>
                          <div className="hero-2-step-desc">Tenue comptable rigoureuse &amp; déclarations fiscales</div>
                        </div>
                        <div className="hero-2-underline-1"></div>
                      </div>
                      <div className="hero-2-step">
                        <div className="hero-2-step-content">
                          <div className="hero-2-step-number">02</div>
                          <div className="hero-2-step-desc">Conseil juridique, social et financier certifié</div>
                        </div>
                        <div className="hero-2-underline-2"></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section: Le Cabinet */}
          <section className="fs-section" id="cabinet">
            <div className="fs-container">
              <h2 className="fs-title">Un cabinet agréé par l’Ordre</h2>
              <p className="fs-intro">
                LAMEC vous accompagne sur l’ensemble de vos besoins comptables, fiscaux et sociaux, avec la rigueur d’un cabinet
                inscrit au Tableau de l’Ordre.
              </p>
              <div className="fs-list">
                {[
                  {
                    num: '01/',
                    title: 'Tenue comptable & reporting',
                    desc: 'Gardez vos comptes organisés, exacts et à jour : tenue comptable, bilans et situations intermédiaires conformes à la réglementation marocaine.',
                    pills: ['Comptabilité', 'Bilans', 'Tableaux de bord', 'Situations intermédiaires', 'Plan comptable marocain'],
                  },
                  {
                    num: '02/',
                    title: 'Reporting, audit & conseil',
                    desc: 'Des analyses claires pour décider : tableaux de bord, analyse financière, audit et conseil pour piloter la performance de votre entreprise.',
                    pills: ['Reporting', 'Analyse financière', 'Audit', 'Conseil stratégique', 'Digitalisation'],
                  },
                  {
                    num: '03/',
                    title: 'Fiscalité & conformité',
                    desc: 'Optimisez votre charge fiscale dans le respect de la loi et tenez vos échéances auprès de la DGI : TVA, IS, IR et acomptes.',
                    pills: ['TVA', 'IS / IR', 'Acomptes', 'Déclarations DGI', 'Optimisation fiscale'],
                  },
                  {
                    num: '04/',
                    title: 'Paie, social & juridique',
                    desc: 'Bulletins de paie, déclarations CNSS, contrats de travail, création de société et formalités : tout est géré avec rigueur.',
                    pills: ['Paie', 'CNSS', 'Droit social', 'Création de société', 'Formalités'],
                  },
                ].map((item, idx) => {
                  const isOpen = openCabinetIndex === idx;
                  return (
                    <div
                      key={idx}
                      className={`fs-item ${isOpen ? 'is-open' : ''}`}
                      onClick={() => setOpenCabinetIndex(isOpen ? null : idx)}
                    >
                      <div className="fs-header">
                        <div className="fs-num">{item.num}</div>
                        <div className="fs-preview">
                          <div className="fs-info">
                            <h3 className="fs-svc-title">{item.title}</h3>
                            <p className="fs-desc">{item.desc}</p>
                          </div>
                        </div>
                        <div className="fs-cats">
                          <span className="fs-cat-label">Domaines</span>
                          <div className="fs-pills">
                            {item.pills.map((pill, pIdx) => (
                              <span key={pIdx} className="fs-pill">
                                {pill}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="fs-toggle-col">
                          <button
                            aria-expanded={isOpen}
                            aria-label="Afficher ou masquer le détail"
                            className="fs-toggle"
                            type="button"
                          >
                            <span className="fs-line h"></span>
                            <span className="fs-line v"></span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Section: Workflow / Pourquoi choisir LAMEC */}
          <section className="section_workflow">
            <div className="workflow-bg-color">
              <div className="w-layout-blockcontainer container-main w-container">
                <div className="workflow-wrapper">
                  <div className="workflow-left-content">
                    <div className="workflow-header-block">
                      <div className="workflow-title-block">
                        <div className="section-title">
                          <div className="title-text">POURQUOI CHOISIR LAMEC</div>
                        </div>
                      </div>
                      <div className="section-header-block">
                        <h2>Un accompagnement simple, en trois étapes, pour structurer votre entreprise</h2>
                      </div>
                    </div>
                    <div className="workflow-cta-wrapper">
                      <div className="workflow-cta-content">
                        <h3 className="workflow-cta-title">Réservez votre appel découverte !</h3>
                        <p className="body-text-md text-color-white">
                          Un premier échange pour comprendre votre situation et vous orienter vers la bonne solution.
                        </p>
                      </div>
                      <div className="workflow-button-block">
                        <a
                          className="primary-button w-variant-8ea51a26-ea24-0a44-deaa-2f63bc1d30be w-inline-block"
                          href="#rdv"
                        >
                          <div className="primary-button-text-block">
                            <div className="button-text is-01">Prendre rendez-vous</div>
                            <div className="button-text is-02">Prendre rendez-vous</div>
                          </div>
                          <div className="button-icon-block">
                            <div className="button-icon is-01 w-embed">
                              <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                                <path
                                  d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                                  fill="currentColor"
                                ></path>
                              </svg>
                            </div>
                            <div className="button-icon is-02 w-embed">
                              <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                                <path
                                  d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                                  fill="currentColor"
                                ></path>
                              </svg>
                            </div>
                          </div>
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="workflow-right-content">
                    <div className="workflow-single-card">
                      <div className="workflow-icon-block">
                        <div className="workflow-icon w-embed">
                          <svg fill="none" height="32" viewBox="0 0 32 32" width="32" xmlns="http://www.w3.org/2000/svg">
                            <path
                              d="M9.28011 18.6666C12.2268 18.6666 14.6134 16.2799 14.6134 13.3332C14.6134 10.3866 12.2268 7.99991 9.28011 7.99991C6.33344 7.99991 3.94678 10.3866 3.94678 13.3332C3.94678 16.2799 6.33344 18.6666 9.28011 18.6666ZM9.28011 9.33324C11.4801 9.33324 13.2801 11.1332 13.2801 13.3332C13.2801 15.5332 11.4801 17.3332 9.28011 17.3332C7.08011 17.3332 5.28011 15.5332 5.28011 13.3332C5.28011 11.1332 7.08011 9.33324 9.28011 9.33324ZM18.6134 30.6666V31.3332C18.6134 31.7066 18.3201 31.9999 17.9468 31.9999C17.5734 31.9999 17.2801 31.7066 17.2801 31.3332V30.6666C17.2801 26.2532 13.6934 22.6666 9.28011 22.6666C4.86678 22.6666 1.28011 26.2532 1.28011 30.6666V31.3332C1.28011 31.7066 0.986777 31.9999 0.613444 31.9999C0.240111 31.9999 -0.0532227 31.7066 -0.0532227 31.3332V30.6666C-0.0532227 25.5199 4.13344 21.3332 9.28011 21.3332C14.4268 21.3332 18.6134 25.5199 18.6134 30.6666ZM32.0001 5.99991L31.9468 17.9999C31.9468 21.3066 29.2534 23.9999 25.9468 23.9999H19.2801C18.9068 23.9999 18.6134 23.7066 18.6134 23.3332C18.6134 22.9599 18.9068 22.6666 19.2801 22.6666H25.9468C28.5201 22.6666 30.6134 20.5732 30.6134 17.9999L30.6668 5.99991C30.6668 3.42657 28.5734 1.33324 26.0001 1.33324H12.6134C11.5795 1.33252 10.5746 1.6752 9.75647 2.30748C8.93837 2.93976 8.35341 3.82583 8.09344 4.82657C8.00011 5.18657 7.64011 5.39991 7.28011 5.30657C7.19493 5.28514 7.11484 5.24702 7.0445 5.19441C6.97415 5.14181 6.91494 5.07577 6.8703 5.00013C6.82565 4.92448 6.79646 4.84072 6.78441 4.75372C6.77237 4.66671 6.7777 4.57817 6.80011 4.49324C7.48011 1.83991 9.86678 -0.0134277 12.6134 -0.0134277H26.0001C29.3068 -0.0134277 32.0001 2.67991 32.0001 5.98657V5.99991ZM19.1468 14.5332L25.6801 7.99991H20.6268C20.2534 7.99991 19.9601 7.70657 19.9601 7.33324C19.9601 6.95991 20.2534 6.66657 20.6268 6.66657H25.9601C27.0668 6.66657 27.9601 7.55991 27.9601 8.66657V13.9999C27.9601 14.3732 27.6668 14.6666 27.2934 14.6666C26.9201 14.6666 26.6268 14.3732 26.6268 13.9999V8.94657L20.0934 15.4799C19.7068 15.8666 19.1868 16.0666 18.6801 16.0666C18.1734 16.0666 17.6534 15.8666 17.2668 15.4799L16.8801 15.0932C16.6134 14.8266 16.6134 14.4132 16.8801 14.1466C17.1468 13.8799 17.5601 13.8799 17.8268 14.1466L18.2134 14.5332C18.4801 14.7866 18.8934 14.7866 19.1601 14.5332H19.1468Z"
                              fill="#4E6E40"
                            ></path>
                          </svg>
                        </div>
                      </div>
                      <div className="workflow-card-details">
                        <h3 className="heading-style-3">Diagnostic de votre situation</h3>
                        <p className="body-text-sm text-color-gray">
                          Nous analysons votre activité, votre organisation comptable et vos obligations fiscales pour identifier
                          les priorités.
                        </p>
                      </div>
                    </div>

                    <div className="workflow-single-card">
                      <div className="workflow-icon-block">
                        <div className="workflow-icon w-embed">
                          <svg fill="none" height="32" viewBox="0 0 32 32" width="32" xmlns="http://www.w3.org/2000/svg">
                            <path
                              d="M32 31.3653C32 31.5421 31.9298 31.7117 31.8047 31.8367C31.6797 31.9618 31.5101 32.032 31.3333 32.032L4.66667 32C2.09467 32 0 29.9067 0 27.3333V0.666667C0 0.489856 0.0702379 0.320286 0.195262 0.195262C0.320286 0.0702379 0.489856 0 0.666667 0C0.843478 0 1.01305 0.0702379 1.13807 0.195262C1.2631 0.320286 1.33333 0.489856 1.33333 0.666667V27.3333C1.33333 29.1707 2.82933 30.6667 4.66667 30.6667L31.3347 30.6987C31.5112 30.699 31.6805 30.7694 31.8052 30.8944C31.9299 31.0194 32 31.1888 32 31.3653ZM6.66667 16.6987V26C6.66667 26.1768 6.73691 26.3464 6.86193 26.4714C6.98695 26.5964 7.15652 26.6667 7.33333 26.6667C7.51014 26.6667 7.67971 26.5964 7.80474 26.4714C7.92976 26.3464 8 26.1768 8 26V16.6987C8 16.5219 7.92976 16.3523 7.80474 16.2273C7.67971 16.1022 7.51014 16.032 7.33333 16.032C7.15652 16.032 6.98695 16.1022 6.86193 16.2273C6.73691 16.3523 6.66667 16.5219 6.66667 16.6987ZM13.3333 14.032V26C13.3333 26.1768 13.4036 26.3464 13.5286 26.4714C13.6536 26.5964 13.8232 26.6667 14 26.6667C14.1768 26.6667 14.3464 26.5964 14.4714 26.4714C14.5964 26.3464 14.6667 26.1768 14.6667 26V14.032C14.6667 13.8552 14.5964 13.6856 14.4714 13.5606C14.3464 13.4356 14.1768 13.3653 14 13.3653C13.8232 13.3653 13.6536 13.4356 13.5286 13.5606C13.4036 13.6856 13.3333 13.8552 13.3333 14.032ZM20 18.032V26C20 26.1768 20.0702 26.3464 20.1953 26.4714C20.3203 26.5964 20.4899 26.6667 20.6667 26.6667C20.8435 26.6667 21.013 26.5964 21.1381 26.4714C21.2631 26.3464 21.3333 26.1768 21.3333 26V18.032C21.3333 17.8552 21.2631 17.6856 21.1381 17.5606C21.013 17.4356 20.8435 17.3653 20.6667 17.3653C20.4899 17.3653 20.3203 17.4356 20.1953 17.5606C20.0702 17.6856 20 17.8552 20 18.032ZM26.6667 12.6667V26C26.6667 26.1768 26.7369 26.3464 26.8619 26.4714C26.987 26.5964 27.1565 26.6667 27.3333 26.6667C27.5101 26.6667 27.6797 26.5964 27.8047 26.4714C27.9298 26.3464 28 26.1768 28 26V12.6667C28 12.4899 27.9298 12.3203 27.8047 12.1953C27.6797 12.0702 27.5101 12 27.3333 12C27.1565 12 26.987 12.0702 26.8619 12.1953C26.7369 12.3203 26.6667 12.4899 26.6667 12.6667ZM6 12C6.17687 12 6.34657 11.93 6.472 11.8053L12.4373 5.84C12.6753 5.6025 12.9978 5.46911 13.334 5.46911C13.6702 5.46911 13.9927 5.6025 14.2307 5.84L18.1613 9.772C18.6503 10.2582 19.3118 10.5312 20.0013 10.5312C20.6909 10.5312 21.3524 10.2582 21.8413 9.772L30.472 1.13867C30.5934 1.01293 30.6606 0.84453 30.6591 0.669733C30.6576 0.494935 30.5875 0.327726 30.4639 0.204121C30.3403 0.0805155 30.1731 0.0104029 29.9983 0.00888397C29.8235 0.00736503 29.6551 0.0745613 29.5293 0.196L20.8973 8.828C20.6591 9.06559 20.3364 9.19901 20 9.19901C19.6636 9.19901 19.3409 9.06559 19.1027 8.828L15.172 4.89733C14.684 4.40987 14.0224 4.13606 13.3327 4.13606C12.6429 4.13606 11.9813 4.40987 11.4933 4.89733L5.528 10.8627C5.43498 10.956 5.3717 11.0748 5.34614 11.204C5.32058 11.3333 5.33389 11.4672 5.38439 11.5889C5.4349 11.7106 5.52032 11.8146 5.62989 11.8877C5.73946 11.9609 5.86825 12 6 12Z"
                              fill="#676767"
                            ></path>
                          </svg>
                        </div>
                      </div>
                      <div className="workflow-card-details">
                        <h3 className="heading-style-3">Mise en conformité et organisation</h3>
                        <p className="body-text-sm text-color-gray">
                          Nous mettons en place la tenue comptable, les déclarations et les process adaptés à votre structure.
                        </p>
                      </div>
                    </div>

                    <div className="workflow-single-card">
                      <div className="workflow-icon-block">
                        <div className="workflow-icon w-embed">
                          <svg fill="none" height="32" viewBox="0 0 32 32" width="32" xmlns="http://www.w3.org/2000/svg">
                            <path
                              d="M28.6638 19.34L27.6664 18.776C27.8878 17.8547 27.9998 16.9213 27.9998 16C27.9998 15.0787 27.8878 14.1453 27.6664 13.224L28.6651 12.6587C29.4384 12.22 29.9971 11.5067 30.2344 10.648C30.3529 10.2266 30.3865 9.78592 30.3331 9.35148C30.2798 8.91703 30.1407 8.49752 29.9238 8.11733C29.4851 7.34133 28.7704 6.784 27.9118 6.54533C27.4902 6.42777 27.0496 6.39482 26.6152 6.44837C26.1809 6.50192 25.7615 6.64091 25.3811 6.85733L24.3784 7.42533C22.9669 6.04132 21.2337 5.02969 19.3344 4.48133V3.33333C19.3344 1.49467 17.8398 0 16.0011 0C14.1624 0 12.6678 1.49467 12.6678 3.33333V4.48133C10.7682 5.02995 9.03461 6.04153 7.62243 7.42533L6.62243 6.85867C6.24203 6.64171 5.8224 6.5023 5.3878 6.44852C4.95319 6.39474 4.51224 6.42764 4.09043 6.54533C3.45584 6.72224 2.88783 7.08307 2.45803 7.58234C2.02822 8.08161 1.75586 8.69696 1.67529 9.3508C1.59472 10.0046 1.70954 10.6677 2.00528 11.2564C2.30102 11.8451 2.76443 12.333 3.33709 12.6587L4.33443 13.224C4.11309 14.1467 4.00109 15.0787 4.00109 16C4.00109 16.9213 4.11309 17.8533 4.33443 18.776L3.33709 19.34C2.56243 19.7787 2.00376 20.4933 1.76643 21.352C1.6485 21.7735 1.61536 22.2142 1.66891 22.6486C1.72247 23.083 1.86166 23.5024 2.07843 23.8827C2.29319 24.2645 2.58127 24.6001 2.92612 24.8702C3.27097 25.1403 3.66579 25.3396 4.08791 25.4567C4.51002 25.5738 4.95111 25.6063 5.38584 25.5524C5.82056 25.4985 6.24035 25.3593 6.62109 25.1427L7.62243 24.5747C9.03461 25.9585 10.7682 26.9701 12.6678 27.5187V28.6667C12.6678 30.5053 14.1638 32 16.0011 32C17.8384 32 19.3344 30.5053 19.3344 28.6667V27.5187C21.2337 26.9703 22.9669 25.9587 24.3784 24.5747L25.3798 25.1413C25.7599 25.3589 26.1796 25.4986 26.6143 25.5524C27.049 25.6062 27.49 25.5729 27.9118 25.4547C28.3341 25.3389 28.7293 25.1404 29.0745 24.8708C29.4196 24.6012 29.7078 24.2658 29.9224 23.884C30.3624 23.1093 30.4731 22.2093 30.2344 21.352C30.1187 20.9294 29.9203 20.534 29.6507 20.1886C29.3811 19.8432 29.0456 19.5548 28.6638 19.34ZM28.7611 23.2267C28.6325 23.4557 28.4597 23.6569 28.2528 23.8187C28.0459 23.9805 27.809 24.0997 27.5558 24.1693C27.3025 24.2399 27.0377 24.2596 26.7768 24.227C26.5159 24.1945 26.264 24.1106 26.0358 23.98L24.5878 23.1613C24.4575 23.0881 24.3065 23.0606 24.1588 23.0834C24.0111 23.1061 23.8753 23.1777 23.7731 23.2867C22.3565 24.8023 20.5269 25.8698 18.5104 26.3573C18.365 26.3926 18.2357 26.4756 18.1431 26.5931C18.0505 26.7106 18 26.8557 17.9998 27.0053V28.6667C17.9998 29.7693 17.1024 30.6667 15.9998 30.6667C14.8971 30.6667 13.9998 29.7693 13.9998 28.6667V27.0053C13.9998 26.8559 13.9496 26.7107 13.8572 26.5932C13.7649 26.4757 13.6357 26.3926 13.4904 26.3573C11.473 25.8701 9.64256 24.8026 8.22509 23.2867C8.12328 23.1771 7.98743 23.105 7.83956 23.0823C7.6917 23.0595 7.54048 23.0874 7.41043 23.1613L5.96243 23.9813C5.73363 24.1169 5.4801 24.2054 5.21667 24.2417C4.95325 24.2781 4.68522 24.2616 4.42826 24.1931C4.1713 24.1246 3.93058 24.0056 3.72017 23.843C3.50976 23.6804 3.3339 23.4775 3.20286 23.2461C3.07182 23.0147 2.98825 22.7595 2.95702 22.4954C2.9258 22.2313 2.94755 21.9636 3.02101 21.7081C3.09447 21.4525 3.21816 21.2141 3.38484 21.0069C3.55153 20.7997 3.75786 20.6278 3.99176 20.5013L5.43576 19.684C5.56572 19.6102 5.66712 19.4949 5.7237 19.3566C5.78028 19.2183 5.78875 19.065 5.74776 18.9213C5.47176 17.9507 5.33176 16.9693 5.33176 16.0013C5.33176 15.0333 5.47176 14.0507 5.74776 13.0813C5.78842 12.9378 5.77978 12.7848 5.72322 12.6468C5.66666 12.5088 5.56544 12.3937 5.43576 12.32L3.99176 11.5027C3.64818 11.3071 3.37017 11.0142 3.19275 10.6609C3.01534 10.3076 2.94646 9.90973 2.99479 9.51735C3.04312 9.12498 3.20651 8.75568 3.46436 8.45601C3.72221 8.15633 4.06299 7.93967 4.44376 7.83333C4.69708 7.76303 4.96181 7.74357 5.22269 7.77606C5.48356 7.80856 5.73543 7.89237 5.96376 8.02267L7.41043 8.84133C7.54067 8.91457 7.69171 8.94202 7.8394 8.9193C7.98708 8.89658 8.12288 8.825 8.22509 8.716C9.64236 7.19982 11.4729 6.13227 13.4904 5.64533C13.6356 5.60984 13.7646 5.52672 13.8569 5.40925C13.9493 5.29178 13.9996 5.14675 13.9998 4.99733V3.336C13.9998 2.23333 14.8971 1.336 15.9998 1.336C17.1024 1.336 17.9998 2.23333 17.9998 3.336V4.99733C17.9998 5.14699 18.0502 5.29228 18.1428 5.40982C18.2354 5.52736 18.3649 5.61031 18.5104 5.64533C20.527 6.1326 22.3566 7.20014 23.7731 8.716C23.8756 8.82459 24.0113 8.89589 24.1589 8.91859C24.3065 8.94129 24.4574 8.9141 24.5878 8.84133L26.0371 8.02133C26.4988 7.76123 27.0445 7.69368 27.5558 7.83333C28.0704 7.976 28.4984 8.31067 28.7624 8.77733C29.0251 9.24133 29.0918 9.78 28.9491 10.2947C28.8803 10.5483 28.7616 10.7856 28.6 10.9928C28.4384 11.2 28.237 11.3729 28.0078 11.5013L26.5638 12.3187C26.4338 12.3924 26.3324 12.5077 26.2758 12.646C26.2192 12.7843 26.2108 12.9376 26.2518 13.0813C26.5278 14.0507 26.6678 15.0333 26.6678 16.0013C26.6678 16.9693 26.5291 17.9533 26.2518 18.9213C26.2108 19.065 26.2192 19.2183 26.2758 19.3566C26.3324 19.4949 26.4338 19.6102 26.5638 19.684L28.0078 20.5013C28.4731 20.764 28.8078 21.1933 28.9491 21.7067C29.0918 22.2227 29.0264 22.7613 28.7611 23.2267ZM21.1291 13.5213C21.2237 13.6139 21.2886 13.7325 21.3157 13.862C21.3427 13.9915 21.3307 14.1262 21.2812 14.2489C21.2316 14.3716 21.1467 14.4768 21.0373 14.5512C20.9278 14.6256 20.7988 14.6658 20.6664 14.6667C20.4932 14.6667 20.3268 14.5992 20.2024 14.4787L16.6664 11.0493V21.9987C16.6664 22.1755 16.5962 22.345 16.4712 22.4701C16.3461 22.5951 16.1766 22.6653 15.9998 22.6653C15.823 22.6653 15.6534 22.5951 15.5284 22.4701C15.4033 22.345 15.3331 22.1755 15.3331 21.9987V11.048L11.7971 14.4773C11.67 14.6004 11.4992 14.6679 11.3223 14.665C11.1453 14.6622 10.9768 14.5891 10.8538 14.462C10.7307 14.3349 10.6632 14.1641 10.6661 13.9872C10.6689 13.8102 10.742 13.6417 10.8691 13.5187L14.6624 9.84C15.3651 9.13733 16.6278 9.12933 17.3451 9.848L21.1304 13.5187L21.1291 13.5213Z"
                              fill="#676767"
                            ></path>
                          </svg>
                        </div>
                      </div>
                      <div className="workflow-card-details">
                        <h3 className="heading-style-3">Suivi et pilotage</h3>
                        <p className="body-text-sm text-color-gray">
                          Tableaux de bord, conseils réguliers et accompagnement dans vos décisions pour faire grandir votre
                          entreprise.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section: Nos Services */}
          <section className="fp-process section-service" id="services">
            <div className="fp-container">
              <h2 className="fp-heading">Nos services</h2>
              <div className="fp-grid">
                <div className="fp-step">
                  <div className="fp-step-label">Service-01</div>
                  <svg
                    aria-hidden="true"
                    className="fp-step-icon"
                    fill="none"
                    height="40"
                    stroke="#4e6e40"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 40 40"
                    width="40"
                  >
                    <rect height="32" rx="3" width="24" x="8" y="4"></rect>
                    <path d="M13 11h14M13 18h4M19 18h2M25 18h2M13 24h4M19 24h2M25 24h2M13 30h4M19 30h8"></path>
                  </svg>
                  <h3 className="fp-step-title">Comptabilité &amp; reporting</h3>
                  <p className="fp-step-desc">
                    Tenue de comptabilité, bilans, situations intermédiaires et tableaux de bord pour suivre votre performance.
                  </p>
                </div>
                <div className="fp-step">
                  <div className="fp-step-label">Service-02</div>
                  <svg
                    aria-hidden="true"
                    className="fp-step-icon"
                    fill="none"
                    height="40"
                    stroke="#4e6e40"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 40 40"
                    width="40"
                  >
                    <path d="M10 4h14l8 8v24H10z"></path>
                    <path d="M24 4v8h8"></path>
                    <path d="M15 29l10-10"></path>
                    <circle cx="16" cy="21" r="1.6"></circle>
                    <circle cx="24" cy="28" r="1.6"></circle>
                  </svg>
                  <h3 className="fp-step-title">Fiscalité &amp; déclarations</h3>
                  <p className="fp-step-desc">
                    TVA, IS, IR, acomptes et déclarations : conformité et optimisation de votre charge fiscale dans le cadre légal.
                  </p>
                </div>
                <div className="fp-step">
                  <div className="fp-step-label">Service-03</div>
                  <svg
                    aria-hidden="true"
                    className="fp-step-icon"
                    fill="none"
                    height="40"
                    stroke="#4e6e40"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 40 40"
                    width="40"
                  >
                    <circle cx="14" cy="14" r="5"></circle>
                    <circle cx="27" cy="16" r="4"></circle>
                    <path d="M4 33c0-6 4-10 10-10s10 4 10 10M24 25c5 0 9 3 10 8"></path>
                  </svg>
                  <h3 className="fp-step-title">Paie, social &amp; juridique</h3>
                  <p className="fp-step-desc">
                    Bulletins de paie, déclarations CNSS, création de société, modifications statutaires et formalités administratives.
                  </p>
                </div>
                <div className="fp-step">
                  <div className="fp-step-label">Service-04</div>
                  <svg
                    aria-hidden="true"
                    className="fp-step-icon"
                    fill="none"
                    height="40"
                    stroke="#4e6e40"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 40 40"
                    width="40"
                  >
                    <path d="M20 4a10 10 0 0 0-5 18.6V28h10v-5.4A10 10 0 0 0 20 4z"></path>
                    <path d="M15 32h10M17 36h6"></path>
                  </svg>
                  <h3 className="fp-step-title">Conseil, audit &amp; digitalisation</h3>
                  <p className="fp-step-desc">
                    Audit, analyse financière, organisation et digitalisation de vos processus de gestion.
                  </p>
                </div>
              </div>

              <div className="fp-cta">
                <a className="primary-button w-variant-c05778f2-d810-fb9a-83e4-ce13c637d0b6 w-inline-block" href="#devis">
                  <div className="primary-button-text-block">
                    <div className="button-text is-01">Demander un devis</div>
                    <div className="button-text is-02">Demander un devis</div>
                  </div>
                  <div className="button-icon-block">
                    <div className="button-icon is-01 w-embed">
                      <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                        <path
                          d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                          fill="currentColor"
                        ></path>
                      </svg>
                    </div>
                    <div className="button-icon is-02 w-embed">
                      <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                        <path
                          d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                          fill="currentColor"
                        ></path>
                      </svg>
                    </div>
                  </div>
                </a>
              </div>

              <div className="fp-refs">Nos références</div>
              <div className="fp-marquee">
                <div className="fp-marquee-track">
                  <div className="fp-marquee-group">
                    <span className="fp-name">Laya Consulting</span>
                    <span className="fp-name">Stanley Executive</span>
                    <span className="fp-name">FC Energie</span>
                    <span className="fp-name">HVAC Distribution</span>
                  </div>
                  <div aria-hidden="true" className="fp-marquee-group">
                    <span className="fp-name">Laya Consulting</span>
                    <span className="fp-name">Stanley Executive</span>
                    <span className="fp-name">FC Energie</span>
                    <span className="fp-name">HVAC Distribution</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section: Appel Découverte / Carte Holographique */}
          <section className="lamec-cta-section" id="appel">
            <div className="section-gap">
              <div className="w-layout-blockcontainer container-main w-container">
                <div className="holo-cta">
                  <div className="holo-cta-top">
                    <div className="holo-icon-wrap">
                      <div className="holo-frame holo-initials">
                        <img alt="Khalid LAMHAOUAR" src={khalidAvatar} />
                      </div>
                      <div className="holo-frame">
                        <div className="holo-icon">
                          <svg
                            aria-hidden="true"
                            fill="currentColor"
                            style={{ width: '100%', height: '100%' }}
                            viewBox="0 0 24 24"
                            xmlns="http://www.w3.org/2000/svg"
                          >
                            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"></path>
                            <path
                              d="M14.05 2a9 9 0 0 1 8 7.94"
                              fill="none"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeWidth="2"
                            ></path>
                            <path
                              d="M14.05 6A5 5 0 0 1 18 10"
                              fill="none"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeWidth="2"
                            ></path>
                          </svg>
                        </div>
                      </div>
                    </div>
                    <div className="holo-person">
                      <b>Khalid LAMHAOUAR</b>
                      <span>Expert-Comptable Associé, CPA, IFRS Certified</span>
                    </div>
                    <div className="holo-content">
                      <h3 className="holo-title">Besoin d’un avis avant de vous lancer ?</h3>
                      <p>Réservez un appel découverte gratuit avec notre équipe pour faire le point sur votre situation.</p>
                    </div>
                  </div>
                  <a className="holo-button" href="#rdv">
                    <div className="holo-button-inner">
                      <div className="holo-button-text">Prendre rendez-vous</div>
                      <div className="holo-button-icon">
                        <div className="holo-arrow">
                          <svg
                            aria-hidden="true"
                            fill="none"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2.5"
                            style={{ width: '100%', height: '100%' }}
                            viewBox="0 0 24 24"
                            xmlns="http://www.w3.org/2000/svg"
                          >
                            <path d="M5 12h14"></path>
                            <path d="m12 5 7 7-7 7"></path>
                          </svg>
                        </div>
                      </div>
                    </div>
                    <div className="holo-button-shadow"></div>
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Section: Simulateur Économique */}
          <section className="section-simulator" id="simulateur">
            <div className="testimonial-bg-color">
              <div className="w-layout-blockcontainer container-main w-container">
                <div className="lamec-head">
                  <div className="section-title">
                    <div className="title-text">SIMULATEUR ÉCONOMIQUE</div>
                  </div>
                  <div className="section-header-block">
                    <h2 className="heading-style-2">Estimez votre impôt et votre résultat net en quelques clics</h2>
                  </div>
                  <p className="body-text-md text-color-gray">
                    Une estimation indicative selon la fiscalité marocaine en vigueur (IS 20 %, barème IR, régime
                    auto-entrepreneur). Elle ne remplace pas une étude personnalisée.
                  </p>
                </div>

                <div className="lamec-grid">
                  <div className="lamec-card">
                    <div className="sim-fields">
                      {/* Statut */}
                      <div className="sim-step">
                        <div className="sim-head">
                          <div className="sim-label">1. Statut de l’entreprise</div>
                        </div>
                        <div className="sim-chips">
                          <button
                            className={`sim-chip ${status === 'is' ? 'on' : ''}`}
                            type="button"
                            onClick={() => setStatus('is')}
                          >
                            Société (IS)
                          </button>
                          <button
                            className={`sim-chip ${status === 'ir' ? 'on' : ''}`}
                            type="button"
                            onClick={() => setStatus('ir')}
                          >
                            Entrepreneur individuel (IR)
                          </button>
                          <button
                            className={`sim-chip ${status === 'ae' ? 'on' : ''}`}
                            type="button"
                            onClick={() => setStatus('ae')}
                          >
                            Auto-entrepreneur
                          </button>
                        </div>
                      </div>

                      {/* Type d'activité (Auto-entrepreneur) */}
                      {status === 'ae' && (
                        <div className="sim-step" id="s-actwrap">
                          <div className="sim-head">
                            <div className="sim-label">Type d’activité</div>
                          </div>
                          <div className="sim-chips">
                            <button
                              className={`sim-chip ${activity === 0.005 ? 'on' : ''}`}
                              type="button"
                              onClick={() => setActivity(0.005)}
                            >
                              Commerce, industrie, artisanat (0,5 %)
                            </button>
                            <button
                              className={`sim-chip ${activity === 0.01 ? 'on' : ''}`}
                              type="button"
                              onClick={() => setActivity(0.01)}
                            >
                              Services (1 %)
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Chiffre d'affaires */}
                      <div className="sim-step">
                        <div className="sim-head">
                          <div className="sim-label">{status === 'ae' ? '2. ' : '2. '}Chiffre d’affaires annuel estimé (DH HT)</div>
                          <div className="sim-val" id="v-s-ca">
                            {formatDH(ca)}
                          </div>
                        </div>
                        <input
                          className="sim-range"
                          id="s-ca"
                          max="5000000"
                          min="100000"
                          step="50000"
                          type="range"
                          value={ca}
                          style={{ ['--p' as string]: `${((ca - 100000) / (5000000 - 100000)) * 100}%` }}
                          onChange={(e) => setCa(Number(e.target.value))}
                        />
                        <div className="sim-marks">
                          <span>100K DH (démarrage)</span>
                          <span>2,5M DH (PME)</span>
                          <span>5M+ DH (croissance)</span>
                        </div>
                      </div>

                      {/* Charges déductibles (non visible pour Auto-entrepreneur) */}
                      {status !== 'ae' && (
                        <div className="sim-step" id="s-chwrap">
                          <div className="sim-head">
                            <div className="sim-label">3. Charges annuelles déductibles (DH)</div>
                            <div className="sim-val" id="v-s-ch">
                              {formatDH(ch)}
                            </div>
                          </div>
                          <input
                            className="sim-range"
                            id="s-ch"
                            max="5000000"
                            min="0"
                            step="50000"
                            type="range"
                            value={ch}
                            style={{ ['--p' as string]: `${(ch / 5000000) * 100}%` }}
                            onChange={(e) => setCh(Number(e.target.value))}
                          />
                          <div className="sim-marks">
                            <span>0 DH</span>
                            <span>2,5M DH</span>
                            <span>5M DH</span>
                          </div>
                        </div>
                      )}

                      {/* Nombre de salariés */}
                      <div className="sim-step">
                        <div className="sim-head">
                          <div className="sim-label">{status === 'ae' ? '3. ' : '4. '}Nombre de salariés déclarés (CNSS / paie)</div>
                          <div className="sim-val" id="v-sal">
                            {sal} {Number(sal) > 1 ? 'salariés' : 'salarié'}
                          </div>
                        </div>
                        <div className="sim-chips">
                          {['0', '1', '2', '3', '5', '8', '12'].map((sVal) => (
                            <button
                              key={sVal}
                              className={`sim-chip ${sal === sVal ? 'on' : ''}`}
                              type="button"
                              onClick={() => setSal(sVal)}
                            >
                              {sVal}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Volume de pièces comptables */}
                      <div className="sim-step">
                        <div className="sim-head">
                          <div className="sim-label">
                            {status === 'ae' ? '4. ' : '5. '}Volume moyen de pièces comptables / factures par mois
                          </div>
                          <div className="sim-val" id="v-s-pc">
                            ~{pc} pièces / mois
                          </div>
                        </div>
                        <input
                          className="sim-range"
                          id="s-pc"
                          max="500"
                          min="0"
                          step="10"
                          type="range"
                          value={pc}
                          style={{ ['--p' as string]: `${(pc / 500) * 100}%` }}
                          onChange={(e) => setPc(Number(e.target.value))}
                        />
                        <div className="sim-marks">
                          <span>0</span>
                          <span>250</span>
                          <span>500+</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Simulator Output */}
                  <div className="lamec-card lamec-dark" id="s-out">
                    <div className="lamec-kicker">Résultat estimé</div>
                    <div className="lamec-rows" id="s-rows">
                      {rows.map((row, rIdx) => (
                        <div key={rIdx} className={`lamec-row ${row.isBig ? 'big' : ''}`}>
                          <span>{row.label}</span>
                          <b>{row.value}</b>
                        </div>
                      ))}
                    </div>
                    <p className="lamec-note" id="s-note">
                      {note} Estimation indicative non contractuelle.
                    </p>
                    <a className="primary-button w-inline-block" href="#devis" id="s-devis" onClick={handlePreFillDevis}>
                      <div className="primary-button-text-block">
                        <div className="button-text is-01">Demander un devis personnalisé</div>
                        <div className="button-text is-02">Demander un devis personnalisé</div>
                      </div>
                      <div className="button-icon-block">
                        <div className="button-icon is-01 w-embed">
                          <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                            <path
                              d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                              fill="currentColor"
                            ></path>
                          </svg>
                        </div>
                        <div className="button-icon is-02 w-embed">
                          <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                            <path
                              d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                              fill="currentColor"
                            ></path>
                          </svg>
                        </div>
                      </div>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section: Demande de Devis */}
          <section className="section-devis" id="devis">
            <div className="section-gap">
              <div className="w-layout-blockcontainer container-main w-container">
                <div className="lamec-head">
                  <div className="section-title">
                    <div className="title-text">DEMANDE DE DEVIS</div>
                  </div>
                  <div className="section-header-block">
                    <h2 className="heading-style-2">Recevez un devis adapté à votre activité</h2>
                  </div>
                  <p className="body-text-md text-color-gray">
                    Décrivez votre besoin : nous vous répondons rapidement avec une proposition claire.
                  </p>
                </div>

                <div className="lamec-card alt">
                  <form className="lamec-form" id="f-devis" onSubmit={handleDevisSubmit}>
                    <label className="lamec-label">
                      <span>Nom complet</span>
                      <input
                        className="lamec-field"
                        id="d-nom"
                        placeholder="Votre nom"
                        required
                        type="text"
                        value={devisNom}
                        onChange={(e) => setDevisNom(e.target.value)}
                      />
                    </label>
                    <label className="lamec-label">
                      <span>Société</span>
                      <input
                        className="lamec-field"
                        id="d-soc"
                        placeholder="Raison sociale"
                        type="text"
                        value={devisSoc}
                        onChange={(e) => setDevisSoc(e.target.value)}
                      />
                    </label>
                    <label className="lamec-label">
                      <span>Téléphone</span>
                      <input
                        className="lamec-field"
                        id="d-tel"
                        placeholder="+212 6 …"
                        required
                        type="tel"
                        value={devisTel}
                        onChange={(e) => setDevisTel(e.target.value)}
                      />
                    </label>
                    <label className="lamec-label">
                      <span>E-mail</span>
                      <input
                        className="lamec-field"
                        id="d-mail"
                        placeholder="vous@exemple.ma"
                        required
                        type="email"
                        value={devisMail}
                        onChange={(e) => setDevisMail(e.target.value)}
                      />
                    </label>
                    <label className="lamec-label">
                      <span>Service souhaité</span>
                      <select
                        className="lamec-field"
                        id="d-srv"
                        value={devisSrv}
                        onChange={(e) => setDevisSrv(e.target.value)}
                      >
                        <option value="Comptabilité & reporting">Comptabilité &amp; reporting</option>
                        <option value="Fiscalité & déclarations">Fiscalité &amp; déclarations</option>
                        <option value="Paie & social">Paie &amp; social</option>
                        <option value="Création & juridique">Création &amp; juridique</option>
                        <option value="Conseil, audit & digitalisation">Conseil, audit &amp; digitalisation</option>
                        <option value="Autre besoin">Autre besoin</option>
                      </select>
                    </label>
                    <label className="lamec-label">
                      <span>Nombre de salariés</span>
                      <select
                        className="lamec-field"
                        id="d-eff"
                        value={devisEff}
                        onChange={(e) => setDevisEff(e.target.value)}
                      >
                        <option value="0">Aucun</option>
                        <option value="1-5">1 à 5</option>
                        <option value="6-20">6 à 20</option>
                        <option value="20+">Plus de 20</option>
                      </select>
                    </label>
                    <label className="lamec-label full">
                      <span>Votre besoin</span>
                      <textarea
                        className="lamec-field"
                        id="d-msg"
                        placeholder="Parlez-nous de votre activité et de ce que vous attendez de nous"
                        rows={4}
                        value={devisMsg}
                        onChange={(e) => setDevisMsg(e.target.value)}
                      ></textarea>
                    </label>

                    <div className="full lamec-actions">
                      <button
                        className="primary-button w-variant-c05778f2-d810-fb9a-83e4-ce13c637d0b6 w-inline-block"
                        disabled={devisSubmitting}
                        type="submit"
                      >
                        <div className="primary-button-text-block">
                          <div className="button-text is-01">
                            {devisSubmitting ? 'Envoi en cours...' : 'Envoyer ma demande'}
                          </div>
                          <div className="button-text is-02">
                            {devisSubmitting ? 'Envoi en cours...' : 'Envoyer ma demande'}
                          </div>
                        </div>
                        <div className="button-icon-block">
                          <div className="button-icon is-01 w-embed">
                            <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                              <path
                                d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                                fill="currentColor"
                              ></path>
                            </svg>
                          </div>
                          <div className="button-icon is-02 w-embed">
                            <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                              <path
                                d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                                fill="currentColor"
                              ></path>
                            </svg>
                          </div>
                        </div>
                      </button>
                    </div>

                    {devisError && (
                      <div className="full lamec-result" style={{ borderColor: '#ea384c', marginTop: '1rem' }}>
                        <b>Envoi impossible</b>
                        <span>{devisError}</span>
                      </div>
                    )}

                    {devisSubmitted && (
                      <div className="full lamec-result" id="d-res">
                        <b>Merci, votre demande a bien été envoyée !</b>
                        <span>
                          Votre demande de devis a bien été transmise à notre équipe. Nous vous répondrons dans les plus brefs
                          délais.
                        </span>
                      </div>
                    )}
                  </form>
                </div>
              </div>
            </div>
          </section>

          {/* Section: Prendre Rendez-vous */}
          <section className="section-rdv" id="rdv">
            <div className="testimonial-bg-color">
              <div className="w-layout-blockcontainer container-main w-container">
                <div className="lamec-head">
                  <div className="section-title">
                    <div className="title-text">PRENDRE RENDEZ-VOUS</div>
                  </div>
                  <div className="section-header-block">
                    <h2 className="heading-style-2">Réservez un appel avec notre équipe</h2>
                  </div>
                  <p className="body-text-md text-color-gray">
                    Choisissez le jour et le créneau qui vous conviennent : nous confirmons votre rendez-vous par téléphone ou par
                    e-mail.
                  </p>
                </div>

                <div className="lamec-card">
                  <form className="lamec-form" id="f-rdv" onSubmit={handleRdvSubmit}>
                    <label className="lamec-label">
                      <span>Nom complet</span>
                      <input
                        className="lamec-field"
                        id="r-nom"
                        placeholder="Votre nom"
                        required
                        type="text"
                        value={rdvNom}
                        onChange={(e) => setRdvNom(e.target.value)}
                      />
                    </label>
                    <label className="lamec-label">
                      <span>Téléphone</span>
                      <input
                        className="lamec-field"
                        id="r-tel"
                        placeholder="+212 6 …"
                        required
                        type="tel"
                        value={rdvTel}
                        onChange={(e) => setRdvTel(e.target.value)}
                      />
                    </label>
                    <label className="lamec-label">
                      <span>E-mail</span>
                      <input
                        className="lamec-field"
                        id="r-mail"
                        placeholder="vous@exemple.ma"
                        type="email"
                        value={rdvMail}
                        onChange={(e) => setRdvMail(e.target.value)}
                      />
                    </label>
                    <label className="lamec-label">
                      <span>Type de rendez-vous</span>
                      <select
                        className="lamec-field"
                        id="r-mode"
                        value={rdvMode}
                        onChange={(e) => setRdvMode(e.target.value)}
                      >
                        <option value="Appel téléphonique">Appel téléphonique</option>
                        <option value="Visioconférence">Visioconférence</option>
                        <option value="Au cabinet (Hay Hassani)">Au cabinet (Hay Hassani)</option>
                      </select>
                    </label>
                    <label className="lamec-label">
                      <span>Date souhaitée</span>
                      <input
                        className="lamec-field"
                        id="r-date"
                        min={minDate}
                        required
                        type="date"
                        value={rdvDate}
                        onChange={(e) => {
                          const dateVal = e.target.value;
                          const dayOfWeek = new Date(dateVal).getDay();
                          if (dayOfWeek === 0 || dayOfWeek === 6) {
                            e.target.setCustomValidity('Merci de choisir un jour en semaine.');
                            e.target.reportValidity();
                          } else {
                            e.target.setCustomValidity('');
                          }
                          setRdvDate(dateVal);
                        }}
                      />
                    </label>

                    <div className="lamec-label">
                      <span>Créneau souhaité</span>
                      <div className="lamec-slots" id="r-slots">
                        {['09:00', '10:00', '11:00', '12:00', '14:30', '15:30', '16:30'].map((slotTime) => (
                          <button
                            key={slotTime}
                            aria-pressed={rdvSlot === slotTime}
                            className="lamec-slot"
                            type="button"
                            onClick={() => {
                              setRdvSlot(slotTime);
                              setRdvSlotError(false);
                            }}
                          >
                            {slotTime}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="lamec-label full">
                      <span>Sujet (facultatif)</span>
                      <textarea
                        className="lamec-field"
                        id="r-msg"
                        placeholder="De quoi souhaitez-vous parler ?"
                        rows={3}
                        value={rdvMsg}
                        onChange={(e) => setRdvMsg(e.target.value)}
                      ></textarea>
                    </label>

                    <div className="full lamec-actions">
                      <button
                        className="primary-button w-variant-c05778f2-d810-fb9a-83e4-ce13c637d0b6 w-inline-block"
                        disabled={rdvSubmitting}
                        type="submit"
                      >
                        <div className="primary-button-text-block">
                          <div className="button-text is-01">
                            {rdvSubmitting ? 'Envoi en cours...' : 'Demander ce rendez-vous'}
                          </div>
                          <div className="button-text is-02">
                            {rdvSubmitting ? 'Envoi en cours...' : 'Demander ce rendez-vous'}
                          </div>
                        </div>
                        <div className="button-icon-block">
                          <div className="button-icon is-01 w-embed">
                            <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                              <path
                                d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                                fill="currentColor"
                              ></path>
                            </svg>
                          </div>
                          <div className="button-icon is-02 w-embed">
                            <svg fill="none" height="9" viewBox="0 0 11 9" width="11" xmlns="http://www.w3.org/2000/svg">
                              <path
                                d="M10.4162 3.62847L7.05964 0.271938C6.90945 0.121751 6.66595 0.121751 6.51576 0.271938C6.36559 0.422114 6.36557 0.665593 6.51573 0.815785L9.79463 4.09539L0.384616 4.09539C0.172199 4.09539 0 4.26759 0 4.48001C0 4.69242 0.172198 4.86462 0.384616 4.86462L9.79617 4.86462L6.51584 8.14424C6.36563 8.29442 6.36562 8.53793 6.51581 8.68812C6.66597 8.83829 6.90944 8.8383 7.05962 8.68815L10.4162 5.33231C10.6439 5.10462 10.7692 4.80154 10.7692 4.48001C10.7692 4.15847 10.6439 3.85539 10.4162 3.62924V3.62847Z"
                                fill="currentColor"
                              ></path>
                            </svg>
                          </div>
                        </div>
                      </button>
                    </div>

                    {rdvSlotError && (
                      <div className="full lamec-result" style={{ borderColor: '#ea384c', marginTop: '1rem' }}>
                        <b>Choisissez un créneau</b>
                        <span>Sélectionnez une heure souhaitée ci-dessus.</span>
                      </div>
                    )}

                    {rdvError && (
                      <div className="full lamec-result" style={{ borderColor: '#ea384c', marginTop: '1rem' }}>
                        <b>Envoi impossible</b>
                        <span>{rdvError}</span>
                      </div>
                    )}

                    {rdvSubmitted && (
                      <div className="full lamec-result" id="r-res">
                        <b>Merci, votre rendez-vous est bien enregistré !</b>
                        <span>
                          Votre demande pour le {rdvDate} à {rdvSlot} a bien été transmise à notre équipe. Nous vous
                          contacterons rapidement pour confirmer ce créneau.
                        </span>
                      </div>
                    )}
                  </form>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Footer Section */}
        <section className="section_footer" id="contact">
          <div className="w-layout-blockcontainer container-full w-container">
            <div className="footer-wrapper">
              <div className="footer-top-wrapper">
                <div className="footer-image-block">
                  <div className="footer-image-overlay"></div>
                </div>
                <div className="footer-top-content">
                  <div className="section-header-block max-width-45">
                    <h2 className="footer-header">Parlons de votre projet ensemble</h2>
                  </div>
                  <a className="footer-icon-block w-inline-block" href="#devis">
                    <div className="w-embed">
                      <svg fill="none" height="80" viewBox="0 0 80 80" width="80" xmlns="http://www.w3.org/2000/svg">
                        <path
                          d="M56.7489 16.0879L29.624 16.0879C28.4103 16.0879 27.4264 17.0718 27.4264 18.2855C27.4264 19.4991 28.4102 20.4829 29.6238 20.483L56.1241 20.4859L18.102 58.5081C17.2437 59.3664 17.2437 60.758 18.102 61.6163C18.9603 62.4746 20.3518 62.4746 21.2101 61.6163L59.2385 23.5879L59.2357 50.0941C59.2355 51.3078 60.2194 52.2918 61.4331 52.2918C62.6467 52.2918 63.6305 51.3081 63.6306 50.0945L63.6335 22.9725C63.6335 21.1324 62.9155 19.4012 61.6163 18.102C60.3171 16.8027 58.5858 16.0848 56.752 16.091L56.7489 16.0879Z"
                          fill="currentColor"
                        ></path>
                      </svg>
                    </div>
                  </a>
                </div>
                <div className="footer-linear"></div>
              </div>

              <div className="footer-bottom-wrapper">
                <div className="footer-line"></div>
                <div className="footer-link-wrapper">
                  <div className="footer-link-block">
                    <div className="footer-link-title">Navigation</div>
                    <div className="footer-link-wrap">
                      <div className="footer-link-flex">
                        <a className="footer-link" href="#top">
                          Accueil
                        </a>
                        <a className="footer-link" href="#cabinet">
                          Le cabinet
                        </a>
                        <a className="footer-link" href="#services">
                          Services
                        </a>
                      </div>
                      <div className="footer-link-flex">
                        <a className="footer-link" href="#simulateur">
                          Simulateur
                        </a>
                        <a className="footer-link" href="#devis">
                          Devis
                        </a>
                        <a className="footer-link" href="#rdv">
                          Rendez-vous
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="footer-link-block">
                    <div className="footer-link-title">Contact</div>
                    <div className="footer-link-wrap">
                      <div className="footer-link-flex">
                        <a
                          className="footer-link"
                          href="https://www.google.com/maps/search/?api=1&query=Ichrak+Center+Hay+Hassani+Casablanca"
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          Lot Diamant Vert, Ichrak Center, B11, Office 35, Hay Hassani, Casablanca
                        </a>
                        <a className="footer-link" href="tel:+212662732532">
                          +212 662 732 532
                        </a>
                        <a className="footer-link" href="mailto:Contact@lameconseil.com">
                          Contact@lameconseil.com
                        </a>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="footer-copyright-wrapper">
                  <p className="footer-cpyright-text">
                    ⓒ2026 La Maison de l’Expertise Comptable SARL (LAMEC) | Tous droits réservés
                  </p>
                  <div className="footer-copyright-wrap">
                    <p className="footer-cpyright-text">
                      Direction agréée par l’Ordre – dossiers supervisés par Khalid LAMHAOUAR, Expert-Comptable Associé, CPA,
                      IFRS Certified, inscrit au Tableau du Conseil de l’Ordre des Experts-Comptables du Maroc.
                    </p>
                  </div>
                </div>
              </div>

              {/* Animated Marquee */}
              <div className="footer-marque-block">
                <div className="marque-wrapper">
                  <div className="marque-wrap">
                    <div className="marque-logo">COMPTABILITÉ</div>
                    <div className="marque-icon w-embed">
                      <svg fill="none" height="28" viewBox="0 0 28 28" width="28" xmlns="http://www.w3.org/2000/svg">
                        <path
                          d="M17 6.05078L21.4248 1.62598L26.374 6.57617L22.4502 10.5H28V17.5H22.4492L26.374 21.4248L21.4248 26.374L17 21.9492V28H10V22.9502L6.5752 26.375L1.62598 21.4248L5.55078 17.5H0V10.5H5.55078L1.62598 6.5752L6.5752 1.625L10 5.0498V0H17V6.05078Z"
                          fill="white"
                        ></path>
                      </svg>
                    </div>
                    <div className="marque-logo">FISCALITÉ</div>
                    <div className="marque-icon w-embed">
                      <svg fill="none" height="28" viewBox="0 0 28 28" width="28" xmlns="http://www.w3.org/2000/svg">
                        <path
                          d="M17 6.05078L21.4248 1.62598L26.374 6.57617L22.4502 10.5H28V17.5H22.4492L26.374 21.4248L21.4248 26.374L17 21.9492V28H10V22.9502L6.5752 26.375L1.62598 21.4248L5.55078 17.5H0V10.5H5.55078L1.62598 6.5752L6.5752 1.625L10 5.0498V0H17V6.05078Z"
                          fill="white"
                        ></path>
                      </svg>
                    </div>
                    <div className="marque-logo">PAIE</div>
                    <div className="marque-icon w-embed">
                      <svg fill="none" height="28" viewBox="0 0 28 28" width="28" xmlns="http://www.w3.org/2000/svg">
                        <path
                          d="M17 6.05078L21.4248 1.62598L26.374 6.57617L22.4502 10.5H28V17.5H22.4492L26.374 21.4248L21.4248 26.374L17 21.9492V28H10V22.9502L6.5752 26.375L1.62598 21.4248L5.55078 17.5H0V10.5H5.55078L1.62598 6.5752L6.5752 1.625L10 5.0498V0H17V6.05078Z"
                          fill="white"
                        ></path>
                      </svg>
                    </div>
                    <div className="marque-logo">CONSEIL</div>
                  </div>
                  <div className="marque-wrap">
                    <div className="marque-logo">AUDIT</div>
                    <div className="marque-icon w-embed">
                      <svg fill="none" height="28" viewBox="0 0 28 28" width="28" xmlns="http://www.w3.org/2000/svg">
                        <path
                          d="M17 6.05078L21.4248 1.62598L26.374 6.57617L22.4502 10.5H28V17.5H22.4492L26.374 21.4248L21.4248 26.374L17 21.9492V28H10V22.9502L6.5752 26.375L1.62598 21.4248L5.55078 17.5H0V10.5H5.55078L1.62598 6.5752L6.5752 1.625L10 5.0498V0H17V6.05078Z"
                          fill="white"
                        ></path>
                      </svg>
                    </div>
                    <div className="marque-logo">CRÉATION</div>
                    <div className="marque-icon w-embed">
                      <svg fill="none" height="28" viewBox="0 0 28 28" width="28" xmlns="http://www.w3.org/2000/svg">
                        <path
                          d="M17 6.05078L21.4248 1.62598L26.374 6.57617L22.4502 10.5H28V17.5H22.4492L26.374 21.4248L21.4248 26.374L17 21.9492V28H10V22.9502L6.5752 26.375L1.62598 21.4248L5.55078 17.5H0V10.5H5.55078L1.62598 6.5752L6.5752 1.625L10 5.0498V0H17V6.05078Z"
                          fill="white"
                        ></path>
                      </svg>
                    </div>
                    <div className="marque-logo">COMPTABILITÉ</div>
                    <div className="marque-icon w-embed">
                      <svg fill="none" height="28" viewBox="0 0 28 28" width="28" xmlns="http://www.w3.org/2000/svg">
                        <path
                          d="M17 6.05078L21.4248 1.62598L26.374 6.57617L22.4502 10.5H28V17.5H22.4492L26.374 21.4248L21.4248 26.374L17 21.9492V28H10V22.9502L6.5752 26.375L1.62598 21.4248L5.55078 17.5H0V10.5H5.55078L1.62598 6.5752L6.5752 1.625L10 5.0498V0H17V6.05078Z"
                          fill="white"
                        ></path>
                      </svg>
                    </div>
                    <div className="marque-logo">FISCALITÉ</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
