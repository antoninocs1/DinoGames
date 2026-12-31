/* =====================================================================
   Desafio dos Triângulos — tela e jogo (a malha fica em engine.js)
   ---------------------------------------------------------------------
   Do original: malha de triângulos, peças de vidro que grudam no lugar,
   girar, dica, escala de progresso, confetes. Correções: a fase 1 não
   tinha solução (15 triângulos para 14 casas) e a peça amarela tinha um
   triângulo solto. Novidades: 18 figuras cortadas em peças pelo próprio
   jogo (sempre com solução), figura sorteada e desafio do dia, 3 níveis,
   dica que olha as peças já colocadas, desfazer, teclado e estrelas.
   ===================================================================== */
(() => {
    "use strict";
    const E = window.TriEngine;
    const $ = (id) => document.getElementById(id);
    const COLORS = ["#e5302f", "#f5a50c", "#1f9e3c", "#2459e6", "#9a3fd6", "#12a8b8", "#ee4f9b", "#f2701d", "#8cc21c", "#5b6cf0", "#a8683a", "#6f7f95"];
    const STEPS = [["🥚", "Ovo"], ["🐣", "Filhote"], ["🦕", "Dino"], ["", "Gênio"]];
    const PAR = 25; // segundos por peça para as 3 estrelas
    const SNAP = 0.62; // distância (em lados de triângulo) em que a peça gruda

    const storage = {
        get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* indisponível */ } },
    };
    const PREFS_KEY = "dinogames-triangulos-prefs", REC_KEY = "dinogames-triangulos-records", SOUND_KEY = "dinogames-triangulos-sound";
    const prefs = Object.assign({ mode: "figuras", level: "facil", grid: "linhas", table: "clara", figure: 0 }, storage.get(PREFS_KEY) || {});
    if (!E.FIGURES[prefs.figure]) prefs.figure = 0;
    const records = Object.assign({}, storage.get(REC_KEY) || {}); // { "facil-0": { stars, time } }

    const ui = {
        canvas: $("board"), area: $("area"), overlay: $("overlay"), ovIcon: $("ov-icon"), ovTitle: $("ov-title"), ovStars: $("ov-stars"), ovText: $("ov-text"), ovNext: $("ov-next"), ovAgain: $("ov-again"),
        status: $("status"), turn: $("btn-turn"), hint: $("btn-hint"), undo: $("btn-undo"), restart: $("btn-restart"), next: $("btn-next"), sound: $("btn-sound"),
        fig: $("hud-fig"), figLabel: $("hud-fig-label"), pieces: $("hud-pieces"), time: $("hud-time"), hints: $("hud-hints"),
        scale: $("scale"), fill: $("scale-fill"), mark: $("scale-mark"), marks: [...document.querySelectorAll(".marks span")],
        figures: $("figures"), figCard: $("figures-card"), figTitle: $("fig-title"),
        mode: $("opt-mode"), level: $("opt-level"), grid: $("opt-grid"), table: $("opt-table"),
    };
    const ctx = ui.canvas.getContext("2d");
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    // ---------- Som ----------
    const sound = {
        ctx: null, on: storage.get(SOUND_KEY) !== false,
        tone(freq, dur, { type = "sine", gain = 0.1, delay = 0, slide = 0 } = {}) {
            if (!this.on) return;
            if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; this.ctx = new AC(); }
            const c = this.ctx;
            if (c.state === "suspended") c.resume();
            const t = c.currentTime + 0.01 + delay, o = c.createOscillator(), g = c.createGain();
            o.type = type; o.frequency.setValueAtTime(freq, t);
            if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g).connect(c.destination);
            o.start(t); o.stop(t + dur + 0.02);
        },
        pick() { this.tone(520, 0.06, { type: "triangle", gain: 0.06, slide: 1.3 }); },
        turn() { this.tone(640, 0.07, { gain: 0.06, slide: 1.35 }); },
        snap(n) { const f = 523 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(n, 10)] / 12); this.tone(f * 2, 0.05, { type: "triangle", gain: 0.1 }); this.tone(f, 0.22, { gain: 0.1, delay: 0.02 }); },
        back() { this.tone(240, 0.12, { type: "triangle", gain: 0.08, slide: 0.7 }); },
        hint() { [784, 1175].forEach((f, i) => this.tone(f, 0.16, { gain: 0.06, delay: i * 0.08 })); },
        win() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.26, { type: "triangle", gain: 0.09, delay: i * 0.09 })); },
    };

    // ---------- Estado ----------
    const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
    let W = 900, H = 560, vertical = false, scale = 1, dirty = true;
    let puzzle = null, figure = 0, seed = 0;
    let board = { x: 0, y: 0, side: 50, cells: new Set() }, tray = { x: 0, y: 0, w: 0, h: 0 };
    let pieces = [];         // { base, rot, at, color, x, y, s, spin, slot }; at = { q, r } quando está na figura
    let held = null;         // { p, dx, dy, lift, key }: peça na mão
    let press = null;        // toque que ainda não virou arrasto
    let selected = null, hint = null, history = [], hints = 0, seconds = 0, started = false, won = false, wonT = 0, winTimer = 0;
    let confetti = [], clock = 0, hand = !storage.get(REC_KEY) && !calm; // mãozinha só na 1ª vez

    // ---------- Geometria das peças ----------
    const memo = new Map();
    /** Peça virada: casas encostadas na origem, centro de giro e raio (em lados de triângulo). */
    const formOf = (p, rot = p.rot) => {
        const k = p.id * 6 + rot;
        if (!memo.has(k)) {
            const cells = E.rotate(p.base, rot), tris = cells.map((c) => E.corners(c).map(E.xy));
            const mids = tris.map((t) => ({ x: (t[0].x + t[1].x + t[2].x) / 3, y: (t[0].y + t[1].y + t[2].y) / 3 }));
            const cx = mids.reduce((s, m) => s + m.x, 0) / mids.length, cy = mids.reduce((s, m) => s + m.y, 0) / mids.length;
            const rel = (v) => ({ x: v.x - cx, y: v.y - cy });
            memo.set(k, { cells, cx, cy, tris: tris.map((t) => t.map(rel)), mids: mids.map(rel), radius: Math.max(...tris.flat().map((v) => Math.hypot(v.x - cx, v.y - cy))) });
        }
        return memo.get(k);
    };
    const cellsAt = (p, at = p.at, rot = p.rot) => E.move(formOf(p, rot).cells, at.q, at.r);
    const centerAt = (p, at, rot = p.rot) => { const f = formOf(p, rot), o = E.xy([at.q, at.r]); return { x: board.x + (o.x + f.cx) * board.side, y: board.y + (o.y + f.cy) * board.side }; };
    const taken = (skip) => new Set(pieces.filter((p) => p.at && p !== skip).flatMap((p) => cellsAt(p).map(E.key)));
    const covered = () => pieces.reduce((n, p) => n + (p.at ? p.base.length : 0), 0);

    /** Lugar da figura onde a peça grudaria agora, ou null. */
    const snapOf = (p) => {
        const f = formOf(p), x = (p.x - board.x) / board.side - f.cx, y = (p.y - board.y) / board.side - f.cy;
        const r0 = Math.round(y / E.H), busy = taken(p);
        let best = null, low = SNAP;
        for (let r = r0 - 1; r <= r0 + 1; r++) for (let q = Math.floor(x - r / 2) - 1; q <= x - r / 2 + 2; q++) {
            const o = E.xy([q, r]), d = Math.hypot(o.x - x, o.y - y);
            if (d >= low) continue;
            if (E.move(f.cells, q, r).map(E.key).every((k) => board.cells.has(k) && !busy.has(k))) { low = d; best = { q, r }; }
        }
        return best;
    };

    // ---------- Arrumação da mesa ----------
    const arrange = () => {
        if (!puzzle) return;
        const area = vertical ? { x: 14, y: 14, w: W - 28, h: 424 } : { x: 18, y: 18, w: W * 0.585, h: H - 36 };
        tray = vertical ? { x: 10, y: 450, w: W - 20, h: H - 460 } : { x: W * 0.625, y: 14, w: W * 0.375 - 14, h: H - 28 };
        const vs = puzzle.cells.flatMap((c) => E.corners(c).map(E.xy)), xs = vs.map((v) => v.x), ys = vs.map((v) => v.y);
        const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
        const side = Math.min(74, area.w / w, area.h / h);
        board = { side, x: area.x + (area.w - w * side) / 2 - x0 * side, y: area.y + (area.h - h * side) / 2 - y0 * side, cells: new Set(puzzle.cells.map(E.key)) };
        // vagas da bandeja: a divisão que deixa as peças maiores
        const n = pieces.length, big = Math.max(...pieces.map((p) => formOf(p).radius));
        let best = null;
        for (let cols = 1; cols <= n; cols++) {
            const rows = Math.ceil(n / cols), s = Math.min(tray.w / cols, tray.h / rows) / (2 * big + 0.12);
            if (!best || s > best.s) best = { cols, rows, s };
        }
        const small = Math.min(1, best.s / side);
        pieces.forEach((p, i) => {
            const row = Math.floor(i / best.cols), inRow = Math.min(best.cols, n - row * best.cols), cw = tray.w / inRow;
            p.slot = { x: tray.x + cw * ((i % best.cols) + 0.5), y: tray.y + (tray.h / best.rows) * (row + 0.5), s: small };
        });
        dirty = true;
    };
    /** Para onde a peça vai quando ninguém a segura. */
    const goalOf = (p) => (p.at ? { ...centerAt(p, p.at), s: 1 } : p.slot);

    // ---------- Partida ----------
    const status = (text, cls = "") => { ui.status.textContent = text; ui.status.className = `status ${cls}`.trim(); };
    const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
    const load = (again = false) => {
        clearTimeout(winTimer);
        if (!again) {
            if (prefs.mode === "figuras") { figure = prefs.figure; seed = 0; } else if (prefs.mode === "dia") { seed = today(); figure = Math.floor(E.rng(seed)() * E.FIGURES.length); } else {
                const old = figure;
                do figure = Math.floor(Math.random() * E.FIGURES.length); while (figure === old);
                seed = 1 + Math.floor(Math.random() * 1e6);
            }
        }
        puzzle = E.build(figure, prefs.level, seed);
        memo.clear();
        pieces = puzzle.pieces.map((p, i) => ({ id: i, base: p.cells, rot: 0, at: null, color: COLORS[(i + figure) % COLORS.length], x: 0, y: 0, s: 0.2, spin: 0, slot: null }));
        held = press = selected = hint = null; history = []; confetti = [];
        hints = 0; seconds = 0; started = false; won = false; wonT = 0;
        ui.overlay.hidden = true;
        arrange();
        pieces.forEach((p) => { p.x = p.slot.x; p.y = p.slot.y; p.s = calm ? p.slot.s : p.slot.s * 0.2; });
        const f = E.FIGURES[figure];
        status(puzzle.turn ? `Monte: ${f.name}. Arraste as peças e toque nelas para girar.` : `Monte: ${f.name}. Arraste as peças para dentro da figura.`);
        ui.turn.disabled = !puzzle.turn;
        renderFigures();
        render();
    };
    const next = () => {
        if (prefs.mode === "figuras") { prefs.figure = (figure + 1) % E.FIGURES.length; storage.set(PREFS_KEY, prefs); } else if (prefs.mode === "dia") {
            prefs.mode = ui.mode.value = "surpresa"; // o do dia é um só
            storage.set(PREFS_KEY, prefs);
        }
        load();
    };
    const clockText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    const render = () => {
        const placed = pieces.filter((p) => p.at).length, part = covered() / puzzle.cells.length, step = won ? 3 : Math.min(2, Math.floor(part * 3 + 0.001));
        ui.figLabel.textContent = prefs.mode === "figuras" ? "Figura" : prefs.mode === "dia" ? "Do dia" : "Surpresa";
        ui.fig.textContent = prefs.mode === "figuras" ? `${figure + 1}/${E.FIGURES.length}` : E.FIGURES[figure].icon;
        ui.pieces.textContent = `${placed}/${pieces.length}`;
        ui.time.textContent = clockText(seconds);
        ui.hints.textContent = String(hints);
        ui.fill.style.width = ui.mark.style.left = `${part * 100}%`;
        ui.mark.textContent = STEPS[step][0];
        ui.scale.classList.toggle("fim", won);
        ui.marks.forEach((m, i) => m.classList.toggle("sim", i <= step));
        ui.scale.setAttribute("aria-label", `Progresso: ${STEPS[step][1]}, ${Math.round(part * 100)}%`);
        ui.undo.disabled = !history.length || won;
        ui.hint.disabled = won;
        dirty = true;
    };
    const starsHtml = (n) => [1, 2, 3].map((i) => `<span class="${i <= n ? "sim" : ""}">⭐</span>`).join("");
    const thumbs = E.FIGURES.map((f) => {
        const tris = f.cells.map((c) => E.corners(c).map(E.xy)), all = tris.flat(), xs = all.map((v) => v.x), ys = all.map((v) => v.y);
        const x = Math.min(...xs), y = Math.min(...ys);
        return `<svg viewBox="${x} ${y} ${Math.max(...xs) - x} ${Math.max(...ys) - y}" aria-hidden="true"><path d="${tris.map((t) => `M${t.map((v) => `${v.x.toFixed(2)} ${v.y.toFixed(2)}`).join("L")}z`).join("")}"/></svg>`;
    });
    const renderFigures = () => {
        ui.figCard.hidden = prefs.mode !== "figuras";
        if (ui.figCard.hidden) return;
        const got = E.FIGURES.reduce((n, _, i) => n + (records[`${prefs.level}-${i}`]?.stars || 0), 0);
        ui.figTitle.textContent = `Figuras · ${E.LEVELS[prefs.level].title} · ${got}/${E.FIGURES.length * 3} ⭐`;
        ui.figures.innerHTML = E.FIGURES.map((f, i) => {
            const n = records[`${prefs.level}-${i}`]?.stars || 0;
            return `<button type="button" data-i="${i}" class="${i === figure ? "atual" : ""}${n ? " feita" : ""}" title="${i + 1}. ${f.name}" aria-label="${f.name}, ${n} de 3 estrelas"${i === figure ? ' aria-current="true"' : ""}>${thumbs[i]}<i><b>${"★".repeat(n)}</b>${"★".repeat(3 - n)}</i></button>`;
        }).join("");
    };

    const remember = () => { const now = []; pieces.forEach((p) => { now[p.id] = { at: p.at, rot: p.rot }; }); history.push(now); if (history.length > 80) history.shift(); };
    const begin = () => { started = true; hand = false; };
    const turnPiece = (p, dir = 1) => {
        if (!p || won) return;
        if (!puzzle.turn) { status("No Fácil as peças já vêm viradas: é só arrastar."); return; }
        if (p.at && held?.p !== p) { status("Tire a peça da figura para girar."); return; }
        begin();
        p.rot = (p.rot + dir + 6) % 6; p.spin -= dir * Math.PI / 3; // o desenho acompanha até o novo lado
        selected = p;
        sound.turn();
        dirty = true;
    };
    const place = (p, at) => {
        p.at = at; hint = null; selected = null;
        sound.snap(pieces.filter((x) => x.at).length - 1);
        if (navigator.vibrate) navigator.vibrate(12);
        if (covered() === puzzle.cells.length) win();
        else {
            const left = pieces.filter((x) => !x.at).length;
            status(left === 1 ? "Falta só uma peça!" : `Boa! Faltam ${left} peças.`, "bom");
        }
        render();
    };
    const win = () => {
        won = true; wonT = 0; held = press = null;
        const t = Math.max(1, Math.round(seconds)), n = pieces.length, lv = E.LEVELS[prefs.level], f = E.FIGURES[figure];
        const stars = !hints && t <= n * PAR ? 3 : hints <= 1 ? 2 : 1;
        const points = Math.max(50, Math.round((n * 100 + Math.max(0, n * PAR - t) * 4 - hints * 60) * lv.factor));
        if (prefs.mode === "figuras") {
            const k = `${prefs.level}-${figure}`, old = records[k];
            records[k] = { stars: Math.max(stars, old?.stars || 0), time: Math.min(t, old?.time || t) };
        } else records.outras = (records.outras || 0) + 1;
        storage.set(REC_KEY, records);
        renderFigures();
        status(`${f.name}: figura completa! ${points} pontos.`, "bom");
        sound.win();
        if (!calm) confetti = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: -20 - Math.random() * H * 0.5, vx: (Math.random() - 0.5) * 60, vy: 120 + Math.random() * 150, a: Math.random() * 6, va: (Math.random() - 0.5) * 9, w: 6 + Math.random() * 6, c: COLORS[Math.floor(Math.random() * 10)] }));
        winTimer = setTimeout(() => { // antes, um tempo para ver a figura pronta
            ui.ovIcon.innerHTML = stars === 3 ? '<img src="genio.svg" alt="">' : f.icon;
            ui.ovTitle.textContent = stars === 3 ? "Você é um gênio!" : "Figura completa!";
            ui.ovStars.innerHTML = starsHtml(stars);
            ui.ovText.innerHTML = `<b>${points}</b> pontos<br>${f.name} · ${n} peças · ${clockText(t)} · ${hints ? `${hints} dica${hints > 1 ? "s" : ""}` : "sem dica"}`;
            ui.ovNext.textContent = prefs.mode === "figuras" ? "Próxima figura" : "Outra figura";
            ui.overlay.hidden = false;
            window.DinoRanking?.score("desafio-triangulos", lv.title, points);
        }, 1700);
    };

    // ---------- Dica ----------
    /** Resolve com as peças como estão; se não der, acha quais atrapalham. */
    const useHint = () => {
        if (won) return;
        drop(true);
        if (hint) { // 2º toque: faz o que a dica mostrou
            const { p, at, rot, bad } = hint;
            remember();
            hint = null;
            if (bad) { p.at = null; sound.back(); status("Pronto, tirei a peça. Tente de novo."); render(); } else { p.rot = rot; place(p, at); }
            return;
        }
        begin();
        const attempt = (out) => {
            const rest = pieces.filter((p) => !p.at || out.includes(p)), busy = new Set(pieces.filter((p) => !rest.includes(p)).flatMap((p) => cellsAt(p).map(E.key)));
            const sol = E.solve(puzzle.cells.filter((c) => !busy.has(E.key(c))), rest.map((p) => p.base), puzzle.turn);
            return sol && sol.map((s) => ({ p: rest[s.i], rot: s.rot, at: { q: s.q, r: s.r } }));
        };
        const placed = pieces.filter((p) => p.at), good = attempt([]);
        hints++;
        sound.hint();
        if (good) {
            hint = good.find((s) => s.p === selected) || good[0];
            if (puzzle.turn) { const d = (hint.rot - hint.p.rot + 6) % 6; hint.p.rot = hint.rot; hint.p.spin -= (d > 3 ? d - 6 : d) * Math.PI / 3; }
            selected = hint.p;
            status("Dica: a peça que brilha vai no lugar marcado. Toque de novo em Dica para encaixar.");
        } else { // tira a última colocada que resolva; se não bastar uma, começa pela última
            const last = [...placed].reverse();
            hint = { p: last.find((p) => attempt([p])) || last[0], bad: true };
            status("Assim não fecha: a peça que pisca está no lugar errado. Toque de novo em Dica para tirar.", "ruim");
        }
        render();
    };

    // ---------- Pegar e soltar ----------
    const lift = (p, extra) => {
        begin();
        remember();
        p.at = null;
        held = { p, dx: 0, dy: 0, lift: 0, ...extra };
        selected = p;
        pieces.push(pieces.splice(pieces.indexOf(p), 1)[0]); // por cima das outras
        sound.pick();
        render();
    };
    const drop = (cancel = false) => {
        if (!held) return;
        const { p, key } = held, at = cancel ? null : snapOf(p);
        if (!at && key && !cancel) { status("Não cabe aí. Mova ou gire a peça.", "ruim"); sound.back(); return; }
        held = null;
        // voltou para a bandeja sem ter saído dela: não há o que desfazer
        if (at) { place(p, at); return; }
        const old = history[history.length - 1];
        if (old && pieces.every((x) => old[x.id].at?.q === x.at?.q && old[x.id].at?.r === x.at?.r)) history.pop();
        sound.back();
        render();
    };
    const undo = () => {
        if (won || !history.length) return;
        drop(true);
        const old = history.pop();
        if (!old) return;
        pieces.forEach((p) => Object.assign(p, old[p.id]));
        hint = null;
        sound.back();
        status("Jogada desfeita.");
        render();
    };

    // ---------- Tela ----------
    const fit = () => {
        vertical = window.innerHeight > window.innerWidth * 1.15 && window.innerWidth < 760;
        document.body.classList.toggle("vertical", vertical);
        const old = `${W}x${H}`;
        [W, H] = vertical ? [500, 730] : [900, 560];
        ui.area.style.setProperty("--aspect", String(W / H));
        if (vertical) {
            const free = window.innerHeight - 62 - 24 - 66;
            ui.area.style.setProperty("--bw", `${Math.max(220, Math.min(ui.area.parentElement.clientWidth, free * (W / H) + 16))}px`);
        } else ui.area.style.removeProperty("--bw");
        const cssW = ui.canvas.clientWidth || 640, cssH = cssW * (H / W), dpr = Math.min(2, window.devicePixelRatio || 1);
        ui.canvas.width = Math.round(cssW * dpr); ui.canvas.height = Math.round(cssH * dpr);
        ui.canvas.style.height = `${cssH}px`;
        scale = ui.canvas.width / W;
        if (old !== `${W}x${H}`) { held = press = null; arrange(); pieces.forEach((p) => Object.assign(p, goalOf(p))); }
        dirty = true;
    };

    // ---------- Desenho ----------
    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const tones = new Map();
    /** Cor mais clara (k > 0) ou mais escura (k < 0). */
    const tone = (hex, k, a = 1) => {
        const id = `${hex}${k.toFixed(2)}${a}`;
        if (!tones.has(id)) tones.set(id, `rgba(${rgb(hex).map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))).join(",")},${a})`);
        return tones.get(id);
    };
    const TABLES = {
        clara: { cell: "#ffffff", line: "#9aa5b5", edge: "#2b3442", tray: "#0f172a0d", trayEdge: "#0f172a1f", text: "#475569" },
        madeira: { cell: "#fbf3e4", line: "#b59f7f", edge: "#3b2413", tray: "#2a160a40", trayEdge: "#2a160a66", text: "#fff3df" },
        escura: { cell: "#202c42", line: "#4a5b7c", edge: "#a9c1ea", tray: "#ffffff0a", trayEdge: "#ffffff1c", text: "#9fb0cc" },
    };
    let table = null;
    const buildTable = () => {
        const key = `${W}x${H}@${scale.toFixed(3)}:${prefs.table}`;
        if (table?.key === key) return table.img;
        const c = document.createElement("canvas"), g = c.getContext("2d"), r = E.rng(4);
        c.width = Math.round(W * scale); c.height = Math.round(H * scale);
        g.setTransform(scale, 0, 0, scale, 0, 0);
        if (prefs.table === "madeira") {
            const plank = 94;
            for (let y = 0, i = 0; y < H; y += plank, i++) {
                const v = r() * 16;
                g.fillStyle = `rgb(${158 + v},${104 + v},${60 + v * 0.7})`; g.fillRect(0, y, W, plank);
                for (let k = 0; k < 34; k++) { // veios
                    const y0 = y + r() * plank, amp = 1 + r() * 4, f = 0.004 + r() * 0.007, ph = r() * 6;
                    g.strokeStyle = `rgba(${r() < 0.7 ? "74,40,16" : "236,190,130"},${0.05 + r() * 0.13})`; g.lineWidth = 0.6 + r() * 1.8;
                    g.beginPath(); for (let x = 0; x <= W; x += 14) g.lineTo(x, clamp(y0 + Math.sin(x * f + ph) * amp, y, y + plank)); g.stroke();
                }
                g.fillStyle = "#1f0e0455"; g.fillRect(0, y + plank - 1.5, W, 1.5); g.fillStyle = "#ffe2b51f"; g.fillRect(0, y, W, 1);
            }
        } else {
            const gr = g.createRadialGradient(W * 0.35, H * 0.3, 20, W * 0.45, H * 0.5, Math.max(W, H) * 0.8);
            const dark = prefs.table === "escura";
            gr.addColorStop(0, dark ? "#1c2740" : "#fbfcfd"); gr.addColorStop(1, dark ? "#0c1220" : "#d9dee6");
            g.fillStyle = gr; g.fillRect(0, 0, W, H);
            for (let i = 0; i < 5200; i++) { g.fillStyle = r() < 0.5 ? "#ffffff0d" : "#00000008"; g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); } // fibra do papel
        }
        const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.72);
        v.addColorStop(0, "#0000"); v.addColorStop(1, "#0003"); g.fillStyle = v; g.fillRect(0, 0, W, H);
        table = { key, img: c };
        return c;
    };
    const path = (pts) => { ctx.beginPath(); pts.forEach((p) => ctx.lineTo(p.x, p.y)); ctx.closePath(); };

    /** Triângulo de vidro: três chanfros, cada um com a luz do seu lado, face de cima e brilho. */
    const drawTri = (v, color, size) => {
        const cx = (v[0].x + v[1].x + v[2].x) / 3, cy = (v[0].y + v[1].y + v[2].y) / 3;
        const inner = v.map((p) => ({ x: cx + (p.x - cx) * 0.74, y: cy + (p.y - cy) * 0.74 }));
        for (let i = 0; i < 3; i++) {
            const j = (i + 1) % 3, mx = (v[i].x + v[j].x) / 2 - cx, my = (v[i].y + v[j].y) / 2 - cy, l = Math.hypot(mx, my) || 1;
            const lit = (-0.45 * mx - 0.89 * my) / l; // luz de cima, à esquerda
            path([v[i], v[j], inner[j], inner[i]]);
            ctx.fillStyle = tone(color, Math.round((lit > 0 ? lit * 0.5 : lit * 0.42) * 20) / 20, 0.97); ctx.fill();
        }
        path(inner);
        const g = ctx.createLinearGradient(cx - size * 0.25, cy - size * 0.35, cx + size * 0.2, cy + size * 0.35);
        g.addColorStop(0, tone(color, 0.3)); g.addColorStop(0.5, tone(color, 0.04)); g.addColorStop(1, tone(color, -0.16));
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = "#ffffff3d"; ctx.lineWidth = Math.max(0.5, size * 0.014); ctx.stroke();
        path(v); ctx.strokeStyle = tone(color, -0.45, 0.55); ctx.lineWidth = Math.max(0.6, size * 0.02); ctx.stroke();
        const s = inner.map((p) => p.y).indexOf(Math.min(...inner.map((p) => p.y))), a = inner[s]; // reflexo perto do canto de cima
        const w = ctx.createRadialGradient(a.x * 0.72 + cx * 0.28 - size * 0.03, a.y * 0.72 + cy * 0.28, 0, a.x * 0.72 + cx * 0.28, a.y * 0.72 + cy * 0.28, size * 0.24);
        w.addColorStop(0, "#ffffff75"); w.addColorStop(1, "#ffffff00");
        path(inner); ctx.fillStyle = w; ctx.fill();
    };
    const drawPiece = (p, up) => {
        const f = formOf(p), k = board.side * p.s, cs = Math.cos(p.spin) * k, sn = Math.sin(p.spin) * k;
        const tris = f.tris.map((t) => t.map((v) => ({ x: p.x + v.x * cs - v.y * sn, y: p.y + v.x * sn + v.y * cs })));
        const whole = () => { ctx.beginPath(); tris.forEach((t) => { ctx.moveTo(t[0].x, t[0].y); ctx.lineTo(t[1].x, t[1].y); ctx.lineTo(t[2].x, t[2].y); ctx.closePath(); }); };
        const glow = (hint?.p === p && !hint.bad) || (selected === p && !won);
        ctx.save();
        whole();
        ctx.shadowColor = up ? "#0008" : "#0006"; ctx.shadowBlur = (up ? 22 : p.at ? 3 : 9) * scale; ctx.shadowOffsetY = (up ? 15 : p.at ? 1.5 : 5) * scale;
        ctx.fillStyle = p.color; ctx.fill();
        ctx.restore();
        if (glow) {
            ctx.save(); whole();
            ctx.lineJoin = "round"; ctx.lineWidth = hint?.p === p ? 7 + Math.sin(clock * 6) * 2 : 5; ctx.strokeStyle = hint?.p === p ? "#ffd34d" : "#4fc3f7"; ctx.stroke();
            ctx.restore();
        }
        tris.forEach((t) => drawTri(t, p.color, k));
        if (hint?.bad && hint.p === p) { whole(); ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.3 * Math.sin(clock * 7)})`; ctx.fill(); }
    };
    const triOf = (c) => E.corners(c).map((v) => { const o = E.xy(v); return { x: board.x + o.x * board.side, y: board.y + o.y * board.side }; });

    const drawBoard = () => {
        const t = TABLES[prefs.table] || TABLES.clara, tris = puzzle.cells.map(triOf);
        const whole = () => { ctx.beginPath(); tris.forEach((v) => { ctx.moveTo(v[0].x, v[0].y); ctx.lineTo(v[1].x, v[1].y); ctx.lineTo(v[2].x, v[2].y); ctx.closePath(); }); };
        ctx.lineJoin = ctx.lineCap = "round";
        // contorno: só os lados sem vizinho
        const edges = [];
        puzzle.cells.forEach((c, i) => {
            const v = tris[i], mx = (v[0].x + v[1].x + v[2].x) / 3, my = (v[0].y + v[1].y + v[2].y) / 3;
            const near = new Map(E.neighbors(c).map((n) => { const w = triOf(n); return [E.key(n), { x: (w[0].x + w[1].x + w[2].x) / 3, y: (w[0].y + w[1].y + w[2].y) / 3 }]; }));
            for (const [k, m] of near) if (!board.cells.has(k)) {
                const [a, b] = v.map((p) => [Math.hypot(p.x - m.x, p.y - m.y), p]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); // os 2 cantos do lado sem vizinho
                if (mx !== m.x || my !== m.y) edges.push([a, b]);
            }
        });
        const outline = () => { ctx.beginPath(); edges.forEach(([a, b]) => { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }); };
        outline(); ctx.strokeStyle = t.edge; ctx.lineWidth = 7; ctx.stroke();
        whole(); ctx.fillStyle = t.cell; ctx.fill(); ctx.strokeStyle = t.cell; ctx.lineWidth = 1; ctx.stroke();
        if (prefs.grid === "linhas") { whole(); ctx.strokeStyle = t.line; ctx.lineWidth = 1.3; ctx.stroke(); }
        ctx.save(); whole(); ctx.clip(); // borda de dentro: a figura parece funda
        outline(); ctx.translate(1.5, 3); ctx.strokeStyle = "#0000002e"; ctx.lineWidth = 9; ctx.stroke(); ctx.restore();
        if (hint && !hint.bad) E.move(formOf(hint.p, hint.rot).cells, hint.at.q, hint.at.r).forEach((c) => { path(triOf(c)); ctx.fillStyle = tone(hint.p.color, 0, 0.5); ctx.globalAlpha = 0.65 + 0.35 * Math.sin(clock * 6); ctx.fill(); ctx.globalAlpha = 1; });
        if (held) {
            const at = snapOf(held.p);
            if (at) cellsAt(held.p, at).forEach((c) => { path(triOf(c)); ctx.fillStyle = tone(held.p.color, 0.1, 0.45); ctx.fill(); ctx.strokeStyle = held.p.color; ctx.lineWidth = 1.6; ctx.stroke(); });
        }
    };
    const draw = () => {
        const t = TABLES[prefs.table] || TABLES.clara;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(buildTable(), 0, 0);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(tray.x, tray.y, tray.w, tray.h, 16); else ctx.rect(tray.x, tray.y, tray.w, tray.h);
        ctx.fillStyle = t.tray; ctx.fill(); ctx.strokeStyle = t.trayEdge; ctx.lineWidth = 1.5; ctx.stroke();
        if (won) {
            ctx.fillStyle = t.text; ctx.textAlign = "center"; ctx.textBaseline = "middle"; const k = clamp(wonT * 2.5), cx = tray.x + tray.w / 2, cy = tray.y + tray.h / 2;
            ctx.globalAlpha = k; ctx.font = `${Math.round(90 * k)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`; ctx.fillText(E.FIGURES[figure].icon, cx, cy - 26);
            ctx.font = `800 27px "Segoe UI", system-ui, sans-serif`; ctx.fillText(E.FIGURES[figure].name, cx, cy + 54); ctx.globalAlpha = 1;
        }
        drawBoard();
        pieces.forEach((p) => { if (p !== held?.p && p.at) drawPiece(p); });
        pieces.forEach((p) => { if (p !== held?.p && !p.at) drawPiece(p); });
        if (held) drawPiece(held.p, true);
        if (won && wonT < 1.3 && !calm) { // faixa de luz que atravessa a figura
            ctx.save(); ctx.beginPath(); puzzle.cells.map(triOf).forEach((v) => { ctx.moveTo(v[0].x, v[0].y); ctx.lineTo(v[1].x, v[1].y); ctx.lineTo(v[2].x, v[2].y); ctx.closePath(); }); ctx.clip();
            const x = -160 + (wonT / 1.3) * (W + 320), g = ctx.createLinearGradient(x - 90, 0, x + 90, 60);
            g.addColorStop(0, "#fff0"); g.addColorStop(0.5, "#ffffffb8"); g.addColorStop(1, "#fff0"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
        }
        if (hand && !started) { // mostra como arrastar
            const p = pieces[0], home = puzzle.pieces[p.id].home, to = centerAt(p, home, home.rot), k = clamp(((clock % 2.6) - 0.4) / 1.3), e = k * k * (3 - 2 * k);
            ctx.globalAlpha = clamp((2.5 - (clock % 2.6)) * 3); ctx.font = `46px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillStyle = "#000";
            ctx.fillText("👆", p.x + (to.x - p.x) * e, p.y + (to.y - p.y) * e); ctx.globalAlpha = 1;
        }
        confetti.forEach((c) => { ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a); ctx.scale(1, Math.cos(c.a * 1.7)); ctx.fillStyle = c.c; ctx.fillRect(-c.w / 2, -c.w * 0.7, c.w, c.w * 1.4); ctx.restore(); });
    };

    // ---------- Laço (só redesenha quando algo muda) ----------
    let last = performance.now();
    const loop = (now) => {
        const real = (now - last) / 1000, dt = clamp(real, 0, 1 / 30);
        last = now; clock += dt;
        if (started && !won && real < 1) { const s = Math.floor(seconds); seconds += real; if (Math.floor(seconds) !== s) ui.time.textContent = clockText(seconds); }
        let moving = !!hint || !!held || (hand && !started) || confetti.length > 0 || (won && wonT < 1.5);
        pieces.forEach((p) => {
            const g = held?.p === p ? { x: held.x, y: held.y, s: 1 } : goalOf(p), k = calm ? 1 : 1 - Math.exp(-dt * (held?.p === p ? 34 : 15));
            if (Math.abs(g.x - p.x) + Math.abs(g.y - p.y) + Math.abs(g.s - p.s) * 60 + Math.abs(p.spin) * 30 > 0.25) moving = true;
            p.x += (g.x - p.x) * k; p.y += (g.y - p.y) * k; p.s += (g.s - p.s) * k; p.spin *= calm ? 0 : Math.exp(-dt * 17);
        });
        if (won) wonT += dt;
        confetti = confetti.filter((c) => { c.vy = Math.min(240, c.vy + 60 * dt); c.x += (c.vx + Math.sin(clock * 3 + c.w) * 30) * dt; c.y += c.vy * dt; c.a += c.va * dt; return c.y < H + 20; });
        if (moving || dirty) { dirty = moving; draw(); }
        requestAnimationFrame(loop);
    };

    // ---------- Mouse e dedo ----------
    const point = (e) => { const r = ui.canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.width) * W, k: W / r.width }; };
    /** Peça cujo triângulo está mais perto do ponto. */
    const pieceAt = (pt, touch) => {
        let best = null, low = Infinity;
        pieces.forEach((p) => {
            const side = board.side * p.s, reach = Math.max(side * 0.56, p.at ? 0 : (touch ? 26 : 12) * pt.k);
            formOf(p).mids.forEach((m) => { const d = Math.hypot(p.x + m.x * side - pt.x, p.y + m.y * side - pt.y); if (d < reach && d < low) { low = d; best = p; } });
        });
        return best;
    };
    ui.canvas.addEventListener("pointerdown", (e) => {
        if (won || press || e.button > 0) return;
        e.preventDefault();
        ui.canvas.focus({ preventScroll: true });
        if (held) drop(true); // estava movendo pelo teclado
        const pt = point(e), touch = e.pointerType !== "mouse", p = pieceAt(pt, touch);
        if (!p) { selected = null; dirty = true; return; }
        press = { id: e.pointerId, p, x: pt.x, y: pt.y, touch, dx: p.x - pt.x, dy: p.y - pt.y };
        try { ui.canvas.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
    });
    ui.canvas.addEventListener("pointermove", (e) => {
        const pt = point(e);
        if (!press) { if (e.pointerType === "mouse") ui.canvas.classList.toggle("pega", !won && !!pieceAt(pt)); return; }
        if (e.pointerId !== press.id) return;
        if (!held) {
            if (Math.hypot(pt.x - press.x, pt.y - press.y) < (press.touch ? 9 : 5) * pt.k) return;
            // cresce ao sair da bandeja: mantém o mesmo ponto da peça sob o dedo
            const grow = 1 / press.p.s;
            lift(press.p, { dx: press.dx * grow, dy: press.dy * grow, lift: press.touch ? 38 * pt.k : 0 });
            ui.canvas.classList.add("pegou");
        }
        held.x = clamp(pt.x + held.dx, 0, W); held.y = clamp(pt.y + held.dy - held.lift, 0, H);
    });
    const release = (e) => {
        if (!press || e.pointerId !== press.id) return;
        const { p } = press;
        press = null;
        ui.canvas.classList.remove("pegou");
        if (held) {
            Object.assign(held.p, { x: held.x, y: held.y });
            drop(e.type === "pointercancel");
        } else if (e.type === "pointerup") {
            if (p.at) status("Arraste a peça para mudar de lugar.");
            else if (puzzle.turn) turnPiece(p);
            else { selected = p; dirty = true; }
        }
    };
    ui.canvas.addEventListener("pointerup", release);
    ui.canvas.addEventListener("pointercancel", release);
    ui.canvas.addEventListener("contextmenu", (e) => { e.preventDefault(); if (!press) turnPiece(held?.p || pieceAt(point(e))); else if (held && !press.touch) turnPiece(held.p); });
    ui.canvas.addEventListener("wheel", (e) => {
        const p = held?.p || pieceAt(point(e));
        if (!p || p.at || !puzzle.turn || won) return; // fora de uma peça, a página rola normalmente
        e.preventDefault();
        if (Math.abs(p.spin) < 0.35) turnPiece(p, e.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    // ---------- Teclado ----------
    const choose = (dir) => {
        if (won || press) return;
        drop(true);
        const list = [...pieces].sort((a, b) => a.id - b.id), from = selected ? list.indexOf(selected) : dir > 0 ? -1 : 0;
        for (let i = 1; i <= list.length; i++) { const p = list[(from + dir * i + list.length * 2) % list.length]; if (!p.at || !list.some((x) => !x.at)) { selected = p; break; } }
        dirty = true;
    };
    const nudge = (mx, my) => {
        if (won || press) return;
        if (!held) {
            if (!selected) choose(1);
            const p = selected, from = p.at ? centerAt(p, p.at) : { x: board.x, y: board.y };
            if (!p.at) { const all = puzzle.cells.map(triOf).flat(); from.x = (Math.min(...all.map((v) => v.x)) + Math.max(...all.map((v) => v.x))) / 2; from.y = (Math.min(...all.map((v) => v.y)) + Math.max(...all.map((v) => v.y))) / 2; }
            // começa alinhada à malha, para as setas caírem sempre em cima das casas
            const f = formOf(p), r = Math.round((from.y - board.y) / board.side / E.H - f.cy / E.H), q = Math.round((from.x - board.x) / board.side - f.cx - r / 2), c = centerAt(p, { q, r });
            lift(p, { key: true, x: c.x, y: c.y });
            return;
        }
        held.x = clamp(held.x + mx * board.side / 2, 0, W); held.y = clamp(held.y + my * board.side * E.H, 0, H);
    };
    const toggleSound = () => { sound.on = !sound.on; storage.set(SOUND_KEY, sound.on); ui.sound.textContent = sound.on ? "🔊" : "🔇"; };
    window.addEventListener("keydown", (e) => {
        if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement || e.altKey) return;
        const k = e.key.toLowerCase();
        if (e.ctrlKey || e.metaKey) { if (k === "z") { e.preventDefault(); undo(); } return; }
        const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
        const onButton = e.target instanceof HTMLButtonElement;
        if (arrow) { e.preventDefault(); nudge(...arrow); }
        else if (k === "r" || (k === " " && !onButton)) { e.preventDefault(); if (!held && !selected) choose(1); turnPiece(held?.p || selected); }
        else if (k === "z" || k === "x") choose(k === "x" ? 1 : -1);
        else if (k === "enter" && !onButton) { e.preventDefault(); if (won) { if (!ui.overlay.hidden) next(); } else if (held?.key) { Object.assign(held.p, { x: held.x, y: held.y }); drop(); } }
        else if (k === "escape") { if (held?.key) { e.preventDefault(); drop(true); } }
        else if (k === "h") useHint();
        else if (k === "u") undo();
        else if (k === "n") next();
        else if (k === "m") toggleSound();
    });

    // ---------- Botões e opções ----------
    ui.turn.addEventListener("click", () => { const p = held?.p || (selected && !selected.at ? selected : pieces.find((x) => !x.at)); turnPiece(p); });
    ui.hint.addEventListener("click", useHint);
    ui.undo.addEventListener("click", undo);
    ui.restart.addEventListener("click", () => load(true));
    ui.next.addEventListener("click", next);
    ui.ovNext.addEventListener("click", next);
    ui.ovAgain.addEventListener("click", () => load(true));
    ui.sound.addEventListener("click", toggleSound);
    ui.sound.textContent = sound.on ? "🔊" : "🔇";
    ui.figures.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        prefs.figure = Number(b.dataset.i); storage.set(PREFS_KEY, prefs);
        load();
        if (vertical) ui.area.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    const bind = (el, key, after) => {
        el.value = prefs[key];
        if (el.selectedIndex < 0) { el.selectedIndex = 0; prefs[key] = el.value; }
        el.addEventListener("change", () => { prefs[key] = el.value; storage.set(PREFS_KEY, prefs); after(); el.blur(); });
    };
    bind(ui.mode, "mode", () => load());
    bind(ui.level, "level", () => load());
    bind(ui.grid, "grid", () => { dirty = true; });
    bind(ui.table, "table", () => { dirty = true; });
    window.addEventListener("resize", fit);

    // Leitura do estado (só leitura; usada nos testes automáticos).
    window.__triangulos = () => ({
        figure, W, H, vertical, won, hints, seconds, undo: history.length, held: !!held,
        pieces: [...pieces].sort((a, b) => a.id - b.id).map((p) => { const h = puzzle.pieces[p.id].home, m = formOf(p).mids[0]; return { x: p.x, y: p.y, at: p.at, rot: p.rot, side: board.side * p.s, mid: m, full: board.side, homeRot: h.rot, to: centerAt(p, h, h.rot) }; }),
    });

    load();
    fit();
    requestAnimationFrame(loop);
})();
