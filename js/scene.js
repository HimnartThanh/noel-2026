/**
 * NoelScene — Grand 3D Interactive Christmas Particle, Photo Spiral, Gift Cluster & VFX Engine
 * Uses custom GLSL ShaderMaterial for luminous HDR-like particles without blowing out photos.
 */
(function () {
  const VERTEX_SHADER = `
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aPhase;
    attribute float aKind;

    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uBeat;
    uniform float uPortrait;
    uniform float uPortraitDotSize;

    varying vec3 vColor;
    varying float vKind;
    varying float vTwinkle;

    void main() {
      vColor = aColor;
      vKind = aKind;

      float speed = (aKind > 1.5) ? 3.2 : ((aKind > 0.5) ? 7.5 : 4.2);
      float tw = 0.68 + 0.32 * sin(uTime * speed + aPhase);
      float normalTw = tw + uBeat * 0.45;
      float portraitTw = 0.94 + 0.06 * sin(uTime * 2.4 + aPhase);
      vTwinkle = mix(normalTw, portraitTw, uPortrait);

      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      float dist = max(12.0, -mvPosition.z);
      float beatScale = 1.0 + uBeat * ((aKind > 0.5) ? 0.32 : 0.14);
      float effectiveSize = mix(aSize * beatScale, uPortraitDotSize, uPortrait);
      gl_PointSize = clamp(effectiveSize * uPixelRatio * (270.0 / dist), 1.5, 92.0);
      gl_Position = projectionMatrix * mvPosition;
    }
  `;

  const FRAGMENT_SHADER = `
    uniform float uOpacity;
    uniform float uPortrait;

    varying vec3 vColor;
    varying float vKind;
    varying float vTwinkle;

    void main() {
      vec2 uv = gl_PointCoord - vec2(0.5);
      float d = length(uv);
      if (d > 0.5) discard;

      float alpha = 0.0;
      vec3 col = vColor;

      if (vKind < 0.5) {
        // Soft foliage / gold glow
        float core = exp(-d * 9.5);
        float halo = exp(-d * 4.2) * 0.65;
        alpha = (core + halo) * smoothstep(0.5, 0.25, d);
        col = mix(vColor, vec3(1.0, 0.98, 0.92), core * 0.72);
      } else if (vKind < 1.5) {
        // Diamond twinkle sparkle
        float crossX = exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 4.5);
        float crossY = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 4.5);
        float core = exp(-d * 10.0);
        alpha = clamp((core + (crossX + crossY) * 0.75) * smoothstep(0.5, 0.18, d), 0.0, 1.0);
        col = mix(vColor, vec3(1.0), clamp(core + 0.35, 0.0, 1.0));
      } else {
        // Glowing ornament orb
        float sphere = smoothstep(0.46, 0.16, d);
        float spec = exp(-length(uv - vec2(-0.12, -0.12)) * 14.0);
        float halo = exp(-d * 4.8) * 0.45;
        alpha = clamp(sphere * 0.92 + halo, 0.0, 1.0);
        col = mix(vColor, vec3(1.0, 0.97, 0.92), spec * 0.85);
      }

      // Portrait mode: clean soft glowing dot keeping true RGB photo fidelity
      float pAlpha = smoothstep(0.5, 0.12, d) * 0.94;
      vec3 pCol = vColor * vTwinkle;
      vec3 normalCol = col * vTwinkle;

      gl_FragColor = vec4(mix(normalCol, pCol, uPortrait), mix(alpha, pAlpha, uPortrait) * uOpacity);
    }
  `;

  function createRadialSpriteTexture(innerColor, midColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, '#FFFFFF');
    grd.addColorStop(0.22, innerColor);
    grd.addColorStop(0.55, midColor);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
  }

  function createFlareTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.translate(128, 128);
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      const grd = ctx.createLinearGradient(-120, 0, 120, 0);
      grd.addColorStop(0, 'rgba(255,255,255,0)');
      grd.addColorStop(0.42, 'rgba(255,236,179,0.28)');
      grd.addColorStop(0.5, 'rgba(255,255,255,0.95)');
      grd.addColorStop(0.58, 'rgba(255,236,179,0.28)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(-120, -3, 240, 6);
      ctx.restore();
    }
    return new THREE.CanvasTexture(canvas);
  }

  function createTextMesh(text, opts) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 1024, 256);
    ctx.font = opts.font || '700 84px "Playfair Display", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = opts.shadow || 'rgba(242, 207, 126, 0.8)';
    ctx.shadowBlur = 32;
    ctx.fillStyle = opts.color || '#FFE8AD';
    ctx.fillText(text, 512, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    return new THREE.Mesh(new THREE.PlaneGeometry(opts.w || 64, opts.h || 16), mat);
  }

  class NoelScene {
    constructor(container, config) {
      this.container = container;
      this.config = config;
      this.state = 'TREE';
      this.themeIndex = 0;

      this.isMobile =
        window.innerWidth < 768 ||
        (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

      this.counts = this.isMobile
        ? { main: 3200, ribbon: 450, snow: 550, stars: 260 }
        : { main: 6400, ribbon: 900, snow: 1200, stars: 500 };

      this.treeHeight = 94;
      this.treeBaseRadius = 44;

      this.spiralAngle = 0;
      this.spiralVelocity = 0.0028;
      this.targetSpiralOffset = 0;
      this.selectedIndex = 0;
      this.pinnedPhotoIndex = null;

      this.giftPullProgress = 0;
      this.giftBurstTimer = 0;
      this.beatValue = 0;

      // Smooth theme color interpolation
      const t0 = this.config.themes[0];
      this.currColors = {
        primary: new THREE.Color(t0.primary),
        secondary: new THREE.Color(t0.secondary),
        ribbon: new THREE.Color(t0.ribbon),
        star: new THREE.Color(t0.star),
        fog: new THREE.Color(t0.fog)
      };
      this.targetColors = {
        primary: new THREE.Color(t0.primary),
        secondary: new THREE.Color(t0.secondary),
        ribbon: new THREE.Color(t0.ribbon),
        star: new THREE.Color(t0.star),
        fog: new THREE.Color(t0.fog)
      };
      this.colorDirty = true;

      this.raycaster = new THREE.Raycaster();
      this.pointerVec = new THREE.Vector2();
      this._vPos = new THREE.Vector3();
      this._vScale = new THREE.Vector3();
      this.videosUnlocked = false;
      this.activeVideoMesh = null;
      this.hoveredTarget = null;
      this.treeHoldProgress = 0;
      this.portraitBlend = 0;
      this.portraitReady = false;
      this.portraitColors = null;

      this.initRenderer();
      this.initLights();
      this.initStarfield();
      this.initSnow();
      this.initMainParticles();
      this.initRibbonParticles();
      this.initPortraitTargets();
      this.initBaseRing();
      this.initStarTopper();
      this.initTitles();
      this.initPhotos();
      this.initGiftCluster();
      this.initTreeInteractions();
      this.initFireworks();
      this.initWandTrail();

      this.onResize();
      window.addEventListener('resize', () => this.onResize());
    }

    initRenderer() {
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(this.currColors.fog);
      this.scene.fog = new THREE.FogExp2(this.currColors.fog.getHex(), 0.0018);

      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera = new THREE.PerspectiveCamera(56, w / h, 0.5, 1200);
      this.camera.position.set(0, 6, 136);

      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isMobile,
        powerPreference: 'high-performance'
      });
      this.renderer.setSize(w, h);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2));
      this.container.appendChild(this.renderer.domElement);
    }

    initLights() {
      const ambient = new THREE.AmbientLight(0xfff1d6, 0.85);
      this.scene.add(ambient);

      this.giftLight = new THREE.PointLight(0xffd782, 2.2, 120);
      this.giftLight.position.set(0, 18, 34);
      this.scene.add(this.giftLight);

      const rimLight = new THREE.PointLight(0xff4c65, 1.4, 120);
      rimLight.position.set(-22, -8, 22);
      this.scene.add(rimLight);
    }

    onResize() {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const aspect = w / Math.max(1, h);

      this.camera.aspect = aspect;
      // Pull camera back gracefully on portrait mobile so tall tree & spiral never clip
      if (aspect < 0.72) {
        this.baseCamZ = 172;
      } else if (aspect < 1.0) {
        this.baseCamZ = 152;
      } else {
        this.baseCamZ = 136;
      }
      this.camera.position.z = this.baseCamZ;
      this.camera.updateProjectionMatrix();

      this.renderer.setSize(w, h);
      const pr = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2);
      this.renderer.setPixelRatio(pr);

      const updateUniformPR = (mat) => {
        if (mat && mat.uniforms && mat.uniforms.uPixelRatio) {
          mat.uniforms.uPixelRatio.value = pr;
        }
      };
      updateUniformPR(this.mainMat);
      updateUniformPR(this.ribbonMat);
      updateUniformPR(this.ringMat);
      updateUniformPR(this.fwMat);
      updateUniformPR(this.wandMat);
    }

    // ========================================================================
    // DISTANT STARFIELD & AMBIENT 3D SNOW
    // ========================================================================
    initStarfield() {
      const count = this.counts.stars;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const r = 180 + Math.random() * 240;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        pos[i * 3 + 2] = r * Math.cos(phi) - 60;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        size: 1.6,
        color: 0xfff3d8,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.starfield = new THREE.Points(geo, mat);
      this.scene.add(this.starfield);
    }

    initSnow() {
      const count = this.counts.snow;
      const pos = new Float32Array(count * 3);
      this.snowSpeeds = new Float32Array(count);
      this.snowPhases = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 260;
        pos[i * 3 + 1] = (Math.random() - 0.5) * 180;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 180;
        this.snowSpeeds[i] = 0.08 + Math.random() * 0.16;
        this.snowPhases[i] = Math.random() * Math.PI * 2;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const snowTex = createRadialSpriteTexture('rgba(255,255,255,0.9)', 'rgba(200,230,255,0.25)');
      const mat = new THREE.PointsMaterial({
        size: 2.2,
        map: snowTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.snowPoints = new THREE.Points(geo, mat);
      this.scene.add(this.snowPoints);
    }

    // ========================================================================
    // MAIN 7-TIERED TREE + MORPH TARGETS (EXPLODE, PARTED, HEART, SNOWFLAKE)
    // ========================================================================
    initMainParticles() {
      const count = this.counts.main;
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const phases = new Float32Array(count);
      const kinds = new Float32Array(count);
      const roles = new Uint8Array(count); // 0=primary foliage, 1=gold sparkle, 2=ornament

      const tTree = new Float32Array(count * 3);
      const tExplode = new Float32Array(count * 3);
      const tParted = new Float32Array(count * 3);
      const tHeart = new Float32Array(count * 3);
      const tSnowflake = new Float32Array(count * 3);

      const tierCount = 7;

      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const rnd = Math.random();
        let role = 0;
        if (rnd > 0.90) role = 2; // 10% ornaments
        else if (rnd > 0.75) role = 1; // 15% sparkles
        roles[i] = role;

        // --- 1. 7-TIER LAYERED PINE TREE ---
        // Bias slightly toward lower wider boughs for visual fullness
        const normH = 1.0 - Math.pow(Math.random(), 0.72);
        const h = normH * this.treeHeight;
        const y = h - 44;

        const tierIdx = Math.floor(normH * tierCount);
        const tierProgress = (normH * tierCount) % 1.0;
        const tierFlare = 0.66 + 0.36 * (1.0 - tierProgress);
        const theta = Math.random() * Math.PI * 2;
        const branchLobe = 1.0 + 0.14 * Math.cos(theta * 7.0 + tierIdx * 1.15);

        const coneR = Math.pow(1.0 - normH, 0.92) * this.treeBaseRadius;
        const maxR = coneR * tierFlare * branchLobe;
        const shellRatio =
          role === 2
            ? 0.92 + Math.random() * 0.1
            : role === 1
            ? 0.78 + Math.random() * 0.25
            : 0.28 + Math.pow(Math.random(), 0.55) * 0.72;
        const r = maxR * shellRatio;
        // Subtle bough droop at outer edge
        const droop = -shellRatio * 2.2 * (1.0 - normH);

        tTree[i3] = r * Math.cos(theta);
        tTree[i3 + 1] = y + droop;
        tTree[i3 + 2] = r * Math.sin(theta);

        // --- 2. EXPLODE (SPACIOUS NEBULA AROUND PHOTO SPIRAL) ---
        const u = Math.random();
        const v = Math.random();
        const phi = Math.acos(2 * v - 1);
        const lam = 2 * Math.PI * u;
        const rad = 60 + Math.random() * 56;
        tExplode[i3] = rad * Math.sin(phi) * Math.cos(lam);
        tExplode[i3 + 1] = rad * Math.sin(phi) * Math.sin(lam) * 0.78;
        tExplode[i3 + 2] = rad * Math.cos(phi);

        // --- 3. PARTED (SWEPT WIDE LEFT & RIGHT CURTAINS FOR GIFTS) ---
        const side = i % 2 === 0 ? -1 : 1;
        const spreadX = 48 + Math.pow(Math.random(), 0.75) * 62;
        const spreadY = (Math.random() - 0.5) * 104;
        const curveZ = -18 + Math.cos((spreadY / 52) * Math.PI * 0.5) * 28 + (Math.random() - 0.5) * 24;
        tParted[i3] = side * (spreadX + Math.abs(spreadY) * 0.14);
        tParted[i3 + 1] = spreadY;
        tParted[i3 + 2] = curveZ;

        // --- 4. VOLUMETRIC 3D HEART ---
        const tH = Math.random() * Math.PI * 2;
        let hx = 16 * Math.pow(Math.sin(tH), 3);
        let hy =
          13 * Math.cos(tH) -
          5 * Math.cos(2 * tH) -
          2 * Math.cos(3 * tH) -
          Math.cos(4 * tH);
        const fill = Math.pow(Math.random(), 0.34);
        hx *= fill;
        hy *= fill;
        const hz = (Math.random() - 0.5) * 14 * (1.0 - fill * 0.45);
        tHeart[i3] = hx * 2.65 + (Math.random() - 0.5) * 1.4;
        tHeart[i3 + 1] = hy * 2.65 + 4 + (Math.random() - 0.5) * 1.4;
        tHeart[i3 + 2] = hz;

        // --- 5. 6-FOLD SYMMETRICAL 3D SNOWFLAKE CRYSTAL ---
        const arm = i % 6;
        const armAngle = (arm * Math.PI) / 3;
        const segType = Math.random();
        let sx = 0;
        let sy = 0;
        let sz = (Math.random() - 0.5) * 3.2;

        if (segType < 0.46) {
          // Main crystal arm
          const dist = Math.random() * 44;
          const jitter = (Math.random() - 0.5) * 1.6;
          sx = Math.cos(armAngle) * dist - Math.sin(armAngle) * jitter;
          sy = Math.sin(armAngle) * dist + Math.cos(armAngle) * jitter;
        } else if (segType < 0.78) {
          // Two pairs of angled herringbone branches per arm
          const tierBranch = Math.random() < 0.5 ? 18 : 30;
          const bLen = (tierBranch === 18 ? 14 : 11) * Math.random();
          const bSide = Math.random() < 0.5 ? 1 : -1;
          const bAngle = armAngle + bSide * (Math.PI / 3);
          const ox = Math.cos(armAngle) * tierBranch;
          const oy = Math.sin(armAngle) * tierBranch;
          sx = ox + Math.cos(bAngle) * bLen;
          sy = oy + Math.sin(bAngle) * bLen;
        } else if (segType < 0.90) {
          // Inner hexagonal ring
          const nextAngle = ((arm + 1) * Math.PI) / 3;
          const frac = Math.random();
          const ringR = 11.5;
          sx = (Math.cos(armAngle) * (1 - frac) + Math.cos(nextAngle) * frac) * ringR;
          sy = (Math.sin(armAngle) * (1 - frac) + Math.sin(nextAngle) * frac) * ringR;
        } else {
          // Delicate crystalline halo
          const hr = 14 + Math.random() * 34;
          const ha = Math.random() * Math.PI * 2;
          sx = Math.cos(ha) * hr;
          sy = Math.sin(ha) * hr;
          sz = (Math.random() - 0.5) * 10;
        }
        tSnowflake[i3] = sx;
        tSnowflake[i3 + 1] = sy + 2;
        tSnowflake[i3 + 2] = sz;

        // Initial position = tree
        positions[i3] = tTree[i3];
        positions[i3 + 1] = tTree[i3 + 1];
        positions[i3 + 2] = tTree[i3 + 2];

        sizes[i] = role === 2 ? 4.4 + Math.random() * 1.8 : role === 1 ? 3.2 + Math.random() * 1.6 : 2.1 + Math.random() * 1.4;
        phases[i] = Math.random() * Math.PI * 2;
        kinds[i] = role;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
      geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

      this.mainTargets = {
        tree: tTree,
        explode: tExplode,
        parted: tParted,
        heart: tHeart,
        snowflake: tSnowflake
      };
      this.mainRoles = roles;

      this.mainMat = new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2) },
          uBeat: { value: 0 },
          uOpacity: { value: 1.0 },
          uPortrait: { value: 0.0 },
          uPortraitDotSize: { value: this.isMobile ? 5.6 : 4.2 }
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });

      this.mainPoints = new THREE.Points(geo, this.mainMat);
      this.scene.add(this.mainPoints);
      this.applyColorsToMain();
    }

    // ========================================================================
    // LUMINOUS SPIRAL GARLAND RIBBON
    // ========================================================================
    initRibbonParticles() {
      const count = this.counts.ribbon;
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const phases = new Float32Array(count);
      const kinds = new Float32Array(count);

      const tTree = new Float32Array(count * 3);
      const tExplode = new Float32Array(count * 3);
      const tParted = new Float32Array(count * 3);
      const tHeart = new Float32Array(count * 3);
      const tSnowflake = new Float32Array(count * 3);

      const turns = 5.5;
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const frac = i / count;
        const h = frac * (this.treeHeight - 4);
        const y = h - 42;
        const angle = frac * Math.PI * 2 * turns;
        const baseR = Math.pow(1.0 - frac, 0.9) * (this.treeBaseRadius + 2.5);
        const jitter = (Math.random() - 0.5) * 1.4;

        tTree[i3] = (baseR + jitter) * Math.cos(angle);
        tTree[i3 + 1] = y + (Math.random() - 0.5) * 1.2;
        tTree[i3 + 2] = (baseR + jitter) * Math.sin(angle);

        // Orbiting dust in EXPLODE
        const ea = frac * Math.PI * 2 * 3;
        const er = 48 + Math.sin(frac * Math.PI * 4) * 10;
        tExplode[i3] = Math.cos(ea) * er;
        tExplode[i3 + 1] = (frac - 0.5) * 58;
        tExplode[i3 + 2] = Math.sin(ea) * er;

        // Parted curtains in GIFTS
        const side = i % 2 === 0 ? -1 : 1;
        tParted[i3] = side * (56 + Math.random() * 44);
        tParted[i3 + 1] = (frac - 0.5) * 90;
        tParted[i3 + 2] = -10 + Math.random() * 24;

        // Heart outline ribbon
        const tH = frac * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(tH), 3) * 2.75;
        const hy = (13 * Math.cos(tH) - 5 * Math.cos(2 * tH) - 2 * Math.cos(3 * tH) - Math.cos(4 * tH)) * 2.75 + 4;
        tHeart[i3] = hx;
        tHeart[i3 + 1] = hy;
        tHeart[i3 + 2] = (Math.random() - 0.5) * 4;

        // Snowflake outer hexagon
        const hexSide = Math.floor(frac * 6);
        const hexFrac = (frac * 6) % 1;
        const a1 = (hexSide * Math.PI) / 3;
        const a2 = ((hexSide + 1) * Math.PI) / 3;
        const hexR = 45;
        tSnowflake[i3] = (Math.cos(a1) * (1 - hexFrac) + Math.cos(a2) * hexFrac) * hexR;
        tSnowflake[i3 + 1] = (Math.sin(a1) * (1 - hexFrac) + Math.sin(a2) * hexFrac) * hexR + 2;
        tSnowflake[i3 + 2] = (Math.random() - 0.5) * 2;

        positions[i3] = tTree[i3];
        positions[i3 + 1] = tTree[i3 + 1];
        positions[i3 + 2] = tTree[i3 + 2];

        sizes[i] = 2.8 + Math.random() * 1.6;
        phases[i] = frac * Math.PI * 16;
        kinds[i] = i % 4 === 0 ? 1.0 : 0.0;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
      geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

      this.ribbonTargets = {
        tree: tTree,
        explode: tExplode,
        parted: tParted,
        heart: tHeart,
        snowflake: tSnowflake
      };

      this.ribbonMat = new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2) },
          uBeat: { value: 0 },
          uOpacity: { value: 0.95 },
          uPortrait: { value: 0.0 },
          uPortraitDotSize: { value: 2.8 }
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });

      this.ribbonPoints = new THREE.Points(geo, this.ribbonMat);
      this.scene.add(this.ribbonPoints);
      this.applyColorsToRibbon();
    }

    // ========================================================================
    // FULL-COLOR RGB PORTRAIT PARTICLE SAMPLER
    // ========================================================================
    initPortraitTargets() {
      const portraitSrc = this.config.portraitImage;
      if (!portraitSrc) return;

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const count = this.counts.main;
          const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
          const pH = 74;
          const pW = pH * aspect;

          // Structured grid matching portrait aspect ratio for crisp, warm recognition
          const cols = Math.round(Math.sqrt(count * aspect));
          const rows = Math.max(1, Math.floor(count / cols));

          const canvas = document.createElement('canvas');
          canvas.width = cols;
          canvas.height = rows;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, cols, rows);
          const data = ctx.getImageData(0, 0, cols, rows).data;

          const pTargets = new Float32Array(count * 3);
          const pColors = new Float32Array(count * 3);

          let idx = 0;
          for (let r = 0; r < rows && idx < count; r++) {
            for (let c = 0; c < cols && idx < count; c++) {
              const pIdx = (r * cols + c) * 4;
              const cr = data[pIdx] / 255;
              const cg = data[pIdx + 1] / 255;
              const cb = data[pIdx + 2] / 255;
              const lum = 0.299 * cr + 0.587 * cg + 0.114 * cb;

              const u = (c + 0.5) / cols - 0.5;
              const v = 0.5 - (r + 0.5) / rows;
              const jx = (Math.random() - 0.5) * (pW / cols) * 0.2;
              const jy = (Math.random() - 0.5) * (pH / rows) * 0.2;

              const i3 = idx * 3;
              pTargets[i3] = u * pW + jx;
              pTargets[i3 + 1] = v * pH + 3 + jy;
              pTargets[i3 + 2] = (lum - 0.45) * 5.8;

              pColors[i3] = cr;
              pColors[i3 + 1] = cg;
              pColors[i3 + 2] = cb;
              idx++;
            }
          }

          // Scatter remaining particles gently around the golden border
          for (; idx < count; idx++) {
            const i3 = idx * 3;
            const side = idx % 4;
            const frac = Math.random() - 0.5;
            if (side === 0) {
              pTargets[i3] = frac * (pW + 4);
              pTargets[i3 + 1] = pH * 0.5 + 3 + Math.random() * 2.2;
            } else if (side === 1) {
              pTargets[i3] = frac * (pW + 4);
              pTargets[i3 + 1] = -pH * 0.5 + 3 - Math.random() * 2.2;
            } else if (side === 2) {
              pTargets[i3] = -pW * 0.5 - Math.random() * 2.2;
              pTargets[i3 + 1] = frac * (pH + 4) + 3;
            } else {
              pTargets[i3] = pW * 0.5 + Math.random() * 2.2;
              pTargets[i3 + 1] = frac * (pH + 4) + 3;
            }
            pTargets[i3 + 2] = (Math.random() - 0.5) * 3;
            pColors[i3] = 0.98;
            pColors[i3 + 1] = 0.88;
            pColors[i3 + 2] = 0.65;
          }

          this.mainTargets.snowflake = pTargets;
          this.portraitColors = pColors;

          // Update ribbonPoints snowflake target into a glowing rectangular frame
          const rCount = this.counts.ribbon;
          const rTargets = new Float32Array(rCount * 3);
          const halfW = pW * 0.5 + 2.0;
          const halfH = pH * 0.5 + 2.0;
          const perim = 4 * (halfW + halfH);
          for (let i = 0; i < rCount; i++) {
            const d = (i / rCount) * perim;
            let fx = 0;
            let fy = 0;
            if (d < 2 * halfW) {
              fx = -halfW + d;
              fy = halfH;
            } else if (d < 2 * halfW + 2 * halfH) {
              fx = halfW;
              fy = halfH - (d - 2 * halfW);
            } else if (d < 4 * halfW + 2 * halfH) {
              fx = halfW - (d - (2 * halfW + 2 * halfH));
              fy = -halfH;
            } else {
              fx = -halfW;
              fy = -halfH + (d - (4 * halfW + 2 * halfH));
            }
            const i3 = i * 3;
            rTargets[i3] = fx + (Math.random() - 0.5) * 0.6;
            rTargets[i3 + 1] = fy + 3 + (Math.random() - 0.5) * 0.6;
            rTargets[i3 + 2] = 1.0 + (Math.random() - 0.5) * 1.4;
          }
          this.ribbonTargets.snowflake = rTargets;
          this.portraitReady = true;
        } catch (err) {
          console.warn('Portrait sampling failed:', err);
        }
      };
      img.src = portraitSrc;
    }

    // ========================================================================
    // BASE AURA RING & 3D STAR TOPPER
    // ========================================================================
    initBaseRing() {
      const count = this.isMobile ? 200 : 380;
      const pos = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const phases = new Float32Array(count);
      const kinds = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const r = 34 + Math.random() * 18;
        pos[i * 3] = Math.cos(a) * r;
        pos[i * 3 + 1] = -45.5 + (Math.random() - 0.5) * 1.2;
        pos[i * 3 + 2] = Math.sin(a) * r;
        colors[i * 3] = this.currColors.ribbon.r;
        colors[i * 3 + 1] = this.currColors.ribbon.g;
        colors[i * 3 + 2] = this.currColors.ribbon.b;
        sizes[i] = 2.0 + Math.random() * 1.8;
        phases[i] = a * 4;
        kinds[i] = 0;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
      geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

      this.ringMat = new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2) },
          uBeat: { value: 0 },
          uOpacity: { value: 0.7 },
          uPortrait: { value: 0.0 },
          uPortraitDotSize: { value: 2.8 }
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });

      this.baseRing = new THREE.Points(geo, this.ringMat);
      this.scene.add(this.baseRing);
    }

    initStarTopper() {
      this.starGroup = new THREE.Group();
      this.starGroup.position.set(0, 53.5, 0);

      // 5-point beveled 3D star
      const shape = new THREE.Shape();
      const outerR = 5.4;
      const innerR = 2.25;
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? outerR : innerR;
        const angle = (i * Math.PI) / 5 + Math.PI / 2;
        const x = Math.cos(angle) * rad;
        const y = Math.sin(angle) * rad;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();

      const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 1.4,
        bevelEnabled: true,
        bevelThickness: 0.7,
        bevelSize: 0.5,
        bevelSegments: 2
      });
      extrudeGeo.center();

      this.starCoreMat = new THREE.MeshBasicMaterial({
        color: this.currColors.star
      });
      const starMesh = new THREE.Mesh(extrudeGeo, this.starCoreMat);
      this.starGroup.add(starMesh);

      // Volumetric radial halo sprite
      const haloTex = createRadialSpriteTexture('rgba(255,244,196,0.9)', 'rgba(255,204,77,0.3)');
      this.starHaloMat = new THREE.SpriteMaterial({
        map: haloTex,
        color: this.currColors.star,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const halo = new THREE.Sprite(this.starHaloMat);
      halo.scale.set(28, 28, 1);
      this.starGroup.add(halo);

      // Rotating 4-ray lens flare
      const flareTex = createFlareTexture();
      this.starFlareMat = new THREE.SpriteMaterial({
        map: flareTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.starFlare = new THREE.Sprite(this.starFlareMat);
      this.starFlare.scale.set(34, 34, 1);
      this.starGroup.add(this.starFlare);

      this.scene.add(this.starGroup);
    }

    initTitles() {
      this.titleMesh = createTextMesh(this.config.title || 'MERRY CHRISTMAS', {
        font: '700 76px "Playfair Display", Georgia, serif',
        color: '#FFE8AD',
        shadow: 'rgba(242, 207, 126, 0.85)',
        w: 66,
        h: 16.5
      });
      this.titleMesh.position.set(0, 64, 0);
      this.scene.add(this.titleMesh);

      this.loveMesh = createTextMesh(this.config.heartText || 'I LOVE YOU', {
        font: '700 88px "Playfair Display", Georgia, serif',
        color: '#FFB6D0',
        shadow: 'rgba(255, 105, 160, 0.95)',
        w: 64,
        h: 16
      });
      this.loveMesh.position.set(0, 2, 22);
      this.loveMesh.visible = false;
      this.scene.add(this.loveMesh);
    }

    // ========================================================================
    // DYNAMIC 17 PHOTOS & SHORT VIDEOS (POSTER-FIRST LAZY VIDEO + GOLD BORDER)
    // ========================================================================
    createVideoBadgeTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(10, 11, 18, 0.78)';
      ctx.beginPath();
      ctx.arc(64, 64, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(242, 207, 126, 0.9)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#ffe8ad';
      ctx.beginPath();
      ctx.moveTo(50, 40);
      ctx.lineTo(90, 64);
      ctx.lineTo(50, 88);
      ctx.closePath();
      ctx.fill();
      const tex = new THREE.CanvasTexture(canvas);
      tex.minFilter = THREE.LinearFilter;
      return tex;
    }

    initPhotos() {
      this.photoMeshes = [];
      this.videoElements = [];
      const loader = new THREE.TextureLoader();
      const photos = this.config.photos || [];
      const maxSide = 10.5;
      const borderMargin = 0.40;
      const videoBadgeTex = this.createVideoBadgeTexture();

      const goldBorderMat = new THREE.MeshBasicMaterial({
        color: 0xe8c468,
        side: THREE.DoubleSide
      });

      const resizeCardToAspect = (group, photoPlane, borderPlane, wNatural, hNatural) => {
        if (!wNatural || !hNatural) return;
        const aspect = wNatural / hNatural;
        let w = maxSide;
        let h = maxSide;
        if (aspect >= 1) {
          h = maxSide / aspect;
        } else {
          w = maxSide * aspect;
        }
        photoPlane.geometry.dispose();
        photoPlane.geometry = new THREE.PlaneGeometry(w, h);
        borderPlane.geometry.dispose();
        borderPlane.geometry = new THREE.PlaneGeometry(w + borderMargin * 2, h + borderMargin * 2);
        group.userData.aspect = aspect;
        if (group.userData.badgeMesh) {
          group.userData.badgeMesh.position.set(w * 0.5 - 1.15, -h * 0.5 + 1.15, 0.08);
        }
      };

      photos.forEach((src, index) => {
        const group = new THREE.Group();
        const photoGeo = new THREE.PlaneGeometry(maxSide, maxSide);
        const borderGeo = new THREE.PlaneGeometry(maxSide + borderMargin * 2, maxSide + borderMargin * 2);

        const photoMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          side: THREE.DoubleSide
        });

        const photoPlane = new THREE.Mesh(photoGeo, photoMat);
        photoPlane.userData = { photoIndex: index };

        const borderPlane = new THREE.Mesh(borderGeo, goldBorderMat);
        borderPlane.position.z = -0.09;

        group.add(borderPlane);
        group.add(photoPlane);
        group.visible = false;
        group.scale.set(0, 0, 0);
        group.userData = {
          index,
          photoPlane,
          borderPlane,
          badgeMesh: null,
          aspect: 1,
          isVideo: false,
          video: null,
          videoSrc: null,
          videoLoaded: false,
          videoTex: null,
          posterTex: null
        };

        if (/\.(mp4|webm|mov)$/i.test(src)) {
          const posterSrc = src.replace(/\.[^.]+$/, '.poster.webp');
          const badgeMat = new THREE.MeshBasicMaterial({
            map: videoBadgeTex,
            transparent: true,
            depthWrite: false
          });
          const badgeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), badgeMat);
          badgeMesh.position.set(maxSide * 0.5 - 1.15, -maxSide * 0.5 + 1.15, 0.08);
          group.add(badgeMesh);

          const video = document.createElement('video');
          video.loop = true;
          video.muted = true;
          video.playsInline = true;
          video.setAttribute('playsinline', '');
          video.setAttribute('muted', '');
          video.preload = 'none';
          video.crossOrigin = 'anonymous';

          group.userData.isVideo = true;
          group.userData.video = video;
          group.userData.videoSrc = src;
          group.userData.badgeMesh = badgeMesh;
          this.videoElements.push(video);

          loader.load(
            posterSrc,
            (tex) => {
              tex.minFilter = THREE.LinearFilter;
              tex.magFilter = THREE.LinearFilter;
              group.userData.posterTex = tex;
              if (!group.userData.videoTex || video.paused) {
                photoMat.map = tex;
                photoMat.needsUpdate = true;
              }
              if (tex.image) {
                resizeCardToAspect(group, photoPlane, borderPlane, tex.image.width, tex.image.height);
              }
            },
            undefined,
            () => {
              // Fallback: if poster missing, aspect updates when video metadata loads
            }
          );

          video.addEventListener('loadedmetadata', () => {
            resizeCardToAspect(group, photoPlane, borderPlane, video.videoWidth, video.videoHeight);
          });
        } else {
          loader.load(
            src,
            (tex) => {
              tex.minFilter = THREE.LinearFilter;
              tex.magFilter = THREE.LinearFilter;
              photoMat.map = tex;
              photoMat.needsUpdate = true;
              if (tex.image) {
                resizeCardToAspect(group, photoPlane, borderPlane, tex.image.width, tex.image.height);
              }
            },
            undefined,
            (err) => {
              console.warn('Failed to load photo:', src, err);
            }
          );
        }

        this.scene.add(group);
        this.photoMeshes.push(group);
      });
    }

    unlockVideos() {
      this.videosUnlocked = true;
      this.syncVideoPlayback();
    }

    activateVideoForMesh(targetMesh) {
      this.activeVideoMesh = targetMesh && targetMesh.userData && targetMesh.userData.isVideo ? targetMesh : null;

      for (const m of this.photoMeshes) {
        const ud = m.userData;
        if (!ud || !ud.isVideo || !ud.video) continue;

        if (m === this.activeVideoMesh) {
          const v = ud.video;
          if (!ud.videoLoaded && ud.videoSrc) {
            ud.videoLoaded = true;
            v.src = ud.videoSrc;
            v.load();
            const vt = new THREE.VideoTexture(v);
            vt.minFilter = THREE.LinearFilter;
            vt.magFilter = THREE.LinearFilter;
            ud.videoTex = vt;

            const showVideoFrame = () => {
              if (this.activeVideoMesh === m && ud.videoTex) {
                ud.photoPlane.material.map = ud.videoTex;
                ud.photoPlane.material.needsUpdate = true;
                if (ud.badgeMesh) ud.badgeMesh.visible = false;
              }
            };
            v.addEventListener('playing', showVideoFrame);
            v.addEventListener('loadeddata', showVideoFrame);
          }

          if (v.readyState >= 2 && ud.videoTex) {
            ud.photoPlane.material.map = ud.videoTex;
            ud.photoPlane.material.needsUpdate = true;
            if (ud.badgeMesh) ud.badgeMesh.visible = false;
          }
          v.play().catch(() => {});
        } else {
          if (!ud.video.paused) ud.video.pause();
          if (ud.posterTex && ud.photoPlane.material.map !== ud.posterTex) {
            ud.photoPlane.material.map = ud.posterTex;
            ud.photoPlane.material.needsUpdate = true;
          }
          if (ud.badgeMesh) ud.badgeMesh.visible = true;
        }
      }
    }

    syncVideoPlayback() {
      if (!this.photoMeshes || this.photoMeshes.length === 0) return;
      if (this.state === 'PHOTO') {
        const focusIdx = this.pinnedPhotoIndex !== null ? this.pinnedPhotoIndex : this.selectedIndex;
        this.activateVideoForMesh(this.photoMeshes[focusIdx] || null);
      } else if (this.state === 'EXPLODE') {
        const focusIdx = this.selectedIndex;
        this.activateVideoForMesh(this.photoMeshes[focusIdx] || null);
      } else {
        this.activateVideoForMesh(null);
      }
    }

    // ========================================================================
    // CENTER 3D GIFT CLUSTER & FLOATING ENVELOPES (HIDDEN IN TREE MODE!)
    // ========================================================================
    createGiftBoxMesh(w, h, d, boxHex, ribbonHex, separateLid) {
      const group = new THREE.Group();

      const bodyMat = new THREE.MeshStandardMaterial({
        color: boxHex,
        roughness: 0.35,
        metalness: 0.15,
        emissive: boxHex,
        emissiveIntensity: 0.16
      });
      const ribMat = new THREE.MeshStandardMaterial({
        color: ribbonHex,
        roughness: 0.25,
        metalness: 0.65,
        emissive: ribbonHex,
        emissiveIntensity: 0.22
      });

      const bodyH = separateLid ? h * 0.76 : h;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), bodyMat);
      body.position.y = bodyH / 2;
      group.add(body);

      // Vertical ribbons on body
      const rib1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, bodyH + 0.08, d + 0.12), ribMat);
      rib1.position.y = bodyH / 2;
      group.add(rib1);

      const rib2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, bodyH + 0.08, d * 0.16), ribMat);
      rib2.position.y = bodyH / 2;
      group.add(rib2);

      // Lid group
      const lidGroup = new THREE.Group();
      const lidH = h * 0.28;
      lidGroup.position.y = bodyH;

      const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.07, lidH, d * 1.07), bodyMat);
      lid.position.y = lidH / 2;
      lidGroup.add(lid);

      const lidRib1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.17, lidH + 0.1, d * 1.1), ribMat);
      lidRib1.position.y = lidH / 2;
      lidGroup.add(lidRib1);

      const lidRib2 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.1, lidH + 0.1, d * 0.17), ribMat);
      lidRib2.position.y = lidH / 2;
      lidGroup.add(lidRib2);

      // 3D Ribbon Bow Loops
      const torusGeo = new THREE.TorusGeometry(w * 0.19, w * 0.05, 10, 22);
      const bowL = new THREE.Mesh(torusGeo, ribMat);
      bowL.position.set(-w * 0.16, lidH + w * 0.14, 0);
      bowL.rotation.z = 0.55;
      lidGroup.add(bowL);

      const bowR = new THREE.Mesh(torusGeo, ribMat);
      bowR.position.set(w * 0.16, lidH + w * 0.14, 0);
      bowR.rotation.z = -0.55;
      lidGroup.add(bowR);

      group.add(lidGroup);
      group.userData.lidGroup = lidGroup;
      group.userData.baseLidY = bodyH;
      return group;
    }

    createEnvelopeMesh() {
      const envGroup = new THREE.Group();
      const cardMat = new THREE.MeshStandardMaterial({
        color: 0xfdf0d5,
        roughness: 0.32,
        metalness: 0.2,
        emissive: 0xf2cf7e,
        emissiveIntensity: 0.22
      });
      const goldTrimMat = new THREE.MeshStandardMaterial({
        color: 0xdba948,
        roughness: 0.25,
        metalness: 0.72,
        emissive: 0xf2cf7e,
        emissiveIntensity: 0.28
      });
      const sealMat = new THREE.MeshBasicMaterial({ color: 0xb81d2c });

      const body = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.8, 0.35), cardMat);
      envGroup.add(body);

      // Gold V-flap crease lines on upper half so it reads clearly as a greeting envelope
      const flapGeo = new THREE.BoxGeometry(3.2, 0.14, 0.38);
      const flapLeft = new THREE.Mesh(flapGeo, goldTrimMat);
      flapLeft.position.set(-1.32, 0.86, 0.04);
      flapLeft.rotation.z = -0.52;
      envGroup.add(flapLeft);

      const flapRight = new THREE.Mesh(flapGeo, goldTrimMat);
      flapRight.position.set(1.32, 0.86, 0.04);
      flapRight.rotation.z = 0.52;
      envGroup.add(flapRight);

      const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.42, 16), sealMat);
      seal.rotation.x = Math.PI / 2;
      seal.position.set(0, 0.08, 0.08);
      envGroup.add(seal);

      return envGroup;
    }

    initGiftCluster() {
      this.giftClusterGroup = new THREE.Group();
      this.giftClusterGroup.position.set(0, -10, 14);
      this.giftClusterGroup.visible = false;
      this.giftClusterGroup.scale.set(0, 0, 0);

      // Hero center gift box (crimson velvet + gold ribbon)
      this.heroGift = this.createGiftBoxMesh(14, 13, 14, 0xb81d2c, 0xf2cf7e, true);
      this.heroGift.position.set(0, 0, 2);
      this.heroGift.userData.isHeroGift = true;
      this.giftClusterGroup.add(this.heroGift);

      // Soft aura behind hero gift
      const glowTex = createRadialSpriteTexture('rgba(255,232,173,0.9)', 'rgba(242,207,126,0.22)');
      this.heroGlowMat = new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.heroGlow = new THREE.Sprite(this.heroGlowMat);
      this.heroGlow.position.set(0, 8, -2);
      this.heroGlow.scale.set(36, 36, 1);
      this.giftClusterGroup.add(this.heroGlow);

      // 4 surrounding festive boxes
      const sideSpecs = [
        { pos: [-14, -1, -3], rotY: 0.35, size: [9.5, 8.5, 9.5], box: 0x1b7a4b, rib: 0xffdf80 },
        { pos: [14.5, -1, -2], rotY: -0.42, size: [10, 8, 10], box: 0xd4a243, rib: 0xfff5db },
        { pos: [-9.5, -1.5, 9.5], rotY: 0.65, size: [7.5, 6.5, 7.5], box: 0x1d3b68, rib: 0x9be7ff },
        { pos: [9.5, -1.5, 10], rotY: -0.5, size: [7.8, 7, 7.8], box: 0xc2497a, rib: 0xffe4ef }
      ];
      sideSpecs.forEach((s) => {
        const box = this.createGiftBoxMesh(s.size[0], s.size[1], s.size[2], s.box, s.rib, false);
        box.position.set(s.pos[0], s.pos[1], s.pos[2]);
        box.rotation.y = s.rotY;
        this.giftClusterGroup.add(box);
      });

      // 3 floating golden envelopes bobbing around
      this.envelopes = [];
      const envPositions = [
        [-13, 15, 4],
        [13.5, 16, 3],
        [0, 21.5, -3]
      ];
      envPositions.forEach((p, idx) => {
        const env = this.createEnvelopeMesh();
        env.position.set(p[0], p[1], p[2]);
        env.userData = { baseY: p[1], phase: idx * 2.1 };
        this.giftClusterGroup.add(env);
        this.envelopes.push(env);
      });

      this.scene.add(this.giftClusterGroup);
    }

    // ========================================================================
    // DIRECT-MANIPULATION 3D HIT TARGETS & GLOWING MINI GIFTS UNDER TREE
    // ========================================================================
    initTreeInteractions() {
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });

      this.starHitMesh = new THREE.Mesh(new THREE.SphereGeometry(12, 12, 12), hitMat);
      this.starHitMesh.position.set(0, 53.5, 0);
      this.scene.add(this.starHitMesh);

      this.treeHitMesh = new THREE.Mesh(new THREE.ConeGeometry(43, 82, 16), hitMat);
      this.treeHitMesh.position.set(0, 6, 0);
      this.scene.add(this.treeHitMesh);

      this.centerHitMesh = new THREE.Mesh(new THREE.SphereGeometry(34, 12, 12), hitMat);
      this.centerHitMesh.position.set(0, 2, 0);
      this.scene.add(this.centerHitMesh);

      this.baseGiftsHitMesh = new THREE.Mesh(new THREE.BoxGeometry(40, 20, 32), hitMat);
      this.baseGiftsHitMesh.position.set(0, -40, 22);
      this.scene.add(this.baseGiftsHitMesh);

      // Visible glowing mini gifts inviting tap at the front base of the tree
      this.treeBaseGifts = new THREE.Group();

      const gCenter = this.createGiftBoxMesh(8.5, 7.5, 8.5, 0xb81d2c, 0xf2cf7e, false);
      gCenter.position.set(0, -45.5, 24);
      gCenter.rotation.y = 0.25;
      this.treeBaseGifts.add(gCenter);

      const gLeft = this.createGiftBoxMesh(6.5, 6.2, 6.5, 0x1e6b43, 0xf2cf7e, false);
      gLeft.position.set(-10.5, -45.5, 20);
      gLeft.rotation.y = -0.35;
      this.treeBaseGifts.add(gLeft);

      const gRight = this.createGiftBoxMesh(6.8, 5.8, 6.8, 0xf5ecd8, 0xb81d2c, false);
      gRight.position.set(10.2, -45.5, 19.5);
      gRight.rotation.y = 0.45;
      this.treeBaseGifts.add(gRight);

      const glowTex = createRadialSpriteTexture('rgba(255,232,173,0.85)', 'rgba(242,207,126,0.18)');
      this.baseGiftsGlowMat = new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.baseGiftsGlow = new THREE.Sprite(this.baseGiftsGlowMat);
      this.baseGiftsGlow.position.set(0, -41.5, 22);
      this.baseGiftsGlow.scale.set(28, 20, 1);
      this.treeBaseGifts.add(this.baseGiftsGlow);

      this.scene.add(this.treeBaseGifts);
    }

    setHoveredTarget(targetType) {
      this.hoveredTarget = targetType || null;
    }

    setTreeHoldProgress(progress) {
      this.treeHoldProgress = Math.max(0, Math.min(1, progress));
    }

    nudgeTree(deltaRadians) {
      if (this.mainPoints) {
        this.mainPoints.rotation.y += deltaRadians;
        if (this.ribbonPoints) this.ribbonPoints.rotation.y = this.mainPoints.rotation.y;
      }
    }

    // ========================================================================
    // FIREWORKS & GIFT SPARKLE BURST SYSTEM
    // ========================================================================
    initFireworks() {
      this.fwPoolSize = this.isMobile ? 720 : 1450;
      const pos = new Float32Array(this.fwPoolSize * 3);
      const col = new Float32Array(this.fwPoolSize * 3);
      const sizes = new Float32Array(this.fwPoolSize);
      const phases = new Float32Array(this.fwPoolSize);
      const kinds = new Float32Array(this.fwPoolSize);

      this.fwVel = new Float32Array(this.fwPoolSize * 3);
      this.fwLife = new Float32Array(this.fwPoolSize);
      this.fwMaxLife = new Float32Array(this.fwPoolSize);
      this.fwBaseSize = new Float32Array(this.fwPoolSize);
      this.fwDrag = new Float32Array(this.fwPoolSize);
      this.fwGravity = new Float32Array(this.fwPoolSize);
      this.fwCursor = 0;
      this.fwRockets = [];
      this._fwHeadColor = new THREE.Color('#FFFDF5');
      this._fwTrailColors = [new THREE.Color('#FFE29A'), new THREE.Color('#FFAA4C')];

      for (let i = 0; i < this.fwPoolSize; i++) {
        pos[i * 3 + 1] = -9999;
        sizes[i] = 0;
        phases[i] = Math.random() * Math.PI * 2;
        kinds[i] = 1.0;
        this.fwBaseSize[i] = 4.6;
        this.fwDrag[i] = 0.972;
        this.fwGravity[i] = 0.014;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
      geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

      this.fwMat = new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2) },
          uBeat: { value: 0 },
          uOpacity: { value: 1.0 },
          uPortrait: { value: 0.0 },
          uPortraitDotSize: { value: 4.0 }
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });

      this.fwPoints = new THREE.Points(geo, this.fwMat);
      this.fwPoints.frustumCulled = false;
      this.scene.add(this.fwPoints);
    }

    emitFwParticle(x, y, z, vx, vy, vz, color, size, life, drag, gravity) {
      const pos = this.fwPoints.geometry.attributes.position.array;
      const col = this.fwPoints.geometry.attributes.aColor.array;
      const sizes = this.fwPoints.geometry.attributes.aSize.array;

      const idx = this.fwCursor;
      this.fwCursor = (this.fwCursor + 1) % this.fwPoolSize;
      const i3 = idx * 3;

      pos[i3] = x;
      pos[i3 + 1] = y;
      pos[i3 + 2] = z;

      this.fwVel[i3] = vx;
      this.fwVel[i3 + 1] = vy;
      this.fwVel[i3 + 2] = vz;

      col[i3] = color.r;
      col[i3 + 1] = color.g;
      col[i3 + 2] = color.b;

      sizes[idx] = size;
      this.fwBaseSize[idx] = size;
      this.fwMaxLife[idx] = life;
      this.fwLife[idx] = life;
      this.fwDrag[idx] = drag;
      this.fwGravity[idx] = gravity;
    }

    spawnBurst(origin, count, colorList, speedRange, upwardBias) {
      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        // 75% concentrated near outer chrysanthemum shell, 25% inner sparkle core
        const shellBias = Math.random() < 0.75 ? 0.72 + Math.random() * 0.28 : Math.random() * 0.65;
        const sp = speedRange[0] + shellBias * (speedRange[1] - speedRange[0]);

        const vx = Math.sin(phi) * Math.cos(theta) * sp;
        const vy = Math.sin(phi) * Math.sin(theta) * sp + upwardBias;
        const vz = Math.cos(phi) * sp;

        const c = colorList[Math.floor(Math.random() * colorList.length)];
        const size = 3.5 + Math.random() * 2.5;
        const life = 0.95 + Math.random() * 0.7;
        this.emitFwParticle(origin.x, origin.y, origin.z, vx, vy, vz, c, size, life, 0.968, 0.015);
      }

      this.fwPoints.geometry.attributes.position.needsUpdate = true;
      this.fwPoints.geometry.attributes.aColor.needsUpdate = true;
      this.fwPoints.geometry.attributes.aSize.needsUpdate = true;
    }

    launchFireworks() {
      const palette = [
        this.targetColors.primary.clone(),
        this.targetColors.secondary.clone(),
        this.targetColors.ribbon.clone(),
        new THREE.Color('#FFE8AD'),
        new THREE.Color('#FFFFFF')
      ];
      const startY = -68;
      const specs = [
        { delay: 0.0, sx: -22, tx: -36, ty: 38, z: -12, dur: 0.78 },
        { delay: 0.18, sx: 24, tx: 34, ty: 42, z: -16, dur: 0.82 },
        { delay: 0.36, sx: 0, tx: 2, ty: 50, z: -8, dur: 0.88 },
        { delay: 0.58, sx: -12, tx: -20, ty: 28, z: -18, dur: 0.74 },
        { delay: 0.78, sx: 14, tx: 22, ty: 32, z: -14, dur: 0.76 }
      ];
      const perBurst = this.isMobile ? 90 : 150;

      specs.forEach((s) => {
        const g = (2 * (s.ty - startY)) / (s.dur * s.dur);
        const vy = g * s.dur;
        const vx = (s.tx - s.sx) / s.dur;
        this.fwRockets.push({
          delay: s.delay,
          x: s.sx,
          y: startY,
          z: s.z,
          vx,
          vy,
          g,
          elapsed: 0,
          dur: s.dur,
          palette,
          burstCount: perBurst
        });
      });
    }

    // ========================================================================
    // MAGIC WAND STARDUST TRAIL (VIVID FOREGROUND RIBBON + GLOWING TIP ORB)
    // ========================================================================
    initWandTrail() {
      this.wandPoolSize = this.isMobile ? 450 : 900;
      const pos = new Float32Array(this.wandPoolSize * 3);
      const col = new Float32Array(this.wandPoolSize * 3);
      const sizes = new Float32Array(this.wandPoolSize);
      const phases = new Float32Array(this.wandPoolSize);
      const kinds = new Float32Array(this.wandPoolSize);

      this.wandVel = new Float32Array(this.wandPoolSize * 3);
      this.wandLife = new Float32Array(this.wandPoolSize);
      this.wandMaxLife = new Float32Array(this.wandPoolSize);
      this.wandCursor = 0;
      this.lastWandPos = null;
      this.wandActiveTimer = 0;

      for (let i = 0; i < this.wandPoolSize; i++) {
        pos[i * 3 + 1] = -9999;
        sizes[i] = 0;
        phases[i] = Math.random() * Math.PI * 2;
        kinds[i] = i % 3 === 0 ? 0.0 : 1.0;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
      geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

      this.wandMat = new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2) },
          uBeat: { value: 0 },
          uOpacity: { value: 1.0 },
          uPortrait: { value: 0.0 },
          uPortraitDotSize: { value: 4.0 }
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });

      this.wandPoints = new THREE.Points(geo, this.wandMat);
      this.wandPoints.frustumCulled = false;
      this.scene.add(this.wandPoints);

      // Glowing live Magic Wand tip orb so fingertip/cursor position is unmistakable
      const tipTex = createRadialSpriteTexture('rgba(255,250,210,1)', 'rgba(255,215,120,0.45)');
      this.wandTipMat = new THREE.SpriteMaterial({
        map: tipTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.wandTipSprite = new THREE.Sprite(this.wandTipMat);
      this.wandTipSprite.scale.set(11, 11, 1);
      this.wandTipSprite.visible = false;
      this.scene.add(this.wandTipSprite);
    }

    emitWandSpark(normX, normY) {
      // Unproject onto foreground plane clearly in front of the tree & photos
      const targetZ = this.camera.position.z - 55;
      const ndcX = normX * 2 - 1;
      const ndcY = -(normY * 2 - 1);
      const vec = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(this.camera);
      const dir = vec.sub(this.camera.position).normalize();
      const t = (targetZ - this.camera.position.z) / dir.z;
      const worldPos = this.camera.position.clone().add(dir.multiplyScalar(t));

      this.wandTipSprite.position.copy(worldPos);
      this.wandTipSprite.visible = true;
      this.wandActiveTimer = 0.28;

      const pos = this.wandPoints.geometry.attributes.position.array;
      const col = this.wandPoints.geometry.attributes.aColor.array;
      const sizes = this.wandPoints.geometry.attributes.aSize.array;

      const white = new THREE.Color('#FFFFFF');
      const brightGold = new THREE.Color('#FFE89E');

      // Interpolate between previous and current wand point for a silky continuous ribbon
      const prev = this.lastWandPos;
      const steps = prev && prev.distanceTo(worldPos) < 40 ? (this.isMobile ? 3 : 4) : 1;
      const perStep = this.isMobile ? 2 : 3;

      for (let s = 1; s <= steps; s++) {
        const frac = s / steps;
        const bx = prev && steps > 1 ? prev.x + (worldPos.x - prev.x) * frac : worldPos.x;
        const by = prev && steps > 1 ? prev.y + (worldPos.y - prev.y) * frac : worldPos.y;
        const bz = prev && steps > 1 ? prev.z + (worldPos.z - prev.z) * frac : worldPos.z;

        for (let k = 0; k < perStep; k++) {
          const idx = this.wandCursor;
          this.wandCursor = (this.wandCursor + 1) % this.wandPoolSize;
          const i3 = idx * 3;

          pos[i3] = bx + (Math.random() - 0.5) * 1.6;
          pos[i3 + 1] = by + (Math.random() - 0.5) * 1.6;
          pos[i3 + 2] = bz + (Math.random() - 0.5) * 1.2;

          this.wandVel[i3] = (Math.random() - 0.5) * 0.11;
          this.wandVel[i3 + 1] = -0.04 - Math.random() * 0.08;
          this.wandVel[i3 + 2] = (Math.random() - 0.5) * 0.08;

          const c = k === 0 ? white : k === 1 ? brightGold : this.currColors.primary;
          col[i3] = c.r;
          col[i3 + 1] = c.g;
          col[i3 + 2] = c.b;

          const maxL = 1.7 + Math.random() * 0.85;
          this.wandMaxLife[idx] = maxL;
          this.wandLife[idx] = maxL;
          sizes[idx] = 5.5 + Math.random() * 4.0;
        }
      }

      this.lastWandPos = worldPos.clone();
      this.wandPoints.geometry.attributes.position.needsUpdate = true;
      this.wandPoints.geometry.attributes.aColor.needsUpdate = true;
      this.wandPoints.geometry.attributes.aSize.needsUpdate = true;
    }

    // ========================================================================
    // PUBLIC CONTROLS & INTERACTIONS
    // ========================================================================
    setState(newState) {
      if (this.state === newState) return;
      this.state = newState;
      if (newState !== 'PHOTO') {
        this.pinnedPhotoIndex = null;
      }
      if (newState !== 'GIFTS') {
        this.giftPullProgress = 0;
      }
      this.syncVideoPlayback();
    }

    setTheme(index) {
      const themes = this.config.themes;
      this.themeIndex = ((index % themes.length) + themes.length) % themes.length;
      const t = themes[this.themeIndex];
      this.targetColors.primary.set(t.primary);
      this.targetColors.secondary.set(t.secondary);
      this.targetColors.ribbon.set(t.ribbon);
      this.targetColors.star.set(t.star);
      this.targetColors.fog.set(t.fog);
      this.colorDirty = true;
      return t;
    }

    setSpiralPanFromHand(normX) {
      // Smooth angular target from hand horizontal position
      this.targetSpiralOffset = (normX - 0.5) * Math.PI * 2.4;
    }

    nudgeSpiral(deltaRadians) {
      this.spiralAngle += deltaRadians;
    }

    setGiftPullProgress(progress) {
      this.giftPullProgress = Math.max(0, Math.min(1, progress));
    }

    triggerGiftBurst() {
      this.giftBurstTimer = 1.4;
      const goldPalette = [
        new THREE.Color('#FFE8AD'),
        new THREE.Color('#FFD700'),
        new THREE.Color('#FF6B8B'),
        new THREE.Color('#FFFFFF')
      ];
      this.spawnBurst(
        new THREE.Vector3(0, 4, 16),
        this.isMobile ? 110 : 180,
        goldPalette,
        [0.45, 1.4],
        0.55
      );
    }

    pickAtClientPoint(clientX, clientY) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointerVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerVec, this.camera);

      if (this.state === 'TREE') {
        if (this.starHitMesh && this.raycaster.intersectObject(this.starHitMesh, false).length > 0) {
          return { type: 'star' };
        }
        if (
          this.baseGiftsHitMesh &&
          (this.raycaster.intersectObject(this.baseGiftsHitMesh, false).length > 0 ||
            (this.treeBaseGifts && this.raycaster.intersectObjects(this.treeBaseGifts.children, true).length > 0))
        ) {
          return { type: 'base-gifts' };
        }
        if (this.treeHitMesh && this.raycaster.intersectObject(this.treeHitMesh, false).length > 0) {
          return { type: 'tree' };
        }
        return { type: 'sky' };
      }

      if (this.state === 'EXPLODE' || this.state === 'PHOTO') {
        const planes = this.photoMeshes.map((g) => g.userData.photoPlane);
        const hits = this.raycaster.intersectObjects(planes, false);
        if (hits.length > 0) {
          return { type: 'photo', index: hits[0].object.userData.photoIndex };
        }
        return { type: 'sky' };
      }

      if (this.state === 'GIFTS' && this.giftClusterGroup.visible) {
        if (this.envelopes && this.envelopes.length > 0) {
          const envHits = this.raycaster.intersectObjects(this.envelopes, true);
          if (envHits.length > 0) {
            return { type: 'envelope' };
          }
        }
        const hits = this.raycaster.intersectObjects(this.giftClusterGroup.children, true);
        if (hits.length > 0) {
          return { type: 'gift' };
        }
        return { type: 'sky' };
      }

      if (this.state === 'HEART' || this.state === 'SNOWFLAKE') {
        if (this.centerHitMesh && this.raycaster.intersectObject(this.centerHitMesh, false).length > 0) {
          return { type: 'center' };
        }
        return { type: 'sky' };
      }

      return { type: 'sky' };
    }

    selectPhoto(index) {
      if (index >= 0 && index < this.photoMeshes.length) {
        this.pinnedPhotoIndex = index;
        this.selectedIndex = index;
        this.syncVideoPlayback();
      }
    }

    stepPhoto(delta) {
      const n = this.photoMeshes.length;
      if (n === 0) return null;
      const curr = this.pinnedPhotoIndex !== null ? this.pinnedPhotoIndex : this.selectedIndex;
      const next = (((curr + delta) % n) + n) % n;
      this.pinnedPhotoIndex = next;
      this.selectedIndex = next;
      this.syncVideoPlayback();
      return this.getPhotoMeta();
    }

    getPhotoMeta() {
      const n = this.photoMeshes.length;
      if (n === 0) return { index: 0, total: 0, isVideo: false };
      const idx = this.pinnedPhotoIndex !== null ? this.pinnedPhotoIndex : this.selectedIndex;
      const m = this.photoMeshes[idx];
      return { index: idx, total: n, isVideo: Boolean(m && m.userData && m.userData.isVideo) };
    }

    // ========================================================================
    // COLOR APPLICATION HELPERS
    // ========================================================================
    applyColorsToMain() {
      const col = this.mainPoints.geometry.attributes.aColor.array;
      const count = this.counts.main;
      const p = this.currColors.primary;
      const s = this.currColors.secondary;
      const r = this.currColors.ribbon;
      const pb = this.portraitReady && this.portraitColors ? this.portraitBlend : 0;
      const pc = this.portraitColors;
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const role = this.mainRoles[i];
        const src = role === 2 ? s : role === 1 ? r : p;
        if (pb > 0.001) {
          col[i3] = src.r * (1 - pb) + pc[i3] * pb;
          col[i3 + 1] = src.g * (1 - pb) + pc[i3 + 1] * pb;
          col[i3 + 2] = src.b * (1 - pb) + pc[i3 + 2] * pb;
        } else {
          col[i3] = src.r;
          col[i3 + 1] = src.g;
          col[i3 + 2] = src.b;
        }
      }
      this.mainPoints.geometry.attributes.aColor.needsUpdate = true;
    }

    applyColorsToRibbon() {
      const col = this.ribbonPoints.geometry.attributes.aColor.array;
      const count = this.counts.ribbon;
      const r = this.currColors.ribbon;
      for (let i = 0; i < count; i++) {
        col[i * 3] = r.r;
        col[i * 3 + 1] = r.g;
        col[i * 3 + 2] = r.b;
      }
      this.ribbonPoints.geometry.attributes.aColor.needsUpdate = true;

      if (this.baseRing) {
        const rCol = this.baseRing.geometry.attributes.aColor.array;
        for (let i = 0; i < rCol.length; i += 3) {
          rCol[i] = r.r;
          rCol[i + 1] = r.g;
          rCol[i + 2] = r.b;
        }
        this.baseRing.geometry.attributes.aColor.needsUpdate = true;
      }
    }

    // ========================================================================
    // MAIN ANIMATION LOOP UPDATE
    // ========================================================================
    update(time, dt, audioData) {
      const beat = audioData ? audioData.beat : 0;
      this.beatValue = beat;

      // 1. Smoothly interpolate theme colors (and morph to portrait RGB in SNOWFLAKE mode)
      const wantPortrait = this.state === 'SNOWFLAKE' && this.portraitReady;
      const targetBlend = wantPortrait ? 1.0 : 0.0;
      const prevBlend = this.portraitBlend;
      this.portraitBlend += (targetBlend - this.portraitBlend) * Math.min(1, dt * 4.2);
      if (Math.abs(targetBlend - this.portraitBlend) < 0.004) {
        this.portraitBlend = targetBlend;
      }
      const portraitChanged = Math.abs(this.portraitBlend - prevBlend) > 0.0005;

      // Switch blending so photo portrait keeps natural warm colors instead of blowing out to white
      const desiredBlending = this.portraitBlend > 0.35 ? THREE.NormalBlending : THREE.AdditiveBlending;
      if (this.mainMat.blending !== desiredBlending) {
        this.mainMat.blending = desiredBlending;
        this.mainMat.needsUpdate = true;
      }
      this.mainMat.uniforms.uPortrait.value = this.portraitBlend;

      if (this.colorDirty || portraitChanged) {
        if (this.colorDirty) {
          const lerpRate = Math.min(1, dt * 4.5);
          let diff = 0;
          for (const key of ['primary', 'secondary', 'ribbon', 'star', 'fog']) {
            this.currColors[key].lerp(this.targetColors[key], lerpRate);
            diff +=
              Math.abs(this.currColors[key].r - this.targetColors[key].r) +
              Math.abs(this.currColors[key].g - this.targetColors[key].g) +
              Math.abs(this.currColors[key].b - this.targetColors[key].b);
          }
          this.applyColorsToRibbon();
          this.starCoreMat.color.copy(this.currColors.star);
          this.starHaloMat.color.copy(this.currColors.star);
          this.scene.background.copy(this.currColors.fog);
          this.scene.fog.color.copy(this.currColors.fog);
          if (diff < 0.008) this.colorDirty = false;
        }
        this.applyColorsToMain();
      }

      // Update shader uniforms
      this.mainMat.uniforms.uTime.value = time;
      this.mainMat.uniforms.uBeat.value = beat;
      this.ribbonMat.uniforms.uTime.value = time;
      this.ribbonMat.uniforms.uBeat.value = beat;
      this.ringMat.uniforms.uTime.value = time;
      this.ringMat.uniforms.uBeat.value = beat;
      this.fwMat.uniforms.uTime.value = time;
      this.wandMat.uniforms.uTime.value = time;

      // 2. Determine morph target key
      const targetKey =
        this.state === 'TREE'
          ? 'tree'
          : this.state === 'GIFTS'
          ? 'parted'
          : this.state === 'HEART'
          ? 'heart'
          : this.state === 'SNOWFLAKE'
          ? 'snowflake'
          : 'explode';

      const morphSpeed = Math.min(0.14, dt * 4.8);
      this.morphBuffer(this.mainPoints, this.mainTargets[targetKey], morphSpeed);
      this.morphBuffer(this.ribbonPoints, this.ribbonTargets[targetKey], morphSpeed);

      // 3. Rotation & Scale per state
      if (this.state === 'TREE') {
        this.mainPoints.rotation.y += dt * 0.22;
        this.ribbonPoints.rotation.y = this.mainPoints.rotation.y;
        this.baseRing.rotation.y -= dt * 0.15;
        let s = 1.0 + beat * 0.025;
        if (this.treeHoldProgress > 0) {
          s *= 1.0 - this.treeHoldProgress * 0.08 + Math.sin(time * 24) * 0.015 * this.treeHoldProgress;
        }
        this._vScale.set(s, s, s);
        this.mainPoints.scale.lerp(this._vScale, 0.14);
        this.ribbonPoints.scale.copy(this.mainPoints.scale);
      } else if (this.state === 'HEART') {
        this.mainPoints.rotation.y += (0 - this.mainPoints.rotation.y) * 0.08;
        this.ribbonPoints.rotation.y = this.mainPoints.rotation.y;
        const pulse = 1.0 + Math.abs(Math.sin(time * 3.1)) * 0.1 + beat * 0.08;
        this._vScale.set(pulse, pulse, pulse);
        this.mainPoints.scale.lerp(this._vScale, 0.15);
        this.ribbonPoints.scale.copy(this.mainPoints.scale);
      } else if (this.state === 'SNOWFLAKE') {
        const targetRotY = this.portraitReady ? Math.sin(time * 0.6) * 0.1 : this.mainPoints.rotation.y + dt * 0.35;
        this.mainPoints.rotation.y += (targetRotY - this.mainPoints.rotation.y) * (this.portraitReady ? 0.1 : 1.0);
        this.ribbonPoints.rotation.y = this.mainPoints.rotation.y;
        const s = 1.0 + beat * (this.portraitReady ? 0.015 : 0.035);
        this._vScale.set(s, s, s);
        this.mainPoints.scale.lerp(this._vScale, 0.12);
        this.ribbonPoints.scale.copy(this.mainPoints.scale);
      } else if (this.state === 'GIFTS') {
        this.mainPoints.rotation.y += (0 - this.mainPoints.rotation.y) * 0.08;
        this.ribbonPoints.rotation.y = this.mainPoints.rotation.y;
        this._vScale.set(1, 1, 1);
        this.mainPoints.scale.lerp(this._vScale, 0.1);
        this.ribbonPoints.scale.set(1, 1, 1);
      } else {
        // EXPLODE / PHOTO
        this.mainPoints.rotation.y += dt * 0.08;
        this.ribbonPoints.rotation.y -= dt * 0.1;
        this._vScale.set(1, 1, 1);
        this.mainPoints.scale.lerp(this._vScale, 0.1);
        this.ribbonPoints.scale.set(1, 1, 1);
      }

      // 4. Tree Star, Title, Base Ring & Love Text visibility
      const isTree = this.state === 'TREE';
      this.starGroup.visible = isTree;
      this.titleMesh.visible = isTree;
      this.baseRing.visible = isTree;
      this.loveMesh.visible = this.state === 'HEART';

      if (isTree) {
        this.starGroup.rotation.y += dt * 0.9;
        const hoverStar = this.hoveredTarget === 'star' ? 1.16 : 1.0;
        const starS = (1.0 + beat * 0.22 + Math.sin(time * 3.2) * 0.06) * hoverStar;
        this.starGroup.scale.set(starS, starS, starS);
        this.starFlare.material.rotation = time * 0.65;
        this.titleMesh.position.y = 63 + Math.sin(time * 1.5) * 0.8;
      }

      if (this.treeBaseGifts) {
        if (isTree) {
          this.treeBaseGifts.visible = true;
          const hoverGift = this.hoveredTarget === 'base-gifts' ? 1.1 : 1.0;
          this._vScale.set(hoverGift, hoverGift, hoverGift);
          this.treeBaseGifts.scale.lerp(this._vScale, 0.14);
          if (this.baseGiftsGlowMat) {
            this.baseGiftsGlowMat.opacity =
              (this.hoveredTarget === 'base-gifts' ? 0.92 : 0.56) + Math.sin(time * 3.0) * 0.12;
          }
        } else if (this.treeBaseGifts.visible) {
          this._vScale.set(0, 0, 0);
          this.treeBaseGifts.scale.lerp(this._vScale, 0.18);
          if (this.treeBaseGifts.scale.x < 0.03) {
            this.treeBaseGifts.visible = false;
          }
        }
      }

      if (this.state === 'HEART') {
        const ls = 1.0 + Math.abs(Math.sin(time * 3.1)) * 0.08 + beat * 0.06;
        this.loveMesh.scale.set(ls, ls, 1);
      }

      // 5. Photos Spiral / Zoom / Parted Outward
      this.updatePhotos(time, dt);

      // 6. Center 3D Gift Cluster
      this.updateGiftCluster(time, dt);

      // 7. Ambient Snow, Fireworks & Magic Wand Trail
      this.updateSnow(time, dt);
      this.updateFireworks(dt);
      this.updateWandTrail(dt);

      this.starfield.rotation.y += dt * 0.015;
      this.renderer.render(this.scene, this.camera);
    }

    morphBuffer(points, targetArr, speed) {
      const pos = points.geometry.attributes.position.array;
      let moved = false;
      for (let i = 0; i < pos.length; i++) {
        const diff = targetArr[i] - pos[i];
        if (diff > 0.002 || diff < -0.002) {
          pos[i] += diff * speed;
          moved = true;
        } else if (diff !== 0) {
          pos[i] = targetArr[i];
          moved = true;
        }
      }
      if (moved) {
        points.geometry.attributes.position.needsUpdate = true;
      }
    }

    updatePhotos(time, dt) {
      const count = this.photoMeshes.length;
      if (count === 0) return;

      if (this.state === 'EXPLODE') {
        this.spiralAngle += dt * 0.16;
        const effectiveBase = this.spiralAngle + this.targetSpiralOffset;
        const angleStep = (Math.PI * 2) / count;
        const orbitR = this.isMobile ? 42 : 48;
        let bestIdx = 0;
        let maxZ = -9999;

        for (let i = 0; i < count; i++) {
          const mesh = this.photoMeshes[i];
          mesh.visible = true;
          const angle = effectiveBase + i * angleStep;
          const x = Math.sin(angle) * orbitR;
          const z = Math.cos(angle) * orbitR;
          // Double-tier vertical wave so all 17 photos & videos never overlap
          const tierY = i % 2 === 0 ? 11.5 : -11.5;
          const y = tierY + Math.sin(time * 1.1 + i * 0.9) * 2.2;

          this._vPos.set(x, y, z);
          mesh.position.lerp(this._vPos, 0.1);
          mesh.lookAt(this.camera.position);

          if (z > maxZ) {
            maxZ = z;
            bestIdx = i;
          }

          const depthFactor = (z + orbitR) / (2 * orbitR); // 0..1
          const s = 0.72 + depthFactor * 0.56;
          this._vScale.set(s, s, s);
          mesh.scale.lerp(this._vScale, 0.1);
        }
        if (this.pinnedPhotoIndex === null && bestIdx !== this.selectedIndex) {
          this.selectedIndex = bestIdx;
          this.syncVideoPlayback();
        }
      } else if (this.state === 'PHOTO') {
        const focusIdx = this.pinnedPhotoIndex !== null ? this.pinnedPhotoIndex : this.selectedIndex;
        const zoomDist = 44;
        const zoomZ = this.camera.position.z - zoomDist;
        const visH = 2 * zoomDist * Math.tan((this.camera.fov * Math.PI) / 360);
        const visW = visH * this.camera.aspect;
        const maxAllowedH = visH * 0.60;
        const maxAllowedW = visW * 0.80;
        const centerY = this.camera.position.y + 2.2;

        for (let i = 0; i < count; i++) {
          const mesh = this.photoMeshes[i];
          mesh.visible = true;
          if (i === focusIdx) {
            const aspect = mesh.userData.aspect || 1;
            const cardW = (aspect >= 1 ? 10.5 : 10.5 * aspect) + 0.8;
            const cardH = (aspect >= 1 ? 10.5 / aspect : 10.5) + 0.8;
            const zoomScale = Math.min(maxAllowedH / cardH, maxAllowedW / cardW, 2.65);

            this._vPos.set(0, centerY, zoomZ);
            this._vScale.set(zoomScale, zoomScale, zoomScale);
            mesh.position.lerp(this._vPos, 0.14);
            mesh.scale.lerp(this._vScale, 0.14);
            mesh.rotation.x *= 0.82;
            mesh.rotation.y *= 0.82;
            mesh.rotation.z *= 0.82;
          } else {
            this._vPos.set(mesh.position.x, mesh.position.y, Math.min(mesh.position.z, -18));
            this._vScale.set(0.22, 0.22, 0.22);
            mesh.position.lerp(this._vPos, 0.14);
            mesh.scale.lerp(this._vScale, 0.14);
          }
        }
      } else if (this.state === 'GIFTS') {
        // Part photos wide outward to left and right edges!
        for (let i = 0; i < count; i++) {
          const mesh = this.photoMeshes[i];
          if (!mesh.visible) continue;
          const side = i % 2 === 0 ? -1 : 1;
          this._vPos.set(side * 125, mesh.position.y, -20);
          this._vScale.set(0, 0, 0);
          mesh.position.lerp(this._vPos, 0.1);
          mesh.scale.lerp(this._vScale, 0.12);
          if (mesh.scale.x < 0.03) mesh.visible = false;
        }
      } else {
        // TREE, HEART, SNOWFLAKE -> hide cleanly
        this._vScale.set(0, 0, 0);
        for (let i = 0; i < count; i++) {
          const mesh = this.photoMeshes[i];
          if (!mesh.visible) continue;
          mesh.scale.lerp(this._vScale, 0.14);
          if (mesh.scale.x < 0.025) mesh.visible = false;
        }
      }
    }

    updateGiftCluster(time, dt) {
      const show = this.state === 'GIFTS';
      if (show) {
        this.giftClusterGroup.visible = true;
        const targetS = this.isMobile ? 0.92 : 1.08;
        this._vScale.set(targetS, targetS, targetS);
        this.giftClusterGroup.scale.lerp(this._vScale, 0.1);
        this.giftClusterGroup.rotation.y = Math.sin(time * 0.45) * 0.22;

        // Hero box pull-up & burst lid animation
        const pull = this.giftPullProgress;
        if (this.giftBurstTimer > 0) {
          this.giftBurstTimer = Math.max(0, this.giftBurstTimer - dt);
        }
        const lidOpen = this.giftBurstTimer > 0 ? Math.min(1, this.giftBurstTimer * 1.4) : pull;

        this.heroGift.position.y = pull * 6.5 + Math.sin(time * 2.2) * 0.5;
        this.heroGift.rotation.z = pull > 0.15 ? Math.sin(time * 32) * 0.05 * pull : 0;

        const lid = this.heroGift.userData.lidGroup;
        const baseY = this.heroGift.userData.baseLidY;
        lid.position.y = baseY + lidOpen * 7.5;
        lid.rotation.x = -lidOpen * 0.42;
        lid.rotation.z = lidOpen * 0.18;

        const glowS = 36 + lidOpen * 22 + this.beatValue * 8;
        this.heroGlow.scale.set(glowS, glowS, 1);
        this.heroGlowMat.opacity = 0.62 + lidOpen * 0.35;

        // Bobbing golden envelopes
        for (const env of this.envelopes) {
          env.position.y = env.userData.baseY + Math.sin(time * 2.0 + env.userData.phase) * 1.4;
          env.rotation.y = Math.sin(time * 1.1 + env.userData.phase) * 0.38;
          env.rotation.z = Math.cos(time * 0.9 + env.userData.phase) * 0.08;
        }
      } else if (this.giftClusterGroup.visible) {
        this._vScale.set(0, 0, 0);
        this.giftClusterGroup.scale.lerp(this._vScale, 0.16);
        if (this.giftClusterGroup.scale.x < 0.025) {
          this.giftClusterGroup.visible = false;
        }
      }
    }

    updateSnow(time, dt) {
      const pos = this.snowPoints.geometry.attributes.position.array;
      const count = this.counts.snow;
      const step = dt * 60;
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        pos[i3 + 1] -= this.snowSpeeds[i] * step;
        pos[i3] += Math.sin(time * 0.7 + this.snowPhases[i]) * 0.045 * step;
        if (pos[i3 + 1] < -95) {
          pos[i3 + 1] = 95;
          pos[i3] = (Math.random() - 0.5) * 260;
        }
      }
      this.snowPoints.geometry.attributes.position.needsUpdate = true;
    }

    updateFireworks(dt) {
      let emitted = false;

      // 1. Advance rising rockets from bottom to apex, then explode
      if (this.fwRockets && this.fwRockets.length > 0) {
        for (let i = this.fwRockets.length - 1; i >= 0; i--) {
          const r = this.fwRockets[i];
          if (r.delay > 0) {
            r.delay -= dt;
            continue;
          }

          const stepDt = Math.min(dt, r.dur - r.elapsed);
          r.x += r.vx * stepDt;
          r.y += r.vy * stepDt - 0.5 * r.g * stepDt * stepDt;
          r.vy -= r.g * stepDt;
          r.elapsed += stepDt;

          // Bright rising comet head
          this.emitFwParticle(r.x, r.y, r.z, 0, 0, 0, this._fwHeadColor, 7.8, 0.09, 0.9, 0);

          // Glowing golden ember trail behind rocket
          const trailCount = this.isMobile ? 2 : 3;
          for (let t = 0; t < trailCount; t++) {
            const tc = this._fwTrailColors[t % this._fwTrailColors.length];
            const jx = (Math.random() - 0.5) * 1.1;
            const jy = -Math.random() * 1.6;
            const jz = (Math.random() - 0.5) * 1.1;
            this.emitFwParticle(
              r.x + jx,
              r.y + jy,
              r.z + jz,
              (Math.random() - 0.5) * 0.12,
              -0.08 - Math.random() * 0.12,
              (Math.random() - 0.5) * 0.12,
              tc,
              2.6 + Math.random() * 1.7,
              0.26 + Math.random() * 0.2,
              0.94,
              0.008
            );
          }
          emitted = true;

          if (r.elapsed >= r.dur) {
            // Core flash + dramatic spherical explosion at apex
            for (let f = 0; f < 16; f++) {
              this.emitFwParticle(
                r.x + (Math.random() - 0.5) * 2.2,
                r.y + (Math.random() - 0.5) * 2.2,
                r.z + (Math.random() - 0.5) * 2.2,
                (Math.random() - 0.5) * 0.35,
                (Math.random() - 0.5) * 0.35,
                (Math.random() - 0.5) * 0.35,
                this._fwHeadColor,
                7.2,
                0.24,
                0.92,
                0.004
              );
            }
            this._vPos.set(r.x, r.y, r.z);
            this.spawnBurst(this._vPos, r.burstCount, r.palette, [0.55, 1.55], 0.06);
            this.fwRockets.splice(i, 1);
          }
        }
      }

      // 2. Integrate all live firework particles
      const pos = this.fwPoints.geometry.attributes.position.array;
      const sizes = this.fwPoints.geometry.attributes.aSize.array;
      const step = dt * 60;
      let anyAlive = emitted;

      for (let i = 0; i < this.fwPoolSize; i++) {
        if (this.fwLife[i] <= 0) continue;
        anyAlive = true;
        this.fwLife[i] -= dt;
        const i3 = i * 3;
        if (this.fwLife[i] <= 0) {
          sizes[i] = 0;
          pos[i3 + 1] = -9999;
        } else {
          const drag = this.fwDrag[i];
          const grav = this.fwGravity[i];
          pos[i3] += this.fwVel[i3] * step;
          pos[i3 + 1] += this.fwVel[i3 + 1] * step;
          pos[i3 + 2] += this.fwVel[i3 + 2] * step;
          this.fwVel[i3] *= drag;
          this.fwVel[i3 + 1] = this.fwVel[i3 + 1] * drag - grav * step;
          this.fwVel[i3 + 2] *= drag;
          sizes[i] = this.fwBaseSize[i] * (this.fwLife[i] / this.fwMaxLife[i]);
        }
      }
      if (anyAlive) {
        this.fwPoints.geometry.attributes.position.needsUpdate = true;
        this.fwPoints.geometry.attributes.aColor.needsUpdate = true;
        this.fwPoints.geometry.attributes.aSize.needsUpdate = true;
      }
    }

    updateWandTrail(dt) {
      if (this.wandActiveTimer > 0) {
        this.wandActiveTimer = Math.max(0, this.wandActiveTimer - dt);
        this.wandTipMat.opacity = Math.min(0.95, (this.wandActiveTimer / 0.28) * 0.95);
        if (this.wandActiveTimer <= 0) {
          this.wandTipSprite.visible = false;
          this.lastWandPos = null;
        }
      }

      const pos = this.wandPoints.geometry.attributes.position.array;
      const sizes = this.wandPoints.geometry.attributes.aSize.array;
      const step = dt * 60;
      let anyAlive = false;

      for (let i = 0; i < this.wandPoolSize; i++) {
        if (this.wandLife[i] <= 0) continue;
        anyAlive = true;
        this.wandLife[i] -= dt;
        const i3 = i * 3;
        if (this.wandLife[i] <= 0) {
          sizes[i] = 0;
          pos[i3 + 1] = -9999;
        } else {
          pos[i3] += this.wandVel[i3] * step;
          pos[i3 + 1] += this.wandVel[i3 + 1] * step;
          pos[i3 + 2] += this.wandVel[i3 + 2] * step;
          const frac = this.wandLife[i] / Math.max(0.1, this.wandMaxLife[i]);
          sizes[i] = (2.5 + 6.5 * frac) * Math.min(1, frac * 2.2);
        }
      }
      if (anyAlive) {
        this.wandPoints.geometry.attributes.position.needsUpdate = true;
        this.wandPoints.geometry.attributes.aSize.needsUpdate = true;
      }
    }
  }

  window.NoelScene = NoelScene;
})();
