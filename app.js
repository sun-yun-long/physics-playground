/**
 * Physics Playground — Application Layer
 * Scenes, rendering, interaction, UI binding
 */

(function () {
  'use strict';

  // ─── Canvas Setup ───
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  let W, H;

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
    world.bounds = { x: 0, y: 0, w: W, h: H };
  }

  window.addEventListener('resize', resize);

  // ─── World ───
  const world = new PhysicsWorld();
  resize();

  // ─── State ───
  let paused = false;
  let mouseMode = 'attract'; // attract | repel | spawn | drag
  let mouseRadius = 100;
  let mouseDown = false;
  let mouseX = 0, mouseY = 0;
  let draggedParticle = null;
  let showPanel = true;
  let lastTime = performance.now();
  let frameCount = 0;
  let fpsDisplay = 0;
  let fpsTimer = 0;

  // ─── Color Helpers ───
  function hslColor(h, s, l, a = 1) {
    return `hsla(${h % 360}, ${s}%, ${l}%, ${a})`;
  }

  function particleColor(p) {
    if (p.type === 'fluid') {
      const v = Math.min(p.speed * 8, 1);
      return hslColor(200 + v * 40, 70 + v * 20, 55 + v * 15);
    }
    const v = Math.min(p.speed * 5, 1);
    return hslColor(p.hue + v * 30, 70 + v * 20, 55 + v * 20);
  }

  // ─── Rendering ───
  function render() {
    ctx.fillStyle = 'rgba(10, 10, 15, 0.25)';
    ctx.fillRect(0, 0, W, H);

    // Draw springs (subtle)
    ctx.lineWidth = 0.5;
    for (const s of world.springs) {
      const alpha = 0.15;
      ctx.strokeStyle = hslColor(220, 40, 60, alpha);
      ctx.beginPath();
      ctx.moveTo(s.a.pos.x, s.a.pos.y);
      ctx.lineTo(s.b.pos.x, s.b.pos.y);
      ctx.stroke();
    }

    // Draw particles
    for (const p of world.particles) {
      const color = particleColor(p);
      const glow = Math.min(p.speed * 2, 6);

      if (glow > 1) {
        ctx.shadowColor = color;
        ctx.shadowBlur = glow;
      } else {
        ctx.shadowBlur = 0;
      }

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.pos.x, p.pos.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // Draw mouse influence area
    if (mouseDown && mouseMode !== 'spawn') {
      const grad = ctx.createRadialGradient(mouseX, mouseY, 0, mouseX, mouseY, mouseRadius);
      if (mouseMode === 'attract') {
        grad.addColorStop(0, 'rgba(108, 92, 231, 0.15)');
        grad.addColorStop(1, 'rgba(108, 92, 231, 0)');
      } else if (mouseMode === 'repel') {
        grad.addColorStop(0, 'rgba(255, 100, 100, 0.15)');
        grad.addColorStop(1, 'rgba(255, 100, 100, 0)');
      } else if (mouseMode === 'drag') {
        grad.addColorStop(0, 'rgba(100, 255, 150, 0.1)');
        grad.addColorStop(1, 'rgba(100, 255, 150, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(mouseX, mouseY, mouseRadius, 0, Math.PI * 2);
      ctx.fill();

      // Ring
      ctx.strokeStyle = mouseMode === 'repel'
        ? 'rgba(255, 100, 100, 0.25)'
        : mouseMode === 'drag'
        ? 'rgba(100, 255, 150, 0.25)'
        : 'rgba(108, 92, 231, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mouseX, mouseY, mouseRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Dragged particle highlight
    if (draggedParticle) {
      ctx.strokeStyle = 'rgba(100, 255, 150, 0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(draggedParticle.pos.x, draggedParticle.pos.y, draggedParticle.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // ─── Mouse Interaction ───
  function applyMouseForce() {
    if (!mouseDown) return;

    if (mouseMode === 'drag' && draggedParticle) {
      draggedParticle.pos.x = mouseX;
      draggedParticle.pos.y = mouseY;
      draggedParticle.prevPos.x = mouseX;
      draggedParticle.prevPos.y = mouseY;
      return;
    }

    if (mouseMode === 'spawn') return;

    const strength = mouseMode === 'attract' ? 0.8 : -1.2;
    const mp = new Vec2(mouseX, mouseY);

    for (const p of world.particles) {
      if (p.pinned) continue;
      const dist = mp.dist(p.pos);
      if (dist < mouseRadius && dist > 1) {
        const dir = mp.sub(p.pos).norm();
        const force = strength * (1 - dist / mouseRadius) * 0.5;
        p.applyForce(dir.x * force, dir.y * force);
      }
    }
  }

  // ─── Main Loop ───
  function loop(now) {
    requestAnimationFrame(loop);

    const dt = Math.min((now - lastTime) / 16.67, 3);
    lastTime = now;

    // FPS counter
    frameCount++;
    fpsTimer += now - (lastTime - dt * 16.67);
    if (frameCount % 30 === 0) {
      fpsDisplay = Math.round(1000 / ((now - (lastTime - dt * 16.67)) || 16));
      document.getElementById('fps').textContent = `FPS: ${Math.min(fpsDisplay, 999)}`;
      document.getElementById('particle-count').textContent = `粒子: ${world.particles.length}`;
    }

    if (!paused) {
      applyMouseForce();
      world.update(dt);
    }
    render();
  }

  requestAnimationFrame(loop);

  // ─── Input Handlers ───
  canvas.addEventListener('mousedown', (e) => {
    mouseDown = true;
    mouseX = e.clientX;
    mouseY = e.clientY;

    if (mouseMode === 'spawn') {
      spawnBurst(mouseX, mouseY, 8);
    } else if (mouseMode === 'drag') {
      // Find nearest particle
      let nearest = null;
      let minDist = 40;
      for (const p of world.particles) {
        const d = Math.sqrt((p.pos.x - mouseX) ** 2 + (p.pos.y - mouseY) ** 2);
        if (d < minDist) { minDist = d; nearest = p; }
      }
      draggedParticle = nearest;
    }
  });

  canvas.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;

    if (mouseDown && mouseMode === 'spawn') {
      if (Math.random() < 0.3) spawnBurst(mouseX, mouseY, 2);
    }
  });

  canvas.addEventListener('mouseup', () => {
    mouseDown = false;
    draggedParticle = null;
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    mouseRadius = Math.max(20, Math.min(400, mouseRadius - e.deltaY * 0.3));
  }, { passive: false });

  // Touch support
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const t = e.touches[0];
    mouseDown = true;
    mouseX = t.clientX;
    mouseY = t.clientY;
    if (mouseMode === 'spawn') spawnBurst(mouseX, mouseY, 8);
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const t = e.touches[0];
    mouseX = t.clientX;
    mouseY = t.clientY;
    if (mouseMode === 'spawn' && Math.random() < 0.3) spawnBurst(mouseX, mouseY, 2);
  }, { passive: false });

  canvas.addEventListener('touchend', () => {
    mouseDown = false;
    draggedParticle = null;
  });

  // Keyboard
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); togglePause(); }
    if (e.code === 'KeyR') resetWorld();
    if (e.code === 'KeyP') togglePanel();
    if (e.key >= '1' && e.key <= '6') {
      const scenes = ['rain', 'fountain', 'fluid', 'explosion', 'orbit', 'text'];
      loadScene(scenes[parseInt(e.key) - 1]);
    }
  });

  // ─── UI Bindings ───
  function bindSlider(id, getter, setter) {
    const el = document.getElementById(id);
    const valEl = document.getElementById(id + '-val');
    el.value = getter();
    valEl.textContent = getter();
    el.addEventListener('input', () => {
      const v = parseFloat(el.value);
      setter(v);
      valEl.textContent = v;
    });
  }

  bindSlider('gravity-angle',
    () => world.gravity.angle,
    v => world.gravity.angle = v
  );
  bindSlider('gravity-strength',
    () => world.gravity.strength,
    v => world.gravity.strength = v
  );
  bindSlider('friction',
    () => world.friction,
    v => world.friction = v
  );
  bindSlider('restitution',
    () => world.restitution,
    v => world.restitution = v
  );
  bindSlider('particle-size',
    () => 4,
    () => {} // handled per-spawn
  );

  // Mode buttons
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      mouseMode = btn.dataset.mode;
    });
  });

  // Scene buttons
  document.querySelectorAll('.scene-btn').forEach(btn => {
    btn.addEventListener('click', () => loadScene(btn.dataset.scene));
  });

  // Top bar buttons
  document.getElementById('btn-reset').addEventListener('click', resetWorld);
  document.getElementById('btn-pause').addEventListener('click', togglePause);
  document.getElementById('btn-help').addEventListener('click', () => {
    document.getElementById('help-overlay').classList.remove('hidden');
  });
  document.getElementById('btn-close-help').addEventListener('click', () => {
    document.getElementById('help-overlay').classList.add('hidden');
  });

  // ─── Helpers ───
  function togglePause() {
    paused = !paused;
    document.getElementById('btn-pause').textContent = paused ? '▶️' : '⏸️';
  }

  function togglePanel() {
    showPanel = !showPanel;
    document.getElementById('panel').classList.toggle('hidden', !showPanel);
  }

  function resetWorld() {
    world.clear();
    loadScene('rain');
  }

  function spawnBurst(x, y, count) {
    const size = parseInt(document.getElementById('particle-size').value);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 3;
      const p = world.addParticle(x, y, {
        radius: size,
        hue: Math.random() * 360,
      });
      if (p) {
        p.prevPos.x -= Math.cos(angle) * speed;
        p.prevPos.y -= Math.sin(angle) * speed;
      }
    }
  }

  // ─── Scenes ───
  function loadScene(name) {
    world.clear();
    const cx = W / 2, cy = H / 2;

    switch (name) {
      case 'rain': sceneRain(); break;
      case 'fountain': sceneFountain(); break;
      case 'fluid': sceneFluid(); break;
      case 'explosion': sceneExplosion(); break;
      case 'orbit': sceneOrbit(); break;
      case 'text': sceneTextBreak(); break;
    }
  }

  function sceneRain() {
    world.gravity.angle = 270;
    world.gravity.strength = 0.35;
    world.friction = 0.995;
    updateSlider('gravity-angle', 270);
    updateSlider('gravity-strength', 0.35);

    // Continuous rain emitter
    const emitter = setInterval(() => {
      if (paused) return;
      const x = Math.random() * W;
      const p = world.addParticle(x, -10, {
        radius: 2 + Math.random() * 3,
        hue: 200 + Math.random() * 40,
      });
      if (p) {
        p.prevPos.x -= 0.5 + Math.random();
        p.prevPos.y -= 1;
      }
    }, 15);

    // Floor barrier
    for (let x = 50; x < W - 50; x += 12) {
      const p = world.addParticle(x, H - 30, {
        radius: 5,
        hue: 30,
        pinned: true,
        color: '#8B7355',
      });
    }

    setTimeout(() => clearInterval(emitter), 15000);
  }

  function sceneFountain() {
    world.gravity.angle = 270;
    world.gravity.strength = 0.25;
    world.friction = 0.998;
    updateSlider('gravity-angle', 270);
    updateSlider('gravity-strength', 0.25);

    const emitter = setInterval(() => {
      if (paused) return;
      const x = W / 2 + (Math.random() - 0.5) * 30;
      const p = world.addParticle(x, H - 60, {
        radius: 3 + Math.random() * 2,
        hue: 180 + Math.random() * 60,
      });
      if (p) {
        p.prevPos.x = x + (Math.random() - 0.5) * 2;
        p.prevPos.y = H - 60 + 8 + Math.random() * 3;
      }
    }, 10);

    setTimeout(() => clearInterval(emitter), 12000);
  }

  function sceneFluid() {
    world.gravity.angle = 270;
    world.gravity.strength = 0.15;
    world.friction = 0.999;
    world.restitution = 0.3;
    updateSlider('gravity-angle', 270);
    updateSlider('gravity-strength', 0.15);
    updateSlider('restitution', 0.3);

    const cols = 25, rows = 18;
    const spacing = 10;
    const startX = W / 2 - (cols * spacing) / 2;
    const startY = H / 3;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = startX + c * spacing + (Math.random() - 0.5) * 2;
        const y = startY + r * spacing + (Math.random() - 0.5) * 2;
        world.addParticle(x, y, {
          radius: 4,
          hue: 190 + Math.random() * 30,
          type: 'fluid',
        });
      }
    }
  }

  function sceneExplosion() {
    world.gravity.angle = 270;
    world.gravity.strength = 0.2;
    world.friction = 0.992;
    updateSlider('gravity-angle', 270);
    updateSlider('gravity-strength', 0.2);

    // Chain of explosions
    let count = 0;
    const timer = setInterval(() => {
      if (paused || count >= 5) { clearInterval(timer); return; }
      const x = W * 0.2 + Math.random() * W * 0.6;
      const y = H * 0.3 + Math.random() * H * 0.3;
      createExplosion(x, y, 60 + Math.random() * 40);
      count++;
    }, 800);
  }

  function createExplosion(x, y, power) {
    for (let i = 0; i < power; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 8;
      const p = world.addParticle(x, y, {
        radius: 2 + Math.random() * 3,
        hue: Math.random() * 60, // red-yellow
        life: 180 + Math.random() * 120,
      });
      if (p) {
        p.prevPos.x = x - Math.cos(angle) * speed;
        p.prevPos.y = y - Math.sin(angle) * speed;
      }
    }
  }

  function sceneOrbit() {
    world.gravity.angle = 0;
    world.gravity.strength = 0;
    world.friction = 0.999;
    updateSlider('gravity-angle', 0);
    updateSlider('gravity-strength', 0);

    // Central attractor (pinned massive particle)
    const center = world.addParticle(W / 2, H / 2, {
      radius: 16,
      pinned: true,
      hue: 45,
      mass: 50,
    });

    // Orbiting particles
    for (let i = 0; i < 200; i++) {
      const dist = 60 + Math.random() * 250;
      const angle = Math.random() * Math.PI * 2;
      const x = W / 2 + Math.cos(angle) * dist;
      const y = H / 2 + Math.sin(angle) * dist;

      // Orbital velocity (perpendicular to radius)
      const orbSpeed = Math.sqrt(0.8 * 50 / dist) * 0.8;
      const p = world.addParticle(x, y, {
        radius: 2 + Math.random() * 2,
        hue: 200 + Math.random() * 160,
      });
      if (p) {
        p.prevPos.x = x - Math.sin(angle) * orbSpeed;
        p.prevPos.y = y + Math.cos(angle) * orbSpeed;
      }
    }

    // Custom gravity toward center
    const origUpdate = world.update.bind(world);
    world.update = function (dt) {
      // Override gravity for this scene
      const origG = this.gravity;
      for (const p of this.particles) {
        if (p.pinned || p === center) continue;
        const dx = W / 2 - p.pos.x;
        const dy = H / 2 - p.pos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 1) {
          const force = 0.8 / (dist * 0.5);
          p.applyForce(dx / dist * force, dy / dist * force);
        }
      }
      this.gravity = { angle: 0, strength: 0 };
      origUpdate(dt);
      this.gravity = origG;
    };
  }

  function sceneTextBreak() {
    world.gravity.angle = 270;
    world.gravity.strength = 0.3;
    world.friction = 0.995;
    updateSlider('gravity-angle', 270);
    updateSlider('gravity-strength', 0.3);

    // Render text to offscreen canvas, then spawn particles at text pixels
    const offscreen = document.createElement('canvas');
    offscreen.width = W;
    offscreen.height = H;
    const offCtx = offscreen.getContext('2d');

    offCtx.fillStyle = '#fff';
    offCtx.font = 'bold 120px "SF Pro", sans-serif';
    offCtx.textAlign = 'center';
    offCtx.textBaseline = 'middle';
    offCtx.fillText('PHYSICS', W / 2, H / 2 - 80);
    offCtx.font = 'bold 100px "SF Pro", sans-serif';
    offCtx.fillText('PLAYGROUND', W / 2, H / 2 + 60);

    const imageData = offCtx.getImageData(0, 0, W, H);
    const data = imageData.data;
    const step = 6; // Sample every 6 pixels

    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        const idx = (y * W + x) * 4;
        if (data[idx + 3] > 128) {
          const p = world.addParticle(x, y, {
            radius: 3,
            hue: 260 + Math.random() * 60,
          });
          // Give initial outward velocity for explosion effect
          if (p) {
            const angle = Math.atan2(y - H / 2, x - W / 2);
            const power = 2 + Math.random() * 4;
            p.prevPos.x = x - Math.cos(angle) * power;
            p.prevPos.y = y - Math.sin(angle) * power;
          }
        }
      }
    }
  }

  function updateSlider(id, value) {
    const el = document.getElementById(id);
    const valEl = document.getElementById(id + '-val');
    if (el) { el.value = value; }
    if (valEl) { valEl.textContent = typeof value === 'number' ? (Number.isInteger(value) ? value : value.toFixed(2)) : value; }
  }

  // ─── Init ───
  loadScene('rain');

})();
