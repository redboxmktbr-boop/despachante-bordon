(() => {
  'use strict';

  const attributionKey = 'bordon_attribution_v2';
  const consentKey = 'bordon_measurement_consent_v2';
  const ttl = 30 * 86400000;
  const query = new URLSearchParams(location.search);
  const source = (query.get('utm_source') || '').toLowerCase();
  const medium = (query.get('utm_medium') || '').toLowerCase();
  const paid = /^(cpc|ppc|paid|paid_social|paid_search|ads)$/.test(medium);
  const referrer = document.referrer ? new URL(document.referrer).hostname : '';
  const ownHost = referrer === location.hostname ||
    /(^|\.)despachantebordon\.com\.br$/.test(referrer) ||
    referrer === 'despachante-bordon.vercel.app';
  let origin = 'direct';
  if (['gclid', 'gbraid', 'wbraid'].some(key => Boolean(query.get(key))) ||
      (source === 'google' && paid)) origin = 'google_ads';
  else if (['instagram', 'ig'].includes(source)) origin = paid ? 'instagram_ads' : 'instagram_organic';
  else if (['facebook', 'fb'].includes(source)) origin = paid ? 'facebook_ads' : 'facebook_organic';
  else if (source === 'meta' && paid) origin = 'meta_ads';
  else if (source === 'google' || /(^|\.)google\.(?:com(?:\.br)?|[a-z]{2}|co\.[a-z]{2})$/.test(referrer)) origin = 'google_organic';
  else if (/(^|\.)instagram\.com$/.test(referrer)) origin = 'instagram_organic';
  else if (/(^|\.)facebook\.com$/.test(referrer)) origin = 'facebook_organic';
  else if (source || (referrer && !ownHost)) origin = 'other';

  const messages = {
    google_ads: 'Vim pelo anúncio do Google',
    google_organic: 'Encontrei vocês pesquisando no Google',
    instagram_ads: 'Vim pelo anúncio do Instagram',
    instagram_organic: 'Vim pelo Instagram',
    facebook_ads: 'Vim pelo anúncio do Facebook',
    facebook_organic: 'Vim pelo Facebook',
    meta_ads: 'Vim pelo anúncio nas redes sociais'
  };
  const campaign = query.get('utm_campaign');
  const device = query.get('utm_device');
  const creative = query.get('utm_content');
  const current = {
    origin,
    expires: Date.now() + ttl,
    tags: {
      utm_source: /^(google|instagram|ig|facebook|fb|meta)$/.test(source) ? source : null,
      utm_medium: paid || /^(organic|social|referral)$/.test(medium) ? medium : null,
      utm_campaign: /^(24578005355|24573166746)$/.test(campaign) ? campaign : null,
      utm_device: /^[mct]$/.test(device) ? device : null,
      utm_content: /^[0-9]{6,16}$/.test(creative) ? creative : null,
      utm_term: null
    }
  };
  const containerId = document.currentScript?.dataset.gtmId;
  let attribution = current;
  let measurement = false;
  const links = document.querySelectorAll('a[data-whatsapp]');
  const originalMessages = new Map();

  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  const consentState = granted => ({
    analytics_storage: granted ? 'granted' : 'denied',
    ad_storage: granted ? 'granted' : 'denied',
    ad_user_data: granted ? 'granted' : 'denied',
    ad_personalization: 'denied'
  });
  gtag('consent', 'default', consentState(false));

  function loadTagManager() {
    if (!containerId || !/^GTM-[A-Z0-9]+$/.test(containerId) ||
        document.querySelector('script[src*="googletagmanager.com/gtm.js"]')) return;
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtm.js?id=' + containerId;
    document.head.appendChild(script);
  }

  function updateLinks() {
    for (const link of links) {
      const url = new URL(link.href);
      if (url.hostname !== 'wa.me') continue;
      if (!originalMessages.has(link)) {
        originalMessages.set(link, url.searchParams.get('text') || 'Olá! Gostaria de informações sobre os serviços do Despachante Bordon.');
      }
      const from = messages[attribution.origin];
      url.search = '';
      url.searchParams.set('text', originalMessages.get(link) + (from ? '\n\n' + from + '.' : ''));
      link.href = url.toString();
    }
  }

  window.bordonSetAttributionConsent = granted => {
    measurement = granted === true;
    attribution = current;
    try {
      localStorage.removeItem('bordon_lgpd_ok');
      sessionStorage.removeItem('bordon_ads_params');
      if (!measurement) {
        localStorage.removeItem(attributionKey);
      } else if (current.origin !== 'direct') {
        localStorage.setItem(attributionKey, JSON.stringify(current));
      } else {
        const saved = JSON.parse(localStorage.getItem(attributionKey) || 'null');
        if (saved?.expires > Date.now()) attribution = saved;
        else localStorage.removeItem(attributionKey);
      }
    } catch {
      // O clique continua funcionando quando o navegador bloqueia armazenamento.
    }
    gtag('consent', 'update', consentState(measurement));
    if (measurement) loadTagManager();
    updateLinks();
  };

  function trackClick(event, fields) {
    if (!measurement) return;
    window.dataLayer.push({ event, page_path: location.pathname, ...fields });
  }

  window.bordonTrackWhatsApp = locationName => {
    trackClick('whatsapp_click', {
      lead_origin: attribution.origin,
      lead_channel: 'whatsapp',
      button_location: locationName,
      ...attribution.tags
    });
  };
  window.bordonWhatsAppSource = () => messages[attribution.origin] || '';

  document.addEventListener('click', event => {
    const link = event.target instanceof Element && event.target.closest('a[data-whatsapp], a[data-track="phone"]');
    if (!link) return;
    if (link.hasAttribute('data-whatsapp')) window.bordonTrackWhatsApp(link.dataset.whatsappLocation);
    else trackClick('phone_click', { label: link.dataset.label || 'phone_cta' });
  });

  const banner = document.getElementById('cookie-banner');
  let savedChoice;
  try {
    savedChoice = localStorage.getItem(consentKey);
  } catch {
    // A escolha ainda pode ser aplicada na página atual.
  }
  window.bordonSetAttributionConsent(savedChoice === 'granted');
  if (!banner) return;
  if (savedChoice !== 'granted' && savedChoice !== 'denied') banner.classList.add('show');

  function setChoice(granted) {
    const wasGranted = measurement;
    let saved = false;
    try {
      localStorage.setItem(consentKey, granted ? 'granted' : 'denied');
      saved = true;
    } catch {
      // A escolha ainda pode ser aplicada na página atual.
    }
    window.bordonSetAttributionConsent(granted);
    banner.classList.remove('show');
    if (wasGranted && !granted && saved) location.reload();
  }

  document.getElementById('cookie-accept')?.addEventListener('click', () => setChoice(true));
  document.getElementById('cookie-reject')?.addEventListener('click', () => setChoice(false));
  document.getElementById('cookie-settings')?.addEventListener('click', () => {
    banner.classList.add('show');
    document.getElementById('cookie-reject')?.focus();
  });
})();
