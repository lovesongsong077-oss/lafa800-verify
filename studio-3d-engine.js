(function () {
  /**
   * Three.en · Song — Unified 3D Cinema WebGL Motion Engine (studio-3d-engine.js)
   * Powers ALL 6 character scenes across the entire portfolio in 100% pure code:
   *   0: pelicase  (Hero 01 · Joyful Thumbs-Up & Beaming Smile)
   *   1: director  (Hero 02 / Work 01 / Process 03 · 3 Live Broadcast Monitors)
   *   2: editdesk  (Hero 03 / Work 04 / Process 04 · Live Color Wheels & NLE Scrub)
   *   3: holo      (Work 02 / Process 01 · Floating Cyan Hologram Blueprint, Pillar-Cropped)
   *   4: lowrig    (Work 03 / Process 02 · Studio Slider & Warm Key Glint, Pillar-Cropped)
   *   5: portrait  (About · 3D Portrait Parallax & Floating Gold/Cyan Bokeh)
   *
   * Techniques:
   * - 10-step iterative Parallax Occlusion Mapping (POM) on scene-calibrated 3D depth maps
   * - Anatomically-safe rigid-pivot micro-performance (zero broken arms, zero jelly BG)
   * - Live diegetic studio effects (broadcast screens, color wheels, holograms, REC tally, sunglasses glint)
   * - Unified volumetric cinema lighting & floating dust motes at 60fps
   */
  const SCENES = {
    pelicase: { id: 0, img: "media/pelicase-happy.webp", crop: [0.0, 0.0, 1.0, 1.0] },
    director: { id: 1, img: "media/director-cart.webp",  crop: [0.0, 0.0, 1.0, 1.0] },
    editdesk: { id: 2, img: "media/edit-desk.webp",      crop: [0.0, 0.0, 1.0, 1.0] },
    holo:     { id: 3, img: "media/holo-panel.webp",     crop: [0.225, 0.0, 0.775, 1.0] },
    lowrig:   { id: 4, img: "media/low-rig.webp",        crop: [0.145, 0.0, 0.855, 1.0] },
    portrait: { id: 5, img: "media/portrait.webp",       crop: [0.165, 0.0, 0.835, 1.0] }
  };

  const IMG_CACHE = new Map();
  function loadSceneImage(url) {
    if (IMG_CACHE.has(url)) return IMG_CACHE.get(url);
    const p = new Promise((resolve, reject) => {
      const im = new Image();
      im.decoding = "async";
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = url;
    });
    IMG_CACHE.set(url, p);
    return p;
  }

  const VS = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      v_uv.y = 1.0 - v_uv.y;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const FS = `
    precision highp float;
    varying vec2 v_uv;

    uniform sampler2D u_tex;
    uniform int   u_scene;
    uniform float u_t;
    uniform vec2  u_mouse;     // [-1, 1]
    uniform vec2  u_res;       // canvas pixel dimensions
    uniform vec4  u_crop;      // [uMin, vMin, uMax, vMax]
    uniform float u_posX;      // horizontal focal alignment for narrow viewports (0..1)
    uniform float u_pulse;     // interactive joy / click impulse
    uniform float u_scrub;     // 0..1 playhead scrub for editdesk
    uniform float u_glint;     // 0..1 sunglasses glint sweep
    uniform float u_hover;     // 0..1 hover intensity

    float sEll(vec2 p, vec2 c, vec2 r) {
      vec2 d = (p - c) / r;
      return smoothstep(1.0, 0.25, dot(d, d));
    }
    float sCap(vec2 p, vec2 a, vec2 b, float r0, float r1) {
      vec2 pa = p - a, ba = b - a;
      float h = clamp(dot(pa, ba) / max(1e-5, dot(ba, ba)), 0.0, 1.0);
      return smoothstep(r1, r0, length((pa - ba * h) * vec2(1.7778, 1.0)));
    }
    float sRect(vec2 p, vec2 bMin, vec2 bMax, float f) {
      vec2 a = smoothstep(bMin - f, bMin + f, p);
      vec2 b = 1.0 - smoothstep(bMax - f, bMax + f, p);
      return a.x * a.y * b.x * b.y;
    }
    vec2 rot2(vec2 p, vec2 pv, float ang) {
      float s = sin(ang), c = cos(ang);
      p -= pv;
      return vec2(p.x * c - p.y * s, p.x * s + p.y * c) + pv;
    }
    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    // Calibrated smooth 3D depth map z in [0.0 (far backdrop) .. 1.0 (closest foreground)]
    float sceneDepth(vec2 uv) {
      float z = 0.05;
      if (u_scene == 0) {
        // 01 pelicase-happy: Hero Song + Pelicase + Gimbal + Foreground Lens/Tape
        z = max(z, 0.92 * sEll(uv, vec2(0.11, 0.92), vec2(0.16, 0.14))); // foreground lens + tape
        z = max(z, 0.72 * sCap(uv, vec2(0.36, 0.42), vec2(0.38, 0.88), 0.08, 0.17)); // gimbal camera + stand
        z = max(z, 0.56 * sRect(uv, vec2(0.42, 0.60), vec2(0.81, 0.94), 0.05)); // black Pelicase
        z = max(z, 0.70 * sCap(uv, vec2(0.60, 0.10), vec2(0.61, 0.58), 0.11, 0.22)); // head + torso
        z = max(z, 0.78 * sEll(uv, vec2(0.60, 0.17), vec2(0.11, 0.14))); // 3D head pop
        z = max(z, 0.76 * sEll(uv, vec2(0.49, 0.34), vec2(0.06, 0.08))); // raised thumbs-up hand
        z = max(z, 0.74 * sCap(uv, vec2(0.47, 0.58), vec2(0.51, 0.92), 0.09, 0.16)); // legs + sneakers
      } else if (u_scene == 1) {
        // 02 director-cart: Foreground coffee cup/rail + Song + Director Cart
        z = max(z, 0.95 * sEll(uv, vec2(0.12, 0.80), vec2(0.24, 0.24))); // foreground coffee + desk corner
        z = max(z, 0.68 * sCap(uv, vec2(0.51, 0.12), vec2(0.51, 0.88), 0.10, 0.20)); // Song standing
        z = max(z, 0.76 * sEll(uv, vec2(0.51, 0.18), vec2(0.10, 0.13))); // head 3D volume
        z = max(z, 0.78 * sEll(uv, vec2(0.40, 0.28), vec2(0.08, 0.14))); // handheld gimbal camera
        z = max(z, 0.60 * sRect(uv, vec2(0.58, 0.30), vec2(0.90, 0.93), 0.05)); // director cart + 3 monitors
      } else if (u_scene == 2) {
        // 03 edit-desk: Foreground console + Song in chair + monitors
        z = max(z, 0.92 * sRect(uv, vec2(0.0, 0.50), vec2(0.42, 1.0), 0.08)); // foreground keyboard console
        z = max(z, 0.68 * sCap(uv, vec2(0.64, 0.12), vec2(0.58, 0.88), 0.12, 0.22)); // Song seated
        z = max(z, 0.78 * sEll(uv, vec2(0.64, 0.20), vec2(0.11, 0.13))); // 3D head
        z = max(z, 0.58 * sEll(uv, vec2(0.39, 0.40), vec2(0.07, 0.12))); // gimbal on desk
        z = max(z, 0.28 * sRect(uv, vec2(0.0, 0.03), vec2(0.58, 0.46), 0.06)); // multi-screen wall
      } else if (u_scene == 3) {
        // 04 holo-panel: Song + glowing holographic camera
        z = max(z, 0.76 * sEll(uv, vec2(0.40, 0.31), vec2(0.11, 0.18))); // floating hologram closer to lens
        z = max(z, 0.66 * sCap(uv, vec2(0.59, 0.12), vec2(0.59, 0.90), 0.09, 0.18)); // Song standing
        z = max(z, 0.74 * sEll(uv, vec2(0.58, 0.19), vec2(0.09, 0.12))); // head volume
      } else if (u_scene == 4) {
        // 05 low-rig: Foreground sandbag + cinema camera on slider + Song kneeling
        z = max(z, 0.95 * sEll(uv, vec2(0.22, 0.86), vec2(0.15, 0.15))); // foreground sandbag
        z = max(z, 0.76 * sCap(uv, vec2(0.34, 0.48), vec2(0.40, 0.92), 0.09, 0.16)); // camera + slider
        z = max(z, 0.64 * sCap(uv, vec2(0.52, 0.16), vec2(0.62, 0.82), 0.11, 0.22)); // Song kneeling
        z = max(z, 0.74 * sEll(uv, vec2(0.52, 0.25), vec2(0.11, 0.14))); // head
      } else {
        // 06 portrait: Strong 3D close-up depth pop against bokeh backdrop
        z = max(z, 0.86 * sEll(uv, vec2(0.50, 0.36), vec2(0.19, 0.28))); // big 3D head & cap
        z = max(z, 0.72 * sEll(uv, vec2(0.52, 0.82), vec2(0.22, 0.26))); // shoulders & vest
      }
      return clamp(z, 0.0, 1.0);
    }

    // Cover-fit canvas coordinates into active cropped source UV
    vec2 fitCover(vec2 screenUV) {
      vec2 cropSize = u_crop.zw - u_crop.xy;
      float srcAsp = (16.0 / 9.0) * (cropSize.x / cropSize.y);
      float cvAsp  = u_res.x / max(1.0, u_res.y);
      vec2 p = screenUV - 0.5;
      if (cvAsp < srcAsp) {
        float scale = cvAsp / srcAsp;
        float shift = (u_posX - 0.5) * (1.0 - scale);
        p.x = p.x * scale + shift;
      } else {
        p.y = p.y * (srcAsp / cvAsp);
      }
      // Subtle 3.6% overscan so parallax & cinema camera motion never exposes borders
      p *= 0.964;
      vec2 normUV = p + 0.5;
      return u_crop.xy + normUV * cropSize;
    }

    void main() {
      vec2 baseUV = fitCover(v_uv);

      // 1. Unified Cinema Jib Orbit + Smooth Mouse 3D Camera Shift
      float t = u_t;
      vec2 autoOrbit = vec2(sin(t * 0.52) * 0.0085, cos(t * 0.38) * 0.0045);
      // Extra horizontal slider feel on low-rig scene
      if (u_scene == 4) autoOrbit.x += sin(t * 0.75) * 0.009;
      float pStrength = (u_scene == 5) ? 0.028 : 0.020;
      vec2 camShift = (u_mouse * (0.015 + u_hover * 0.006) + autoOrbit) * (pStrength / 0.020);
      camShift.y -= u_pulse * 0.005;

      // 2. 10-Step Iterative Parallax Occlusion Mapping (smooth volumetric 3D shift)
      vec2 uv = baseUV;
      float depth = 0.0;
      for (int i = 0; i < 10; i++) {
        depth = sceneDepth(uv);
        uv = baseUV - camShift * (depth - 0.35);
      }

      // 3. Anatomically-Safe Micro-Performance (Zero Detached Arms, Zero Jelly BG)
      float breath = 0.5 - 0.5 * cos(t * 2.15); // calm 0.34 Hz cinema breathing
      vec2 mUV = uv;

      if (u_scene == 0) {
        // 01 PELICASE HAPPY: Cheerful poised nod + crisp thumbs-up pulse + joyful toe tap + gimbal counter-float
        float nodAng = sin(t * 1.15) * 0.026 - u_mouse.x * 0.032 + u_pulse * 0.055;
        float mHead = sCap(uv, vec2(0.595, 0.075), vec2(0.605, 0.240), 0.095, 0.145);
        vec2 headD = (rot2(uv, vec2(0.605, 0.285), nodAng) - uv)
                   + vec2(0.0, breath * 0.0032 - u_pulse * 0.008);
        mUV -= headD * mHead;

        // Subtle ribcage breath (anchored smoothly so vest & left watch hand on Pelicase stay rock solid)
        float mChest = sEll(uv, vec2(0.605, 0.405), vec2(0.095, 0.135));
        mUV.y += (breath * 0.0038 + u_pulse * 0.006) * mChest;

        // Crisp thumbs-up affirming bounce strictly inside raised hand (fades to 0 before elbow!)
        float mThumb = sEll(uv, vec2(0.478, 0.335), vec2(0.048, 0.068));
        float thBeat = sin(t * 2.30 - 0.4) * 0.0055 + u_pulse * 0.014;
        mUV -= vec2(-thBeat * 0.25, -thBeat) * mThumb;

        // Upbeat subtle sneaker toe tap strictly on higher AJ1 shoe pivoted on ankle (0.476, 0.805)
        float mShoe = sCap(uv, vec2(0.398, 0.822), vec2(0.474, 0.838), 0.048, 0.072);
        float toeAng = (0.5 - 0.5 * cos(t * 2.30)) * 0.048 + u_pulse * 0.065;
        mUV -= (rot2(uv, vec2(0.478, 0.808), toeAng) - uv) * mShoe;

        // Gimbal camera micro-stabilization
        float mCam = sCap(uv, vec2(0.325, 0.445), vec2(0.415, 0.435), 0.082, 0.115);
        mUV -= (rot2(uv, vec2(0.388, 0.555), sin(t * 1.15 + 1.0) * 0.018 + u_mouse.y * 0.028) - uv) * mCam;
      } else if (u_scene == 1) {
        // 02 DIRECTOR CART: Calm standing breath + confident head poise + handheld gimbal float
        float mHead = sCap(uv, vec2(0.515, 0.085), vec2(0.515, 0.245), 0.085, 0.130);
        float ang = sin(t * 0.95) * 0.022 - u_mouse.x * 0.028;
        mUV -= ((rot2(uv, vec2(0.515, 0.275), ang) - uv) + vec2(0.0, breath * 0.0028)) * mHead;
        float mChest = sEll(uv, vec2(0.520, 0.400), vec2(0.085, 0.130));
        mUV.y += breath * 0.0032 * mChest;
        float mCam = sEll(uv, vec2(0.402, 0.265), vec2(0.075, 0.110));
        mUV -= vec2(sin(t * 1.1) * 0.0025, cos(t * 1.4) * 0.004) * mCam;
      } else if (u_scene == 2) {
        // 03 EDIT DESK: Relaxed editorial nod + tracking scrub playhead
        float mHead = sCap(uv, vec2(0.640, 0.115), vec2(0.640, 0.275), 0.090, 0.135);
        float lookScrub = (u_scrub - 0.5) * 0.032;
        float ang = sin(t * 1.05) * 0.024 - u_mouse.x * 0.028 - lookScrub;
        mUV -= ((rot2(uv, vec2(0.640, 0.305), ang) - uv) + vec2(0.0, breath * 0.0028)) * mHead;
        float mChest = sEll(uv, vec2(0.645, 0.440), vec2(0.095, 0.125));
        mUV.y += breath * 0.0032 * mChest;
      } else if (u_scene == 3) {
        // 04 HOLO PANEL: Floating zero-gravity holographic camera + confident director breath
        float mHolo = sRect(uv, vec2(0.320, 0.145), vec2(0.482, 0.475), 0.032);
        mUV.y += sin(t * 1.85) * 0.0075 * mHolo;
        float mHead = sCap(uv, vec2(0.585, 0.105), vec2(0.585, 0.245), 0.075, 0.115);
        mUV -= ((rot2(uv, vec2(0.585, 0.275), sin(t * 0.9) * 0.020 - u_mouse.x * 0.024) - uv) + vec2(0.0, breath * 0.0024)) * mHead;
      } else if (u_scene == 4) {
        // 05 LOW RIG: Subtle focused breathing while adjusting cinema camera
        float mHead = sEll(uv, vec2(0.525, 0.235), vec2(0.115, 0.145));
        mUV -= ((rot2(uv, vec2(0.555, 0.355), sin(t * 0.85) * 0.018 - u_mouse.x * 0.020) - uv) + vec2(0.0, breath * 0.0028)) * mHead;
      } else {
        // 06 PORTRAIT: Smooth close-up breathing & charismatic slight head poise
        float mHead = sEll(uv, vec2(0.505, 0.365), vec2(0.215, 0.295));
        float ang = sin(t * 0.85) * 0.018 - u_mouse.x * 0.026;
        mUV -= ((rot2(uv, vec2(0.505, 0.655), ang) - uv) + vec2(0.0, breath * 0.0035)) * mHead;
      }

      vec3 col = texture2D(u_tex, clamp(mUV, 0.001, 0.999)).rgb;

      // 4. Unified Sunglasses Diagonal Specular Glint (Sunglasses ALWAYS stay ON!)
      vec2 gL = vec2(-2.0), gR = vec2(-2.0), gRad = vec2(0.024, 0.029);
      if      (u_scene == 0) { gL = vec2(0.576, 0.193); gR = vec2(0.625, 0.179); gRad = vec2(0.024, 0.028); }
      else if (u_scene == 1) { gL = vec2(0.498, 0.196); gR = vec2(0.546, 0.184); gRad = vec2(0.021, 0.025); }
      else if (u_scene == 2) { gL = vec2(0.618, 0.215); gR = vec2(0.665, 0.205); gRad = vec2(0.022, 0.026); }
      else if (u_scene == 3) { gL = vec2(0.562, 0.198); gR = vec2(0.600, 0.188); gRad = vec2(0.017, 0.021); }
      else if (u_scene == 4) { gL = vec2(0.486, 0.285); gR = vec2(0.538, 0.273); gRad = vec2(0.024, 0.027); }
      else                   { gL = vec2(0.438, 0.440); gR = vec2(0.556, 0.415); gRad = vec2(0.056, 0.068); }

      vec2 dL = (mUV - gL) / gRad, dR = (mUV - gR) / gRad;
      float inGlass = max(smoothstep(1.0, 0.35, dot(dL, dL)), smoothstep(1.0, 0.35, dot(dR, dR)));
      float glEnv = smoothstep(0.0, 0.15, u_glint) * smoothstep(1.0, 0.72, u_glint);
      float sweepPos = (mUV.x - gL.x) * 14.0 - (mUV.y - gL.y) * 8.0;
      float glBand = smoothstep(0.65, 0.99, cos(sweepPos - u_glint * 9.5 + 3.2)) * inGlass * glEnv;
      col += vec3(0.75, 0.98, 1.0) * glBand * 0.62;

      // 5. Scene-Specific Diegetic Live Cinema Props & Studio Lighting
      if (u_scene == 0) {
        // Warm tungsten LED breath left + Cyan spotlight shaft right + Camera REC tally & AF glow
        float warmL = smoothstep(0.28, 0.0, length((mUV - vec2(0.175, 0.27)) * vec2(1.1, 0.9)));
        col += vec3(1.0, 0.74, 0.42) * warmL * (0.045 + 0.028 * sin(t * 2.1));
        float cyanR = smoothstep(0.36, 0.0, length((mUV - vec2(0.855, 0.05)) * vec2(0.95, 1.05)));
        col += vec3(0.30, 0.88, 1.0) * cyanR * (0.05 + 0.032 * cos(t * 1.7));
        // Live red REC tally LED on cinema camera body
        float recD = length((mUV - vec2(0.416, 0.432)) * vec2(1.7778, 1.0));
        col += vec3(1.0, 0.18, 0.14) * smoothstep(0.008, 0.001, recD) * (0.45 + 0.55 * sin(t * 4.5));
        // Subtle cyan lens reflection ring
        float lensD = abs(length((mUV - vec2(0.340, 0.458)) * vec2(1.7778, 1.0)) - 0.044);
        col += vec3(0.42, 0.92, 1.0) * smoothstep(0.004, 0.0, lensD) * (0.14 + 0.10 * sin(t * 2.4) + u_pulse * 0.35);
      } else if (u_scene == 1) {
        // 3 Live Broadcast Monitors (scanlines + cycling active PGM red / PVW lime tally glow)
        float m1 = sRect(mUV, vec2(0.628, 0.312), vec2(0.692, 0.435), 0.006);
        float m2 = sRect(mUV, vec2(0.703, 0.305), vec2(0.770, 0.435), 0.006);
        float m3 = sRect(mUV, vec2(0.781, 0.296), vec2(0.858, 0.435), 0.006);
        float mAll = max(m1, max(m2, m3));
        float scan = 0.5 + 0.5 * sin(mUV.y * 240.0 - t * 6.0);
        col += vec3(0.28, 0.78, 1.0) * mAll * (0.04 + 0.03 * scan);
        float pgmIdx = mod(floor(t * 0.45), 3.0);
        float activeM = pgmIdx < 0.5 ? m1 : (pgmIdx < 1.5 ? m2 : m3);
        col += vec3(0.85, 0.95, 0.36) * activeM * 0.075;
        // Red tally dot above active monitor
        vec2 tPos = pgmIdx < 0.5 ? vec2(0.660, 0.306) : (pgmIdx < 1.5 ? vec2(0.736, 0.299) : vec2(0.820, 0.290));
        col += vec3(1.0, 0.2, 0.15) * smoothstep(0.011, 0.002, length((mUV - tPos) * vec2(1.7778, 1.0))) * 0.9;
        // Studio Fresnel warm haze & cyan rim
        float haze = smoothstep(0.32, 0.0, length(mUV - vec2(0.24 + sin(t * 0.3) * 0.05, 0.26)));
        col += vec3(1.0, 0.76, 0.46) * haze * (0.045 + 0.025 * sin(t * 1.4));
        col += vec3(0.28, 0.88, 1.0) * smoothstep(0.34, 0.0, length(mUV - vec2(0.84, 0.08))) * (0.05 + 0.025 * cos(t * 1.5));
      } else if (u_scene == 2) {
        // Live NLE Suite: pulsing audio waveforms + shimmering 4 color wheels + moving lime playhead
        float leftMon = sRect(mUV, vec2(0.015, 0.215), vec2(0.188, 0.365), 0.008);
        float phX = mix(0.022, 0.182, u_hover > 0.1 ? u_scrub : fract(t * 0.14));
        float playhead = smoothstep(0.0035, 0.0, abs(mUV.x - phX)) * leftMon;
        col += vec3(0.85, 0.95, 0.36) * playhead * 0.85;
        // Animated waveform shimmer across upper monitors
        float waveMon = max(sRect(mUV, vec2(0.23, 0.07), vec2(0.41, 0.24), 0.01), sRect(mUV, vec2(0.425, 0.095), vec2(0.565, 0.275), 0.01));
        float wavePulse = 0.5 + 0.5 * sin(mUV.x * 55.0 - t * 4.2);
        col += vec3(0.22, 0.88, 1.0) * waveMon * (0.04 + 0.055 * wavePulse);
        // 4 DaVinci color wheels glow
        float wheels = sRect(mUV, vec2(0.215, 0.295), vec2(0.338, 0.395), 0.012);
        col += vec3(0.55 + 0.35 * sin(t * 2.0), 0.85, 0.65 + 0.3 * cos(t * 1.7)) * wheels * 0.07;
        // Cool screen bounce onto Song's face/cap + warm desk lamp right
        col += vec3(0.25, 0.85, 1.0) * sEll(mUV, vec2(0.62, 0.24), vec2(0.13, 0.16)) * (0.03 + 0.02 * sin(t * 2.5));
        col += vec3(1.0, 0.72, 0.36) * smoothstep(0.22, 0.0, length(mUV - vec2(0.885, 0.34))) * (0.06 + 0.03 * sin(t * 1.6));
      } else if (u_scene == 3) {
        // Floating Cyan Hologram Scanline + Fingertip Spark + Rim Glow
        float holoBox = sRect(mUV, vec2(0.325, 0.145), vec2(0.480, 0.475), 0.016);
        float scanY = mix(0.15, 0.47, fract(t * 0.32));
        float scanBar = smoothstep(0.032, 0.0, abs(mUV.y - scanY)) * holoBox;
        float fineScan = 0.5 + 0.5 * sin(mUV.y * 280.0 - t * 8.0);
        col += vec3(0.30, 0.94, 1.0) * (scanBar * 0.34 + holoBox * (0.04 + 0.035 * fineScan));
        // Glowing fingertip contact point
        float tip = smoothstep(0.026, 0.0, length((mUV - vec2(0.477, 0.338)) * vec2(1.7778, 1.0)));
        col += vec3(0.55, 0.98, 1.0) * tip * (0.35 + 0.25 * sin(t * 5.0));
      } else if (u_scene == 4) {
        // Low Rig: Twin 3200K warm studio Fresnel lights breathing + lens highlight
        float fL = smoothstep(0.24, 0.0, length(mUV - vec2(0.24, 0.12)));
        float fR = smoothstep(0.24, 0.0, length(mUV - vec2(0.79, 0.08)));
        col += vec3(1.0, 0.76, 0.45) * (fL * (0.06 + 0.03 * sin(t * 1.8)) + fR * (0.05 + 0.025 * cos(t * 1.5)));
        float lensFlare = smoothstep(0.065, 0.0, length((mUV - vec2(0.338, 0.495)) * vec2(1.7778, 1.0)));
        col += vec3(0.95, 0.80, 0.52) * lensFlare * (0.08 + 0.06 * sin(t * 2.2));
      } else {
        // Portrait: Soft animated warm-gold & cyan bokeh shimmer in background + gentle rim breath
        float bgMask = 1.0 - smoothstep(0.35, 0.72, depth);
        float b1 = smoothstep(0.08, 0.01, length(mUV - vec2(0.26 + sin(t * 0.42) * 0.03, 0.32 + cos(t * 0.35) * 0.03)));
        float b2 = smoothstep(0.09, 0.01, length(mUV - vec2(0.76 + cos(t * 0.38) * 0.03, 0.44 + sin(t * 0.45) * 0.03)));
        float b3 = smoothstep(0.07, 0.01, length(mUV - vec2(0.70 + sin(t * 0.50) * 0.025, 0.22 + cos(t * 0.40) * 0.025)));
        col += (vec3(1.0, 0.76, 0.42) * (b1 + b2) * 0.14 + vec3(0.32, 0.90, 1.0) * b3 * 0.16) * bgMask;
      }

      // 6. Subtle Floating Cinema Studio Dust Motes (Unified across all 6 scenes)
      vec2 grid = mUV * vec2(18.0, 10.0);
      grid.y += t * 0.22;
      grid.x += sin(t * 0.35 + floor(grid.y)) * 0.18;
      vec2 cell = floor(grid), f = fract(grid);
      float rnd = hash21(cell);
      if (rnd > 0.84) {
        vec2 pt = vec2(fract(rnd * 37.3), fract(rnd * 91.7));
        float dMote = length(f - pt);
        float tw = 0.5 + 0.5 * sin(t * (2.0 + rnd * 3.0) + rnd * 20.0);
        float mote = smoothstep(0.075, 0.012, dMote) * tw * 0.24;
        col += mix(vec3(1.0, 0.82, 0.56), vec3(0.48, 0.94, 1.0), step(0.92, rnd)) * mote;
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error("[studio-3d-engine] Shader error:", gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  function createProgram(gl) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, VS);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error("[studio-3d-engine] Link error:", gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  window.createStudio3DScene = function createStudio3DScene(canvas, opts = {}) {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gl = canvas.getContext("webgl", { antialias: true, alpha: false, preserveDrawingBuffer: Boolean(opts.preserveDrawingBuffer) });
    if (!gl) return null;
    const prog = createProgram(gl);
    if (!prog) return null;

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const locPos = gl.getAttribLocation(prog, "a_pos");

    const U = {
      tex:    gl.getUniformLocation(prog, "u_tex"),
      scene:  gl.getUniformLocation(prog, "u_scene"),
      t:      gl.getUniformLocation(prog, "u_t"),
      mouse:  gl.getUniformLocation(prog, "u_mouse"),
      res:    gl.getUniformLocation(prog, "u_res"),
      crop:   gl.getUniformLocation(prog, "u_crop"),
      posX:   gl.getUniformLocation(prog, "u_posX"),
      pulse:  gl.getUniformLocation(prog, "u_pulse"),
      scrub:  gl.getUniformLocation(prog, "u_scrub"),
      glint:  gl.getUniformLocation(prog, "u_glint"),
      hover:  gl.getUniformLocation(prog, "u_hover")
    };

    const texMap = new Map();
    function getOrUploadTex(key) {
      if (texMap.has(key)) return texMap.get(key);
      const cfg = SCENES[key] || SCENES.pelicase;
      const entry = { tex: null, ready: false };
      texMap.set(key, entry);
      loadSceneImage(cfg.img).then(im => {
        const tx = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tx);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        entry.tex = tx;
        entry.ready = true;
        drawOnce();
      }).catch(() => {});
      return entry;
    }

    let sceneKey = opts.scene && SCENES[opts.scene] ? opts.scene : "pelicase";
    let active = opts.active !== false;
    let visible = true;
    let mx = 0, my = 0, smx = 0, smy = 0;
    let hover = 0, targetHover = 0;
    let pulse = 0, pulseV = 0;
    let scrub = 0.25, glint = 0, lastGlint = -2.5;
    const t0 = performance.now() - Math.random() * 4000;
    const dpr = Math.min(devicePixelRatio || 1, 2);

    getOrUploadTex(sceneKey);

    function syncSize() {
      const r = canvas.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      const w = Math.max(1, Math.round(r.width * dpr));
      const h = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }

    const ro = new ResizeObserver(() => { syncSize(); drawOnce(); });
    ro.observe(canvas);
    syncSize();

    const io = new IntersectionObserver(es => {
      es.forEach(e => { visible = e.isIntersecting; if (visible) drawOnce(); });
    }, { threshold: 0.02 });
    io.observe(canvas);

    function render(now) {
      const entry = getOrUploadTex(sceneKey);
      if (!entry.ready) return;
      syncSize();
      const cfg = SCENES[sceneKey];
      const t = reduce ? 0.0 : (now - t0) / 1000;

      smx += (mx - smx) * 0.09;
      smy += (my - smy) * 0.09;
      hover += (targetHover - hover) * 0.1;
      pulseV = (pulseV - pulse * 0.20) * 0.78;
      pulse += pulseV;

      if (!reduce) {
        if (glint > 0) {
          glint += 0.018;
          if (glint > 1.0) glint = 0.0;
        } else if (t - lastGlint > 5.2) {
          glint = 0.001;
          lastGlint = t;
        }
      }

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enableVertexAttribArray(locPos);
      gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, entry.tex);
      gl.uniform1i(U.tex, 0);
      gl.uniform1i(U.scene, cfg.id);
      gl.uniform1f(U.t, t);
      gl.uniform2f(U.mouse, smx, smy);
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform4f(U.crop, cfg.crop[0], cfg.crop[1], cfg.crop[2], cfg.crop[3]);
      gl.uniform1f(U.posX, opts.getPosX ? opts.getPosX() : 0.5);
      gl.uniform1f(U.pulse, pulse);
      gl.uniform1f(U.scrub, scrub);
      gl.uniform1f(U.glint, glint);
      gl.uniform1f(U.hover, hover);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function drawOnce() { render(performance.now()); }

    (function loop(now) {
      if (active && visible && !document.hidden) render(now);
      requestAnimationFrame(loop);
    })(performance.now());

    return {
      setScene(key) {
        if (!SCENES[key]) return;
        sceneKey = key;
        getOrUploadTex(key);
        glint = 0.001;
        pulseV = 0.22;
        drawOnce();
      },
      setMouse(x, y) { mx = x; my = y; },
      setHover(v) { targetHover = v ? 1 : 0; },
      setScrub(p) { scrub = p; },
      setActive(v) { active = Boolean(v); if (active) drawOnce(); },
      triggerPulse() { pulseV = 0.28; glint = 0.001; }
    };
  };
})();
