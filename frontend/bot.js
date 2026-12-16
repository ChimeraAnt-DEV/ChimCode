/* ============================================================
   Mochi — the ChimCode tutor.

   A single 2D character drawn with canvas paths: rounded head and
   visor, antenna, ear pods, torso with a glowing core, articulated
   arms with hands, and legs with knees and feet. Poses include a
   real thumbs-up, a wave, thinking and celebration.

   States: idle, talking, happy, thinking, sad, wave, thumbsup,
   point, celebrate.
   ============================================================ */
(function () {
  const PALETTES = {
    idle:     { shell: "#3d6fd6", shellDark: "#22458f", shellLight: "#6fa4ff", glow: "#4fd8ff", eye: "#8ff3ff", accent: "#2f7bff", mouth: "#9fe9ff" },
    talking:  { shell: "#4779e6", shellDark: "#264a98", shellLight: "#7db0ff", glow: "#6ff0e2", eye: "#b6fff6", accent: "#22d3ee", mouth: "#c8fff9" },
    happy:    { shell: "#ffc857", shellDark: "#c78a20", shellLight: "#ffe09a", glow: "#ffd166", eye: "#fff6d8", accent: "#ffb020", mouth: "#fff0b8" },
    thinking: { shell: "#5b7fd1", shellDark: "#334b8a", shellLight: "#8fb0ff", glow: "#a78bfa", eye: "#d6c9ff", accent: "#8b5cf6", mouth: "#d9ceff" },
    sad:      { shell: "#5a6f96", shellDark: "#34435f", shellLight: "#8ea3c7", glow: "#7f9bc9", eye: "#b9c8e2", accent: "#5f7aa8", mouth: "#b9c8e2" },
    wave:     { shell: "#4b7ee8", shellDark: "#28509c", shellLight: "#82b4ff", glow: "#4fd8ff", eye: "#a9f4ff", accent: "#2f7bff", mouth: "#c4f7ff" },
    thumbsup: { shell: "#4b86f0", shellDark: "#2955a4", shellLight: "#8bbaff", glow: "#4fd8ff", eye: "#a9f4ff", accent: "#2f7bff", mouth: "#c4f7ff" },
    point:    { shell: "#4b7ee8", shellDark: "#28509c", shellLight: "#82b4ff", glow: "#4fd8ff", eye: "#a9f4ff", accent: "#2f7bff", mouth: "#c4f7ff" },
    celebrate:{ shell: "#ffd166", shellDark: "#cf9526", shellLight: "#ffe7a6", glow: "#ff8fab", eye: "#fff7dd", accent: "#ff8fab", mouth: "#fff0b8" },
  };

  function rr(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function capsule(ctx, x1, y1, x2, y2, width) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const nx = Math.cos(angle + Math.PI / 2) * width / 2;
    const ny = Math.sin(angle + Math.PI / 2) * width / 2;
    ctx.beginPath();
    ctx.moveTo(x1 + nx, y1 + ny);
    ctx.lineTo(x2 + nx, y2 + ny);
    ctx.arc(x2, y2, width / 2, angle + Math.PI / 2, angle - Math.PI / 2, true);
    ctx.lineTo(x1 - nx, y1 - ny);
    ctx.arc(x1, y1, width / 2, angle - Math.PI / 2, angle + Math.PI / 2, true);
    ctx.closePath();
  }

  function hand(ctx, x, y, angle, p, scale, open) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    const grad = ctx.createLinearGradient(-8, -8, 8, 8);
    grad.addColorStop(0, p.shellLight);
    grad.addColorStop(1, p.shellDark);
    ctx.fillStyle = grad;
    ctx.strokeStyle = "rgba(4, 10, 24, .45)";
    ctx.lineWidth = 1.4;
    // palm
    ctx.beginPath();
    ctx.arc(0, 0, 6.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // three fingers
    for (let i = -1; i <= 1; i += 1) {
      ctx.save();
      ctx.rotate(i * 0.28);
      capsule(ctx, 4, i * 2.4, open ? 10.5 : 8.2, i * 3.6, 3.1);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // thumb
    ctx.save();
    ctx.rotate(-1.15);
    capsule(ctx, 3.5, -3.5, 10.5, -4.2, 3.4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function thumbsHand(ctx, x, y, p, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const grad = ctx.createLinearGradient(-8, -8, 8, 8);
    grad.addColorStop(0, p.shellLight);
    grad.addColorStop(1, p.shellDark);
    ctx.fillStyle = grad;
    ctx.strokeStyle = "rgba(4, 10, 24, .45)";
    ctx.lineWidth = 1.4;
    // fist
    rr(ctx, -7, -4, 14, 12, 5);
    ctx.fill();
    ctx.stroke();
    // knuckles
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.arc(i * 3.4, 5.5, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(4, 10, 24, .22)";
      ctx.fill();
    }
    // thumb pointing up
    ctx.fillStyle = grad;
    capsule(ctx, -5.2, -3, -5.8, -13.5, 4.4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-5.8, -14, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawLeg(ctx, hipX, hipY, kneeX, kneeY, footX, footY, p, s) {
    ctx.strokeStyle = p.shellDark;
    ctx.lineCap = "round";
    ctx.lineWidth = 10 * s;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.quadraticCurveTo(kneeX, kneeY - 2 * s, kneeX, kneeY);
    ctx.stroke();
    ctx.lineWidth = 8 * s;
    ctx.beginPath();
    ctx.moveTo(kneeX, kneeY);
    ctx.quadraticCurveTo(footX - 1 * s, footY - 3 * s, footX, footY);
    ctx.stroke();
    // knee cap
    ctx.fillStyle = p.shellLight;
    ctx.beginPath();
    ctx.arc(kneeX, kneeY, 4.2 * s, 0, Math.PI * 2);
    ctx.fill();
    // foot
    ctx.fillStyle = p.shellDark;
    rr(ctx, footX - 7 * s, footY - 3 * s, 16 * s, 8 * s, 4 * s);
    ctx.fill();
    ctx.fillStyle = p.shellLight;
    rr(ctx, footX - 5 * s, footY - 2 * s, 10 * s, 3 * s, 1.5 * s);
    ctx.fill();
  }

  function drawMochi(ctx, W, H, t, state, mochi) {
    const p = PALETTES[state] || PALETTES.idle;
    const s = Math.min(W / 120, H / 150);
    const bob = Math.sin(t * 0.0022) * 2.6 + (state === "happy" || state === "celebrate" ? Math.abs(Math.sin(t * 0.006)) * 4 : 0);
    const tilt = Math.sin(t * 0.0014) * 0.025;
    const blinkPhase = mochi ? mochi.blink : 0;
    const eyeOpen = blinkPhase > 0 ? 0.12 : 1;
    const mouthOpen = state === "talking" ? (Math.sin(t * 0.018) + 1) / 2 : 0;
    const armSwing = Math.sin(t * 0.0021) * 0.08;

    ctx.save();
    ctx.translate(W / 2, H / 2 + bob * s);
    ctx.rotate(tilt);
    ctx.scale(s, s);
    ctx.translate(-60, -75);

    // shadow
    const shadow = ctx.createRadialGradient(60, 143, 2, 60, 143, 34);
    shadow.addColorStop(0, "rgba(20, 50, 110, .45)");
    shadow.addColorStop(1, "rgba(20, 50, 110, 0)");
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(60, 143, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // legs
    drawLeg(ctx, 47, 103, 44, 120, 42, 137, p, 1);
    drawLeg(ctx, 73, 103, 76, 120, 78, 137, p, 1);

    // torso
    const bodyGrad = ctx.createLinearGradient(36, 62, 84, 112);
    bodyGrad.addColorStop(0, p.shellLight);
    bodyGrad.addColorStop(0.45, p.shell);
    bodyGrad.addColorStop(1, p.shellDark);
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = "rgba(3, 9, 22, .5)";
    ctx.lineWidth = 2;
    rr(ctx, 36, 62, 48, 46, 18);
    ctx.fill();
    ctx.stroke();

    // chest core
    ctx.save();
    ctx.shadowColor = p.glow;
    ctx.shadowBlur = 14;
    const core = ctx.createRadialGradient(57, 81, 1, 60, 84, 12);
    core.addColorStop(0, "#ffffff");
    core.addColorStop(0.35, p.glow);
    core.addColorStop(1, "rgba(20, 80, 160, .15)");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(60, 84, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(255, 255, 255, .35)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(60, 84, 9, 0, Math.PI * 2);
    ctx.stroke();

    // shoulder joints
    ctx.fillStyle = p.shellDark;
    ctx.beginPath(); ctx.arc(37, 71, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(83, 71, 6.5, 0, Math.PI * 2); ctx.fill();

    // left arm
    const leftElbowX = 28 + Math.sin(t * 0.002) * 1.5;
    const leftElbowY = 88;
    const leftHandX = 25;
    const leftHandY = 104;
    ctx.strokeStyle = p.shellDark;
    ctx.lineCap = "round";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(37, 71);
    ctx.quadraticCurveTo(leftElbowX, leftElbowY - 2, leftElbowX, leftElbowY);
    ctx.stroke();
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(leftElbowX, leftElbowY);
    ctx.quadraticCurveTo(leftHandX, leftHandY - 4, leftHandX, leftHandY);
    ctx.stroke();
    hand(ctx, leftHandX, leftHandY, 0.2, p, 1, true);

    // right arm pose
    let rightElbowX = 92;
    let rightElbowY = 88;
    let rightHandX = 95;
    let rightHandY = 103;
    let pose = state;
    if (state === "happy" || state === "celebrate" || state === "thumbsup") {
      rightElbowX = 96; rightElbowY = 82; rightHandX = 101; rightHandY = 67;
    } else if (state === "wave") {
      rightElbowX = 98; rightElbowY = 78; rightHandX = 100; rightHandY = 55;
    } else if (state === "thinking") {
      rightElbowX = 88; rightElbowY = 92; rightHandX = 76; rightHandY = 76;
    } else if (state === "sad") {
      rightElbowX = 90; rightElbowY = 95; rightHandX = 88; rightHandY = 108;
    }

    ctx.strokeStyle = p.shellDark;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(83, 71);
    ctx.quadraticCurveTo(rightElbowX, rightElbowY - 2, rightElbowX, rightElbowY);
    ctx.stroke();
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(rightElbowX, rightElbowY);
    ctx.quadraticCurveTo(rightHandX, rightHandY - 4, rightHandX, rightHandY);
    ctx.stroke();

    if (state === "happy" || state === "celebrate" || state === "thumbsup") {
      thumbsHand(ctx, rightHandX + 1, rightHandY, p, 1.05);
    } else if (state === "wave") {
      hand(ctx, rightHandX, rightHandY, -0.3 + Math.sin(t * 0.01) * 0.45, p, 1.05, true);
    } else if (state === "thinking") {
      hand(ctx, rightHandX, rightHandY, 0.5, p, 0.95, false);
    } else {
      hand(ctx, rightHandX, rightHandY, 0.2, p, 1, true);
    }

    // neck
    ctx.fillStyle = p.shellDark;
    rr(ctx, 52, 57, 16, 9, 4);
    ctx.fill();

    // head
    const headGrad = ctx.createLinearGradient(30, 16, 90, 66);
    headGrad.addColorStop(0, p.shellLight);
    headGrad.addColorStop(0.5, p.shell);
    headGrad.addColorStop(1, p.shellDark);
    ctx.fillStyle = headGrad;
    ctx.strokeStyle = "rgba(3, 9, 22, .5)";
    ctx.lineWidth = 2;
    rr(ctx, 30, 16, 60, 48, 21);
    ctx.fill();
    ctx.stroke();

    // ear pods
    ctx.fillStyle = p.shellDark;
    ctx.beginPath(); ctx.arc(28, 41, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(92, 41, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.glow;
    ctx.beginPath(); ctx.arc(28, 41, 2.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(92, 41, 2.1, 0, Math.PI * 2); ctx.fill();

    // antenna
    ctx.strokeStyle = p.shellDark;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(60, 16);
    ctx.quadraticCurveTo(60 + Math.sin(t * 0.002) * 2, 10, 60, 6);
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = p.glow;
    ctx.shadowBlur = 10;
    ctx.fillStyle = p.glow;
    ctx.beginPath();
    ctx.arc(60 + Math.sin(t * 0.002) * 2, 5.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // visor
    const visor = ctx.createLinearGradient(38, 28, 82, 55);
    visor.addColorStop(0, "rgba(6, 16, 36, .96)");
    visor.addColorStop(1, "rgba(12, 30, 62, .96)");
    ctx.fillStyle = visor;
    rr(ctx, 38, 28, 44, 25, 10);
    ctx.fill();
    ctx.strokeStyle = "rgba(120, 190, 255, .28)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // eyes
    ctx.save();
    ctx.shadowColor = p.eye;
    ctx.shadowBlur = 8;
    ctx.fillStyle = p.eye;
    const eyeY = 40;
    if (state === "sad") {
      ctx.beginPath(); ctx.arc(50, eyeY + 1, 3.1, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(70, eyeY + 1, 3.1, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = p.eye;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(45, 35); ctx.lineTo(53, 37); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(75, 35); ctx.lineTo(67, 37); ctx.stroke();
    } else if (state === "happy" || state === "celebrate") {
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = p.eye;
      ctx.beginPath(); ctx.arc(50, eyeY + 1, 4, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      ctx.beginPath(); ctx.arc(70, eyeY + 1, 4, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    } else {
      const eyeH = 6.2 * eyeOpen;
      ctx.beginPath(); ctx.ellipse(50, eyeY, 3.2, eyeH / 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(70, eyeY, 3.2, eyeH / 2, 0, 0, Math.PI * 2); ctx.fill();
      // pupil highlights
      ctx.fillStyle = "rgba(255,255,255,.75)";
      ctx.beginPath(); ctx.arc(51.2, eyeY - 1.2, 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(71.2, eyeY - 1.2, 0.9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // mouth
    ctx.fillStyle = p.mouth;
    if (state === "talking") {
      const h = 1.6 + mouthOpen * 3.4;
      rr(ctx, 55, 48, 10, h, 2);
      ctx.fill();
    } else if (state === "happy" || state === "celebrate") {
      ctx.strokeStyle = p.mouth;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(60, 46, 4.4, 0.2, Math.PI - 0.2);
      ctx.stroke();
    } else if (state === "sad") {
      ctx.strokeStyle = p.mouth;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(60, 52, 3.6, Math.PI + 0.25, Math.PI * 2 - 0.25);
      ctx.stroke();
    } else {
      ctx.strokeStyle = p.mouth;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(56, 48);
      ctx.quadraticCurveTo(60, 50.5, 64, 48);
      ctx.stroke();
    }

    // cheeks
    ctx.fillStyle = "rgba(255, 120, 170, .16)";
    ctx.beginPath(); ctx.arc(44, 47, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(76, 47, 4, 0, Math.PI * 2); ctx.fill();

    // thinking dots
    if (state === "thinking") {
      for (let i = 0; i < 3; i += 1) {
        const a = t * 0.004 + i * 2.1;
        ctx.fillStyle = "rgba(167, 139, 250, " + (0.35 + 0.3 * Math.sin(a)) + ")";
        ctx.beginPath();
        ctx.arc(98 + Math.cos(a) * 5, 40 + Math.sin(a) * 5, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // celebration sparkles
    if (state === "celebrate" || state === "happy") {
      const count = state === "celebrate" ? 8 : 4;
      for (let i = 0; i < count; i += 1) {
        const a = t * 0.003 + (i * Math.PI * 2) / count;
        const radius = 34 + Math.sin(t * 0.004 + i) * 8;
        ctx.fillStyle = i % 2 ? "rgba(79, 216, 255, .75)" : "rgba(255, 209, 102, .8)";
        ctx.beginPath();
        ctx.arc(60 + Math.cos(a) * radius, 60 + Math.sin(a) * radius * 0.7, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  class Mochi {
    constructor(container, size, opts) {
      this.container = container;
      this.size = size || 150;
      this.opts = opts || {};
      this.state = "idle";
      this.t0 = performance.now();
      this.blink = 0;
      this.nextBlink = 90;
      this.talkUntil = 0;
      this.visible = true;
      this.running = false;
      this.raf = null;
      this.reduced = !!window.CHIMCODE_REDUCED_MOTION ||
        (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

      this.canvas = document.createElement("canvas");
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = this.size;
      this.h = this.size * 1.25;
      this.canvas.width = Math.round(this.w * dpr);
      this.canvas.height = Math.round(this.h * dpr);
      this.canvas.style.width = this.w + "px";
      this.canvas.style.height = this.h + "px";
      this.canvas.className = "mochi-canvas";
      this.ctx = this.canvas.getContext("2d");
      this.ctx.scale(dpr, dpr);

      container.innerHTML = "";
      const glow = document.createElement("div");
      glow.className = "bot-glow";
      container.appendChild(glow);
      container.appendChild(this.canvas);
      container.classList.add("mochi-host");

      if (typeof IntersectionObserver !== "undefined") {
        this.observer = new IntersectionObserver((entries) => {
          this.visible = entries.some((e) => e.isIntersecting);
          if (this.visible) this.start(); else this.stop();
        }, { rootMargin: "80px" });
        this.observer.observe(container);
      }
      this.onVisibility = () => {
        if (document.hidden) this.stop(); else if (this.visible) this.start();
      };
      document.addEventListener("visibilitychange", this.onVisibility);
      this.start();
    }

    start() {
      if (this.running || !this.visible || (typeof document !== "undefined" && document.hidden)) return;
      this.running = true;
      if (this.reduced) {
        this.drawOnce();
        return;
      }
      this.loop = this.loop.bind(this);
      this.raf = requestAnimationFrame(this.loop);
    }

    drawOnce() {
      this.ctx.clearRect(0, 0, this.w, this.h);
      drawMochi(this.ctx, this.w, this.h, 1200, this.state === "talking" ? "happy" : this.state, this);
    }

    stop() {
      this.running = false;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = null;
    }

    setState(state) {
      if (PALETTES[state]) this.state = state;
      if (this.reduced) this.drawOnce();
    }

    talk(ms) {
      this.setState("talking");
      this.talkUntil = performance.now() + (ms || 1800);
    }

    wave(ms) {
      this.setState("wave");
      this.talkUntil = performance.now() + (ms || 2200);
    }

    celebrate(ms) {
      this.setState("celebrate");
      this.talkUntil = performance.now() + (ms || 2600);
    }

    loop(now) {
      if (!this.running) return;
      if (this.talkUntil && now > this.talkUntil) {
        this.talkUntil = 0;
        this.setState("idle");
      }
      this.nextBlink -= 1;
      if (this.nextBlink <= 0) { this.blink = 8; this.nextBlink = 100 + Math.random() * 160; }
      if (this.blink > 0) this.blink -= 1;

      this.ctx.clearRect(0, 0, this.w, this.h);
      try {
        drawMochi(this.ctx, this.w, this.h, now - this.t0, this.state, this);
        this.container.dataset.mochi = "ok";
      } catch (e) {
        this.container.dataset.mochi = "error:" + (e && e.message ? e.message : String(e));
      }
      this.raf = requestAnimationFrame(this.loop);
    }

    destroy() {
      this.stop();
      if (this.observer) this.observer.disconnect();
      document.removeEventListener("visibilitychange", this.onVisibility);
    }
  }

  window.Mochi = Mochi;
  window.ChimMochi = { draw: drawMochi, palettes: PALETTES };
})();
