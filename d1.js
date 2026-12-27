/**
 * Cloudflare D1 Database Manager Module for Wishing Portal
 * Primary & Sole SQL Database (Cloudflare D1 Serverless SQLite)
 */

require('dotenv').config();
const crypto = require('crypto');

const CLOUDFLARE_ACCOUNT_ID = process.env.CLOUDFLARE_D1_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CF_ACCOUNT_ID || '';
const CLOUDFLARE_DATABASE_ID = process.env.CLOUDFLARE_D1_DATABASE_ID || process.env.D1_DATABASE_ID || '';
const CLOUDFLARE_API_TOKEN = process.env.CLOUDFLARE_D1_TOKEN || process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN || '';

const isD1Configured = !!(CLOUDFLARE_ACCOUNT_ID && CLOUDFLARE_DATABASE_ID && CLOUDFLARE_API_TOKEN);

if (isD1Configured) {
  console.log(`[D1] Cloudflare D1 REST client initialized (Database ID: ${CLOUDFLARE_DATABASE_ID.slice(0, 8)}...)`);
} else {
  console.warn('[D1] Cloudflare D1 credentials missing (CLOUDFLARE_D1_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID, CLOUDFLARE_D1_TOKEN)');
}

/**
 * Executes a SQL query against Cloudflare D1 via the REST API
 */
