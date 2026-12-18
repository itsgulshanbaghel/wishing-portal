/**
 * Greeter Video Themes & Story Content Extractor
 * Resolves harmonized template color/font systems and extracts structured
 * scene content from any customized Greeter surprise website.
 */
(function (global) {
  'use strict';

  const OCCASION_DEFAULTS = {
    birthday: {
      id: 'birthday',
      isDark: true,
      bgTop: '#110a24',
      bgBottom: '#1d1038',
      orb1: '#7b5df6',
      orb2: '#ff7a2f',
      orb3: '#ff4d94',
      primary: '#ff8a5b',
      secondary: '#a78bfa',
      accent: '#ffd166',
      cardBg: 'rgba(22, 14, 44, 0.72)',
      cardBorder: 'rgba(255, 255, 255, 0.16)',
      textPrimary: '#fffaf5',
      textSecondary: '#dfd5f7',
      pillBg: 'rgba(255, 209, 102, 0.16)',
      pillText: '#ffd166',
      fontDisplay: "'Outfit', 'Poppins', sans-serif",
      fontScript: "'Great Vibes', 'Dancing Script', cursive",
      fontBody: "'Inter', 'Poppins', sans-serif",
      particleStyle: 'confetti',
      occasionLabel: 'Birthday Celebration',
      occasionLabelHi: 'जन्मदिन का सरप्राइज़',
      eyebrow: 'A SPECIAL BIRTHDAY FOR',
      eyebrowHi: 'खास जन्मदिन सरप्राइज़',
      emblem: '🎂',
      decorAsset: '/assets/flowers/sakura-petal.webp'
    },
    proposal: {
      id: 'proposal',
      isDark: true,
      bgTop: '#0b0308',
      bgBottom: '#240715',
      orb1: '#c9184a',
      orb2: '#d4af37',
      orb3: '#ff4d6d',
      primary: '#ff4d6d',
      secondary: '#f5e2a0',
      accent: '#d4af37',
      cardBg: 'rgba(26, 7, 15, 0.74)',
      cardBorder: 'rgba(212, 175, 55, 0.34)',
      textPrimary: '#fef7e6',
      textSecondary: '#f3d7df',
      pillBg: 'rgba(212, 175, 55, 0.18)',
      pillText: '#f5e2a0',
      fontDisplay: "'Playfair Display', 'Cormorant Garamond', serif",
      fontScript: "'Great Vibes', cursive",
      fontBody: "'Inter', 'Poppins', sans-serif",
      particleStyle: 'petals',
      occasionLabel: 'Love & Proposal',
      occasionLabelHi: 'दिल से प्रपोज़ल',
      eyebrow: 'FROM MY HEART TO',
      eyebrowHi: 'दिल की बात',
      emblem: '💍',
      decorAsset: '/assets/flowers/blush-peony.webp'
    },
    anniversary: {
      id: 'anniversary',
      isDark: true,
      bgTop: '#0d0905',
      bgBottom: '#22180b',
      orb1: '#c9a84c',
      orb2: '#c9184a',
      orb3: '#f0d080',
      primary: '#f0d080',
      secondary: '#ff758f',
      accent: '#c9a84c',
      cardBg: 'rgba(24, 17, 9, 0.74)',
      cardBorder: 'rgba(240, 208, 128, 0.30)',
      textPrimary: '#fdf8f0',
      textSecondary: '#eadbc2',
      pillBg: 'rgba(201, 168, 76, 0.18)',
      pillText: '#f0d080',
      fontDisplay: "'Playfair Display', 'Cormorant Garamond', serif",
      fontScript: "'Great Vibes', cursive",
      fontBody: "'Inter', 'Poppins', sans-serif",
      particleStyle: 'stardust',
      occasionLabel: 'Happy Anniversary',
      occasionLabelHi: 'सालगिरह मुबारक',
      eyebrow: 'CELEBRATING LOVE WITH',
      eyebrowHi: 'प्यार भरा सफ़र',
      emblem: '💖',
      decorAsset: '/assets/flowers/blush-peony.webp'
    },
    wedding: {
      id: 'wedding',
      isDark: false,
      bgTop: '#fefaf3',
      bgBottom: '#fbeee6',
      orb1: '#f5c6d8',
      orb2: '#f0dfa0',
      orb3: '#e8b4b8',
      primary: '#8f1d40',
      secondary: '#b8860b',
      accent: '#a65c28',
      cardBg: 'rgba(255, 255, 255, 0.94)',
      cardBorder: 'rgba(143, 29, 64, 0.32)',
      textPrimary: '#240c14',
      textSecondary: '#542a37',
      pillBg: 'rgba(255, 255, 255, 0.93)',
      pillText: '#8f1d40',
      fontDisplay: "'Playfair Display', serif",
      fontScript: "'Great Vibes', cursive",
      fontBody: "'Inter', 'Poppins', sans-serif",
      particleStyle: 'petals',
      occasionLabel: 'Wedding Celebration',
      occasionLabelHi: 'शादी की शुभकामनाएँ',
      eyebrow: 'FOREVER TOGETHER',
      eyebrowHi: 'हमेशा के लिए साथ',
      emblem: '💐',
      decorAsset: '/assets/flowers/blush-peony.webp'
    },
    festival: {
      id: 'festival',
      isDark: true,
      bgTop: '#160926',
      bgBottom: '#2d1236',
      orb1: '#ff9f1c',
      orb2: '#ff4d8d',
      orb3: '#ffd166',
      primary: '#ffd166',
      secondary: '#ff7b9c',
      accent: '#ff9f1c',
      cardBg: 'rgba(30, 12, 42, 0.72)',
      cardBorder: 'rgba(255, 209, 102, 0.28)',
      textPrimary: '#fff8ec',
      textSecondary: '#f3dce7',
      pillBg: 'rgba(255, 159, 28, 0.18)',
      pillText: '#ffd166',
      fontDisplay: "'Outfit', 'Poppins', sans-serif",
      fontScript: "'Dancing Script', cursive",
      fontBody: "'Inter', 'Poppins', sans-serif",
      particleStyle: 'fireflies',
      occasionLabel: 'Festive Greetings',
      occasionLabelHi: 'त्योहार की शुभकामनाएँ',
      eyebrow: 'WARM FESTIVE WISHES FOR',
      eyebrowHi: 'त्योहार की पावन शुभकामनाएँ',
      emblem: '🪔',
      decorAsset: '/assets/flowers/sakura-petal.webp'
    },
    sorry: {
      id: 'sorry',
      isDark: true,
      bgTop: '#111522',
      bgBottom: '#262038',
      orb1: '#7ba2c7',
      orb2: '#e58c97',
      orb3: '#a89bc9',
      primary: '#f2b5bd',
      secondary: '#9dc0e0',
      accent: '#e5b369',
      cardBg: 'rgba(22, 24, 38, 0.74)',
      cardBorder: 'rgba(242, 181, 189, 0.25)',
      textPrimary: '#f7f4f9',
      textSecondary: '#cdd5e5',
      pillBg: 'rgba(157, 192, 224, 0.16)',
      pillText: '#bdd8f2',
      fontDisplay: "'Playfair Display', serif",
      fontScript: "'Dancing Script', cursive",
      fontBody: "'Inter', 'Poppins', sans-serif",
      particleStyle: 'rain_glow',
      occasionLabel: 'From My Heart',
      occasionLabelHi: 'दिल से माफ़ी',
      eyebrow: 'A SINCERE NOTE FOR',
      eyebrowHi: 'दिल से एक संदेश',
      emblem: '🕊️',
      decorAsset: '/assets/flowers/sakura-petal.webp'
    },
    thankyou: {
      id: 'thankyou',
      isDark: true,
      bgTop: '#0b1a16',
      bgBottom: '#163029',
      orb1: '#4fa88f',
      orb2: '#d4af37',
      orb3: '#69f0ae',
      primary: '#f5e2a0',
      secondary: '#69f0ae',
      accent: '#d4af37',
      cardBg: 'rgba(14, 32, 27, 0.74)',
      cardBorder: 'rgba(212, 175, 55, 0.28)',
      textPrimary: '#fcf9f2',
      textSecondary: '#cbe3d9',
      pillBg: 'rgba(105, 240, 174, 0.14)',
      pillText: '#9ef5c7',
      fontDisplay: "'Playfair Display', serif",
      fontScript: "'Great Vibes', cursive",
      fontBody: "'Inter', 'Poppins', sans-serif",
      particleStyle: 'stardust',
      occasionLabel: 'With Gratitude',
      occasionLabelHi: 'दिल से धन्यवाद',
      eyebrow: 'A HUGE THANK YOU TO',
      eyebrowHi: 'दिल से आभार',
      emblem: '✨',
      decorAsset: '/assets/flowers/blush-peony.webp'
    }
  };

  // Curated overrides matched to individual Greeter HTML templates
  const TEMPLATE_OVERRIDES = {
    birthday1: {
      isDark: false,
      bgTop: '#fff7ea',
      bgBottom: '#ffe4cf',
      orb1: '#f7c56e',
      orb2: '#e86f6f',
      orb3: '#d9c8e8',
      primary: '#b53232',
      secondary: '#c76810',
      accent: '#cf3e48',
      cardBg: 'rgba(255, 254, 250, 0.94)',
      cardBorder: 'rgba(181, 50, 50, 0.32)',
      textPrimary: '#2e1412',
      textSecondary: '#5e3226',
      pillBg: 'rgba(255, 255, 255, 0.93)',
      pillText: '#9e2222',
      fontDisplay: "'Playfair Display', serif",
      fontScript: "'Great Vibes', cursive",
      particleStyle: 'confetti'
    },
    birthday2: {
      isDark: false,
      bgTop: '#dbeeff',
      bgBottom: '#fff7e6',
      orb1: '#5b9bd5',
      orb2: '#c8f0e0',
      orb3: '#ffd97d',
      primary: '#153d6e',
      secondary: '#2d68ab',
      accent: '#c78306',
      cardBg: 'rgba(255, 255, 255, 0.94)',
      cardBorder: 'rgba(21, 61, 110, 0.30)',
      textPrimary: '#0c203b',
      textSecondary: '#2d4e78',
      pillBg: 'rgba(255, 255, 255, 0.93)',
      pillText: '#153d6e',
      particleStyle: 'stardust'
    },
    birthday3: {
      isDark: false,
      bgTop: '#fff4f8',
      bgBottom: '#ede0f5',
      orb1: '#f9b8cc',
      orb2: '#8ecfb0',
      orb3: '#c4a3d6',
      primary: '#ad1b52',
      secondary: '#623ce8',
      accent: '#c92a68',
      cardBg: 'rgba(255, 255, 255, 0.95)',
      cardBorder: 'rgba(173, 27, 82, 0.34)',
      textPrimary: '#290d1a',
      textSecondary: '#592940',
      pillBg: 'rgba(255, 255, 255, 0.94)',
      pillText: '#991244',
      particleStyle: 'petals',
      decorAsset: '/assets/flowers/sakura-petal.webp'
    },
    birthday4: {
      isDark: true,
      bgTop: '#061f4a',
      bgBottom: '#0e4c6b',
      orb1: '#4aa3df',
      orb2: '#a8e6cf',
      orb3: '#ff8c69',
      primary: '#8ee7cf',
      secondary: '#ff9d7a',
      accent: '#4aa3df',
      cardBg: 'rgba(8, 34, 72, 0.72)',
      cardBorder: 'rgba(168, 230, 207, 0.28)',
      textPrimary: '#f4fbff',
      textSecondary: '#c7e4f5',
      pillBg: 'rgba(74, 163, 223, 0.22)',
      pillText: '#a8e6cf',
      particleStyle: 'bubbles'
    },
    birthday10: {
      isDark: true,
      bgTop: '#0e291d',
      bgBottom: '#1c4a36',
      orb1: '#52b788',
      orb2: '#ffdd88',
      orb3: '#9c6644',
      primary: '#ffdd88',
      secondary: '#74c69d',
      accent: '#52b788',
      cardBg: 'rgba(16, 44, 32, 0.74)',
      cardBorder: 'rgba(183, 228, 199, 0.25)',
      textPrimary: '#f4fbf7',
      textSecondary: '#cbe8d6',
      pillBg: 'rgba(255, 221, 136, 0.16)',
      pillText: '#ffdd88',
      particleStyle: 'fireflies'
    },
    birthday11: {
      isDark: true,
      bgTop: '#090924',
      bgBottom: '#18144a',
      orb1: '#ff66cc',
      orb2: '#4d4dff',
      orb3: '#ffdd99',
      primary: '#ff9de2',
      secondary: '#8ca6ff',
      accent: '#ffdd99',
      cardBg: 'rgba(16, 15, 52, 0.74)',
      cardBorder: 'rgba(255, 102, 204, 0.30)',
      textPrimary: '#f5f5ff',
      textSecondary: '#d1d1f7',
      pillBg: 'rgba(255, 102, 204, 0.18)',
      pillText: '#ffb3ea',
      particleStyle: 'stardust'
    },
    birthday17: {
      isDark: true,
      bgTop: '#07224d',
      bgBottom: '#145a73',
      orb1: '#38bdf8',
      orb2: '#a855f7',
      orb3: '#5eead4',
      primary: '#7dd3fc',
      secondary: '#5eead4',
      accent: '#f9a8d4',
      cardBg: 'rgba(10, 38, 72, 0.72)',
      cardBorder: 'rgba(125, 211, 252, 0.28)',
      textPrimary: '#f0faff',
      textSecondary: '#bae6fd',
      pillBg: 'rgba(94, 234, 212, 0.18)',
      pillText: '#5eead4',
      particleStyle: 'bubbles'
    },
    proposal3: {
      isDark: false,
      bgTop: '#fefaf3',
      bgBottom: '#fce8ee',
      orb1: '#f5c6d8',
      orb2: '#c9a84c',
      orb3: '#d4547a',
      primary: '#7d1545',
      secondary: '#a37b17',
      accent: '#ba2d62',
      cardBg: 'rgba(255, 255, 255, 0.94)',
      cardBorder: 'rgba(125, 21, 69, 0.32)',
      textPrimary: '#290c1a',
      textSecondary: '#5c2640',
      pillBg: 'rgba(255, 255, 255, 0.93)',
      pillText: '#7d1545',
      particleStyle: 'petals'
    },
    proposal6: {
      isDark: true,
      bgTop: '#102b1e',
      bgBottom: '#1f4931',
      orb1: '#e8739b',
      orb2: '#d4af37',
      orb3: '#52b788',
      primary: '#f7c6d7',
      secondary: '#f5e2a0',
      accent: '#d4af37',
      cardBg: 'rgba(18, 44, 30, 0.74)',
      cardBorder: 'rgba(245, 226, 160, 0.28)',
      textPrimary: '#fcf9f2',
      textSecondary: '#d8eadf',
      pillBg: 'rgba(245, 226, 160, 0.16)',
      pillText: '#f5e2a0',
      particleStyle: 'petals'
    },
    proposal8: {
      isDark: true,
      bgTop: '#05010d',
      bgBottom: '#19052b',
      orb1: '#ff2d6b',
      orb2: '#00f5d4',
      orb3: '#b700ff',
      primary: '#ff4d88',
      secondary: '#00f5d4',
      accent: '#c77dff',
      cardBg: 'rgba(14, 6, 30, 0.76)',
      cardBorder: 'rgba(0, 245, 212, 0.28)',
      textPrimary: '#f7f2ff',
      textSecondary: '#d4c4f0',
      pillBg: 'rgba(255, 45, 107, 0.18)',
      pillText: '#ff80ab',
      particleStyle: 'stardust'
    },
    proposal11: {
      isDark: true,
      bgTop: '#090a17',
      bgBottom: '#23153f',
      orb1: '#c77dff',
      orb2: '#facc15',
      orb3: '#6c5ce7',
      primary: '#f6e9b2',
      secondary: '#e0aaff',
      accent: '#facc15',
      cardBg: 'rgba(18, 16, 42, 0.74)',
      cardBorder: 'rgba(250, 204, 21, 0.28)',
      textPrimary: '#f8fafc',
      textSecondary: '#cbd5e1',
      pillBg: 'rgba(199, 125, 255, 0.18)',
      pillText: '#e0aaff',
      particleStyle: 'stardust'
    },
    anniversary2: {
      isDark: false,
      bgTop: '#fffaf6',
      bgBottom: '#f9e3ed',
      orb1: '#c9748a',
      orb2: '#d4c5e2',
      orb3: '#b5c9b1',
      primary: '#6e253e',
      secondary: '#824b69',
      accent: '#b04868',
      cardBg: 'rgba(255, 255, 255, 0.94)',
      cardBorder: 'rgba(110, 37, 62, 0.32)',
      textPrimary: '#29101c',
      textSecondary: '#593145',
      pillBg: 'rgba(255, 255, 255, 0.93)',
      pillText: '#6e253e',
      particleStyle: 'petals'
    },
    anniversary7: {
      isDark: true,
      bgTop: '#070410',
      bgBottom: '#160d2b',
      orb1: '#ff2d6b',
      orb2: '#00f5d4',
      orb3: '#b700ff',
      primary: '#ff5c8d',
      secondary: '#00f5d4',
      accent: '#c77dff',
      cardBg: 'rgba(16, 10, 32, 0.76)',
      cardBorder: 'rgba(0, 245, 212, 0.26)',
      textPrimary: '#f0ebff',
      textSecondary: '#c7bce8',
      pillBg: 'rgba(0, 245, 212, 0.14)',
      pillText: '#00f5d4',
      particleStyle: 'stardust'
    },
    sorry2: {
      isDark: true,
      bgTop: '#140f0d',
      bgBottom: '#2b1e18',
      orb1: '#e5b369',
      orb2: '#e0837d',
      orb3: '#9c6644',
      primary: '#f3d299',
      secondary: '#e8a29d',
      accent: '#e5b369',
      cardBg: 'rgba(28, 20, 17, 0.76)',
      cardBorder: 'rgba(229, 179, 105, 0.30)',
      textPrimary: '#f9f5ed',
      textSecondary: '#e2d2c0',
      pillBg: 'rgba(229, 179, 105, 0.16)',
      pillText: '#f3d299',
      particleStyle: 'fireflies'
    },
    thankyou1: {
      isDark: false,
      bgTop: '#fffaf4',
      bgBottom: '#ffe6d4',
      orb1: '#f28b82',
      orb2: '#e69d45',
      orb3: '#599879',
      primary: '#8f2f23',
      secondary: '#256145',
      accent: '#bd6511',
      cardBg: 'rgba(255, 254, 251, 0.94)',
      cardBorder: 'rgba(189, 101, 17, 0.34)',
      textPrimary: '#241714',
      textSecondary: '#573f37',
      pillBg: 'rgba(255, 255, 255, 0.93)',
      pillText: '#8f2f23',
      particleStyle: 'petals'
    },
    thankyou3: {
      isDark: true,
      bgTop: '#0e0a1a',
      bgBottom: '#22133d',
      orb1: '#7c4dff',
      orb2: '#ff5252',
      orb3: '#69f0ae',
      primary: '#ffd740',
      secondary: '#69f0ae',
      accent: '#ff6e6e',
      cardBg: 'rgba(26, 18, 48, 0.76)',
      cardBorder: 'rgba(124, 77, 255, 0.32)',
      textPrimary: '#ffffff',
      textSecondary: '#dad0f5',
      pillBg: 'rgba(105, 240, 174, 0.15)',
      pillText: '#69f0ae',
      particleStyle: 'confetti'
    }
  };

  function normalizeTemplateKey(rawTemplate) {
    if (!rawTemplate) return '';
    return String(rawTemplate)
      .replace(/^.*[\\\/]/, '')
      .replace(/\.html.*$/i, '')
      .toLowerCase()
      .trim();
  }

  function normalizeOccasion(rawEvent, templateKey) {
    const ev = String(rawEvent || '').toLowerCase();
    const tpl = String(templateKey || '').toLowerCase();
    const combined = ev + ' ' + tpl;
    if (combined.includes('wedding')) return 'wedding';
    if (combined.includes('anniv')) return 'anniversary';
    if (combined.includes('propos') || combined.includes('valen') || combined.includes('love')) return 'proposal';
    if (combined.includes('fest') || combined.includes('diwali') || combined.includes('holi') || combined.includes('eid') || combined.includes('christ') || combined.includes('newyear') || combined.includes('friend')) return 'festival';
    if (combined.includes('sorry') || combined.includes('apolog')) return 'sorry';
    if (combined.includes('thank')) return 'thankyou';
    return 'birthday';
  }

  function sanitizeColorHex(val) {
    if (!val || typeof val !== 'string') return null;
    const m = val.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!m) return null;
    let hex = m[1];
    if (hex.length === 3) {
      hex = hex.split('').map(c => c + c).join('');
    }
    return '#' + hex.toLowerCase();
  }

  function hexLuminance(hex) {
    const clean = sanitizeColorHex(hex);
    if (!clean) return 0.5;
    const r = parseInt(clean.slice(1, 3), 16) / 255;
    const g = parseInt(clean.slice(3, 5), 16) / 255;
    const b = parseInt(clean.slice(5, 7), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function extractCssVarsFromHtml(htmlString) {
    if (!htmlString || typeof htmlString !== 'string') return {};
    const vars = {};
    const rootMatch = htmlString.match(/:root\s*\{([\s\S]*?)\}/i);
    if (rootMatch && rootMatch[1]) {
      const re = /--([a-z0-9-_]+)\s*:\s*([^;]+);/gi;
      let m;
      while ((m = re.exec(rootMatch[1])) !== null) {
        const hex = sanitizeColorHex(m[2]);
        if (hex) vars[m[1].toLowerCase()] = hex;
      }
    }
    return vars;
  }

  function resolveTheme(config = {}, htmlString = '', metadata = {}) {
    const tplKey = normalizeTemplateKey(
      config.template || config.templateName || metadata.templateName || metadata.template || ''
    );
    const rawEvent =
      config.userData?.event ||
      config.userData?.eventType ||
      config.eventType ||
      metadata.eventType ||
      '';
    const occasion = normalizeOccasion(rawEvent, tplKey);
    const base = OCCASION_DEFAULTS[occasion] || OCCASION_DEFAULTS.birthday;
    const override = TEMPLATE_OVERRIDES[tplKey] || {};
    const theme = Object.assign({}, base, override, {
      occasion,
      templateKey: tplKey || occasion + '1'
    });

    // If no explicit template override matched, gently enrich orbs from the template's :root hex palette
    if (!TEMPLATE_OVERRIDES[tplKey] && htmlString) {
      const cssVars = extractCssVarsFromHtml(htmlString);
      const accentCandidate = cssVars.gold || cssVars.rose || cssVars['neon-pink'] || cssVars.accent || cssVars.primary || cssVars['pink-accent'] || cssVars['coral'];
      const secondaryCandidate = cssVars.lavender || cssVars['neon-cyan'] || cssVars.mint || cssVars.sunset || cssVars.moss || cssVars['aurora-teal'];
      if (accentCandidate && hexLuminance(accentCandidate) > 0.18 && hexLuminance(accentCandidate) < 0.88) {
        theme.orb1 = accentCandidate;
        theme.accent = accentCandidate;
      }
      if (secondaryCandidate && hexLuminance(secondaryCandidate) > 0.18 && hexLuminance(secondaryCandidate) < 0.88) {
        theme.orb2 = secondaryCandidate;
        theme.secondary = secondaryCandidate;
      }
    }

    return theme;
  }

  function parseMapEntries(raw) {
    const map = new Map();
    if (!raw) return map;
    if (Array.isArray(raw)) {
      raw.forEach(item => {
        if (Array.isArray(item) && item.length >= 2) map.set(item[0], item[1]);
        else if (typeof item === 'string') map.set(item, true);
      });
    } else if (typeof raw === 'object') {
      Object.entries(raw).forEach(([k, v]) => map.set(k, v));
    }
    return map;
  }

  function cleanText(str, maxLen = 280) {
    if (!str || typeof str !== 'string') return '';
    const cleaned = str
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return '';
    return cleaned.length > maxLen ? cleaned.slice(0, maxLen - 1).trim() + '…' : cleaned;
  }

  function extractDomFallbackTexts(htmlString) {
    const result = { heroSub: '', storyText: '', wishText: '' };
    if (!htmlString || typeof DOMParser === 'undefined') return result;
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlString, 'text/html');
      const skipSelector = 'script, style, nav, footer, .greeter-cta-section, [id^="magic-"]';
      doc.querySelectorAll(skipSelector).forEach(n => n.remove());

      const pList = Array.from(doc.querySelectorAll('p, .inside-message, .story-body, .wish-text, .subtitle, .name-sub'))
        .map(el => cleanText(el.textContent || '', 260))
        .filter(t => t.length >= 16 && !/tap to|click to|copyright|thegreeter/i.test(t));

      if (pList[0]) result.heroSub = pList[0];
      if (pList[1]) result.storyText = pList[1];
      if (pList[2]) result.wishText = pList[2];
    } catch (_) { }
    return result;
  }

  function isValidImageSource(src, allowLocalBlobs = false) {
    if (!src || typeof src !== 'string') return false;
    const s = src.trim();
    if (!s || s === 'none' || s === 'null') return false;
    if (s.startsWith('blob:')) return Boolean(allowLocalBlobs);
    if (/Final[1-4]\.png$/i.test(s)) return false;
    return s.startsWith('http') || s.startsWith('/') || s.startsWith('data:image/');
  }

  function extractStoryContent(payload = {}) {
    const config = payload.config || {};
    const metadata = payload.metadata || {};
    const htmlString = payload.html || '';
    const allowLocalBlobs = Boolean(payload.allowLocalBlobs);
    const userData = config.userData || {};

    const activeFeatures = parseMapEntries(config.activeFeatures || config.features);
    const customData = parseMapEntries(config.customData);
    const isActive = (id) => activeFeatures.get(id) === true;

    const theme = resolveTheme(config, htmlString, metadata);

    const recipientName = cleanText(
      config.userName ||
      userData.recipientName ||
      userData.name ||
      metadata.recipientName ||
      'Someone Special',
      48
    ) || 'Someone Special';

    const senderName = cleanText(
      userData.senderName ||
      userData.from ||
      userData.creatorName ||
      metadata.senderName ||
      '',
      42
    );

    const festivalName = cleanText(userData.festival || '', 40);
    const customDomTexts = config.customDomTexts || {};
    const DEFAULT_DOM_BOILERPLATE = [
      'your birthday is the day the world received',
      'a beautiful story waiting',
      'every anniversary reminds me why',
      'every anniversary is a celebration',
      'may your days be filled',
      'you deserve the universe',
      'may every year be sweeter',
      'may every year we share'
    ];
    const isDomBoilerplate = (txt) => {
      const low = String(txt || '').toLowerCase();
      return DEFAULT_DOM_BOILERPLATE.some(p => low.includes(p));
    };
    const domValByKeys = (keys, maxLen = 440) => {
      for (const k of keys) {
        if (!Object.prototype.hasOwnProperty.call(customDomTexts, k)) continue;
        const raw = customDomTexts[k];
        const txt = cleanText(typeof raw === 'string' ? raw : (raw && raw.text) || '', maxLen);
        if (txt && txt.length >= 4 && !isDomBoilerplate(txt)) return txt;
      }
      return '';
    };
    const domTextValues = Object.values(customDomTexts)
      .map(v => cleanText(typeof v === 'string' ? v : (v && v.text) || '', 240))
      .filter(t => t.length >= 10 && !isDomBoilerplate(t));
    const domFallback = extractDomFallbackTexts(htmlString);

    // Gather photos across features + userData.memories while preserving meaningful captions
    const seenUrls = new Set();
    const photos = [];
    const pushPhoto = (url, caption, sourceFeature) => {
      if (!isValidImageSource(url, allowLocalBlobs)) return;
      const cleanUrl = url.trim();
      if (seenUrls.has(cleanUrl)) return;
      seenUrls.add(cleanUrl);
      photos.push({
        url: cleanUrl,
        caption: cleanText(caption || '', 72),
        sourceFeature
      });
    };

    if (Array.isArray(userData.memories)) {
      userData.memories.forEach((m, idx) => {
        if (m && (m.img || m.url || m.src)) {
          pushPhoto(m.img || m.url || m.src, m.text || m.caption || `Memory ${idx + 1}`, 'memories');
        }
      });
    }

    if (isActive('memoryTimeline')) {
      const mt = customData.get('memoryTimeline') || {};
      const labels = String(mt.text || '').split(',').map(s => s.trim()).filter(Boolean);
      const imgs = Array.isArray(mt.images) ? mt.images : [];
      imgs.forEach((img, idx) => pushPhoto(img, labels[idx] || `Chapter ${idx + 1}`, 'memoryTimeline'));
    }
    if (isActive('floatingPolaroids')) {
      const fp = customData.get('floatingPolaroids') || {};
      const imgs = Array.isArray(fp.images) ? fp.images : [];
      imgs.forEach((img, idx) => pushPhoto(img, fp.text || `Cherished Memory ${idx + 1}`, 'floatingPolaroids'));
    }
    if (isActive('instantCamera')) {
      const ic = customData.get('instantCamera') || {};
      const imgs = Array.isArray(ic.images) ? ic.images : [];
      imgs.forEach((img, idx) => pushPhoto(img, ic.text || `Snapshot #${idx + 1}`, 'instantCamera'));
    }
    if (isActive('assembleHeart')) {
      const ah = customData.get('assembleHeart') || {};
      if (ah.image) pushPhoto(ah.image, ah.message || 'Piece of My Heart', 'assembleHeart');
      if (Array.isArray(ah.images)) ah.images.forEach(img => pushPhoto(img, ah.message || 'Piece of My Heart', 'assembleHeart'));
    }
    if (isActive('imageExplosion')) {
      const ie = customData.get('imageExplosion') || {};
      if (Array.isArray(ie.images)) ie.images.forEach(img => pushPhoto(img, ie.text || '', 'imageExplosion'));
    }
    if (isActive('giftBoxOpen')) {
      const gb = customData.get('giftBoxOpen') || {};
      if (Array.isArray(gb.images)) gb.images.forEach(img => pushPhoto(img, gb.text || 'Unwrapped Surprise', 'giftBoxOpen'));
    }
    if (isActive('scratchReveal')) {
      const sr = customData.get('scratchReveal') || {};
      if (Array.isArray(sr.images)) sr.images.forEach(img => pushPhoto(img, sr.text || 'Hidden Reveal', 'scratchReveal'));
    }

    // Gather non-photo feature payloads
    const welcomeData = isActive('welcomeTyping') ? (customData.get('welcomeTyping') || {}) : null;
    const fireworksData = isActive('fireworksText') ? (customData.get('fireworksText') || {}) : null;
    const textFormationData = isActive('textFormation') ? (customData.get('textFormation') || {}) : null;
    const oldLetterData = isActive('oldPaperLetter') ? (customData.get('oldPaperLetter') || {}) : null;
    const hugSkyData = isActive('hugSkyLetter') ? (customData.get('hugSkyLetter') || {}) : null;
    const reasonsData = isActive('reasonsJar') ? (customData.get('reasonsJar') || {}) : null;
    const balloonRevealData = isActive('balloonReveal') ? (customData.get('balloonReveal') || {}) : null;
    const cakeData = isActive('virtualCake') ? (customData.get('virtualCake') || {}) : null;
    const proposeData = isActive('proposeOnKnees') ? (customData.get('proposeOnKnees') || {}) : null;
    const virtualHugData = isActive('virtualHug') ? (customData.get('virtualHug') || {}) : null;
    const bouquetData = isActive('flowerBouquet') ? (customData.get('flowerBouquet') || {}) : null;
    const namedCardData = isActive('namedBirthdayCard') ? (customData.get('namedBirthdayCard') || {}) : null;
    const finalData = isActive('finalSurprise') ? (customData.get('finalSurprise') || {}) : null;
    const giftData = isActive('giftBoxOpen') ? (customData.get('giftBoxOpen') || {}) : null;
    const scratchData = isActive('scratchReveal') ? (customData.get('scratchReveal') || {}) : null;
    const curtainData = isActive('curtainReveal') ? (customData.get('curtainReveal') || {}) : null;
    const flowerRainData = isActive('flowerRain') ? (customData.get('flowerRain') || {}) : null;
    const assembleHeartData = isActive('assembleHeart') ? (customData.get('assembleHeart') || {}) : null;
    const rawFlowerPreset = String(flowerRainData?.emoji || '').trim().toLowerCase();
    const validFlowerPresets = ['sakura', 'rose', 'marigold', 'dreamy'];
    const flowerRainPreset = flowerRainData
      ? (validFlowerPresets.includes(rawFlowerPreset) ? rawFlowerPreset : 'sakura')
      : 'auto';

    // Resolve hero greeting headline & subtitle
    const occasionTitles = {
      birthday: `Happy Birthday, ${recipientName}!`,
      proposal: `For You, ${recipientName}`,
      anniversary: `Happy Anniversary, ${recipientName}!`,
      wedding: `Happy Wedding, ${recipientName}!`,
      festival: festivalName ? `Happy ${festivalName}, ${recipientName}!` : `Warm Wishes, ${recipientName}!`,
      sorry: `I'm Truly Sorry, ${recipientName}`,
      thankyou: `Thank You, ${recipientName}!`
    };

    const openingHeadline = cleanText(
      (fireworksData && fireworksData.text) ||
      occasionTitles[theme.occasion] ||
      `For ${recipientName}`,
      80
    );

    const rawUserStory = cleanText(
      domValByKeys(['storyBody', '#storyBody', '.story-body', 'storyText', '#storyText', 'insideMsg', '.inside-message', 'diaryBody', 'storyP'], 440) ||
      cleanText(userData.story || userData.ourStory || '', 440) ||
      (domFallback.storyText && !isDomBoilerplate(domFallback.storyText) ? domFallback.storyText : ''),
      440
    );

    const rawUserWishes = cleanText(
      domValByKeys(['wishText', '#wishText', '.wish-text', 'wishesText', '#wishesText', 'wishP', 'msgP', 'secretMsg', 'envBody', 'messageText'], 300) ||
      cleanText(userData.wishes || userData.wish || userData.message || userData.customNote || '', 300) ||
      (domFallback.wishText && !isDomBoilerplate(domFallback.wishText) ? domFallback.wishText : ''),
      300
    );

    const domSubEdit = domValByKeys(['subtitle', 'mainSub', 'heroSub', 'storyTop', '.story-top', 'nameSub', '.hero-subtitle'], 240);

    const openingSubtitle = cleanText(
      (welcomeData && welcomeData.text) ||
      (textFormationData && textFormationData.text) ||
      domSubEdit ||
      cleanText(userData.message || '', 260) ||
      rawUserWishes ||
      domTextValues[0] ||
      domFallback.heroSub ||
      (theme.occasion === 'proposal'
        ? 'Every moment with you feels like pure magic.'
        : theme.occasion === 'anniversary'
        ? 'Celebrating every smile, memory, and milestone together.'
        : theme.occasion === 'sorry'
        ? 'Words from the heart, hoping for a peaceful smile.'
        : theme.occasion === 'thankyou'
        ? 'Grateful beyond words for everything you do.'
        : 'A little digital keepsake crafted just to make you smile.'),
      260
    );

    const letterText = cleanText(
      (oldLetterData && oldLetterData.text) ||
      (hugSkyData && hugSkyData.text) ||
      domValByKeys(['letterBody', 'letterBodyText', 'letterText', 'cosmicLetterBody', '.letter-text'], 440) ||
      (domTextValues.length > 1 ? domTextValues[1] : '') ||
      '',
      440
    );

    // Keep user's story distinct from the love letter so both appear when set
    const storyText = (rawUserStory && rawUserStory !== letterText)
      ? rawUserStory
      : ((userData.story && userData.story !== letterText) ? cleanText(userData.story, 440) : '');

    const storyTitle = cleanText(
      domValByKeys(['storyTop', '.story-top'], 48) ||
      (theme.occasion === 'proposal' || theme.occasion === 'anniversary' || theme.occasion === 'wedding'
        ? 'Our Story'
        : `Story for ${recipientName}`),
      48
    );

    const finalMessage = cleanText(
      (finalData && finalData.text) ||
      (namedCardData && namedCardData.text) ||
      (balloonRevealData && balloonRevealData.banner) ||
      rawUserWishes ||
      (domTextValues.length > 2 ? domTextValues[2] : '') ||
      domFallback.wishText ||
      (theme.occasion === 'proposal'
        ? 'Forever & Always 💖'
        : theme.occasion === 'anniversary'
        ? 'Here is to a lifetime more together ✨'
        : theme.occasion === 'sorry'
        ? 'Always cherishing our bond 🤍'
        : theme.occasion === 'thankyou'
        ? 'You are truly one in a million 🌟'
        : `Wishing you endless joy, ${recipientName}! ✨`),
      240
    );

    // Resolve audio sources (magicMusic & voiceNote store URL in .text or .audio)
    const musicData = isActive('magicMusic') ? (customData.get('magicMusic') || {}) : null;
    const voiceData = isActive('voiceNote') ? (customData.get('voiceNote') || {}) : null;
    const addMusicData = isActive('addMusicSection') ? (customData.get('addMusicSection') || {}) : null;

    const rawMusicUrl = musicData ? (musicData.audio || musicData.text || '') : '';
    const rawVoiceUrl = voiceData ? (voiceData.audio || voiceData.text || '') : '';
    const hasEmbedOnly = Boolean(
      !rawMusicUrl &&
      addMusicData &&
      (addMusicData.youtubeEmbedUrl || addMusicData.spotifyEmbedUrl || addMusicData.instagramEmbedUrl)
    );

    const shareUrl = payload.shareUrl || (payload.slug
      ? `https://thegreeter.in/${payload.slug}`
      : (payload.websiteId ? `https://thegreeter.in/generated/customize.html?view=${payload.websiteId}&_v=c` : 'https://thegreeter.in'));

    const displayLink = shareUrl.replace(/^https?:\/\//i, '');

    return {
      websiteId: payload.websiteId || '',
      slug: payload.slug || '',
      shareUrl,
      displayLink,
      qrCanvas: payload.qrCanvas || null,
      theme,
      recipientName,
      senderName,
      festivalName,
      hasIntroLock: true,
      introGateType: isActive('countdown') ? 'curtain+countdown' : 'curtain',
      featuredDefaults: {
        curtainEnabled: true,
        curtainStyle: (curtainData?.emoji && String(curtainData.emoji).trim()) || ({
          birthday: 'royal-crimson',
          anniversary: 'blush-silk',
          proposal: 'blush-silk',
          wedding: 'champagne-gold',
          festival: 'champagne-gold',
          sorry: 'midnight-starlight',
          thankyou: 'emerald-palace'
        }[theme.occasion] || 'royal-crimson'),
        curtainLabel: cleanText(curtainData?.text || '', 42),
        countdownEnabled: isActive('countdown'),
        fireworks: isActive('fireworksText') || isActive('fireworksClick') || isActive('bombExplosion'),
        flowerRain: flowerRainPreset,
        flyingSwans: isActive('flyingSwans'),
        floatingBalloons: isActive('balloonParty') || isActive('floatingBalloonsNamed'),
        assembleHeart: Boolean(assembleHeartData),
        assembleHeartStyle: assembleHeartData?.style || 'photo',
        assembleHeartImage: assembleHeartData?.image || (Array.isArray(assembleHeartData?.images) ? assembleHeartData.images[0] : '') || '',
        assembleHeartMsg: cleanText(assembleHeartData?.message || `Every piece of my heart belongs to you, ${recipientName} 💖`, 120)
      },
      openingHeadline,
      openingSubtitle,
      storyTitle,
      storyText,
      photos: photos.slice(0, 20),
      letterText,
      reasons: reasonsData && Array.isArray(reasonsData.reasons)
        ? reasonsData.reasons.map(r => cleanText(r, 110)).filter(Boolean).slice(0, 6)
        : [],
      reasonsTitle: cleanText(reasonsData?.title || `Why ${recipientName} Is Special`, 60),
      cake: cakeData ? {
        active: true,
        styleId: cakeData.emoji || 'C1',
        wish: cleanText(cakeData.text || `Make a wish, ${recipientName}!`, 90)
      } : null,
      proposal: proposeData ? {
        active: true,
        question: cleanText(proposeData.question || `Will you be mine forever, ${recipientName}? 💍`, 100),
        celebrationMsg: cleanText(proposeData.celebrationMsg || 'Forever starts right now! 💖', 80)
      } : null,
      bouquet: bouquetData ? {
        active: true,
        bouquetId: bouquetData.emoji || 'F2',
        text: cleanText(bouquetData.text || `A bouquet of love for ${recipientName}`, 100)
      } : null,
      virtualHug: virtualHugData ? {
        active: true,
        text: cleanText(virtualHugData.text || `Sending you the warmest hug, ${recipientName}! 🤗`, 100)
      } : null,
      giftBox: (giftData && !photos.some(p => p.sourceFeature === 'giftBoxOpen')) ? {
        active: true,
        text: cleanText(giftData.text || 'A special gift for you!', 100)
      } : null,
      scratchReveal: (scratchData && !photos.some(p => p.sourceFeature === 'scratchReveal')) ? {
        active: true,
        text: cleanText(scratchData.text || "You're a Star! ✨", 100)
      } : null,
      balloonReveal: balloonRevealData ? {
        active: true,
        words: Array.isArray(balloonRevealData.words) ? balloonRevealData.words.slice(0, 6) : ['You', 'Are', 'So', 'Special'],
        banner: cleanText(balloonRevealData.banner || 'You Are So Special 💖', 70)
      } : null,
      finalSurprise: {
        text: finalMessage,
        mediaUrl: (finalData && finalData.mediaUrl && finalData.mediaUrl !== 'none')
          ? finalData.mediaUrl
          : (theme.decorAsset || '/assets/media/Final1.png')
      },
      audio: {
        musicUrl: rawMusicUrl && (allowLocalBlobs || !rawMusicUrl.startsWith('blob:')) ? rawMusicUrl : '',
        musicVolume: (musicData && musicData.volume !== undefined) ? Math.max(0.1, Math.min(1, Number(musicData.volume) || 0.7)) : 0.7,
        voiceNoteUrl: rawVoiceUrl && (allowLocalBlobs || !rawVoiceUrl.startsWith('blob:')) ? rawVoiceUrl : '',
        hasEmbedOnly
      },
      savedVideoConfig: config.videoConfig || payload.videoConfig || null
    };
  }

  const VIDEO_THEME_PRESETS = {
    auto: { label: 'Match Website', swatch: 'linear-gradient(135deg, #7b5df6, #ff7a2f)' },
    'warm-peach': {
      label: 'Warm Peach Bliss',
      swatch: 'linear-gradient(135deg, #fff7ea, #e86f6f)',
      isDark: false,
      bgTop: '#fff7ea',
      bgBottom: '#ffe4cf',
      orb1: '#f7c56e',
      orb2: '#e86f6f',
      orb3: '#d9c8e8',
      primary: '#b53232',
      secondary: '#c76810',
      accent: '#cf3e48',
      cardBg: 'rgba(255, 254, 250, 0.94)',
      cardBorder: 'rgba(181, 50, 50, 0.32)',
      textPrimary: '#2e1412',
      textSecondary: '#5e3226',
      pillBg: 'rgba(255, 255, 255, 0.93)',
      pillText: '#9e2222'
    },
    'midnight-velvet': {
      label: 'Midnight Velvet',
      swatch: 'linear-gradient(135deg, #110a24, #7b5df6)',
      isDark: true,
      bgTop: '#110a24',
      bgBottom: '#1d1038',
      orb1: '#7b5df6',
      orb2: '#ff7a2f',
      orb3: '#ff4d94',
      primary: '#ff8a5b',
      secondary: '#a78bfa',
      accent: '#ffd166',
      cardBg: 'rgba(22, 14, 44, 0.74)',
      cardBorder: 'rgba(255, 255, 255, 0.16)',
      textPrimary: '#fffaf5',
      textSecondary: '#dfd5f7',
      pillBg: 'rgba(255, 209, 102, 0.16)',
      pillText: '#ffd166'
    },
    'crimson-gold': {
      label: 'Crimson & Gold',
      swatch: 'linear-gradient(135deg, #1a0610, #d4af37)',
      isDark: true,
      bgTop: '#0b0308',
      bgBottom: '#260817',
      orb1: '#c9184a',
      orb2: '#d4af37',
      orb3: '#ff4d6d',
      primary: '#ff4d6d',
      secondary: '#f5e2a0',
      accent: '#d4af37',
      cardBg: 'rgba(26, 7, 15, 0.76)',
      cardBorder: 'rgba(212, 175, 55, 0.34)',
      textPrimary: '#fef7e6',
      textSecondary: '#f3d7df',
      pillBg: 'rgba(212, 175, 55, 0.18)',
      pillText: '#f5e2a0'
    },
    'pastel-garden': {
      label: 'Pastel Garden',
      swatch: 'linear-gradient(135deg, #fff4f8, #c2426e)',
      isDark: false,
      bgTop: '#fff4f8',
      bgBottom: '#ede0f5',
      orb1: '#f9b8cc',
      orb2: '#8ecfb0',
      orb3: '#c4a3d6',
      primary: '#ad1b52',
      secondary: '#623ce8',
      accent: '#c92a68',
      cardBg: 'rgba(255, 255, 255, 0.95)',
      cardBorder: 'rgba(173, 27, 82, 0.34)',
      textPrimary: '#290d1a',
      textSecondary: '#592940',
      pillBg: 'rgba(255, 255, 255, 0.94)',
      pillText: '#991244'
    },
    'electric-neon': {
      label: 'Electric Neon',
      swatch: 'linear-gradient(135deg, #05010d, #00f5d4)',
      isDark: true,
      bgTop: '#05010d',
      bgBottom: '#19052b',
      orb1: '#ff2d6b',
      orb2: '#00f5d4',
      orb3: '#b700ff',
      primary: '#ff4d88',
      secondary: '#00f5d4',
      accent: '#c77dff',
      cardBg: 'rgba(14, 6, 30, 0.78)',
      cardBorder: 'rgba(0, 245, 212, 0.30)',
      textPrimary: '#f7f2ff',
      textSecondary: '#d4c4f0',
      pillBg: 'rgba(255, 45, 107, 0.20)',
      pillText: '#ff80ab'
    },
    'emerald-royal': {
      label: 'Emerald & Gold',
      swatch: 'linear-gradient(135deg, #0b1a16, #d4af37)',
      isDark: true,
      bgTop: '#0b1a16',
      bgBottom: '#163029',
      orb1: '#4fa88f',
      orb2: '#d4af37',
      orb3: '#69f0ae',
      primary: '#f5e2a0',
      secondary: '#69f0ae',
      accent: '#d4af37',
      cardBg: 'rgba(14, 32, 27, 0.76)',
      cardBorder: 'rgba(212, 175, 55, 0.28)',
      textPrimary: '#fcf9f2',
      textSecondary: '#cbe3d9',
      pillBg: 'rgba(105, 240, 174, 0.15)',
      pillText: '#9ef5c7'
    },
    'ocean-aurora': {
      label: 'Ocean Aurora',
      swatch: 'linear-gradient(135deg, #061f4a, #5eead4)',
      isDark: true,
      bgTop: '#061f4a',
      bgBottom: '#0e4c6b',
      orb1: '#4aa3df',
      orb2: '#a8e6cf',
      orb3: '#ff8c69',
      primary: '#8ee7cf',
      secondary: '#ff9d7a',
      accent: '#4aa3df',
      cardBg: 'rgba(8, 34, 72, 0.74)',
      cardBorder: 'rgba(168, 230, 207, 0.28)',
      textPrimary: '#f4fbff',
      textSecondary: '#c7e4f5',
      pillBg: 'rgba(74, 163, 223, 0.22)',
      pillText: '#a8e6cf'
    }
  };

  const FONT_PRESETS = {
    auto: { label: 'Template Default' },
    modern: {
      label: 'Modern Bold',
      fontDisplay: "'Outfit', 'Poppins', sans-serif",
      fontScript: "'Dancing Script', cursive",
      fontBody: "'Inter', sans-serif"
    },
    editorial: {
      label: 'Luxury Serif',
      fontDisplay: "'Playfair Display', serif",
      fontScript: "'Great Vibes', cursive",
      fontBody: "'Inter', sans-serif"
    },
    script: {
      label: 'Romantic Script',
      fontDisplay: "'Dancing Script', cursive",
      fontScript: "'Great Vibes', cursive",
      fontBody: "'Inter', sans-serif"
    }
  };

  function createDefaultVideoConfig(baseStory, existing = null) {
    const t = baseStory.theme || OCCASION_DEFAULTS.birthday;
    const fd = baseStory.featuredDefaults || {};
    const def = {
      aspect: '9:16',
      pacing: 'balanced',
      readingMultiplier: 1.0,
      transitionStyle: 'crossfade',
      transitionDurationSec: 0.6,
      photoLayout: 'auto',
      themePreset: 'auto',
      colorGrade: 'natural',
      exportQuality: '1080p30',
      fontPreset: 'auto',
      particleStyle: 'auto',
      sceneOrder: null,
      sceneDurations: {},
      featured: {
        curtainEnabled: Boolean(fd.curtainEnabled),
        curtainStyle: fd.curtainStyle || 'royal-crimson',
        curtainLabel: fd.curtainLabel || '',
        countdownEnabled: Boolean(fd.countdownEnabled),
        fireworks: Boolean(fd.fireworks),
        flowerRain: fd.flowerRain || 'auto',
        flyingSwans: Boolean(fd.flyingSwans),
        floatingBalloons: Boolean(fd.floatingBalloons),
        assembleHeart: Boolean(fd.assembleHeart),
        assembleHeartMsg: fd.assembleHeartMsg || `Every piece of my heart belongs to you, ${baseStory.recipientName || 'Love'} 💖`
      },
      customColors: {
        enabled: false,
        primary: sanitizeColorHex(t.primary) || '#7b5df6',
        accent: sanitizeColorHex(t.accent) || '#ff7a2f',
        bgTop: sanitizeColorHex(t.bgTop) || '#110a24',
        bgBottom: sanitizeColorHex(t.bgBottom) || '#1d1038',
        isDark: Boolean(t.isDark)
      },
      sceneToggles: {
        intro: true,
        openingMsg: Boolean(baseStory.openingSubtitle),
        story: Boolean(baseStory.storyText),
        photos: (baseStory.photos || []).length > 0,
        letter: Boolean(baseStory.letterText),
        reasons: (baseStory.reasons || []).length > 0,
        cake: Boolean(baseStory.cake?.active),
        proposal: Boolean(baseStory.proposal?.active),
        bouquet: Boolean(baseStory.bouquet?.active),
        hug: Boolean(baseStory.virtualHug?.active),
        balloons: Boolean(baseStory.balloonReveal?.active),
        finale: true,
        outro: true
      },
      overrides: {
        eyebrow: baseStory.festivalName ? `${baseStory.festivalName.toUpperCase()} SURPRISE` : t.eyebrow,
        recipientName: baseStory.recipientName || 'Someone Special',
        occasionLabel: t.occasionLabel,
        senderName: baseStory.senderName || '',
        emblem: t.emblem || '✨',
        showIntroPetals: true,
        openingSubtitle: baseStory.openingSubtitle || '',
        storyTitle: baseStory.storyTitle || 'Our Story',
        storyText: baseStory.storyText || '',
        photos: (baseStory.photos || []).map(p => ({ ...p })),
        letterSalutation: `Dearest ${baseStory.recipientName || 'Friend'},`,
        letterText: baseStory.letterText || '',
        letterSignoff: baseStory.senderName ? `Forever yours, ${baseStory.senderName}` : 'With all my heart ✨',
        reasonsTitle: baseStory.reasonsTitle || `Why ${baseStory.recipientName} Is Special`,
        reasons: [...(baseStory.reasons || [])],
        cakeStyleId: baseStory.cake?.styleId || 'C1',
        cakeWish: baseStory.cake?.wish || `Happy Birthday ${baseStory.recipientName || ''}!`,
        proposalQuestion: baseStory.proposal?.question || `Will you be mine forever, ${baseStory.recipientName || ''}? 💍`,
        proposalCelebrationMsg: baseStory.proposal?.celebrationMsg || 'Forever starts right now! 💖',
        bouquetId: baseStory.bouquet?.bouquetId || 'F2',
        bouquetText: baseStory.bouquet?.text || `A bouquet of love for ${baseStory.recipientName || 'you'} 🌹`,
        hugText: baseStory.virtualHug?.text || `Sending you the warmest hug, ${baseStory.recipientName || ''}! 🤗`,
        balloonWords: [...(baseStory.balloonReveal?.words || ['You', 'Are', 'So', 'Special'])],
        balloonBanner: baseStory.balloonReveal?.banner || 'You Are So Special 💖',
        finalText: baseStory.finalSurprise?.text || '',
        finalMediaUrl: baseStory.finalSurprise?.mediaUrl || '/assets/media/Final1.png',
        outroTitle: 'Experience the Interactive Surprise',
        showOutroQr: true
      },
      audio: {
        trackMode: 'auto',
        customMusicUrl: '',
        customMusicName: '',
        musicVolume: baseStory.audio?.musicVolume ?? 0.7,
        musicStartOffsetSec: 0,
        musicDelaySec: 0,
        fadeInSec: 1.1,
        fadeOutSec: 2.0,
        includeVoiceNote: Boolean(baseStory.audio?.voiceNoteUrl),
        sfxEnabled: true,
        sfxVolume: 0.22,
        customSfxCues: [],
        sfxOverrides: {}
      }
    };

    if (!existing || typeof existing !== 'object') return def;
    return {
      ...def,
      ...existing,
      featured: { ...def.featured, ...(existing.featured || {}) },
      customColors: { ...def.customColors, ...(existing.customColors || {}) },
      sceneToggles: { ...def.sceneToggles, ...(existing.sceneToggles || {}) },
      sceneOrder: Array.isArray(existing.sceneOrder) ? [...existing.sceneOrder] : def.sceneOrder,
      sceneDurations: (existing.sceneDurations && typeof existing.sceneDurations === 'object') ? { ...existing.sceneDurations } : {},
      overrides: {
        ...def.overrides,
        ...(existing.overrides || {}),
        photos: Array.isArray(existing.overrides?.photos) ? existing.overrides.photos.map(p => ({ ...p })) : def.overrides.photos,
        reasons: Array.isArray(existing.overrides?.reasons) ? [...existing.overrides.reasons] : def.overrides.reasons,
        balloonWords: Array.isArray(existing.overrides?.balloonWords) ? [...existing.overrides.balloonWords] : def.overrides.balloonWords
      },
      audio: {
        ...def.audio,
        ...(existing.audio || {}),
        customSfxCues: Array.isArray(existing.audio?.customSfxCues) ? existing.audio.customSfxCues.map(c => ({ ...c })) : [],
        sfxOverrides: (existing.audio?.sfxOverrides && typeof existing.audio.sfxOverrides === 'object') ? { ...existing.audio.sfxOverrides } : {}
      }
    };
  }

  function applyVideoConfigToStory(baseStory, vc) {
    if (!vc) return baseStory;
    const baseTheme = baseStory.theme || OCCASION_DEFAULTS.birthday;
    let theme = { ...baseTheme };

    // 1. Apply named video theme preset
    if (vc.themePreset && vc.themePreset !== 'auto' && VIDEO_THEME_PRESETS[vc.themePreset]) {
      const p = VIDEO_THEME_PRESETS[vc.themePreset];
      theme = { ...theme, ...p };
    }

    // 2. Apply custom user color overrides
    if (vc.customColors?.enabled) {
      const cc = vc.customColors;
      const isDark = Boolean(cc.isDark);
      theme.isDark = isDark;
      theme.bgTop = sanitizeColorHex(cc.bgTop) || theme.bgTop;
      theme.bgBottom = sanitizeColorHex(cc.bgBottom) || theme.bgBottom;
      theme.primary = sanitizeColorHex(cc.primary) || theme.primary;
      theme.accent = sanitizeColorHex(cc.accent) || theme.accent;
      theme.orb1 = theme.primary;
      theme.orb2 = theme.accent;
      theme.orb3 = theme.secondary;
      theme.cardBg = isDark ? 'rgba(18, 12, 34, 0.78)' : 'rgba(255, 255, 255, 0.94)';
      theme.cardBorder = hexToRgbaSafe(isDark ? theme.accent : theme.primary, isDark ? 0.32 : 0.32);
      theme.textPrimary = isDark ? '#fffaf5' : '#240f19';
      theme.textSecondary = isDark ? '#ded6f2' : '#572f42';
      theme.pillBg = isDark ? hexToRgbaSafe(theme.primary, 0.22) : 'rgba(255, 255, 255, 0.92)';
      theme.pillText = isDark ? theme.accent : theme.primary;
    }

    // 3. Apply font & particle overrides
    if (vc.fontPreset && vc.fontPreset !== 'auto' && FONT_PRESETS[vc.fontPreset]) {
      const fp = FONT_PRESETS[vc.fontPreset];
      theme.fontDisplay = fp.fontDisplay;
      theme.fontScript = fp.fontScript;
      theme.fontBody = fp.fontBody;
    }
    if (vc.particleStyle && vc.particleStyle !== 'auto') {
      theme.particleStyle = vc.particleStyle;
    }

    const ov = vc.overrides || {};
    const tg = vc.sceneToggles || {};

    theme.eyebrow = ov.eyebrow !== undefined ? ov.eyebrow : theme.eyebrow;
    theme.occasionLabel = ov.occasionLabel !== undefined ? ov.occasionLabel : theme.occasionLabel;
    theme.emblem = ov.emblem || theme.emblem;

    const customPhotos = Array.isArray(ov.photos) ? ov.photos.filter(p => p && p.url) : baseStory.photos;

    // Resolve audio selection
    let effectiveMusicUrl = baseStory.audio?.musicUrl || '';
    let effectiveSynthOccasion = theme.occasion;
    const mode = vc.audio?.trackMode || 'auto';
    if (mode === 'mute') {
      effectiveMusicUrl = '';
      effectiveSynthOccasion = 'mute';
    } else if (mode === 'website') {
      effectiveMusicUrl = baseStory.audio?.musicUrl || '';
    } else if (mode === 'birthday-mp3') {
      effectiveMusicUrl = '/assets/Happy Birthday short.mp3';
    } else if (mode === 'custom' && vc.audio?.customMusicUrl) {
      effectiveMusicUrl = vc.audio.customMusicUrl;
    } else if (mode.startsWith('synth-')) {
      effectiveMusicUrl = '';
      effectiveSynthOccasion = mode.replace('synth-', '');
    }

    const feat = { ...(baseStory.featuredDefaults || {}), ...(vc.featured || {}) };
    const curtainEnabled = Boolean(feat.curtainEnabled);
    const countdownEnabled = Boolean(feat.countdownEnabled);
    const introGate = (curtainEnabled && countdownEnabled)
      ? 'curtain+countdown'
      : (curtainEnabled ? 'curtain' : (countdownEnabled ? 'countdown' : (baseStory.introGateType === 'lock' ? 'lock' : '')));

    return {
      ...baseStory,
      theme,
      readingMultiplier: Math.max(0.75, Math.min(1.6, Number(vc.readingMultiplier) || 1.0)),
      transitionStyle: vc.transitionStyle || 'crossfade',
      transitionDurationSec: Math.max(0.25, Math.min(1.2, Number(vc.transitionDurationSec) || 0.6)),
      photoLayout: vc.photoLayout || 'auto',
      colorGrade: vc.colorGrade || 'natural',
      sceneOrder: Array.isArray(vc.sceneOrder) ? [...vc.sceneOrder] : null,
      sceneDurations: (vc.sceneDurations && typeof vc.sceneDurations === 'object') ? { ...vc.sceneDurations } : {},
      showIntroPetals: ov.showIntroPetals !== false,
      hasIntroLock: Boolean(curtainEnabled || countdownEnabled || baseStory.introGateType === 'lock'),
      introGateType: introGate,
      featured: feat,
      recipientName: cleanText(ov.recipientName ?? baseStory.recipientName, 48) || baseStory.recipientName,
      senderName: cleanText(ov.senderName ?? baseStory.senderName, 42),
      sceneToggles: { ...tg },
      openingSubtitle: tg.openingMsg === false ? '' : cleanText(ov.openingSubtitle ?? baseStory.openingSubtitle, 260),
      storyTitle: cleanText(ov.storyTitle ?? baseStory.storyTitle, 48) || 'Our Story',
      storyText: tg.story === false ? '' : cleanText(ov.storyText ?? baseStory.storyText, 440),
      photos: tg.photos === false ? [] : customPhotos.slice(0, 20),
      letterSalutation: cleanText(ov.letterSalutation || `Dearest ${ov.recipientName || baseStory.recipientName},`, 64),
      letterText: tg.letter === false ? '' : cleanText(ov.letterText ?? baseStory.letterText, 440),
      letterSignoff: cleanText(ov.letterSignoff || (ov.senderName ? `Forever yours, ${ov.senderName}` : 'With all my heart ✨'), 64),
      reasonsTitle: cleanText(ov.reasonsTitle ?? baseStory.reasonsTitle, 60),
      reasons: tg.reasons === false ? [] : (Array.isArray(ov.reasons) ? ov.reasons.map(r => cleanText(r, 110)).filter(Boolean).slice(0, 6) : baseStory.reasons),
      cake: tg.cake ? {
        active: true,
        styleId: ov.cakeStyleId || 'C1',
        wish: cleanText(ov.cakeWish || `Happy Birthday ${ov.recipientName || baseStory.recipientName}!`, 90)
      } : null,
      proposal: tg.proposal ? {
        active: true,
        question: cleanText(ov.proposalQuestion || `Will you be mine forever? 💍`, 100),
        celebrationMsg: cleanText(ov.proposalCelebrationMsg || 'Forever starts right now! 💖', 80)
      } : null,
      bouquet: tg.bouquet ? {
        active: true,
        bouquetId: ov.bouquetId || 'F2',
        text: cleanText(ov.bouquetText || `A bouquet of love for ${ov.recipientName || 'you'} 🌹`, 100)
      } : null,
      virtualHug: tg.hug ? {
        active: true,
        text: cleanText(ov.hugText || `Sending you the warmest hug! 🤗`, 100)
      } : null,
      balloonReveal: tg.balloons ? {
        active: true,
        words: Array.isArray(ov.balloonWords) && ov.balloonWords.length ? ov.balloonWords.slice(0, 6) : ['You', 'Are', 'So', 'Special'],
        banner: cleanText(ov.balloonBanner || 'You Are So Special 💖', 70)
      } : null,
      finalSurprise: tg.finale === false ? null : {
        text: cleanText(ov.finalText ?? baseStory.finalSurprise?.text, 180),
        mediaUrl: ov.finalMediaUrl || baseStory.finalSurprise?.mediaUrl || '/assets/media/Final1.png'
      },
      outro: tg.outro === false ? null : {
        title: cleanText(ov.outroTitle || 'Experience the Interactive Surprise', 64),
        showQr: ov.showOutroQr !== false
      },
      audio: {
        ...baseStory.audio,
        musicUrl: effectiveMusicUrl,
        trackMode: mode,
        synthOccasion: effectiveSynthOccasion,
        musicVolume: vc.audio?.musicVolume ?? baseStory.audio?.musicVolume ?? 0.7,
        musicStartOffsetSec: Math.max(0, Number(vc.audio?.musicStartOffsetSec) || 0),
        musicDelaySec: Math.max(0, Math.min(12, Number(vc.audio?.musicDelaySec) || 0)),
        fadeInSec: Math.max(0, Math.min(6, Number(vc.audio?.fadeInSec ?? 1.1))),
        fadeOutSec: Math.max(0, Math.min(6, Number(vc.audio?.fadeOutSec ?? 2.0))),
        voiceNoteUrl: vc.audio?.includeVoiceNote === false ? '' : (baseStory.audio?.voiceNoteUrl || ''),
        sfxEnabled: vc.audio?.sfxEnabled !== false,
        sfxVolume: vc.audio?.sfxVolume ?? 0.22,
        customSfxCues: Array.isArray(vc.audio?.customSfxCues) ? vc.audio.customSfxCues.map(c => ({ ...c })) : [],
        sfxOverrides: (vc.audio?.sfxOverrides && typeof vc.audio.sfxOverrides === 'object') ? { ...vc.audio.sfxOverrides } : {}
      }
    };
  }

  function hexToRgbaSafe(hex, alpha) {
    const clean = sanitizeColorHex(hex);
    if (!clean) return `rgba(255,255,255,${alpha})`;
    const r = parseInt(clean.slice(1, 3), 16);
    const g = parseInt(clean.slice(3, 5), 16);
    const b = parseInt(clean.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  let fontsRequested = false;
  async function ensureVideoFontsLoaded() {
    if (typeof document === 'undefined') return;
    if (!fontsRequested && !document.getElementById('greeter-video-fonts-link')) {
      fontsRequested = true;
      const link = document.createElement('link');
      link.id = 'greeter-video-fonts-link';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;700;800;900&family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Great+Vibes&family=Dancing+Script:wght@600;700&family=Inter:wght@400;500;600;700&family=Noto+Sans+Devanagari:wght@500;700&display=swap';
      document.head.appendChild(link);
    }
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise(r => setTimeout(r, 2200))
      ]);
    } catch (_) { }
  }

  global.GreeterVideoThemes = {
    OCCASION_DEFAULTS,
    TEMPLATE_OVERRIDES,
    VIDEO_THEME_PRESETS,
    FONT_PRESETS,
    resolveTheme,
    extractStoryContent,
    createDefaultVideoConfig,
    applyVideoConfigToStory,
    ensureVideoFontsLoaded
  };
})(typeof window !== 'undefined' ? window : globalThis);
