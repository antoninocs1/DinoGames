/* =====================================================================
   Pingo — pegue as gotas de chuva com o balde
   (versão JavaScript do projeto Java/libGDX "Pingo")
   ---------------------------------------------------------------------
   Do original (GamePingo.java): mundo de 8 × 5 (aqui 800 × 500), balde
   de 1 × 1 que anda a 4/s pelas setas ou segue o toque, uma gota por
   segundo caindo a 2/s e 1 ponto por gota pega.
   Novidades: cenário, balde e gotas desenhados em código (varanda com
   chuva, balde com carinha que olha as gotas, água que enche e
   transborda), gotas especiais e granizo, vidas, níveis, sequência,
   modos Clássico / Contra o tempo / Zen, tempestade com vento e raios,
   respingos, sons sintetizados, varanda em pé no celular e recordes.
   ===================================================================== */
(() => {
    "use strict";
    const $ = (id) => document.getElementById(id);

    // ---------- Regras ----------
    const LEVELS = {
        facil: { fall: 170, every: 1.1, accel: 0.06, hail: 0.05, title: "Fácil" },
        normal: { fall: 205, every: 0.9, accel: 0.08, hail: 0.09, title: "Normal" },
        dificil: { fall: 245, every: 0.78, accel: 0.1, hail: 0.13, title: "Difícil", storm: true },
    };
    const MODES = { classico: "Clássico", tempo: "Contra o tempo", zen: "Zen" };
    const LIVES = 5, TIME = 60, FULL = 20, PER_LEVEL = 15, WIDE_TIME = 8;
    const KEY_SPEED = 470;      // balde pelo teclado (px/s; no original 4 unidades/s = 400)
    const HAND_SPEED = 1700;    // balde seguindo o mouse/dedo
    const DROP_R = 12;

    const storage = {
        get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* indisponível */ } },
    };
    const PREFS_KEY = "dinogames-pingo-prefs", REC_KEY = "dinogames-pingo-records", SOUND_KEY = "dinogames-pingo-sound";
    const prefs = Object.assign({ mode: "classico", level: "normal", bucket: "normal", scene: "tarde" }, storage.get(PREFS_KEY) || {});
    const records = Object.assign({}, storage.get(REC_KEY) || {}); // { "classico-normal": 123, … }

    const ui = {
        canvas: $("board"), frame: $("frame"), area: $("area"), overlay: $("overlay"),
        ovIcon: $("ov-icon"), ovTitle: $("ov-title"), ovText: $("ov-text"), ovPlay: $("ov-play"), ovEnd: $("ov-end"),
        status: $("status"), play: $("btn-play"), pause: $("btn-pause"), sound: $("btn-sound"),
        records: $("records"), recTitle: $("rec-title"),
        mode: $("opt-mode"), level: $("opt-level"), bucket: $("opt-bucket"), scene: $("opt-scene"),
        score: $("hud-score"), life: $("hud-life"), lifeLabel: $("hud-life-label"), lvl: $("hud-level"), combo: $("hud-combo"),
    };
    const ctx = ui.canvas.getContext("2d");

    // ---------- Som (Web Audio) ----------
    const sound = {
        ctx: null, on: storage.get(SOUND_KEY) !== false, noiseBuf: null, rain: null,
        ensure() {
            if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); }
            if (this.ctx?.state === "suspended") this.ctx.resume();
            return this.ctx;
        },
        noise() {
            const c = this.ensure();
            if (c && !this.noiseBuf) {
                this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
                const d = this.noiseBuf.getChannelData(0);
                for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            }
            return this.noiseBuf;
        },
        tone(freq, dur, { type = "sine", gain = 0.12, delay = 0, slide = 0 } = {}) {
            const c = this.ensure();
            if (!c || !this.on) return;
            const t = c.currentTime + 0.01 + delay;
            const o = c.createOscillator(), g = c.createGain();
            o.type = type;
            o.frequency.setValueAtTime(freq, t);
            if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g).connect(c.destination);
            o.start(t);
            o.stop(t + dur + 0.02);
        },
        burst(dur, { freq = 800, q = 0.8, gain = 0.15, delay = 0, type = "bandpass" } = {}) {
            const c = this.ensure();
            if (!c || !this.on) return;
            const t = c.currentTime + 0.01 + delay;
            const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
            src.buffer = this.noise();
            f.type = type; f.frequency.value = freq; f.Q.value = q;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            src.connect(f).connect(g).connect(c.destination);
            src.start(t, Math.random());
            src.stop(t + dur + 0.05);
        },
        /** Chiado de chuva ao fundo enquanto a partida corre. */
        rainOn(strong) {
            const c = this.ensure();
            if (!c || !this.on || this.rain) return;
            const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
            src.buffer = this.noise(); src.loop = true;
            f.type = "bandpass"; f.frequency.value = 2600; f.Q.value = 0.35;
            g.gain.setValueAtTime(0.0001, c.currentTime);
            g.gain.exponentialRampToValueAtTime(strong ? 0.035 : 0.022, c.currentTime + 0.8);
            src.connect(f).connect(g).connect(c.destination);
            src.start();
            this.rain = { src, g };
        },
        rainOff() {
            if (!this.rain || !this.ctx) return;
            const { src, g } = this.rain, t = this.ctx.currentTime;
            g.gain.cancelScheduledValues(t);
            g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
            src.stop(t + 0.45);
            this.rain = null;
        },
        catch(n) { const f = 820 + Math.min(n, 30) * 14; this.tone(f, 0.09, { gain: 0.11, slide: 1.6 }); this.tone(f * 1.5, 0.07, { gain: 0.05, delay: 0.04, slide: 1.3 }); },
        gold() { [988, 1319, 1568, 1976].forEach((f, i) => this.tone(f, 0.14, { type: "triangle", gain: 0.07, delay: i * 0.05 })); },
        rainbow() { this.tone(400, 0.45, { type: "sine", gain: 0.09, slide: 3 }); this.tone(600, 0.45, { type: "triangle", gain: 0.04, delay: 0.05, slide: 3 }); },
        bonus() { [784, 1046, 1318].forEach((f, i) => this.tone(f, 0.16, { type: "sine", gain: 0.08, delay: i * 0.07 })); },
        hail() { this.tone(160, 0.22, { type: "triangle", gain: 0.2, slide: 0.5 }); this.burst(0.12, { freq: 2400, q: 1.5, gain: 0.18 }); },
        miss() { this.tone(330, 0.16, { gain: 0.09, slide: 0.45 }); this.burst(0.08, { freq: 1500, gain: 0.05 }); },
        hailFloor() { this.burst(0.07, { freq: 3200, q: 2, gain: 0.06 }); },
        full() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.12, { type: "sine", gain: 0.07, delay: i * 0.045, slide: 1.2 })); this.burst(0.5, { freq: 900, gain: 0.06, delay: 0.1 }); },
        levelUp() { [659, 880].forEach((f, i) => this.tone(f, 0.16, { type: "triangle", gain: 0.08, delay: i * 0.11 })); },
        thunder(delay) { this.burst(1.6, { freq: 120, q: 0.6, gain: 0.35, delay, type: "lowpass" }); this.burst(0.5, { freq: 300, gain: 0.12, delay: delay + 0.05 }); },
        over() { [523, 440, 349, 262].forEach((f, i) => this.tone(f, 0.22, { type: "sine", gain: 0.08, delay: i * 0.13 })); },
        record() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.2, { type: "triangle", gain: 0.08, delay: i * 0.09 })); },
        start() { [660, 990].forEach((f, i) => this.tone(f, 0.1, { gain: 0.07, delay: i * 0.09, slide: 1.4 })); },
    };

    // ---------- Mundo (fica em pé com o celular em pé) ----------
    let W = 800, H = 500, vertical = false, scale = 1, dpr = 1;
    const groundY = () => H - 38;                 // chão da varanda
    const railY = () => groundY() - 74;            // corrimão

    // ---------- Estado ----------
    const bucket = { x: 400, vx: 0, tilt: 0, squash: 0, mood: "", moodT: 0, dent: 0, fill: 0, pour: 0, wave: 0 };
    let drops = [], parts = [], texts = [], ripples = [];
    let phase = "menu"; // menu | play | pause | over
    let score = 0, lives = LIVES, timeLeft = TIME, caught = 0, streak = 0, best = 0, level = 1;
    let spawnT = 0, wideT = 0, elapsed = 0, banner = null, shakeT = 0;
    let hand = null; // x da mão (mouse/dedo) no mundo, ou null
    const keys = new Set();
    let flash = 0, bolt = null, nextBolt = 6, wind = 0;

    const L = () => LEVELS[prefs.level] || LEVELS.normal;
    const mult = () => Math.min(4, 1 + Math.floor(streak / 10));
    const bucketW = () => (prefs.bucket === "grande" ? 118 : 92) * (wideT > 0 ? 1.45 : 1);
    const BUCKET_H = 80;
    const fallSpeed = () => L().fall * Math.min(2.4, 1 + L().accel * (level - 1));
    const spawnEvery = () => Math.max(0.3, L().every * Math.pow(0.93, level - 1));
    const recKey = () => `${prefs.mode}-${prefs.level}`;

    // ---------- Cenário (desenhado uma vez por tamanho/cenário) ----------
    const SCENES = {
        tarde: { sky: ["#5f6496", "#a58aa8", "#e6b9a6"], cloud: "#7d7aa3", cloud2: "#b89cb4", far: "#8c93b4", near: ["#4f5b7a", "#5b6886", "#47526e"],
            win: "#ffd98a", winOn: 0.35, frame: "#2b2f3d", rail: "#353a4b", floor: ["#6b5a55", "#4c3f3d"], rain: "rgba(220,225,255,", glow: "#ffcf8a" },
        garoa: { sky: ["#8ea3b8", "#b9c8d6", "#dfe6ec"], cloud: "#9aaabb", cloud2: "#c4d0db", far: "#a9b7c6", near: ["#71829a", "#7d8ea5", "#66768d"],
            win: "#fff1c2", winOn: 0.12, frame: "#3a4250", rail: "#475161", floor: ["#7e8590", "#5d636d"], rain: "rgba(240,245,255,", glow: "#ffffff" },
        noite: { sky: ["#070d22", "#16224a", "#2d3a68"], cloud: "#1d2a52", cloud2: "#2b3a6a", far: "#1f2a4c", near: ["#121a33", "#18223f", "#0f162c"],
            win: "#ffe08a", winOn: 0.55, frame: "#0d1120", rail: "#1b2236", floor: ["#2a2c3a", "#1b1d28"], rain: "rgba(170,195,255,", glow: "#ffe08a" },
    };
    const S = () => SCENES[prefs.scene] || SCENES.tarde;
    let layers = null; // { key, sky, city, front }
    const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const layer = () => { const c = document.createElement("canvas"); c.width = Math.round(W * scale); c.height = Math.round(H * scale); const g = c.getContext("2d"); g.setTransform(scale, 0, 0, scale, 0, 0); return [c, g]; };

    const buildLayers = () => {
        const key = `${W}x${H}@${scale.toFixed(3)}:${prefs.scene}`;
        if (layers?.key === key) return;
        const sc = S(), rand = rng(17);
        const gy = groundY(), ry = railY();
        // Céu
        const [sky, gs] = layer();
        const grad = gs.createLinearGradient(0, 0, 0, gy);
        grad.addColorStop(0, sc.sky[0]); grad.addColorStop(0.55, sc.sky[1]); grad.addColorStop(1, sc.sky[2]);
        gs.fillStyle = grad; gs.fillRect(0, 0, W, H);
        if (prefs.scene === "noite") { // estrelinhas entre as nuvens e lua atrás da chuva
            gs.fillStyle = "#ffffff55";
            for (let i = 0; i < 40; i++) gs.fillRect(rand() * W, rand() * H * 0.35, 1.5, 1.5);
            const mg = gs.createRadialGradient(W * 0.78, H * 0.16, 4, W * 0.78, H * 0.16, 60);
            mg.addColorStop(0, "#fff8dccc"); mg.addColorStop(0.3, "#fff8dc33"); mg.addColorStop(1, "#fff8dc00");
            gs.fillStyle = mg; gs.fillRect(0, 0, W, H);
        }
        // Cidade: fileira de longe e prédios de perto com janelas
        const [city, gc] = layer();
        const horizon = ry + 20;
        gc.fillStyle = sc.far;
        for (let x = -10; x < W + 10;) {
            const w = 24 + rand() * 46, h = H * (0.16 + rand() * 0.22);
            gc.fillRect(x, horizon - h, w + 1, h);
            if (rand() < 0.3) gc.fillRect(x + w * 0.4, horizon - h - 14, 3, 14); // antena
            x += w;
        }
        gc.fillStyle = "#ffffff10"; gc.fillRect(0, horizon - H * 0.12, W, H * 0.12); // névoa
        for (let x = -20; x < W + 20;) {
            const w = 70 + rand() * 90, h = H * (0.22 + rand() * 0.3);
            const top = horizon - h, col = sc.near[Math.floor(rand() * sc.near.length)];
            gc.fillStyle = col; gc.fillRect(x, top, w, h + 30);
            gc.fillStyle = "#00000022"; gc.fillRect(x + w - 8, top, 8, h + 30);        // sombra lateral
            gc.fillStyle = "#ffffff14"; gc.fillRect(x, top, w, 4);                   // beiral
            if (rand() < 0.4) { // caixa-d'água no telhado
                gc.fillStyle = col; gc.fillRect(x + w * 0.2, top - 16, 26, 16);
                gc.fillStyle = "#00000030"; gc.fillRect(x + w * 0.2, top - 4, 26, 4);
            }
            const cols = Math.max(2, Math.floor((w - 16) / 18)), rows = Math.floor((h - 18) / 22);
            for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
                const wx = x + 10 + c * ((w - 20) / cols), wy = top + 14 + r * 22;
                const on = rand() < sc.winOn;
                gc.fillStyle = on ? sc.win : "#00000033";
                gc.globalAlpha = on ? 0.55 + rand() * 0.4 : 1;
                gc.fillRect(wx, wy, 9, 12);
                gc.globalAlpha = 1;
            }
            x += w + rand() * 14;
        }
        // Frente: batente da janela, corrimão, grades e chão da varanda
        const [front, gf] = layer();
        gf.fillStyle = sc.frame;
        gf.fillRect(0, 0, W, 16);                       // viga de cima
        gf.fillRect(0, 0, 22, H); gf.fillRect(W - 22, 0, 22, H); // batentes
        gf.fillStyle = "#ffffff12"; gf.fillRect(22, 16, W - 44, 3); gf.fillRect(18, 0, 4, H); gf.fillRect(W - 22, 0, 4, H);
        // corrimão e grades
        gf.fillStyle = sc.rail;
        for (let x = 38; x < W - 30; x += 26) gf.fillRect(x, ry + 8, 6, gy - ry - 8);
        gf.fillStyle = "#ffffff10";
        for (let x = 38; x < W - 30; x += 26) gf.fillRect(x, ry + 8, 2, gy - ry - 8);
        gf.fillStyle = sc.rail; gf.fillRect(22, ry, W - 44, 10);
        gf.fillStyle = "#ffffff26"; gf.fillRect(22, ry, W - 44, 2);
        gf.fillStyle = sc.rail; gf.fillRect(22, gy - 12, W - 44, 6);
        // chão (piso molhado com reflexo)
        const fg = gf.createLinearGradient(0, gy, 0, H);
        fg.addColorStop(0, sc.floor[0]); fg.addColorStop(1, sc.floor[1]);
        gf.fillStyle = fg; gf.fillRect(0, gy, W, H - gy);
        gf.fillStyle = "#ffffff1c"; gf.fillRect(0, gy, W, 2);
        gf.strokeStyle = "#00000026"; gf.lineWidth = 1;
        for (let x = 0; x < W; x += 64) { gf.beginPath(); gf.moveTo(x, gy + 2); gf.lineTo(x - 18, H); gf.stroke(); }
        gf.beginPath(); gf.moveTo(0, gy + 18); gf.lineTo(W, gy + 18); gf.stroke();
        // poças fixas
        gf.fillStyle = "#ffffff12";
        [0.18, 0.55, 0.83].forEach((p, i) => { gf.beginPath(); gf.ellipse(W * p, gy + 14 + (i % 2) * 8, 46 - i * 6, 6, 0, 0, Math.PI * 2); gf.fill(); });
        layers = { key, sky, city, front };
    };

    // Nuvens (andam devagar) e chuva de fundo
    let clouds = [], streaks = [];
    const makeScenery = () => {
        const rand = rng(5);
        clouds = Array.from({ length: 7 }, (_, i) => ({ x: rand() * W, y: H * (0.04 + rand() * 0.22), s: 0.7 + rand() * 0.9, v: 4 + rand() * 8, two: i % 2 }));
        streaks = Array.from({ length: Math.round((W * H) / 3200) }, () => ({ x: Math.random() * W, y: Math.random() * H, l: 10 + Math.random() * 16, v: 520 + Math.random() * 260, a: 0.12 + Math.random() * 0.2 }));
    };

    // ---------- Tela ----------
    const fit = () => {
        const wasW = W, wasH = H;
        vertical = window.innerHeight > window.innerWidth * 1.15 && window.innerWidth < 760;
        document.body.classList.toggle("vertical", vertical);
        [W, H] = vertical ? [500, 780] : [800, 500];
        if (W !== wasW || H !== wasH) {
            bucket.x *= W / wasW;
            drops.forEach((d) => { d.x *= W / wasW; d.y *= H / wasH; });
            parts.length = texts.length = ripples.length = 0;
            makeScenery();
        }
        ui.area.style.setProperty("--aspect", String(W / H));
        if (vertical) {
            const free = window.innerHeight - 62 - 24;
            ui.area.style.setProperty("--bw", `${Math.max(220, Math.min(ui.area.parentElement.clientWidth, free * (W / H) + 16))}px`);
        } else ui.area.style.removeProperty("--bw");
        const cssW = ui.canvas.clientWidth || 640;
        const cssH = cssW * (H / W);
        dpr = Math.min(2, window.devicePixelRatio || 1);
        ui.canvas.width = Math.round(cssW * dpr);
        ui.canvas.height = Math.round(cssH * dpr);
        ui.canvas.style.height = `${cssH}px`;
        scale = ui.canvas.width / W;
        layers = null;
        draw();
    };
    const toWorldX = (cx) => {
        const r = ui.canvas.getBoundingClientRect();
        return ((cx - r.left) / r.width) * W;
    };

    // ---------- Placar e textos ----------
    const setStatus = (text, cls = "") => { ui.status.textContent = text; ui.status.className = `status ${cls}`.trim(); };
    const pulse = (el) => { el.classList.remove("pulo"); void el.offsetWidth; el.classList.add("pulo"); };
    let shown = {};
    const renderHud = (force) => {
        const lifeTxt = prefs.mode === "classico"
            ? `${"♥".repeat(Math.max(0, lives))}<i>${"♥".repeat(Math.max(0, LIVES - lives))}</i>`
            : prefs.mode === "tempo" ? `${Math.ceil(timeLeft)}s` : "∞";
        const comboTxt = mult() > 1 ? `${streak} ×${mult()}` : String(streak);
        const vals = { score: String(score), life: lifeTxt, lvl: String(level), combo: comboTxt };
        if (force || shown.score !== vals.score) { ui.score.textContent = vals.score; if (!force) pulse(ui.score); }
        if (force || shown.life !== vals.life) {
            ui.life.innerHTML = vals.life;
            ui.life.className = prefs.mode === "classico" ? "hearts" : "";
            ui.life.classList.toggle("alerta", prefs.mode === "tempo" && timeLeft <= 10);
        }
        if (force || shown.lvl !== vals.lvl) { ui.lvl.textContent = vals.lvl; if (!force) pulse(ui.lvl); }
        if (force || shown.combo !== vals.combo) ui.combo.textContent = vals.combo;
        ui.lifeLabel.textContent = prefs.mode === "tempo" ? "Tempo" : "Vidas";
        shown = vals;
    };
    const renderRecords = () => {
        ui.recTitle.textContent = `Recordes · ${MODES[prefs.mode]}`;
        ui.records.innerHTML = Object.entries(LEVELS).map(([k, lv]) => {
            const v = records[`${prefs.mode}-${k}`];
            return `<span class="${k === prefs.level ? "atual" : ""}">${lv.title}</span><b>${v ? `${v} pts` : "—"}</b>`;
        }).join("");
    };
    const showOverlay = (icon, title, text, { play = "Jogar", end = false } = {}) => {
        ui.ovIcon.textContent = icon; ui.ovTitle.textContent = title; ui.ovText.innerHTML = text;
        ui.ovPlay.textContent = play; ui.ovEnd.hidden = !end;
        ui.overlay.hidden = false;
        ui.canvas.classList.add("paused-cursor");
    };
    const hideOverlay = () => { ui.overlay.hidden = true; ui.canvas.classList.remove("paused-cursor"); };
    const updateButtons = () => {
        ui.pause.disabled = !(phase === "play" || phase === "pause");
        ui.pause.textContent = phase === "pause" ? "▶ Continuar" : "⏸ Pausar";
        ui.play.textContent = phase === "play" || phase === "pause" ? "Recomeçar" : "Jogar";
    };
    const floatText = (x, y, text, color = "#fff", size = 22) => texts.push({ x, y, text, color, size, t: 0 });

    // ---------- Partida ----------
    const reset = () => {
        drops = []; parts = []; texts = []; ripples = [];
        score = 0; lives = LIVES; timeLeft = TIME; caught = 0; streak = 0; best = 0; level = 1;
        spawnT = 0.6; wideT = 0; elapsed = 0; banner = null; flash = 0; bolt = null; nextBolt = 5 + Math.random() * 6;
        Object.assign(bucket, { x: W / 2, vx: 0, tilt: 0, squash: 0, mood: "", moodT: 0, dent: 0, fill: 0, pour: 0, wave: 0 });
        hand = null;
    };
    const startGame = () => {
        reset();
        phase = "play";
        hideOverlay();
        renderHud(true);
        updateButtons();
        setStatus(prefs.mode === "tempo" ? "Pegue o máximo de gotas em 60 segundos!" : prefs.mode === "zen" ? "Modo Zen: só pegar a chuva, sem perder." : "Não deixe as gotas caírem no chão!");
        sound.start();
        sound.rainOn(!!L().storm);
        ui.canvas.focus({ preventScroll: true });
        if (vertical) ui.area.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    const togglePause = () => {
        if (phase === "play") {
            phase = "pause";
            sound.rainOff();
            showOverlay("⏸", "Pausado", "Toque em Continuar para voltar à chuva.", { play: "Continuar", end: true });
            setStatus("Pausado.");
        } else if (phase === "pause") {
            phase = "play";
            hideOverlay();
            sound.rainOn(!!L().storm);
            setStatus("Valendo!");
            ui.canvas.focus({ preventScroll: true });
        }
        updateButtons();
    };
    const gameOver = (why) => {
        phase = "over";
        sound.rainOff();
        const k = recKey(), isRec = score > 0 && score > (records[k] || 0);
        if (isRec) { records[k] = score; storage.set(REC_KEY, records); }
        window.DinoRanking?.score("pingo", `${MODES[prefs.mode]} · ${LEVELS[prefs.level].title}`, score);
        renderRecords();
        const head = why === "time" ? "Tempo esgotado!" : why === "end" ? "Fim da chuva" : "O balde cansou!";
        const det = `Você pegou <b>${score}</b> ponto${score === 1 ? "" : "s"}.<br>${caught} gota${caught === 1 ? "" : "s"} · maior sequência ${best} · nível ${level}`;
        showOverlay(isRec ? "🏆" : why === "time" ? "⏱" : "🌧", isRec ? "Novo recorde!" : head, det, { play: "Jogar de novo" });
        setStatus(isRec ? `Novo recorde: ${score} pontos!` : `${head} ${score} pontos.`, isRec ? "bom" : "");
        if (isRec) sound.record(); else sound.over();
        updateButtons();
    };

    // ---------- Gotas ----------
    const pickType = () => {
        const r = Math.random(), zen = prefs.mode === "zen";
        let acc = 0;
        const table = [
            ["gelo", zen || level < 2 ? 0 : Math.min(0.25, L().hail + level * 0.008)],
            ["ouro", level < 2 ? 0.03 : 0.06],
            ["arco", wideT > 0 ? 0 : 0.022],
            ["coracao", prefs.mode === "classico" && lives < LIVES ? 0.018 : 0],
            ["relogio", prefs.mode === "tempo" ? 0.03 : 0],
        ];
        for (const [t, p] of table) { acc += p; if (r < acc) return t; }
        return "gota";
    };
    const spawn = () => {
        const type = pickType();
        const r = type === "gelo" ? 14 : type === "gota" ? DROP_R : 13;
        const margin = 34;
        // não nasce colada na anterior
        let x = margin + Math.random() * (W - margin * 2);
        const prev = drops[drops.length - 1];
        if (prev && prev.y < 60 && Math.abs(prev.x - x) < 40) x = margin + ((x - margin + W / 2) % (W - margin * 2));
        drops.push({ x, y: -30, r, type, vy: fallSpeed() * (type === "gelo" ? 1.3 : type === "ouro" ? 1.12 : 1), rot: Math.random() * 6, spin: (Math.random() - 0.5) * 6, t: 0 });
    };
    const splash = (x, y, color, n = 10, up = 1) => {
        for (let i = 0; i < n; i++) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
            const sp = (90 + Math.random() * 160) * up;
            parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.45 + Math.random() * 0.3, t: 0, color, size: 1.8 + Math.random() * 2.4, g: 700 });
        }
    };
    const sparkle = (x, y, color, n = 12) => {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 120;
            parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.6 + Math.random() * 0.3, t: 0, color, size: 2 + Math.random() * 2, g: 60, star: true });
        }
    };
    const breakStreak = () => { if (streak >= 10) floatText(bucket.x, groundY() - BUCKET_H - 40, "Sequência perdida", "#fca5a5", 16); streak = 0; };

    const onCatch = (d) => {
        const mouthY = groundY() + 4 - BUCKET_H;
        bucket.squash = 1;
        bucket.wave = 1;
        if (d.type === "gelo") {
            sound.hail();
            bucket.dent = 1; bucket.mood = "ai"; bucket.moodT = 0.9; shakeT = 0.35;
            ui.frame.classList.remove("shake"); void ui.frame.offsetWidth; ui.frame.classList.add("shake");
            sparkle(d.x, mouthY, "#dff4ff", 14);
            breakStreak();
            if (prefs.mode === "classico") { lives--; floatText(d.x, mouthY - 20, "−1 ♥", "#ff8a9a"); setStatus("Ai! O granizo amassou o balde.", "ruim"); if (lives <= 0) { renderHud(); gameOver("lives"); } }
            else if (prefs.mode === "tempo") { timeLeft = Math.max(0, timeLeft - 5); floatText(d.x, mouthY - 20, "−5 s", "#ff8a9a"); setStatus("Granizo! Menos 5 segundos.", "ruim"); }
            return;
        }
        if (d.type === "arco") {
            wideT = WIDE_TIME; sound.rainbow(); sparkle(d.x, mouthY, "#ffd93d", 18);
            floatText(d.x, mouthY - 20, "Balde largo!", "#ffe27a"); setStatus("Arco-íris: balde largo por alguns segundos!", "bom");
            bucket.mood = "feliz"; bucket.moodT = 0.8;
            return;
        }
        if (d.type === "coracao") {
            lives = Math.min(LIVES, lives + 1); sound.bonus(); sparkle(d.x, mouthY, "#ff6b81", 14);
            floatText(d.x, mouthY - 20, "+1 ♥", "#ff8a9a"); bucket.mood = "feliz"; bucket.moodT = 0.8;
            return;
        }
        if (d.type === "relogio") {
            timeLeft += 5; sound.bonus(); sparkle(d.x, mouthY, "#7dd3fc", 14);
            floatText(d.x, mouthY - 20, "+5 s", "#9fe3ff"); bucket.mood = "feliz"; bucket.moodT = 0.8;
            return;
        }
        // gota ou gota dourada
        streak++; caught++; best = Math.max(best, streak);
        const pts = (d.type === "ouro" ? 5 : 1) * mult();
        score += pts;
        if (d.type === "ouro") { sound.gold(); sparkle(d.x, mouthY, "#ffd34d", 16); floatText(d.x, mouthY - 18, `+${pts}`, "#ffe27a", 26); }
        else { sound.catch(streak); splash(d.x, mouthY + 2, "#bfe9ff", 6, 0.6); if (pts > 1) floatText(d.x, mouthY - 16, `+${pts}`, "#bfe9ff", 18); }
        if (streak > 0 && streak % 10 === 0 && mult() <= 4) { floatText(W / 2, H * 0.3, `Sequência ${streak}! ×${mult()}`, "#ffe27a", 30); sound.levelUp(); }
        bucket.mood = "feliz"; bucket.moodT = 0.5;
        bucket.fill += d.type === "ouro" ? 2 : 1;
        if (bucket.fill >= FULL) {
            bucket.fill = 0; bucket.pour = 1;
            const bonus = 10 * mult(); score += bonus;
            sound.full();
            for (let i = 0; i < 3; i++) splash(bucket.x + (i - 1) * bucketW() * 0.35, mouthY, "#8fd8ff", 10, 1.3);
            floatText(bucket.x, mouthY - 40, `Balde cheio! +${bonus}`, "#9fe3ff", 26);
            setStatus(`O balde transbordou: +${bonus} pontos!`, "bom");
        }
        const nl = 1 + Math.floor(caught / PER_LEVEL);
        if (nl > level && prefs.mode !== "zen") {
            level = nl; banner = { text: `Nível ${level}`, t: 0 }; sound.levelUp();
            setStatus(`Nível ${level}: a chuva apertou!`);
        }
    };
    const onMiss = (d) => {
        const gy = groundY();
        if (d.type === "gelo") {
            sound.hailFloor();
            for (let i = 0; i < 6; i++) parts.push({ x: d.x, y: gy, vx: (Math.random() - 0.5) * 160, vy: -60 - Math.random() * 120, life: 0.5, t: 0, color: "#e6f6ff", size: 2.5, g: 700, ice: true });
            return;
        }
        const color = d.type === "ouro" ? "#ffd34d" : "#a8dcff";
        splash(d.x, gy + 2, color, 9);
        ripples.push({ x: d.x, y: gy + 10 + Math.random() * 14, t: 0 });
        if (d.type !== "gota") return;
        sound.miss();
        bucket.mood = "triste"; bucket.moodT = 0.7;
        breakStreak();
        if (prefs.mode === "classico") {
            lives--;
            floatText(d.x, gy - 18, "−1 ♥", "#ff8a9a", 18);
            if (lives <= 0) { renderHud(); gameOver("lives"); }
            else if (lives === 1) setStatus("Cuidado: só resta uma vida!", "ruim");
        }
    };

    // ---------- Atualização ----------
    const update = (dt) => {
        elapsed += dt;
        const gy = groundY(), bw = bucketW(), mouthY = gy + 4 - BUCKET_H;
        // vento (tempestade no Difícil)
        wind = L().storm ? Math.sin(elapsed * 0.45) * 55 + Math.sin(elapsed * 1.7) * 18 : Math.sin(elapsed * 0.3) * 12;

        // Balde: teclado ou mão
        const left = keys.has("ArrowLeft") || keys.has("a") || keys.has("A");
        const right = keys.has("ArrowRight") || keys.has("d") || keys.has("D");
        const old = bucket.x;
        if (left || right) {
            hand = null;
            bucket.x += (right - left) * KEY_SPEED * dt;
        } else if (hand !== null) {
            const dx = hand - bucket.x, step = HAND_SPEED * dt;
            bucket.x += Math.abs(dx) <= step ? dx : Math.sign(dx) * step;
        }
        bucket.x = Math.max(bw / 2 + 24, Math.min(W - bw / 2 - 24, bucket.x));
        bucket.vx = bucket.vx * 0.7 + ((bucket.x - old) / Math.max(dt, 1e-4)) * 0.3;
        bucket.tilt += (Math.max(-0.2, Math.min(0.2, -bucket.vx * 0.00028)) - bucket.tilt) * Math.min(1, dt * 10);
        bucket.squash = Math.max(0, bucket.squash - dt * 5);
        bucket.wave = Math.max(0, bucket.wave - dt * 2.5);
        bucket.dent = Math.max(0, bucket.dent - dt * 0.8);
        bucket.pour = Math.max(0, bucket.pour - dt * 1.6);
        if (bucket.moodT > 0 && (bucket.moodT -= dt) <= 0) bucket.mood = "";
        if (wideT > 0 && (wideT -= dt) <= 0) { wideT = 0; floatText(bucket.x, mouthY - 20, "Balde normal", "#cfe7ff", 15); }

        // Tempo
        if (prefs.mode === "tempo") {
            const before = Math.ceil(timeLeft);
            timeLeft -= dt;
            if (Math.ceil(timeLeft) !== before && timeLeft <= 5 && timeLeft > 0) sound.tone(1200, 0.05, { gain: 0.05 });
            if (timeLeft <= 0) { timeLeft = 0; renderHud(); gameOver("time"); return; }
        }

        // Nascer gotas
        spawnT -= dt;
        if (spawnT <= 0) { spawn(); spawnT = spawnEvery() * (0.75 + Math.random() * 0.5); }

        // Gotas caindo
        for (let i = drops.length - 1; i >= 0; i--) {
            const d = drops[i];
            d.t += dt;
            const prevY = d.y;
            d.y += d.vy * dt;
            d.x += wind * dt * (d.type === "gelo" ? 0.4 : 1);
            d.x = Math.max(d.r + 24, Math.min(W - d.r - 24, d.x));
            d.rot += d.spin * dt;
            const half = bw / 2;
            const inMouth = Math.abs(d.x - bucket.x) <= half - 4 + d.r * 0.4;
            if (d.y + d.r * 0.4 >= mouthY && prevY + d.r * 0.4 < mouthY + 30 && d.y <= mouthY + 30 && inMouth) {
                drops.splice(i, 1);
                onCatch(d);
                if (phase !== "play") return;
                continue;
            }
            // bateu na lateral do balde
            if (d.y > mouthY + 6 && d.y < gy && Math.abs(d.x - bucket.x) < half + d.r * 0.6 && Math.abs(d.x - bucket.x) > half - 6) {
                drops.splice(i, 1);
                splash(d.x, d.y, d.type === "gelo" ? "#e6f6ff" : "#a8dcff", 6);
                onMiss({ ...d, y: gy });
                if (phase !== "play") return;
                continue;
            }
            if (d.y + d.r >= gy + 6) {
                drops.splice(i, 1);
                onMiss(d);
                if (phase !== "play") return;
            }
        }

        // Raios
        if (L().storm) {
            nextBolt -= dt;
            if (nextBolt <= 0) {
                nextBolt = 7 + Math.random() * 10;
                flash = 1;
                const pts = []; let x = W * (0.15 + Math.random() * 0.7), y = 0;
                while (y < railY() - 40) { pts.push([x, y]); x += (Math.random() - 0.5) * 50; y += 18 + Math.random() * 26; }
                bolt = { pts, t: 0 };
                sound.thunder(0.35 + Math.random() * 0.5);
            }
        }
        renderHud();
    };
    const updateFx = (dt) => {
        for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.t >= p.life) parts.splice(i, 1);
        }
        for (let i = texts.length - 1; i >= 0; i--) if ((texts[i].t += dt) > 1.1) texts.splice(i, 1);
        for (let i = ripples.length - 1; i >= 0; i--) if ((ripples[i].t += dt) > 0.8) ripples.splice(i, 1);
        if (banner && (banner.t += dt) > 1.6) banner = null;
        if (bolt && (bolt.t += dt) > 0.22) bolt = null;
        flash = Math.max(0, flash - dt * 2.2);
        shakeT = Math.max(0, shakeT - dt);
        clouds.forEach((c) => { c.x += (c.v + wind * 0.2) * dt; if (c.x - 160 * c.s > W) c.x = -160 * c.s; if (c.x + 160 * c.s < 0) c.x = W + 150 * c.s; });
        streaks.forEach((s) => {
            s.y += s.v * dt; s.x += (wind * 2 + 40) * dt * 0.5;
            if (s.y > railY() + 20) { s.y = -s.l - Math.random() * 40; s.x = Math.random() * W; }
            if (s.x > W) s.x -= W; if (s.x < 0) s.x += W;
        });
    };

    // ---------- Desenho ----------
    const dropPath = (g, x, y, r) => {
        g.beginPath();
        g.moveTo(x, y - r * 2.15);
        g.bezierCurveTo(x + r * 0.3, y - r * 1.45, x + r, y - r * 0.7, x + r, y);
        g.arc(x, y, r, 0, Math.PI);
        g.bezierCurveTo(x - r, y - r * 0.7, x - r * 0.3, y - r * 1.45, x, y - r * 2.15);
        g.closePath();
    };
    const drawDrop = (d) => {
        const { x, y, r } = d;
        if (d.type === "gelo") {
            ctx.save(); ctx.translate(x, y); ctx.rotate(d.rot);
            ctx.beginPath();
            const n = 7;
            for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, rr = r * (0.78 + ((i * 37) % 10) / 34); ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * rr, Math.sin(a) * rr); }
            ctx.closePath();
            const gg = ctx.createLinearGradient(-r, -r, r, r);
            gg.addColorStop(0, "#ffffff"); gg.addColorStop(0.5, "#cfeaff"); gg.addColorStop(1, "#86bfe8");
            ctx.fillStyle = gg; ctx.fill();
            ctx.strokeStyle = "#ffffffcc"; ctx.lineWidth = 1.5; ctx.stroke();
            ctx.fillStyle = "#ffffff"; ctx.globalAlpha = 0.8; ctx.fillRect(-r * 0.4, -r * 0.45, r * 0.35, r * 0.2); ctx.globalAlpha = 1;
            ctx.restore();
            return;
        }
        if (d.type === "coracao" || d.type === "relogio") {
            ctx.save(); ctx.translate(x, y + Math.sin(d.t * 6) * 1.5);
            ctx.fillStyle = "#00000040"; ctx.beginPath(); ctx.arc(1, 3, r + 3, 0, Math.PI * 2); ctx.fill();
            if (d.type === "coracao") {
                ctx.scale(r / 12, r / 12);
                ctx.beginPath(); ctx.moveTo(0, 10); ctx.bezierCurveTo(-16, -2, -8, -15, 0, -6); ctx.bezierCurveTo(8, -15, 16, -2, 0, 10);
                const hg = ctx.createRadialGradient(-4, -6, 1, 0, 0, 14); hg.addColorStop(0, "#ffd1da"); hg.addColorStop(0.35, "#ff5c7a"); hg.addColorStop(1, "#c81e45");
                ctx.fillStyle = hg; ctx.fill();
            } else {
                ctx.fillStyle = "#e9f7ff"; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
                ctx.strokeStyle = "#2b8fd6"; ctx.lineWidth = 3; ctx.stroke();
                ctx.strokeStyle = "#16324f"; ctx.lineWidth = 2; ctx.lineCap = "round";
                ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.65); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(d.t * 4) * r * 0.5, Math.sin(d.t * 4) * r * 0.5); ctx.stroke();
                ctx.fillStyle = "#2b8fd6"; ctx.fillRect(-3, -r - 5, 6, 4);
            }
            ctx.restore();
            return;
        }
        // Gota: rastro de queda, corpo em gota com brilho
        const sp = d.vy;
        ctx.save();
        ctx.translate(x, y); ctx.rotate(Math.atan2(-wind * 0.6, sp) * 0.6); ctx.translate(-x, -y);
        const g = ctx.createLinearGradient(x, y - r * 4.5, x, y - r * 1.8);
        const tc = d.type === "ouro" ? "255,220,120" : "190,230,255";
        g.addColorStop(0, `rgba(${tc},0)`); g.addColorStop(1, `rgba(${tc},0.35)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - r * 0.25, y - r * 1.9); ctx.lineTo(x, y - r * 4.5); ctx.lineTo(x + r * 0.25, y - r * 1.9); ctx.fill();
        dropPath(ctx, x, y, r);
        let fill;
        if (d.type === "ouro") {
            fill = ctx.createRadialGradient(x - r * 0.35, y - r * 0.5, 1, x, y - r * 0.3, r * 1.7);
            fill.addColorStop(0, "#fffbe0"); fill.addColorStop(0.3, "#ffd34d"); fill.addColorStop(1, "#c77d0a");
        } else if (d.type === "arco") {
            fill = ctx.createLinearGradient(x - r, y - r * 2, x + r, y + r);
            const h = (d.t * 220) % 360;
            for (let i = 0; i <= 5; i++) fill.addColorStop(i / 5, `hsl(${(h + i * 60) % 360} 90% 62%)`);
        } else {
            fill = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y - r * 0.3, r * 1.7);
            fill.addColorStop(0, "#f2fbff"); fill.addColorStop(0.28, "#8fd8ff"); fill.addColorStop(1, "#1f7fc6");
        }
        ctx.fillStyle = fill; ctx.fill();
        ctx.strokeStyle = d.type === "ouro" ? "#fff3b088" : "#ffffff66"; ctx.lineWidth = 1.2; ctx.stroke();
        // brilho
        ctx.fillStyle = "#ffffffd0";
        ctx.beginPath(); ctx.ellipse(x - r * 0.42, y - r * 0.25, r * 0.17, r * 0.36, -0.35, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + r * 0.35, y + r * 0.42, r * 0.1, 0, Math.PI * 2); ctx.fill();
        if (d.type === "ouro") { // estrelinhas em volta
            ctx.fillStyle = "#fff6c8";
            for (let i = 0; i < 3; i++) { const a = d.t * 3 + i * 2.1; star(x + Math.cos(a) * r * 1.6, y - r * 0.6 + Math.sin(a) * r * 1.4, 2.6); }
        }
        ctx.restore();
    };
    const star = (x, y, s) => {
        ctx.beginPath();
        ctx.moveTo(x, y - s * 2); ctx.lineTo(x + s * 0.5, y - s * 0.5); ctx.lineTo(x + s * 2, y); ctx.lineTo(x + s * 0.5, y + s * 0.5);
        ctx.lineTo(x, y + s * 2); ctx.lineTo(x - s * 0.5, y + s * 0.5); ctx.lineTo(x - s * 2, y); ctx.lineTo(x - s * 0.5, y - s * 0.5);
        ctx.closePath(); ctx.fill();
    };

    const drawBucket = () => {
        const gy = groundY(), bw = bucketW(), bh = BUCKET_H;
        const bx = bucket.x, by = gy + 4;
        // sombra no chão
        ctx.fillStyle = "#00000040";
        ctx.beginPath(); ctx.ellipse(bx, by + 2, bw * 0.5, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(bucket.tilt);
        const sq = Math.sin(bucket.squash * Math.PI) * 0.08;
        ctx.scale(1 + sq, 1 - sq);
        const topW = bw, botW = bw * 0.76, top = -bh;
        // brilho do arco-íris
        if (wideT > 0) {
            ctx.shadowColor = `hsl(${(elapsed * 200) % 360} 90% 65%)`; ctx.shadowBlur = 18;
        }
        // alça (balança com a inclinação)
        ctx.strokeStyle = "#5d6a7e"; ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(0, top + 4, topW * 0.46, bh * 0.55, -bucket.tilt * 1.5, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
        // corpo
        ctx.beginPath();
        ctx.moveTo(-topW / 2, top); ctx.lineTo(topW / 2, top);
        ctx.lineTo(botW / 2, -4); ctx.quadraticCurveTo(botW / 2, 0, botW / 2 - 6, 0);
        ctx.lineTo(-botW / 2 + 6, 0); ctx.quadraticCurveTo(-botW / 2, 0, -botW / 2, -4);
        ctx.closePath();
        const body = ctx.createLinearGradient(-topW / 2, 0, topW / 2, 0);
        body.addColorStop(0, "#6f7d92"); body.addColorStop(0.22, "#e9eef6"); body.addColorStop(0.34, "#c3ccd9");
        body.addColorStop(0.75, "#8995a8"); body.addColorStop(1, "#5a667a");
        ctx.fillStyle = body; ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#4a5568"; ctx.lineWidth = 1.5; ctx.stroke();
        // frisos
        ctx.strokeStyle = "#ffffff55"; ctx.lineWidth = 2;
        [0.3, 0.82].forEach((k) => {
            const yy = top + bh * k, ww = topW - (topW - botW) * k;
            ctx.beginPath(); ctx.moveTo(-ww / 2 + 2, yy); ctx.quadraticCurveTo(0, yy + 5, ww / 2 - 2, yy); ctx.stroke();
        });
        ctx.strokeStyle = "#00000026";
        [0.3, 0.82].forEach((k) => {
            const yy = top + bh * k + 2.5, ww = topW - (topW - botW) * k;
            ctx.beginPath(); ctx.moveTo(-ww / 2 + 2, yy); ctx.quadraticCurveTo(0, yy + 5, ww / 2 - 2, yy); ctx.stroke();
        });
        // amassado do granizo
        if (bucket.dent > 0) {
            ctx.fillStyle = `rgba(40,50,70,${0.35 * bucket.dent})`;
            ctx.beginPath(); ctx.ellipse(topW * 0.22, top + bh * 0.18, 9, 5, 0.4, 0, Math.PI * 2); ctx.fill();
        }
        // boca do balde com a água
        ctx.fillStyle = "#2b3441";
        ctx.beginPath(); ctx.ellipse(0, top, topW / 2, 8, 0, 0, Math.PI * 2); ctx.fill();
        const lvl = bucket.pour > 0 ? bucket.pour : bucket.fill / FULL;
        if (lvl > 0.01) {
            const wg = ctx.createLinearGradient(0, top - 6, 0, top + 6);
            wg.addColorStop(0, "#bfeaff"); wg.addColorStop(1, "#2f8fd6");
            ctx.fillStyle = wg; ctx.globalAlpha = 0.45 + lvl * 0.55;
            const wy = top + 4 - lvl * 3.5 + Math.sin(elapsed * 9) * bucket.wave * 1.5;
            ctx.beginPath(); ctx.ellipse(0, wy, topW / 2 - 4 - (1 - lvl) * 8, 5 - (1 - lvl) * 2, 0, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = 1;
            if (bucket.wave > 0) { ctx.strokeStyle = `rgba(255,255,255,${0.6 * bucket.wave})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(0, wy, (topW / 2 - 8) * (1.1 - bucket.wave * 0.7), 2.4, 0, 0, Math.PI * 2); ctx.stroke(); }
        }
        ctx.strokeStyle = "#a9b5c7"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(0, top, topW / 2, 8, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "#ffffff99"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(0, top, topW / 2, 8, 0, Math.PI * 0.95, Math.PI * 1.6); ctx.stroke();
        // pinos da alça
        ctx.fillStyle = "#4a5568";
        ctx.beginPath(); ctx.arc(-topW / 2 + 3, top + 9, 3.5, 0, Math.PI * 2); ctx.arc(topW / 2 - 3, top + 9, 3.5, 0, Math.PI * 2); ctx.fill();

        // carinha: olha para a gota mais perto
        const fy = top + bh * 0.55, ex = Math.min(15, bw * 0.16);
        let look = 0, lookY = -1;
        let near = null;
        drops.forEach((d) => { if (d.type !== "gelo" && (!near || d.y > near.y)) near = d; });
        if (near) { look = Math.max(-1, Math.min(1, (near.x - bx) / 160)); lookY = -1; }
        const mood = bucket.mood || (prefs.mode === "classico" && lives === 1 && phase === "play" ? "medo" : "");
        ctx.fillStyle = "#ff8fa355";
        ctx.beginPath(); ctx.ellipse(-ex - 9, fy + 9, 7, 4, 0, 0, Math.PI * 2); ctx.ellipse(ex + 9, fy + 9, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.lineCap = "round";
        if (mood === "feliz") {
            ctx.strokeStyle = "#1c2638"; ctx.lineWidth = 3;
            [-ex, ex].forEach((x) => { ctx.beginPath(); ctx.arc(x, fy + 2, 5.5, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); });
        } else if (mood === "ai") {
            ctx.strokeStyle = "#1c2638"; ctx.lineWidth = 2.6;
            [-ex, ex].forEach((x) => { ctx.beginPath(); ctx.moveTo(x - 4, fy - 4); ctx.lineTo(x + 4, fy + 4); ctx.moveTo(x + 4, fy - 4); ctx.lineTo(x - 4, fy + 4); ctx.stroke(); });
        } else {
            const blink = Math.sin(elapsed * 1.3) > 0.985 ? 0.15 : 1;
            [-ex, ex].forEach((x) => {
                ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.ellipse(x, fy, 6.5, 8 * blink, 0, 0, Math.PI * 2); ctx.fill();
                ctx.strokeStyle = "#1c263855"; ctx.lineWidth = 1; ctx.stroke();
                if (blink === 1) {
                    ctx.fillStyle = "#1c2638"; ctx.beginPath(); ctx.arc(x + look * 2.6, fy + lookY * 2.4, 3.6, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x + look * 2.6 - 1.2, fy + lookY * 2.4 - 1.3, 1.2, 0, Math.PI * 2); ctx.fill();
                }
            });
            if (mood === "triste" || mood === "medo") { // sobrancelhas preocupadas
                ctx.strokeStyle = "#1c2638"; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(-ex - 6, fy - 10); ctx.lineTo(-ex + 4, fy - 13); ctx.moveTo(ex + 6, fy - 10); ctx.lineTo(ex - 4, fy - 13); ctx.stroke();
            }
        }
        // boca
        ctx.strokeStyle = "#1c2638"; ctx.fillStyle = "#7a2836"; ctx.lineWidth = 2.4;
        const my = fy + 13;
        if (mood === "feliz") { ctx.beginPath(); ctx.arc(0, my - 3, 7, 0.1, Math.PI - 0.1); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else if (mood === "ai") { ctx.beginPath(); ctx.ellipse(0, my, 4.5, 5.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        else if (mood === "triste" || mood === "medo") { ctx.beginPath(); ctx.arc(0, my + 6, 6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
        else { ctx.beginPath(); ctx.arc(0, my - 3, 5.5, 0.2, Math.PI - 0.2); ctx.stroke(); }
        ctx.restore();

        // tempo restante do balde largo
        if (wideT > 0) {
            const k = wideT / WIDE_TIME, wy = gy + 20;
            ctx.fillStyle = "#00000055"; ctx.fillRect(bx - 30, wy, 60, 5);
            const rg = ctx.createLinearGradient(bx - 30, 0, bx + 30, 0);
            ["#ff6b6b", "#ffd93d", "#6bcb77", "#4d96ff", "#b46bff"].forEach((c, i) => rg.addColorStop(i / 4, c));
            ctx.fillStyle = rg; ctx.fillRect(bx - 30, wy, 60 * k, 5);
        }
    };

    const drawCloud = (c, color) => {
        const s = c.s;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y + 14 * s, 80 * s, 22 * s, 0, 0, Math.PI * 2);
        ctx.arc(c.x - 40 * s, c.y + 6 * s, 28 * s, 0, Math.PI * 2);
        ctx.arc(c.x - 5 * s, c.y - 8 * s, 38 * s, 0, Math.PI * 2);
        ctx.arc(c.x + 38 * s, c.y + 2 * s, 30 * s, 0, Math.PI * 2);
        ctx.fill();
    };

    const draw = () => {
        if (!W) return;
        buildLayers();
        const sc = S();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(layers.sky, 0, 0);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.globalAlpha = 0.85;
        clouds.forEach((c) => drawCloud(c, c.two ? sc.cloud2 : sc.cloud));
        ctx.globalAlpha = 1;
        // relâmpago (no céu, atrás dos prédios)
        if (flash > 0) { ctx.fillStyle = `rgba(235,240,255,${0.45 * flash})`; ctx.fillRect(0, 0, W, H); }
        if (bolt) {
            ctx.strokeStyle = `rgba(255,255,255,${1 - bolt.t / 0.22})`; ctx.lineWidth = 3; ctx.shadowColor = "#cfe0ff"; ctx.shadowBlur = 16;
            ctx.beginPath(); bolt.pts.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y)); ctx.stroke(); ctx.shadowBlur = 0;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(layers.city, 0, 0);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        // chuva de fundo
        ctx.strokeStyle = sc.rain + "1)"; ctx.lineWidth = 1.2;
        const slant = (wind * 2 + 40) * 0.5 / 600;
        streaks.forEach((s) => { ctx.globalAlpha = s.a; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.l * slant * 1.5, s.y - s.l); ctx.stroke(); });
        ctx.globalAlpha = 1;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(layers.front, 0, 0);
        const shx = shakeT > 0 ? (Math.random() - 0.5) * 6 * shakeT : 0;
        ctx.setTransform(scale, 0, 0, scale, shx * scale, 0);
        if (flash > 0) { ctx.fillStyle = `rgba(235,240,255,${0.12 * flash})`; ctx.fillRect(0, 0, W, H); }

        // ondinhas nas poças
        ripples.forEach((r) => {
            const k = r.t / 0.8;
            ctx.strokeStyle = `rgba(200,230,255,${0.5 * (1 - k)})`; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.ellipse(r.x, r.y, 6 + k * 26, 2 + k * 6, 0, 0, Math.PI * 2); ctx.stroke();
        });
        drops.forEach(drawDrop);
        drawBucket();
        // respingos e brilhos
        parts.forEach((p) => {
            const a = 1 - p.t / p.life;
            ctx.globalAlpha = Math.max(0, a);
            ctx.fillStyle = p.color;
            if (p.star) star(p.x, p.y, p.size * 0.9);
            else if (p.ice) ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
            else { ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size * 0.7, p.size, Math.atan2(p.vy, p.vx) + Math.PI / 2, 0, Math.PI * 2); ctx.fill(); }
        });
        ctx.globalAlpha = 1;
        // textos que sobem
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        texts.forEach((t) => {
            const k = t.t / 1.1;
            ctx.globalAlpha = Math.min(1, (1 - k) * 2);
            ctx.font = `800 ${t.size}px "Segoe UI", system-ui, sans-serif`;
            ctx.lineWidth = 4; ctx.strokeStyle = "#0b1220cc";
            const y = t.y - k * 40;
            ctx.strokeText(t.text, t.x, y); ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, y);
        });
        ctx.globalAlpha = 1;
        if (banner) {
            const k = banner.t / 1.6, a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
            ctx.globalAlpha = a;
            ctx.font = `900 ${vertical ? 46 : 52}px "Segoe UI", system-ui, sans-serif`;
            ctx.lineWidth = 7; ctx.strokeStyle = "#0b1220aa";
            ctx.strokeText(banner.text, W / 2, H * 0.42); ctx.fillStyle = "#ffffff"; ctx.fillText(banner.text, W / 2, H * 0.42);
            ctx.font = `700 18px "Segoe UI", system-ui, sans-serif`;
            ctx.lineWidth = 4; ctx.strokeText("A chuva apertou!", W / 2, H * 0.42 + 40); ctx.fillStyle = "#bfe9ff"; ctx.fillText("A chuva apertou!", W / 2, H * 0.42 + 40);
            ctx.globalAlpha = 1;
        }
        // medidor do balde (canto)
        if (phase !== "menu") {
            const mx = 34, my = 28, bar = vertical ? 80 : 104, k = bucket.pour > 0 ? bucket.pour : bucket.fill / FULL;
            ctx.fillStyle = "#0b1220aa"; roundRect(mx - 6, my - 7, bar + 66, 24, 10); ctx.fill();
            dropPath(ctx, mx + 5, my + 8, 5.5);
            ctx.fillStyle = "#7fd3ff"; ctx.fill();
            ctx.fillStyle = "#ffffff22"; roundRect(mx + 16, my + 1, bar, 8, 4); ctx.fill();
            const mg = ctx.createLinearGradient(mx + 16, 0, mx + 16 + bar, 0); mg.addColorStop(0, "#2f8fd6"); mg.addColorStop(1, "#9fe3ff");
            ctx.fillStyle = mg; roundRect(mx + 16, my + 1, Math.max(0.01, bar * k), 8, 4); ctx.fill();
            ctx.fillStyle = "#cfefff"; ctx.font = `700 12px "Segoe UI", system-ui, sans-serif`; ctx.textAlign = "right"; ctx.textBaseline = "middle";
            ctx.fillText(`${bucket.fill}/${FULL}`, mx + bar + 56, my + 5);
        }
    };
    const roundRect = (x, y, w, h, r) => {
        r = Math.min(r, w / 2, h / 2);
        ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    };

    // ---------- Laço ----------
    let last = performance.now();
    const loop = (now) => {
        const dt = Math.min((now - last) / 1000, 1 / 30);
        last = now;
        if (phase === "play") update(dt);
        if (phase !== "pause") updateFx(dt);
        draw();
        requestAnimationFrame(loop);
    };

    // ---------- Entrada ----------
    const onPointer = (e) => {
        if (phase !== "play") return;
        if (e.pointerType !== "mouse" && e.type === "pointermove" && !e.buttons && e.pressure === 0) return;
        hand = toWorldX(e.clientX);
    };
    ui.canvas.addEventListener("pointerdown", (e) => { if (phase === "play") { ui.canvas.setPointerCapture?.(e.pointerId); hand = toWorldX(e.clientX); } });
    ui.canvas.addEventListener("pointermove", onPointer);
    ui.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    window.addEventListener("keydown", (e) => {
        if (e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key;
        if (["ArrowLeft", "ArrowRight", "a", "A", "d", "D"].includes(k)) { keys.add(k); if (phase === "play") e.preventDefault(); return; }
        if (k === "p" || k === "P" || k === "Escape") { if (phase === "play" || phase === "pause") { e.preventDefault(); togglePause(); } return; }
        if (k === "m" || k === "M") { toggleSound(); return; }
        if (k === "Enter" || (k === " " && phase !== "play")) {
            if (e.target instanceof HTMLButtonElement) return;
            e.preventDefault();
            if (phase === "pause") togglePause(); else if (phase !== "play") startGame();
        }
        if (k === " " && phase === "play") e.preventDefault();
    });
    window.addEventListener("keyup", (e) => keys.delete(e.key));
    window.addEventListener("blur", () => { keys.clear(); if (phase === "play") togglePause(); });
    document.addEventListener("visibilitychange", () => { if (document.hidden && phase === "play") togglePause(); });

    const toggleSound = () => {
        sound.on = !sound.on;
        storage.set(SOUND_KEY, sound.on);
        ui.sound.textContent = sound.on ? "🔊" : "🔇";
        if (!sound.on) sound.rainOff(); else if (phase === "play") sound.rainOn(!!L().storm);
    };

    // ---------- Opções ----------
    const bind = (el, key, after) => {
        el.value = prefs[key];
        if (el.value !== prefs[key]) prefs[key] = el.value;
        el.addEventListener("change", () => { prefs[key] = el.value; storage.set(PREFS_KEY, prefs); after?.(); el.blur(); });
    };
    const optionChanged = () => {
        renderRecords();
        if (phase === "play" || phase === "pause" || phase === "over") {
            phase = "menu";
            sound.rainOff();
            reset();
            showOverlay("💧", "Pingo", "Opção alterada. Toque em Jogar para começar.");
            setStatus("Opção alterada. Toque em Jogar para começar.");
            updateButtons();
        }
        renderHud(true);
    };
    bind(ui.mode, "mode", optionChanged);
    bind(ui.level, "level", optionChanged);
    bind(ui.bucket, "bucket", optionChanged);
    bind(ui.scene, "scene", () => { layers = null; });

    ui.ovPlay.addEventListener("click", () => (phase === "pause" ? togglePause() : startGame()));
    ui.ovEnd.addEventListener("click", () => { if (phase === "pause") gameOver("end"); });
    ui.play.addEventListener("click", startGame);
    ui.pause.addEventListener("click", togglePause);
    ui.sound.addEventListener("click", toggleSound);
    ui.sound.textContent = sound.on ? "🔊" : "🔇";
    window.addEventListener("resize", fit);

    // Leitura do estado (só leitura; usada nos testes automáticos).
    window.__pingo = () => ({ phase, score, lives, timeLeft, level, streak, caught, drops: drops.map((d) => ({ x: d.x, y: d.y, type: d.type })), bucket: { x: bucket.x, fill: bucket.fill }, W, H, vertical });

    makeScenery();
    reset();
    renderHud(true);
    renderRecords();
    updateButtons();
    fit();
    requestAnimationFrame(loop);
})();
