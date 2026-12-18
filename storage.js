require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');

let sharp = null;
try {
  sharp = require('sharp');
} catch (e) {
  console.warn('[Storage] sharp module not available for image compression');
}

// ─────────────────────────────────────────────────────────────
// Cloudflare R2 Storage Configuration (Primary & Sole Media Engine)
// ─────────────────────────────────────────────────────────────

const r2AccountId = process.env.R2_ACCOUNT_ID || '';
const r2AccessKeyId = process.env.R2_ACCESS_KEY_ID || '';
const r2SecretAccessKey = process.env.R2_SECRET_ACCESS_KEY || '';
const R2_BUCKET = process.env.R2_BUCKET_NAME || 'greeter-media';
const R2_PUBLIC_BASE_URL = (process.env.R2_PUBLIC_URL || '').replace(/\/+$/, '');

const r2Client = (r2AccountId && r2AccessKeyId && r2SecretAccessKey)
  ? new S3Client({
      region: 'auto',
      endpoint: `https://${r2AccountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: r2AccessKeyId,
        secretAccessKey: r2SecretAccessKey
      }
    })
  : null;

if (r2Client) {
  console.log(`[Storage] Cloudflare R2 initialized (Bucket: ${R2_BUCKET}, Public CDN: ${R2_PUBLIC_BASE_URL || 'Direct R2 URL'})`);
} else {
  console.warn('[Storage] Cloudflare R2 credentials missing (R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY)');
}

/**
 * Construct public URL for an R2 object key.
 */
function getR2PublicUrl(key) {
  if (R2_PUBLIC_BASE_URL) {
    return `${R2_PUBLIC_BASE_URL}/${key}`;
  }
  if (r2AccountId) {
    return `https://${r2AccountId}.r2.cloudflarestorage.com/${R2_BUCKET}/${key}`;
  }
  return `https://${R2_BUCKET}.r2.cloudflarestorage.com/${key}`;
}

/**
 * Safe stream to string converter for AWS S3 / R2 GetObject response bodies.
 */
async function streamToString(stream) {
  if (!stream) return '';
  if (typeof stream.transformToString === 'function') {
    return await stream.transformToString('utf-8');
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', chunk => chunks.push(Buffer.from(chunk)));
    stream.on('error', err => reject(err));
    stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
  });
}

/**
 * List objects from Cloudflare R2 bucket under a prefix.
 */
async function listR2Objects(prefix = '') {
  if (!r2Client) return [];
  const objects = [];
  let continuationToken = undefined;
  try {
    do {
      const cmd = new ListObjectsV2Command({
        Bucket: R2_BUCKET,
        Prefix: prefix,
        ContinuationToken: continuationToken,
        MaxKeys: 1000
      });
      const res = await r2Client.send(cmd);
      if (res.Contents && Array.isArray(res.Contents)) {
        objects.push(...res.Contents);
      }
      continuationToken = res.NextContinuationToken;
    } while (continuationToken && objects.length < 5000);
  } catch (e) {
    console.warn(`[Cloudflare R2] List error (prefix "${prefix}"):`, e.message);
  }
  return objects;
}

/**
 * Uploads media buffer or base64 string to Cloudflare R2.
 * @param {Buffer|string} fileContent Buffer or base64 data URI
 * @param {string} fileName Target file name
 * @param {string} mimeType Content MIME type (e.g. 'image/jpeg', 'audio/mpeg', 'application/json')
 * @param {boolean} isPremium Whether website is paid premium
 * @returns {Promise<string>} Public URL of uploaded asset
 */
async function uploadMedia(fileContent, fileName, mimeType = 'image/jpeg', isPremium = false) {
  let buffer;
  if (Buffer.isBuffer(fileContent)) {
    buffer = fileContent;
  } else if (typeof fileContent === 'string' && fileContent.startsWith('data:')) {
    const base64Data = fileContent.replace(/^data:[^;]+;base64,/, '');
    buffer = Buffer.from(base64Data, 'base64');
  } else if (typeof fileContent === 'string') {
    buffer = Buffer.from(fileContent, 'base64');
  } else {
    throw new Error('Invalid file content provided for upload');
  }

  // Smart image compression using Sharp for all raster image uploads (max 1280px, auto-rotated WebP)
  if (sharp && mimeType && mimeType.startsWith('image/') && !mimeType.includes('svg')) {
    try {
      const compressed = await sharp(buffer)
        .rotate()
        .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82, effort: 4 })
        .toBuffer();
      buffer = compressed;
      mimeType = 'image/webp';
      console.log(`[Storage] Compressed image "${fileName}" to WebP (1280px max, 82% quality)`);
    } catch (compressErr) {
      console.warn('[Storage] Sharp image compression warning:', compressErr.message);
    }
  }

  if (!r2Client) {
    throw new Error('Cloudflare R2 storage is not configured (missing R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY)');
  }

  const folderPrefix = isPremium ? 'premium' : 'free';
  const cleanFileName = String(fileName || 'upload').replace(/[^a-zA-Z0-9_.-]/g, '_');
  const isJsonConfig = cleanFileName.endsWith('.json');
  const objectKey = isJsonConfig
    ? `${folderPrefix}/${cleanFileName}`
    : `${folderPrefix}/${Date.now()}_${cleanFileName}`;

  const cacheControl = isJsonConfig
    ? 'public, max-age=60, s-maxage=60'
    : 'public, max-age=31536000, immutable';

  const putCmd = new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: objectKey,
    Body: buffer,
    ContentType: mimeType,
    CacheControl: cacheControl
  });

  await r2Client.send(putCmd);
  const publicUrl = getR2PublicUrl(objectKey);
  console.log(`[Cloudflare R2 Upload Success] (${isPremium ? 'Premium' : 'Free'}): ${publicUrl}`);
  return publicUrl;
}

