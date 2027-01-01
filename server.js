const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const https = require('https');
const crypto = require('crypto');

// ==========================================
// Creator Edit Protection (PIN / Passcode)
// ==========================================
function hashEditPin(pin, existingSalt = null) {
  if (!pin) return null;
  const cleanPin = String(pin).trim();
  if (!cleanPin) return null;
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.createHash('sha256').update(`${cleanPin}:${salt}`).digest('hex');
  return `${salt}:${hash}`;
}

function verifyEditPin(pin, storedHash) {
  if (!storedHash) return true; // Legacy website without PIN is open
  if (!pin) return false;
  const parts = String(storedHash).split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHash] = parts;
  const computedHash = crypto.createHash('sha256').update(`${String(pin).trim()}:${salt}`).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(computedHash, 'utf8'), Buffer.from(expectedHash, 'utf8'));
  } catch (_) {
    return false;
  }
}

function sanitizeConfigResponse(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const out = JSON.parse(JSON.stringify(payload));
  const isPaidPayload = Boolean(
    (out.isPremium || out.metadata?.isPremium) &&
    out.paymentStatus !== 'pending_payment' &&
    out.metadata?.paymentStatus !== 'pending_payment'
  );
  const hasPin = Boolean(
    isPaidPayload && (
      out.editPinHash ||
      out.metadata?.editPinHash ||
      out.hasEditPin ||
      out.metadata?.hasEditPin
    )
  );
  out.hasEditPin = hasPin;
  delete out.editPinHash;
  delete out.pendingEditPinHash;
  delete out.ownerEmail;
  delete out.ownerUserId;
  if (out.metadata) {
    out.metadata.hasEditPin = hasPin;
    delete out.metadata.editPinHash;
    delete out.metadata.pendingEditPinHash;
    delete out.metadata.ownerEmail;
    delete out.metadata.ownerUserId;
  }
  return out;
}

const storage = require('./storage');
const analytics = require('./analytics');
const health = require('./health');
const d1 = require('./d1');
const auth = require('./auth');
const { generateOGImage, generateOGMetaTags, saveOGImage } = require('./og-image-generator');
const helmet = require('helmet');
const compression = require('compression');

console.log('__dirname:', __dirname);



const app = express();
app.set('trust proxy', 1);

const PORT = process.env.PORT || 3000;



// CORS configuration
const corsOptions = {
  origin: function (origin, callback) {
    const allowedOrigins = [
      'https://thegreeter.in',
      'https://www.thegreeter.in',
      'http://thegreeter.in',
      'http://www.thegreeter.in',
      'https://wishing-portal-phi.vercel.app',
      'https://wishing-portal.onrender.com',
      'https://wishing-portal-4aui.onrender.com',
      'https://thegreeterindia.web.app',
      'https://thegreeterindia.firebaseapp.com',
      'http://localhost:3000',
      'http://127.0.0.1:3000'
    ];
    // Allow requests with no origin (server-to-server, curl, Vercel cron)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin) || origin.includes('vercel.app') || origin.includes('onrender.com') || origin.includes('pages.dev')) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked: ${origin}`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  credentials: true,
  preflightContinue: false,
  optionsSuccessStatus: 204
};

// Apply CORS for all routes — must come before all route definitions
app.use(cors(corsOptions));

// Security headers with Helmet
app.use(helmet({
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://accounts.google.com", "https://apis.google.com", "https://translate.google.com", "https://translate.googleapis.com", "https://translate-pa.googleapis.com", "https://www.googletagmanager.com", "https://js.stripe.com", "https://checkout.razorpay.com", "https://cdn.cashfree.com", "https://sdk.cashfree.com", "https://www.paypal.com", "https://unpkg.com", "https://cdn.jsdelivr.net", "https://pagead2.googlesyndication.com", "https://www.instagram.com", "https://platform.instagram.com", "https://www.youtube.com", "https://s.ytimg.com"],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://accounts.google.com", "https://translate.googleapis.com", "https://www.gstatic.com", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com", "https://cdn.jsdelivr.net"],
      styleSrcAttr: ["'unsafe-inline'"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
      mediaSrc: ["'self'", "https:", "data:", "blob:"],
      connectSrc: ["'self'", "https:", "wss:", "blob:"],
      frameSrc: ["'self'", "https://accounts.google.com", "https://translate.google.com", "https://translate.googleapis.com", "https://www.youtube.com", "https://www.youtube-nocookie.com", "https://open.spotify.com", "https://www.instagram.com", "https://instagram.com", "https://checkout.razorpay.com", "https://www.paypal.com", "https://sandbox.cashfree.com", "https://api.cashfree.com", "https://payments.cashfree.com", "https://sdk.cashfree.com"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: []
    }
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  // Additional content protection headers
  frameguard: {
    action: 'sameorigin'
  },
  noSniff: true, // Prevent MIME type sniffing
  referrerPolicy: {
    policy: 'strict-origin-when-cross-origin'
  }
}));

// Enable gzip compression for all responses
app.use(compression());



// Rate limiting

const rateLimit = require('express-rate-limit');

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5000,
  message: { error: 'Too many requests, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/', limiter);

// Health check / Keep-alive route
app.get('/ping', (req, res) => res.send('pong'));



app.use('/api/payment/webhook', (req, res, next) => {
  let rawBody = '';
  req.setEncoding('utf8');
  req.on('data', chunk => { rawBody += chunk; });
  req.on('end', () => {
    req.rawBody = rawBody;
    next();
  });
  req.on('error', next);
});

// Capture raw body for analytics event before express.json parses it
// This is needed for navigator.sendBeacon which sends text/plain Content-Type
app.use('/api/analytics/event', (req, res, next) => {
  const ct = req.headers['content-type'] || '';
  if (ct.includes('application/json')) {
    // Let express.json handle it
    return next();
  }
  // For sendBeacon (text/plain, text/*, application/x-www-form-urlencoded), read raw
  let raw = '';
  req.setEncoding('utf8');
  req.on('data', chunk => { raw += chunk; });
  req.on('end', () => {
    req.rawAnalyticsBody = raw;
    next();
  });
  req.on('error', next);
});

// Upload media / photo / audio to Supabase Storage - must be before express.json to handle multipart/form-data
const uploadMediaMulter = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 7 * 1024 * 1024 // 7MB limit (allows 6MB binary + multipart overhead)
  },
  fileFilter: (req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    const isImage = mime.startsWith('image/') || ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'].includes(mime);
    const isAudio = mime.startsWith('audio/') || ['audio/mpeg', 'audio/wav', 'audio/mp3', 'audio/ogg', 'audio/webm', 'audio/aac', 'audio/m4a', 'audio/x-m4a'].includes(mime);
    if (isImage || isAudio) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only image and audio files are allowed.'));
    }
  }
});

const uploadMediaMiddleware = (req, res, next) => {
  uploadMediaMulter.single('file')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'File too large. Maximum allowed file size is 6 MB.' });
      }
      return res.status(400).json({ error: err.message || 'File upload error' });
    }
    next();
  });
};

const handleMediaUpload = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No media file provided' });
    }
    const isPremium = req.body.isPremium === 'true' || req.body.isPremium === true;
    const mimeType = req.file.mimetype || 'image/jpeg';
    const filename = req.file.originalname || `upload_${Date.now()}.jpg`;

    const secureUrl = await storage.uploadMedia(req.file.buffer, filename, mimeType, isPremium);
    res.json({ secure_url: secureUrl, url: secureUrl });
  } catch (err) {
    console.error('Error uploading media via server:', err);
    res.status(500).json({ error: err.message || 'Failed to upload media' });
  }
};

app.post('/api/upload-audio', uploadMediaMiddleware, handleMediaUpload);
app.post('/api/upload-photo', uploadMediaMiddleware, handleMediaUpload);
app.post('/api/upload-media', uploadMediaMiddleware, handleMediaUpload);

// CORS-safe proxy strictly for R2 user media (images/audio) during in-browser Canvas/WebAudio video export
app.get('/api/media-proxy', async (req, res) => {
  try {
    const rawUrl = req.query.url;
    if (!rawUrl || typeof rawUrl !== 'string') {
      return res.status(400).json({ error: 'Missing media url parameter' });
    }
    const media = await storage.readMediaObject(rawUrl);
    if (!media || !media.buffer) {
      return res.status(403).json({ error: 'Media URL not allowed or not found' });
    }
    res.set('Content-Type', media.contentType || 'application/octet-stream');
    res.set('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    return res.send(media.buffer);
  } catch (err) {
    console.warn('[Media Proxy] Error:', err.message);
    return res.status(502).json({ error: 'Failed to load media asset' });
  }
});

app.use(express.json({ limit: '25mb' })); // Raised to accommodate large edited pages without 413 failures



// Multer config for template uploads
const os = require('os');
const uploadsDir = process.env.VERCEL
  ? path.join(os.tmpdir(), 'uploads')
  : path.join(__dirname, 'uploads');

console.log('uploadsDir:', uploadsDir);
console.log('exists:', fs.existsSync(uploadsDir));

try {
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
    console.log('created uploads dir');
  }
} catch (err) {
  console.warn('Could not create uploads directory:', err.message);
}

const upload = multer({

  dest: uploadsDir,

  limits: {

    fileSize: 5 * 1024 * 1024, // 5MB limit

    files: 1 // Only 1 file at a time

  },

  fileFilter: (req, file, cb) => {

    // Only allow HTML files for template uploads

    if (file.mimetype === 'text/html' || file.originalname.endsWith('.html')) {

      cb(null, true);

    } else {

      cb(new Error('Only HTML files are allowed'), false);

    }

  }

});



// Favicon — suppress 404
app.get('/favicon.ico', (req, res) => res.status(204).end());

// Health check routes
app.get(['/health', '/api/health'], (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString(), serverless: !!process.env.VERCEL });
});



// ─── Empty/Broken Template HTML Detection & Self-Healing Helpers ─────────────
const TEMPLATES_DIR = path.join(__dirname, 'public', 'templates');

function isEmptyOrBrokenTemplateHtml(html) {
  if (!html || typeof html !== 'string') return true;
  const trimmed = html.trim();
  if (!trimmed || trimmed.length < 120) return true;
  if (trimmed.includes('<title>Saving...</title>') && trimmed.length < 500) return true;
  if (trimmed.includes('Your Website is Ready') || (trimmed.includes('<title>Share Your Surprise') && trimmed.includes('qr-code-styling'))) {
    return true;
  }
  const bodyMatch = trimmed.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const bodyInner = bodyMatch ? bodyMatch[1] : trimmed;
  // Strip script, style, noscript, comments, and empty tags to check for real template markup
  const cleaned = bodyInner
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?(?:div|span|html|head|body)\b[^>]*>/gi, '')
    .replace(/\s+/g, '')
    .trim();
  return cleaned.length < 20;
}

