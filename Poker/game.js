/* =====================================================================
   Poker — mesa, turnos, computador, amigos no mesmo aparelho e dicas
   ===================================================================== */
(() => {
    "use strict";
    const E = window.PokerEngine;
    const $ = (id) => document.getElementById(id);

    const PREFS_KEY = "dinogames-poker-prefs";
    const SOUND_KEY = "dinogames-poker-sound";

    const storage = {
        get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
        set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* indisponível */ } },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const fmt = (n) => n.toLocaleString("pt-BR");
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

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
        deal(n = 1) { for (let k = 0; k < n; k++) this.noise(0.06, { freq: 3600, q: 2, gain: 0.25, delay: k * 0.07 }); },
        flip() { this.noise(0.05, { freq: 4200, q: 2, gain: 0.25 }); this.tone(660, 0.05, { gain: 0.03 }); },
        chips() { [0, 0.04, 0.09].forEach((d) => this.tone(2400 + Math.random() * 900, 0.04, { type: "triangle", gain: 0.05, delay: d })); },
        check() { this.noise(0.04, { freq: 900, q: 1, gain: 0.35 }); this.noise(0.04, { freq: 900, q: 1, gain: 0.3, delay: 0.09 }); },
        fold() { this.noise(0.12, { freq: 1500, q: 1, gain: 0.2 }); },
        turn() { this.tone(880, 0.08, { gain: 0.05 }); this.tone(1175, 0.12, { gain: 0.04, delay: 0.07 }); },
        hint() { this.tone(1046, 0.18, { gain: 0.05 }); this.tone(1568, 0.25, { gain: 0.04, delay: 0.1 }); },
        pot() { [784, 988, 1175].forEach((f, i) => this.tone(f, 0.16, { type: "triangle", gain: 0.06, delay: i * 0.07 })); this.chips(); },
        win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.3, { type: "triangle", gain: 0.09, delay: i * 0.11 })); },
        lose() { [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.38, { type: "sawtooth", gain: 0.035, delay: i * 0.17 })); },
    };

    // =================================================================
    // Cartas
    // =================================================================
    const COURT = { 11: "♝", 12: "♛", 13: "♚" };
    /** HTML de uma carta (id 0–51). opts: { up, cls } */
    const cardHtml = (id, { up = true, cls = "" } = {}) => {
        const c = E.card(id);
        const suit = E.SUITS[c.s];
        const face = `<div class="face"><span class="corner"><b>${E.RANKS[c.r]}</b><i>${suit}</i></span>${c.r > 10 && c.r < 14 ? `<span class="court">${COURT[c.r]}</span>` : `<span class="big">${suit}</span>`}</div>`;
        return `<div class="pc${E.isRed(c) ? " red" : ""}${up ? " up" : ""}${cls ? ` ${cls}` : ""}" ${up ? `aria-label="${E.cardName(c)}"` : 'aria-label="carta virada"'}>${face}<div class="back"></div></div>`;
    };

    // =================================================================
    // Tabela das mãos (exemplos como nas tabelas de poker)
    // =================================================================
    const C = (r, s) => s * 13 + (r - 2); // carta pelo valor e naipe
    const HANDS = [
        { cat: 9, name: "Royal Flush", desc: "10, J, Q, K e Ás do mesmo naipe", cards: [[10, 0], [11, 0], [12, 0], [13, 0], [14, 0]], use: 5 },
        { cat: 8, name: "Straight Flush", desc: "5 cartas em sequência do mesmo naipe", cards: [[5, 3], [6, 3], [7, 3], [8, 3], [9, 3]], use: 5 },
        { cat: 7, name: "Quadra", desc: "4 cartas do mesmo valor", cards: [[14, 2], [14, 3], [14, 1], [14, 0], [8, 3]], use: 4 },
        { cat: 6, name: "Full House", desc: "uma trinca e um par juntos", cards: [[13, 3], [13, 1], [13, 0], [10, 3], [10, 0]], use: 5 },
        { cat: 5, name: "Flush", desc: "5 cartas do mesmo naipe, fora de ordem", cards: [[12, 3], [8, 3], [6, 3], [4, 3], [3, 3]], use: 5 },
        { cat: 4, name: "Sequência", desc: "5 cartas em sequência, naipes misturados", cards: [[2, 2], [3, 3], [4, 0], [5, 2], [6, 3]], use: 5 },
        { cat: 3, name: "Trinca", desc: "3 cartas do mesmo valor", cards: [[11, 2], [11, 3], [11, 1], [5, 3], [8, 2]], use: 3 },
        { cat: 2, name: "Dois Pares", desc: "dois pares de valores diferentes", cards: [[6, 0], [6, 3], [10, 3], [10, 2], [13, 2]], use: 4 },
        { cat: 1, name: "Um Par", desc: "2 cartas do mesmo valor", cards: [[14, 1], [14, 3], [2, 2], [6, 1], [8, 0]], use: 2 },
        { cat: 0, name: "Carta Alta", desc: "nenhum jogo: vale a maior carta", cards: [[13, 1], [11, 0], [10, 3], [6, 1], [3, 2]], use: 1 },
    ];
    const buildHandsTable = () => {
        $("hands-table").innerHTML = HANDS.map((h, i) => `
            <li data-cat="${h.cat}">
                <span class="num">${i + 1}</span>
                <span class="cards">${h.cards.map(([r, s], k) => cardHtml(C(r, s), { cls: k >= h.use ? "apaga" : "" })).join("")}</span>
                <span class="txt"><strong>${h.name}</strong><small>${h.desc}</small></span>
            </li>`).join("");
    };

    // =================================================================
    // Estado
    // =================================================================
    const ui = {
        table: $("table"), seats: $("seats"), board: $("board"), street: $("street"), pot: $("pot"), potValue: $("pot-value"),
        message: $("message"), toast: $("toast"), status: $("status"), moves: $("moves"), handNo: $("hand-no"),
        me: $("me"), cover: $("cover"), coverName: $("cover-name"), btnReveal: $("btn-reveal"), meMain: $("me-main"),
        hole: $("hole"), meName: $("me-name"), meChips: $("me-chips"), handName: $("hand-name"),
        controls: $("controls"), actionRow: $("action-row"), btnFold: $("btn-fold"), btnCall: $("btn-call"), btnRaise: $("btn-raise"),
        raiseBox: $("raise-box"), raiseRange: $("raise-range"), raiseMinus: $("raise-minus"), raisePlus: $("raise-plus"),
        raiseCancel: $("raise-cancel"), raiseOk: $("raise-ok"),
        btnNew: $("btn-new"), btnHint: $("btn-hint"), btnSound: $("btn-sound"), hintCard: $("hint-card"),
        overlay: $("overlay"), overlayIcon: $("overlay-icon"), overlayTitle: $("overlay-title"), overlayText: $("overlay-text"),
        overlayNew: $("overlay-new"), overlayClose: $("overlay-close"),
        level: $("level"), speed: $("speed"), mesa: $("mesa"), verso: $("verso"),
        setup: $("setup"), setupForm: $("setup-form"), setupCount: $("setup-count"), setupChips: $("setup-chips"),
        setupBlinds: $("setup-blinds"), setupUp: $("setup-up"), setupSeats: $("setup-seats"), setupCancel: $("setup-cancel"),
    };

    const CPU_NAMES = ["Cat", "Dino", "Dog", "Rex", "Bia", "Léo"];
    const DEFAULT_SEATS = [
        { name: "Você", human: true }, { name: "Cat", human: false }, { name: "Dino", human: false },
        { name: "Dog", human: false }, { name: "Rex", human: false }, { name: "Bia", human: false },
    ];
    const prefs = Object.assign({
        level: "medio", speed: "normal", mesa: "feltro", verso: "azul",
        count: "4", chips: "1000", blinds: "5", up: "10", seats: DEFAULT_SEATS,
    }, storage.get(PREFS_KEY) || {});
    const savePrefs = () => storage.set(PREFS_KEY, prefs);
    const SPEED = { devagar: 1500, normal: 850, rapida: 380 };

    let g = null;            // partida (engine)
    let gen = 0;             // muda a cada partida nova: cancela o que estava esperando
    let humans = [];         // lugares das pessoas
    let viewer = -1;         // de quem são as cartas mostradas embaixo
    let revealed = false;    // no modo amigos: a pessoa da vez já abriu as cartas
    let busy = false;        // algo animando (não aceita jogada)
    let handOver = false;
    let matchOver = false;
    let blindsEvery = 10;
    let animBoard = 0;       // quantas cartas da mesa já foram mostradas (as novas animam)
    let animDeal = false;    // acabou de dar as cartas (animar)
    let best = null;         // cartas vencedoras para destacar
    let winners = [];

    const multi = () => humans.length > 1;
    const humanTurn = () => g && g.phase === "turn" && g.players[g.toAct].human && !busy;
    const P = (i) => g.players[i];
    const who = (i) => (P(i).name);

    // =================================================================
    // Posições na mesa oval
    // =================================================================
    const viewerSeatForLayout = () => (humans.length === 1 ? humans[0] : 0);
    const isNarrow = () => (ui.table.clientWidth || 600) < 560;
    /** Os lugares das laterais entram um pouco na mesa quando ela é estreita (celular), para não sair da tela. */
    const seatRx = () => {
        const w = ui.table.clientWidth || 600;
        const narrow = w < 560;
        const half = narrow ? 46 : 64, margin = narrow ? 22 : 50;
        return 50 - Math.max(0, half - margin + 6) / w * 100;
    };
    // Celular em pé: lugares fixos (você embaixo, uma coluna de cada lado e um em cima), deixando o meio livre.
    // Ordem da vez: embaixo → esquerda (baixo, alto) → em cima → direita (alto, baixo).
    const NARROW = {
        2: ["b", "t"], 3: ["b", "lh", "rh"], 4: ["b", "lh", "t", "rh"],
        5: ["b", "ll", "lh", "rh", "rl"], 6: ["b", "ll", "lh", "t", "rh", "rl"],
    };
    /** Centro do lugar i, em % da mesa: { x, y }. */
    const spot = (i) => {
        const n = g.players.length;
        const k = (i - viewerSeatForLayout() + n) % n;
        const rx = seatRx();
        if (isNarrow()) {
            const s = NARROW[n][k];
            const x = s === "b" || s === "t" ? 50 : s[0] === "l" ? 50 - rx : 50 + rx;
            const y = { b: 100, t: 0, lh: 25, rh: 25, ll: 75, rl: 75 }[s];
            return { x, y };
        }
        // Quem vê fica embaixo; a vez gira no sentido horário (para a esquerda de quem joga).
        const a = (90 + k * 360 / n) * Math.PI / 180;
        return { x: 50 + rx * Math.cos(a), y: 50 + 50 * Math.sin(a) };
    };
    const pct = ({ x, y }) => `left:${x}%;top:${y}%`;
    /** As fichas apostadas ficam entre o lugar e o centro; o botão do dealer, ao lado delas. */
    const betSpot = (i) => {
        const { x, y } = spot(i);
        const [kx, ky] = isNarrow() ? [0.52, 0.5] : [0.62, 0.54];
        return { x: 50 + (x - 50) * kx, y: 50 + (y - 50) * ky };
    };
    const dealerSpot = (i) => {
        const s = spot(i), b = betSpot(i);
        const vx = s.x - 50, vy = s.y - 50, len = Math.hypot(vx, vy) || 1;
        return { x: b.x - (vy / len) * 9, y: b.y + (vx / len) * 9 };
    };

    // =================================================================
    // Desenho
    // =================================================================
    const seatCardsVisible = (p) => {
        if (p.folded || p.out) return false;
        if (g.result?.shown) return true;
        if (!humans.length) return true;          // só computadores: mostra tudo
        return !multi() && p.human;               // sozinho: as suas cartas sempre
    };

    function renderSeats() {
        const n = g.players.length;
        let html = "";
        g.players.forEach((p, i) => {
            const pos = spot(i);
            const ev = g.result?.shown && g.result.evals[i];
            const show = seatCardsVisible(p);
            const cls = ["seat",
                g.phase === "turn" && g.toAct === i && "ativo",
                p.folded && !p.out && "desistiu", p.out && "fora",
                winners.includes(i) && "vencedor",
                !p.human && g.phase === "turn" && g.toAct === i && "pensando"].filter(Boolean).join(" ");
            let acao = p.last || "", acaoCls = "";
            if (p.out) acao = "Sem fichas";
            else if (p.folded) acaoCls = "fold";
            else if (p.allIn) { acao = acao || "All-in"; acaoCls = "allin"; }
            if (g.result && g.result.won[i]) { acao = `+${fmt(g.result.won[i])}`; acaoCls = "ganhou"; }
            const cards = p.cards.length && !p.out && !p.folded
                ? p.cards.map((id, k) => {
                    const c = [];
                    if (animDeal) c.push("nova");
                    if (best && best.includes(id) && winners.includes(i)) c.push("melhor");
                    const extra = animDeal ? ` style="animation-delay:${(k * n + ((i - g.sbSeat + n) % n)) * 70}ms"` : "";
                    return cardHtml(id, { up: show, cls: c.join(" ") }).replace("<div class=", `<div${extra} class=`);
                }).join("")
                : "";
            html += `<div class="${cls}" style="${pct(pos)}">
                <div class="nome"><span class="tipo">${p.human ? "👤" : "🤖"}</span>${esc(p.name)}</div>
                <div class="mini">${cards}</div>
                <div class="fichas">${fmt(p.chips)} fichas</div>
                <div class="acao ${acaoCls}">${esc(acao)}</div><span class="dots"><i></i><i></i><i></i></span>
                ${ev ? `<div class="mao">${E.CATS[ev.cat]}</div>` : ""}
            </div>`;
            if (p.bet > 0 && !g.result) {
                html += `<div class="bet" style="${pct(betSpot(i))}"><span class="chip${p.bet >= g.bb * 4 ? " blue" : ""}"></span>${fmt(p.bet)}</div>`;
            }
        });
        if (g.dealer >= 0) {
            html += `<div class="dealer" style="${pct(dealerSpot(g.dealer))}" title="Dealer">D</div>`;
        }
        ui.seats.innerHTML = html;
    }

    function renderCenter() {
        let html = "";
        for (let k = 0; k < 5; k++) {
            const id = g.board[k];
            if (id === undefined) { html += '<div class="slot"></div>'; continue; }
            const cls = [];
            if (k >= animBoard) cls.push("vira");
            if (best && best.includes(id)) cls.push("melhor");
            const delay = k >= animBoard ? ` style="animation-delay:${(k - animBoard) * 160}ms"` : "";
            html += cardHtml(id, { cls: cls.join(" ") }).replace("<div class=", `<div${delay} class=`);
        }
        ui.board.innerHTML = html;
        animBoard = g.board.length;
        ui.street.textContent = g.result ? "Fim da mão" : E.STREETS[g.street];
        const pot = E.potTotal(g);
        ui.potValue.textContent = fmt(g.result ? 0 : pot);
        ui.pot.hidden = !!g.result && !pot;
    }

    function renderMe() {
        const show = viewer >= 0 && !P(viewer).out;
        const turn = humanTurn() && g.toAct === viewer;
        ui.me.classList.toggle("ativo", turn && (!multi() || revealed));
        // Modo amigos: cobre as cartas até a pessoa da vez tocar em "Ver minhas cartas".
        const needCover = multi() && humanTurn() && !revealed;
        ui.cover.hidden = !needCover;
        if (needCover) ui.coverName.textContent = who(g.toAct);
        const hideCards = multi() && !(turn && revealed) && !g.result?.shown;
        if (!show || hideCards || !humans.length) {
            ui.hole.innerHTML = "";
            ui.meName.textContent = !humans.length ? "Só computadores na mesa" : viewer >= 0 && P(viewer).out ? `${who(viewer)} está sem fichas` : multi() ? "Mesa com amigos" : "";
            ui.meChips.textContent = viewer >= 0 ? fmt(P(viewer).chips) : "—";
            ui.handName.textContent = multi() && g.phase === "turn" && !P(g.toAct).human ? `Vez de ${who(g.toAct)}…` : "";
            markCategory(-1);
        } else {
            const p = P(viewer);
            ui.hole.innerHTML = p.cards.map((id) => cardHtml(id, { cls: [animDeal && "nova", p.folded && "dobrada", best && winners.includes(viewer) && best.includes(id) && "melhor"].filter(Boolean).join(" ") })).join("");
            ui.meName.textContent = p.name;
            ui.meChips.textContent = fmt(p.chips);
            if (p.folded) { ui.handName.textContent = "Você desistiu desta mão"; markCategory(-1); }
            else if (p.cards.length) {
                const ev = E.evaluate([...p.cards, ...g.board]);
                ui.handName.textContent = `Sua mão: ${E.describe(ev)}`;
                markCategory(ev.cat);
            }
        }
        renderControls(turn && (!multi() || revealed));
    }

    function markCategory(cat) {
        document.querySelectorAll("#hands-table li").forEach((li) => li.classList.toggle("atual", Number(li.dataset.cat) === cat));
    }

    function renderControls(active) {
        ui.controls.hidden = !active && !(handOver && !matchOver);
        if (handOver && !matchOver) {
            ui.raiseBox.hidden = true;
            ui.actionRow.innerHTML = `<button class="btn primary act" id="btn-next" type="button" style="grid-column: 1 / -1">Próxima mão ▶</button>`;
            $("btn-next").addEventListener("click", nextHand);
            return;
        }
        if (!ui.actionRow.querySelector("#btn-fold")) ui.actionRow.replaceChildren(ui.btnFold, ui.btnCall, ui.btnRaise);
        if (!active) return;
        const o = E.options(g);
        const p = P(g.toAct);
        ui.btnFold.disabled = o.canCheck;
        ui.btnFold.title = o.canCheck ? "Ninguém apostou: dá para passar sem pôr fichas" : "Desistir (D)";
        ui.btnCall.textContent = o.canCheck ? "Passar" : o.toCall >= p.chips ? `Pagar ${fmt(o.toCall)} (tudo)` : `Pagar ${fmt(o.toCall)}`;
        ui.btnRaise.textContent = o.isBet ? "Apostar…" : "Aumentar…";
        ui.btnRaise.disabled = !o.canRaise;
        if (!ui.raiseBox.hidden) updateRaise();
    }

    function renderStatus() {
        let text = "", tone = "";
        if (!g) text = "Embaralhando…";
        else if (matchOver) { text = "Fim da partida"; tone = "fim"; }
        else if (handOver) { text = "Fim da mão · toque em Próxima mão"; tone = "fim"; }
        else if (g.phase === "turn") {
            const p = P(g.toAct);
            if (p.human) {
                tone = "vez";
                const o = E.options(g);
                text = multi() ? `Vez de ${p.name}` : "Sua vez";
                text += o.canCheck ? " · ninguém apostou" : ` · pagar ${fmt(o.toCall)}`;
            } else text = `Vez de ${p.name}…`;
        } else text = "Distribuindo…";
        ui.status.textContent = text;
        ui.status.dataset.tone = tone;
        ui.btnHint.disabled = !(humanTurn() && (!multi() || revealed));
        ui.handNo.textContent = g ? `· mão ${g.handNo} · blinds ${fmt(g.sb)}/${fmt(g.bb)}` : "";
    }

    function render() {
        if (!g) return;
        renderSeats();
        renderCenter();
        renderMe();
        renderStatus();
        animDeal = false;
    }

    const logLines = [];
    function addLog(html, cls = "") {
        logLines.push(`<li class="${cls}">${html}</li>`);
        if (logLines.length > 160) logLines.splice(0, logLines.length - 160);
        ui.moves.innerHTML = logLines.join("");
        ui.moves.scrollTop = ui.moves.scrollHeight;
    }
    let toastTimer = 0;
    function toast(text) {
        ui.toast.textContent = text;
        ui.toast.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => ui.toast.classList.remove("show"), 1800);
    }
    const message = (text) => { ui.message.textContent = text; };

    // =================================================================
    // Fluxo
    // =================================================================
    function newMatch() {
        gen++;
        const count = Number(prefs.count);
        const seats = prefs.seats.slice(0, count).map((s, i) => ({ name: (s.name || "").trim() || (s.human ? `Jogador ${i + 1}` : CPU_NAMES[i % CPU_NAMES.length]), human: s.human }));
        const sb = Number(prefs.blinds);
        g = E.newGame(seats, { chips: Number(prefs.chips), sb, bb: sb * 2 });
        humans = g.players.filter((p) => p.human).map((p) => p.seat);
        viewer = humans.length === 1 ? humans[0] : -1;
        blindsEvery = Number(prefs.up);
        matchOver = false;
        logLines.length = 0;
        ui.overlay.hidden = true;
        ui.hintCard.hidden = true;
        addLog(`Partida nova: ${g.players.length} jogadores, ${fmt(Number(prefs.chips))} fichas cada`, "mao");
        startHand();
    }

    function startHand() {
        const my = gen;
        if (blindsEvery && g.handNo > 0 && g.handNo % blindsEvery === 0) {
            E.raiseBlinds(g);
            toast(`Os blinds subiram: ${fmt(g.sb)} / ${fmt(g.bb)}`);
            addLog(`Blinds sobem para ${fmt(g.sb)}/${fmt(g.bb)}`, "mesa");
        }
        handOver = false;
        best = null;
        winners = [];
        revealed = false;
        animBoard = 0;
        animDeal = true;
        ui.raiseBox.hidden = true;
        ui.hintCard.hidden = true;
        message("");
        const phase = E.startHand(g);
        addLog(`Mão ${g.handNo} — dealer: ${esc(who(g.dealer))}`, "mao");
        addLog(`${esc(who(g.sbSeat))} small blind ${fmt(P(g.sbSeat).bet)} · ${esc(who(g.bbSeat))} big blind ${fmt(P(g.bbSeat).bet)}`);
        sound.deal(Math.min(8, g.players.filter(E.alive).length * 2));
        busy = true;
        render();
        setTimeout(() => { if (my !== gen) return; busy = false; proceed(phase); }, 700 + g.players.length * 120);
    }

    async function proceed(phase) {
        const my = gen;
        if (phase === "turn") {
            const p = P(g.toAct);
            if (p.human) {
                if (!multi()) viewer = p.seat;
                else { viewer = p.seat; revealed = false; }
                render();
                sound.turn();
                return;
            }
            render();
            await wait(SPEED[prefs.speed] * (0.8 + Math.random() * 0.5));
            if (my !== gen) return;
            const d = E.chooseAction(g, g.toAct, prefs.level);
            doAct(g.toAct, d.action, d.to);
            return;
        }
        if (phase === "street") {
            busy = true;
            render();
            await wait(g.runout ? 900 : 650);
            if (my !== gen) return;
            const next = E.dealStreet(g);
            const n = g.street === 1 ? 3 : 1;
            addLog(`${E.STREETS[g.street]}: ${g.board.slice(-n).map((id) => E.label(E.card(id))).join(" ")}`, "mesa");
            sound.flip();
            if (n === 3) { sound.deal(3); }
            busy = false;
            if (multi()) revealed = false;
            proceed(next);
            return;
        }
        // "showdown" ou "won"
        busy = true;
        render();
        await wait(500);
        if (my !== gen) return;
        busy = false;
        endHand();
    }

    function doAct(i, action, to) {
        const p = P(i);
        const before = p.bet;
        const phase = E.act(g, i, action, to);
        const put = p.bet - before;
        if (p.folded) sound.fold();
        else if (put > 0) sound.chips();
        else sound.check();
        addLog(`${esc(p.name)}: ${esc(p.last.toLowerCase())}`);
        if (p.human && multi()) revealed = false;
        ui.raiseBox.hidden = true;
        ui.hintCard.hidden = true;
        proceed(phase);
    }

    function endHand() {
        const res = E.showdown(g);
        handOver = true;
        winners = res.won.map((w, i) => (w > 0 ? i : -1)).filter((i) => i >= 0);
        if (res.shown) {
            // Mostra as cartas de quem chegou ao fim e destaca o jogo vencedor.
            g.players.filter(E.inHand).forEach((p) => {
                addLog(`${esc(p.name)} mostra ${p.cards.map((id) => E.label(E.card(id))).join(" ")} — ${E.describe(res.evals[p.seat])}`);
            });
            const top = winners[0];
            if (top !== undefined) {
                const bf = E.bestFive([...P(top).cards, ...g.board]);
                best = bf.main;
            }
        }
        const lines = [];
        res.pots.forEach((pot, k) => {
            const names = pot.winners.map(who).join(" e ");
            const side = res.pots.length > 1 ? (k === 0 ? "pote principal" : `pote lateral ${k}`) : "o pote";
            const how = res.shown ? ` com ${E.describe(res.evals[pot.winners[0]])}` : "";
            lines.push(`${names} ${pot.winners.length > 1 ? "dividem" : "leva"} ${side} (${fmt(pot.amount)})${how}`);
        });
        lines.forEach((l) => addLog(esc(l), "ganhou"));
        message(lines[0] + (lines.length > 1 ? " …" : ""));
        if (!res.shown) message(`${who(winners[0])} leva o pote: todos os outros desistiram`);
        ui.pot.classList.remove("pulse"); void ui.pot.offsetWidth; ui.pot.classList.add("pulse");
        const humanWon = winners.some((i) => P(i).human);
        humanWon || !humans.length ? sound.pot() : sound.check();

        const alive = g.players.filter(E.alive);
        const humansAlive = humans.filter((i) => !P(i).out);
        if (alive.length === 1) {
            matchOver = true;
            const w = alive[0];
            if (humans.length && !multi()) window.DinoRanking?.result("poker", "Contra o computador", w.human ? "v" : "d");
            showOverlay(w.human ? "🏆" : "🦖", w.human ? (multi() ? `${w.name} venceu!` : "Você venceu!") : `${w.name} venceu`,
                `${w.name} ficou com todas as ${fmt(w.chips)} fichas depois de ${g.handNo} mãos.`);
            if (w.human) { sound.win(); confetti(); } else sound.lose();
        } else if (humans.length && !humansAlive.length) {
            matchOver = true;
            if (!multi()) window.DinoRanking?.result("poker", "Contra o computador", "d");
            showOverlay("🦖", multi() ? "Todos sem fichas" : "Suas fichas acabaram",
                `Ainda restam ${alive.length} jogadores na mesa. Comece outra partida — as fichas são só de brincadeira!`);
            sound.lose();
        } else if (!humans.length) {
            // Só computadores: segue sozinho.
            const my = gen;
            setTimeout(() => { if (my === gen && handOver) nextHand(); }, SPEED[prefs.speed] * 3);
        }
        render();
    }

    function nextHand() {
        if (!handOver || matchOver) return;
        startHand();
    }

    function showOverlay(icon, title, text) {
        ui.overlayIcon.textContent = icon;
        ui.overlayTitle.textContent = title;
        ui.overlayText.textContent = text;
        ui.overlay.hidden = false;
    }

    // =================================================================
    // Jogadas da pessoa
    // =================================================================
    const canPlayNow = () => humanTurn() && (!multi() || revealed);

    function humanCall() {
        if (!canPlayNow()) return;
        const o = E.options(g);
        doAct(g.toAct, o.canCheck ? "check" : "call");
    }
    function humanFold() {
        if (!canPlayNow()) return;
        if (E.options(g).canCheck) { toast("Ninguém apostou: você pode passar de graça"); return; }
        doAct(g.toAct, "fold");
    }

    let raiseTo = 0;
    function openRaise() {
        if (!canPlayNow()) return;
        const o = E.options(g);
        if (!o.canRaise) return;
        ui.raiseRange.min = o.minTo;
        ui.raiseRange.max = o.maxTo;
        ui.raiseRange.step = g.sb;
        raiseTo = o.minTo;
        ui.raiseBox.hidden = false;
        updateRaise();
    }
    function setRaise(v) {
        const o = E.options(g);
        raiseTo = Math.max(o.minTo, Math.min(o.maxTo, Math.round(v / g.sb) * g.sb));
        if (v >= o.maxTo) raiseTo = o.maxTo;
        updateRaise();
    }
    function updateRaise() {
        const o = E.options(g);
        ui.raiseRange.value = raiseTo;
        const all = raiseTo >= o.maxTo;
        ui.raiseOk.textContent = all ? `Tudo (all-in ${fmt(raiseTo)})` : o.isBet ? `Apostar ${fmt(raiseTo)}` : `Aumentar para ${fmt(raiseTo)}`;
    }
    const preset = (kind) => {
        const o = E.options(g);
        const potAfterCall = o.pot + o.toCall;
        const v = { min: o.minTo, half: o.currentBet + potAfterCall / 2, pot: o.currentBet + potAfterCall, all: o.maxTo }[kind];
        setRaise(v);
    };
    function confirmRaise() {
        if (!canPlayNow() || ui.raiseBox.hidden) return;
        doAct(g.toAct, "raise", raiseTo);
    }

    function hint() {
        if (!canPlayNow()) return;
        const i = g.toAct;
        const p = P(i);
        const o = E.options(g);
        const opps = g.players.filter((q, j) => j !== i && E.inHand(q)).length;
        const eq = E.equity(p.cards, g.board, opps, 2000);
        const fair = 1 / (opps + 1);
        const need = o.toCall / Math.max(1, o.pot + o.toCall);
        const pct = (x) => `${Math.round(x * 100)}%`;
        let tip;
        if (eq / fair > 1.8 && o.canRaise) tip = o.isBet ? "Mão forte: <b>aposte</b>." : "Mão forte: <b>aumente</b>.";
        else if (o.canCheck) tip = eq / fair > 1.25 && o.canRaise ? "Mão boa: dá para <b>apostar</b> um pouco ou <b>passar</b>." : "Ninguém apostou: <b>passe</b> e veja a próxima carta de graça.";
        else if (eq > need) tip = `Vale <b>pagar</b>: você precisa ganhar ${pct(need)} das vezes e sua chance é ${pct(eq)}.`;
        else tip = `Melhor <b>desistir</b>: para pagar ${fmt(o.toCall)} você precisaria ganhar ${pct(need)} das vezes.`;
        ui.hintCard.innerHTML = `💡 Chance de ganhar contra ${opps} ${opps === 1 ? "jogador" : "jogadores"}: <b>${pct(eq)}</b>
            <div class="meter"><i style="width:${Math.round(eq * 100)}%"></i></div>${tip}
            <div class="note">A chance é uma estimativa: o jogo simula as cartas que faltam milhares de vezes.</div>`;
        ui.hintCard.hidden = false;
        sound.hint();
    }

    // =================================================================
    // Configurar a partida
    // =================================================================
    function renderSetupSeats() {
        const n = Number(ui.setupCount.value);
        while (prefs.seats.length < 6) prefs.seats.push({ ...DEFAULT_SEATS[prefs.seats.length] });
        ui.setupSeats.innerHTML = prefs.seats.slice(0, n).map((s, i) => `
            <div class="seat-row" data-i="${i}">
                <span class="n">${i + 1}</span>
                <input type="text" maxlength="12" value="${esc(s.name)}" aria-label="Nome do jogador ${i + 1}" placeholder="${s.human ? `Jogador ${i + 1}` : CPU_NAMES[i]}">
                <span class="type-toggle" role="group" aria-label="Quem joga">
                    <button type="button" data-h="1" class="${s.human ? "on" : ""}">👤 Pessoa</button>
                    <button type="button" data-h="0" class="${s.human ? "" : "on"}">🤖 Computador</button>
                </span>
            </div>`).join("");
    }
    function readSetupSeats() {
        ui.setupSeats.querySelectorAll(".seat-row").forEach((row) => {
            const i = Number(row.dataset.i);
            prefs.seats[i].name = row.querySelector("input").value.trim();
        });
    }
    function openSetup() {
        ui.setupCount.value = prefs.count;
        ui.setupChips.value = prefs.chips;
        ui.setupBlinds.value = prefs.blinds;
        ui.setupUp.value = prefs.up;
        renderSetupSeats();
        ui.setup.hidden = false;
    }
    ui.setupCount.addEventListener("change", () => { readSetupSeats(); renderSetupSeats(); });
    ui.setupSeats.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-h]");
        if (!b) return;
        readSetupSeats();
        const i = Number(b.closest(".seat-row").dataset.i);
        const s = prefs.seats[i];
        const human = b.dataset.h === "1";
        if (s.human !== human) {
            // Troca o nome padrão junto com o tipo.
            if (human && (!s.name || CPU_NAMES.includes(s.name))) s.name = i === 0 ? "Você" : `Jogador ${i + 1}`;
            if (!human && (!s.name || s.name === "Você" || /^Jogador \d$/.test(s.name))) s.name = CPU_NAMES[i];
        }
        s.human = human;
        renderSetupSeats();
    });
    ui.setupForm.addEventListener("submit", (e) => {
        e.preventDefault();
        readSetupSeats();
        Object.assign(prefs, { count: ui.setupCount.value, chips: ui.setupChips.value, blinds: ui.setupBlinds.value, up: ui.setupUp.value });
        savePrefs();
        ui.setup.hidden = true;
        sound.ensure();
        newMatch();
    });
    ui.setupCancel.addEventListener("click", () => { ui.setup.hidden = true; });

    // =================================================================
    // Eventos
    // =================================================================
    ui.btnCall.addEventListener("click", humanCall);
    ui.btnFold.addEventListener("click", humanFold);
    ui.btnRaise.addEventListener("click", () => (ui.raiseBox.hidden ? openRaise() : (ui.raiseBox.hidden = true)));
    ui.raiseCancel.addEventListener("click", () => { ui.raiseBox.hidden = true; });
    ui.raiseOk.addEventListener("click", confirmRaise);
    ui.raiseRange.addEventListener("input", () => setRaise(Number(ui.raiseRange.value)));
    ui.raiseMinus.addEventListener("click", () => setRaise(raiseTo - g.bb));
    ui.raisePlus.addEventListener("click", () => setRaise(raiseTo + g.bb));
    ui.raiseBox.querySelectorAll("[data-preset]").forEach((b) => b.addEventListener("click", () => preset(b.dataset.preset)));
    ui.btnReveal.addEventListener("click", () => { revealed = true; sound.flip(); render(); });
    ui.btnHint.addEventListener("click", hint);
    ui.btnNew.addEventListener("click", openSetup);
    ui.overlayNew.addEventListener("click", () => { ui.overlay.hidden = true; openSetup(); });
    ui.overlayClose.addEventListener("click", () => { ui.overlay.hidden = true; });
    ui.status.addEventListener("click", () => { if (matchOver && ui.overlay.hidden) ui.overlay.hidden = false; });

    const updateSoundBtn = () => {
        ui.btnSound.textContent = sound.enabled ? "🔊" : "🔇";
        ui.btnSound.setAttribute("aria-pressed", String(sound.enabled));
    };
    const toggleSound = () => {
        sound.enabled = !sound.enabled;
        storage.set(SOUND_KEY, sound.enabled);
        updateSoundBtn();
        if (sound.enabled) sound.turn();
    };
    ui.btnSound.addEventListener("click", toggleSound);

    const bindPref = (el, key, after) => el.addEventListener("change", () => { prefs[key] = el.value; savePrefs(); after?.(); });
    bindPref(ui.level, "level");
    bindPref(ui.speed, "speed");
    bindPref(ui.mesa, "mesa", () => { document.body.dataset.mesa = ui.mesa.value; });
    bindPref(ui.verso, "verso", () => { document.body.dataset.verso = ui.verso.value; });

    window.addEventListener("keydown", (e) => {
        if (e.target.closest("select, input") || e.ctrlKey || e.metaKey || e.altKey) return;
        if (!ui.setup.hidden) return;
        sound.ensure();
        const k = e.key.toLowerCase();
        if (k === "enter") {
            if (!ui.raiseBox.hidden) confirmRaise();
            else if (multi() && humanTurn() && !revealed) ui.btnReveal.click();
            else if (handOver && !matchOver) nextHand();
            else return;
            e.preventDefault();
        } else if (k === "escape") ui.raiseBox.hidden = true;
        else if (k === "p" || k === "c" || k === " ") { e.preventDefault(); humanCall(); }
        else if (k === "a" || k === "r") (ui.raiseBox.hidden ? openRaise() : confirmRaise());
        else if (k === "d" || k === "f") humanFold();
        else if (k === "h") hint();
        else if (k === "n") openSetup();
        else if (k === "m") toggleSound();
    });

    let resizeRaf = 0;
    new ResizeObserver(() => {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = requestAnimationFrame(() => g && renderSeats());
    }).observe(ui.table);

    // =================================================================
    // Confete
    // =================================================================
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
    // Início
    // =================================================================
    ui.level.value = prefs.level;
    ui.speed.value = prefs.speed;
    ui.mesa.value = prefs.mesa;
    ui.verso.value = prefs.verso;
    document.body.dataset.mesa = prefs.mesa;
    document.body.dataset.verso = prefs.verso;
    updateSoundBtn();
    buildHandsTable();
    newMatch();
})();
