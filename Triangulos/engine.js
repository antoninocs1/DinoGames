/* =====================================================================
   Desafio dos Triângulos — engine.js
   Malha, figuras, corte em peças e solucionador (sem tela).
   ---------------------------------------------------------------------
   Casa: { q, r, d } — d = 0 aponta para baixo, d = 1 para cima.
   Vértice (q, r) fica em x = q + r/2, y = r × altura do triângulo.
   ===================================================================== */
(() => {
    "use strict";
    const H = Math.sqrt(3) / 2;
    const key = (t) => `${t.q},${t.r},${t.d}`;
    const parse = (k) => { const [q, r, d] = k.split(",").map(Number); return { q, r, d }; };
    const corners = ({ q, r, d }) => (d ? [[q + 1, r], [q + 1, r + 1], [q, r + 1]] : [[q, r], [q + 1, r], [q, r + 1]]);
    const xy = ([q, r]) => ({ x: q + r / 2, y: r * H });
    const move = (cells, q, r) => cells.map((t) => ({ q: t.q + q, r: t.r + r, d: t.d }));
    const neighbors = ({ q, r, d }) => (d
        ? [{ q, r, d: 0 }, { q: q + 1, r, d: 0 }, { q, r: r + 1, d: 0 }]
        : [{ q, r, d: 1 }, { q: q - 1, r, d: 1 }, { q, r: r - 1, d: 1 }]);

    /** Encosta a peça na origem e põe as casas em ordem: peças iguais ficam idênticas. */
    const normalize = (cells) => {
        const q0 = Math.min(...cells.map((t) => t.q)), r0 = Math.min(...cells.map((t) => t.r));
        return move(cells, -q0, -r0).sort((a, b) => a.r - b.r || a.q - b.q || a.d - b.d);
    };
    const turn = (t) => { // 60° no sentido horário: (q, r) vira (−r, q + r)
        const p = corners(t).map(([q, r]) => [-r, q + r]);
        const q = Math.min(...p.map((v) => v[0])), r = Math.min(...p.map((v) => v[1]));
        return { q, r, d: p.filter((v) => v[1] === r).length === 2 ? 0 : 1 };
    };
    const rotate = (cells, n) => {
        let out = cells;
        for (let i = ((n % 6) + 6) % 6; i > 0; i--) out = out.map(turn);
        return normalize(out);
    };
    const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

    // ---------- Figuras ----------
    // Uma linha por fileira de triângulos; "4-8" são as colunas (cada coluna anda meio lado).
    // Coluna + fileira par = triângulo para baixo; ímpar = para cima.
    const FIGURES = [
        ["Gema", "💎", "1-7 / 1-7 / 2-6 / 3-5 / 4"],
        ["Coroa", "👑", "1 5 9 / 0-10 / 0-10"],
        ["Pirâmide", "🔺", "5 / 4-6 / 3-7 / 2-8 / 1-9"],
        ["Cogumelo", "🍄", "3-7 / 2-8 / 1-9 / 4-6 / 4-6"],
        ["Pinheiro", "🌲", "7 / 6-8 / 5-9 / 6-8 / 5-9 / 4-10 / 6-8"],
        ["Cisne", "🦢", "1-3 / 3-4 / 4-5 7-11 / 5-11 / 6-10 / 7-9"],
        ["Foguete", "🚀", "5 / 4-6 / 3-7 / 3-7 / 4-6 / 4-6 / 3-7 / 5"],
        ["Sorvete", "🍦", "3-7 / 2-8 / 2-8 / 3-7 / 4-6 / 5"],
        ["Colmeia", "🐝", "1-5 / 0-6 / 0-6 / 1-5"],
        ["Ampulheta", "⏳", "0-6 / 1-5 / 2-4 / 2-4 / 1-5 / 0-6"],
        ["Dino Espinhudo", "🦖", "5 7 9 / 4-10 / 1-13 / 4-6 8-10"],
        ["Dino Pescoçudo", "🦕", "1-3 / 3-4 / 4-5 / 5-12 / 6-15 / 6-8 10-12 15-16"],
        ["Barco", "⛵", "5 / 4-6 / 3-7 / 2-8 / 0-10 / 1-9"],
        ["Raposa", "🦊", "1 7 / 0-8 / 0-8 / 1-7 / 2-6 / 3-5 / 4"],
        ["Coração", "❤️", "1-3 5-7 / 0-8 / 0-8 / 1-7 / 2-6 / 3-5 / 4"],
        ["Peixe", "🐟", "1-7 11 / 0-11 / 0-11 / 1-7 11"],
        ["Borboleta", "🦋", "1-5 7-11 / 0-12 / 0-12 / 1-5 7-11"],
        ["Estrela", "⭐", "7 / 6-8 / 2-12 / 3-11 / 3-11 / 2-12 / 6-8 / 7"],
    ].map(([name, icon, text]) => ({
        name, icon,
        cells: text.split(" / ").flatMap((line, r) => line.split(" ").flatMap((span) => {
            const [a, b = a] = span.split("-").map(Number);
            return Array.from({ length: b - a + 1 }, (_, i) => { const c = a + i, d = (((c + r) % 2) + 2) % 2; return { q: (c - r - d) / 2, r, d }; });
        })),
    }));

    // ---------- Corte da figura em peças ----------
    const LEVELS = {
        facil: { title: "Fácil", min: 5, max: 8, turn: false, factor: 1 },
        normal: { title: "Normal", min: 4, max: 6, turn: true, factor: 1.5 },
        dificil: { title: "Difícil", min: 3, max: 5, turn: true, factor: 2 },
    };
    /** Divide as casas em peças ligadas pelos lados, de min a max triângulos. Devolve [[casa, …], …]. */
    const cut = (cells, { min, max }, rand) => {
        for (let attempt = 0; attempt < 4000; attempt++) {
            const free = new Map(cells.map((t) => [key(t), t])), pieces = [];
            const open = (t) => neighbors(t).filter((n) => free.has(key(n)));
            let ok = true;
            while (free.size && ok) {
                // começa pela casa mais presa, para não deixar sobras
                let start = null, low = 9;
                for (const t of free.values()) { const n = open(t).length + rand() * 0.9; if (n < low) { low = n; start = t; } }
                const goal = min + Math.floor(rand() * (max - min + 1)), piece = [start];
                free.delete(key(start));
                while (piece.length < goal) {
                    const edge = [...new Map(piece.flatMap(open).map((t) => [key(t), t])).values()];
                    if (!edge.length) break;
                    edge.sort((a, b) => open(a).length - open(b).length);
                    const t = edge[Math.floor(rand() ** 1.8 * edge.length)];
                    piece.push(t); free.delete(key(t));
                }
                ok = piece.length >= min;
                pieces.push(piece);
            }
            if (ok) return pieces;
        }
        return null;
    };
    /** Quebra-cabeça pronto: o mesmo (figura, nível, semente) dá sempre as mesmas peças. */
    const build = (figure, level, seed) => {
        const rand = rng(seed * 7919 + figure * 104729 + level.length * 31), lv = LEVELS[level], cells = FIGURES[figure].cells;
        const pieces = cut(cells, lv, rand).map((abs) => {
            const rot = lv.turn ? Math.floor(rand() * 6) : 0; // giro que a pessoa precisa dar
            const home = normalize(abs), q = Math.min(...abs.map((t) => t.q)), r = Math.min(...abs.map((t) => t.r));
            return { cells: rotate(home, 6 - rot), home: { rot, q, r } };
        });
        for (let i = pieces.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pieces[i], pieces[j]] = [pieces[j], pieces[i]]; }
        return { cells, pieces, turn: lv.turn };
    };

    // ---------- Solucionador ----------
    /** Giros diferentes de uma peça: [{ rot, cells }] (o hexágono tem um só). */
    const turns = (cells, canTurn) => {
        const seen = new Set(), out = [];
        for (let rot = 0; rot < (canTurn ? 6 : 1); rot++) {
            const c = rotate(cells, rot), k = c.map(key).join(" ");
            if (!seen.has(k)) { seen.add(k); out.push({ rot, cells: c }); }
        }
        return out;
    };
    /**
     * Encaixa as peças nas casas livres. Devolve [{ i, rot, q, r }], null se não há jeito
     * ou undefined se passou do limite sem resposta.
     */
    const solve = (freeCells, pieces, canTurn, limit = 60000) => {
        const free = new Set(freeCells.map(key));
        const forms = pieces.map((p) => turns(p, canTurn)), ids = pieces.map((p, i) => forms[i].map((f) => f.cells.map(key).join(" ")).sort()[0]);
        const used = pieces.map(() => false), out = [];
        const smallest = Math.min(...pieces.map((p) => p.length));
        let steps = 0;
        const roomy = () => { // cada área que sobrou precisa caber ao menos a menor peça
            const left = new Set(free);
            for (const k of left) {
                let n = 0; const pile = [k]; left.delete(k);
                while (pile.length) { n++; for (const t of neighbors(parse(pile.pop()))) { const nk = key(t); if (left.delete(nk)) pile.push(nk); } }
                if (n < smallest) return false;
            }
            return true;
        };
        const step = () => {
            if (!free.size) return used.every(Boolean);
            if (++steps > limit) return undefined;
            let target = null, low = 9;
            for (const k of free) { const t = parse(k), n = neighbors(t).filter((x) => free.has(key(x))).length; if (n < low) { low = n; target = t; } }
            const tried = new Set();
            for (let i = 0; i < pieces.length; i++) {
                if (used[i] || tried.has(ids[i])) continue;
                tried.add(ids[i]);
                for (const f of forms[i]) for (const c of f.cells) {
                    if (c.d !== target.d) continue;
                    const q = target.q - c.q, r = target.r - c.r, ks = move(f.cells, q, r).map(key);
                    if (!ks.every((k) => free.has(k))) continue;
                    ks.forEach((k) => free.delete(k)); used[i] = true; out.push({ i, rot: f.rot, q, r });
                    const res = roomy() ? step() : false;
                    if (res !== false) return res;
                    ks.forEach((k) => free.add(k)); used[i] = false; out.pop();
                }
            }
            return false;
        };
        const res = pieces.length ? step() : !free.size;
        return res ? out : res === undefined ? undefined : null;
    };

    window.TriEngine = { H, FIGURES, LEVELS, key, corners, xy, move, neighbors, normalize, rotate, turns, cut, build, solve, rng };
})();
