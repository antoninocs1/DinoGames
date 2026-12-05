/* =====================================================================
   Poker (2 cartas na mão + 5 na mesa, a regra mais jogada) — regras, valor das mãos, apostas e computador
   ---------------------------------------------------------------------
   Carta: { id, s, r }  s = naipe (0 ♠, 1 ♥, 2 ♦, 3 ♣), r = 2 … 14 (14 = Ás).
   As fichas são só pontos do jogo: não valem dinheiro.
   ===================================================================== */
(() => {
    "use strict";

    const SUITS = ["♠", "♥", "♦", "♣"];
    const SUIT_NAMES = ["espadas", "copas", "ouros", "paus"];
    const RANKS = ["", "", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
    const RANK_ONE = ["", "", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Valete", "Dama", "Rei", "Ás"];
    const RANK_MANY = ["", "", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Valetes", "Damas", "Reis", "Ases"];
    const CATS = ["Carta Alta", "Um Par", "Dois Pares", "Trinca", "Sequência", "Flush", "Full House", "Quadra", "Straight Flush", "Royal Flush"];
    const STREETS = ["Pré-flop", "Flop", "Turn", "River"];

    const card = (id) => ({ id, s: Math.floor(id / 13), r: (id % 13) + 2 });
    const isRed = (c) => c.s === 1 || c.s === 2;
    const cardName = (c) => `${RANK_ONE[c.r]} de ${SUIT_NAMES[c.s]}`;
    const label = (c) => `${RANKS[c.r]}${SUITS[c.s]}`;

    const shuffle = (arr) => {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    };

    // =================================================================
    // Valor da mão (as 5 melhores entre 2 a 7 cartas)
    // =================================================================
    const straightHigh = (mask) => {
        if (mask & (1 << 14)) mask |= 1 << 1; // Ás vale 1 na sequência A-2-3-4-5
        for (let h = 14; h >= 5; h--) {
            const need = 0b11111 << (h - 4);
            if ((mask & need) === need) return h;
        }
        return 0;
    };

    /** Avalia ids de cartas. score maior = mão melhor; cat 0 (Carta Alta) … 9 (Royal Flush). */
    const evaluate = (ids) => {
        const counts = new Array(15).fill(0);
        const suitCount = [0, 0, 0, 0];
        const suitMask = [0, 0, 0, 0];
        let mask = 0;
        for (const id of ids) {
            const r = (id % 13) + 2, s = (id / 13) | 0;
            counts[r]++;
            suitCount[s]++;
            suitMask[s] |= 1 << r;
            mask |= 1 << r;
        }
        const pack = (cat, ks) => {
            let score = cat;
            for (let i = 0; i < 5; i++) score = score * 16 + (ks[i] || 0);
            return { score, cat, ks };
        };
        const flushSuit = suitCount.findIndex((n) => n >= 5);
        if (flushSuit >= 0) {
            const sh = straightHigh(suitMask[flushSuit]);
            if (sh) return { ...pack(sh === 14 ? 9 : 8, [sh]), suit: flushSuit };
        }
        const quads = [], trips = [], pairs = [], singles = [];
        for (let r = 14; r >= 2; r--) {
            if (counts[r] === 4) quads.push(r);
            else if (counts[r] === 3) trips.push(r);
            else if (counts[r] === 2) pairs.push(r);
            else if (counts[r] === 1) singles.push(r);
        }
        const rest = (exclude) => {
            const out = [];
            for (let r = 14; r >= 2; r--) if (counts[r] && !exclude.includes(r)) out.push(r);
            return out;
        };
        if (quads.length) return pack(7, [quads[0], rest([quads[0]])[0]]);
        if (trips.length && (trips.length > 1 || pairs.length)) {
            const pair = Math.max(trips[1] || 0, pairs[0] || 0);
            return pack(6, [trips[0], pair]);
        }
        if (flushSuit >= 0) {
            const ks = [];
            for (let r = 14; r >= 2 && ks.length < 5; r--) if (suitMask[flushSuit] & (1 << r)) ks.push(r);
            return { ...pack(5, ks), suit: flushSuit };
        }
        const sh = straightHigh(mask);
        if (sh) return pack(4, [sh]);
        if (trips.length) return pack(3, [trips[0], ...rest([trips[0]]).slice(0, 2)]);
        if (pairs.length >= 2) return pack(2, [pairs[0], pairs[1], rest([pairs[0], pairs[1]])[0]]);
        if (pairs.length) return pack(1, [pairs[0], ...rest([pairs[0]]).slice(0, 3)]);
        return pack(0, singles.slice(0, 5));
    };

    /** Nome da mão em português, ex.: "Um Par de Reis", "Full House: Reis com 8". */
    const describe = (ev) => {
        const k = ev.ks;
        switch (ev.cat) {
            case 9: return "Royal Flush";
            case 8: return `Straight Flush até o ${RANK_ONE[k[0]]}`;
            case 7: return `Quadra de ${RANK_MANY[k[0]]}`;
            case 6: return `Full House: ${RANK_MANY[k[0]]} com ${RANK_MANY[k[1]]}`;
            case 5: return `Flush de ${SUIT_NAMES[ev.suit]} (${RANK_ONE[k[0]]} alto)`;
            case 4: return `Sequência até o ${RANK_ONE[k[0]]}`;
            case 3: return `Trinca de ${RANK_MANY[k[0]]}`;
            case 2: return `Dois Pares: ${RANK_MANY[k[0]]} e ${RANK_MANY[k[1]]}`;
            case 1: return `Um Par de ${RANK_MANY[k[0]]}`;
            default: return `Carta Alta: ${RANK_ONE[k[0]]}`;
        }
    };

    /** As 5 cartas que formam a melhor mão (para destacar na mesa). */
    const bestFive = (ids) => {
        let best = ids.slice(0, 5), bestScore = -1;
        const n = ids.length;
        const pick = (five) => { const sc = evaluate(five).score; if (sc > bestScore) { bestScore = sc; best = five; } };
        if (n <= 5) pick(ids.slice());
        else if (n === 6) for (let a = 0; a < 6; a++) pick(ids.filter((_, i) => i !== a));
        else for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) pick(ids.filter((_, i) => i !== a && i !== b));
        // Só as cartas que "contam" (o par, a trinca…); as laterais ficam de fora do destaque.
        const ev = evaluate(best);
        if (ev.cat === 1 || ev.cat === 2 || ev.cat === 3 || ev.cat === 7) {
            const main = ev.cat === 2 ? [ev.ks[0], ev.ks[1]] : [ev.ks[0]];
            return { all: best, main: best.filter((id) => main.includes((id % 13) + 2)) };
        }
        if (ev.cat === 0) return { all: best, main: best.filter((id) => (id % 13) + 2 === ev.ks[0]) };
        return { all: best, main: best };
    };

    // =================================================================
    // Chance de ganhar (simulação de Monte Carlo)
    // =================================================================
    const equity = (hole, board, opponents, iters = 400) => {
        if (opponents < 1) return 1;
        const known = new Set([...hole, ...board]);
        const rest = [];
        for (let id = 0; id < 52; id++) if (!known.has(id)) rest.push(id);
        const needBoard = 5 - board.length;
        const need = needBoard + opponents * 2;
        let total = 0;
        const deck = rest.slice();
        for (let it = 0; it < iters; it++) {
            for (let i = 0; i < need; i++) {
                const j = i + Math.floor(Math.random() * (deck.length - i));
                const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
            }
            const full = board.concat(deck.slice(0, needBoard));
            const mine = evaluate(hole.concat(full)).score;
            let best = 0, ties = 0, lost = false;
            for (let o = 0; o < opponents; o++) {
                const s = evaluate([deck[needBoard + o * 2], deck[needBoard + o * 2 + 1], ...full]).score;
                if (s > mine) { lost = true; break; }
                if (s === mine) ties++;
                best = Math.max(best, s);
            }
            if (!lost) total += 1 / (ties + 1);
        }
        return total / iters;
    };

    // =================================================================
    // Partida e mãos
    // =================================================================
    /** players: [{ name, human }] */
    const newGame = (players, { chips = 1000, sb = 5, bb = 10 } = {}) => ({
        players: players.map((p, i) => ({ seat: i, name: p.name, human: !!p.human, chips, cards: [], folded: false, allIn: false, bet: 0, total: 0, out: false, needAct: false, last: "" })),
        dealer: -1, handNo: 0, sb, bb, board: [], deck: [], street: 0, currentBet: 0, minRaise: bb, toAct: -1, result: null,
    });

    const nextSeat = (g, from, ok) => {
        const n = g.players.length;
        for (let k = 1; k <= n; k++) {
            const i = (from + k) % n;
            if (ok(g.players[i])) return i;
        }
        return -1;
    };
    const alive = (p) => !p.out;
    const inHand = (p) => !p.out && !p.folded;
    const canAct = (p) => inHand(p) && !p.allIn;
    const potTotal = (g) => g.players.reduce((s, p) => s + p.total, 0);

    const putIn = (g, p, amount) => {
        const a = Math.min(amount, p.chips);
        p.chips -= a;
        p.bet += a;
        p.total += a;
        if (p.chips === 0) p.allIn = true;
        return a;
    };

    /** Começa uma mão: passa o botão, põe os blinds e dá 2 cartas para cada um. */
    const startHand = (g) => {
        g.handNo++;
        g.players.forEach((p) => Object.assign(p, { cards: [], folded: p.out, allIn: false, bet: 0, total: 0, needAct: false, last: "" }));
        g.dealer = g.dealer < 0 ? nextSeat(g, Math.floor(Math.random() * g.players.length) - 1, alive) : nextSeat(g, g.dealer, alive);
        const live = g.players.filter(alive).length;
        // Mano a mano: o dealer é o small blind e fala primeiro antes do flop.
        g.sbSeat = live === 2 ? g.dealer : nextSeat(g, g.dealer, alive);
        g.bbSeat = nextSeat(g, g.sbSeat, alive);
        g.deck = shuffle(Array.from({ length: 52 }, (_, i) => i));
        g.board = [];
        g.street = 0;
        g.result = null;
        const sbP = g.players[g.sbSeat], bbP = g.players[g.bbSeat];
        putIn(g, sbP, g.sb); sbP.last = `Small blind ${sbP.bet}`;
        putIn(g, bbP, g.bb); bbP.last = `Big blind ${bbP.bet}`;
        g.currentBet = g.bb;
        g.minRaise = g.bb;
        for (let round = 0; round < 2; round++) {
            let i = g.sbSeat;
            for (let k = 0; k < live; k++) { g.players[i].cards.push(g.deck.pop()); i = nextSeat(g, i, alive); }
        }
        g.players.forEach((p) => { p.needAct = canAct(p); });
        g.toAct = -1;
        return settle(g, g.bbSeat);
    };

    /** O que pode fazer quem está na vez. */
    const options = (g, i = g.toAct) => {
        const p = g.players[i];
        const toCall = Math.min(g.currentBet - p.bet, p.chips);
        const maxTo = p.bet + p.chips;
        const minTo = Math.min(maxTo, g.currentBet + g.minRaise);
        const others = g.players.some((q, j) => j !== i && canAct(q));
        return {
            toCall, canCheck: toCall === 0,
            canRaise: p.chips > toCall && others,
            minTo, maxTo, bet: p.bet, currentBet: g.currentBet, pot: potTotal(g), isBet: g.currentBet === 0,
        };
    };

    /** action: "fold" | "check" | "call" | "raise" (to = total da aposta nesta rodada). */
    const act = (g, i, action, to = 0) => {
        const p = g.players[i];
        const o = options(g, i);
        if (action === "check" && !o.canCheck) action = "call";
        if (action === "raise" && !o.canRaise) action = o.canCheck ? "check" : "call";
        if (action === "fold" && o.canCheck) action = "check"; // desistir de graça não faz sentido
        if (action === "fold") { p.folded = true; p.last = "Desistiu"; }
        else if (action === "check") { p.last = "Passou"; }
        else if (action === "call") { const a = putIn(g, p, o.toCall); p.last = p.allIn ? `All-in ${p.bet}` : `Pagou ${a}`; }
        else {
            to = Math.max(o.minTo, Math.min(o.maxTo, Math.round(to)));
            const raiseBy = to - g.currentBet;
            const wasBet = g.currentBet === 0;
            putIn(g, p, to - p.bet);
            if (raiseBy >= g.minRaise) g.minRaise = raiseBy;
            g.currentBet = Math.max(g.currentBet, p.bet);
            g.players.forEach((q, j) => { if (j !== i && canAct(q) && q.bet < g.currentBet) q.needAct = true; });
            p.last = p.allIn ? `All-in ${p.bet}` : wasBet ? `Apostou ${p.bet}` : `Aumentou para ${p.bet}`;
        }
        p.needAct = false;
        p.lastAction = action;
        return settle(g, i);
    };

    /**
     * Depois de cada ação: diz o que vem a seguir.
     *  "turn"    → g.toAct deve agir
     *  "street"  → a rodada de apostas acabou: chamar dealStreet
     *  "showdown"→ mostrar as cartas: chamar showdown
     *  "won"     → todos desistiram menos um: chamar showdown (paga sem mostrar)
     */
    const settle = (g, from = g.toAct) => {
        const left = g.players.filter(inHand);
        if (left.length === 1) { g.phase = "won"; return g.phase; }
        const pending = g.players.filter((p) => canAct(p) && (p.needAct || p.bet < g.currentBet));
        if (pending.length) {
            g.toAct = nextSeat(g, from, (p) => canAct(p) && (p.needAct || p.bet < g.currentBet));
            g.phase = "turn";
            return g.phase;
        }
        g.toAct = -1;
        g.phase = g.street === 3 ? "showdown" : "street";
        return g.phase;
    };

    /** Vira o flop (3), o turn ou o river e abre uma nova rodada de apostas. */
    const dealStreet = (g) => {
        g.deck.pop(); // queima uma carta, como na mesa de verdade
        const n = g.street === 0 ? 3 : 1;
        for (let k = 0; k < n; k++) g.board.push(g.deck.pop());
        g.street++;
        g.players.forEach((p) => { p.bet = 0; p.needAct = canAct(p); if (!p.folded && !p.allIn) p.last = ""; });
        g.currentBet = 0;
        g.minRaise = g.bb;
        // Se só um (ou nenhum) ainda pode apostar, as cartas saem até o fim sem apostas.
        if (g.players.filter(canAct).length < 2) {
            g.players.forEach((p) => { p.needAct = false; });
            g.toAct = -1;
            g.phase = g.street === 3 ? "showdown" : "street";
            g.runout = true;
            return g.phase;
        }
        g.runout = false;
        g.toAct = -1;
        return settle(g, g.dealer);
    };

    /** Divide o pote (com potes laterais quando alguém foi all-in). */
    const showdown = (g) => {
        const players = g.players;
        const live = players.filter(inHand);
        const evals = {};
        const shown = g.phase === "showdown";
        if (shown) live.forEach((p) => { evals[p.seat] = evaluate([...p.cards, ...g.board]); });
        const levels = [...new Set(live.map((p) => p.total))].sort((a, b) => a - b);
        const pots = [];
        let prev = 0;
        levels.forEach((L, li) => {
            let amount = 0;
            players.forEach((p) => {
                const cap = li === levels.length - 1 ? Infinity : L; // o que sobrar de quem desistiu vai para o último pote
                amount += Math.max(0, Math.min(p.total, cap) - Math.min(p.total, prev));
            });
            const eligible = live.filter((p) => p.total >= L);
            if (amount > 0) pots.push({ amount, eligible });
            prev = L;
        });
        const won = new Array(players.length).fill(0);
        const potResults = pots.map((pot) => {
            let winners = pot.eligible;
            if (shown && winners.length > 1) {
                const best = Math.max(...winners.map((p) => evals[p.seat].score));
                winners = winners.filter((p) => evals[p.seat].score === best);
            }
            const share = Math.floor(pot.amount / winners.length);
            let odd = pot.amount - share * winners.length;
            // Fichas que sobram na divisão vão para quem está mais perto, à esquerda do dealer.
            const order = winners.slice().sort((a, b) => ((a.seat - g.dealer - 1 + players.length) % players.length) - ((b.seat - g.dealer - 1 + players.length) % players.length));
            order.forEach((p) => { const extra = odd > 0 ? 1 : 0; odd -= extra; won[p.seat] += share + extra; });
            return { amount: pot.amount, winners: winners.map((p) => p.seat) };
        });
        players.forEach((p, i) => { p.chips += won[i]; });
        players.forEach((p) => { if (p.chips === 0) p.out = true; });
        g.result = { shown, evals, pots: potResults, won };
        g.phase = "done";
        return g.result;
    };

    /** Sobe os blinds (dobra) */
    const raiseBlinds = (g) => { g.sb *= 2; g.bb *= 2; };

    // =================================================================
    // Computador
    // =================================================================
    const LEVELS = {
        facil: { iters: 120, noise: 0.18, aggro: 0.5, bluff: 0.03, loose: 0.12 },
        medio: { iters: 300, noise: 0.07, aggro: 1, bluff: 0.07, loose: 0.04 },
        dificil: { iters: 700, noise: 0.02, aggro: 1.25, bluff: 0.11, loose: 0 },
    };
    const roundTo = (v, step) => Math.max(step, Math.round(v / step) * step);

    /** Escolhe a jogada: { action, to, eq } */
    const chooseAction = (g, i, level = "medio") => {
        const L = LEVELS[level] || LEVELS.medio;
        const p = g.players[i];
        const o = options(g, i);
        const opps = g.players.filter((q, j) => j !== i && inHand(q)).length;
        const eq = equity(p.cards, g.board, opps, L.iters);
        const e = Math.max(0, Math.min(1, eq + (Math.random() * 2 - 1) * L.noise));
        const pot = o.pot;
        const odds = o.toCall / Math.max(1, pot + o.toCall);
        const fair = 1 / (opps + 1); // a parte de cada um se as mãos fossem iguais
        const strength = e / fair;  // >1 = melhor que a média da mesa
        const step = g.sb;
        const raiseTo = (frac) => {
            const size = Math.max(g.minRaise, roundTo(pot * frac, step));
            let to = o.currentBet + size;
            if (to >= o.maxTo * 0.8) to = o.maxTo;
            return Math.max(o.minTo, Math.min(o.maxTo, to));
        };
        const r = Math.random();
        // Mão muito forte: aposta ou aumenta (às vezes só paga, para disfarçar).
        if (o.canRaise && strength > 1.9 - 0.25 * L.aggro && e > 0.55) {
            if (r < 0.15 && level !== "facil" && g.street < 3) return { action: o.canCheck ? "check" : "call", eq };
            return { action: "raise", to: raiseTo(0.55 + Math.random() * 0.5 * L.aggro), eq };
        }
        // Mão boa: aposta quando ninguém apostou; paga uma aposta.
        if (strength > 1.3) {
            if (o.canCheck) return o.canRaise && r < 0.55 * L.aggro ? { action: "raise", to: raiseTo(0.4 + Math.random() * 0.3), eq } : { action: "check", eq };
            if (e > odds) return { action: "call", eq };
        }
        // Blefe de vez em quando, quando dá para apostar de graça.
        if (o.canCheck) {
            if (o.canRaise && r < L.bluff && g.street > 0) return { action: "raise", to: raiseTo(0.5), eq };
            return { action: "check", eq };
        }
        // Paga se a chance compensa o que custa (com uma folga no nível fácil).
        if (e + L.loose > odds + 0.03 || (o.toCall <= g.bb && g.street === 0 && e > fair * 0.75)) return { action: "call", eq };
        return { action: "fold", eq };
    };

    window.PokerEngine = {
        SUITS, SUIT_NAMES, RANKS, RANK_ONE, RANK_MANY, CATS, STREETS,
        card, isRed, cardName, label, evaluate, describe, bestFive, equity,
        newGame, startHand, options, act, dealStreet, showdown, raiseBlinds, chooseAction,
        potTotal, inHand, canAct, alive, nextSeat,
    };
})();
