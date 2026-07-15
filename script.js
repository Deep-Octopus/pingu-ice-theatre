(function () {
  "use strict";

  const body = document.body;
  const root = document.documentElement;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const mobileViewport = window.matchMedia("(max-width: 720px)").matches;

  body.classList.add("motion-ready");
  if (reducedMotion) body.classList.add("reduce-motion");

  const liveRegion = document.getElementById("live-region");

  function announce(message) {
    if (!liveRegion) return;
    liveRegion.textContent = "";
    window.setTimeout(function () {
      liveRegion.textContent = message;
    }, 30);
  }

  /* ---------- Opening sequence ---------- */

  const loader = document.getElementById("loader");
  const heroFallback = document.querySelector(".hero__fallback");
  const loadStartedAt = performance.now();
  let loaderExitQueued = false;

  root.style.overflow = "hidden";

  function hasVisited() {
    try {
      return window.sessionStorage.getItem("pingu-visited") === "yes";
    } catch (error) {
      return false;
    }
  }

  function rememberVisit() {
    try {
      window.sessionStorage.setItem("pingu-visited", "yes");
    } catch (error) {
      /* Local privacy settings can disable session storage. */
    }
  }

  function exitLoader() {
    if (loaderExitQueued) return;
    loaderExitQueued = true;

    const minimumWait = reducedMotion ? 80 : (hasVisited() ? 180 : 900);
    const elapsed = performance.now() - loadStartedAt;
    const remaining = Math.max(0, minimumWait - elapsed);

    window.setTimeout(function () {
      if (!loader) return;
      loader.classList.add("is-exiting");
      body.classList.remove("is-loading");
      body.classList.add("is-ready");
      root.style.overflow = "";
      rememberVisit();

      window.setTimeout(function () {
        loader.hidden = true;
        loader.setAttribute("aria-hidden", "true");
      }, reducedMotion ? 100 : 720);
    }, remaining);
  }

  if (heroFallback && heroFallback.complete) {
    exitLoader();
  } else if (heroFallback) {
    heroFallback.addEventListener("load", exitLoader, { once: true });
    heroFallback.addEventListener("error", exitLoader, { once: true });
  }

  window.addEventListener("load", exitLoader, { once: true });
  window.setTimeout(exitLoader, reducedMotion ? 180 : 2250);

  /* ---------- Media resilience and Hero video ---------- */

  const hero = document.getElementById("arrival");
  const heroVideo = document.getElementById("hero-video");
  const soundToggle = document.getElementById("sound-toggle");
  const soundText = soundToggle ? soundToggle.querySelector(".sound-toggle__text") : null;
  let heroVisible = true;
  let soundEnabled = false;
  let iceAudio = null;
  let iceChimeTimer = 0;

  document.querySelectorAll("img").forEach(function (image) {
    image.addEventListener("error", function () {
      image.classList.add("is-media-broken");
      const shell = image.closest(".media-shell, .sound-cave");
      if (shell) shell.classList.add("is-media-broken");

      if (image.classList.contains("hero__fallback") && heroVideo && heroVideo.readyState < 2) {
        hero.classList.add("has-media-error");
      }
    });
  });

  function safePlay(video) {
    if (!video || reducedMotion) return;
    const promise = video.play();
    if (promise && typeof promise.catch === "function") {
      promise.catch(function () {
        /* Autoplay can be declined without breaking the static composition. */
      });
    }
  }

  function markVideoReady() {
    if (!hero || !heroVideo || reducedMotion) return;
    hero.classList.remove("has-media-error");
    hero.classList.add("is-video-ready");
    if (heroVisible) safePlay(heroVideo);
  }

  if (heroVideo) {
    heroVideo.volume = 0.72;
    heroVideo.addEventListener("canplay", markVideoReady);
    heroVideo.addEventListener("playing", markVideoReady);
    heroVideo.addEventListener("error", function () {
      if (hero && (!heroFallback || heroFallback.classList.contains("is-media-broken"))) {
        hero.classList.add("has-media-error");
      }
      if (soundToggle) {
        soundToggle.disabled = true;
        soundToggle.setAttribute("aria-label", "片场声音暂时不可用");
      }
    });

    if (heroVideo.readyState >= 3) markVideoReady();
  }

  function updateSoundButton() {
    if (!soundToggle) return;
    soundToggle.setAttribute("aria-pressed", String(soundEnabled));
    soundToggle.setAttribute("aria-label", soundEnabled ? "关闭冰原片场声音" : "开启冰原片场声音");
    if (soundText) soundText.textContent = soundEnabled ? "SOUND ON" : "SOUND OFF";
  }

  function createIceAudio() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;

    const context = new AudioContextClass();
    const master = context.createGain();
    const windFilter = context.createBiquadFilter();
    const windGain = context.createGain();
    const humGain = context.createGain();
    const wind = context.createBufferSource();
    const hum = context.createOscillator();
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const channel = buffer.getChannelData(0);

    for (let index = 0; index < channel.length; index += 1) {
      channel[index] = Math.random() * 2 - 1;
    }

    master.gain.value = 0.0001;
    windFilter.type = "lowpass";
    windFilter.frequency.value = 520;
    windFilter.Q.value = 0.7;
    windGain.gain.value = 0.024;
    hum.type = "sine";
    hum.frequency.value = 74;
    humGain.gain.value = 0.012;
    wind.buffer = buffer;
    wind.loop = true;

    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    hum.connect(humGain);
    humGain.connect(master);
    master.connect(context.destination);
    wind.start();
    hum.start();

    return { context: context, master: master };
  }

  function playIceChime() {
    if (!iceAudio || !soundEnabled || iceAudio.context.state !== "running") return;

    const context = iceAudio.context;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;

    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(560 + Math.random() * 90, now);
    oscillator.frequency.exponentialRampToValueAtTime(330 + Math.random() * 60, now + 0.55);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.052, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    oscillator.connect(gain);
    gain.connect(iceAudio.master);
    oscillator.start(now);
    oscillator.stop(now + 0.68);
  }

  function scheduleIceChime() {
    window.clearTimeout(iceChimeTimer);
    if (!soundEnabled) return;

    iceChimeTimer = window.setTimeout(function () {
      playIceChime();
      scheduleIceChime();
    }, 3800 + Math.random() * 3600);
  }

  async function setIceSound(enabled) {
    if (!iceAudio) iceAudio = createIceAudio();
    if (!iceAudio) return false;

    if (iceAudio.context.state === "suspended") {
      await iceAudio.context.resume();
    }

    const now = iceAudio.context.currentTime;
    iceAudio.master.gain.cancelScheduledValues(now);
    iceAudio.master.gain.setValueAtTime(Math.max(0.0001, iceAudio.master.gain.value), now);
    iceAudio.master.gain.exponentialRampToValueAtTime(enabled ? 0.72 : 0.0001, now + (enabled ? 0.32 : 0.2));

    if (enabled) {
      playIceChime();
      scheduleIceChime();
    } else {
      window.clearTimeout(iceChimeTimer);
    }

    return true;
  }

  if (soundToggle) {
    soundToggle.addEventListener("click", async function () {
      const nextState = !soundEnabled;
      soundEnabled = nextState;
      const available = await setIceSound(nextState);

      if (!available) {
        soundEnabled = false;
        soundToggle.disabled = true;
        soundToggle.setAttribute("aria-label", "当前浏览器不支持片场声音");
        announce("当前浏览器不支持片场声音");
        return;
      }

      updateSoundButton();
      announce(soundEnabled ? "冰原片场声音已开启" : "冰原片场声音已关闭");
    });

    updateSoundButton();
  }

  if (heroVideo && hero) {
    const heroObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        heroVisible = entry.isIntersecting && entry.intersectionRatio > 0.12;
        if (heroVisible && !document.hidden) {
          heroVideo.muted = !soundEnabled;
          heroVideo.volume = soundEnabled ? 0.72 : heroVideo.volume;
          safePlay(heroVideo);
        } else {
          heroVideo.pause();
        }
      });
    }, { threshold: [0, 0.12, 0.4] });

    heroObserver.observe(hero);
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (heroVideo) heroVideo.pause();
      pauseCinemaVideo();
      if (iceAudio && iceAudio.context.state === "running") {
        iceAudio.context.suspend();
      }
      return;
    }

    if (heroVideo && heroVisible) {
      heroVideo.muted = !soundEnabled;
      safePlay(heroVideo);
    }

    if (iceAudio && soundEnabled && iceAudio.context.state === "suspended") {
      iceAudio.context.resume();
    }
  });

  /* ---------- Reveal choreography ---------- */

  const revealItems = Array.from(document.querySelectorAll(".reveal"));

  document.querySelectorAll(".scene").forEach(function (scene) {
    scene.querySelectorAll(".reveal").forEach(function (element, index) {
      element.style.transitionDelay = String(Math.min(index, 5) * 65) + "ms";
    });
  });

  if (reducedMotion || !("IntersectionObserver" in window)) {
    revealItems.forEach(function (element) {
      element.classList.add("is-visible");
    });
  } else {
    const revealObserver = new IntersectionObserver(function (entries, observer) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, {
      threshold: 0.14,
      rootMargin: "0px 0px -8% 0px"
    });

    revealItems.forEach(function (element) {
      revealObserver.observe(element);
    });
  }

  /* ---------- Scroll progress, chapter state, and parallax ---------- */

  const scenes = Array.from(document.querySelectorAll(".scene[data-scene]"));
  const sceneLinks = Array.from(document.querySelectorAll("[data-scene-link]"));
  const parallaxItems = Array.from(document.querySelectorAll("[data-parallax]"));
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const themeColors = {
    light: "#b9e2e8",
    warm: "#d94a3a",
    dark: "#174d5b"
  };
  let currentSceneId = "";
  let scrollTicking = false;

  function setActiveScene(scene) {
    if (!scene || scene.id === currentSceneId) return;
    currentSceneId = scene.id;

    const theme = scene.dataset.theme || "light";
    body.dataset.theme = theme;
    if (themeMeta) themeMeta.setAttribute("content", themeColors[theme] || themeColors.light);

    sceneLinks.forEach(function (link) {
      const active = link.dataset.sceneLink === currentSceneId;
      link.classList.toggle("is-active", active);
      if (active) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  function updateScrollScene() {
    scrollTicking = false;
    const viewportHeight = window.innerHeight || 1;
    const scrollable = Math.max(1, root.scrollHeight - viewportHeight);
    const progress = Math.min(1, Math.max(0, window.scrollY / scrollable));
    root.style.setProperty("--scroll-progress", progress.toFixed(4));

    let activeScene = scenes[0];
    const marker = viewportHeight * 0.48;

    scenes.forEach(function (scene) {
      const rect = scene.getBoundingClientRect();
      if (rect.top <= marker && rect.bottom > marker) activeScene = scene;
    });
    setActiveScene(activeScene);

    if (!reducedMotion && !mobileViewport) {
      const maxDistance = viewportHeight * 1.4;
      parallaxItems.forEach(function (element) {
        const rect = element.getBoundingClientRect();
        if (rect.bottom < -viewportHeight || rect.top > viewportHeight * 2) return;
        const centerOffset = viewportHeight * 0.5 - (rect.top + rect.height * 0.5);
        const normalized = Math.max(-1, Math.min(1, centerOffset / maxDistance));
        const depth = Number(element.dataset.parallax || 0);
        element.style.setProperty("--parallax-y", (normalized * depth).toFixed(2) + "px");
      });
    }
  }

  function requestScrollUpdate() {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(updateScrollScene);
  }

  window.addEventListener("scroll", requestScrollUpdate, { passive: true });
  window.addEventListener("resize", requestScrollUpdate);
  updateScrollScene();

  /* ---------- Hero pointer depth and footprints ---------- */

  if (hero && finePointer && !reducedMotion) {
    const pointerLayers = Array.from(hero.querySelectorAll("[data-pointer-layer]"));
    const footprintLayer = document.getElementById("hero-footprints");
    let previousFootX = 0;
    let previousFootY = 0;
    let previousFootTime = 0;
    let footSide = 1;

    hero.addEventListener("pointermove", function (event) {
      const rect = hero.getBoundingClientRect();
      const normalizedX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      const normalizedY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;

      pointerLayers.forEach(function (layer) {
        const depth = Number(layer.dataset.pointerLayer || 0);
        layer.style.setProperty("--pointer-x", (normalizedX * depth * 18).toFixed(2) + "px");
        layer.style.setProperty("--pointer-y", (normalizedY * depth * 13).toFixed(2) + "px");
      });

      if (!footprintLayer || event.target.closest("a, button")) return;

      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;
      const distance = Math.hypot(localX - previousFootX, localY - previousFootY);
      const now = performance.now();

      if (distance < 46 || now - previousFootTime < 72) return;

      const angle = Math.atan2(localY - previousFootY, localX - previousFootX) * 180 / Math.PI + 90;
      const footprint = document.createElement("span");
      footprint.className = "pointer-footprint";
      footprint.style.left = String(localX + footSide * 7) + "px";
      footprint.style.top = String(localY) + "px";
      footprint.style.setProperty("--foot-rotate", angle.toFixed(1) + "deg");
      footprintLayer.appendChild(footprint);
      footprint.addEventListener("animationend", function () {
        footprint.remove();
      }, { once: true });

      while (footprintLayer.children.length > 18) {
        footprintLayer.firstElementChild.remove();
      }

      previousFootX = localX;
      previousFootY = localY;
      previousFootTime = now;
      footSide *= -1;
    });

    hero.addEventListener("pointerleave", function () {
      pointerLayers.forEach(function (layer) {
        layer.style.setProperty("--pointer-x", "0px");
        layer.style.setProperty("--pointer-y", "0px");
      });
    });
  }

  /* ---------- Directional image tilt and magnetic clay buttons ---------- */

  if (finePointer && !reducedMotion) {
    document.querySelectorAll("[data-tilt]").forEach(function (element) {
      element.addEventListener("pointermove", function (event) {
        const rect = element.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        element.style.setProperty("--tilt-rotate", (x * 3.4).toFixed(2) + "deg");
      });

      element.addEventListener("pointerleave", function () {
        element.style.setProperty("--tilt-rotate", "0deg");
      });
    });

    document.querySelectorAll(".clay-button").forEach(function (button) {
      button.addEventListener("pointermove", function (event) {
        const rect = button.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width - 0.5) * 12;
        const y = ((event.clientY - rect.top) / rect.height - 0.5) * 8;
        button.style.setProperty("--mag-x", x.toFixed(1) + "px");
        button.style.setProperty("--mag-y", y.toFixed(1) + "px");
      });

      button.addEventListener("pointerleave", function () {
        button.style.setProperty("--mag-x", "0px");
        button.style.setProperty("--mag-y", "0px");
      });
    });
  }

  /* ---------- Episode directory dialog ---------- */

  const episodeButton = document.getElementById("episode-button");
  const episodeDialog = document.getElementById("episode-dialog");
  const closeEpisodes = document.querySelector("[data-close-episodes]");

  if (episodeButton && episodeDialog) {
    episodeButton.addEventListener("click", function () {
      episodeDialog.showModal();
    });

    if (closeEpisodes) {
      closeEpisodes.addEventListener("click", function () {
        episodeDialog.close();
      });
    }

    episodeDialog.querySelectorAll("[data-dialog-link]").forEach(function (link) {
      link.addEventListener("click", function () {
        episodeDialog.close();
      });
    });

    episodeDialog.addEventListener("click", function (event) {
      if (event.target === episodeDialog) episodeDialog.close();
    });
  }

  /* ---------- Click-to-load official Pingu dance film ---------- */

  const cinemaDialog = document.getElementById("cinema-dialog");
  const cinemaPlayer = document.getElementById("cinema-player");
  const openCinemaButtons = document.querySelectorAll("[data-open-cinema]");
  const cinemaChoiceButtons = Array.from(document.querySelectorAll("[data-cinema-video]"));
  const closeCinema = document.querySelector("[data-close-cinema]");
  const cinemaTitle = document.getElementById("cinema-title");
  const cinemaSourceLink = document.getElementById("cinema-source-link");
  const cinemaOrigin = "https://www.youtube-nocookie.com";
  let activeCinemaVideoId = "OwUkHDnToXk";
  let activeCinemaTitle = "Pingu’s Boogaloo";
  let activeCinemaUrl = "https://www.youtube.com/watch?v=OwUkHDnToXk";
  let cinemaSoundWasEnabled = false;
  let cinemaFrame = null;

  function buildCinemaEmbedUrl(videoId) {
    return cinemaOrigin + "/embed/" + videoId
      + "?autoplay=1&rel=0&playsinline=1&modestbranding=1&enablejsapi=1";
  }

  function disposeCinemaFrame() {
    pauseCinemaVideo();
    if (!cinemaFrame) return;
    cinemaFrame.src = "about:blank";
    cinemaFrame.remove();
    cinemaFrame = null;
  }

  function mountCinema() {
    if (!cinemaPlayer) return;
    disposeCinemaFrame();
    const frame = document.createElement("iframe");

    frame.src = buildCinemaEmbedUrl(activeCinemaVideoId);
    frame.title = activeCinemaTitle + "（含原视频声音）";
    frame.loading = "eager";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    frame.allowFullscreen = true;
    frame.addEventListener("error", function () {
      announce("当前 Pingu 舞蹈视频暂时无法载入，请使用下方 YouTube 链接观看");
    }, { once: true });

    cinemaFrame = frame;
    cinemaPlayer.replaceChildren(frame);
  }

  function pauseCinemaVideo() {
    if (!cinemaFrame || !cinemaFrame.contentWindow) return;
    cinemaFrame.contentWindow.postMessage(JSON.stringify({
      event: "command",
      func: "pauseVideo",
      args: []
    }), cinemaOrigin);
  }

  function unmountCinema() {
    if (!cinemaPlayer) return;
    disposeCinemaFrame();

    const note = document.createElement("span");
    note.textContent = "Pingu 的双片冰原舞会将在这里开始";
    cinemaPlayer.replaceChildren(note);
  }

  function selectCinemaVideo(button, shouldAnnounce) {
    if (!button) return;

    activeCinemaVideoId = button.dataset.cinemaVideo || activeCinemaVideoId;
    activeCinemaTitle = button.dataset.cinemaTitle || activeCinemaTitle;
    activeCinemaUrl = button.dataset.cinemaUrl || activeCinemaUrl;

    cinemaChoiceButtons.forEach(function (choice) {
      choice.setAttribute("aria-pressed", String(choice === button));
    });

    if (cinemaTitle) cinemaTitle.textContent = activeCinemaTitle;
    if (cinemaSourceLink) cinemaSourceLink.href = activeCinemaUrl;
    if (cinemaDialog && cinemaDialog.open) mountCinema();
    if (shouldAnnounce) announce("已切换到 " + activeCinemaTitle + "，播放的是原视频声音");
  }

  function openCinema() {
    if (!cinemaDialog || cinemaDialog.open) return;
    if (heroVideo) {
      heroVideo.pause();
      heroVideo.muted = true;
    }

    cinemaSoundWasEnabled = soundEnabled;
    if (soundEnabled) {
      soundEnabled = false;
      setIceSound(false);
      updateSoundButton();
    }

    cinemaDialog.showModal();
    mountCinema();
    announce("已打开 Pingu 双片冰原舞会，当前播放 " + activeCinemaTitle + " 的原视频声音");
  }

  function restoreHeroAfterCinema() {
    unmountCinema();

    if (cinemaSoundWasEnabled && !soundEnabled) {
      soundEnabled = true;
      updateSoundButton();
      setIceSound(true).then(function (available) {
        if (available) return;
        soundEnabled = false;
        updateSoundButton();
      });
    }

    if (heroVideo && heroVisible && !document.hidden) {
      heroVideo.muted = !soundEnabled;
      heroVideo.volume = 0.72;
      safePlay(heroVideo);
    }

    cinemaSoundWasEnabled = false;
  }

  openCinemaButtons.forEach(function (button) {
    button.addEventListener("click", openCinema);
  });

  cinemaChoiceButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      selectCinemaVideo(button, true);
    });
  });

  if (cinemaChoiceButtons.length > 0) {
    selectCinemaVideo(cinemaChoiceButtons[0], false);
  }

  if (cinemaDialog) {
    cinemaDialog.addEventListener("close", restoreHeroAfterCinema);
    cinemaDialog.addEventListener("click", function (event) {
      if (event.target === cinemaDialog) cinemaDialog.close();
    });
  }

  if (closeCinema && cinemaDialog) {
    closeCinema.addEventListener("click", function () {
      cinemaDialog.close();
    });
  }

  /* ---------- Replay ---------- */

  const replayButton = document.getElementById("replay-button");

  if (replayButton) {
    replayButton.addEventListener("click", function () {
      body.classList.add("is-replaying");
      window.scrollTo({
        top: 0,
        behavior: reducedMotion ? "auto" : "smooth"
      });
      window.setTimeout(function () {
        body.classList.remove("is-replaying");
        if (heroVideo) safePlay(heroVideo);
      }, reducedMotion ? 50 : 900);
      announce("正在返回冰原起点");
    });
  }

  /* ---------- Keyboard NOOT Easter egg ---------- */

  const nootSurprise = document.getElementById("noot-surprise");
  const nootBalls = document.getElementById("noot-balls");
  let nootBuffer = "";
  let nootTriggered = false;
  let nootTimer = 0;

  function buildNootBalls() {
    if (!nootBalls || nootBalls.children.length) return;
    const colors = ["#f39a35", "#f2cd4d", "#b9e2e8", "#d94a3a", "#f7f3e9"];

    for (let index = 0; index < 15; index += 1) {
      const ball = document.createElement("i");
      ball.className = "noot-ball";
      const x = 4 + ((index * 31) % 92);
      const y = 8 + ((index * 47) % 78);
      const size = 1.8 + (index % 5) * 0.85;
      ball.style.setProperty("--ball-x", String(x) + "%");
      ball.style.setProperty("--ball-y", String(y) + "%");
      ball.style.setProperty("--ball-size", size.toFixed(2) + "rem");
      ball.style.setProperty("--ball-color", colors[index % colors.length]);
      ball.style.setProperty("--ball-delay", String((index % 6) * 45) + "ms");
      ball.style.setProperty("--ball-radius", (42 + index % 17) + "% " + (58 - index % 13) + "% " + (45 + index % 11) + "% " + (55 - index % 9) + "%");
      nootBalls.appendChild(ball);
    }
  }

  function closeNoot() {
    window.clearTimeout(nootTimer);
    body.classList.remove("noot-mode");
    if (nootSurprise) {
      nootSurprise.classList.remove("is-active");
      nootSurprise.setAttribute("aria-hidden", "true");
    }
  }

  function triggerNoot() {
    if (nootTriggered || !nootSurprise || reducedMotion) {
      if (reducedMotion) announce("NOOT NOOT!");
      return;
    }
    nootTriggered = true;
    buildNootBalls();
    body.classList.add("noot-mode");
    nootSurprise.classList.add("is-active");
    nootSurprise.setAttribute("aria-hidden", "false");
    announce("NOOT NOOT 彩蛋已触发");
    nootTimer = window.setTimeout(closeNoot, 2850);
  }

  document.addEventListener("keydown", function (event) {
    const target = event.target;
    const editable = target && (target.matches("input, textarea, select") || target.isContentEditable);

    if (event.key === "Escape" && nootSurprise && nootSurprise.classList.contains("is-active")) {
      closeNoot();
      return;
    }

    if (editable || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
    nootBuffer = (nootBuffer + event.key.toUpperCase()).slice(-4);
    if (nootBuffer === "NOOT") triggerNoot();
  });
})();
