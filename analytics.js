/**
 * Analytics & Asset Orchestration Engine for Wishing Portal (Greeter)
 * Backed solely by Cloudflare D1 (SQL metadata/counters) and Cloudflare R2 (storage).
 */

const fs = require('fs');
const path = require('path');

let geoip = null;
try {
  geoip = require('geoip-lite');
} catch (e) {
  console.warn('[Analytics] geoip-lite not available');
}

const d1 = require('./d1');
const storage = require('./storage');

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getClientIP(req) {
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (forwarded) {
    return String(forwarded).split(',')[0].trim();
  }
  return req?.connection?.remoteAddress || req?.socket?.remoteAddress || req?.ip || 'unknown';
}

function getGeoFromIP(ip) {
  const cleanIP = String(ip || 'unknown').replace('::ffff:', '').replace('::1', '127.0.0.1');
  if (cleanIP === '127.0.0.1' || cleanIP === 'localhost' || cleanIP === 'unknown') {
    return { country: 'Local', region: 'Development', city: 'Localhost' };
  }
  const geo = (geoip && typeof geoip.lookup === 'function') ? geoip.lookup(cleanIP) : null;
  if (geo) {
    return {
      country: geo.country || 'Unknown',
      region: geo.region || 'Unknown',
      city: geo.city || 'Unknown'
    };
  }
  return { country: 'Unknown', region: 'Unknown', city: 'Unknown' };
}

function _hashIP(ip) {
  let hash = 0;
  const str = String(ip || '') + '_greeter_salt';
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return 'ip_' + Math.abs(hash).toString(36);
}

// ─── Analytics Data Store ────────────────────────────────────────────────────

class AnalyticsStore {
  _normalizeFeature(raw) {
    const s = (raw || 'Unknown').toString().trim();
    const display = s;
    let key = s.toLowerCase();
    key = key.replace(/\s+/g, ' ');
    key = key.replace(/[^a-z0-9 \-_/]/g, '');
    key = key.replace(/\s+/g, '_');
    return { key, display };
  }

  // ── Persistent Global Counter Tracking (Cloudflare D1) ──
  async incrementPersistentCounter(type) {
    try {
      if (type === 'website_created') {
        await Promise.all([
          d1.incrementGlobalCounter('total_websites_created', 1),
          d1.incrementGlobalCounter('today_websites_created', 1)
        ]);
      } else if (type === 'page_views') {
        await Promise.all([
          d1.incrementGlobalCounter('total_page_views', 1),
          d1.incrementGlobalCounter('today_page_views', 1)
        ]);
      } else if (type === 'website_views') {
        await d1.incrementGlobalCounter('total_website_views', 1);
      }
    } catch (_) {}
  }

  // ── Lightweight Event & View Counters ──
  async trackPageView(req, page) {
    this.incrementPersistentCounter('page_views').catch(() => {});
    const ip = getClientIP(req);
    return { visitorId: _hashIP(ip), type: 'pageview', page };
  }

  async trackEvent(req, eventData) {
    let parsed = eventData;
    if (typeof parsed === 'string') {
      try { parsed = JSON.parse(parsed); } catch (_) { parsed = {}; }
    }
    if (!parsed || typeof parsed !== 'object') parsed = {};
    const ip = getClientIP(req);
    const websiteId = parsed.websiteId || parsed.details?.websiteId || null;
    return {
      visitorId: _hashIP(ip),
      type: parsed.type || 'event',
      page: parsed.page || '',
      websiteId
    };
  }

  // ── Website Registry ──
  async registerWebsite(req, websiteData) {
    try {
      const ip = getClientIP(req);
      const geo = getGeoFromIP(ip);
      const payload = {
        ...websiteData,
        creatorGeo: websiteData.creatorGeo || geo
      };
      await d1.saveRecord(websiteData.id, payload, !!websiteData.isPremium).catch(() => {});
      return { id: websiteData.id, isPremium: !!websiteData.isPremium, creatorGeo: payload.creatorGeo };
    } catch (err) {
      console.error('[Analytics] Error registering website:', err.message);
      return null;
    }
  }