/**
 * Purge expired files older than 36h from Cloudflare R2 free/ prefix.
 */
async function purgeExpiredFreeFiles() {
  if (!r2Client) return { purged: 0 };
  const now = Date.now();
  const maxAgeMs = 36 * 60 * 60 * 1000;
  let purged = 0;

  try {
    const freeObjects = await listR2Objects('free/');
    const expiredR2 = freeObjects.filter(obj => {
      if (!obj.Key || obj.Key === 'free/' || obj.Key.endsWith('/')) return false;
      if (obj.LastModified) {
        return (now - new Date(obj.LastModified).getTime()) > maxAgeMs;
      }
      const fname = obj.Key.replace(/^free\//, '');
      const timestamp = parseInt(fname.split('_')[0], 10);
      return timestamp && (now - timestamp > maxAgeMs);
    });

    for (const item of expiredR2) {
      try {
        await r2Client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: item.Key }));
        purged++;
      } catch (_) {}
    }

    if (purged > 0) {
      console.log(`[Cloudflare R2 Free Purge] Purged ${purged} expired files (>36h) from free/`);
    }
  } catch (e) {
    console.error('[Cloudflare R2 Free Purge Error]:', e.message);
  }

  return { purged };
}

/**
 * Get Cloudflare R2 storage statistics for the Admin Panel.
 */
async function getStorageStats() {
  const r2Configured = !!r2Client;
  let r2FreeCount = 0;
  let r2PremCount = 0;

  if (r2Client) {
    try {
      const [freeObjs, premObjs] = await Promise.all([
        listR2Objects('free/'),
        listR2Objects('premium/')
      ]);
      r2FreeCount = freeObjs.length;
      r2PremCount = premObjs.length;
    } catch (e) {
      console.warn('[Storage] R2 stats error:', e.message);
    }
  }

  const totalAll = r2FreeCount + r2PremCount;
  return {
    configured: r2Configured,
    storageEngine: 'Cloudflare R2 (S3 API)',
    r2Configured,
    r2Bucket: R2_BUCKET,
    freeProject: r2Configured ? `Cloudflare R2 (${R2_BUCKET}/free)` : 'Not Configured',
    premiumProject: r2Configured ? `Cloudflare R2 (${R2_BUCKET}/premium)` : 'Not Configured',
    freeFilesCount: r2FreeCount,
    premiumFilesCount: r2PremCount,
    totalFilesCount: totalAll,
    r2FilesCount: totalAll
  };
}

/**
 * List all website JSON configs stored in Cloudflare R2.
 */
