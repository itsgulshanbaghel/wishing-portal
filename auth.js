const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');

const SESSION_COOKIE_NAME = 'thegreeter_session';
const OAUTH_STATE_COOKIE_NAME = 'thegreeter_oauth_state';
const OAUTH_RETURN_COOKIE_NAME = 'thegreeter_oauth_return';
const SESSION_TTL_SEC = 30 * 24 * 60 * 60; // 30 days

let warnedMissingSecret = false;
function getJwtSecret() {
  const configured = (process.env.AUTH_JWT_SECRET || '').trim();
  if (configured) return configured;

  if (!warnedMissingSecret && process.env.NODE_ENV === 'production') {
    warnedMissingSecret = true;
    console.warn('[Auth] AUTH_JWT_SECRET is not set in production! Falling back to derived secret — set AUTH_JWT_SECRET for persistent multi-instance sessions.');
  }
  const seed = process.env.ADMIN_PASS || process.env.CASHFREE_SECRET_KEY || 'thegreeter-dev-session-secret';
  return crypto.createHash('sha256').update(`greeter_auth_v1:${seed}`).digest('hex');
}

function getGoogleClientId() {
  return (process.env.GOOGLE_CLIENT_ID || '').trim();
}

function getGoogleClientSecret() {
  return (process.env.GOOGLE_CLIENT_SECRET || '').trim();
}

let cachedOAuthClient = null;
let cachedOAuthClientKey = '';

function getOAuthClient(redirectUri = undefined) {
  const clientId = getGoogleClientId();
  const clientSecret = getGoogleClientSecret();
  const key = `${clientId}|${clientSecret}|${redirectUri || ''}`;
  if (!cachedOAuthClient || cachedOAuthClientKey !== key) {
    cachedOAuthClient = new OAuth2Client(clientId || undefined, clientSecret || undefined, redirectUri);
    cachedOAuthClientKey = key;
  }
  return cachedOAuthClient;
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  let b64 = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  return Buffer.from(b64, 'base64').toString('utf8');
}

function signSessionToken(payload, ttlSeconds = SESSION_TTL_SEC) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const nowSec = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(JSON.stringify({
    ...payload,
    iat: nowSec,
    exp: nowSec + ttlSeconds
  }));
  const unsigned = `${header}.${body}`;
  const sig = crypto.createHmac('sha256', getJwtSecret()).update(unsigned).digest();
  return `${unsigned}.${base64UrlEncode(sig)}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const unsigned = `${header}.${body}`;
  const expectedSig = base64UrlEncode(crypto.createHmac('sha256', getJwtSecret()).update(unsigned).digest());
  try {
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(base64UrlDecode(body));
    if (!parsed || !parsed.uid || !parsed.exp) return null;
    if (Math.floor(Date.now() / 1000) > Number(parsed.exp)) return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

function parseCookies(req) {
  const raw = req?.headers?.cookie || '';
  const out = {};
  if (!raw) return out;
  raw.split(';').forEach(pair => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (!key) return;
    try {
      out[key] = decodeURIComponent(val);
    } catch (_) {
      out[key] = val;
    }
  });
  return out;
}

function isHttpsRequest(req) {
  if (req?.secure) return true;
  const xfProto = String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase();
  if (xfProto.includes('https')) return true;
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').toLowerCase();
  return !host.includes('localhost') && !host.includes('127.0.0.1');
}

function buildCookieString(name, value, { maxAge, httpOnly = true, sameSite = 'Lax', secure = false, path = '/' } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, `SameSite=${sameSite}`];
  if (typeof maxAge === 'number') parts.push(`Max-Age=${maxAge}`);
  if (httpOnly) parts.push('HttpOnly');
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function appendSetCookie(res, cookieStr) {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', [cookieStr]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  }
}

function setSessionCookie(res, user, req) {
  const token = signSessionToken({
    uid: user.id,
    sub: user.googleSub,
    email: user.email,
    name: user.name || ''
  });
  appendSetCookie(res, buildCookieString(SESSION_COOKIE_NAME, token, {
    maxAge: SESSION_TTL_SEC,
    httpOnly: true,
    sameSite: 'Lax',
    secure: isHttpsRequest(req)
  }));
  return token;
}

function clearSessionCookie(res, req) {
  appendSetCookie(res, buildCookieString(SESSION_COOKIE_NAME, '', {
    maxAge: 0,
    httpOnly: true,
    sameSite: 'Lax',
    secure: isHttpsRequest(req)
  }));
}

function setOAuthStateCookies(res, state, returnTo, req) {
  const secure = isHttpsRequest(req);
  appendSetCookie(res, buildCookieString(OAUTH_STATE_COOKIE_NAME, state, { maxAge: 600, httpOnly: true, sameSite: 'Lax', secure }));
  appendSetCookie(res, buildCookieString(OAUTH_RETURN_COOKIE_NAME, returnTo, { maxAge: 600, httpOnly: true, sameSite: 'Lax', secure }));
}

function clearOAuthStateCookies(res, req) {
  const secure = isHttpsRequest(req);
  appendSetCookie(res, buildCookieString(OAUTH_STATE_COOKIE_NAME, '', { maxAge: 0, httpOnly: true, sameSite: 'Lax', secure }));
  appendSetCookie(res, buildCookieString(OAUTH_RETURN_COOKIE_NAME, '', { maxAge: 0, httpOnly: true, sameSite: 'Lax', secure }));
}

function sanitizeReturnTo(raw) {
  if (!raw || typeof raw !== 'string') return '/dashboard';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/dashboard';
  }
  return trimmed;
}

function resolveRequestOrigin(req) {
  const xfHost = String(req?.headers?.['x-forwarded-host'] || '').split(',')[0].trim();
  const rawHost = xfHost || String(req?.headers?.host || '').trim();
  const isLocal = rawHost.includes('localhost') || rawHost.includes('127.0.0.1');
  if (rawHost) {
    const proto = isLocal ? 'http' : (String(req?.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim() || 'https');
    return `${proto}://${rawHost}`;
  }
  return (process.env.SITE_URL || 'https://thegreeter.in').replace(/\/+$/, '');
}