  // ── Track Website View ──
  async trackWebsiteView(req, websiteId) {
    this.incrementPersistentCounter('website_views').catch(() => {});
    try {
      if (websiteId) {
        await d1.incrementView(websiteId).catch(() => {});
      }
      return { websiteId };
    } catch (err) {
      console.error('[Analytics] Error tracking website view:', err.message);
      return null;
    }
  }

  // ── Dashboard Data (Cloudflare D1 + R2) ──
  async getDashboardData(days = 7) {
    try {
      const [d1Data, d1Websites, r2Websites, allPaymentRecords, customSlugs, counters] = await Promise.all([
        d1.getDashboardAnalytics(days).catch(() => null),
        d1.getAllWebsites().catch(() => []),
        storage.listR2Websites().catch(() => []),
        d1.getAllPayments(1000).catch(() => []),
        d1.getAllCustomSlugs().catch(() => []),
        d1.getGlobalCounters().catch(() => ({}))
      ]);

      const combinedMap = new Map();
      d1Websites.forEach(w => combinedMap.set(w.id, w));
      r2Websites.forEach(rw => {
        if (!combinedMap.has(rw.id)) {
          combinedMap.set(rw.id, {
            ...rw,
            recipientName: 'Special Recipient',
            eventType: 'birthday',
            templateName: 'birthday1',
            views: 0,
            uniqueViewers: []
          });
        }
      });

      const paymentMap = new Map();
      allPaymentRecords.forEach(p => {
        if (!p.websiteId) return;
        const existing = paymentMap.get(p.websiteId);
        if (!existing || p.status === 'PAID' || p.status === 'COMPLETED') {
          paymentMap.set(p.websiteId, p);
        }
      });

      const slugMap = new Map();
      customSlugs.forEach(s => {
        if (s.websiteId && !slugMap.has(s.websiteId)) {
          slugMap.set(s.websiteId, s.slug);
        }
      });

      const websites = Array.from(combinedMap.values()).map(w => {
        const payment = paymentMap.get(w.id);
        const slug = slugMap.get(w.id) || w.slug;
        const hasPaid = !!(payment && (payment.status === 'PAID' || payment.status === 'COMPLETED'));
        const isPremium = !!(w.isPremium || hasPaid || slug);
        const isPendingPayment = !isPremium && (
          (payment && (payment.status === 'PENDING' || payment.status === 'pending_payment')) ||
          w.paymentStatus === 'pending_payment'
        );

        let plan = payment?.plan || w.plan || w.metadata?.plan || w.metadata?.config?.plan || null;
        let planName = payment?.planName || null;
        let planDays = payment?.planDays || null;
        const amount = payment?.amount ?? null;
        const currency = payment?.currency || 'INR';

        if (plan) {
          const p = String(plan).toLowerCase();
          if (p === 'starter') {
            plan = 'starter';
            planName = planName || 'Starter (14 Days)';
            planDays = planDays || 14;
          } else if (p === 'pro') {
            plan = 'pro';
            planName = planName || 'Pro (30 Days)';
            planDays = planDays || 30;
          } else if (p === 'pro_plus' || p === 'proplus') {
            plan = 'pro_plus';
            planName = planName || 'Pro+ (100 Days)';
            planDays = planDays || 100;
          } else if (p === 'forever' || p === 'infinity') {
            plan = 'forever';
            planName = planName || 'Infinity (Lifetime)';
            planDays = planDays || 99999;
          } else if (p === 'custom_url') {
            plan = 'custom_url';
            planName = planName || 'Custom URL';
            planDays = planDays || w.planDays || (isPremium ? 30 : 14);
          }
        }

        if (isPremium && !planName) {
          if (payment) {
            const amt = Number(payment.amount);
            if (amt === 49 || amt === 0.99) {
              plan = 'starter';
              planName = 'Starter (14 Days)';
              planDays = 14;
            } else if (amt === 79 || amt === 1.99) {
              plan = 'pro';
              planName = 'Pro (30 Days)';
              planDays = 30;
            } else if (amt === 149 || amt === 3.49 || amt === 4.99) {
              plan = 'pro_plus';
              planName = 'Pro+ (100 Days)';
              planDays = 100;
            } else if (amt === 299 || amt === 6.99 || amt === 9.99) {
              plan = 'forever';
              planName = 'Forever (Lifetime)';
              planDays = 99999;
            } else {
              plan = 'custom_url';
              planName = 'Custom URL';
              planDays = w.planDays || 30;
            }
          } else if (slug) {
            plan = 'custom_url';
            planName = 'Custom URL';
            planDays = w.planDays || 30;
          } else {
            plan = 'premium';
            planName = '👑 Premium';
            planDays = w.planDays || 30;
          }
        }

        const defaultPlan = isPremium ? (slug ? 'custom_url' : 'premium') : 'free';
        const defaultPlanName = isPremium ? (slug ? 'Custom URL' : '👑 Premium') : (isPendingPayment ? 'Payment Pending' : 'Free');

        const m = w.metadata || {};
        const c = m.config || {};

        let recipientName = w.recipientName;
        if (!recipientName || recipientName === 'Unknown' || recipientName === 'Untitled Site' || recipientName === 'Special Recipient' || recipientName.startsWith('Site #')) {
          const candidate = m.recipientName || m.userName || m.name || c.userName || c.recipientName || c.name || c.greetingName;
          if (candidate && candidate !== 'Unknown' && candidate !== 'Special Recipient' && candidate !== 'Untitled Site') {
            recipientName = candidate;
          } else {
            recipientName = `Gift Site (${w.id ? w.id.slice(0, 6) : 'Special'})`;
          }
        }

        let eventType = w.eventType;
        if (!eventType || eventType === 'unknown') {
          eventType = m.eventType || m.category || c.eventType || c.category || (w.id?.includes('anniv') ? 'anniversary' : (w.id?.includes('fest') ? 'festival' : 'birthday'));
        }

        let templateName = w.templateName;
        if (!templateName || templateName === 'default') {
          templateName = m.templateName || m.template || c.templateName || c.template || 'birthday1';
        }

        const creatorGeo = w.creatorGeo || m.creatorGeo || c.creatorGeo || { city: 'Unknown', country: 'Unknown' };

        return {
          ...w,
          recipientName,
          eventType,
          templateName,
          creatorGeo,
          isPremium,
          isPendingPayment,
          paymentStatus: isPremium ? 'paid' : (isPendingPayment ? 'pending' : 'unpaid'),
          plan: plan || defaultPlan,
          planName: planName || defaultPlanName,
          planDays: isPremium ? (planDays || 365) : 0,
          paidAmount: amount,
          currency,
          customSlug: slug || payment?.slug || null,
          paidAt: payment?.createdAt || null
        };
      });

      const topWebsites = [...websites].sort((a, b) => (Number(b.views || 0) - Number(a.views || 0))).slice(0, 20);

      if (d1Data && d1Data.overview) {
        return {
          ...d1Data,
          websites,
          topWebsites
        };
      }

      const totalWebsiteViews = websites.reduce((sum, s) => sum + Number(s.views || 0), 0);
      return {
        period: days,
        overview: {
          totalPageViews: counters.total_page_views || totalWebsiteViews,
          totalWebsitesCreated: Math.max(counters.total_websites_created || 0, websites.length),
          periodUniqueVisitors: websites.length,
          todayViews: counters.today_page_views || 0,
          todayUniqueVisitors: counters.today_page_views || 0,
          todayWebsitesCreated: counters.today_websites_created || 0,
          totalWebsiteViews: Math.max(counters.total_website_views || 0, totalWebsiteViews)
        },
        charts: {
          trendData: [],
          deviceDistribution: {},
          browserDistribution: {},
          osDistribution: {},
          eventTypeDistribution: {},
          websitesByEventType: {},
          hourlyDistribution: [],
          pageViewsByPage: {},
          refererDistribution: {},
          exitPages: {},
          geoDistribution: {},
          geoUniqueVisitors: {},
          featureStats: {},
          featureTrend: {},
          recentActivity: []
        },
        recentActivity: [],
        websites,
        topWebsites
      };
    } catch (err) {
      console.error('[Analytics] Error getting dashboard data:', err);
      return {};
    }
  }

