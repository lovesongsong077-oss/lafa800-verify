(function () {
  const D = window.THREE_EN_DATA;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canHover = matchMedia("(hover: hover) and (pointer: fine)").matches;
  let touchWatch = null;
  const safePlay = v => { const p = v.play(); if (p) p.catch(() => {}); };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const damp = (cur, target, speed, dt) => cur + (target - cur) * (1 - Math.exp(-speed * dt));
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  const hiDpr = Math.min(devicePixelRatio || 1, 2);

  /* ========== MASTER 60/120FPS FRAME-RATE-INDEPENDENT SCHEDULER ========== */
  const tiltItems = new Set();
  const magItems = new Set();
  const spotItems = new Set();
  let scrollDirty = true;
  let lastScrollY = -1;
  let maxScroll = 1, stmtTop = 0;
  let rectGen = 0;

  /* ========== 1. CURATED REAL ARCHIVE (TABS + LIGHTBOX) ========== */
  const archTabs = [
    { id: "reels", label: "视觉样片", items: () => [
      ...D.heroReels, ...D.featuredTrio, { title: "创意开箱 · 这些可都是上等货。", img: "assets/media/unboxing/poster.webp", video: "assets/videos/unboxing-film.mp4" },
      { title: "白衫与玉佩", img: "assets/media/portraits/white-blouse-and-jade/list.webp", hd: "assets/media/portraits/white-blouse-and-jade/large.webp" },
      { title: "牛仔裙装", img: "assets/media/portraits/denim-dress/list.webp", hd: "assets/media/portraits/denim-dress/large.webp" },
      { title: "看手机", img: "assets/media/portraits/looking-at-a-phone/list.webp", hd: "assets/media/portraits/looking-at-a-phone/large.webp" },
      { title: "鼓掌", img: "assets/media/portraits/clapping/list.webp", hd: "assets/media/portraits/clapping/large.webp" },
      { title: "两位女士", img: "assets/media/portraits/two-women/list.webp", hd: "assets/media/portraits/two-women/large.webp" }] },
    { id: "listed", label: "上市公司总裁与直播", items: () => D.works.filter(w => w.cat === "listed") },
    { id: "studio", label: "直播间搭建", items: () => D.works.filter(w => w.cat === "studio") },
    { id: "videos", label: "视频成片", items: () => D.works.filter(w => w.cat === "videos") },
    { id: "founder", label: "企业家IP", items: () => D.works.filter(w => w.cat === "founder") },
    { id: "portraits", label: "人像照片", items: () => D.works.filter(w => w.cat === "portraits") },
    { id: "onset", label: "现场花絮 BTS", items: () => [...D.onsetVideos, ...D.onsetPhotos] }
  ];
  let archActive = "reels", archExpanded = false;
  const archTabsEl = $("[data-arch-tabs]");
  const archGridEl = $("[data-arch-grid]");
  const archMoreBtn = $("[data-arch-more]");

  function renderArchTabs() {
    archTabsEl.innerHTML = archTabs.map(t =>
      `<button class="tag ${t.id === archActive ? "is-on" : ""}" data-tab="${t.id}">${t.label}</button>`
    ).join("");
    $$(".tag", archTabsEl).forEach(b => b.addEventListener("click", () => {
      archActive = b.dataset.tab;
      archExpanded = false;
      renderArchTabs();
      renderArchGrid();
    }));
  }

  function renderArchGrid() {
    const tab = archTabs.find(t => t.id === archActive) || archTabs[0];
    const all = tab.items();
    const showAll = archActive === "reels" || archExpanded;
    const list = showAll ? all : all.slice(0, 4);
    archGridEl.classList.toggle("is-reels", archActive === "reels");
    archGridEl.innerHTML = list.map(item => {
      const isVid = Boolean(item.video);
      const hd = item.hd || item.img;
      const openAttr = isVid
        ? `data-open-video="${item.video}" data-open-poster="${hd}"`
        : `data-open-img="${hd}"`;
      const srcsetAttr = item.hd ? `srcset="${item.img} 1x, ${item.hd} 2x"` : "";
      return `
        <article class="card arch-card" data-tilt ${isVid ? `data-hover-vid="${item.video}"` : ""}
          data-cursor-text="${isVid ? "PLAY" : "VIEW"}" ${openAttr} data-open-title="${item.title}">
          <div class="glare" aria-hidden="true"></div>
          <div class="media">
            <img src="${item.img}" ${srcsetAttr} alt="${item.title}" loading="lazy" decoding="async">
            ${isVid ? `<span class="play-pill">▶ PLAY</span>` : ""}
          </div>
          <span class="badge">↗</span>
          <div class="arch-cap"><h4>${item.title}</h4></div>
        </article>`;
    }).join("");
    bindInteractiveCards(archGridEl);
    if (touchWatch) touchWatch(archGridEl);
    const foot = archMoreBtn.parentElement;
    if (archActive === "reels" || all.length <= 4) foot.classList.add("is-hidden");
    else {
      foot.classList.remove("is-hidden");
      archMoreBtn.textContent = archExpanded ? "收起 ↑" : `展开全部 ${all.length} 项 ↓`;
    }
    cacheLayoutMetrics();
  }
  archMoreBtn.addEventListener("click", () => { archExpanded = !archExpanded; renderArchGrid(); });

  $$("[data-jump-tab]").forEach(el => el.addEventListener("click", () => {
    archActive = el.dataset.jumpTab;
    archExpanded = true;
    renderArchTabs();
    renderArchGrid();
  }));

  /* Accounts: 5 Founder IPs + 22 Apparel Marquee + 10 Courses + 22 Tools */
  $("[data-ip-grid]").innerHTML = D.founderAccounts.map(a => `
    <div class="ip-card reveal">
      <div class="ip-no">${a.no}</div>
      <div class="ip-name">${a.name}</div>
      <div class="ip-fans">${a.fans}<small>FOLLOWERS</small></div>
    </div>`).join("");

  const mqHtml = D.apparelAccounts.map(a =>
    `<span class="mq-pill ${a.hot ? "is-hot" : ""}">${a.name} <b>${a.fans}</b></span>`
  ).join("");
  $("[data-apparel-marquee]").innerHTML = mqHtml + mqHtml;

  $("[data-course-pills]").innerHTML = D.courses.map(c => `<span>${c}</span>`).join("");

  $("[data-tools]").innerHTML = D.tools.map(t => {
    const n = D.toolNames[t] || t.toUpperCase();
    return `<span class="tool-ico" title="${n}"><img src="assets/static/tools/${t}.svg" alt="${t}" loading="lazy"><em>${n}</em></span>`;
  }).join("");

  /* Bilingual toggle. The dictionary translates tagged UI strings; D.enMap then
     translates every other Chinese string in the DOM (including cards rendered
     later), so the EN view contains no Chinese at all. ZH restores the original. */
  let lang = "zh";
  const MAP = D.enMap || {};
  const KEYS = Object.keys(MAP).sort((a, b) => b.length - a.length);
  const ATTRS = ["placeholder", "title", "aria-label", "alt", "data-cursor-text", "data-open-title", "data-tag", "value"];
  const hasHan = s => /[\u4e00-\u9fff]/.test(String(s));
  const tr = s => {
    let out = String(s);
    for (const k of KEYS) if (out.indexOf(k) >= 0) out = out.split(k).join(MAP[k]);
    return out;
  };
  const textOrig = new Map(), attrOrig = new WeakMap();
  const stmtWords = $(".stmt-words"), stmtHTML = stmtWords ? stmtWords.innerHTML : "";
  const langBtn = $("[data-lang-toggle]"), docTitle = document.title;
  const descEl = $('meta[name="description"]'), descOrig = descEl ? descEl.content : "";
  const save = (n, v) => { if (!textOrig.has(n)) textOrig.set(n, v); };
  const textNodesOf = root => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.parentElement && /^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.parentElement.tagName)
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    const out = [];
    while (w.nextNode()) out.push(w.currentNode);
    return out;
  };
  const fixAttrs = el => {
    let o = attrOrig.get(el);
    if (!o) { o = {}; attrOrig.set(el, o); }
    ATTRS.forEach(a => {
      if (!el.hasAttribute(a)) return;
      if (!(a in o)) o[a] = el.getAttribute(a);
      const av = tr(o[a]);
      if (av !== o[a]) el.setAttribute(a, av);
    });
  };
  const fixNode = n => {
    if (n.nodeType === 3) {
      if (!hasHan(n.nodeValue)) return;
      save(n, n.nodeValue);
      const tv = tr(n.nodeValue);
      if (tv !== n.nodeValue) n.nodeValue = tv;
    } else if (n.nodeType === 1) {
      textNodesOf(n).forEach(fixNode);
      fixAttrs(n);
      if (n.querySelectorAll) n.querySelectorAll("*").forEach(fixAttrs);
    }
  };
  let enObs = null;
  const applyEn = () => {
    document.title = tr(docTitle);
    if (descEl) descEl.content = tr(descOrig);
    if (langBtn) langBtn.textContent = "ZH / EN";
    if (stmtWords) stmtWords.innerHTML = "ONLY WORK YOU FEEL IS WORTH IT.".split("").map(c => `<span>${c === " " ? "&nbsp;" : c}</span>`).join("");
    fixNode(document.body);
    if (!enObs) {
      enObs = new MutationObserver(ms => ms.forEach(m => {
        m.addedNodes.forEach(fixNode);
        if (m.type === "characterData" && hasHan(m.target.nodeValue)) {
          save(m.target, m.target.nodeValue);
          const cv = tr(m.target.nodeValue);
          if (cv !== m.target.nodeValue) m.target.nodeValue = cv;
        }
      }));
      enObs.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  };
  const restoreZh = () => {
    if (enObs) { enObs.disconnect(); enObs = null; }
    document.title = docTitle;
    if (descEl) descEl.content = descOrig;
    if (langBtn) langBtn.textContent = "中 / EN";
    if (stmtWords) stmtWords.innerHTML = stmtHTML;
    textOrig.forEach((v, n) => { try { n.nodeValue = v; } catch (_) {} });
    textOrig.clear();
    $$("[placeholder],[title],[aria-label],[alt],[data-cursor-text],[data-open-title],[data-tag]").forEach(el => {
      const o = attrOrig.get(el);
      if (o) Object.keys(o).forEach(a => el.setAttribute(a, o[a]));
    });
  };
  $("[data-lang-toggle]").addEventListener("click", () => {
    lang = lang === "zh" ? "en" : "zh";
    const dict = D.i18n[lang];
    $$("[data-i18n]").forEach(el => { if (dict[el.dataset.i18n]) el.textContent = dict[el.dataset.i18n]; });
    if (lang === "en") applyEn(); else restoreZh();
  });

  /* ========== 2. CINEMATIC LIGHTBOX ========== */
  const lb = $("[data-lightbox]"), lbBody = $("[data-lb-body]"), lbCap = $("[data-lb-cap]");
  function openLightbox({ video, poster, img, title }) {
    lbBody.innerHTML = video
      ? `<video controls autoplay playsinline poster="${poster || ""}" src="${video}"></video>`
      : `<img src="${img}" alt="${title || ""}">`;
    lbCap.textContent = title || "";
    lb.classList.add("is-open"); lb.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }
  function closeLightbox() {
    lb.classList.remove("is-open"); lb.setAttribute("aria-hidden", "true");
    lbBody.innerHTML = ""; document.body.style.overflow = "";
  }
  $("[data-lb-close]").addEventListener("click", closeLightbox);
  lb.addEventListener("click", e => { if (e.target === lb) closeLightbox(); });
  addEventListener("keydown", e => { if (e.key === "Escape" && lb.classList.contains("is-open")) closeLightbox(); });
  document.addEventListener("click", e => {
    if (e.target.closest("[data-switcher]")) return;
    const hit = e.target.closest("[data-open-video],[data-open-img]");
    if (!hit) return;
    openLightbox({ video: hit.dataset.openVideo, poster: hit.dataset.openPoster, img: hit.dataset.openImg, title: hit.dataset.openTitle });
  });

  /* ========== 3. SILKY GPU CARDS (ZERO-LAYOUT TILT + POOLED HOVER VIDEO) ========== */
  let activeHoverVid = null;
  function bindInteractiveCards(root = document) {
    if (!canHover || reduce) return;

    $$("[data-tilt]", root).forEach(card => {
      if (card.dataset.tiltBound) return;
      card.dataset.tiltBound = "1";
      const glare = $(".glare", card);
      const spotBeam = $(".spot-beam", card);
      const st = { el: card, glare, spotBeam, rect: null, rg: -1, over: false, rx: 0, ry: 0, ty: 0, trx: 0, try: 0, tty: 0, gx: 0, gy: 0, tgx: 0, tgy: 0 };

      card.addEventListener("pointerenter", e => {
        st.rect = card.getBoundingClientRect();
        st.rg = rectGen;
        st.over = true;
        card.classList.add("is-tilting");
        st.tgx = e.clientX - st.rect.left;
        st.tgy = e.clientY - st.rect.top;
        st.gx = st.tgx; st.gy = st.tgy;
        tiltItems.add(st);
      }, { passive: true });

      card.addEventListener("pointermove", e => {
        if (!st.rect || st.rg !== rectGen) { st.rect = card.getBoundingClientRect(); st.rg = rectGen; }
        const lx = e.clientX - st.rect.left, ly = e.clientY - st.rect.top;
        const px = clamp(lx / st.rect.width, 0, 1), py = clamp(ly / st.rect.height, 0, 1);
        st.trx = (0.5 - py) * 5.0;
        st.try = (px - 0.5) * 6.0;
        st.tty = -2.5;
        st.tgx = lx; st.tgy = ly;
        tiltItems.add(st);
      }, { passive: true });

      card.addEventListener("pointerleave", () => {
        st.over = false;
        st.trx = 0; st.try = 0; st.tty = 0;
        st.rect = null;
        tiltItems.add(st);
      }, { passive: true });
    });

    $$("[data-hover-vid]", root).forEach(box => {
      if (box.dataset.playBound) return;
      box.dataset.playBound = "1";
      let vid = null, tmr = null;
      box.addEventListener("pointerenter", () => {
        clearTimeout(tmr);
        tmr = setTimeout(() => {
          if (activeHoverVid && activeHoverVid !== vid) {
            activeHoverVid.pause();
            activeHoverVid.classList.remove("is-ready");
          }
          if (!vid) {
            const media = $(".media", box) || box;
            vid = document.createElement("video");
            vid.className = $("img.crop-a", media) ? "hover-vid crop-a" : "hover-vid";
            vid.muted = true; vid.playsInline = true; vid.loop = true; vid.preload = "auto";
            vid.src = box.dataset.hoverVid;
            vid.addEventListener("playing", () => { if (vid && box.matches(":hover")) vid.classList.add("is-ready"); });
            media.appendChild(vid);
          }
          activeHoverVid = vid;
          if (vid.readyState >= 2) vid.classList.add("is-ready");
          safePlay(vid);
        }, 150);
      }, { passive: true });

      box.addEventListener("pointerleave", () => {
        clearTimeout(tmr);
        if (vid) {
          vid.pause();
          vid.classList.remove("is-ready");
          if (activeHoverVid === vid) activeHoverVid = null;
        }
      }, { passive: true });
    });
  }
  bindInteractiveCards(document);

  /* ========== 3b. MOBILE / TOUCH: hero plays on load; everything below plays ONLY on touch ========== */
  /* The two opening scenes start immediately. Cards further down stay frozen posters
     until a finger actually touches that specific card — no scroll-triggered autoplay. */
  if (!canHover && !reduce) {
    function playTouchVid(box) {
      let v = box._touchVid;
      if (!v) {
        const media = $(".media", box) || box;
        v = document.createElement("video");
        v.className = $("img.crop-a", media) ? "hover-vid crop-a" : "hover-vid";
        v.muted = true; v.loop = true; v.preload = "auto"; v.playsInline = true;
        v.setAttribute("playsinline", "");
        v.addEventListener("playing", () => v.classList.add("is-ready"), { once: true });
        v.src = box.dataset.hoverVid;
        media.appendChild(v);
        box._touchVid = v;
      }
      v.classList.add("is-ready");
      safePlay(v);
      return v;
    }

    /* No IntersectionObserver here on purpose: untouched cards must not move. */
    touchWatch = (root = document) => $$("[data-hover-vid]", root).forEach(box => {
      box.dataset.touchWatched = "1";
    });
    touchWatch(document);

    const onTouchPlay = e => {
      const box = e.target && e.target.closest && e.target.closest("[data-hover-vid]");
      if (box) playTouchVid(box);
    };
    document.addEventListener("pointerdown", e => { if (e.pointerType === "touch") onTouchPlay(e); }, { passive: true });
    document.addEventListener("touchstart", onTouchPlay, { passive: true });

    /* Cold-start fix: only the VISIBLE opening scene downloads on first paint.
       The hidden scene is warmed during idle time, so ~1MB no longer competes
       with HTML/CSS/JS/hero image. go() already loads a scene on demand when switched. */
    const heroScenes = $$("[data-stage] .scene");
    const bootHero = () => heroScenes.forEach(v => {
      if (!v.classList.contains("is-on")) return;
      if (v.dataset.src && !v.src) { v.preload = "auto"; v.src = v.dataset.src; }
      safePlay(v);
    });
    /* 首屏静态海报秒开：视频延到空闲/交互后再加载，避免 1.2MB 视频阻塞首屏 */
    const deferBootHero = () => {
      if (window.requestIdleCallback) requestIdleCallback(bootHero, { timeout: 1200 });
      else setTimeout(bootHero, 600);
    };
    deferBootHero();
    addEventListener("load", deferBootHero);
    ["touchstart", "pointerdown"].forEach(ev =>
      document.addEventListener(ev, bootHero, { passive: true, once: true }));

    const warmHiddenScenes = () => heroScenes.forEach(v => {
      if (!v.classList.contains("is-on") && v.dataset.src && !v.src) {
        if (v.dataset.poster && !v.poster) v.poster = v.dataset.poster;
        v.preload = "metadata"; v.src = v.dataset.src;
      }
    });
    if (window.requestIdleCallback) requestIdleCallback(warmHiddenScenes, { timeout: 2000 });
    else addEventListener("load", () => setTimeout(warmHiddenScenes, 800));

    /* Process-section video on phones is touch-only as well. */
    const pvTouch = $("[data-proc-video]");
    if (pvTouch) {
      const armPv = () => { if (!pvTouch.src && pvTouch.dataset.src) pvTouch.src = pvTouch.dataset.src; safePlay(pvTouch); };
      pvTouch.addEventListener("touchstart", armPv, { passive: true });
      pvTouch.addEventListener("pointerdown", e => { if (e.pointerType === "touch") armPv(); }, { passive: true });
    }

    /* A finger drag plays / scrubs the card, it must not also fire the lightbox tap. */
    let tSX = 0, tSY = 0, tMoved = false;
    document.addEventListener("touchstart", e => {
      const t = e.touches[0];
      if (t) { tSX = t.clientX; tSY = t.clientY; tMoved = false; }
    }, { passive: true });
    document.addEventListener("touchmove", e => {
      const t = e.touches[0];
      if (t && (Math.abs(t.clientX - tSX) > 10 || Math.abs(t.clientY - tSY) > 10)) tMoved = true;
    }, { passive: true });
    document.addEventListener("click", e => {
      if (tMoved && e.target.closest && e.target.closest("[data-open-video],[data-open-img]")) {
        e.stopPropagation(); e.preventDefault();
      }
    }, true);
  }

  /* Interactive Mini Switcher (CAM 1 / 2 / 3) */
  const swBtns = $$("[data-switcher] .sw-btn");
  if (swBtns.length) {
    let swIdx = 0;
    const setSw = idx => {
      swIdx = idx;
      swBtns.forEach((b, i) => {
        b.classList.toggle("is-pgm", i === idx);
        b.classList.toggle("is-pvw", i === (idx + 1) % swBtns.length);
      });
    };
    setSw(0);
    swBtns.forEach((b, i) => b.addEventListener("click", e => { e.stopPropagation(); setSw(i); }));
    if (!reduce) setInterval(() => { if (!document.hidden) setSw((swIdx + 1) % swBtns.length); }, 2400);
  }

  /* Interactive NLE Playhead Scrubbing on Edit Desk card (GPU translate3d + GOP-12 instant seek) */
  const scrubCard = $("[data-scrub-card]");
  const nleHead = $("[data-nle-head]");
  const nleBar = $(".nle-bar");
  let scrubState = null;
  if (scrubCard && nleHead && canHover && !reduce) {
    const sv = $("video", scrubCard);
    const armScrubVideo = () => {
      if (sv && !sv.src && sv.dataset.scrubSrc) {
        sv.preload = "auto";
        sv.src = sv.dataset.scrubSrc;
      }
    };
    if (sv) {
      const sio = new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting) { armScrubVideo(); sio.unobserve(scrubCard); }
      }), { rootMargin: "350px 0px" });
      sio.observe(scrubCard);
    }
    scrubState = { sv, rect: null, rg: -1, barW: 360, p: 0.24, tp: 0.24, active: false, lastSeek: 0 };
    scrubCard.addEventListener("pointerenter", () => {
      armScrubVideo();
      scrubState.rect = scrubCard.getBoundingClientRect();
      scrubState.rg = rectGen;
      scrubState.barW = nleBar ? nleBar.offsetWidth : 360;
      scrubState.active = true;
    }, { passive: true });
    scrubCard.addEventListener("pointermove", e => {
      if (!scrubState.rect || scrubState.rg !== rectGen) {
        scrubState.rect = scrubCard.getBoundingClientRect();
        scrubState.rg = rectGen;
        scrubState.barW = nleBar ? nleBar.offsetWidth : 360;
      }
      scrubState.tp = clamp((e.clientX - scrubState.rect.left) / scrubState.rect.width, 0.04, 0.96);
    }, { passive: true });
    scrubCard.addEventListener("pointerleave", () => {
      scrubState.active = false;
      scrubState.rect = null;
    }, { passive: true });
  }

  /* Touch / mobile Edit Desk: frozen until touched; playhead follows the finger. */
  if (scrubCard && nleHead && !canHover && !reduce) {
    const sv = $("video", scrubCard);
    const arm = () => { if (sv && !sv.src && sv.dataset.scrubSrc) { sv.preload = "auto"; sv.src = sv.dataset.scrubSrc; } };
    scrubState = {
      sv, rect: null, rg: -1, barW: 360, p: .24, tp: .24, active: false, lastSeek: 0,
      touch: true, dragging: false, auto: false, sweep: 0
    };
    arm(); /* preload only — untouched cards stay perfectly still */
    const syncRect = () => {
      scrubState.rect = scrubCard.getBoundingClientRect();
      scrubState.rg = rectGen;
      scrubState.barW = nleBar ? nleBar.offsetWidth : 360;
    };
    const begin = x => {
      arm(); syncRect();
      scrubState.dragging = true;
      scrubState.auto = false;
      scrubState.active = true;
      scrubState.tp = clamp((x - scrubState.rect.left) / scrubState.rect.width, .04, .96);
      if (sv) safePlay(sv);
    };
    const move = x => {
      if (!scrubState.dragging) return;
      if (!scrubState.rect || scrubState.rg !== rectGen) syncRect();
      scrubState.tp = clamp((x - scrubState.rect.left) / scrubState.rect.width, .04, .96);
    };
    const end = () => {
      if (!scrubState.dragging) return;
      scrubState.dragging = false;
      scrubState.active = false;
      scrubState.rect = null;
      scrubState.auto = false;
      if (sv) sv.pause();
    };
    scrubCard.addEventListener("pointerdown", e => { if (e.pointerType === "touch") begin(e.clientX); }, { passive: true });
    scrubCard.addEventListener("pointermove", e => { if (e.pointerType === "touch") move(e.clientX); }, { passive: true });
    scrubCard.addEventListener("pointerup", end, { passive: true });
    scrubCard.addEventListener("pointercancel", end, { passive: true });
    scrubCard.addEventListener("touchstart", e => { const t = e.touches[0]; if (t) begin(t.clientX); }, { passive: true });
    scrubCard.addEventListener("touchmove", e => { const t = e.touches[0]; if (t) move(t.clientX); }, { passive: true });
    scrubCard.addEventListener("touchend", end, { passive: true });
    scrubCard.addEventListener("touchcancel", end, { passive: true });
    const cap = $(".tile-cap p", scrubCard);
    if (cap) cap.textContent = "触摸画面才播放 · 左右滑动拖动时间线 · 点击看《现象级 IP 达达》";
  }

  /* ========== 4. PROCESS: SCANNER-BEAM WIPE ========== */
  const pv = $("[data-proc-video]"), procScan = $("[data-proc-scan]"), procTag = $("[data-proc-tag]"), procBar = $("[data-proc-bar]");
  if (pv && canHover) {
    new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) {
        if (!pv.src && pv.dataset.src) pv.src = pv.dataset.src;
        if (!reduce) safePlay(pv);
      } else pv.pause();
    }), { threshold: .2 }).observe(pv);
  }
  /* On touch devices this clip is armed by the finger in section 3b. */
  let procTmr = null, procEndTmr = null, procSeq = 0;
  $$("[data-steps] li").forEach(li => {
    const activate = () => {
      if (li.classList.contains("is-on")) return;
      const mySeq = ++procSeq;
      clearTimeout(procTmr);
      clearTimeout(procEndTmr);
      $$("[data-steps] li").forEach(x => x.classList.toggle("is-on", x === li));
      const step = +li.dataset.step;
      if (procTag) procTag.textContent = li.dataset.tag;
      if (procBar) procBar.style.transform = `scaleX(${(step + 1) * 0.25})`;
      if (procScan) {
        procScan.classList.remove("run");
        requestAnimationFrame(() => procScan.classList.add("run"));
      }
      pv.classList.add("swap");
      procTmr = setTimeout(() => {
        if (mySeq !== procSeq) return;
        pv.poster = li.dataset.poster; pv.src = li.dataset.src; pv.className = (li.dataset.crop ? li.dataset.crop + " " : "") + "swap";
        const revealVid = () => { if (mySeq === procSeq) pv.classList.remove("swap"); };
        pv.addEventListener("loadeddata", revealVid, { once: true });
        procEndTmr = setTimeout(revealVid, 420);
        if (!reduce) safePlay(pv);
      }, 170);
    };
    li.addEventListener("pointerenter", activate, { passive: true });
    li.addEventListener("click", activate);
  });

  /* Services GPU radial spotlight (isolated GPU layer, zero CSS-var recalc!) */
  if (canHover && !reduce) {
    $$("[data-spot]").forEach(el => {
      const spot = document.createElement("div");
      spot.className = "s-spot";
      spot.setAttribute("aria-hidden", "true");
      el.prepend(spot);
      const st = { el, spot, rect: null, rg: -1, x: -999, y: -999, tx: -999, ty: -999, over: false };
      el.addEventListener("pointerenter", e => {
        st.rect = el.getBoundingClientRect();
        st.rg = rectGen;
        st.over = true;
        st.x = st.tx = e.clientX - st.rect.left;
        st.y = st.ty = e.clientY - st.rect.top;
        spot.style.transform = `translate3d(${st.x.toFixed(1)}px,${st.y.toFixed(1)}px,0)`;
        spotItems.add(st);
      }, { passive: true });
      el.addEventListener("pointermove", e => {
        if (!st.rect || st.rg !== rectGen) { st.rect = el.getBoundingClientRect(); st.rg = rectGen; }
        st.tx = e.clientX - st.rect.left;
        st.ty = e.clientY - st.rect.top;
        spotItems.add(st);
      }, { passive: true });
      el.addEventListener("pointerleave", () => {
        st.over = false;
        st.rect = null;
        spotItems.delete(st);
      }, { passive: true });
    });
  }

  /* ========== 5. NAV + SCROLL PROGRESS + STATEMENT SCRUB (ZERO-READ SCROLL) ========== */
  const nav = $("#nav"), scrollBar = $("[data-scroll-bar]"), stmt = $("[data-statement]"), stmtSpans = $$("[data-stmt-words] span"), stmtGlow = $("[data-stmt-glow]");
  function cacheLayoutMetrics() {
    rectGen++;
    maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    if (stmt) stmtTop = stmt.getBoundingClientRect().top + scrollY;
    scrollDirty = true;
  }
  renderArchTabs();
  renderArchGrid();
  cacheLayoutMetrics();
  addEventListener("resize", cacheLayoutMetrics, { passive: true });
  addEventListener("load", cacheLayoutMetrics, { passive: true });
  addEventListener("scroll", () => {
    rectGen++;
    scrollDirty = true;
    if (cursor) { cursor.classList.remove("is-pill"); lastCursorTarget = null; }
  }, { passive: true });
  requestAnimationFrame(() => document.body.classList.add("intro"));

  /* Reveals + Counters */
  const rio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); rio.unobserve(e.target); } }), { threshold: .08, rootMargin: "0px 0px -3% 0px" });
  $$(".reveal").forEach(el => rio.observe(el));

  const runCounter = el => {
    if (el.dataset.counted) return;
    el.dataset.counted = "1";
    const to = +el.dataset.count, suf = el.dataset.suffix || "", t0 = performance.now();
    (function tick(t) {
      const p = Math.min(1, (t - t0) / 950);
      el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))) + suf;
      if (p < 1) requestAnimationFrame(tick);
    })(t0);
  };
  const cio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    runCounter(e.target);
    cio.unobserve(e.target);
  }), { threshold: .1 });
  $$("[data-count]").forEach(el => {
    if (el.getBoundingClientRect().top < innerHeight) runCounter(el);
    else cio.observe(el);
  });

  /* ========== 6. ULTRA-SILKY SPRING CURSOR + MAGNETIC + BOUNCE ========== */
  const cursor = $("[data-cursor]"), cursorLabel = $("[data-cursor-label]");
  let curTx = -100, curTy = -100, curX = -100, curY = -100, cursorActive = false, cursorMoving = false, lastCursorTarget = null;
  if (canHover && !reduce && cursor) {
    document.addEventListener("pointermove", e => {
      curTx = e.clientX; curTy = e.clientY;
      cursorMoving = true;
      if (!cursorActive) {
        curX = curTx; curY = curTy;
        cursorActive = true;
        cursor.style.transform = `translate3d(${curX.toFixed(2)}px,${curY.toFixed(2)}px,0)`;
        cursor.classList.add("is-vis");
      }
      if (e.target !== lastCursorTarget) {
        lastCursorTarget = e.target;
        const hit = e.target && e.target.closest ? e.target.closest("[data-cursor-text]") : null;
        if (hit) {
          if (cursorLabel.textContent !== hit.dataset.cursorText) cursorLabel.textContent = hit.dataset.cursorText;
          cursor.classList.add("is-pill");
        } else {
          cursor.classList.remove("is-pill");
        }
      }
    }, { passive: true });
    document.addEventListener("pointerleave", () => { cursor.classList.remove("is-vis"); cursorActive = false; cursorMoving = false; lastCursorTarget = null; }, { passive: true });
    document.addEventListener("pointerdown", () => cursor.classList.add("is-down"), { passive: true });
    document.addEventListener("pointerup", () => cursor.classList.remove("is-down"), { passive: true });

    $$("[data-mag]").forEach(el => {
      const st = { el, rect: null, rg: -1, x: 0, y: 0, tx: 0, ty: 0 };
      el.addEventListener("pointerenter", () => { st.rect = el.getBoundingClientRect(); st.rg = rectGen; }, { passive: true });
      el.addEventListener("pointermove", e => {
        if (!st.rect || st.rg !== rectGen) { st.rect = el.getBoundingClientRect(); st.rg = rectGen; }
        st.tx = (e.clientX - (st.rect.left + st.rect.width * 0.5)) * 0.24;
        st.ty = (e.clientY - (st.rect.top + st.rect.height * 0.5)) * 0.24;
        magItems.add(st);
      }, { passive: true });
      el.addEventListener("pointerleave", () => {
        st.tx = 0; st.ty = 0; st.rect = null;
        magItems.add(st);
      }, { passive: true });
    });
  }
  $$("[data-bounce]").forEach(el => el.addEventListener("click", e => {
    e.stopPropagation();
    el.classList.remove("pop");
    requestAnimationFrame(() => el.classList.add("pop"));
    burstSparks(e.clientX, e.clientY, 20);
    setTimeout(() => el.classList.remove("pop"), 450);
  }));

  /* Live 24fps timecode (throttled to real 24fps & paused off-screen) */
  const tc = $("[data-tc]");
  const tcStart = performance.now();
  const pad = n => String(n).padStart(2, "0");
  let lastTcFrame = -1;

  /* ========== 7. HERO: UNIFIED 3D SCENES + ZERO-BLUR NEON SPLINE + SILKY DISSOLVE ========== */
  const hero = $("#hero"), stage = $("[data-stage]"), depthLayer = $("[data-depth]"), reticle = $("[data-reticle]");
  const sceneTag = $("[data-scene-tag]"), scenes = $$(".scene", stage), ctrl = $$("[data-ctrl] button");
  const cv = $("[data-fx]"), ctx = cv.getContext("2d"), ambCv = $("[data-ambient-fx]"), ambCtx = ambCv.getContext("2d");
  let cur = 0, timer = null, heroVisible = true, stageRect = null;
  let dissolveJob = null;
  const playScene = el => { if (el && el.tagName === "VIDEO") safePlay(el); };
  const pauseScene = el => { if (el && el.tagName === "VIDEO") el.pause(); };
  scenes.forEach(v => { if (v.tagName === "VIDEO") { v.muted = true; v.playsInline = true; } });
  if (!reduce) playScene(scenes[0]);
  addEventListener("load", () => setTimeout(() => scenes.forEach(v => { if (v.tagName === "VIDEO" && v.dataset.src && !v.src) { v.preload = "metadata"; v.src = v.dataset.src; } }), 2500));

  const offSample = document.createElement("canvas");
  const offSnap = document.createElement("canvas");
  let stageRg = -1, gOuter = null, gCore = null;
  function sizeHero() {
    stageRect = stage.getBoundingClientRect();
    stageRg = rectGen;
    cv.width = Math.max(1, Math.round(stageRect.width * dpr));
    cv.height = Math.max(1, Math.round(stageRect.height * dpr));
    ambCv.width = Math.max(1, Math.round(stageRect.width * hiDpr));
    ambCv.height = Math.max(1, Math.round(stageRect.height * hiDpr));
    offSnap.width = cv.width;
    offSnap.height = cv.height;
    const W = ambCv.width, H = ambCv.height;
    const ax = W * .46, ay = H * .56, bx = W * .82, by = H * .38;
    gOuter = ambCtx.createLinearGradient(ax, ay, bx, by);
    gOuter.addColorStop(0, "rgba(111,233,255,0)"); gOuter.addColorStop(.32, "rgba(111,233,255,.16)"); gOuter.addColorStop(.68, "rgba(216,243,92,.2)"); gOuter.addColorStop(1, "rgba(216,243,92,0)");
    gCore = ambCtx.createLinearGradient(ax, ay, bx, by);
    gCore.addColorStop(0, "rgba(111,233,255,0)"); gCore.addColorStop(.32, "rgba(111,233,255,.65)"); gCore.addColorStop(.68, "rgba(216,243,92,.85)"); gCore.addColorStop(1, "rgba(216,243,92,0)");
  }
  sizeHero(); addEventListener("resize", sizeHero, { passive: true });

  let mx = 0.64, my = 0.45, smx = 0.64, smy = 0.45, heroHover = false, sx = 0.64, sy = 0.45, svx = 0, svy = 0;
  if (canHover && !reduce) {
    stage.addEventListener("pointerenter", () => { stageRect = stage.getBoundingClientRect(); stageRg = rectGen; heroHover = true; }, { passive: true });
    stage.addEventListener("pointermove", e => {
      if (!stageRect || stageRg !== rectGen) { stageRect = stage.getBoundingClientRect(); stageRg = rectGen; }
      mx = clamp((e.clientX - stageRect.left) / stageRect.width, 0, 1);
      my = clamp((e.clientY - stageRect.top) / stageRect.height, 0, 1);
      heroHover = true;
    }, { passive: true });
    stage.addEventListener("pointerleave", () => { heroHover = false; mx = 0.64; my = 0.45; }, { passive: true });
  }
  const dust = Array.from({ length: 28 }, () => {
    const a = (.18 + Math.random() * .4).toFixed(2);
    const lime = Math.random() > .6;
    return { x: Math.random(), y: Math.random(), r: (1 + Math.random() * 2.0) * hiDpr, vx: (Math.random() - .5) * .016, vy: -.010 - Math.random() * .018, fill: lime ? `rgba(216,243,92,${a})` : `rgba(111,233,255,${a})` };
  });

  const SWEEP = 0.56, JIT = 0.18;
  function posterImg(v) { const i = new Image(); i.src = v.poster || v.dataset.poster || ""; return i; }
  function coverRect(v, W, H) {
    if (v.tagName === "CANVAS") return { x: 0, y: 0, w: W, h: H };
    const vw = v.videoWidth || 1600, vh = v.videoHeight || 900, s = Math.max(W / vw, H / vh), dw = vw * s, dh = vh * s;
    const posX = innerWidth <= 640 ? 0.64 : 0.5;
    return { x: (W - dw) * posX, y: (H - dh) / 2, w: dw, h: dh };
  }
  function sampleParticles(v) {
    const W = cv.width, H = cv.height, cell = Math.max(6, Math.round(Math.sqrt(W * H / 18000)));
    const gw = Math.ceil(W / cell), gh = Math.ceil(H / cell);
    offSample.width = gw; offSample.height = gh;
    const o = offSample.getContext("2d", { willReadFrequently: true }), r = coverRect(v, W, H);
    const srcEl = v.tagName === "CANVAS" ? v : (v.readyState >= 2 ? v : posterImg(v));
    let data = null;
    try { o.drawImage(srcEl, r.x / cell, r.y / cell, r.w / cell, r.h / cell); data = o.getImageData(0, 0, gw, gh).data; } catch { data = null; }
    let P = [];
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      let R, G, B, A = 1;
      if (data) { const i = (gy * gw + gx) * 4; R = data[i]; G = data[i + 1]; B = data[i + 2]; const l = .3 * R + .59 * G + .11 * B; if (l < 30) continue; A = Math.min(1, l / 135); }
      else { const nx = gx / gw - .62, ny = gy / gh - .52; if (nx * nx / .06 + ny * ny / .14 > 1 || Math.random() > .55) continue; R = 185; G = 235; B = 255; A = .85; }
      const x = gx * cell, y = gy * cell;
      P.push({ ox: x, oy: y, R, G, B, A, d: (x / W) * SWEEP + Math.random() * JIT, vx: (1.7 + Math.random() * 4.8) * dpr, vy: (-.7 - Math.random() * 2.4) * dpr, ph: Math.random() * 6.28, s: cell * (.44 + Math.random() * .44) });
    }
    const MAX = 4200;
    if (P.length > MAX) { const keep = MAX / P.length; P = P.filter(() => Math.random() < keep); }
    let hasSnap = false;
    if (data) {
      const sctx = offSnap.getContext("2d");
      sctx.clearRect(0, 0, W, H);
      sctx.drawImage(srcEl, r.x, r.y, r.w, r.h);
      hasSnap = true;
    }
    return { P, still: hasSnap, snap: hasSnap ? offSnap : null };
  }
  function drawSwirl(p) {
    const W = cv.width, H = cv.height, cx = W * .62, cy = H * .52;
    for (let k = 0; k < 3; k++) {
      const a1 = p * Math.PI * 2.5 + k * 2.09, a0 = a1 - (.95 + k * .26);
      const alpha = Math.sin(Math.min(1, p) * Math.PI) * (.92 - k * .22);
      if (alpha <= 0) continue;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-.32 + k * .2);
      ctx.beginPath();
      ctx.ellipse(0, 0, W * (.21 + k * .045), H * (.14 + k * .032), 0, a0, a1);
      ctx.lineCap = "round";
      // Fast 2-pass neon glow (zero shadowBlur stall!)
      ctx.strokeStyle = k === 1 ? `rgba(216,243,92,${(alpha * .22).toFixed(3)})` : `rgba(110,210,255,${(alpha * .22).toFixed(3)})`;
      ctx.lineWidth = (15 - k * 3) * dpr;
      ctx.stroke();
      ctx.strokeStyle = k === 1 ? `rgba(216,243,92,${(alpha * .88).toFixed(3)})` : `rgba(170,228,255,${alpha.toFixed(3)})`;
      ctx.lineWidth = (4.5 - k * 1.1) * dpr;
      ctx.stroke();
      ctx.restore();
    }
  }
  function go(next) {
    if (next === cur) return;
    if (dissolveJob) { pauseScene(dissolveJob.A); dissolveJob = null; ctx.clearRect(0, 0, cv.width, cv.height); }
    const prev = cur;
    cur = next;
    const A = scenes[prev], B = scenes[next];
    scenes.forEach((s, i) => { if (i !== prev && i !== next) { s.classList.remove("is-on"); pauseScene(s); } });
    if (B.tagName === "VIDEO") {
      if (B.dataset.poster && !B.poster) B.poster = B.dataset.poster;
      if (!B.src && B.dataset.src) B.src = B.dataset.src;
      B.currentTime = 0;
    }
    ctrl.forEach((b, i) => b.classList.toggle("is-on", i === next));
    if (sceneTag && ctrl[next]) sceneTag.textContent = ctrl[next].dataset.tag;
    if (reticle) { reticle.classList.remove("snap"); requestAnimationFrame(() => reticle.classList.add("snap")); }
    if (reduce) { A.classList.remove("is-on"); B.classList.add("is-on"); pauseScene(A); return; }
    const { P, still, snap } = sampleParticles(A);
    if (still) { A.style.transition = "none"; A.classList.remove("is-on"); requestAnimationFrame(() => requestAnimationFrame(() => { A.style.transition = ""; })); }
    else A.classList.remove("is-on");
    B.classList.add("is-on"); playScene(B);
    dissolveJob = { A, P, snap, t0: performance.now(), dur: 1250 };
  }
  const nextScene = () => go((cur + 1) % scenes.length);
  stage.addEventListener("click", () => { nextScene(); restart(); });
  ctrl.forEach(b => b.addEventListener("click", e => { e.stopPropagation(); go(+b.dataset.go); restart(); }));
  function restart() { clearInterval(timer); if (!reduce) timer = setInterval(() => { if (heroVisible && !document.hidden) nextScene(); }, canHover ? 9500 : 6000); }
  new IntersectionObserver(es => es.forEach(e => {
    heroVisible = e.isIntersecting;
    if (!reduce) heroVisible ? playScene(scenes[cur]) : pauseScene(scenes[cur]);
  }), { threshold: .15 }).observe(hero);
  restart();

  /* ========== 8. SPARK BURST + COPY WECHAT + INQUIRY FORM ========== */
  const sparkCv = $("[data-spark-fx]"), sCtx = sparkCv.getContext("2d");
  let sparks = [];
  function sizeSpark() { sparkCv.width = Math.round(innerWidth * hiDpr); sparkCv.height = Math.round(innerHeight * hiDpr); }
  sizeSpark(); addEventListener("resize", sizeSpark, { passive: true });
  function burstSparks(x, y, count = 24) {
    if (reduce) return;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - .5) * .4, spd = (150 + Math.random() * 380) * hiDpr;
      sparks.push({ x: x * hiDpr, y: y * hiDpr, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 90 * hiDpr, life: 1, dec: 1.25 + Math.random() * 1.1, r: (2 + Math.random() * 2.8) * hiDpr, c: Math.random() > .35 ? "#d8f35c" : "#6fe9ff" });
    }
  }
  const toast = $("[data-toast]");
  function showToast(msg) { toast.textContent = msg; toast.classList.add("show"); setTimeout(() => toast.classList.remove("show"), 2600); }
  $$("[data-copy]").forEach(b => b.addEventListener("click", async e => {
    burstSparks(e.clientX || innerWidth / 2, e.clientY || innerHeight / 2, 26);
    try { await navigator.clipboard.writeText(b.dataset.copy); showToast("已复制微信号 ✓ 打开微信添加吧"); }
    catch { showToast("微信：17664077729"); }
  }));

  const INQUIRY_ENDPOINT = "https://three-en-inquiry.app.workbuddy.host/api/inquiry?sharecode=YCX5GFRRQM";
  const form = $("[data-inq-form]");
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const v = k => String(fd.get(k) || "").trim();
    /* 称呼与联系方式必填：即使绕过浏览器原生 required 也拦住 */
    if (!v("name") || !v("contact")) {
      showToast("请填写称呼和联系方式");
      const miss = form.querySelector(v("name") ? "#f-contact" : "#f-name");
      if (miss) miss.focus();
      return;
    }
    const stamp = new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
    }).format(new Date()).replace(/\//g, "-");
    const id = "INQ-" + stamp.replace(/[-: ]/g, "") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
    const payload = {
      name: v("name"), contact: v("contact"),
      type: v("type"), city: v("city"),
      desc: v("desc"), time: new Date().toLocaleString("zh-CN"),
      source: location.href, ua: navigator.userAgent
    };
    const detail = [
      "【三恩影视 · 新询盘】",
      `询盘编号｜${id}`,
      `提交时间｜${stamp}（北京时间）`,
      `称呼｜${payload.name || "—"}`,
      `联系方式｜${payload.contact || "—"}`,
      `项目类型｜${payload.type && payload.type !== "—" ? payload.type : "未选择"}`,
      `拍摄城市｜${payload.city || "未填写"}`,
      `需求描述｜${payload.desc || "未填写"}`,
      `来源页面｜${payload.source}`,
      "—— 请粘贴发给微信 17664077729 ——"
    ].join("\n");
    const r = form.getBoundingClientRect();
    burstSparks(r.left + r.width / 2, r.top + r.height / 2, 30);

    /* 纯静态优先：立即给出微信降级结果，绝不等待后端。
       后端 node 应用冷启动可能 502，但与访客无关，网站本身无需后端即可工作。 */
    try { await navigator.clipboard.writeText(detail); showToast("询盘已生成 ✓ 请粘贴发给微信 17664077729"); }
    catch (_) { showToast("请加微信 17664077729 发送需求"); }
    /* 可选增强：后端在线时静默发邮件通知，失败完全静默，不影响访客 */
    if (INQUIRY_ENDPOINT.indexOf("__") !== 0) {
      fetch(INQUIRY_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true
      }).catch(() => {});
    }
    form.reset();
  });

  const y = $("[data-year]");
  if (y) y.textContent = new Date().getFullYear();

  /* ========== 9. SINGLE UNIFIED 60/120FPS RENDER LOOP ========== */
  let prevNow = performance.now();
  (function masterTick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
    prevNow = now;

    if (!document.hidden) {
      // A. Scroll-linked visuals (0 DOM layout reads!)
      if (scrollDirty) {
        const sy = scrollY;
        if (sy !== lastScrollY) {
          lastScrollY = sy;
          nav.classList.toggle("solid", sy > 30);
          if (scrollBar) scrollBar.style.transform = `scaleX(${clamp(sy / maxScroll, 0, 1)})`;
          if (stmt && stmtSpans.length) {
            const topRel = stmtTop - sy;
            const prog = clamp((innerHeight * 0.84 - topRel) / (innerHeight * 0.55), 0, 1);
            for (let i = 0; i < stmtSpans.length; i++) stmtSpans[i].classList.toggle("lit", prog >= i / stmtSpans.length);
            if (stmtGlow && !reduce) stmtGlow.style.transform = `translate3d(${-50 + (prog - 0.5) * 28}%, -50%, 0) scale(${0.85 + prog * 0.3})`;
          }
        }
        scrollDirty = false;
      }

      // B. Silky dt-independent spring cursor (zero DOM writes when stationary!)
      if (cursorActive && cursorMoving) {
        curX = damp(curX, curTx, 26, dt);
        curY = damp(curY, curTy, 26, dt);
        if (Math.abs(curTx - curX) < 0.05 && Math.abs(curTy - curY) < 0.05) {
          curX = curTx; curY = curTy; cursorMoving = false;
        }
        cursor.style.transform = `translate3d(${curX.toFixed(2)}px,${curY.toFixed(2)}px,0)`;
      }

      // C. Silky dt-independent 3D Card Tilts + GPU Glare / SpotBeam (auto-sleeps at rest!)
      if (tiltItems.size) {
        tiltItems.forEach(st => {
          st.rx = damp(st.rx, st.trx, 14, dt);
          st.ry = damp(st.ry, st.try, 14, dt);
          st.ty = damp(st.ty, st.tty, 14, dt);
          st.gx = damp(st.gx, st.tgx, 18, dt);
          st.gy = damp(st.gy, st.tgy, 18, dt);
          st.el.style.transform = `perspective(1000px) rotateX(${st.rx.toFixed(2)}deg) rotateY(${st.ry.toFixed(2)}deg) translate3d(0,${st.ty.toFixed(2)}px,0)`;
          if (st.glare && st.over) st.glare.style.transform = `translate3d(${st.gx.toFixed(1)}px,${st.gy.toFixed(1)}px,0)`;
          if (st.spotBeam && st.over) st.spotBeam.style.transform = `translate3d(${st.gx.toFixed(1)}px,${st.gy.toFixed(1)}px,0)`;
          if (!st.over && Math.abs(st.rx) < 0.02 && Math.abs(st.ry) < 0.02 && Math.abs(st.ty) < 0.02) {
            st.rx = st.ry = st.ty = 0;
            st.el.style.transform = "";
            st.el.classList.remove("is-tilting");
            tiltItems.delete(st);
          }
        });
      }

      // D. Magnetic buttons (auto-sleeps at rest!)
      if (magItems.size) {
        magItems.forEach(st => {
          st.x = damp(st.x, st.tx, 16, dt);
          st.y = damp(st.y, st.ty, 16, dt);
          st.el.style.transform = `translate3d(${st.x.toFixed(2)}px,${st.y.toFixed(2)}px,0)`;
          if (st.tx === 0 && st.ty === 0 && Math.abs(st.x) < 0.05 && Math.abs(st.y) < 0.05) {
            st.x = st.y = 0;
            st.el.style.transform = "";
            magItems.delete(st);
          }
        });
      }

      // E. Services GPU spotlights (isolated GPU transform layer)
      if (spotItems.size) {
        spotItems.forEach(st => {
          st.x = damp(st.x, st.tx, 18, dt);
          st.y = damp(st.y, st.ty, 18, dt);
          st.spot.style.transform = `translate3d(${st.x.toFixed(1)}px,${st.y.toFixed(1)}px,0)`;
          if (Math.abs(st.x - st.tx) < 0.2 && Math.abs(st.y - st.ty) < 0.2) spotItems.delete(st);
        });
      }

      // F. Edit Desk NLE GPU Playhead + GOP-12 instant scrub seek (desktop),
      //    auto sweep + finger tracking (touch, video keeps looping)
      if (scrubState && (scrubState.active || scrubState.auto || Math.abs(scrubState.p - scrubState.tp) > 0.001)) {
        if (scrubState.auto && !scrubState.dragging) {
          scrubState.sweep += dt * 0.6;
          scrubState.tp = 0.5 + 0.44 * Math.sin(scrubState.sweep);
        }
        scrubState.p = damp(scrubState.p, scrubState.tp, 18, dt);
        nleHead.style.transform = `translate3d(${(scrubState.p * scrubState.barW).toFixed(1)}px,0,0)`;
        const sv = scrubState.sv;
        if (!scrubState.touch && scrubState.active && sv && sv.duration && sv.readyState >= 1 && !sv.seeking && now - scrubState.lastSeek > 32) {
          const targetT = scrubState.p * sv.duration;
          if (Math.abs(targetT - sv.currentTime) > 0.03) {
            sv.currentTime = targetT;
            scrubState.lastSeek = now;
          }
        }
      }

      // G. Hero ambient light spline + dust + 24fps timecode (paused when scrolled off-screen!)
      if (heroVisible && !reduce) {
        if (tc) {
          const s = (now - tcStart) / 1000;
          const fr = Math.floor(s * 24);
          if (fr !== lastTcFrame) {
            lastTcFrame = fr;
            tc.textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(Math.floor(s) % 60)}:${pad(fr % 24)}`;
          }
        }
        const W = ambCv.width, H = ambCv.height;
        smx = damp(smx, mx, 6.5, dt);
        smy = damp(smy, my, 6.5, dt);
        if (depthLayer) depthLayer.style.transform = `translate3d(${((smx - .5) * -22).toFixed(2)}px,${((smy - .5) * -14).toFixed(2)}px,0)`;
        if (reticle) reticle.style.transform = `translate3d(${((smx - .64) * 140).toFixed(2)}px,${((smy - .36) * 90).toFixed(2)}px,0)`;
        const tx = heroHover ? mx : .62 + Math.sin(now * .0012) * .06, ty = heroHover ? my : .48 + Math.cos(now * .0015) * .05;
        const k = Math.pow(0.84, dt * 60);
        svx = (svx + (tx - sx) * (3.9 * dt)) * k;
        svy = (svy + (ty - sy) * (3.9 * dt)) * k;
        sx += svx; sy += svy;
        ambCtx.clearRect(0, 0, W, H);
        for (let i = 0; i < dust.length; i++) {
          const p = dust[i];
          p.x = (p.x + p.vx * dt + 1) % 1;
          p.y = (p.y + p.vy * dt + 1) % 1;
          ambCtx.beginPath();
          ambCtx.arc(p.x * W, p.y * H, p.r, 0, Math.PI * 2);
          ambCtx.fillStyle = p.fill;
          ambCtx.fill();
        }
        const ax = W * .46, ay = H * .56, bx = W * .82, by = H * .38, cx = sx * W, cy = sy * H;
        ambCtx.strokeStyle = gOuter; ambCtx.lineWidth = 11 * hiDpr; ambCtx.lineCap = "round";
        ambCtx.beginPath(); ambCtx.moveTo(ax, ay); ambCtx.quadraticCurveTo(cx, cy, bx, by); ambCtx.stroke();
        ambCtx.strokeStyle = gCore; ambCtx.lineWidth = 2.2 * hiDpr;
        ambCtx.beginPath(); ambCtx.moveTo(ax, ay); ambCtx.quadraticCurveTo(cx, cy, bx, by); ambCtx.stroke();
        if (heroHover) {
          ambCtx.beginPath(); ambCtx.arc(cx, cy, 4 * hiDpr, 0, Math.PI * 2);
          ambCtx.fillStyle = "rgba(216,243,92,.92)"; ambCtx.fill();
        }
      }

      // H. Hero Particle Dissolve (runs only during active transition!)
      if (dissolveJob) {
        const { A, P, snap, t0, dur } = dissolveJob;
        const el = (now - t0) / 1000, p = el / (dur / 1000), W = cv.width, H = cv.height;
        ctx.clearRect(0, 0, W, H);
        if (snap) {
          const x1 = el / SWEEP * W, x0 = (el - JIT) / SWEEP * W;
          if (x0 < W) {
            ctx.drawImage(snap, 0, 0); ctx.globalCompositeOperation = "destination-out";
            const g = ctx.createLinearGradient(Math.max(x0, -1), 0, Math.max(x1, 0), 0);
            g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
          }
        }
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < P.length; i++) {
          const q = P[i], k = el - q.d;
          if (k > 0) {
            const e = k * k * 2.2 + k * .65;
            const px = (q.ox + q.vx * e * 58 + Math.sin(q.ph + k * 7) * 6 * dpr * k) | 0;
            const py = (q.oy + q.vy * e * 58 + Math.cos(q.ph + k * 5) * 5 * dpr * k) | 0;
            const a = q.A * Math.max(0, 1 - k * 1.15);
            if (a <= 0.02) continue;
            const m = Math.min(1, k * 2.2);
            ctx.fillStyle = `rgba(${q.R + (175 - q.R) * m | 0},${q.G + (225 - q.G) * m | 0},${q.B + (255 - q.B) * m | 0},${a.toFixed(2)})`;
            const s = (q.s * (1 - Math.min(.55, k * .48))) | 0;
            ctx.fillRect(px, py, s > 1 ? s : 2, s > 1 ? s : 2);
          }
        }
        ctx.globalCompositeOperation = "source-over";
        drawSwirl(p);
        if (p >= 1) { ctx.clearRect(0, 0, W, H); pauseScene(A); dissolveJob = null; }
      }

      // I. Click Spark Burst (only draws when sparks active!)
      if (sparks.length) {
        sCtx.clearRect(0, 0, sparkCv.width, sparkCv.height);
        const drag = Math.pow(0.97, dt * 60);
        for (let i = sparks.length - 1; i >= 0; i--) {
          const p = sparks[i];
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.vy += 650 * hiDpr * dt; p.vx *= drag;
          p.life -= p.dec * dt;
          if (p.life <= 0) { sparks.splice(i, 1); continue; }
          sCtx.globalAlpha = p.life; sCtx.fillStyle = p.c;
          sCtx.beginPath(); sCtx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2); sCtx.fill();
        }
        sCtx.globalAlpha = 1;
        if (!sparks.length) sCtx.clearRect(0, 0, sparkCv.width, sparkCv.height);
      }
    }

    requestAnimationFrame(masterTick);
  })(prevNow);
})();