function resolveRedirectUri(req) {
  const origin = resolveRequestOrigin(req);
  if (origin.includes('localhost') || origin.includes('127.0.0.1')) {
    return `${origin}/api/auth/google/callback`;
  }
  const explicit = (process.env.GOOGLE_REDIRECT_URI || '').trim();
  if (explicit) return explicit;
  return `${origin}/api/auth/google/callback`;
}

async function verifyGoogleIdToken(credential) {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error('Google Sign-In is not configured (missing GOOGLE_CLIENT_ID).');
  }
  if (!credential || typeof credential !== 'string') {
    throw new Error('Missing Google credential token.');
  }

  const client = getOAuthClient();
  const ticket = await client.verifyIdToken({
    idToken: credential,
    audience: clientId
  });
  const payload = ticket.getPayload();
  if (!payload || !payload.sub || !payload.email) {
    throw new Error('Invalid Google token payload.');
  }
  if (payload.email_verified === false) {
    throw new Error('Google account email is not verified.');
  }
  return {
    googleSub: payload.sub,
    email: String(payload.email).toLowerCase().trim(),
    name: payload.name || payload.given_name || String(payload.email).split('@')[0],
    avatarUrl: payload.picture || ''
  };
}

function buildGoogleAuthUrl({ redirectUri, state }) {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error('Google Sign-In is not configured (missing GOOGLE_CLIENT_ID).');
  }
  const client = getOAuthClient(redirectUri);
  return client.generateAuthUrl({
    access_type: 'online',
    scope: ['openid', 'email', 'profile'],
    prompt: 'select_account',
    state
  });
}

async function exchangeGoogleAuthCode({ code, redirectUri }) {
  const clientId = getGoogleClientId();
  const clientSecret = getGoogleClientSecret();
  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth redirect fallback requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');
  }
  const client = getOAuthClient(redirectUri);
  const { tokens } = await client.getToken({ code, redirect_uri: redirectUri });
  if (!tokens || !tokens.id_token) {
    throw new Error('Google OAuth did not return an ID token.');
  }
  return await verifyGoogleIdToken(tokens.id_token);
}

