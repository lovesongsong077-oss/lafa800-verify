(function () {
  /**
   * Three.en · Song — Self-Contained Joyful Pelicase Motion Engine
   * Extracts clean FG character + Gimbal Camera and reconstructs rigid unwarped BG
   * directly from media/pelicase-ref.webp, then animates at 60fps via 2-pass WebGL
   * (zero jelly background, zero sneaker stretch, upbeat cheerful expressions & groove).
   */
  window.createJoyPelicase = function createJoyPelicase(glCanvas, opts = {}) {
    const imgUrl = opts.imgUrl || "media/pelicase-ref.webp";
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gl = glCanvas.getContext("webgl", { antialias: true, alpha: false, preserveDrawingBuffer: true });
    if (!gl) return null;

    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const smoothstep = (e0, e1, x) => {
      const t = clamp((x - e0) / (e1 - e0), 0, 1);
      return t * t * (3 - 2 * t);
    };
    function polySD(px, py, poly) {
      let inside = false, minD2 = 1e9;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
        if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi + 1e-6) + xi)) inside = !inside;
        const dx = xj - xi, dy = yj - yi, len2 = dx * dx + dy * dy + 1e-6;
        const t = clamp(((px - xi) * dx + (py - yi) * dy) / len2, 0, 1);
        const cx = xi + t * dx - px, cy = yi + t * dy - py;
        const d2 = cx * cx + cy * cy;
        if (d2 < minD2) minD2 = d2;
      }
      const d = Math.sqrt(minD2);
      return inside ? d : -d;
    }

    function buildCleanLayers(img) {
      const W = img.naturalWidth || img.width;
      const H = img.naturalHeight || img.height;
      const srcCv = document.createElement("canvas");
      srcCv.width = W; srcCv.height = H;
      const sCtx = srcCv.getContext("2d");
      sCtx.drawImage(img, 0, 0, W, H);
      const src = sCtx.getImageData(0, 0, W, H).data;

      const charPoly = [
        [0.596,0.028],[0.634,0.042],[0.658,0.085],[0.662,0.148],[0.671,0.168],[0.668,0.212],
        [0.648,0.232],[0.638,0.254],[0.684,0.270],[0.715,0.320],[0.739,0.440],[0.737,0.550],
        [0.714,0.580],[0.708,0.652],[0.688,0.664],[0.670,0.656],[0.664,0.602],[0.618,0.602],
        [0.596,0.602],[0.580,0.720],[0.566,0.822],[0.568,0.938],[0.534,0.972],[0.470,0.970],
        [0.469,0.934],[0.515,0.840],[0.522,0.800],[0.534,0.690],[0.540,0.592],[0.512,0.590],
        [0.504,0.680],[0.492,0.805],[0.493,0.868],[0.440,0.880],[0.382,0.873],[0.382,0.838],
        [0.436,0.768],[0.448,0.650],[0.456,0.532],[0.495,0.502],[0.535,0.415],[0.538,0.365],
        [0.562,0.295],[0.570,0.268],[0.553,0.232],[0.544,0.195],[0.535,0.165],[0.536,0.115],[0.560,0.055]
      ];
      const camPoly = [
        [0.380,0.358],[0.418,0.358],[0.436,0.392],[0.454,0.402],[0.448,0.442],[0.438,0.472],
        [0.454,0.514],[0.442,0.545],[0.406,0.558],[0.324,0.562],[0.314,0.518],[0.298,0.474],
        [0.300,0.422],[0.328,0.412],[0.356,0.416],[0.370,0.395]
      ];

      const fgCv = document.createElement("canvas"); fgCv.width = W; fgCv.height = H;
      const fgCtx = fgCv.getContext("2d"), fgImg = fgCtx.createImageData(W, H), fg = fgImg.data;
      const bgCv = document.createElement("canvas"); bgCv.width = W; bgCv.height = H;
      const bgCtx = bgCv.getContext("2d"), bgImg = bgCtx.createImageData(W, H), bg = bgImg.data;
      bg.set(src);

      const maskSD = new Float32Array(W * H);
      const rowXL = new Int32Array(H).fill(-1);
      const rowXR = new Int32Array(H).fill(-1);

      for (let y = 0; y < H; y++) {
        const v = y / H;
        for (let x = 0; x < W; x++) {
          const u = x / W;
          const sd = Math.max(polySD(u, v, charPoly), polySD(u, v, camPoly)) * W;
          const p = y * W + x;
          maskSD[p] = sd;
          let a = smoothstep(-1.6, 1.8, sd);
          if (a > 0.002) {
            const i = p * 4;
            const r = src[i], g = src[i + 1], b = src[i + 2];
            if (sd < 10 && r < 22 && g < 48 && b < 70 && (b - r) > 4) a *= smoothstep(0.25, 0.92, clamp(sd / 10, 0, 1));
            fg[i] = r; fg[i + 1] = g; fg[i + 2] = b; fg[i + 3] = (a * 255) | 0;
          }
          if (sd > -4) { if (rowXL[y] === -1) rowXL[y] = x; rowXR[y] = x; }
        }
      }

      const inpaintMask = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) {
        const v = y / H;
        const xL = Math.max(2, (rowXL[y] !== -1 ? rowXL[y] : Math.floor(0.4 * W)) - 6);
        const xR = Math.min(W - 3, (rowXR[y] !== -1 ? rowXR[y] : Math.floor(0.75 * W)) + 6);
        const span = Math.max(1, xR - xL);
        for (let x = 0; x < W; x++) {
          const p = y * W + x, sd = maskSD[p];
          if (sd < -3.5) continue;
          const u = x / W, blend = smoothstep(-3.5, 4.5, sd), i = p * 4;
          let rn = 0, gn = 0, bn = 0;
          if (v >= 0.598 && v <= 0.942 && u >= 0.422 && u <= 0.722) {
            const srcU = v < 0.665 ? 0.718 + ((u * 4.0) % 0.022) : 0.616 + ((u * 4.0) % 0.030);
            const sx = clamp((srcU * W) | 0, 0, W - 1), si = (y * W + sx) * 4;
            const shade = 0.88 + 0.12 * clamp((u - 0.42) / 0.30, 0, 1);
            rn = src[si] * shade; gn = src[si + 1] * shade; bn = src[si + 2] * shade;
          } else if (v > 0.87) {
            const sx = u < 0.54 ? (0.315 * W) | 0 : (0.835 * W) | 0, si = (y * W + sx) * 4;
            rn = src[si]; gn = src[si + 1]; bn = src[si + 2];
          } else {
            const t = clamp((x - xL) / span, 0, 1), st = t * t * (3 - 2 * t);
            const iL = (y * W + xL) * 4, iR = (y * W + xR) * 4;
            rn = src[iL] * (1 - st) + src[iR] * st;
            gn = src[iL + 1] * (1 - st) + src[iR + 1] * st;
            bn = src[iL + 2] * (1 - st) + src[iR + 2] * st;
            inpaintMask[p] = 1;
          }
          bg[i] = clamp(bg[i] * (1 - blend) + rn * blend, 0, 255) | 0;
          bg[i + 1] = clamp(bg[i + 1] * (1 - blend) + gn * blend, 0, 255) | 0;
          bg[i + 2] = clamp(bg[i + 2] * (1 - blend) + bn * blend, 0, 255) | 0;
        }
      }

      for (let pass = 0; pass < 2; pass++) {
        const tmp = new Uint8ClampedArray(bg);
        for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
          if (!inpaintMask[y * W + x]) continue;
          let rs = 0, gs = 0, bs = 0, c = 0;
          for (let dy = -2; dy <= 2; dy += 2) for (let dx = -2; dx <= 2; dx += 2) {
            const si = ((y + dy) * W + (x + dx)) * 4;
            rs += tmp[si]; gs += tmp[si + 1]; bs += tmp[si + 2]; c++;
          }
          const di = (y * W + x) * 4;
          bg[di] = rs / c; bg[di + 1] = gs / c; bg[di + 2] = bs / c;
        }
      }
      fgCtx.putImageData(fgImg, 0, 0); bgCtx.putImageData(bgImg, 0, 0);
      return { bgCv, fgCv };
    }

    const vsBG = `
      attribute vec2 a_uv; varying vec2 v_uv;
      uniform vec2 u_mouse; uniform float u_pop; uniform vec2 u_cov; uniform float u_shiftX;
      void main() {
        v_uv = a_uv + u_mouse * 0.005;
        vec2 clip = vec2(((a_uv.x - 0.5) * 2.0 + u_shiftX), (0.5 - a_uv.y) * 2.0) * u_cov * (1.022 + u_pop * 0.015);
        gl_Position = vec4(clip, 0.0, 1.0);
      }
    `;
    const fsBG = `
      precision highp float; varying vec2 v_uv;
      uniform sampler2D u_bg; uniform float u_t;
      void main() {
        vec4 col = texture2D(u_bg, clamp(v_uv, 0.0, 1.0));
        float warmL = smoothstep(0.25, 0.0, length((v_uv - vec2(0.175, 0.27)) * vec2(1.1, 0.9)));
        col.rgb += vec3(1.0, 0.74, 0.42) * warmL * (0.06 + 0.035 * sin(u_t * 2.6));
        float cyanR = smoothstep(0.32, 0.0, length((v_uv - vec2(0.85, 0.06)) * vec2(1.0, 1.1)));
        col.rgb += vec3(0.32, 0.88, 1.0) * cyanR * (0.06 + 0.035 * cos(u_t * 2.1));
        gl_FragColor = col;
      }
    `;
    const vsFG = `
      attribute vec2 a_uv; varying vec2 v_uv;
      uniform float u_t; uniform vec2 u_mouse; uniform float u_pop; uniform float u_nod;
      uniform float u_kick; uniform float u_pose; uniform vec2 u_cov; uniform float u_shiftX;

      float mEll(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return smoothstep(1.0, 0.45, dot(d, d)); }
      float mCap(vec2 p, vec2 a, vec2 b, float r0, float r1) {
        vec2 pa = p - a, ba = b - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        return smoothstep(r1, r0, length((pa - ba * h) * vec2(1.7778, 1.0)));
      }
      vec2 rot(vec2 p, vec2 pv, float a) {
        float s = sin(a), c = cos(a); p -= pv;
        return vec2(p.x * c - p.y * s, p.x * s + p.y * c) + pv;
      }

      void main() {
        v_uv = a_uv; vec2 uv = a_uv;
        float w = u_t * 2.0 * 6.28318, hw = w * 0.5;
        float s = 0.5 - 0.5 * cos(w), upBeat = s * s * (3.0 - 2.0 * s);
        float sLag = 0.5 - 0.5 * cos(w - 0.48), upLag = sLag * sLag * (3.0 - 2.0 * sLag);

        float freePin = 1.0 - mEll(uv, vec2(0.692, 0.614), vec2(0.055, 0.070)) * 0.94;
        float mTorso = mEll(uv, vec2(0.615, 0.425), vec2(0.165, 0.20)) * freePin;
        float torsoRot = sin(hw) * 0.052 + u_mouse.x * 0.036 - u_pose * 0.048;
        vec2 torsoDisp = (rot(uv, vec2(0.610, 0.595), torsoRot) - uv) + vec2(0.0, -upBeat * 0.012 - max(0.0, u_pop) * 0.025);

        float mHead = mCap(uv, vec2(0.602, 0.085), vec2(0.605, 0.245), 0.125, 0.175);
        float headTilt = sin(hw - 0.40) * 0.105 - u_mouse.x * 0.10 + u_pose * 0.095 + u_nod * 0.11;
        vec2 headDisp = (rot(uv, vec2(0.605, 0.282), headTilt) - uv) + vec2(u_mouse.x * 0.015, -upLag * 0.013 + u_nod * 0.024 + u_mouse.y * 0.012 - max(0.0, u_pop) * 0.015);

        float mMouthL = mEll(uv, vec2(0.587, 0.226), vec2(0.014, 0.012));
        float mMouthR = mEll(uv, vec2(0.616, 0.222), vec2(0.014, 0.012));
        float happySmile = 0.5 + 0.5 * upBeat + max(0.0, u_pop) * 1.4 + u_nod * 0.9;
        vec2 smileDisp = vec2(-0.0022, -0.0032) * mMouthL * happySmile + vec2(0.0022, -0.0032) * mMouthR * happySmile;
        vec2 browDisp = vec2(0.0, -0.0038 * (upLag + u_nod + max(0.0, u_pop))) * mEll(uv, vec2(0.595, 0.138), vec2(0.048, 0.018));

        float mLegL = max(mCap(uv, vec2(0.478, 0.595), vec2(0.464, 0.820), 0.068, 0.105), mCap(uv, vec2(0.405, 0.855), vec2(0.475, 0.855), 0.055, 0.090));
        float mLegR = max(mCap(uv, vec2(0.562, 0.640), vec2(0.542, 0.915), 0.068, 0.105), mCap(uv, vec2(0.490, 0.945), vec2(0.555, 0.945), 0.055, 0.090));
        float kAmp = 1.0 + u_kick * 0.65;
        vec2 legLDisp = rot(uv, vec2(0.484, 0.556), ((sin(hw) * 0.048 * kAmp) + u_pop * 0.055) * 2.9) - uv;
        vec2 legRDisp = rot(uv, vec2(0.564, 0.608), ((sin(hw + 2.9) * 0.036 * kAmp) - u_pop * 0.035) * 2.2) - uv;

        float mCam = mCap(uv, vec2(0.325, 0.475), vec2(0.420, 0.445), 0.115, 0.155);
        float camAng = sin(hw + 1.0) * 0.052 + u_mouse.y * 0.095 - u_pose * 0.075 - max(0.0, u_pop) * 0.08;
        vec2 camDisp = (rot(uv, vec2(0.388, 0.562), camAng) - uv) + vec2(u_mouse.x * 0.010, -upBeat * 0.004);

        vec2 finalUV = uv + torsoDisp * mTorso + headDisp * mHead + smileDisp + browDisp + legLDisp * mLegL + legRDisp * mLegR + camDisp * mCam;
        vec2 dispPos = uv - (finalUV - uv) + u_mouse * 0.009;
        vec2 clip = vec2(((dispPos.x - 0.5) * 2.0 + u_shiftX), (0.5 - dispPos.y) * 2.0) * u_cov * (1.022 + u_pop * 0.015);
        gl_Position = vec4(clip, 0.0, 1.0);
      }
    `;
    const fsFG = `
      precision highp float; varying vec2 v_uv;
      uniform sampler2D u_fg; uniform float u_glint; uniform float u_pop;
      void main() {
        vec4 col = texture2D(u_fg, clamp(v_uv, 0.0, 1.0));
        if (col.a < 0.01) discard;
        vec2 gL = (v_uv - vec2(0.575, 0.193)) / vec2(0.024, 0.028);
        vec2 gR = (v_uv - vec2(0.625, 0.179)) / vec2(0.025, 0.030);
        float inGlass = max(smoothstep(1.0, 0.35, dot(gL, gL)), smoothstep(1.0, 0.35, dot(gR, gR)));
        float sweep = sin((v_uv.x * 20.0 - v_uv.y * 11.0) - u_glint * 15.0);
        float band = smoothstep(0.75, 0.99, sweep) * inGlass * smoothstep(0.0, 0.12, u_glint) * smoothstep(1.0, 0.72, u_glint);
        col.rgb += vec3(0.76, 0.98, 1.0) * band * 0.85;
        float blush = smoothstep(0.038, 0.0, length(v_uv - vec2(0.570, 0.214))) + smoothstep(0.038, 0.0, length(v_uv - vec2(0.632, 0.200)));
        col.rgb += vec3(0.18, 0.06, 0.04) * blush * (0.35 + max(0.0, u_pop) * 0.8);
        gl_FragColor = col;
      }
    `;

    function mkProg(vs, fs) {
      const comp = (tp, s) => { const sh = gl.createShader(tp); gl.shaderSource(sh, s); gl.compileShader(sh); return sh; };
      const p = gl.createProgram();
      gl.attachShader(p, comp(gl.VERTEX_SHADER, vs)); gl.attachShader(p, comp(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p); return p;
    }
    const progBG = mkProg(vsBG, fsBG), progFG = mkProg(vsFG, fsFG);
    const NX = 64, NY = 36, verts = [], idx = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) verts.push(i / NX, j / NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i; idx.push(a, a + 1, a + NX + 1, a + 1, a + NX + 2, a + NX + 1);
    }
    const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

    function mkTex(cv) {
      const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      return tx;
    }

    let texBG = null, texFG = null, ready = false;
    const img = new Image();
    img.onload = () => {
      const { bgCv, fgCv } = buildCleanLayers(img);
      texBG = mkTex(bgCv); texFG = mkTex(fgCv); ready = true;
    };
    img.src = imgUrl;

    const MOODS = ["groove", "cheer", "nod", "pose"];
    let moodIdx = 0, moodT = 0, active = true;
    let mx = 0, my = 0, smx = 0, smy = 0, pop = 0, popV = 0, nod = 0, nodV = 0, kick = 0, pose = 0, glint = 0, lastGlint = 0;
    let lastNow = performance.now(), t0 = lastNow;

    function tick(now) {
      const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now;
      if (ready && active && !document.hidden) {
        const t = reduce ? 0 : (now - t0) / 1000;
        smx += (mx - smx) * 0.1; smy += (my - smy) * 0.1;
        popV = (popV - pop * 0.22) * 0.78; pop += popV;
        nodV = (nodV - nod * 0.20) * 0.78; nod += nodV;
        if (!reduce) {
          moodT += dt;
          if (moodT > 4.2) {
            moodT = 0; moodIdx = (moodIdx + 1) % MOODS.length;
            if (MOODS[moodIdx] === "nod") { nodV = 0.22; glint = 0.001; }
          }
          if (glint > 0) { glint += 0.024; if (glint > 1) glint = 0; }
          else if (t - lastGlint > 4.6) { glint = 0.001; lastGlint = t; }
        }
        const m = MOODS[moodIdx];
        kick += ((m === "cheer" ? 1 : 0) - kick) * 0.08;
        pose += ((m === "pose" ? 1 : 0) - pose) * 0.08;

        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
        const ca = glCanvas.width / Math.max(1, glCanvas.height), ia = 16 / 9;
        const covX = ca < ia ? ia / ca : 1.0;
        const covY = ca > ia ? ca / ia : 1.0;
        const posX = opts.getPosX ? opts.getPosX() : 0.5;
        const shiftX = covX > 1.0 ? -(posX - 0.5) * 2.0 * (1.0 - 1.0 / covX) : 0.0;

        gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        gl.useProgram(progBG);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        const lBG = gl.getAttribLocation(progBG, "a_uv");
        gl.enableVertexAttribArray(lBG); gl.vertexAttribPointer(lBG, 2, gl.FLOAT, false, 0, 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texBG);
        gl.uniform1i(gl.getUniformLocation(progBG, "u_bg"), 0);
        gl.uniform2f(gl.getUniformLocation(progBG, "u_mouse"), smx, smy);
        gl.uniform1f(gl.getUniformLocation(progBG, "u_t"), t);
        gl.uniform1f(gl.getUniformLocation(progBG, "u_pop"), pop);
        gl.uniform2f(gl.getUniformLocation(progBG, "u_cov"), covX, covY);
        gl.uniform1f(gl.getUniformLocation(progBG, "u_shiftX"), shiftX);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);

        gl.useProgram(progFG);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        const lFG = gl.getAttribLocation(progFG, "a_uv");
        gl.enableVertexAttribArray(lFG); gl.vertexAttribPointer(lFG, 2, gl.FLOAT, false, 0, 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texFG);
        gl.uniform1i(gl.getUniformLocation(progFG, "u_fg"), 0);
        gl.uniform1f(gl.getUniformLocation(progFG, "u_t"), t);
        gl.uniform2f(gl.getUniformLocation(progFG, "u_mouse"), smx, smy);
        gl.uniform1f(gl.getUniformLocation(progFG, "u_pop"), pop);
        gl.uniform1f(gl.getUniformLocation(progFG, "u_nod"), nod);
        gl.uniform1f(gl.getUniformLocation(progFG, "u_kick"), kick);
        gl.uniform1f(gl.getUniformLocation(progFG, "u_pose"), pose);
        gl.uniform1f(gl.getUniformLocation(progFG, "u_glint"), glint);
        gl.uniform2f(gl.getUniformLocation(progFG, "u_cov"), covX, covY);
        gl.uniform1f(gl.getUniformLocation(progFG, "u_shiftX"), shiftX);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    return {
      setMouse(x, y) { mx = x; my = y; },
      setActive(v) { active = Boolean(v); },
      triggerJoy() { popV = 0.34; nodV = 0.28; glint = 0.001; }
    };
  };
})();
