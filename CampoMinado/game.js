/* =====================================================================
   Campo Minado — versão do DinoGames
   ---------------------------------------------------------------------
   Do jogo original (HTML/CSS/JavaScript): nome do jogador, linhas, colunas
   e bombas à escolha, células restantes, tempo, os botões Mostrar e
   Restaurar, o histórico de partidas e as cores das células (fechada
   cinza, vazia azul-clara, número azul com o número branco, bomba vermelha).
   Novidades: níveis prontos, 1ª célula sempre sem bomba, bandeira e "?"
   (botão direito, toque longo ou modo Bandeira), abrir em volta de um
   número, teclado, campo que fica de pé no celular, contador de bombas,
   carinha de novo jogo, sons, melhores tempos e histórico guardados.
   ===================================================================== */
(() => {
    "use strict";
    const $ = (id) => document.getElementById(id);

    const LEVELS = {
        iniciante: { title: "Iniciante", rows: 9, cols: 9, mines: 10 },
        intermediario: { title: "Intermediário", rows: 16, cols: 16, mines: 40 },
        especialista: { title: "Especialista", rows: 16, cols: 30, mines: 99 },
    };
    const MAX_ROWS = 30, MAX_COLS = 40, HISTORY_MAX = 30;
    const LONG_PRESS = 380;          // ms do toque longo (bandeira)
    const MINE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4M4.6 4.6l2.8 2.8M16.6 16.6l2.8 2.8M4.6 19.4l2.8-2.8M16.6 7.4l2.8-2.8" stroke="#111" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="7" fill="#111"/><circle cx="9.6" cy="9.6" r="2" fill="#fff"/></svg>';

    const storage = {
        get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* indisponível */ } },
    };
    const PREFS_KEY = "dinogames-campominado-prefs", REC_KEY = "dinogames-campominado-records",
        HIST_KEY = "dinogames-campominado-history", SOUND_KEY = "dinogames-campominado-sound";
    const prefs = Object.assign({ level: "iniciante", rows: 10, cols: 10, mines: 15, look: "original", player: "" }, storage.get(PREFS_KEY) || {});
    const records = Object.assign({}, storage.get(REC_KEY) || {});   // { iniciante: { time, player, date } }
    let history = Array.isArray(storage.get(HIST_KEY)) ? storage.get(HIST_KEY) : [];
    const savePrefs = () => storage.set(PREFS_KEY, prefs);

    const ui = {
        board: $("board"), wrap: $("wrap"), face: $("btn-face"), minesLeft: $("mines-left"), time: $("time"), cellsLeft: $("cells-left"),
        status: $("status"), player: $("player"), newGame: $("btn-new"), peek: $("btn-peek"), sound: $("btn-sound"),
        records: $("records"), history: $("history"), clearHistory: $("btn-clear-history"),
        level: $("opt-level"), rows: $("opt-rows"), cols: $("opt-cols"), mines: $("opt-mines"), look: $("opt-look"),
        modeOpen: $("mode-open"), modeFlag: $("mode-flag"), area: $("area"),
    };

    // ---------- Som (Web Audio) ----------
    const sound = {
        ctx: null, on: storage.get(SOUND_KEY) !== false,
        ensure() {
            if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); }
            if (this.ctx?.state === "suspended") this.ctx.resume();
            return this.ctx;
        },
        tone(freq, dur, { type = "sine", gain = 0.1, delay = 0, slide = 0 } = {}) {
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
        noise(dur, gain = 0.3) {
            const c = this.ensure();
            if (!c || !this.on) return;
            const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
            for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
            const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
            s.buffer = buf; f.type = "lowpass"; f.frequency.value = 900; g.gain.value = gain;
            s.connect(f).connect(g).connect(c.destination);
            s.start();
        },
        open(many) { this.tone(many ? 520 : 680, many ? 0.14 : 0.05, { type: "triangle", gain: 0.06, slide: many ? 1.6 : 0 }); },
        flag(on) { this.tone(on ? 900 : 600, 0.05, { type: "triangle", gain: 0.05 }); },
        boom() { this.noise(0.9, 0.45); this.tone(70, 0.5, { gain: 0.2, slide: 0.5 }); },
        win() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.22, { type: "triangle", gain: 0.08, delay: i * 0.1 })); },
        error() { this.tone(200, 0.12, { type: "sawtooth", gain: 0.04 }); },
    };

    // ---------- Estado ----------
    let rows = 9, cols = 9, mines = 10;
    let cells = [];          // { mine, n, open, mark: 0 | 1 (bandeira) | 2 (?) , el }
    let placed = false;      // as bombas só entram depois do 1º toque (que nunca tem bomba)
    let phase = "ready";     // ready | play | won | lost
    let opened = 0, flags = 0;
    let t0 = 0, elapsed = 0, timer = 0;
    let peeking = false, peeked = false;
    let flagMode = false;
    let cursor = -1;         // célula do teclado
    let rotated = false;     // campo de pé (celular em pé, campo largo)

    const idx = (r, c) => r * cols + c;
    const neighbors = (i) => {
        const r = Math.floor(i / cols), c = i % cols, out = [];
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                if (!dr && !dc) continue;
                const rr = r + dr, cc = c + dc;
                if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) out.push(idx(rr, cc));
            }
        }
        return out;
    };
    const safeCells = () => rows * cols - mines;
    const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

    /** Tamanho e bombas do nível escolhido (o Personalizado vem das caixas, com limites). */
    const readSize = () => {
        const lv = LEVELS[prefs.level];
        if (lv) return { r: lv.rows, c: lv.cols, m: lv.mines };
        const r = Math.max(2, Math.min(MAX_ROWS, Math.round(Number(prefs.rows)) || 10));
        const c = Math.max(2, Math.min(MAX_COLS, Math.round(Number(prefs.cols)) || 10));
        // Sobra pelo menos uma célula livre (o original avisava "Número de bombas maior que o número de células!").
        const m = Math.max(1, Math.min(r * c - 1, Math.round(Number(prefs.mines)) || 1));
        return { r, c, m };
    };

    const newGame = () => {
        const s = readSize();
        rows = s.r; cols = s.c; mines = s.m;
        if (prefs.level === "personalizado") {
            ui.rows.value = rows; ui.cols.value = cols; ui.mines.value = mines;
            ui.mines.max = String(rows * cols - 1);
        }
        cells = Array.from({ length: rows * cols }, () => ({ mine: false, n: 0, open: false, mark: 0, el: null }));
        placed = false;
        phase = "ready";
        opened = 0; flags = 0;
        stopTimer(); elapsed = 0;
        peeking = false; peeked = false;
        cursor = -1;
        ui.face.textContent = "🙂";
        ui.peek.textContent = "👁 Mostrar";
        ui.peek.classList.remove("on");
        buildBoard();
        renderHud();
        setStatus(`${LEVELS[prefs.level]?.title || "Personalizado"}: ${rows} × ${cols}, ${mines} bomba${mines > 1 ? "s" : ""}. Toque em qualquer célula — a primeira nunca tem bomba.`);
    };

    /**
     * Bombas sorteadas depois do 1º toque: nunca na célula tocada nem nas vizinhas dela (quando
     * sobra lugar), para começar abrindo uma área.
     */
    const placeMines = (first) => {
        const keepOut = new Set([first, ...neighbors(first)]);
        let pool = cells.map((_, i) => i).filter((i) => !keepOut.has(i));
        if (pool.length < mines) pool = cells.map((_, i) => i).filter((i) => i !== first);
        for (let k = 0; k < mines; k++) {
            const j = k + Math.floor(Math.random() * (pool.length - k));
            [pool[k], pool[j]] = [pool[j], pool[k]];
            cells[pool[k]].mine = true;
        }
        cells.forEach((cell, i) => { cell.n = cell.mine ? -1 : neighbors(i).filter((j) => cells[j].mine).length; });
        placed = true;
    };

    // ---------- Desenho ----------
    const buildBoard = () => {
        rotated = cols > rows && window.matchMedia("(orientation: portrait)").matches && cols * 24 > (ui.wrap.clientWidth || window.innerWidth) - 20;
        const dispCols = rotated ? rows : cols, dispRows = rotated ? cols : rows;
        ui.board.style.gridTemplateColumns = `repeat(${dispCols}, var(--cell))`;
        ui.board.innerHTML = "";
        const frag = document.createDocumentFragment();
        cells.forEach((cell, i) => {
            const el = document.createElement("button");
            el.type = "button";
            el.className = "cell";
            el.dataset.i = i;
            el.tabIndex = -1;
            const r = Math.floor(i / cols), c = i % cols;
            el.style.gridRow = String((rotated ? c : r) + 1);
            el.style.gridColumn = String((rotated ? r : c) + 1);
            cell.el = el;
            frag.appendChild(el);
        });
        ui.board.appendChild(frag);
        ui.board.setAttribute("aria-rowcount", dispRows);
        ui.board.setAttribute("aria-colcount", dispCols);
        fit();
    };

    /** Tamanho da célula: o campo cabe na largura (e, no computador, na altura) da tela; no mínimo 24 px (senão rola). */
    const fit = () => {
        const dispCols = rotated ? rows : cols, dispRows = rotated ? cols : rows;
        const gap = window.innerWidth <= 480 ? 1 : 2;
        const availW = Math.max(160, ui.wrap.clientWidth - (window.innerWidth <= 480 ? 12 : 20));
        const narrow = window.matchMedia("(max-width: 860px)").matches;
        const availH = narrow ? Infinity : Math.max(220, window.innerHeight - ui.wrap.getBoundingClientRect().top - 90);
        const byW = Math.floor((availW - gap * (dispCols - 1)) / dispCols);
        const byH = Math.floor((availH - gap * (dispRows - 1)) / dispRows);
        // No celular o mínimo é 20 px: o Especialista de pé (16 colunas) cabe sem rolar para o lado.
        const size = Math.max(window.innerWidth <= 480 ? 20 : 24, Math.min(48, byW, byH));
        ui.board.style.setProperty("--cell", `${size}px`);
    };

    const paint = (i, delay = 0) => {
        const cell = cells[i], el = cell.el;
        const show = cell.open || peeking;
        el.className = "cell";
        el.style.removeProperty("--d");
        if (cell.open) {
            el.classList.add("open");
            if (delay) el.style.setProperty("--d", `${delay}s`);
        } else if (peeking) el.classList.add("peek");
        if (show && cell.n > 0) el.classList.add("n", `n${cell.n}`);
        if (i === cursor) el.classList.add("cursor");
        if (cell.boom) el.classList.add("boom");
        else if (cell.reveal) el.classList.add("mine");
        if (cell.wrong) el.classList.add("wrong");
        let html = "", label;
        if (cell.wrong) { html = "❌"; label = "bandeira errada"; }
        else if (show && cell.mine && (cell.open || cell.reveal || peeking)) { html = MINE_SVG; label = "bomba"; }
        else if (!cell.open && cell.mark === 1 && !peeking) { html = '<span class="flag">🚩</span>'; label = "bandeira"; }
        else if (!cell.open && cell.mark === 2 && !peeking) { html = '<span class="ask">?</span>'; label = "dúvida"; }
        else if (show && cell.n > 0) { html = String(cell.n); label = `${cell.n} bomba${cell.n > 1 ? "s" : ""} em volta`; }
        else label = cell.open ? "vazia" : "fechada";
        if (cell.reveal && cell.mine && !cell.open) html = cell.mark === 1 && phase === "won" ? '<span class="flag">🚩</span>' : MINE_SVG;
        el.innerHTML = html;
        const r = Math.floor(i / cols) + 1, c = (i % cols) + 1;
        el.setAttribute("aria-label", `Linha ${r}, coluna ${c}: ${label}`);
    };
    const paintAll = () => cells.forEach((_, i) => paint(i));

    const renderHud = () => {
        ui.minesLeft.textContent = String(mines - flags).padStart(3, "0").replace(/^0(?=-)/, "");
        ui.time.textContent = fmtTime(elapsed);
        // Como no original: células sem bomba que faltam abrir / total sem bomba.
        ui.cellsLeft.textContent = `${safeCells() - opened}/${safeCells()}`;
    };

    // ---------- Tempo ----------
    const startTimer = () => {
        t0 = performance.now() - elapsed * 1000;
        clearInterval(timer);
        timer = setInterval(() => {
            const s = Math.floor((performance.now() - t0) / 1000);
            if (s !== elapsed) { elapsed = Math.min(5999, s); renderHud(); }
        }, 250);
    };
    const stopTimer = () => { clearInterval(timer); timer = 0; };

    // ---------- Jogadas ----------
    /** Abre a célula i; a vazia abre as vizinhas (fila, sem recursão: campos grandes não travam). */
    const open = (i) => {
        const cell = cells[i];
        if (cell.open || cell.mark === 1 || phase === "won" || phase === "lost") return;
        if (!placed) { placeMines(i); phase = "play"; startTimer(); }
        if (cell.mine) return explode(i);
        const queue = [i], start = i;
        const r0 = Math.floor(start / cols), c0 = start % cols;
        let count = 0;
        cell.mark = 0;
        while (queue.length) {
            const j = queue.shift(), cj = cells[j];
            if (cj.open || cj.mine) continue;
            if (cj.mark === 1) continue;
            cj.open = true;
            cj.mark = 0;
            opened++;
            count++;
            const dist = Math.max(Math.abs(Math.floor(j / cols) - r0), Math.abs((j % cols) - c0));
            paint(j, Math.min(0.5, dist * 0.025));
            if (cj.n === 0) neighbors(j).forEach((k) => { if (!cells[k].open) queue.push(k); });
        }
        sound.open(count > 1);
        renderHud();
        checkWin();
    };

    /** Número com as bandeiras certas em volta: abre as outras vizinhas de uma vez. */
    const chord = (i) => {
        const cell = cells[i];
        if (!cell.open || cell.n <= 0) return false;
        const around = neighbors(i);
        const marked = around.filter((j) => cells[j].mark === 1).length;
        const closed = around.filter((j) => !cells[j].open && cells[j].mark !== 1);
        if (!closed.length) return false;
        if (marked !== cell.n) {
            // Pisca as vizinhas fechadas: ainda faltam bandeiras (ou sobram).
            closed.forEach((j) => { cells[j].el.classList.add("press"); setTimeout(() => cells[j].el?.classList.remove("press"), 160); });
            setStatus(`Este ${cell.n} precisa de ${cell.n} bandeira${cell.n > 1 ? "s" : ""} em volta (tem ${marked}).`);
            return true;
        }
        closed.forEach((j) => { if (phase === "play") open(j); });
        return true;
    };

    /** Bandeira → ? → nada. */
    const toggleMark = (i) => {
        const cell = cells[i];
        if (cell.open || phase === "won" || phase === "lost") return;
        if (cell.mark === 1) flags--;
        cell.mark = (cell.mark + 1) % 3;
        if (cell.mark === 1) flags++;
        sound.flag(cell.mark === 1);
        paint(i);
        renderHud();
    };

    const explode = (i) => {
        phase = "lost";
        stopTimer();
        cells[i].open = true;
        cells[i].boom = true;
        endPeek();
        paint(i);
        sound.boom();
        ui.face.textContent = "😵";
        ui.wrap.classList.remove("shake"); void ui.wrap.offsetWidth; ui.wrap.classList.add("shake");
        // As outras bombas aparecem uma a uma, a partir da que explodiu; bandeira errada ganha ❌.
        const r0 = Math.floor(i / cols), c0 = i % cols;
        const rest = cells.map((c, j) => j).filter((j) => j !== i && (cells[j].mine || cells[j].mark === 1))
            .sort((a, b) => Math.hypot(Math.floor(a / cols) - r0, (a % cols) - c0) - Math.hypot(Math.floor(b / cols) - r0, (b % cols) - c0));
        const step = Math.min(40, 1200 / Math.max(1, rest.length));
        rest.forEach((j, k) => setTimeout(() => {
            const c = cells[j];
            if (c.mine && c.mark !== 1) c.reveal = true;
            else if (!c.mine && c.mark === 1) c.wrong = true;
            else return;
            paint(j);
        }, 120 + k * step));
        setStatus(`💥 Bomba! Fim de jogo. Você abriu ${opened} de ${safeCells()} células em ${fmtTime(elapsed)}. Toque na carinha ou em Novo jogo.`, "ruim");
        addHistory(false);
        updateButtons();
    };

    const checkWin = () => {
        if (phase !== "play" || opened !== safeCells()) return;
        phase = "won";
        stopTimer();
        elapsed = Math.min(5999, Math.max(elapsed, Math.floor((performance.now() - t0) / 1000)));
        // As bombas que faltavam ganham a bandeira.
        cells.forEach((c) => { if (c.mine) { if (c.mark !== 1) { c.mark = 1; flags++; } c.reveal = true; } });
        endPeek();
        paintAll();
        renderHud();
        ui.face.textContent = "😎";
        sound.win();
        confetti();
        const lv = LEVELS[prefs.level];
        let rec = "";
        if (lv && !peeked) {
            window.DinoRanking?.score("campo-minado", lv.title, Math.max(1, elapsed), { lower: true, unit: "tempo", name: ui.player.value });
            const best = records[prefs.level];
            if (!best || elapsed < best.time) {
                records[prefs.level] = { time: elapsed, player: playerName(), date: Date.now() };
                storage.set(REC_KEY, records);
                rec = " 🏆 Novo recorde!";
                renderRecords();
            }
        }
        setStatus(`🎉 Vitória em ${fmtTime(elapsed)}!${rec}${peeked ? " (Com espiada: não vale recorde.)" : ""}`, "bom");
        addHistory(true);
        updateButtons();
    };

    // ---------- Mostrar / Restaurar (do original) ----------
    /** Fim de jogo com o campo à mostra: volta ao normal (o fim mostra as bombas do seu jeito). */
    const endPeek = () => {
        if (!peeking) return;
        peeking = false;
        ui.peek.textContent = "👁 Mostrar";
        ui.peek.classList.remove("on");
        paintAll();
    };
    const togglePeek = () => {
        if (phase === "won" || phase === "lost") return;
        if (!placed && !peeking) { setStatus("As bombas entram no primeiro toque. Abra uma célula antes de Mostrar."); return; }
        peeking = !peeking;
        if (peeking) peeked = true;
        ui.peek.textContent = peeking ? "↩ Restaurar" : "👁 Mostrar";
        ui.peek.classList.toggle("on", peeking);
        paintAll();
        setStatus(peeking
            ? "👁 Campo à mostra (o tempo continua). Toque em Restaurar para fechar de novo o que você não abriu. Esta partida não vale recorde."
            : "Campo restaurado: as células que você não abriu estão fechadas de novo.");
    };

    // ---------- Histórico e recordes ----------
    const playerName = () => (ui.player.value.trim() || "Jogador");
    const addHistory = (win) => {
        history.unshift({
            player: playerName(), rows, cols, mines, time: elapsed, opened, total: rows * cols, win, peek: peeked,
            level: LEVELS[prefs.level]?.title || "Personalizado", date: Date.now(),
        });
        history = history.slice(0, HISTORY_MAX);
        storage.set(HIST_KEY, history);
        renderHistory();
    };
    const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
    const renderHistory = () => {
        if (!history.length) { ui.history.innerHTML = '<li class="empty">Nenhuma partida ainda.</li>'; return; }
        ui.history.innerHTML = history.map((h) => {
            const d = new Date(h.date);
            const when = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
            return `<li class="${h.win ? "win" : ""}"><strong>${esc(h.player)}</strong><span class="res">${h.win ? "Vitória" : "Derrota"}</span>` +
                `<small>${h.level} · ${h.rows} × ${h.cols} · ${h.mines} bombas · ${fmtTime(h.time)} · abertas ${h.opened} de ${h.total}${h.peek ? " · espiou" : ""} · ${when}</small></li>`;
        }).join("");
    };
    const renderRecords = () => {
        ui.records.innerHTML = Object.entries(LEVELS).map(([id, lv]) => {
            const r = records[id];
            const cur = id === prefs.level ? ' class="atual"' : "";
            return `<span${cur}>${lv.title}${r ? ` <small>· ${esc(r.player)}</small>` : ""}</span><b>${r ? fmtTime(r.time) : "—"}</b>`;
        }).join("");
    };

    // ---------- Telas ----------
    const setStatus = (text, cls = "") => {
        ui.status.textContent = text;
        ui.status.className = `status${cls ? ` ${cls}` : ""}`;
    };
    const updateButtons = () => {
        ui.peek.disabled = phase === "won" || phase === "lost";
    };
    const setFlagMode = (on) => {
        flagMode = on;
        ui.modeFlag.classList.toggle("on", on);
        ui.modeOpen.classList.toggle("on", !on);
        ui.modeFlag.setAttribute("aria-pressed", String(on));
        ui.modeOpen.setAttribute("aria-pressed", String(!on));
    };
    const confetti = () => {
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const colors = ["#2496f1", "#77afff", "#ffd400", "#2ecc40", "#ff6b6b", "#fff"];
        for (let k = 0; k < 70; k++) {
            const p = document.createElement("span");
            p.className = "confetti";
            p.style.left = `${Math.random() * 100}vw`;
            p.style.background = colors[k % colors.length];
            p.style.setProperty("--dx", `${(Math.random() - 0.5) * 200}px`);
            p.style.setProperty("--rot", `${Math.random() * 900 - 450}deg`);
            p.style.animationDuration = `${1.6 + Math.random() * 1.6}s`;
            p.style.animationDelay = `${Math.random() * 0.4}s`;
            document.body.appendChild(p);
            setTimeout(() => p.remove(), 3800);
        }
    };

    // ---------- Entrada: mouse, dedo e teclado ----------
    /** Ação principal numa célula: abrir (ou abrir em volta de um número), ou bandeira no modo Bandeira. */
    const act = (i, alt = false) => {
        if (phase === "won" || phase === "lost") { setStatus("Fim de jogo! Para jogar de novo, toque na carinha ou em Novo jogo."); return; }
        if (peeking) { setStatus("O campo está à mostra. Toque em Restaurar para continuar jogando."); return; }
        const cell = cells[i];
        if (cell.open) { if (!chord(i)) sound.error(); return; }
        if (alt !== flagMode) toggleMark(i);
        else if (cell.mark === 1) setStatus("Tem bandeira aqui. Tire a bandeira (botão direito, toque longo ou modo 🚩) para abrir.");
        else open(i);
    };
    const cellOf = (e) => e.target.closest?.(".cell");
    let press = null;   // { id, i, x, y, timer, long }
    ui.board.addEventListener("pointerdown", (e) => {
        const el = cellOf(e);
        if (!el) return;
        sound.ensure();
        const i = Number(el.dataset.i);
        if (e.pointerType === "mouse") {
            if (e.button === 1) { e.preventDefault(); if (!peeking && phase === "play") chord(i); return; }
            if (e.button !== 0) return;
            if (phase !== "won" && phase !== "lost") ui.face.textContent = "😮";
            press = { id: e.pointerId, i, x: e.clientX, y: e.clientY, long: false, timer: 0 };
            return;
        }
        // Dedo/caneta: toque longo = bandeira (o contrário do modo escolhido).
        press = { id: e.pointerId, i, x: e.clientX, y: e.clientY, long: false, timer: 0 };
        if (phase !== "won" && phase !== "lost") ui.face.textContent = "😮";
        el.classList.add("press");
        press.timer = setTimeout(() => {
            if (!press) return;
            press.long = true;
            el.classList.remove("press");
            if (!cells[i].open) { act(i, true); navigator.vibrate?.(25); }
        }, LONG_PRESS);
    });
    ui.board.addEventListener("pointermove", (e) => {
        if (!press || e.pointerId !== press.id) return;
        if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancelPress(); // rolando o campo
    });
    const cancelPress = () => {
        if (!press) return;
        clearTimeout(press.timer);
        cells[press.i]?.el?.classList.remove("press");
        press = null;
        if (phase === "play" || phase === "ready") ui.face.textContent = "🙂";
    };
    ui.board.addEventListener("pointerup", (e) => {
        if (!press || e.pointerId !== press.id) return;
        const p = press;
        clearTimeout(p.timer);
        cells[p.i]?.el?.classList.remove("press");
        press = null;
        if (phase === "play" || phase === "ready") ui.face.textContent = "🙂";
        if (p.long) return;
        const el = cellOf(e) || document.elementFromPoint(e.clientX, e.clientY)?.closest(".cell");
        if (!el || Number(el.dataset.i) !== p.i) return;
        cursor = -1;
        act(p.i);
    });
    ui.board.addEventListener("pointercancel", cancelPress);
    ui.board.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        const el = cellOf(e);
        if (!el || press?.long) return;
        if (e.pointerType && e.pointerType !== "mouse") return; // o toque longo já cuidou
        if (peeking) { setStatus("O campo está à mostra. Toque em Restaurar para continuar jogando."); return; }
        toggleMark(Number(el.dataset.i));
    });
    ui.board.addEventListener("dblclick", (e) => {
        const el = cellOf(e);
        if (el && !peeking && phase === "play" && cells[Number(el.dataset.i)].open) chord(Number(el.dataset.i));
    });

    // Teclado: setas movem o cursor (na orientação da tela), Espaço/Enter abre, F marca.
    const moveCursor = (dr, dc) => {
        if (cursor < 0) cursor = idx(Math.floor(rows / 2), Math.floor(cols / 2));
        else {
            const [lr, lc] = rotated ? [dc, dr] : [dr, dc];
            const r = Math.max(0, Math.min(rows - 1, Math.floor(cursor / cols) + lr));
            const c = Math.max(0, Math.min(cols - 1, (cursor % cols) + lc));
            const prev = cursor;
            cursor = idx(r, c);
            paint(prev);
        }
        paint(cursor);
        cells[cursor].el.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    window.addEventListener("keydown", (e) => {
        if (e.target.closest?.("select, input, textarea")) return;
        const k = e.key;
        if (k === "n" || k === "N") { newGame(); return; }
        if (k === "m" || k === "M") { toggleSound(); return; }
        const dirs = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
        if (dirs[k]) { e.preventDefault(); ui.board.focus({ preventScroll: true }); moveCursor(...dirs[k]); return; }
        if (cursor < 0) return;
        if (k === " " || k === "Enter") {
            if (e.target.closest?.("button") && e.target !== ui.board) return;
            e.preventDefault(); sound.ensure(); act(cursor);
        } else if (k === "f" || k === "F") {
            if (peeking) return;
            sound.ensure();
            if (cells[cursor].open) chord(cursor); else toggleMark(cursor);
        }
    });

    const toggleSound = () => {
        sound.on = !sound.on;
        storage.set(SOUND_KEY, sound.on);
        ui.sound.textContent = sound.on ? "🔊" : "🔇";
        if (sound.on) sound.flag(true);
    };

    // ---------- Opções ----------
    const showCustom = () => document.querySelectorAll("[data-custom]").forEach((el) => { el.hidden = prefs.level !== "personalizado"; });
    ui.level.value = prefs.level;
    if (ui.level.value !== prefs.level) { prefs.level = "iniciante"; ui.level.value = "iniciante"; }
    ui.rows.value = prefs.rows; ui.cols.value = prefs.cols; ui.mines.value = prefs.mines;
    ui.rows.max = String(MAX_ROWS); ui.cols.max = String(MAX_COLS);
    ui.look.value = prefs.look;
    ui.player.value = window.DinoRanking?.name() || prefs.player || "";
    const applyLook = () => ui.board.classList.toggle("look-cores", prefs.look === "cores");
    const confirmLeave = () => phase !== "play" || window.confirm("Começar outro jogo? A partida atual será perdida.");

    ui.level.addEventListener("change", () => {
        if (!confirmLeave()) { ui.level.value = prefs.level; return; }
        prefs.level = ui.level.value; savePrefs(); showCustom(); renderRecords(); newGame();
    });
    [["rows", ui.rows], ["cols", ui.cols], ["mines", ui.mines]].forEach(([key, el]) => {
        el.addEventListener("change", () => {
            if (!confirmLeave()) { el.value = prefs[key]; return; }
            prefs[key] = Number(el.value) || prefs[key];
            const s = readSize();
            const tooMany = Number(prefs.mines) >= s.r * s.c;
            prefs.rows = s.r; prefs.cols = s.c; prefs.mines = s.m;
            savePrefs();
            newGame();
            // Como no original ("Número de bombas maior que o número de células!"), mas o jogo segue com o máximo possível.
            if (tooMany) setStatus(`Número de bombas maior que o número de células! Ficaram ${s.m} bombas (sobra uma célula livre).`, "ruim");
        });
    });
    ui.look.addEventListener("change", () => { prefs.look = ui.look.value; savePrefs(); applyLook(); });
    ui.player.addEventListener("change", () => { prefs.player = ui.player.value.trim(); savePrefs(); window.DinoRanking?.setName(prefs.player); });
    // Nome trocado no placar do fim da partida.
    window.addEventListener("dinoranking:nome", (e) => { prefs.player = ui.player.value = e.detail; savePrefs(); });
    ui.newGame.addEventListener("click", () => { if (confirmLeave()) newGame(); });
    ui.face.addEventListener("click", () => { if (confirmLeave()) newGame(); });
    ui.peek.addEventListener("click", togglePeek);
    ui.sound.addEventListener("click", toggleSound);
    ui.sound.textContent = sound.on ? "🔊" : "🔇";
    ui.modeOpen.addEventListener("click", () => setFlagMode(false));
    ui.modeFlag.addEventListener("click", () => setFlagMode(!flagMode));
    ui.clearHistory.addEventListener("click", () => {
        if (!history.length || !window.confirm("Apagar o histórico de partidas?")) return;
        history = []; storage.set(HIST_KEY, history); renderHistory();
    });
    // Virou o celular: o campo largo fica de pé (ou deita) e as células mudam de tamanho.
    let lastRot = null;
    window.addEventListener("resize", () => {
        const want = cols > rows && window.matchMedia("(orientation: portrait)").matches && cols * 24 > (ui.wrap.clientWidth || window.innerWidth) - 20;
        if (want !== (lastRot ?? rotated)) { lastRot = want; buildBoard(); paintAll(); } else fit();
    });
    document.addEventListener("visibilitychange", () => {
        if (phase !== "play") return;
        if (document.hidden) { elapsed = Math.floor((performance.now() - t0) / 1000); stopTimer(); } else startTimer();
    });

    // Leitura do estado (só leitura; usada nos testes automáticos).
    window.__campo = () => ({ phase, rows, cols, mines, opened, flags, rotated, peeking, cells: cells.map((c) => ({ mine: c.mine, n: c.n, open: c.open, mark: c.mark })) });

    showCustom();
    applyLook();
    renderRecords();
    renderHistory();
    newGame();
    updateButtons();
})();