  async migrateHistoricalTrafficData() {
    return {
      success: true,
      migrated: 0,
      errors: 0,
      total: 0,
      message: 'MongoDB removed; analytics powered by Cloudflare D1 & GA4'
    };
  }

  async getTrafficSourcesData(days = 7) {
    return {
      period: days,
      kpi: {
        totalSessions: 0,
        googleSearch: 0,
        bingSearch: 0,
        otherSearch: 0,
        organicSearch: 0,
        directTraffic: 0,
        sharedWebsites: 0,
        socialMedia: 0,
        referral: 0
      },
      charts: {
        trafficSourceDistribution: {},
        searchEngineDistribution: {},
        topKeywords: {},
        socialPlatforms: {},
        utmCampaigns: [],
        topReferrers: {},
        trafficTrend: []
      },
      recentTraffic: []
    };
  }

  trackFeatureUsage(req, data) { return this.trackEvent(req, { type: 'feature', details: data }); }
  trackExit(req, data) { return this.trackEvent(req, { type: 'exit', details: data }); }
  trackSession(req, data) { return this.trackEvent(req, { type: 'session', details: data }); }

  // ── Delete Single Website & All Related R2 + D1 Resources ──
  async deleteWebsite(websiteId, force = false) {
    try {
      const cleanId = String(websiteId).replace(/\.json$/i, '').trim();

      const [record, paymentRec, slugRec, r2Config] = await Promise.all([
        d1.getRecord(cleanId).catch(() => null),
        d1.getPaymentByWebsiteId(cleanId).catch(() => null),
        d1.getCustomSlugByWebsiteId(cleanId).catch(() => null),
        storage.readWebsiteConfig(cleanId).catch(() => null)
      ]);

      const isPremium = !!(
        (record && (record.isPremium || record.is_premium)) ||
        paymentRec ||
        slugRec ||
        (r2Config && (r2Config.isPremium || (r2Config.metadata && (r2Config.metadata.isPremium || r2Config.metadata.paymentStatus === 'paid'))))
      );

      if (isPremium && !force) {
        return {
          success: false,
          isPremium: true,
          message: `Website "${cleanId}" is a Premium / Paid website. Set force=true to override and delete.`
        };
      }

      const d1Res = await d1.deleteWebsiteRecords(cleanId).catch(e => ({ success: false, error: e.message }));
      const r2DeleteRes = await storage.deleteWebsiteConfig(cleanId);

      // Clean up local ephemeral disk configs/ & uploads/ if present
      try {
        const localPath = path.join(__dirname, 'configs', `${cleanId}.json`);
        if (fs.existsSync(localPath)) {
          fs.unlinkSync(localPath);
        }
        const uploadsDir = path.join(__dirname, 'public', 'uploads');
        if (fs.existsSync(uploadsDir)) {
          const files = fs.readdirSync(uploadsDir);
          files.filter(f => f.includes(cleanId)).forEach(f => {
            try { fs.unlinkSync(path.join(uploadsDir, f)); } catch (_) {}
          });
        }
      } catch (_) {}

      console.log(`[Analytics] Permanently deleted website ${cleanId}: d1=${!!d1Res?.success}, r2=${r2DeleteRes.r2Deleted}, mediaPurged=${r2DeleteRes.mediaFilesPurged || 0}`);

      return {
        success: true,
        websiteId: cleanId,
        isPremium,
        d1Deleted: !!d1Res?.success,
        storageDeleted: r2DeleteRes
      };
    } catch (err) {
      console.error(`[Analytics] Error deleting website ${websiteId}:`, err);
      throw err;
    }
  }

