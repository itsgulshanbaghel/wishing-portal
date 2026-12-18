/**
 * Greeter Dedicated Video Story Studio Controller
 * Pro NLE Multi-Track Interface + Beginner-Friendly Guided Editor + WebCodecs MP4 Pipeline.
 */
(function (global) {
  'use strict';

  const PRO_PLANS = new Set(['pro', 'pro_plus', 'proplus', 'forever', 'infinity', 'lifetime']);
  const STORAGE_PREFIX = 'greeter_video_config_';

  const SCENE_META = {
    intro: { icon: '✨', label: 'Intro', key: 'intro', color: '#7c5cff', tab: 'effects' },
    openingMsg: { icon: '💬', label: 'Message', key: 'openingMsg', color: '#8b5cf6', tab: 'scenes' },
    story: { icon: '📖', label: 'Story', key: 'story', color: '#a855f7', tab: 'scenes' },
    photoHero: { icon: '📸', label: 'Photo', key: 'photos', color: '#ec4899', tab: 'media' },
    cameraPhoto: { icon: '📷', label: 'Camera', key: 'photos', color: '#ec4899', tab: 'effects' },
    heartPhoto: { icon: '💖', label: 'Heart', key: 'photos', color: '#f43f5e', tab: 'effects' },
    scratchPhoto: { icon: '🪄', label: 'Scratch', key: 'photos', color: '#ec4899', tab: 'effects' },
    giftPhoto: { icon: '🎁', label: 'Gift', key: 'photos', color: '#ec4899', tab: 'effects' },
    photoCollage: { icon: '🖼️', label: 'Collage', key: 'photos', color: '#f43f5e', tab: 'media' },
    letter: { icon: '💌', label: 'Letter', key: 'letter', color: '#f97316', tab: 'scenes' },
    reasons: { icon: '💝', label: 'Reasons', key: 'reasons', color: '#eab308', tab: 'scenes' },
    cake: { icon: '🎂', label: 'Cake', key: 'cake', color: '#10b981', tab: 'scenes' },
    proposal: { icon: '💍', label: 'Proposal', key: 'proposal', color: '#06b6d4', tab: 'scenes' },
    bouquet: { icon: '💐', label: 'Bouquet', key: 'bouquet', color: '#3b82f6', tab: 'scenes' },
    hug: { icon: '🤗', label: 'Hug', key: 'hug', color: '#6366f1', tab: 'scenes' },
    balloons: { icon: '🎈', label: 'Balloons', key: 'balloons', color: '#d946ef', tab: 'scenes' },
    giftText: { icon: '🎁', label: 'Gift', key: 'finale', color: '#f59e0b', tab: 'scenes' },
    assembleHeart: { icon: '💖', label: 'Heart', key: 'assembleHeart', color: '#e11d48', tab: 'effects' },
    finale: { icon: '🌟', label: 'Finale', key: 'finale', color: '#f59e0b', tab: 'scenes' },
    outro: { icon: '🔗', label: 'Outro', key: 'outro', color: '#64748b', tab: 'scenes' }
  };

  const DRAWER_INFO = {
    themes: { title: 'Visual Themes', hint: 'Choose an instant look or customize colors' },
    effects: { title: 'Featured Magic FX', hint: 'Curtains, fireworks, flower rain & reveal styles' },
    scenes: { title: 'Video Scenes', hint: 'Toggle cards on or off & tweak details' },
    media: { title: 'Photos & Gallery', hint: 'Add, reorder & caption video photos' },
    text: { title: 'Titles & Messages', hint: 'Edit all video text in one simple view' },
    audio: { title: 'Soundtrack & Mixer', hint: 'Pick music track, voiceover & SFX levels' },
    format: { title: 'Format & Pacing', hint: 'Duration speed, transitions & typography' }
  };

  const CURTAIN_CHOICES = [
    { id: 'royal-crimson', label: '🎭 Royal Velvet', drape: 'repeating-linear-gradient(90deg,#3d010a 0,#8a0e22 10px,#3d010a 18px)', trim: '#f5cc58', bg: '#1c050a' },
    { id: 'blush-silk', label: '🌸 Blush Silk', drape: 'repeating-linear-gradient(90deg,#9c3e58 0,#f4b2c5 10px,#9c3e58 18px)', trim: '#ffe6ee', bg: '#381622' },
    { id: 'midnight-starlight', label: '🌌 Starlight', drape: 'repeating-linear-gradient(90deg,#08041c 0,#2c1c6e 10px,#08041c 18px)', trim: '#d8b4fe', bg: '#070316' },
    { id: 'emerald-palace', label: '💚 Emerald', drape: 'repeating-linear-gradient(90deg,#02291e 0,#077156 10px,#02291e 18px)', trim: '#fbbf24', bg: '#031c15' },
    { id: 'champagne-gold', label: '✨ Champagne', drape: 'repeating-linear-gradient(90deg,#7a5d2e 0,#e3c994 10px,#7a5d2e 18px)', trim: '#fff7e0', bg: '#30220f' }
  ];

  const FLOWER_RAIN_CHOICES = [
    ['auto', 'Auto'], ['off', 'Off'], ['sakura', '🌸 Sakura'],
    ['rose', '🌹 Rose Petals'], ['marigold', '🌼 Marigold'], ['dreamy', '✨ Dreamy Mix']
  ];

  const PHOTO_LAYOUT_CHOICES = [
    ['auto', 'Auto Smart'], ['polaroid', '🖼️ Polaroid'], ['camera', '📸 Instant Cam'],
    ['heart', '💖 Heart Assemble'], ['scratch', '🎫 Scratch Foil'], ['gift', '🎁 Gift Unwrap'], ['collage', '🪟 Collage']
  ];

  const TRANSITION_CHOICES = [
    ['crossfade', 'Crossfade'], ['slide', 'Smooth Slide'], ['lightSweep', 'Light Sweep'],
    ['zoom', 'Cinematic Zoom'], ['curtain', '🎭 Curtain Wipe'], ['bloom', '✨ Bokeh Bloom']
  ];

  const TRANSITION_DURATION_CHOICES = [
    [0.3, '⚡ 0.3s Snappy'],
    [0.6, '✨ 0.6s Smooth'],
    [1.0, '🌙 1.0s Dreamy']
  ];

  const COLOR_GRADE_CHOICES = [
    ['natural', 'Natural'],
    ['warm-cinema', '🎬 Warm Cinema'],
    ['golden-hour', '🌅 Golden Hour'],
    ['vintage-film', '🎞️ Vintage Film'],
    ['vivid-pop', '✨ Vivid Pop'],
    ['soft-dream', '🌸 Soft Dream']
  ];

  const EXPORT_QUALITY_CHOICES = [
    ['720p30', '⚡ Fast 720p', 'Quick export · 30fps'],
    ['1080p30', '💎 Full HD 1080p', 'Balanced HD · 30fps'],
    ['1080p60', '🚀 Ultra 60fps', 'Silky smooth · 1080p']
  ];

  const DEFAULT_SCENE_ORDER = [
    'openingMsg', 'story', 'photos', 'letter', 'reasons', 'cake', 'proposal',
    'bouquet', 'hug', 'balloons', 'giftText', 'assembleHeart', 'finale'
  ];

  const TRACK_MODE_LABELS = {
    auto: 'Auto Soundtrack',
    website: 'Website Music',
    'birthday-mp3': 'Birthday Track',
    mute: 'Muted',
    'synth-birthday': 'Birthday Joy',
    'synth-proposal': 'Romantic Score',
    'synth-anniversary': 'Warm Sunset',
    'synth-wedding': 'Vows Score',
    'synth-festival': 'Festive Diya',
    'synth-sorry': 'Soft Piano',
    'synth-thankyou': 'Acoustic Warmth'
  };

  const SFX_QUICK_PRESETS = [
    { url: 'synth:show-fanfare', label: '🎺 Fanfare', gain: 0.28 },
    { url: 'synth:show-hit', label: '🥁 Impact', gain: 0.27 },
    { url: 'synth:cake-slice', label: '✨ Chime', gain: 0.28 },
    { url: 'synth:candle-blow', label: '💨 Whoosh', gain: 0.26 },
    { url: '/assets/sounds/balloon-pop.mp3', label: '🎈 Pop', gain: 0.24 },
    { url: '/assets/sounds/crackers-mini.mp3', label: '🎇 Sparkler', gain: 0.25 },
    { url: '/assets/sounds/unlocked.mp3', label: '💖 Unlock', gain: 0.24 },
    { url: '/assets/sounds/gift-box.mp3', label: '🎁 Gift', gain: 0.24 }
  ];

  const CAKE_OPTIONS = [
    { id: 'C1', label: 'Ruby Berry', color: 'linear-gradient(135deg,#FF2A7A 52%,#FFF3E6 52%)' },
    { id: 'C2', label: 'Choco Truffle', color: 'linear-gradient(135deg,#2B0E05 52%,#6D351A 52%)' },
    { id: 'C3', label: 'Pastel Blush', color: 'linear-gradient(135deg,#FF5490 52%,#FFEBF2 52%)' },
    { id: 'C4', label: 'Rainbow Party', color: 'linear-gradient(135deg,#FF1744 35%,#2979FF 68%,#FFD600 68%)' },
    { id: 'C5', label: 'Royal Velvet', color: 'linear-gradient(135deg,#8E24AA 52%,#3E1547 52%)' },
    { id: 'C6', label: 'Caramel Crunch', color: 'linear-gradient(135deg,#E67E00 52%,#DDA059 52%)' }
  ];

  const EMBLEM_CHOICES = ['🎂', '🎉', '💖', '💍', '✨', '🪔', '🌸', '🙏'];
  const FINALE_CHOICES = [
    { label: 'Classic Bear', url: '/assets/media/Final1.png' },
    { label: 'Love Ribbon', url: '/assets/media/Final2.png' },
    { label: 'Celebration', url: '/assets/media/Final3.png' },
    { label: 'Sparkle Heart', url: '/assets/media/Final4.png' }
  ];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTimeDecimal(sec) {
    const clean = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(clean / 60);
    const secs = Math.floor(clean % 60);
    const tenths = Math.floor((clean - Math.floor(clean)) * 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }

  function resolveApiBase() {
    if (global.APP_CONFIG && global.APP_CONFIG.API_BASE_URL) return global.APP_CONFIG.API_BASE_URL;
    if (typeof window !== 'undefined' && window.location) return window.location.origin;
    return '';
  }

  function isProPlan(plan, isPremium, isTeaserPreview) {
    if (isTeaserPreview) return false;
    const norm = String(plan || '').toLowerCase().trim();
    if (norm === 'starter' || norm === 'free') return false;
    if (PRO_PLANS.has(norm)) return true;
    return Boolean(isPremium && !norm);
  }

  function readLocalVideoConfig(websiteId) {
    const key = STORAGE_PREFIX + (websiteId || 'draft');
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function sanitizeConfigForStorage(vc, stripDataUrls = false) {
    const copy = JSON.parse(JSON.stringify(vc));
    if (copy.audio && String(copy.audio.customMusicUrl || '').startsWith('blob:')) {
      copy.audio.customMusicUrl = '';
      if (copy.audio.trackMode === 'custom') copy.audio.trackMode = 'auto';
    }
    if (copy.overrides && Array.isArray(copy.overrides.photos)) {
      copy.overrides.photos = copy.overrides.photos.filter(p => {
        if (!p || !p.url) return false;
        if (String(p.url).startsWith('blob:')) return false;
        if (stripDataUrls && String(p.url).startsWith('data:')) return false;
        return true;
      });
    }
    return copy;
  }

  function writeLocalVideoConfig(websiteId, vc) {
    if (!vc) return;
    const key = STORAGE_PREFIX + (websiteId || 'draft');
    try {
      localStorage.setItem(key, JSON.stringify(sanitizeConfigForStorage(vc, false)));
    } catch (_) {
      try {
        localStorage.setItem(key, JSON.stringify(sanitizeConfigForStorage(vc, true)));
      } catch (__) { }
    }
  }

  function compressImageFileToDataUrl(file, maxSide = 1280) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * scale));
          c.height = Math.max(1, Math.round(img.height * scale));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const dataUrl = c.toDataURL('image/jpeg', 0.85);
          URL.revokeObjectURL(url);
          resolve(dataUrl);
        } catch (_) {
          resolve(url);
        }
      };
      img.onerror = () => resolve(url);
      img.src = url;
    });
  }

  async function buildOffscreenQrCanvas(shareUrl) {
    if (!shareUrl || typeof global.QRCodeStyling !== 'function') return null;
    try {
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:600px;height:600px;pointer-events:none;';
      document.body.appendChild(host);
      const qr = new global.QRCodeStyling({
        width: 600,
        height: 600,
        margin: 16,
        type: 'canvas',
        data: shareUrl,
        image: '/assets/CLOGO.webp',
        dotsOptions: { color: '#5b3df5', type: 'rounded' },
        cornersSquareOptions: { type: 'extra-rounded', color: '#7b5df6' },
        cornersDotOptions: { type: 'dot', color: '#ff7a2f' },
        backgroundOptions: { color: '#ffffff' },
        imageOptions: { crossOrigin: 'anonymous', margin: 6, imageSize: 0.28 }
      });
      qr.append(host);
      await new Promise(r => setTimeout(r, 360));
      const canvas = host.querySelector('canvas');
      if (!canvas) {
        host.remove();
        return null;
      }
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      copy.getContext('2d').drawImage(canvas, 0, 0);
      host.remove();
      return copy;
    } catch (_) {
      return null;
    }
  }

  async function loadStudioPayload() {
    const params = new URLSearchParams(window.location.search);
    const websiteId = params.get('id') || '';
    const fromSource = params.get('from') || '';
    const queryPlan = params.get('plan') || '';
    const querySlug = params.get('slug') || '';
    const queryShareUrl = params.get('shareUrl') || '';
    const queryEditUrl = params.get('editUrl') || '';

    const hydrateStoryAndDomFallback = (cfgObj, siteId, allowDraftStorage) => {
      if (!cfgObj || typeof cfgObj !== 'object') return cfgObj;
      const out = { ...cfgObj };
      out.userData = { ...(cfgObj.userData || {}) };
      try {
        const rawUd = localStorage.getItem('userData') || sessionStorage.getItem('userData');
        if (rawUd) {
          const ud = JSON.parse(rawUd);
          const sameSite = Boolean(allowDraftStorage || !siteId || (ud.websiteId && ud.websiteId === siteId));
          if (sameSite && ud) {
            if (!out.userData.story && ud.story) out.userData.story = ud.story;
            if (!out.userData.wishes && ud.wishes) out.userData.wishes = ud.wishes;
            if (!out.userData.message && ud.message) out.userData.message = ud.message;
            if (!out.userData.memories && Array.isArray(ud.memories) && ud.memories.length) out.userData.memories = ud.memories;
          }
        }
      } catch (_) { }
      try {
        const rawDom = (siteId && (localStorage.getItem('greeter_custom_dom_texts_' + siteId) || sessionStorage.getItem('greeter_custom_dom_texts_' + siteId)))
          || (allowDraftStorage ? (localStorage.getItem('greeter_custom_dom_texts') || sessionStorage.getItem('greeter_custom_dom_texts')) : null);
        if (rawDom) {
          const parsedDom = JSON.parse(rawDom);
          if (parsedDom && typeof parsedDom === 'object') {
            out.customDomTexts = { ...parsedDom, ...(out.customDomTexts || {}) };
          }
        }
      } catch (_) { }
      return out;
    };

    if (fromSource !== 'dashboard' || !websiteId) {
      throw new Error('Video Studio is only available from your Dashboard. Open one of your Pro+ websites from Dashboard to export a video.');
    }

    let accessCheck = null;
    try {
      const aRes = await fetch(`${resolveApiBase()}/api/account/website-access/${encodeURIComponent(websiteId)}?_t=${Date.now()}`, { credentials: 'include', cache: 'no-store' });
      if (aRes.ok) accessCheck = await aRes.json();
    } catch (_) { }

    if (accessCheck && accessCheck.hasOwner && !accessCheck.isOwner) {
      throw new Error('Sign in to your Dashboard with the account that owns this website to access Video Studio.');
    }

    let serverData = null;
    try {
      const res = await fetch(`${resolveApiBase()}/api/config/${encodeURIComponent(websiteId)}?_t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) serverData = await res.json();
    } catch (_) { }

    let premCheck = null;
    try {
      const pRes = await fetch(`${resolveApiBase()}/api/premium/check/${encodeURIComponent(websiteId)}`, { credentials: 'include' });
      if (pRes.ok) premCheck = await pRes.json();
    } catch (_) { }

    const loadedFromServer = Boolean(serverData);
    if (!serverData) {
      const localHtml = localStorage.getItem('final_magic_' + websiteId) || sessionStorage.getItem('final_magic_' + websiteId) || '';
      let localCfg = null;
      try {
        const raw = localStorage.getItem('magic_config_' + websiteId) || sessionStorage.getItem('magic_config_' + websiteId);
        if (raw) localCfg = JSON.parse(raw);
      } catch (_) { }
      if (!localHtml && !localCfg) {
        throw new Error('Could not load website data. Open this Pro+ website from your Dashboard.');
      }
      serverData = { html: localHtml, config: localCfg || {} };
    }

    const lsPlan = localStorage.getItem(`purchased_plan_${websiteId}`) || sessionStorage.getItem(`purchased_plan_${websiteId}`) || '';
    const lsPremium = localStorage.getItem(`premium_${websiteId}`) === 'true' || sessionStorage.getItem(`premium_${websiteId}`) === 'true';

    const d1PaidPlan = (premCheck?.isPremium && premCheck?.plan && premCheck.plan !== 'free') ? premCheck.plan : null;
    const d1IsPrem = Boolean(premCheck && premCheck.isPremium === true);
    const serverPlan = serverData.plan || serverData.metadata?.plan || null;
    const serverIsPrem = Boolean(serverData.isPremium ?? serverData.metadata?.isPremium);

    const resolvedPlan = loadedFromServer
      ? (d1PaidPlan || serverPlan || (premCheck?.plan && premCheck.plan !== 'free' ? premCheck.plan : null))
      : (d1PaidPlan || lsPlan || queryPlan || serverPlan || null);
    const resolvedIsPremium = loadedFromServer
      ? Boolean(d1IsPrem || serverIsPrem)
      : Boolean(d1IsPrem || lsPremium || serverIsPrem);

    if (!isProPlan(resolvedPlan, resolvedIsPremium, false)) {
      throw new Error('Video Export is only available for Pro+ websites launched from your Dashboard.');
    }

    const resolvedSlug = querySlug || serverData.slug || serverData.metadata?.slug || '';
    const resolvedShareUrl = queryShareUrl || (resolvedSlug
      ? `${window.location.origin}/${resolvedSlug}`
      : `${window.location.origin}/generated/customize.html?view=${encodeURIComponent(websiteId)}&_v=c`);
    const hydratedServerCfg = hydrateStoryAndDomFallback(serverData.config || {}, websiteId, false);

    return {
      websiteId,
      from: fromSource,
      editUrl: queryEditUrl,
      slug: resolvedSlug,
      shareUrl: resolvedShareUrl,
      qrCanvas: await buildOffscreenQrCanvas(resolvedShareUrl),
      html: serverData.html || '',
      config: hydratedServerCfg,
      metadata: serverData.metadata || {},
      videoConfig: hydratedServerCfg?.videoConfig || null,
      allowLocalBlobs: true,
      plan: resolvedPlan,
      isPremium: resolvedIsPremium,
      isTeaserPreview: false
    };
  }

  async function findSupportedVideoConfig(width, height, fps, bitrate) {
    if (typeof VideoEncoder !== 'function' || typeof VideoFrame !== 'function') return null;
    const codecs = ['avc1.64002a', 'avc1.640028', 'avc1.4d002a', 'avc1.42001f', 'avc1.42E01E'];
    for (const hardwareAcceleration of ['prefer-hardware', 'no-preference']) {
      for (const codec of codecs) {
        try {
          const cfg = { codec, width, height, bitrate, framerate: fps, hardwareAcceleration, avc: { format: 'avc' } };
          const sup = await VideoEncoder.isConfigSupported(cfg);
          if (sup && sup.supported) return sup.config || cfg;
        } catch (_) { }
      }
    }
    return null;
  }

  async function findSupportedAudioConfig(sampleRate, numberOfChannels) {
    if (typeof AudioEncoder !== 'function' || typeof AudioData !== 'function') return null;
    const candidates = [
      { muxCodec: 'aac', codec: 'mp4a.40.2', sampleRate, numberOfChannels, bitrate: 128000 },
      { muxCodec: 'opus', codec: 'opus', sampleRate, numberOfChannels, bitrate: 128000 }
    ];
    for (const c of candidates) {
      try {
        const sup = await AudioEncoder.isConfigSupported({
          codec: c.codec, sampleRate: c.sampleRate, numberOfChannels: c.numberOfChannels, bitrate: c.bitrate
        });
        if (sup && sup.supported) return { muxCodec: c.muxCodec, encoderConfig: sup.config || c };
      } catch (_) { }
    }
    return null;
  }

  async function encodeViaWebCodecs({ renderState, audioMix, exportQuality = '1080p30', onProgress, abortSignal }) {
    const { dims, storyboard } = renderState;
    const is720 = exportQuality === '720p30';
    const fps = exportQuality === '1080p60' ? 60 : 30;
    const scaleRatio = is720 ? (2 / 3) : 1;
    const width = Math.round((dims.width * scaleRatio) / 2) * 2;
    const height = Math.round((dims.height * scaleRatio) / 2) * 2;
    const totalFrames = Math.max(1, Math.ceil(storyboard.totalDurationSec * fps));
    const bitrate = is720 ? 3_800_000 : (fps === 60 ? 8_500_000 : 6_000_000);

    const vConfig = await findSupportedVideoConfig(width, height, fps, bitrate);
    if (!vConfig) return null;

    const hasAudio = Boolean(audioMix?.audioBuffer);
    const aSupport = hasAudio
      ? await findSupportedAudioConfig(audioMix.audioBuffer.sampleRate, Math.min(2, audioMix.audioBuffer.numberOfChannels))
      : null;

    const target = new global.Mp4Muxer.ArrayBufferTarget();
    const muxer = new global.Mp4Muxer.Muxer({
      target,
      video: { codec: 'avc', width, height, frameRate: fps },
      audio: aSupport ? {
        codec: aSupport.muxCodec,
        numberOfChannels: Math.min(2, audioMix.audioBuffer.numberOfChannels),
        sampleRate: audioMix.audioBuffer.sampleRate
      } : undefined,
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset'
    });

    let encoderFatal = null;
    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => { encoderFatal = err; }
    });
    videoEncoder.configure(vConfig);

    let audioEncoder = null;
    if (aSupport && audioMix?.audioBuffer) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (err) => { encoderFatal = err; }
      });
      audioEncoder.configure(aSupport.encoderConfig);
    }

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = width;
    exportCanvas.height = height;
    const exportCtx = exportCanvas.getContext('2d', { alpha: false });

    try {
      if (audioEncoder && audioMix?.audioBuffer) {
        onProgress(0.05, 'Encoding soundtrack...');
        await global.GreeterVideoAudio.encodeAudioBufferToWebCodecs(audioMix.audioBuffer, audioEncoder);
      }

      for (let i = 0; i < totalFrames; i++) {
        if (abortSignal.aborted) throw new Error('CANCELLED');
        if (encoderFatal) throw encoderFatal;

        const tSec = i / fps;
        if (scaleRatio !== 1) {
          exportCtx.save();
          exportCtx.scale(scaleRatio, scaleRatio);
          global.GreeterVideoRenderer.renderFrame(exportCtx, tSec, renderState);
          exportCtx.restore();
        } else {
          global.GreeterVideoRenderer.renderFrame(exportCtx, tSec, renderState);
        }

        const timestampUs = Math.round((i / fps) * 1_000_000);
        const durationUs = Math.round(1_000_000 / fps);
        const frame = new VideoFrame(exportCanvas, { timestamp: timestampUs, duration: durationUs });
        videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
        frame.close();

        while (videoEncoder.encodeQueueSize > 8) {
          if (abortSignal.aborted) throw new Error('CANCELLED');
          await new Promise(r => setTimeout(r, 4));
        }

        if (i % 6 === 0 || i === totalFrames - 1) {
          onProgress(0.08 + 0.87 * ((i + 1) / totalFrames), `Rendering ${width}×${height} @ ${fps}fps (${i + 1}/${totalFrames})...`);
          await new Promise(r => setTimeout(r, 0));
        }
      }

      onProgress(0.96, 'Finalizing MP4...');
      await videoEncoder.flush();
      if (audioEncoder) await audioEncoder.flush();
      muxer.finalize();

      return { blob: new Blob([target.buffer], { type: 'video/mp4' }), ext: 'mp4', mime: 'video/mp4', width, height, fps };
    } finally {
      try { if (videoEncoder.state !== 'closed') videoEncoder.close(); } catch (_) { }
      try { if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close(); } catch (_) { }
    }
  }

  async function encodeViaMediaRecorder({ renderState, audioMix, onProgress, abortSignal }) {
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('Browser does not support in-browser video recording.');
    }

    const { dims, storyboard } = renderState;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = dims.width;
    exportCanvas.height = dims.height;
    const exportCtx = exportCanvas.getContext('2d', { alpha: false });

    const stream = exportCanvas.captureStream(30);
    let audioCtx = null;
    let audioSrc = null;

    if (audioMix?.audioBuffer && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
      const dest = audioCtx.createMediaStreamDestination();
      audioSrc = audioCtx.createBufferSource();
      audioSrc.buffer = audioMix.audioBuffer;
      audioSrc.connect(dest);
      dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    }

    const mimeCandidates = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mimeType = mimeCandidates.find(m => MediaRecorder.isTypeSupported(m)) || '';
    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';

    const chunks = [];
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 5_000_000 } : undefined);
    recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };

    return await new Promise((resolve, reject) => {
      recorder.onerror = (err) => reject(err?.error || new Error('MediaRecorder error'));
      recorder.onstop = () => {
        try { if (audioSrc) audioSrc.stop(); } catch (_) { }
        try { if (audioCtx) audioCtx.close(); } catch (_) { }
        if (abortSignal.aborted) return reject(new Error('CANCELLED'));
        const outMime = mimeType || (ext === 'mp4' ? 'video/mp4' : 'video/webm');
        resolve({ blob: new Blob(chunks, { type: outMime }), ext, mime: outMime });
      };

      const totalDur = storyboard.totalDurationSec;
      const startMs = performance.now();
      recorder.start(250);
      if (audioSrc) audioSrc.start();

      const tick = () => {
        if (abortSignal.aborted) {
          try { recorder.stop(); } catch (_) { }
          return;
        }
        const elapsed = (performance.now() - startMs) / 1000;
        global.GreeterVideoRenderer.renderFrame(exportCtx, Math.min(elapsed, totalDur), renderState);
        onProgress(0.1 + 0.85 * Math.min(1, elapsed / totalDur), `Recording (${Math.min(Math.round(elapsed), Math.round(totalDur))}s / ${Math.round(totalDur)}s)...`);
        if (elapsed < totalDur) requestAnimationFrame(tick);
        else setTimeout(() => { try { recorder.stop(); } catch (_) { } }, 120);
      };
      requestAnimationFrame(tick);
    });
  }

  function drawAudioWaveform(canvas, audioBuffer, isMuted, offsetSec = 0, envOpts = {}) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const isLight = typeof document !== 'undefined' && document.body.classList.contains('studio-light');
    const midY = h / 2;
    const maxAmp = (h / 2) - 3;
    const fadeInFrac = Math.max(0, Math.min(0.48, Number(envOpts.fadeInFrac) || 0));
    const fadeOutFrac = Math.max(0, Math.min(0.48, Number(envOpts.fadeOutFrac) || 0));

    // Subtle center horizon line inside the teal audio bar
    ctx.fillStyle = isMuted
      ? 'rgba(148, 163, 184, 0.20)'
      : (isLight ? 'rgba(13, 148, 136, 0.20)' : 'rgba(94, 234, 212, 0.16)');
    ctx.fillRect(0, Math.floor(midY), w, 1);

    const samples = 240;
    const amps = new Array(samples + 1);
    const ch = (!isMuted && audioBuffer) ? audioBuffer.getChannelData(0) : null;
    const sr = audioBuffer ? (audioBuffer.sampleRate || 48000) : 48000;
    const shiftSamples = ch ? Math.round((offsetSec || 0) * sr) : 0;
    const step = ch ? Math.max(1, Math.floor(ch.length / samples)) : 1;

    for (let i = 0; i <= samples; i++) {
      const frac = i / samples;
      let env = 1;
      if (fadeInFrac > 0.005 && frac < fadeInFrac) {
        env *= Math.max(0.08, frac / fadeInFrac);
      }
      if (fadeOutFrac > 0.005 && frac > 1 - fadeOutFrac) {
        env *= Math.max(0.08, (1 - frac) / fadeOutFrac);
      }
      if (isMuted) {
        amps[i] = 1.8;
      } else if (!ch) {
        const wave = 0.32 + 0.34 * Math.abs(Math.sin(i * 0.31)) + 0.2 * Math.abs(Math.cos(i * 0.87));
        amps[i] = Math.max(2, maxAmp * wave * env);
      } else {
        let peak = 0;
        const start = ((i % samples) * step + shiftSamples) % ch.length;
        const stride = Math.max(1, Math.floor(step / 28));
        for (let j = 0; j < step; j += stride) {
          const idx = (start + j) % ch.length;
          const v = Math.abs(ch[idx] || 0);
          if (v > peak) peak = v;
        }
        const rawAmp = Math.max(0.06, Math.min(1, peak * 1.15));
        amps[i] = Math.max(2, rawAmp * maxAmp * env);
      }
    }

    // Continuous smooth symmetrical soundwave silhouette (Pro DAW style)
    ctx.beginPath();
    ctx.moveTo(0, midY - amps[0]);
    for (let i = 1; i <= samples; i++) {
      const x = (i / samples) * w;
      ctx.lineTo(x, midY - amps[i]);
    }
    for (let i = samples; i >= 0; i--) {
      const x = (i / samples) * w;
      ctx.lineTo(x, midY + amps[i]);
    }
    ctx.closePath();

    ctx.fillStyle = isMuted
      ? 'rgba(148, 163, 184, 0.28)'
      : (isLight ? 'rgba(13, 148, 136, 0.32)' : 'rgba(20, 184, 166, 0.44)');
    ctx.fill();

    ctx.strokeStyle = isMuted
      ? 'rgba(148, 163, 184, 0.45)'
      : (isLight ? 'rgba(15, 118, 110, 0.56)' : 'rgba(45, 212, 191, 0.62)');
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const x = (i / samples) * w;
      if (i === 0) ctx.moveTo(x, midY - amps[i]);
      else ctx.lineTo(x, midY - amps[i]);
    }
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const x = (i / samples) * w;
      if (i === 0) ctx.moveTo(x, midY + amps[i]);
      else ctx.lineTo(x, midY + amps[i]);
    }
    ctx.stroke();
  }

  async function initDedicatedStudio() {
    const qs = (sel) => document.querySelector(sel);
    const backBtn = qs('#gvsBackBtn');
    const backLabel = qs('#gvsBackLabel');
    const projectNameEl = qs('#gvsProjectName');
    const projectSubEl = qs('#gvsProjectSub');
    const topSummaryEl = qs('#gvsTopSummary');
    const savedBadgeEl = qs('#gvsSavedBadge');
    const undoBtn = qs('#gvsUndoBtn');
    const redoBtn = qs('#gvsRedoBtn');
    const resetBtn = qs('#gvsResetBtn');
    const themeBtn = qs('#gvsThemeBtn');
    const themeIcon = qs('#gvsThemeIcon');
    const exportBtn = qs('#gvsExportBtn');
    const dlLink = qs('#gvsDownloadLink');
    const shareBtn = qs('#gvsShareBtn');
    const reEditBtn = qs('#gvsReEditBtn');
    const progressBox = qs('#gvsProgressBox');
    const progressMsg = qs('#gvsProgressMsg');
    const progressPct = qs('#gvsProgressPct');
    const progressFill = qs('#gvsProgressFill');
    const cancelExportBtn = qs('#gvsCancelExportBtn');
    const upgradeBox = qs('#gvsUpgradeBox');
    const upgradeBtn = qs('#gvsUpgradeBtn');
    const errorBox = qs('#gvsErrorBox');
    const errorMsg = qs('#gvsErrorMsg');

    const drawerEl = qs('#gvsDrawer');
    const drawerTitleEl = qs('#gvsDrawerTitle');
    const drawerHintEl = qs('#gvsDrawerHint');
    const toggleDrawerBtn = qs('#gvsToggleDrawerBtn');
    const openDrawerBtn = qs('#gvsOpenDrawerBtn');
    const inspectorBody = qs('#gvsInspectorBody');

    const previewCanvas = qs('#gvsPreviewCanvas');
    const previewCtx = previewCanvas.getContext('2d');
    const safeZoneOverlay = qs('#gvsSafeZoneOverlay');
    const resultVideo = qs('#gvsResultVideo');
    const stageHud = qs('#gvsStageHud');
    const stageCaptionText = qs('#gvsStageCaptionText');
    const unmuteVideoBtn = qs('#gvsUnmuteVideoBtn');
    const transportBar = qs('#gvsTransportBar');
    const rewindBtn = qs('#gvsRewindBtn');
    const prevClipBtn = qs('#gvsPrevClipBtn');
    const prevFrameBtn = qs('#gvsPrevFrameBtn');
    const playPauseBtn = qs('#gvsPlayPauseBtn');
    const nextFrameBtn = qs('#gvsNextFrameBtn');
    const nextClipBtn = qs('#gvsNextClipBtn');
    const timecodeLabel = qs('#gvsTimecodeLabel');
    const speedBtn = qs('#gvsSpeedBtn');
    const loopBtn = qs('#gvsLoopBtn');
    const safeZoneBtn = qs('#gvsSafeZoneBtn');
    const snapshotBtn = qs('#gvsSnapshotBtn');
    const previewAudioBtn = qs('#gvsPreviewAudioBtn');
    const editActiveSceneBtn = qs('#gvsEditActiveSceneBtn');
    const activeSceneLabel = qs('#gvsActiveSceneLabel');
    const openEffectsBtn = qs('#gvsOpenEffectsBtn');

    const timelineScroll = qs('#gvsTimelineScroll');
    const timelineScrubArea = qs('#gvsTimelineScrubArea');
    const timeRuler = qs('#gvsTimeRuler');
    const timelineTrack = qs('#gvsTimelineTrack');
    const audioLane = qs('#gvsAudioLane');
    const audioClipBar = qs('#gvsAudioClipBar');
    const audioLaneLabel = qs('#gvsAudioLaneLabel');
    const musicOffsetBadge = qs('#gvsMusicOffsetBadge');
    const fadeInShade = qs('#gvsFadeInShade');
    const fadeOutShade = qs('#gvsFadeOutShade');
    const fadeInHandle = qs('#gvsFadeInHandle');
    const fadeOutHandle = qs('#gvsFadeOutHandle');
    const musicDelayHandle = qs('#gvsMusicDelayHandle');
    const waveCanvas = qs('#gvsWaveCanvas');
    const voiceSpanBar = qs('#gvsVoiceSpanBar');
    const sfxLane = qs('#gvsSfxLane');
    const sfxMarkersEl = qs('#gvsSfxMarkers');
    const sfxPopoverEl = qs('#gvsSfxPopover');
    const snapBtn = qs('#gvsSnapBtn');
    const trackMusicMuteBtn = qs('#gvsTrackMusicMuteBtn');
    const trackSfxMuteBtn = qs('#gvsTrackSfxMuteBtn');
    const addSfxBtn = qs('#gvsAddSfxBtn');
    const hoverTipEl = qs('#gvsTimelineHoverTip');
    const playheadNeedle = qs('#gvsPlayheadNeedle');
    const sceneCountLabel = qs('#gvsSceneCountLabel');
    let timelineZoom = 'fit';
    let snapEnabled = true;

    // Theme toggle sync
    const syncThemeIcon = () => {
      if (!themeIcon) return;
      const isLight = document.body.classList.contains('studio-light');
      themeIcon.className = isLight ? 'fas fa-moon' : 'fas fa-sun';
    };
    let themeRedrawHook = null;
    syncThemeIcon();
    if (themeBtn) {
      themeBtn.onclick = () => {
        document.body.classList.toggle('studio-light');
        localStorage.setItem('gvs_studio_light', document.body.classList.contains('studio-light') ? '1' : '0');
        syncThemeIcon();
        if (typeof themeRedrawHook === 'function') themeRedrawHook();
      };
    }

    // Drawer collapse / expand
    const setDrawerCollapsed = (collapsed) => {
      if (!drawerEl) return;
      drawerEl.classList.toggle('collapsed', collapsed);
      if (openDrawerBtn) openDrawerBtn.style.display = collapsed ? 'inline-flex' : 'none';
    };
    if (toggleDrawerBtn) toggleDrawerBtn.onclick = () => setDrawerCollapsed(true);
    if (openDrawerBtn) openDrawerBtn.onclick = () => setDrawerCollapsed(false);

    let activeBlobUrl = null;
    let activeExportFile = null;
    let activeAbort = null;
    let livePlayer = null;
    let liveAudioTimer = null;
    let rafId = null;
    let lastAudioBuffer = null;

    const stopAudioPreviewSafe = () => {
      try { global.GreeterVideoAudio?.stopAudioPreview?.(); } catch (_) { }
    };

    const cleanupExportedMedia = () => {
      if (activeBlobUrl) {
        try { URL.revokeObjectURL(activeBlobUrl); } catch (_) { }
        activeBlobUrl = null;
      }
      activeExportFile = null;
      resultVideo.pause();
      resultVideo.removeAttribute('src');
      resultVideo.removeAttribute('poster');
      resultVideo.muted = true;
      resultVideo.style.display = 'none';
      unmuteVideoBtn.style.display = 'none';
      previewCanvas.style.display = 'block';
      transportBar.style.display = 'flex';
      dlLink.style.display = 'none';
      shareBtn.style.display = 'none';
      reEditBtn.style.display = 'none';
      exportBtn.style.display = 'inline-flex';
    };

    // Bind Back button immediately so Dashboard navigation works even if gated
    if (backLabel) backLabel.textContent = 'Dashboard';
    if (backBtn) {
      backBtn.onclick = () => {
        stopAudioPreviewSafe();
        if (livePlayer) livePlayer.dispose();
        window.location.href = '/dashboard';
      };
    }

    try {
      await global.GreeterVideoThemes.ensureVideoFontsLoaded();
      const payload = await loadStudioPayload();
      const baseStory = global.GreeterVideoThemes.extractStoryContent(payload);
      const existingSaved = readLocalVideoConfig(payload.websiteId) || payload.videoConfig;
      let videoConfig = global.GreeterVideoThemes.createDefaultVideoConfig(baseStory, existingSaved);
      let activeStory = global.GreeterVideoThemes.applyVideoConfigToStory(baseStory, videoConfig);
      const assets = await global.GreeterVideoRenderer.preloadStoryAssets(activeStory);

      const canExport = isProPlan(payload.plan, payload.isPremium, payload.isTeaserPreview);
      let renderState = null;
      let currentTab = 'themes';
      let isPlaying = true;
      let playbackRate = 1.0;
      let loopPlayback = true;
      let safeZoneVisible = false;
      let lastNonMuteTrack = (videoConfig.audio?.trackMode && videoConfig.audio.trackMode !== 'mute') ? videoConfig.audio.trackMode : 'auto';
      let previewSoundOn = videoConfig.audio?.trackMode !== 'mute';
      let playTimeSec = 0;
      let lastFrameTick = performance.now();
      let isAuditioning = false;
      let selectedPhotoIdx = 0;
      let expandedSceneKey = null;
      let lastAudioSig = '';
      let audioBuildGen = 0;
      let lastVoiceWindow = null;

      // Full Undo / Redo Snapshot History (coalescing continuous typing/dragging)
      const cloneSnap = (cfg) => JSON.parse(JSON.stringify(cfg));
      const undoStack = [];
      const redoStack = [];
      let committedSnapStr = JSON.stringify(cloneSnap(videoConfig));
      let lastCoalesceKey = '';
      let lastCoalesceAt = 0;

      const updateUndoRedoUi = () => {
        if (undoBtn) undoBtn.disabled = undoStack.length === 0;
        if (redoBtn) redoBtn.disabled = redoStack.length === 0;
      };
      const recordHistoryBeforeMutation = (coalesceKey = '') => {
        const now = performance.now();
        const currentStr = JSON.stringify(cloneSnap(videoConfig));
        if (currentStr === committedSnapStr) return;
        const canCoalesce = coalesceKey && coalesceKey === lastCoalesceKey && (now - lastCoalesceAt) < 700;
        if (!canCoalesce) {
          undoStack.push(JSON.parse(committedSnapStr));
          if (undoStack.length > 35) undoStack.shift();
        }
        redoStack.length = 0;
        committedSnapStr = currentStr;
        lastCoalesceKey = coalesceKey;
        lastCoalesceAt = now;
        updateUndoRedoUi();
      };
      const syncHistoryCheckpoint = () => {
        const nextStr = JSON.stringify(cloneSnap(videoConfig));
        if (nextStr !== committedSnapStr) {
          recordHistoryBeforeMutation();
          committedSnapStr = nextStr;
        }
        updateUndoRedoUi();
      };
      const performUndo = async () => {
        if (!undoStack.length) return;
        redoStack.push(cloneSnap(videoConfig));
        videoConfig = undoStack.pop();
        committedSnapStr = JSON.stringify(cloneSnap(videoConfig));
        updateUndoRedoUi();
        renderActiveTab();
        await refreshStudioState({ rebuildTl: true, ensureMedia: true, skipHistory: true });
      };
      const performRedo = async () => {
        if (!redoStack.length) return;
        undoStack.push(cloneSnap(videoConfig));
        videoConfig = redoStack.pop();
        committedSnapStr = JSON.stringify(cloneSnap(videoConfig));
        updateUndoRedoUi();
        renderActiveTab();
        await refreshStudioState({ rebuildTl: true, ensureMedia: true, skipHistory: true });
      };
      if (undoBtn) undoBtn.onclick = performUndo;
      if (redoBtn) redoBtn.onclick = performRedo;
      updateUndoRedoUi();

      const syncSafeZoneRect = () => {
        if (!safeZoneOverlay || !previewCanvas) return;
        const show = safeZoneVisible && previewCanvas.style.display !== 'none';
        safeZoneOverlay.classList.toggle('visible', show);
        if (show) {
          safeZoneOverlay.style.left = `${previewCanvas.offsetLeft}px`;
          safeZoneOverlay.style.top = `${previewCanvas.offsetTop}px`;
          safeZoneOverlay.style.width = `${previewCanvas.offsetWidth}px`;
          safeZoneOverlay.style.height = `${previewCanvas.offsetHeight}px`;
        }
      };
      window.addEventListener('resize', syncSafeZoneRect, { passive: true });

      projectNameEl.textContent = `${activeStory.recipientName}'s Surprise Reel`;
      projectSubEl.textContent = `${activeStory.theme.occasionLabel} · TheGreeter Studio`;

      if (upgradeBox) upgradeBox.style.display = 'none';
      exportBtn.disabled = false;

      livePlayer = global.GreeterVideoAudio.createLiveMixPlayer();

      const updateSpeakerUi = () => {
        const trackMuted = videoConfig.audio?.trackMode === 'mute' && !activeStory.audio?.voiceNoteUrl && activeStory.audio?.sfxEnabled === false;
        const waitingGesture = previewSoundOn && !trackMuted && livePlayer && !livePlayer.isRunning();
        if (!previewSoundOn || trackMuted || waitingGesture) {
          previewAudioBtn.textContent = '🔇';
          previewAudioBtn.classList.add('muted');
          previewAudioBtn.title = waitingGesture ? 'Click to enable preview audio' : 'Unmute preview sound';
        } else {
          previewAudioBtn.textContent = '🔊';
          previewAudioBtn.classList.remove('muted');
          previewAudioBtn.title = 'Mute preview sound';
        }
      };

      const rebuildLiveAudioMix = async (immediate = false) => {
        const myGen = ++audioBuildGen;
        const runMix = async () => {
          if (!livePlayer || !renderState) return;
          const isFullyMuted = videoConfig.audio.trackMode === 'mute' && !activeStory.audio.voiceNoteUrl && !activeStory.audio.sfxEnabled;
          if (isFullyMuted) {
            if (myGen === audioBuildGen) {
              lastAudioBuffer = null;
              lastVoiceWindow = null;
              livePlayer.setBuffer(null, playTimeSec);
              drawAudioWaveform(waveCanvas, null, true);
              if (voiceSpanBar) voiceSpanBar.style.display = 'none';
              updateSpeakerUi();
            }
            return;
          }
          try {
            const mix = await global.GreeterVideoAudio.buildStoryAudioMix({
              durationSec: renderState.storyboard.totalDurationSec,
              story: activeStory,
              sfxCues: renderState.storyboard.sfxCues,
              muted: false
            });
            if (myGen !== audioBuildGen || !livePlayer) return;
            lastAudioBuffer = mix?.audioBuffer || null;
            lastVoiceWindow = mix?.voiceWindow || null;
            redrawWave();
            if (voiceSpanBar && renderState) {
              if (lastVoiceWindow && renderState.storyboard.totalDurationSec > 0) {
                const d = renderState.storyboard.totalDurationSec;
                voiceSpanBar.style.display = 'block';
                voiceSpanBar.style.left = `${((lastVoiceWindow.startSec / d) * 100).toFixed(2)}%`;
                voiceSpanBar.style.width = `${((lastVoiceWindow.durationSec / d) * 100).toFixed(2)}%`;
              } else {
                voiceSpanBar.style.display = 'none';
              }
            }
            livePlayer.setMuted(!previewSoundOn);
            livePlayer.setPlaybackRate(playbackRate);
            livePlayer.setLoop(loopPlayback);
            livePlayer.setBuffer(lastAudioBuffer, playTimeSec);
            if (isPlaying && !isAuditioning && resultVideo.style.display !== 'block') {
              await livePlayer.play(playTimeSec);
            }
            updateSpeakerUi();
          } catch (_) { }
        };
        if (liveAudioTimer) {
          clearTimeout(liveAudioTimer);
          liveAudioTimer = null;
        }
        if (immediate) await runMix();
        else liveAudioTimer = setTimeout(runMix, 110);
      };

      document.addEventListener('pointerdown', (e) => {
        if (e?.target?.closest && e.target.closest('#gvsPreviewAudioBtn')) return;
        if (livePlayer && previewSoundOn && isPlaying && !isAuditioning && resultVideo.style.display !== 'block' && !livePlayer.isPlayingAudio()) {
          livePlayer.play(playTimeSec).then(updateSpeakerUi).catch(() => { });
        }
      }, { passive: true });

      const renderSingleFrame = (tSec) => {
        if (!renderState) return;
        previewCtx.save();
        previewCtx.scale(0.5, 0.5);
        global.GreeterVideoRenderer.renderFrame(previewCtx, tSec, renderState);
        previewCtx.restore();
      };

      const updateTransportUi = () => {
        if (!renderState) return;
        const dur = renderState.storyboard.totalDurationSec || 20;
        timecodeLabel.textContent = `${formatTimeDecimal(playTimeSec)} / ${formatTimeDecimal(dur)}`;
        const iconEl = playPauseBtn.querySelector('i');
        if (iconEl) iconEl.className = isPlaying ? 'fas fa-pause' : 'fas fa-play';

        const frac = Math.min(1, Math.max(0, playTimeSec / Math.max(0.1, dur)));
        if (playheadNeedle) {
          playheadNeedle.style.left = `calc(12px + (100% - 24px) * ${frac.toFixed(5)})`;
          playheadNeedle.dataset.pct = (frac * 100).toFixed(2);
        }

        const activeSc = renderState.storyboard.scenes.find(s => playTimeSec >= s.startSec && playTimeSec <= s.endSec);
        if (activeSc && activeSceneLabel) {
          const meta = SCENE_META[activeSc.type] || { icon: '🎬', label: activeSc.type };
          activeSceneLabel.textContent = `${meta.icon} ${meta.label} · Edit`;
          editActiveSceneBtn.dataset.jumpKey = meta.key;
          editActiveSceneBtn.dataset.jumpTab = meta.tab;
        }
        timelineTrack.querySelectorAll('.nle-clip').forEach((btn, idx) => {
          btn.classList.toggle('active', Boolean(activeSc && activeSc.index === idx));
        });
        syncSafeZoneRect();
        if (timelineScroll && timelineZoom !== 'fit' && isPlaying) {
          scrollPlayheadIntoView();
        }
      };

      const scrollPlayheadIntoView = () => {
        if (!timelineScroll || timelineZoom === 'fit' || !renderState) return;
        const dur = renderState.storyboard.totalDurationSec || 20;
        const frac = Math.min(1, Math.max(0, playTimeSec / Math.max(0.1, dur)));
        const totalW = timelineScrubArea.scrollWidth || 1;
        const needlePx = 12 + (totalW - 24) * frac;
        const viewL = timelineScroll.scrollLeft;
        const viewR = viewL + timelineScroll.clientWidth;
        if (needlePx < viewL + 32 || needlePx > viewR - 48) {
          timelineScroll.scrollLeft = Math.max(0, needlePx - timelineScroll.clientWidth * 0.35);
        }
      };

      const flashStageHud = (playing, iconClass = null) => {
        if (!stageHud) return;
        const icon = stageHud.querySelector('i');
        if (icon) icon.className = iconClass || (playing ? 'fas fa-play' : 'fas fa-pause');
        stageHud.classList.remove('pop');
        void stageHud.offsetWidth;
        stageHud.classList.add('pop');
      };

      const seekToPlay = (tSec, ensurePlaying = false) => {
        if (!renderState) return;
        const dur = renderState.storyboard.totalDurationSec || 20;
        playTimeSec = Math.max(0, Math.min(dur, tSec));
        lastFrameTick = performance.now();
        if (ensurePlaying && !isPlaying) {
          isPlaying = true;
          stopAudioPreviewSafe();
          isAuditioning = false;
        }
        renderSingleFrame(playTimeSec);
        if (livePlayer) {
          livePlayer.seek(playTimeSec);
          if (isPlaying && previewSoundOn && !isAuditioning) {
            livePlayer.play(playTimeSec).then(updateSpeakerUi);
          }
        }
        updateTransportUi();
        scrollPlayheadIntoView();
      };

      if (openEffectsBtn) {
        openEffectsBtn.onclick = () => {
          setDrawerCollapsed(false);
          currentTab = 'effects';
          renderActiveTab();
        };
      }

      const openEditorForScene = (sceneKey, preferredTab = 'scenes') => {
        setDrawerCollapsed(false);
        currentTab = preferredTab || 'scenes';
        if (sceneKey && sceneKey !== 'photos') expandedSceneKey = sceneKey;
        renderActiveTab();
      };

      editActiveSceneBtn.onclick = () => {
        const key = editActiveSceneBtn.dataset.jumpKey || 'intro';
        const tab = editActiveSceneBtn.dataset.jumpTab || 'scenes';
        openEditorForScene(key, tab);
      };

      const applyTimelineZoomWidth = () => {
        if (!renderState) return;
        const count = renderState.storyboard.scenes.length;
        const isZoomed = timelineZoom !== 'fit';
        timelineScrubArea.classList.toggle('zoomed', isZoomed);
        if (timelineZoom === 'wide') {
          timelineScrubArea.style.width = `${Math.max(180, count * 14)}%`;
        } else if (timelineZoom === '1.5x') {
          timelineScrubArea.style.width = '150%';
        } else {
          timelineScrubArea.style.width = '100%';
        }
      };

      const redrawWave = () => {
        if (!waveCanvas) return;
        const dur = Math.max(1, renderState?.storyboard?.totalDurationSec || 20);
        const au = videoConfig.audio || {};
        const delay = Math.max(0, Math.min(dur * 0.6, Number(au.musicDelaySec) || 0));
        const activeSpan = Math.max(0.5, dur - delay);
        drawAudioWaveform(
          waveCanvas,
          lastAudioBuffer,
          au.trackMode === 'mute',
          au.musicStartOffsetSec || 0,
          {
            fadeInFrac: Math.max(0, Math.min(6, Number(au.fadeInSec ?? 1.1))) / activeSpan,
            fadeOutFrac: Math.max(0, Math.min(6, Number(au.fadeOutSec ?? 2.0))) / activeSpan
          }
        );
      };
      themeRedrawHook = redrawWave;

      const syncMusicEnvelopeUi = () => {
        if (!renderState) return;
        const dur = Math.max(1, renderState.storyboard.totalDurationSec);
        const au = videoConfig.audio || {};
        const delay = Math.max(0, Math.min(dur * 0.6, Number(au.musicDelaySec) || 0));
        const activeSpan = Math.max(0.5, dur - delay);
        const fadeIn = Math.max(0, Math.min(6, Number(au.fadeInSec ?? 1.1)));
        const fadeOut = Math.max(0, Math.min(6, Number(au.fadeOutSec ?? 2.0)));
        const inPct = Math.min(48, (fadeIn / activeSpan) * 100);
        const outPct = Math.min(48, (fadeOut / activeSpan) * 100);
        const slipOff = Number(au.musicStartOffsetSec) || 0;
        const isMuted = au.trackMode === 'mute';

        if (audioClipBar) {
          audioClipBar.style.left = `${((delay / dur) * 100).toFixed(3)}%`;
          audioClipBar.style.right = '0%';
          audioClipBar.classList.toggle('is-muted', isMuted);
        }
        if (fadeInShade) fadeInShade.style.width = `${inPct.toFixed(2)}%`;
        if (fadeInHandle) fadeInHandle.style.left = `${inPct.toFixed(2)}%`;
        if (fadeOutShade) fadeOutShade.style.width = `${outPct.toFixed(2)}%`;
        if (fadeOutHandle) fadeOutHandle.style.left = `${(100 - outPct).toFixed(2)}%`;
        redrawWave();
        if (musicOffsetBadge) {
          const parts = [];
          if (delay > 0.08) parts.push(`Start +${delay.toFixed(1)}s`);
          if (slipOff > 0.08) parts.push(`Slip +${slipOff.toFixed(1)}s`);
          if (parts.length) {
            musicOffsetBadge.textContent = parts.join(' · ');
            musicOffsetBadge.style.display = 'inline-block';
          } else {
            musicOffsetBadge.style.display = 'none';
          }
        }
        if (trackMusicMuteBtn) {
          trackMusicMuteBtn.classList.toggle('muted-on', isMuted);
          trackMusicMuteBtn.textContent = isMuted ? '🔇' : '🔊';
        }
        if (trackSfxMuteBtn) {
          const sfxOff = au.sfxEnabled === false;
          trackSfxMuteBtn.classList.toggle('muted-on', sfxOff);
          trackSfxMuteBtn.textContent = sfxOff ? '🔇' : '🔊';
        }
        if (sfxMarkersEl) sfxMarkersEl.classList.toggle('is-muted', au.sfxEnabled === false);
      };

      const closeSfxPopover = () => {
        if (sfxPopoverEl) sfxPopoverEl.style.display = 'none';
      };

      document.addEventListener('pointerdown', (e) => {
        if (sfxPopoverEl && sfxPopoverEl.style.display !== 'none') {
          if (!e.target.closest('#gvsSfxPopover') && !e.target.closest('.nle-sfx-chip') && !e.target.closest('#gvsAddSfxBtn')) {
            closeSfxPopover();
          }
        }
      });

      const openSfxPopoverAt = (anchorX, anchorY, cueOrNull = null, insertTimeSec = playTimeSec) => {
        if (!sfxPopoverEl) return;
        const dur = renderState?.storyboard?.totalDurationSec || 30;
        const safeT = Math.max(0.05, Math.min(dur - 0.15, insertTimeSec));
        if (cueOrNull) {
          const cue = cueOrNull;
          sfxPopoverEl.innerHTML = `
            <div class="nle-sfx-pop-head">
              <span>🔊 ${escapeHtml(cue.label || 'Sound Cue')}</span>
              <span style="font-variant-numeric:tabular-nums;color:var(--nle-muted);">${cue.timeSec.toFixed(1)}s</span>
            </div>
            <div style="font-size:0.65rem;color:var(--nle-muted);">Change sound or drag diamond on timeline</div>
            <div class="nle-sfx-pop-presets">
              ${SFX_QUICK_PRESETS.slice(0, 6).map(p => `<button type="button" class="nle-pill ${cue.url === p.url ? 'active' : ''}" data-sfx-swap="${escapeHtml(p.url)}" data-sfx-lbl="${escapeHtml(p.label)}">${escapeHtml(p.label)}</button>`).join('')}
            </div>
            <div class="nle-sfx-pop-actions">
              <button type="button" class="nle-mini-act-btn" id="gvsPopAuditionBtn">▶ Listen</button>
              <button type="button" class="nle-pill" id="gvsPopDeleteSfxBtn" style="color:#f87171;">🗑 Remove</button>
            </div>
          `;
          sfxPopoverEl.querySelector('#gvsPopAuditionBtn').onclick = () => {
            global.GreeterVideoAudio?.previewSingleSfxCue?.({ url: cue.url, gain: cue.gain || 0.3 });
          };
          sfxPopoverEl.querySelectorAll('[data-sfx-swap]').forEach(btn => {
            btn.onclick = () => {
              const nextUrl = btn.dataset.sfxSwap;
              const nextLbl = btn.dataset.sfxLbl.replace(/^[^\w]+/, '').trim();
              if (cue.isCustom) {
                const found = (videoConfig.audio.customSfxCues || []).find(c => c.id === cue.cueId);
                if (found) { found.url = nextUrl; found.label = nextLbl; }
              } else {
                videoConfig.audio.sfxOverrides = videoConfig.audio.sfxOverrides || {};
                const prev = videoConfig.audio.sfxOverrides[cue.cueId] || {};
                videoConfig.audio.sfxOverrides[cue.cueId] = { ...prev, url: nextUrl, label: nextLbl };
              }
              global.GreeterVideoAudio?.previewSingleSfxCue?.({ url: nextUrl, gain: 0.3 });
              closeSfxPopover();
              refreshStudioState({ rebuildTl: true });
            };
          });
          sfxPopoverEl.querySelector('#gvsPopDeleteSfxBtn').onclick = () => {
            if (cue.isCustom) {
              videoConfig.audio.customSfxCues = (videoConfig.audio.customSfxCues || []).filter(c => c.id !== cue.cueId);
            } else {
              videoConfig.audio.sfxOverrides = videoConfig.audio.sfxOverrides || {};
              const prev = videoConfig.audio.sfxOverrides[cue.cueId] || {};
              videoConfig.audio.sfxOverrides[cue.cueId] = { ...prev, muted: true };
            }
            closeSfxPopover();
            refreshStudioState({ rebuildTl: true });
          };
        } else {
          sfxPopoverEl.innerHTML = `
            <div class="nle-sfx-pop-head">
              <span>✨ Add Sound Effect</span>
              <span style="font-variant-numeric:tabular-nums;color:var(--nle-muted);">@ ${safeT.toFixed(1)}s</span>
            </div>
            <div class="nle-sfx-pop-presets">
              ${SFX_QUICK_PRESETS.map(p => `<button type="button" class="nle-pill" data-add-preset="${escapeHtml(p.url)}" data-add-lbl="${escapeHtml(p.label)}" data-add-gain="${p.gain}">${escapeHtml(p.label)}</button>`).join('')}
            </div>
          `;
          sfxPopoverEl.querySelectorAll('[data-add-preset]').forEach(btn => {
            btn.onclick = () => {
              videoConfig.audio.sfxEnabled = true;
              videoConfig.audio.customSfxCues = videoConfig.audio.customSfxCues || [];
              const cleanLbl = btn.dataset.addLbl.replace(/^[^\w]+/, '').trim();
              videoConfig.audio.customSfxCues.push({
                id: `csfx_${Date.now()}_${Math.floor(Math.random() * 999)}`,
                timeSec: Number(safeT.toFixed(2)),
                url: btn.dataset.addPreset,
                label: cleanLbl,
                gain: Number(btn.dataset.addGain) || 0.26
              });
              global.GreeterVideoAudio?.previewSingleSfxCue?.({ url: btn.dataset.addPreset, gain: 0.3 });
              closeSfxPopover();
              refreshStudioState({ rebuildTl: true });
            };
          });
        }
        const leftClamp = Math.max(125, Math.min(window.innerWidth - 135, anchorX));
        const topClamp = Math.max(160, anchorY - 12);
        sfxPopoverEl.style.left = `${leftClamp}px`;
        sfxPopoverEl.style.top = `${topClamp}px`;
        sfxPopoverEl.style.display = 'flex';
      };

      if (snapBtn) {
        snapBtn.onclick = () => {
          snapEnabled = !snapEnabled;
          snapBtn.classList.toggle('active', snapEnabled);
        };
      }
      if (trackMusicMuteBtn) {
        trackMusicMuteBtn.onclick = () => {
          const isMuted = videoConfig.audio.trackMode === 'mute';
          if (isMuted) {
            videoConfig.audio.trackMode = lastNonMuteTrack || 'auto';
            previewSoundOn = true;
          } else {
            lastNonMuteTrack = videoConfig.audio.trackMode || 'auto';
            videoConfig.audio.trackMode = 'mute';
          }
          refreshStudioState({ rebuildTl: true });
          if (currentTab === 'audio') renderActiveTab();
        };
      }
      if (trackSfxMuteBtn) {
        trackSfxMuteBtn.onclick = () => {
          videoConfig.audio.sfxEnabled = videoConfig.audio.sfxEnabled === false;
          refreshStudioState({ rebuildTl: true });
          if (currentTab === 'audio') renderActiveTab();
        };
      }
      if (addSfxBtn) {
        addSfxBtn.onclick = (e) => {
          const r = addSfxBtn.getBoundingClientRect();
          openSfxPopoverAt(r.left + 90, r.top - 4, null, playTimeSec);
        };
      }

      const rebuildTimeline = () => {
        if (!renderState) return;
        const { scenes, totalDurationSec, sfxCues } = renderState.storyboard;
        const dur = Math.max(1, totalDurationSec);
        applyTimelineZoomWidth();
        sceneCountLabel.textContent = `${scenes.length} clips · ${Math.round(dur)}s`;

        // Build precision time ruler ticks (0:00, 0:05, ...) + top sub-ticks
        const fmtRulerTime = (sec) => {
          const s = Math.max(0, Math.round(sec));
          const m = Math.floor(s / 60);
          return `${m}:${String(s % 60).padStart(2, '0')}`;
        };
        const zoomFactor = timelineZoom === 'wide' ? 2.2 : (timelineZoom === '1.5x' ? 1.5 : 1);
        const step = (dur / zoomFactor) <= 22 ? 2 : 5;
        let rulerHtml = '';
        for (let t = 0; t <= dur; t += step) {
          const leftPct = Math.min(99.5, (t / dur) * 100).toFixed(3);
          rulerHtml += `<span class="nle-ruler-tick" style="left:${leftPct}%;">${fmtRulerTime(t)}</span>`;
        }
        if (dur <= 90) {
          const subStep = dur <= 35 ? 1 : 2;
          for (let st = subStep; st < dur; st += subStep) {
            if (st % step === 0) continue;
            const sPct = ((st / dur) * 100).toFixed(3);
            rulerHtml += `<span class="nle-ruler-subtick" style="left:${sPct}%;"></span>`;
          }
        }
        timeRuler.innerHTML = rulerHtml;

        // Position every clip strictly by exact timeline interval [visStart, visEnd]
        let photoNum = 0;
        let singlePhotoIdx = 0;
        const clipsHtml = scenes.map((sc, idx) => {
          const meta = SCENE_META[sc.type] || { icon: '🎬', label: sc.type, key: 'intro', color: '#7c5cff', tab: 'scenes' };
          let name = meta.label;
          let thumbUrl = '';
          let photoArrIdx = -1;
          if (meta.key === 'photos') {
            photoNum++;
            const seqFromKey = (typeof sc.orderKey === 'string' && sc.orderKey.startsWith('photo_'))
              ? (Number(sc.orderKey.slice(6)) + 1)
              : photoNum;
            name = sc.type === 'photoCollage' ? `Collage ${seqFromKey}` : `Photo ${seqFromKey}`;
            thumbUrl = sc.photo?.url || (sc.items && sc.items[0]?.url) || '';
            if (sc.photo && sc.type !== 'photoCollage') {
              photoArrIdx = Number.isFinite(Number(sc.index)) ? Number(sc.index) : singlePhotoIdx++;
            }
          }
          const isPinned = idx === 0 || idx === scenes.length - 1;
          const visStart = idx === 0 ? 0 : Math.min(sc.endSec, (sc.startSec + scenes[idx - 1].endSec) / 2);
          const visEnd = idx === scenes.length - 1 ? dur : Math.max(visStart + 0.25, (sc.endSec + scenes[idx + 1].startSec) / 2);
          const widthFrac = (visEnd - visStart) / dur;
          const trackPx = Math.max(600, timelineScrubArea.clientWidth || 1000);
          const isCompact = (widthFrac * trackPx) < 58;
          const leftPct = ((visStart / dur) * 100).toFixed(4);
          const widthPct = (widthFrac * 100).toFixed(4);
          const thumbHtml = thumbUrl
            ? `<img class="nle-clip-thumb" src="${escapeHtml(thumbUrl)}" alt="">`
            : `<span style="font-size:0.80rem;flex-shrink:0;">${meta.icon}</span>`;
          const gripHtml = isPinned ? '' : `<span class="nle-clip-grip" title="Hold & drag to move">⋮⋮</span>`;
          const customDot = sc.isCustomDuration ? ' •' : '';

          return `
            <div role="button" tabindex="0" class="nle-clip ${isCompact ? 'is-compact' : ''}" data-clip-idx="${idx}" data-clip-id="${escapeHtml(sc.clipId || sc.type)}" data-scene-key="${escapeHtml(meta.key)}" data-order-key="${escapeHtml(sc.orderKey || sc.sceneKey || meta.key)}" data-scene-tab="${escapeHtml(meta.tab)}" data-vis-start="${visStart.toFixed(3)}" data-vis-end="${visEnd.toFixed(3)}" data-left-pct="${leftPct}" data-width-pct="${widthPct}" data-thumb-url="${escapeHtml(thumbUrl)}" data-pinned="${isPinned ? '1' : '0'}" ${photoArrIdx >= 0 ? `data-photo-idx="${photoArrIdx}"` : ''} style="left:calc(${leftPct}% + 1px); width:calc(${widthPct}% - 2px); --clip-col:${meta.color};" title="${escapeHtml(name)} (${sc.durationSec.toFixed(1)}s) · ${isPinned ? 'Fixed' : 'Hold & drag to move · '}Drag right edge to trim">
              ${gripHtml}
              ${thumbHtml}
              <div class="nle-clip-meta">
                <span class="nle-clip-name">${escapeHtml(name)}</span>
                <span class="nle-clip-dur">${sc.durationSec.toFixed(1)}s${customDot}</span>
              </div>
              <span class="nle-clip-trim-r" data-trim-clip="${escapeHtml(sc.clipId || sc.type)}" title="Drag to adjust clip duration"></span>
            </div>
          `;
        }).join('');
        timelineTrack.innerHTML = `${clipsHtml}<div class="nle-clip-placeholder" id="gvsClipPlaceholder" style="display:none;"></div><div class="nle-clip-drop-line" id="gvsClipDropLine"><span class="nle-drop-time-badge" id="gvsDropTimeBadge">0.00</span></div>`;

        if (justLandedPhotoIdx >= 0 || justLandedOrderKey) {
          const selector = justLandedPhotoIdx >= 0
            ? `.nle-clip[data-photo-idx="${justLandedPhotoIdx}"]`
            : `.nle-clip[data-order-key="${justLandedOrderKey}"]`;
          const landedEls = timelineTrack.querySelectorAll(selector);
          justLandedPhotoIdx = -1;
          justLandedOrderKey = '';
          landedEls.forEach(el => {
            el.classList.add('just-landed');
            setTimeout(() => el.classList.remove('just-landed'), 420);
          });
        }

        // Audio label, fade curves & A2 Interactive SFX Cues
        const tMode = videoConfig.audio?.trackMode || 'auto';
        const trackName = tMode === 'custom'
          ? (videoConfig.audio.customMusicName || 'Custom Track')
          : (TRACK_MODE_LABELS[tMode] || tMode.replace('synth-', ''));
        audioLaneLabel.textContent = `🎵 ${trackName} · ${Math.round((videoConfig.audio?.musicVolume ?? 0.7) * 100)}%`;

        if (voiceSpanBar) {
          if (lastVoiceWindow && dur > 0) {
            voiceSpanBar.style.display = 'block';
            voiceSpanBar.style.left = `${((lastVoiceWindow.startSec / dur) * 100).toFixed(2)}%`;
            voiceSpanBar.style.width = `${((lastVoiceWindow.durationSec / dur) * 100).toFixed(2)}%`;
          } else {
            voiceSpanBar.style.display = 'none';
          }
        }
        syncMusicEnvelopeUi();

        sfxMarkersEl.innerHTML = (sfxCues || []).map((c, idx) => {
          const leftPct = Math.min(99.2, Math.max(0.8, (c.timeSec / dur) * 100)).toFixed(2);
          return `
            <div class="nle-sfx-chip ${c.isCustom ? 'is-custom' : ''}" data-sfx-cue-idx="${idx}" data-sfx-id="${escapeHtml(c.cueId || '')}" data-sfx-time="${c.timeSec.toFixed(2)}" style="left:${leftPct}%;" title="${escapeHtml(c.label || 'Sound cue')} · ${c.timeSec.toFixed(1)}s · Drag to re-time · Click to audition">
              <span class="nle-sfx-dot"></span>
              <span class="nle-sfx-mini-txt">${escapeHtml(c.label || 'SFX')}</span>
            </div>
          `;
        }).join('');
      };

      // Unified Pro NLE Timeline Controller: Hold & Move Clips, Trim Edges, Music Offset & Fades, SFX Drag & Add, Playhead Scrub
      let isDraggingTimeline = false;
      let dragStarted = false;
      let downX = 0;
      let downY = 0;
      let downAt = 0;
      let pendingClipEl = null;
      let suppressClipClickUntil = 0;
      let trimDragState = null;
      let clipMoveHoldTimer = null;
      let clipMoveState = null;
      let dropSettleTimer = null;
      let dropSettleCleanup = null;
      let justLandedOrderKey = '';
      let justLandedPhotoIdx = -1;
      let audioDragState = null;
      let sfxDragState = null;

      const timeFromPointer = (clientX) => {
        if (!renderState) return 0;
        const rect = timelineScrubArea.getBoundingClientRect();
        const padLeft = 12;
        const usableW = Math.max(1, rect.width - 24);
        const frac = Math.min(1, Math.max(0, (clientX - rect.left - padLeft) / usableW));
        return frac * (renderState.storyboard.totalDurationSec || 20);
      };

      const applyMagneticSnap = (tVal) => {
        if (!snapEnabled || !renderState) return tVal;
        const dur = renderState.storyboard.totalDurationSec || 20;
        const tol = Math.max(0.18, dur * 0.012);
        const targets = [0, dur, playTimeSec];
        renderState.storyboard.scenes.forEach(s => { targets.push(s.startSec, s.endSec); });
        let best = tVal;
        let bestDist = tol;
        for (const tg of targets) {
          const d = Math.abs(tVal - tg);
          if (d < bestDist) {
            bestDist = d;
            best = tg;
          }
        }
        return best;
      };

      const showHoverTip = (clientX, clientY, text) => {
        if (!hoverTipEl) return;
        hoverTipEl.textContent = text;
        hoverTipEl.style.left = `${clientX}px`;
        hoverTipEl.style.top = `${Math.max(18, clientY - 12)}px`;
        hoverTipEl.style.display = 'block';
      };
      const hideHoverTip = () => {
        if (hoverTipEl) hoverTipEl.style.display = 'none';
      };

      const flushPendingDropSettle = () => {
        if (dropSettleTimer) {
          clearTimeout(dropSettleTimer);
          dropSettleTimer = null;
        }
        if (typeof dropSettleCleanup === 'function') {
          const fn = dropSettleCleanup;
          dropSettleCleanup = null;
          fn();
        }
      };

      const commitClipReorder = (fromIdx, insertBeforeIdx) => {
        if (!renderState) return;
        const scenes = renderState.storyboard.scenes;
        const fromSc = scenes[fromIdx];
        if (!fromSc || fromSc.sceneKey === 'intro' || fromSc.sceneKey === 'outro') return;
        const safeTargetIdx = Math.max(1, Math.min(scenes.length - 1, insertBeforeIdx));
        if (safeTargetIdx === fromIdx || safeTargetIdx === fromIdx + 1) return;

        // Every movable clip (including each individual photo) has its own independent orderKey
        const middleOrderKeys = scenes.slice(1, scenes.length - 1).map(s => s.orderKey || s.sceneKey);
        const movingKey = middleOrderKeys[fromIdx - 1];
        if (!movingKey) return;

        const nextVisibleOrder = [...middleOrderKeys];
        const [movedItem] = nextVisibleOrder.splice(fromIdx - 1, 1);
        const destOffset = safeTargetIdx - 1;
        const adjDest = safeTargetIdx > fromIdx ? destOffset - 1 : destOffset;
        nextVisibleOrder.splice(Math.max(0, Math.min(nextVisibleOrder.length, adjDest)), 0, movedItem);

        // Preserve any inactive/off scene keys + keep generic 'photos' fallback after last photo slot
        const prevFull = Array.isArray(videoConfig.sceneOrder) && videoConfig.sceneOrder.length
          ? [...videoConfig.sceneOrder]
          : [...DEFAULT_SCENE_ORDER];
        const hiddenKeys = prevFull.filter(k => k !== 'photos' && !k.startsWith('photo_') && !nextVisibleOrder.includes(k));
        DEFAULT_SCENE_ORDER.forEach(k => {
          if (k !== 'photos' && !nextVisibleOrder.includes(k) && !hiddenKeys.includes(k)) {
            hiddenKeys.push(k);
          }
        });

        const fullOrder = [...nextVisibleOrder];
        let lastPhotoPos = -1;
        fullOrder.forEach((k, i) => { if (k.startsWith('photo_')) lastPhotoPos = i; });
        if (lastPhotoPos >= 0) fullOrder.splice(lastPhotoPos + 1, 0, 'photos');
        else fullOrder.push('photos');

        hiddenKeys.forEach((hk) => {
          const prevPos = prevFull.indexOf(hk);
          if (prevPos > 0) {
            const anchor = prevFull[prevPos - 1];
            const anchorIdx = fullOrder.indexOf(anchor);
            if (anchorIdx >= 0) {
              fullOrder.splice(anchorIdx + 1, 0, hk);
              return;
            }
          }
          fullOrder.push(hk);
        });

        if (JSON.stringify(fullOrder) === JSON.stringify(videoConfig.sceneOrder || [])) return;
        recordHistoryBeforeMutation();
        videoConfig.sceneOrder = fullOrder;
        justLandedPhotoIdx = -1;
        justLandedOrderKey = movingKey;
        refreshStudioState({ rebuildTl: true });
        if (currentTab === 'scenes' || currentTab === 'media') renderActiveTab();
      };

      const applyClipReflowSlot = (slotIdx) => {
        const st = clipMoveState;
        if (!st) return;
        st.slot = slotIdx;
        const { otherUnits, dragUnit, zoneStartPct, zoneStartSec, origUnitIdx, fromIdx, isPhotoSlide } = st;
        let cursorPct = zoneStartPct;
        let cursorSec = zoneStartSec;
        let phLeftPct = zoneStartPct;
        let edgeTimeSec = zoneStartSec;

        for (let s = 0; s <= otherUnits.length; s++) {
          if (s === slotIdx) {
            phLeftPct = cursorPct;
            edgeTimeSec = cursorSec;
            cursorPct += dragUnit.widthPct;
            cursorSec += dragUnit.durSec;
          }
          if (s < otherUnits.length) {
            const unit = otherUnits[s];
            unit.clips.forEach((el) => {
              el.style.left = `calc(${cursorPct.toFixed(4)}% + 1px)`;
              cursorPct += Number(el.dataset.widthPct) || 0;
            });
            cursorSec += unit.durSec;
          }
        }

        if (slotIdx < origUnitIdx) {
          st.insertIdx = otherUnits[slotIdx].sceneIdx;
        } else if (slotIdx > origUnitIdx) {
          const prevUnit = otherUnits[slotIdx - 1];
          st.insertIdx = (prevUnit.endSceneIdx ?? prevUnit.sceneIdx) + 1;
        } else {
          st.insertIdx = fromIdx;
        }

        const phEl = qs('#gvsClipPlaceholder');
        if (phEl) {
          phEl.style.display = 'block';
          phEl.style.left = `calc(${phLeftPct.toFixed(4)}% + 1px)`;
          phEl.style.width = `calc(${Math.max(1.2, dragUnit.widthPct).toFixed(4)}% - 2px)`;
        }
        const dropLine = qs('#gvsClipDropLine');
        const badge = qs('#gvsDropTimeBadge');
        if (dropLine) {
          dropLine.style.opacity = '1';
          dropLine.style.display = 'block';
          dropLine.style.left = `${phLeftPct.toFixed(4)}%`;
        }
        if (badge) {
          badge.textContent = edgeTimeSec.toFixed(2);
        }

        const targetLabel = slotIdx < otherUnits.length ? otherUnits[slotIdx].label : (isPhotoSlide ? 'End of Photos' : 'Outro');
        if (slotIdx === origUnitIdx) {
          st.statusText = `✋ Holding "${st.label}" · Drag to reorder`;
        } else {
          st.statusText = `⇄ Drop "${st.label}" at ${edgeTimeSec.toFixed(2)}s (before "${targetLabel}")`;
        }
      };

      const activateClipMoveDrag = (clipEl, clientX, pointerId, clientY = null) => {
        if (!clipEl || !renderState) return;
        flushPendingDropSettle();
        const idx = Number(clipEl.dataset.clipIdx);
        const scenes = renderState.storyboard.scenes;
        const sc = scenes[idx];
        if (!sc || clipEl.dataset.pinned === '1') return;

        isDraggingTimeline = false;
        dragStarted = false;
        pendingClipEl = null;

        const clipRect = clipEl.getBoundingClientRect();
        // Treat every single timeline clip (including each individual photo) as an independent movable unit
        const movableEls = Array.from(timelineTrack.querySelectorAll('.nle-clip[data-pinned="0"]'));
        const zoneStartPct = Number(movableEls[0]?.dataset.leftPct || 0);
        const zoneStartSec = Number(movableEls[0]?.dataset.visStart || 0);
        const isPhotoSlide = false;
        const units = movableEls.map((el) => ({
          orderKey: el.dataset.orderKey || el.dataset.clipId || el.dataset.sceneKey,
          sceneIdx: Number(el.dataset.clipIdx),
          endSceneIdx: Number(el.dataset.clipIdx),
          clips: [el],
          widthPct: Number(el.dataset.widthPct) || 0,
          durSec: Math.max(0.2, (Number(el.dataset.visEnd) || 0) - (Number(el.dataset.visStart) || 0)),
          label: el.querySelector('.nle-clip-name')?.textContent || 'Clip'
        }));

        const origUnitIdx = units.findIndex(u => u.clips.includes(clipEl));
        if (origUnitIdx < 0) return;
        const dragUnit = units[origUnitIdx];
        const otherUnits = units.filter((_, i) => i !== origUnitIdx);

        // Build lifted floating ghost card on document.body (never clipped by scroll viewport!)
        const label = clipEl.querySelector('.nle-clip-name')?.textContent || sc.type;
        const durTxt = clipEl.querySelector('.nle-clip-dur')?.textContent || `${sc.durationSec.toFixed(1)}s`;
        const thumbUrl = clipEl.dataset.thumbUrl || '';
        const iconEl = clipEl.querySelector(':scope > span:not(.nle-clip-grip):not(.nle-clip-trim-r)');
        const iconTxt = iconEl ? iconEl.textContent : '';
        const ghostW = Math.max(Math.round(clipRect.width), 88);
        const grabOffsetX = Math.max(14, Math.min(ghostW - 14, clientX - clipRect.left));
        const baseY = clientY ?? (clipRect.top + clipRect.height / 2);

        const ghost = document.createElement('div');
        ghost.className = 'nle-drag-ghost';
        ghost.id = 'gvsDragGhost';
        ghost.style.setProperty('--clip-col', clipEl.style.getPropertyValue('--clip-col') || '#eab308');
        ghost.style.left = `${Math.round(clientX - grabOffsetX)}px`;
        ghost.style.top = `${Math.round(clipRect.top)}px`;
        ghost.style.width = `${ghostW}px`;
        ghost.style.height = `${Math.round(clipRect.height)}px`;
        const stripHtml = thumbUrl
          ? `<div class="nle-drag-ghost-strip">${new Array(4).fill(`<img src="${escapeHtml(thumbUrl)}" alt="">`).join('')}</div>`
          : '';
        ghost.innerHTML = `
          ${stripHtml}
          <span style="position:relative;z-index:2;font-size:0.86rem;flex-shrink:0;">${thumbUrl ? '🖼️' : escapeHtml(iconTxt)}</span>
          <div class="nle-clip-meta" style="position:relative;z-index:2;">
            <span class="nle-clip-name" style="text-shadow:0 1px 3px rgba(0,0,0,0.45);">${escapeHtml(label)}</span>
            <span class="nle-clip-dur">${escapeHtml(durTxt)}</span>
          </div>
        `;
        document.body.appendChild(ghost);

        timelineTrack.classList.add('is-reflowing');
        dragUnit.clips.forEach(el => el.classList.add('is-lifted-source'));

        clipMoveState = {
          clipEl,
          fromIdx: idx,
          orderKey: dragUnit.orderKey,
          sceneKey: sc.sceneKey,
          isPhotoSlide,
          label,
          units,
          dragUnit,
          otherUnits,
          origUnitIdx,
          slot: origUnitIdx,
          zoneStartPct,
          zoneStartSec,
          insertIdx: idx,
          startX: clientX,
          startY: baseY,
          baseTop: clipRect.top,
          grabOffsetX,
          ghostEl: ghost,
          moved: false,
          pointerId,
          statusText: ''
        };

        applyClipReflowSlot(origUnitIdx);
        showHoverTip(clientX, clipRect.top - 10, clipMoveState.statusText);
      };

      timelineScrubArea.addEventListener('pointerleave', () => {
        if (!isDraggingTimeline && !trimDragState && !clipMoveState && !audioDragState && !sfxDragState) {
          hideHoverTip();
        }
      });

      if (sfxLane) {
        sfxLane.addEventListener('dblclick', (e) => {
          if (e.target.closest('.nle-sfx-chip')) return;
          const tAdd = timeFromPointer(e.clientX);
          openSfxPopoverAt(e.clientX, e.clientY, null, tAdd);
        });
      }

      timelineScrubArea.addEventListener('pointerdown', (e) => {
        if (!renderState) return;
        if (clipMoveHoldTimer) { clearTimeout(clipMoveHoldTimer); clipMoveHoldTimer = null; }

        // 1. Right-edge Clip Trim Handle
        const trimHandle = e.target.closest('.nle-clip-trim-r');
        if (trimHandle) {
          e.stopPropagation();
          e.preventDefault();
          const clipBtn = trimHandle.closest('.nle-clip');
          const idx = Number(clipBtn?.dataset.clipIdx);
          const sc = renderState.storyboard.scenes[idx];
          if (!sc) return;
          recordHistoryBeforeMutation(`trim:${sc.clipId}`);
          trimDragState = {
            clipId: trimHandle.dataset.trimClip,
            label: clipBtn.querySelector('.nle-clip-name')?.textContent || 'Clip',
            startX: e.clientX,
            origDur: sc.durationSec,
            origTotal: renderState.storyboard.totalDurationSec,
            usableW: Math.max(120, timelineScrubArea.getBoundingClientRect().width - 24),
            pointerId: e.pointerId
          };
          try { timelineScrubArea.setPointerCapture(e.pointerId); } catch (_) { }
          return;
        }

        // 2. A2 SFX Cue Drag & Click-to-Audition/Edit
        const sfxChip = e.target.closest('.nle-sfx-chip');
        if (sfxChip) {
          e.stopPropagation();
          e.preventDefault();
          const cueIdx = Number(sfxChip.dataset.sfxCueIdx);
          const cue = renderState.storyboard.sfxCues[cueIdx];
          if (!cue) return;
          recordHistoryBeforeMutation(`sfx:${cue.cueId}`);
          sfxDragState = {
            cue,
            chipEl: sfxChip,
            startX: e.clientX,
            origTime: cue.timeSec,
            moved: false,
            rect: sfxChip.getBoundingClientRect()
          };
          try { timelineScrubArea.setPointerCapture(e.pointerId); } catch (_) { }
          return;
        }

        // 3. A1 Music Track Handles (Fade In, Fade Out, Start Delay, Waveform Slip)
        if (e.target.closest('#gvsFadeInHandle') || e.target.closest('#gvsFadeOutHandle') || e.target.closest('#gvsMusicDelayHandle') || e.target.closest('#gvsAudioClipBar')) {
          const mode = e.target.closest('#gvsFadeInHandle')
            ? 'fadeIn'
            : (e.target.closest('#gvsFadeOutHandle')
              ? 'fadeOut'
              : (e.target.closest('#gvsMusicDelayHandle') ? 'delay' : 'slip'));
          e.stopPropagation();
          const au = videoConfig.audio;
          recordHistoryBeforeMutation(`audio:${mode}`);
          audioDragState = {
            mode,
            startX: e.clientX,
            moved: false,
            origFadeIn: Number(au.fadeInSec ?? 1.1),
            origFadeOut: Number(au.fadeOutSec ?? 2.0),
            origDelay: Number(au.musicDelaySec) || 0,
            origOffset: Number(au.musicStartOffsetSec) || 0,
            dur: renderState.storyboard.totalDurationSec || 30,
            clipW: Math.max(120, audioClipBar ? audioClipBar.getBoundingClientRect().width : 600),
            laneW: Math.max(120, timelineScrubArea.getBoundingClientRect().width - 24)
          };
          if (audioClipBar) audioClipBar.classList.add('is-adjusting');
          if (mode !== 'slip') {
            try { timelineScrubArea.setPointerCapture(e.pointerId); } catch (_) { }
          }
          return;
        }

        // 4. V1 Clip Interaction: Click (<320ms & <8px) edits clip; Intentional Drag (>=8px, grip >=5px) or Long-Hold (>=320ms) lifts & moves clip
        const gripEl = e.target.closest('.nle-clip-grip');
        const hitClip = e.target.closest('.nle-clip');
        pendingClipEl = null;
        if (hitClip && hitClip.dataset.pinned !== '1') {
          const startX = e.clientX;
          const startY = e.clientY;
          const pId = e.pointerId;
          const holdDelay = 320;
          pendingClipEl = hitClip;
          pendingClipEl.dataset._pendingGrip = gripEl ? '1' : '0';
          clipMoveHoldTimer = setTimeout(() => {
            clipMoveHoldTimer = null;
            activateClipMoveDrag(hitClip, startX, pId, startY);
          }, holdDelay);
        }

        isDraggingTimeline = true;
        downX = e.clientX;
        downY = e.clientY;
        downAt = performance.now();
        dragStarted = !hitClip;
        if (dragStarted) {
          try { timelineScrubArea.setPointerCapture(e.pointerId); } catch (_) { }
          playTimeSec = timeFromPointer(e.clientX);
          lastFrameTick = performance.now();
          renderSingleFrame(playTimeSec);
          if (livePlayer) livePlayer.seek(playTimeSec);
          updateTransportUi();
        }
      });

      const handleTimelinePointerMove = (e) => {
        if (!renderState) return;
        const insideTimeline = e.target && timelineScrubArea.contains(e.target);

        // Promote to Move Clip when pointer drags past click jitter threshold (>=8px on clip body, >=5px on grip)
        if (clipMoveHoldTimer && pendingClipEl) {
          const dx = e.clientX - downX;
          const dy = e.clientY - downY;
          const dist = Math.hypot(dx, dy);
          const minDragDist = pendingClipEl.dataset._pendingGrip === '1' ? 5 : 8;
          if (dist >= minDragDist) {
            clearTimeout(clipMoveHoldTimer);
            clipMoveHoldTimer = null;
            const targetClip = pendingClipEl;
            pendingClipEl = null;
            activateClipMoveDrag(targetClip, e.clientX, e.pointerId, e.clientY);
          }
        }

        if (clipMoveState) {
          clipMoveState.moved = true;
          if (timelineScroll && timelineZoom !== 'fit') {
            const sr = timelineScroll.getBoundingClientRect();
            if (e.clientX < sr.left + 44) timelineScroll.scrollLeft -= 8;
            else if (e.clientX > sr.right - 44) timelineScroll.scrollLeft += 8;
          }

          const trackRect = timelineTrack.getBoundingClientRect();
          if (clipMoveState.ghostEl) {
            const ghostW = clipMoveState.ghostEl.offsetWidth || 90;
            const gLeft = Math.max(trackRect.left - ghostW * 0.25, Math.min(trackRect.right - ghostW * 0.75, e.clientX - clipMoveState.grabOffsetX));
            const dyLift = (e.clientY - clipMoveState.startY) * 0.45;
            const gTop = Math.max(trackRect.top - 26, Math.min(trackRect.top + 8, clipMoveState.baseTop + dyLift));
            clipMoveState.ghostEl.style.left = `${Math.round(gLeft)}px`;
            clipMoveState.ghostEl.style.top = `${Math.round(gTop)}px`;
          }

          const cursorPct = Math.max(0, Math.min(100, ((e.clientX - trackRect.left) / Math.max(1, trackRect.width)) * 100));
          const { otherUnits, dragUnit, zoneStartPct } = clipMoveState;
          let nextSlot = clipMoveState.slot;
          let guard = 0;
          while (guard++ < otherUnits.length + 2) {
            let changed = false;
            let pos = zoneStartPct;
            const centers = [];
            for (let i = 0; i < otherUnits.length; i++) {
              if (i === nextSlot) pos += dragUnit.widthPct;
              const w = otherUnits[i].widthPct;
              centers.push(pos + w * 0.5);
              pos += w;
            }
            if (nextSlot > 0 && cursorPct < centers[nextSlot - 1]) {
              nextSlot--;
              changed = true;
            } else if (nextSlot < otherUnits.length && cursorPct > centers[nextSlot]) {
              nextSlot++;
              changed = true;
            }
            if (!changed) break;
          }

          if (nextSlot !== clipMoveState.slot) {
            applyClipReflowSlot(nextSlot);
          }
          showHoverTip(e.clientX, trackRect.top - 10, clipMoveState.statusText);
          return;
        }

        if (audioDragState) {
          const dx = e.clientX - audioDragState.startX;
          if (!audioDragState.moved && Math.abs(dx) < 4) return;
          audioDragState.moved = true;
          const au = videoConfig.audio;
          if (audioDragState.mode === 'fadeIn') {
            const next = Math.round(Math.max(0, Math.min(6, audioDragState.origFadeIn + (dx / audioDragState.clipW) * audioDragState.dur)) * 10) / 10;
            au.fadeInSec = next;
            showHoverTip(e.clientX, e.clientY, `🎚️ Fade In: ${next.toFixed(1)}s`);
          } else if (audioDragState.mode === 'fadeOut') {
            const next = Math.round(Math.max(0, Math.min(6, audioDragState.origFadeOut - (dx / audioDragState.clipW) * audioDragState.dur)) * 10) / 10;
            au.fadeOutSec = next;
            showHoverTip(e.clientX, e.clientY, `🎚️ Fade Out: ${next.toFixed(1)}s`);
          } else if (audioDragState.mode === 'delay') {
            let next = Math.max(0, Math.min(Math.min(12, audioDragState.dur * 0.45), audioDragState.origDelay + (dx / audioDragState.laneW) * audioDragState.dur));
            next = applyMagneticSnap(next);
            au.musicDelaySec = Math.round(next * 10) / 10;
            showHoverTip(e.clientX, e.clientY, `🎵 Music Start Delay: +${au.musicDelaySec.toFixed(1)}s`);
          } else if (audioDragState.mode === 'slip') {
            const next = Math.round(Math.max(0, Math.min(90, audioDragState.origOffset - (dx / audioDragState.laneW) * 20)) * 10) / 10;
            au.musicStartOffsetSec = next;
            showHoverTip(e.clientX, e.clientY, `🎵 Track Start Offset: +${next.toFixed(1)}s`);
          }
          syncMusicEnvelopeUi();
          return;
        }

        if (sfxDragState) {
          const dx = e.clientX - sfxDragState.startX;
          if (!sfxDragState.moved && Math.abs(dx) < 4) return;
          sfxDragState.moved = true;
          const dur = renderState.storyboard.totalDurationSec || 20;
          let nextT = applyMagneticSnap(timeFromPointer(e.clientX));
          nextT = Math.max(0.05, Math.min(dur - 0.15, Math.round(nextT * 10) / 10));
          sfxDragState.chipEl.style.left = `${((nextT / dur) * 100).toFixed(2)}%`;
          sfxDragState.nextTime = nextT;
          showHoverTip(e.clientX, e.clientY, `🔊 ${sfxDragState.cue.label || 'SFX'} -> ${nextT.toFixed(1)}s`);
          return;
        }

        if (trimDragState) {
          const deltaPx = e.clientX - trimDragState.startX;
          const deltaSec = (deltaPx / trimDragState.usableW) * trimDragState.origTotal;
          const nextDur = Math.round(Math.max(1.8, Math.min(15.0, trimDragState.origDur + deltaSec)) * 10) / 10;
          videoConfig.sceneDurations = videoConfig.sceneDurations || {};
          videoConfig.sceneDurations[trimDragState.clipId] = nextDur;
          showHoverTip(e.clientX, e.clientY, `↔ ${trimDragState.label}: ${nextDur.toFixed(1)}s`);
          refreshStudioState({ rebuildTl: true, skipHistory: true });
          return;
        }

        if (insideTimeline) {
          const tHover = timeFromPointer(e.clientX);
          const scHover = renderState.storyboard.scenes.find(s => tHover >= s.startSec && tHover <= s.endSec);
          const metaH = scHover ? (SCENE_META[scHover.type] || { label: scHover.type }) : null;
          showHoverTip(e.clientX, e.clientY, metaH ? `${formatTimeDecimal(tHover)} · ${metaH.label}` : formatTimeDecimal(tHover));
        }

        if (!isDraggingTimeline) return;
        if (!dragStarted && Math.abs(e.clientX - downX) >= 5) {
          dragStarted = true;
          try { timelineScrubArea.setPointerCapture(e.pointerId); } catch (_) { }
        }
        if (!dragStarted) return;
        const tScrub = timeFromPointer(e.clientX);
        playTimeSec = tScrub;
        lastFrameTick = performance.now();
        renderSingleFrame(playTimeSec);
        if (livePlayer) livePlayer.seek(playTimeSec);
        updateTransportUi();
      };
      window.addEventListener('pointermove', handleTimelinePointerMove);

      const endTimelineDrag = () => {
        pendingClipEl = null;
        if (clipMoveHoldTimer) {
          clearTimeout(clipMoveHoldTimer);
          clipMoveHoldTimer = null;
        }
        if (clipMoveState) {
          const st = clipMoveState;
          clipMoveState = null;
          hideHoverTip();

          const ghost = st.ghostEl;
          const phEl = qs('#gvsClipPlaceholder');
          const dropLine = qs('#gvsClipDropLine');
          const didMoveSlot = st.slot !== st.origUnitIdx && st.insertIdx !== st.fromIdx && st.insertIdx !== st.fromIdx + 1;
          const didDragMoved = Boolean(st.moved || didMoveSlot);
          if (didDragMoved) {
            suppressClipClickUntil = performance.now() + 260;
          }

          const finishDropCommit = () => {
            if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
            if (phEl) phEl.style.display = 'none';
            if (dropLine) {
              dropLine.style.display = 'none';
              dropLine.style.opacity = '1';
            }
            timelineTrack.classList.remove('is-reflowing');
            timelineTrack.querySelectorAll('.is-lifted-source').forEach(el => el.classList.remove('is-lifted-source'));
            if (didMoveSlot) {
              commitClipReorder(st.fromIdx, st.insertIdx);
            } else if (!didDragMoved) {
              // Released cleanly without moving: open clip for editing as user clicked
              const sc = renderState?.storyboard?.scenes?.[st.fromIdx];
              if (sc) {
                playTimeSec = sc.startSec + Math.min(sc.durationSec * 0.62, Math.max(0.8, sc.durationSec - 0.5));
                lastFrameTick = performance.now();
                renderSingleFrame(playTimeSec);
                if (livePlayer) livePlayer.seek(playTimeSec);
                updateTransportUi();
                if (st.clipEl?.dataset.photoIdx !== undefined && st.clipEl.dataset.photoIdx !== '') {
                  const pIdx = Number(st.clipEl.dataset.photoIdx);
                  if (Number.isFinite(pIdx) && pIdx >= 0) selectedPhotoIdx = pIdx;
                }
                openEditorForScene(st.clipEl?.dataset.sceneKey, st.clipEl?.dataset.sceneTab);
              }
            } else {
              rebuildTimeline();
            }
          };

          if (didDragMoved && ghost && phEl && phEl.style.display !== 'none') {
            const destRect = phEl.getBoundingClientRect();
            if (dropLine) dropLine.style.opacity = '0';
            ghost.classList.add('is-dropping');
            ghost.style.left = `${Math.round(destRect.left)}px`;
            ghost.style.top = `${Math.round(destRect.top)}px`;
            ghost.style.width = `${Math.round(destRect.width)}px`;
            ghost.style.height = `${Math.round(destRect.height)}px`;
            dropSettleCleanup = finishDropCommit;
            dropSettleTimer = setTimeout(() => {
              dropSettleTimer = null;
              dropSettleCleanup = null;
              finishDropCommit();
            }, 165);
          } else {
            finishDropCommit();
          }
          return;
        }
        if (audioDragState) {
          const st = audioDragState;
          audioDragState = null;
          if (audioClipBar) audioClipBar.classList.remove('is-adjusting');
          hideHoverTip();
          if (st.moved) {
            syncHistoryCheckpoint();
            refreshStudioState({ rebuildTl: false });
            if (currentTab === 'audio') renderActiveTab();
          } else {
            openEditorForScene(null, 'audio');
          }
          return;
        }
        if (sfxDragState) {
          const st = sfxDragState;
          sfxDragState = null;
          hideHoverTip();
          if (st.moved && typeof st.nextTime === 'number') {
            if (st.cue.isCustom) {
              const found = (videoConfig.audio.customSfxCues || []).find(c => c.id === st.cue.cueId);
              if (found) found.timeSec = st.nextTime;
            } else {
              videoConfig.audio.sfxOverrides = videoConfig.audio.sfxOverrides || {};
              const prev = videoConfig.audio.sfxOverrides[st.cue.cueId] || {};
              videoConfig.audio.sfxOverrides[st.cue.cueId] = { ...prev, timeSec: st.nextTime };
            }
            syncHistoryCheckpoint();
            refreshStudioState({ rebuildTl: true });
          } else {
            global.GreeterVideoAudio?.previewSingleSfxCue?.({ url: st.cue.url, gain: st.cue.gain || 0.3 });
            const r = st.chipEl.getBoundingClientRect();
            openSfxPopoverAt(r.left + r.width / 2, r.top, st.cue, st.cue.timeSec);
          }
          return;
        }
        if (trimDragState) {
          trimDragState = null;
          hideHoverTip();
          suppressClipClickUntil = performance.now() + 90;
          syncHistoryCheckpoint();
          if (currentTab === 'scenes') renderActiveTab();
          return;
        }
        if (!isDraggingTimeline) return;
        if (dragStarted && timelineTrack) {
          suppressClipClickUntil = performance.now() + 80;
        }
        isDraggingTimeline = false;
        dragStarted = false;
      };
      window.addEventListener('pointerup', endTimelineDrag);
      window.addEventListener('pointercancel', endTimelineDrag);

      if (timelineScroll) {
        timelineScroll.addEventListener('wheel', (e) => {
          if (timelineZoom !== 'fit' && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            timelineScroll.scrollLeft += e.deltaY;
            e.preventDefault();
          }
        }, { passive: false });
      }

      timelineTrack.addEventListener('click', (e) => {
        if (e.target.closest('.nle-clip-trim-r')) return;
        if (performance.now() < suppressClipClickUntil) return;
        const clipBtn = e.target.closest('.nle-clip');
        if (!clipBtn || !renderState) return;
        const idx = Number(clipBtn.dataset.clipIdx);
        const sc = renderState.storyboard.scenes[idx];
        if (!sc) return;
        playTimeSec = sc.startSec + Math.min(sc.durationSec * 0.62, Math.max(0.8, sc.durationSec - 0.5));
        lastFrameTick = performance.now();
        renderSingleFrame(playTimeSec);
        if (livePlayer) {
          livePlayer.seek(playTimeSec);
          if (isPlaying && previewSoundOn && !isAuditioning) {
            livePlayer.play(playTimeSec).then(updateSpeakerUi);
          }
        }
        updateTransportUi();
        scrollPlayheadIntoView();
        if (clipBtn.dataset.photoIdx !== undefined && clipBtn.dataset.photoIdx !== '') {
          const pIdx = Number(clipBtn.dataset.photoIdx);
          if (Number.isFinite(pIdx) && pIdx >= 0) selectedPhotoIdx = pIdx;
        }
        openEditorForScene(clipBtn.dataset.sceneKey, clipBtn.dataset.sceneTab);
      });

      const jumpToSceneType = (sceneType, autoPlay = false) => {
        if (!renderState) return;
        const candidates = sceneType === 'photoHero'
          ? ['photoHero', 'cameraPhoto', 'heartPhoto', 'scratchPhoto', 'giftPhoto', 'photoCollage']
          : [sceneType];
        const sc = renderState.storyboard.scenes.find(s => candidates.includes(s.type));
        if (!sc) return;
        const ratio = (sceneType === 'intro' || autoPlay) ? 0.04 : 0.62;
        const target = sc.startSec + (autoPlay ? 0.04 : Math.min(sc.durationSec * ratio, Math.max(0.8, sc.durationSec - 0.5)));
        seekToPlay(target, autoPlay);
      };

      const persistConfig = () => {
        writeLocalVideoConfig(payload.websiteId, videoConfig);
        if (savedBadgeEl) savedBadgeEl.textContent = 'Saved';
        try {
          if (payload.websiteId) localStorage.setItem('activeCustomizerWebsiteId', payload.websiteId);
        } catch (_) { }
      };

      const refreshStudioState = async ({ rebuildTl = true, ensureMedia = false, skipHistory = false, coalesceKey = '' } = {}) => {
        const prevDur = renderState ? renderState.storyboard.totalDurationSec : 0;
        const prevCount = renderState ? renderState.storyboard.scenes.length : 0;
        if (!skipHistory) recordHistoryBeforeMutation(coalesceKey);
        cleanupExportedMedia();
        activeStory = global.GreeterVideoThemes.applyVideoConfigToStory(baseStory, videoConfig);
        if (ensureMedia) {
          await global.GreeterVideoRenderer.ensureAssetsForStory(activeStory, assets);
        }
        renderState = global.GreeterVideoRenderer.createRenderState(activeStory, {
          aspect: videoConfig.aspect,
          pacing: videoConfig.pacing,
          assets
        });

        previewCanvas.width = Math.round(renderState.dims.width * 0.5);
        previewCanvas.height = Math.round(renderState.dims.height * 0.5);

        const totalDur = renderState.storyboard.totalDurationSec;
        if (playTimeSec > totalDur) playTimeSec = 0;

        projectNameEl.textContent = `${activeStory.recipientName}'s Surprise Reel`;
        topSummaryEl.textContent = `${renderState.dims.width}×${renderState.dims.height} · ~${Math.round(totalDur)}s`;
        stageCaptionText.textContent = `Live Preview · ${renderState.dims.width}×${renderState.dims.height} · 30fps`;

        document.querySelectorAll('#gvsQuickAspectBar [data-quick-aspect]').forEach(b => {
          b.classList.toggle('active', b.dataset.quickAspect === videoConfig.aspect);
        });
        document.querySelectorAll('#gvsMiniPacingBar [data-mini-pacing]').forEach(b => {
          b.classList.toggle('active', b.dataset.miniPacing === videoConfig.pacing);
        });

        const durOrCountChanged = Math.abs(totalDur - prevDur) > 0.05 || renderState.storyboard.scenes.length !== prevCount;
        if (rebuildTl || durOrCountChanged) rebuildTimeline();
        renderSingleFrame(playTimeSec);
        updateTransportUi();
        persistConfig();

        const audioSig = JSON.stringify({
          dur: Math.round((totalDur || 0) * 10),
          cues: (renderState.storyboard.sfxCues || []).map(c => `${c.url}@${Math.round(c.timeSec * 10)}:${Math.round((c.gain || 0) * 100)}`),
          audio: activeStory.audio
        });
        if (audioSig !== lastAudioSig) {
          const isFirst = !lastAudioSig;
          lastAudioSig = audioSig;
          updateSpeakerUi();
          rebuildLiveAudioMix(isFirst);
        } else {
          redrawWave();
          updateSpeakerUi();
        }
      };

      // Quick Header Aspect & Timeline Pacing Bindings
      document.querySelectorAll('#gvsQuickAspectBar [data-quick-aspect]').forEach(btn => {
        btn.onclick = () => {
          videoConfig.aspect = btn.dataset.quickAspect;
          refreshStudioState({ rebuildTl: false });
          if (currentTab === 'format') renderActiveTab();
        };
      });
      document.querySelectorAll('#gvsMiniPacingBar [data-mini-pacing]').forEach(btn => {
        btn.onclick = () => {
          videoConfig.pacing = btn.dataset.miniPacing;
          refreshStudioState({ rebuildTl: true });
          if (currentTab === 'format') renderActiveTab();
        };
      });
      document.querySelectorAll('#gvsTimelineZoomBar [data-tl-zoom]').forEach(btn => {
        btn.onclick = () => {
          timelineZoom = btn.dataset.tlZoom;
          document.querySelectorAll('#gvsTimelineZoomBar [data-tl-zoom]').forEach(b => b.classList.toggle('active', b === btn));
          if (renderState) {
            rebuildTimeline();
            updateTransportUi();
            scrollPlayheadIntoView();
          }
        };
      });

      // Transport & Monitor Pro Controls (Speed, Frame-step, Loop, Safe Area, Snapshot)
      const togglePlay = () => {
        isPlaying = !isPlaying;
        lastFrameTick = performance.now();
        if (isPlaying) {
          const dur = renderState?.storyboard?.totalDurationSec || 20;
          if (!loopPlayback && playTimeSec >= dur - 0.05) playTimeSec = 0;
          stopAudioPreviewSafe();
          isAuditioning = false;
          if (livePlayer) {
            livePlayer.setMuted(!previewSoundOn);
            livePlayer.setPlaybackRate(playbackRate);
            livePlayer.setLoop(loopPlayback);
            livePlayer.play(playTimeSec).then(updateSpeakerUi);
          }
        } else if (livePlayer) {
          livePlayer.pause();
        }
        updateTransportUi();
      };
      playPauseBtn.onclick = togglePlay;
      previewCanvas.onclick = () => {
        if (resultVideo.style.display === 'block') return;
        togglePlay();
        flashStageHud(isPlaying);
      };

      const stepFrame = (dir) => {
        if (!renderState) return;
        if (isPlaying) {
          isPlaying = false;
          if (livePlayer) livePlayer.pause();
        }
        seekToPlay(playTimeSec + dir * (1 / 30), false);
      };
      if (prevFrameBtn) prevFrameBtn.onclick = () => stepFrame(-1);
      if (nextFrameBtn) nextFrameBtn.onclick = () => stepFrame(1);

      if (speedBtn) {
        const speeds = [1.0, 1.25, 1.5, 0.75];
        speedBtn.onclick = () => {
          const idx = speeds.findIndex(s => Math.abs(s - playbackRate) < 0.05);
          playbackRate = speeds[(idx + 1) % speeds.length];
          speedBtn.textContent = `${playbackRate}×`;
          if (livePlayer) livePlayer.setPlaybackRate(playbackRate);
        };
      }
      if (loopBtn) {
        loopBtn.onclick = () => {
          loopPlayback = !loopPlayback;
          loopBtn.classList.toggle('active', loopPlayback);
          if (livePlayer) livePlayer.setLoop(loopPlayback);
        };
      }
      if (safeZoneBtn) {
        safeZoneBtn.onclick = () => {
          safeZoneVisible = !safeZoneVisible;
          safeZoneBtn.classList.toggle('active', safeZoneVisible);
          syncSafeZoneRect();
        };
      }
      if (snapshotBtn) {
        snapshotBtn.onclick = () => {
          if (!renderState) return;
          const snapCan = document.createElement('canvas');
          snapCan.width = renderState.dims.width;
          snapCan.height = renderState.dims.height;
          global.GreeterVideoRenderer.renderFrame(snapCan.getContext('2d', { alpha: false }), playTimeSec, renderState);
          const a = document.createElement('a');
          a.href = snapCan.toDataURL('image/png');
          const safeN = (activeStory?.recipientName || 'surprise').replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'surprise';
          a.download = `thegreeter-${safeN}-${Math.round(playTimeSec * 10) / 10}s.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          flashStageHud(true, 'fas fa-camera');
        };
      }

      const stepClip = (dir) => {
        if (!renderState || !renderState.storyboard.scenes.length) return;
        const scenes = renderState.storyboard.scenes;
        const curIdx = Math.max(0, scenes.findIndex(s => playTimeSec >= s.startSec && playTimeSec <= s.endSec));
        const targetIdx = Math.max(0, Math.min(scenes.length - 1, curIdx + dir));
        const sc = scenes[targetIdx];
        seekToPlay(sc.startSec + Math.min(0.45, sc.durationSec * 0.25), false);
      };
      if (prevClipBtn) prevClipBtn.onclick = () => stepClip(-1);
      if (nextClipBtn) nextClipBtn.onclick = () => stepClip(1);

      rewindBtn.onclick = () => seekToPlay(0, false);

      previewAudioBtn.onclick = async () => {
        const trackMuted = videoConfig.audio?.trackMode === 'mute' && !activeStory.audio?.voiceNoteUrl && activeStory.audio?.sfxEnabled === false;
        const awaitingGesture = previewSoundOn && livePlayer && !livePlayer.isRunning();
        if (trackMuted && !previewSoundOn) {
          videoConfig.audio.trackMode = lastNonMuteTrack || 'auto';
          previewSoundOn = true;
          await refreshStudioState({ rebuildTl: true });
          if (currentTab === 'audio') renderActiveTab();
        } else if (awaitingGesture) {
          previewSoundOn = true;
        } else {
          previewSoundOn = !previewSoundOn;
        }
        updateSpeakerUi();
        if (previewSoundOn) {
          stopAudioPreviewSafe();
          isAuditioning = false;
          if (livePlayer) {
            livePlayer.setMuted(false);
            if (isPlaying) await livePlayer.play(playTimeSec);
            else await livePlayer.unlock();
          }
        } else if (livePlayer) {
          livePlayer.setMuted(true);
        }
        updateSpeakerUi();
      };

      // Keyboard shortcuts (Space = Play/Pause, Arrows = Seek/Clip, [/] = Frame Step, Ctrl+Z/Y = Undo/Redo)
      document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          const tag = (e.target && e.target.tagName) || '';
          if (tag === 'INPUT' || tag === 'TEXTAREA') return;
          e.preventDefault();
          if (e.shiftKey) performRedo();
          else performUndo();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          const tag = (e.target && e.target.tagName) || '';
          if (tag === 'INPUT' || tag === 'TEXTAREA') return;
          e.preventDefault();
          performRedo();
          return;
        }
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (e.code === 'Space') {
          e.preventDefault();
          togglePlay();
        } else if (e.code === 'ArrowLeft' && renderState) {
          e.preventDefault();
          if (e.shiftKey) stepClip(-1);
          else seekToPlay(playTimeSec - 1, false);
        } else if (e.code === 'ArrowRight' && renderState) {
          e.preventDefault();
          if (e.shiftKey) stepClip(1);
          else seekToPlay(playTimeSec + 1, false);
        } else if (e.key === '[' && renderState) {
          e.preventDefault();
          stepFrame(-1);
        } else if (e.key === ']' && renderState) {
          e.preventDefault();
          stepFrame(1);
        } else if (e.key.toLowerCase() === 'g' && safeZoneBtn) {
          e.preventDefault();
          safeZoneBtn.click();
        } else if (e.key.toLowerCase() === 'l' && loopBtn) {
          e.preventDefault();
          loopBtn.click();
        } else if (e.code === 'Home' && renderState) {
          e.preventDefault();
          seekToPlay(0, false);
        }
      });

      // ───────── Guided Beginner-Friendly Drawer Views ─────────
      const switchHtml = (id, checked, disabled = false) =>
        `<label class="nle-switch"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span></span></label>`;

      function renderThemesDrawer() {
        const { VIDEO_THEME_PRESETS, OCCASION_DEFAULTS } = global.GreeterVideoThemes;
        const cc = videoConfig.customColors;
        const baseT = baseStory.theme || OCCASION_DEFAULTS.birthday;

        inspectorBody.innerHTML = `
          <div>
            <div class="nle-sec-label">One-Click Color Looks</div>
            <div class="nle-theme-grid" id="gvsThemePresetGroup">
              ${Object.entries(VIDEO_THEME_PRESETS).map(([key, item]) => {
                const bgTop = item.bgTop || baseT.bgTop || '#1a112e';
                const bgBot = item.bgBottom || baseT.bgBottom || '#2c174d';
                const pri = item.primary || baseT.primary || '#7c5cff';
                const acc = item.accent || baseT.accent || '#ff7a2f';
                const isCardDark = item.isDark !== undefined ? item.isDark : baseT.isDark;
                const cardCol = isCardDark ? 'rgba(20,16,36,0.72)' : 'rgba(255,255,255,0.78)';
                return `
                  <button type="button" class="nle-theme-card ${!cc.enabled && videoConfig.themePreset === key ? 'active' : ''}" data-theme-preset="${escapeHtml(key)}">
                    <div class="nle-theme-preview" style="background:linear-gradient(135deg, ${escapeHtml(bgTop)}, ${escapeHtml(bgBot)});">
                      <div class="nle-theme-mini-card" style="background:${cardCol};"></div>
                      <div class="nle-theme-dot-pair">
                        <span style="background:${escapeHtml(pri)};"></span>
                        <span style="background:${escapeHtml(acc)};"></span>
                      </div>
                    </div>
                    <span>${escapeHtml(item.label)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <div>
            <div class="nle-sec-label">Custom Palette</div>
            <div class="nle-card">
              <div class="nle-inline-row">
                <span>Pick my own colors</span>
                ${switchHtml('gvsCustomColorsEnable', cc.enabled)}
              </div>
              <div class="nle-color-row" id="gvsCustomColorsBox" style="display:${cc.enabled ? 'grid' : 'none'};">
                <label class="nle-color-well"><span>Primary</span><input type="color" id="gvsColPrimary" value="${escapeHtml(cc.primary)}"></label>
                <label class="nle-color-well"><span>Accent</span><input type="color" id="gvsColAccent" value="${escapeHtml(cc.accent)}"></label>
                <label class="nle-color-well"><span>Top BG</span><input type="color" id="gvsColBgTop" value="${escapeHtml(cc.bgTop)}"></label>
                <label class="nle-color-well"><span>Bot BG</span><input type="color" id="gvsColBgBottom" value="${escapeHtml(cc.bgBottom)}"></label>
              </div>
              <div class="nle-inline-row" id="gvsDarkRow" style="display:${cc.enabled ? 'flex' : 'none'};">
                <span>Dark text background</span>
                ${switchHtml('gvsColIsDark', cc.isDark)}
              </div>
            </div>
          </div>

          <div>
            <div class="nle-sec-label">Ambient Sparks &amp; Motion</div>
            <div class="nle-card">
              <div class="nle-chip-row" id="gvsParticleGroup">
                ${[
                  ['auto', 'Auto'], ['confetti', '🎉 Confetti'], ['petals', '🌸 Petals'], ['stardust', '✨ Stardust'],
                  ['hearts', '💖 Hearts'], ['fireflies', '🪔 Fireflies'], ['bubbles', '🫧 Bubbles'], ['rain_glow', '💧 Glow'], ['none', 'Off']
                ].map(([id, lbl]) => `<button type="button" class="nle-pill ${videoConfig.particleStyle === id ? 'active' : ''}" data-particle="${id}">${lbl}</button>`).join('')}
              </div>
            </div>
          </div>

          <div>
            <div class="nle-sec-label">Cinema Color Grade</div>
            <div class="nle-card">
              <div class="nle-chip-row" id="gvsColorGradeGroup">
                ${COLOR_GRADE_CHOICES.map(([id, lbl]) => `<button type="button" class="nle-pill ${(videoConfig.colorGrade || 'natural') === id ? 'active' : ''}" data-color-grade="${id}">${lbl}</button>`).join('')}
              </div>
            </div>
          </div>
        `;

        inspectorBody.querySelectorAll('[data-theme-preset]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.themePreset = btn.dataset.themePreset;
            videoConfig.customColors.enabled = false;
            const ccEnable = inspectorBody.querySelector('#gvsCustomColorsEnable');
            const ccBox = inspectorBody.querySelector('#gvsCustomColorsBox');
            const darkRow = inspectorBody.querySelector('#gvsDarkRow');
            if (ccEnable) ccEnable.checked = false;
            if (ccBox) ccBox.style.display = 'none';
            if (darkRow) darkRow.style.display = 'none';
            inspectorBody.querySelectorAll('[data-theme-preset]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState({ rebuildTl: false, ensureMedia: true });
          };
        });

        const ccEnable = inspectorBody.querySelector('#gvsCustomColorsEnable');
        const ccBox = inspectorBody.querySelector('#gvsCustomColorsBox');
        const darkRow = inspectorBody.querySelector('#gvsDarkRow');
        if (ccEnable) {
          ccEnable.onchange = () => {
            videoConfig.customColors.enabled = ccEnable.checked;
            if (ccBox) ccBox.style.display = ccEnable.checked ? 'grid' : 'none';
            if (darkRow) darkRow.style.display = ccEnable.checked ? 'flex' : 'none';
            if (ccEnable.checked) inspectorBody.querySelectorAll('[data-theme-preset]').forEach(b => b.classList.remove('active'));
            refreshStudioState({ rebuildTl: false });
          };
        }
        [['#gvsColPrimary', 'primary'], ['#gvsColAccent', 'accent'], ['#gvsColBgTop', 'bgTop'], ['#gvsColBgBottom', 'bgBottom']].forEach(([sel, field]) => {
          const el = inspectorBody.querySelector(sel);
          if (el) {
            el.oninput = () => {
              videoConfig.customColors.enabled = true;
              videoConfig.customColors[field] = el.value;
              refreshStudioState({ rebuildTl: false });
            };
          }
        });
        const colDark = inspectorBody.querySelector('#gvsColIsDark');
        if (colDark) {
          colDark.onchange = () => {
            videoConfig.customColors.enabled = true;
            videoConfig.customColors.isDark = colDark.checked;
            refreshStudioState({ rebuildTl: false });
          };
        }
        inspectorBody.querySelectorAll('[data-particle]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.particleStyle = btn.dataset.particle;
            inspectorBody.querySelectorAll('[data-particle]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState({ rebuildTl: false });
          };
        });
        inspectorBody.querySelectorAll('[data-color-grade]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.colorGrade = btn.dataset.colorGrade;
            inspectorBody.querySelectorAll('[data-color-grade]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState({ rebuildTl: false });
          };
        });
      }

      function renderEffectsDrawer() {
        const ft = videoConfig.featured || {};
        inspectorBody.innerHTML = `
          <div>
            <div class="nle-sec-label">Opening Theater Curtain</div>
            <div class="nle-card">
              <div class="nle-fx-row">
                <div class="nle-fx-info">
                  <strong>🎭 Velvet Curtain Reveal</strong>
                  <small>Realistic pleated drapes open your video</small>
                </div>
                ${switchHtml('gvsCurtainToggle', Boolean(ft.curtainEnabled))}
              </div>
              <div class="nle-curtain-grid" id="gvsCurtainStyleGroup">
                ${CURTAIN_CHOICES.map(c => `
                  <button type="button" class="nle-curtain-card ${ft.curtainStyle === c.id ? 'active' : ''}" data-curtain-style="${escapeHtml(c.id)}">
                    <div class="nle-curtain-swatch" style="background:${escapeHtml(c.bg)}; --drape:${escapeHtml(c.drape)}; --trim:${escapeHtml(c.trim)};"></div>
                    <span>${escapeHtml(c.label)}</span>
                  </button>
                `).join('')}
              </div>
              <div>
                <div class="nle-field-lbl">Opening Banner Text</div>
                <div style="display:flex;gap:6px;align-items:center;">
                  <input type="text" class="nle-input" id="gvsCurtainLabelInp" maxlength="42" placeholder="✨ Open Surprise ✨" value="${escapeHtml(ft.curtainLabel || '')}">
                  <button type="button" class="nle-mini-act-btn" id="gvsReplayCurtainBtn" title="Preview curtain opening from 0s">▶ Watch</button>
                </div>
              </div>
            </div>
          </div>

          <div>
            <div class="nle-sec-label">Website Customizer Featured FX</div>
            <div class="nle-card">
              <div class="nle-fx-row">
                <div class="nle-fx-info">
                  <strong>⏳ 3-2-1 Countdown Intro</strong>
                  <small>Glowing ring countdown before Title Card</small>
                </div>
                ${switchHtml('gvsCountdownToggle', Boolean(ft.countdownEnabled))}
              </div>
              <div class="nle-fx-row">
                <div class="nle-fx-info">
                  <strong>🎆 Aerial Sky Fireworks</strong>
                  <small>Sparkling firework bursts across celebrations</small>
                </div>
                ${switchHtml('gvsFireworksToggle', Boolean(ft.fireworks))}
              </div>
              <div class="nle-fx-row">
                <div class="nle-fx-info">
                  <strong>🕊️ Flying Swans / Doves</strong>
                  <small>Graceful silhouettes glide across sky</small>
                </div>
                ${switchHtml('gvsSwansToggle', Boolean(ft.flyingSwans))}
              </div>
              <div class="nle-fx-row">
                <div class="nle-fx-info">
                  <strong>🎈 Floating Party Balloons</strong>
                  <small>Glossy celebration balloons drift upward</small>
                </div>
                ${switchHtml('gvsBalloonsOverlayToggle', Boolean(ft.floatingBalloons))}
              </div>
              <div class="nle-fx-row">
                <div class="nle-fx-info">
                  <strong>💖 Assemble the Heart Climax</strong>
                  <small>4-piece Kintsugi gold heart puzzle scene</small>
                </div>
                ${switchHtml('gvsAssembleHeartToggle', Boolean(ft.assembleHeart))}
              </div>
              <div id="gvsAssembleMsgWrap" style="display:${ft.assembleHeart ? 'block' : 'none'};">
                <div class="nle-field-lbl">Heart Climax Message</div>
                <input type="text" class="nle-input" id="gvsAssembleHeartMsg" maxlength="120" value="${escapeHtml(ft.assembleHeartMsg || '')}">
              </div>
            </div>
          </div>

          <div>
            <div class="nle-sec-label">🌸 Botanical Flower &amp; Petal Rain</div>
            <div class="nle-card">
              <div class="nle-chip-row" id="gvsFlowerRainGroup">
                ${FLOWER_RAIN_CHOICES.map(([id, lbl]) => `<button type="button" class="nle-pill ${(ft.flowerRain || 'auto') === id ? 'active' : ''}" data-flower-rain="${id}">${lbl}</button>`).join('')}
              </div>
            </div>
          </div>

          <div>
            <div class="nle-sec-label">📸 Signature Photo Reveal Style</div>
            <div class="nle-card">
              <div class="nle-chip-row" id="gvsFxPhotoLayoutGroup">
                ${PHOTO_LAYOUT_CHOICES.map(([id, lbl]) => `<button type="button" class="nle-pill ${videoConfig.photoLayout === id ? 'active' : ''}" data-fx-photo-layout="${id}">${lbl}</button>`).join('')}
              </div>
            </div>
          </div>

          <div>
            <div class="nle-sec-label">🎞️ Scene Transitions</div>
            <div class="nle-card">
              <div class="nle-chip-row" id="gvsFxTransitionGroup">
                ${TRANSITION_CHOICES.map(([id, lbl]) => `<button type="button" class="nle-pill ${videoConfig.transitionStyle === id ? 'active' : ''}" data-fx-transition="${id}">${lbl}</button>`).join('')}
              </div>
              <div class="nle-field-lbl" style="margin-top:4px;">Transition Speed</div>
              <div class="nle-chip-row" id="gvsFxTransDurGroup">
                ${TRANSITION_DURATION_CHOICES.map(([sec, lbl]) => `<button type="button" class="nle-pill ${Math.abs((Number(videoConfig.transitionDurationSec) || 0.6) - sec) < 0.08 ? 'active' : ''}" data-trans-dur="${sec}">${lbl}</button>`).join('')}
              </div>
            </div>
          </div>
        `;

        const curTog = inspectorBody.querySelector('#gvsCurtainToggle');
        if (curTog) {
          curTog.onchange = async () => {
            videoConfig.featured.curtainEnabled = curTog.checked;
            await refreshStudioState({ rebuildTl: true });
            seekToPlay(0.02, curTog.checked);
          };
        }
        inspectorBody.querySelectorAll('[data-curtain-style]').forEach(btn => {
          btn.onclick = async () => {
            videoConfig.featured.curtainStyle = btn.dataset.curtainStyle;
            videoConfig.featured.curtainEnabled = true;
            if (curTog) curTog.checked = true;
            inspectorBody.querySelectorAll('[data-curtain-style]').forEach(b => b.classList.toggle('active', b === btn));
            await refreshStudioState({ rebuildTl: true });
            seekToPlay(0.02, true);
          };
        });
        const curLbl = inspectorBody.querySelector('#gvsCurtainLabelInp');
        if (curLbl) {
          curLbl.oninput = () => {
            videoConfig.featured.curtainLabel = curLbl.value;
            refreshStudioState({ rebuildTl: false });
          };
        }
        const repBtn = inspectorBody.querySelector('#gvsReplayCurtainBtn');
        if (repBtn) {
          repBtn.onclick = async () => {
            videoConfig.featured.curtainEnabled = true;
            if (curTog) curTog.checked = true;
            await refreshStudioState({ rebuildTl: true });
            seekToPlay(0, true);
          };
        }

        const cdTog = inspectorBody.querySelector('#gvsCountdownToggle');
        if (cdTog) {
          cdTog.onchange = async () => {
            videoConfig.featured.countdownEnabled = cdTog.checked;
            await refreshStudioState({ rebuildTl: true });
            seekToPlay(0.02, cdTog.checked);
          };
        }

        const fwTog = inspectorBody.querySelector('#gvsFireworksToggle');
        if (fwTog) {
          fwTog.onchange = () => {
            videoConfig.featured.fireworks = fwTog.checked;
            refreshStudioState({ rebuildTl: false });
          };
        }
        const swTog = inspectorBody.querySelector('#gvsSwansToggle');
        if (swTog) {
          swTog.onchange = () => {
            videoConfig.featured.flyingSwans = swTog.checked;
            refreshStudioState({ rebuildTl: false });
          };
        }
        const blTog = inspectorBody.querySelector('#gvsBalloonsOverlayToggle');
        if (blTog) {
          blTog.onchange = () => {
            videoConfig.featured.floatingBalloons = blTog.checked;
            refreshStudioState({ rebuildTl: false });
          };
        }
        const ahTog = inspectorBody.querySelector('#gvsAssembleHeartToggle');
        const ahWrap = inspectorBody.querySelector('#gvsAssembleMsgWrap');
        if (ahTog) {
          ahTog.onchange = async () => {
            videoConfig.featured.assembleHeart = ahTog.checked;
            if (ahWrap) ahWrap.style.display = ahTog.checked ? 'block' : 'none';
            await refreshStudioState({ rebuildTl: true, ensureMedia: true });
            if (ahTog.checked) jumpToSceneType('assembleHeart', true);
          };
        }
        const ahMsg = inspectorBody.querySelector('#gvsAssembleHeartMsg');
        if (ahMsg) {
          ahMsg.oninput = () => {
            videoConfig.featured.assembleHeartMsg = ahMsg.value;
            refreshStudioState({ rebuildTl: false });
          };
        }

        inspectorBody.querySelectorAll('[data-flower-rain]').forEach(btn => {
          btn.onclick = async () => {
            videoConfig.featured.flowerRain = btn.dataset.flowerRain;
            inspectorBody.querySelectorAll('[data-flower-rain]').forEach(b => b.classList.toggle('active', b === btn));
            await refreshStudioState({ rebuildTl: false, ensureMedia: true });
          };
        });
        inspectorBody.querySelectorAll('[data-fx-photo-layout]').forEach(btn => {
          btn.onclick = async () => {
            videoConfig.photoLayout = btn.dataset.fxPhotoLayout;
            inspectorBody.querySelectorAll('[data-fx-photo-layout]').forEach(b => b.classList.toggle('active', b === btn));
            await refreshStudioState({ rebuildTl: true, ensureMedia: true });
            jumpToSceneType('photoHero', true);
          };
        });
        inspectorBody.querySelectorAll('[data-fx-transition]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.transitionStyle = btn.dataset.fxTransition;
            inspectorBody.querySelectorAll('[data-fx-transition]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState({ rebuildTl: false });
          };
        });
        inspectorBody.querySelectorAll('[data-trans-dur]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.transitionDurationSec = Number(btn.dataset.transDur) || 0.6;
            inspectorBody.querySelectorAll('[data-trans-dur]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState({ rebuildTl: true });
          };
        });
      }

      function renderScenesDrawer() {
        const ov = videoConfig.overrides;
        const tg = videoConfig.sceneToggles;
        const bouquetOpts = Array.from({ length: 28 }, (_, i) => {
          const id = `F${i + 1}`;
          return `<option value="${id}" ${ov.bouquetId === id ? 'selected' : ''}>Bouquet ${id}</option>`;
        }).join('');

        const orderList = Array.isArray(videoConfig.sceneOrder) && videoConfig.sceneOrder.length
          ? [...videoConfig.sceneOrder, ...DEFAULT_SCENE_ORDER.filter(k => !videoConfig.sceneOrder.includes(k))]
          : [...DEFAULT_SCENE_ORDER];
        const middleKeys = ['openingMsg', 'story', 'photos', 'letter', 'reasons', 'cake', 'proposal', 'bouquet', 'hug', 'balloons', 'finale'];
        const sortedMiddleKeys = orderList.filter(k => middleKeys.includes(k));
        middleKeys.forEach(k => { if (!sortedMiddleKeys.includes(k)) sortedMiddleKeys.push(k); });
        const hasCustomOrder = Array.isArray(videoConfig.sceneOrder) && videoConfig.sceneOrder.length > 0;
        const customDurs = videoConfig.sceneDurations || {};
        const scenesLive = renderState?.storyboard?.scenes || [];

        const durControlHtml = (clipId) => {
          const liveSc = scenesLive.find(s => (s.clipId || s.type) === clipId);
          if (!liveSc) return '';
          const curVal = Number.isFinite(Number(customDurs[clipId])) ? Number(customDurs[clipId]) : Number(liveSc.durationSec || 4);
          const isCustom = Number.isFinite(Number(customDurs[clipId]));
          return `
            <div class="nle-dur-bar">
              <span>Clip Dur</span>
              <input type="range" data-scene-dur="${escapeHtml(clipId)}" min="2" max="14" step="0.5" value="${curVal.toFixed(1)}">
              <span data-dur-readout="${escapeHtml(clipId)}" style="min-width:34px;text-align:right;">${curVal.toFixed(1)}s</span>
              ${isCustom ? `<button type="button" class="nle-mv-btn" data-dur-reset="${escapeHtml(clipId)}" title="Reset clip duration to Auto">↺</button>` : ''}
            </div>
          `;
        };

        const sceneCard = (key, jumpType, icon, title, snippet, drawerHtml, options = {}) => {
          const { alwaysOn = false, reorderIdx = -1, reorderTotal = 0, clipId = key } = options;
          const active = alwaysOn || Boolean(tg[key]);
          const isOpen = expandedSceneKey === key && active;
          const activeSnip = snippet || 'Included in video';
          const mvHtml = reorderIdx >= 0 ? `
            <div class="nle-scene-actions">
              <button type="button" class="nle-mv-btn" data-move-scene="${escapeHtml(key)}:-1" title="Move scene earlier" ${reorderIdx === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="nle-mv-btn" data-move-scene="${escapeHtml(key)}:1" title="Move scene later" ${reorderIdx === reorderTotal - 1 ? 'disabled' : ''}>↓</button>
            </div>
          ` : '';
          return `
            <div class="nle-scene-item ${active ? 'active' : ''} ${isOpen ? 'expanded' : ''}" data-scene-key="${escapeHtml(key)}" data-scene-jump="${escapeHtml(jumpType)}" data-active-snippet="${escapeHtml(activeSnip)}">
              <div class="nle-scene-row" data-expand-scene="${escapeHtml(key)}">
                <div class="nle-scene-icon">${icon}</div>
                <div class="nle-scene-info">
                  <div class="nle-scene-name">${escapeHtml(title)}</div>
                  <div class="nle-scene-snippet">${escapeHtml(active ? activeSnip : 'Hidden (off)')}</div>
                </div>
                ${mvHtml}
                ${alwaysOn
                  ? '<span style="font-size:0.65rem;color:var(--nle-muted);font-weight:700;">Outro</span>'
                  : `<label class="nle-switch"><input type="checkbox" data-toggle-scene="${escapeHtml(key)}" ${active ? 'checked' : ''}><span></span></label>`}
              </div>
              <div class="nle-scene-drawer">${drawerHtml}${key !== 'photos' ? durControlHtml(clipId) : ''}</div>
            </div>
          `;
        };

        const middleSpecs = {
          openingMsg: ['openingMsg', '💬', 'Personal Message', ov.openingSubtitle || 'Warm welcome / wishes', `
            <textarea class="nle-textarea" data-ov="openingSubtitle" maxlength="260" placeholder="Opening message or wishes...">${escapeHtml(ov.openingSubtitle)}</textarea>
          `],
          story: ['story', '📖', 'Personal Story', ov.storyText || 'Your custom story card', `
            <input type="text" class="nle-input" data-ov="storyTitle" maxlength="48" placeholder="Story title (e.g., Our Story)" value="${escapeHtml(ov.storyTitle || 'Our Story')}">
            <textarea class="nle-textarea" data-ov="storyText" maxlength="440" placeholder="Share your personal story...">${escapeHtml(ov.storyText || '')}</textarea>
          `],
          photos: ['photoHero', '📸', 'Photo Highlights', `${(ov.photos || []).length} photos · ${videoConfig.photoLayout}`, `
            <div style="font-size:0.74rem;color:var(--nle-muted);">Manage uploads, order &amp; captions easily in the <strong>Media</strong> tab, or choose animation below:</div>
            <div class="nle-chip-row" id="gvsScenePhotoLayout">
              ${PHOTO_LAYOUT_CHOICES.map(([id, lbl]) => `<button type="button" class="nle-pill ${videoConfig.photoLayout === id ? 'active' : ''}" data-photo-layout="${id}">${lbl}</button>`).join('')}
            </div>
          `],
          letter: ['letter', '💌', 'Love Letter', ov.letterText || 'Personal handwritten card', `
            <input type="text" class="nle-input" data-ov="letterSalutation" maxlength="64" placeholder="Salutation (e.g., Dearest Alex,)" value="${escapeHtml(ov.letterSalutation)}">
            <textarea class="nle-textarea" data-ov="letterText" maxlength="440" placeholder="Write your heartfelt letter...">${escapeHtml(ov.letterText)}</textarea>
            <input type="text" class="nle-input" data-ov="letterSignoff" maxlength="64" placeholder="Sign-off" value="${escapeHtml(ov.letterSignoff)}">
          `],
          reasons: ['reasons', '💝', "Reasons You're Special", `${(ov.reasons || []).length} reasons`, `
            <input type="text" class="nle-input" data-ov="reasonsTitle" maxlength="60" placeholder="Card Header" value="${escapeHtml(ov.reasonsTitle)}">
            <div style="display:flex;flex-direction:column;gap:6px;" id="gvsReasonsList"></div>
            <button type="button" class="nle-pill" id="gvsAddReasonBtn">➕ Add Reason</button>
          `],
          cake: ['cake', '🎂', 'Birthday Cake Ceremony', ov.cakeWish || `Style ${ov.cakeStyleId}`, `
            <div class="nle-chip-row" id="gvsCakeStyleGroup">
              ${CAKE_OPTIONS.map(c => `<button type="button" class="nle-pill ${ov.cakeStyleId === c.id ? 'active' : ''}" data-cake="${c.id}"><span class="nle-swatch-dot" style="background:${c.color};"></span>${escapeHtml(c.label)}</button>`).join('')}
            </div>
            <input type="text" class="nle-input" data-ov="cakeWish" maxlength="90" placeholder="Cake wish..." value="${escapeHtml(ov.cakeWish)}">
          `],
          proposal: ['proposal', '💍', 'Proposal Ring Moment', ov.proposalQuestion || 'Will you be mine?', `
            <input type="text" class="nle-input" data-ov="proposalQuestion" maxlength="100" placeholder="Will you be mine forever?" value="${escapeHtml(ov.proposalQuestion)}">
            <input type="text" class="nle-input" data-ov="proposalCelebrationMsg" maxlength="80" placeholder="Celebration text" value="${escapeHtml(ov.proposalCelebrationMsg)}">
          `],
          bouquet: ['bouquet', '💐', 'Flower Bouquet', `Design ${ov.bouquetId || 'F2'}`, `
            <div class="nle-grid-2" style="align-items:center;">
              <select class="nle-select" id="gvsBouquetSelect">${bouquetOpts}</select>
              <div style="display:flex;align-items:center;gap:8px;font-size:0.75rem;font-weight:700;">
                <img id="gvsBouquetPreviewImg" src="/assets/flowers/${escapeHtml(ov.bouquetId || 'F2')}.png" alt="Bouquet" style="width:36px;height:36px;object-fit:contain;">
                <span id="gvsBouquetCodeLabel">${escapeHtml(ov.bouquetId || 'F2')}</span>
              </div>
            </div>
            <input type="text" class="nle-input" data-ov="bouquetText" maxlength="100" placeholder="Bouquet message..." value="${escapeHtml(ov.bouquetText)}">
          `],
          hug: ['hug', '🤗', 'Warm Virtual Hug', ov.hugText || 'Warm hug card', `
            <input type="text" class="nle-input" data-ov="hugText" maxlength="100" placeholder="Sending a warm hug!" value="${escapeHtml(ov.hugText)}">
          `],
          balloons: ['balloons', '🎈', 'Balloon Pop Reveal', (ov.balloonWords || []).join(' · '), `
            <input type="text" class="nle-input" id="gvsBalloonWordsInput" maxlength="90" placeholder="Comma separated words" value="${escapeHtml((ov.balloonWords || []).join(', '))}">
            <input type="text" class="nle-input" data-ov="balloonBanner" maxlength="70" placeholder="Banner text" value="${escapeHtml(ov.balloonBanner)}">
          `],
          finale: ['finale', '🌟', 'Grand Finale Card', ov.finalText || 'Closing artwork', `
            <div class="nle-thumb-grid" id="gvsFinaleArtGroup">
              ${FINALE_CHOICES.map(f => `<button type="button" class="nle-thumb-opt ${ov.finalMediaUrl === f.url ? 'active' : ''}" data-final-url="${escapeHtml(f.url)}"><img src="${escapeHtml(f.url)}" alt="${escapeHtml(f.label)}"><span>${escapeHtml(f.label)}</span></button>`).join('')}
            </div>
            <textarea class="nle-textarea" data-ov="finalText" maxlength="180" placeholder="Closing message...">${escapeHtml(ov.finalText)}</textarea>
          `]
        };

        inspectorBody.innerHTML = `
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
              <div class="nle-sec-label" style="margin:0;">Scenes &amp; Order</div>
              ${hasCustomOrder ? `<button type="button" class="nle-pill" id="gvsResetSceneOrderBtn" style="padding:3px 9px;font-size:0.65rem;white-space:nowrap;flex-shrink:0;">↺ Reset Order</button>` : ''}
            </div>
            <div class="nle-scene-list">
              ${sceneCard('intro', 'intro', '✨', 'Title Card', `${ov.recipientName} · ${ov.occasionLabel}`, `
                <div class="nle-grid-2">
                  <div><div class="nle-field-lbl">Recipient</div><input type="text" class="nle-input" data-ov="recipientName" maxlength="48" value="${escapeHtml(ov.recipientName)}"></div>
                  <div><div class="nle-field-lbl">From</div><input type="text" class="nle-input" data-ov="senderName" maxlength="42" value="${escapeHtml(ov.senderName)}"></div>
                </div>
                <div class="nle-grid-2">
                  <div><div class="nle-field-lbl">Top Tag</div><input type="text" class="nle-input" data-ov="eyebrow" maxlength="38" value="${escapeHtml(ov.eyebrow)}"></div>
                  <div><div class="nle-field-lbl">Occasion</div><input type="text" class="nle-input" data-ov="occasionLabel" maxlength="38" value="${escapeHtml(ov.occasionLabel)}"></div>
                </div>
                <div class="nle-chip-row" id="gvsEmblemGroup">
                  ${EMBLEM_CHOICES.map(e => `<button type="button" class="nle-pill ${ov.emblem === e ? 'active' : ''}" data-emblem="${escapeHtml(e)}">${e}</button>`).join('')}
                </div>
                <div class="nle-inline-row">
                  <span>Show corner petals</span>
                  ${switchHtml('gvsShowIntroPetals', ov.showIntroPetals !== false)}
                </div>
              `)}

              ${sortedMiddleKeys.map((k, idx) => {
                const sp = middleSpecs[k];
                return sceneCard(k, sp[0], sp[1], sp[2], sp[3], sp[4], { reorderIdx: idx, reorderTotal: sortedMiddleKeys.length });
              }).join('')}

              ${sceneCard('outro', 'outro', '🔗', 'Branded End Card', ov.outroTitle || 'Website link & QR', `
                <input type="text" class="nle-input" data-ov="outroTitle" maxlength="64" placeholder="Experience the Interactive Surprise" value="${escapeHtml(ov.outroTitle)}">
                <div class="nle-inline-row">
                  <span>Show Scannable QR Code</span>
                  ${switchHtml('gvsShowOutroQr', ov.showOutroQr !== false)}
                </div>
              `, { alwaysOn: true })}
            </div>
          </div>
        `;

        const resetOrdBtn = inspectorBody.querySelector('#gvsResetSceneOrderBtn');
        if (resetOrdBtn) {
          resetOrdBtn.onclick = () => {
            videoConfig.sceneOrder = null;
            renderScenesDrawer();
            refreshStudioState({ rebuildTl: true });
          };
        }

        inspectorBody.querySelectorAll('[data-move-scene]').forEach(btn => {
          btn.onclick = (e) => {
            e.stopPropagation();
            const [key, dirStr] = btn.dataset.moveScene.split(':');
            const dir = Number(dirStr);
            const curOrder = [...sortedMiddleKeys];
            const idx = curOrder.indexOf(key);
            const swapIdx = idx + dir;
            if (idx < 0 || swapIdx < 0 || swapIdx >= curOrder.length) return;
            const targetKey = curOrder[swapIdx];
            // Preserve per-photo order keys inside orderList when moving sections up/down
            const baseList = [...orderList];
            const isPhotoToken = (k) => k === 'photos' || k.startsWith('photo_');
            const moveItems = key === 'photos' ? baseList.filter(isPhotoToken) : [key];
            if (key === 'photos' && !moveItems.includes('photos')) moveItems.push('photos');
            const remaining = baseList.filter(k => (key === 'photos' ? !isPhotoToken(k) : k !== key));
            const destIndices = [];
            remaining.forEach((k, i) => {
              if (targetKey === 'photos' ? isPhotoToken(k) : k === targetKey) destIndices.push(i);
            });
            const insertAt = destIndices.length > 0
              ? (dir < 0 ? destIndices[0] : destIndices[destIndices.length - 1] + 1)
              : remaining.length;
            remaining.splice(insertAt, 0, ...moveItems);
            DEFAULT_SCENE_ORDER.forEach(k => { if (k !== 'photos' && !remaining.includes(k)) remaining.push(k); });
            videoConfig.sceneOrder = remaining;
            renderScenesDrawer();
            refreshStudioState({ rebuildTl: true });
            jumpToSceneType(middleSpecs[key][0]);
          };
        });

        inspectorBody.querySelectorAll('[data-scene-dur]').forEach(sl => {
          sl.oninput = () => {
            const cid = sl.dataset.sceneDur;
            const v = Number(sl.value);
            videoConfig.sceneDurations = videoConfig.sceneDurations || {};
            videoConfig.sceneDurations[cid] = v;
            const ro = inspectorBody.querySelector(`[data-dur-readout="${CSS.escape(cid)}"]`);
            if (ro) ro.textContent = `${v.toFixed(1)}s`;
            refreshStudioState({ rebuildTl: true, coalesceKey: `dur:${cid}` });
          };
        });
        inspectorBody.querySelectorAll('[data-dur-reset]').forEach(btn => {
          btn.onclick = (e) => {
            e.stopPropagation();
            const cid = btn.dataset.durReset;
            if (videoConfig.sceneDurations) delete videoConfig.sceneDurations[cid];
            renderScenesDrawer();
            refreshStudioState({ rebuildTl: true });
          };
        });

        const renderReasonRows = () => {
          const listEl = inspectorBody.querySelector('#gvsReasonsList');
          if (!listEl) return;
          const reasons = videoConfig.overrides.reasons || [];
          listEl.innerHTML = reasons.map((r, idx) => `
            <div style="display:flex;gap:6px;align-items:center;">
              <input type="text" class="nle-input" data-reason-idx="${idx}" maxlength="110" value="${escapeHtml(r)}" placeholder="Reason #${idx + 1}">
              <button type="button" class="nle-btn-icon" data-reason-del="${idx}" title="Remove">✕</button>
            </div>
          `).join('');
          listEl.querySelectorAll('[data-reason-idx]').forEach(inp => {
            inp.oninput = () => {
              videoConfig.overrides.reasons[Number(inp.dataset.reasonIdx)] = inp.value;
              refreshStudioState({ rebuildTl: false });
            };
          });
          listEl.querySelectorAll('[data-reason-del]').forEach(btn => {
            btn.onclick = () => {
              videoConfig.overrides.reasons.splice(Number(btn.dataset.reasonDel), 1);
              renderReasonRows();
              refreshStudioState();
            };
          });
        };
        renderReasonRows();

        inspectorBody.querySelectorAll('[data-expand-scene]').forEach(row => {
          row.onclick = (e) => {
            if (e.target.closest('.nle-switch')) return;
            const item = row.closest('.nle-scene-item');
            if (!item.classList.contains('active')) return;
            const wasOpen = item.classList.contains('expanded');
            inspectorBody.querySelectorAll('.nle-scene-item.expanded').forEach(el => el.classList.remove('expanded'));
            expandedSceneKey = wasOpen ? null : item.dataset.sceneKey;
            if (!wasOpen) item.classList.add('expanded');
            if (item.dataset.sceneJump) jumpToSceneType(item.dataset.sceneJump);
          };
        });

        inspectorBody.querySelectorAll('[data-toggle-scene]').forEach(chk => {
          chk.onchange = async () => {
            const key = chk.dataset.toggleScene;
            videoConfig.sceneToggles[key] = chk.checked;
            const item = chk.closest('.nle-scene-item');
            item.classList.toggle('active', chk.checked);
            const snipEl = item.querySelector('.nle-scene-snippet');
            if (snipEl) snipEl.textContent = chk.checked ? (item.dataset.activeSnippet || 'Included in video') : 'Hidden (off)';
            inspectorBody.querySelectorAll('.nle-scene-item.expanded').forEach(el => el.classList.remove('expanded'));
            expandedSceneKey = chk.checked ? key : null;
            if (chk.checked) {
              item.classList.add('expanded');
              item.scrollIntoView({ block: 'nearest' });
            }
            await refreshStudioState({ rebuildTl: true, ensureMedia: chk.checked });
            if (chk.checked && item.dataset.sceneJump) jumpToSceneType(item.dataset.sceneJump);
          };
        });

        inspectorBody.querySelectorAll('[data-ov]').forEach(el => {
          el.onfocus = () => {
            const item = el.closest('.nle-scene-item');
            if (item?.dataset.sceneJump) jumpToSceneType(item.dataset.sceneJump);
          };
          el.oninput = () => {
            videoConfig.overrides[el.dataset.ov] = el.value;
            refreshStudioState({ rebuildTl: el.tagName === 'TEXTAREA', coalesceKey: `ov:${el.dataset.ov}` });
          };
        });

        inspectorBody.querySelectorAll('#gvsScenePhotoLayout [data-photo-layout]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.photoLayout = btn.dataset.photoLayout;
            inspectorBody.querySelectorAll('#gvsScenePhotoLayout [data-photo-layout]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState();
            jumpToSceneType('photoHero');
          };
        });

        inspectorBody.querySelectorAll('#gvsEmblemGroup [data-emblem]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.overrides.emblem = btn.dataset.emblem;
            inspectorBody.querySelectorAll('#gvsEmblemGroup [data-emblem]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState({ rebuildTl: false });
            jumpToSceneType('intro');
          };
        });

        const petalsChk = inspectorBody.querySelector('#gvsShowIntroPetals');
        if (petalsChk) {
          petalsChk.onchange = () => {
            videoConfig.overrides.showIntroPetals = petalsChk.checked;
            refreshStudioState({ rebuildTl: false });
            jumpToSceneType('intro');
          };
        }

        const addReasonBtn = inspectorBody.querySelector('#gvsAddReasonBtn');
        if (addReasonBtn) {
          addReasonBtn.onclick = () => {
            if (videoConfig.overrides.reasons.length >= 6) return;
            videoConfig.overrides.reasons.push('Every moment with you is special ✨');
            renderReasonRows();
            refreshStudioState();
            jumpToSceneType('reasons');
          };
        }

        inspectorBody.querySelectorAll('#gvsCakeStyleGroup [data-cake]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.overrides.cakeStyleId = btn.dataset.cake;
            inspectorBody.querySelectorAll('#gvsCakeStyleGroup [data-cake]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState({ rebuildTl: false });
            jumpToSceneType('cake');
          };
        });

        const bouquetSel = inspectorBody.querySelector('#gvsBouquetSelect');
        if (bouquetSel) {
          bouquetSel.onchange = async () => {
            videoConfig.overrides.bouquetId = bouquetSel.value;
            const prevImg = inspectorBody.querySelector('#gvsBouquetPreviewImg');
            const codeLbl = inspectorBody.querySelector('#gvsBouquetCodeLabel');
            if (prevImg) prevImg.src = `/assets/flowers/${bouquetSel.value}.png`;
            if (codeLbl) codeLbl.textContent = bouquetSel.value;
            await refreshStudioState({ rebuildTl: false, ensureMedia: true });
            jumpToSceneType('bouquet');
          };
        }

        const balloonInp = inspectorBody.querySelector('#gvsBalloonWordsInput');
        if (balloonInp) {
          balloonInp.onfocus = () => jumpToSceneType('balloons');
          balloonInp.oninput = () => {
            const parsed = balloonInp.value.split(',').map(s => s.trim()).filter(Boolean).slice(0, 6);
            videoConfig.overrides.balloonWords = parsed.length ? parsed : ['You', 'Are', 'Special'];
            refreshStudioState({ rebuildTl: false });
          };
        }

        inspectorBody.querySelectorAll('#gvsFinaleArtGroup [data-final-url]').forEach(btn => {
          btn.onclick = async () => {
            videoConfig.overrides.finalMediaUrl = btn.dataset.finalUrl;
            inspectorBody.querySelectorAll('#gvsFinaleArtGroup [data-final-url]').forEach(b => b.classList.toggle('active', b === btn));
            await refreshStudioState({ rebuildTl: false, ensureMedia: true });
            jumpToSceneType('finale');
          };
        });

        const qrToggle = inspectorBody.querySelector('#gvsShowOutroQr');
        if (qrToggle) {
          qrToggle.onchange = () => {
            videoConfig.overrides.showOutroQr = qrToggle.checked;
            refreshStudioState({ rebuildTl: false });
            jumpToSceneType('outro');
          };
        }
      }

      function renderMediaDrawer() {
        const photos = videoConfig.overrides.photos || [];
        if (selectedPhotoIdx >= photos.length) selectedPhotoIdx = Math.max(0, photos.length - 1);

        inspectorBody.innerHTML = `
          <div>
            <div class="nle-sec-label">Upload Photos (${photos.length} / 20)</div>
            <label class="nle-dropzone" for="gvsMediaUploadInput">
              <i class="fas fa-cloud-arrow-up"></i>
              <span>Add Photos from Device</span>
            </label>
            <input type="file" id="gvsMediaUploadInput" accept="image/*" multiple style="display:none;">
          </div>

          <div>
            <div class="nle-sec-label">Tap Photo to Caption or Reorder</div>
            <div class="nle-media-grid" id="gvsMediaGrid">
              ${photos.length ? photos.map((p, i) => `
                <div class="nle-media-tile ${i === selectedPhotoIdx ? 'selected' : ''}" data-pick-photo="${i}">
                  <img src="${escapeHtml(p.url)}" alt="Photo ${i + 1}">
                  <span class="nle-media-badge">#${i + 1}</span>
                  <button type="button" class="nle-media-del" data-del-photo="${i}" title="Delete">&times;</button>
                </div>
              `).join('') : '<div style="grid-column:1/-1;font-size:0.78rem;color:var(--nle-muted);padding:12px 0;">No photos selected yet.</div>'}
            </div>
          </div>

          ${photos.length ? `
            <div class="nle-card">
              <div class="nle-field-lbl">Caption for Photo #${selectedPhotoIdx + 1}</div>
              <input type="text" class="nle-input" id="gvsMediaCapInp" maxlength="80" placeholder="Add a short caption..." value="${escapeHtml(photos[selectedPhotoIdx]?.caption || '')}">
              <div style="display:flex;gap:8px;justify-content:space-between;">
                <button type="button" class="nle-pill" id="gvsMediaMoveLeft" ${selectedPhotoIdx === 0 ? 'disabled' : ''}>← Move Earlier</button>
                <button type="button" class="nle-pill" id="gvsMediaMoveRight" ${selectedPhotoIdx === photos.length - 1 ? 'disabled' : ''}>Move Later →</button>
              </div>
            </div>
          ` : ''}

          <div>
            <div class="nle-sec-label">Photo Animation Style</div>
            <div class="nle-card">
              <div class="nle-chip-row" id="gvsMediaLayoutRow">
                ${PHOTO_LAYOUT_CHOICES.map(([id, lbl]) => `<button type="button" class="nle-pill ${videoConfig.photoLayout === id ? 'active' : ''}" data-photo-layout="${id}">${lbl}</button>`).join('')}
              </div>
            </div>
          </div>
        `;

        const upInp = inspectorBody.querySelector('#gvsMediaUploadInput');
        if (upInp) {
          upInp.onchange = async () => {
            const files = Array.from(upInp.files || []).slice(0, 20 - photos.length);
            if (!files.length) return;
            for (const f of files) {
              const url = await compressImageFileToDataUrl(f, 1280);
              photos.push({ url, caption: `Moment #${photos.length + 1}`, sourceFeature: 'custom' });
            }
            selectedPhotoIdx = photos.length - 1;
            videoConfig.sceneToggles.photos = true;
            upInp.value = '';
            renderMediaDrawer();
            await refreshStudioState({ rebuildTl: true, ensureMedia: true });
            jumpToSceneType('photoHero');
          };
        }

        inspectorBody.querySelectorAll('[data-pick-photo]').forEach(tile => {
          tile.onclick = (e) => {
            if (e.target.closest('[data-del-photo]')) return;
            selectedPhotoIdx = Number(tile.dataset.pickPhoto);
            renderMediaDrawer();
          };
        });
        inspectorBody.querySelectorAll('[data-del-photo]').forEach(btn => {
          btn.onclick = async (e) => {
            e.stopPropagation();
            photos.splice(Number(btn.dataset.delPhoto), 1);
            renderMediaDrawer();
            await refreshStudioState({ rebuildTl: true });
          };
        });

        const capInp = inspectorBody.querySelector('#gvsMediaCapInp');
        if (capInp) {
          capInp.onfocus = () => jumpToSceneType('photoHero');
          capInp.oninput = () => {
            if (photos[selectedPhotoIdx]) {
              photos[selectedPhotoIdx].caption = capInp.value;
              refreshStudioState({ rebuildTl: false });
            }
          };
        }
        const mvL = inspectorBody.querySelector('#gvsMediaMoveLeft');
        const mvR = inspectorBody.querySelector('#gvsMediaMoveRight');
        if (mvL) {
          mvL.onclick = () => {
            if (selectedPhotoIdx > 0) {
              [photos[selectedPhotoIdx - 1], photos[selectedPhotoIdx]] = [photos[selectedPhotoIdx], photos[selectedPhotoIdx - 1]];
              selectedPhotoIdx--;
              renderMediaDrawer();
              refreshStudioState();
            }
          };
        }
        if (mvR) {
          mvR.onclick = () => {
            if (selectedPhotoIdx < photos.length - 1) {
              [photos[selectedPhotoIdx], photos[selectedPhotoIdx + 1]] = [photos[selectedPhotoIdx + 1], photos[selectedPhotoIdx]];
              selectedPhotoIdx++;
              renderMediaDrawer();
              refreshStudioState();
            }
          };
        }
        inspectorBody.querySelectorAll('#gvsMediaLayoutRow [data-photo-layout]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.photoLayout = btn.dataset.photoLayout;
            inspectorBody.querySelectorAll('#gvsMediaLayoutRow [data-photo-layout]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState();
            jumpToSceneType('photoHero');
          };
        });
      }

      function renderTextDrawer() {
        const ov = videoConfig.overrides;
        inspectorBody.innerHTML = `
          <div>
            <div class="nle-sec-label">Title Card</div>
            <div class="nle-card">
              <div class="nle-grid-2">
                <div><div class="nle-field-lbl">Recipient Name</div><input type="text" class="nle-input" data-txt-ov="recipientName" data-jump="intro" maxlength="48" value="${escapeHtml(ov.recipientName)}"></div>
                <div><div class="nle-field-lbl">From / Sender</div><input type="text" class="nle-input" data-txt-ov="senderName" data-jump="intro" maxlength="42" value="${escapeHtml(ov.senderName)}"></div>
              </div>
              <div><div class="nle-field-lbl">Subtitle Label</div><input type="text" class="nle-input" data-txt-ov="occasionLabel" data-jump="intro" maxlength="38" value="${escapeHtml(ov.occasionLabel)}"></div>
            </div>
          </div>

          <div>
            <div class="nle-sec-label">Messages, Story &amp; Letter</div>
            <div class="nle-card">
              <div><div class="nle-field-lbl">Opening Message / Wishes</div><textarea class="nle-textarea" data-txt-ov="openingSubtitle" data-jump="openingMsg" maxlength="260">${escapeHtml(ov.openingSubtitle)}</textarea></div>
              <div><div class="nle-field-lbl">Story Card Title</div><input type="text" class="nle-input" data-txt-ov="storyTitle" data-jump="story" maxlength="48" value="${escapeHtml(ov.storyTitle || 'Our Story')}"></div>
              <div><div class="nle-field-lbl">Personal Story</div><textarea class="nle-textarea" data-txt-ov="storyText" data-jump="story" maxlength="440" placeholder="Your personal story...">${escapeHtml(ov.storyText || '')}</textarea></div>
              <div><div class="nle-field-lbl">Love Letter Greeting</div><input type="text" class="nle-input" data-txt-ov="letterSalutation" data-jump="letter" maxlength="64" value="${escapeHtml(ov.letterSalutation)}"></div>
              <div><div class="nle-field-lbl">Love Letter Message</div><textarea class="nle-textarea" data-txt-ov="letterText" data-jump="letter" maxlength="440">${escapeHtml(ov.letterText)}</textarea></div>
              <div><div class="nle-field-lbl">Letter Sign-off</div><input type="text" class="nle-input" data-txt-ov="letterSignoff" data-jump="letter" maxlength="64" value="${escapeHtml(ov.letterSignoff)}"></div>
            </div>
          </div>

          <div>
            <div class="nle-sec-label">Celebration &amp; Closing</div>
            <div class="nle-card">
              <div><div class="nle-field-lbl">Cake Wish</div><input type="text" class="nle-input" data-txt-ov="cakeWish" data-jump="cake" maxlength="90" value="${escapeHtml(ov.cakeWish)}"></div>
              <div><div class="nle-field-lbl">Finale Closing Wish</div><textarea class="nle-textarea" data-txt-ov="finalText" data-jump="finale" maxlength="240">${escapeHtml(ov.finalText)}</textarea></div>
              <div><div class="nle-field-lbl">End Card Headline</div><input type="text" class="nle-input" data-txt-ov="outroTitle" data-jump="outro" maxlength="64" value="${escapeHtml(ov.outroTitle)}"></div>
            </div>
          </div>
        `;

        inspectorBody.querySelectorAll('[data-txt-ov]').forEach(el => {
          el.onfocus = () => {
            if (el.dataset.jump) jumpToSceneType(el.dataset.jump);
          };
          el.oninput = () => {
            videoConfig.overrides[el.dataset.txtOv] = el.value;
            refreshStudioState({ rebuildTl: el.tagName === 'TEXTAREA', coalesceKey: `ov:${el.dataset.txtOv}` });
          };
        });
      }

      function renderAudioDrawer() {
        const au = videoConfig.audio;
        const hasSiteAudio = Boolean(baseStory.audio?.musicUrl);
        const hasVoiceNote = Boolean(baseStory.audio?.voiceNoteUrl);
        const synthTracks = [
          ['synth-birthday', '🎹 Birthday Joy'],
          ['synth-proposal', '🎻 Romantic'],
          ['synth-anniversary', '🥂 Warm Sunset'],
          ['synth-wedding', '✨ Vows'],
          ['synth-festival', '🪔 Festive'],
          ['synth-sorry', '🌧️ Soft Piano'],
          ['synth-thankyou', '🌻 Acoustic']
        ];

        inspectorBody.innerHTML = `
          <div>
            <div class="nle-sec-label">Soundtrack Choice</div>
            <div class="nle-card">
              <div class="nle-inline-row">
                <span>Music Track</span>
                <button type="button" class="nle-pill" id="gvsAuditionBtn">${isAuditioning ? '⏹ Stop' : '▶ Listen'}</button>
              </div>
              <div class="nle-chip-row" id="gvsTrackModeGroup">
                <button type="button" class="nle-pill ${au.trackMode === 'auto' ? 'active' : ''}" data-track-mode="auto">✨ Auto Match</button>
                ${hasSiteAudio ? `<button type="button" class="nle-pill ${au.trackMode === 'website' ? 'active' : ''}" data-track-mode="website">💿 Website Song</button>` : ''}
                <button type="button" class="nle-pill ${au.trackMode === 'birthday-mp3' ? 'active' : ''}" data-track-mode="birthday-mp3">🎂 Birthday MP3</button>
                <button type="button" class="nle-pill ${au.trackMode === 'mute' ? 'active' : ''}" data-track-mode="mute">🔇 No Music</button>
              </div>
              <div class="nle-field-lbl" style="margin-top:4px;">Studio Instrumental Moods</div>
              <div class="nle-chip-row" id="gvsSynthGroup">
                ${synthTracks.map(([id, lbl]) => `<button type="button" class="nle-pill ${au.trackMode === id ? 'active' : ''}" data-track-mode="${id}">${lbl}</button>`).join('')}
              </div>
              <label class="nle-dropzone" for="gvsCustomAudioInput" style="margin-top:4px;">
                <i class="fas fa-music"></i>
                <span>${au.customMusicName ? escapeHtml(au.customMusicName) : 'Upload MP3 / WAV Track'}</span>
              </label>
              <input type="file" id="gvsCustomAudioInput" accept="audio/*" style="display:none;">
            </div>
          </div>

          <div>
            <div class="nle-sec-label">Audio Mixer</div>
            <div class="nle-card">
              <div class="nle-range-row">
                <span>Music Vol</span>
                <input type="range" id="gvsMusicVolSlider" min="0" max="1" step="0.05" value="${au.musicVolume ?? 0.7}">
                <span id="gvsMusicVolLabel">${Math.round((au.musicVolume ?? 0.7) * 100)}%</span>
              </div>
              <div class="nle-inline-row">
                <span>Voice Note ${hasVoiceNote ? '' : '(none)'}</span>
                ${switchHtml('gvsVoiceToggle', au.includeVoiceNote !== false && hasVoiceNote, !hasVoiceNote)}
              </div>
              <div class="nle-inline-row">
                <span>Transition Sound Effects</span>
                ${switchHtml('gvsSfxToggle', au.sfxEnabled !== false)}
              </div>
              <div class="nle-range-row">
                <span>SFX Vol</span>
                <input type="range" id="gvsSfxVolSlider" min="0" max="0.5" step="0.02" value="${au.sfxVolume ?? 0.22}">
                <span id="gvsSfxVolLabel">${Math.round(((au.sfxVolume ?? 0.22) / 0.5) * 100)}%</span>
              </div>
            </div>
          </div>

          <div>
            <div class="nle-sec-label">Track Envelope &amp; Timing</div>
            <div class="nle-card">
              <div class="nle-range-row">
                <span>Fade In</span>
                <input type="range" id="gvsFadeInSlider" min="0" max="6" step="0.2" value="${au.fadeInSec ?? 1.1}">
                <span id="gvsFadeInLabel">${(au.fadeInSec ?? 1.1).toFixed(1)}s</span>
              </div>
              <div class="nle-range-row">
                <span>Fade Out</span>
                <input type="range" id="gvsFadeOutSlider" min="0" max="6" step="0.2" value="${au.fadeOutSec ?? 2.0}">
                <span id="gvsFadeOutLabel">${(au.fadeOutSec ?? 2.0).toFixed(1)}s</span>
              </div>
              <div class="nle-range-row">
                <span>Song Slip</span>
                <input type="range" id="gvsSlipSlider" min="0" max="45" step="0.5" value="${au.musicStartOffsetSec || 0}">
                <span id="gvsSlipLabel">+${(au.musicStartOffsetSec || 0).toFixed(1)}s</span>
              </div>
              <div class="nle-range-row">
                <span>Start Delay</span>
                <input type="range" id="gvsDelaySlider" min="0" max="10" step="0.2" value="${au.musicDelaySec || 0}">
                <span id="gvsDelayLabel">+${(au.musicDelaySec || 0).toFixed(1)}s</span>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
                <button type="button" class="nle-pill" id="gvsDrawerAddSfxBtn">✨ Add SFX @ Playhead</button>
                <button type="button" class="nle-pill" id="gvsResetAudioTimingBtn">↺ Reset Fades &amp; SFX</button>
              </div>
            </div>
          </div>
        `;

        const audBtn = inspectorBody.querySelector('#gvsAuditionBtn');
        const updateAudBtn = (playing) => {
          isAuditioning = playing;
          if (audBtn) audBtn.textContent = playing ? '⏹ Stop' : '▶ Listen';
        };

        inspectorBody.querySelectorAll('[data-track-mode]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.audio.trackMode = btn.dataset.trackMode;
            if (videoConfig.audio.trackMode !== 'mute') lastNonMuteTrack = videoConfig.audio.trackMode;
            previewSoundOn = videoConfig.audio.trackMode !== 'mute' || Boolean(activeStory.audio?.voiceNoteUrl);
            inspectorBody.querySelectorAll('[data-track-mode]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState({ rebuildTl: true });
            if (isAuditioning) {
              stopAudioPreviewSafe();
              updateAudBtn(false);
            }
          };
        });

        const customAudioInp = inspectorBody.querySelector('#gvsCustomAudioInput');
        if (customAudioInp) {
          customAudioInp.onchange = () => {
            const file = customAudioInp.files && customAudioInp.files[0];
            if (!file) return;
            const oldUrl = String(videoConfig.audio.customMusicUrl || '');
            if (oldUrl.startsWith('blob:')) {
              try { URL.revokeObjectURL(oldUrl); } catch (_) { }
            }
            videoConfig.audio.customMusicUrl = URL.createObjectURL(file);
            videoConfig.audio.customMusicName = file.name;
            videoConfig.audio.trackMode = 'custom';
            lastNonMuteTrack = 'custom';
            previewSoundOn = true;
            const span = customAudioInp.previousElementSibling.querySelector('span');
            if (span) span.textContent = file.name;
            inspectorBody.querySelectorAll('[data-track-mode]').forEach(b => b.classList.remove('active'));
            refreshStudioState({ rebuildTl: true });
          };
        }

        if (audBtn) {
          audBtn.onclick = async () => {
            if (isAuditioning) {
              stopAudioPreviewSafe();
              updateAudBtn(false);
              if (isPlaying && previewSoundOn && livePlayer) livePlayer.play(playTimeSec).then(updateSpeakerUi);
              return;
            }
            if (livePlayer) livePlayer.pause();
            updateAudBtn(true);
            await global.GreeterVideoAudio.previewAudioTrack({
              trackMode: videoConfig.audio.trackMode,
              musicUrl: activeStory.audio?.musicUrl || '',
              synthOccasion: activeStory.audio?.synthOccasion || activeStory.theme?.occasion || 'birthday',
              musicVolume: videoConfig.audio.musicVolume,
              onEnded: () => {
                updateAudBtn(false);
                if (isPlaying && previewSoundOn && livePlayer) livePlayer.play(playTimeSec).then(updateSpeakerUi);
              }
            });
          };
        }

        const mSlider = inspectorBody.querySelector('#gvsMusicVolSlider');
        const mLabel = inspectorBody.querySelector('#gvsMusicVolLabel');
        if (mSlider) {
          mSlider.oninput = () => {
            videoConfig.audio.musicVolume = Number(mSlider.value);
            if (mLabel) mLabel.textContent = `${Math.round(videoConfig.audio.musicVolume * 100)}%`;
            refreshStudioState({ rebuildTl: true });
          };
        }
        const vToggle = inspectorBody.querySelector('#gvsVoiceToggle');
        if (vToggle) {
          vToggle.onchange = () => {
            videoConfig.audio.includeVoiceNote = vToggle.checked;
            refreshStudioState({ rebuildTl: true });
          };
        }
        const sfxToggle = inspectorBody.querySelector('#gvsSfxToggle');
        if (sfxToggle) {
          sfxToggle.onchange = () => {
            videoConfig.audio.sfxEnabled = sfxToggle.checked;
            refreshStudioState({ rebuildTl: true });
          };
        }
        const sSlider = inspectorBody.querySelector('#gvsSfxVolSlider');
        const sLabel = inspectorBody.querySelector('#gvsSfxVolLabel');
        if (sSlider) {
          sSlider.oninput = () => {
            videoConfig.audio.sfxVolume = Number(sSlider.value);
            if (sLabel) sLabel.textContent = `${Math.round((videoConfig.audio.sfxVolume / 0.5) * 100)}%`;
            refreshStudioState({ rebuildTl: true, coalesceKey: 'au:sfxv' });
          };
        }

        const bindAuRange = (selId, lblId, field, prefix = '', suffix = 's', rebuild = false) => {
          const sl = inspectorBody.querySelector(selId);
          const lb = inspectorBody.querySelector(lblId);
          if (!sl) return;
          sl.oninput = () => {
            const val = Number(sl.value);
            videoConfig.audio[field] = val;
            if (lb) lb.textContent = `${prefix}${val.toFixed(1)}${suffix}`;
            syncMusicEnvelopeUi();
            refreshStudioState({ rebuildTl: rebuild, coalesceKey: `au:${field}` });
          };
        };
        bindAuRange('#gvsFadeInSlider', '#gvsFadeInLabel', 'fadeInSec');
        bindAuRange('#gvsFadeOutSlider', '#gvsFadeOutLabel', 'fadeOutSec');
        bindAuRange('#gvsSlipSlider', '#gvsSlipLabel', 'musicStartOffsetSec', '+');
        bindAuRange('#gvsDelaySlider', '#gvsDelayLabel', 'musicDelaySec', '+', 's', true);

        const drawerAddSfx = inspectorBody.querySelector('#gvsDrawerAddSfxBtn');
        if (drawerAddSfx) {
          drawerAddSfx.onclick = () => {
            const r = drawerAddSfx.getBoundingClientRect();
            openSfxPopoverAt(r.left + 110, r.top, null, playTimeSec);
          };
        }
        const resetAuTiming = inspectorBody.querySelector('#gvsResetAudioTimingBtn');
        if (resetAuTiming) {
          resetAuTiming.onclick = () => {
            videoConfig.audio.fadeInSec = 1.1;
            videoConfig.audio.fadeOutSec = 2.0;
            videoConfig.audio.musicStartOffsetSec = 0;
            videoConfig.audio.musicDelaySec = 0;
            videoConfig.audio.sfxEnabled = true;
            videoConfig.audio.customSfxCues = [];
            videoConfig.audio.sfxOverrides = {};
            renderAudioDrawer();
            refreshStudioState({ rebuildTl: true });
          };
        }
      }

      function renderFormatDrawer() {
        const { FONT_PRESETS } = global.GreeterVideoThemes;
        const readMult = Number(videoConfig.readingMultiplier) || 1.0;
        inspectorBody.innerHTML = `
          <div>
            <div class="nle-sec-label">Video Length &amp; Reading Speed</div>
            <div class="nle-grid-3" id="gvsPacingGroup">
              <button type="button" class="nle-choice-box ${videoConfig.pacing === 'quick' ? 'active' : ''}" data-pacing="quick"><span>⚡ Brisk</span><small>~28s · Status</small></button>
              <button type="button" class="nle-choice-box ${videoConfig.pacing === 'balanced' ? 'active' : ''}" data-pacing="balanced"><span>✨ Calm</span><small>~44s · Ideal</small></button>
              <button type="button" class="nle-choice-box ${videoConfig.pacing === 'full' ? 'active' : ''}" data-pacing="full"><span>📖 Story</span><small>~60s · Rich</small></button>
            </div>
          </div>

          <div>
            <div class="nle-sec-label">Text Dwell / Calm Pause</div>
            <div class="nle-grid-3" id="gvsReadSpeedGroup">
              <button type="button" class="nle-choice-box ${Math.abs(readMult - 1.0) < 0.08 ? 'active' : ''}" data-read-mult="1.0"><span>Normal</span><small>Natural pace</small></button>
              <button type="button" class="nle-choice-box ${Math.abs(readMult - 1.25) < 0.08 ? 'active' : ''}" data-read-mult="1.25"><span>Relaxed</span><small>+25% read time</small></button>
              <button type="button" class="nle-choice-box ${Math.abs(readMult - 1.5) < 0.08 ? 'active' : ''}" data-read-mult="1.5"><span>Unhurried</span><small>+50% read time</small></button>
            </div>
          </div>

          <div>
            <div class="nle-sec-label">Scene Transition Effect</div>
            <div class="nle-card">
              <div class="nle-chip-row" id="gvsTransitionGroup">
                ${TRANSITION_CHOICES.map(([id, lbl]) => `<button type="button" class="nle-pill ${videoConfig.transitionStyle === id ? 'active' : ''}" data-transition="${id}">${lbl}</button>`).join('')}
              </div>
            </div>
          </div>

          <div>
            <div class="nle-sec-label">Typography Pairing</div>
            <div class="nle-grid-2" id="gvsFontPresetGroup">
              ${Object.entries(FONT_PRESETS).map(([key, item]) => `
                <button type="button" class="nle-choice-box ${videoConfig.fontPreset === key ? 'active' : ''}" data-font-preset="${escapeHtml(key)}">
                  <span style="font-family:${escapeHtml(item.fontDisplay || 'Outfit, sans-serif')};">${escapeHtml(item.label)}</span>
                  <small>${key === 'auto' ? 'Matches website' : 'Display + Script'}</small>
                </button>
              `).join('')}
            </div>
          </div>

          <div>
            <div class="nle-sec-label">Export Resolution &amp; Frame Rate</div>
            <div class="nle-grid-3" id="gvsExportQualityGroup">
              ${EXPORT_QUALITY_CHOICES.map(([qid, qLbl, qSub]) => `
                <button type="button" class="nle-choice-box ${(videoConfig.exportQuality || '1080p30') === qid ? 'active' : ''}" data-export-quality="${qid}">
                  <span>${qLbl}</span>
                  <small>${qSub}</small>
                </button>
              `).join('')}
            </div>
          </div>
        `;

        inspectorBody.querySelectorAll('[data-pacing]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.pacing = btn.dataset.pacing;
            inspectorBody.querySelectorAll('[data-pacing]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState();
          };
        });
        inspectorBody.querySelectorAll('[data-read-mult]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.readingMultiplier = Number(btn.dataset.readMult) || 1.0;
            inspectorBody.querySelectorAll('[data-read-mult]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState();
          };
        });
        inspectorBody.querySelectorAll('[data-transition]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.transitionStyle = btn.dataset.transition;
            inspectorBody.querySelectorAll('[data-transition]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState({ rebuildTl: false });
          };
        });
        inspectorBody.querySelectorAll('[data-font-preset]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.fontPreset = btn.dataset.fontPreset;
            inspectorBody.querySelectorAll('[data-font-preset]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState({ rebuildTl: false });
          };
        });
        inspectorBody.querySelectorAll('[data-export-quality]').forEach(btn => {
          btn.onclick = () => {
            videoConfig.exportQuality = btn.dataset.exportQuality;
            inspectorBody.querySelectorAll('[data-export-quality]').forEach(b => b.classList.toggle('active', b === btn));
            refreshStudioState({ rebuildTl: false });
          };
        });
      }

      function renderActiveTab() {
        const info = DRAWER_INFO[currentTab] || DRAWER_INFO.themes;
        if (drawerTitleEl) drawerTitleEl.textContent = info.title;
        if (drawerHintEl) drawerHintEl.textContent = info.hint;

        document.querySelectorAll('[data-studio-tab]').forEach(btn => {
          const isSel = btn.dataset.studioTab === currentTab;
          btn.classList.toggle('active', isSel);
          btn.setAttribute('aria-selected', String(isSel));
        });

        if (currentTab === 'themes') renderThemesDrawer();
        else if (currentTab === 'effects') renderEffectsDrawer();
        else if (currentTab === 'scenes') {
          renderScenesDrawer();
          const exp = inspectorBody.querySelector('.nle-scene-item.expanded');
          if (exp) exp.scrollIntoView({ block: 'nearest' });
        }
        else if (currentTab === 'media') renderMediaDrawer();
        else if (currentTab === 'text') renderTextDrawer();
        else if (currentTab === 'audio') renderAudioDrawer();
        else if (currentTab === 'format') renderFormatDrawer();

        inspectorBody.classList.remove('animating');
        void inspectorBody.offsetWidth;
        inspectorBody.classList.add('animating');
      }

      document.querySelectorAll('[data-studio-tab]').forEach(btn => {
        btn.onclick = () => {
          setDrawerCollapsed(false);
          currentTab = btn.dataset.studioTab;
          renderActiveTab();
        };
      });

      resetBtn.onclick = async () => {
        stopAudioPreviewSafe();
        videoConfig = global.GreeterVideoThemes.createDefaultVideoConfig(baseStory, null);
        playTimeSec = 0;
        selectedPhotoIdx = 0;
        expandedSceneKey = null;
        renderActiveTab();
        await refreshStudioState({ rebuildTl: true, ensureMedia: true });
      };

      renderActiveTab();
      await refreshStudioState({ rebuildTl: true, ensureMedia: true });

      lastFrameTick = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.1, Math.max(0, (now - lastFrameTick) / 1000));
        lastFrameTick = now;
        if (resultVideo.style.display !== 'block' && renderState && isPlaying) {
          const dur = renderState.storyboard.totalDurationSec || 20;
          const synced = (previewSoundOn && !isAuditioning && livePlayer) ? livePlayer.getTimeSec() : null;
          let nextT = (typeof synced === 'number' && !Number.isNaN(synced))
            ? synced
            : (playTimeSec + dt * playbackRate);
          if (!loopPlayback && nextT >= dur - 0.03) {
            playTimeSec = dur;
            isPlaying = false;
            if (livePlayer) livePlayer.pause();
          } else {
            playTimeSec = nextT % dur;
          }
          renderSingleFrame(playTimeSec);
          updateTransportUi();
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);

      reEditBtn.onclick = () => {
        cleanupExportedMedia();
        lastFrameTick = performance.now();
        isPlaying = true;
        if (livePlayer && previewSoundOn) livePlayer.play(playTimeSec).then(updateSpeakerUi);
        updateTransportUi();
        stageCaptionText.textContent = `Live Preview · ${renderState.dims.width}×${renderState.dims.height} · 30fps`;
      };

      cancelExportBtn.onclick = () => {
        if (activeAbort) activeAbort.abort();
        progressBox.style.display = 'none';
        exportBtn.disabled = false;
        if (isPlaying && previewSoundOn && livePlayer) livePlayer.play(playTimeSec).then(updateSpeakerUi);
      };

      exportBtn.onclick = async () => {
        if (!renderState) return;
        stopAudioPreviewSafe();
        if (livePlayer) livePlayer.pause();
        isAuditioning = false;

        if (activeAbort) activeAbort.abort();
        activeAbort = new AbortController();

        exportBtn.disabled = true;
        progressBox.style.display = 'flex';
        const setProg = (frac, msg) => {
          const pct = Math.max(0, Math.min(100, Math.round(frac * 100)));
          progressPct.textContent = `${pct}%`;
          progressFill.style.width = `${pct}%`;
          progressMsg.textContent = msg;
        };

        try {
          activeStory = global.GreeterVideoThemes.applyVideoConfigToStory(baseStory, videoConfig);
          await global.GreeterVideoRenderer.ensureAssetsForStory(activeStory, assets);
          renderState = global.GreeterVideoRenderer.createRenderState(activeStory, {
            aspect: videoConfig.aspect,
            pacing: videoConfig.pacing,
            assets
          });

          const isFullyMuted = videoConfig.audio.trackMode === 'mute' && !activeStory.audio.voiceNoteUrl && !activeStory.audio.sfxEnabled;
          setProg(0.03, 'Mixing soundtrack...');
          const audioMix = await global.GreeterVideoAudio.buildStoryAudioMix({
            durationSec: renderState.storyboard.totalDurationSec,
            story: activeStory,
            sfxCues: renderState.storyboard.sfxCues,
            muted: isFullyMuted
          });

          if (activeAbort.signal.aborted) return;

          let out = await encodeViaWebCodecs({ renderState, audioMix, exportQuality: videoConfig.exportQuality || '1080p30', onProgress: setProg, abortSignal: activeAbort.signal });
          if (!out) {
            setProg(0.08, 'Recording HD video...');
            out = await encodeViaMediaRecorder({ renderState, audioMix, onProgress: setProg, abortSignal: activeAbort.signal });
          }

          if (activeAbort.signal.aborted) return;
          setProg(1, 'Video ready!');

          const safeName = (activeStory.recipientName || 'surprise').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'surprise';
          const fileName = `thegreeter-${safeName}-${videoConfig.aspect.replace(':', 'x')}.${out.ext}`;
          activeBlobUrl = URL.createObjectURL(out.blob);
          activeExportFile = new File([out.blob], fileName, { type: out.mime });

          try {
            const pCan = document.createElement('canvas');
            pCan.width = previewCanvas.width;
            pCan.height = previewCanvas.height;
            const pCtx = pCan.getContext('2d');
            pCtx.save();
            pCtx.scale(0.5, 0.5);
            global.GreeterVideoRenderer.renderFrame(pCtx, Math.min(1.2, renderState.storyboard.totalDurationSec * 0.1), renderState);
            pCtx.restore();
            resultVideo.poster = pCan.toDataURL('image/jpeg', 0.85);
          } catch (_) { }

          previewCanvas.style.display = 'none';
          transportBar.style.display = 'none';
          resultVideo.muted = true;
          resultVideo.src = activeBlobUrl;
          resultVideo.style.display = 'block';
          resultVideo.play().catch(() => { });
          if (!isFullyMuted) {
            unmuteVideoBtn.style.display = 'inline-block';
            unmuteVideoBtn.textContent = '🔊 Unmute';
            unmuteVideoBtn.onclick = () => {
              resultVideo.muted = !resultVideo.muted;
              unmuteVideoBtn.textContent = resultVideo.muted ? '🔊 Unmute' : '🔇 Mute';
            };
          }

          const sizeMb = (out.blob.size / (1024 * 1024)).toFixed(1);
          const outW = out.width || renderState.dims.width;
          const outH = out.height || renderState.dims.height;
          stageCaptionText.textContent = `Ready · ${sizeMb} MB · ${out.ext.toUpperCase()} · ${outW}×${outH}`;
          dlLink.href = activeBlobUrl;
          dlLink.download = fileName;
          qs('#gvsDownloadLabel').textContent = `Download ${out.ext.toUpperCase()} (${sizeMb} MB)`;
          dlLink.style.display = 'inline-flex';
          reEditBtn.style.display = 'inline-flex';
          exportBtn.style.display = 'none';

          const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function' &&
            (!navigator.canShare || navigator.canShare({ files: [activeExportFile] }));
          if (canNativeShare) {
            shareBtn.style.display = 'inline-flex';
            shareBtn.onclick = async () => {
              try {
                await navigator.share({
                  files: [activeExportFile],
                  title: `${activeStory.recipientName}'s Surprise Video`,
                  text: `Made with ❤️ on ${activeStory.shareUrl}`
                });
              } catch (_) { }
            };
          } else {
            shareBtn.style.display = 'none';
          }

          progressBox.style.display = 'none';
        } catch (err) {
          if (err && err.message === 'CANCELLED') return;
          console.error('[GreeterVideoStudio] Render failed:', err);
          progressMsg.textContent = `Error: ${err?.message || 'Render failed. Please retry.'}`;
          progressPct.textContent = '!';
        } finally {
          exportBtn.disabled = false;
        }
      };

      window.addEventListener('beforeunload', () => {
        if (rafId) cancelAnimationFrame(rafId);
        stopAudioPreviewSafe();
        if (livePlayer) livePlayer.dispose();
      });
    } catch (err) {
      console.error('[GreeterVideoStudio] Init failed:', err);
      const mainEl = qs('.nle-main');
      if (mainEl) mainEl.style.display = 'none';
      if (projectNameEl) projectNameEl.textContent = 'Dashboard Required';
      if (projectSubEl) projectSubEl.textContent = 'TheGreeter Studio';
      if (exportBtn) exportBtn.disabled = true;
      errorMsg.textContent = err?.message || 'Open a Pro+ website from your Dashboard to use Video Studio.';
      errorBox.style.display = 'flex';
      stageCaptionText.textContent = 'Unable to load website';
      inspectorBody.innerHTML = `<div class="nle-skeleton">${escapeHtml(errorMsg.textContent)}</div>`;
    }
  }

  document.addEventListener('DOMContentLoaded', initDedicatedStudio);
})(typeof window !== 'undefined' ? window : globalThis);
