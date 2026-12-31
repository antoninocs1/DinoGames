/* =====================================================================
   Estoura Balões — estoure os balões (ou as bolhas) antes que escapem
   ---------------------------------------------------------------------
   Do original: balões que sobem balançando, combo de ×1 a ×10 que some
   em 1,4 s, contagem dos que escaparam e ritmo que aumenta.
   Novidades: céu com nuvens em volume, morros e luz por cenário; balões
   de látex e bolhas de sabão com a luz calculada ponto a ponto (brilho,
   transparência e as cores da película); cachos amarrados e bolhas
   grudadas; modos, níveis, itens especiais, sons e recordes.
   ===================================================================== */
(() => {
    "use strict";
    const $ = (id) => document.getElementById(id);

    // ---------- Regras ----------
    const LEVELS = {
        facil: { speed: 72, every: 1.05, title: "Fácil" },
        normal: { speed: 98, every: 0.78, title: "Normal" },
        dificil: { speed: 132, every: 0.6, title: "Difícil" },
    };
    const MODES = { classico: "Clássico", tempo: "Contra o tempo", livre: "Livre" };
    const GROUPS = { soltos: "Soltos", juntos: "Juntos", misto: "Soltos e juntos" };
    const LIVES = 5, TIME = 60, PER_LEVEL = 20, COMBO_MAX = 10, COMBO_TIME = 1.4;
    const TAIL = 1.28; // altura da metade de baixo do balão, em raios

    const storage = {
        get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* indisponível */ } },
    };
    const PREFS_KEY = "dinogames-baloes-prefs", REC_KEY = "dinogames-baloes-records", SOUND_KEY = "dinogames-baloes-sound";
    const prefs = Object.assign({ mode: "classico", level: "normal", kind: "baloes", group: "soltos", scene: "dia" }, storage.get(PREFS_KEY) || {});
    const records = Object.assign({}, storage.get(REC_KEY) || {}); // { "classico-normal-soltos": 123, … }

    const ui = {
        canvas: $("board"), area: $("area"), overlay: $("overlay"),
        ovIcon: $("ov-icon"), ovTitle: $("ov-title"), ovText: $("ov-text"), ovPlay: $("ov-play"), ovEnd: $("ov-end"),
        status: $("status"), play: $("btn-play"), pause: $("btn-pause"), sound: $("btn-sound"),
        records: $("records"), recTitle: $("rec-title"),
        mode: $("opt-mode"), level: $("opt-level"), kind: $("opt-kind"), group: $("opt-group"), scene: $("opt-scene"),
        score: $("hud-score"), life: $("hud-life"), lifeLabel: $("hud-life-label"), lvl: $("hud-level"), combo: $("hud-combo"),
    };
    const ctx = ui.canvas.getContext("2d");
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    // ---------- Som (Web Audio) ----------
    const sound = {
        ctx: null, on: storage.get(SOUND_KEY) !== false, noiseBuf: null,
        ensure() {
            if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); }
            if (this.ctx?.state === "suspended") this.ctx.resume();
            return this.ctx;
        },
        noise() {
            const c = this.ctx;
            if (!this.noiseBuf) {
                this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
                const d = this.noiseBuf.getChannelData(0);
                for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            }
            return this.noiseBuf;
        },
        tone(freq, dur, { type = "sine", gain = 0.12, delay = 0, slide = 0 } = {}) {
            if (!this.on) return;
            const c = this.ensure();
            if (!c) return;
            const t = c.currentTime + 0.01 + delay;
            const o = c.createOscillator(), g = c.createGain();
            o.type = type;
            o.frequency.setValueAtTime(freq, t);
            if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g).connect(c.destination);
            o.start(t); o.stop(t + dur + 0.02);
        },
        burst(dur, { freq = 800, q = 0.8, gain = 0.15, type = "bandpass" } = {}) {
            if (!this.on) return;
            const c = this.ensure();
            if (!c) return;
            const t = c.currentTime + 0.01;
            const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
            src.buffer = this.noise();
            f.type = type; f.frequency.value = freq; f.Q.value = q;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(gain, t + 0.003);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            src.connect(f).connect(g).connect(c.destination);
            src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.03);
        },
        /** Balão: estalo seco, mais grave nos maiores. Bolha: "plic" molhado. */
        pop(bubble, r) {
            if (bubble) {
                const f = 1500 - r * 16 + Math.random() * 120;
                this.tone(f, 0.07, { gain: 0.1, slide: 1.9 });
                this.burst(0.03, { freq: 5000, gain: 0.03 });
            } else {
                this.burst(0.09, { freq: 2300 - r * 24, q: 0.5, gain: 0.42 });
                this.tone(260 - r * 2, 0.08, { type: "triangle", gain: 0.2, slide: 0.4 });
            }
        },
        gold() { [988, 1319, 1568, 1976].forEach((f, i) => this.tone(f, 0.14, { type: "triangle", gain: 0.07, delay: i * 0.05 })); },
        bonus() { [784, 1046, 1318].forEach((f, i) => this.tone(f, 0.16, { gain: 0.08, delay: i * 0.07 })); },
        miss() { this.tone(330, 0.2, { gain: 0.08, slide: 0.5 }); },
        levelUp() { [659, 880].forEach((f, i) => this.tone(f, 0.16, { type: "triangle", gain: 0.08, delay: i * 0.11 })); },
        over() { [523, 440, 349, 262].forEach((f, i) => this.tone(f, 0.22, { gain: 0.08, delay: i * 0.13 })); },
        record() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.2, { type: "triangle", gain: 0.08, delay: i * 0.09 })); },
        start() { [660, 990].forEach((f, i) => this.tone(f, 0.1, { gain: 0.07, delay: i * 0.09, slide: 1.4 })); },
    };

    // ---------- Contas de luz e ruído ----------
    const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
    const mix = (a, b, k) => a + (b - a) * k;
    const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
    const rand = (a, b) => a + Math.random() * (b - a);
    const unit = (v) => { const l = Math.hypot(...v); return v.map((n) => n / l); };
    const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const NOISE = (() => { const r = rng(11); return Float32Array.from({ length: 65536 }, r); })();
    const noise = (x, y) => {
        const xi = Math.floor(x), yi = Math.floor(y);
        let u = x - xi, v = y - yi;
        u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const a = (yi & 255) << 8, b = ((yi + 1) & 255) << 8, c = xi & 255, d = (xi + 1) & 255;
        return mix(mix(NOISE[a | c], NOISE[a | d], u), mix(NOISE[b | c], NOISE[b | d], u), v);
    };
    const fbm = (x, y, oct) => {
        let s = 0, a = 0.5, t = 0;
        for (let i = 0; i < oct; i++) { s += a * noise(x, y); t += a; a *= 0.5; x = x * 2.03 + 17.3; y = y * 2.03 + 9.1; }
        return s / t;
    };
    const lin = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
    const byte = (v) => 255 * clamp(v) ** (1 / 2.2);
    const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
    /** Imagem calculada ponto a ponto: fn(x, y) devolve [r, g, b, a], cor de 0 a 1 em luz linear. */
    const paint = (w, h, fn) => {
        const c = canvasOf(w, h), g = c.getContext("2d"), img = g.createImageData(c.width, c.height), d = img.data;
        for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) {
            const p = fn(x, y);
            if (!p) continue;
            d[i] = byte(p[0]); d[i + 1] = byte(p[1]); d[i + 2] = byte(p[2]); d[i + 3] = 255 * clamp(p[3]);
        }
        g.putImageData(img, 0, 0);
        return c;
    };

    // ---------- Cenários ----------
    // sun: posição no céu (fração da tela); dir: de onde vem a luz nos balões (x, y para baixo, z para quem joga).
    const SCENES = {
        dia: {
            sky: [[0, "#1c5fae"], [0.3, "#3f8bd0"], [0.62, "#83bce6"], [0.86, "#c6e1f1"], [1, "#e6eff0"]],
            sun: [0.15, 0.13], sunCore: "#ffffff", glow: "255,246,214", glowSize: 0.62,
            dir: unit([-0.5, -0.62, 0.6]), light: [1.12, 1.06, 0.95], ambTop: [0.42, 0.56, 0.78], ambLow: [0.24, 0.26, 0.2],
            cloudLit: "#ffffff", cloudDark: "#9db2ca", cirrus: "255,255,255", cirrusA: 0.5,
            hills: ["#8fb1c6", "#6f9a9c", "#4c7b52", "#35602f"], field: ["#6f9a45", "#3f6b2a"], tree: ["#6d9a48", "#23451f"],
        },
        tarde: {
            sky: [[0, "#2f3d70"], [0.28, "#6d5f92"], [0.52, "#c47f87"], [0.74, "#f2a36b"], [0.9, "#fbd08a"], [1, "#fde2ac"]],
            sun: [0.2, 0.74], sunCore: "#fffbe8", glow: "255,196,110", glowSize: 0.85,
            dir: unit([-0.8, -0.12, 0.55]), light: [1.25, 0.82, 0.5], ambTop: [0.36, 0.33, 0.5], ambLow: [0.4, 0.26, 0.2],
            cloudLit: "#ffcf9c", cloudDark: "#8a5a7c", cirrus: "255,196,160", cirrusA: 0.6,
            hills: ["#b98a88", "#8d6876", "#5c4a58", "#3a3438"], field: ["#5d5536", "#2e2c22"], tree: ["#6e5a38", "#221f1c"],
        },
        noite: {
            sky: [[0, "#050a1c"], [0.4, "#0e1a3c"], [0.75, "#1f3160"], [1, "#3a4d7c"]],
            sun: [0.17, 0.16], sunCore: "#fdf8e4", glow: "190,208,255", glowSize: 0.45, night: true,
            dir: unit([-0.5, -0.62, 0.6]), light: [0.34, 0.4, 0.56], ambTop: [0.1, 0.13, 0.24], ambLow: [0.05, 0.06, 0.1],
            cloudLit: "#7f93c4", cloudDark: "#182445", cirrus: "150,170,220", cirrusA: 0.22,
            hills: ["#24345c", "#1a2747", "#111b33", "#0b1324"], field: ["#132036", "#0a111e"], tree: ["#1b2c46", "#070c16"],
        },
    };
    const S = () => SCENES[prefs.scene] || SCENES.dia;

    // ---------- Mundo (fica em pé com o celular em pé) ----------
    let W = 800, H = 500, vertical = false, scale = 1;

    /** Nuvem em volume: a sombra vem de quanta nuvem a luz atravessa até cada ponto. */
    const makeCloud = (sc, seed) => {
        const w = 280, h = 150, r = rng(seed), den = new Float32Array(w * h);
        const base = h * 0.76, puffs = [];
        const n = 6 + Math.floor(r() * 4);
        for (let i = 0; i < n; i++) {
            const k = n > 1 ? i / (n - 1) : 0.5, mid = 1 - Math.abs(k - 0.5) * 1.6;
            const pr = h * (0.15 + 0.2 * mid * (0.65 + r() * 0.5));
            puffs.push([w * (0.17 + 0.66 * k) + (r() - 0.5) * 14, base - pr * (0.55 + r() * 0.75 * mid), pr]);
        }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            let e = 0;
            for (const [px, py, pr] of puffs) e = Math.max(e, 1 - Math.hypot(x - px, y - py) / (pr * 1.5));
            if (e <= 0) continue;
            const big = 1 - Math.abs(2 * fbm(x / 34 + seed * 7, y / 34, 5) - 1); // gomos arredondados
            const fine = fbm(x / 11 + seed * 3, y / 11 + 40, 4);
            const edge = Math.min(1, x / 24, (w - x) / 24, y / 14);
            const flat = 1 - smooth(base - 12, base + 14, y + (fine - 0.5) * 22); // base mais reta
            den[y * w + x] = clamp((e * 1.75 + (big - 0.72) * 1.1 + (fine - 0.5) * 0.55 - 0.3) * 1.5) * flat * clamp(edge);
        }
        const lx = sc.dir[0], ly = Math.min(-0.25, sc.dir[1]), ll = Math.hypot(lx, ly);
        const lit = lin(sc.cloudLit), dark = lin(sc.cloudDark);
        const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : den[Math.round(y) * w + Math.round(x)] || 0);
        const light = new Float32Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if (!den[y * w + x]) continue;
            let sum = 0;
            for (let s = 1; s <= 12; s++) sum += at(x + (lx / ll) * s * 3, y + (ly / ll) * s * 3);
            // relevo dos gomos: o lado virado para o sol é mais claro
            const e = 3, gx = fbm((x + e) / 26 + seed * 7, y / 26, 3) - fbm((x - e) / 26 + seed * 7, y / 26, 3), gy = fbm(x / 26 + seed * 7, (y + e) / 26, 3) - fbm(x / 26 + seed * 7, (y - e) / 26, 3);
            light[y * w + x] = clamp(0.3 + 0.75 * Math.exp(-sum * 0.13) - (gx * lx + gy * ly) * 0.75, 0.02, 1);
        }
        return paint(w, h, (x, y) => {
            const d = den[y * w + x];
            if (d <= 0.01) return null;
            let sum = 0, n = 0; // luz espalhada dentro da nuvem: média dos vizinhos
            for (let j = -4; j <= 4; j += 2) for (let i = -4; i <= 4; i += 2) { const v = at(x + i, y + j); if (v > 0) { sum += light[(y + j) * w + x + i]; n++; } }
            const k = clamp(sum / n * 1.1 + (1 - d) * 0.15 + 0.5 * (0.55 - y / h));
            return [mix(dark[0], lit[0], k), mix(dark[1], lit[1], k), mix(dark[2], lit[2], k), smooth(0.02, 0.62, d) * 0.97];
        });
    };

    let back = null, cloudArt = null, clouds = [];
    const horizon = () => H * (vertical ? 0.9 : 0.87);

    const buildBack = () => {
        const key = `${W}x${H}@${scale.toFixed(3)}:${prefs.scene}`;
        if (back?.key === key) return;
        const sc = S(), r = rng(23), hz = horizon();
        const c = canvasOf(W * scale, H * scale), g = c.getContext("2d");
        g.setTransform(scale, 0, 0, scale, 0, 0);
        const sky = g.createLinearGradient(0, 0, 0, hz);
        sc.sky.forEach(([k, col]) => sky.addColorStop(k, col));
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
        const sx = W * sc.sun[0], sy = H * sc.sun[1];
        if (sc.night) for (let i = 0; i < 230; i++) {
            const y = r() ** 1.4 * hz * 0.9, s = 0.35 + r() ** 5 * 1.3;
            g.fillStyle = r() < 0.2 ? "#ffe6c4" : "#e6eeff"; g.globalAlpha = (0.25 + r() * 0.75) * (1 - y / hz);
            g.beginPath(); g.arc(r() * W, y, s, 0, 7); g.fill();
        }
        g.globalAlpha = 1;
        // cirros: véu fino e esticado, bem alto
        const ch = 200, cw = Math.round(ch * W / (hz * 0.8)), [cr, cg, cb] = sc.cirrus.split(",").map((v) => (v / 255) ** 2.2);
        g.drawImage(paint(cw, ch, (x, y) => {
            const wx = x / 70 + y / 60, bend = fbm(x / 60, y / 40, 3) * 1.6;
            const a = smooth(0.5, 0.86, fbm(wx + bend, y / 15 - x / 90 + bend, 5)) * smooth(0.36, 0.62, fbm(x / 80 + 50, y / 50, 3));
            return [cr, cg, cb, a * sc.cirrusA * Math.sin((y / ch) * Math.PI) ** 0.6];
        }), 0, 0, W, hz * 0.8);
        // sol ou lua, com a claridade em volta
        const size = Math.max(W, H) * sc.glowSize;
        const halo = g.createRadialGradient(sx, sy, 0, sx, sy, size);
        [[0, 0.95], [0.04, 0.6], [0.12, 0.3], [0.35, 0.12], [1, 0]].forEach(([k, a]) => halo.addColorStop(k, `rgba(${sc.glow},${a * (sc.night ? 0.45 : 1)})`));
        g.fillStyle = halo; g.fillRect(0, 0, W, H);
        if (sc.night) {
            const moon = lin(sc.sunCore);
            g.drawImage(paint(96, 96, (x, y) => {
                const u = (x - 47.5) / 46, v = (y - 47.5) / 46, d = Math.hypot(u, v);
                if (d > 1) return null;
                const k = (0.62 + 0.38 * smooth(0.36, 0.6, fbm(x / 21 + 5, y / 21 + 31, 4))) * (1 - 0.25 * d ** 4);
                return [moon[0] * k, moon[1] * k, moon[2] * k, (1 - d) * 40];
            }), sx - 19, sy - 19, 38, 38);
        } else {
            const disc = g.createRadialGradient(sx, sy, 0, sx, sy, 30);
            disc.addColorStop(0, sc.sunCore); disc.addColorStop(0.5, sc.sunCore); disc.addColorStop(1, `rgba(${sc.glow},0)`);
            g.fillStyle = disc; g.beginPath(); g.arc(sx, sy, 30, 0, 7); g.fill();
        }

        // Morros: os de longe somem na claridade do horizonte
        const f = canvasOf(W * scale, H * scale), q = f.getContext("2d");
        q.setTransform(scale, 0, 0, scale, 0, 0);
        const mist = q.createLinearGradient(0, hz - 70, 0, hz + 6);
        const mistCol = lin(sc.sky[sc.sky.length - 1][1]).map((v) => Math.round(byte(v))).join(",");
        mist.addColorStop(0, `rgba(${mistCol},0)`); mist.addColorStop(1, `rgba(${mistCol},0.75)`);
        q.fillStyle = mist; q.fillRect(0, hz - 70, W, H);
        const ridge = (i, x) => hz - [26, 14, 2, -9][i] - (fbm(x / [150, 110, 90, 130][i] + i * 40, i * 9 + 3, 4) - 0.5) * [74, 52, 40, 22][i];
        for (let i = 0; i < 4; i++) {
            const gr = q.createLinearGradient(0, hz - 45, 0, hz + 40);
            gr.addColorStop(0, sc.hills[i]); gr.addColorStop(1, i < 3 ? sc.hills[Math.max(0, i - 1)] : sc.field[0]);
            q.fillStyle = gr; q.beginPath(); q.moveTo(0, H);
            for (let x = 0; x <= W; x += 1.5) q.lineTo(x, ridge(i, x) - (i > 0 ? noise(x / 2.4, i * 7) * i * 1.3 : 0));
            q.lineTo(W, H); q.fill();
        }
        // campo e árvores da frente (copas com o lado do sol mais claro)
        const top = (x) => hz + 20 + (fbm(x / 170 + 9, 77, 3) - 0.5) * 24;
        const field = q.createLinearGradient(0, hz + 8, 0, H);
        field.addColorStop(0, sc.field[0]); field.addColorStop(1, sc.field[1]);
        q.fillStyle = field; q.beginPath(); q.moveTo(0, H);
        for (let x = 0; x <= W; x += 3) q.lineTo(x, top(x));
        q.lineTo(W, H); q.fill();
        for (let i = 0; i < W * 5; i++) { // capim
            const x = r() * W, y = top(x) + 2 + r() ** 0.8 * (H - top(x));
            q.globalAlpha = 0.05 + r() * 0.13; q.fillStyle = r() < 0.5 ? sc.tree[0] : sc.tree[1];
            q.fillRect(x, y, 0.8, 1 + ((y - hz) / (H - hz)) * 4);
        }
        q.globalAlpha = 1;
        const tree = (x, s) => {
            const y = top(x) + 2, a = lin(sc.tree[0]), b = lin(sc.tree[1]);
            for (let i = 0; i < 46; i++) {
                const t = i / 45, an = r() * 6.28, d = Math.sqrt(r()) * s * (0.86 - t * 0.25);
                const px = x + Math.cos(an) * d + sc.dir[0] * t * s * 0.32, py = y - s * 0.72 + Math.sin(an) * d * 0.78 + sc.dir[1] * t * s * 0.32;
                const k = clamp(t * 0.85 + (r() - 0.5) * 0.35);
                q.fillStyle = `rgb(${[0, 1, 2].map((n) => Math.round(byte(mix(b[n], a[n], k)))).join(",")})`;
                q.beginPath(); q.arc(px, py, s * (0.13 + r() * 0.13), 0, 7); q.fill();
            }
        };
        for (let x = -5; x < W + 10; x += 5 + r() * 9) if (noise(x / 60, 91) > 0.42) tree(x, 5 + r() * 8);

        back = { key, sky: c, land: f };
        if (cloudArt?.scene !== prefs.scene) cloudArt = { scene: prefs.scene, list: [3, 8, 14, 21, 33].map((s) => makeCloud(sc, s)) };
    };
    const makeClouds = () => {
        const r = rng(9), n = vertical ? 7 : 8;
        clouds = Array.from({ length: n }, (_, i) => { // as de longe: menores, mais baixas e mais lentas
            const near = i / (n - 1);
            return { x: ((i * 0.618) % 1) * (W + 200) - 100, y: horizon() * mix(0.8, 0.2, near) + (r() - 0.5) * 34, w: mix(110, 330, near) * (0.85 + r() * 0.3), v: mix(1.6, 7, near), art: i % 5, a: mix(0.62, 0.96, near) };
        });
    };

    // ---------- Balões e bolhas (imagens prontas, uma por cor e cenário) ----------
    const COLORS = ["#e5262b", "#f0397f", "#8a3fc4", "#2b50d8", "#1b9be8", "#10a5a0", "#2fa838", "#f7c80e", "#f7791a", "#f4f1ec"];
    const GOLD = "#f2b01e";
    const ART = 200, AR = 94; // largura da imagem e raio do balão nela
    let art = new Map();
    const cached = (key, make) => {
        const k = `${prefs.scene}:${key}`;
        if (!art.has(k)) art.set(k, make());
        return art.get(k);
    };

    const balloonArt = (color) => cached(color, () => {
        const sc = S(), c = lin(color), foil = color === GOLD, L = sc.dir;
        const half = unit([L[0], L[1], L[2] + 1]);
        const cx = ART / 2, cy = AR + 5;
        const img = paint(ART, AR * (1 + TAIL) + 24, (px, py) => {
            const x = (px + 0.5 - cx) / AR, y = (py + 0.5 - cy) / AR;
            let r2, ny;
            if (y <= 0) { r2 = 1 - y * y; ny = y; } else {
                const t = y / TAIL, m = 1 - t * t;
                if (m <= 0) return null;
                r2 = m ** 1.4; ny = (1.4 * t * m ** 0.4) / TAIL;
            }
            const z2 = r2 - x * x;
            if (z2 <= 0) return null;
            const cover = (z2 / (2 * Math.hypot(x, ny) + 0.001)) * AR;
            let nz = Math.sqrt(z2);
            const len = Math.hypot(x, ny, nz), nx = x / len;
            ny /= len; nz /= len;
            const nl = nx * L[0] + ny * L[1] + nz * L[2];
            const diff = clamp((nl + 0.35) / 1.35) ** 1.25;
            const up = 0.5 - 0.5 * ny, rim = 1 - nz;
            // luz que atravessa o látex e clareia o lado oposto ao sol
            const through = clamp(-(nx * L[0] + ny * L[1]) + 0.12) ** 1.6 * (1 - rim * 0.55);
            const nh = clamp(nx * half[0] + ny * half[1] + nz * half[2]);
            const spec = nh ** 420 * 2.4 + nh ** 60 * 0.34 + nh ** 11 * 0.09;
            const fres = 0.03 + 0.4 * rim ** 4;
            const ry = 2 * nz * ny; // para onde aponta o reflexo: céu em cima, campo embaixo
            const env = smooth(0.25, -0.35, ry);
            const inner = sc.night ? 0.5 * Math.exp(-(x * x + (y - 0.25) ** 2) * 1.5) + 0.12 : 0; // luzinha de LED à noite
            const out = [0, 0, 0, clamp(cover) * mix(0.93, 1, smooth(0.1, 0.7, rim))];
            for (let i = 0; i < 3; i++) {
                const body = c[i] ** (1 + rim * 0.55); // a borda, mais grossa, fica mais saturada
                const amb = mix(sc.ambLow[i], sc.ambTop[i], up);
                const refl = mix(sc.ambLow[i], sc.ambTop[i] * 1.35, env);
                let v = body * (diff * sc.light[i] * 0.82 + amb * 0.62 + through * sc.light[i] * 0.55 + inner * 1.7) + inner * inner * 0.16;
                if (foil) v = body * (diff * sc.light[i] * 0.55 + amb * 0.3 + inner) + c[i] * refl * 0.9 + c[i] * nh ** 14 * sc.light[i] * 0.8;
                out[i] = v * (1 - fres) + refl * fres + spec * mix(sc.light[i], 1, 0.4) * (sc.night ? 0.6 : 1);
            }
            return out;
        });
        // nó
        const g = img.getContext("2d"), ky = cy + AR * TAIL - 5;
        const shade = (k) => `rgb(${c.map((v, i) => Math.round(byte(v * k * (sc.light[i] * 0.6 + 0.25)))).join(",")})`;
        const kg = g.createLinearGradient(cx - 9, 0, cx + 9, 0);
        kg.addColorStop(0, shade(1.1)); kg.addColorStop(0.35, shade(0.95)); kg.addColorStop(1, shade(0.45));
        g.fillStyle = kg;
        g.beginPath(); g.moveTo(cx - 4, ky); g.quadraticCurveTo(cx - 3, ky + 7, cx - 9, ky + 13); g.quadraticCurveTo(cx, ky + 17, cx + 9, ky + 13); g.quadraticCurveTo(cx + 3, ky + 7, cx + 4, ky); g.fill();
        g.strokeStyle = shade(0.35); g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx - 4, ky + 6); g.quadraticCurveTo(cx, ky + 8, cx + 4, ky + 6); g.stroke();
        return img;
    });

    /** Película da bolha: as cores vêm da espessura da água com sabão (interferência da luz). */
    const filmArt = (n, gold) => cached(`film${n}${gold ? "g" : ""}`, () => {
        const sc = S(), waves = [640, 535, 450], bright = sc.night ? 0.62 : 1;
        return paint(ART, ART, (px, py) => {
            const x = (px + 0.5 - ART / 2) / (ART / 2 - 2), y = (py + 0.5 - ART / 2) / (ART / 2 - 2), d2 = x * x + y * y;
            if (d2 >= 1) return null;
            const d = Math.sqrt(d2), nz = Math.sqrt(1 - d2);
            const bend = fbm(x * 1.5 + n * 11, y * 1.5 + 60, 3) * 2.6;
            const thick = 230 + 250 * (y * 0.5 + 0.5) + 420 * fbm(x * 1.3 + bend, y * 2.1 + bend + n * 5, 4);
            const path = 2 * 1.33 * thick * Math.sqrt(1 - d2 / 1.77);
            const rim = (1 - nz) ** 2.1;
            const alpha = (0.07 + 0.8 * rim + 0.1 * smooth(0.55, 0.95, d)) * clamp((1 - d) * 60);
            const edge = 1 - 0.38 * smooth(0.965, 1, d);
            const out = waves.map((w) => (0.16 + 1.0 * Math.sin((Math.PI * path) / w) ** 2) * bright * edge);
            if (gold) { out[0] = out[0] * 0.4 + 0.75; out[1] = out[1] * 0.4 + 0.42; out[2] *= 0.3; }
            out.push(gold ? Math.min(1, alpha * 1.25 + 0.06) : alpha);
            return out;
        });
    });
    /** Reflexos da bolha: o sol na frente e, de cabeça para baixo, na parede de trás. Não giram com a película. */
    const shineArt = () => cached("shine", () => {
        const sc = S(), L = sc.dir, half = unit([L[0], L[1], L[2] + 0.55]), rear = unit([-half[0] * 0.8, -half[1] * 0.8, half[2]]);
        return paint(ART, ART, (px, py) => {
            const x = (px + 0.5 - ART / 2) / (ART / 2 - 2), y = (py + 0.5 - ART / 2) / (ART / 2 - 2), d2 = x * x + y * y;
            if (d2 >= 1) return null;
            const nz = Math.sqrt(1 - d2), d = Math.sqrt(d2);
            const a1 = clamp(x * half[0] + y * half[1] + nz * half[2]);
            const a2 = clamp(x * rear[0] + y * rear[1] + nz * rear[2]);
            const lh = Math.hypot(half[0], half[1]), side = (x * half[0] + y * half[1]) / (lh * (d + 0.001));
            const arc = Math.exp(-(((d - 0.86) / 0.035) ** 2)); // reflexo do céu acompanhando a curva
            const a = a1 ** 500 * 1.3 + a1 ** 70 * 0.45 + a2 ** 900 * 0.7 + a2 ** 160 * 0.2 + arc * (smooth(0.72, 1, side) * 0.55 + smooth(0.8, 1, -side) * 0.3);
            return [1, 1, sc.night ? 1 : 0.97, a * clamp((1 - d) * 40) * (sc.night ? 0.8 : 1)];
        });
    });

    // ---------- Estado ----------
    let groups = [], parts = [], texts = [], strings = [];
    let phase = "menu"; // menu | play | pause | over
    let score = 0, lives = LIVES, timeLeft = TIME, popped = 0, missed = 0, combo = 1, comboT = 0, best = 1, level = 1;
    let spawnT = 0, clock = 0, banner = null;
    const keys = new Set();
    const aim = { x: 400, y: 250, on: false }; // mira do teclado
    const L = () => LEVELS[prefs.level] || LEVELS.normal;
    const recKey = (lv = prefs.level) => `${prefs.mode}-${lv}-${prefs.group}`;
    const names = () => (prefs.kind === "bolhas" ? ["bolha", "bolhas"] : prefs.kind === "ambos" ? ["estouro", "estouros"] : ["balão", "balões"]);
    const things = () => (prefs.kind === "bolhas" ? "as bolhas" : prefs.kind === "ambos" ? "os balões e as bolhas" : "os balões");

    // ---------- Tela ----------
    const fit = () => {
        const wasW = W, wasH = H;
        vertical = window.innerHeight > window.innerWidth * 1.15 && window.innerWidth < 760;
        document.body.classList.toggle("vertical", vertical);
        [W, H] = vertical ? [500, 780] : [800, 500];
        if (W !== wasW || H !== wasH) {
            groups.forEach((g) => { g.x *= W / wasW; g.y *= H / wasH; });
            parts.length = texts.length = strings.length = 0;
            aim.x = W / 2; aim.y = H / 2;
            makeClouds();
        }
        ui.area.style.setProperty("--aspect", String(W / H));
        if (vertical) {
            const free = window.innerHeight - 62 - 24;
            ui.area.style.setProperty("--bw", `${Math.max(220, Math.min(ui.area.parentElement.clientWidth, free * (W / H) + 16))}px`);
        } else ui.area.style.removeProperty("--bw");
        const cssW = ui.canvas.clientWidth || 640, cssH = cssW * (H / W);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        ui.canvas.width = Math.round(cssW * dpr);
        ui.canvas.height = Math.round(cssH * dpr);
        ui.canvas.style.height = `${cssH}px`;
        scale = ui.canvas.width / W;
        draw();
    };

    // ---------- Placar e textos ----------
    const setStatus = (text, cls = "") => { ui.status.textContent = text; ui.status.className = `status ${cls}`.trim(); };
    const pulse = (el) => { el.classList.remove("pulo"); void el.offsetWidth; el.classList.add("pulo"); };
    let shown = {};
    const renderHud = (force) => {
        const classic = prefs.mode === "classico", timed = prefs.mode === "tempo";
        const vals = {
            score: String(score), lvl: String(level), combo: `×${combo}`,
            life: classic ? `${"♥".repeat(Math.max(0, lives))}<i>${"♥".repeat(Math.max(0, LIVES - lives))}</i>` : timed ? `${Math.ceil(timeLeft)}s` : String(missed),
        };
        if (force || shown.score !== vals.score) { ui.score.textContent = vals.score; if (!force) pulse(ui.score); }
        if (force || shown.life !== vals.life) {
            ui.life.innerHTML = vals.life;
            ui.life.className = classic ? "hearts" : "";
            ui.life.classList.toggle("alerta", timed && timeLeft <= 10);
        }
        if (force || shown.lvl !== vals.lvl) { ui.lvl.textContent = vals.lvl; if (!force) pulse(ui.lvl); }
        if (force || shown.combo !== vals.combo) { ui.combo.textContent = vals.combo; if (!force && combo > 1) pulse(ui.combo); }
        if (force) ui.lifeLabel.textContent = classic ? "Vidas" : timed ? "Tempo" : "Escaparam";
        shown = vals;
    };
    const renderRecords = () => {
        ui.recTitle.textContent = `Recordes · ${MODES[prefs.mode]} · ${GROUPS[prefs.group]}`;
        ui.records.innerHTML = Object.entries(LEVELS).map(([k, lv]) => {
            const v = records[recKey(k)];
            return `<span class="${k === prefs.level ? "atual" : ""}">${lv.title}</span><b>${v ? `${v} pts` : "—"}</b>`;
        }).join("");
    };
    const icon = () => (prefs.kind === "bolhas" ? "🫧" : "🎈");
    const showOverlay = (ic, title, text, { play = "Jogar", end = false } = {}) => {
        ui.ovIcon.textContent = ic; ui.ovTitle.textContent = title; ui.ovText.innerHTML = text;
        ui.ovPlay.textContent = play; ui.ovEnd.hidden = !end;
        ui.overlay.hidden = false;
        ui.canvas.classList.add("paused-cursor");
    };
    const showMenu = () => showOverlay(icon(), "Estoura Balões", `Toque ou clique n${things()} antes que escapem. Estoure em seguida para aumentar o combo!`);
    const hideOverlay = () => { ui.overlay.hidden = true; ui.canvas.classList.remove("paused-cursor"); };
    const updateButtons = () => {
        ui.pause.disabled = !(phase === "play" || phase === "pause");
        ui.pause.textContent = phase === "pause" ? "▶ Continuar" : "⏸ Pausar";
        ui.play.textContent = phase === "play" || phase === "pause" ? "Recomeçar" : "Jogar";
    };
    const floatText = (x, y, text, color = "#fff", size = 22) => texts.push({ x: clamp(x, 60, W - 60), y: Math.max(56, y), text, color, size, t: 0 });

    // ---------- Partida ----------
    const reset = () => {
        groups = []; parts = []; texts = []; strings = [];
        score = 0; lives = LIVES; timeLeft = TIME; popped = 0; missed = 0; combo = 1; comboT = 0; best = 1; level = 1;
        spawnT = 0.15; banner = null; aim.on = false; aim.x = W / 2; aim.y = H / 2;
    };
    const startGame = () => {
        reset();
        phase = "play";
        hideOverlay();
        renderHud(true);
        updateButtons();
        setStatus(prefs.mode === "tempo" ? `Estoure ${things()}: você tem 60 segundos!` : prefs.mode === "livre" ? "Modo Livre: só estourar, sem perder." : `Não deixe ${things()} escaparem!`);
        sound.start();
        ui.canvas.focus({ preventScroll: true });
        if (vertical) ui.area.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    const togglePause = () => {
        if (phase === "play") {
            phase = "pause";
            keys.clear();
            showOverlay("⏸", "Pausado", "Toque em Continuar para voltar ao céu.", { play: "Continuar", end: true });
            setStatus("Pausado.");
        } else if (phase === "pause") {
            phase = "play";
            hideOverlay();
            setStatus("Valendo!");
            ui.canvas.focus({ preventScroll: true });
        }
        updateButtons();
    };
    const gameOver = (why) => {
        phase = "over";
        const k = recKey(), isRec = score > 0 && score > (records[k] || 0);
        if (isRec) { records[k] = score; storage.set(REC_KEY, records); }
        window.DinoRanking?.score("estoura-baloes", `${MODES[prefs.mode]} · ${LEVELS[prefs.level].title} · ${GROUPS[prefs.group]}`, score);
        renderRecords();
        const head = why === "time" ? "Tempo esgotado!" : why === "end" ? "Fim de jogo" : "Escaparam demais!";
        const det = `Você fez <b>${score}</b> ponto${score === 1 ? "" : "s"}.<br>${popped} ${names()[popped === 1 ? 0 : 1]} · ${missed} escap${missed === 1 ? "ou" : "aram"} · combo ×${best} · nível ${level}`;
        showOverlay(isRec ? "🏆" : why === "time" ? "⏱" : icon(), isRec ? "Novo recorde!" : head, det, { play: "Jogar de novo" });
        setStatus(isRec ? `Novo recorde: ${score} pontos!` : `${head} ${score} pontos.`, isRec ? "bom" : "");
        if (isRec) sound.record(); else sound.over();
        updateButtons();
    };

    // ---------- Balões que sobem ----------
    const pickGift = () => {
        const r = Math.random();
        if (r < 0.045) return "ouro";
        if (r < 0.07 && prefs.mode === "classico" && lives < LIVES) return "coracao";
        if (r < 0.08 && prefs.mode === "tempo") return "relogio";
        return "";
    };
    const spawn = () => {
        const bubble = prefs.kind === "bolhas" || (prefs.kind === "ambos" && Math.random() < 0.5);
        const bunch = prefs.group === "juntos" || (prefs.group === "misto" && Math.random() < 0.4);
        const n = bunch ? 3 + Math.floor(Math.random() * (bubble ? 5 : 4)) : 1;
        const first = Math.floor(Math.random() * COLORS.length);
        const items = Array.from({ length: n }, (_, i) => ({
            r: bunch ? (bubble ? rand(15, 32) : rand(23, 30)) : bubble ? rand(17, 42) : rand(24, 41),
            ox: n > 1 ? Math.cos(i * 2.4) * 26 * Math.sqrt(i) : 0, oy: n > 1 ? Math.sin(i * 2.4) * 26 * Math.sqrt(i) : 0,
            rot: 0, color: COLORS[(first + i * 3) % COLORS.length], gift: pickGift(),
            film: Math.floor(Math.random() * 5), spin: rand(-0.25, 0.25), ph: rand(0, 6.28), wob: 0,
        }));
        const g = {
            bubble, items, size: n, x: 0, y: 0, tie: 0, t: rand(0, 9), age: 0,
            v: (L().speed + rand(0, 42)) * (H / 500) ** 0.6 * Math.min(2.5, 1 + 0.09 * (level - 1)) * (bubble ? 0.86 : 1) * (bunch ? 0.72 : 1),
            amp: rand(7, 18), freq: rand(0.9, 1.7), ph: rand(0, 6.28), sway: 0, lean: 0,
        };
        for (let i = 0; i < 50; i++) settle(g, 1 / 30);
        const wide = Math.max(...items.map((b) => Math.abs(b.ox) + b.r)) + g.amp + 8;
        // não nasce em cima do último
        const prev = groups[groups.length - 1];
        for (let i = 0; i < 8; i++) {
            g.x = wide >= W / 2 ? W / 2 : rand(wide, W - wide);
            if (!prev || prev.y < H * 0.8 || Math.abs(prev.x - g.x) > (wide + prev.items[0]?.r || 0)) break;
        }
        g.y = H + Math.max(...items.map((b) => b.r - b.oy)) + 6;
        groups.push(g);
        return n;
    };
    /** Acomoda o cacho: todos puxam para o meio e se empurram; ao estourar um, os outros ocupam o lugar. */
    const settle = (g, dt) => {
        const its = g.items;
        if (g.size > 1) {
            const gap = g.bubble ? 0.86 : 0.92;
            its.forEach((b) => { const k = Math.exp(-dt * 2.2); b.ox *= k; b.oy *= k; });
            for (let pass = 0; pass < 3; pass++) for (let i = 0; i < its.length; i++) for (let j = i + 1; j < its.length; j++) {
                const a = its[i], b = its[j], dx = b.ox - a.ox || 0.1, dy = b.oy - a.oy || 0.1;
                const d = Math.hypot(dx, dy), push = (a.r + b.r) * gap - d;
                if (push <= 0) continue;
                const k = (push / d) * 0.5 * Math.min(1, dt * 14);
                a.ox -= dx * k; a.oy -= dy * k; b.ox += dx * k; b.oy += dy * k;
            }
            const low = Math.max(...its.map((b) => b.oy + b.r * TAIL)) + 34;
            g.tie = g.tie ? mix(g.tie, low, Math.min(1, dt * 4)) : low;
            if (!g.bubble) its.forEach((b) => { b.rot = Math.atan2(b.ox, g.tie - b.oy) * 0.9; });
        }
        its.forEach((b) => { b.wob = Math.max(0, b.wob - dt * 1.6); });
    };
    const posOf = (g, b) => {
        const s = g.bubble ? 0 : g.lean, cs = Math.cos(s), sn = Math.sin(s);
        return [g.x + g.sway + b.ox * cs - b.oy * sn, g.y + b.ox * sn + b.oy * cs, b.rot + s];
    };

    const burst = (g, b, x, y, rot) => {
        if (g.bubble) { // a película se desfaz em gotinhas
            parts.push({ ring: true, x, y, r: b.r, t: 0, life: 0.2 });
            const n = Math.round(12 + b.r * 0.6);
            for (let i = 0; i < n; i++) {
                const a = (i / n) * 6.28 + rand(-0.1, 0.1), sp = rand(15, 75);
                parts.push({ x: x + Math.cos(a) * b.r, y: y + Math.sin(a) * b.r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: rand(0.25, 0.6), size: rand(0.6, 1.7), g: 260, color: ["#ffffff", "#d3f1ff", "#ffd9f3", "#e3ffe8"][i % 4] });
            }
            return;
        }
        // látex: pedaços que se encolhem e giram, e o barbante que cai
        const color = b.gift === "ouro" ? GOLD : b.color;
        parts.push({ flash: true, x, y, r: b.r * 1.2, t: 0, life: 0.09 });
        for (let i = 0; i < 13; i++) {
            const a = (i / 13) * 6.28 + rand(-0.25, 0.25), sp = rand(120, 330);
            parts.push({
                x: x + Math.cos(a) * b.r * 0.7, y: y + Math.sin(a) * b.r * 0.8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, t: 0, life: rand(0.5, 0.95), g: 620, drag: 3.2, color,
                rot: a, spin: rand(-13, 13), size: b.r * rand(0.2, 0.44), pts: Array.from({ length: 7 }, (_, k) => [Math.cos(k * 0.9) * rand(0.5, 1.1), Math.sin(k * 0.9) * rand(0.25, 0.7)]),
            });
        }
        const kx = x - Math.sin(rot) * b.r * 1.4, ky = y + Math.cos(rot) * b.r * 1.4;
        strings.push({ x: kx, y: ky, len: g.size > 1 ? 26 : b.r * 1.9, vx: rand(-20, 20), vy: -g.v * 0.4, rot, spin: rand(-1.6, 1.6), ph: b.ph, t: 0 });
    };

    const pop = (g, b) => {
        const [x, y, rot] = posOf(g, b);
        g.items.splice(g.items.indexOf(b), 1);
        g.items.forEach((o) => { o.wob = 1; });
        burst(g, b, x, y, rot);
        sound.pop(g.bubble, b.r);
        if (navigator.vibrate) navigator.vibrate(15);

        const pts = combo * (b.gift === "ouro" ? 5 : 1);
        score += pts; popped++;
        floatText(x, y - 6, `+${pts}`, b.gift === "ouro" ? "#ffe27a" : "#ffffff", b.gift === "ouro" ? 28 : 16 + combo);
        if (b.gift === "ouro") { sound.gold(); setStatus(`Estrela: +${pts} pontos!`, "bom"); }
        if (b.gift === "coracao") { lives = Math.min(LIVES, lives + 1); sound.bonus(); floatText(x, y - 34, "+1 ♥", "#ff9aa8"); setStatus("Uma vida de volta!", "bom"); }
        if (b.gift === "relogio") { timeLeft += 5; sound.bonus(); floatText(x, y - 34, "+5 s", "#a8e6ff"); setStatus("Mais 5 segundos!", "bom"); }
        if (g.size > 1 && !g.items.length) {
            const bonus = g.size * 2;
            score += bonus; sound.bonus();
            const what = g.bubble ? "Espuma toda" : "Cacho inteiro";
            floatText(x, y - 40, `${what}! +${bonus}`, "#ffe27a", 24);
            setStatus(`${what}: +${bonus} pontos!`, "bom");
        }
        combo = Math.min(COMBO_MAX, combo + 1); comboT = COMBO_TIME; best = Math.max(best, combo);
        const nl = 1 + Math.floor(popped / PER_LEVEL);
        if (nl > level && prefs.mode !== "livre") {
            level = nl; banner = { text: `Nível ${level}`, t: 0 }; sound.levelUp();
            setStatus(`Nível ${level}: mais rápido!`);
        }
        renderHud();
    };
    /** Estoura o que estiver mais perto da frente no ponto tocado. slop: folga para o dedo. */
    const shoot = (x, y, slop) => {
        for (let extra = 0; ; extra = slop) {
            for (let i = groups.length - 1; i >= 0; i--) for (let j = groups[i].items.length - 1; j >= 0; j--) {
                const g = groups[i], b = g.items[j], [bx, by, rot] = posOf(g, b);
                const dx = x - bx, dy = y - by, u = dx * Math.cos(rot) + dy * Math.sin(rot), v = dy * Math.cos(rot) - dx * Math.sin(rot);
                const rx = b.r + extra, ry = (v > 0 && !g.bubble ? b.r * TAIL : b.r) + extra;
                if ((u / rx) ** 2 + (v / ry) ** 2 <= 1) { pop(g, b); return true; }
            }
            if (extra === slop) return false;
        }
    };

    const escaped = (g) => {
        missed += g.items.length;
        combo = 1; comboT = 0;
        if (prefs.mode === "classico") {
            lives--;
            floatText(g.x, 60, "−1 ♥", "#ff9aa8");
            setStatus(g.items.length > 1 ? "Um grupo escapou!" : g.bubble ? "Uma bolha escapou!" : "Um balão escapou!", "ruim");
        }
        sound.miss();
        renderHud();
        if (prefs.mode === "classico" && lives <= 0) gameOver("lives");
    };

    const update = (dt) => {
        const playing = phase === "play";
        spawnT -= dt;
        if (spawnT <= 0 && (playing || !calm)) {
            const n = spawn();
            const every = Math.max(0.27, L().every * 0.93 ** (level - 1));
            spawnT = every * (n > 1 ? 1 + n * 0.42 : 1) * rand(0.8, 1.2) * (playing ? 1 : 1.6);
        }
        for (let i = groups.length - 1; i >= 0; i--) {
            const g = groups[i];
            g.t += dt; g.age += dt;
            g.y -= g.v * dt;
            const before = g.sway;
            g.sway = (Math.sin(g.t * g.freq + g.ph) + (g.bubble ? 0.5 * Math.sin(g.t * g.freq * 2.3 + 1) : 0)) * g.amp;
            g.lean = mix(g.lean, clamp((g.sway - before) / dt / 95, -0.3, 0.3), Math.min(1, dt * 5));
            settle(g, dt);
            if (!g.items.length) { groups.splice(i, 1); continue; }
            if (Math.max(...g.items.map((b) => g.y + b.oy + b.r * (g.bubble ? 1 : TAIL))) < -4) {
                groups.splice(i, 1);
                if (playing) { escaped(g); if (phase !== "play") return; }
            }
        }
        if (!playing) return;
        if (combo > 1 && (comboT -= dt) <= 0) combo = 1;
        const mx = (keys.has("ArrowRight") || 0) - (keys.has("ArrowLeft") || 0), my = (keys.has("ArrowDown") || 0) - (keys.has("ArrowUp") || 0);
        if (mx || my) { aim.on = true; aim.x = clamp(aim.x + mx * 520 * dt, 0, W); aim.y = clamp(aim.y + my * 520 * dt, 0, H); }
        if (prefs.mode === "tempo" && (timeLeft -= dt) <= 0) { timeLeft = 0; renderHud(); gameOver("time"); return; }
        renderHud();
    };
    const updateFx = (dt) => {
        clock += dt;
        clouds.forEach((c) => { c.x += c.v * dt; if (c.x - c.w / 2 > W) c.x = -c.w / 2; });
        parts = parts.filter((p) => {
            p.t += dt;
            if (p.vx !== undefined) {
                const k = Math.exp(-(p.drag || 1.5) * dt);
                p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
                if (p.spin) p.rot += p.spin * dt;
            }
            return p.t < p.life;
        });
        strings = strings.filter((s) => { s.t += dt; s.vy = Math.min(150, s.vy + 260 * dt); s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.spin * dt; return s.y < H + 80; });
        texts = texts.filter((t) => (t.t += dt) < 0.9);
        if (banner && (banner.t += dt) > 1.5) banner = null;
    };

    // ---------- Desenho ----------
    const starPath = (x, y, s) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.45 : s; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); };
    const drawGift = (gift, r) => {
        const s = r * 0.42;
        ctx.save();
        ctx.shadowColor = "#0006"; ctx.shadowBlur = 4 * scale;
        if (gift === "ouro") { starPath(0, 0, s * 1.1); ctx.fillStyle = "#fff8d6"; ctx.fill(); } else if (gift === "coracao") {
            ctx.beginPath(); ctx.moveTo(0, s * 0.95); ctx.bezierCurveTo(-s * 1.7, -s * 0.2, -s * 0.8, -s * 1.3, 0, -s * 0.45); ctx.bezierCurveTo(s * 0.8, -s * 1.3, s * 1.7, -s * 0.2, 0, s * 0.95);
            ctx.fillStyle = "#ff2f55"; ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
        } else {
            ctx.beginPath(); ctx.arc(0, 0, s, 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); ctx.shadowBlur = 0;
            ctx.strokeStyle = "#17415f"; ctx.lineWidth = 2; ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, -s * 0.65); ctx.lineTo(0, 0); ctx.lineTo(s * 0.45, s * 0.2); ctx.stroke();
        }
        ctx.restore();
    };
    const ribbon = () => {
        const night = S().night;
        ctx.lineCap = "round";
        ctx.lineWidth = 2; ctx.strokeStyle = night ? "#0004" : "#24405a30"; ctx.stroke();
        ctx.lineWidth = 1.1; ctx.strokeStyle = night ? "#b9c6e6b0" : "#fffffff0"; ctx.stroke();
    };
    /** Barbante solto, ondulando atrás do balão. */
    const hang = (x, y, len, t, bend) => {
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let i = 1; i <= 10; i++) { const k = i / 10; ctx.lineTo(x + Math.sin(t * 2.6 - k * 4.2) * 5 * k - bend * len * k * k, y + len * k); }
    };
    const drawBalloon = (g, b) => {
        const [x, y, rot] = posOf(g, b), k = b.r / AR;
        const img = balloonArt(b.gift === "ouro" ? GOLD : b.color);
        ctx.save();
        ctx.translate(x, y); ctx.rotate(rot + Math.sin(clock * 24) * b.wob * 0.05);
        ctx.drawImage(img, -(ART / 2) * k, -(AR + 5) * k, img.width * k, img.height * k);
        if (b.gift) drawGift(b.gift, b.r);
        ctx.restore();
    };
    const drawBubbles = (g) => {
        const its = g.items, shine = shineArt();
        its.forEach((b) => {
            const [x, y] = posOf(g, b);
            const w = 0.022 + b.wob * 0.06, q = Math.sin(g.t * 3.1 + b.ph + b.wob * 12) * w; // treme como gelatina
            ctx.save();
            ctx.translate(x, y);
            // grudadas: cada uma vai só até a parede plana que divide com a vizinha
            its.forEach((o) => {
                if (o === b) return;
                const dx = o.ox - b.ox, dy = o.oy - b.oy, d = Math.hypot(dx, dy);
                if (d >= (b.r + o.r) * 1.02 || d < 1) return;
                const cut = (d * d + b.r * b.r - o.r * o.r) / (2 * d), an = Math.atan2(dy, dx), h2 = b.r * b.r - cut * cut;
                ctx.rotate(an);
                if (h2 > 0) {
                    const h = Math.sqrt(h2);
                    ctx.beginPath(); ctx.moveTo(cut, -h); ctx.lineTo(cut, h);
                    ctx.strokeStyle = S().night ? "#a9c4ff66" : "#ffffff8c"; ctx.lineWidth = 1.3; ctx.stroke();
                }
                ctx.beginPath(); ctx.rect(-b.r * 3, -b.r * 3, b.r * 3 + cut, b.r * 6); ctx.clip();
                ctx.rotate(-an);
            });
            ctx.scale(1 + q, 1 - q);
            ctx.save(); ctx.rotate(b.ph * 0.12 + g.age * b.spin); ctx.drawImage(filmArt(b.film, b.gift === "ouro"), -b.r, -b.r, b.r * 2, b.r * 2); ctx.restore();
            if (b.gift) drawGift(b.gift, b.r);
            ctx.drawImage(shine, -b.r, -b.r, b.r * 2, b.r * 2);
            ctx.restore();
        });
    };
    const drawGroup = (g) => {
        if (g.bubble) { drawBubbles(g); return; }
        const knot = (b) => { const [x, y, rot] = posOf(g, b), d = b.r * (TAIL + 0.1); return [x - Math.sin(rot) * d, y + Math.cos(rot) * d]; };
        if (g.size === 1) {
            const b = g.items[0], [kx, ky] = knot(b);
            hang(kx, ky, b.r * 1.9, g.t + b.ph, g.lean); ribbon();
            drawBalloon(g, b);
            return;
        }
        // cacho: os fios se encontram num laço
        const [tx, ty] = posOf(g, { ox: 0, oy: g.tie, rot: 0 });
        g.items.forEach((b) => { const [kx, ky] = knot(b); ctx.beginPath(); ctx.moveTo(kx, ky); ctx.quadraticCurveTo(mix(kx, tx, 0.35), mix(ky, ty, 0.65), tx, ty); ribbon(); });
        hang(tx, ty, 34, g.t, g.lean + 0.12); ribbon();
        hang(tx, ty, 26, g.t + 1.4, g.lean - 0.2); ribbon();
        ctx.fillStyle = S().night ? "#8f2f45" : "#e23b5a";
        ctx.beginPath(); ctx.ellipse(tx - 4.5, ty - 1, 4.6, 2.7, 0.45, 0, 7); ctx.ellipse(tx + 4.5, ty - 1, 4.6, 2.7, -0.45, 0, 7); ctx.fill();
        ctx.fillStyle = "#8c1f36"; ctx.beginPath(); ctx.arc(tx, ty, 1.9, 0, 7); ctx.fill();
        [...g.items].sort((a, b) => a.oy - b.oy).forEach((b) => drawBalloon(g, b));
    };
    const drawParts = () => parts.forEach((p) => {
        const k = p.t / p.life;
        ctx.globalAlpha = 1 - k * k;
        if (p.ring) {
            ctx.strokeStyle = "#ffffff"; ctx.globalAlpha = (1 - k) * 0.75; ctx.lineWidth = 1.4 * (1 - k) + 0.3;
            ctx.setLineDash([5, 3 + k * 10]); ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + k * 0.16), 0, 7); ctx.stroke(); ctx.setLineDash([]);
        } else if (p.flash) {
            const f = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
            f.addColorStop(0, "#ffffffcc"); f.addColorStop(1, "#ffffff00");
            ctx.fillStyle = f; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
        } else if (p.pts) {
            const s = p.size * (1 - k * 0.45), flip = Math.cos(p.t * p.spin * 1.7);
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(s, s * (0.25 + 0.75 * Math.abs(flip)));
            ctx.beginPath(); p.pts.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y)); ctx.closePath();
            ctx.fillStyle = p.color; ctx.fill(); ctx.fillStyle = flip > 0 ? "#ffffff2e" : "#0000003a"; ctx.fill();
            ctx.restore();
        } else { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill(); }
        ctx.globalAlpha = 1;
    });
    const label = (text, x, y, size, color, weight = 800) => {
        ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
        ctx.lineJoin = "round"; ctx.lineWidth = Math.max(3, size / 6); ctx.strokeStyle = "#0b1a30b0";
        ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
    };

    const draw = () => {
        buildBack();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(back.sky, 0, 0);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.imageSmoothingQuality = "high";
        clouds.forEach((c) => { const im = cloudArt.list[c.art], h = c.w * im.height / im.width; ctx.globalAlpha = c.a; ctx.drawImage(im, c.x - c.w / 2, c.y - h / 2, c.w, h); });
        ctx.globalAlpha = 1;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(back.land, 0, 0);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);

        strings.forEach((s) => { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot); hang(0, 0, s.len, s.t * 2 + s.ph, 0); ribbon(); ctx.restore(); });
        groups.forEach(drawGroup);
        drawParts();
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        texts.forEach((t) => { const k = t.t / 0.9; ctx.globalAlpha = Math.min(1, (1 - k) * 2.2); label(t.text, t.x, t.y - k * 38, t.size, t.color); });
        ctx.globalAlpha = 1;
        if (banner) {
            const k = banner.t / 1.5;
            ctx.globalAlpha = k < 0.15 ? k / 0.15 : k > 0.75 ? Math.max(0, (1 - k) / 0.25) : 1;
            label(banner.text, W / 2, H * 0.3, 50, "#fff", 900);
            ctx.globalAlpha = 1;
        }
        if (aim.on && phase === "play") {
            const cross = () => { ctx.beginPath(); ctx.arc(aim.x, aim.y, 15, 0, 7); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([x, y]) => { ctx.moveTo(aim.x + x * 9, aim.y + y * 9); ctx.lineTo(aim.x + x * 21, aim.y + y * 21); }); ctx.stroke(); };
            ctx.lineWidth = 5; ctx.strokeStyle = "#0b1a30a0"; cross(); ctx.lineWidth = 2.2; ctx.strokeStyle = "#fff"; cross();
        }
    };

    // ---------- Laço ----------
    let last = performance.now();
    const loop = (now) => {
        const dt = clamp((now - last) / 1000, 0.001, 1 / 30);
        last = now;
        if (phase !== "pause") { update(dt); updateFx(dt); }
        draw();
        requestAnimationFrame(loop);
    };

    // ---------- Entrada ----------
    ui.canvas.addEventListener("pointerdown", (e) => {
        if (phase !== "play" || e.button > 0) return;
        e.preventDefault();
        ui.canvas.focus({ preventScroll: true });
        aim.on = false;
        const r = ui.canvas.getBoundingClientRect(), k = W / r.width;
        // folga em pontos da tela: o dedo cobre mais que o mouse
        shoot((e.clientX - r.left) * k, (e.clientY - r.top) * k, (e.pointerType === "mouse" ? 3 : 12) * k);
    });
    ui.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    window.addEventListener("keydown", (e) => {
        // Escrevendo o nome no placar, escolhendo opção…: as teclas não são do jogo.
        if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key;
        if (k.startsWith("Arrow")) { if (phase === "play") { keys.add(k); e.preventDefault(); } return; }
        if (k === "p" || k === "P" || k === "Escape") { if (phase === "play" || phase === "pause") { e.preventDefault(); togglePause(); } return; }
        if (k === "m" || k === "M") { toggleSound(); return; }
        if (e.target instanceof HTMLButtonElement) return;
        if (k === " " && phase === "play") { e.preventDefault(); if (!e.repeat) { aim.on = true; shoot(aim.x, aim.y, 10); } return; }
        if ((k === "Enter" || k === " ") && phase !== "play" && !ui.overlay.hidden) {
            e.preventDefault();
            if (phase === "pause") togglePause(); else startGame();
        }
    });
    window.addEventListener("keyup", (e) => keys.delete(e.key));
    window.addEventListener("blur", () => { keys.clear(); if (phase === "play") togglePause(); });
    document.addEventListener("visibilitychange", () => { if (document.hidden && phase === "play") togglePause(); });

    const toggleSound = () => {
        sound.on = !sound.on;
        storage.set(SOUND_KEY, sound.on);
        ui.sound.textContent = sound.on ? "🔊" : "🔇";
    };

    // ---------- Opções ----------
    const bind = (el, key, after) => {
        el.value = prefs[key];
        if (el.selectedIndex < 0) { el.selectedIndex = [...el.options].findIndex((o) => o.defaultSelected); prefs[key] = el.value; }
        el.addEventListener("change", () => { prefs[key] = el.value; storage.set(PREFS_KEY, prefs); after(); el.blur(); });
    };
    const optionChanged = () => {
        phase = "menu";
        reset();
        showMenu();
        setStatus("Opção alterada. Toque em Jogar para começar.");
        updateButtons();
        renderRecords();
        renderHud(true);
    };
    bind(ui.mode, "mode", optionChanged);
    bind(ui.level, "level", optionChanged);
    bind(ui.kind, "kind", optionChanged);
    bind(ui.group, "group", optionChanged);
    bind(ui.scene, "scene", () => { art = new Map(); }); // troca o céu sem parar a partida

    ui.ovPlay.addEventListener("click", () => (phase === "pause" ? togglePause() : startGame()));
    ui.ovEnd.addEventListener("click", () => { if (phase === "pause") gameOver("end"); });
    ui.play.addEventListener("click", startGame);
    ui.pause.addEventListener("click", togglePause);
    ui.sound.addEventListener("click", toggleSound);
    ui.sound.textContent = sound.on ? "🔊" : "🔇";
    window.addEventListener("resize", fit);

    // Leitura do estado (só leitura; usada nos testes automáticos).
    window.__baloes = () => ({ phase, score, lives, missed, popped, combo, level, timeLeft, W, H, vertical, groups: groups.map((g) => ({ bubble: g.bubble, size: g.size, items: g.items.map((b) => { const [x, y] = posOf(g, b); return { x, y, r: b.r, gift: b.gift }; }) })) });

    makeClouds();
    reset();
    showMenu();
    renderHud(true);
    renderRecords();
    updateButtons();
    fit();
    requestAnimationFrame(loop);
})();
