/* =====================================================================
   Jogo da Memória — cartas, modos (sozinho, contra o Dino, 2 jogadores),
   tempo, estrelas, espiar e recordes
   ===================================================================== */
(() => {
    "use strict";
    const DECKS = window.MEMORIA_DECKS;
    const $ = (id) => document.getElementById(id);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    const KEYS = { prefs: "dinogames-memoria-prefs", records: "dinogames-memoria-recordes", sound: "dinogames-memoria-sound" };
    const storage = {
        get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
        set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* indisponível */ } },
    };
    const shuffle = (arr) => {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
    };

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
        tone(freq, duration, { type = "sine", gain = 0.08, slide = 0, delay = 0 } = {}) {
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
        flip() { this.tone(520, 0.07, { type: "triangle", gain: 0.05, slide: 180 }); },
        match(combo = 1) { const base = 523 * Math.pow(2, Math.min(combo - 1, 6) / 12); [1, 1.25, 1.5].forEach((m, i) => this.tone(base * m, 0.16, { type: "triangle", gain: 0.07, delay: i * 0.07 })); },
        miss() { this.tone(260, 0.14, { type: "triangle", gain: 0.05, slide: -60 }); },
        peek() { this.tone(880, 0.12, { gain: 0.05 }); this.tone(1320, 0.18, { gain: 0.04, delay: 0.08 }); },
        win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.28, { type: "triangle", gain: 0.09, delay: i * 0.1 })); },
        lose() { [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.32, { type: "sawtooth", gain: 0.03, delay: i * 0.15 })); },
        start() { [392, 523, 659].forEach((f, i) => this.tone(f, 0.16, { type: "triangle", gain: 0.05, delay: i * 0.07 })); },
    };

    // =================================================================
    // Estado
    // =================================================================
    const ui = {
        board: $("board"), table: $("table"), status: $("status"), time: $("time"), moves: $("moves"), found: $("found"),
        combo: $("combo"), comboStat: $("combo-stat"), players: $("players"),
        deck: $("deck"), pairs: $("pairs"), mode: $("mode"), level: $("level"), peek: $("peek"),
        hint: $("btn-hint"), hintLeft: $("hint-left"), sound: $("btn-sound"),
        overlay: $("overlay"), overlayIcon: $("overlay-icon"), overlayTitle: $("overlay-title"), overlayText: $("overlay-text"), overlayStats: $("overlay-stats"),
        records: $("records"), recordsTitle: $("records-title"),
    };
    // Padrão: 8 pares no celular (grade 4×4) e 9 no computador. Só vale o salvo se a pessoa escolheu a quantidade.
    const IS_PHONE = Math.min(screen.width, screen.height) < 600 || window.innerWidth < 600;
    const DEFAULT_PAIRS = IS_PHONE ? "8" : "9";
    const saved = storage.get(KEYS.prefs) || {};
    if (!saved.pairsChosen) delete saved.pairs;
    const prefs = Object.assign({ deck: "bichos", pairs: DEFAULT_PAIRS, mode: "solo", level: "medio", peek: "0" }, saved);
    if (!DECKS[prefs.deck]) prefs.deck = "bichos";
    const records = storage.get(KEYS.records) || {};
    const REMEMBER = { facil: 0.4, medio: 0.75, dificil: 1 }; // chance de o Dino lembrar de uma carta vista

    let g = null; // partida
    let cursor = 0;
    let token = 0;

    const PLAYER_NAMES = () => (prefs.mode === "dino" ? ["Você", "Dino 🦖"] : ["Jogador 1", "Jogador 2"]);

    function newGame() {
        token++;
        const deck = DECKS[prefs.deck];
        const n = Math.min(Number(prefs.pairs), deck.items.length);
        const chosen = shuffle(deck.items).slice(0, n);
        const cards = shuffle(chosen.flatMap((item, key) => [{ key, item }, { key, item }]))
            .map((c, i) => ({ ...c, i, up: false, ok: false, owner: -1 }));
        g = {
            cards, pairs: n, open: [], moves: 0, matched: 0, combo: 0, bestCombo: 0, misses: 0,
            turn: 0, scores: [0, 0], seen: new Map(), hints: 3, started: false, done: false, locked: false,
            t0: 0, elapsed: 0,
        };
        cursor = 0;
        ui.overlay.hidden = true;
        buildBoard();
        render();
        audio.start();
        const peek = Number(prefs.peek);
        if (peek) {
            g.locked = true;
            setStatus(`Memorize! As cartas viram em ${peek} segundos… 👀`, "dino");
            showAll(true);
            const my = token;
            setTimeout(() => { if (my !== token) return; showAll(false); g.locked = false; turnStatus(); }, peek * 1000);
        } else turnStatus();
    }

    // =================================================================
    // Desenho
    // =================================================================
    function buildBoard() {
        ui.board.innerHTML = g.cards.map((c) => `
            <button class="mcard" type="button" data-i="${c.i}" aria-label="Carta ${c.i + 1}">
                <span class="inner">
                    <span class="side back"></span>
                    <span class="side front"><span class="emo">${c.item.a}</span><span class="label">${c.item.label}</span></span>
                </span>
            </button>`).join("");
        layout();
    }
    /** Colunas e tamanho das cartas para caber na tela (sem rolar, quando possível). */
    function layout() {
        if (!g) return;
        const n = g.cards.length;
        const W = ui.board.parentElement.clientWidth - 2 * parseFloat(getComputedStyle(ui.table).paddingLeft || 0);
        const top = ui.board.getBoundingClientRect().top + window.scrollY;
        const H = Math.max(260, window.innerHeight - top - 24);
        const gap = Math.max(6, Math.min(12, W * 0.014));
        let best = { cols: 4, w: 0 }, bestFull = { cols: 0, w: 0 };
        for (let cols = 3; cols <= 8; cols++) {
            const rows = Math.ceil(n / cols);
            const byW = (W - gap * (cols - 1)) / cols;
            // No celular a página rola: as cartas cabem numa tela inteira (rolando o cabeçalho para cima).
            const fitH = W < 600 ? window.innerHeight - 110 : H;
            const byH = ((fitH - gap * (rows - 1)) / rows) * 0.75;
            const w = Math.min(byW, byH, 150);
            if (w > best.w) best = { cols, w };
            if (n % cols === 0 && w > bestFull.w) bestFull = { cols, w };
        }
        // Prefere a grade completa (sem fileira pela metade) se as cartas não ficarem muito menores.
        if (bestFull.cols && bestFull.w >= best.w * 0.72) best = bestFull;
        const w = Math.max(48, Math.floor(best.w));
        ui.board.style.setProperty("--cols", best.cols);
        ui.board.style.maxWidth = `${best.cols * w + (best.cols - 1) * gap}px`;
        ui.board.style.setProperty("--card-w", `${w}px`);
    }
    window.addEventListener("resize", () => { cancelAnimationFrame(layout.raf); layout.raf = requestAnimationFrame(layout); });

    const cardEl = (i) => ui.board.querySelector(`.mcard[data-i="${i}"]`);
    function paintCard(c) {
        const el = cardEl(c.i);
        if (!el) return;
        el.classList.toggle("up", c.up);
        el.classList.toggle("ok", c.ok);
        el.classList.toggle("p1", c.ok && prefs.mode !== "solo" && c.owner === 0);
        el.classList.toggle("p2", c.ok && prefs.mode !== "solo" && c.owner === 1);
        el.setAttribute("aria-label", c.up || c.ok ? c.item.label : `Carta ${c.i + 1}`);
    }
    function showAll(on) {
        g.cards.forEach((c) => { if (!c.ok) { c.up = on; paintCard(c); } });
    }

    const fmt = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
    const elapsed = () => (g.started && !g.done ? g.elapsed + (performance.now() - g.t0) : g.elapsed);
    setInterval(() => { if (g) ui.time.textContent = fmt(elapsed()); }, 250);

    function render() {
        ui.moves.textContent = String(g.moves);
        ui.found.textContent = `${g.matched}/${g.pairs}`;
        ui.time.textContent = fmt(elapsed());
        ui.comboStat.hidden = g.combo < 2;
        ui.combo.textContent = String(g.combo);
        const solo = prefs.mode === "solo";
        ui.hint.hidden = !solo;
        ui.hintLeft.textContent = `(${g.hints})`;
        ui.hint.disabled = !solo || g.hints <= 0 || g.done || g.locked || !g.started && Number(prefs.peek) > 0 && g.locked;
        const names = PLAYER_NAMES();
        ui.players.innerHTML = solo ? "" : [0, 1].map((p) => `
            <div class="player p${p + 1}${g.turn === p && !g.done ? " ativo" : ""}${p === 1 && prefs.mode === "dino" && g.turn === 1 && !g.done ? " pensando" : ""}">
                <span>${names[p]} <span class="think">…</span></span><strong>${g.scores[p]}</strong>
            </div>`).join("");
        renderRecords();
    }
    const setStatus = (text, tone = "") => { ui.status.textContent = text; ui.status.dataset.tone = tone; };
    function turnStatus() {
        if (g.done) return;
        if (prefs.mode === "solo") setStatus(g.open.length === 1 ? "Agora vire outra carta. Onde está o par?" : "Vire duas cartas e encontre os pares.");
        else if (prefs.mode === "dino") setStatus(g.turn === 0 ? "Sua vez: vire duas cartas." : "Vez do Dino… 🦖", g.turn === 0 ? "" : "dino");
        else setStatus(`Vez do ${PLAYER_NAMES()[g.turn]}.`, "");
    }

    // =================================================================
    // Jogadas
    // =================================================================
    const remember = (c) => {
        if (prefs.mode !== "dino" || c.ok) return;
        if (Math.random() < REMEMBER[prefs.level]) g.seen.set(c.i, c.key);
    };

    async function flip(i, byDino = false) {
        const c = g.cards[i];
        if (!c || g.done || g.locked || c.up || c.ok || g.open.length >= 2) return;
        if (prefs.mode === "dino" && g.turn === 1 && !byDino) return;
        audio.ensure();
        if (!g.started) { g.started = true; g.t0 = performance.now(); }
        c.up = true;
        paintCard(c);
        audio.flip();
        remember(c);
        g.open.push(i);
        if (g.open.length === 1) { turnStatus(); return; }

        g.moves++;
        const [a, b] = g.open.map((k) => g.cards[k]);
        if (a.key === b.key) {
            a.ok = b.ok = true;
            a.owner = b.owner = g.turn;
            g.seen.delete(a.i); g.seen.delete(b.i);
            g.open = [];
            g.matched++;
            g.scores[g.turn]++;
            g.combo++;
            g.bestCombo = Math.max(g.bestCombo, g.combo);
            paintCard(a); paintCard(b);
            audio.match(g.combo);
            if (g.combo >= 2) { ui.comboStat.classList.remove("pop"); void ui.comboStat.offsetWidth; ui.comboStat.classList.add("pop"); }
            const who = prefs.mode === "solo" ? "" : `${PLAYER_NAMES()[g.turn]}: `;
            setStatus(`${who}par de ${a.item.label}! ${g.combo >= 3 ? `🔥 ${g.combo} seguidos!` : prefs.mode === "solo" ? "" : "Joga de novo."}`, "ok");
            render();
            if (g.matched === g.pairs) { finish(); return; }
            if (prefs.mode === "dino" && g.turn === 1) dinoTurn();
            return;
        }
        // Errou: as cartas voltam depois de um tempo.
        g.misses++;
        g.combo = 0;
        g.locked = true;
        [a, b].forEach((c2) => cardEl(c2.i)?.classList.add("erro"));
        audio.miss();
        setStatus(prefs.mode === "solo" ? "Não é par. Guarde onde elas estão!" : "Não é par. Passa a vez.", "erro");
        render();
        const my = token;
        await sleep(950);
        if (my !== token) return;
        [a, b].forEach((c2) => { c2.up = false; cardEl(c2.i)?.classList.remove("erro"); paintCard(c2); });
        g.open = [];
        g.locked = false;
        if (prefs.mode !== "solo") g.turn = 1 - g.turn;
        render();
        turnStatus();
        if (prefs.mode === "dino" && g.turn === 1) dinoTurn();
    }

    // O Dino escolhe: par que lembra; senão uma carta nova e, se lembrar do par dela, completa.
    async function dinoTurn() {
        const my = token;
        render();
        turnStatus();
        await sleep(700);
        if (my !== token || g.done) return;
        const hidden = g.cards.filter((c) => !c.ok && !c.up);
        const known = [...g.seen.entries()].filter(([i]) => !g.cards[i].ok);
        let first = null, second = null;
        for (let x = 0; x < known.length && first === null; x++) {
            for (let y = x + 1; y < known.length; y++) {
                if (known[x][1] === known[y][1]) { first = known[x][0]; second = known[y][0]; break; }
            }
        }
        if (first === null) {
            const unseen = hidden.filter((c) => !g.seen.has(c.i));
            first = (unseen.length ? unseen : hidden)[Math.floor(Math.random() * (unseen.length || hidden.length))].i;
        }
        await flip(first, true);
        await sleep(650);
        if (my !== token || g.done) return;
        if (second === null) {
            const key = g.cards[first].key;
            const mate = [...g.seen.entries()].find(([i, k]) => k === key && i !== first && !g.cards[i].ok);
            if (mate) second = mate[0];
            else {
                const pool = g.cards.filter((c) => !c.ok && !c.up && c.i !== first);
                const unseen = pool.filter((c) => !g.seen.has(c.i));
                const from = unseen.length ? unseen : pool;
                second = from[Math.floor(Math.random() * from.length)].i;
            }
        }
        await flip(second, true);
    }

    function peekAll() {
        if (prefs.mode !== "solo" || g.done || g.locked || g.hints <= 0 || g.open.length) return;
        g.hints--;
        g.moves += 2;
        g.locked = true;
        audio.peek();
        if (!g.started) { g.started = true; g.t0 = performance.now(); }
        g.cards.forEach((c) => { if (!c.ok) cardEl(c.i)?.classList.add("dica"); });
        showAll(true);
        render();
        const my = token;
        setTimeout(() => {
            if (my !== token) return;
            showAll(false);
            ui.board.querySelectorAll(".dica").forEach((el) => el.classList.remove("dica"));
            g.locked = false;
            render();
            turnStatus();
        }, 1000);
    }

    // =================================================================
    // Fim
    // =================================================================
    const starsFor = (moves, pairs) => (moves <= Math.ceil(pairs * 1.5) ? 3 : moves <= pairs * 2 + 2 ? 2 : 1);
    const recKey = () => `${prefs.deck}:${prefs.pairs}`;
    function finish() {
        g.elapsed = elapsed(); // antes de marcar o fim (depois disso o relógio para)
        g.done = true;
        const ms = g.elapsed;
        let icon = "🏆", title = "Parabéns!", text = "";
        const cell = (v, label, isNew) => `<div><strong>${v}</strong><span>${label}</span>${isNew ? "<em>novo recorde!</em>" : ""}</div>`;
        if (prefs.mode === "solo") {
            const stars = starsFor(g.moves, g.pairs);
            const r = (records[recKey()] ||= { played: 0, bestMoves: 0, bestTime: 0, bestStars: 0 });
            r.played++;
            const newMoves = !r.bestMoves || g.moves < r.bestMoves;
            const newTime = !r.bestTime || ms < r.bestTime;
            if (newMoves) r.bestMoves = g.moves;
            if (newTime) r.bestTime = ms;
            r.bestStars = Math.max(r.bestStars, stars);
            window.DinoRanking?.score("memoria", `Sozinho · ${g.pairs} pares`, g.moves, { lower: true, unit: "jogadas" });
            storage.set(KEYS.records, records);
            title = stars === 3 ? "Memória de elefante!" : stars === 2 ? "Muito bem!" : "Conseguiu!";
            text = `<span class="stars">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</span><br>Todos os ${g.pairs} pares encontrados${g.bestCombo >= 3 ? ` · melhor sequência 🔥 ${g.bestCombo}` : ""}.`;
            ui.overlayStats.innerHTML = cell(fmt(ms), "tempo", newTime) + cell(g.moves, "jogadas", newMoves) + cell(g.misses, "erros");
            audio.win(); confetti();
        } else {
            const [s0, s1] = g.scores;
            const names = PLAYER_NAMES();
            if (prefs.mode === "dino") {
                const level = { facil: "Esquecido", medio: "Atento", dificil: "Elefante" }[prefs.level];
                window.DinoRanking?.result("memoria", `Contra o Dino · ${level}`, s0 === s1 ? "e" : s0 > s1 ? "v" : "d");
            }
            if (s0 === s1) { icon = "🤝"; title = "Empate!"; text = `${s0} pares para cada um.`; audio.win(); }
            else {
                const w = s0 > s1 ? 0 : 1;
                const youLost = prefs.mode === "dino" && w === 1;
                icon = youLost ? "🦖" : "🏆";
                title = youLost ? "O Dino venceu!" : prefs.mode === "dino" ? "Você venceu o Dino!" : `${names[w]} venceu!`;
                text = `${Math.max(s0, s1)} × ${Math.min(s0, s1)} pares.${youLost ? " Ele tem boa memória… tente de novo!" : ""}`;
                if (youLost) audio.lose(); else { audio.win(); confetti(); }
                if (prefs.mode === "dino") {
                    const r = (records[`dino:${prefs.level}`] ||= { v: 0, d: 0, e: 0 });
                    if (youLost) r.d++; else r.v++;
                    storage.set(KEYS.records, records);
                }
            }
            if (s0 === s1 && prefs.mode === "dino") { const r = (records[`dino:${prefs.level}`] ||= { v: 0, d: 0, e: 0 }); r.e++; storage.set(KEYS.records, records); }
            ui.overlayStats.innerHTML = cell(g.scores[0], names[0]) + cell(g.scores[1], names[1]) + cell(fmt(ms), "tempo");
        }
        ui.overlayIcon.textContent = icon;
        ui.overlayTitle.textContent = title;
        ui.overlayText.innerHTML = text;
        setStatus(`${title} ${prefs.mode === "solo" ? `${g.moves} jogadas em ${fmt(ms)}.` : ""}`, "fim");
        render();
        setTimeout(() => { if (g.done) ui.overlay.hidden = false; }, 700);
    }

    function renderRecords() {
        const cell = (v, label) => `<div><strong>${v}</strong><span>${label}</span></div>`;
        if (prefs.mode === "dino") {
            const r = records[`dino:${prefs.level}`] || { v: 0, d: 0, e: 0 };
            ui.recordsTitle.textContent = `· contra o Dino (${ui.level.options[ui.level.selectedIndex]?.text.split(" (")[0] || ""})`;
            ui.records.innerHTML = cell(r.v, "vitórias") + cell(r.e, "empates") + cell(r.d, "derrotas");
            return;
        }
        const r = records[recKey()] || {};
        ui.recordsTitle.textContent = `· ${DECKS[prefs.deck].title}, ${prefs.pairs} pares`;
        ui.records.innerHTML = cell(r.bestMoves || "—", "menos jogadas") + cell(r.bestTime ? fmt(r.bestTime) : "—", "melhor tempo")
            + cell(r.bestStars ? "★".repeat(r.bestStars) : "—", "estrelas");
    }

    function confetti() {
        const box = $("confetti");
        const colors = ["#c4b5fd", "#8fe08a", "#60a5fa", "#f472b6", "#f6c453", "#fff"];
        box.innerHTML = Array.from({ length: 90 }, () => `<span style="left:${Math.random() * 100}%;background:${colors[Math.floor(Math.random() * colors.length)]};
            --drift:${(Math.random() - 0.5) * 200}px;--spin:${Math.random() * 900}deg;animation-duration:${2.2 + Math.random() * 1.8}s;animation-delay:${Math.random() * 0.6}s"></span>`).join("");
        setTimeout(() => (box.innerHTML = ""), 4800);
    }

    // =================================================================
    // Entrada
    // =================================================================
    ui.board.addEventListener("click", (e) => {
        const el = e.target.closest(".mcard");
        if (!el) return;
        cursor = Number(el.dataset.i);
        flip(cursor);
    });
    window.addEventListener("keydown", (e) => {
        if (e.target.closest?.("select, input") || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key.toLowerCase();
        const cols = Number(getComputedStyle(ui.board).getPropertyValue("--cols")) || 4;
        const n = g.cards.length;
        const move = { arrowleft: -1, arrowright: 1, arrowup: -cols, arrowdown: cols }[k];
        if (move !== undefined) {
            e.preventDefault();
            cursor = Math.max(0, Math.min(n - 1, cursor + move));
            cardEl(cursor)?.focus();
        } else if (k === "n") newGame();
        else if (k === "h") peekAll();
        else if (k === "m") toggleSound();
        else if (k === "escape") ui.overlay.hidden = true;
    });
    $("btn-new").addEventListener("click", newGame);
    ui.hint.addEventListener("click", peekAll);
    $("overlay-new").addEventListener("click", newGame);
    $("overlay-close").addEventListener("click", () => { ui.overlay.hidden = true; });
    const updateSound = () => { ui.sound.textContent = audio.enabled ? "🔊" : "🔇"; };
    const toggleSound = () => { audio.enabled = !audio.enabled; storage.set(KEYS.sound, audio.enabled); updateSound(); };
    ui.sound.addEventListener("click", toggleSound);

    // Opções
    ui.deck.innerHTML = Object.entries(DECKS).map(([id, d]) => `<option value="${id}">${d.icon} ${d.title}</option>`).join("");
    const bind = (el, key, restart = true) => {
        el.value = prefs[key];
        el.addEventListener("change", () => {
            prefs[key] = el.value;
            if (key === "pairs") prefs.pairsChosen = true;
            storage.set(KEYS.prefs, prefs);
            document.body.dataset.mode = prefs.mode;
            if (restart) newGame(); else render();
        });
    };
    // Pares: só as quantidades que o tema tem (todos os temas chegam a 24).
    const PAIR_OPTIONS = [...ui.pairs.options].map((o) => Number(o.value));
    const renderPairs = () => {
        const max = DECKS[prefs.deck].items.length;
        ui.pairs.innerHTML = PAIR_OPTIONS.filter((n) => n <= max).map((n) => `<option value="${n}">${n} pares</option>`).join("");
        const want = Math.min(Number(prefs.pairs), max);
        ui.pairs.value = String(PAIR_OPTIONS.filter((n) => n <= want).pop() || PAIR_OPTIONS[0]);
    };
    renderPairs();
    bind(ui.deck, "deck");
    ui.deck.addEventListener("change", renderPairs); // depois do bind: o tema novo já está em prefs
    bind(ui.pairs, "pairs");
    bind(ui.mode, "mode");
    bind(ui.level, "level", false);
    bind(ui.peek, "peek", false);
    document.body.dataset.mode = prefs.mode;
    updateSound();
    newGame();
})();
