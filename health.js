/**
 * Server Health Monitoring Module
 * Collects and monitors system metrics (CPU, memory, disk) with an in-memory 24h ring buffer and SMTP alerts.
 */

let si = null;
try {
  si = require('systeminformation');
} catch (e) {
  console.warn('[Health] systeminformation not available');
}

let cron = null;
try {
  if (!process.env.VERCEL) {
    cron = require('node-cron');
  }
} catch (e) {}

let nodemailer = null;
try {
  nodemailer = require('nodemailer');
} catch (e) {
  nodemailer = null;
}

require('dotenv').config();

const THRESHOLDS = {
  cpu: {
    warning: parseFloat(process.env.HEALTH_CPU_WARNING) || 70,
    critical: parseFloat(process.env.HEALTH_CPU_CRITICAL) || 90
  },
  memory: {
    warning: parseFloat(process.env.HEALTH_MEMORY_WARNING) || 80,
    critical: parseFloat(process.env.HEALTH_MEMORY_CRITICAL) || 95
  },
  disk: {
    warning: parseFloat(process.env.HEALTH_DISK_WARNING) || 80,
    critical: parseFloat(process.env.HEALTH_DISK_CRITICAL) || 95
  }
};

// In-memory ring buffer storing up to 24h of 5-minute health snapshots (288 entries)
const MAX_HISTORY_ENTRIES = 288;
const historyBuffer = [];

let emailTransporter = null;

function initializeEmailTransporter() {
  try {
    if (nodemailer && process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      emailTransporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT, 10) || 587,
        secure: false,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      });
      console.log('[Health] Email transporter initialized');
    } else {
      console.log('[Health] Email configuration incomplete or nodemailer unavailable, email alerts disabled');
    }
  } catch (err) {
    console.warn('[Health] Failed to initialize email transporter:', err.message);
  }
}

initializeEmailTransporter();

const lastAlertTimes = {
  critical: null,
  warning: null
};

/**
 * Timeout wrapper for systeminformation calls in containerized Render environments.
 */
function withTimeout(promise, ms = 8000, fallback = null) {
  return Promise.race([
    promise,
    new Promise(resolve => setTimeout(() => resolve(fallback), ms))
  ]);
}

/**
 * Collect current live system metrics (CPU, RAM, Disk).
 */
async function getCurrentMetrics() {
  try {
    let cpuData = { cores: 0, model: 'Server', speed: 0 };
    let cpuLoad = { currentLoad: 0 };
    let memData = { used: 0, total: 1, free: 0 };
    let diskData = [];

    if (si) {
      [cpuData, cpuLoad, memData, diskData] = await Promise.all([
        withTimeout(si.cpu(), 8000, { cores: 0, model: 'Unknown', speed: 0 }),
        withTimeout(si.currentLoad(), 8000, { currentLoad: 0 }),
        withTimeout(si.mem(), 8000, { used: 0, total: 1, free: 0 }),
        withTimeout(si.fsSize(), 8000, [])
      ]);
    }

    const mainDisk = (diskData || []).find(d => d.mount === '/' || d.mount === 'C:') || (diskData || [])[0];

    const metrics = {
      timestamp: new Date(),
      cpuUsage: (cpuLoad && cpuLoad.currentLoad) || 0,
      cpuCores: (cpuData && cpuData.cores) || 0,
      cpuModel: (cpuData && cpuData.model) || 'Unknown',
      memoryUsage: (memData && memData.total > 0) ? ((memData.used / memData.total) * 100) : 0,
      memoryTotal: (memData && memData.total) ? (memData.total / (1024 * 1024 * 1024)) : 0,
      memoryUsed: (memData && memData.used) ? (memData.used / (1024 * 1024 * 1024)) : 0,
      memoryFree: (memData && memData.free) ? (memData.free / (1024 * 1024 * 1024)) : 0,
      diskUsage: mainDisk ? (mainDisk.use || 0) : 0,
      diskTotal: mainDisk ? (mainDisk.size / (1024 * 1024 * 1024)) : 0,
      diskUsed: mainDisk ? (mainDisk.used / (1024 * 1024 * 1024)) : 0,
      diskFree: mainDisk ? (mainDisk.available / (1024 * 1024 * 1024)) : 0,
      diskMount: mainDisk ? mainDisk.mount : '/',
      // Legacy zeroed fields kept for admin chart backward-compatibility
      mongoConnections: 0,
      mongoPoolSize: 0,
      mongoDbSize: 0,
      storageEngine: 'Cloudflare D1 + R2'
    };

    const alertCheck = checkThresholds(metrics);
    metrics.alertLevel = alertCheck.level;
    metrics.alertDetails = alertCheck.details;

    return metrics;
  } catch (error) {
    console.error('[Health] Error getting current metrics:', error);
    return null;
  }
}

