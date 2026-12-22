/**
 * Global Configuration for Deployment
 * 
 * LOCAL TESTING: Set API_BASE_URL to window.location.origin (if on same server) or http://localhost:3000
 * DEPLOYMENT: Set API_BASE_URL to your Render URL (e.g., https://your-app.onrender.com)
 */

const CONFIG = {
  // Production Backend URL: Uses current origin (thegreeter.in) so Cloudflare Worker proxies and load-balances
  API_BASE_URL: (typeof window !== 'undefined' && window.location) ? window.location.origin : '',
  ADDITIONAL_API_BASE_URL: null,

  // Google Analytics 4 Measurement ID
  GA_MEASUREMENT_ID: 'G-9TMLX8CMX4'
};

if (typeof window !== 'undefined' && window.location) {
  // Upgrade cached http:// visits on production domain to https:// immediately
  if (window.location.protocol === 'http:' && /^(?:www\.)?thegreeter\.in$/i.test(window.location.hostname)) {
    try {
      window.location.replace('https://' + window.location.host + window.location.pathname + window.location.search + window.location.hash);
    } catch (_) { }
  }
  CONFIG.API_BASE_URL = window.location.origin;
}

window.APP_CONFIG = CONFIG;

// ── Google Analytics 4 (GA4) Automatic Loader ──
(function () {
  const gaId = CONFIG.GA_MEASUREMENT_ID;
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;

  // Only load GA4 if a real measurement ID is provided
  if (gaId && gaId.startsWith('G-') && gaId !== 'G-XXXXXXXXXX') {
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gaId);
    document.head.appendChild(script);

    gtag('js', new Date());
    gtag('config', gaId, {
      send_page_view: true
    });
    console.log('[Analytics] Google Analytics 4 initialized with ID:', gaId);
  }
})();

// ── Global Google Auth Loader (skipped inside generated recipient cards/iframes) ──
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    const isCustomizeRecipientView = window.location.pathname.includes('customize') && params.has('view') && (params.get('_v') === 'c' || !params.has('restore'));
    if (isCustomizeRecipientView || window.self !== window.top) return;
    if (!document.querySelector('script[src*="/assets/auth.js"]')) {
      const authScript = document.createElement('script');
      authScript.src = '/assets/auth.js?v=26';
      authScript.defer = true;
      document.head.appendChild(authScript);
    }
  } catch (_) { }
})();