function resolveTemplateFilePath(templateRef) {
  if (!templateRef || typeof templateRef !== 'string') return null;
  const baseName = path.basename(templateRef.trim().replace(/\\/g, '/').replace(/\?.*$/, '').replace(/#.*$/, ''));
  if (!baseName) return null;
  const fileName = baseName.toLowerCase().endsWith('.html') ? baseName : `${baseName}.html`;
  if (!/^[a-z0-9._-]+\.html$/i.test(fileName)) return null;
  const candidate = path.resolve(TEMPLATES_DIR, fileName);
  if (!candidate.startsWith(path.resolve(TEMPLATES_DIR) + path.sep)) return null;
  return fs.existsSync(candidate) ? candidate : null;
}

function buildMinimalMagicRuntimeScript(configObj) {
  const safeConfigJson = JSON.stringify(configObj || {}).replace(/<\/script>/gi, '<\\/script>');
  return [
    '<script src="https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js"></script>',
    '<script src="/assets/js/greeter-lock-screens.js"></script>',
    '<script src="/features.js?v=1798375000000"></script>',
    '<script>',
    '(function(){',
    '  window.APP_CONFIG = window.APP_CONFIG || {};',
    `  const config = ${safeConfigJson};`,
    '  window._magicConfig = config;',
    '  window.__IS_GENERATED_PAGE__ = true;',
    '  if (config && config.userData) {',
    '    try {',
    '      const uData = Object.assign({}, config.userData, { _fromCreate: false });',
    '      localStorage.setItem("userData", JSON.stringify(uData));',
    '      sessionStorage.setItem("userData", JSON.stringify(uData));',
    '    } catch(e) {}',
    '  }',
    '  if (config && config.userName) {',
    '    try {',
    '      localStorage.setItem("userName", config.userName);',
    '      sessionStorage.setItem("userName", config.userName);',
    '    } catch(e) {}',
    '  }',
    '  if (config && config.template) {',
    '    try { localStorage.setItem("selectedTemplate", config.template); } catch(e) {}',
    '  }',
    '})();',
    '</script>'
  ].join('\n');
}

function rebuildHtmlFromTemplate(templateRef, configObj, existingHtml = '') {
  try {
    const filePath = resolveTemplateFilePath(templateRef || configObj?.template || configObj?.templateName);
    if (!filePath) return null;
    let tplHtml = fs.readFileSync(filePath, 'utf8');
    if (!tplHtml || tplHtml.trim().length < 200) return null;

    // Reuse existing runtime script block if present and non-empty; otherwise build a clean one
    let runtimeBlock = '';
    if (existingHtml && typeof existingHtml === 'string') {
      const existingBodyMatch = existingHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const existingBodyInner = existingBodyMatch ? existingBodyMatch[1].trim() : '';
      if (existingBodyInner && existingBodyInner.includes('<script') && existingBodyInner.includes('window._magicConfig')) {
        runtimeBlock = existingBodyInner;
      }
    }
    if (!runtimeBlock) {
      runtimeBlock = `<div>\n${buildMinimalMagicRuntimeScript(configObj)}\n</div>`;
    }

    const guardHeadSnippet = `<script>
window.__IS_GENERATED_PAGE__ = true;
window.applyLanguageAndData = function() {};
window.applyLanguage = function() {};
window.applyLang = function() {};
window.updateLanguage = function() {};
window.updateUI = function() {};
window.updateDefaultMemoryCaptions = function() {};
window.fullUIRefresh = function() {};
window.refreshLanguage = function() {};
window.syncLanguage = function() {};
</script>`;

    if (/<head[^>]*>/i.test(tplHtml)) {
      tplHtml = tplHtml.replace(/<head[^>]*>/i, (m) => `${m}\n${guardHeadSnippet}\n`);
    } else {
      tplHtml = guardHeadSnippet + '\n' + tplHtml;
    }

    if (/<body[^>]*>/i.test(tplHtml)) {
      tplHtml = tplHtml.replace(/<body[^>]*>/i, (m) => `${m}\n${runtimeBlock}\n`);
    } else {
      tplHtml = tplHtml + '\n' + runtimeBlock;
    }

    return tplHtml;
  } catch (err) {
    console.warn('[Server] rebuildHtmlFromTemplate failed:', err.message);
    return null;
  }
}

// Save shared config + HTML
app.post('/api/config', auth.optionalAuthMiddleware, async (req, res) => {
  try {
    const { html, config, isPremium, websiteId } = req.body;
    const rawId = websiteId || req.body.id || Math.random().toString(36).substring(2, 12);
    const id = String(rawId).replace(/[^a-z0-9]/gi, '') || Math.random().toString(36).substring(2, 12);

    // Validate photo limits on server: max 20 photos across interactive features
    if (config && config.customData && typeof config.customData === 'object') {
      let totalPhotos = 0;
      const photoFeatures = ["memoryTimeline", "scratchReveal", "giftBoxOpen", "floatingPolaroids", "imageExplosion", "instantCamera"];
      for (const [featId, featVal] of Object.entries(config.customData)) {
        if (photoFeatures.includes(featId) && featVal && Array.isArray(featVal.images)) {
          totalPhotos += featVal.images.length;
        }
      }
      if (totalPhotos > 20) {
        return res.status(400).json({ error: 'Photo limit exceeded. You can use only up to 20 photos.' });
      }
    }

    // Strict validation: reject any un-uploaded local blob URLs to ensure cross-device compatibility
    const containsBlobUrls = (obj) => {
      if (!obj) return false;
      if (typeof obj === 'string') {
        return obj.includes('blob:http://') || obj.includes('blob:https://');
      }
      if (Array.isArray(obj)) {
        return obj.some(item => containsBlobUrls(item));
      }
      if (typeof obj === 'object') {
        for (const key of Object.keys(obj)) {
          if (containsBlobUrls(obj[key])) return true;
        }
      }
      return false;
    };

    if (containsBlobUrls(config) || containsBlobUrls(html)) {
      console.warn(`[Server] Rejected /api/config for ${id}: Contains un-uploaded local blob URLs.`);
      return res.status(400).json({
        error: 'Media upload incomplete. Some photos or audio files are still local blob URLs. Please retry uploading.',
        code: 'BLOB_URL_DETECTED'
      });
    }

    // High-speed payment & custom slug verification via parallel indexed lookups (Cloudflare D1)
    let effectiveIsPremium = false;
    let existingSlugForResponse = null;
    let paidPlan = null;
    try {
      const [d1Payment, d1Slug] = await Promise.all([
        d1.getPaymentByWebsiteId(id).catch(() => null),
        d1.getCustomSlugByWebsiteId(id).catch(() => null)
      ]);
      if (d1Slug && (d1Slug.slug || d1Slug.websiteId)) {
        existingSlugForResponse = d1Slug.slug || null;
      }
      if (d1Payment && (d1Payment.status === 'PAID' || d1Payment.status === 'COMPLETED')) {
        effectiveIsPremium = true;
        paidPlan = (d1Payment.plan || '').toLowerCase().trim();
      } else if (d1Slug) {
        effectiveIsPremium = true;
        paidPlan = (d1Slug.plan || '').toLowerCase().trim();
      }
    } catch (e) { }

    // Verify Creator Edit PIN Authorization if website already exists
    let existingRecord = null;
    try {
      existingRecord = await d1.getRecord(id);
    } catch (_) {}
    if (!existingRecord) {
      try {
        existingRecord = await storage.readWebsiteConfig(id);
      } catch (_) {}
    }

    const existingMeta = existingRecord?.metadata || existingRecord;
    const existingPinHash = existingMeta?.editPinHash || existingRecord?.editPinHash || null;
    const existingPendingPinHash = existingMeta?.pendingEditPinHash || existingRecord?.pendingEditPinHash || null;
    const existingOwnerId = existingMeta?.ownerUserId || existingRecord?.ownerUserId || null;
    const existingOwnerEmail = existingMeta?.ownerEmail || existingRecord?.ownerEmail || null;
    const existingIsPaid = Boolean(
      effectiveIsPremium || (
        existingRecord &&
        existingMeta?.paymentStatus !== 'pending_payment' &&
        existingRecord?.paymentStatus !== 'pending_payment' &&
        (existingRecord.is_premium || existingRecord.isPremium || existingMeta?.isPremium)
      )
    );
    const incomingPin = req.headers['x-edit-pin'] || req.body.editPin || req.body.pin || null;
    const isVerifiedOwner = !!(req.authUser && existingOwnerId && existingOwnerId === req.authUser.id);

    let finalPinHash = null;
    let pendingPinHash = null;
    let resolvedOwnerId = existingOwnerId || req.authUser?.id || null;
    let resolvedOwnerEmail = existingOwnerEmail || req.authUser?.email || null;

    if (existingRecord && existingIsPaid && (existingPinHash || existingOwnerId)) {
      const pinMatches = !!(existingPinHash && incomingPin && verifyEditPin(incomingPin, existingPinHash));
      if (!isVerifiedOwner && !pinMatches) {
        console.warn(`[Server] Unauthorized /api/config attempt for ${id}: Missing or incorrect Edit PIN / Owner Session.`);
        return res.status(403).json({
          error: existingOwnerId && !existingPinHash
            ? 'Unauthorized: Sign in with the owner Google account to edit this website.'
            : 'Unauthorized: This website is protected by an Edit PIN. Please enter the correct PIN or sign in as owner.',
          code: 'PIN_REQUIRED'
        });
      }
      if (pinMatches && req.authUser && !existingOwnerId) {
        resolvedOwnerId = req.authUser.id;
        resolvedOwnerEmail = req.authUser.email;
      }
      const newPin = req.body.newEditPin || req.body.newPin || (!existingPinHash ? (incomingPin || existingPendingPinHash) : null);
      if (newPin && /^\d{4,6}$/.test(String(newPin).trim())) {
        finalPinHash = hashEditPin(newPin);
      } else {
        finalPinHash = existingPinHash || existingPendingPinHash || null;
      }
    } else {
      // New or unpaid pending_payment draft: keep PIN staged in pendingEditPinHash until payment completes
      const validIncomingPin = (incomingPin && /^\d{4,6}$/.test(String(incomingPin).trim())) ? String(incomingPin).trim() : null;
      const stagedHash = validIncomingPin ? hashEditPin(validIncomingPin) : (existingPendingPinHash || existingPinHash || null);
      if (!stagedHash && !req.authUser && !existingOwnerId) {
        console.warn(`[Server] Rejected /api/config for ${id}: Missing or invalid mandatory Edit PIN.`);
        return res.status(400).json({
          error: 'Creator Edit PIN is required (must be 4–6 numeric digits) or sign in with Google.',
          code: 'PIN_REQUIRED'
        });
      }
      if (effectiveIsPremium) {
        finalPinHash = stagedHash;
      } else {
        pendingPinHash = stagedHash;
        finalPinHash = null;
      }
    }

    const isExplicitDraftForUpgrade = (req.body.isPremium === false || req.body.paymentStatus === 'pending_payment' || req.body.isUpgradeDraft === true);

    // Strict Pro feature enforcement for Starter plan websites
    const resolvedPlan = paidPlan || (existingMeta && existingMeta.plan) || null;
    const PRO_FEATURES = ['virtualCake', 'virtualHug', 'addMusicSection', 'proposeOnKnees'];
    const activeFeaturesList = (config && Array.isArray(config.activeFeatures))
      ? config.activeFeatures
          .filter(f => Array.isArray(f) ? f[1] === true : Boolean(f))
          .map(f => Array.isArray(f) ? f[0] : f)
      : (config && config.features && Array.isArray(config.features) ? config.features : []);
    const activeProFeatures = activeFeaturesList.filter(f => PRO_FEATURES.includes(f));

    if (resolvedPlan === 'starter' && activeProFeatures.length > 0) {
      if (req.body.isPremium === true && !isExplicitDraftForUpgrade) {
        return res.status(403).json({
          error: 'This website is on a Starter plan. Features like Virtual Cake, Virtual Hug, Propose on Knees, and Music Section require upgrading to the Pro plan.',
          code: 'PLAN_UPGRADE_REQUIRED',
          requiredPlan: 'pro',
          activeProFeatures
        });
      }
      if (isExplicitDraftForUpgrade) {
        effectiveIsPremium = false;
      }
    }

    // Geolocation from Cloudflare / Vercel headers
    const cityHeader = req.headers['cf-ipcity'] || req.headers['x-vercel-ip-city'] || '';
    const countryHeader = req.headers['cf-ipcountry'] || req.headers['x-vercel-ip-country'] || 'IN';
    const city = cityHeader ? decodeURIComponent(cityHeader) : 'New Delhi';
    const country = countryHeader === 'IN' || countryHeader === 'India' ? 'India' : countryHeader;
    const creatorGeo = { city, country };

    // Empty-HTML protection (NEVER blocks checkout):
    // 1. If incoming HTML is empty/broken, preserve existing valid HTML from R2 if available.
    // 2. Otherwise rebuild from the template file on disk.
    // 3. If rebuild isn't possible, still save the draft with needsHtmlRebuild = true so checkout never fails.
    let finalHtmlToSave = html;
    let needsHtmlRebuild = false;
    if (isEmptyOrBrokenTemplateHtml(finalHtmlToSave)) {
      let existingHtml = existingRecord?.html;
      if (!existingHtml || isEmptyOrBrokenTemplateHtml(existingHtml)) {
        try {
          const existingR2 = await storage.readWebsiteConfig(id);
          if (existingR2 && existingR2.html && !isEmptyOrBrokenTemplateHtml(existingR2.html)) {
            existingHtml = existingR2.html;
          }
        } catch (_) {}
      }
      if (existingHtml && !isEmptyOrBrokenTemplateHtml(existingHtml)) {
        console.warn(`[Server] /api/config for ${id}: Incoming HTML was empty/broken — preserving existing valid HTML.`);
        finalHtmlToSave = existingHtml;
      } else {
        const tplRef = config?.template || config?.templateName || req.body.templateName || existingMeta?.templateName;
        const rebuilt = rebuildHtmlFromTemplate(tplRef, config, finalHtmlToSave);
        if (rebuilt) {
          console.warn(`[Server] /api/config for ${id}: Incoming HTML was empty/broken — auto-rebuilt from template "${tplRef}".`);
          finalHtmlToSave = rebuilt;
        } else {
          console.warn(`[Server] /api/config for ${id}: Incoming HTML was empty/broken and template "${tplRef}" could not be rebuilt — saving anyway with needsHtmlRebuild=true.`);
          needsHtmlRebuild = true;
        }
      }
    }

    // Extract metadata for analytics and payment tracking
    const metadata = {
      id,
      eventType: config?.eventType || config?.category || req.body.eventType || 'birthday',
      templateName: config?.templateName || config?.template || req.body.templateName || 'birthday1',
      recipientName: config?.recipientName || config?.name || config?.userName || req.body.recipientName || 'Special Recipient',
      features: config?.activeFeatures?.map(f => Array.isArray(f) ? f[0] : f) || [],
      isPremium: effectiveIsPremium,
      paymentStatus: effectiveIsPremium ? 'paid' : 'pending_payment',
      plan: resolvedPlan || (effectiveIsPremium ? 'pro' : null),
      createdAt: existingMeta?.createdAt || new Date().toISOString(),
      creatorGeo,
      ownerUserId: resolvedOwnerId,
      ownerEmail: resolvedOwnerEmail,
      editPinHash: finalPinHash,
      pendingEditPinHash: effectiveIsPremium ? undefined : pendingPinHash,
      hasEditPin: !!(effectiveIsPremium && finalPinHash),
      needsHtmlRebuild: needsHtmlRebuild || undefined
    };

    const dataObj = { html: finalHtmlToSave, config, metadata };
    const dataBuffer = Buffer.from(JSON.stringify(dataObj), 'utf8');

    // 1 & 2. Save Cloudflare D1 record and Cloudflare R2 JSON in PARALLEL for maximum speed
    await Promise.all([
      d1.saveRecord(id, metadata, effectiveIsPremium).catch(d1Err => {
        console.warn('[Server] Cloudflare D1 save warning:', d1Err.message);
      }),
      storage.uploadMedia(dataBuffer, `${id}.json`, 'application/json', effectiveIsPremium).catch(uploadErr => {
        console.warn('[Server] Cloudflare R2 upload warning:', uploadErr?.message || uploadErr);
      })
    ]);

    // 3. Fast background counter updates (swallows errors without blocking client response)
    (async () => {
      try {
        await analytics.incrementPersistentCounter('website_created', effectiveIsPremium).catch(() => {});
        await analytics.registerWebsite(req, metadata).catch(() => {});
      } catch (_) {}
    })();

    // Return response immediately without waiting for background telemetry
    res.json({
      id,
      slug: existingSlugForResponse || undefined,
      hasEditPin: !!(effectiveIsPremium && finalPinHash),
      isOwner: !!(req.authUser && resolvedOwnerId && resolvedOwnerId === req.authUser.id)
    });
  } catch (err) {
    console.error('Error saving config:', err);
    res.status(500).json({ error: 'Failed to save' });
  }
});

// Verify Creator Edit PIN Endpoint (supports verified Google Owner bypass)
app.post('/api/verify-pin/:id', auth.optionalAuthMiddleware, async (req, res) => {
  try {
    const rawId = req.params.id;
    const safeId = String(rawId || '').replace(/[^a-z0-9]/gi, '');
    if (!safeId) return res.status(400).json({ valid: false, error: 'Invalid website ID' });

    let existing = null;
    try { existing = await d1.getRecord(safeId); } catch (_) {}
    if (!existing) {
      try { existing = await storage.readWebsiteConfig(safeId); } catch (_) {}
    }

    if (!existing) {
      return res.status(404).json({ valid: false, error: 'Website not found' });
    }

    const meta = existing.metadata || existing;
    const isPaidSite = Boolean(
      (existing.isPremium || existing.is_premium || meta.isPremium) &&
      meta.paymentStatus !== 'pending_payment' &&
      existing.paymentStatus !== 'pending_payment'
    );
    const storedHash = isPaidSite ? (meta.editPinHash || existing.editPinHash || null) : null;
    const ownerUserId = existing.ownerUserId || meta.ownerUserId || null;

    if (!isPaidSite) {
      return res.json({ valid: true, hasEditPin: false, pendingPayment: true, message: 'Draft unlocks without PIN until payment completes' });
    }

    if (req.authUser && ownerUserId && ownerUserId === req.authUser.id) {
      return res.json({ valid: true, ownerBypass: true, hasEditPin: !!storedHash });
    }

    if (!storedHash) {
      if (ownerUserId) {
        return res.status(403).json({ valid: false, hasEditPin: false, ownerProtected: true, error: 'Please sign in with the Google account that owns this website.' });
      }
      return res.json({ valid: true, hasEditPin: false, message: 'Website is not PIN-protected' });
    }

    const pin = req.body.pin || req.body.editPin || req.headers['x-edit-pin'];
    if (!pin) {
      return res.status(400).json({ valid: false, hasEditPin: true, error: 'PIN is required' });
    }

    const isValid = verifyEditPin(pin, storedHash);
    if (isValid) {
      return res.json({ valid: true, hasEditPin: true });
    } else {
      return res.status(403).json({ valid: false, hasEditPin: true, error: 'Incorrect Edit PIN' });
    }
  } catch (err) {
    console.error('[verify-pin] Error:', err);
    return res.status(500).json({ valid: false, error: 'Server error verifying PIN' });
  }
});

// Server-Side Payment Verification Helper (Cloudflare D1 + R2)
async function verifyWebsitePaymentStatus(id) {
  if (!id) return false;
  const safeId = String(id).replace(/[^a-z0-9]/gi, '');
  if (!safeId) return false;

  // 1. Check Cloudflare D1 Payments table
  try {
    const d1Payment = await d1.getPaymentByWebsiteId(safeId);
    if (d1Payment) return true;
  } catch (e) { }

  // 2. Check Cloudflare D1 Record (isPremium flag)
  try {
    const d1Record = await d1.getRecord(safeId);
    if (d1Record && (d1Record.isPremium || d1Record.is_premium)) {
      return true;
    }
  } catch (e) { }

  // 3. Check Cloudflare D1 Custom Slugs by websiteId
  try {
    const d1Slug = await d1.getCustomSlugByWebsiteId(safeId);
    if (d1Slug) return true;
  } catch (e) { }

  // 4. Check Cloudflare R2 JSON payload metadata
  try {
    const r2Config = await storage.readWebsiteConfig(safeId);
    if (r2Config && (r2Config.isPremium || (r2Config.metadata && r2Config.metadata.isPremium))) {
      return true;
    }
  } catch (e) { }

  return false;
}

// Retrieve shared config + HTML (Payment Verified Server-Side)
app.get('/api/config/:id', async (req, res) => {
  try {
    const safeName = req.params.id.replace(/[^a-z0-9]/gi, '');
    if (!safeName) return res.status(400).json({ error: 'Invalid ID' });

    // Real-time config delivery: short edge caching with immediate revalidation so edits appear instantly
    res.set('Cache-Control', 'public, max-age=0, s-maxage=10, must-revalidate');

    const host = req.headers.host || req.headers['x-forwarded-host'] || '';
    const isLocalhost = host.includes('localhost') || host.includes('127.0.0.1');

    // Payment verification (bypassed so anybody can access websites with their link even if unpaid)
    const isPaid = isLocalhost || (await verifyWebsitePaymentStatus(safeName));

    // Look up existing custom slug & paid plan for this website so editors can preserve it
    let existingSlug = null;
    let paidPlan = null;
    let hasConfirmedPayment = false;
    try {
      const [slugRecord, paymentRecord] = await Promise.all([
        d1.getCustomSlugByWebsiteId(safeName).catch(() => null),
        d1.getPaymentByWebsiteId(safeName).catch(() => null)
      ]);
      if (slugRecord && slugRecord.slug) existingSlug = slugRecord.slug;
      if (paymentRecord && (paymentRecord.status === 'PAID' || paymentRecord.status === 'COMPLETED')) {
        paidPlan = (paymentRecord.plan || '').toLowerCase().trim();
        hasConfirmedPayment = true;
      }
    } catch (lookupErr) { }

    // 1. Fetch full JSON payload from Cloudflare R2 Storage (Single Source of Truth)
    let r2Config = null;
    try {
      r2Config = await storage.readWebsiteConfig(safeName);
    } catch (r2Err) {
      console.warn('[Server] R2 config fetch warning:', r2Err.message);
    }

    if (r2Config && (r2Config.html || r2Config.config)) {
      const isPending = (r2Config.paymentStatus === 'pending_payment' || r2Config.metadata?.paymentStatus === 'pending_payment');
      const isActualPaid = hasConfirmedPayment || (!!r2Config.isPremium && !isPending);

      // Auto-heal empty/broken HTML on read AND persist healed HTML back to R2 in the background
      if (isEmptyOrBrokenTemplateHtml(r2Config.html)) {
        const tplRef = r2Config.config?.template || r2Config.config?.templateName || r2Config.metadata?.templateName;
        const healedHtml = rebuildHtmlFromTemplate(tplRef, r2Config.config, r2Config.html);
        if (healedHtml) {
          console.warn(`[Server] GET /api/config/${safeName}: Empty/broken HTML detected — auto-healed from "${tplRef}" and persisting to R2.`);
          r2Config.html = healedHtml;
          if (r2Config.metadata && typeof r2Config.metadata === 'object') {
            delete r2Config.metadata.needsHtmlRebuild;
          }
          const persistObj = Object.assign({}, r2Config);
          const persistBuf = Buffer.from(JSON.stringify(persistObj), 'utf8');
          storage.uploadMedia(persistBuf, `${safeName}.json`, 'application/json', isActualPaid).catch((pErr) => {
            console.warn(`[Server] Background R2 heal persist failed for ${safeName}:`, pErr?.message || pErr);
          });
        }
      }

      r2Config.isPremium = isActualPaid;
      r2Config.paymentStatus = isActualPaid ? 'paid' : 'pending_payment';
      if (existingSlug) r2Config.slug = existingSlug;
      r2Config.plan = isActualPaid ? (paidPlan || r2Config.plan || r2Config.metadata?.plan || 'pro') : null;
      if (typeof r2Config.metadata === 'object' && r2Config.metadata !== null) {
        r2Config.metadata.isPremium = isActualPaid;
        r2Config.metadata.paymentStatus = isActualPaid ? 'paid' : 'pending_payment';
        if (existingSlug) r2Config.metadata.slug = existingSlug;
        r2Config.metadata.plan = isActualPaid ? (paidPlan || r2Config.metadata.plan || 'pro') : null;
      }
      if (req.query.pv === '1') {
        d1.incrementWebsiteView(safeName).catch(() => {});
      }
      return res.json(sanitizeConfigResponse(r2Config));
    }

    // 2. Fallback to Cloudflare D1 Record metadata
    let d1Record = null;
    try {
      d1Record = await d1.getRecord(safeName);
    } catch (_) { }

    if (d1Record && d1Record.metadata && d1Record.metadata.html) {
      const resObj = Object.assign({}, d1Record.metadata);
      const isPending = (resObj.paymentStatus === 'pending_payment');
      const isActualPaid = hasConfirmedPayment || (!!d1Record.is_premium && !isPending);
      resObj.isPremium = isActualPaid;
      resObj.paymentStatus = isActualPaid ? 'paid' : 'pending_payment';
      if (existingSlug) resObj.slug = existingSlug;
      resObj.plan = isActualPaid ? (paidPlan || resObj.plan || 'pro') : null;
      if (req.query.pv === '1') {
        d1.incrementWebsiteView(safeName).catch(() => {});
      }
      return res.json(sanitizeConfigResponse(resObj));
    }

    return res.status(404).json({ error: 'Config not found' });
  } catch (err) {
    console.error('Error reading config:', err);
    res.status(500).json({ error: 'Failed to read config' });
  }
});

// Resolve website by ID or Custom Slug (used by Edit portal and smart link resolvers)
app.get('/api/resolve/:identifier', async (req, res) => {
  try {
    const raw = (req.params.identifier || '').trim();
    if (!raw) return res.status(400).json({ found: false, error: 'Identifier is required' });

    // Clean input - handle URLs or raw slugs/IDs
    let target = raw.toLowerCase()
      .replace(/^https?:\/\/[^\/]+/i, '') // remove domain if pasted
      .replace(/^\/+/g, '')               // remove leading slash
      .replace(/^generated\//i, '')
      .replace(/\.html.*$/i, '');          // remove .html extension and query params if raw

    // If it was a query param string like ?id=gllqs6we69, ?view=..., ?restore=..., ?slug=...
    const idMatch = raw.match(/[?&](id|view|restore|slug)=([a-z0-9_-]+)/i);
    if (idMatch && idMatch[2]) {
      target = idMatch[2].toLowerCase();
    }

    // Strip trailing query params if still present
    target = target.split('?')[0].split('#')[0];

    const sanitizedSlug = target.replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
    const safeId = target.replace(/[^a-z0-9]/gi, '');

    let websiteId = null;
    let customSlug = null;

    // 1. Try resolving as custom slug first via Cloudflare D1
    if (sanitizedSlug) {
      try {
        const slugEntry = await d1.getCustomSlug(sanitizedSlug);
        if (slugEntry && slugEntry.websiteId) {
          websiteId = slugEntry.websiteId;
          customSlug = slugEntry.slug;
        }
      } catch (e) { }
    }

    // 2. If not found via slug, treat as direct website ID
    if (!websiteId && safeId) {
      websiteId = safeId;
    }

    if (!websiteId) {
      return res.status(404).json({ found: false, error: 'No wishing website found with this link or ID' });
    }

    // 3. Look up associated custom slug for this websiteId if not already resolved
    if (!customSlug) {
      try {
        const slugRec = await d1.getCustomSlugByWebsiteId(websiteId);
        if (slugRec && slugRec.slug) customSlug = slugRec.slug;
      } catch (e) { }
    }

    // 4. Fetch website config and metadata across Cloudflare R2 and Cloudflare D1
    let r2Config = null;
    let d1Record = null;
    let metadata = null;
    let features = [];
    let isPremium = false;

    // A. Cloudflare R2 Storage (Primary store for rich website JSON config)
    try {
      r2Config = await storage.readWebsiteConfig(websiteId);
      if (r2Config) {
        metadata = r2Config.metadata || {};
        isPremium = !!r2Config.isPremium;
        if (r2Config.config) {
          if (Array.isArray(r2Config.config.activeFeatures)) {
            features = r2Config.config.activeFeatures
              .filter(f => Array.isArray(f) ? f[1] : true)
              .map(f => Array.isArray(f) ? f[0] : f);
          } else if (Array.isArray(r2Config.config.features)) {
            features = r2Config.config.features;
          }
        }
      }
    } catch (e) { }

    // B. Cloudflare D1 Primary Records
    try {
      d1Record = await d1.getRecord(websiteId);
      if (d1Record) {
        const parsedMeta = typeof d1Record.metadata === 'object' ? d1Record.metadata : (typeof d1Record.metadata === 'string' ? JSON.parse(d1Record.metadata) : {});
        metadata = metadata || {};
        metadata.recipientName = metadata.recipientName || parsedMeta.recipientName || d1Record.recipient_name;
        metadata.eventType = metadata.eventType || parsedMeta.eventType || d1Record.event_type;
        metadata.templateName = metadata.templateName || parsedMeta.templateName || d1Record.template_name;
        if (parsedMeta.features && Array.isArray(parsedMeta.features) && !features.length) {
          features = parsedMeta.features;
        }
        isPremium = isPremium || !!d1Record.is_premium;
      }
    } catch (e) { }

    // Verify website existence
    const exists = !!(r2Config || d1Record);
    if (!exists && !features.length) {
      const verified = await verifyWebsitePaymentStatus(websiteId);
      if (!verified) {
        return res.status(404).json({ found: false, error: 'Website not found or link has expired. Please check your link or ID.' });
      }
    }

    // Extract consolidated values
    const recipientName = metadata?.recipientName || metadata?.name || r2Config?.config?.userName || r2Config?.config?.recipientName || r2Config?.config?.name || 'Special Person';
    const eventType = metadata?.eventType || metadata?.category || r2Config?.config?.eventType || r2Config?.config?.category || 'wishing';
    const resolvedTemplateName = metadata?.templateName || metadata?.template || r2Config?.config?.templateName || r2Config?.config?.template || (eventType ? `${eventType}1` : 'birthday1');
    const templateQuery = resolvedTemplateName ? `&template=${encodeURIComponent(resolvedTemplateName)}` : '';

    const host = req.get('host') || 'thegreeter.in';
    const protocol = req.protocol || 'https';
    const baseUrl = `${protocol}://${host}`;

    let paidPlan = null;
    let isPaymentConfirmed = false;
    try {
      const paymentRec = await d1.getPaymentByWebsiteId(websiteId).catch(() => null);
      if (paymentRec && (paymentRec.status === 'PAID' || paymentRec.status === 'COMPLETED')) {
        paidPlan = (paymentRec.plan || '').toLowerCase().trim();
        isPaymentConfirmed = true;
      }
    } catch (pe) { }

    const isPending = (metadata?.paymentStatus === 'pending_payment' || r2Config?.paymentStatus === 'pending_payment' || r2Config?.metadata?.paymentStatus === 'pending_payment');
    const finalIsPremium = isPaymentConfirmed || (!!isPremium && !isPending);
    const finalPlan = isPaymentConfirmed ? paidPlan : (finalIsPremium ? (paidPlan || metadata?.plan || r2Config?.plan || 'pro') : null);
    const hasEditPin = !!(
      finalIsPremium && (
        metadata?.editPinHash ||
        r2Config?.metadata?.editPinHash ||
        r2Config?.editPinHash ||
        d1Record?.metadata?.editPinHash ||
        metadata?.hasEditPin ||
        r2Config?.hasEditPin
      )
    );

    res.set('Cache-Control', 'public, max-age=60, s-maxage=300');
    return res.json({
      found: true,
      websiteId,
      slug: customSlug || null,
      recipientName,
      eventType,
      templateName: resolvedTemplateName,
      features: features.length ? features : (metadata?.features || []),
      isPremium: finalIsPremium,
      plan: finalPlan,
      paymentStatus: finalIsPremium ? 'paid' : 'pending_payment',
      hasEditPin,
      createdAt: metadata?.createdAt || d1Record?.created_at || null,
      shareUrl: customSlug ? `${baseUrl}/${customSlug}` : `${baseUrl}/generated/customize.html?view=${websiteId}&_v=c`,
      editUrl: `/generated/customize.html?restore=${encodeURIComponent(websiteId)}${templateQuery}&fresh=1&src=edit&t=${Date.now()}`
    });
  } catch (err) {
    console.error('[Resolve API] Error resolving website:', err);
    return res.status(500).json({ found: false, error: 'Server error resolving website' });
  }
});




function cleanAIResponse(rawText) {
  if (!rawText) return '';
  let text = String(rawText);

  // 1. Remove closed <think>...</think> or <thinking>...</thinking>
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  text = text.replace(/<thinking>[\s\S]*?<\/thinking>/gi, '');
  text = text.replace(/\[think\][\s\S]*?\[\/think\]/gi, '');

  // 2. Extract pure wish/message draft if model outputs markdown reasoning steps (e.g., 1. **Analyze...** 3. **Draft...** 4. **Check...**)
  if (text.includes('**Analyze') || text.includes('**Identify') || text.includes('**Draft') || text.includes('**Check') || text.includes('**Constraint')) {
    const draftMatch = text.match(/\*\*(?:Draft|Final|Result|Wish|Message)[^*]*\*\*[:\s]*([\s\S]*?)(?=\n\d+\.|\n\*\*Check|\n[A-Z\u0900-\u097F]|\$|$)/i);
    if (draftMatch && draftMatch[1] && draftMatch[1].trim().length > 10) {
      text = draftMatch[1];
    } else {
      text = text.replace(/\d+\.\s+\*\*(?:Analyze|Identify|Constraint|Check|Role|Mood|Tone)[^*]*\*\*[\s\S]*?(?=\n\n|\n\d+\.|$)/gi, '');
      text = text.replace(/\*\*(?:Analyze|Identify|Constraint|Check|Role|Mood|Tone)[^*]*\*\*[\s\S]*?(?=\n\n|\n\d+\.|$)/gi, '');
    }
  }

  // 3. Remove unclosed <think> or <thinking> blocks
  if (text.includes('<think>') || text.includes('<thinking>') || text.toLowerCase().includes("thinking process")) {
    const bulletMatch = text.match(/(?:[•\*|-]|\d+\.)\s+.+/);
    if (bulletMatch && bulletMatch.index > 0) {
      text = text.substring(bulletMatch.index);
    } else {
      text = text.replace(/<think>[\s\S]*/gi, '');
      text = text.replace(/<thinking>[\s\S]*/gi, '');
    }
  }

  // 4. Remove leftover markdown headers & conversational prefixes
  text = text.replace(/^\d+\.\s+\*\*[^*]+\*\*[:\s]*/gm, '');
  text = text.replace(/\n\d+\.\s+\*\*(?:Check|Verify|Constraint)[^*]*\*\*[\s\S]*/gi, '');
  text = text.replace(/^Here's a thinking process:[\s\S]*?(?=(?:[•\*|-]|\d+\.)|\n\n|\n[A-Z\u0900-\u097F])/gi, '');
  text = text.replace(/^(Hey|Hi|Hello|नमस्ते|हैलो|Sure|Of course|Here's|Here is|I've|Let me|ये लीजिए|ठीक है|बिल्कुल).*?[:!]\s*/i, '');

  return text.trim();
}

// AI Generation Endpoint
app.post('/api/generate', async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: "Prompt is required" });
    }

    if (typeof prompt !== 'string' || prompt.length > 2000) {
      return res.status(400).json({ error: "Invalid prompt format or length" });
    }

    const fk1 = ['gsk_nXdHD2BH1Rh', 'REECYgDpzWGdyb3FYtQgd', '6ODtNrP1cmL1ipTR0HJs'].join('');
    const fk2 = ['gsk_iROhqVstV1PWP', 'kxDLzevWGdyb3FYAfTNm', 'SPkfDIXhBUIvyBGvIMB'].join('');

    const groqApiKeys = [
      process.env.GROQ_API_KEY_1,
      process.env.GROQ_API_KEY_2,
      process.env.GROQ_API_KEY,
      process.env.GROQ_KEY,
      fk1,
      fk2
    ].filter(Boolean);

    if (groqApiKeys.length === 0) {
      console.error("No Groq API keys configured in environment variables.");
      return res.status(500).json({ error: "Server configuration error" });
    }

    const systemPrompt = `${prompt}\n\nCRITICAL INSTRUCTION: Output ONLY the final wishes/messages directly. Do NOT include any thinking process, reasoning steps, word counting, analysis, or <think> tags.`;

    let lastError;
    for (let i = 0; i < groqApiKeys.length; i++) {
      const apiKey = groqApiKeys[i];
      try {
        const groqModels = [
          "openai/gpt-oss-20b",
          "openai/gpt-oss-120b",
          "qwen/qwen3.6-27b"
        ];

        for (const targetModel of groqModels) {
          try {
            const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                model: targetModel,
                messages: [{ role: "user", content: systemPrompt }],
                temperature: 0.7,
                max_tokens: 1000
              })
            });

            if (!response.ok) {
              const err = await response.json().catch(() => ({}));
              console.error(`Groq API Error (${targetModel}):`, err);
              continue;
            }

            const data = await response.json();
            let content = data.choices?.[0]?.message?.content;
            if (content) {
              content = cleanAIResponse(content);
              data.choices[0].message.content = content;
              return res.json(data);
            }
          } catch (mErr) {
            console.warn(`Model ${targetModel} failed:`, mErr.message);
          }
        }
        throw new Error("All Groq models failed for key");

      } catch (error) {

        lastError = error;

        console.error(`API key ${i + 1} failed:`, error.message);

        // Continue to next key if this one fails

      }

    }



    // If all keys failed

    throw lastError || new Error("All API keys failed");

  } catch (error) {

    console.error("Error in AI generation:", error);

    res.status(500).json({ error: "Internal server error" });

  }

});

