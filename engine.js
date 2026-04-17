/**
 * Physics Engine — Custom high-performance particle system
 * Uses spatial hashing for O(n) collision detection
 * Verlet integration for stability
 */

class Vec2 {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
  add(v) { return new Vec2(this.x + v.x, this.y + v.y); }
  sub(v) { return new Vec2(this.x - v.x, this.y - v.y); }
  mul(s) { return new Vec2(this.x * s, this.y * s); }
  len() { return Math.sqrt(this.x * this.x + this.y * this.y); }
  norm() { const l = this.len(); return l > 0 ? this.mul(1 / l) : new Vec2(); }
  dist(v) { return this.sub(v).len(); }
  dot(v) { return this.x * v.x + this.y * v.y; }
  clone() { return new Vec2(this.x, this.y); }
}

// ─── Spatial Hash ───
class SpatialHash {
  constructor(cellSize) {
    this.cellSize = cellSize;
    this.cells = new Map();
  }

  clear() { this.cells.clear(); }

  _key(cx, cy) { return `${cx},${cy}`; }

  _cellCoord(v) {
    return [
      Math.floor(v.x / this.cellSize),
      Math.floor(v.y / this.cellSize)
    ];
  }

  insert(particle) {
    const [cx, cy] = this._cellCoord(particle.pos);
    const key = this._key(cx, cy);
    if (!this.cells.has(key)) this.cells.set(key, []);
    this.cells.get(key).push(particle);
  }

  query(pos, radius) {
    const results = [];
    const [cx, cy] = this._cellCoord(pos);
    const r = Math.ceil(radius / this.cellSize);
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        const cell = this.cells.get(this._key(cx + dx, cy + dy));
        if (cell) results.push(...cell);
      }
    }
    return results;
  }
}

// ─── Particle ───
class Particle {
  constructor(x, y, opts = {}) {
    this.pos = new Vec2(x, y);
    this.prevPos = new Vec2(x, y);
    this.acc = new Vec2();
    this.radius = opts.radius || 4;
    this.mass = opts.mass || 1;
    this.color = opts.color || `hsl(${Math.random() * 360}, 80%, 65%)`;
    this.hue = opts.hue ?? Math.random() * 360;
    this.life = opts.life ?? Infinity;
    this.age = 0;
    this.pinned = opts.pinned || false;
    this.type = opts.type || 'default'; // 'default' | 'fluid'
    this.density = 0;
    this.pressure = 0;
  }

  get vx() { return this.pos.x - this.prevPos.x; }
  get vy() { return this.pos.y - this.prevPos.y; }
  get speed() { return Math.sqrt(this.vx * this.vx + this.vy * this.vy); }

  applyForce(fx, fy) {
    this.acc.x += fx / this.mass;
    this.acc.y += fy / this.mass;
  }
}

// ─── Spatial Spring (for fluid) ───
class Spring {
  constructor(a, b, restLength, stiffness = 0.3) {
    this.a = a;
    this.b = b;
    this.restLength = restLength;
    this.stiffness = stiffness;
  }

  solve() {
    const dx = this.b.pos.x - this.a.pos.x;
    const dy = this.b.pos.y - this.a.pos.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist === 0) return;
    const diff = (dist - this.restLength) / dist;
    const fx = dx * diff * this.stiffness * 0.5;
    const fy = dy * diff * this.stiffness * 0.5;
    if (!this.a.pinned) { this.a.pos.x += fx; this.a.pos.y += fy; }
    if (!this.b.pinned) { this.b.pos.x -= fx; this.b.pos.y -= fy; }
  }
}

// ─── Physics World ───
class PhysicsWorld {
  constructor() {
    this.particles = [];
    this.springs = [];
    this.spatialHash = new SpatialHash(24);
    this.bounds = { x: 0, y: 0, w: 1200, h: 800 };

    // Configurable params
    this.gravity = { angle: 270, strength: 0.4 };
    this.friction = 0.99;
    this.restitution = 0.6;
    this.fluidRestDensity = 4.5;
    this.fluidStiffness = 0.08;
    this.fluidViscosity = 0.02;
    this.maxParticles = 3000;
  }

  get gravityVec() {
    const rad = (this.gravity.angle - 90) * Math.PI / 180;
    return new Vec2(
      Math.cos(rad) * this.gravity.strength,
      Math.sin(rad) * this.gravity.strength
    );
  }

  addParticle(x, y, opts) {
    if (this.particles.length >= this.maxParticles) return null;
    const p = new Particle(x, y, opts);
    this.particles.push(p);
    return p;
  }

  addSpring(a, b, stiffness) {
    const s = new Spring(a, b, a.pos.dist(b.pos), stiffness);
    this.springs.push(s);
    return s;
  }

