/**
 * Física leve das fotos sobre a mesa, vista de cima.
 *
 * Cada foto é um corpo com massa, velocidade, giro, altura sobre a mesa e
 * inércia rotacional. No ar: gravidade, resistência do ar e um leve flutuar de
 * papel. Na mesa: pouso com quique mínimo, atrito que desliza e assenta.
 * As fotos podem se sobrepor (camadas, como papel de verdade); um afastamento
 * suave só age enquanto elas se espalham, para que todas continuem achatáveis.
 *
 * O motor escreve as transformações direto no DOM (sem re-render do React) e
 * dorme quando tudo está parado.
 */

export type Pose = { x: number; y: number; a: number; s: number };
export type BodySpec = { id: string; w: number; h: number };
export type Saved = Record<string, { x: number; y: number; a: number; s: number; l: number }>;

type Hooks = {
  toWorld: (clientX: number, clientY: number) => { x: number; y: number };
  onLand: (amount: number) => void;
  onSlide: (amount: number) => void;
  onPick: () => void;
  onOpen: (id: string) => void;
  onRest: () => void;
};

type Pointer = { x: number; y: number; t: number };
type Mode = "free" | "held" | "seek" | "wait";

type Body = {
  id: string;
  w: number;
  h: number;
  x: number;
  y: number;
  a: number;
  s: number;
  z: number;
  vx: number;
  vy: number;
  va: number;
  vs: number;
  vz: number;
  sT: number;
  layer: number;
  mode: Mode;
  resting: boolean;
  air: number;
  phase: number;
  airborne: boolean;
  // lançamento agendado
  launchAt: number;
  launch?: { vx: number; vy: number; va: number; vz: number };
  // pose exata para assentar depois do pouso (restaurar a mesa)
  settle?: Pose;
  // mola em direção a uma pose
  seek?: { pose: Pose; z: number; k: number; zeta: number; at: number; done?: () => void };
  // gestos
  pointers: Map<number, Pointer>;
  grab: { lx: number; ly: number };
  pinch?: { angle: number; dist: number; a0: number; s0: number; lx: number; ly: number };
  trail: { t: number; x: number; y: number }[];
  finger: { vx: number; vy: number };
  downAt: number;
  downX: number;
  downY: number;
  moved: number;
  el?: HTMLElement;
  soft?: HTMLElement;
  contact?: HTMLElement;
  hidden: boolean;
  dirty: boolean;
};

const G = 2600; // gravidade (px/s²)
const K_AIR = 1.15; // resistência do ar na horizontal
const K_AIR_V = 3.4; // na vertical (velocidade terminal baixa, como papel)
const K_GROUND = 6.5; // atrito na mesa
const K_ANG_AIR = 0.8;
const K_ANG_GROUND = 9;
const IMPACT = 0.8; // perda de velocidade no pouso
const BOUNCE = 0.16; // quique mínimo
const STEP = 1 / 240;
const LIFT = 22; // altura ao segurar
const MAX_THROW = 2600;

const rad = (d: number) => (d * Math.PI) / 180;
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Tempo de voo até tocar a mesa, com a mesma integração do motor. */
function flightTime(z0: number, vz0: number) {
  let z = z0;
  let vz = vz0;
  let t = 0;
  const e = Math.exp(-K_AIR_V * STEP);
  while (z > 0 && t < 4) {
    vz = (vz - G * STEP) * e;
    z += vz * STEP;
    t += STEP;
  }
  return t;
}

export class PhotoPhysicsEngine {
  W = 1;
  H = 1;
  bodies: Body[] = [];
  private byId = new Map<string, Body>();
  private hooks: Hooks;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private top = 1;
  private spreading = false;
  private lastTap = { id: "", t: 0 };
  private detachers: (() => void)[] = [];
  reduced = false;
  frozen = false;

  private listening = false;