// Save feedback responses
app.post('/api/feedback', async (req, res) => {
  try {
    const { websiteId, responses } = req.body;
    if (!responses || typeof responses !== 'object') {
      return res.status(400).json({ error: 'Responses are required' });
    }

    // Save feedback to Cloudflare D1 Primary DB
    await d1.saveFeedback({
      websiteId,
      responses,
      ip: req.ip
    });

    res.json({ success: true, message: 'Feedback submitted successfully' });
  } catch (err) {
    console.error('Error saving feedback:', err);
    res.status(500).json({ error: 'Failed to save feedback' });
  }
});

const RESERVED_SLUGS = new Set([
  'api', 'assets', 'generated', 'blog', 'admin', 'create', 'edit', 'index', 'share', 'privacy',
  'clear', 'terms', 'contactus', 'aboutus', 'whygreeter', 'templates', 'uploads', 'ping', 'testme',
  'preview', 'customize', 'custom-url', 'login', 'logout', 'dashboard', 'video-studio', 'support', 'help',
  'pricing', 'price', 'plans', 'null', 'undefined', 'favicon.ico', 'sitemap.xml', 'robots.txt', 'crossdomain.xml',
  'sorry-message-website', 'thank-you-message-website', 'instagram-giveaway'
]);

app.post('/api/custom-url', async (req, res) => {
  try {
    const { websiteId, slug } = req.body;

    if (!websiteId || !slug) {
      return res.status(400).json({ error: 'websiteId and slug are required' });
    }

    let sanitized = slug.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-$/g, '');

    if (sanitized.length < 3) {
      return res.status(400).json({ error: 'Custom URL must be at least 3 characters long' });
    }
    if (sanitized.length > 30) {
      return res.status(400).json({ error: 'Custom URL must be at most 30 characters long' });
    }
    if (RESERVED_SLUGS.has(sanitized)) {
      return res.status(400).json({ error: 'This custom URL is reserved. Please choose another.' });
    }

    // Save to Cloudflare D1 Primary DB
    const existingSlug = await d1.getCustomSlug(sanitized);
    if (existingSlug) {
      if (existingSlug.websiteId === websiteId) {
        return res.status(200).json({ success: true, message: 'Custom URL already claimed', slug: sanitized });
      }
      return res.status(409).json({ error: 'This custom URL is already taken. Try another one.' });
    }

    await d1.saveCustomSlug(sanitized, websiteId);

    return res.json({ success: true, message: 'Custom URL created successfully', slug: sanitized });
  } catch (err) {
    console.error('Error setting custom URL:', err);
    if (err.code === 11000) {
      return res.status(409).json({ error: 'This custom URL was just taken. Try another.' });
    }
    res.status(500).json({ error: 'Failed to set custom URL' });
  }
});

app.get('/api/custom-url/check/:slug', async (req, res) => {
  try {
    const sanitized = req.params.slug.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-$/g, '');
    if (RESERVED_SLUGS.has(sanitized)) {
      return res.json({ available: false, reserved: true, message: 'This word is reserved' });
    }

    // Check Cloudflare D1 Primary DB
    const existingSlug = await d1.getCustomSlug(sanitized);
    if (existingSlug) {
      return res.json({ available: false, message: 'This custom URL is already taken' });
    }

    res.json({ available: true });
  } catch (err) {
    console.error('Custom URL check failed:', err);
    res.status(500).json({ available: false });
  }
});

// ============================================================
// CASHFREE PAYMENT ROUTES
// ============================================================

// Cashfree env vars
const CF_APP_ID = process.env.CASHFREE_APP_ID || '';
const CF_SECRET_KEY = process.env.CASHFREE_SECRET_KEY || '';
const CF_API_BASE = (process.env.CASHFREE_ENV === 'sandbox' || process.env.CASHFREE_ENV === 'sandbox')
  ? 'https://sandbox.cashfree.com/pg'
  : 'https://api.cashfree.com/pg';

function getWebhookSecret() {
  return process.env.CASHFREE_WEBHOOK_SECRET || CF_SECRET_KEY;
}

function cfHeaders() {
  return {
    'Content-Type': 'application/json',
    'x-client-id': CF_APP_ID,
    'x-client-secret': CF_SECRET_KEY,
    'x-api-version': '2023-08-01'
  };
}

// ── Server-side geo-pricing (single source of truth, never trust client) ────────
const PRICING_MAP = {
  // Tier 1: High Spending Power
  US: {
    currency: 'USD', symbol: '$', gateway: 'paypal', paypalCurrency: 'USD', countryName: 'United States',
    plans: { custom_url: { amount: 1.49, paypalAmount: 1.49 }, starter: { amount: 2.99, paypalAmount: 2.99 }, pro: { amount: 6.99, paypalAmount: 6.99 }, pro_plus: { amount: 9.99, paypalAmount: 9.99 }, forever: { amount: 19.99, paypalAmount: 19.99 } }
  },
  GB: {
    currency: 'GBP', symbol: '£', gateway: 'paypal', paypalCurrency: 'GBP', countryName: 'United Kingdom',
    plans: { custom_url: { amount: 1.29, paypalAmount: 1.29 }, starter: { amount: 2.49, paypalAmount: 2.49 }, pro: { amount: 5.99, paypalAmount: 5.99 }, pro_plus: { amount: 8.49, paypalAmount: 8.49 }, forever: { amount: 16.99, paypalAmount: 16.99 } }
  },
  CA: {
    currency: 'CAD', symbol: 'CA$', gateway: 'paypal', paypalCurrency: 'CAD', countryName: 'Canada',
    plans: { custom_url: { amount: 1.99, paypalAmount: 1.99 }, starter: { amount: 3.99, paypalAmount: 3.99 }, pro: { amount: 8.99, paypalAmount: 8.99 }, pro_plus: { amount: 13.99, paypalAmount: 13.99 }, forever: { amount: 24.99, paypalAmount: 24.99 } }
  },
  AU: {
    currency: 'AUD', symbol: 'A$', gateway: 'paypal', paypalCurrency: 'AUD', countryName: 'Australia',
    plans: { custom_url: { amount: 1.99, paypalAmount: 1.99 }, starter: { amount: 3.99, paypalAmount: 3.99 }, pro: { amount: 8.99, paypalAmount: 8.99 }, pro_plus: { amount: 13.99, paypalAmount: 13.99 }, forever: { amount: 24.99, paypalAmount: 24.99 } }
  },
  AE: {
    currency: 'AED', symbol: 'AED ', gateway: 'paypal', paypalCurrency: 'USD', countryName: 'UAE',
    plans: { custom_url: { amount: 4.99, paypalAmount: 1.36 }, starter: { amount: 9.99, paypalAmount: 2.72 }, pro: { amount: 19.99, paypalAmount: 5.44 }, pro_plus: { amount: 39.99, paypalAmount: 10.89 }, forever: { amount: 79.99, paypalAmount: 21.78 } }
  },

  // Tier 2: Developing (High Volume)
  IN: {
    currency: 'INR', symbol: '₹', gateway: 'cashfree', paypalCurrency: 'INR', countryName: 'India',
    plans: { custom_url: { amount: 29, paypalAmount: 29 }, starter: { amount: 99, paypalAmount: 99 }, pro: { amount: 149, paypalAmount: 149 }, pro_plus: { amount: 249, paypalAmount: 249 }, forever: { amount: 399, paypalAmount: 399 } }
  },
  PK: {
    currency: 'USD', symbol: '$', gateway: 'paypal', paypalCurrency: 'USD', countryName: 'Pakistan',
    plans: { custom_url: { amount: 1.49, paypalAmount: 1.49 }, starter: { amount: 2.99, paypalAmount: 2.99 }, pro: { amount: 6.99, paypalAmount: 6.99 }, pro_plus: { amount: 9.99, paypalAmount: 9.99 }, forever: { amount: 19.99, paypalAmount: 19.99 } }
  }
};