async function listR2Websites() {
  const websitesMap = new Map();
  if (!r2Client) return [];

  try {
    const [freeObjs, premObjs] = await Promise.all([
      listR2Objects('free/'),
      listR2Objects('premium/')
    ]);

    freeObjs.filter(f => f.Key && f.Key.endsWith('.json')).forEach(f => {
      const id = f.Key.replace(/^free\//, '').replace('.json', '');
      websitesMap.set(id, {
        id,
        isPremium: false,
        createdAt: f.LastModified ? new Date(f.LastModified).toISOString() : new Date().toISOString(),
        source: 'Cloudflare R2 (Free)'
      });
    });

    premObjs.filter(f => f.Key && f.Key.endsWith('.json')).forEach(f => {
      const id = f.Key.replace(/^premium\//, '').replace('.json', '');
      websitesMap.set(id, {
        id,
        isPremium: true,
        createdAt: f.LastModified ? new Date(f.LastModified).toISOString() : new Date().toISOString(),
        source: 'Cloudflare R2 (Premium)'
      });
    });
  } catch (e) {
    console.warn('[Storage] list websites from R2 error:', e.message);
  }

  return Array.from(websitesMap.values());
}

/**
 * Safe stream to Buffer converter for AWS S3 / R2 GetObject response bodies.
 */
async function streamToBuffer(stream) {
  if (!stream) return Buffer.alloc(0);
  if (typeof stream.transformToByteArray === 'function') {
    const arr = await stream.transformToByteArray();
    return Buffer.from(arr);
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', chunk => chunks.push(Buffer.from(chunk)));
    stream.on('error', err => reject(err));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

/**
 * Validates whether a remote media URL belongs to our configured Cloudflare R2 bucket/CDN.
 * Prevents SSRF while allowing CORS-safe canvas/WebAudio proxying.
 */
function extractR2MediaTarget(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch (_) {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;

  const host = parsed.hostname.toLowerCase();
  const configuredHost = (() => {
    try { return R2_PUBLIC_BASE_URL ? new URL(R2_PUBLIC_BASE_URL).hostname.toLowerCase() : ''; } catch (_) { return ''; }
  })();

  const isAllowedHost = Boolean(
    (configuredHost && host === configuredHost) ||
    host.endsWith('.r2.dev') ||
    host.endsWith('.r2.cloudflarestorage.com')
  );
  if (!isAllowedHost) return null;

  const rawPath = decodeURIComponent(parsed.pathname || '').replace(/^\/+/, '');
  if (!rawPath || rawPath.includes('..')) return null;

  // Strip optional bucket name prefix if direct R2 endpoint URL was used
  let key = rawPath;
  if (host.endsWith('.r2.cloudflarestorage.com') && key.startsWith(`${R2_BUCKET}/`)) {
    key = key.slice(R2_BUCKET.length + 1);
  }
  // Only allow media files inside free/ or premium/ prefixes (never JSON configs)
  if (key.endsWith('.json')) return null;
  if (!/^(free|premium)\//.test(key)) return null;

  return { url: parsed.toString(), key };
}

/**
 * Reads an image/audio asset from Cloudflare R2 for CORS-safe Canvas/WebAudio export.
 */
async function readMediaObject(rawUrl) {
  const target = extractR2MediaTarget(rawUrl);
  if (!target) return null;

  if (r2Client) {
    try {
      const res = await r2Client.send(new GetObjectCommand({
        Bucket: R2_BUCKET,
        Key: target.key
      }));
      if (res && res.Body) {
        const buffer = await streamToBuffer(res.Body);
        return {
          buffer,
          contentType: res.ContentType || 'application/octet-stream'
        };
      }
    } catch (_) {
      // Fallback to verified public CDN fetch below
    }
  }

  const res = await fetch(target.url, { redirect: 'error' });
  if (!res.ok) return null;
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.startsWith('image/') && !contentType.startsWith('audio/')) {
    return null;
  }
  const ab = await res.arrayBuffer();
  if (ab.byteLength > 15 * 1024 * 1024) return null;
  return { buffer: Buffer.from(ab), contentType };
}

/**
 * Reads website JSON config from Cloudflare R2 (checks premium/ first, then free/).
 */
async function readWebsiteConfig(id) {
  if (!id || !r2Client) return null;
  const cleanId = String(id).replace(/\.json$/i, '').trim();
  const fileName = `${cleanId}.json`;

  for (const folder of ['premium', 'free']) {
    try {
      const cmd = new GetObjectCommand({
        Bucket: R2_BUCKET,
        Key: `${folder}/${fileName}`
      });
      const res = await r2Client.send(cmd);
      if (res.Body) {
        const text = await streamToString(res.Body);
        const parsed = JSON.parse(text);
        if (parsed && !parsed.deleted && !parsed.isDeleted) {
          return parsed;
        }
      }
    } catch (_) {
      // Object not found in this prefix
    }
  }

  return null;
}

/**
 * List all files (configs, photos, audio) in Cloudflare R2 with detailed metadata.
 */
async function listR2FilesDetailed() {
  const files = [];
  if (!r2Client) return files;

  try {
    const [freeObjs, premObjs] = await Promise.all([
      listR2Objects('free/'),
      listR2Objects('premium/')
    ]);

    freeObjs.forEach(f => {
      if (!f.Key || f.Key.endsWith('/')) return;
      files.push({
        publicId: f.Key,
        name: f.Key.replace(/^free\//, ''),
        url: getR2PublicUrl(f.Key),
        createdAt: f.LastModified ? new Date(f.LastModified).toISOString() : new Date().toISOString(),
        bytes: f.Size || 0,
        project: 'Cloudflare R2 (Free)',
        isPremium: false
      });
    });

    premObjs.forEach(f => {
      if (!f.Key || f.Key.endsWith('/')) return;
      files.push({
        publicId: f.Key,
        name: f.Key.replace(/^premium\//, ''),
        url: getR2PublicUrl(f.Key),
        createdAt: f.LastModified ? new Date(f.LastModified).toISOString() : new Date().toISOString(),
        bytes: f.Size || 0,
        project: 'Cloudflare R2 (Premium)',
        isPremium: true
      });
    });
  } catch (e) {
    console.warn('[Storage] listR2FilesDetailed error:', e.message);
  }

  return files.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

/**
 * Delete a website JSON config and all associated R2 media assets + local caches.
 */
async function deleteWebsiteConfig(id) {
  if (!id) return { r2Deleted: false, deleted: false, mediaFilesPurged: 0 };
  const rawId = String(id).replace(/\.json$/i, '').trim();
  const fileName = `${rawId}.json`;
  const results = { r2Deleted: false, deleted: false, mediaFilesPurged: 0 };

  const referencedMediaFiles = new Set();

  try {
    let config = await readWebsiteConfig(rawId);
    if (!config) {
      try {
        const d1 = require('./d1');
        if (d1.isD1Configured) {
          const rec = await d1.getRecord(rawId);
          if (rec && rec.metadata) {
            config = typeof rec.metadata === 'string' ? JSON.parse(rec.metadata) : rec.metadata;
          }
        }
      } catch (_) {}
    }

    if (config) {
      const configStr = typeof config === 'string' ? config : JSON.stringify(config);
      const mediaMatches = configStr.matchAll(/(?:media\/|https?:\/\/[^\/]+\/)?(free|premium)\/([a-zA-Z0-9_.-]+\.(?:png|jpg|jpeg|webp|gif|svg|mp3|wav|ogg|m4a|mp4|webm|json))/gi);
      for (const m of mediaMatches) {
        const folder = m[1].toLowerCase();
        const fname = m[2];
        if (fname !== fileName) {
          referencedMediaFiles.add(`${folder}/${fname}`);
        }
      }
    }
  } catch (readErr) {
    console.warn(`[Storage] Could not pre-read config for media extraction (${rawId}):`, readErr.message);
  }

  if (r2Client) {
    for (const folder of ['free', 'premium']) {
      try {
        await r2Client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: `${folder}/${fileName}` }));
        results.r2Deleted = true;
      } catch (_) {}
      try {
        await r2Client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: `${folder}/${rawId}` }));
        results.r2Deleted = true;
      } catch (_) {}

      try {
        const objs = await listR2Objects(`${folder}/`);
        const matchingAssets = objs.filter(o => o.Key && o.Key.includes(rawId) && o.Key !== `${folder}/${fileName}`);
        for (const asset of matchingAssets) {
          try {
            await r2Client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: asset.Key }));
            results.mediaFilesPurged++;
          } catch (_) {}
        }
      } catch (_) {}
    }

    for (const mediaPath of referencedMediaFiles) {
      try {
        await r2Client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: mediaPath }));
        results.mediaFilesPurged++;
      } catch (_) {}
    }
  }

  // Purge local ephemeral disk configs & uploads matching rawId (Render temp storage)
  try {
    const configPath = path.join(__dirname, 'configs', `${rawId}.json`);
    if (fs.existsSync(configPath)) {
      try { fs.unlinkSync(configPath); } catch (_) {}
    }
    const uploadsDir = path.join(__dirname, 'public', 'uploads');
    if (fs.existsSync(uploadsDir)) {
      const files = fs.readdirSync(uploadsDir);
      files.filter(f => f.includes(rawId)).forEach(f => {
        try { fs.unlinkSync(path.join(uploadsDir, f)); results.mediaFilesPurged++; } catch (_) {}
      });
    }
  } catch (_) {}

  results.deleted = results.r2Deleted;
  return results;
}

if (!process.env.VERCEL && typeof setInterval !== 'undefined') {
  const purgeTimer = setInterval(purgeExpiredFreeFiles, 6 * 60 * 60 * 1000);
  if (typeof purgeTimer.unref === 'function') purgeTimer.unref();
}

module.exports = {
  uploadMedia,
  purgeExpiredFreeFiles,
  getStorageStats,
  listR2Websites,
  listR2FilesDetailed,
  // Backward-compatible aliases for admin routes
  getSupabaseStats: getStorageStats,
  listSupabaseWebsites: listR2Websites,
  listSupabaseFilesDetailed: listR2FilesDetailed,
  readWebsiteConfig,
  readMediaObject,
  extractR2MediaTarget,
  deleteWebsiteConfig,
  r2Client
};