  removeParticle(p) {
    const idx = this.particles.indexOf(p);
    if (idx >= 0) this.particles.splice(idx, 1);
    this.springs = this.springs.filter(s => s.a !== p && s.b !== p);
  }

  clear() {
    this.particles.length = 0;
    this.springs.length = 0;
  }

  // ─── Core update ───
  update(dt = 1) {
    const g = this.gravityVec;
    const { w, h } = this.bounds;

    // Build spatial hash
    this.spatialHash.clear();
    for (const p of this.particles) this.spatialHash.insert(p);

    // Apply forces
    for (const p of this.particles) {
      if (p.pinned) continue;

      // Gravity
      p.applyForce(g.x * p.mass, g.y * p.mass);

      // Fluid pressure (simple density-based)
      if (p.type === 'fluid') {
        const neighbors = this.spatialHash.query(p.pos, p.radius * 4);
        let density = 0;
        for (const n of neighbors) {
          if (n === p) continue;
          const dist = p.pos.dist(n.pos);
          if (dist < p.radius * 4 && dist > 0) {
            density += (1 - dist / (p.radius * 4)) ** 2;
          }
        }
        p.density = density;
        p.pressure = this.fluidStiffness * (density - this.fluidRestDensity);
      }
    }

    // Springs
    for (const s of this.springs) s.solve();

    // Particle collisions
    for (let i = 0; i < this.particles.length; i++) {
      const a = this.particles[i];
      const neighbors = this.spatialHash.query(a.pos, 20);
      for (const b of neighbors) {
        if (b === a || this.particles.indexOf(b) <= i) continue;
        this._resolveCollision(a, b);
      }
    }

    // Integration (Verlet)
    for (const p of this.particles) {
      if (p.pinned) continue;

      const vx = (p.pos.x - p.prevPos.x) * this.friction + p.acc.x * dt * dt;
      const vy = (p.pos.y - p.prevPos.y) * this.friction + p.acc.y * dt * dt;

      p.prevPos.x = p.pos.x;
      p.prevPos.y = p.pos.y;
      p.pos.x += vx;
      p.pos.y += vy;
      p.acc.x = 0;
      p.acc.y = 0;

      // Bounds
      this._constrainBounds(p);

      // Age
      p.age++;
    }

    // Remove dead particles
    this.particles = this.particles.filter(p => p.age < p.life);
  }

  _resolveCollision(a, b) {
    const dx = b.pos.x - a.pos.x;
    const dy = b.pos.y - a.pos.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const minDist = a.radius + b.radius;

    if (dist < minDist && dist > 0) {
      const overlap = (minDist - dist) * 0.5;
      const nx = dx / dist;
      const ny = dy / dist;

      // Fluid pressure repulsion
      if (a.type === 'fluid' && b.type === 'fluid') {
        const pressure = (a.pressure + b.pressure) * 0.5;
        const force = overlap * (1 + pressure) * 0.6;
        if (!a.pinned) { a.pos.x -= nx * force; a.pos.y -= ny * force; }
        if (!b.pinned) { b.pos.x += nx * force; b.pos.y += ny * force; }

        // Viscosity
        const dvx = (b.pos.x - b.prevPos.x) - (a.pos.x - a.prevPos.x);
        const dvy = (b.pos.y - b.prevPos.y) - (a.pos.y - a.prevPos.y);
        if (!a.pinned) {
          a.pos.x += dvx * this.fluidViscosity;
          a.pos.y += dvy * this.fluidViscosity;
        }
        if (!b.pinned) {
          b.pos.x -= dvx * this.fluidViscosity;
          b.pos.y -= dvy * this.fluidViscosity;
        }
      } else {
        if (!a.pinned) { a.pos.x -= nx * overlap; a.pos.y -= ny * overlap; }
        if (!b.pinned) { b.pos.x += nx * overlap; b.pos.y += ny * overlap; }
      }
    }
  }

  _constrainBounds(p) {
    const { x, y, w, h } = this.bounds;
    const r = p.radius;
    const bounce = this.restitution;

    if (p.pos.x - r < x) {
      p.pos.x = x + r;
      p.prevPos.x = p.pos.x + (p.pos.x - p.prevPos.x) * bounce;
    }
    if (p.pos.x + r > x + w) {
      p.pos.x = x + w - r;
      p.prevPos.x = p.pos.x + (p.pos.x - p.prevPos.x) * bounce;
    }
    if (p.pos.y - r < y) {
      p.pos.y = y + r;
      p.prevPos.y = p.pos.y + (p.pos.y - p.prevPos.y) * bounce;
    }
    if (p.pos.y + r > y + h) {
      p.pos.y = y + h - r;
      p.prevPos.y = p.pos.y + (p.pos.y - p.prevPos.y) * bounce;
    }
  }
}