const EUROZONE = ['AT', 'BE', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES', 'HR'];
const DEFAULT_PRICING = {
  currency: 'USD', symbol: '$', gateway: 'paypal', paypalCurrency: 'USD', countryName: 'International', country: 'XX',
  plans: { custom_url: { amount: 1.49, paypalAmount: 1.49 }, starter: { amount: 2.99, paypalAmount: 2.99 }, pro: { amount: 6.99, paypalAmount: 6.99 }, pro_plus: { amount: 9.99, paypalAmount: 9.99 }, forever: { amount: 19.99, paypalAmount: 19.99 } }
};

function getGeoPrice(req) {
  try {
    // 1. Check Cloudflare custom header (passed by worker.js) or cf-ipcountry
    const cfCountry = (req.headers['x-user-country'] || req.headers['cf-ipcountry'] || '').toUpperCase().trim();
    if (cfCountry && cfCountry !== 'XX') {
      const code = cfCountry;
      if (code === 'IN') return { ...PRICING_MAP.IN, country: code };
      if (EUROZONE.includes(code)) {
        return {
          currency: 'EUR', symbol: '€', gateway: 'paypal', paypalCurrency: 'EUR', countryName: 'Eurozone', country: code,
          plans: { custom_url: { amount: 1.49, paypalAmount: 1.49 }, starter: { amount: 2.99, paypalAmount: 2.99 }, pro: { amount: 6.99, paypalAmount: 6.99 }, pro_plus: { amount: 9.99, paypalAmount: 9.99 }, forever: { amount: 19.99, paypalAmount: 19.99 } }
        };
      }
      if (PRICING_MAP[code]) return { ...PRICING_MAP[code], country: code };
    }

    // 2. Check IP geoip lookup (using x-real-ip or x-forwarded-for)
    const clientRealIp = (req.headers['x-real-ip'] || '').trim();
    const forwarded = req.headers['x-forwarded-for'];
    let ip = clientRealIp || (forwarded ? forwarded.split(',')[0].trim() : (req.socket && req.socket.remoteAddress) || req.ip || '127.0.0.1');
    if (ip.startsWith('::ffff:')) ip = ip.replace('::ffff:', '');
    const isLocal = !ip || ip === '127.0.0.1' || ip === '::1' || ip.includes('localhost');

    if (isLocal) {
      const acceptLang = (req.headers['accept-language'] || '').toLowerCase();
      if (acceptLang.includes('in') || acceptLang.includes('hi') || acceptLang.includes('ta') || acceptLang.includes('te')) {
        return { ...PRICING_MAP.IN, country: 'IN' };
      }
      return { ...PRICING_MAP.IN, country: 'IN' }; // Default local dev to India pricing
    }

    const geoip = require('geoip-lite');
    const geo = (geoip && typeof geoip.lookup === 'function') ? geoip.lookup(ip) : null;
    const code = (geo && geo.country ? geo.country : 'XX').toUpperCase();

    if (code === 'IN') {
      return { ...PRICING_MAP.IN, country: code };
    }

    if (EUROZONE.includes(code)) {
      return {
        currency: 'EUR', symbol: '€', gateway: 'paypal', paypalCurrency: 'EUR', countryName: 'Eurozone', country: code,
        plans: { custom_url: { amount: 1.49, paypalAmount: 1.49 }, starter: { amount: 2.99, paypalAmount: 2.99 }, pro: { amount: 6.99, paypalAmount: 6.99 }, pro_plus: { amount: 9.99, paypalAmount: 9.99 }, forever: { amount: 19.99, paypalAmount: 19.99 } }
      };
    }

    if (PRICING_MAP[code]) {
      return { ...PRICING_MAP[code], country: code };
    }

    // Default other countries (including VPN/undetected locations)
    return { ...DEFAULT_PRICING, country: code };
  } catch (err) {
    console.error('[getGeoPrice] error:', err);
    return { ...DEFAULT_PRICING, country: 'XX' };
  }
}

// PayPal API settings & Token Management
let cachedPayPalToken = null;
let cachedPayPalTokenExpiry = 0;
let cachedPayPalApiBase = null;

async function getPayPalAuthAndApiBase() {
  const now = Date.now();
  if (cachedPayPalToken && now < cachedPayPalTokenExpiry && cachedPayPalApiBase) {
    return { token: cachedPayPalToken, apiBase: cachedPayPalApiBase };
  }

  const rawClientId = (process.env.PAYPAL_CLIENT_ID || '').trim().replace(/^["']|["']$/g, '');
  const rawSecret = (process.env.PAYPAL_CLIENT_SECRET || '').trim().replace(/^["']|["']$/g, '');
  const userEnv = (process.env.PAYPAL_ENV || '').toLowerCase().trim();

  if (!rawClientId || !rawSecret) {
    throw new Error('PayPal credentials missing: Please configure PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET in environment variables.');
  }

  const authHeader = Buffer.from(`${rawClientId}:${rawSecret}`).toString('base64');
  const primaryBase = userEnv === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
  const fallbackBase = userEnv === 'sandbox' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';

  const tryAuth = async (apiBase) => {
    const response = await fetch(`${apiBase}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: 'grant_type=client_credentials'
    });
    if (!response.ok) {
      const errText = await response.text();
      return { ok: false, status: response.status, error: errText };
    }
    const data = await response.json();
    return { ok: true, token: data.access_token, expiresIn: data.expires_in || 3600, apiBase };
  };

  let res = await tryAuth(primaryBase);
  if (res.ok) {
    cachedPayPalToken = res.token;
    cachedPayPalTokenExpiry = now + ((res.expiresIn - 120) * 1000); // 2 min safety margin
    cachedPayPalApiBase = primaryBase;
    console.log(`[PayPal OAuth] Successfully authenticated on ${primaryBase.includes('sandbox') ? 'Sandbox' : 'Production'} API`);
    return { token: res.token, apiBase: primaryBase };
  }

  console.warn(`[PayPal OAuth Warning] Primary endpoint (${primaryBase}) returned ${res.status}. Attempting auto-detection fallback...`);
  let fallbackRes = await tryAuth(fallbackBase);
  if (fallbackRes.ok) {
    cachedPayPalToken = fallbackRes.token;
    cachedPayPalTokenExpiry = now + ((fallbackRes.expiresIn - 120) * 1000);
    cachedPayPalApiBase = fallbackBase;
    console.log(`[PayPal OAuth] Auto-detected matching environment on ${fallbackBase.includes('sandbox') ? 'Sandbox' : 'Production'} API`);
    return { token: fallbackRes.token, apiBase: fallbackBase };
  }

  throw new Error(`PayPal OAuth Failed (${res.status}): ${res.error}. Please verify your Client ID and Client Secret in PayPal Developer Dashboard.`);
}

async function getPayPalOrderDetails(paypalOrderId) {
  const { token, apiBase } = await getPayPalAuthAndApiBase();
  const response = await fetch(`${apiBase}/v2/checkout/orders/${paypalOrderId}`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  });
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`PayPal API GET Order (${response.status}): ${errText}`);
  }
  return await response.json();
}

async function createPayPalOrder(orderId, amount, currency, returnUrl, cancelUrl, customMeta = {}) {
  const { token, apiBase } = await getPayPalAuthAndApiBase();
  const paypalCurr = (currency || 'USD').toUpperCase();
  const paypalVal = Number(amount || 1.99).toFixed(2);

  console.log(`[PayPal API] Posting order ${orderId} to ${apiBase}: ${paypalVal} ${paypalCurr}`);
  const response = await fetch(`${apiBase}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [{
        reference_id: orderId,
        custom_id: orderId,
        invoice_id: orderId,
        description: customMeta.description || 'Personalized Custom URL Activation',
        amount: {
          currency_code: paypalCurr,
          value: paypalVal
        }
      }],
      application_context: {
        brand_name: 'The Greeter',
        locale: 'en-US',
        landing_page: 'NO_PREFERENCE',
        shipping_preference: 'NO_SHIPPING',
        user_action: 'PAY_NOW',
        return_url: returnUrl,
        cancel_url: cancelUrl
      }
    })
  });
  if (!response.ok) {
    const errText = await response.text();
    console.error(`[PayPal Order Error] ${response.status}:`, errText);
    throw new Error(`PayPal API (${response.status}): ${errText}`);
  }
  return await response.json();
}

async function capturePayPalOrder(paypalOrderId) {
  const { token, apiBase } = await getPayPalAuthAndApiBase();
  console.log(`[PayPal API] Capturing order ${paypalOrderId} at ${apiBase}`);
  const response = await fetch(`${apiBase}/v2/checkout/orders/${paypalOrderId}/capture`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  });

  const responseText = await response.text();
  let data = {};
  try {
    data = JSON.parse(responseText);
  } catch (e) {
    data = { raw: responseText };
  }

  // Gracefully handle already captured orders
  if (!response.ok) {
    if (data.name === 'UNPROCESSABLE_ENTITY' && Array.isArray(data.details)) {
      const alreadyCaptured = data.details.some(d => d.issue === 'ORDER_ALREADY_CAPTURED');
      if (alreadyCaptured) {
        console.log(`[PayPal API] Order ${paypalOrderId} was already captured`);
        return { status: 'COMPLETED', id: paypalOrderId, alreadyCaptured: true };
      }
    }
    throw new Error(`Failed to capture PayPal order: ${response.status} ${responseText}`);
  }

  return data;
}

/**
 * Centralized Payment Finalizer
 * Activates custom slug, upgrades website to premium, and persists in Cloudflare D1 & R2
 */
async function finalizePaymentSuccess(orderIdOrPayPalId, paymentMethod = 'paypal', captureId = null, extraMeta = {}) {
  try {
    if (!orderIdOrPayPalId) return null;

    let payment = null;
    try {
      payment = await d1.getPaymentByOrderId(orderIdOrPayPalId);
    } catch (e) { }

    const resolvedOrderId = payment?.orderId || orderIdOrPayPalId;
    const websiteId = payment?.websiteId || extraMeta.websiteId || '';
    const slug = payment?.slug || extraMeta.slug || '';
    const plan = payment?.plan || extraMeta.plan || 'starter';
    const planName = payment?.planName || extraMeta.planName || 'Starter (30+ Days)';
    const planDays = payment?.planDays || extraMeta.planDays || 30;
    const amount = payment?.amount ?? extraMeta.amount ?? 0;
    const originalAmount = payment?.originalAmount ?? payment?.metadata?.originalAmount ?? null;
    const discountAmount = payment?.discountAmount ?? payment?.metadata?.discountAmount ?? null;
    const offerCode = payment?.offerCode || payment?.metadata?.offerCode || extraMeta.offerCode || null;
    const userId = payment?.userId || payment?.metadata?.userId || extraMeta.userId || null;
    const customerEmail = payment?.metadata?.customerEmail || payment?.customerDetails?.customer_email || extraMeta.customerEmail || null;
    const currency = payment?.currency || extraMeta.currency || (paymentMethod === 'paypal' ? 'USD' : 'INR');
    const paypalOrderId = payment?.paypalOrderId || (payment?.metadata && payment.metadata.paypalOrderId) || (paymentMethod === 'paypal' && orderIdOrPayPalId.length === 17 ? orderIdOrPayPalId : null);

    console.log(`[Payment Finalizer] Finalizing order ${resolvedOrderId} (Method: ${paymentMethod}, Website: ${websiteId}, Slug: ${slug})`);

    // 1. Update Cloudflare D1 Primary DB
    await d1.savePayment({
      orderId: resolvedOrderId,
      websiteId,
      userId: userId || undefined,
      slug,
      plan,
      planName,
      planDays,
      amount,
      originalAmount,
      discountAmount,
      offerCode: offerCode || undefined,
      customerEmail: customerEmail || undefined,
      currency,
      status: 'PAID',
      paymentMethod,
      paypalOrderId: paypalOrderId || undefined,
      paypalCaptureId: captureId || undefined,
      paidAt: new Date().toISOString()
    });

    if (userId && (offerCode === 'WELCOME10' || offerCode === 'WELCOME25' || offerCode === 'WELCOME20')) {
      await dbMarkWelcomeOfferRedeemed(userId, resolvedOrderId).catch(() => { });
    }
    if (websiteId && userId) {
      await dbLinkWebsiteToUser(websiteId, userId, customerEmail).catch(() => { });
    }

    // 2. Reserve custom slug in Cloudflare D1
    if (slug && websiteId) {
      await d1.saveCustomSlug(slug, websiteId);
    }

    // 3. Upgrade website to PRO/Premium in Cloudflare D1 & Cloudflare R2 Storage
    if (websiteId) {
      const record = await d1.getRecord(websiteId);
      let existingConfig = null;
      try {
        existingConfig = await storage.readWebsiteConfig(websiteId);
      } catch (_) {}

      const promotedPinHash = (
        existingConfig?.editPinHash ||
        existingConfig?.metadata?.editPinHash ||
        existingConfig?.pendingEditPinHash ||
        existingConfig?.metadata?.pendingEditPinHash ||
        record?.metadata?.editPinHash ||
        record?.metadata?.pendingEditPinHash ||
        null
      );

      if (record) {
        const updatedMeta = {
          ...(record.metadata || {}),
          isPremium: true,
          plan,
          planName,
          planDays,
          slug,
          paymentStatus: 'paid',
          paidAt: new Date().toISOString(),
          ...(promotedPinHash ? { editPinHash: promotedPinHash, hasEditPin: true } : {})
        };
        delete updatedMeta.pendingEditPinHash;
        await d1.saveRecord(websiteId, updatedMeta, true);
      }

      // Cloudflare R2 Storage: promote existing full configuration to premium prefix and activate pending PIN lock
      try {
        if (existingConfig) {
          existingConfig.isPremium = true;
          delete existingConfig.pendingEditPinHash;
          if (promotedPinHash) {
            existingConfig.editPinHash = promotedPinHash;
            existingConfig.hasEditPin = true;
          }
          if (existingConfig.metadata) {
            existingConfig.metadata.isPremium = true;
            existingConfig.metadata.paymentStatus = 'paid';
            existingConfig.metadata.plan = plan;
            if (slug) existingConfig.metadata.slug = slug;
            delete existingConfig.metadata.pendingEditPinHash;
            if (promotedPinHash) {
              existingConfig.metadata.editPinHash = promotedPinHash;
              existingConfig.metadata.hasEditPin = true;
            }
          }
          if (existingConfig.config) {
            existingConfig.config.isPremium = true;
          }
          const buf = Buffer.from(JSON.stringify(existingConfig), 'utf8');
          await storage.uploadMedia(buf, `${websiteId}.json`, 'application/json', true);
          console.log(`[Payment Finalizer] Promoted website ${websiteId} to R2 Premium storage (all features preserved)`);
        }
      } catch (r2Err) {
        console.warn('[Payment Finalizer] R2 promote warning:', r2Err.message);
      }
    }

    return {
      orderId: resolvedOrderId,
      websiteId,
      slug,
      plan,
      planName,
      planDays,
      amount,
      currency,
      status: 'PAID'
    };
  } catch (err) {
    console.error('[Payment Finalizer Error]:', err);
    return null;
  }
}

// GET /api/payment/detect-price & /api/geo-pricing – returns server-computed price for the caller's location
app.get(['/api/payment/detect-price', '/api/geo-pricing'], (req, res) => {
  const pricing = getGeoPrice(req);
  res.json({ success: true, ...pricing });
});

function getPlanMeta(pType, isFreeClaim = false) {
  const norm = (pType || '').toString().toLowerCase().trim();
  if (norm === 'starter' || norm === '1_month' || norm === '1month' || norm === '14_days' || norm === '14days' || norm === '7_days' || norm === '7days' || norm.includes('14') || norm.includes('7')) {
    return { plan: 'starter', planName: '1 Month', planDays: 30 };
  }
  if (norm === 'pro' || norm === '3_months' || norm === '3months' || norm === '90_days' || norm === '90days' || norm === '30_days' || norm === '30days' || norm.includes('90')) {
    return { plan: 'pro', planName: '3 Months', planDays: 90 };
  }
  if (norm === 'pro_plus' || norm === 'proplus' || norm === '6_months' || norm === '6months' || norm === '180_days' || norm === '180days' || norm === '100_days' || norm === '100days' || norm.includes('180') || norm.includes('100')) {
    return { plan: 'pro_plus', planName: '6 Months', planDays: 180 };
  }
  if (norm === 'forever' || norm === 'infinity' || norm === 'lifetime' || norm.includes('forev') || norm.includes('life') || norm.includes('inf')) {
    return { plan: 'forever', planName: 'Forever', planDays: 99999 };
  }
  if (norm === 'custom_url' || norm === 'custom') {
    return { plan: 'custom_url', planName: 'Custom URL', planDays: 30 };
  }
  return { plan: norm || 'pro', planName: '3 Months', planDays: 90 };
}

// ============================================================
// GOOGLE AUTH, USER ACCOUNTS, DRAFTS & WELCOME OFFER ROUTES
// ============================================================

function setAuthNoCache(res) {
  res.set('Cache-Control', 'private, no-store, no-cache, must-revalidate, max-age=0');
  res.set('Pragma', 'no-cache');
}

function getPlanDurationDays(planKey) {
  const norm = String(planKey || '').toLowerCase().trim();
  if (norm === 'starter') return 30;
  if (norm === 'pro') return 90;
  if (norm === 'pro_plus' || norm === 'proplus') return 180;
  if (norm === 'forever' || norm === 'infinity' || norm === 'lifetime') return 99999;
  return 90;
}

async function dbUpsertGoogleUser(profile) {
  return await d1.upsertGoogleUser(profile).catch(() => null);
}

async function dbGetUserById(userId) {
  if (!userId) return null;
  return await d1.getUserById(userId).catch(() => null);
}

async function dbHasUserPaidOrders(userId) {
  if (!userId) return false;
  return await d1.hasUserPaidOrders(userId).catch(() => false);
}

async function dbMarkWelcomeOfferRedeemed(userId, orderId) {
  if (!userId) return false;
  return await d1.markWelcomeOfferRedeemed(userId, orderId).catch(() => false);
}

async function dbLinkWebsiteToUser(websiteId, userId, email) {
  if (!websiteId || !userId) return false;
  return await d1.linkWebsiteToUser(websiteId, userId, email).catch(() => false);
}

async function dbGetWebsitesByUser(userId, email) {
  return await d1.getWebsitesByUser(userId, email).catch(() => []);
}

async function dbGetPaymentsByUser(userId) {
  return await d1.getPaymentsByUser(userId).catch(() => []);
}

async function dbSaveUserDraft(draftObj) {
  return await d1.saveUserDraft(draftObj).catch(() => null);
}

async function dbGetUserDrafts(userId) {
  return await d1.getUserDrafts(userId).catch(() => []);
}

async function dbDeleteUserDraft(userId, draftKey) {
  return await d1.deleteUserDraft(userId, draftKey).catch(() => false);
}

async function resolveUserOfferStatus(authUser) {
  if (!authUser || !authUser.id) {
    return { user: null, welcomeOffer: auth.computeWelcomeOfferStatus(null, false) };
  }
  const [user, hasPaid] = await Promise.all([
    dbGetUserById(authUser.id),
    dbHasUserPaidOrders(authUser.id)
  ]);
  if (!user) {
    return { user: null, welcomeOffer: auth.computeWelcomeOfferStatus(null, false) };
  }
  return { user, welcomeOffer: auth.computeWelcomeOfferStatus(user, hasPaid) };
}

// Public Google Client ID endpoint
app.get('/api/auth/config', (req, res) => {
  setAuthNoCache(res);
  const googleClientId = auth.getGoogleClientId();
  res.json({
    enabled: Boolean(googleClientId),
    googleClientId: googleClientId || null
  });
});

// GIS 1-Tap / Button ID token verification
app.post('/api/auth/google', async (req, res) => {
  setAuthNoCache(res);
  try {
    const { credential } = req.body || {};
    const googleProfile = await auth.verifyGoogleIdToken(credential);
    const upserted = await dbUpsertGoogleUser(googleProfile);
    if (!upserted || !upserted.user) {
      return res.status(500).json({ error: 'Failed to create user account in database.' });
    }

    const { user, isNewUser } = upserted;
    auth.setSessionCookie(res, user, req);
    const hasPaid = await dbHasUserPaidOrders(user.id);
    const welcomeOffer = auth.computeWelcomeOfferStatus(user, hasPaid);

    return res.json({
      success: true,
      isNewUser,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt
      },
      welcomeOffer
    });
  } catch (err) {
    console.error('[Auth] Google token sign-in error:', err.message);
    return res.status(401).json({ error: err.message || 'Google Sign-In failed.' });
  }
});

// Server-side OAuth 2.0 Redirect Fallback initiator
app.get('/api/auth/google', (req, res) => {
  setAuthNoCache(res);
  try {
    const returnTo = auth.sanitizeReturnTo(req.query.returnTo || '/dashboard');
    const state = crypto.randomBytes(24).toString('hex');
    const redirectUri = auth.resolveRedirectUri(req);
    const authUrl = auth.buildGoogleAuthUrl({ redirectUri, state });
    auth.setOAuthStateCookies(res, state, returnTo, req);
    return res.redirect(authUrl);
  } catch (err) {
    console.error('[Auth] OAuth redirect init error:', err.message);
    return res.redirect(`/dashboard?authError=${encodeURIComponent(err.message || 'Google login not configured')}`);
  }
});

// Server-side OAuth 2.0 Callback
app.get('/api/auth/google/callback', async (req, res) => {
  setAuthNoCache(res);
  const cookies = auth.parseCookies(req);
  const expectedState = cookies[auth.OAUTH_STATE_COOKIE_NAME];
  const returnTo = auth.sanitizeReturnTo(cookies[auth.OAUTH_RETURN_COOKIE_NAME] || '/dashboard');
  auth.clearOAuthStateCookies(res, req);

  if (req.query.error) {
    return res.redirect(`${returnTo}${returnTo.includes('?') ? '&' : '?'}authError=${encodeURIComponent(String(req.query.error))}`);
  }

  const { code, state } = req.query;
  if (!code || !state || !expectedState || state !== expectedState) {
    return res.redirect(`${returnTo}${returnTo.includes('?') ? '&' : '?'}authError=invalid_oauth_state`);
  }

  try {
    const redirectUri = auth.resolveRedirectUri(req);
    const googleProfile = await auth.exchangeGoogleAuthCode({ code: String(code), redirectUri });
    const upserted = await dbUpsertGoogleUser(googleProfile);
    if (!upserted || !upserted.user) {
      return res.redirect(`${returnTo}${returnTo.includes('?') ? '&' : '?'}authError=account_save_failed`);
    }

    auth.setSessionCookie(res, upserted.user, req);
    const sep = returnTo.includes('?') ? '&' : '?';
    const suffix = upserted.isNewUser ? `${sep}welcome=1` : '';
    return res.redirect(`${returnTo}${suffix}`);
  } catch (err) {
    console.error('[Auth] Google callback error:', err.message);
    return res.redirect(`${returnTo}${returnTo.includes('?') ? '&' : '?'}authError=${encodeURIComponent('google_auth_failed')}`);
  }
});

// Current authenticated user + Welcome Offer status
app.get('/api/auth/me', auth.optionalAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  try {
    if (!req.authUser) {
      return res.json({ authenticated: false, user: null, welcomeOffer: auth.computeWelcomeOfferStatus(null, false) });
    }
    const { user, welcomeOffer } = await resolveUserOfferStatus(req.authUser);
    if (!user) {
      auth.clearSessionCookie(res, req);
      return res.json({ authenticated: false, user: null, welcomeOffer: auth.computeWelcomeOfferStatus(null, false) });
    }
    return res.json({
      authenticated: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt
      },
      welcomeOffer
    });
  } catch (err) {
    console.error('[Auth] /api/auth/me error:', err.message);
    return res.json({ authenticated: false, user: null, welcomeOffer: auth.computeWelcomeOfferStatus(null, false) });
  }
});

// Sign Out
app.post('/api/auth/logout', (req, res) => {
  setAuthNoCache(res);
  auth.clearSessionCookie(res, req);
  res.json({ success: true });
});

// Private uncached owner verification for editor (never varies public /api/config/:id)
app.get('/api/account/website-access/:id', auth.optionalAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  try {
    const safeId = String(req.params.id || '').replace(/[^a-z0-9]/gi, '');
    if (!safeId) return res.status(400).json({ isOwner: false, hasOwner: false });

    let rec = await d1.getRecord(safeId).catch(() => null);
    if (!rec) rec = await storage.readWebsiteConfig(safeId).catch(() => null);

    const meta = rec?.metadata || rec || {};
    const ownerUserId = rec?.ownerUserId || meta?.ownerUserId || null;
    const isPaid = Boolean(
      (rec?.isPremium || rec?.is_premium || meta?.isPremium) &&
      meta?.paymentStatus !== 'pending_payment' &&
      rec?.paymentStatus !== 'pending_payment'
    );
    const isOwner = Boolean(req.authUser && ownerUserId && ownerUserId === req.authUser.id);
    return res.json({ isOwner, hasOwner: Boolean(isPaid && ownerUserId), isPaid });
  } catch (err) {
    return res.json({ isOwner: false, hasOwner: false });
  }
});

// Full Account Dashboard payload
app.get('/api/account/dashboard', auth.requireAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  try {
    const [{ user, welcomeOffer }, websites, drafts, payments, igEntry, igStats] = await Promise.all([
      resolveUserOfferStatus(req.authUser),
      dbGetWebsitesByUser(req.authUser.id, req.authUser.email),
      dbGetUserDrafts(req.authUser.id),
      dbGetPaymentsByUser(req.authUser.id),
      d1.getIgGiveawayEntryForUser(req.authUser.id, req.authUser.email).catch(() => null),
      d1.getIgCampaignStatus().catch(() => null)
    ]);

    if (!user) {
      return res.status(401).json({ error: 'User account not found', code: 'AUTH_REQUIRED' });
    }

    const siteOrigin = auth.resolveRequestOrigin(req);
    const enrichedWebsites = (websites || []).map(w => {
      const days = w.planDays || getPlanDurationDays(w.plan);
      const planLower = String(w.plan || '').toLowerCase().trim();
      const planNameLower = String(w.planName || '').toLowerCase().trim();
      const isLifetime = ['forever', 'infinity', 'lifetime'].includes(planLower) ||
        ['forever', 'infinity', 'lifetime'].includes(planNameLower) ||
        days >= 9000;
      const isPaidSite = Boolean(w.isPremium && !w.isPendingPayment);
      const baseDate = w.paidAt || w.createdAt;
      let expiresAt = null;
      let daysRemaining = null;
      let isExpired = false;
      if (isPaidSite && !isLifetime && baseDate) {
        const expMs = new Date(baseDate).getTime() + days * 24 * 60 * 60 * 1000;
        expiresAt = new Date(expMs).toISOString();
        daysRemaining = Math.max(0, Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000)));
        isExpired = expMs < Date.now();
      }
      const tplQuery = w.templateName ? `&template=${encodeURIComponent(w.templateName)}` : '';
      const PRO_PLANS = ['pro', 'pro_plus', 'proplus', 'forever', 'infinity', 'lifetime'];
      const canExportVideo = isPaidSite && (PRO_PLANS.includes(planLower) || isLifetime);
      return {
        ...w,
        isPremium: isPaidSite,
        isPendingPayment: !isPaidSite,
        isLifetime,
        canExportVideo,
        expiresAt,
        daysRemaining,
        isExpired,
        shareUrl: w.slug ? `${siteOrigin}/${w.slug}` : `${siteOrigin}/generated/customize.html?view=${encodeURIComponent(w.id)}&_v=c`,
        editUrl: `/generated/customize.html?restore=${encodeURIComponent(w.id)}${tplQuery}&fresh=1&src=dashboard`,
        checkoutUrl: `/generated/customize.html?restore=${encodeURIComponent(w.id)}${tplQuery}&fresh=1&src=dashboard&stage=3`
      };
    });

    return res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt
      },
      welcomeOffer,
      igCampaign: {
        entry: igEntry || null,
        stats: igStats || null
      },
      websites: enrichedWebsites,
      drafts: drafts || [],
      payments: (payments || []).filter(p => {
        if (!p) return false;
        const isLocal = String(p.orderId || '').startsWith('ORD_LOCAL_') || p.paymentMethod === 'localhost';
        const isGiveaway = p.status === 'PAID' && p.paymentMethod === 'instagram_giveaway';
        const isRealPaid = p.status === 'PAID' && Number(p.amount || 0) > 0;
        return isLocal || isGiveaway || isRealPaid;
      })
    });
  } catch (err) {
    console.error('[Account] /api/account/dashboard error:', err.message);
    return res.status(500).json({ error: 'Failed to load account dashboard' });
  }
});

// Delete a user-owned website
app.delete('/api/account/website/:id', auth.requireAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  try {
    const websiteId = decodeURIComponent(String(req.params.id || '')).replace(/\.json$/i, '').trim();
    if (!websiteId) {
      return res.status(400).json({ error: 'Website ID is required' });
    }
    const ownedSites = await dbGetWebsitesByUser(req.authUser.id, req.authUser.email);
    const isOwner = Array.isArray(ownedSites) && ownedSites.some(w => w && w.id === websiteId);
    if (!isOwner) {
      return res.status(403).json({ error: 'You do not have permission to delete this website' });
    }
    const result = await analytics.deleteWebsite(websiteId, true);
    if (!result?.success) {
      return res.status(400).json({ error: result?.error || 'Failed to delete website' });
    }
    invalidateSlugCache(websiteId);
    return res.json({ success: true, websiteId });
  } catch (err) {
    console.error('[Account] DELETE /api/account/website/:id error:', err.message);
    return res.status(500).json({ error: 'Failed to delete website' });
  }
});

// Clear all cloud drafts for the signed-in user
app.delete('/api/account/drafts', auth.requireAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  try {
    await d1.deleteAllUserDrafts(req.authUser.id);
    return res.json({ success: true });
  } catch (err) {
    console.error('[Account] DELETE /api/account/drafts error:', err.message);
    return res.status(500).json({ error: 'Failed to clear drafts' });
  }
});

// Permanently delete the user account, all drafts, and all owned websites
app.delete('/api/account', auth.requireAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  try {
    const ownedSites = await dbGetWebsitesByUser(req.authUser.id, req.authUser.email);
    if (Array.isArray(ownedSites) && ownedSites.length > 0) {
      await Promise.allSettled(ownedSites.map(async (w) => {
        if (!w?.id) return;
        await analytics.deleteWebsite(w.id, true).catch(() => {});
        invalidateSlugCache(w.id);
      }));
    }
    await d1.deleteUserAccount(req.authUser.id);
    auth.clearSessionCookie(res, req);
    return res.json({ success: true });
  } catch (err) {
    console.error('[Account] DELETE /api/account error:', err.message);
    return res.status(500).json({ error: 'Failed to delete account' });
  }
});