  // ── Bulk Delete Websites (With Age Filtering & Premium Protection) ──
  async bulkDeleteWebsites({ websiteIds = null, olderThanDays = null, protectPremium = true } = {}) {
    try {
      const candidateIds = new Set();

      if (Array.isArray(websiteIds) && websiteIds.length > 0) {
        websiteIds.forEach(id => {
          if (id && typeof id === 'string') candidateIds.add(id.replace(/\.json$/i, '').trim());
        });
      }

      if (olderThanDays !== null && olderThanDays !== undefined && !isNaN(olderThanDays)) {
        const daysNum = parseInt(olderThanDays, 10);
        if (daysNum >= 0) {
          const [allWebsites, r2Websites] = await Promise.all([
            d1.getAllWebsites().catch(() => []),
            storage.listR2Websites().catch(() => [])
          ]);
          const cutoffDate = new Date();
          cutoffDate.setDate(cutoffDate.getDate() - daysNum);

          allWebsites.forEach(w => {
            if (w.createdAt && new Date(w.createdAt) < cutoffDate) {
              candidateIds.add(w.id);
            }
          });
          r2Websites.forEach(w => {
            if (w.createdAt && new Date(w.createdAt) < cutoffDate) {
              candidateIds.add(w.id);
            }
          });
        }
      }

      const allCandidates = Array.from(candidateIds);
      if (allCandidates.length === 0) {
        return { success: true, deletedCount: 0, protectedCount: 0, message: 'No candidate websites matched the deletion criteria.' };
      }

      const [allPayments, allSlugs, allWebsites] = await Promise.all([
        d1.getAllPayments(1000).catch(() => []),
        d1.getAllCustomSlugs().catch(() => []),
        d1.getAllWebsites().catch(() => [])
      ]);

      const paidWebsiteIds = new Set(
        allPayments
          .filter(p => p.websiteId && (p.status === 'PAID' || p.status === 'COMPLETED'))
          .map(p => p.websiteId)
      );
      const slugWebsiteIds = new Set(allSlugs.filter(s => s.websiteId).map(s => s.websiteId));
      const premRecordIds = new Set(allWebsites.filter(w => w.isPremium).map(w => w.id));

      const toDelete = [];
      const protectedList = [];

      for (const id of allCandidates) {
        const isPremium = paidWebsiteIds.has(id) || slugWebsiteIds.has(id) || premRecordIds.has(id);
        if (isPremium && protectPremium) {
          protectedList.push(id);
        } else {
          toDelete.push(id);
        }
      }

      let totalDeletedCount = 0;
      if (toDelete.length > 0) {
        const d1Res = await d1.bulkDeleteWebsiteRecords(toDelete).catch(() => ({ deletedCount: 0 }));
        totalDeletedCount = d1Res?.deletedCount || toDelete.length;

        const chunkSize = 10;
        for (let i = 0; i < toDelete.length; i += chunkSize) {
          const chunk = toDelete.slice(i, i + chunkSize);
          await Promise.allSettled(chunk.map(id => storage.deleteWebsiteConfig(id)));
        }

        try {
          toDelete.forEach(id => {
            const localPath = path.join(__dirname, 'configs', `${id}.json`);
            if (fs.existsSync(localPath)) {
              try { fs.unlinkSync(localPath); } catch (_) {}
            }
          });
        } catch (_) {}
      }

      return {
        success: true,
        deletedCount: totalDeletedCount,
        protectedCount: protectedList.length,
        protectedIds: protectedList
      };
    } catch (err) {
      console.error('[Analytics] Error in bulk website deletion:', err);
      throw err;
    }
  }
}

module.exports = new AnalyticsStore();