/**
 * Evaluate collected metrics against warning/critical thresholds.
 */
function checkThresholds(metrics) {
  const details = {};
  let level = 'normal';

  if (metrics.cpuUsage >= THRESHOLDS.cpu.critical) {
    details.cpu = 'critical';
    level = 'critical';
  } else if (metrics.cpuUsage >= THRESHOLDS.cpu.warning) {
    details.cpu = 'warning';
    if (level !== 'critical') level = 'warning';
  }

  if (metrics.memoryUsage >= THRESHOLDS.memory.critical) {
    details.memory = 'critical';
    level = 'critical';
  } else if (metrics.memoryUsage >= THRESHOLDS.memory.warning) {
    details.memory = 'warning';
    if (level !== 'critical') level = 'warning';
  }

  if (metrics.diskUsage >= THRESHOLDS.disk.critical) {
    details.disk = 'critical';
    level = 'critical';
  } else if (metrics.diskUsage >= THRESHOLDS.disk.warning) {
    details.disk = 'warning';
    if (level !== 'critical') level = 'warning';
  }

  return { level, details };
}

/**
 * Push metrics snapshot into the in-memory ring buffer and trigger alerts if needed.
 */
async function storeMetrics(metrics) {
  try {
    if (!metrics) return;

    const entry = {
      ...metrics,
      timestamp: metrics.timestamp ? new Date(metrics.timestamp) : new Date()
    };
    historyBuffer.push(entry);
    while (historyBuffer.length > MAX_HISTORY_ENTRIES) {
      historyBuffer.shift();
    }

    if (metrics.alertLevel && metrics.alertLevel !== 'normal') {
      await sendAlertIfNeeded(metrics);
    }
  } catch (error) {
    console.error('[Health] Error storing metrics:', error);
  }
}

/**
 * Retrieve historical health snapshots from the in-memory buffer.
 */
async function getHistoricalMetrics(hours = 24) {
  try {
    const windowHours = Number(hours) > 0 ? Number(hours) : 24;
    const cutoffMs = Date.now() - windowHours * 60 * 60 * 1000;
    return historyBuffer
      .filter(m => new Date(m.timestamp).getTime() >= cutoffMs)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  } catch (error) {
    console.error('[Health] Error getting historical metrics:', error);
    return [];
  }
}

/**
 * Throttle alert emails (1h cooldown for critical, 24h for warning).
 */
async function sendAlertIfNeeded(metrics) {
  const now = new Date();
  const level = metrics.alertLevel;

  if (level === 'critical') {
    if (lastAlertTimes.critical) {
      const hoursSinceLastAlert = (now - lastAlertTimes.critical) / (1000 * 60 * 60);
      if (hoursSinceLastAlert < 1) {
        console.log('[Health] Critical alert throttled (sent within last hour)');
        return;
      }
    }
    lastAlertTimes.critical = now;
  } else if (level === 'warning') {
    if (lastAlertTimes.warning) {
      const hoursSinceLastAlert = (now - lastAlertTimes.warning) / (1000 * 60 * 60);
      if (hoursSinceLastAlert < 24) {
        console.log('[Health] Warning alert throttled (sent within last day)');
        return;
      }
    }
    lastAlertTimes.warning = now;
  }

  await sendAlertEmail(metrics);
}

/**
 * Send SMTP health alert email if configured.
 */
