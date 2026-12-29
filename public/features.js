(function () {
    // Helper to safely insert feature section before Final Surprise or CTA
    function insertSectionBeforeFinal(doc, sectionElement) {
        if (!doc || !sectionElement) return;
        if (typeof window !== 'undefined' && typeof window.insertSectionBeforeFinal === 'function' && window.insertSectionBeforeFinal !== insertSectionBeforeFinal) {
            try { window.insertSectionBeforeFinal(doc, sectionElement); return; } catch (e) { }
        }
        const sectionsCont = doc.getElementById('sections-container');
        if (sectionsCont) {
            sectionsCont.style.cssText = "width: 100%; max-width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; box-sizing: border-box; margin: 0 auto;";
        }
        if (sectionElement && sectionElement.style) {
            sectionElement.style.marginLeft = 'auto';
            sectionElement.style.marginRight = 'auto';
            sectionElement.style.alignSelf = 'center';
            sectionElement.style.boxSizing = 'border-box';
        }

        const container = sectionsCont || doc.body;
        if (!container) return;
        const pickAnchor = (...els) => els.find(el => el && el.parentNode === container) || null;
        const finalMessage = doc.getElementById('magic-final-surprise-section');
        const cta = doc.getElementById('magic-cta-section') || doc.querySelector('.greeter-cta-section, .festival-cta-section');
        const bottomDecor = doc.getElementById('magic-concert-bottom-footer');

        let anchor = null;
        if (sectionElement.id === 'magic-final-surprise-section') {
            anchor = pickAnchor(cta, bottomDecor);
        } else if (sectionElement.id === 'magic-virtual-hug-section') {
            const namedPoster = doc.getElementById('magic-named-birthday-card-section');
            anchor = pickAnchor(namedPoster, finalMessage, cta, bottomDecor);
        } else {
            anchor = pickAnchor(finalMessage, cta, bottomDecor);
        }
        if (anchor) {
            container.insertBefore(sectionElement, anchor);
        } else {
            container.appendChild(sectionElement);
        }
    }

    // Helper to safely scroll to element or no-op in standalone view
    function scrollToElement(doc, element) {
        if (!doc || !element) return;
        if (typeof window !== 'undefined' && typeof window.scrollToElement === 'function' && window.scrollToElement !== scrollToElement) {
            try { window.scrollToElement(doc, element); return; } catch (e) { }
        }
    }

    // Shared per-document coordinator: pauses active BGM (#magic-bg-audio or template #bgMusic/#song)
    // whenever any audible <audio>, visible unmuted <video>, or YouTube/Spotify embed plays.
    const TEMPLATE_BGM_IDS = ['bgMusic', 'song'];
    const TEMPLATE_SILENCE_IDS = ['bgMusic', 'song', 'drumRoll'];
    const SHORT_SFX_IDS = new Set([
        'magic-balloon-pop-audio',
        'magic-named-balloon-audio',
        'magic-balloon-reveal-pop',
        'magic-balloon-reveal-final',
        'magic-blast-audio',
        'magic-bomb-audio',
        'magic-named-card-audio',
        'finalSurpriseAudio',
        'vc-audio',
        'crackersAudio',
        'letterClickAudio',
        'boomSound'
    ]);
    const SHORT_SFX_SRC_RE = /\/assets\/sounds\/(balloon-pop|click-blast|bomb-blast|gift-box|letter-click|crackers-mini|scratch|unlocked|wrong-input|final-revel)\.mp3/i;
    const LONG_RESUME_DELAY_MS = 250;
    const SFX_COOLDOWN_MS = 1000;

    function getDocParentWindow() {
        try {
            if (typeof window !== 'undefined' && window.parent && window.parent !== window && window.parent.document) {
                return window.parent;
            }
        } catch (e) { }
        return null;
    }

    function isShortSfxMedia(el) {
        if (!el || el.tagName !== 'AUDIO') return false;
        if (el.id && SHORT_SFX_IDS.has(el.id)) return true;
        const src = (el.getAttribute && el.getAttribute('src')) || el.src || '';
        return SHORT_SFX_SRC_RE.test(src);
    }

    function isMediaElementHidden(el, doc) {
        if (!el) return true;
        if (el.style && el.style.display === 'none') return true;
        try {
            const view = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
            if (view && typeof view.getComputedStyle === 'function') {
                const cs = view.getComputedStyle(el);
                if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return true;
            }
        } catch (e) { }
        return false;
    }

    function getOrCreateAudioCoordinator(d, w) {
        if (!d) return null;
        if (d.__magicAudioCoord) {
            if (w && !d.__magicAudioCoord._win) d.__magicAudioCoord._win = w;
            return d.__magicAudioCoord;
        }

        let bgEl = null;
        let bgMode = 'template'; // 'magic' | 'template'
        let customIsBlocked = () => false;
        let customGetManualPaused = () => false;
        let customSetManualPaused = null;
        let onStartPlaybackOk = null;
        let templateUserPaused = false;
        let wasPlayingBeforeInterrupt = false;
        let resumeTimer = null;
        let resumeAt = 0;
        const activeOtherMedias = new Set();

        const getParentDoc = () => {
            try {
                const pWin = getDocParentWindow();
                if (pWin && pWin.document && pWin.document !== d) return pWin.document;
            } catch (e) { }
            return null;
        };

        const isInterruptingMedia = (el, sourceDoc) => {
            if (!el || el === bgEl) return false;
            if (el.id === 'magic-bg-audio') return false;
            if (bgMode === 'template' && TEMPLATE_BGM_IDS.includes(el.id)) return false;
            if (el.dataset && el.dataset.magicSilenced === '1') return false;
            if (el.muted || el.volume === 0) return false;

            if (el.tagName === 'AUDIO') return true;
            if (el.tagName === 'VIDEO') {
                if (el.id === 'webcam' || el.srcObject) return false;
                if (el.classList && el.classList.contains('lazy-preset-video')) return false;
                if (el.closest && el.closest('.media-preset-card')) return false;
                if (isMediaElementHidden(el, sourceDoc || el.ownerDocument || d)) return false;
                return true;
            }
            return false;
        };

        const hasAnyActiveInterrupt = () => {
            for (const item of activeOtherMedias) {
                if (typeof item === 'string') return true;
                if (item && item.isConnected && !item.paused && !item.ended && isInterruptingMedia(item, item.ownerDocument)) {
                    return true;
                }
                activeOtherMedias.delete(item);
            }
            const docs = [d];
            const pDoc = getParentDoc();
            if (pDoc) docs.push(pDoc);
            for (const docItem of docs) {
                try {
                    const medias = docItem.querySelectorAll('audio, video');
                    for (const m of medias) {
                        if (isInterruptingMedia(m, docItem) && !m.paused && !m.ended) {
                            return true;
                        }
                    }
                } catch (e) { }
            }
            return false;
        };

        const isManualPaused = () => {
            if (!bgEl) return true;
            if (bgMode === 'magic') return !!customGetManualPaused() || !!bgEl._userManuallyPaused;
            return !!templateUserPaused || !!bgEl._userManuallyPaused;
        };

        let lastSfxCooldownUntil = 0;

        const pauseBgWithFlag = () => {
            if (!bgEl || bgEl.paused) return;
            bgEl._magicCoordExpectedPlays = 0;
            bgEl._magicCoordExpectedPauses = (bgEl._magicCoordExpectedPauses || 0) + 1;
            bgEl._magicCoordPauseUntil = Date.now() + 250;
            bgEl._pausedByInterrupt = true;
            try { bgEl.pause(); } catch (e) { }
        };

        const playBgSafe = () => {
            if (!bgEl) return;
            if (bgEl._stagePaused || customIsBlocked() || isManualPaused()) return;
            if (hasAnyActiveInterrupt()) {
                wasPlayingBeforeInterrupt = true;
                return;
            }
            bgEl._magicCoordExpectedPauses = 0;
            bgEl._magicCoordExpectedPlays = (bgEl._magicCoordExpectedPlays || 0) + 1;
            bgEl._magicCoordPlayUntil = Date.now() + 250;
            bgEl._pausedByInterrupt = false;
            try {
                const p = bgEl.play();
                if (p && typeof p.then === 'function') {
                    p.then(() => {
                        if (onStartPlaybackOk) onStartPlaybackOk();
                    }).catch(() => { });
                } else if (onStartPlaybackOk) {
                    onStartPlaybackOk();
                }
            } catch (e) { }
        };

        const scheduleCheckResume = (delayMs = LONG_RESUME_DELAY_MS) => {
            const targetAt = Math.max(Date.now() + Math.max(0, delayMs), lastSfxCooldownUntil);
            if (resumeTimer && resumeAt >= targetAt) return;
            if (resumeTimer) clearTimeout(resumeTimer);
            resumeAt = targetAt;
            resumeTimer = setTimeout(() => {
                resumeTimer = null;
                resumeAt = 0;
                if (!bgEl) {
                    wasPlayingBeforeInterrupt = false;
                    return;
                }
                if (hasAnyActiveInterrupt()) return;
                if (wasPlayingBeforeInterrupt && !isManualPaused() && !bgEl._stagePaused && !customIsBlocked()) {
                    playBgSafe();
                }
                wasPlayingBeforeInterrupt = false;
            }, Math.max(0, targetAt - Date.now()));
        };

        const pauseBgForSound = (otherMedia) => {
            if (!bgEl || !isInterruptingMedia(otherMedia)) return;
            if (resumeTimer) {
                clearTimeout(resumeTimer);
                resumeTimer = null;
                resumeAt = 0;
            }
            if (!bgEl.paused) {
                wasPlayingBeforeInterrupt = true;
                pauseBgWithFlag();
            }
            activeOtherMedias.add(otherMedia);
        };

        const checkAndPlay = () => {
            if (!bgEl) return;
            if (!customIsBlocked() && !isManualPaused() && !bgEl._stagePaused) {
                if (hasAnyActiveInterrupt()) {
                    wasPlayingBeforeInterrupt = true;
                    return;
                }
                playBgSafe();
            }
        };

        const detachBgListeners = () => {
            if (!bgEl || !bgEl._coordHandlers) return;
            const h = bgEl._coordHandlers;
            try { bgEl.removeEventListener('play', h.onBgPlay); } catch (e) { }
            try { bgEl.removeEventListener('pause', h.onBgPause); } catch (e) { }
            try { bgEl.removeEventListener('seeked', h.onBgSeeked); } catch (e) { }
            delete bgEl._coordHandlers;
        };

        const attachBgListeners = (targetBg) => {
            if (!targetBg || targetBg._coordHandlers) return;
            const onBgPlay = () => {
                if (targetBg !== bgEl) return;
                const isCoordPlay = (targetBg._magicCoordExpectedPlays || 0) > 0 && Date.now() <= (targetBg._magicCoordPlayUntil || 0);
                if (isCoordPlay) {
                    targetBg._magicCoordExpectedPlays--;
                } else {
                    if (bgMode === 'template') templateUserPaused = false;
                    targetBg._pausedByInterrupt = false;
                }
                if (hasAnyActiveInterrupt() && !targetBg._stagePaused) {
                    wasPlayingBeforeInterrupt = true;
                    pauseBgWithFlag();
                }
            };
            const onBgPause = () => {
                if (targetBg !== bgEl) return;
                const isCoordPause = (targetBg._magicCoordExpectedPauses || 0) > 0 && Date.now() <= (targetBg._magicCoordPauseUntil || 0);
                if (isCoordPause) {
                    targetBg._magicCoordExpectedPauses--;
                    return;
                }
                if (!targetBg._pausedByStageSwitch) {
                    if (bgMode === 'template') templateUserPaused = true;
                    targetBg._pausedByInterrupt = false;
                    wasPlayingBeforeInterrupt = false;
                }
            };
            const onBgSeeked = () => {
                if (targetBg !== bgEl) return;
                const isCoordPause = (targetBg._magicCoordExpectedPauses || 0) > 0 && Date.now() <= (targetBg._magicCoordPauseUntil || 0);
                // Template scripts reset stopped audio via pause() + currentTime = 0 (e.g. lightOffVideo.ended / explodeBomb)
                if (targetBg.paused && targetBg.currentTime === 0 && !isCoordPause && !targetBg._pausedByStageSwitch) {
                    if (bgMode === 'template') templateUserPaused = true;
                    targetBg._pausedByInterrupt = false;
                    wasPlayingBeforeInterrupt = false;
                }
            };
            targetBg.addEventListener('play', onBgPlay);
            targetBg.addEventListener('pause', onBgPause);
            targetBg.addEventListener('seeked', onBgSeeked);
            targetBg._coordHandlers = { onBgPlay, onBgPause, onBgSeeked };
        };

        const onOtherMediaPlay = (e) => {
            const target = e.target;
            if (!target || target === bgEl || target.id === 'magic-bg-audio') return;
            if (bgMode === 'magic' && ((target.dataset && target.dataset.magicSilenced === '1') || TEMPLATE_SILENCE_IDS.includes(target.id))) {
                target.muted = true;
                try { target.pause(); } catch (err) { }
                return;
            }
            if (isInterruptingMedia(target)) {
                pauseBgForSound(target);
            }
        };

        const onOtherMediaFinish = (e) => {
            const target = e.target;
            if (!target || target === bgEl || target.id === 'magic-bg-audio') return;
            if (activeOtherMedias.has(target) || isInterruptingMedia(target)) {
                activeOtherMedias.delete(target);
                const isSfx = isShortSfxMedia(target);
                if (isSfx) lastSfxCooldownUntil = Date.now() + SFX_COOLDOWN_MS;
                scheduleCheckResume(isSfx ? SFX_COOLDOWN_MS : LONG_RESUME_DELAY_MS);
            }
        };

        const onOtherMediaVolumeChange = (e) => {
            const target = e.target;
            if (!target || target === bgEl || target.id === 'magic-bg-audio') return;
            if (!target.paused && !target.ended && isInterruptingMedia(target)) {
                pauseBgForSound(target);
            } else if (activeOtherMedias.has(target) && (target.muted || target.volume === 0 || target.paused || target.ended)) {
                activeOtherMedias.delete(target);
                const isSfx = isShortSfxMedia(target);
                if (isSfx) lastSfxCooldownUntil = Date.now() + SFX_COOLDOWN_MS;
                scheduleCheckResume(isSfx ? SFX_COOLDOWN_MS : LONG_RESUME_DELAY_MS);
            }
        };

        const onToggleBtnClick = (e) => {
            const btn = e.target && e.target.closest ? e.target.closest('#musicToggle, #musicCtrl, .ctrl[onclick*="toggleMusic"]') : null;
            if (!btn || bgMode !== 'template' || !bgEl) return;
            // If user taps template music button while paused by interrupt, prevent surprise auto-resume
            if (bgEl._pausedByInterrupt && bgEl.paused) {
                templateUserPaused = true;
                bgEl._pausedByInterrupt = false;
                wasPlayingBeforeInterrupt = false;
            }
        };

        const onWindowMessage = (e) => {
            if (!bgEl) return;
            let data = e.data;
            if (typeof data === 'string') {
                try { data = JSON.parse(data); } catch (err) { return; }
            }
            if (!data || typeof data !== 'object') return;

            const isYtPlay = (data.event === 'onStateChange' && (data.info === 1 || data.info === 3)) ||
                (data.event === 'infoDelivery' && data.info && (data.info.playerState === 1 || data.info.playerState === 3));
            const isYtPause = (data.event === 'onStateChange' && (data.info === 2 || data.info === 0)) ||
                (data.event === 'infoDelivery' && data.info && (data.info.playerState === 2 || data.info.playerState === 0));
            const isSpotifyPlay = data.type === 'playback_update' && data.data && data.data.is_paused === false;
            const isSpotifyPause = data.type === 'playback_update' && data.data && data.data.is_paused === true;

            if (isYtPlay || isSpotifyPlay) {
                if (resumeTimer) { clearTimeout(resumeTimer); resumeTimer = null; resumeAt = 0; }
                if (!bgEl.paused) {
                    wasPlayingBeforeInterrupt = true;
                    pauseBgWithFlag();
                }
                activeOtherMedias.add(isYtPlay ? 'youtube' : 'spotify');
            } else if (isYtPause || isSpotifyPause) {
                activeOtherMedias.delete(isYtPause ? 'youtube' : 'spotify');
                scheduleCheckResume(LONG_RESUME_DELAY_MS);
            }
        };

        const attachDocListeners = (targetDoc) => {
            if (!targetDoc) return;
            targetDoc.addEventListener('play', onOtherMediaPlay, true);
            targetDoc.addEventListener('pause', onOtherMediaFinish, true);
            targetDoc.addEventListener('ended', onOtherMediaFinish, true);
            targetDoc.addEventListener('error', onOtherMediaFinish, true);
            targetDoc.addEventListener('volumechange', onOtherMediaVolumeChange, true);
        };

        const detachDocListeners = (targetDoc) => {
            if (!targetDoc) return;
            targetDoc.removeEventListener('play', onOtherMediaPlay, true);
            targetDoc.removeEventListener('pause', onOtherMediaFinish, true);
            targetDoc.removeEventListener('ended', onOtherMediaFinish, true);
            targetDoc.removeEventListener('error', onOtherMediaFinish, true);
            targetDoc.removeEventListener('volumechange', onOtherMediaVolumeChange, true);
        };

        attachDocListeners(d);
        d.addEventListener('click', onToggleBtnClick, true);
        const pDoc = getParentDoc();
        if (pDoc) attachDocListeners(pDoc);

        const msgTargets = [];
        const pWin = getDocParentWindow();
        if (w) msgTargets.push(w);
        if (typeof window !== 'undefined' && !msgTargets.includes(window)) msgTargets.push(window);
        if (pWin && !msgTargets.includes(pWin)) msgTargets.push(pWin);
        msgTargets.forEach(tgt => {
            try { tgt.addEventListener('message', onWindowMessage); } catch (e) { }
        });

        const resetTimersAndActive = () => {
            if (resumeTimer) { clearTimeout(resumeTimer); resumeTimer = null; resumeAt = 0; }
            wasPlayingBeforeInterrupt = false;
            activeOtherMedias.clear();
        };

        const coord = {
            _win: w,
            setBgTrack(el, opts = {}) {
                if (bgEl && bgEl !== el) detachBgListeners();
                resetTimersAndActive();
                bgEl = el || null;
                bgMode = opts.mode || 'magic';
                customIsBlocked = opts.isBlocked || (() => false);
                customGetManualPaused = opts.getManualPaused || (() => false);
                customSetManualPaused = opts.setManualPaused || null;
                onStartPlaybackOk = opts.onStartPlaybackOk || null;
                if (bgMode === 'template') templateUserPaused = false;
                if (bgEl) {
                    bgEl._checkAndPlay = checkAndPlay;
                    bgEl._isBlocked = customIsBlocked;
                    attachBgListeners(bgEl);
                }
            },
            useTemplateBgmIfPresent() {
                const tmpl = d.getElementById('bgMusic') || d.getElementById('song');
                if (tmpl && tmpl.tagName === 'AUDIO') {
                    this.setBgTrack(tmpl, { mode: 'template' });
                    return true;
                }
                this.setBgTrack(null, { mode: 'template' });
                return false;
            },
            clearMagicTrack() {
                if (bgMode === 'magic') {
                    if (!this.useTemplateBgmIfPresent()) {
                        if (bgEl) detachBgListeners();
                        resetTimersAndActive();
                        bgEl = null;
                    }
                }
            },
            checkAndPlay,
            hasActiveInterrupt: hasAnyActiveInterrupt,
            markManualPause(paused) {
                if (bgMode === 'template') templateUserPaused = !!paused;
                if (customSetManualPaused) customSetManualPaused(!!paused);
                if (bgEl) {
                    bgEl._userManuallyPaused = !!paused;
                    bgEl._pausedByInterrupt = false;
                }
                if (paused) wasPlayingBeforeInterrupt = false;
            },
            destroy() {
                resetTimersAndActive();
                detachBgListeners();
                bgEl = null;
                detachDocListeners(d);
                d.removeEventListener('click', onToggleBtnClick, true);
                const parentDocNow = getParentDoc();
                if (parentDocNow) detachDocListeners(parentDocNow);
                msgTargets.forEach(tgt => {
                    try { tgt.removeEventListener('message', onWindowMessage); } catch (e) { }
                });
                const winRef = coord._win || (typeof window !== 'undefined' ? window : null);
                try { winRef?.removeEventListener('pagehide', onUnloadCleanup); } catch (e) { }
                try { winRef?.removeEventListener('unload', onUnloadCleanup); } catch (e) { }
                if (d.__magicAudioCoord === coord) d.__magicAudioCoord = null;
            }
        };

        const onUnloadCleanup = () => coord.destroy();
        try { (w || window).addEventListener('pagehide', onUnloadCleanup); } catch (e) { }
        try { (w || window).addEventListener('unload', onUnloadCleanup); } catch (e) { }

        d.__magicAudioCoord = coord;
        return coord;
    }

    function syncTemplateBgmCoordinator(d, w) {
        if (!d) return null;
        if (d.getElementById('magic-bg-audio')) {
            return d.__magicAudioCoord || null;
        }
        const tmpl = d.getElementById('bgMusic') || d.getElementById('song');
        if (!tmpl || tmpl.tagName !== 'AUDIO') return null;
        const coord = getOrCreateAudioCoordinator(d, w);
        coord.useTemplateBgmIfPresent();
        return coord;
    }

    // Helper to inject Google Fonts if needed
    function injectFontsIfNeeded(doc) {
        if (!doc) return;
        if (!doc.getElementById('magic-custom-fonts')) {
            const link = doc.createElement('link');
            link.id = 'magic-custom-fonts';
            link.rel = 'stylesheet';
            link.href = 'https://fonts.googleapis.com/css2?family=Great+Vibes&family=Playfair+Display:ital,wght@0,400;0,700;1,400;1,700&family=Dancing+Script:wght@700&family=Caveat:wght@700&family=Poppins:wght@400;600;700&family=Outfit:wght@400;600;700;800;900&family=Inter:wght@400;500;600;700&display=swap';
            (doc.head || doc.body)?.appendChild(link);
        }
    }

    // Helper to safely escape HTML strings
    function escapeHtml(str) {
        if (!str) return '';
        return String(str).replace(/[&<>"']/g, m => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[m] || m));
    }

    // Curated local PNG media pool for random fallback memories & reveals (excludes final surprise cards)
    const FALLBACK_PNG_MEDIA_POOL = [
        "/assets/media/1000009474.png",
        "/assets/media/1000009475.png",
        "/assets/media/1000009484.png",
        "/assets/media/1000009493.png",
        "/assets/media/1000009498.png",
        "/assets/media/1000009499.png",
        "/assets/media/1000009500.png",
        "/assets/media/1000009501.png",
        "/assets/media/1000009502.png",
        "/assets/media/1000009504.png",
        "/assets/media/1000009505.png",
        "/assets/media/1000009506.png",
        "/assets/media/1000009507.png",
        "/assets/media/1000009511.png",
        "/assets/media/1000009513.png",
        "/assets/media/1000009515.png",
        "/assets/media/1000009545.png",
        "/assets/media/1000009546.png",
        "/assets/media/1000009547.png",
        "/assets/media/1000009618.png",
        "/assets/media/1000009619.png",
        "/assets/media/1000009621.png",
        "/assets/media/1000009622.png",
        "/assets/media/1000009623.png",
        "/assets/media/1000009825.png"
    ];

    function getRandomFallbackPngs(count = 4) {
        const cleanPool = FALLBACK_PNG_MEDIA_POOL.filter(src => !src.toLowerCase().includes('final'));
        const shuffled = [...cleanPool].sort(() => 0.5 - Math.random());
        return shuffled.slice(0, count);
    }

    // Expose helpers globally if not already present
    if (typeof window !== 'undefined') {
        if (!window.escapeHtml) window.escapeHtml = escapeHtml;
        if (!window.insertSectionBeforeFinal) window.insertSectionBeforeFinal = insertSectionBeforeFinal;
        if (!window.scrollToElement) window.scrollToElement = scrollToElement;
        if (!window.injectFontsIfNeeded) window.injectFontsIfNeeded = injectFontsIfNeeded;
        if (!window.FALLBACK_PNG_MEDIA_POOL) window.FALLBACK_PNG_MEDIA_POOL = FALLBACK_PNG_MEDIA_POOL;
        if (!window.getRandomFallbackPngs) window.getRandomFallbackPngs = getRandomFallbackPngs;
    }

    // Helper to ensure confetti library is loaded
    function ensureConfetti(cb) {
        const cfn = (typeof window !== 'undefined' && (window.confetti || window.canvasConfetti));
        if (cfn) {
            if (cb) cb(cfn);
            return;
        }
        if (typeof document !== 'undefined') {
            let sc = document.getElementById('greeter-canvas-confetti');
            if (!sc) {
                sc = document.createElement('script');
                sc.id = 'greeter-canvas-confetti';
                sc.src = 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js';
                sc.onload = () => {
                    const c = window.confetti || window.canvasConfetti;
                    if (cb && c) cb(c);
                };
                (document.head || document.body)?.appendChild(sc);
            } else if (cb) {
                sc.addEventListener('load', () => {
                    const c = window.confetti || window.canvasConfetti;
                    if (c) cb(c);
                });
            }
        }
    }

    // Helper to smoothly stop 360 Earth rotation and align front-facing
    function smoothStopAndAlignRotator(rotator, win) {
        if (!rotator) return;
        const w = win || (typeof window !== 'undefined' ? window : null);
        let curAngle = 0;
        try {
            const st = (w && w.getComputedStyle) ? w.getComputedStyle(rotator) : null;
            const tf = st ? st.transform : '';
            if (tf && tf !== 'none') {
                const m3d = tf.match(/^matrix3d\((.+)\)$/);
                if (m3d) {
                    const vals = m3d[1].split(',').map(Number);
                    const cos = vals[0];
                    const sin = -vals[2];
                    let deg = Math.atan2(sin, cos) * (180 / Math.PI);
                    if (deg < 0) deg += 360;
                    curAngle = Math.round(deg);
                } else {
                    const m2d = tf.match(/^matrix\((.+)\)$/);
                    if (m2d) {
                        const vals = m2d[1].split(',').map(Number);
                        const cos = vals[0];
                        let deg = Math.acos(Math.min(1, Math.max(-1, cos))) * (180 / Math.PI);
                        curAngle = Math.round(deg);
                    }
                }
            }
        } catch (e) { }

        rotator.classList.add('is-stopped');
        rotator.style.animation = 'none';
        rotator.style.transform = 'rotateY(' + curAngle + 'deg)';

        setTimeout(() => {
            rotator.style.transition = 'transform 0.45s cubic-bezier(0.2, 0.8, 0.25, 1)';
            rotator.style.transform = (curAngle > 180) ? 'rotateY(360deg)' : 'rotateY(0deg)';
        }, 20);
    }

    // Global runner for Virtual Cake blowout and cutting
    function triggerBlowAndCutCake(sectionEl) {
        const d = typeof document !== 'undefined' ? document : null;
        const w = typeof window !== 'undefined' ? window : null;
        if (!d) return;
        const section = sectionEl || d.getElementById('magic-virtual-cake-section');
        if (!section) return;

        const btn = section.querySelector('#vc-blow-btn');
        const stage = section.querySelector('#vc-cake-stage');
        if (stage) {
            stage.classList.remove('rolling-in');
            stage.classList.remove('is-swaying');
        }
        const rotator = section.querySelector('#vc-cake-rotator');
        const knife = section.querySelector('#vc-knife-wrap');
        const cutLine = section.querySelector('#vc-cut-line');
        const card = section.querySelector('#vc-wish-card');
        const slicesWrap = section.querySelector('#vc-slices-wrapper');
        const audio = section.querySelector('#vc-audio');

        if (section.getAttribute('data-cake-done') === 'true' || (btn && btn.classList.contains('done'))) return;
        section.setAttribute('data-cake-done', 'true');

        /* Smoothly glide back to exact center (0° yaw, 0px float) in 0.35s for clean symmetrical knife cut */
        if (rotator) {
            rotator.classList.remove('is-idle-swaying');
            rotator.classList.add('is-stopped');
            rotator.style.transition = 'transform 0.35s cubic-bezier(0.2, 0.8, 0.25, 1)';
            rotator.style.transform = 'translateY(0px) rotateY(0deg) rotateZ(0deg)';
        }

        ensureConfetti();

        /* PHASE 1: Light off / blow out ALL 5 candles FIRST (0ms - 450ms) */
        [0, 1, 2, 3, 4].forEach((i, idx) => {
            setTimeout(() => {
                const flame = section.querySelector('#vc-flame-' + i);
                const smoke = section.querySelector('#vc-smoke-' + i);
                if (flame) flame.classList.add('out');
                if (smoke) { smoke.style.display = 'block'; smoke.classList.add('puffing'); }
            }, idx * 90);
        });

        /* PHASE 2: Knife Slicing (at 600ms) */
        setTimeout(() => {
            if (knife) knife.classList.add('slicing');
            if (cutLine) cutLine.classList.add('slicing');
        }, 600);

        /* PHASE 3: Knife reaches bottom -> Split cake halves & play sound (at 1250ms) */
        setTimeout(() => {
            const midCandle = section.querySelector('#vc-candle-2');
            if (midCandle) {
                midCandle.style.opacity = '0';
                midCandle.style.transform = 'scale(0) translateY(-20px)';
            }
            if (stage) stage.classList.add('is-cut');
            if (cutLine) cutLine.classList.add('flash');
            if (knife) knife.style.opacity = '0';

            if (audio) { audio.currentTime = 0; const p = audio.play(); if (p && p.catch) p.catch(() => { }); }
        }, 1250);

        /* PHASE 4: Confetti bursts, Wish Card & Slices Showcase reveal (1350ms - 1700ms) */
        ensureConfetti((cfn) => {
            if (!cfn) return;
            const burst = (opts) => cfn({ zIndex: 99999, ...opts });
            setTimeout(() => burst({ particleCount: 160, spread: 100, origin: { x: 0.5, y: 0.55 } }), 1350);
            setTimeout(() => burst({ particleCount: 110, spread: 85, origin: { x: 0.25, y: 0.5 }, angle: 60 }), 1550);
            setTimeout(() => burst({ particleCount: 110, spread: 85, origin: { x: 0.75, y: 0.5 }, angle: 120 }), 1700);
            setTimeout(() => burst({
                particleCount: 220, spread: 130, origin: { x: 0.5, y: 0.4 },
                colors: ['#FFD700', '#FF9100', '#FF4D8F', '#7B5DF6', '#ffffff']
            }), 1900);
        });

        setTimeout(() => {
            if (card) card.style.display = 'block';
            if (slicesWrap) slicesWrap.style.display = 'block';
            if (btn) {
                btn.classList.add('done');
                btn.innerHTML = '<i class="fas fa-check-circle"></i> <span>Wish Granted &amp; Cake Cut!</span>';
            }
        }, 1600);
    }

    // Global runner for Cake Slice Tapping
    function triggerCakeSliceTap(cardEl) {
        if (!cardEl) return;
        const toast = cardEl.querySelector('.vc-slice-toast');
        if (toast) {
            toast.classList.remove('pop');
            void toast.offsetWidth;
            toast.classList.add('pop');
        }
        ensureConfetti((cfn) => {
            if (!cfn) return;
            const rect = cardEl.getBoundingClientRect();
            const winW = (typeof window !== 'undefined' ? window.innerWidth : 360) || 360;
            const winH = (typeof window !== 'undefined' ? window.innerHeight : 640) || 640;
            const x = (rect.left + rect.width / 2) / winW;
            const y = (rect.top + rect.height / 2) / winH;
            cfn({ particleCount: 35, spread: 60, origin: { x, y: Math.max(0.2, y) }, zIndex: 99999 });
        });
    }

    // Global runner for Virtual Hug Animation
    function triggerVirtualHug(sectionEl) {
        const section = (sectionEl && sectionEl.nodeType === 1) ? sectionEl : (typeof document !== 'undefined' ? document.getElementById('magic-virtual-hug-section') : null);
        const d = (section && section.ownerDocument) || (sectionEl && sectionEl.nodeType === 9 ? sectionEl : (typeof document !== 'undefined' ? document : null));
        const w = (d && d.defaultView) || (typeof window !== 'undefined' ? window : null);
        if (!d || !d.body) return;

        if (!d.getElementById('magic-virtual-hug-styles')) {
            const s = d.createElement('style');
            s.id = 'magic-virtual-hug-styles';
            s.textContent = `
                .vh-heart-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(0, 0, 0, 0.45);
                    backdrop-filter: blur(4px);
                    -webkit-backdrop-filter: blur(4px);
                    z-index: 100000;
                    opacity: 0;
                    pointer-events: none;
                    transition: opacity 0.5s ease;
                }
                .vh-heart-overlay.show {
                    opacity: 1;
                    pointer-events: auto;
                }
                @keyframes vhHugPulse {
                    0%, 100% { transform: scale(1); }
                    50% { transform: scale(1.15); }
                }
            `;
            (d.head || d.body)?.appendChild(s);
        }

        let overlay = d.getElementById('magic-vh-overlay');
        if (!overlay) {
            overlay = d.createElement('div');
            overlay.id = 'magic-vh-overlay';
            overlay.className = 'vh-heart-overlay';
            d.body.appendChild(overlay);
        }

        const btn = section ? section.querySelector('#vhBtn') : d.getElementById('vhBtn');
        if (section && section.dataset.hugAnimating === 'true') return;
        if (section) section.dataset.hugAnimating = 'true';

        if (btn) {
            btn.innerHTML = '<i class="fas fa-heart" style="color: #fff; animation: vhHugPulse 1s infinite;"></i> <span id="vhBtnText">Hug Received with Love! 💖</span>';
        }

        const petalCount = 50;
        const heartPath = [];
        const winWidth = (w && w.innerWidth) || (d.documentElement && d.documentElement.clientWidth) || 360;
        const winHeight = (w && w.innerHeight) || (d.documentElement && d.documentElement.clientHeight) || 640;
        const centerX = winWidth / 2;
        const centerY = winHeight / 2;
        const scale = Math.min(centerX, centerY) * 0.75;

        overlay.classList.add('show');

        const hugEmoji = d.createElement('div');
        hugEmoji.innerHTML = '&#129303;';
        const isMobile = winWidth <= 480;
        const emojiSize = isMobile ? '90px' : '120px';
        hugEmoji.style.cssText = `
            position: fixed;
            font-size: ${emojiSize};
            z-index: 100006;
            opacity: 0;
            transform: translate(-50%, -50%) scale(0);
            transition: all 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275);
            pointer-events: none;
            filter: drop-shadow(0 10px 30px rgba(0, 0, 0, 0.35));
            left: ${centerX}px;
            top: ${centerY}px;
        `;
        d.body.appendChild(hugEmoji);

        for (let i = 0; i < petalCount; i++) {
            const t = (i / petalCount) * Math.PI * 2;
            const x = 16 * Math.pow(Math.sin(t), 3);
            const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));

            heartPath.push({
                x: centerX + (x / 16) * scale,
                y: centerY + (y / 16) * scale,
                delay: i * 30
            });
        }

        heartPath.forEach((point, index) => {
            const petal = d.createElement('div');
            petal.style.cssText = `
                position: fixed;
                width: 22px;
                height: 22px;
                background-image: url('/assets/rose%20petal.png'), url('/assets/rose petal.png'), url('../assets/rose%20petal.png'), url('../assets/rose petal.png');
                background-size: contain;
                background-repeat: no-repeat;
                pointer-events: none;
                z-index: 100005;
                opacity: 0;
                transform: translate(-50%, -50%) scale(0) rotate(${Math.random() * 360}deg);
                transition: all 1s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                left: ${Math.random() < 0.5 ? -50 : winWidth + 50}px;
                top: ${Math.random() * winHeight}px;
            `;

            d.body.appendChild(petal);

            setTimeout(() => {
                petal.style.opacity = '1';
                petal.style.left = point.x + 'px';
                petal.style.top = point.y + 'px';
                petal.style.transform = `translate(-50%, -50%) scale(1) rotate(${Math.random() * 360}deg)`;
            }, point.delay);

            setTimeout(() => {
                petal.style.opacity = '0';
                petal.style.transform = `translate(-50%, -50%) scale(0) rotate(${Math.random() * 360}deg)`;
            }, (petalCount * 30) + 3000);

            setTimeout(() => {
                petal.remove();
            }, (petalCount * 30) + 4000);
        });

        setTimeout(() => {
            hugEmoji.style.opacity = '1';
            hugEmoji.style.transform = 'translate(-50%, -50%) scale(1)';
        }, (petalCount * 30) + 200);

        let pulseCount = 0;
        const pulseInterval = setInterval(() => {
            if (pulseCount < 6) {
                hugEmoji.style.transform = `translate(-50%, -50%) scale(${1.1 + (pulseCount % 2) * 0.1})`;
                pulseCount++;
            } else {
                clearInterval(pulseInterval);
            }
        }, 500);

        ensureConfetti((cfn) => {
            if (!cfn) return;
            setTimeout(() => {
                cfn({ particleCount: 80, spread: 80, origin: { x: 0.5, y: 0.5 }, colors: ['#ff69b4', '#ff1493', '#ff85a2', '#ffffff'] });
            }, (petalCount * 30) + 400);
        });

        setTimeout(() => {
            hugEmoji.style.opacity = '0';
            hugEmoji.style.transform = 'translate(-50%, -50%) scale(0)';
        }, (petalCount * 30) + 2800);

        setTimeout(() => {
            hugEmoji.remove();
            overlay.classList.remove('show');
            if (section) section.dataset.hugAnimating = 'false';
        }, (petalCount * 30) + 3800);
    }

    // Global runner for Cute Birthday Poster Celebration
    function triggerNamedCardCelebration(sectionEl, e) {
        const section = (sectionEl && sectionEl.nodeType === 1) ? sectionEl : (typeof document !== 'undefined' ? document.getElementById('magic-named-birthday-card-section') : null);
        const d = (section && section.ownerDocument) || (typeof document !== 'undefined' ? document : null);
        const w = (d && d.defaultView) || (typeof window !== 'undefined' ? window : null);
        if (!d || !section) return;

        const cardWrap = section.querySelector('.magic-named-card-wrap') || d.getElementById('magic-named-card-wrap');
        const badge = section.querySelector('.magic-named-card-badge');

        if (cardWrap) {
            cardWrap.classList.remove('bounce');
            void cardWrap.offsetWidth;
            cardWrap.classList.add('bounce');
        }
        if (badge) {
            badge.classList.remove('bouncing');
            void badge.offsetWidth;
            badge.classList.add('bouncing');
        }

        // Play celebration audio
        let audioEl = d.getElementById('magic-named-card-audio');
        if (!audioEl) {
            audioEl = d.createElement('audio');
            audioEl.id = 'magic-named-card-audio';
            audioEl.src = '/assets/sounds/final-revel.mp3';
            audioEl.preload = 'auto';
            audioEl.volume = 0.6;
            audioEl.style.display = 'none';
            (d.body || d.head)?.appendChild(audioEl);
        }
        if (audioEl) {
            audioEl.currentTime = 0;
            audioEl.play().catch(() => { });
        }

        // Calculate celebration center origin (from badge or card center)
        let originX = 0.5;
        let originY = 0.6;
        const originTarget = badge || cardWrap || section;
        if (originTarget && typeof originTarget.getBoundingClientRect === 'function') {
            const rect = originTarget.getBoundingClientRect();
            const winW = (w ? w.innerWidth : 360) || 360;
            const winH = (w ? w.innerHeight : 640) || 640;
            originX = Math.max(0.1, Math.min(0.9, (rect.left + rect.width / 2) / winW));
            originY = Math.max(0.1, Math.min(0.9, (rect.top + rect.height / 2) / winH));
        }

        // Multi-stage confetti cannon burst
        ensureConfetti((cfn) => {
            if (!cfn) return;
            const festiveColors = ['#ff4b72', '#ffd700', '#00b4d8', '#ff8c00', '#ff69b4', '#a0e7e5', '#b4f8c8', '#fbe7c6', '#9c88ff'];
            // 1. Center fountain explosion
            cfn({
                particleCount: 85,
                spread: 90,
                startVelocity: 42,
                origin: { x: originX, y: originY },
                colors: festiveColors,
                zIndex: 999999
            });
            // 2. Left side cannon
            setTimeout(() => {
                cfn({
                    particleCount: 55,
                    angle: 60,
                    spread: 75,
                    startVelocity: 48,
                    origin: { x: Math.max(0.05, originX - 0.22), y: Math.min(0.85, originY + 0.05) },
                    colors: festiveColors,
                    zIndex: 999999
                });
            }, 120);
            // 3. Right side cannon
            setTimeout(() => {
                cfn({
                    particleCount: 55,
                    angle: 120,
                    spread: 75,
                    startVelocity: 48,
                    origin: { x: Math.min(0.95, originX + 0.22), y: Math.min(0.85, originY + 0.05) },
                    colors: festiveColors,
                    zIndex: 999999
                });
            }, 240);
            // 4. Star & sparkle pop
            setTimeout(() => {
                cfn({
                    particleCount: 45,
                    spread: 120,
                    startVelocity: 35,
                    shapes: ['star', 'circle'],
                    scalar: 1.25,
                    origin: { x: originX, y: Math.max(0.2, originY - 0.1) },
                    colors: ['#ffd700', '#ff69b4', '#ffffff', '#ff9f43', '#00d2d3'],
                    zIndex: 999999
                });
            }, 360);
        });

        // Glowing shockwave ripple expanding from the button
        if (section) {
            const shockwave = d.createElement('div');
            shockwave.style.cssText = `
                position: absolute;
                top: ${badge ? (badge.offsetTop + badge.offsetHeight / 2) : (section.offsetHeight * 0.85)}px;
                left: 50%;
                width: 120px;
                height: 120px;
                border-radius: 50%;
                border: 3px solid rgba(255, 215, 0, 0.85);
                box-shadow: 0 0 25px rgba(255, 105, 180, 0.7), inset 0 0 15px rgba(255, 215, 0, 0.6);
                pointer-events: none;
                z-index: 20;
                animation: namedShockwaveExpand 0.9s ease-out forwards;
            `;
            section.appendChild(shockwave);
            setTimeout(() => shockwave.remove(), 950);
        }

        // Scatter 22 cute floating celebratory particles & emojis across 360 degrees
        const emojis = ['🎉', '✨', '🎈', '💖', '🍰', '🍓', '⭐', '🐼', '🐻', '🎊', '🎀', '💫', '🧁', '🌟', '🥳', '🎂'];
        const hostContainer = section || d.body;
        const spawnX = badge ? (badge.offsetLeft + badge.offsetWidth / 2) : (section.offsetWidth / 2);
        const spawnY = badge ? (badge.offsetTop + badge.offsetHeight / 2) : (section.offsetHeight * 0.82);

        for (let i = 0; i < 22; i++) {
            const particle = d.createElement('div');
            const emoji = emojis[i % emojis.length];
            const angle = (i / 22) * Math.PI * 2 + (Math.random() * 0.4 - 0.2);
            const distance = 80 + Math.random() * 140;
            const tx = Math.cos(angle) * distance;
            const ty = Math.sin(angle) * distance - (40 + Math.random() * 50); // Biased upwards
            const rot = (Math.random() * 360 - 180) + 'deg';
            const size = 18 + Math.random() * 16;
            const duration = 1.3 + Math.random() * 0.6;
            const delay = Math.random() * 0.12;

            particle.innerText = emoji;
            particle.style.cssText = `
                position: absolute;
                left: ${spawnX}px;
                top: ${spawnY}px;
                font-size: ${size}px;
                pointer-events: none;
                z-index: 25;
                user-select: none;
                -webkit-user-select: none;
                --tx: ${tx}px;
                --ty: ${ty}px;
                --rot: ${rot};
                animation: namedCelebrationScatter ${duration}s cubic-bezier(0.12, 0.85, 0.32, 1) ${delay}s forwards;
            `;
            hostContainer.appendChild(particle);
            setTimeout(() => particle.remove(), (duration + delay) * 1000 + 200);
        }

        // Glowing light spark particle dots
        for (let j = 0; j < 14; j++) {
            const spark = d.createElement('div');
            const sparkAngle = Math.random() * Math.PI * 2;
            const sparkDist = 60 + Math.random() * 110;
            const stx = Math.cos(sparkAngle) * sparkDist + 'px';
            const sty = (Math.sin(sparkAngle) * sparkDist - 30) + 'px';
            const sparkColor = ['#ffd700', '#ff69b4', '#00f2fe', '#ff9ff3', '#feca57'][j % 5];
            const sparkSize = 6 + Math.random() * 8;

            spark.style.cssText = `
                position: absolute;
                left: ${spawnX}px;
                top: ${spawnY}px;
                width: ${sparkSize}px;
                height: ${sparkSize}px;
                background: ${sparkColor};
                border-radius: 50%;
                box-shadow: 0 0 10px ${sparkColor}, 0 0 20px #fff;
                pointer-events: none;
                z-index: 24;
                --stx: ${stx};
                --sty: ${sty};
                animation: namedSparkleBurst ${0.9 + Math.random() * 0.4}s ease-out forwards;
            `;
            hostContainer.appendChild(spark);
            setTimeout(() => spark.remove(), 1400);
        }
    }

    if (typeof window !== 'undefined') {
        window.triggerBlowAndCutCake = triggerBlowAndCutCake;
        window.triggerCakeSliceTap = triggerCakeSliceTap;
        window.triggerVirtualHug = triggerVirtualHug;
        window.triggerNamedCardCelebration = triggerNamedCardCelebration;
    }

    // === THEGREETER PREMIUM INTERACTIVE LOCK SCREENS ENGINE ===
    /**
 * TheGreeter - Premium Interactive Lock Screens Engine
 * 2 Premium Interactive Lock Screen Designs:
 * 1. Modern Glassmorphic Numeric Keypad Lock (3-6 PIN slots)
 * 2. Number Tumbler Mechanical Lock (3, 4, 6 cylindrical wheels)
 * + Classic Password Lock (backward compatibility)
 * 5 Universal Themes: Romantic Pink, Dreamy Purple, Luxury Black & Gold, Elegant Silver, Cute Pastel
 * Sound Effects ON by default with recipient mute toggle.
 */

    (function (root, factory) {
        const exports = factory();
        if (root) {
            root.GreeterLockEngine = exports;
            root.renderGreeterLock = exports.renderGreeterLock;
            root.removeGreeterLock = exports.removeGreeterLock;
            root.LOCK_THEMES = exports.LOCK_THEMES;
        }
        if (typeof window !== 'undefined') {
            window.GreeterLockEngine = exports;
            window.renderGreeterLock = exports.renderGreeterLock;
            window.removeGreeterLock = exports.removeGreeterLock;
            window.LOCK_THEMES = exports.LOCK_THEMES;
        }
        if (typeof global !== 'undefined') {
            global.GreeterLockEngine = exports;
            global.renderGreeterLock = exports.renderGreeterLock;
            global.removeGreeterLock = exports.removeGreeterLock;
            global.LOCK_THEMES = exports.LOCK_THEMES;
        }
        if (typeof module === 'object' && module.exports) {
            module.exports = exports;
        }
    }(typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : this), function () {

        const LOCK_THEMES = {
            'romantic-pink': {
                id: 'romantic-pink',
                name: 'Romantic Pink',
                nameHi: 'रोमांटिक पिंक',
                icon: '💖',
                ribbonText: 'SECRET SURPRISE LOCK',
                ribbonTextHi: 'सीक्रेट सरप्राइज लॉक',
                cornerChar: '✦',
                frameBorder: '2px solid rgba(255, 105, 180, 0.65)',
                frameInlay: 'rgba(255, 182, 193, 0.35)',
                frameGlow: '0 25px 60px rgba(255, 20, 147, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
                windowBorder: '1.5px solid rgba(255, 182, 193, 0.5)',
                windowGlow: '0 8px 24px rgba(255, 20, 147, 0.3), inset 0 2px 6px rgba(0, 0, 0, 0.35)',
                btnGradient: 'linear-gradient(135deg, #ff2d78 0%, #ff5e9c 50%, #ff85b3 100%)',
                btnGlow: 'rgba(255, 45, 120, 0.55)',
                btnGlowStrong: 'rgba(255, 45, 120, 0.85)',
                defaultMedia: '/assets/media/lock/theme-romantic-pink.jpg',
                bg: 'radial-gradient(ellipse at top, #2d0827 0%, #170415 60%, #0a0109 100%)',
                cardBg: 'linear-gradient(145deg, rgba(255, 182, 193, 0.16), rgba(219, 112, 147, 0.1))',
                cardBorder: 'rgba(255, 105, 180, 0.55)',
                cardShadow: '0 25px 60px rgba(255, 20, 147, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.25)',
                accent: '#ff4d94',
                accentGlow: 'rgba(255, 77, 148, 0.75)',
                textColor: '#ffffff',
                subtextColor: '#ffd1e3',
                slotBg: 'rgba(255, 255, 255, 0.12)',
                slotBorder: 'rgba(255, 105, 180, 0.55)',
                slotActive: '#ff4d94',
                buttonBg: 'linear-gradient(145deg, rgba(255, 255, 255, 0.2), rgba(255, 192, 203, 0.12))',
                buttonText: '#ffffff',
                buttonBorder: 'rgba(255, 255, 255, 0.3)',
                buttonActive: 'linear-gradient(145deg, rgba(255, 77, 148, 0.75), rgba(255, 105, 180, 0.55))',
                tumblerRim: 'linear-gradient(180deg, #ffb3c6 0%, #853753 50%, #ffb3c6 100%)',
                tumblerBg: 'linear-gradient(180deg, #150510 0%, #2b0b20 50%, #150510 100%)',
                confetti: ['#ff4d94', '#ff70a6', '#ffd1e3', '#ffc2d1', '#ffffff']
            },
            'dreamy-purple': {
                id: 'dreamy-purple',
                name: 'Dreamy Purple',
                nameHi: 'ड्रीम पर्पल',
                icon: '🌙',
                ribbonText: 'CELESTIAL MOON LOCK',
                ribbonTextHi: 'सेलेस्टियल मून लॉक',
                cornerChar: '✧',
                frameBorder: '2px solid rgba(192, 132, 252, 0.65)',
                frameInlay: 'rgba(216, 180, 254, 0.35)',
                frameGlow: '0 25px 60px rgba(147, 51, 234, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
                windowBorder: '1.5px solid rgba(216, 180, 254, 0.5)',
                windowGlow: '0 8px 24px rgba(147, 51, 234, 0.35), inset 0 2px 6px rgba(0, 0, 0, 0.4)',
                btnGradient: 'linear-gradient(135deg, #7c3aed 0%, #9333ea 50%, #c084fc 100%)',
                btnGlow: 'rgba(168, 85, 247, 0.55)',
                btnGlowStrong: 'rgba(192, 132, 252, 0.85)',
                defaultMedia: '/assets/media/lock/theme-dreamy-purple.jpg',
                bg: 'radial-gradient(ellipse at top, #1e0d38 0%, #0d061c 60%, #05020c 100%)',
                cardBg: 'linear-gradient(145deg, rgba(168, 85, 247, 0.16), rgba(126, 34, 206, 0.1))',
                cardBorder: 'rgba(168, 85, 247, 0.55)',
                cardShadow: '0 25px 60px rgba(147, 51, 234, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.25)',
                accent: '#c084fc',
                accentGlow: 'rgba(192, 132, 252, 0.8)',
                textColor: '#ffffff',
                subtextColor: '#e9d5ff',
                slotBg: 'rgba(255, 255, 255, 0.1)',
                slotBorder: 'rgba(168, 85, 247, 0.55)',
                slotActive: '#c084fc',
                buttonBg: 'linear-gradient(145deg, rgba(255, 255, 255, 0.16), rgba(168, 85, 247, 0.12))',
                buttonText: '#ffffff',
                buttonBorder: 'rgba(255, 255, 255, 0.25)',
                buttonActive: 'linear-gradient(145deg, rgba(168, 85, 247, 0.7), rgba(126, 34, 206, 0.5))',
                tumblerRim: 'linear-gradient(180deg, #c4a7ff 0%, #4c1d95 50%, #c4a7ff 100%)',
                tumblerBg: 'linear-gradient(180deg, #0c0418 0%, #1a0b30 50%, #0c0418 100%)',
                confetti: ['#c084fc', '#a855f7', '#7e22ce', '#e9d5ff', '#ffffff']
            },
            'luxury-gold': {
                id: 'luxury-gold',
                name: 'Luxury Black & Gold',
                nameHi: 'लक्ज़री गोल्ड',
                icon: '👑',
                ribbonText: 'ROYAL SOVEREIGN LOCK',
                ribbonTextHi: 'रॉयल सोवरेन लॉक',
                cornerChar: '❖',
                frameBorder: '2.5px solid rgba(250, 204, 21, 0.75)',
                frameInlay: 'rgba(254, 240, 138, 0.45)',
                frameGlow: '0 25px 60px rgba(234, 179, 8, 0.4), inset 0 1px 0 rgba(254, 240, 138, 0.5)',
                windowBorder: '2px solid rgba(254, 240, 138, 0.7)',
                windowGlow: '0 8px 24px rgba(234, 179, 8, 0.4), inset 0 2px 8px rgba(0, 0, 0, 0.5)',
                btnGradient: 'linear-gradient(135deg, #b45309 0%, #d97706 30%, #facc15 70%, #fef08a 100%)',
                btnGlow: 'rgba(250, 204, 21, 0.55)',
                btnGlowStrong: 'rgba(250, 204, 21, 0.9)',
                defaultMedia: '/assets/media/lock/theme-luxury-gold.jpg',
                bg: 'radial-gradient(ellipse at top, #1e1608 0%, #100b04 60%, #050301 100%)',
                cardBg: 'linear-gradient(145deg, rgba(234, 179, 8, 0.15), rgba(161, 98, 7, 0.09))',
                cardBorder: 'rgba(234, 179, 8, 0.65)',
                cardShadow: '0 25px 60px rgba(234, 179, 8, 0.32), inset 0 1px 0 rgba(254, 240, 138, 0.35)',
                accent: '#facc15',
                accentGlow: 'rgba(250, 204, 21, 0.85)',
                textColor: '#ffffff',
                subtextColor: '#fef08a',
                slotBg: 'rgba(255, 255, 255, 0.08)',
                slotBorder: 'rgba(234, 179, 8, 0.6)',
                slotActive: '#facc15',
                buttonBg: 'linear-gradient(145deg, rgba(254, 240, 138, 0.16), rgba(202, 138, 4, 0.12))',
                buttonText: '#ffffff',
                buttonBorder: 'rgba(234, 179, 8, 0.4)',
                buttonActive: 'linear-gradient(145deg, rgba(234, 179, 8, 0.7), rgba(161, 98, 7, 0.6))',
                tumblerRim: 'linear-gradient(180deg, #fef08a 0%, #854d0e 50%, #fef08a 100%)',
                tumblerBg: 'linear-gradient(180deg, #0a0804 0%, #1a1408 50%, #0a0804 100%)',
                confetti: ['#facc15', '#eab308', '#ca8a04', '#fef08a', '#ffffff']
            },
            'elegant-silver': {
                id: 'elegant-silver',
                name: 'Elegant Silver',
                nameHi: 'एलिगेंट सिल्वर',
                icon: '💎',
                ribbonText: 'CRYSTAL DIAMOND LOCK',
                ribbonTextHi: 'क्रिस्टल डायमंड लॉक',
                cornerChar: '◆',
                frameBorder: '2px solid rgba(56, 189, 248, 0.7)',
                frameInlay: 'rgba(186, 230, 253, 0.4)',
                frameGlow: '0 25px 60px rgba(56, 189, 248, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.45)',
                windowBorder: '1.5px solid rgba(186, 230, 253, 0.6)',
                windowGlow: '0 8px 24px rgba(56, 189, 248, 0.35), inset 0 2px 6px rgba(0, 0, 0, 0.35)',
                btnGradient: 'linear-gradient(135deg, #0284c7 0%, #38bdf8 50%, #7dd3fc 100%)',
                btnGlow: 'rgba(56, 189, 248, 0.55)',
                btnGlowStrong: 'rgba(56, 189, 248, 0.85)',
                defaultMedia: '/assets/media/lock/theme-elegant-silver.jpg',
                bg: 'radial-gradient(ellipse at top, #1a222f 0%, #0d121a 60%, #06090e 100%)',
                cardBg: 'linear-gradient(145deg, rgba(203, 213, 225, 0.16), rgba(148, 163, 184, 0.09))',
                cardBorder: 'rgba(203, 213, 225, 0.6)',
                cardShadow: '0 25px 60px rgba(148, 163, 184, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
                accent: '#38bdf8',
                accentGlow: 'rgba(56, 189, 248, 0.8)',
                textColor: '#ffffff',
                subtextColor: '#cbd5e1',
                slotBg: 'rgba(255, 255, 255, 0.1)',
                slotBorder: 'rgba(203, 213, 225, 0.55)',
                slotActive: '#38bdf8',
                buttonBg: 'linear-gradient(145deg, rgba(255, 255, 255, 0.16), rgba(148, 163, 184, 0.12))',
                buttonText: '#ffffff',
                buttonBorder: 'rgba(255, 255, 255, 0.3)',
                buttonActive: 'linear-gradient(145deg, rgba(56, 189, 248, 0.6), rgba(14, 116, 144, 0.5))',
                tumblerRim: 'linear-gradient(180deg, #f8fafc 0%, #334155 50%, #f8fafc 100%)',
                tumblerBg: 'linear-gradient(180deg, #030712 0%, #111827 50%, #030712 100%)',
                confetti: ['#38bdf8', '#cbd5e1', '#94a3b8', '#f8fafc', '#ffffff']
            },
            'cute-pastel': {
                id: 'cute-pastel',
                name: 'Cute Pastel',
                nameHi: 'क्यूट पेस्टल',
                icon: '🧸',
                ribbonText: 'SWEET PASTEL LOCK',
                ribbonTextHi: 'स्वीट पेस्टल लॉक',
                cornerChar: '✿',
                frameBorder: '2px solid rgba(251, 146, 60, 0.7)',
                frameInlay: 'rgba(254, 215, 170, 0.45)',
                frameGlow: '0 25px 60px rgba(251, 146, 60, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
                windowBorder: '1.5px solid rgba(254, 215, 170, 0.6)',
                windowGlow: '0 8px 24px rgba(249, 115, 22, 0.32), inset 0 2px 6px rgba(0, 0, 0, 0.35)',
                btnGradient: 'linear-gradient(135deg, #ea580c 0%, #f97316 45%, #fb923c 80%, #fed7aa 100%)',
                btnGlow: 'rgba(249, 115, 22, 0.55)',
                btnGlowStrong: 'rgba(249, 115, 22, 0.85)',
                defaultMedia: '/assets/media/lock/theme-cute-pastel.jpg',
                bg: 'radial-gradient(ellipse at top, #2d1e28 0%, #18101a 60%, #0d080e 100%)',
                cardBg: 'linear-gradient(145deg, rgba(254, 215, 170, 0.18), rgba(251, 191, 36, 0.1))',
                cardBorder: 'rgba(251, 146, 60, 0.55)',
                cardShadow: '0 25px 60px rgba(251, 146, 60, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.25)',
                accent: '#fb923c',
                accentGlow: 'rgba(251, 146, 60, 0.8)',
                textColor: '#ffffff',
                subtextColor: '#fed7aa',
                slotBg: 'rgba(255, 255, 255, 0.12)',
                slotBorder: 'rgba(251, 146, 60, 0.55)',
                slotActive: '#fb923c',
                buttonBg: 'linear-gradient(145deg, rgba(255, 255, 255, 0.22), rgba(254, 215, 170, 0.15))',
                buttonText: '#ffffff',
                buttonBorder: 'rgba(255, 255, 255, 0.35)',
                buttonActive: 'linear-gradient(145deg, rgba(251, 146, 60, 0.7), rgba(249, 115, 22, 0.5))',
                tumblerRim: 'linear-gradient(180deg, #fed7aa 0%, #9a3412 50%, #fed7aa 100%)',
                tumblerBg: 'linear-gradient(180deg, #120a14 0%, #241624 50%, #120a14 100%)',
                confetti: ['#fb923c', '#f472b6', '#38bdf8', '#fed7aa', '#ffffff']
            }
        };

        // Zero-latency Web Audio Synthesizer - Sounds ON by default
        function createSoundEngine(soundEnabled = true, win = null) {
            let audioCtx = null;
            let muted = (soundEnabled === false);

            function getAudioCtx() {
                if (!audioCtx) {
                    try {
                        const targetWin = win || (typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : null));
                        const AudioContextClass = targetWin && (targetWin.AudioContext || targetWin.webkitAudioContext);
                        if (AudioContextClass) audioCtx = new AudioContextClass();
                    } catch (e) { }
                }
                if (audioCtx && audioCtx.state === 'suspended') {
                    audioCtx.resume().catch(() => { });
                }
                return audioCtx;
            }

            function playTick() {
                if (muted) return;
                const ctx = getAudioCtx();
                if (!ctx) return;
                try {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    const filter = ctx.createBiquadFilter();
                    filter.type = 'highpass';
                    filter.frequency.setValueAtTime(1400, ctx.currentTime);
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(2400, ctx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(350, ctx.currentTime + 0.02);
                    gain.gain.setValueAtTime(0.2, ctx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.02);
                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start();
                    osc.stop(ctx.currentTime + 0.025);
                } catch (e) { }
            }

            function resumeAudio() {
                const ctx = getAudioCtx();
                if (ctx && ctx.state === 'suspended') {
                    ctx.resume().catch(() => { });
                }
            }

            // Authentic Mechanical Combination Lock Ratchet & Tumbler Gear Click
            function playTumbler() {
                if (muted) return;
                const ctx = getAudioCtx();
                if (!ctx) return;
                try {
                    const t0 = ctx.currentTime;
                    // Organic micro-detune so consecutive gear teeth clicks feel physical and tactile
                    const detune = (Math.random() - 0.5) * 60;

                    // 1. High metallic spring-pawl snap (transient attack 0 - 15ms)
                    const snapOsc = ctx.createOscillator();
                    const snapGain = ctx.createGain();
                    const snapFilter = ctx.createBiquadFilter();

                    snapFilter.type = 'bandpass';
                    snapFilter.frequency.setValueAtTime(3200 + detune * 4, t0);
                    snapFilter.Q.setValueAtTime(6, t0);

                    snapOsc.type = 'triangle';
                    snapOsc.frequency.setValueAtTime(4200, t0);
                    snapOsc.frequency.exponentialRampToValueAtTime(800, t0 + 0.012);

                    snapGain.gain.setValueAtTime(0.35, t0);
                    snapGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.015);

                    snapOsc.connect(snapFilter);
                    snapFilter.connect(snapGain);
                    snapGain.connect(ctx.destination);

                    snapOsc.start(t0);
                    snapOsc.stop(t0 + 0.018);

                    // 2. Secondary pawl rebound tap (settling into gear tooth 7ms - 24ms)
                    const tapOsc = ctx.createOscillator();
                    const tapGain = ctx.createGain();
                    const tapFilter = ctx.createBiquadFilter();

                    tapFilter.type = 'bandpass';
                    tapFilter.frequency.setValueAtTime(2100 + detune * 2, t0 + 0.006);
                    tapFilter.Q.setValueAtTime(4.5, t0 + 0.006);

                    tapOsc.type = 'square';
                    tapOsc.frequency.setValueAtTime(2400, t0 + 0.006);
                    tapOsc.frequency.exponentialRampToValueAtTime(400, t0 + 0.022);

                    tapGain.gain.setValueAtTime(0.0, t0);
                    tapGain.gain.setValueAtTime(0.24, t0 + 0.006);
                    tapGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.024);

                    tapOsc.connect(tapFilter);
                    tapFilter.connect(tapGain);
                    tapGain.connect(ctx.destination);

                    tapOsc.start(t0 + 0.006);
                    tapOsc.stop(t0 + 0.026);

                    // 3. Resonant metallic body ring (brass/steel tumbler clink 0 - 45ms)
                    const ringOsc = ctx.createOscillator();
                    const ringGain = ctx.createGain();

                    ringOsc.type = 'sine';
                    ringOsc.frequency.setValueAtTime(980 + detune, t0);
                    ringOsc.frequency.exponentialRampToValueAtTime(420, t0 + 0.045);

                    ringGain.gain.setValueAtTime(0.18, t0);
                    ringGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.045);

                    ringOsc.connect(ringGain);
                    ringGain.connect(ctx.destination);

                    ringOsc.start(t0);
                    ringOsc.stop(t0 + 0.05);

                    // 4. Low mechanical lock housing thump (tactile inertia)
                    const thudOsc = ctx.createOscillator();
                    const thudGain = ctx.createGain();

                    thudOsc.type = 'triangle';
                    thudOsc.frequency.setValueAtTime(190, t0);
                    thudOsc.frequency.exponentialRampToValueAtTime(60, t0 + 0.035);

                    thudGain.gain.setValueAtTime(0.22, t0);
                    thudGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.035);

                    thudOsc.connect(thudGain);
                    thudGain.connect(ctx.destination);

                    thudOsc.start(t0);
                    thudOsc.stop(t0 + 0.04);
                } catch (e) { }
            }

            function playBeep(noteIndex = 0) {
                if (muted) return;
                const ctx = getAudioCtx();
                if (!ctx) return;
                try {
                    const notes = [523.25, 587.33, 659.25, 698.46, 783.99, 880.00, 987.77, 1046.50, 1174.66, 1318.51];
                    const freq = notes[noteIndex % notes.length] || 523.25;
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(freq, ctx.currentTime);
                    gain.gain.setValueAtTime(0.15, ctx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start();
                    osc.stop(ctx.currentTime + 0.09);
                } catch (e) { }
            }

            function playUnlock(audioEl) {
                if (muted) return;
                if (audioEl) {
                    try {
                        audioEl.currentTime = 0;
                        audioEl.play().catch(() => { });
                    } catch (e) { }
                }
            }

            function playWrong(audioEl) {
                if (muted) return;
                if (audioEl) {
                    try {
                        audioEl.currentTime = 0;
                        audioEl.play().catch(() => { });
                    } catch (e) { }
                }
            }

            return {
                playTick,
                playTumbler,
                playBeep,
                playUnlock,
                playWrong,
                resumeAudio,
                isMuted: () => muted,
                setMuted: (val) => { muted = !!val; }
            };
        }

        // Thematic SVG Illustrations
        function getThematicIllustration(themeId) {
            if (themeId === 'romantic-pink') {
                return '<svg viewBox="0 0 240 180" class="lock-thematic-svg"><defs><linearGradient id="rp-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffe29f"/><stop offset="50%" stop-color="#d4af37"/><stop offset="100%" stop-color="#8a6d1b"/></linearGradient><linearGradient id="rp-heart" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ff75a0"/><stop offset="50%" stop-color="#ff4382"/><stop offset="100%" stop-color="#c9184a"/></linearGradient><radialGradient id="rp-bear" cx="40%" cy="40%" r="60%"><stop offset="0%" stop-color="#fff5f0"/><stop offset="60%" stop-color="#eddcd2"/><stop offset="100%" stop-color="#d5bdaf"/></radialGradient></defs><circle cx="120" cy="95" r="75" fill="rgba(255, 105, 180, 0.15)"/><path d="M 98 75 V 45 C 98 25 142 25 142 45 V 75" fill="none" stroke="url(#rp-gold)" stroke-width="12" stroke-linecap="round"/><circle cx="50" cy="45" r="16" fill="url(#rp-bear)"/><circle cx="50" cy="45" r="9" fill="#ffb3c6"/><circle cx="85" cy="40" r="14" fill="url(#rp-bear)"/><circle cx="85" cy="40" r="8" fill="#ffb3c6"/><ellipse cx="65" cy="62" rx="26" ry="24" fill="url(#rp-bear)"/><ellipse cx="58" cy="64" rx="10" ry="8" fill="#fff"/><ellipse cx="56" cy="62" rx="4" ry="2.5" fill="#4a2e2b"/><circle cx="53" cy="56" r="3" fill="#331811"/><circle cx="65" cy="54" r="3" fill="#331811"/><circle cx="54" cy="55" r="1" fill="#fff"/><circle cx="66" cy="53" r="1" fill="#fff"/><circle cx="48" cy="63" r="3" fill="#ff99bb" opacity="0.6"/><circle cx="70" cy="61" r="3" fill="#ff99bb" opacity="0.6"/><ellipse cx="88" cy="78" rx="11" ry="8" fill="url(#rp-bear)" transform="rotate(-15 88 78)"/><path d="M 120 70 C 100 45 65 55 68 90 C 70 120 120 155 120 155 C 120 155 170 120 172 90 C 175 55 140 45 120 70 Z" fill="url(#rp-heart)" stroke="url(#rp-gold)" stroke-width="4"/><path d="M 120 78 C 106 58 80 65 82 92 C 84 114 120 142 120 142 C 120 142 156 114 158 92 C 160 65 134 58 120 78 Z" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="2"/><circle cx="120" cy="98" r="7" fill="#3a0418"/><polygon points="116,98 124,98 126,114 114,114" fill="#3a0418"/><path d="M 142 56 C 158 45 175 52 165 65 C 152 75 140 60 142 56 Z" fill="#ff75a0"/><path d="M 142 56 C 132 42 122 55 135 65 C 145 72 142 56 142 56 Z" fill="#ff4382"/><circle cx="140" cy="60" r="5" fill="#c9184a"/><circle cx="175" cy="130" r="12" fill="#e63946"/><circle cx="173" cy="128" r="8" fill="#ff4d6d"/><circle cx="192" cy="140" r="10" fill="#c9184a"/><polygon points="190,35 193,42 200,45 193,48 190,55 187,48 180,45 187,42" fill="#ffd166"/><polygon points="30,60 32,65 37,67 32,69 30,74 28,69 23,67 28,65" fill="#ffd166"/></svg>';
            } else if (themeId === 'dreamy-purple') {
                return '<svg viewBox="0 0 240 180" class="lock-thematic-svg"><defs><linearGradient id="dp-moon" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffbeb"/><stop offset="60%" stop-color="#fde047"/><stop offset="100%" stop-color="#ca8a04"/></linearGradient><linearGradient id="dp-star" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff"/><stop offset="100%" stop-color="#facc15"/></linearGradient><linearGradient id="dp-cloud" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="rgba(255,255,255,0.4)"/><stop offset="100%" stop-color="rgba(192,132,252,0.2)"/></linearGradient></defs><path d="M 175 35 C 145 35 125 55 125 85 C 125 115 150 135 180 135 C 160 135 142 120 142 85 C 142 55 160 38 175 35 Z" fill="url(#dp-moon)"/><path d="M 50 145 C 40 145 30 138 32 126 C 33 115 45 110 52 112 C 58 100 75 96 86 104 C 95 92 115 90 128 100 C 140 92 162 96 168 110 C 178 110 186 118 185 128 C 184 138 175 145 165 145 Z" fill="url(#dp-cloud)"/><ellipse cx="95" cy="120" rx="30" ry="22" fill="#ffffff"/><polygon points="75,100 82,82 92,94" fill="#ffffff"/><polygon points="78,98 83,87 90,95" fill="#f472b6"/><polygon points="102,94 112,82 118,100" fill="#ffffff"/><polygon points="105,95 111,87 116,98" fill="#f472b6"/><ellipse cx="95" cy="108" rx="20" ry="16" fill="#ffffff"/><path d="M 86 108 Q 90 103 94 108" fill="none" stroke="#4c1d95" stroke-width="2.5" stroke-linecap="round"/><path d="M 102 108 Q 106 103 110 108" fill="none" stroke="#4c1d95" stroke-width="2.5" stroke-linecap="round"/><polygon points="98,111 96,114 100,114" fill="#f472b6"/><polygon points="125,95 132,108 146,110 136,120 138,135 125,127 112,135 114,120 104,110 118,108" fill="url(#dp-star)"/><circle cx="118" cy="116" r="6" fill="#fff"/><circle cx="132" cy="116" r="6" fill="#fff"/><line x1="60" y1="20" x2="60" y2="60" stroke="#fef08a" stroke-width="1.5" stroke-dasharray="2 2"/><polygon points="60,60 63,66 70,67 65,72 66,79 60,75 54,79 55,72 50,67 57,66" fill="#facc15"/><line x1="195" y1="20" x2="195" y2="70" stroke="#fef08a" stroke-width="1.5" stroke-dasharray="2 2"/><polygon points="195,70 197,75 203,76 199,80 200,86 195,83 190,86 191,80 187,76 193,75" fill="#facc15"/></svg>';
            } else if (themeId === 'luxury-gold') {
                return '<svg viewBox="0 0 240 180" class="lock-thematic-svg"><defs><linearGradient id="lg-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffbeb"/><stop offset="25%" stop-color="#fef08a"/><stop offset="50%" stop-color="#eab308"/><stop offset="75%" stop-color="#ca8a04"/><stop offset="100%" stop-color="#854d0e"/></linearGradient><linearGradient id="lg-ruby" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ff4d6d"/><stop offset="100%" stop-color="#800f2f"/></linearGradient></defs><circle cx="120" cy="90" r="75" fill="rgba(234,179,8,0.18)"/><path d="M 60 120 C 100 130 140 130 180 120 L 175 135 C 140 145 100 145 65 135 Z" fill="url(#lg-gold)"/><circle cx="85" cy="128" r="4" fill="url(#lg-ruby)"/><circle cx="120" cy="132" r="5" fill="#38bdf8"/><circle cx="155" cy="128" r="4" fill="url(#lg-ruby)"/><path d="M 60 120 L 65 75 L 90 95 L 120 50 L 150 95 L 175 75 L 180 120 Z" fill="url(#lg-gold)" stroke="#fef08a" stroke-width="2"/><circle cx="65" cy="72" r="6" fill="#fef08a"/><circle cx="90" cy="93" r="5" fill="url(#lg-ruby)"/><circle cx="120" cy="46" r="8" fill="#fff" stroke="#facc15" stroke-width="2"/><circle cx="150" cy="93" r="5" fill="url(#lg-ruby)"/><circle cx="175" cy="72" r="6" fill="#fef08a"/><polygon points="120,30 123,38 131,41 123,44 120,52 117,44 109,41 117,38" fill="#fff"/><circle cx="55" cy="142" r="14" fill="#991b1b"/><circle cx="53" cy="140" r="10" fill="#dc2626"/><circle cx="185" cy="142" r="14" fill="#991b1b"/><circle cx="187" cy="140" r="10" fill="#dc2626"/><polygon points="40,65 42,72 49,74 42,76 40,83 38,76 31,74 38,72" fill="#fef08a"/><polygon points="200,65 202,72 209,74 202,76 200,83 198,76 191,74 198,72" fill="#fef08a"/></svg>';
            } else if (themeId === 'elegant-silver') {
                return '<svg viewBox="0 0 240 180" class="lock-thematic-svg"><defs><linearGradient id="es-chrome" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="35%" stop-color="#cbd5e1"/><stop offset="55%" stop-color="#94a3b8"/><stop offset="85%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#64748b"/></linearGradient><linearGradient id="es-gem" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="50%" stop-color="#7dd3fc"/><stop offset="100%" stop-color="#0284c7"/></linearGradient></defs><circle cx="120" cy="90" r="75" fill="rgba(56,189,248,0.15)"/><polygon points="120,25 185,75 120,160 55,75" fill="url(#es-chrome)" stroke="#ffffff" stroke-width="3"/><polygon points="120,40 165,80 120,145 75,80" fill="url(#es-gem)" opacity="0.9"/><polygon points="120,40 120,145 75,80" fill="rgba(255,255,255,0.2)"/><polygon points="120,40 165,80 120,95" fill="rgba(255,255,255,0.4)"/><polygon points="120,15 123,28 136,31 123,34 120,47 117,34 104,31 117,28" fill="#fff"/><polygon points="60,70 62,77 69,79 62,81 60,88 58,81 51,79 58,77" fill="#fff"/><polygon points="180,70 182,77 189,79 182,81 180,88 178,81 171,79 178,77" fill="#fff"/></svg>';
            } else {
                // cute-pastel
                return '<svg viewBox="0 0 240 180" class="lock-thematic-svg"><defs><linearGradient id="cp-box" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fed7aa"/><stop offset="50%" stop-color="#fdba74"/><stop offset="100%" stop-color="#fb923c"/></linearGradient></defs><circle cx="85" cy="45" r="14" fill="#d97706"/><circle cx="85" cy="45" r="8" fill="#fed7aa"/><circle cx="155" cy="45" r="14" fill="#d97706"/><circle cx="155" cy="45" r="8" fill="#fed7aa"/><circle cx="120" cy="65" r="32" fill="#b45309"/><polygon points="120,15 105,45 135,45" fill="#f43f5e"/><circle cx="120" cy="15" r="4" fill="#fef08a"/><ellipse cx="120" cy="72" rx="14" ry="11" fill="#fed7aa"/><ellipse cx="120" cy="68" rx="5" ry="3.5" fill="#451a03"/><circle cx="108" cy="62" r="3.5" fill="#1c1917"/><circle cx="132" cy="62" r="3.5" fill="#1c1917"/><rect x="75" y="95" width="90" height="65" rx="10" fill="url(#cp-box)" stroke="#f97316" stroke-width="2"/><rect x="112" y="95" width="16" height="65" fill="#f43f5e"/><rect x="75" y="122" width="90" height="12" fill="#f43f5e"/><path d="M 120 95 C 105 80 85 90 102 98 C 112 102 120 95 120 95 Z" fill="#f43f5e"/><circle cx="120" cy="96" r="5" fill="#e11d48"/><ellipse cx="80" cy="110" rx="9" ry="7" fill="#b45309" transform="rotate(20 80 110)"/><ellipse cx="160" cy="110" rx="9" ry="7" fill="#b45309" transform="rotate(-20 160 110)"/><circle cx="45" cy="50" r="3" fill="#f43f5e"/><rect x="185" y="45" width="6" height="6" fill="#38bdf8" transform="rotate(25 185 45)"/><polygon points="55,140 58,146 64,148 58,150 55,156 52,150 46,148 52,146" fill="#facc15"/></svg>';
            }
        }

        // Parse config helper
        function parseLockConfig(lockConfig) {
            const cfg = (typeof lockConfig === 'object' && lockConfig !== null) ? lockConfig : { text: String(lockConfig || '1234') };
            const rawText = (cfg.text && String(cfg.text).trim()) ? String(cfg.text).trim() : '1234';
            let lockType = cfg.lockType || 'keypad';
            if (lockType === 'rotary') lockType = 'keypad'; // Fallback if rotary requested
            const themeId = cfg.theme || 'romantic-pink';

            // Smart auto-detection of digits from numeric code length (3-6)
            let numericCode = rawText.replace(/\D/g, '');
            if (!numericCode) numericCode = '1234';
            let digits = Math.max(3, Math.min(6, numericCode.length));
            if (numericCode.length < digits) numericCode = numericCode.padEnd(digits, '0');
            if (numericCode.length > digits) numericCode = numericCode.slice(0, digits);

            const hintEnabled = !!cfg.hintEnabled;
            const hintText = (cfg.hintText && String(cfg.hintText).trim()) ? String(cfg.hintText).trim() : '';
            const customImage = cfg.customImage || '';
            const soundEnabled = true; // Sounds always ON by default

            return {
                rawText,
                lockType,
                themeId,
                digits,
                hintEnabled,
                hintText,
                customImage,
                soundEnabled,
                numericCode
            };
        }

        // Inject or ensure CSS styles in document
        function injectLockStyles(doc, theme) {
            if (doc.getElementById('greeter-lock-styles')) {
                doc.getElementById('greeter-lock-styles').remove();
            }
            const style = doc.createElement('style');
            style.id = 'greeter-lock-styles';
            style.setAttribute('data-lock-styles', 'true');
            style.textContent = `
      #lock-overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483649;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        color: #ffffff;
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        opacity: 1;
        transition: opacity 0.6s cubic-bezier(0.16, 1, 0.3, 1), transform 0.6s cubic-bezier(0.16, 1, 0.3, 1);
        padding: clamp(6px, 1.5vh, 14px);
        box-sizing: border-box;
        overflow: hidden; /* Zero scrollbar: Auto-Fit engine dynamically scales content to 100% viewport fit */
        --theme-card-bg: ${theme.cardBg};
        --theme-card-border: ${theme.cardBorder};
        --theme-card-shadow: ${theme.cardShadow};
        --theme-frame-border: ${theme.frameBorder || ('2px solid ' + theme.cardBorder)};
        --theme-frame-inlay: ${theme.frameInlay || 'rgba(255,255,255,0.35)'};
        --theme-frame-glow: ${theme.frameGlow || theme.cardShadow};
        --theme-window-border: ${theme.windowBorder || '1.5px solid rgba(255,255,255,0.35)'};
        --theme-window-glow: ${theme.windowGlow || '0 8px 24px rgba(0,0,0,0.35)'};
        --theme-accent: ${theme.accent};
        --theme-accent-glow: ${theme.accentGlow || theme.accent};
      }
      #lock-overlay * {
        box-sizing: border-box;
        user-select: none;
        -webkit-user-select: none;
      }
      .lock-mute-btn {
        position: absolute;
        top: clamp(10px, 1.8vh, 16px);
        right: clamp(10px, 1.8vw, 16px);
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: rgba(255,255,255,0.12);
        border: 1px solid rgba(255,255,255,0.25);
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        font-size: 14px;
        z-index: 40;
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        transition: background 0.2s ease, transform 0.2s ease;
      }
      .lock-mute-btn:hover {
        background: rgba(255,255,255,0.25);
        transform: scale(1.06);
      }

      /* Unified Content Wrapper: On Mobile, combines both image and keypad into ONE seamless card */
      .lock-content-wrap {
        position: relative;
        z-index: 10;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 100%;
        max-width: clamp(320px, 92vw, 420px);
        margin: auto;
        box-sizing: border-box;
        border-radius: clamp(24px, 4.5vw, 32px);
        background: var(--theme-card-bg, rgba(255, 255, 255, 0.08));
        border: 1.5px solid var(--theme-card-border, rgba(255, 255, 255, 0.28));
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.42), var(--theme-card-shadow, inset 0 1px 0 rgba(255, 255, 255, 0.25));
        backdrop-filter: blur(24px);
        -webkit-backdrop-filter: blur(24px);
        padding: clamp(14px, 2.2vh, 20px) clamp(14px, 3.5vw, 22px);
        gap: clamp(6px, 1.2vh, 10px);
        transform-origin: center center;
        will-change: transform;
        transition: transform 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      }

      /* Single Column Stage Elements on Mobile */
      .lock-stage-left {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
      }
      .lock-stage-right {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 100%;
        text-align: center;
      }

      /* Mobile Hero Picture Presentation (Seamlessly Integrated inside the Unified Card) */
      .lock-arch-card {
        position: relative;
        width: auto !important;
        max-width: 100% !important;
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        outline: none !important;
        padding: 0 !important;
        animation: none !important;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        margin: 0 auto;
      }
      .lock-card-halo {
        display: none !important;
      }
      .lock-frame-corner {
        display: none !important;
      }
      .lock-arch-badge {
        position: absolute;
        top: -11px;
        left: 50%;
        transform: translateX(-50%);
        width: 30px;
        height: 30px;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.22);
        border: 1.5px solid rgba(255, 255, 255, 0.65);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 14px;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
        z-index: 8;
      }
      /* Mobile Picture Display Window: Enlarged, 1:1 Aspect Ratio with Zero-Cutting */
      .lock-arch-window {
        position: relative;
        width: clamp(140px, 22vh, 180px);
        aspect-ratio: 1 / 1;
        height: auto;
        border-radius: clamp(18px, 3.2vw, 24px);
        overflow: hidden;
        border: 1.8px solid rgba(255, 255, 255, 0.5);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.38), inset 0 1px 3px rgba(255, 255, 255, 0.35);
        background: rgba(0, 0, 0, 0.25);
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 4px auto clamp(4px, 1vh, 8px) auto;
      }
      .lock-media-img {
        width: 100%;
        height: 100%;
        object-fit: contain; /* Guarantees 100% full picture with zero cutting */
        display: block;
        border-radius: inherit;
        transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .lock-arch-card:hover .lock-media-img {
        transform: scale(1.03);
      }
      .lock-thematic-svg {
        width: 100%;
        height: 100%;
        display: block;
        transition: transform 0.4s ease;
      }
      .lock-custom-img-wrap {
        width: 100%;
        height: 100%;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .lock-custom-img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
      }
      /* Hide redundant ribbon subtitle on mobile */
      .lock-arch-subtitle {
        display: none !important;
      }

      /* Mobile Interactive Keypad Section (Seamlessly inside the Unified Card) */
      .lock-card {
        position: relative;
        width: 100% !important;
        max-width: 100% !important;
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        padding: 0 !important;
        display: flex;
        flex-direction: column;
        align-items: center;
        box-sizing: border-box;
        transition: all 0.3s ease;
        margin: 0 auto !important;
      }
      /* Hide redundant eyebrow tag on mobile */
      .lock-eyebrow {
        display: none !important;
      }
      .lock-title {
        font-size: clamp(1.25rem, 4.4vw, 1.55rem);
        font-weight: 800;
        font-family: 'Outfit', 'Inter', sans-serif;
        letter-spacing: -0.3px;
        margin: 0 0 2px 0;
        line-height: 1.15;
      }
      .lock-subtitle {
        font-size: clamp(0.8rem, 2.8vw, 0.92rem);
        margin: 0 0 clamp(8px, 1.3vh, 12px) 0;
        opacity: 0.88;
      }
      .lock-hint-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border-radius: 20px;
        background: rgba(255, 255, 255, 0.12);
        border: 1px solid rgba(255, 255, 255, 0.22);
        font-size: 11px;
        margin-bottom: 8px;
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
      }
      .lock-status-msg {
        min-height: 14px;
        font-size: 11px;
        font-weight: 600;
        margin-top: 4px;
        transition: color 0.3s;
      }
      .lock-status-msg.error {
        color: #ef4444;
      }
      /* Hide redundant footer note on mobile */
      .lock-footer-note {
        display: none !important;
      }

      /* === TABLET, LAPTOP & PC RESPONSIVE TWO-SECTION LAYOUT (Large, Majestic & Perfectly Balanced) === */
      @media (min-width: 650px) and (min-height: 380px) {
        #lock-overlay {
          padding: clamp(14px, 2.5vh, 40px) clamp(16px, 2.5vw, 48px) !important;
          justify-content: center !important;
        }
        .lock-content-wrap {
          flex-direction: row !important;
          justify-content: center !important;
          align-items: center !important;
          max-width: clamp(980px, 88vw, 1280px) !important;
          gap: clamp(28px, 4.8vw, 72px) !important;
          padding: clamp(8px, 1.4vh, 20px) !important;
          margin: auto !important;
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
        }
        .lock-stage-left {
          flex: 0 0 auto !important;
          justify-content: flex-end !important;
          align-items: center !important;
          width: auto !important;
        }
        .lock-stage-left .lock-arch-card {
          width: clamp(320px, 30vw, 440px) !important;
          padding: clamp(14px, 1.6vw, 20px) clamp(14px, 1.6vw, 20px) clamp(16px, 1.8vh, 22px) clamp(14px, 1.6vw, 20px) !important;
          border-radius: clamp(26px, 2.8vw, 36px) !important;
          background: var(--theme-card-bg) !important;
          border: var(--theme-frame-border) !important;
          box-shadow: var(--theme-frame-glow) !important;
          outline: 1.5px solid var(--theme-frame-inlay) !important;
          outline-offset: -5px !important;
          animation: floatLockCard 4.6s ease-in-out infinite !important;
          backdrop-filter: blur(20px) !important;
          -webkit-backdrop-filter: blur(20px) !important;
          display: flex !important;
          flex-direction: column !important;
          align-items: center !important;
          justify-content: center !important;
        }
        .lock-stage-left .lock-card-halo {
          display: block !important;
        }
        .lock-stage-left .lock-arch-window {
          width: 100% !important;
          height: auto !important;
          aspect-ratio: 1 / 1 !important;
          border-radius: clamp(18px, 2vw, 24px) !important;
          margin: 0 auto !important;
          border: var(--theme-window-border) !important;
          box-shadow: var(--theme-window-glow) !important;
        }
        .lock-stage-left .lock-arch-badge {
          top: -14px !important;
          width: 34px !important;
          height: 34px !important;
          font-size: 16px !important;
        }
        .lock-stage-left .lock-arch-subtitle {
          display: flex !important;
          margin-top: clamp(10px, 1.4vh, 14px) !important;
          font-size: clamp(0.72rem, 1vw, 0.86rem) !important;
          letter-spacing: 2px !important;
        }
        .lock-stage-right {
          flex: 0 1 auto !important;
          align-items: center !important;
          justify-content: center !important;
          max-width: clamp(380px, 42vw, 540px) !important;
          text-align: center !important;
        }
        .lock-stage-right .lock-card {
          width: 100% !important;
          max-width: 100% !important;
          padding: clamp(18px, 2.6vh, 32px) clamp(20px, 2.6vw, 36px) !important;
          border-radius: 28px !important;
          background: var(--theme-card-bg) !important;
          border: 1.5px solid var(--theme-card-border) !important;
          box-shadow: var(--theme-card-shadow) !important;
          backdrop-filter: blur(20px) !important;
          -webkit-backdrop-filter: blur(20px) !important;
        }
        .lock-stage-right .lock-eyebrow {
          display: inline-flex !important;
          font-size: clamp(0.72rem, 1vw, 0.88rem) !important;
          letter-spacing: 2.4px !important;
          margin-bottom: clamp(4px, 0.8vh, 8px) !important;
        }
        .lock-stage-right .lock-title {
          font-size: clamp(1.6rem, 2.8vw, 2.5rem) !important;
          letter-spacing: -0.4px !important;
          margin: 0 0 clamp(4px, 0.8vh, 8px) 0 !important;
        }
        .lock-stage-right .lock-subtitle {
          font-size: clamp(0.88rem, 1.2vw, 1.08rem) !important;
          margin-bottom: clamp(10px, 1.6vh, 16px) !important;
        }
        .lock-stage-right .lock-footer-note {
          display: block !important;
          font-size: clamp(0.7rem, 0.95vw, 0.82rem) !important;
          opacity: 0.68;
          margin-top: clamp(8px, 1.2vh, 12px) !important;
          letter-spacing: 0.5px !important;
        }
      }

      /* === MODERN GLASSMORPHIC NUMERIC KEYPAD === */
      .keypad-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 100%;
        max-width: clamp(280px, 30vw, 380px);
        margin: 0 auto;
        box-sizing: border-box;
      }
      .keypad-slots-row {
        display: flex;
        justify-content: center;
        align-items: center;
        gap: clamp(8px, 1.6vw, 15px);
        margin: clamp(6px, 1vh, 10px) auto clamp(12px, 1.8vh, 20px);
        width: 100%;
        transition: transform 0.25s ease;
      }
      .keypad-slot {
        position: relative;
        width: clamp(42px, 4.4vw, 58px);
        height: clamp(46px, 4.8vw, 62px);
        border-radius: 18px;
        border: 2px solid rgba(255, 255, 255, 0.28);
        background: rgba(255, 255, 255, 0.08);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.28), inset 0 1px 2px rgba(255, 255, 255, 0.35);
        transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        overflow: hidden;
      }
      .keypad-slot.filled {
        transform: translateY(-2px) scale(1.05);
        background: rgba(255, 255, 255, 0.18);
      }
      .keypad-slot-dot {
        font-size: clamp(20px, 2vw, 26px);
        font-weight: 700;
        line-height: 1;
        opacity: 0;
        transform: scale(0.2);
        transition: all 0.22s cubic-bezier(0.34, 1.56, 0.64, 1);
        text-shadow: 0 0 14px currentColor;
        pointer-events: none;
      }
      .keypad-slot.filled .keypad-slot-dot {
        opacity: 1;
        transform: scale(1);
      }
      .keypad-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: clamp(6px, 1.1vh, 12px) clamp(10px, 1.8vw, 16px);
        width: 100%;
        max-width: clamp(270px, 28vw, 360px);
        margin: 0 auto;
        box-sizing: border-box;
      }
      .keypad-btn {
        position: relative;
        width: 100%;
        height: clamp(44px, 5.8vh, 58px);
        max-width: 96px;
        border-radius: 999px;
        font-family: 'Outfit', 'Poppins', 'Inter', -apple-system, sans-serif;
        font-size: clamp(1.2rem, 1.8vw, 1.5rem);
        font-weight: 600;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        outline: none;
        box-sizing: border-box;
        border: 1.5px solid rgba(255, 255, 255, 0.28);
        background: rgba(255, 255, 255, 0.12);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        box-shadow: 0 8px 18px rgba(0, 0, 0, 0.22), inset 0 2px 2px rgba(255, 255, 255, 0.35);
        color: #ffffff;
        transition: transform 0.12s ease, background 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
        touch-action: manipulation;
        user-select: none;
        -webkit-user-select: none;
      }
      .keypad-btn:hover {
        background: rgba(255, 255, 255, 0.24);
        border-color: rgba(255, 255, 255, 0.55);
        box-shadow: 0 12px 24px rgba(0, 0, 0, 0.32), inset 0 2px 3px rgba(255, 255, 255, 0.5);
        transform: translateY(-2px);
      }
      .keypad-btn:active {
        transform: scale(0.92);
        background: rgba(255, 255, 255, 0.38);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
      }
      .keypad-btn.action-btn {
        font-size: clamp(1rem, 1.6vw, 1.25rem);
        color: rgba(255, 255, 255, 0.88);
        background: rgba(255, 255, 255, 0.08);
      }
      .keypad-btn.action-btn:hover {
        background: rgba(255, 255, 255, 0.2);
      }

      .lock-cta-btn {
        position: relative;
        overflow: hidden;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        padding: clamp(11px, 1.6vh, 15px) clamp(30px, 3.5vw, 44px);
        border-radius: 999px;
        border: 1.5px solid rgba(255, 255, 255, 0.45);
        background: var(--btn-gradient, linear-gradient(135deg, #7b5df6, #ff7a2f));
        color: #ffffff;
        font-family: 'Outfit', 'Inter', -apple-system, sans-serif;
        font-size: clamp(13px, 1.4vw, 16px);
        font-weight: 800;
        letter-spacing: 1.5px;
        text-transform: uppercase;
        cursor: pointer;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.4), 0 0 24px var(--btn-glow, rgba(123, 93, 246, 0.4)), inset 0 1.5px 0 rgba(255, 255, 255, 0.55), inset 0 -2px 0 rgba(0, 0, 0, 0.25);
        transition: all 0.28s cubic-bezier(0.2, 0.85, 0.35, 1.2);
        user-select: none;
        -webkit-user-select: none;
        margin-top: clamp(10px, 1.6vh, 16px);
      }
      .lock-cta-btn:hover {
        transform: translateY(-2px) scale(1.02);
        box-shadow: 0 14px 34px rgba(0, 0, 0, 0.5), 0 0 32px var(--btn-glow-strong, rgba(123, 93, 246, 0.7)), inset 0 1.5px 0 rgba(255, 255, 255, 0.7);
        border-color: rgba(255, 255, 255, 0.7);
      }
      .lock-cta-btn:active {
        transform: translateY(1px) scale(0.97);
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35), 0 0 16px var(--btn-glow, rgba(123, 93, 246, 0.3));
      }

      /* === 3D ROLLING TUMBLER WHEELS === */
      .tumbler-chassis {
        position: relative;
        width: 100%;
        max-width: 380px;
        padding: 16px 14px;
        border-radius: 22px;
        border: 2px solid rgba(255,255,255,0.25);
        box-shadow: 0 18px 40px rgba(0,0,0,0.55), inset 0 2px 4px rgba(255,255,255,0.25);
        display: flex;
        justify-content: center;
        gap: 10px;
        margin-bottom: 16px;
        overflow: hidden;
      }
      .tumbler-chassis::before {
        content: '';
        position: absolute;
        top: 7px;
        left: 7px;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #94a3b8;
        box-shadow: 0 0 4px rgba(0,0,0,0.6);
      }
      .tumbler-chassis::after {
        content: '';
        position: absolute;
        top: 7px;
        right: 7px;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #94a3b8;
        box-shadow: 0 0 4px rgba(0,0,0,0.6);
      }
      .tumbler-col {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        flex: 1;
        max-width: 68px;
      }
      .tumbler-arrow {
        width: 36px;
        height: 28px;
        border-radius: 10px;
        background: rgba(255,255,255,0.12);
        border: 1px solid rgba(255,255,255,0.25);
        color: #ffffff;
        font-size: 11px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.2s cubic-bezier(0.2, 0.85, 0.35, 1.2);
        user-select: none;
      }
      .tumbler-arrow:hover {
        background: rgba(255,255,255,0.3);
        transform: scale(1.12);
        box-shadow: 0 0 10px rgba(255,255,255,0.3);
      }
      .tumbler-arrow:active {
        transform: scale(0.92);
      }
      .tumbler-cylinder {
        position: relative;
        width: 100%;
        height: 90px;
        border-radius: 14px;
        border: 1px solid rgba(255,255,255,0.25);
        box-shadow: inset 0 14px 16px -4px rgba(0,0,0,0.85), inset 0 -14px 16px -4px rgba(0,0,0,0.85), 0 6px 14px rgba(0,0,0,0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        cursor: grab;
        touch-action: none;
        perspective: 340px;
      }
      .tumbler-cylinder:active {
        cursor: grabbing;
      }
      .tumbler-cylinder-lens {
        position: absolute;
        top: 50%;
        left: 0;
        right: 0;
        height: 42px;
        transform: translateY(-50%);
        border-top: 1.5px solid rgba(255,255,255,0.35);
        border-bottom: 1.5px solid rgba(255,255,255,0.35);
        background: linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.02) 50%, rgba(0,0,0,0.14) 100%);
        pointer-events: none;
        z-index: 5;
        box-shadow: 0 0 14px rgba(0,0,0,0.25);
      }
      .tumbler-drum {
        position: absolute;
        inset: 0;
        transform-style: preserve-3d;
        display: flex;
        align-items: center;
        justify-content: center;
        will-change: transform;
      }
      .tumbler-drum-digit {
        position: absolute;
        width: 100%;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: 'Outfit', sans-serif;
        font-weight: 800;
        font-size: 28px;
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
        user-select: none;
        transition: color 0.2s, opacity 0.2s, text-shadow 0.2s;
      }

      /* === Classic Lock Styles === */
      .classic-container {
        width: 100%;
        max-width: 340px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 14px;
      }
      .classic-input-wrap {
        width: 100%;
        position: relative;
      }
      .classic-input {
        width: 100%;
        padding: 16px 20px;
        border-radius: 30px;
        border: 2px solid rgba(255,255,255,0.3);
        background: rgba(255,255,255,0.1);
        color: #ffffff;
        font-size: 16px;
        text-align: center;
        outline: none;
        transition: all 0.3s;
      }
      .classic-input:focus {
        border-color: #ffffff;
        box-shadow: 0 0 20px rgba(255,255,255,0.3);
      }

      /* === LUXURY UNLOCK LATCH BUTTON === */
      .lock-cta-btn {
        position: relative;
        overflow: hidden;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        padding: clamp(10px, 1.5vh, 13px) clamp(26px, 3.5vw, 36px);
        border-radius: 999px;
        border: 1.5px solid rgba(255, 255, 255, 0.45);
        background: var(--btn-gradient, linear-gradient(135deg, #7b5df6, #ff7a2f));
        color: #ffffff;
        font-family: 'Outfit', 'Inter', -apple-system, sans-serif;
        font-size: 15px;
        font-weight: 800;
        letter-spacing: 1.5px;
        text-transform: uppercase;
        cursor: pointer;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.4), 0 0 24px var(--btn-glow, rgba(123, 93, 246, 0.4)), inset 0 1.5px 0 rgba(255, 255, 255, 0.55), inset 0 -2px 0 rgba(0, 0, 0, 0.25);
        transition: all 0.28s cubic-bezier(0.2, 0.85, 0.35, 1.2);
        user-select: none;
        -webkit-user-select: none;
        margin-top: clamp(8px, 1.4vh, 14px);
      }
      .lock-cta-btn:hover {
        transform: translateY(-2px) scale(1.025);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.5), 0 0 32px var(--btn-glow-strong, rgba(123, 93, 246, 0.65)), inset 0 1.5px 0 rgba(255, 255, 255, 0.7);
        border-color: rgba(255, 255, 255, 0.7);
      }
      .lock-cta-btn:active {
        transform: translateY(2px) scale(0.98);
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45), inset 0 2px 4px rgba(0, 0, 0, 0.35);
      }
      .lock-btn-sheen {
        position: absolute;
        top: -50%;
        left: -60%;
        width: 40%;
        height: 200%;
        background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.38) 50%, transparent 100%);
        transform: rotate(25deg);
        pointer-events: none;
        animation: unlockBtnShine 4s infinite cubic-bezier(0.4, 0, 0.2, 1);
      }
      @keyframes unlockBtnShine {
        0%, 30% { left: -60%; }
        60%, 100% { left: 140%; }
      }
      .lock-btn-icon-wrap {
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
        transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3));
      }
      .lock-cta-btn:hover .lock-btn-icon-wrap {
        transform: scale(1.18) rotate(-8deg);
      }
      .lock-btn-sparkle {
        font-size: 14px;
        opacity: 0.85;
        animation: pulseSparkle 2s infinite ease-in-out;
      }
      @keyframes pulseSparkle {
        0%, 100% { transform: scale(1) rotate(0deg); opacity: 0.8; }
        50% { transform: scale(1.3) rotate(15deg); opacity: 1; }
      }
      /* === Celebration Overlay === */
      .lock-celebration-overlay {
        position: absolute;
        inset: 0;
        border-radius: 28px;
        background: rgba(15, 7, 24, 0.88);
        backdrop-filter: blur(12px);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        opacity: 0;
        pointer-events: none;
        transform: scale(0.9);
        transition: all 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
        z-index: 50;
      }
      .lock-celebration-overlay.active {
        opacity: 1;
        pointer-events: auto;
        transform: scale(1);
      }
      .celebration-icon {
        font-size: 56px;
        margin-bottom: 8px;
        animation: lockCelebrationBounce 1s infinite alternate cubic-bezier(0.34, 1.56, 0.64, 1);
      }
      .celebration-title {
        font-size: 32px;
        font-weight: 900;
        font-family: 'Outfit', sans-serif;
        background: linear-gradient(135deg, #fef08a 0%, #facc15 50%, #ea580c 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        margin: 0 0 6px 0;
        text-align: center;
      }
      .celebration-subtitle {
        font-size: 16px;
        color: #fed7aa;
        margin: 0;
        text-align: center;
      }

      /* === Animations === */
      @keyframes lockHintPulse {
        0%, 100% { opacity: 0.8; transform: scale(1); }
        50% { opacity: 1; transform: scale(1.03); }
      }
      @keyframes lockShake {
        0%, 100% { transform: translateX(0); }
        20% { transform: translateX(-12px); }
        40% { transform: translateX(12px); }
        60% { transform: translateX(-8px); }
        80% { transform: translateX(8px); }
      }
      .lock-shake {
        animation: lockShake 0.5s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
      }
      @keyframes lockCelebrationBounce {
        0% { transform: scale(1) translateY(0); }
        100% { transform: scale(1.15) translateY(-8px); }
      }
      .lock-float-particle {
        position: absolute;
        pointer-events: none;
        border-radius: 50%;
        animation: lockFloatUp var(--dur, 3s) infinite ease-in-out;
      }
      @keyframes lockFloatUp {
        0% { transform: translateY(0) scale(0.8); opacity: 0; }
        30% { opacity: 0.7; }
        80% { opacity: 0.6; }
        100% { transform: translateY(-80px) scale(1.2); opacity: 0; }
      }
    `;
            (doc.head || doc.body).appendChild(style);
        }

        // Remove Greeter Lock
        function removeGreeterLock(doc, win, isEditorPreview) {
            if (!doc) return;
            const overlay = doc.getElementById('lock-overlay');
            if (overlay) {
                if (typeof overlay._fitCleanup === 'function') {
                    try { overlay._fitCleanup(); } catch (e) { }
                }
                overlay.remove();
            }
            if (doc.body) doc.body.classList.remove('magic-noscroll');
            // When lock is removed or disabled, mark unlocked and notify any deferred features


            if (isEditorPreview && typeof editModeBeforeLock !== 'undefined' && typeof editModeActive !== 'undefined') {
                if (editModeBeforeLock && editModeActive) {
                    if (doc && doc.body) doc.body.contentEditable = true;
                } else {
                    if (doc && doc.body) doc.body.contentEditable = false;
                }
            }
            const lockStyles = doc.getElementById('greeter-lock-styles') || doc.querySelector('style[data-lock-styles]');
            if (lockStyles) lockStyles.remove();
        }

        // Render Greeter Lock
        function renderGreeterLock(doc, win, userName, lockConfig, isEditorPreview) {
            if (!doc || !doc.body) return {};

            // Clean up any existing lock instance before rendering new one
            const prevOverlay = doc.getElementById('lock-overlay');
            if (prevOverlay) {
                if (typeof prevOverlay._fitCleanup === 'function') {
                    try { prevOverlay._fitCleanup(); } catch (e) { }
                }
                prevOverlay.remove();
            }

            // Actively rendering lock: mark as locked
            if (win) win.lockUnlocked = false;
            if (typeof window !== 'undefined') window.lockUnlocked = false;

            // If countdown is active, defer lock screen until countdown finishes (for shared page)
            const countdownEl = doc.getElementById("magic-countdown-overlay");
            const isCountdownActive = !isEditorPreview && !!countdownEl && ((win && win.countdownFinished === false) || (typeof window !== 'undefined' && window.countdownFinished === false));
            if (isCountdownActive) {
                const onCountdownDone = () => {
                    if (typeof window !== 'undefined') window.removeEventListener('countdownFinished', onCountdownDone);
                    if (win && win !== window) win.removeEventListener('countdownFinished', onCountdownDone);
                    if (doc && typeof doc.removeEventListener === 'function') doc.removeEventListener('countdownFinished', onCountdownDone);
                    renderGreeterLock(doc, win, userName, lockConfig, isEditorPreview);
                };
                if (typeof window !== 'undefined') window.addEventListener('countdownFinished', onCountdownDone);
                if (win && win !== window) win.addEventListener('countdownFinished', onCountdownDone);
                if (doc && typeof doc.addEventListener === 'function') doc.addEventListener('countdownFinished', onCountdownDone);
                return {};
            }

            // Remove existing curtain or welcome message
            const existingCurtain = doc.getElementById('magic-curtain-reveal-root');
            if (existingCurtain) {
                if (doc.body && existingCurtain._prevOverflow !== undefined) doc.body.style.overflow = existingCurtain._prevOverflow || "";
                existingCurtain.remove();
            }
            const existingWelcome = doc.getElementById('magic-welcome-typing-root');
            if (existingWelcome) {
                existingWelcome.remove();
                if (doc.body) doc.body.classList.remove('magic-noscroll');
            }

            // Lock unlocked check handled at start

            // Editor mode save/restore
            if (isEditorPreview && typeof editModeActive !== 'undefined') {
                editModeBeforeLock = editModeActive;
                editModeActive = false;
                if (doc.body) doc.body.contentEditable = false;
                const editToggleBtnEl = (doc.getElementById && doc.getElementById('editToggleBtn')) || (typeof document !== 'undefined' && document.getElementById ? document.getElementById('editToggleBtn') : null);
                if (editToggleBtnEl) editToggleBtnEl.classList.remove('active');
            }

            // Parse config
            const parsed = parseLockConfig(lockConfig);
            const theme = LOCK_THEMES[parsed.themeId] || LOCK_THEMES['romantic-pink'];
            const soundEngine = createSoundEngine(true, win); // Sounds always ON by default

            // Ensure Font Awesome
            if (!doc.getElementById('greeter-font-awesome')) {
                const faLink = doc.createElement('link');
                faLink.id = 'greeter-font-awesome';
                faLink.rel = 'stylesheet';
                faLink.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css';
                (doc.head || doc.body).appendChild(faLink);
            }

            // Inject CSS
            injectLockStyles(doc, theme);

            // Create Main Overlay
            const overlay = doc.createElement('div');
            overlay.id = 'lock-overlay';
            overlay.style.background = theme.bg;
            overlay.style.opacity = '1';

            // Audio elements
            const unlockAudio = doc.createElement('audio');
            unlockAudio.src = '/assets/sounds/unlocked.mp3';
            unlockAudio.preload = 'auto';
            overlay.appendChild(unlockAudio);

            const wrongAudio = doc.createElement('audio');
            wrongAudio.src = '/assets/sounds/wrong-input.mp3';
            wrongAudio.preload = 'auto';
            overlay.appendChild(wrongAudio);

            // Floating particles
            const particlesWrap = doc.createElement('div');
            particlesWrap.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;';
            for (let i = 0; i < 22; i++) {
                const p = doc.createElement('div');
                p.className = 'lock-float-particle';
                const size = 3 + Math.random() * 5;
                p.style.width = size + 'px';
                p.style.height = size + 'px';
                p.style.left = (Math.random() * 100) + '%';
                p.style.top = (20 + Math.random() * 80) + '%';
                p.style.background = theme.confetti[i % theme.confetti.length];
                p.style.setProperty('--dur', (2.5 + Math.random() * 3) + 's');
                particlesWrap.appendChild(p);
            }
            overlay.appendChild(particlesWrap);

            // Mute Button for Recipient
            const muteBtn = doc.createElement('button');
            muteBtn.className = 'lock-mute-btn';
            muteBtn.title = soundEngine.isMuted() ? 'Unmute Sound' : 'Mute Sound';
            muteBtn.innerHTML = soundEngine.isMuted() ? '<i class="fas fa-volume-xmark"></i>' : '<i class="fas fa-volume-high"></i>';
            muteBtn.onclick = (e) => {
                e.stopPropagation();
                const newMuted = !soundEngine.isMuted();
                soundEngine.setMuted(newMuted);
                muteBtn.innerHTML = newMuted ? '<i class="fas fa-volume-xmark"></i>' : '<i class="fas fa-volume-high"></i>';
                muteBtn.title = newMuted ? 'Unmute Sound' : 'Mute Sound';
            };
            overlay.appendChild(muteBtn);

            const isHi = (typeof currentLang !== 'undefined' && currentLang === 'hi') ||
                (win && win.currentLang === 'hi') ||
                (typeof window !== 'undefined' && window.currentLang === 'hi') ||
                (typeof window !== 'undefined' && window.parent?.currentLang === 'hi');

            // Two-Side Content Wrapper (Matching Countdown Screen)
            const contentWrap = doc.createElement('div');
            contentWrap.className = 'lock-content-wrap';

            // --- STAGE LEFT: Luxury Portrait Picture Frame (Never Crops Artwork) ---
            const stageLeft = doc.createElement('div');
            stageLeft.className = 'lock-stage-left';

            const archCard = doc.createElement('div');
            archCard.className = 'lock-arch-card theme-' + theme.id;
            archCard.style.background = theme.cardBg;
            archCard.style.border = theme.frameBorder || ('2px solid ' + theme.cardBorder);
            archCard.style.boxShadow = theme.frameGlow || theme.cardShadow;
            if (theme.frameInlay) {
                archCard.style.outline = '1.5px solid ' + theme.frameInlay;
                archCard.style.outlineOffset = '-5px';
            }

            // Glowing theme-tinted halo behind card
            const halo = doc.createElement('div');
            halo.className = 'lock-card-halo';
            halo.style.background = 'radial-gradient(circle, ' + (theme.accentGlow || theme.accent) + ' 0%, transparent 70%)';
            archCard.appendChild(halo);

            // Corner studs removed to prevent flexbox in-flow stacking

            // Top Apex Badge Pin with theme emoji
            const archBadge = doc.createElement('div');
            archBadge.className = 'lock-arch-badge';
            archBadge.style.background = theme.buttonActive || theme.accent;
            archBadge.innerHTML = `<span>${theme.icon || '🔒'}</span>`;
            archCard.appendChild(archBadge);

            // Picture Window: 1:1 Aspect Ratio with Zero-Cutting contain fit
            const archWindow = doc.createElement('div');
            archWindow.className = 'lock-arch-window';
            if (theme.windowBorder) archWindow.style.border = theme.windowBorder;
            if (theme.windowGlow) archWindow.style.boxShadow = theme.windowGlow;

            const activeMedia = parsed.customImage || theme.defaultMedia || '/assets/media/lock/theme-romantic-pink.jpg';
            const imgEl = doc.createElement('img');
            imgEl.className = 'lock-media-img';
            imgEl.src = activeMedia;
            imgEl.alt = theme.name;
            imgEl.loading = 'eager';
            imgEl.onerror = () => {
                if (theme.defaultMedia && imgEl.src !== theme.defaultMedia) {
                    imgEl.src = theme.defaultMedia;
                }
            };
            archWindow.appendChild(imgEl);
            archCard.appendChild(archWindow);

            // Bottom Subtitle Ribbon Plaque
            const archSubtitle = doc.createElement('div');
            archSubtitle.className = 'lock-arch-subtitle';
            archSubtitle.style.color = theme.subtextColor || theme.accent;
            const ribbonText = isHi ? (theme.ribbonTextHi || 'सीक्रेट सरप्राइज लॉक') : (theme.ribbonText || 'SECRET SURPRISE LOCK');
            archSubtitle.innerHTML = `<span class="lock-ribbon-sparkle">✦</span><span class="lock-ribbon-text">${ribbonText}</span><span class="lock-ribbon-sparkle">✦</span>`;
            archCard.appendChild(archSubtitle);

            stageLeft.appendChild(archCard);
            contentWrap.appendChild(stageLeft);

            // --- STAGE RIGHT: Interactive Lock Card ---
            const stageRight = doc.createElement('div');
            stageRight.className = 'lock-stage-right';

            const card = doc.createElement('div');
            card.className = 'lock-card';
            card.style.background = theme.cardBg;
            card.style.border = '1.5px solid ' + theme.cardBorder;
            card.style.boxShadow = theme.cardShadow;

            // Eyebrow Tag (matching countdown)
            const eyebrow = doc.createElement('div');
            eyebrow.className = 'lock-eyebrow';
            eyebrow.style.color = theme.accent;
            eyebrow.innerHTML = `<span>✨</span><span>${isHi ? 'गोपनीय कोड' : 'SECRET PASSCODE'}</span><span>✨</span>`;
            card.appendChild(eyebrow);

            // Title & Subtitle
            const title = doc.createElement('div');
            title.className = 'lock-title';
            title.textContent = isHi ? 'सीक्रेट कोड डालें' : 'Enter the Secret Code';
            title.style.color = theme.textColor;
            card.appendChild(title);

            const subtitle = doc.createElement('div');
            subtitle.className = 'lock-subtitle';
            subtitle.textContent = isHi ? 'सरप्राइज अनलॉक करें 💕' : 'Unlock the surprise 💕';
            subtitle.style.color = theme.subtextColor;
            card.appendChild(subtitle);

            // Hint Pill (if enabled)
            if (parsed.hintEnabled && parsed.hintText) {
                const hintPill = doc.createElement('div');
                hintPill.className = 'lock-hint-pill';
                hintPill.style.color = theme.subtextColor;
                hintPill.style.borderColor = theme.cardBorder;
                hintPill.innerHTML = '<i class="fas fa-lightbulb" style="color:' + theme.accent + '"></i> ' + (isHi ? 'हिंट: ' : 'Hint: ') + parsed.hintText;
                card.appendChild(hintPill);
            }

            // Status Message
            const statusMsg = doc.createElement('div');
            statusMsg.className = 'lock-status-msg';

            // Footer reassuring note (matching countdown)
            const footerNote = doc.createElement('div');
            footerNote.className = 'lock-footer-note';
            footerNote.style.color = theme.subtextColor;
            footerNote.innerHTML = `<span>✦</span><span>${isHi ? 'सरप्राइज देखने के लिए सही कोड डालें' : 'Enter the correct code to unlock your surprise'}</span><span>✦</span>`;

            // Celebration Overlay inside card
            const celebration = doc.createElement('div');
            celebration.className = 'lock-celebration-overlay';
            celebration.innerHTML = `
      <div class="celebration-icon">${parsed.themeId === 'luxury-gold' ? '👑' : (parsed.themeId === 'dreamy-purple' ? '⭐' : '🎁')}</div>
      <div class="celebration-title">✨ Unlocked! ✨</div>
      <div class="celebration-subtitle">Your surprise awaits...</div>
      <div style="font-size:22px;margin-top:10px;">💖 💕 💗 💓</div>
    `;

            // Common Unlock Trigger
            let isUnlocking = false;
            function triggerSuccess() {
                if (isUnlocking) return;
                isUnlocking = true;
                soundEngine.playUnlock(unlockAudio);

                celebration.classList.add('active');

                try {
                    const confFn = (win && win.confetti) ? win.confetti : (typeof window !== 'undefined' && window.confetti ? window.confetti : null);
                    if (typeof confFn === 'function') {
                        confFn({ particleCount: 80, spread: 70, origin: { y: 0.6 }, colors: theme.confetti });
                        setTimeout(() => {
                            confFn({ particleCount: 50, angle: 60, spread: 55, origin: { x: 0.1, y: 0.6 }, colors: theme.confetti });
                            confFn({ particleCount: 50, angle: 120, spread: 55, origin: { x: 0.9, y: 0.6 }, colors: theme.confetti });
                        }, 350);
                    }
                } catch (e) { }

                setTimeout(() => {
                    overlay.style.opacity = '0';
                    overlay.style.transform = 'scale(1.04)';
                    setTimeout(() => {
                        overlay.remove();
                        if (typeof window !== 'undefined') window.lockUnlocked = true;
                        if (win) win.lockUnlocked = true;
                        try { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('lockUnlocked')); } catch (e) { }
                        try { if (win && win !== window) win.dispatchEvent(new CustomEvent('lockUnlocked')); } catch (e) { }
                        try { if (doc && typeof doc.dispatchEvent === 'function') doc.dispatchEvent(new CustomEvent('lockUnlocked')); } catch (e) { }

                        if (isEditorPreview && typeof editModeBeforeLock !== 'undefined') {
                            if (doc && doc.body) doc.body.contentEditable = editModeBeforeLock;
                            if (typeof editModeActive !== 'undefined') editModeActive = editModeBeforeLock;
                            const editToggleBtnEl = (doc && doc.getElementById && doc.getElementById('editToggleBtn')) || (typeof document !== 'undefined' && document.getElementById ? document.getElementById('editToggleBtn') : null);
                            if (editToggleBtnEl) editToggleBtnEl.classList.toggle('active', editModeBeforeLock);
                        }
                    }, 650);
                }, 2200);
            }

            function triggerWrong(targetEl, msg) {
                soundEngine.playWrong(wrongAudio);
                if (targetEl) {
                    targetEl.classList.add('lock-shake');
                    setTimeout(() => targetEl.classList.remove('lock-shake'), 600);
                }
                statusMsg.textContent = msg || 'Incorrect code, please try again!';
                statusMsg.classList.add('error');
                setTimeout(() => {
                    statusMsg.textContent = '';
                    statusMsg.classList.remove('error');
                }, 2000);
            }

            // Build specific lock mechanics
            if (parsed.lockType === 'tumbler') {
                buildTumblerLock(card, parsed, theme, soundEngine, triggerSuccess, triggerWrong, doc);
            } else if (parsed.lockType === 'classic') {
                buildClassicLock(card, parsed, theme, soundEngine, triggerSuccess, triggerWrong, doc, win, isEditorPreview);
            } else {
                buildKeypadLock(card, parsed, theme, soundEngine, triggerSuccess, triggerWrong, doc);
            }

            card.appendChild(statusMsg);
            card.appendChild(footerNote);
            card.appendChild(celebration);

            stageRight.appendChild(card);
            contentWrap.appendChild(stageRight);
            // Auto-resume Web AudioContext on first touch/click anywhere on screen
            const unlockAudioContext = () => {
                if (typeof soundEngine.resumeAudio === 'function') soundEngine.resumeAudio();
            };
            overlay.addEventListener('pointerdown', unlockAudioContext, { passive: true });
            overlay.addEventListener('touchstart', unlockAudioContext, { passive: true });
            overlay.addEventListener('click', unlockAudioContext, { passive: true });

            overlay.appendChild(contentWrap);
            doc.body.appendChild(overlay);

            // === DYNAMIC AUTO-FIT SCALE CONTROLLER ===
            // Guarantees zero cut-off content across any short or narrow viewport (preview pane & live devices)
            function fitContentToViewport() {
                if (!overlay || !overlay.isConnected || !contentWrap || !contentWrap.isConnected) return;

                // Temporarily remove transform to measure natural unconstrained dimensions
                contentWrap.style.transform = '';

                const winH = (win && win.innerHeight) ? win.innerHeight : (typeof window !== 'undefined' ? window.innerHeight : 600);
                const winW = (win && win.innerWidth) ? win.innerWidth : (typeof window !== 'undefined' ? window.innerWidth : 800);
                const overlayH = overlay.clientHeight || winH;
                const overlayW = overlay.clientWidth || winW;

                // Safe breathing margins (leave at least 16px vertical, 16px horizontal)
                const maxH = Math.max(120, overlayH - 20);
                const maxW = Math.max(160, overlayW - 20);

                const naturalH = contentWrap.scrollHeight;
                const naturalW = contentWrap.scrollWidth;

                if (naturalH > maxH || naturalW > maxW) {
                    const scaleH = maxH / naturalH;
                    const scaleW = maxW / naturalW;
                    const scale = Math.min(1, Math.min(scaleH, scaleW));
                    // Bound minimum scale to 0.5 so content remains readable
                    const finalScale = Math.max(0.5, Math.min(1, scale));
                    contentWrap.style.transform = `scale(${finalScale.toFixed(4)})`;
                } else {
                    contentWrap.style.transform = '';
                }
            }

            // Run fit immediately and on animation frames to settle initial layout
            fitContentToViewport();
            const raf = (win && win.requestAnimationFrame) ? win.requestAnimationFrame : (typeof requestAnimationFrame !== "undefined" ? requestAnimationFrame : (fn) => setTimeout(fn, 16));
            raf(() => {
                fitContentToViewport();
                setTimeout(fitContentToViewport, 40);
                setTimeout(fitContentToViewport, 180);
            });

            const targetWin = win || (typeof window !== 'undefined' ? window : null);
            const resizeListener = () => fitContentToViewport();
            if (targetWin && targetWin.addEventListener) {
                targetWin.addEventListener('resize', resizeListener);
            }

            let resizeObs = null;
            if (typeof ResizeObserver !== 'undefined') {
                try {
                    resizeObs = new ResizeObserver(() => fitContentToViewport());
                    resizeObs.observe(overlay);
                    resizeObs.observe(contentWrap);
                } catch (e) { }
            }

            overlay._fitCleanup = () => {
                if (targetWin && targetWin.removeEventListener) {
                    targetWin.removeEventListener('resize', resizeListener);
                }
                if (resizeObs) {
                    try { resizeObs.disconnect(); } catch (e) { }
                }
            };

            // Instant entrance
            overlay.style.opacity = '1';

            return { cleanup: () => removeGreeterLock(doc, win, isEditorPreview) };
        }

        // --- Sub-builder 1: Number Tumbler Lock (Smooth 3D Rolling Wheels) ---
        function buildTumblerLock(card, parsed, theme, soundEngine, onSuccess, onWrong, doc) {
            const wrap = doc.createElement('div');
            wrap.className = 'tumbler-container';

            const count = parsed.digits;
            const targetCode = parsed.numericCode;
            const currentDigits = Array(count).fill(0);

            const chassis = doc.createElement('div');
            chassis.className = 'tumbler-chassis';
            chassis.style.background = theme.tumblerBg;
            chassis.style.borderColor = theme.cardBorder;

            const colElements = [];

            for (let colIdx = 0; colIdx < count; colIdx++) {
                const col = doc.createElement('div');
                col.className = 'tumbler-col';

                const btnUp = doc.createElement('button');
                btnUp.type = 'button';
                btnUp.className = 'tumbler-arrow';
                btnUp.title = 'Rotate Up';
                btnUp.innerHTML = '<i class="fas fa-chevron-up"></i>';

                const cylinder = doc.createElement('div');
                cylinder.className = 'tumbler-cylinder';
                cylinder.style.background = theme.tumblerRim;

                // Center Magnifying Glass Lens
                const lens = doc.createElement('div');
                lens.className = 'tumbler-cylinder-lens';
                cylinder.appendChild(lens);

                // 3D Drum: 10-sided prism cylinder
                const drum = doc.createElement('div');
                drum.className = 'tumbler-drum';

                const digitEls = [];
                // Arrange digits so at step 0: 9 is TOP, 0 is CENTER, 1 is BOTTOM (matching reference design)
                for (let d = 0; d < 10; d++) {
                    const dEl = doc.createElement('div');
                    dEl.className = 'tumbler-drum-digit';
                    dEl.textContent = d;
                    dEl.style.transform = `rotateX(${-d * 36}deg) translateZ(46px)`;
                    drum.appendChild(dEl);
                    digitEls.push(dEl);
                }
                cylinder.appendChild(drum);

                const btnDown = doc.createElement('button');
                btnDown.type = 'button';
                btnDown.className = 'tumbler-arrow';
                btnDown.title = 'Rotate Down';
                btnDown.innerHTML = '<i class="fas fa-chevron-down"></i>';

                let currentStep = 0;

                function rotateTo(step, animate = true, playSound = true) {
                    const prevStep = currentStep;
                    currentStep = step;
                    const v = ((currentStep % 10) + 10) % 10;
                    currentDigits[colIdx] = v;

                    if (animate) {
                        drum.style.transition = 'transform 0.28s cubic-bezier(0.2, 0.9, 0.35, 1.25)';
                    } else {
                        drum.style.transition = 'none';
                    }
                    // Rotate drum forward to bring digit v to front (angle 0)
                    drum.style.transform = `rotateX(${currentStep * 36}deg)`;

                    digitEls.forEach((el, idx) => {
                        if (idx === v) {
                            el.style.color = theme.accent;
                            el.style.opacity = '1';
                            el.style.textShadow = `0 0 14px ${theme.accentGlow}, 0 2px 4px rgba(0,0,0,0.8)`;
                        } else {
                            el.style.color = '#ffffff';
                            el.style.opacity = '0.38';
                            el.style.textShadow = '0 2px 4px rgba(0,0,0,0.6)';
                        }
                    });

                    // Trigger mechanical ratchet click whenever step changes
                    if (playSound && prevStep !== currentStep) {
                        soundEngine.playTumbler();
                    }

                    return v;
                }

                rotateTo(0, false, false);

                // Click ▲ (UP): rolls drum UP to advance to next number (0 -> 1 -> 2...)
                btnUp.onclick = (e) => {
                    if (e) e.preventDefault();
                    rotateTo(currentStep + 1, true, true);
                };

                // Click ▼ (DOWN): rolls drum DOWN to return to previous number (0 -> 9 -> 8...)
                btnDown.onclick = (e) => {
                    if (e) e.preventDefault();
                    rotateTo(currentStep - 1, true, true);
                };

                // Mouse wheel support: responsive detent threshold triggers mechanical ratchet click per number rolled
                let wheelAcc = 0;
                cylinder.addEventListener('wheel', (e) => {
                    e.preventDefault();
                    wheelAcc += e.deltaY;
                    const threshold = 26;
                    if (Math.abs(wheelAcc) >= threshold) {
                        const stepChange = wheelAcc > 0 ? 1 : -1;
                        wheelAcc = 0;
                        rotateTo(currentStep + stepChange, true, true);
                    }
                }, { passive: false });

                // Touch / pointer drag vertical with continuous live mechanical ratchet feedback
                let isDragging = false;
                let startY = 0;
                let startStep = 0;

                cylinder.addEventListener('pointerdown', (e) => {
                    isDragging = true;
                    startY = e.clientY;
                    startStep = currentStep;
                    cylinder.setPointerCapture(e.pointerId);
                    cylinder.style.cursor = 'grabbing';
                });

                cylinder.addEventListener('pointermove', (e) => {
                    if (!isDragging) return;
                    const deltaY = e.clientY - startY;
                    // Dragging finger UP (negative deltaY) pulls drum UP (advances step)
                    const stepDelta = Math.round(-deltaY / 24);
                    const targetStep = startStep + stepDelta;
                    if (targetStep !== currentStep) {
                        rotateTo(targetStep, false, true);
                    }
                });

                const endDrag = (e) => {
                    if (!isDragging) return;
                    isDragging = false;
                    try { cylinder.releasePointerCapture(e.pointerId); } catch (err) { }
                    cylinder.style.cursor = 'grab';
                    rotateTo(currentStep, true, false); // Snap cleanly into final tooth position
                };

                cylinder.addEventListener('pointerup', endDrag);
                cylinder.addEventListener('pointercancel', endDrag);

                col.appendChild(btnUp);
                col.appendChild(cylinder);
                col.appendChild(btnDown);

                chassis.appendChild(col);
                colElements.push({ col, rotateTo, getDigit: () => currentDigits[colIdx] });
            }

            wrap.appendChild(chassis);

            function checkCode() {
                const entered = currentDigits.join('');
                return entered === targetCode;
            }

            // Elevated Luxury Mechanical Unlock Button - Lock ONLY opens when user clicks this button
            const unlockBtn = doc.createElement('button');
            unlockBtn.type = 'button';
            unlockBtn.className = 'lock-cta-btn tumbler-latch-btn';
            const isHi = (typeof currentLang !== 'undefined' && currentLang === 'hi') ||
                (doc && doc.defaultView && doc.defaultView.currentLang === 'hi') ||
                (typeof window !== 'undefined' && window.currentLang === 'hi');

            unlockBtn.style.setProperty('--btn-gradient', theme.btnGradient || theme.buttonActive);
            unlockBtn.style.setProperty('--btn-glow', theme.btnGlow || theme.accentGlow || 'rgba(123, 93, 246, 0.55)');
            unlockBtn.style.setProperty('--btn-glow-strong', theme.btnGlowStrong || 'rgba(123, 93, 246, 0.85)');
            unlockBtn.style.background = theme.btnGradient || 'linear-gradient(135deg, ' + theme.accent + ', #ff7a2f)';

            unlockBtn.innerHTML = `
      <span class="lock-btn-sheen"></span>
      <span class="lock-btn-icon-wrap"><i class="fas fa-lock"></i></span>
      <span class="lock-btn-text">${isHi ? 'सरप्राइज अनलॉक करें' : 'Open Lock'}</span>
      <span class="lock-btn-sparkle">✦</span>
    `;

            unlockBtn.onclick = (e) => {
                if (e) e.preventDefault();
                if (checkCode()) {
                    const iconEl = unlockBtn.querySelector('.lock-btn-icon-wrap');
                    if (iconEl) iconEl.innerHTML = '<i class="fas fa-lock-open"></i>';
                    chassis.style.borderColor = '#22c55e';
                    chassis.style.boxShadow = '0 0 30px rgba(34, 197, 94, 0.7), inset 0 2px 4px rgba(255,255,255,0.4)';
                    unlockBtn.style.borderColor = '#22c55e';
                    unlockBtn.style.boxShadow = '0 0 30px rgba(34, 197, 94, 0.8)';
                    setTimeout(onSuccess, 180);
                } else {
                    onWrong(chassis, isHi ? 'कोड मेल नहीं खा रहा है!' : 'Numbers do not match the secret code!');
                }
            };
            wrap.appendChild(unlockBtn);

            card.appendChild(wrap);
        }

        // --- Sub-builder 2: Numeric Keypad Lock ---
        function buildKeypadLock(card, parsed, theme, soundEngine, onSuccess, onWrong, doc) {
            const wrap = doc.createElement('div');
            wrap.className = 'keypad-container';

            const count = parsed.digits;
            const targetPin = parsed.numericCode;
            let enteredPin = '';

            // PIN Slots Row
            const slotsRow = doc.createElement('div');
            slotsRow.className = 'keypad-slots-row';
            const slotElements = [];

            for (let i = 0; i < count; i++) {
                const slot = doc.createElement('div');
                slot.className = 'keypad-slot';
                slot.style.background = theme.slotBg;
                slot.style.border = '2px solid ' + theme.slotBorder;
                const dot = doc.createElement('div');
                dot.className = 'keypad-slot-dot';
                dot.textContent = '✦';
                dot.style.color = theme.slotActive;
                slot.appendChild(dot);
                slotsRow.appendChild(slot);
                slotElements.push(slot);
            }
            wrap.appendChild(slotsRow);

            function updateSlots() {
                slotElements.forEach((slot, idx) => {
                    if (idx < enteredPin.length) {
                        slot.classList.add('filled');
                        slot.style.borderColor = theme.slotActive;
                        slot.style.boxShadow = '0 0 16px ' + theme.accentGlow;
                    } else {
                        slot.classList.remove('filled');
                        slot.style.borderColor = theme.slotBorder;
                        slot.style.boxShadow = 'none';
                    }
                });
            }

            function appendDigit(d) {
                if (enteredPin.length >= count) return;
                enteredPin += d;
                soundEngine.playBeep(parseInt(d, 10));
                updateSlots();
                // Notice: No auto-unlock here! Lock only opens when user clicks the unlock button below.
            }

            function deleteDigit() {
                if (enteredPin.length === 0) return;
                enteredPin = enteredPin.slice(0, -1);
                soundEngine.playTick();
                updateSlots();
            }

            function clearAll() {
                if (enteredPin.length === 0) return;
                enteredPin = '';
                soundEngine.playTick();
                updateSlots();
            }

            // Keypad Grid
            const grid = doc.createElement('div');
            grid.className = 'keypad-grid';

            const keys = [
                '1', '2', '3',
                '4', '5', '6',
                '7', '8', '9',
                'C', '0', '⌫'
            ];

            keys.forEach((key) => {
                const btn = doc.createElement('button');
                btn.type = 'button';
                btn.className = 'keypad-btn';
                btn.style.background = theme.buttonBg;
                btn.style.border = '1.5px solid ' + theme.buttonBorder;
                btn.style.color = theme.buttonText;

                if (key === 'C' || key === '⌫') {
                    btn.classList.add('action-btn');
                }

                if (key === '⌫') {
                    btn.setAttribute('aria-label', 'Delete');
                    btn.innerHTML = '<i class="fas fa-backspace"></i>';
                    btn.onclick = (e) => { e.preventDefault(); deleteDigit(); };
                } else if (key === 'C') {
                    btn.setAttribute('aria-label', 'Clear');
                    btn.textContent = 'C';
                    btn.onclick = (e) => { e.preventDefault(); clearAll(); };
                } else {
                    btn.setAttribute('aria-label', key);
                    btn.textContent = key;
                    btn.onclick = (e) => { e.preventDefault(); appendDigit(key); };
                }

                btn.addEventListener('pointerdown', () => {
                    btn.style.background = theme.buttonActive;
                });
                btn.addEventListener('pointerup', () => {
                    btn.style.background = theme.buttonBg;
                });
                btn.addEventListener('pointerleave', () => {
                    btn.style.background = theme.buttonBg;
                });

                grid.appendChild(btn);
            });

            wrap.appendChild(grid);

            // Elevated Luxury Mechanical Unlock Button - Opens ONLY when user clicks this button
            const unlockBtn = doc.createElement('button');
            unlockBtn.type = 'button';
            unlockBtn.className = 'lock-cta-btn keypad-unlock-btn';
            const isHi = (typeof currentLang !== 'undefined' && currentLang === 'hi') ||
                (doc && doc.defaultView && doc.defaultView.currentLang === 'hi') ||
                (typeof window !== 'undefined' && window.currentLang === 'hi');

            unlockBtn.style.setProperty('--btn-gradient', theme.btnGradient || theme.buttonActive);
            unlockBtn.style.setProperty('--btn-glow', theme.btnGlow || theme.accentGlow || 'rgba(123, 93, 246, 0.55)');
            unlockBtn.style.setProperty('--btn-glow-strong', theme.btnGlowStrong || 'rgba(123, 93, 246, 0.85)');
            unlockBtn.style.background = theme.btnGradient || 'linear-gradient(135deg, ' + theme.accent + ', #ff7a2f)';

            unlockBtn.innerHTML = `
      <span class="lock-btn-sheen"></span>
      <span class="lock-btn-icon-wrap"><i class="fas fa-lock"></i></span>
      <span class="lock-btn-text">${isHi ? 'सरप्राइज अनलॉक करें' : 'Open Lock'}</span>
      <span class="lock-btn-sparkle">✦</span>
    `;

            function attemptUnlock() {
                if (enteredPin.length === 0) {
                    onWrong(slotsRow, isHi ? 'कृपया अपना पिन दर्ज करें!' : 'Please enter your secret PIN!');
                    return;
                }
                if (enteredPin.length < count) {
                    onWrong(slotsRow, isHi ? 'कृपया पूरा पिन दर्ज करें!' : 'Please enter all digits of the PIN!');
                    return;
                }

                if (enteredPin === targetPin) {
                    slotElements.forEach(s => {
                        s.style.borderColor = '#22c55e';
                        s.style.boxShadow = '0 0 18px rgba(34, 197, 94, 0.8)';
                    });
                    const iconEl = unlockBtn.querySelector('.lock-btn-icon-wrap');
                    if (iconEl) iconEl.innerHTML = '<i class="fas fa-lock-open"></i>';
                    unlockBtn.style.borderColor = '#22c55e';
                    unlockBtn.style.boxShadow = '0 0 30px rgba(34, 197, 94, 0.8)';
                    setTimeout(onSuccess, 180);
                } else {
                    slotElements.forEach(s => {
                        s.style.borderColor = '#ef4444';
                        s.style.boxShadow = '0 0 18px rgba(239, 68, 68, 0.8)';
                    });
                    onWrong(slotsRow, isHi ? 'पिन गलत है, पुनः प्रयास करें!' : 'Incorrect PIN, please try again!');
                    setTimeout(() => {
                        enteredPin = '';
                        updateSlots();
                    }, 450);
                }
            }

            unlockBtn.onclick = (e) => {
                if (e) e.preventDefault();
                attemptUnlock();
            };

            wrap.appendChild(unlockBtn);

            // Keyboard support
            const handleKeydown = (e) => {
                if (!doc.getElementById('lock-overlay')) {
                    doc.removeEventListener('keydown', handleKeydown);
                    return;
                }
                if (e.key >= '0' && e.key <= '9') {
                    e.stopPropagation();
                    appendDigit(e.key);
                } else if (e.key === 'Backspace') {
                    e.stopPropagation();
                    deleteDigit();
                } else if (e.key === 'Escape' || e.key.toLowerCase() === 'c') {
                    e.stopPropagation();
                    clearAll();
                } else if (e.key === 'Enter') {
                    e.stopPropagation();
                    attemptUnlock();
                }
            };
            doc.addEventListener('keydown', handleKeydown);

            card.appendChild(wrap);
        }

        // --- Sub-builder 3: Classic Password Lock ---
        function buildClassicLock(card, parsed, theme, soundEngine, onSuccess, onWrong, doc, win, isEditorPreview) {
            const wrap = doc.createElement('div');
            wrap.className = 'classic-container';

            const inputWrap = doc.createElement('div');
            inputWrap.className = 'classic-input-wrap';

            const input = doc.createElement('input');
            input.type = 'password';
            input.className = 'classic-input';
            input.placeholder = '✨ Enter Secret Password ✨';
            input.style.borderColor = theme.cardBorder;
            input.style.background = 'rgba(255,255,255,0.08)';

            inputWrap.appendChild(input);
            wrap.appendChild(inputWrap);

            const btn = doc.createElement('button');
            btn.className = 'lock-cta-btn classic-unlock-btn';
            btn.style.setProperty('--btn-gradient', theme.btnGradient || theme.buttonActive);
            btn.style.setProperty('--btn-glow', theme.btnGlow || theme.accentGlow || 'rgba(123, 93, 246, 0.55)');
            btn.style.setProperty('--btn-glow-strong', theme.btnGlowStrong || 'rgba(123, 93, 246, 0.85)');
            btn.style.background = theme.btnGradient || 'linear-gradient(135deg, ' + theme.accent + ', #ff7a2f)';
            const isHi = (typeof currentLang !== 'undefined' && currentLang === 'hi') ||
                (doc && doc.defaultView && doc.defaultView.currentLang === 'hi') ||
                (typeof window !== 'undefined' && window.currentLang === 'hi');
            btn.innerHTML = `
      <span class="lock-btn-sheen"></span>
      <span class="lock-btn-icon-wrap"><i class="fas fa-key"></i></span>
      <span class="lock-btn-text">${isHi ? 'सरप्राइज खोलें' : 'Unlock Surprise'}</span>
      <span class="lock-btn-sparkle">✦</span>
    `;

            function checkPassword() {
                const target = parsed.rawText.trim().toLowerCase();
                const entered = input.value.trim().toLowerCase();
                if (entered === target) {
                    onSuccess();
                } else {
                    onWrong(input, 'Password does not match!');
                }
            }

            btn.onclick = checkPassword;
            input.addEventListener('keydown', (e) => {
                e.stopPropagation();
                if (e.key === 'Enter') checkPassword();
            });

            wrap.appendChild(btn);
            card.appendChild(wrap);

            // Never auto-focus in editor preview or inside an iframe to prevent stealing focus from the customizer's Secret Code textbox
            if (!isEditorPreview) {
                try {
                    const isIframe = win && win.self !== win.top;
                    const isTouch = Boolean(win && win.navigator && win.navigator.maxTouchPoints > 0);
                    if (!isIframe && !isTouch) {
                        setTimeout(() => {
                            try { input.focus(); } catch (e) { }
                        }, 150);
                    }
                } catch (e) { }
            }
        }

        return {
            LOCK_THEMES,
            createSoundEngine,
            renderGreeterLock,
            removeGreeterLock
        };
    }));

    const CONCERT_CURTAIN_PALETTES = {
        'royal-crimson': {
            deep: '#3d040c', mid: '#800f1f', light: '#b81d33', spec: '#f07185',
            trim: '#fbbf24', trimDark: '#92400e', rod: '#f59e0b', stars: false,
            btnBg: 'linear-gradient(135deg, #be123c 0%, #f59e0b 100%)',
            btnText: '#ffffff',
            btnShadow: 'rgba(245, 158, 11, 0.48)',
            defaultAtmosphere: 'warm-gala'
        },
        'blush-silk': {
            deep: '#6b2239', mid: '#b8506e', light: '#ec8aa5', spec: '#ffd5e2',
            trim: '#fce2ea', trimDark: '#ba7f91', rod: '#e3b2be', stars: false,
            btnBg: 'linear-gradient(135deg, #e83a59 0%, #ff758f 100%)',
            btnText: '#ffffff',
            btnShadow: 'rgba(232, 58, 89, 0.45)',
            defaultAtmosphere: 'warm-gala'
        },
        'midnight-starlight': {
            deep: '#060314', mid: '#140c36', light: '#28186b', spec: '#543bb0',
            trim: '#e0c0ff', trimDark: '#7a52a8', rod: '#c4a8f0', stars: true,
            btnBg: 'linear-gradient(135deg, #9333ea 0%, #ec4899 100%)',
            btnText: '#ffffff',
            btnShadow: 'rgba(199, 125, 255, 0.55)',
            defaultAtmosphere: 'dark-arena'
        },
        'emerald-palace': {
            deep: '#01140e', mid: '#043829', light: '#076348', spec: '#13966e',
            trim: '#fbbf24', trimDark: '#92670c', rod: '#eab308', stars: false,
            btnBg: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            btnText: '#ffffff',
            btnShadow: 'rgba(16, 185, 129, 0.50)',
            defaultAtmosphere: 'emerald-gala'
        },
        'champagne-gold': {
            deep: '#4f3a18', mid: '#8e6c38', light: '#cba76e', spec: '#f7e6bf',
            trim: '#fff7e0', trimDark: '#9e7c3e', rod: '#dfc07c', stars: false,
            btnBg: 'linear-gradient(135deg, #8b5e34 0%, #c08a3e 100%)',
            btnText: '#ffffff',
            btnShadow: 'rgba(192, 138, 62, 0.48)',
            defaultAtmosphere: 'warm-gala'
        }
    };

    const CONCERT_STAGE_ATMOSPHERES = {
        'dark-arena': { primary: '#F43F5E', accent: '#FFD166', secondary: '#A855F7', isDark: true },
        'emerald-gala': { primary: '#10B981', accent: '#FBBF24', secondary: '#34D399', isDark: true },
        'warm-gala': { primary: '#D93848', accent: '#F59E0B', secondary: '#FB7185', isDark: false }
    };

    function createConcertStageKit(d, w, userName, customText, customEmoji) {
        const isPlainStringOpts = !(customText && typeof customText === 'object' && !Array.isArray(customText));
        const opts = isPlainStringOpts
            ? { text: typeof customText === 'string' ? customText : '', experienceMode: 'curtain-only' }
            : customText;

        const rawThemeKey = String((opts.emoji || customEmoji || 'royal-crimson')).trim();
        const themeKey = CONCERT_CURTAIN_PALETTES[rawThemeKey] ? rawThemeKey : 'royal-crimson';
        const pal = CONCERT_CURTAIN_PALETTES[themeKey];

        const experienceMode = (opts.experienceMode === 'intro-only' || opts.experienceMode === 'curtain-only')
            ? opts.experienceMode
            : 'side-decor';
        const isIntroOnly = experienceMode === 'intro-only';
        const theme = CONCERT_STAGE_ATMOSPHERES[pal.defaultAtmosphere] || CONCERT_STAGE_ATMOSPHERES['warm-gala'];

        const curtainSpeed = opts.curtainSpeed === 'fast' ? 0.82 : (opts.curtainSpeed === 'dramatic' ? 1.75 : 1.15);
        const decorSides = opts.decorSides !== false;
        const decorTop = opts.decorTop !== undefined ? opts.decorTop !== false : (opts.decorMarquee !== false);
        const decorBottomFixed = opts.decorBottomFixed === true;
        const decorMarquee = opts.decorMarquee !== false;
        const decorBalloons = opts.decorBalloons !== false;
        const decorSpotlights = opts.decorSpotlights !== false;
        const fxFireworks = (opts.fxFireworks === 'off' || opts.fxFireworks === 'subtle') ? opts.fxFireworks : 'grand';
        const soundEnabled = opts.soundEnabled !== false;

        const cleanUser = String(userName || '').trim();
        const displayUser = (cleanUser && cleanUser !== 'Loved One' && cleanUser !== 'Special One') ? cleanUser : 'You';
        const rawBtn = String(opts.text || '').trim();
        const btnLabel = rawBtn || '✨ Open Surprise';

        const resolveOccasionData = () => {
            try {
                if (w && typeof w.getEventData === 'function') return w.getEventData() || {};
                if (typeof window !== 'undefined' && typeof window.getEventData === 'function') return window.getEventData() || {};
            } catch (e) { }
            const cfg = (w && (w._magicConfig || w.config)) || (typeof window !== 'undefined' && (window._magicConfig || window.config)) || {};
            const ud = cfg.userData || {};
            let storedUd = {};
            try {
                const rawLS = (w && w.localStorage && w.localStorage.getItem('userData')) || (typeof localStorage !== 'undefined' && localStorage.getItem('userData'));
                if (rawLS) storedUd = JSON.parse(rawLS) || {};
            } catch (e) { }
            let rawEv = String(opts.occasion || cfg.eventType || ud.event || storedUd.event || '');
            const tplName = String(cfg.templateName || ud.templateName || '');
            if (!rawEv && (tplName || (d && d.querySelector && d.querySelector('.festival-cta-section')))) {
                if (/festival|diwali|holi|eid|christmas|rakhi|navratri|newyear/i.test(tplName) || (d && d.querySelector('.festival-cta-section'))) rawEv = 'festival';
                else if (/proposal|love|crush/i.test(tplName)) rawEv = 'proposal';
                else if (/anniversary/i.test(tplName)) rawEv = 'anniversary';
                else if (/wedding/i.test(tplName)) rawEv = 'wedding';
                else if (/sorry|apology/i.test(tplName)) rawEv = 'sorry';
                else if (/thank/i.test(tplName)) rawEv = 'thankyou';
            }
            return {
                event: (rawEv || 'birthday').toLowerCase(),
                festivalName: opts.festivalName || ud.festivalName || storedUd.festivalName || ''
            };
        };

        const evData = resolveOccasionData();
        const occ = String(evData.event || 'birthday').toLowerCase();
        let defW1 = 'Happy', defW2 = 'Birthday', defBanner = 'THE GRAND BIRTHDAY SHOW';
        if (occ.includes('anniversary')) { defW1 = 'Happy'; defW2 = 'Anniversary'; defBanner = 'THE GRAND ANNIVERSARY SHOW'; }
        else if (occ.includes('proposal') || occ.includes('love') || occ.includes('valentine')) { defW1 = 'A Magical'; defW2 = 'Question For'; defBanner = 'A SPECIAL MOMENT FOR'; }
        else if (occ.includes('wedding')) { defW1 = 'Celebrating'; defW2 = 'Forever Love'; defBanner = 'THE GRAND WEDDING SHOW'; }
        else if (occ.includes('festival')) {
            const fName = String(evData.festivalName || 'Celebration').trim();
            defW1 = 'Happy'; defW2 = fName; defBanner = `${fName.toUpperCase()} SHOW`;
        } else if (occ.includes('sorry')) { defW1 = 'From'; defW2 = 'My Heart'; defBanner = 'A HEARTFELT MESSAGE'; }
        else if (occ.includes('thank')) { defW1 = 'Warmest'; defW2 = 'Thank You'; defBanner = 'A GRATITUDE TRIBUTE'; }

        const word1 = String(opts.word1Override || '').trim() || defW1;
        const word2 = String(opts.word2Override || '').trim() || defW2;
        const showBannerText = (String(opts.title || opts.showHeadline || '').trim() || defBanner).toUpperCase();
        const heroNameText = (displayUser === 'You') ? 'Special One' : displayUser;
        const heroSubText = String(opts.heroSubText || '').trim() || '✨ Let the Celebration Begin! ✨';
        const encoreText = String(opts.encoreText || '').trim() || `Every moment with ${heroNameText} deserves a standing ovation ✨`;

        const clamp01 = v => Math.max(0, Math.min(1, v));
        const lerp = (a, b, t) => a + (b - a) * t;
        const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
        const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        const easeOutExpo = t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
        const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
        const hexToRgba = (hex, a) => {
            const h = String(hex || '#ffffff').replace('#', '');
            const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0');
            const n = parseInt(full, 16);
            return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${clamp01(a).toFixed(3)})`;
        };
        const drawRoundedRectPath = (ctx, x, y, rw, rh, r) => {
            const rad = Math.min(r, rw / 2, rh / 2);
            ctx.beginPath();
            ctx.moveTo(x + rad, y);
            ctx.arcTo(x + rw, y, x + rw, y + rh, rad);
            ctx.arcTo(x + rw, y + rh, x, y + rh, rad);
            ctx.arcTo(x, y + rh, x, y, rad);
            ctx.arcTo(x, y, x + rw, y, rad);
            ctx.closePath();
        };
        const drawSparkleStar = (ctx, sx, sy, sr, col) => {
            ctx.save();
            ctx.translate(sx, sy);
            ctx.fillStyle = col;
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
                const rad = i % 2 === 0 ? sr : sr * 0.28;
                const ang = (i / 8) * Math.PI * 2;
                const px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
                if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        };

        const drawCurtainSide = (ctx, side, vw, vh, openP, tSec) => {
            const cx = vw * 0.5;
            const isLeft = side === 'left';
            const retractSpan = cx + vw * 0.035;
            const openCurve = (t) => 1 - Math.pow(1 - clamp01(t), 2.35);
            const topX = isLeft ? (cx - retractSpan * openCurve(openP)) : (cx + retractSpan * openCurve(openP));
            const midLag = openCurve(clamp01(Math.pow(openP, 1.08)));
            const botLag = openCurve(clamp01(Math.pow(openP, 1.18)));
            const gatherPush = Math.sin(openP * Math.PI) * vw * 0.048;
            const flutter = Math.sin(openP * Math.PI) * 14 * Math.sin(tSec * 4.2 + (isLeft ? 0 : 1.7));
            const waistX = isLeft ? (cx - retractSpan * midLag + gatherPush + flutter * 0.5) : (cx + retractSpan * midLag - gatherPush - flutter * 0.5);
            const botX = isLeft ? (cx - retractSpan * botLag + gatherPush * 0.65 + flutter) : (cx + retractSpan * botLag - gatherPush * 0.65 - flutter);
            const outerX = isLeft ? -16 : vw + 16;

            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
            ctx.shadowBlur = 42 * (1 - openP * 0.35);
            ctx.shadowOffsetX = isLeft ? 18 : -18;
            ctx.beginPath();
            ctx.moveTo(outerX, -10);
            ctx.lineTo(topX, -10);
            ctx.bezierCurveTo(topX, vh * 0.25, waistX, vh * 0.42, waistX, vh * 0.57);
            ctx.bezierCurveTo(waistX, vh * 0.72, botX, vh * 0.88, botX, vh + 10);
            ctx.lineTo(outerX, vh + 10);
            ctx.closePath();
            ctx.fillStyle = pal.deep;
            ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.clip();

            const innerBound = isLeft ? Math.max(topX, waistX, botX) : Math.min(topX, waistX, botX);
            const totalW = Math.max(40, Math.abs(innerBound - outerX));
            const stepW = totalW / 11;
            for (let i = 0; i < 11; i++) {
                const f0 = i / 11, f1 = (i + 1) / 11;
                const xStart = isLeft ? outerX + f0 * totalW : outerX - f0 * totalW;
                const xEnd = isLeft ? outerX + f1 * totalW : outerX - f1 * totalW;
                const xMin = Math.min(xStart, xEnd), xMax = Math.max(xStart, xEnd);
                const g = ctx.createLinearGradient(xMin, 0, xMax, 0);
                const sway = 0.08 * Math.sin(openP * Math.PI + i * 0.9);
                g.addColorStop(0.00, pal.deep);
                g.addColorStop(clamp01(0.28 + sway), pal.mid);
                g.addColorStop(clamp01(0.54 + sway), pal.light);
                g.addColorStop(clamp01(0.66 + sway), pal.spec);
                g.addColorStop(0.86, pal.mid);
                g.addColorStop(1.00, pal.deep);
                ctx.fillStyle = g;
                ctx.fillRect(xMin - 0.5, -10, stepW + 1, vh + 20);
            }
            const vertShade = ctx.createLinearGradient(0, 0, 0, vh);
            vertShade.addColorStop(0, 'rgba(0,0,0,0.48)');
            vertShade.addColorStop(0.16, 'rgba(0,0,0,0.06)');
            vertShade.addColorStop(0.62, 'rgba(255,255,255,0.04)');
            vertShade.addColorStop(1, 'rgba(0,0,0,0.44)');
            ctx.fillStyle = vertShade;
            ctx.fillRect(0, 0, vw, vh);

            if (pal.stars) {
                for (let s = 0; s < 14; s++) {
                    const sx = lerp(outerX, innerBound, ((s * 0.37) % 0.85) + 0.08);
                    const sy = (((s * 0.29) % 0.78) + 0.12) * vh;
                    const tw = 0.35 + 0.65 * Math.abs(Math.sin(tSec * 2.8 + s * 1.4));
                    ctx.fillStyle = `rgba(253, 230, 138, ${tw.toFixed(2)})`;
                    ctx.beginPath();
                    ctx.arc(sx, sy, 2.5 + (s % 2) * 1.5, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.restore();

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(topX, -10);
            ctx.bezierCurveTo(topX, vh * 0.25, waistX, vh * 0.42, waistX, vh * 0.57);
            ctx.bezierCurveTo(waistX, vh * 0.72, botX, vh * 0.88, botX, vh + 10);
            ctx.strokeStyle = pal.trimDark; ctx.lineWidth = 12; ctx.stroke();
            ctx.strokeStyle = pal.trim; ctx.lineWidth = 6; ctx.stroke();

            if (openP > 0.16 && openP < 0.96) {
                const tieAlpha = clamp01((openP - 0.16) / 0.20) * clamp01((0.96 - openP) / 0.15);
                const tieOuterX = isLeft ? 0 : vw;
                const waistY = vh * 0.57;
                ctx.save();
                ctx.globalAlpha *= tieAlpha;
                ctx.beginPath();
                ctx.moveTo(tieOuterX, waistY - 26);
                ctx.quadraticCurveTo((tieOuterX + waistX) * 0.5, waistY + 54, waistX, waistY + 2);
                ctx.strokeStyle = pal.trimDark; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.stroke();
                ctx.strokeStyle = pal.trim; ctx.lineWidth = 6; ctx.stroke();
                const tasSwing = Math.sin(openP * Math.PI) * (isLeft ? -16 : 16);
                ctx.fillStyle = pal.trim;
                ctx.beginPath(); ctx.arc(waistX, waistY + 4, 8, 0, Math.PI * 2); ctx.fill();
                ctx.beginPath();
                ctx.moveTo(waistX - 5, waistY + 10); ctx.lineTo(waistX + 5, waistY + 10);
                ctx.lineTo(waistX + 10 + tasSwing, waistY + 46); ctx.lineTo(waistX - 10 + tasSwing, waistY + 46);
                ctx.closePath(); ctx.fill();
                ctx.restore();
            }
            ctx.restore();
        };

        const drawRealisticCurtains = (ctx, vw, vh, openP, tSec) => {
            const clampedP = clamp01(openP);
            const cx = vw * 0.5;
            if (clampedP < 0.96) {
                ctx.save();
                if (clampedP <= 0.02) {
                    const darkMask = ctx.createRadialGradient(cx, vh * 0.48, Math.min(vw, vh) * 0.08, cx, vh * 0.48, Math.max(vw, vh) * 0.65);
                    darkMask.addColorStop(0, 'rgba(6, 3, 14, 0.04)');
                    darkMask.addColorStop(0.55, 'rgba(6, 3, 14, 0.44)');
                    darkMask.addColorStop(1, 'rgba(2, 1, 8, 0.82)');
                    ctx.fillStyle = darkMask;
                    ctx.fillRect(0, 0, vw, vh);
                } else {
                    const beamW = lerp(18, vw * 0.42, easeOutCubic(clampedP));
                    const beamAlpha = Math.sin(clampedP * Math.PI) * 0.14;
                    const bg = ctx.createRadialGradient(cx, vh * 0.48, 8, cx, vh * 0.48, beamW * 1.1);
                    bg.addColorStop(0, `rgba(110, 120, 165, ${beamAlpha.toFixed(3)})`);
                    bg.addColorStop(1, 'rgba(2, 1, 8, 0)');
                    ctx.fillStyle = bg;
                    ctx.fillRect(0, 0, vw, vh);
                }
                ctx.restore();
            }
            drawCurtainSide(ctx, 'left', vw, vh, clampedP, tSec);
            drawCurtainSide(ctx, 'right', vw, vh, clampedP, tSec);

            if (clampedP < 0.28) {
                const closedAmt = clamp01(1 - clampedP / 0.28);
                ctx.save();
                const rim = ctx.createRadialGradient(cx, vh * 0.50, Math.min(vw, vh) * 0.05, cx, vh * 0.50, Math.max(vw, vh) * 0.66);
                rim.addColorStop(0, 'rgba(4, 2, 10, 0.0)');
                rim.addColorStop(0.45, `rgba(4, 2, 10, ${(0.34 * closedAmt).toFixed(3)})`);
                rim.addColorStop(1, `rgba(2, 1, 8, ${(0.76 * closedAmt).toFixed(3)})`);
                ctx.fillStyle = rim;
                ctx.fillRect(0, 0, vw, vh);
                const seamPulse = 0.55 + 0.45 * Math.sin(tSec * 5.2);
                const seamA = (0.28 + 0.38 * clamp01(clampedP / 0.08)) * closedAmt * seamPulse;
                const sg = ctx.createLinearGradient(cx - 22, 0, cx + 22, 0);
                sg.addColorStop(0, 'rgba(255, 224, 130, 0)');
                sg.addColorStop(0.5, `rgba(255, 228, 150, ${seamA.toFixed(3)})`);
                sg.addColorStop(1, 'rgba(255, 224, 130, 0)');
                ctx.fillStyle = sg;
                ctx.fillRect(cx - 22, 40, 44, vh - 80);
                ctx.restore();
            }

            const liftY = clamp01((clampedP - 0.72) / 0.28);
            ctx.save();
            ctx.translate(0, -liftY * 140);
            ctx.globalAlpha *= (1 - liftY * 0.75);
            const rodGrad = ctx.createLinearGradient(0, 6, 0, 22);
            rodGrad.addColorStop(0, '#fff4c2'); rodGrad.addColorStop(0.4, pal.rod); rodGrad.addColorStop(1, pal.trimDark);
            ctx.fillStyle = rodGrad; ctx.fillRect(0, 8, vw, 12);

            const span = cx - vw * 0.085;
            const ringCurve = (t) => 1 - Math.pow(1 - clamp01(t), 2.35);
            const leftInner = cx - span * ringCurve(clampedP), rightInner = cx + span * ringCurve(clampedP);
            for (let r = 0; r < 8; r++) {
                [lerp(18, leftInner, r / 7), lerp(vw - 18, rightInner, r / 7)].forEach(pos => {
                    ctx.strokeStyle = pal.trim; ctx.lineWidth = 4;
                    ctx.beginPath(); ctx.arc(pos, 16, 8, 0, Math.PI * 2); ctx.stroke();
                });
            }
            const swags = 5, sw = vw / swags;
            const vGrad = ctx.createLinearGradient(0, 0, 0, 118);
            vGrad.addColorStop(0, pal.deep); vGrad.addColorStop(0.55, pal.mid); vGrad.addColorStop(1, pal.light);
            ctx.fillStyle = vGrad;
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(vw, 0); ctx.lineTo(vw, 72);
            for (let i = swags - 1; i >= 0; i--) ctx.quadraticCurveTo((i + 0.5) * sw, 132, i * sw, 72);
            ctx.closePath();
            ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8; ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.beginPath(); ctx.moveTo(0, 72);
            for (let i = 0; i < swags; i++) ctx.quadraticCurveTo((i + 0.5) * sw, 132, (i + 1) * sw, 72);
            ctx.strokeStyle = pal.trim; ctx.lineWidth = 5; ctx.stroke();
            ctx.restore();
        };

        const drawStageSpotlights = (ctx, vw, vh, pCard, alphaScale = 1) => {
            if (!decorSpotlights) return;
            const beamSweep = Math.sin(pCard * Math.PI * 1.6) * (vw * 0.08);
            const beamAlpha = easeOutCubic(clamp01(pCard / 0.26)) * alphaScale;
            if (beamAlpha <= 0.01) return;
            ctx.save();
            ctx.globalAlpha *= beamAlpha;
            [
                { sx: vw * 0.10, tx: vw * 0.54 + beamSweep, col: theme.isDark ? '#FFE28A' : theme.primary },
                { sx: vw * 0.90, tx: vw * 0.46 - beamSweep, col: theme.isDark ? theme.primary : '#D97706' }
            ].forEach(({ sx, tx, col }) => {
                const grad = ctx.createLinearGradient(sx, 0, tx, vh * 0.88);
                grad.addColorStop(0, hexToRgba(col, theme.isDark ? 0.34 : 0.26));
                grad.addColorStop(0.50, hexToRgba(col, theme.isDark ? 0.13 : 0.10));
                grad.addColorStop(1, hexToRgba(col, 0));
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.moveTo(sx - 34, -20); ctx.lineTo(sx + 34, -20);
                ctx.lineTo(tx + vw * 0.24, vh * 0.96); ctx.lineTo(tx - vw * 0.24, vh * 0.96);
                ctx.closePath(); ctx.fill();
                const lens = ctx.createRadialGradient(sx, 26, 2, sx, 26, 46);
                lens.addColorStop(0, 'rgba(255, 252, 232, 0.92)');
                lens.addColorStop(0.35, hexToRgba(col, 0.55));
                lens.addColorStop(1, hexToRgba(col, 0));
                ctx.fillStyle = lens;
                ctx.beginPath(); ctx.arc(sx, 26, 46, 0, Math.PI * 2); ctx.fill();
            });
            ctx.restore();
        };

        const drawSideStageSconces = (ctx, vw, vh, lightsP, pCard, isPersistent = false) => {
            if (!decorSides || lightsP <= 0.02) return;
            const isTall = vh > vw * 1.15;
            const trimScale = isPersistent ? (isTall ? 0.62 : 0.72) : 1.0;
            const sxOff = isPersistent ? (isTall ? vw * 0.032 : vw * 0.026) : (isTall ? vw * 0.068 : vw * 0.055);
            const ySlots = isTall ? [0.26, 0.50, 0.74] : [0.28, 0.70];
            [-1, 1].forEach((side, sIdx) => {
                const x = side < 0 ? sxOff : (vw - sxOff);
                ySlots.forEach((yf, idx) => {
                    const stP = clamp01((lightsP - idx * 0.16) / 0.55);
                    if (stP <= 0.02) return;
                    const y = vh * yf;
                    const fade = easeOutCubic(stP);
                    const flicker = 0.85 + 0.15 * Math.sin(pCard * 18 + idx * 2.1 + sIdx * 1.3);
                    ctx.save();
                    ctx.globalAlpha *= fade;
                    const poolR = (isTall ? 112 : 135) * trimScale * (0.45 + 0.55 * fade);
                    const pg = ctx.createRadialGradient(x, y, 4, x, y, poolR);
                    pg.addColorStop(0, `rgba(255, 224, 140, ${(0.58 * flicker).toFixed(2)})`);
                    pg.addColorStop(0.45, hexToRgba(theme.accent, 0.24 * flicker));
                    pg.addColorStop(1, 'rgba(255, 190, 80, 0)');
                    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(x, y, poolR, 0, Math.PI * 2); ctx.fill();

                    ctx.fillStyle = '#B45309';
                    ctx.beginPath();
                    ctx.moveTo(x - side * 12 * trimScale, y - 4 * trimScale);
                    ctx.lineTo(x + side * 4 * trimScale, y - 9 * trimScale);
                    ctx.lineTo(x + side * 4 * trimScale, y + 9 * trimScale);
                    ctx.closePath(); ctx.fill();

                    ctx.fillStyle = '#FFF9DC';
                    ctx.shadowColor = '#FFD166'; ctx.shadowBlur = 14 * trimScale;
                    ctx.beginPath(); ctx.arc(x, y, 8 * trimScale * (0.65 + 0.35 * fade), 0, Math.PI * 2); ctx.fill();
                    ctx.shadowBlur = 0;

                    ctx.strokeStyle = 'rgba(255, 232, 165, 0.75)'; ctx.lineWidth = 1.5;
                    ctx.beginPath(); ctx.moveTo(x, y + 7 * trimScale); ctx.lineTo(x, y + 24 * trimScale); ctx.stroke();
                    drawSparkleStar(ctx, x, y + 26 * trimScale, 6.5 * trimScale * fade, '#FFF8D6');
                    ctx.restore();
                });
            });
        };

        const drawFestiveEdgeTrim = (ctx, edgeLen, swagCount, swagDip, buntDip, swagsN, flagSteps, fW, fH, pCard, seedOffset, bulbLitFrac) => {
            const swagW = edgeLen / swagCount;
            const colAlt = theme.isDark ? '#3B155F' : theme.accent;
            const colDeep = theme.isDark ? '#140624' : '#7C152B';
            for (let s = 0; s < swagCount; s++) {
                const x0 = s * swagW, x1 = x0 + swagW, mx = (x0 + x1) / 2;
                const sg = ctx.createLinearGradient(mx, 0, mx, swagDip);
                sg.addColorStop(0, colDeep);
                sg.addColorStop(0.65, (s + seedOffset) % 2 === 0 ? theme.primary : colAlt);
                sg.addColorStop(1, theme.accent);
                ctx.fillStyle = sg;
                ctx.beginPath(); ctx.moveTo(x0, -4); ctx.lineTo(x1, -4);
                ctx.quadraticCurveTo(mx, swagDip * 1.35, x0, -4); ctx.closePath(); ctx.fill();
                ctx.strokeStyle = theme.isDark ? '#FFE28A' : '#F6C453'; ctx.lineWidth = 2.6;
                ctx.beginPath(); ctx.moveTo(x0, 0); ctx.quadraticCurveTo(mx, swagDip * 1.35, x1, 0); ctx.stroke();
            }

            const flagCols = theme.isDark
                ? [theme.primary, '#FFD166', theme.secondary, '#FF4D94', '#4CC9F0']
                : [theme.primary, '#F59E0B', '#7C3AED', '#E11D48', '#0EA5E9'];
            const segSpan = (edgeLen + 20) / swagsN;
            const perSwagBulbs = Math.max(1, flagSteps - 1);
            const totalBulbs = Math.max(1, swagsN * perSwagBulbs - 1);
            for (let swIdx = 0; swIdx < swagsN; swIdx++) {
                const x0 = -10 + swIdx * segSpan, x1 = x0 + segSpan + 10, midX = (x0 + x1) / 2;
                ctx.strokeStyle = theme.isDark ? 'rgba(255, 226, 138, 0.58)' : 'rgba(180, 95, 30, 0.48)';
                ctx.lineWidth = 2.2;
                ctx.beginPath(); ctx.moveTo(x0, 11); ctx.quadraticCurveTo(midX, buntDip, x1, 11); ctx.stroke();

                for (let i = 1; i < flagSteps; i++) {
                    const t = i / flagSteps, omt = 1 - t;
                    const px = omt * omt * x0 + 2 * omt * t * midX + t * t * x1;
                    const py = omt * omt * 11 + 2 * omt * t * buntDip + t * t * 11;
                    const dx = 2 * omt * (midX - x0) + 2 * t * (x1 - midX);
                    const dy = 2 * omt * (buntDip - 11) + 2 * t * (11 - buntDip);
                    const seqFrac = (swIdx * perSwagBulbs + (i - 1)) / totalBulbs;
                    const bPower = bulbLitFrac >= 0.99 ? 1 : clamp01((bulbLitFrac - seqFrac * 0.72) / 0.28);

                    ctx.save();
                    ctx.translate(px, py);
                    ctx.rotate(Math.atan2(dy, dx));
                    ctx.fillStyle = flagCols[(i + swIdx * 2 + seedOffset) % flagCols.length];
                    ctx.beginPath(); ctx.moveTo(-fW / 2, 0); ctx.lineTo(fW / 2, 0); ctx.lineTo(0, fH); ctx.closePath(); ctx.fill();
                    ctx.strokeStyle = 'rgba(255,255,255,0.62)'; ctx.lineWidth = 1.1; ctx.stroke();

                    if (bPower > 0.03) {
                        const twinkle = 0.52 + 0.48 * Math.sin(pCard * 22 + i * 1.9 + swIdx + seedOffset);
                        const flash = bPower < 0.98 ? Math.sin(bPower * Math.PI) * 0.45 : 0;
                        const lum = clamp01(bPower * twinkle + flash);
                        const bg = ctx.createRadialGradient(0, -3, 1, 0, -3, 16 + flash * 12);
                        bg.addColorStop(0, `rgba(255, 245, 175, ${(0.95 * lum).toFixed(2)})`);
                        bg.addColorStop(1, 'rgba(255, 185, 45, 0)');
                        ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, -3, 16 + flash * 12, 0, Math.PI * 2); ctx.fill();
                        ctx.fillStyle = `rgba(255, 251, 224, ${(0.35 + 0.65 * bPower).toFixed(2)})`;
                        ctx.beginPath(); ctx.arc(0, -3, 3.8, 0, Math.PI * 2); ctx.fill();
                    } else {
                        ctx.fillStyle = 'rgba(130, 115, 100, 0.42)';
                        ctx.beginPath(); ctx.arc(0, -3, 3.2, 0, Math.PI * 2); ctx.fill();
                    }
                    ctx.restore();
                }
            }
        };

        const drawShowCanopyHeader = (ctx, vw, vh, pCard, optsCanopy) => {
            const { sideP, topBotP, bulbLitFrac, cornerP, isPersistent, skipBottom } = optsCanopy;
            const isTall = vh > vw * 1.15;
            const isSquare = Math.abs(vw - vh) < 60;
            const slideInSide = isPersistent ? 0 : 120 * (1 - sideP);
            const slideInTB = isPersistent ? 0 : 120 * (1 - topBotP);
            const sMul = isPersistent ? (isTall ? 0.44 : 0.62) : 1.0;

            if (decorSides && sideP > 0.02) {
                const sideSwags = isTall ? 7 : 4;
                const sideDip = (isTall ? 44 : (isSquare ? 42 : 52)) * sMul;
                const sideBunt = (isTall ? 88 : (isSquare ? 78 : 94)) * sMul;
                const sideCordN = isTall ? 3 : 2;
                const sideSteps = isTall ? 6 : 7;
                const fW = 19 * (isPersistent ? 0.72 : 1), fH = 25 * (isPersistent ? 0.72 : 1);

                ctx.save(); ctx.globalAlpha *= clamp01(sideP * 1.2);
                ctx.translate(-slideInSide, vh); ctx.rotate(-Math.PI / 2);
                drawFestiveEdgeTrim(ctx, vh, sideSwags, sideDip, sideBunt, sideCordN, sideSteps, fW, fH, pCard, 2, bulbLitFrac);
                ctx.restore();

                ctx.save(); ctx.globalAlpha *= clamp01(sideP * 1.2);
                ctx.translate(vw + slideInSide, 0); ctx.rotate(Math.PI / 2);
                drawFestiveEdgeTrim(ctx, vh, sideSwags, sideDip, sideBunt, sideCordN, sideSteps, fW, fH, pCard, 3, bulbLitFrac);
                ctx.restore();
            }

            const tbMul = isPersistent ? (isTall ? 0.48 : 0.64) : 1.0;
            const fWTop = (isTall ? 22 : 22) * (isPersistent ? 0.76 : 1), fHTop = (isTall ? 30 : 29) * (isPersistent ? 0.76 : 1);

            if (decorTop && topBotP > 0.02) {
                ctx.save(); ctx.globalAlpha *= clamp01(topBotP * 1.2);
                ctx.translate(0, -slideInTB);
                drawFestiveEdgeTrim(ctx, vw, isTall ? 4 : 6, (isTall ? 62 : 58) * tbMul, (isTall ? 118 : 96) * tbMul, 2, isTall ? 7 : 10, fWTop, fHTop, pCard, 0, bulbLitFrac);
                ctx.restore();
            }

            const drawBotInFrame = !skipBottom && (isIntroOnly ? true : decorBottomFixed);
            if (drawBotInFrame && topBotP > 0.02) {
                ctx.save(); ctx.globalAlpha *= clamp01(topBotP * 1.2);
                ctx.translate(vw, vh + slideInTB); ctx.rotate(Math.PI);
                drawFestiveEdgeTrim(ctx, vw, isTall ? 4 : 6, (isTall ? 52 : 46) * tbMul, (isTall ? 98 : 80) * tbMul, 2, isTall ? 7 : 10, fWTop * 0.92, fHTop * 0.92, pCard, 1, bulbLitFrac);
                ctx.restore();
            }

            const showTopCorners = decorTop || decorSides;
            const showBotCorners = drawBotInFrame;
            if ((showTopCorners || showBotCorners) && cornerP > 0.02) {
                const cornerOff = isPersistent ? (isTall ? 16 : 20) : (isTall ? 28 : 26);
                const cScale = isPersistent ? 0.75 : 1.0;
                const pts = [];
                if (showTopCorners) pts.push([cornerOff, cornerOff], [vw - cornerOff, cornerOff]);
                if (showBotCorners) pts.push([cornerOff, vh - cornerOff], [vw - cornerOff, vh - cornerOff]);
                pts.forEach(([cxC, cyC], cIdx) => {
                    ctx.save();
                    ctx.globalAlpha *= cornerP;
                    const rg = ctx.createRadialGradient(cxC, cyC, 2, cxC, cyC, 18 * cScale);
                    rg.addColorStop(0, '#FFF8D6'); rg.addColorStop(0.55, '#F6C453'); rg.addColorStop(1, hexToRgba(theme.primary, 0.85));
                    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cxC, cyC, 13 * cScale, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6; ctx.stroke();
                    drawSparkleStar(ctx, cxC, cyC, (8 + Math.sin(pCard * 14 + cIdx) * 1.4) * cScale, '#FFFDF2');
                    ctx.restore();
                });
            }
        };

        const drawStarFoilBalloon = (ctx, x, y, r, rot, colLight, colMid, colDark) => {
            ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
            ctx.strokeStyle = 'rgba(218, 165, 32, 0.72)'; ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.moveTo(0, r * 0.72); ctx.bezierCurveTo(-12, r + 34, 14, r + 68, -4, r + 102); ctx.stroke();
            const g = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.08, 0, 0, r);
            g.addColorStop(0, colLight); g.addColorStop(0.55, colMid); g.addColorStop(1, colDark);
            ctx.fillStyle = g;
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
                const ang = (i / 8) * Math.PI * 2 - Math.PI / 2;
                const rad = i % 2 === 0 ? r : r * 0.44;
                if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
                else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
            }
            ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2; ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,0.45)';
            ctx.beginPath(); ctx.ellipse(-r * 0.16, -r * 0.16, r * 0.12, r * 0.26, -0.5, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        };

        const drawIntroBalloon = (ctx, x, y, scale, bobPhase, colMain, colHi, colShade, tilt) => {
            ctx.save();
            ctx.translate(x, y + Math.sin(bobPhase) * 10);
            ctx.rotate(tilt + Math.sin(bobPhase * 0.8) * 0.04);
            ctx.scale(scale, scale);
            ctx.strokeStyle = 'rgba(218, 165, 32, 0.72)'; ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.moveTo(0, 56); ctx.bezierCurveTo(-14, 92, 16, 126, -6, 164); ctx.stroke();
            ctx.fillStyle = colShade;
            ctx.beginPath(); ctx.moveTo(-6, 56); ctx.lineTo(6, 56); ctx.lineTo(0, 47); ctx.closePath(); ctx.fill();
            const bg = ctx.createRadialGradient(-16, -22, 6, 0, 0, 62);
            bg.addColorStop(0, colHi); bg.addColorStop(0.55, colMain); bg.addColorStop(1, colShade);
            ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(0, 0, 46, 54, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.56)'; ctx.beginPath(); ctx.ellipse(-16, -20, 9, 17, -0.45, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'; ctx.beginPath(); ctx.arc(-20, -32, 3.8, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        };

        const drawWingPartyBouquet = (ctx, side, vw, vh, pCard, isPersistent = false) => {
            if (!decorBalloons) return;
            const enter = isPersistent ? 1 : easeOutBack(clamp01((pCard - 0.05) / 0.20));
            if (enter <= 0.04) return;
            const isTall = vh > vw * 1.15;
            const scale = (isPersistent ? (isTall ? 0.34 : 0.60) : (isTall ? 0.64 : 0.86)) * enter;
            const liftY = isPersistent ? 0 : (1 - enter) * 200;
            const bob = pCard * 6 + (side > 0 ? 1.5 : 0);
            const bx = isPersistent
                ? (side < 0 ? (isTall ? vw * 0.068 : vw * 0.065) : (isTall ? vw * 0.932 : vw * 0.935))
                : (side < 0 ? (isTall ? vw * 0.135 : vw * 0.095) : (isTall ? vw * 0.865 : vw * 0.905));
            const by = (isPersistent ? (isTall ? vh * 0.915 : vh * 0.815) : (isTall ? vh * 0.79 : vh * 0.71)) + liftY;

            ctx.save();
            if (isPersistent) ctx.globalAlpha *= 0.94;
            [{ dx: -side * 12, len: 150, col: theme.accent, phase: 0.4 }, { dx: side * 18, len: 125, col: theme.primary, phase: 1.9 }].forEach(({ dx, len, col, phase }) => {
                ctx.strokeStyle = hexToRgba(col, 0.78); ctx.lineWidth = 4.2 * Math.max(0.7, scale); ctx.lineCap = 'round';
                ctx.beginPath();
                for (let s = 0; s <= 18; s++) {
                    const f = s / 18;
                    const sx = bx + dx + Math.sin(f * Math.PI * 3.2 + bob * 0.6 + phase) * (14 * scale);
                    const sy = by + 70 * scale - f * len * scale;
                    if (s === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
                }
                ctx.stroke();
            });
            drawStarFoilBalloon(ctx, bx + side * 22 * scale, by - 78 * scale + Math.sin(bob) * 8, 42 * scale, side * 0.14 + Math.sin(bob * 0.7) * 0.05, '#FFF8D6', '#F4C430', '#A16207');
            drawIntroBalloon(ctx, bx - side * 26 * scale, by - 48 * scale, scale * 0.82, bob + 1.1, '#FFF1F2', '#FFFFFF', '#E2B4BD', -side * 0.14);
            drawIntroBalloon(ctx, bx + side * 30 * scale, by - 12 * scale, scale * 0.88, bob + 2.3, side < 0 ? '#E11D48' : '#7C3AED', side < 0 ? '#FDA4AF' : '#DDD6FE', side < 0 ? '#881337' : '#4C1D95', side * 0.14);
            drawIntroBalloon(ctx, bx, by + 16 * scale, scale * 1.0, bob, side < 0 ? theme.primary : theme.accent, '#FFE4EC', theme.isDark ? '#581C87' : '#9F1239', -side * 0.06);
            ctx.restore();
        };

        const drawRoyalPartyCrown = (ctx, cx, y, scale, alpha) => {
            if (alpha <= 0.02) return;
            ctx.save(); ctx.translate(cx, y); ctx.scale(scale, scale); ctx.globalAlpha *= alpha;
            const cg = ctx.createRadialGradient(0, 0, 4, 0, 0, 56);
            cg.addColorStop(0, 'rgba(255, 224, 110, 0.75)'); cg.addColorStop(1, 'rgba(255, 200, 60, 0)');
            ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.fill();
            const grad = ctx.createLinearGradient(-34, -22, 34, 22);
            grad.addColorStop(0, '#D97706'); grad.addColorStop(0.35, '#FFE885'); grad.addColorStop(0.65, '#F59E0B'); grad.addColorStop(1, '#B45309');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(-30, 14); ctx.lineTo(-34, -14); ctx.lineTo(-14, 0); ctx.lineTo(0, -24);
            ctx.lineTo(14, 0); ctx.lineTo(34, -14); ctx.lineTo(30, 14); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = theme.isDark ? '#FFFBEB' : '#92400E'; ctx.lineWidth = 2; ctx.stroke();
            drawRoundedRectPath(ctx, -31, 12, 62, 10, 4); ctx.fillStyle = '#F59E0B'; ctx.fill(); ctx.stroke();
            [[-34, -16, '#FFF8D6'], [0, -26, '#FF2A7A'], [34, -16, '#FFF8D6']].forEach(([px, py, pcol]) => {
                ctx.fillStyle = pcol; ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
            });
            ctx.restore();
        };

        const drawSwallowtailBanner = (ctx, text, cx, y, fontSize, alpha, isHeroTop) => {
            if (alpha <= 0.01 || !text) return;
            ctx.save(); ctx.globalAlpha *= alpha;
            ctx.font = `800 ${fontSize}px 'Outfit', 'Inter', sans-serif`;
            const padX = isHeroTop ? 44 : 32, tw = ctx.measureText(text).width;
            const wRect = tw + padX * 2, hRect = fontSize + 24, x = cx - wRect / 2, top = y - hRect / 2, tailW = isHeroTop ? 24 : 16;
            if (isHeroTop) {
                [-1, 1].forEach(dir => {
                    ctx.fillStyle = theme.isDark ? '#4C1D95' : '#881337';
                    ctx.beginPath();
                    const edgeX = dir < 0 ? x + 8 : x + wRect - 8, wingX = dir < 0 ? x - tailW : x + wRect + tailW;
                    ctx.moveTo(edgeX, top + 6); ctx.lineTo(wingX, top + 6);
                    ctx.lineTo(wingX - dir * 10, y + 4); ctx.lineTo(wingX, top + hRect + 4); ctx.lineTo(edgeX, top + hRect + 4);
                    ctx.closePath(); ctx.fill();
                });
                drawRoundedRectPath(ctx, x, top, wRect, hRect, 10);
                const bg = ctx.createLinearGradient(x, top, x + wRect, top);
                bg.addColorStop(0, theme.isDark ? '#6D28D9' : '#9F1239');
                bg.addColorStop(0.5, theme.isDark ? '#BE185D' : theme.primary);
                bg.addColorStop(1, theme.isDark ? '#6D28D9' : '#9F1239');
                ctx.fillStyle = bg; ctx.shadowColor = hexToRgba(theme.primary, 0.35); ctx.shadowBlur = 18; ctx.fill();
                ctx.shadowBlur = 0; ctx.strokeStyle = '#FCD34D'; ctx.lineWidth = 2.2; ctx.stroke();
                ctx.fillStyle = '#FFFDF5';
            } else {
                drawRoundedRectPath(ctx, x, top, wRect, hRect, hRect / 2);
                ctx.fillStyle = theme.isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.92)'; ctx.fill();
                ctx.strokeStyle = hexToRgba(theme.accent, 0.50); ctx.lineWidth = 1.8; ctx.stroke();
                ctx.fillStyle = theme.isDark ? '#FFF8E8' : '#58111F';
            }
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, cx, y + 1);
            ctx.restore();
        };

        const drawFireworksOverlay = (ctx, vw, vh, tSec, boostAlpha, shells = 5) => {
            if (fxFireworks === 'off' && boostAlpha <= 0) return;
            const cols = theme.isDark
                ? ['#ffd166', '#ff4d88', '#00f5d4', theme.primary, theme.accent]
                : ['#b80d48', '#6b21a8', '#c2410c', '#0369a1', '#047857'];
            const tipCol = theme.isDark ? '#ffffff' : null;
            for (let s = 0; s < shells; s++) {
                const cycle = 2.6, localT = ((tSec + s * 0.62) % cycle) / cycle;
                const fx = vw * (0.14 + ((s * 0.21 + 0.05) % 0.76));
                const fy = vh * (0.14 + ((s * 0.17) % 0.28));
                const col = cols[s % cols.length];
                ctx.save();
                if (localT < 0.24) {
                    const rp = easeOutCubic(localT / 0.24), ry = lerp(vh * 0.65, fy, rp);
                    ctx.strokeStyle = col; ctx.globalAlpha = (theme.isDark ? 0.85 : 0.78) * boostAlpha; ctx.lineWidth = theme.isDark ? 3 : 3.5;
                    ctx.beginPath(); ctx.moveTo(fx, ry + 45 * (1 - rp)); ctx.lineTo(fx, ry); ctx.stroke();
                } else {
                    const bp = (localT - 0.24) / 0.76, fade = clamp01(1 - bp * 1.1) * boostAlpha;
                    const maxR = Math.min(vw, vh) * (0.14 + (s % 2) * 0.04);
                    for (let k = 0; k < 22; k++) {
                        const ang = (k / 22) * Math.PI * 2 + s * 0.3, dist = maxR * easeOutCubic(bp), drop = bp * bp * 38;
                        const px = fx + Math.cos(ang) * dist, py = fy + Math.sin(ang) * dist + drop;
                        const tx = fx + Math.cos(ang) * dist * 0.72, ty = fy + Math.sin(ang) * dist * 0.72 + drop * 0.55;
                        ctx.globalAlpha = fade * (theme.isDark ? 0.90 : 0.82); ctx.strokeStyle = col;
                        ctx.lineWidth = (theme.isDark ? 2.6 : 3.4) * (1 - bp * 0.45);
                        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(px, py); ctx.stroke();
                        ctx.fillStyle = tipCol || col;
                        ctx.beginPath(); ctx.arc(px, py, (theme.isDark ? 3.0 : 3.6) * (1 - bp * 0.4), 0, Math.PI * 2); ctx.fill();
                    }
                }
                ctx.restore();
            }
        };

        const computeViewportMetrics = (cssW, cssH, dprCap = 2) => {
            const aspect = cssW / Math.max(1, cssH);
            const isLandscape = aspect >= 1.15;
            const vw = aspect >= 1.0 ? Math.max(1080, Math.round(1080 * aspect)) : 1080;
            const vh = aspect >= 1.0 ? 1080 : Math.max(1080, Math.round(1080 / Math.max(0.35, aspect)));
            const dpr = Math.min(dprCap, (w && w.devicePixelRatio) || window.devicePixelRatio || 1);
            return { vw, vh, isLandscape, isSquare: !isLandscape && Math.abs(vw - vh) < 240, targetPxW: Math.round(cssW * dpr), targetPxH: Math.round(cssH * dpr) };
        };

        const playBurstFanfare = () => {
            if (!soundEnabled) return;
            try {
                const AudioCtx = (w && (w.AudioContext || w.webkitAudioContext)) || window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                const ctx = new AudioCtx();
                if (ctx.state === 'suspended') ctx.resume().catch(() => { });
                const base = ctx.currentTime + 0.02;
                [72, 76, 79, 84, 88].forEach((m, idx) => {
                    const osc = ctx.createOscillator(), g = ctx.createGain();
                    osc.type = idx < 2 ? 'triangle' : 'sine';
                    osc.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
                    const t0 = base + idx * 0.04;
                    g.gain.setValueAtTime(0.0001, t0);
                    g.gain.exponentialRampToValueAtTime(0.08, t0 + 0.015);
                    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
                    osc.connect(g); g.connect(ctx.destination);
                    osc.start(t0); osc.stop(t0 + 0.60);
                });
                setTimeout(() => { try { ctx.close(); } catch (e) { } }, 900);
            } catch (e) { }
        };

        return {
            opts, themeKey, pal, theme, experienceMode, curtainSpeed,
            decorSides, decorTop, decorBottomFixed, decorMarquee, decorBalloons, decorSpotlights, fxFireworks, soundEnabled,
            btnLabel, word1, word2, showBannerText, heroNameText, heroSubText, encoreText,
            clamp01, lerp, easeOutCubic, easeInOutCubic, easeOutExpo, easeOutBack, hexToRgba,
            drawRoundedRectPath, drawSparkleStar, drawFestiveEdgeTrim, drawRealisticCurtains, drawStageSpotlights,
            drawSideStageSconces, drawShowCanopyHeader, drawWingPartyBouquet, drawRoyalPartyCrown,
            drawSwallowtailBanner, drawFireworksOverlay, computeViewportMetrics, playBurstFanfare
        };
    }

    function teardownCurtainSideDecor(d) {
        if (!d) return;
        const frameRoot = d.getElementById('magic-concert-stage-frame');
        if (frameRoot) {
            if (typeof frameRoot._cleanup === 'function') frameRoot._cleanup();
            frameRoot.remove();
        }
        const botFooter = d.getElementById('magic-concert-bottom-footer');
        if (botFooter) {
            if (typeof botFooter._cleanup === 'function') botFooter._cleanup();
            botFooter.remove();
        }
        d.getElementById('magic-curtain-decor-skin')?.remove();
        if (d.body) {
            d.body.classList.remove('magic-curtain-decor-active');
            delete d.body.dataset.curtainFrameActive;
        }
    }

    function applyDecorSafePadding(d, kit) {
        if (!d || !d.body) return;
        const isGrandShowTemplate = !!(d.documentElement && d.documentElement.dataset.greeterGrandShow === '1');
        if (isGrandShowTemplate || kit.experienceMode !== 'side-decor') {
            d.getElementById('magic-curtain-decor-skin')?.remove();
            d.body.classList.remove('magic-curtain-decor-active');
            return;
        }
        let skin = d.getElementById('magic-curtain-decor-skin');
        if (!skin) {
            skin = d.createElement('style');
            skin.id = 'magic-curtain-decor-skin';
            (d.head || d.body).appendChild(skin);
        }
        const padTop = kit.decorTop ? 'clamp(48px, 6.4vh, 66px)' : '14px';
        const padBot = kit.decorBottomFixed ? 'clamp(50px, 7vh, 72px)' : '14px';
        const padSide = kit.decorSides ? 'clamp(22px, 4.6vw, 66px)' : '14px';
        skin.textContent = `
            html {
                overflow-x: hidden !important;
            }
            body.magic-curtain-decor-active {
                --curtain-pad-side: ${padSide};
                --curtain-pad-bot: ${padBot};
                box-sizing: border-box !important;
                width: 100% !important;
                max-width: 100vw !important;
                padding-top: ${padTop} !important;
                padding-bottom: ${padBot} !important;
                padding-left: ${padSide} !important;
                padding-right: ${padSide} !important;
                overflow-x: hidden !important;
            }
            @media (max-width: 640px) {
                body.magic-curtain-decor-active {
                    --curtain-pad-side: ${kit.decorSides ? '13px' : '8px'};
                    --curtain-pad-bot: ${kit.decorBottomFixed ? '42px' : '10px'};
                    padding-top: ${kit.decorTop ? '38px' : '10px'} !important;
                    padding-bottom: var(--curtain-pad-bot) !important;
                    padding-left: var(--curtain-pad-side) !important;
                    padding-right: var(--curtain-pad-side) !important;
                }
                body.magic-curtain-decor-active > .page,
                body.magic-curtain-decor-active > main,
                body.magic-curtain-decor-active > section:not([id^="magic-"]),
                body.magic-curtain-decor-active > div:not([id^="magic-"]):not(.float-party):not(.surprise-toast):not(.colorDrop):not(.flower):not(.heart):not(.butterfly):not(.controls):not(.bomb):not(.flash):not(.balloon):not(.petal):not(.sparkle):not(.confetti):not([style*="position:fixed"]):not([style*="position: fixed"]) {
                    width: 100% !important;
                    max-width: 100% !important;
                    padding-left: 10px !important;
                    padding-right: 10px !important;
                    box-sizing: border-box !important;
                }
                body.magic-curtain-decor-active > .page:first-of-type {
                    padding-top: 30px !important;
                    padding-bottom: 30px !important;
                }
                body.magic-curtain-decor-active .book-wrap,
                body.magic-curtain-decor-active .story-card,
                body.magic-curtain-decor-active .wish-card,
                body.magic-curtain-decor-active .gallery-strip,
                body.magic-curtain-decor-active [class*="card"],
                body.magic-curtain-decor-active [id^="magic-"][id$="-section"] {
                    max-width: 100% !important;
                    box-sizing: border-box !important;
                }
                body.magic-curtain-decor-active h1,
                body.magic-curtain-decor-active h2,
                body.magic-curtain-decor-active .hero-ornament,
                body.magic-curtain-decor-active .name-sub {
                    max-width: 100% !important;
                    overflow-wrap: break-word !important;
                }
                body.magic-curtain-decor-active #magic-music-widget {
                    top: ${kit.decorTop ? '28px' : '14px'} !important;
                    right: 16px !important;
                    width: 40px !important;
                    height: 40px !important;
                }
                body.magic-curtain-decor-active #magic-music-tooltip {
                    top: ${kit.decorTop ? '32px' : '18px'} !important;
                    right: 64px !important;
                }
                body.magic-curtain-decor-active #magic-old-letter-envelope {
                    width: 56px !important;
                    height: 56px !important;
                    font-size: 38px !important;
                    bottom: ${kit.decorBottomFixed ? '46px' : '20px'} !important;
                    left: 18px !important;
                }
            }
            #magic-concert-bottom-footer {
                position: relative !important;
                display: block !important;
                flex-shrink: 0 !important;
                width: calc(100% + var(--curtain-pad-side, 0px) * 2) !important;
                max-width: none !important;
                margin-left: calc(var(--curtain-pad-side, 0px) * -1) !important;
                margin-right: calc(var(--curtain-pad-side, 0px) * -1) !important;
                margin-bottom: calc(var(--curtain-pad-bot, 0px) * -1) !important;
                margin-top: 22px !important;
                height: 92px !important;
                pointer-events: none !important;
                z-index: 2147483001 !important;
                overflow: hidden !important;
                box-sizing: border-box !important;
            }
            #magic-concert-stage-frame canvas,
            #magic-concert-bottom-footer canvas {
                position: static !important;
                top: auto !important;
                left: auto !important;
                right: auto !important;
                bottom: auto !important;
                z-index: auto !important;
                width: 100% !important;
                height: 100% !important;
                display: block !important;
                pointer-events: none !important;
            }
        `;
        d.body.classList.add('magic-curtain-decor-active');
    }

    function isFlowSiblingAfterBottomFooter(el) {
        if (!el || el.nodeType !== 1) return false;
        const tag = el.tagName;
        if (!tag || /^(SCRIPT|STYLE|LINK|META|NOSCRIPT|TEMPLATE|TITLE|AUDIO)$/i.test(tag)) return false;
        const id = el.id || '';
        if (
            id === 'magic-concert-bottom-footer' ||
            id === 'magic-concert-stage-frame' ||
            id === 'magic-curtain-reveal-root' ||
            id === 'lock-overlay' ||
            id === 'magic-countdown-overlay' ||
            id === 'magic-welcome-typing-root' ||
            id === 'magic-vh-overlay' ||
            id === 'magic-secret-letter-overlay' ||
            id === 'magic-music-widget' ||
            id === 'magic-music-tooltip' ||
            id === 'namePopupOverlay' ||
            id === 'persoLoader' ||
            id === 'create-nudge-popup'
        ) return false;
        try {
            const view = el.ownerDocument && el.ownerDocument.defaultView;
            if (view && typeof view.getComputedStyle === 'function') {
                const cs = view.getComputedStyle(el);
                if (cs.display === 'none' || cs.position === 'fixed' || cs.position === 'absolute') {
                    return false;
                }
            }
        } catch (e) { }
        return true;
    }

    function detachBottomFooterObserver(d) {
        if (d && d._magicBottomFooterObserver) {
            try { d._magicBottomFooterObserver.disconnect(); } catch (e) { }
            d._magicBottomFooterObserver = null;
        }
    }

    function ensureBottomFooterAtEnd(d) {
        if (!d || !d.body) return;
        const botFooter = d.getElementById('magic-concert-bottom-footer');
        if (!botFooter) {
            detachBottomFooterObserver(d);
            return;
        }
        if (botFooter._reordering) return;
        if (botFooter.parentNode !== d.body) {
            botFooter._reordering = true;
            try { d.body.appendChild(botFooter); } finally { botFooter._reordering = false; }
            return;
        }
        let sib = botFooter.nextElementSibling;
        let needsMove = false;
        while (sib) {
            if (isFlowSiblingAfterBottomFooter(sib)) {
                needsMove = true;
                break;
            }
            sib = sib.nextElementSibling;
        }
        if (needsMove) {
            botFooter._reordering = true;
            try { d.body.appendChild(botFooter); } finally { botFooter._reordering = false; }
        }
    }

    function attachBottomFooterObserver(d, w) {
        if (!d || !d.body) return;
        detachBottomFooterObserver(d);
        const ObserverCtor = (w && w.MutationObserver) || (typeof MutationObserver !== 'undefined' ? MutationObserver : null);
        if (!ObserverCtor) return;
        const obs = new ObserverCtor(() => {
            ensureBottomFooterAtEnd(d);
        });
        obs.observe(d.body, { childList: true });
        d._magicBottomFooterObserver = obs;
    }

    function syncBottomPageFooter(d, w, kit) {
        const existingFooter = d.getElementById('magic-concert-bottom-footer');
        if (kit.decorBottomFixed || kit.experienceMode !== 'side-decor') {
            detachBottomFooterObserver(d);
            if (existingFooter) {
                if (typeof existingFooter._cleanup === 'function') existingFooter._cleanup();
                existingFooter.remove();
            }
            return;
        }
        if (!existingFooter) {
            const botFooter = d.createElement('div');
            botFooter.id = 'magic-concert-bottom-footer';
            const fCvs = d.createElement('canvas');
            fCvs.style.cssText = 'width:100%; height:100%; display:block;';
            botFooter.appendChild(fCvs);
            d.body.appendChild(botFooter);

            let footRaf = 0;
            const startMs = performance.now();
            const drawFooter = (nowMs) => {
                if (!botFooter.isConnected) return;
                const liveKit = botFooter._kit;
                if (!liveKit) return;
                if (!d.hidden) {
                    const rect = botFooter.getBoundingClientRect();
                    const clientW = d.documentElement?.clientWidth || rect.width || 375;
                    const cssW = Math.max(240, Math.min(rect.width || clientW, clientW));
                    const cssH = Math.max(72, rect.height || 92);
                    const dpr = Math.min(1.5, (w && w.devicePixelRatio) || window.devicePixelRatio || 1);
                    const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
                    if (fCvs.width !== pw || fCvs.height !== ph) {
                        fCvs.width = pw; fCvs.height = ph;
                    }
                    const ctx = fCvs.getContext('2d');
                    if (ctx) {
                        const vw = 1080;
                        const vh = Math.max(92, Math.round(cssH * (vw / cssW)));
                        ctx.setTransform(pw / vw, 0, 0, ph / vh, 0, 0);
                        ctx.clearRect(0, 0, vw, vh);
                        const tSec = (nowMs - startMs) / 1000;
                        const isTall = (d.documentElement?.clientHeight || 800) > cssW * 1.15;
                        const tbMul = isTall ? 0.50 : 0.64;
                        const fW = (isTall ? 22 : 22) * 0.76, fH = (isTall ? 30 : 29) * 0.76;
                        ctx.save();
                        ctx.translate(vw, vh);
                        ctx.rotate(Math.PI);
                        liveKit.drawFestiveEdgeTrim(ctx, vw, isTall ? 4 : 6, (isTall ? 52 : 46) * tbMul, (isTall ? 98 : 80) * tbMul, 2, isTall ? 7 : 10, fW * 0.92, fH * 0.92, tSec * 0.28, 1, 1);
                        ctx.restore();
                        const cornerOff = isTall ? 16 : 20;
                        [[cornerOff, vh - cornerOff], [vw - cornerOff, vh - cornerOff]].forEach(([cxC, cyC], cIdx) => {
                            ctx.save();
                            const rg = ctx.createRadialGradient(cxC, cyC, 2, cxC, cyC, 14);
                            rg.addColorStop(0, '#FFF8D6'); rg.addColorStop(0.55, '#F6C453'); rg.addColorStop(1, liveKit.hexToRgba(liveKit.theme.primary, 0.85));
                            ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cxC, cyC, 10, 0, Math.PI * 2); ctx.fill();
                            ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4; ctx.stroke();
                            liveKit.drawSparkleStar(ctx, cxC, cyC, 6 + Math.sin(tSec * 4 + cIdx) * 1.1, '#FFFDF2');
                            ctx.restore();
                        });
                    }
                }
                footRaf = (w && w.requestAnimationFrame ? w.requestAnimationFrame : requestAnimationFrame)(drawFooter);
            };
            botFooter._cleanup = () => {
                if (footRaf) {
                    try { (w && w.cancelAnimationFrame ? w.cancelAnimationFrame : cancelAnimationFrame)(footRaf); } catch (e) { }
                    footRaf = 0;
                }
            };
            botFooter._kit = kit;
            footRaf = (w && w.requestAnimationFrame ? w.requestAnimationFrame : requestAnimationFrame)(drawFooter);
        } else {
            existingFooter._kit = kit;
            d.body.appendChild(existingFooter);
        }
    }

    function mountCurtainSideDecor(d, w, kit) {
        if (!d || !d.body) return;
        if (kit.experienceMode !== 'side-decor') {
            teardownCurtainSideDecor(d);
            return;
        }

        d.body.dataset.curtainFrameActive = '1';
        applyDecorSafePadding(d, kit);
        syncBottomPageFooter(d, w, kit);
        if (!kit.decorBottomFixed) {
            ensureBottomFooterAtEnd(d);
            attachBottomFooterObserver(d, w);
        }

        let frameRoot = d.getElementById('magic-concert-stage-frame');
        if (!frameRoot) {
            frameRoot = d.createElement('div');
            frameRoot.id = 'magic-concert-stage-frame';
            frameRoot.style.cssText = 'position:fixed; inset:0; width:100%; height:100%; pointer-events:none; z-index:2147483000; overflow:hidden;';
            const cvs = d.createElement('canvas');
            cvs.style.cssText = 'width:100%; height:100%; display:block;';
            frameRoot.appendChild(cvs);
            d.body.appendChild(frameRoot);

            let stageRaf = 0;
            const startMs = performance.now();
            frameRoot._balloonStartMs = kit._balloonCarryStartMs || startMs;
            const drawPersistentFrame = (nowMs) => {
                if (!frameRoot.isConnected) return;
                const liveKit = frameRoot._kit;
                if (!liveKit) return;
                if (!d.hidden) {
                    const rect = frameRoot.getBoundingClientRect();
                    const clientW = (d.documentElement && d.documentElement.clientWidth) ? d.documentElement.clientWidth : (rect.width || 375);
                    const cssW = Math.max(240, Math.min(rect.width || clientW, clientW));
                    const cssH = Math.max(320, rect.height || (d.documentElement && d.documentElement.clientHeight) || (w && w.innerHeight) || 667);
                    const { vw, vh, targetPxW, targetPxH } = liveKit.computeViewportMetrics(cssW, cssH, 1.5);
                    if (cvs.width !== targetPxW || cvs.height !== targetPxH) {
                        cvs.width = targetPxW;
                        cvs.height = targetPxH;
                    }
                    const ctx = cvs.getContext('2d');
                    if (ctx) {
                        ctx.setTransform(targetPxW / vw, 0, 0, targetPxH / vh, 0, 0);
                        ctx.clearRect(0, 0, vw, vh);
                        const tSec = (nowMs - startMs) / 1000;
                        // Show spotlights are kept strictly within the intro reveal and stay hidden once it finishes

                        liveKit.drawSideStageSconces(ctx, vw, vh, 1, tSec * 0.25, true);

                        // Balloons fade away smoothly after a couple of seconds so reading stays crisp
                        const bElapsed = (nowMs - (frameRoot._balloonStartMs || startMs)) / 1000;
                        const balloonFade = liveKit.clamp01(1 - Math.max(0, bElapsed - 1.4) / 1.6);
                        if (balloonFade > 0.02) {
                            ctx.save();
                            ctx.globalAlpha *= balloonFade;
                            liveKit.drawWingPartyBouquet(ctx, -1, vw, vh, tSec * 0.22, true);
                            liveKit.drawWingPartyBouquet(ctx, 1, vw, vh, tSec * 0.22, true);
                            ctx.restore();
                        }

                        liveKit.drawShowCanopyHeader(ctx, vw, vh, tSec * 0.28, {
                            sideP: 1, topBotP: 1, bulbLitFrac: 1, cornerP: 1, isPersistent: true,
                            skipBottom: !liveKit.decorBottomFixed
                        });
                        // Note: Show spotlights & fireworks stay hidden once the intro / reveal settles
                    }
                }
                stageRaf = (w && w.requestAnimationFrame ? w.requestAnimationFrame : requestAnimationFrame)(drawPersistentFrame);
            };
            frameRoot._cleanup = () => {
                if (stageRaf) {
                    try { (w && w.cancelAnimationFrame ? w.cancelAnimationFrame : cancelAnimationFrame)(stageRaf); } catch (e) { }
                    stageRaf = 0;
                }
            };
            frameRoot._kit = kit;
            stageRaf = (w && w.requestAnimationFrame ? w.requestAnimationFrame : requestAnimationFrame)(drawPersistentFrame);
        } else {
            if (kit.decorBalloons && frameRoot._kit && !frameRoot._kit.decorBalloons) {
                frameRoot._balloonStartMs = performance.now();
            }
            frameRoot._kit = kit;
        }
    }

    const featureMap = {
        lock: {
            enable(d, w, userName, lockConfig) {
                const fn = (typeof renderGreeterLock === 'function') ? renderGreeterLock : (w?.renderGreeterLock || (typeof window !== 'undefined' ? window.renderGreeterLock : (typeof GreeterLockEngine !== 'undefined' ? GreeterLockEngine.renderGreeterLock : null)));
                if (fn) return fn(d, w, userName, lockConfig, false);
            },
            disable(d, w) {
                const fn = (typeof removeGreeterLock === 'function') ? removeGreeterLock : (w?.removeGreeterLock || (typeof window !== 'undefined' ? window.removeGreeterLock : (typeof GreeterLockEngine !== 'undefined' ? GreeterLockEngine.removeGreeterLock : null)));
                if (fn) fn(d, w, false);
            }
        }, curtainReveal: {
            enable(d, w, userName, customText, images, customEmoji, audio) {
                injectFontsIfNeeded(d);
                const opts = (customText && typeof customText === 'object' && !Array.isArray(customText))
                    ? customText
                    : { text: typeof customText === 'string' ? customText : '' };
                const kit = createConcertStageKit(d, w, userName, opts, customEmoji);

                // Side Decor Only / Live Update mode (after curtains already opened)
                if (opts.stageOnly) {
                    const existingRoot = d.getElementById("magic-curtain-reveal-root");
                    if (existingRoot) {
                        if (typeof existingRoot._forceCleanup === 'function') existingRoot._forceCleanup();
                        existingRoot.remove();
                    }
                    mountCurtainSideDecor(d, w, kit);
                    return { cleanups: [() => teardownCurtainSideDecor(d)] };
                }

                const existingRoot = d.getElementById("magic-curtain-reveal-root");
                if (existingRoot) {
                    if (typeof existingRoot._updateClosedConfig === 'function' && existingRoot._state === 'closed') {
                        existingRoot._updateClosedConfig(kit);
                    }
                    return;
                }

                // Defer curtains if Countdown or Lock is active
                if (d.getElementById("magic-countdown-overlay") && ((w && w.countdownFinished === false) || (typeof window !== 'undefined' && window.countdownFinished === false))) {
                    const onCountdownDone = () => {
                        window.removeEventListener('countdownFinished', onCountdownDone);
                        if (w && w !== window) w.removeEventListener('countdownFinished', onCountdownDone);
                        if (d && typeof d.removeEventListener === 'function') d.removeEventListener('countdownFinished', onCountdownDone);
                        featureMap.curtainReveal.enable(d, w, userName, customText, images, customEmoji, audio);
                    };
                    window.addEventListener('countdownFinished', onCountdownDone);
                    if (w && w !== window) w.addEventListener('countdownFinished', onCountdownDone);
                    if (d && typeof d.addEventListener === 'function') d.addEventListener('countdownFinished', onCountdownDone);
                    return;
                }
                if (d.getElementById("lock-overlay") && ((w && w.lockUnlocked === false) || (typeof window !== 'undefined' && window.lockUnlocked === false))) {
                    const onLockDone = () => {
                        window.removeEventListener('lockUnlocked', onLockDone);
                        if (w && w !== window) w.removeEventListener('lockUnlocked', onLockDone);
                        if (d && typeof d.removeEventListener === 'function') d.removeEventListener('lockUnlocked', onLockDone);
                        featureMap.curtainReveal.enable(d, w, userName, customText, images, customEmoji, audio);
                    };
                    window.addEventListener('lockUnlocked', onLockDone);
                    if (w && w !== window) w.addEventListener('lockUnlocked', onLockDone);
                    if (d && typeof d.addEventListener === 'function') d.addEventListener('lockUnlocked', onLockDone);
                    return;
                }

                const existingWelcome = d.getElementById("magic-welcome-typing-root");
                if (existingWelcome) {
                    existingWelcome.remove();
                    if (d.body) d.body.classList.remove('magic-noscroll');
                }

                let liveKit = kit;
                let pal = liveKit.pal;
                let theme = liveKit.theme;
                let isIntroOnly = liveKit.experienceMode === 'intro-only';
                let isCurtainOnly = liveKit.experienceMode === 'curtain-only';

                const cd = d.createElement("div");
                cd.id = "magic-curtain-reveal-root";
                cd.style.cssText = "position:fixed; inset:0; z-index:2147483647; overflow:hidden; background:" + (isCurtainOnly ? "transparent" : "#020108") + "; pointer-events:auto; opacity:1; transition:opacity 0.55s ease; visibility:visible !important;";

                if (liveKit.experienceMode === 'side-decor') {
                    applyDecorSafePadding(d, liveKit);
                }

                if (!d.getElementById("magic-curtain-style")) {
                    const cs = d.createElement("style");
                    cs.id = "magic-curtain-style";
                    cs.textContent = `
                    @keyframes magicCurtainBtnPulse {
                        0%, 100% { transform: scale(1); filter: brightness(1); }
                        50% { transform: scale(1.045); filter: brightness(1.08); }
                    }
                    @keyframes magicLightsBtnGlow {
                        0%, 100% { transform: scale(1); box-shadow: 0 10px 38px rgba(0,0,0,0.65), 0 0 26px rgba(251, 191, 36, 0.30), inset 0 1px 0 rgba(255, 250, 224, 0.25); }
                        50% { transform: scale(1.04); box-shadow: 0 12px 46px rgba(0,0,0,0.72), 0 0 42px rgba(253, 224, 71, 0.55), inset 0 1px 0 rgba(255, 250, 224, 0.45); }
                    }
                    @keyframes magicBulbFlicker {
                        0%, 100% { box-shadow: 0 0 14px rgba(253, 224, 71, 0.85), 0 0 28px rgba(245, 158, 11, 0.55); transform: scale(1); }
                        50% { box-shadow: 0 0 20px rgba(255, 248, 196, 1), 0 0 40px rgba(251, 191, 36, 0.8); transform: scale(1.08); }
                    }
                    #curtain-open-btn:hover { transform: scale(1.06) !important; filter: brightness(1.1); }
                    #curtain-lights-btn:hover { transform: scale(1.06) !important; border-color: rgba(254, 240, 138, 0.92) !important; background: rgba(28, 15, 42, 0.90) !important; }
                `;
                    (d.head || d.body)?.appendChild(cs);
                }

                const canvas = d.createElement("canvas");
                canvas.style.cssText = "position:absolute; inset:0; width:100%; height:100%; display:block;";
                cd.appendChild(canvas);

                const centerWrap = d.createElement("div");
                centerWrap.style.cssText = "position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; pointer-events:none; padding:24px; text-align:center;";
                centerWrap.innerHTML = `
                    <button id="curtain-open-btn" type="button" style="background:${pal.btnBg}; color:${pal.btnText}; border:2px solid rgba(255,244,205,0.68); padding:15px 34px; border-radius:999px; font-family:'Outfit','Poppins',sans-serif; font-size:clamp(16px,3.8vw,20px); font-weight:800; cursor:pointer; box-shadow:0 12px 32px ${pal.btnShadow}, 0 0 26px rgba(0,0,0,0.45); pointer-events:auto; animation:magicCurtainBtnPulse 2.1s infinite ease-in-out; letter-spacing:0.35px; max-width:90vw; line-height:1.25;">${escapeHtml(liveKit.btnLabel)}</button>
                `;
                cd.appendChild(centerWrap);

                const lightsWrap = d.createElement("div");
                lightsWrap.id = "curtain-lights-wrap";
                lightsWrap.style.cssText = "position:absolute; inset:0; display:none; align-items:center; justify-content:center; pointer-events:none; padding:24px; text-align:center; opacity:0; transition:opacity 0.45s ease;";
                lightsWrap.innerHTML = `
                    <button id="curtain-lights-btn" type="button" style="display:inline-flex; align-items:center; gap:13px; background:rgba(16, 8, 28, 0.80); backdrop-filter:blur(14px); -webkit-backdrop-filter:blur(14px); color:#fffbeb; border:1.5px solid rgba(253, 224, 71, 0.62); padding:13px 28px 13px 16px; border-radius:999px; font-family:'Outfit','Poppins',sans-serif; font-size:clamp(15px,3.8vw,19px); font-weight:700; cursor:pointer; pointer-events:auto; animation:magicLightsBtnGlow 2.4s infinite ease-in-out; letter-spacing:0.35px; max-width:90vw; line-height:1.2; transition:all 0.22s ease;">
                        <span style="width:36px; height:36px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; background:radial-gradient(circle at 38% 35%, #fffbeb 0%, #fde047 45%, #d97706 100%); font-size:18px; animation:magicBulbFlicker 2.4s infinite ease-in-out; flex-shrink:0;">💡</span>
                        <span style="text-shadow:0 0 14px rgba(253,224,71,0.45);">Turn on the Lights</span>
                    </button>
                `;
                cd.appendChild(lightsWrap);

                if (d.body) {
                    cd._prevOverflow = d.body.style.overflow;
                    d.body.style.overflow = "hidden";
                    d.body.appendChild(cd);
                } else {
                    d.documentElement.appendChild(cd);
                }

                const existingEnv = d.getElementById("magic-old-letter-envelope");
                if (existingEnv) {
                    existingEnv.style.opacity = "0";
                    existingEnv.style.visibility = "hidden";
                    existingEnv.style.pointerEvents = "none";
                }

                let audioCtx = null;
                let sfxMaster = null;
                const stopSfxCleanly = () => {
                    if (sfxMaster && audioCtx && audioCtx.state === 'running') {
                        try {
                            const now = audioCtx.currentTime;
                            sfxMaster.gain.cancelScheduledValues(now);
                            sfxMaster.gain.setValueAtTime(Math.max(0.0001, sfxMaster.gain.value), now);
                            sfxMaster.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
                        } catch (e) { }
                    }
                    setTimeout(() => {
                        if (audioCtx && audioCtx.state !== 'closed') {
                            try { audioCtx.close(); } catch (e) { }
                        }
                        audioCtx = null;
                        sfxMaster = null;
                    }, 180);
                };

                const CURTAIN_SEC = liveKit.curtainSpeed;
                const getShowSec = () => (liveKit.experienceMode === 'intro-only' ? 5.98 : 3.20);

                const ensureAudioCtx = () => {
                    if (!liveKit.soundEnabled) return null;
                    try {
                        const AudioCtx = (w && (w.AudioContext || w.webkitAudioContext)) || window.AudioContext || window.webkitAudioContext;
                        if (!AudioCtx) return null;
                        if (!audioCtx || audioCtx.state === 'closed') {
                            audioCtx = new AudioCtx();
                            const comp = audioCtx.createDynamicsCompressor();
                            sfxMaster = audioCtx.createGain();
                            sfxMaster.gain.value = 0.85;
                            comp.connect(sfxMaster);
                            sfxMaster.connect(audioCtx.destination);
                            audioCtx._comp = comp;
                        }
                        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => { });
                        return audioCtx;
                    } catch (e) { return null; }
                };

                let noiseBufCache = null;
                const playSfxCue = (mode) => {
                    const ctx = ensureAudioCtx();
                    if (!ctx || !ctx._comp) return;
                    try {
                        const comp = ctx._comp;
                        const getNoise = () => {
                            if (noiseBufCache) return noiseBufCache;
                            const len = Math.floor(ctx.sampleRate * 1.1);
                            noiseBufCache = ctx.createBuffer(1, len, ctx.sampleRate);
                            const ch = noiseBufCache.getChannelData(0);
                            for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
                            return noiseBufCache;
                        };
                        const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);
                        const baseT = ctx.currentTime + 0.01;
                        const chime = (off, midi, dur, gainVal, pan = 0, type = 'sine') => {
                            const t = baseT + off;
                            const osc = ctx.createOscillator(), over = ctx.createOscillator();
                            const g = ctx.createGain(), og = ctx.createGain();
                            const f = midiHz(midi);
                            osc.type = type; osc.frequency.value = f;
                            over.type = 'triangle'; over.frequency.value = f * 2;
                            og.gain.setValueAtTime(gainVal * 0.28, t);
                            og.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.45);
                            g.gain.setValueAtTime(0.0001, t);
                            g.gain.exponentialRampToValueAtTime(Math.max(0.001, gainVal), t + 0.012);
                            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
                            const panNode = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
                            osc.connect(g); over.connect(og); og.connect(g);
                            if (panNode) { panNode.pan.value = pan; g.connect(panNode); panNode.connect(comp); } else g.connect(comp);
                            osc.start(t); over.start(t); osc.stop(t + dur + 0.04); over.stop(t + dur + 0.04);
                        };
                        const subHit = (off, sHz, eHz, dur, gainVal) => {
                            const t = baseT + off;
                            const osc = ctx.createOscillator(), g = ctx.createGain();
                            osc.type = 'sine'; osc.frequency.setValueAtTime(sHz, t); osc.frequency.exponentialRampToValueAtTime(eHz, t + dur * 0.7);
                            g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gainVal, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
                            osc.connect(g); g.connect(comp); osc.start(t); osc.stop(t + dur + 0.04);
                        };
                        const noiseSweep = (off, dur, f0, f1, q, gainPeak, pan = 0) => {
                            const t = baseT + off;
                            const src = ctx.createBufferSource(); src.buffer = getNoise();
                            const flt = ctx.createBiquadFilter(); flt.type = 'bandpass'; flt.Q.value = q;
                            flt.frequency.setValueAtTime(f0, t); flt.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + dur);
                            const g = ctx.createGain();
                            g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.001, gainPeak), t + dur * 0.35);
                            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
                            const panNode = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
                            src.connect(flt); flt.connect(g);
                            if (panNode) { panNode.pan.value = pan; g.connect(panNode); panNode.connect(comp); } else g.connect(comp);
                            src.start(t, 0, Math.min(1.1, dur));
                        };

                        if (mode === 'curtain-open') {
                            noiseSweep(0.00, 0.78, 130, 960, 1.3, 0.16, -0.25);
                            noiseSweep(0.05, 0.72, 160, 1120, 1.3, 0.15, 0.25);
                            [84, 88, 91, 96].forEach((m, i) => chime(0.08 + i * 0.075, m, 0.55, 0.06, i % 2 === 0 ? -0.3 : 0.3));
                        } else if (mode === 'lights-intro') {
                            const SHOW_DUR = 5.98;
                            noiseSweep(0.05, 0.52, 1400, 4600, 1.5, 0.09, 0);
                            [67, 71, 74, 79, 83, 88].forEach((m, i) => chime(0.08 + i * 0.06, m, 0.80, 0.08, (i - 2.5) * 0.14, i < 2 ? 'triangle' : 'sine'));
                            const w1T = 0.38 * SHOW_DUR;
                            subHit(w1T, 155, 46, 0.26, 0.30);
                            noiseSweep(w1T, 0.18, 900, 3400, 1.6, 0.11, -0.15);
                            chime(w1T, 72, 0.55, 0.12, -0.2);
                            chime(w1T + 0.04, 79, 0.65, 0.13, 0.2);
                            const w2T = 0.47 * SHOW_DUR;
                            subHit(w2T, 180, 52, 0.24, 0.28);
                            noiseSweep(w2T, 0.20, 1200, 4200, 1.5, 0.12, 0.15);
                            chime(w2T, 76, 0.55, 0.13, -0.25);
                            chime(w2T + 0.04, 83, 0.65, 0.13, 0.25);
                            const heroT = 0.56 * SHOW_DUR;
                            subHit(heroT, 140, 38, 0.36, 0.38);
                            noiseSweep(heroT, 0.55, 1600, 5200, 1.2, 0.16, 0);
                            [72, 76, 79, 83, 84, 88].forEach((m, i) => chime(heroT + i * 0.042, m, 0.95 - i * 0.06, 0.11, i % 2 === 0 ? -0.35 : 0.35, i < 2 ? 'triangle' : 'sine'));
                            noiseSweep(heroT + 0.08, 0.24, 2200, 6200, 0.9, 0.12, -0.35);
                            noiseSweep(heroT + 0.22, 0.28, 1900, 5800, 0.9, 0.10, 0.35);
                        } else if (mode === 'lights-decor') {
                            noiseSweep(0.02, 0.48, 1200, 4200, 1.4, 0.10, 0);
                            [72, 76, 79, 84].forEach((m, i) => chime(0.10 + i * 0.075, m, 0.72, 0.09, (i - 1.5) * 0.22));
                            subHit(1.05, 140, 42, 0.32, 0.28);
                            [72, 79, 84, 88].forEach((m, i) => chime(1.08 + i * 0.05, m, 0.85, 0.10, (i - 1.5) * 0.25));
                        }
                    } catch (e) { }
                };

                let state = 'closed';
                cd._state = state;
                let playStartMs = 0;
                let lightsStartMs = 0;
                let idleStartMs = performance.now();
                let rafId = 0;
                let finishedDispatched = false;
                let welcomeTriggered = false;
                let balloonCarryStartMs = 0;
                let welcomeDoneCleanup = null;

                cd._updateClosedConfig = (newKit) => {
                    const prevWelcomeActive = liveKit?.opts?.welcomeActive;
                    const prevWelcomeData = liveKit?.opts?.welcomeData;
                    liveKit = newKit;
                    if (liveKit.opts && liveKit.opts.welcomeActive === undefined && prevWelcomeActive !== undefined) {
                        liveKit.opts.welcomeActive = prevWelcomeActive;
                    }
                    if (liveKit.opts && liveKit.opts.welcomeData === undefined && prevWelcomeData !== undefined) {
                        liveKit.opts.welcomeData = prevWelcomeData;
                    }
                    pal = newKit.pal;
                    theme = newKit.theme;
                    isIntroOnly = newKit.experienceMode === 'intro-only';
                    isCurtainOnly = newKit.experienceMode === 'curtain-only';
                    if (cd._state === 'closed') {
                        cd.style.background = isCurtainOnly ? "transparent" : "#020108";
                    }
                    const b = centerWrap.querySelector("#curtain-open-btn");
                    if (b) {
                        b.textContent = newKit.btnLabel;
                        b.style.background = pal.btnBg;
                        b.style.color = pal.btnText;
                        b.style.boxShadow = `0 12px 32px ${pal.btnShadow}, 0 0 26px rgba(0,0,0,0.45)`;
                    }
                    if (newKit.experienceMode === 'side-decor') applyDecorSafePadding(d, newKit);
                    else {
                        d.getElementById('magic-curtain-decor-skin')?.remove();
                        d.body?.classList?.remove('magic-curtain-decor-active');
                    }
                };

                const enterAwaitingLights = () => {
                    if (state === 'awaiting-lights' || state === 'lights-on' || state === 'done') return;
                    state = 'awaiting-lights';
                    cd._state = state;
                    cd.style.zIndex = "2147483647";
                    cd.style.background = "#03010a";
                    cd.style.pointerEvents = "auto";
                    lightsWrap.style.display = "flex";
                    requestAnimationFrame(() => { lightsWrap.style.opacity = "1"; });
                };

                const launchWelcomeInDarkRoom = () => {
                    if (welcomeTriggered) return;
                    welcomeTriggered = true;
                    const wData = liveKit.opts.welcomeData || {};
                    cd._inCurtainWelcome = true;
                    const cleanupListeners = () => {
                        if (welcomeDoneCleanup) { welcomeDoneCleanup(); welcomeDoneCleanup = null; }
                    };
                    const onWFinish = () => {
                        cleanupListeners();
                        cd._inCurtainWelcome = false;
                        if (state === 'done') return;
                        enterAwaitingLights();
                    };
                    window.addEventListener('welcomeTypingFinished', onWFinish);
                    if (w && w !== window) w.addEventListener('welcomeTypingFinished', onWFinish);
                    if (d && typeof d.addEventListener === 'function') d.addEventListener('welcomeTypingFinished', onWFinish);
                    welcomeDoneCleanup = () => {
                        window.removeEventListener('welcomeTypingFinished', onWFinish);
                        if (w && w !== window) w.removeEventListener('welcomeTypingFinished', onWFinish);
                        if (d && typeof d.removeEventListener === 'function') d.removeEventListener('welcomeTypingFinished', onWFinish);
                    };

                    try {
                        featureMap.welcomeTyping.enable(
                            d, w, userName,
                            wData.text || "", wData.images || [], wData.emoji || "", wData.audio || "", wData.mediaUrl || "",
                            { inCurtainStage: true }
                        );
                        // Ensure welcome overlay exists; otherwise proceed straight to Turn on the Lights
                        if (!d.getElementById('magic-welcome-typing-root')) {
                            onWFinish();
                        }
                    } catch (e) {
                        onWFinish();
                    }
                };

                const renderStage = (nowMs) => {
                    if (state === 'done') return;
                    const rect = cd.getBoundingClientRect();
                    const clientW = (d.documentElement && d.documentElement.clientWidth) ? d.documentElement.clientWidth : (rect.width || 375);
                    const cssW = Math.max(240, Math.min(rect.width || clientW, clientW));
                    const cssH = Math.max(320, rect.height || (w && w.innerHeight) || 667);
                    const { vw, vh, isLandscape, isSquare, targetPxW, targetPxH } = liveKit.computeViewportMetrics(cssW, cssH, 2);
                    if (canvas.width !== targetPxW || canvas.height !== targetPxH) {
                        canvas.width = targetPxW;
                        canvas.height = targetPxH;
                    }
                    const cx = vw * 0.5, cy = vh * 0.5;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return;
                    ctx.setTransform(targetPxW / vw, 0, 0, targetPxH / vh, 0, 0);
                    ctx.clearRect(0, 0, vw, vh);

                    const idleSec = (nowMs - idleStartMs) / 1000;

                    if (state === 'closed') {
                        ctx.fillStyle = '#020108';
                        ctx.fillRect(0, 0, vw, vh);
                        liveKit.drawRealisticCurtains(ctx, vw, vh, 0, idleSec);
                        rafId = (w && w.requestAnimationFrame ? w.requestAnimationFrame : requestAnimationFrame)(renderStage);
                        return;
                    }

                    if (state === 'opening') {
                        const elapsedOpen = Math.max(0, (nowMs - playStartMs) / 1000);
                        const curtainOpenP = liveKit.clamp01(elapsedOpen / CURTAIN_SEC);
                        if (!isCurtainOnly) {
                            ctx.fillStyle = '#020108';
                            ctx.fillRect(0, 0, vw, vh);
                        }
                        liveKit.drawRealisticCurtains(ctx, vw, vh, curtainOpenP, elapsedOpen);

                        if (!isCurtainOnly && liveKit.opts.welcomeActive && !welcomeTriggered && curtainOpenP >= 0.42 && !(w && w.welcomeFinished)) {
                            launchWelcomeInDarkRoom();
                        }

                        if (curtainOpenP >= 1) {
                            if (isCurtainOnly) {
                                finishShow();
                                return;
                            }
                            if (liveKit.opts.welcomeActive && d.getElementById('magic-welcome-typing-root')) {
                                state = 'waiting-welcome';
                                cd._state = state;
                                cd.style.zIndex = "2147483645";
                                cd.style.pointerEvents = "none";
                            } else {
                                enterAwaitingLights();
                            }
                        }
                        rafId = (w && w.requestAnimationFrame ? w.requestAnimationFrame : requestAnimationFrame)(renderStage);
                        return;
                    }

                    if (state === 'waiting-welcome' || state === 'awaiting-lights') {
                        const ambientSec = (nowMs - idleStartMs) / 1000;
                        // Opaque dark theater hall — zero website content leaks through; ONLY dim unlit decor is subtly visible
                        ctx.fillStyle = '#03010a';
                        ctx.fillRect(0, 0, vw, vh);
                        const maxR = Math.hypot(cx, cy) * 0.98;
                        const hallAmbience = ctx.createRadialGradient(cx, cy * 0.86, Math.min(vw, vh) * 0.06, cx, cy, maxR);
                        hallAmbience.addColorStop(0, 'rgba(34, 18, 56, 0.42)');
                        hallAmbience.addColorStop(0.50, 'rgba(14, 7, 26, 0.36)');
                        hallAmbience.addColorStop(1, 'rgba(3, 1, 10, 0.0)');
                        ctx.fillStyle = hallAmbience;
                        ctx.fillRect(0, 0, vw, vh);

                        // Dim unlit decor silhouettes along the 4 edges waiting to be lighted up
                        ctx.save();
                        ctx.globalAlpha = 0.30;
                        liveKit.drawSideStageSconces(ctx, vw, vh, 0.08, ambientSec * 0.10, true);
                        liveKit.drawShowCanopyHeader(ctx, vw, vh, ambientSec * 0.10, {
                            sideP: 1, topBotP: 1, bulbLitFrac: 0, cornerP: 1, isPersistent: true,
                            skipBottom: !liveKit.decorBottomFixed
                        });
                        ctx.restore();

                        const switchAura = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.min(vw, vh) * 0.38);
                        switchAura.addColorStop(0, 'rgba(255, 204, 102, 0.14)');
                        switchAura.addColorStop(0.55, 'rgba(255, 165, 60, 0.04)');
                        switchAura.addColorStop(1, 'rgba(0, 0, 0, 0)');
                        ctx.fillStyle = switchAura;
                        ctx.fillRect(0, 0, vw, vh);

                        for (let m = 0; m < 22; m++) {
                            const mx = vw * (0.08 + ((m * 0.31) % 0.84));
                            const my = vh * (0.12 + ((m * 0.23 - ambientSec * 0.04 + 10) % 0.76));
                            const tw = 0.28 + 0.55 * Math.sin(ambientSec * 2.2 + m * 1.7);
                            ctx.fillStyle = `rgba(255, 232, 165, ${(0.32 * tw).toFixed(2)})`;
                            ctx.beginPath(); ctx.arc(mx, my, 1.5 + (m % 2), 0, Math.PI * 2); ctx.fill();
                        }
                        rafId = (w && w.requestAnimationFrame ? w.requestAnimationFrame : requestAnimationFrame)(renderStage);
                        return;
                    }

                    // state === 'lights-on'
                    const SHOW_SEC = getShowSec();
                    const elapsedLights = Math.max(0, (nowMs - lightsStartMs) / 1000);
                    const pShow = liveKit.clamp01(elapsedLights / SHOW_SEC);

                    if (!isIntroOnly) {
                        // CURTAINS + SIDE DECOR sequence after clicking "Turn on the Lights":
                        // 1. Decor brightens cleanly FIRST on 100% opaque dark stage while bulbs/website wait (pShow 0.00 -> 0.38)
                        // 2. Bulbs chase & Wing Sconces glow ON (pShow 0.36 -> 0.74)
                        // 3. Dark veil sweeps open to reveal website content ONLY after lights glow (pShow 0.52 -> 0.94)
                        const decorAppearP = 0.30 + 0.70 * liveKit.easeOutCubic(liveKit.clamp01(pShow / 0.28));
                        const sideP = 1;
                        const topBotP = 1;
                        const cornerP = 1;

                        const bulbLitFrac = liveKit.clamp01((pShow - 0.32) / 0.38);
                        const wingLightP = liveKit.easeOutCubic(liveKit.clamp01((pShow - 0.34) / 0.36));
                        const roomRevealP = liveKit.easeInOutCubic(liveKit.clamp01((pShow - 0.52) / 0.42));

                        const centerVeil = Math.max(0, (1 - roomRevealP) * 1.0);
                        const edgeVeil = Math.max(0, (1 - Math.pow(roomRevealP, 0.72)) * 1.0);
                        if (edgeVeil > 0.005) {
                            ctx.save();
                            const maxR = Math.hypot(cx, cy) * (0.65 + roomRevealP * 0.75);
                            const rg = ctx.createRadialGradient(cx, cy, Math.max(10, vw * 0.08 * roomRevealP), cx, cy, maxR);
                            rg.addColorStop(0, `rgba(10, 5, 20, ${centerVeil.toFixed(3)})`);
                            rg.addColorStop(0.55, `rgba(5, 2, 12, ${((centerVeil + edgeVeil) * 0.5).toFixed(3)})`);
                            rg.addColorStop(1, `rgba(2, 1, 6, ${edgeVeil.toFixed(3)})`);
                            ctx.fillStyle = rg;
                            ctx.fillRect(0, 0, vw, vh);
                            ctx.restore();
                        }

                        if (wingLightP > 0.01 && roomRevealP < 0.98) {
                            ctx.save();
                            const glowDim = wingLightP * (1 - roomRevealP * 0.85);
                            [
                                [vw * 0.07, vh * 0.48, Math.max(vw, vh) * 0.42],
                                [vw * 0.93, vh * 0.48, Math.max(vw, vh) * 0.42],
                                [cx, cy * 0.95, Math.max(vw, vh) * 0.52]
                            ].forEach(([lx, ly, lr], li) => {
                                const lg = ctx.createRadialGradient(lx, ly, 8, lx, ly, lr);
                                lg.addColorStop(0, `rgba(255, 206, 120, ${(0.28 * glowDim).toFixed(3)})`);
                                lg.addColorStop(0.48, liveKit.hexToRgba(li < 2 ? theme.accent : theme.primary, 0.14 * glowDim));
                                lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
                                ctx.fillStyle = lg;
                                ctx.fillRect(0, 0, vw, vh);
                            });
                            if (pShow > 0.02 && pShow < 0.92) {
                                const moteA = Math.sin(liveKit.clamp01(pShow / 0.92) * Math.PI) * 0.55;
                                for (let m = 0; m < 18; m++) {
                                    const mx = vw * (0.10 + ((m * 0.31) % 0.80));
                                    const my = vh * (0.15 + ((m * 0.23 - pShow * 0.18 + 1) % 0.72));
                                    const tw = 0.4 + 0.6 * Math.sin(pShow * 20 + m * 1.7);
                                    ctx.fillStyle = `rgba(255, 232, 165, ${(moteA * tw).toFixed(2)})`;
                                    ctx.beginPath(); ctx.arc(mx, my, 2 + (m % 3), 0, Math.PI * 2); ctx.fill();
                                }
                            }
                            ctx.restore();
                        }

                        // Show spotlights turn ON with stage lighting and fade cleanly OUT before intro finishes
                        const spotIn = liveKit.easeOutCubic(liveKit.clamp01((pShow - 0.34) / 0.18));
                        const spotOut = liveKit.clamp01(1 - Math.max(0, pShow - 0.74) / 0.20);
                        const spotAlpha = spotIn * spotOut * 0.80;
                        if (spotAlpha > 0.01) {
                            const spotSweepP = 0.28 + liveKit.clamp01((pShow - 0.34) / 0.60) * 0.72;
                            liveKit.drawStageSpotlights(ctx, vw, vh, spotSweepP, spotAlpha);
                        }

                        if (decorAppearP > 0.01) {
                            ctx.save();
                            ctx.globalAlpha = liveKit.easeOutCubic(decorAppearP);
                            liveKit.drawSideStageSconces(ctx, vw, vh, 0.15 + 0.85 * wingLightP, pShow * 0.35, true);
                            liveKit.drawWingPartyBouquet(ctx, -1, vw, vh, liveKit.clamp01((pShow - 0.12) / 0.28), true);
                            liveKit.drawWingPartyBouquet(ctx, 1, vw, vh, liveKit.clamp01((pShow - 0.12) / 0.28), true);
                            liveKit.drawShowCanopyHeader(ctx, vw, vh, pShow * 0.35, {
                                sideP, topBotP, bulbLitFrac, cornerP, isPersistent: true,
                                skipBottom: !liveKit.decorBottomFixed
                            });
                            ctx.restore();
                        }

                        // Intro fireworks burst during opening only (fade out completely before persistent handoff)
                        if (pShow > 0.12 && pShow < 0.95 && liveKit.fxFireworks !== 'off') {
                            const fwFade = Math.sin(liveKit.clamp01((pShow - 0.12) / 0.83) * Math.PI);
                            const fwAlpha = (liveKit.fxFireworks === 'grand' ? 0.62 : 0.38) * fwFade;
                            const shells = liveKit.fxFireworks === 'grand' ? 3 : 2;
                            liveKit.drawFireworksOverlay(ctx, vw, vh, (pShow - 0.12) * 3.2, fwAlpha, shells);
                        }

                        if (pShow >= 1) {
                            finishShow();
                            return;
                        }
                        rafId = (w && w.requestAnimationFrame ? w.requestAnimationFrame : requestAnimationFrame)(renderStage);
                        return;
                    }

                    // INTRO-ONLY full Celebration Show canvas
                    const curtainOpenP = 1;

                    ctx.fillStyle = theme.isDark ? '#0B061D' : '#FFF7F0';
                    ctx.fillRect(0, 0, vw, vh);

                    const wingLightP = kit.easeOutCubic(kit.clamp01((pShow - 0.02) / 0.22));
                    const roomLightP = kit.easeInOutCubic(kit.clamp01((pShow - 0.22) / 0.34));
                    if (roomLightP < 0.995) {
                        ctx.save();
                        ctx.fillStyle = `rgba(2, 1, 8, ${((1 - roomLightP) * 0.98).toFixed(3)})`;
                        ctx.fillRect(0, 0, vw, vh);
                        if (wingLightP > 0.02) {
                            const glowDim = wingLightP * (1 - roomLightP * 0.55);
                            [
                                [vw * 0.08, vh * 0.48, Math.max(vw, vh) * 0.40],
                                [vw * 0.92, vh * 0.48, Math.max(vw, vh) * 0.40],
                                [cx, vh * 0.93, vw * 0.52]
                            ].forEach(([lx, ly, lr], li) => {
                                const lg = ctx.createRadialGradient(lx, ly, 8, lx, ly, lr);
                                lg.addColorStop(0, `rgba(255, 200, 110, ${(0.26 * glowDim).toFixed(3)})`);
                                lg.addColorStop(0.50, kit.hexToRgba(li < 2 ? theme.accent : theme.primary, 0.13 * glowDim));
                                lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
                                ctx.fillStyle = lg; ctx.fillRect(0, 0, vw, vh);
                            });
                        }
                        if (pShow > 0.02 && pShow < 0.72) {
                            const moteA = Math.sin(kit.clamp01((pShow - 0.02) / 0.70) * Math.PI) * 0.52;
                            for (let m = 0; m < 16; m++) {
                                const mx = vw * (0.12 + ((m * 0.31) % 0.76));
                                const my = vh * (0.18 + ((m * 0.23 - pShow * 0.14 + 1) % 0.68));
                                const tw = 0.4 + 0.6 * Math.sin(pShow * 24 + m * 1.7);
                                ctx.fillStyle = `rgba(255, 232, 165, ${(moteA * tw).toFixed(2)})`;
                                ctx.beginPath(); ctx.arc(mx, my, 2 + (m % 3), 0, Math.PI * 2); ctx.fill();
                            }
                        }
                        ctx.restore();
                    }

                    const framePad = isLandscape ? 54 : 44;
                    const frameP = kit.easeOutExpo(kit.clamp01((pShow - 0.18) / 0.20));
                    if (frameP > 0.01) {
                        ctx.save();
                        ctx.globalAlpha *= frameP;
                        const stageVignette = ctx.createRadialGradient(cx, cy, Math.min(vw, vh) * 0.20, cx, cy, Math.max(vw, vh) * 0.74);
                        if (theme.isDark) {
                            stageVignette.addColorStop(0, kit.hexToRgba(theme.primary, 0.22 * roomLightP));
                            stageVignette.addColorStop(0.55, 'rgba(10, 5, 24, 0.16)');
                            stageVignette.addColorStop(1, 'rgba(3, 1, 10, 0.62)');
                        } else {
                            stageVignette.addColorStop(0, `rgba(255, 255, 255, ${(0.88 * roomLightP).toFixed(2)})`);
                            stageVignette.addColorStop(0.56, `rgba(255, 242, 228, ${(0.36 * roomLightP).toFixed(2)})`);
                            stageVignette.addColorStop(1, kit.hexToRgba(theme.primary, 0.22 * roomLightP));
                        }
                        ctx.fillStyle = stageVignette; ctx.fillRect(0, 0, vw, vh);

                        [[0.18, 0.24, 24], [0.82, 0.28, 28], [0.22, 0.78, 22], [0.78, 0.74, 26], [0.14, 0.42, 16], [0.86, 0.44, 18]].forEach(([xf, yf, br], bIdx) => {
                            const pulse = 0.4 + 0.45 * Math.sin(pShow * 8 + bIdx * 1.4);
                            const bx = vw * xf, by = vh * yf - pShow * 22;
                            const bg = ctx.createRadialGradient(bx, by, 2, bx, by, br);
                            bg.addColorStop(0, kit.hexToRgba(theme.accent, (theme.isDark ? 0.30 : 0.24) * pulse));
                            bg.addColorStop(1, kit.hexToRgba(theme.accent, 0));
                            ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
                        });

                        kit.drawRoundedRectPath(ctx, framePad, framePad, vw - framePad * 2, vh - framePad * 2, 26);
                        ctx.strokeStyle = kit.hexToRgba(theme.accent, 0.48); ctx.lineWidth = 2.2; ctx.stroke();

                        const br = framePad + 16, bLen = 28;
                        ctx.strokeStyle = theme.isDark ? '#FFE08A' : theme.primary; ctx.lineWidth = 3.2;
                        ctx.beginPath();
                        ctx.moveTo(br, br + bLen); ctx.lineTo(br, br); ctx.lineTo(br + bLen, br);
                        ctx.moveTo(vw - br - bLen, br); ctx.lineTo(vw - br, br); ctx.lineTo(vw - br, br + bLen);
                        ctx.moveTo(br, vh - br - bLen); ctx.lineTo(br, vh - br); ctx.lineTo(br + bLen, vh - br);
                        ctx.moveTo(vw - br - bLen, vh - br); ctx.lineTo(vw - br, vh - br); ctx.lineTo(vw - br, vh - br - bLen);
                        ctx.stroke(); ctx.restore();
                    }

                    kit.drawStageSpotlights(ctx, vw, vh, kit.clamp01((pShow - 0.19) / 0.66), 1);

                    const sideLightsP = kit.clamp01((pShow - 0.02) / 0.22);
                    const sideP = pShow <= 0.02 ? 0 : kit.easeOutBack(kit.clamp01((pShow - 0.02) / 0.17));
                    const topBotP = pShow <= 0.16 ? 0 : kit.easeOutBack(kit.clamp01((pShow - 0.16) / 0.18));
                    const bulbLitFrac = kit.clamp01((pShow - 0.14) / 0.26);
                    const cornerP = kit.easeOutCubic(kit.clamp01((pShow - 0.20) / 0.18));

                    kit.drawSideStageSconces(ctx, vw, vh, sideLightsP, pShow, false);
                    kit.drawWingPartyBouquet(ctx, -1, vw, vh, pShow, false);
                    kit.drawWingPartyBouquet(ctx, 1, vw, vh, pShow, false);
                    kit.drawShowCanopyHeader(ctx, vw, vh, pShow, { sideP, topBotP, bulbLitFrac, cornerP, isPersistent: false });

                    const craneScale = kit.lerp(0.97, 1.02, kit.easeOutCubic(pShow));
                    ctx.save(); ctx.translate(cx, cy); ctx.scale(craneScale, craneScale); ctx.translate(-cx, -cy);

                    const crownY = cy - vh * (isLandscape ? 0.355 : (isSquare ? 0.345 : 0.315));
                    const badgeY = cy - vh * (isLandscape ? 0.285 : (isSquare ? 0.275 : 0.258));
                    const word1Y = cy - vh * (isLandscape ? 0.180 : (isSquare ? 0.172 : 0.165));
                    const word2Y = cy - vh * (isLandscape ? 0.055 : (isSquare ? 0.055 : 0.062));
                    const nameY = cy + vh * (isLandscape ? 0.115 : (isSquare ? 0.105 : 0.092));
                    const divY = cy + vh * (isLandscape ? 0.242 : (isSquare ? 0.228 : 0.208));
                    const footY = cy + vh * (isLandscape ? 0.312 : (isSquare ? 0.295 : 0.270));

                    const pillAlpha = kit.easeOutCubic(kit.clamp01((pShow - 0.32) / 0.12));
                    const crownScale = (isLandscape ? 0.96 : 0.88) * kit.easeOutBack(kit.clamp01((pShow - 0.30) / 0.14));
                    kit.drawRoyalPartyCrown(ctx, cx, crownY, crownScale, pillAlpha);
                    kit.drawSwallowtailBanner(ctx, kit.showBannerText, cx, badgeY, isLandscape ? 20 : 21, pillAlpha, true);

                    const b1Raw = kit.clamp01((pShow - 0.38) / 0.11);
                    const b1Alpha = kit.easeOutCubic(kit.clamp01((pShow - 0.38) / 0.07));
                    if (b1Alpha > 0.01) {
                        const b1Scale = kit.lerp(1.48, 1.0, kit.easeOutBack(b1Raw));
                        ctx.save(); ctx.translate(cx, word1Y); ctx.scale(b1Scale, b1Scale); ctx.globalAlpha *= b1Alpha;
                        const w1Size = isLandscape ? 82 : (isSquare ? 74 : 96);
                        ctx.font = `italic 700 ${w1Size}px 'Playfair Display', Georgia, serif`;
                        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                        ctx.fillStyle = theme.isDark ? 'rgba(8, 2, 20, 0.58)' : 'rgba(110, 24, 34, 0.18)';
                        ctx.fillText(kit.word1, 3, 5);
                        const g1 = ctx.createLinearGradient(0, -w1Size * 0.5, 0, w1Size * 0.5);
                        if (theme.isDark) { g1.addColorStop(0, '#FFF8E8'); g1.addColorStop(1, '#FFD166'); }
                        else { g1.addColorStop(0, '#6B1222'); g1.addColorStop(1, theme.primary); }
                        ctx.fillStyle = g1; ctx.fillText(kit.word1, 0, 0);
                        const w1Half = ctx.measureText(kit.word1).width / 2 + 34;
                        [-1, 1].forEach(dir => kit.drawSparkleStar(ctx, dir * w1Half, -2, 11, theme.accent));
                        ctx.restore();
                    }

                    const b2Raw = kit.clamp01((pShow - 0.47) / 0.12);
                    if (b2Raw > 0.01) {
                        const wipeW = kit.lerp(0, vw, kit.easeOutCubic(b2Raw));
                        const b2Pop = kit.lerp(1.14, 1.0, kit.easeOutBack(kit.clamp01(b2Raw * 1.2)));
                        ctx.save(); ctx.beginPath(); ctx.rect(cx - wipeW / 2, word2Y - 140, wipeW, 280); ctx.clip();
                        ctx.translate(cx, word2Y); ctx.scale(b2Pop, b2Pop);
                        let curW2 = isLandscape ? 136 : (isSquare ? 120 : 158);
                        ctx.font = `700 ${curW2}px 'Dancing Script', cursive`;
                        while (ctx.measureText(kit.word2).width > vw * 0.72 && curW2 > 54) {
                            curW2 -= 4; ctx.font = `700 ${curW2}px 'Dancing Script', cursive`;
                        }
                        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                        ctx.shadowColor = theme.isDark ? 'rgba(0, 0, 0, 0.55)' : 'rgba(130, 28, 42, 0.24)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
                        const g2 = ctx.createLinearGradient(0, -curW2 * 0.5, 0, curW2 * 0.5);
                        if (theme.isDark) { g2.addColorStop(0, '#FFF6D8'); g2.addColorStop(0.55, '#FFD166'); g2.addColorStop(1, theme.primary); }
                        else { g2.addColorStop(0, theme.primary); g2.addColorStop(0.55, '#D93848'); g2.addColorStop(1, '#E07A22'); }
                        ctx.fillStyle = g2; ctx.fillText(kit.word2, 0, 0); ctx.restore();
                    }

                    const b3Raw = kit.clamp01((pShow - 0.56) / 0.11);
                    if (b3Raw > 0.01) {
                        const bloomProg = kit.clamp01((pShow - 0.56) / 0.18);
                        const bloomR = Math.max(40, kit.easeOutExpo(bloomProg) * (isLandscape ? 390 : 320));
                        const bloom = ctx.createRadialGradient(cx, nameY, 20, cx, nameY, bloomR);
                        bloom.addColorStop(0, kit.hexToRgba(theme.accent, theme.isDark ? 0.36 : 0.38));
                        bloom.addColorStop(0.55, kit.hexToRgba(theme.primary, theme.isDark ? 0.14 : 0.12));
                        bloom.addColorStop(1, kit.hexToRgba(theme.primary, 0));
                        ctx.fillStyle = bloom; ctx.beginPath(); ctx.arc(cx, nameY, bloomR, 0, Math.PI * 2); ctx.fill();

                        const flareAlpha = kit.easeOutCubic(kit.clamp01((pShow - 0.56) / 0.14)) * (theme.isDark ? 0.18 : 0.14);
                        ctx.save(); ctx.translate(cx, nameY); ctx.rotate(pShow * 0.65); ctx.globalAlpha *= flareAlpha;
                        for (let r = 0; r < 14; r++) {
                            ctx.save(); ctx.rotate((r / 14) * Math.PI * 2);
                            const rg = ctx.createLinearGradient(0, 0, 0, -290);
                            rg.addColorStop(0, theme.accent); rg.addColorStop(1, kit.hexToRgba(theme.accent, 0));
                            ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.lineTo(44, -290); ctx.lineTo(-44, -290); ctx.closePath(); ctx.fill();
                            ctx.restore();
                        }
                        ctx.restore();

                        const b3Scale = kit.lerp(1.48, 1.0, kit.easeOutBack(b3Raw));
                        const b3Alpha = kit.easeOutCubic(kit.clamp01(b3Raw / 0.35));
                        const maxNameW = isLandscape ? vw * 0.56 : (isSquare ? vw * 0.60 : vw * 0.72);
                        let fontSize = isLandscape ? 146 : (isSquare ? 128 : 158);
                        ctx.font = `900 ${fontSize}px 'Outfit', 'Inter', sans-serif`;
                        while (ctx.measureText(kit.heroNameText).width > maxNameW && fontSize > 52) {
                            fontSize -= 4; ctx.font = `900 ${fontSize}px 'Outfit', 'Inter', sans-serif`;
                        }
                        const halfNameMeasured = Math.min(maxNameW / 2, ctx.measureText(kit.heroNameText).width / 2);

                        ctx.save(); ctx.translate(cx, nameY); ctx.scale(b3Scale, b3Scale); ctx.globalAlpha *= b3Alpha;
                        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                        ctx.fillStyle = theme.isDark ? 'rgba(12, 4, 28, 0.86)' : 'rgba(115, 22, 34, 0.25)';
                        for (let dd = 1; dd <= 6; dd++) ctx.fillText(kit.heroNameText, dd * 1.1, dd * 1.7);
                        ctx.strokeStyle = theme.isDark ? 'rgba(255, 240, 200, 0.32)' : 'rgba(255, 255, 255, 0.96)';
                        ctx.lineWidth = theme.isDark ? 3.5 : 8; ctx.lineJoin = 'round';
                        ctx.strokeText(kit.heroNameText, 0, 0);
                        const shineBand = kit.clamp01((pShow - 0.62) / 0.22);
                        const nameGrad = ctx.createLinearGradient(0, -fontSize * 0.52, 0, fontSize * 0.52);
                        if (theme.isDark) {
                            nameGrad.addColorStop(0, '#FFFFFF');
                            nameGrad.addColorStop(kit.clamp01(0.35 + shineBand * 0.25), '#FFE28A');
                            nameGrad.addColorStop(1, theme.primary);
                        } else {
                            nameGrad.addColorStop(0, '#4A0B18');
                            nameGrad.addColorStop(kit.clamp01(0.45 + shineBand * 0.18), '#B51F35');
                            nameGrad.addColorStop(1, '#E05636');
                        }
                        ctx.fillStyle = nameGrad; ctx.shadowColor = kit.hexToRgba(theme.primary, theme.isDark ? 0.42 : 0.22); ctx.shadowBlur = 22;
                        ctx.fillText(kit.heroNameText, 0, 0); ctx.restore();

                        const starCols = theme.isDark ? ['#FFE699', theme.accent, '#FFFFFF'] : [theme.primary, '#D97706', '#BE123C'];
                        [[-(halfNameMeasured + 38), -fontSize * 0.26], [halfNameMeasured + 38, -fontSize * 0.26], [-(halfNameMeasured + 24), fontSize * 0.28], [halfNameMeasured + 24, fontSize * 0.28]].forEach(([ox, oy], sIdx) => {
                            ctx.save(); ctx.globalAlpha *= b3Alpha * (0.45 + 0.55 * Math.sin(pShow * 16 + sIdx * 1.8));
                            kit.drawSparkleStar(ctx, cx + ox, nameY + oy, 11, starCols[sIdx % starCols.length]);
                            ctx.restore();
                        });

                        const cannonP = kit.clamp01((pShow - 0.55) / 0.42);
                        if (cannonP > 0 && kit.fxFireworks !== 'off') {
                            const cCols = theme.isDark ? [theme.primary, theme.accent, theme.secondary, '#FF4D94', '#4CC9F0', '#FFD166'] : [theme.primary, '#C9184A', '#7B2CBF', '#0284C7', '#D97706', '#047857'];
                            [-1, 1].forEach((side, sideIdx) => {
                                const originX = side < 0 ? vw * 0.08 : vw * 0.92, originY = vh * 0.94;
                                for (let c = 0; c < 18; c++) {
                                    const cp = kit.clamp01((cannonP - (c % 5) * 0.04) / 0.86);
                                    if (cp <= 0) continue;
                                    const spreadAng = (-Math.PI * 0.5) - side * (0.22 + (c / 18) * 0.65);
                                    const speed = (vh * 0.68) + (c % 4) * (vh * 0.14);
                                    const px = originX + Math.cos(spreadAng) * speed * kit.easeOutCubic(cp);
                                    const py = originY + Math.sin(spreadAng) * speed * kit.easeOutCubic(cp) + cp * cp * (vh * 0.36);
                                    ctx.save(); ctx.globalAlpha = (1 - cp * 0.72) * 0.92; ctx.fillStyle = cCols[(c + sideIdx * 3) % cCols.length];
                                    ctx.translate(px, py); ctx.rotate(cp * 8 + c * 1.1); ctx.fillRect(-9, -4.5, 18, 9); ctx.restore();
                                }
                            });
                        }
                    }

                    const divP = kit.easeOutExpo(kit.clamp01((pShow - 0.62) / 0.14));
                    if (divP > 0.02) {
                        const lineW = (isLandscape ? 420 : 340) * divP;
                        ctx.save();
                        const divGrad = ctx.createLinearGradient(cx - lineW / 2, 0, cx + lineW / 2, 0);
                        divGrad.addColorStop(0, kit.hexToRgba(theme.accent, 0)); divGrad.addColorStop(0.5, theme.accent); divGrad.addColorStop(1, kit.hexToRgba(theme.accent, 0));
                        ctx.strokeStyle = divGrad; ctx.lineWidth = 2.6;
                        ctx.beginPath(); ctx.moveTo(cx - lineW / 2, divY); ctx.lineTo(cx + lineW / 2, divY); ctx.stroke();
                        kit.drawSparkleStar(ctx, cx, divY, 9 * divP, theme.accent); ctx.restore();
                    }
                    const footAlpha = kit.easeOutCubic(kit.clamp01((pShow - 0.67) / 0.13));
                    kit.drawSwallowtailBanner(ctx, kit.heroSubText, cx, footY, isLandscape ? 21 : 22, footAlpha, false);
                    ctx.restore();

                    if (pShow > 0.53) {
                        const fwShells = kit.fxFireworks === 'subtle' ? 2 : 5;
                        kit.drawFireworksOverlay(ctx, vw, vh, pShow * 4.2, kit.clamp01((pShow - 0.53) / 0.16), fwShells);
                    }
                    if (pShow >= 1) {
                        finishShow();
                        return;
                    }
                    rafId = (w && w.requestAnimationFrame ? w.requestAnimationFrame : requestAnimationFrame)(renderStage);
                };

                let opened = false;
                let autoTimer = 0;
                const finishShow = () => {
                    if (finishedDispatched) return;
                    finishedDispatched = true;
                    state = 'done';
                    cd._state = state;
                    if (welcomeDoneCleanup) { welcomeDoneCleanup(); welcomeDoneCleanup = null; }
                    if (rafId) {
                        try { (w && w.cancelAnimationFrame ? w.cancelAnimationFrame : cancelAnimationFrame)(rafId); } catch (e) { }
                        rafId = 0;
                    }
                    clearTimeout(autoTimer);
                    if (w) w.curtainsOpening = false;
                    if (typeof window !== 'undefined') window.curtainsOpening = false;
                    cd._isOpening = false;
                    if (d.body) d.body.style.overflow = cd._prevOverflow || "";

                    // Mount persistent 4-sided side decor ONLY when selected (never alters template hero/bg/cards)
                    if (liveKit.experienceMode === 'side-decor') {
                        liveKit._balloonCarryStartMs = balloonCarryStartMs || performance.now();
                        mountCurtainSideDecor(d, w, liveKit);
                    } else {
                        teardownCurtainSideDecor(d);
                    }

                    cd.style.pointerEvents = "none";
                    cd.style.transition = (isIntroOnly || isCurtainOnly) ? "opacity 0.45s ease" : "opacity 0.14s ease";
                    cd.style.opacity = "0";
                    try { if (w && typeof w.scrollTo === 'function') w.scrollTo({ top: 0, behavior: 'smooth' }); } catch (err) { }

                    setTimeout(() => {
                        const envEl = d.getElementById("magic-old-letter-envelope");
                        if (envEl) {
                            envEl.style.opacity = "1";
                            envEl.style.visibility = "visible";
                            envEl.style.pointerEvents = "auto";
                        }
                    }, 900);

                    const fadeMs = (isIntroOnly || isCurtainOnly) ? 450 : 140;
                    setTimeout(() => {
                        stopSfxCleanly();
                        cd?.remove();
                        try { if (w && typeof w.dispatchEvent === 'function') w.dispatchEvent(new CustomEvent('curtainOpened')); } catch (e) { }
                        try { if (typeof window !== 'undefined' && window !== w) window.dispatchEvent(new CustomEvent('curtainOpened')); } catch (e) { }
                        try { if (d && typeof d.dispatchEvent === 'function') d.dispatchEvent(new CustomEvent('curtainOpened')); } catch (e) { }
                    }, fadeMs);
                };

                const openCurtains = () => {
                    if (opened) return;
                    opened = true;
                    state = 'opening';
                    cd._state = state;
                    playStartMs = performance.now();
                    cd._isOpening = true;
                    if (w) w.curtainsOpening = true;
                    if (typeof window !== 'undefined') window.curtainsOpening = true;
                    centerWrap.style.display = "none";
                    // Draw immediately on click & kick audio async so zero delay before curtain moves
                    setTimeout(() => playSfxCue('curtain-open'), 0);
                };

                const turnOnLights = () => {
                    if (state !== 'awaiting-lights') return;
                    state = 'lights-on';
                    cd._state = state;
                    lightsWrap.style.display = "none";
                    cd.style.pointerEvents = "none";
                    cd.style.background = isIntroOnly ? "#020108" : "transparent";
                    lightsStartMs = performance.now();
                    balloonCarryStartMs = lightsStartMs;
                    setTimeout(() => playSfxCue(isIntroOnly ? 'lights-intro' : 'lights-decor'), 0);
                };

                cd._forceCleanup = () => {
                    state = 'done';
                    cd._state = state;
                    if (welcomeDoneCleanup) { welcomeDoneCleanup(); welcomeDoneCleanup = null; }
                    if (cd._inCurtainWelcome && featureMap.welcomeTyping?.disable) {
                        featureMap.welcomeTyping.disable(d, w);
                    }
                    if (rafId) {
                        try { (w && w.cancelAnimationFrame ? w.cancelAnimationFrame : cancelAnimationFrame)(rafId); } catch (e) { }
                        rafId = 0;
                    }
                    clearTimeout(autoTimer);
                    stopSfxCleanly();
                    if (w) w.curtainsOpening = false;
                    if (typeof window !== 'undefined') window.curtainsOpening = false;
                    cd._isOpening = false;
                    if (d.body && cd._prevOverflow !== undefined) d.body.style.overflow = cd._prevOverflow || "";
                };

                const btn = centerWrap.querySelector("#curtain-open-btn");
                if (btn) btn.onclick = openCurtains;
                const lBtn = lightsWrap.querySelector("#curtain-lights-btn");
                if (lBtn) lBtn.onclick = turnOnLights;
                rafId = (w && w.requestAnimationFrame ? w.requestAnimationFrame : requestAnimationFrame)(renderStage);

                const isEditorIframe = (() => {
                    try {
                        return w && w.parent && w.parent !== w && /customize/i.test(String(w.parent.location?.pathname || ''));
                    } catch (e) { return false; }
                })();
                if (!isEditorIframe) {
                    autoTimer = setTimeout(() => { if (!opened) openCurtains(); }, 25000);
                }

                return {
                    cleanups: [() => {
                        if (typeof cd._forceCleanup === 'function') cd._forceCleanup();
                        teardownCurtainSideDecor(d);
                    }]
                };
            },
            disable(d, w) {
                const el = d?.getElementById("magic-curtain-reveal-root");
                if (el) {
                    if (typeof el._forceCleanup === 'function') el._forceCleanup();
                    else if (d.body && el._prevOverflow !== undefined) d.body.style.overflow = el._prevOverflow || "";
                    el.remove();
                }
                detachBottomFooterObserver(d);
                teardownCurtainSideDecor(d);
            }
        },

        welcomeTyping: {
            enable(d, w, userName, customText, images, customEmoji, audio, mediaUrl, stageOpts) {
                if (d.getElementById("magic-welcome-typing-root")) return;
                const inCurtainStage = !!(stageOpts && stageOpts.inCurtainStage);

                if (!inCurtainStage) {
                    // Defer welcome typing if countdown, lock, or unopened curtains are active
                    if (d.getElementById("magic-countdown-overlay") && ((w && w.countdownFinished === false) || (typeof window !== 'undefined' && window.countdownFinished === false))) {
                        const onCountdownDone = () => {
                            window.removeEventListener('countdownFinished', onCountdownDone);
                            if (w && w !== window) w.removeEventListener('countdownFinished', onCountdownDone);
                            if (d && typeof d.removeEventListener === 'function') d.removeEventListener('countdownFinished', onCountdownDone);
                            featureMap.welcomeTyping.enable(d, w, userName, customText, images, customEmoji, audio, mediaUrl);
                        };
                        window.addEventListener('countdownFinished', onCountdownDone);
                        if (w && w !== window) w.addEventListener('countdownFinished', onCountdownDone);
                        if (d && typeof d.addEventListener === 'function') d.addEventListener('countdownFinished', onCountdownDone);
                        return {};
                    }
                    if (d.getElementById("lock-overlay") && ((w && w.lockUnlocked === false) || (typeof window !== 'undefined' && window.lockUnlocked === false))) {
                        const onLockDone = () => {
                            window.removeEventListener('lockUnlocked', onLockDone);
                            if (w && w !== window) w.removeEventListener('lockUnlocked', onLockDone);
                            if (d && typeof d.removeEventListener === 'function') d.removeEventListener('lockUnlocked', onLockDone);
                            featureMap.welcomeTyping.enable(d, w, userName, customText, images, customEmoji, audio, mediaUrl);
                        };
                        window.addEventListener('lockUnlocked', onLockDone);
                        if (w && w !== window) w.addEventListener('lockUnlocked', onLockDone);
                        if (d && typeof d.addEventListener === 'function') d.addEventListener('lockUnlocked', onLockDone);
                        return {};
                    }

                    const curtainEl = d.getElementById("magic-curtain-reveal-root");
                    if (curtainEl || (w && w.curtainOpened === false) || (typeof window !== 'undefined' && window.curtainOpened === false)) {
                        const onCurtainDone = () => {
                            window.removeEventListener('curtainOpened', onCurtainDone);
                            if (w && w !== window) w.removeEventListener('curtainOpened', onCurtainDone);
                            if (d && typeof d.removeEventListener === 'function') d.removeEventListener('curtainOpened', onCurtainDone);
                            featureMap.welcomeTyping.enable(d, w, userName, customText, images, customEmoji, audio, mediaUrl);
                        };
                        window.addEventListener('curtainOpened', onCurtainDone);
                        if (w && w !== window) w.addEventListener('curtainOpened', onCurtainDone);
                        if (d && typeof d.addEventListener === 'function') d.addEventListener('curtainOpened', onCurtainDone);
                        return {};
                    }
                }

                if (typeof injectFontsIfNeeded === 'function') injectFontsIfNeeded(d);

                const lang = window.currentLang || 'en';
                const trans = window.translations?.[lang] || {};
                const evData = window.getEventData ? window.getEventData() : { event: 'birthday' };

                if (!d.getElementById('magic-welcome-styles')) {
                    const style = d.createElement('style');
                    style.id = 'magic-welcome-styles';
                    style.textContent = `
                    body.magic-noscroll { overflow: hidden !important; position: fixed !important; width: 100% !important; height: 100% !important; } 
                    #magic-welcome-typing-root { position: fixed !important; inset: 0 !important; z-index: 2147483646 !important; }
                    #magic-welcome-typing-root h1,
                    .magic-welcome-title {
                        font-family: 'Great Vibes', cursive !important;
                        font-size: clamp(1.9rem, 7.5vw, 4.4rem) !important;
                        color: #ffffff !important;
                        -webkit-text-fill-color: #ffffff !important;
                        background: none !important;
                        -webkit-background-clip: initial !important;
                        background-clip: initial !important;
                        text-shadow: 0 0 20px rgba(255,255,255,0.5) !important;
                        margin-bottom: 15px !important;
                        margin-top: 0 !important;
                        animation: none !important;
                        line-height: 1.25 !important;
                        letter-spacing: normal !important;
                        transform: none !important;
                        max-width: 100% !important;
                        word-wrap: break-word !important;
                        overflow-wrap: break-word !important;
                    }
                    #magic-welcome-typing-root p,
                    #magic-typing-welcome-msg {
                        font-family: 'Poppins', sans-serif !important;
                        color: #ffd700 !important;
                        -webkit-text-fill-color: #ffd700 !important;
                        background: none !important;
                        -webkit-background-clip: initial !important;
                        background-clip: initial !important;
                        text-shadow: 0 0 10px rgba(255,215,0,0.3) !important;
                        animation: none !important;
                    }
                    .magic-emoji { display: inline-block; -webkit-text-fill-color: initial !important; background: none !important; color: initial !important; animation: magicHeartBeat 2s infinite; } 
                    @keyframes magicHeartBeat { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.2); } }

                    /* Global Responsive Styles for Magic Features */
                    [id^="magic-"][id$="-section"] {
                        margin-left: auto !important;
                        margin-right: auto !important;
                        align-self: center !important;
                        transition: all 0.3s ease;
                    }

                    @media (max-width: 768px) {
                        [id^="magic-"][id$="-section"] {
                            margin-top: 1.2rem !important;
                            margin-bottom: 1.2rem !important;
                            margin-left: auto !important;
                            margin-right: auto !important;
                        }
                        #magic-fireworks-canvas { height: 300px !important; }
                        #gift-box-emoji { font-size: 5rem !important; }
                        .magic-scratch-card { width: 220px !important; height: 220px !important; }
                    }

                    @media (max-width: 480px) {
                        [id^="magic-"][id$="-section"] {
                            margin-top: 0.8rem !important;
                            margin-bottom: 0.8rem !important;
                            margin-left: auto !important;
                            margin-right: auto !important;
                        }
                        #magic-fireworks-canvas { height: 250px !important; }
                        #gift-box-emoji { font-size: 4rem !important; }
                        #gift-container p { font-size: 0.9rem !important; }
                        #magic-scratch-section h2 { font-size: 1.8rem !important; }
                        .magic-timeline-card { min-width: 200px !important; padding: 15px !important; }
                        .magic-timeline-card img { height: 120px !important; }
                        .magic-hug-avatar { font-size: 60px !important; }
                        .magic-timeline-wrap {
                            display: flex !important;
                            gap: 15px !important;
                            overflow-x: scroll !important;
                            -webkit-overflow-scrolling: touch !important;
                            scroll-snap-type: x mandatory !important;
                            padding: 20px 10px !important;
                            margin: 0 -10px !important;
                        }
                    }
                `;
                    d.head.appendChild(style);
                }
                d.body.classList.add('magic-noscroll');

                const WELCOME_BG_THEMES = {
                    crimson: { bg: 'radial-gradient(circle at center, #6a0000, #2a0000)', titleColor: '#ffffff', msgColor: '#ffd700' },
                    midnight: { bg: 'radial-gradient(circle at center, #2d1b69, #0f0724)', titleColor: '#ffffff', msgColor: '#fde68a' },
                    rose: { bg: 'radial-gradient(circle at center, #9d174d, #4c0519)', titleColor: '#ffffff', msgColor: '#fbcfe8' },
                    emerald: { bg: 'radial-gradient(circle at center, #065f46, #022c22)', titleColor: '#ffffff', msgColor: '#fde68a' },
                    sunset: { bg: 'radial-gradient(circle at center, #9a3412, #431407)', titleColor: '#ffffff', msgColor: '#fed7aa' },
                    pastel: { bg: 'radial-gradient(circle at center, #fff5f7, #ffe4ea)', titleColor: '#881337', msgColor: '#be123c' }
                };
                let wStyleCfg = {};
                if (customEmoji && typeof customEmoji === 'object') {
                    wStyleCfg = customEmoji;
                } else if (typeof customEmoji === 'string' && customEmoji.trim().startsWith('{')) {
                    try { wStyleCfg = JSON.parse(customEmoji); } catch (e) { wStyleCfg = {}; }
                }
                const wTheme = WELCOME_BG_THEMES[wStyleCfg.bgTheme] || WELCOME_BG_THEMES.crimson;
                const effectiveBg = wStyleCfg.customBg
                    ? `radial-gradient(circle at center, ${wStyleCfg.customBg}, color-mix(in srgb, ${wStyleCfg.customBg} 45%, #000000))`
                    : wTheme.bg;
                const effectiveTitleColor = wStyleCfg.titleColor || wTheme.titleColor;
                const effectiveMsgColor = wStyleCfg.msgColor || wTheme.msgColor;
                const customHeadingText = (wStyleCfg.titleText && String(wStyleCfg.titleText).trim()) ? String(wStyleCfg.titleText).trim() : '';
                const WELCOME_FONTS = {
                    cursive: "'Great Vibes', cursive",
                    serif: "'Playfair Display', Georgia, serif",
                    modern: "'Outfit', 'Poppins', sans-serif",
                    handwritten: "'Caveat', cursive"
                };
                const effectiveTitleFont = WELCOME_FONTS[wStyleCfg.fontStyle] || WELCOME_FONTS.cursive;
                const charDelayMs = 95;

                const startTyping = () => {
                    const overlay = d.createElement("div");
                    overlay.id = "magic-welcome-typing-root";
                    overlay.style.cssText = `position: fixed; inset: 0; background: ${effectiveBg}; z-index: 2147483646; pointer-events: ${inCurtainStage ? 'auto' : 'none'}; transition: opacity 1.0s ease; opacity: 1;`;
                    const container = d.createElement("div");
                    container.style.cssText = "position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; padding: 20px 22px; box-sizing: border-box; max-width: 100%; overflow: hidden; transform: scale(0.84); opacity: 0; transition: transform 3.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 2.6s ease;";

                    let msgText = customText;
                    if (!msgText) {
                        const def = trans.defaultWelcomeTyping;
                        msgText = typeof def === 'function' ? def(evData.event, evData.festival) : (def || "Welcome");
                    }

                    const DEFAULT_WELCOME_MEDIA = '/assets/media/1000009888.webm';
                    let mediaSource = (mediaUrl !== undefined && mediaUrl !== '') ? mediaUrl : ((typeof images === 'string' && images) ? images : (images && images.length ? images[0] : '')) || (typeof customEmoji === 'string' && customEmoji.startsWith('/assets/media') ? customEmoji : '') || DEFAULT_WELCOME_MEDIA;
                    if (mediaSource === 'none' || mediaSource === 'null' || mediaSource === false) {
                        mediaSource = '';
                    }
                    let mediaHtml = '';
                    if (mediaSource) {
                        if (mediaSource.match(/\.(webm|mp4|mov)$/i)) {
                            mediaHtml = `<div class="magic-welcome-media-wrap" style="margin-bottom: clamp(12px, 2.5vh, 20px); display: flex; justify-content: center; align-items: center; width: 100%;"><video class="magic-welcome-media" src="${escapeHtml(mediaSource)}" autoplay loop muted playsinline webkit-playsinline preload="auto" style="width: min(94vw, 560px); height: auto; max-height: clamp(200px, 35vh, 400px); object-fit: contain; filter: drop-shadow(0 0 40px rgba(255,122,47,0.55)); pointer-events: none; will-change: transform; transform: translateZ(0); backface-visibility: hidden; animation: magicHeartBeat 3s infinite ease-in-out;"></video></div>`;
                        } else {
                            mediaHtml = `<div class="magic-welcome-media-wrap" style="margin-bottom: clamp(12px, 2.5vh, 20px); display: flex; justify-content: center; align-items: center; width: 100%;"><img class="magic-welcome-media" src="${escapeHtml(mediaSource)}" alt="Welcome animation" style="width: auto; max-width: min(86vw, 360px); height: auto; max-height: clamp(180px, 34vh, 320px); display: block; border-radius: 20px; border: 3px solid rgba(255,255,255,0.88); box-shadow: 0 16px 42px rgba(0,0,0,0.38), 0 0 26px rgba(255,215,0,0.22); pointer-events: none; animation: magicHeartBeat 3s infinite ease-in-out;" /></div>`;
                        }
                    }
                    const headingHtml = customHeadingText
                        ? escapeHtml(customHeadingText)
                        : `Welcome ${escapeHtml(userName)} <span class="magic-emoji">\uD83D\uDC96</span>`;
                    container.innerHTML = mediaHtml + `<h1 class="magic-welcome-title" style="font-family: ${effectiveTitleFont} !important; font-size: clamp(1.9rem, 7.5vw, 4.4rem) !important; color: ${effectiveTitleColor} !important; -webkit-text-fill-color: ${effectiveTitleColor} !important; background: none !important; -webkit-background-clip: initial !important; background-clip: initial !important; animation: none !important; text-shadow: 0 0 20px rgba(0,0,0,0.25); margin-bottom: 14px; line-height: 1.25; max-width: 100%; word-wrap: break-word;">${headingHtml}</h1><p id="magic-typing-welcome-msg" style="margin: 12px auto 0; max-width: 92vw; font-size: clamp(1.05rem, 4vw, 1.85rem); line-height: 1.45; color: ${effectiveMsgColor} !important; -webkit-text-fill-color: ${effectiveMsgColor} !important; background: none !important; -webkit-background-clip: initial !important; background-clip: initial !important; animation: none !important; text-shadow: 0 0 10px rgba(0,0,0,0.2); font-family: 'Poppins', sans-serif; word-wrap: break-word; overflow-wrap: break-word;"></p>`;
                    overlay.appendChild(container);
                    overlay.style.cursor = "pointer";
                    overlay.title = (window.currentLang === 'hi') ? "आगे बढ़ने के लिए टैप करें" : "Tap anywhere to continue";
                    overlay.addEventListener('click', () => { finishWelcome(); });
                    d.body.appendChild(overlay);
                    const msgPara = container.querySelector("#magic-typing-welcome-msg");

                    let finished = false;
                    let typingAudioStopped = false;
                    const stopWelcomeTypingAudio = () => {
                        typingAudioStopped = true;
                        try {
                            const a = d.getElementById('magic-welcome-audio');
                            if (a) {
                                a.pause();
                                a.currentTime = 0;
                                a.remove();
                            }
                        } catch (_) { }
                    };

                    const finishWelcome = () => {
                        if (finished) return;
                        finished = true;
                        stopWelcomeTypingAudio();
                        if (overlay._typingIv) {
                            clearInterval(overlay._typingIv);
                            overlay._typingIv = null;
                        }
                        overlay.style.opacity = "0";
                        setTimeout(() => {
                            overlay?.remove();
                            d.body.classList.remove('magic-noscroll');
                            if (w) w.welcomeFinished = true;
                            window.welcomeFinished = true;
                            try { if (w && typeof w.dispatchEvent === 'function') w.dispatchEvent(new CustomEvent('welcomeTypingFinished')); } catch (e) { }
                            try { if (typeof window !== 'undefined' && window !== w) window.dispatchEvent(new CustomEvent('welcomeTypingFinished')); } catch (e) { }
                            try { if (d && typeof d.dispatchEvent === 'function') d.dispatchEvent(new CustomEvent('welcomeTypingFinished')); } catch (e) { }
                        }, 1200);
                    };

                    setTimeout(() => {
                        if (finished) return;
                        container.style.transform = "scale(1)";
                        container.style.opacity = "1";

                        const chars = Array.from(String(msgText || ''));

                        // Play typing sound strictly while typing animation runs
                        if (chars.length > 0 && !typingAudioStopped) {
                            try {
                                const audio = d.createElement('audio');
                                audio.id = 'magic-welcome-audio';
                                audio.src = '/assets/sounds/typing.mp3';
                                audio.loop = true; audio.volume = 0.5; audio.preload = 'auto';
                                d.body.appendChild(audio);
                                const playPromise = audio.play();
                                if (playPromise && typeof playPromise.then === 'function') {
                                    playPromise.then(() => {
                                        if (typingAudioStopped || finished) stopWelcomeTypingAudio();
                                    }).catch(() => { });
                                }
                            } catch (e) { }
                        }

                        // Start typing text independently of audio canplay event
                        let idx = 0;
                        const iv = setInterval(() => {
                            if (msgPara && idx < chars.length) {
                                msgPara.textContent += chars[idx];
                                idx++;
                                if (idx >= chars.length) {
                                    clearInterval(iv);
                                    overlay._typingIv = null;
                                    stopWelcomeTypingAudio();
                                    setTimeout(finishWelcome, 4500);
                                }
                            } else {
                                clearInterval(iv);
                                overlay._typingIv = null;
                                stopWelcomeTypingAudio();
                                setTimeout(finishWelcome, 4500); // Generous 4.5s post-typing screen time
                            }
                        }, charDelayMs);
                        overlay._typingIv = iv;

                        // Fail-safe: Guarantee welcome message unfreezes after ample reading duration
                        const maxWelcomeDuration = Math.max(9500, (chars.length * charDelayMs) + 5000);
                        setTimeout(finishWelcome, maxWelcomeDuration);
                    }, 100);

                    return { intervals: [] };
                };

                return startTyping();
            },
            disable(d) {
                const overlay = d?.getElementById("magic-welcome-typing-root");
                if (overlay && overlay._typingIv) clearInterval(overlay._typingIv);
                if (overlay) { overlay.remove(); d?.body?.classList?.remove('magic-noscroll'); }
                const audio = d?.getElementById('magic-welcome-audio');
                if (audio) { audio.pause(); audio.remove(); }
            }
        },

        fireworksText: {
            enable(d, w, userName, customText) {
                if (d.getElementById("magic-fireworks-section")) return;
                if (typeof injectFontsIfNeeded === 'function') injectFontsIfNeeded(d);
                const section = d.createElement("section");
                section.id = "magic-fireworks-section";
                section.style.cssText = "padding: clamp(24px, 3vw, 36px) clamp(16px, 2.5vw, 24px); text-align: center; background: rgba(0,0,0,0.08); border-radius: clamp(24px, 3vw, 36px); margin: clamp(1.5rem, 2.5vw, 2.2rem) auto; width: 92%; max-width: 680px; box-sizing: border-box; align-self: center; min-height: 400px; border: 1px solid rgba(255,255,255,0.1);";
                const title = d.createElement("h2");
                const lang = window.currentLang || 'en';
                const trans = (window.translations && window.translations[lang]) ? window.translations[lang] : {};
                const fwDomTexts = (w && w._magicConfig && w._magicConfig.customDomTexts) || (typeof window !== 'undefined' && window._magicConfig && window._magicConfig.customDomTexts) || null;
                const customFwHeading = fwDomTexts && (fwDomTexts['#magic-fireworks-section > h2:nth-of-type(1)'] || fwDomTexts['#magic-fireworks-section h2']);
                if (customFwHeading) {
                    title.innerHTML = customFwHeading;
                } else {
                    title.innerText = (lang === 'hi' ? "\u0906\u0924\u093f\u0936\u092c\u093e\u091c\u0940 \u091f\u0947\u0915\u094d\u0938\u094d\u091f" : "Fireworks Text");
                }
                title.style.fontFamily = "'Great Vibes', cursive"; title.style.fontSize = "clamp(2.2rem, 4vw, 3.2rem)"; title.style.color = "#ff7a2f";
                section.appendChild(title);
                const canvas = d.createElement("canvas");
                canvas.id = "magic-fireworks-canvas";
                canvas.style.cssText = "width:100%; height:clamp(350px, 45vh, 500px); display:block; margin-top:20px; border-radius:24px; background:#000;";
                canvas.width = 1000; canvas.height = 350;
                section.appendChild(canvas);
                insertSectionBeforeFinal(d, section);
                scrollToElement(d, section);

                const evData = window.getEventData ? window.getEventData() : { event: 'birthday' };
                const getMsg = () => {
                    if (customText) return customText;
                    const def = trans.defaultFireworksText;
                    if (typeof def === 'function') return def(userName, evData.event);

                    const ev = (evData.event || 'birthday').toLowerCase();
                    if (lang === 'hi') {
                        if (ev === 'anniversary') return `\u0938\u093e\u0932\u0917\u093f\u0930\u093e\u0939 \u092e\u0941\u092c\u093e\u0930\u0915 ${userName}!`;
                        if (ev === 'festival') return `\u0924\u094d\u092f\u094b\u0939\u093e\u0930 \u0915\u0940 \u0936\u0941\u092d\u0915\u093e\u092e\u0928\u093e\u0901!`;
                        if (ev === 'wedding') return `\u0936\u093e\u0926\u0940 \u0915\u0940 \u0938\u093e\u0932\u0917\u093f\u0930\u0939 \u092e\u0941\u092c\u093e\u0930\u0915!`;
                        return `\u091c\u0928\u094d\u092e\u0926\u093f\u0928 \u092e\u0941\u092c\u093e\u0930\u0915 ${userName}!`;
                    } else {
                        if (ev === 'anniversary') return `Happy Anniversary ${userName}!`;
                        if (ev === 'festival') return `Happy ${evData.festival || 'Festival'}!`;
                        if (ev === 'wedding') return `Happy Wedding Anniversary!`;
                        return `Happy Birthday ${userName}!`;
                    }
                };
                const msg = getMsg();
                let animationFrame = null, particles = [], targets = {}, formed = false;
                const ctx = canvas.getContext("2d");
                let canvasWidth = canvas.width, canvasHeight = canvas.height;
                const emojiRegex = /(\p{Emoji_Presentation}|\p{Emoji}\uFE0F|\p{Emoji_Modifier_Base}\p{Emoji_Modifier}?|[\u2600-\u27BF])/gu;
                const generateTargets = () => {
                    if (canvasWidth < 50 || canvasHeight < 50) return;
                    const off = d.createElement("canvas"); off.width = canvasWidth; off.height = canvasHeight;
                    const octx = off.getContext("2d");

                    let fontSize = Math.min(65, canvasHeight / 2.2);
                    octx.font = `bold ${fontSize}px 'Poppins', sans-serif`;
                    let totalWidth = octx.measureText(msg).width;
                    if (totalWidth > canvasWidth * 0.95) {
                        fontSize = fontSize * (canvasWidth * 0.95 / totalWidth);
                        octx.font = `bold ${fontSize}px 'Poppins', sans-serif`;
                        totalWidth = octx.measureText(msg).width;
                    }

                    const parts = [];
                    let lastIdx = 0, match;
                    while ((match = emojiRegex.exec(msg)) !== null) {
                        if (match.index > lastIdx) parts.push({ type: 'text', content: msg.substring(lastIdx, match.index) });
                        parts.push({ type: 'emoji', content: match[0] });
                        lastIdx = emojiRegex.lastIndex;
                    }
                    if (lastIdx < msg.length) parts.push({ type: 'text', content: msg.substring(lastIdx) });

                    octx.textBaseline = "middle";
                    octx.textAlign = "left";
                    let currentX = canvasWidth / 2 - totalWidth / 2;
                    let centerY = canvasHeight / 2;
                    const textPoints = [], emojiPoints = [];

                    parts.forEach(p => {
                        const w = octx.measureText(p.content).width;
                        if (p.type === 'text') {
                            octx.fillStyle = "#000"; octx.fillRect(0, 0, canvasWidth, canvasHeight);
                            octx.fillStyle = "#fff"; octx.fillText(p.content, currentX, centerY);
                            const data = octx.getImageData(0, 0, canvasWidth, canvasHeight).data;
                            const step = 2.2; // Optimized for both readability and performance
                            for (let y = 0; y < canvasHeight; y += step) {
                                for (let x = 0; x < canvasWidth; x += step) {
                                    if (data[(Math.floor(y) * canvasWidth + Math.floor(x)) * 4] > 100) textPoints.push({ x, y });
                                }
                            }
                        } else {
                            emojiPoints.push({ x: currentX + w / 2, y: centerY, char: p.content, size: fontSize * 1.2 });
                        }
                        currentX += w;
                    });
                    targets = { text: textPoints.slice(0, 5000), emojis: emojiPoints };
                };













                const resizeCanvas = () => {
                    const rect = canvas.getBoundingClientRect();
                    if (rect.width > 0 && rect.height > 0) { canvas.width = rect.width; canvas.height = rect.height; canvasWidth = canvas.width; canvasHeight = canvas.height; generateTargets(); }
                };
                w.addEventListener('resize', resizeCanvas);

                section._cleanup = () => {
                    if (animationFrame) cancelAnimationFrame(animationFrame);
                    w.removeEventListener('resize', resizeCanvas);
                };

                const textEmojiPool = ["\u2728", "\u2B50", "\uD83C\uDF1F", "\uD83D\uDcab", "\u2721\uFE0F"];
                class Particle {
                    constructor(x, y, char = null, size = null) {
                        this.x = x; this.y = y;
                        this.vx = (Math.random() - 0.5) * 8;
                        this.vy = (Math.random() - 0.5) * 10 - 6;
                        this.target = null; this.locked = false;
                        this.char = char || (Math.random() < 0.1 ? textEmojiPool[Math.floor(Math.random() * textEmojiPool.length)] : null);
                        this.color = this.char ? "#fff" : `hsl(${Math.random() * 360}, 100%, 75%)`;
                        this.size = size || (this.char ? 6 + Math.random() * 4 : 2 + Math.random() * 2.5);
                        this.alpha = 1;
                    }
                    update() {
                        if (!formed) {
                            this.x += this.vx; this.y += this.vy; this.vx *= 0.95; this.vy *= 0.95; this.vy += 0.08;
                            this.alpha = Math.max(0, this.alpha - 0.005);
                        } else if (this.target && !this.locked) {
                            this.alpha = 1;
                            const dx = this.target.x - this.x, dy = this.target.y - this.y;
                            const dist = Math.sqrt(dx * dx + dy * dy);
                            if (dist < 1) { this.x = this.target.x; this.y = this.target.y; this.locked = true; }
                            else { const move = dist * 0.18; this.x += (dx / dist) * move; this.y += (dy / dist) * move; }
                        }
                    }
                }










                function explode(x, y) { for (let i = 0; i < 150; i++) particles.push(new Particle(x, y)); }
                function formText() {
                    if (!targets.text) generateTargets();
                    particles = [];
                    targets.text.forEach(t => {
                        const p = new Particle(Math.random() * canvasWidth, canvasHeight + 50);
                        p.target = t;
                        particles.push(p);
                    });
                    targets.emojis.forEach(t => {
                        const p = new Particle(Math.random() * canvasWidth, canvasHeight + 50);
                        p.target = t;
                        p.char = t.char;
                        p.size = t.size;
                        particles.push(p);
                    });
                    formed = true;
                }
                function draw() {
                    ctx.fillStyle = "rgba(0,0,0,0.25)";
                    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

                    // Set text properties once for all particles
                    ctx.textAlign = "center";
                    ctx.textBaseline = "middle";

                    for (let p of particles) {
                        ctx.globalAlpha = p.alpha;
                        if (p.char) {
                            ctx.font = `${p.size}px sans-serif`;
                            ctx.fillStyle = "#fff";
                            ctx.fillText(p.char, p.x, p.y);
                        } else {
                            ctx.fillStyle = p.color;
                            ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
                        }
                    }
                    ctx.globalAlpha = 1;
                }
                function animate() { for (let p of particles) p.update(); draw(); animationFrame = requestAnimationFrame(animate); }
                let rocketInterval = null;
                const observer = new IntersectionObserver((entries) => {
                    if (entries[0].isIntersecting) {
                        // Reset animation state
                        particles = [];
                        formed = false;
                        if (animationFrame) cancelAnimationFrame(animationFrame);
                        if (rocketInterval) clearInterval(rocketInterval);

                        setTimeout(() => {
                            resizeCanvas();
                            rocketInterval = setInterval(() => {
                                if (particles.length < 200) {
                                    explode(Math.random() * canvasWidth, canvasHeight);
                                    if (Math.random() < 0.5) explode(Math.random() * canvasWidth, canvasHeight);
                                }
                            }, 60);
                            setTimeout(() => {
                                if (rocketInterval) clearInterval(rocketInterval);
                                formText();
                            }, 6000);
                            animate();
                        }, 300);
                    }
                }, { threshold: 0.2 });
                observer.observe(section);

                const cleanup = () => {
                    if (animationFrame) cancelAnimationFrame(animationFrame);
                    if (rocketInterval) clearInterval(rocketInterval);
                    window.removeEventListener('resize', resizeCanvas);
                };
                section._cleanup = cleanup;
                return { cleanup };
            },
            disable(d) {
                const el = d?.getElementById("magic-fireworks-section");
                if (el && el._cleanup) el._cleanup();
                el?.remove();
            }
        },

        flowerRain: {
            enable(d, w, ce) {
                this.disable(d);
                const rawVal = (ce && typeof ce === 'string') ? ce.trim() : '';
                const PRESET_KEYS = ['dreamy', 'sakura', 'rose', 'marigold'];
                const isPreset = PRESET_KEYS.includes(rawVal.toLowerCase());
                const presetKey = isPreset ? rawVal.toLowerCase() : 'sakura';

                const isEmoji = (str) => /\p{Emoji_Presentation}/u.test(str) || /\p{Emoji}\uFE0F/u.test(str);
                const emojiStr = (!isPreset && rawVal && isEmoji(rawVal)) ? rawVal : "\uD83C\uDF38\uD83C\uDF3B\uD83C\uDF3A\uD83D\uDC90";
                const emojis = Array.from(emojiStr);

                const PRESET_ITEMS = {
                    sakura: [
                        { src: '/assets/flowers/sakura-petal.webp', filter: 'none', scale: 0.72 },
                        { src: '/assets/flowers/blush-peony.webp', filter: 'none', scale: 1.08 },
                        { src: '/assets/flowers/pink-dahlia.webp', filter: 'brightness(1.05)', scale: 1.0 }
                    ],
                    rose: [
                        { src: '/assets/rose%20petal.png', filter: 'saturate(1.08) brightness(0.98)', scale: 0.7 },
                        { src: '/assets/flowers/red-hibiscus.webp', filter: 'none', scale: 1.08 },
                        { src: '/assets/flowers/magenta-peony.webp', filter: 'none', scale: 1.02 }
                    ],
                    marigold: [
                        { src: '/assets/flowers/pink-dahlia.webp', filter: 'hue-rotate(55deg) saturate(1.55) brightness(1.18)', scale: 1.05 },
                        { src: '/assets/flowers/blush-peony.webp', filter: 'hue-rotate(38deg) saturate(1.65) brightness(1.14)', scale: 1.08 },
                        { src: '/assets/rose%20petal.png', filter: 'hue-rotate(38deg) saturate(1.35) brightness(1.22)', scale: 0.7 }
                    ],
                    dreamy: [
                        { src: '/assets/flowers/sakura-petal.webp', filter: 'none', scale: 0.72 },
                        { src: '/assets/flowers/blush-peony.webp', filter: 'none', scale: 1.08 },
                        { src: '/assets/flowers/magenta-peony.webp', filter: 'none', scale: 1.02 },
                        { src: '/assets/flowers/pink-dahlia.webp', filter: 'none', scale: 1.0 },
                        { src: '/assets/flowers/red-hibiscus.webp', filter: 'none', scale: 1.06 },
                        { src: '/assets/rose%20petal.png', filter: 'saturate(1.02) brightness(1.02)', scale: 0.7 }
                    ]
                };

                const c = d.createElement("div");
                c.id = "magic-flower-rain";
                c.style.cssText = "position:fixed; inset:0; pointer-events:none; z-index:2147483000;";
                d.body.appendChild(c);

                const iv = setInterval(() => {
                    const f = d.createElement("div");
                    const size = 24 + Math.random() * 20;
                    if (isPreset) {
                        const items = PRESET_ITEMS[presetKey] || PRESET_ITEMS.sakura;
                        const item = items[Math.floor(Math.random() * items.length)];
                        f.style.cssText = `position:absolute; left:${Math.random() * 100}%; top:-40px; width:${Math.round(size * (item.scale || 1))}px; animation:magicFlowerFall 3s linear forwards;`;
                        const img = d.createElement("img");
                        img.src = item.src;
                        img.alt = "";
                        img.draggable = false;
                        img.style.cssText = `display:block; width:100%; height:auto; object-fit:contain; filter:${item.filter} drop-shadow(0 3px 6px rgba(0,0,0,0.12));`;
                        f.appendChild(img);
                    } else {
                        const e = emojis.length ? emojis[Math.floor(Math.random() * emojis.length)] : "\uD83C\uDF38";
                        f.innerHTML = e;
                        f.style.cssText = `position:absolute; left:${Math.random() * 100}%; top:-30px; font-size:${size}px; animation:magicFlowerFall 3s linear forwards;`;
                    }
                    c.appendChild(f);
                    setTimeout(() => f.remove(), 3000);
                }, 400);

                c._interval = iv;
                if (!d.querySelector("#magic-flower-keyframes")) {
                    const st = d.createElement("style");
                    st.id = "magic-flower-keyframes";
                    st.textContent = `@keyframes magicFlowerFall{to{transform:translateY(110vh) rotate(360deg); opacity:0;}}`;
                    d.head.appendChild(st);
                }
                return { intervals: [iv] };
            },
            disable(d) {
                const el = d?.getElementById("magic-flower-rain");
                if (el && el._interval) clearInterval(el._interval);
                el?.remove();
                const st = d?.getElementById("magic-flower-keyframes");
                if (st) st.remove();
            }
        },

        flyingSwans: {
            enable(d, w, ce) {
                this.disable(d);
                const isEmoji = (s) => /\p{Emoji_Presentation}/u.test(s) || /\p{Emoji}\uFE0F/u.test(s);
                const emojis = (ce && ce.length && isEmoji(ce)) ? Array.from(ce) : ["\uD83D\uDD4A"];
                const c = d.createElement("div"); c.id = "magic-swan-container"; c.style.cssText = "position:fixed; inset:0; pointer-events:none; z-index:2147483900;";
                d.body.appendChild(c);
                const iv = setInterval(() => {
                    const swan = d.createElement("div"); const em = emojis[Math.floor(Math.random() * emojis.length)]; swan.innerHTML = em; swan.style.cssText = `position:absolute; right:-50px; bottom:${Math.random() * 60 + 10}%; font-size:48px; animation:magicSwanFly 10s linear forwards;`;
                    c.appendChild(swan); setTimeout(() => swan.remove(), 10000);
                }, 4000);
                c._interval = iv;
                if (!d.querySelector("#magic-swan-keyframes")) { const s = d.createElement("style"); s.id = "magic-swan-keyframes"; s.textContent = `@keyframes magicSwanFly{0%{transform:translateX(0); opacity:0;}10%{opacity:1;}100%{transform:translateX(-130vw); opacity:0;}}`; d.head.appendChild(s); }
                return { intervals: [iv] };
            },
            disable(d) {
                const el = d?.getElementById("magic-swan-container");
                if (el && el._interval) clearInterval(el._interval);
                el?.remove();
            }
        },

        balloonParty: {
            enable(d, w, ce) {
                this.disable(d);
                const isEmoji = (s) => /\p{Emoji_Presentation}/u.test(s) || /\p{Emoji}\uFE0F/u.test(s);
                const em = (ce && ce.length && isEmoji(ce)) ? Array.from(ce)[0] : "\uD83C\uDF88";
                const c = d.createElement("div"); c.id = "magic-balloon-root"; c.style.cssText = "position:fixed; inset:0; pointer-events:none; z-index:2147483100;";
                d.body.appendChild(c);
                const popAudio = d.createElement('audio');
                popAudio.id = 'magic-balloon-pop-audio';
                popAudio.src = '/assets/sounds/balloon-pop.mp3';
                popAudio.volume = 0.5;
                popAudio.preload = 'auto';
                popAudio.style.display = 'none';
                d.body.appendChild(popAudio);
                const iv = setInterval(() => {
                    const b = d.createElement("div"); b.innerHTML = em; b.style.cssText = `position:absolute; left:${Math.random() * 90}%; bottom:-80px; font-size:45px; cursor:pointer; animation:magicFloatUp ${6 + Math.random() * 5}s linear forwards; pointer-events:auto;`;
                    b.onclick = (e) => { e.stopPropagation(); b.remove(); popAudio.currentTime = 0; popAudio.play().catch(e => console.log('Balloon pop audio failed:', e)); const pop = d.createElement("div"); pop.innerText = "\uD83D\uDCA5"; pop.style.cssText = `position:absolute; left:${b.style.left}; bottom:${b.style.bottom}; font-size:30px;`; c.appendChild(pop); setTimeout(() => pop.remove(), 500); };
                    c.appendChild(b); setTimeout(() => b.remove(), 10000);
                }, 1800);
                c._interval = iv;
                if (!d.querySelector("#magic-balloon-style")) { const s = d.createElement("style"); s.id = "magic-balloon-style"; s.textContent = `@keyframes magicFloatUp{to{transform:translateY(-120vh);}}`; d.head.appendChild(s); }
                return { intervals: [iv] };
            },
            disable(d) {
                const el = d?.getElementById("magic-balloon-root");
                if (el && el._interval) clearInterval(el._interval);
                el?.remove();
                const popAudio = d?.getElementById("magic-balloon-pop-audio");
                if (popAudio) {
                    try { popAudio.pause(); popAudio.currentTime = 0; popAudio.src = ""; popAudio.load(); } catch (e) { }
                    popAudio.remove();
                }
            }
        },

        floatingBalloonsNamed: {
            enable(d, w, userName, customText) {
                this.disable(d);
                const nameDisplay = customText || userName;
                const c = d.createElement("div"); c.id = "magic-named-balloons"; c.style.cssText = "position:fixed; inset:0; pointer-events:none; z-index:2147483100;";
                d.body.appendChild(c);
                const popAudio = d.createElement('audio');
                popAudio.id = 'magic-named-balloon-audio';
                popAudio.src = '/assets/sounds/balloon-pop.mp3';
                popAudio.volume = 0.5;
                popAudio.preload = 'auto';
                popAudio.style.display = 'none';
                d.body.appendChild(popAudio);
                const colors = ["#ff4d4d", "#ff944d", "#ffdb4d", "#6bff4d", "#4dd2ff", "#b84dff"];
                const iv = setInterval(() => {
                    const balloon = d.createElement("div"); const randColor = colors[Math.floor(Math.random() * colors.length)];
                    balloon.style.cssText = `position:absolute; left:${Math.random() * 80 + 10}%; bottom:-100px; background:radial-gradient(circle at 30% 30%, ${randColor}, ${randColor}cc); width:70px; height:90px; border-radius:50%; display:flex; align-items:center; justify-content:center; color:white; font-weight:bold; text-align:center; font-size:13px; box-shadow:0 6px 12px rgba(0,0,0,0.2); cursor:pointer; pointer-events:auto; animation:magicFloatUp 6s linear forwards; text-shadow:1px 1px 0 black;`;
                    balloon.innerText = nameDisplay.length > 12 ? nameDisplay.slice(0, 10) + ".." : nameDisplay;
                    const string = d.createElement("div"); string.style.cssText = "position:absolute; bottom:-12px; left:50%; width:2px; height:20px; background:brown; transform:translateX(-50%);";
                    balloon.appendChild(string); c.appendChild(balloon);
                    balloon.onclick = () => { balloon.remove(); popAudio.currentTime = 0; popAudio.play().catch(e => console.log('Balloon pop audio failed:', e)); const pop = d.createElement("div"); pop.innerText = "\uD83D\uDCA5"; pop.style.cssText = `position:absolute; left:${balloon.style.left}; bottom:${balloon.style.bottom}; font-size:24px;`; c.appendChild(pop); setTimeout(() => pop.remove(), 400); };
                    setTimeout(() => balloon.remove(), 6500);
                }, 2000);
                c._interval = iv;
                if (!d.querySelector("#magicFloatUpKey")) { const s = d.createElement("style"); s.id = "magicFloatUpKey"; s.textContent = `@keyframes magicFloatUp{to{transform:translateY(-120vh);}}`; d.head.appendChild(s); }
                return { intervals: [iv] };
            },
            disable(d) {
                const el = d?.getElementById("magic-named-balloons");
                if (el && el._interval) clearInterval(el._interval);
                el?.remove();
                const popAudio = d?.getElementById("magic-named-balloon-audio");
                if (popAudio) {
                    try { popAudio.pause(); popAudio.currentTime = 0; popAudio.src = ""; popAudio.load(); } catch (e) { }
                    popAudio.remove();
                }
            }
        },

        fireworksClick: {
            enable(d, w) {
                this.disable(d, w);
                const can = d.createElement("canvas"); can.id = "magic-firework-canvas"; can.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:2147483500;";
                d.body.appendChild(can); const ctx = can.getContext("2d"); let parts = []; let anim = null;
                const blastAudio = d.createElement('audio');
                blastAudio.id = 'magic-blast-audio';
                blastAudio.src = '/assets/sounds/click-blast.mp3';
                blastAudio.volume = 0.5;
                blastAudio.preload = 'auto';
                blastAudio.style.display = 'none';
                d.body.appendChild(blastAudio);
                const resize = () => { can.width = (w || window).innerWidth; can.height = (w || window).innerHeight; }; resize(); (w || window).addEventListener("resize", resize);
                const boom = (x, y) => { for (let i = 0; i < 80; i++) { const angle = Math.random() * Math.PI * 2; const speed = Math.random() * 6 + 2; parts.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color: `hsl(${Math.random() * 360},100%,60%)`, size: 3 }); } };
                const handler = (e) => { boom(e.clientX, e.clientY); blastAudio.currentTime = 0; blastAudio.play().catch(e => console.log('Blast audio failed:', e)); if (anim === null) animate(); };
                const animate = () => {
                    if (!can.isConnected || !d.getElementById("magic-firework-canvas")) {
                        (w || window).removeEventListener("resize", resize);
                        (w || window).document?.body?.removeEventListener("click", handler);
                        return;
                    }
                    ctx.clearRect(0, 0, can.width, can.height); let alive = false; for (let i = 0; i < parts.length; i++) { const p = parts[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.1; p.life -= 0.02; if (p.life <= 0) { parts.splice(i, 1); i--; continue; } alive = true; ctx.globalAlpha = p.life; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2); ctx.fill(); } if (alive) anim = requestAnimationFrame(animate); else anim = null;
                };
                (w || window).document?.body?.addEventListener("click", handler);
                can._cleanup = () => {
                    (w || window).removeEventListener("resize", resize);
                    (w || window).document?.body?.removeEventListener("click", handler);
                    if (anim) cancelAnimationFrame(anim);
                };
                return {
                    listeners: [{ target: (w || window).document?.body, type: "click", handler }],
                    cleanup: can._cleanup
                };
            },
            disable(d, w) {
                const can = d?.getElementById("magic-firework-canvas");
                if (can && can._cleanup) can._cleanup();
                can?.remove();
                const blastAudio = d?.getElementById("magic-blast-audio");
                if (blastAudio) {
                    try { blastAudio.pause(); blastAudio.currentTime = 0; blastAudio.src = ""; blastAudio.load(); } catch (e) { }
                    blastAudio.remove();
                }
            }
        },

        bombExplosion: {
            enable(d, w) {
                if (d.getElementById("magic-bomb-root")) return;
                const root = d.createElement("div"); root.id = "magic-bomb-root";
                root.style.cssText = "position:fixed; bottom:50px; left:50%; transform:translateX(-50%); z-index:2147483600; cursor:pointer;";
                root.innerHTML = `<div id="magic-bomb-body" style="font-size:80px; position:relative; animation: bombWobble 0.5s infinite alternate ease-in-out;">\uD83D\uDCA3<div id="magic-bomb-fuse" style="position:absolute; top:5px; right:15px; width:8px; height:8px; background:#ff4500; border-radius:50%; box-shadow:0 0 10px #ff0, 0 0 20px #ff4500; animation: fuseSpark 0.1s infinite;"></div></div>`;
                d.body.appendChild(root);
                const bombAudio = d.createElement('audio');
                bombAudio.id = 'magic-bomb-audio';
                bombAudio.src = '/assets/sounds/bomb-blast.mp3';
                bombAudio.volume = 0.5;
                bombAudio.preload = 'auto';
                bombAudio.style.display = 'none';
                d.body.appendChild(bombAudio);
                if (!d.getElementById('magic-bomb-styles')) {
                    const s = d.createElement('style'); s.id = 'magic-bomb-styles';
                    s.textContent = `@keyframes bombWobble{from{transform:rotate(-5deg) scale(1);}to{transform:rotate(5deg) scale(1.1);}} @keyframes fuseSpark{0%,100%{opacity:1; transform:scale(1);} 50%{opacity:0.5; transform:scale(1.5);}}`;
                    d.head.appendChild(s);
                }
                const explode = () => {
                    root.remove(); bombAudio.currentTime = 0; bombAudio.play().catch(e => console.log('Bomb audio failed:', e)); const flash = d.createElement("div"); flash.style.cssText = "position:fixed; inset:0; background:white; opacity:0.9; z-index:2147483700; pointer-events:none;";
                    d.body.appendChild(flash); setTimeout(() => flash.remove(), 200); d.body.classList.add("magic-shake"); setTimeout(() => d.body.classList.remove("magic-shake"), 500);
                    const canvas = d.createElement("canvas"); canvas.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:2147483690;";
                    d.body.appendChild(canvas); const ctx = canvas.getContext("2d"); canvas.width = w.innerWidth; canvas.height = w.innerHeight; let parts = [];
                    for (let i = 0; i < 400; i++) parts.push({ x: w.innerWidth / 2, y: w.innerHeight - 90, vx: (Math.random() - 0.5) * 25, vy: (Math.random() - 0.5) * 20 - 10, life: 1, color: `hsl(${Math.random() * 40 + 10},100%,${50 + Math.random() * 50}%)`, size: 5 });
                    const anim = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); let live = false; parts.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += 0.15; p.life -= 0.01; if (p.life > 0) { live = true; ctx.globalAlpha = p.life; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2); ctx.fill(); } }); if (live) requestAnimationFrame(anim); else { canvas.remove(); setTimeout(() => { const canvas2 = d.createElement("canvas"); canvas2.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:2147483690;"; d.body.appendChild(canvas2); const ctx2 = canvas2.getContext("2d"); canvas2.width = w.innerWidth; canvas2.height = w.innerHeight; let parts2 = []; for (let i = 0; i < 400; i++) parts2.push({ x: canvas2.width + Math.random() * 100, y: Math.random() * canvas2.height / 2 + canvas2.height / 4, vx: -(Math.random() * 5 + 3), vy: (Math.random() - 0.5) * 4 - 2, life: 1, color: `hsl(${Math.random() * 60 + 20},100%,70%)`, size: 3 }); const anim2 = () => { ctx2.clearRect(0, 0, canvas2.width, canvas2.height); let live2 = false; parts2.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= 0.002; if (p.life > 0) { live2 = true; ctx2.globalAlpha = p.life; ctx2.fillStyle = p.color; ctx2.beginPath(); ctx2.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx2.fill(); } }); if (live2) requestAnimationFrame(anim2); else canvas2.remove(); }; anim2(); }, 200); } };
                    anim();
                };
                root.addEventListener("click", explode); return { listeners: [{ target: root, type: "click", handler: explode }] };
            },
            disable(d) {
                d?.getElementById("magic-bomb-root")?.remove();
                const bombAudio = d?.getElementById("magic-bomb-audio");
                if (bombAudio) {
                    try { bombAudio.pause(); bombAudio.currentTime = 0; bombAudio.src = ""; bombAudio.load(); } catch (e) { }
                    bombAudio.remove();
                }
            }
        },

        giftBoxOpen: {
            enable(d, w, userName, customText, images) {
                if (d.getElementById("magic-gift-section")) return;
                injectFontsIfNeeded(d);
                const lang = (w && w.currentLang) || (typeof window !== 'undefined' && window.currentLang) || 'en';
                const isHi = lang === 'hi';

                let s = d.getElementById('magic-gift-styles');
                if (!s) {
                    s = d.createElement('style');
                    s.id = 'magic-gift-styles';
                    (d.head || d.body)?.appendChild(s);
                }
                if (!s.dataset.mgbV4) {
                    s.dataset.mgbV4 = '1';
                    s.textContent = `
                        #magic-gift-section {
                            padding: clamp(28px, 4vw, 42px) clamp(18px, 3vw, 30px);
                            text-align: center;
                            background: radial-gradient(circle at 50% 42%, rgba(255, 255, 255, 0.97) 0%, rgba(255, 244, 247, 0.94) 58%, rgba(253, 232, 238, 0.9) 100%);
                            border: 1.5px solid rgba(251, 191, 36, 0.5);
                            border-radius: 30px;
                            box-shadow: 0 24px 60px rgba(0, 0, 0, 0.25), 0 0 38px rgba(251, 191, 36, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.95);
                            backdrop-filter: blur(12px);
                            -webkit-backdrop-filter: blur(12px);
                            margin: clamp(1.5rem, 2.5vw, 2.2rem) auto;
                            width: 94%;
                            max-width: 560px;
                            box-sizing: border-box;
                            align-self: center;
                            position: relative;
                            overflow: visible;
                        }
                        .mgb-box {
                            position: relative;
                            width: min(240px, 68vw);
                            margin: 56px auto 0;
                            cursor: pointer;
                            user-select: none;
                            -webkit-tap-highlight-color: transparent;
                            animation: mgbFloat 3s ease-in-out infinite;
                            transition: transform 0.45s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                        }
                        .mgb-box:hover:not(.open) { transform: scale(1.04); }
                        @keyframes mgbFloat {
                            0%, 100% { transform: translateY(0) rotate(-0.8deg); }
                            50% { transform: translateY(-9px) rotate(0.8deg); }
                        }
                        .mgb-base {
                            width: 100%;
                            height: auto;
                            display: block;
                            position: relative;
                            z-index: 2;
                            filter: drop-shadow(0 16px 28px rgba(159, 18, 57, 0.22));
                        }
                        .mgb-front {
                            position: absolute;
                            inset: 0;
                            width: 100%;
                            height: 100%;
                            object-fit: contain;
                            z-index: 4;
                            pointer-events: none;
                        }
                        .mgb-lid {
                            position: absolute;
                            inset: 0;
                            width: 100%;
                            height: 100%;
                            object-fit: contain;
                            z-index: 6;
                            pointer-events: none;
                            transform-origin: center 30%;
                            transition: transform 0.85s cubic-bezier(0.22, 1, 0.36, 1), filter 0.6s ease;
                        }
                        .mgb-box.open { animation: none; cursor: default; }
                        .mgb-box.open .mgb-lid {
                            z-index: 1;
                            transform: translateY(-56px) translateX(25%) rotate(19deg) scale(0.72);
                            filter: drop-shadow(0 12px 18px rgba(159, 18, 57, 0.18));
                            animation: mgbLidRest 3.2s ease-in-out 0.85s infinite alternate;
                        }
                        @keyframes mgbLidRest {
                            0% { transform: translateY(-56px) translateX(25%) rotate(19deg) scale(0.72); }
                            100% { transform: translateY(-62px) translateX(25%) rotate(20.5deg) scale(0.72); }
                        }
                        .mgb-burst {
                            position: absolute;
                            left: 50%;
                            top: 34%;
                            width: 170px;
                            height: 140px;
                            transform: translate(-50%, -40%) scale(0.2);
                            opacity: 0;
                            z-index: 5;
                            pointer-events: none;
                            transition: transform 0.75s cubic-bezier(0.175, 0.885, 0.32, 1.275), opacity 0.55s ease;
                        }
                        .mgb-box.open .mgb-burst {
                            opacity: 1;
                            transform: translate(-50%, -74%) scale(1);
                        }
                        .mgb-beam {
                            position: absolute;
                            inset: 0;
                            background: radial-gradient(ellipse 65% 70% at 50% 82%, rgba(254, 240, 138, 0.85) 0%, rgba(251, 191, 36, 0.35) 45%, transparent 75%);
                            filter: blur(10px);
                            animation: mgbBeamPulse 2.2s ease-in-out infinite alternate;
                        }
                        @keyframes mgbBeamPulse {
                            0% { opacity: 0.72; transform: scale(0.94); }
                            100% { opacity: 1; transform: scale(1.08); }
                        }
                        .mgb-pop-item {
                            position: absolute;
                            font-size: 1.55rem;
                            filter: drop-shadow(0 6px 12px rgba(217, 119, 6, 0.35));
                            animation: mgbFloatItem 2.4s ease-in-out infinite alternate;
                        }
                        .mgb-pop-item:nth-child(2) { left: 16%; top: 34%; animation-delay: 0.1s; font-size: 1.35rem; }
                        .mgb-pop-item:nth-child(3) { left: 45%; top: 10%; animation-delay: 0.35s; font-size: 1.95rem; }
                        .mgb-pop-item:nth-child(4) { right: 14%; top: 30%; animation-delay: 0.6s; font-size: 1.45rem; }
                        .mgb-pop-item:nth-child(5) { left: 30%; top: 52%; animation-delay: 0.8s; font-size: 1.3rem; }
                        .mgb-pop-item:nth-child(6) { right: 28%; top: 50%; animation-delay: 0.45s; font-size: 1.3rem; }
                        @keyframes mgbFloatItem {
                            0% { transform: translateY(4px) rotate(-6deg); }
                            100% { transform: translateY(-10px) rotate(6deg); }
                        }
                        .mgb-rising-note {
                            position: absolute;
                            left: 50%;
                            top: 38%;
                            width: min(220px, 66vw);
                            padding: 14px 16px;
                            border-radius: 16px;
                            background: linear-gradient(160deg, #fffdf8 0%, #fff2ec 100%);
                            border: 2px solid #f59e0b;
                            box-shadow: 0 18px 40px rgba(200, 30, 50, 0.24), 0 0 26px rgba(251, 191, 36, 0.55);
                            text-align: center;
                            z-index: 3;
                            opacity: 0;
                            pointer-events: none;
                            transform: translate(-50%, 16px) scale(0.32) rotate(-4deg);
                            transition: transform 0.72s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.38s ease;
                        }
                        .mgb-rising-note.is-emerging {
                            opacity: 1;
                            z-index: 8;
                            transform: translate(-50%, -138px) scale(0.98) rotate(-2deg);
                        }
                        .mgb-rising-note.is-landing {
                            opacity: 0;
                            z-index: 8;
                            transform: translate(-50%, -30px) scale(1.12) rotate(0deg);
                            transition: transform 0.55s ease, opacity 0.45s ease;
                        }
                        .mgb-prompt {
                            margin-top: 14px;
                            font-size: 0.94rem;
                            font-weight: 700;
                            color: #d97706;
                        }
                        .mgb-reveal-card {
                            display: none;
                            position: relative;
                            z-index: 10;
                            width: 100%;
                            max-width: 420px;
                            margin: 16px auto 0;
                            padding: 24px 26px;
                            border-radius: 26px;
                            background: linear-gradient(155deg, rgba(255, 250, 246, 0.96) 0%, rgba(255, 238, 244, 0.95) 100%);
                            border: 1.5px solid rgba(251, 191, 36, 0.55);
                            box-shadow: 0 20px 44px rgba(159, 18, 57, 0.14), 0 0 28px rgba(251, 191, 36, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.9);
                            backdrop-filter: blur(10px);
                            box-sizing: border-box;
                            overflow: hidden;
                            animation: giftRevealPop 0.65s cubic-bezier(0.22, 1, 0.36, 1);
                        }
                        .mgb-reveal-card::before {
                            content: '';
                            position: absolute;
                            top: 0;
                            left: 0;
                            right: 0;
                            height: 4px;
                            background: linear-gradient(90deg, #e11d48, #fbbf24, #e11d48);
                        }
                        .mgb-emerging-gift {
                            position: absolute;
                            left: 50%;
                            top: 32%;
                            width: min(176px, 50vw);
                            z-index: 5;
                            opacity: 0;
                            pointer-events: none;
                            will-change: transform, opacity;
                            transform: translate3d(-50%, 16px, 0) scale(0.28);
                        }
                        .mgb-emerging-gift.animate {
                            animation: mgbEmergeArc 1.18s cubic-bezier(0.22, 1, 0.36, 1) forwards;
                        }
                        @keyframes mgbEmergeArc {
                            0% {
                                opacity: 0;
                                transform: translate3d(-50%, 18px, 0) scale(0.28) rotate(-3deg);
                            }
                            28% {
                                opacity: 1;
                                transform: translate3d(-50%, -56px, 0) scale(0.84) rotate(0deg);
                            }
                            62% {
                                opacity: 1;
                                transform: translate3d(-50%, -108px, 0) scale(1.04) rotate(0deg);
                            }
                            82% {
                                opacity: 0.92;
                                transform: translate3d(-50%, -96px, 0) scale(1.06) rotate(0deg);
                            }
                            100% {
                                opacity: 0;
                                transform: translate3d(-50%, -48px, 0) scale(1.08) rotate(0deg);
                            }
                        }
                        @keyframes giftRevealPop {
                            0% { transform: translate3d(0, -10px, 0) scale(0.95); opacity: 0; }
                            100% { transform: translate3d(0, 0, 0) scale(1); opacity: 1; }
                        }
                    `;
                }

                const section = d.createElement("section");
                section.id = "magic-gift-section";

                const title = d.createElement("h2");
                title.innerText = "\uD83C\uDF81 " + (isHi ? "\u0916\u093e\u0938 \u0924\u094b\u0939\u092b\u093e" : "Special Gift");
                title.style.cssText = "position: relative; z-index: 12; font-family: 'Great Vibes', cursive; font-size: clamp(1.9rem, 3.2vw, 2.5rem); color: #e83a59; margin: 0 0 12px;";
                section.appendChild(title);

                const giftBox = d.createElement("div");
                giftBox.id = "gift-container";
                giftBox.className = "mgb-box";
                giftBox.setAttribute("role", "button");
                giftBox.setAttribute("tabindex", "0");
                giftBox.setAttribute("aria-label", "Tap to unwrap gift box");
                giftBox.innerHTML = `
                    <img src="/assets/christmas/gift-base-3d.webp" alt="" class="mgb-base" draggable="false">
                    <div class="mgb-burst" aria-hidden="true">
                        <div class="mgb-beam"></div>
                        <span class="mgb-pop-item">✨</span>
                        <span class="mgb-pop-item">🌟</span>
                        <span class="mgb-pop-item">💖</span>
                        <span class="mgb-pop-item">🎁</span>
                        <span class="mgb-pop-item">🎉</span>
                    </div>
                    <img src="/assets/christmas/gift-front-3d.webp" alt="" class="mgb-front" draggable="false">
                    <img src="/assets/christmas/gift-lid-3d.webp" alt="" class="mgb-lid" draggable="false">
                `;
                section.appendChild(giftBox);

                const promptEl = d.createElement("div");
                promptEl.className = "mgb-prompt";
                promptEl.innerText = isHi ? "✨ जादू देखने के लिए गिफ्ट बॉक्स पर टैप करें ✨" : "✨ Tap the Velvet Gift Box to Unwrap ✨";
                section.appendChild(promptEl);

                const giftAudio = d.createElement('audio');
                giftAudio.src = '/assets/sounds/gift-box.mp3';
                giftAudio.volume = 0.5;
                giftAudio.preload = 'auto';
                giftAudio.style.display = 'none';
                d.body.appendChild(giftAudio);

                const revealDiv = d.createElement("div");
                revealDiv.id = "gift-reveal";
                revealDiv.className = "mgb-reveal-card";
                section.appendChild(revealDiv);

                insertSectionBeforeFinal(d, section);
                scrollToElement(d, section);

                const fallbackGiftPhotos = getRandomFallbackPngs(2);
                let validGiftImgs = [];
                const isGeneratedGift = Boolean(
                    (typeof w !== 'undefined' && w.__IS_GENERATED_PAGE__) ||
                    (typeof window !== 'undefined' && window.__IS_GENERATED_PAGE__)
                );
                if (images && Array.isArray(images) && images.length > 0) {
                    if (isGeneratedGift) {
                        const cleaned = images.filter(src => src && typeof src === 'string' && !src.startsWith('blob:'));
                        validGiftImgs = cleaned.length > 0 ? cleaned : [];
                    } else {
                        validGiftImgs = images.filter(src => src && typeof src === 'string' && src.trim() !== '');
                    }
                    if (validGiftImgs.length === 0 && images.length > 0) {
                        validGiftImgs = fallbackGiftPhotos;
                    }
                }

                // Inject emerging preview element inside box (between base z:2 and front z:4)
                const emergingEl = d.createElement('div');
                emergingEl.className = 'mgb-emerging-gift';
                if (validGiftImgs && validGiftImgs.length > 0) {
                    const eImg = d.createElement('img');
                    eImg.src = validGiftImgs[0];
                    eImg.alt = '';
                    eImg.style.cssText = 'width: 100%; height: auto; max-height: 155px; object-fit: contain; border-radius: 14px; border: 3px solid #fbbf24; box-shadow: 0 14px 32px rgba(0,0,0,0.28), 0 0 22px rgba(251,191,36,0.55); background: #fff; display: block;';
                    eImg.onerror = () => { eImg.onerror = null; eImg.src = fallbackGiftPhotos[0]; };
                    emergingEl.appendChild(eImg);
                } else {
                    emergingEl.innerHTML = `<div style="padding: 12px 14px; border-radius: 14px; background: linear-gradient(160deg,#fffdf8,#fff2ec); border: 2px solid #f59e0b; box-shadow: 0 14px 30px rgba(200,30,50,0.22), 0 0 22px rgba(251,191,36,0.5); font-family: 'Great Vibes', cursive; font-size: 1.25rem; color: #be123c;">✨ 🎁 ✨</div>`;
                }
                const frontImgEl = giftBox.querySelector('.mgb-front');
                if (frontImgEl) giftBox.insertBefore(emergingEl, frontImgEl);
                else giftBox.appendChild(emergingEl);

                let opened = false;
                const handleOpen = () => {
                    if (opened) return;
                    opened = true;
                    giftAudio.currentTime = 0;
                    giftAudio.play().catch(e => console.log('Gift audio failed:', e));

                    giftBox.classList.add('open');
                    promptEl.style.display = 'none';

                    // Single continuous GPU-composited arc out of the box
                    requestAnimationFrame(() => {
                        setTimeout(() => emergingEl.classList.add('animate'), 140);
                    });
                    setTimeout(() => { emergingEl.style.display = 'none'; }, 1360);

                    if (validGiftImgs && validGiftImgs.length > 0) {
                        const gallery = d.createElement("div");
                        gallery.style.cssText = "display: flex; flex-wrap: wrap; gap: 16px; justify-content: center;";
                        validGiftImgs.forEach((src, gIdx) => {
                            const img = d.createElement("img");
                            img.src = src;
                            img.style.cssText = "width: 100%; max-width: 260px; height: auto; max-height: 300px; object-fit: contain; border-radius: 16px; border: 3px solid #fbbf24; box-shadow: 0 10px 24px rgba(0,0,0,0.16); background: rgba(255,255,255,0.8);";
                            img.onerror = () => { img.onerror = null; img.src = fallbackGiftPhotos[gIdx % fallbackGiftPhotos.length]; };
                            gallery.appendChild(img);
                        });
                        revealDiv.appendChild(gallery);
                    } else {
                        const msg = d.createElement("p");
                        const defGift = (window.translations && window.translations[lang]?.defaultGiftBoxOpen);
                        const defStr = typeof defGift === 'function' ? defGift((window.getEventData ? window.getEventData() : {}).event) : (defGift || "🎁 A special gift for you 🎁");
                        msg.innerText = customText || defStr;
                        msg.style.cssText = "font-size: 1.75rem; color: #be123c; font-family: 'Great Vibes', cursive; margin: 0;";
                        revealDiv.appendChild(msg);
                    }

                    setTimeout(() => {
                        revealDiv.style.display = "block";
                        const fireConfetti = window.canvasConfetti || window.confetti;
                        if (typeof fireConfetti === 'function') fireConfetti({ particleCount: 150, spread: 80, origin: { y: 0.7 } });
                    }, 920);
                };

                promptEl.style.cursor = "pointer";
                promptEl.addEventListener("click", handleOpen);
                giftBox.addEventListener("click", handleOpen);
                giftBox.addEventListener("keydown", (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpen();
                    }
                });
                return {};
            },
            disable(d) {
                d?.getElementById("magic-gift-section")?.remove();
            }
        },

        textFormation: {
            enable(d, w, userName, customText) {
                this.disable(d);
                if (d.getElementById("magic-typing-card")) return;
                const card = d.createElement("div");
                card.id = "magic-typing-card";
                card.style.cssText = "position:fixed; bottom:20px; left:20px; right:20px; background:rgba(255,255,255,0.15); backdrop-filter:blur(15px); -webkit-backdrop-filter:blur(15px); color:white; text-align:center; padding:20px; font-size:1.4rem; font-weight:bold; z-index:2147483800; border-radius:24px; border:1px solid rgba(255,255,255,0.2); box-shadow:0 15px 35px rgba(0,0,0,0.4); font-family:'Poppins', sans-serif; opacity:0; transition:opacity 1s;";
                d.body.appendChild(card);

                const lang = window.currentLang || 'en';
                const trans = (window.translations && window.translations[lang]) ? window.translations[lang] : {};
                const evData = window.getEventData ? window.getEventData() : { event: 'birthday' };
                const getDef = () => {
                    const def = trans.defaultTextFormation;
                    return typeof def === 'function' ? def(evData.event) : (def || "You are magic!");
                };
                const msg = customText || getDef();
                let idx = 0;

                // Trigger sequence after welcome screen completes (or after short delay if no welcome screen)
                const startSequence = () => {
                    if (!card.isConnected) return;
                    card.style.opacity = "1";
                    let typingCardStopped = false;
                    const stopCardTypingAudio = () => {
                        typingCardStopped = true;
                        const a = d.getElementById('magic-text-formation-audio');
                        if (a) { a.pause(); a.currentTime = 0; a.remove(); }
                    };
                    const audio = d.createElement('audio');
                    audio.id = 'magic-text-formation-audio';
                    audio.src = '/assets/sounds/typing.mp3';
                    audio.loop = true;
                    audio.volume = 0.5;
                    audio.preload = 'auto';
                    d.body.appendChild(audio);
                    audio.addEventListener('canplay', () => {
                        const p = audio.play();
                        if (p && typeof p.then === 'function') {
                            p.then(() => { if (typingCardStopped || !card.isConnected) stopCardTypingAudio(); }).catch(() => { });
                        }
                        const iv = setInterval(() => {
                            if (!card.isConnected) {
                                clearInterval(iv);
                                stopCardTypingAudio();
                                return;
                            }
                            if (idx <= msg.length) {
                                card.innerHTML = msg.substring(0, idx) + (idx % 2 === 0 ? "█" : " ");
                                idx++;
                                if (idx > msg.length) {
                                    clearInterval(iv);
                                    card.textContent = msg;
                                    stopCardTypingAudio();
                                    setTimeout(() => {
                                        if (card.parentNode) {
                                            card.style.opacity = "0";
                                            setTimeout(() => card.remove(), 1000);
                                        }
                                    }, 6000);
                                }
                            } else {
                                clearInterval(iv);
                                stopCardTypingAudio();
                                setTimeout(() => {
                                    if (card.parentNode) {
                                        card.style.opacity = "0";
                                        setTimeout(() => card.remove(), 1000);
                                    }
                                }, 6000);
                            }
                        }, 70);
                        card._typingInterval = iv;
                    }, { once: true });
                };

                const welcomeEl = d.getElementById("magic-welcome-typing-root");
                if (welcomeEl) {
                    const onWelcomeDone = () => {
                        window.removeEventListener('welcomeTypingFinished', onWelcomeDone);
                        if (w && w !== window) w.removeEventListener('welcomeTypingFinished', onWelcomeDone);
                        if (d && typeof d.removeEventListener === 'function') d.removeEventListener('welcomeTypingFinished', onWelcomeDone);
                        card._delayTimeout = setTimeout(startSequence, 1200);
                    };
                    window.addEventListener('welcomeTypingFinished', onWelcomeDone);
                    if (w && w !== window) w.addEventListener('welcomeTypingFinished', onWelcomeDone);
                    if (d && typeof d.addEventListener === 'function') d.addEventListener('welcomeTypingFinished', onWelcomeDone);
                    // Fallback in case event is missed
                    card._delayTimeout = setTimeout(startSequence, 11000);
                } else {
                    card._delayTimeout = setTimeout(startSequence, 3500);
                }

                return { cleanup: () => this.disable(d) };
            },
            disable(d) {
                const card = d?.getElementById("magic-typing-card");
                if (card) {
                    if (card._typingInterval) clearInterval(card._typingInterval);
                    if (card._delayTimeout) clearTimeout(card._delayTimeout);
                    card.remove();
                }
                const audio = d?.getElementById('magic-text-formation-audio');
                if (audio) {
                    audio.pause();
                    audio.remove();
                }
            }
        },

        scratchReveal: {
            enable(d, w, userName, customText, images) {
                if (d.getElementById("magic-scratch-section")) return;
                const section = d.createElement("section"); section.id = "magic-scratch-section"; section.style.cssText = "padding: clamp(20px, 3vw, 32px) clamp(16px, 2.5vw, 24px); background: rgba(0,0,0,0.05); border-radius: clamp(20px, 2.5vw, 32px); margin: clamp(1.5rem, 2.5vw, 2.2rem) auto; width: 92%; max-width: 560px; box-sizing: border-box; align-self: center;";
                const title = d.createElement("h2"); title.innerText = "\uD83C\uDFAB " + (window.currentLang === 'hi' ? "\u0938\u094d\u0915\u094d\u0930\u0948\u091a \u0915\u093e\u0930\u094d\u0921" : "Scratch Cards"); title.style.fontFamily = "'Great Vibes', cursive"; title.style.fontSize = "clamp(1.8rem, 3vw, 2.4rem)"; title.style.textAlign = "center"; title.style.color = "#ffa500";
                const lang = window.currentLang || 'en';
                const trans = (window.translations && window.translations[lang]) ? window.translations[lang] : {};
                const evData = window.getEventData ? window.getEventData() : { event: 'birthday' };
                section.appendChild(title); const grid = d.createElement("div"); grid.style.cssText = "display: flex; flex-wrap: wrap; gap: 30px; justify-content: center; margin-top: 20px;";
                section.appendChild(grid); insertSectionBeforeFinal(d, section); scrollToElement(d, section);
                const fallbackScratchPhotos = getRandomFallbackPngs(2);
                let validScratchImages = [];
                const isGeneratedScratch = Boolean(
                    (typeof w !== 'undefined' && w.__IS_GENERATED_PAGE__) ||
                    (typeof window !== 'undefined' && window.__IS_GENERATED_PAGE__)
                );
                if (images && Array.isArray(images) && images.length > 0) {
                    if (isGeneratedScratch) {
                        const cleaned = images.filter(src => src && typeof src === 'string' && !src.startsWith('blob:'));
                        validScratchImages = cleaned.length > 0 ? cleaned : [];
                    } else {
                        validScratchImages = images.filter(src => src && typeof src === 'string' && src.trim() !== '');
                    }
                    if (validScratchImages.length === 0 && images.length > 0) {
                        validScratchImages = fallbackScratchPhotos;
                    }
                }

                const hasImages = validScratchImages && validScratchImages.length > 0;
                const getDef = () => {
                    const def = trans.defaultScratchReveal;
                    return typeof def === 'function' ? def(evData.event) : (def || "You're a Star!");
                };
                const contentItems = hasImages ? validScratchImages : [customText || getDef()];
                contentItems.forEach((item, idx) => {
                    const cardDiv = d.createElement("div");
                    cardDiv.className = "magic-scratch-card";
                    cardDiv.style.cssText = "width: clamp(240px, 26vw, 300px); height: clamp(240px, 26vw, 300px); background: #1a1025; border-radius: 20px; box-shadow: 0 10px 20px rgba(0,0,0,0.3); position: relative; overflow: hidden; transition: width 0.3s, height 0.3s;";
                    const canvas = d.createElement("canvas"); canvas.width = 500; canvas.height = 500; canvas.style.cssText = "width:100%; height:100%; cursor: pointer; display: block; position:absolute; top:0; left:0; z-index:2;";
                    const bgContent = d.createElement("div"); bgContent.style.cssText = "position:absolute; inset:0; z-index:1; display:flex; align-items:center; justify-content:center; background:#1a1025; padding:15px; text-align:center; overflow:hidden;";
                    if (hasImages) {
                        const img = d.createElement("img");
                        img.src = item;
                        img.onerror = () => { img.onerror = null; img.src = fallbackScratchPhotos[idx % fallbackScratchPhotos.length]; };
                        img.style.cssText = "width:100%; height:100%; object-fit:cover; border-radius:10px;";
                        bgContent.appendChild(img);
                    }
                    else { const p = d.createElement("p"); p.innerText = item; p.style.cssText = "color:#fff; font-size:18px; font-weight:bold; font-family:'Poppins', sans-serif;"; bgContent.appendChild(p); }
                    cardDiv.appendChild(bgContent); cardDiv.appendChild(canvas);
                    const audio = d.createElement('audio'); audio.src = '/assets/sounds/scratch.mp3'; audio.preload = 'auto'; audio.loop = true; audio.volume = 0.3; cardDiv.appendChild(audio);
                    const ctx = canvas.getContext("2d", { willReadFrequently: true });
                    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height); grad.addColorStop(0, "#ff6ec7"); grad.addColorStop(0.5, "#ff9a44"); grad.addColorStop(1, "#7873f5");
                    ctx.fillStyle = grad; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = "#ffffff20";
                    for (let i = 0; i < 50; i++) { ctx.beginPath(); ctx.arc(Math.random() * canvas.width, Math.random() * canvas.height, 20, 0, 2 * Math.PI); ctx.fill(); }
                    ctx.fillStyle = "#fff"; ctx.font = "bold 40px Poppins"; ctx.textAlign = "center"; ctx.fillText("SCRATCH ME!", canvas.width / 2, canvas.height / 2 + 15);
                    let scratched = false, drawing = false, lastX = 0, lastY = 0, audioPlaying = false;
                    const scratch = (x, y) => {
                        ctx.globalCompositeOperation = "destination-out"; ctx.lineWidth = 80; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(lastX, lastY); ctx.lineTo(x, y); ctx.stroke(); lastX = x; lastY = y;
                        if (!scratched) {
                            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data; let transparent = 0; for (let i = 3; i < imgData.length; i += 4) if (imgData[i] === 0) transparent++;
                            if (transparent / (canvas.width * canvas.height) > 0.6) { scratched = true; audio.pause(); audioPlaying = false; canvas.style.transition = "opacity 0.6s"; canvas.style.opacity = "0"; setTimeout(() => canvas.remove(), 600); }
                        }
                    };
                    const onStart = (e) => {
                        e.preventDefault(); drawing = true; const rect = canvas.getBoundingClientRect(); const sx = canvas.width / rect.width, sy = canvas.height / rect.height;
                        if (e.touches) { lastX = (e.touches[0].clientX - rect.left) * sx; lastY = (e.touches[0].clientY - rect.top) * sy; } else { lastX = (e.clientX - rect.left) * sx; lastY = (e.clientY - rect.top) * sy; }
                        audioPlaying = false;
                    };
                    const onMove = (e) => {
                        if (!drawing || scratched) return; const rect = canvas.getBoundingClientRect(); const sx = canvas.width / rect.width, sy = canvas.height / rect.height;
                        let cx, cy; if (e.touches) { cx = (e.touches[0].clientX - rect.left) * sx; cy = (e.touches[0].clientY - rect.top) * sy; } else { cx = (e.clientX - rect.left) * sx; cy = (e.clientY - rect.top) * sy; }
                        if (!audioPlaying) { audio.play().catch(e => { }); audioPlaying = true; }
                        scratch(cx, cy);
                    };
                    canvas.addEventListener("mousedown", onStart); w.addEventListener("mouseup", () => { drawing = false; audio.pause(); audioPlaying = false; }); canvas.addEventListener("mousemove", onMove);
                    canvas.addEventListener("touchstart", onStart); canvas.addEventListener("touchend", () => { drawing = false; audio.pause(); audioPlaying = false; }); canvas.addEventListener("touchmove", onMove);
                    grid.appendChild(cardDiv);
                }); return {};
            },
            disable(d) { d?.getElementById("magic-scratch-section")?.remove(); }
        },

        memoryTimeline: {
            enable(d, w, userName, customText, images) {
                if (d.getElementById("magic-timeline-section")) return;
                const section = d.createElement("section");
                section.id = "magic-timeline-section";
                section.className = "magic-timeline-section";
                section.style.cssText = "padding: clamp(2rem, 3.5vw, 3rem) 0; background: rgba(0,0,0,0.03); border-radius: clamp(24px, 3vw, 36px); margin: clamp(1.5rem, 2.5vw, 2.2rem) auto; width: 92%; max-width: 680px; box-sizing: border-box; align-self: center; overflow: visible; position: relative;";
                const title = d.createElement("h2"); title.innerText = "\uD83D\uDCDC " + (window.currentLang === 'hi' ? "\u092f\u093e\u0926\u094b\u0902 \u0915\u0940 \u091f\u093e\u0907\u092e\u0932\u093e\u0907\u0928" : "Memory Timeline"); title.style.fontFamily = "'Great Vibes', cursive"; title.style.fontSize = "clamp(1.8rem, 3vw, 2.5rem)"; title.style.textAlign = "center"; title.style.color = "#c0a080";
                const lang = window.currentLang || 'en';
                const trans = (window.translations && window.translations[lang]) ? window.translations[lang] : {};
                const evData = window.getEventData ? window.getEventData() : { event: 'birthday' };
                const wrap = d.createElement("div");
                wrap.className = "magic-timeline-wrap";
                wrap.style.cssText = "overflow-x: auto; display: flex; gap: 25px; padding: 25px 20px; width: 100%; box-sizing: border-box; scroll-snap-type: x mandatory; -webkit-overflow-scrolling: touch; scrollbar-width: thin; scrollbar-color: #7b5df6 rgba(0,0,0,0.1);";
                // Add custom scrollbar styles for webkit browsers
                if (!d.getElementById('magic-timeline-scrollbar-styles')) {
                    const scrollbarStyle = d.createElement('style');
                    scrollbarStyle.id = 'magic-timeline-scrollbar-styles';
                    scrollbarStyle.textContent = `
                    .magic-timeline-wrap::-webkit-scrollbar {
                        height: 12px;
                        display: block !important;
                    }
                    .magic-timeline-wrap::-webkit-scrollbar-track {
                        background: rgba(0,0,0,0.08);
                        border-radius: 10px;
                        margin: 0 20px;
                    }
                    .magic-timeline-wrap::-webkit-scrollbar-thumb {
                        background: linear-gradient(90deg, #7b5df6, #ff7a2f);
                        border-radius: 10px;
                        border: 3px solid rgba(255,255,255,0.8);
                        background-clip: padding-box;
                    }
                    @media (max-width: 640px) {
                        .magic-timeline-section {
                            margin: 2rem 0 !important;
                            border-radius: 0 !important;
                            padding: 2rem 0.5rem !important;
                        }
                        .magic-timeline-wrap {
                            gap: 15px !important;
                            padding: 20px 10px !important;
                        }
                        .magic-timeline-card {
                            min-width: 200px !important;
                            padding: 15px !important;
                        }
                    }
                `;
                    (d.head || d.body)?.appendChild(scrollbarStyle);
                }
                section.appendChild(title); section.appendChild(wrap); insertSectionBeforeFinal(d, section); scrollToElement(d, section);
                const getDef = () => {
                    const def = trans.defaultMemoryTimeline;
                    return typeof def === 'function' ? def(evData.event) : (def || "Memories");
                };
                const defaultMilestones = getDef().split(',').map(s => s.trim()).filter(Boolean);
                const rawMilestones = customText ? customText.split(',').map(s => s.trim()).filter(Boolean) : defaultMilestones;
                const imgList = Array.isArray(images) ? images : [];
                const totalCards = Math.max(rawMilestones.length, imgList.length);
                const fallbackTimelinePhotos = getRandomFallbackPngs(totalCards || 4);

                const openTimelineLightbox = (startIdx, cardEntries) => {
                    const oldLb = d.getElementById('magic-timeline-lightbox');
                    if (oldLb) oldLb.remove();
                    let curIdx = startIdx;

                    if (!d.getElementById('magic-timeline-lightbox-styles')) {
                        const lbSt = d.createElement('style');
                        lbSt.id = 'magic-timeline-lightbox-styles';
                        lbSt.textContent = `
                            #magic-timeline-lightbox {
                                position: fixed; inset: 0; z-index: 2147483647;
                                background: rgba(10, 6, 18, 0.92);
                                backdrop-filter: blur(12px);
                                display: flex; flex-direction: column;
                                align-items: center; justify-content: center;
                                padding: 16px; box-sizing: border-box;
                                user-select: none;
                            }
                            .mtl-nav-btn {
                                width: 46px !important; height: 46px !important; min-width: 46px !important;
                                padding: 0 !important; margin: 0 !important; flex: 0 0 46px !important;
                                border-radius: 50% !important;
                                border: 1.5px solid rgba(255,255,255,0.45) !important;
                                background: rgba(20, 14, 34, 0.82) !important;
                                backdrop-filter: blur(8px);
                                color: #ffffff !important; cursor: pointer;
                                font-family: Arial, Helvetica, sans-serif !important;
                                font-size: 24px !important; font-weight: 700 !important; line-height: 1 !important;
                                display: inline-flex !important; align-items: center !important; justify-content: center !important;
                                box-shadow: 0 6px 20px rgba(0,0,0,0.45) !important;
                                transition: transform 0.16s ease, background 0.16s ease;
                                -webkit-tap-highlight-color: transparent;
                            }
                            .mtl-nav-btn:hover { background: rgba(123, 93, 246, 0.85); transform: scale(1.08); }
                            .mtl-nav-btn:active { transform: scale(0.94); }
                            .mtl-side-prev { position: fixed; left: 18px; top: 50%; transform: translateY(-50%); z-index: 3; }
                            .mtl-side-prev:hover { transform: translateY(-50%) scale(1.08); }
                            .mtl-side-next { position: fixed; right: 18px; top: 50%; transform: translateY(-50%); z-index: 3; }
                            .mtl-side-next:hover { transform: translateY(-50%) scale(1.08); }
                            .mtl-mobile-bar { display: none; align-items: center; justify-content: center; gap: 18px; margin-top: 12px; }
                            .mtl-counter {
                                font-size: 0.84rem; font-weight: 800; color: rgba(255,255,255,0.9);
                                background: rgba(255,255,255,0.14); padding: 5px 14px; border-radius: 999px;
                                letter-spacing: 0.5px;
                            }
                            @media (max-width: 639px) {
                                .mtl-side-prev, .mtl-side-next { display: none !important; }
                                .mtl-mobile-bar { display: flex !important; }
                            }
                        `;
                        (d.head || d.body)?.appendChild(lbSt);
                    }

                    const lb = d.createElement('div');
                    lb.id = 'magic-timeline-lightbox';

                    const prevIcon = '&#8249;';
                    const nextIcon = '&#8250;';

                    lb.innerHTML = `
                        <button type="button" id="mtl-close" class="mtl-nav-btn" aria-label="Close" style="position:fixed; top:16px; right:16px; width:44px !important; height:44px !important; min-width:44px !important; z-index:4; font-size:24px !important;">&times;</button>
                        ${cardEntries.length > 1 ? `<button type="button" class="mtl-nav-btn mtl-side-prev" data-mtl-prev aria-label="Previous">${prevIcon}</button>` : ''}
                        <div style="display:flex; align-items:center; justify-content:center; max-width:calc(100vw - 32px); max-height:74vh;">
                            <img id="mtl-img" src="" alt="" style="max-width:min(90vw, 960px); max-height:74vh; width:auto; height:auto; object-fit:contain; border-radius:16px; box-shadow:0 16px 48px rgba(0,0,0,0.55); border:3px solid rgba(255,255,255,0.88);"/>
                        </div>
                        ${cardEntries.length > 1 ? `<button type="button" class="mtl-nav-btn mtl-side-next" data-mtl-next aria-label="Next">${nextIcon}</button>` : ''}
                        <div id="mtl-caption" style="margin-top:12px; color:#fff; font-size:1.02rem; font-weight:700; text-align:center; text-shadow:0 2px 8px rgba(0,0,0,0.5);"></div>
                        ${cardEntries.length > 1 ? `
                            <div class="mtl-mobile-bar">
                                <button type="button" class="mtl-nav-btn" data-mtl-prev aria-label="Previous">${prevIcon}</button>
                                <span class="mtl-counter" id="mtl-counter-mob"></span>
                                <button type="button" class="mtl-nav-btn" data-mtl-next aria-label="Next">${nextIcon}</button>
                            </div>
                        ` : ''}
                    `;

                    const lbImg = lb.querySelector('#mtl-img');
                    const lbCap = lb.querySelector('#mtl-caption');
                    const mobCounter = lb.querySelector('#mtl-counter-mob');
                    const renderSlide = () => {
                        const entry = cardEntries[curIdx];
                        if (!entry) return;
                        lbImg.src = entry.src;
                        lbCap.textContent = entry.caption ? `✨ ${entry.caption} ✨` : '';
                        if (mobCounter) mobCounter.textContent = `${curIdx + 1} / ${cardEntries.length}`;
                    };
                    renderSlide();

                    const goPrev = (ev) => { if (ev) ev.stopPropagation(); curIdx = (curIdx - 1 + cardEntries.length) % cardEntries.length; renderSlide(); };
                    const goNext = (ev) => { if (ev) ev.stopPropagation(); curIdx = (curIdx + 1) % cardEntries.length; renderSlide(); };

                    const onKeyDown = (ev) => {
                        if (!d.body.contains(lb)) { (w || window).removeEventListener('keydown', onKeyDown); return; }
                        if (ev.key === 'Escape') closeLb();
                        else if (ev.key === 'ArrowLeft' && cardEntries.length > 1) goPrev();
                        else if (ev.key === 'ArrowRight' && cardEntries.length > 1) goNext();
                    };
                    const closeLb = () => {
                        (w || window).removeEventListener('keydown', onKeyDown);
                        lb.remove();
                    };

                    lb.querySelector('#mtl-close').onclick = closeLb;
                    lb.onclick = (ev) => { if (ev.target === lb) closeLb(); };
                    lb.querySelectorAll('[data-mtl-prev]').forEach(b => { b.onclick = goPrev; });
                    lb.querySelectorAll('[data-mtl-next]').forEach(b => { b.onclick = goNext; });

                    // Touch swipe support on mobile
                    let touchStartX = 0;
                    lbImg.addEventListener('touchstart', (ev) => { touchStartX = ev.changedTouches[0].clientX; }, { passive: true });
                    lbImg.addEventListener('touchend', (ev) => {
                        if (cardEntries.length <= 1) return;
                        const dx = ev.changedTouches[0].clientX - touchStartX;
                        if (Math.abs(dx) > 40) { if (dx > 0) goPrev(); else goNext(); }
                    }, { passive: true });

                    (w || window).addEventListener('keydown', onKeyDown);
                    d.body.appendChild(lb);
                };

                const photoEntries = [];
                for (let i = 0; i < totalCards; i++) {
                    const fallbackCaption = rawMilestones.length > 0 ? rawMilestones[rawMilestones.length - 1] : (defaultMilestones[i] || (lang === 'hi' ? `यादें #${i + 1}` : `Memory #${i + 1}`));
                    const m = rawMilestones[i] || fallbackCaption;
                    const card = d.createElement("div");
                    card.className = "magic-timeline-card";
                    card.style.cssText = "min-width: clamp(240px, 24vw, 320px); max-width: 340px; flex-shrink: 0; background: linear-gradient(145deg,#fffbf0,#ffe0c0); border-radius: 32px; padding: clamp(20px, 2.5vw, 32px); text-align: center; scroll-snap-align: center; color: #5a2e1e; box-shadow: 0 10px 25px rgba(0,0,0,0.15); border: 1px solid rgba(0,0,0,0.05); transition: all 0.3s; align-self: flex-start;";
                    card.innerHTML = `<strong style="font-size:1.3rem; display:block; margin-bottom:8px;">✨ ${escapeHtml(m)} ✨</strong><span style="font-size:0.95rem; opacity:0.8;">❤️ ${escapeHtml(userName)}</span>`;

                    let rawSrc = imgList[i];
                    if (rawSrc && typeof rawSrc === 'string' && rawSrc.startsWith('blob:') && typeof window !== 'undefined' && window.__IS_GENERATED_PAGE__) {
                        rawSrc = fallbackTimelinePhotos[i % fallbackTimelinePhotos.length];
                    }
                    if (rawSrc) {
                        const photoIdx = photoEntries.length;
                        photoEntries.push({ src: rawSrc, caption: m });
                        const img = d.createElement("img");
                        img.src = rawSrc;
                        img.title = lang === 'hi' ? 'पूरी तस्वीर देखने के लिए क्लिक करें' : 'Click to view full photo';
                        img.onerror = () => {
                            img.onerror = null;
                            const fb = fallbackTimelinePhotos[i % fallbackTimelinePhotos.length];
                            img.src = fb;
                            photoEntries[photoIdx].src = fb;
                        };
                        img.style.cssText = "width: 100%; height: auto; max-height: 360px; object-fit: contain; display: block; background: rgba(255,255,255,0.6); border-radius: 20px; margin-top: 15px; border: 4px solid #fff; box-shadow: 0 5px 15px rgba(0,0,0,0.1); cursor: zoom-in; transition: transform 0.2s ease;";
                        img.onmouseenter = () => { img.style.transform = "scale(1.02)"; };
                        img.onmouseleave = () => { img.style.transform = "scale(1)"; };
                        img.onclick = (ev) => {
                            ev.stopPropagation();
                            openTimelineLightbox(photoIdx, photoEntries);
                        };
                        card.appendChild(img);
                    }
                    wrap.appendChild(card);
                }
                return {};
            },
            disable(d) {
                d?.getElementById("magic-timeline-section")?.remove();
                d?.getElementById("magic-timeline-lightbox")?.remove();
            }
        },

        heartsOnScroll: {
            enable(d, w, ce) {
                this.disable(d, w);
                const isEmoji = (s) => /\p{Emoji_Presentation}/u.test(s) || /\p{Emoji}\uFE0F/u.test(s);
                const emoji = (ce && ce.length && isEmoji(ce)) ? Array.from(ce)[0] : "\uD83D\uDC96";
                const c = d.createElement("div"); c.id = "magic-heart-scroll"; c.style.cssText = "position:fixed; inset:0; pointer-events:none; z-index:2147483400;";
                d.body.appendChild(c);
                const createHeart = () => {
                    const h = d.createElement("div"); h.innerHTML = emoji; const left = Math.random() * 100; const size = 20 + Math.random() * 18; const duration = 2 + Math.random() * 3;
                    h.style.cssText = `position:absolute; left:${left}%; top:-20px; font-size:${size}px; animation:magicHeartFall ${duration}s linear forwards; transform: rotate(${Math.random() * 20 - 10}deg);`;
                    c.appendChild(h); setTimeout(() => h.remove(), duration * 1000);
                };
                const startRain = () => { for (let i = 0; i < 25; i++) setTimeout(createHeart, i * 80); };
                let scrollTimeout; const fn = () => { if (scrollTimeout) clearTimeout(scrollTimeout); scrollTimeout = setTimeout(startRain, 50); };
                (w || window).addEventListener("scroll", fn, { passive: true });
                c._scrollHandler = fn;
                if (!d.querySelector("#magic-heart-style")) { const s = d.createElement("style"); s.id = "magic-heart-style"; s.textContent = `@keyframes magicHeartFall{to{transform:translateY(110vh) rotate(25deg); opacity:0;}}`; d.head.appendChild(s); }
                return {
                    listeners: [{ target: (w || window), type: "scroll", handler: fn }],
                    cleanup: () => (w || window).removeEventListener("scroll", fn)
                };
            },
            disable(d, w) {
                const el = d?.getElementById("magic-heart-scroll");
                if (el && el._scrollHandler) (w || window).removeEventListener("scroll", el._scrollHandler);
                el?.remove();
            }
        },

        oldPaperLetter: {
            enable(d, w, userName, customText) {
                if (d.getElementById("magic-old-letter-envelope")) return;
                let used = false;
                const audio = d.createElement('audio');
                audio.id = 'letterClickAudio';
                audio.src = '/assets/sounds/letter-click.mp3';
                audio.preload = 'auto';
                audio.style.display = 'none';
                d.body.appendChild(audio);

                const env = d.createElement("div");
                env.id = "magic-old-letter-envelope";
                env.innerHTML = "\u2709\uFE0F";
                env.style.cssText = "position:fixed; bottom:25px; left:25px; font-size:55px; cursor:pointer; z-index:1000; background:#fff; border-radius:50%; width:75px; height:75px; display:flex; align-items:center; justify-content:center; box-shadow:0 10px 30px rgba(0,0,0,0.4); transition:0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); border: 2px solid #ffd700; opacity:0; visibility:hidden; pointer-events:none;";
                env.onmouseenter = () => env.style.transform = "scale(1.15) rotate(5deg)";
                env.onmouseleave = () => env.style.transform = "scale(1)";

                const showEnvelope = () => {
                    if (!d || !d.body) return;
                    if (!d.getElementById("magic-old-letter-envelope")) {
                        d.body.appendChild(env);
                    }
                    env.style.opacity = "1";
                    env.style.visibility = "visible";
                    env.style.pointerEvents = "auto";
                };

                // Check if curtains or lock or countdown overlays are currently blocking
                const curtain = d.getElementById("magic-curtain-reveal-root");
                const lock = d.getElementById("lock-overlay");
                const countdown = d.getElementById("magic-countdown-overlay");
                const welcome = d.getElementById("magic-welcome-typing-root");

                const isCurtainBlocking = !!curtain;
                const isLockBlocking = !!lock;
                const isCountdownBlocking = !!countdown;

                if (isCurtainBlocking || isLockBlocking || isCountdownBlocking) {
                    // Append in hidden state
                    d.body.appendChild(env);

                    const onStageProgress = () => {
                        const cur = d.getElementById("magic-curtain-reveal-root");
                        const lk = d.getElementById("lock-overlay");
                        const cd = d.getElementById("magic-countdown-overlay");
                        if (cur || lk || cd) {
                            return; // still blocked
                        }
                        window.oldPaperLetterTimeout = setTimeout(showEnvelope, 1500);
                    };

                    if (w && typeof w.addEventListener === 'function') {
                        w.addEventListener('curtainOpened', onStageProgress);
                        w.addEventListener('lockUnlocked', onStageProgress);
                        w.addEventListener('countdownFinished', onStageProgress);
                    }
                    if (d && typeof d.addEventListener === 'function') {
                        d.addEventListener('curtainOpened', onStageProgress);
                        d.addEventListener('lockUnlocked', onStageProgress);
                        d.addEventListener('countdownFinished', onStageProgress);
                    }
                } else if (welcome) {
                    d.body.appendChild(env);
                    const onWelcomeDone = () => {
                        window.oldPaperLetterTimeout = setTimeout(showEnvelope, 1000);
                    };
                    if (w && typeof w.addEventListener === 'function') w.addEventListener('welcomeTypingFinished', onWelcomeDone);
                    if (d && typeof d.addEventListener === 'function') d.addEventListener('welcomeTypingFinished', onWelcomeDone);
                    window.oldPaperLetterTimeout = setTimeout(showEnvelope, 3500);
                } else {
                    // No blocking overlay, show immediately
                    showEnvelope();
                }
                if (!d.getElementById('magic-letter-modal-styles')) {
                    const ls = d.createElement('style');
                    ls.id = 'magic-letter-modal-styles';
                    ls.textContent = `
                        #magic-letter-modal {
                            position: fixed;
                            inset: 0;
                            background: rgba(12, 8, 6, 0.84);
                            backdrop-filter: blur(10px);
                            -webkit-backdrop-filter: blur(10px);
                            z-index: 2147484100;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            visibility: hidden;
                            opacity: 0;
                            transition: opacity 0.35s ease, visibility 0.35s ease;
                            padding: clamp(12px, 3vw, 24px);
                            box-sizing: border-box;
                        }
                        #magic-letter-modal .magic-letter-card {
                            background: #fdf5e6;
                            background-image: radial-gradient(#eadcb8 1px, transparent 0);
                            background-size: 20px 20px;
                            border-radius: 18px;
                            padding: 0;
                            max-width: 560px;
                            width: 100%;
                            max-height: calc(100vh - 28px);
                            max-height: calc(100dvh - 28px);
                            display: flex;
                            flex-direction: column;
                            overflow: hidden;
                            box-sizing: border-box;
                            box-shadow: 0 30px 65px rgba(0, 0, 0, 0.65);
                            border: 8px double #d2b48c;
                            color: #4a2f27;
                            position: relative;
                            transform: translateY(24px);
                            transition: transform 0.38s cubic-bezier(0.16, 1, 0.3, 1);
                        }
                        .magic-letter-header {
                            flex-shrink: 0;
                            display: flex;
                            align-items: center;
                            justify-content: space-between;
                            gap: 12px;
                            padding: 13px clamp(16px, 4vw, 28px) 10px;
                            border-bottom: 1px dashed rgba(139, 69, 19, 0.22);
                            background: rgba(253, 245, 230, 0.94);
                        }
                        .magic-letter-heading {
                            display: inline-flex;
                            align-items: center;
                            gap: 8px;
                            font-family: 'Great Vibes', 'Georgia', cursive, serif;
                            font-size: clamp(1.45rem, 3.8vw, 1.95rem);
                            font-weight: 400;
                            color: #6d3b1a;
                            line-height: 1.15;
                            margin: 0;
                        }
                        .magic-letter-close-x {
                            width: 34px;
                            height: 34px;
                            border-radius: 50%;
                            border: 1px solid rgba(139, 69, 19, 0.24);
                            background: rgba(139, 69, 19, 0.08);
                            color: #5d4037;
                            font-size: 18px;
                            line-height: 1;
                            cursor: pointer;
                            display: inline-flex;
                            align-items: center;
                            justify-content: center;
                            flex-shrink: 0;
                            transition: background 0.2s, transform 0.2s;
                        }
                        .magic-letter-close-x:hover {
                            background: rgba(139, 69, 19, 0.16);
                            transform: scale(1.06);
                        }
                        .magic-letter-body {
                            flex: 1 1 auto;
                            min-height: 0;
                            overflow-y: auto;
                            overflow-x: hidden;
                            -webkit-overflow-scrolling: touch;
                            overscroll-behavior: contain;
                            padding: clamp(16px, 3.5vw, 28px) clamp(18px, 4.5vw, 34px);
                            box-sizing: border-box;
                            color: #422820;
                            scrollbar-width: thin;
                            scrollbar-color: rgba(139, 69, 19, 0.35) rgba(139, 69, 19, 0.08);
                        }
                        .magic-letter-body::-webkit-scrollbar {
                            width: 7px;
                        }
                        .magic-letter-body::-webkit-scrollbar-track {
                            background: rgba(139, 69, 19, 0.08);
                            border-radius: 999px;
                        }
                        .magic-letter-body::-webkit-scrollbar-thumb {
                            background: rgba(139, 69, 19, 0.35);
                            border-radius: 999px;
                        }
                        .magic-letter-body.is-short {
                            text-align: center;
                            font-family: 'Great Vibes', 'Georgia', cursive, serif;
                            font-size: clamp(1.45rem, 4vw, 1.85rem);
                            line-height: 1.55;
                            display: flex;
                            flex-direction: column;
                        }
                        .magic-letter-body.is-short p:first-child {
                            margin-top: auto;
                        }
                        .magic-letter-body.is-short p:last-child {
                            margin-bottom: auto;
                        }
                        .magic-letter-body.is-long {
                            text-align: left;
                            font-family: 'Lora', 'Georgia', 'Cambria', 'Times New Roman', serif;
                            font-size: clamp(1.02rem, 2.3vw, 1.15rem);
                            line-height: 1.75;
                            letter-spacing: 0.005em;
                        }
                        .magic-letter-body p {
                            margin: 0 0 14px 0;
                            overflow-wrap: break-word;
                            word-break: break-word;
                            text-shadow: 0 1px 0 rgba(255, 255, 255, 0.55);
                        }
                        .magic-letter-body p:last-child {
                            margin-bottom: 0;
                        }
                        .magic-letter-scroll-hint {
                            display: none;
                            font-family: 'Poppins', system-ui, -apple-system, sans-serif;
                            font-size: 0.74rem;
                            font-weight: 600;
                            color: #8b5a2b;
                            background: rgba(139, 69, 19, 0.08);
                            padding: 4px 12px;
                            border-radius: 999px;
                            letter-spacing: 0.01em;
                            transition: opacity 0.25s ease;
                        }
                        .magic-letter-footer {
                            flex-shrink: 0;
                            padding: 11px clamp(16px, 4vw, 28px) 15px;
                            border-top: 1px dashed rgba(139, 69, 19, 0.22);
                            display: flex;
                            flex-direction: column;
                            align-items: center;
                            gap: 8px;
                            background: rgba(253, 245, 230, 0.94);
                        }
                        .magic-letter-close-btn {
                            background: linear-gradient(to bottom, #8b4513, #5d2e0a);
                            color: #ffffff;
                            border: none;
                            padding: 11px 32px;
                            border-radius: 50px;
                            cursor: pointer;
                            font-family: 'Poppins', system-ui, -apple-system, sans-serif;
                            font-size: 0.96rem;
                            font-weight: 700;
                            box-shadow: 0 5px 15px rgba(0, 0, 0, 0.26);
                            transition: transform 0.2s, box-shadow 0.2s;
                        }
                        .magic-letter-close-btn:hover {
                            transform: translateY(-1px);
                            box-shadow: 0 7px 18px rgba(0, 0, 0, 0.32);
                        }
                        @media (max-width: 480px) {
                            #magic-letter-modal { padding: 10px; }
                            #magic-letter-modal .magic-letter-card {
                                border-width: 6px;
                                max-height: calc(100vh - 20px);
                                max-height: calc(100dvh - 20px);
                            }
                            .magic-letter-body { padding: 14px 16px; }
                        }
                    `;
                    (d.head || d.body)?.appendChild(ls);
                }

                const modal = d.createElement("div");
                modal.id = "magic-letter-modal";
                const card = d.createElement("div");
                card.className = "magic-letter-card";
                const lang = window.currentLang || 'en';
                const isHi = lang === 'hi';
                const trans = window.translations?.[lang] || {};
                const evData = window.getEventData ? window.getEventData() : { event: 'birthday' };
                let msgText = customText;
                if (!msgText) {
                    const def = trans.defaultOldPaperLetter;
                    msgText = typeof def === 'function' ? def(userName, evData.event) : (def || "With love");
                }
                const cleanMsg = String(msgText || '').replace(/\r\n/g, '\n').trim();
                const isLongMsg = cleanMsg.length > 140 || (cleanMsg.match(/\n/g) || []).length >= 2;
                const paragraphsHtml = cleanMsg
                    .split(/\n{2,}/)
                    .map(para => `<p>${escapeHtml(para).replace(/\n/g, '<br>')}</p>`)
                    .join('');

                card.innerHTML = `
                    <div class="magic-letter-header">
                        <h3 class="magic-letter-heading"><span>\uD83D\uDD8B\uFE0F</span><span>${isHi ? 'एक गुप्त पत्र' : 'A Secret Letter'}</span></h3>
                        <button type="button" class="magic-letter-close-x" aria-label="Close letter">\u2715</button>
                    </div>
                    <div class="magic-letter-body ${isLongMsg ? 'is-long' : 'is-short'}">${paragraphsHtml}</div>
                    <div class="magic-letter-footer">
                        <div class="magic-letter-scroll-hint">${isHi ? '\u2193 पूरा पढ़ने के लिए स्क्रॉल करें' : '\u2193 Scroll to read more'}</div>
                        <button type="button" class="magic-letter-close-btn">${isHi ? 'पत्र बंद करें' : 'Close Letter'}</button>
                    </div>
                `;
                modal.appendChild(card); d.body.appendChild(modal);

                const bodyEl = card.querySelector('.magic-letter-body');
                const scrollHintEl = card.querySelector('.magic-letter-scroll-hint');
                const updateScrollHint = () => {
                    if (!bodyEl || !scrollHintEl) return;
                    const hasOverflow = bodyEl.scrollHeight > bodyEl.clientHeight + 10;
                    const atBottom = bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 16;
                    scrollHintEl.style.display = hasOverflow ? 'inline-block' : 'none';
                    scrollHintEl.style.opacity = (!hasOverflow || atBottom) ? '0' : '1';
                };
                if (bodyEl) bodyEl.addEventListener('scroll', updateScrollHint, { passive: true });

                env.onclick = () => {
                    audio.currentTime = 0;
                    audio.play().catch(e => console.log(e));
                    modal.style.visibility = "visible";
                    modal.style.opacity = "1";
                    card.style.transform = "translateY(0)";
                    requestAnimationFrame(() => updateScrollHint());
                    setTimeout(updateScrollHint, 120);
                };
                const close = () => {
                    try { audio.pause(); } catch (_) { }
                    d.removeEventListener('keydown', escHandler);
                    modal.style.opacity = "0";
                    card.style.transform = "translateY(24px)";
                    setTimeout(() => {
                        modal.style.visibility = "hidden";
                        if (!used) {
                            used = true;
                            env.remove();
                            audio.remove();
                        }
                    }, 360);
                };
                const escHandler = (ev) => {
                    if (ev.key === 'Escape' && modal.style.visibility === 'visible') close();
                };
                modal._escHandler = escHandler;
                d.addEventListener('keydown', escHandler);
                card.querySelector(".magic-letter-close-btn").onclick = close;
                card.querySelector(".magic-letter-close-x").onclick = close;
                modal.onclick = (e) => { if (e.target === modal) close(); };
                return { listeners: [{ target: env, type: "click", handler: env.onclick }], cleanup: () => d.removeEventListener('keydown', escHandler) };
            },
            disable(d) {
                d?.getElementById("magic-old-letter-envelope")?.remove();
                const existingModal = d?.getElementById("magic-letter-modal");
                if (existingModal?._escHandler) {
                    d.removeEventListener('keydown', existingModal._escHandler);
                }
                existingModal?.remove();
                const audio = d?.getElementById("letterClickAudio");
                if (audio) audio.remove();
                // Clear any pending timeouts for showing the envelope
                if (window.oldPaperLetterTimeout) {
                    clearTimeout(window.oldPaperLetterTimeout);
                    window.oldPaperLetterTimeout = null;
                }
            }
        },

        hugSkyLetter: {
            enable(d, w, userName, customText) {
                if (d.getElementById("magic-hug-section")) return;
                const lang = window.currentLang || 'en';
                const trans = window.translations?.[lang] || {};
                const evData = window.getEventData ? window.getEventData() : { event: 'birthday' };
                const section = d.createElement("section"); section.id = "magic-hug-section"; section.style.cssText = "padding: clamp(20px, 3vw, 32px) clamp(16px, 2.5vw, 24px); text-align: center; background: linear-gradient(145deg, rgba(255,182,193,0.15), rgba(255,105,180,0.08)); border-radius: clamp(20px, 2.5vw, 32px); margin: clamp(1.5rem, 2.5vw, 2.2rem) auto; max-width: 560px; width: 92%; box-sizing: border-box; align-self: center;";
                const title = d.createElement("h2"); title.innerText = "\uD83E\uDD17 " + (typeof trans.hugTitle === 'function' ? trans.hugTitle(evData.event) : "Hug + Sky Letter"); title.style.fontFamily = "'Great Vibes', cursive"; title.style.fontSize = "clamp(1.8rem, 3vw, 2.4rem)"; title.style.color = "#ff69b4";
                section.appendChild(title); const container = d.createElement("div"); container.style.cssText = "position: relative; min-height: 320px; margin: 25px 0; background: rgba(255,255,255,0.05); border-radius:30px;";
                const av1 = d.createElement("div");
                av1.className = "magic-hug-avatar";
                av1.innerText = "\uD83D\uDE0A"; av1.style.cssText = "position: absolute; left: 15%; bottom: 15%; font-size: 80px; transition: transform 1.5s cubic-bezier(0.175, 0.885, 0.32, 1.275); filter: drop-shadow(0 5px 15px rgba(0,0,0,0.2));";
                container.appendChild(av1);
                const av2 = d.createElement("div");
                av2.className = "magic-hug-avatar";
                av2.innerText = "\uD83C\uDF82"; av2.style.cssText = "position: absolute; right: 15%; bottom: 15%; font-size: 80px; transition: transform 1.5s cubic-bezier(0.175, 0.885, 0.32, 1.275); filter: drop-shadow(0 5px 15px rgba(0,0,0,0.2));";
                container.appendChild(av2); section.appendChild(container);
                const btn = d.createElement("button"); btn.innerText = "\u2709\uFE0F Open Sky Letter"; btn.style.cssText = "background: linear-gradient(135deg, #ff69b4, #ff1493); color:white; border:none; padding:14px 32px; border-radius:60px; font-weight:bold; font-size:1.1rem; cursor:pointer; box-shadow: 0 10px 20px rgba(255,20,147,0.3); transition:0.3s;";
                btn.onmouseenter = () => btn.style.transform = "translateY(-3px)"; btn.onmouseleave = () => btn.style.transform = "translateY(0)";
                section.appendChild(btn); insertSectionBeforeFinal(d, section); scrollToElement(d, section);
                setTimeout(() => { av1.style.transform = "translateX(calc(35%))"; av2.style.transform = "translateX(calc(-35%))"; }, 300);
                setTimeout(() => {
                    const h = d.createElement("div"); h.innerHTML = "\uD83D\uDC96"; h.className = "magic-emoji"; h.style.cssText = "position: absolute; left: 50%; top: 35%; font-size: 60px; transform: translateX(-50%); z-index: 2;";
                    container.appendChild(h); if (window.canvasConfetti) window.canvasConfetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
                }, 1500);
                const can = d.createElement("canvas"); can.style.cssText = "position: absolute; inset: 0; pointer-events: none; z-index: 1;"; can.width = container.clientWidth || 400; can.height = 320;
                container.appendChild(can); const ctx = can.getContext("2d"); let parts = []; for (let i = 0; i < 60; i++) parts.push({ x: Math.random() * can.width, y: Math.random() * can.height, vx: (Math.random() - 0.5) * 1.5, vy: Math.random() * 1 + 0.5, life: 1, color: `hsl(${Math.random() * 30 + 330},100%,70%)`, size: 2 + Math.random() * 2 });
                const anim = () => { if (!can.isConnected) return; ctx.clearRect(0, 0, can.width, can.height); parts.forEach(p => { p.x += p.vx; p.y += p.vy; p.life -= 0.004; if (p.life > 0) { ctx.globalAlpha = p.life; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 2 * Math.PI); ctx.fill(); } else { p.life = 1; p.y = -10; p.x = Math.random() * can.width; } }); requestAnimationFrame(anim); };
                anim(); btn.onclick = () => {
                    let m = customText;
                    if (!m) {
                        const def = trans.defaultHugSkyLetter;
                        m = typeof def === 'function' ? def(userName, evData.event) : (def || "Love you!");
                    }
                    // Create sky emoji overlay with text
                    const skyOverlay = d.createElement("div");
                    skyOverlay.style.cssText = "position: fixed; inset: 0; z-index: 2147483647; display: flex; align-items: center; justify-content: center; animation: skyFadeIn 1s ease-out;";
                    skyOverlay.innerHTML = `
                    <div style="font-size: 300px; text-align: center; filter: brightness(0) invert(1); overflow: hidden;">
                        &#9729;
                    </div>
                    <div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); color: #0000ff; font-size: 20px; font-weight: bold; font-family: 'Great Vibes', cursive; max-width: 200px; word-wrap: break-word; text-align: center; overflow: hidden; z-index: 1;">
                        ${escapeHtml(m)}
                    </div>
                `;
                    d.body.appendChild(skyOverlay);
                    const outStyle = d.createElement("style");
                    outStyle.textContent = "@keyframes skyFadeIn { from { opacity: 0; transform: scale(0.8); } to { opacity: 1; transform: scale(1); } } @keyframes skyFadeOut { from { opacity: 1; transform: scale(1); } to { opacity: 0; transform: scale(0.8); } }";
                    (d.head || d.body)?.appendChild(outStyle);
                    setTimeout(() => { skyOverlay.style.animation = "skyFadeOut 1s ease-in forwards"; setTimeout(() => skyOverlay.remove(), 1000); }, 5000);
                };
                return { listeners: [{ target: btn, type: "click", handler: btn.onclick }] };
            },
            disable(d) { d?.getElementById("magic-hug-section")?.remove(); }
        },

        instantCamera: {
            enable(d, w, userName, customText, images) {
                this.disable(d);
                if (d.getElementById("magic-instant-camera-section")) return;

                const lang = (typeof window !== 'undefined' && window.currentLang) || 'en';
                const isHi = (lang === 'hi');

                // Clean & prepare images list
                let photoList = [];
                const isGeneratedPage = Boolean(
                    (typeof w !== 'undefined' && w.__IS_GENERATED_PAGE__) ||
                    (typeof window !== 'undefined' && window.__IS_GENERATED_PAGE__)
                );

                if (images && Array.isArray(images) && images.length > 0) {
                    if (isGeneratedPage) {
                        const cleaned = images.filter(src => src && typeof src === 'string' && !src.startsWith('blob:'));
                        photoList = cleaned.length > 0 ? cleaned : [];
                    } else {
                        photoList = images.filter(src => src && typeof src === 'string' && src.trim() !== '');
                    }
                }
                if (photoList.length === 0) {
                    photoList = getRandomFallbackPngs(4);
                }

                // Inject Styles
                let styleEl = d.getElementById('magic-camera-styles');
                if (!styleEl) {
                    styleEl = d.createElement('style');
                    styleEl.id = 'magic-camera-styles';
                    styleEl.textContent = `
                        @keyframes cameraFlashAnim {
                            0% { opacity: 0.95; }
                            100% { opacity: 0; }
                        }
                        @keyframes cameraRecoil {
                            0% { transform: scale(1) translateY(0) rotate(0deg); }
                            18% { transform: scale(0.92) translateY(8px) rotate(-1.5deg); }
                            45% { transform: scale(1.04) translateY(-5px) rotate(1.2deg); }
                            75% { transform: scale(0.98) translateY(2px) rotate(-0.5deg); }
                            100% { transform: scale(1) translateY(0) rotate(0deg); }
                        }
                        @keyframes polaroidEjectAnim {
                            0% {
                                opacity: 0;
                                transform: translateY(-135px) scale(0.48) rotateX(34deg) rotate(calc(var(--base-rot, 0deg) * 1.8));
                                filter: drop-shadow(0 4px 10px rgba(0,0,0,0.1)) blur(2px);
                            }
                            35% {
                                opacity: 1;
                                transform: translateY(-40px) scale(0.85) rotateX(15deg) rotate(var(--base-rot, 0deg));
                                filter: drop-shadow(0 8px 18px rgba(0,0,0,0.12)) blur(0px);
                            }
                            70% {
                                transform: translateY(14px) scale(1.05) rotate(calc(var(--base-rot, 0deg) - 1.5deg));
                            }
                            88% {
                                transform: translateY(-4px) scale(0.99) rotate(calc(var(--base-rot, 0deg) + 0.5deg));
                            }
                            100% {
                                opacity: 1;
                                transform: translateY(0) scale(1) rotate(var(--base-rot, 0deg));
                                filter: drop-shadow(0 16px 32px rgba(0,0,0,0.16));
                            }
                        }
                        @keyframes polaroidDevelopAnim {
                            0% {
                                filter: brightness(2.1) contrast(0.35) saturate(0.1) sepia(0.35) blur(3.5px);
                                opacity: 0.65;
                            }
                            35% {
                                filter: brightness(1.55) contrast(0.65) saturate(0.55) sepia(0.2) blur(1.8px);
                                opacity: 0.88;
                            }
                            72% {
                                filter: brightness(1.15) contrast(0.9) saturate(0.85) sepia(0.05) blur(0.4px);
                                opacity: 0.98;
                            }
                            100% {
                                filter: brightness(1) contrast(1) saturate(1) sepia(0) blur(0px);
                                opacity: 1;
                            }
                        }
                        @keyframes photoShimmer {
                            0% { transform: translateX(-150%) skewX(-25deg); opacity: 0; }
                            25% { opacity: 0.85; }
                            100% { transform: translateX(250%) skewX(-25deg); opacity: 0; }
                        }
                        @keyframes polaroidShakeAnim {
                            0%, 100% { transform: rotate(var(--base-rot, 0deg)) scale(1); }
                            20% { transform: rotate(calc(var(--base-rot, 0deg) - 5deg)) scale(1.05); }
                            40% { transform: rotate(calc(var(--base-rot, 0deg) + 6deg)) scale(1.07); }
                            60% { transform: rotate(calc(var(--base-rot, 0deg) - 4deg)) scale(1.04); }
                            80% { transform: rotate(calc(var(--base-rot, 0deg) + 3deg)) scale(1.02); }
                        }
                        @keyframes cameraHeroFloat {
                            0%, 100% { transform: translateY(0) rotate(0deg); }
                            50% { transform: translateY(-7px) rotate(0.8deg); }
                        }
                        @keyframes cameraSnapPulse {
                            0%, 100% { transform: translateX(-50%) scale(1); box-shadow: 0 6px 20px rgba(235, 75, 110, 0.45); }
                            50% { transform: translateX(-50%) scale(1.05); box-shadow: 0 10px 28px rgba(235, 75, 110, 0.65); }
                        }
                        .magic-polaroid-item {
                            transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.3, 1), box-shadow 0.3s ease;
                        }
                        .magic-polaroid-item:hover {
                            transform: translateY(-8px) scale(1.03) rotate(0deg) !important;
                            box-shadow: 0 20px 40px rgba(0,0,0,0.22) !important;
                            z-index: 15 !important;
                        }
                        .camera-hero-wrapper:hover .magic-camera-main-img {
                            transform: translateY(-4px) scale(1.02) !important;
                            filter: drop-shadow(0 24px 38px rgba(120, 40, 160, 0.42)) drop-shadow(0 8px 16px rgba(235, 75, 110, 0.32)) !important;
                        }
                        .camera-hero-wrapper:active .magic-camera-main-img {
                            transform: scale(0.93) translateY(4px) !important;
                        }
                    `;
                    (d.head || d.body)?.appendChild(styleEl);
                }

                // Web Audio Shutter Sound Synthesizer
                function playShutterAudio() {
                    try {
                        const targetWin = w || window;
                        const AudioCtx = targetWin.AudioContext || targetWin.webkitAudioContext;
                        if (!AudioCtx) return;
                        if (!targetWin.__shutterAudioCtx) {
                            targetWin.__shutterAudioCtx = new AudioCtx();
                        }
                        const ctx = targetWin.__shutterAudioCtx;
                        if (ctx.state === 'suspended') ctx.resume().catch(() => { });

                        // Shutter click transient
                        const osc = ctx.createOscillator();
                        const gain = ctx.createGain();
                        osc.type = 'triangle';
                        osc.frequency.setValueAtTime(550, ctx.currentTime);
                        osc.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 0.05);
                        gain.gain.setValueAtTime(0.7, ctx.currentTime);
                        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.06);
                        osc.connect(gain);
                        gain.connect(ctx.destination);
                        osc.start();
                        osc.stop(ctx.currentTime + 0.07);

                        // Metallic noise burst
                        const bufferSize = Math.floor(ctx.sampleRate * 0.06);
                        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
                        const data = buffer.getChannelData(0);
                        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
                        const noise = ctx.createBufferSource();
                        noise.buffer = buffer;
                        const noiseGain = ctx.createGain();
                        noiseGain.gain.setValueAtTime(0.5, ctx.currentTime + 0.03);
                        noiseGain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.09);
                        noise.connect(noiseGain);
                        noiseGain.connect(ctx.destination);
                        noise.start(ctx.currentTime + 0.03);

                        // Film motor whirrr
                        const motor = ctx.createOscillator();
                        const motorGain = ctx.createGain();
                        motor.type = 'sawtooth';
                        motor.frequency.setValueAtTime(240, ctx.currentTime + 0.1);
                        motor.frequency.linearRampToValueAtTime(360, ctx.currentTime + 0.4);
                        motorGain.gain.setValueAtTime(0.2, ctx.currentTime + 0.1);
                        motorGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.48);
                        motor.connect(motorGain);
                        motorGain.connect(ctx.destination);
                        motor.start(ctx.currentTime + 0.1);
                        motor.stop(ctx.currentTime + 0.48);
                    } catch (e) {
                        console.warn('Camera audio note:', e);
                    }
                }

                // Create Main Section
                const section = d.createElement("section");
                section.id = "magic-instant-camera-section";
                section.style.cssText = "width: 92%; max-width: 640px; margin: 40px auto 55px auto; padding: clamp(26px, 3.5vw, 36px) clamp(16px, 2.5vw, 24px); border-radius: 36px; background: linear-gradient(155deg, rgba(255,250,245,0.96) 0%, rgba(255,240,245,0.94) 100%); border: 1.5px solid rgba(255,182,193,0.45); box-shadow: 0 16px 45px rgba(220,120,150,0.12); box-sizing: border-box; text-align: center; position: relative; overflow: visible; clear: both;";

                // Flash Overlay
                let flashOverlay = d.getElementById('magic-camera-flash');
                if (!flashOverlay) {
                    flashOverlay = d.createElement("div");
                    flashOverlay.id = "magic-camera-flash";
                    flashOverlay.style.cssText = "position: fixed; inset: 0; background: radial-gradient(circle, #ffffff 40%, rgba(255,255,255,0.85) 100%); pointer-events: none; z-index: 99999; opacity: 0; display: none;";
                    d.body.appendChild(flashOverlay);
                }

                // Section Header
                const badge = d.createElement("div");
                badge.style.cssText = "display: inline-flex; align-items: center; gap: 6px; padding: 4px 14px; border-radius: 20px; background: rgba(235,75,110,0.1); color: #eb4b6e; font-size: 0.78rem; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; margin-bottom: 8px;";
                badge.innerHTML = `<span>📸</span> <span>${isHi ? 'इंस्टेंट यादें' : 'INSTANT MEMORIES'}</span>`;
                section.appendChild(badge);

                const title = d.createElement("h2");
                title.style.cssText = "font-family: 'Great Vibes', cursive; font-size: clamp(2.2rem, 5vw, 2.9rem); color: #b83358; margin: 4px 0 6px 0; text-shadow: 0 2px 10px rgba(184,51,88,0.15); line-height: 1.2;";
                title.innerText = isHi ? "जादुई कैमरा स्नैपशॉट" : "Magic Camera Snapshot";
                section.appendChild(title);

                const subtitle = d.createElement("p");
                subtitle.style.cssText = "font-size: 0.92rem; color: #7a505b; margin: 0 0 22px 0; opacity: 0.9;";
                subtitle.innerText = isHi ? "कैमरे के शटर बटन पर क्लिक करें और अपनी फोटो निकालें! 🎞️" : "Tap the shutter button to snap & print instant Polaroid memories! 🎞️";
                section.appendChild(subtitle);

                // CAMERA HERO CONTAINER (Beautiful 3D Image Centerpiece)
                const cameraHero = d.createElement("div");
                cameraHero.className = "camera-hero-wrapper";
                cameraHero.style.cssText = "position: relative; width: min(240px, 72vw); margin: 10px auto 34px auto; cursor: pointer; user-select: none; animation: cameraHeroFloat 3.8s ease-in-out infinite; transition: transform 0.2s ease;";

                const cameraImg = d.createElement("img");
                cameraImg.src = "/assets/media/cam.png";
                cameraImg.alt = "Instant Camera";
                cameraImg.className = "magic-camera-main-img";
                cameraImg.style.cssText = "width: 100%; height: auto; display: block; filter: drop-shadow(0 18px 32px rgba(120, 40, 160, 0.32)) drop-shadow(0 6px 14px rgba(235, 75, 110, 0.22)); transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), filter 0.2s ease; pointer-events: none;";
                cameraHero.appendChild(cameraImg);

                // Floating Glowing Snap Pill Badge (positioned below camera so TheGreeter text is completely clear)
                const snapBadge = d.createElement("div");
                snapBadge.className = "camera-snap-badge";
                snapBadge.style.cssText = "position: absolute; bottom: -28px; left: 50%; transform: translateX(-50%); background: linear-gradient(135deg, #ff4b72 0%, #e0244d 100%); color: #ffffff; padding: 7px 18px; border-radius: 24px; font-weight: 800; font-size: 0.84rem; letter-spacing: 0.5px; box-shadow: 0 8px 22px rgba(224,36,77,0.45); display: flex; align-items: center; gap: 6px; white-space: nowrap; pointer-events: none; border: 2.5px solid #ffffff; animation: cameraSnapPulse 2.4s ease-in-out infinite;";
                snapBadge.innerHTML = `<span>📸</span> <span>${isHi ? 'क्लिक करके फोटो निकालें' : 'Tap to Snap!'}</span>`;
                cameraHero.appendChild(snapBadge);

                // Counter Banner under camera
                const counterBanner = d.createElement("div");
                counterBanner.style.cssText = "font-size: 0.82rem; font-weight: 700; color: #b84568; margin-top: 26px; display: flex; align-items: center; justify-content: center; gap: 6px;";
                counterBanner.innerHTML = `<span>🎞️</span> <span id="cameraRollCounter">${isHi ? `फोटो 0/${photoList.length} (क्लिक करके देखें)` : `0 of ${photoList.length} photos snapped`}</span>`;

                section.appendChild(cameraHero);
                section.appendChild(counterBanner);

                // EJECTED GALLERY CONTAINER
                const gallery = d.createElement("div");
                gallery.id = "magic-camera-gallery";
                gallery.style.cssText = "display: flex; flex-wrap: wrap; justify-content: center; gap: 20px; margin-top: 10px; padding: 10px 4px; min-height: 40px;";
                section.appendChild(gallery);

                insertSectionBeforeFinal(d, section);
                scrollToElement(d, section);

                // LIGHTBOX POPUP FOR TAP-TO-ZOOM
                let lightbox = d.getElementById('magic-camera-lightbox');
                if (!lightbox) {
                    lightbox = d.createElement("div");
                    lightbox.id = "magic-camera-lightbox";
                    lightbox.style.cssText = "position: fixed; inset: 0; background: rgba(0,0,0,0.82); z-index: 100000; display: none; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box; backdrop-filter: blur(6px); cursor: pointer;";
                    lightbox.innerHTML = `
                        <div id="magic-lightbox-card" style="max-width: 90vw; max-height: 85vh; background: #ffffff; padding: 14px 14px 20px 14px; border-radius: 12px; box-shadow: 0 24px 60px rgba(0,0,0,0.5); text-align: center; position: relative; cursor: default;">
                            <img id="magic-lightbox-img" src="" style="max-width: 100%; max-height: 72vh; object-fit: contain; border-radius: 6px; display: block; background: #f8f8f8;" />
                            <button style="position: absolute; top: -14px; right: -14px; width: 34px; height: 34px; border-radius: 50%; background: #eb4b6e; color: #fff; border: 2px solid #fff; font-weight: bold; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(0,0,0,0.3);">×</button>
                        </div>
                    `;
                    lightbox.onclick = (e) => {
                        if (e.target === lightbox || e.target.tagName === 'BUTTON') {
                            lightbox.style.display = 'none';
                        }
                    };
                    d.body.appendChild(lightbox);
                }

                // Snap photo interaction logic
                let currentSnapIdx = 0;

                function snapPhoto() {
                    if (currentSnapIdx >= photoList.length) {
                        currentSnapIdx = 0;
                        gallery.innerHTML = '';
                    }

                    // 1. Play Shutter Audio & Camera Mechanical Recoil Kick
                    playShutterAudio();
                    if (cameraHero) {
                        cameraHero.style.animation = "cameraRecoil 0.48s cubic-bezier(0.34, 1.56, 0.64, 1)";
                        setTimeout(() => {
                            cameraHero.style.animation = "cameraHeroFloat 3.8s ease-in-out infinite";
                        }, 500);
                    }

                    // 2. Flash animation & Lens Burst
                    if (flashOverlay) {
                        flashOverlay.style.display = "block";
                        flashOverlay.style.animation = "none";
                        void flashOverlay.offsetWidth;
                        flashOverlay.style.animation = "cameraFlashAnim 0.35s ease-out forwards";
                        setTimeout(() => { flashOverlay.style.display = "none"; }, 360);
                    }

                    // 3. Button printing micro-state feedback
                    if (snapBadge) {
                        snapBadge.innerHTML = `<span>🎞️</span> <span>${isHi ? 'फोटो प्रिंट हो रही है...' : 'Printing photo...'}</span>`;
                        setTimeout(() => {
                            snapBadge.innerHTML = `<span>📸</span> <span>${isHi ? 'क्लिक करके फोटो निकालें' : 'Tap to Snap!'}</span>`;
                        }, 920);
                    }

                    // 4. Sparkle/Confetti Ejection Burst from Camera
                    if (typeof ensureConfetti === 'function' && cameraHero) {
                        ensureConfetti(cfn => {
                            const rect = cameraHero.getBoundingClientRect();
                            const x = (rect.left + rect.width / 2) / window.innerWidth;
                            const y = (rect.top + rect.height * 0.72) / window.innerHeight;
                            cfn({
                                particleCount: 22,
                                spread: 65,
                                startVelocity: 26,
                                origin: { x, y },
                                colors: ['#ff4b72', '#ff8da1', '#ffd700', '#7b5df6', '#00f2fe', '#ffffff'],
                                scalar: 0.85,
                                ticks: 100
                            });
                        });
                    }

                    // 5. Pick photo
                    const photoSrc = photoList[currentSnapIdx];
                    currentSnapIdx++;

                    // 6. Create Polaroid Card
                    const polaroid = d.createElement("div");
                    polaroid.className = "magic-polaroid-item";
                    const randomRot = Math.round(Math.random() * 8 - 4);
                    polaroid.style.setProperty('--base-rot', `${randomRot}deg`);
                    polaroid.style.cssText = `
                        width: clamp(200px, 42vw, 240px);
                        background: #ffffff;
                        padding: 10px 10px 14px 10px;
                        border-radius: 12px;
                        box-shadow: 0 16px 36px rgba(0,0,0,0.16), 0 4px 10px rgba(0,0,0,0.06);
                        border: 1px solid rgba(0,0,0,0.06);
                        transform: rotate(${randomRot}deg);
                        cursor: pointer;
                        box-sizing: border-box;
                        animation: polaroidEjectAnim 0.95s cubic-bezier(0.22, 1, 0.36, 1) both;
                        position: relative;
                        user-select: none;
                        perspective: 1000px;
                    `;

                    // Inner Frame Container for Image + Glare Sheen
                    const frameWrap = d.createElement("div");
                    frameWrap.style.cssText = "position: relative; width: 100%; height: clamp(170px, 36vw, 210px); border-radius: 6px; overflow: hidden; background: #faf8f5;";

                    // Developing Image inside Polaroid
                    const img = d.createElement("img");
                    img.src = photoSrc;
                    img.alt = "Memory Snapshot";
                    img.style.cssText = "width: 100%; height: 100%; object-fit: cover; display: block; animation: polaroidDevelopAnim 2.4s cubic-bezier(0.25, 0.46, 0.45, 0.94) both;";
                    img.onerror = () => { img.onerror = null; img.src = getRandomFallbackPngs(1)[0] || '/assets/media/1000009474.png'; };
                    frameWrap.appendChild(img);

                    // Glossy Photo Glare Sweep
                    const gloss = d.createElement("div");
                    gloss.style.cssText = "position: absolute; inset: 0; pointer-events: none; overflow: hidden;";
                    gloss.innerHTML = '<div style="position: absolute; top: 0; left: 0; width: 60%; height: 100%; background: linear-gradient(105deg, transparent 0%, rgba(255,255,255,0.72) 50%, transparent 100%); animation: photoShimmer 1.8s cubic-bezier(0.25, 1, 0.5, 1) 0.35s both;"></div>';
                    frameWrap.appendChild(gloss);

                    polaroid.appendChild(frameWrap);

                    // Bottom Polaroid Caption Stamp
                    const caption = d.createElement("div");
                    caption.style.cssText = "margin-top: 9px; display: flex; align-items: center; justify-content: space-between; font-size: 0.76rem; color: #7a505b; font-weight: 700; letter-spacing: 0.4px; padding: 0 4px;";
                    caption.innerHTML = `<span>🎞️ #${currentSnapIdx}</span><span style="font-size: 0.82rem; color: #ff4b72;">💖</span>`;
                    polaroid.appendChild(caption);

                    // Interactive Tap-to-Shake & Lightbox Zoom
                    polaroid.onclick = (e) => {
                        e.stopPropagation();
                        polaroid.style.animation = "none";
                        void polaroid.offsetWidth;
                        polaroid.style.animation = "polaroidShakeAnim 0.65s cubic-bezier(0.36, 0.07, 0.19, 0.97) both";

                        if (typeof ensureConfetti === 'function') {
                            ensureConfetti(cfn => {
                                const rect = polaroid.getBoundingClientRect();
                                const x = (rect.left + rect.width / 2) / window.innerWidth;
                                const y = (rect.top + rect.height / 2) / window.innerHeight;
                                cfn({
                                    particleCount: 18,
                                    spread: 55,
                                    origin: { x, y },
                                    colors: ['#ff4b72', '#ffd700', '#ff8da1', '#ffffff']
                                });
                            });
                        }

                        const lbImg = d.getElementById('magic-lightbox-img');
                        if (lbImg) {
                            lbImg.src = img.src;
                            lightbox.style.display = "flex";
                        }
                    };

                    gallery.prepend(polaroid);

                    // Update counter
                    const counterEl = d.getElementById('cameraRollCounter');
                    if (counterEl) {
                        if (currentSnapIdx >= photoList.length) {
                            counterEl.innerHTML = isHi ? `🎉 सभी ${photoList.length} फोटो तैयार! फिर से स्नैप करें 🔄` : `🎉 All ${photoList.length} Snapped! Tap to reload 🔄`;
                        } else {
                            counterEl.innerHTML = isHi ? `फोटो ${currentSnapIdx}/${photoList.length} तैयार` : `Photo ${currentSnapIdx} of ${photoList.length} snapped`;
                        }
                    }
                }

                cameraHero.onclick = snapPhoto;

                return {
                    listeners: [{ target: cameraHero, type: "click", handler: snapPhoto }]
                };
            },
            disable(d) {
                d?.getElementById("magic-instant-camera-section")?.remove();
                d?.getElementById("magic-camera-flash")?.remove();
                d?.getElementById("magic-camera-styles")?.remove();
                d?.getElementById("magic-camera-lightbox")?.remove();
            }
        },

        floatingPolaroids: {
            enable(d, w, userName, customText, images) {
                this.disable(d);
                if (d.getElementById("magic-polaroids-section")) return;
                const lang = window.currentLang || 'en';
                const trans = window.translations?.[lang] || {};
                const evData = window.getEventData ? window.getEventData() : { event: 'birthday' };
                const section = d.createElement("section");
                section.id = "magic-polaroids-section";
                section.style.cssText = "padding: clamp(2.5rem, 4vw, 3.5rem) 1rem; position: relative; background: linear-gradient(145deg, rgba(255,215,0,0.05), rgba(255,100,0,0.03)); border-radius: clamp(24px, 3vw, 36px); margin: clamp(1.5rem, 2.5vw, 2.2rem) auto; width: 92%; max-width: 680px; box-sizing: border-box; align-self: center; overflow: hidden; min-height: 480px; box-shadow: 0 10px 30px rgba(0,0,0,0.05); border: 1px solid rgba(255,255,255,0.1);";

                const title = d.createElement("h2");
                title.innerText = "📷 " + (typeof trans.polaroidTitle === 'function' ? trans.polaroidTitle(evData.event) : "Floating Memories");
                title.style.fontFamily = "'Great Vibes', cursive";
                title.style.fontSize = "clamp(1.8rem, 3vw, 2.5rem)";
                title.style.textAlign = "center";
                title.style.color = "#c0a080";
                section.appendChild(title);

                const canvas = d.createElement("div");
                canvas.id = "magic-polaroids-canvas";
                canvas.style.cssText = "position: absolute; inset: 0; pointer-events: none; overflow: hidden;";
                section.appendChild(canvas);

                insertSectionBeforeFinal(d, section);
                scrollToElement(d, section);

                const fallbackPhotos = getRandomFallbackPngs(4);

                // Robust filtering: strip dead/local blob: URLs on shared devices to avoid broken images
                let validImgs = [];
                const isGeneratedPolaroids = Boolean(
                    (typeof w !== 'undefined' && w.__IS_GENERATED_PAGE__) ||
                    (typeof window !== 'undefined' && window.__IS_GENERATED_PAGE__)
                );
                if (images && Array.isArray(images) && images.length > 0) {
                    if (isGeneratedPolaroids) {
                        const cleaned = images.filter(src => src && typeof src === 'string' && !src.startsWith('blob:'));
                        validImgs = cleaned.length > 0 ? cleaned : [];
                    } else {
                        validImgs = images.filter(src => src && typeof src === 'string' && src.trim() !== '');
                    }
                }
                if (validImgs.length === 0) {
                    validImgs = fallbackPhotos;
                }

                if (!d.querySelector("#magic-polaroid-style")) {
                    const s = d.createElement("style");
                    s.id = "magic-polaroid-style";
                    s.textContent = `
                    @keyframes magicPolaroidFloat {
                        0% { opacity: 0; transform: translateY(0) rotate(var(--rot, 0deg)); }
                        8% { opacity: 1; }
                        92% { opacity: 1; }
                        100% { transform: translateY(-700px) rotate(var(--rot, 0deg)); opacity: 0; }
                    }
                    .magic-polaroid-card {
                        transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.3s ease !important;
                    }
                    .magic-polaroid-card:hover {
                        transform: scale(1.08) rotate(0deg) !important;
                        z-index: 100 !important;
                        box-shadow: 0 25px 50px rgba(0,0,0,0.35) !important;
                    }
                `;
                    (d.head || d.body)?.appendChild(s);
                }

                let photoIdx = 0;
                const spawnCard = (initialBottomPercent = null) => {
                    if (!section.isConnected) return;
                    const p = d.createElement("div");
                    p.className = "magic-polaroid-card";
                    const src = validImgs[photoIdx % validImgs.length];
                    photoIdx++;

                    const leftPos = Math.random() * 65 + 8; // 8% to 73%
                    const rot = Math.round(Math.random() * 18 - 9); // -9deg to +9deg
                    const duration = 10 + Math.random() * 4; // 10s to 14s

                    p.style.setProperty('--rot', `${rot}deg`);
                    p.style.cssText = `
                    position: absolute;
                    left: ${leftPos}%;
                    bottom: ${initialBottomPercent !== null ? initialBottomPercent + '%' : '-30px'};
                    width: clamp(140px, 15vw, 175px);
                    background: #ffffff;
                    padding: 8px 8px 26px 8px;
                    box-shadow: 0 16px 36px rgba(0,0,0,0.22);
                    border: 1px solid rgba(0,0,0,0.08);
                    border-radius: 4px;
                    pointer-events: auto;
                    cursor: pointer;
                    animation: magicPolaroidFloat ${duration}s linear forwards;
                    z-index: 10;
                `;

                    const fallbackSrc = fallbackPhotos[photoIdx % fallbackPhotos.length];
                    p.innerHTML = `
                    <img src="${src}" alt="Memory" style="width:100%; height:clamp(115px, 12vw, 140px); object-fit:cover; display:block; border-radius:2px; background:#f4f0ec;" loading="lazy" onerror="this.onerror=null; this.src='${fallbackSrc}';">
                    <div style="font-family:'Caveat',cursive; text-align:center; margin-top:8px; font-size:clamp(0.95rem, 1.3vw, 1.18rem); color:#444; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight:bold;">✨ ${customText || userName} ✨</div>
                `;

                    canvas.appendChild(p);
                    setTimeout(() => { if (p.parentNode) p.remove(); }, duration * 1000 + 500);
                };

                // Spawn 3 INITIAL photos immediately at visible staggered heights so user sees them instantly
                setTimeout(() => spawnCard(15), 100);
                setTimeout(() => spawnCard(45), 500);
                setTimeout(() => spawnCard(70), 1000);

                // Regular continuous interval (every 2.8s)
                const iv = setInterval(() => spawnCard(null), 2800);
                canvas._polaroidInterval = iv;
                section._polaroidInterval = iv;

                return { intervals: [iv] };
            },
            disable(d) {
                const sec = d?.getElementById("magic-polaroids-section");
                const canvas = d?.getElementById("magic-polaroids-canvas");
                if (canvas && canvas._polaroidInterval) clearInterval(canvas._polaroidInterval);
                if (sec && sec._polaroidInterval) clearInterval(sec._polaroidInterval);
                sec?.remove();
            }
        },

        finalSurprise: {
            enable(d, w, userName, customText, images, customEmoji, audio, spotifyEmbedUrl, youtubeEmbedUrl, instagramEmbedUrl, mediaUrl) {
                if (d.getElementById("magic-final-surprise-section")) return;
                const section = d.createElement("section"); section.id = "magic-final-surprise-section"; section.style.cssText = "padding: clamp(24px, 3vw, 36px) clamp(16px, 2.5vw, 24px); text-align: center; margin: 50px auto 40px auto; width: 92%; max-width: 560px; box-sizing: border-box; align-self: center; clear: both; position: relative; z-index: 10;";
                const audioEl = d.createElement('audio');
                audioEl.id = 'finalSurpriseAudio';
                audioEl.src = '/assets/sounds/final-revel.mp3';
                audioEl.preload = 'auto';
                audioEl.volume = 0.7;
                audioEl.style.display = 'none';
                d.body.appendChild(audioEl);
                const btn = d.createElement("button"); btn.innerText = "\u2728 Final Message \u2728";
                btn.style.cssText = "background:linear-gradient(135deg, #ffd700, #ff8c00); color:white; border:none; padding:clamp(14px, 3vw, 20px) clamp(22px, 5.5vw, 45px); border-radius:80px; font-weight:bold; font-size:clamp(1.02rem, 3.8vw, 1.38rem); cursor:pointer; box-shadow:0 15px 35px rgba(255,140,0,0.4); transition:0.3s; text-transform:uppercase; letter-spacing:1px; max-width:100%; box-sizing:border-box; line-height:1.25;";
                btn.onmouseenter = () => { btn.style.transform = "scale(1.08) translateY(-5px)"; btn.style.boxShadow = "0 20px 45px rgba(255,140,0,0.6)"; };
                btn.onmouseleave = () => { btn.style.transform = "scale(1)"; btn.style.boxShadow = "0 15px 35px rgba(255,140,0,0.4)"; };
                btn.onclick = () => {
                    // Play final message sound
                    const finalAudio = d.getElementById('finalSurpriseAudio');
                    if (finalAudio) {
                        finalAudio.currentTime = 0;
                        finalAudio.volume = 0.7;
                        finalAudio.play().catch(e => console.log('Final message audio failed:', e));
                    }

                    let m = (customText !== undefined && customText !== null) ? customText : "You are truly One in Millions 💖";

                    const DEFAULT_FINAL_MEDIA = '/assets/media/Final1.png';
                    let mediaSource = (mediaUrl !== undefined && mediaUrl !== '') ? mediaUrl : ((typeof images === 'string' && images) ? images : (images && images.length ? images[0] : '')) || (typeof customEmoji === 'string' && customEmoji.startsWith('/assets/media') ? customEmoji : '') || DEFAULT_FINAL_MEDIA;
                    if (mediaSource === 'none' || mediaSource === 'null' || mediaSource === false) {
                        mediaSource = '';
                    }

                    d.body.classList.add('magic-noscroll');
                    const overlay = d.createElement("div");
                    overlay.id = "magic-final-message-root";
                    overlay.style.cssText = "position: fixed; inset: 0; background: radial-gradient(circle at center, #6a0000, #2a0000); z-index: 2147483646; display: flex; flex-direction: column; justify-content: center; align-items: center; transition: opacity 1.5s ease; opacity: 1; cursor: pointer; padding: 20px; box-sizing: border-box;";

                    const container = d.createElement("div");
                    container.style.cssText = "display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; transform: scale(0.5); opacity: 0; transition: transform 3.5s cubic-bezier(0.16, 1, 0.3, 1), opacity 2s ease; max-width: 94vw;";

                    let mediaHtml = '';
                    if (mediaSource) {
                        if (mediaSource.match(/\.(webm|mp4|mov)$/i)) {
                            mediaHtml = `<div class="magic-final-media-wrap" style="margin-bottom: clamp(14px, 3vh, 24px); display: flex; justify-content: center; align-items: center; width: 100%;"><video class="magic-final-media" src="${escapeHtml(mediaSource)}" autoplay loop muted playsinline webkit-playsinline preload="auto" style="width: min(90vw, 480px); height: auto; max-height: clamp(160px, 32vh, 320px); object-fit: contain; filter: drop-shadow(0 0 35px rgba(255,215,0,0.6)); pointer-events: none; will-change: transform; transform: translateZ(0); backface-visibility: hidden; animation: magicHeartBeat 3s infinite ease-in-out;"></video></div>`;
                        } else {
                            mediaHtml = `<div class="magic-final-media-wrap" style="margin-bottom: clamp(14px, 3vh, 24px); display: flex; justify-content: center; align-items: center; width: 100%;"><img class="magic-final-media" src="${escapeHtml(mediaSource)}" alt="Final message decor" style="width: min(90vw, 440px); height: auto; max-height: clamp(160px, 32vh, 320px); object-fit: contain; filter: drop-shadow(0 0 35px rgba(255,215,0,0.6)); pointer-events: none; will-change: transform; transform: translateZ(0); backface-visibility: hidden; animation: magicHeartBeat 3s infinite ease-in-out;" /></div>`;
                        }
                    }

                    let textHtml = '';
                    if (m && typeof m === 'string' && m.trim().length > 0) {
                        textHtml = `<h1 style="font-family: 'Great Vibes', cursive; font-size: clamp(2rem, 7.5vw, 3.8rem); color: #fff !important; text-shadow: 0 0 25px rgba(255,255,255,0.6); margin-top: 10px; margin-bottom: 20px; text-align: center; word-wrap: break-word; max-width: 90vw; line-height: 1.3;">${escapeHtml(m)}</h1>`;
                    }

                    container.innerHTML = mediaHtml + textHtml;
                    overlay.appendChild(container);
                    d.body.appendChild(overlay);

                    // Trigger celebration confetti
                    ensureConfetti((cfn) => {
                        if (cfn) {
                            try { cfn({ particleCount: 70, spread: 80, origin: { y: 0.6 } }); } catch (e) { }
                        }
                    });

                    setTimeout(() => { container.style.transform = "scale(1.12)"; container.style.opacity = "1"; }, 100);

                    const closeOverlay = () => {
                        overlay.style.opacity = "0";
                        setTimeout(() => {
                            overlay.remove();
                            d.body.classList.remove('magic-noscroll');
                        }, 1000);
                    };

                    overlay.onclick = closeOverlay;
                    setTimeout(closeOverlay, 6500);
                };

                section.appendChild(btn); insertSectionBeforeFinal(d, section); scrollToElement(d, section); return { listeners: [{ target: btn, type: "click", handler: btn.onclick }] };
            },
            disable(d) { d?.getElementById("magic-final-surprise-section")?.remove(); const audio = d?.getElementById("finalSurpriseAudio"); if (audio) audio.remove(); d?.getElementById("magic-final-message-root")?.remove(); }
        },

        magicMusic: {
            enable(d, w, userName, customText, audio) {
                const DEFAULT_BG_AUDIO = "/assets/Happy Birthday short.mp3";
                let srcUrl = audio || customText;
                if (typeof srcUrl === 'string' && srcUrl.startsWith('blob:') && typeof window !== 'undefined' && window.__IS_GENERATED_PAGE__) {
                    srcUrl = null;
                }
                const effectiveSrc = (srcUrl && typeof srcUrl === 'string' && srcUrl.trim().length > 0) ? srcUrl.trim() : DEFAULT_BG_AUDIO;

                const existingAudio = d.getElementById("magic-bg-audio");
                if (existingAudio) {
                    const existingAttrSrc = existingAudio.getAttribute("data-magic-src") || "";
                    if (existingAttrSrc === effectiveSrc && d.getElementById("magic-music-widget")) {
                        if (typeof existingAudio._syncTemplateAudio === 'function') {
                            existingAudio._syncTemplateAudio();
                        }
                        if (existingAudio.paused && !existingAudio._userManuallyPaused && !existingAudio._stagePaused && typeof existingAudio._checkAndPlay === 'function') {
                            existingAudio._checkAndPlay();
                        }
                        return { cleanup: d.__magicMusicCleanup || (() => { }) };
                    }
                    this.disable(d, w);
                }

                const a = d.createElement("audio");
                a.id = "magic-bg-audio";
                a.loop = true;
                a.volume = 0.4;
                a.autoplay = false;
                a.preload = "auto";
                a.setAttribute("playsinline", "");
                a.setAttribute("data-magic-src", effectiveSrc);

                if (effectiveSrc !== DEFAULT_BG_AUDIO) {
                    a.src = effectiveSrc;
                    a.onerror = () => {
                        console.warn("Custom background music failed to load. Falling back to default birthday music.");
                        a.onerror = null;
                        a.src = DEFAULT_BG_AUDIO;
                        a.load();
                        if (!a.paused && !a._stagePaused) {
                            a.play().catch(() => { });
                        }
                    };
                } else {
                    a.src = DEFAULT_BG_AUDIO;
                }
                d.body.appendChild(a);

                // Silence any template built-in background audio so two music tracks never clash or interrupt
                const silenceTemplateAudio = () => {
                    TEMPLATE_SILENCE_IDS.forEach(tId => {
                        const tAud = d.getElementById(tId);
                        if (tAud && tAud.tagName === 'AUDIO') {
                            if (tAud.dataset.magicSilenced !== '1') {
                                tAud._magicPrevMuted = tAud.muted;
                                tAud.dataset.magicSilenced = '1';
                            }
                            tAud.muted = true;
                            try { if (!tAud.paused) tAud.pause(); } catch (e) { }
                        }
                    });
                    d.querySelectorAll('#musicToggle, #musicCtrl, .ctrl[onclick*="toggleMusic"]').forEach(btn => {
                        if (btn.dataset.magicHidden !== '1') {
                            btn.dataset.magicPrevDisplay = btn.style.display || '';
                            btn.dataset.magicHidden = '1';
                            btn.style.display = 'none';
                        }
                    });
                };
                const restoreTemplateAudio = () => {
                    TEMPLATE_SILENCE_IDS.forEach(tId => {
                        const tAud = d.getElementById(tId);
                        if (tAud && tAud.dataset && tAud.dataset.magicSilenced === '1') {
                            tAud.muted = !!tAud._magicPrevMuted;
                            delete tAud.dataset.magicSilenced;
                        }
                    });
                    d.querySelectorAll('[data-magic-hidden="1"]').forEach(btn => {
                        btn.style.display = btn.dataset.magicPrevDisplay || '';
                        delete btn.dataset.magicHidden;
                        delete btn.dataset.magicPrevDisplay;
                    });
                };
                silenceTemplateAudio();

                // Checks if any of the overlays are still active/blocking
                const isBlocked = () => {
                    const hasCountdown = !!d.getElementById("magic-countdown-overlay");
                    const hasLock = !!d.getElementById("lock-overlay") || (w.lockUnlocked === false);
                    const hasCurtain = !!d.getElementById("magic-curtain-reveal-root");
                    const hasWelcome = !!d.getElementById("magic-welcome-typing-root");
                    return hasCountdown || hasLock || hasCurtain || hasWelcome;
                };

                // Inject CSS keyframes for animated music bars and premium effects
                if (!d.getElementById("magic-music-style")) {
                    const style = d.createElement("style");
                    style.id = "magic-music-style";
                    style.innerHTML = `
                    @keyframes magic-bar-bounce-0 { 0%, 100% { height: 25%; } 50% { height: 95%; } }
                    @keyframes magic-bar-bounce-1 { 0%, 100% { height: 35%; } 50% { height: 100%; } }
                    @keyframes magic-bar-bounce-2 { 0%, 100% { height: 15%; } 50% { height: 75%; } }
                    @keyframes magic-bar-bounce-3 { 0%, 100% { height: 40%; } 50% { height: 90%; } }
                    @keyframes magic-bar-bounce-4 { 0%, 100% { height: 20%; } 50% { height: 80%; } }
                    .magic-music-bar-active-0 { animation: magic-bar-bounce-0 0.7s ease-in-out infinite; }
                    .magic-music-bar-active-1 { animation: magic-bar-bounce-1 0.6s ease-in-out infinite; }
                    .magic-music-bar-active-2 { animation: magic-bar-bounce-2 0.8s ease-in-out infinite; }
                    .magic-music-bar-active-3 { animation: magic-bar-bounce-3 0.5s ease-in-out infinite; }
                    .magic-music-bar-active-4 { animation: magic-bar-bounce-4 0.7s ease-in-out infinite; }
                    
                    @keyframes magic-widget-pulse {
                        0% { box-shadow: 0 8px 24px rgba(123, 93, 246, 0.15), 0 0 0 0px rgba(123, 93, 246, 0.2); }
                        70% { box-shadow: 0 8px 24px rgba(123, 93, 246, 0.25), 0 0 0 8px rgba(123, 93, 246, 0); }
                        100% { box-shadow: 0 8px 24px rgba(123, 93, 246, 0.15), 0 0 0 0px rgba(123, 93, 246, 0); }
                    }
                    .magic-music-pulse-active { animation: magic-widget-pulse 2s infinite; }

                    @keyframes magic-status-blink {
                        0%, 100% { opacity: 1; transform: scale(1); }
                        50% { opacity: 0.35; transform: scale(0.85); }
                    }
                    @keyframes magic-play-pulse {
                        0% { box-shadow: 0 4px 12px rgba(255, 122, 47, 0.35), 0 0 0 0px rgba(255, 122, 47, 0.4); }
                        70% { box-shadow: 0 4px 12px rgba(255, 122, 47, 0.35), 0 0 0 10px rgba(255, 122, 47, 0); }
                        100% { box-shadow: 0 4px 12px rgba(255, 122, 47, 0.35), 0 0 0 0px rgba(255, 122, 47, 0); }
                    }
                    .magic-play-pulse-active { animation: magic-play-pulse 2s infinite !important; }
                `;
                    d.head.appendChild(style);
                }

                // Create floating music widget
                const widget = d.createElement("div");
                widget.id = "magic-music-widget";
                widget.style.cssText = "position: fixed; top: 20px; right: 20px; z-index: 10000; background: rgba(255, 255, 255, 0.88); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1.5px solid rgba(255, 255, 255, 0.7); width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08); transition: transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275), background 0.3s, box-shadow 0.3s;";

                // Glassmorphic sliding tooltip
                const tooltip = d.createElement("div");
                tooltip.id = "magic-music-tooltip";
                tooltip.style.cssText = "position: fixed; top: 28px; right: 74px; z-index: 10000; background: rgba(123, 93, 246, 0.9); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); color: white; padding: 6px 12px; border-radius: 10px; font-family: 'Poppins', sans-serif; font-size: 0.68rem; font-weight: 600; opacity: 0; pointer-events: none; transition: opacity 0.3s, transform 0.3s; transform: translateX(10px); box-shadow: 0 4px 12px rgba(123, 93, 246, 0.2); border: 1px solid rgba(255, 255, 255, 0.15); white-space: nowrap;";
                tooltip.innerText = w.currentLang === 'hi' ? 'संगीत बंद/चालू करें' : 'Tap to mute music';
                d.body.appendChild(tooltip);

                const wave = d.createElement("div");
                wave.style.cssText = "display: flex; align-items: flex-end; gap: 2.5px; width: 20px; height: 16px;";

                const bars = [];
                for (let i = 0; i < 5; i++) {
                    const bar = d.createElement("div");
                    bar.style.cssText = "width: 2.5px; height: 30%; background: linear-gradient(to top, #ff7a2f, #7b5df6); border-radius: 1.5px; transition: height 0.2s;";
                    wave.appendChild(bar);
                    bars.push(bar);
                }
                widget.appendChild(wave);

                // Muted Speaker Icon to replace the background music icon
                const muteIcon = d.createElement("i");
                muteIcon.className = "fas fa-volume-mute";
                muteIcon.style.cssText = "color: #7b5df6; font-size: 1.1rem; display: none;";
                widget.appendChild(muteIcon);

                d.body.appendChild(widget);

                const startBars = () => {
                    bars.forEach((bar, idx) => {
                        bar.classList.add(`magic-music-bar-active-${idx}`);
                    });
                    widget.classList.add("magic-music-pulse-active");
                    wave.style.display = 'flex';
                    muteIcon.style.display = 'none';
                };

                const stopBars = () => {
                    bars.forEach((bar, idx) => {
                        bar.classList.remove(`magic-music-bar-active-${idx}`);
                        bar.style.height = "30%";
                    });
                    widget.classList.remove("magic-music-pulse-active");
                    wave.style.display = 'none';
                    muteIcon.style.display = 'block';
                };

                // Set initial visual state to muted/paused
                stopBars();

                // Listeners to toggle animation state based on actual media playback
                a.addEventListener('play', startBars);
                a.addEventListener('playing', startBars);
                a.addEventListener('pause', stopBars);
                a.addEventListener('ended', stopBars);

                a.addEventListener('volumechange', () => {
                    if (a.muted || a.volume === 0) {
                        stopBars();
                    } else if (!a.paused) {
                        startBars();
                    }
                });

                // User manual pause tracker & shared interruption coordinator
                let userManuallyPaused = false;
                a._userManuallyPaused = false;
                const coord = getOrCreateAudioCoordinator(d, w);

                const playAudio = () => {
                    if (isBlocked() || a._stagePaused) return;
                    checkAndPlay();
                };

                const removeUnlockListeners = () => {
                    d.removeEventListener('click', playAudio);
                    d.removeEventListener('keydown', playAudio);
                    try {
                        const pWin = getDocParentWindow();
                        if (pWin && pWin.document && pWin.document !== d) {
                            pWin.document.removeEventListener('click', playAudio);
                            pWin.document.removeEventListener('keydown', playAudio);
                        }
                    } catch (err) { }
                };

                coord.setBgTrack(a, {
                    mode: 'magic',
                    isBlocked,
                    getManualPaused: () => userManuallyPaused,
                    setManualPaused: (v) => { userManuallyPaused = !!v; },
                    onStartPlaybackOk: removeUnlockListeners
                });

                const checkAndPlay = () => coord.checkAndPlay();
                a._syncTemplateAudio = silenceTemplateAudio;

                widget.onclick = () => {
                    if (isBlocked() || a._stagePaused) return;
                    if (a.paused) {
                        coord.markManualPause(false);
                        checkAndPlay();
                    } else {
                        coord.markManualPause(true);
                        a.pause();
                    }
                };

                widget.onmouseenter = () => {
                    widget.style.transform = "scale(1.08)";
                    widget.style.boxShadow = "0 10px 28px rgba(123, 93, 246, 0.15)";
                    tooltip.style.opacity = "1";
                    tooltip.style.transform = "translateX(0)";
                };
                widget.onmouseleave = () => {
                    widget.style.transform = "scale(1)";
                    widget.style.boxShadow = "0 8px 24px rgba(0, 0, 0, 0.08)";
                    tooltip.style.opacity = "0";
                    tooltip.style.transform = "translateX(10px)";
                };

                // Listen to DOM mutations to automatically trigger once overlays are removed
                const observer = new MutationObserver(() => {
                    if (!isBlocked()) {
                        checkAndPlay();
                        observer.disconnect();
                    }
                });
                observer.observe(d.body, { childList: true, subtree: true });

                // Listen to specific custom events dispatched when features finish
                window.addEventListener('lockUnlocked', checkAndPlay);
                window.addEventListener('curtainOpened', checkAndPlay);
                window.addEventListener('welcomeTypingFinished', checkAndPlay);
                window.addEventListener('countdownFinished', checkAndPlay);
                try { (w || window).addEventListener('lockUnlocked', checkAndPlay); } catch (e) { }
                try { (w || window).addEventListener('curtainOpened', checkAndPlay); } catch (e) { }
                try { (w || window).addEventListener('welcomeTypingFinished', checkAndPlay); } catch (e) { }
                try { (w || window).addEventListener('countdownFinished', checkAndPlay); } catch (e) { }

                d.addEventListener('click', playAudio);
                d.addEventListener('keydown', playAudio);
                try {
                    const pWin = getDocParentWindow();
                    if (pWin && pWin.document && pWin.document !== d) {
                        pWin.document.addEventListener('click', playAudio);
                        pWin.document.addEventListener('keydown', playAudio);
                    }
                } catch (err) { }

                // Try to play initially (will only succeed if not blocked and browser allows)
                checkAndPlay();

                const cleanupFn = () => {
                    restoreTemplateAudio();
                    coord.clearMagicTrack();
                    try {
                        a.pause();
                        a.currentTime = 0;
                        a.src = "";
                        a.load();
                    } catch (e) { }
                    a.remove();
                    widget?.remove();
                    tooltip?.remove();
                    observer?.disconnect();
                    window.removeEventListener('lockUnlocked', checkAndPlay);
                    window.removeEventListener('curtainOpened', checkAndPlay);
                    window.removeEventListener('welcomeTypingFinished', checkAndPlay);
                    window.removeEventListener('countdownFinished', checkAndPlay);
                    try { (w || window).removeEventListener('lockUnlocked', checkAndPlay); } catch (e) { }
                    try { (w || window).removeEventListener('curtainOpened', checkAndPlay); } catch (e) { }
                    try { (w || window).removeEventListener('welcomeTypingFinished', checkAndPlay); } catch (e) { }
                    try { (w || window).removeEventListener('countdownFinished', checkAndPlay); } catch (e) { }
                    try { (w || window).removeEventListener('pagehide', cleanupFn); } catch (e) { }
                    try { (w || window).removeEventListener('unload', cleanupFn); } catch (e) { }
                    removeUnlockListeners();
                    if (d) d.__magicMusicCleanup = null;
                };

                try { (w || window).addEventListener('pagehide', cleanupFn); } catch (e) { }
                try { (w || window).addEventListener('unload', cleanupFn); } catch (e) { }

                if (d) d.__magicMusicCleanup = cleanupFn;

                return {
                    cleanup: cleanupFn
                };
            },
            disable(d, w) {
                if (d?.__magicMusicCleanup) {
                    try { d.__magicMusicCleanup(); } catch (e) { }
                    d.__magicMusicCleanup = null;
                }
                const a = d?.getElementById("magic-bg-audio");
                if (a) {
                    try {
                        a.pause();
                        a.currentTime = 0;
                        a.src = "";
                        a.load();
                    } catch (e) { }
                    a.remove();
                }
                d?.getElementById("magic-music-widget")?.remove();
                d?.getElementById("magic-music-tooltip")?.remove();
            }
        },

        voiceNote: {
            enable(d, w, userName, customText, audio) {
                const defaultVoiceSample = "/assets/sounds/unlocked.mp3";
                let srcUrl = audio || customText || defaultVoiceSample;
                if (typeof srcUrl === 'string' && srcUrl.startsWith('blob:') && typeof window !== 'undefined' && window.__IS_GENERATED_PAGE__) {
                    srcUrl = defaultVoiceSample;
                }
                if (!srcUrl) return {};
                if (d.getElementById("magic-voice-note-section")) return {};

                // Ensure FontAwesome is loaded in the iframe
                if (!d.getElementById("fa-css-link")) {
                    const fa = d.createElement("link");
                    fa.id = "fa-css-link";
                    fa.rel = "stylesheet";
                    fa.href = "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css";
                    d.head.appendChild(fa);
                }

                const section = d.createElement("section");
                section.id = "magic-voice-note-section";
                section.style.cssText = "padding: clamp(20px, 3vw, 32px) clamp(16px, 2.5vw, 24px); text-align: center; background: rgba(255, 255, 255, 0.45); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); border-radius: clamp(20px, 2.5vw, 32px); margin: clamp(1.5rem, 2.5vw, 2.2rem) auto; width: 92%; max-width: 560px; box-sizing: border-box; align-self: center; border: 1px solid rgba(255, 255, 255, 0.6); display: flex; flex-direction: column; align-items: center; gap: clamp(14px, 2vw, 20px); box-shadow: 0 20px 50px rgba(123, 93, 246, 0.1), 0 10px 20px rgba(0,0,0,0.03); transition: all 0.4s ease;";

                const title = d.createElement("h2");
                title.style.cssText = "font-family: 'Great Vibes', cursive; font-size: clamp(1.8rem, 3vw, 2.4rem); color: #ff7a2f; margin: 0; display: flex; align-items: center; justify-content: center; gap: 10px; font-weight: 500;";
                title.innerHTML = '<i class="fas fa-microphone-alt" style="font-size: 1.8rem; background: linear-gradient(135deg, #ff7a2f, #7b5df6); -webkit-background-clip: text; -webkit-text-fill-color: transparent;"></i> ' + (w.currentLang === 'hi' ? 'आपके लिए एक वॉइस नोट' : 'Voice Note For You');
                section.appendChild(title);

                // Container supporting waveform + advanced audio controls
                const playerContainer = d.createElement("div");
                playerContainer.style.cssText = "display: flex; flex-direction: column; gap: 14px; background: rgba(255, 255, 255, 0.9); padding: clamp(14px, 2vw, 20px) clamp(16px, 2vw, 24px); border-radius: 30px; border: 1.5px solid rgba(255, 255, 255, 0.8); box-shadow: 0 10px 30px rgba(123, 93, 246, 0.05); width: min(100%, 420px); box-sizing: border-box;";

                // Row 1: Play, Waveform, Elapsed Time
                const mainRow = d.createElement("div");
                mainRow.style.cssText = "display: flex; align-items: center; gap: 12px; width: 100%;";

                const playBtn = d.createElement("button");
                playBtn.style.cssText = "background: linear-gradient(135deg, #ff7a2f, #ff9e67); color: white; border: none; width: clamp(46px, 4vw, 56px); height: clamp(46px, 4vw, 56px); border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; font-size: clamp(1.1rem, 1.6vw, 1.35rem); transition: transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275), box-shadow 0.3s; box-shadow: 0 4px 12px rgba(255, 122, 47, 0.3); flex-shrink: 0; outline: none; position: relative;";
                playBtn.innerHTML = '<i class="fas fa-play" style="margin-left: 2px;"></i>';

                playBtn.onmouseenter = () => { playBtn.style.transform = 'scale(1.06)'; };
                playBtn.onmouseleave = () => { playBtn.style.transform = 'scale(1)'; };
                mainRow.appendChild(playBtn);

                // Interactive Waveform Visualizer (35 premium bars)
                const waveformContainer = d.createElement("div");
                waveformContainer.style.cssText = "flex: 1; display: flex; align-items: center; gap: 3.5px; height: 38px; cursor: pointer; position: relative; padding: 0 4px;";

                const barHeights = [15, 25, 35, 20, 45, 55, 30, 60, 75, 50, 85, 95, 60, 80, 70, 50, 45, 65, 80, 90, 75, 60, 45, 35, 50, 40, 60, 30, 45, 25, 35, 20, 25, 15, 10];
                const bars = [];
                barHeights.forEach((h) => {
                    const bar = d.createElement("div");
                    bar.style.cssText = `flex: 1; height: ${h}%; background: rgba(0, 0, 0, 0.08); border-radius: 2px; transition: background 0.2s, transform 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275); transform-origin: center;`;
                    waveformContainer.appendChild(bar);
                    bars.push(bar);
                });
                mainRow.appendChild(waveformContainer);

                const timeLabel = d.createElement("span");
                timeLabel.style.cssText = "font-size: 0.8rem; color: #555; font-family: 'Poppins', sans-serif; min-width: 38px; text-align: right; font-weight: 500; user-select: none;";
                timeLabel.innerText = "0:00";
                mainRow.appendChild(timeLabel);

                playerContainer.appendChild(mainRow);

                // Row 2: Speed Control & Volume (Mute) - Download removed per user request
                const controlRow = d.createElement("div");
                controlRow.style.cssText = "display: flex; align-items: center; justify-content: space-between; border-top: 1px solid rgba(0, 0, 0, 0.05); padding-top: 8px; width: 100%; margin-top: 2px;";

                const leftControls = d.createElement("div");
                leftControls.style.cssText = "display: flex; align-items: center; gap: 12px;";

                // Playback Rate (Speed Toggle)
                const speedBtn = d.createElement("button");
                speedBtn.style.cssText = "background: rgba(0, 0, 0, 0.04); color: #555; border: none; padding: 4px 10px; border-radius: 12px; font-size: 0.72rem; font-family: 'Poppins', sans-serif; font-weight: 600; cursor: pointer; transition: all 0.2s; outline: none;";
                speedBtn.innerText = "1.0x";
                const speeds = [1, 1.25, 1.5, 2];
                let speedIdx = 0;

                speedBtn.onclick = () => {
                    speedIdx = (speedIdx + 1) % speeds.length;
                    const newSpeed = speeds[speedIdx];
                    audioObj.defaultPlaybackRate = newSpeed;
                    audioObj.playbackRate = newSpeed;
                    speedBtn.innerText = newSpeed.toFixed(1) + "x";
                    if (newSpeed !== 1) {
                        speedBtn.style.background = "rgba(255, 122, 47, 0.12)";
                        speedBtn.style.color = "#ff7a2f";
                    } else {
                        speedBtn.style.background = "rgba(0, 0, 0, 0.04)";
                        speedBtn.style.color = "#555";
                    }
                };
                leftControls.appendChild(speedBtn);

                // Speaker Mute/Unmute
                const muteBtn = d.createElement("button");
                muteBtn.style.cssText = "background: none; border: none; color: #777; cursor: pointer; font-size: 0.85rem; padding: 4px; display: flex; align-items: center; justify-content: center; transition: color 0.2s; outline: none;";
                muteBtn.innerHTML = '<i class="fas fa-volume-up"></i>';
                let isMuted = false;

                muteBtn.onclick = () => {
                    isMuted = !isMuted;
                    audioObj.muted = isMuted;
                    if (isMuted) {
                        muteBtn.innerHTML = '<i class="fas fa-volume-mute"></i>';
                        muteBtn.style.color = "#ff3366";
                    } else {
                        muteBtn.innerHTML = '<i class="fas fa-volume-up"></i>';
                        muteBtn.style.color = "#777";
                    }
                };
                leftControls.appendChild(muteBtn);
                controlRow.appendChild(leftControls);
                playerContainer.appendChild(controlRow);

                section.appendChild(playerContainer);

                const audioObj = d.createElement("audio");
                audioObj.id = "magic-voice-note-audio";
                audioObj.dataset.magicInterrupt = "true";
                audioObj.src = srcUrl;
                audioObj.preload = "metadata";
                audioObj.onerror = () => {
                    if (audioObj.src !== defaultVoiceSample) {
                        audioObj.src = defaultVoiceSample;
                        audioObj.load();
                    }
                };
                section.appendChild(audioObj);

                let isPlaying = false;
                let animId = null;

                const formatTime = (secs) => {
                    if (isNaN(secs)) return "0:00";
                    const m = Math.floor(secs / 60);
                    const s = Math.floor(secs % 60);
                    return `${m}:${s.toString().padStart(2, '0')}`;
                };

                // Dynamic sine-wave breathing animation loop for playing waveform bars
                const updateWaveAnimation = () => {
                    if (!isPlaying) return;

                    const percent = audioObj.duration ? (audioObj.currentTime / audioObj.duration) * 100 : 0;
                    const activeBarCount = Math.floor((percent / 100) * bars.length);
                    const timeFactor = Date.now() / 150;

                    bars.forEach((bar, idx) => {
                        if (idx < activeBarCount) {
                            bar.style.background = "linear-gradient(to bottom, #ff7a2f, #7b5df6)";
                            const scale = 1.12 + Math.sin(timeFactor + idx * 0.4) * 0.28;
                            bar.style.transform = `scaleY(${scale})`;
                        } else {
                            bar.style.background = "rgba(0, 0, 0, 0.08)";
                            bar.style.transform = "scaleY(1)";
                        }
                    });

                    animId = requestAnimationFrame(updateWaveAnimation);
                };

                // Magnetic Ripple Hover Effect
                waveformContainer.onmousemove = (e) => {
                    const rect = waveformContainer.getBoundingClientRect();
                    const mouseX = e.clientX - rect.left;
                    const percentX = mouseX / rect.width;
                    const hoverIdx = Math.floor(percentX * bars.length);

                    bars.forEach((bar, idx) => {
                        const distance = Math.abs(idx - hoverIdx);
                        const percent = audioObj.duration ? (audioObj.currentTime / audioObj.duration) * 100 : 0;
                        const isActive = idx < Math.floor((percent / 100) * bars.length);

                        if (distance <= 4) {
                            const factor = 1 + (4 - distance) * 0.14;
                            const baseScale = isActive ? 1.15 : 1.0;
                            bar.style.transform = `scaleY(${baseScale * factor})`;
                            if (!isActive) {
                                bar.style.background = "rgba(123, 93, 246, 0.25)";
                            }
                        } else {
                            if (!isPlaying) {
                                const baseScale = isActive ? 1.15 : 1.0;
                                bar.style.transform = `scaleY(${baseScale})`;
                                if (!isActive) {
                                    bar.style.background = "rgba(0, 0, 0, 0.08)";
                                }
                            }
                        }
                    });
                };

                waveformContainer.onmouseleave = () => {
                    if (!isPlaying) {
                        const percent = audioObj.duration ? (audioObj.currentTime / audioObj.duration) * 100 : 0;
                        const activeBarCount = Math.floor((percent / 100) * bars.length);
                        bars.forEach((bar, idx) => {
                            if (idx < activeBarCount) {
                                bar.style.background = "linear-gradient(to bottom, #ff7a2f, #7b5df6)";
                                bar.style.transform = "scaleY(1.15)";
                            } else {
                                bar.style.background = "rgba(0, 0, 0, 0.08)";
                                bar.style.transform = "scaleY(1)";
                            }
                        });
                    }
                };

                const applyPlaybackSpeed = () => {
                    if (audioObj && speeds && speeds[speedIdx] !== undefined) {
                        if (audioObj.playbackRate !== speeds[speedIdx]) {
                            audioObj.playbackRate = speeds[speedIdx];
                        }
                    }
                };

                audioObj.addEventListener('play', applyPlaybackSpeed);
                audioObj.addEventListener('playing', applyPlaybackSpeed);
                audioObj.addEventListener('seeked', applyPlaybackSpeed);
                audioObj.addEventListener('canplay', applyPlaybackSpeed);
                audioObj.addEventListener('ratechange', applyPlaybackSpeed);

                audioObj.addEventListener('loadedmetadata', () => {
                    applyPlaybackSpeed();
                    timeLabel.innerText = formatTime(audioObj.duration);
                });

                audioObj.addEventListener('timeupdate', () => {
                    applyPlaybackSpeed();
                    // If not playing (e.g. paused/seeking), manually update static states
                    if (!isPlaying) {
                        const percent = audioObj.duration ? (audioObj.currentTime / audioObj.duration) * 100 : 0;
                        const activeBarCount = Math.floor((percent / 100) * bars.length);
                        bars.forEach((bar, idx) => {
                            if (idx < activeBarCount) {
                                bar.style.background = "linear-gradient(to bottom, #ff7a2f, #7b5df6)";
                                bar.style.transform = "scaleY(1.15)";
                            } else {
                                bar.style.background = "rgba(0, 0, 0, 0.08)";
                                bar.style.transform = "scaleY(1)";
                            }
                        });
                    }
                    timeLabel.innerText = formatTime(audioObj.currentTime);
                });

                audioObj.addEventListener('ended', () => {
                    isPlaying = false;
                    if (animId) cancelAnimationFrame(animId);
                    playBtn.innerHTML = '<i class="fas fa-play" style="margin-left: 2px;"></i>';
                    playBtn.classList.remove("magic-play-pulse-active");
                    bars.forEach(bar => {
                        bar.style.background = "rgba(0, 0, 0, 0.08)";
                        bar.style.transform = "scaleY(1)";
                    });
                    timeLabel.innerText = formatTime(audioObj.duration);
                });

                playBtn.onclick = () => {
                    if (isPlaying) {
                        audioObj.pause();
                        isPlaying = false;
                        if (animId) cancelAnimationFrame(animId);
                        playBtn.innerHTML = '<i class="fas fa-play" style="margin-left: 2px;"></i>';
                        playBtn.classList.remove("magic-play-pulse-active");
                    } else {
                        audioObj.play().catch(e => console.log(e));
                        isPlaying = true;
                        updateWaveAnimation();
                        playBtn.innerHTML = '<i class="fas fa-pause"></i>';
                        playBtn.classList.add("magic-play-pulse-active");
                    }
                };

                waveformContainer.onclick = (e) => {
                    const rect = waveformContainer.getBoundingClientRect();
                    const pos = (e.clientX - rect.left) / rect.width;
                    if (audioObj.duration) audioObj.currentTime = pos * audioObj.duration;
                };

                if (typeof insertSectionBeforeFinal === 'function') {
                    insertSectionBeforeFinal(d, section);
                } else {
                    const container = d.getElementById('sections-container') || d.body;
                    container.appendChild(section);
                }
                scrollToElement(d, section);
                const cleanupVoice = () => {
                    isPlaying = false;
                    if (animId) cancelAnimationFrame(animId);
                    try {
                        audioObj.pause();
                        audioObj.currentTime = 0;
                        audioObj.src = "";
                        audioObj.load();
                    } catch (e) { }
                    section.remove();
                };
                section._cleanupVoiceNote = cleanupVoice;
                return { cleanup: cleanupVoice };
            },
            disable(d) {
                const sec = d?.getElementById("magic-voice-note-section");
                if (sec && typeof sec._cleanupVoiceNote === 'function') {
                    try { sec._cleanupVoiceNote(); return; } catch (e) { }
                }
                const aud = d?.getElementById("magic-voice-note-audio");
                if (aud) {
                    try { aud.pause(); aud.currentTime = 0; aud.src = ""; aud.load(); } catch (e) { }
                    aud.remove();
                }
                sec?.remove();
            }
        },

        countdown: {
            enable(d, w, userName, customText, images, customEmoji, audio, spotifyEmbedUrl, youtubeEmbedUrl, instagramEmbedUrl, mediaUrl) {
                if (!customText) return {};

                let isRuntime = false;
                let runtimeSeconds = 10;
                if (typeof customText === 'object' && customText) {
                    if (customText.mode === 'runtime' || (customText.text && String(customText.text).startsWith('runtime:'))) {
                        isRuntime = true;
                        runtimeSeconds = Number(customText.duration) || parseInt(String(customText.text).replace('runtime:', ''), 10) || 10;
                    }
                } else if (typeof customText === 'string' && customText.startsWith('runtime:')) {
                    isRuntime = true;
                    runtimeSeconds = parseInt(customText.replace('runtime:', ''), 10) || 10;
                }

                let targetTime;
                if (isRuntime) {
                    targetTime = Date.now() + (runtimeSeconds * 1000);
                } else {
                    const parseLocalTime = (str) => {
                        if (typeof str !== 'string') return new Date(str);
                        const parts = str.split('T');
                        if (parts.length !== 2) return new Date(str);
                        const dateParts = parts[0].split('-');
                        const timeParts = parts[1].split(':');
                        if (dateParts.length !== 3 || timeParts.length < 2) return new Date(str);
                        return new Date(
                            parseInt(dateParts[0], 10),
                            parseInt(dateParts[1], 10) - 1,
                            parseInt(dateParts[2], 10),
                            parseInt(timeParts[0], 10),
                            parseInt(timeParts[1], 10),
                            0, 0
                        );
                    };

                    const targetTimeStr = (typeof customText === 'object' && customText.text) ? customText.text : (typeof customText === 'string' ? customText : '');
                    targetTime = parseLocalTime(targetTimeStr).getTime();
                    if (isNaN(targetTime)) return {};

                    const now = Date.now();
                    if (now >= targetTime) return {}; // Already passed
                }

                const existing = d.getElementById("magic-countdown-overlay");
                if (existing) {
                    if (existing._timerInterval) {
                        clearInterval(existing._timerInterval);
                    }
                    existing.remove();
                }

                const THEMES = {
                    'romantic-couple': {
                        id: 'romantic-couple',
                        name: 'Romantic Couple',
                        titleEn: 'The Surprise Begins In',
                        titleHi: 'सरप्राइज खुलने में...',
                        cardSubtitleEn: '✦ SPECIAL SURPRISE MOMENT ✦',
                        cardSubtitleHi: '✦ स्पेशल सरप्राइज मोमेंट ✦',
                        badgeIcon: '💖',
                        badgeBg: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)',
                        cardBg: 'rgba(255, 255, 255, 0.82)',
                        cardBorder: 'rgba(255, 255, 255, 0.94)',
                        cardShadow: '0 24px 54px rgba(219, 39, 119, 0.18), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
                        cardSubColor: '#be185d',
                        haloGradient: 'radial-gradient(circle, #f472b6 0%, #fda4af 60%, transparent 100%)',
                        decorLeft: '♡',
                        decorRight: '♡',
                        decorUnder: '♡',
                        bgGradient: 'linear-gradient(135deg, #fff0f3 0%, #fde2e4 45%, #fbcfe8 100%)',
                        textColor: '#9d174d',
                        titleColor: '#be185d',
                        pillBg: 'rgba(255, 255, 255, 0.62)',
                        pillBorder: 'rgba(255, 255, 255, 0.88)',
                        pillShadow: '0 16px 36px rgba(219, 39, 119, 0.18), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
                        numColor: '#9d174d',
                        colonColor: '#ec4899',
                        labelColor: '#be185d',
                        defaultMedia: '/assets/media/countdown/theme-couple.jpg',
                        confettiColors: ['#ff4081', '#f06292', '#f48fb1', '#ffffff', '#ff80ab', '#ad1457'],
                        particleEmoji: ['💖', '💕', '🌸', '✨', '🤍']
                    },
                    'birthday-bear': {
                        id: 'birthday-bear',
                        name: 'Birthday Bear',
                        titleEn: 'The Surprise Begins In',
                        titleHi: 'सरप्राइज खुलने में...',
                        cardSubtitleEn: '✦ BIRTHDAY CELEBRATION ✦',
                        cardSubtitleHi: '✦ जन्मदिन का जश्न ✦',
                        badgeIcon: '🎂',
                        badgeBg: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                        cardBg: 'rgba(255, 255, 255, 0.86)',
                        cardBorder: 'rgba(255, 255, 255, 0.95)',
                        cardShadow: '0 24px 54px rgba(217, 119, 6, 0.18), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
                        cardSubColor: '#b45309',
                        haloGradient: 'radial-gradient(circle, #fbbf24 0%, #fde68a 60%, transparent 100%)',
                        decorLeft: '⊰',
                        decorRight: '⊱',
                        decorUnder: '♥',
                        bgGradient: 'linear-gradient(135deg, #fffdf0 0%, #fef3c7 45%, #fde68a 100%)',
                        textColor: '#9a3412',
                        titleColor: '#b45309',
                        pillBg: 'rgba(255, 255, 255, 0.68)',
                        pillBorder: 'rgba(255, 255, 255, 0.92)',
                        pillShadow: '0 16px 36px rgba(217, 119, 6, 0.18), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
                        numColor: '#991b1b',
                        colonColor: '#ea580c',
                        labelColor: '#9a3412',
                        defaultMedia: '/assets/media/countdown/theme-bear.jpg',
                        confettiColors: ['#ffca28', '#ff7043', '#ec407a', '#26a69a', '#ab47bc', '#ffd54f'],
                        particleEmoji: ['🎉', '⭐', '🎈', '✨', '🍰']
                    },
                    'star-kitten': {
                        id: 'star-kitten',
                        name: 'Sleeping Star Kitten',
                        titleEn: 'The Surprise Begins In',
                        titleHi: 'सरप्राइज खुलने में...',
                        cardSubtitleEn: '✦ MAGICAL STARRY NIGHT ✦',
                        cardSubtitleHi: '✦ तारों भरी रात ✦',
                        badgeIcon: '⭐',
                        badgeBg: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
                        cardBg: 'rgba(255, 255, 255, 0.82)',
                        cardBorder: 'rgba(255, 255, 255, 0.94)',
                        cardShadow: '0 24px 54px rgba(124, 58, 237, 0.18), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
                        cardSubColor: '#6d28d9',
                        haloGradient: 'radial-gradient(circle, #c084fc 0%, #ddd6fe 60%, transparent 100%)',
                        decorLeft: '♡',
                        decorRight: '♡',
                        decorUnder: '♡',
                        bgGradient: 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 45%, #ddd6fe 100%)',
                        textColor: '#5b21b6',
                        titleColor: '#6d28d9',
                        pillBg: 'rgba(255, 255, 255, 0.62)',
                        pillBorder: 'rgba(255, 255, 255, 0.88)',
                        pillShadow: '0 16px 36px rgba(124, 58, 237, 0.18), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
                        numColor: '#4c1d95',
                        colonColor: '#7c3aed',
                        labelColor: '#5b21b6',
                        defaultMedia: '/assets/media/countdown/theme-star-cat.jpg',
                        confettiColors: ['#c084fc', '#a855f7', '#7c3aed', '#ffffff', '#fde047'],
                        particleEmoji: ['⭐', '✨', '🌙', '💜', '☁️']
                    },
                    'lavender-bouquet': {
                        id: 'lavender-bouquet',
                        name: 'Lavender Bouquet',
                        titleEn: 'The Surprise Begins In',
                        titleHi: 'सरप्राइज खुलने में...',
                        cardSubtitleEn: '✦ FLORAL BOUQUET MOMENT ✦',
                        cardSubtitleHi: '✦ महकते फूलों का तोहफा ✦',
                        badgeIcon: '🌸',
                        badgeBg: 'linear-gradient(135deg, #d946ef 0%, #a21caf 100%)',
                        cardBg: 'rgba(255, 255, 255, 0.82)',
                        cardBorder: 'rgba(255, 255, 255, 0.94)',
                        cardShadow: '0 24px 54px rgba(162, 28, 175, 0.18), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
                        cardSubColor: '#86198f',
                        haloGradient: 'radial-gradient(circle, #e879f9 0%, #f3e8ff 60%, transparent 100%)',
                        decorLeft: '❧',
                        decorRight: '❧',
                        decorUnder: '♡',
                        bgGradient: 'linear-gradient(135deg, #faf5ff 0%, #f3e8ff 45%, #e9d5ff 100%)',
                        textColor: '#701a75',
                        titleColor: '#86198f',
                        pillBg: 'rgba(255, 255, 255, 0.62)',
                        pillBorder: 'rgba(255, 255, 255, 0.88)',
                        pillShadow: '0 16px 36px rgba(162, 28, 175, 0.18), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
                        numColor: '#701a75',
                        colonColor: '#c026d3',
                        labelColor: '#86198f',
                        defaultMedia: '/assets/media/countdown/theme-bouquet.jpg',
                        confettiColors: ['#e879f9', '#c026d3', '#a21caf', '#ffffff', '#f472b6'],
                        particleEmoji: ['🌸', '🦋', '💐', '✨', '💜']
                    },
                    'sunset-cat': {
                        id: 'sunset-cat',
                        name: 'Sunset Kitten',
                        titleEn: 'The Surprise Begins In',
                        titleHi: 'सरप्राइज खुलने में...',
                        cardSubtitleEn: '✦ GOLDEN SUNSET MAGIC ✦',
                        cardSubtitleHi: '✦ सुनहरी शाम का जादू ✦',
                        badgeIcon: '☀️',
                        badgeBg: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                        cardBg: 'rgba(255, 255, 255, 0.84)',
                        cardBorder: 'rgba(255, 255, 255, 0.95)',
                        cardShadow: '0 24px 54px rgba(234, 88, 12, 0.18), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
                        cardSubColor: '#c2410c',
                        haloGradient: 'radial-gradient(circle, #fb923c 0%, #fed7aa 60%, transparent 100%)',
                        decorLeft: '♡',
                        decorRight: '♡',
                        decorUnder: '♡',
                        bgGradient: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 35%, #fed7aa 70%, #fecdd3 100%)',
                        textColor: '#9a3412',
                        titleColor: '#c2410c',
                        pillBg: 'rgba(255, 255, 255, 0.64)',
                        pillBorder: 'rgba(255, 255, 255, 0.88)',
                        pillShadow: '0 16px 36px rgba(234, 88, 12, 0.18), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
                        numColor: '#9a3412',
                        colonColor: '#ea580c',
                        labelColor: '#c2410c',
                        defaultMedia: '/assets/media/countdown/theme-sunset-cat.jpg',
                        confettiColors: ['#fb7185', '#f43f5e', '#fb923c', '#ffffff', '#fde047'],
                        particleEmoji: ['🐾', '☀️', '☁️', '🧡', '✨']
                    },
                    'midnight-stars': {
                        id: 'midnight-stars',
                        name: 'Midnight Celestial',
                        titleEn: 'The Surprise Begins In',
                        titleHi: 'सरप्राइज खुलने में...',
                        cardSubtitleEn: '✦ MIDNIGHT CELESTIAL MAGIC ✦',
                        cardSubtitleHi: '✦ मिडनाइट सेलेस्टियल मैजिक ✦',
                        badgeIcon: '🌙',
                        badgeBg: 'linear-gradient(135deg, #38bdf8 0%, #1d4ed8 100%)',
                        cardBg: 'rgba(18, 24, 54, 0.74)',
                        cardBorder: 'rgba(255, 255, 255, 0.32)',
                        cardShadow: '0 24px 56px rgba(0, 0, 0, 0.7), 0 0 30px rgba(56, 189, 248, 0.15), inset 0 1px 2px rgba(255, 255, 255, 0.28)',
                        cardSubColor: '#facc15',
                        haloGradient: 'radial-gradient(circle, rgba(56, 189, 248, 0.4) 0%, rgba(129, 140, 248, 0.15) 50%, transparent 100%)',
                        decorLeft: '★',
                        decorRight: '★',
                        decorUnder: '★',
                        bgGradient: 'radial-gradient(ellipse at top, #141b3d 0%, #0a0d24 60%, #030511 100%)',
                        textColor: '#f8fafc',
                        titleColor: '#f1f5f9',
                        pillBg: 'rgba(255, 255, 255, 0.12)',
                        pillBorder: 'rgba(255, 255, 255, 0.32)',
                        pillShadow: '0 16px 40px rgba(0, 0, 0, 0.6), inset 0 1px 2px rgba(255, 255, 255, 0.25)',
                        numColor: '#ffffff',
                        colonColor: '#facc15',
                        labelColor: '#cbd5e1',
                        defaultMedia: '/assets/media/countdown/theme-midnight.jpg',
                        confettiColors: ['#facc15', '#38bdf8', '#818cf8', '#ffffff', '#c084fc'],
                        particleEmoji: ['⭐', '🌟', '🌙', '✨', '💫']
                    }
                };

                let mediaSource = (mediaUrl !== undefined && mediaUrl !== '') ? mediaUrl : ((typeof images === 'string' && images) ? images : (images && images.length ? images[0] : '')) || (typeof customText === 'object' ? customText.mediaUrl : '') || (typeof audio === 'string' && (audio.endsWith('.webm') || audio.endsWith('.png') || audio.endsWith('.jpg') || audio.endsWith('.mp4') || audio.endsWith('.webp')) ? audio : '') || '';
                if (mediaSource === 'none' || mediaSource === 'null' || mediaSource === false) {
                    mediaSource = '';
                }

                // Detect selected theme
                let selectedTheme = THEMES['romantic-couple'];
                const mediaStr = String(mediaSource || '');
                const isNone = (mediaSource === 'none' || mediaUrl === 'none');
                if (mediaStr.includes('bear')) selectedTheme = THEMES['birthday-bear'];
                else if (mediaStr.includes('star-cat') || mediaStr.includes('star_cat')) selectedTheme = THEMES['star-kitten'];
                else if (mediaStr.includes('bouquet')) selectedTheme = THEMES['lavender-bouquet'];
                else if (mediaStr.includes('sunset')) selectedTheme = THEMES['sunset-cat'];
                else if (mediaStr.includes('midnight')) selectedTheme = THEMES['midnight-stars'];
                else if (mediaStr.includes('couple')) selectedTheme = THEMES['romantic-couple'];
                else if (mediaStr.match(/\.(webm|mp4|mov)$/i) || isNone || mediaStr.includes('10000098') || mediaStr.includes('3565')) selectedTheme = THEMES['midnight-stars'];

                // Detect custom title override
                let headerText = '';
                if (typeof customText === 'object' && customText && customText.title) {
                    headerText = String(customText.title).trim();
                } else if (typeof customEmoji === 'string' && customEmoji.trim()) {
                    headerText = customEmoji.trim();
                } else if (w?.customData?.get?.('countdown')?.title) {
                    headerText = String(w.customData.get('countdown').title).trim();
                } else if (typeof window !== 'undefined' && window.customData?.get?.('countdown')?.title) {
                    headerText = String(window.customData.get('countdown').title).trim();
                } else if (w?.parent?.customData?.get?.('countdown')?.title) {
                    headerText = String(w.parent.customData.get('countdown').title).trim();
                } else if (typeof window !== 'undefined' && window.parent?.customData?.get?.('countdown')?.title) {
                    headerText = String(window.parent.customData.get('countdown').title).trim();
                } else if (d?.defaultView?.parent?.customData?.get?.('countdown')?.title) {
                    headerText = String(d.defaultView.parent.customData.get('countdown').title).trim();
                } else if (d?.defaultView?.customData?.get?.('countdown')?.title) {
                    headerText = String(d.defaultView.customData.get('countdown').title).trim();
                }
                const isHi = (window.currentLang === 'hi' || w?.currentLang === 'hi' || (typeof window !== 'undefined' && window.parent?.currentLang === 'hi'));
                if (!headerText) {
                    headerText = isHi ? selectedTheme.titleHi : selectedTheme.titleEn;
                }

                const overlay = d.createElement("div");
                overlay.id = "magic-countdown-overlay";
                overlay.style.cssText = `position:fixed; inset:0; background:${selectedTheme.bgGradient}; z-index:2147483650; display:flex; flex-direction:column; align-items:center; justify-content:center; font-family:'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color:${selectedTheme.textColor}; backdrop-filter:blur(15px); -webkit-backdrop-filter:blur(15px); transition:opacity 0.8s cubic-bezier(0.4, 0, 0.2, 1); padding: clamp(14px, 2.5vh, 28px) clamp(16px, 3vw, 32px); box-sizing:border-box; overflow-y:auto; overflow-x:hidden;`;

                // Add style tag for keyframes and responsive rules
                const style = d.createElement('style');
                style.innerHTML = `
                    @keyframes floatDecor {
                        0%, 100% { transform: translateY(0) scale(1); }
                        50% { transform: translateY(-7px) scale(1.015); }
                    }
                    @keyframes floatCard {
                        0%, 100% { transform: translateY(0); }
                        50% { transform: translateY(-7px); }
                    }
                    @keyframes floatAmbient {
                        0% { transform: translateY(0) rotate(0deg) scale(0.8); opacity: 0; }
                        20% { opacity: 0.7; }
                        80% { opacity: 0.7; }
                        100% { transform: translateY(-110vh) rotate(360deg) scale(1.1); opacity: 0; }
                    }
                    @keyframes pulseHeart {
                        0%, 100% { transform: scale(1); }
                        50% { transform: scale(1.22); }
                    }
                    .magic-countdown-content-wrap {
                        position: relative;
                        z-index: 2;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: center;
                        width: 100%;
                        max-width: 520px;
                        margin: auto;
                        box-sizing: border-box;
                    }
                    .magic-countdown-stage-left {
                        display: flex;
                        justify-content: center;
                        align-items: center;
                        width: 100%;
                        flex-shrink: 0;
                    }
                    .magic-countdown-stage-right {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: center;
                        width: 100%;
                        text-align: center;
                        flex: 1 1 auto;
                    }
                    .magic-countdown-arch-card {
                        will-change: transform;
                    }
                    .magic-countdown-video-wrap {
                        will-change: transform;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        position: relative;
                        margin-bottom: clamp(10px, 1.8vh, 18px);
                    }
                    .magic-countdown-frameless-video {
                        width: auto;
                        height: auto;
                        max-width: min(88vw, 320px);
                        max-height: clamp(220px, 40vh, 340px);
                        object-fit: contain;
                        pointer-events: none;
                        display: block;
                        filter: drop-shadow(0 18px 40px rgba(0, 0, 0, 0.45));
                    }
                    .magic-countdown-pill:hover {
                        transform: translateY(-2px);
                    }
                    .magic-countdown-eyebrow {
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        gap: 8px;
                        font-size: clamp(0.72rem, 1.2vw, 0.85rem);
                        font-weight: 700;
                        letter-spacing: 2.2px;
                        text-transform: uppercase;
                        color: ${selectedTheme.titleColor};
                        opacity: 0.88;
                        margin-bottom: clamp(6px, 1.2vh, 10px);
                    }
                    .magic-countdown-footer-note {
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        gap: 8px;
                        font-size: clamp(0.75rem, 1.1vw, 0.9rem);
                        font-weight: 500;
                        letter-spacing: 0.4px;
                        color: ${selectedTheme.textColor};
                        opacity: 0.82;
                        text-align: center;
                        line-height: 1.4;
                    }

                    /* TABLET, LAPTOP & PC RESPONSIVE 2-SIDE VIEW (Scaled-up & Screen-Filling) */
                    @media (min-width: 600px) and (min-height: 320px) {
                        #magic-countdown-overlay {
                            padding: clamp(36px, 5vh, 68px) clamp(20px, 3.5vw, 60px) !important;
                            justify-content: center !important;
                        }
                        .magic-countdown-content-wrap {
                            flex-direction: row !important;
                            justify-content: center !important;
                            align-items: center !important;
                            max-width: 1320px !important;
                            gap: clamp(32px, 5.5vw, 88px) !important;
                            padding: clamp(14px, 2.5vw, 40px) !important;
                            margin: auto !important;
                        }
                        .magic-countdown-stage-left {
                            flex: 0 0 auto !important;
                            justify-content: flex-end !important;
                            align-items: center !important;
                            width: auto !important;
                        }
                        .magic-countdown-stage-left .magic-countdown-arch-card {
                            width: clamp(280px, 29vw, 460px) !important;
                            margin-bottom: 0 !important;
                        }
                        .magic-countdown-stage-left .magic-countdown-video-wrap {
                            margin-bottom: 0 !important;
                        }
                        .magic-countdown-stage-left .magic-countdown-frameless-video {
                            width: 100% !important;
                            max-width: clamp(320px, 33vw, 540px) !important;
                            max-height: clamp(320px, 55vh, 560px) !important;
                            filter: drop-shadow(0 20px 48px rgba(0, 0, 0, 0.55)) !important;
                        }
                        .magic-countdown-stage-right {
                            align-items: flex-start !important;
                            text-align: left !important;
                            max-width: clamp(420px, 50vw, 660px) !important;
                            width: auto !important;
                            flex: 1 1 auto !important;
                        }
                        .magic-countdown-eyebrow {
                            justify-content: flex-start !important;
                            text-align: left !important;
                            font-size: clamp(0.78rem, 1.1vw, 1.05rem) !important;
                            letter-spacing: 2.8px !important;
                            margin-bottom: clamp(10px, 1.6vh, 16px) !important;
                            gap: 10px !important;
                        }
                        .magic-countdown-title-wrap {
                            align-items: flex-start !important;
                            text-align: left !important;
                            margin-bottom: clamp(14px, 2.4vh, 26px) !important;
                        }
                        .magic-countdown-title-el {
                            justify-content: flex-start !important;
                            text-align: left !important;
                            font-size: clamp(2rem, 3.4vw, 3.8rem) !important;
                            gap: clamp(8px, 1.4vw, 16px) !important;
                            letter-spacing: -0.5px !important;
                        }
                        .magic-countdown-title-under {
                            margin: clamp(10px, 1.4vh, 16px) 0 0 0 !important;
                            width: clamp(64px, 10vw, 100px) !important;
                        }
                        .magic-countdown-pill {
                            margin-left: 0 !important;
                            margin-right: auto !important;
                            margin-top: clamp(16px, 2.5vh, 28px) !important;
                            margin-bottom: clamp(14px, 2vh, 22px) !important;
                            padding: clamp(14px, 2.2vh, 26px) clamp(24px, 3.6vw, 60px) !important;
                        }
                        .magic-countdown-stage-right .magic-countdown-unit-wrap {
                            min-width: clamp(66px, 11vw, 110px) !important;
                        }
                        .magic-countdown-stage-right .magic-countdown-num {
                            font-size: clamp(2.2rem, 4.5vw, 4.5rem) !important;
                        }
                        .magic-countdown-stage-right .magic-countdown-colon {
                            font-size: clamp(1.8rem, 3.6vw, 3.6rem) !important;
                            margin: 0 clamp(4px, 1.2vw, 12px) !important;
                        }
                        .magic-countdown-stage-right .magic-countdown-unit-lbl {
                            font-size: clamp(0.66rem, 1vw, 0.9rem) !important;
                            letter-spacing: 2px !important;
                            margin-top: 7px !important;
                        }
                        .magic-countdown-footer-note {
                            justify-content: flex-start !important;
                            text-align: left !important;
                            font-size: clamp(0.82rem, 1.15vw, 1.05rem) !important;
                            gap: 10px !important;
                            opacity: 0.85 !important;
                        }
                    }

                    /* SOLO CENTERED MODE (When No Art / None is selected) */
                    .magic-countdown-stage-right.magic-countdown-solo {
                        align-items: center !important;
                        text-align: center !important;
                        max-width: 680px !important;
                        margin: 0 auto !important;
                    }
                    .magic-countdown-stage-right.magic-countdown-solo .magic-countdown-eyebrow,
                    .magic-countdown-stage-right.magic-countdown-solo .magic-countdown-title-wrap,
                    .magic-countdown-stage-right.magic-countdown-solo .magic-countdown-title-el,
                    .magic-countdown-stage-right.magic-countdown-solo .magic-countdown-pill,
                    .magic-countdown-stage-right.magic-countdown-solo .magic-countdown-footer-note {
                        justify-content: center !important;
                        text-align: center !important;
                        margin-left: auto !important;
                        margin-right: auto !important;
                    }
                    .magic-countdown-stage-right.magic-countdown-solo .magic-countdown-title-under {
                        margin: 10px auto 0 !important;
                    }
                `;
                overlay.appendChild(style);

                // Ambient floating particle layer
                const particleBox = d.createElement('div');
                particleBox.style.cssText = "position:absolute; inset:0; pointer-events:none; overflow:hidden; z-index:0;";
                for (let i = 0; i < 14; i++) {
                    const p = d.createElement('span');
                    const em = selectedTheme.particleEmoji[Math.floor(Math.random() * selectedTheme.particleEmoji.length)];
                    p.innerText = em;
                    const size = Math.random() * 14 + 14;
                    const left = Math.random() * 94 + 3;
                    const dur = Math.random() * 6 + 6;
                    const delay = Math.random() * 5;
                    p.style.cssText = `position:absolute; left:${left}%; bottom:-40px; font-size:${size}px; opacity:0; animation: floatAmbient ${dur}s ease-in-out infinite ${delay}s; filter: drop-shadow(0 4px 8px rgba(0,0,0,0.08));`;
                    particleBox.appendChild(p);
                }
                overlay.appendChild(particleBox);

                // Content wrapper for layering above particles
                const contentWrap = d.createElement('div');
                contentWrap.className = 'magic-countdown-content-wrap';
                overlay.appendChild(contentWrap);

                const stageLeft = d.createElement('div');
                stageLeft.className = 'magic-countdown-stage-left';

                const stageRight = d.createElement('div');
                stageRight.className = 'magic-countdown-stage-right';

                // Audio elements
                const unlockAudio = d.createElement('audio');
                unlockAudio.src = '/assets/sounds/unlocked.mp3';
                unlockAudio.preload = 'auto';
                unlockAudio.volume = 0.5;
                overlay.appendChild(unlockAudio);

                // Web Audio tick sound for last 10 seconds
                const playTickSound = () => {
                    try {
                        const winObj = (w && (w.AudioContext || w.webkitAudioContext)) ? w : (typeof window !== 'undefined' ? window : null);
                        if (!winObj) return;
                        const AudioCtx = winObj.AudioContext || winObj.webkitAudioContext;
                        if (!AudioCtx) return;
                        if (!winObj._countdownAudioCtx) {
                            winObj._countdownAudioCtx = new AudioCtx();
                        }
                        const ctx = winObj._countdownAudioCtx;
                        if (ctx.state === 'suspended') ctx.resume();
                        const osc = ctx.createOscillator();
                        const gain = ctx.createGain();
                        osc.type = 'sine';
                        osc.frequency.setValueAtTime(800, ctx.currentTime);
                        osc.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.04);
                        gain.gain.setValueAtTime(0.12, ctx.currentTime);
                        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
                        osc.connect(gain);
                        gain.connect(ctx.destination);
                        osc.start();
                        osc.stop(ctx.currentTime + 0.045);
                    } catch (e) { }
                };

                // Media Presentation (Frameless for Videos, Luxury Arched Card for Images)
                let mediaStage = null;
                const activeMedia = mediaSource || selectedTheme.defaultMedia;
                const isVideo = Boolean(activeMedia && activeMedia.match(/\.(webm|mp4|mov)$/i));

                if (!isNone && activeMedia) {
                    if (isVideo) {
                        // Frameless video presentation so animated stickers and videos float freely & fully without frame clipping
                        mediaStage = d.createElement("div");
                        mediaStage.className = "magic-countdown-video-wrap";
                        mediaStage.style.cssText = "position:relative; display:flex; align-items:center; justify-content:center; animation:floatCard 4.6s ease-in-out infinite; box-sizing:border-box; flex-shrink:0;";

                        // Ambient theme-tinted glowing halo behind video
                        const halo = d.createElement("div");
                        halo.className = "magic-countdown-video-halo";
                        halo.style.cssText = `position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); width:90%; height:90%; border-radius:50%; filter:blur(44px); opacity:0.6; pointer-events:none; z-index:-1; background:${selectedTheme.haloGradient};`;
                        mediaStage.appendChild(halo);

                        const vid = d.createElement('video');
                        vid.className = "magic-countdown-media magic-countdown-frameless-video";
                        vid.src = activeMedia;
                        vid.autoplay = true;
                        vid.loop = true;
                        vid.muted = true;
                        vid.setAttribute('playsinline', '');
                        vid.setAttribute('preload', 'auto');
                        mediaStage.appendChild(vid);

                        stageLeft.appendChild(mediaStage);
                        contentWrap.appendChild(stageLeft);
                    } else {
                        // Luxury Arched Invitation Card for static images/illustrations
                        mediaStage = d.createElement("div");
                        mediaStage.className = "magic-countdown-arch-card";
                        mediaStage.style.cssText = `position:relative; width:min(86vw, clamp(250px, 44vh, 340px)); padding:clamp(7px, 1.2vw, 10px); padding-bottom:clamp(12px, 1.6vh, 16px); border-radius:999px 999px 24px 24px; background:${selectedTheme.cardBg}; backdrop-filter:blur(20px) saturate(160%); -webkit-backdrop-filter:blur(20px) saturate(160%); border:2px solid ${selectedTheme.cardBorder}; box-shadow:${selectedTheme.cardShadow}; animation:floatCard 4.6s ease-in-out infinite; margin-bottom:clamp(8px, 1.4vh, 14px); display:flex; flex-direction:column; align-items:center; justify-content:center; box-sizing:border-box; flex-shrink:0;`;

                        // Ambient theme-tinted glowing halo behind card
                        const halo = d.createElement("div");
                        halo.className = "magic-countdown-card-halo";
                        halo.style.cssText = `position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); width:92%; height:92%; border-radius:50%; filter:blur(36px); opacity:0.65; pointer-events:none; z-index:-1; background:${selectedTheme.haloGradient};`;
                        mediaStage.appendChild(halo);

                        // Top Apex Badge Pin
                        const badge = d.createElement("div");
                        badge.className = "magic-countdown-arch-badge";
                        badge.style.cssText = `position:absolute; top:-14px; left:50%; transform:translateX(-50%); width:32px; height:32px; border-radius:50%; background:${selectedTheme.badgeBg}; border:2.5px solid #ffffff; box-shadow:0 4px 12px rgba(0,0,0,0.18); display:flex; align-items:center; justify-content:center; font-size:15px; z-index:5;`;
                        badge.innerHTML = `<span>${selectedTheme.badgeIcon}</span>`;
                        mediaStage.appendChild(badge);

                        // Inner Arched Media Window (1:1 aspect ratio)
                        const windowBox = d.createElement("div");
                        windowBox.className = "magic-countdown-arch-window";
                        windowBox.style.cssText = `width:100%; aspect-ratio:1 / 1; border-radius:999px 999px 16px 16px; overflow:hidden; border:1px solid rgba(255, 255, 255, 0.65); box-shadow:inset 0 2px 8px rgba(0,0,0,0.06); margin-bottom:clamp(8px, 1.2vh, 11px); display:flex; align-items:center; justify-content:center; position:relative; background:rgba(0,0,0,0.03);`;

                        const img = d.createElement('img');
                        img.className = "magic-countdown-media";
                        img.src = activeMedia;
                        img.alt = selectedTheme.name;
                        img.style.cssText = "width:100%; height:100%; object-fit:cover; object-position:center center; pointer-events:none; display:block;";
                        windowBox.appendChild(img);
                        mediaStage.appendChild(windowBox);

                        // Bottom Card Subtitle Ribbon
                        const subtitle = d.createElement("div");
                        subtitle.className = "magic-countdown-arch-subtitle";
                        subtitle.style.cssText = `font-size:clamp(0.66rem, 1.4vw, 0.76rem); font-weight:700; letter-spacing:clamp(1px, 0.2vw, 1.6px); text-transform:uppercase; color:${selectedTheme.cardSubColor}; opacity:0.92; display:flex; align-items:center; justify-content:center; gap:6px; text-align:center; line-height:1.2; margin-top:2px;`;
                        subtitle.innerText = isHi ? selectedTheme.cardSubtitleHi : selectedTheme.cardSubtitleEn;
                        mediaStage.appendChild(subtitle);

                        stageLeft.appendChild(mediaStage);
                        contentWrap.appendChild(stageLeft);
                    }
                } else {
                    stageRight.classList.add('magic-countdown-solo');
                }

                // Eyebrow tag above title on right side
                const eyebrow = d.createElement('div');
                eyebrow.className = "magic-countdown-eyebrow";
                eyebrow.innerHTML = `<span>✨</span><span>${isHi ? 'जादुई काउंटडाउन' : 'SURPRISE COUNTDOWN'}</span><span>✨</span>`;
                stageRight.appendChild(eyebrow);

                // Title section matching reference images
                const titleWrap = d.createElement('div');
                titleWrap.className = "magic-countdown-title-wrap";
                titleWrap.style.cssText = "display: flex; flex-direction: column; align-items: center; justify-content: center; margin-bottom: clamp(14px, 2.5vh, 22px); flex-shrink: 0; text-align: center;";

                const titleEl = d.createElement('div');
                titleEl.className = "magic-countdown-title-el";
                titleEl.style.cssText = `font-size: clamp(1.35rem, 3.8vw, 2.3rem); font-weight: 700; color: ${selectedTheme.titleColor}; display: flex; align-items: center; justify-content: center; gap: clamp(6px, 1.5vw, 12px); letter-spacing: -0.3px; line-height: 1.2; text-shadow: 0 2px 10px rgba(0,0,0,0.06);`;
                titleEl.innerHTML = `<span style="font-size: 0.85em; opacity: 0.85; animation: pulseHeart 2s infinite ease-in-out;">${selectedTheme.decorLeft}</span> <span class="magic-countdown-title-text">${headerText}</span> <span style="font-size: 0.85em; opacity: 0.85; animation: pulseHeart 2s infinite ease-in-out;">${selectedTheme.decorRight}</span>`;

                const titleUnder = d.createElement('div');
                titleUnder.className = "magic-countdown-title-under";
                titleUnder.style.cssText = `display: flex; align-items: center; justify-content: center; gap: 8px; width: clamp(48px, 10vw, 76px); height: 1.5px; background: ${selectedTheme.titleColor}; opacity: 0.35; margin: 8px auto 0; position: relative;`;
                titleUnder.innerHTML = `<span style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); background: transparent; font-size: 0.7rem; color: ${selectedTheme.titleColor}; opacity: 0.9;">${selectedTheme.decorUnder}</span>`;

                titleWrap.appendChild(titleEl);
                titleWrap.appendChild(titleUnder);
                stageRight.appendChild(titleWrap);

                // Glassmorphism Capsule Pill Countdown
                const pillContainer = d.createElement('div');
                pillContainer.className = "magic-countdown-pill";
                pillContainer.style.cssText = `display: flex; align-items: center; justify-content: center; background: ${selectedTheme.pillBg}; backdrop-filter: blur(20px) saturate(160%); -webkit-backdrop-filter: blur(20px) saturate(160%); border: 1.5px solid ${selectedTheme.pillBorder}; box-shadow: ${selectedTheme.pillShadow}; border-radius: 999px; padding: clamp(12px, 2vh, 18px) clamp(20px, 4vw, 44px); width: auto; max-width: min(94vw, 560px); box-sizing: border-box; margin-bottom: clamp(16px, 2.5vh, 24px); flex-shrink: 0; transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.3s ease;`;
                stageRight.appendChild(pillContainer);

                // Reassuring footer note
                const footerNote = d.createElement('div');
                footerNote.className = "magic-countdown-footer-note";
                footerNote.innerHTML = `<span>✦</span><span>${isHi ? 'समय समाप्त होते ही आपका सरप्राइज अनलॉक हो जाएगा' : 'Unlocks automatically when the countdown reaches zero'}</span><span>✦</span>`;
                stageRight.appendChild(footerNote);

                contentWrap.appendChild(stageRight);

                // Function to build unit
                const createUnit = (label) => {
                    const wrap = d.createElement('div');
                    wrap.className = "magic-countdown-unit-wrap";
                    wrap.style.cssText = "display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: clamp(52px, 14vw, 84px);";
                    const num = d.createElement('div');
                    num.className = "magic-countdown-num";
                    num.style.cssText = `font-size: clamp(1.8rem, 5.2vw, 3.2rem); font-weight: 800; line-height: 1; color: ${selectedTheme.numColor}; font-family: 'Outfit', sans-serif; font-variant-numeric: tabular-nums; transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);`;
                    num.innerText = "00";
                    const lbl = d.createElement('div');
                    lbl.className = "magic-countdown-unit-lbl";
                    lbl.style.cssText = `font-size: clamp(0.55rem, 1.3vw, 0.72rem); font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: ${selectedTheme.labelColor}; opacity: 0.85; margin-top: 5px; line-height: 1;`;
                    lbl.innerText = label;
                    wrap.appendChild(num);
                    wrap.appendChild(lbl);
                    return { wrap, num, lbl };
                };

                const createColon = () => {
                    const col = d.createElement('div');
                    col.className = "magic-countdown-colon";
                    col.style.cssText = `font-size: clamp(1.6rem, 4.5vw, 2.6rem); font-weight: 700; color: ${selectedTheme.colonColor}; margin: 0 clamp(2px, 1.2vw, 8px); transform: translateY(-6px); line-height: 1; user-select: none;`;
                    col.innerText = ":";
                    return col;
                };

                let currentLayoutWithDays = null;
                let currentLayoutWithHours = null;
                let daysUnit, hoursUnit, minutesUnit, secondsUnit;

                const setupPillLayout = (includeDays, includeHours = true) => {
                    pillContainer.innerHTML = '';
                    currentLayoutWithDays = includeDays;
                    currentLayoutWithHours = includeHours;
                    if (includeDays) {
                        daysUnit = createUnit(isHi ? "दिन" : "Days");
                        pillContainer.appendChild(daysUnit.wrap);
                        pillContainer.appendChild(createColon());
                    } else {
                        daysUnit = null;
                    }

                    if (includeHours) {
                        hoursUnit = createUnit(isHi ? "घंटे" : "Hours");
                        pillContainer.appendChild(hoursUnit.wrap);
                        pillContainer.appendChild(createColon());
                    } else {
                        hoursUnit = null;
                    }

                    minutesUnit = createUnit(isHi ? "मिनट" : "Minutes");
                    pillContainer.appendChild(minutesUnit.wrap);
                    pillContainer.appendChild(createColon());

                    secondsUnit = createUnit(isHi ? "सेकंड" : "Seconds");
                    pillContainer.appendChild(secondsUnit.wrap);
                };

                d.body.appendChild(overlay);

                const updateValue = (unitObj, val) => {
                    if (!unitObj || !unitObj.num) return;
                    const strVal = val.toString().padStart(2, '0');
                    if (unitObj.num.innerText !== strVal) {
                        unitObj.num.innerText = strVal;
                        unitObj.num.style.transform = "scale(1.12)";
                        setTimeout(() => { if (unitObj.num) unitObj.num.style.transform = "scale(1)"; }, 180);
                    }
                };

                let isUnlocking = false;
                let lastTickSecond = null;

                const updateTimer = () => {
                    if (isUnlocking) return;
                    const currentTime = Date.now();
                    const diff = targetTime - currentTime;

                    if (diff <= 0) {
                        isUnlocking = true;
                        clearInterval(intervalId);

                        // Trigger tick and scale effect
                        pillContainer.style.transform = "scale(1.15)";
                        pillContainer.style.opacity = "0";
                        pillContainer.style.transition = "all 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)";
                        if (mediaStage) {
                            mediaStage.style.transform = "scale(1.15)";
                            mediaStage.style.opacity = "0";
                            mediaStage.style.transition = "all 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)";
                        }
                        if (stageRight) {
                            stageRight.style.transform = "scale(1.15)";
                            stageRight.style.opacity = "0";
                            stageRight.style.transition = "all 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)";
                        }

                        if (typeof confetti === 'function') {
                            try {
                                confetti({
                                    particleCount: 120,
                                    spread: 80,
                                    origin: { y: 0.6 },
                                    colors: selectedTheme.confettiColors
                                });
                            } catch (e) { }
                        }

                        unlockAudio.play().catch(e => console.log('Countdown unlock audio failed:', e));

                        // Immediately trigger next stage (e.g. Lock Screen) with zero delay
                        if (w) w.countdownFinished = true;
                        window.countdownFinished = true;
                        try { if (w && typeof w.dispatchEvent === 'function') w.dispatchEvent(new CustomEvent('countdownFinished')); } catch (e) { }
                        try { if (typeof window !== 'undefined' && window !== w) window.dispatchEvent(new CustomEvent('countdownFinished')); } catch (e) { }
                        try { if (d && typeof d.dispatchEvent === 'function') d.dispatchEvent(new CustomEvent('countdownFinished')); } catch (e) { }

                        overlay.style.opacity = '0';
                        setTimeout(() => {
                            overlay.remove();
                        }, 300);
                        return;
                    }

                    // Sound on last 10 seconds (only sounds with every reducing second)
                    const currentSec = Math.ceil(diff / 1000);
                    if (diff <= 10000 && diff > 0 && currentSec !== lastTickSecond) {
                        lastTickSecond = currentSec;
                        playTickSound();
                        pillContainer.style.transform = "scale(1.025)";
                        setTimeout(() => { pillContainer.style.transform = "scale(1)"; }, 220);
                    }

                    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

                    const needDays = days > 0;
                    const needHours = (!isRuntime || hours > 0);
                    if (currentLayoutWithDays !== needDays || currentLayoutWithHours !== needHours) {
                        setupPillLayout(needDays, needHours);
                    }

                    if (needDays && daysUnit) {
                        updateValue(daysUnit, days);
                    }
                    if (needHours && hoursUnit) {
                        updateValue(hoursUnit, hours);
                    }
                    updateValue(minutesUnit, minutes);
                    updateValue(secondsUnit, seconds);
                };

                updateTimer();
                const intervalId = setInterval(updateTimer, 250);
                overlay._timerInterval = intervalId;
                return { cleanup: () => { clearInterval(intervalId); overlay.remove(); } };
            },
            disable(d) {
                const overlay = d?.getElementById("magic-countdown-overlay");
                if (overlay && overlay._timerInterval) clearInterval(overlay._timerInterval);
                overlay?.remove();
            }
        },

        addMusicSection: {
            enable(d, w, userName, customText, spotifyEmbedUrl, youtubeEmbedUrl, instagramEmbedUrl) {
                if (typeof injectFontsIfNeeded === 'function') injectFontsIfNeeded(d);

                let section = d.getElementById("magic-music-section");
                const fallbackMusicTrack = "https://www.youtube.com/embed/nl62hhiBMOM?autoplay=0";
                const embedUrl = spotifyEmbedUrl || youtubeEmbedUrl || instagramEmbedUrl || (typeof window !== "undefined" && window.__IS_GENERATED_PAGE__ ? fallbackMusicTrack : "");

                if (!section) {
                    section = d.createElement("section");
                    section.id = "magic-music-section";
                    section.style.cssText = "padding: clamp(20px, 3vw, 32px) clamp(16px, 2.5vw, 24px); text-align: center; background: linear-gradient(145deg, rgba(123,93,246,0.08), rgba(255,122,47,0.06)); border-radius: clamp(24px, 3vw, 36px); margin: clamp(1.5rem, 2.5vw, 2.2rem) auto; width: 92%; max-width: 580px; box-sizing: border-box; align-self: center;";

                    const title = d.createElement("h2");
                    title.innerText = "\uD83C\uDFB5 " + (window.currentLang === 'hi' ? "\u0917\u093E\u0928\u093E" : "Music For You");
                    title.style.fontFamily = "'Great Vibes', cursive";
                    title.style.fontSize = "clamp(1.8rem, 3vw, 2.4rem)";
                    title.style.color = "#7b5df6";
                    section.appendChild(title);

                    insertSectionBeforeFinal(d, section);
                }

                const isInstagram = !!(instagramEmbedUrl && instagramEmbedUrl.includes('instagram.com'));
                const embedWrap = d.createElement("div");
                embedWrap.id = "magic-music-embed";
                if (isInstagram) {
                    embedWrap.style.cssText = "width: 100%; max-width: 360px; margin: 16px auto; border-radius: 12px; overflow: visible; box-shadow: 0 12px 32px rgba(0,0,0,0.14); aspect-ratio: 9 / 16; position: relative;";
                } else {
                    embedWrap.style.cssText = "width: 100%; max-width: 480px; margin: 16px auto; border-radius: 18px; overflow: hidden; box-shadow: 0 12px 32px rgba(0,0,0,0.14); aspect-ratio: 16 / 9; position: relative;";
                }

                const isHindi = (window.currentLang === 'hi' || (w && w.currentLang === 'hi') || (w && w.parent && w.parent.currentLang === 'hi'));

                function triggerMusicSelection(e) {
                    if (e) {
                        try { if (typeof e.preventDefault === 'function') e.preventDefault(); } catch (_) { }
                        try { if (typeof e.stopPropagation === 'function') e.stopPropagation(); } catch (_) { }
                    }
                    if (w && w.parent && typeof w.parent.openMusicModal === 'function') {
                        w.parent.openMusicModal();
                        return;
                    }
                    if (w && typeof w.openMusicModal === 'function') {
                        w.openMusicModal();
                        return;
                    }
                    try {
                        const parentDoc = (w && w.parent) ? w.parent.document : null;
                        if (parentDoc) {
                            const plusBtn = parentDoc.querySelector('#toggle-addMusicSection .plus-icon') || parentDoc.querySelector('.toggle-row#toggle-addMusicSection .plus-icon');
                            if (plusBtn) {
                                plusBtn.click();
                                return;
                            }
                            const musicModal = parentDoc.getElementById('musicModal');
                            if (musicModal) {
                                const toggleRow = parentDoc.getElementById('toggle-addMusicSection');
                                if (toggleRow && !toggleRow.classList.contains('active')) {
                                    toggleRow.click();
                                }
                                const sInput = parentDoc.getElementById('musicSearchInput');
                                const lInput = parentDoc.getElementById('musicLinkInput');
                                const rBox = parentDoc.getElementById('musicResults');
                                const stBox = parentDoc.getElementById('musicStatus');
                                if (sInput) sInput.value = '';
                                if (lInput) lInput.value = '';
                                if (rBox) rBox.innerHTML = '';
                                if (stBox) stBox.textContent = '';
                                musicModal.classList.add('show');
                                return;
                            }
                        }
                    } catch (err) { }
                    try {
                        if (w && w.parent && w.parent !== w) {
                            w.parent.postMessage({ type: 'openMusicModal' }, '*');
                        }
                    } catch (err) { }
                }

                if (embedUrl) {
                    let finalEmbedUrl = embedUrl;
                    if (typeof finalEmbedUrl === 'string' && (finalEmbedUrl.includes('youtube.com/embed/') || finalEmbedUrl.includes('youtube-nocookie.com/embed/'))) {
                        const hasQuery = finalEmbedUrl.includes('?');
                        if (!finalEmbedUrl.includes('enablejsapi=1')) {
                            finalEmbedUrl += (hasQuery ? '&' : '?') + 'enablejsapi=1';
                        }
                    }
                    const iframe = d.createElement("iframe");
                    iframe.id = "magic-music-iframe";
                    iframe.src = finalEmbedUrl;
                    iframe.style.cssText = "width: 100%; height: 100%; border: none; border-radius: 24px;";
                    iframe.allow = "autoplay; encrypted-media; fullscreen";
                    iframe.setAttribute("allowfullscreen", "");
                    iframe.loading = "lazy";
                    embedWrap.appendChild(iframe);

                    // Notify YouTube player to broadcast playback state changes
                    const sendYtListening = () => {
                        try {
                            if (iframe.contentWindow) {
                                iframe.contentWindow.postMessage('{"event":"listening"}', '*');
                                iframe.contentWindow.postMessage(JSON.stringify({ event: 'listening' }), '*');
                            }
                        } catch (e) { }
                    };
                    iframe.onload = () => {
                        sendYtListening();
                        setTimeout(sendYtListening, 800);
                        setTimeout(sendYtListening, 2000);
                    };

                    const isEditMode = !w.__IS_GENERATED_PAGE__ && (!w.parent || !w.parent.__IS_GENERATED_PAGE__) && (w.location.search.includes("mode=edit") || d.body.classList.contains("edit-mode") || (w.parent && w.parent !== w));
                    if (isEditMode) {
                        const changeBtn = d.createElement("button");
                        changeBtn.className = "magic-music-change-btn";
                        changeBtn.type = "button";
                        changeBtn.innerHTML = isHindi ? '<span style="font-size:1rem;">🎵</span> गाना बदलें' : '<span style="font-size:1rem;">🎵</span> Change Music';
                        changeBtn.style.cssText = "position: absolute; top: 12px; right: 12px; z-index: 10; background: rgba(20,20,35,0.85); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); color: #ffffff; border: 1px solid rgba(255,255,255,0.3); border-radius: 50px; padding: 7px 16px; font-size: 0.85rem; font-weight: 600; font-family: 'Outfit', sans-serif; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 4px 16px rgba(0,0,0,0.35); transition: all 0.2s ease; pointer-events: auto;";
                        changeBtn.onmouseover = () => { changeBtn.style.transform = "scale(1.05)"; changeBtn.style.background = "linear-gradient(135deg, #7b5df6, #ff7a2f)"; };
                        changeBtn.onmouseout = () => { changeBtn.style.transform = "scale(1)"; changeBtn.style.background = "rgba(20,20,35,0.85)"; };
                        changeBtn.onclick = (e) => triggerMusicSelection(e);
                        embedWrap.appendChild(changeBtn);
                    }
                } else {
                    const placeholder = d.createElement("div");
                    placeholder.className = "magic-music-placeholder";
                    placeholder.style.cssText = "display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; min-height: 220px; background: linear-gradient(135deg, rgba(123,93,246,0.06), rgba(255,122,47,0.05)); color: var(--text-secondary,#4a3b66); font-size: 1.05rem; border-radius: 24px; border: 2px dashed rgba(123,93,246,0.3); padding: 32px 20px; box-sizing: border-box; text-align: center; gap: 16px; position: relative; cursor: pointer; transition: all 0.25s ease;";

                    const msgPara = d.createElement("p");
                    msgPara.style.cssText = "margin: 0; font-size: 1.05rem; font-weight: 500; color: var(--text-secondary,#5d4e75); font-family: 'Outfit', sans-serif; pointer-events: none;";
                    msgPara.innerText = isHindi ? "कृपया कस्टमर या नीचे दिए गए बटन से गाना जोड़ें" : "Please add music from the customizer";

                    const selectBtn = d.createElement("button");
                    selectBtn.className = "magic-music-select-btn";
                    selectBtn.type = "button";
                    selectBtn.innerHTML = isHindi ? '<span style="font-size:1.15rem;">➕</span> 🎵 गाना चुनें (Select Music)' : '<span style="font-size:1.15rem;">➕</span> 🎵 Select Music';
                    selectBtn.style.cssText = "background: linear-gradient(135deg, #7b5df6 0%, #ff7a2f 100%); color: #ffffff; border: none; border-radius: 50px; padding: 12px 28px; font-size: 1rem; font-weight: 700; font-family: 'Outfit', sans-serif; cursor: pointer; box-shadow: 0 8px 24px rgba(123,93,246,0.35); display: inline-flex; align-items: center; gap: 8px; transition: transform 0.2s ease, box-shadow 0.2s ease; pointer-events: auto;";

                    selectBtn.onmouseover = () => {
                        selectBtn.style.transform = "scale(1.06) translateY(-2px)";
                        selectBtn.style.boxShadow = "0 12px 28px rgba(123,93,246,0.55)";
                    };
                    selectBtn.onmouseout = () => {
                        selectBtn.style.transform = "scale(1) translateY(0)";
                        selectBtn.style.boxShadow = "0 8px 24px rgba(123,93,246,0.35)";
                    };
                    placeholder.onmouseover = () => {
                        placeholder.style.borderColor = "#7b5df6";
                        placeholder.style.background = "linear-gradient(135deg, rgba(123,93,246,0.1), rgba(255,122,47,0.08))";
                    };
                    placeholder.onmouseout = () => {
                        placeholder.style.borderColor = "rgba(123,93,246,0.3)";
                        placeholder.style.background = "linear-gradient(135deg, rgba(123,93,246,0.06), rgba(255,122,47,0.05))";
                    };

                    selectBtn.onclick = (e) => triggerMusicSelection(e);
                    placeholder.onclick = (e) => triggerMusicSelection(e);

                    placeholder.appendChild(msgPara);
                    placeholder.appendChild(selectBtn);
                    embedWrap.appendChild(placeholder);
                }

                const oldEmbed = section.querySelector("div[id='magic-music-embed']");
                if (oldEmbed) {
                    if (typeof oldEmbed.replaceWith === 'function') {
                        oldEmbed.replaceWith(embedWrap);
                    } else if (oldEmbed.parentNode) {
                        oldEmbed.parentNode.replaceChild(embedWrap, oldEmbed);
                    }
                } else {
                    section.appendChild(embedWrap);
                }
                scrollToElement(d, section);
                return {};
            },
            disable(d) {
                d?.getElementById("magic-music-section")?.remove();
            }
        },
        imageExplosion: {
            enable(d, w, userName, customText, images) {
                let section = d.getElementById("magic-image-explosion-section");
                const isEditMode = !w.__IS_GENERATED_PAGE__ && (!w.parent || !w.parent.__IS_GENERATED_PAGE__) && (w.location.search.includes("mode=edit") || d.body.classList.contains("edit-mode"));

                if (section) {
                    // Update existing image if any
                    const img = section.querySelector("img");
                    if (img) {
                        if (images && images.length > 0) {
                            img.src = images[0];
                            img.style.cssText = "width: auto; height: auto; max-width: 100%; max-height: 60vh; border: 3px solid #ff7a2f; border-radius: 24px;";
                            img.style.opacity = "1";
                        } else {
                            img.src = getRandomFallbackPngs(1)[0] || "/assets/media/1000009474.png";
                            img.style.cssText = "width: 100%; height: 100%; object-fit: contain; border: 3px solid #ff7a2f; border-radius: 24px; opacity: 0.9;";
                        }
                    }
                    const uploadBtn = section.querySelector('.upload-btn');
                    const removeBtn = section.querySelector('.remove-btn');
                    const container = section.querySelector('div[style*="text-align: center"]'); // Assuming it's the imageContainer
                    if (uploadBtn && removeBtn && container) {
                        if (isEditMode) {
                            if (images && images.length > 0) {
                                uploadBtn.style.display = 'none';
                                removeBtn.style.display = 'block';
                                container.style.background = 'transparent';
                            } else {
                                uploadBtn.style.display = 'block';
                                removeBtn.style.display = 'none';
                                container.style.background = 'rgba(255,255,255,0.1)';
                            }
                        } else {
                            uploadBtn.style.display = 'none';
                            removeBtn.style.display = 'none';
                            if (images && images.length > 0) {
                                container.style.background = 'transparent';
                            } else {
                                container.style.background = 'rgba(255,255,255,0.1)';
                            }
                        }
                    }
                    const p = section.querySelector("p");
                    if (p) p.innerText = customText || "";
                    scrollToElement(d, section);
                    return;
                }

                if (typeof injectFontsIfNeeded === 'function') injectFontsIfNeeded(d);

                section = d.createElement("section");
                section.id = "magic-image-explosion-section";
                section.style.cssText = "padding: clamp(24px, 3.5vw, 40px) clamp(16px, 2.5vw, 28px); text-align: center; background: radial-gradient(circle at center, rgba(255,122,47,0.05), transparent); border-radius: clamp(24px, 3vw, 36px); margin: clamp(1.5rem, 2.5vw, 2.2rem) auto; width: 92%; max-width: 680px; box-sizing: border-box; align-self: center; min-height: 450px; position: relative; overflow: hidden; border: 1px solid rgba(255,255,255,0.1); display: flex; flex-direction: column; align-items: center; justify-content: center;";

                const title = d.createElement("h2");
                title.innerText = "\u2728 " + (window.currentLang === 'hi' ? "\u092e\u0948\u091c\u093f\u0915 \u092b\u094b\u091f\u094b" : "Magic Photo") + " \u2728";
                title.style.fontFamily = "'Great Vibes', cursive";
                title.style.fontSize = "clamp(2.4rem, 4.5vw, 3.4rem)";
                title.style.color = "#ff7a2f";
                title.style.marginBottom = "30px";
                title.style.textShadow = "0 0 15px rgba(255,122,47,0.3)";
                section.appendChild(title);

                const imageContainer = d.createElement("div");
                imageContainer.style.cssText = "width: min(60vw, 300px); height: auto; background: rgba(255,255,255,0.1); text-align: center; box-shadow: 0 20px 40px rgba(0,0,0,0.2); position: relative; min-height: 100px; transform: scale(0.7) translateY(60px) rotate(-5deg); opacity: 0; filter: blur(12px); transition: transform 1.2s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 1s ease-out, filter 1s ease-out;";

                const img = d.createElement("img");
                if (images && images.length > 0) {
                    img.src = images[0];
                    img.style.cssText = "width: auto; height: auto; max-width: 100%; max-height: 60vh; border: 3px solid #ff7a2f; border-radius: 24px;";
                } else {
                    img.src = getRandomFallbackPngs(1)[0] || "/assets/media/1000009474.png";
                    img.style.cssText = "width: 100%; height: 100%; object-fit: contain; border: 3px solid #ff7a2f; border-radius: 24px; opacity: 0.9;";
                }
                imageContainer.appendChild(img);

                const fileInput = d.createElement("input");
                fileInput.type = "file";
                fileInput.accept = "image/*";
                fileInput.style.display = "none";
                section.appendChild(fileInput);

                const uploadBtn = d.createElement("button");
                uploadBtn.className = "upload-btn";
                uploadBtn.innerHTML = '<i class="fas fa-upload"></i> Upload';
                uploadBtn.style.cssText = "position: absolute; bottom: 10px; left: 10px; background: #ff7a2f; color: white; border: none; padding: 8px 12px; border-radius: 20px; font-size: 0.9rem; cursor: pointer; z-index: 10;";
                uploadBtn.onclick = () => fileInput.click();
                imageContainer.appendChild(uploadBtn);

                const removeBtn = d.createElement("button");
                removeBtn.className = "remove-btn";
                removeBtn.innerHTML = '<i class="fas fa-trash"></i> Remove';
                removeBtn.style.cssText = "position: absolute; bottom: 10px; right: 10px; background: #ff4da6; color: white; border: none; padding: 8px 12px; border-radius: 20px; font-size: 0.9rem; cursor: pointer; z-index: 10;";
                removeBtn.onclick = () => {
                    img.src = "https://placehold.co/200x250/FFF9F0/5D4037?text=Upload+any+image+here";
                    img.style.cssText = "width: 100%; height: 100%; object-fit: contain; border: 3px solid #ff7a2f; border-radius: 24px; opacity: 0.6;";
                    uploadBtn.style.display = isEditMode ? 'block' : 'none';
                    removeBtn.style.display = 'none';
                    imageContainer.style.background = 'rgba(255,255,255,0.1)';
                    w.parent.postMessage({ type: 'removeImageExplosion' }, '*');
                };
                imageContainer.appendChild(removeBtn);

                // Initially set button visibility and background
                if (isEditMode) {
                    if (images && images.length > 0) {
                        uploadBtn.style.display = 'none';
                        removeBtn.style.display = 'block';
                        imageContainer.style.background = 'transparent';
                    } else {
                        uploadBtn.style.display = 'block';
                        removeBtn.style.display = 'none';
                        imageContainer.style.background = 'rgba(255,255,255,0.1)';
                    }
                } else {
                    uploadBtn.style.display = 'none';
                    removeBtn.style.display = 'none';
                    if (images && images.length > 0) {
                        imageContainer.style.background = 'transparent';
                    } else {
                        imageContainer.style.background = 'rgba(255,255,255,0.1)';
                    }
                }

                fileInput.onchange = async (e) => {
                    const file = e.target.files[0];
                    if (file) {
                        if (file.size > 15 * 1024 * 1024) {
                            alert("Image exceeds limit. Please select an image under 15 MB.");
                            fileInput.value = "";
                            return;
                        }
                        uploadBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Optimizing & Uploading...';
                        uploadBtn.disabled = true;

                        const urlParams = new URLSearchParams(window.location.search);
                        const viewId = urlParams.get('view') || urlParams.get('restore') || (typeof currentViewId !== 'undefined' ? currentViewId : '');
                        const isPrem = !!(
                            window.isPremiumUser ||
                            window.isPremium ||
                            (typeof userDataObj !== 'undefined' && userDataObj && userDataObj.isPremium) ||
                            localStorage.getItem('isPremium') === 'true' ||
                            (viewId && localStorage.getItem(`premium_${viewId}`) === 'true') ||
                            localStorage.getItem('pendingPremiumForNextWebsite') === 'true' ||
                            urlParams.get('_v') === 'c'
                        );
                        if (isPrem) {
                            window.isPremiumUser = true;
                            window.isPremium = true;
                        }

                        let fileToUpload = file;
                        const compressor = (w.parent && typeof w.parent.compressImageIfNeeded === 'function')
                            ? w.parent.compressImageIfNeeded
                            : (typeof window.compressImageIfNeeded === 'function' ? window.compressImageIfNeeded : null);
                        if (compressor) {
                            try {
                                fileToUpload = await compressor(file, isPrem);
                            } catch (_) { }
                        }

                        const formData = new FormData();
                        formData.append('file', fileToUpload);
                        formData.append('isPremium', isPrem ? 'true' : 'false');

                        fetch('/api/upload-photo', {
                            method: 'POST',
                            body: formData
                        })
                            .then(res => res.json())
                            .then(data => {
                                if (data.secure_url || data.url) {
                                    const finalUrl = data.secure_url || data.url;
                                    img.src = finalUrl;
                                    img.style.cssText = "width: auto; height: auto; max-width: 100%; max-height: 60vh; border: 3px solid #ff7a2f; border-radius: 24px;";
                                    img.style.opacity = "1";
                                    uploadBtn.style.display = 'none';
                                    removeBtn.style.display = isEditMode ? 'block' : 'none';
                                    imageContainer.style.background = 'transparent';

                                    w.parent.postMessage({ type: 'updateImageExplosion', image: finalUrl }, '*');
                                } else {
                                    throw new Error(data.error?.message || 'Upload failed');
                                }
                            })
                            .catch(err => {
                                console.error('Image upload failed:', err);
                                alert(window.currentLang === 'hi' ? 'छवि अपलोड विफल रही। कृपया पुनः प्रयास करें।' : 'Image upload failed. Please try again.');
                            })
                            .finally(() => {
                                uploadBtn.innerHTML = '<i class="fas fa-upload"></i> Upload';
                                uploadBtn.disabled = false;
                            });
                    }
                };
                section.appendChild(imageContainer);

                const p = d.createElement("p");
                p.innerText = customText || "";
                p.style.cssText = "margin-top: 20px; font-family: 'Poppins', sans-serif; font-size: 1.2rem; color: #5d4037; font-weight: 500; max-width: 80%; min-height: 1.2em;";
                section.appendChild(p);

                insertSectionBeforeFinal(d, section);
                scrollToElement(d, section);

                // Add crackers sound
                const crackersAudio = d.createElement('audio');
                crackersAudio.id = 'crackersAudio';
                crackersAudio.src = '/assets/sounds/crackers-mini.mp3';
                crackersAudio.volume = 0.6;
                crackersAudio.preload = 'auto';
                crackersAudio.style.display = 'none';
                d.body.appendChild(crackersAudio);

                let interval = null;
                const observer = new IntersectionObserver((entries) => {
                    if (entries[0].isIntersecting) {
                        // Beautiful spring-loaded entrance style
                        imageContainer.style.transform = "scale(1.05) translateY(0) rotate(0deg)";
                        imageContainer.style.opacity = "1";
                        imageContainer.style.filter = "blur(0)";

                        // Play crackers sound
                        crackersAudio.currentTime = 0;
                        crackersAudio.play().catch(e => console.log('Crackers audio failed:', e));

                        // Trigger Firecrackers/Fireworks - use iframe window context
                        const confettiFn = w.confetti || w.canvasConfetti || window.confetti || window.canvasConfetti;
                        if (confettiFn) {
                            const duration = 5 * 1000;
                            const animationEnd = Date.now() + duration;
                            const defaults = { startVelocity: 35, spread: 360, ticks: 60, zIndex: 9999 };

                            function randomInRange(min, max) { return Math.random() * (max - min) + min; }

                            if (interval) clearInterval(interval);
                            interval = setInterval(function () {
                                const timeLeft = animationEnd - Date.now();
                                if (timeLeft <= 0) {
                                    clearInterval(interval);
                                    interval = null;
                                    return;
                                }
                                // Increased particle counts for more attractive celebration
                                const particleCount = 120 * (timeLeft / duration);
                                confettiFn(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } }));
                                confettiFn(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } }));
                            }, 250);

                            // Additional massive "explosion" effect
                            setTimeout(() => {
                                confettiFn({
                                    particleCount: 300,
                                    spread: 100,
                                    origin: { y: 0.6 },
                                    zIndex: 9999
                                });
                            }, 500);
                        }
                    } else {
                        // Reset animation state when leaving viewport so it triggers again on scroll
                        imageContainer.style.transform = "scale(0.7) translateY(60px) rotate(-5deg)";
                        imageContainer.style.opacity = "0";
                        imageContainer.style.filter = "blur(12px)";
                        if (interval) {
                            clearInterval(interval);
                            interval = null;
                        }
                    }
                }, { threshold: 0.2 });
                observer.observe(section);

                const cleanup = () => {
                    observer.disconnect();
                    if (interval) {
                        clearInterval(interval);
                        interval = null;
                    }
                };
                section._cleanup = cleanup;

                return {
                    cleanup
                };
            },
            disable(d) {
                const sec = d?.getElementById("magic-image-explosion-section");
                if (sec && sec._cleanup) sec._cleanup();
                sec?.remove();
                const audio = d?.getElementById("crackersAudio");
                if (audio) {
                    audio.pause?.();
                    audio.remove();
                }
            }
        },
        namedBirthdayCard: {
            enable(d, w, userName, customText) {
                if (d.getElementById("magic-named-birthday-card-section")) return;

                if (!d.getElementById('magic-custom-fonts')) {
                    const link = d.createElement('link');
                    link.id = 'magic-custom-fonts';
                    link.rel = 'stylesheet';
                    link.href = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700;800;900&family=Outfit:wght@600;700;800;900&family=Poppins:wght@600;700;800&family=Caveat:wght@700&display=swap';
                    (d.head || d.body)?.appendChild(link);
                }

                if (!d.getElementById('magic-named-card-styles')) {
                    const style = d.createElement('style');
                    style.id = 'magic-named-card-styles';
                    style.textContent = `
                        @import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700;800;900&family=Outfit:wght@600;700;800;900&family=Caveat:wght@700&family=Poppins:wght@600;700;800&display=swap');

                        @keyframes namedCardFloat {
                            0%, 100% { transform: translateY(0) rotate(0deg); }
                            50% { transform: translateY(-8px) rotate(0.6deg); }
                        }
                        @keyframes namedCardBounce {
                            0% { transform: scale(1); }
                            30% { transform: scale(1.08) rotate(-2deg); }
                            60% { transform: scale(0.96) rotate(1deg); }
                            100% { transform: scale(1) rotate(0deg); }
                        }
                        @keyframes namedHeartPop {
                            0% { transform: scale(0) translateY(0); opacity: 1; }
                            100% { transform: scale(1.4) translateY(-60px) rotate(20deg); opacity: 0; }
                        }
                        @keyframes namedAuraPulse {
                            0% { transform: translate(-50%, -50%) scale(0.92); opacity: 0.75; }
                            100% { transform: translate(-50%, -50%) scale(1.18); opacity: 1; }
                        }
                        @keyframes namedSparkleFloat1 {
                            0%, 100% { transform: translateY(0) rotate(0deg) scale(0.95); opacity: 0.85; }
                            50% { transform: translateY(-7px) rotate(12deg) scale(1.15); opacity: 1; filter: drop-shadow(0 0 6px rgba(255, 215, 0, 0.9)); }
                        }
                        @keyframes namedSparkleFloat2 {
                            0%, 100% { transform: translateY(0) rotate(0deg) scale(0.95); opacity: 0.85; }
                            50% { transform: translateY(-6px) rotate(-10deg) scale(1.12); opacity: 1; filter: drop-shadow(0 0 6px rgba(255, 105, 180, 0.8)); }
                        }
                        @keyframes namedBadgePulse {
                            0%, 100% { transform: scale(1); }
                            50% { transform: scale(1.04); }
                        }
                        @keyframes namedBadgeBounce {
                            0% { transform: scale(1); }
                            25% { transform: scale(0.88); }
                            50% { transform: scale(1.12); }
                            75% { transform: scale(0.96); }
                            100% { transform: scale(1); }
                        }
                        @keyframes namedCelebrationScatter {
                            0% {
                                transform: translate(0, 0) scale(0.2) rotate(0deg);
                                opacity: 1;
                                filter: drop-shadow(0 0 4px rgba(255, 215, 0, 0.8));
                            }
                            45% {
                                opacity: 1;
                                transform: translate(calc(var(--tx) * 0.75), calc(var(--ty) * 0.75 - 25px)) scale(1.3) rotate(calc(var(--rot) * 0.5));
                            }
                            100% {
                                transform: translate(var(--tx), calc(var(--ty) + 40px)) scale(0.5) rotate(var(--rot));
                                opacity: 0;
                                filter: drop-shadow(0 0 12px rgba(255, 105, 180, 0));
                            }
                        }
                        @keyframes namedSparkleBurst {
                            0% {
                                transform: translate(0, 0) scale(0);
                                opacity: 1;
                            }
                            60% {
                                opacity: 1;
                                transform: translate(var(--stx), var(--sty)) scale(1.5);
                            }
                            100% {
                                transform: translate(calc(var(--stx) * 1.2), calc(var(--sty) * 1.2)) scale(0);
                                opacity: 0;
                            }
                        }
                        @keyframes namedShockwaveExpand {
                            0% {
                                transform: translate(-50%, -50%) scale(0.2);
                                opacity: 0.9;
                                border-width: 4px;
                            }
                            100% {
                                transform: translate(-50%, -50%) scale(2.4);
                                opacity: 0;
                                border-width: 1px;
                            }
                        }
                        .magic-named-card-bg-aura {
                            position: absolute;
                            top: 45%;
                            left: 50%;
                            width: 125%;
                            height: 125%;
                            transform: translate(-50%, -50%);
                            background: radial-gradient(circle, rgba(255, 215, 0, 0.26) 0%, rgba(255, 140, 185, 0.22) 38%, rgba(255, 220, 235, 0.08) 65%, transparent 75%);
                            pointer-events: none;
                            z-index: 0;
                            animation: namedAuraPulse 5s ease-in-out infinite alternate;
                        }
                        .magic-named-card-orb {
                            position: absolute;
                            border-radius: 50%;
                            pointer-events: none;
                            filter: blur(40px);
                            z-index: 0;
                            opacity: 0.6;
                        }
                        .magic-named-card-orb-1 {
                            width: 160px;
                            height: 160px;
                            background: rgba(255, 182, 193, 0.65);
                            top: -30px;
                            left: -30px;
                        }
                        .magic-named-card-orb-2 {
                            width: 170px;
                            height: 170px;
                            background: rgba(255, 220, 120, 0.6);
                            bottom: -30px;
                            right: -30px;
                        }
                        .magic-named-card-orb-3 {
                            width: 130px;
                            height: 130px;
                            background: rgba(180, 235, 255, 0.55);
                            top: 40%;
                            right: -25px;
                        }
                        .magic-named-card-wrap {
                            position: relative;
                            width: 100%;
                            max-width: 440px;
                            aspect-ratio: 1200 / 1310;
                            margin: 0 auto;
                            cursor: pointer;
                            user-select: none;
                            -webkit-user-select: none;
                            transition: transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275), filter 0.3s ease;
                            filter: drop-shadow(0 15px 35px rgba(255, 105, 180, 0.35));
                            animation: namedCardFloat 4s ease-in-out infinite;
                            z-index: 1;
                        }
                        .magic-named-card-wrap:hover {
                            transform: scale(1.03) translateY(-4px);
                            filter: drop-shadow(0 22px 50px rgba(255, 105, 180, 0.55));
                        }
                        .magic-named-card-wrap.bounce {
                            animation: namedCardBounce 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
                        }
                        .magic-named-card-img {
                            width: 100%;
                            height: 100%;
                            object-fit: contain;
                            display: block;
                            pointer-events: none;
                        }
                        .magic-named-card-banner-text {
                            position: absolute;
                            top: 27.2%;
                            left: 23%;
                            width: 54%;
                            height: 8.8%;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            text-align: center;
                            pointer-events: none;
                            z-index: 2;
                            box-sizing: border-box;
                            padding: 0 4px;
                        }
                        .magic-named-card-banner-inner {
                            font-family: 'Fredoka', 'Outfit', 'Caveat', 'Poppins', 'Comic Neue', cursive, sans-serif !important;
                            font-weight: 800;
                            color: #4a2818 !important;
                            text-shadow: 0 1px 2px rgba(255, 255, 255, 0.95), 0 0 10px rgba(255, 235, 204, 0.9);
                            letter-spacing: 0.5px;
                            line-height: 1.1;
                            word-break: break-word;
                            max-width: 100%;
                            max-height: 100%;
                            overflow: hidden;
                            display: -webkit-box;
                            -webkit-line-clamp: 2;
                            -webkit-box-orient: vertical;
                        }
                        .magic-named-card-badge {
                            margin-top: clamp(12px, 1.8vh, 18px);
                            padding: 8px 24px;
                            background: linear-gradient(135deg, rgba(255, 255, 255, 0.92), rgba(255, 238, 215, 0.95));
                            border: 1.5px solid rgba(255, 255, 255, 0.95);
                            border-radius: 50px;
                            color: #6a2e15;
                            font-family: 'Fredoka', 'Poppins', 'Outfit', sans-serif;
                            font-size: clamp(0.85rem, 2.9vw, 1rem);
                            font-weight: 800;
                            letter-spacing: 0.5px;
                            box-shadow: 0 8px 20px rgba(255, 140, 0, 0.18), inset 0 1px 1px #fff;
                            display: inline-flex;
                            align-items: center;
                            gap: 6px;
                            cursor: pointer;
                            transition: transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275), box-shadow 0.3s ease;
                            z-index: 1;
                            animation: namedBadgePulse 2.8s infinite ease-in-out;
                            user-select: none;
                            -webkit-user-select: none;
                        }
                        .magic-named-card-badge:hover {
                            transform: scale(1.06) translateY(-2px);
                            box-shadow: 0 12px 28px rgba(255, 140, 0, 0.32);
                        }
                        .magic-named-card-badge.bouncing {
                            animation: namedBadgeBounce 0.5s ease !important;
                        }
                    `;
                    d.head.appendChild(style);
                }

                const section = d.createElement("section");
                section.id = "magic-named-birthday-card-section";
                section.style.cssText = "position: relative; padding: clamp(22px, 3.2vw, 36px) clamp(16px, 2.5vw, 26px); text-align: center; margin: clamp(1.8rem, 3vw, 2.6rem) auto; width: 92%; max-width: 520px; box-sizing: border-box; align-self: center; display: flex; flex-direction: column; align-items: center; justify-content: center; background: radial-gradient(circle at 50% 25%, rgba(255, 255, 255, 0.94) 0%, rgba(255, 245, 235, 0.88) 45%, rgba(255, 232, 242, 0.82) 100%); backdrop-filter: blur(20px) saturate(160%); -webkit-backdrop-filter: blur(20px) saturate(160%); border-radius: clamp(28px, 4vw, 42px); border: 2.5px solid rgba(255, 255, 255, 0.85); box-shadow: 0 20px 50px rgba(255, 105, 180, 0.22), 0 0 35px rgba(255, 215, 0, 0.18), inset 0 2px 4px rgba(255, 255, 255, 0.95), inset 0 -2px 6px rgba(255, 192, 203, 0.25); overflow: hidden; transition: transform 0.3s ease, box-shadow 0.3s ease;";

                let nameText = (customText !== undefined && customText !== null) ? customText : (userName || "Birthday Star");
                if (typeof nameText === 'string') nameText = nameText.trim();

                let fontSizeStyle = 'font-size: clamp(1.15rem, 5.2vw, 1.85rem);';
                if (nameText.length > 22) {
                    fontSizeStyle = 'font-size: clamp(0.72rem, 3vw, 1.1rem);';
                } else if (nameText.length > 15) {
                    fontSizeStyle = 'font-size: clamp(0.82rem, 3.8vw, 1.3rem);';
                } else if (nameText.length > 10) {
                    fontSizeStyle = 'font-size: clamp(0.95rem, 4.4vw, 1.55rem);';
                }

                // Decorative ambient colored orbs
                const orb1 = d.createElement("div");
                orb1.className = "magic-named-card-orb magic-named-card-orb-1";
                section.appendChild(orb1);

                const orb2 = d.createElement("div");
                orb2.className = "magic-named-card-orb magic-named-card-orb-2";
                section.appendChild(orb2);

                const orb3 = d.createElement("div");
                orb3.className = "magic-named-card-orb magic-named-card-orb-3";
                section.appendChild(orb3);

                // Ambient glowing background aura
                const aura = d.createElement("div");
                aura.className = "magic-named-card-bg-aura";
                section.appendChild(aura);

                // Decorative corner elements matching the cute birthday theme
                const iconTL = d.createElement("div");
                iconTL.style.cssText = "position: absolute; top: 12px; left: 16px; font-size: 1.35rem; pointer-events: none; z-index: 1; animation: namedSparkleFloat1 3.8s ease-in-out infinite;";
                iconTL.innerText = "🎈";
                section.appendChild(iconTL);

                const iconTR = d.createElement("div");
                iconTR.style.cssText = "position: absolute; top: 12px; right: 16px; font-size: 1.35rem; pointer-events: none; z-index: 1; animation: namedSparkleFloat2 4.2s ease-in-out infinite 0.5s;";
                iconTR.innerText = "🎁";
                section.appendChild(iconTR);

                const iconBL = d.createElement("div");
                iconBL.style.cssText = "position: absolute; bottom: 14px; left: 16px; font-size: 1.25rem; pointer-events: none; z-index: 1; animation: namedSparkleFloat2 3.6s ease-in-out infinite 1s;";
                iconBL.innerText = "💖";
                section.appendChild(iconBL);

                const iconBR = d.createElement("div");
                iconBR.style.cssText = "position: absolute; bottom: 14px; right: 16px; font-size: 1.25rem; pointer-events: none; z-index: 1; animation: namedSparkleFloat1 4s ease-in-out infinite 1.5s;";
                iconBR.innerText = "✨";
                section.appendChild(iconBR);

                const cardWrap = d.createElement("div");
                cardWrap.className = "magic-named-card-wrap";
                cardWrap.id = "magic-named-card-wrap";

                const textHtml = nameText ? `<div class="magic-named-card-banner-text"><span class="magic-named-card-banner-inner" style="${fontSizeStyle}">${escapeHtml(nameText)}</span></div>` : '';

                cardWrap.innerHTML = `
                    <img class="magic-named-card-img" src="/assets/media/BName.png" alt="Happy Birthday" />
                    ${textHtml}
                `;

                // Interactive badge
                const isHi = (window.currentLang === 'hi');
                const badgeText = isHi ? "✨ सेलिब्रेट करने के लिए टैप करें ✨" : "✨ Tap to Celebrate ✨";
                const badge = d.createElement("div");
                badge.className = "magic-named-card-badge";
                badge.innerHTML = badgeText;

                // Add audio element for celebratory tap
                const tapAudio = d.createElement('audio');
                tapAudio.id = 'magic-named-card-audio';
                tapAudio.src = '/assets/sounds/final-revel.mp3';
                tapAudio.preload = 'auto';
                tapAudio.volume = 0.6;
                tapAudio.style.display = 'none';
                d.body.appendChild(tapAudio);

                const handleTap = (e) => {
                    if (e) {
                        e.preventDefault();
                        e.stopPropagation();
                    }
                    triggerNamedCardCelebration(section, e);
                };

                cardWrap.addEventListener('click', handleTap);
                badge.addEventListener('click', handleTap);
                section.appendChild(cardWrap);
                section.appendChild(badge);
                insertSectionBeforeFinal(d, section);
                scrollToElement(d, section);

                return { listeners: [{ target: cardWrap, type: 'click', handler: handleTap }, { target: badge, type: 'click', handler: handleTap }] };
            },
            disable(d) {
                d?.getElementById("magic-named-birthday-card-section")?.remove();
                const audio = d?.getElementById("magic-named-card-audio");
                if (audio) audio.remove();
            }
        },
        virtualCake: {
            enable(d, w, userName, customText, images, customCakeId) {
                const existingCake = d.getElementById('magic-virtual-cake-section');
                if (existingCake) existingCake.remove();

                if (!d.querySelector('meta[charset]')) {
                    const meta = d.createElement('meta');
                    meta.setAttribute('charset', 'UTF-8');
                    if (d.head) d.head.insertBefore(meta, d.head.firstChild);
                }

                if (!d.getElementById('greeter-font-awesome')) {
                    const fa = d.createElement('link');
                    fa.id = 'greeter-font-awesome';
                    fa.rel = 'stylesheet';
                    fa.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css';
                    d.head.appendChild(fa);
                }
                if (!d.getElementById('greeter-cake-fonts')) {
                    const fl = d.createElement('link');
                    fl.id = 'greeter-cake-fonts';
                    fl.rel = 'stylesheet';
                    fl.href = 'https://fonts.googleapis.com/css2?family=Great+Vibes&family=Outfit:wght@500;700;800;900&family=Poppins:wght@400;500;600;700&display=swap';
                    (d.head || d.body)?.appendChild(fl);
                }

                const oldVcStyles = d.getElementById('vc-styles');
                if (oldVcStyles) oldVcStyles.remove();
                const s = d.createElement('style');
                s.id = 'vc-styles';
                s.textContent = `
                :root {
                    --vc-gold: #FFD700;
                    --vc-gold2: #FF9100;
                    --vc-pink: #FF4D8F;
                    --vc-rose: #E91E8C;
                    --vc-blush: #FFB6C1;
                    --vc-magenta: #C2185B;
                }
                /* ===== FLOATING AMBIENT PETALS ===== */
                @keyframes vc-petal-float {
                    0%   { transform: translateY(0) translateX(0) rotate(0deg) scale(1); opacity: 0; }
                    12%  { opacity: 0.75; }
                    80%  { opacity: 0.65; }
                    100% { transform: translateY(-115%) translateX(var(--vc-petal-dx, 28px)) rotate(var(--vc-petal-rot, 180deg)) scale(0.5); opacity: 0; }
                }
                .vc-petal {
                    position: absolute;
                    pointer-events: none;
                    border-radius: 50% 0 50% 0;
                    animation: vc-petal-float var(--vc-petal-dur, 7s) ease-in-out var(--vc-petal-delay, 0s) infinite;
                    will-change: transform, opacity;
                    z-index: 1;
                }
                /* ===== LUXURY CELEBRATION CARD ===== */
                .vc-section {
                    position: relative;
                    z-index: 10;
                    isolation: isolate;
                    width: 92%;
                    max-width: 580px;
                    perspective: 1200px;
                    -webkit-perspective: 1200px;
                    margin: clamp(20px, 3.5vw, 36px) auto !important;
                    margin-left: auto !important;
                    margin-right: auto !important;
                    align-self: center;
                    box-sizing: border-box;
                    padding: clamp(28px, 4vw, 44px) clamp(16px, 3vw, 32px);
                    border-radius: clamp(26px, 4vw, 36px);
                    border: 1.5px solid rgba(255, 215, 0, 0.45);
                    box-shadow:
                        0 24px 60px -10px rgba(0, 0, 0, 0.75),
                        0 0 0 1px rgba(255, 255, 255, 0.08) inset,
                        0 0 50px -10px rgba(255, 77, 143, 0.35);
                    color: #fff;
                    font-family: 'Outfit', 'Poppins', -apple-system, sans-serif;
                    text-align: center;
                    overflow: hidden;
                    transition: border-color 0.4s ease, box-shadow 0.4s ease, background 0.45s ease;
                }
                .vc-section:hover {
                    border-color: rgba(255, 215, 0, 0.7);
                    box-shadow:
                        0 28px 70px -10px rgba(0, 0, 0, 0.8),
                        0 0 0 1.5px rgba(255, 255, 255, 0.12) inset,
                        0 0 65px -8px rgba(255, 77, 143, 0.45);
                }

                /* Ambient Floating Orbs */
                .vc-orb {
                    position: absolute;
                    border-radius: 50%;
                    pointer-events: none;
                    filter: blur(50px);
                    opacity: 0.35;
                    z-index: 1;
                    animation: vc-orb-drift 8s ease-in-out infinite alternate;
                }
                .vc-orb-1 { width: 220px; height: 220px; background: rgba(255, 77, 143, 0.4); top: -60px; left: -40px; }
                .vc-orb-2 { width: 180px; height: 180px; background: rgba(255, 215, 0, 0.35); bottom: -40px; right: -30px; animation-delay: -3s; }
                .vc-orb-3 { width: 140px; height: 140px; background: rgba(255, 145, 0, 0.28); top: 35%; right: 8%; animation-delay: -5s; }
                @keyframes vc-orb-drift {
                    0%   { transform: translate(0, 0) scale(1); }
                    100% { transform: translate(16px, 12px) scale(1.08); }
                }

                /* Ambient Twinkling Stars */
                .vc-star {
                    position: absolute;
                    pointer-events: none;
                    font-size: clamp(10px, 2.4vw, 15px);
                    color: #FFD700;
                    opacity: 0;
                    z-index: 2;
                    filter: drop-shadow(0 0 6px rgba(255, 215, 0, 0.8));
                    animation: vc-star-twinkle 2.8s ease-in-out infinite;
                }
                @keyframes vc-star-twinkle {
                    0%, 100% { opacity: 0; transform: scale(0.5) rotate(0deg); }
                    50%      { opacity: 0.88; transform: scale(1.15) rotate(25deg); }
                }

                /* Header Badges & Typography */
                .vc-header {
                    position: relative;
                    z-index: 3;
                    margin-bottom: clamp(12px, 2.5vw, 18px);
                }
                .vc-title,
                .vc-title-badge {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                    font-family: 'Outfit', -apple-system, sans-serif;
                    font-size: clamp(1.4rem, 4.2vw, 2.1rem);
                    font-weight: 900;
                    letter-spacing: -0.01em;
                    line-height: 1.2;
                    margin: 0 auto 6px;
                    color: #FFFFFF;
                    text-shadow: none !important;
                }
                .vc-title-text,
                .vc-gradient-text {
                    background: linear-gradient(135deg, #FFF9D2 0%, #FFD700 38%, #FF85A2 75%, #FF4081 100%);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    background-clip: text;
                    text-shadow: none !important;
                    filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.45));
                    font-weight: 900;
                }
                .vc-title-badge .vc-icon,
                .vc-title .fas {
                    filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.4));
                    display: inline-block;
                }
                .vc-emoji {
                    -webkit-text-fill-color: initial;
                    display: inline-block;
                    margin-left: 4px;
                    filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3));
                }
                .vc-subtitle {
                    font-size: clamp(0.82rem, 2.3vw, 0.98rem);
                    font-weight: 500;
                    color: rgba(255, 255, 255, 0.92);
                    letter-spacing: 0.01em;
                    margin: 0;
                    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6);
                }

                /* Ribbon Wish Banner */
                .vc-ribbon {
                    position: relative;
                    z-index: 3;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 12px;
                    margin: 0 auto clamp(14px, 2.8vw, 22px);
                    padding: clamp(6px, 1.5vw, 10px) clamp(16px, 3.2vw, 28px);
                    background:
                        linear-gradient(135deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.04) 100%),
                        radial-gradient(circle at 50% 50%, rgba(255, 215, 0, 0.14), transparent 70%);
                    border: 1.5px solid rgba(255, 215, 0, 0.65);
                    border-radius: 999px;
                    box-shadow:
                        0 8px 24px -4px rgba(0, 0, 0, 0.5),
                        0 0 20px rgba(255, 215, 0, 0.25) inset;
                    max-width: 95%;
                    box-sizing: border-box;
                }
                .vc-ribbon-text {
                    font-family: 'Great Vibes', cursive, sans-serif;
                    font-size: clamp(1.15rem, 3.4vw, 1.75rem);
                    font-weight: 400;
                    color: #FFD700;
                    letter-spacing: 0.02em;
                    line-height: 1.25;
                    word-break: break-word;
                    text-align: center;
                    text-shadow:
                        0 2px 10px rgba(0, 0, 0, 0.7),
                        0 0 18px rgba(255, 215, 0, 0.6);
                }
                .vc-ribbon-icon {
                    font-size: clamp(0.9rem, 2vw, 1.15rem);
                    flex-shrink: 0;
                    color: #FF4D8F;
                    filter: drop-shadow(0 2px 6px rgba(255, 77, 143, 0.6));
                    animation: vc-icon-pulse 1.8s ease-in-out infinite;
                }
                @keyframes vc-icon-pulse {
                    0%, 100% { transform: scale(1); opacity: 0.88; }
                    50%      { transform: scale(1.18); opacity: 1; }
                }

                /* 3D Scene Container */
                .vc-scene {
                    position: relative;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    margin: 0 auto clamp(18px, 3.5vw, 30px);
                    width: 100%;
                    max-width: 360px;
                    cursor: pointer;
                    user-select: none;
                    -webkit-user-select: none;
                    perspective: 1100px;
                    perspective-origin: 50% 32%;
                    transform-style: preserve-3d;
                }

                /* ===== ROLLING ENTRANCE ANIMATION (vc-cake-roll-in) ===== */
                @keyframes vc-cake-roll-in {
                    0% {
                        opacity: 0;
                        transform: translateX(-120%) rotate(-210deg) scale(0.6);
                    }
                    60% {
                        opacity: 1;
                        transform: translateX(14px) rotate(14deg) scale(1.05, 0.95);
                    }
                    78% {
                        transform: translateX(-7px) rotate(-7deg) scale(0.97, 1.03);
                    }
                    90% {
                        transform: translateX(3px) rotate(2deg) scale(1.01, 0.99);
                    }
                    100% {
                        opacity: 1;
                        transform: translateX(0) rotate(0deg) scale(1);
                    }
                }

                .vc-scene.rolling-in {
                    animation: vc-cake-roll-in 1.35s cubic-bezier(0.2, 0.85, 0.32, 1.2) forwards;
                    transform-origin: 50% 88%;
                    will-change: transform, opacity;
                }

                /* Gold Sparkle Dust Trail underneath pedestal */
                .vc-roll-trail {
                    position: absolute;
                    bottom: 6px;
                    left: 50%;
                    transform: translateX(-50%);
                    width: 90%;
                    max-width: 330px;
                    height: 32px;
                    display: flex;
                    align-items: center;
                    justify-content: space-around;
                    pointer-events: none;
                    z-index: 1;
                    opacity: 0;
                    transition: opacity 0.35s ease;
                }

                .vc-scene.rolling-in .vc-roll-trail {
                    opacity: 1;
                }

                .vc-roll-sparkle-dot {
                    position: relative;
                    display: inline-block;
                    font-size: clamp(14px, 2.8vw, 19px);
                    line-height: 1;
                    color: #FFD700;
                    filter: drop-shadow(0 0 8px rgba(255, 215, 0, 0.95)) drop-shadow(0 0 16px rgba(255, 179, 0, 0.7));
                    opacity: 0;
                }

                .vc-roll-sparkle-dot::before {
                    content: '';
                    position: absolute;
                    top: 50%;
                    left: 50%;
                    transform: translate(-50%, -50%);
                    width: 22px;
                    height: 22px;
                    border-radius: 50%;
                    background: radial-gradient(circle, rgba(255, 215, 0, 0.75) 0%, rgba(255, 179, 0, 0.25) 55%, transparent 75%);
                    pointer-events: none;
                    z-index: -1;
                }

                .vc-scene.rolling-in .vc-roll-sparkle-dot {
                    animation: vc-roll-sparkle 1.15s ease-out forwards;
                    animation-delay: calc(var(--i, 0) * 0.15s);
                }

                @keyframes vc-roll-sparkle {
                    0% {
                        opacity: 0;
                        transform: translateY(14px) scale(0.2) rotate(0deg);
                    }
                    30% {
                        opacity: 1;
                        transform: translateY(-6px) scale(1.25) rotate(45deg);
                    }
                    70% {
                        opacity: 0.85;
                        transform: translateY(-14px) scale(1) rotate(90deg);
                    }
                    100% {
                        opacity: 0;
                        transform: translateY(-22px) scale(0.2) rotate(135deg);
                    }
                }


                /* Cake Container (Stationary with Subtle 3D Side-to-Side Yaw & Micro-Hover) */
                .vc-cake-rotator {
                    position: relative;
                    z-index: 2;
                    width: 100%;
                    max-width: 350px;
                    margin: 0 auto;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transform-style: preserve-3d;
                }

                /* ===== LUXURY IDLE YAW & MICRO-HOVER ANIMATION ===== */
                @keyframes vc-idle-sway {
                    0% {
                        transform: translateY(0px) rotateY(0deg) rotateZ(0deg);
                    }
                    25% {
                        transform: translateY(-4px) rotateY(-8deg) rotateZ(-0.5deg);
                    }
                    50% {
                        transform: translateY(1px) rotateY(0deg) rotateZ(0deg);
                    }
                    75% {
                        transform: translateY(-4px) rotateY(8deg) rotateZ(0.5deg);
                    }
                    100% {
                        transform: translateY(0px) rotateY(0deg) rotateZ(0deg);
                    }
                }

                .vc-cake-rotator.is-idle-swaying {
                    animation: vc-idle-sway 4.2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
                    transform-origin: 50% 88%;
                    will-change: transform;
                }

                /* Turntable Dynamic Shadow with Synchronized Breath Pulse */
                .vc-turntable-shadow {
                    position: absolute;
                    bottom: 0px;
                    left: 50%;
                    transform: translateX(-50%);
                    width: clamp(220px, 80%, 300px);
                    height: 26px;
                    background: radial-gradient(ellipse at 50% 50%, rgba(0, 0, 0, 0.55) 0%, rgba(0, 0, 0, 0.15) 55%, transparent 75%);
                    border-radius: 50%;
                    pointer-events: none;
                    z-index: 1;
                    opacity: 0.55;
                    transition: opacity 0.4s ease;
                }

                @keyframes vc-shadow-pulse {
                    0%, 50%, 100% {
                        transform: translateX(-50%) scale(1);
                        opacity: 0.55;
                    }
                    25%, 75% {
                        transform: translateX(-50%) scale(0.92);
                        opacity: 0.35;
                    }
                }

                .vc-scene.is-swaying .vc-turntable-shadow {
                    animation: vc-shadow-pulse 4.2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
                    will-change: transform, opacity;
                }

                /* SVG Vector Cake */
                .vc-cake-svg {
                    width: 100%;
                    max-width: 350px;
                    height: auto;
                    display: block;
                    overflow: visible;
                    filter: drop-shadow(0 16px 32px rgba(20, 2, 18, 0.5));
                }

                /* Cake Halves Separation */
                .vc-half {
                    transition: transform 0.85s cubic-bezier(0.34, 1.56, 0.64, 1);
                    transform-origin: 180px 270px;
                }
                .vc-scene.is-cut .vc-left {
                    transform: translateX(-38px) rotate(-3.5deg);
                }
                .vc-scene.is-cut .vc-right {
                    transform: translateX(38px) rotate(3.5deg);
                }

                /* Vertical Laser Cut Line & Knife */
                .vc-cut-line {
                    position: absolute;
                    top: 50px;
                    left: 50%;
                    transform: translateX(-50%);
                    width: 3px;
                    height: 0;
                    background: linear-gradient(180deg, #FF1744 0%, #FF5252 60%, #FF8A80 100%);
                    box-shadow:
                        0 0 16px #FF1744,
                        0 0 28px #FF5252;
                    z-index: 20;
                    opacity: 0;
                    pointer-events: none;
                    border-radius: 3px;
                }
                .vc-cut-line.slicing {
                    opacity: 1;
                    height: 250px;
                    transition: height 0.65s cubic-bezier(0.2, 0.8, 0.25, 1);
                }
                .vc-cut-line.flash {
                    opacity: 1;
                    animation: vc-cut-glow 0.8s ease-out forwards;
                }
                @keyframes vc-cut-glow {
                    0%   { opacity: 1; filter: brightness(2); }
                    100% { opacity: 0; filter: brightness(1); }
                }

                .vc-knife-wrap {
                    position: absolute;
                    top: -55px;
                    left: 50%;
                    transform: translateX(-50%);
                    z-index: 25;
                    font-size: clamp(2.0rem, 5vw, 2.6rem);
                    color: #E0E0E0;
                    filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.6));
                    opacity: 0;
                    pointer-events: none;
                    transition: transform 0.65s cubic-bezier(0.2, 0.8, 0.25, 1), opacity 0.3s ease;
                }
                .vc-knife-wrap.slicing {
                    opacity: 1;
                    transform: translateX(-50%) translateY(240px);
                }

                /* Realistic Candle Burning & Flame Flickering Animations */
                @keyframes vc-flame-burn-1 {
                    0%, 100% { transform: scale(1, 1) rotate(0deg) skewX(0deg); }
                    18%      { transform: scale(0.93, 1.07) rotate(-3.5deg) skewX(-2.5deg); }
                    38%      { transform: scale(1.06, 0.94) rotate(2.8deg) skewX(2deg); }
                    58%      { transform: scale(0.96, 1.04) rotate(-2.2deg) skewX(-1.5deg); }
                    78%      { transform: scale(1.03, 0.97) rotate(2.2deg) skewX(1.5deg); }
                }
                @keyframes vc-flame-burn-2 {
                    0%, 100% { transform: scale(1.02, 0.97) rotate(-1.5deg) skewX(-1deg); }
                    22%      { transform: scale(0.93, 1.08) rotate(3.5deg) skewX(2.5deg); }
                    44%      { transform: scale(1.05, 0.94) rotate(-3deg) skewX(-2deg); }
                    66%      { transform: scale(0.96, 1.04) rotate(2.2deg) skewX(1.5deg); }
                    84%      { transform: scale(1.01, 0.98) rotate(-1.2deg) skewX(-1deg); }
                }
                @keyframes vc-flame-burn-3 {
                    0%, 100% { transform: scale(1.01, 1.02) rotate(0deg) skewX(0deg); }
                    20%      { transform: scale(1.07, 0.93) rotate(4deg) skewX(2.8deg); }
                    40%      { transform: scale(0.94, 1.07) rotate(-3deg) skewX(-2.2deg); }
                    60%      { transform: scale(1.04, 0.95) rotate(3deg) skewX(2deg); }
                    80%      { transform: scale(0.96, 1.05) rotate(-3.5deg) skewX(-2.5deg); }
                }
                @keyframes vc-ambient-candlelight-pulse {
                    0%, 100% { opacity: 0.72; transform: scale(0.97); }
                    50%      { opacity: 0.96; transform: scale(1.03); }
                }

                /* Candle Flame Items (Anchored at wick tip: 0px -5px, natural fire teardrop glow) */
                .vc-flame-item {
                    filter: drop-shadow(0 -3px 8px rgba(255, 154, 0, 0.85)) drop-shadow(0 -6px 16px rgba(255, 61, 0, 0.5));
                }
                #vc-flame-0, .vc-flame-item-1 {
                    transform-origin: 0px -5px;
                    animation: vc-flame-burn-1 1.25s ease-in-out infinite;
                    will-change: transform;
                }
                #vc-flame-1, .vc-flame-item-2 {
                    transform-origin: 0px -5px;
                    animation: vc-flame-burn-2 1.45s ease-in-out infinite 0.18s;
                    will-change: transform;
                }
                #vc-flame-2, .vc-flame-item-3 {
                    transform-origin: 0px -5px;
                    animation: vc-flame-burn-3 1.15s ease-in-out infinite 0.35s;
                    will-change: transform;
                }
                #vc-flame-3, .vc-flame-item-4 {
                    transform-origin: 0px -5px;
                    animation: vc-flame-burn-2 1.55s ease-in-out infinite 0.12s;
                    will-change: transform;
                }
                #vc-flame-4, .vc-flame-item-5 {
                    transform-origin: 0px -5px;
                    animation: vc-flame-burn-1 1.35s ease-in-out infinite 0.28s;
                    will-change: transform;
                }

                /* Ambient Candlelight Warmth Soft Pulsing */
                .vc-ambient-candlelight-glow {
                    transform-origin: 180px 110px;
                    animation: vc-ambient-candlelight-pulse 2.2s ease-in-out infinite alternate;
                }

                /* Ensure NO discs, corona circles, or pre-mature smoke appear */
                .vc-flame-corona,
                circle.vc-flame-corona,
                .vc-flame-item circle,
                .vc-smoke-item:not(.puffing),
                .vc-smoke:not(.puffing) {
                    display: none !important;
                    opacity: 0 !important;
                    visibility: hidden !important;
                }
                .vc-smoke-item.puffing,
                .vc-smoke.puffing {
                    display: block !important;
                    opacity: 0;
                    animation: vc-smoke-float 1.2s ease-out forwards !important;
                }

                /* Blow out candles state */
                .vc-flame-item.out,
                .vc-flame-item.out *,
                .vc-flame.out,
                #vc-flame-0.out,
                #vc-flame-1.out,
                #vc-flame-2.out,
                #vc-flame-3.out,
                #vc-flame-4.out {
                    animation: none !important;
                    opacity: 0 !important;
                    transform: scale(0.1) translateY(-12px) !important;
                    transition: opacity 0.35s ease, transform 0.4s ease !important;
                }

                /* Smoke Puffs */
                .vc-smoke {
                    opacity: 0;
                    pointer-events: none;
                }
                .vc-smoke.puffing {
                    animation: vc-smoke-float 1.2s ease-out forwards;
                }
                @keyframes vc-smoke-float {
                    0%   { opacity: 0.85; transform: translateY(0) scale(0.6); }
                    50%  { opacity: 0.6; transform: translateY(-16px) scale(1.1); }
                    100% { opacity: 0; transform: translateY(-36px) scale(1.6); }
                }

                /* Action Button */
                .vc-btn-wrap {
                    position: relative;
                    z-index: 4;
                    margin-top: clamp(10px, 2vw, 16px);
                    display: flex;
                    justify-content: center;
                }
                .vc-btn {
                    position: relative;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 10px;
                    padding: clamp(14px, 2.6vw, 18px) clamp(28px, 5.5vw, 44px);
                    border: none;
                    border-radius: 999px;
                    background: linear-gradient(135deg, #FFE082 0%, #FFB300 35%, #FF4081 75%, #F50057 100%);
                    color: #260012;
                    font-family: 'Outfit', sans-serif;
                    font-size: clamp(0.95rem, 2.4vw, 1.15rem);
                    font-weight: 800;
                    letter-spacing: 0.01em;
                    cursor: pointer;
                    box-shadow:
                        0 10px 30px -4px rgba(255, 64, 129, 0.55),
                        0 4px 12px rgba(0, 0, 0, 0.4),
                        0 0 0 1px rgba(255, 255, 255, 0.35) inset;
                    transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.25s ease, filter 0.25s ease;
                    outline: none;
                }
                .vc-btn:hover {
                    transform: translateY(-2px) scale(1.02);
                    box-shadow:
                        0 16px 40px -4px rgba(255, 64, 129, 0.7),
                        0 6px 18px rgba(0, 0, 0, 0.5),
                        0 0 0 1.5px rgba(255, 255, 255, 0.55) inset;
                    filter: brightness(1.06);
                }
                .vc-btn:active {
                    transform: translateY(1px) scale(0.98);
                }
                .vc-btn.done {
                    background: linear-gradient(135deg, #10B981, #059669);
                    color: #fff;
                    cursor: default;
                    box-shadow: 0 8px 24px rgba(16, 185, 129, 0.45);
                    transform: none !important;
                }

                /* Celebratory Wish Card */
                .vc-wish-card {
                    display: none;
                    margin-top: 18px;
                    padding: 16px 22px;
                    background: rgba(255, 255, 255, 0.08);
                    border: 1px solid rgba(255, 215, 0, 0.45);
                    border-radius: 18px;
                    backdrop-filter: blur(8px);
                    -webkit-backdrop-filter: blur(8px);
                    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
                    animation: vc-wish-pop 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.2) forwards;
                }
                @keyframes vc-wish-pop {
                    0% { opacity: 0; transform: translateY(14px) scale(0.92); }
                    100% { opacity: 1; transform: translateY(0) scale(1); }
                }
                .vc-wish-title {
                    font-size: 1.15rem;
                    font-weight: 800;
                    color: #FFD700;
                    margin-bottom: 4px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                }
                .vc-wish-desc {
                    font-size: 0.88rem;
                    color: rgba(255, 255, 255, 0.9);
                    line-height: 1.4;
                    margin: 0;
                }

                /* Cake Slices Sharing Showcase */
                .vc-slices-wrapper {
                    display: none;
                    margin-top: 24px;
                    padding-top: 18px;
                    border-top: 1px dashed rgba(255, 215, 0, 0.35);
                    animation: vc-wish-pop 0.7s cubic-bezier(0.2, 0.9, 0.3, 1.2) forwards;
                }
                .vc-slices-heading {
                    font-size: 1.05rem;
                    font-weight: 800;
                    color: #FFE082;
                    margin: 0 0 4px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                }
                .vc-slices-sub {
                    font-size: 0.78rem;
                    color: rgba(255, 255, 255, 0.75);
                    margin: 0 0 14px;
                }
                .vc-slices-grid {
                    display: grid;
                    grid-template-columns: repeat(2, 1fr);
                    gap: 10px;
                }
                .vc-slice-card {
                    position: relative;
                    background: rgba(255, 255, 255, 0.06);
                    border: 1px solid rgba(255, 215, 0, 0.28);
                    border-radius: 14px;
                    padding: 12px 10px;
                    cursor: pointer;
                    transition: transform 0.2s, background 0.2s, border-color 0.2s;
                    user-select: none;
                }
                .vc-slice-card:hover {
                    transform: translateY(-2px);
                    background: rgba(255, 255, 255, 0.12);
                    border-color: rgba(255, 215, 0, 0.6);
                }
                .vc-slice-card:active {
                    transform: scale(0.96);
                }
                .vc-slice-graphic {
                    font-size: 1.8rem;
                    line-height: 1;
                    margin-bottom: 4px;
                }
                .vc-slice-badge {
                    display: inline-block;
                    font-size: 0.68rem;
                    font-weight: 800;
                    text-transform: uppercase;
                    letter-spacing: 0.5px;
                    color: #FFD700;
                    background: rgba(255, 215, 0, 0.15);
                    padding: 2px 8px;
                    border-radius: 10px;
                    margin-bottom: 4px;
                }
                .vc-slice-label {
                    font-size: 0.78rem;
                    color: rgba(255, 255, 255, 0.9);
                    line-height: 1.25;
                }
                .vc-slice-toast {
                    position: absolute;
                    top: -12px;
                    left: 50%;
                    transform: translateX(-50%) translateY(0);
                    background: #FF4081;
                    color: #fff;
                    font-size: 0.72rem;
                    font-weight: 700;
                    padding: 3px 10px;
                    border-radius: 12px;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
                    pointer-events: none;
                    opacity: 0;
                    white-space: nowrap;
                    z-index: 10;
                }
                .vc-slice-toast.pop {
                    animation: vc-toast-float 1.2s ease-out forwards;
                }
                @keyframes vc-toast-float {
                    0% { opacity: 0; transform: translateX(-50%) translateY(6px); }
                    20% { opacity: 1; transform: translateX(-50%) translateY(-6px); }
                    80% { opacity: 1; transform: translateX(-50%) translateY(-12px); }
                    100% { opacity: 0; transform: translateX(-50%) translateY(-20px); }
                }
                `;
                d.head.appendChild(s);

                const CAKE_THEMES = {
                    C1: {
                        id: 'C1',
                        name: 'Ruby Berry Royale',
                        standGold: { c0: '#9A7528', c18: '#DFBA60', c42: '#FFF8D6', c65: '#E5BF62', c85: '#B88A24', c100: '#735212', topStroke: '#E2BC60', highlight: '#FFF8D6' },
                        porcelainTop: { c0: '#FFFFFF', c60: '#FAF5EE', c100: '#E5D9C8' },
                        spongeGrad: { c0: '#D5C0AB', c12: '#EFE2D4', c32: '#FFFDF9', c52: '#FFFFFF', c78: '#F5E8D8', c100: '#CFBAA4', stroke: '#D4C0AD' },
                        biscuitFill: { c0: '#C88E46', c50: '#FFD180', c100: '#B57A30' },
                        spongeJam: '#C2185B',
                        glazeBody: { c0: '#80092B', c12: '#C2185B', c38: '#FF2A7A', c68: '#E91E63', c88: '#C2185B', c100: '#60001B' },
                        glazePool: { c0: '#FF5288', c60: '#E91E63', c100: '#AD1457' },
                        creamRosette: { c0: '#FFFFFF', c60: '#FFFDF8', c100: '#EFE1D3' },
                        pearlGrad: { c0: '#FFFFFF', c28: '#FFF0A0', c65: '#FFB300', c100: '#8A6715' },
                        candleWax: { c0: '#FAF1E0', c35: '#FFFFFF', c70: '#FFFDF6', c100: '#E8DAC2' },
                        cardBg: 'radial-gradient(ellipse at 50% 50%, rgba(255, 170, 50, 0.28) 0%, rgba(255, 105, 180, 0.16) 35%, transparent 68%), radial-gradient(ellipse at 50% 0%, rgba(255, 215, 0, 0.25) 0%, rgba(255, 77, 143, 0.18) 32%, transparent 65%), linear-gradient(168deg, #18021f 0%, #2b0630 30%, #430a3c 60%, #1f0323 88%, #140118 100%)',
                        ledgeLeft: `
                            <g transform="translate(82, 192)"><path d="M -8,2 C -11,-4 -5,-9 0,-6 C 5,-9 11,-4 8,2 C 4,7 -4,7 -8,2 Z" fill="url(#vc-cream-rosette)"/><path d="M -5,-1 C -7,-5 -2,-7 0,-4 C 2,-7 7,-5 5,-1 Z" fill="#FFFFFF"/><circle cx="0" cy="-1" r="1.8" fill="url(#vc-gold-pearl)"/></g>
                            <g transform="translate(98, 196) rotate(-20)"><path d="M 0,-6 C -6,-6 -7,2 -2,8 C 0,10 0,10 2,8 C 7,2 6,-6 0,-6 Z" fill="url(#vc-berry-grad)"/><path d="M 0,-4 C -3,-4 -4,1 -1,5 C 0,6 0,6 1,5 C 4,1 3,-4 0,-4 Z" fill="#FFF2F4"/><circle cx="0" cy="1" r="0.8" fill="#FF1744"/></g>
                            <g transform="translate(72, 198)"><circle cx="0" cy="0" r="4.2" fill="url(#vc-blueberry-grad)"/><circle cx="-1" cy="-1.2" r="1" fill="#FFFFFF" opacity="0.8"/><polygon points="0,-1.5 0.8,-0.5 1.8,-0.8 1.2,0.2 1.6,1.2 0.6,0.8 0,1.8 -0.6,0.8 -1.6,1.2 -1.2,0.2 -1.8,-0.8 -0.8,-0.5" fill="#121858" transform="scale(0.8)"/></g>`,
                        ledgeRight: `
                            <g transform="translate(278, 192)"><path d="M -8,2 C -11,-4 -5,-9 0,-6 C 5,-9 11,-4 8,2 C 4,7 -4,7 -8,2 Z" fill="url(#vc-cream-rosette)"/><path d="M -5,-1 C -7,-5 -2,-7 0,-4 C 2,-7 7,-5 5,-1 Z" fill="#FFFFFF"/><circle cx="0" cy="-1" r="1.8" fill="url(#vc-gold-pearl)"/></g>
                            <g transform="translate(262, 196) rotate(20)"><path d="M 0,-6 C -6,-6 -7,2 -2,8 C 0,10 0,10 2,8 C 7,2 6,-6 0,-6 Z" fill="url(#vc-berry-grad)"/><path d="M 0,-4 C -3,-4 -4,1 -1,5 C 0,6 0,6 1,5 C 4,1 3,-4 0,-4 Z" fill="#FFF2F4"/><circle cx="0" cy="1" r="0.8" fill="#FF1744"/></g>
                            <g transform="translate(288, 198)"><circle cx="0" cy="0" r="4.2" fill="url(#vc-blueberry-grad)"/><circle cx="-1" cy="-1.2" r="1" fill="#FFFFFF" opacity="0.8"/><polygon points="0,-1.5 0.8,-0.5 1.8,-0.8 1.2,0.2 1.6,1.2 0.6,0.8 0,1.8 -0.6,0.8 -1.6,1.2 -1.2,0.2 -1.8,-0.8 -0.8,-0.5" fill="#121858" transform="scale(0.8)"/></g>`,
                        topToppingsLeft: `
                            <g><g transform="translate(118, 126)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><path d="M -6,0 C -8,-4 -3,-7 0,-4 C 3,-7 8,-4 6,0 Z" fill="#FFFFFF"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g><g transform="translate(148, 123)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><path d="M -6,0 C -8,-4 -3,-7 0,-4 C 3,-7 8,-4 6,0 Z" fill="#FFFFFF"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g></g>
                            <g transform="translate(136, 114) rotate(-14)"><ellipse cx="2" cy="10" rx="8" ry="4" fill="rgba(0,0,0,0.2)"/><path d="M 0,-11 C -10,-11 -13,2 -4,13 C -1,17 1,17 4,13 C 13,2 10,-11 0,-11 Z" fill="url(#vc-berry-grad)"/><path d="M -3,-8 C -8,-3 -8,4 -4,8" stroke="rgba(255,255,255,0.85)" stroke-width="1.8" stroke-linecap="round" fill="none"/><circle cx="-4" cy="-3" r="0.75" fill="#FFE082"/><circle cx="2" cy="-4" r="0.75" fill="#FFE082"/><circle cx="-2" cy="2" r="0.75" fill="#FFE082"/><circle cx="3" cy="3" r="0.75" fill="#FFE082"/><circle cx="0" cy="7" r="0.75" fill="#FFE082"/><path d="M 0,-11 L -5,-15 L -2,-12 L 0,-16 L 3,-12 L 6,-15 L 2,-10 Z" fill="url(#vc-leaf-grad)"/></g>
                            <g transform="translate(156, 124)"><circle cx="0" cy="0" r="5" fill="url(#vc-blueberry-grad)"/><circle cx="-1.5" cy="-1.5" r="1.2" fill="#FFFFFF" opacity="0.85"/><polygon points="0,-1.8 0.9,-0.6 2.1,-1 1.4,0.3 1.9,1.4 0.7,0.9 0,2.1 -0.7,0.9 -1.9,1.4 -1.4,0.3 -2.1,-1 -0.9,-0.6" fill="#0A0E32" transform="scale(0.8)"/></g>`,
                        topToppingsRight: `
                            <g><g transform="translate(212, 123)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><path d="M -6,0 C -8,-4 -3,-7 0,-4 C 3,-7 8,-4 6,0 Z" fill="#FFFFFF"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g><g transform="translate(242, 126)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><path d="M -6,0 C -8,-4 -3,-7 0,-4 C 3,-7 8,-4 6,0 Z" fill="#FFFFFF"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g></g>
                            <g transform="translate(224, 114) rotate(14)"><ellipse cx="2" cy="10" rx="8" ry="4" fill="rgba(0,0,0,0.2)"/><path d="M 0,-11 C -10,-11 -13,2 -4,13 C -1,17 1,17 4,13 C 13,2 10,-11 0,-11 Z" fill="url(#vc-berry-grad)"/><path d="M 3,-8 C 8,-3 8,4 4,8" stroke="rgba(255,255,255,0.85)" stroke-width="1.8" stroke-linecap="round" fill="none"/><circle cx="-3" cy="-4" r="0.75" fill="#FFE082"/><circle cx="3" cy="-3" r="0.75" fill="#FFE082"/><circle cx="2" cy="2" r="0.75" fill="#FFE082"/><circle cx="-2" cy="4" r="0.75" fill="#FFE082"/><circle cx="0" cy="7" r="0.75" fill="#FFE082"/><path d="M 0,-11 L -5,-15 L -2,-12 L 0,-16 L 3,-12 L 6,-15 L 2,-10 Z" fill="url(#vc-leaf-grad)"/></g>
                            <g transform="translate(204, 124)"><circle cx="0" cy="0" r="5" fill="url(#vc-blueberry-grad)"/><circle cx="-1.5" cy="-1.5" r="1.2" fill="#FFFFFF" opacity="0.85"/><polygon points="0,-1.8 0.9,-0.6 2.1,-1 1.4,0.3 1.9,1.4 0.7,0.9 0,2.1 -0.7,0.9 -1.9,1.4 -1.4,0.3 -2.1,-1 -0.9,-0.6" fill="#0A0E32" transform="scale(0.8)"/></g>`,
                        centerpiece: `
                            <g transform="translate(180, 122)"><ellipse cx="0" cy="12" rx="9" ry="4" fill="rgba(0,0,0,0.25)"/><path d="M 0,-13 C -12,-13 -15,3 -5,16 C -1,20 1,20 5,16 C 15,3 12,-13 0,-13 Z" fill="url(#vc-berry-grad)"/><path d="M -4,-10 C -10,-4 -10,4 -5,10" stroke="rgba(255,255,255,0.85)" stroke-width="2" stroke-linecap="round" fill="none"/><circle cx="-5" cy="-4" r="0.8" fill="#FFE082"/><circle cx="3" cy="-5" r="0.8" fill="#FFE082"/><circle cx="-2" cy="2" r="0.8" fill="#FFE082"/><circle cx="4" cy="3" r="0.8" fill="#FFE082"/><circle cx="-1" cy="8" r="0.8" fill="#FFE082"/><circle cx="2" cy="10" r="0.8" fill="#FFE082"/><path d="M 0,-13 L -6,-18 L -3,-14 L 0,-19 L 3,-14 L 6,-18 L 2,-12 Z" fill="url(#vc-leaf-grad)"/></g>`,
                        sparklesLeft: `<path d="M 125,138 L 126.5,142 L 130.5,143.5 L 126.5,145 L 125,149 L 123.5,145 L 119.5,143.5 L 123.5,142 Z" fill="#FFD700" opacity="0.85"/><path d="M 166,134 L 167,137 L 170,138 L 167,139 L 166,142 L 165,139 L 162,138 L 165,137 Z" fill="#FFE082" opacity="0.9"/>`,
                        sparklesRight: `<path d="M 235,138 L 236.5,142 L 240.5,143.5 L 236.5,145 L 235,149 L 233.5,145 L 229.5,143.5 L 233.5,142 Z" fill="#FFD700" opacity="0.85"/><path d="M 194,134 L 195,137 L 198,138 L 195,139 L 194,142 L 193,139 L 190,138 L 193,137 Z" fill="#FFE082" opacity="0.9"/>`
                    },
                    C2: {
                        id: 'C2',
                        name: 'Belgian Chocolate Truffle',
                        standGold: { c0: '#4A3414', c18: '#C9933B', c42: '#FFEAA6', c65: '#D1A348', c85: '#875C1C', c100: '#3D2507', topStroke: '#D1A348', highlight: '#FFEAA6' },
                        porcelainTop: { c0: '#2A1810', c60: '#1F1008', c100: '#150A05' },
                        spongeGrad: { c0: '#2B1408', c12: '#44200D', c32: '#5C2D13', c52: '#6E3718', c78: '#4E240D', c100: '#261106', stroke: '#3A180A' },
                        biscuitFill: { c0: '#8A4B1A', c50: '#DDA059', c100: '#6E350D' },
                        spongeJam: '#180803',
                        glazeBody: { c0: '#150703', c12: '#2B0E05', c38: '#4F1E0B', c68: '#3D1507', c88: '#250C04', c100: '#0F0401' },
                        glazePool: { c0: '#4A1D0B', c60: '#2E1005', c100: '#170602' },
                        creamRosette: { c0: '#7A3E1D', c60: '#5C2D13', c100: '#381A0B' },
                        pearlGrad: { c0: '#FFFFFF', c28: '#FFF2B2', c65: '#FFC107', c100: '#996500' },
                        candleWax: { c0: '#3D1C0B', c35: '#5C2D13', c70: '#47200B', c100: '#2A1005' },
                        cardBg: 'radial-gradient(ellipse at 50% 50%, rgba(255, 170, 50, 0.28) 0%, rgba(218, 140, 40, 0.16) 35%, transparent 68%), radial-gradient(ellipse at 50% 0%, rgba(255, 215, 0, 0.22) 0%, rgba(139, 69, 19, 0.25) 32%, transparent 65%), linear-gradient(168deg, #120905 0%, #241108 30%, #38180c 60%, #1c0a04 88%, #0d0402 100%)',
                        ledgeLeft: `
                            <g transform="translate(82, 192)"><path d="M -8,2 C -11,-4 -5,-9 0,-6 C 5,-9 11,-4 8,2 C 4,7 -4,7 -8,2 Z" fill="url(#vc-cream-rosette)"/><path d="M -5,-1 C -7,-5 -2,-7 0,-4 C 2,-7 7,-5 5,-1 Z" fill="#9C5B28"/><circle cx="0" cy="-1" r="1.8" fill="url(#vc-gold-pearl)"/></g>
                            <g transform="translate(98, 196) rotate(-15)"><ellipse cx="0" cy="-2" rx="8" ry="4" fill="#3D1C0B"/><ellipse cx="0" cy="0" rx="7" ry="1.2" fill="#180803"/><ellipse cx="0" cy="2" rx="8" ry="4" fill="#4E260F"/><circle cx="-2" cy="-2" r="1" fill="#FFF" opacity="0.4"/></g>
                            <g transform="translate(70, 198)"><circle cx="0" cy="0" r="5" fill="url(#vc-gold-pearl)"/><circle cx="-1" cy="-1" r="1" fill="#FFF" opacity="0.8"/></g>`,
                        ledgeRight: `
                            <g transform="translate(278, 192)"><path d="M -8,2 C -11,-4 -5,-9 0,-6 C 5,-9 11,-4 8,2 C 4,7 -4,7 -8,2 Z" fill="url(#vc-cream-rosette)"/><path d="M -5,-1 C -7,-5 -2,-7 0,-4 C 2,-7 7,-5 5,-1 Z" fill="#9C5B28"/><circle cx="0" cy="-1" r="1.8" fill="url(#vc-gold-pearl)"/></g>
                            <g transform="translate(262, 196) rotate(15)"><ellipse cx="0" cy="-2" rx="8" ry="4" fill="#3D1C0B"/><ellipse cx="0" cy="0" rx="7" ry="1.2" fill="#180803"/><ellipse cx="0" cy="2" rx="8" ry="4" fill="#4E260F"/><circle cx="-2" cy="-2" r="1" fill="#FFF" opacity="0.4"/></g>
                            <g transform="translate(290, 198)"><circle cx="0" cy="0" r="5" fill="url(#vc-gold-pearl)"/><circle cx="-1" cy="-1" r="1" fill="#FFF" opacity="0.8"/></g>`,
                        topToppingsLeft: `
                            <g><g transform="translate(118, 126)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><path d="M -6,0 C -8,-4 -3,-7 0,-4 C 3,-7 8,-4 6,0 Z" fill="#9C5B28"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g><g transform="translate(148, 123)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g></g>
                            <g transform="translate(136, 114) rotate(-10)"><ellipse cx="0" cy="0" rx="8" ry="7" fill="url(#vc-gold-pearl)" stroke="#5C2D13" stroke-width="0.8"/><circle cx="-2" cy="-2" r="1.5" fill="#FFF" opacity="0.8"/><path d="M -4,-2 C -1,-5 2,-4 5,-1" stroke="#2B1408" stroke-width="1.6" fill="none"/></g>
                            <g transform="translate(158, 122)"><circle cx="0" cy="0" r="4.5" fill="#3D1C0B"/><ellipse cx="-1" cy="-1" rx="1.5" ry="1" fill="#FFF" opacity="0.6"/></g>`,
                        topToppingsRight: `
                            <g><g transform="translate(212, 123)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g><g transform="translate(242, 126)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><path d="M -6,0 C -8,-4 -3,-7 0,-4 C 3,-7 8,-4 6,0 Z" fill="#9C5B28"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g></g>
                            <g transform="translate(224, 114) rotate(10)"><ellipse cx="0" cy="0" rx="8" ry="7" fill="url(#vc-gold-pearl)" stroke="#5C2D13" stroke-width="0.8"/><circle cx="-2" cy="-2" r="1.5" fill="#FFF" opacity="0.8"/><path d="M -4,-2 C -1,-5 2,-4 5,-1" stroke="#2B1408" stroke-width="1.6" fill="none"/></g>
                            <g transform="translate(202, 122)"><circle cx="0" cy="0" r="4.5" fill="#3D1C0B"/><ellipse cx="-1" cy="-1" rx="1.5" ry="1" fill="#FFF" opacity="0.6"/></g>`,
                        centerpiece: `
                            <g transform="translate(180, 120)"><ellipse cx="0" cy="12" rx="10" ry="4" fill="rgba(0,0,0,0.35)"/><circle cx="0" cy="0" r="11" fill="url(#vc-gold-pearl)" stroke="#5C2D13" stroke-width="1"/><path d="M -8,-4 C -2,-8 4,-6 8,-2 C 4,3 -2,4 -7,2" stroke="#2B1408" stroke-width="2.5" fill="none" stroke-linecap="round"/><circle cx="-3" cy="-4" r="1.5" fill="#FFF" opacity="0.8"/><circle cx="2" cy="4" r="1.2" fill="#FFEAA6"/><circle cx="5" cy="-2" r="1" fill="#FFEAA6"/></g>`,
                        sparklesLeft: `<path d="M 125,138 L 126.5,142 L 130.5,143.5 L 126.5,145 L 125,149 L 123.5,145 L 119.5,143.5 L 123.5,142 Z" fill="#FFD700" opacity="0.9"/><path d="M 166,134 L 167,137 L 170,138 L 167,139 L 166,142 L 165,139 L 162,138 L 165,137 Z" fill="#FFEAA6" opacity="0.95"/>`,
                        sparklesRight: `<path d="M 235,138 L 236.5,142 L 240.5,143.5 L 236.5,145 L 235,149 L 233.5,145 L 229.5,143.5 L 233.5,142 Z" fill="#FFD700" opacity="0.9"/><path d="M 194,134 L 195,137 L 198,138 L 195,139 L 194,142 L 193,139 L 190,138 L 193,137 Z" fill="#FFEAA6" opacity="0.95"/>`
                    },
                    C3: {
                        id: 'C3',
                        name: 'Pastel Princess Strawberry',
                        standGold: { c0: '#B76E79', c18: '#F7C5CC', c42: '#FFFFFF', c65: '#F2B1BA', c85: '#C87D87', c100: '#8A4850', topStroke: '#F2B1BA', highlight: '#FFFFFF' },
                        porcelainTop: { c0: '#FFFFFF', c60: '#FFF5F7', c100: '#FCE4EC' },
                        spongeGrad: { c0: '#F3CAD9', c12: '#FCE7F0', c32: '#FFF9FB', c52: '#FFFFFF', c78: '#FBE8F1', c100: '#EEC2D3', stroke: '#E8B3C7' },
                        biscuitFill: { c0: '#F48FB1', c50: '#FF80AB', c100: '#C2185B' },
                        spongeJam: '#FF4081',
                        glazeBody: { c0: '#C2185B', c12: '#E91E63', c38: '#FF4081', c68: '#FF80AB', c88: '#F06292', c100: '#AD1457' },
                        glazePool: { c0: '#FF80AB', c60: '#FF4081', c100: '#E91E63' },
                        creamRosette: { c0: '#FFFFFF', c60: '#FFF0F5', c100: '#F8BBD0' },
                        pearlGrad: { c0: '#FFFFFF', c28: '#FFE4E9', c65: '#FF80AB', c100: '#C2185B' },
                        candleWax: { c0: '#FCE4EC', c35: '#FFFFFF', c70: '#FFF5F8', c100: '#F8BBD0' },
                        cardBg: 'radial-gradient(ellipse at 50% 50%, rgba(255, 182, 193, 0.3) 0%, rgba(233, 30, 99, 0.16) 35%, transparent 68%), radial-gradient(ellipse at 50% 0%, rgba(255, 215, 0, 0.2) 0%, rgba(255, 105, 180, 0.22) 32%, transparent 65%), linear-gradient(168deg, #200517 0%, #380a29 30%, #520f3c 60%, #28051e 88%, #14020f 100%)',
                        ledgeLeft: `
                            <g transform="translate(82, 192)"><path d="M -8,2 C -11,-4 -5,-9 0,-6 C 5,-9 11,-4 8,2 C 4,7 -4,7 -8,2 Z" fill="url(#vc-cream-rosette)"/><path d="M -5,-1 C -7,-5 -2,-7 0,-4 C 2,-7 7,-5 5,-1 Z" fill="#FFFFFF"/><circle cx="0" cy="-1" r="1.8" fill="url(#vc-gold-pearl)"/></g>
                            <g transform="translate(98, 196)"><circle cx="0" cy="0" r="2.5" fill="#FFD700"/><ellipse cx="0" cy="-4.8" rx="2" ry="3.8" fill="#FFF"/><ellipse cx="4.8" cy="0" rx="3.8" ry="2" fill="#FFF"/><ellipse cx="0" cy="4.8" rx="2" ry="3.8" fill="#FFF"/><ellipse cx="-4.8" cy="0" rx="3.8" ry="2" fill="#FFF"/></g>
                            <g transform="translate(70, 198) rotate(-15)"><ellipse cx="0" cy="-1.5" rx="7" ry="3.5" fill="#FF80AB"/><ellipse cx="0" cy="0" rx="6" ry="1" fill="#FFF"/><ellipse cx="0" cy="1.5" rx="7" ry="3.5" fill="#F06292"/></g>`,
                        ledgeRight: `
                            <g transform="translate(278, 192)"><path d="M -8,2 C -11,-4 -5,-9 0,-6 C 5,-9 11,-4 8,2 C 4,7 -4,7 -8,2 Z" fill="url(#vc-cream-rosette)"/><path d="M -5,-1 C -7,-5 -2,-7 0,-4 C 2,-7 7,-5 5,-1 Z" fill="#FFFFFF"/><circle cx="0" cy="-1" r="1.8" fill="url(#vc-gold-pearl)"/></g>
                            <g transform="translate(262, 196)"><circle cx="0" cy="0" r="2.5" fill="#FFD700"/><ellipse cx="0" cy="-4.8" rx="2" ry="3.8" fill="#FFF"/><ellipse cx="4.8" cy="0" rx="3.8" ry="2" fill="#FFF"/><ellipse cx="0" cy="4.8" rx="2" ry="3.8" fill="#FFF"/><ellipse cx="-4.8" cy="0" rx="3.8" ry="2" fill="#FFF"/></g>
                            <g transform="translate(290, 198) rotate(15)"><ellipse cx="0" cy="-1.5" rx="7" ry="3.5" fill="#FF80AB"/><ellipse cx="0" cy="0" rx="6" ry="1" fill="#FFF"/><ellipse cx="0" cy="1.5" rx="7" ry="3.5" fill="#F06292"/></g>`,
                        topToppingsLeft: `
                            <g><g transform="translate(118, 126)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g><g transform="translate(148, 123)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g></g>
                            <g transform="translate(136, 114) rotate(-14)"><ellipse cx="2" cy="10" rx="8" ry="4" fill="rgba(0,0,0,0.2)"/><path d="M 0,-11 C -10,-11 -13,2 -4,13 C -1,17 1,17 4,13 C 13,2 10,-11 0,-11 Z" fill="url(#vc-berry-grad)"/><path d="M -3,-8 C -8,-3 -8,4 -4,8" stroke="rgba(255,255,255,0.85)" stroke-width="1.8" stroke-linecap="round" fill="none"/><circle cx="-4" cy="-3" r="0.75" fill="#FFE082"/><circle cx="2" cy="-4" r="0.75" fill="#FFE082"/><circle cx="-2" cy="2" r="0.75" fill="#FFE082"/><circle cx="3" cy="3" r="0.75" fill="#FFE082"/><circle cx="0" cy="7" r="0.75" fill="#FFE082"/><path d="M 0,-11 L -5,-15 L -2,-12 L 0,-16 L 3,-12 L 6,-15 L 2,-10 Z" fill="url(#vc-leaf-grad)"/></g>
                            <g transform="translate(158, 124)"><circle cx="0" cy="0" r="2.2" fill="#FFD700"/><ellipse cx="0" cy="-4" rx="1.6" ry="3" fill="#FFF"/><ellipse cx="4" cy="0" rx="3" ry="1.6" fill="#FFF"/><ellipse cx="0" cy="4" rx="1.6" ry="3" fill="#FFF"/><ellipse cx="-4" cy="0" rx="3" ry="1.6" fill="#FFF"/></g>`,
                        topToppingsRight: `
                            <g><g transform="translate(212, 123)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g><g transform="translate(242, 126)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g></g>
                            <g transform="translate(224, 114) rotate(14)"><ellipse cx="2" cy="10" rx="8" ry="4" fill="rgba(0,0,0,0.2)"/><path d="M 0,-11 C -10,-11 -13,2 -4,13 C -1,17 1,17 4,13 C 13,2 10,-11 0,-11 Z" fill="url(#vc-berry-grad)"/><path d="M 3,-8 C 8,-3 8,4 4,8" stroke="rgba(255,255,255,0.85)" stroke-width="1.8" stroke-linecap="round" fill="none"/><circle cx="-3" cy="-4" r="0.75" fill="#FFE082"/><circle cx="3" cy="-3" r="0.75" fill="#FFE082"/><circle cx="2" cy="2" r="0.75" fill="#FFE082"/><circle cx="-2" cy="4" r="0.75" fill="#FFE082"/><circle cx="0" cy="7" r="0.75" fill="#FFE082"/><path d="M 0,-11 L -5,-15 L -2,-12 L 0,-16 L 3,-12 L 6,-15 L 2,-10 Z" fill="url(#vc-leaf-grad)"/></g>
                            <g transform="translate(202, 124)"><circle cx="0" cy="0" r="2.2" fill="#FFD700"/><ellipse cx="0" cy="-4" rx="1.6" ry="3" fill="#FFF"/><ellipse cx="4" cy="0" rx="3" ry="1.6" fill="#FFF"/><ellipse cx="0" cy="4" rx="1.6" ry="3" fill="#FFF"/><ellipse cx="-4" cy="0" rx="3" ry="1.6" fill="#FFF"/></g>`,
                        centerpiece: `
                            <g transform="translate(180, 122)"><ellipse cx="0" cy="12" rx="9" ry="4" fill="rgba(0,0,0,0.25)"/><path d="M 0,-13 C -12,-13 -15,3 -5,16 C -1,20 1,20 5,16 C 15,3 12,-13 0,-13 Z" fill="url(#vc-berry-grad)"/><path d="M -4,-10 C -10,-4 -10,4 -5,10" stroke="rgba(255,255,255,0.85)" stroke-width="2" stroke-linecap="round" fill="none"/><circle cx="-5" cy="-4" r="0.8" fill="#FFE082"/><circle cx="3" cy="-5" r="0.8" fill="#FFE082"/><circle cx="-2" cy="2" r="0.8" fill="#FFE082"/><circle cx="4" cy="3" r="0.8" fill="#FFE082"/><g transform="translate(0, -14)"><circle cx="0" cy="0" r="2.8" fill="#FFD700"/><ellipse cx="0" cy="-4" rx="1.8" ry="3" fill="#FFF"/><ellipse cx="4" cy="0" rx="3" ry="1.8" fill="#FFF"/><ellipse cx="0" cy="4" rx="1.8" ry="3" fill="#FFF"/><ellipse cx="-4" cy="0" rx="3" ry="1.8" fill="#FFF"/></g></g>`,
                        sparklesLeft: `<path d="M 125,138 L 126.5,142 L 130.5,143.5 L 126.5,145 L 125,149 L 123.5,145 L 119.5,143.5 L 123.5,142 Z" fill="#FF80AB" opacity="0.9"/><path d="M 166,134 L 167,137 L 170,138 L 167,139 L 166,142 L 165,139 L 162,138 L 165,137 Z" fill="#FFF" opacity="0.9"/>`,
                        sparklesRight: `<path d="M 235,138 L 236.5,142 L 240.5,143.5 L 236.5,145 L 235,149 L 233.5,145 L 229.5,143.5 L 233.5,142 Z" fill="#FF80AB" opacity="0.9"/><path d="M 194,134 L 195,137 L 198,138 L 195,139 L 194,142 L 193,139 L 190,138 L 193,137 Z" fill="#FFF" opacity="0.9"/>`
                    },
                    C4: {
                        id: 'C4',
                        name: 'Rainbow Confetti Fiesta',
                        standGold: { c0: '#B8860B', c18: '#FFD700', c42: '#FFFFE0', c65: '#FFC800', c85: '#DAA520', c100: '#8B6508', topStroke: '#FFD700', highlight: '#FFFFE0' },
                        porcelainTop: { c0: '#FFFFFF', c60: '#F8F9FA', c100: '#E9ECEF' },
                        spongeGrad: { c0: '#E0E7FF', c12: '#F3E8FF', c32: '#FFF1F2', c52: '#FEFCE8', c78: '#ECFDF5', c100: '#EDE9FE', stroke: '#DDD6FE' },
                        biscuitFill: { c0: '#FF1744', c50: '#FFEA00', c100: '#00E676' },
                        spongeJam: '#00B0FF',
                        glazeBody: { c0: '#00B0FF', c12: '#651FFF', c38: '#FF1744', c68: '#FFEA00', c88: '#00E676', c100: '#00B0FF' },
                        glazePool: { c0: '#FFFFFF', c60: '#E0F2FE', c100: '#BAE6FD' },
                        creamRosette: { c0: '#FFFFFF', c60: '#FFFDE7', c100: '#FFF59D' },
                        pearlGrad: { c0: '#FFFFFF', c28: '#FFD54F', c65: '#FF1744', c100: '#651FFF' },
                        candleWax: { c0: '#FFFFFF', c35: '#FFF9C4', c70: '#FFFFFF', c100: '#FFE082' },
                        cardBg: 'radial-gradient(ellipse at 50% 50%, rgba(255, 235, 59, 0.25) 0%, rgba(233, 30, 99, 0.18) 35%, transparent 68%), radial-gradient(ellipse at 50% 0%, rgba(0, 229, 255, 0.2) 0%, rgba(124, 77, 255, 0.22) 32%, transparent 65%), linear-gradient(168deg, #0e072b 0%, #1e0d4a 30%, #301369 60%, #160838 88%, #090317 100%)',
                        ledgeLeft: `
                            <g transform="translate(82, 192)"><path d="M -8,2 C -11,-4 -5,-9 0,-6 C 5,-9 11,-4 8,2 C 4,7 -4,7 -8,2 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="-1" r="1.8" fill="#FF1744"/></g>
                            <g transform="translate(98, 196) rotate(-15)"><ellipse cx="0" cy="-1.5" rx="7.5" ry="3.8" fill="#00E5FF"/><ellipse cx="0" cy="0" rx="6.5" ry="1.2" fill="#FFEA00"/><ellipse cx="0" cy="1.5" rx="7.5" ry="3.8" fill="#FF4081"/></g>
                            <g transform="translate(70, 198)"><circle cx="0" cy="0" r="4.5" fill="#00E676"/><circle cx="-1" cy="-1" r="1" fill="#FFF" opacity="0.8"/></g>`,
                        ledgeRight: `
                            <g transform="translate(278, 192)"><path d="M -8,2 C -11,-4 -5,-9 0,-6 C 5,-9 11,-4 8,2 C 4,7 -4,7 -8,2 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="-1" r="1.8" fill="#00E5FF"/></g>
                            <g transform="translate(262, 196) rotate(15)"><ellipse cx="0" cy="-1.5" rx="7.5" ry="3.8" fill="#FF4081"/><ellipse cx="0" cy="0" rx="6.5" ry="1.2" fill="#FFEA00"/><ellipse cx="0" cy="1.5" rx="7.5" ry="3.8" fill="#00E5FF"/></g>
                            <g transform="translate(290, 198)"><circle cx="0" cy="0" r="4.5" fill="#FFD600"/><circle cx="-1" cy="-1" r="1" fill="#FFF" opacity="0.8"/></g>`,
                        topToppingsLeft: `
                            <g><g transform="translate(118, 126)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="#FF1744"/></g><g transform="translate(148, 123)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="#00E676"/></g></g>
                            <g transform="translate(136, 114) rotate(-10)"><ellipse cx="0" cy="-2" rx="8" ry="4" fill="#00E5FF"/><ellipse cx="0" cy="0" rx="7" ry="1.2" fill="#FFEA00"/><ellipse cx="0" cy="2" rx="8" ry="4" fill="#FF1744"/></g>
                            <g transform="translate(158, 124)"><circle cx="0" cy="0" r="4.2" fill="#651FFF"/><circle cx="-1" cy="-1" r="1" fill="#FFF" opacity="0.8"/></g>`,
                        topToppingsRight: `
                            <g><g transform="translate(212, 123)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="#FFEA00"/></g><g transform="translate(242, 126)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="#00B0FF"/></g></g>
                            <g transform="translate(224, 114) rotate(10)"><ellipse cx="0" cy="-2" rx="8" ry="4" fill="#FF1744"/><ellipse cx="0" cy="0" rx="7" ry="1.2" fill="#FFEA00"/><ellipse cx="0" cy="2" rx="8" ry="4" fill="#00E5FF"/></g>
                            <g transform="translate(202, 124)"><circle cx="0" cy="0" r="4.2" fill="#FF9100"/><circle cx="-1" cy="-1" r="1" fill="#FFF" opacity="0.8"/></g>`,
                        centerpiece: `
                            <g transform="translate(180, 120)"><ellipse cx="0" cy="12" rx="10" ry="4" fill="rgba(0,0,0,0.25)"/><ellipse cx="0" cy="-3" rx="12" ry="7" fill="#00E5FF"/><ellipse cx="0" cy="0" rx="11" ry="2.5" fill="#FFEA00"/><ellipse cx="0" cy="3" rx="12" ry="7" fill="#FF1744"/><ellipse cx="-3" cy="-4" rx="4" ry="1.5" fill="#FFF" opacity="0.7"/><g transform="translate(0, -12)"><polygon points="0,-7 2,-2 7,-2 3,1 5,6 0,3 -5,6 -3,1 -7,-2 -2,-2" fill="#FFD700"/></g></g>`,
                        sparklesLeft: `<circle cx="125" cy="142" r="1.8" fill="#FF1744"/><circle cx="130" cy="145" r="1.8" fill="#FFEA00"/><circle cx="122" cy="146" r="1.8" fill="#00E676"/><circle cx="166" cy="138" r="1.8" fill="#00B0FF"/>`,
                        sparklesRight: `<circle cx="235" cy="142" r="1.8" fill="#651FFF"/><circle cx="240" cy="145" r="1.8" fill="#FF1744"/><circle cx="232" cy="146" r="1.8" fill="#FFEA00"/><circle cx="194" cy="138" r="1.8" fill="#00E676"/>`
                    },
                    C5: {
                        id: 'C5',
                        name: 'Royal Velvet Blueberry',
                        standGold: { c0: '#8A6818', c18: '#DFBA60', c42: '#FFF9D8', c65: '#E5C163', c85: '#B88E28', c100: '#6E4E0D', topStroke: '#F0D078', highlight: '#FFFBE8' },
                        porcelainTop: { c0: '#FFFFFF', c60: '#FAF5EE', c100: '#EDE0D0' },
                        spongeGrad: { c0: '#1F0B29', c12: '#351245', c32: '#4D1A63', c52: '#5C2275', c78: '#421657', c100: '#1D0A26', stroke: '#351245' },
                        biscuitFill: { c0: '#C88E46', c50: '#FFD180', c100: '#B57A30' },
                        spongeJam: '#4A0E4E',
                        glazeBody: { c0: '#2A063B', c12: '#5B117A', c38: '#9C27B0', c68: '#BA68C8', c88: '#7B1FA2', c100: '#230430' },
                        glazePool: { c0: '#CE93D8', c60: '#AB47BC', c100: '#6A1B9A' },
                        creamRosette: { c0: '#FFFFFF', c60: '#FFFDF9', c100: '#F5E8DC' },
                        pearlGrad: { c0: '#FFFFFF', c28: '#FFF2B2', c65: '#FFD700', c100: '#997000' },
                        candleWax: { c0: '#FAF1E0', c35: '#FFFFFF', c70: '#FFFDF6', c100: '#E8DAC2' },
                        cardBg: 'radial-gradient(ellipse at 50% 50%, rgba(186, 85, 211, 0.22) 0%, rgba(106, 27, 154, 0.16) 35%, transparent 68%), radial-gradient(ellipse at 50% 0%, rgba(255, 215, 0, 0.28) 0%, rgba(142, 36, 170, 0.18) 32%, transparent 65%), linear-gradient(168deg, #12031a 0%, #20062e 30%, #340c49 60%, #190524 88%, #0d0213 100%)',
                        ledgeLeft: `
                            <g transform="translate(82, 192)">
                                <path d="M -8,2 C -11,-4 -5,-9 0,-6 C 5,-9 11,-4 8,2 C 4,7 -4,7 -8,2 Z" fill="url(#vc-cream-rosette)"/>
                                <path d="M -5,-1 C -7,-5 -2,-7 0,-4 C 2,-7 7,-5 5,-1 Z" fill="#FFFFFF"/>
                                <circle cx="0" cy="-1" r="1.8" fill="url(#vc-gold-pearl)"/>
                            </g>
                            <g transform="translate(98, 196) rotate(-15)">
                                <ellipse cx="0" cy="0" rx="6.5" ry="5.5" fill="#240733"/>
                                <circle cx="-2.5" cy="-2" r="2.2" fill="#5E187D"/><circle cx="2.5" cy="-2" r="2.2" fill="#430E5C"/>
                                <circle cx="-3" cy="2" r="2.2" fill="#36084D"/><circle cx="2" cy="2.5" r="2.2" fill="#6A1B9A"/>
                                <circle cx="0" cy="0" r="2" fill="#7B1FA2"/>
                                <ellipse cx="-1.5" cy="-2.5" rx="0.8" ry="0.5" fill="#FFF" opacity="0.8"/>
                                <path d="M 0,-5.5 L -2,-8 L 0,-7 L 2,-8 Z" fill="#66BB6A"/>
                            </g>
                            <g transform="translate(72, 198)">
                                <circle cx="0" cy="0" r="4.5" fill="url(#vc-blueberry-grad)"/>
                                <circle cx="-1.2" cy="-1.2" r="1.1" fill="#FFFFFF" opacity="0.85"/>
                                <polygon points="0,-1.5 0.7,-0.5 1.6,-0.8 1.1,0.2 1.5,1.1 0.5,0.7 0,1.6 -0.5,0.7 -1.5,1.1 -1.1,0.2 -1.6,-0.8 -0.7,-0.5" fill="#1A1C3B" transform="scale(0.8)"/>
                            </g>`,
                        ledgeRight: `
                            <g transform="translate(278, 192)">
                                <path d="M -8,2 C -11,-4 -5,-9 0,-6 C 5,-9 11,-4 8,2 C 4,7 -4,7 -8,2 Z" fill="url(#vc-cream-rosette)"/>
                                <path d="M -5,-1 C -7,-5 -2,-7 0,-4 C 2,-7 7,-5 5,-1 Z" fill="#FFFFFF"/>
                                <circle cx="0" cy="-1" r="1.8" fill="url(#vc-gold-pearl)"/>
                            </g>
                            <g transform="translate(262, 196) rotate(15)">
                                <ellipse cx="0" cy="0" rx="6.5" ry="5.5" fill="#240733"/>
                                <circle cx="-2.5" cy="-2" r="2.2" fill="#5E187D"/><circle cx="2.5" cy="-2" r="2.2" fill="#430E5C"/>
                                <circle cx="-3" cy="2" r="2.2" fill="#36084D"/><circle cx="2" cy="2.5" r="2.2" fill="#6A1B9A"/>
                                <circle cx="0" cy="0" r="2" fill="#7B1FA2"/>
                                <ellipse cx="1.5" cy="-2.5" rx="0.8" ry="0.5" fill="#FFF" opacity="0.8"/>
                                <path d="M 0,-5.5 L -2,-8 L 0,-7 L 2,-8 Z" fill="#66BB6A"/>
                            </g>
                            <g transform="translate(288, 198)">
                                <circle cx="0" cy="0" r="4.5" fill="url(#vc-blueberry-grad)"/>
                                <circle cx="-1.2" cy="-1.2" r="1.1" fill="#FFFFFF" opacity="0.85"/>
                                <polygon points="0,-1.5 0.7,-0.5 1.6,-0.8 1.1,0.2 1.5,1.1 0.5,0.7 0,1.6 -0.5,0.7 -1.5,1.1 -1.1,0.2 -1.6,-0.8 -0.7,-0.5" fill="#1A1C3B" transform="scale(0.8)"/>
                            </g>`,
                        topToppingsLeft: `
                            <g>
                                <g transform="translate(118, 126)">
                                    <path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/>
                                    <path d="M -6,0 C -8,-4 -3,-7 0,-4 C 3,-7 8,-4 6,0 Z" fill="#FFFFFF"/>
                                    <circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/>
                                </g>
                                <g transform="translate(148, 123)">
                                    <path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/>
                                    <path d="M -6,0 C -8,-4 -3,-7 0,-4 C 3,-7 8,-4 6,0 Z" fill="#FFFFFF"/>
                                    <circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/>
                                </g>
                            </g>
                            <g transform="translate(136, 114) rotate(-12)">
                                <polygon points="-6,-7 6,-7 8,7 -4,7" fill="url(#vc-stand-gold)" stroke="#8A5A1A" stroke-width="0.8"/>
                                <line x1="-3" y1="-6" x2="1" y2="6" stroke="#8A5A1A" stroke-width="0.6"/>
                            </g>
                            <g transform="translate(156, 124)">
                                <circle cx="0" cy="0" r="5" fill="url(#vc-blueberry-grad)"/>
                                <circle cx="-1.5" cy="-1.5" r="1.2" fill="#FFFFFF" opacity="0.85"/>
                                <polygon points="0,-1.8 0.9,-0.6 2.1,-1 1.4,0.3 1.9,1.4 0.7,0.9 0,2.1 -0.7,0.9 -1.9,1.4 -1.4,0.3 -2.1,-1 -0.9,-0.6" fill="#1A1C3B" transform="scale(0.8)"/>
                            </g>`,
                        topToppingsRight: `
                            <g>
                                <g transform="translate(212, 123)">
                                    <path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/>
                                    <path d="M -6,0 C -8,-4 -3,-7 0,-4 C 3,-7 8,-4 6,0 Z" fill="#FFFFFF"/>
                                    <circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/>
                                </g>
                                <g transform="translate(242, 126)">
                                    <path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/>
                                    <path d="M -6,0 C -8,-4 -3,-7 0,-4 C 3,-7 8,-4 6,0 Z" fill="#FFFFFF"/>
                                    <circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/>
                                </g>
                            </g>
                            <g transform="translate(224, 114) rotate(12)">
                                <polygon points="-6,-7 6,-7 8,7 -4,7" fill="url(#vc-stand-gold)" stroke="#8A5A1A" stroke-width="0.8"/>
                                <line x1="-3" y1="-6" x2="1" y2="6" stroke="#8A5A1A" stroke-width="0.6"/>
                            </g>
                            <g transform="translate(204, 124)">
                                <circle cx="0" cy="0" r="5" fill="url(#vc-blueberry-grad)"/>
                                <circle cx="-1.5" cy="-1.5" r="1.2" fill="#FFFFFF" opacity="0.85"/>
                                <polygon points="0,-1.8 0.9,-0.6 2.1,-1 1.4,0.3 1.9,1.4 0.7,0.9 0,2.1 -0.7,0.9 -1.9,1.4 -1.4,0.3 -2.1,-1 -0.9,-0.6" fill="#1A1C3B" transform="scale(0.8)"/>
                            </g>`,
                        centerpiece: `
                            <g transform="translate(180, 120)">
                                <ellipse cx="0" cy="12" rx="11" ry="4.5" fill="rgba(0,0,0,0.3)"/>
                                <path d="M -11,6 L -9,-9 L -3,1 L 0,-13 L 3,1 L 9,-9 L 11,6 Z" fill="url(#vc-stand-gold)" stroke="#8A5A1A" stroke-width="0.8"/>
                                <circle cx="-9" cy="-9" r="1.6" fill="#FFF"/><circle cx="0" cy="-13" r="2.2" fill="#FFF"/><circle cx="9" cy="-9" r="1.6" fill="#FFF"/>
                                <circle cx="0" cy="1" r="3.2" fill="#AB47BC"/>
                                <circle cx="-14" cy="5" r="3.5" fill="#3A0E4E"/>
                                <circle cx="14" cy="5" r="3.5" fill="#3A0E4E"/>
                                <ellipse cx="-15" cy="4" rx="0.8" ry="0.5" fill="#FFF" opacity="0.8"/>
                                <ellipse cx="13" cy="4" rx="0.8" ry="0.5" fill="#FFF" opacity="0.8"/>
                            </g>`,
                        sparklesLeft: `<path d="M 125,138 L 126.5,142 L 130.5,143.5 L 126.5,145 L 125,149 L 123.5,145 L 119.5,143.5 L 123.5,142 Z" fill="#FFD700" opacity="0.88"/><path d="M 166,134 L 167,137 L 170,138 L 167,139 L 166,142 L 165,139 L 162,138 L 165,137 Z" fill="#FFE082" opacity="0.95"/>`,
                        sparklesRight: `<path d="M 235,138 L 236.5,142 L 240.5,143.5 L 236.5,145 L 235,149 L 233.5,145 L 229.5,143.5 L 233.5,142 Z" fill="#FFD700" opacity="0.88"/><path d="M 194,134 L 195,137 L 198,138 L 195,139 L 194,142 L 193,139 L 190,138 L 193,137 Z" fill="#FFE082" opacity="0.95"/>`
                    },
                    C6: {
                        id: 'C6',
                        name: 'Salted Caramel Crunch',
                        standGold: { c0: '#8A5A1A', c18: '#DDA059', c42: '#FFF3D6', c65: '#D18D3A', c85: '#9E641B', c100: '#54340A', topStroke: '#DDA059', highlight: '#FFF3D6' },
                        porcelainTop: { c0: '#FFFFFF', c60: '#FFF8E7', c100: '#FFE0B2' },
                        spongeGrad: { c0: '#D7B48C', c12: '#EDD6B8', c32: '#FFF6E9', c52: '#FFFFFF', c78: '#F5E2C9', c100: '#C9A375', stroke: '#C29868' },
                        biscuitFill: { c0: '#BF6E00', c50: '#FFB300', c100: '#804400' },
                        spongeJam: '#FF8F00',
                        glazeBody: { c0: '#663300', c12: '#A85800', c38: '#E67E00', c68: '#FF9900', c88: '#B35900', c100: '#4D2600' },
                        glazePool: { c0: '#FFA726', c60: '#E65100', c100: '#7A2E00' },
                        creamRosette: { c0: '#FFFFFF', c60: '#FFF8E1', c100: '#FFE082' },
                        pearlGrad: { c0: '#FFFFFF', c28: '#FFE082', c65: '#FFB300', c100: '#8D4600' },
                        candleWax: { c0: '#FFF8E1', c35: '#FFFFFF', c70: '#FFECB3', c100: '#FFE082' },
                        cardBg: 'radial-gradient(ellipse at 50% 50%, rgba(255, 167, 38, 0.28) 0%, rgba(139, 69, 19, 0.18) 35%, transparent 68%), radial-gradient(ellipse at 50% 0%, rgba(255, 215, 0, 0.25) 0%, rgba(230, 81, 0, 0.2) 32%, transparent 65%), linear-gradient(168deg, #190e04 0%, #2e1a07 30%, #452608 60%, #211204 88%, #0f0701 100%)',
                        ledgeLeft: `
                            <g transform="translate(82, 192)"><path d="M -8,2 C -11,-4 -5,-9 0,-6 C 5,-9 11,-4 8,2 C 4,7 -4,7 -8,2 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="-1" r="1.8" fill="url(#vc-gold-pearl)"/></g>
                            <g transform="translate(98, 196) rotate(-15)"><polygon points="-6,-6 6,-6 8,6 -4,6" fill="#DDA059" stroke="#8A5A1A" stroke-width="0.8"/><line x1="-3" y1="-5" x2="1" y2="5" stroke="#8A5A1A" stroke-width="0.6"/><line x1="2" y1="-5" x2="6" y2="5" stroke="#8A5A1A" stroke-width="0.6"/></g>
                            <g transform="translate(70, 198)"><circle cx="0" cy="0" r="4.5" fill="#8A5A1A"/><ellipse cx="-1" cy="-1" rx="1.5" ry="1" fill="#FFF" opacity="0.6"/></g>`,
                        ledgeRight: `
                            <g transform="translate(278, 192)"><path d="M -8,2 C -11,-4 -5,-9 0,-6 C 5,-9 11,-4 8,2 C 4,7 -4,7 -8,2 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="-1" r="1.8" fill="url(#vc-gold-pearl)"/></g>
                            <g transform="translate(262, 196) rotate(15)"><polygon points="-6,-6 6,-6 8,6 -4,6" fill="#DDA059" stroke="#8A5A1A" stroke-width="0.8"/><line x1="-3" y1="-5" x2="1" y2="5" stroke="#8A5A1A" stroke-width="0.6"/><line x1="2" y1="-5" x2="6" y2="5" stroke="#8A5A1A" stroke-width="0.6"/></g>
                            <g transform="translate(290, 198)"><circle cx="0" cy="0" r="4.5" fill="#8A5A1A"/><ellipse cx="-1" cy="-1" rx="1.5" ry="1" fill="#FFF" opacity="0.6"/></g>`,
                        topToppingsLeft: `
                            <g><g transform="translate(118, 126)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g><g transform="translate(148, 123)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g></g>
                            <g transform="translate(136, 114) rotate(-10)"><polygon points="-6,-6 6,-6 8,6 -4,6" fill="#DDA059" stroke="#8A5A1A" stroke-width="0.8"/><line x1="-3" y1="-5" x2="1" y2="5" stroke="#8A5A1A" stroke-width="0.6"/></g>
                            <g transform="translate(158, 124)"><circle cx="0" cy="0" r="4.5" fill="#8A5A1A"/><ellipse cx="-1" cy="-1" rx="1.5" ry="1" fill="#FFF" opacity="0.6"/></g>`,
                        topToppingsRight: `
                            <g><g transform="translate(212, 123)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g><g transform="translate(242, 126)"><path d="M -9,3 C -13,-4 -6,-10 0,-7 C 6,-10 13,-4 9,3 C 5,8 -5,8 -9,3 Z" fill="url(#vc-cream-rosette)"/><circle cx="0" cy="0" r="1.5" fill="url(#vc-gold-pearl)"/></g></g>
                            <g transform="translate(224, 114) rotate(10)"><polygon points="-6,-6 6,-6 8,6 -4,6" fill="#DDA059" stroke="#8A5A1A" stroke-width="0.8"/><line x1="-3" y1="-5" x2="1" y2="5" stroke="#8A5A1A" stroke-width="0.6"/></g>
                            <g transform="translate(202, 124)"><circle cx="0" cy="0" r="4.5" fill="#8A5A1A"/><ellipse cx="-1" cy="-1" rx="1.5" ry="1" fill="#FFF" opacity="0.6"/></g>`,
                        centerpiece: `
                            <g transform="translate(180, 120)"><ellipse cx="0" cy="12" rx="10" ry="4" fill="rgba(0,0,0,0.3)"/><path d="M -10,6 L -8,-8 L -3,0 L 0,-12 L 3,0 L 8,-8 L 10,6 Z" fill="url(#vc-stand-gold)" stroke="#8A5A1A" stroke-width="0.8"/><circle cx="-8" cy="-8" r="1.5" fill="#FFF"/><circle cx="0" cy="-12" r="2" fill="#FFF"/><circle cx="8" cy="-8" r="1.5" fill="#FFF"/><circle cx="0" cy="2" r="3" fill="#DDA059"/></g>`,
                        sparklesLeft: `<path d="M 125,138 L 126.5,142 L 130.5,143.5 L 126.5,145 L 125,149 L 123.5,145 L 119.5,143.5 L 123.5,142 Z" fill="#FFA726" opacity="0.85"/><path d="M 166,134 L 167,137 L 170,138 L 167,139 L 166,142 L 165,139 L 162,138 L 165,137 Z" fill="#FFE082" opacity="0.9"/>`,
                        sparklesRight: `<path d="M 235,138 L 236.5,142 L 240.5,143.5 L 236.5,145 L 235,149 L 233.5,145 L 229.5,143.5 L 233.5,142 Z" fill="#FFA726" opacity="0.85"/><path d="M 194,134 L 195,137 L 198,138 L 195,139 L 194,142 L 193,139 L 190,138 L 193,137 Z" fill="#FFE082" opacity="0.9"/>`
                    }
                };

                let cakeId = 'C1';
                if (typeof customCakeId === 'string' && customCakeId.trim().startsWith('C')) {
                    cakeId = customCakeId.trim();
                } else if (typeof images === 'string' && images.trim().startsWith('C')) {
                    cakeId = images.trim();
                }
                if (!CAKE_THEMES[cakeId]) cakeId = 'C1';
                const theme = CAKE_THEMES[cakeId];

                const recipient = userName || 'Someone Special';
                const wishMsg = customText && customText.trim()
                    ? customText.trim()
                    : `Happy Birthday, ${recipient}!`;

                const section = d.createElement('section');
                section.id = 'magic-virtual-cake-section';
                section.className = 'vc-section';
                section.setAttribute('data-cake-id', cakeId);
                section.style.setProperty('background', theme.cardBg, 'important');

                section.innerHTML = `
                <!-- Ambient Glowing Orbs -->
                <div class="vc-orb vc-orb-1"></div>
                <div class="vc-orb vc-orb-2"></div>
                <div class="vc-orb vc-orb-3"></div>

                <!-- Twinkling Corner & Margin Stars -->
                <i class="fas fa-star vc-star" style="top:12%;left:7%;animation-delay:0s"></i>
                <i class="fas fa-star vc-star" style="top:18%;right:9%;animation-delay:0.7s;font-size:11px"></i>
                <i class="fas fa-star vc-star" style="bottom:22%;left:6%;animation-delay:1.2s;font-size:13px"></i>
                <i class="fas fa-star vc-star" style="bottom:15%;right:8%;animation-delay:0.4s;font-size:10px"></i>
                <i class="fas fa-star vc-star" style="top:48%;left:4%;animation-delay:1.6s;font-size:10px"></i>
                <i class="fas fa-star vc-star" style="top:52%;right:5%;animation-delay:1.1s;font-size:11px"></i>

                <!-- Header Title & Subtitle -->
                <div class="vc-header">
                    <h2 class="vc-title">
                        <i class="fas fa-birthday-cake" style="color:#FFD700;margin-right:8px;"></i><span class="vc-title-text">Cut the Cake</span> <span class="vc-emoji">&#129392;</span><i class="fas fa-crown" style="color:#FFD700;margin-left:8px;font-size:0.75em;vertical-align:middle;"></i>
                    </h2>
                    <p class="vc-subtitle">Tap the button to blow out the candles &amp; make a wish!</p>
                </div>

                <!-- Personalised Wish Ribbon -->
                <div class="vc-ribbon">
                    <i class="fas fa-heart vc-ribbon-icon"></i>
                    <span class="vc-ribbon-text">${wishMsg}</span>
                    <i class="fas fa-heart vc-ribbon-icon"></i>
                </div>

                <div class="vc-scene" id="vc-cake-stage">
                    <!-- Dynamic Turntable Floor Shadow with Breath Pulse -->
                    <div class="vc-turntable-shadow" id="vc-turntable-shadow"></div>

                    <!-- Gold Sparkle Dust Trail underneath pedestal as cake rolls -->
                    <div class="vc-roll-trail" id="vc-roll-trail">
                        <span class="vc-roll-sparkle-dot" style="--i:0">✨</span>
                        <span class="vc-roll-sparkle-dot" style="--i:1">⭐</span>
                        <span class="vc-roll-sparkle-dot" style="--i:2">✨</span>
                        <span class="vc-roll-sparkle-dot" style="--i:3">⭐</span>
                        <span class="vc-roll-sparkle-dot" style="--i:4">✨</span>
                    </div>

                    <!-- Vertical center red cut line & Knife -->
                    <div class="vc-cut-line" id="vc-cut-line"></div>
                    <div class="vc-knife-wrap" id="vc-knife-wrap"><i class="fas fa-utensils"></i></div>

                    <!-- SVG Vector Cake -->
                    
                    <!-- 360 Degree Continuous Rotating Cake (Vertical Center Axis Earth Spin) -->
                    <div class="vc-cake-rotator" id="vc-cake-rotator">
<svg class="vc-cake-svg" viewBox="0 0 360 325" xmlns="http://www.w3.org/2000/svg">
                        <defs>
                            <!-- Stand Gold Gradient -->
                            <linearGradient id="vc-stand-gold" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stop-color="${theme.standGold.c0}"/>
                                <stop offset="18%" stop-color="${theme.standGold.c18}"/>
                                <stop offset="42%" stop-color="${theme.standGold.c42}"/>
                                <stop offset="65%" stop-color="${theme.standGold.c65}"/>
                                <stop offset="85%" stop-color="${theme.standGold.c85}"/>
                                <stop offset="100%" stop-color="${theme.standGold.c100}"/>
                            </linearGradient>

                            <linearGradient id="vc-stand-gold-v" x1="0%" y1="0%" x2="0%" y2="100%">
                                <stop offset="0%" stop-color="${theme.standGold.highlight}"/>
                                <stop offset="50%" stop-color="${theme.standGold.c18}"/>
                                <stop offset="100%" stop-color="${theme.standGold.c100}"/>
                            </linearGradient>

                            <!-- Fine Porcelain Platter Top -->
                            <linearGradient id="vc-porcelain-top" x1="0%" y1="0%" x2="0%" y2="100%">
                                <stop offset="0%" stop-color="${theme.porcelainTop.c0}"/>
                                <stop offset="60%" stop-color="${theme.porcelainTop.c60}"/>
                                <stop offset="100%" stop-color="${theme.porcelainTop.c100}"/>
                            </linearGradient>

                            <!-- Sponge Cylindrical 3D Shading -->
                            <linearGradient id="vc-sponge-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stop-color="${theme.spongeGrad.c0}"/>
                                <stop offset="12%" stop-color="${theme.spongeGrad.c12}"/>
                                <stop offset="32%" stop-color="${theme.spongeGrad.c32}"/>
                                <stop offset="52%" stop-color="${theme.spongeGrad.c52}"/>
                                <stop offset="78%" stop-color="${theme.spongeGrad.c78}"/>
                                <stop offset="100%" stop-color="${theme.spongeGrad.c100}"/>
                            </linearGradient>

                            <!-- Biscuit Sponge Filling -->
                            <linearGradient id="vc-biscuit-fill" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stop-color="${theme.biscuitFill.c0}"/>
                                <stop offset="50%" stop-color="${theme.biscuitFill.c50}"/>
                                <stop offset="100%" stop-color="${theme.biscuitFill.c100}"/>
                            </linearGradient>

                            <!-- Mirror Glaze (Body & Drips) -->
                            <linearGradient id="vc-glaze-body" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stop-color="${theme.glazeBody.c0}"/>
                                <stop offset="12%" stop-color="${theme.glazeBody.c12}"/>
                                <stop offset="38%" stop-color="${theme.glazeBody.c38}"/>
                                <stop offset="68%" stop-color="${theme.glazeBody.c68}"/>
                                <stop offset="88%" stop-color="${theme.glazeBody.c88}"/>
                                <stop offset="100%" stop-color="${theme.glazeBody.c100}"/>
                            </linearGradient>

                            <!-- Glaze Pool on Top Surface -->
                            <radialGradient id="vc-glaze-pool" cx="50%" cy="40%" r="60%">
                                <stop offset="0%" stop-color="${theme.glazePool.c0}"/>
                                <stop offset="60%" stop-color="${theme.glazePool.c60}"/>
                                <stop offset="100%" stop-color="${theme.glazePool.c100}"/>
                            </radialGradient>

                            <!-- Fresh Glazed Strawberry Gradient -->
                            <radialGradient id="vc-berry-grad" cx="38%" cy="28%" r="68%">
                                <stop offset="0%" stop-color="#FF6B7A"/>
                                <stop offset="30%" stop-color="#FF1744"/>
                                <stop offset="72%" stop-color="#D50000"/>
                                <stop offset="100%" stop-color="#550015"/>
                            </radialGradient>

                            <!-- Indigo Blueberry Gradient -->
                            <radialGradient id="vc-blueberry-grad" cx="35%" cy="30%" r="68%">
                                <stop offset="0%" stop-color="#7986CB"/>
                                <stop offset="40%" stop-color="#303F9F"/>
                                <stop offset="80%" stop-color="#1A237E"/>
                                <stop offset="100%" stop-color="#0A0E32"/>
                            </radialGradient>

                            <!-- Calyx Leaf Gradient -->
                            <linearGradient id="vc-leaf-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stop-color="#81C784"/>
                                <stop offset="50%" stop-color="#388E3C"/>
                                <stop offset="100%" stop-color="#1B5E20"/>
                            </linearGradient>

                            <!-- Chantilly Cream Rosette Gradient -->
                            <linearGradient id="vc-cream-rosette" x1="0%" y1="0%" x2="0%" y2="100%">
                                <stop offset="0%" stop-color="${theme.creamRosette.c0}"/>
                                <stop offset="60%" stop-color="${theme.creamRosette.c60}"/>
                                <stop offset="100%" stop-color="${theme.creamRosette.c100}"/>
                            </linearGradient>

                            <!-- 3D Pearl / Dragee Bead -->
                            <radialGradient id="vc-gold-pearl" cx="32%" cy="28%" r="68%">
                                <stop offset="0%" stop-color="${theme.pearlGrad.c0}"/>
                                <stop offset="28%" stop-color="${theme.pearlGrad.c28}"/>
                                <stop offset="65%" stop-color="${theme.pearlGrad.c65}"/>
                                <stop offset="100%" stop-color="${theme.pearlGrad.c100}"/>
                            </radialGradient>

                            <!-- Candle Wax Cylinder -->
                            <linearGradient id="vc-candle-wax" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stop-color="${theme.candleWax.c0}"/>
                                <stop offset="35%" stop-color="${theme.candleWax.c35}"/>
                                <stop offset="70%" stop-color="${theme.candleWax.c70}"/>
                                <stop offset="100%" stop-color="${theme.candleWax.c100}"/>
                            </linearGradient>

                            <!-- Multi-tone Candle Flame Core Fallback -->
                            <radialGradient id="vc-flame-core" cx="50%" cy="75%" r="68%">
                                <stop offset="0%" stop-color="#FFFFFF"/>
                                <stop offset="22%" stop-color="#FFF9C4"/>
                                <stop offset="52%" stop-color="#FFCA28"/>
                                <stop offset="78%" stop-color="#FF9100"/>
                                <stop offset="100%" stop-color="#FF3D00"/>
                            </radialGradient>

                            <!-- Layered Radiant Candle Flame Gradients -->
                            <radialGradient id="vc-flame-outer" cx="50%" cy="65%" r="60%">
                                <stop offset="0%" stop-color="#FFF9C4"/>
                                <stop offset="25%" stop-color="#FFD54F"/>
                                <stop offset="55%" stop-color="#FF9100"/>
                                <stop offset="85%" stop-color="#FF3D00"/>
                                <stop offset="100%" stop-color="#D50000" stop-opacity="0.95"/>
                            </radialGradient>

                            <linearGradient id="vc-flame-inner" x1="0%" y1="100%" x2="0%" y2="0%">
                                <stop offset="0%" stop-color="#FF9100"/>
                                <stop offset="35%" stop-color="#FFD54F"/>
                                <stop offset="75%" stop-color="#FFF9C4"/>
                                <stop offset="100%" stop-color="#FFFFFF"/>
                            </linearGradient>

                            <radialGradient id="vc-ambient-candlelight" cx="50%" cy="50%" r="50%">
                                <stop offset="0%" stop-color="#FFE082" stop-opacity="0.55"/>
                                <stop offset="35%" stop-color="#FF9100" stop-opacity="0.25"/>
                                <stop offset="70%" stop-color="#FF3D00" stop-opacity="0.06"/>
                                <stop offset="100%" stop-color="#FF3D00" stop-opacity="0"/>
                            </radialGradient>

                            <filter id="vc-ambient-glow-blur" x="-30%" y="-30%" width="160%" height="160%">
                                <feGaussianBlur stdDeviation="16"/>
                            </filter>

                            <filter id="vc-flame-glow" x="-80%" y="-80%" width="260%" height="260%">
                                <feGaussianBlur stdDeviation="3" result="blur"/>
                                <feMerge>
                                    <feMergeNode in="blur"/>
                                    <feMergeNode in="SourceGraphic"/>
                                </feMerge>
                            </filter>

                            <filter id="vc-shadow-blur" x="-20%" y="-20%" width="140%" height="140%">
                                <feGaussianBlur stdDeviation="4"/>
                            </filter>

                            <clipPath id="vc-cut-clip-left">
                                <rect x="-100" y="0" width="282" height="360"/>
                            </clipPath>
                            <clipPath id="vc-cut-clip-right">
                                <rect x="178" y="0" width="282" height="360"/>
                            </clipPath>
                        </defs>

                        <!-- Ambient Candlelight Illumination across the top of the cake -->
                        <ellipse cx="180" cy="108" rx="150" ry="65" fill="url(#vc-ambient-candlelight)" filter="url(#vc-ambient-glow-blur)" class="vc-ambient-candlelight-glow"/>

                        <!-- ================= BASE PEDESTAL STAND (Static) ================= -->
                        <g class="vc-stand">
                            <!-- Soft Contact Shadow on Table Surface -->
                            <ellipse cx="180" cy="312" rx="146" ry="10" fill="rgba(0,0,0,0.35)" filter="url(#vc-shadow-blur)"/>
                            <!-- Pedestal Base Foot Gold -->
                            <ellipse cx="180" cy="305" rx="72" ry="11" fill="url(#vc-stand-gold)"/>
                            <ellipse cx="180" cy="303" rx="66" ry="9" fill="url(#vc-stand-gold-v)"/>
                            <ellipse cx="180" cy="301" rx="58" ry="6" fill="${theme.standGold.highlight}" opacity="0.4"/>
                            <!-- Fluted Pedestal Stem -->
                            <path d="M 166,270 C 166,285 160,296 156,303 L 204,303 C 200,296 194,285 194,270 Z" fill="url(#vc-stand-gold)"/>
                            <path d="M 176,270 C 176,285 174,296 172,303 L 188,303 C 186,296 184,285 184,270 Z" fill="${theme.standGold.highlight}" opacity="0.45"/>
                            <!-- Platter Rim Base Collar -->
                            <ellipse cx="180" cy="272" rx="158" ry="17" fill="url(#vc-stand-gold)"/>
                            <!-- Beveled Porcelain Platter Top -->
                            <ellipse cx="180" cy="269" rx="152" ry="15" fill="url(#vc-porcelain-top)" stroke="${theme.standGold.topStroke}" stroke-width="1.8"/>
                            <!-- Platter Inner Ambient Occlusion Shadow under Cake -->
                            <ellipse cx="180" cy="264" rx="126" ry="10" fill="rgba(0, 0, 0, 0.28)"/>
                        </g>

                        <!-- ================= LEFT HALF (Transforms on Cut) ================= -->
                        <g class="vc-half vc-left" clip-path="url(#vc-cut-clip-left)">
                            <!-- --- BOTTOM TIER (Tier 1) --- -->
                            <!-- Tier 1 Body (Cylindrical 3D Shading) -->
                            <path d="M 60,195 L 60,258 C 60,274 300,274 300,258 L 300,195 Z" fill="url(#vc-sponge-grad)" stroke="${theme.spongeGrad.stroke}" stroke-width="0.8"/>
                            <!-- Tier 1 Baked Sponge Cake Layer Divider -->
                            <path d="M 60,227 C 120,242 240,242 300,227 L 300,231 C 240,246 120,246 60,231 Z" fill="url(#vc-biscuit-fill)" opacity="0.85"/>
                            <path d="M 60,231 C 120,246 240,246 300,231 L 300,234 C 240,249 120,249 60,234 Z" fill="${theme.spongeJam}" opacity="0.9"/>
                            <!-- Tier 1 Top Surface -->
                            <ellipse cx="180" cy="195" rx="120" ry="18" fill="${theme.spongeGrad.c32 || '#FFF9F2'}"/>

                            <!-- Tier 1 Shadow Under Drips -->
                            <path d="M 60,197 C 63,210 67,226 74,226 C 80,226 83,212 87,204 C 90,201 93,201 96,204 C 100,214 105,240 114,240 C 122,240 126,216 130,205 C 133,202 137,202 140,205 C 144,213 148,228 155,228 C 161,228 164,215 168,206 C 171,203 175,203 178,206 C 182,216 187,244 195,244 C 203,244 207,218 211,206 C 214,203 218,203 221,206 C 225,214 229,230 236,230 C 242,230 245,216 249,205 C 252,202 256,202 259,205 C 263,214 268,238 276,238 C 283,238 287,217 291,204 C 294,201 297,202 300,197 C 240,215 120,215 60,197 Z" fill="rgba(0, 0, 0, 0.22)"/>

                            <!-- Tier 1 Luscious Organic Drips -->
                            <path d="M 60,195 C 63,208 67,224 74,224 C 80,224 83,210 87,202 C 90,199 93,199 96,202 C 100,212 105,238 114,238 C 122,238 126,214 130,203 C 133,200 137,200 140,203 C 144,211 148,226 155,226 C 161,226 164,213 168,204 C 171,201 175,201 178,204 C 182,214 187,242 195,242 C 203,242 207,216 211,204 C 214,201 218,201 221,204 C 225,212 229,228 236,228 C 242,228 245,214 249,203 C 252,200 256,200 259,203 C 263,212 268,236 276,236 C 283,236 287,215 291,202 C 294,199 297,200 300,195 C 240,213 120,213 60,195 Z" fill="url(#vc-glaze-body)"/>

                            <!-- Tier 1 Drip Bulbs Glossy Specular Highlights -->
                            <ellipse cx="74" cy="221" rx="3.5" ry="1.8" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="114" cy="235" rx="4.2" ry="2" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="155" cy="223" rx="3.8" ry="1.8" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="195" cy="239" rx="4.5" ry="2.2" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="236" cy="225" rx="3.8" ry="1.8" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="276" cy="233" rx="4" ry="2" fill="rgba(255,255,255,0.75)"/>

                            <!-- Tier 1 Base Pearl Dragees Border -->
                            <g>
                                <ellipse cx="66" cy="261" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="80" cy="265" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="97" cy="268" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="116" cy="270" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="136" cy="272" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="157" cy="273" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="180" cy="273" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="203" cy="273" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="224" cy="272" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="244" cy="270" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="263" cy="268" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="280" cy="265" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="294" cy="261" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/>
                                <circle cx="66" cy="258" r="4.6" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="80" cy="262" r="4.8" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="97" cy="265" r="5" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="116" cy="267" r="5" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="136" cy="269" r="5.2" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="157" cy="270" r="5.2" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="180" cy="270" r="5.2" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="203" cy="270" r="5.2" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="224" cy="269" r="5.2" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="244" cy="267" r="5" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="263" cy="265" r="5" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="280" cy="262" r="4.8" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="294" cy="258" r="4.6" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                            </g>

                            <!-- --- Tier 1 Ledge Decorations (Left Side) --- -->
                            ${theme.ledgeLeft}

                            <!-- Ambient Shadow Cast by Top Tier onto Bottom Tier Top -->
                            <ellipse cx="180" cy="194" rx="82" ry="12" fill="rgba(0, 0, 0, 0.35)"/>

                            <!-- --- TOP TIER (Tier 2) --- -->
                            <!-- Tier 2 Body (Cylindrical 3D Shading) -->
                            <path d="M 100,132 L 100,192 C 100,205 260,205 260,192 L 260,132 Z" fill="url(#vc-sponge-grad)" stroke="${theme.spongeGrad.stroke}" stroke-width="0.8"/>
                            <!-- Tier 2 Sponge Layer Divider -->
                            <path d="M 100,158 C 140,169 220,169 260,158 L 260,161 C 220,172 140,172 100,161 Z" fill="url(#vc-biscuit-fill)" opacity="0.85"/>
                            <path d="M 100,161 C 140,172 220,172 260,161 L 260,163 C 220,174 140,174 100,163 Z" fill="${theme.spongeJam}" opacity="0.9"/>
                            <!-- Tier 2 Top Surface with Mirror Glaze Pool -->
                            <ellipse cx="180" cy="132" rx="80" ry="14" fill="url(#vc-glaze-pool)"/>
                            <!-- Specular Mirror Gloss Sheen -->
                            <ellipse cx="170" cy="129" rx="55" ry="6.5" fill="rgba(255,255,255,0.4)"/>
                            <!-- Warm Candlelight Reflections in Glaze Pool -->
                            <ellipse cx="118" cy="130" rx="9" ry="2.2" fill="#FFE082" opacity="0.6"/>
                            <ellipse cx="148" cy="131" rx="10" ry="2.4" fill="#FFE082" opacity="0.65"/>
                            <ellipse cx="180" cy="132" rx="11" ry="2.6" fill="#FFF9C4" opacity="0.7"/>

                            <!-- Tier 2 Shadow Under Drips -->
                            <path d="M 100,134 C 102,144 106,157 112,157 C 117,157 119,144 122,138 C 125,136 128,136 130,138 C 133,146 136,170 143,170 C 149,170 152,148 156,139 C 159,137 162,137 165,139 C 168,145 171,154 176,154 C 180,154 183,145 186,139 C 189,137 192,137 195,139 C 198,147 202,167 208,167 C 214,167 217,149 221,139 C 224,137 227,137 230,139 C 233,145 236,156 241,156 C 246,156 249,146 252,138 C 255,136 258,137 260,134 C 220,148 140,148 100,134 Z" fill="rgba(0, 0, 0, 0.25)"/>

                            <!-- Tier 2 Organic Drips -->
                            <path d="M 100,132 C 102,142 106,155 112,155 C 117,155 119,142 122,136 C 125,134 128,134 130,136 C 133,144 136,168 143,168 C 149,168 152,146 156,137 C 159,135 162,135 165,137 C 168,143 171,152 176,152 C 180,152 183,143 186,137 C 189,135 192,135 195,137 C 198,145 202,165 208,165 C 214,165 217,147 221,137 C 224,135 227,135 230,137 C 233,143 236,154 241,154 C 246,154 249,144 252,136 C 255,134 258,135 260,132 C 220,146 140,146 100,132 Z" fill="url(#vc-glaze-body)"/>

                            <!-- Tier 2 Drip Bulbs Specular Gloss Highlights -->
                            <ellipse cx="112" cy="152" rx="3.5" ry="1.8" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="143" cy="165" rx="4.2" ry="2" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="176" cy="149" rx="3.6" ry="1.8" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="208" cy="162" rx="4.2" ry="2" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="241" cy="151" rx="3.5" ry="1.8" fill="rgba(255,255,255,0.75)"/>

                            <!-- --- TOP TIER GOURMET TOPPINGS (Left Side & Center) --- -->
                            ${theme.topToppingsLeft}
                            ${theme.centerpiece}
                            ${theme.sparklesLeft}

                            <!-- --- CANDLES 0 & 1 (Left Half) --- -->
                            <!-- Candle 0 (x=118) -->
                            <g id="vc-candle-0" class="vc-candle-group" transform="translate(118, 84)">
                                <ellipse cx="0" cy="44" rx="5.5" ry="2.2" fill="url(#vc-stand-gold)"/>
                                <rect x="-4" y="0" width="8" height="44" rx="2.5" fill="url(#vc-candle-wax)"/>
                                <path d="M -4,8 L 4,15 M -4,18 L 4,25 M -4,28 L 4,35" stroke="url(#vc-stand-gold)" stroke-width="2.6" stroke-linecap="round"/>
                                <path d="M 0,0 L 0,-6" stroke="#2B1810" stroke-width="1.6" stroke-linecap="round"/>
                                <circle cx="0" cy="-5" r="1.3" fill="#FF3D00"/>
                                <g id="vc-flame-0" class="vc-flame-item vc-flame-item-1">
                                    <path d="M 0,-5 C -6.2,-13 -5.2,-23 0,-32 C 5.2,-23 6.2,-13 0,-5 Z" fill="url(#vc-flame-outer)" filter="url(#vc-flame-glow)"/>
                                    <path d="M 0,-6 C -3.8,-13 -3.2,-21 0,-27 C 3.2,-21 3.8,-13 0,-6 Z" fill="url(#vc-flame-inner)"/>
                                    <ellipse cx="0" cy="-14" rx="1.8" ry="6.5" fill="#FFFFFF" opacity="0.98"/>
                                    <ellipse cx="0" cy="-6" rx="2" ry="1.2" fill="#2979FF" opacity="0.6"/>
                                </g>
                                <circle id="vc-smoke-0" class="vc-smoke-item" cx="0" cy="-22" r="5" fill="rgba(255,255,255,0.75)" style="display:none;opacity:0;" />
                            </g>

                            <!-- Candle 1 (x=148) -->
                            <g id="vc-candle-1" class="vc-candle-group" transform="translate(148, 77)">
                                <ellipse cx="0" cy="48" rx="5.5" ry="2.2" fill="url(#vc-stand-gold)"/>
                                <rect x="-4" y="0" width="8" height="48" rx="2.5" fill="url(#vc-candle-wax)"/>
                                <path d="M -4,8 L 4,15 M -4,18 L 4,25 M -4,28 L 4,35 M -4,38 L 4,45" stroke="url(#vc-stand-gold)" stroke-width="2.6" stroke-linecap="round"/>
                                <path d="M 0,0 L 0,-6" stroke="#2B1810" stroke-width="1.6" stroke-linecap="round"/>
                                <circle cx="0" cy="-5" r="1.3" fill="#FF3D00"/>
                                <g id="vc-flame-1" class="vc-flame-item vc-flame-item-2">
                                    <path d="M 0,-5 C -6.5,-13 -5.5,-23 0,-33 C 5.5,-23 6.5,-13 0,-5 Z" fill="url(#vc-flame-outer)" filter="url(#vc-flame-glow)"/>
                                    <path d="M 0,-6 C -4,-13 -3.4,-21 0,-28 C 3.4,-21 4,-13 0,-6 Z" fill="url(#vc-flame-inner)"/>
                                    <ellipse cx="0" cy="-14" rx="2" ry="7" fill="#FFFFFF" opacity="0.98"/>
                                    <ellipse cx="0" cy="-6" rx="2.2" ry="1.2" fill="#2979FF" opacity="0.6"/>
                                </g>
                                <circle id="vc-smoke-1" class="vc-smoke-item" cx="0" cy="-22" r="5" fill="rgba(255,255,255,0.75)" style="display:none;opacity:0;" />
                            </g>
                        </g>

                        <!-- ================= RIGHT HALF (Transforms on Cut) ================= -->
                        <g class="vc-half vc-right" clip-path="url(#vc-cut-clip-right)">
                            <!-- --- BOTTOM TIER (Tier 1) --- -->
                            <path d="M 60,195 L 60,258 C 60,274 300,274 300,258 L 300,195 Z" fill="url(#vc-sponge-grad)" stroke="${theme.spongeGrad.stroke}" stroke-width="0.8"/>
                            <path d="M 60,227 C 120,242 240,242 300,227 L 300,231 C 240,246 120,246 60,231 Z" fill="url(#vc-biscuit-fill)" opacity="0.85"/>
                            <path d="M 60,231 C 120,246 240,246 300,231 L 300,234 C 240,249 120,249 60,234 Z" fill="${theme.spongeJam}" opacity="0.9"/>
                            <ellipse cx="180" cy="195" rx="120" ry="18" fill="${theme.spongeGrad.c32 || '#FFF9F2'}"/>

                            <path d="M 60,197 C 63,210 67,226 74,226 C 80,226 83,212 87,204 C 90,201 93,201 96,204 C 100,214 105,240 114,240 C 122,240 126,216 130,205 C 133,202 137,202 140,205 C 144,213 148,228 155,228 C 161,228 164,215 168,206 C 171,203 175,203 178,206 C 182,216 187,244 195,244 C 203,244 207,218 211,206 C 214,203 218,203 221,206 C 225,214 229,230 236,230 C 242,230 245,216 249,205 C 252,202 256,202 259,205 C 263,214 268,238 276,238 C 283,238 287,217 291,204 C 294,201 297,202 300,197 C 240,215 120,215 60,197 Z" fill="rgba(0, 0, 0, 0.22)"/>

                            <path d="M 60,195 C 63,208 67,224 74,224 C 80,224 83,210 87,202 C 90,199 93,199 96,202 C 100,212 105,238 114,238 C 122,238 126,214 130,203 C 133,200 137,200 140,203 C 144,211 148,226 155,226 C 161,226 164,213 168,204 C 171,201 175,201 178,204 C 182,214 187,242 195,242 C 203,242 207,216 211,204 C 214,201 218,201 221,204 C 225,212 229,228 236,228 C 242,228 245,214 249,203 C 252,200 256,200 259,203 C 263,212 268,236 276,236 C 283,236 287,215 291,202 C 294,199 297,200 300,195 C 240,213 120,213 60,195 Z" fill="url(#vc-glaze-body)"/>

                            <ellipse cx="74" cy="221" rx="3.5" ry="1.8" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="114" cy="235" rx="4.2" ry="2" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="155" cy="223" rx="3.8" ry="1.8" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="195" cy="239" rx="4.5" ry="2.2" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="236" cy="225" rx="3.8" ry="1.8" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="276" cy="233" rx="4" ry="2" fill="rgba(255,255,255,0.75)"/>

                            <!-- Pearl Drop Shadows & Pearls (Right Half) -->
                            <g>
                                <ellipse cx="66" cy="261" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="80" cy="265" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="97" cy="268" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="116" cy="270" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="136" cy="272" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="157" cy="273" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="180" cy="273" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="203" cy="273" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="224" cy="272" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="244" cy="270" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="263" cy="268" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="280" cy="265" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/><ellipse cx="294" cy="261" rx="4.5" ry="3.5" fill="rgba(0,0,0,0.18)"/>
                                <circle cx="66" cy="258" r="4.6" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="80" cy="262" r="4.8" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="97" cy="265" r="5" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="116" cy="267" r="5" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="136" cy="269" r="5.2" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="157" cy="270" r="5.2" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="180" cy="270" r="5.2" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="203" cy="270" r="5.2" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="224" cy="269" r="5.2" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="244" cy="267" r="5" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="263" cy="265" r="5" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="280" cy="262" r="4.8" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                                <circle cx="294" cy="258" r="4.6" fill="url(#vc-gold-pearl)" stroke="#FFFFFF" stroke-width="0.6"/>
                            </g>

                            <!-- --- Tier 1 Ledge Decorations (Right Side) --- -->
                            ${theme.ledgeRight}

                            <!-- Ambient Shadow Under Top Tier -->
                            <ellipse cx="180" cy="194" rx="82" ry="12" fill="rgba(0, 0, 0, 0.35)"/>

                            <!-- --- TOP TIER (Tier 2) --- -->
                            <path d="M 100,132 L 100,192 C 100,205 260,205 260,192 L 260,132 Z" fill="url(#vc-sponge-grad)" stroke="${theme.spongeGrad.stroke}" stroke-width="0.8"/>
                            <path d="M 100,158 C 140,169 220,169 260,158 L 260,161 C 220,172 140,172 100,161 Z" fill="url(#vc-biscuit-fill)" opacity="0.85"/>
                            <path d="M 100,161 C 140,172 220,172 260,161 L 260,163 C 220,174 140,174 100,163 Z" fill="${theme.spongeJam}" opacity="0.9"/>
                            <ellipse cx="180" cy="132" rx="80" ry="14" fill="url(#vc-glaze-pool)"/>
                            <ellipse cx="170" cy="129" rx="55" ry="6.5" fill="rgba(255,255,255,0.4)"/>
                            <!-- Warm Candlelight Reflections in Glaze Pool -->
                            <ellipse cx="180" cy="132" rx="11" ry="2.6" fill="#FFF9C4" opacity="0.7"/>
                            <ellipse cx="212" cy="131" rx="10" ry="2.4" fill="#FFE082" opacity="0.65"/>
                            <ellipse cx="242" cy="130" rx="9" ry="2.2" fill="#FFE082" opacity="0.6"/>

                            <path d="M 100,134 C 102,144 106,157 112,157 C 117,157 119,144 122,138 C 125,136 128,136 130,138 C 133,146 136,170 143,170 C 149,170 152,148 156,139 C 159,137 162,137 165,139 C 168,145 171,154 176,154 C 180,154 183,145 186,139 C 189,137 192,137 195,139 C 198,147 202,167 208,167 C 214,167 217,149 221,139 C 224,137 227,137 230,139 C 233,145 236,156 241,156 C 246,156 249,146 252,138 C 255,136 258,137 260,134 C 220,148 140,148 100,134 Z" fill="rgba(0, 0, 0, 0.25)"/>

                            <path d="M 100,132 C 102,142 106,155 112,155 C 117,155 119,142 122,136 C 125,134 128,134 130,136 C 133,144 136,168 143,168 C 149,168 152,146 156,137 C 159,135 162,135 165,137 C 168,143 171,152 176,152 C 180,152 183,143 186,137 C 189,135 192,135 195,137 C 198,145 202,165 208,165 C 214,165 217,147 221,137 C 224,135 227,135 230,137 C 233,143 236,154 241,154 C 246,154 249,144 252,136 C 255,134 258,135 260,132 C 220,146 140,146 100,132 Z" fill="url(#vc-glaze-body)"/>

                            <ellipse cx="112" cy="152" rx="3.5" ry="1.8" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="143" cy="165" rx="4.2" ry="2" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="176" cy="149" rx="3.6" ry="1.8" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="208" cy="162" rx="4.2" ry="2" fill="rgba(255,255,255,0.75)"/>
                            <ellipse cx="241" cy="151" rx="3.5" ry="1.8" fill="rgba(255,255,255,0.75)"/>

                            <!-- --- TOP TIER GOURMET TOPPINGS (Right Side & Center) --- -->
                            ${theme.topToppingsRight}
                            ${theme.centerpiece}
                            ${theme.sparklesRight}

                            <!-- --- CANDLES 3 & 4 (Right Half) --- -->
                            <!-- Candle 3 (x=212) -->
                            <g id="vc-candle-3" class="vc-candle-group" transform="translate(212, 77)">
                                <ellipse cx="0" cy="48" rx="5.5" ry="2.2" fill="url(#vc-stand-gold)"/>
                                <rect x="-4" y="0" width="8" height="48" rx="2.5" fill="url(#vc-candle-wax)"/>
                                <path d="M -4,8 L 4,15 M -4,18 L 4,25 M -4,28 L 4,35 M -4,38 L 4,45" stroke="url(#vc-stand-gold)" stroke-width="2.6" stroke-linecap="round"/>
                                <path d="M 0,0 L 0,-6" stroke="#2B1810" stroke-width="1.6" stroke-linecap="round"/>
                                <circle cx="0" cy="-5" r="1.3" fill="#FF3D00"/>
                                <g id="vc-flame-3" class="vc-flame-item vc-flame-item-4">
                                    <path d="M 0,-5 C -6.5,-13 -5.5,-23 0,-33 C 5.5,-23 6.5,-13 0,-5 Z" fill="url(#vc-flame-outer)" filter="url(#vc-flame-glow)"/>
                                    <path d="M 0,-6 C -4,-13 -3.4,-21 0,-28 C 3.4,-21 4,-13 0,-6 Z" fill="url(#vc-flame-inner)"/>
                                    <ellipse cx="0" cy="-14" rx="2" ry="7" fill="#FFFFFF" opacity="0.98"/>
                                    <ellipse cx="0" cy="-6" rx="2.2" ry="1.2" fill="#2979FF" opacity="0.6"/>
                                </g>
                                <circle id="vc-smoke-3" class="vc-smoke-item" cx="0" cy="-22" r="5" fill="rgba(255,255,255,0.75)" style="display:none;opacity:0;" />
                            </g>

                            <!-- Candle 4 (x=242) -->
                            <g id="vc-candle-4" class="vc-candle-group" transform="translate(242, 84)">
                                <ellipse cx="0" cy="44" rx="5.5" ry="2.2" fill="url(#vc-stand-gold)"/>
                                <rect x="-4" y="0" width="8" height="44" rx="2.5" fill="url(#vc-candle-wax)"/>
                                <path d="M -4,8 L 4,15 M -4,18 L 4,25 M -4,28 L 4,35" stroke="url(#vc-stand-gold)" stroke-width="2.6" stroke-linecap="round"/>
                                <path d="M 0,0 L 0,-6" stroke="#2B1810" stroke-width="1.6" stroke-linecap="round"/>
                                <circle cx="0" cy="-5" r="1.3" fill="#FF3D00"/>
                                <g id="vc-flame-4" class="vc-flame-item vc-flame-item-5">
                                    <path d="M 0,-5 C -6.2,-13 -5.2,-23 0,-32 C 5.2,-23 6.2,-13 0,-5 Z" fill="url(#vc-flame-outer)" filter="url(#vc-flame-glow)"/>
                                    <path d="M 0,-6 C -3.8,-13 -3.2,-21 0,-27 C 3.2,-21 3.8,-13 0,-6 Z" fill="url(#vc-flame-inner)"/>
                                    <ellipse cx="0" cy="-14" rx="1.8" ry="6.5" fill="#FFFFFF" opacity="0.98"/>
                                    <ellipse cx="0" cy="-6" rx="2" ry="1.2" fill="#2979FF" opacity="0.6"/>
                                </g>
                                <circle id="vc-smoke-4" class="vc-smoke-item" cx="0" cy="-22" r="5" fill="rgba(255,255,255,0.75)" style="display:none;opacity:0;" />
                            </g>
                        </g>

                        <!-- ================= CENTERPIECE CANDLE 2 (Center X=180, vanishes cleanly on cut) ================= -->
                        <g id="vc-candle-2" class="vc-candle-group" transform="translate(180, 70)">
                            <ellipse cx="0" cy="52" rx="5.5" ry="2.2" fill="url(#vc-stand-gold)"/>
                            <rect x="-4" y="0" width="8" height="52" rx="2.5" fill="url(#vc-candle-wax)"/>
                            <path d="M -4,8 L 4,15 M -4,18 L 4,25 M -4,28 L 4,35 M -4,38 L 4,45" stroke="url(#vc-stand-gold)" stroke-width="2.6" stroke-linecap="round"/>
                            <path d="M 0,0 L 0,-6" stroke="#2B1810" stroke-width="1.6" stroke-linecap="round"/>
                            <circle cx="0" cy="-5" r="1.3" fill="#FF3D00"/>
                            <g id="vc-flame-2" class="vc-flame-item vc-flame-item-3">
                                <path d="M 0,-5 C -7,-14 -5.8,-25 0,-35 C 5.8,-25 7,-14 0,-5 Z" fill="url(#vc-flame-outer)" filter="url(#vc-flame-glow)"/>
                                <path d="M 0,-6 C -4.4,-14 -3.6,-22 0,-30 C 3.6,-22 4.4,-14 0,-6 Z" fill="url(#vc-flame-inner)"/>
                                <ellipse cx="0" cy="-15" rx="2.2" ry="7.5" fill="#FFFFFF" opacity="0.98"/>
                                <ellipse cx="0" cy="-6" rx="2.4" ry="1.3" fill="#2979FF" opacity="0.6"/>
                            </g>
                            <circle id="vc-smoke-2" class="vc-smoke-item" cx="0" cy="-22" r="5" fill="rgba(255,255,255,0.75)" style="display:none;opacity:0;" />
                        </g>
                    </svg>
                    </div>
                </div>

                <!-- Blow & Cut Button -->
                <div class="vc-btn-wrap" style="margin-top: 16px;">
                    <button class="vc-btn" id="vc-blow-btn" type="button">
                        <i class="fas fa-wind"></i>
                        <span>Blow Candles &amp; Cut Cake!</span>
                    </button>
                </div>

                <!-- Wish Card -->
                <div class="vc-wish-card" id="vc-wish-card">
                    <h3 class="vc-wish-title"><i class="fas fa-star" style="color:#FFD700;"></i> Make a Wish! <i class="fas fa-star" style="color:#FFD700;"></i></h3>
                    <p class="vc-wish-desc">May all your dreams and sweetest wishes come true this year! 🌟🎂</p>
                </div>

                <!-- Cake Slices Sharing -->
                <div class="vc-slices-wrapper" id="vc-slices-wrapper">
                    <h3 class="vc-slices-heading"><i class="fas fa-utensils" style="color:#FFE082;"></i> Here is your Cake Slice Sharing! 🍰</h3>
                    <p class="vc-slices-sub">Tap any slice to take a bite!</p>
                    <div class="vc-slices-grid">
                        <div class="vc-slice-card">
                            <div class="vc-slice-graphic">🍰🍓</div>
                            <div class="vc-slice-badge">FOR YOU</div>
                            <div class="vc-slice-label">Here is a slice for <strong>You</strong>! 😋</div>
                            <div class="vc-slice-toast">Yum! Delicious! 😋</div>
                        </div>
                        <div class="vc-slice-card">
                            <div class="vc-slice-graphic">🍰🍒</div>
                            <div class="vc-slice-badge">FOR ME</div>
                            <div class="vc-slice-label">Here is a slice for <strong>Me</strong>! 🎂</div>
                            <div class="vc-slice-toast">Save me a bite! 🎂</div>
                        </div>
                        <div class="vc-slice-card">
                            <div class="vc-slice-graphic">🍰🌟</div>
                            <div class="vc-slice-badge">FOR EVERYONE</div>
                            <div class="vc-slice-label">A big slice for <strong>Everyone</strong>! 🎉</div>
                            <div class="vc-slice-toast">Party Time! 🎉</div>
                        </div>
                        <div class="vc-slice-card">
                            <div class="vc-slice-graphic">🍰💖</div>
                            <div class="vc-slice-badge">EXTRA SLICE</div>
                            <div class="vc-slice-label">An extra slice of <strong>Love</strong>! 💕</div>
                            <div class="vc-slice-toast">Made with Love! 💖</div>
                        </div>
                    </div>
                </div>

                <audio id="vc-audio"
                    src="/assets/sounds/crackers-mini.mp3"
                    preload="auto" style="display:none;"></audio>
                `;

                if (w && typeof w.insertSectionBeforeFinal === 'function') {
                    w.insertSectionBeforeFinal(d, section);
                } else {
                    insertSectionBeforeFinal(d, section);
                }

                // Apply any saved customDomTexts overrides for virtualCake / vc-slices-wrapper
                try {
                    const vcDomTexts = (w && w._magicConfig && w._magicConfig.customDomTexts) || (typeof window !== 'undefined' && window._magicConfig && window._magicConfig.customDomTexts) || null;
                    if (vcDomTexts && typeof vcDomTexts === 'object') {
                        Object.entries(vcDomTexts).forEach(([sel, val]) => {
                            if ((sel.startsWith('#vc-') || sel.startsWith('#magic-virtual-cake-section')) && typeof val === 'string') {
                                const targetEl = d.querySelector(sel);
                                if (targetEl) targetEl.innerHTML = val;
                            }
                        });
                    }
                } catch (e) { }

                // Ambient floating petals
                (function createAmbientPetals() {
                    const petalColors = [
                        'rgba(255,105,180,0.7)', 'rgba(255,182,193,0.8)', 'rgba(219,112,147,0.7)',
                        'rgba(255,215,0,0.5)', 'rgba(255,160,180,0.65)'
                    ];
                    const count = 14;
                    for (let i = 0; i < count; i++) {
                        const p = d.createElement('div');
                        p.className = 'vc-petal';
                        const size = 7 + Math.random() * 11;
                        const left = Math.random() * 95;
                        const bottom = -(size + 10);
                        const color = petalColors[Math.floor(Math.random() * petalColors.length)];
                        const dur = 5 + Math.random() * 7;
                        const delay = Math.random() * -10;
                        const dx = (Math.random() - 0.5) * 60;
                        const rot = Math.random() * 540 - 270;
                        p.style.cssText = 'width:' + size + 'px; height:' + (size * 0.75) + 'px; left:' + left + '%; bottom:' + bottom + 'px; background:' + color + '; border-radius: 50% 0 50% 0; filter: blur(' + (Math.random() < 0.3 ? '1px' : '0px') + '); --vc-petal-dur:' + dur + 's; --vc-petal-delay:' + delay + 's; --vc-petal-dx:' + dx + 'px; --vc-petal-rot:' + rot + 'deg;';
                        section.appendChild(p);
                    }
                })();

                // Slice tapping interactions
                const sliceCards = section.querySelectorAll('.vc-slice-card');
                sliceCards.forEach(cardEl => {
                    cardEl.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const toast = cardEl.querySelector('.vc-slice-toast');
                        if (toast) {
                            toast.classList.remove('pop');
                            void toast.offsetWidth;
                            toast.classList.add('pop');
                        }
                        const cfn = w.confetti || w.canvasConfetti || (typeof window !== 'undefined' && (window.confetti || window.canvasConfetti));
                        if (cfn) {
                            const rect = cardEl.getBoundingClientRect();
                            const x = (rect.left + rect.width / 2) / (w.innerWidth || 800);
                            const y = (rect.top + rect.height / 2) / (w.innerHeight || 600);
                            cfn({ particleCount: 35, spread: 60, origin: { x, y: Math.max(0.2, y) }, zIndex: 99999 });
                        }
                    });
                });

                const btn = section.querySelector('#vc-blow-btn');
                const stage = section.querySelector('#vc-cake-stage');
                const rotator = section.querySelector('#vc-cake-rotator');
                const blowAndCutHandler = () => {
                    if (rollTimer) {
                        clearTimeout(rollTimer);
                        rollTimer = null;
                    }
                    if (stage) {
                        stage.classList.remove('rolling-in');
                        stage.classList.remove('is-swaying');
                    }
                    if (rotator) {
                        rotator.classList.remove('is-idle-swaying');
                    }
                    triggerBlowAndCutCake(section);
                };
                if (btn) btn.addEventListener('click', blowAndCutHandler);
                if (stage) stage.addEventListener('click', blowAndCutHandler);

                // Rolling entrance & luxury idle swaying
                let rollTimer = null;
                let hasRolled = false;
                let rollObserver = null;

                const startRollingEntrance = () => {
                    if (hasRolled) return;
                    hasRolled = true;
                    if (stage) {
                        stage.classList.remove('rolling-in');
                        if (rotator) rotator.classList.remove('is-idle-swaying');
                        void stage.offsetWidth;
                        stage.classList.add('rolling-in');
                        rollTimer = setTimeout(() => {
                            if (stage) {
                                stage.classList.remove('rolling-in');
                                stage.classList.add('is-swaying');
                            }
                            if (rotator && !section.getAttribute('data-cake-done')) {
                                rotator.classList.add('is-idle-swaying');
                            }
                            rollTimer = null;
                        }, 1380);
                    }
                };

                try {
                    const rect = (stage || section).getBoundingClientRect ? (stage || section).getBoundingClientRect() : null;
                    const inView = rect && (rect.top < (w.innerHeight || 800) && rect.bottom > 0);
                    const WinObserver = w.IntersectionObserver || (typeof IntersectionObserver !== 'undefined' ? IntersectionObserver : null);

                    if (inView) {
                        startRollingEntrance();
                    } else if (WinObserver) {
                        rollObserver = new WinObserver((entries) => {
                            entries.forEach(entry => {
                                if (entry.isIntersecting) {
                                    startRollingEntrance();
                                    if (rollObserver) {
                                        rollObserver.disconnect();
                                        rollObserver = null;
                                    }
                                }
                            });
                        }, { threshold: 0.15 });
                        rollObserver.observe(stage || section);
                    } else {
                        startRollingEntrance();
                    }
                } catch (e) {
                    startRollingEntrance();
                }

                return {
                    cleanup: () => {
                        if (rollTimer) {
                            clearTimeout(rollTimer);
                            rollTimer = null;
                        }
                        if (rollObserver) {
                            rollObserver.disconnect();
                            rollObserver = null;
                        }
                        section.remove();
                    }
                };
            },
            disable(d) {
                d?.getElementById('magic-virtual-cake-section')?.remove();
            }
        },
        virtualHug: {
            enable(d, w, userName, customText) {
                const existingHug = d.getElementById('magic-virtual-hug-section');
                if (existingHug) existingHug.remove();

                // Ensure fonts
                if (!d.getElementById('magic-virtual-hug-fonts')) {
                    const link = d.createElement('link');
                    link.id = 'magic-virtual-hug-fonts';
                    link.rel = 'stylesheet';
                    link.href = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800&family=Lora:ital,wght@0,500;1,400&family=Quicksand:wght@600;700&family=Outfit:wght@600;700;800&display=swap';
                    (d.head || d.body)?.appendChild(link);
                }

                // Ensure FontAwesome
                if (!d.getElementById('greeter-font-awesome')) {
                    const fa = d.createElement('link');
                    fa.id = 'greeter-font-awesome';
                    fa.rel = 'stylesheet';
                    fa.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css';
                    d.head.appendChild(fa);
                }

                // Styles
                if (!d.getElementById('magic-virtual-hug-styles')) {
                    const s = d.createElement('style');
                    s.id = 'magic-virtual-hug-styles';
                    s.textContent = `
                .vh-section {
                    position: relative;
                    padding: clamp(24px, 3vw, 36px) clamp(16px, 2.5vw, 26px);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                    overflow: hidden;
                    border-radius: clamp(20px, 2.5vw, 30px);
                    margin: clamp(18px, 2.5vw, 28px) auto !important;
                    margin-left: auto !important;
                    margin-right: auto !important;
                    max-width: 560px;
                    width: 92%;
                    align-self: center;
                    background: linear-gradient(135deg, rgba(255, 255, 255, 0.94) 0%, rgba(255, 240, 245, 0.96) 100%);
                    border: 2px solid rgba(255, 105, 180, 0.3);
                    box-shadow: 0 15px 35px rgba(255, 105, 180, 0.15), 0 0 0 1px rgba(255, 255, 255, 0.8) inset;
                    box-sizing: border-box;
                    font-family: 'Quicksand', sans-serif;
                    z-index: 10;
                }
                .vh-anim {
                    font-size: clamp(3rem, 4.5vw, 3.8rem);
                    margin-bottom: 10px;
                    animation: vhHugPulse 2s ease-in-out infinite;
                    display: inline-block;
                    filter: drop-shadow(0 4px 12px rgba(255, 105, 180, 0.3));
                }
                @keyframes vhHugPulse {
                    0%, 100% { transform: scale(1); }
                    50% { transform: scale(1.15); }
                }
                .vh-lbl {
                    font-family: 'Cinzel', serif;
                    font-size: clamp(1.3rem, 3vw, 2.2rem);
                    font-weight: 800;
                    color: #8b1a5c;
                    margin-bottom: 12px;
                    letter-spacing: 0.5px;
                }
                .vh-desc {
                    font-family: 'Lora', serif;
                    font-size: clamp(1.02rem, 1.6vw, 1.25rem);
                    line-height: 1.8;
                    color: #6b4c5a;
                    font-style: italic;
                    margin-bottom: 24px;
                    max-width: 680px;
                }
                .vh-btn {
                    background: linear-gradient(135deg, #ff69b4, #e83a59);
                    color: white;
                    border: none;
                    padding: clamp(14px, 2vw, 18px) clamp(28px, 3.5vw, 48px);
                    border-radius: 50px;
                    font-size: clamp(1.02rem, 1.5vw, 1.22rem);
                    font-weight: 700;
                    font-family: 'Quicksand', sans-serif;
                    cursor: pointer;
                    box-shadow: 0 8px 20px rgba(255, 105, 180, 0.35);
                    transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                    display: inline-flex;
                    align-items: center;
                    gap: 10px;
                    text-decoration: none;
                }
                .vh-btn:hover {
                    transform: translateY(-3px) scale(1.03);
                    box-shadow: 0 12px 25px rgba(255, 105, 180, 0.5);
                    filter: brightness(1.05);
                }
                .vh-btn:active {
                    transform: translateY(0) scale(0.98);
                }
                .vh-heart-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(0, 0, 0, 0.45);
                    backdrop-filter: blur(4px);
                    -webkit-backdrop-filter: blur(4px);
                    z-index: 100000;
                    opacity: 0;
                    pointer-events: none;
                    transition: opacity 0.5s ease;
                }
                .vh-heart-overlay.show {
                    opacity: 1;
                    pointer-events: auto;
                }
                `;
                    d.head.appendChild(s);
                }

                const recipient = userName || 'You';
                const defaultMsg = `Whenever you need a smile, a little comfort, or a gentle reminder of how special you are \u2014 this warm hug is always here for you. Distance means so little when you mean so much! &#129303;`;
                let hugText = (customText && customText.trim()) ? customText.trim() : defaultMsg;
                if (hugText.includes("Send a warm and loving virtual hug") || hugText.includes("प्यारा और प्यार भरा")) {
                    hugText = defaultMsg;
                }

                const section = d.createElement('section');
                section.id = 'magic-virtual-hug-section';
                section.className = 'vh-section';

                section.innerHTML = `
                <div class="vh-anim">&#129303;</div>
                <div class="vh-lbl" id="vhTitle">A Warm Hug For ${recipient}</div>
                <div class="vh-desc" id="vhDesc">${hugText}</div>
                <button class="vh-btn" id="vhBtn">
                    <i class="fas fa-heart"></i>
                    <span id="vhBtnText">Hug For You &#129303;</span>
                </button>
            `;

                // Insert into DOM
                if (w && typeof w.insertSectionBeforeFinal === 'function') {
                    w.insertSectionBeforeFinal(d, section);
                } else {
                    insertSectionBeforeFinal(d, section);
                }

                const scrollFn = w.scrollToElement || (w.parent && w.parent.scrollToElement);
                if (scrollFn) scrollFn(d, section);

                // Overlay element for petal animation
                let overlay = d.getElementById('magic-vh-overlay');
                if (!overlay) {
                    overlay = d.createElement('div');
                    overlay.id = 'magic-vh-overlay';
                    overlay.className = 'vh-heart-overlay';
                    d.body.appendChild(overlay);
                }

                // Animation function
                const btn = section.querySelector('#vhBtn');
                let isAnimating = false;

                const createRosePetalHeart = () => {
                    triggerVirtualHug(section);
                };

                if (btn) btn.addEventListener('click', createRosePetalHeart);

                return {
                    cleanup: () => {
                        section.remove();
                        d.getElementById('magic-vh-overlay')?.remove();
                    }
                };
            },
            disable(d) {
                d?.getElementById('magic-virtual-hug-section')?.remove();
                d?.getElementById('magic-vh-overlay')?.remove();
            }
        }
    };

    // ══════════════════════════════════════════════════════════════════
    // 🌸 FLOWER BOUQUET – PRO Feature
    // Full-width slide-in section with flippable bouquet card
    // ══════════════════════════════════════════════════════════════════
    featureMap.flowerBouquet = {
        enable: function (d, w, userName, customText, images, customEmoji) {
            if (!d || !w) return;
            injectFontsIfNeeded(d);

            let section = d.getElementById('magic-flower-bouquet-section');
            if (section) section.remove();

            // Selected bouquet index from customEmoji field (used as bouquet ID)
            const bouquetId = (customEmoji && customEmoji.trim()) ? customEmoji.trim() : 'F2';
            // Custom back-of-card message
            const cardMsg = (customText && customText.trim()) ? customText.trim()
                : (userName ? `A bouquet of love for ${userName} 🌹` : 'A bouquet of love for you 🌹');

            // Inject or update styles
            let s = d.getElementById('magic-fb-styles');
            if (!s) {
                s = d.createElement('style');
                s.id = 'magic-fb-styles';
                (d.head || d.body).appendChild(s);
            }
            s.textContent = `
                @keyframes fb-slide-in {
                    0% { opacity: 0; transform: translateY(80px) scale(0.95); }
                    70% { opacity: 1; transform: translateY(-8px) scale(1.01); }
                    100% { opacity: 1; transform: translateY(0) scale(1); }
                }
                @keyframes fb-shimmer {
                    0% { background-position: -200% center; }
                    100% { background-position: 200% center; }
                }
                @keyframes fb-glow-pulse {
                    0%, 100% { box-shadow: 0 0 24px rgba(255,120,150,0.35), 0 8px 32px rgba(255,160,100,0.2); }
                    50% { box-shadow: 0 0 48px rgba(255,120,150,0.65), 0 16px 48px rgba(255,160,100,0.4); }
                }
                @keyframes fb-petal-float {
                    0% { transform: translateY(0) rotate(0deg) scale(1); opacity: 0.85; }
                    50% { transform: translateY(-14px) rotate(18deg) scale(1.08); opacity: 1; }
                    100% { transform: translateY(0) rotate(-8deg) scale(0.97); opacity: 0.85; }
                }
                @keyframes fb-card-shine {
                    0% { left: -130%; }
                    60%, 100% { left: 140%; }
                }
                #magic-flower-bouquet-section {
                    width: 92% !important;
                    max-width: min(580px, 100%) !important;
                    min-height: auto !important;
                    height: auto !important;
                    margin: 40px auto 60px auto !important;
                    padding: clamp(26px, 5vw, 40px) clamp(14px, 4vw, 24px) clamp(24px, 5vw, 36px) !important;
                    text-align: center !important;
                    border-radius: 36px !important;
                    background: linear-gradient(145deg, rgba(255,242,250,0.92) 0%, rgba(255,249,235,0.88) 100%) !important;
                    border: 1.5px solid rgba(255,160,185,0.4) !important;
                    box-sizing: border-box !important;
                    animation: fb-slide-in 0.85s cubic-bezier(0.22, 1, 0.36, 1) both, fb-glow-pulse 3.5s ease-in-out 1s infinite !important;
                    position: relative !important;
                    overflow: visible !important;
                    clear: both !important;
                }
                @media (max-width: 640px) {
                    #magic-flower-bouquet-section {
                        width: 100% !important;
                        max-width: 100% !important;
                        padding: 26px 14px 24px !important;
                        margin: 24px auto 34px !important;
                        border-radius: 26px !important;
                    }
                }
                .fb-header-label {
                    font-size: 0.76rem;
                    font-weight: 800;
                    letter-spacing: 2px;
                    text-transform: uppercase;
                    color: #e85c8a;
                    margin-bottom: 6px;
                    opacity: 0.9;
                    font-family: 'Inter', sans-serif;
                }
                .fb-title {
                    font-family: 'Dancing Script', cursive;
                    font-size: clamp(1.8rem, 4.5vw, 2.3rem);
                    font-weight: 700;
                    color: #c23b6e;
                    margin-bottom: 22px;
                    line-height: 1.25;
                    text-shadow: 0 2px 8px rgba(194, 59, 110, 0.12);
                }
                .fb-flip-scene {
                    width: 100% !important;
                    max-width: min(340px, 100%) !important;
                    height: clamp(280px, 80vw, 390px) !important;
                    margin: 0 auto 20px auto !important;
                    perspective: 1200px !important;
                    cursor: pointer !important;
                    user-select: none !important;
                    transition: transform 0.3s ease !important;
                    position: relative !important;
                }
                .fb-flip-scene:hover {
                    transform: translateY(-4px) scale(1.015);
                }
                .fb-flip-card {
                    width: 100% !important;
                    height: 100% !important;
                    position: relative !important;
                    transform-style: preserve-3d !important;
                    transition: transform 0.72s cubic-bezier(0.25, 0.8, 0.25, 1) !important;
                    border-radius: 28px !important;
                }
                .fb-flip-scene.flipped .fb-flip-card {
                    transform: rotateY(180deg) !important;
                }
                .fb-face {
                    position: absolute !important;
                    inset: 0 !important;
                    width: 100% !important;
                    height: 100% !important;
                    border-radius: 28px !important;
                    backface-visibility: hidden !important;
                    -webkit-backface-visibility: hidden !important;
                    overflow: hidden !important;
                    box-sizing: border-box !important;
                }
                .fb-front {
                    position: absolute !important;
                    inset: 0 !important;
                    width: 100% !important;
                    height: 100% !important;
                    background: radial-gradient(circle at 50% 36%, #ffffff 0%, #fff7fa 55%, #ffeaf2 100%);
                    border: 2px solid rgba(255, 140, 175, 0.6);
                    box-shadow: 0 20px 48px rgba(232, 92, 138, 0.22), 0 6px 18px rgba(255, 180, 205, 0.28), inset 0 0 28px rgba(255, 255, 255, 0.9);
                    display: flex !important;
                    align-items: center !important;
                    justify-content: center !important;
                    padding: 20px 20px 40px 20px !important;
                    box-sizing: border-box !important;
                }
                .fb-front::before {
                    content: '';
                    position: absolute;
                    inset: 10px;
                    border: 1px dashed rgba(255, 150, 180, 0.35);
                    border-radius: 20px;
                    pointer-events: none;
                }
                .fb-front::after {
                    content: '';
                    position: absolute;
                    top: 0;
                    left: -130%;
                    width: 60%;
                    height: 100%;
                    background: linear-gradient(105deg, transparent 25%, rgba(255,255,255,0.65) 50%, transparent 75%);
                    animation: fb-card-shine 4s ease 1.5s infinite;
                    pointer-events: none;
                    border-radius: 28px;
                }
                .fb-front img {
                    width: 100% !important;
                    height: 100% !important;
                    max-width: 100% !important;
                    max-height: 100% !important;
                    object-fit: contain !important;
                    object-position: center center !important;
                    border-radius: 16px;
                    display: block !important;
                    filter: drop-shadow(0 14px 26px rgba(180, 40, 80, 0.22)) drop-shadow(0 4px 8px rgba(0, 0, 0, 0.1));
                    transition: transform 0.4s cubic-bezier(0.25, 0.8, 0.25, 1);
                    pointer-events: none;
                }
                .fb-flip-scene:hover .fb-front img {
                    transform: scale(1.035);
                }
                .fb-front-badge {
                    position: absolute;
                    bottom: 12px;
                    right: 14px;
                    background: rgba(255, 255, 255, 0.94);
                    backdrop-filter: blur(8px);
                    -webkit-backdrop-filter: blur(8px);
                    border: 1px solid rgba(255, 130, 165, 0.5);
                    border-radius: 20px;
                    padding: 5px 12px;
                    font-size: 0.74rem;
                    font-weight: 700;
                    color: #c23b6e;
                    font-family: 'Inter', sans-serif;
                    box-shadow: 0 4px 12px rgba(214, 51, 108, 0.16);
                    pointer-events: none;
                    display: inline-flex;
                    align-items: center;
                    gap: 5px;
                    letter-spacing: 0.2px;
                }
                .fb-back {
                    position: absolute !important;
                    inset: 0 !important;
                    width: 100% !important;
                    height: 100% !important;
                    background: linear-gradient(150deg, #fff2f8 0%, #fffaf0 50%, #ffeef5 100%);
                    border: 2px solid rgba(255, 150, 180, 0.55);
                    box-shadow: 0 16px 36px rgba(255, 95, 140, 0.18), inset 0 0 30px rgba(255, 255, 255, 0.9);
                    transform: rotateY(180deg) !important;
                    display: flex !important;
                    flex-direction: column !important;
                    align-items: center !important;
                    justify-content: center !important;
                    padding: 28px 22px !important;
                    gap: 14px !important;
                    box-sizing: border-box !important;
                }
                .fb-back::before {
                    content: '';
                    position: absolute;
                    inset: 12px;
                    border: 1.5px dashed rgba(255, 140, 175, 0.45);
                    border-radius: 20px;
                    pointer-events: none;
                }
                .fb-back-icon {
                    font-size: 2.8rem;
                    animation: fb-petal-float 2.4s ease-in-out infinite;
                    display: block;
                    filter: drop-shadow(0 6px 12px rgba(220, 50, 100, 0.2));
                    z-index: 1;
                }
                .fb-back-msg {
                    font-family: 'Dancing Script', cursive;
                    font-size: clamp(1.15rem, 3.5vw, 1.45rem);
                    color: #9c2055;
                    line-height: 1.45;
                    font-weight: 700;
                    text-align: center;
                    max-width: 90%;
                    word-break: break-word;
                    z-index: 1;
                }
                .fb-back-hint {
                    font-size: 0.72rem;
                    color: #c25983;
                    font-family: 'Inter', sans-serif;
                    font-weight: 600;
                    letter-spacing: 0.4px;
                    z-index: 1;
                    opacity: 0.85;
                }
                .fb-hint {
                    font-size: 0.76rem;
                    color: #b86088;
                    font-family: 'Inter', sans-serif;
                    font-weight: 600;
                    letter-spacing: 0.3px;
                }
                .fb-floating-petal {
                    position: absolute;
                    font-size: 1.35rem;
                    pointer-events: none;
                    animation: fb-petal-float 2.8s ease-in-out infinite;
                    opacity: 0.75;
                }
                `;

            section = d.createElement('section');
            section.id = 'magic-flower-bouquet-section';
            section.setAttribute('data-bouquet-id', bouquetId);

            // Decorative floating petals
            const petalEmojis = ['🌸', '🌺', '🌹', '✨', '💮'];
            const petalPositions = [
                { top: '-18px', left: '-10px', delay: '0s' },
                { top: '-12px', right: '8px', delay: '0.6s' },
                { bottom: '10px', left: '-14px', delay: '1.1s' },
                { bottom: '-14px', right: '-8px', delay: '0.3s' },
            ];
            petalPositions.forEach((pos, i) => {
                const p = d.createElement('span');
                p.className = 'fb-floating-petal';
                p.innerText = petalEmojis[i % petalEmojis.length];
                Object.assign(p.style, pos, { animationDelay: pos.delay });
                section.appendChild(p);
            });

            section.innerHTML += `
                <div class="fb-header-label">✨ A Gift For You</div>
                <div class="fb-title">Flowers for you 💐</div>
                <div class="fb-flip-scene" id="fb-flip-scene" title="Tap to flip">
                    <div class="fb-flip-card" id="fb-flip-card">
                        <div class="fb-face fb-front">
                            <img src="/assets/flowers/${bouquetId}.png" alt="Flower Bouquet" loading="lazy" onerror="this.src='/assets/flowers/F2.png'">
                            <span class="fb-front-badge">Tap to flip 🌸</span>
                        </div>
                        <div class="fb-face fb-back">
                            <span class="fb-back-icon">🌹</span>
                            <div class="fb-back-msg">${cardMsg}</div>
                            <div class="fb-back-hint">Tap to flip back ↺</div>
                        </div>
                    </div>
                </div>
                <div class="fb-hint">Tap the bouquet to reveal a special message</div>
            `;

            if (w && typeof w.insertSectionBeforeFinal === 'function') {
                w.insertSectionBeforeFinal(d, section);
            } else {
                insertSectionBeforeFinal(d, section);
            }

            // Flip interaction
            const scene = d.getElementById('fb-flip-scene');
            if (scene) {
                scene.addEventListener('click', function () {
                    scene.classList.toggle('flipped');
                });
            }

            const scrollFn = w.scrollToElement || (w.parent && w.parent.scrollToElement);
            if (scrollFn) scrollFn(d, section);
        },
        disable: function (d) {
            d && d.getElementById('magic-flower-bouquet-section') && d.getElementById('magic-flower-bouquet-section').remove();
            const s = d && d.getElementById('magic-fb-styles');
            if (s) s.remove();
        }
    };


    // ══════════════════════════════════════════════════════════════════
    // 🎈 BALLOON MESSAGE REVEAL – Interactive Pop & Secret Words
    // ══════════════════════════════════════════════════════════════════
    featureMap.balloonReveal = {
        enable: function (d, w, userName, rawConfig, images, emoji) {
            if (!d || !w) return;
            injectFontsIfNeeded(d);

            let section = d.getElementById('magic-balloon-reveal-section');
            if (section) section.remove();

            // Parse configuration
            let cfg = {};
            if (typeof rawConfig === 'object' && rawConfig !== null) {
                cfg = rawConfig;
            } else if (typeof rawConfig === 'string' && rawConfig.trim()) {
                try {
                    cfg = JSON.parse(rawConfig);
                } catch (e) {
                    cfg = { text: rawConfig };
                }
            }

            const style = cfg.style || (emoji === 'glossy' ? 'glossy' : 'kawaii');
            const count = Math.max(3, Math.min(6, parseInt(cfg.count, 10) || 4));

            // Proper grammatically complete default sentences by balloon count
            const DEFAULT_SENTENCES_BY_COUNT = {
                3: { words: ['You', 'Are', 'Special'], banner: 'You Are Special 💖' },
                4: { words: ['You', 'Are', 'So', 'Special'], banner: 'You Are So Special 💖' },
                5: { words: ['You', 'Mean', 'Everything', 'To', 'Me'], banner: 'You Mean Everything To Me 💖' },
                6: { words: ['You', 'Mean', 'The', 'World', 'To', 'Me'], banner: 'You Mean The World To Me 💖' }
            };

            const defObj = DEFAULT_SENTENCES_BY_COUNT[count] || DEFAULT_SENTENCES_BY_COUNT[4];
            const defaultIcons = ['💖', '✨', '🌸', '⭐', '💫', '🎀'];

            let words;
            if (Array.isArray(cfg.words) && cfg.words.length === count &&
                cfg.words.join(' ').toLowerCase() !== 'you are so' &&
                !cfg.words.join(' ').toLowerCase().includes('special love')) {
                words = cfg.words.slice(0, count);
            } else if (Array.isArray(cfg.words) && cfg.words.length > 0 &&
                cfg.words.join(' ').toLowerCase() !== 'you are so' &&
                !cfg.words.join(' ').toLowerCase().includes('special love')) {
                words = cfg.words.slice(0, count);
                while (words.length < count) {
                    words.push(defObj.words[words.length] || 'Special');
                }
            } else {
                words = [...defObj.words];
            }

            let icons = Array.isArray(cfg.icons) && cfg.icons.length >= count
                ? cfg.icons.slice(0, count)
                : defaultIcons.slice(0, count);
            while (icons.length < count) {
                icons.push(defaultIcons[icons.length % defaultIcons.length] || '✨');
            }

            const headerTitle = cfg.title || 'Pop Every Balloon!';
            const headerSubtitle = cfg.subtitle || 'A secret word hides inside each one ✨';

            let bannerText = cfg.banner;
            if (!bannerText || bannerText.includes('You Are So 💖') || bannerText.includes('special love')) {
                bannerText = defObj.banner;
            } else if (!bannerText.trim()) {
                bannerText = words.join(' ') + ' 💖';
            }

            // Inject CSS Styles
            let s = d.getElementById('magic-mbr-styles');
            if (!s) {
                s = d.createElement('style');
                s.id = 'magic-mbr-styles';
                (d.head || d.body).appendChild(s);
            }

            s.textContent = `
                @keyframes mbrSlideIn {
                    0% { opacity: 0; transform: translateY(50px) scale(0.96); }
                    100% { opacity: 1; transform: translateY(0) scale(1); }
                }
                @keyframes mbrFloat {
                    0%, 100% { transform: translateY(0) rotate(0deg); }
                    50% { transform: translateY(-10px) rotate(1.5deg); }
                }
                @keyframes mbrFloatAlt {
                    0%, 100% { transform: translateY(0) rotate(0deg); }
                    50% { transform: translateY(-12px) rotate(-1.5deg); }
                }
                @keyframes mbrPulseGlow {
                    0%, 100% { box-shadow: 0 10px 30px rgba(255, 105, 180, 0.15), 0 0 20px rgba(255, 192, 203, 0.2); }
                    50% { box-shadow: 0 16px 40px rgba(255, 105, 180, 0.3), 0 0 30px rgba(255, 192, 203, 0.4); }
                }
                @keyframes mbrPopBurst {
                    0% { transform: scale(1); opacity: 1; }
                    40% { transform: scale(1.35); opacity: 0.9; }
                    100% { transform: scale(0); opacity: 0; }
                }
                @keyframes mbrCardReveal {
                    0% { opacity: 0; transform: scale(0.6) rotate(-8deg); }
                    60% { opacity: 1; transform: scale(1.06) rotate(2deg); }
                    100% { opacity: 1; transform: scale(1) rotate(0deg); }
                }
                @keyframes mbrParticle {
                    0% { transform: translate(0, 0) scale(1); opacity: 1; }
                    100% { transform: translate(var(--dx), var(--dy)) scale(0); opacity: 0; }
                }
                @keyframes mbrBannerBounce {
                    0% { opacity: 0; transform: translateY(30px) scale(0.85); }
                    60% { opacity: 1; transform: translateY(-6px) scale(1.04); }
                    100% { opacity: 1; transform: translateY(0) scale(1); }
                }
                @keyframes mbrRibbonWiggle {
                    0%, 100% { transform: rotate(0deg); }
                    50% { transform: rotate(4deg); }
                }

                #magic-balloon-reveal-section {
                    width: 92% !important;
                    max-width: 580px !important;
                    margin: 36px auto 50px auto !important;
                    padding: 36px 20px 34px 20px !important;
                    text-align: center !important;
                    border-radius: 32px !important;
                    background: linear-gradient(155deg, #FFF9F5 0%, #FFF2F6 50%, #FDF6FF 100%) !important;
                    border: 1.5px solid rgba(255, 182, 193, 0.5) !important;
                    box-sizing: border-box !important;
                    animation: mbrSlideIn 0.8s cubic-bezier(0.2, 0.9, 0.3, 1) both, mbrPulseGlow 4s ease-in-out infinite !important;
                    position: relative !important;
                    overflow: visible !important;
                    font-family: 'Outfit', 'Inter', sans-serif !important;
                }

                .mbr-header-wrap {
                    text-align: center;
                    margin-bottom: 22px;
                    position: relative;
                    z-index: 2;
                }

                .mbr-title {
                    font-family: 'Playfair Display', Georgia, serif;
                    font-size: clamp(1.75rem, 5.2vw, 2.35rem);
                    font-weight: 700;
                    color: #4a2c2a;
                    margin: 0 0 8px 0;
                    line-height: 1.25;
                    letter-spacing: -0.3px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                }

                .mbr-title-lead {
                    display: block;
                    font-weight: 700;
                    color: #4a2c2a;
                }

                .mbr-title-name {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 6px;
                    color: #4a2c2a;
                    white-space: nowrap;
                }

                .mbr-title-balloon {
                    display: inline-block;
                    font-size: 0.95em;
                    animation: mbrMiniFloat 2.6s ease-in-out infinite;
                    transform-origin: bottom center;
                }

                @keyframes mbrMiniFloat {
                    0%, 100% { transform: translateY(0) rotate(0deg); }
                    50% { transform: translateY(-4px) rotate(4deg); }
                }

                .mbr-subtitle {
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    font-size: clamp(0.86rem, 2.6vw, 0.98rem);
                    color: #8c6d62;
                    margin: 0 0 14px 0;
                    font-weight: 500;
                    letter-spacing: 0.2px;
                }

                .mbr-progress-wrap {
                    width: clamp(160px, 46%, 220px);
                    height: 7px;
                    background: rgba(140, 109, 98, 0.18);
                    border-radius: 12px;
                    margin: 0 auto 7px auto;
                    overflow: hidden;
                    position: relative;
                }

                .mbr-progress-bar {
                    height: 100%;
                    width: 0%;
                    background: linear-gradient(90deg, #ff6b8b 0%, #ff8e53 100%);
                    border-radius: 12px;
                    transition: width 0.4s cubic-bezier(0.4, 0, 0.2, 1);
                }

                .mbr-count-label {
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    font-size: 0.8rem;
                    font-weight: 600;
                    color: #9c786c;
                    letter-spacing: 0.5px;
                    margin-bottom: 4px;
                }

                .mbr-balloon-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 20px 16px;
                    max-width: 440px;
                    margin: 0 auto;
                    perspective: 1000px;
                }
                .mbr-balloon-grid.grid-3 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 16px 12px;
                }

                .mbr-slot {
                    min-height: 175px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    position: relative;
                }

                /* Balloon Body */
                .mbr-balloon-wrap {
                    width: 100%;
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    user-select: none;
                    -webkit-tap-highlight-color: transparent;
                    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
                    animation: mbrFloat 3.2s ease-in-out infinite;
                }
                .mbr-balloon-wrap:nth-child(even) {
                    animation: mbrFloatAlt 3.6s ease-in-out infinite 0.4s;
                }
                .mbr-balloon-wrap:hover {
                    transform: translateY(-8px) scale(1.05);
                }
                .mbr-balloon-wrap:active {
                    transform: scale(0.94);
                }

                .mbr-balloon-wrap.popping {
                    animation: mbrPopBurst 0.45s ease-out forwards !important;
                    pointer-events: none;
                }

                /* Kawaii Balloons */
                .mbr-kawaii-balloon {
                    width: 105px;
                    height: 125px;
                    position: relative;
                    filter: drop-shadow(0 10px 18px rgba(0,0,0,0.12));
                }
                .mbr-kawaii-svg {
                    width: 100%;
                    height: 100%;
                    overflow: visible;
                }

                /* Glossy 3D Balloons */
                .mbr-glossy-balloon {
                    width: 95px;
                    height: 115px;
                    border-radius: 50% 50% 50% 50% / 40% 40% 60% 60%;
                    position: relative;
                    box-shadow: inset 10px 10px 20px rgba(255,255,255,0.7), inset -10px -10px 25px rgba(0,0,0,0.18), 0 12px 25px rgba(0,0,0,0.12);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .mbr-glossy-balloon::after {
                    content: '';
                    position: absolute;
                    top: 14%;
                    left: 20%;
                    width: 22px;
                    height: 38px;
                    background: radial-gradient(ellipse at center, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0) 80%);
                    border-radius: 50%;
                    transform: rotate(-30deg);
                }
                .mbr-glossy-knot {
                    position: absolute;
                    bottom: -6px;
                    width: 12px;
                    height: 8px;
                    background: inherit;
                    border-radius: 3px;
                    filter: brightness(0.85);
                }
                .mbr-glossy-string {
                    position: absolute;
                    top: 100%;
                    left: 50%;
                    width: 1.5px;
                    height: 52px;
                    background: linear-gradient(180deg, rgba(160,140,130,0.7) 0%, rgba(160,140,130,0.2) 100%);
                    transform: translateX(-50%);
                }

                /* Revealed Cards */
                .mbr-revealed-card {
                    width: 92%;
                    height: 155px;
                    border-radius: 22px;
                    background: rgba(255, 255, 255, 0.85);
                    backdrop-filter: blur(8px);
                    border: 1.5px solid rgba(255, 255, 255, 0.9);
                    box-shadow: 0 10px 24px rgba(220, 100, 140, 0.12);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    padding: 12px;
                    box-sizing: border-box;
                    animation: mbrCardReveal 0.65s cubic-bezier(0.25, 1, 0.5, 1) both;
                    position: relative;
                }
                .mbr-card-icon {
                    font-size: 2.1rem;
                    margin-bottom: 8px;
                    filter: drop-shadow(0 4px 8px rgba(0,0,0,0.1));
                    animation: mbrFloat 2.8s ease-in-out infinite;
                }
                .mbr-card-word {
                    font-family: 'Dancing Script', cursive;
                    font-size: clamp(1.45rem, 3.5vw, 1.85rem);
                    font-weight: 700;
                    letter-spacing: 0.5px;
                }

                /* Particle blast */
                .mbr-particle {
                    position: absolute;
                    width: 7px;
                    height: 7px;
                    border-radius: 50%;
                    pointer-events: none;
                    animation: mbrParticle 0.7s cubic-bezier(0.2, 0.8, 0.3, 1) forwards;
                }

                /* Final Celebration Wrap */
                .mbr-celebration-wrap {
                    display: none;
                    margin-top: 26px;
                    padding-top: 10px;
                    animation: mbrBannerBounce 0.8s cubic-bezier(0.34, 1.56, 0.64, 1) both;
                }
                .mbr-final-banner {
                    font-family: 'Dancing Script', cursive;
                    font-size: clamp(1.75rem, 5vw, 2.35rem);
                    font-weight: 700;
                    color: #d81b60;
                    text-shadow: 0 2px 10px rgba(216, 27, 96, 0.2);
                    margin-bottom: 16px;
                    line-height: 1.3;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                }
                `;

            section = d.createElement('section');
            section.id = 'magic-balloon-reveal-section';

            // Distinct Kawaii faces and colors matching Image 4
            const kawaiiPresets = [
                {
                    grad: ['#ff85a2', '#ff5277'],
                    bow: '#ff4071',
                    ribbon: '#ff7597',
                    cardBg: 'linear-gradient(145deg, #FFF0F5 0%, #FFE4E9 100%)',
                    cardColor: '#d81b60',
                    faceSvg: `
                        <!-- Happy Open Mouth Smile + Blushing -->
                        <ellipse cx="28" cy="45" rx="5" ry="7" fill="#2b1517"/>
                        <circle cx="26.5" cy="43" r="2" fill="#fff"/>
                        <ellipse cx="56" cy="45" rx="5" ry="7" fill="#2b1517"/>
                        <circle cx="54.5" cy="43" r="2" fill="#fff"/>
                        <ellipse cx="21" cy="51" rx="5" ry="3" fill="#ff769c" opacity="0.8"/>
                        <ellipse cx="63" cy="51" rx="5" ry="3" fill="#ff769c" opacity="0.8"/>
                        <path d="M 37 49 Q 42 58 47 49 Z" fill="#2b1517"/>
                        <path d="M 39 52 Q 42 56 45 52 Z" fill="#ff769c"/>
                    `
                },
                {
                    grad: ['#ffd166', '#fca311'],
                    bow: '#e8890c',
                    ribbon: '#ffb703',
                    cardBg: 'linear-gradient(145deg, #FFFDF0 0%, #FFF5D6 100%)',
                    cardColor: '#b5651d',
                    faceSvg: `
                        <!-- Curved closed happy eyes + big smile -->
                        <path d="M 24 46 Q 30 40 36 46" stroke="#2b1517" stroke-width="3" stroke-linecap="round" fill="none"/>
                        <path d="M 48 46 Q 54 40 60 46" stroke="#2b1517" stroke-width="3" stroke-linecap="round" fill="none"/>
                        <ellipse cx="22" cy="50" rx="5" ry="3" fill="#ff9f1c" opacity="0.8"/>
                        <ellipse cx="62" cy="50" rx="5" ry="3" fill="#ff9f1c" opacity="0.8"/>
                        <path d="M 36 48 Q 42 60 48 48 Z" fill="#2b1517"/>
                        <path d="M 38 52 Q 42 57 46 52 Z" fill="#ff6b6b"/>
                    `
                },
                {
                    grad: ['#c77dff', '#9d4edd'],
                    bow: '#7b2cbf',
                    ribbon: '#9d4edd',
                    cardBg: 'linear-gradient(145deg, #FAF4FF 0%, #EEDBFF 100%)',
                    cardColor: '#6a0dad',
                    faceSvg: `
                        <!-- Gentle sparkling eyes + sweet blush smile -->
                        <circle cx="28" cy="45" r="5" fill="#22102e"/>
                        <circle cx="26.5" cy="43.5" r="1.8" fill="#fff"/>
                        <circle cx="56" cy="45" r="5" fill="#22102e"/>
                        <circle cx="54.5" cy="43.5" r="1.8" fill="#fff"/>
                        <ellipse cx="22" cy="51" rx="5" ry="3" fill="#e0aaff" opacity="0.9"/>
                        <ellipse cx="62" cy="51" rx="5" ry="3" fill="#e0aaff" opacity="0.9"/>
                        <path d="M 38 48 Q 42 54 46 48" stroke="#22102e" stroke-width="2.5" stroke-linecap="round" fill="none"/>
                    `
                },
                {
                    grad: ['#64dfdf', '#48cae4'],
                    bow: '#0096c7',
                    ribbon: '#48cae4',
                    cardBg: 'linear-gradient(145deg, #F0FBFC 0%, #D8F3F8 100%)',
                    cardColor: '#0077b6',
                    faceSvg: `
                        <!-- Playful Winking eye + cheerful smile -->
                        <ellipse cx="28" cy="45" rx="5" ry="7" fill="#132a38"/>
                        <circle cx="26.5" cy="43" r="2" fill="#fff"/>
                        <path d="M 50 45 Q 55 40 60 45" stroke="#132a38" stroke-width="3" stroke-linecap="round" fill="none"/>
                        <ellipse cx="22" cy="51" rx="5" ry="3" fill="#ff769c" opacity="0.75"/>
                        <ellipse cx="62" cy="51" rx="5" ry="3" fill="#ff769c" opacity="0.75"/>
                        <path d="M 37 49 Q 42 58 47 49 Z" fill="#132a38"/>
                        <path d="M 39 52 Q 42 56 45 52 Z" fill="#ff8da1"/>
                    `
                },
                {
                    grad: ['#ff99c8', '#f38ba8'],
                    bow: '#e64980',
                    ribbon: '#ff99c8',
                    cardBg: 'linear-gradient(145deg, #FFF0F6 0%, #FDE2EC 100%)',
                    cardColor: '#c2255c',
                    faceSvg: `
                        <!-- Heart Eyes of Love -->
                        <path d="M 24 43 C 24 40 21 38 18 41 C 15 38 12 40 12 43 C 12 47 18 51 18 51 C 18 51 24 47 24 43 Z" transform="translate(10, 0)" fill="#e63946"/>
                        <path d="M 24 43 C 24 40 21 38 18 41 C 15 38 12 40 12 43 C 12 47 18 51 18 51 C 18 51 24 47 24 43 Z" transform="translate(38, 0)" fill="#e63946"/>
                        <ellipse cx="22" cy="52" rx="5" ry="3" fill="#ff758f" opacity="0.8"/>
                        <ellipse cx="62" cy="52" rx="5" ry="3" fill="#ff758f" opacity="0.8"/>
                        <path d="M 37 49 Q 42 57 47 49 Z" fill="#2b1517"/>
                    `
                },
                {
                    grad: ['#a0c4ff', '#bdb2ff'],
                    bow: '#7251b5',
                    ribbon: '#a0c4ff',
                    cardBg: 'linear-gradient(145deg, #F4F6FF 0%, #E3E7FF 100%)',
                    cardColor: '#4361ee',
                    faceSvg: `
                        <!-- Winking + Cute Kissy Mouth 3 -->
                        <ellipse cx="28" cy="45" rx="5" ry="6" fill="#1b1c3a"/>
                        <circle cx="26.5" cy="43" r="1.8" fill="#fff"/>
                        <path d="M 48 44 Q 54 39 59 44" stroke="#1b1c3a" stroke-width="3" stroke-linecap="round" fill="none"/>
                        <ellipse cx="22" cy="51" rx="5" ry="3" fill="#ff85a2" opacity="0.8"/>
                        <ellipse cx="62" cy="51" rx="5" ry="3" fill="#ff85a2" opacity="0.8"/>
                        <path d="M 40 48 Q 38 52 40 54 Q 43 53 45 51 Q 43 49 40 48" fill="#1b1c3a"/>
                        <path d="M 64 42 C 64 40 62 39 60 41 C 58 39 56 40 56 42 C 56 45 60 47 60 47 C 60 47 64 45 64 42 Z" fill="#ff4d6d"/>
                    `
                }
            ];

            // Glossy presets matching Images 1-3
            const glossyPresets = [
                { bg: 'radial-gradient(circle at 35% 30%, #ff8da1 0%, #e63946 70%, #9e1b26 100%)', cardBg: 'linear-gradient(145deg, #FFF0F5, #FFE4E9)', cardColor: '#d81b60' },
                { bg: 'radial-gradient(circle at 35% 30%, #ffc2d1 0%, #ff85a2 70%, #c93b5a 100%)', cardBg: 'linear-gradient(145deg, #FAF4FF, #EEDBFF)', cardColor: '#7b2cbf' },
                { bg: 'radial-gradient(circle at 35% 30%, #ff4d6d 0%, #c9184a 70%, #800f2f 100%)', cardBg: 'linear-gradient(145deg, #FFF5F2, #FFE4DC)', cardColor: '#c46845' },
                { bg: 'radial-gradient(circle at 35% 30%, #ff9770 0%, #f77f00 70%, #b25800 100%)', cardBg: 'linear-gradient(145deg, #FFFDF0, #FFF5D6)', cardColor: '#b5651d' },
                { bg: 'radial-gradient(circle at 35% 30%, #b5e2fa 0%, #00b4d8 70%, #0077b6 100%)', cardBg: 'linear-gradient(145deg, #F0FBFC, #D8F3F8)', cardColor: '#0077b6' },
                { bg: 'radial-gradient(circle at 35% 30%, #e0aaff 0%, #9d4edd 70%, #5a189a 100%)', cardBg: 'linear-gradient(145deg, #F8F4FF, #E6DCFF)', cardColor: '#5a189a' }
            ];

            // Render Header
            let html = `
                <div class="mbr-header-wrap">
                    <h2 class="mbr-title">
                        <span>${escapeHtml(headerTitle)}</span>
                        <span class="mbr-title-balloon">🎈</span>
                    </h2>
                    <div class="mbr-subtitle">${escapeHtml(headerSubtitle)}</div>
                    <div class="mbr-progress-wrap">
                        <div class="mbr-progress-bar" id="mbr-progress-bar"></div>
                    </div>
                    <div class="mbr-count-label" id="mbr-count-label">0 / ${count} popped</div>
                </div>
                <div class="mbr-balloon-grid ${count === 3 || count === 6 ? 'grid-3' : ''}" id="mbr-grid">
            `;

            // Render Balloon Slots
            for (let i = 0; i < count; i++) {
                const kPreset = kawaiiPresets[i % kawaiiPresets.length];
                const gPreset = glossyPresets[i % glossyPresets.length];
                const word = escapeHtml(words[i]);
                const icon = icons[i] || '💖';

                if (style === 'glossy') {
                    html += `
                        <div class="mbr-slot" data-index="${i}">
                            <div class="mbr-balloon-wrap" data-index="${i}">
                                <div class="mbr-glossy-balloon" style="background: ${gPreset.bg};">
                                    <div class="mbr-glossy-knot"></div>
                                    <div class="mbr-glossy-string"></div>
                                </div>
                            </div>
                        </div>
                    `;
                } else {
                    html += `
                        <div class="mbr-slot" data-index="${i}">
                            <div class="mbr-balloon-wrap" data-index="${i}">
                                <div class="mbr-kawaii-balloon">
                                    <svg class="mbr-kawaii-svg" viewBox="0 0 84 140">
                                        <defs>
                                            <linearGradient id="mbr-grad-${i}" x1="0%" y1="0%" x2="100%" y2="100%">
                                                <stop offset="0%" stop-color="${kPreset.grad[0]}"/>
                                                <stop offset="100%" stop-color="${kPreset.grad[1]}"/>
                                            </linearGradient>
                                        </defs>
                                        <!-- Balloon Oval Body -->
                                        <path d="M 42 6 C 65 6 80 26 80 52 C 80 78 58 92 45 95 C 44 95 43 96 42 96 C 41 96 40 95 39 95 C 26 92 4 78 4 52 C 4 26 19 6 42 6 Z" fill="url(#mbr-grad-${i})"/>
                                        <!-- Specular Highlight -->
                                        <path d="M 22 14 C 32 9 42 9 48 11 C 45 14 36 14 26 18 C 23 20 20 23 18 27 C 17 24 19 18 22 14 Z" fill="#ffffff" opacity="0.65"/>
                                        <circle cx="21" cy="30" r="2.5" fill="#ffffff" opacity="0.5"/>
                                        <!-- Expressive Kawaii Face -->
                                        ${kPreset.faceSvg}
                                        <!-- Base Bow Knot -->
                                        <g transform="translate(42, 98)">
                                            <path d="M 0 0 C -10 -8 -16 2 -4 4 Z" fill="${kPreset.bow}"/>
                                            <path d="M 0 0 C 10 -8 16 2 4 4 Z" fill="${kPreset.bow}"/>
                                            <circle cx="0" cy="1" r="3.5" fill="${kPreset.bow}"/>
                                            <path d="M -2 3 Q -6 12 -4 18" stroke="${kPreset.ribbon}" stroke-width="2" stroke-linecap="round" fill="none"/>
                                            <path d="M 2 3 Q 6 12 4 18" stroke="${kPreset.ribbon}" stroke-width="2" stroke-linecap="round" fill="none"/>
                                        </g>
                                        <!-- Wavy Ribbon Streamer -->
                                        <path d="M 42 108 Q 36 116 42 122 Q 48 128 42 135" stroke="${kPreset.ribbon}" stroke-width="2.5" stroke-linecap="round" fill="none"/>
                                    </svg>
                                </div>
                            </div>
                        </div>
                    `;
                }
            }

            html += `
                </div>
                <div class="mbr-celebration-wrap" id="mbr-celebration-wrap">
                    <div class="mbr-final-banner">${escapeHtml(bannerText)}</div>
                </div>
            `;

            section.innerHTML = html;

            // Insertion
            if (w && typeof w.insertSectionBeforeFinal === 'function') {
                w.insertSectionBeforeFinal(d, section);
            } else {
                insertSectionBeforeFinal(d, section);
            }

            // State & Sound handling (mounted in DOM so BGM coordinator tracks playback cleanly)
            let poppedCount = 0;
            const createRevealAudio = (id, src) => {
                let el = d.getElementById(id);
                if (!el) {
                    el = d.createElement('audio');
                    el.id = id;
                    el.src = src;
                    el.preload = 'auto';
                    el.style.display = 'none';
                    (d.body || d.head)?.appendChild(el);
                }
                return el;
            };
            const popSound = createRevealAudio('magic-balloon-reveal-pop', '/assets/sounds/balloon-pop.mp3');
            const finalSound = createRevealAudio('magic-balloon-reveal-final', '/assets/sounds/final-revel.mp3');

            const progressBar = section.querySelector('#mbr-progress-bar');
            const countLabel = section.querySelector('#mbr-count-label');
            const celebrationWrap = section.querySelector('#mbr-celebration-wrap');
            // Burst particles helper
            function spawnParticles(slotEl, x, y, color) {
                const particleCount = 16;
                const colors = [color, '#ff758c', '#ffd166', '#70d6ff', '#ff99c8', '#ffffff'];
                for (let k = 0; k < particleCount; k++) {
                    const p = d.createElement('span');
                    p.className = 'mbr-particle';
                    const angle = (k / particleCount) * 2 * Math.PI + (Math.random() - 0.5) * 0.4;
                    const distance = Math.floor(Math.random() * 55 + 40);
                    const dx = Math.cos(angle) * distance + 'px';
                    const dy = Math.sin(angle) * distance + 'px';
                    p.style.setProperty('--dx', dx);
                    p.style.setProperty('--dy', dy);
                    p.style.left = '50%';
                    p.style.top = '40%';
                    p.style.backgroundColor = colors[k % colors.length];
                    slotEl.appendChild(p);
                    setTimeout(() => p.remove(), 750);
                }
            }

            // Confetti shower on all popped
            function triggerCelebrationConfetti() {
                const confettiContainer = d.createElement('div');
                confettiContainer.style.cssText = 'position: absolute; inset: -20px; pointer-events: none; overflow: hidden; z-index: 10;';
                const confettiColors = ['#ff4081', '#7b1fa2', '#ffeb3b', '#00e676', '#00b0ff', '#ff9100'];
                for (let i = 0; i < 40; i++) {
                    const c = d.createElement('div');
                    const size = Math.random() * 8 + 6;
                    c.style.cssText = `
                        position: absolute;
                        width: ${size}px;
                        height: ${size * (Math.random() > 0.5 ? 1 : 1.6)}px;
                        background: ${confettiColors[Math.floor(Math.random() * confettiColors.length)]};
                        top: -10px;
                        left: ${Math.random() * 100}%;
                        border-radius: 2px;
                        opacity: ${Math.random() * 0.7 + 0.3};
                        transform: rotate(${Math.random() * 360}deg);
                        transition: transform 2.2s cubic-bezier(0.2, 0.8, 0.4, 1), top 2.2s cubic-bezier(0.2, 0.8, 0.4, 1), opacity 2.2s ease;
                    `;
                    confettiContainer.appendChild(c);
                    setTimeout(() => {
                        c.style.top = (Math.random() * 80 + 20) + '%';
                        c.style.transform = `rotate(${Math.random() * 720}deg) scale(0.6)`;
                        c.style.opacity = '0';
                    }, 50);
                }
                section.appendChild(confettiContainer);
                setTimeout(() => confettiContainer.remove(), 2600);
            }

            // Balloon click handler
            const balloonWraps = section.querySelectorAll('.mbr-balloon-wrap');
            balloonWraps.forEach((wrap) => {
                wrap.addEventListener('click', function (e) {
                    e.stopPropagation();
                    const slot = wrap.closest('.mbr-slot');
                    const idx = parseInt(wrap.getAttribute('data-index'), 10);
                    if (wrap.classList.contains('popping')) return;

                    wrap.classList.add('popping');

                    // Audio play
                    try {
                        if (popSound) {
                            popSound.currentTime = 0;
                            popSound.play().catch(() => { });
                        }
                    } catch (err) { }

                    // Spawn particles
                    const themeObj = style === 'glossy'
                        ? glossyPresets[idx % glossyPresets.length]
                        : kawaiiPresets[idx % kawaiiPresets.length];
                    spawnParticles(slot, e.clientX, e.clientY, themeObj.cardColor);

                    // Replace with revealed card
                    setTimeout(() => {
                        wrap.remove();
                        const card = d.createElement('div');
                        card.className = 'mbr-revealed-card';
                        card.style.background = themeObj.cardBg;
                        card.innerHTML = `
                            <span class="mbr-card-icon">${icons[idx] || '✨'}</span>
                            <span class="mbr-card-word" style="color: ${themeObj.cardColor};">${escapeHtml(words[idx])}</span>
                        `;
                        slot.appendChild(card);

                        poppedCount++;
                        if (progressBar) {
                            progressBar.style.width = Math.round((poppedCount / count) * 100) + '%';
                        }
                        if (countLabel) {
                            countLabel.innerText = `${poppedCount} / ${count} popped`;
                        }

                        // Check completion
                        if (poppedCount === count) {
                            setTimeout(() => {
                                try {
                                    if (finalSound) {
                                        finalSound.currentTime = 0;
                                        finalSound.play().catch(() => { });
                                    }
                                } catch (e) { }

                                triggerCelebrationConfetti();
                                if (celebrationWrap) {
                                    celebrationWrap.style.display = 'block';
                                }
                            }, 350);
                        }
                    }, 350);
                });
            });

            const scrollFn = w.scrollToElement || (w.parent && w.parent.scrollToElement);
            if (scrollFn) scrollFn(d, section);
        },
        disable: function (d) {
            d && d.getElementById('magic-balloon-reveal-section') && d.getElementById('magic-balloon-reveal-section').remove();
            const s = d && d.getElementById('magic-mbr-styles');
            if (s) s.remove();
            ['magic-balloon-reveal-pop', 'magic-balloon-reveal-final'].forEach(audId => {
                const aud = d && d.getElementById(audId);
                if (aud) {
                    try { aud.pause(); aud.currentTime = 0; aud.src = ''; aud.load(); } catch (e) { }
                    aud.remove();
                }
            });
        }
    };

    // ══════════════════════════════════════════════════════════════════
    // 🫙 REASONS WHY YOU'RE SPECIAL – Lifelike Glass Jar & Unfolding Notes
    // ══════════════════════════════════════════════════════════════════
    featureMap.reasonsJar = {
        enable: function (d, w, userName, rawConfig) {
            if (!d || !w) return;
            injectFontsIfNeeded(d);

            const oldSec = d.getElementById('magic-reasons-jar-section');
            if (oldSec) oldSec.remove();
            const oldStyle = d.getElementById('magic-reasons-jar-styles');
            if (oldStyle) oldStyle.remove();

            let cfg = {};
            if (typeof rawConfig === 'object' && rawConfig !== null) {
                cfg = rawConfig;
            } else if (typeof rawConfig === 'string' && rawConfig.trim()) {
                try { cfg = JSON.parse(rawConfig); } catch (e) { cfg = { title: rawConfig }; }
            }

            const safeName = (userName && String(userName).trim()) ? String(userName).trim() : 'You';
            const themeKey = ['rose', 'starlight', 'sunshine'].includes(cfg.theme) ? cfg.theme : 'rose';
            const titleText = (cfg.title && String(cfg.title).trim()) ? String(cfg.title).trim() : "Reasons Why You're Special";
            const tagText = (cfg.tagLabel && String(cfg.tagLabel).trim()) ? String(cfg.tagLabel).trim() : `For ${safeName} 💖`;

            const defaultReasons = [
                'Your smile instantly lights up the entire room.',
                'You make even ordinary days feel like a celebration.',
                'Your kindness and warmth touch everyone around you.',
                'You always know how to make me laugh when I need it most.',
                'The way you care about the little things is pure magic.',
                'Simply being around you feels like home.'
            ];

            let reasons = Array.isArray(cfg.reasons)
                ? cfg.reasons.map(r => String(r || '').trim()).filter(Boolean).slice(0, 15)
                : [];
            if (reasons.length === 0) {
                reasons = [...defaultReasons];
            }

            const THEMES = {
                rose: {
                    bg: 'radial-gradient(circle at 50% 18%, #fffafb 0%, #ffeef4 58%, #fff6f0 100%)',
                    border: 'rgba(225, 29, 72, 0.18)',
                    accent: '#be123c',
                    accentSoft: 'rgba(225, 29, 72, 0.1)',
                    titleGrad: 'linear-gradient(135deg, #be123c 0%, #fb7185 100%)',
                    btnGrad: 'linear-gradient(135deg, #e11d48 0%, #f43f5e 100%)',
                    btnText: '#ffffff',
                    subColor: '#884c5e',
                    hintBg: 'rgba(255, 255, 255, 0.65)',
                    jarGlass: 'rgba(255, 255, 255, 0.52)',
                    jarTint: 'rgba(255, 224, 234, 0.25)',
                    jarStroke: '#f4a5b8',
                    lidTop: '#d4a373',
                    lidBottom: '#a97142',
                    ribbon: '#e11d48',
                    ribbonDark: '#9f1239',
                    tagBg: '#fffdf9',
                    tagText: '#9f1239',
                    cardBg: 'linear-gradient(155deg, #ffffff 0%, #fff7f9 62%, #ffedf2 100%)',
                    cardBorder: 'rgba(225, 29, 72, 0.22)',
                    cardText: '#3b1522',
                    firefly: '#fb7185',
                    noteColors: ['#fff1e6', '#fde2e4', '#fad2e1', '#f8edeb', '#ffe5d9', '#f4acb7', '#ffcad4'],
                    particles: ['💖', '✨', '🌸', '💕', '💫']
                },
                starlight: {
                    bg: 'radial-gradient(circle at 50% 16%, #2b1f52 0%, #1a1236 58%, #100b24 100%)',
                    border: 'rgba(216, 180, 254, 0.26)',
                    accent: '#f0abfc',
                    accentSoft: 'rgba(216, 180, 254, 0.14)',
                    titleGrad: 'linear-gradient(135deg, #f5d0fe 0%, #fde68a 100%)',
                    btnGrad: 'linear-gradient(135deg, #9333ea 0%, #ec4899 100%)',
                    btnText: '#ffffff',
                    subColor: '#d8cef2',
                    hintBg: 'rgba(168, 85, 247, 0.12)',
                    jarGlass: 'rgba(235, 225, 255, 0.16)',
                    jarTint: 'rgba(168, 85, 247, 0.14)',
                    jarStroke: '#d8b4fe',
                    lidTop: '#d4a373',
                    lidBottom: '#9c6644',
                    ribbon: '#db2777',
                    ribbonDark: '#9d174d',
                    tagBg: '#231746',
                    tagText: '#fde68a',
                    cardBg: 'linear-gradient(155deg, #2a1e4d 0%, #1e153b 65%, #160f2e 100%)',
                    cardBorder: 'rgba(253, 230, 138, 0.32)',
                    cardText: '#faf5ff',
                    firefly: '#fde68a',
                    noteColors: ['#fae8ff', '#fef3c7', '#fce7f3', '#ede9fe', '#ffedd5', '#f5d0fe', '#fde68a'],
                    particles: ['✨', '🌟', '💜', '💫', '🌙']
                },
                sunshine: {
                    bg: 'radial-gradient(circle at 50% 18%, #fffef7 0%, #fef3c7 58%, #fff7ed 100%)',
                    border: 'rgba(217, 119, 6, 0.22)',
                    accent: '#c2410c',
                    accentSoft: 'rgba(245, 158, 11, 0.14)',
                    titleGrad: 'linear-gradient(135deg, #b45309 0%, #ea580c 100%)',
                    btnGrad: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)',
                    btnText: '#ffffff',
                    subColor: '#7c5329',
                    hintBg: 'rgba(255, 255, 255, 0.65)',
                    jarGlass: 'rgba(255, 255, 255, 0.54)',
                    jarTint: 'rgba(254, 240, 138, 0.24)',
                    jarStroke: '#f59e0b',
                    lidTop: '#d4a373',
                    lidBottom: '#a97142',
                    ribbon: '#ea580c',
                    ribbonDark: '#9a3412',
                    tagBg: '#fffdf7',
                    tagText: '#9a3412',
                    cardBg: 'linear-gradient(155deg, #ffffff 0%, #fffbeb 62%, #fef3c7 100%)',
                    cardBorder: 'rgba(217, 119, 6, 0.26)',
                    cardText: '#432818',
                    firefly: '#f59e0b',
                    noteColors: ['#fffbeb', '#fde68a', '#ffedd5', '#fecdd3', '#fef3c7', '#fed7aa', '#fef9c3'],
                    particles: ['✨', '💛', '🌻', '🎉', '⭐']
                }
            };
            const th = THEMES[themeKey];

            const styleEl = d.createElement('style');
            styleEl.id = 'magic-reasons-jar-styles';
            styleEl.textContent = `
                #magic-reasons-jar-section {
                    width: 100%;
                    max-width: 680px;
                    margin: 34px auto;
                    padding: 32px 20px 34px;
                    border-radius: 30px;
                    background: ${th.bg};
                    border: 1.5px solid ${th.border};
                    box-shadow: 0 24px 56px rgba(0,0,0,0.11), inset 0 1px 0 rgba(255,255,255,0.55);
                    position: relative;
                    overflow: hidden;
                    text-align: center;
                    font-family: 'Outfit', 'Poppins', sans-serif;
                    box-sizing: border-box;
                }
                .mrj-ambient-firefly {
                    position: absolute;
                    width: 6px;
                    height: 6px;
                    border-radius: 50%;
                    background: ${th.firefly};
                    box-shadow: 0 0 10px 2px ${th.firefly};
                    opacity: 0;
                    pointer-events: none;
                    animation: mrjFireflyFloat var(--dur, 6s) ease-in-out infinite;
                    animation-delay: var(--delay, 0s);
                }
                @keyframes mrjFireflyFloat {
                    0%, 100% { opacity: 0; transform: translate(0, 0) scale(0.6); }
                    30%, 70% { opacity: 0.75; transform: translate(var(--fx, 14px), var(--fy, -22px)) scale(1.1); }
                }
                .mrj-header-title {
                    margin: 0 0 6px;
                    font-size: clamp(1.55rem, 4.2vw, 2.1rem);
                    font-weight: 900;
                    background: ${th.titleGrad};
                    -webkit-background-clip: text;
                    background-clip: text;
                    color: transparent;
                    line-height: 1.2;
                    position: relative;
                    z-index: 2;
                }
                .mrj-header-sub {
                    margin: 0 0 20px;
                    font-size: 0.92rem;
                    font-weight: 500;
                    color: ${th.subColor};
                    position: relative;
                    z-index: 2;
                }
                .mrj-stage {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 18px;
                    position: relative;
                    z-index: 2;
                }
                .mrj-jar-wrap {
                    position: relative;
                    width: 236px;
                    height: 278px;
                    cursor: pointer;
                    user-select: none;
                    -webkit-tap-highlight-color: transparent;
                    transform-origin: 50% 88%;
                    transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
                }
                .mrj-jar-wrap:hover {
                    transform: translateY(-4px) scale(1.025);
                }
                .mrj-jar-wrap:active {
                    transform: scale(0.97);
                }
                .mrj-jar-wrap.shaking {
                    animation: mrjRealShake 0.65s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
                }
                @keyframes mrjRealShake {
                    0% { transform: rotate(0deg) translateY(0); }
                    15% { transform: rotate(-6.5deg) translateY(-4px) scale(1.03); }
                    32% { transform: rotate(6deg) translateY(-7px) scale(1.04); }
                    48% { transform: rotate(-4.5deg) translateY(-3px) scale(1.02); }
                    66% { transform: rotate(3.2deg) translateY(-1px); }
                    82% { transform: rotate(-1.5deg) translateY(0); }
                    100% { transform: rotate(0deg) translateY(0); }
                }
                .mrj-lid-group {
                    transform-origin: 65px 38px;
                    transition: transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
                }
                .mrj-jar-wrap.lid-open .mrj-lid-group {
                    transform: translate(-10px, -26px) rotate(-18deg);
                }
                .mrj-tag-group {
                    transform-origin: 100px 52px;
                }
                .mrj-jar-wrap.shaking .mrj-tag-group {
                    animation: mrjTagSwing 0.95s ease-in-out;
                }
                @keyframes mrjTagSwing {
                    0%, 100% { transform: rotate(0deg); }
                    20% { transform: rotate(14deg); }
                    45% { transform: rotate(-11deg); }
                    70% { transform: rotate(6deg); }
                    85% { transform: rotate(-3deg); }
                }
                .mrj-slip {
                    transition: transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.35s ease;
                }
                .mrj-jar-wrap.shaking .mrj-slip {
                    animation: mrjSlipJostle 0.55s ease-in-out;
                }
                @keyframes mrjSlipJostle {
                    0%, 100% { transform: translate(var(--sx), var(--sy)) rotate(var(--sr)); }
                    35% { transform: translate(calc(var(--sx) + 2px), calc(var(--sy) - 7px)) rotate(calc(var(--sr) + 8deg)); }
                    70% { transform: translate(calc(var(--sx) - 2px), calc(var(--sy) - 3px)) rotate(calc(var(--sr) - 5deg)); }
                }
                .mrj-jar-shadow {
                    position: absolute;
                    bottom: 6px;
                    left: 50%;
                    transform: translateX(-50%);
                    width: 158px;
                    height: 22px;
                    border-radius: 50%;
                    background: radial-gradient(ellipse at center, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0) 72%);
                    pointer-events: none;
                    transition: transform 0.3s ease, opacity 0.3s ease;
                }
                .mrj-jar-wrap.shaking .mrj-jar-shadow {
                    transform: translateX(-50%) scale(0.86);
                    opacity: 0.65;
                }
                .mrj-flying-scroll {
                    position: absolute;
                    left: 50%;
                    top: 62px;
                    width: 38px;
                    height: 22px;
                    border-radius: 6px;
                    background: #fff9f2;
                    border: 1.5px solid ${th.accent};
                    box-shadow: 0 6px 18px rgba(0,0,0,0.16);
                    pointer-events: none;
                    z-index: 6;
                    opacity: 0;
                    transform: translate(-50%, 0) scale(0.5);
                }
                .mrj-flying-scroll::after {
                    content: '';
                    position: absolute;
                    left: 50%;
                    top: 0;
                    bottom: 0;
                    width: 5px;
                    transform: translateX(-50%);
                    background: ${th.ribbon};
                }
                .mrj-flying-scroll.animate {
                    animation: mrjScrollEject 0.62s cubic-bezier(0.22, 1, 0.36, 1) forwards;
                }
                @keyframes mrjScrollEject {
                    0% { opacity: 0; transform: translate(-50%, 36px) scale(0.4) rotate(-12deg); }
                    30% { opacity: 1; transform: translate(-50%, -28px) scale(1.15) rotate(8deg); }
                    75% { opacity: 1; transform: translate(-50%, -68px) scale(1.25) rotate(-4deg); }
                    100% { opacity: 0; transform: translate(-50%, -95px) scale(0.85) rotate(0deg); }
                }
                .mrj-particles-layer {
                    position: absolute;
                    inset: -40px -60px 0 -60px;
                    pointer-events: none;
                    overflow: visible;
                    z-index: 7;
                }
                .mrj-particle {
                    position: absolute;
                    left: 50%;
                    top: 28%;
                    font-size: 1.25rem;
                    opacity: 0;
                    animation: mrjFloatBurst 1.25s cubic-bezier(0.22, 1, 0.36, 1) forwards;
                }
                @keyframes mrjFloatBurst {
                    0% { opacity: 0; transform: translate(-50%, 10px) scale(0.3) rotate(0deg); }
                    22% { opacity: 1; }
                    100% { opacity: 0; transform: translate(calc(-50% + var(--tx, 0px)), var(--ty, -135px)) scale(1.22) rotate(var(--rot, 24deg)); }
                }
                .mrj-card-slot {
                    width: 100%;
                    max-width: 470px;
                    min-height: 142px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    perspective: 1000px;
                }
                .mrj-note-card {
                    width: 100%;
                    background: ${th.cardBg};
                    border: 1.5px solid ${th.cardBorder};
                    border-radius: 22px;
                    padding: 22px 24px;
                    box-shadow: 0 18px 38px rgba(0, 0, 0, 0.11), 0 2px 8px rgba(0, 0, 0, 0.05);
                    position: relative;
                    box-sizing: border-box;
                    transform-origin: 50% 0%;
                    animation: mrjCardUnfold 0.58s cubic-bezier(0.22, 1, 0.36, 1) forwards;
                    transition: transform 0.22s ease;
                }
                .mrj-note-card::before {
                    content: '❝';
                    position: absolute;
                    top: 10px;
                    left: 16px;
                    font-size: 2rem;
                    line-height: 1;
                    color: ${th.accent};
                    opacity: 0.18;
                    pointer-events: none;
                }
                @keyframes mrjCardUnfold {
                    0% {
                        opacity: 0;
                        transform: translateY(-24px) rotateX(-68deg) scale(0.86);
                    }
                    60% {
                        opacity: 1;
                        transform: translateY(3px) rotateX(6deg) scale(1.015);
                    }
                    100% {
                        opacity: 1;
                        transform: translateY(0) rotateX(0deg) scale(1);
                    }
                }
                .mrj-note-badge {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    font-size: 0.72rem;
                    font-weight: 800;
                    letter-spacing: 0.6px;
                    text-transform: uppercase;
                    padding: 4px 12px;
                    border-radius: 20px;
                    background: ${th.accentSoft};
                    color: ${th.accent};
                    margin-bottom: 10px;
                }
                .mrj-note-text {
                    margin: 0;
                    font-size: 1.14rem;
                    font-weight: 700;
                    line-height: 1.55;
                    color: ${th.cardText};
                    animation: mrjTextFade 0.55s ease 0.12s both;
                }
                @keyframes mrjTextFade {
                    from { opacity: 0; transform: translateY(6px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                .mrj-placeholder-hint {
                    font-size: 0.92rem;
                    font-weight: 600;
                    color: ${th.subColor};
                    opacity: 0.88;
                    padding: 18px 14px;
                    border: 1.5px dashed ${th.border};
                    border-radius: 18px;
                    width: 100%;
                    box-sizing: border-box;
                    background: ${th.hintBg};
                    backdrop-filter: blur(4px);
                }
                .mrj-controls {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 10px;
                    flex-wrap: wrap;
                }
                .mrj-draw-btn {
                    background: ${th.btnGrad};
                    color: ${th.btnText};
                    border: none;
                    border-radius: 999px;
                    padding: 12px 26px;
                    font-size: 0.95rem;
                    font-weight: 800;
                    cursor: pointer;
                    box-shadow: 0 10px 24px ${th.accentSoft};
                    transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease;
                    font-family: inherit;
                }
                .mrj-draw-btn:hover {
                    transform: translateY(-2px) scale(1.03);
                    box-shadow: 0 14px 28px ${th.accentSoft};
                }
                .mrj-draw-btn:active {
                    transform: scale(0.96);
                }
                .mrj-progress-pill {
                    font-size: 0.78rem;
                    font-weight: 800;
                    padding: 8px 14px;
                    border-radius: 999px;
                    background: ${th.accentSoft};
                    color: ${th.accent};
                }
                .mrj-all-list {
                    margin-top: 12px;
                    width: 100%;
                    max-width: 480px;
                    display: none;
                    flex-direction: column;
                    gap: 8px;
                    text-align: left;
                }
                .mrj-all-item {
                    background: ${th.cardBg};
                    border: 1px solid ${th.cardBorder};
                    color: ${th.cardText};
                    border-radius: 14px;
                    padding: 10px 14px;
                    font-size: 0.86rem;
                    font-weight: 600;
                    display: flex;
                    gap: 8px;
                    align-items: flex-start;
                    animation: mrjTextFade 0.35s ease both;
                }
                @media (max-width: 640px) {
                    #magic-reasons-jar-section {
                        padding: 24px 14px 26px;
                        border-radius: 24px;
                        margin: 24px auto;
                    }
                    .mrj-note-card {
                        padding: 18px 16px;
                    }
                }
            `;
            d.head.appendChild(styleEl);

            const section = d.createElement('section');
            section.id = 'magic-reasons-jar-section';

            const escapedTitle = titleText.replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const escapedTag = tagText.replace(/</g, '&lt;').replace(/>/g, '&gt;');

            // Ambient fireflies
            const firefliesHtml = Array.from({ length: 8 }).map((_, i) => {
                const left = 10 + ((i * 11) % 82);
                const top = 12 + ((i * 17) % 72);
                const fx = ((i % 2 === 0 ? 1 : -1) * (10 + i * 3)) + 'px';
                const fy = (-16 - (i % 4) * 8) + 'px';
                const dur = (4.5 + (i % 3) * 1.4).toFixed(1) + 's';
                const delay = (i * 0.55).toFixed(2) + 's';
                return `<span class="mrj-ambient-firefly" style="left:${left}%;top:${top}%;--fx:${fx};--fy:${fy};--dur:${dur};--delay:${delay};"></span>`;
            }).join('');

            // Rolled parchment scrolls + folded origami hearts + twinkling fairy stars inside jar
            const slipPositions = [
                { x: 64, y: 184, r: -18 }, { x: 100, y: 190, r: 8 }, { x: 134, y: 182, r: -10 },
                { x: 76, y: 164, r: 20 }, { x: 114, y: 162, r: -14 }, { x: 140, y: 158, r: 16 },
                { x: 62, y: 144, r: -12 }, { x: 98, y: 142, r: 6 }, { x: 130, y: 140, r: -22 },
                { x: 80, y: 124, r: 15 }, { x: 116, y: 122, r: -11 }, { x: 94, y: 106, r: 4 },
                { x: 68, y: 110, r: -20 }, { x: 126, y: 108, r: 18 }, { x: 102, y: 174, r: -5 }
            ];

            const slipsSvg = reasons.map((_, idx) => {
                const pos = slipPositions[idx % slipPositions.length];
                const col = th.noteColors[idx % th.noteColors.length];
                const isHeart = idx % 3 === 1;
                if (isHeart) {
                    return `<g class="mrj-slip" data-slip-idx="${idx}" style="--sx:${pos.x}px;--sy:${pos.y}px;--sr:${pos.r}deg;transform:translate(${pos.x}px, ${pos.y}px) rotate(${pos.r}deg)">
                        <path d="M0,10 C-14,0 -18,-10 -9,-15 C-3,-18 0,-12 0,-10 C0,-12 3,-18 9,-15 C18,-10 14,0 0,10 Z"
                              fill="${col}" stroke="rgba(255,255,255,0.65)" stroke-width="1.2"/>
                        <path d="M-7,-10 C-4,-13 -1,-11 0,-8" stroke="rgba(255,255,255,0.55)" stroke-width="1.5" stroke-linecap="round" fill="none"/>
                    </g>`;
                }
                return `<g class="mrj-slip" data-slip-idx="${idx}" style="--sx:${pos.x}px;--sy:${pos.y}px;--sr:${pos.r}deg;transform:translate(${pos.x}px, ${pos.y}px) rotate(${pos.r}deg)">
                    <rect x="-19" y="-9.5" width="38" height="19" rx="7" fill="${col}" stroke="rgba(255,255,255,0.6)" stroke-width="1"/>
                    <ellipse cx="-16" cy="0" rx="3.2" ry="8.5" fill="rgba(0,0,0,0.08)"/>
                    <ellipse cx="16" cy="0" rx="3.2" ry="8.5" fill="rgba(255,255,255,0.28)"/>
                    <rect x="-3.5" y="-9.5" width="7" height="19" rx="1.5" fill="${th.ribbon}" opacity="0.82"/>
                    <circle cx="0" cy="0" r="2.6" fill="${th.ribbonDark}" opacity="0.75"/>
                    <line x1="-12" y1="-5" x2="-6" y2="-5" stroke="rgba(255,255,255,0.65)" stroke-width="1.4" stroke-linecap="round"/>
                    <line x1="6" y1="-5" x2="12" y2="-5" stroke="rgba(255,255,255,0.65)" stroke-width="1.4" stroke-linecap="round"/>
                </g>`;
            }).join('');

            const fairyLightsSvg = `
                <g opacity="0.85">
                    <circle cx="58" cy="172" r="3" fill="#fff7d6"><animate attributeName="opacity" values="0.35;1;0.35" dur="2.6s" repeatCount="indefinite"/></circle>
                    <circle cx="142" cy="166" r="2.8" fill="#fff7d6"><animate attributeName="opacity" values="0.9;0.3;0.9" dur="3.1s" repeatCount="indefinite"/></circle>
                    <circle cx="88" cy="116" r="2.5" fill="#fff7d6"><animate attributeName="opacity" values="0.4;1;0.4" dur="2.2s" repeatCount="indefinite"/></circle>
                    <circle cx="122" cy="196" r="3.2" fill="#fff7d6"><animate attributeName="opacity" values="1;0.35;1" dur="2.9s" repeatCount="indefinite"/></circle>
                </g>
            `;

            section.innerHTML = `
                ${firefliesHtml}
                <h2 class="mrj-header-title">${escapedTitle}</h2>
                <p class="mrj-header-sub">Tap the jar to pull out &amp; unfold a special note ✨</p>
                <div class="mrj-stage">
                    <div class="mrj-jar-wrap" id="mrjJarWrap" role="button" tabindex="0" aria-label="Tap the jar to draw a reason">
                        <div class="mrj-jar-shadow"></div>
                        <div class="mrj-flying-scroll" id="mrjFlyingScroll"></div>
                        <div class="mrj-particles-layer" id="mrjParticles"></div>
                        <svg viewBox="0 0 220 260" width="236" height="278" xmlns="http://www.w3.org/2000/svg">
                            <defs>
                                <linearGradient id="mrjGlassBodyGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                                    <stop offset="0%" stop-color="rgba(255,255,255,0.78)"/>
                                    <stop offset="12%" stop-color="${th.jarGlass}"/>
                                    <stop offset="50%" stop-color="${th.jarTint}"/>
                                    <stop offset="88%" stop-color="${th.jarGlass}"/>
                                    <stop offset="100%" stop-color="rgba(255,255,255,0.72)"/>
                                </linearGradient>
                                <radialGradient id="mrjInnerGlow" cx="50%" cy="58%" r="48%">
                                    <stop offset="0%" stop-color="rgba(255,255,255,0.65)"/>
                                    <stop offset="70%" stop-color="${th.jarTint}"/>
                                    <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
                                </radialGradient>
                                <linearGradient id="mrjCorkGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                                    <stop offset="0%" stop-color="${th.lidTop}"/>
                                    <stop offset="28%" stop-color="${th.lidBottom}"/>
                                    <stop offset="68%" stop-color="${th.lidTop}"/>
                                    <stop offset="100%" stop-color="${th.lidBottom}"/>
                                </linearGradient>
                                <filter id="mrjSoftShadow" x="-15%" y="-15%" width="130%" height="130%">
                                    <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="rgba(0,0,0,0.12)"/>
                                </filter>
                                <clipPath id="mrjJarInnerClip">
                                    <path d="M44,92 L176,92 L176,204 C176,222 162,233 142,233 L78,233 C58,233 44,222 44,204 Z"/>
                                </clipPath>
                            </defs>

                            <!-- Back Glass Rim -->
                            <ellipse cx="110" cy="54" rx="46" ry="7.5" fill="rgba(255,255,255,0.5)" stroke="rgba(255,255,255,0.85)" stroke-width="1.5"/>

                            <!-- Jar Outer Glass Silhouette (Soft Crystal Edge) -->
                            <path d="M64,54 L156,54 L161,68 C178,80 182,100 182,128 L182,204 C182,228 164,242 140,242 L80,242 C56,242 38,228 38,204 L38,128 C38,100 42,80 59,68 Z"
                                  fill="url(#mrjGlassBodyGrad)" stroke="${th.jarStroke}" stroke-opacity="0.55" stroke-width="1.8"/>

                            <!-- Inner Warm Glow -->
                            <ellipse cx="110" cy="164" rx="64" ry="66" fill="url(#mrjInnerGlow)"/>

                            <!-- Rolled Paper Notes & Origami Hearts Inside -->
                            <g id="mrjSlipsGroup" transform="translate(10, 8)" clip-path="url(#mrjJarInnerClip)">
                                ${slipsSvg}
                                ${fairyLightsSvg}
                            </g>

                            <!-- Mason Jar Glass Screw Threads -->
                            <path d="M62,59 Q110,63 158,59" stroke="rgba(255,255,255,0.85)" stroke-width="2.2" fill="none" stroke-linecap="round"/>
                            <path d="M60,65 Q110,69 160,65" stroke="${th.jarStroke}" stroke-opacity="0.35" stroke-width="1.5" fill="none" stroke-linecap="round"/>

                            <!-- Thick Refractive Glass Base & Specular Highlights -->
                            <path d="M50,100 C46,136 46,180 51,214" stroke="rgba(255,255,255,0.88)" stroke-width="6.5" stroke-linecap="round" fill="none"/>
                            <path d="M61,110 C59,138 59,165 61,188" stroke="rgba(255,255,255,0.45)" stroke-width="2.2" stroke-linecap="round" fill="none"/>
                            <path d="M169,112 C171,144 171,182 167,208" stroke="rgba(255,255,255,0.52)" stroke-width="3.5" stroke-linecap="round" fill="none"/>
                            <path d="M62,228 Q110,238 158,228" stroke="rgba(255,255,255,0.78)" stroke-width="5" stroke-linecap="round" fill="none"/>
                            <path d="M74,235 Q110,242 146,235" stroke="${th.jarStroke}" stroke-opacity="0.28" stroke-width="2" stroke-linecap="round" fill="none"/>

                            <!-- Realistic Cork Lid (Animates Up & Tilts Open) -->
                            <g class="mrj-lid-group" filter="url(#mrjSoftShadow)">
                                <path d="M72,22 C72,18 148,18 148,22 L150,44 C150,47 70,47 70,44 Z" fill="url(#mrjCorkGrad)"/>
                                <ellipse cx="110" cy="21" rx="38" ry="5.5" fill="${th.lidTop}"/>
                                <circle cx="86" cy="30" r="1.2" fill="rgba(0,0,0,0.14)"/>
                                <circle cx="95" cy="36" r="1.5" fill="rgba(0,0,0,0.12)"/>
                                <circle cx="122" cy="29" r="1.3" fill="rgba(0,0,0,0.15)"/>
                                <circle cx="132" cy="35" r="1.1" fill="rgba(0,0,0,0.12)"/>
                                <rect x="64" y="42" width="92" height="10" rx="5" fill="${th.lidBottom}"/>
                            </g>

                            <!-- Silk Ribbon Wrap & 3D Bow with Flowing Tails -->
                            <path d="M58,58 Q110,63 162,58 L163,66 Q110,71 57,66 Z" fill="${th.ribbon}"/>
                            <g transform="translate(110, 62)">
                                <path d="M-3,2 C-12,12 -18,22 -22,28 L-14,27 C-10,20 -6,12 -1,4 Z" fill="${th.ribbonDark}"/>
                                <path d="M3,2 C12,12 18,22 22,28 L14,27 C10,20 6,12 1,4 Z" fill="${th.ribbonDark}"/>
                                <path d="M-2,0 C-18,-13 -26,4 -4,4 Z" fill="${th.ribbon}" stroke="${th.ribbonDark}" stroke-width="0.8"/>
                                <path d="M2,0 C18,-13 26,4 4,4 Z" fill="${th.ribbon}" stroke="${th.ribbonDark}" stroke-width="0.8"/>
                                <rect x="-4.5" y="-4.5" width="9" height="9" rx="3.5" fill="${th.ribbonDark}"/>
                            </g>

                            <!-- Hanging Boutique Gift Tag (Swings on Shake) -->
                            <g class="mrj-tag-group" filter="url(#mrjSoftShadow)">
                                <line x1="110" y1="66" x2="110" y2="75" stroke="${th.ribbonDark}" stroke-width="2" stroke-linecap="round"/>
                                <g transform="translate(110, 88)">
                                    <rect x="-58" y="-14" width="116" height="28" rx="14" fill="${th.tagBg}" stroke="${th.ribbon}" stroke-width="1.6"/>
                                    <rect x="-55" y="-11" width="110" height="22" rx="11" fill="none" stroke="${th.ribbon}" stroke-opacity="0.28" stroke-dasharray="3 2" stroke-width="1"/>
                                    <circle cx="0" cy="-10" r="2.4" fill="#fbbf24" stroke="${th.ribbonDark}" stroke-width="0.8"/>
                                    <text x="0" y="4.5" text-anchor="middle" font-size="10.5" font-weight="800" fill="${th.tagText}" font-family="Outfit, sans-serif">${escapedTag.slice(0, 20)}</text>
                                </g>
                            </g>
                        </svg>
                    </div>

                    <div class="mrj-card-slot" id="mrjCardSlot">
                        <div class="mrj-placeholder-hint">✨ ${reasons.length} rolled notes are waiting inside — tap the jar to draw one!</div>
                    </div>

                    <div class="mrj-controls">
                        <button type="button" class="mrj-draw-btn" id="mrjDrawBtn">✨ Draw a Reason</button>
                        <span class="mrj-progress-pill" id="mrjProgress">0 / ${reasons.length} Drawn</span>
                    </div>

                    <div class="mrj-all-list" id="mrjAllList"></div>
                </div>
            `;

            if (typeof w.insertSectionBeforeFinal === 'function') {
                w.insertSectionBeforeFinal(d, section);
            } else {
                insertSectionBeforeFinal(d, section);
            }

            let remainingIndices = reasons.map((_, i) => i);
            for (let i = remainingIndices.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [remainingIndices[i], remainingIndices[j]] = [remainingIndices[j], remainingIndices[i]];
            }
            const drawnHistory = [];
            let isAnimating = false;

            const jarWrap = section.querySelector('#mrjJarWrap');
            const flyingScroll = section.querySelector('#mrjFlyingScroll');
            const particlesLayer = section.querySelector('#mrjParticles');
            const cardSlot = section.querySelector('#mrjCardSlot');
            const drawBtn = section.querySelector('#mrjDrawBtn');
            const progressEl = section.querySelector('#mrjProgress');
            const allListEl = section.querySelector('#mrjAllList');

            function playRealJarSound() {
                try {
                    const AudioCtx = w.AudioContext || w.webkitAudioContext;
                    if (!AudioCtx) return;
                    const ctx = new AudioCtx();
                    const now = ctx.currentTime;

                    // Soft cork pop
                    const popOsc = ctx.createOscillator();
                    const popGain = ctx.createGain();
                    popOsc.type = 'sine';
                    popOsc.frequency.setValueAtTime(240, now);
                    popOsc.frequency.exponentialRampToValueAtTime(520, now + 0.06);
                    popGain.gain.setValueAtTime(0.08, now);
                    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
                    popOsc.connect(popGain);
                    popGain.connect(ctx.destination);
                    popOsc.start(now);
                    popOsc.stop(now + 0.09);

                    // Warm harp chime on card unfold
                    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
                        const t0 = now + 0.28 + idx * 0.055;
                        const osc = ctx.createOscillator();
                        const gain = ctx.createGain();
                        osc.type = 'triangle';
                        osc.frequency.setValueAtTime(freq, t0);
                        gain.gain.setValueAtTime(0.001, t0);
                        gain.gain.exponentialRampToValueAtTime(0.055, t0 + 0.02);
                        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
                        osc.connect(gain);
                        gain.connect(ctx.destination);
                        osc.start(t0);
                        osc.stop(t0 + 0.36);
                    });
                } catch (e) { }
            }

            function spawnParticles() {
                if (!particlesLayer) return;
                particlesLayer.innerHTML = '';
                for (let i = 0; i < 12; i++) {
                    const p = d.createElement('span');
                    p.className = 'mrj-particle';
                    p.textContent = th.particles[i % th.particles.length];
                    const tx = (Math.random() - 0.5) * 200;
                    const ty = -75 - Math.random() * 105;
                    const rot = (Math.random() - 0.5) * 80;
                    p.style.setProperty('--tx', `${tx.toFixed(0)}px`);
                    p.style.setProperty('--ty', `${ty.toFixed(0)}px`);
                    p.style.setProperty('--rot', `${rot.toFixed(0)}deg`);
                    p.style.animationDelay = `${(0.14 + i * 0.025).toFixed(2)}s`;
                    particlesLayer.appendChild(p);
                }
            }

            function refillJar() {
                remainingIndices = reasons.map((_, i) => i);
                for (let i = remainingIndices.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [remainingIndices[i], remainingIndices[j]] = [remainingIndices[j], remainingIndices[i]];
                }
                drawnHistory.length = 0;
                section.querySelectorAll('.mrj-slip').forEach(el => { el.style.opacity = '1'; });
                if (allListEl) {
                    allListEl.style.display = 'none';
                    allListEl.innerHTML = '';
                }
                if (progressEl) progressEl.textContent = `0 / ${reasons.length} Drawn`;
                if (drawBtn) drawBtn.textContent = '✨ Draw a Reason';
                if (cardSlot) {
                    cardSlot.innerHTML = `<div class="mrj-placeholder-hint">✨ Jar refilled! Tap the jar to pull out a note...</div>`;
                }
            }

            function drawNextReason() {
                if (isAnimating) return;
                if (remainingIndices.length === 0) {
                    refillJar();
                    return;
                }

                isAnimating = true;
                playRealJarSound();

                // Stage 1: Shake jar & pop cork lid open
                if (jarWrap) {
                    jarWrap.classList.remove('shaking', 'lid-open');
                    void jarWrap.offsetWidth;
                    jarWrap.classList.add('shaking', 'lid-open');
                }

                // Stage 2: Eject rolled scroll & sparkle burst
                setTimeout(() => {
                    if (flyingScroll) {
                        flyingScroll.classList.remove('animate');
                        void flyingScroll.offsetWidth;
                        flyingScroll.classList.add('animate');
                    }
                    spawnParticles();
                }, 140);

                // Stage 3: Unfold keepsake note card & close lid
                setTimeout(() => {
                    const nextIdx = remainingIndices.pop();
                    drawnHistory.push(reasons[nextIdx]);

                    const slipEl = section.querySelector(`.mrj-slip[data-slip-idx="${nextIdx}"]`);
                    if (slipEl) slipEl.style.opacity = '0.18';

                    const drawnCount = drawnHistory.length;
                    const safeReason = reasons[nextIdx].replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    if (cardSlot) {
                        cardSlot.innerHTML = `
                            <div class="mrj-note-card">
                                <div class="mrj-note-badge">💖 Reason #${drawnCount} of ${reasons.length}</div>
                                <p class="mrj-note-text">“${safeReason}”</p>
                            </div>
                        `;
                    }
                    if (progressEl) progressEl.textContent = `${drawnCount} / ${reasons.length} Drawn`;

                    if (remainingIndices.length === 0) {
                        if (drawBtn) drawBtn.textContent = '🔄 Refill the Jar';
                        if (allListEl) {
                            allListEl.style.display = 'flex';
                            allListEl.innerHTML = drawnHistory.map((txt, idx) =>
                                `<div class="mrj-all-item"><span>${th.particles[idx % th.particles.length]}</span><span>${txt.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span></div>`
                            ).join('');
                        }
                    } else if (drawBtn) {
                        drawBtn.textContent = '✨ Draw Another';
                    }

                    setTimeout(() => {
                        if (jarWrap) jarWrap.classList.remove('lid-open', 'shaking');
                        isAnimating = false;
                    }, 360);
                }, 460);
            }

            if (jarWrap) {
                jarWrap.addEventListener('click', drawNextReason);
                jarWrap.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        drawNextReason();
                    }
                });
            }
            if (drawBtn) {
                drawBtn.addEventListener('click', drawNextReason);
            }

            const scrollFn = w.scrollToElement || (w.parent && w.parent.scrollToElement);
            if (scrollFn) scrollFn(d, section);
        },
        disable: function (d) {
            if (!d) return;
            const sec = d.getElementById('magic-reasons-jar-section');
            if (sec) sec.remove();
            const st = d.getElementById('magic-reasons-jar-styles');
            if (st) st.remove();
        }
    };

    // ══════════════════════════════════════════════════════════════════
    // 💖 ASSEMBLE THE HEART – Ultra-Smooth Butter UI Edition
    // ══════════════════════════════════════════════════════════════════
    featureMap.assembleHeart = {
        enable: function (d, w, userName, customConfig, images) {
            if (!d) return;
            const existing = d.getElementById('magic-assemble-heart-section');
            if (existing) existing.remove();

            const cfg = (typeof customConfig === 'object' && customConfig !== null) ? customConfig : {};
            const style = cfg.style || 'photo'; // 'photo' or 'gem'
            const pieceCount = parseInt(cfg.pieceCount, 10) === 6 ? 6 : 4;
            const targetImg = (images && Array.isArray(images) && images[0]) ? images[0] : (cfg.image || '');
            const lang = (w && w.currentLang) || (typeof window !== 'undefined' && window.currentLang) || 'en';
            const isHi = lang === 'hi';
            const defaultMsg = isHi ? 'मेरे दिल का हर टुकड़ा सिर्फ तुम्हारा है 💖' : 'Every piece of my heart belongs to you, always and forever 💖';
            const loveMsg = cfg.message || defaultMsg;
            const titleText = cfg.title || (isHi ? '💖 दिल के टुकड़े जोड़ें' : '💖 Assemble The Heart');
            const subtitleText = cfg.subtitle || (isHi ? 'एक टुकड़ा गायब है... छूकर पूरा करें ✨' : 'A piece of my heart is missing... Tap to assemble ✨');
            const buttonText = cfg.buttonText || (isHi ? 'टुकड़े जोड़ें ✨' : 'Assemble Pieces ✨');

            // Inject Butter Styles
            if (!d.getElementById('magic-puzzle-butter-styles')) {
                const st = d.createElement('style');
                st.id = 'magic-puzzle-butter-styles';
                st.textContent = `
                    @keyframes butterFloatA {
                        0%, 100% { transform: translateY(0px) rotate(0deg); }
                        50% { transform: translateY(-8px) rotate(2.5deg); }
                    }
                    @keyframes butterFloatB {
                        0%, 100% { transform: translateY(0px) rotate(0deg); }
                        50% { transform: translateY(-9px) rotate(-2.5deg); }
                    }
                    @keyframes butterPulse {
                        0%, 100% { transform: scale(1); filter: drop-shadow(0 4px 16px rgba(255, 64, 129, 0.35)); }
                        50% { transform: scale(1.04); filter: drop-shadow(0 8px 28px rgba(255, 64, 129, 0.7)); }
                    }
                    @keyframes butterHeartBeat {
                        0% { transform: scale(1); }
                        14% { transform: scale(1.14); filter: drop-shadow(0 0 28px rgba(255, 64, 129, 0.9)); }
                        28% { transform: scale(1); }
                        42% { transform: scale(1.08); filter: drop-shadow(0 0 20px rgba(255, 64, 129, 0.7)); }
                        70% { transform: scale(1); }
                    }
                    @keyframes kintsugiFlow {
                        0% { stroke-dashoffset: 400; opacity: 0; filter: drop-shadow(0 0 2px #ffd700); }
                        25% { opacity: 1; }
                        100% { stroke-dashoffset: 0; opacity: 1; filter: drop-shadow(0 0 10px #ffd700) drop-shadow(0 0 22px #fff59d); }
                    }
                    @keyframes butterSlideUp {
                        0% { opacity: 0; transform: translate(-50%, 30px); }
                        100% { opacity: 1; transform: translate(-50%, 0); }
                    }
                    @keyframes kintsugiFade {
                        0% { opacity: 1; }
                        100% { opacity: 0.35; filter: drop-shadow(0 0 4px #ffd700); }
                    }
                    .magic-butter-card {
                        width: 90%;
                        max-width: 460px;
                        margin: 28px auto;
                        background: linear-gradient(135deg, rgba(255, 255, 255, 0.95) 0%, rgba(255, 240, 246, 0.98) 100%);
                        border: 2px dashed rgba(255, 64, 129, 0.45);
                        border-radius: 26px;
                        padding: 24px 20px;
                        box-shadow: 0 14px 40px rgba(255, 64, 129, 0.15), 0 2px 10px rgba(0,0,0,0.03);
                        cursor: pointer;
                        text-align: center;
                        position: relative;
                        overflow: hidden;
                        transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.3s;
                        box-sizing: border-box;
                    }
                    .magic-butter-card:hover {
                        transform: translateY(-4px) scale(1.015);
                        box-shadow: 0 20px 48px rgba(255, 64, 129, 0.25);
                        border-color: #ff4081;
                    }
                    .magic-butter-overlay {
                        position: fixed;
                        inset: 0;
                        z-index: 2147483640;
                        background: radial-gradient(circle at 50% 35%, #231238 0%, #0d0618 100%);
                        backdrop-filter: blur(16px);
                        -webkit-backdrop-filter: blur(16px);
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: center;
                        gap: 10px;
                        padding: 14px 14px 18px;
                        box-sizing: border-box;
                        overflow-x: hidden;
                        overflow-y: auto;
                        user-select: none;
                        -webkit-user-select: none;
                    }
                    .magic-butter-piece {
                        cursor: grab;
                        touch-action: none;
                        user-select: none;
                        -webkit-user-select: none;
                        -webkit-user-drag: none;
                        transition: transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1), filter 0.22s;
                        filter: drop-shadow(0 8px 18px rgba(0,0,0,0.55));
                    }
                    .magic-butter-piece:active {
                        cursor: grabbing;
                        filter: drop-shadow(0 16px 32px rgba(255, 64, 129, 0.65)) drop-shadow(0 0 14px rgba(255, 215, 0, 0.6));
                    }
                    .magic-butter-piece.snapped {
                        cursor: default;
                        pointer-events: none;
                        filter: drop-shadow(0 2px 8px rgba(0,0,0,0.3));
                    }
                `;
                d.head.appendChild(st);
            }

            // Inline Checkpoint Section
            const section = d.createElement('section');
            section.id = 'magic-assemble-heart-section';
            section.style.cssText = 'width: 100%; display: flex; justify-content: center; margin: 26px 0;';

            const card = d.createElement('div');
            card.className = 'magic-butter-card';
            card.style.cssText = 'width: 92%; max-width: 440px; margin: 30px auto; background: linear-gradient(150deg, #ffffff 0%, #fff7fb 55%, #fffbf2 100%); border: 1.5px solid rgba(255, 64, 129, 0.35); border-radius: 32px; padding: 30px 24px; box-shadow: 0 18px 45px rgba(216, 27, 96, 0.12), inset 0 0 0 1px rgba(255, 255, 255, 0.9), 0 0 20px rgba(255, 215, 0, 0.15); cursor: pointer; text-align: center; position: relative; overflow: hidden; transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.3s;';
            card.innerHTML = `
                <div style="position: absolute; top: 14px; left: 18px; font-size: 0.95rem; opacity: 0.55;">✨</div>
                <div style="position: absolute; top: 14px; right: 18px; font-size: 0.95rem; opacity: 0.55;">✨</div>
                <div style="width: 86px; height: 86px; margin: 0 auto 14px; position: relative; display: flex; align-items: center; justify-content: center;">
                    <svg viewBox="0 0 320 320" style="width: 100%; height: 100%; animation: butterPulse 2.4s infinite ease-in-out; filter: drop-shadow(0 8px 20px rgba(255, 64, 129, 0.38));">
                        <defs>
                            <linearGradient id="butterTeaserGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stop-color="#ff4081" />
                                <stop offset="100%" stop-color="#d81b60" />
                            </linearGradient>
                        </defs>
                        <path d="M160,68 C125,28 36,48 36,122 C36,185 105,232 160,276 C215,232 284,185 284,122 C284,48 195,28 160,68 Z" fill="rgba(255, 64, 129, 0.08)" stroke="url(#butterTeaserGrad)" stroke-width="2.8" stroke-dasharray="6 6" />
                        <text x="160" y="172" font-size="64" text-anchor="middle" dominant-baseline="middle">💖</text>
                    </svg>
                </div>
                <h3 id="assemble-heart-title" style="margin: 0 0 6px; font-family: 'Playfair Display', Georgia, serif; font-size: 1.42rem; color: #2e1525; font-weight: 700; letter-spacing: 0.2px;">${escapeHtml(titleText)}</h3>
                <p id="assemble-heart-subtitle" style="margin: 0 0 18px; font-size: 0.88rem; color: #666; font-weight: 500;">${escapeHtml(subtitleText)}</p>
                <div style="display: inline-flex; align-items: center; gap: 8px; background: linear-gradient(135deg, #ff4081 0%, #d81b60 100%); color: #fff; font-size: 0.86rem; font-weight: 700; padding: 10px 24px; border-radius: 25px; box-shadow: 0 6px 20px rgba(216, 27, 96, 0.38); transition: transform 0.2s;">
                    <span id="assemble-heart-btn-text">${escapeHtml(buttonText)}</span>
                </div>
            `;

            section.appendChild(card);
            insertSectionBeforeFinal(d, section);
            const scrollFn = (w && w.scrollToElement) || (w && w.parent && w.parent.scrollToElement) || (typeof scrollToElement === 'function' ? scrollToElement : null);
            if (scrollFn) scrollFn(d, section);

            // Web Audio API Chimes (Harmonic Bells)
            const playChime = (step) => {
                try {
                    const targetWin = w || window;
                    const AC = targetWin.AudioContext || targetWin.webkitAudioContext;
                    if (!AC) return;
                    if (!targetWin.__puzzleAC) targetWin.__puzzleAC = new AC();
                    const ac = targetWin.__puzzleAC;
                    if (ac.state === 'suspended') ac.resume().catch(() => { });
                    const freqs = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50];
                    const f = freqs[Math.min(step, freqs.length - 1)];
                    const now = ac.currentTime;

                    const osc1 = ac.createOscillator();
                    const osc2 = ac.createOscillator();
                    const gain = ac.createGain();

                    osc1.type = 'sine';
                    osc1.frequency.setValueAtTime(f, now);
                    osc2.type = 'triangle';
                    osc2.frequency.setValueAtTime(f * 2, now);

                    gain.gain.setValueAtTime(0.3, now);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

                    osc1.connect(gain);
                    osc2.connect(gain);
                    gain.connect(ac.destination);

                    osc1.start(now);
                    osc2.start(now);
                    osc1.stop(now + 0.9);
                    osc2.stop(now + 0.8);
                } catch (e) { }
            };

            let heartbeatInterval = null;
            const stopHeartbeat = () => {
                if (heartbeatInterval) {
                    clearInterval(heartbeatInterval);
                    heartbeatInterval = null;
                }
            };
            if (typeof window !== 'undefined') {
                window.__assembleHeartStopSound = stopHeartbeat;
            }

            const playHeartbeat = () => {
                try {
                    const targetWin = w || window;
                    const AC = targetWin.AudioContext || targetWin.webkitAudioContext;
                    if (!AC) return;
                    if (!targetWin.__puzzleAC) targetWin.__puzzleAC = new AC();
                    const ac = targetWin.__puzzleAC;
                    if (ac.state === 'suspended') ac.resume().catch(() => { });
                    const now = ac.currentTime;

                    // Lub (first thump @ 0.12s) and Dub (second thump @ 0.65s) synced with 2s butterHeartBeat
                    const thumps = [
                        { del: 0.12, freq: 80, endFreq: 28, gain: 0.6, dur: 0.24 },
                        { del: 0.65, freq: 70, endFreq: 24, gain: 0.42, dur: 0.20 }
                    ];

                    thumps.forEach(t => {
                        const osc = ac.createOscillator();
                        const gain = ac.createGain();
                        const filter = ac.createBiquadFilter();

                        filter.type = 'lowpass';
                        filter.frequency.setValueAtTime(140, now + t.del);

                        osc.type = 'sine';
                        osc.frequency.setValueAtTime(t.freq, now + t.del);
                        osc.frequency.exponentialRampToValueAtTime(t.endFreq, now + t.del + t.dur);

                        gain.gain.setValueAtTime(0.001, now + t.del);
                        gain.gain.linearRampToValueAtTime(t.gain, now + t.del + 0.04);
                        gain.gain.exponentialRampToValueAtTime(0.001, now + t.del + t.dur);

                        osc.connect(filter);
                        filter.connect(gain);
                        gain.connect(ac.destination);

                        osc.start(now + t.del);
                        osc.stop(now + t.del + t.dur + 0.02);
                    });

                    // Subtle romantic haptic heartbeat pulse on supported mobile devices
                    if (navigator.vibrate) {
                        try { navigator.vibrate([35, 120, 25]); } catch (e) { }
                    }
                } catch (e) { }
            };

            card.onclick = () => {
                openGate();
            };

            function openGate() {
                const existingGate = d.getElementById('magic-assemble-heart-gate');
                if (existingGate) existingGate.remove();

                const gate = d.createElement('div');
                gate.id = 'magic-assemble-heart-gate';
                gate.className = 'magic-butter-overlay';

                // Precision Heart Path (320x320 viewBox)
                const heartSvgPath = "M160,68 C125,28 36,48 36,122 C36,185 105,232 160,276 C215,232 284,185 284,122 C284,48 195,28 160,68 Z";

                // 4 Pieces: Precision Wavy Quadrants
                const paths4 = [
                    "M160,68 C125,28 36,48 36,122 C75,138 120,154 160,165 C154,132 166,98 160,68 Z",
                    "M160,68 C166,98 154,132 160,165 C200,154 245,138 284,122 C284,48 195,28 160,68 Z",
                    "M36,122 C36,185 105,232 160,276 C154,238 166,200 160,165 C120,154 75,138 36,122 Z",
                    "M160,165 C166,200 154,238 160,276 C215,232 284,185 284,122 C245,138 200,154 160,165 Z"
                ];

                // 6 Pieces: Mathematically Exact de Casteljau Spline Quadrants (100% Outer Perimeter Match)
                const paths6 = [
                    "M160,68 C125,28 36,48 36,122 C75,138 120,154 160,165 C166,132 154,98 160,68 Z",
                    "M160,68 C154,98 166,132 160,165 C200,154 245,138 284,122 C284,48 195,28 160,68 Z",
                    "M36,122 C36,153.5 53.3,181 77.4,206.1 C105,192 132,178 160,165 C120,154 75,138 36,122 Z",
                    "M284,122 C245,138 200,154 160,165 C188,178 215,192 242.6,206.1 C266.8,181 284,153.5 284,122 Z",
                    "M77.4,206.1 C101.5,231.3 132.5,254 160,276 C154,238 166,200 160,165 C132,178 105,192 77.4,206.1 Z",
                    "M160,276 C187.5,254 218.5,231.3 242.6,206.1 C215,192 188,178 160,165 C166,200 154,238 160,276 Z"
                ];

                const paths = pieceCount === 6 ? paths6 : paths4;
                const totalPieces = paths.length;
                let snappedCount = 0;
                const hasPhoto = (style === 'photo' && targetImg && targetImg.trim() !== '');

                gate.innerHTML = `
                    <!-- Header Bar -->
                    <div style="width: 100%; max-width: 480px; flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; background: rgba(255,255,255,0.06); border-radius: 30px; border: 1px solid rgba(255,255,255,0.1); backdrop-filter: blur(10px);">
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <span style="font-size: 1.3rem;">💖</span>
                            <div>
                                <div style="font-size: 0.92rem; font-weight: 700; color: #fff; letter-spacing: 0.2px;">${escapeHtml(titleText)}</div>
                                <div style="font-size: 0.72rem; color: rgba(255,255,255,0.7);">${isHi ? 'टुकड़ों को खींचकर या छूकर जोड़ें' : 'Drag or tap pieces into the heart'}</div>
                            </div>
                        </div>
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <button type="button" id="magic-heart-auto-solve" style="background: linear-gradient(135deg, rgba(255,215,0,0.25), rgba(255,160,0,0.15)); border: 1px solid rgba(255,215,0,0.5); color: #ffe082; font-size: 0.74rem; font-weight: 700; padding: 5px 12px; border-radius: 16px; cursor: pointer; display: flex; align-items: center; gap: 4px; box-shadow: 0 2px 10px rgba(255,215,0,0.15);">
                                <span>${isHi ? 'जादुई जोड़ ✨' : 'Auto-Assemble ✨'}</span>
                            </button>
                            <button type="button" id="magic-heart-close-gate" style="background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.2); color: #fff; width: 32px; height: 32px; border-radius: 50%; font-size: 1.05rem; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background 0.2s;">✕</button>
                        </div>
                    </div>

                    <!-- Top Floating Tray -->
                    <div id="magic-heart-tray-top" style="width: 100%; max-width: 460px; height: ${pieceCount === 6 ? '88px' : '98px'}; flex-shrink: 0; display: flex; align-items: center; justify-content: space-around; position: relative; z-index: 2; padding: 0 4px;"></div>

                    <!-- Center Target Frame (The Heart Sanctuary) -->
                    <div id="magic-heart-stage" style="width: 256px; height: 256px; flex-shrink: 0; position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; border-radius: 36px; background: radial-gradient(circle, rgba(255, 64, 129, 0.08) 0%, transparent 72%); filter: drop-shadow(0 20px 50px rgba(0,0,0,0.7));">
                        <svg viewBox="24 36 272 272" style="width: 100%; height: 100%; position: absolute; inset: 0; pointer-events: none; overflow: visible;">
                            <defs>
                                <clipPath id="butter-full-heart">
                                    <path d="${heartSvgPath}" />
                                </clipPath>
                                <filter id="goldGlowFilter" x="-20%" y="-20%" width="140%" height="140%">
                                    <feGaussianBlur stdDeviation="4" result="blur" />
                                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                                </filter>
                            </defs>

                            <!-- Empty Silhouette Slots with Delicate Golden Guidelines -->
                            ${paths.map(p => `<path d="${p}" fill="rgba(255, 255, 255, 0.025)" stroke="rgba(255, 215, 0, 0.28)" stroke-width="1.2" stroke-dasharray="4 4" />`).join('')}

                            <!-- Precision Outer Silhouette Perimeter (100% Flush Alignment) -->
                            <path d="${heartSvgPath}" fill="none" stroke="rgba(255, 215, 0, 0.6)" stroke-width="2" filter="url(#goldGlowFilter)" />
                        </svg>

                        <!-- Snapped Pieces Container -->
                        <div id="magic-heart-snapped-container" style="width: 100%; height: 100%; position: absolute; inset: 0;"></div>

                        <!-- Animated Liquid-Gold Kintsugi Seams SVG -->
                        <svg id="magic-heart-kintsugi-svg" viewBox="24 36 272 272" style="width: 100%; height: 100%; position: absolute; inset: 0; pointer-events: none; z-index: 10; display: none;">
                            ${paths.map(p => `<path d="${p}" fill="none" stroke="#ffd700" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" style="stroke-dasharray: 400; animation: kintsugiFlow 1.3s forwards ease-in-out;" />`).join('')}
                        </svg>
                    </div>

                    <!-- Bottom Floating Tray -->
                    <div id="magic-heart-tray-bottom" style="width: 100%; max-width: 460px; height: ${pieceCount === 6 ? '88px' : '98px'}; flex-shrink: 0; display: flex; align-items: center; justify-content: space-around; position: relative; z-index: 2; padding: 0 4px;"></div>

                    <!-- Frosted Celebration Reveal Modal -->
                    <div id="magic-heart-reveal-modal" style="display: none; position: absolute; inset: 0; background: rgba(12, 6, 22, 0.88); z-index: 25; align-items: center; justify-content: center; padding: 20px; backdrop-filter: blur(12px);">
                        <div style="background: linear-gradient(135deg, rgba(255,255,255,0.98) 0%, rgba(255,242,248,0.98) 100%); width: 92%; max-width: 380px; border-radius: 28px; padding: 28px 22px; text-align: center; box-shadow: 0 24px 60px rgba(0,0,0,0.6), 0 0 0 1.5px rgba(255,215,0,0.5); position: relative; animation: butterPulse 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);">
                            <div style="font-size: 3rem; margin-bottom: 8px; animation: butterHeartBeat 1.8s infinite ease-in-out;">💖</div>
                            <h3 id="assemble-heart-reveal-title" style="margin: 0 0 10px; font-family: 'Playfair Display', serif; font-size: 1.55rem; color: #d81b60; font-weight: 700;">${isHi ? 'दिल मुकम्मल हुआ!' : 'Heart Restored!'}</h3>
                            <div id="assemble-heart-reveal-msg" style="font-size: 1.1rem; line-height: 1.5; color: #2c2c2c; margin-bottom: 18px; font-weight: 600; font-family: 'Caveat', cursive, sans-serif;">
                                "${escapeHtml(loveMsg)}"
                            </div>
                            <div style="font-size: 0.86rem; color: #777; margin-bottom: 20px; font-weight: 600;">
                                — ${escapeHtml(userName || '')} ♡
                            </div>
                            <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
                                <button type="button" id="magic-heart-modal-back-btn" style="background: rgba(0,0,0,0.06); color: #444; font-size: 0.88rem; font-weight: 700; border: 1px solid rgba(0,0,0,0.12); padding: 10px 18px; border-radius: 20px; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                                    <span>💖</span>
                                    <span>${isHi ? 'तस्वीर देखें' : 'View Heart'}</span>
                                </button>
                                <button type="button" id="magic-heart-reveal-close" style="background: linear-gradient(135deg, #ff4081, #d81b60); color: #fff; font-size: 0.9rem; font-weight: 700; border: none; padding: 10px 22px; border-radius: 20px; cursor: pointer; box-shadow: 0 4px 18px rgba(216,27,96,0.38);">
                                    ${isHi ? 'कहानी जारी रखें ✕' : 'Keep Memory ✕'}
                                </button>
                            </div>
                        </div>
                    </div>
                `;

                d.body.appendChild(gate);

                const trayTop = gate.querySelector('#magic-heart-tray-top');
                const trayBottom = gate.querySelector('#magic-heart-tray-bottom');
                const stage = gate.querySelector('#magic-heart-stage');
                const snappedCont = gate.querySelector('#magic-heart-snapped-container');
                const kintsugiSvg = gate.querySelector('#magic-heart-kintsugi-svg');
                const revealModal = gate.querySelector('#magic-heart-reveal-modal');

                const closeGate = () => {
                    stopHeartbeat();
                    gate.remove();
                };
                gate.querySelector('#magic-heart-close-gate').onclick = closeGate;
                gate.querySelector('#magic-heart-reveal-close').onclick = closeGate;
                const backToHeartBtn = gate.querySelector('#magic-heart-modal-back-btn');
                if (backToHeartBtn) {
                    backToHeartBtn.onclick = () => {
                        revealModal.style.display = 'none';
                    };
                }

                // Crop each piece's tray SVG tightly (164x164 viewBox) and scale smoothly up to 1:1 slot size on drag
                const pieceViewBoxes = pieceCount === 6
                    ? ['18 24 164 164', '138 24 164 164', '16 83 164 164', '140 83 164 164', '38 138 164 164', '118 138 164 164']
                    : ['18 24 164 164', '138 24 164 164', '18 114 164 164', '138 114 164 164'];
                const pieceBoxSize = pieceCount === 6 ? 86 : 98;

                // Build Butter Puzzle Pieces
                paths.forEach((pathD, idx) => {
                    const isTop = idx < Math.ceil(totalPieces / 2);
                    const tray = isTop ? trayTop : trayBottom;
                    const floatAnim = `${idx % 2 === 0 ? 'butterFloatA' : 'butterFloatB'} ${3 + (idx % 3) * 0.4}s infinite ease-in-out ${idx * 0.18}s`;

                    const pieceEl = d.createElement('div');
                    pieceEl.className = 'magic-butter-piece';
                    pieceEl.style.cssText = `
                        width: ${pieceBoxSize}px;
                        height: ${pieceBoxSize}px;
                        position: relative;
                        display: inline-block;
                        touch-action: none;
                        user-select: none;
                        -webkit-user-select: none;
                        animation: ${floatAnim};
                        filter: drop-shadow(0 6px 14px rgba(0,0,0,0.5));
                    `;
                    pieceEl.ondragstart = (ev) => { ev.preventDefault(); return false; };

                    const svg = d.createElementNS('http://www.w3.org/2000/svg', 'svg');
                    svg.setAttribute('viewBox', pieceViewBoxes[idx] || '0 0 320 320');
                    svg.style.cssText = 'width: 100%; height: 100%; overflow: visible; display: block; pointer-events: none;';

                    const clipId = `butter-hclip-${Date.now()}-${idx}`;
                    svg.innerHTML = `
                        <defs>
                            <clipPath id="${clipId}">
                                <path d="${pathD}" />
                            </clipPath>
                            <linearGradient id="butterGemGrad-${idx}" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stop-color="#ff1744" />
                                <stop offset="50%" stop-color="#d500f9" />
                                <stop offset="100%" stop-color="#ff5252" />
                            </linearGradient>
                        </defs>
                        <g clip-path="url(#${clipId})">
                            ${hasPhoto
                            ? `<image href="${targetImg}" x="0" y="0" width="320" height="320" preserveAspectRatio="xMidYMid slice" />`
                            : `<rect x="0" y="0" width="320" height="320" fill="url(#butterGemGrad-${idx})" />`
                        }
                        </g>
                        <!-- Delicate Golden Shard Edge -->
                        <path d="${pathD}" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="2.2" />
                    `;

                    pieceEl.appendChild(svg);
                    tray.appendChild(pieceEl);

                    const snapPiece = () => {
                        if (pieceEl.classList.contains('snapped')) return;
                        pieceEl.classList.add('snapped');
                        pieceEl.style.animation = 'none';
                        tray.style.zIndex = '2';

                        // Clone into cropped center heart coordinate space with unique clipId
                        const placedSvg = svg.cloneNode(true);
                        placedSvg.setAttribute('viewBox', '24 36 272 272');
                        placedSvg.style.cssText = 'width: 100%; height: 100%; position: absolute; inset: 0; pointer-events: none;';
                        const placedClipId = 'butter-placed-' + idx + '-' + Date.now();
                        const cp = placedSvg.querySelector('clipPath');
                        if (cp) cp.id = placedClipId;
                        const g = placedSvg.querySelector('g[clip-path]');
                        if (g) g.setAttribute('clip-path', 'url(#' + placedClipId + ')');

                        const edgePath = placedSvg.querySelector('path[stroke]');
                        if (edgePath) {
                            edgePath.setAttribute('stroke', 'rgba(255, 215, 0, 0.45)');
                            edgePath.setAttribute('stroke-width', '1.2');
                        }
                        snappedCont.appendChild(placedSvg);
                        pieceEl.style.visibility = 'hidden';

                        snappedCount++;
                        playChime(snappedCount - 1);
                        if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(35);

                        if (snappedCount === totalPieces) {
                            triggerClimax();
                        }
                    };

                    // Butter-Smooth Drag & Tap Handler (clears keyframe transform lock while dragging)
                    let startX = 0, startY = 0, isDragging = false, moved = false;
                    const hostWin = w || window;
                    const readXY = (ev) => {
                        const pt = (ev && ev.touches && ev.touches[0]) || (ev && ev.changedTouches && ev.changedTouches[0]) || ev || {};
                        return { x: typeof pt.clientX === 'number' ? pt.clientX : 0, y: typeof pt.clientY === 'number' ? pt.clientY : 0 };
                    };

                    const onPointerDown = (e) => {
                        if (isDragging || pieceEl.classList.contains('snapped')) return;
                        if (typeof e.preventDefault === 'function' && e.cancelable !== false) e.preventDefault();
                        isDragging = true;
                        moved = false;
                        const p0 = readXY(e);
                        startX = p0.x;
                        startY = p0.y;
                        // Stop CSS float keyframe animation so inline translate3d moves the piece freely
                        pieceEl.style.animation = 'none';
                        pieceEl.style.transition = 'none';
                        pieceEl.style.zIndex = '90';
                        tray.style.zIndex = '80';
                        try {
                            if (typeof e.pointerId === 'number' && pieceEl.setPointerCapture) {
                                pieceEl.setPointerCapture(e.pointerId);
                            }
                        } catch (_) { }

                        const onPointerMove = (ev) => {
                            if (!isDragging) return;
                            const p = readXY(ev);
                            const dx = p.x - startX;
                            const dy = p.y - startY;
                            if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
                            pieceEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.38)`;
                        };

                        const cleanupDrag = () => {
                            d.removeEventListener('pointermove', onPointerMove);
                            d.removeEventListener('pointerup', onPointerUp);
                            d.removeEventListener('pointercancel', onPointerUp);
                            if (hostWin && hostWin !== d) {
                                hostWin.removeEventListener('pointermove', onPointerMove);
                                hostWin.removeEventListener('pointerup', onPointerUp);
                                hostWin.removeEventListener('pointercancel', onPointerUp);
                            }
                            d.removeEventListener('touchmove', onPointerMove);
                            d.removeEventListener('touchend', onPointerUp);
                            try {
                                if (typeof e.pointerId === 'number' && pieceEl.hasPointerCapture?.(e.pointerId)) {
                                    pieceEl.releasePointerCapture(e.pointerId);
                                }
                            } catch (_) { }
                        };

                        const onPointerUp = () => {
                            if (!isDragging) return;
                            isDragging = false;
                            cleanupDrag();

                            // Tap-to-Glide
                            if (!moved) {
                                pieceEl.style.transition = 'transform 0.35s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
                                snapPiece();
                                return;
                            }

                            // Magnetic Distance Check against center heart stage
                            const stageRect = stage.getBoundingClientRect();
                            const pieceRect = pieceEl.getBoundingClientRect();
                            const pCenterX = pieceRect.left + pieceRect.width / 2;
                            const pCenterY = pieceRect.top + pieceRect.height / 2;
                            const sCenterX = stageRect.left + stageRect.width / 2;
                            const sCenterY = stageRect.top + stageRect.height / 2;
                            const dist = Math.hypot(pCenterX - sCenterX, pCenterY - sCenterY);

                            if (dist < 145) {
                                snapPiece();
                            } else {
                                // Butter Spring Back
                                pieceEl.style.transition = 'transform 0.32s cubic-bezier(0.2, 0.8, 0.2, 1)';
                                pieceEl.style.transform = 'translate3d(0, 0, 0)';
                                pieceEl.style.zIndex = '1';
                                tray.style.zIndex = '2';
                                setTimeout(() => {
                                    if (!isDragging && !pieceEl.classList.contains('snapped')) {
                                        pieceEl.style.animation = floatAnim;
                                    }
                                }, 330);
                            }
                        };

                        d.addEventListener('pointermove', onPointerMove);
                        d.addEventListener('pointerup', onPointerUp);
                        d.addEventListener('pointercancel', onPointerUp);
                        if (hostWin && hostWin !== d) {
                            hostWin.addEventListener('pointermove', onPointerMove);
                            hostWin.addEventListener('pointerup', onPointerUp);
                            hostWin.addEventListener('pointercancel', onPointerUp);
                        }
                        if (e.type === 'touchstart') {
                            d.addEventListener('touchmove', onPointerMove, { passive: false });
                            d.addEventListener('touchend', onPointerUp);
                        }
                    };

                    pieceEl.addEventListener('pointerdown', onPointerDown);
                    if (typeof (hostWin && hostWin.PointerEvent) === 'undefined') {
                        pieceEl.addEventListener('touchstart', onPointerDown, { passive: false });
                    }
                });

                // Auto-Assemble Button
                gate.querySelector('#magic-heart-auto-solve').onclick = () => {
                    const unplaced = gate.querySelectorAll('.magic-butter-piece:not(.snapped)');
                    unplaced.forEach((p, i) => {
                        setTimeout(() => {
                            p.dispatchEvent(new Event('pointerdown'));
                            const pe = new Event('pointerup');
                            d.dispatchEvent(pe);
                        }, i * 130);
                    });
                };

                const triggerClimax = () => {
                    kintsugiSvg.style.display = 'block';
                    playHeartbeat();

                    // Seamless full heart transition (photo or glowing crystal ruby gem)
                    const fullSvg = d.createElementNS('http://www.w3.org/2000/svg', 'svg');
                    fullSvg.setAttribute('viewBox', '24 36 272 272');
                    fullSvg.style.cssText = 'width: 100%; height: 100%; position: absolute; inset: 0; opacity: 0; transition: opacity 0.8s ease; z-index: 5; pointer-events: none;';

                    const climaxGemCore = 'butter-climax-gem-core-' + Date.now();
                    const climaxGemSheen = 'butter-climax-gem-sheen-' + Date.now();

                    fullSvg.innerHTML = `
                        <defs>
                            <radialGradient id="${climaxGemCore}" cx="42%" cy="36%" r="68%">
                                <stop offset="0%" stop-color="#ff5277" />
                                <stop offset="25%" stop-color="#ff1744" />
                                <stop offset="55%" stop-color="#d81b60" />
                                <stop offset="85%" stop-color="#880e4f" />
                                <stop offset="100%" stop-color="#3b0024" />
                            </radialGradient>
                            <linearGradient id="${climaxGemSheen}" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stop-color="rgba(255, 255, 255, 0.75)" />
                                <stop offset="35%" stop-color="rgba(255, 255, 255, 0.12)" />
                                <stop offset="70%" stop-color="rgba(255, 255, 255, 0)" />
                                <stop offset="100%" stop-color="rgba(255, 215, 0, 0.3)" />
                            </linearGradient>
                        </defs>
                        <g clip-path="url(#butter-full-heart)">
                            ${hasPhoto
                            ? `<image href="${targetImg}" x="0" y="0" width="320" height="320" preserveAspectRatio="xMidYMid slice" />`
                            : `<rect x="0" y="0" width="320" height="320" fill="url(#${climaxGemCore})" />
                                   <rect x="0" y="0" width="320" height="320" fill="url(#${climaxGemSheen})" />
                                   ${paths.map(p => `<path d="${p}" fill="none" stroke="rgba(255, 255, 255, 0.38)" stroke-width="1.4" />`).join('')}
                                   <ellipse cx="105" cy="95" rx="36" ry="18" transform="rotate(-30 105 95)" fill="rgba(255, 255, 255, 0.4)" />
                                   <text x="160" y="172" font-size="44" text-anchor="middle" dominant-baseline="middle" filter="drop-shadow(0 3px 12px rgba(0,0,0,0.4))">💖</text>`
                        }
                        </g>
                    `;
                    snappedCont.appendChild(fullSvg);
                    setTimeout(() => { fullSvg.style.opacity = '1'; }, 50);

                    if (typeof ensureConfetti === 'function') {
                        ensureConfetti(cfn => {
                            cfn({ particleCount: 80, spread: 90, origin: { y: 0.45 } });
                        });
                    }

                    // 1. Gently fade out the top & bottom piece trays so the heart is the solo hero
                    if (trayTop) { trayTop.style.transition = 'opacity 0.6s ease'; trayTop.style.opacity = '0'; trayTop.style.pointerEvents = 'none'; }
                    if (trayBottom) { trayBottom.style.transition = 'opacity 0.6s ease'; trayBottom.style.opacity = '0'; trayBottom.style.pointerEvents = 'none'; }

                    // 2. Soften Kintsugi seams and start rhythmic pulsing heartbeat (visual + acoustic loop)
                    setTimeout(() => {
                        kintsugiSvg.style.animation = 'kintsugiFade 1.4s forwards';
                        stage.style.animation = 'butterHeartBeat 2s infinite ease-in-out';
                        stopHeartbeat();
                        playHeartbeat();
                        heartbeatInterval = setInterval(playHeartbeat, 2000);
                    }, 1200);

                    // 3. Attach the assembled heart permanently to the website section with luxury aesthetics
                    const uniqueCardClip = 'butter-card-clip-' + Date.now();
                    const uniqueCardGlow = 'butter-card-glow-' + Date.now();
                    const uniqueCardGold = 'butter-card-gold-' + Date.now();
                    const uniqueCardGemCore = 'butter-card-gem-core-' + Date.now();
                    const uniqueCardGemSheen = 'butter-card-gem-sheen-' + Date.now();

                    card.style.cssText = 'width: 92%; max-width: 450px; margin: 32px auto; background: linear-gradient(155deg, #ffffff 0%, #fff7fb 50%, #fffdf5 100%); border: 1.5px solid rgba(255, 215, 0, 0.45); border-radius: 34px; padding: 32px 22px 28px; box-shadow: 0 22px 55px rgba(216, 27, 96, 0.12), 0 0 35px rgba(255, 215, 0, 0.2), inset 0 0 0 1px rgba(255, 255, 255, 0.95); cursor: default; text-align: center; position: relative; overflow: hidden; box-sizing: border-box;';
                    card.onclick = null;

                    card.innerHTML = `
                        <!-- Ambient Sparkles in Corners -->
                        <div style="position: absolute; top: 16px; left: 20px; font-size: 1rem; opacity: 0.55; pointer-events: none;">✨</div>
                        <div style="position: absolute; top: 16px; right: 20px; font-size: 1rem; opacity: 0.55; pointer-events: none;">✨</div>

                        <!-- Top Romantic Pill Badge -->
                        <div style="display: inline-flex; align-items: center; gap: 6px; padding: 5px 16px; border-radius: 30px; background: linear-gradient(135deg, rgba(255, 64, 129, 0.08), rgba(255, 215, 0, 0.15)); border: 1px solid rgba(255, 215, 0, 0.45); font-size: 0.72rem; font-weight: 700; letter-spacing: 1.8px; text-transform: uppercase; color: #b71c1c; margin-bottom: 16px;">
                            <span>✨</span>
                            <span>${isHi ? 'दिल मुकम्मल हुआ' : 'Our Heart is Whole'}</span>
                            <span>✨</span>
                        </div>

                        <!-- The Restored Assembled Heart (Pristine, Seamless, Glowing) -->
                        <div style="width: 215px; height: 215px; margin: 0 auto 16px; position: relative; display: flex; align-items: center; justify-content: center; cursor: pointer;" id="magic-card-heart-preview" title="${isHi ? 'दिल छूकर धड़कन महसूस करें 💖' : 'Tap to feel the heartbeat 💖'}">
                            <svg viewBox="0 0 320 320" style="width: 100%; height: 100%; overflow: visible; animation: butterHeartBeat 2.4s infinite ease-in-out; filter: drop-shadow(0 14px 30px rgba(216, 27, 96, 0.32)) drop-shadow(0 0 16px rgba(255, 215, 0, 0.45));">
                                <defs>
                                    <clipPath id="${uniqueCardClip}">
                                        <path d="${heartSvgPath}" />
                                    </clipPath>
                                    <linearGradient id="${uniqueCardGold}" x1="0%" y1="0%" x2="100%" y2="100%">
                                        <stop offset="0%" stop-color="#fff9c4" />
                                        <stop offset="40%" stop-color="#ffd700" />
                                        <stop offset="80%" stop-color="#ffb300" />
                                        <stop offset="100%" stop-color="#ffa000" />
                                    </linearGradient>
                                    <filter id="${uniqueCardGlow}" x="-20%" y="-20%" width="140%" height="140%">
                                        <feGaussianBlur stdDeviation="3.5" result="blur" />
                                        <feComposite in="SourceGraphic" in2="blur" operator="over" />
                                    </filter>
                                </defs>

                                <!-- Restored Content (Photo or Radiant Crystal Ruby Gem) -->
                                <defs>
                                    <radialGradient id="${uniqueCardGemCore}" cx="42%" cy="36%" r="68%">
                                        <stop offset="0%" stop-color="#ff5277" />
                                        <stop offset="25%" stop-color="#ff1744" />
                                        <stop offset="55%" stop-color="#d81b60" />
                                        <stop offset="85%" stop-color="#880e4f" />
                                        <stop offset="100%" stop-color="#3b0024" />
                                    </radialGradient>
                                    <linearGradient id="${uniqueCardGemSheen}" x1="0%" y1="0%" x2="100%" y2="100%">
                                        <stop offset="0%" stop-color="rgba(255, 255, 255, 0.75)" />
                                        <stop offset="35%" stop-color="rgba(255, 255, 255, 0.12)" />
                                        <stop offset="70%" stop-color="rgba(255, 255, 255, 0)" />
                                        <stop offset="100%" stop-color="rgba(255, 215, 0, 0.3)" />
                                    </linearGradient>
                                </defs>
                                <g clip-path="url(#${uniqueCardClip})">
                                    ${hasPhoto
                            ? `<image href="${targetImg}" x="0" y="0" width="320" height="320" preserveAspectRatio="xMidYMid slice" />`
                            : `<rect x="0" y="0" width="320" height="320" fill="url(#${uniqueCardGemCore})" />
                                           <rect x="0" y="0" width="320" height="320" fill="url(#${uniqueCardGemSheen})" />
                                           ${paths.map(p => `<path d="${p}" fill="none" stroke="rgba(255, 255, 255, 0.38)" stroke-width="1.4" />`).join('')}
                                           <ellipse cx="105" cy="95" rx="36" ry="18" transform="rotate(-30 105 95)" fill="rgba(255, 255, 255, 0.4)" />
                                           <text x="160" y="172" font-size="44" text-anchor="middle" dominant-baseline="middle" filter="drop-shadow(0 3px 12px rgba(0,0,0,0.4))">💖</text>`
                        }
                                </g>

                                <!-- Inner Delicate Bevel -->
                                <path d="${heartSvgPath}" fill="none" stroke="rgba(255, 255, 255, 0.85)" stroke-width="1.2" />

                                <!-- Radiant Outer Gold Frame -->
                                <path d="${heartSvgPath}" fill="none" stroke="url(#${uniqueCardGold})" stroke-width="3" filter="url(#${uniqueCardGlow})" />
                            </svg>
                        </div>

                        <!-- Romantic Title -->
                        <h3 id="assemble-heart-completed-title" style="margin: 0 0 6px; font-family: 'Playfair Display', Georgia, serif; font-size: 1.48rem; color: #2e1525; font-weight: 700; letter-spacing: 0.2px;">
                            ${escapeHtml(titleText)}
                        </h3>

                        <!-- Romantic Frosted Love Note Quote Container -->
                        <div style="background: linear-gradient(135deg, rgba(255, 255, 255, 0.85) 0%, rgba(255, 242, 248, 0.7) 100%); border: 1px solid rgba(255, 182, 193, 0.4); border-radius: 20px; padding: 14px 20px; margin: 12px auto 14px; max-width: 380px; box-shadow: 0 4px 18px rgba(216, 27, 96, 0.05); position: relative;">
                            <div id="assemble-heart-card-msg" style="font-family: 'Caveat', cursive, sans-serif; font-size: 1.28rem; line-height: 1.5; color: #2e1525; font-weight: 600;">
                                "${escapeHtml(loveMsg)}"
                            </div>
                        </div>

                        <!-- Sender Signature -->
                        <div style="font-size: 0.9rem; color: #880e4f; font-weight: 600; margin-bottom: 22px; font-family: 'Poppins', sans-serif;">
                            — ${escapeHtml(userName || '')} <span style="color: #e91e63;">♡</span>
                        </div>

                        <!-- Dual Action Buttons -->
                        <div style="display: flex; gap: 12px; justify-content: center; align-items: center; flex-wrap: wrap;">
                            <button type="button" id="magic-heart-card-open-note-btn" style="background: linear-gradient(135deg, #ff4081 0%, #d81b60 100%); color: #fff; font-size: 0.86rem; font-weight: 700; border: none; padding: 10px 22px; border-radius: 25px; box-shadow: 0 6px 18px rgba(216, 27, 96, 0.35); cursor: pointer; display: inline-flex; align-items: center; gap: 7px; transition: transform 0.2s, box-shadow 0.2s;">
                                <span>💌</span>
                                <span>${isHi ? 'प्रेम संदेश' : 'Read Note'}</span>
                            </button>
                            <button type="button" id="magic-heart-card-replay-btn" style="background: rgba(255, 255, 255, 0.95); border: 1.5px solid rgba(216, 27, 96, 0.25); color: #c2185b; font-size: 0.85rem; font-weight: 600; padding: 9px 20px; border-radius: 25px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; transition: transform 0.2s, background 0.2s; box-shadow: 0 2px 8px rgba(0,0,0,0.04);">
                                <span>↺</span>
                                <span>${isHi ? 'दोबारा खेलें' : 'Replay Puzzle'}</span>
                            </button>
                        </div>
                    `;

                    const replayBtn = card.querySelector('#magic-heart-card-replay-btn');
                    if (replayBtn) {
                        replayBtn.onclick = (e) => {
                            e.stopPropagation();
                            openGate();
                        };
                    }
                    const openNoteCardBtn = card.querySelector('#magic-heart-card-open-note-btn');
                    if (openNoteCardBtn) {
                        openNoteCardBtn.onclick = (e) => {
                            e.stopPropagation();
                            revealModal.style.display = 'flex';
                        };
                    }
                    const cardHeartPreview = card.querySelector('#magic-card-heart-preview');
                    if (cardHeartPreview) {
                        cardHeartPreview.onclick = (e) => {
                            e.stopPropagation();
                            playHeartbeat();
                        };
                    }

                    // 4. DO NOT show modal instantly! Give user unlimited time to gaze at their assembled photo!
                    // Slide in an elegant floating pill at the bottom so they can view the message whenever they choose:
                    setTimeout(() => {
                        let actionBar = gate.querySelector('#magic-heart-action-bar');
                        if (!actionBar) {
                            actionBar = d.createElement('div');
                            actionBar.id = 'magic-heart-action-bar';
                            actionBar.style.cssText = 'position: absolute; bottom: 24px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; z-index: 20; animation: butterSlideUp 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);';
                            actionBar.innerHTML = `
                                <button type="button" id="magic-heart-open-note-btn" style="background: linear-gradient(135deg, #ff4081 0%, #d81b60 100%); color: #fff; font-size: 0.92rem; font-weight: 700; border: none; padding: 12px 28px; border-radius: 30px; cursor: pointer; display: flex; align-items: center; gap: 8px; box-shadow: 0 8px 24px rgba(216, 27, 96, 0.45); transition: transform 0.2s, box-shadow 0.2s;">
                                    <span style="font-size: 1.15rem;">💌</span>
                                    <span>${isHi ? 'प्रेम संदेश पढ़ें ✨' : 'Read Love Note ✨'}</span>
                                </button>
                            `;
                            gate.appendChild(actionBar);

                            const openNoteBtn = actionBar.querySelector('#magic-heart-open-note-btn');
                            if (openNoteBtn) {
                                openNoteBtn.onclick = () => {
                                    revealModal.style.display = 'flex';
                                };
                            }
                        }
                    }, 1500);
                };
            }
        },
        disable: function (d) {
            if (typeof window !== 'undefined' && window.__assembleHeartStopSound) {
                window.__assembleHeartStopSound();
            }
            d && d.getElementById('magic-assemble-heart-section') && d.getElementById('magic-assemble-heart-section').remove();
            d && d.getElementById('magic-assemble-heart-gate') && d.getElementById('magic-assemble-heart-gate').remove();
        }
    };

    // ══════════════════════════════════════════════════════════════════
    // 💍 PROPOSE ON KNEES – PRO 3D Interactive Chibi Proposal Feature
    // ══════════════════════════════════════════════════════════════════
    featureMap.proposeOnKnees = {
        enable: function (d, w, userName, customConfig) {
            if (!d || !w) return;
            injectFontsIfNeeded(d);

            // Clean up any prior instance & WebGL context before re-mounting
            try { featureMap.proposeOnKnees.disable(d); } catch (_) { }

            if (!d.getElementById('magic-pk-fonts')) {
                const fl = d.createElement('link');
                fl.id = 'magic-pk-fonts';
                fl.rel = 'stylesheet';
                fl.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;0,700;1,600&family=Great+Vibes&display=swap';
                (d.head || d.body)?.appendChild(fl);
            }

            if (!d.getElementById('magic-pk-styles')) {
                const st = d.createElement('style');
                st.id = 'magic-pk-styles';
                st.textContent = `
                    .pk-card {
                        width: 92%; max-width: 600px; margin: 28px auto;
                        background: radial-gradient(circle at 20% 10%, rgba(232,111,147,0.18), transparent 55%),
                                    linear-gradient(155deg, #1b112b 0%, #2a173d 55%, #150c22 100%);
                        border: 1.5px solid rgba(214, 178, 94, 0.55);
                        border-radius: 26px; padding: 18px 16px 20px;
                        box-shadow: 0 22px 54px rgba(16, 8, 28, 0.42), 0 0 28px rgba(214,178,94,0.12) inset;
                        color: #fff6ed; font-family: 'Outfit', system-ui, sans-serif;
                        box-sizing: border-box; position: relative; overflow: hidden; text-align: center;
                    }
                    .pk-top-row {
                        display: flex; align-items: center; justify-content: space-between;
                        gap: 8px; margin-bottom: 10px;
                    }
                    .pk-badge {
                        display: inline-flex; align-items: center; gap: 6px;
                        padding: 4px 11px; border-radius: 999px; font-size: 0.68rem;
                        letter-spacing: 0.12em; text-transform: uppercase; font-weight: 800;
                        background: rgba(214,178,94,0.16); color: #ffd9a0;
                        border: 1px solid rgba(214,178,94,0.38);
                    }
                    .pk-fs-btn {
                        border: 1px solid rgba(255,244,210,0.35); background: rgba(255,255,255,0.09);
                        color: #fff6ed; border-radius: 999px; padding: 5px 11px;
                        font-size: 0.72rem; font-weight: 700; cursor: pointer;
                        display: inline-flex; align-items: center; gap: 5px;
                        transition: transform 0.15s ease, background 0.15s ease;
                    }
                    .pk-fs-btn:hover { background: rgba(255,255,255,0.2); transform: translateY(-1px); }
                    .pk-title {
                        font-family: 'Cormorant Garamond', Georgia, serif;
                        font-size: clamp(1.38rem, 3vw, 1.85rem); font-weight: 700;
                        color: #ffefd9; margin: 2px 0 10px; line-height: 1.22;
                    }
                    .pk-viewport {
                        position: relative; width: 100%; height: 330px;
                        border-radius: 18px; overflow: hidden;
                        border: 1px solid rgba(255,236,214,0.22);
                        background: radial-gradient(circle at 50% 45%, #2b1d45 0%, #100b1d 100%);
                        cursor: grab; touch-action: pan-y;
                    }
                    .pk-viewport:active { cursor: grabbing; }
                    .pk-viewport canvas { width: 100%; height: 100%; display: block; }
                    .pk-hint {
                        position: absolute; top: 8px; left: 10px; z-index: 4;
                        padding: 3px 9px; border-radius: 999px; font-size: 0.66rem;
                        background: rgba(12,8,20,0.58); color: rgba(255,245,235,0.85);
                        border: 1px solid rgba(255,255,255,0.14); pointer-events: none;
                    }
                    .pk-controls {
                        margin-top: 12px; display: flex; flex-direction: column;
                        align-items: center; gap: 9px; min-height: 54px;
                    }
                    .pk-btn-row {
                        display: flex; flex-wrap: wrap; align-items: center;
                        justify-content: center; gap: 9px; position: relative;
                    }
                    .pk-btn {
                        border: none; border-radius: 999px; padding: 11px 22px;
                        font-family: inherit; font-size: 0.88rem; font-weight: 700;
                        cursor: pointer; display: inline-flex; align-items: center; gap: 7px;
                        transition: transform 0.18s ease, box-shadow 0.18s ease, opacity 0.18s ease;
                    }
                    .pk-btn:hover { transform: translateY(-2px); }
                    .pk-btn:active { transform: scale(0.96); }
                    .pk-btn-gold {
                        background: linear-gradient(135deg, #d4a449, #f5d47e);
                        color: #261606; box-shadow: 0 8px 22px rgba(212,164,73,0.42);
                    }
                    .pk-btn-rose {
                        background: linear-gradient(135deg, #e84f7f, #ff8569);
                        color: #fff; box-shadow: 0 8px 24px rgba(232,79,127,0.45);
                    }
                    .pk-btn-ghost {
                        background: rgba(255,255,255,0.12); color: #fff4e8;
                        border: 1px solid rgba(255,255,255,0.26);
                    }
                    .pk-question {
                        font-family: 'Cormorant Garamond', Georgia, serif;
                        font-style: italic; font-size: clamp(1.16rem, 2.5vw, 1.44rem);
                        color: #ffe8cd; line-height: 1.45; margin: 2px 0;
                    }
                    .pk-celeb-note {
                        font-family: 'Great Vibes', cursive;
                        font-size: clamp(1.75rem, 4vw, 2.35rem);
                        color: #ffdf9a; text-shadow: 0 0 18px rgba(255,140,175,0.6);
                    }
                    .pk-overlay {
                        position: fixed; inset: 0; z-index: 2147483640;
                        background: radial-gradient(circle at 50% 40%, #26143b 0%, #0d0717 100%);
                        display: flex; flex-direction: column; justify-content: space-between;
                        padding: 14px; box-sizing: border-box; font-family: 'Outfit', sans-serif; color: #fff6ed;
                    }
                    .pk-ov-viewport {
                        position: relative; flex: 1; min-height: 260px; width: 100%; max-width: 980px;
                        margin: 8px auto; border-radius: 22px; overflow: hidden;
                        border: 1.5px solid rgba(214,178,94,0.42); cursor: grab;
                    }
                    .pk-ov-viewport canvas { width: 100%; height: 100%; display: block; }
                    @media (max-width: 600px) { .pk-viewport { height: 280px; } }
                `;
                (d.head || d.body)?.appendChild(st);
            }

            const cfgObj = (typeof customConfig === 'object' && customConfig !== null)
                ? customConfig
                : (typeof customConfig === 'string' && customConfig.trim() ? { question: customConfig } : {});
            const recipient = (userName && String(userName).trim()) || 'My Love';
            const lang = (w && w.currentLang) || (typeof window !== 'undefined' && window.currentLang) || 'en';
            const isHi = lang === 'hi';

            const cast = ['boy-girl', 'girl-boy', 'girl-girl', 'boy-boy'].includes(cfgObj.cast) ? cfgObj.cast : 'boy-girl';
            const mood = ['golden', 'twilight', 'sunny'].includes(cfgObj.mood) ? cfgObj.mood : 'sunny';
            const outfit = ['gala', 'casual'].includes(cfgObj.outfit) ? cfgObj.outfit : 'gala';
            const dodgeNo = cfgObj.dodgeNo !== false;
            const questionText = (cfgObj.question && cfgObj.question.trim())
                ? cfgObj.question.trim()
                : (isHi ? `क्या तुम हमेशा के लिए मेरी बनोगी / बनोगे, ${recipient}? 💍` : `Will you be mine forever, ${recipient}? 💍`);
            const celebText = (cfgObj.celebrationMsg && cfgObj.celebrationMsg.trim())
                ? cfgObj.celebrationMsg.trim()
                : (isHi ? `हमेशा का सफ़र आज से शुरू! 💖` : `Forever starts right now! 💖`);

            let stage = 'standing'; // 'standing' | 'kneeling' | 'celebrating'
            let activeRendererDispose = null;
            let currentStageApi = null;

            const playChord = (kind) => {
                try {
                    const targetWin = w || window;
                    const AC = targetWin.AudioContext || targetWin.webkitAudioContext;
                    if (!AC) return;
                    if (!targetWin.__pkAudioCtx) targetWin.__pkAudioCtx = new AC();
                    const ac = targetWin.__pkAudioCtx;
                    if (ac.state === 'suspended') ac.resume().catch(() => { });
                    const notes = kind === 'yes'
                        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
                        : [440, 554.37, 659.25, 880];
                    notes.forEach((freq, idx) => {
                        const now = ac.currentTime + idx * 0.08;
                        const osc = ac.createOscillator();
                        const gain = ac.createGain();
                        osc.type = kind === 'yes' ? 'triangle' : 'sine';
                        osc.frequency.setValueAtTime(freq, now);
                        gain.gain.setValueAtTime(0.001, now);
                        gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
                        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
                        osc.connect(gain); gain.connect(ac.destination);
                        osc.start(now); osc.stop(now + 0.72);
                    });
                } catch (_) { }
            };

            const loadThree = () => {
                const hostWin = w || window;
                if (!hostWin.__greeterThreeModulePromise) {
                    hostWin.__greeterThreeModulePromise = import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
                }
                return hostWin.__greeterThreeModulePromise;
            };

            const mountPropose3DStage = async (viewportEl) => {
                if (activeRendererDispose) { try { activeRendererDispose(); } catch (_) { } activeRendererDispose = null; }
                let cancelled = false;
                let rafId = 0;
                let renderer = null;
                let ro = null;
                let removePtrListeners = null;

                const cleanup = () => {
                    cancelled = true;
                    if (rafId) cancelAnimationFrame(rafId);
                    if (ro) try { ro.disconnect(); } catch (_) { }
                    if (removePtrListeners) try { removePtrListeners(); } catch (_) { }
                    if (renderer) {
                        try { renderer.dispose(); } catch (_) { }
                    }
                    viewportEl.innerHTML = '<span class="pk-hint">✨ Drag to orbit 3D · Lakefront Pavilion</span>';
                };
                activeRendererDispose = cleanup;

                let THREE;
                try {
                    THREE = await loadThree();
                } catch (err) {
                    if (!cancelled) {
                        viewportEl.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;gap:8px;padding:16px;"><div style="font-size:3rem;">💍✨</div><div style="font-size:0.9rem;opacity:0.85;">3D Stage Preview</div></div>`;
                    }
                    return;
                }
                if (cancelled || !viewportEl.isConnected) return;

                const width = Math.max(240, viewportEl.clientWidth || 480);
                const height = Math.max(220, viewportEl.clientHeight || 320);

                const canvas = d.createElement('canvas');
                viewportEl.innerHTML = '<span class="pk-hint">✨ Drag to rotate · Tap actions below</span>';
                viewportEl.appendChild(canvas);

                try {
                    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
                } catch (e) {
                    viewportEl.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;gap:8px;"><div style="font-size:3.2rem;">💍💖</div></div>`;
                    return;
                }
                renderer.setPixelRatio(Math.min((w || window).devicePixelRatio || 1, 2));
                renderer.setSize(width, height, false);
                renderer.outputColorSpace = THREE.SRGBColorSpace;
                renderer.toneMapping = THREE.ACESFilmicToneMapping;
                renderer.toneMappingExposure = 1.02;
                renderer.shadowMap.enabled = true;
                renderer.shadowMap.type = THREE.PCFSoftShadowMap;

                const scene = new THREE.Scene();
                const MOOD_PRESETS = {
                    golden: { top: '#4b6ca1', mid: '#d89872', hor: '#f5cc94', sun: '#ffd08f', sunI: 2.1, hemiS: '#ffe2bd', hemiG: '#4f5e3b', pavI: 1.3 },
                    twilight: { top: '#0e1535', mid: '#2a225a', hor: '#663f76', sun: '#9ab4ff', sunI: 1.05, hemiS: '#7b8bd4', hemiG: '#202636', pavI: 2.1 },
                    sunny: { top: '#4688db', mid: '#8bc3f5', hor: '#d9edff', sun: '#fff8ea', sunI: 2.3, hemiS: '#d8eeff', hemiG: '#586d42', pavI: 0.4 }
                };
                const mp = MOOD_PRESETS[mood] || MOOD_PRESETS.sunny;

                const skyDome = new THREE.Mesh(
                    new THREE.SphereGeometry(42, 24, 16),
                    new THREE.ShaderMaterial({
                        side: THREE.BackSide, depthWrite: false,
                        uniforms: {
                            uTop: { value: new THREE.Color(mp.top) },
                            uMid: { value: new THREE.Color(mp.mid) },
                            uHor: { value: new THREE.Color(mp.hor) }
                        },
                        vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
                        fragmentShader: `uniform vec3 uTop,uMid,uHor; varying vec3 vW; void main(){ float h = normalize(vW).y; vec3 c = mix(uHor, uMid, smoothstep(-0.05, 0.28, h)); c = mix(c, uTop, smoothstep(0.28, 0.78, h)); gl_FragColor = vec4(c, 1.0); }`
                    })
                );
                scene.add(skyDome);

                const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 70);
                let camYaw = 0.24;
                let dragging = false, lastPx = 0;

                const onPtrDown = (e) => { dragging = true; lastPx = e.clientX || (e.touches && e.touches[0]?.clientX) || 0; };
                const onPtrMove = (e) => {
                    if (!dragging) return;
                    const cx = e.clientX || (e.touches && e.touches[0]?.clientX) || 0;
                    camYaw = THREE.MathUtils.clamp(camYaw - (cx - lastPx) * 0.008, -1.15, 1.15);
                    lastPx = cx;
                };
                const onPtrUp = () => { dragging = false; };
                canvas.addEventListener('pointerdown', onPtrDown);
                canvas.addEventListener('pointermove', onPtrMove);
                (w || window).addEventListener('pointerup', onPtrUp);
                removePtrListeners = () => {
                    canvas.removeEventListener('pointerdown', onPtrDown);
                    canvas.removeEventListener('pointermove', onPtrMove);
                    (w || window).removeEventListener('pointerup', onPtrUp);
                };

                // Lighting
                scene.add(new THREE.HemisphereLight(mp.hemiS, mp.hemiG, 0.78));
                const sunLight = new THREE.DirectionalLight(mp.sun, mp.sunI);
                sunLight.position.set(4.5, 6.2, 4.0);
                sunLight.castShadow = true;
                sunLight.shadow.mapSize.set(1024, 1024);
                sunLight.shadow.camera.near = 1; sunLight.shadow.camera.far = 16;
                sunLight.shadow.camera.left = -2.8; sunLight.shadow.camera.right = 2.8;
                sunLight.shadow.camera.top = 2.8; sunLight.shadow.camera.bottom = -2.8;
                scene.add(sunLight);
                const rimLight = new THREE.DirectionalLight('#ffb6d0', 0.65);
                rimLight.position.set(-4.0, 3.2, -3.5);
                scene.add(rimLight);
                const pavLight = new THREE.PointLight('#ffbf75', mp.pavI, 7.5, 2.0);
                pavLight.position.set(0, 2.45, -0.3);
                scene.add(pavLight);

                const marbleMat = new THREE.MeshStandardMaterial({ color: '#f3ece2', roughness: 0.35, metalness: 0.06 });
                const goldMat = new THREE.MeshStandardMaterial({ color: '#d6b25e', roughness: 0.25, metalness: 0.78 });
                const floralMat = new THREE.MeshStandardMaterial({ color: '#f398b6', roughness: 0.6 });
                const floralAltMat = new THREE.MeshStandardMaterial({ color: '#fff2f6', roughness: 0.6 });
                const lanternMat = new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffbe6b', emissiveIntensity: 1.65 });

                // Surrounding Lake Water & Distant Hills
                const lakeMesh = new THREE.Mesh(
                    new THREE.PlaneGeometry(60, 48),
                    new THREE.MeshStandardMaterial({ color: mood === 'twilight' ? '#16273c' : '#2a5a75', roughness: 0.14, metalness: 0.32 })
                );
                lakeMesh.rotation.x = -Math.PI / 2; lakeMesh.position.set(0, -0.18, -14);
                scene.add(lakeMesh);

                // Two-Tier Marble Dais + Semi-Circular Floral Pavilion Arch Behind Couple
                const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.45, 0.14, 24), marbleMat);
                dais1.position.y = -0.09; dais1.receiveShadow = true; scene.add(dais1);
                const dais2 = new THREE.Mesh(new THREE.CylinderGeometry(1.98, 2.06, 0.08, 24), marbleMat);
                dais2.position.y = -0.02; dais2.receiveShadow = true; scene.add(dais2);
                const daisTrim = new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.024, 8, 36), goldMat);
                daisTrim.rotation.x = Math.PI / 2; daisTrim.position.y = 0.02; scene.add(daisTrim);

                [-1.38, -0.68, 0.68, 1.38].forEach((px, idx) => {
                    const pz = idx === 0 || idx === 3 ? -0.95 : -1.52;
                    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 2.25, 14), marbleMat);
                    col.position.set(px, 1.14, pz); col.castShadow = true; scene.add(col);
                    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.10, 0.12, 12), marbleMat);
                    cap.position.set(px, 2.28, pz); scene.add(cap);
                    for (let b = 0; b < 5; b++) {
                        const bl = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), b % 2 === 0 ? floralMat : floralAltMat);
                        bl.position.set(px + Math.cos(b * 1.4) * 0.11, 0.45 + b * 0.42, pz + Math.sin(b * 1.4) * 0.11);
                        scene.add(bl);
                    }
                });
                const archBeam = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.032, 8, 28, Math.PI), goldMat);
                archBeam.rotation.y = 0; archBeam.position.set(0, 2.25, -1.28); scene.add(archBeam);
                for (let f = 0; f <= 8; f++) {
                    const a = (f / 8) * Math.PI;
                    const fx = Math.cos(a) * 1.52, fy = 2.25 + Math.sin(a) * 1.52 * 0.36;
                    const orb = new THREE.Mesh(new THREE.SphereGeometry(f % 2 === 0 ? 0.08 : 0.055, 8, 6), f % 3 === 0 ? lanternMat : floralMat);
                    orb.position.set(fx, fy - (f > 0 && f < 8 ? 0 : 0), -1.28);
                    scene.add(orb);
                }

                // Exact Chibi Rig & PBR Textures ported from scratch/chibi-park-3d.html
                function createNoiseTexture(size, drawFn, repeatX = 1, repeatY = 1, isColor = true) {
                    const c = d.createElement('canvas');
                    c.width = size; c.height = size;
                    const cx = c.getContext('2d');
                    drawFn(cx, size);
                    const tex = new THREE.CanvasTexture(c);
                    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
                    tex.repeat.set(repeatX, repeatY);
                    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
                    tex.needsUpdate = true;
                    return tex;
                }

                const textures = {
                    fabricBump: createNoiseTexture(256, (cx, s) => {
                        cx.fillStyle = '#808080'; cx.fillRect(0, 0, s, s);
                        for (let y = 0; y < s; y += 2) {
                            cx.fillStyle = (y % 4 === 0) ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)';
                            cx.fillRect(0, y, s, 1);
                        }
                        for (let x = 0; x < s; x += 2) {
                            cx.fillStyle = (x % 4 === 0) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.10)';
                            cx.fillRect(x, 0, 1, s);
                        }
                    }, 6, 6, false),
                    hairBump: createNoiseTexture(256, (cx, s) => {
                        cx.fillStyle = '#808080'; cx.fillRect(0, 0, s, s);
                        for (let i = 0; i < 650; i++) {
                            const x = Math.random() * s;
                            const v = Math.random() > 0.5 ? 200 : 65;
                            cx.strokeStyle = `rgba(${v},${v},${v},0.22)`;
                            cx.lineWidth = 1 + Math.random() * 1.4;
                            cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x + (Math.random() - 0.5) * 8, s); cx.stroke();
                        }
                    }, 3, 2, false),
                    skinBump: createNoiseTexture(128, (cx, s) => {
                        cx.fillStyle = '#808080'; cx.fillRect(0, 0, s, s);
                        for (let i = 0; i < 900; i++) {
                            const v = 115 + Math.floor(Math.random() * 26);
                            cx.fillStyle = `rgb(${v},${v},${v})`;
                            cx.fillRect(Math.random() * s, Math.random() * s, 1.5, 1.5);
                        }
                    }, 3, 3, false)
                };

                function createFaceTextureController(options) {
                    const { skinHex = '#f5d1bc', eyeColor = '#4e2c17', hasLashes = true, browStyle = 'soft' } = options;
                    const fc = d.createElement('canvas');
                    fc.width = 1024; fc.height = 512;
                    const fctx = fc.getContext('2d');
                    const tex = new THREE.CanvasTexture(fc);
                    tex.colorSpace = THREE.SRGBColorSpace;
                    tex.anisotropy = 4;

                    const state = { skinHex, expression: 'normal', blink: 0, blushLevel: 0.25 };

                    function drawEye(cx, cy, eyeW, eyeH, side, closedAmt, expr) {
                        fctx.save();
                        fctx.translate(cx, cy);
                        if (expr === 'happy' || closedAmt > 0.72) {
                            fctx.strokeStyle = '#2d1810';
                            fctx.lineWidth = expr === 'happy' ? 7.5 : 5.5;
                            fctx.lineCap = 'round';
                            fctx.beginPath();
                            if (expr === 'happy') fctx.arc(0, 8, eyeW * 0.85, Math.PI * 1.15, Math.PI * 1.85);
                            else fctx.arc(0, -6, eyeW * 0.82, Math.PI * 0.15, Math.PI * 0.85);
                            fctx.stroke();
                            if (hasLashes) {
                                fctx.lineWidth = 4.5;
                                fctx.beginPath();
                                fctx.moveTo(side * eyeW * 0.78, expr === 'happy' ? -2 : 4);
                                fctx.lineTo(side * (eyeW * 0.96), expr === 'happy' ? -10 : 0);
                                fctx.stroke();
                            }
                            fctx.restore();
                            return;
                        }
                        fctx.scale(1, Math.max(0.12, 1 - closedAmt));
                        fctx.fillStyle = '#fff9f5';
                        fctx.beginPath(); fctx.ellipse(0, 0, eyeW, eyeH, 0, 0, Math.PI * 2); fctx.fill();

                        const grad = fctx.createLinearGradient(0, -eyeH, 0, eyeH);
                        grad.addColorStop(0, '#241209'); grad.addColorStop(0.45, eyeColor); grad.addColorStop(1, '#8c532c');
                        fctx.fillStyle = grad;
                        fctx.beginPath(); fctx.ellipse(0, 1, eyeW * 0.84, eyeH * 0.90, 0, 0, Math.PI * 2); fctx.fill();

                        fctx.fillStyle = '#180c07';
                        fctx.beginPath(); fctx.ellipse(0, 1, eyeW * 0.44, eyeH * 0.48, 0, 0, Math.PI * 2); fctx.fill();

                        fctx.fillStyle = '#ffffff';
                        fctx.beginPath(); fctx.ellipse(-eyeW * 0.30, -eyeH * 0.34, eyeW * 0.27, eyeH * 0.25, -0.25, 0, Math.PI * 2); fctx.fill();
                        fctx.beginPath(); fctx.arc(eyeW * 0.28, eyeH * 0.32, eyeW * 0.13, 0, Math.PI * 2); fctx.fill();

                        fctx.strokeStyle = '#21100a';
                        fctx.lineWidth = hasLashes ? 7.5 : 5.5;
                        fctx.lineCap = 'round';
                        fctx.beginPath(); fctx.arc(0, 2, eyeW * 0.96, Math.PI * 1.08, Math.PI * 1.92); fctx.stroke();
                        if (hasLashes) {
                            fctx.lineWidth = 4.2;
                            fctx.beginPath();
                            fctx.moveTo(side * eyeW * 0.86, -eyeH * 0.34); fctx.lineTo(side * eyeW * 1.15, -eyeH * 0.62);
                            fctx.moveTo(side * eyeW * 0.94, -eyeH * 0.08); fctx.lineTo(side * eyeW * 1.20, -eyeH * 0.22);
                            fctx.stroke();
                        }
                        fctx.restore();
                    }

                    function redraw() {
                        fctx.fillStyle = state.skinHex;
                        fctx.fillRect(0, 0, 1024, 512);

                        const cheekColor = (state.expression === 'blush' || state.blushLevel > 0.45)
                            ? 'rgba(244, 118, 134, 0.52)'
                            : 'rgba(242, 136, 146, 0.24)';

                        for (const sx of [-1, 1]) {
                            const bx = 512 + sx * 68, by = 307;
                            const rg = fctx.createRadialGradient(bx, by, 2, bx, by, 30);
                            rg.addColorStop(0, cheekColor); rg.addColorStop(1, 'rgba(244, 118, 134, 0)');
                            fctx.fillStyle = rg;
                            fctx.beginPath(); fctx.ellipse(bx, by, 30, 19, 0, 0, Math.PI * 2); fctx.fill();
                        }
                        if (state.expression === 'blush' || state.blushLevel > 0.6) {
                            fctx.strokeStyle = 'rgba(224, 82, 106, 0.55)';
                            fctx.lineWidth = 2.6; fctx.lineCap = 'round';
                            for (const sx of [-1, 1]) {
                                const bx = 512 + sx * 66;
                                for (let k = -1; k <= 1; k++) {
                                    fctx.beginPath(); fctx.moveTo(bx + k * 8 - 3, 311); fctx.lineTo(bx + k * 8 + 3, 301); fctx.stroke();
                                }
                            }
                        }
                        fctx.strokeStyle = '#2a1812';
                        fctx.lineWidth = browStyle === 'soft' ? 4.4 : 5.6;
                        fctx.lineCap = 'round';
                        for (const sx of [-1, 1]) {
                            fctx.beginPath();
                            const ex = 512 + sx * 48, ey = 247;
                            fctx.moveTo(ex - 14, ey + (state.expression === 'blush' ? 2 : 0));
                            fctx.quadraticCurveTo(ex, ey - 6, ex + 14, ey + (state.expression === 'blush' ? -1 : 1));
                            fctx.stroke();
                        }
                        const rightClosed = state.expression === 'wink' ? 1 : state.blink;
                        drawEye(512 - 49, 280, 22, 24, -1, state.blink, state.expression);
                        drawEye(512 + 49, 280, 22, 24, 1, rightClosed, state.expression);

                        fctx.strokeStyle = '#9c4f49';
                        fctx.lineWidth = 4.2; fctx.lineCap = 'round';
                        fctx.beginPath();
                        if (state.expression === 'happy') {
                            fctx.fillStyle = '#e06c75';
                            fctx.beginPath(); fctx.arc(512, 326, 11, 0, Math.PI); fctx.fill(); fctx.stroke();
                        } else if (state.expression === 'blush') {
                            fctx.arc(512, 328, 7.5, 0.25, Math.PI - 0.25); fctx.stroke();
                        } else {
                            fctx.arc(512, 326, 9.5, 0.2, Math.PI - 0.2); fctx.stroke();
                        }
                        tex.needsUpdate = true;
                    }

                    redraw();
                    return {
                        texture: tex,
                        setSkin(hex) { if (state.skinHex !== hex) { state.skinHex = hex; redraw(); } },
                        setState(expression, blink, blushLevel) {
                            const b = Math.round(blink * 20) / 20;
                            const bl = Math.round(blushLevel * 10) / 10;
                            if (state.expression !== expression || state.blink !== b || state.blushLevel !== bl) {
                                state.expression = expression; state.blink = b; state.blushLevel = bl;
                                redraw();
                            }
                        }
                    };
                }

                function buildPleatedSkirtGeometry(topR, bottomR, height, radialSegs = 64, heightSegs = 14, pleats = 14) {
                    const geo = new THREE.CylinderGeometry(topR, bottomR, height, radialSegs, heightSegs, false);
                    geo.translate(0, -height / 2, 0);
                    const pos = geo.attributes.position;
                    for (let i = 0; i < pos.count; i++) {
                        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
                        const r = Math.hypot(x, z);
                        if (r < 0.001) continue;
                        const t = Math.min(1, Math.max(0, -y / height));
                        const angle = Math.atan2(z, x);
                        const bell = 1 + 0.14 * Math.sin(t * Math.PI * 0.65);
                        const pleatWave = Math.sin(angle * pleats) * (0.014 * Math.pow(t, 1.15));
                        const scale = (r * bell + pleatWave) / r;
                        pos.setX(i, x * scale); pos.setZ(i, z * scale);
                    }
                    geo.computeVertexNormals();
                    return geo;
                }

                function createLimb(length, rTop, rBot, mat) {
                    const group = new THREE.Group();
                    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, length, 20), mat);
                    cyl.position.y = -length / 2; cyl.castShadow = true; cyl.receiveShadow = true;
                    const capTop = new THREE.Mesh(new THREE.SphereGeometry(rTop, 16, 12), mat); capTop.castShadow = true;
                    const capBot = new THREE.Mesh(new THREE.SphereGeometry(rBot, 16, 12), mat); capBot.position.y = -length; capBot.castShadow = true;
                    group.add(cyl, capTop, capBot);
                    return group;
                }

                function createRingBoxMesh() {
                    const g = new THREE.Group();
                    g.name = 'ProposalRingBox';
                    const velvet = new THREE.MeshStandardMaterial({ color: '#5c0e28', roughness: 0.85 });
                    const ringGoldMat = new THREE.MeshStandardMaterial({ color: '#e6c15a', roughness: 0.22, metalness: 0.9 });
                    const diamondMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', emissive: '#dff4ff', emissiveIntensity: 0.65, roughness: 0.05, metalness: 0.1, clearcoat: 1 });
                    const base = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.042, 0.085), velvet);
                    base.castShadow = true; g.add(base);
                    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.025, 0.085), velvet);
                    lid.position.set(0, 0.055, -0.038); lid.rotation.x = -1.25; g.add(lid);
                    const band = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 8, 18), ringGoldMat);
                    band.position.set(0, 0.028, 0); g.add(band);
                    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.012, 0), diamondMat);
                    gem.position.set(0, 0.049, 0); g.add(gem);
                    g.userData.gem = gem;
                    return g;
                }

                const chibiColors = {
                    skin1: '#f5d1bc',
                    skin2: '#f5d1bc',
                    hair1: '#1b1312',
                    hair2: '#1b1312',
                    shirt: '#f4f3f6',
                    pants: '#121e3e',
                    dress: '#ea6d97',
                    ribbon: '#f9dce6'
                };

                function createHumanRig(role, outfitStyle, rigTextures, colors, slotIndex = 0) {
                    const isGirl = role === 'girl';
                    const isGala = outfitStyle === 'gala';
                    const root = new THREE.Group();
                    root.name = isGirl ? `ChibiGirl_${slotIndex}` : `ChibiBoy_${slotIndex}`;

                    const skinHex = slotIndex === 0 ? colors.skin1 : colors.skin2;
                    const hairHex = slotIndex === 0 ? colors.hair1 : colors.hair2;

                    const skinMat = new THREE.MeshPhysicalMaterial({
                        color: '#ffffff', bumpMap: rigTextures.skinBump, bumpScale: 0.0018,
                        roughness: 0.62, sheen: 0.28, sheenRoughness: 0.65, sheenColor: new THREE.Color('#ffbaa8')
                    });
                    const limbSkinMat = new THREE.MeshPhysicalMaterial({
                        color: skinHex, bumpMap: rigTextures.skinBump, bumpScale: 0.0018,
                        roughness: 0.62, sheen: 0.28, sheenRoughness: 0.65, sheenColor: new THREE.Color('#ffbaa8')
                    });
                    const hairMat = new THREE.MeshPhysicalMaterial({
                        color: hairHex, bumpMap: rigTextures.hairBump, bumpScale: 0.004,
                        roughness: 0.26, metalness: 0.04, clearcoat: 0.42, clearcoatRoughness: 0.24
                    });
                    const primaryClothMat = new THREE.MeshPhysicalMaterial({
                        color: isGirl ? colors.dress : colors.shirt,
                        bumpMap: rigTextures.fabricBump, bumpScale: 0.0035,
                        roughness: isGala ? 0.56 : 0.78, sheen: 0.42, sheenRoughness: 0.65, sheenColor: new THREE.Color('#ffffff')
                    });
                    const secondaryMat = new THREE.MeshPhysicalMaterial({
                        color: isGirl ? colors.ribbon : colors.pants,
                        bumpMap: rigTextures.fabricBump, bumpScale: 0.0035,
                        roughness: isGirl ? 0.48 : 0.80, sheen: 0.35
                    });
                    const shoeMat = new THREE.MeshStandardMaterial({
                        color: isGirl ? (isGala ? '#e6c57a' : '#b54a72') : (isGala ? '#191920' : '#7c3f1c'),
                        roughness: 0.32, metalness: isGala ? 0.2 : 0.06
                    });

                    const faceCtrl = createFaceTextureController({
                        skinHex, eyeColor: isGirl ? '#5b3119' : '#3a2216',
                        hasLashes: isGirl, browStyle: isGirl ? 'soft' : 'firm'
                    });
                    skinMat.map = faceCtrl.texture;

                    const pelvis = new THREE.Group();
                    pelvis.position.y = 0.46;
                    root.add(pelvis);

                    const torso = new THREE.Group();
                    pelvis.add(torso);

                    const galaAccentMat = new THREE.MeshStandardMaterial({ color: '#1b1d28', roughness: 0.55 });
                    const goldMetalMat = new THREE.MeshStandardMaterial({ color: '#e6c46a', roughness: 0.34, metalness: 0.72, envMapIntensity: 0.5 });

                    let skirtWrap = null;
                    if (isGirl) {
                        const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.31, 28), primaryClothMat);
                        bodice.position.y = 0.175; bodice.castShadow = true; bodice.receiveShadow = true; torso.add(bodice);

                        const chestCap = new THREE.Mesh(new THREE.SphereGeometry(0.122, 24, 16), primaryClothMat);
                        chestCap.scale.set(1.06, 0.65, 0.92); chestCap.position.y = 0.31; chestCap.castShadow = true; torso.add(chestCap);

                        const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.016, 12, 36), secondaryMat);
                        ribbon.rotation.x = Math.PI / 2; ribbon.position.y = 0.03; ribbon.castShadow = true; torso.add(ribbon);

                        const skirtH = isGala ? 0.44 : 0.39;
                        const skirtBotR = isGala ? 0.34 : 0.30;
                        const skirtGeo = buildPleatedSkirtGeometry(0.14, skirtBotR, skirtH, 64, 14, isGala ? 18 : 14);
                        const skirtMat = primaryClothMat.clone();
                        skirtMat.side = THREE.DoubleSide;
                        skirtWrap = new THREE.Group();
                        skirtWrap.position.y = 0.04;
                        pelvis.add(skirtWrap);
                        const skirt = new THREE.Mesh(skirtGeo, skirtMat);
                        skirt.castShadow = true; skirt.receiveShadow = true;
                        skirtWrap.add(skirt);
                        root.userData.skirtMat = skirtMat;

                        if (isGala) {
                            const pearlRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.008, 8, 24), new THREE.MeshStandardMaterial({ color: '#fffaf4', roughness: 0.2, metalness: 0.1 }));
                            pearlRing.rotation.x = Math.PI / 2 + 0.18; pearlRing.position.set(0, 0.34, 0.04); torso.add(pearlRing);
                            const sashBow = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), secondaryMat);
                            sashBow.scale.set(1.5, 0.85, 0.7); sashBow.position.set(0, 0.03, -0.145); torso.add(sashBow);
                            const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.014, 10, 36), goldMetalMat);
                            hemTrim.rotation.x = Math.PI / 2; hemTrim.position.y = -(skirtH - 0.01); skirtWrap.add(hemTrim);
                        }
                    } else {
                        const bodyMat = isGala ? galaAccentMat : primaryClothMat;
                        const shirtBody = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.142, 0.33, 28), bodyMat);
                        shirtBody.position.y = 0.185; shirtBody.scale.set(1.06, 1, 0.88); shirtBody.castShadow = true; shirtBody.receiveShadow = true; torso.add(shirtBody);

                        const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.138, 24, 16), bodyMat);
                        shoulderCap.scale.set(1.06, 0.55, 0.88); shoulderCap.position.y = 0.33; shoulderCap.castShadow = true; torso.add(shoulderCap);

                        if (isGala) {
                            const placket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.03), primaryClothMat);
                            placket.position.set(0, 0.22, 0.118); torso.add(placket);
                            const bowtie = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.026, 0.02), new THREE.MeshStandardMaterial({ color: '#991b3a', roughness: 0.4 }));
                            bowtie.position.set(0, 0.34, 0.128); torso.add(bowtie);
                            const pocketSq = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.024, 0.015), goldMetalMat);
                            pocketSq.position.set(0.075, 0.25, 0.118); torso.add(pocketSq);
                        } else {
                            for (const s of [-1, 1]) {
                                const collar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.03, 0.065), primaryClothMat);
                                collar.position.set(s * 0.038, 0.365, 0.03);
                                collar.rotation.z = -s * 0.25; collar.rotation.y = s * 0.28; torso.add(collar);
                            }
                        }

                        const belt = new THREE.Mesh(
                            new THREE.CylinderGeometry(0.145, 0.146, 0.038, 28),
                            new THREE.MeshStandardMaterial({ color: isGala ? '#111' : '#4a2918', roughness: 0.45 })
                        );
                        belt.scale.set(1.06, 1, 0.88); belt.position.y = 0.02; belt.castShadow = true; torso.add(belt);
                        const buckleMat = new THREE.MeshStandardMaterial({ color: '#c49b45', roughness: 0.48, metalness: 0.55 });
                        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.014), buckleMat);
                        buckle.position.set(0, 0.02, 0.128); torso.add(buckle);

                        const hipBlock = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 16), secondaryMat);
                        hipBlock.scale.set(1.04, 0.68, 0.86); hipBlock.position.y = -0.02; hipBlock.castShadow = true; pelvis.add(hipBlock);
                    }

                    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.06, 16), limbSkinMat);
                    neck.position.y = 0.38; torso.add(neck);

                    const head = new THREE.Group();
                    head.position.y = 0.65; torso.add(head);

                    const headGeo = new THREE.SphereGeometry(0.285, 56, 42, -Math.PI / 2, Math.PI * 2);
                    const headMesh = new THREE.Mesh(headGeo, skinMat);
                    headMesh.scale.set(1.05, 0.96, 1.0); headMesh.castShadow = true; headMesh.receiveShadow = true;
                    head.add(headMesh);

                    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.020, 16, 12), limbSkinMat);
                    nose.scale.set(1.05, 0.85, 1.0); nose.position.set(0, -0.062, 0.278); head.add(nose);

                    for (const s of [-1, 1]) {
                        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 14), limbSkinMat);
                        ear.scale.set(0.55, 1.0, 0.78); ear.position.set(s * 0.292, -0.02, -0.01); ear.castShadow = true; head.add(ear);
                        if (isGirl) {
                            const earring = new THREE.Mesh(new THREE.SphereGeometry(0.015, 12, 10), goldMetalMat);
                            earring.scale.set(0.8, 1.5, 0.8); earring.position.set(s * 0.295, -0.072, -0.005); head.add(earring);
                        }
                    }

                    const hairGroup = new THREE.Group(); head.add(hairGroup);
                    const hairDome = new THREE.Mesh(new THREE.SphereGeometry(0.304, 48, 36, 0, Math.PI * 2, 0, Math.PI * 0.48), hairMat);
                    hairDome.scale.set(1.06, 0.98, 1.03); hairDome.rotation.x = -0.45; hairDome.position.set(0, 0.018, -0.02);
                    hairGroup.add(hairDome);

                    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.296, 36, 28), hairMat);
                    backHair.scale.set(1.03, 0.92, 0.82); backHair.position.set(0, -0.015, -0.072); backHair.castShadow = true;
                    hairGroup.add(backHair);

                    if (isGirl) {
                        const bangSpecs = [
                            { x: -0.14, y: 0.145, z: 0.22, sx: 0.085, sy: 0.068, sz: 0.07, rz: 0.2 },
                            { x: -0.05, y: 0.155, z: 0.252, sx: 0.082, sy: 0.072, sz: 0.075, rz: 0.06 },
                            { x: 0.045, y: 0.158, z: 0.254, sx: 0.085, sy: 0.074, sz: 0.075, rz: -0.05 },
                            { x: 0.135, y: 0.145, z: 0.222, sx: 0.082, sy: 0.068, sz: 0.07, rz: -0.2 }
                        ];
                        for (const b of bangSpecs) {
                            const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), hairMat);
                            puff.scale.set(b.sx, b.sy, b.sz); puff.position.set(b.x, b.y, b.z); puff.rotation.z = b.rz;
                            hairGroup.add(puff);
                        }
                        for (const s of [-1, 1]) {
                            const temple = new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 14), hairMat);
                            temple.scale.set(0.75, 1.55, 0.85); temple.position.set(s * 0.245, 0.03, 0.11);
                            hairGroup.add(temple);
                        }
                        const ponySpecs = [
                            { x: 0, y: -0.15, z: -0.29, sx: 0.11, sy: 0.13, sz: 0.09 },
                            { x: -0.06, y: -0.25, z: -0.27, sx: 0.095, sy: 0.12, sz: 0.085 },
                            { x: 0.065, y: -0.26, z: -0.26, sx: 0.095, sy: 0.12, sz: 0.085 },
                            { x: 0, y: -0.35, z: -0.24, sx: 0.085, sy: 0.10, sz: 0.075 }
                        ];
                        for (const p of ponySpecs) {
                            const curl = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), hairMat);
                            curl.scale.set(p.sx, p.sy, p.sz); curl.position.set(p.x, p.y, p.z); curl.castShadow = true;
                            hairGroup.add(curl);
                        }
                        if (isGala) {
                            const tiaraGroup = new THREE.Group();
                            tiaraGroup.position.set(0, 0.22, 0.165);
                            tiaraGroup.rotation.x = -0.35;
                            const tiaraBand = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.007, 8, 22, Math.PI), goldMetalMat);
                            tiaraGroup.add(tiaraBand);
                            const jewelMat = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#e0f4ff', emissiveIntensity: 0.7 });
                            const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.017, 0), jewelMat);
                            jewel.position.set(0, 0.114, 0.004);
                            tiaraGroup.add(jewel);
                            [-0.034, 0.034].forEach((tx) => {
                                const sideGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.01, 0), jewelMat);
                                sideGem.position.set(tx, 0.106, 0.003);
                                tiaraGroup.add(sideGem);
                            });
                            hairGroup.add(tiaraGroup);
                        }
                    } else {
                        const boyBangs = [
                            { x: -0.16, y: 0.14, z: 0.225, sx: 0.095, sy: 0.078, sz: 0.085, rz: 0.25 },
                            { x: -0.055, y: 0.165, z: 0.258, sx: 0.105, sy: 0.078, sz: 0.088, rz: 0.12 },
                            { x: 0.065, y: 0.155, z: 0.252, sx: 0.105, sy: 0.082, sz: 0.088, rz: -0.14 },
                            { x: 0.175, y: 0.125, z: 0.21, sx: 0.092, sy: 0.084, sz: 0.082, rz: -0.26 }
                        ];
                        for (const b of boyBangs) {
                            const tuft = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), hairMat);
                            tuft.scale.set(b.sx, b.sy, b.sz); tuft.position.set(b.x, b.y, b.z); tuft.rotation.z = b.rz;
                            hairGroup.add(tuft);
                        }
                        for (const s of [-1, 1]) {
                            const sideburn = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), hairMat);
                            sideburn.scale.set(0.6, 1.45, 0.8); sideburn.position.set(s * 0.265, 0.04, 0.09); hairGroup.add(sideburn);
                        }
                    }

                    const shoulderY = isGirl ? 0.31 : 0.33;
                    const shoulderX = isGirl ? 0.142 : 0.162;

                    function makeArm(side) {
                        const shoulder = new THREE.Group();
                        shoulder.position.set(side * shoulderX, shoulderY, 0);
                        torso.add(shoulder);

                        const sleeveMat = (!isGirl && isGala) ? galaAccentMat : primaryClothMat;
                        const sleeve = new THREE.Mesh(new THREE.SphereGeometry(isGirl ? 0.066 : 0.064, 20, 16), sleeveMat);
                        sleeve.scale.set(1.0, 1.28, 1.0); sleeve.position.set(side * 0.01, -0.045, 0); sleeve.castShadow = true;
                        shoulder.add(sleeve);

                        const upperMat = (!isGirl && isGala) ? galaAccentMat : limbSkinMat;
                        const upperArm = createLimb(0.15, 0.036, 0.033, upperMat);
                        upperArm.position.set(side * 0.015, -0.03, 0);
                        shoulder.add(upperArm);

                        const elbow = new THREE.Group();
                        elbow.position.y = -0.15;
                        upperArm.add(elbow);

                        const foreMat = (!isGirl && isGala) ? galaAccentMat : limbSkinMat;
                        const forearm = createLimb(0.14, 0.032, 0.028, foreMat);
                        elbow.add(forearm);

                        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), limbSkinMat);
                        hand.scale.set(0.92, 1.12, 0.85); hand.position.y = -0.155; hand.castShadow = true;
                        elbow.add(hand);

                        const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), limbSkinMat);
                        thumb.position.set(-side * 0.024, -0.145, 0.018);
                        elbow.add(thumb);

                        const handMount = new THREE.Group();
                        handMount.position.set(0, -0.165, 0.02);
                        elbow.add(handMount);

                        return { shoulder, elbow, hand, handMount };
                    }

                    const leftArm = makeArm(1);
                    const rightArm = makeArm(-1);

                    function makeLeg(side) {
                        const hip = new THREE.Group();
                        hip.position.set(side * 0.072, -0.03, 0);
                        pelvis.add(hip);
                        const legMat = isGirl ? limbSkinMat : secondaryMat;
                        const rTop = isGirl ? 0.044 : 0.058;
                        const rMid = isGirl ? 0.039 : 0.052;
                        const rBot = isGirl ? 0.034 : 0.046;
                        const thigh = createLimb(0.18, rTop, rMid, legMat);
                        hip.add(thigh);
                        const knee = new THREE.Group();
                        knee.position.y = -0.18;
                        hip.add(knee);
                        const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(rMid, 14, 12), legMat);
                        knee.add(kneeCap);
                        const shin = createLimb(0.18, rMid, rBot, legMat);
                        knee.add(shin);
                        const foot = new THREE.Group();
                        foot.position.y = -0.19; knee.add(foot);
                        const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 16), shoeMat);
                        shoe.scale.set(0.88, 0.68, 1.38); shoe.position.set(0, -0.022, 0.026);
                        shoe.castShadow = true; shoe.receiveShadow = true; foot.add(shoe);
                        return { hip, knee, foot };
                    }
                    const leftLeg = makeLeg(1);
                    const rightLeg = makeLeg(-1);

                    const heldRingBox = createRingBoxMesh();
                    heldRingBox.visible = false;
                    heldRingBox.rotation.x = 0.9;
                    rightArm.handMount.add(heldRingBox);

                    scene.add(root);
                    return {
                        role, root, pelvis, torso, head, skirtWrap, leftArm, rightArm, leftLeg, rightLeg,
                        faceCtrl, heldRingBox
                    };
                }

                const [roleA, roleB] = cast.split('-');
                const proposer = createHumanRig(roleA === 'girl' ? 'girl' : 'boy', outfit, textures, chibiColors, 0);
                const partner = createHumanRig(roleB === 'boy' ? 'boy' : 'girl', outfit, textures, chibiColors, 1);
                proposer.root.position.set(-0.48, 0.02, 0.12);
                proposer.root.rotation.y = Math.PI / 2;
                partner.root.position.set(0.48, 0.02, 0.12);
                partner.root.rotation.y = -Math.PI / 2;

                // Celebration Particle Pool
                const particles = [];
                const pGeo = new THREE.SphereGeometry(0.032, 6, 6);
                const spawnBurst = (origin, colors, count, spd) => {
                    for (let i = 0; i < count; i++) {
                        const c = colors[i % colors.length];
                        const m = new THREE.Mesh(pGeo, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6, transparent: true, opacity: 1 }));
                        m.position.copy(origin);
                        scene.add(m);
                        const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
                        const v = spd * (0.5 + Math.random() * 0.7);
                        particles.push({ m, vx: Math.sin(ph) * Math.cos(th) * v, vy: Math.cos(ph) * v + 2.0, vz: Math.sin(ph) * Math.sin(th) * v, life: 1.6, max: 1.6 });
                    }
                };

                const damp = (a, b, lam, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-lam * dt));
                const poseRig = (rig, isProp, t, dt) => {
                    const isGirl = (isProp ? roleA : roleB) === 'girl';
                    let py = 0.46 + Math.sin(t * 2.1 + (isGirl ? 1 : 0)) * 0.008;
                    let tP = 0, tR = 0, hP = 0.04, hY = 0;
                    let lSX = 0.03, lSZ = isGirl ? 0.16 : 0.14, lEX = -0.14;
                    let rSX = 0.03, rSZ = isGirl ? -0.16 : -0.14, rEX = -0.14;
                    let lHX = 0, lKX = 0, rHX = 0, rKX = 0;
                    rig.heldRingBox.visible = isProp && stage === 'kneeling';

                    if (stage === 'standing') {
                        if (isProp) { lSX = -0.24; lSZ = 0.52; lEX = -0.25; }
                        else { rSX = -0.24; rSZ = -0.52; rEX = -0.25; }
                        rig.faceCtrl.setState('normal', (t % 4.1) > 3.94 ? 1 : 0, 0.35);
                    } else if (stage === 'kneeling') {
                        if (isProp) {
                            py = 0.28; tP = 0.08;
                            lHX = -1.25; lKX = 1.25;
                            rHX = 0.12; rKX = 1.42;
                            rSX = -1.32; rSZ = 0.14; rEX = -0.32;
                            lSX = -0.58; lSZ = -0.22; lEX = -1.25;
                            hP = -0.22;
                            if (rig.heldRingBox.userData.gem) rig.heldRingBox.userData.gem.rotation.y = t * 2.5;
                            rig.faceCtrl.setState('happy', (t % 4.1) > 3.94 ? 1 : 0, 0.75);
                        } else {
                            tP = 0.04;
                            lSX = -0.92; lSZ = -0.24; lEX = -1.32;
                            rSX = -0.92; rSZ = 0.24; rEX = -1.32;
                            hP = 0.16;
                            rig.faceCtrl.setState('blush', ((t + 1.3) % 3.7) > 3.54 ? 1 : 0, 0.85);
                        }
                    } else {
                        const wave = Math.sin(t * 7.2 + (isGirl ? 0.6 : 0));
                        const jump = Math.abs(Math.sin(t * 5.6 + (isGirl ? 0.45 : 0)));
                        py = 0.46 + jump * 0.044; tP = -0.06; tR = wave * 0.07;
                        lSX = -2.42 + wave * 0.28; lSZ = 0.52; lEX = -0.35 + wave * 0.15;
                        rSX = -2.42 - wave * 0.28; rSZ = -0.52; rEX = -0.35 - wave * 0.15;
                        lHX = -jump * 0.18; rHX = -jump * 0.18; lKX = jump * 0.34; rKX = jump * 0.34;
                        hP = -0.20;
                        rig.faceCtrl.setState('happy', 0, 0.9);
                    }

                    if (rig.skirtWrap) {
                        const kRatio = (isProp && stage === 'kneeling') ? 1 : 0;
                        rig.skirtWrap.scale.y = damp(rig.skirtWrap.scale.y, kRatio ? 0.52 : 1.0, 10, dt);
                        rig.skirtWrap.scale.z = damp(rig.skirtWrap.scale.z, kRatio ? 1.18 : 1.0, 10, dt);
                        rig.skirtWrap.scale.x = damp(rig.skirtWrap.scale.x, kRatio ? 1.08 : 1.0, 10, dt);
                        rig.skirtWrap.position.y = damp(rig.skirtWrap.position.y, kRatio ? 0.08 : 0.04, 10, dt);
                    }

                    rig.pelvis.position.y = damp(rig.pelvis.position.y, py, 12, dt);
                    rig.torso.rotation.x = damp(rig.torso.rotation.x, tP, 10, dt);
                    rig.torso.rotation.z = damp(rig.torso.rotation.z, tR, 10, dt);
                    rig.head.rotation.x = damp(rig.head.rotation.x, hP, 8, dt);
                    rig.head.rotation.y = damp(rig.head.rotation.y, hY, 8, dt);
                    rig.leftArm.shoulder.rotation.x = damp(rig.leftArm.shoulder.rotation.x, lSX, 12, dt);
                    rig.leftArm.shoulder.rotation.z = damp(rig.leftArm.shoulder.rotation.z, lSZ, 12, dt);
                    rig.leftArm.elbow.rotation.x = damp(rig.leftArm.elbow.rotation.x, lEX, 12, dt);
                    rig.rightArm.shoulder.rotation.x = damp(rig.rightArm.shoulder.rotation.x, rSX, 12, dt);
                    rig.rightArm.shoulder.rotation.z = damp(rig.rightArm.shoulder.rotation.z, rSZ, 12, dt);
                    rig.rightArm.elbow.rotation.x = damp(rig.rightArm.elbow.rotation.x, rEX, 12, dt);
                    rig.leftLeg.hip.rotation.x = damp(rig.leftLeg.hip.rotation.x, lHX, 14, dt);
                    rig.leftLeg.knee.rotation.x = damp(rig.leftLeg.knee.rotation.x, lKX, 14, dt);
                    rig.rightLeg.hip.rotation.x = damp(rig.rightLeg.hip.rotation.x, rHX, 14, dt);
                    rig.rightLeg.knee.rotation.x = damp(rig.rightLeg.knee.rotation.x, rKX, 14, dt);
                };

                currentStageApi = {
                    triggerCeleb() {
                        spawnBurst(new THREE.Vector3(0, 1.15, 0.2), ['#ff79a8', '#ffd86b', '#ffffff', '#b59cff'], 34, 2.8);
                        setTimeout(() => !cancelled && spawnBurst(new THREE.Vector3(-0.9, 2.3, -2.2), ['#ffd86b', '#ff85b3', '#8ce3ff'], 30, 3.2), 280);
                        setTimeout(() => !cancelled && spawnBurst(new THREE.Vector3(0.9, 2.4, -2.2), ['#ff85b3', '#ffffff', '#ffd86b'], 30, 3.2), 560);
                    },
                    triggerRingSpark() {
                        spawnBurst(new THREE.Vector3(-0.18, 0.64, 0.24), ['#ffffff', '#aee8ff', '#ffd86b'], 18, 1.3);
                    }
                };

                if (typeof ResizeObserver !== 'undefined') {
                    ro = new ResizeObserver(() => {
                        if (cancelled) return;
                        const nw = Math.max(240, viewportEl.clientWidth || 480);
                        const nh = Math.max(220, viewportEl.clientHeight || 320);
                        camera.aspect = nw / nh; camera.updateProjectionMatrix();
                        renderer.setSize(nw, nh, false);
                    });
                    ro.observe(viewportEl);
                }

                const clock = new THREE.Clock();
                let burstTimer = 0;
                const loop = () => {
                    if (cancelled) return;
                    rafId = requestAnimationFrame(loop);
                    const dt = Math.min(clock.getDelta(), 0.05);
                    const t = clock.elapsedTime;

                    poseRig(proposer, true, t, dt);
                    poseRig(partner, false, t, dt);

                    if (stage === 'celebrating') {
                        burstTimer += dt;
                        if (burstTimer > 1.35) {
                            burstTimer = 0;
                            spawnBurst(new THREE.Vector3((Math.random() - 0.5) * 2.2, 2.1 + Math.random() * 0.7, -2.2), ['#ff85b3', '#ffd86b', '#8ce3ff', '#ffffff'], 24, 2.6);
                        }
                    }

                    for (let i = particles.length - 1; i >= 0; i--) {
                        const p = particles[i];
                        p.life -= dt; p.vy -= 4.2 * dt;
                        p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
                        p.m.material.opacity = Math.max(0, p.life / p.max);
                        if (p.life <= 0) { scene.remove(p.m); p.m.material.dispose(); particles.splice(i, 1); }
                    }

                    const dist = stage === 'kneeling' ? 2.65 : (stage === 'celebrating' ? 3.25 : 2.95);
                    const camY = stage === 'kneeling' ? 1.24 : (stage === 'celebrating' ? 1.62 : 1.38);
                    const tgtY = stage === 'kneeling' ? 0.72 : (stage === 'celebrating' ? 0.88 : 0.82);
                    const effYaw = camYaw + Math.sin(t * 0.45) * 0.08;
                    camera.position.x = damp(camera.position.x, Math.sin(effYaw) * dist, 5, dt);
                    camera.position.z = damp(camera.position.z, Math.cos(effYaw) * dist, 5, dt);
                    camera.position.y = damp(camera.position.y, camY, 5, dt);
                    camera.lookAt(0, tgtY, 0.06);

                    renderer.render(scene, camera);
                };
                loop();
            };

            // Build inline card
            const section = d.createElement('section');
            section.id = 'magic-propose-knees-section';
            section.style.cssText = 'width:100%; display:flex; justify-content:center;';

            const card = d.createElement('div');
            card.className = 'pk-card';
            card.innerHTML = `
                <div class="pk-top-row">
                    <span class="pk-badge">💍 ${isHi ? 'प्रपोज़ मोमेंट · 3D' : 'PROPOSE ON KNEES · 3D'}</span>
                    <button type="button" class="pk-fs-btn" id="pk-expand-btn">⛶ ${isHi ? 'फुल स्क्रीन' : 'Full Screen'}</button>
                </div>
                <h3 class="pk-title">${escapeHtml(isHi ? `${recipient} के लिए एक ख़ास पल ✨` : `A Special Question For ${recipient} ✨`)}</h3>
                <div class="pk-viewport" id="pk-inline-viewport">
                    <span class="pk-hint">✨ Drag to rotate</span>
                </div>
                <div class="pk-controls" id="pk-inline-controls"></div>
            `;
            section.appendChild(card);
            insertSectionBeforeFinal(d, section);

            const renderControls = (ctrlHost, isFullscreen) => {
                if (!ctrlHost) return;
                if (stage === 'standing') {
                    ctrlHost.innerHTML = `
                        <p class="pk-question">${escapeHtml(isHi ? 'नीचे टैप करके देखें दिल की सबसे ख़ास बात...' : 'Tap below when your heart is ready...')}</p>
                        <div class="pk-btn-row">
                            <button type="button" class="pk-btn pk-btn-gold pk-go-kneel">💍 ${isHi ? 'घुटनों पर प्रपोज़ करें' : 'Tap to Propose'}</button>
                        </div>
                    `;
                    ctrlHost.querySelector('.pk-go-kneel').onclick = () => {
                        stage = 'kneeling';
                        playChord('propose');
                        currentStageApi?.triggerRingSpark();
                        syncBothControls();
                    };
                } else if (stage === 'kneeling') {
                    ctrlHost.innerHTML = `
                        <p class="pk-question">${escapeHtml(questionText)}</p>
                        <div class="pk-btn-row">
                            <button type="button" class="pk-btn pk-btn-rose pk-say-yes">💖 ${isHi ? 'हाँ, हमेशा के लिए! 💍' : 'YES, Forever! 💍'}</button>
                            ${dodgeNo ? `<button type="button" class="pk-btn pk-btn-ghost pk-dodge-btn">${isHi ? '🙈 सोचने दो' : 'Not Yet 🙈'}</button>` : `<button type="button" class="pk-btn pk-btn-ghost pk-say-yes">✨ ${isHi ? 'बिल्कुल हाँ!' : 'Of Course! ✨'}</button>`}
                        </div>
                    `;
                    ctrlHost.querySelectorAll('.pk-say-yes').forEach(b => {
                        b.onclick = () => {
                            stage = 'celebrating';
                            playChord('yes');
                            currentStageApi?.triggerCeleb();
                            ensureConfetti((cfn) => {
                                cfn && cfn({ particleCount: 95, spread: 85, origin: { y: 0.6 }, colors: ['#ff79a8', '#ffd86b', '#ffffff', '#b59cff'] });
                            });
                            syncBothControls();
                        };
                    });
                    const dodgeBtn = ctrlHost.querySelector('.pk-dodge-btn');
                    if (dodgeBtn) {
                        const dodgeMove = (ev) => {
                            ev.stopPropagation();
                            const dx = (Math.random() > 0.5 ? 1 : -1) * (55 + Math.random() * 55);
                            const dy = (Math.random() - 0.5) * 44;
                            dodgeBtn.style.transform = `translate(${dx}px, ${dy}px) scale(0.92)`;
                        };
                        dodgeBtn.addEventListener('mouseenter', dodgeMove);
                        dodgeBtn.addEventListener('touchstart', (e) => { e.preventDefault(); dodgeMove(e); }, { passive: false });
                        dodgeBtn.addEventListener('click', dodgeMove);
                    }
                } else {
                    ctrlHost.innerHTML = `
                        <div class="pk-celeb-note">${escapeHtml(celebText)}</div>
                        <div class="pk-btn-row">
                            <button type="button" class="pk-btn pk-btn-ghost pk-replay-btn">↺ ${isHi ? 'फिर से देखें' : 'Replay Moment'}</button>
                            ${isFullscreen ? `<button type="button" class="pk-btn pk-btn-gold pk-close-fs">✓ ${isHi ? 'वापस जाएं' : 'Back to Surprise'}</button>` : ''}
                        </div>
                    `;
                    ctrlHost.querySelector('.pk-replay-btn').onclick = () => {
                        stage = 'standing';
                        syncBothControls();
                    };
                    ctrlHost.querySelector('.pk-close-fs')?.addEventListener('click', closeFullscreen);
                }
            };

            const inlineViewport = card.querySelector('#pk-inline-viewport');
            const inlineCtrlHost = card.querySelector('#pk-inline-controls');
            let overlayEl = null;

            function syncBothControls() {
                renderControls(inlineCtrlHost, false);
                if (overlayEl) renderControls(overlayEl.querySelector('#pk-ov-controls'), true);
            }

            const closeFullscreen = () => {
                if (!overlayEl) return;
                if (activeRendererDispose) { try { activeRendererDispose(); } catch (_) { } activeRendererDispose = null; }
                overlayEl.remove();
                overlayEl = null;
                mountPropose3DStage(inlineViewport);
                syncBothControls();
            };

            const openFullscreen = () => {
                if (overlayEl) return;
                overlayEl = d.createElement('div');
                overlayEl.id = 'magic-pk-overlay';
                overlayEl.className = 'pk-overlay';
                overlayEl.innerHTML = `
                    <div class="pk-top-row" style="max-width:980px; width:100%; margin:0 auto;">
                        <span class="pk-badge">💍 ${isHi ? 'स्पेशल प्रपोज़ल · 3D' : 'SPECIAL PROPOSAL · 3D'}</span>
                        <button type="button" class="pk-fs-btn" id="pk-ov-close">✕ ${isHi ? 'बंद करें' : 'Close'}</button>
                    </div>
                    <div class="pk-ov-viewport" id="pk-ov-viewport"></div>
                    <div class="pk-controls" id="pk-ov-controls" style="max-width:680px; width:100%; margin:6px auto 8px;"></div>
                `;
                d.body.appendChild(overlayEl);
                overlayEl.querySelector('#pk-ov-close').onclick = closeFullscreen;
                mountPropose3DStage(overlayEl.querySelector('#pk-ov-viewport'));
                syncBothControls();
            };

            card.querySelector('#pk-expand-btn').onclick = openFullscreen;

            section.__proposeCleanup = () => {
                if (activeRendererDispose) { try { activeRendererDispose(); } catch (_) { } activeRendererDispose = null; }
                if (overlayEl) { overlayEl.remove(); overlayEl = null; }
            };

            syncBothControls();
            mountPropose3DStage(inlineViewport);

            const scrollFn = w.scrollToElement || (w.parent && w.parent.scrollToElement);
            if (scrollFn) scrollFn(d, section);

            return { cleanup: () => featureMap.proposeOnKnees.disable(d) };
        },
        disable: function (d) {
            if (!d) return;
            const sec = d.getElementById('magic-propose-knees-section');
            if (sec && typeof sec.__proposeCleanup === 'function') {
                try { sec.__proposeCleanup(); } catch (_) { }
            }
            sec?.remove();
            d.getElementById('magic-pk-overlay')?.remove();
        }
    };



    // Global Event Delegation: Guarantees 100% button interactivity on generated & shared websites
    if (typeof document !== 'undefined') {
        const handleGlobalInteraction = function (e) {
            const target = e.target;
            if (!target) return;

            // 1. Virtual Cake: "Blow Candles & Cut Cake!" Button or Cake Stage
            const blowBtn = target.closest ? (target.closest('#vc-blow-btn') || target.closest('.vc-btn')) : null;
            const cakeStage = target.closest ? target.closest('#vc-cake-stage') : null;
            if (blowBtn || cakeStage) {
                const section = (blowBtn || cakeStage).closest('#magic-virtual-cake-section') || document.getElementById('magic-virtual-cake-section');
                if (section) {
                    e.preventDefault();
                    e.stopPropagation();
                    triggerBlowAndCutCake(section);
                    return;
                }
            }

            // 2. Interactive Cake Slice Tapping
            const sliceCard = target.closest ? target.closest('.vc-slice-card') : null;
            if (sliceCard) {
                e.stopPropagation();
                triggerCakeSliceTap(sliceCard);
                return;
            }

            // 3. Virtual Hug: "Hug For You 🤗" Button
            const hugBtn = target.closest ? (target.closest('#vhBtn') || target.closest('.vh-btn')) : null;
            if (hugBtn) {
                const doc = hugBtn.ownerDocument || document;
                const section = hugBtn.closest('#magic-virtual-hug-section') || doc.getElementById('magic-virtual-hug-section');
                e.preventDefault();
                e.stopPropagation();
                triggerVirtualHug(section || doc);
                return;
            }

            // 4. Cute Birthday Poster: "Tap to Celebrate" Badge or Poster Card
            const namedBadge = target.closest ? (target.closest('.magic-named-card-badge') || target.closest('#magic-named-card-wrap') || target.closest('.magic-named-card-wrap')) : null;
            if (namedBadge) {
                const doc = namedBadge.ownerDocument || document;
                const section = namedBadge.closest('#magic-named-birthday-card-section') || doc.getElementById('magic-named-birthday-card-section');
                e.preventDefault();
                e.stopPropagation();
                triggerNamedCardCelebration(section || doc, e);
                return;
            }

            // 5. Flower Bouquet: Tap to flip card
            const flipScene = target.closest ? target.closest('.fb-flip-scene') : null;
            if (flipScene) {
                flipScene.classList.toggle('flipped');
                return;
            }
        };

        // Attach capture-phase listener to catch clicks anywhere in DOM
        document.addEventListener('click', handleGlobalInteraction, true);
    }

    featureMap._syncBgmCoordinator = syncTemplateBgmCoordinator;

    if (typeof document !== 'undefined') {
        const initOwnBgmCoordinator = () => {
            try { syncTemplateBgmCoordinator(document, typeof window !== 'undefined' ? window : null); } catch (e) { }
        };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initOwnBgmCoordinator, { once: true });
        } else {
            initOwnBgmCoordinator();
        }
    }

    if (typeof window !== 'undefined') {
        window.FEATURE_MAP = featureMap;
    }

    return featureMap;
})();