async function executeQuery(sql, params = []) {
  if (!isD1Configured) {
    return { success: false, results: [], error: 'D1 not configured' };
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/d1/database/${CLOUDFLARE_DATABASE_ID}/query`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${CLOUDFLARE_API_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        sql,
        params
      })
    });

    const data = await response.json();
    if (!data.success) {
      console.error('[D1 Query Error]', data.errors);
      return { success: false, results: [], error: data.errors?.[0]?.message || 'Query failed' };
    }

    const firstResult = data.result?.[0] || {};
    return {
      success: true,
      results: firstResult.results || [],
      meta: firstResult.meta || {}
    };
  } catch (err) {
    console.error('[D1 Network Error]', err.message);
    return { success: false, results: [], error: err.message };
  }
}

let authTablesEnsured = false;

/**
 * Adds missing columns to an existing D1/SQLite table without duplicate-column error noise
 */
async function ensureColumnsExist(tableName, columns) {
  const info = await executeQuery(`PRAGMA table_info(${tableName});`);
  if (!info.success || !Array.isArray(info.results) || info.results.length === 0) {
    return false;
  }
  const existingCols = new Set(info.results.map(r => String(r.name || '').toLowerCase()));
  for (const [colName, colType] of columns) {
    if (!existingCols.has(colName.toLowerCase())) {
      await executeQuery(`ALTER TABLE ${tableName} ADD COLUMN ${colName} ${colType};`);
    }
  }
  return true;
}

/**
 * Ensures all required Cloudflare D1 tables and columns exist (idempotent)
 */
async function ensureAuthTablesExist() {
  if (authTablesEnsured || !isD1Configured) return true;

  const coreResults = await Promise.all([
    executeQuery(`CREATE TABLE IF NOT EXISTS free_records (
      id TEXT PRIMARY KEY,
      recipient_name TEXT,
      event_type TEXT,
      template_name TEXT,
      is_premium INTEGER DEFAULT 0,
      views INTEGER DEFAULT 0,
      slug TEXT,
      owner_user_id TEXT,
      owner_email TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      metadata TEXT
    );`),
    executeQuery(`CREATE TABLE IF NOT EXISTS premium_records (
      id TEXT PRIMARY KEY,
      recipient_name TEXT,
      event_type TEXT,
      template_name TEXT,
      is_premium INTEGER DEFAULT 1,
      views INTEGER DEFAULT 0,
      slug TEXT,
      owner_user_id TEXT,
      owner_email TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      metadata TEXT
    );`),
    executeQuery(`CREATE TABLE IF NOT EXISTS custom_slugs (
      slug TEXT PRIMARY KEY,
      website_id TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );`),
    executeQuery(`CREATE TABLE IF NOT EXISTS payments (
      order_id TEXT PRIMARY KEY,
      website_id TEXT,
      user_id TEXT,
      slug TEXT,
      plan TEXT,
      plan_name TEXT,
      amount REAL,
      original_amount REAL,
      discount_amount REAL,
      offer_code TEXT,
      currency TEXT,
      status TEXT,
      payment_method TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      metadata TEXT
    );`),
    executeQuery(`CREATE TABLE IF NOT EXISTS system_counters (
      counter_key TEXT PRIMARY KEY,
      count INTEGER DEFAULT 0
    );`),
    executeQuery(`CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      website_id TEXT,
      responses TEXT,
      ip TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );`),
    executeQuery(`CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      google_sub TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      name TEXT,
      avatar_url TEXT,
      welcome_offer_expires_at TEXT,
      welcome_offer_redeemed_at TEXT,
      welcome_offer_order_id TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      last_login_at TEXT DEFAULT CURRENT_TIMESTAMP
    );`),
    executeQuery(`CREATE TABLE IF NOT EXISTS user_drafts (
      draft_key TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      draft_type TEXT NOT NULL,
      title TEXT,
      event_type TEXT,
      template_name TEXT,
      payload TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );`),
    executeQuery(`CREATE TABLE IF NOT EXISTS ig_campaign_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      is_active INTEGER DEFAULT 1,
      campaign_title TEXT DEFAULT 'Christmas Creator Giveaway',
      pinned_post_url TEXT DEFAULT 'https://instagram.com/thegreeter.in',
      max_winners INTEGER DEFAULT 50,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );`),
    executeQuery(`CREATE TABLE IF NOT EXISTS ig_giveaway_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      email TEXT NOT NULL UNIQUE,
      instagram_handle TEXT NOT NULL UNIQUE,
      story_tagged INTEGER DEFAULT 0,
      proof_note TEXT,
      status TEXT DEFAULT 'pending',
      admin_note TEXT,
      approved_at TEXT,
      approved_by TEXT,
      redeemed_website_id TEXT,
      redeemed_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );`)
  ]);

  if (!coreResults.every(r => r && r.success)) {
    return false;
  }

  await Promise.all([
    ensureColumnsExist('free_records', [['owner_user_id', 'TEXT'], ['owner_email', 'TEXT']]),
    ensureColumnsExist('premium_records', [['owner_user_id', 'TEXT'], ['owner_email', 'TEXT']]),
    ensureColumnsExist('payments', [['user_id', 'TEXT'], ['offer_code', 'TEXT'], ['original_amount', 'REAL'], ['discount_amount', 'REAL']])
  ]);

  await Promise.all([
    executeQuery(`CREATE INDEX IF NOT EXISTS idx_user_drafts_user_id ON user_drafts(user_id);`),
    executeQuery(`CREATE INDEX IF NOT EXISTS idx_payments_website_id ON payments(website_id);`),
    executeQuery(`CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);`),
    executeQuery(`CREATE INDEX IF NOT EXISTS idx_custom_slugs_website_id ON custom_slugs(website_id);`),
    executeQuery(`CREATE UNIQUE INDEX IF NOT EXISTS idx_ig_entries_user_id ON ig_giveaway_entries(user_id) WHERE user_id IS NOT NULL;`),
    executeQuery(`CREATE INDEX IF NOT EXISTS idx_ig_entries_status ON ig_giveaway_entries(status, created_at DESC);`),
    executeQuery(`INSERT OR IGNORE INTO ig_campaign_settings (id) VALUES (1);`)
  ]);

  authTablesEnsured = true;
  return true;
}

/**
 * Saves a website record to D1
 * Free users -> free_records
 * Premium users -> premium_records
 */
async function saveRecord(websiteId, metadata, isPremium = false) {
  await ensureAuthTablesExist();
  const tableName = isPremium ? 'premium_records' : 'free_records';
  
  let createdAtDate = null;
  if (metadata?.createdAt) {
    const d = new Date(metadata.createdAt);
    if (!isNaN(d.getTime())) createdAtDate = d.toISOString();
  }
  if (!createdAtDate && typeof websiteId === 'string') {
    const match = websiteId.match(/^(\d{13})/);
    if (match) {
      const d = new Date(parseInt(match[1], 10));
      if (!isNaN(d.getTime())) createdAtDate = d.toISOString();
    }
  }
  if (!createdAtDate) createdAtDate = new Date().toISOString();

  const recipient = metadata?.recipientName || metadata?.name || 'Special Recipient';
  const eventType = metadata?.eventType || metadata?.category || 'birthday';
  const templateName = metadata?.templateName || metadata?.template || 'birthday1';
  const ownerUserId = metadata?.ownerUserId || null;
  const ownerEmail = metadata?.ownerEmail ? String(metadata.ownerEmail).toLowerCase().trim() : null;
  const jsonMeta = typeof metadata === 'object' ? JSON.stringify(metadata || {}) : String(metadata || '{}');

  const sql = `
    INSERT INTO ${tableName} (id, recipient_name, event_type, template_name, is_premium, owner_user_id, owner_email, created_at, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET
      recipient_name = excluded.recipient_name,
      event_type = excluded.event_type,
      template_name = excluded.template_name,
      is_premium = excluded.is_premium,
      owner_user_id = COALESCE(excluded.owner_user_id, ${tableName}.owner_user_id),
      owner_email = COALESCE(excluded.owner_email, ${tableName}.owner_email),
      metadata = excluded.metadata;
  `;

  const res = await executeQuery(sql, [websiteId, recipient, eventType, templateName, isPremium ? 1 : 0, ownerUserId, ownerEmail, createdAtDate, jsonMeta]);
  
  // If upgrading to premium, purge from free_records
  if (isPremium) {
    await executeQuery(`DELETE FROM free_records WHERE id = ?`, [websiteId]);
  }

  return res.success;
}

/**
 * Retrieves a website record from D1
 */
async function getRecord(websiteId) {
  await ensureAuthTablesExist();
  for (const tableName of ['premium_records', 'free_records']) {
    const res = await executeQuery(`SELECT * FROM ${tableName} WHERE id = ? LIMIT 1`, [websiteId]);
    if (res.success && res.results.length > 0) {
      const row = res.results[0];
      let meta = row.metadata;
      if (typeof meta === 'string') {
        try { meta = JSON.parse(meta); } catch (_) {}
      }
      return {
        id: row.id,
        recipientName: row.recipient_name,
        eventType: row.event_type,
        templateName: row.template_name,
        isPremium: Boolean(row.is_premium),
        ownerUserId: row.owner_user_id || meta?.ownerUserId || null,
        ownerEmail: row.owner_email || meta?.ownerEmail || null,
        views: row.views || 0,
        slug: row.slug,
        createdAt: row.created_at,
        metadata: meta
      };
    }
  }
  return null;
}

/**
 * Increments view count for a website in D1
 */
async function incrementView(websiteId) {
  await ensureAuthTablesExist();
  for (const tableName of ['premium_records', 'free_records']) {
    const res = await executeQuery(`UPDATE ${tableName} SET views = views + 1 WHERE id = ?`, [websiteId]);
    if (res.success && res.meta?.changes > 0) {
      return true;
    }
  }
  return false;
}

/**
 * Custom Slug Management
 */
async function saveCustomSlug(slug, websiteId) {
  await ensureAuthTablesExist();
  const sanitized = slug.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
  const sql = `
    INSERT INTO custom_slugs (slug, website_id, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT (slug) DO UPDATE SET website_id = excluded.website_id;
  `;
  const res = await executeQuery(sql, [sanitized, websiteId]);

  // Update slug reference in record tables
  await executeQuery(`UPDATE premium_records SET slug = ? WHERE id = ?`, [sanitized, websiteId]);
  await executeQuery(`UPDATE free_records SET slug = ? WHERE id = ?`, [sanitized, websiteId]);

  return res.success;
}

async function getCustomSlug(slug) {
  await ensureAuthTablesExist();
  const sanitized = slug.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
  const res = await executeQuery(`SELECT * FROM custom_slugs WHERE slug = ? LIMIT 1`, [sanitized]);
  if (res.success && res.results.length > 0) {
    return {
      slug: res.results[0].slug,
      websiteId: res.results[0].website_id,
      createdAt: res.results[0].created_at
    };
  }
  return null;
}

async function getCustomSlugByWebsiteId(websiteId) {
  await ensureAuthTablesExist();
  const res = await executeQuery(`SELECT * FROM custom_slugs WHERE website_id = ? LIMIT 1`, [websiteId]);
  if (res.success && res.results.length > 0) {
    return {
      slug: res.results[0].slug,
      websiteId: res.results[0].website_id,
      createdAt: res.results[0].created_at
    };
  }
  return null;
}

async function getAllCustomSlugs() {
  await ensureAuthTablesExist();
  const res = await executeQuery(`SELECT * FROM custom_slugs`);
  return (res.results || []).map(row => ({
    slug: row.slug,
    websiteId: row.website_id || row.websiteId,
    createdAt: row.created_at || row.createdAt
  }));
}

/**
 * Payments Logging
 */
async function savePayment(paymentData) {
  await ensureAuthTablesExist();
  const sql = `
    INSERT INTO payments (order_id, website_id, user_id, slug, plan, plan_name, amount, original_amount, discount_amount, offer_code, currency, status, payment_method, created_at, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
    ON CONFLICT (order_id) DO UPDATE SET
      status = excluded.status,
      website_id = COALESCE(NULLIF(excluded.website_id, ''), payments.website_id),
      user_id = COALESCE(NULLIF(excluded.user_id, ''), payments.user_id),
      slug = COALESCE(NULLIF(excluded.slug, ''), payments.slug),
      offer_code = COALESCE(NULLIF(excluded.offer_code, ''), payments.offer_code),
      original_amount = COALESCE(excluded.original_amount, payments.original_amount),
      discount_amount = COALESCE(excluded.discount_amount, payments.discount_amount),
      payment_method = COALESCE(NULLIF(excluded.payment_method, ''), payments.payment_method),
      metadata = excluded.metadata;
  `;

  const orderId = paymentData.orderId || `order_${Date.now()}`;
  const metaStr = typeof paymentData === 'object' ? JSON.stringify(paymentData || {}) : String(paymentData || '{}');

  const res = await executeQuery(sql, [
    orderId,
    paymentData.websiteId || '',
    paymentData.userId || '',
    paymentData.slug || '',
    paymentData.plan || 'starter',
    paymentData.planName || 'Starter Plan',
    paymentData.amount ?? 0,
    paymentData.originalAmount ?? null,
    paymentData.discountAmount ?? null,
    paymentData.offerCode || '',
    paymentData.currency || 'INR',
    paymentData.status || 'PAID',
    paymentData.paymentMethod || 'cashfree',
    metaStr
  ]);

  // Upgrade website to premium if paid
  if (paymentData.websiteId && paymentData.status === 'PAID') {
    const record = await getRecord(paymentData.websiteId);
    if (record) {
      await saveRecord(paymentData.websiteId, record.metadata, true);
    }
  }

  return res.success;
}

function formatPaymentRow(row) {
  if (!row) return null;
  let meta = row.metadata;
  if (typeof meta === 'string') {
    try { meta = JSON.parse(meta); } catch (_) {}
  }
  return {
    orderId: row.order_id || row.orderId,
    websiteId: row.website_id || row.websiteId,
    userId: row.user_id || meta?.userId || null,
    slug: row.slug,
    plan: row.plan,
    planName: row.plan_name || row.planName,
    planDays: meta?.planDays || null,
    amount: row.amount,
    originalAmount: row.original_amount ?? meta?.originalAmount ?? null,
    discountAmount: row.discount_amount ?? meta?.discountAmount ?? null,
    offerCode: row.offer_code || meta?.offerCode || null,
    currency: row.currency,
    status: row.status,
    paymentMethod: row.payment_method || row.paymentMethod,
    createdAt: row.created_at || row.createdAt,
    metadata: meta
  };
}

async function getPaymentByWebsiteId(websiteId) {
  await ensureAuthTablesExist();
  const res = await executeQuery(
    `SELECT * FROM payments WHERE website_id = ? AND status IN ('PAID', 'COMPLETED') ORDER BY created_at DESC LIMIT 1`,
    [websiteId]
  );
  if (res.success && res.results.length > 0) {
    return formatPaymentRow(res.results[0]);
  }
  return null;
}

async function getPaymentByOrderId(orderId) {
  await ensureAuthTablesExist();
  const res = await executeQuery(`SELECT * FROM payments WHERE order_id = ? LIMIT 1`, [orderId]);
  if (res.success && res.results.length > 0) {
    return formatPaymentRow(res.results[0]);
  }
  // Support lookup by PayPal order ID stored inside metadata JSON
  if (orderId && String(orderId).length >= 8) {
    const ppRes = await executeQuery(
      `SELECT * FROM payments WHERE metadata LIKE ? ORDER BY created_at DESC LIMIT 10`,
      [`%${String(orderId).replace(/[%_]/g, '')}%`]
    );
    for (const row of (ppRes.results || [])) {
      const formatted = formatPaymentRow(row);
      if (formatted?.metadata?.paypalOrderId === orderId) {
        return formatted;
      }
    }
  }
  return null;
}

async function getAllPayments(limit = 1000) {
  await ensureAuthTablesExist();
  const res = await executeQuery(`SELECT * FROM payments ORDER BY created_at DESC LIMIT ?`, [limit]);
  return (res.results || []).map(formatPaymentRow);
}

/**
 * Fetch all websites for Admin Dashboard
 */
async function getAllWebsites() {
  await ensureAuthTablesExist();
  const websites = [];
  for (const tableName of ['premium_records', 'free_records']) {
    const res = await executeQuery(`SELECT * FROM ${tableName} ORDER BY created_at DESC LIMIT 2000`);
    if (res.success && res.results) {
      res.results.forEach(row => {
        let meta = row.metadata;
        if (typeof meta === 'string') {
          try { meta = JSON.parse(meta); } catch (_) {}
        }
        websites.push({
          id: row.id,
          recipientName: row.recipient_name || meta?.recipientName || 'Special Recipient',
          eventType: row.event_type || meta?.eventType || 'birthday',
          templateName: row.template_name || meta?.templateName || 'birthday1',
          isPremium: Boolean(row.is_premium),
          views: row.views || 0,
          slug: row.slug,
          createdAt: row.created_at,
          metadata: meta
        });
      });
    }
  }
  return websites;
}

/**
 * Delete website records from all D1 tables
 */
async function deleteWebsiteRecords(websiteId) {
  if (!websiteId) return { success: false, websiteId, error: 'No websiteId provided' };
  const cleanId = String(websiteId).replace(/\.json$/i, '').trim();

  try {
    await Promise.allSettled([
      executeQuery(`DELETE FROM premium_records WHERE id = ?`, [cleanId]),
      executeQuery(`DELETE FROM free_records WHERE id = ?`, [cleanId]),
      executeQuery(`DELETE FROM custom_slugs WHERE website_id = ?`, [cleanId]),
      executeQuery(`DELETE FROM payments WHERE website_id = ?`, [cleanId])
    ]);
    return { success: true, websiteId: cleanId };
  } catch (err) {
    console.error(`[D1] deleteWebsiteRecords error for ${cleanId}:`, err.message);
    return { success: false, websiteId: cleanId, error: err.message };
  }
}

async function bulkDeleteWebsiteRecords(websiteIds = []) {
  if (!Array.isArray(websiteIds) || websiteIds.length === 0) {
    return { success: true, deletedCount: 0 };
  }
  let deletedCount = 0;
  for (const id of websiteIds) {
    const res = await deleteWebsiteRecords(id);
    if (res.success) deletedCount++;
  }
  return { success: true, deletedCount };
}

/**
 * Feedback & Global Counter Persistence in Cloudflare D1
 */
async function saveEvent() { return true; }
async function saveVisitor() { return true; }

async function saveFeedback({ websiteId, responses, ip } = {}) {
  await ensureAuthTablesExist();
  const resStr = typeof responses === 'string' ? responses : JSON.stringify(responses || {});
  const res = await executeQuery(
    `INSERT INTO feedback (website_id, responses, ip, created_at) VALUES (?, ?, ?, ?)`,
    [websiteId || '', resStr, ip || '', new Date().toISOString()]
  );
  return { success: !!res.success };
}

async function getFeedbackAnalytics(all = false) {
  await ensureAuthTablesExist();
  try {
    const limitClause = all ? '' : 'LIMIT 50';
    const [countRes, recentRes] = await Promise.all([
      executeQuery(`SELECT COUNT(*) as count FROM feedback`),
      executeQuery(`SELECT id, website_id, responses, ip, created_at FROM feedback ORDER BY created_at DESC ${limitClause}`)
    ]);

    const totalFeedback = Number(countRes.results?.[0]?.count || 0);
    const recentFeedback = (recentRes.results || []).map(r => {
      let parsed = r.responses;
      if (typeof parsed === 'string') {
        try { parsed = JSON.parse(parsed); } catch (_) { parsed = {}; }
      }
      return {
        _id: r.id,
        websiteId: r.website_id,
        responses: parsed || {},
        ip: r.ip,
        submittedAt: r.created_at
      };
    });

    const questions = ['websiteType', 'experience', 'customization', 'feature', 'attractive', 'receiver', 'performance', 'device', 'recommend'];
    const questionStats = {};
    questions.forEach(q => { questionStats[q] = {}; });

    recentFeedback.forEach(item => {
      const resp = item.responses || {};
      questions.forEach(q => {
        const val = resp[q];
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          const key = String(val);
          questionStats[q][key] = (questionStats[q][key] || 0) + 1;
        }
      });
    });

    return { totalFeedback, recentFeedback, questionStats };
  } catch (err) {
    console.warn('[D1] getFeedbackAnalytics warning:', err.message);
    return { totalFeedback: 0, recentFeedback: [], questionStats: {} };
  }
}

async function incrementGlobalCounter(key, amount = 1) {
  if (!key) return false;
  await ensureAuthTablesExist();
  const res = await executeQuery(
    `INSERT INTO system_counters (counter_key, count) VALUES (?, ?)
     ON CONFLICT (counter_key) DO UPDATE SET count = system_counters.count + excluded.count`,
    [String(key), Number(amount) || 1]
  );
  return !!res.success;
}

async function getGlobalCounters() {
  await ensureAuthTablesExist();
  const res = await executeQuery(`SELECT counter_key, count FROM system_counters`);
  const counters = {};
  (res.results || []).forEach(r => {
    if (r.counter_key) counters[r.counter_key] = Number(r.count || 0);
  });
  return counters;
}

async function getDbStats() {
  await ensureAuthTablesExist();
  try {
    const [freeRes, premRes, usersRes] = await Promise.all([
      executeQuery('SELECT COUNT(*) as count FROM free_records'),
      executeQuery('SELECT COUNT(*) as count FROM premium_records'),
      executeQuery('SELECT COUNT(*) as count FROM users')
    ]);
    const freeRecordsCount = Number(freeRes.results?.[0]?.count || 0);
    const premiumRecordsCount = Number(premRes.results?.[0]?.count || 0);
    const totalUsersCount = Number(usersRes.results?.[0]?.count || 0);
    return {
      configured: isD1Configured,
      status: isD1Configured ? 'Connected (Cloudflare D1)' : 'Not Configured',
      freeRecordsCount,
      premiumRecordsCount,
      totalRecordsCount: freeRecordsCount + premiumRecordsCount,
      totalUsersCount,
      freeTierLimit: 'Cloudflare D1 Serverless'
    };
  } catch (e) {
    return {
      configured: isD1Configured,
      status: isD1Configured ? 'Connected (Cloudflare D1)' : 'Error',
      freeRecordsCount: 0,
      premiumRecordsCount: 0,
      totalRecordsCount: 0,
      totalUsersCount: 0,
      freeTierLimit: 'Cloudflare D1 Serverless'
    };
  }
}

async function getPersonaliseClicks() {
  return { clicks: [], totalClicks: 0, uniqueClickers: 0 };
}

async function getDashboardAnalytics(days = 7) {
  await ensureAuthTablesExist();
  try {
    const [allSites, counters] = await Promise.all([
      getAllWebsites(),
      getGlobalCounters()
    ]);

    const activeWebsites = allSites.length;
    const totalViewsSum = allSites.reduce((sum, s) => sum + Number(s.views || 0), 0);

    const nowMs = Date.now();
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const cutoffMs = days > 0 ? nowMs - days * 86400000 : 0;

    let todayWebsitesCreated = 0;
    const websitesByEventType = {};
    const dailyMap = new Map();

    allSites.forEach(s => {
      const ev = String(s.eventType || 'birthday').toLowerCase();
      websitesByEventType[ev] = (websitesByEventType[ev] || 0) + 1;

      const createdStr = s.createdAt ? String(s.createdAt) : '';
      const createdMs = createdStr ? new Date(createdStr).getTime() : 0;
      const dayKey = createdMs && !isNaN(createdMs) ? new Date(createdMs).toISOString().slice(0, 10) : '';

      if (dayKey === todayPrefix) {
        todayWebsitesCreated++;
      }
      if (dayKey && (!cutoffMs || createdMs >= cutoffMs)) {
        const entry = dailyMap.get(dayKey) || { date: dayKey, websitesCreated: 0, pageViews: 0, uniqueVisitors: 0 };
        entry.websitesCreated += 1;
        entry.pageViews += Number(s.views || 0);
        dailyMap.set(dayKey, entry);
      }
    });

    const trendData = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    return {
      period: days,
      overview: {
        totalPageViews: Math.max(counters.total_page_views || 0, totalViewsSum),
        totalWebsitesCreated: Math.max(counters.total_websites_created || 0, activeWebsites),
        periodUniqueVisitors: Math.max(activeWebsites, counters.today_page_views || 0),
        todayViews: counters.today_page_views || 0,
        todayUniqueVisitors: Math.max(todayWebsitesCreated, counters.today_page_views || 0),
        todayWebsitesCreated: Math.max(todayWebsitesCreated, counters.today_websites_created || 0),
        totalWebsiteViews: Math.max(counters.total_website_views || 0, totalViewsSum)
      },
      charts: {
        trendData,
        deviceDistribution: {},
        browserDistribution: {},
        osDistribution: {},
        eventTypeDistribution: websitesByEventType,
        websitesByEventType,
        hourlyDistribution: [],
        pageViewsByPage: {},
        refererDistribution: {},
        exitPages: {},
        geoDistribution: {},
        geoUniqueVisitors: {},
        featureStats: {},
        featureTrend: {},
        recentActivity: []
      }
    };
  } catch (err) {
    console.warn('[D1] getDashboardAnalytics warning:', err.message);
    return null;
  }
}

/**
 * Purge expired free records (>36h) with strict payment and slug verification
 * Guarantees that no paid or slug-registered website is ever deleted mistakenly.
 */
async function purgeExpiredFreeRecords() {
  await ensureAuthTablesExist();
  const query = `
    DELETE FROM free_records 
    WHERE created_at < datetime('now', '-36 hours')
      AND id NOT IN (SELECT website_id FROM payments WHERE status IN ('PAID', 'COMPLETED') AND website_id IS NOT NULL AND website_id != '')
      AND id NOT IN (SELECT id FROM premium_records)
      AND id NOT IN (SELECT website_id FROM custom_slugs WHERE website_id IS NOT NULL);
  `;
  const res = await executeQuery(query);
  const deleted = res.meta?.changes || 0;
  if (deleted > 0) {
    console.log(`[D1 Cleanup] Safely purged ${deleted} expired free records (>36h). Zero paid sites affected.`);
  }
  return deleted;
}

/**
 * Purge expired premium websites after their plan validity + 6-Day Grace Period
 * - Starter: 1 Month (30 Days) validity -> deleted after 36 Days (30 + 6 grace)
 * - Pro: 3 Months (90 Days) validity -> deleted after 96 Days (90 + 6 grace)
 * - Pro+: 6 Months (180 Days) validity -> deleted after 186 Days (180 + 6 grace)
 * - Forever / Infinity / Lifetime: Permanent (Never deleted)
 */
async function purgeExpiredPremiumRecords(graceDays = 6) {
  await ensureAuthTablesExist();
  const premiumRes = await executeQuery(`SELECT * FROM premium_records`);
  const paymentsRes = await executeQuery(`SELECT * FROM payments WHERE status IN ('PAID', 'COMPLETED')`);
  
  if (!premiumRes.success || !premiumRes.results || premiumRes.results.length === 0) {
    return 0;
  }
  
  const paymentsMap = new Map();
  (paymentsRes.results || []).forEach(p => {
    if (p.website_id) paymentsMap.set(p.website_id, p);
  });
  
  let deletedCount = 0;
  const now = Date.now();
  
  for (const row of premiumRes.results) {
    let meta = row.metadata;
    if (typeof meta === 'string') {
      try { meta = JSON.parse(meta); } catch (_) {}
    }
    
    const payment = paymentsMap.get(row.id);
    const plan = (payment?.plan || row.plan || meta?.plan || '').toLowerCase().trim();
    
    // Lifetime / Forever plans are NEVER deleted
    if (plan === 'forever' || plan === 'lifetime' || plan === 'infinity' || (meta?.planDays && Number(meta.planDays) >= 9000)) {
      continue;
    }
    
    let planDays = 90; // default Pro duration (3 Months)
    if (plan === 'starter') {
      planDays = 30;
    } else if (plan === 'pro') {
      planDays = 90;
    } else if (plan === 'pro_plus' || plan === 'proplus') {
      planDays = 180;
    } else if (payment?.planDays && !isNaN(Number(payment.planDays))) {
      planDays = Number(payment.planDays);
    } else if (meta?.planDays && !isNaN(Number(meta.planDays))) {
      planDays = Number(meta.planDays);
    }
    
    // Total allowed time before deletion = Plan Validity + 6 Days Grace Period
    const totalAllowedDays = planDays + graceDays;
    const maxLifetimeMs = totalAllowedDays * 24 * 60 * 60 * 1000;
    
    // Baseline date of purchase or creation
    let baseDate = null;
    if (payment?.created_at) baseDate = new Date(payment.created_at);
    else if (meta?.paidAt) baseDate = new Date(meta.paidAt);
    else if (row.created_at) baseDate = new Date(row.created_at);
    
    if (baseDate && !isNaN(baseDate.getTime())) {
      const ageMs = now - baseDate.getTime();
      if (ageMs > maxLifetimeMs) {
        console.log(`[D1 Cleanup] Purging expired premium site "${row.id}" (Plan: ${plan}, Valid: ${planDays}d + ${graceDays}d grace = ${totalAllowedDays}d, Age: ${Math.round(ageMs / 86400000)}d)`);
        await deleteWebsiteRecords(row.id);
        deletedCount++;
      }
    }
  }
  
  return deletedCount;
}

function formatUserRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    googleSub: row.google_sub,
    email: row.email,
    name: row.name,
    avatarUrl: row.avatar_url,
    welcomeOfferExpiresAt: row.welcome_offer_expires_at,
    welcomeOfferRedeemedAt: row.welcome_offer_redeemed_at,
    welcomeOfferOrderId: row.welcome_offer_order_id,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at
  };
}

async function upsertGoogleUser({ googleSub, email, name, avatarUrl }) {
  await ensureAuthTablesExist();
  const normEmail = String(email || '').toLowerCase().trim();
  const cleanSub = String(googleSub || '').trim();
  if (!cleanSub || !normEmail) return null;

  const existingRes = await executeQuery(
    `SELECT * FROM users WHERE google_sub = ? OR LOWER(email) = ? LIMIT 1`,
    [cleanSub, normEmail]
  );

  if (existingRes.success && existingRes.results.length > 0) {
    const existing = existingRes.results[0];
    const nowIso = new Date().toISOString();
    await executeQuery(
      `UPDATE users SET google_sub = ?, email = ?, name = COALESCE(NULLIF(?, ''), name), avatar_url = COALESCE(NULLIF(?, ''), avatar_url), last_login_at = ? WHERE id = ?`,
      [cleanSub, normEmail, name || '', avatarUrl || '', nowIso, existing.id]
    );
    const updated = await getUserById(existing.id);
    return { user: updated, isNewUser: false };
  }

  const userId = 'usr_' + crypto.randomBytes(10).toString('hex');
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

  const insRes = await executeQuery(
    `INSERT INTO users (id, google_sub, email, name, avatar_url, welcome_offer_expires_at, created_at, last_login_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [userId, cleanSub, normEmail, name || normEmail.split('@')[0], avatarUrl || '', expiresIso, nowIso, nowIso]
  );

  if (!insRes.success) return null;

  const created = await getUserById(userId);
  return created ? { user: created, isNewUser: true } : null;
}

async function getUserById(userId) {
  if (!userId) return null;
  await ensureAuthTablesExist();
  const res = await executeQuery(`SELECT * FROM users WHERE id = ? LIMIT 1`, [userId]);
  return (res.success && res.results.length > 0) ? formatUserRow(res.results[0]) : null;
}

async function getUserByEmail(email) {
  if (!email) return null;
  await ensureAuthTablesExist();
  const res = await executeQuery(`SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1`, [String(email).toLowerCase().trim()]);
  return (res.success && res.results.length > 0) ? formatUserRow(res.results[0]) : null;
}

async function hasUserPaidOrders(userId) {
  if (!userId) return false;
  await ensureAuthTablesExist();
  const res = await executeQuery(
    `SELECT order_id FROM payments WHERE user_id = ? AND status IN ('PAID', 'COMPLETED') AND COALESCE(payment_method, '') != 'instagram_giveaway' LIMIT 1`,
    [userId]
  );
  return !!(res.success && res.results && res.results.length > 0);
}

async function markWelcomeOfferRedeemed(userId, orderId) {
  if (!userId) return false;
  await ensureAuthTablesExist();
  const nowIso = new Date().toISOString();
  const res = await executeQuery(
    `UPDATE users SET welcome_offer_redeemed_at = ?, welcome_offer_order_id = ? WHERE id = ? AND welcome_offer_redeemed_at IS NULL`,
    [nowIso, orderId || '', userId]
  );
  return !!(res.success && (res.meta?.changes || 0) > 0);
}

async function linkWebsiteToUser(websiteId, userId, email) {
  if (!websiteId || !userId) return false;
  await ensureAuthTablesExist();
  const normEmail = email ? String(email).toLowerCase().trim() : null;
  const rec = await getRecord(websiteId);
  if (!rec) return false;

  const updatedMeta = Object.assign({}, rec.metadata || {}, {
    ownerUserId: userId,
    ownerEmail: normEmail || rec.ownerEmail || null
  });
  const metaJson = JSON.stringify(updatedMeta);

  await Promise.allSettled([
    executeQuery(`UPDATE premium_records SET owner_user_id = ?, owner_email = COALESCE(?, owner_email), metadata = ? WHERE id = ?`, [userId, normEmail, metaJson, websiteId]),
    executeQuery(`UPDATE free_records SET owner_user_id = ?, owner_email = COALESCE(?, owner_email), metadata = ? WHERE id = ?`, [userId, normEmail, metaJson, websiteId]),
    executeQuery(`UPDATE payments SET user_id = ? WHERE website_id = ? AND (user_id IS NULL OR user_id = '')`, [userId, websiteId])
  ]);
  return true;
}

async function getWebsitesByUser(userId, email) {
  await ensureAuthTablesExist();
  const normEmail = email ? String(email).toLowerCase().trim() : '';
  const itemsMap = new Map();

  for (const tableName of ['premium_records', 'free_records']) {
    const sql = normEmail
      ? `SELECT * FROM ${tableName} WHERE owner_user_id = ? OR LOWER(owner_email) = ? ORDER BY created_at DESC LIMIT 200`
      : `SELECT * FROM ${tableName} WHERE owner_user_id = ? ORDER BY created_at DESC LIMIT 200`;
    const params = normEmail ? [userId, normEmail] : [userId];
    const res = await executeQuery(sql, params);
    if (res.success && res.results) {
      for (const row of res.results) {
        let meta = row.metadata;
        if (typeof meta === 'string') {
          try { meta = JSON.parse(meta); } catch (_) {}
        }
        const nestedMeta = (meta && typeof meta.metadata === 'object' && meta.metadata) ? meta.metadata : {};
        const rawNameCandidates = [
          row.recipient_name,
          meta?.recipientName,
          nestedMeta?.recipientName,
          meta?.config?.userData?.name,
          meta?.userData?.name
        ];
        const resolvedName = rawNameCandidates.find(n => typeof n === 'string' && n.trim() && n.trim() !== 'Special Recipient') || 'Special Recipient';
        itemsMap.set(row.id, {
          id: row.id,
          recipientName: resolvedName.trim(),
          eventType: row.event_type || meta?.eventType || nestedMeta?.eventType || meta?.config?.userData?.event || 'birthday',
          templateName: row.template_name || meta?.templateName || nestedMeta?.templateName || 'birthday1',
          isPremium: Boolean(row.is_premium),
          isPendingPayment: (meta?.paymentStatus === 'pending_payment' || nestedMeta?.paymentStatus === 'pending_payment'),
          views: Number(row.views || 0),
          slug: row.slug || meta?.slug || nestedMeta?.slug || null,
          plan: meta?.plan || nestedMeta?.plan || (row.is_premium ? 'pro' : null),
          planName: meta?.planName || nestedMeta?.planName || null,
          planDays: meta?.planDays || nestedMeta?.planDays || null,
          paidAt: meta?.paidAt || nestedMeta?.paidAt || null,
          hasEditPin: Boolean(meta?.hasEditPin || nestedMeta?.hasEditPin || meta?.editPinHash || nestedMeta?.editPinHash),
          createdAt: row.created_at || meta?.createdAt || nestedMeta?.createdAt || null
        });
      }
    }
  }

  // Enrich with custom_slugs & payments
  const [slugsRes, payRes] = await Promise.all([
    executeQuery(`SELECT slug, website_id FROM custom_slugs`),
    executeQuery(`SELECT * FROM payments WHERE user_id = ? AND status IN ('PAID', 'COMPLETED') ORDER BY created_at DESC`, [userId])
  ]);

  const slugBySite = new Map();
  (slugsRes.results || []).forEach(s => { if (s.website_id) slugBySite.set(s.website_id, s.slug); });

  const payBySite = new Map();
  const payBySlug = new Map();
  const isBetterPayment = (candidate, existing) => {
    if (!existing) return true;
    const score = (x) => {
      const p = String(x.plan || '').toLowerCase();
      const pn = String(x.planName || '').toLowerCase();
      const isLife = ['forever', 'infinity', 'lifetime'].includes(p) || ['forever', 'infinity', 'lifetime'].includes(pn) || Number(x.planDays || 0) >= 9000;
      const isReal = Number(x.amount || 0) > 0;
      return (isLife ? 100000 : Number(x.planDays || 0)) + (isReal ? 50000 : 0);
    };
    return score(candidate) > score(existing);
  };
  (payRes.results || []).forEach(p => {
    const fp = formatPaymentRow(p);
    if (!fp) return;
    if (fp.websiteId && isBetterPayment(fp, payBySite.get(fp.websiteId))) {
      payBySite.set(fp.websiteId, fp);
    }
    if (fp.slug && isBetterPayment(fp, payBySlug.get(fp.slug))) {
      payBySlug.set(fp.slug, fp);
    }
  });

  // Include any paid website from payments even if owner_user_id wasn't on record
  for (const [siteId, fp] of payBySite.entries()) {
    if (!itemsMap.has(siteId)) {
      const rec = await getRecord(siteId);
      if (rec) {
        const rMeta = rec.metadata || {};
        const rNested = (rMeta && typeof rMeta.metadata === 'object' && rMeta.metadata) ? rMeta.metadata : {};
        const recName = [rec.recipientName, rMeta?.recipientName, rNested?.recipientName, rMeta?.config?.userData?.name, rMeta?.userData?.name]
          .find(n => typeof n === 'string' && n.trim() && n.trim() !== 'Special Recipient') || 'Special Recipient';
        itemsMap.set(siteId, {
          id: rec.id,
          recipientName: recName.trim(),
          eventType: rec.eventType || 'birthday',
          templateName: rec.templateName || 'birthday1',
          isPremium: rec.isPremium || true,
          views: Number(rec.views || 0),
          slug: rec.slug || fp.slug || null,
          plan: fp.plan || 'pro',
          planName: fp.planName || null,
          planDays: fp.planDays || null,
          paidAt: fp.createdAt || null,
          hasEditPin: Boolean(rMeta?.hasEditPin || rNested?.hasEditPin || rMeta?.editPinHash || rNested?.editPinHash),
          createdAt: rec.createdAt
        });
      }
    }
  }

  return Array.from(itemsMap.values()).map(item => {
    const resolvedSlug = item.slug || slugBySite.get(item.id) || null;
    const p = payBySite.get(item.id) || (resolvedSlug ? payBySlug.get(resolvedSlug) : null);
    return {
      ...item,
      slug: resolvedSlug,
      plan: p?.plan || item.plan || (item.isPremium ? 'pro' : null),
      planName: p?.planName || item.planName || null,
      planDays: p?.planDays || item.planDays || null,
      paidAt: p?.createdAt || item.paidAt || null
    };
  }).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

async function getPaymentsByUser(userId) {
  await ensureAuthTablesExist();
  const res = await executeQuery(
    `SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
    [userId]
  );
  return (res.results || []).map(formatPaymentRow);
}

async function saveUserDraft({ userId, draftType, draftKey, title, eventType, templateName, payload }) {
  if (!userId || !draftKey) return null;
  await ensureAuthTablesExist();
  const nowIso = new Date().toISOString();
  const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload || {});
  await executeQuery(
    `INSERT INTO user_drafts (draft_key, user_id, draft_type, title, event_type, template_name, payload, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (draft_key) DO UPDATE SET
       title = excluded.title,
       event_type = excluded.event_type,
       template_name = excluded.template_name,
       payload = excluded.payload,
       updated_at = excluded.updated_at
     WHERE user_drafts.user_id = excluded.user_id;`,
    [draftKey, userId, draftType || 'create', title || 'Untitled Surprise', eventType || 'birthday', templateName || '', payloadStr, nowIso]
  );
  return { draftKey, userId, draftType, title, eventType, templateName, updatedAt: nowIso };
}

async function getUserDrafts(userId) {
  if (!userId) return [];
  await ensureAuthTablesExist();
  const res = await executeQuery(
    `SELECT * FROM user_drafts WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20`,
    [userId]
  );
  return (res.results || []).map(row => {
    let parsed = row.payload;
    if (typeof parsed === 'string') {
      try { parsed = JSON.parse(parsed); } catch (_) {}
    }
    return {
      draftKey: row.draft_key,
      userId: row.user_id,
      draftType: row.draft_type,
      title: row.title,
      eventType: row.event_type,
      templateName: row.template_name,
      payload: parsed,
      updatedAt: row.updated_at
    };
  });
}

async function deleteUserDraft(userId, draftKey) {
  if (!userId || !draftKey) return false;
  await ensureAuthTablesExist();
  const res = await executeQuery(`DELETE FROM user_drafts WHERE draft_key = ? AND user_id = ?`, [draftKey, userId]);
  return !!(res.success && (res.meta?.changes || 0) > 0);
}

async function getAccountAdminStats() {
  await ensureAuthTablesExist();
  const [totalRes, redeemedRes, activeRes] = await Promise.all([
    executeQuery(`SELECT COUNT(*) as count FROM users`),
    executeQuery(`SELECT COUNT(*) as count FROM users WHERE welcome_offer_redeemed_at IS NOT NULL`),
    executeQuery(`SELECT COUNT(*) as count FROM users WHERE welcome_offer_redeemed_at IS NULL AND welcome_offer_expires_at > ?`, [new Date().toISOString()])
  ]);
  return {
    totalUsers: totalRes.results?.[0]?.count || 0,
    redeemedWelcomeOffers: redeemedRes.results?.[0]?.count || 0,
    activeWelcomeOffers: activeRes.results?.[0]?.count || 0
  };
}

async function deleteAllUserDrafts(userId) {
  if (!userId || !isD1Configured) return false;
  await ensureAuthTablesExist();
  const res = await executeQuery(`DELETE FROM user_drafts WHERE user_id = ?`, [userId]);
  return Boolean(res.success);
}

async function deleteUserAccount(userId) {
  if (!userId || !isD1Configured) return false;
  await ensureAuthTablesExist();
  await Promise.allSettled([
    executeQuery(`DELETE FROM user_drafts WHERE user_id = ?`, [userId]),
    executeQuery(`DELETE FROM payments WHERE user_id = ?`, [userId]),
    executeQuery(`DELETE FROM users WHERE id = ?`, [userId])
  ]);
  return true;
}

async function incrementWebsiteView(websiteId) {
  if (!websiteId || !isD1Configured) return false;
  const cleanId = String(websiteId).replace(/[^a-z0-9]/gi, '').trim();
  if (!cleanId) return false;
  try {
    await Promise.allSettled([
      executeQuery(`UPDATE premium_records SET views = COALESCE(views, 0) + 1 WHERE id = ?`, [cleanId]),
      executeQuery(`UPDATE free_records SET views = COALESCE(views, 0) + 1 WHERE id = ?`, [cleanId])
    ]);
    return true;
  } catch (_) {
    return false;
  }
}

function normalizeIgHandle(raw) {
  return String(raw || '').trim().replace(/^@+/, '').toLowerCase();
}

function formatIgEntryRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id || null,
    email: row.email || '',
    instagramHandle: row.instagram_handle || '',
    storyTagged: Boolean(row.story_tagged),
    proofNote: row.proof_note || '',
    status: row.status || 'pending',
    adminNote: row.admin_note || '',
    approvedAt: row.approved_at || null,
    approvedBy: row.approved_by || null,
    redeemedWebsiteId: row.redeemed_website_id || null,
    redeemedAt: row.redeemed_at || null,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null
  };
}

async function getIgCampaignStatus() {
  if (!isD1Configured) {
    return {
      active: true,
      campaignTitle: 'Christmas Creator Giveaway',
      pinnedPostUrl: 'https://instagram.com/thegreeter.in',
      maxWinners: 50,
      awardedCount: 0,
      pendingCount: 0,
      approvedCount: 0,
      redeemedCount: 0,
      rejectedCount: 0,
      totalEntries: 0,
      remainingSpots: 50
    };
  }
  await ensureAuthTablesExist();
  const [settingsRes, countsRes] = await Promise.all([
    executeQuery(`SELECT * FROM ig_campaign_settings WHERE id = 1 LIMIT 1`),
    executeQuery(`
      SELECT
        COUNT(*) as total_entries,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_count,
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved_count,
        SUM(CASE WHEN status = 'redeemed' THEN 1 ELSE 0 END) as redeemed_count,
        SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_count
      FROM ig_giveaway_entries
    `)
  ]);
  const s = settingsRes.results?.[0] || {};
  const c = countsRes.results?.[0] || {};
  const maxWinners = Math.max(1, Number(s.max_winners ?? 50));
  const pendingCount = Number(c.pending_count || 0);
  const approvedCount = Number(c.approved_count || 0);
  const redeemedCount = Number(c.redeemed_count || 0);
  const rejectedCount = Number(c.rejected_count || 0);
  const totalEntries = Number(c.total_entries || 0);
  const awardedCount = approvedCount + redeemedCount;
  const remainingSpots = Math.max(0, maxWinners - awardedCount);
  return {
    active: Boolean(s.is_active === undefined ? 1 : s.is_active),
    campaignTitle: s.campaign_title || 'Christmas Creator Giveaway',
    pinnedPostUrl: s.pinned_post_url || 'https://instagram.com/thegreeter.in',
    maxWinners,
    awardedCount,
    pendingCount,
    approvedCount,
    redeemedCount,
    rejectedCount,
    totalEntries,
    remainingSpots
  };
}

async function updateIgCampaignSettings({ isActive, maxWinners, pinnedPostUrl, campaignTitle }) {
  await ensureAuthTablesExist();
  const current = await getIgCampaignStatus();
  const nextActive = typeof isActive === 'boolean' ? (isActive ? 1 : 0) : (current.active ? 1 : 0);
  const nextMax = Number.isFinite(Number(maxWinners)) ? Math.max(1, Math.min(5000, Math.floor(Number(maxWinners)))) : current.maxWinners;
  const nextUrl = String(pinnedPostUrl || current.pinnedPostUrl || 'https://instagram.com/thegreeter.in').trim().slice(0, 300);
  const nextTitle = String(campaignTitle || current.campaignTitle || 'Christmas Creator Giveaway').trim().slice(0, 120);
  const nowIso = new Date().toISOString();
  await executeQuery(
    `INSERT INTO ig_campaign_settings (id, is_active, campaign_title, pinned_post_url, max_winners, updated_at)
     VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       is_active = excluded.is_active,
       campaign_title = excluded.campaign_title,
       pinned_post_url = excluded.pinned_post_url,
       max_winners = excluded.max_winners,
       updated_at = excluded.updated_at`,
    [nextActive, nextTitle, nextUrl, nextMax, nowIso]
  );
  return await getIgCampaignStatus();
}

async function getIgGiveawayEntryForUser(userId, email) {
  if (!isD1Configured || (!userId && !email)) return null;
  await ensureAuthTablesExist();
  const normEmail = String(email || '').toLowerCase().trim();
  const res = await executeQuery(
    `SELECT * FROM ig_giveaway_entries WHERE (? != '' AND user_id = ?) OR (? != '' AND LOWER(email) = ?) LIMIT 1`,
    [String(userId || ''), String(userId || ''), normEmail, normEmail]
  );
  const row = res.results?.[0] || null;
  if (!row) return null;
  if (userId && !row.user_id) {
    await executeQuery(`UPDATE ig_giveaway_entries SET user_id = ?, updated_at = ? WHERE id = ? AND user_id IS NULL`, [userId, new Date().toISOString(), row.id]);
    row.user_id = userId;
  }
  return formatIgEntryRow(row);
}

async function submitIgGiveawayEntry({ userId, email, instagramHandle, storyTagged = false, proofNote = '' }) {
  await ensureAuthTablesExist();
  const normEmail = String(email || '').toLowerCase().trim();
  const normHandle = normalizeIgHandle(instagramHandle);
  if (!userId || !normEmail || !normHandle) {
    return { ok: false, statusCode: 400, error: 'Google sign-in and Instagram handle are required.' };
  }

  const stats = await getIgCampaignStatus();
  if (!stats.active) {
    return { ok: false, statusCode: 400, error: 'This Instagram giveaway wave is currently paused.' };
  }
  if (stats.remainingSpots <= 0) {
    return { ok: false, statusCode: 400, error: 'All giveaway passes for this round have been claimed.' };
  }

  const existingUser = await getIgGiveawayEntryForUser(userId, normEmail);
  if (existingUser) {
    return { ok: false, statusCode: 409, error: 'Your Google account already has a giveaway entry.', entry: existingUser };
  }

  const dupHandle = await executeQuery(`SELECT id FROM ig_giveaway_entries WHERE LOWER(instagram_handle) = ? LIMIT 1`, [normHandle]);
  if (dupHandle.results && dupHandle.results.length > 0) {
    return { ok: false, statusCode: 409, error: `Instagram handle @${normHandle} has already been entered.` };
  }

  const id = `IG_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const nowIso = new Date().toISOString();
  const safeNote = String(proofNote || '').trim().slice(0, 240);
  const res = await executeQuery(
    `INSERT INTO ig_giveaway_entries (id, user_id, email, instagram_handle, story_tagged, proof_note, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    [id, userId, normEmail, normHandle, storyTagged ? 1 : 0, safeNote, nowIso, nowIso]
  );
  if (!res.success) {
    return { ok: false, statusCode: 409, error: 'Duplicate Instagram handle or Google account entry.' };
  }
  const created = await getIgGiveawayEntryForUser(userId, normEmail);
  return { ok: true, entry: created, stats: await getIgCampaignStatus() };
}

async function listIgGiveawayEntries({ status = 'all', search = '', limit = 250 } = {}) {
  if (!isD1Configured) return [];
  await ensureAuthTablesExist();
  const params = [];
  const clauses = [];
  const normStatus = String(status || 'all').toLowerCase().trim();
  if (['pending', 'approved', 'redeemed', 'rejected'].includes(normStatus)) {
    clauses.push('status = ?');
    params.push(normStatus);
  }
  const q = String(search || '').trim().replace(/^@+/, '').toLowerCase();
  if (q) {
    clauses.push('(LOWER(instagram_handle) LIKE ? OR LOWER(email) LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 250));
  params.push(safeLimit);
  const res = await executeQuery(
    `SELECT * FROM ig_giveaway_entries ${whereSql} ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 WHEN 'redeemed' THEN 2 ELSE 3 END, story_tagged DESC, created_at DESC LIMIT ?`,
    params
  );
  return (res.results || []).map(formatIgEntryRow);
}

async function approveIgGiveawayEntry({ entryId, adminUser = 'admin', adminNote = '' }) {
  await ensureAuthTablesExist();
  const targetRes = await executeQuery(`SELECT * FROM ig_giveaway_entries WHERE id = ? LIMIT 1`, [entryId]);
  const row = targetRes.results?.[0];
  if (!row) return { ok: false, statusCode: 404, error: 'Giveaway entry not found.' };
  if (row.status === 'redeemed') return { ok: false, statusCode: 409, error: 'Entry has already been redeemed.' };
  if (row.status === 'approved') return { ok: true, entry: formatIgEntryRow(row), alreadyApproved: true };

  const stats = await getIgCampaignStatus();
  const nowIso = new Date().toISOString();
  const res = await executeQuery(
    `UPDATE ig_giveaway_entries
     SET status = 'approved', approved_at = ?, approved_by = ?, admin_note = COALESCE(NULLIF(?, ''), admin_note), updated_at = ?
     WHERE id = ? AND status IN ('pending', 'rejected')
       AND (SELECT COUNT(*) FROM ig_giveaway_entries WHERE status IN ('approved', 'redeemed')) < ?`,
    [nowIso, String(adminUser || 'admin'), String(adminNote || '').trim().slice(0, 200), nowIso, entryId, stats.maxWinners]
  );
  if (!res.success || (res.meta?.changes || 0) === 0) {
    return { ok: false, statusCode: 409, error: `Cannot approve: campaign cap (${stats.maxWinners}) reached or state changed.` };
  }
  const updated = await executeQuery(`SELECT * FROM ig_giveaway_entries WHERE id = ? LIMIT 1`, [entryId]);
  return { ok: true, entry: formatIgEntryRow(updated.results?.[0]), stats: await getIgCampaignStatus() };
}

async function rejectIgGiveawayEntry({ entryId, adminNote = '' }) {
  await ensureAuthTablesExist();
  const nowIso = new Date().toISOString();
  const res = await executeQuery(
    `UPDATE ig_giveaway_entries
     SET status = 'rejected', admin_note = COALESCE(NULLIF(?, ''), admin_note), updated_at = ?
     WHERE id = ? AND status IN ('pending', 'approved')`,
    [String(adminNote || '').trim().slice(0, 200), nowIso, entryId]
  );
  if (!res.success || (res.meta?.changes || 0) === 0) {
    return { ok: false, statusCode: 409, error: 'Entry cannot be rejected (missing or already redeemed).' };
  }
  const updated = await executeQuery(`SELECT * FROM ig_giveaway_entries WHERE id = ? LIMIT 1`, [entryId]);
  return { ok: true, entry: formatIgEntryRow(updated.results?.[0]), stats: await getIgCampaignStatus() };
}

async function directGrantIgGiveaway({ email, instagramHandle, storyTagged = false, adminUser = 'admin', adminNote = 'Direct Instagram DM grant' }) {
  await ensureAuthTablesExist();
  const normEmail = String(email || '').toLowerCase().trim();
  const normHandle = normalizeIgHandle(instagramHandle);
  if (!normEmail || !normEmail.includes('@') || !normHandle) {
    return { ok: false, statusCode: 400, error: 'Valid Google email and @instagram handle are required.' };
  }
  const existingUser = await getUserByEmail(normEmail);
  const existingByEmail = await executeQuery(`SELECT * FROM ig_giveaway_entries WHERE LOWER(email) = ? LIMIT 1`, [normEmail]);
  if (existingByEmail.results?.[0]) {
    return await approveIgGiveawayEntry({ entryId: existingByEmail.results[0].id, adminUser, adminNote });
  }
  const existingByHandle = await executeQuery(`SELECT * FROM ig_giveaway_entries WHERE LOWER(instagram_handle) = ? LIMIT 1`, [normHandle]);
  if (existingByHandle.results?.[0]) {
    return { ok: false, statusCode: 409, error: `@${normHandle} is already linked to another email (${existingByHandle.results[0].email}).` };
  }

  const stats = await getIgCampaignStatus();
  if (stats.remainingSpots <= 0) {
    return { ok: false, statusCode: 409, error: `Campaign cap (${stats.maxWinners}) reached.` };
  }

  const id = `IG_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const nowIso = new Date().toISOString();
  const insertRes = await executeQuery(
    `INSERT INTO ig_giveaway_entries (id, user_id, email, instagram_handle, story_tagged, proof_note, status, admin_note, approved_at, approved_by, created_at, updated_at)
     SELECT ?, ?, ?, ?, ?, 'Granted via Admin', 'approved', ?, ?, ?, ?, ?
     WHERE (SELECT COUNT(*) FROM ig_giveaway_entries WHERE status IN ('approved', 'redeemed')) < ?`,
    [id, existingUser?.id || null, normEmail, normHandle, storyTagged ? 1 : 0, String(adminNote || '').slice(0, 200), nowIso, String(adminUser || 'admin'), nowIso, nowIso, stats.maxWinners]
  );
  if (!insertRes.success || (insertRes.meta?.changes || 0) === 0) {
    return { ok: false, statusCode: 409, error: 'Failed to grant pass (cap reached or duplicate entry).' };
  }
  const rowRes = await executeQuery(`SELECT * FROM ig_giveaway_entries WHERE id = ? LIMIT 1`, [id]);
  return { ok: true, entry: formatIgEntryRow(rowRes.results?.[0]), stats: await getIgCampaignStatus() };
}

async function redeemIgGiveawayCredit({ entryId, userId, email, websiteId }) {
  await ensureAuthTablesExist();
  const nowIso = new Date().toISOString();
  const normEmail = String(email || '').toLowerCase().trim();
  const res = await executeQuery(
    `UPDATE ig_giveaway_entries
     SET user_id = ?, status = 'redeemed', redeemed_website_id = ?, redeemed_at = ?, updated_at = ?
     WHERE id = ? AND (user_id = ? OR LOWER(email) = ?) AND status = 'approved' AND redeemed_at IS NULL`,
    [userId, websiteId, nowIso, nowIso, entryId, userId, normEmail]
  );
  return Boolean(res.success && (res.meta?.changes || 0) === 1);
}

async function revertIgGiveawayRedemption(entryId) {
  if (!entryId) return false;
  await ensureAuthTablesExist();
  const nowIso = new Date().toISOString();
  const res = await executeQuery(
    `UPDATE ig_giveaway_entries
     SET status = 'approved', redeemed_website_id = NULL, redeemed_at = NULL, updated_at = ?
     WHERE id = ? AND status = 'redeemed'`,
    [nowIso, entryId]
  );
  return Boolean(res.success && (res.meta?.changes || 0) > 0);
}

module.exports = {
  isD1Configured,
  executeQuery,
  ensureAuthTablesExist,
  ensureTablesExist: ensureAuthTablesExist,
  saveRecord,
  getRecord,
  incrementView,
  saveCustomSlug,
  getCustomSlug,
  getCustomSlugByWebsiteId,
  getAllCustomSlugs,
  savePayment,
  getPaymentByWebsiteId,
  getPaymentByOrderId,
  getAllPayments,
  getAllWebsites,
  deleteWebsiteRecords,
  bulkDeleteWebsiteRecords,
  saveEvent,
  saveFeedback,
  getFeedbackAnalytics,
  saveVisitor,
  incrementGlobalCounter,
  getGlobalCounters,
  getDbStats,
  getDashboardAnalytics,
  getPersonaliseClicks,
  purgeExpiredFreeRecords,
  purgeExpiredPremiumRecords,
  upsertGoogleUser,
  getUserById,
  getUserByEmail,
  hasUserPaidOrders,
  markWelcomeOfferRedeemed,
  linkWebsiteToUser,
  getWebsitesByUser,
  incrementWebsiteView,
  getPaymentsByUser,
  saveUserDraft,
  getUserDrafts,
  deleteUserDraft,
  deleteAllUserDrafts,
  deleteUserAccount,
  getAccountAdminStats,
  normalizeIgHandle,
  getIgCampaignStatus,
  updateIgCampaignSettings,
  getIgGiveawayEntryForUser,
  submitIgGiveawayEntry,
  listIgGiveawayEntries,
  approveIgGiveawayEntry,
  rejectIgGiveawayEntry,
  directGrantIgGiveaway,
  redeemIgGiveawayCredit,
  revertIgGiveawayRedemption
};
