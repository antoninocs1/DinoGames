/* =====================================================================
   Xadrez — interface: tabuleiro, computador, relógio, online e link
   As regras e a IA ficam em engine.js; os desenhos das peças em pieces.js.
   ===================================================================== */
(() => {
    "use strict";
    const E = window.XadrezEngine;
    const P = window.XadrezPieces;
    const $ = (id) => document.getElementById(id);
    const VERSION = (document.currentScript?.src.match(/[?&]v=([\w.]+)/) || [])[1] || "";
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    const KEYS = { prefs: "dinogames-xadrez-prefs", game: "dinogames-xadrez-jogo", link: "dinogames-xadrez-link", score: "dinogames-xadrez-placar", puzzles: "dinogames-xadrez-desafios", sound: "dinogames-xadrez-sound" };
    const storage = {
        get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
        set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* indisponível */ } },
        del(key) { try { localStorage.removeItem(key); } catch { /* indisponível */ } },
    };
    const LEVEL_NAMES = { iniciante: "Iniciante", facil: "Fácil", medio: "Médio", dificil: "Difícil", mestre: "Mestre" };
    const COLOR_NAME = { w: "brancas", b: "pretas" };
    const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
    // Notação em português: R rei, D dama, T torre, B bispo, C cavalo.
    const PT = { K: "R", Q: "D", R: "T", N: "C", B: "B" };
    const sanPt = (san) => san.replace(/[KQRN]/g, (c) => PT[c]);
    const ptToEn = (text) => text.replace(/^([RDTC])/, (c) => ({ R: "K", D: "Q", T: "R", C: "N" })[c]).replace(/=([DTCB])/i, (m, c) => "=" + ({ D: "Q", T: "R", C: "N", B: "B" })[c.toUpperCase()]);

    // =================================================================
    // Som (Web Audio, sem arquivos)
    // =================================================================
    const audio = {
        ctx: null,
        enabled: storage.get(KEYS.sound) !== false,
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
        knock(freq = 2400, gain = 0.4, delay = 0) {
            const ctx = this.ensure();
            if (!ctx || !this.enabled) return;
            const t = ctx.currentTime + delay;
            const len = Math.ceil(ctx.sampleRate * 0.06);
            const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 6);
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            const f = ctx.createBiquadFilter();
            f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 2.5;
            const g = ctx.createGain(); g.gain.value = gain;
            src.connect(f).connect(g).connect(ctx.destination);
            src.start(t);
        },
        move() { this.knock(1900, 0.45); this.tone(150, 0.06, { type: "triangle", gain: 0.08 }); },
        capture() { this.knock(2600, 0.55); this.knock(1500, 0.35, 0.05); this.tone(120, 0.1, { type: "triangle", gain: 0.1 }); },
        castle() { this.move(); setTimeout(() => this.move(), 110); },
        check() { this.tone(880, 0.12, { type: "triangle", gain: 0.06 }); this.tone(1175, 0.16, { type: "triangle", gain: 0.05, delay: 0.09 }); },
        promote() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, { type: "triangle", gain: 0.06, delay: i * 0.06 })); },
        illegal() { this.tone(150, 0.16, { type: "square", gain: 0.03, slide: -40 }); },
        hint() { this.tone(1046, 0.18, { gain: 0.05 }); this.tone(1568, 0.25, { gain: 0.04, delay: 0.1 }); },
        start() { [392, 523, 659].forEach((f, i) => this.tone(f, 0.18, { type: "triangle", gain: 0.06, delay: i * 0.07 })); },
        tick() { this.tone(1200, 0.03, { type: "triangle", gain: 0.035 }); },
        win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.3, { type: "triangle", gain: 0.1, delay: i * 0.11 })); },
        lose() { [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.38, { type: "sawtooth", gain: 0.035, delay: i * 0.17 })); },
        draw() { [440, 440, 392].forEach((f, i) => this.tone(f, 0.25, { type: "triangle", gain: 0.07, delay: i * 0.16 })); },
    };

    // =================================================================
    // Estado
    // =================================================================
    const ui = {
        board: $("board"), frame: document.querySelector(".board-frame"), status: $("status"), moves: $("moves"), score: $("score"),
        scoreLevel: $("score-level"), stripTop: $("strip-top"), stripBottom: $("strip-bottom"),
        overlay: $("overlay"), overlayIcon: $("overlay-icon"), overlayTitle: $("overlay-title"), overlayText: $("overlay-text"),
        promo: $("promo"), promoOptions: $("promo-options"),
        mode: $("mode"), level: $("level"), color: $("color"), clock: $("clock"), theme: $("board-theme"), pieces: $("piece-style"),
        undo: $("btn-undo"), hint: $("btn-hint"), resign: $("btn-resign"), sound: $("btn-sound"),
        navFirst: $("nav-first"), navPrev: $("nav-prev"), navNext: $("nav-next"), navLast: $("nav-last"),
        moveInput: $("move-input"), gameTime: $("game-time"),
        onlineStart: $("online-start"), onlineInfo: $("online-info"), onlineActions: $("online-actions"), joinCode: $("join-code"),
        btnDraw: $("btn-draw"), btnRematch: $("btn-rematch"),
        share: $("btn-share"), copyLink: $("btn-copy-link"), linkInfo: $("link-info"), pasteLink: $("paste-link"),
    };
    const prefs = Object.assign({ mode: "cpu", level: "medio", color: "w", clock: "0", theme: "madeira", pieces: "3d" }, storage.get(KEYS.prefs) || {});
    const scoreTable = storage.get(KEYS.score) || {};

    let game = null;        // { start, moves: [lance], states: [posição], keys: [chave], result }
    let myColor = "w";      // cor de quem está neste aparelho (cpu, online, link); no "2 jogadores" não importa
    let flipped = false;
    let viewIdx = 0;        // posição mostrada (game.states.length - 1 = atual)
    let liveIds = [];       // id da peça em cada casa (para animar)
    let nextId = 1;
    let selected = null;
    let hint = null;
    let thinking = false;
    let aiToken = 0;
    let promoPending = null;
    let clock = null;       // { w, b, inc, running: "w"|"b"|null, since }
    let linkShared = false; // no link: o último lance já foi enviado
    // Tempo usado (mesmo sem relógio): cada lance guarda quanto levou (ms); a vez atual conta desde turnStart.
    // No link não há tempo: entre um WhatsApp e outro podem passar horas.
    let turnStart = performance.now();
    let hiddenAt = 0;
    const timed = () => prefs.mode !== "link" && prefs.mode !== "desafio";
    const turnRunning = () => !!game && !game.result && timed() && (prefs.mode !== "online" || net.ready);
    const turnMs = () => (turnRunning() ? Math.max(0, performance.now() - turnStart) : 0);
    const usedMs = (c) => game.moves.reduce((s, m) => s + (m.color === c ? m.ms || 0 : 0), 0) + (cur().turn === c ? turnMs() : 0);
    const fmtUp = (ms) => {
        const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, "0");
        return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
    };
    const cur = () => game.states[game.states.length - 1];
    const live = () => viewIdx === game.states.length - 1;
    const shown = () => game.states[viewIdx];

    // =================================================================
    // Computador (Web Worker quando possível)
    // =================================================================
    let worker = null;
    const pending = new Map();
    let reqId = 0;
    try {
        worker = new Worker(`engine.js${VERSION ? `?v=${VERSION}` : ""}`);
        worker.onmessage = (e) => { const done = pending.get(e.data.id); pending.delete(e.data.id); done?.(e.data.move, e.data); };
        worker.onerror = (e) => {
            e.preventDefault?.();
            worker = null;
            const waiting = [...pending.values()];
            pending.clear();
            waiting.forEach((job) => job.fallback());
        };
    } catch { worker = null; }
    const think = (st, level, history) => new Promise((resolve) => {
        const fen = E.toFen(st);
        const fallback = () => setTimeout(() => { const m = E.bestMove(E.parseFen(fen), level, history); resolve(m ? E.uciOf(m) : null); }, 30);
        if (!worker) return fallback();
        const id = ++reqId;
        const done = (m) => resolve(m);
        done.fallback = fallback;
        pending.set(id, done);
        worker.postMessage({ id, fen, level, history });
    });
    /** Análise de uma posição: { move (uci), score (centipeões do lado de quem joga) }. */
    const analyzeReq = (st, history) => new Promise((resolve) => {
        const fen = E.toFen(st);
        const fallback = () => setTimeout(() => resolve(E.analyze(E.parseFen(fen), 250, history)), 0);
        if (!worker) return fallback();
        const id = ++reqId;
        const done = (move, data) => resolve({ move: data?.move ?? move, score: data?.score ?? 0 });
        done.fallback = fallback;
        pending.set(id, done);
        worker.postMessage({ id, fen, history, analyze: true, timeMs: 280 });
    });

    // =================================================================
    // Partida
    // =================================================================
    const freshIds = (st) => { nextId = 1; return st.board.map((p) => (p ? nextId++ : 0)); };
    const parseClock = (v) => {
        const m = /^(\d+)\+(\d+)$/.exec(String(v));
        return m && Number(m[1]) ? { w: Number(m[1]) * 60000, b: Number(m[1]) * 60000, inc: Number(m[2]) * 1000, running: null, since: 0 } : null;
    };

    /** Começa uma partida (a partir do FEN e, se houver, de uma lista de lances em UCI). */
    function setupGame(startFen = E.START, ucis = [], opts = {}) {
        aiToken++;
        thinking = false;
        const st0 = E.parseFen(startFen);
        game = { start: startFen, moves: [], states: [st0], keys: [E.posKey(st0)], result: null };
        headerStop = 0;
        for (let i = 0; i < ucis.length; i++) {
            const m = E.parseMove(cur(), ucis[i]);
            if (!m) break;
            pushMove(m);
            const ms = opts.times?.[i];
            if (ms != null) game.moves[i].ms = ms;
        }
        turnStart = performance.now() - (opts.turnElapsed || 0);
        viewIdx = game.states.length - 1;
        liveIds = freshIds(cur());
        selected = null; hint = null; promoPending = null;
        marks.arrows = []; marks.circles = []; pendingCaps.length = 0;
        ui.promo.hidden = true;
        ui.overlay.hidden = true;
        clock = opts.clock === undefined ? parseClock(prefs.clock) : opts.clock;
        const st = E.status(cur(), game.keys);
        if (st.over && !game.result) game.result = { result: st.result, reason: st.reason };
        buildBoard(true);
        render();
    }

    /** Acrescenta o lance à partida (sem desenhar). */
    function pushMove(m) {
        const before = cur();
        const legal = E.legalMoves(before);
        const san = E.toSan(before, m, legal);
        const after = E.makeMove(before, m);
        game.moves.push({ ...m, san, uci: E.uciOf(m), color: before.turn });
        game.states.push(after);
        game.keys.push(E.posKey(after));
        return after;
    }

    const humanCanMove = () => {
        if (!game || game.result || thinking || promoPending || !live()) return false;
        const turn = cur().turn;
        if (prefs.mode === "two") return true;
        if (prefs.mode === "online") return net.ready && turn === myColor;
        if (prefs.mode === "desafio") return turn === myColor && !puzzle.locked;
        return turn === myColor;
    };

    /** Joga o lance (vindo do tabuleiro, do computador, do servidor ou digitado). */
    function playMove(m, { by = "human", remote = false, ms = null } = {}) {
        const spent = ms ?? turnMs();
        const before = cur();
        const mover = before.turn;
        // Relógio: desconta o tempo de quem jogou e soma o incremento.
        if (clock && prefs.mode !== "online") {
            if (clock.running === mover) clock[mover] = Math.max(0, clock[mover] - (performance.now() - clock.since));
            if (game.moves.length) clock[mover] += clock.inc;
            clock.running = E.other(mover);
            clock.since = performance.now();
        }
        // Efeitos: a peça capturada voa até a faixa de quem capturou (só com o tabuleiro no lance atual).
        const wasLive = live() && !reduceMotion;
        const capSq = m.captured ? (m.flag === "ep" ? m.to + (mover === "w" ? 8 : -8) : m.to) : -1;
        const capEl = wasLive && capSq >= 0 ? pieceEl(liveIds[capSq]) : null;
        const capRect = capEl ? cellEl(capSq)?.getBoundingClientRect() : null;
        // Ids: a peça que anda leva o id junto (a animação usa isso).
        const ids = liveIds.slice();
        ids[m.to] = ids[m.from];
        ids[m.from] = 0;
        if (m.flag === "ep") ids[m.to + (mover === "w" ? 8 : -8)] = 0;
        if (m.flag === "K") { ids[m.to - 1] = ids[m.to + 1]; ids[m.to + 1] = 0; }
        if (m.flag === "Q") { ids[m.to + 1] = ids[m.to - 2]; ids[m.to - 2] = 0; }
        liveIds = ids;
        if (wasLive) {
            liftPiece(ids[m.to], justDropped ? "pousou" : "andando");
            if (m.flag === "K") liftPiece(ids[m.to - 1], "andando depois");
            if (m.flag === "Q") liftPiece(ids[m.to + 1], "andando depois");
            capEl?.classList.add("levado");
        }
        marks.arrows = []; marks.circles = [];
        const after = pushMove(m);
        if (timed()) game.moves[game.moves.length - 1].ms = spent;
        turnStart = performance.now();
        viewIdx = game.states.length - 1;
        selected = null; hint = null;
        const st = E.status(after, game.keys);
        if (m.promo) { audio.promote(); promotedId = ids[m.to]; }
        else if (m.flag === "K" || m.flag === "Q") audio.castle();
        else if (m.captured) audio.capture();
        else audio.move();
        if (st.check && !st.over) setTimeout(() => audio.check(), 120);
        if (prefs.mode === "link" && by === "human") { linkShared = false; }
        fx(m, st, mover);
        if (prefs.mode === "desafio" && by === "human") puzzleMove(after, st);
        if (st.over) finish(st.result, st.reason);
        render();
        if (capRect) flyCapture(m.captured, capRect, mover);
        save();
        if (prefs.mode === "online" && by === "human" && !remote) net.send({ type: "move", uci: E.uciOf(m) });
        if (!game.result) maybeComputer();
    }
    let promotedId = 0;

    async function maybeComputer() {
        if (prefs.mode !== "cpu" || game.result || cur().turn === myColor) return;
        const token = ++aiToken;
        thinking = true;
        render();
        const t0 = performance.now();
        const uci = await think(cur(), prefs.level, game.keys.slice(-12));
        const wait = 450 - (performance.now() - t0);
        if (wait > 0) await sleep(wait);
        if (token !== aiToken) return;
        thinking = false;
        const m = uci && E.parseMove(cur(), uci);
        if (m) playMove(m, { by: "cpu" }); else render();
    }

    function finish(result, reason) {
        if (game.result) return;
        game.result = { result, reason };
        if (clock) { clock.running = null; }
        headerStop = performance.now();
        if (prefs.mode === "desafio") { puzzleSolved(); return; }
        const winner = result === "1-0" ? "w" : result === "0-1" ? "b" : null;
        let icon = "🤝", title = "Empate", text = `Empate por ${reason}.`;
        if (winner) {
            const mine = prefs.mode !== "two" && winner === myColor;
            const lost = prefs.mode !== "two" && winner !== myColor;
            icon = mine ? "🏆" : lost ? "😔" : "👑";
            title = mine ? "Você venceu!" : lost ? (prefs.mode === "cpu" ? "O computador venceu" : "Você perdeu") : `${cap1(COLOR_NAME[winner])} vencem!`;
            text = `${cap1(COLOR_NAME[winner])} vencem por ${reason}.`;
            if (mine) { audio.win(); confetti(); } else if (lost) audio.lose(); else { audio.win(); confetti(); }
        } else audio.draw();
        if (prefs.mode !== "two") {
            const board = prefs.mode === "cpu" ? `Nível ${LEVEL_NAMES[prefs.level]}` : prefs.mode === "online" ? "Online" : "Por link";
            window.DinoRanking?.result("xadrez", board, !winner ? "e" : winner === myColor ? "v" : "d");
        }
        if (prefs.mode === "cpu") {
            const s = (scoreTable[prefs.level] ||= { v: 0, e: 0, d: 0 });
            if (!winner) s.e++; else if (winner === myColor) s.v++; else s.d++;
            storage.set(KEYS.score, scoreTable);
        }
        ui.overlayIcon.textContent = icon;
        ui.overlayTitle.textContent = title;
        const total = game.moves.reduce((s, m) => s + (m.ms || 0), 0);
        const times = timed() && total ? ` Duração: ${fmtUp(total)} (brancas ${fmtUp(usedMs("w"))}, pretas ${fmtUp(usedMs("b"))}).` : "";
        ui.overlayText.textContent = `${text} (${result})${times}`;
        setTimeout(() => { if (game.result) ui.overlay.hidden = false; }, reason === "xeque-mate" && !reduceMotion ? 2300 : 700); // dá tempo de ver o mate
    }

    function newGame() {
        if (prefs.mode === "desafio") { loadPuzzle(puzzle.solved ? puzzle.idx + 1 : puzzle.idx); return; }
        if (prefs.mode === "online") {
            // Online: a nova partida é a revanche (cores trocadas) na mesma sala.
            if (net.code && game?.result) { net.send({ type: "rematch" }); toast("Revanche pedida. Começa quando o adversário aceitar."); }
            else if (net.code) toast("A partida online está em andamento. Para sair, toque em Sair.");
            else setupGame(E.START, [], { clock: null });
            return;
        }
        myColor = prefs.color === "r" ? (Math.random() < 0.5 ? "w" : "b") : prefs.color;
        if (prefs.mode === "two") myColor = "w";
        flipped = prefs.mode !== "two" && myColor === "b";
        linkShared = false;
        setupGame(E.START, [], { clock: prefs.mode === "link" ? null : parseClock(prefs.clock) });
        audio.start();
        if (prefs.mode === "cpu") toast(myColor === "w" ? "Você joga com as brancas e começa." : "Você joga com as pretas. O computador começa.");
        if (prefs.mode === "link") toast(myColor === "w" ? "Faça o 1º lance e toque em 📤 Enviar lance." : "Toque em 📤 Enviar convite: o amigo joga com as brancas.");
        save();
        maybeComputer();
    }

    function undo() {
        if (!game || thinking && prefs.mode !== "cpu") return;
        if (prefs.mode === "online") return;
        if (prefs.mode === "desafio") { loadPuzzle(puzzle.idx); return; }
        if (prefs.mode === "link" && (linkShared || cur().turn === myColor)) { toast("No link, só dá para desfazer o seu lance antes de enviar."); return; }
        if (!game.moves.length) return;
        aiToken++;
        thinking = false;
        let n = 1;
        if (prefs.mode === "cpu") {
            // Volta até a vez do jogador (o seu lance e a resposta do computador).
            n = cur().turn === myColor ? 2 : 1;
            if (n > game.moves.length) n = game.moves.length;
        }
        const ucis = game.moves.slice(0, game.moves.length - n).map((m) => m.uci);
        const keepClock = clock;
        setupGame(game.start, ucis, { clock: keepClock, times: game.moves.map((m) => m.ms) });
        if (clock) { clock.running = game.moves.length ? cur().turn : null; clock.since = performance.now(); }
        save();
        maybeComputer();
    }

    async function showHint() {
        if (!humanCanMove()) return;
        if (prefs.mode === "desafio") { puzzleHint(); return; }
        const token = aiToken;
        ui.hint.disabled = true;
        setStatus("💡 Procurando o melhor lance…", "pensando");
        // A dica é sempre pelo menos tão forte quanto o computador escolhido.
        const uci = await think(cur(), prefs.mode === "cpu" && prefs.level === "mestre" ? "dicaMestre" : "dica", game.keys.slice(-12));
        ui.hint.disabled = false;
        if (token !== aiToken || !uci) return;
        const m = E.parseMove(cur(), uci);
        if (!m) return;
        hint = { from: m.from, to: m.to };
        audio.hint();
        setStatus(`💡 Sugestão: ${sanPt(E.toSan(cur(), m))}`, "pensando");
        renderCells();
        setTimeout(() => { if (hint && hint.from === m.from) { hint = null; renderCells(); } }, 3500);
    }

    function resign() {
        if (!game || game.result || !game.moves.length && prefs.mode !== "online") return;
        if (!confirm("Desistir desta partida?")) return;
        if (prefs.mode === "online") { net.send({ type: "resign" }); return; }
        const loser = prefs.mode === "two" ? cur().turn : myColor;
        finish(loser === "w" ? "0-1" : "1-0", `desistência das ${COLOR_NAME[loser]}`);
        render();
        save();
    }

    // =================================================================
    // Relógio
    // =================================================================
    const timeLeft = (c) => {
        if (!clock) return 0;
        let t = clock[c];
        if (clock.running === c && !game.result) t -= performance.now() - clock.since;
        return Math.max(0, t);
    };
    const fmtClock = (ms) => {
        const s = Math.ceil(ms / 1000);
        if (ms < 10000) return `0:${(ms / 1000).toFixed(1).padStart(4, "0")}`;
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    };
    let lastTickSec = -1;
    setInterval(() => {
        if (!game) return;
        document.querySelectorAll(".clock.up[data-up]").forEach((el) => { el.textContent = `⏱ ${fmtUp(usedMs(el.dataset.up))}`; });
        document.querySelectorAll("[data-lap]").forEach((el) => { el.textContent = lapText(el.dataset.lap); });
        ui.gameTime.textContent = gameTimeText();
        if (!clock) return;
        ["w", "b"].forEach((c) => {
            const el = document.querySelector(`.clock[data-c="${c}"]`);
            if (!el) return;
            const t = timeLeft(c);
            el.textContent = fmtClock(t);
            el.classList.toggle("pouco", t < 20000 && clock.running === c && !game.result);
        });
        if (game.result || !clock.running) return;
        const c = clock.running;
        const t = timeLeft(c);
        const sec = Math.ceil(t / 1000);
        if (t < 10000 && sec !== lastTickSec && (prefs.mode !== "cpu" || c === myColor)) { lastTickSec = sec; audio.tick(); }
        if (t <= 0 && prefs.mode !== "online") {
            // Tempo esgotado: perde, a não ser que o adversário não tenha como dar mate.
            const winner = E.other(c);
            const winnerPieces = cur().board.filter((p) => p && E.colorOf(p) === winner && p.toLowerCase() !== "k");
            const cantMate = !winnerPieces.length || (winnerPieces.length === 1 && "bnBN".includes(winnerPieces[0]));
            clock[c] = 0;
            aiToken++;
            thinking = false;
            if (cantMate) finish("1/2-1/2", "tempo esgotado sem material para mate");
            else finish(winner === "w" ? "1-0" : "0-1", `tempo esgotado das ${COLOR_NAME[c]}`);
            render();
            save();
        }
    }, 100);

    // =================================================================
    // Desenho
    // =================================================================
    const view = (sq) => (flipped ? 63 - sq : sq);
    function buildBoard(resetPieces = false) {
        const cells = [];
        for (let v = 0; v < 64; v++) {
            const sq = flipped ? 63 - v : v;
            const r = sq >> 3, f = sq & 7;
            const cell = document.createElement("div");
            cell.className = `cell ${(r + f) % 2 ? "dark" : "light"}`;
            cell.dataset.sq = sq;
            cell.setAttribute("role", "gridcell");
            cell.setAttribute("aria-label", E.sqName(sq));
            if (v % 8 === 0) cell.insertAdjacentHTML("beforeend", `<span class="coord rank">${8 - r}</span>`);
            if (v >= 56) cell.insertAdjacentHTML("beforeend", `<span class="coord file">${E.FILES[f]}</span>`);
            cells.push(cell);
        }
        let layer = ui.board.querySelector(".pieces");
        if (!layer || resetPieces) { layer = document.createElement("div"); layer.className = "pieces"; }
        arrowLayer = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        arrowLayer.setAttribute("class", "setas");
        arrowLayer.setAttribute("viewBox", "0 0 8 8");
        arrowLayer.setAttribute("aria-hidden", "true");
        ui.board.replaceChildren(...cells, layer, arrowLayer);
    }
    const cellEl = (sq) => ui.board.querySelector(`.cell[data-sq="${sq}"]`);
    const pieceEl = (id) => (id ? ui.board.querySelector(`.piece[data-id="${id}"]`) : null);
    let arrowLayer = null;
    /** Levanta a peça enquanto anda e assenta com um quique (no roque a torre vai logo depois do rei). */
    function liftPiece(id, cls) {
        const el = pieceEl(id);
        if (!el) return;
        const list = cls.split(" ");
        el.classList.remove("andando", "pousou", "depois");
        void el.offsetWidth;
        el.classList.add(...list);
        setTimeout(() => el.classList.remove(...list), 650);
    }
    let justDropped = false;
    const placeEl = (el, sq) => { const v = view(sq); el.style.transform = `translate(${(v % 8) * 100}%, ${(v >> 3) * 100}%)`; };

    let shownMode = "live";
    function renderPieces() {
        const layer = ui.board.querySelector(".pieces");
        const st = shown();
        // Revendo um lance antigo: desenha sem animação (ids próprios).
        const mode = live() ? "live" : `v${viewIdx}`;
        let ids = liveIds;
        if (mode !== "live") ids = st.board.map((p, i) => (p ? `v${i}` : 0));
        if (mode !== shownMode) { layer.innerHTML = ""; shownMode = mode; }
        const present = new Set();
        for (let sq = 0; sq < 64; sq++) {
            const p = st.board[sq];
            if (!p) continue;
            const id = String(ids[sq]);
            present.add(id);
            let el = layer.querySelector(`.piece[data-id="${id}"]`);
            if (!el) {
                el = document.createElement("div");
                el.className = "piece instant";
                el.dataset.id = id;
                placeEl(el, sq);
                layer.appendChild(el);
                void el.offsetWidth;
                el.classList.remove("instant");
            }
            if (el.dataset.p !== p) {
                el.innerHTML = P.svgFor(p);
                el.dataset.p = p;
                el.setAttribute("aria-label", `${P.NAMES[p.toLowerCase()]} ${E.colorOf(p) === "w" ? "branco" : "preto"} em ${E.sqName(sq)}`);
            }
            if (Number(id) === promotedId && promotedId) {
                promotedId = 0;
                if (!reduceMotion) {
                    el.insertAdjacentHTML("beforeend", `<span class="fantasma">${P.svgFor(E.colorOf(p) === "w" ? "P" : "p")}</span>`);
                    el.classList.add("promovida");
                    const at = sq;
                    setTimeout(() => fxAt(at, "coroa", "<i></i><b></b>", 1400), 230);
                    setTimeout(() => { el.classList.remove("promovida"); el.querySelector(".fantasma")?.remove(); }, 1150);
                }
            }
            placeEl(el, sq);
        }
        layer.querySelectorAll(".piece").forEach((el) => {
            if (present.has(el.dataset.id) || el.classList.contains("saindo")) return;
            el.classList.add("saindo");
            el.dataset.id = "";
            setTimeout(() => el.remove(), 380);
        });
    }

    const targetsOf = (sq) => (selected === null ? [] : E.legalMoves(cur()).filter((m) => m.from === sq));
    function renderCells() {
        const st = shown();
        const classes = ["sel", "alvo", "cap", "ultimo", "pode", "xeque", "dica-de", "dica-para"];
        ui.board.querySelectorAll(".cell").forEach((c) => c.classList.remove(...classes));
        const add = (sq, cls) => cellEl(sq)?.classList.add(cls);
        const last = game.moves[viewIdx - 1];
        if (last) { add(last.from, "ultimo"); add(last.to, "ultimo"); }
        if (E.inCheck(st)) add(st.board.indexOf(st.turn === "w" ? "K" : "k"), "xeque");
        if (humanCanMove()) {
            const legal = E.legalMoves(cur());
            new Set(legal.map((m) => m.from)).forEach((sq) => add(sq, "pode"));
            if (selected !== null) {
                add(selected, "sel");
                legal.filter((m) => m.from === selected).forEach((m) => { add(m.to, "alvo"); if (m.captured) add(m.to, "cap"); });
            }
        }
        if (hint) { add(hint.from, "dica-de"); add(hint.to, "dica-para"); }
        // Iniciante e Fácil: avisa da peça sua que está atacada e sem defesa suficiente.
        ui.board.querySelectorAll(".perigo-badge").forEach((b) => b.remove());
        if (dangerOn()) hangingSquares(cur(), cur().turn).forEach((sq) => {
            const c = cellEl(sq);
            c?.insertAdjacentHTML("beforeend", `<span class="perigo-badge" title="Cuidado: esta peça pode ser capturada">!</span>`);
        });
        ui.frame.classList.toggle("revendo", !live());
        renderArrows();
    }
    const dangerOn = () => prefs.mode === "cpu" && (prefs.level === "iniciante" || prefs.level === "facil") && humanCanMove() && !game.result;
    /** Casas das peças de `me` (sem rei e peões) atacadas e sem defesa, ou atacadas por peça mais barata. */
    function hangingSquares(st, me) {
        const enemy = E.other(me);
        const enemyMoves = E.legalMoves({ ...st, turn: enemy, ep: -1 });
        const out = [];
        st.board.forEach((p, sq) => {
            if (!p || E.colorOf(p) !== me) return;
            const t = p.toLowerCase();
            if (t === "k" || t === "p") return;
            const caps = enemyMoves.filter((m) => m.to === sq);
            if (!caps.length) return;
            const cheapest = Math.min(...caps.map((m) => E.VAL[m.piece.toLowerCase()]));
            if (!E.attacked(st.board, sq, me) || cheapest < E.VAL[t]) out.push(sq);
        });
        return out;
    }

    // =================================================================
    // Setas e marcas (botão direito: arrastar = seta, clicar = círculo)
    // Shift = vermelho, Ctrl = azul, Alt = amarelo; a dica e a análise também viram seta.
    // =================================================================
    const marks = { arrows: [], circles: [] };
    const ARROW_COLORS = { verde: "#3fae49", vermelho: "#e0463b", azul: "#3d86e0", amarelo: "#e8b730", dica: "#5294fa", melhor: "#3fae49" };
    const markColor = (e) => (e.shiftKey ? "vermelho" : e.ctrlKey || e.metaKey ? "azul" : e.altKey ? "amarelo" : "verde");
    function arrowSvg(a) {
        const v1 = view(a.from), v2 = view(a.to);
        const x1 = (v1 & 7) + 0.5, y1 = (v1 >> 3) + 0.5, x2 = (v2 & 7) + 0.5, y2 = (v2 >> 3) + 0.5;
        const adx = Math.abs(x2 - x1), ady = Math.abs(y2 - y1);
        const knight = (adx === 1 && ady === 2) || (adx === 2 && ady === 1);
        const pts = knight ? (ady > adx ? [[x1, y1], [x1, y2], [x2, y2]] : [[x1, y1], [x2, y1], [x2, y2]]) : [[x1, y1], [x2, y2]];
        const [px, py] = pts[pts.length - 2];
        const L = Math.hypot(x2 - px, y2 - py) || 1, ux = (x2 - px) / L, uy = (y2 - py) / L;
        const [qx, qy] = pts[1];
        const L0 = Math.hypot(qx - x1, qy - y1) || 1;
        const sx = x1 + ((qx - x1) / L0) * 0.22, sy = y1 + ((qy - y1) / L0) * 0.22;
        const hx = x2 - ux * 0.46, hy = y2 - uy * 0.46, tx = x2 - ux * 0.08, ty = y2 - uy * 0.08;
        const mid = knight ? `L${pts[1][0]} ${pts[1][1]}` : "";
        const col = ARROW_COLORS[a.color] || ARROW_COLORS.verde;
        return `<g class="seta ${a.color}" fill="${col}" stroke="${col}"><path d="M${sx} ${sy}${mid}L${hx} ${hy}" fill="none" stroke-width=".17" stroke-linejoin="round"/>`
            + `<polygon points="${tx},${ty} ${hx - uy * 0.27},${hy + ux * 0.27} ${hx + uy * 0.27},${hy - ux * 0.27}" stroke="none"/></g>`;
    }
    function renderArrows() {
        if (!arrowLayer || !game) return;
        const list = [...marks.arrows];
        if (hint) list.push({ from: hint.from, to: hint.to, color: "dica" });
        const best = bestArrow();
        if (best) list.push(best);
        arrowLayer.innerHTML = marks.circles.map((c) => {
            const v = view(c.sq);
            return `<circle cx="${(v & 7) + 0.5}" cy="${(v >> 3) + 0.5}" r=".44" fill="none" stroke="${ARROW_COLORS[c.color]}" stroke-width=".07" opacity=".85"/>`;
        }).join("") + list.map(arrowSvg).join("");
    }

    const AVATAR = (c) => P.svgFor(c === "w" ? "K" : "k");
    /** Linha pequena da faixa: com relógio, o tempo total usado (+ a jogada atual); sem relógio, só a jogada atual. */
    const lapText = (c) => {
        const lap = !game.result && cur().turn === c && live() && turnRunning() ? `jogada ${fmtUp(turnMs())}` : "";
        if (!clock) return lap;
        return `total ${fmtUp(usedMs(c))}${lap ? ` · ${lap}` : ""}`;
    };
    /** Duração da partida (soma dos lances + a vez atual), ao lado do título "Lances". */
    const gameTimeText = () => {
        if (!timed() || (!game.moves.length && !turnRunning())) return "";
        return `⏱ ${fmtUp(game.moves.reduce((s, m) => s + (m.ms || 0), 0) + turnMs())}`;
    };
    /** Relógio (contando para baixo) ou tempo total usado (contando para cima) e o tempo da jogada atual. */
    function timeBox(c) {
        const lap = timed() ? `<small class="lap" data-lap="${c}">${lapText(c)}</small>` : "";
        if (clock) return `<span class="clock-box"><span class="clock${clock.running === c && !game.result ? " ativo" : ""}" data-c="${c}">${fmtClock(timeLeft(c))}</span>${lap}</span>`;
        if (!timed()) return "";
        const active = !game.result && cur().turn === c && turnRunning();
        return `<span class="clock-box"><span class="clock up${active ? " ativo" : ""}" data-up="${c}" title="Tempo total usado na partida">⏱ ${fmtUp(usedMs(c))}</span>${lap}</span>`;
    }
    function playerName(c) {
        if (prefs.mode === "cpu") return c === myColor ? "Você" : `Computador · ${LEVEL_NAMES[prefs.level]}`;
        if (prefs.mode === "online") return c === myColor ? "Você" : (net.players?.[c] ? "Adversário" : "Aguardando adversário…");
        if (prefs.mode === "link") return c === myColor ? "Você" : "Amigo (por link)";
        if (prefs.mode === "desafio") return c === myColor ? "Você" : "Defesa";
        return cap1(COLOR_NAME[c]);
    }
    function stripHtml(c, el) {
        const st = shown();
        const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1 };
        // Peças que esta cor já capturou (as que faltam do adversário).
        const enemy = E.other(c);
        const have = {};
        st.board.forEach((p) => { if (p && E.colorOf(p) === enemy) have[p.toLowerCase()] = (have[p.toLowerCase()] || 0) + 1; });
        let caps = "";
        for (const t of ["q", "r", "b", "n", "p"]) {
            const n = Math.max(0, START_COUNT[t] - (have[t] || 0));
            for (let k = 0; k < n; k++) caps += P.svgFor(enemy === "w" ? t.toUpperCase() : t).replace("<svg ", `<svg data-t="${t}" `);
        }
        const material = (color) => st.board.reduce((s, p) => s + (p && E.colorOf(p) === color ? E.VAL[p.toLowerCase()] : 0), 0);
        const adv = Math.round((material(c) - material(enemy)) / 100);
        const active = !game.result && cur().turn === c && live();
        el.classList.toggle("ativo", active);
        el.classList.toggle("pensando", active && thinking);
        const netDot = prefs.mode === "online" ? `<span class="net-dot${net.players?.[c] ? " on" : ""}" title="${net.players?.[c] ? "Conectado" : "Desconectado"}"></span>` : "";
        el.innerHTML = `<span class="avatar">${AVATAR(c)}</span>
            <span class="who"><strong>${playerName(c)}</strong><small>${prefs.mode === "two" ? "" : cap1(COLOR_NAME[c])} <span class="dots"><i></i><i></i><i></i></span></small></span>
            ${netDot}
            ${prefs.mode === "desafio" ? "" : `<span class="caps">${caps}${adv > 0 ? `<span class="adv">+${adv}</span>` : ""}</span>`}
            ${timeBox(c)}`;
        // Peças ainda voando para cá: ficam escondidas até chegarem.
        pendingCaps.filter((f) => f.color === c).forEach((f) => {
            const list = [...el.querySelectorAll(`.caps svg[data-t="${f.t}"]:not(.esperando)`)];
            list.pop()?.classList.add("esperando");
        });
    }
    function renderStrips() {
        const bottom = flipped ? "b" : "w";
        stripHtml(E.other(bottom), ui.stripTop);
        stripHtml(bottom, ui.stripBottom);
    }
    const pendingCaps = [];
    /** A peça capturada sai da casa em arco e pousa na faixa de quem capturou. */
    function flyCapture(pc, from, mover) {
        const strip = mover === (flipped ? "b" : "w") ? ui.stripBottom : ui.stripTop;
        const t = pc.toLowerCase();
        const fly = { color: mover, t };
        pendingCaps.push(fly);
        renderStrips();
        const target = [...strip.querySelectorAll(`.caps svg[data-t="${t}"]`)].pop();
        const to = (target || strip).getBoundingClientRect();
        const el = document.createElement("div");
        el.className = "voando";
        el.innerHTML = P.svgFor(pc);
        Object.assign(el.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
        document.body.append(el);
        const dx = to.left + to.width / 2 - (from.left + from.width / 2);
        const dy = to.top + to.height / 2 - (from.top + from.height / 2);
        const k = Math.max(0.2, to.width / from.width);
        const lift = -Math.min(110, Math.abs(dy) * 0.3 + 40);
        const spin = mover === "w" ? -28 : 28;
        let landed = false;
        const land = () => {
            if (landed) return;
            landed = true;
            el.remove();
            const i = pendingCaps.indexOf(fly);
            if (i < 0) return;
            pendingCaps.splice(i, 1);
            renderStrips();
            [...strip.querySelectorAll(`.caps svg[data-t="${t}"]`)].pop()?.classList.add("chegou");
        };
        if (!el.animate) { land(); return; }
        const anim = el.animate([
            { transform: "translate(0, 0) scale(1) rotate(0deg)" },
            { transform: `translate(${dx * 0.45}px, ${dy * 0.45 + lift}px) scale(${(1 + k) / 2 + 0.2}) rotate(${spin}deg)`, offset: 0.45 },
            { transform: `translate(${dx}px, ${dy}px) scale(${k}) rotate(0deg)` },
        ], { duration: 760, easing: "cubic-bezier(.4, .1, .35, 1)" });
        anim.onfinish = land;
        anim.oncancel = land;
        setTimeout(land, 1200);
    }

    function renderMoves() {
        const rows = [];
        for (let i = 0; i < game.moves.length; i += 2) {
            const a = game.moves[i], b = game.moves[i + 1];
            const firstBlack = i === 0 && a.color === "b";
            const t = (m) => (m.ms != null && timed() ? `<small class="t">${fmtUp(m.ms)}</small>` : "");
            const q = (ply) => { const mk = analysisOk() && analysis.marks[ply - 1]; return mk && QUAL[mk.cls].sym ? `<b class="q ${mk.cls}" title="${QUAL[mk.cls].label}">${QUAL[mk.cls].sym}</b>` : ""; };
            const cell = (m, ply) => (m ? `<span data-ply="${ply}" class="${viewIdx === ply ? "atual" : ""}">${sanPt(m.san)}${q(ply)}${t(m)}</span>` : "<span></span>");
            if (firstBlack) rows.push(`<li><span class="num">1.</span><span>…</span>${cell(a, 1)}</li>`);
            else rows.push(`<li><span class="num">${Math.floor(i / 2) + 1}.</span>${cell(a, i + 1)}${cell(b, i + 2)}</li>`);
            if (firstBlack) i--;
        }
        ui.moves.innerHTML = rows.join("") || '<li class="vazio">Nenhum lance ainda.</li>';
        const at = ui.moves.querySelector(".atual");
        // Rola só a lista (scrollIntoView rolaria a página inteira no celular).
        const box = ui.moves;
        if (at) {
            const top = at.offsetTop; // .moves é position: relative
            if (top < box.scrollTop) box.scrollTop = top;
            else if (top + at.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + at.offsetHeight - box.clientHeight;
        } else box.scrollTop = box.scrollHeight;
        const n = game.states.length - 1;
        ui.navFirst.disabled = ui.navPrev.disabled = viewIdx === 0;
        ui.navNext.disabled = ui.navLast.disabled = viewIdx === n;
        ui.gameTime.textContent = gameTimeText();
    }

    function renderStatus() {
        const st = cur();
        if (prefs.mode === "desafio") {
            const chk = !game.result && E.inCheck(st) ? "Xeque! " : "";
            setStatus(puzzle.status || `${chk}${puzzleGoal()}`, puzzle.tone || (chk ? "captura" : ""));
            return;
        }
        const an = analysisStatus();
        if (an) { setStatus(an.text, an.tone); return; }
        if (game.result) {
            const r = game.result;
            const winner = r.result === "1-0" ? "brancas" : r.result === "0-1" ? "pretas" : null;
            setStatus(winner ? `Fim: ${winner} vencem (${r.reason}).` : `Fim: empate (${r.reason}).`, "fim");
            return;
        }
        const check = E.inCheck(st) ? "Xeque! " : "";
        const turnName = COLOR_NAME[st.turn];
        if (thinking) { setStatus("Computador pensando…", "pensando"); return; }
        if (prefs.mode === "online" && !net.ready) { setStatus(net.statusText || "Online: crie uma partida ou entre com um código.", ""); return; }
        if (prefs.mode === "link") {
            if (st.turn === myColor) setStatus(`${check}Sua vez (${COLOR_NAME[myColor]}). Faça o lance e toque em 📤 Enviar lance.`, check ? "captura" : "");
            else if (!linkShared) setStatus(game.moves.length ? "Lance feito! Agora toque em 📤 Enviar lance para mandar ao amigo." : "Toque em 📤 Enviar convite para o amigo começar com as brancas.", "pensando");
            else setStatus("Aguardando o lance do amigo. Quando ele mandar o link, é só abrir (ou colar abaixo).", "");
            return;
        }
        if (prefs.mode === "two") { setStatus(`${check}Vez das ${turnName}.`, check ? "captura" : ""); return; }
        if (st.turn === myColor) setStatus(`${check}Sua vez (${turnName}).`, check ? "captura" : "");
        else setStatus(`${check}Vez do ${prefs.mode === "cpu" ? "computador" : "adversário"} (${turnName}).`, check ? "captura" : "");
    }
    const setStatus = (text, tone = "") => { ui.status.textContent = text; ui.status.dataset.tone = tone; };

    function renderScore() {
        const s = scoreTable[prefs.level] || { v: 0, e: 0, d: 0 };
        ui.scoreLevel.textContent = `· ${LEVEL_NAMES[prefs.level]}`;
        ui.score.innerHTML = `<div><strong>${s.v}</strong><span>vitórias</span></div><div><strong>${s.e}</strong><span>empates</span></div><div><strong>${s.d}</strong><span>derrotas</span></div>`;
    }

    function render() {
        if (!game) return;
        renderPieces();
        renderCells();
        renderStrips();
        renderMoves();
        renderStatus();
        renderScore();
        const local = prefs.mode === "cpu" || prefs.mode === "two";
        ui.undo.disabled = !game.moves.length || prefs.mode === "online" || !!game.result && !local || (prefs.mode === "link" && (linkShared || cur().turn === myColor));
        ui.hint.disabled = !humanCanMove();
        ui.resign.disabled = !!game.result || prefs.mode === "desafio" || (prefs.mode === "online" ? !net.ready : !game.moves.length);
        ui.moveInput.disabled = !humanCanMove();
        // Link: botão de enviar acende quando é a vez do amigo.
        const needSend = prefs.mode === "link" && !game.result && cur().turn !== myColor && !linkShared;
        const invite = prefs.mode === "link" && !game.moves.length && myColor === "b";
        ui.share.disabled = !(needSend || invite || (prefs.mode === "link" && game.moves.length));
        ui.share.classList.toggle("chamar", needSend || (invite && !linkShared));
        ui.share.textContent = invite ? "📤 Enviar convite" : "📤 Enviar lance";
        ui.copyLink.disabled = ui.share.disabled;
        renderOnline();
        renderPuzzle();
        renderHeaderClock();
        renderAnalysis();
        $("overlay-analyze").hidden = !canAnalyze() || analysisOk();
    }

    // =================================================================
    // Tocar e arrastar
    // =================================================================
    function onSquare(sq) {
        if (!humanCanMove()) return;
        const st = cur();
        const legal = E.legalMoves(st);
        if (selected !== null) {
            const options = legal.filter((m) => m.from === selected && m.to === sq);
            if (options.length) {
                if (options.length > 1) askPromotion(options); // 4 promoções possíveis
                else playMove(options[0]);
                return;
            }
        }
        if (st.board[sq] && E.colorOf(st.board[sq]) === st.turn && legal.some((m) => m.from === sq)) {
            selected = selected === sq ? null : sq;
            hint = null;
        } else {
            if (selected !== null && st.board[sq] === null) audio.illegal();
            selected = null;
        }
        renderCells();
    }

    function askPromotion(options) {
        promoPending = options;
        const white = options[0].color === "w" || E.colorOf(options[0].piece) === "w";
        ui.promoOptions.innerHTML = ["q", "r", "b", "n"].map((t) =>
            `<button type="button" data-t="${t}" title="${P.NAMES[t]}" aria-label="${P.NAMES[t]}">${P.svgFor(white ? t.toUpperCase() : t)}</button>`).join("");
        ui.promo.hidden = false;
        ui.promoOptions.querySelector("button")?.focus();
    }
    ui.promoOptions.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b || !promoPending) return;
        const m = promoPending.find((o) => o.promo.toLowerCase() === b.dataset.t);
        promoPending = null;
        ui.promo.hidden = true;
        if (m) playMove(m);
    });
    ui.promo.addEventListener("click", (e) => { if (e.target === ui.promo) { promoPending = null; ui.promo.hidden = true; selected = null; render(); } });

    let drag = null;
    const cellAt = (x, y) => document.elementFromPoint(x, y)?.closest?.(".cell");
    let markStart = null;
    ui.board.addEventListener("contextmenu", (e) => e.preventDefault());
    ui.board.addEventListener("pointerdown", (e) => {
        if (e.button === 2) {
            const c = e.target.closest(".cell");
            if (c) markStart = { sq: Number(c.dataset.sq), color: markColor(e) };
            e.preventDefault();
            return;
        }
        if (e.button === 0 && (marks.arrows.length || marks.circles.length)) { marks.arrows = []; marks.circles = []; renderArrows(); }
        if (e.button !== 0 || drag) return;
        audio.ensure();
        const cell = e.target.closest(".cell");
        if (!cell) return;
        const sq = Number(cell.dataset.sq);
        const st = cur();
        const own = humanCanMove() && st.board[sq] && E.colorOf(st.board[sq]) === st.turn;
        if (!own) { onSquare(sq); return; }
        const wasSelected = selected === sq;
        if (!wasSelected) onSquare(sq);
        const el = ui.board.querySelector(`.piece[data-id="${liveIds[sq]}"]`);
        drag = { sq, wasSelected, x0: e.clientX, y0: e.clientY, moved: false, el, over: null };
        try { ui.board.setPointerCapture(e.pointerId); } catch { /* segue sem captura */ }
        e.preventDefault();
    });
    ui.board.addEventListener("pointermove", (e) => {
        if (!drag) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
        drag.moved = true;
        if (!drag.el) return;
        const rect = ui.board.getBoundingClientRect();
        const size = rect.width / 8;
        drag.el.classList.add("arrastando");
        drag.el.style.transform = `translate(${e.clientX - rect.left - size / 2}px, ${e.clientY - rect.top - size / 2}px)`;
        const over = cellAt(e.clientX, e.clientY);
        if (over !== drag.over) {
            drag.over?.classList.remove("sobre");
            drag.over = over;
            if (over?.classList.contains("alvo")) over.classList.add("sobre");
        }
    });
    const endDrag = (e, dropped) => {
        if (!drag) return;
        const d = drag;
        drag = null;
        d.over?.classList.remove("sobre");
        d.el?.classList.remove("arrastando");
        if (!d.moved) { if (d.wasSelected) { selected = null; renderCells(); } return; }
        const target = dropped && cellAt(e.clientX, e.clientY);
        const sq = target ? Number(target.dataset.sq) : -1;
        if (sq >= 0 && sq !== d.sq && target.classList.contains("alvo")) { justDropped = true; onSquare(sq); justDropped = false; }
        else { if (sq >= 0 && sq !== d.sq) audio.illegal(); renderPieces(); }
    };
    ui.board.addEventListener("pointerup", (e) => {
        if (e.button === 2 && markStart) {
            const c = cellAt(e.clientX, e.clientY);
            const st = markStart;
            markStart = null;
            if (!c) return;
            const to = Number(c.dataset.sq);
            if (to === st.sq) {
                const i = marks.circles.findIndex((x) => x.sq === to);
                if (i >= 0 && marks.circles[i].color === st.color) marks.circles.splice(i, 1);
                else { if (i >= 0) marks.circles.splice(i, 1); marks.circles.push({ sq: to, color: st.color }); }
            } else {
                const i = marks.arrows.findIndex((x) => x.from === st.sq && x.to === to);
                if (i >= 0 && marks.arrows[i].color === st.color) marks.arrows.splice(i, 1);
                else { if (i >= 0) marks.arrows.splice(i, 1); marks.arrows.push({ from: st.sq, to, color: st.color }); }
            }
            renderArrows();
            return;
        }
        endDrag(e, true);
    });
    ui.board.addEventListener("pointercancel", (e) => endDrag(e, false));

    // Lance digitado (e2e4, Cf3, Nf3, O-O…)
    $("type-move").addEventListener("submit", (e) => {
        e.preventDefault();
        if (!humanCanMove()) return;
        const text = ui.moveInput.value.trim();
        if (!text) return;
        const st = cur();
        const m = E.parseMove(st, ptToEn(text)) || E.parseMove(st, text);
        if (!m) { audio.illegal(); toast(`Lance “${text}” não é possível agora.`); return; }
        ui.moveInput.value = "";
        playMove(m);
    });

    // =================================================================
    // Rever a partida
    // =================================================================
    const goTo = (i) => {
        if (!game) return;
        viewIdx = Math.max(0, Math.min(game.states.length - 1, i));
        selected = null;
        marks.arrows = []; marks.circles = [];
        render();
    };
    ui.navFirst.addEventListener("click", () => goTo(0));
    ui.navPrev.addEventListener("click", () => goTo(viewIdx - 1));
    ui.navNext.addEventListener("click", () => goTo(viewIdx + 1));
    ui.navLast.addEventListener("click", () => goTo(game.states.length - 1));
    ui.moves.addEventListener("click", (e) => { const s = e.target.closest("[data-ply]"); if (s) goTo(Number(s.dataset.ply)); });

    // =================================================================
    // PGN e FEN
    // =================================================================
    const copyText = async (text) => {
        try { await navigator.clipboard.writeText(text); return true; } catch {
            const ta = document.createElement("textarea");
            ta.value = text; document.body.append(ta); ta.select();
            let ok = false; try { ok = document.execCommand("copy"); } catch { /* sem cópia */ }
            ta.remove();
            return ok;
        }
    };
    const pgn = () => {
        const d = new Date();
        const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
        const name = (c) => (prefs.mode === "cpu" ? (c === myColor ? "Jogador" : `Computador (${LEVEL_NAMES[prefs.level]})`) : cap1(COLOR_NAME[c]));
        const res = game.result?.result || "*";
        const head = [`[Event "DinoGames — Xadrez"]`, `[Date "${date}"]`, `[White "${name("w")}"]`, `[Black "${name("b")}"]`, `[Result "${res}"]`];
        if (game.start !== E.START) head.push(`[SetUp "1"]`, `[FEN "${game.start}"]`);
        let body = "";
        game.moves.forEach((m, i) => {
            const st = game.states[i];
            if (m.color === "w") body += `${st.full}. `; else if (i === 0) body += `${st.full}... `;
            body += `${m.san} `;
        });
        return `${head.join("\n")}\n\n${body}${res}\n`;
    };
    $("btn-copy-pgn").addEventListener("click", async () => {
        if (!game.moves.length) { toast("Ainda não há lances para copiar."); return; }
        toast((await copyText(pgn())) ? "Partida (PGN) copiada! Dá para colar em outros sites de xadrez." : "Não consegui copiar.");
    });
    $("btn-fen").addEventListener("click", async () => {
        const fen = E.toFen(shown());
        await copyText(fen);
        if (prefs.mode !== "cpu" && prefs.mode !== "two") { toast("Posição (FEN) copiada."); return; }
        const text = prompt("Posição atual (FEN) — já copiada.\nPara jogar a partir de outra posição, cole o FEN dela e toque em OK:", fen);
        if (!text || text.trim() === fen) return;
        try {
            const st = E.parseFen(text.trim());
            myColor = prefs.mode === "two" ? "w" : (prefs.color === "b" ? "b" : prefs.color === "w" ? "w" : st.turn);
            flipped = prefs.mode !== "two" && myColor === "b";
            setupGame(E.toFen(st), [], {});
            toast("Posição carregada.");
            save();
            maybeComputer();
        } catch (err) { toast(err.message || "FEN inválido."); }
    });


    // =================================================================
    // Efeitos: faíscas na captura, onda no xeque, rei caído no mate
    // =================================================================
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    function fxAt(sq, cls, html = "", ms = 1100) {
        const v = view(sq);
        const el = document.createElement("div");
        el.className = `fx ${cls}`;
        el.style.left = `${(v % 8) * 12.5}%`;
        el.style.top = `${(v >> 3) * 12.5}%`;
        el.innerHTML = html;
        ui.board.appendChild(el);
        setTimeout(() => el.remove(), ms);
        return el;
    }
    function fx(m, st, mover) {
        if (reduceMotion) return;
        const after = cur();
        const kSq = after.board.indexOf(after.turn === "w" ? "K" : "k");
        const mate = st.over && st.check;
        if (m.captured) {
            const colors = mover === "w" ? ["#fff6dc", "#f3cf8a", "#ffb085"] : ["#9fb6d8", "#5294fa", "#c9d3e0"];
            const sparks = Array.from({ length: 14 }, (_, i) => {
                const a = (i / 14) * Math.PI * 2 + Math.random() * 0.4, d = 70 + Math.random() * 70;
                return `<i style="--dx:${Math.cos(a) * d}%;--dy:${Math.sin(a) * d}%;background:${colors[i % 3]};animation-delay:${Math.random() * 0.06}s"></i>`;
            }).join("");
            fxAt(m.to, "faiscas", sparks, 900);
            ui.frame.classList.remove("tremor");
            void ui.frame.offsetWidth;
            ui.frame.classList.add("tremor");
        }
        if (mate) {
            fxAt(m.to, "onda mate", "", 1400);
            setTimeout(() => fxAt(m.to, "onda mate", "", 1400), 220);
            const id = liveIds[kSq];
            setTimeout(() => ui.board.querySelector(`.piece[data-id="${id}"]`)?.classList.add("caido"), 380);
            const v = view(kSq);
            const dark = document.createElement("div");
            dark.className = "fx-escuro";
            dark.style.background = `radial-gradient(circle at ${((v & 7) + 0.5) * 12.5}% ${((v >> 3) + 0.5) * 12.5}%, transparent 0 8%, rgba(4, 7, 14, .66) 19%)`;
            ui.board.appendChild(dark);
            setTimeout(() => dark.classList.add("sumindo"), 3400);
            setTimeout(() => dark.remove(), 4100);
            const lit = [pieceEl(id)];
            new Set(E.legalMoves({ ...after, turn: mover, ep: -1 }).filter((x) => x.to === kSq).map((x) => x.from))
                .forEach((sq) => lit.push(pieceEl(liveIds[sq])));
            lit.forEach((el, i) => { if (!el) return; el.classList.add(i ? "mata" : "rei-mate"); setTimeout(() => el.classList.remove("mata", "rei-mate"), 4100); });
        } else if (st.check) fxAt(kSq, "onda xeque", "", 1000);
    }

    // =================================================================
    // Análise da partida: cada lance comparado com o melhor do motor
    // =================================================================
    const QUAL = {
        brilhante: { sym: "!!", label: "Brilhante", icon: "✨" },
        melhor: { sym: "", label: "Melhor lance", icon: "★" },
        bom: { sym: "", label: "Bom lance", icon: "✓" },
        impreciso: { sym: "?!", label: "Imprecisão", icon: "?!" },
        erro: { sym: "?", label: "Erro", icon: "?" },
        grave: { sym: "??", label: "Erro grave", icon: "??" },
    };
    let analysis = null;   // { game, n, raw: [{ move, white }], marks: [{ cls, loss, best, bestSan }], acc, counts }
    let analyzing = null;  // { g, done, total }
    const analysisOk = () => !!analysis && analysis.game === game && analysis.n === game.moves.length;
    const canAnalyze = () => !!game && prefs.mode !== "desafio" && game.moves.length >= 2 && (!!game.result || prefs.mode === "two");
    /** Chance de vitória (0–100) pelo valor em centipeões, como no Lichess. */
    const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
    const clampCp = (cp) => (Math.abs(cp) > 50000 ? Math.sign(cp) * 3000 : Math.max(-3000, Math.min(3000, cp)));

    /** Lance que deixa uma peça (cavalo ou maior) para ser tomada: sacrifício. */
    function isSacrifice(after, m, mover) {
        const p = after.board[m.to];
        if (!p || m.promo) return false;
        const val = E.VAL[p.toLowerCase()];
        if (val < 300) return false;
        if ((m.captured ? E.VAL[m.captured.toLowerCase()] : 0) >= val - 100) return false;
        const takers = E.legalMoves(after).filter((x) => x.to === m.to);
        if (!takers.length) return false;
        const cheapest = Math.min(...takers.map((x) => E.VAL[x.piece.toLowerCase()]));
        return !E.attacked(after.board, m.to, mover) || cheapest < val - 50;
    }

    async function runAnalysis() {
        if (!canAnalyze() || analyzing || analysisOk()) return;
        const g = game, n = g.moves.length;
        analyzing = { g, done: 0, total: n + 1 };
        renderAnalysis();
        const raw = [];
        for (let i = 0; i <= n; i++) {
            const st = g.states[i];
            const stat = E.status(st, g.keys.slice(0, i + 1));
            let r;
            if (stat.over) r = { move: null, score: stat.reason === "xeque-mate" ? -E.MATE_SCORE : 0 };
            else r = await analyzeReq(st, g.keys.slice(Math.max(0, i - 11), i + 1));
            if (game !== g || analyzing?.g !== g) { if (analyzing?.g === g) analyzing = null; return; }
            raw.push({ move: r.move, white: clampCp(st.turn === "w" ? r.score : -r.score) });
            analyzing.done = i + 1;
            renderAnalysis();
        }
        const marksOut = [], accs = { w: [], b: [] }, counts = { w: {}, b: {} };
        for (let i = 0; i < n; i++) {
            const m = g.moves[i], c = m.color, sgn = c === "w" ? 1 : -1;
            const wb = winPct(sgn * raw[i].white), wa = winPct(sgn * raw[i + 1].white);
            const loss = Math.max(0, wb - wa);
            const same = raw[i].move === m.uci;
            let cls;
            if ((same || loss < 1) && wa >= 35 && isSacrifice(g.states[i + 1], m, c)) cls = "brilhante";
            else if (same || loss < 0.6) cls = "melhor";
            else if (loss < 5) cls = "bom";
            else if (loss < 10) cls = "impreciso";
            else if (loss < 20) cls = "erro";
            else cls = "grave";
            let bestSan = "";
            const bm = raw[i].move && E.parseMove(g.states[i], raw[i].move);
            if (bm) bestSan = sanPt(E.toSan(g.states[i], bm));
            marksOut.push({ cls, loss, best: bm ? { from: bm.from, to: bm.to } : null, bestSan });
            accs[c].push(Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669)));
            counts[c][cls] = (counts[c][cls] || 0) + 1;
        }
        const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0);
        analysis = { game: g, n, raw, marks: marksOut, acc: { w: avg(accs.w), b: avg(accs.b) }, counts };
        analyzing = null;
        audio.hint();
        toast("Análise pronta! Toque nos lances ou no gráfico para ver cada um.");
        render();
    }
    /** Lance analisado que está na tela (o que levou à posição mostrada). */
    const shownMark = () => (analysisOk() && viewIdx > 0 ? analysis.marks[viewIdx - 1] : null);
    function bestArrow() {
        const mk = shownMark();
        if (!mk || !mk.best || !["impreciso", "erro", "grave"].includes(mk.cls)) return null;
        return { from: mk.best.from, to: mk.best.to, color: "melhor" };
    }
    function analysisStatus() {
        const mk = shownMark();
        if (!mk || live()) return null;
        const m = game.moves[viewIdx - 1], st = game.states[viewIdx - 1];
        const num = `${st.full}${m.color === "w" ? "." : "…"} ${sanPt(m.san)}`;
        const q = QUAL[mk.cls];
        const better = ["impreciso", "erro", "grave"].includes(mk.cls) && mk.bestSan ? ` Melhor era ${mk.bestSan} (seta verde).` : "";
        return { text: `${num} — ${q.icon} ${q.label}.${better}`, tone: ["erro", "grave"].includes(mk.cls) ? "captura" : mk.cls === "impreciso" ? "pensando" : "fim" };
    }
    function renderAnalysis() {
        const box = $("analise");
        if (!box || !game) return;
        const ok = analysisOk();
        box.hidden = !(ok || analyzing?.g === game || canAnalyze());
        if (box.hidden) return;
        const btn = $("btn-analyze"), prog = $("analise-prog"), res = $("analise-res");
        btn.hidden = ok;
        btn.disabled = !!analyzing;
        if (analyzing?.g === game) {
            btn.textContent = `🔍 Analisando… ${analyzing.done}/${analyzing.total}`;
            prog.hidden = false;
            prog.firstElementChild.style.width = `${(analyzing.done / analyzing.total) * 100}%`;
        } else { btn.textContent = "🔍 Analisar partida"; prog.hidden = true; }
        if (!ok) { res.innerHTML = ""; return; }
        const row = (c) => {
            const k = analysis.counts[c];
            const chip = (cls) => (k[cls] ? `<span class="q-chip ${cls}" title="${QUAL[cls].label}">${QUAL[cls].icon} ${k[cls]}</span>` : "");
            const who = playerName(c), color = cap1(COLOR_NAME[c]);
            return `<div class="an-row"><span class="an-who">${who}${who === color ? "" : `<small>${color}</small>`}</span>
                <span class="an-acc" title="Precisão: quanto os lances ficaram perto dos melhores">${analysis.acc[c]}%</span>
                <span class="an-chips">${["brilhante", "melhor", "bom", "impreciso", "erro", "grave"].map(chip).join("")}</span></div>`;
        };
        // Gráfico: área clara = chance das brancas (acima do meio, brancas melhor).
        const n = analysis.n, W = 300, H = 64;
        const pts = analysis.raw.map((r, i) => [(i / n) * W, H - (winPct(r.white) / 100) * H]);
        const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
        const dots = analysis.marks.map((mk, i) => (["brilhante", "impreciso", "erro", "grave"].includes(mk.cls)
            ? `<circle class="dot ${mk.cls}" cx="${pts[i + 1][0].toFixed(1)}" cy="${pts[i + 1][1].toFixed(1)}" r="3.2"/>` : "")).join("");
        const cx = ((viewIdx / n) * W).toFixed(1);
        res.innerHTML = `${row("w")}${row("b")}
            <svg class="an-graph" id="an-graph" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Gráfico da partida">
                <rect width="${W}" height="${H}" class="fundo"/>
                <path d="${line}L${W} ${H}L0 ${H}Z" class="area"/>
                <line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" class="meio"/>
                <line x1="${cx}" y1="0" x2="${cx}" y2="${H}" class="cursor"/>
                ${dots}
            </svg>
            <p class="an-dica">Toque num lance (ou no gráfico) para ver: ?! imprecisão · ? erro · ?? erro grave · !! brilhante. A seta verde mostra o melhor lance.</p>`;
    }
    $("btn-analyze").addEventListener("click", runAnalysis);
    $("analise-res").addEventListener("click", (e) => {
        const g = e.target.closest("#an-graph");
        if (!g || !analysisOk()) return;
        const r = g.getBoundingClientRect();
        goTo(Math.round(((e.clientX - r.left) / r.width) * analysis.n));
    });
    $("overlay-analyze").addEventListener("click", () => {
        ui.overlay.hidden = true;
        runAnalysis();
        $("analise").scrollIntoView({ behavior: "smooth", block: "nearest" });
    });

    // =================================================================
    // Relógio do cabeçalho (HH:MM:SS): duração da partida ou do desafio
    // =================================================================
    let headerStop = 0;
    const hms = (ms) => {
        const s = Math.max(0, Math.floor(ms / 1000));
        return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((x) => String(x).padStart(2, "0")).join(":");
    };
    const headerMs = () => {
        if (prefs.mode === "desafio") return (headerStop || performance.now()) - puzzle.t0;
        return game.moves.reduce((s, m) => s + (m.ms || 0), 0) + turnMs();
    };
    function renderHeaderClock() {
        const box = $("head-clock");
        if (!box || !game) return;
        box.hidden = prefs.mode === "link";
        const running = prefs.mode === "desafio" ? !headerStop : turnRunning() && (game.moves.length > 0 || prefs.mode !== "online");
        box.classList.toggle("parado", !running);
        box.title = prefs.mode === "desafio" ? "Tempo neste desafio" : "Tempo total da partida";
        box.querySelector("span").textContent = hms(headerMs());
    }
    setInterval(renderHeaderClock, 500);
    document.addEventListener("visibilitychange", () => {
        // Página escondida não conta no desafio (como já acontece com a vez do jogador).
        if (document.hidden) puzzle.hiddenAt = performance.now();
        else if (puzzle.hiddenAt) { if (!headerStop) puzzle.t0 += performance.now() - puzzle.hiddenAt; puzzle.hiddenAt = 0; }
    });

    // =================================================================
    // Desafios de mate (Xadrez/desafios.js)
    // =================================================================
    const PUZZLES = window.XadrezDesafios || [];
    // done[i]: 2 = resolvido de primeira (sem erro e sem dica), 1 = resolvido.
    const puzzleData = Object.assign({ idx: 0, done: {} }, storage.get(KEYS.puzzles) || {});
    const puzzle = { idx: 0, step: 0, errors: 0, hinted: false, solved: false, locked: false, status: "", tone: "", hintStep: 0, t0: performance.now(), hiddenAt: 0 };
    let puzzleToken = 0;
    const savePuzzles = () => storage.set(KEYS.puzzles, puzzleData);
    const isMate = (st) => E.inCheck(st) && !E.legalMoves(st).length;
    /** Lances que dão mate em até n lances (n = 1 ou 2) contra qualquer defesa. */
    function mateMoves(st, n) {
        return E.legalMoves(st).filter((m) => {
            const a = E.makeMove(st, m);
            if (isMate(a)) return true;
            if (n < 2) return false;
            const replies = E.legalMoves(a);
            return replies.length > 0 && replies.every((r) => mateMoves(E.makeMove(a, r), n - 1).length > 0);
        });
    }
    const puzzleLeft = () => PUZZLES[puzzle.idx].n - puzzle.step;
    const puzzleGoal = () => {
        const p = PUZZLES[puzzle.idx];
        const left = puzzleLeft();
        const who = cap1(COLOR_NAME[myColor]);
        if (p.n === 1) return `${who} jogam e dão mate em 1 lance.`;
        return left === 1 ? "Agora dê o xeque-mate!" : `${who} jogam e dão mate em ${left} lances.`;
    };
    function loadPuzzle(i) {
        if (!PUZZLES.length) return;
        puzzleToken++;
        puzzle.idx = ((i % PUZZLES.length) + PUZZLES.length) % PUZZLES.length;
        Object.assign(puzzle, { step: 0, errors: 0, hinted: false, solved: false, locked: false, status: "", tone: "", hintStep: 0, t0: performance.now() });
        puzzleData.idx = puzzle.idx;
        savePuzzles();
        const p = PUZZLES[puzzle.idx];
        myColor = E.parseFen(p.fen).turn;
        flipped = myColor === "b";
        $("overlay-new").textContent = "Próximo desafio ▶";
        setupGame(p.fen, [], { clock: null });
        audio.start();
    }
    /** Confere o lance do jogador no desafio (chamado logo depois do lance). */
    function puzzleMove(after, st) {
        const my = ++puzzleToken;
        if (st.over && st.check) return; // xeque-mate: finish() cuida
        const left = puzzleLeft() - 1;
        const ok = !st.over && left > 0 && E.legalMoves(after).every((r) => mateMoves(E.makeMove(after, r), left).length > 0);
        hint = null;
        puzzle.hintStep = 0;
        if (!ok) {
            puzzle.errors++;
            puzzle.locked = true;
            puzzle.status = st.over ? "Ops, isso afoga o rei: seria empate, não mate! Tente outro lance." : "Não é esse… o rei adversário escapa. Tente outro lance.";
            puzzle.tone = "captura";
            game.result = { result: "*", reason: "" }; // impede o fim normal da partida
            setTimeout(() => audio.illegal(), 150);
            setTimeout(() => {
                if (my !== puzzleToken) return;
                const ucis = game.moves.slice(0, -1).map((mv) => mv.uci);
                setupGame(game.start, ucis, { clock: null });
                puzzle.locked = false;
                puzzle.status = "";
                puzzle.tone = "";
                render();
            }, 1300);
            return;
        }
        // Lance certo, mas ainda não é o mate: a defesa responde.
        puzzle.step++;
        puzzle.locked = true;
        puzzle.status = "Boa! 👍 A defesa responde…";
        puzzle.tone = "pensando";
        setTimeout(() => {
            if (my !== puzzleToken || prefs.mode !== "desafio") return;
            const now = cur();
            // A defesa prefere capturar ou dar xeque (é o que mais parece salvar o rei).
            const scored = E.legalMoves(now).map((r) => ({ r, s: (r.captured ? 2 : 0) + (E.inCheck(E.makeMove(now, r)) ? 1 : 0) + Math.random() }));
            scored.sort((a, b) => b.s - a.s);
            puzzle.locked = false;
            puzzle.status = "";
            puzzle.tone = "";
            if (scored.length) playMove(scored[0].r, { by: "cpu" }); else render();
        }, 700);
    }
    function puzzleSolved() {
        puzzle.solved = true;
        puzzle.locked = false;
        const first = puzzle.errors === 0 && !puzzle.hinted;
        puzzleData.done[puzzle.idx] = Math.max(puzzleData.done[puzzle.idx] || 0, first ? 2 : 1);
        savePuzzles();
        puzzle.status = first ? "Xeque-mate! ⭐ De primeira!" : "Xeque-mate! Desafio resolvido.";
        puzzle.tone = "fim";
        audio.win();
        confetti();
        const total = Object.keys(puzzleData.done).length;
        const stars = Object.values(puzzleData.done).filter((v) => v === 2).length;
        ui.overlayIcon.textContent = first ? "⭐" : "🏆";
        ui.overlayTitle.textContent = first ? "De primeira!" : "Desafio resolvido!";
        ui.overlayText.textContent = `${PUZZLES[puzzle.idx].title}: xeque-mate em ${hms(headerMs())}. ${total}/${PUZZLES.length} desafios resolvidos (⭐ ${stars} de primeira).` +
            (total === PUZZLES.length ? " Você resolveu todos! 🎉" : "");
        setTimeout(() => { if (game.result && prefs.mode === "desafio") ui.overlay.hidden = false; }, 900);
    }
    /** 1º toque: a ideia e a peça que joga; 2º toque: o lance inteiro. */
    function puzzleHint() {
        const sol = mateMoves(cur(), puzzleLeft());
        if (!sol.length) return;
        const m = sol[0];
        puzzle.hinted = true;
        puzzle.hintStep++;
        hint = puzzle.hintStep === 1 ? { from: m.from, to: m.from } : { from: m.from, to: m.to };
        puzzle.status = puzzle.hintStep === 1 ? `💡 ${PUZZLES[puzzle.idx].tip} (toque de novo em Dica para ver o lance)` : `💡 Lance: ${sanPt(E.toSan(cur(), m))}`;
        puzzle.tone = "pensando";
        audio.hint();
        renderCells();
        renderStatus();
    }
    function renderPuzzle() {
        if (prefs.mode !== "desafio" || !PUZZLES.length) return;
        const p = PUZZLES[puzzle.idx];
        const total = Object.keys(puzzleData.done).length;
        $("puzzle-count").textContent = `· ${total}/${PUZZLES.length} resolvidos`;
        $("puzzle-title").innerHTML = `<strong>${puzzle.idx + 1}. ${p.title}</strong> <span class="tag">Mate em ${p.n}</span>`;
        $("puzzle-info").textContent = `${cap1(COLOR_NAME[myColor])} jogam. Vale qualquer lance que force o mate.`;
        $("puzzle-dots").innerHTML = PUZZLES.map((q, i) => {
            const d = puzzleData.done[i];
            return `<button type="button" data-p="${i}" class="${d === 2 ? "estrela" : d ? "feito" : ""}${i === puzzle.idx ? " atual" : ""}" title="${i + 1}. ${q.title} (mate em ${q.n})${d === 2 ? " · de primeira" : d ? " · resolvido" : ""}">${d === 2 ? "★" : i + 1}</button>`;
        }).join("");
    }
    $("puzzle-dots").addEventListener("click", (e) => { const b = e.target.closest("button[data-p]"); if (b) loadPuzzle(Number(b.dataset.p)); });
    $("puzzle-prev").addEventListener("click", () => loadPuzzle(puzzle.idx - 1));
    $("puzzle-retry").addEventListener("click", () => loadPuzzle(puzzle.idx));
    $("puzzle-next").addEventListener("click", () => loadPuzzle(puzzle.idx + 1));

    // =================================================================
    // Guardar a partida (continua de onde parou)
    // =================================================================
    function save() {
        if (!game) return;
        if (prefs.mode === "link") {
            storage.set(KEYS.link, { start: game.start, moves: game.moves.map((m) => m.uci), myColor, shared: linkShared });
            return;
        }
        if (prefs.mode !== "cpu" && prefs.mode !== "two") return;
        const c = clock ? { ...clock, w: timeLeft("w"), b: timeLeft("b"), since: 0 } : null;
        storage.set(KEYS.game, { mode: prefs.mode, start: game.start, moves: game.moves.map((m) => m.uci), times: game.moves.map((m) => m.ms ?? null), turnElapsed: turnMs(), myColor, flipped, clock: c, result: game.result });
    }
    function restore() {
        if (prefs.mode === "link") {
            const d = storage.get(KEYS.link);
            if (!d) return false;
            myColor = d.myColor || "w";
            flipped = myColor === "b";
            linkShared = !!d.shared;
            setupGame(d.start || E.START, d.moves || [], { clock: null });
            return true;
        }
        const d = storage.get(KEYS.game);
        if (!d || d.mode !== prefs.mode) return false;
        myColor = d.myColor || "w";
        flipped = !!d.flipped;
        setupGame(d.start || E.START, d.moves || [], { clock: d.clock || null, times: d.times, turnElapsed: d.turnElapsed });
        if (clock) { clock.running = game.moves.length && !game.result ? cur().turn : null; clock.since = performance.now(); }
        if (d.result) game.result = d.result;
        render();
        return true;
    }
    window.addEventListener("pagehide", save);

    // =================================================================
    // À distância por link (sem servidor)
    // =================================================================
    const linkUrl = () => {
        const u = new URL(location.href);
        u.search = "";
        u.hash = "";
        u.searchParams.set("j", game.moves.map((m) => m.uci).join("."));
        u.searchParams.set("v", cur().turn);
        if (game.start !== E.START) u.searchParams.set("s", game.start);
        return u.toString();
    };
    const linkText = () => {
        const last = game.moves[game.moves.length - 1];
        if (!last) return "♟ Vamos jogar xadrez no DinoGames? Você joga com as brancas. Abra o link e faça o 1º lance:";
        return `♟ Xadrez no DinoGames: joguei ${sanPt(last.san)} (lance ${game.states[game.moves.length - 1].full}). Sua vez!`;
    };
    async function shareLink(copyOnly = false) {
        const url = linkUrl();
        const text = linkText();
        let sent = false;
        if (!copyOnly && navigator.share) {
            try { await navigator.share({ title: "Xadrez · DinoGames", text, url }); sent = true; } catch { /* cancelado */ }
        }
        if (!sent) {
            const ok = await copyText(`${text}\n${url}`);
            toast(ok ? "Link copiado! Cole no WhatsApp (ou onde quiser) e envie ao amigo." : url);
            sent = ok;
        }
        if (sent) { linkShared = true; save(); render(); }
    }
    ui.share.addEventListener("click", () => shareLink(false));
    ui.copyLink.addEventListener("click", () => shareLink(true));

    /** Abre uma partida de link (?j=lances&v=cor de quem joga agora). */
    function openLink(href) {
        let u;
        try { u = new URL(href, location.href); } catch { return false; }
        if (!u.searchParams.has("j")) return false;
        const moves = (u.searchParams.get("j") || "").split(".").filter(Boolean);
        const start = u.searchParams.get("s") || E.START;
        prefs.mode = "link";
        ui.mode.value = "link";
        setTimeout(renderOptsSummary, 0);
        document.body.dataset.mode = "link";
        storage.set(KEYS.prefs, prefs);
        try { E.parseFen(start); } catch { toast("Link com posição inválida."); return false; }
        const v = u.searchParams.get("v") === "b" ? "b" : "w";
        myColor = v;
        flipped = myColor === "b";
        linkShared = false;
        setupGame(start, moves, { clock: null });
        if (game.moves.length < moves.length) toast("Alguns lances do link não eram válidos.");
        save();
        audio.start();
        toast(game.result ? "Partida encerrada." : `Partida recebida: você joga com as ${COLOR_NAME[myColor]}.`);
        return true;
    }
    ui.pasteLink.addEventListener("change", () => {
        if (openLink(ui.pasteLink.value.trim())) ui.pasteLink.value = "";
        else if (ui.pasteLink.value.trim()) toast("Não reconheci esse link de partida.");
    });
    ui.pasteLink.addEventListener("paste", () => setTimeout(() => ui.pasteLink.dispatchEvent(new Event("change")), 0));

    // =================================================================
    // Online (servidor do DinoGames, como o Labirinto do Ratinho)
    // =================================================================
    const net = {
        ws: null, ready: false, code: "", players: null, statusText: "", drawOffer: null, ips: [], port: 0,
        url() { return window.DinoOnline.url("xadrez-ws"); },
        connect(first) {
            this.leave(true);
            if (!window.DinoOnline?.available()) {
                this.statusText = "O online precisa do servidor do DinoGames (npm start ou o endereço em assets/online.js). Para jogar à distância sem servidor, escolha o modo “Por link (WhatsApp)”.";
                render();
                return;
            }
            const ws = window.DinoOnline.connect("xadrez-ws", first, {
                onMessage: (msg) => { if (this.ws === ws) this.onMessage(msg); },
                onStatus: (text) => { if (this.ws !== ws) return; this.ready = false; this.statusText = text; render(); },
                // Caiu no meio da partida: volta para a mesma sala com o código.
                rejoin: () => (this.code ? { type: "join", code: this.code } : null),
                onDown: (message) => {
                    if (this.ws !== ws) return;
                    this.ws = null; this.ready = false; this.players = null; this.code = "";
                    this.statusText = message;
                    render();
                },
            });
            this.ws = ws;
        },
        fail() { this.statusText = "Não foi possível conectar ao servidor online."; render(); },
        send(obj) { this.ws?.send(obj); },
        leave(silent) {
            const ws = this.ws;
            this.ws = null; this.ready = false; this.code = ""; this.players = null; this.drawOffer = null;
            ws?.close();
            if (!silent) { this.statusText = ""; render(); }
        },
        onMessage(msg) {
            if (msg.type === "error") { toast(msg.message); this.statusText = msg.message; render(); return; }
            if (msg.type === "welcome") {
                this.code = msg.code;
                this.ips = msg.ips || [];
                this.port = msg.port;
                myColor = msg.color;
                flipped = myColor === "b";
                buildBoard(true);
                shownMode = "";
                audio.start();
                return;
            }
            if (msg.type === "state") this.applyState(msg);
        },
        applyState(s) {
            this.players = s.players;
            this.drawOffer = s.drawOffer;
            if (s.color && s.color !== myColor) { myColor = s.color; flipped = myColor === "b"; buildBoard(true); shownMode = ""; }
            this.ready = !!(s.players.w && s.players.b);
            this.statusText = this.ready ? "" : `Partida ${this.code}: aguardando o adversário entrar…`;
            const mine = game.moves.map((m) => m.uci);
            const same = s.moves.length >= mine.length && mine.every((u, i) => u === s.moves[i]) && game.start === s.start;
            if (same && s.moves.length === mine.length + 1 && !s.result) {
                const m = E.parseMove(cur(), s.moves[s.moves.length - 1]);
                if (m) playMove(m, { by: "remote", remote: true, ms: s.times?.[s.moves.length - 1] });
            } else if (!same || s.moves.length !== mine.length) {
                setupGame(s.start, s.moves, { clock: null, times: s.times });
            }
            (s.times || []).forEach((ms, i) => { if (game.moves[i] && ms != null) game.moves[i].ms = ms; });
            turnStart = performance.now() - (s.turnElapsed || 0);
            // Relógio vem do servidor.
            if (s.clock) {
                clock = { w: s.clock.w, b: s.clock.b, inc: s.clock.inc, running: s.clock.running, since: performance.now() };
            } else clock = null;
            if (s.result && !game.result) finish(s.result.result, s.result.reason);
            if (!s.result && game.result) { game.result = null; ui.overlay.hidden = true; }
            if (s.drawOffer && s.drawOffer !== myColor) toast("O adversário propôs empate. Toque em ½ Aceitar empate para aceitar.");
            render();
        },
    };
    function renderOnline() {
        if (prefs.mode !== "online") return;
        const inRoom = !!net.code && !!net.ws;
        ui.onlineStart.hidden = inRoom;
        ui.onlineActions.hidden = !inRoom;
        const offerFromOther = net.drawOffer && net.drawOffer !== myColor;
        ui.btnDraw.textContent = offerFromOther ? "½ Aceitar empate" : net.drawOffer === myColor ? "½ Empate proposto…" : "½ Propor empate";
        ui.btnDraw.disabled = !net.ready || !!game.result || net.drawOffer === myColor;
        ui.btnRematch.hidden = !game.result;
        if (inRoom) {
            const addr = net.ips.length ? ` Na mesma rede, o amigo abre <strong>http://${net.ips[0]}:${net.port}</strong>, escolhe Xadrez → Online e digita o código.` : "";
            ui.onlineInfo.innerHTML = `Código da partida: <span class="code">${net.code}</span><br>Você joga com as <strong>${COLOR_NAME[myColor]}</strong>.${net.ready ? " Adversário conectado. Boa partida!" : addr}`;
        } else {
            ui.onlineInfo.innerHTML = net.statusText ? net.statusText : "Crie uma partida e passe o código para o amigo, ou digite o código que recebeu.";
        }
    }
    $("btn-create").addEventListener("click", () => { audio.ensure(); net.connect({ type: "create", color: prefs.color, clock: prefs.clock }); });
    const join = () => {
        const code = ui.joinCode.value.trim().toUpperCase();
        if (code.length !== 4) { toast("Digite o código de 4 letras."); return; }
        audio.ensure();
        net.connect({ type: "join", code });
    };
    $("btn-join").addEventListener("click", join);
    ui.joinCode.addEventListener("keydown", (e) => { if (e.key === "Enter") join(); });
    $("btn-leave").addEventListener("click", () => { net.leave(); setupGame(E.START, [], { clock: null }); });
    ui.btnDraw.addEventListener("click", () => net.send({ type: "draw" }));
    ui.btnRematch.addEventListener("click", () => { net.send({ type: "rematch" }); toast("Revanche pedida. Quando o adversário aceitar, começa com as cores trocadas."); });

    // =================================================================
    // Avisos e confete
    // =================================================================
    const toastEl = document.createElement("div");
    toastEl.className = "toast";
    document.body.append(toastEl);
    let toastTimer = 0;
    function toast(text) {
        toastEl.textContent = text;
        toastEl.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove("show"), 3200);
    }
    function confetti() {
        const box = $("confetti");
        const colors = ["#f3cf8a", "#8fd16a", "#5294fa", "#ff7a9c", "#fff"];
        box.innerHTML = Array.from({ length: 90 }, () => `<span style="left:${Math.random() * 100}%;background:${colors[Math.floor(Math.random() * colors.length)]};
            --drift:${(Math.random() - 0.5) * 200}px;--spin:${Math.random() * 900}deg;animation-duration:${2.2 + Math.random() * 1.8}s;animation-delay:${Math.random() * 0.6}s"></span>`).join("");
        setTimeout(() => (box.innerHTML = ""), 4800);
    }

    // =================================================================
    // Botões, opções e teclado
    // =================================================================
    $("btn-new").addEventListener("click", newGame);
    $("overlay-new").addEventListener("click", () => {
        if (prefs.mode !== "desafio") $("overlay-new").textContent = "Nova partida"; if (prefs.mode === "online" && net.code) { ui.overlay.hidden = true; net.send({ type: "rematch" }); toast("Revanche pedida."); } else newGame(); });
    $("overlay-close").addEventListener("click", () => { ui.overlay.hidden = true; });
    ui.undo.addEventListener("click", undo);
    ui.hint.addEventListener("click", showHint);
    ui.resign.addEventListener("click", resign);
    $("btn-flip").addEventListener("click", () => { flipped = !flipped; buildBoard(true); shownMode = ""; render(); });
    const updateSound = () => { ui.sound.textContent = audio.enabled ? "🔊" : "🔇"; };
    const toggleSound = () => { audio.enabled = !audio.enabled; storage.set(KEYS.sound, audio.enabled); updateSound(); };
    ui.sound.addEventListener("click", toggleSound);

    const savePrefs = () => storage.set(KEYS.prefs, prefs);
    ui.mode.addEventListener("change", () => {
        save();
        if (prefs.mode === "online") net.leave(true);
        prefs.mode = ui.mode.value;
        document.body.dataset.mode = prefs.mode;
        savePrefs();
        $("overlay-new").textContent = "Nova partida";
        if (prefs.mode === "desafio") loadPuzzle(puzzleData.idx);
        else if (!restore()) newGame();
        if (prefs.mode === "online") setupGame(E.START, [], { clock: null });
    });
    ui.level.addEventListener("change", () => { prefs.level = ui.level.value; savePrefs(); render(); });
    ui.color.addEventListener("change", () => {
        prefs.color = ui.color.value; savePrefs();
        if (prefs.mode === "cpu" && !game.moves.length) newGame();
        else if (prefs.mode !== "online") toast("Vale na próxima partida.");
    });
    ui.clock.addEventListener("change", () => {
        prefs.clock = ui.clock.value; savePrefs();
        if ((prefs.mode === "cpu" || prefs.mode === "two") && !game.moves.length) { clock = parseClock(prefs.clock); render(); }
        else if (prefs.mode !== "link") toast("O relógio vale na próxima partida.");
    });
    ui.theme.addEventListener("change", () => { prefs.theme = ui.theme.value; document.body.dataset.board = prefs.theme; savePrefs(); });
    ui.pieces.addEventListener("change", () => { prefs.pieces = ui.pieces.value; document.body.dataset.pieces = prefs.pieces; savePrefs(); });

    // Celular em pé: opções recolhidas em "⚙ Opções" (como no Siga o Dino), com o resumo do que está escolhido.
    const optsBtn = $("btn-opts");
    const renderOptsSummary = () => {
        const sel = (el) => (el && getComputedStyle(el.closest(".field")).display !== "none" ? el.options[el.selectedIndex]?.text : "");
        $("opts-sum").textContent = [sel(ui.mode), sel(ui.level)].filter(Boolean).join(" · ");
    };
    optsBtn.addEventListener("click", () => {
        const open = !document.body.classList.contains("opts-open");
        document.body.classList.toggle("opts-open", open);
        optsBtn.setAttribute("aria-expanded", String(open));
        if (!open) renderOptsSummary();
    });
    [ui.mode, ui.level, ui.color, ui.clock, ui.theme].forEach((el) => el.addEventListener("change", () => setTimeout(renderOptsSummary, 0)));

    window.addEventListener("keydown", (e) => {
        if (e.target.closest?.("input, select, textarea") || e.altKey) return;
        const k = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); undo(); return; }
        if (e.ctrlKey || e.metaKey) return;
        if (k === "arrowleft") { e.preventDefault(); goTo(viewIdx - 1); }
        else if (k === "arrowright") { e.preventDefault(); goTo(viewIdx + 1); }
        else if (k === "home") goTo(0);
        else if (k === "end") goTo(game.states.length - 1);
        else if (k === "n") newGame();
        else if (k === "u") undo();
        else if (k === "h") showHint();
        else if (k === "f") $("btn-flip").click();
        else if (k === "m") toggleSound();
        else if (k === "escape") { selected = null; ui.overlay.hidden = true; renderCells(); }
    });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) { hiddenAt = performance.now(); save(); }
        else if (hiddenAt) { if (prefs.mode !== "online") turnStart += performance.now() - hiddenAt; hiddenAt = 0; }
    });

    // =================================================================
    // Início
    // =================================================================
    ui.mode.value = prefs.mode;
    ui.level.value = prefs.level;
    ui.color.value = prefs.color;
    ui.clock.value = prefs.clock;
    ui.theme.value = prefs.theme;
    document.body.dataset.board = prefs.theme;
    if (![...ui.pieces.options].some((o) => o.value === prefs.pieces)) prefs.pieces = "3d";
    ui.pieces.value = prefs.pieces;
    document.body.dataset.pieces = prefs.pieces;
    document.body.dataset.mode = prefs.mode;
    updateSound();
    if (openLink(location.href)) {
        // Tira os lances do endereço: recarregar a página continua da partida guardada.
        try { history.replaceState(null, "", location.pathname); } catch { /* sem histórico */ }
    } else {
        if (prefs.mode === "online") { setupGame(E.START, [], { clock: null }); }
        else if (prefs.mode === "desafio") loadPuzzle(puzzleData.idx);
        else if (!restore()) newGame();
        else maybeComputer();
    }
    renderOptsSummary();
})();