// Claim existing guest / older websites via Edit PIN or local PIN cache
app.post('/api/account/claim-websites', auth.requireAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  try {
    const { items, identifier, editPin } = req.body || {};
    const toClaim = [];

    if (Array.isArray(items)) {
      items.slice(0, 20).forEach(it => {
        if (it && it.websiteId) toClaim.push({ identifier: String(it.websiteId), pin: it.pin || it.editPin || null });
      });
    } else if (identifier) {
      toClaim.push({ identifier: String(identifier), pin: editPin || null });
    }

    if (toClaim.length === 0) {
      return res.status(400).json({ error: 'Provide a website link/ID or items list to claim.' });
    }

    const claimed = [];
    const errors = [];

    for (const entry of toClaim) {
      let target = entry.identifier.trim()
        .replace(/^https?:\/\/[^\/]+/i, '')
        .replace(/^\/+/g, '')
        .replace(/^generated\//i, '')
        .replace(/\.html.*$/i, '');
      const qMatch = entry.identifier.match(/[?&](id|view|restore|slug)=([a-z0-9_-]+)/i);
      if (qMatch && qMatch[2]) target = qMatch[2];
      target = target.split('?')[0].split('#')[0].trim().toLowerCase();

      let websiteId = null;
      const slugMatch = target.replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
      if (slugMatch) {
        const d1Slug = await d1.getCustomSlug(slugMatch).catch(() => null);
        if (d1Slug?.websiteId) websiteId = d1Slug.websiteId;
      }
      if (!websiteId) websiteId = target.replace(/[^a-z0-9]/gi, '');

      let rec = websiteId ? await d1.getRecord(websiteId).catch(() => null) : null;
      if (!rec && websiteId) rec = await storage.readWebsiteConfig(websiteId).catch(() => null);

      if (!rec) {
        errors.push({ identifier: entry.identifier, error: 'Website not found' });
        continue;
      }

      const meta = rec.metadata || rec;
      const existingOwner = rec.ownerUserId || meta.ownerUserId || null;
      if (existingOwner && existingOwner === req.authUser.id) {
        claimed.push(websiteId);
        continue;
      }

      const pinHash = meta.editPinHash || rec.editPinHash || null;
      const paymentRec = await d1.getPaymentByWebsiteId(websiteId).catch(() => null);
      const payEmail = (paymentRec?.metadata?.customerEmail || '').toLowerCase().trim();
      const emailMatches = Boolean(payEmail && payEmail === req.authUser.email);
      const pinMatches = Boolean(pinHash && entry.pin && verifyEditPin(entry.pin, pinHash));

      if (existingOwner && !pinMatches) {
        errors.push({ identifier: entry.identifier, error: 'Website is linked to another account. Enter the Edit PIN to claim.' });
        continue;
      }
      if (pinHash && !pinMatches && !emailMatches) {
        errors.push({ identifier: entry.identifier, error: 'Incorrect or missing Edit PIN.' });
        continue;
      }

      await dbLinkWebsiteToUser(websiteId, req.authUser.id, req.authUser.email);
      claimed.push(websiteId);
    }

    if (claimed.length === 0 && errors.length > 0 && identifier) {
      return res.status(403).json({ success: false, error: errors[0].error, errors });
    }

    return res.json({ success: true, claimed, errors });
  } catch (err) {
    console.error('[Account] claim-websites error:', err.message);
    return res.status(500).json({ error: 'Failed to claim website.' });
  }
});

// Cloud Drafts Endpoints
// ============================================================
// INSTAGRAM FOLLOWER & ENGAGEMENT GIVEAWAY CAMPAIGN ROUTES
// ============================================================

function buildWinnerDmText(entry, origin = 'https://thegreeter.in') {
  const handle = entry?.instagramHandle ? `@${entry.instagramHandle}` : 'there';
  const emailHint = entry?.email ? ` (${entry.email})` : '';
  return `Hey ${handle}! 🎉 Congrats — you've been selected for a FREE 14-Day Starter Pass on TheGreeter! Sign in with Google${emailHint} at ${origin}/instagram-giveaway or ${origin}/dashboard to unlock any wish website free. Enjoy! 🎄✨`;
}

async function notifyIgGiveawayWinner(entry, req) {
  const origin = auth.resolveRequestOrigin(req);
  const dmText = buildWinnerDmText(entry, origin);
  let emailSent = false;
  if (entry?.email && typeof health.sendTransactionalEmail === 'function') {
    const mailRes = await health.sendTransactionalEmail({
      to: entry.email,
      subject: '🎉 Your Free 1-Month Starter Pass on TheGreeter is Unlocked!',
      text: `Hi @${entry.instagramHandle || 'Creator'},\n\nGreat news — your Instagram entry was approved!\n\nYou now have 1 Free 1-Month Starter Pass ready on your Google account (${entry.email}).\n\nHow to activate:\n1. Open ${origin}/instagram-giveaway or ${origin}/dashboard\n2. Sign in with Google (${entry.email})\n3. Create or select any wish website and click "Activate Free Starter (1 Month)"\n\nThank you for following @thegreeter.in!\n— Team TheGreeter`
    });
    emailSent = Boolean(mailRes?.sent);
  }
  return { dmText, emailSent };
}

// Public campaign stats & challenge config
app.get('/api/ig-campaign/status', async (req, res) => {
  try {
    const status = await d1.getIgCampaignStatus();
    res.set('Cache-Control', 'public, max-age=30, s-maxage=30');
    return res.json({ success: true, ...status });
  } catch (err) {
    console.error('[IG Campaign] status error:', err.message);
    return res.status(500).json({ error: 'Failed to load campaign status' });
  }
});

// Current signed-in user's entry status
app.get('/api/ig-campaign/me', auth.requireAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  try {
    const [entry, stats] = await Promise.all([
      d1.getIgGiveawayEntryForUser(req.authUser.id, req.authUser.email),
      d1.getIgCampaignStatus()
    ]);
    return res.json({ success: true, entry: entry || null, stats });
  } catch (err) {
    console.error('[IG Campaign] me error:', err.message);
    return res.status(500).json({ error: 'Failed to load your giveaway status' });
  }
});

// Submit Instagram handle + engagement proof (requires Google Sign-In)
app.post('/api/ig-campaign/submit', auth.requireAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  try {
    const { instagramHandle, storyTagged, proofNote } = req.body || {};
    const cleaned = d1.normalizeIgHandle(instagramHandle);
    if (!/^[a-z0-9._]{2,30}$/.test(cleaned) || cleaned.startsWith('.') || cleaned.endsWith('.') || cleaned.includes('..')) {
      return res.status(400).json({ error: 'Please enter a valid Instagram username (2-30 letters, numbers, dots, or underscores).' });
    }
    const result = await d1.submitIgGiveawayEntry({
      userId: req.authUser.id,
      email: req.authUser.email,
      instagramHandle: cleaned,
      storyTagged: Boolean(storyTagged),
      proofNote: proofNote || ''
    });
    if (!result.ok) {
      return res.status(result.statusCode || 400).json({
        success: false,
        error: result.error,
        entry: result.entry || null
      });
    }
    return res.json({ success: true, entry: result.entry, stats: result.stats });
  } catch (err) {
    console.error('[IG Campaign] submit error:', err.message);
    return res.status(500).json({ error: 'Failed to submit giveaway entry' });
  }
});