async function sendAlertEmail(metrics) {
  if (!emailTransporter) {
    console.log('[Health] Email not configured, skipping alert');
    return;
  }

  const alertEmail = process.env.ALERT_EMAIL;
  if (!alertEmail) {
    console.log('[Health] No alert email configured');
    return;
  }

  try {
    const subject = `[${String(metrics.alertLevel || 'warning').toUpperCase()}] Server Health Alert`;

    let body = `
Server Health Alert - ${new Date().toLocaleString()}
Alert Level: ${String(metrics.alertLevel || 'warning').toUpperCase()}

Current Metrics:
- CPU Usage: ${Number(metrics.cpuUsage || 0).toFixed(1)}% (Cores: ${metrics.cpuCores || 0})
- Memory Usage: ${Number(metrics.memoryUsage || 0).toFixed(1)}% (${Number(metrics.memoryUsed || 0).toFixed(2)}GB / ${Number(metrics.memoryTotal || 0).toFixed(2)}GB)
- Disk Usage: ${Number(metrics.diskUsage || 0).toFixed(1)}% (${Number(metrics.diskUsed || 0).toFixed(2)}GB / ${Number(metrics.diskTotal || 0).toFixed(2)}GB)
- Stack: Render + Cloudflare D1 + Cloudflare R2

Alert Details:
`;

    Object.entries(metrics.alertDetails || {}).forEach(([key, value]) => {
      body += `- ${key}: ${String(value).toUpperCase()}\n`;
    });

    body += '\nPlease check the admin panel for more details.\n';

    await emailTransporter.sendMail({
      from: process.env.SMTP_USER,
      to: alertEmail,
      subject,
      text: body
    });

    console.log('[Health] Alert email sent successfully');
  } catch (error) {
    console.error('[Health] Error sending alert email:', error);
  }
}

/**
 * Send optional transactional notification email if SMTP is configured.
 */
async function sendTransactionalEmail({ to, subject, text }) {
  if (!emailTransporter || !to || !subject || !text) {
    return { sent: false, reason: 'smtp_unconfigured' };
  }
  try {
    await emailTransporter.sendMail({
      from: process.env.SMTP_USER,
      to,
      subject,
      text
    });
    return { sent: true };
  } catch (error) {
    console.warn('[Health] Transactional email error:', error.message);
    return { sent: false, reason: error.message };
  }
}

/**
 * Start 5-minute in-memory health sampling (skipped in serverless mode).
 */
function startMetricsCollection() {
  if (process.env.VERCEL) {
    console.log('[Health] Skipping cron metrics collection in serverless environment');
    return;
  }
  console.log('[Health] Starting in-memory health metrics collection (every 5 minutes)');
  collectAndStore();

  if (cron) {
    cron.schedule('*/5 * * * *', () => {
      collectAndStore();
    });
  }
}

async function collectAndStore() {
  try {
    const metrics = await getCurrentMetrics();
    if (metrics) {
      await storeMetrics(metrics);
    }
  } catch (error) {
    console.error('[Health] Error in scheduled collection:', error);
  }
}

/**
 * Remove snapshots older than 24h from the in-memory ring buffer.
 */
async function cleanupOldMetrics() {
  const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
  let removed = 0;
  while (historyBuffer.length > 0 && new Date(historyBuffer[0].timestamp).getTime() < cutoffMs) {
    historyBuffer.shift();
    removed++;
  }
  return { deletedCount: removed };
}

/**
 * Get static + uptime system info for the Admin Panel.
 */
async function getSystemInfo() {
  try {
    if (!si) {
      return { platform: process.platform, hostname: 'render' };
    }
    const [osInfo, cpuInfo, memInfo, uptime] = await Promise.all([
      withTimeout(si.osInfo(), 5000, {}),
      withTimeout(si.cpu(), 5000, {}),
      withTimeout(si.mem(), 5000, { total: 0 }),
      withTimeout(si.time(), 5000, { uptime: 0 })
    ]);

    return {
      platform: osInfo.platform || process.platform,
      distro: osInfo.distro || '',
      release: osInfo.release || '',
      arch: osInfo.arch || process.arch,
      hostname: osInfo.hostname || '',
      cpuModel: cpuInfo.model || 'Unknown',
      cpuCores: cpuInfo.cores || 0,
      cpuSpeed: cpuInfo.speed || 0,
      totalMemory: memInfo.total ? (memInfo.total / (1024 * 1024 * 1024)).toFixed(2) : '0.00',
      uptime: uptime.uptime || 0,
      uptimeFormatted: formatUptime(uptime.uptime || 0)
    };
  } catch (error) {
    console.error('[Health] Error getting system info:', error);
    return {};
  }
}

function formatUptime(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

module.exports = {
  getCurrentMetrics,
  storeMetrics,
  getHistoricalMetrics,
  checkThresholds,
  sendAlertEmail,
  sendTransactionalEmail,
  startMetricsCollection,
  cleanupOldMetrics,
  getSystemInfo,
  THRESHOLDS
};
