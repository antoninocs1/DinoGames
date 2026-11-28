/* =====================================================================
   Paciência (Klondike) — regras, pontos, desfazer e dicas
   ---------------------------------------------------------------------
   Carta: { id, s, r, up }  s = naipe (0 ♠, 1 ♥, 2 ♦, 3 ♣), r = 1 (Ás) … 13 (Rei).
   Origem de um movimento:  { from: "waste" } · { from: "found", i } · { from: "tab", i, k }
   Destino:                 { to: "found", i } · { to: "tab", i }
   ===================================================================== */
(() => {
    "use strict";

    const SUITS = ["♠", "♥", "♦", "♣"];
    const SUIT_NAMES = ["espadas", "copas", "ouros", "paus"];
    const RANKS = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
    const RANK_NAMES = ["", "Ás", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Valete", "Dama", "Rei"];
    const isRed = (c) => c.s === 1 || c.s === 2;
    const cardName = (c) => `${RANK_NAMES[c.r]} de ${SUIT_NAMES[c.s]}`;

    // Pontos (modelo clássico): o placar nunca fica negativo.
    const PTS = { wasteToTab: 5, toFound: 10, flip: 5, foundToTab: -15, recycle1: -100, recycle3: -20 };

    const shuffle = (arr) => {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    };

    /** Partida nova: 7 colunas (1 a 7 cartas, a de cima virada) e o monte com as 24 restantes. */
    const deal = (draw = 1) => {
        const deck = shuffle(Array.from({ length: 52 }, (_, id) => ({ id, s: Math.floor(id / 13), r: (id % 13) + 1, up: false })));
        const tab = Array.from({ length: 7 }, () => []);
        for (let row = 0; row < 7; row++) {
            for (let col = row; col < 7; col++) tab[col].push(deck.pop());
        }
        tab.forEach((pile) => { pile[pile.length - 1].up = true; });
        return { draw, stock: deck, waste: [], found: [[], [], [], []], tab, score: 0, moves: 0, recycles: 0, history: [] };
    };

    const clone = (st) => ({
        stock: st.stock.map((c) => ({ ...c })), waste: st.waste.map((c) => ({ ...c })),
        found: st.found.map((p) => p.map((c) => ({ ...c }))), tab: st.tab.map((p) => p.map((c) => ({ ...c }))),
        score: st.score, moves: st.moves, recycles: st.recycles,
    });
    const snapshot = (st) => {
        st.history.push(clone(st));
        if (st.history.length > 300) st.history.shift();
    };
    const addScore = (st, pts) => { st.score = Math.max(0, st.score + pts); };

    /** Cartas que saem da origem (do topo da pilha; na coluna, da carta k até o fim). */
    const cardsAt = (st, src) => {
        if (src.from === "waste") return st.waste.length ? [st.waste[st.waste.length - 1]] : [];
        if (src.from === "found") { const p = st.found[src.i]; return p.length ? [p[p.length - 1]] : []; }
        const pile = st.tab[src.i];
        if (src.k == null || src.k < 0 || src.k >= pile.length || !pile[src.k].up) return [];
        return pile.slice(src.k);
    };

    /** A carta (ou grupo) pode ir para o destino? */
    const canMove = (st, src, dst) => {
        const cards = cardsAt(st, src);
        if (!cards.length) return false;
        const first = cards[0];
        if (dst.to === "found") {
            if (cards.length !== 1 || (src.from === "found" && src.i === dst.i)) return false;
            const p = st.found[dst.i];
            if (!p.length) return first.r === 1;
            const top = p[p.length - 1];
            return top.s === first.s && first.r === top.r + 1;
        }
        if (src.from === "tab" && src.i === dst.i) return false;
        const pile = st.tab[dst.i];
        if (!pile.length) return first.r === 13; // coluna vazia: só o Rei
        const top = pile[pile.length - 1];
        return top.up && isRed(top) !== isRed(first) && first.r === top.r - 1;
    };

    /** Faz o movimento (já conferido) e devolve true se virou uma carta da coluna. */
    const move = (st, src, dst) => {
        if (!canMove(st, src, dst)) return null;
        snapshot(st);
        let cards;
        if (src.from === "waste") cards = [st.waste.pop()];
        else if (src.from === "found") cards = [st.found[src.i].pop()];
        else cards = st.tab[src.i].splice(src.k);
        const target = dst.to === "found" ? st.found[dst.i] : st.tab[dst.i];
        target.push(...cards);
        if (dst.to === "found") addScore(st, PTS.toFound);
        else if (src.from === "waste") addScore(st, PTS.wasteToTab);
        else if (src.from === "found") addScore(st, PTS.foundToTab);
        let flipped = null;
        if (src.from === "tab") {
            const pile = st.tab[src.i];
            const top = pile[pile.length - 1];
            if (top && !top.up) { top.up = true; flipped = top; addScore(st, PTS.flip); }
        }
        st.moves++;
        return { cards, flipped };
    };

    /** Vira do monte (1 ou 3 cartas); monte vazio: o descarte volta para o monte. */
    const drawCards = (st) => {
        if (!st.stock.length && !st.waste.length) return null;
        snapshot(st);
        if (!st.stock.length) {
            st.stock = st.waste.reverse().map((c) => ({ ...c, up: false }));
            st.waste = [];
            st.recycles++;
            addScore(st, st.draw === 3 ? PTS.recycle3 : PTS.recycle1);
            st.moves++;
            return { recycled: true };
        }
        const n = Math.min(st.draw, st.stock.length);
        const cards = [];
        for (let k = 0; k < n; k++) { const c = st.stock.pop(); c.up = true; st.waste.push(c); cards.push(c); }
        st.moves++;
        return { cards };
    };

    const undo = (st) => {
        const prev = st.history.pop();
        if (!prev) return false;
        Object.assign(st, prev);
        st.moves++; // desfazer também conta como jogada
        return true;
    };

    const won = (st) => st.found.every((p) => p.length === 13);

    /** Fundação onde a carta entra (ou -1). */
    const foundFor = (st, src) => {
        for (let i = 0; i < 4; i++) if (canMove(st, src, { to: "found", i })) return i;
        return -1;
    };

    /**
     * Melhor destino para um toque na carta: fundação (só a carta de cima) e depois a
     * coluna que mais ajuda (com cartas antes da vazia; Rei só vai para a vazia se descobrir algo).
     */
    const bestTarget = (st, src) => {
        const cards = cardsAt(st, src);
        if (!cards.length) return null;
        if (cards.length === 1 && src.from !== "found") {
            const f = foundFor(st, src);
            if (f >= 0) return { to: "found", i: f };
        }
        const options = [];
        for (let i = 0; i < 7; i++) {
            const dst = { to: "tab", i };
            if (canMove(st, src, dst)) options.push(dst);
        }
        if (!options.length) return null;
        options.sort((a, b) => (st.tab[a.i].length ? 0 : 1) - (st.tab[b.i].length ? 0 : 1));
        return options[0];
    };

    /** Movimentos úteis, do melhor para o pior (para a dica). */
    const hints = (st) => {
        const list = [];
        const add = (src, dst, why, weight) => list.push({ src, dst, why, weight });
        // 1) Para a fundação
        st.tab.forEach((pile, i) => {
            if (!pile.length) return;
            const src = { from: "tab", i, k: pile.length - 1 };
            const f = foundFor(st, src);
            if (f >= 0) add(src, { to: "found", i: f }, "fundação", pile.length > 1 && !pile[pile.length - 2].up ? 100 : 90);
        });
        if (st.waste.length) {
            const src = { from: "waste" };
            const f = foundFor(st, src);
            if (f >= 0) add(src, { to: "found", i: f }, "fundação", 85);
        }
        // 2) Entre colunas: só quando descobre uma carta virada ou esvazia a coluna para um Rei
        st.tab.forEach((pile, i) => {
            const k = pile.findIndex((c) => c.up);
            if (k < 0) return;
            const src = { from: "tab", i, k };
            const reveals = k > 0;
            if (!reveals && pile[k].r === 13) return; // Rei já na base: mudar não ajuda
            for (let j = 0; j < 7; j++) {
                const dst = { to: "tab", i: j };
                if (!canMove(st, src, dst)) continue;
                if (!st.tab[j].length && !reveals) continue;
                add(src, dst, reveals ? "descobre carta" : "libera coluna", reveals ? 70 + k : 40);
                break;
            }
        });
        // 3) Do descarte para a coluna
        if (st.waste.length) {
            const src = { from: "waste" };
            for (let j = 0; j < 7; j++) {
                const dst = { to: "tab", i: j };
                if (canMove(st, src, dst)) { add(src, dst, "descarte", st.tab[j].length ? 50 : 45); break; }
            }
        }
        list.sort((a, b) => b.weight - a.weight);
        return list;
    };

    /**
     * Dá para terminar sozinho: todas as cartas das colunas viradas e (virando 3) o monte
     * já usado — virando 3, algumas cartas do monte nunca chegam ao topo do descarte.
     * Virando 1, girar o monte sempre alcança a menor carta que falta.
     */
    const canAutoFinish = (st) => !won(st) && st.tab.every((p) => p.every((c) => c.up))
        && (st.draw !== 3 || (!st.stock.length && !st.waste.length));

    /** Um passo do "terminar sozinho": a menor carta que entra na fundação (virando o monte se preciso). */
    const autoStep = (st) => {
        let best = null;
        const consider = (src) => {
            const cards = cardsAt(st, src);
            if (cards.length !== 1) return;
            const f = foundFor(st, src);
            if (f >= 0 && (!best || cards[0].r < best.r)) best = { src, dst: { to: "found", i: f }, r: cards[0].r };
        };
        st.tab.forEach((pile, i) => pile.length && consider({ from: "tab", i, k: pile.length - 1 }));
        if (st.waste.length) consider({ from: "waste" });
        if (best) return { type: "move", ...move(st, best.src, best.dst), src: best.src, dst: best.dst };
        if (st.stock.length || st.waste.length) return { type: "draw", ...drawCards(st) };
        return null;
    };

    /** Bônus de tempo ao vencer (mais rápido = mais pontos). */
    const timeBonus = (seconds) => (seconds > 30 ? Math.round(700000 / seconds) : 0);

    window.PacienciaEngine = {
        SUITS, SUIT_NAMES, RANKS, RANK_NAMES, isRed, cardName, deal, cardsAt, canMove, move, drawCards,
        undo, won, bestTarget, hints, canAutoFinish, autoStep, timeBonus, clone,
    };
})();
