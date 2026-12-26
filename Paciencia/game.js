/* =====================================================================
   Paciência — mesa, cartas, arrastar/tocar, tempo e recordes
   ===================================================================== */
(() => {
    "use strict";
    const E = window.PacienciaEngine;
    const $ = (id) => document.getElementById(id);

    const PREFS_KEY = "dinogames-paciencia-prefs";
    const STATS_KEY = "dinogames-paciencia-stats";
    const SAVE_KEY = "dinogames-paciencia-jogo";
    const SOUND_KEY = "dinogames-paciencia-sound";

    const storage = {
        get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
        set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* indisponível */ } },
        del(key) { try { localStorage.removeItem(key); } catch { /* indisponível */ } },
    };
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    // =================================================================
    // Som (Web Audio, sem arquivos)
    // =================================================================
    const sound = {
        ctx: null,
        enabled: storage.get(SOUND_KEY) !== false,
        ensure() {
            if (!this.ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return null;
                this.ctx = new AC();
            }
            if (this.ctx.state === "suspended") this.ctx.resume();
            return this.ctx;
        },
        tone(freq, duration, { type = "sine", gain = 0.1, slide = 0, delay = 0 } = {}) {
            const ctx = this.ensure();
            if (!ctx || !this.enabled) return;
            const t = ctx.currentTime + delay;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, t);
            if (slide) osc.frequency.linearRampToValueAtTime(Math.max(40, freq + slide), t + duration);
            g.gain.setValueAtTime(gain, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
            osc.connect(g).connect(ctx.destination);
            osc.start(t);
            osc.stop(t + duration + 0.02);
        },
        noise(duration, { freq = 1800, q = 3, gain = 0.3, delay = 0 } = {}) {
            const ctx = this.ensure();
            if (!ctx || !this.enabled) return;
            const t = ctx.currentTime + delay;
            const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 5);
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            const filter = ctx.createBiquadFilter();
            filter.type = "bandpass";
            filter.frequency.value = freq;
            filter.Q.value = q;
            const g = ctx.createGain();
            g.gain.value = gain;
            src.connect(filter).connect(g).connect(ctx.destination);
            src.start(t);
        },
        place() { this.noise(0.06, { freq: 2600, q: 3, gain: 0.35 }); },
        flip() { this.noise(0.05, { freq: 4200, q: 2, gain: 0.25 }); this.tone(660, 0.05, { gain: 0.03 }); },
        draw() { this.noise(0.09, { freq: 3200, q: 1.5, gain: 0.3 }); },
        recycle() { [0, 0.05, 0.1, 0.15].forEach((d) => this.noise(0.06, { freq: 2200, q: 2, gain: 0.22, delay: d })); },
        found(r) { const f = 392 * Math.pow(2, (r - 1) / 12); this.tone(f, 0.16, { type: "triangle", gain: 0.07 }); this.tone(f * 1.5, 0.2, { gain: 0.04, delay: 0.05 }); },
        illegal() { this.tone(150, 0.16, { type: "square", gain: 0.03, slide: -40 }); },
        hint() { this.tone(1046, 0.18, { gain: 0.05 }); this.tone(1568, 0.25, { gain: 0.04, delay: 0.1 }); },
        undo() { this.tone(520, 0.08, { type: "triangle", gain: 0.05, slide: -120 }); },
        shuffle() { for (let k = 0; k < 9; k++) this.noise(0.05, { freq: 2400 + Math.random() * 1500, q: 2, gain: 0.2, delay: k * 0.045 }); },
        win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.3, { type: "triangle", gain: 0.09, delay: i * 0.11 })); },
    };

    // =================================================================
    // Estado
    // =================================================================
    const ui = {
        table: $("table"), board: $("board"), status: $("status"), time: $("time"), moves: $("moves"), score: $("score"),
        draw: $("draw"), mesa: $("mesa"), verso: $("verso"), toast: $("toast"),
        btnNew: $("btn-new"), btnRestart: $("btn-restart"), btnUndo: $("btn-undo"), btnHint: $("btn-hint"),
        btnPause: $("btn-pause"), btnResume: $("btn-resume"), btnAuto: $("btn-auto"), btnSound: $("btn-sound"),
        pause: $("pause"), overlay: $("overlay"), overlayIcon: $("overlay-icon"), overlayTitle: $("overlay-title"),
        overlayText: $("overlay-text"), overlayStats: $("overlay-stats"), overlayNew: $("overlay-new"), overlayClose: $("overlay-close"),
        records: $("records"), recordsMode: $("records-mode"),
    };
    const prefs = Object.assign({ draw: "1", mesa: "feltro", verso: "azul" }, storage.get(PREFS_KEY) || {});
    const stats = storage.get(STATS_KEY) || {};
    const statsFor = (draw) => (stats[draw] ||= { played: 0, won: 0, bestTime: 0, bestScore: 0, bestMoves: 0, streak: 0, bestStreak: 0 });

    let st = null;          // jogo (engine)
    let initial = null;     // a mesma partida do começo (para "Recomeçar")
    let started = false;    // já fez a 1ª jogada (conta tempo e entra nas estatísticas)
    let finished = false;
    let elapsed = 0;        // ms de jogo
    let runningSince = 0;   // performance.now() quando o relógio começou a contar (0 = parado)
    let paused = false;
    let busy = false;       // animação automática (terminar sozinho) em andamento

    // =================================================================
    // Cartas (elementos fixos, um por carta; só mudam de lugar)
    // =================================================================
    const PIPS = {
        2: [[50, 0], [50, 100]],
        3: [[50, 0], [50, 50], [50, 100]],
        4: [[0, 0], [100, 0], [0, 100], [100, 100]],
        5: [[0, 0], [100, 0], [50, 50], [0, 100], [100, 100]],
        6: [[0, 0], [100, 0], [0, 50], [100, 50], [0, 100], [100, 100]],
        7: [[0, 0], [100, 0], [50, 25], [0, 50], [100, 50], [0, 100], [100, 100]],
        8: [[0, 0], [100, 0], [50, 25], [0, 50], [100, 50], [50, 75], [0, 100], [100, 100]],
        9: [[0, 0], [100, 0], [0, 33], [100, 33], [50, 50], [0, 67], [100, 67], [0, 100], [100, 100]],
        10: [[0, 0], [100, 0], [50, 17], [0, 33], [100, 33], [0, 67], [100, 67], [50, 83], [0, 100], [100, 100]],
    };
    const COURT = { 11: "♝", 12: "♛", 13: "♚" };
    const faceHtml = (c) => {
        const rank = E.RANKS[c.r], suit = E.SUITS[c.s];
        let mid;
        if (c.r === 1) mid = `<span class="ace">${suit}</span>`;
        else if (c.r > 10) mid = `<span class="court"><b>${rank}</b><i>${suit}</i><small>${COURT[c.r]}</small></span>`;
        else mid = `<span class="mid">${PIPS[c.r].map(([x, y]) => `<span class="pip${y > 50 ? " down" : ""}" style="left:${x}%;top:${y}%">${suit}</span>`).join("")}</span>`;
        return `<div class="face"><span class="corner tl"><b>${rank}</b><i>${suit}</i></span>${mid}
            <span class="big">${suit}</span><span class="corner br"><b>${rank}</b><i>${suit}</i></span></div><div class="back"></div>`;
    };
    const cardEls = [];
    const slots = {};
    const buildBoard = () => {
        ui.board.innerHTML = "";
        const mk = (cls, html = "") => { const el = document.createElement("div"); el.className = `slot ${cls}`; el.innerHTML = html; ui.board.append(el); return el; };
        slots.stock = mk("stock", `<span class="recycle">↻</span>`);
        slots.stock.title = "Virar do monte (Espaço)";
        slots.waste = mk("waste");
        slots.found = [0, 1, 2, 3].map(() => mk("found"));
        slots.tab = Array.from({ length: 7 }, () => mk("tab"));
        for (let id = 0; id < 52; id++) {
            const c = { id, s: Math.floor(id / 13), r: (id % 13) + 1 };
            const el = document.createElement("div");
            el.className = `pc${E.isRed(c) ? " red" : ""}`;
            el.dataset.id = id;
            el.innerHTML = faceHtml(c);
            el.setAttribute("aria-label", E.cardName(c));
            ui.board.append(el);
            cardEls[id] = el;
        }
    };

    // =================================================================
    // Posições (calculadas a cada desenho para caber na tela)
    // =================================================================
    const geo = { cw: 90, ch: 126, gap: 12, y0: 150 };
    const measure = () => {
        const w = ui.board.clientWidth || 600;
        const gap = Math.max(4, Math.min(16, w * 0.018));
        const cw = Math.floor(Math.min(112, (w - gap * 6) / 7));
        const ch = Math.round(cw * 1.4);
        Object.assign(geo, { cw, ch, gap, y0: ch + gap * 1.8 });
        ui.board.style.setProperty("--cw", `${cw}px`);
        ui.board.style.setProperty("--ch", `${ch}px`);
        ui.board.classList.toggle("compact", cw < 70);
        // Altura que sobra na tela para as colunas (as pilhas compridas se apertam para caber).
        const top = ui.board.getBoundingClientRect().top + window.scrollY;
        geo.maxH = Math.max(window.innerHeight - top - 28, geo.y0 + ch * 2.6);
    };
    const colX = (i) => i * (geo.cw + geo.gap);

    /** Lugar de cada carta: { x, y, z, up }. */
    const layout = () => {
        const pos = [];
        const { cw, ch, y0 } = geo;
        st.stock.forEach((c, k) => { pos[c.id] = { x: colX(0) - Math.floor(k / 8), y: -Math.floor(k / 8), z: 10 + k, up: false }; });
        const fan = st.draw === 3 ? Math.round(cw * 0.24) : 0;
        const shown = st.draw === 3 ? 3 : 1;
        st.waste.forEach((c, k) => {
            const fromEnd = st.waste.length - 1 - k;
            const slotIdx = Math.max(0, shown - 1 - fromEnd);
            pos[c.id] = { x: colX(1) + (fromEnd < shown ? slotIdx - Math.max(0, shown - st.waste.length) : 0) * fan, y: 0, z: 100 + k, up: true };
        });
        st.found.forEach((pile, i) => pile.forEach((c, k) => { pos[c.id] = { x: colX(3 + i), y: 0, z: 200 + k, up: true }; }));
        const downOff = Math.round(ch * 0.11);
        const upBase = Math.round(ch * (ui.board.classList.contains("compact") ? 0.3 : 0.26));
        let bottom = y0 + ch;
        st.tab.forEach((pile, i) => {
            const downs = pile.filter((c) => !c.up).length;
            const ups = pile.length - downs;
            let upOff = upBase;
            const need = y0 + downs * downOff + Math.max(0, ups - 1) * upOff + ch;
            if (need > geo.maxH && ups > 1) upOff = Math.max(Math.round(ch * 0.15), Math.floor((geo.maxH - y0 - downs * downOff - ch) / (ups - 1)));
            let y = y0;
            pile.forEach((c, k) => {
                pos[c.id] = { x: colX(i), y, z: 300 + k, up: c.up };
                y += c.up ? upOff : downOff;
            });
            bottom = Math.max(bottom, (pile.length ? pos[pile[pile.length - 1].id].y : y0) + ch);
        });
        geo.bottom = bottom;
        return pos;
    };

    let lastPos = [];
    /** Põe cada carta no lugar (com animação, a não ser instant) e vira as que mudaram. */
    const render = ({ instant = false } = {}) => {
        if (!st) return;
        const pos = layout();
        ui.board.style.height = `${Math.max(geo.bottom + 6, geo.y0 + geo.ch * 2.2)}px`;
        slots.stock.style.cssText = `left:${colX(0)}px;top:0`;
        slots.waste.style.cssText = `left:${colX(1)}px;top:0`;
        slots.found.forEach((el, i) => { el.style.cssText = `left:${colX(3 + i)}px;top:0`; });
        slots.tab.forEach((el, i) => { el.style.cssText = `left:${colX(i)}px;top:${geo.y0}px`; });
        slots.stock.classList.toggle("vazio-de-vez", !st.stock.length && !st.waste.length);
        cardEls.forEach((el, id) => {
            const p = pos[id];
            if (!p) return;
            const before = lastPos[id];
            const moved = before && (before.x !== p.x || before.y !== p.y);
            el.classList.toggle("instant", instant);
            if (moved && !instant) {
                // Voando para o novo lugar: fica por cima de tudo durante a animação.
                el.style.zIndex = String(800 + p.z % 100);
                clearTimeout(el._z);
                el._z = setTimeout(() => { el.style.zIndex = String(p.z); }, 230);
            } else el.style.zIndex = String(p.z);
            el.style.left = `${p.x}px`;
            el.style.top = `${p.y}px`;
            const wasUp = el.classList.contains("up");
            el.classList.toggle("up", p.up);
            if (p.up && !wasUp && before && !instant) {
                el.classList.remove("flip");
                void el.offsetWidth;
                el.classList.add("flip");
            }
        });
        lastPos = pos;
        renderHud();
    };

    // =================================================================
    // Tempo, placar e recordes
    // =================================================================
    const fmtTime = (ms) => {
        const s = Math.floor(ms / 1000);
        const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
        return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
    };
    const now = () => elapsed + (runningSince ? performance.now() - runningSince : 0);
    const clockOn = () => { if (!runningSince && started && !finished && !paused && !document.hidden) runningSince = performance.now(); };
    const clockOff = () => { if (runningSince) { elapsed += performance.now() - runningSince; runningSince = 0; } };
    setInterval(() => { ui.time.textContent = fmtTime(now()); }, 250);

    const renderHud = () => {
        ui.time.textContent = fmtTime(now());
        ui.moves.textContent = String(st.moves);
        ui.score.textContent = String(st.score);
        ui.btnUndo.disabled = !st.history.length || finished || busy;
        ui.btnHint.disabled = finished || busy;
        ui.btnAuto.hidden = !E.canAutoFinish(st) || finished || busy;
        const inFound = st.found.reduce((n, p) => n + p.length, 0);
        if (paused) setStatus("⏸ Pausado. Toque em ▶ Continuar para seguir de onde parou.", "vez");
        else if (!finished && !busy) {
            if (!started) setStatus(`Toque numa carta para jogar (ou arraste). Virando ${st.draw === 3 ? "3 cartas" : "1 carta"} do monte.`, "vez");
            else setStatus(`Fundações: ${inFound} de 52 cartas.${E.canAutoFinish(st) ? " Todas viradas: dá para terminar sozinho! ✨" : ""}`, inFound ? "vez" : "");
        }
    };
    const setStatus = (text, tone = "") => { ui.status.textContent = text; ui.status.dataset.tone = tone; };
    let toastTimer = 0;
    const toast = (text) => {
        ui.toast.textContent = text;
        ui.toast.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => ui.toast.classList.remove("show"), 2200);
    };

    const renderRecords = () => {
        const s = statsFor(prefs.draw);
        ui.recordsMode.textContent = prefs.draw === "3" ? "· virando 3" : "· virando 1";
        const pct = s.played ? Math.round((s.won / s.played) * 100) : 0;
        const cell = (v, label) => `<div><strong>${v}</strong><span>${label}</span></div>`;
        ui.records.innerHTML = [
            cell(`${s.won}/${s.played}`, `vitórias (${pct}%)`),
            cell(s.bestTime ? fmtTime(s.bestTime) : "—", "melhor tempo"),
            cell(s.bestMoves || "—", "menos jogadas"),
            cell(s.bestScore || "—", "maior pontuação"),
            cell(s.streak, "seguidas agora"),
            cell(s.bestStreak, "melhor sequência"),
        ].join("");
    };

    // =================================================================
    // Partida salva (continua de onde parou ao voltar)
    // =================================================================
    const save = () => {
        if (!st) return;
        if (finished) { storage.del(SAVE_KEY); return; }
        const { history, ...rest } = st;
        storage.set(SAVE_KEY, { st: { ...rest, history: history.slice(-40) }, initial, started, elapsed: now() });
    };
    const load = () => {
        const data = storage.get(SAVE_KEY);
        if (!data?.st?.tab || !data.initial) return false;
        st = data.st;
        initial = data.initial;
        started = !!data.started;
        elapsed = data.elapsed || 0;
        finished = false;
        return true;
    };

    // =================================================================
    // Partidas
    // =================================================================
    const abandonCurrent = () => {
        // Sair de uma partida começada e não vencida quebra a sequência de vitórias.
        if (st && started && !finished) statsFor(String(st.draw)).streak = 0;
        storage.set(STATS_KEY, stats);
    };
    const begin = (state, msg) => {
        st = state;
        started = false; finished = false; paused = false; busy = false;
        elapsed = 0; runningSince = 0;
        document.body.classList.remove("paused");
        ui.pause.hidden = true;
        ui.overlay.hidden = true;
        ui.board.classList.remove("vitoria");
        // Distribuição animada: todas saem do monte.
        lastPos = [];
        const p0 = { x: 0, y: 0 };
        cardEls.forEach((el) => { el.classList.add("instant"); el.classList.remove("up", "flip", "dica"); el.style.left = `${p0.x}px`; el.style.top = `${p0.y}px`; });
        void ui.board.offsetWidth;
        lastPos = cardEls.map(() => ({ x: -1, y: -1 }));
        // As cartas vão para as colunas uma a uma, como na mesa de verdade.
        st.tab.forEach((pile, i) => pile.forEach((c, k) => { cardEls[c.id].style.transitionDelay = `${(k * 7 - (k * (k - 1)) / 2 + i - k) * 22}ms`; }));
        render();
        setTimeout(() => cardEls.forEach((el) => { el.style.transitionDelay = ""; }), 900);
        sound.shuffle();
        renderRecords();
        save();
        if (msg) toast(msg);
    };
    const newGame = () => {
        abandonCurrent();
        const state = E.deal(Number(prefs.draw));
        initial = E.clone(state);
        initial.draw = state.draw;
        begin(state, "Cartas embaralhadas. Boa sorte! 🍀");
    };
    const restart = () => {
        if (!initial) return;
        abandonCurrent();
        const state = { ...E.clone(initial), draw: initial.draw, history: [] };
        begin(state, "Mesma partida, do começo.");
    };

    /** Primeira jogada: começa o relógio e conta a partida nas estatísticas. */
    const markStarted = () => {
        if (started) return;
        started = true;
        statsFor(String(st.draw)).played++;
        storage.set(STATS_KEY, stats);
        renderRecords();
        clockOn();
    };

    const afterChange = () => {
        render();
        if (E.won(st)) { win(); return; }
        save();
    };

    const doMove = (src, dst) => {
        const res = E.move(st, src, dst);
        if (!res) return false;
        markStarted();
        if (dst.to === "found") {
            sound.found(res.cards[0].r);
            const el = cardEls[res.cards[0].id];
            el.classList.remove("chegou"); void el.offsetWidth; el.classList.add("chegou");
        } else sound.place();
        if (res.flipped) setTimeout(() => sound.flip(), 120);
        afterChange();
        return true;
    };
    const doDraw = () => {
        if (busy || finished || paused) return;
        const res = E.drawCards(st);
        if (!res) { toast("O monte e o descarte estão vazios."); return; }
        markStarted();
        if (res.recycled) { sound.recycle(); toast(st.draw === 3 ? "Monte de volta (−20 pontos)" : "Monte de volta (−100 pontos)"); }
        else sound.draw();
        afterChange();
    };
    const doUndo = () => {
        if (busy || finished || paused) return;
        if (!E.undo(st)) return;
        sound.undo();
        clearHint();
        render();
        save();
    };

    // =================================================================
    // Dica e terminar sozinho
    // =================================================================
    let hintTimer = 0;
    const clearHint = () => {
        clearTimeout(hintTimer);
        ui.board.querySelectorAll(".dica").forEach((el) => el.classList.remove("dica"));
    };
    const targetEl = (dst) => {
        const pile = dst.to === "found" ? st.found[dst.i] : st.tab[dst.i];
        return pile.length ? cardEls[pile[pile.length - 1].id] : (dst.to === "found" ? slots.found[dst.i] : slots.tab[dst.i]);
    };
    const showHint = () => {
        if (busy || finished || paused) return;
        clearHint();
        const h = E.hints(st)[0];
        if (h) {
            E.cardsAt(st, h.src).forEach((c) => cardEls[c.id].classList.add("dica"));
            targetEl(h.dst).classList.add("dica");
            const card = E.cardsAt(st, h.src)[0];
            setStatus(`💡 ${E.cardName(card)} → ${h.dst.to === "found" ? "fundação" : `coluna ${h.dst.i + 1}`}.`, "vez");
        } else if (st.stock.length || st.waste.length) {
            (st.stock.length ? cardEls[st.stock[st.stock.length - 1].id] : slots.stock).classList.add("dica");
            setStatus("💡 Sem jogada na mesa: vire o monte.", "vez");
        } else {
            setStatus("Não há mais jogadas. Desfaça algumas jogadas ou comece uma nova partida.", "fim");
            sound.illegal();
            return;
        }
        sound.hint();
        hintTimer = setTimeout(clearHint, 1800);
    };
    const autoFinish = async () => {
        if (busy || finished || !E.canAutoFinish(st)) return;
        busy = true;
        markStarted();
        clearHint();
        setStatus("✨ Terminando sozinho…", "vez");
        render();
        let guard = 3000;
        while (!E.won(st) && guard-- > 0) {
            const step = E.autoStep(st);
            if (!step) break;
            if (step.type === "move" && step.cards) sound.found(step.cards[0].r); else sound.draw();
            render();
            await sleep(step.type === "move" ? 95 : 30);
        }
        busy = false;
        afterChange();
    };

    // =================================================================
    // Vitória
    // =================================================================
    const win = () => {
        finished = true;
        clockOff();
        const ms = elapsed;
        const secs = Math.max(1, Math.round(ms / 1000));
        const bonus = E.timeBonus(secs);
        st.score += bonus;
        const s = statsFor(String(st.draw));
        const news = {};
        s.won++;
        if (s.played < s.won) s.played = s.won;
        s.streak++;
        if (s.streak > s.bestStreak) s.bestStreak = s.streak;
        if (!s.bestTime || ms < s.bestTime) { s.bestTime = ms; news.time = true; }
        if (!s.bestMoves || st.moves < s.bestMoves) { s.bestMoves = st.moves; news.moves = true; }
        if (st.score > s.bestScore) { s.bestScore = st.score; news.score = true; }
        window.DinoRanking?.score("paciencia", String(st.draw) === "3" ? "Virar 3 cartas" : "Virar 1 carta", st.score);
        storage.set(STATS_KEY, stats);
        storage.del(SAVE_KEY);
        renderRecords();
        render();
        ui.board.classList.add("vitoria");
        sound.win();
        confetti();
        setStatus("🏆 Você venceu! Todas as cartas nas fundações.", "fim");
        const cell = (v, label, isNew) => `<div><strong>${v}</strong><span>${label}</span>${isNew ? "<em>novo recorde!</em>" : ""}</div>`;
        ui.overlayIcon.textContent = "🏆";
        ui.overlayTitle.textContent = "Você venceu!";
        ui.overlayText.textContent = bonus ? `Bônus de tempo: +${bonus} pontos. ${s.streak > 1 ? `${s.streak} vitórias seguidas! 🔥` : ""}` : (s.streak > 1 ? `${s.streak} vitórias seguidas! 🔥` : "Parabéns!");
        ui.overlayStats.innerHTML = cell(fmtTime(ms), "tempo", news.time) + cell(st.moves, "jogadas", news.moves) + cell(st.score, "pontos", news.score);
        setTimeout(() => { if (finished) ui.overlay.hidden = false; }, 1100);
    };
    function confetti() {
        const box = $("confetti");
        const colors = ["#f6d896", "#8fe08a", "#5294fa", "#ff7a9c", "#fff"];
        box.innerHTML = Array.from({ length: 90 }, () => {
            const left = Math.random() * 100;
            const dur = 2.2 + Math.random() * 1.8;
            return `<span style="left:${left}%;background:${colors[Math.floor(Math.random() * colors.length)]};
                --drift:${(Math.random() - 0.5) * 200}px;--spin:${Math.random() * 900}deg;
                animation-duration:${dur}s;animation-delay:${Math.random() * 0.6}s"></span>`;
        }).join("");
        setTimeout(() => (box.innerHTML = ""), 4800);
    }

    // =================================================================
    // Pausa
    // =================================================================
    const setPaused = (on) => {
        if (finished || !st) return;
        if (on && !started) return;
        paused = on;
        if (on) clockOff(); else clockOn();
        document.body.classList.toggle("paused", on);
        renderHud();
        ui.pause.hidden = !on;
        ui.btnPause.textContent = on ? "▶" : "⏸";
        ui.btnPause.title = on ? "Continuar (P)" : "Pausar (P)";
        save();
    };
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) { if (started && !finished && !paused) setPaused(true); else clockOff(); save(); }
    });
    window.addEventListener("pagehide", save);

    // =================================================================
    // Tocar e arrastar
    // =================================================================
    /** Onde a carta está: origem de movimento ou null (carta que não pode ser pega). */
    const locate = (id) => {
        if (st.waste.length && st.waste[st.waste.length - 1].id === id) return { from: "waste" };
        for (let i = 0; i < 4; i++) { const p = st.found[i]; if (p.length && p[p.length - 1].id === id) return { from: "found", i }; }
        for (let i = 0; i < 7; i++) {
            const k = st.tab[i].findIndex((c) => c.id === id);
            if (k >= 0) return st.tab[i][k].up ? { from: "tab", i, k } : null;
        }
        if (st.stock.some((c) => c.id === id)) return { from: "stock" };
        return null;
    };
    /** Destino embaixo do ponto (coordenadas da mesa). */
    const dropTarget = (x, y, src) => {
        const { cw, ch, gap, y0 } = geo;
        const col = Math.floor((x + gap / 2) / (cw + gap));
        if (col < 0 || col > 6) return null;
        if (y < y0 - gap / 2) {
            if (col >= 3) return { to: "found", i: col - 3 };
            return null;
        }
        // Coluna: aceita também perto dela (o dedo cobre a carta).
        return { to: "tab", i: col };
    };

    let drag = null;
    ui.board.addEventListener("pointerdown", (e) => {
        if (busy || finished || paused || !st || e.button > 0) return;
        sound.ensure();
        clearHint();
        if (e.target.closest(".slot.stock")) { doDraw(); return; }
        const el = e.target.closest(".pc");
        if (!el) return;
        const id = Number(el.dataset.id);
        const src = locate(id);
        if (!src) return;
        if (src.from === "stock") { doDraw(); return; }
        const cards = E.cardsAt(st, src);
        const els = cards.map((c) => cardEls[c.id]);
        const rect = ui.board.getBoundingClientRect();
        drag = {
            src, els, id: e.pointerId, x0: e.clientX, y0: e.clientY, moving: false,
            starts: els.map((c) => ({ x: parseFloat(c.style.left), y: parseFloat(c.style.top) })),
            grabX: e.clientX - rect.left - parseFloat(el.style.left), grabY: e.clientY - rect.top - parseFloat(el.style.top),
        };
        el.setPointerCapture?.(e.pointerId);
    });
    ui.board.addEventListener("pointermove", (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
        if (!drag.moving && Math.hypot(dx, dy) < 6) return;
        if (!drag.moving) {
            drag.moving = true;
            drag.els.forEach((el, j) => { el.classList.add("dragging"); el.style.zIndex = String(1000 + j); });
        }
        drag.els.forEach((el, j) => { el.style.left = `${drag.starts[j].x + dx}px`; el.style.top = `${drag.starts[j].y + dy}px`; });
        // Destaca o destino válido.
        const cx = drag.starts[0].x + dx + geo.cw / 2, cy = drag.starts[0].y + dy + geo.ch / 3;
        const dst = dropTarget(cx, cy, drag.src);
        const ok = dst && E.canMove(st, drag.src, dst);
        ui.board.querySelectorAll(".slot.alvo").forEach((s) => s.classList.remove("alvo"));
        if (ok) (dst.to === "found" ? slots.found[dst.i] : slots.tab[dst.i]).classList.add("alvo");
    });
    const endDrag = (e, cancel = false) => {
        if (!drag || e.pointerId !== drag.id) return;
        const d = drag;
        drag = null;
        ui.board.querySelectorAll(".slot.alvo").forEach((s) => s.classList.remove("alvo"));
        d.els.forEach((el) => el.classList.remove("dragging"));
        if (cancel) { render(); return; }
        if (d.moving) {
            const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
            const dst = dropTarget(d.starts[0].x + dx + geo.cw / 2, d.starts[0].y + dy + geo.ch / 3, d.src);
            if (dst && doMove(d.src, dst)) return;
            const samePile = dst && dst.to === "tab" && d.src.from === "tab" && dst.i === d.src.i;
            if (dst && !samePile) sound.illegal();
            render(); // volta para o lugar com animação
            return;
        }
        // Toque: leva para o melhor lugar.
        const dst = E.bestTarget(st, d.src);
        if (dst && doMove(d.src, dst)) return;
        sound.illegal();
        d.els.forEach((el) => { el.classList.remove("erro"); void el.offsetWidth; el.classList.add("erro"); });
    };
    ui.board.addEventListener("pointerup", (e) => endDrag(e));
    ui.board.addEventListener("pointercancel", (e) => endDrag(e, true));
    ui.board.addEventListener("animationend", (e) => e.target.classList?.remove("erro", "flip"));

    // =================================================================
    // Botões, opções e teclado
    // =================================================================
    ui.btnNew.addEventListener("click", newGame);
    ui.btnRestart.addEventListener("click", restart);
    ui.btnUndo.addEventListener("click", doUndo);
    ui.btnHint.addEventListener("click", showHint);
    ui.btnAuto.addEventListener("click", autoFinish);
    ui.btnPause.addEventListener("click", () => setPaused(!paused));
    ui.btnResume.addEventListener("click", () => setPaused(false));
    ui.overlayNew.addEventListener("click", newGame);
    ui.overlayClose.addEventListener("click", () => { ui.overlay.hidden = true; ui.board.classList.remove("vitoria"); });
    const updateSoundBtn = () => { ui.btnSound.textContent = sound.enabled ? "🔊" : "🔇"; };
    const toggleSound = () => { sound.enabled = !sound.enabled; storage.set(SOUND_KEY, sound.enabled); updateSoundBtn(); };
    ui.btnSound.addEventListener("click", toggleSound);

    const savePrefs = () => storage.set(PREFS_KEY, prefs);
    ui.draw.addEventListener("change", () => {
        prefs.draw = ui.draw.value;
        savePrefs();
        renderRecords();
        if (!started || finished) newGame();
        else toast(`Virando ${prefs.draw === "3" ? "3 cartas" : "1 carta"} a partir da próxima partida.`);
    });
    ui.mesa.addEventListener("change", () => { prefs.mesa = ui.mesa.value; document.body.dataset.mesa = prefs.mesa; savePrefs(); });
    ui.verso.addEventListener("change", () => { prefs.verso = ui.verso.value; document.body.dataset.verso = prefs.verso; savePrefs(); });

    window.addEventListener("keydown", (e) => {
        if (e.target.closest?.("select, input, textarea") || e.altKey) return;
        const k = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); doUndo(); return; }
        if (e.ctrlKey || e.metaKey) return;
        if (k === " " || k === "d") { e.preventDefault(); doDraw(); }
        else if (k === "u") doUndo();
        else if (k === "h") showHint();
        else if (k === "a") autoFinish();
        else if (k === "p") setPaused(!paused);
        else if (k === "n") newGame();
        else if (k === "m") toggleSound();
        else if (k === "escape") { if (!ui.overlay.hidden) ui.overlay.hidden = true; else if (paused) setPaused(false); }
    });

    let resizeRaf = 0;
    new ResizeObserver(() => {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = requestAnimationFrame(() => { measure(); render({ instant: true }); });
    }).observe(ui.table);
    window.addEventListener("resize", () => { measure(); render({ instant: true }); });

    // =================================================================
    // Início
    // =================================================================
    ui.draw.value = prefs.draw;
    ui.mesa.value = prefs.mesa;
    ui.verso.value = prefs.verso;
    document.body.dataset.mesa = ui.mesa.value;
    document.body.dataset.verso = ui.verso.value;
    updateSoundBtn();
    buildBoard();
    measure();
    if (load()) {
        render({ instant: true });
        renderRecords();
        if (started) setPaused(true);
    } else newGame();
})();
