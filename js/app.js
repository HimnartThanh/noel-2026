/**
 * NoelApp — Orchestrates NoelScene, AudioManager, GestureController,
 * Mouse/Touch/Keyboard parity, 5 Pastel Ticket-Stub Vouchers, and the Christmas Letter.
 */
(function () {
  const STORAGE_KEY = 'noel2026_meow_v1';
  const META_STORAGE_KEY = 'noel2026_meow_meta_v1';

  const MODE_LABELS = {
    TREE: 'Cây Thông Phép Màu',
    EXPLODE: 'Vũ Trụ Kỷ Niệm',
    PHOTO: 'Xem Cận Cảnh',
    GIFTS: 'Đống Quà & Thư Gửi Meow',
    HEART: 'Trái Tim Yêu Thương',
    SNOWFLAKE: 'Bức Chân Dung Bí Mật'
  };

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  class NoelApp {
    constructor() {
      this.config = window.NOEL_CONFIG;
      this.scene = null;
      this.audio = new window.AudioManager(this.config.playlist);
      this.gestures = null;

      this.started = false;
      this.cameraEnabled = false;
      this.wandMode = false;
      this.currentState = 'TREE';
      this.themeIndex = 0;

      // Blind-box deck & progressive discovery state
      this.cards = this.config.gachaCards || [];
      this.collectedIds = this.loadCollected();
      this.letterDiscovered = this.loadLetterDiscovered();
      this.deck = this.buildFreshDeck();
      this.activeVoucherCard = null;
      this.questDone = new Set();
      this.questDismissed = false;
      this.hasInteracted = false;
      this.whisperTimer = null;

      // Direct-manipulation pointer, hold, double-tap & wheel state
      this.pointerDown = false;
      this.pointerStartX = 0;
      this.pointerStartY = 0;
      this.pointerLastX = 0;
      this.pointerMoved = false;
      this.giftDragTriggered = false;
      this.photoSwipeConsumed = false;
      this.downHit = null;
      this.lastTapTime = 0;
      this.lastTapTarget = null;
      this.holdRaf = null;
      this.holdStartTime = 0;
      this.holdTriggered = false;
      this.lastWheelTime = 0;

      this.toastTimer = null;
      this.lastTime = performance.now();

      this.cacheElements();
      this.initSceneImmediately();
      this.populateLetterContent();
      this.bindUI();
      this.syncUI();
      this.startLoop();
    }

    cacheElements() {
      this.el = {
        canvasContainer: document.getElementById('canvas-container'),
        startOverlay: document.getElementById('start-overlay'),
        btnStartCam: document.getElementById('btn-start-cam'),
        btnStartNoCam: document.getElementById('btn-start-nocam'),

        hudLayer: document.getElementById('hud-layer'),
        btnMusic: document.getElementById('btn-music'),
        btnNextTrack: document.getElementById('btn-next-track'),
        trackName: document.getElementById('track-name'),

        btnCameraToggle: document.getElementById('btn-camera-toggle'),
        btnLetter: document.getElementById('btn-letter'),
        btnCollection: document.getElementById('btn-collection'),
        collectionBadge: document.getElementById('collection-badge'),
        btnGuide: document.getElementById('btn-guide'),

        cameraPreviewWrap: document.getElementById('camera-preview-wrap'),
        cameraPreview: document.getElementById('camera-preview'),
        inputVideo: document.getElementById('input-video'),
        gestureStatus: document.getElementById('gesture-status'),

        giftPrompt: document.getElementById('gift-prompt'),
        pullFill: document.getElementById('pull-fill'),
        whisperHint: document.getElementById('whisper-hint'),
        photoEdgeNav: document.getElementById('photo-edge-nav'),
        btnPrevPhoto: document.getElementById('btn-prev-photo'),
        btnNextPhoto: document.getElementById('btn-next-photo'),

        camQuest: document.getElementById('cam-quest'),
        btnCloseQuest: document.getElementById('btn-close-quest'),
        questItems: Array.from(document.querySelectorAll('.cam-quest-item[data-quest]')),

        // Pastel Voucher Modal
        gachaModal: document.getElementById('gacha-modal'),
        voucherEyebrow: document.getElementById('voucher-eyebrow'),
        voucherHeadline: document.getElementById('voucher-headline'),
        voucherSubtitle: document.getElementById('voucher-subtitle'),
        voucherDesc: document.getElementById('voucher-desc'),
        voucherCode: document.getElementById('voucher-code'),
        voucherExpiry: document.getElementById('voucher-expiry'),
        voucherUsageNote: document.getElementById('voucher-usage-note'),
        gachaProgress: document.getElementById('gacha-progress'),
        btnPullAnother: document.getElementById('btn-pull-another'),
        btnSaveVoucher: document.getElementById('btn-save-voucher'),
        btnVoucherToLetter: document.getElementById('btn-voucher-to-letter'),
        btnCloseGacha: document.getElementById('btn-close-gacha'),

        // Christmas Letter Modal
        letterModal: document.getElementById('letter-modal'),
        letterEyebrow: document.getElementById('letter-eyebrow'),
        letterGreeting: document.getElementById('letter-heading'),
        letterBody: document.getElementById('letter-body'),
        letterDate: document.getElementById('letter-date'),
        letterSignature: document.getElementById('letter-signature'),
        btnCloseLetter: document.getElementById('btn-close-letter'),

        // Collection Drawer
        collectionBackdrop: document.getElementById('collection-backdrop'),
        collectionList: document.getElementById('collection-list'),
        collectionSub: document.getElementById('collection-sub'),
        btnCloseCollection: document.getElementById('btn-close-collection'),
        btnCollectionLetter: document.getElementById('btn-collection-letter'),
        btnResetCollection: document.getElementById('btn-reset-collection'),

        // Guide Modal
        guideModal: document.getElementById('guide-modal'),
        btnCloseGuide: document.getElementById('btn-close-guide'),

        toast: document.getElementById('toast'),
        copyright: document.getElementById('copyright')
      };
    }

    initSceneImmediately() {
      this.scene = new window.NoelScene(this.el.canvasContainer, this.config);
      if (this.el.copyright && this.config.copyright) {
        this.el.copyright.textContent = this.config.copyright;
      }
      if (this.config.playlist.length <= 1 && this.el.btnNextTrack) {
        this.el.btnNextTrack.classList.add('hidden');
      }
      this.applyThemeAccent(this.config.themes[0]);
    }

    populateLetterContent() {
      const letter = this.config.letter;
      if (!letter) return;
      this.el.letterEyebrow.textContent = letter.eyebrow || 'THƯ GIÁNG SINH GỬI MEOW';
      this.el.letterGreeting.textContent = letter.greeting || 'Meow ơi,';
      this.el.letterBody.innerHTML = '';
      (letter.paragraphs || []).forEach((text) => {
        const p = document.createElement('p');
        p.textContent = text;
        this.el.letterBody.appendChild(p);
      });
      this.el.letterDate.textContent = letter.date || '';
      this.el.letterSignature.textContent = letter.signature || 'Gâu';
    }

    bindUI() {
      // Start screen button
      this.el.btnStartCam.addEventListener('click', () => this.beginExperience(true));
      if (this.el.btnStartNoCam) {
        this.el.btnStartNoCam.addEventListener('click', () => this.beginExperience(false));
      }

      // Music
      this.el.btnMusic.addEventListener('click', async () => {
        const playing = await this.audio.togglePlay();
        this.updateMusicUI(playing);
      });
      if (this.el.btnNextTrack) {
        this.el.btnNextTrack.addEventListener('click', async () => {
          const track = await this.audio.nextTrack();
          this.el.trackName.textContent = track.title;
          this.showToast('Đang phát: ' + track.title);
        });
      }

      // Top right tools
      this.el.btnCameraToggle.addEventListener('click', () => this.toggleCamera());
      this.el.btnLetter.addEventListener('click', () => this.openLetterModal());
      this.el.btnCollection.addEventListener('click', () => this.openCollection());
      this.el.btnGuide.addEventListener('click', () => this.openGuideModal());

      if (this.el.btnCloseQuest) {
        this.el.btnCloseQuest.addEventListener('click', () => {
          this.questDismissed = true;
          this.syncCamQuest();
        });
      }

      // Minimal Photo Edge Arrows
      if (this.el.btnPrevPhoto) {
        this.el.btnPrevPhoto.addEventListener('click', (e) => {
          e.stopPropagation();
          this.stepPhoto(-1);
        });
      }
      if (this.el.btnNextPhoto) {
        this.el.btnNextPhoto.addEventListener('click', (e) => {
          e.stopPropagation();
          this.stepPhoto(1);
        });
      }

      // Pastel Voucher modal
      this.el.btnPullAnother.addEventListener('click', () => this.openGachaBlindBox());
      if (this.el.btnSaveVoucher) {
        this.el.btnSaveVoucher.addEventListener('click', () => {
          if (this.activeVoucherCard) this.renderVoucherToPng(this.activeVoucherCard);
        });
      }
      this.el.btnVoucherToLetter.addEventListener('click', () => {
        this.closeGachaModal();
        this.openLetterModal();
      });
      this.el.btnCloseGacha.addEventListener('click', () => this.closeGachaModal());
      this.el.gachaModal.addEventListener('click', (e) => {
        if (e.target === this.el.gachaModal) this.closeGachaModal();
      });

      // Letter Modal
      this.el.btnCloseLetter.addEventListener('click', () => this.closeLetterModal());
      this.el.letterModal.addEventListener('click', (e) => {
        if (e.target === this.el.letterModal) this.closeLetterModal();
      });

      // Collection Drawer
      this.el.btnCloseCollection.addEventListener('click', () => this.closeCollection());
      this.el.collectionBackdrop.addEventListener('click', (e) => {
        if (e.target === this.el.collectionBackdrop) this.closeCollection();
      });
      this.el.btnCollectionLetter.addEventListener('click', () => {
        this.closeCollection();
        this.openLetterModal();
      });
      this.el.btnResetCollection.addEventListener('click', () => this.resetCollection());

      // Guide Modal
      this.el.btnCloseGuide.addEventListener('click', () => this.closeGuideModal());
      this.el.guideModal.addEventListener('click', (e) => {
        if (e.target === this.el.guideModal) this.closeGuideModal();
      });

      // Reset frame delta when returning to tab
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          this.lastTime = performance.now();
        }
      });

      // Pointer, Touch & Wheel controls on 3D Canvas
      const dom = this.scene.renderer.domElement;
      dom.addEventListener('pointerdown', (e) => this.onPointerDown(e));
      window.addEventListener('pointermove', (e) => this.onPointerMove(e));
      window.addEventListener('pointerup', (e) => this.onPointerUp(e));
      dom.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });

      // Keyboard shortcuts
      window.addEventListener('keydown', (e) => this.onKeyDown(e));
    }

    async beginExperience(enableCamera) {
      if (this.started) return;
      this.started = true;
      this.el.startOverlay.classList.add('fade-out');
      this.el.hudLayer.classList.remove('hidden');

      const playing = await this.audio.start();
      this.updateMusicUI(playing);
      this.scene.unlockVideos();

      if (enableCamera) {
        await this.enableCamera();
      } else {
        this.scheduleWhisperHint();
      }
    }

    scheduleWhisperHint() {
      if (this.hasInteracted || !this.el.whisperHint) return;
      clearTimeout(this.whisperTimer);
      this.whisperTimer = setTimeout(() => {
        if (!this.hasInteracted && this.currentState === 'TREE' && this.el.whisperHint) {
          this.el.whisperHint.classList.remove('hidden');
          requestAnimationFrame(() => {
            if (this.el.whisperHint) this.el.whisperHint.classList.add('visible');
          });
        }
      }, 2500);
    }

    markInteracted() {
      if (this.hasInteracted) return;
      this.hasInteracted = true;
      clearTimeout(this.whisperTimer);
      if (this.el.whisperHint) {
        this.el.whisperHint.classList.remove('visible');
        setTimeout(() => {
          if (this.el.whisperHint) this.el.whisperHint.classList.add('hidden');
        }, 450);
      }
    }

    async enableCamera() {
      if (!this.gestures) {
        this.gestures = new window.GestureController({
          videoEl: this.el.inputVideo,
          previewCanvas: this.el.cameraPreview,
          getState: () => this.currentState,
          onState: (st) => this.setState(st, false),
          onHandPan: (nx) => this.scene.setSpiralPanFromHand(nx),
          onPinchChange: (pinching) => {
            if (!pinching && this.currentState === 'PHOTO') {
              this.setState('EXPLODE', false);
            }
          },
          onGiftPullProgress: (p) => {
            this.scene.setGiftPullProgress(p);
            if (this.el.pullFill) this.el.pullFill.style.width = Math.round(p * 100) + '%';
            if (this.el.giftPrompt) {
              this.el.giftPrompt.classList.toggle('hidden', p <= 0.02);
            }
          },
          onGiftOpen: () => this.openGachaBlindBox(),
          onPeaceFirework: () => this.cycleThemeWithFireworks(),
          onWandMove: (nx, ny) => this.scene.emitWandSpark(nx, ny),
          onStatus: (text) => {
            if (this.el.gestureStatus) this.el.gestureStatus.textContent = text;
          },
          onError: (msg) => {
            this.cameraEnabled = false;
            this.el.cameraPreviewWrap.classList.add('hidden');
            this.el.btnCameraToggle.classList.remove('active');
            this.showToast(msg);
          }
        });
      }

      const ok = await this.gestures.start();
      this.cameraEnabled = ok;
      this.el.cameraPreviewWrap.classList.toggle('hidden', !ok);
      this.el.btnCameraToggle.classList.toggle('active', ok);
      this.syncUI();
      this.syncGesturePause();
      if (ok) {
        this.showToast('Camera cử chỉ tay đã bật');
      }
    }

    async toggleCamera() {
      if (this.cameraEnabled && this.gestures) {
        this.gestures.stop();
        this.cameraEnabled = false;
        this.el.cameraPreviewWrap.classList.add('hidden');
        this.el.btnCameraToggle.classList.remove('active');
        this.syncUI();
        this.showToast('Đã tắt Camera cử chỉ');
      } else {
        await this.enableCamera();
      }
    }

    syncGesturePause() {
      if (!this.gestures) return;
      const anyModalOpen =
        !this.el.gachaModal.classList.contains('hidden') ||
        !this.el.letterModal.classList.contains('hidden') ||
        !this.el.collectionBackdrop.classList.contains('hidden') ||
        !this.el.guideModal.classList.contains('hidden');
      this.gestures.setPaused(anyModalOpen);
    }

    syncCamQuest() {
      if (!this.el.camQuest) return;
      const allDone = this.questDone.size >= 3;
      const shouldShow = this.cameraEnabled && !this.questDismissed && !allDone;
      this.el.camQuest.classList.toggle('hidden', !shouldShow);
      this.el.questItems.forEach((item) => {
        const key = item.getAttribute('data-quest');
        item.classList.toggle('done', this.questDone.has(key));
      });
    }

    markQuestDone(mode) {
      if (!this.cameraEnabled || this.questDismissed) return;
      if (mode !== 'EXPLODE' && mode !== 'GIFTS' && mode !== 'HEART') return;
      if (this.questDone.has(mode)) return;
      this.questDone.add(mode);
      this.el.questItems.forEach((item) => {
        const key = item.getAttribute('data-quest');
        item.classList.toggle('done', this.questDone.has(key));
      });
      if (this.questDone.size >= 3) {
        this.showToast('Tuyệt vời! Bạn đã làm chủ 3 phép màu chính');
        setTimeout(() => this.syncCamQuest(), 2200);
      }
    }

    // ========================================================================
    // STATE MANAGEMENT & THEME SWITCHING
    // ========================================================================
    setState(newState, announce) {
      if (this.currentState === newState) return;
      this.currentState = newState;
      this.scene.setState(newState);

      if (newState === 'TREE') {
        this.closeGachaModal();
        this.closeLetterModal();
      }
      if (newState !== 'GIFTS') {
        this.el.pullFill.style.width = '0%';
      }

      this.markQuestDone(newState);
      this.syncUI();
      if (announce && MODE_LABELS[newState]) {
        this.showToast(MODE_LABELS[newState]);
      }
    }

    stepPhoto(delta) {
      if (!this.scene) return;
      const meta = this.scene.stepPhoto(delta);
      if (!meta) return;
      if (this.currentState !== 'PHOTO') {
        this.setState('PHOTO', false);
      }
    }

    cycleThemeWithFireworks() {
      this.themeIndex = (this.themeIndex + 1) % this.config.themes.length;
      const theme = this.scene.setTheme(this.themeIndex);
      this.applyThemeAccent(theme);
      this.scene.launchFireworks();
    }

    applyThemeAccent(theme) {
      document.documentElement.style.setProperty('--accent', theme.accentHex || '#F2CF7E');
    }

    syncUI() {
      if (this.el.giftPrompt && this.currentState !== 'GIFTS') {
        this.el.giftPrompt.classList.add('hidden');
      }
      if (this.el.photoEdgeNav) {
        this.el.photoEdgeNav.classList.toggle('hidden', this.currentState !== 'PHOTO');
      }

      // Progressive discovery: reveal Letter & Collection shortcuts only after found
      if (this.el.btnLetter) {
        this.el.btnLetter.classList.toggle('hidden', !this.letterDiscovered);
      }
      if (this.el.btnCollection) {
        this.el.btnCollection.classList.toggle('hidden', this.collectedIds.size === 0);
      }

      this.syncCamQuest();
      if (this.collectedIds.size === 0) {
        this.el.collectionBadge.classList.add('hidden');
        this.el.collectionBadge.textContent = '';
      } else {
        this.el.collectionBadge.classList.remove('hidden');
        this.el.collectionBadge.textContent = String(this.collectedIds.size);
      }
      this.el.trackName.textContent = this.audio.getCurrentTrack().title;
    }

    updateMusicUI(playing) {
      this.el.btnMusic.classList.toggle('playing', playing);
      this.el.btnMusic.setAttribute('aria-pressed', String(playing));
    }

    showToast(message) {
      this.el.toast.textContent = message;
      this.el.toast.classList.add('show');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        this.el.toast.classList.remove('show');
      }, 2400);
    }

    // ========================================================================
    // DIRECT-MANIPULATION POINTER, TOUCH, LONG-PRESS, DOUBLE-TAP & WHEEL
    // ========================================================================
    startTreeHold() {
      this.cancelTreeHold();
      this.holdStartTime = performance.now();
      this.holdTriggered = false;
      const holdDuration = 600;

      const step = (now) => {
        if (!this.pointerDown || this.currentState !== 'TREE') {
          this.cancelTreeHold();
          return;
        }
        const p = Math.min(1, (now - this.holdStartTime) / holdDuration);
        this.scene.setTreeHoldProgress(p);
        if (p >= 1) {
          this.holdTriggered = true;
          this.cancelTreeHold();
          this.setState('HEART', false);
          this.scene.triggerGiftBurst();
          if (navigator.vibrate) {
            try { navigator.vibrate(25); } catch (_) {}
          }
          return;
        }
        this.holdRaf = requestAnimationFrame(step);
      };
      this.holdRaf = requestAnimationFrame(step);
    }

    cancelTreeHold() {
      if (this.holdRaf) {
        cancelAnimationFrame(this.holdRaf);
        this.holdRaf = null;
      }
      if (this.scene) this.scene.setTreeHoldProgress(0);
    }

    onPointerDown(e) {
      if (!this.started) return;
      this.markInteracted();
      this.pointerDown = true;
      this.pointerStartX = e.clientX;
      this.pointerStartY = e.clientY;
      this.pointerLastX = e.clientX;
      this.pointerMoved = false;
      this.giftDragTriggered = false;
      this.photoSwipeConsumed = false;
      this.holdTriggered = false;

      this.downHit = this.scene.pickAtClientPoint(e.clientX, e.clientY);
      if (this.currentState === 'TREE' && this.downHit && this.downHit.type === 'tree') {
        this.startTreeHold();
      }
    }

    onPointerMove(e) {
      if (!this.started) return;

      if (!this.pointerDown) {
        // Desktop hover affordance
        if (e.pointerType === 'mouse' && this.scene) {
          const hit = this.scene.pickAtClientPoint(e.clientX, e.clientY);
          const t = hit ? hit.type : null;
          this.scene.setHoveredTarget(t);
          if (this.el.canvasContainer) {
            this.el.canvasContainer.classList.toggle('clickable', Boolean(t && t !== 'sky'));
          }
        }
        if (e.shiftKey) {
          this.scene.emitWandSpark(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
        }
        return;
      }

      const dxTotal = e.clientX - this.pointerStartX;
      const dyTotal = e.clientY - this.pointerStartY;
      const dist = Math.hypot(dxTotal, dyTotal);
      if (dist > 8) {
        this.pointerMoved = true;
        this.cancelTreeHold();
      }

      const dx = e.clientX - this.pointerLastX;

      if (this.currentState === 'TREE') {
        if (this.pointerMoved) {
          this.scene.nudgeTree(dx * 0.006);
          this.scene.emitWandSpark(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
        }
      } else if (this.currentState === 'EXPLODE') {
        this.scene.nudgeSpiral(dx * 0.0085);
      } else if (this.currentState === 'PHOTO' && !this.photoSwipeConsumed) {
        if (Math.abs(dxTotal) > 45 && Math.abs(dxTotal) > Math.abs(dyTotal) * 1.2) {
          this.photoSwipeConsumed = true;
          this.stepPhoto(dxTotal < 0 ? 1 : -1);
        }
      } else if (this.currentState === 'GIFTS' && !this.giftDragTriggered) {
        const pullUp = Math.max(0, Math.min(1, -dyTotal / 95));
        this.scene.setGiftPullProgress(pullUp);
        if (this.el.pullFill) this.el.pullFill.style.width = Math.round(pullUp * 100) + '%';
        if (this.el.giftPrompt) this.el.giftPrompt.classList.toggle('hidden', pullUp <= 0.02);
        if (pullUp >= 1) {
          this.giftDragTriggered = true;
          this.openGachaBlindBox();
        }
      }

      this.pointerLastX = e.clientX;
    }

    onPointerUp(e) {
      if (!this.pointerDown) return;
      this.pointerDown = false;
      this.cancelTreeHold();

      if (this.currentState === 'GIFTS' && !this.giftDragTriggered) {
        this.scene.setGiftPullProgress(0);
        if (this.el.pullFill) this.el.pullFill.style.width = '0%';
        if (this.el.giftPrompt) this.el.giftPrompt.classList.add('hidden');
      }

      if (this.holdTriggered || this.pointerMoved) return;

      const hit = this.scene.pickAtClientPoint(e.clientX, e.clientY) || this.downHit;
      const hitType = hit ? hit.type : 'sky';
      const now = performance.now();

      if (this.currentState === 'TREE') {
        if (hitType === 'star') {
          this.cycleThemeWithFireworks();
        } else if (hitType === 'base-gifts') {
          this.setState('GIFTS', false);
        } else if (hitType === 'tree') {
          this.setState('EXPLODE', false);
        } else {
          // Empty sky: double-tap -> SNOWFLAKE, single-tap -> gentle sparkle
          if (now - this.lastTapTime < 340 && this.lastTapTarget === 'sky') {
            this.lastTapTime = 0;
            this.lastTapTarget = null;
            this.setState('SNOWFLAKE', false);
          } else {
            this.lastTapTime = now;
            this.lastTapTarget = 'sky';
            this.scene.emitWandSpark(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
          }
        }
      } else if (this.currentState === 'EXPLODE') {
        if (hitType === 'photo') {
          this.scene.selectPhoto(hit.index);
          this.setState('PHOTO', false);
        } else {
          this.setState('TREE', false);
        }
      } else if (this.currentState === 'PHOTO') {
        if (hitType === 'photo') {
          this.stepPhoto(1);
        } else {
          this.setState('EXPLODE', false);
        }
      } else if (this.currentState === 'GIFTS') {
        if (hitType === 'envelope') {
          this.openLetterModal();
        } else if (hitType === 'gift') {
          this.openGachaBlindBox();
        } else {
          this.setState('TREE', false);
        }
      } else if (this.currentState === 'HEART' || this.currentState === 'SNOWFLAKE') {
        if (hitType === 'center') {
          this.cycleThemeWithFireworks();
        } else {
          this.setState('TREE', false);
        }
      }
    }

    onWheel(e) {
      if (!this.started) return;
      e.preventDefault();
      this.markInteracted();
      if (this.currentState === 'EXPLODE') {
        this.scene.nudgeSpiral(e.deltaY * 0.0018);
      } else if (this.currentState === 'PHOTO') {
        const now = performance.now();
        if (now - this.lastWheelTime > 300) {
          this.lastWheelTime = now;
          this.stepPhoto(e.deltaY > 0 ? 1 : -1);
        }
      } else if (this.currentState === 'TREE') {
        this.scene.nudgeTree(e.deltaY * 0.0012);
      }
    }

    onKeyDown(e) {
      if (!this.started) return;
      if (e.key === 'Escape') {
        if (!this.el.gachaModal.classList.contains('hidden')) this.closeGachaModal();
        else if (!this.el.letterModal.classList.contains('hidden')) this.closeLetterModal();
        else if (!this.el.collectionBackdrop.classList.contains('hidden')) this.closeCollection();
        else if (!this.el.guideModal.classList.contains('hidden')) this.closeGuideModal();
        else if (this.currentState === 'PHOTO') this.setState('EXPLODE', false);
        return;
      }
      if (this.currentState === 'PHOTO') {
        if (e.key === 'ArrowRight') {
          this.stepPhoto(1);
          return;
        }
        if (e.key === 'ArrowLeft') {
          this.stepPhoto(-1);
          return;
        }
      }
      if (e.key === '1') this.setState('TREE', true);
      else if (e.key === '2') this.setState('EXPLODE', true);
      else if (e.key === '3') this.setState('GIFTS', true);
      else if (e.key === '4') this.setState('HEART', true);
      else if (e.key === '5') this.setState('SNOWFLAKE', true);
      else if (e.key.toLowerCase() === 'f') this.cycleThemeWithFireworks();
      else if (e.key.toLowerCase() === 'g' && this.currentState === 'GIFTS') this.openGachaBlindBox();
      else if (e.key.toLowerCase() === 'l') this.openLetterModal();
      else if (e.key.toLowerCase() === 'm') {
        this.audio.togglePlay().then((p) => this.updateMusicUI(p));
      }
    }

    // ========================================================================
    // PASTEL TICKET-STUB VOUCHERS, LETTER MODAL & COLLECTION DRAWER
    // ========================================================================
    loadCollected() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        return new Set(Array.isArray(arr) ? arr : []);
      } catch (_) {
        return new Set();
      }
    }

    saveCollected() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.collectedIds)));
      } catch (_) {}
    }

    buildFreshDeck() {
      const uncollected = this.cards.filter((c) => !this.collectedIds.has(c.id));
      if (uncollected.length > 0) {
        return shuffleArray(uncollected);
      }
      return shuffleArray(this.cards);
    }

    drawNextCard() {
      if (this.deck.length === 0) {
        this.deck = shuffleArray(this.cards);
      }
      return this.deck.pop();
    }

    openGachaBlindBox(specificCard) {
      if (this.cards.length === 0) return;

      const isManualInspect = Boolean(specificCard);
      const card = specificCard || this.drawNextCard();

      if (!isManualInspect) {
        if (this.currentState !== 'GIFTS') {
          this.setState('GIFTS', false);
        }
        this.scene.setGiftPullProgress(0);
        this.el.pullFill.style.width = '0%';
        this.scene.triggerGiftBurst();
      }

      this.activeVoucherCard = card;
      this.collectedIds.add(card.id);
      this.saveCollected();
      this.syncUI();

      // Populate pastel ticket-stub voucher
      this.el.voucherEyebrow.textContent = 'VOUCHER QUÀ TẶNG';
      this.el.voucherHeadline.textContent = card.badge || card.title;
      this.el.voucherSubtitle.textContent = card.title || '';
      this.el.voucherDesc.textContent = card.message || '';
      this.el.voucherCode.textContent = 'Mã: ' + (card.code || 'MEOW2026');
      this.el.voucherExpiry.textContent = card.expiry || 'VÔ THỜI HẠN';
      this.el.voucherUsageNote.textContent = card.usageNote || 'Chụp màn hình gửi Gâu';
      this.el.gachaProgress.textContent =
        this.collectedIds.size >= this.cards.length
          ? 'Bạn đã sưu tầm trọn bộ voucher đặc quyền!'
          : `Đã sưu tầm ${this.collectedIds.size} voucher đặc quyền`;

      const delay = isManualInspect ? 0 : 220;
      setTimeout(() => {
        this.el.gachaModal.classList.remove('hidden');
        this.syncGesturePause();
      }, delay);
    }

    renderVoucherToPng(card) {
      const W = 1200;
      const H = 640;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      const roundRect = (x, y, w, h, r) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      };

      // Pastel pink outer frame
      ctx.fillStyle = '#ffd6e7';
      roundRect(0, 0, W, H, 42);
      ctx.fill();

      // White inner ticket
      const pad = 42;
      const tx = pad;
      const ty = pad;
      const tw = W - pad * 2;
      const th = H - pad * 2;
      ctx.fillStyle = '#ffffff';
      roundRect(tx, ty, tw, th, 32);
      ctx.fill();

      // Stub divider & semicircular notches
      const divX = tx + tw - 330;
      ctx.strokeStyle = '#ff8eb6';
      ctx.lineWidth = 4;
      ctx.setLineDash([4, 14]);
      ctx.beginPath();
      ctx.moveTo(divX, ty + 28);
      ctx.lineTo(divX, ty + th - 28);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#ffd6e7';
      ctx.beginPath();
      ctx.arc(divX, ty, 24, 0, Math.PI * 2);
      ctx.arc(divX, ty + th, 24, 0, Math.PI * 2);
      ctx.fill();

      // Decorative pastel confetti dots
      const dots = [
        { x: divX - 105, y: ty + 52, r: 11, c: '#ff7fa9' },
        { x: divX - 42, y: ty + 110, r: 7, c: '#98dfc3' },
        { x: tx + 42, y: ty + th - 115, r: 8, c: '#ff7fa9' },
        { x: divX - 52, y: ty + th - 46, r: 14, c: '#98dfc3' }
      ];
      dots.forEach((d) => {
        ctx.fillStyle = d.c;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Left main panel text
      const lx = tx + 64;
      const maxTextW = divX - lx - 48;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      ctx.fillStyle = '#e45287';
      ctx.font = '700 22px "Quicksand", "Segoe UI", sans-serif';
      ctx.fillText('VOUCHER QUÀ TẶNG', lx, ty + 62);

      ctx.fillStyle = '#361d33';
      ctx.font = '800 68px "Barlow Condensed", "Segoe UI", sans-serif';
      ctx.fillText(card.badge || card.title || '', lx, ty + 102, maxTextW);

      ctx.fillStyle = '#361d33';
      ctx.font = '700 30px "Quicksand", "Segoe UI", sans-serif';
      ctx.fillText(card.title || '', lx, ty + 190, maxTextW);

      // Wrapped description
      ctx.fillStyle = '#5b4256';
      ctx.font = '600 24px "Quicksand", "Segoe UI", sans-serif';
      const words = (card.message || '').split(' ');
      let line = '';
      let ly = ty + 244;
      for (let i = 0; i < words.length; i++) {
        const test = line ? line + ' ' + words[i] : words[i];
        if (ctx.measureText(test).width > maxTextW && line) {
          ctx.fillText(line, lx, ly);
          line = words[i];
          ly += 36;
        } else {
          line = test;
        }
      }
      if (line) ctx.fillText(line, lx, ly);

      // Code pill
      const codeText = 'Mã: ' + (card.code || 'MEOW2026');
      ctx.font = '700 24px "Quicksand", "Segoe UI", sans-serif';
      const pillW = Math.min(maxTextW, ctx.measureText(codeText).width + 58);
      const pillY = ty + th - 96;
      ctx.fillStyle = '#fff0f6';
      roundRect(lx, pillY, pillW, 52, 26);
      ctx.fill();
      ctx.fillStyle = '#e45287';
      ctx.fillText(codeText, lx + 29, pillY + 13);

      // Right stub panel
      const stubCx = divX + (tx + tw - divX) / 2;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e45287';
      ctx.font = 'italic 700 44px "Playfair Display", Georgia, serif';
      ctx.fillText('Tặng Meow', stubCx, ty + 108);

      ctx.fillStyle = '#9c7d96';
      ctx.font = '700 18px "Quicksand", "Segoe UI", sans-serif';
      ctx.fillText('HẠN DÙNG', stubCx, ty + 275);

      ctx.fillStyle = '#361d33';
      ctx.font = '800 32px "Barlow Condensed", "Segoe UI", sans-serif';
      ctx.fillText(card.expiry || 'VÔ THỜI HẠN', stubCx, ty + 312);

      ctx.fillStyle = '#5b4256';
      ctx.font = '600 19px "Quicksand", "Segoe UI", sans-serif';
      const noteWords = (card.usageNote || 'Chụp màn hình gửi Gâu').split(' ');
      let nLine = '';
      let ny = ty + 372;
      for (const w of noteWords) {
        const t = nLine ? nLine + ' ' + w : w;
        if (ctx.measureText(t).width > 240 && nLine) {
          ctx.fillText(nLine, stubCx, ny);
          nLine = w;
          ny += 28;
        } else {
          nLine = t;
        }
      }
      if (nLine) ctx.fillText(nLine, stubCx, ny);

      const link = document.createElement('a');
      const slug = (card.code || 'voucher').replace(/[^a-zA-Z0-9_-]/g, '');
      link.download = `voucher-${slug}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      this.showToast('Đã lưu ảnh Voucher về máy!');
    }

    closeGachaModal() {
      this.el.gachaModal.classList.add('hidden');
      this.syncGesturePause();
    }

    loadLetterDiscovered() {
      try {
        const raw = localStorage.getItem(META_STORAGE_KEY);
        if (!raw) return false;
        const obj = JSON.parse(raw);
        return Boolean(obj && obj.letterDiscovered);
      } catch (_) {
        return false;
      }
    }

    saveLetterDiscovered() {
      try {
        localStorage.setItem(META_STORAGE_KEY, JSON.stringify({ letterDiscovered: true }));
      } catch (_) {}
    }

    openLetterModal() {
      this.letterDiscovered = true;
      this.saveLetterDiscovered();
      if (this.el.btnLetter) {
        this.el.btnLetter.classList.remove('hidden');
        this.el.btnLetter.classList.remove('unread');
      }
      this.el.letterModal.classList.remove('hidden');
      this.syncGesturePause();
    }

    closeLetterModal() {
      this.el.letterModal.classList.add('hidden');
      this.syncGesturePause();
    }

    openGuideModal() {
      this.el.guideModal.classList.remove('hidden');
      this.syncGesturePause();
    }

    closeGuideModal() {
      this.el.guideModal.classList.add('hidden');
      this.syncGesturePause();
    }

    openCollection() {
      if (this.collectedIds.size === 0) {
        this.el.collectionSub.textContent = 'Chưa mở voucher nào';
      } else if (this.collectedIds.size >= this.cards.length) {
        this.el.collectionSub.textContent = 'Đã mở khóa trọn bộ voucher đặc quyền';
      } else {
        this.el.collectionSub.textContent = `Đã mở khóa ${this.collectedIds.size} voucher`;
      }
      this.el.collectionList.innerHTML = '';

      this.cards.forEach((card) => {
        if (!this.collectedIds.has(card.id)) return;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'collection-item';
        item.innerHTML = `
          <div class="collection-item-head">
            <span class="collection-badge-tag">${card.badge}</span>
            <span class="collection-code-mini">${card.code}</span>
          </div>
          <div class="collection-item-title">${card.title}</div>
          <p class="collection-item-msg">${card.message}</p>
        `;
        item.addEventListener('click', () => {
          this.closeCollection();
          this.openGachaBlindBox(card);
        });
        this.el.collectionList.appendChild(item);
      });

      if (this.collectedIds.size < this.cards.length) {
        const mystery = document.createElement('div');
        mystery.className = 'collection-item locked';
        mystery.innerHTML = `
          <div class="collection-item-head">
            <span class="collection-item-title">Quà Bí Mật Đang Chờ</span>
            <span class="collection-code-mini">BÍ ẨN</span>
          </div>
          <p class="collection-item-msg">Vẫn còn bất ngờ đang giấu trong Đống Quà — hãy quay lại mở thêm nhé!</p>
        `;
        this.el.collectionList.appendChild(mystery);
      }

      this.el.collectionBackdrop.classList.remove('hidden');
      this.syncGesturePause();
    }

    closeCollection() {
      this.el.collectionBackdrop.classList.add('hidden');
      this.syncGesturePause();
    }

    resetCollection() {
      if (!window.confirm('Bạn có chắc muốn đặt lại bộ sưu tập voucher để bóc lại từ đầu không?')) {
        return;
      }
      this.collectedIds.clear();
      this.saveCollected();
      this.deck = this.buildFreshDeck();
      this.syncUI();
      this.openCollection();
      this.showToast('Đã làm mới bộ sưu tập voucher');
    }

    // ========================================================================
    // RENDER LOOP
    // ========================================================================
    startLoop() {
      const tick = (now) => {
        requestAnimationFrame(tick);
        if (document.hidden) return;
        const dt = Math.min(0.05, (now - this.lastTime) / 1000);
        this.lastTime = now;
        const time = now * 0.001;

        const audioData = this.audio.update(time);
        this.scene.update(time, dt, audioData);
      };
      requestAnimationFrame(tick);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.noelApp = new NoelApp();
  });
})();
