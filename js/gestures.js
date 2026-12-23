/**
 * GestureController — MediaPipe Hands conflict-free, latching gesture recognizer
 * Supports:
 *  2-hand: HEART (release heart), CLAP_JOIN (2 hands joined -> EXPLODE 15 photos),
 *          PART_OUTWARD (2 hands open sweeping outward -> GIFTS)
 *  1-hand: FIST (TREE), PINCH (PHOTO zoom in EXPLODE / pull-up to open gacha in GIFTS),
 *          PEACE (Fireworks + switch theme), THUMBS_UP (SNOWFLAKE),
 *          POINT (Magic wand stardust trail), OPEN_PALM (pan photo spiral)
 */
(function () {
  function dist2D(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  class GestureController {
    constructor(options) {
      this.videoEl = options.videoEl;
      this.previewCanvas = options.previewCanvas;
      this.previewCtx = this.previewCanvas ? this.previewCanvas.getContext('2d') : null;
      this.getState = options.getState || (() => 'TREE');

      // Callbacks
      this.onState = options.onState || (() => {});
      this.onHandPan = options.onHandPan || (() => {});
      this.onPinchChange = options.onPinchChange || (() => {});
      this.onGiftPullProgress = options.onGiftPullProgress || (() => {});
      this.onGiftOpen = options.onGiftOpen || (() => {});
      this.onPeaceFirework = options.onPeaceFirework || (() => {});
      this.onWandMove = options.onWandMove || (() => {});
      this.onStatus = options.onStatus || (() => {});
      this.onError = options.onError || (() => {});

      this.hands = null;
      this.camera = null;
      this.running = false;
      this.paused = false;
      this.lastInferTime = 0;
      this.inferBusy = false;
      this.isMobile =
        window.innerWidth < 768 ||
        (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

      // Stability debounce
      this.candidateGesture = null;
      this.candidateFrames = 0;

      // Rolling 2-hand separation buffer for PART_OUTWARD sweep & CLAP_JOIN
      this.sepHistory = [];
      this.lastPartTrigger = 0;
      this.lastClapTrigger = 0;
      this.lastTwoHandSep = 1.0;
      this.lastTwoHandTime = 0;
      this.closingFast = false;
      this.lastPeaceTrigger = 0;
      this.lastGiftOpenTrigger = 0;

      // Pinch-pull state for GIFTS
      this.isPinching = false;
      this.pinchStartY = 0;
    }

    async start() {
      if (this.running) return true;
      if (typeof Hands === 'undefined' || typeof Camera === 'undefined') {
        this.onError('Thư viện MediaPipe chưa sẵn sàng — chuyển sang chế độ Chuột/Cảm ứng.');
        return false;
      }

      try {
        // Test camera access upfront so we handle permission denials cleanly
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240, facingMode: 'user' }
        });
        stream.getTracks().forEach((t) => t.stop());
      } catch (err) {
        this.onError('Không thể truy cập Camera — bạn vẫn dùng đầy đủ bằng Chuột / Cảm ứng.');
        return false;
      }

      try {
        this.hands = new Hands({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
        });
        this.hands.setOptions({
          maxNumHands: 2,
          modelComplexity: this.isMobile ? 0 : 1,
          minDetectionConfidence: 0.6,
          minTrackingConfidence: 0.6
        });
        this.hands.onResults((res) => this.handleResults(res));

        this.camera = new Camera(this.videoEl, {
          onFrame: async () => {
            if (!this.running || !this.hands || this.paused || this.inferBusy) return;
            const now = performance.now();
            if (now - this.lastInferTime < 60) return;
            this.lastInferTime = now;
            this.inferBusy = true;
            try {
              await this.hands.send({ image: this.videoEl });
            } finally {
              this.inferBusy = false;
            }
          },
          width: 320,
          height: 240
        });

        this.running = true;
        await this.camera.start();
        this.onStatus('Camera sẵn sàng');
        return true;
      } catch (err) {
        this.running = false;
        this.onError('Không thể khởi động nhận diện tay — chuyển sang Chuột / Cảm ứng.');
        return false;
      }
    }

    stop() {
      this.running = false;
      this.paused = false;
      this.inferBusy = false;
      if (this.camera && typeof this.camera.stop === 'function') {
        try { this.camera.stop(); } catch (_) {}
      }
      if (this.videoEl && this.videoEl.srcObject) {
        const tracks = this.videoEl.srcObject.getTracks();
        tracks.forEach((t) => t.stop());
        this.videoEl.srcObject = null;
      }
      this.resetPinch();
      this.onStatus('Camera đã tắt');
    }

    setPaused(paused) {
      this.paused = Boolean(paused);
      if (this.paused) {
        this.candidateGesture = null;
        this.candidateFrames = 0;
        this.sepHistory = [];
        this.resetPinch();
        this.onStatus('Tạm dừng cử chỉ');
      } else if (this.running) {
        this.onStatus('Camera sẵn sàng');
      }
    }

    analyzeHand(lm) {
      const wrist = lm[0];
      const palm = lm[9];
      const palmScale = Math.max(0.05, dist2D(palm, wrist));

      const isExt = (tipIdx, pipIdx) => {
        return dist2D(lm[tipIdx], wrist) / Math.max(0.02, dist2D(lm[pipIdx], wrist)) > 1.14;
      };

      const indexLen = dist2D(lm[8], wrist);
      const middleLen = dist2D(lm[12], wrist);
      const indexRatio = indexLen / Math.max(0.02, dist2D(lm[6], wrist));
      const middleRatio = middleLen / Math.max(0.02, dist2D(lm[10], wrist));

      const index = indexRatio > 1.14;
      const middle = middleRatio > 1.14;
      const ring = isExt(16, 14);
      const pinky = isExt(20, 18);
      const thumbExtended =
        dist2D(lm[4], lm[17]) / palmScale > 0.95 &&
        dist2D(lm[4], lm[5]) / palmScale > 0.45;
      const thumbUp =
        lm[4].y < lm[3].y &&
        lm[3].y < lm[2].y &&
        lm[4].y < lm[9].y - 0.03;

      const pinchRatio = dist2D(lm[4], lm[8]) / palmScale;
      const pinching = pinchRatio < 0.38;
      const fourCount = (index ? 1 : 0) + (middle ? 1 : 0) + (ring ? 1 : 0) + (pinky ? 1 : 0);

      return {
        wrist,
        palm,
        palmScale,
        index,
        middle,
        ring,
        pinky,
        indexLen,
        middleLen,
        indexRatio,
        middleRatio,
        thumbExtended,
        thumbUp,
        pinching,
        fourCount
      };
    }

    confirmGesture(name, requiredFrames) {
      if (this.candidateGesture === name) {
        this.candidateFrames++;
      } else {
        this.candidateGesture = name;
        this.candidateFrames = 1;
      }
      return this.candidateFrames >= requiredFrames;
    }

    resetPinch() {
      if (this.isPinching) {
        this.isPinching = false;
        this.onPinchChange(false);
        this.onGiftPullProgress(0);
      }
    }

    drawPreview(results) {
      if (!this.previewCtx || !this.previewCanvas) return;
      const w = this.previewCanvas.width;
      const h = this.previewCanvas.height;
      this.previewCtx.clearRect(0, 0, w, h);
      if (results.image) {
        this.previewCtx.drawImage(results.image, 0, 0, w, h);
      }
      if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        this.previewCtx.fillStyle = '#FFE8AD';
        for (const lm of results.multiHandLandmarks) {
          for (let i = 0; i < lm.length; i++) {
            const px = lm[i].x * w;
            const py = lm[i].y * h;
            this.previewCtx.beginPath();
            this.previewCtx.arc(px, py, i === 8 || i === 4 ? 2.6 : 1.5, 0, Math.PI * 2);
            this.previewCtx.fill();
          }
        }
      }
    }

    handleResults(results) {
      if (!this.running || this.paused) return;
      this.drawPreview(results);

      const hands = results.multiHandLandmarks || [];
      const now = performance.now();
      const currentState = this.getState();

      // 0 hands: latch current state — do NOT snap back to TREE
      if (hands.length === 0) {
        this.candidateGesture = null;
        this.candidateFrames = 0;
        this.sepHistory = [];
        this.resetPinch();
        this.onStatus('Đưa tay vào khung hình');
        return;
      }

      // ======================================================================
      // TWO-HAND GESTURES
      // ======================================================================
      if (hands.length === 2) {
        const h1 = hands[0];
        const h2 = hands[1];
        const a1 = this.analyzeHand(h1);
        const a2 = this.analyzeHand(h2);

        const idxDist = dist2D(h1[8], h2[8]);
        const midDist = dist2D(h1[12], h2[12]);
        const thumbDist = dist2D(h1[4], h2[4]);
        const wristDist = dist2D(h1[0], h2[0]);
        const palmDist = dist2D(h1[9], h2[9]);
        const sep = Math.abs(h1[9].x - h2[9].x);

        // Track separation history (last 550ms) for both inward clap & outward sweep
        this.sepHistory.push({ t: now, sep });
        while (this.sepHistory.length > 0 && now - this.sepHistory[0].t > 550) {
          this.sepHistory.shift();
        }
        let minRecent = sep;
        let maxRecent = sep;
        for (const item of this.sepHistory) {
          if (item.sep < minRecent) minRecent = item.sep;
          if (item.sep > maxRecent) maxRecent = item.sep;
        }
        this.lastTwoHandSep = sep;
        this.lastTwoHandTime = now;
        this.closingFast = maxRecent - sep > 0.10;

        // 1. HEART (index + thumb tips touching, wrists spaced apart)
        if (idxDist < 0.13 && thumbDist < 0.15 && wristDist > 0.21) {
          this.resetPinch();
          this.sepHistory = [];
          this.closingFast = false;
          this.onStatus('Thả Tim');
          if (this.confirmGesture('HEART', 4)) {
            this.onState('HEART');
          }
          return;
        }

        // 2. CLAP_JOIN (2 hands joined together OR fast inward clap -> EXPLODE 17 items)
        const staticJoin =
          (palmDist < 0.22 && wristDist < 0.28) ||
          (midDist < 0.14 && palmDist < 0.25 && wristDist < 0.28);
        const dynamicClap = maxRecent - sep > 0.13 && sep < 0.28;

        if (staticJoin || dynamicClap) {
          this.resetPinch();
          this.onStatus('Chập 2 tay • Vũ trụ ảnh');
          if (
            now - this.lastClapTrigger > 1000 &&
            (dynamicClap || this.confirmGesture('CLAP_JOIN', 2))
          ) {
            this.lastClapTrigger = now;
            this.sepHistory = [];
            this.closingFast = false;
            this.onState('EXPLODE');
          }
          return;
        }

        // 3. PART_OUTWARD (2 hands open sweeping outward -> GIFTS)
        if (a1.fourCount >= 3 && a2.fourCount >= 3) {
          this.resetPinch();
          const deltaSep = sep - minRecent;
          if (
            now - this.lastClapTrigger > 1200 &&
            deltaSep > 0.17 &&
            sep > 0.38 &&
            now - this.lastPartTrigger > 1500
          ) {
            this.lastPartTrigger = now;
            this.sepHistory = [];
            this.onStatus('Rẽ 2 bên • Đống quà');
            this.onState('GIFTS');
            return;
          }
          this.onStatus('Xòe 2 tay gạt ra 2 bên...');
          return;
        }
      } else {
        // Clap-occlusion catch: when 2 clapping palms touch, MediaPipe often merges them into 1 hand
        if (
          now - this.lastTwoHandTime < 350 &&
          this.lastTwoHandSep < 0.26 &&
          this.closingFast &&
          now - this.lastClapTrigger > 1200
        ) {
          this.lastClapTrigger = now;
          this.closingFast = false;
          this.sepHistory = [];
          this.resetPinch();
          this.onStatus('Chập 2 tay • Vũ trụ ảnh');
          this.onState('EXPLODE');
          return;
        }
        this.sepHistory = [];
      }

      // ======================================================================
      // ONE-HAND GESTURES
      // ======================================================================
      const lm = hands[0];
      const a = this.analyzeHand(lm);

      // 1. PINCH (context-aware: PHOTO zoom in EXPLODE, Pull-up open in GIFTS)
      if (a.pinching && (currentState === 'EXPLODE' || currentState === 'PHOTO' || currentState === 'GIFTS')) {
        if (!this.isPinching) {
          this.isPinching = true;
          this.pinchStartY = lm[8].y;
          this.onPinchChange(true);
        }

        if (currentState === 'GIFTS') {
          const pullDelta = this.pinchStartY - lm[8].y;
          const progress = clamp(pullDelta / 0.13, 0, 1);
          this.onGiftPullProgress(progress);
          this.onStatus(progress > 0.2 ? `Kéo lên mở quà (${Math.round(progress * 100)}%)` : 'Chụm & kéo lên để mở quà');

          if (progress >= 1.0 && now - this.lastGiftOpenTrigger > 1800) {
            this.lastGiftOpenTrigger = now;
            this.onGiftOpen();
            this.pinchStartY = lm[8].y - 0.5; // require re-pinch for next card
          }
        } else {
          this.onStatus('Chụm ngón • Phóng to ảnh');
          if (currentState === 'EXPLODE') {
            this.onState('PHOTO');
          }
        }
        return;
      } else {
        this.resetPinch();
      }

      // 2. THUMBS UP -> PORTRAIT (SNOWFLAKE state slot)
      if (a.thumbUp && a.fourCount === 0) {
        this.onStatus('Ngón cái • Chân dung');
        if (this.confirmGesture('SNOWFLAKE', 5)) {
          this.onState('SNOWFLAKE');
        }
        return;
      }

      // 3. FIST -> TREE
      if (a.fourCount === 0 && !a.thumbUp) {
        this.onStatus('Nắm tay • Cây thông');
        if (this.confirmGesture('TREE', 5)) {
          this.onState('TREE');
        }
        return;
      }

      // 4. PEACE (index + middle genuinely raised, ring + pinky curled) -> Fireworks + Theme
      if (a.index && a.middle && !a.ring && !a.pinky && a.middleLen >= a.indexLen * 0.85) {
        this.onStatus('Chữ V • Pháo hoa & Đổi màu');
        if (this.confirmGesture('PEACE', 4) && now - this.lastPeaceTrigger > 1800) {
          this.lastPeaceTrigger = now;
          this.onPeaceFirework();
        }
        return;
      }

      // 5. POINT (1 index finger up, tolerating loosely curled middle finger) -> Magic Wand Trail
      if (a.index && !a.ring && !a.pinky && (!a.middle || a.indexLen > a.middleLen * 1.15)) {
        this.onStatus('Đũa phép • Bụi ánh sáng');
        this.onWandMove(1 - lm[8].x, lm[8].y);
        return;
      }

      // 6. OPEN PALM -> Pan / rotate spiral in EXPLODE
      if (a.fourCount >= 4) {
        this.candidateGesture = null;
        this.candidateFrames = 0;
        if (currentState === 'EXPLODE') {
          this.onHandPan(1 - lm[9].x);
          this.onStatus('Di chuyển tay • Xoay ảnh');
        } else {
          this.onStatus('Bàn tay mở');
        }
        return;
      }

      this.onStatus('Đang theo dõi tay...');
    }
  }

  window.GestureController = GestureController;
})();
