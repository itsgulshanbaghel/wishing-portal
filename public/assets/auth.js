/**
 * Global Google Sign-Up / Sign-In & Account Session Controller for TheGreeter
 * Loaded automatically by /assets/config.js on site pages (skipped in recipient view mode).
 */
(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // Never initialize creator auth or Google One-Tap on live shared wish views or inside preview iframes
  try {
    const params = new URLSearchParams(window.location.search);
    const isSharedView = window.location.pathname.includes('customize') && params.has('view') && (params.get('_v') === 'c' || !params.has('restore'));
    const isInsideIframe = window.self !== window.top;
    if (isSharedView || isInsideIframe || window.__IS_GENERATED_PAGE__) {
      return;
    }
  } catch (_) { }

  const API_BASE = (window.APP_CONFIG && window.APP_CONFIG.API_BASE_URL)
    ? window.APP_CONFIG.API_BASE_URL
    : window.location.origin;

  const state = {
    ready: false,
    enabled: false,
    googleClientId: null,
    authenticated: false,
    user: null,
    welcomeOffer: {
      code: 'WELCOME20',
      discountPercent: 20,
      eligible: false,
      redeemed: false,
      expired: false,
      expiresAt: null,
      remainingMs: 0
    }
  };

  let readyResolve;
  const readyPromise = new Promise(resolve => {
    readyResolve = resolve;
  });

  let gisLoadPromise = null;
  let gisInitialized = false;
  let countdownInterval = null;

  function getLang() {
    const stored = localStorage.getItem('greeter_lang') || localStorage.getItem('lang') || 'en';
    return stored === 'hi' ? 'hi' : 'en';
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>'"]/g, tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag));
  }

  function isRestrictedWebView() {
    const ua = navigator.userAgent || '';
    return /Instagram|FBAN|FBAV|FB_IAB|Line\/|MicroMessenger|Snapchat|BytedanceWebview|Musical_ly|TikTok|; wv\)/i.test(ua);
  }

  function formatRemainingTime(ms) {
    const totalSec = Math.max(0, Math.floor(Number(ms || 0) / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return [hrs, mins, secs].map(v => String(v).padStart(2, '0')).join(':');
  }

  const INR_WELCOME_PRICES = {
    starter: 89,
    pro: 129,
    pro_plus: 199,
    proplus: 199,
    forever: 319,
    infinity: 319,
    lifetime: 319
  };

  function getWelcomeDiscountPercent(plan, currency) {
    const normPlan = String(plan || '').toLowerCase().trim();
    const curr = String(currency || 'INR').toUpperCase().trim();
    if (curr === 'INR') {
      if (normPlan === 'starter') return 10;
      if (normPlan === 'pro') return 13;
      if (['pro_plus', 'proplus', 'forever', 'infinity', 'lifetime'].includes(normPlan)) return 20;
      return 0;
    }
    if (['pro', 'pro_plus', 'proplus', 'forever', 'infinity', 'lifetime'].includes(normPlan)) return 10;
    return 0;
  }

  function applyDiscountClient(amount, currency, plan) {
    const orig = Number(amount || 0);
    if (!orig || orig <= 0) return orig;
    const curr = String(currency || '').toUpperCase();
    const normPlan = plan != null ? String(plan).toLowerCase().trim() : '';
    const pct = plan != null ? getWelcomeDiscountPercent(plan, curr) : 10;
    if (!pct || pct <= 0) return orig;
    if (curr === 'INR' && normPlan && Object.prototype.hasOwnProperty.call(INR_WELCOME_PRICES, normPlan) && orig > INR_WELCOME_PRICES[normPlan]) {
      return INR_WELCOME_PRICES[normPlan];
    }
    const multiplier = (100 - pct) / 100;
    return curr === 'INR'
      ? Math.max(1, Math.round(orig * multiplier))
      : Math.max(0.5, Number((orig * multiplier).toFixed(2)));
  }

  function injectStyles() {
    if (document.getElementById('greeter-auth-styles')) return;
    const style = document.createElement('style');
    style.id = 'greeter-auth-styles';
    style.textContent = `
      .gt-auth-slot { position: relative; display: inline-flex; align-items: center; }
      .gt-signin-btn {
        display: inline-flex; align-items: center; gap: 8px;
        padding: 8px 16px; border-radius: 999px;
        border: 1.5px solid rgba(123, 93, 246, 0.35);
        background: rgba(255, 255, 255, 0.9); color: #1e1b4b;
        font-family: inherit; font-size: 0.88rem; font-weight: 700;
        cursor: pointer; transition: all 0.2s ease; white-space: nowrap;
        box-shadow: 0 2px 10px rgba(123, 93, 246, 0.08);
      }
      .gt-signin-btn:hover { transform: translateY(-1px); border-color: #7b5df6; box-shadow: 0 6px 18px rgba(123, 93, 246, 0.18); }
      body.dark .gt-signin-btn { background: rgba(30, 24, 52, 0.92); color: #f8fafc; border-color: rgba(167, 139, 250, 0.35); }
      .gt-signin-icon { width: 19px; height: 19px; color: #7b5df6; flex-shrink: 0; display: block; }
      body.dark .gt-signin-icon { color: #a78bfa; }
      .gt-offer-dot {
        font-size: 0.68rem; font-weight: 800; padding: 2px 7px; border-radius: 999px;
        background: linear-gradient(135deg, #10b981, #059669); color: #fff; letter-spacing: 0.2px;
      }
      .gt-user-pill {
        display: inline-flex; align-items: center; gap: 8px;
        padding: 4px 12px 4px 5px; border-radius: 999px;
        border: 1.5px solid rgba(123, 93, 246, 0.32);
        background: rgba(255, 255, 255, 0.94); color: #1e1b4b;
        font-family: inherit; font-size: 0.86rem; font-weight: 700;
        cursor: pointer; transition: all 0.2s ease; white-space: nowrap;
      }
      body.dark .gt-user-pill { background: rgba(30, 24, 52, 0.95); color: #f8fafc; border-color: rgba(167, 139, 250, 0.35); }
      .gt-user-pill:hover { border-color: #7b5df6; box-shadow: 0 6px 18px rgba(123, 93, 246, 0.2); }
      .gt-avatar {
        width: 28px; height: 28px; border-radius: 50%; object-fit: cover;
        background: linear-gradient(135deg, #7b5df6, #ff7a2f); color: #fff;
        display: inline-flex; align-items: center; justify-content: center;
        font-size: 0.78rem; font-weight: 800; flex-shrink: 0;
      }
      .gt-user-name { max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gt-user-chevron { font-size: 0.68rem; opacity: 0.7; transition: transform 0.2s; }
      .gt-offer-badge-dot { display: none; }
      .gt-dropdown {
        position: absolute; top: calc(100% + 10px); right: 0; width: 268px;
        background: #ffffff; color: #1e1b4b; border-radius: 18px;
        border: 1px solid rgba(123, 93, 246, 0.18);
        box-shadow: 0 18px 42px rgba(15, 23, 42, 0.18);
        padding: 10px; z-index: 12000; display: none;
        animation: gtFadeIn 0.18s ease;
      }
      .gt-dropdown.open { display: block; }
      body.dark .gt-dropdown { background: #1a152e; color: #f8fafc; border-color: rgba(167, 139, 250, 0.24); box-shadow: 0 18px 44px rgba(0, 0, 0, 0.55); }
      .gt-dd-header { padding: 10px 10px 12px; border-bottom: 1px solid rgba(123, 93, 246, 0.12); margin-bottom: 6px; }
      .gt-dd-name { font-weight: 800; font-size: 0.94rem; }
      .gt-dd-email { font-size: 0.76rem; opacity: 0.7; word-break: break-all; margin-top: 2px; }
      .gt-dd-offer {
        margin-top: 8px; padding: 7px 10px; border-radius: 10px;
        background: rgba(16, 185, 129, 0.12); color: #059669;
        font-size: 0.76rem; font-weight: 800; display: flex; align-items: center; justify-content: space-between;
      }
      body.dark .gt-dd-offer { background: rgba(16, 185, 129, 0.18); color: #34d399; }
      .gt-dd-item {
        display: flex; align-items: center; gap: 10px; width: 100%;
        padding: 10px 12px; border-radius: 12px; border: none; background: transparent;
        color: inherit; font-family: inherit; font-size: 0.88rem; font-weight: 600;
        text-decoration: none; cursor: pointer; text-align: left; transition: background 0.15s;
        box-sizing: border-box;
      }
      .gt-dd-item:hover { background: rgba(123, 93, 246, 0.1); }
      .gt-dd-item.danger { color: #ef4444; }
      .gt-dd-item.danger:hover { background: rgba(239, 68, 68, 0.1); }
      .gt-dd-prefs {
        display: none;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px solid rgba(123, 93, 246, 0.12);
      }
      .gt-mobile-prefs {
        display: none;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        width: 100%;
        padding-top: 12px;
        margin-top: 6px;
        border-top: 1px solid rgba(123, 93, 246, 0.14);
      }
      .gt-pref-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        height: 38px;
        padding: 0 10px;
        border-radius: 12px;
        border: 1px solid rgba(123, 93, 246, 0.18);
        background: rgba(123, 93, 246, 0.06);
        color: inherit;
        font-family: inherit;
        font-size: 0.82rem;
        font-weight: 700;
        cursor: pointer;
        transition: background 0.15s;
      }
      .gt-pref-btn:hover { background: rgba(123, 93, 246, 0.12); }
      body.dark .gt-pref-btn {
        background: rgba(167, 139, 250, 0.1);
        border-color: rgba(167, 139, 250, 0.22);
      }
      .gt-modal-backdrop {
        position: fixed; inset: 0; background: rgba(12, 9, 24, 0.68);
        backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
        display: none; align-items: center; justify-content: center;
        padding: 18px; z-index: 99999;
      }
      .gt-modal-backdrop.open { display: flex; }
      .gt-modal-card {
        width: 100%; max-width: 410px; border-radius: 26px; padding: 22px 22px 22px;
        background: #ffffff; color: #1a1025; position: relative; text-align: center;
        box-shadow: 0 28px 64px rgba(15, 10, 35, 0.35); border: 1px solid rgba(123, 93, 246, 0.2);
        font-family: 'Inter', system-ui, sans-serif; box-sizing: border-box;
      }
      body.dark .gt-modal-card { background: #19132b; color: #f8fafc; border-color: rgba(167, 139, 250, 0.25); }
      .gt-modal-top {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        margin-bottom: 14px;
      }
      .gt-modal-close {
        position: static; flex-shrink: 0; width: 32px; height: 32px;
        border-radius: 50%; border: 1px solid rgba(123, 93, 246, 0.14); background: rgba(123, 93, 246, 0.08);
        color: inherit; cursor: pointer; font-size: 0.92rem; display: flex; align-items: center; justify-content: center;
        transition: background 0.15s;
      }
      .gt-modal-close:hover { background: rgba(123, 93, 246, 0.16); }
      .gt-modal-badge {
        display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px;
        border-radius: 999px; background: rgba(16, 185, 129, 0.13); color: #059669;
        font-size: 0.74rem; font-weight: 800; line-height: 1.25; text-align: left;
      }
      body.dark .gt-modal-badge { color: #34d399; }
      .gt-modal-title { font-size: 1.38rem; font-weight: 800; letter-spacing: -0.02em; line-height: 1.25; margin: 0 0 8px; }
      .gt-modal-sub { font-size: 0.88rem; opacity: 0.76; margin: 0 auto 18px; max-width: 320px; line-height: 1.5; }
      .gt-perks-list {
        text-align: left; margin: 0 0 20px; padding: 14px; border-radius: 18px;
        background: rgba(123, 93, 246, 0.055); border: 1px solid rgba(123, 93, 246, 0.12);
        font-size: 0.84rem; display: grid; gap: 11px;
      }
      body.dark .gt-perks-list { background: rgba(167, 139, 250, 0.08); border-color: rgba(167, 139, 250, 0.16); }
      .gt-perk-row { display: flex; align-items: flex-start; gap: 10px; font-weight: 600; line-height: 1.4; }
      .gt-perk-icon {
        width: 26px; height: 26px; border-radius: 8px; flex-shrink: 0;
        background: rgba(123, 93, 246, 0.1); display: inline-flex; align-items: center; justify-content: center;
        font-size: 0.86rem; margin-top: 1px;
      }
      body.dark .gt-perk-icon { background: rgba(167, 139, 250, 0.16); }
      .gt-gis-wrap { display: flex; justify-content: center; min-height: 44px; margin-bottom: 10px; }
      .gt-redirect-btn {
        width: 100%; padding: 12px 18px; border-radius: 999px;
        border: none; background: #1a73e8;
        color: #ffffff; font-family: inherit; font-size: 0.9rem; font-weight: 700;
        cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 10px;
        box-shadow: 0 4px 14px rgba(26, 115, 232, 0.28);
        transition: all 0.2s;
      }
      .gt-redirect-btn:hover { background: #1558b0; box-shadow: 0 6px 18px rgba(26, 115, 232, 0.36); }
      .gt-redirect-btn:not(.is-subtle) i { color: #ffffff !important; }
      .gt-redirect-btn.is-subtle {
        width: auto; padding: 4px 10px; border: none; background: transparent;
        color: inherit; box-shadow: none;
        font-size: 0.78rem; font-weight: 600; opacity: 0.68;
        text-decoration: underline; text-underline-offset: 3px;
      }
      .gt-redirect-btn.is-subtle:hover { background: transparent; opacity: 1; color: #7b5df6; }
      .gt-redirect-btn.is-subtle i { display: none; }
      .gt-primary-btn {
        width: 100%; padding: 13px 20px; border-radius: 999px; border: none;
        background: linear-gradient(135deg, #7b5df6 0%, #ff7a2f 100%); color: #fff;
        font-family: inherit; font-size: 0.95rem; font-weight: 800; cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center; gap: 8px;
        text-decoration: none; box-sizing: border-box;
      }
      .gt-auth-error { margin-top: 10px; font-size: 0.82rem; color: #ef4444; font-weight: 600; display: none; }
      .navbar .nav-actions .lang-toggle,
      .navbar .nav-actions #langBtn {
        width: 38px; min-width: 38px; height: 38px; padding: 0; border-radius: 50%;
        display: inline-flex; align-items: center; justify-content: center; gap: 0;
      }
      .navbar .nav-actions .lang-toggle span,
      .navbar .nav-actions #langBtn span { display: none !important; }
      .gt-translate-svg { display: block; flex-shrink: 0; }
      .goog-te-banner-frame.skiptranslate,
      iframe.goog-te-banner-frame,
      .VIpgJd-ZVi9od-ORHb-OEVmcd,
      #goog-gt-tt,
      .goog-te-balloon-frame { display: none !important; }
      body { top: 0px !important; }
      .gt-lang-search {
        width: 100%; box-sizing: border-box; padding: 10px 14px; border-radius: 12px;
        border: 1.5px solid rgba(123, 93, 246, 0.22); background: rgba(123, 93, 246, 0.04);
        color: inherit; font-family: inherit; font-size: 0.9rem; margin-bottom: 12px; outline: none;
      }
      .gt-lang-search:focus { border-color: #7b5df6; box-shadow: 0 0 0 3px rgba(123, 93, 246, 0.14); }
      .gt-lang-grid {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px;
        max-height: 290px; overflow-y: auto; text-align: left; padding-right: 2px;
      }
      .gt-lang-item {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        padding: 9px 11px; border-radius: 12px; border: 1px solid rgba(123, 93, 246, 0.16);
        background: rgba(123, 93, 246, 0.04); color: inherit; font-family: inherit;
        cursor: pointer; transition: all 0.15s ease; text-align: left;
      }
      .gt-lang-item:hover { border-color: #7b5df6; background: rgba(123, 93, 246, 0.1); }
      .gt-lang-item.active { border-color: #7b5df6; background: rgba(123, 93, 246, 0.14); }
      .gt-lang-native { font-size: 0.88rem; font-weight: 700; display: block; line-height: 1.2; }
      .gt-lang-en { font-size: 0.72rem; opacity: 0.68; display: block; margin-top: 2px; }
      .gt-lang-check { color: #7b5df6; font-size: 0.82rem; flex-shrink: 0; }
      body.dark .gt-lang-item { background: rgba(167, 139, 250, 0.08); border-color: rgba(167, 139, 250, 0.2); }
      body.dark .gt-lang-item.active { border-color: #a78bfa; background: rgba(167, 139, 250, 0.2); }
      body.dark .gt-lang-check { color: #a78bfa; }
      @keyframes gtFadeIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
      .navbar .nav-links a,
      .navbar .nav-links .nav-drop-btn { white-space: nowrap; }
      @media (max-width: 1140px) {
        .navbar { padding: 10px 18px !important; gap: 10px !important; }
        .navbar .nav-links { gap: 14px !important; }
        .navbar .nav-links a { font-size: 0.9rem !important; }
      }
      @media (max-width: 980px) {
        .navbar { padding: 10px 16px !important; z-index: 10001 !important; }
        .navbar .mobile-menu-btn { display: inline-flex !important; }
        .navbar .nav-links {
          display: none !important;
          position: absolute !important;
          top: calc(100% + 10px) !important;
          left: 0 !important;
          right: 0 !important;
          width: 100% !important;
          flex-direction: column !important;
          padding: 10px 12px 12px !important;
          border-radius: 22px !important;
          gap: 2px !important;
          background: #ffffff !important;
          border: 1px solid rgba(123, 93, 246, 0.22) !important;
          box-shadow: 0 22px 50px rgba(20, 12, 46, 0.18), 0 4px 12px rgba(123, 93, 246, 0.08) !important;
          z-index: 1100 !important;
          box-sizing: border-box !important;
        }
        body.dark .navbar .nav-links {
          background: #19132b !important;
          border-color: rgba(167, 139, 250, 0.28) !important;
          box-shadow: 0 24px 54px rgba(0, 0, 0, 0.6) !important;
        }
        .navbar .nav-links.show {
          display: flex !important;
          opacity: 1 !important;
          transform: translateY(0) !important;
          pointer-events: auto !important;
        }
        .navbar .nav-links.show > a,
        .navbar .nav-links.show .nav-drop-btn {
          display: flex !important;
          align-items: center !important;
          justify-content: space-between !important;
          padding: 12px 14px !important;
          border-radius: 12px !important;
          width: 100% !important;
          box-sizing: border-box !important;
          text-align: left !important;
        }
      }
      @media (max-width: 640px) {
        .navbar {
          padding: 8px 14px !important; min-height: 54px !important; gap: 10px !important;
          border: 1px solid rgba(123, 93, 246, 0.18) !important;
          box-shadow: 0 8px 26px rgba(20, 12, 46, 0.08), 0 1px 3px rgba(123, 93, 246, 0.06) !important;
        }
        body.dark .navbar {
          border-color: rgba(167, 139, 250, 0.25) !important;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45) !important;
        }
        .navbar .logo { flex-shrink: 0 !important; overflow: visible !important; }
        .navbar .logo img { height: 35px !important; width: auto !important; max-width: none !important; }
        .navbar .nav-actions { gap: 8px !important; flex-shrink: 1 !important; min-width: 0 !important; }
        .navbar .nav-actions .lang-toggle,
        .navbar .nav-actions #langBtn { display: none !important; }
        .navbar .nav-actions .mode-toggle,
        .navbar .nav-actions #themeToggle,
        .navbar .mobile-menu-btn {
          display: inline-flex !important;
          width: 36px !important;
          min-width: 36px !important;
          height: 36px !important;
          padding: 0 !important;
          border-radius: 50% !important;
          background: rgba(123, 93, 246, 0.08) !important;
          border: 1px solid rgba(123, 93, 246, 0.14) !important;
          box-shadow: none !important;
          justify-content: center !important;
          align-items: center !important;
          flex-shrink: 0 !important;
          font-size: 0.94rem !important;
        }
        .navbar .nav-actions #themeToggle span { display: none !important; }
        body.dark .navbar .nav-actions .mode-toggle,
        body.dark .navbar .nav-actions #themeToggle,
        body.dark .navbar .mobile-menu-btn {
          background: rgba(167, 139, 250, 0.14) !important;
          border-color: rgba(167, 139, 250, 0.24) !important;
        }
        .gt-signin-btn {
          width: 36px !important;
          min-width: 36px !important;
          height: 36px !important;
          padding: 0 !important;
          gap: 0 !important;
          border-radius: 50% !important;
          justify-content: center !important;
          font-size: 0.95rem !important;
          background: rgba(123, 93, 246, 0.08) !important;
          border: 1px solid rgba(123, 93, 246, 0.14) !important;
          box-shadow: none !important;
        }
        .gt-signin-icon { width: 23px !important; height: 23px !important; }
        .gt-signin-btn span,
        .gt-offer-dot { display: none !important; }
        body.dark .gt-signin-btn {
          background: rgba(123, 93, 246, 0.2) !important;
          border-color: rgba(167, 139, 250, 0.35) !important;
          color: #f8fafc !important;
        }
        .gt-offer-dot { display: none !important; }
        .gt-user-pill {
          position: relative !important;
          width: 36px !important;
          height: 36px !important;
          padding: 2px !important;
          gap: 0 !important;
          border-radius: 50% !important;
          background: linear-gradient(135deg, #7b5df6 0%, #ff7a2f 100%) !important;
          border: none !important;
          box-shadow: 0 3px 10px rgba(123, 93, 246, 0.24) !important;
          justify-content: center !important;
        }
        .gt-avatar {
          width: 100% !important;
          height: 100% !important;
          border: 2px solid #ffffff !important;
          font-size: 0.76rem !important;
          box-sizing: border-box !important;
        }
        body.dark .gt-avatar { border-color: #161029 !important; }
        .gt-offer-badge-dot {
          display: block;
          position: absolute;
          top: -1px;
          right: -1px;
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: #10b981;
          border: 1.5px solid #ffffff;
          box-shadow: 0 1px 4px rgba(16, 185, 129, 0.5);
        }
        body.dark .gt-offer-badge-dot { border-color: #161029; }
        .gt-user-name,
        .gt-user-chevron { display: none !important; }
        .gt-dd-prefs,
        .gt-mobile-prefs { display: grid !important; }
        .navbar .nav-links.show {
          padding: 10px 12px 12px !important;
          border-radius: 22px !important;
          gap: 2px !important;
          text-align: left !important;
          box-sizing: border-box !important;
          background: #ffffff !important;
          border: 1px solid rgba(123, 93, 246, 0.22) !important;
          box-shadow: 0 22px 50px rgba(20, 12, 46, 0.18), 0 4px 12px rgba(123, 93, 246, 0.08) !important;
          max-height: calc(100vh - 90px) !important;
          overflow-y: auto !important;
          overflow-x: hidden !important;
        }
        body.dark .navbar .nav-links.show {
          background: #19132b !important;
          border-color: rgba(167, 139, 250, 0.28) !important;
          box-shadow: 0 24px 54px rgba(0, 0, 0, 0.6) !important;
        }
        .navbar .nav-links.show > a,
        .navbar .nav-links.show .nav-drop-btn {
          display: flex !important;
          align-items: center !important;
          justify-content: space-between !important;
          padding: 12px 14px !important;
          border-radius: 12px !important;
          font-size: 0.95rem !important;
          font-weight: 600 !important;
          text-align: left !important;
          width: 100% !important;
          box-sizing: border-box !important;
          transition: background 0.15s ease !important;
        }
        .navbar .nav-links.show > a::after,
        .navbar .nav-links.show > a::before {
          content: none !important;
          display: none !important;
        }
        .navbar .nav-links.show > a:hover,
        .navbar .nav-links.show .nav-drop-btn:hover { background: rgba(123, 93, 246, 0.08) !important; }
        .gt-mobile-prefs { padding: 10px 2px 0 !important; margin-top: 6px !important; }
        .gt-dropdown { width: min(284px, calc(100vw - 24px)) !important; }
        .gt-modal-card { padding: 18px 16px 20px; border-radius: 22px; }
        .gt-modal-title { font-size: 1.26rem; }
      }
      @media (max-width: 380px) {
        .navbar { padding: 7px 12px !important; gap: 8px !important; }
        .navbar .logo img { height: 31px !important; }
        .navbar .nav-actions { gap: 6px !important; }
        .navbar .nav-actions .mode-toggle,
        .navbar .nav-actions #themeToggle,
        .navbar .mobile-menu-btn,
        .gt-user-pill,
        .gt-signin-btn {
          width: 34px !important;
          min-width: 34px !important;
          height: 34px !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function loadGisScript() {
    if (gisLoadPromise) return gisLoadPromise;
    gisLoadPromise = new Promise((resolve, reject) => {
      if (window.google && window.google.accounts && window.google.accounts.id) {
        return resolve();
      }
      const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
      if (existing) {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script')));
        return;
      }
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Failed to load Google Sign-In script'));
      document.head.appendChild(s);
    });
    return gisLoadPromise;
  }

  async function syncLocalWebsites() {
    if (!state.authenticated) return { claimed: [] };
    try {
      const items = [];
      const seen = new Set();

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('creator_pin_')) {
          const siteId = key.replace('creator_pin_', '').trim();
          const pin = localStorage.getItem(key);
          if (siteId && pin && !seen.has(siteId)) {
            seen.add(siteId);
            items.push({ websiteId: siteId, pin });
          }
        }
      }

      if (items.length === 0) return { claimed: [] };
      const syncMarker = `gt_synced_${state.user.id}_${items.map(x => x.websiteId).sort().join(',')}`;
      if (sessionStorage.getItem(syncMarker) === '1') return { claimed: [] };

      const res = await fetch(`${API_BASE}/api/account/claim-websites`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items })
      });
      if (res.ok) {
        sessionStorage.setItem(syncMarker, '1');
        return await res.json();
      }
    } catch (_) { }
    return { claimed: [] };
  }

  function persistStateCache() {
    try {
      sessionStorage.setItem('greeter_auth_cache', JSON.stringify({
        authenticated: state.authenticated,
        user: state.user,
        welcomeOffer: state.welcomeOffer,
        ts: Date.now()
      }));
    } catch (_) { }
  }

  function emitStateChange() {
    persistStateCache();
    renderNavbarSlot();
    interceptLangControls();
    const savedTranslate = getSelectedTranslateLang();
    if (savedTranslate && savedTranslate !== 'en') {
      setGoogTransCookie(savedTranslate);
      ensureGoogleTranslateElement(savedTranslate);
    } else {
      setGoogTransCookie('en');
      try {
        localStorage.removeItem('greeter_translate_lang');
        localStorage.setItem('greeter_lang', 'en');
      } catch (_) { }
    }
    startOfferCountdownTicker();
    window.dispatchEvent(new CustomEvent('greeterAuthChanged', { detail: { ...state } }));
  }

  async function handleGoogleCredential(response) {
    const errEl = document.getElementById('gtAuthError');
    if (errEl) errEl.style.display = 'none';
    if (!response || !response.credential) return;

    try {
      const res = await fetch(`${API_BASE}/api/auth/google`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: response.credential })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Google Sign-In failed');
      }

      state.authenticated = true;
      state.user = data.user;
      state.welcomeOffer = data.welcomeOffer || state.welcomeOffer;
      closeSignInModal();
      emitStateChange();
      if (typeof window._gtTrackEvent === 'function') {
        window._gtTrackEvent(data.isNewUser ? 'google_signup_success' : 'google_login_success', { method: 'gis_popup' });
      }
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Sign-in failed. Try the browser redirect button below.';
        errEl.style.display = 'block';
      }
    }
  }

  async function ensureGisInitialized() {
    if (!state.enabled || !state.googleClientId || isRestrictedWebView()) return false;
    try {
      await loadGisScript();
      if (!gisInitialized && window.google?.accounts?.id) {
        window.google.accounts.id.initialize({
          client_id: state.googleClientId,
          callback: handleGoogleCredential,
          auto_select: false,
          cancel_on_tap_outside: true,
          ux_mode: 'popup'
        });
        gisInitialized = true;
      }
      return gisInitialized;
    } catch (_) {
      return false;
    }
  }

  function startRedirectFlow(customReturnTo) {
    try {
      window.dispatchEvent(new CustomEvent('greeterBeforeAuthRedirect'));
    } catch (_) { }
    const returnTo = customReturnTo || (window.location.pathname + window.location.search);
    window.location.href = `${API_BASE}/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`;
  }

  function ensureModalExists() {
    if (document.getElementById('gtAuthModal')) return;
    const modal = document.createElement('div');
    modal.id = 'gtAuthModal';
    modal.className = 'gt-modal-backdrop';
    modal.innerHTML = `
      <div class="gt-modal-card" role="dialog" aria-modal="true" aria-labelledby="gtModalTitle">
        <div class="gt-modal-top">
          <div class="gt-modal-badge" id="gtModalBadge">🎁 Up to 20% OFF First Wish · 48h Offer</div>
          <button type="button" class="gt-modal-close" id="gtModalCloseBtn" aria-label="Close"><i class="fas fa-times"></i></button>
        </div>
        <h3 class="gt-modal-title" id="gtModalTitle">Sign in to TheGreeter</h3>
        <p class="gt-modal-sub" id="gtModalSub">Save your surprise websites &amp; drafts across every device and unlock your Welcome discount.</p>
        <div class="gt-perks-list" id="gtModalPerks">
          <div class="gt-perk-row"><span class="gt-perk-icon">✨</span><span id="gtPerk1">Get up to 20% OFF your first wish (valid 48h)</span></div>
          <div class="gt-perk-row"><span class="gt-perk-icon">☁️</span><span id="gtPerk2">Sync drafts &amp; websites across mobile &amp; laptop</span></div>
          <div class="gt-perk-row"><span class="gt-perk-icon">🔓</span><span id="gtPerk3">Edit anytime without memorizing Edit PINs</span></div>
        </div>
        <div id="gtStandardAuthArea">
          <div class="gt-gis-wrap" id="gtGisButtonContainer"></div>
          <button type="button" class="gt-redirect-btn" id="gtRedirectFallbackBtn">
            <i class="fab fa-google" style="color:#4285F4;"></i>
            <span id="gtRedirectBtnLabel">Continue with Google (Full Page)</span>
          </button>
        </div>
        <div id="gtWebViewNoticeArea" style="display:none; text-align:left; background:rgba(245,158,11,0.1); border:1px solid rgba(245,158,11,0.35); padding:14px; border-radius:16px;">
          <div style="font-weight:800; font-size:0.9rem; margin-bottom:6px; color:#d97706;">Open in Chrome or Safari to Sign In</div>
          <p style="font-size:0.82rem; line-height:1.45; margin:0 0 12px; opacity:0.88;">
            Google blocks sign-in inside embedded social media browsers (Instagram/WhatsApp). Copy this link and open it in Chrome or Safari:
          </p>
          <button type="button" class="gt-primary-btn" id="gtCopyWebViewLinkBtn" style="margin-bottom:8px;">
            <i class="fas fa-copy"></i> <span>Copy Link &amp; Open in Browser</span>
          </button>
        </div>
        <div class="gt-auth-error" id="gtAuthError"></div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('gtModalCloseBtn').addEventListener('click', closeSignInModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeSignInModal();
    });
  }

  async function openSignInModal(opts = {}) {
    injectStyles();
    ensureModalExists();
    const isHi = getLang() === 'hi';
    const modal = document.getElementById('gtAuthModal');
    const titleEl = document.getElementById('gtModalTitle');
    const subEl = document.getElementById('gtModalSub');
    const badgeEl = document.getElementById('gtModalBadge');
    const p1 = document.getElementById('gtPerk1');
    const p2 = document.getElementById('gtPerk2');
    const p3 = document.getElementById('gtPerk3');
    const redirLabel = document.getElementById('gtRedirectBtnLabel');
    const errEl = document.getElementById('gtAuthError');
    if (errEl) errEl.style.display = 'none';

    if (badgeEl) badgeEl.textContent = isHi ? '🎁 पहले सरप्राइज़ पर 20% तक छूट · 48h ऑफर' : '🎁 Up to 20% OFF First Wish · 48h Offer';
    if (titleEl) titleEl.textContent = opts.title || (isHi ? 'Google से साइन इन करें' : 'Sign in to TheGreeter');
    if (subEl) subEl.textContent = opts.reason || (isHi ? 'अपनी सभी विशिंग वेबसाइट्स और ड्राफ्ट्स हर डिवाइस पर सेव रखें।' : 'Save your surprise websites & drafts across every device and unlock your Welcome discount.');
    if (p1) p1.textContent = isHi ? 'पहली वेबसाइट पर 20% तक छूट (48 घंटे मान्य)' : 'Get up to 20% OFF your first wish (valid 48h)';
    if (p2) p2.textContent = isHi ? 'मोबाइल और लैपटॉप पर ड्राफ्ट्स सिंक करें' : 'Sync drafts & websites across mobile & laptop';
    if (p3) p3.textContent = isHi ? 'बिना Edit PIN याद रखे कभी भी एडिट करें' : 'Edit anytime without memorizing Edit PINs';
    if (redirLabel) redirLabel.textContent = isHi ? 'Google से जारी रखें' : 'Continue with Google';

    const stdArea = document.getElementById('gtStandardAuthArea');
    const wvArea = document.getElementById('gtWebViewNoticeArea');
    const gisContainer = document.getElementById('gtGisButtonContainer');
    const redirBtn = document.getElementById('gtRedirectFallbackBtn');
    const copyWvBtn = document.getElementById('gtCopyWebViewLinkBtn');

    if (isRestrictedWebView()) {
      stdArea.style.display = 'none';
      wvArea.style.display = 'block';
      if (copyWvBtn) {
        copyWvBtn.onclick = () => {
          const url = window.location.href;
          if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(url).then(() => {
              copyWvBtn.innerHTML = '<i class="fas fa-check"></i> <span>Copied! Paste in Chrome/Safari</span>';
            }).catch(() => { });
          }
          if (/Android/i.test(navigator.userAgent)) {
            const stripped = url.replace(/^https?:\/\//i, '');
            window.location.href = `intent://${stripped}#Intent;scheme=https;package=com.android.chrome;end`;
          }
        };
      }
    } else {
      stdArea.style.display = 'block';
      wvArea.style.display = 'none';
      if (redirBtn) {
        redirBtn.onclick = () => startRedirectFlow(opts.returnTo);
      }

      let gisRendered = false;
      if (gisContainer) {
        gisContainer.innerHTML = '';
        gisContainer.style.display = 'flex';
        if (state.enabled && state.googleClientId) {
          const ok = await ensureGisInitialized();
          if (ok && window.google?.accounts?.id) {
            const isDark = document.body.classList.contains('dark');
            window.google.accounts.id.renderButton(gisContainer, {
              type: 'standard',
              theme: isDark ? 'filled_black' : 'filled_blue',
              size: 'large',
              text: 'continue_with',
              shape: 'pill',
              width: Math.min(300, Math.max(240, window.innerWidth - 76))
            });
            gisRendered = true;
          } else {
            gisContainer.style.display = 'none';
          }
        } else {
          gisContainer.innerHTML = '<div style="font-size:0.82rem;opacity:0.75;">Google Sign-In is ready once Client ID is configured.</div>';
        }
      }
      if (redirBtn) {
        redirBtn.classList.toggle('is-subtle', gisRendered);
        if (redirLabel) {
          redirLabel.textContent = gisRendered
            ? (isHi ? 'समस्या हो रही है? पूरे पेज पर साइन इन करें' : 'Having trouble? Use full-page sign in')
            : (isHi ? 'Google से जारी रखें' : 'Continue with Google');
        }
      }
    }

    modal.classList.add('open');
  }

  function closeSignInModal() {
    const modal = document.getElementById('gtAuthModal');
    if (modal) modal.classList.remove('open');
  }

  async function signOut() {
    try {
      await fetch(`${API_BASE}/api/auth/logout`, { method: 'POST', credentials: 'include' });
    } catch (_) { }
    state.authenticated = false;
    state.user = null;
    state.welcomeOffer = {
      code: 'WELCOME20',
      discountPercent: 20,
      eligible: false,
      redeemed: false,
      expired: false,
      expiresAt: null,
      remainingMs: 0
    };
    try { sessionStorage.removeItem('greeter_auth_cache'); } catch (_) { }
    emitStateChange();
    if (window.location.pathname.includes('dashboard')) {
      window.location.reload();
    }
  }

  function renderNavbarSlot() {
    injectStyles();
    const isHi = getLang() === 'hi';
    let slot = document.getElementById('greeterAuthSlot');
    const legacyBtn = document.getElementById('signinBtn');

    if (!slot && legacyBtn && legacyBtn.parentNode) {
      slot = document.createElement('div');
      slot.id = 'greeterAuthSlot';
      slot.className = 'gt-auth-slot';

      // Keep a hidden #signinBtn shim so inline legacy i18n scripts never crash or pop "coming soon"
      const shim = document.createElement('span');
      shim.id = 'signinBtn';
      shim.style.display = 'none';
      shim.setAttribute('aria-hidden', 'true');
      legacyBtn.parentNode.replaceChild(slot, legacyBtn);
      slot.appendChild(shim);

      if (!shim._gtObserved) {
        shim._gtObserved = true;
        new MutationObserver(() => renderNavbarSlot()).observe(shim, { childList: true, characterData: true, subtree: true });
      }
    }

    if (!slot) return;

    const shim = slot.querySelector('#signinBtn');
    Array.from(slot.children).forEach(ch => {
      if (ch !== shim) ch.remove();
    });

    if (state.authenticated && state.user) {
      const firstName = (state.user.name || state.user.email || 'Account').split(' ')[0];
      const initial = (firstName[0] || 'G').toUpperCase();
      const avatarHtml = state.user.avatarUrl
        ? `<img src="${escapeHtml(state.user.avatarUrl)}" alt="${escapeHtml(firstName)}" class="gt-avatar" referrerpolicy="no-referrer">`
        : `<span class="gt-avatar">${escapeHtml(initial)}</span>`;

      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'gt-user-pill';
      pill.id = 'gtUserMenuBtn';
      pill.setAttribute('aria-label', firstName + ' account menu');
      const offerDotHtml = state.welcomeOffer?.eligible
        ? '<span class="gt-offer-badge-dot" aria-hidden="true"></span>'
        : '';
      pill.innerHTML = `${avatarHtml}<span class="gt-user-name">${escapeHtml(firstName)}</span><i class="fas fa-chevron-down gt-user-chevron"></i>${offerDotHtml}`;

      const dd = document.createElement('div');
      dd.className = 'gt-dropdown';
      dd.id = 'gtUserDropdown';

      const offerBanner = state.welcomeOffer?.eligible
        ? `<div class="gt-dd-offer"><span>🎁 Up to 20% OFF First Wish</span><span data-gt-offer-timer>${formatRemainingTime(state.welcomeOffer.remainingMs)}</span></div>`
        : '';

      dd.innerHTML = `
        <div class="gt-dd-header">
          <div class="gt-dd-name">${escapeHtml(state.user.name || firstName)}</div>
          <div class="gt-dd-email">${escapeHtml(state.user.email || '')}</div>
          ${offerBanner}
        </div>
        <a href="/dashboard" class="gt-dd-item"><i class="fas fa-th-large" style="color:#7b5df6;"></i><span>${isHi ? 'मेरा डैशबोर्ड' : 'My Dashboard'}</span></a>
        <a href="/create" class="gt-dd-item"><i class="fas fa-magic" style="color:#ff7a2f;"></i><span>${isHi ? 'नया सरप्राइज़ बनाएं' : 'Create New Wish'}</span></a>
        <a href="/edit" class="gt-dd-item"><i class="fas fa-edit" style="color:#10b981;"></i><span>${isHi ? 'वेबसाइट एडिट करें' : 'Edit a Website'}</span></a>
        <button type="button" class="gt-dd-item danger" id="gtLogoutBtn"><i class="fas fa-sign-out-alt"></i><span>${isHi ? 'साइन आउट' : 'Sign Out'}</span></button>
        <div class="gt-dd-prefs">
          <button type="button" class="gt-pref-btn" data-gt-pref="lang"><i class="fas fa-globe"></i><span></span></button>
          <button type="button" class="gt-pref-btn" data-gt-pref="theme"><i class="fas fa-moon"></i><span></span></button>
        </div>
      `;

      slot.appendChild(pill);
      slot.appendChild(dd);

      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        document.querySelectorAll('.navbar .nav-links.show').forEach(el => el.classList.remove('show'));
        dd.classList.toggle('open');
        if (dd.classList.contains('open')) {
          syncPrefButtons();
          dd.style.left = 'auto';
          dd.style.right = '0px';
          const rect = dd.getBoundingClientRect();
          if (rect.left < 12) {
            const shift = Math.min(12 - rect.left, Math.max(0, window.innerWidth - 12 - rect.right));
            dd.style.right = `${-Math.round(shift)}px`;
          }
        }
      });
      dd.querySelector('#gtLogoutBtn')?.addEventListener('click', () => {
        dd.classList.remove('open');
        signOut();
      });
      bindPrefButtons(dd);
    } else {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gt-signin-btn';
      btn.id = 'gtOpenSignInBtn';
      btn.title = isHi ? 'साइन इन करें' : 'Sign in';
      btn.setAttribute('aria-label', btn.title);
      btn.innerHTML = `<svg class="gt-signin-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10.5" stroke="currentColor" stroke-width="1.75"/><circle cx="12" cy="8.7" r="3.8" fill="currentColor"/><path d="M5.6 17.44C6.8 14.9 9.2 14 12 14C14.8 14 17.2 14.9 18.4 17.44A8.4 8.4 0 0 1 5.6 17.44Z" fill="currentColor"/></svg><span>${isHi ? 'साइन इन' : 'Sign in'}</span><span class="gt-offer-dot">Up to 20%</span>`;
      btn.addEventListener('click', () => openSignInModal());
      slot.appendChild(btn);
    }
    ensureMobileNavPrefs();
    syncPrefButtons();
  }

  const GT_LANGUAGES = [
    { code: 'en', native: 'English', en: 'Original' },
    { code: 'hi', native: 'हिन्दी', en: 'Hindi' },
    { code: 'es', native: 'Español', en: 'Spanish' },
    { code: 'fr', native: 'Français', en: 'French' },
    { code: 'de', native: 'Deutsch', en: 'German' },
    { code: 'ar', native: 'العربية', en: 'Arabic' },
    { code: 'pt', native: 'Português', en: 'Portuguese' },
    { code: 'bn', native: 'বাংলা', en: 'Bengali' },
    { code: 'ta', native: 'தமிழ்', en: 'Tamil' },
    { code: 'te', native: 'తెలుగు', en: 'Telugu' },
    { code: 'mr', native: 'मराठी', en: 'Marathi' },
    { code: 'gu', native: 'ગુજરાતી', en: 'Gujarati' },
    { code: 'kn', native: 'ಕನ್ನಡ', en: 'Kannada' },
    { code: 'ml', native: 'മലയാളം', en: 'Malayalam' },
    { code: 'pa', native: 'ਪੰਜਾਬੀ', en: 'Punjabi' },
    { code: 'or', native: 'ଓଡ଼ିଆ', en: 'Odia' },
    { code: 'as', native: 'অসমীয়া', en: 'Assamese' },
    { code: 'ur', native: 'اردو', en: 'Urdu' },
    { code: 'zh-CN', native: '简体中文', en: 'Chinese (Simplified)' },
    { code: 'zh-TW', native: '繁體中文', en: 'Chinese (Traditional)' },
    { code: 'ja', native: '日本語', en: 'Japanese' },
    { code: 'ko', native: '한국어', en: 'Korean' },
    { code: 'ru', native: 'Русский', en: 'Russian' },
    { code: 'it', native: 'Italiano', en: 'Italian' },
    { code: 'id', native: 'Bahasa Indonesia', en: 'Indonesian' },
    { code: 'tr', native: 'Türkçe', en: 'Turkish' },
    { code: 'nl', native: 'Nederlands', en: 'Dutch' },
    { code: 'vi', native: 'Tiếng Việt', en: 'Vietnamese' },
    { code: 'th', native: 'ไทย', en: 'Thai' },
    { code: 'af', native: 'Afrikaans', en: 'Afrikaans' },
    { code: 'sq', native: 'Shqip', en: 'Albanian' },
    { code: 'am', native: 'አማርኛ', en: 'Amharic' },
    { code: 'hy', native: 'Հայերեն', en: 'Armenian' },
    { code: 'az', native: 'Azərbaycan', en: 'Azerbaijani' },
    { code: 'eu', native: 'Euskara', en: 'Basque' },
    { code: 'be', native: 'Беларуская', en: 'Belarusian' },
    { code: 'bs', native: 'Bosanski', en: 'Bosnian' },
    { code: 'bg', native: 'Български', en: 'Bulgarian' },
    { code: 'ca', native: 'Català', en: 'Catalan' },
    { code: 'ceb', native: 'Cebuano', en: 'Cebuano' },
    { code: 'ny', native: 'Chichewa', en: 'Chichewa' },
    { code: 'co', native: 'Corsu', en: 'Corsican' },
    { code: 'hr', native: 'Hrvatski', en: 'Croatian' },
    { code: 'cs', native: 'Čeština', en: 'Czech' },
    { code: 'da', native: 'Dansk', en: 'Danish' },
    { code: 'eo', native: 'Esperanto', en: 'Esperanto' },
    { code: 'et', native: 'Eesti', en: 'Estonian' },
    { code: 'tl', native: 'Filipino', en: 'Filipino' },
    { code: 'fi', native: 'Suomi', en: 'Finnish' },
    { code: 'fy', native: 'Frysk', en: 'Frisian' },
    { code: 'gl', native: 'Galego', en: 'Galician' },
    { code: 'ka', native: 'ქართული', en: 'Georgian' },
    { code: 'el', native: 'Ελληνικά', en: 'Greek' },
    { code: 'ht', native: 'Kreyòl Ayisyen', en: 'Haitian Creole' },
    { code: 'ha', native: 'Hausa', en: 'Hausa' },
    { code: 'haw', native: 'ʻŌlelo Hawaiʻi', en: 'Hawaiian' },
    { code: 'iw', native: 'עברית', en: 'Hebrew' },
    { code: 'hmn', native: 'Hmoob', en: 'Hmong' },
    { code: 'hu', native: 'Magyar', en: 'Hungarian' },
    { code: 'is', native: 'Íslenska', en: 'Icelandic' },
    { code: 'ig', native: 'Igbo', en: 'Igbo' },
    { code: 'ga', native: 'Gaeilge', en: 'Irish' },
    { code: 'jw', native: 'Basa Jawa', en: 'Javanese' },
    { code: 'kk', native: 'Қазақша', en: 'Kazakh' },
    { code: 'km', native: 'ខ្មែរ', en: 'Khmer' },
    { code: 'rw', native: 'Kinyarwanda', en: 'Kinyarwanda' },
    { code: 'ku', native: 'Kurdî', en: 'Kurdish' },
    { code: 'ky', native: 'Кыргызча', en: 'Kyrgyz' },
    { code: 'lo', native: 'ລາວ', en: 'Lao' },
    { code: 'la', native: 'Latina', en: 'Latin' },
    { code: 'lv', native: 'Latviešu', en: 'Latvian' },
    { code: 'lt', native: 'Lietuvių', en: 'Lithuanian' },
    { code: 'lb', native: 'Lëtzebuergesch', en: 'Luxembourgish' },
    { code: 'mk', native: 'Македонски', en: 'Macedonian' },
    { code: 'mg', native: 'Malagasy', en: 'Malagasy' },
    { code: 'ms', native: 'Bahasa Melayu', en: 'Malay' },
    { code: 'mt', native: 'Malti', en: 'Maltese' },
    { code: 'mi', native: 'Māori', en: 'Maori' },
    { code: 'mn', native: 'Монгол', en: 'Mongolian' },
    { code: 'my', native: 'မြန်မာ', en: 'Myanmar (Burmese)' },
    { code: 'ne', native: 'नेपाली', en: 'Nepali' },
    { code: 'no', native: 'Norsk', en: 'Norwegian' },
    { code: 'ps', native: 'پښتو', en: 'Pashto' },
    { code: 'fa', native: 'فارسی', en: 'Persian' },
    { code: 'pl', native: 'Polski', en: 'Polish' },
    { code: 'ro', native: 'Română', en: 'Romanian' },
    { code: 'sm', native: 'Gagana Samoa', en: 'Samoan' },
    { code: 'gd', native: 'Gàidhlig', en: 'Scots Gaelic' },
    { code: 'sr', native: 'Српски', en: 'Serbian' },
    { code: 'st', native: 'Sesotho', en: 'Sesotho' },
    { code: 'sn', native: 'ChiShona', en: 'Shona' },
    { code: 'sd', native: 'سنڌي', en: 'Sindhi' },
    { code: 'si', native: 'සිංහල', en: 'Sinhala' },
    { code: 'sk', native: 'Slovenčina', en: 'Slovak' },
    { code: 'sl', native: 'Slovenščina', en: 'Slovenian' },
    { code: 'so', native: 'Soomaali', en: 'Somali' },
    { code: 'su', native: 'Basa Sunda', en: 'Sundanese' },
    { code: 'sw', native: 'Kiswahili', en: 'Swahili' },
    { code: 'sv', native: 'Svenska', en: 'Swedish' },
    { code: 'tg', native: 'Тоҷикӣ', en: 'Tajik' },
    { code: 'tt', native: 'Татарча', en: 'Tatar' },
    { code: 'uk', native: 'Українська', en: 'Ukrainian' },
    { code: 'ug', native: 'ئۇيغۇرچە', en: 'Uyghur' },
    { code: 'uz', native: 'Oʻzbekcha', en: 'Uzbek' },
    { code: 'cy', native: 'Cymraeg', en: 'Welsh' },
    { code: 'xh', native: 'isiXhosa', en: 'Xhosa' },
    { code: 'yi', native: 'ייִדיש', en: 'Yiddish' },
    { code: 'yo', native: 'Yorùbá', en: 'Yoruba' },
    { code: 'zu', native: 'isiZulu', en: 'Zulu' }
  ];

  function getSelectedTranslateLang() {
    try {
      const sessionLang = sessionStorage.getItem('greeter_translate_lang');
      if (sessionLang) return sessionLang;
    } catch (_) { }
    return 'en';
  }

  function setGoogTransCookie(code) {
    try {
      if (!code || code === 'en') {
        document.cookie = 'googtrans=; path=/; Max-Age=0';
        document.cookie = `googtrans=; path=/; domain=.${window.location.hostname}; Max-Age=0`;
      } else {
        document.cookie = `googtrans=/en/${code}; path=/;`;
      }
    } catch (_) { }
  }

  let gtTranslateLoaded = false;
  let pendingTranslateTarget = null;
  let pendingTranslateTimer = null;

  function applyComboLanguage(combo, target) {
    if (!combo || !target) return false;
    const hasOption = Array.from(combo.options || []).some(o => o.value === target);
    if (!hasOption) return false;
    combo.value = target;
    combo.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function ensureGoogleTranslateElement(targetCode) {
    pendingTranslateTarget = targetCode || pendingTranslateTarget;
    let host = document.getElementById('gtGoogleTranslateEl');
    if (!host) {
      host = document.createElement('div');
      host.id = 'gtGoogleTranslateEl';
      host.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';
      document.body.appendChild(host);
    }

    const startComboWatcher = () => {
      if (pendingTranslateTimer) clearInterval(pendingTranslateTimer);
      let tries = 0;
      pendingTranslateTimer = setInterval(() => {
        const combo = document.querySelector('#gtGoogleTranslateEl select.goog-te-combo');
        if (combo && pendingTranslateTarget && applyComboLanguage(combo, pendingTranslateTarget)) {
          clearInterval(pendingTranslateTimer);
          pendingTranslateTimer = null;
        } else if (tries++ > 80) {
          clearInterval(pendingTranslateTimer);
          pendingTranslateTimer = null;
        }
      }, 125);
    };

    const existingCombo = document.querySelector('#gtGoogleTranslateEl select.goog-te-combo');
    if (existingCombo && pendingTranslateTarget && applyComboLanguage(existingCombo, pendingTranslateTarget)) {
      return;
    }

    window.gtGoogleTranslateInit = function () {
      try {
        if (window.google?.translate?.TranslateElement) {
          new window.google.translate.TranslateElement({
            pageLanguage: 'en',
            autoDisplay: false
          }, 'gtGoogleTranslateEl');
        }
      } catch (_) { }
      startComboWatcher();
    };

    if (!gtTranslateLoaded && !document.querySelector('script[src*="translate.google.com/translate_a/element.js"]')) {
      gtTranslateLoaded = true;
      const s = document.createElement('script');
      s.src = 'https://translate.google.com/translate_a/element.js?cb=gtGoogleTranslateInit';
      s.async = true;
      s.onerror = () => {
        gtTranslateLoaded = false;
        console.warn('[GreeterTranslate] Google Translate script could not be loaded (blocked by CSP, adblocker, or network).');
      };
      document.head.appendChild(s);
    } else {
      startComboWatcher();
    }
  }

  function applyPreferredLanguage(code) {
    const target = code || 'en';
    const prev = getSelectedTranslateLang();
    try {
      sessionStorage.setItem('greeter_translate_lang', target);
      localStorage.removeItem('greeter_translate_lang');
      localStorage.setItem('greeter_lang', 'en');
    } catch (_) { }
    setGoogTransCookie(target);
    syncPrefButtons();

    if (target === 'en') {
      pendingTranslateTarget = null;
      if (pendingTranslateTimer) {
        clearInterval(pendingTranslateTimer);
        pendingTranslateTimer = null;
      }
      const combo = document.querySelector('#gtGoogleTranslateEl select.goog-te-combo');
      if (combo) {
        combo.value = 'en';
        combo.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (prev !== 'en' && (document.documentElement.classList.contains('translated-ltr') || document.documentElement.classList.contains('translated-rtl'))) {
        window.location.reload();
      }
      return;
    }

    ensureGoogleTranslateElement(target);
  }

  function ensureTranslateModalExists() {
    if (document.getElementById('gtTranslateModal')) return;
    const modal = document.createElement('div');
    modal.id = 'gtTranslateModal';
    modal.className = 'gt-modal-backdrop notranslate';
    modal.setAttribute('translate', 'no');
    modal.innerHTML = `
      <div class="gt-modal-card" role="dialog" aria-modal="true" aria-labelledby="gtTranslateTitle">
        <div class="gt-modal-top">
          <div class="gt-modal-badge"><i class="fas fa-globe"></i> <span>Language</span></div>
          <button type="button" class="gt-modal-close" id="gtTranslateCloseBtn" aria-label="Close"><i class="fas fa-times"></i></button>
        </div>
        <h3 class="gt-modal-title" id="gtTranslateTitle">Choose Language</h3>
        <p class="gt-modal-sub" style="margin-bottom:14px;">Translate TheGreeter into your preferred language.</p>
        <input type="search" class="gt-lang-search" id="gtLangSearchInput" placeholder="Search language..." autocomplete="off" />
        <div class="gt-lang-grid" id="gtLangGrid"></div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('gtTranslateCloseBtn').addEventListener('click', closeTranslateModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeTranslateModal();
    });
    document.getElementById('gtLangSearchInput').addEventListener('input', (e) => {
      renderTranslateGrid(e.target.value);
    });
  }

  function renderTranslateGrid(filterText = '') {
    const grid = document.getElementById('gtLangGrid');
    if (!grid) return;
    const q = String(filterText || '').trim().toLowerCase();
    const activeCode = getSelectedTranslateLang();
    const list = GT_LANGUAGES.filter(l =>
      !q || l.native.toLowerCase().includes(q) || l.en.toLowerCase().includes(q) || l.code.toLowerCase().includes(q)
    );
    grid.innerHTML = list.map(l => {
      const active = l.code === activeCode;
      return `<button type="button" class="gt-lang-item${active ? ' active' : ''}" data-lang-code="${l.code}">
        <span><span class="gt-lang-native">${escapeHtml(l.native)}</span><span class="gt-lang-en">${escapeHtml(l.en)}</span></span>
        ${active ? '<i class="fas fa-check gt-lang-check"></i>' : ''}
      </button>`;
    }).join('') || '<div style="grid-column:1/-1;padding:16px;text-align:center;opacity:0.7;font-size:0.85rem;">No matching language found</div>';

    grid.querySelectorAll('.gt-lang-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = btn.getAttribute('data-lang-code');
        closeTranslateModal();
        applyPreferredLanguage(code);
      });
    });
  }

  function openTranslateModal() {
    injectStyles();
    ensureTranslateModalExists();
    const search = document.getElementById('gtLangSearchInput');
    if (search) search.value = '';
    renderTranslateGrid('');
    document.getElementById('gtTranslateModal').classList.add('open');
  }

  function closeTranslateModal() {
    document.getElementById('gtTranslateModal')?.classList.remove('open');
  }

  function getLangControl() {
    return document.getElementById('langToggleBtn') || document.getElementById('langBtn');
  }

  function getThemeControl() {
    return document.getElementById('modeToggle') || document.getElementById('themeToggle');
  }

  const GT_TRANSLATE_ICON_SVG = `<svg class="gt-translate-svg" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9.5" y="9.5" width="12.5" height="12.5" rx="2.2" fill="#E8EAED"/><path d="M9.5 14.5L13 18V14.5H9.5Z" fill="#B8BDC4"/><path d="M15.1 14.8H20.5M17.8 13.3V14.8M19.3 14.8C18.9 16.9 17.7 18.5 15.5 19.7M16.1 16.5C16.9 17.8 18.2 18.9 20.1 19.7" stroke="#5F6368" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="2" y="2" width="12.5" height="12.5" rx="2.2" fill="#4285F4"/><path d="M8.3 7.55V9.05H10.35C10.15 10 9.35 10.65 8.3 10.65C7.05 10.65 6.05 9.63 6.05 8.35C6.05 7.07 7.05 6.05 8.3 6.05C8.88 6.05 9.4 6.26 9.8 6.64L10.88 5.56C10.2 4.92 9.3 4.55 8.3 4.55C6.2 4.55 4.5 6.25 4.5 8.35C4.5 10.45 6.2 12.15 8.3 12.15C10.5 12.15 11.95 10.6 11.95 8.43C11.95 8.13 11.92 7.83 11.86 7.55H8.3Z" fill="#FFFFFF"/></svg>`;

  function ensureTranslateButtonIcon(el) {
    if (!el || el.querySelector('.gt-translate-svg')) return;
    const oldIcon = el.querySelector('i');
    if (oldIcon) {
      oldIcon.outerHTML = GT_TRANSLATE_ICON_SVG;
    } else {
      el.insertAdjacentHTML('afterbegin', GT_TRANSLATE_ICON_SVG);
    }
  }

  function syncPrefButtons() {
    const isDark = document.body.classList.contains('dark');
    const isHi = getLang() === 'hi';
    const selectedCode = getSelectedTranslateLang();
    const langLabel = selectedCode && selectedCode !== 'en'
      ? `Translate · ${selectedCode.split('-')[0].toUpperCase()}`
      : 'Translate';
    const themeLabel = isHi ? (isDark ? 'लाइट मोड' : 'डार्क मोड') : (isDark ? 'Light' : 'Dark');
    const themeIconClass = isDark ? 'fas fa-sun' : 'fas fa-moon';

    const desktopLang = getLangControl();
    if (desktopLang) {
      desktopLang.classList.add('notranslate');
      desktopLang.setAttribute('translate', 'no');
      desktopLang.title = langLabel;
      desktopLang.setAttribute('aria-label', langLabel);
      ensureTranslateButtonIcon(desktopLang);
      const dSpan = desktopLang.querySelector('span');
      if (dSpan) dSpan.textContent = langLabel;
    }

    document.querySelectorAll('button[data-gt-pref="lang"]').forEach(b => {
      b.classList.add('notranslate');
      b.setAttribute('translate', 'no');
      ensureTranslateButtonIcon(b);
      const span = b.querySelector('span');
      if (span) span.textContent = langLabel;
    });
    document.querySelectorAll('button[data-gt-pref="theme"]').forEach(b => {
      const icon = b.querySelector('i');
      const span = b.querySelector('span');
      if (icon) icon.className = themeIconClass;
      if (span) span.textContent = themeLabel;
    });
  }

  function interceptLangControls() {
    [document.getElementById('langToggleBtn'), document.getElementById('langBtn')].forEach(el => {
      if (!el || el._gtTranslateIntercepted) return;
      el._gtTranslateIntercepted = true;
      el.classList.add('notranslate');
      el.setAttribute('translate', 'no');
      ensureTranslateButtonIcon(el);
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        openTranslateModal();
      }, true);
    });
  }

  function bindPrefButtons(root) {
    if (!root) return;
    root.querySelectorAll('button[data-gt-pref="lang"]').forEach(btn => {
      if (btn._gtBound) return;
      btn._gtBound = true;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        document.querySelectorAll('.navbar .nav-links.show').forEach(el => el.classList.remove('show'));
        document.getElementById('gtUserDropdown')?.classList.remove('open');
        openTranslateModal();
      });
    });
    root.querySelectorAll('button[data-gt-pref="theme"]').forEach(btn => {
      if (btn._gtBound) return;
      btn._gtBound = true;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        getThemeControl()?.click();
        setTimeout(syncPrefButtons, 20);
      });
    });
  }

  function ensureMobileNavPrefs() {
    const navLinks = document.querySelector('.navbar .nav-links');
    if (!navLinks) return;
    if (!navLinks.querySelector('.gt-mobile-prefs')) {
      const box = document.createElement('div');
      box.className = 'gt-mobile-prefs';
      box.innerHTML = `
        <button type="button" class="gt-pref-btn" data-gt-pref="lang"><i class="fas fa-globe"></i><span></span></button>
        <button type="button" class="gt-pref-btn" data-gt-pref="theme"><i class="fas fa-moon"></i><span></span></button>
      `;
      navLinks.appendChild(box);
      bindPrefButtons(box);
    }
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    if (mobileMenuBtn && !mobileMenuBtn._gtHooked) {
      mobileMenuBtn._gtHooked = true;
      mobileMenuBtn.addEventListener('click', () => {
        document.getElementById('gtUserDropdown')?.classList.remove('open');
        syncPrefButtons();
      });
    }
  }

  function startOfferCountdownTicker() {
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
    if (!state.authenticated || !state.welcomeOffer?.eligible || !state.welcomeOffer.expiresAt) return;
    const expMs = new Date(state.welcomeOffer.expiresAt).getTime();
    const tick = () => {
      const rem = Math.max(0, expMs - Date.now());
      state.welcomeOffer.remainingMs = rem;
      if (rem <= 0) {
        state.welcomeOffer.eligible = false;
        state.welcomeOffer.expired = true;
        clearInterval(countdownInterval);
        countdownInterval = null;
        emitStateChange();
        return;
      }
      document.querySelectorAll('[data-gt-offer-timer]').forEach(el => {
        el.textContent = formatRemainingTime(rem);
      });
    };
    tick();
    countdownInterval = setInterval(tick, 1000);
  }

  async function maybePromptOneTap() {
    if (state.authenticated || !state.enabled || !state.googleClientId || isRestrictedWebView()) return;
    const p = window.location.pathname;
    const eligiblePage = p.includes('/create') || p.includes('/Pricing') || p.includes('/generated/customize');
    if (!eligiblePage) return;

    try {
      const dismissedAt = Number(localStorage.getItem('greeter_onetap_dismissed_at') || 0);
      if (dismissedAt && (Date.now() - dismissedAt) < 24 * 60 * 60 * 1000) return;
    } catch (_) { }

    const ok = await ensureGisInitialized();
    if (!ok || !window.google?.accounts?.id) return;
    try {
      window.google.accounts.id.prompt((notification) => {
        if (notification.isDismissedMoment && notification.isDismissedMoment()) {
          try { localStorage.setItem('greeter_onetap_dismissed_at', String(Date.now())); } catch (_) { }
        }
      });
    } catch (_) { }
  }

  async function init() {
    // Hydrate cached UI quickly while live /api/auth/me runs
    try {
      const cached = JSON.parse(sessionStorage.getItem('greeter_auth_cache') || 'null');
      if (cached && cached.ts && (Date.now() - cached.ts) < 60000) {
        state.authenticated = Boolean(cached.authenticated);
        state.user = cached.user || null;
        if (cached.welcomeOffer) state.welcomeOffer = cached.welcomeOffer;
      }
    } catch (_) { }

    renderNavbarSlot();
    interceptLangControls();
    const savedTranslate = getSelectedTranslateLang();
    if (savedTranslate && savedTranslate !== 'en') {
      setGoogTransCookie(savedTranslate);
      ensureGoogleTranslateElement(savedTranslate);
    } else {
      setGoogTransCookie('en');
      try {
        localStorage.removeItem('greeter_translate_lang');
        localStorage.setItem('greeter_lang', 'en');
      } catch (_) { }
    }

    document.addEventListener('click', (e) => {
      const dd = document.getElementById('gtUserDropdown');
      const slot = document.getElementById('greeterAuthSlot');
      if (dd && dd.classList.contains('open') && slot && !slot.contains(e.target)) {
        dd.classList.remove('open');
      }
    });
    window.addEventListener('greeterLangChanged', renderNavbarSlot);

    try {
      const [cfgRes, meRes] = await Promise.all([
        fetch(`${API_BASE}/api/auth/config`, { credentials: 'include' }).then(r => r.json()).catch(() => ({})),
        fetch(`${API_BASE}/api/auth/me`, { credentials: 'include' }).then(r => r.json()).catch(() => ({}))
      ]);
      state.enabled = Boolean(cfgRes?.enabled && cfgRes?.googleClientId);
      state.googleClientId = cfgRes?.googleClientId || null;
      state.authenticated = Boolean(meRes?.authenticated && meRes?.user);
      state.user = meRes?.user || null;
      if (meRes?.welcomeOffer) state.welcomeOffer = meRes.welcomeOffer;
    } catch (_) { }

    state.ready = true;
    emitStateChange();
    readyResolve({ ...state });

    if (!state.authenticated) {
      setTimeout(maybePromptOneTap, 1800);
    }
  }

  window.GreeterAuth = {
    ready: () => readyPromise,
    getState: () => ({ ...state }),
    isSignedIn: () => Boolean(state.authenticated && state.user),
    getUser: () => state.user,
    getWelcomeOffer: () => ({ ...state.welcomeOffer }),
    openSignInModal,
    closeSignInModal,
    openTranslateModal,
    closeTranslateModal,
    signOut,
    refresh: init,
    syncLocalWebsites,
    getWelcomeDiscountPercent,
    applyDiscountClient,
    formatRemainingTime
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

