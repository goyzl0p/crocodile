// Холст для рисования.
// Точки хранятся как доли 0..1 от ширины и высоты холста.
// Так рисунок одинаково ложится на любом экране.

const MIN_DISTANCE = 0.0016;

export class Board {
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.wrap = canvas.parentElement;
    this.ctx = canvas.getContext("2d");
    this.handlers = handlers;

    this.strokes = [];
    this.live = null;
    this.remoteLive = null;

    this.interactive = false;
    this.color = "#111827";
    this.width = 0.012;
    this.eraser = false;

    this.pointerId = null;
    this.flushTimer = null;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.w = 0;
    this.h = 0;

    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", (e) => this.onDown(e));
    canvas.addEventListener("pointermove", (e) => this.onMove(e));
    canvas.addEventListener("pointerup", (e) => this.onUp(e));
    canvas.addEventListener("pointercancel", (e) => this.onUp(e));
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.wrap);
    this.resize();
  }

  setInteractive(value) {
    this.interactive = !!value;
    this.canvas.classList.toggle("drawable", this.interactive);
    if (!this.interactive) this.finishLive(true);
  }

  setColor(color) {
    this.color = color;
  }

  setWidth(width) {
    this.width = width;
  }

  setEraser(value) {
    this.eraser = !!value;
  }

  resize() {
    const rect = this.wrap.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.redraw();
  }

  pointOf(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = rect.width ? (event.clientX - rect.left) / rect.width : 0;
    const y = rect.height ? (event.clientY - rect.top) / rect.height : 0;
    return [
      Math.min(1, Math.max(0, x)),
      Math.min(1, Math.max(0, y)),
    ];
  }

  onDown(event) {
    if (!this.interactive) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {}
    this.pointerId = event.pointerId;

    const stroke = {
      id: "s" + Math.random().toString(36).slice(2, 10),
      color: this.eraser ? "#ffffff" : this.color,
      width: this.eraser ? this.width * 3 : this.width,
      points: [],
      drawn: 0,
      sent: 0,
    };
    this.live = stroke;
    this.addPoint(stroke, this.pointOf(event));
    this.handlers.onStart?.(stroke);
    this.startFlush();
  }

  onMove(event) {
    if (!this.live || event.pointerId !== this.pointerId) return;
    event.preventDefault();
    const events =
      typeof event.getCoalescedEvents === "function"
        ? event.getCoalescedEvents()
        : null;
    const list = events && events.length ? events : [event];
    for (const item of list) {
      this.addPoint(this.live, this.pointOf(item));
    }
  }

  onUp(event) {
    if (!this.live || event.pointerId !== this.pointerId) return;
    this.addPoint(this.live, this.pointOf(event));
    this.pointerId = null;
    this.finishLive(true);
  }

  addPoint(stroke, point) {
    const points = stroke.points;
    if (points.length >= 2) {
      const dx = point[0] - points[points.length - 2];
      const dy = point[1] - points[points.length - 1];
      if (dx * dx + dy * dy < MIN_DISTANCE * MIN_DISTANCE) return;
    }
    points.push(point[0], point[1]);
    this.drawFrom(stroke, stroke.drawn || 0);
  }

  startFlush() {
    this.stopFlush();
    // Один пакет за 50 мс: примерно 20 сообщений в секунду.
    this.flushTimer = setInterval(() => this.flushPoints(), 50);
  }

  stopFlush() {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }

  flushPoints() {
    const stroke = this.live;
    if (!stroke) return;
    if (stroke.points.length <= stroke.sent) return;
    const points = stroke.points.slice(stroke.sent);
    stroke.sent = stroke.points.length;
    this.handlers.onPoints?.(stroke, points);
  }

  finishLive(send) {
    if (!this.live) return;
    this.stopFlush();
    this.flushPoints();
    const stroke = this.live;
    this.live = null;
    if (send) this.handlers.onEnd?.(stroke);
    this.strokes.push(stroke);
    stroke.drawn = stroke.points.length;
  }

  drawFrom(stroke, fromIndex) {
    const points = stroke.points;
    if (points.length < 2) return;
    const ctx = this.ctx;
    const lineWidth = Math.max(1, stroke.width * this.w);
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (points.length === 2) {
      if (!stroke.drawn) {
        ctx.beginPath();
        ctx.arc(points[0] * this.w, points[1] * this.h, lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
        stroke.drawn = 2;
      }
      return;
    }

    let i = fromIndex > 0 ? fromIndex - 2 : 0;
    ctx.beginPath();
    ctx.moveTo(points[i] * this.w, points[i + 1] * this.h);
    for (i += 2; i < points.length; i += 2) {
      ctx.lineTo(points[i] * this.w, points[i + 1] * this.h);
    }
    ctx.stroke();
    stroke.drawn = points.length;
  }

  redraw() {
    this.ctx.clearRect(0, 0, this.w, this.h);
    for (const stroke of this.strokes) {
      stroke.drawn = 0;
      this.drawFrom(stroke, 0);
    }
    if (this.remoteLive) {
      this.remoteLive.drawn = 0;
      this.drawFrom(this.remoteLive, 0);
    }
    if (this.live) {
      this.live.drawn = 0;
      this.drawFrom(this.live, 0);
    }
  }

  reset() {
    this.stopFlush();
    this.live = null;
    this.remoteLive = null;
    this.pointerId = null;
    this.strokes = [];
    this.redraw();
  }

  undo() {
    if (!this.interactive || this.live) return;
    if (!this.strokes.length) return;
    this.strokes.pop();
    this.redraw();
    this.handlers.onUndo?.(this.strokes.length);
  }

  clear() {
    if (!this.interactive) return;
    this.reset();
    this.handlers.onClear?.();
  }

  // --- сообщения от ведущего (рисующего) ---

  remoteBegin(msg) {
    this.remoteLive = {
      id: msg.id,
      color: msg.color,
      width: msg.width,
      points: [],
      drawn: 0,
    };
  }

  remotePoints(msg) {
    let stroke = null;
    if (this.remoteLive && this.remoteLive.id === msg.id) {
      stroke = this.remoteLive;
    } else {
      stroke = this.strokes.find((item) => item.id === msg.id) || null;
    }
    if (!stroke) {
      stroke = {
        id: msg.id,
        color: "#111827",
        width: 0.012,
        points: [],
        drawn: 0,
      };
      this.remoteLive = stroke;
    }
    const start = stroke.points.length;
    for (const value of msg.points || []) stroke.points.push(value);
    this.drawFrom(stroke, start);
  }

  remoteEnd(msg) {
    let stroke = null;
    if (this.remoteLive && this.remoteLive.id === msg.id) {
      stroke = this.remoteLive;
      this.remoteLive = null;
    } else {
      stroke = this.strokes.find((item) => item.id === msg.id) || null;
    }
    if (!stroke) return;
    if (!this.strokes.includes(stroke)) this.strokes.push(stroke);
    stroke.drawn = stroke.points.length;
  }

  remoteUndo(length) {
    const next = Math.max(0, Math.min(this.strokes.length, length | 0));
    this.strokes.length = next;
    this.redraw();
  }

  remoteClear() {
    this.remoteLive = null;
    this.strokes = [];
    this.redraw();
  }

  loadSync(msg) {
    if (msg.first) {
      this.strokes = [];
      this.remoteLive = null;
    }
    for (const item of msg.strokes || []) {
      if (this.strokes.some((stroke) => stroke.id === item.id)) continue;
      this.strokes.push({ ...item, drawn: 0 });
    }
    this.redraw();
  }

  snapshot() {
    const out = this.strokes.map((stroke) => ({
      id: stroke.id,
      color: stroke.color,
      width: stroke.width,
      points: stroke.points.slice(0, stroke.sent ?? stroke.points.length),
    }));
    if (this.live && this.live.points.length) {
      const points = this.live.points.slice(0, this.live.sent ?? this.live.points.length);
      if (points.length) {
        out.push({
          id: this.live.id,
          color: this.live.color,
          width: this.live.width,
          points,
        });
      }
    }
    return out;
  }
}