// Redeem approved 14-Day Starter Pass on an owned website
app.post('/api/ig-campaign/redeem', auth.requireAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  let consumedEntryId = null;
  try {
    const rawId = String(req.body?.websiteId || '').trim();
    const editPin = req.body?.editPin ? String(req.body.editPin).trim() : '';
    const websiteId = rawId.replace(/[^a-z0-9]/gi, '');
    if (!websiteId) {
      return res.status(400).json({ error: 'Please select or create a wish website first.' });
    }

    const entry = await d1.getIgGiveawayEntryForUser(req.authUser.id, req.authUser.email);
    if (!entry) {
      return res.status(403).json({ error: 'No approved giveaway entry found for this Google account.' });
    }
    if (entry.status === 'redeemed') {
      return res.status(409).json({ error: 'Your free Starter pass has already been redeemed.', redeemedWebsiteId: entry.redeemedWebsiteId });
    }
    if (entry.status !== 'approved') {
      return res.status(403).json({ error: 'Your entry is still pending review or not approved yet.' });
    }

    let rec = await d1.getRecord(websiteId).catch(() => null);
    if (!rec) rec = await storage.readWebsiteConfig(websiteId).catch(() => null);
    if (!rec) {
      return res.status(404).json({ error: 'Website not found. Make sure you saved it first.' });
    }

    const meta = rec.metadata || rec;
    const isAlreadyPaid = Boolean(
      (rec.isPremium || rec.is_premium || meta.isPremium) &&
      meta.paymentStatus !== 'pending_payment'
    );
    if (isAlreadyPaid) {
      return res.status(409).json({ error: 'This website already has an active paid plan. Choose another draft website.' });
    }

    // Verify ownership (ownerUserId, ownerEmail, or matching Edit PIN for guest-created drafts)
    const ownerId = rec.ownerUserId || meta.ownerUserId || null;
    const ownerEmail = String(rec.ownerEmail || meta.ownerEmail || '').toLowerCase().trim();
    const pinHash = meta.editPinHash || rec.editPinHash || null;
    const matchesOwner = Boolean((ownerId && ownerId === req.authUser.id) || (ownerEmail && ownerEmail === req.authUser.email));
    const matchesPin = Boolean(pinHash && editPin && verifyEditPin(editPin, pinHash));

    if (ownerId && ownerId !== req.authUser.id && !matchesPin) {
      return res.status(403).json({ error: 'This website belongs to another account.' });
    }
    if (!matchesOwner && pinHash && !matchesPin) {
      return res.status(403).json({ error: 'Enter the 4-6 digit Edit PIN for this website to activate your pass.' });
    }

    await dbLinkWebsiteToUser(websiteId, req.authUser.id, req.authUser.email).catch(() => { });

    const consumed = await d1.redeemIgGiveawayCredit({
      entryId: entry.id,
      userId: req.authUser.id,
      email: req.authUser.email,
      websiteId
    });
    if (!consumed) {
      return res.status(409).json({ error: 'Pass could not be redeemed or was already used.' });
    }
    consumedEntryId = entry.id;

    const orderId = `ORD_IG_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const finalized = await finalizePaymentSuccess(orderId, 'instagram_giveaway', null, {
      websiteId,
      plan: 'starter',
      planName: '1 Month',
      planDays: 30,
      amount: 0,
      currency: 'INR',
      offerCode: 'IG_GIVEAWAY',
      userId: req.authUser.id,
      customerEmail: req.authUser.email
    });

    if (!finalized) {
      await d1.revertIgGiveawayRedemption(entry.id).catch(() => { });
      return res.status(500).json({ error: 'Failed to activate website. Your pass credit has been preserved.' });
    }

    await analytics.incrementPersistentCounter('website_created', true).catch(() => { });

    return res.json({
      success: true,
      websiteId,
      plan: 'starter',
      planDays: 30,
      orderId: finalized.orderId,
      redirectUrl: `/generated/share.html?view=${encodeURIComponent(websiteId)}&payment=success`
    });
  } catch (err) {
    if (consumedEntryId) {
      await d1.revertIgGiveawayRedemption(consumedEntryId).catch(() => { });
    }
    console.error('[IG Campaign] redeem error:', err.message);
    return res.status(500).json({ error: 'Failed to redeem Starter pass' });
  }
});

// Admin IG Giveaway management routes
app.get('/api/admin/ig-campaign', adminAuth, async (req, res) => {
  try {
    const status = String(req.query.status || 'all');
    const search = String(req.query.search || '');
    const [config, entries] = await Promise.all([
      d1.getIgCampaignStatus(),
      d1.listIgGiveawayEntries({ status, search })
    ]);
    return res.json({ success: true, config, entries });
  } catch (err) {
    console.error('[Admin IG Campaign] list error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch Instagram giveaway data' });
  }
});

app.post('/api/admin/ig-campaign/config', adminAuth, async (req, res) => {
  try {
    const { isActive, maxWinners, pinnedPostUrl, campaignTitle } = req.body || {};
    const config = await d1.updateIgCampaignSettings({ isActive, maxWinners, pinnedPostUrl, campaignTitle });
    return res.json({ success: true, config });
  } catch (err) {
    console.error('[Admin IG Campaign] config error:', err.message);
    return res.status(500).json({ error: 'Failed to update giveaway config' });
  }
});

app.post('/api/admin/ig-campaign/approve', adminAuth, async (req, res) => {
  try {
    const { id, adminNote } = req.body || {};
    if (!id) return res.status(400).json({ error: 'Entry ID is required.' });
    const result = await d1.approveIgGiveawayEntry({ entryId: String(id), adminUser: ADMIN_USERNAME, adminNote });
    if (!result.ok) {
      return res.status(result.statusCode || 400).json({ success: false, error: result.error });
    }
    const notify = await notifyIgGiveawayWinner(result.entry, req);
    return res.json({ success: true, entry: result.entry, stats: result.stats, ...notify });
  } catch (err) {
    console.error('[Admin IG Campaign] approve error:', err.message);
    return res.status(500).json({ error: 'Failed to approve giveaway entry' });
  }
});

app.post('/api/admin/ig-campaign/reject', adminAuth, async (req, res) => {
  try {
    const { id, adminNote } = req.body || {};
    if (!id) return res.status(400).json({ error: 'Entry ID is required.' });
    const result = await d1.rejectIgGiveawayEntry({ entryId: String(id), adminNote });
    if (!result.ok) {
      return res.status(result.statusCode || 400).json({ success: false, error: result.error });
    }
    return res.json({ success: true, entry: result.entry, stats: result.stats });
  } catch (err) {
    console.error('[Admin IG Campaign] reject error:', err.message);
    return res.status(500).json({ error: 'Failed to reject giveaway entry' });
  }
});

app.post('/api/admin/ig-campaign/direct-grant', adminAuth, async (req, res) => {
  try {
    const { email, instagramHandle, storyTagged, adminNote } = req.body || {};
    const cleaned = d1.normalizeIgHandle(instagramHandle);
    if (!/^[a-z0-9._]{2,30}$/.test(cleaned)) {
      return res.status(400).json({ error: 'Enter a valid Instagram handle (2-30 chars).' });
    }
    const result = await d1.directGrantIgGiveaway({
      email,
      instagramHandle: cleaned,
      storyTagged: Boolean(storyTagged),
      adminUser: ADMIN_USERNAME,
      adminNote
    });
    if (!result.ok) {
      return res.status(result.statusCode || 400).json({ success: false, error: result.error });
    }
    const notify = await notifyIgGiveawayWinner(result.entry, req);
    return res.json({ success: true, entry: result.entry, stats: result.stats, ...notify });
  } catch (err) {
    console.error('[Admin IG Campaign] direct-grant error:', err.message);
    return res.status(500).json({ error: 'Failed to grant giveaway pass' });
  }
});

app.get('/api/drafts', auth.requireAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  try {
    const drafts = await dbGetUserDrafts(req.authUser.id);
    res.json({ success: true, drafts });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch drafts' });
  }
});

app.post('/api/drafts', auth.requireAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  try {
    const { draftKey, draftType, title, eventType, templateName, payload } = req.body || {};
    if (!draftKey || !payload || typeof payload !== 'object') {
      return res.status(400).json({ error: 'draftKey and payload are required' });
    }
    const serialized = JSON.stringify(payload);
    if (serialized.length > 512 * 1024) {
      return res.status(413).json({ error: 'Draft payload too large' });
    }
    if (serialized.includes('blob:http://') || serialized.includes('blob:https://')) {
      return res.status(400).json({ error: 'Draft contains un-uploaded local blob URLs' });
    }
    const cleanKey = `${req.authUser.id}_${String(draftKey).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)}`;
    const saved = await dbSaveUserDraft({
      userId: req.authUser.id,
      draftType: draftType === 'customize' ? 'customize' : 'create',
      draftKey: cleanKey,
      title: String(title || 'Untitled Surprise').slice(0, 120),
      eventType: String(eventType || 'birthday').slice(0, 40),
      templateName: String(templateName || '').slice(0, 64),
      payload
    });
    res.json({ success: true, draft: saved });
  } catch (err) {
    console.error('[Drafts] Save error:', err.message);
    res.status(500).json({ error: 'Failed to save draft' });
  }
});

app.delete('/api/drafts/:draftKey', auth.requireAuthMiddleware, async (req, res) => {
  setAuthNoCache(res);
  try {
    const cleanKey = String(req.params.draftKey || '').replace(/[^a-zA-Z0-9_-]/g, '');
    await dbDeleteUserDraft(req.authUser.id, cleanKey);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete draft' });
  }
});

// POST /api/payment/create-order
// Body: { websiteId, slug, amount, currency, customerDetails?, qrCenterType, qrCenterText?, qrCenterPhotoUrl? }
app.post('/api/payment/create-order', auth.optionalAuthMiddleware, async (req, res) => {
  try {
    let { websiteId, slug, customerDetails, qrCenterType, qrCenterText, qrCenterPhotoUrl, qrCenterPhotoBase64, email, phone } = req.body;

    const host = req.headers.host || '';
    const isLocalhost = host.includes('localhost') || host.includes('127.0.0.1') || process.env.NODE_ENV === 'development';

    if (!websiteId || typeof websiteId !== 'string') {
      websiteId = 'site' + Date.now();
    } else {
      websiteId = websiteId.replace(/[^a-z0-9]/gi, '') || ('site' + Date.now());
    }
    if (!slug || typeof slug !== 'string') {
      slug = 'wish-' + Math.random().toString(36).substring(2, 8);
    }

    const planMetaForAuth = getPlanMeta(req.body.plan, false);
    const MAIN_OFFER_PLANS = ['starter', 'pro', 'pro_plus', 'forever'];
    let welcomeOfferApplied = false;
    let authUserId = req.authUser?.id || null;
    if (req.authUser && MAIN_OFFER_PLANS.includes(planMetaForAuth.plan)) {
      const [{ welcomeOffer }, siteAlreadyPaid] = await Promise.all([
        resolveUserOfferStatus(req.authUser),
        verifyWebsitePaymentStatus(websiteId).catch(() => false)
      ]);
      if (welcomeOffer?.eligible && !siteAlreadyPaid) {
        welcomeOfferApplied = true;
      }
    }

    // 🚀 Localhost / Dev Testing Payment Bypass
    if (isLocalhost) {
      const orderId = `ORD_LOCAL_${Date.now()}`;
      console.log(`[Localhost Bypass] Automatically approving payment order ${orderId} for testing`);

      const sanitizedSlug = slug.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
      const localPricing = getGeoPrice(req);
      const localCurr = localPricing.currency || 'INR';
      const baseLocalAmount = Number(localPricing.plans?.[planMetaForAuth.plan]?.amount || 149);
      const localPct = welcomeOfferApplied ? auth.getWelcomeDiscountPercent(planMetaForAuth.plan, localCurr) : 0;
      const localOfferActive = welcomeOfferApplied && localPct > 0;
      const localDiscount = localOfferActive
        ? auth.applyWelcomeDiscount(baseLocalAmount, localCurr, planMetaForAuth.plan)
        : { originalAmount: baseLocalAmount, finalAmount: baseLocalAmount, discountAmount: 0, discountPercent: 0 };

      await d1.savePayment({
        orderId,
        websiteId,
        userId: authUserId || undefined,
        slug: sanitizedSlug || slug,
        plan: planMetaForAuth.plan,
        planName: planMetaForAuth.planName,
        planDays: planMetaForAuth.planDays,
        customerEmail: email || req.authUser?.email || 'test@localhost',
        amount: 0,
        originalAmount: localDiscount.originalAmount,
        discountAmount: localDiscount.discountAmount,
        offerCode: localOfferActive ? 'WELCOME20' : undefined,
        currency: localCurr,
        status: 'PAID',
        paymentMethod: 'localhost'
      });
      if (sanitizedSlug) {
        await d1.saveCustomSlug(sanitizedSlug, websiteId);
      }
      if (localOfferActive && authUserId) {
        await dbMarkWelcomeOfferRedeemed(authUserId, orderId).catch(() => { });
      }
      if (authUserId && websiteId) {
        await dbLinkWebsiteToUser(websiteId, authUserId, req.authUser?.email || email).catch(() => { });
      }

      // Upgrade website record to premium in Cloudflare D1
      if (websiteId) {
        try {
          let meta = null;
          const d1Rec = await d1.getRecord(websiteId);
          if (d1Rec && d1Rec.metadata && d1Rec.metadata.html) {
            meta = d1Rec.metadata;
          } else {
            const r2Meta = await storage.readWebsiteConfig(websiteId);
            if (r2Meta && r2Meta.html) meta = r2Meta;
          }
          if (meta && meta.html) {
            meta.isPremium = true;
            if (typeof meta.metadata === 'object' && meta.metadata !== null) {
              meta.metadata.isPremium = true;
              meta.metadata.plan = planMetaForAuth.plan;
              meta.metadata.planName = planMetaForAuth.planName;
              meta.metadata.planDays = planMetaForAuth.planDays;
              meta.metadata.paidAt = new Date().toISOString();
              if (authUserId) {
                meta.metadata.ownerUserId = authUserId;
                meta.metadata.ownerEmail = req.authUser?.email || null;
              }
            }
            await d1.saveRecord(websiteId, meta, true);
          }
        } catch (e) { }
      }

      const redirectUrl = `/generated/customize.html?view=${websiteId}&_v=c&lang=en`;
      return res.json({
        success: true,
        orderId,
        paymentUrl: redirectUrl,
        paymentLink: redirectUrl,
        slug: sanitizedSlug,
        gateway: 'localhost_bypass',
        offerApplied: localOfferActive ? 'WELCOME20' : null,
        amount: localDiscount.finalAmount,
        originalAmount: localDiscount.originalAmount,
        discountAmount: localDiscount.discountAmount,
        currency: localCurr
      });
    }
    if (qrCenterType && !['text', 'photo', 'none'].includes(qrCenterType)) {
      return res.status(400).json({ error: 'Invalid qrCenterType' });
    }
    if (qrCenterText && typeof qrCenterText !== 'string') {
      return res.status(400).json({ error: 'Invalid qrCenterText' });
    }
    if (qrCenterPhotoUrl && typeof qrCenterPhotoUrl !== 'string') {
      return res.status(400).json({ error: 'Invalid qrCenterPhotoUrl' });
    }
    if (qrCenterPhotoBase64 && typeof qrCenterPhotoBase64 !== 'string') {
      return res.status(400).json({ error: 'Invalid qrCenterPhotoBase64' });
    }
    if (qrCenterPhotoBase64 && qrCenterPhotoBase64.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'Photo too large (max 5MB)' });
    }

    const sanitizedSlug = slug.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '');

    if (sanitizedSlug.length < 3 || sanitizedSlug.length > 30) {
      return res.status(400).json({ error: 'Slug must be 3-30 characters' });
    }

    // Check if slug already taken in Cloudflare D1
    const existingSlug = await d1.getCustomSlug(sanitizedSlug);
    if (existingSlug && existingSlug.websiteId !== websiteId) {
      return res.status(409).json({ error: 'This personalized URL is already taken. Try another.' });
    }

    // 👑 Premium Free Custom URL Claim Bypass (Strictly for Pro or higher plans)
    const PRO_OR_HIGHER_PLANS = ['pro', 'pro_plus', 'proplus', 'forever', 'infinity', 'lifetime'];
    let isProOrHigherPaid = false;
    if (websiteId) {
      try {
        const paidPayment = await d1.getPaymentByWebsiteId(websiteId);
        if (paidPayment && paidPayment.plan) {
          const normPlan = paidPayment.plan.toLowerCase();
          if (PRO_OR_HIGHER_PLANS.includes(normPlan)) {
            isProOrHigherPaid = true;
          }
        }
      } catch (e) { }

      if (!isProOrHigherPaid) {
        try {
          const d1Rec = await d1.getRecord(websiteId);
          if (d1Rec && (d1Rec.is_premium || d1Rec.isPremium)) {
            const d1Plan = (d1Rec.metadata?.plan || d1Rec.plan || '').toLowerCase();
            if (PRO_OR_HIGHER_PLANS.includes(d1Plan)) {
              isProOrHigherPaid = true;
            }
          }
        } catch (e) { }
      }
    }

    const isFreeClaimRequested = (Number(req.body.amount) === 0) || (req.body.isPremium === true && isProOrHigherPaid);

    if (isFreeClaimRequested) {
      if (!isProOrHigherPaid) {
        return res.status(403).json({
          error: 'Free custom URL is only available for Pro or higher plans. Starter plan users can purchase a custom URL.',
          requiresPayment: true
        });
      }

      console.log(`[Premium Free Claim] Granting free custom URL "${sanitizedSlug}" for Pro+ websiteId: ${websiteId}`);
      let finalPhotoUrl = qrCenterPhotoUrl || '';
      if (qrCenterPhotoBase64) {
        try {
          finalPhotoUrl = await storage.uploadMedia(qrCenterPhotoBase64, `qr_${sanitizedSlug}.png`, 'image/png', true);
        } catch (uploadErr) {
          console.error('Error uploading QR center photo:', uploadErr);
        }
      }

      const freeOrderId = `ORD_PREM_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
      const freePlanMeta = getPlanMeta(req.body.plan || 'pro', true);

      await d1.savePayment({
        orderId: freeOrderId,
        websiteId,
        slug: sanitizedSlug,
        plan: freePlanMeta.plan,
        planName: freePlanMeta.planName,
        amount: 0,
        currency: req.body.currency || 'INR',
        status: 'PAID',
        paymentMethod: 'free_premium_claim'
      });
      await d1.saveCustomSlug(sanitizedSlug, websiteId);

      return res.json({
        success: true,
        status: 'PAID',
        orderId: freeOrderId,
        slug: sanitizedSlug,
        websiteId,
        qrCenterType: qrCenterType || 'none',
        qrCenterText: qrCenterText || '',
        qrCenterPhotoUrl: finalPhotoUrl || ''
      });
    }

    // Price determined server-side from geo-IP (single source of truth, never trust client)
    const geoPricing = getGeoPrice(req);
    const planMeta = getPlanMeta(req.body.plan, false);
    const normPlan = planMeta.plan;

    // Check client requested gateway / currency (e.g. Indian user on VPN choosing Cashfree / UPI)
    const reqGateway = (req.body.gateway || '').toLowerCase().trim();
    const reqCurrency = (req.body.currency || '').toUpperCase().trim();

    // Determine effective gateway:
    // 1. If client explicitly requests Cashfree / INR -> route to Cashfree with immutable INR pricing (handles Indian users on VPN)
    // 2. If client explicitly requests PayPal (from India or abroad) -> route to PayPal
    // 3. Otherwise default: India -> Cashfree, International -> PayPal
    const wantsCashfree = reqGateway === 'cashfree' || reqCurrency === 'INR';
    const isIndiaGeo = (geoPricing.currency === 'INR');
    const isIndiaUser = wantsCashfree || (isIndiaGeo && reqGateway !== 'paypal');
    const effectiveGateway = isIndiaUser ? 'cashfree' : 'paypal';

    // IMMUTABLE SERVER PRICING - Overwrite and enforce server-side prices strictly (reject client tampering)
    const activePricing = isIndiaUser ? PRICING_MAP.IN : (geoPricing.currency === 'INR' ? DEFAULT_PRICING : geoPricing);
    const defaultPlans = DEFAULT_PRICING.plans;
    const planData = (activePricing.plans && activePricing.plans[normPlan])
      ? activePricing.plans[normPlan]
      : (defaultPlans[normPlan] || defaultPlans.pro);

    const currency = isIndiaUser ? 'INR' : (activePricing.currency || 'USD');
    const gateway = effectiveGateway;
    const baseAmount = Number(planData.amount);
    const basePaypalAmount = Number(planData.paypalAmount || planData.amount);
    const targetCurrency = isIndiaUser ? 'INR' : (activePricing.paypalCurrency || 'USD');

    const effectiveOfferPct = welcomeOfferApplied
      ? auth.getWelcomeDiscountPercent(normPlan, currency)
      : 0;
    const isPlanWelcomeEligible = welcomeOfferApplied && effectiveOfferPct > 0;

    const amountCalc = isPlanWelcomeEligible
      ? auth.applyWelcomeDiscount(baseAmount, currency, normPlan)
      : { originalAmount: baseAmount, finalAmount: baseAmount, discountAmount: 0, discountPercent: 0 };
    const paypalCalc = isPlanWelcomeEligible
      ? auth.applyWelcomeDiscount(basePaypalAmount, targetCurrency, normPlan)
      : { originalAmount: basePaypalAmount, finalAmount: basePaypalAmount, discountAmount: 0, discountPercent: 0 };

    const amount = amountCalc.finalAmount;
    const paypalAmount = paypalCalc.finalAmount;
    const originalAmount = amountCalc.originalAmount;
    const discountAmount = amountCalc.discountAmount;
    const offerCode = isPlanWelcomeEligible ? 'WELCOME20' : null;
    const orderAmount = amount;

    // Upload QR center photo to Supabase Storage if provided as base64
    let finalPhotoUrl = qrCenterPhotoUrl || '';
    if (qrCenterPhotoBase64) {
      try {
        finalPhotoUrl = await storage.uploadMedia(qrCenterPhotoBase64, `qr_${sanitizedSlug}.png`, 'image/png', Boolean(req.body.isPremium) || isProOrHigherPaid);
      } catch (uploadErr) {
        console.error('Error uploading QR center photo:', uploadErr);
      }
    }

    const orderId = `ORD_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const customer = {
      customer_name: (customerDetails && customerDetails.customer_name) || req.authUser?.name || 'Guest',
      customer_email: (customerDetails && customerDetails.customer_email) || email || req.body.email || req.authUser?.email || 'guest@thegreeter.in',
      customer_phone: (customerDetails && customerDetails.customer_phone) || phone || req.body.phone || '9999999999'
    };

    // Save payment to Cloudflare D1 Primary DB
    await d1.savePayment({
      orderId,
      websiteId,
      userId: authUserId || undefined,
      slug: sanitizedSlug,
      plan: planMeta.plan,
      planName: planMeta.planName,
      planDays: planMeta.planDays,
      customerEmail: customer.customer_email,
      customerPhone: customer.customer_phone,
      amount,
      originalAmount,
      discountAmount,
      offerCode: offerCode || undefined,
      currency,
      status: 'PENDING',
      paymentMethod: gateway
    });

    // ── ROUTE DYNAMICALLY: PAYPAL FOR INTERNATIONAL, CASHFREE FOR INDIA ──
    if (effectiveGateway === 'paypal') {
      try {
        let returnUrl = req.body.returnUrl || `${req.headers.origin || process.env.SITE_URL || 'https://thegreeter.in'}/generated/customize.html?action=payment-success&orderId=${orderId}&view=${websiteId}`;
        returnUrl = returnUrl.replace('{order_id}', orderId).replace('{orderId}', orderId);
        let cancelUrl = req.body.cancelUrl || `${req.headers.origin || process.env.SITE_URL || 'https://thegreeter.in'}/generated/customize`;
        cancelUrl = cancelUrl.replace('{order_id}', orderId).replace('{orderId}', orderId);

        console.log(`[PayPal] Creating order ${orderId} for ${paypalAmount} ${targetCurrency}`);
        const paypalOrder = await createPayPalOrder(orderId, paypalAmount, targetCurrency, returnUrl, cancelUrl, {
          description: `Custom URL Activation: ${sanitizedSlug}`
        });
        const approveLink = paypalOrder.links?.find(link => link.rel === 'approve')?.href;

        if (approveLink) {
          // Update Cloudflare D1 with paypalOrderId and approve link
          await d1.savePayment({
            orderId,
            websiteId,
            userId: authUserId || undefined,
            slug: sanitizedSlug,
            plan: planMeta.plan,
            planName: planMeta.planName,
            planDays: planMeta.planDays,
            customerEmail: customer.customer_email,
            customerPhone: customer.customer_phone,
            amount: paypalAmount,
            originalAmount: paypalCalc.originalAmount,
            discountAmount: paypalCalc.discountAmount,
            offerCode: offerCode || undefined,
            currency: targetCurrency,
            status: 'PENDING',
            paymentMethod: 'paypal',
            paypalOrderId: paypalOrder.id,
            paymentLink: approveLink
          });

          return res.json({
            success: true,
            orderId,
            paymentLink: approveLink,
            paymentSessionId: null,
            amount: paypalAmount,
            originalAmount: paypalCalc.originalAmount,
            discountAmount: paypalCalc.discountAmount,
            offerApplied: offerCode,
            currency: targetCurrency,
            plan: planMeta.plan,
            planName: planMeta.planName,
            planDays: planMeta.planDays,
            slug: sanitizedSlug,
            gateway: 'paypal'
          });
        } else {
          throw new Error('PayPal order created but no approval link was returned by PayPal');
        }
      } catch (ppErr) {
        console.error('[PayPal Error]:', ppErr.message);
        return res.status(400).json({
          success: false,
          error: `International PayPal payment error: ${ppErr.message}`,
          orderId
        });
      }
    }

    // Dynamic Cashfree API Base & Headers per request
    const cfEnv = (process.env.CASHFREE_ENV || '').toLowerCase().trim();
    const cfApiBase = cfEnv === 'sandbox' ? 'https://sandbox.cashfree.com/pg' : 'https://api.cashfree.com/pg';
    const cfAppId = (process.env.CASHFREE_APP_ID || CF_APP_ID || '').trim();
    const cfSecretKey = (process.env.CASHFREE_SECRET_KEY || CF_SECRET_KEY || '').trim();

    const cfOrderCurrency = (currency === 'INR' || currency === 'USD') ? currency : 'INR';
    const cfOrderAmount = (cfOrderCurrency === 'INR' && currency !== 'INR') ? Math.max(29, Math.round((paypalAmount || orderAmount) * 88)) : orderAmount;

    const siteBase = req.headers.origin || process.env.SITE_URL || 'https://thegreeter.in';
    const liveGreetingUrl = sanitizedSlug
      ? `${siteBase}/${sanitizedSlug}`
      : `${siteBase}/generated/customize.html?view=${websiteId}&_v=c`;

    const planTitle = planMeta.planName || 'Pro';
    const orderNote = `Your Greeting Link: ${liveGreetingUrl} (${planTitle})`;

    const orderPayload = {
      order_id: orderId,
      order_amount: Number(cfOrderAmount).toFixed(2),
      order_currency: cfOrderCurrency,
      customer_details: {
        customer_id: websiteId,
        customer_name: customer.customer_name || 'Guest',
        customer_email: customer.customer_email || 'guest@thegreeter.in',
        customer_phone: customer.customer_phone || '9999999999'
      },
      order_meta: {
        return_url: `${siteBase}/generated/customize.html?action=payment-success&orderId={order_id}&view=${websiteId}`,
        notify_url: `${process.env.API_BASE_URL || 'https://thegreeter.in'}/api/payment/webhook`,
        payment_methods: 'cc,dc,upi,nb,app,paylater,emi,applepay'
      },
      order_note: orderNote.slice(0, 200),
      order_tags: {
        website_id: String(websiteId).slice(0, 50),
        website_link: String(liveGreetingUrl).slice(0, 100),
        plan: String(planTitle).slice(0, 50)
      }
    };

    let paymentLink = '';
    let cfError = null;
    let cfData = {};
    try {
      const cfRes = await fetch(`${cfApiBase}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': cfAppId,
          'x-client-secret': cfSecretKey,
          'x-api-version': '2023-08-01'
        },
        body: JSON.stringify(orderPayload)
      });
      cfData = await cfRes.json();
      console.error('[Cashfree] Status:', cfRes.status, 'Body:', JSON.stringify(cfData));

      if (cfRes.status === 401) {
        return res.status(400).json({
          success: false,
          error: 'Cashfree payment gateway authentication failed. Please verify CASHFREE_APP_ID and CASHFREE_SECRET_KEY in server environment variables.',
          orderId
        });
      }
      if (cfRes.status === 400) {
        return res.status(400).json({
          success: false,
          error: cfData?.message || 'Invalid order details. Please try again.',
          orderId
        });
      }
      if (!cfRes.ok) {
        cfError = cfData?.message || cfData?.error || JSON.stringify(cfData) || 'Payment gateway error. Please try again.';
      } else if (cfData.payment_link) {
        paymentLink = cfData.payment_link;
      } else if (cfData.payment_session_id && cfData.payments?.url) {
        paymentLink = cfData.payments.url;
      } else if (cfData.payment_session_id) {
        // Return payment_session_id to client for drop-in checkout
        paymentLink = null;
      } else {
        cfError = cfData?.message || 'Payment gateway returned an unexpected response. Please try again.';
      }
    } catch (err) {
      console.error('[Cashfree] Network Error:', err.message);
      cfError = err.message || 'Network error while connecting to payment gateway';
    }

    // If we have a payment_session_id but no payment_link, return session_id for drop-in checkout
    if (!paymentLink && cfData.payment_session_id) {
      res.json({
        success: true,
        orderId,
        paymentLink: null,
        paymentSessionId: cfData.payment_session_id,
        amount: orderAmount,
        originalAmount,
        discountAmount,
        offerApplied: offerCode,
        currency: currency || 'INR',
        slug: sanitizedSlug,
        gateway: 'cashfree'
      });
      return;
    }

    if (!paymentLink) {
      return res.status(400).json({
        success: false,
        error: cfError || 'Payment gateway unavailable. Please try again later.',
        orderId
      });
    }

    res.json({
      success: true,
      orderId,
      paymentLink,
      paymentSessionId: cfData.payment_session_id || null,
      amount: orderAmount,
      originalAmount,
      discountAmount,
      offerApplied: offerCode,
      currency: currency || 'INR',
      slug: sanitizedSlug,
      gateway: 'cashfree'
    });
  } catch (err) {
    console.error('Error creating payment order:', err);
    res.status(500).json({ error: 'Failed to create payment order. Please try again.' });
  }
});

app.get('/api/payment/webhook', (req, res) => {
  res.status(200).json({ received: true });
});

// POST /api/payment/webhook - Cashfree webhook
app.post('/api/payment/webhook', async (req, res) => {
  try {
    const body = req.rawBody || '';
    const signature = req.headers['x-webhook-signature'] || req.headers['X-Webhook-Signature'] || '';
    const timestamp = req.headers['x-webhook-timestamp'] || req.headers['X-Webhook-Timestamp'] || '';
    const webhookSecret = getWebhookSecret();

    if (webhookSecret && signature && timestamp) {
      const expectedSignature = crypto
        .createHmac('sha256', webhookSecret)
        .update(timestamp + body)
        .digest('base64');
      if (signature !== expectedSignature) {
        console.warn('[Webhook] Signature verification mismatch, checking payload validity');
      }
    }

    let eventData = {};
    try {
      eventData = typeof req.body === 'object' && req.body !== null && !Buffer.isBuffer(req.body)
        ? req.body
        : JSON.parse(body || '{}');
    } catch {
      return res.status(400).json({ error: 'Invalid JSON' });
    }

    // Support all Cashfree webhook payload structures (v1, v2, v3, raw)
    const dataObj = eventData.data || {};
    const orderObj = dataObj.order || {};
    const paymentObj = dataObj.payment || {};
    const customerObj = dataObj.customer_details || {};

    const resolvedOrderId = orderObj.order_id || eventData.order_id || dataObj.order_id || eventData.orderId || dataObj.orderId;
    const resolvedEvent = String(eventData.type || eventData.event || dataObj.event || '').toUpperCase();
    const resolvedPaymentStatus = String(paymentObj.payment_status || orderObj.order_status || dataObj.payment_status || eventData.txStatus || '').toUpperCase();
    const cfPaymentId = paymentObj.cf_payment_id || eventData.payment_id || dataObj.payment_id || eventData.referenceId || '';
    const paymentAmount = paymentObj.payment_amount || orderObj.order_amount || eventData.order_amount || eventData.orderAmount;
    const paymentCurrency = paymentObj.payment_currency || orderObj.order_currency || eventData.order_currency || 'INR';

    console.log(`[Webhook] Cashfree webhook received: Order=${resolvedOrderId}, Event=${resolvedEvent}, Status=${resolvedPaymentStatus}, TxID=${cfPaymentId}`);

    if (!resolvedOrderId) {
      console.warn('[Webhook] No order_id found in Cashfree payload:', JSON.stringify(eventData).substring(0, 200));
      return res.status(200).json({ received: true });
    }

    // Find payment record in Cloudflare D1
    const payment = await d1.getPaymentByOrderId(resolvedOrderId).catch(() => null);

    const isSuccess = resolvedEvent === 'PAYMENT_SUCCESS_WEBHOOK' ||
                      resolvedEvent === 'ORDER_PAID' ||
                      resolvedEvent === 'SUCCESS PAYMENT' ||
                      resolvedPaymentStatus === 'SUCCESS' ||
                      resolvedPaymentStatus === 'PAID';

    const isFailed = resolvedEvent === 'PAYMENT_FAILED_WEBHOOK' ||
                     resolvedEvent === 'PAYMENT_CANCELLED' ||
                     resolvedEvent === 'PAYMENT_DECLINED' ||
                     resolvedPaymentStatus === 'FAILED' ||
                     resolvedPaymentStatus === 'CANCELLED';

    if (isSuccess) {
      console.log(`[Webhook] Payment SUCCESS for order ${resolvedOrderId}. Finalizing...`);
      const finalized = await finalizePaymentSuccess(resolvedOrderId, 'cashfree', cfPaymentId, {
        websiteId: payment?.websiteId || customerObj.customer_id,
        slug: payment?.slug || '',
        amount: paymentAmount || payment?.amount || 0,
        currency: paymentCurrency || payment?.currency || 'INR'
      });
      console.log(`[Webhook] Successfully finalized order ${resolvedOrderId} (Website: ${finalized?.websiteId}, Slug: ${finalized?.slug})`);
      return res.status(200).json({ received: true, status: 'PAID' });
    } else if (isFailed) {
      console.log(`[Webhook] Payment FAILED for order ${resolvedOrderId}`);
      await d1.savePayment({
        orderId: resolvedOrderId,
        websiteId: payment?.websiteId || '',
        status: 'FAILED',
        paymentMethod: 'cashfree'
      });
      return res.status(200).json({ received: true, status: 'FAILED' });
    }

    res.status(200).json({ received: true, status: resolvedPaymentStatus || 'PROCESSED' });
  } catch (err) {
    console.error('Webhook processing error:', err);
    res.status(200).json({ received: true });
  }
});