function computeWelcomeOfferStatus(user, hasPaidBefore = false) {
  if (!user) {
    return {
      code: 'WELCOME20',
      discountPercent: 20,
      eligible: false,
      redeemed: false,
      expired: false,
      expiresAt: null,
      remainingMs: 0
    };
  }
  const redeemed = Boolean(user.welcomeOfferRedeemedAt);
  const expiresMs = user.welcomeOfferExpiresAt ? new Date(user.welcomeOfferExpiresAt).getTime() : 0;
  const remainingMs = Math.max(0, expiresMs - Date.now());
  const expired = Boolean(expiresMs && remainingMs === 0 && !redeemed);
  const eligible = Boolean(!redeemed && !hasPaidBefore && remainingMs > 0);

  return {
    code: 'WELCOME20',
    discountPercent: 20,
    eligible,
    redeemed: redeemed || Boolean(hasPaidBefore),
    expired,
    expiresAt: user.welcomeOfferExpiresAt || null,
    remainingMs: eligible ? remainingMs : 0
  };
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

function getWelcomeDiscountPercent(plan, currency = 'INR') {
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

function applyWelcomeDiscount(amount, currency = 'INR', plan = null) {
  const orig = Number(amount || 0);
  if (!orig || orig <= 0) {
    return { originalAmount: orig, finalAmount: orig, discountAmount: 0, discountPercent: 0 };
  }
  const curr = String(currency || 'INR').toUpperCase();
  const normPlan = plan != null ? String(plan).toLowerCase().trim() : '';
  const pct = plan != null ? getWelcomeDiscountPercent(plan, curr) : 10;
  if (!pct || pct <= 0) {
    return { originalAmount: orig, finalAmount: orig, discountAmount: 0, discountPercent: 0 };
  }
  let finalAmount;
  if (curr === 'INR' && normPlan && Object.prototype.hasOwnProperty.call(INR_WELCOME_PRICES, normPlan) && orig > INR_WELCOME_PRICES[normPlan]) {
    finalAmount = INR_WELCOME_PRICES[normPlan];
  } else {
    const multiplier = (100 - pct) / 100;
    finalAmount = curr === 'INR'
      ? Math.max(1, Math.round(orig * multiplier))
      : Math.max(0.5, Number((orig * multiplier).toFixed(2)));
  }
  const discountAmount = curr === 'INR'
    ? Math.max(0, orig - finalAmount)
    : Number(Math.max(0, orig - finalAmount).toFixed(2));
  const actualPct = curr === 'INR' && orig > 0 ? Math.round((discountAmount / orig) * 100) : pct;
  return { originalAmount: orig, finalAmount, discountAmount, discountPercent: actualPct };
}

function optionalAuthMiddleware(req, res, next) {
  try {
    const cookies = parseCookies(req);
    const token = cookies[SESSION_COOKIE_NAME];
    const claims = verifySessionToken(token);
    if (claims && claims.uid) {
      req.authUser = {
        id: claims.uid,
        googleSub: claims.sub,
        email: claims.email,
        name: claims.name || ''
      };
    } else {
      req.authUser = null;
    }
  } catch (_) {
    req.authUser = null;
  }
  next();
}

function requireAuthMiddleware(req, res, next) {
  optionalAuthMiddleware(req, res, () => {
    if (!req.authUser || !req.authUser.id) {
      res.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
      return res.status(401).json({ error: 'Authentication required. Please sign in with Google.', code: 'AUTH_REQUIRED' });
    }
    next();
  });
}

module.exports = {
  SESSION_COOKIE_NAME,
  OAUTH_STATE_COOKIE_NAME,
  OAUTH_RETURN_COOKIE_NAME,
  getGoogleClientId,
  getGoogleClientSecret,
  parseCookies,
  signSessionToken,
  verifySessionToken,
  setSessionCookie,
  clearSessionCookie,
  setOAuthStateCookies,
  clearOAuthStateCookies,
  sanitizeReturnTo,
  resolveRequestOrigin,
  resolveRedirectUri,
  verifyGoogleIdToken,
  buildGoogleAuthUrl,
  exchangeGoogleAuthCode,
  computeWelcomeOfferStatus,
  getWelcomeDiscountPercent,
  applyWelcomeDiscount,
  optionalAuthMiddleware,
  requireAuthMiddleware
};

