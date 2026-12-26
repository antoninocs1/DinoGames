/* =====================================================================
   Canhão — tiro ao alvo e duelo (versão JavaScript do projeto em Java/libGDX)
   ---------------------------------------------------------------------
   Do original (CanhaoGame.java): mundo 800 × 480, canhão embaixo à esquerda,
   ângulo de 0° a 90° nas setas ← →, Espaço atira, bala a 200 px/s,
   gravidade 49,8 px/s², alvo de 32 px perto do fim da tela; a bala some
   ao acertar o alvo ou ao sair da tela. As cores do canhão (cinza), do
   alvo (amarelo, verde e vermelho) e da bala vêm das imagens do projeto.
   Novidades desta versão: força (↑ ↓), mira com o mouse ou o dedo, a
   trajetória pontilhada (o drawTrajectory() que estava comentado), vento,
   10 balas com pontos por anel, alvos no ar, atrás de muro e se mexendo,
   duelo em morros com crateras (contra o computador ou 2 jogadores),
   explosões, sons, pausa e recordes.
   ===================================================================== */
(() => {
    "use strict";
    const $ = (id) => document.getElementById(id);

    // ---------- Mundo (igual ao original; y para baixo) ----------
    const W = 800, H = 480;
    const GRAVITY = 49.8, SPEED = 200;  // px/s² e px/s com força 100%
    const BULLET_R = 8;                 // projetil.png: 16 × 16
    const BARREL = 40;                  // cano: da articulação até a boca
    const STEP = 1 / 120;               // passo da física (s do jogo)
    const POWER_MIN = 50, POWER_MAX = 130;
    const SHOTS = 10;                   // balas no tiro ao alvo
    const WIN_HITS = 3;                 // acertos para vencer o duelo
    const BLAST = 28;                   // raio da explosão no duelo
    const CRATER = 22;                  // raio da cratera
    const GROUND_Y = H - 20;            // chão do tiro ao alvo (o canhão do original fica em y = 20)
    const LEVELS = {
        // target: raio do alvo; err: erro do computador (graus e % de força) no 1º tiro
        facil: { title: "Fácil", target: 22, err: { a: 7, p: 12 } },
        normal: { title: "Normal", target: 16, err: { a: 3.5, p: 6 } },
        dificil: { title: "Difícil", target: 12, err: { a: 1.5, p: 2.5 } },
    };
    const WINDS = { 0: 0, 1: 14, 2: 30 }; // aceleração máxima do vento (px/s²)
    const COLORS = ["#ff6b6b", "#5aa9ff"];

    const storage = {
        get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* indisponível */ } },
    };
    const PREFS_KEY = "dinogames-canhao-prefs", REC_KEY = "dinogames-canhao-records", SOUND_KEY = "dinogames-canhao-sound";
    const prefs = Object.assign({ mode: "alvo", level: "normal", wind: "1", aim: "curta", pace: "1.6" }, storage.get(PREFS_KEY) || {});
    const records = Object.assign({ alvo: {}, duelo: {} }, storage.get(REC_KEY) || {});

    const ui = {
        canvas: $("board"), frame: $("frame"), area: $("area"), overlay: $("overlay"),
        ovIcon: $("ov-icon"), ovTitle: $("ov-title"), ovText: $("ov-text"), ovPlay: $("ov-play"),
        status: $("status"), play: $("btn-play"), pause: $("btn-pause"), sound: $("btn-sound"), records: $("records"),
        mode: $("opt-mode"), level: $("opt-level"), wind: $("opt-wind"), aim: $("opt-aim"), pace: $("opt-pace"),
        players: [...document.querySelectorAll("#players .player")],
        score: [$("score0"), $("score1")], name: [$("name0"), $("name1")], sub: [$("sub0"), $("sub1")], avatar: [$("avatar0"), $("avatar1")],
        controls: $("aim-controls"), angleVal: $("angle-val"), powerVal: $("power-val"), fire: $("btn-fire"),
    };
    const ctx = ui.canvas.getContext("2d");

    // ---------- Som (Web Audio) ----------
    const sound = {
        ctx: null, buf: null, on: storage.get(SOUND_KEY) !== false,
        ensure() {
            if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); }
            if (this.ctx?.state === "suspended") this.ctx.resume();
            return this.ctx;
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
            g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g).connect(c.destination);
            o.start(t);
            o.stop(t + dur + 0.02);
        },
        /** Ruído filtrado (tiro, explosão, bala no chão). */
        noise(dur, { gain = 0.2, freq = 800, delay = 0 } = {}) {
            const c = this.ensure();
            if (!c || !this.on) return;
            if (!this.buf) {
                const n = c.sampleRate;
                this.buf = c.createBuffer(1, n, c.sampleRate);
                const d = this.buf.getChannelData(0);
                for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
            }
            const t = c.currentTime + 0.01 + delay;
            const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
            s.buffer = this.buf;
            f.type = "lowpass";
            f.frequency.setValueAtTime(freq, t);
            f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.15), t + dur);
            g.gain.setValueAtTime(gain, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            s.connect(f).connect(g).connect(c.destination);
            s.start(t);
            s.stop(t + dur + 0.02);
        },
        fire() { this.noise(0.35, { gain: 0.3, freq: 1600 }); this.tone(95, 0.25, { gain: 0.18, slide: 0.5 }); },
        boom() { this.noise(0.8, { gain: 0.4, freq: 1000 }); this.tone(55, 0.5, { gain: 0.22, slide: 0.6 }); },
        thud() { this.noise(0.22, { gain: 0.16, freq: 420 }); },
        ding(bull) { (bull ? [784, 988, 1318, 1568] : [880, 1175]).forEach((f, i) => this.tone(f, 0.16, { type: "triangle", gain: 0.09, delay: i * 0.08 })); },
        click() { this.tone(1000, 0.03, { type: "triangle", gain: 0.04 }); },
        win() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.22, { type: "triangle", gain: 0.09, delay: i * 0.1 })); },
        lose() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.2, { type: "sine", gain: 0.08, delay: i * 0.12 })); },
        start() { [392, 523].forEach((f, i) => this.tone(f, 0.12, { type: "sine", gain: 0.07, delay: i * 0.1 })); },
    };

    // ---------- Estado ----------
    const isDuel = () => prefs.mode !== "alvo";
    const level = () => LEVELS[prefs.level] || LEVELS.normal;
    const pace = () => Number(prefs.pace) || 1.6;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const rand = (a, b) => a + Math.random() * (b - a);
    const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += Math.random(); return (u - 3) / 1.22; };

    const ground = new Float32Array(W / 2 + 1); // y do chão a cada 2 px
    let walls = [];          // muros { x, y, w, h } (em pé no chão)
    let target = null;       // { x, y, r, baseY, amp, speed, t, floating }
    let cannons = [];        // { x, y, angle, power, facing, color, name, human, recoil }
    let turn = 0;
    let wind = 0;
    let bullet = null;       // { x, y, vx, vy, trail, path, owner }
    let particles = [], popups = [], ghosts = [];
    let phase = "menu";      // menu | aim | cpu | fly | wait | pause | over
    let resumePhase = null;
    let wait = null;         // { t, then }: espera depois de um tiro
    let cpu = null;          // { t, from, plan }
    let cpuTries = 0;        // tiros do computador nesta rodada (a mira melhora)
    let shots = SHOTS, points = 0, targetsHit = 0, streak = 0, bulls = 0;
    let score = [0, 0], round = 0;
    let shake = 0, flash = 0;
    let aimPtr = null;       // mira com o mouse/dedo: { id, x, y, cancel }
    const keys = new Map();  // tecla → instante em que foi apertada
    let scale = 1, dpr = 1;

    // Paisagem (só desenho): montanhas ao fundo e nuvens.
    const hills = Array.from({ length: 21 }, (_, i) => ({ x: i * 40, y: 250 + Math.sin(i * 1.7) * 30 + Math.sin(i * 0.6) * 25 }));
    const clouds = Array.from({ length: 5 }, (_, i) => ({ x: i * 180 + rand(0, 80), y: rand(40, 150), s: rand(0.7, 1.3) }));

    // ---------- Chão ----------
    const groundAt = (x) => {
        const f = clamp(x, 0, W) / 2, i = Math.floor(f), k = f - i;
        return i >= ground.length - 1 ? ground[ground.length - 1] : ground[i] * (1 - k) + ground[i + 1] * k;
    };
    const flatGround = () => ground.fill(GROUND_Y);
    /** Morros do duelo: um morro no meio (entre os canhões) e ondulações; o lugar dos canhões é plano. */
    const hillGround = () => {
        const peakX = W / 2 + rand(-90, 90), peakH = rand(70, 190), width = rand(100, 170);
        const p1 = rand(0, 6.3), p2 = rand(0, 6.3), base = H - rand(45, 85);
        for (let i = 0; i < ground.length; i++) {
            const x = i * 2;
            const y = base - peakH * Math.exp(-(((x - peakX) / width) ** 2)) - 16 * Math.sin(x / 70 + p1) - 8 * Math.sin(x / 29 + p2);
            ground[i] = clamp(y, 140, H - 16);
        }
        for (const c of [60, W - 60]) {
            const yc = ground[c / 2];
            for (let x = c - 50; x <= c + 50; x += 2) {
                const i = x / 2;
                if (i < 0 || i >= ground.length) continue;
                const d = Math.abs(x - c), t = d <= 28 ? 1 : 1 - (d - 28) / 22;
                ground[i] = ground[i] * (1 - t) + yc * t;
            }
        }
    };
    /** Cratera: o chão desce num círculo em volta da explosão. */
    const carve = (cx, cy, r) => {
        for (let x = Math.ceil((cx - r) / 2) * 2; x <= cx + r; x += 2) {
            const i = x / 2;
            if (i < 0 || i >= ground.length) continue;
            const dy = Math.sqrt(Math.max(0, r * r - (x - cx) ** 2));
            if (ground[i] < cy + dy) ground[i] = Math.min(H - 4, Math.max(ground[i], cy + dy));
        }
        cannons.forEach((c) => { c.y = groundAt(c.x); });
    };

    // ---------- Canhão e bala ----------
    const pivot = (c) => ({ x: c.x, y: c.y - 12 });
    const muzzle = (c) => {
        const p = pivot(c), a = (c.angle * Math.PI) / 180;
        return { x: p.x + Math.cos(a) * BARREL * c.facing, y: p.y - Math.sin(a) * BARREL };
    };
    const launch = (c) => {
        const m = muzzle(c), a = (c.angle * Math.PI) / 180, v = (SPEED * c.power) / 100;
        return { x: m.x, y: m.y, vx: Math.cos(a) * v * c.facing, vy: -Math.sin(a) * v };
    };
    /** Um passo como no original (a velocidade muda antes da posição), mais o vento. */
    const step = (b, dt) => {
        b.vx += wind * dt;
        b.vy += GRAVITY * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
    };
    const bodyOf = (c) => ({ x: c.x, y: c.y - 10 });
    /** No que a bala bateu (ou null). */
    const hitTest = (b) => {
        if (target) {
            const d = Math.hypot(b.x - target.x, b.y - target.y);
            if (d < target.r + BULLET_R * 0.6) return { kind: "target", d };
        }
        for (const w of walls) {
            if (b.x + BULLET_R * 0.7 > w.x && b.x - BULLET_R * 0.7 < w.x + w.w && b.y + BULLET_R * 0.7 > w.y) return { kind: "wall" };
        }
        if (isDuel()) {
            for (let i = 0; i < cannons.length; i++) {
                const p = bodyOf(cannons[i]);
                if (Math.hypot(b.x - p.x, b.y - p.y) < 16 + BULLET_R) return { kind: "cannon", i };
            }
        }
        if (b.y + BULLET_R * 0.5 >= groundAt(b.x)) return { kind: "ground" };
        if (b.x < -60 || b.x > W + 60 || b.y > H + 40) return { kind: "out" };
        return null;
    };
    /** Caminho da bala do canhão c (para a mira e o computador). */
    const simulate = (c, maxT, dt = 1 / 60, keep = true) => {
        const b = launch(c), pts = keep ? [{ x: b.x, y: b.y }] : null;
        for (let t = 0; t < maxT; t += dt) {
            step(b, dt);
            if (keep) pts.push({ x: b.x, y: b.y });
            const hit = hitTest(b);
            if (hit) return { pts, hit, end: b };
        }
        return { pts, hit: null, end: b };
    };

    // ---------- Partida ----------
    const human = () => cannons[turn]?.human;
    const makeCannon = (x, facing, i, name, isHuman) => ({ x, y: groundAt(x), angle: 45, power: 100, facing, color: COLORS[i], name, human: isHuman, recoil: 0 });

    const startGame = () => {
        sound.ensure();
        sound.start();
        score = [0, 0]; round = 0;
        points = 0; shots = SHOTS; targetsHit = 0; streak = 0; bulls = 0;
        ghosts = []; particles = []; popups = []; bullet = null; wait = null; cpu = null; aimPtr = null;
        if (isDuel()) newRound();
        else {
            flatGround();
            cannons = [makeCannon(36, 1, 0, "Você", true)];
            turn = 0;
            nextTarget();
            phase = "aim";
        }
        hideOverlay();
        renderHud();
        updateButtons();
        ui.canvas.focus({ preventScroll: true });
        if (matchMedia("(max-width: 860px)").matches) ui.area.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    /** Próximo alvo do tiro ao alvo: no chão, depois no ar, atrás de um muro e, do 10º em diante, se mexendo. */
    const nextTarget = () => {
        const n = targetsHit + 1, r = level().target;
        walls = [];
        ghosts = [];
        let minX = 400;
        if (n >= 7) {
            const h = rand(70, Math.min(200, 60 + n * 10)), x = rand(210, 340);
            walls.push({ x, y: GROUND_Y - h, w: 18, h });
            minX = x + 120;
        }
        const floating = n >= 4;
        const amp = n >= 10 ? rand(35, 70) : 0;
        const x = rand(Math.min(minX, 700), 760);
        const y = floating ? rand(110 + amp, GROUND_Y - 70 - amp) : GROUND_Y - r - 22;
        target = { x, y, baseY: y, r, amp, speed: rand(0.7, 1.2), t: rand(0, 6), floating };
        const max = WINDS[prefs.wind] || 0;
        wind = max ? Math.round((Math.random() < 0.5 ? -1 : 1) * rand(n <= 1 ? 0.2 : 0.35, 1) * max) : 0;
        setStatus(n === 1
            ? "Acerte o alvo! ← → mudam o ângulo, ↑ ↓ a força e Espaço atira (ou arraste no campo e solte)."
            : `Alvo nº ${n}${amp ? " — ele se mexe!" : walls.length ? " — atrás do muro." : floating ? " — no ar." : "."} ${windText()}`);
    };

    /** Nova rodada do duelo: morros novos, vento novo; quem começa alterna. */
    const newRound = () => {
        hillGround();
        walls = [];
        target = null;
        ghosts = [];
        const vsCpu = prefs.mode === "cpu";
        cannons = [makeCannon(60, 1, 0, vsCpu ? "Você" : "Jogador 1", true), makeCannon(W - 60, -1, 1, vsCpu ? "Computador" : "Jogador 2", !vsCpu)];
        const max = WINDS[prefs.wind] || 0;
        wind = max ? Math.round(rand(-1, 1) * max) : 0;
        cpuTries = 0;
        turn = round % 2;
        round++;
        beginTurn();
    };

    const beginTurn = () => {
        const c = cannons[turn];
        if (!c.human) {
            phase = "cpu";
            cpu = { t: 0, from: { a: c.angle, p: c.power }, plan: planCpu() };
            setStatus(`🤖 Computador mirando… ${windText()}`);
        } else {
            phase = "aim";
            const who = prefs.mode === "2" ? `Vez do ${c.name}` : "Sua vez";
            setStatus(`${who}: ajuste o ângulo e a força e atire. ${windText()}`);
        }
        renderHud();
        updateButtons();
    };

    /**
     * Mira do computador: testa ângulos e forças com o vento e os morros e escolhe o tiro que cai
     * mais perto do outro canhão; depois erra um pouco (menos a cada tiro, como quem corrige).
     */
    const planCpu = () => {
        const me = cannons[turn], foe = bodyOf(cannons[1 - turn]), self = bodyOf(me);
        let best = null;
        for (let a = 12; a <= 86; a += 2) {
            for (let p = POWER_MIN; p <= POWER_MAX; p += 2) {
                const r = simulate({ ...me, angle: a, power: p }, 25, 1 / 60, false);
                const e = r.end;
                let d = r.hit?.kind === "cannon" && r.hit.i !== turn ? 0 : Math.hypot(e.x - foe.x, e.y - foe.y);
                if (Math.hypot(e.x - self.x, e.y - self.y) < BLAST + 12) d += 500; // nunca no próprio pé
                if (!best || d < best.d) best = { a, p, d };
            }
        }
        const k = Math.pow(0.6, cpuTries), err = level().err;
        return {
            a: clamp(best.a + gauss() * err.a * k, 5, 88),
            p: clamp(best.p + gauss() * err.p * k, POWER_MIN, POWER_MAX),
        };
    };

    const fire = (byCpu = false) => {
        if (!(phase === "aim" && human()) && !(phase === "cpu" && byCpu)) return;
        if (!isDuel() && shots <= 0) return;
        const c = cannons[turn];
        if (!isDuel()) shots--;
        const b = launch(c);
        bullet = { ...b, trail: [], path: [{ x: b.x, y: b.y }], owner: turn };
        c.recoil = 1;
        const m = muzzle(c), a = (c.angle * Math.PI) / 180;
        for (let i = 0; i < 14; i++) {
            const s = rand(10, 60), spread = rand(-0.5, 0.5);
            particles.push({ kind: "smoke", x: m.x, y: m.y, vx: Math.cos(a + spread) * s * c.facing, vy: -Math.sin(a + spread) * s, life: 0, max: rand(0.6, 1.2), size: rand(5, 10) });
        }
        for (let i = 0; i < 8; i++) particles.push({ kind: "spark", x: m.x, y: m.y, vx: Math.cos(a) * rand(60, 160) * c.facing + rand(-30, 30), vy: -Math.sin(a) * rand(60, 160) + rand(-30, 30), life: 0, max: rand(0.15, 0.35), size: 2.5, color: "#ffd166" });
        flash = 0.5;
        sound.fire();
        phase = "fly";
        renderHud();
        updateButtons();
    };

    const explode = (x, y, big, colors = ["#ffd166", "#ff8c42", "#ef476f"]) => {
        const n = big ? 46 : 18;
        for (let i = 0; i < n; i++) {
            const a = rand(0, Math.PI * 2), s = rand(40, big ? 260 : 140);
            particles.push({ kind: "spark", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (big ? 60 : 30), life: 0, max: rand(0.4, big ? 1.1 : 0.7), size: rand(2, big ? 4.5 : 3), color: colors[i % colors.length] });
        }
        for (let i = 0; i < (big ? 16 : 6); i++) {
            particles.push({ kind: "smoke", x: x + rand(-8, 8), y: y + rand(-6, 6), vx: rand(-25, 25), vy: rand(-45, -10), life: 0, max: rand(0.8, 1.6), size: rand(8, big ? 18 : 12) });
        }
        particles.push({ kind: "ring", x, y, life: 0, max: big ? 0.5 : 0.35, size: big ? BLAST + 18 : 16 });
        if (big) { shake = 0.5; ui.frame.classList.remove("shake"); void ui.frame.offsetWidth; ui.frame.classList.add("shake"); }
    };
    const popup = (x, y, text, color = "#fff") => popups.push({ x, y, text, color, life: 0 });

    /** Onde a bala parou: pontos, cratera, acerto no duelo, a próxima vez. */
    const resolve = (hit) => {
        const b = bullet;
        bullet = null;
        ghosts.unshift(b.path);
        ghosts.length = Math.min(ghosts.length, 2);
        if (!isDuel()) return resolveTarget(hit, b);

        // Duelo: explosão, cratera e quem foi atingido.
        const x = clamp(b.x, 0, W), y = Math.min(b.y, H);
        let victim = hit.kind === "cannon" ? hit.i : -1;
        if (victim < 0 && hit.kind !== "out") {
            cannons.forEach((c, i) => { const p = bodyOf(c); if (victim < 0 && Math.hypot(x - p.x, y - p.y) < BLAST) victim = i; });
        }
        if (hit.kind !== "out") carve(x, y, victim >= 0 ? CRATER + 8 : CRATER);
        if (!cannons[turn].human) cpuTries++;
        if (victim >= 0) {
            const scorer = 1 - victim;
            score[scorer]++;
            explode(bodyOf(cannons[victim]).x, bodyOf(cannons[victim]).y, true);
            sound.boom();
            popup(bodyOf(cannons[victim]).x, bodyOf(cannons[victim]).y - 40, victim === turn ? "Fogo amigo!" : "ACERTOU!", COLORS[scorer]);
            ui.score[scorer].classList.remove("pulo"); void ui.score[scorer].offsetWidth; ui.score[scorer].classList.add("pulo");
            const name = cannons[scorer].name;
            setStatus(victim === turn ? `💥 ${cannons[turn].name} acertou o próprio canhão! Ponto para ${name}.` : `💥 ${name} acertou! ${score[0]} × ${score[1]}`, cannons[scorer].human && prefs.mode === "cpu" ? "bom" : prefs.mode === "cpu" ? "ruim" : "bom");
            renderHud();
            phase = "wait";
            wait = { t: 1.9, then: () => (score[scorer] >= WIN_HITS ? gameOver() : newRound()) };
            return;
        }
        if (hit.kind !== "out") { explode(x, y, false, ["#c08a5b", "#8d5a3b", "#ffd166"]); sound.thud(); }
        const foe = bodyOf(cannons[1 - turn]);
        const dist = Math.round(Math.abs(x - foe.x) / 4);
        if (cannons[turn].human) setStatus(hit.kind === "out" ? "A bala saiu do campo. Tente com menos força ou outro ângulo." : `Errou por ${dist} m. ${windText()}`);
        turn = 1 - turn;
        phase = "wait";
        wait = { t: 0.8, then: beginTurn };
    };

    const resolveTarget = (hit, b) => {
        if (hit.kind === "target") {
            const r = target.r, d = hit.d;
            const pts = d <= r * 0.38 + 1 ? 100 : d <= r * 0.7 + 1 ? 50 : 25;
            const bull = pts === 100;
            points += pts;
            targetsHit++;
            streak++;
            if (bull) { bulls++; shots++; }
            explode(target.x, target.y, false, bull ? ["#e53935", "#ffd400", "#2ecc40", "#fff"] : ["#ffd400", "#2ecc40"]);
            popup(target.x, target.y - r - 16, bull ? "+100 NA MOSCA! +1 bala" : `+${pts}`, bull ? "#ffd400" : "#fff");
            sound.ding(bull);
            setStatus(bull ? `🎯 Na mosca! +100 pontos e a bala volta.` : `🎯 Acertou! +${pts} pontos${streak >= 3 ? ` — ${streak} seguidos!` : "."}`, "bom");
            ui.score[0].classList.remove("pulo"); void ui.score[0].offsetWidth; ui.score[0].classList.add("pulo");
            target = null;
            phase = "wait";
            wait = { t: 1.0, then: () => { if (shots <= 0) gameOver(); else { nextTarget(); phase = "aim"; renderHud(); updateButtons(); } } };
        } else {
            streak = 0;
            const x = clamp(b.x, 0, W);
            if (hit.kind !== "out") { explode(x, Math.min(b.y, H), false, ["#c08a5b", "#8d5a3b"]); sound.thud(); }
            const dx = b.x - target.x, m = Math.max(1, Math.round(Math.abs(dx) / 4));
            const where = hit.kind === "wall" ? "Bateu no muro — mire mais alto."
                : hit.kind === "out" ? (b.x > W ? "Passou longe, saiu da tela. Menos força!" : "A bala saiu do campo.")
                : target.floating && Math.abs(dx) < target.r * 2 ? (b.y > target.y ? "Passou por baixo do alvo." : "Passou por cima do alvo.")
                : dx < 0 ? `Caiu ${m} m antes do alvo.` : `Caiu ${m} m depois do alvo.`;
            setStatus(`${where} ${shots > 0 ? `Restam ${shots} bala${shots > 1 ? "s" : ""}.` : ""}`);
            phase = "wait";
            wait = { t: 0.5, then: () => { if (shots <= 0) gameOver(); else { phase = "aim"; updateButtons(); } } };
        }
        renderHud();
    };

    const gameOver = () => {
        phase = "over";
        aimPtr = null;
        if (!isDuel()) {
            const best = records.alvo[prefs.level] || 0;
            const novo = points > best;
            if (novo) records.alvo[prefs.level] = points;
            window.DinoRanking?.score("canhao", `Tiro ao alvo · ${LEVELS[prefs.level].title}`, points);
            storage.set(REC_KEY, records);
            (novo && points ? sound.win() : sound.lose());
            showOverlay(novo && points ? "🏆" : "🎯", novo && points ? "Novo recorde!" : "Fim das balas",
                `<b>${points}</b> pontos<br>${targetsHit} alvo${targetsHit === 1 ? "" : "s"} · ${bulls} na mosca · recorde ${Math.max(best, points)}`, "Jogar de novo");
            setStatus(`Fim das balas: ${points} pontos. Toque em Jogar para tentar de novo.`, novo && points ? "bom" : "");
        } else {
            const winner = score[0] >= WIN_HITS ? 0 : 1;
            if (prefs.mode === "cpu") {
                const r = records.duelo[prefs.level] || { win: 0, lose: 0 };
                if (winner === 0) r.win++; else r.lose++;
                records.duelo[prefs.level] = r;
                window.DinoRanking?.result("canhao", `Duelo · ${LEVELS[prefs.level].title}`, winner === 0 ? "v" : "d");
                storage.set(REC_KEY, records);
            }
            const youWin = prefs.mode === "2" || winner === 0;
            (youWin ? sound.win() : sound.lose());
            const title = prefs.mode === "2" ? `${cannons[winner].name} venceu!` : winner === 0 ? "Você venceu!" : "O computador venceu";
            showOverlay(youWin ? "🏆" : "💥", title, `<b>${score[0]} × ${score[1]}</b>`, "Jogar de novo");
            setStatus(`${title} ${score[0]} × ${score[1]}. Toque em Jogar para a revanche.`, youWin ? "bom" : "ruim");
        }
        renderRecords();
        updateButtons();
    };

    // ---------- Pausa, som, telas ----------
    const togglePause = () => {
        if (phase === "pause") {
            phase = resumePhase || "aim";
            resumePhase = null;
            hideOverlay();
            setStatus("Valendo!");
        } else if (["aim", "cpu", "fly", "wait"].includes(phase)) {
            resumePhase = phase;
            phase = "pause";
            aimPtr = null;
            showOverlay("⏸", "Pausado", "Toque em Continuar (ou P) para seguir.", "Continuar");
            setStatus("Pausado.");
        }
        updateButtons();
    };
    const toggleSound = () => {
        sound.on = !sound.on;
        storage.set(SOUND_KEY, sound.on);
        ui.sound.textContent = sound.on ? "🔊" : "🔇";
        if (sound.on) sound.click();
    };
    const showOverlay = (icon, title, html, button = "Jogar") => {
        ui.ovIcon.textContent = icon;
        ui.ovTitle.textContent = title;
        ui.ovText.innerHTML = html;
        ui.ovPlay.textContent = button;
        ui.overlay.hidden = false;
    };
    const hideOverlay = () => { ui.overlay.hidden = true; };
    const setStatus = (text, cls = "") => {
        ui.status.textContent = text;
        ui.status.className = `status${cls ? ` ${cls}` : ""}`;
    };
    const windText = () => {
        if (!wind) return "Sem vento.";
        const f = Math.abs(wind);
        return `Vento ${f < 10 ? "fraco" : f < 20 ? "médio" : "forte"} para a ${wind < 0 ? "esquerda" : "direita"}.`;
    };
    const updateButtons = () => {
        const playing = !["menu", "over"].includes(phase);
        ui.pause.disabled = !playing;
        ui.pause.textContent = phase === "pause" ? "▶ Continuar" : "⏸ Pausar";
        ui.play.textContent = playing ? "Recomeçar" : "Jogar";
        ui.controls.classList.toggle("off", !(phase === "aim" && human()));
    };

    const renderHud = () => {
        const c = cannons[turn];
        if (c) {
            ui.angleVal.textContent = `${Math.round(c.angle)}°`;
            ui.powerVal.textContent = `${Math.round(c.power)}%`;
        }
        const duel = isDuel();
        ui.players.forEach((el, i) => {
            el.classList.toggle("alvo-mode", !duel);
            el.classList.toggle("vez", duel && turn === i && !["menu", "over"].includes(phase));
        });
        if (!duel) {
            ui.avatar[0].textContent = "1";
            ui.name[0].textContent = "Pontos";
            ui.sub[0].textContent = streak >= 2 ? `${streak} acertos seguidos` : `Recorde ${records.alvo[prefs.level] || 0}`;
            ui.score[0].textContent = points;
            ui.avatar[1].textContent = "💣";
            ui.name[1].textContent = "Balas";
            ui.sub[1].textContent = `Alvo nº ${targetsHit + 1}`;
            ui.score[1].textContent = shots;
        } else {
            const vsCpu = prefs.mode === "cpu";
            ui.avatar[0].textContent = "1";
            ui.name[0].textContent = vsCpu ? "Você" : "Jogador 1";
            ui.sub[0].textContent = `${WIN_HITS} acertos vencem`;
            ui.avatar[1].textContent = vsCpu ? "🤖" : "2";
            ui.name[1].textContent = vsCpu ? "Computador" : "Jogador 2";
            ui.sub[1].textContent = vsCpu ? level().title : `${WIN_HITS} acertos vencem`;
            ui.score[0].textContent = score[0];
            ui.score[1].textContent = score[1];
        }
    };
    const renderRecords = () => {
        const rows = Object.entries(LEVELS).map(([id, lv]) => {
            const cur = id === prefs.level ? " class=\"atual\"" : "";
            if (prefs.mode === "cpu") {
                const r = records.duelo[id] || { win: 0, lose: 0 };
                return `<span${cur}>${lv.title}</span><b>${r.win} × ${r.lose}</b>`;
            }
            return `<span${cur}>${lv.title}</span><b>${records.alvo[id] || 0} pts</b>`;
        });
        const head = prefs.mode === "cpu" ? "<span>Duelo (vitórias × derrotas)</span><b></b>" : prefs.mode === "2" ? "<span>Tiro ao alvo (melhor)</span><b></b>" : "";
        ui.records.innerHTML = head + rows.join("");
    };

    // ---------- Ajuste da mira ----------
    const adjust = (what, delta) => {
        const c = cannons[turn];
        if (!c || !(phase === "aim" && human())) return;
        if (what === "angle") c.angle = clamp(c.angle + delta, 0, 90);
        else c.power = clamp(c.power + delta, POWER_MIN, POWER_MAX);
        renderHud();
    };
    /** Seta para os lados: a ponta do cano vai para o lado da seta (← levanta o canhão da esquerda, como no original). */
    const sideDelta = (left) => (left ? 1 : -1) * (cannons[turn]?.facing || 1);
    const KEY_DIR = {
        ArrowLeft: ["angle", true], KeyA: ["angle", true], ArrowRight: ["angle", false], KeyD: ["angle", false],
        ArrowUp: ["power", 1], KeyW: ["power", 1], ArrowDown: ["power", -1], KeyS: ["power", -1],
    };
    const keyDelta = (code) => {
        const d = KEY_DIR[code];
        if (!d) return null;
        return d[0] === "angle" ? ["angle", sideDelta(d[1])] : ["power", d[1]];
    };

    window.addEventListener("keydown", (e) => {
        if (e.target.closest?.("select, input, textarea")) return;
        const k = e.key;
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(k)) e.preventDefault();
        if (k === "p" || k === "P" || k === "Escape") { togglePause(); return; }
        if (k === "m" || k === "M") { toggleSound(); return; }
        if (k === "Enter" || k === " ") {
            if (e.target.closest?.("button") && k === "Enter") return;
            if (phase === "menu" || phase === "over") { if (!e.repeat) startGame(); }
            else if (phase === "pause") togglePause();
            else if (k === " " && !e.repeat) fire();
            return;
        }
        const d = keyDelta(e.code);
        if (d && !e.repeat) { adjust(d[0], d[1]); keys.set(e.code, performance.now()); }
    });
    window.addEventListener("keyup", (e) => keys.delete(e.code));
    window.addEventListener("blur", () => keys.clear());

    // Botões − + (segurar repete) e Atirar.
    document.querySelectorAll(".aim-btn").forEach((btn) => {
        let timer = 0;
        const stop = () => { clearTimeout(timer); timer = 0; };
        const go = (first) => {
            const step = Number(btn.dataset.step);
            adjust(btn.dataset.adj, btn.dataset.adj === "angle" ? step : step);
            timer = setTimeout(() => go(false), first ? 380 : 55);
        };
        btn.addEventListener("pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); sound.ensure(); stop(); go(true); });
        ["pointerup", "pointerleave", "pointercancel"].forEach((t) => btn.addEventListener(t, stop));
        btn.addEventListener("keydown", (e) => { if (e.key === "Enter") adjust(btn.dataset.adj, Number(btn.dataset.step)); });
    });
    ui.fire.addEventListener("click", () => fire());

    // Mira com o mouse ou o dedo: aperta, arrasta (direção = ângulo, distância = força), solta e atira.
    const toWorld = (cx, cy) => {
        const r = ui.canvas.getBoundingClientRect();
        return { x: ((cx - r.left) / r.width) * W, y: ((cy - r.top) / r.height) * H };
    };
    const aimAt = (e) => {
        const c = cannons[turn], p = pivot(c), w = toWorld(e.clientX, e.clientY);
        const dx = (w.x - p.x) * c.facing, dy = p.y - w.y, dist = Math.hypot(dx, dy);
        aimPtr.x = w.x; aimPtr.y = w.y;
        aimPtr.cancel = dist < 34;
        if (aimPtr.cancel) return;
        c.angle = clamp((Math.atan2(dy, dx) * 180) / Math.PI, 0, 90);
        c.power = clamp(POWER_MIN + ((dist - 60) * (POWER_MAX - POWER_MIN)) / 230, POWER_MIN, POWER_MAX);
        renderHud();
    };
    ui.canvas.addEventListener("pointerdown", (e) => {
        if (e.button > 0 || !(phase === "aim" && human())) return;
        e.preventDefault();
        sound.ensure();
        aimPtr = { id: e.pointerId, x: 0, y: 0, cancel: false };
        try { ui.canvas.setPointerCapture(e.pointerId); } catch { /* sem captura */ }
        aimAt(e);
    });
    ui.canvas.addEventListener("pointermove", (e) => { if (aimPtr && e.pointerId === aimPtr.id) aimAt(e); });
    const endAim = (e, shoot) => {
        if (!aimPtr || e.pointerId !== aimPtr.id) return;
        const cancel = aimPtr.cancel;
        aimPtr = null;
        if (!shoot) return;
        if (cancel) setStatus("Tiro cancelado. Arraste para longe do canhão e solte para atirar.");
        else fire();
    };
    ui.canvas.addEventListener("pointerup", (e) => endAim(e, true));
    ui.canvas.addEventListener("pointercancel", (e) => endAim(e, false));

    // ---------- Laço ----------
    let last = performance.now();
    const loop = (now) => {
        const real = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (phase !== "pause") update(real);
        draw();
        requestAnimationFrame(loop);
    };
    const update = (real) => {
        const dt = real * pace();
        // Setas seguradas: depois de um instante, o ângulo e a força andam sozinhos.
        if (phase === "aim" && human() && keys.size) {
            const t = performance.now();
            keys.forEach((t0, code) => {
                if (t - t0 < 260) return;
                const d = keyDelta(code);
                if (d) adjust(d[0], d[1] * (d[0] === "angle" ? 30 : 36) * real);
            });
        }
        if (phase === "cpu" && cpu) {
            cpu.t += real;
            const c = cannons[turn];
            if (cpu.t > 0.6) {
                const k = Math.min(1, (cpu.t - 0.6) / 0.9), e = k * k * (3 - 2 * k);
                c.angle = cpu.from.a + (cpu.plan.a - cpu.from.a) * e;
                c.power = cpu.from.p + (cpu.plan.p - cpu.from.p) * e;
                renderHud();
                if (cpu.t > 1.8) { cpu = null; fire(true); }
            }
        }
        if (target?.amp) { target.t += dt * target.speed; target.y = target.baseY + Math.sin(target.t) * target.amp; }
        if (phase === "fly" && bullet) {
            let left = dt;
            while (left > 0 && bullet) {
                const h = Math.min(STEP, left);
                left -= h;
                step(bullet, h);
                bullet.path.push({ x: bullet.x, y: bullet.y });
                const hit = hitTest(bullet);
                if (hit) { resolve(hit); break; }
            }
            if (bullet) {
                bullet.trail.push({ x: bullet.x, y: bullet.y });
                if (bullet.trail.length > 18) bullet.trail.shift();
            }
        }
        if (phase === "wait" && wait) {
            wait.t -= real;
            if (wait.t <= 0) { const then = wait.then; wait = null; then(); }
        }
        cannons.forEach((c) => { if (c.recoil > 0) c.recoil = Math.max(0, c.recoil - real * 3); });
        particles = particles.filter((p) => {
            p.life += real;
            if (p.kind === "spark") { p.vy += 220 * real; p.x += p.vx * real; p.y += p.vy * real; }
            else if (p.kind === "smoke") { p.vx += wind * 0.6 * real; p.vx *= 1 - real * 1.5; p.vy *= 1 - real * 1.5; p.x += p.vx * real; p.y += p.vy * real; }
            return p.life < p.max;
        });
        popups = popups.filter((p) => { p.life += real; p.y -= 26 * real; return p.life < 1.4; });
        clouds.forEach((c) => {
            c.x += (5 + wind * 0.8) * real * c.s;
            if (c.x > W + 90) c.x = -90;
            if (c.x < -90) c.x = W + 90;
        });
        if (shake > 0) shake = Math.max(0, shake - real);
        if (flash > 0) flash = Math.max(0, flash - real * 3);
    };

    // ---------- Desenho ----------
    const fit = () => {
        const cssW = ui.canvas.clientWidth || 640;
        const cssH = (cssW * H) / W;
        dpr = Math.min(2, window.devicePixelRatio || 1);
        ui.canvas.width = Math.round(cssW * dpr);
        ui.canvas.height = Math.round(cssH * dpr);
        ui.canvas.style.height = `${cssH}px`;
        scale = ui.canvas.width / W;
        draw();
    };

    const roundRect = (x, y, w, h, r) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    };

    const drawSky = () => {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "#4b8fd6");
        g.addColorStop(0.6, "#9cc9ee");
        g.addColorStop(1, "#d9eefb");
        ctx.fillStyle = g;
        ctx.fillRect(-20, -20, W + 40, H + 40);
        // Sol
        const s = ctx.createRadialGradient(690, 70, 6, 690, 70, 60);
        s.addColorStop(0, "#fff8d0");
        s.addColorStop(0.35, "#ffe58a");
        s.addColorStop(1, "#ffe58a00");
        ctx.fillStyle = s;
        ctx.beginPath(); ctx.arc(690, 70, 60, 0, Math.PI * 2); ctx.fill();
        // Montanhas ao longe
        ctx.fillStyle = "#7fa9c9";
        ctx.beginPath();
        ctx.moveTo(-10, H);
        hills.forEach((p) => ctx.lineTo(p.x, p.y));
        ctx.lineTo(W + 10, H);
        ctx.fill();
        // Nuvens
        ctx.fillStyle = "#ffffffd9";
        clouds.forEach((c) => {
            ctx.beginPath();
            ctx.ellipse(c.x, c.y, 34 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
            ctx.ellipse(c.x - 20 * c.s, c.y + 4 * c.s, 20 * c.s, 10 * c.s, 0, 0, Math.PI * 2);
            ctx.ellipse(c.x + 22 * c.s, c.y + 3 * c.s, 22 * c.s, 10 * c.s, 0, 0, Math.PI * 2);
            ctx.ellipse(c.x + 4 * c.s, c.y - 9 * c.s, 18 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
            ctx.fill();
        });
    };

    const drawGround = () => {
        ctx.beginPath();
        ctx.moveTo(-10, H + 20);
        for (let i = 0; i < ground.length; i++) ctx.lineTo(i * 2, ground[i]);
        ctx.lineTo(W + 10, ground[ground.length - 1]);
        ctx.lineTo(W + 10, H + 20);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, 150, 0, H);
        g.addColorStop(0, "#9b6a43");
        g.addColorStop(1, "#5c3a22");
        ctx.fillStyle = g;
        ctx.fill();
        ctx.beginPath();
        for (let i = 0; i < ground.length; i++) (i ? ctx.lineTo(i * 2, ground[i] + 2) : ctx.moveTo(0, ground[i] + 2));
        ctx.strokeStyle = "#4caf50";
        ctx.lineWidth = 6;
        ctx.lineJoin = "round";
        ctx.stroke();
        ctx.strokeStyle = "#8bd96b";
        ctx.lineWidth = 2;
        ctx.stroke();
    };

    const drawWalls = () => {
        walls.forEach((w) => {
            ctx.fillStyle = "#8d4f32";
            ctx.fillRect(w.x, w.y, w.w, w.h);
            ctx.strokeStyle = "#5a2f1c";
            ctx.lineWidth = 1;
            for (let y = w.y + 10, row = 0; y < w.y + w.h; y += 10, row++) {
                ctx.beginPath(); ctx.moveTo(w.x, y); ctx.lineTo(w.x + w.w, y); ctx.stroke();
                const x = w.x + (row % 2 ? 6 : 12);
                ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x, y); ctx.stroke();
            }
            ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
        });
    };

    const drawTarget = () => {
        if (!target) return;
        const { x, y, r } = target;
        if (target.floating) {
            // Preso num balão
            const by = y - r - 34;
            ctx.strokeStyle = "#ffffffaa";
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x + 5, y - r - 16, x, by + 12); ctx.stroke();
            ctx.fillStyle = "#e53935";
            ctx.beginPath(); ctx.ellipse(x, by, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#ffffff66";
            ctx.beginPath(); ctx.ellipse(x - 4, by - 5, 3, 4, -0.5, 0, Math.PI * 2); ctx.fill();
        } else {
            // Em pé num suporte
            ctx.strokeStyle = "#6b4226";
            ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(x, y + r - 2); ctx.lineTo(x, GROUND_Y); ctx.stroke();
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(x - 10, GROUND_Y); ctx.lineTo(x, GROUND_Y - 12); ctx.lineTo(x + 10, GROUND_Y); ctx.stroke();
        }
        const ring = (rr, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill(); };
        ring(r + 1.5, "#1d2b12");
        ring(r, "#ffd400");
        ring(r * 0.7, "#2ecc40");
        ring(r * 0.38, "#e53935");
        ring(Math.max(1.5, r * 0.1), "#fff");
    };

    const drawCannon = (c, i) => {
        const p = pivot(c), a = (c.angle * Math.PI) / 180, rec = c.recoil * c.recoil * 7;
        // Carreta
        ctx.fillStyle = c.color;
        ctx.strokeStyle = "#00000055";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(c.x - 17, c.y - 2);
        ctx.lineTo(c.x + 17, c.y - 2);
        ctx.lineTo(c.x + 7, p.y - 2);
        ctx.lineTo(c.x - 7, p.y - 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Cano (cinza, como canhao.png)
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(c.facing, 1);
        ctx.rotate(-a);
        ctx.translate(-rec, 0);
        const g = ctx.createLinearGradient(0, -7, 0, 7);
        g.addColorStop(0, "#c9ced6");
        g.addColorStop(0.45, "#8a929e");
        g.addColorStop(1, "#4b525c");
        ctx.fillStyle = g;
        roundRect(-12, -7, BARREL + 12, 14, 6);
        ctx.fill();
        ctx.fillStyle = "#3d434c";
        roundRect(BARREL - 6, -8.5, 7, 17, 2.5);
        ctx.fill();
        ctx.fillStyle = "#5b6472";
        ctx.beginPath(); ctx.arc(-12, 0, 6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        // Roda
        const wx = c.x - 3 * c.facing, wy = c.y - 9;
        ctx.fillStyle = "#6b3f22";
        ctx.strokeStyle = "#2b1a0e";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(wx, wy, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.lineWidth = 1.5;
        for (let k = 0; k < 4; k++) {
            const s = (k * Math.PI) / 4 + c.angle * 0.02;
            ctx.beginPath(); ctx.moveTo(wx - Math.cos(s) * 8, wy - Math.sin(s) * 8); ctx.lineTo(wx + Math.cos(s) * 8, wy + Math.sin(s) * 8); ctx.stroke();
        }
        ctx.fillStyle = "#d9a066";
        ctx.beginPath(); ctx.arc(wx, wy, 2.5, 0, Math.PI * 2); ctx.fill();
        // De quem é a vez
        const active = turn === i && (phase === "aim" || phase === "cpu");
        if (active && isDuel()) {
            const bob = Math.sin(performance.now() / 180) * 3;
            ctx.fillStyle = c.color;
            ctx.beginPath(); ctx.moveTo(c.x - 7, c.y - 70 + bob); ctx.lineTo(c.x + 7, c.y - 70 + bob); ctx.lineTo(c.x, c.y - 60 + bob); ctx.closePath(); ctx.fill();
        }
        if (active || (aimPtr && turn === i)) {
            const label = `${Math.round(c.angle)}° · ${Math.round(c.power)}%`;
            ctx.font = "700 13px Segoe UI, system-ui, sans-serif";
            const tw = ctx.measureText(label).width + 12;
            const lx = clamp(c.x - tw / 2, 4, W - tw - 4), ly = c.y - 56;
            ctx.fillStyle = "#0c111bcc";
            roundRect(lx, ly - 12, tw, 18, 6);
            ctx.fill();
            ctx.fillStyle = "#fff";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(label, lx + 6, ly - 3);
        }
    };

    /** Trajetória pontilhada (o drawTrajectory() do original). */
    const drawAim = () => {
        if (!(phase === "aim" && human()) || prefs.aim === "sem") return;
        const c = cannons[turn];
        const { pts } = simulate(c, prefs.aim === "completa" ? 30 : 1.15);
        ctx.fillStyle = "#ffffff";
        for (let i = 3; i < pts.length; i += 4) {
            const fade = prefs.aim === "completa" ? 0.85 : Math.max(0.1, 1 - i / pts.length);
            ctx.globalAlpha = fade;
            ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, 2.4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (aimPtr && !aimPtr.cancel) {
            const p = pivot(c);
            ctx.strokeStyle = "#ffffff88";
            ctx.setLineDash([4, 5]);
            ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(aimPtr.x, aimPtr.y); ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath(); ctx.arc(aimPtr.x, aimPtr.y, 7, 0, Math.PI * 2); ctx.stroke();
        }
    };

    const drawGhosts = () => {
        ghosts.forEach((path, g) => {
            ctx.strokeStyle = g ? "#ffffff22" : "#ffffff55";
            ctx.lineWidth = 1.5;
            ctx.setLineDash([2, 6]);
            ctx.beginPath();
            path.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
            ctx.stroke();
        });
        ctx.setLineDash([]);
    };

    const drawBullet = () => {
        if (!bullet) return;
        bullet.trail.forEach((p, i) => {
            ctx.globalAlpha = (i / bullet.trail.length) * 0.5;
            ctx.fillStyle = "#ffb347";
            ctx.beginPath(); ctx.arc(p.x, p.y, BULLET_R * (0.35 + (0.5 * i) / bullet.trail.length), 0, Math.PI * 2); ctx.fill();
        });
        ctx.globalAlpha = 1;
        // Como projetil.png: verde por fora, laranja por dentro.
        ctx.fillStyle = "#2ecc40";
        ctx.beginPath(); ctx.arc(bullet.x, bullet.y, BULLET_R, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ff8c1a";
        ctx.beginPath(); ctx.arc(bullet.x, bullet.y, BULLET_R * 0.62, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffffffaa";
        ctx.beginPath(); ctx.arc(bullet.x - 2.5, bullet.y - 2.5, 2, 0, Math.PI * 2); ctx.fill();
        // Acima da tela: uma seta mostra onde ela está.
        if (bullet.y < -BULLET_R) {
            ctx.fillStyle = "#ff8c1a";
            ctx.beginPath(); ctx.moveTo(bullet.x, 4); ctx.lineTo(bullet.x - 7, 16); ctx.lineTo(bullet.x + 7, 16); ctx.closePath(); ctx.fill();
            ctx.fillStyle = "#0c111b";
            ctx.font = "700 11px Segoe UI, system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillText(`${Math.round(-bullet.y / 4)} m`, clamp(bullet.x, 20, W - 20), 19);
        }
    };

    const drawParticles = () => {
        particles.forEach((p) => {
            const k = p.life / p.max;
            if (p.kind === "smoke") {
                ctx.globalAlpha = (1 - k) * 0.45;
                ctx.fillStyle = "#e6e6e6";
                ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.6 + k), 0, Math.PI * 2); ctx.fill();
            } else if (p.kind === "ring") {
                ctx.globalAlpha = 1 - k;
                ctx.strokeStyle = "#fff3c4";
                ctx.lineWidth = 3;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.size * k, 0, Math.PI * 2); ctx.stroke();
            } else {
                ctx.globalAlpha = 1 - k;
                ctx.fillStyle = p.color;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
            }
        });
        ctx.globalAlpha = 1;
    };

    const drawPopups = () => {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "800 18px Segoe UI, system-ui, sans-serif";
        popups.forEach((p) => {
            ctx.globalAlpha = Math.min(1, (1.4 - p.life) * 2);
            ctx.lineWidth = 4;
            ctx.strokeStyle = "#0c111b";
            const x = clamp(p.x, 90, W - 90);
            ctx.strokeText(p.text, x, p.y);
            ctx.fillStyle = p.color;
            ctx.fillText(p.text, x, p.y);
        });
        ctx.globalAlpha = 1;
    };

    const drawWind = () => {
        const cx = W / 2, y = 22;
        ctx.fillStyle = "#0c111b99";
        roundRect(cx - 78, y - 14, 156, 28, 10);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "700 12px Segoe UI, system-ui, sans-serif";
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillText("Vento", cx - 70, y);
        if (!wind) {
            ctx.fillStyle = "#cfd8e6";
            ctx.fillText("sem vento", cx - 20, y);
            return;
        }
        const len = 12 + (Math.abs(wind) / 30) * 52, dir = Math.sign(wind), x0 = cx + 22 - (dir * len) / 2, x1 = cx + 22 + (dir * len) / 2;
        ctx.strokeStyle = Math.abs(wind) >= 20 ? "#ff8c42" : "#8bd96b";
        ctx.fillStyle = ctx.strokeStyle;
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1 - dir * 6, y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x1 - dir * 10, y - 7); ctx.lineTo(x1 - dir * 10, y + 7); ctx.closePath(); ctx.fill();
        ctx.lineCap = "butt";
    };

    const draw = () => {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, ui.canvas.width, ui.canvas.height);
        const sx = shake ? rand(-1, 1) * shake * 10 : 0, sy = shake ? rand(-1, 1) * shake * 8 : 0;
        ctx.setTransform(scale, 0, 0, scale, sx * scale, sy * scale);
        drawSky();
        drawGhosts();
        drawWalls();
        drawGround();
        drawTarget();
        drawAim();
        cannons.forEach(drawCannon);
        drawBullet();
        drawParticles();
        drawPopups();
        if (cannons.length) drawWind();
        if (flash > 0) {
            ctx.fillStyle = `rgba(255, 240, 200, ${flash * 0.25})`;
            ctx.fillRect(0, 0, W, H);
        }
    };

    // ---------- Opções ----------
    const bind = (el, key, after) => {
        el.value = prefs[key];
        if (el.value !== prefs[key]) prefs[key] = el.value;
        el.addEventListener("change", () => { prefs[key] = el.value; storage.set(PREFS_KEY, prefs); after?.(); });
    };
    const optionChanged = () => {
        renderRecords();
        if (!["menu", "over"].includes(phase)) {
            showOverlay("💥", "Canhão", "Opção alterada. Toque em Jogar para começar.");
            setStatus("Opção alterada. Toque em Jogar para começar.");
        }
        phase = "menu";
        bullet = null; wait = null; cpu = null; aimPtr = null;
        preview();
        renderHud();
        updateButtons();
    };
    /** Campo de exemplo atrás da tela inicial (o modo escolhido). */
    const preview = () => {
        score = [0, 0]; points = 0; shots = SHOTS; targetsHit = 0; streak = 0; ghosts = []; particles = []; popups = [];
        if (isDuel()) {
            hillGround();
            walls = []; target = null;
            cannons = [makeCannon(60, 1, 0, "Jogador 1", true), makeCannon(W - 60, -1, 1, "Jogador 2", prefs.mode === "2")];
            wind = 0;
        } else {
            flatGround();
            walls = [];
            cannons = [makeCannon(36, 1, 0, "Você", true)];
            const r = level().target;
            target = { x: 700, y: GROUND_Y - r - 22, baseY: GROUND_Y - r - 22, r, amp: 0, speed: 1, t: 0, floating: false }; // como no original: x = 700
            wind = 0;
        }
        turn = 0;
    };
    bind(ui.mode, "mode", optionChanged);
    bind(ui.level, "level", optionChanged);
    bind(ui.wind, "wind", optionChanged);
    bind(ui.aim, "aim");
    bind(ui.pace, "pace");

    ui.ovPlay.addEventListener("click", () => (phase === "pause" ? togglePause() : startGame()));
    ui.play.addEventListener("click", startGame);
    ui.pause.addEventListener("click", togglePause);
    ui.sound.addEventListener("click", toggleSound);
    ui.sound.textContent = sound.on ? "🔊" : "🔇";
    window.addEventListener("resize", fit);
    document.addEventListener("visibilitychange", () => { if (document.hidden && ["aim", "cpu", "fly", "wait"].includes(phase)) togglePause(); });

    // Leitura do estado (só leitura; usada nos testes automáticos).
    window.__canhao = () => ({ phase, turn, wind, shots, points, targetsHit, score: [...score], target: target && { ...target }, cannons: cannons.map((c) => ({ x: c.x, y: c.y, angle: c.angle, power: c.power })), bullet: bullet && { x: bullet.x, y: bullet.y } });

    preview();
    renderHud();
    renderRecords();
    updateButtons();
    fit();
    requestAnimationFrame(loop);
})();