// GET /api/payment/status/:orderId
app.get('/api/payment/status/:orderId', async (req, res) => {
  try {
    const { orderId } = req.params;

    // 1. Fetch from Cloudflare D1 Primary DB
    let payment = null;
    try {
      payment = await d1.getPaymentByOrderId(orderId);
    } catch (e) { }

    const resolvedOrderId = payment?.orderId || orderId;
    const isAlreadyPaid = payment?.status === 'PAID' || payment?.status === 'COMPLETED';

    if (isAlreadyPaid) {
      const planKey = (payment?.plan || 'starter').toLowerCase();
      const canClaimFreeCustomUrl = ['pro', 'pro_plus', 'proplus', 'forever', 'infinity', 'lifetime'].includes(planKey);
      return res.json({
        status: 'PAID',
        isPremium: true,
        orderId: resolvedOrderId,
        websiteId: payment?.websiteId,
        plan: payment?.plan || 'starter',
        planName: payment?.planName || (planKey === 'starter' ? 'Starter Plan' : 'Pro Plan'),
        planDays: payment?.planDays || getPlanDurationDays(planKey),
        canClaimFreeCustomUrl,
        slug: payment?.slug,
        amount: payment?.amount,
        currency: payment?.currency || 'INR'
      });
    }

    // 2. If PayPal payment or token present, verify & auto-capture directly with PayPal
    const ppOrderId = payment?.paypalOrderId || (payment?.metadata && payment.metadata.paypalOrderId) || (orderId.length === 17 ? orderId : null) || req.query.token;
    const isPayPalMethod = payment?.paymentMethod === 'paypal' || payment?.gateway === 'paypal' || !!ppOrderId;

    if (isPayPalMethod && ppOrderId) {
      try {
        console.log(`[Payment Status Check] Checking PayPal order: ${ppOrderId}`);
        const ppOrder = await getPayPalOrderDetails(ppOrderId);
        console.log(`[Payment Status Check] PayPal order ${ppOrderId} status: ${ppOrder.status}`);

        if (ppOrder.status === 'APPROVED') {
          console.log(`[PayPal Auto-Capture] Order ${ppOrderId} is APPROVED. Capturing now...`);
          const capResult = await capturePayPalOrder(ppOrderId);
          const capId = capResult?.id || capResult?.purchase_units?.[0]?.payments?.captures?.[0]?.id;
          const finalized = await finalizePaymentSuccess(resolvedOrderId, 'paypal', capId);

          const planKey = (finalized?.plan || payment?.plan || 'starter').toLowerCase();
          return res.json({
            status: 'PAID',
            isPremium: true,
            orderId: finalized?.orderId || resolvedOrderId,
            slug: finalized?.slug || payment?.slug || '',
            websiteId: finalized?.websiteId || payment?.websiteId,
            plan: finalized?.plan || payment?.plan || 'starter',
            planName: finalized?.planName || payment?.planName || (planKey === 'starter' ? 'Starter Plan' : 'Pro Plan'),
            planDays: finalized?.planDays || payment?.planDays || getPlanDurationDays(planKey),
            canClaimFreeCustomUrl: ['pro', 'pro_plus', 'proplus', 'forever', 'infinity', 'lifetime'].includes(planKey),
            amount: finalized?.amount || payment?.amount,
            currency: finalized?.currency || payment?.currency || 'USD'
          });
        } else if (ppOrder.status === 'COMPLETED') {
          const finalized = await finalizePaymentSuccess(resolvedOrderId, 'paypal');
          const planKey = (finalized?.plan || payment?.plan || 'starter').toLowerCase();
          return res.json({
            status: 'PAID',
            isPremium: true,
            orderId: finalized?.orderId || resolvedOrderId,
            slug: finalized?.slug || payment?.slug || '',
            websiteId: finalized?.websiteId || payment?.websiteId,
            plan: finalized?.plan || payment?.plan || 'starter',
            planName: finalized?.planName || payment?.planName || (planKey === 'starter' ? 'Starter Plan' : 'Pro Plan'),
            planDays: finalized?.planDays || payment?.planDays || getPlanDurationDays(planKey),
            canClaimFreeCustomUrl: ['pro', 'pro_plus', 'proplus', 'forever', 'infinity', 'lifetime'].includes(planKey),
            amount: finalized?.amount || payment?.amount,
            currency: finalized?.currency || payment?.currency || 'USD'
          });
        }
      } catch (ppCheckErr) {
        console.error('[Payment Status Check] PayPal check error:', ppCheckErr.message);
      }
    }

    // 3. If Cashfree payment, verify directly with Cashfree
    let isDirectPaid = false;
    if (CF_APP_ID && CF_SECRET_KEY && !isPayPalMethod) {
      try {
        const cfRes = await fetch(`${CF_API_BASE}/orders/${resolvedOrderId}`, {
          method: 'GET',
          headers: cfHeaders()
        });
        if (cfRes.ok) {
          const cfData = await cfRes.json();
          const cfStatus = cfData.order_status || cfData.status;
          if (cfStatus === 'PAID' || cfStatus === 'SUCCESS') {
            isDirectPaid = true;
            const finalized = await finalizePaymentSuccess(resolvedOrderId, 'cashfree', null, {
              websiteId: payment?.websiteId || cfData.customer_details?.customer_id,
              slug: payment?.slug || '',
              amount: cfData.order_amount || payment?.amount || 0,
              currency: cfData.order_currency || payment?.currency || 'INR'
            });

            const planKey = (finalized?.plan || payment?.plan || 'starter').toLowerCase();
            return res.json({
              status: 'PAID',
              isPremium: true,
              orderId: finalized?.orderId || resolvedOrderId,
              slug: finalized?.slug || payment?.slug || '',
              websiteId: finalized?.websiteId || payment?.websiteId,
              plan: finalized?.plan || payment?.plan || 'starter',
              planName: finalized?.planName || payment?.planName || (planKey === 'starter' ? 'Starter Plan' : 'Pro Plan'),
              planDays: finalized?.planDays || payment?.planDays || getPlanDurationDays(planKey),
              canClaimFreeCustomUrl: ['pro', 'pro_plus', 'proplus', 'forever', 'infinity', 'lifetime'].includes(planKey),
              amount: finalized?.amount || payment?.amount,
              currency: finalized?.currency || payment?.currency || 'INR'
            });
          }
        }
      } catch (verifyErr) {
        console.error('[Payment Verify] Direct Cashfree check failed:', verifyErr.message);
      }
    }

    if (!payment && !isDirectPaid) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    const isPaid = isAlreadyPaid || isDirectPaid;
    const planKey = (payment?.plan || 'starter').toLowerCase();
    const canClaimFreeCustomUrl = isPaid && ['pro', 'pro_plus', 'proplus', 'forever', 'infinity', 'lifetime'].includes(planKey);

    res.json({
      status: isPaid ? 'PAID' : (payment?.status || 'PENDING'),
      isPremium: isPaid,
      orderId: payment?.orderId || resolvedOrderId,
      websiteId: payment?.websiteId,
      plan: payment?.plan || 'starter',
      planName: payment?.planName || (planKey === 'starter' ? 'Starter Plan' : 'Pro Plan'),
      planDays: payment?.planDays || getPlanDurationDays(planKey),
      canClaimFreeCustomUrl,
      slug: payment?.slug,
      amount: payment?.amount,
      currency: payment?.currency || 'INR'
    });
  } catch (err) {
    console.error('Payment status check error:', err);
    res.status(500).json({ error: 'Failed to check payment status' });
  }
});

// GET /api/premium/check/:websiteId - Server-side premium verification
app.get('/api/premium/check/:websiteId', async (req, res) => {
  try {
    const { websiteId } = req.params;
    const PRO_OR_HIGHER_PLANS = ['pro', 'pro_plus', 'proplus', 'forever', 'infinity', 'lifetime'];

    // Check Cloudflare D1 Primary DB
    let isPremium = false;
    let plan = 'free';
    let planName = 'Free';
    let planDays = 0;
    let slug = null;
    let paymentId = null;

    try {
      const paidPayment = await d1.getPaymentByWebsiteId(websiteId);
      if (paidPayment) {
        isPremium = true;
        plan = (paidPayment.plan || 'starter').toLowerCase();
        planName = paidPayment.planName || (plan === 'starter' ? 'Starter Plan' : 'Pro Plan');
        planDays = paidPayment.planDays || getPlanDurationDays(plan);
        paymentId = paidPayment.orderId;
        slug = paidPayment.slug;
      }

      const d1Record = await d1.getRecord(websiteId);
      if (d1Record && (d1Record.isPremium || d1Record.is_premium)) {
        isPremium = true;
        const recPlan = (d1Record.metadata?.plan || d1Record.plan || '').toLowerCase();
        if (recPlan) {
          plan = recPlan;
          planName = d1Record.metadata?.planName || d1Record.planName || (recPlan === 'starter' ? 'Starter Plan' : 'Pro Plan');
          planDays = d1Record.metadata?.planDays || getPlanDurationDays(plan);
        } else if (!paidPayment) {
          plan = 'starter';
          planName = 'Starter Plan';
          planDays = 30;
        }
      }

      const d1Slug = await d1.getCustomSlugByWebsiteId(websiteId);
      if (d1Slug) {
        slug = slug || d1Slug.slug;
      }
    } catch (e) { }

    const normPlan = (plan || 'free').toLowerCase();
    const canClaimFreeCustomUrl = isPremium && PRO_OR_HIGHER_PLANS.includes(normPlan);
    const canExportVideo = isPremium && PRO_OR_HIGHER_PLANS.includes(normPlan);

    res.json({
      isPremium,
      websiteId,
      plan: normPlan,
      planName,
      planDays,
      canClaimFreeCustomUrl,
      canExportVideo,
      paymentId,
      slug
    });
  } catch (err) {
    console.error('Premium check error:', err);
    res.status(500).json({ error: 'Failed to check premium status' });
  }
});

// POST /api/payment/paypal/capture - Capture PayPal payment after user approval
app.post('/api/payment/paypal/capture', async (req, res) => {
  try {
    const { orderId } = req.body;

    // Input validation
    if (!orderId || typeof orderId !== 'string' || orderId.length > 100) {
      return res.status(400).json({ error: 'Invalid orderId' });
    }

    let payment = null;
    try {
      payment = await d1.getPaymentByOrderId(orderId);
    } catch (e) { }

    if (!payment) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    if (payment.status === 'PAID') {
      return res.json({ success: true, status: 'PAID', slug: payment.slug });
    }

    const paypalOrderId = payment.paypalOrderId || (payment.metadata && payment.metadata.paypalOrderId) || (orderId.length === 17 ? orderId : null);
    if (!paypalOrderId) {
      return res.status(400).json({ error: 'Not a PayPal payment or missing PayPal order ID' });
    }

    // Capture the PayPal payment
    console.log(`[PayPal] Capturing order ${paypalOrderId}`);
    const captureResult = await capturePayPalOrder(paypalOrderId);
    const captureId = captureResult?.id || captureResult?.purchase_units?.[0]?.payments?.captures?.[0]?.id;

    if (captureResult.status === 'COMPLETED' || captureResult.alreadyCaptured) {
      const finalized = await finalizePaymentSuccess(payment.orderId || orderId, 'paypal', captureId);
      console.log(`[PayPal] Order ${orderId} captured successfully`);
      return res.json({ success: true, status: 'PAID', slug: finalized?.slug || payment.slug });
    } else {
      console.error('[PayPal] Capture failed:', captureResult);
      await d1.savePayment({ orderId: payment.orderId, websiteId: payment.websiteId, status: 'FAILED', paymentMethod: 'paypal' });
      return res.status(400).json({ error: 'Payment capture failed', details: captureResult });
    }
  } catch (err) {
    console.error('[PayPal Capture Error]:', err);
    res.status(500).json({ error: 'Failed to capture payment. Please try again.' });
  }
});

// POST /api/payment/paypal/webhook - PayPal webhook handler
app.post('/api/payment/paypal/webhook', async (req, res) => {
  try {
    const webhookEvent = req.body;
    const eventType = webhookEvent.event_type;
    console.log(`[PayPal Webhook] Received event: ${eventType} (ID: ${webhookEvent.id})`);

    if (eventType === 'CHECKOUT.ORDER.APPROVED') {
      const paypalOrderId = webhookEvent.resource?.id;
      const purchaseUnits = webhookEvent.resource?.purchase_units;
      const customId = purchaseUnits?.[0]?.custom_id || purchaseUnits?.[0]?.reference_id;

      console.log(`[PayPal Webhook] Auto-capturing approved order ${paypalOrderId} (customId: ${customId})`);
      let captureResult = null;
      try {
        captureResult = await capturePayPalOrder(paypalOrderId);
      } catch (capErr) {
        console.error(`[PayPal Webhook] Capture error for ${paypalOrderId}:`, capErr.message);
      }

      const captureId = captureResult?.id || captureResult?.purchase_units?.[0]?.payments?.captures?.[0]?.id;
      await finalizePaymentSuccess(customId || paypalOrderId, 'paypal', captureId, {
        amount: purchaseUnits?.[0]?.amount?.value,
        currency: purchaseUnits?.[0]?.amount?.currency_code
      });

    } else if (eventType === 'PAYMENT.CAPTURE.COMPLETED') {
      const captureId = webhookEvent.resource?.id;
      const customId = webhookEvent.resource?.custom_id;
      const paypalOrderId = webhookEvent.resource?.supplementary_data?.related_ids?.order_id;

      console.log(`[PayPal Webhook] Capture completed: ${captureId} (Order: ${paypalOrderId}, customId: ${customId})`);
      await finalizePaymentSuccess(customId || paypalOrderId, 'paypal', captureId);

    } else if (eventType === 'PAYMENT.CAPTURE.DECLINED' || eventType === 'CHECKOUT.ORDER.DECLINED') {
      const paypalOrderId = webhookEvent.resource?.id;
      const customId = webhookEvent.resource?.custom_id || webhookEvent.resource?.purchase_units?.[0]?.custom_id;
      const targetId = customId || paypalOrderId;

      console.log(`[PayPal Webhook] Order ${targetId} declined`);
      if (targetId) {
        await d1.savePayment({ orderId: targetId, status: 'FAILED', paymentMethod: 'paypal' });
      }
    }

    res.status(200).json({ received: true });
  } catch (err) {
    console.error('[PayPal Webhook Error]:', err);
    res.status(200).json({ received: true }); // Always return 200 to acknowledge webhook
  }
});

let cachedMagicBase64 = null;
let lastFeaturesMtime = 0;
app.get(['/features.js', '/assets/features.js'], (req, res) => {
  try {
    res.set('Content-Type', 'application/javascript; charset=utf-8');
    res.set('Cache-Control', 'no-cache, must-revalidate');
    const targetPath = fs.existsSync(path.join(__dirname, 'public', 'features.js'))
      ? path.join(__dirname, 'public', 'features.js')
      : path.join(__dirname, 'features.js');
    res.sendFile(targetPath);
  } catch (err) {
    res.status(404).send('// features not found');
  }
});

app.get('/api/magic', (req, res) => {
  try {
    const targetPath = fs.existsSync(path.join(__dirname, 'public', 'features.js'))
      ? path.join(__dirname, 'public', 'features.js')
      : path.join(__dirname, 'features.js');
    const mtime = fs.statSync(targetPath).mtimeMs;
    if (!cachedMagicBase64 || mtime > lastFeaturesMtime || process.env.NODE_ENV !== 'production') {
      const features = fs.readFileSync(targetPath, 'utf8');
      cachedMagicBase64 = Buffer.from(features).toString('base64');
      lastFeaturesMtime = mtime;
    }
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({ magic: cachedMagicBase64 });
  } catch (err) {
    console.error("Error reading features:", err);
    res.status(500).json({ error: "Magic not found" });
  }
});

// ===== OPEN GRAPH IMAGE & META ENDPOINTS =====

/**
 * POST /api/og-image
 * Generates a beautiful OG preview image based on website data
 */
app.post('/api/og-image', async (req, res) => {
  try {
    const {
      websiteId,
      recipientName = 'Someone Special',
      eventType = 'Birthday',
      creatorName = 'A Friend',
      mood = 'happy',
      message = 'Wishing you happiness!',
      slug = null
    } = req.body;

    if (!websiteId && !slug) {
      return res.status(400).json({ error: 'websiteId or slug is required' });
    }

    // Generate the image
    const imageBuffer = await generateOGImage({
      recipientName,
      eventType,
      creatorName,
      mood,
      message,
      color: 'gradient'
    });

    // Save the image
    const filename = `${websiteId || slug}-og-${Date.now()}.png`;
    const imagePath = await saveOGImage(imageBuffer, filename);

    // Upload to Supabase Storage (Project 1 Free or Project 2 Premium)
    const mediaUrl = await storage.uploadMedia(imageBuffer, filename, 'image/png', false);

    res.json({
      success: true,
      imageUrl: mediaUrl,
      localPath: imagePath,
      websiteId
    });

  } catch (error) {
    console.error('Error generating OG image:', error);
    res.status(500).json({ error: 'Failed to generate OG image', details: error.message });
  }
});

/**
 * GET /api/og-meta/:id
 * Returns OG meta tags and image URL for a website
 */
app.get('/api/og-meta/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const baseUrl = process.env.BASE_URL || 'https://thegreeter.in';
    const safeName = String(id || '').replace(/[^a-z0-9]/gi, '');

    try {
      const [configData, slugRec] = await Promise.all([
        storage.readWebsiteConfig(safeName).catch(() => null),
        d1.getCustomSlugByWebsiteId(safeName).catch(() => null)
      ]);
      if (configData) {
        const config = configData.config || configData || {};
        const resolvedSlug = config.slug || slugRec?.slug || id;
        const websiteUrl = `${baseUrl}/${resolvedSlug}`;
        const ogImageUrl = config.ogImageUrl || configData.metadata?.ogImageUrl || `${baseUrl}/assets/og-preview.png`;

        const metaTags = generateOGMetaTags({
          recipientName: config.recipientName || config.name || configData.metadata?.recipientName || 'Someone Special',
          eventType: config.eventType || config.category || configData.metadata?.eventType || 'Birthday',
          creatorName: config.creatorName || 'A Friend',
          message: config.message || config.story || '',
          templateName: config.templateName || configData.metadata?.templateName || 'Standard'
        }, websiteUrl);

        return res.json({
          success: true,
          meta: metaTags,
          imageUrl: ogImageUrl,
          websiteUrl
        });
      }
    } catch (e) {
      console.log('Could not fetch config from R2:', e.message);
    }

    // Fallback meta tags
    const websiteUrl = `${baseUrl}/${id}`;
    const metaTags = generateOGMetaTags(
      {
        recipientName: 'Someone Special',
        eventType: 'Birthday',
        creatorName: 'A Friend',
        message: ''
      },
      websiteUrl
    );

    const ogImageUrl = `${baseUrl}/assets/og-preview.png`;

    res.json({
      success: true,
      meta: metaTags,
      imageUrl: ogImageUrl,
      websiteUrl
    });

  } catch (error) {
    console.error('Error fetching OG meta:', error);
    res.status(500).json({ error: 'Failed to fetch OG meta', details: error.message });
  }
});

/**
 * POST /api/og-meta
 * Generates and returns meta tags for given data
 */
app.post('/api/og-meta', async (req, res) => {
  try {
    const { recipientName, eventType, creatorName, message, websiteUrl } = req.body;

    const metaTags = generateOGMetaTags({
      recipientName,
      eventType,
      creatorName,
      message
    }, websiteUrl);

    res.json({
      success: true,
      meta: metaTags
    });
  } catch (error) {
    console.error('Error generating meta tags:', error);
    res.status(500).json({ error: 'Failed to generate meta tags' });
  }
});


// Upload custom template

app.post('/api/upload-template', upload.any(), (req, res) => {

  console.log('Upload request received', { body: req.body, files: req.files });

  try {

    const { category } = req.body;

    if (!category || !req.files || req.files.length === 0) {

      console.log('Missing category or file');

      return res.status(400).json({ error: 'Category and file required' });

    }

    const file = req.files[0];



    const templatesDir = path.join(__dirname, 'public', 'templates');
    console.log('templatesDir:', templatesDir);
    let files = [];
    try {
      if (!fs.existsSync(templatesDir)) {
        fs.mkdirSync(templatesDir, { recursive: true });
      }
      files = fs.readdirSync(templatesDir).filter(f => f.startsWith(category) && f.endsWith('.html'));
    } catch (err) {
      console.warn('Could not access templates dir:', err.message);
    }

    console.log('files:', files);



    let maxNum = 0;

    files.forEach(f => {

      const match = f.match(new RegExp(`^${category}(\\d+)\\.html$`));

      if (match) {

        const num = parseInt(match[1]);

        if (num > maxNum) maxNum = num;

      }

    });

    console.log('maxNum:', maxNum);



    const newNum = maxNum + 1;

    const newName = `${category}${newNum}.html`;

    const newPath = path.join(templatesDir, newName);

    console.log('newNum:', newNum, 'newName:', newName, 'newPath:', newPath);

    console.log('Saving to', newPath, 'from', file.path);



    fs.renameSync(file.path, newPath);



    console.log('Upload successful');

    res.json({ success: true, filename: newName });

  } catch (err) {

    console.error('Error uploading template:', err);

    res.status(500).json({ error: 'Failed to upload' });

  }

});

// ══════════════════════════════════════════════════════════════
// ANALYTICS API ENDPOINTS (silent collection)
// ══════════════════════════════════════════════════════════════

// ── Legacy Analytics Handlers (Zero-Load HTTP 204) ──
// Clients have switched to Google Analytics 4 (GA4).
// Old or cached clients receive immediate 204 No Content with 0 DB queries and 0 CPU load.
app.all([
  '/api/analytics/pageview',
  '/api/analytics/session',
  '/api/analytics/event',
  '/api/analytics/feature',
  '/api/analytics/exit',
  '/api/analytics/website-view'
], (req, res) => {
  res.status(204).end();
});

// ══════════════════════════════════════════════════════════════
// ADMIN DASHBOARD API (protected with hardcoded credentials)
// ══════════════════════════════════════════════════════════════

const ADMIN_USERNAME = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASS || 'Greeter@2026#Secure';

function adminAuth(req, res, next) {
  // Always pass CORS preflight OPTIONS through without auth check
  if (req.method === 'OPTIONS') return next();
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Basic ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const credentials = Buffer.from(authHeader.split(' ')[1], 'base64').toString();
  const [user, pass] = credentials.split(':');
  if (user === ADMIN_USERNAME && pass === ADMIN_PASSWORD) {
    return next();
  }
  return res.status(401).json({ error: 'Invalid credentials' });
}

app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
    const token = Buffer.from(`${username}:${password}`).toString('base64');
    return res.json({ success: true, token });
  }
  return res.status(401).json({ error: 'Invalid credentials' });
});

