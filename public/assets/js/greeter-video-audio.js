/**
 * Greeter Studio Web Audio Mixer & Occasion Soundtrack Synthesizer
 * Mixes user background music, voice notes (with smooth ducking), synced scene SFX,
 * and lush procedural ambient film scores via OfflineAudioContext (48kHz stereo).
 */
(function (global) {
  'use strict';

  const SAMPLE_RATE = 48000;

  function resolveApiBase() {
    if (typeof window !== 'undefined' && window.APP_CONFIG && window.APP_CONFIG.API_BASE_URL) {
      return window.APP_CONFIG.API_BASE_URL;
    }
    if (typeof window !== 'undefined' && window.location) {
      return window.location.origin;
    }
    return '';
  }

  function toProxyUrl(rawUrl) {
    if (!rawUrl || rawUrl.startsWith('/') || rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) return rawUrl;
    try {
      const parsed = new URL(rawUrl, window.location.origin);
      if (parsed.origin === window.location.origin) return rawUrl;
    } catch (_) { }
    return `${resolveApiBase()}/api/media-proxy?url=${encodeURIComponent(rawUrl)}`;
  }

  const rawAudioCache = new Map();

  async function fetchAudioArrayBuffer(url) {
    if (!url) return null;
    if (rawAudioCache.has(url)) {
      return rawAudioCache.get(url);
    }

    let result = null;
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (res.ok) result = await res.arrayBuffer();
    } catch (_) { }

    // Retry via same-origin R2 media proxy if R2 CORS blocked direct fetch
    if (!result) {
      try {
        const proxied = toProxyUrl(url);
        if (proxied && proxied !== url) {
          const res2 = await fetch(proxied);
          if (res2.ok) result = await res2.arrayBuffer();
        }
      } catch (_) { }
    }

    if (result && result.byteLength >= 64 && !url.startsWith('blob:')) {
      if (rawAudioCache.size > 24) {
        const firstKey = rawAudioCache.keys().next().value;
        rawAudioCache.delete(firstKey);
      }
      rawAudioCache.set(url, result);
    }
    return result;
  }

  async function decodeUrlToBuffer(ctx, url) {
    const ab = await fetchAudioArrayBuffer(url);
    if (!ab || ab.byteLength < 64) return null;
    try {
      return await ctx.decodeAudioData(ab.slice(0));
    } catch (_) {
      return null;
    }
  }

  // Musical progressions per occasion (MIDI note numbers)
  const SCORE_PROFILES = {
    birthday: {
      tempo: 100,
      chords: [
        [60, 64, 67, 71, 74], // Cmaj9
        [55, 62, 67, 71, 74], // G6
        [57, 64, 67, 72, 76], // Am7
        [53, 60, 65, 69, 72]  // Fmaj7
      ],
      melody: [72, 76, 79, 74, 72, 71, 69, 72, 76, 79, 84, 83, 79, 76, 74, 72]
    },
    proposal: {
      tempo: 76,
      chords: [
        [53, 60, 65, 69, 72], // Fmaj7
        [55, 62, 67, 71, 74], // G6
        [52, 59, 64, 67, 74], // Em7
        [57, 64, 69, 72, 76]  // Am7
      ],
      melody: [76, 79, 81, 79, 76, 74, 72, 74, 76, 79, 83, 81, 79, 76, 74, 72]
    },
    anniversary: {
      tempo: 78,
      chords: [
        [58, 65, 70, 74, 77], // Bbmaj7
        [53, 60, 65, 69, 72], // Fmaj7
        [55, 62, 67, 70, 74], // Gm7
        [57, 64, 69, 72, 76]  // Am7
      ],
      melody: [74, 77, 81, 79, 77, 74, 72, 74, 77, 81, 82, 81, 77, 74, 72, 70]
    },
    wedding: {
      tempo: 74,
      chords: [
        [53, 60, 65, 69, 72],
        [55, 62, 67, 71, 74],
        [57, 64, 69, 72, 76],
        [60, 64, 67, 71, 74]
      ],
      melody: [72, 74, 76, 79, 81, 79, 76, 74, 72, 76, 79, 84, 83, 79, 76, 74]
    },
    festival: {
      tempo: 94,
      chords: [
        [62, 66, 69, 73, 76], // Dmaj9
        [57, 64, 69, 73, 76], // A6
        [59, 66, 71, 74, 78], // Bm7
        [55, 62, 67, 71, 74]  // Gmaj7
      ],
      melody: [74, 78, 81, 86, 85, 81, 78, 76, 74, 78, 81, 83, 81, 78, 76, 74]
    },
    sorry: {
      tempo: 68,
      chords: [
        [50, 57, 62, 65, 69], // Dm7
        [58, 65, 70, 74, 77], // Bbmaj7
        [53, 60, 65, 69, 72], // Fmaj7
        [60, 64, 67, 71, 74]  // Cmaj7
      ],
      melody: [72, 74, 77, 76, 72, 69, 65, 69, 72, 74, 77, 79, 77, 74, 72, 69]
    },
    thankyou: {
      tempo: 88,
      chords: [
        [55, 62, 67, 71, 74], // Gmaj9
        [62, 66, 69, 74, 78], // Dmaj7
        [52, 59, 64, 67, 71], // Em7
        [60, 64, 67, 71, 74]  // Cmaj9
      ],
      melody: [74, 76, 79, 83, 81, 79, 76, 74, 71, 74, 76, 79, 78, 74, 76, 79]
    }
  };

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function scheduleSynthesizedScore(ctx, destination, durationSec, occasion) {
    const profile = SCORE_PROFILES[occasion] || SCORE_PROFILES.birthday;
    const beatSec = 60 / profile.tempo;
    const barSec = beatSec * 4;

    // Warm stereo echo bus for lush spatial depth
    const masterFilter = ctx.createBiquadFilter();
    masterFilter.type = 'lowpass';
    masterFilter.frequency.value = 3800;
    masterFilter.Q.value = 0.7;
    masterFilter.connect(destination);

    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.value = beatSec * 0.75;
    delayR.delayTime.value = beatSec * 0.5;
    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.28;
    fbR.gain.value = 0.26;
    const delayMerge = ctx.createChannelMerger(2);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.30;

    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);
    delayL.connect(delayMerge, 0, 0);
    delayR.connect(delayMerge, 0, 1);
    delayMerge.connect(wetGain);
    wetGain.connect(masterFilter);

    const sendToBus = (node, panVal) => {
      const panner = ctx.createStereoPanner();
      panner.pan.value = panVal;
      node.connect(panner);
      panner.connect(masterFilter);
      panner.connect(panVal <= 0 ? delayL : delayR);
    };

    const totalBars = Math.ceil(durationSec / barSec);
    for (let bar = 0; bar < totalBars; bar++) {
      const t0 = bar * barSec;
      if (t0 >= durationSec) break;
      const chord = profile.chords[bar % profile.chords.length];

      // 1. Lush warm pad (detuned triangle/sine layer)
      chord.slice(0, 4).forEach((midi, idx) => {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = 'sine';
        osc2.type = 'triangle';
        const freq = midiToFreq(midi);
        osc1.frequency.value = freq;
        osc2.frequency.value = freq * 1.0025;

        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.value = 920;

        const g = ctx.createGain();
        const endT = Math.min(durationSec, t0 + barSec + 0.35);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.042, t0 + 0.55);
        g.gain.setValueAtTime(0.038, Math.max(t0 + 0.6, endT - 0.5));
        g.gain.exponentialRampToValueAtTime(0.0001, endT);

        osc1.connect(lpf);
        osc2.connect(lpf);
        lpf.connect(g);
        sendToBus(g, (idx - 1.5) * 0.22);
        osc1.start(t0);
        osc2.start(t0);
        osc1.stop(endT + 0.05);
        osc2.stop(endT + 0.05);
      });

      // 2. Warm sub bass root note
      const bassOsc = ctx.createOscillator();
      bassOsc.type = 'sine';
      bassOsc.frequency.value = midiToFreq(chord[0] - 12);
      const bassG = ctx.createGain();
      const bassEnd = Math.min(durationSec, t0 + barSec);
      bassG.gain.setValueAtTime(0.0001, t0);
      bassG.gain.exponentialRampToValueAtTime(0.11, t0 + 0.08);
      bassG.gain.exponentialRampToValueAtTime(0.0001, bassEnd);
      bassOsc.connect(bassG);
      bassG.connect(masterFilter);
      bassOsc.start(t0);
      bassOsc.stop(bassEnd + 0.05);

      // 3. Electric piano / Rhodes arpeggiated notes across 8 eighth-notes per bar
      for (let step = 0; step < 8; step++) {
        const noteTime = t0 + step * (beatSec * 0.5);
        if (noteTime >= durationSec - 0.25) break;
        const noteMidi = chord[step % chord.length];
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        osc.type = 'sine';
        over.type = 'sine';
        const f = midiToFreq(noteMidi);
        osc.frequency.value = f;
        over.frequency.value = f * 2;

        const g = ctx.createGain();
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.018, noteTime);
        og.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.18);

        const rel = Math.min(durationSec, noteTime + beatSec * 1.45);
        g.gain.setValueAtTime(0.0001, noteTime);
        g.gain.exponentialRampToValueAtTime(0.058, noteTime + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, rel);

        osc.connect(g);
        over.connect(og);
        og.connect(g);
        sendToBus(g, ((step % 4) - 1.5) * 0.25);

        osc.start(noteTime);
        over.start(noteTime);
        osc.stop(rel + 0.05);
        over.stop(rel + 0.05);
      }

      // 4. Delicate celesta / chime melody on beats 1 & 3
      for (let mStep = 0; mStep < 4; mStep++) {
        const mt = t0 + mStep * beatSec;
        if (mt >= durationSec - 0.4) break;
        const melIdx = (bar * 4 + mStep) % profile.melody.length;
        const melMidi = profile.melody[melIdx];
        if (mStep % 2 === 1 && bar % 2 === 0) continue; // breathing space

        const bell = ctx.createOscillator();
        bell.type = 'sine';
        bell.frequency.value = midiToFreq(melMidi);
        const bg = ctx.createGain();
        const bellEnd = Math.min(durationSec, mt + beatSec * 1.8);
        bg.gain.setValueAtTime(0.0001, mt);
        bg.gain.exponentialRampToValueAtTime(0.048, mt + 0.012);
        bg.gain.exponentialRampToValueAtTime(0.0001, bellEnd);

        bell.connect(bg);
        sendToBus(bg, (mStep % 2 === 0 ? -0.3 : 0.3));
        bell.start(mt);
        bell.stop(bellEnd + 0.05);
      }
    }
  }

  /**
   * Builds the complete stereo AudioBuffer (48kHz) synchronized to scene cues.
   * @param {Object} opts
   * @param {number} opts.durationSec
   * @param {Object} opts.story - Output from GreeterVideoThemes.extractStoryContent
   * @param {Array} opts.sfxCues - Array of { timeSec, url, gain }
   * @param {boolean} opts.muted
   * @returns {Promise<{ audioBuffer: AudioBuffer|null, sourceLabel: string }>}
   */
  async function buildStoryAudioMix({ durationSec, story, sfxCues = [], muted = false }) {
    const trackMode = story?.audio?.trackMode || 'auto';
    const synthOccasion = story?.audio?.synthOccasion || story?.theme?.occasion || 'birthday';
    const sfxAllowed = story?.audio?.sfxEnabled !== false && Array.isArray(sfxCues) && sfxCues.length > 0;
    const hasVoice = Boolean(story?.audio?.voiceNoteUrl);
    const musicMuted = muted || trackMode === 'mute' || synthOccasion === 'mute';

    if (muted || !durationSec || durationSec <= 0 || (musicMuted && !hasVoice && !sfxAllowed)) {
      return { audioBuffer: null, sourceLabel: 'Muted' };
    }

    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OfflineCtx) {
      return { audioBuffer: null, sourceLabel: 'Unavailable' };
    }

    const totalFrames = Math.ceil(durationSec * SAMPLE_RATE);
    const ctx = new OfflineCtx(2, totalFrames, SAMPLE_RATE);

    // Master dynamics compressor & fade envelope
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 12;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.18;

    const masterGain = ctx.createGain();
    // Crisp 80ms studio ramp on master so opening show-intro SFX hits cleanly with full punch
    const masterRamp = Math.min(0.08, durationSec * 0.05);
    const fadeOutSec = Math.max(0.08, Math.min(6.0, Number(story?.audio?.fadeOutSec ?? 2.0)));
    const fadeOutStart = Math.max(masterRamp + 0.4, durationSec - fadeOutSec);
    masterGain.gain.setValueAtTime(0.0001, 0);
    masterGain.gain.linearRampToValueAtTime(0.96, masterRamp);
    masterGain.gain.setValueAtTime(0.96, fadeOutStart);
    masterGain.gain.linearRampToValueAtTime(0.0001, durationSec);

    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Music bus (configurable musicDelaySec, fadeInSec, fadeOutSec, and voice-note ducking)
    const musicBus = ctx.createGain();
    const musicDelay = Math.max(0, Math.min(durationSec * 0.6, Number(story?.audio?.musicDelaySec) || 0));
    const musicFadeIn = Math.max(0.05, Math.min(6.0, Number(story?.audio?.fadeInSec ?? 1.1)));
    const musicStartOff = Math.max(0, Number(story?.audio?.musicStartOffsetSec) || 0);
    if (musicDelay > 0.02) {
      musicBus.gain.setValueAtTime(0.0001, 0);
      musicBus.gain.setValueAtTime(0.0001, musicDelay);
      musicBus.gain.linearRampToValueAtTime(1.0, Math.min(durationSec, musicDelay + musicFadeIn));
    } else {
      musicBus.gain.setValueAtTime(0.0001, 0);
      musicBus.gain.linearRampToValueAtTime(1.0, Math.min(durationSec, musicFadeIn));
    }
    const musicEndFadeStart = Math.max(musicDelay + musicFadeIn, durationSec - fadeOutSec);
    if (fadeOutSec > 0.12 && musicEndFadeStart < durationSec) {
      musicBus.gain.setValueAtTime(1.0, musicEndFadeStart);
      musicBus.gain.linearRampToValueAtTime(0.0001, durationSec);
    }
    musicBus.connect(compressor);

    const occasion = synthOccasion === 'mute' ? (story?.theme?.occasion || 'birthday') : synthOccasion;
    const targetVol = Math.max(0, Math.min(1.2, Number(story?.audio?.musicVolume ?? 0.7)));
    let sourceLabel = musicMuted ? 'No Background Music' : 'Synthesized Studio Score';

    if (!musicMuted && targetVol > 0.01) {
      // 1. Decode custom uploaded/preset music or auto fallback track
      let bgBuffer = null;
      if (story?.audio?.musicUrl && !trackMode.startsWith('synth-')) {
        bgBuffer = await decodeUrlToBuffer(ctx, story.audio.musicUrl);
        if (bgBuffer) {
          sourceLabel = trackMode === 'custom'
            ? 'Custom Uploaded Track'
            : (trackMode === 'birthday-mp3' ? 'Birthday Celebration Track' : 'Custom Website Music');
        }
      }
      if (!bgBuffer && (trackMode === 'birthday-mp3' || (trackMode === 'auto' && occasion === 'birthday'))) {
        bgBuffer = await decodeUrlToBuffer(ctx, '/assets/Happy Birthday short.mp3');
        if (bgBuffer) sourceLabel = 'Birthday Celebration Track';
      }

      if (bgBuffer && bgBuffer.duration > 0.5) {
        const trackDur = bgBuffer.duration;
        const crossfade = Math.min(1.2, trackDur * 0.2);
        let cursor = musicDelay;
        let segIdx = 0;

        while (cursor < durationSec - 0.05) {
          const segSrc = ctx.createBufferSource();
          segSrc.buffer = bgBuffer;
          const segGain = ctx.createGain();
          const bgOffset = segIdx === 0 ? (musicStartOff % trackDur) : 0;
          const avail = Math.max(0.25, trackDur - bgOffset);
          const segEnd = Math.min(durationSec, cursor + avail);
          const playLen = Math.max(0.1, segEnd - cursor);

          if (segIdx === 0) {
            segGain.gain.setValueAtTime(targetVol, cursor);
          } else {
            segGain.gain.setValueAtTime(0.0001, cursor);
            segGain.gain.linearRampToValueAtTime(targetVol, Math.min(segEnd, cursor + crossfade));
          }

          if (segEnd < durationSec) {
            const cfStart = Math.max(cursor, segEnd - crossfade);
            segGain.gain.setValueAtTime(targetVol, cfStart);
            segGain.gain.linearRampToValueAtTime(0.0001, segEnd);
          }

          segSrc.connect(segGain);
          segGain.connect(musicBus);
          segSrc.start(cursor, bgOffset, playLen);
          cursor += Math.max(0.5, playLen - crossfade);
          segIdx++;
        }
      } else {
        const synthGain = ctx.createGain();
        synthGain.gain.value = targetVol / 0.7;
        synthGain.connect(musicBus);
        scheduleSynthesizedScore(ctx, synthGain, durationSec, occasion);
        sourceLabel = story?.audio?.hasEmbedOnly && trackMode === 'auto'
          ? 'Curated Score (YouTube/Spotify embeds cannot be exported)'
          : `Studio Score (${occasion.charAt(0).toUpperCase() + occasion.slice(1)})`;
      }
    }

    let voiceWindow = null;
    // 2. Mix Voice Note with automatic background music ducking
    if (story?.audio?.voiceNoteUrl) {
      const voiceBuf = await decodeUrlToBuffer(ctx, story.audio.voiceNoteUrl);
      if (voiceBuf && voiceBuf.duration > 0.2) {
        const voiceStart = Math.min(durationSec * 0.22, Math.max(2.0, durationSec - voiceBuf.duration - 2.0));
        const maxVoiceDur = Math.max(0.5, durationSec - voiceStart - 0.5);
        const actualVoiceDur = Math.min(voiceBuf.duration, maxVoiceDur);
        voiceWindow = { startSec: voiceStart, durationSec: actualVoiceDur };

        const voiceSrc = ctx.createBufferSource();
        voiceSrc.buffer = voiceBuf;
        const voiceGain = ctx.createGain();
        voiceGain.gain.setValueAtTime(0.001, voiceStart);
        voiceGain.gain.linearRampToValueAtTime(1.05, voiceStart + 0.15);
        voiceGain.gain.setValueAtTime(1.05, Math.max(voiceStart + 0.15, voiceStart + actualVoiceDur - 0.25));
        voiceGain.gain.linearRampToValueAtTime(0.001, voiceStart + actualVoiceDur);

        voiceSrc.connect(voiceGain);
        voiceGain.connect(compressor);
        voiceSrc.start(voiceStart, 0, actualVoiceDur);

        // Smooth duck on musicBus
        musicBus.gain.setValueAtTime(1.0, Math.max(0, voiceStart - 0.35));
        musicBus.gain.linearRampToValueAtTime(0.24, voiceStart + 0.15);
        musicBus.gain.setValueAtTime(0.24, voiceStart + actualVoiceDur);
        musicBus.gain.linearRampToValueAtTime(1.0, Math.min(durationSec, voiceStart + actualVoiceDur + 0.55));
        sourceLabel += ' + Voice Note';
      }
    }

    // 3. Mix tasteful synced UI & production SFX cues (synthesized + MP3 decoded in parallel)
    if (sfxAllowed) {
      const mp3Urls = Array.from(new Set(sfxCues.map(c => c.url).filter(u => u && !String(u).startsWith('synth:'))));
      const decodedMap = new Map();
      await Promise.all(mp3Urls.map(async u => {
        const b = await decodeUrlToBuffer(ctx, u);
        if (b) decodedMap.set(u, b);
      }));

      let sharedNoise = null;
      const getNoiseBuf = () => {
        if (sharedNoise) return sharedNoise;
        const len = Math.floor(SAMPLE_RATE * 1.6);
        const buf = ctx.createBuffer(2, len, SAMPLE_RATE);
        for (let ch = 0; ch < 2; ch++) {
          const data = buf.getChannelData(ch);
          let b0 = 0, b1 = 0, b2 = 0;
          for (let i = 0; i < len; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.997 * b0 + white * 0.029;
            b1 = 0.985 * b1 + white * 0.032;
            b2 = 0.950 * b2 + white * 0.048;
            data[i] = (b0 + b1 + b2 + white * 0.22) * 0.35;
          }
        }
        sharedNoise = buf;
        return buf;
      };

      const scheduleSynthChime = (t, midi, dur, gainVal, pan = 0, oscType = 'sine') => {
        if (t < 0 || t >= durationSec - 0.05) return;
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const g = ctx.createGain();
        const panner = ctx.createStereoPanner();
        const f = midiToFreq(midi);
        osc.type = oscType;
        osc.frequency.value = f;
        over.type = 'triangle';
        over.frequency.value = f * 2;
        const og = ctx.createGain();
        og.gain.setValueAtTime(gainVal * 0.28, t);
        og.gain.exponentialRampToValueAtTime(0.0001, Math.min(durationSec, t + dur * 0.45));

        const endT = Math.min(durationSec, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.001, gainVal), t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, endT);

        panner.pan.value = pan;
        osc.connect(g);
        over.connect(og);
        og.connect(g);
        g.connect(panner);
        panner.connect(compressor);
        osc.start(t);
        over.start(t);
        osc.stop(endT + 0.03);
        over.stop(endT + 0.03);
      };

      const scheduleSubHit = (t, startHz, endHz, dur, gainVal) => {
        if (t < 0 || t >= durationSec - 0.05) return;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(startHz, t);
        osc.frequency.exponentialRampToValueAtTime(endHz, t + dur * 0.7);
        const endT = Math.min(durationSec, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(gainVal, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, endT);
        osc.connect(g);
        g.connect(compressor);
        osc.start(t);
        osc.stop(endT + 0.03);
      };

      const scheduleNoiseSweep = (t, dur, fStart, fEnd, q, gainPeak, pan = 0) => {
        if (t < 0 || t >= durationSec - 0.05) return;
        const nSrc = ctx.createBufferSource();
        nSrc.buffer = getNoiseBuf();
        const flt = ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.Q.value = q;
        flt.frequency.setValueAtTime(fStart, t);
        flt.frequency.exponentialRampToValueAtTime(Math.max(60, fEnd), Math.min(durationSec, t + dur));

        const g = ctx.createGain();
        const endT = Math.min(durationSec, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.001, gainPeak), t + dur * 0.35);
        g.gain.exponentialRampToValueAtTime(0.0001, endT);

        const panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        nSrc.connect(flt);
        flt.connect(g);
        g.connect(panner);
        panner.connect(compressor);
        nSrc.start(t, 0, Math.min(1.5, endT - t));
      };

      sfxCues.forEach(cue => {
        if (!cue || cue.timeSec < 0 || cue.timeSec >= durationSec - 0.15) return;
        const t = cue.timeSec;
        const gBase = Math.max(0.02, Number(cue.gain ?? 0.25));
        const kind = String(cue.url || '');

        if (kind.startsWith('synth:')) {
          if (kind === 'synth:curtain-whoosh') {
            scheduleNoiseSweep(t, 0.95, 130, 960, 1.3, gBase * 0.56, -0.25);
            scheduleNoiseSweep(t + 0.06, 0.88, 160, 1120, 1.3, gBase * 0.54, 0.25);
            [84, 88, 91, 96].forEach((midi, idx) => {
              scheduleSynthChime(t + 0.14 + idx * 0.09, midi, 0.65, gBase * 0.18, (idx % 2 === 0 ? -0.3 : 0.3));
            });
          } else if (kind === 'synth:lights-shimmer') {
            scheduleNoiseSweep(t, 0.55, 1400, 4600, 1.5, gBase * 0.32, 0);
            [67, 71, 74, 79, 83, 88].forEach((midi, idx) => {
              scheduleSynthChime(t + idx * 0.065, midi, 0.82, gBase * 0.26, (idx - 2.5) * 0.14, idx < 2 ? 'triangle' : 'sine');
            });
          } else if (kind === 'synth:show-riser') {
            scheduleNoiseSweep(t, 0.85, 240, 3600, 1.4, gBase * 0.55, -0.2);
            scheduleNoiseSweep(t + 0.05, 0.80, 280, 3900, 1.4, gBase * 0.55, 0.2);
            scheduleSynthChime(t + 0.10, 60, 0.7, gBase * 0.24, -0.25, 'triangle');
            scheduleSynthChime(t + 0.25, 67, 0.7, gBase * 0.28, 0.25, 'triangle');
          } else if (kind === 'synth:show-hit') {
            scheduleSubHit(t, 155, 46, 0.26, gBase * 1.15);
            scheduleNoiseSweep(t, 0.18, 900, 3400, 1.6, gBase * 0.36, -0.15);
            scheduleSynthChime(t, 72, 0.55, gBase * 0.42, -0.2);
            scheduleSynthChime(t + 0.04, 79, 0.65, gBase * 0.44, 0.2);
          } else if (kind === 'synth:show-hit-hi') {
            scheduleSubHit(t, 180, 52, 0.24, gBase * 1.05);
            scheduleNoiseSweep(t, 0.20, 1200, 4200, 1.5, gBase * 0.38, 0.15);
            scheduleSynthChime(t, 76, 0.55, gBase * 0.45, -0.25);
            scheduleSynthChime(t + 0.04, 83, 0.65, gBase * 0.45, 0.25);
          } else if (kind === 'synth:show-fanfare') {
            scheduleSubHit(t, 140, 38, 0.36, gBase * 1.35);
            scheduleNoiseSweep(t, 0.55, 1600, 5200, 1.2, gBase * 0.52, 0);
            [72, 76, 79, 83, 84, 88].forEach((midi, idx) => {
              scheduleSynthChime(t + idx * 0.042, midi, 0.95 - idx * 0.06, gBase * 0.36, (idx % 2 === 0 ? -0.35 : 0.35), idx < 2 ? 'triangle' : 'sine');
            });
          } else if (kind === 'synth:candle-blow') {
            scheduleNoiseSweep(t, 0.52, 2200, 420, 1.8, gBase * 0.72, 0);
            [84, 88, 91].forEach((midi, idx) => {
              scheduleSynthChime(t + 0.08 + idx * 0.055, midi, 0.55, gBase * 0.25, (idx - 1) * 0.3);
            });
          } else if (kind === 'synth:cake-slice') {
            // Silky blade cut swoosh + crystal patisserie bell glissando
            scheduleNoiseSweep(t, 0.34, 3400, 1100, 2.6, gBase * 0.48, -0.1);
            [74, 78, 81, 86, 90].forEach((midi, idx) => {
              scheduleSynthChime(t + 0.05 + idx * 0.048, midi, 0.72, gBase * 0.34, (idx % 2 === 0 ? -0.28 : 0.28));
            });
          }
          return;
        }

        const buf = decodedMap.get(cue.url);
        if (!buf) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = cue.gain ?? 0.22;
        src.connect(g);
        g.connect(compressor);
        src.start(t, 0, Math.min(buf.duration, durationSec - t));
      });
    }

    const rendered = await ctx.startRendering();
    return { audioBuffer: rendered, sourceLabel, voiceWindow };
  }

  /**
   * Timeline-synced real-time audio player for Live Preview before MP4 export.
   * Plays the exact mixed AudioBuffer (music + ducked voice note + SFX cues) in lockstep with Canvas frames.
   */
  function createLiveMixPlayer(preCreatedCtx = null) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let ctx = (preCreatedCtx && preCreatedCtx.state !== 'closed') ? preCreatedCtx : null;
    let masterGain = null;
    let activeSrc = null;
    let currentBuffer = null;
    let isMuted = false;
    let wantPlaying = false;
    let playbackRate = 1.0;
    let loopPlayback = true;
    let startOffsetSec = 0;
    let startCtxTime = 0;
    let pausedOffsetSec = 0;
    let isDisposed = false;

    const ensureContext = () => {
      if (isDisposed || !AudioCtx) return null;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
        masterGain = null;
      }
      if (!masterGain) {
        masterGain = ctx.createGain();
        masterGain.gain.value = isMuted ? 0 : 1;
        masterGain.connect(ctx.destination);
      }
      return ctx;
    };

    const stopSourceOnly = () => {
      if (activeSrc) {
        try { activeSrc.onended = null; activeSrc.stop(); } catch (_) { }
        try { activeSrc.disconnect(); } catch (_) { }
        activeSrc = null;
      }
    };

    const startSourceAt = (offsetSec) => {
      stopSourceOnly();
      if (isDisposed || !currentBuffer || currentBuffer.duration <= 0.05) return;
      const c = ensureContext();
      if (!c || c.state !== 'running') return;
      const dur = currentBuffer.duration;
      const cleanOff = ((offsetSec % dur) + dur) % dur;

      const src = c.createBufferSource();
      src.buffer = currentBuffer;
      src.loop = loopPlayback;
      if (loopPlayback) {
        src.loopStart = 0;
        src.loopEnd = dur;
      }
      src.playbackRate.value = playbackRate;
      src.connect(masterGain);
      src.start(0, cleanOff);

      activeSrc = src;
      startOffsetSec = cleanOff;
      startCtxTime = c.currentTime;
    };

    const getTimeSec = () => {
      if (!wantPlaying || !currentBuffer || currentBuffer.duration <= 0.05) return null;
      if (!activeSrc || !ctx || ctx.state !== 'running') return null;
      const dur = currentBuffer.duration;
      const pos = startOffsetSec + Math.max(0, ctx.currentTime - startCtxTime) * playbackRate;
      return loopPlayback ? ((pos % dur + dur) % dur) : Math.min(dur, pos);
    };

    const unlock = async () => {
      const c = ensureContext();
      if (!c) return false;
      if (c.state === 'suspended') {
        try { await c.resume(); } catch (_) { }
      }
      if (wantPlaying && currentBuffer && c.state === 'running' && !activeSrc) {
        startSourceAt(pausedOffsetSec);
      }
      return c.state === 'running';
    };

    const setBuffer = (audioBuffer, currentTimelineSec = 0) => {
      currentBuffer = audioBuffer || null;
      pausedOffsetSec = Math.max(0, currentTimelineSec || 0);
      if (wantPlaying && currentBuffer && ctx && ctx.state === 'running') {
        startSourceAt(pausedOffsetSec);
      } else {
        stopSourceOnly();
      }
    };

    const play = async (offsetSec) => {
      wantPlaying = true;
      if (typeof offsetSec === 'number') {
        pausedOffsetSec = Math.max(0, offsetSec);
      }
      const unlocked = await unlock();
      if (wantPlaying && unlocked && currentBuffer) {
        startSourceAt(pausedOffsetSec);
      }
      return unlocked;
    };

    const pause = () => {
      const liveNow = getTimeSec();
      if (typeof liveNow === 'number') pausedOffsetSec = liveNow;
      wantPlaying = false;
      stopSourceOnly();
    };

    const seek = (offsetSec) => {
      pausedOffsetSec = Math.max(0, Number(offsetSec) || 0);
      if (wantPlaying && currentBuffer && ctx && ctx.state === 'running') {
        startSourceAt(pausedOffsetSec);
      }
    };

    const setMuted = (muted) => {
      isMuted = Boolean(muted);
      if (masterGain && ctx && ctx.state !== 'closed') {
        try {
          masterGain.gain.setTargetAtTime(isMuted ? 0 : 1, ctx.currentTime, 0.02);
        } catch (_) {
          masterGain.gain.value = isMuted ? 0 : 1;
        }
      }
    };

    const setPlaybackRate = (rate) => {
      const next = Math.max(0.5, Math.min(2.0, Number(rate) || 1.0));
      if (Math.abs(next - playbackRate) < 0.01) return;
      const liveNow = getTimeSec();
      if (typeof liveNow === 'number') pausedOffsetSec = liveNow;
      playbackRate = next;
      if (wantPlaying && currentBuffer && ctx && ctx.state === 'running') {
        startSourceAt(pausedOffsetSec);
      }
    };

    const setLoop = (enabled) => {
      loopPlayback = Boolean(enabled);
      if (activeSrc && currentBuffer) {
        try {
          activeSrc.loop = loopPlayback;
          if (loopPlayback) {
            activeSrc.loopStart = 0;
            activeSrc.loopEnd = currentBuffer.duration;
          }
        } catch (_) { }
      }
    };

    const isRunning = () => Boolean(ctx && ctx.state === 'running');
    const isPlayingAudio = () => Boolean(wantPlaying && !isMuted && activeSrc && ctx && ctx.state === 'running');

    const dispose = () => {
      isDisposed = true;
      wantPlaying = false;
      stopSourceOnly();
      if (ctx && ctx.state !== 'closed') {
        try { ctx.close(); } catch (_) { }
      }
      ctx = null;
      masterGain = null;
      currentBuffer = null;
    };

    return {
      unlock,
      setBuffer,
      play,
      pause,
      seek,
      setMuted,
      setPlaybackRate,
      setLoop,
      getTimeSec,
      isRunning,
      isPlayingAudio,
      dispose
    };
  }

  let activePreviewSession = null;

  function stopAudioPreview() {
    if (!activePreviewSession) return;
    const session = activePreviewSession;
    activePreviewSession = null;
    try { if (session.timer) clearTimeout(session.timer); } catch (_) { }
    try { if (session.src) session.src.stop(); } catch (_) { }
    try { if (session.ctx && session.ctx.state !== 'closed') session.ctx.close(); } catch (_) { }
    if (typeof session.onEnded === 'function') {
      try { session.onEnded(); } catch (_) { }
    }
  }

  async function previewAudioTrack({ trackMode = 'auto', musicUrl = '', synthOccasion = 'birthday', musicVolume = 0.7, onEnded = null } = {}) {
    stopAudioPreview();
    if (trackMode === 'mute' || synthOccasion === 'mute') {
      if (typeof onEnded === 'function') onEnded();
      return { playing: false, label: 'Muted' };
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      if (typeof onEnded === 'function') onEnded();
      return { playing: false, label: 'Audio unavailable' };
    }

    const ctx = new AudioCtx();
    const session = { ctx, src: null, timer: null, onEnded };
    activePreviewSession = session;

    try {
      if (ctx.state === 'suspended') await ctx.resume();
    } catch (_) { }

    const gain = ctx.createGain();
    const vol = Math.max(0.05, Math.min(1.2, Number(musicVolume ?? 0.7)));
    gain.gain.value = vol;
    gain.connect(ctx.destination);

    let buf = null;
    const tryUrl = (!trackMode.startsWith('synth-') && musicUrl)
      ? musicUrl
      : ((trackMode === 'birthday-mp3' || (trackMode === 'auto' && synthOccasion === 'birthday')) ? '/assets/Happy Birthday short.mp3' : '');

    if (tryUrl) {
      buf = await decodeUrlToBuffer(ctx, tryUrl);
    }

    // If user closed or switched track while async decoding was in flight, abort silently
    if (activePreviewSession !== session) {
      try { if (ctx.state !== 'closed') ctx.close(); } catch (_) { }
      return { playing: false, label: 'Cancelled' };
    }

    const previewDuration = 16;
    if (buf && buf.duration > 0.3) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(gain);
      src.start(0, 0, Math.min(previewDuration, buf.duration));
      session.src = src;
      src.onended = () => {
        if (activePreviewSession === session) stopAudioPreview();
      };
      return { playing: true, label: tryUrl.split('/').pop() || 'Audio Track' };
    }

    const occ = synthOccasion && SCORE_PROFILES[synthOccasion] ? synthOccasion : 'birthday';
    gain.gain.value = vol / 0.7;
    scheduleSynthesizedScore(ctx, gain, previewDuration, occ);
    session.timer = setTimeout(() => {
      if (activePreviewSession === session) stopAudioPreview();
    }, previewDuration * 1000);
    return { playing: true, label: `Studio Score (${occ})` };
  }

  /**
   * Streams an AudioBuffer into a WebCodecs AudioEncoder in clean 2048-sample chunks.
   */
  async function encodeAudioBufferToWebCodecs(audioBuffer, encoder) {
    if (!audioBuffer || !encoder) return;
    const totalFrames = audioBuffer.length;
    const numberOfChannels = Math.min(2, audioBuffer.numberOfChannels);
    const sampleRate = audioBuffer.sampleRate;
    const chunkFrames = 2048;

    const left = audioBuffer.getChannelData(0);
    const right = numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;

    for (let offset = 0; offset < totalFrames; offset += chunkFrames) {
      const count = Math.min(chunkFrames, totalFrames - offset);
      const planar = new Float32Array(count * numberOfChannels);
      planar.set(left.subarray(offset, offset + count), 0);
      if (numberOfChannels > 1) {
        planar.set(right.subarray(offset, offset + count), count);
      }

      const timestampUs = Math.round((offset / sampleRate) * 1_000_000);
      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: count,
        numberOfChannels,
        timestamp: timestampUs,
        data: planar
      });
      encoder.encode(audioData);
      audioData.close();

      if (encoder.encodeQueueSize > 24) {
        await new Promise(r => setTimeout(r, 0));
      }
    }
  }

  async function previewSingleSfxCue({ url = 'synth:show-hit', gain = 0.3 } = {}) {
    if (!url) return;
    try {
      const oneCueMix = await buildStoryAudioMix({
        durationSec: 1.6,
        story: { audio: { trackMode: 'mute', sfxEnabled: true, sfxVolume: 0.25 } },
        sfxCues: [{ timeSec: 0.04, url, gain: Math.max(0.15, gain || 0.3) }],
        muted: false
      });
      if (!oneCueMix?.audioBuffer) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = new AC();
      if (c.state === 'suspended') await c.resume().catch(() => { });
      const s = c.createBufferSource();
      s.buffer = oneCueMix.audioBuffer;
      s.connect(c.destination);
      s.start(0);
      s.onended = () => { try { c.close(); } catch (_) { } };
    } catch (_) { }
  }

  global.GreeterVideoAudio = {
    SAMPLE_RATE,
    toProxyUrl,
    buildStoryAudioMix,
    createLiveMixPlayer,
    previewAudioTrack,
    stopAudioPreview,
    previewSingleSfxCue,
    encodeAudioBufferToWebCodecs
  };
})(typeof window !== 'undefined' ? window : globalThis);
