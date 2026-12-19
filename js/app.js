/**
 * NoelApp — Orchestrates NoelScene, AudioManager, GestureController,
 * Mouse/Touch/Keyboard parity, 5 Pastel Ticket-Stub Vouchers, and the Christmas Letter.
 */
(function () {
  const STORAGE_KEY = 'noel2026_meow_v1';

  const MODE_LABELS = {
    TREE: 'Cây Thông Phép Màu',
    EXPLODE: 'Vũ Trụ 17 Ảnh & Video',
    PHOTO: 'Xem Cận Cảnh',
    GIFTS: 'Đống Quà & Thư Gửi Meow',
    HEART: 'Trái Tim Yêu Thương',
    SNOWFLAKE: 'Bông Tuyết Khổng Lồ'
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

      // 5-Voucher blind-box deck state
      this.cards = this.config.gachaCards || [];
      this.collectedIds = this.loadCollected();
      this.deck = this.buildFreshDeck();

      // Pointer drag state
      this.pointerDown = false;
      this.pointerStartX = 0;
      this.pointerStartY = 0;
      this.pointerLastX = 0;
      this.pointerMoved = false;
      this.giftDragTriggered = false;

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
        btnTheme: document.getElementById('btn-theme'),
        themeName: document.getElementById('theme-name'),

        btnCameraToggle: document.getElementById('btn-camera-toggle'),
        btnWandToggle: document.getElementById('btn-wand-toggle'),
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
        btnOpenGacha: document.getElementById('btn-open-gacha'),
        btnOpenLetter: document.getElementById('btn-open-letter'),
        photoHint: document.getElementById('photo-hint'),

        dockButtons: Array.from(document.querySelectorAll('.dock-btn[data-mode]')),
        btnFirework: document.getElementById('btn-firework'),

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

      // Music & Theme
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
      this.el.btnTheme.addEventListener('click', () => this.cycleThemeWithFireworks());

      // Top right tools
      this.el.btnCameraToggle.addEventListener('click', () => this.toggleCamera());
      this.el.btnWandToggle.addEventListener('click', () => {
        this.wandMode = !this.wandMode;
        this.el.btnWandToggle.classList.toggle('active', this.wandMode);
        this.showToast(this.wandMode ? 'Đã bật Đũa Phép — Di chuột/chạm để vẽ bụi sao' : 'Đã tắt Đũa Phép');
      });
      this.el.btnLetter.addEventListener('click', () => this.openLetterModal());
      this.el.btnCollection.addEventListener('click', () => this.openCollection());
      this.el.btnGuide.addEventListener('click', () => this.el.guideModal.classList.remove('hidden'));

      // Bottom Dock
      this.el.dockButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.getAttribute('data-mode');
          this.setState(mode, true);
        });
      });
      this.el.btnFirework.addEventListener('click', () => this.cycleThemeWithFireworks());

      // Gift prompt & Pastel Voucher modal
      this.el.btnOpenGacha.addEventListener('click', () => this.openGachaBlindBox());
      this.el.btnOpenLetter.addEventListener('click', () => this.openLetterModal());
      this.el.btnPullAnother.addEventListener('click', () => this.openGachaBlindBox());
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
      this.el.btnCloseGuide.addEventListener('click', () => this.el.guideModal.classList.add('hidden'));
      this.el.guideModal.addEventListener('click', (e) => {
        if (e.target === this.el.guideModal) this.el.guideModal.classList.add('hidden');
      });

      // Pointer & Touch controls on 3D Canvas
      const dom = this.scene.renderer.domElement;
      dom.addEventListener('pointerdown', (e) => this.onPointerDown(e));
      window.addEventListener('pointermove', (e) => this.onPointerMove(e));
      window.addEventListener('pointerup', (e) => this.onPointerUp(e));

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
        this.showToast('Chế độ Chuột / Cảm ứng sẵn sàng');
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
            this.el.pullFill.style.width = Math.round(p * 100) + '%';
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
        this.showToast('Đã tắt Camera cử chỉ');
      } else {
        await this.enableCamera();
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

      this.syncUI();
      if (announce && MODE_LABELS[newState]) {
        this.showToast(MODE_LABELS[newState]);
      }
    }

    cycleThemeWithFireworks() {
      this.themeIndex = (this.themeIndex + 1) % this.config.themes.length;
      const theme = this.scene.setTheme(this.themeIndex);
      this.applyThemeAccent(theme);
      this.scene.launchFireworks();
      this.showToast('Bảng màu: ' + theme.name);
    }

    applyThemeAccent(theme) {
      document.documentElement.style.setProperty('--accent', theme.accentHex || '#F2CF7E');
      if (this.el.themeName) this.el.themeName.textContent = theme.name;
    }

    syncUI() {
      const dockActive = this.currentState === 'PHOTO' ? 'EXPLODE' : this.currentState;
      this.el.dockButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-mode') === dockActive);
      });

      this.el.giftPrompt.classList.toggle('hidden', this.currentState !== 'GIFTS');

      if (this.currentState === 'EXPLODE') {
        this.el.photoHint.textContent = 'Kéo ngang để xoay 17 ảnh & video • Chạm vào khung hoặc chụm ngón để phóng to';
        this.el.photoHint.classList.remove('hidden');
      } else if (this.currentState === 'PHOTO') {
        this.el.photoHint.textContent = 'Chạm ra ngoài hoặc mở tay để quay lại vòng ảnh';
        this.el.photoHint.classList.remove('hidden');
      } else {
        this.el.photoHint.classList.add('hidden');
      }

      this.el.collectionBadge.textContent = this.collectedIds.size + '/' + this.cards.length;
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
    // POINTER / TOUCH & KEYBOARD PARITY
    // ========================================================================
    onPointerDown(e) {
      if (!this.started) return;
      this.pointerDown = true;
      this.pointerStartX = e.clientX;
      this.pointerStartY = e.clientY;
      this.pointerLastX = e.clientX;
      this.pointerMoved = false;
      this.giftDragTriggered = false;

      if (this.wandMode) {
        this.scene.emitWandSpark(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
      }
    }

    onPointerMove(e) {
      if (!this.started) return;

      if (e.shiftKey || (this.wandMode && this.pointerDown)) {
        this.scene.emitWandSpark(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
        if (this.wandMode) return;
      }

      if (!this.pointerDown) return;
      const dxTotal = e.clientX - this.pointerStartX;
      const dyTotal = e.clientY - this.pointerStartY;
      if (Math.hypot(dxTotal, dyTotal) > 6) {
        this.pointerMoved = true;
      }

      if (this.currentState === 'EXPLODE') {
        const dx = e.clientX - this.pointerLastX;
        this.scene.nudgeSpiral(dx * 0.0085);
      } else if (this.currentState === 'GIFTS' && !this.giftDragTriggered) {
        const pullUp = Math.max(0, Math.min(1, -dyTotal / 95));
        this.scene.setGiftPullProgress(pullUp);
        this.el.pullFill.style.width = Math.round(pullUp * 100) + '%';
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

      if (this.currentState === 'GIFTS' && !this.giftDragTriggered) {
        this.scene.setGiftPullProgress(0);
        this.el.pullFill.style.width = '0%';
      }

      if (!this.pointerMoved && !this.wandMode) {
        if (this.currentState === 'PHOTO') {
          this.setState('EXPLODE', false);
          return;
        }
        const hit = this.scene.pickAtClientPoint(e.clientX, e.clientY);
        if (hit && hit.type === 'photo') {
          this.scene.selectPhoto(hit.index);
          this.setState('PHOTO', false);
        } else if (hit && hit.type === 'envelope') {
          this.openLetterModal();
        } else if (hit && hit.type === 'gift') {
          this.openGachaBlindBox();
        }
      }
    }

    onKeyDown(e) {
      if (!this.started) return;
      if (e.key === 'Escape') {
        if (!this.el.gachaModal.classList.contains('hidden')) this.closeGachaModal();
        else if (!this.el.letterModal.classList.contains('hidden')) this.closeLetterModal();
        else if (!this.el.collectionBackdrop.classList.contains('hidden')) this.closeCollection();
        else if (!this.el.guideModal.classList.contains('hidden')) this.el.guideModal.classList.add('hidden');
        else if (this.currentState === 'PHOTO') this.setState('EXPLODE', false);
        return;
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
      this.el.gachaProgress.textContent = `Đã mở ${this.collectedIds.size} / ${this.cards.length} voucher đặc quyền`;

      const delay = isManualInspect ? 0 : 220;
      setTimeout(() => {
        this.el.gachaModal.classList.remove('hidden');
      }, delay);
    }

    closeGachaModal() {
      this.el.gachaModal.classList.add('hidden');
    }

    openLetterModal() {
      this.el.letterModal.classList.remove('hidden');
    }

    closeLetterModal() {
      this.el.letterModal.classList.add('hidden');
    }

    openCollection() {
      this.el.collectionSub.textContent = `Đã mở khóa ${this.collectedIds.size} / ${this.cards.length} voucher đặc quyền`;
      this.el.collectionList.innerHTML = '';

      this.cards.forEach((card, idx) => {
        const unlocked = this.collectedIds.has(card.id);
        const item = document.createElement(unlocked ? 'button' : 'div');
        if (unlocked) item.type = 'button';
        item.className = 'collection-item' + (unlocked ? '' : ' locked');

        if (unlocked) {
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
        } else {
          item.innerHTML = `
            <div class="collection-item-head">
              <span class="collection-item-title">Voucher Bí Ẩn #${idx + 1}</span>
              <span class="collection-code-mini">CHƯA MỞ</span>
            </div>
            <p class="collection-item-msg">Rẽ 2 tay vào Đống Quà và kéo lên để mở khóa tấm phiếu đặc quyền này.</p>
          `;
        }
        this.el.collectionList.appendChild(item);
      });

      this.el.collectionBackdrop.classList.remove('hidden');
    }

    closeCollection() {
      this.el.collectionBackdrop.classList.add('hidden');
    }

    resetCollection() {
      this.collectedIds.clear();
      this.saveCollected();
      this.deck = this.buildFreshDeck();
      this.syncUI();
      this.openCollection();
      this.showToast('Đã làm mới toàn bộ 5 thẻ voucher');
    }

    // ========================================================================
    // RENDER LOOP
    // ========================================================================
    startLoop() {
      const tick = (now) => {
        requestAnimationFrame(tick);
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