  constructor(hooks: Hooks) {
    this.hooks = hooks;
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.listening = false;
    this.detachers.forEach((d) => d());
    this.detachers = [];
    for (const b of this.bodies) b.el = undefined;
  }

  private onVisibility = () => {
    if (document.visibilityState === "hidden") {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else this.wake();
  };

  setWorld(W: number, H: number) {
    this.W = W;
    this.H = H;
    if (!this.listening) {
      this.listening = true;
      document.addEventListener("visibilitychange", this.onVisibility);
    }
  }

  /** Mundo mudou de tamanho (girou o aparelho): mantém a posição relativa de cada foto. */
  resizeWorld(W: number, H: number) {
    const kx = W / this.W;
    const ky = H / this.H;
    this.W = W;
    this.H = H;
    for (const b of this.bodies) {
      b.x *= kx;
      b.y *= ky;
      if (b.seek) {
        b.seek.pose.x *= kx;
        b.seek.pose.y *= ky;
      }
      if (b.settle) {
        b.settle.x *= kx;
        b.settle.y *= ky;
      }
      this.keepInside(b);
      b.dirty = true;
    }
    this.render();
  }

  setBodies(specs: BodySpec[]) {
    const old = this.byId;
    this.byId = new Map();
    this.bodies = specs.map((s, i) => {
      const prev = old.get(s.id);
      if (prev) {
        prev.w = s.w;
        prev.h = s.h;
        this.byId.set(s.id, prev);
        return prev;
      }
      const b: Body = {
        id: s.id,
        w: s.w,
        h: s.h,
        x: this.W / 2,
        y: this.H / 2,
        a: 0,
        s: 1,
        z: 0,
        vx: 0,
        vy: 0,
        va: 0,
        vs: 0,
        vz: 0,
        sT: 1,
        layer: i + 1,
        mode: "free",
        resting: true,
        air: 0,
        phase: Math.random() * 10,
        airborne: false,
        launchAt: 0,
        pointers: new Map(),
        grab: { lx: 0, ly: 0 },
        trail: [],
        finger: { vx: 0, vy: 0 },
        downAt: 0,
        downX: 0,
        downY: 0,
        moved: 0,
        hidden: false,
        dirty: true,
      };
      this.byId.set(s.id, b);
      return b;
    });
    this.top = Math.max(this.top, this.bodies.length + 1);
  }

  /** Liga o elemento DOM (e as duas sombras) de uma foto ao corpo. */
  attach(id: string, el: HTMLElement) {
    const b = this.byId.get(id);
    if (!b || b.el === el) return;
    b.el = el;
    b.soft = el.querySelector<HTMLElement>(".pol-shadow-soft") ?? undefined;
    b.contact = el.querySelector<HTMLElement>(".pol-shadow-contact") ?? undefined;
    b.dirty = true;
    const down = (e: PointerEvent) => this.down(b, e);
    const move = (e: PointerEvent) => this.move(b, e);
    const up = (e: PointerEvent) => this.up(b, e);
    const wheel = (e: WheelEvent) => this.wheel(b, e);
    const key = (e: KeyboardEvent) => this.key(b, e);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("lostpointercapture", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("keydown", key);
    this.detachers.push(() => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("lostpointercapture", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("keydown", key);
    });
    this.renderBody(b);
  }

  pose(id: string): Pose & { z: number; w: number; h: number } {
    const b = this.byId.get(id)!;
    return { x: b.x, y: b.y, a: b.a, s: b.s, z: b.z, w: b.w, h: b.h };
  }

  setHidden(id: string, hidden: boolean) {
    const b = this.byId.get(id);
    if (!b) return;
    b.hidden = hidden;
    if (b.el) b.el.style.visibility = hidden ? "hidden" : "";
  }

  /** Coloca a foto numa pose, parada (sem animação). */
  place(id: string, p: Pose, layer?: number) {
    const b = this.byId.get(id);
    if (!b) return;
    Object.assign(b, { x: p.x, y: p.y, a: p.a, s: p.s, sT: p.s, z: 0, vx: 0, vy: 0, va: 0, vz: 0, vs: 0 });
    b.mode = "free";
    b.resting = true;
    b.airborne = false;
    b.seek = undefined;
    b.settle = undefined;
    if (layer) b.layer = layer;
    b.dirty = true;
    this.renderBody(b);
  }

  /**
   * Arremessa uma foto de `from` para pousar e deslizar até `to`.
   * As velocidades são resolvidas a partir da própria física (sem trajetória pronta):
   * o deslocamento final é o mesmo que a integração do motor produz.
   */
  throwTo(id: string, from: Pose & { z: number }, to: Pose, delayMs: number, opts: { vz?: number; settle?: boolean; keepAngle?: boolean } = {}) {
    const b = this.byId.get(id);
    if (!b) return;
    const vz = opts.vz ?? 160 + Math.random() * 160;
    const T = flightTime(from.z, vz);
    const eA = Math.exp(-K_AIR * T);
    const D = (1 - eA) / K_AIR + (eA * IMPACT) / K_GROUND;
    const eR = Math.exp(-K_ANG_AIR * T);
    const DA = (1 - eR) / K_ANG_AIR + (eR * 0.6) / K_ANG_GROUND;
    let vx = (to.x - from.x) / D;
    let vy = (to.y - from.y) / D;
    const sp = Math.hypot(vx, vy);
    if (sp > MAX_THROW * 1.4) {
      vx *= (MAX_THROW * 1.4) / sp;
      vy *= (MAX_THROW * 1.4) / sp;
    }
    // giro no ar: começa torto o bastante para terminar na rotação pedida
    const turn = wrap(to.a - from.a);
    const va = opts.keepAngle ? turn / DA : (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 110);
    const a0 = opts.keepAngle ? from.a : to.a - va * DA;
    Object.assign(b, { x: from.x, y: from.y, z: from.z, a: a0, s: from.s, sT: to.s, vs: 0 });
    b.launch = { vx, vy, va, vz };
    b.launchAt = performance.now() + delayMs;
    b.mode = "wait";
    b.resting = false;
    b.seek = undefined;
    b.settle = opts.settle ? { ...to } : undefined;
    b.layer = ++this.top;
    b.dirty = true;
    if (b.el) b.el.style.visibility = delayMs > 0 ? "hidden" : b.hidden ? "hidden" : "";
    this.renderBody(b);
    this.wake();
  }

  /** Mola até uma pose (organizar, juntar em pilha, voltar à câmera). */
  seekTo(id: string, pose: Pose, opts: { delayMs?: number; k?: number; zeta?: number; z?: number; done?: () => void } = {}) {
    const b = this.byId.get(id);
    if (!b) return;
    const target = { ...pose, a: b.a + wrap(pose.a - b.a) };
    b.seek = { pose: target, z: opts.z ?? 0, k: opts.k ?? 60, zeta: opts.zeta ?? 0.86, at: performance.now() + (opts.delayMs ?? 0), done: opts.done };
    b.mode = "seek";
    b.resting = false;
    b.settle = undefined;
    b.pointers.clear();
    this.wake();
  }

  raise(id: string) {
    const b = this.byId.get(id);
    if (!b) return;
    b.layer = ++this.top;
    b.dirty = true;
    this.renderBody(b);
  }

  setSpreading(on: boolean) {
    this.spreading = on;
  }

  /** Estado salvo: posições relativas ao tamanho da mesa. */
  serialize(): Saved {
    const out: Saved = {};
    const order = [...this.bodies].sort((p, q) => p.layer - q.layer);
    order.forEach((b, i) => {
      const p = b.settle ?? (b.mode === "seek" && b.seek ? b.seek.pose : b);
      out[b.id] = { x: p.x / this.W, y: p.y / this.H, a: wrap(p.a), s: p.s, l: i + 1 };
    });
    return out;
  }

  get busy() {
    return this.bodies.some((b) => !b.resting || b.pointers.size > 0);
  }

  // ── gestos ──────────────────────────────────────────────────────────

  private local(b: Body, wx: number, wy: number) {
    const dx = wx - b.x;
    const dy = wy - b.y;
    const c = Math.cos(rad(-b.a));
    const s = Math.sin(rad(-b.a));
    return { lx: (dx * c - dy * s) / b.s, ly: (dx * s + dy * c) / b.s };
  }

  private down(b: Body, e: PointerEvent) {
    if (this.frozen || b.mode === "wait" || b.mode === "seek") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    b.el?.setPointerCapture(e.pointerId);
    b.el?.focus({ preventScroll: true });
    const p = this.hooks.toWorld(e.clientX, e.clientY);
    b.pointers.set(e.pointerId, { ...p, t: performance.now() });
    if (b.pointers.size === 1) {
      b.mode = "held";
      b.resting = false;
      b.settle = undefined;
      b.grab = this.local(b, p.x, p.y);
      b.trail = [{ t: performance.now(), x: b.x, y: b.y }];
      b.finger = { vx: 0, vy: 0 };
      b.downAt = performance.now();
      b.downX = e.clientX;
      b.downY = e.clientY;
      b.moved = 0;
      b.layer = ++this.top;
      b.dirty = true;
      this.hooks.onPick();
    } else if (b.pointers.size === 2) {
      this.startPinch(b);
    }
    this.wake();
  }

  private startPinch(b: Body) {
    const [p1, p2] = [...b.pointers.values()];
    const cx = (p1.x + p2.x) / 2;
    const cy = (p1.y + p2.y) / 2;
    const l = this.local(b, cx, cy);
    b.pinch = {
      angle: Math.atan2(p2.y - p1.y, p2.x - p1.x),
      dist: Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
      a0: b.a,
      s0: b.s,
      lx: l.lx,
      ly: l.ly,
    };
  }

  private move(b: Body, e: PointerEvent) {
    const prev = b.pointers.get(e.pointerId);
    if (!prev) return;
    const p = this.hooks.toWorld(e.clientX, e.clientY);
    const now = performance.now();
    const dt = Math.max(0.004, (now - prev.t) / 1000);
    if (b.pointers.size === 1) {
      // velocidade do dedo (suavizada) para o torque de arrasto
      b.finger.vx += ((p.x - prev.x) / dt - b.finger.vx) * 0.35;
      b.finger.vy += ((p.y - prev.y) / dt - b.finger.vy) * 0.35;
    }
    b.pointers.set(e.pointerId, { ...p, t: now });
    b.moved = Math.max(b.moved, Math.hypot(e.clientX - b.downX, e.clientY - b.downY));
    this.wake();
  }

  private up(b: Body, e: PointerEvent) {
    if (!b.pointers.has(e.pointerId)) return;
    b.pointers.delete(e.pointerId);
    if (b.pointers.size === 1) {
      // continua com um dedo: refaz o ponto de pega
      b.pinch = undefined;
      const [p] = [...b.pointers.values()];
      b.grab = this.local(b, p.x, p.y);
      b.trail = [];
      return;
    }
    if (b.pointers.size > 0 || b.mode !== "held") return;
    b.pinch = undefined;
    const now = performance.now();
    // velocidade de soltura: média dos últimos ~90 ms do movimento da foto
    const recent = b.trail.filter((s) => now - s.t < 90);
    let vx = 0;
    let vy = 0;
    if (recent.length >= 2) {
      const a = recent[0];
      const z = recent[recent.length - 1];
      const span = Math.max(0.016, (z.t - a.t) / 1000);
      vx = (z.x - a.x) / span;
      vy = (z.y - a.y) / span;
    }
    const sp = Math.hypot(vx, vy);
    if (sp > MAX_THROW) {
      vx *= MAX_THROW / sp;
      vy *= MAX_THROW / sp;
    }
    b.vx = vx;
    b.vy = vy;
    b.vz = 0;
    b.sT = b.s;
    b.mode = "free";
    b.airborne = true;
    b.air = 0;
    if (sp > 120) this.hooks.onSlide(sp / 2000);
    // toque rápido sem arrastar: talvez seja um toque duplo
    if (b.moved < 8 && now - b.downAt < 320) {
      if (this.lastTap.id === b.id && now - this.lastTap.t < 340) {
        this.lastTap = { id: "", t: 0 };
        this.hooks.onOpen(b.id);
      } else this.lastTap = { id: b.id, t: now };
    }
    this.wake();
  }

  private wheel(b: Body, e: WheelEvent) {
    // rolagem comum passeia pela mesa; pinça no trackpad (ctrl) ou ⌘/alt + rodinha amplia a foto
    if (this.frozen || !(e.ctrlKey || e.metaKey || e.altKey)) return;
    e.preventDefault();
    e.stopPropagation();
    const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
    b.s = clamp(b.s * k, 0.6, 2.6);
    b.sT = b.s;
    b.layer = ++this.top;
    b.resting = false;
    b.dirty = true;
    this.wake();
  }

  private key(b: Body, e: KeyboardEvent) {
    if (this.frozen) return;
    const step = e.shiftKey ? 80 : 26;
    let handled = true;
    const nudge = (dx: number, dy: number) => {
      b.vx += dx * K_GROUND;
      b.vy += dy * K_GROUND;
    };
    switch (e.key) {
      case "ArrowLeft":
        nudge(-step, 0);
        break;
      case "ArrowRight":
        nudge(step, 0);
        break;
      case "ArrowUp":
        nudge(0, -step);
        break;
      case "ArrowDown":
        nudge(0, step);
        break;
      case "q":
      case "Q":
        b.va -= 9 * K_ANG_GROUND;
        break;
      case "e":
      case "E":
        b.va += 9 * K_ANG_GROUND;
        break;
      case "+":
      case "=":
        b.sT = b.s = clamp(b.s * 1.12, 0.6, 2.6);
        break;
      case "-":
        b.sT = b.s = clamp(b.s / 1.12, 0.6, 2.6);
        break;
      case "Enter":
      case " ":
        this.hooks.onOpen(b.id);
        break;
      default:
        handled = false;
    }
    if (handled) {
      e.preventDefault();
      if (b.mode !== "held") b.mode = "free";
      b.resting = false;
      b.layer = ++this.top;
      b.dirty = true;
      this.wake();
    }
  }

  // ── simulação ───────────────────────────────────────────────────────

  wake() {
    if (this.raf || document.visibilityState === "hidden") return;
    this.last = performance.now();
    this.acc = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (t: number) => {
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.acc += dt;
    while (this.acc >= STEP) {
      this.step(STEP, t);
      this.acc -= STEP;
    }
    this.render();
    if (this.busy) this.raf = requestAnimationFrame(this.frame);
    else {
      this.raf = 0;
      this.spreading = false;
      this.hooks.onRest();
    }
  };

  private step(dt: number, now: number) {
    for (const b of this.bodies) {
      switch (b.mode) {
        case "wait":
          if (now >= b.launchAt && b.launch) {
            Object.assign(b, b.launch);
            b.launch = undefined;
            b.mode = "free";
            b.airborne = true;
            b.air = 0;
            if (b.el && !b.hidden) b.el.style.visibility = "";
          }
          break;
        case "held":
          this.holdStep(b, dt);
          break;
        case "seek":
          this.seekStep(b, dt, now);
          break;
        default:
          this.freeStep(b, dt);
      }
      if (b.mode !== "held" && b.mode !== "seek" && !b.pinch) {
        // a escala acompanha suavemente (aproximação da câmera virtual)
        const ds = b.sT - b.s;
        if (Math.abs(ds) > 0.0005) {
          b.s += ds * (1 - Math.exp(-7 * dt));
          b.dirty = true;
        }
      }
    }
    if (this.spreading) this.separate(dt);
  }

  private holdStep(b: Body, dt: number) {
    const pts = [...b.pointers.values()];
    if (!pts.length) return;
    let tx: number;
    let ty: number;
    if (pts.length >= 2 && b.pinch) {
      const [p1, p2] = pts;
      const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      const dist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      b.a = b.pinch.a0 + ((ang - b.pinch.angle) * 180) / Math.PI;
      b.s = clamp(b.pinch.s0 * (dist / b.pinch.dist), 0.6, 2.6);
      b.sT = b.s;
      const cx = (p1.x + p2.x) / 2;
      const cy = (p1.y + p2.y) / 2;
      const c = Math.cos(rad(b.a));
      const s = Math.sin(rad(b.a));
      tx = cx - (b.pinch.lx * c - b.pinch.ly * s) * b.s;
      ty = cy - (b.pinch.lx * s + b.pinch.ly * c) * b.s;
      b.va = 0;
    } else {
      const f = pts[0];
      // torque: puxar fora do centro faz o papel girar para alinhar com o movimento
      const c0 = Math.cos(rad(b.a));
      const s0 = Math.sin(rad(b.a));
      const rx = (b.grab.lx * c0 - b.grab.ly * s0) * b.s;
      const ry = (b.grab.lx * s0 + b.grab.ly * c0) * b.s;
      const inertia = (b.w * b.w + b.h * b.h) / 12;
      const target = ((rx * b.finger.vy - ry * b.finger.vx) / (rx * rx + ry * ry + inertia)) * (180 / Math.PI) * 0.6;
      b.va += (clamp(target, -420, 420) - b.va) * Math.min(1, 10 * dt);
      b.a += b.va * dt;
      b.finger.vx *= Math.exp(-6 * dt);
      b.finger.vy *= Math.exp(-6 * dt);
      const c = Math.cos(rad(b.a));
      const s = Math.sin(rad(b.a));
      tx = f.x - (b.grab.lx * c - b.grab.ly * s) * b.s;
      ty = f.y - (b.grab.lx * s + b.grab.ly * c) * b.s;
    }
    // segue o dedo com uma resistência mínima (o ponto tocado fica sob o dedo)
    const follow = 1 - Math.exp(-34 * dt);
    const nx = b.x + (tx - b.x) * follow;
    const ny = b.y + (ty - b.y) * follow;
    b.vx = (nx - b.x) / dt;
    b.vy = (ny - b.y) / dt;
    b.x = nx;
    b.y = ny;
    b.z += (LIFT - b.z) * (1 - Math.exp(-18 * dt));
    const now = performance.now();
    b.trail.push({ t: now, x: b.x, y: b.y });
    if (b.trail.length > 40) b.trail.splice(0, b.trail.length - 40);
    this.keepInside(b, true);
    b.dirty = true;
  }

  private seekStep(b: Body, dt: number, now: number) {
    const sk = b.seek!;
    if (now < sk.at) return;
    const k = sk.k;
    const c = 2 * Math.sqrt(k) * sk.zeta;
    b.vx += (k * (sk.pose.x - b.x) - c * b.vx) * dt;
    b.vy += (k * (sk.pose.y - b.y) - c * b.vy) * dt;
    b.va += (k * (sk.pose.a - b.a) - c * b.va) * dt;
    b.vs += (k * (sk.pose.s - b.s) - c * b.vs) * dt;
    b.vz += (k * (sk.z - b.z) - c * b.vz) * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.a += b.va * dt;
    b.s += b.vs * dt;
    b.z += b.vz * dt;
    b.dirty = true;
    const near =
      Math.abs(sk.pose.x - b.x) < 0.4 &&
      Math.abs(sk.pose.y - b.y) < 0.4 &&
      Math.abs(sk.pose.a - b.a) < 0.15 &&
      Math.abs(sk.pose.s - b.s) < 0.002 &&
      Math.abs(sk.z - b.z) < 0.4 &&
      Math.hypot(b.vx, b.vy) < 4 &&
      Math.abs(b.va) < 2;
    if (near) {
      Object.assign(b, { x: sk.pose.x, y: sk.pose.y, a: sk.pose.a, s: sk.pose.s, sT: sk.pose.s, z: sk.z, vx: 0, vy: 0, va: 0, vs: 0, vz: 0 });
      b.seek = undefined;
      b.mode = "free";
      b.resting = sk.z <= 0;
      b.airborne = sk.z > 0;
      sk.done?.();
    }
  }

  private freeStep(b: Body, dt: number) {
    if (b.resting) return;
    if (b.airborne) {
      b.air += dt;
      b.vz = (b.vz - G * dt) * Math.exp(-K_AIR_V * dt);
      b.z += b.vz * dt;
      const e = Math.exp(-K_AIR * dt);
      b.x += (b.vx * (1 - e)) / K_AIR;
      b.y += (b.vy * (1 - e)) / K_AIR;
      b.vx *= e;
      b.vy *= e;
      const ea = Math.exp(-K_ANG_AIR * dt);
      b.a += (b.va * (1 - ea)) / K_ANG_AIR;
      b.va *= ea;
      if (b.z <= 0) {
        b.z = 0;
        const impact = -b.vz;
        if (impact > 220) {
          b.vz = impact * BOUNCE;
          this.hooks.onLand(impact / 900);
        } else {
          b.vz = 0;
          b.airborne = false;
          b.air = 0;
        }
        b.vx *= IMPACT;
        b.vy *= IMPACT;
        b.va *= 0.6;
      }
    } else {
      const e = Math.exp(-K_GROUND * dt);
      b.x += (b.vx * (1 - e)) / K_GROUND;
      b.y += (b.vy * (1 - e)) / K_GROUND;
      b.vx *= e;
      b.vy *= e;
      const ea = Math.exp(-K_ANG_GROUND * dt);
      b.a += (b.va * (1 - ea)) / K_ANG_GROUND;
      b.va *= ea;
      const sp = Math.hypot(b.vx, b.vy);
      if (b.settle && sp < 40) {
        // restaurar a mesa: assenta exatamente onde a foto estava
        const pose = b.settle;
        b.settle = undefined;
        this.seekTo(b.id, pose, { k: 40, zeta: 1 });
        return;
      }
      if (sp < 5 && Math.abs(b.va) < 3 && Math.abs(b.sT - b.s) < 0.001) {
        b.vx = b.vy = b.va = 0;
        b.resting = true;
      }
    }
    this.keepInside(b);
    b.dirty = true;
  }

  /** Afastamento suave enquanto as fotos se espalham (sobreposição parcial continua permitida). */
  private separate(dt: number) {
    const list = this.bodies.filter((b) => b.mode === "free" && !b.airborne && !b.settle);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const p = list[i];
        const q = list[j];
        if (p.resting && q.resting) continue;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const min = 0.42 * Math.min((p.w + q.w) / 2, (p.h + q.h) / 2);
        if (d >= min) continue;
        const push = ((min - d) / min) * 900 * dt;
        const nx = dx / d;
        const ny = dy / d;
        p.vx -= nx * push;
        p.vy -= ny * push;
        q.vx += nx * push;
        q.vy += ny * push;
        p.resting = q.resting = false;
      }
    }
  }

  /** Mantém sempre uma boa parte da foto dentro da mesa (nunca some para fora). */
  private keepInside(b: Body, soft = false) {
    const mx = Math.min(b.w, b.h) * 0.3 * b.s;
    const minX = mx;
    const maxX = this.W - mx;
    const minY = mx;
    const maxY = this.H - mx;
    if (b.x < minX) {
      b.x = soft ? b.x + (minX - b.x) * 0.5 : minX;
      if (b.vx < 0) b.vx = -b.vx * 0.3;
    } else if (b.x > maxX) {
      b.x = soft ? b.x + (maxX - b.x) * 0.5 : maxX;
      if (b.vx > 0) b.vx = -b.vx * 0.3;
    }
    if (b.y < minY) {
      b.y = soft ? b.y + (minY - b.y) * 0.5 : minY;
      if (b.vy < 0) b.vy = -b.vy * 0.3;
    } else if (b.y > maxY) {
      b.y = soft ? b.y + (maxY - b.y) * 0.5 : maxY;
      if (b.vy > 0) b.vy = -b.vy * 0.3;
    }
  }

  // ── desenho ─────────────────────────────────────────────────────────

  render() {
    for (const b of this.bodies) if (b.dirty) this.renderBody(b);
  }

  private renderBody(b: Body) {
    b.dirty = false;
    const el = b.el;
    if (!el) return;
    const held = b.mode === "held";
    const z = Math.max(0, b.z);
    const zf = Math.min(1, z / 200);
    let ox = 0;
    let oy = 0;
    let tiltX = 0;
    let tiltY = 0;
    if (b.airborne && b.mode === "free" && !this.reduced) {
      // papel flutuando: balanço lateral e leve mudança de perspectiva no ar
      const sway = Math.sin(b.air * 7.2 + b.phase) * 10 * zf;
      const sp = Math.hypot(b.vx, b.vy) || 1;
      ox = (-b.vy / sp) * sway;
      oy = (b.vx / sp) * sway;
      tiltX = Math.sin(b.air * 6.1 + b.phase) * 16 * zf + clamp(-b.vy * 0.004, -6, 6);
      tiltY = Math.cos(b.air * 5.3 + b.phase) * 12 * zf + clamp(b.vx * 0.004, -6, 6);
    } else if (held && !this.reduced) {
      // ao segurar, o papel flexiona levemente no sentido do movimento
      tiltX = clamp(-b.vy * 0.006, -7, 7);
      tiltY = clamp(b.vx * 0.006, -7, 7);
    }
    const persp = 1 + z / 900;
    const S = b.s * persp * (held ? 1.02 : 1);
    el.style.transform = `translate3d(${(b.x - b.w / 2 + ox).toFixed(2)}px, ${(b.y - b.h / 2 + oy).toFixed(2)}px, 0) rotate(${b.a.toFixed(
      2,
    )}deg) perspective(900px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) scale(${S.toFixed(4)})`;
    el.style.zIndex = String(b.layer);
    const moving = !b.resting || held || b.mode !== "free";
    el.classList.toggle("is-moving", moving);
    el.classList.toggle("is-held", held);
    // sombras: luz do canto superior esquerdo, a sombra cai para baixo e à direita
    const sx = 1.5 + z * 0.32;
    const sy = 2.5 + z * 0.42;
    const c = Math.cos(rad(-b.a));
    const s = Math.sin(rad(-b.a));
    const lx = (sx * c - sy * s) / S;
    const ly = (sx * s + sy * c) / S;
    if (b.soft) {
      b.soft.style.transform = `translate3d(${lx.toFixed(2)}px, ${ly.toFixed(2)}px, 0) scale(${(1 + z / 500).toFixed(4)})`;
      b.soft.style.opacity = (0.32 + Math.min(0.45, z / 80) * 0.6).toFixed(3);
    }
    if (b.contact) {
      b.contact.style.transform = `translate3d(${(lx * 0.35).toFixed(2)}px, ${(ly * 0.35).toFixed(2)}px, 0)`;
      b.contact.style.opacity = Math.max(0, 0.85 - z / 18).toFixed(3);
    }
  }
}
