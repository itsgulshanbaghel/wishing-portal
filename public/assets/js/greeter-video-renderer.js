/**
 * Greeter Motion-Graphics Canvas Video Renderer
 * Renders smooth 30fps studio-quality Story Reels in 9:16 (1080x1920), 16:9 (1920x1080),
 * or 1:1 (1080x1080) with customizable themes, fonts, transitions, pacing, interactive scenes,
 * and branded thegreeter.in attribution.
 */
(function (global) {
  'use strict';

  const CAKE_PALETTES = {
    C1: {
      name: 'Ruby Berry',
      sponge: '#FFF9F2', spongeLeft: '#EADBC8', spongeRight: '#DFC9B2', spongeHi: '#FFFFFF',
      biscuit: '#D89B52', drip: '#FF2A7A', dripDeep: '#C91158', dripHighlight: '#FFE0EB',
      stand: '#DFBA60', standHighlight: '#FFF5D1', standDark: '#997520',
      candle: '#FFF8EC', candleStripe: '#DFBA60', pearl: '#FFD54F',
      outline: 'rgba(130, 62, 74, 0.34)', stageTint: '248, 198, 218', isDarkCake: false
    },
    C2: {
      name: 'Choco Truffle',
      sponge: '#4E240D', spongeLeft: '#351606', spongeRight: '#2B1004', spongeHi: '#70391B',
      biscuit: '#8A4B1A', drip: '#2B0E05', dripDeep: '#160602', dripHighlight: '#8D4B28',
      stand: '#C9933B', standHighlight: '#FFEAA6', standDark: '#6E4912',
      candle: '#3D1C0B', candleStripe: '#D9A74A', pearl: '#FFD166',
      outline: 'rgba(255, 224, 178, 0.22)', stageTint: '214, 168, 128', isDarkCake: true
    },
    C3: {
      name: 'Pastel Blush',
      sponge: '#FFEBF2', spongeLeft: '#F3C8D8', spongeRight: '#E5B2C6', spongeHi: '#FFF9FB',
      biscuit: '#E091A6', drip: '#FF5490', dripDeep: '#D6316D', dripHighlight: '#FFF0F6',
      stand: '#E89EA9', standHighlight: '#FFF0F3', standDark: '#B06270',
      candle: '#FFF0F5', candleStripe: '#FF6B9E', pearl: '#FFE082',
      outline: 'rgba(148, 56, 88, 0.36)', stageTint: '248, 188, 212', isDarkCake: false
    },
    C4: {
      name: 'Rainbow Party',
      sponge: '#F7F9FF', spongeLeft: '#D6E0FA', spongeRight: '#C4D2F4', spongeHi: '#FFFFFF',
      biscuit: '#F9C74F', drip: '#FF1744', dripDeep: '#C50E32', dripHighlight: '#FFD6DD',
      stand: '#F4C430', standHighlight: '#FFF6A9', standDark: '#C98A00',
      candle: '#F8FAFF', candleStripe: '#2979FF', pearl: '#FFD54F',
      outline: 'rgba(65, 86, 152, 0.34)', stageTint: '198, 214, 250', isDarkCake: false
    },
    C5: {
      name: 'Royal Velvet',
      sponge: '#3E1547', spongeLeft: '#290B30', spongeRight: '#200726', spongeHi: '#622770',
      biscuit: '#7B2CBF', drip: '#8E24AA', dripDeep: '#58116D', dripHighlight: '#DFAAEB',
      stand: '#9C84C4', standHighlight: '#EDE7F6', standDark: '#5E35B1',
      candle: '#EDE7F6', candleStripe: '#AB47BC', pearl: '#E0AAFF',
      outline: 'rgba(233, 213, 255, 0.25)', stageTint: '196, 168, 238', isDarkCake: true
    },
    C6: {
      name: 'Caramel Crunch',
      sponge: '#DDA059', spongeLeft: '#BA7C35', spongeRight: '#A36824', spongeHi: '#F3C181',
      biscuit: '#9C5E1A', drip: '#E67E00', dripDeep: '#B35900', dripHighlight: '#FFE082',
      stand: '#DDA059', standHighlight: '#FFF3D0', standDark: '#9E6715',
      candle: '#FFF4D6', candleStripe: '#E67E00', pearl: '#FFE082',
      outline: 'rgba(110, 62, 16, 0.34)', stageTint: '245, 202, 146', isDarkCake: false
    }
  };

  // Easing functions
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInCubic = (t) => Math.pow(clamp01(t), 3);
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
  const easeInOutCubic = (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  };
  const easeOutExpo = (t) => {
    const x = clamp01(t);
    return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
  };
  const easeOutBack = (t) => {
    const x = clamp01(t);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };

  function resolveDimensions(aspect) {
    if (aspect === '16:9') return { width: 1920, height: 1080, isLandscape: true, isSquare: false };
    if (aspect === '1:1') return { width: 1080, height: 1080, isLandscape: false, isSquare: true };
    return { width: 1080, height: 1920, isLandscape: false, isSquare: false };
  }

  function hexToRgba(hex, alpha) {
    if (!hex || typeof hex !== 'string') return `rgba(255,255,255,${alpha})`;
    const clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      return `rgba(${r},${g},${b},${alpha})`;
    }
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return `rgba(${r},${g},${b},${alpha})`;
    }
    return `rgba(255,255,255,${alpha})`;
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth, maxLines = 8) {
    if (!text) return [];
    const words = String(text).replace(/\r/g, '').split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';

    for (let i = 0; i < words.length; i++) {
      const test = current ? `${current} ${words[i]}` : words[i];
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = words[i];
        // Break oversized single token if needed
        while (ctx.measureText(current).width > maxWidth && current.length > 4) {
          let cut = current.length - 1;
          while (cut > 2 && ctx.measureText(current.slice(0, cut) + '…').width > maxWidth) cut--;
          lines.push(current.slice(0, cut) + '…');
          current = '';
          break;
        }
        if (lines.length >= maxLines) break;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    if (lines.length >= 2) {
      const tail = lines[lines.length - 1].trim();
      const hasAlphaNum = /[\p{L}\p{N}]/u.test(tail);
      if (tail && !hasAlphaNum && tail.length <= 6) {
        lines[lines.length - 2] = `${lines[lines.length - 2]} ${tail}`;
        lines.pop();
      }
    }
    if (lines.length === maxLines && words.length > 0) {
      const last = lines[maxLines - 1];
      if (!last.endsWith('…') && words.join(' ').length > lines.join(' ').length) {
        lines[maxLines - 1] = last.slice(0, Math.max(4, last.length - 2)) + '…';
      }
    }
    return lines;
  }

  const _graphemeSeg = (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function')
    ? new Intl.Segmenter('en', { granularity: 'grapheme' })
    : null;

  function segmentGraphemes(str) {
    if (!str) return [];
    if (_graphemeSeg) return Array.from(_graphemeSeg.segment(String(str)), s => s.segment);
    return Array.from(String(str));
  }

  function splitTextIntoBeats(text, maxWordsPerBeat = 15) {
    const clean = String(text || '').replace(/\r/g, '').replace(/\s+/g, ' ').trim();
    if (!clean) return [''];
    const rawSents = clean
      .replace(/([.!?।]+)\s+/g, '$1\n')
      .split(/\n+/)
      .map(s => s.trim())
      .filter(Boolean);

    const beats = [];
    rawSents.forEach((sent) => {
      const words = sent.split(/\s+/).filter(Boolean);
      if (words.length <= maxWordsPerBeat + 3) {
        beats.push(sent);
        return;
      }
      // Break overly long sentences gently along clauses or word chunks
      const clauses = sent.replace(/([,;—–]+)\s+/g, '$1\n').split(/\n+/).map(s => s.trim()).filter(Boolean);
      let acc = '';
      clauses.forEach((cl) => {
        const cand = acc ? `${acc} ${cl}` : cl;
        if (cand.split(/\s+/).length <= maxWordsPerBeat) {
          acc = cand;
        } else {
          if (acc) beats.push(acc);
          const cw = cl.split(/\s+/).filter(Boolean);
          if (cw.length <= maxWordsPerBeat) {
            acc = cl;
          } else {
            for (let i = 0; i < cw.length; i += maxWordsPerBeat) {
              beats.push(cw.slice(i, i + maxWordsPerBeat).join(' '));
            }
            acc = '';
          }
        }
      });
      if (acc) beats.push(acc);
    });
    return beats.length ? beats : [clean];
  }

  function resolveBeatTimeline(beats, p, startOffset = 0) {
    if (!beats || beats.length <= 1) {
      return { beatIdx: 0, totalBeats: 1, beatText: beats?.[0] || '', beatP: clamp01((p - startOffset) / Math.max(0.1, 1 - startOffset)), isLast: true };
    }
    const np = clamp01((p - startOffset) / Math.max(0.1, 1 - startOffset));
    const weights = beats.map(b => Math.max(5, String(b).trim().split(/\s+/).length + 3));
    const totalW = weights.reduce((a, b) => a + b, 0) || 1;
    let cursor = 0;
    for (let i = 0; i < beats.length; i++) {
      const span = weights[i] / totalW;
      if (np <= cursor + span || i === beats.length - 1) {
        return {
          beatIdx: i,
          totalBeats: beats.length,
          beatText: beats[i],
          beatP: clamp01((np - cursor) / Math.max(0.01, span)),
          isLast: i === beats.length - 1
        };
      }
      cursor += span;
    }
    return { beatIdx: beats.length - 1, totalBeats: beats.length, beatText: beats[beats.length - 1], beatP: 1, isLast: true };
  }

  function drawKineticTypingBlock(ctx, text, cx, cy, maxWidth, maxLines, fontFamily, fontWeight, fontSize, lineH, theme, beatP, isLastBeat, pGlobal) {
    ctx.save();
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    const lines = wrapLines(ctx, text, maxWidth, maxLines);
    if (!lines.length) { ctx.restore(); return { linesCount: 0, lineH }; }

    const inAlpha = clamp01(beatP / 0.09);
    const outAlpha = isLastBeat ? 1 : clamp01((1 - beatP) / 0.08);
    const enterSlide = (1 - easeOutCubic(clamp01(beatP / 0.14))) * 18;
    const exitSlide = isLastBeat ? 0 : easeInCubic(clamp01((beatP - 0.91) / 0.09)) * -14;

    ctx.globalAlpha *= inAlpha * outAlpha;

    const lineSegs = lines.map(l => segmentGraphemes(l));
    const totalChars = lineSegs.reduce((acc, s) => acc + s.length, 0) || 1;
    // Snap cleanly across first 36% of beat so ~62% of every beat stays calmly legible
    const typeFrac = clamp01((beatP - 0.02) / 0.36);
    const shownCount = Math.max(1, Math.round(totalChars * typeFrac));

    const startY = cy - ((lines.length - 1) * lineH) / 2 + enterSlide + exitSlide;
    let remaining = shownCount;
    let cursorX = cx;
    let cursorY = startY;

    ctx.textBaseline = 'middle';
    for (let li = 0; li < lines.length; li++) {
      const segs = lineSegs[li];
      const fullW = ctx.measureText(lines[li]).width;
      const lineLeft = cx - fullW / 2;
      const ly = startY + li * lineH;

      const take = Math.min(segs.length, Math.max(0, remaining));
      remaining -= take;

      if (take > 0) {
        const typedStr = segs.slice(0, take).join('');
        const typedW = ctx.measureText(typedStr).width;
        cursorX = lineLeft + typedW + 5;
        cursorY = ly;

        ctx.save();
        ctx.textAlign = 'left';
        ctx.shadowColor = theme.isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(255, 255, 255, 0.92)';
        ctx.shadowBlur = theme.isDark ? 18 : 14;
        ctx.shadowOffsetY = theme.isDark ? 3 : 2;
        ctx.fillStyle = theme.textPrimary;
        ctx.fillText(typedStr, lineLeft, ly);
        ctx.restore();
      } else if (li === 0) {
        cursorX = lineLeft;
        cursorY = ly;
      }
    }

    // Crisp luminous typing cursor (`|`) visible during typing and gentle blink while reading
    const cursorFade = isLastBeat ? clamp01((0.92 - beatP) / 0.10) : outAlpha;
    if (cursorFade > 0.05) {
      const blink = typeFrac < 0.99 ? 1 : (Math.sin(pGlobal * 34) > -0.2 ? 0.9 : 0.12);
      ctx.save();
      ctx.globalAlpha *= cursorFade * blink;
      ctx.fillStyle = theme.accent;
      ctx.shadowColor = theme.accent;
      ctx.shadowBlur = 12;
      const curH = fontSize * 0.92;
      drawRoundedRectPath(ctx, cursorX, cursorY - curH / 2, 4.5, curH, 2.2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    return { linesCount: lines.length, lineH, endY: startY + (lines.length - 0.5) * lineH };
  }

  function drawImageCover(ctx, img, x, y, w, h, zoom = 1, panX = 0, panY = 0) {
    if (!img || !img.width || !img.height) return;
    const iw = img.width;
    const ih = img.height;
    const scale = Math.max(w / iw, h / ih) * zoom;
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = x + (w - dw) * 0.5 + panX * (dw - w) * 0.35;
    const dy = y + (h - dh) * 0.5 + panY * (dh - h) * 0.35;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function drawImageContain(ctx, img, x, y, w, h) {
    if (!img || !img.width || !img.height) return;
    const scale = Math.min(w / img.width, h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, x + (w - dw) * 0.5, y + (h - dh) * 0.5, dw, dh);
  }

  function getBlurredPhotoBackdrop(img, cacheMap, cacheKey) {
    if (!img || !img.width || !img.height) return null;
    if (cacheMap && cacheMap.has(cacheKey)) return cacheMap.get(cacheKey);
    try {
      const off = document.createElement('canvas');
      off.width = 180;
      off.height = 180;
      const octx = off.getContext('2d');
      if (typeof octx.filter !== 'undefined') {
        octx.filter = 'blur(12px) saturate(1.25)';
      }
      drawImageCover(octx, img, -16, -16, 212, 212, 1.1);
      if (cacheMap) cacheMap.set(cacheKey, off);
      return off;
    } catch (_) {
      return img;
    }
  }

  // CORS-safe Image Loader with same-origin proxy fallback
  function loadImageSafe(url) {
    return new Promise((resolve) => {
      if (!url || typeof url !== 'string') return resolve(null);
      const tryLoad = (src, useProxyFallback) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) { settled = true; resolve(null); }
        }, 12000);

        img.onload = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(img);
        };
        img.onerror = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (useProxyFallback && global.GreeterVideoAudio?.toProxyUrl) {
            const proxied = global.GreeterVideoAudio.toProxyUrl(url);
            if (proxied && proxied !== src) {
              tryLoad(proxied, false);
              return;
            }
          }
          resolve(null);
        };
        img.src = src;
      };
      tryLoad(url, true);
    });
  }

  async function ensureAssetsForStory(story, existingMap) {
    const assetMap = existingMap instanceof Map ? existingMap : new Map();
    const urls = new Set([
      '/assets/CLOGO.webp',
      '/assets/flowers/sakura-petal.webp',
      '/assets/flowers/blush-peony.webp',
      '/assets/flowers/magenta-peony.webp',
      '/assets/flowers/pink-dahlia.webp',
      '/assets/flowers/red-hibiscus.webp',
      '/assets/rose petal.png',
      '/assets/media/instant_camera.png',
      story.finalSurprise?.mediaUrl,
      story.theme?.decorAsset,
      story.featured?.assembleHeartImage
    ]);
    if (story.bouquet?.active) {
      urls.add(`/assets/flowers/${story.bouquet.bouquetId || 'F2'}.png`);
    }
    (story.photos || []).forEach(p => { if (p?.url) urls.add(p.url); });

    const missing = Array.from(urls).filter(u => u && !assetMap.has(u));
    await Promise.all(missing.map(async (u) => {
      const img = await loadImageSafe(u);
      if (img) assetMap.set(u, img);
    }));
    return assetMap;
  }

  async function preloadStoryAssets(story) {
    return ensureAssetsForStory(story, new Map());
  }

  /**
   * Builds deterministic storyboard scenes & synced SFX cues.
   */
  function buildStoryboard(story, pacing = 'quick') {
    const mode = pacing === 'full' ? 'full' : (pacing === 'balanced' ? 'balanced' : 'quick');
    const isQuick = mode === 'quick';
    const isBalanced = mode === 'balanced';
    const tg = story.sceneToggles || {};
    const layout = story.photoLayout || 'auto';
    const sfxScale = story.audio?.sfxEnabled === false ? 0 : Math.max(0, Number(story.audio?.sfxVolume ?? 0.22)) / 0.22;
    const rawScenes = [];

    // 1. Opening Title / Party Show Premiere Scene (Dark Room While Curtains Open -> Slow Concert Light-Up -> Side Decor First -> Show)
    if (tg.intro !== false) {
      const hasCurt = Boolean(story.featured?.curtainEnabled || story.introGateType === 'curtain' || story.introGateType === 'curtain+countdown');
      const hasCnt = Boolean(story.featured?.countdownEnabled || story.introGateType === 'countdown' || story.introGateType === 'curtain+countdown');
      const needsLongerIntro = Boolean(hasCurt && hasCnt);
      const curtainStart = (hasCurt && hasCnt) ? 0.16 : (hasCurt ? 0.04 : (hasCnt ? 0.18 : 0));
      const curtainSpan = hasCnt ? 0.24 : 0.28;
      const showOrigin = hasCurt ? (curtainStart + curtainSpan + 0.01) : curtainStart;
      const span = Math.max(0.45, 0.98 - showOrigin);
      rawScenes.push({
        type: 'intro',
        weight: needsLongerIntro ? 1.98 : (hasCurt ? 1.82 : (hasCnt ? 1.65 : 1.48)),
        sfxList: [
          {
            url: hasCurt ? 'synth:curtain-whoosh' : 'synth:show-riser',
            offsetRatio: hasCurt ? curtainStart : 0.02,
            gain: 0.25,
            label: hasCurt ? 'Curtains Parting' : 'Show Stage Riser'
          },
          { url: 'synth:lights-shimmer', offsetRatio: showOrigin + 0.03 * span, gain: 0.24, label: 'Concert Side Lights' },
          { url: 'synth:show-hit', offsetRatio: showOrigin + 0.42 * span, gain: 0.27, label: 'Show Beat 1' },
          { url: 'synth:show-hit-hi', offsetRatio: showOrigin + 0.52 * span, gain: 0.27, label: 'Show Beat 2' },
          { url: 'synth:show-fanfare', offsetRatio: showOrigin + 0.60 * span, gain: 0.30, label: 'Hero Reveal Fanfare' },
          {
            url: story.featured?.fireworks ? '/assets/sounds/crackers-mini.mp3' : '/assets/sounds/final-revel.mp3',
            offsetRatio: showOrigin + 0.62 * span,
            gain: 0.24,
            label: 'Confetti Celebration'
          }
        ]
      });
    }

    // 2. Opening Kinetic Message Scene + Dedicated Personal Story Card
    if (tg.openingMsg !== false && story.openingSubtitle) {
      rawScenes.push({
        type: 'openingMsg',
        weight: 1.0,
        text: story.openingSubtitle
      });
    }
    if (tg.story !== false && story.storyText) {
      rawScenes.push({
        type: 'story',
        weight: 1.18,
        title: story.storyTitle || 'Our Story',
        text: story.storyText,
        sfx: '/assets/sounds/letter-click.mp3',
        sfxGain: 0.14
      });
    }

    // 3. Photos Montage (respects user layout choice or auto smart grouping)
    const photos = tg.photos === false ? [] : (story.photos || []);
    if (photos.length > 0) {
      if (layout === 'polaroid' || layout === 'scratch' || layout === 'gift' || layout === 'camera' || layout === 'heart') {
        const maxSingles = isQuick ? 4 : (isBalanced ? 6 : 8);
        const typeName = layout === 'scratch'
          ? 'scratchPhoto'
          : (layout === 'gift'
            ? 'giftPhoto'
            : (layout === 'camera'
              ? 'cameraPhoto'
              : (layout === 'heart' ? 'heartPhoto' : 'photoHero')));
        const sfxPath = layout === 'gift'
          ? '/assets/sounds/gift-box.mp3'
          : (layout === 'scratch'
            ? '/assets/sounds/scratch.mp3'
            : (layout === 'camera'
              ? '/assets/sounds/letter-click.mp3'
              : (layout === 'heart' ? '/assets/sounds/unlocked.mp3' : null)));
        photos.slice(0, maxSingles).forEach((p, idx) => {
          rawScenes.push({
            type: typeName,
            weight: 1.04,
            photo: p,
            index: idx,
            sfx: sfxPath,
            sfxGain: 0.20
          });
        });
      } else if (layout === 'collage' && photos.length >= 2) {
        const maxSlides = isQuick ? 3 : (isBalanced ? 4 : 6);
        let cursor = 0;
        let slideIdx = 0;
        while (cursor < photos.length && slideIdx < maxSlides) {
          const take = (photos.length - cursor >= 3 && (photos.length - cursor !== 4)) ? 3 : 2;
          rawScenes.push({
            type: 'photoCollage',
            weight: 1.05,
            items: photos.slice(cursor, cursor + take),
            index: slideIdx
          });
          cursor += take;
          slideIdx++;
        }
      } else if (photos.length <= 4) {
        photos.forEach((p, idx) => {
          rawScenes.push({
            type: p.sourceFeature === 'scratchReveal' ? 'scratchPhoto' : (p.sourceFeature === 'giftBoxOpen' ? 'giftPhoto' : 'photoHero'),
            weight: 1.05,
            photo: p,
            index: idx,
            sfx: p.sourceFeature === 'giftBoxOpen' ? '/assets/sounds/gift-box.mp3' : (p.sourceFeature === 'scratchReveal' ? '/assets/sounds/scratch.mp3' : null),
            sfxGain: 0.20
          });
        });
      } else {
        // Group into alternating hero singles + sleek dual/triple bento collages
        let cursor = 0;
        let slideIdx = 0;
        const maxSlides = isQuick ? 4 : (isBalanced ? 5 : 7);
        while (cursor < photos.length && slideIdx < maxSlides) {
          const remainingPhotos = photos.length - cursor;
          const remainingSlides = maxSlides - slideIdx;
          if (slideIdx === 0 || remainingPhotos <= remainingSlides) {
            rawScenes.push({
              type: 'photoHero',
              weight: 0.95,
              photo: photos[cursor],
              index: cursor
            });
            cursor += 1;
          } else if (remainingPhotos >= remainingSlides * 2 + 1) {
            rawScenes.push({
              type: 'photoCollage',
              weight: 1.05,
              items: photos.slice(cursor, cursor + 3),
              index: slideIdx
            });
            cursor += 3;
          } else {
            rawScenes.push({
              type: 'photoCollage',
              weight: 1.0,
              items: photos.slice(cursor, cursor + 2),
              index: slideIdx
            });
            cursor += 2;
          }
          slideIdx++;
        }
      }
    }

    // 4. Secret Letter / Reasons Jar
    if (tg.letter !== false && story.letterText) {
      rawScenes.push({
        type: 'letter',
        weight: 1.15,
        text: story.letterText,
        sfx: '/assets/sounds/letter-click.mp3',
        sfxGain: 0.16
      });
    }
    if (tg.reasons !== false && story.reasons && story.reasons.length > 0) {
      rawScenes.push({
        type: 'reasons',
        weight: 1.15,
        title: story.reasonsTitle,
        reasons: story.reasons.slice(0, isQuick ? 3 : (isBalanced ? 4 : 5))
      });
    }

    // 5. Marquee Interactive Celebration Scenes
    if (tg.cake !== false && story.cake?.active) {
      rawScenes.push({
        type: 'cake',
        weight: 1.48,
        cake: story.cake,
        sfxList: [
          { url: 'synth:candle-blow', offsetRatio: 0.41, gain: 0.26, label: 'Candles Blown Out' },
          { url: '/assets/sounds/crackers-mini.mp3', offsetRatio: 0.47, gain: 0.24, label: 'Wish Sparklers' },
          { url: 'synth:cake-slice', offsetRatio: 0.61, gain: 0.28, label: 'Cake Cutting Slice' }
        ]
      });
    }
    if (tg.proposal !== false && story.proposal?.active) {
      rawScenes.push({
        type: 'proposal',
        weight: 1.25,
        proposal: story.proposal,
        sfx: '/assets/sounds/final-revel.mp3',
        sfxOffsetRatio: 0.48,
        sfxGain: 0.24
      });
    }
    if (tg.bouquet !== false && story.bouquet?.active) {
      rawScenes.push({
        type: 'bouquet',
        weight: 1.05,
        bouquet: story.bouquet
      });
    }
    if (tg.hug !== false && story.virtualHug?.active && (tg.hug === true || !isQuick || (!story.cake?.active && !story.proposal?.active))) {
      rawScenes.push({
        type: 'hug',
        weight: 1.0,
        hug: story.virtualHug
      });
    }
    if (tg.balloons !== false && story.balloonReveal?.active && (tg.balloons === true || !isQuick || rawScenes.length < 5)) {
      rawScenes.push({
        type: 'balloons',
        weight: 1.0,
        balloons: story.balloonReveal,
        sfx: '/assets/sounds/balloon-pop.mp3',
        sfxOffsetRatio: 0.35,
        sfxGain: 0.20
      });
    }
    if (story.giftBox?.active) {
      rawScenes.push({
        type: 'giftText',
        weight: 0.95,
        text: story.giftBox.text,
        sfx: '/assets/sounds/gift-box.mp3',
        sfxOffsetRatio: 0.25,
        sfxGain: 0.22
      });
    }

    if (story.featured?.assembleHeart && layout !== 'heart') {
      const heartImgUrl = story.featured?.assembleHeartImage || (photos[0]?.url || '');
      rawScenes.push({
        type: 'assembleHeart',
        weight: 1.16,
        photo: heartImgUrl ? { url: heartImgUrl, caption: story.featured?.assembleHeartMsg } : null,
        message: story.featured?.assembleHeartMsg || `Every piece of my heart belongs to you, ${story.recipientName} 💖`,
        sfx: '/assets/sounds/unlocked.mp3',
        sfxOffsetRatio: 0.42,
        sfxGain: 0.22
      });
    }

    // 6. Grand Finale + Branded thegreeter.in Outro Card (always included)
    if (tg.finale !== false && (story.finalSurprise?.text || story.finalSurprise?.mediaUrl)) {
      rawScenes.push({
        type: 'finale',
        weight: 1.1,
        finale: story.finalSurprise,
        sfx: '/assets/sounds/final-revel.mp3',
        sfxGain: 0.22
      });
    }
    rawScenes.push({
      type: 'outro',
      weight: 0.85,
      fixedDuration: isQuick ? 2.5 : (isBalanced ? 2.8 : 3.2)
    });

    // Assign stable clipId, orderKey (per-photo independent ordering), & sceneKey, then apply user's sceneOrder
    const PHOTO_TYPES = new Set(['photoHero', 'cameraPhoto', 'heartPhoto', 'scratchPhoto', 'giftPhoto', 'photoCollage']);
    let photoSlideSeq = 0;
    rawScenes.forEach((raw) => {
      const isPhoto = PHOTO_TYPES.has(raw.type);
      raw.sceneKey = isPhoto ? 'photos' : raw.type;
      raw.orderKey = isPhoto ? `photo_${photoSlideSeq}` : raw.type;
      raw.clipId = isPhoto ? `${raw.type}_${photoSlideSeq++}` : raw.type;
    });

    let orderedScenes = rawScenes;
    if (Array.isArray(story.sceneOrder) && story.sceneOrder.length > 0) {
      const introScene = rawScenes.find(s => s.type === 'intro');
      const outroScene = rawScenes.find(s => s.type === 'outro');
      const middleScenes = rawScenes
        .filter(s => s.type !== 'intro' && s.type !== 'outro')
        .map((s, origIdx) => {
          let ord = story.sceneOrder.indexOf(s.orderKey);
          if (ord === -1 && s.orderKey !== s.sceneKey) {
            ord = story.sceneOrder.indexOf(s.sceneKey);
          }
          return { s, origIdx, ord: ord === -1 ? 999 : ord };
        })
        .sort((a, b) => (a.ord !== b.ord ? a.ord - b.ord : a.origIdx - b.origIdx))
        .map(item => item.s);
      orderedScenes = [
        ...(introScene ? [introScene] : []),
        ...middleScenes,
        ...(outroScene ? [outroScene] : [])
      ];
    }

    // Content-aware calm reading timing + custom transition & user per-clip trim durations
    const targetTotal = isQuick ? 28.0 : (isBalanced ? 44.0 : 60.0);
    const transitionSec = Math.max(0.25, Math.min(1.2, Number(story.transitionDurationSec) || 0.60));
    const paceMult = isQuick ? 0.78 : (isBalanced ? 1.0 : 1.32);
    const readMult = Math.max(0.75, Math.min(1.6, Number(story.readingMultiplier) || 1.0));
    const customDurs = story.sceneDurations || {};

    const wordCount = (str) => String(str || '').trim().split(/\s+/).filter(Boolean).length;
    const minDurForScene = (raw) => {
      if (raw.fixedDuration) return raw.fixedDuration * readMult;
      const baseFloor = (isQuick ? 2.9 : (isBalanced ? 3.8 : 4.7)) * readMult;
      let words = 0;
      if (raw.type === 'openingMsg') words = wordCount(raw.text);
      else if (raw.type === 'story') words = wordCount(raw.text) + wordCount(raw.title) + 5;
      else if (raw.type === 'letter') words = wordCount(raw.text) + 6;
      else if (raw.type === 'reasons') words = (raw.reasons || []).reduce((n, r) => n + wordCount(r), 0) + 4;
      else if (raw.type === 'proposal') words = wordCount(raw.proposal?.question) + wordCount(raw.proposal?.celebrationMsg);
      else if (raw.type === 'cake') words = wordCount(raw.cake?.wish) + 9;
      else if (raw.type === 'intro') words = 9;
      else if (raw.type === 'balloons') words = (raw.balloons?.words?.length || 4) * 2 + wordCount(raw.balloons?.banner);
      else if (raw.type === 'giftText') words = wordCount(raw.text) + 4;
      else if (raw.type === 'finale') words = wordCount(raw.finale?.text) + 4;
      else if (raw.type === 'bouquet') words = wordCount(raw.bouquet?.text) + 3;
      else if (raw.type === 'hug') words = wordCount(raw.hug?.text) + 3;
      else if (raw.type === 'assembleHeart') words = wordCount(raw.message) + 4;
      else if (raw.sceneKey === 'photos') words = wordCount(raw.photo?.caption) + 3;
      const readNeeded = (2.1 + words * 0.38 * paceMult) * readMult;
      const cap = (raw.type === 'story' || raw.type === 'letter') ? 16.5 : 10.5;
      return Math.max(baseFloor, Math.min(cap, readNeeded));
    };

    const mins = orderedScenes.map(minDurForScene);
    const hasCustomDur = orderedScenes.map(s => Number.isFinite(Number(customDurs[s.clipId])) && Number(customDurs[s.clipId]) >= 1.5);
    const minSum = mins.reduce((a, b) => a + b, 0);
    const lockedSum = orderedScenes.reduce((acc, s, idx) => {
      if (hasCustomDur[idx]) return acc + Math.max(1.8, Math.min(15.0, Number(customDurs[s.clipId])));
      if (s.fixedDuration) return acc + s.fixedDuration * readMult;
      return acc;
    }, 0);
    const flexWeight = orderedScenes.reduce((acc, s, idx) => acc + ((s.fixedDuration || hasCustomDur[idx]) ? 0 : s.weight), 0) || 1;
    const flexCount = orderedScenes.filter((s, idx) => !s.fixedDuration && !hasCustomDur[idx]).length;
    const desiredSumOfDurations = Math.max(minSum, (targetTotal * readMult) + (orderedScenes.length - 1) * transitionSec);
    const flexBudget = Math.max(flexCount * 2.8, desiredSumOfDurations - lockedSum);

    let cursorSec = 0;
    const scenes = [];
    const sfxCues = [];
    const sfxOverrides = story.audio?.sfxOverrides || {};
    const customSfxCues = Array.isArray(story.audio?.customSfxCues) ? story.audio.customSfxCues : [];

    orderedScenes.forEach((raw, idx) => {
      const scaled = (raw.weight / flexWeight) * flexBudget;
      const maxCap = raw.type === 'intro' ? (isQuick ? 6.2 : (isBalanced ? 7.4 : 8.6)) : ((raw.type === 'story' || raw.type === 'letter') ? 16.5 : 10.5);
      const explicitDur = hasCustomDur[idx] ? Math.max(1.8, Math.min(15.0, Number(customDurs[raw.clipId]))) : null;
      const dur = explicitDur !== null
        ? explicitDur
        : (raw.fixedDuration ? mins[idx] : Math.max(mins[idx], Math.min(maxCap, scaled)));

      const startSec = idx === 0 ? 0 : Math.max(0, cursorSec - transitionSec);
      const endSec = startSec + dur;

      if (Array.isArray(raw.sfxList) && sfxScale > 0) {
        raw.sfxList.forEach((item, sIdx) => {
          if (!item || !item.url) return;
          const cueId = `${raw.clipId}_sfx_${sIdx}`;
          const ov = sfxOverrides[cueId];
          if (ov && ov.muted) return;
          const offset = item.offsetRatio !== undefined ? dur * item.offsetRatio : 0.22;
          const tVal = (ov && typeof ov.timeSec === 'number') ? ov.timeSec : (startSec + offset);
          sfxCues.push({
            cueId,
            isCustom: false,
            timeSec: Math.max(0.02, tVal),
            url: (ov && ov.url) || item.url,
            gain: ((ov && typeof ov.gain === 'number') ? ov.gain : (item.gain || 0.22)) * sfxScale,
            label: (ov && ov.label) || item.label || ''
          });
        });
      } else if (raw.sfx && sfxScale > 0) {
        const cueId = `${raw.clipId}_sfx_0`;
        const ov = sfxOverrides[cueId];
        if (!ov || !ov.muted) {
          const offset = raw.sfxOffsetRatio ? dur * raw.sfxOffsetRatio : 0.22;
          const tVal = (ov && typeof ov.timeSec === 'number') ? ov.timeSec : (startSec + offset);
          sfxCues.push({
            cueId,
            isCustom: false,
            timeSec: Math.max(0.02, tVal),
            url: (ov && ov.url) || raw.sfx,
            gain: ((ov && typeof ov.gain === 'number') ? ov.gain : (raw.sfxGain || 0.22)) * sfxScale,
            label: (ov && ov.label) || raw.sfxLabel || ''
          });
        }
      }

      scenes.push(Object.assign({}, raw, {
        index: idx,
        startSec,
        endSec,
        durationSec: dur,
        isCustomDuration: explicitDur !== null
      }));
      cursorSec = endSec;
    });

    const totalDurationSec = scenes.length > 0 ? scenes[scenes.length - 1].endSec : 18;
    if (sfxScale > 0 && customSfxCues.length > 0) {
      customSfxCues.forEach((c) => {
        if (!c || !c.url || c.muted) return;
        sfxCues.push({
          cueId: c.id || `csfx_${sfxCues.length}`,
          isCustom: true,
          timeSec: Math.max(0.02, Math.min(totalDurationSec - 0.12, Number(c.timeSec) || 0)),
          url: c.url,
          gain: Math.max(0.05, Number(c.gain || 0.28)) * sfxScale,
          label: c.label || 'Custom SFX'
        });
      });
    }
    sfxCues.sort((a, b) => a.timeSec - b.timeSec);
    return { scenes, totalDurationSec, transitionSec, sfxCues };
  }

  /**
   * Persistent particle field deterministic by time (for scrubbing & exact frame rendering).
   */
  function createParticleSeed(count, style) {
    const items = [];
    const emojisByStyle = {
      confetti: ['✨', '🎉', '🎊', '⭐', '💫'],
      petals: ['🌸', '🌹', '✨', '💖'],
      stardust: ['✨', '⭐', '💫', '🌟'],
      hearts: ['💖', '💕', '✨', '❤️'],
      fireflies: ['✨', '🪔', '🌟', '💫'],
      bubbles: ['🫧', '✨', '🐚', '⭐'],
      rain_glow: ['💧', '✨', '🕊️', '🤍']
    };
    const pool = emojisByStyle[style] || emojisByStyle.stardust;

    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 1.5) * 29431.123;
      const s3 = Math.sin(i * 39.425 + 4.2) * 19283.741;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);
      items.push({
        x: r1,
        y: r2,
        speed: 0.03 + r3 * 0.06,
        size: 3 + (i % 5) * 2.4,
        phase: r1 * Math.PI * 2,
        drift: (r2 - 0.5) * 0.04,
        depth: i % 3, // 0=far orb, 1=mid spark, 2=accent shape
        symbol: pool[i % pool.length],
        colorIdx: i % 3
      });
    }
    return items;
  }

  /**
   * Draws multi-layered living mesh gradient + subtle bokeh + particles.
   */
  function drawLivingBackdrop(ctx, width, height, tSec, theme, particles, assets) {
    // 1. Rich deep gradient base
    const baseGrad = ctx.createLinearGradient(0, 0, width * 0.3, height);
    baseGrad.addColorStop(0, theme.bgTop);
    baseGrad.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Three slowly orbiting gradient mesh orbs
    const orbs = [
      { cx: width * (0.22 + 0.14 * Math.sin(tSec * 0.35)), cy: height * (0.20 + 0.10 * Math.cos(tSec * 0.28)), r: Math.max(width, height) * 0.48, c: theme.orb1, a: theme.isDark ? 0.36 : 0.30 },
      { cx: width * (0.78 + 0.14 * Math.cos(tSec * 0.31)), cy: height * (0.45 + 0.12 * Math.sin(tSec * 0.24)), r: Math.max(width, height) * 0.44, c: theme.orb2, a: theme.isDark ? 0.32 : 0.28 },
      { cx: width * (0.45 + 0.16 * Math.sin(tSec * 0.22 + 2.0)), cy: height * (0.82 + 0.09 * Math.cos(tSec * 0.33)), r: Math.max(width, height) * 0.46, c: theme.orb3, a: theme.isDark ? 0.26 : 0.24 }
    ];

    ctx.save();
    ctx.globalCompositeOperation = theme.isDark ? 'screen' : 'multiply';
    if (!theme.isDark) ctx.globalCompositeOperation = 'source-over';
    orbs.forEach(o => {
      const rg = ctx.createRadialGradient(o.cx, o.cy, 0, o.cx, o.cy, o.r);
      rg.addColorStop(0, hexToRgba(o.c, o.a));
      rg.addColorStop(0.55, hexToRgba(o.c, o.a * 0.35));
      rg.addColorStop(1, hexToRgba(o.c, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, width, height);
    });
    ctx.restore();

    // 3. Subtle diagonal studio sheen ray
    ctx.save();
    const rayX = width * (0.3 + 0.4 * ((tSec * 0.05) % 1));
    const rayGrad = ctx.createLinearGradient(rayX - width * 0.4, 0, rayX + width * 0.4, height);
    rayGrad.addColorStop(0, 'rgba(255,255,255,0)');
    rayGrad.addColorStop(0.5, theme.isDark ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.22)');
    rayGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rayGrad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    // 4. Persistent parallax bokeh & botanical/sparkle particles
    const petalImg = assets?.get('/assets/flowers/sakura-petal.webp') || assets?.get('/assets/rose petal.png');
    const paletteCols = [theme.primary, theme.secondary, theme.accent];

    if (theme.particleStyle !== 'none') {
      particles.forEach(p => {
        const yNorm = ((p.y - tSec * p.speed) % 1 + 1) % 1;
        const xNorm = ((p.x + Math.sin(tSec * 0.9 + p.phase) * 0.025 + tSec * p.drift) % 1 + 1) % 1;
        const px = xNorm * width;
        const py = yNorm * height;
        const twinkle = 0.45 + 0.55 * Math.sin(tSec * 2.4 + p.phase);
        const col = paletteCols[p.colorIdx];

        ctx.save();
        if (p.depth === 0) {
          // Soft bokeh glow orb
          const r = p.size * 4.2;
          const g = ctx.createRadialGradient(px, py, 0, px, py, r);
          g.addColorStop(0, hexToRgba(col, 0.28 * twinkle));
          g.addColorStop(1, hexToRgba(col, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.depth === 1 && theme.particleStyle === 'petals' && petalImg) {
          ctx.globalAlpha = 0.52 * twinkle;
          ctx.translate(px, py);
          ctx.rotate(tSec * 0.8 + p.phase);
          const s = p.size * 3.8;
          ctx.drawImage(petalImg, -s / 2, -s / 2, s, s);
        } else if (p.depth === 1 && theme.particleStyle === 'hearts') {
          ctx.globalAlpha = 0.62 * twinkle;
          ctx.fillStyle = col;
          ctx.translate(px, py);
          const s = p.size * 0.95;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.6);
          ctx.bezierCurveTo(-s * 1.4, -s * 0.4, -s * 0.6, -s * 1.5, 0, -s * 0.5);
          ctx.bezierCurveTo(s * 0.6, -s * 1.5, s * 1.4, -s * 0.4, 0, s * 0.6);
          ctx.fill();
        } else if (p.depth === 1 && theme.particleStyle === 'bubbles') {
          ctx.globalAlpha = 0.48 * twinkle;
          ctx.strokeStyle = theme.isDark ? '#ffffff' : col;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(px, py, p.size * 1.6, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.depth === 1 && theme.particleStyle === 'rain_glow') {
          ctx.globalAlpha = 0.45 * twinkle;
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - 4, py + p.size * 3.4);
          ctx.stroke();
        } else if (p.depth === 2 && theme.particleStyle === 'confetti') {
          ctx.globalAlpha = 0.65 * twinkle;
          ctx.translate(px, py);
          ctx.rotate(tSec * 1.8 + p.phase);
          ctx.fillStyle = col;
          ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
        } else {
          // Crisp starlight 4-point sparkle (mode-aware contrast so light themes stay vivid!)
          ctx.globalAlpha = theme.isDark ? 0.72 * twinkle : 0.78 * twinkle;
          ctx.fillStyle = theme.isDark
            ? (theme.particleStyle === 'fireflies' ? '#ffe082' : '#ffffff')
            : (p.colorIdx === 0 ? theme.primary : col);
          ctx.translate(px, py);
          const r = p.size * 1.25;
          ctx.beginPath();
          ctx.moveTo(0, -r * 1.4);
          ctx.quadraticCurveTo(0, 0, r * 1.4, 0);
          ctx.quadraticCurveTo(0, 0, 0, r * 1.4);
          ctx.quadraticCurveTo(0, 0, -r * 1.4, 0);
          ctx.quadraticCurveTo(0, 0, 0, -r * 1.4);
          ctx.fill();
        }
        ctx.restore();
      });
    }

    // 5. Subtle outer vignette for cinematic focus
    const vig = ctx.createRadialGradient(
      width * 0.5, height * 0.5, Math.min(width, height) * 0.35,
      width * 0.5, height * 0.5, Math.max(width, height) * 0.78
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, theme.isDark ? 'rgba(0,0,0,0.44)' : 'rgba(65,18,40,0.16)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  /**
   * Draws a refined frosted glass card with specular top edge & shimmer sweep.
   */
  function drawGlassCard(ctx, x, y, w, h, radius, theme, shimmerProgress = -1) {
    ctx.save();
    ctx.shadowColor = theme.isDark ? 'rgba(0, 0, 0, 0.48)' : 'rgba(55, 16, 36, 0.16)';
    ctx.shadowBlur = theme.isDark ? 46 : 36;
    ctx.shadowOffsetY = theme.isDark ? 20 : 14;

    drawRoundedRectPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();

    // Inner specular top glow
    ctx.shadowColor = 'transparent';
    ctx.clip();
    const topGlow = ctx.createLinearGradient(x, y, x, y + h);
    topGlow.addColorStop(0, theme.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.75)');
    topGlow.addColorStop(0.28, 'rgba(255,255,255,0)');
    topGlow.addColorStop(1, theme.isDark ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.03)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(x, y, w, h);

    // Optional diagonal light sweep
    if (shimmerProgress >= 0 && shimmerProgress <= 1) {
      const sx = lerp(x - w * 0.5, x + w * 1.4, shimmerProgress);
      const sg = ctx.createLinearGradient(sx - 120, y, sx + 120, y + h);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, theme.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.45)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();

    // Crisp hairline border
    ctx.save();
    drawRoundedRectPath(ctx, x, y, w, h, radius);
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = theme.isDark ? 2.5 : 2.8;
    ctx.stroke();
    ctx.restore();
  }

  function drawPillBadge(ctx, text, cx, cy, theme, fontSize = 26, alpha = 1) {
    if (!text) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = `700 ${fontSize}px ${theme.fontBody}`;
    const padX = fontSize * 1.15;
    const padY = fontSize * 0.55;
    const tw = ctx.measureText(text).width;
    const bw = tw + padX * 2;
    const bh = fontSize + padY * 2;

    ctx.shadowColor = theme.isDark ? 'rgba(0, 0, 0, 0.42)' : 'rgba(55, 16, 36, 0.14)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    drawRoundedRectPath(ctx, cx - bw / 2, cy - bh / 2, bw, bh, bh / 2);
    ctx.fillStyle = theme.isDark ? theme.pillBg : (theme.pillBg || 'rgba(255, 255, 255, 0.94)');
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = hexToRgba(theme.isDark ? theme.accent : (theme.primary || theme.accent), theme.isDark ? 0.52 : 0.45);
    ctx.lineWidth = theme.isDark ? 2 : 2.4;
    ctx.stroke();

    ctx.fillStyle = theme.pillText || theme.primary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 1);
    ctx.restore();
  }

  function drawMaskedLine(ctx, line, x, y, progress, risePx = 32) {
    const p = easeOutExpo(progress);
    ctx.save();
    ctx.globalAlpha *= p;
    ctx.translate(0, (1 - p) * risePx);
    ctx.fillText(line, x, y);
    ctx.restore();
  }

  // ═══════════════════════════════════════════════════════════════
  // SCENE RENDERERS (Responsive for 9:16 Portrait, 16:9 Landscape & 1:1 Square)
  // ═══════════════════════════════════════════════════════════════

  // ═══════════════════════════════════════════════════════════════
  // REALISTIC DRAPERY CURTAINS & WEBSITE FEATURED ANIMATION LAYERS
  // ═══════════════════════════════════════════════════════════════

  const CURTAIN_PALETTES = {
    'royal-crimson': {
      deep: '#240107', mid: '#630414', light: '#a81329', spec: '#db2b48',
      trim: '#f5cc58', trimDark: '#996f12', rod: '#cfa144', glow: '#ffe18c', stars: false
    },
    'blush-silk': {
      deep: '#6b2239', mid: '#b8506e', light: '#ec8aa5', spec: '#ffd5e2',
      trim: '#fce2ea', trimDark: '#ba7f91', rod: '#e3b2be', glow: '#fff0f5', stars: false
    },
    'midnight-starlight': {
      deep: '#060314', mid: '#140c36', light: '#28186b', spec: '#543bb0',
      trim: '#e0c0ff', trimDark: '#7a52a8', rod: '#c4a8f0', glow: '#d8b4fe', stars: true
    },
    'emerald-palace': {
      deep: '#01140e', mid: '#043829', light: '#076348', spec: '#13966e',
      trim: '#fbbf24', trimDark: '#92670c', rod: '#eab308', glow: '#fde68a', stars: false
    },
    'champagne-gold': {
      deep: '#4f3a18', mid: '#8e6c38', light: '#cba76e', spec: '#f7e6bf',
      trim: '#fff7e0', trimDark: '#9e7c3e', rod: '#dfc07c', glow: '#fffbe6', stars: false
    }
  };

  function drawCurtainSide(ctx, side, width, height, openP, pal, tSec, options = {}) {
    const cx = width * 0.5;
    const isLeft = side === 'left';
    const minRetractW = options.compact ? -36 : -width * 0.03;
    const retractSpan = cx - minRetractW;
    const topX = isLeft ? (cx - retractSpan * easeInOutCubic(openP)) : (cx + retractSpan * easeInOutCubic(openP));
    const midLag = easeInOutCubic(clamp01(Math.pow(openP, 1.12)));
    const botLag = easeInOutCubic(clamp01(Math.pow(openP, 1.24)));
    const gatherPush = Math.sin(openP * Math.PI) * width * 0.048;
    const flutter = Math.sin(openP * Math.PI) * 14 * Math.sin(tSec * 4.2 + (isLeft ? 0 : 1.7));

    const waistX = isLeft
      ? (cx - retractSpan * midLag + gatherPush + flutter * 0.5)
      : (cx + retractSpan * midLag - gatherPush - flutter * 0.5);
    const botX = isLeft
      ? (cx - retractSpan * botLag + gatherPush * 0.65 + flutter)
      : (cx + retractSpan * botLag - gatherPush * 0.65 - flutter);

    const outerX = isLeft ? -16 : width + 16;
    const pleatCount = options.compact ? 7 : 11;

    ctx.save();
    // 1. Soft shadow cast by draped curtain onto stage behind it
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 44 * (1 - openP * 0.35);
    ctx.shadowOffsetX = isLeft ? 18 : -18;

    ctx.beginPath();
    ctx.moveTo(outerX, -10);
    ctx.lineTo(topX, -10);
    ctx.bezierCurveTo(topX, height * 0.25, waistX, height * 0.42, waistX, height * 0.57);
    ctx.bezierCurveTo(waistX, height * 0.72, botX, height * 0.88, botX, height + 10);
    ctx.lineTo(outerX, height + 10);
    ctx.closePath();

    ctx.fillStyle = pal.deep;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.clip();

    // 2. Volumetric cylindrical pleats that compress smoothly as the curtain bunches open
    const innerBound = isLeft ? Math.max(topX, waistX, botX) : Math.min(topX, waistX, botX);
    const totalW = Math.max(40, Math.abs(innerBound - outerX));
    const stepW = totalW / pleatCount;

    for (let i = 0; i < pleatCount; i++) {
      const f0 = i / pleatCount;
      const f1 = (i + 1) / pleatCount;
      const xStart = isLeft ? outerX + f0 * totalW : outerX - f0 * totalW;
      const xEnd = isLeft ? outerX + f1 * totalW : outerX - f1 * totalW;

      const xMin = Math.min(xStart, xEnd);
      const xMax = Math.max(xStart, xEnd);
      const g = ctx.createLinearGradient(xMin, 0, xMax, 0);
      const swayShade = 0.08 * Math.sin(openP * Math.PI + i * 0.9);
      g.addColorStop(0.00, pal.deep);
      g.addColorStop(clamp01(0.28 + swayShade), pal.mid);
      g.addColorStop(clamp01(0.54 + swayShade), pal.light);
      g.addColorStop(clamp01(0.66 + swayShade), pal.spec);
      g.addColorStop(0.86, pal.mid);
      g.addColorStop(1.00, pal.deep);

      ctx.fillStyle = g;
      ctx.fillRect(xMin - 0.5, -10, stepW + 1, height + 20);
    }

    // 3. Overhead shadow under valance + bottom velvet bounce lighting
    const vertShade = ctx.createLinearGradient(0, 0, 0, height);
    vertShade.addColorStop(0, 'rgba(0,0,0,0.48)');
    vertShade.addColorStop(0.16, 'rgba(0,0,0,0.06)');
    vertShade.addColorStop(0.62, 'rgba(255,255,255,0.04)');
    vertShade.addColorStop(1, 'rgba(0,0,0,0.44)');
    ctx.fillStyle = vertShade;
    ctx.fillRect(0, 0, width, height);

    // 4. Stitched twinkling golden stars on Midnight Starlight fabric
    if (pal.stars) {
      for (let s = 0; s < 14; s++) {
        const u = ((s * 0.37) % 0.85) + 0.08;
        const v = ((s * 0.29) % 0.78) + 0.12;
        const sx = lerp(outerX, innerBound, u);
        const sy = v * height;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(tSec * 2.8 + s * 1.4));
        ctx.fillStyle = `rgba(253, 230, 138, ${tw.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5 + (s % 2) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 5. Bullion gold inner edge trim + waist tieback strap
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(topX, -10);
    ctx.bezierCurveTo(topX, height * 0.25, waistX, height * 0.42, waistX, height * 0.57);
    ctx.bezierCurveTo(waistX, height * 0.72, botX, height * 0.88, botX, height + 10);
    ctx.strokeStyle = pal.trimDark;
    ctx.lineWidth = options.compact ? 8 : 12;
    ctx.stroke();
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = options.compact ? 4 : 6;
    ctx.stroke();

    // Tieback gold draped rope & hanging tassel fade in naturally as curtains gather open
    if (!options.compact && openP > 0.16 && openP < 0.96) {
      const tieAlpha = clamp01((openP - 0.16) / 0.20) * clamp01((0.96 - openP) / 0.15);
      const tieOuterX = isLeft ? 0 : width;
      const waistY = height * 0.57;
      ctx.save();
      ctx.globalAlpha *= tieAlpha;
      ctx.beginPath();
      ctx.moveTo(tieOuterX, waistY - 26);
      ctx.quadraticCurveTo((tieOuterX + waistX) * 0.5, waistY + 54, waistX, waistY + 2);
      ctx.strokeStyle = pal.trimDark;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = pal.trim;
      ctx.lineWidth = 6;
      ctx.stroke();

      // Hanging golden tassel
      const tasSwing = Math.sin(openP * Math.PI) * (isLeft ? -16 : 16);
      ctx.fillStyle = pal.trim;
      ctx.beginPath();
      ctx.arc(waistX, waistY + 4, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(waistX - 5, waistY + 10);
      ctx.lineTo(waistX + 5, waistY + 10);
      ctx.lineTo(waistX + 10 + tasSwing, waistY + 46);
      ctx.lineTo(waistX - 10 + tasSwing, waistY + 46);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawRealisticCurtains(ctx, width, height, openP, styleKey, tSec, labelText, theme, compact = false) {
    const pal = CURTAIN_PALETTES[styleKey] || CURTAIN_PALETTES['royal-crimson'];
    const clampedP = clamp01(openP);

    // 1. Subtle moody auditorium seam haze while velvet curtains part open into the dark concert stage
    if (!compact && clampedP < 0.96) {
      const cx = width * 0.5;
      if (clampedP <= 0.02) {
        // Darkened theater auditorium vignette over closed drapes + cozy overhead center marquee glow
        ctx.save();
        const darkMask = ctx.createRadialGradient(cx, height * 0.48, Math.min(width, height) * 0.08, cx, height * 0.48, Math.max(width, height) * 0.65);
        darkMask.addColorStop(0, 'rgba(6, 3, 14, 0.04)');
        darkMask.addColorStop(0.55, 'rgba(6, 3, 14, 0.44)');
        darkMask.addColorStop(1, 'rgba(2, 1, 8, 0.82)');
        ctx.fillStyle = darkMask;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      } else {
        const beamW = lerp(18, width * 0.42, easeOutCubic(clampedP));
        const beamAlpha = Math.sin(clampedP * Math.PI) * 0.14;
        ctx.save();
        const bg = ctx.createRadialGradient(cx, height * 0.48, 8, cx, height * 0.48, beamW * 1.1);
        bg.addColorStop(0, `rgba(110, 120, 165, ${beamAlpha.toFixed(3)})`);
        bg.addColorStop(1, 'rgba(2, 1, 8, 0)');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }

    // 2. Left & right volumetric curtain wings
    drawCurtainSide(ctx, 'left', width, height, clampedP, pal, tSec, { compact });
    drawCurtainSide(ctx, 'right', width, height, clampedP, pal, tSec, { compact });

    // 2b. Dark room outer theater shadow over closed curtains + subtle warm center seam leak right before parting
    if (!compact && clampedP < 0.28) {
      const closedAmt = clamp01(1 - clampedP / 0.28);
      const cx = width * 0.5;
      ctx.save();
      const rim = ctx.createRadialGradient(cx, height * 0.50, Math.min(width, height) * 0.05, cx, height * 0.50, Math.max(width, height) * 0.66);
      rim.addColorStop(0, 'rgba(4, 2, 10, 0.0)');
      rim.addColorStop(0.45, `rgba(4, 2, 10, ${(0.34 * closedAmt).toFixed(3)})`);
      rim.addColorStop(1, `rgba(2, 1, 8, ${(0.76 * closedAmt).toFixed(3)})`);
      ctx.fillStyle = rim;
      ctx.fillRect(0, 0, width, height);

      // Gentle vertical golden backstage seam sliver glowing right where curtains will part
      const seamPulse = 0.55 + 0.45 * Math.sin(tSec * 5.2);
      const seamA = (0.28 + 0.38 * clamp01(clampedP / 0.08)) * closedAmt * seamPulse;
      const sg = ctx.createLinearGradient(cx - 22, 0, cx + 22, 0);
      sg.addColorStop(0, 'rgba(255, 224, 130, 0)');
      sg.addColorStop(0.5, `rgba(255, 228, 150, ${seamA.toFixed(3)})`);
      sg.addColorStop(1, 'rgba(255, 224, 130, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(cx - 22, 40, 44, height - 80);
      ctx.restore();
    }

    // 3. Brass rod + sliding rings + luxury scalloped upper valance
    if (!compact) {
      const liftY = clamp01((clampedP - 0.72) / 0.28);
      const valanceOffset = -liftY * 140;
      ctx.save();
      ctx.translate(0, valanceOffset);
      ctx.globalAlpha *= (1 - liftY * 0.75);

      // Metallic rod bar flush across top of closed theater stage
      const rodGrad = ctx.createLinearGradient(0, 6, 0, 22);
      rodGrad.addColorStop(0, '#fff4c2');
      rodGrad.addColorStop(0.4, pal.rod);
      rodGrad.addColorStop(1, pal.trimDark);
      ctx.fillStyle = rodGrad;
      ctx.fillRect(0, 8, width, 12);

      // Sliding rings along the rod
      const cx = width * 0.5;
      const span = cx - width * 0.085;
      const leftInner = cx - span * easeInOutCubic(clampedP);
      const rightInner = cx + span * easeInOutCubic(clampedP);
      for (let r = 0; r < 8; r++) {
        const lx = lerp(18, leftInner, r / 7);
        const rx = lerp(width - 18, rightInner, r / 7);
        [lx, rx].forEach(pos => {
          ctx.strokeStyle = pal.trim;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(pos, 16, 8, 0, Math.PI * 2);
          ctx.stroke();
        });
      }

      // 5 Scalloped velvet valance swags (flush from top edge y=0 so nothing peeks above)
      const swags = 5;
      const sw = width / swags;
      const vGrad = ctx.createLinearGradient(0, 0, 0, 118);
      vGrad.addColorStop(0, pal.deep);
      vGrad.addColorStop(0.55, pal.mid);
      vGrad.addColorStop(1, pal.light);
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(width, 0);
      ctx.lineTo(width, 72);
      for (let i = swags - 1; i >= 0; i--) {
        ctx.quadraticCurveTo((i + 0.5) * sw, 132, i * sw, 72);
      }
      ctx.closePath();
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      ctx.fill();

      // Gold valance fringe piping
      ctx.shadowColor = 'transparent';
      ctx.beginPath();
      ctx.moveTo(0, 72);
      for (let i = 0; i < swags; i++) {
        ctx.quadraticCurveTo((i + 0.5) * sw, 132, (i + 1) * sw, 72);
      }
      ctx.strokeStyle = pal.trim;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();

      // 4. Floating emblem pill right before curtain opens
      if (clampedP < 0.22 && labelText) {
        const pillAlpha = clamp01(1 - clampedP / 0.20);
        const pulseScale = 1 + 0.04 * Math.sin(tSec * 6);
        ctx.save();
        ctx.translate(width * 0.5, height * 0.5);
        ctx.scale(pulseScale, pulseScale);
        drawPillBadge(ctx, labelText, 0, 0, {
          pillBg: 'rgba(12, 10, 22, 0.72)',
          accent: pal.trim,
          pillText: '#ffffff',
          fontBody: theme.fontBody
        }, 28, pillAlpha);
        ctx.restore();
      }
    }
  }

  function drawIntroCountdown(ctx, width, height, pSeg, countFrom, theme) {
    const numSteps = Math.max(2, countFrom || 3);
    const stepPos = clamp01(pSeg) * numSteps;
    const idx = Math.min(numSteps - 1, Math.floor(stepPos));
    const subP = stepPos - idx;
    const digit = String(numSteps - idx);
    const cx = width * 0.5;
    const cy = height * 0.5;
    const r = Math.min(width, height) * 0.16;

    ctx.save();
    // Backdrop scrim behind countdown number
    ctx.fillStyle = theme.isDark ? 'rgba(6, 4, 14, 0.55)' : 'rgba(20, 12, 32, 0.45)';
    ctx.fillRect(0, 0, width, height);

    // Expanding pulse ripple
    const ringGrow = r * (1.0 + subP * 0.55);
    ctx.strokeStyle = hexToRgba(theme.accent, 0.5 * (1 - subP));
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, ringGrow, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp sweep ring track + arc
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - subP));
    ctx.stroke();

    const pop = easeOutBack(clamp01(subP / 0.35));
    ctx.translate(cx, cy);
    ctx.scale(0.85 + 0.25 * pop, 0.85 + 0.25 * pop);
    ctx.font = `900 ${Math.round(r * 1.15)}px ${theme.fontDisplay}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = hexToRgba(theme.accent, 0.7);
    ctx.shadowBlur = 24;
    ctx.fillText(digit, 0, 4);
    ctx.restore();
  }

  function drawBotanicalFlowerRain(ctx, width, height, tSec, presetKey, assets) {
    const map = {
      sakura: ['/assets/flowers/sakura-petal.webp', '/assets/flowers/blush-peony.webp', '/assets/flowers/pink-dahlia.webp'],
      rose: ['/assets/rose petal.png', '/assets/flowers/red-hibiscus.webp', '/assets/flowers/magenta-peony.webp'],
      marigold: ['/assets/flowers/pink-dahlia.webp', '/assets/flowers/blush-peony.webp', '/assets/rose petal.png'],
      dreamy: ['/assets/flowers/sakura-petal.webp', '/assets/flowers/blush-peony.webp', '/assets/flowers/magenta-peony.webp', '/assets/flowers/pink-dahlia.webp', '/assets/flowers/red-hibiscus.webp']
    };
    const pool = map[presetKey] || map.sakura;
    const count = 20;
    for (let i = 0; i < count; i++) {
      const url = pool[i % pool.length];
      const img = assets?.get(url);
      if (!img) continue;
      const seedA = Math.sin(i * 19.31 + 1.7) * 43758.5;
      const rx = seedA - Math.floor(seedA);
      const speed = 0.08 + (i % 5) * 0.022;
      const yFrac = ((rx + tSec * speed) % 1.18) - 0.09;
      const xFrac = ((i * 0.13 + rx * 0.5 + Math.sin(tSec * 1.4 + i) * 0.035) % 1 + 1) % 1;
      const sz = (url.includes('petal') ? 38 : 48) + (i % 4) * 10;

      ctx.save();
      ctx.globalAlpha = 0.78 * Math.sin(clamp01(yFrac) * Math.PI);
      ctx.translate(xFrac * width, yFrac * height);
      ctx.rotate(tSec * (i % 2 === 0 ? 0.9 : -0.8) + i);
      if (presetKey === 'marigold') {
        ctx.filter = 'hue-rotate(42deg) saturate(1.55) brightness(1.15)';
      }
      ctx.shadowColor = 'rgba(0,0,0,0.16)';
      ctx.shadowBlur = 8;
      ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }
  }

  function drawFireworksOverlay(ctx, width, height, tSec, theme, boostAlpha = 1) {
    const shells = 5;
    const cols = theme.isDark
      ? ['#ffd166', '#ff4d88', '#00f5d4', theme.primary, theme.accent]
      : ['#b80d48', '#6b21a8', '#c2410c', '#0369a1', '#047857'];
    const tipCol = theme.isDark ? '#ffffff' : null;
    for (let s = 0; s < shells; s++) {
      const cycle = 2.6;
      const localT = ((tSec + s * 0.62) % cycle) / cycle;
      const cx = width * (0.14 + ((s * 0.21 + 0.05) % 0.76));
      const cy = height * (0.14 + ((s * 0.17) % 0.28));
      const col = cols[s % cols.length];

      ctx.save();
      if (localT < 0.24) {
        const rp = easeOutCubic(localT / 0.24);
        const ry = lerp(height * 0.65, cy, rp);
        ctx.strokeStyle = col;
        ctx.globalAlpha = (theme.isDark ? 0.85 : 0.78) * boostAlpha;
        ctx.lineWidth = theme.isDark ? 3 : 3.5;
        ctx.beginPath();
        ctx.moveTo(cx, ry + 45 * (1 - rp));
        ctx.lineTo(cx, ry);
        ctx.stroke();
      } else {
        const bp = (localT - 0.24) / 0.76;
        const fade = clamp01(1 - bp * 1.1) * boostAlpha;
        const maxR = Math.min(width, height) * (0.14 + (s % 2) * 0.04);
        const spokes = 22;
        for (let k = 0; k < spokes; k++) {
          const ang = (k / spokes) * Math.PI * 2 + s * 0.3;
          const dist = maxR * easeOutCubic(bp);
          const drop = bp * bp * 38;
          const px = cx + Math.cos(ang) * dist;
          const py = cy + Math.sin(ang) * dist + drop;
          const tx = cx + Math.cos(ang) * dist * 0.72;
          const ty = cy + Math.sin(ang) * dist * 0.72 + drop * 0.55;

          ctx.globalAlpha = fade * (theme.isDark ? 0.90 : 0.82);
          ctx.strokeStyle = col;
          ctx.lineWidth = (theme.isDark ? 2.6 : 3.4) * (1 - bp * 0.45);
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(px, py);
          ctx.stroke();

          ctx.fillStyle = tipCol || col;
          ctx.beginPath();
          ctx.arc(px, py, (theme.isDark ? 3.0 : 3.6) * (1 - bp * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  function drawFlyingSwans(ctx, width, height, tSec, theme) {
    for (let i = 0; i < 3; i++) {
      const cycle = 7.5;
      const prog = ((tSec + i * 2.4) % cycle) / cycle;
      const sx = lerp(width + 90, -90, prog);
      const sy = height * (0.14 + i * 0.12) + Math.sin(prog * Math.PI * 3 + i) * 28;
      const wing = Math.sin(tSec * 7 + i * 1.4) * 14;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.globalAlpha = 0.82 * Math.sin(clamp01(prog) * Math.PI);
      ctx.fillStyle = theme.isDark ? '#fff7ed' : '#ffffff';
      ctx.strokeStyle = theme.isDark ? hexToRgba(theme.accent, 0.75) : hexToRgba(theme.primary, 0.88);
      ctx.lineWidth = theme.isDark ? 2.5 : 3.2;
      ctx.shadowColor = hexToRgba(theme.primary, theme.isDark ? 0.35 : 0.25);
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-18, -22 + wing, -34, -8 + wing * 0.6);
      ctx.quadraticCurveTo(-12, 4, 0, 8);
      ctx.quadraticCurveTo(14, -20 + wing, 32, -10 + wing * 0.6);
      ctx.quadraticCurveTo(12, 4, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawFloatingBalloonsOverlay(ctx, width, height, tSec, theme) {
    const palettes = [
      ['#ff85a2', '#ff4d6d'],
      ['#ffd166', '#fca311'],
      ['#c77dff', '#9d4edd'],
      ['#64dfdf', '#48cae4'],
      ['#ff99c8', '#f38ba8']
    ];
    for (let i = 0; i < 6; i++) {
      const sideX = i % 2 === 0 ? (0.06 + i * 0.045) : (0.94 - (i - 1) * 0.045);
      const cycle = 8.2 + (i % 3) * 1.5;
      const p = ((tSec + i * 1.7) % cycle) / cycle;
      const bx = width * sideX + Math.sin(tSec * 1.6 + i) * 14;
      const by = lerp(height + 90, -110, p);
      const [c0, c1] = palettes[i % palettes.length];
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(Math.sin(tSec * 1.8 + i) * 0.08);
      ctx.globalAlpha = theme.isDark ? 0.56 : 0.74;
      ctx.scale(0.84, 0.84);

      const g = ctx.createLinearGradient(-34, -44, 34, 44);
      g.addColorStop(0, c0);
      g.addColorStop(1, c1);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -46);
      ctx.bezierCurveTo(23, -46, 38, -26, 38, 0);
      ctx.bezierCurveTo(38, 26, 16, 40, 3, 43);
      ctx.bezierCurveTo(2, 43, 1, 44, 0, 44);
      ctx.bezierCurveTo(-1, 44, -2, 43, -3, 43);
      ctx.bezierCurveTo(-16, 40, -38, 26, -38, 0);
      ctx.bezierCurveTo(-38, -26, -23, -46, 0, -46);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.beginPath();
      ctx.moveTo(-20, -38);
      ctx.bezierCurveTo(-10, -43, 0, -43, 6, -41);
      ctx.bezierCurveTo(3, -38, -6, -38, -16, -34);
      ctx.bezierCurveTo(-19, -32, -22, -29, -24, -25);
      ctx.bezierCurveTo(-25, -28, -23, -34, -20, -38);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = hexToRgba(c1, 0.78);
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 45);
      const sw = Math.sin(tSec * 3.4 + i) * 6;
      ctx.quadraticCurveTo(sw, 66, 0, 86);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawHeartPath(ctx, cx, cy, sz) {
    // Lush sculpted heart geometry matching website customizer SVG silhouette
    const s = sz / 248;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 90 * s);
    ctx.bezierCurveTo(cx - 35 * s, cy - 130 * s, cx - 124 * s, cy - 110 * s, cx - 124 * s, cy - 36 * s);
    ctx.bezierCurveTo(cx - 124 * s, cy + 27 * s, cx - 55 * s, cy + 74 * s, cx, cy + 118 * s);
    ctx.bezierCurveTo(cx + 55 * s, cy + 74 * s, cx + 124 * s, cy + 27 * s, cx + 124 * s, cy - 36 * s);
    ctx.bezierCurveTo(cx + 124 * s, cy - 110 * s, cx + 35 * s, cy - 130 * s, cx, cy - 90 * s);
    ctx.closePath();
  }

  function drawSparkleStar(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.18, -r * 0.18, r, 0);
    ctx.quadraticCurveTo(r * 0.18, r * 0.18, 0, r);
    ctx.quadraticCurveTo(-r * 0.18, r * 0.18, -r, 0);
    ctx.quadraticCurveTo(-r * 0.18, -r * 0.18, 0, -r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawStageSpotlights(ctx, width, height, pCard, theme) {
    const beamSweep = Math.sin(pCard * Math.PI * 1.6) * (width * 0.08);
    const beamAlpha = easeOutCubic(clamp01(pCard / 0.26));
    if (beamAlpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha *= beamAlpha;
    [
      { sx: width * 0.10, tx: width * 0.54 + beamSweep, col: theme.isDark ? '#FFE28A' : theme.primary },
      { sx: width * 0.90, tx: width * 0.46 - beamSweep, col: theme.isDark ? theme.primary : '#D97706' }
    ].forEach(({ sx, tx, col }) => {
      const grad = ctx.createLinearGradient(sx, 0, tx, height * 0.88);
      grad.addColorStop(0, hexToRgba(col, theme.isDark ? 0.34 : 0.26));
      grad.addColorStop(0.50, hexToRgba(col, theme.isDark ? 0.13 : 0.10));
      grad.addColorStop(1, hexToRgba(col, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx - 34, -20);
      ctx.lineTo(sx + 34, -20);
      ctx.lineTo(tx + width * 0.24, height * 0.96);
      ctx.lineTo(tx - width * 0.24, height * 0.96);
      ctx.closePath();
      ctx.fill();

      // Overhead brass spotlight lens flare at source corner
      const lens = ctx.createRadialGradient(sx, 26, 2, sx, 26, 46);
      lens.addColorStop(0, 'rgba(255, 252, 232, 0.92)');
      lens.addColorStop(0.35, hexToRgba(col, 0.55));
      lens.addColorStop(1, hexToRgba(col, 0));
      ctx.fillStyle = lens;
      ctx.beginPath();
      ctx.arc(sx, 26, 46, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawFestiveEdgeTrim(ctx, edgeLen, swagCount, swagDip, buntDip, swagsN, flagSteps, fW, fH, pCard, theme, seedOffset, bulbLitFrac = 1) {
    const swagW = edgeLen / swagCount;
    const colAlt = theme.isDark ? '#3B155F' : theme.accent;
    const colDeep = theme.isDark ? '#140624' : '#7C152B';

    // Layered silk theater valance swags + gold braid trim
    for (let s = 0; s < swagCount; s++) {
      const x0 = s * swagW;
      const x1 = x0 + swagW;
      const mx = (x0 + x1) / 2;
      const colMain = (s + seedOffset) % 2 === 0 ? theme.primary : colAlt;

      const sg = ctx.createLinearGradient(mx, 0, mx, swagDip);
      sg.addColorStop(0, colDeep);
      sg.addColorStop(0.65, colMain);
      sg.addColorStop(1, theme.accent);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(x0, -4);
      ctx.lineTo(x1, -4);
      ctx.quadraticCurveTo(mx, swagDip * 1.35, x0, -4);
      ctx.closePath();
      ctx.fill();

      // Subtle silk fold highlight ribs
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1.5;
      [0.32, 0.5, 0.68].forEach(f => {
        ctx.beginPath();
        ctx.moveTo(lerp(x0, x1, f), 0);
        ctx.quadraticCurveTo(mx, swagDip * 0.85, lerp(x0, x1, f + 0.04), swagDip * 0.45);
        ctx.stroke();
      });

      // Gold trim braided edge along valance curve
      ctx.strokeStyle = theme.isDark ? '#FFE28A' : '#F6C453';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.quadraticCurveTo(mx, swagDip * 1.35, x1, 0);
      ctx.stroke();
    }

    // Swagged party pennants & sequential-lit chasing marquee bulbs along golden cord
    const flagCols = theme.isDark
      ? [theme.primary, '#FFD166', theme.secondary, '#FF4D94', '#4CC9F0']
      : [theme.primary, '#F59E0B', '#7C3AED', '#E11D48', '#0EA5E9'];

    const segSpan = (edgeLen + 20) / swagsN;
    const perSwagBulbs = Math.max(1, flagSteps - 1);
    const totalBulbs = Math.max(1, swagsN * perSwagBulbs - 1);
    for (let swIdx = 0; swIdx < swagsN; swIdx++) {
      const x0 = -10 + swIdx * segSpan;
      const x1 = x0 + segSpan + 10;
      const midX = (x0 + x1) / 2;

      ctx.strokeStyle = theme.isDark ? 'rgba(255, 226, 138, 0.58)' : 'rgba(180, 95, 30, 0.48)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x0, 14);
      ctx.quadraticCurveTo(midX, buntDip, x1, 14);
      ctx.stroke();

      for (let i = 1; i < flagSteps; i++) {
        const t = i / flagSteps;
        const omt = 1 - t;
        const px = omt * omt * x0 + 2 * omt * t * midX + t * t * x1;
        const py = omt * omt * 14 + 2 * omt * t * buntDip + t * t * 14;
        const dx = 2 * omt * (midX - x0) + 2 * t * (x1 - midX);
        const dy = 2 * omt * (buntDip - 14) + 2 * t * (14 - buntDip);
        const ang = Math.atan2(dy, dx);

        const seqFrac = (swIdx * perSwagBulbs + (i - 1)) / totalBulbs;
        const bPower = bulbLitFrac >= 0.99 ? 1 : clamp01((bulbLitFrac - seqFrac * 0.72) / 0.28);

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.fillStyle = flagCols[(i + swIdx * 2 + seedOffset) % flagCols.length];
        ctx.beginPath();
        ctx.moveTo(-fW / 2, 0);
        ctx.lineTo(fW / 2, 0);
        ctx.lineTo(0, fH);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.62)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Warm chasing Broadway bulb glow (ignites bulb-by-bulb cleanly during light-up!)
        if (bPower > 0.03) {
          const twinkle = 0.52 + 0.48 * Math.sin(pCard * 22 + i * 1.9 + swIdx + seedOffset);
          const flash = bPower < 0.98 ? Math.sin(bPower * Math.PI) * 0.45 : 0;
          const lum = clamp01(bPower * twinkle + flash);
          const bg = ctx.createRadialGradient(0, -3, 1, 0, -3, 18 + flash * 14);
          bg.addColorStop(0, `rgba(255, 245, 175, ${(0.95 * lum).toFixed(2)})`);
          bg.addColorStop(1, 'rgba(255, 185, 45, 0)');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(0, -3, 18 + flash * 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(255, 251, 224, ${(0.35 + 0.65 * bPower).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(0, -3, 4.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(130, 115, 100, 0.42)';
          ctx.beginPath();
          ctx.arc(0, -3, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  function drawSideStageSconces(ctx, width, height, lightsP, pCard, theme) {
    if (lightsP <= 0.02) return;
    const isTall = height > width * 1.15;
    const sxOff = isTall ? width * 0.068 : width * 0.055;
    const ySlots = isTall ? [0.27, 0.50, 0.72] : [0.30, 0.68];

    [-1, 1].forEach((side, sIdx) => {
      const x = side < 0 ? sxOff : (width - sxOff);
      ySlots.forEach((yf, idx) => {
        const stP = clamp01((lightsP - idx * 0.16) / 0.55);
        if (stP <= 0.02) return;
        const y = height * yf;
        const fade = easeOutCubic(stP);
        const flicker = 0.85 + 0.15 * Math.sin(pCard * 18 + idx * 2.1 + sIdx * 1.3);

        ctx.save();
        ctx.globalAlpha *= fade;
        // Soft warm sconce light pool onto side stage wing wall
        const poolR = (isTall ? 115 : 135) * (0.45 + 0.55 * fade);
        const pg = ctx.createRadialGradient(x, y, 4, x, y, poolR);
        pg.addColorStop(0, `rgba(255, 224, 140, ${(0.58 * flicker).toFixed(2)})`);
        pg.addColorStop(0.45, hexToRgba(theme.accent, 0.24 * flicker));
        pg.addColorStop(1, 'rgba(255, 190, 80, 0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(x, y, poolR, 0, Math.PI * 2);
        ctx.fill();

        // Ornate brass wall sconce bracket + glowing warm lantern bulb + crystal drop
        ctx.fillStyle = '#B45309';
        ctx.beginPath();
        ctx.moveTo(x - side * 14, y - 4);
        ctx.lineTo(x + side * 4, y - 10);
        ctx.lineTo(x + side * 4, y + 10);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#FFF9DC';
        ctx.shadowColor = '#FFD166';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(x, y, 8.5 * (0.65 + 0.35 * fade), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Delicate crystal droplet hanging below sconce
        ctx.strokeStyle = 'rgba(255, 232, 165, 0.75)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y + 8);
        ctx.lineTo(x, y + 26);
        ctx.stroke();
        drawSparkleStar(ctx, x, y + 28, 7 * fade, '#FFF8D6');
        ctx.restore();
      });
    });
  }

  function drawShowCanopyHeader(ctx, width, height, pCard, theme, opts = {}) {
    const sideP = opts.sideP !== undefined ? opts.sideP : easeOutBack(clamp01(pCard / 0.18));
    const topBotP = opts.topBotP !== undefined ? opts.topBotP : easeOutBack(clamp01((pCard - 0.08) / 0.22));
    const bulbLitFrac = opts.bulbLitFrac !== undefined ? opts.bulbLitFrac : clamp01((pCard - 0.08) / 0.30);
    const cornerP = opts.cornerP !== undefined ? opts.cornerP : easeOutCubic(clamp01((pCard - 0.14) / 0.20));
    if (sideP <= 0.02 && topBotP <= 0.02) return;

    const isTall = height > width * 1.15;
    const isSquare = Math.abs(width - height) < 40;
    const slideInSide = 120 * (1 - sideP);
    const slideInTB = 120 * (1 - topBotP);

    // 1. LEFT & RIGHT Wing Draped Side Valances + Streamers APPEAR FIRST!
    const sideSwags = isTall ? 7 : 4;
    const sideDip = isTall ? 44 : (isSquare ? 42 : 52);
    const sideBunt = isTall ? 88 : (isSquare ? 78 : 94);
    const sideCordN = isTall ? 3 : 2;
    const sideSteps = isTall ? 6 : 7;
    if (sideP > 0.02) {
      ctx.save();
      ctx.globalAlpha *= clamp01(sideP * 1.2);
      ctx.translate(-slideInSide, height);
      ctx.rotate(-Math.PI / 2);
      drawFestiveEdgeTrim(
        ctx, height,
        sideSwags, sideDip, sideBunt,
        sideCordN, sideSteps, 19, 25,
        pCard, theme, 2, bulbLitFrac
      );
      ctx.restore();

      ctx.save();
      ctx.globalAlpha *= clamp01(sideP * 1.2);
      ctx.translate(width + slideInSide, 0);
      ctx.rotate(Math.PI / 2);
      drawFestiveEdgeTrim(
        ctx, height,
        sideSwags, sideDip, sideBunt,
        sideCordN, sideSteps, 19, 25,
        pCard, theme, 3, bulbLitFrac
      );
      ctx.restore();
    }

    // 2. TOP & BOTTOM Canopy Valances & Apron Garlands Appear SECOND!
    if (topBotP > 0.02) {
      ctx.save();
      ctx.globalAlpha *= clamp01(topBotP * 1.2);
      ctx.translate(0, -slideInTB);
      drawFestiveEdgeTrim(
        ctx, width,
        isTall ? 4 : 6,
        isTall ? 64 : 58,
        isTall ? 124 : 98,
        2,
        isTall ? 7 : 10,
        isTall ? 23 : 22,
        isTall ? 32 : 29,
        pCard, theme, 0, bulbLitFrac
      );
      ctx.restore();

      ctx.save();
      ctx.globalAlpha *= clamp01(topBotP * 1.2);
      ctx.translate(width, height + slideInTB);
      ctx.rotate(Math.PI);
      drawFestiveEdgeTrim(
        ctx, width,
        isTall ? 4 : 6,
        isTall ? 54 : 46,
        isTall ? 104 : 82,
        2,
        isTall ? 7 : 10,
        isTall ? 21 : 20,
        isTall ? 28 : 26,
        pCard, theme, 1, bulbLitFrac
      );
      ctx.restore();
    }

    // 3. Four Corner Golden Tieback Medallions unifying all 4 sides
    if (cornerP > 0.02) {
      const cornerOff = isTall ? 28 : 26;
      [
        [cornerOff, cornerOff],
        [width - cornerOff, cornerOff],
        [cornerOff, height - cornerOff],
        [width - cornerOff, height - cornerOff]
      ].forEach(([cxC, cyC], cIdx) => {
        ctx.save();
        ctx.globalAlpha *= cornerP;
        const rg = ctx.createRadialGradient(cxC, cyC, 2, cxC, cyC, 18);
        rg.addColorStop(0, '#FFF8D6');
        rg.addColorStop(0.55, '#F6C453');
        rg.addColorStop(1, hexToRgba(theme.primary, 0.85));
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(cxC, cyC, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        drawSparkleStar(ctx, cxC, cyC, 8 + Math.sin(pCard * 14 + cIdx) * 1.4, '#FFFDF2');
        ctx.restore();
      });
    }
  }

  function drawStarFoilBalloon(ctx, x, y, r, rot, colLight, colMid, colDark) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    // Metallic string tail
    ctx.strokeStyle = 'rgba(218, 165, 32, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.72);
    ctx.bezierCurveTo(-12, r + 34, 14, r + 68, -4, r + 102);
    ctx.stroke();

    // 4-point plump Mylar star silhouette
    const points = 4;
    const g = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.08, 0, 0, r);
    g.addColorStop(0, colLight);
    g.addColorStop(0.55, colMid);
    g.addColorStop(1, colDark);
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const ang = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.44;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Center foil crease shimmer
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.16, -r * 0.16, r * 0.12, r * 0.26, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawIntroBalloonCluster(ctx, x, y, scale, bobPhase, colMain, colHi, colShade, tilt = -0.08) {
    ctx.save();
    ctx.translate(x, y + Math.sin(bobPhase) * 10);
    ctx.rotate(tilt + Math.sin(bobPhase * 0.8) * 0.04);
    ctx.scale(scale, scale);

    ctx.strokeStyle = 'rgba(218, 165, 32, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 56);
    ctx.bezierCurveTo(-14, 92, 16, 126, -6, 164);
    ctx.stroke();

    ctx.fillStyle = colShade;
    ctx.beginPath();
    ctx.moveTo(-6, 56);
    ctx.lineTo(6, 56);
    ctx.lineTo(0, 47);
    ctx.closePath();
    ctx.fill();

    const bg = ctx.createRadialGradient(-16, -22, 6, 0, 0, 62);
    bg.addColorStop(0, colHi);
    bg.addColorStop(0.55, colMain);
    bg.addColorStop(1, colShade);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, 0, 46, 54, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.beginPath();
    ctx.ellipse(-16, -20, 9, 17, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(-20, -32, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWingPartyBouquet(ctx, side, width, height, pCard, theme) {
    const enter = easeOutBack(clamp01((pCard - 0.05) / 0.20));
    if (enter <= 0.04) return;
    const isTall = height > width * 1.15;
    const scale = (isTall ? 0.74 : 1.02) * enter;
    const liftY = (1 - enter) * 200;
    const bob = pCard * 6 + (side > 0 ? 1.5 : 0);
    const bx = side < 0
      ? (isTall ? width * 0.165 : width * 0.115)
      : (isTall ? width * 0.835 : width * 0.885);
    const by = (isTall ? height * 0.76 : height * 0.65) + liftY;

    ctx.save();
    // Swirling 3D corkscrew serpentine ribbons unfurling behind bouquet
    [
      { dx: -side * 12, len: 150, col: theme.accent, phase: 0.4 },
      { dx: side * 18, len: 125, col: theme.primary, phase: 1.9 }
    ].forEach(({ dx, len, col, phase }) => {
      ctx.strokeStyle = hexToRgba(col, 0.78);
      ctx.lineWidth = 4.2 * Math.max(0.7, scale);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let s = 0; s <= 18; s++) {
        const f = s / 18;
        const sx = bx + dx + Math.sin(f * Math.PI * 3.2 + bob * 0.6 + phase) * (14 * scale);
        const sy = by + 70 * scale - f * len * scale;
        if (s === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    });

    // Rear Golden Star Foil Balloon peeking heroically behind cluster
    drawStarFoilBalloon(
      ctx,
      bx + side * 22 * scale,
      by - 78 * scale + Math.sin(bob) * 8,
      42 * scale,
      side * 0.14 + Math.sin(bob * 0.7) * 0.05,
      '#FFF8D6', '#F4C430', '#A16207'
    );
    // Pearl White Satin Balloon
    drawIntroBalloonCluster(ctx, bx - side * 26 * scale, by - 48 * scale, scale * 0.82, bob + 1.1, '#FFF1F2', '#FFFFFF', '#E2B4BD', -side * 0.14);
    // Vibrant Jewel Primary / Violet Balloon
    drawIntroBalloonCluster(
      ctx, bx + side * 30 * scale, by - 12 * scale, scale * 0.88, bob + 2.3,
      side < 0 ? '#E11D48' : '#7C3AED', side < 0 ? '#FDA4AF' : '#DDD6FE', side < 0 ? '#881337' : '#4C1D95',
      side * 0.14
    );
    // Front Anchor Hero Balloon
    drawIntroBalloonCluster(
      ctx, bx, by + 16 * scale, scale * 1.0, bob,
      side < 0 ? theme.primary : theme.accent, '#FFE4EC', theme.isDark ? '#581C87' : '#9F1239',
      -side * 0.06
    );
    ctx.restore();
  }

  function drawRoyalPartyCrown(ctx, cx, y, scale, theme, alpha) {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.translate(cx, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha *= alpha;

    // Warm golden crown glow halo
    const cg = ctx.createRadialGradient(0, 0, 4, 0, 0, 56);
    cg.addColorStop(0, 'rgba(255, 224, 110, 0.75)');
    cg.addColorStop(1, 'rgba(255, 200, 60, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();

    // 3-peaked sculpted metallic crown
    const grad = ctx.createLinearGradient(-34, -22, 34, 22);
    grad.addColorStop(0, '#D97706');
    grad.addColorStop(0.35, '#FFE885');
    grad.addColorStop(0.65, '#F59E0B');
    grad.addColorStop(1, '#B45309');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-30, 14);
    ctx.lineTo(-34, -14);
    ctx.lineTo(-14, 0);
    ctx.lineTo(0, -24);
    ctx.lineTo(14, 0);
    ctx.lineTo(34, -14);
    ctx.lineTo(30, 14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = theme.isDark ? '#FFFBEB' : '#92400E';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Base band & gems
    drawRoundedRectPath(ctx, -31, 12, 62, 10, 4);
    ctx.fillStyle = '#F59E0B';
    ctx.fill();
    ctx.stroke();

    [[-34, -16, '#FFF8D6'], [0, -26, '#FF2A7A'], [34, -16, '#FFF8D6']].forEach(([px, py, pcol]) => {
      ctx.fillStyle = pcol;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawSwallowtailBanner(ctx, text, cx, y, theme, fontSize, alpha, isHeroTop = false) {
    if (alpha <= 0.01 || !text) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = `800 ${fontSize}px 'Outfit', 'Inter', sans-serif`;
    const padX = isHeroTop ? 46 : 34;
    const tw = ctx.measureText(text).width;
    const w = tw + padX * 2;
    const h = fontSize + 24;
    const x = cx - w / 2;
    const top = y - h / 2;
    const tailW = isHeroTop ? 24 : 16;

    if (isHeroTop) {
      // Back swallowtail wings left & right
      [-1, 1].forEach(dir => {
        ctx.fillStyle = theme.isDark ? '#4C1D95' : '#881337';
        ctx.beginPath();
        const edgeX = dir < 0 ? x + 8 : x + w - 8;
        const wingX = dir < 0 ? x - tailW : x + w + tailW;
        ctx.moveTo(edgeX, top + 6);
        ctx.lineTo(wingX, top + 6);
        ctx.lineTo(wingX - dir * 10, y + 4);
        ctx.lineTo(wingX, top + h + 4);
        ctx.lineTo(edgeX, top + h + 4);
        ctx.closePath();
        ctx.fill();
      });

      drawRoundedRectPath(ctx, x, top, w, h, 10);
      const bg = ctx.createLinearGradient(x, top, x + w, top);
      bg.addColorStop(0, theme.isDark ? '#6D28D9' : '#9F1239');
      bg.addColorStop(0.5, theme.isDark ? '#BE185D' : theme.primary);
      bg.addColorStop(1, theme.isDark ? '#6D28D9' : '#9F1239');
      ctx.fillStyle = bg;
      ctx.shadowColor = hexToRgba(theme.primary, 0.35);
      ctx.shadowBlur = 18;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#FCD34D';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#FFFDF5';
    } else {
      drawRoundedRectPath(ctx, x, top, w, h, h / 2);
      ctx.fillStyle = theme.isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.90)';
      ctx.fill();
      ctx.strokeStyle = hexToRgba(theme.accent, theme.isDark ? 0.50 : 0.45);
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = theme.textPrimary;
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, y + 1);
    ctx.restore();
  }

  function renderSceneIntro(ctx, dims, p, scene, story, assets) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cx = width / 2;
    const cy = height / 2;
    const feat = story.featured || {};
    const hasCurtain = Boolean(feat.curtainEnabled || story.introGateType === 'curtain' || story.introGateType === 'curtain+countdown');
    const hasCount = Boolean(feat.countdownEnabled || story.introGateType === 'countdown' || story.introGateType === 'curtain+countdown');

    const curtainStart = (hasCurtain && hasCount) ? 0.16 : (hasCurtain ? 0.04 : (hasCount ? 0.18 : 0));
    const curtainSpan = hasCount ? 0.24 : 0.28;
    const curtainDone = curtainStart + curtainSpan;
    const showOrigin = hasCurtain ? (curtainDone + 0.01) : curtainStart;
    const pShow = clamp01((p - showOrigin) / Math.max(0.45, 0.98 - showOrigin));

    // Pitch-Dark Concert Auditorium UNTIL curtains open, THEN slow concert dimmer (side floods first -> full room illumination)
    const wingLightP = easeOutCubic(clamp01((pShow - 0.02) / 0.22));
    const roomLightP = easeInOutCubic(clamp01((pShow - 0.22) / 0.34));
    if (roomLightP < 0.995) {
      ctx.save();
      ctx.fillStyle = `rgba(2, 1, 8, ${((1 - roomLightP) * 0.98).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);

      // Side Wing Concert Sconce Floods & Floor Footlights light up FIRST while center stays dark!
      if (wingLightP > 0.02) {
        const glowDim = wingLightP * (1 - roomLightP * 0.55);
        [
          [width * 0.08, height * 0.48, Math.max(width, height) * 0.40],
          [width * 0.92, height * 0.48, Math.max(width, height) * 0.40],
          [cx, height * 0.93, width * 0.52]
        ].forEach(([lx, ly, lr], li) => {
          const lg = ctx.createRadialGradient(lx, ly, 8, lx, ly, lr);
          lg.addColorStop(0, `rgba(255, 200, 110, ${(0.26 * glowDim).toFixed(3)})`);
          lg.addColorStop(0.50, hexToRgba(li < 2 ? theme.accent : theme.primary, 0.13 * glowDim));
          lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = lg;
          ctx.fillRect(0, 0, width, height);
        });
      }

      // Delicate concert haze dust motes awaking gently once stage lights begin warming up
      if (pShow > 0.02 && pShow < 0.72) {
        const moteA = Math.sin(clamp01((pShow - 0.02) / 0.70) * Math.PI) * 0.52;
        for (let m = 0; m < 16; m++) {
          const mx = width * (0.12 + ((m * 0.31) % 0.76));
          const my = height * (0.18 + ((m * 0.23 - pShow * 0.14 + 1) % 0.68));
          const tw = 0.4 + 0.6 * Math.sin(pShow * 24 + m * 1.7);
          ctx.fillStyle = `rgba(255, 232, 165, ${(moteA * tw).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(mx, my, 2 + (m % 3), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 1. Background Stage Vignette, Golden Bokeh, Proscenium Frame & Twin Sweeping Concert Searchlights (BEHIND foreground stage decor so decor NEVER washes out!)
    const framePad = isLandscape ? 38 : 32;
    const frameP = easeOutExpo(clamp01((pShow - 0.18) / 0.20));
    if (frameP > 0.01) {
      ctx.save();
      ctx.globalAlpha *= frameP;

      const stageVignette = ctx.createRadialGradient(cx, cy, Math.min(width, height) * 0.20, cx, cy, Math.max(width, height) * 0.74);
      if (theme.isDark) {
        stageVignette.addColorStop(0, hexToRgba(theme.primary, 0.18 * roomLightP));
        stageVignette.addColorStop(0.55, 'rgba(10, 5, 24, 0.14)');
        stageVignette.addColorStop(1, 'rgba(3, 1, 10, 0.62)');
      } else {
        stageVignette.addColorStop(0, `rgba(255, 255, 255, ${(0.86 * roomLightP).toFixed(2)})`);
        stageVignette.addColorStop(0.56, `rgba(255, 242, 228, ${(0.34 * roomLightP).toFixed(2)})`);
        stageVignette.addColorStop(1, hexToRgba(theme.primary, 0.22 * roomLightP));
      }
      ctx.fillStyle = stageVignette;
      ctx.fillRect(0, 0, width, height);

      [
        [0.18, 0.24, 24], [0.82, 0.28, 28], [0.22, 0.78, 22], [0.78, 0.74, 26],
        [0.14, 0.42, 16], [0.86, 0.44, 18]
      ].forEach(([xf, yf, br], bIdx) => {
        const pulse = 0.4 + 0.45 * Math.sin(pShow * 8 + bIdx * 1.4);
        const bx = width * xf;
        const by = height * yf - pShow * 22;
        const bg = ctx.createRadialGradient(bx, by, 2, bx, by, br);
        bg.addColorStop(0, hexToRgba(theme.accent, (theme.isDark ? 0.30 : 0.24) * pulse));
        bg.addColorStop(1, hexToRgba(theme.accent, 0));
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      });

      drawRoundedRectPath(ctx, framePad, framePad, width - framePad * 2, height - framePad * 2, 26);
      ctx.strokeStyle = hexToRgba(theme.accent, theme.isDark ? 0.45 : 0.48);
      ctx.lineWidth = 2.2;
      ctx.stroke();

      const br = framePad + 16;
      const bLen = 28;
      ctx.strokeStyle = theme.isDark ? '#FFE08A' : theme.primary;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(br, br + bLen); ctx.lineTo(br, br); ctx.lineTo(br + bLen, br);
      ctx.moveTo(width - br - bLen, br); ctx.lineTo(width - br, br); ctx.lineTo(width - br, br + bLen);
      ctx.moveTo(br, height - br - bLen); ctx.lineTo(br, height - br); ctx.lineTo(br + bLen, height - br);
      ctx.moveTo(width - br - bLen, height - br); ctx.lineTo(width - br, height - br); ctx.lineTo(width - br, height - br - bLen);
      ctx.stroke();
      ctx.restore();
    }

    drawStageSpotlights(ctx, width, height, clamp01((pShow - 0.19) / 0.66), theme);

    // 2. FOREGROUND STAGE DECOR (Side Sconces & Wing Bouquets FIRST -> 4-Side Valances & Chase Bulbs — rendered 1:1 uncropped & never washed out!)
    const sideLightsP = clamp01((pShow - 0.02) / 0.22);
    const sideP = pShow <= 0.02 ? 0 : easeOutBack(clamp01((pShow - 0.02) / 0.17));
    const topBotP = pShow <= 0.16 ? 0 : easeOutBack(clamp01((pShow - 0.16) / 0.18));
    const bulbLitFrac = clamp01((pShow - 0.14) / 0.26);
    const cornerP = easeOutCubic(clamp01((pShow - 0.20) / 0.18));

    drawSideStageSconces(ctx, width, height, sideLightsP, pShow, theme);
    drawWingPartyBouquet(ctx, -1, width, height, pShow, theme);
    drawWingPartyBouquet(ctx, 1, width, height, pShow, theme);
    drawShowCanopyHeader(ctx, width, height, pShow, theme, { sideP, topBotP, bulbLitFrac, cornerP });

    // Subtle slow cinematic camera push-in exclusively on centerpiece show elements
    const craneScale = lerp(0.97, 1.02, easeOutCubic(pShow));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(craneScale, craneScale);
    ctx.translate(-cx, -cy);

    // 3. CENTER PREMIERE SHOW CASCADE (Ignites AFTER side decor & concert room lights illuminate!)
    const occ = theme.occasion || 'birthday';
    let word1 = 'Happy';
    let word2 = 'Birthday';
    if (occ === 'anniversary') {
      word1 = 'Happy'; word2 = 'Anniversary';
    } else if (occ === 'proposal') {
      word1 = 'A Magical'; word2 = 'Question For';
    } else if (occ === 'wedding') {
      word1 = 'Celebrating'; word2 = 'Forever Love';
    } else if (occ === 'festival') {
      word1 = 'Happy'; word2 = story.festivalName || 'Celebration';
    } else if (occ === 'sorry') {
      word1 = 'From'; word2 = 'My Heart';
    } else if (occ === 'thankyou') {
      word1 = 'Warmest'; word2 = 'Thank You';
    }

    const crownY = isLandscape ? 142 : (isSquare ? 146 : 345);
    const badgeY = isLandscape ? 210 : (isSquare ? 214 : 438);
    const word1Y = isLandscape ? 320 : (isSquare ? 322 : 605);
    const word2Y = isLandscape ? 454 : (isSquare ? 448 : 785);
    const nameY  = isLandscape ? 645 : (isSquare ? 626 : 1038);
    const divY   = isLandscape ? 792 : (isSquare ? 764 : 1228);
    const footY  = isLandscape ? 868 : (isSquare ? 838 : 1322);

    // Royal Crown Emblem + Swallowtail Show Banner (pShow = 0.34..0.48)
    const pillAlpha = easeOutCubic(clamp01((pShow - 0.34) / 0.13));
    const crownScale = (isLandscape ? 0.96 : 0.88) * easeOutBack(clamp01((pShow - 0.32) / 0.15));
    drawRoyalPartyCrown(ctx, cx, crownY, crownScale, theme, pillAlpha);

    const isDefaultBdayEyebrow = !theme.eyebrow || theme.eyebrow === 'A SPECIAL BIRTHDAY FOR';
    const showBadgeText = (occ === 'birthday' && isDefaultBdayEyebrow)
      ? 'THE GRAND BIRTHDAY SHOW'
      : (theme.eyebrow || (story.festivalName ? `${story.festivalName.toUpperCase()} SHOW` : 'CELEBRATION PREMIERE'));
    drawSwallowtailBanner(ctx, showBadgeText, cx, badgeY, theme, isLandscape ? 20 : 21, pillAlpha, true);

    // ===== BEAT 1: "Happy" (pShow = 0.41..0.53) =====
    const b1Raw = clamp01((pShow - 0.41) / 0.12);
    const b1Scale = b1Raw > 0 ? lerp(1.48, 1.0, easeOutBack(b1Raw)) : 0;
    const b1Alpha = easeOutCubic(clamp01((pShow - 0.41) / 0.08));
    if (b1Alpha > 0.01) {
      ctx.save();
      ctx.translate(cx, word1Y);
      ctx.scale(b1Scale, b1Scale);
      ctx.globalAlpha *= b1Alpha;

      const w1Size = isLandscape ? 82 : (isSquare ? 74 : 98);
      ctx.font = `italic 700 ${w1Size}px 'Playfair Display', Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = theme.isDark ? 'rgba(8, 2, 20, 0.58)' : 'rgba(110, 24, 34, 0.18)';
      ctx.fillText(word1, 3, 5);

      const g1 = ctx.createLinearGradient(0, -w1Size * 0.5, 0, w1Size * 0.5);
      if (theme.isDark) {
        g1.addColorStop(0, '#FFF8E8');
        g1.addColorStop(1, '#FFD166');
      } else {
        g1.addColorStop(0, '#6B1222');
        g1.addColorStop(1, theme.primary);
      }
      ctx.fillStyle = g1;
      ctx.fillText(word1, 0, 0);

      const w1Half = ctx.measureText(word1).width / 2 + 34;
      [-1, 1].forEach(dir => {
        drawSparkleStar(ctx, dir * w1Half, -2, 11, theme.accent);
      });

      const sp1 = clamp01((pShow - 0.40) / 0.20);
      if (sp1 > 0 && sp1 < 1) {
        const rad = easeOutExpo(sp1) * (isLandscape ? 210 : 185);
        [0, 1, 2, 3, 4, 5].forEach(k => {
          const ang = (k / 6) * Math.PI * 2 + 0.25;
          ctx.save();
          ctx.globalAlpha = 1 - sp1;
          drawSparkleStar(ctx, Math.cos(ang) * rad, Math.sin(ang) * rad * 0.36, 9 * (1 - sp1 * 0.4), k % 2 === 0 ? theme.accent : theme.primary);
          ctx.restore();
        });
      }
      ctx.restore();
    }

    // ===== BEAT 2: "Birthday" (pShow = 0.50..0.63) =====
    const b2Raw = clamp01((pShow - 0.50) / 0.13);
    if (b2Raw > 0.01) {
      const wipeW = lerp(0, width, easeOutCubic(b2Raw));
      const b2Pop = lerp(1.14, 1.0, easeOutBack(clamp01(b2Raw * 1.2)));
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - wipeW / 2, word2Y - 140, wipeW, 280);
      ctx.clip();

      ctx.translate(cx, word2Y);
      ctx.scale(b2Pop, b2Pop);
      const w2Size = isLandscape ? 136 : (isSquare ? 120 : 162);
      let curW2 = w2Size;
      ctx.font = `700 ${curW2}px 'Dancing Script', ${theme.fontScript}, cursive`;
      while (ctx.measureText(word2).width > width * 0.72 && curW2 > 54) {
        curW2 -= 4;
        ctx.font = `700 ${curW2}px 'Dancing Script', ${theme.fontScript}, cursive`;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.shadowColor = theme.isDark ? 'rgba(0, 0, 0, 0.55)' : 'rgba(130, 28, 42, 0.24)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 6;

      const g2 = ctx.createLinearGradient(0, -curW2 * 0.5, 0, curW2 * 0.5);
      if (theme.isDark) {
        g2.addColorStop(0, '#FFF6D8');
        g2.addColorStop(0.55, '#FFD166');
        g2.addColorStop(1, theme.primary);
      } else {
        g2.addColorStop(0, theme.primary);
        g2.addColorStop(0.55, '#D93848');
        g2.addColorStop(1, '#E07A22');
      }
      ctx.fillStyle = g2;
      ctx.fillText(word2, 0, 0);
      ctx.restore();
    }

    // ===== BEAT 3: HERO "NAME" DROP + RAYS + FIREWORKS + CONFETTI (pShow = 0.60..0.72) =====
    const b3Raw = clamp01((pShow - 0.60) / 0.12);
    if (b3Raw > 0.01) {
      const bloomProg = clamp01((pShow - 0.60) / 0.20);
      const bloomR = easeOutExpo(bloomProg) * (isLandscape ? 390 : 320);
      const bloom = ctx.createRadialGradient(cx, nameY, 20, cx, nameY, Math.max(40, bloomR));
      bloom.addColorStop(0, hexToRgba(theme.accent, theme.isDark ? 0.36 : 0.38));
      bloom.addColorStop(0.55, hexToRgba(theme.primary, theme.isDark ? 0.14 : 0.12));
      bloom.addColorStop(1, hexToRgba(theme.primary, 0));
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(cx, nameY, Math.max(40, bloomR), 0, Math.PI * 2);
      ctx.fill();

      const flareW = lerp(0, isLandscape ? width * 0.68 : width * 0.84, easeOutExpo(bloomProg));
      const hFlare = ctx.createLinearGradient(cx - flareW / 2, nameY, cx + flareW / 2, nameY);
      hFlare.addColorStop(0, 'rgba(255, 224, 130, 0)');
      hFlare.addColorStop(0.5, theme.isDark ? 'rgba(255, 214, 102, 0.22)' : 'rgba(255, 255, 255, 0.72)');
      hFlare.addColorStop(1, 'rgba(255, 224, 130, 0)');
      ctx.fillStyle = hFlare;
      ctx.beginPath();
      ctx.ellipse(cx, nameY, Math.max(10, flareW / 2), isLandscape ? 54 : 62, 0, 0, Math.PI * 2);
      ctx.fill();

      const flareAlpha = easeOutCubic(clamp01((pShow - 0.60) / 0.14)) * (theme.isDark ? 0.18 : 0.14);
      ctx.save();
      ctx.translate(cx, nameY);
      ctx.rotate(pShow * 0.65);
      ctx.globalAlpha *= flareAlpha;
      const rayCount = 14;
      for (let r = 0; r < rayCount; r++) {
        ctx.save();
        ctx.rotate((r / rayCount) * Math.PI * 2);
        const rg = ctx.createLinearGradient(0, 0, 0, -290);
        rg.addColorStop(0, theme.accent);
        rg.addColorStop(1, hexToRgba(theme.accent, 0));
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(14, 0);
        ctx.lineTo(44, -290);
        ctx.lineTo(-44, -290);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      const b3Scale = lerp(1.48, 1.0, easeOutBack(b3Raw));
      const b3Alpha = easeOutCubic(clamp01(b3Raw / 0.35));
      ctx.save();
      ctx.translate(cx, nameY);
      ctx.scale(b3Scale, b3Scale);
      ctx.globalAlpha *= b3Alpha;

      const maxNameW = isLandscape ? width * 0.66 : width * 0.78;
      let fontSize = isLandscape ? 152 : (isSquare ? 132 : 164);
      ctx.font = `900 ${fontSize}px 'Outfit', 'Inter', ${theme.fontDisplay}`;
      while (ctx.measureText(story.recipientName).width > maxNameW && fontSize > 54) {
        fontSize -= 4;
        ctx.font = `900 ${fontSize}px 'Outfit', 'Inter', ${theme.fontDisplay}`;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const extCol = theme.isDark ? 'rgba(12, 4, 28, 0.86)' : 'rgba(115, 22, 34, 0.25)';
      ctx.fillStyle = extCol;
      for (let d = 1; d <= 6; d++) {
        ctx.fillText(story.recipientName, d * 1.1, d * 1.7);
      }

      ctx.strokeStyle = theme.isDark ? 'rgba(255, 240, 200, 0.32)' : 'rgba(255, 255, 255, 0.96)';
      ctx.lineWidth = theme.isDark ? 3.5 : 8;
      ctx.lineJoin = 'round';
      ctx.strokeText(story.recipientName, 0, 0);

      const shineBand = clamp01((pShow - 0.62) / 0.22);
      const nameGrad = ctx.createLinearGradient(0, -fontSize * 0.52, 0, fontSize * 0.52);
      if (theme.isDark) {
        nameGrad.addColorStop(0, '#FFFFFF');
        nameGrad.addColorStop(clamp01(0.35 + shineBand * 0.25), '#FFE28A');
        nameGrad.addColorStop(1, theme.primary);
      } else {
        nameGrad.addColorStop(0, '#4A0B18');
        nameGrad.addColorStop(clamp01(0.45 + shineBand * 0.18), '#B51F35');
        nameGrad.addColorStop(1, '#E05636');
      }
      ctx.fillStyle = nameGrad;
      ctx.shadowColor = hexToRgba(theme.primary, theme.isDark ? 0.42 : 0.22);
      ctx.shadowBlur = 22;
      ctx.fillText(story.recipientName, 0, 0);
      ctx.restore();

      ctx.save();
      ctx.font = `900 ${fontSize}px 'Outfit', 'Inter', ${theme.fontDisplay}`;
      const halfNameMeasured = Math.min(maxNameW / 2, ctx.measureText(story.recipientName).width / 2);
      ctx.restore();

      const starCols = theme.isDark ? ['#FFE699', theme.accent, '#FFFFFF'] : [theme.primary, '#D97706', '#BE123C'];
      [
        [-(halfNameMeasured + 38), -fontSize * 0.26],
        [+(halfNameMeasured + 38), -fontSize * 0.26],
        [-(halfNameMeasured + 24), +fontSize * 0.28],
        [+(halfNameMeasured + 24), +fontSize * 0.28]
      ].forEach(([ox, oy], sIdx) => {
        const pulse = 0.45 + 0.55 * Math.sin(pShow * 16 + sIdx * 1.8);
        ctx.save();
        ctx.globalAlpha *= b3Alpha * pulse;
        drawSparkleStar(ctx, cx + ox, nameY + oy, 11, starCols[sIdx % starCols.length]);
        ctx.restore();
      });

      // Celebratory gold-and-ruby sparkle bursts blooming in upper wing sky during Hero drop
      const burstP = clamp01((pShow - 0.58) / 0.34);
      if (burstP > 0 && burstP < 1) {
        [
          [isLandscape ? width * 0.22 : width * 0.20, isLandscape ? height * 0.26 : height * 0.24, theme.isDark ? '#FFE28A' : '#D97706'],
          [isLandscape ? width * 0.78 : width * 0.80, isLandscape ? height * 0.26 : height * 0.24, theme.isDark ? '#FF6B9D' : theme.primary]
        ].forEach(([bx, by, bcol], idxB) => {
          const rad = easeOutExpo(burstP) * (isLandscape ? 125 : 98);
          const fade = (1 - burstP) * 0.82;
          for (let sp = 0; sp < 14; sp++) {
            const ang = (sp / 14) * Math.PI * 2 + idxB * 0.2;
            const px = bx + Math.cos(ang) * rad;
            const py = by + Math.sin(ang) * rad + burstP * burstP * 24;
            ctx.save();
            ctx.globalAlpha = fade;
            ctx.strokeStyle = bcol;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(bx + Math.cos(ang) * rad * 0.65, by + Math.sin(ang) * rad * 0.65);
            ctx.lineTo(px, py);
            ctx.stroke();
            ctx.fillStyle = theme.isDark ? '#FFFFFF' : bcol;
            ctx.beginPath();
            ctx.arc(px, py, 3.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        });
      }

      // Twin Corner Confetti Cannons blasting celebratory ribbons across stage!
      const cannonP = clamp01((pShow - 0.59) / 0.38);
      if (cannonP > 0) {
        const cCols = theme.isDark
          ? [theme.primary, theme.accent, theme.secondary, '#FF4D94', '#4CC9F0', '#FFD166']
          : [theme.primary, '#C9184A', '#7B2CBF', '#0284C7', '#D97706', '#047857'];
        [-1, 1].forEach((side, sideIdx) => {
          const originX = side < 0 ? width * 0.08 : width * 0.92;
          const originY = height * 0.94;
          for (let c = 0; c < 18; c++) {
            const delay = (c % 5) * 0.04;
            const cp = clamp01((cannonP - delay) / 0.86);
            if (cp <= 0) continue;
            const spreadAng = (-Math.PI * 0.5) - side * (0.22 + (c / 18) * 0.65);
            const speed = (height * 0.68) + (c % 4) * (height * 0.14);
            const px = originX + Math.cos(spreadAng) * speed * easeOutCubic(cp);
            const py = originY + Math.sin(spreadAng) * speed * easeOutCubic(cp) + cp * cp * (height * 0.36);
            ctx.save();
            ctx.globalAlpha = (1 - cp * 0.72) * 0.92;
            ctx.fillStyle = cCols[(c + sideIdx * 3) % cCols.length];
            ctx.translate(px, py);
            ctx.rotate(cp * 8 + c * 1.1);
            ctx.fillRect(-9, -4.5, 18, 9);
            ctx.restore();
          }
        });
      }
    }

    // ===== SHIMMERING DIAMOND DIVIDER + FOOTER ATTRIBUTION (pShow = 0.68..0.82) =====
    const divP = easeOutExpo(clamp01((pShow - 0.66) / 0.15));
    if (divP > 0.02) {
      const lineW = (isLandscape ? 420 : 340) * divP;
      ctx.save();
      const divGrad = ctx.createLinearGradient(cx - lineW / 2, 0, cx + lineW / 2, 0);
      divGrad.addColorStop(0, hexToRgba(theme.accent, 0));
      divGrad.addColorStop(0.5, theme.accent);
      divGrad.addColorStop(1, hexToRgba(theme.accent, 0));
      ctx.strokeStyle = divGrad;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - lineW / 2, divY);
      ctx.lineTo(cx + lineW / 2, divY);
      ctx.stroke();
      drawSparkleStar(ctx, cx, divY, 12 * divP, theme.accent);
      ctx.restore();
    }

    const footerText = story.senderName
      ? `✨ With love, from ${story.senderName} ✨`
      : '✨ Let the Celebration Begin! ✨';
    const footP = easeOutCubic(clamp01((pShow - 0.70) / 0.15));
    drawSwallowtailBanner(ctx, footerText, cx, footY, theme, isLandscape ? 23 : 24, footP, false);

    // Close slow crane camera zoom transform cleanly BEFORE foreground curtains/countdown!
    ctx.restore();

    // Foreground theater curtains start closed over dark auditorium & smoothly part to reveal side lights -> full show!
    const tAbs = p * (scene.durationSec || 5.5);
    if (hasCurtain) {
      if (p < curtainStart + curtainSpan) {
        const openP = p < curtainStart ? 0 : clamp01((p - curtainStart) / curtainSpan);
        const cLabel = feat.curtainLabel || `✨ Open Surprise for ${story.recipientName} ✨`;
        ctx.save();
        if (openP > 0.85) ctx.globalAlpha *= clamp01(1 - (openP - 0.85) / 0.15);
        drawRealisticCurtains(ctx, width, height, openP, feat.curtainStyle || 'royal-crimson', tAbs, cLabel, theme, false);
        ctx.restore();
      }
    }

    // Optional Countdown 3-2-1 burst gate before curtains part
    if (hasCount && p < 0.20) {
      drawIntroCountdown(ctx, width, height, clamp01(p / 0.18), 3, theme);
    }
  }

  function renderSceneOpeningMessage(ctx, dims, p, scene, story) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cx = width / 2;
    const cy = height / 2;

    // Soft open radial stage glow behind kinetic large typography (no cramped white box!)
    ctx.save();
    const aura = ctx.createRadialGradient(cx, cy, 40, cx, cy, Math.max(width, height) * 0.56);
    aura.addColorStop(0, theme.isDark ? hexToRgba(theme.primary, 0.24) : 'rgba(255, 255, 255, 0.72)');
    aura.addColorStop(0.55, theme.isDark ? hexToRgba(theme.accent, 0.10) : 'rgba(255, 248, 242, 0.36)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    const beats = splitTextIntoBeats(scene.text, isLandscape ? 16 : 13);
    const bState = resolveBeatTimeline(beats, p, 0.04);
    const wordLen = String(bState.beatText || '').trim().split(/\s+/).length;
    const fontSize = isLandscape
      ? (wordLen <= 8 ? 74 : (wordLen <= 14 ? 62 : 54))
      : (isSquare
        ? (wordLen <= 7 ? 68 : (wordLen <= 12 ? 58 : 50))
        : (wordLen <= 7 ? 78 : (wordLen <= 12 ? 68 : 58)));
    const maxTextW = isLandscape ? width * 0.80 : width * 0.84;

    drawPillBadge(ctx, `✨ ${story.openingHeadline} ✨`, cx, isLandscape ? 120 : (isSquare ? 110 : 210), theme, isLandscape ? 26 : 28, easeOutCubic(clamp01(p / 0.14)));

    const typ = drawKineticTypingBlock(
      ctx, bState.beatText, cx, cy,
      maxTextW, isSquare ? 6 : 7,
      `${theme.fontDisplay}, 'Noto Sans Devanagari', sans-serif`, '700',
      fontSize, fontSize * 1.38, theme,
      bState.beatP, bState.isLast, p
    );

    // Subtle editorial quote flourish above kinetic typography
    ctx.save();
    ctx.globalAlpha *= easeOutCubic(clamp01(p / 0.18)) * 0.55;
    ctx.font = `700 ${isLandscape ? 64 : 74}px ${theme.fontDisplay}, Georgia, serif`;
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const qY = cy - ((Math.max(1, typ.linesCount) * fontSize * 1.38) / 2) - (isLandscape ? 58 : 74);
    ctx.fillText('“', cx, qY);
    ctx.restore();

    if (bState.totalBeats > 1) {
      const dotY = isLandscape ? height - 110 : (isSquare ? height - 105 : height - 240);
      ctx.save();
      for (let di = 0; di < bState.totalBeats; di++) {
        const dx = cx + (di - (bState.totalBeats - 1) / 2) * 28;
        ctx.fillStyle = di === bState.beatIdx ? theme.accent : hexToRgba(theme.textSecondary, 0.30);
        ctx.beginPath();
        ctx.arc(dx, dotY, di === bState.beatIdx ? 7.5 : 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function renderSceneStory(ctx, dims, p, scene, story) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cx = width / 2;
    const cy = height / 2;

    // Cinematic full-stage frosted spotlight backdrop so large typed text breathes freely
    ctx.save();
    const aura = ctx.createRadialGradient(cx, cy, 50, cx, cy, Math.max(width, height) * 0.60);
    aura.addColorStop(0, theme.isDark ? hexToRgba(theme.accent, 0.22) : 'rgba(255, 255, 255, 0.78)');
    aura.addColorStop(0.60, theme.isDark ? hexToRgba(theme.primary, 0.10) : 'rgba(255, 245, 238, 0.38)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    const badgeP = easeOutCubic(clamp01(p / 0.14));
    drawPillBadge(ctx, `📖 ${scene.title || 'Our Story'}`, cx, isLandscape ? 116 : (isSquare ? 105 : 205), theme, isLandscape ? 28 : 30, badgeP);

    // Split story cleanly into crisp large-font typing beats
    const beats = splitTextIntoBeats(scene.text, isLandscape ? 15 : 13);
    const bState = resolveBeatTimeline(beats, p, 0.04);
    const wCount = String(bState.beatText || '').trim().split(/\s+/).length;
    const fontSize = isLandscape
      ? (wCount <= 8 ? 72 : (wCount <= 14 ? 60 : 52))
      : (isSquare
        ? (wCount <= 7 ? 66 : (wCount <= 12 ? 56 : 48))
        : (wCount <= 7 ? 76 : (wCount <= 12 ? 66 : 56)));
    const maxTextW = isLandscape ? width * 0.80 : width * 0.84;

    const typStory = drawKineticTypingBlock(
      ctx, bState.beatText, cx, cy - 10,
      maxTextW, isSquare ? 6 : 7,
      `${theme.fontDisplay}, 'Noto Sans Devanagari', sans-serif`, '700',
      fontSize, fontSize * 1.40, theme,
      bState.beatP, bState.isLast, p
    );

    // Subtle editorial gold flourish bar above story beat
    ctx.save();
    ctx.globalAlpha *= badgeP * 0.65;
    const barY = (cy - 10) - ((Math.max(1, typStory.linesCount) * fontSize * 1.40) / 2) - (isLandscape ? 52 : 64);
    const lineGrad = ctx.createLinearGradient(cx - 110, barY, cx + 110, barY);
    lineGrad.addColorStop(0, hexToRgba(theme.accent, 0));
    lineGrad.addColorStop(0.5, hexToRgba(theme.accent, 0.85));
    lineGrad.addColorStop(1, hexToRgba(theme.accent, 0));
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 110, barY);
    ctx.lineTo(cx + 110, barY);
    ctx.stroke();
    ctx.restore();

    // Chapter progress dots + signature line below
    const footBaseY = isLandscape ? height - 115 : (isSquare ? height - 110 : height - 245);
    if (bState.totalBeats > 1) {
      ctx.save();
      for (let di = 0; di < bState.totalBeats; di++) {
        const dx = cx + (di - (bState.totalBeats - 1) / 2) * 28;
        ctx.fillStyle = di === bState.beatIdx ? theme.accent : hexToRgba(theme.textSecondary, 0.30);
        ctx.beginPath();
        ctx.arc(dx, footBaseY - 62, di === bState.beatIdx ? 7.5 : 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (story.senderName) {
      const signP = easeOutCubic(clamp01((p - 0.16) / 0.18));
      ctx.save();
      ctx.globalAlpha *= signP;
      ctx.font = `700 ${isLandscape ? 38 : 44}px ${theme.fontScript}, cursive`;
      ctx.fillStyle = theme.accent;
      ctx.textAlign = 'center';
      ctx.fillText(`— Written with love by ${story.senderName}`, cx, footBaseY);
      ctx.restore();
    }
  }

  function renderScenePhotoHero(ctx, dims, p, scene, story, assets) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const photo = scene.photo;
    const img = assets.get(photo?.url);
    const cx = width / 2;
    const cy = height / 2;

    // 1. Pre-cached soft atmospheric blurred photo backdrop (fast 0.2ms per frame)
    if (img) {
      const blurred = getBlurredPhotoBackdrop(img, assets, `blur:${photo?.url}`);
      if (blurred) {
        ctx.save();
        ctx.globalAlpha = 0.24 * easeOutCubic(clamp01(p / 0.25));
        drawImageCover(ctx, blurred, -30, -30, width + 60, height + 60, 1.12);
        ctx.restore();
      }
    }

    // 2. Polaroid / Editorial Framed Photo Card
    const cardScale = lerp(0.92, 1.0, easeOutExpo(clamp01(p / 0.25)));
    const tilt = ((scene.index % 2 === 0 ? -1 : 1) * 0.025) * Math.sin(p * Math.PI);

    const frameW = isLandscape ? 820 : (isSquare ? 780 : 860);
    const frameH = isLandscape ? 780 : (isSquare ? 820 : 1140);
    const frameX = isLandscape ? width * 0.08 : cx - frameW / 2;
    const frameY = cy - frameH / 2 - (isLandscape ? 0 : (isSquare ? 10 : 40));

    ctx.save();
    ctx.translate(frameX + frameW / 2, frameY + frameH / 2);
    ctx.rotate(tilt);
    ctx.scale(cardScale, cardScale);
    ctx.translate(-(frameX + frameW / 2), -(frameY + frameH / 2));

    // Soft multi-layer frame shadow
    drawGlassCard(ctx, frameX, frameY, frameW, frameH, 34, theme, clamp01((p - 0.15) / 0.6));

    // Subtle paper tape accent on top of Polaroid frame
    ctx.save();
    ctx.translate(frameX + frameW / 2, frameY + 2);
    ctx.rotate(-0.04);
    drawRoundedRectPath(ctx, -78, -14, 156, 30, 6);
    ctx.fillStyle = hexToRgba(theme.accent, 0.38);
    ctx.fill();
    ctx.restore();

    // Inner photo viewport with Ken Burns slow zoom & pan
    const pad = 28;
    const bottomFooter = (isLandscape || isSquare) ? 115 : 155;
    const photoX = frameX + pad;
    const photoY = frameY + pad;
    const photoW = frameW - pad * 2;
    const photoH = frameH - pad - bottomFooter;

    ctx.save();
    drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 22);
    ctx.clip();

    if (scene.type === 'heartPhoto') {
      // Split into 4 heart quadrants assembling together cleanly with golden Kintsugi seams
      const assembleT = easeOutBack(clamp01(p / 0.44));
      const snapSep = Math.max(0, (1 - assembleT) * 110);
      const heartSz = Math.min(photoW * 0.94, photoH * 0.92);
      const hCx = photoX + photoW / 2;
      const hCy = photoY + photoH / 2 + 8;
      const pulse = p > 0.46 && p < 0.78 ? (1 + 0.04 * Math.sin(((p - 0.46) / 0.32) * Math.PI * 3)) : 1;

      if (snapSep <= 1.2) {
        // Draw unified seamless heart once snapped so no hairline seam splits the image
        ctx.save();
        ctx.translate(hCx, hCy);
        ctx.scale(pulse, pulse);
        ctx.translate(-hCx, -hCy);
        drawHeartPath(ctx, hCx, hCy, heartSz);
        ctx.clip();
        if (img) drawImageCover(ctx, img, photoX, photoY, photoW, photoH, 1.06);
        else {
          ctx.fillStyle = theme.primary;
          ctx.fillRect(photoX, photoY, photoW, photoH);
        }
        ctx.restore();
      } else {
        const quadOffsets = [
          { ox: -snapSep, oy: -snapSep * 0.8 },
          { ox: snapSep, oy: -snapSep * 0.8 },
          { ox: -snapSep * 0.8, oy: snapSep },
          { ox: snapSep * 0.8, oy: snapSep }
        ];
        quadOffsets.forEach((q, qi) => {
          ctx.save();
          if (qi === 0) ctx.rect(photoX, photoY, photoW / 2 + 1.5, photoH / 2 + 1.5);
          else if (qi === 1) ctx.rect(photoX + photoW / 2 - 1.5, photoY, photoW / 2 + 1.5, photoH / 2 + 1.5);
          else if (qi === 2) ctx.rect(photoX, photoY + photoH / 2 - 1.5, photoW / 2 + 1.5, photoH / 2 + 1.5);
          else ctx.rect(photoX + photoW / 2 - 1.5, photoY + photoH / 2 - 1.5, photoW / 2 + 1.5, photoH / 2 + 1.5);
          ctx.clip();

          ctx.translate(hCx + q.ox, hCy + q.oy);
          ctx.scale(pulse, pulse);
          ctx.translate(-hCx, -hCy);

          drawHeartPath(ctx, hCx, hCy, heartSz);
          ctx.clip();
          if (img) drawImageCover(ctx, img, photoX, photoY, photoW, photoH, 1.06);
          else {
            ctx.fillStyle = theme.primary;
            ctx.fillRect(photoX, photoY, photoW, photoH);
          }
          ctx.restore();
        });
      }

      // Molten Kintsugi gold seam flash once snapped!
      if (p > 0.38) {
        const seamFade = clamp01((p - 0.38) / 0.14) * clamp01(1.3 - p);
        ctx.save();
        ctx.translate(hCx, hCy);
        ctx.scale(pulse, pulse);
        ctx.translate(-hCx, -hCy);
        drawHeartPath(ctx, hCx, hCy, heartSz);
        ctx.strokeStyle = `rgba(255, 215, 0, ${(0.88 * seamFade).toFixed(2)})`;
        ctx.lineWidth = 6.5;
        ctx.shadowColor = '#ffd700';
        ctx.shadowBlur = 20;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(hCx, hCy - heartSz * 0.36);
        ctx.lineTo(hCx, hCy + heartSz * 0.47);
        ctx.moveTo(hCx - heartSz * 0.48, hCy - heartSz * 0.04);
        ctx.lineTo(hCx + heartSz * 0.48, hCy - heartSz * 0.04);
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.restore();
      }
    } else if (scene.type === 'cameraPhoto') {
      // Instant Camera Snapshot: dark chamber -> bright shutter flash -> Polaroid develops!
      const ejectP = easeOutExpo(clamp01(p / 0.40));
      const slideDown = (1 - ejectP) * -photoH * 0.55;
      const devSepia = clamp01(1 - (p - 0.15) / 0.45);
      ctx.save();
      ctx.translate(0, slideDown);
      if (img) {
        if (devSepia > 0.05) ctx.filter = `contrast(${lerp(0.55, 1.0, 1 - devSepia)}) saturate(${lerp(0.2, 1.08, 1 - devSepia)}) brightness(${lerp(1.35, 1.0, 1 - devSepia)})`;
        drawImageCover(ctx, img, photoX, photoY, photoW, photoH, lerp(1.03, 1.12, p));
      } else {
        ctx.fillStyle = theme.orb1;
        ctx.fillRect(photoX, photoY, photoW, photoH);
      }
      ctx.restore();

      // Shutter flash overlay at start
      if (p < 0.18) {
        const flashA = clamp01(1 - p / 0.18) * 0.92;
        ctx.fillStyle = `rgba(255, 255, 255, ${flashA})`;
        ctx.fillRect(photoX, photoY, photoW, photoH);
      }
      // Subtle top aperture lip badge lifts away cleanly right after shutter flash
      const camImg = assets?.get('/assets/media/instant_camera.png');
      if (camImg && p < 0.24) {
        const camLift = easeOutCubic(p / 0.24);
        ctx.save();
        ctx.globalAlpha = clamp01(1 - camLift);
        drawImageContain(ctx, camImg, photoX + photoW / 2 - 58, photoY - 18 - camLift * 36, 116, 86);
        ctx.restore();
      }
    } else {
      if (img) {
        const kbZoom = lerp(1.02, 1.13, easeInOutCubic(p));
        const panDir = scene.index % 2 === 0 ? 1 : -1;
        drawImageCover(ctx, img, photoX, photoY, photoW, photoH, kbZoom, panDir * (p - 0.5) * 0.6, (p - 0.5) * 0.3);
      } else {
        const phGrad = ctx.createLinearGradient(photoX, photoY, photoX + photoW, photoY + photoH);
        phGrad.addColorStop(0, theme.orb1);
        phGrad.addColorStop(1, theme.orb2);
        ctx.fillStyle = phGrad;
        ctx.fillRect(photoX, photoY, photoW, photoH);
        ctx.font = '700 96px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('📸', photoX + photoW / 2, photoY + photoH / 2);
      }

      // Upgraded Metallic Holographic Scratch Card + Glint Coin or 3D Ribbon Gift Box Unwrap
      if (scene.type === 'scratchPhoto' && p < 0.36) {
        const wipe = easeInOutCubic(p / 0.36);
        const foilX = photoX + photoW * wipe;
        const foilW = Math.max(0, photoW - (foilX - photoX));
        if (foilW > 1) {
          const fGrad = ctx.createLinearGradient(foilX, photoY, photoX + photoW, photoY + photoH);
          fGrad.addColorStop(0, '#c4a84e');
          fGrad.addColorStop(0.28, '#f6e29c');
          fGrad.addColorStop(0.55, '#d4af37');
          fGrad.addColorStop(0.82, '#fff0c2');
          fGrad.addColorStop(1, '#9b7b24');
          ctx.fillStyle = fGrad;
          ctx.fillRect(foilX, photoY, foilW, photoH);
          // Diagonal shimmering foil bands
          ctx.save();
          ctx.beginPath();
          ctx.rect(foilX, photoY, foilW, photoH);
          ctx.clip();
          ctx.strokeStyle = 'rgba(255,255,255,0.34)';
          ctx.lineWidth = 22;
          for (let d = -photoH; d < photoW + photoH; d += 76) {
            ctx.beginPath();
            ctx.moveTo(photoX + d, photoY);
            ctx.lineTo(photoX + d + photoH * 0.55, photoY + photoH);
            ctx.stroke();
          }
          ctx.restore();
          // Bright coin/spark edge rubbing along wipe line
          ctx.save();
          const coinY = photoY + photoH * (0.5 + 0.24 * Math.sin(wipe * Math.PI * 4));
          const glint = ctx.createRadialGradient(foilX, coinY, 4, foilX, coinY, 64);
          glint.addColorStop(0, 'rgba(255,255,255,0.95)');
          glint.addColorStop(0.4, hexToRgba(theme.accent, 0.55));
          glint.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = glint;
          ctx.beginPath();
          ctx.arc(foilX, coinY, 64, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (wipe < 0.72) {
          ctx.save();
          ctx.globalAlpha = clamp01(1 - wipe / 0.72);
          ctx.fillStyle = '#3b2406';
          ctx.font = '800 34px ' + theme.fontDisplay;
          ctx.textAlign = 'center';
          ctx.fillText('🪙 Scratching Surprise... ✨', photoX + photoW * 0.5, photoY + photoH * 0.5);
          ctx.restore();
        }
      } else if (scene.type === 'giftPhoto' && p < 0.36) {
        const openP = easeInOutCubic(p / 0.36);
        const pull = easeOutCubic(openP);
        const halfW = photoW / 2;
        const leftPull = pull * (halfW + 30);
        const rightPull = pull * (halfW + 30);
        ctx.save();
        // Left & Right velvet gift wrapping flaps pulling apart cleanly
        const wrapG = ctx.createLinearGradient(photoX, photoY, photoX + photoW, photoY + photoH);
        wrapG.addColorStop(0, theme.primary);
        wrapG.addColorStop(1, theme.secondary || theme.accent);
        ctx.fillStyle = wrapG;
        ctx.fillRect(photoX - leftPull, photoY, halfW, photoH);
        ctx.fillRect(photoX + halfW + rightPull, photoY, halfW, photoH);
        // Vertical & Horizontal Satin Ribbons + golden piping
        ctx.fillStyle = theme.accent;
        ctx.fillRect(photoX + halfW - 24 - leftPull * 0.9, photoY, 24, photoH);
        ctx.fillRect(photoX + halfW + rightPull * 0.9, photoY, 24, photoH);
        ctx.fillRect(photoX - leftPull, photoY + photoH / 2 - 20, halfW, 40);
        ctx.fillRect(photoX + halfW + rightPull, photoY + photoH / 2 - 20, halfW, 40);
        if (openP < 0.65) {
          ctx.globalAlpha = clamp01(1 - openP / 0.65);
          ctx.font = '700 92px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🎀', photoX + photoW / 2, photoY + photoH / 2);
        }
        ctx.restore();
      }
    }
    ctx.restore();

    // Caption on Polaroid bottom lip
    const capText = photo?.caption || `Moment for ${story.recipientName}`;
    const capP = easeOutCubic(clamp01((p - 0.14) / 0.25));
    ctx.save();
    ctx.globalAlpha *= capP;
    ctx.font = `700 ${isLandscape ? 38 : 44}px ${theme.fontScript}, 'Noto Sans Devanagari', cursive`;
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(capText, frameX + frameW / 2, frameY + frameH - bottomFooter * 0.48);
    ctx.restore();
    ctx.restore();

    // 3. Landscape editorial side panel (makes 16:9 feel custom-designed!)
    if (isLandscape) {
      const sideX = width * 0.56;
      const sideW = width * 0.36;
      const sideCy = cy;
      drawPillBadge(ctx, `${theme.emblem} MEMORY #${(scene.index || 0) + 1}`, sideX + sideW / 2, sideCy - 120, theme, 24, easeOutCubic(clamp01(p / 0.22)));
      ctx.save();
      ctx.globalAlpha *= easeOutExpo(clamp01((p - 0.12) / 0.25));
      ctx.font = `700 54px ${theme.fontDisplay}, 'Noto Sans Devanagari', sans-serif`;
      ctx.fillStyle = theme.textPrimary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const sideLines = wrapLines(ctx, capText, sideW, 4);
      sideLines.forEach((l, i) => {
        ctx.fillText(l, sideX + sideW / 2, sideCy - 10 + i * 72);
      });
      ctx.restore();
    }
  }

  function renderScenePhotoCollage(ctx, dims, p, scene, story, assets) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const items = scene.items || [];
    const cx = width / 2;

    // Header pill
    drawPillBadge(
      ctx,
      `${theme.emblem} CHERISHED MEMORIES`,
      cx,
      (isLandscape || isSquare) ? 105 : 185,
      theme,
      (isLandscape || isSquare) ? 25 : 30,
      easeOutCubic(clamp01(p / 0.2))
    );

    const count = items.length;
    const margin = isLandscape ? 100 : 72;
    const gap = isSquare ? 24 : 32;
    const areaY = (isLandscape || isSquare) ? 175 : 270;
    const areaH = height - areaY - ((isLandscape || isSquare) ? 115 : 210);
    const areaW = width - margin * 2;

    items.forEach((item, idx) => {
      const delay = idx * 0.09;
      const itemP = easeOutBack(clamp01((p - delay) / 0.26));
      let x, y, w, h;

      if (isLandscape) {
        w = (areaW - gap * (count - 1)) / count;
        h = areaH * 0.86;
        x = margin + idx * (w + gap);
        y = areaY + (areaH - h) / 2;
      } else {
        if (count === 2) {
          if (isSquare) {
            w = (areaW - gap) / 2;
            h = areaH * 0.84;
            x = margin + idx * (w + gap);
            y = areaY + (areaH - h) / 2;
          } else {
            w = areaW;
            h = (areaH - gap) / 2;
            x = margin;
            y = areaY + idx * (h + gap);
          }
        } else {
          if (idx === 0) {
            w = areaW;
            h = areaH * 0.54;
            x = margin;
            y = areaY;
          } else {
            w = (areaW - gap) / 2;
            h = areaH * 0.46 - gap;
            x = margin + (idx - 1) * (w + gap);
            y = areaY + areaH * 0.54 + gap;
          }
        }
      }

      const cardCx = x + w / 2;
      const cardCy = y + h / 2;
      const rot = (idx % 2 === 0 ? -0.015 : 0.015) * (1 - p * 0.5);

      ctx.save();
      ctx.globalAlpha *= clamp01((p - delay) / 0.18);
      ctx.translate(cardCx, cardCy);
      ctx.rotate(rot);
      ctx.scale(lerp(0.88, 1, itemP), lerp(0.88, 1, itemP));
      ctx.translate(-cardCx, -cardCy);

      drawGlassCard(ctx, x, y, w, h, 30, theme);

      const pad = 18;
      const capSpace = item.caption ? 66 : 18;
      ctx.save();
      drawRoundedRectPath(ctx, x + pad, y + pad, w - pad * 2, h - pad - capSpace, 20);
      ctx.clip();
      const img = assets.get(item.url);
      if (img) {
        drawImageCover(ctx, img, x + pad, y + pad, w - pad * 2, h - pad - capSpace, lerp(1.0, 1.10, p));
      }
      ctx.restore();

      if (item.caption) {
        ctx.font = `600 30px ${theme.fontScript}, 'Noto Sans Devanagari', cursive`;
        ctx.fillStyle = theme.textPrimary;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.caption, cardCx, y + h - 36);
      }
      ctx.restore();
    });
  }

  function renderSceneLetter(ctx, dims, p, scene, story) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cx = width / 2;
    const cy = height / 2;

    const cardW = isLandscape ? width * 0.74 : width * 0.86;
    const letterBeats = splitTextIntoBeats(scene.text, isLandscape ? 16 : 13);
    const lFontSize = isLandscape ? 46 : (isSquare ? 42 : 52);
    const lineH = lFontSize * 1.42;
    ctx.save();
    ctx.font = `600 ${lFontSize}px ${theme.fontDisplay}, 'Noto Sans Devanagari', serif`;
    const maxBeatLines = Math.max(2, ...letterBeats.map(bt => wrapLines(ctx, bt, cardW - 120, isSquare ? 6 : 7).length));
    ctx.restore();

    const bodyHeight = Math.max(150, maxBeatLines * lineH);
    const cardH = isLandscape
      ? Math.max(460, Math.min(680, 310 + bodyHeight))
      : (isSquare
        ? Math.max(540, Math.min(760, 330 + bodyHeight))
        : Math.max(620, Math.min(940, 390 + bodyHeight)));
    const cardX = cx - cardW / 2;
    const cardY = cy - cardH / 2;

    // Phase 1 (0..0.22): Wax-sealed Stationery Envelope opens flap -> Paper slides out smoothly into calm sheet
    const envExitP = clamp01((p - 0.16) / 0.16);
    if (p < 0.32) {
      const ew = cardW * 0.68;
      const eh = Math.min(360, cardH * 0.48);
      const ex = cx - ew / 2;
      const ey = cy - eh / 2 + easeInOutCubic(envExitP) * (height * 0.38);
      const flapOpen = easeOutCubic(clamp01((p - 0.06) / 0.14));

      ctx.save();
      ctx.globalAlpha *= (1 - easeInOutCubic(envExitP));
      ctx.shadowColor = 'rgba(0,0,0,0.38)';
      ctx.shadowBlur = 28;
      drawRoundedRectPath(ctx, ex, ey, ew, eh, 22);
      const envG = ctx.createLinearGradient(ex, ey, ex, ey + eh);
      envG.addColorStop(0, theme.isDark ? '#3a243b' : '#f8eadb');
      envG.addColorStop(1, theme.isDark ? '#251526' : '#ead4bc');
      ctx.fillStyle = envG;
      ctx.fill();
      ctx.strokeStyle = hexToRgba(theme.accent, 0.55);
      ctx.lineWidth = 3;
      ctx.stroke();

      // Triangular Hinged Top Flap
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex + ew, ey);
      ctx.lineTo(cx, ey + lerp(eh * 0.58, -eh * 0.32, flapOpen));
      ctx.closePath();
      ctx.fillStyle = theme.isDark ? '#4a2b46' : '#fff2e2';
      ctx.fill();
      ctx.stroke();

      // Crimson Wax Seal popping before flap swings open
      if (flapOpen < 0.7) {
        ctx.globalAlpha *= clamp01(1 - flapOpen / 0.7);
        const sg = ctx.createRadialGradient(cx, ey + eh * 0.52, 4, cx, ey + eh * 0.52, 34);
        sg.addColorStop(0, '#ff4d6d');
        sg.addColorStop(1, '#800f2f');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(cx, ey + eh * 0.52, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '700 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💌', cx, ey + eh * 0.52 + 2);
      }
      ctx.restore();
    }

    // Phase 2 (0.14..1.0): Unfolded Gilded Parchment Letter Sheet
    const sheetP = easeOutExpo(clamp01((p - 0.12) / 0.22));
    if (sheetP <= 0.01) return;
    ctx.save();
    ctx.globalAlpha *= sheetP;
    ctx.translate(cx, cy + (1 - sheetP) * 95);
    ctx.scale(lerp(0.86, 1, sheetP), lerp(0.76, 1, sheetP));
    ctx.translate(-cx, -cy);

    drawGlassCard(ctx, cardX, cardY, cardW, cardH, 40, theme, clamp01((p - 0.16) / 0.45));

    // Delicate lined parchment ruled hairlines & inner gilded frame
    ctx.save();
    drawRoundedRectPath(ctx, cardX + 18, cardY + 18, cardW - 36, cardH - 36, 28);
    ctx.strokeStyle = hexToRgba(theme.accent, 0.26);
    ctx.lineWidth = 2;
    ctx.stroke();

    const contentTop = cardY + (isSquare ? 186 : 210);
    const contentBottom = cardY + cardH - (isSquare ? 96 : 115);
    ctx.strokeStyle = hexToRgba(theme.textSecondary, 0.08);
    ctx.lineWidth = 1.5;
    for (let ly = contentTop + 8; ly < contentBottom - 16; ly += lineH) {
      ctx.beginPath();
      ctx.moveTo(cardX + 54, ly + lineH * 0.34);
      ctx.lineTo(cardX + cardW - 54, ly + lineH * 0.34);
      ctx.stroke();
    }
    ctx.restore();

    // Wax seal medallion header crest
    const sealY = cardY + (isSquare ? 66 : 76);
    ctx.save();
    const sealR = isSquare ? 34 : 40;
    const sealGrad = ctx.createRadialGradient(cx - 10, sealY - 10, 4, cx, sealY, sealR);
    sealGrad.addColorStop(0, theme.primary);
    sealGrad.addColorStop(1, theme.accent);
    ctx.fillStyle = sealGrad;
    ctx.beginPath();
    ctx.arc(cx, sealY, sealR, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `700 ${isSquare ? 30 : 34}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('💌', cx, sealY + 2);
    ctx.restore();

    // Letter salutation
    ctx.font = `600 ${isLandscape ? 46 : (isSquare ? 44 : 54)}px ${theme.fontScript}`;
    ctx.fillStyle = theme.primary;
    ctx.textAlign = 'center';
    const salutation = story.letterSalutation || `Dearest ${story.recipientName},`;
    ctx.fillText(salutation, cx, cardY + (isSquare ? 142 : 162));

    // Large kinetic chunked typing inside letter card after envelope opens (p=0.22..0.98)
    const lState = resolveBeatTimeline(letterBeats, p, 0.22);
    const bodyCenterY = (contentTop + contentBottom) / 2;
    drawKineticTypingBlock(
      ctx, lState.beatText, cx, bodyCenterY,
      cardW - 120, isSquare ? 6 : 7,
      `${theme.fontDisplay}, 'Noto Sans Devanagari', serif`, '600',
      lFontSize, lineH, theme,
      lState.beatP, lState.isLast, p
    );

    if (lState.totalBeats > 1) {
      ctx.save();
      for (let di = 0; di < lState.totalBeats; di++) {
        const dx = cx + (di - (lState.totalBeats - 1) / 2) * 24;
        ctx.fillStyle = di === lState.beatIdx ? theme.accent : hexToRgba(theme.textSecondary, 0.28);
        ctx.beginPath();
        ctx.arc(dx, cardY + cardH - (isSquare ? 94 : 112), di === lState.beatIdx ? 6 : 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Signature finishes cleanly
    const signP = easeOutCubic(clamp01((p - 0.28) / 0.16));
    ctx.save();
    ctx.globalAlpha *= signP;
    ctx.font = `600 ${isLandscape ? 44 : (isSquare ? 42 : 50)}px ${theme.fontScript}`;
    ctx.fillStyle = theme.accent;
    const signoff = story.letterSignoff || (story.senderName ? `Forever yours, ${story.senderName}` : 'With all my heart ✨');
    ctx.fillText(signoff, cx, cardY + cardH - (isSquare ? 54 : 66));
    ctx.restore();

    ctx.restore();
  }

  function renderSceneReasons(ctx, dims, p, scene, story) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cx = width / 2;

    const headP = easeOutCubic(clamp01(p / 0.16));
    drawPillBadge(ctx, `💌 ${scene.title.toUpperCase()}`, cx, isLandscape ? 88 : (isSquare ? 76 : 130), theme, isLandscape ? 30 : (isSquare ? 32 : 38), headP);

    // Crafted Crystal Compliment Jar — large hero scale on left (16:9) or top (9:16/1:1)
    const jarX = isLandscape ? width * 0.19 : cx;
    const jarY = isLandscape ? height * 0.56 : (isSquare ? 285 : 445);
    const jarS = easeOutBack(clamp01(p / 0.18));
    const jarScale = (isLandscape ? 1.56 : (isSquare ? 1.06 : 1.56)) * jarS;
    const corkLift = easeOutBack(clamp01((p - 0.08) / 0.16)) * 42;

    ctx.save();
    ctx.translate(jarX, jarY);
    ctx.scale(jarScale, jarScale);

    // Warm radiant aura behind crystal jar
    const jGlow = ctx.createRadialGradient(0, 0, 14, 0, 0, 155);
    jGlow.addColorStop(0, hexToRgba(theme.primary, theme.isDark ? 0.34 : 0.24));
    jGlow.addColorStop(1, hexToRgba(theme.primary, 0));
    ctx.fillStyle = jGlow;
    ctx.beginPath();
    ctx.arc(0, 0, 155, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = theme.isDark ? 'rgba(0,0,0,0.45)' : 'rgba(65, 18, 40, 0.18)';
    ctx.shadowBlur = 22;
    drawRoundedRectPath(ctx, -64, -72, 128, 152, 34);
    ctx.fillStyle = theme.isDark ? hexToRgba(theme.primary, 0.28) : 'rgba(255, 255, 255, 0.90)';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = hexToRgba(theme.primary, theme.isDark ? 0.78 : 0.88);
    ctx.lineWidth = theme.isDark ? 3.5 : 4.5;
    ctx.stroke();

    // Specular jar glass highlight + neck lip + satin ribbon bow band
    ctx.fillStyle = theme.isDark ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.95)';
    drawRoundedRectPath(ctx, -48, -50, 12, 108, 6);
    ctx.fill();
    drawRoundedRectPath(ctx, -46, -86, 92, 18, 8);
    ctx.fillStyle = hexToRgba(theme.primary, theme.isDark ? 0.62 : 0.84);
    ctx.fill();
    // Neck collar ribbon
    drawRoundedRectPath(ctx, -50, -68, 100, 12, 6);
    ctx.fillStyle = theme.accent;
    ctx.fill();

    // Popping cork stopper
    ctx.save();
    ctx.translate(0, -100 - corkLift);
    ctx.rotate(corkLift * 0.008);
    drawRoundedRectPath(ctx, -30, -16, 60, 26, 7);
    ctx.fillStyle = theme.isDark ? '#c88c52' : '#9c5a25';
    ctx.fill();
    ctx.strokeStyle = theme.isDark ? 'rgba(255,255,255,0.25)' : 'rgba(60,30,10,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ['💖', '✨', '💌', '🌟'].forEach((em, ji) => {
      const bob = Math.sin(p * 10 + ji * 1.4) * 5;
      ctx.font = '700 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(em, (ji - 1.5) * 20, 18 + (ji % 2) * 18 + bob);
    });
    ctx.restore();

    // Generous, bold Reason cards sized cleanly across canvas
    const reasons = scene.reasons || [];
    const cardW = isLandscape ? width * 0.59 : width * 0.92;
    const cardLeft = isLandscape ? width * 0.34 : (cx - cardW / 2);
    const cardH = isLandscape
      ? (reasons.length >= 5 ? 112 : (reasons.length === 4 ? 132 : 154))
      : (isSquare
        ? (reasons.length >= 5 ? 98 : 126)
        : (reasons.length >= 5 ? 194 : (reasons.length === 4 ? 216 : 236)));
    const gap = isLandscape ? 22 : (isSquare ? 14 : (reasons.length >= 5 ? 24 : 34));
    const totalH = reasons.length * cardH + Math.max(0, reasons.length - 1) * gap;
    const startY = isLandscape
      ? ((height - totalH) / 2 + 28)
      : ((isSquare ? 396 : 612) + Math.max(0, ((height - (isSquare ? 450 : 760)) - totalH) * 0.25));

    reasons.forEach((reason, idx) => {
      const rp = easeOutBack(clamp01((p - 0.12 - idx * 0.05) / 0.18));
      const x = lerp(jarX - cardW * 0.35, cardLeft, rp);
      const y = lerp(jarY - cardH * 0.3, startY + idx * (cardH + gap), rp);

      ctx.save();
      ctx.globalAlpha *= clamp01((p - 0.12 - idx * 0.05) / 0.14);
      ctx.translate(x + cardW / 2, y + cardH / 2);
      ctx.scale(lerp(0.45, 1, rp), lerp(0.45, 1, rp));
      ctx.translate(-(x + cardW / 2), -(y + cardH / 2));

      drawGlassCard(ctx, x, y, cardW, cardH, 32, theme);

      const badgeX = x + (isLandscape ? 66 : (isSquare ? 64 : 74));
      const badgeY = y + cardH / 2;
      const badgeR = isLandscape ? 33 : (isSquare ? 32 : 38);
      ctx.fillStyle = theme.primary;
      ctx.beginPath();
      ctx.arc(badgeX, badgeY, badgeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${isLandscape ? 29 : (isSquare ? 28 : 34)}px ${theme.fontBody}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), badgeX, badgeY + 1);

      const rFont = isLandscape ? 35 : (isSquare ? 33 : 42);
      ctx.font = `600 ${rFont}px ${theme.fontBody}, 'Noto Sans Devanagari', sans-serif`;
      ctx.fillStyle = theme.textPrimary;
      ctx.textAlign = 'left';
      const rLines = wrapLines(ctx, reason, cardW - (isLandscape ? 154 : 172), 2);
      const lh = isLandscape ? 44 : (isSquare ? 42 : 52);
      const ty = badgeY - ((rLines.length - 1) * lh) / 2;
      rLines.forEach((l, li) => ctx.fillText(l, x + (isLandscape ? 122 : 138), ty + li * lh));
      ctx.restore();
    });
  }

  function drawCakeBerry(ctx, x, y, r, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.05);
    ctx.bezierCurveTo(-r * 0.95, -r * 1.05, -r * 1.25, r * 0.15, 0, r * 1.15);
    ctx.bezierCurveTo(r * 1.25, r * 0.15, r * 0.95, -r * 1.05, 0, -r * 1.05);
    ctx.closePath();
    ctx.fill();
    // Gloss highlight
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.25, r * 0.18, r * 0.42, -0.35, 0, Math.PI * 2);
    ctx.fill();
    // Tiny seeds
    ctx.fillStyle = 'rgba(255, 244, 180, 0.72)';
    [[-0.32, 0.12], [0.28, -0.04], [0, 0.45], [-0.18, -0.45]].forEach(([sx, sy]) => {
      ctx.beginPath();
      ctx.arc(r * sx, r * sy, Math.max(1.2, r * 0.08), 0, Math.PI * 2);
      ctx.fill();
    });
    // Leaf calyx
    ctx.fillStyle = '#43A047';
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, -r * 1.08);
    ctx.lineTo(0, -r * 0.72);
    ctx.lineTo(r * 0.55, -r * 1.08);
    ctx.lineTo(r * 0.14, -r * 1.28);
    ctx.lineTo(0, -r * 1.02);
    ctx.lineTo(-r * 0.14, -r * 1.28);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPatisserieKnife(ctx, x, y, angleRad, gleamP) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angleRad);

    // Subtle drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.moveTo(4, 6);
    ctx.quadraticCurveTo(58, 12, 118, 4);
    ctx.lineTo(120, 18);
    ctx.lineTo(4, 20);
    ctx.closePath();
    ctx.fill();

    // Brushed steel cake blade (blade tip points left toward x=0)
    const bladeGrad = ctx.createLinearGradient(0, -14, 0, 14);
    bladeGrad.addColorStop(0, '#F8FAFC');
    bladeGrad.addColorStop(0.45, '#CBD5E1');
    bladeGrad.addColorStop(1, '#94A3B8');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(-98, 2);
    ctx.quadraticCurveTo(-55, -14, 16, -12);
    ctx.lineTo(16, 12);
    ctx.lineTo(-82, 12);
    ctx.quadraticCurveTo(-96, 10, -98, 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Specular gleam traveling down the silver blade
    ctx.save();
    ctx.clip();
    const shineX = lerp(-96, 20, gleamP % 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.moveTo(shineX - 10, -18);
    ctx.lineTo(shineX + 8, -18);
    ctx.lineTo(shineX - 4, 18);
    ctx.lineTo(shineX - 22, 18);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Gold collar ferrule
    const colGrad = ctx.createLinearGradient(16, -14, 16, 14);
    colGrad.addColorStop(0, '#FFF5D1');
    colGrad.addColorStop(0.5, '#D4AF37');
    colGrad.addColorStop(1, '#8C6816');
    ctx.fillStyle = colGrad;
    drawRoundedRectPath(ctx, 14, -10, 16, 22, 4);
    ctx.fill();

    // Cream pearl handle
    const hGrad = ctx.createLinearGradient(30, -12, 30, 14);
    hGrad.addColorStop(0, '#FFFFFF');
    hGrad.addColorStop(0.55, '#F3E8D8');
    hGrad.addColorStop(1, '#CBB79C');
    ctx.fillStyle = hGrad;
    drawRoundedRectPath(ctx, 29, -11, 88, 24, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140, 104, 22, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.restore();
  }

  function drawCakeInteriorCavity(ctx, cakePal) {
    // 3D exposed V-cut interior wall inside main cake extending cleanly to right edge (no floating sliver!)
    const apexX = 24;
    const outerTopX = 122;
    const outerBotX = 186;
    const topY = -88;
    const botY = 98;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(apexX, topY);
    ctx.lineTo(outerTopX, -76);
    ctx.lineTo(outerTopX, -6);
    ctx.lineTo(outerBotX, 8);
    ctx.lineTo(outerBotX, botY);
    ctx.lineTo(apexX, botY + 12);
    ctx.closePath();
    ctx.clip();

    // Base sponge interior wall
    ctx.fillStyle = cakePal.sponge;
    ctx.fillRect(apexX - 4, topY - 4, outerBotX - apexX + 12, botY - topY + 24);

    // Subtle interior depth shading toward V-apex corner
    const cavShade = ctx.createLinearGradient(apexX, 0, outerBotX, 0);
    cavShade.addColorStop(0, 'rgba(35, 14, 10, 0.32)');
    cavShade.addColorStop(0.55, 'rgba(35, 14, 10, 0.10)');
    cavShade.addColorStop(1, 'rgba(35, 14, 10, 0)');
    ctx.fillStyle = cavShade;
    ctx.fillRect(apexX - 4, topY - 4, outerBotX - apexX + 12, botY - topY + 24);

    // Layered frosting & biscuit stripes across cut cross-section (Top tier + Bottom tier)
    const drawLayerBand = (y0, h, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(apexX, y0);
      ctx.lineTo(outerBotX + 4, y0 + 12);
      ctx.lineTo(outerBotX + 4, y0 + 12 + h);
      ctx.lineTo(apexX, y0 + h);
      ctx.closePath();
      ctx.fill();
    };
    drawLayerBand(-88, 13, cakePal.drip);
    drawLayerBand(-54, 9, cakePal.dripHighlight);
    drawLayerBand(-34, 11, cakePal.biscuit);
    drawLayerBand(-8, 15, cakePal.drip);
    drawLayerBand(32, 11, cakePal.dripHighlight);
    drawLayerBand(66, 15, cakePal.biscuit);

    // Crisp apex crease vertical line + outer cut edge highlight
    ctx.strokeStyle = 'rgba(55, 22, 16, 0.42)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(apexX + 1, topY);
    ctx.lineTo(apexX + 1, botY + 12);
    ctx.stroke();

    ctx.restore();
  }

  function drawCakeSliceOnPlate(ctx, plateX, plateY, scaleP, cakeStyleId, cakePal, theme) {
    if (scaleP <= 0.02) return;
    ctx.save();
    ctx.translate(plateX, plateY);
    ctx.scale(scaleP, scaleP);

    // Dessert plate cast shadow
    ctx.fillStyle = theme.isDark ? 'rgba(0, 0, 0, 0.42)' : 'rgba(62, 34, 42, 0.22)';
    ctx.beginPath();
    ctx.ellipse(2, 12, 92, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gold-rimmed porcelain dessert plate
    const plateRim = ctx.createLinearGradient(-88, 0, 88, 0);
    plateRim.addColorStop(0, cakePal.standDark);
    plateRim.addColorStop(0.5, cakePal.standHighlight);
    plateRim.addColorStop(1, cakePal.standDark);
    ctx.fillStyle = plateRim;
    ctx.beginPath();
    ctx.ellipse(0, 4, 88, 21, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFDF9';
    ctx.beginPath();
    ctx.ellipse(0, 2, 76, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 175, 130, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // ===== 3D TRIANGULAR LAYERED CAKE SLICE WEDGE =====
    // Nose point at left (-54, 0), wide curved back at right (+52, -4)
    const nX = -56;
    const rX = 52;
    const bTop = -44;
    const bBot = 2;

    // 1. Bottom slice sponge body (front triangular cut face + curved right exterior wall)
    ctx.fillStyle = cakePal.sponge;
    ctx.beginPath();
    ctx.moveTo(nX, bTop + 12);
    ctx.lineTo(rX, bTop - 8);
    ctx.quadraticCurveTo(rX + 18, (bTop + bBot) / 2, rX, bBot);
    ctx.lineTo(nX, bBot + 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = cakePal.outline;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Left exposed cut layers inside the slice (sponge -> cream -> biscuit crumb -> sponge)
    const drawSliceStripe = (yRel, h, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(nX + 2, bTop + 12 + yRel);
      ctx.lineTo(rX - 2, bTop - 6 + yRel);
      ctx.lineTo(rX - 2, bTop - 6 + yRel + h);
      ctx.lineTo(nX + 2, bTop + 12 + yRel + h);
      ctx.closePath();
      ctx.fill();
    };
    drawSliceStripe(15, 7, cakePal.dripHighlight);
    drawSliceStripe(27, 9, cakePal.biscuit);

    // Top-tier mini block sitting on rear half of wedge!
    const tNX = -24;
    const tRX = 46;
    const tTop = -84;
    const tBot = -46;
    ctx.fillStyle = cakePal.sponge;
    ctx.beginPath();
    ctx.moveTo(tNX, tTop + 10);
    ctx.lineTo(tRX, tTop - 4);
    ctx.quadraticCurveTo(tRX + 10, (tTop + tBot) / 2, tRX, tBot);
    ctx.lineTo(tNX, tBot + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Upper cut cream + biscuit stripe
    ctx.fillStyle = cakePal.biscuit;
    ctx.beginPath();
    ctx.moveTo(tNX + 2, tTop + 25);
    ctx.lineTo(tRX - 2, tTop + 13);
    ctx.lineTo(tRX - 2, tTop + 20);
    ctx.lineTo(tNX + 2, tTop + 32);
    ctx.closePath();
    ctx.fill();

    // Glossy glaze roof + front drip on BOTH wedge tiers
    ctx.fillStyle = cakePal.drip;
    ctx.beginPath();
    ctx.moveTo(nX, bTop + 12);
    ctx.lineTo(rX, bTop - 8);
    ctx.quadraticCurveTo(rX + 12, bTop - 2, rX + 4, bTop + 10);
    ctx.quadraticCurveTo(10, bTop + 18, nX, bTop + 16);
    ctx.closePath();
    ctx.fill();

    // Top glaze wedge crown
    ctx.fillStyle = cakePal.drip;
    ctx.beginPath();
    ctx.moveTo(tNX, tTop + 10);
    ctx.lineTo(tRX, tTop - 12);
    ctx.quadraticCurveTo(tRX + 14, tTop - 2, tRX, tTop + 8);
    ctx.quadraticCurveTo(14, tTop + 20, tNX, tTop + 15);
    ctx.closePath();
    ctx.fill();

    // Pearl bead on wedge back base
    const pg = ctx.createRadialGradient(rX - 2, bBot - 4, 1, rX, bBot - 2, 5.5);
    pg.addColorStop(0, '#FFFDF0');
    pg.addColorStop(0.55, cakePal.pearl);
    pg.addColorStop(1, cakePal.standDark);
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(rX - 6, bBot - 1, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Matching flavor topping perched on the slice crown!
    if (cakeStyleId === 'C2') {
      ctx.fillStyle = '#2B1006';
      ctx.beginPath();
      ctx.arc(16, tTop - 4, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (cakeStyleId === 'C6') {
      ctx.save();
      ctx.translate(16, tTop - 4);
      ctx.rotate(0.25);
      ctx.fillStyle = '#E67E00';
      drawRoundedRectPath(ctx, -7, -7, 14, 14, 3);
      ctx.fill();
      ctx.restore();
    } else if (cakeStyleId === 'C5') {
      ctx.fillStyle = '#7B1FA2';
      ctx.beginPath();
      ctx.arc(16, tTop - 4, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (cakeStyleId === 'C4') {
      ctx.fillStyle = '#FF1744';
      ctx.beginPath();
      ctx.arc(16, tTop - 4, 10, 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawCakeBerry(ctx, 16, tTop - 6, 11, cakeStyleId === 'C3' ? '#FF4081' : '#E91E63');
    }

    ctx.restore();
  }

  function renderSceneCake(ctx, dims, p, scene, story) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cakeStyleId = scene.cake?.styleId || 'C1';
    const cakePal = CAKE_PALETTES[cakeStyleId] || CAKE_PALETTES.C1;

    // Phase timing:
    // 0..0.44 lit candles | 0.44..0.55 blow out + smoke | 0.55..0.98 cake cutting & plated slice!
    const blownOut = p >= 0.52;
    const cutP = clamp01((p - 0.55) / 0.41);
    const cuttingActive = p > 0.55;
    const knifeEnterP = easeOutCubic(clamp01(cutP / 0.22));
    const sliceDownP = easeInOutCubic(clamp01((cutP - 0.18) / 0.28));
    const pullOutP = easeInOutCubic(clamp01((cutP - 0.44) / 0.42));

    const cakeShiftX = lerp(0, isLandscape ? -48 : -44, pullOutP);
    const cx = (isLandscape ? width * 0.30 : width / 2) + cakeShiftX;
    const cy = isLandscape ? height * 0.56 : (isSquare ? height * 0.49 : height * 0.49);

    // Enlarged frosted stage framing card
    const frameW = isLandscape ? width * 0.91 : width * 0.92;
    const frameH = isLandscape ? height * 0.84 : (isSquare ? height * 0.88 : height * 0.84);
    drawGlassCard(ctx, width / 2 - frameW / 2, height / 2 - frameH / 2, frameW, frameH, 46, theme, clamp01((p - 0.15) / 0.6));

    const baseScale = isSquare ? 1.10 : (isLandscape ? 1.16 : lerp(1.40, 1.24, pullOutP));
    const enterP = easeOutBack(clamp01(p / 0.22)) * baseScale;

    // Title pill badge transitions across the ceremony stages
    const badgeLabel = cutP >= 0.42
      ? '🍰 TIME FOR CAKE!'
      : (blownOut ? '🎉 WISH GRANTED!' : '🎂 MAKE A WISH');
    drawPillBadge(
      ctx,
      badgeLabel,
      isLandscape ? width * 0.72 : width / 2,
      isLandscape ? height * 0.28 : (isSquare ? height * 0.145 : height * 0.155),
      theme,
      isLandscape ? 32 : (isSquare ? 32 : 38),
      easeOutCubic(clamp01(p / 0.2))
    );

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(enterP, enterP);

    // Customizer-inspired radial patisserie stage halo so light cakes pop on pale cards
    const halo = ctx.createRadialGradient(0, -10, 20, 0, -10, 290);
    halo.addColorStop(0, `rgba(${cakePal.stageTint}, ${theme.isDark ? 0.24 : 0.62})`);
    halo.addColorStop(0.58, `rgba(${cakePal.stageTint}, ${theme.isDark ? 0.10 : 0.28})`);
    halo.addColorStop(1, `rgba(${cakePal.stageTint}, 0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, -10, 290, 0, Math.PI * 2);
    ctx.fill();

    // Soft cast shadow under pedestal
    ctx.fillStyle = theme.isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(62, 34, 42, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 174, 170, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Helper: 3D metallic stand gradient
    const makeMetallicGrad = (halfW) => {
      const g = ctx.createLinearGradient(-halfW, 0, halfW, 0);
      g.addColorStop(0, cakePal.standDark);
      g.addColorStop(0.24, cakePal.stand);
      g.addColorStop(0.46, cakePal.standHighlight);
      g.addColorStop(0.68, cakePal.stand);
      g.addColorStop(1, cakePal.standDark);
      return g;
    };

    // Pedestal Base Oval + Column + Upper Platter
    ctx.fillStyle = makeMetallicGrad(146);
    ctx.beginPath();
    ctx.ellipse(0, 162, 146, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = cakePal.standDark;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = makeMetallicGrad(36);
    ctx.beginPath();
    ctx.moveTo(-22, 114);
    ctx.lineTo(-34, 162);
    ctx.quadraticCurveTo(0, 170, 34, 162);
    ctx.lineTo(22, 114);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = cakePal.standDark;
    ctx.beginPath();
    ctx.ellipse(0, 118, 228, 30, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = makeMetallicGrad(228);
    ctx.beginPath();
    ctx.ellipse(0, 112, 228, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = cakePal.standDark;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.save();
    ctx.globalAlpha *= 0.65;
    ctx.fillStyle = cakePal.standHighlight;
    ctx.beginPath();
    ctx.ellipse(0, 108, 214, 23, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3D Cylindrical Sponge Gradient Factory
    const makeSpongeGrad = (halfW) => {
      const g = ctx.createLinearGradient(-halfW, 0, halfW, 0);
      g.addColorStop(0, cakePal.spongeLeft);
      g.addColorStop(0.28, cakePal.sponge);
      g.addColorStop(0.45, cakePal.spongeHi);
      g.addColorStop(0.72, cakePal.sponge);
      g.addColorStop(1, cakePal.spongeRight);
      return g;
    };

    const showCavity = pullOutP > 0.02;
    if (showCavity) {
      drawCakeInteriorCavity(ctx, cakePal);
    }

    // Wrap tiers & glaze in an even-odd wedge clip once slice begins sliding out cleanly
    ctx.save();
    if (showCavity) {
      ctx.beginPath();
      ctx.rect(-360, -340, 720, 560);
      // Carve clean front-right wedge cavity all the way past right cake silhouette
      ctx.moveTo(24, -108);
      ctx.lineTo(132, -108);
      ctx.lineTo(192, -10);
      ctx.lineTo(192, 114);
      ctx.lineTo(24, 118);
      ctx.closePath();
      ctx.clip('evenodd');
    }

    // ===== BOTTOM CAKE TIER =====
    const bW = 180;
    const bTopY = 6;
    const bBotY = 92;
    const bCurve = 26;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-bW, bTopY);
    ctx.lineTo(-bW, bBotY);
    ctx.bezierCurveTo(-bW, bBotY + bCurve, bW, bBotY + bCurve, bW, bBotY);
    ctx.lineTo(bW, bTopY);
    ctx.closePath();
    ctx.fillStyle = makeSpongeGrad(bW);
    ctx.fill();
    ctx.strokeStyle = cakePal.outline;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.clip();

    // Curved biscuit filling stripe inside bottom tier
    ctx.fillStyle = cakePal.biscuit;
    ctx.beginPath();
    ctx.moveTo(-bW, 66);
    ctx.bezierCurveTo(-90, 86, 90, 86, bW, 66);
    ctx.lineTo(bW, 80);
    ctx.bezierCurveTo(90, 100, -90, 100, -bW, 80);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 9 Golden Pearl Piping Beads along bottom tier curve
    [-162, -126, -88, -46, 0, 46, 88, 126, 162].forEach((px, idx) => {
      const tNorm = px / bW;
      const py = bBotY + 14 * (1 - tNorm * tNorm * 0.72) - (idx === 0 || idx === 8 ? 3 : 0);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.arc(px + 1, py + 2.5, 6.5, 0, Math.PI * 2);
      ctx.fill();

      const pg = ctx.createRadialGradient(px - 2, py - 2, 1, px, py, 6.5);
      pg.addColorStop(0, '#FFFDF0');
      pg.addColorStop(0.55, cakePal.pearl);
      pg.addColorStop(1, cakePal.standDark);
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px, py, 6.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Bottom tier glaze drips & top icing ellipse
    const dripGradB = ctx.createLinearGradient(-bW, 0, bW, 0);
    dripGradB.addColorStop(0, cakePal.dripDeep);
    dripGradB.addColorStop(0.35, cakePal.drip);
    dripGradB.addColorStop(0.55, cakePal.drip);
    dripGradB.addColorStop(1, cakePal.dripDeep);

    ctx.fillStyle = dripGradB;
    ctx.beginPath();
    ctx.moveTo(-bW, bTopY);
    ctx.bezierCurveTo(-158, 44, -142, 62, -118, 62);
    ctx.bezierCurveTo(-101, 62, -89, 34, -72, 18);
    ctx.bezierCurveTo(-55, 46, -38, 76, -16, 76);
    ctx.bezierCurveTo(6, 76, 22, 38, 39, 18);
    ctx.bezierCurveTo(56, 42, 78, 68, 100, 68);
    ctx.bezierCurveTo(123, 68, 140, 42, bW, bTopY);
    ctx.closePath();
    ctx.fill();

    // Bottom glaze specular sheen highlights
    ctx.strokeStyle = cakePal.dripHighlight;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.save();
    ctx.globalAlpha *= 0.65;
    ctx.beginPath();
    ctx.moveTo(-154, 18); ctx.bezierCurveTo(-144, 34, -128, 34, -122, 18);
    ctx.moveTo(-48, 24); ctx.bezierCurveTo(-38, 46, -22, 46, -16, 24);
    ctx.moveTo(64, 24); ctx.bezierCurveTo(75, 42, 90, 42, 96, 24);
    ctx.stroke();
    ctx.restore();

    // Bottom tier icing cap ellipse
    ctx.fillStyle = cakePal.drip;
    ctx.beginPath();
    ctx.ellipse(0, bTopY, bW, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = cakePal.dripDeep;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // ===== TOP CAKE TIER =====
    const tW = 118;
    const tTopY = -88;
    const tBotY = -8;
    const tCurve = 20;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, tBotY + 7, tW + 6, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-tW, tTopY);
    ctx.lineTo(-tW, tBotY);
    ctx.bezierCurveTo(-tW, tBotY + tCurve, tW, tBotY + tCurve, tW, tBotY);
    ctx.lineTo(tW, tTopY);
    ctx.closePath();
    ctx.fillStyle = makeSpongeGrad(tW);
    ctx.fill();
    ctx.strokeStyle = cakePal.outline;
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.clip();

    // Delicate filling ribbon on top tier
    ctx.fillStyle = cakePal.biscuit;
    ctx.beginPath();
    ctx.moveTo(-tW, -32);
    ctx.bezierCurveTo(-60, -18, 60, -18, tW, -32);
    ctx.lineTo(tW, -22);
    ctx.bezierCurveTo(60, -8, -60, -8, -tW, -22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Top tier glaze drips
    ctx.fillStyle = dripGradB;
    ctx.beginPath();
    ctx.moveTo(-tW, tTopY);
    ctx.bezierCurveTo(-96, -54, -80, -37, -62, -37);
    ctx.bezierCurveTo(-44, -37, -28, -64, -12, -76);
    ctx.bezierCurveTo(5, -58, 22, -32, 44, -32);
    ctx.bezierCurveTo(66, -32, 84, -60, tW, tTopY);
    ctx.closePath();
    ctx.fill();

    // Top glaze specular highlights
    ctx.strokeStyle = cakePal.dripHighlight;
    ctx.lineWidth = 3.6;
    ctx.save();
    ctx.globalAlpha *= 0.65;
    ctx.beginPath();
    ctx.moveTo(-94, -80); ctx.bezierCurveTo(-84, -64, -68, -64, -62, -80);
    ctx.moveTo(12, -74); ctx.bezierCurveTo(22, -56, 38, -56, 44, -74);
    ctx.stroke();
    ctx.restore();

    // Top tier icing cap ellipse
    ctx.fillStyle = cakePal.drip;
    ctx.beginPath();
    ctx.ellipse(0, tTopY, tW, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = cakePal.dripDeep;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Close even-odd slice notch clip
    ctx.restore();

    // Vertical incision line appearing smoothly as knife cuts downward before slice pulls away
    if (cuttingActive && sliceDownP > 0.05 && !showCavity) {
      const cutY = lerp(-86, 102, sliceDownP);
      ctx.save();
      ctx.strokeStyle = 'rgba(42, 14, 10, 0.58)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(72, -82);
      ctx.lineTo(86, cutY);
      ctx.stroke();
      // Cut sparks along descending blade
      for (let k = 0; k < 5; k++) {
        const sp = ((cutP * 4 + k * 0.2) % 1);
        ctx.fillStyle = k % 2 === 0 ? '#FFD166' : '#FFFFFF';
        ctx.globalAlpha = 1 - sp;
        ctx.beginPath();
        ctx.arc(82 + (k - 2) * 14 * sp, cutY - sp * 18, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // ===== SIGNATURE PATISSERIE TOPPINGS BY STYLE (C1..C6) =====
    if (cakeStyleId === 'C2') {
      [[-142, -6, 13], [-74, -95, 14], [0, -98, 16]].concat(showCavity ? [] : [[142, -6, 13], [74, -95, 14]]).forEach(([tx, ty, tr]) => {
        const tg = ctx.createRadialGradient(tx - tr * 0.3, ty - tr * 0.3, 2, tx, ty, tr);
        tg.addColorStop(0, '#6D351A');
        tg.addColorStop(0.55, '#2B1006');
        tg.addColorStop(1, '#140602');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(tx, ty, tr, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (cakeStyleId === 'C6') {
      [[-144, -8, 18, 0.3], [-72, -96, 18, 0.35]].concat(showCavity ? [] : [[144, -8, 18, -0.3], [72, -96, 18, -0.35]]).forEach(([cxp, cyp, s, ang]) => {
        ctx.save();
        ctx.translate(cxp, cyp);
        ctx.rotate(ang);
        ctx.fillStyle = '#E67E00';
        drawRoundedRectPath(ctx, -s / 2, -s / 2, s, s, 4);
        ctx.fill();
        ctx.strokeStyle = '#FFE082';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      });
      ctx.fillStyle = '#B84300';
      ctx.beginPath();
      ctx.arc(0, -97, 15, 0, Math.PI * 2);
      ctx.fill();
    } else if (cakeStyleId === 'C5') {
      [[-142, -6, 13, '#7B1FA2'], [-72, -95, 14, '#5E157A'], [0, -98, 16, '#8E24AA']].concat(showCavity ? [] : [[142, -6, 13, '#7B1FA2'], [72, -95, 14, '#5E157A']]).forEach(([tx, ty, tr, col]) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(tx, ty, tr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(233, 213, 255, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });
    } else if (cakeStyleId === 'C4') {
      [[-144, -6, 12, '#FF1744'], [-74, -95, 12, '#00E676']].concat(showCavity ? [] : [[144, -6, 12, '#2979FF'], [74, -95, 12, '#FFD600']]).forEach(([tx, ty, tr, col]) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(tx, ty, tr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(tx - 3, ty - 3, 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.strokeStyle = '#2E7D32';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -104);
      ctx.quadraticCurveTo(10, -124, 24, -120);
      ctx.stroke();
      ctx.fillStyle = '#D5002B';
      ctx.beginPath();
      ctx.arc(0, -98, 15, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const berryCol = cakeStyleId === 'C3' ? '#FF4081' : '#E91E63';
      (showCavity ? [-144] : [-144, 144]).forEach(rx => {
        ctx.fillStyle = '#FFFDF8';
        ctx.beginPath();
        ctx.arc(rx, -6, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = cakePal.outline;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      });
      drawCakeBerry(ctx, -68, -94, 15, berryCol);
      if (!showCavity) drawCakeBerry(ctx, 68, -94, 15, berryCol);
      drawCakeBerry(ctx, 0, -98, 18, berryCol);
    }

    // ===== 5 STAGGERED DIAGONAL-STRIPED CANDLES ON CROWN ARC =====
    const candleSpecs = [
      { x: -84, h: 60 },
      { x: -42, h: 72 },
      { x: 0, h: 84 },
      { x: 42, h: 72 },
      { x: 84, h: 60 }
    ];
    candleSpecs.forEach(({ x: candleX, h: candleH }, idx) => {
      const baseY = tTopY - 8;
      const topY = baseY - candleH;
      const cW = 14;

      ctx.save();
      drawRoundedRectPath(ctx, candleX - cW / 2, topY, cW, candleH, 5);
      ctx.fillStyle = cakePal.candle;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = cakePal.candleStripe;
      ctx.lineWidth = 4.5;
      for (let sy = topY + 8; sy < baseY + 12; sy += 16) {
        ctx.beginPath();
        ctx.moveTo(candleX - cW / 2 - 2, sy);
        ctx.lineTo(candleX + cW / 2 + 2, sy + 10);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = cakePal.isDarkCake ? 'rgba(255,255,255,0.28)' : 'rgba(90, 45, 55, 0.34)';
      ctx.lineWidth = 1.6;
      drawRoundedRectPath(ctx, candleX - cW / 2, topY, cW, candleH, 5);
      ctx.stroke();
      ctx.restore();

      // Wick
      ctx.strokeStyle = '#333333';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(candleX, topY);
      ctx.lineTo(candleX, topY - 9);
      ctx.stroke();

      const flameOutAt = 0.44 + idx * 0.022;
      if (p < flameOutAt) {
        const blowApproach = clamp01((p - (flameOutAt - 0.07)) / 0.07);
        const flicker = Math.sin(p * 44 + idx * 1.9) * (2.5 + blowApproach * 6) + blowApproach * 8;
        const flameY = topY - 22;

        const glow = ctx.createRadialGradient(candleX + flicker * 0.3, flameY, 2, candleX, flameY, 34);
        glow.addColorStop(0, 'rgba(255, 165, 20, 0.72)');
        glow.addColorStop(0.55, 'rgba(255, 130, 0, 0.22)');
        glow.addColorStop(1, 'rgba(255, 130, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(candleX, flameY, 34, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FF6D00';
        ctx.beginPath();
        ctx.moveTo(candleX, topY - 9);
        ctx.bezierCurveTo(candleX - 11, topY - 19, candleX - 7, topY - 33, candleX + flicker * 0.65, topY - 40);
        ctx.bezierCurveTo(candleX + 7, topY - 33, candleX + 11, topY - 19, candleX, topY - 9);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#FFB703';
        ctx.beginPath();
        ctx.ellipse(candleX + flicker * 0.3, topY - 21, 5.5, 11, flicker * 0.03, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFF8E1';
        ctx.beginPath();
        ctx.ellipse(candleX + flicker * 0.15, topY - 18, 2.8, 6.2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const smokeAge = clamp01((p - flameOutAt) / 0.28);
        if (smokeAge < 1) {
          ctx.save();
          ctx.globalAlpha = (1 - smokeAge) * 0.62;
          ctx.fillStyle = theme.isDark ? '#cbd5e1' : '#64748b';
          for (let w = 0; w < 2; w++) {
            const ageOffset = Math.max(0, smokeAge - w * 0.08);
            const sx = candleX + Math.sin(ageOffset * 9 + idx + w) * 11;
            const sy = topY - 14 - ageOffset * 64;
            ctx.beginPath();
            ctx.arc(sx, sy, 6 + ageOffset * 13, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
    });

    // ===== SEVERED 3D CAKE SLICE ON SPARKLING DESSERT PLATE + KNIFE =====
    if (cuttingActive) {
      const targetPlateX = isLandscape ? 236 : 216;
      const targetPlateY = 148;
      const slideX = lerp(96, targetPlateX, pullOutP);
      const liftArc = Math.sin(pullOutP * Math.PI) * 18;
      const slideY = lerp(104, targetPlateY, pullOutP) - liftArc;

      if (pullOutP > 0.04) {
        const plateScale = easeOutBack(clamp01(pullOutP * 1.3)) * 1.16;
        drawCakeSliceOnPlate(ctx, slideX, slideY, plateScale, cakeStyleId, cakePal, theme);

        // Joyful star sparkles dancing above served slice
        if (pullOutP > 0.55) {
          const spP = clamp01((pullOutP - 0.55) / 0.45);
          [[-36, -98], [44, -84], [4, -116]].forEach(([ox, oy], idx) => {
            ctx.save();
            ctx.globalAlpha = spP * (0.65 + 0.35 * Math.sin(p * 18 + idx * 2));
            drawSparkleStar(ctx, slideX + ox, slideY + oy, 10, idx % 2 === 0 ? '#FFD166' : cakePal.dripHighlight);
            ctx.restore();
          });
        }
      }

      // Gleaming Patisserie Cake Knife choreography (enter -> downward cut -> gracefully lifts out after plating!)
      const liftAwayP = easeOutCubic(clamp01((cutP - 0.58) / 0.34));
      const kxStart = 280;
      const kyStart = -220;
      const kxCut = 152;
      const kyCutTop = -92;
      const kyCutBot = 92;
      const kx = lerp(kxStart, kxCut, knifeEnterP) + liftAwayP * 110;
      const ky = pullOutP > 0.15
        ? lerp(kyCutBot, -110, liftAwayP)
        : lerp(kyStart, lerp(kyCutTop, kyCutBot, sliceDownP), knifeEnterP);
      const kAng = lerp(-0.52, -0.14, sliceDownP) - liftAwayP * 0.32;
      const kAlpha = easeOutCubic(clamp01(cutP / 0.15)) * (1 - clamp01((liftAwayP - 0.45) / 0.55));
      if (kAlpha > 0.02) {
        ctx.save();
        ctx.globalAlpha *= kAlpha;
        drawPatisserieKnife(ctx, kx, ky, kAng, cutP * 2.8);
        ctx.restore();
      }
    }

    // Celebratory radial confetti & twin golden cake sparkler fountains after candles blow out
    if (p > 0.48) {
      const burstP = clamp01((p - 0.48) / 0.48);
      const cols = theme.isDark
        ? [theme.primary, theme.secondary, theme.accent, '#ff6b6b', '#4cc9f0']
        : [theme.primary, '#c9184a', '#7b2cbf', '#0284c7', '#d97706'];
      for (let i = 0; i < 32; i++) {
        const ang = (i / 32) * Math.PI * 2;
        const dist = easeOutExpo(burstP) * (175 + (i % 4) * 90);
        const px = Math.cos(ang) * dist;
        const py = -85 + Math.sin(ang) * dist * 0.78 + burstP * burstP * 115;
        ctx.save();
        ctx.globalAlpha = 1 - burstP * 0.75;
        ctx.fillStyle = cols[i % cols.length];
        ctx.translate(px, py);
        ctx.rotate(burstP * 7 + i);
        ctx.fillRect(-8, -4, 16, 8);
        ctx.restore();
      }
      [-105, 105].forEach(fx => {
        for (let s = 0; s < 10; s++) {
          const sp = ((p * 2.4 + s * 0.14) % 1);
          const sx = fx + (s - 4.5) * 9 * sp;
          const sy = -88 - easeOutCubic(sp) * 95 + sp * sp * 35;
          ctx.save();
          ctx.globalAlpha = 1 - sp;
          ctx.fillStyle = s % 2 === 0 ? '#ff9f1c' : '#ffe066';
          ctx.beginPath();
          ctx.arc(sx, sy, 3.6 * (1 - sp * 0.5), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      });
    }
    ctx.restore();

    // Wish text banner reveals calmly early (p=0.14..0.28) — enlarged for confident reading
    const wishX = isLandscape ? width * 0.72 : width / 2;
    const wishY = isLandscape ? height * 0.57 : (isSquare ? height * 0.84 : height * 0.80);
    const wishW = isLandscape ? width * 0.40 : width * 0.86;
    const wishP = easeOutCubic(clamp01((p - 0.14) / 0.16));
    ctx.save();
    ctx.globalAlpha *= wishP;
    ctx.font = `700 ${isLandscape ? 56 : (isSquare ? 48 : 66)}px ${theme.fontDisplay}, 'Noto Sans Devanagari', sans-serif`;
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const wLines = wrapLines(ctx, scene.cake?.wish || `Happy Birthday ${story.recipientName}!`, wishW, 3);
    wLines.forEach((l, i) => ctx.fillText(l, wishX, wishY + i * (isSquare ? 58 : 78)));
    ctx.restore();
  }

  function renderSceneProposal(ctx, dims, p, scene, story) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cx = width / 2;
    const cy = height / 2;

    const cardW = isLandscape ? width * 0.76 : width * 0.86;
    const cardH = isLandscape ? 640 : (isSquare ? 780 : 1020);
    drawGlassCard(ctx, cx - cardW / 2, cy - cardH / 2, cardW, cardH, 46, theme, clamp01((p - 0.14) / 0.5));

    // Hinged Velvet Ring Box opening to reveal faceted sparkling Diamond Solitaire!
    const ringY = cy - (isLandscape ? 120 : (isSquare ? 155 : 195));
    const boxAppear = easeOutBack(clamp01(p / 0.14));
    const lidOpen = easeOutBack(clamp01((p - 0.08) / 0.18));

    ctx.save();
    ctx.translate(cx, ringY);
    ctx.scale(boxAppear, boxAppear);

    // Warm starburst halo behind opened box
    const rg = ctx.createRadialGradient(0, -10, 6, 0, -10, 160);
    rg.addColorStop(0, hexToRgba(theme.accent, 0.45 * lidOpen));
    rg.addColorStop(1, hexToRgba(theme.accent, 0));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, -10, 160, 0, Math.PI * 2);
    ctx.fill();

    // Velvet Ring Box Base + satin cushion
    drawRoundedRectPath(ctx, -64, 18, 128, 44, 14);
    const boxGrad = ctx.createLinearGradient(-64, 18, 64, 62);
    boxGrad.addColorStop(0, '#4a061b');
    boxGrad.addColorStop(0.5, '#7f0d32');
    boxGrad.addColorStop(1, '#3b0414');
    ctx.fillStyle = boxGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 200, 88, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Hinged Lid swinging upward
    ctx.save();
    ctx.translate(0, 18);
    ctx.scale(1, lerp(1, -0.58, lidOpen));
    drawRoundedRectPath(ctx, -64, -40, 128, 42, 16);
    ctx.fillStyle = '#5f0923';
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 200, 88, 0.45)';
    ctx.stroke();
    ctx.restore();

    // Faceted Diamond Ring rising softly out of velvet box
    const ringLift = lerp(16, -24, lidOpen);
    ctx.save();
    ctx.translate(0, ringLift);
    // Gold band loop
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 18, 22, 0, Math.PI * 2);
    ctx.stroke();
    // Faceted Diamond prism
    ctx.fillStyle = '#e0f7ff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(18, -14);
    ctx.lineTo(0, 2);
    ctx.lineTo(-18, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 4-point star shimmer gleam
    if (lidOpen > 0.4) {
      const gleamS = (0.7 + 0.3 * Math.sin(p * 14)) * lidOpen;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(14, -28 - 14 * gleamS);
      ctx.quadraticCurveTo(14, -28, 14 + 14 * gleamS, -28);
      ctx.quadraticCurveTo(14, -28, 14, -28 + 14 * gleamS);
      ctx.quadraticCurveTo(14, -28, 14 - 14 * gleamS, -28);
      ctx.quadraticCurveTo(14, -28, 14, -28 - 14 * gleamS);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();

    // Proposal Question settles smoothly by p=0.34 so viewer reads unhurriedly
    const qP = easeOutExpo(clamp01((p - 0.14) / 0.20));
    ctx.save();
    ctx.globalAlpha *= qP;
    ctx.font = `700 ${isLandscape ? 50 : (isSquare ? 44 : 54)}px ${theme.fontDisplay}, 'Noto Sans Devanagari', serif`;
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const qLines = wrapLines(ctx, scene.proposal?.question || '', cardW - 140, 4);
    const qStartY = cy + (isLandscape ? 25 : 18) - ((qLines.length - 1) * 60) / 2;
    qLines.forEach((l, i) => ctx.fillText(l, cx, qStartY + i * 62));
    ctx.restore();

    // Celebration pill shines calmly from p=0.38..1.0
    if (p > 0.32) {
      const yesP = easeOutBack(clamp01((p - 0.32) / 0.16));
      drawPillBadge(ctx, `💖 ${scene.proposal?.celebrationMsg || 'Forever & Always'}`, cx, cy + (isLandscape ? 205 : (isSquare ? 225 : 270)), theme, isLandscape ? 26 : 28, yesP);
    }
  }

  function renderSceneBouquetOrHug(ctx, dims, p, scene, story, assets) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cx = width / 2;
    const cy = height / 2;

    const cardW = isLandscape ? width * 0.90 : width * 0.92;
    const cardH = isLandscape ? height * 0.84 : (isSquare ? height * 0.88 : height * 0.84);
    const cardX = cx - cardW / 2;
    const cardY = cy - cardH / 2;
    drawGlassCard(ctx, cardX, cardY, cardW, cardH, 46, theme, clamp01((p - 0.10) / 0.5));

    const isBouquet = scene.type === 'bouquet';
    const badgeX = isLandscape ? width * 0.67 : cx;
    const badgeY = isLandscape ? height * 0.29 : cardY + (isSquare ? 78 : 96);
    drawPillBadge(
      ctx,
      isBouquet ? '💐 BLOOMS FOR YOU' : '🤗 SENDING A WARM HUG',
      badgeX,
      badgeY,
      theme,
      isLandscape ? 30 : (isSquare ? 30 : 38),
      easeOutCubic(clamp01(p / 0.16))
    );

    const bouquetImg = isBouquet ? assets.get(`/assets/flowers/${scene.bouquet?.bouquetId || 'F2'}.png`) : null;
    const bloomS = easeOutBack(clamp01(p / 0.22));
    const floatY = Math.sin(p * Math.PI * 2) * 8;
    const artX = isLandscape ? width * 0.31 : cx;
    const artY = (isLandscape ? cy + 8 : cy - (isSquare ? 26 : 72)) + floatY;
    const box = isLandscape ? 580 : (isSquare ? 520 : 810);

    ctx.save();
    ctx.translate(artX, artY);
    ctx.scale(bloomS, bloomS);

    if (!isBouquet) {
      for (let w = 0; w < 3; w++) {
        const ringP = ((p * 1.8 + w * 0.33) % 1);
        ctx.save();
        ctx.globalAlpha = 0.45 * (1 - ringP);
        ctx.strokeStyle = theme.primary;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, lerp(110, 290, ringP), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (let h = 0; h < 6; h++) {
        const ang = (h / 6) * Math.PI * 2 + p * 2.2;
        const rad = 185 + Math.sin(p * 6 + h) * 18;
        ctx.save();
        ctx.globalAlpha = 0.78 * clamp01(p / 0.25);
        ctx.font = '700 44px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(h % 2 === 0 ? '🌹' : '💖', Math.cos(ang) * rad, Math.sin(ang) * rad);
        ctx.restore();
      }
    } else {
      // Soft illuminated botanical halo medallion behind bouquet (replaces harsh brown plank spokes!)
      const medR = box * 0.49;
      const halo = ctx.createRadialGradient(0, 0, medR * 0.15, 0, 0, medR * 1.25);
      halo.addColorStop(0, theme.isDark ? 'rgba(255, 240, 245, 0.26)' : 'rgba(255, 232, 238, 0.85)');
      halo.addColorStop(0.55, hexToRgba(theme.accent, theme.isDark ? 0.16 : 0.32));
      halo.addColorStop(1, hexToRgba(theme.primary, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, medR * 1.25, 0, Math.PI * 2);
      ctx.fill();

      // Delicate double golden floral showcase circle framing the bouquet cleanly
      ctx.strokeStyle = hexToRgba(theme.accent, theme.isDark ? 0.48 : 0.56);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, medR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = hexToRgba(theme.primary, theme.isDark ? 0.26 : 0.28);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, medR + 12, 0, Math.PI * 2);
      ctx.stroke();

      // Grounded satin drop shadow under bouquet bow base
      ctx.fillStyle = theme.isDark ? 'rgba(0, 0, 0, 0.35)' : 'rgba(90, 32, 46, 0.16)';
      ctx.beginPath();
      ctx.ellipse(0, box * 0.46, box * 0.22, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Gently orbiting rose petals & golden sparkle stars around medallion rim
      for (let sp = 0; sp < 8; sp++) {
        const ang = (sp / 8) * Math.PI * 2 + p * 1.4;
        const rx = Math.cos(ang) * (medR + 22);
        const ry = Math.sin(ang) * (medR + 22);
        drawSparkleStar(ctx, rx, ry, sp % 2 === 0 ? 10 : 7, sp % 2 === 0 ? theme.accent : theme.primary);
      }
    }

    if (bouquetImg) {
      // Soft radial edge feather via circular shadow cushion so flowers pop crisply without raw matte look
      ctx.save();
      ctx.shadowColor = theme.isDark ? 'rgba(0, 0, 0, 0.48)' : 'rgba(95, 30, 45, 0.22)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 12;
      drawImageContain(ctx, bouquetImg, -box / 2, -box / 2, box, box);
      ctx.restore();
    } else {
      ctx.font = `700 ${isLandscape ? 210 : (isSquare ? 190 : 230)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isBouquet ? '💐' : '🤗', 0, 0);
    }
    ctx.restore();

    const msg = isBouquet ? scene.bouquet?.text : scene.hug?.text;
    const msgP = easeOutCubic(clamp01((p - 0.14) / 0.18));
    ctx.save();
    ctx.globalAlpha *= msgP;
    const msgSize = isLandscape ? 50 : (isSquare ? 48 : 64);
    ctx.font = `700 ${msgSize}px ${theme.fontDisplay}, 'Noto Sans Devanagari', sans-serif`;
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const msgMaxW = isLandscape ? width * 0.44 : cardW - 100;
    const lines = wrapLines(ctx, msg || '', msgMaxW, 3);
    const lh = msgSize * 1.28;
    const msgX = isLandscape ? width * 0.67 : cx;
    const msgBaseY = isLandscape
      ? (cy + 30 - ((lines.length - 1) * lh) / 2)
      : (cardY + cardH - (lines.length * lh) - (isSquare ? 54 : 118));
    lines.forEach((l, i) => ctx.fillText(l, msgX, msgBaseY + i * lh));
    ctx.restore();
  }

  const KAWAII_BALLOON_PRESETS = [
    { grad: ['#ff85a2', '#ff4d6d'], bow: '#c9184a', ribbon: '#ff758f', cardBg: ['#FFF0F5', '#FFE4E9'], cardColor: '#d81b60', icon: '💖', face: 'happy' },
    { grad: ['#ffd166', '#fca311'], bow: '#e8890c', ribbon: '#ffb703', cardBg: ['#FFFDF0', '#FFF5D6'], cardColor: '#b5651d', icon: '✨', face: 'joy' },
    { grad: ['#c77dff', '#9d4edd'], bow: '#7b2cbf', ribbon: '#9d4edd', cardBg: ['#FAF4FF', '#EEDBFF'], cardColor: '#6a0dad', icon: '🎀', face: 'sweet' },
    { grad: ['#64dfdf', '#48cae4'], bow: '#0096c7', ribbon: '#48cae4', cardBg: ['#F0FBFC', '#D8F3F8'], cardColor: '#0077b6', icon: '🦋', face: 'wink' },
    { grad: ['#ff99c8', '#f38ba8'], bow: '#e64980', ribbon: '#ff99c8', cardBg: ['#FFF0F6', '#FDE2EC'], cardColor: '#c2255c', icon: '💕', face: 'heartEyes' },
    { grad: ['#a0c4ff', '#bdb2ff'], bow: '#7251b5', ribbon: '#a0c4ff', cardBg: ['#F4F6FF', '#E3E7FF'], cardColor: '#4361ee', icon: '🌟', face: 'kiss' }
  ];

  function drawKawaiiCustomizerBalloon(ctx, x, y, scale, preset, bobPhase, tiltRad = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tiltRad);
    ctx.scale(scale, scale);

    // Wavy flowing ribbon streamer (rendered under knot)
    const sw = Math.sin(bobPhase * 1.4) * 7;
    ctx.strokeStyle = preset.ribbon;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 56);
    ctx.quadraticCurveTo(-6 + sw, 64, 0, 70);
    ctx.quadraticCurveTo(6 - sw, 77, 0, 86);
    ctx.stroke();

    // Base cute tied bow + twin ribbon tails at knot
    ctx.save();
    ctx.translate(0, 46);
    ctx.fillStyle = preset.bow;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-10, -8, -16, 2, -4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(10, -8, 16, 2, 4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 1, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = preset.ribbon;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-2, 3);
    ctx.quadraticCurveTo(-6 + sw * 0.3, 12, -4, 18);
    ctx.moveTo(2, 3);
    ctx.quadraticCurveTo(6 + sw * 0.3, 12, 4, 18);
    ctx.stroke();
    ctx.restore();

    // Teardrop Balloon Body with soft drop shadow & volumetric two-tone satin gradient
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 9;
    const bg = ctx.createLinearGradient(-34, -44, 34, 44);
    bg.addColorStop(0, preset.grad[0]);
    bg.addColorStop(1, preset.grad[1]);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(0, -46);
    ctx.bezierCurveTo(23, -46, 38, -26, 38, 0);
    ctx.bezierCurveTo(38, 26, 16, 40, 3, 43);
    ctx.bezierCurveTo(2, 43, 1, 44, 0, 44);
    ctx.bezierCurveTo(-1, 44, -2, 43, -3, 43);
    ctx.bezierCurveTo(-16, 40, -38, 26, -38, 0);
    ctx.bezierCurveTo(-38, -26, -23, -46, 0, -46);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Satin bottom rim ambient tint + curved glossy boomerang specular highlight
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.beginPath();
    ctx.moveTo(-20, -38);
    ctx.bezierCurveTo(-10, -43, 0, -43, 6, -41);
    ctx.bezierCurveTo(3, -38, -6, -38, -16, -34);
    ctx.bezierCurveTo(-19, -32, -22, -29, -24, -25);
    ctx.bezierCurveTo(-25, -28, -23, -34, -20, -38);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.beginPath();
    ctx.arc(-21, -21.5, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Expressive Kawaii Face centered on balloon (mapped from 84x140 coords with cx=42, cy=52)
    const ink = '#241222';
    const blush = preset.face === 'joy' ? 'rgba(255, 145, 20, 0.72)' : 'rgba(255, 105, 150, 0.75)';
    ctx.fillStyle = blush;
    ctx.beginPath(); ctx.ellipse(-20, -1, 5.2, 3.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(20, -1, 5.2, 3.1, 0, 0, Math.PI * 2); ctx.fill();

    if (preset.face === 'happy') {
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(-14, -7, 4.8, 6.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(14, -7, 4.8, 6.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-15.5, -9.2, 2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(12.5, -9.2, 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.moveTo(-5.5, -2.5); ctx.quadraticCurveTo(0, 7.5, 5.5, -2.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff769c';
      ctx.beginPath(); ctx.moveTo(-3.2, 1.2); ctx.quadraticCurveTo(0, 5.5, 3.2, 1.2); ctx.closePath(); ctx.fill();
    } else if (preset.face === 'joy') {
      ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-18, -6); ctx.quadraticCurveTo(-12, -12, -6, -6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, -6); ctx.quadraticCurveTo(12, -12, 18, -6); ctx.stroke();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.moveTo(-6, -3); ctx.quadraticCurveTo(0, 9.5, 6, -3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff6b6b';
      ctx.beginPath(); ctx.moveTo(-3.6, 1.2); ctx.quadraticCurveTo(0, 6.5, 3.6, 1.2); ctx.closePath(); ctx.fill();
    } else if (preset.face === 'sweet') {
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.arc(-14, -7, 4.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(14, -7, 4.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-15.5, -8.5, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(12.5, -8.5, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-4.5, -3); ctx.quadraticCurveTo(0, 3.5, 4.5, -3); ctx.stroke();
    } else if (preset.face === 'wink') {
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(-14, -7, 4.8, 6.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-15.5, -9, 2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(8, -7); ctx.quadraticCurveTo(13, -12.5, 18, -7); ctx.stroke();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.moveTo(-5, -3); ctx.quadraticCurveTo(0, 6.5, 5, -3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff8da1';
      ctx.beginPath(); ctx.moveTo(-3, 0.5); ctx.quadraticCurveTo(0, 4.5, 3, 0.5); ctx.closePath(); ctx.fill();
    } else if (preset.face === 'heartEyes') {
      drawHeartPath(ctx, -14, -7, 11.5); ctx.fillStyle = '#e11d48'; ctx.fill();
      drawHeartPath(ctx, 14, -7, 11.5); ctx.fillStyle = '#e11d48'; ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.moveTo(-5, -2.5); ctx.quadraticCurveTo(0, 6.5, 5, -2.5); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(-14, -7, 4.6, 6.0, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-15.5, -9, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(7, -8); ctx.quadraticCurveTo(12.5, -13, 17.5, -8); ctx.stroke();
      ctx.strokeStyle = ink; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-3, -3.5); ctx.quadraticCurveTo(0, 1, 3, -3.5); ctx.stroke();
      drawHeartPath(ctx, 21, -8, 8); ctx.fillStyle = '#ff4d6d'; ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  function renderSceneBalloons(ctx, dims, p, scene, story) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cx = width / 2;
    const cy = height / 2;
    const words = scene.balloons?.words || ['You', 'Are', 'So', 'Special'];

    const cardW = isLandscape ? width * 0.90 : width * 0.92;
    const cardH = isLandscape ? height * 0.84 : (isSquare ? height * 0.88 : height * 0.86);
    const cardY = cy - cardH / 2;
    drawGlassCard(ctx, cx - cardW / 2, cardY, cardW, cardH, 46, theme, clamp01((p - 0.10) / 0.5));

    drawPillBadge(ctx, '🎈 POP OF LOVE', cx, isLandscape ? cardY + 78 : (isSquare ? cardY + 74 : cardY + 92), theme, isLandscape ? 32 : (isSquare ? 32 : 38), easeOutCubic(clamp01(p / 0.15)));

    const total = words.length;
    const useGrid = !isLandscape && total >= 4;
    const colsCount = useGrid ? (total > 4 ? 3 : 2) : total;
    const rowsCount = useGrid ? Math.ceil(total / colsCount) : 1;
    const spacingX = useGrid
      ? cardW * (colsCount === 2 ? 0.44 : 0.30)
      : Math.min(isLandscape ? 305 : 275, (cardW * 0.86) / total);
    const rowSpacing = isSquare ? 265 : (rowsCount > 1 ? 495 : 0);
    const gridCenterY = cardY + cardH * (isSquare ? 0.48 : 0.47);
    const balloonScale = isLandscape
      ? Math.min(2.3, (spacingX * 0.72) / 76)
      : (useGrid
        ? (isSquare ? (colsCount === 2 ? 2.05 : 1.70) : (colsCount === 2 ? 2.88 : 2.25))
        : Math.min(isSquare ? 2.25 : 2.75, (spacingX * 0.76) / 76));

    words.forEach((w, idx) => {
      const colIdx = useGrid ? (idx % colsCount) : idx;
      const rowIdx = useGrid ? Math.floor(idx / colsCount) : 0;
      const itemsInRow = useGrid ? Math.min(colsCount, total - rowIdx * colsCount) : total;
      const rowStartX = cx - ((itemsInRow - 1) * spacingX) / 2;
      const bx = rowStartX + colIdx * spacingX;
      const popAt = 0.22 + idx * 0.065;
      const rise = easeOutBack(clamp01(p / 0.16));
      const baseY = useGrid
        ? gridCenterY + (rowIdx - (rowsCount - 1) / 2) * rowSpacing
        : (isLandscape ? cy - 26 : cy - 58);
      const bobPhase = p * 7.5 + idx * 1.3;
      const by = baseY + Math.sin(bobPhase) * 12 + (1 - rise) * 260;
      const preset = KAWAII_BALLOON_PRESETS[idx % KAWAII_BALLOON_PRESETS.length];
      const tilt = Math.sin(p * 5 + idx * 1.9) * 0.07;

      if (p < popAt) {
        drawKawaiiCustomizerBalloon(ctx, bx, by, balloonScale * Math.min(1, 0.75 + rise * 0.25), preset, bobPhase, tilt);
      } else {
        const burstAge = clamp01((p - popAt) / 0.24);
        if (burstAge < 1) {
          ctx.save();
          ctx.globalAlpha = 1 - burstAge;
          ctx.strokeStyle = preset.grad[1];
          ctx.lineWidth = 6 * (1 - burstAge);
          ctx.beginPath();
          ctx.arc(bx, by, 44 + burstAge * 96, 0, Math.PI * 2);
          ctx.stroke();
          for (let s = 0; s < 12; s++) {
            const a = (s / 12) * Math.PI * 2;
            const r = burstAge * 116;
            ctx.fillStyle = s % 2 === 0 ? preset.grad[0] : '#ffd166';
            ctx.beginPath();
            ctx.arc(bx + Math.cos(a) * r, by + Math.sin(a) * r, 6.5 * (1 - burstAge * 0.5), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        // Website Customizer Frosted Pastel Word Card (`mbr-revealed-card`)
        const wordP = easeOutBack(clamp01((p - popAt) / 0.16));
        const cw = useGrid
          ? (colsCount === 2 ? (isSquare ? 280 : 350) : (isSquare ? 210 : 250))
          : Math.min(isLandscape ? 250 : 240, spacingX * 0.86);
        const ch = isSquare ? 156 : (isLandscape ? 186 : 230);
        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(wordP, wordP);
        ctx.globalAlpha *= clamp01(wordP);

        ctx.save();
        ctx.shadowColor = hexToRgba(preset.grad[1], 0.22);
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 10;
        const cg = ctx.createLinearGradient(-cw / 2, -ch / 2, cw / 2, ch / 2);
        if (theme.isDark) {
          cg.addColorStop(0, hexToRgba(preset.grad[1], 0.28));
          cg.addColorStop(1, 'rgba(20, 22, 38, 0.92)');
        } else {
          cg.addColorStop(0, preset.cardBg[0]);
          cg.addColorStop(1, preset.cardBg[1]);
        }
        ctx.fillStyle = cg;
        drawRoundedRectPath(ctx, -cw / 2, -ch / 2, cw, ch, 30);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = theme.isDark ? hexToRgba(preset.grad[0], 0.65) : 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 3;
        drawRoundedRectPath(ctx, -cw / 2, -ch / 2, cw, ch, 30);
        ctx.stroke();

        ctx.font = `${isSquare ? 34 : 44}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(preset.icon, 0, -ch * 0.19);

        const wordSize = isLandscape ? 42 : (useGrid ? (isSquare ? 38 : (colsCount === 2 ? 54 : 42)) : (isSquare ? 38 : 50));
        ctx.font = `700 ${wordSize}px ${theme.fontScript}, 'Dancing Script', cursive`;
        ctx.fillStyle = theme.isDark ? '#ffffff' : preset.cardColor;
        ctx.fillText(w, 0, ch * 0.17);
        ctx.restore();
      }
    });

    // Bottom celebration banner finishes early by p=0.48
    const banP = easeOutCubic(clamp01((p - 0.34) / 0.16));
    ctx.save();
    ctx.globalAlpha *= banP;
    ctx.font = `700 ${isLandscape ? 70 : (isSquare ? 62 : 82)}px ${theme.fontScript}`;
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = 'center';
    ctx.fillText(scene.balloons?.banner || '', cx, cardY + cardH - (isLandscape ? 92 : (isSquare ? 82 : 128)));
    ctx.restore();
  }

  function renderSceneGiftText(ctx, dims, p, scene, story) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cx = width / 2;
    const cy = height / 2;

    const cardW = isLandscape ? width * 0.70 : width * 0.84;
    const cardH = isLandscape ? 560 : (isSquare ? 700 : 820);
    drawGlassCard(ctx, cx - cardW / 2, cy - cardH / 2, cardW, cardH, 42, theme, clamp01((p - 0.14) / 0.5));

    // Illustrated 3D Gift Box with Lid Opening & Golden Light Rays!
    const boxY = cy - ((isLandscape || isSquare) ? 85 : 135);
    const appearP = easeOutBack(clamp01(p / 0.14));
    const shakeRot = p < 0.14 ? Math.sin(p * 65) * 0.06 : 0;
    const lidP = easeOutBack(clamp01((p - 0.12) / 0.18));

    ctx.save();
    ctx.translate(cx, boxY);
    ctx.rotate(shakeRot);
    ctx.scale(appearP, appearP);

    // Warm golden light beam radiating up when lid pops open
    if (lidP > 0.05) {
      ctx.save();
      ctx.globalAlpha = 0.55 * lidP;
      const beam = ctx.createLinearGradient(0, -180, 0, 20);
      beam.addColorStop(0, 'rgba(255, 224, 130, 0)');
      beam.addColorStop(1, hexToRgba(theme.accent, 0.75));
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(-55, 0);
      ctx.lineTo(-145, -180);
      ctx.lineTo(145, -180);
      ctx.lineTo(55, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Box Base + Ribbon Stripe
    drawRoundedRectPath(ctx, -78, -10, 156, 112, 16);
    const bGrad = ctx.createLinearGradient(-78, -10, 78, 102);
    bGrad.addColorStop(0, theme.primary);
    bGrad.addColorStop(1, theme.secondary || theme.accent);
    ctx.fillStyle = bGrad;
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(-16, -10, 32, 112);

    // Lifting Hinged Lid + Golden Bow
    ctx.save();
    ctx.translate(-78, -14);
    ctx.translate(0, -lidP * 68);
    ctx.rotate(-lidP * 0.36);
    drawRoundedRectPath(ctx, -8, -32, 172, 36, 12);
    ctx.fillStyle = bGrad;
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(62, -32, 32, 36);
    ctx.font = '700 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🎀', 78, -42);
    ctx.restore();
    ctx.restore();

    // Unfurled Message completes by p=0.38 for calm unhurried reading
    const msgP = easeOutCubic(clamp01((p - 0.22) / 0.16));
    ctx.save();
    ctx.globalAlpha *= msgP;
    ctx.font = `700 ${isLandscape ? 44 : (isSquare ? 42 : 48)}px ${theme.fontDisplay}, 'Noto Sans Devanagari', sans-serif`;
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = 'center';
    const lines = wrapLines(ctx, scene.text || '', cardW - 140, 4);
    lines.forEach((l, i) => ctx.fillText(l, cx, cy + ((isLandscape || isSquare) ? 85 : 105) + i * 58));
    ctx.restore();
  }

  function renderSceneFinale(ctx, dims, p, scene, story, assets) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cx = width / 2;
    const cy = height / 2;
    const mediaImg = assets.get(scene.finale?.mediaUrl);

    const cardW = isLandscape ? width * 0.88 : width * 0.92;
    const cardH = isLandscape ? height * 0.84 : (isSquare ? height * 0.86 : height * 0.84);
    drawGlassCard(ctx, cx - cardW / 2, cy - cardH / 2, cardW, cardH, 46, theme, clamp01((p - 0.1) / 0.55));

    const artS = easeOutBack(clamp01(p / 0.20));
    const artY = cy - (isLandscape ? 128 : (isSquare ? 155 : 250));
    const box = isLandscape ? 480 : (isSquare ? 460 : 690);

    ctx.save();
    ctx.translate(cx, artY);
    ctx.scale(artS, artS);

    // Soft glowing radiance aura + orbit stars behind large finale illustration (no harsh flat spokes)
    const halo = ctx.createRadialGradient(0, 0, 16, 0, 0, box * 0.72);
    halo.addColorStop(0, hexToRgba(theme.accent, theme.isDark ? 0.44 : 0.36));
    halo.addColorStop(0.55, hexToRgba(theme.primary, theme.isDark ? 0.18 : 0.14));
    halo.addColorStop(1, hexToRgba(theme.accent, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, box * 0.72, 0, Math.PI * 2);
    ctx.fill();

    for (let s = 0; s < 8; s++) {
      const ang = (s / 8) * Math.PI * 2 + p * 0.8;
      const dist = box * 0.54;
      drawSparkleStar(ctx, Math.cos(ang) * dist, Math.sin(ang) * dist, s % 2 === 0 ? 12 : 8, s % 2 === 0 ? '#FFD166' : theme.primary);
    }

    if (mediaImg) {
      ctx.save();
      ctx.shadowColor = theme.isDark ? 'rgba(0,0,0,0.45)' : 'rgba(90,30,45,0.20)';
      ctx.shadowBlur = 20;
      drawImageContain(ctx, mediaImg, -box / 2, -box / 2, box, box);
      ctx.restore();
    } else {
      ctx.font = `700 ${isLandscape ? 210 : (isSquare ? 210 : 300)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(theme.emblem, 0, 0);
    }
    ctx.restore();

    // Large closing wish typography for bold finale finish
    const textP = easeOutExpo(clamp01((p - 0.14) / 0.20));
    ctx.save();
    ctx.globalAlpha *= textP;
    const fSize = isLandscape ? 58 : (isSquare ? 54 : 68);
    ctx.font = `700 ${fSize}px ${theme.fontDisplay}, 'Noto Sans Devanagari', sans-serif`;
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = wrapLines(ctx, scene.finale?.text || '', cardW - 110, 4);
    const startY = cy + (isLandscape ? 148 : (isSquare ? 132 : 165));
    lines.forEach((l, i) => ctx.fillText(l, cx, startY + i * (fSize * 1.32)));
    ctx.restore();

    if (story.senderName) {
      const sp = easeOutCubic(clamp01((p - 0.24) / 0.16));
      drawPillBadge(ctx, `With Love · ${story.senderName}`, cx, cy + cardH / 2 - (isSquare ? 74 : 108), theme, isLandscape ? 32 : (isSquare ? 32 : 36), sp);
    }
  }

  function renderSceneOutro(ctx, dims, p, scene, story, assets) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cx = width / 2;
    const cy = height / 2;

    const enterP = easeOutExpo(clamp01(p / 0.26));
    const cardW = isLandscape ? 920 : 820;
    const cardH = isLandscape ? 640 : (isSquare ? 800 : 1040);
    drawGlassCard(ctx, cx - cardW / 2, cy - cardH / 2, cardW, cardH, 48, theme, clamp01((p - 0.2) / 0.5));

    ctx.save();
    ctx.globalAlpha *= enterP;

    // Greeter brand logo
    const logo = assets.get('/assets/CLOGO.webp');
    const logoY = cy - (isLandscape ? 185 : (isSquare ? 240 : 300));
    if (logo) {
      const ls = isLandscape ? 110 : (isSquare ? 106 : 136);
      drawImageContain(ctx, logo, cx - ls / 2, logoY - ls / 2, ls, ls);
    }

    // Customizable Call to Action headline
    const outroTitle = story.outro?.title || 'Experience the Interactive Surprise';
    let titleSize = (isLandscape || isSquare) ? 36 : 42;
    ctx.font = `800 ${titleSize}px ${theme.fontDisplay}`;
    while (ctx.measureText(outroTitle).width > cardW - 96 && titleSize > 24) {
      titleSize -= 2;
      ctx.font = `800 ${titleSize}px ${theme.fontDisplay}`;
    }
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = 'center';
    ctx.fillText(outroTitle, cx, cy - (isLandscape ? 60 : (isSquare ? 118 : 135)));

    // Styled QR Code if enabled & available
    const showQr = story.outro?.showQr !== false && Boolean(story.qrCanvas);
    const qrSize = (isLandscape || isSquare) ? 210 : 280;
    const qrY = cy - (isLandscape ? 10 : (isSquare ? 55 : 50));
    if (showQr) {
      ctx.save();
      drawRoundedRectPath(ctx, cx - qrSize / 2 - 14, qrY - 14, qrSize + 28, qrSize + 28, 28);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.drawImage(story.qrCanvas, cx - qrSize / 2, qrY, qrSize, qrSize);
      ctx.restore();
    } else {
      drawPillBadge(ctx, '✨ Interactive Cards · Music · Effects', cx, qrY + (isSquare ? 52 : 70), theme, 26, 1);
    }

    // Link Pill
    const linkY = qrY + (showQr ? qrSize + 58 : 175);
    drawPillBadge(ctx, story.displayLink || 'thegreeter.in', cx, linkY, theme, (isLandscape || isSquare) ? 26 : 30, 1);

    // Subtle Greeter attribution footer
    ctx.font = `600 ${isLandscape ? 24 : 26}px ${theme.fontBody}`;
    ctx.fillStyle = theme.textSecondary;
    ctx.fillText('Made with ❤️ on thegreeter.in', cx, cy + cardH / 2 - 50);
    ctx.restore();
  }

  function renderSceneAssembleHeart(ctx, dims, p, scene, story, assets) {
    const { width, height, isLandscape, isSquare } = dims;
    const { theme } = story;
    const cx = width / 2;
    const cy = height / 2;

    const cardW = isLandscape ? width * 0.78 : width * 0.90;
    const cardH = isLandscape ? height * 0.84 : (isSquare ? height * 0.88 : height * 0.76);
    drawGlassCard(ctx, cx - cardW / 2, cy - cardH / 2, cardW, cardH, 42, theme, clamp01((p - 0.38) / 0.45));

    drawPillBadge(ctx, '💖 ASSEMBLE THE HEART', cx, cy - cardH / 2 + 76, theme, 26, easeOutCubic(clamp01(p / 0.2)));

    // Enlarged sculptural heart with lush proportions
    const heartSz = Math.min(cardW * 0.84, cardH * 0.62);
    const hCx = cx;
    const hCy = cy - (isLandscape ? 26 : (isSquare ? 34 : 52));
    const img = scene.photo?.url ? assets?.get(scene.photo.url) : null;
    const snapT = easeOutBack(clamp01(p / 0.42));
    const offset = Math.max(0, (1 - snapT) * 130);
    const beat = p > 0.44 ? (1 + 0.045 * Math.sin(((p - 0.44) / 0.4) * Math.PI * 3)) : 1;

    // Warm rose-gold ambient halo behind the heart
    ctx.save();
    const halo = ctx.createRadialGradient(hCx, hCy, heartSz * 0.14, hCx, hCy, heartSz * 0.76);
    halo.addColorStop(0, hexToRgba('#ff4d8d', theme.isDark ? 0.32 : 0.20));
    halo.addColorStop(0.55, hexToRgba('#ffd700', theme.isDark ? 0.14 : 0.10));
    halo.addColorStop(1, 'rgba(255, 77, 141, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(hCx, hCy, heartSz * 0.76, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const drawHeartFill = () => {
      if (img) {
        drawImageCover(ctx, img, hCx - heartSz * 0.56, hCy - heartSz * 0.54, heartSz * 1.12, heartSz * 1.06, 1.04);
      } else {
        const hg = ctx.createRadialGradient(hCx, hCy - 40, 12, hCx, hCy, heartSz * 0.8);
        hg.addColorStop(0, '#ff80ab');
        hg.addColorStop(0.55, '#e83a59');
        hg.addColorStop(1, '#880e4f');
        ctx.fillStyle = hg;
        ctx.fillRect(0, 0, width, height);
      }
    };

    if (offset <= 1.2) {
      // Unified seamless heart draw once snapped (eliminates horizontal/vertical quadrant hairline gaps)
      ctx.save();
      ctx.translate(hCx, hCy);
      ctx.scale(beat, beat);
      ctx.translate(-hCx, -hCy);
      drawHeartPath(ctx, hCx, hCy, heartSz);
      ctx.clip();
      drawHeartFill();
      ctx.restore();
    } else {
      const defs = [
        { ox: -offset, oy: -offset * 0.85, x0: 0, y0: 0, w: width / 2 + 2, h: hCy + 2 },
        { ox: offset, oy: -offset * 0.85, x0: width / 2 - 2, y0: 0, w: width / 2 + 2, h: hCy + 2 },
        { ox: -offset * 0.85, oy: offset, x0: 0, y0: hCy - 2, w: width / 2 + 2, h: height - hCy + 2 },
        { ox: offset * 0.85, oy: offset, x0: width / 2 - 2, y0: hCy - 2, w: width / 2 + 2, h: height - hCy + 2 }
      ];
      defs.forEach(d => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(d.x0, d.y0, d.w, d.h);
        ctx.clip();

        ctx.translate(hCx + d.ox, hCy + d.oy);
        ctx.scale(beat, beat);
        ctx.translate(-hCx, -hCy);

        drawHeartPath(ctx, hCx, hCy, heartSz);
        ctx.clip();
        drawHeartFill();
        ctx.restore();
      });
    }

    if (p > 0.34) {
      const glowA = clamp01((p - 0.34) / 0.16);
      const seamFade = glowA * clamp01(1.15 - (p - 0.34) * 1.4);
      ctx.save();
      ctx.translate(hCx, hCy);
      ctx.scale(beat, beat);
      ctx.translate(-hCx, -hCy);

      // Crisp metallic gold bezel & subtle rose inner contour
      drawHeartPath(ctx, hCx, hCy, heartSz);
      ctx.strokeStyle = `rgba(255, 215, 0, ${(0.92 * glowA).toFixed(2)})`;
      ctx.lineWidth = 8;
      ctx.shadowColor = '#ffd700';
      ctx.shadowBlur = 24;
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.65 * glowA).toFixed(2)})`;
      ctx.lineWidth = 2.5;
      ctx.shadowBlur = 0;
      ctx.stroke();

      // Golden Kintsugi flash lines along puzzle seams right as pieces unite
      if (seamFade > 0.04) {
        ctx.beginPath();
        ctx.moveTo(hCx, hCy - heartSz * 0.36);
        ctx.lineTo(hCx, hCy + heartSz * 0.47);
        ctx.moveTo(hCx - heartSz * 0.48, hCy - heartSz * 0.04);
        ctx.lineTo(hCx + heartSz * 0.48, hCy - heartSz * 0.04);
        ctx.strokeStyle = `rgba(255, 224, 120, ${(0.85 * seamFade).toFixed(2)})`;
        ctx.lineWidth = 3.5;
        ctx.shadowColor = '#ffd700';
        ctx.shadowBlur = 16;
        ctx.stroke();
      }
      ctx.restore();
    }

    const msgP = easeOutCubic(clamp01((p - 0.42) / 0.25));
    ctx.save();
    ctx.globalAlpha *= msgP;
    ctx.font = `700 ${isLandscape ? 42 : 48}px ${theme.fontScript}, 'Noto Sans Devanagari', cursive`;
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = wrapLines(ctx, scene.message || '', cardW - 140, 3);
    const msgY = cy + cardH / 2 - (lines.length * 50) - 36;
    lines.forEach((l, i) => ctx.fillText(l, cx, msgY + i * 52));
    ctx.restore();
  }

  function drawSceneContent(ctx, dims, p, scene, story, assets) {
    switch (scene.type) {
      case 'intro': return renderSceneIntro(ctx, dims, p, scene, story, assets);
      case 'openingMsg': return renderSceneOpeningMessage(ctx, dims, p, scene, story);
      case 'story': return renderSceneStory(ctx, dims, p, scene, story);
      case 'photoHero':
      case 'scratchPhoto':
      case 'giftPhoto':
      case 'cameraPhoto':
      case 'heartPhoto':
        return renderScenePhotoHero(ctx, dims, p, scene, story, assets);
      case 'photoCollage': return renderScenePhotoCollage(ctx, dims, p, scene, story, assets);
      case 'letter': return renderSceneLetter(ctx, dims, p, scene, story);
      case 'reasons': return renderSceneReasons(ctx, dims, p, scene, story);
      case 'cake': return renderSceneCake(ctx, dims, p, scene, story);
      case 'proposal': return renderSceneProposal(ctx, dims, p, scene, story);
      case 'bouquet':
      case 'hug':
        return renderSceneBouquetOrHug(ctx, dims, p, scene, story, assets);
      case 'balloons': return renderSceneBalloons(ctx, dims, p, scene, story);
      case 'giftText': return renderSceneGiftText(ctx, dims, p, scene, story);
      case 'assembleHeart': return renderSceneAssembleHeart(ctx, dims, p, scene, story, assets);
      case 'finale': return renderSceneFinale(ctx, dims, p, scene, story, assets);
      case 'outro': return renderSceneOutro(ctx, dims, p, scene, story, assets);
      default: return renderSceneFinale(ctx, dims, p, scene, story, assets);
    }
  }

  /**
   * Subtle persistent thegreeter.in corner watermark + top progress ribbon.
   */
  function drawChromeOverlay(ctx, dims, tSec, totalDurationSec, theme, currentSceneType) {
    const { width, height, isLandscape } = dims;

    // 1. Hairline animated progress bar across very top
    const prog = clamp01(tSec / Math.max(0.1, totalDurationSec));
    ctx.save();
    ctx.fillStyle = hexToRgba(theme.textPrimary, 0.12);
    ctx.fillRect(0, 0, width, 6);
    const barGrad = ctx.createLinearGradient(0, 0, width * prog, 0);
    barGrad.addColorStop(0, theme.primary);
    barGrad.addColorStop(1, theme.accent);
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, 0, width * prog, 6);
    ctx.restore();

    // 2. Subtle bottom-right watermark pill (hidden during full outro card so it doesn't double up)
    if (currentSceneType !== 'outro') {
      ctx.save();
      const label = '✨ thegreeter.in';
      ctx.font = `600 ${isLandscape ? 22 : 24}px ${theme.fontBody}`;
      const tw = ctx.measureText(label).width;
      const bw = tw + 36;
      const bh = 44;
      const bx = width - bw - (isLandscape ? 42 : 38);
      const by = height - bh - (isLandscape ? 32 : 52);

      drawRoundedRectPath(ctx, bx, by, bw, bh, bh / 2);
      ctx.fillStyle = theme.isDark ? 'rgba(10, 6, 20, 0.65)' : 'rgba(255, 255, 255, 0.90)';
      ctx.fill();
      ctx.strokeStyle = hexToRgba(theme.textPrimary, theme.isDark ? 0.22 : 0.24);
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = hexToRgba(theme.textPrimary, 0.90);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + bw / 2, by + bh / 2 + 1);
      ctx.restore();
    }
  }

  /**
   * Renders a single frame at time `tSec` onto `ctx`, smoothly handling scene cross-dissolves.
   */
  function renderFrame(ctx, tSec, state) {
    const { dims, story, storyboard, particles, assets } = state;
    const { width, height } = dims;
    const { scenes, totalDurationSec, transitionSec } = storyboard;
    const { theme } = story;

    // 1. Living backdrop & continuous particles
    drawLivingBackdrop(ctx, width, height, tSec, theme, particles, assets);

    const feat = story.featured || {};
    if (feat.flowerRain && feat.flowerRain !== 'auto' && feat.flowerRain !== 'off') {
      drawBotanicalFlowerRain(ctx, width, height, tSec, feat.flowerRain, assets);
    }
    if (feat.flyingSwans) {
      drawFlyingSwans(ctx, width, height, tSec, theme);
    }
    if (feat.floatingBalloons) {
      drawFloatingBalloonsOverlay(ctx, width, height, tSec, theme);
    }

    // 2. Determine active scene(s) for smooth overlapping cross-dissolve + gentle zoom
    const active = scenes.filter(s => tSec >= s.startSec && tSec <= s.endSec);
    if (active.length === 0 && scenes.length > 0) {
      const last = scenes[scenes.length - 1];
      drawSceneContent(ctx, dims, 1, last, story, assets);
      drawChromeOverlay(ctx, dims, tSec, totalDurationSec, theme, last.type);
      return;
    }

    let primaryType = active[active.length - 1]?.type || 'intro';
    const transMode = story.transitionStyle || 'crossfade';
    let lightSweepProg = -1;
    let bloomProg = -1;
    let curtainTransProg = -1;

    active.forEach((sc, idx) => {
      const localP = clamp01((tSec - sc.startSec) / Math.max(0.1, sc.durationSec));
      const isEntering = sc.index > 0 && (tSec - sc.startSec) < transitionSec;
      const isLeaving = sc.index < scenes.length - 1 && (sc.endSec - tSec) < transitionSec;
      const enterT = isEntering ? clamp01((tSec - sc.startSec) / transitionSec) : 1;
      const leaveT = isLeaving ? clamp01((sc.endSec - tSec) / transitionSec) : 1;

      let alpha = 1;
      if (transMode === 'curtain') {
        // Hard cut cleanly under closed silk drapes at transition midpoint (enterT = 0.5)
        if (isEntering) {
          alpha = enterT >= 0.5 ? 1 : 0;
          curtainTransProg = enterT;
        }
        if (isLeaving) {
          alpha = Math.min(alpha, leaveT > 0.5 ? 1 : 0);
        }
      } else {
        if (isEntering) alpha = easeInOutCubic(enterT);
        if (isLeaving) alpha = Math.min(alpha, easeInOutCubic(leaveT));
      }

      if (alpha <= 0.001) return;

      ctx.save();
      ctx.globalAlpha = clamp01(alpha);

      if (transMode === 'slide') {
        const dx = isEntering
          ? (1 - easeOutCubic(enterT)) * (width * 0.14)
          : (isLeaving ? -(1 - easeInOutCubic(leaveT)) * (width * 0.10) : 0);
        if (dx !== 0) ctx.translate(dx, 0);
      } else if (transMode === 'zoom') {
        const scale = isEntering
          ? lerp(1.08, 1.0, easeOutCubic(enterT))
          : (isLeaving ? lerp(0.94, 1.0, easeInOutCubic(leaveT)) : 1.0);
        if (scale !== 1.0) {
          ctx.translate(width / 2, height / 2);
          ctx.scale(scale, scale);
          ctx.translate(-width / 2, -height / 2);
        }
      } else if (transMode !== 'curtain') {
        const slideOffset = isEntering ? (1 - easeOutCubic(enterT)) * 28 : 0;
        if (slideOffset > 0) ctx.translate(0, slideOffset);
        if (transMode === 'lightSweep' && isEntering) {
          lightSweepProg = enterT;
        }
        if (transMode === 'bloom' && isEntering) {
          bloomProg = enterT;
        }
      }

      drawSceneContent(ctx, dims, localP, sc, story, assets);
      ctx.restore();

      if (idx === active.length - 1) primaryType = sc.type;
    });

    // Optional studio light-sweep, bokeh bloom, or silk curtain wipe transition
    if (lightSweepProg >= 0 && lightSweepProg <= 1) {
      ctx.save();
      const fx = lerp(-width * 0.4, width * 1.4, easeInOutCubic(lightSweepProg));
      const fGrad = ctx.createLinearGradient(fx - 260, 0, fx + 260, height);
      fGrad.addColorStop(0, 'rgba(255,255,255,0)');
      fGrad.addColorStop(0.5, hexToRgba(theme.accent, 0.24 * Math.sin(lightSweepProg * Math.PI)));
      fGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = fGrad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    if (bloomProg >= 0 && bloomProg <= 1) {
      ctx.save();
      const intensity = Math.sin(bloomProg * Math.PI);
      const rg = ctx.createRadialGradient(width * 0.5, height * 0.5, 20, width * 0.5, height * 0.5, Math.max(width, height) * 0.65);
      rg.addColorStop(0, hexToRgba('#fff7d6', 0.45 * intensity));
      rg.addColorStop(0.45, hexToRgba(theme.accent, 0.22 * intensity));
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    if (curtainTransProg >= 0 && curtainTransProg <= 1) {
      const openVal = Math.abs(curtainTransProg - 0.5) * 2;
      drawRealisticCurtains(ctx, width, height, openVal, feat.curtainStyle || 'royal-crimson', tSec, '', theme, true);
    }

    // Optional Aerial Sky Fireworks celebration layer (omits Outro QR card & closed/dark-room curtain intro opening)
    if (feat.fireworks && primaryType !== 'outro') {
      let fwAlpha = (primaryType === 'intro' || primaryType === 'finale' || primaryType === 'cake') ? 0.92 : 0.48;
      if (primaryType === 'intro') {
        const introSc = active.find(s => s.type === 'intro') || scenes[0];
        const introP = introSc ? clamp01((tSec - introSc.startSec) / Math.max(0.1, introSc.durationSec)) : 1;
        fwAlpha *= easeOutCubic(clamp01((introP - 0.70) / 0.16));
      }
      if (fwAlpha > 0.02) {
        drawFireworksOverlay(ctx, width, height, tSec, theme, fwAlpha);
      }
    }

    // Optional Pro Color Grading pass (fast composite glaze — zero per-pixel CPU loop)
    drawColorGradePass(ctx, width, height, story.colorGrade, theme);

    // 3. Persistent top progress hairline & subtle corner watermark
    drawChromeOverlay(ctx, dims, tSec, totalDurationSec, theme, primaryType);
  }

  function drawColorGradePass(ctx, width, height, grade) {
    if (!grade || grade === 'natural') return;
    ctx.save();
    if (grade === 'warm-cinema') {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = 'rgba(255, 184, 96, 0.14)';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'multiply';
      const rim = ctx.createRadialGradient(width * 0.5, height * 0.48, Math.min(width, height) * 0.28, width * 0.5, height * 0.5, Math.max(width, height) * 0.78);
      rim.addColorStop(0, 'rgba(255,255,255,1)');
      rim.addColorStop(1, 'rgba(220,234,246,0.88)');
      ctx.fillStyle = rim;
      ctx.fillRect(0, 0, width, height);
    } else if (grade === 'golden-hour') {
      ctx.globalCompositeOperation = 'screen';
      const sun = ctx.createRadialGradient(width * 0.85, height * 0.12, 20, width * 0.85, height * 0.12, Math.max(width, height) * 0.9);
      sun.addColorStop(0, 'rgba(255, 214, 128, 0.22)');
      sun.addColorStop(0.5, 'rgba(255, 168, 92, 0.09)');
      sun.addColorStop(1, 'rgba(255, 140, 66, 0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, width, height);
    } else if (grade === 'vintage-film') {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = 'rgba(224, 178, 118, 0.18)';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = 'rgba(42, 30, 22, 0.08)';
      ctx.fillRect(0, 0, width, height);
    } else if (grade === 'vivid-pop') {
      ctx.globalCompositeOperation = 'overlay';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(0, 0, width, height);
    } else if (grade === 'soft-dream') {
      ctx.globalCompositeOperation = 'screen';
      const haze = ctx.createRadialGradient(width * 0.5, height * 0.45, 20, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
      haze.addColorStop(0, 'rgba(255, 232, 244, 0.15)');
      haze.addColorStop(1, 'rgba(218, 212, 255, 0.07)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  function createRenderState(story, options = {}) {
    const aspect = (options.aspect === '16:9' || options.aspect === '1:1') ? options.aspect : '9:16';
    const pacing = (options.pacing === 'full' || options.pacing === 'balanced') ? options.pacing : 'quick';
    const dims = resolveDimensions(aspect);
    const storyboard = buildStoryboard(story, pacing);
    const particles = createParticleSeed(34, story.theme.particleStyle);
    return {
      aspect,
      pacing,
      dims,
      story,
      storyboard,
      particles,
      assets: options.assets || new Map()
    };
  }

  global.GreeterVideoRenderer = {
    resolveDimensions,
    preloadStoryAssets,
    ensureAssetsForStory,
    buildStoryboard,
    createRenderState,
    renderFrame
  };
})(typeof window !== 'undefined' ? window : globalThis);
