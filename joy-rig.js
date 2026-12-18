(function () {
  /**
   * Three.en · Song — Live2D / Spine-style Multi-Layer Hierarchical Puppet Rig
   * Zero background warping! Rigid studio + Pelicase plate underneath articulated
   * parent-child skeletal bones (Torso -> Head + Left/Right Legs + Gimbal Camera)
   * with Pixar overlapping action, volume-preserving squash-and-stretch, moving
   * contact shadows, dynamic sunglasses sheen, and 4 joyful choreography moods.
   */
  window.createJoyPelicaseRig = function createJoyPelicaseRig(canvas, opts = {}) {
    const ctx = canvas.getContext("2d");
    const base = opts.basePath || "media/rig/";
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const files = {
      bg: base + "bg.webp",
      cam: base + "cam.png",
      torso: base + "torso.png",
      legL: base + "leg-l.png",
      legR: base + "leg-r.png",
      head: base + "head.png"
    };

    const imgs = {};
    let loaded = 0;
    const total = Object.keys(files).length;
    let ready = false;
    for (const [k, src] of Object.entries(files)) {
      const im = new Image();
      im.onload = () => { if (++loaded === total) ready = true; };
      im.onerror = () => {
        if (k === "bg" && src.endsWith(".webp")) im.src = base + "bg.png";
      };
      im.src = src;
      imgs[k] = im;
    }

    // Native rig reference dimensions (1024 x 576)
    const RW = 1024, RH = 576;
    // Joint pivots in normalized (0..1) rig space
    const PIV = {
      hip:   { x: 0.606 * RW, y: 0.598 * RH },
      neck:  { x: 0.606 * RW, y: 0.278 * RH },
      kneeL: { x: 0.484 * RW, y: 0.556 * RH },
      kneeR: { x: 0.566 * RW, y: 0.608 * RH },
      cam:   { x: 0.388 * RW, y: 0.562 * RH },
      lens:  { x: 0.336 * RW, y: 0.474 * RH }
    };

    // Joyful multi-mood state machine
    const MOODS = ["groove", "nod", "pose", "kick"];
    let moodIdx = 0;
    let moodTime = 0;
    let manualMood = null;

    // Spring-damped interaction state
    let targetMX = 0, targetMY = 0, mx = 0, my = 0;
    let joyPop = 0, joyPopV = 0;
    let nodImpulse = 0, nodVel = 0;
    let kickImpulse = 0, kickVel = 0;
    let glint = 0, lastAutoGlint = 0;
    let shutterFlash = 0;
    let active = true;

    const sparkles = [];
    const dust = Array.from({ length: 28 }, () => ({
      x: Math.random(), y: Math.random(),
      r: 0.9 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 0.00024,
      vy: -0.00014 - Math.random() * 0.00028,
      a: 0.16 + Math.random() * 0.36
    }));

    function spawnJoySparkles(nx = 0.63, ny = 0.12, n = 6) {
      if (reduce) return;
      for (let i = 0; i < n; i++) {
        sparkles.push({
          x: (nx + (Math.random() - 0.5) * 0.16) * RW,
          y: (ny + (Math.random() - 0.5) * 0.08) * RH,
          vx: (Math.random() - 0.5) * 1.4,
          vy: -0.9 - Math.random() * 1.6,
          size: 4 + Math.random() * 5,
          life: 1,
          sym: Math.random() > 0.45 ? "✦" : "♪",
          col: Math.random() > 0.4 ? "#d8f35c" : "#6fe9ff"
        });
      }
    }

    // Smooth Pixar easing helpers (zero jagged V-cusps!)
    const smoothPulse = x => {
      // Smooth bell-shaped upbeat bounce [0..1]
      const s = 0.5 - 0.5 * Math.cos(x);
      return s * s * (3 - 2 * s);
    };
    const doubleNodCurve = p => {
      // Two crisp joyful upbeat nods across p in [0..1]
      if (p < 0 || p > 1) return 0;
      const n1 = Math.exp(-Math.pow((p - 0.25) / 0.11, 2));
      const n2 = Math.exp(-Math.pow((p - 0.58) / 0.11, 2));
      return n1 + n2 * 0.85;
    };

    function drawSunglassesGlint(g) {
      if (glint <= 0 || glint >= 1) return;
      const alpha = Math.sin(glint * Math.PI) * 0.85;
      ctx.save();
      // Clip tightly to the two dark lenses in head local space
      ctx.beginPath();
      ctx.ellipse(0.575 * RW, 0.193 * RH, 0.023 * RW, 0.028 * RH, -0.14, 0, Math.PI * 2);
      ctx.ellipse(0.625 * RW, 0.179 * RH, 0.024 * RW, 0.030 * RH, -0.14, 0, Math.PI * 2);
      ctx.clip();

      const sx = (0.53 + glint * 0.15) * RW;
      const sy = 0.185 * RH;
      const grad = ctx.createLinearGradient(sx - 28, sy - 22, sx + 28, sy + 22);
      grad.addColorStop(0, "rgba(180,248,255,0)");
      grad.addColorStop(0.5, `rgba(215,252,255,${alpha})`);
      grad.addColorStop(1, "rgba(180,248,255,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0.54 * RW, 0.14 * RH, 0.12 * RW, 0.10 * RH);
      ctx.restore();
    }

    let lastTime = performance.now();
    const startTime = lastTime;

    function render(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (ready && active && !document.hidden) {
        const t = reduce ? 0 : (now - startTime) / 1000;

        // Smooth mouse spring
        mx += (targetMX - mx) * Math.min(1, dt * 7.5);
        my += (targetMY - my) * Math.min(1, dt * 7.5);

        // Spring impulses
        joyPopV = (joyPopV - joyPop * 180 * dt) * Math.pow(0.06, dt);
        joyPop += joyPopV * dt;
        nodVel = (nodVel - nodImpulse * 160 * dt) * Math.pow(0.05, dt);
        nodImpulse += nodVel * dt;
        kickVel = (kickVel - kickImpulse * 140 * dt) * Math.pow(0.07, dt);
        kickImpulse += kickVel * dt;
        shutterFlash *= Math.pow(0.015, dt);

        // Auto mood progression every 4.2s
        if (!reduce) {
          moodTime += dt;
          if (!manualMood && moodTime > 4.2) {
            moodTime = 0;
            moodIdx = (moodIdx + 1) % MOODS.length;
            if (MOODS[moodIdx] === "nod") {
              glint = 0.001;
              spawnJoySparkles(0.64, 0.11, 5);
            }
          }
          if (glint > 0) { glint += dt * 1.15; if (glint >= 1) glint = 0; }
          else if (t - lastAutoGlint > 5.0) { glint = 0.001; lastAutoGlint = t; }
        }

        const mood = manualMood || MOODS[moodIdx];
        // Smooth blend weights for each joyful choreography mood
        const isNod  = mood === "nod"  ? 1 : 0;
        const isPose = mood === "pose" ? 1 : 0;
        const isKick = mood === "kick" ? 1 : 0;

        // Upbeat joyful rhythm (~112 BPM -> 1.86 Hz, silky smooth cosine!)
        const w = t * 1.86 * Math.PI * 2;
        const halfW = w * 0.5;
        const nodP = isNod ? doubleNodCurve((moodTime % 2.2) / 1.45) : 0;

        // ===== BONE KINEMATICS =====
        // 1) Torso: joyful UPWARD bounce (lifts cheerfully on beat — NEVER sighs!) + subtle volume-preserving squash & stretch
        const upBeat = reduce ? 0 : smoothPulse(w);
        const torsoBounceY = -upBeat * 5.2 - Math.max(0, joyPop) * 14;
        const torsoSwayRot = reduce ? 0 : (Math.sin(halfW) * 0.036 + mx * 0.028 + (isPose ? -0.042 : 0));
        const squashY = 1 + upBeat * 0.014 + joyPop * 0.04;
        const squashX = 1 - upBeat * 0.008 - joyPop * 0.022;

        // 2) Head (Child of Torso -> 90ms overlapping-action follow-through!)
        const upBeatLag = reduce ? 0 : smoothPulse(w - 0.55);
        const headNodY = -upBeatLag * 3.8 + nodP * 8.5 + nodImpulse * 14 - Math.max(0, joyPop) * 6;
        const headTilt = reduce ? 0 : (
          Math.sin(halfW - 0.45) * 0.075
          - mx * 0.085
          + (isPose ? 0.085 : 0)
          + nodP * 0.065
          + nodImpulse * 0.11
        );
        const headShiftX = mx * 5.5;
        const headShiftY = my * 4.2 + headNodY;

        // 3) Left & Right Lower Legs (Alternating cheerful Panda AJ1 foot swings in front of the rigid Pelicase!)
        const kickAmp = isKick ? 1.55 : 1.0;
        const legLRot = reduce ? 0 : (Math.sin(w * 0.5) * 0.14 * kickAmp + kickImpulse * 0.24 + joyPop * 0.16);
        const legRRot = reduce ? 0 : (Math.sin(w * 0.5 + Math.PI * 0.88) * 0.13 * kickAmp - kickImpulse * 0.20 - joyPop * 0.12);

        // 4) Gimbal Cinema Camera (Smooth servo-stabilized pan/pitch tracking the viewer!)
        const camRot = reduce ? 0 : (Math.sin(halfW + 0.9) * 0.042 + my * 0.085 + (isPose ? -0.065 : 0) - shutterFlash * 0.07);
        const camShiftX = mx * 5.5;
        const camShiftY = -upBeat * 1.4;

        // ===== COVER-FIT PROJECTION TO CANVAS =====
        const cw = canvas.width, ch = canvas.height;
        const s = Math.max(cw / RW, ch / RH) * 1.022;
        const ox = (cw - RW * s) * (opts.posX != null ? opts.posX : 0.5);
        const oy = (ch - RH * s) * (opts.posY != null ? opts.posY : 0.14);

        ctx.save();
        ctx.clearRect(0, 0, cw, ch);
        ctx.translate(ox, oy);
        ctx.scale(s, s);

        // --- LAYER 0: 100% RIGID STUDIO & PELICASE BACKGROUND (subtle camera parallax, ZERO jelly warp!) ---
        ctx.save();
        ctx.translate(-mx * 6, -my * 4);
        ctx.drawImage(imgs.bg, 0, 0, RW, RH);

        // Soft animated volumetric cyan spotlight beam from top-right
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const bAng = 0.72 + Math.sin(t * 0.85) * 0.035 + mx * 0.04;
        ctx.translate(0.855 * RW, 0.045 * RH);
        ctx.rotate(bAng);
        const bgGrad = ctx.createLinearGradient(0, 0, 0, 0.64 * RH);
        bgGrad.addColorStop(0, "rgba(110,238,255,0.24)");
        bgGrad.addColorStop(0.55, "rgba(92,238,255,0.07)");
        bgGrad.addColorStop(1, "rgba(92,238,255,0)");
        ctx.fillStyle = bgGrad;
        ctx.beginPath();
        ctx.moveTo(-12, 0); ctx.lineTo(12, 0);
        ctx.lineTo(135, 0.64 * RH); ctx.lineTo(-135, 0.64 * RH);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.restore();

        // --- LAYER 1: GIMBAL CINEMA CAMERA (clean mechanical rotation around yoke pivot) ---
        ctx.save();
        ctx.translate(mx * 3 + camShiftX, my * 2 + camShiftY);
        ctx.translate(PIV.cam.x, PIV.cam.y);
        ctx.rotate(camRot);
        ctx.translate(-PIV.cam.x, -PIV.cam.y);
        ctx.drawImage(imgs.cam, 0, 0, RW, RH);

        // Crisp rotating cyan AF focus ring right inside the lens barrel
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.translate(PIV.lens.x, PIV.lens.y);
        ctx.rotate(t * (0.9 + (isPose ? 1.5 : 0)));
        const lr = 24 + Math.sin(t * 3.0) * 1.6 + shutterFlash * 7;
        ctx.strokeStyle = shutterFlash > 0.15 ? "rgba(216,243,92,0.92)" : "rgba(110,238,255,0.55)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.arc(0, 0, lr, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();

        // Tiny blinking REC tally dot on camera body
        ctx.beginPath();
        ctx.arc(0.416 * RW, 0.432 * RH, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,59,48,${0.4 + 0.6 * Math.sin(t * 5.0)})`;
        ctx.fill();
        ctx.restore();

        // --- LAYER 2..5: SONG HIERARCHICAL SKELETON (Torso -> Legs + Head) ---
        ctx.save();
        ctx.translate(mx * 4, my * 2.5);

        // Dynamic soft contact shadows cast onto the solid Pelicase behind his swinging legs
        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.filter = "blur(8px)";
        ctx.beginPath();
        ctx.ellipse((0.465 - legLRot * 0.14) * RW, 0.77 * RH, 32, 62, legLRot * 0.7, 0, Math.PI * 2);
        ctx.ellipse((0.548 - legRRot * 0.14) * RW, 0.81 * RH, 34, 68, legRRot * 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Apply Parent Torso Transform at Hip Pivot
        ctx.translate(PIV.hip.x, PIV.hip.y + torsoBounceY);
        ctx.rotate(torsoSwayRot);
        ctx.scale(squashX, squashY);
        ctx.translate(-PIV.hip.x, -PIV.hip.y);

        // 2a) Left Lower Leg + Left AJ1 Shoe (child of hip/torso, rotates cleanly around kneeL)
        ctx.save();
        ctx.translate(PIV.kneeL.x, PIV.kneeL.y);
        ctx.rotate(legLRot);
        ctx.translate(-PIV.kneeL.x, -PIV.kneeL.y);
        ctx.drawImage(imgs.legL, 0, 0, RW, RH);
        ctx.restore();

        // 2b) Right Lower Leg + Right AJ1 Shoe (child of hip/torso, rotates cleanly around kneeR)
        ctx.save();
        ctx.translate(PIV.kneeR.x, PIV.kneeR.y);
        ctx.rotate(legRRot);
        ctx.translate(-PIV.kneeR.x, -PIV.kneeR.y);
        ctx.drawImage(imgs.legR, 0, 0, RW, RH);
        ctx.restore();

        // 2c) Torso + Arms + Watch + Backpack
        ctx.drawImage(imgs.torso, 0, 0, RW, RH);

        // Subtle soft neck drop-shadow under chin
        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,0.28)";
        ctx.filter = "blur(5px)";
        ctx.beginPath();
        ctx.ellipse(PIV.neck.x + headShiftX * 0.4, PIV.neck.y + 8 + headShiftY * 0.3, 24, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 2d) Head + White Cap + Sunglasses (child of Torso with Pixar overlapping-action lag!)
        ctx.save();
        ctx.translate(PIV.neck.x + headShiftX, PIV.neck.y + headShiftY);
        ctx.rotate(headTilt);
        ctx.translate(-PIV.neck.x, -PIV.neck.y);
        ctx.drawImage(imgs.head, 0, 0, RW, RH);
        drawSunglassesGlint(glint);
        ctx.restore();

        ctx.restore(); // end Song Skeleton

        // --- LAYER 6: AMBIENT STUDIO DUST & JOYFUL SPARKLES ---
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        for (const p of dust) {
          if (!reduce) { p.x = (p.x + p.vx + 1) % 1; p.y = (p.y + p.vy + 1) % 1; }
          ctx.beginPath();
          ctx.arc(p.x * RW, p.y * RH, p.r, 0, Math.PI * 2);
          ctx.fillStyle = p.x < 0.45 ? `rgba(255,212,148,${p.a})` : `rgba(115,238,255,${p.a})`;
          ctx.fill();
        }
        for (let i = sparkles.length - 1; i >= 0; i--) {
          const sp = sparkles[i];
          sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.025; sp.life -= 0.018;
          if (sp.life <= 0) { sparkles.splice(i, 1); continue; }
          ctx.globalAlpha = sp.life;
          ctx.fillStyle = sp.col;
          ctx.font = `700 ${Math.round(sp.size * 2.2)}px sans-serif`;
          ctx.fillText(sp.sym, sp.x, sp.y);
        }
        ctx.globalAlpha = 1;
        if (shutterFlash > 0.02) {
          ctx.fillStyle = `rgba(220,250,255,${shutterFlash * 0.22})`;
          ctx.fillRect(0, 0, RW, RH);
        }
        ctx.restore();

        ctx.restore(); // end cover projection
      }
      requestAnimationFrame(render);
    }
    requestAnimationFrame(render);

    return {
      setMouse(nx, ny) { targetMX = nx; targetMY = ny; },
      setActive(v) { active = Boolean(v); },
      setMood(m) {
        manualMood = m === "auto" ? null : m;
        moodTime = 0;
        if (m === "nod") { nodVel = 2.6; glint = 0.001; spawnJoySparkles(0.64, 0.11, 7); }
        else if (m === "kick") { kickVel = 3.2; joyPopV = 2.2; spawnJoySparkles(0.50, 0.80, 6); }
        else if (m === "pose") { shutterFlash = 0.9; glint = 0.001; }
      },
      triggerJoy(nx, ny) {
        joyPopV = 3.2;
        nodVel = 2.4;
        kickVel = 2.6;
        glint = 0.001;
        shutterFlash = 0.7;
        spawnJoySparkles(nx != null ? nx : 0.63, ny != null ? ny : 0.14, 8);
      },
      triggerGlint() { glint = 0.001; }
    };
  };
})();