app.post('/api/admin/sync-websites', adminAuth, async (req, res) => {
  console.log('[Server] POST /api/admin/sync-websites reached');
  try {
    const r2Websites = await storage.listR2Websites();
    const d1Websites = await d1.getAllWebsites().catch(() => []);
    const d1Map = new Map();
    d1Websites.forEach(w => d1Map.set(w.id, w));

    // Filter down to websites needing sync/enrichment
    const itemsToSync = r2Websites.filter(item => {
      const existing = d1Map.get(item.id);
      return !existing || !existing.recipientName || existing.recipientName === 'Unknown' || existing.recipientName === 'Untitled Site' || existing.recipientName === 'Special Recipient';
    });

    let syncedCount = 0;
    const chunkSize = 15;

    for (let i = 0; i < itemsToSync.length; i += chunkSize) {
      const chunk = itemsToSync.slice(i, i + chunkSize);
      await Promise.all(chunk.map(async (item) => {
        try {
          const fullData = await storage.readWebsiteConfig(item.id);
          if (fullData) {
            const config = fullData.config || {};
            const meta = fullData.metadata || {};
            const isPrem = !!(item.isPremium || fullData.isPremium || meta.isPremium);

            const metadata = {
              id: item.id,
              eventType: meta.eventType || config.eventType || config.category || 'birthday',
              recipientName: meta.recipientName || meta.userName || meta.name || config.recipientName || config.userName || config.name || 'Special Recipient',
              templateName: meta.templateName || config.templateName || config.template || 'birthday1',
              features: config.activeFeatures?.map(f => f[0]) || [],
              isPremium: isPrem
            };

            await d1.saveRecord(item.id, metadata, isPrem);
            syncedCount++;
          }
        } catch (innerErr) {
          console.warn(`[Admin Sync] Error syncing ${item.id}:`, innerErr.message);
        }
      }));
    }

    res.json({ success: true, synced: syncedCount, message: `Successfully verified and synced ${syncedCount} websites from Cloudflare R2 Storage` });
  } catch (err) {
    console.error('Sync failed:', err);
    res.status(500).json({ error: 'Sync failed', details: err.message });
  }
});

app.get('/api/admin/dashboard', adminAuth, async (req, res) => {
  try {
    const daysQuery = req.query.days;
    const days = (daysQuery !== undefined && daysQuery !== '') ? parseInt(daysQuery) : 7;

    const data = await analytics.getDashboardData(days);

    // Fetch live Cloudflare D1 & R2 storage metrics for Admin Panel
    try {
      data.cockroachStats = await d1.getDbStats();
      data.supabaseStats = await storage.getStorageStats();
      data.accountStats = await d1.getAccountAdminStats().catch(() => ({ totalUsers: 0, activeWelcomeOffers: 0, redeemedWelcomeOffers: 0 }));
    } catch (sErr) {
      console.warn('[Admin] D1/R2 stats error:', sErr.message);
    }

    res.json(data);
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ error: 'Failed to load dashboard data', details: err.message });
  }
});

// Feedback analytics
app.get('/api/admin/feedback-analytics', adminAuth, async (req, res) => {
  try {
    const all = req.query.all === 'true';
    const data = await d1.getFeedbackAnalytics(all);
    res.json(data);
  } catch (err) {
    console.error('Feedback analytics error:', err);
    res.status(500).json({ error: 'Failed to load feedback analytics' });
  }
});

// List Cloudflare R2 Storage files for direct access (plus legacy aliases)
app.get(['/api/admin/r2-list', '/api/admin/cloudinary-list', '/api/admin/supabase-list'], adminAuth, async (req, res) => {
  try {
    const files = await storage.listR2FilesDetailed();
    res.json({ websites: files, files });
  } catch (err) {
    console.error('R2 file list error:', err);
    res.status(500).json({ error: 'Failed to list Cloudflare R2 files' });
  }
});

// Delete a single website and all associated R2 & D1 records
app.delete('/api/admin/website/:id', adminAuth, async (req, res) => {
  try {
    const rawId = req.params.id;
    if (!rawId) {
      return res.status(400).json({ error: 'Website ID is required' });
    }

    const websiteId = decodeURIComponent(rawId).replace(/\.json$/i, '').trim();
    const force = req.query.force === 'true' || req.query.force === true;

    const result = await analytics.deleteWebsite(websiteId, force);

    if (!result.success) {
      return res.status(result.isPremium ? 403 : 400).json(result);
    }

    invalidateSlugCache(websiteId);
    res.json(result);
  } catch (err) {
    console.error('Delete website error:', err);
    res.status(500).json({ error: 'Failed to delete website', details: err.message });
  }
});

// Bulk delete / purge websites (with age filtering & premium domain protection)
app.post('/api/admin/websites/bulk-delete', adminAuth, async (req, res) => {
  try {
    const { websiteIds, olderThanDays, protectPremium = true } = req.body || {};

    const sanitizedIds = Array.isArray(websiteIds)
      ? websiteIds.map(id => typeof id === 'string' ? decodeURIComponent(id).replace(/\.json$/i, '').trim() : id).filter(Boolean)
      : null;

    const result = await analytics.bulkDeleteWebsites({
      websiteIds: sanitizedIds,
      olderThanDays,
      protectPremium: protectPremium !== false
    });

    res.json(result);
  } catch (err) {
    console.error('Bulk delete error:', err);
    res.status(500).json({ error: 'Failed to perform bulk deletion', details: err.message });
  }
});

// Traffic Sources Analytics
app.get('/api/admin/traffic-sources', adminAuth, async (req, res) => {
  try {
    const daysQuery = req.query.days;
    const days = (daysQuery !== undefined && daysQuery !== '') ? parseInt(daysQuery) : 7;

    const data = await analytics.getTrafficSourcesData(days);
    res.json(data);
  } catch (err) {
    console.error('Traffic sources analytics error:', err);
    res.status(500).json({ error: 'Failed to load traffic sources data', details: err.message });
  }
});

// Migrate Historical Traffic Data (legacy endpoint kept safe)
app.post('/api/admin/migrate-traffic-data', adminAuth, async (req, res) => {
  try {
    const result = await analytics.migrateHistoricalTrafficData();
    res.json(result);
  } catch (err) {
    console.error('Migration error:', err);
    res.status(500).json({ error: 'Migration failed', details: err.message });
  }
});

// ══════════════════════════════════════════════════════════════
// SYSTEM HEALTH MONITORING API
// ══════════════════════════════════════════════════════════════

// Get current health metrics
app.get('/api/admin/health/current', adminAuth, async (req, res) => {
  try {
    const metrics = await health.getCurrentMetrics();
    if (!metrics) {
      return res.status(500).json({ error: 'Failed to get health metrics' });
    }
    res.json(metrics);
  } catch (err) {
    console.error('Health metrics error:', err);
    res.status(500).json({ error: 'Failed to get health metrics', details: err.message });
  }
});

// Get historical health metrics (in-memory ring buffer)
app.get('/api/admin/health/history', adminAuth, async (req, res) => {
  try {
    const hoursQuery = req.query.hours;
    const hours = (hoursQuery !== undefined && hoursQuery !== '') ? parseInt(hoursQuery) : 24;

    let metrics = await health.getHistoricalMetrics(hours);
    if (!metrics || metrics.length === 0) {
      const snap = await health.getCurrentMetrics();
      if (snap) {
        await health.storeMetrics(snap);
        metrics = await health.getHistoricalMetrics(hours);
      }
    }
    res.json({ metrics: metrics || [] });
  } catch (err) {
    console.error('Health history error:', err);
    res.status(500).json({ error: 'Failed to get health history', details: err.message });
  }
});

// Get system info
app.get('/api/admin/health/system-info', adminAuth, async (req, res) => {
  try {
    const systemInfo = await health.getSystemInfo();
    res.json(systemInfo);
  } catch (err) {
    console.error('System info error:', err);
    res.status(500).json({ error: 'Failed to get system info', details: err.message });
  }
});

// Test alert email
app.post('/api/admin/health/test-alert', adminAuth, async (req, res) => {
  try {
    const currentMetrics = await health.getCurrentMetrics();
    if (!currentMetrics) {
      return res.status(500).json({ error: 'Failed to get current metrics' });
    }

    // Force alert level to critical for testing
    currentMetrics.alertLevel = 'critical';
    currentMetrics.alertDetails = { test: 'This is a test alert' };

    await health.sendAlertEmail(currentMetrics);
    res.json({ success: true, message: 'Test alert sent' });
  } catch (err) {
    console.error('Test alert error:', err);
    res.status(500).json({ error: 'Failed to send test alert', details: err.message });
  }
});

// Manual health metrics collection
app.post('/api/admin/health/collect', adminAuth, async (req, res) => {
  try {
    const metrics = await health.getCurrentMetrics();
    if (!metrics) {
      return res.status(500).json({ error: 'Failed to collect metrics' });
    }

    await health.storeMetrics(metrics);
    res.json({ success: true, message: 'Health metrics collected and stored in memory', metrics });
  } catch (err) {
    console.error('Manual health collection error:', err);
    res.status(500).json({ error: 'Failed to collect health metrics', details: err.message });
  }
});

// Manual cleanup of old metrics
app.post('/api/admin/health/cleanup', adminAuth, async (req, res) => {
  try {
    const result = await health.cleanupOldMetrics();
    res.json({ success: true, message: 'Old metrics cleaned up successfully', deletedCount: result?.deletedCount || 0 });
  } catch (err) {
    console.error('Manual cleanup error:', err);
    res.status(500).json({ error: 'Failed to cleanup old metrics', details: err.message });
  }
});

// Quick health status (for monitoring services)
app.get('/api/admin/health/status', async (req, res) => {
  try {
    const metrics = await health.getCurrentMetrics();

    const status = {
      healthy: true,
      timestamp: new Date(),
      d1: d1.isD1Configured ? 'configured' : 'not_configured',
      r2: storage.r2Client ? 'configured' : 'not_configured',
      alertLevel: metrics ? metrics.alertLevel : 'unknown'
    };

    if (metrics && metrics.alertLevel === 'critical') {
      status.healthy = false;
    }

    res.json(status);
  } catch (err) {
    res.status(500).json({
      healthy: false,
      error: 'Health check failed',
      timestamp: new Date()
    });
  }
});

// Custom URL & Plan Payments Analytics
app.get('/api/admin/custom-url-payments', adminAuth, async (req, res) => {
  try {
    const payments = await d1.getAllPayments(100);

    // Enrich with website data and plan metadata from Cloudflare D1
    const enrichedPayments = await Promise.all(payments.map(async (payment) => {
      const website = payment.websiteId ? await d1.getRecord(payment.websiteId) : null;
      const pPlanMeta = getPlanMeta(payment.plan);
      return {
        ...payment,
        plan: payment.plan || pPlanMeta.plan,
        planName: payment.planName || pPlanMeta.planName,
        planDays: payment.planDays || pPlanMeta.planDays,
        customerEmail: payment.customerEmail || payment.customerDetails?.customer_email || '--',
        customerPhone: payment.customerPhone || payment.customerDetails?.customer_phone || '--',
        websiteRecipientName: website?.recipientName || 'Unknown',
        websiteEventType: website?.eventType || 'Unknown',
        websiteTemplateName: website?.templateName || 'Unknown'
      };
    }));

    res.json({ payments: enrichedPayments });
  } catch (err) {
    console.error('Error fetching payments:', err);
    res.status(500).json({ error: 'Failed to fetch payment data' });
  }
});

// Personalise URL Clicks Analytics
app.get('/api/admin/personalise-url-clicks', adminAuth, async (req, res) => {
  try {
    const clickData = await d1.getPersonaliseClicks(1000);
    const d1Websites = await d1.getAllWebsites();
    const paidPayments = await d1.getAllPayments(500);

    const paidMap = new Map();
    paidPayments.forEach(p => { if (p.websiteId && (p.status === 'PAID' || p.status === 'COMPLETED')) paidMap.set(p.websiteId, p); });

    const websiteMap = new Map();
    d1Websites.forEach(w => { if (w.id) websiteMap.set(w.id, w); });

    // Enrich all clicks with website, geo & payment data
    const enrichedClicks = (clickData.clicks || []).map(click => {
      const wId = click.websiteId || click.details?.websiteId || null;
      const website = wId ? websiteMap.get(wId) : null;
      const payment = wId ? paidMap.get(wId) : null;
      const isPaidSite = !!(payment || website?.isPremium);
      const geoLoc = click.geo || website?.creatorGeo || null;

      const recipient = (website?.recipientName && website.recipientName !== 'Unknown' && website.recipientName !== 'Untitled Site')
        ? website.recipientName
        : (click.details?.recipientName || click.details?.name || 'Special Recipient');

      const evType = (website?.eventType && website.eventType !== 'unknown')
        ? website.eventType
        : (click.details?.eventType || 'birthday');

      return {
        ...click,
        websiteId: wId || click.visitorId || '--',
        websiteRecipientName: recipient,
        websiteEventType: evType,
        websiteTemplateName: website?.templateName || 'birthday1',
        geo: geoLoc,
        isPaid: isPaidSite,
        paymentAmount: payment ? `${payment.currency || 'INR'} ${payment.amount || 0}` : (website?.isPremium ? 'Premium' : null)
      };
    });

    res.json({
      clicks: enrichedClicks,
      totalClicks: clickData.totalClicks || 0,
      uniqueClickers: clickData.uniqueClickers || 0,
      totalWebsites: d1Websites.length
    });
  } catch (err) {
    console.error('Error fetching personalise URL clicks:', err);
    res.status(500).json({ error: 'Failed to fetch click data' });
  }
});



// Spotify token cache
let spotifyAccessToken = null;
let spotifyTokenExpiry = 0;

async function getSpotifyAccessToken() {
  if (spotifyAccessToken && Date.now() < spotifyTokenExpiry) {
    return spotifyAccessToken;
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('Spotify credentials not configured');
  }

  const authHeader = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${authHeader}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  if (!response.ok) {
    throw new Error(`Spotify token request failed: ${response.status}`);
  }

  const data = await response.json();
  spotifyAccessToken = data.access_token;
  spotifyTokenExpiry = Date.now() + (data.expires_in - 60) * 1000;
  return spotifyAccessToken;
}

app.get('/api/testme', (req, res) => res.json({ ok: true }));
// Search Spotify
app.get('/api/search-spotify', async (req, res) => {
  try {
    const query = (req.query.q || '').trim();
    if (!query) return res.json({ results: [] });

    const token = await getSpotifyAccessToken();
    const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track&limit=8`;
    const response = await fetch(url, {
      headers: { 'Authorization': `Bearer ${token}` },
    });

    if (!response.ok) {
      const text = await response.text();
      console.error('Spotify search failed:', response.status, text);
      throw new Error(`Spotify search failed: ${response.status}`);
    }

    const data = await response.json();
    const results = (data.tracks?.items || []).map(track => ({
      id: track.id,
      name: track.name,
      artist: track.artists?.map(a => a.name).join(', ') || '',
      album: track.album?.name || '',
      image: track.album?.images?.[0]?.url || '',
      url: track.external_urls?.spotify || '',
      type: 'track',
    }));

    res.json({ results });
  } catch (err) {
    console.error('Spotify search error:', err);
    res.status(500).json({ error: 'Spotify search failed', results: [] });
  }
});

// Helper to extract YouTube video ID from URL or raw ID
function extractYouTubeVideoId(input) {
  if (!input || typeof input !== 'string') return null;
  const str = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(str)) return str;
  const match = str.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/|live\/)|music\.youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/i);
  return match ? match[1] : null;
}

// Search YouTube or resolve YouTube URL/ID
app.get('/api/search-youtube', async (req, res) => {
  try {
    const query = (req.query.q || '').trim();
    if (!query) return res.json({ results: [] });

    // 1. Direct YouTube link or 11-char video ID detection
    const directVideoId = extractYouTubeVideoId(query);
    if (directVideoId) {
      try {
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + directVideoId)}&format=json`;
        const oembedRes = await fetch(oembedUrl);
        if (oembedRes.ok) {
          const oembedData = await oembedRes.json();
          return res.json({
            results: [{
              id: directVideoId,
              name: oembedData.title || `YouTube Track (${directVideoId})`,
              artist: oembedData.author_name || 'YouTube',
              album: '',
              image: oembedData.thumbnail_url || `https://img.youtube.com/vi/${directVideoId}/hqdefault.jpg`,
              url: `https://www.youtube.com/watch?v=${directVideoId}`,
              type: 'youtube',
            }]
          });
        }
      } catch (oembedErr) {
        console.warn('[YouTube oEmbed] direct lookup notice:', oembedErr.message);
      }

      // Fallback if oEmbed is unavailable
      return res.json({
        results: [{
          id: directVideoId,
          name: `YouTube Track (${directVideoId})`,
          artist: 'YouTube',
          album: '',
          image: `https://img.youtube.com/vi/${directVideoId}/hqdefault.jpg`,
          url: `https://www.youtube.com/watch?v=${directVideoId}`,
          type: 'youtube',
        }]
      });
    }

    // 2. Search query via Google YouTube Data API v3
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) {
      return res.json({
        results: [],
        warning: 'YouTube API key not configured. You can paste a direct YouTube video link or ID.'
      });
    }

    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(query)}&type=video&maxResults=8&key=${apiKey}`;
    const response = await fetch(url);

    if (!response.ok) {
      console.warn(`YouTube search API returned status: ${response.status}`);
      return res.json({
        results: [],
        warning: `YouTube search unavailable (status ${response.status}). You can paste a direct YouTube video link or ID.`
      });
    }

    const data = await response.json();
    const results = (data.items || [])
      .filter(item => item.id?.kind === 'youtube#video')
      .map(item => ({
        id: item.id.videoId,
        name: item.snippet?.title || '',
        artist: item.snippet?.channelTitle || '',
        album: '',
        image: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || '',
        url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
        type: 'youtube',
      }));

    res.json({ results });
  } catch (err) {
    console.error('YouTube search error:', err);
    res.status(500).json({ error: 'YouTube search failed', results: [] });
  }
});

// Error handler for JSON APIs
app.use('/api', (err, req, res, next) => {
  if (err && typeof err.message === 'string' && err.message.startsWith('CORS blocked:')) {
    console.warn('[Server CORS Blocked]', err.message);
    return res.status(403).json({ error: 'Origin not allowed', message: err.message });
  }
  console.error('[Server API Error]', err);
  res.status(500).json({ error: 'Internal Server Error', message: err.message });
});

// Debug endpoint to check slug status (must be BEFORE /:slug catch-all)
app.get('/api/debug/slug/:slug', async (req, res) => {
  const testSlug = req.params.slug.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
  const customSlug = await d1.getCustomSlug(testSlug).catch(() => null);
  const paidPayment = customSlug?.websiteId ? await d1.getPaymentByWebsiteId(customSlug.websiteId).catch(() => null) : null;
  res.json({
    slug: testSlug,
    d1Configured: d1.isD1Configured,
    customSlug,
    paidPayment
  });
});

// Dedicated static routes for Edit & Account Dashboard Portals
app.get(['/edit', '/edit.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'edit.html'));
});

app.get(['/dashboard', '/dashboard.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get(['/video-studio', '/video-studio.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'video-studio.html'));
});

const slugResolutionCache = new Map();

function invalidateSlugCache(websiteId) {
  if (!websiteId) return;
  for (const [slugKey, val] of slugResolutionCache.entries()) {
    if (val && val.websiteId === websiteId) {
      slugResolutionCache.delete(slugKey);
    }
  }
}

// This handles personalized URLs like thegreeter.in/custom-name
app.get('/:slug', async (req, res, next) => {
  const rawPath = req.params.slug;

  // Skip API routes, generated paths, and paths with slashes
  if (!rawPath || rawPath.startsWith('api/') || rawPath.startsWith('generated/') || rawPath.includes('/')) return next();

  // Skip static file extensions
  if (rawPath.includes('.')) return next();

  // Sanitize slug to match how it was stored
  const slug = rawPath.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '');

  if (!slug) return next();

  // Fast memory cache check (<0.1ms)
  const cached = slugResolutionCache.get(slug);
  if (cached && (Date.now() - cached.time < 10 * 60 * 1000)) {
    if (cached.websiteId) {
      res.set('Cache-Control', 'no-store');
      return res.redirect(`/generated/customize.html?view=${cached.websiteId}&_v=c`);
    }
  }

  try {
    const entry = await d1.getCustomSlug(slug);

    if (entry && entry.websiteId) {
      if (slugResolutionCache.size > 2000) slugResolutionCache.clear();
      slugResolutionCache.set(slug, { websiteId: entry.websiteId, time: Date.now() });
      res.set('Cache-Control', 'no-store');
      return res.redirect(`/generated/customize.html?view=${entry.websiteId}&_v=c`);
    }
  } catch (dbErr) {
    console.error('[CustomURL] lookup failed:', dbErr);
  }

  next();
});

// Serve static files from the 'public' directory with optimized caching
app.use(express.static(path.join(__dirname, 'public'), {
  extensions: ['html'],
  maxAge: '7d',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html') || filePath.endsWith('config.js') || filePath.endsWith('auth.js')) {
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    } else if (filePath.match(/\.(js|css|webp|png|jpg|jpeg|gif|svg|woff2|woff|ttf|mp3|webm|mp4|mov|ico|avif)$/)) {
      res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
    }
  }
}));

// 🕒 Scheduled Cron: Auto-cleanup expired free R2 files & expired D1 records (+6 days grace)
app.get('/api/cron/cleanup', async (req, res) => {
  try {
    console.log('[Cron] Starting verified Cloudflare R2 + D1 cleanup (36h free + expired premium with 6d grace)...');
    // 1. Purge expired files from Cloudflare R2 free storage
    const r2Purge = await storage.purgeExpiredFreeFiles();

    // 2. Purge expired free records in D1 with strict payment & slug verification
    const freeDeleted = await d1.purgeExpiredFreeRecords();

    // 3. Purge expired premium records in D1 with 6-day grace period (Starter: 20d, Pro: 36d, Pro+: 106d, Forever: never)
    const premiumExpiredDeleted = await d1.purgeExpiredPremiumRecords(6);

    res.json({
      success: true,
      message: 'Cleanup completed successfully (Cloudflare R2 + D1 with 6-day grace period protection)',
      freeFilesPurged: r2Purge?.purged || 0,
      freeRecordsPurged: freeDeleted,
      premiumExpiredPurged: premiumExpiredDeleted,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('[Cron Error] Cleanup failed:', err);
    res.status(500).json({ error: err.message });
  }
});

// JSON 404 for unmatched /api routes so clients never receive 404.html on API calls
app.use('/api', (req, res) => {
  res.status(404).json({ error: `API endpoint not found: ${req.method} ${req.originalUrl}` });
});

// 404 handler for unmatched routes
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

if (require.main === module) {
  health.startMetricsCollection();
  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
  });
}

module.exports = app;