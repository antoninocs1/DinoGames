/* =====================================================================
   Damas — motor de regras e inteligência artificial
   Regras oficiais da CBD/FMJD para o tabuleiro de 64 casas:
   - pedra anda 1 casa para frente e captura para frente e para trás;
   - dama "voadora": anda e captura a qualquer distância na diagonal;
   - captura obrigatória, em cadeia, Lei da Maioria (pedra e dama valem igual);
   - Tema Turco: peças capturadas só saem no fim do lance (continuam bloqueando
     e não podem ser capturadas duas vezes); pode passar várias vezes pela mesma
     casa vazia (casa cruz);
   - pedra que só passa pela casa de coroação durante a captura não vira dama.
   Este arquivo funciona no navegador (window.DamasEngine), como Web Worker
   e no Node.js (require(...).DamasEngine, usado pelo damas-server.js).
   ===================================================================== */
(function (root) {
    "use strict";

    const N = 8;
    const WM = 1, WK = 2, BM = -1, BK = -2;
    const WHITE = 1, BLACK = -1;
    const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    const FILES = "abcdefgh";

    const idx = (r, c) => r * N + c;
    const rowOf = (sq) => (sq / N) | 0;
    const colOf = (sq) => sq % N;
    const isDark = (r, c) => (r + c) % 2 === 1;
    const side = (p) => (p > 0 ? WHITE : p < 0 ? BLACK : 0);
    const isKing = (p) => p === WK || p === BK;
    const sqName = (sq) => `${FILES[colOf(sq)]}${N - rowOf(sq)}`;
    // Grande diagonal: a1–h8.
    const onLongDiagonal = (sq) => rowOf(sq) + colOf(sq) === N - 1;

    // Raios pré-calculados: RAYS[casa][direção] = casas na diagonal a partir dela.
    const RAYS = [];
    for (let sq = 0; sq < N * N; sq++) {
        RAYS[sq] = DIRS.map(([dr, dc]) => {
            const ray = [];
            let r = rowOf(sq) + dr, c = colOf(sq) + dc;
            while (r >= 0 && r < N && c >= 0 && c < N) {
                ray.push(idx(r, c));
                r += dr; c += dc;
            }
            return ray;
        });
    }
    // Direções "para frente" das pedras (brancas sobem, pretas descem).
    const FORWARD = { [WHITE]: [0, 1], [BLACK]: [2, 3] };

    function initialBoard() {
        const b = new Int8Array(N * N);
        for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
                if (!isDark(r, c)) continue;
                if (r < 3) b[idx(r, c)] = BM;
                else if (r > 4) b[idx(r, c)] = WM;
            }
        }
        return b;
    }

    // ---------- Geração de lances ----------

    function captureSearch(b, from, out) {
        const piece = b[from];
        const color = side(piece);
        const king = isKing(piece);
        const taken = new Uint8Array(N * N);
        const path = [];
        const caps = [];
        b[from] = 0; // a peça saiu da casa de origem (pode passar ou parar nela de novo)

        const dfs = (sq) => {
            let extended = false;
            for (let d = 0; d < 4; d++) {
                const ray = RAYS[sq][d];
                if (!king) {
                    if (ray.length < 2) continue;
                    const e = ray[0], l = ray[1];
                    if (side(b[e]) === -color && !taken[e] && b[l] === 0) {
                        extended = true;
                        taken[e] = 1; caps.push(e); path.push(l);
                        dfs(l);
                        path.pop(); caps.pop(); taken[e] = 0;
                    }
                    continue;
                }
                let i = 0;
                while (i < ray.length && b[ray[i]] === 0) i++;
                if (i >= ray.length) continue;
                const e = ray[i];
                // Peça própria ou já capturada (ainda no tabuleiro) bloqueia a diagonal.
                if (side(b[e]) !== -color || taken[e]) continue;
                let j = i + 1;
                if (j >= ray.length || b[ray[j]] !== 0) continue;
                extended = true;
                taken[e] = 1; caps.push(e);
                for (; j < ray.length && b[ray[j]] === 0; j++) {
                    path.push(ray[j]);
                    dfs(ray[j]);
                    path.pop();
                }
                caps.pop(); taken[e] = 0;
            }
            if (!extended && caps.length) {
                out.push({ from, to: sq, path: path.slice(), captures: caps.slice(), piece });
            }
        };

        dfs(from);
        b[from] = piece;
    }

    // A peça tem alguma captura? Conta rápida, para só montar as cadeias de quem captura.
    function canCapture(b, sq) {
        const p = b[sq], enemy = p > 0 ? -1 : 1, king = isKing(p);
        for (let d = 0; d < 4; d++) {
            const ray = RAYS[sq][d], last = ray.length - 1;
            let i = 0;
            if (king) while (i < last && b[ray[i]] === 0) i++;
            if (i < last && b[ray[i]] * enemy > 0 && b[ray[i + 1]] === 0) return true;
        }
        return false;
    }

    /**
     * Todos os lances legais de `color`.
     * Com unique=true junta capturas que só diferem na ordem/caminho (mesma origem,
     * destino e peças capturadas) — usado pela IA para não repetir trabalho.
     */
    function generateMoves(b, color, unique = false) {
        let caps = [];
        for (let sq = 0; sq < N * N; sq++) {
            if (b[sq] * color > 0 && canCapture(b, sq)) captureSearch(b, sq, caps);
        }
        if (caps.length) {
            // Lei da Maioria: só valem as capturas com o maior número de peças.
            let max = 0;
            for (const m of caps) if (m.captures.length > max) max = m.captures.length;
            caps = caps.filter((m) => m.captures.length === max);
            if (unique) {
                const seen = new Set();
                caps = caps.filter((m) => {
                    const key = `${m.from}-${m.to}:${m.captures.slice().sort((a, z) => a - z).join(",")}`;
                    if (seen.has(key)) return false;
                    seen.add(key);
                    return true;
                });
            }
            return caps;
        }

        const moves = [];
        for (let sq = 0; sq < N * N; sq++) {
            const p = b[sq];
            if (side(p) !== color) continue;
            if (isKing(p)) {
                for (let d = 0; d < 4; d++) {
                    for (const t of RAYS[sq][d]) {
                        if (b[t] !== 0) break;
                        moves.push({ from: sq, to: t, path: [t], captures: [], piece: p });
                    }
                }
            } else {
                for (const d of FORWARD[color]) {
                    const t = RAYS[sq][d][0];
                    if (t !== undefined && b[t] === 0) moves.push({ from: sq, to: t, path: [t], captures: [], piece: p });
                }
            }
        }
        return moves;
    }

    const promotes = (m) => !isKing(m.piece) &&
        ((m.piece === WM && rowOf(m.to) === 0) || (m.piece === BM && rowOf(m.to) === N - 1));

    // Aplica o lance e devolve o necessário para desfazer.
    function makeMove(b, m) {
        const captured = m.captures.map((sq) => b[sq]);
        b[m.from] = 0;
        for (const sq of m.captures) b[sq] = 0;
        b[m.to] = promotes(m) ? m.piece * 2 : m.piece;
        return captured;
    }

    function unmakeMove(b, m, captured) {
        b[m.to] = 0;
        m.captures.forEach((sq, i) => { b[sq] = captured[i]; });
        b[m.from] = m.piece;
    }

    function notation(m) {
        const sep = m.captures.length ? "x" : "-";
        return [m.from, ...m.path].map(sqName).join(sep);
    }

    function count(b) {
        const n = { wm: 0, wk: 0, bm: 0, bk: 0 };
        for (let sq = 0; sq < N * N; sq++) {
            const p = b[sq];
            if (p === WM) n.wm++; else if (p === WK) n.wk++;
            else if (p === BM) n.bm++; else if (p === BK) n.bk++;
        }
        return n;
    }

    // Regras de empate dos finais (art. 99 e 100 das regras da CBD): "art99", "art100" ou null.
    function endgameRule(b) {
        const n = count(b);
        const w = { k: n.wk, m: n.wm }, k = { k: n.bk, m: n.bm };
        const is = (x, kings, men) => x.k === kings && x.m === men;
        const art99 = (x, y) => (is(x, 2, 0) && (is(y, 2, 0) || is(y, 1, 0) || is(y, 1, 1))) ||
            (is(x, 1, 0) && (is(y, 1, 0) || is(y, 1, 1)));
        if (art99(w, k) || art99(k, w)) return "art99";
        const loneOnDiagonal = (color) => {
            for (let sq = 0; sq < N * N; sq++) if (b[sq] === color * 2) return onLongDiagonal(sq);
            return false;
        };
        if (is(k, 1, 0) && w.k >= 1 && w.k + w.m === 3 && loneOnDiagonal(BLACK)) return "art100";
        if (is(w, 1, 0) && k.k >= 1 && k.k + k.m === 3 && loneOnDiagonal(WHITE)) return "art100";
        return null;
    }

    // ---------- Avaliação ----------

    // Bônus posicional das pedras brancas por casa (pretas usam o espelho).
    const MAN_TABLE = new Int16Array(N * N);
    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
            const advance = N - 1 - r;              // 0 na própria base, 7 na coroação
            let v = advance * advance * 0.9;          // avançar vale cada vez mais
            if (c >= 2 && c <= 5) v += 6;             // centro
            if (c === 0 || c === 7) v -= 4;           // bordas são mais passivas
            if (r === N - 1) v += 8;                  // guardar a base atrasa as damas rivais
            MAN_TABLE[idx(r, c)] = Math.round(v);
        }
    }

    function evaluate(b, color) {
        let score = 0;
        let white = 0, black = 0, pieces = 0, wKings = 0, bKings = 0;
        for (let sq = 0; sq < N * N; sq++) {
            const p = b[sq];
            if (!p) continue;
            pieces++;
            switch (p) {
                case WM: score += 100 + MAN_TABLE[sq]; white += 100; break;
                case BM: score -= 100 + MAN_TABLE[63 - sq]; black += 100; break;
                case WK: score += 320 + (onLongDiagonal(sq) ? 18 : 0); white += 320; wKings++; break;
                case BK: score -= 320 + (onLongDiagonal(sq) ? 18 : 0); black += 320; bKings++; break;
            }
        }
        // Quem está na frente quer trocar peças; quem está atrás quer manter.
        const diff = white - black;
        // Final que a regra dá como empate: a vantagem de peças não vale nada (a vitória, só se a busca achar).
        if (pieces <= 4 && wKings && bKings && endgameRule(b)) return 0;
        if (diff) score += Math.sign(diff) * Math.min(Math.abs(diff), 300) * (24 - pieces) / 24;
        return Math.round(score) * color;
    }

    // ---------- Busca (negamax + alfa-beta + tabela de transposição) ----------

    // Zobrist com dois inteiros de 32 bits para chaves com poucas colisões.
    let seed = 0x9e3779b9;
    const rnd = () => {
        seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
        return seed >>> 0;
    };
    const Z1 = [], Z2 = [];
    for (let sq = 0; sq < N * N; sq++) {
        Z1[sq] = [rnd(), rnd(), rnd(), rnd(), rnd()];
        Z2[sq] = [rnd(), rnd(), rnd(), rnd(), rnd()];
    }
    const DARK = [];
    for (let sq = 0; sq < N * N; sq++) if (isDark(rowOf(sq), colOf(sq))) DARK.push(sq);
    const SIDE1 = rnd() | 0, SIDE2 = rnd() | 0;

    // Resultado do hashBoard: duas metades de 32 bits (evita criar objetos na busca).
    let H1 = 0, H2 = 0;
    function hashBoard(b, color) {
        H1 = color === WHITE ? SIDE1 : 0; H2 = color === WHITE ? SIDE2 : 0;
        for (let i = 0; i < 32; i++) {
            const p = b[DARK[i]];
            if (p) { H1 ^= Z1[DARK[i]][p + 2]; H2 ^= Z2[DARK[i]][p + 2]; }
        }
    }

    // Tabela de transposição: posições já estudadas, com o melhor lance de cada uma.
    const TT_SIZE = 1 << 20;
    let tt = null;
    const newTable = () => ({
        k1: new Int32Array(TT_SIZE), k2: new Int32Array(TT_SIZE), score: new Int32Array(TT_SIZE),
        depth: new Int8Array(TT_SIZE), flag: new Uint8Array(TT_SIZE), best: new Uint8Array(TT_SIZE),
    });

    const WIN = 100000;
    const INF = 1e6;
    const MAX_PLY = 120; // limite das sequências forçadas (que não gastam profundidade)

    const EXACT = 1, LOWER = 2, UPPER = 3;

    class TimeUp extends Error {}

    function search(board, color, { maxDepth = 6, timeMs = 1000, noise = 0, randomChance = 0, history = [] } = {}) {
        const b = Int8Array.from(board);
        const rootMoves = generateMoves(b, color, true);
        if (!rootMoves.length) return null;
        if (rootMoves.length === 1) return { move: rootMoves[0], score: 0, depth: 0, only: true };
        if (randomChance && Math.random() < randomChance) {
            return { move: rootMoves[(Math.random() * rootMoves.length) | 0], score: 0, depth: 0 };
        }

        tt = tt || newTable();
        tt.flag.fill(0);
        const hist = new Int32Array(N * N * N * N); // lances que já cortaram a busca vêm antes
        // Posições da partida: repetir uma delas caminha para o empate.
        const past = history.map((h) => { hashBoard(h.board, h.color); return [H1, H2]; });
        const line1 = new Int32Array(MAX_PLY + 2), line2 = new Int32Array(MAX_PLY + 2); // linha em estudo
        const repeated = (k1, k2, ply) => {
            for (let i = ply - 4; i >= 0; i -= 2) if (line1[i] === k1 && line2[i] === k2) return true;
            for (let i = 0; i < past.length; i++) if (past[i][0] === k1 && past[i][1] === k2) return true;
            return false;
        };
        const start = Date.now();
        let nodes = 0;

        const negamax = (depth, alpha, beta, col, ply) => {
            if ((++nodes & 1023) === 0 && Date.now() - start > timeMs) throw new TimeUp();
            const moves = generateMoves(b, col, true);
            if (!moves.length) return -WIN + ply;
            if (ply > MAX_PLY) return evaluate(b, col);
            const forced = moves[0].captures.length > 0;
            // Quiescência: com captura obrigatória a posição não está "calma"; continua buscando.
            if (depth <= 0 && (!forced || depth < -10)) return evaluate(b, col);

            hashBoard(b, col);
            const k1 = H1, k2 = H2, slot = k1 & (TT_SIZE - 1);
            if (repeated(k1, k2, ply)) return 0;
            line1[ply] = k1; line2[ply] = k2;
            let first = -1;
            if (tt.flag[slot] && tt.k1[slot] === k1 && tt.k2[slot] === k2) {
                first = tt.best[slot];
                if (tt.depth[slot] >= depth) {
                    // Vitórias são guardadas contando desta posição, não do começo da busca.
                    const v = tt.score[slot], f = tt.flag[slot];
                    const known = v > WIN - 1000 ? v - ply : v < 1000 - WIN ? v + ply : v;
                    if (f === EXACT || (f === LOWER && known >= beta) || (f === UPPER && known <= alpha)) return known;
                }
            }
            const count = moves.length;
            // Ordem de estudo: o melhor já conhecido, promoções, os que mais cortaram a busca.
            for (let i = 0; i < count; i++) {
                const m = moves[i];
                m.index = i;
                m.order = i === first ? 2e9 : promotes(m) ? 1e9 : hist[m.from * 64 + m.to];
            }
            if (count > 1) moves.sort((x, y) => y.order - x.order);

            const alpha0 = alpha;
            const next = depth - (count === 1 ? 0 : 1); // lance único não gasta profundidade
            let best = -Infinity, bestIndex = 0;
            for (let i = 0; i < count; i++) {
                const m = moves[i];
                const undo = makeMove(b, m);
                let score;
                if (i === 0) score = -negamax(next, -beta, -alpha, -col, ply + 1);
                else {
                    // Os demais só precisam provar que não são melhores; se forem, estuda de verdade.
                    const cut = !forced && depth >= 4 && i >= 3 && m.order < 1e9 ? 1 : 0;
                    score = -negamax(next - cut, -alpha - 1, -alpha, -col, ply + 1);
                    if (cut && score > alpha) score = -negamax(next, -alpha - 1, -alpha, -col, ply + 1);
                    if (score > alpha && score < beta) score = -negamax(next, -beta, -alpha, -col, ply + 1);
                }
                unmakeMove(b, m, undo);
                if (score > best) { best = score; bestIndex = m.index; }
                if (best > alpha) alpha = best;
                if (alpha >= beta) {
                    if (!forced && depth > 0) hist[m.from * 64 + m.to] += depth * depth;
                    break;
                }
            }
            tt.k1[slot] = k1; tt.k2[slot] = k2; tt.depth[slot] = depth; tt.best[slot] = bestIndex;
            tt.score[slot] = best > WIN - 1000 ? best + ply : best < 1000 - WIN ? best - ply : best;
            tt.flag[slot] = best <= alpha0 ? UPPER : best >= beta ? LOWER : EXACT;
            return best;
        };

        let result = { move: rootMoves[0], score: 0, depth: 0 };
        let ordered = rootMoves.slice();
        try {
            for (let depth = 1; depth <= maxDepth; depth++) {
                const scored = [];
                for (const m of ordered) {
                    const undo = makeMove(b, m);
                    // Com "ruído" precisa da nota exata de cada lance (janela cheia).
                    const top = scored.length ? Math.max(...scored.map((s) => s.score)) : -INF;
                    let score;
                    if (noise || !scored.length) score = -negamax(depth - 1, -INF, INF, -color, 1);
                    else {
                        score = -negamax(depth - 1, -top - 1, -top, -color, 1);
                        if (score > top) score = -negamax(depth - 1, -INF, -top, -color, 1);
                    }
                    unmakeMove(b, m, undo);
                    scored.push({ move: m, score });
                }
                scored.sort((x, y) => y.score - x.score);
                ordered = scored.map((s) => s.move);
                let pick = scored[0];
                if (noise) {
                    const ok = scored.filter((s) => s.score >= scored[0].score - noise);
                    pick = ok[(Math.random() * ok.length) | 0];
                }
                result = { move: pick.move, score: pick.score, depth };
                if (Math.abs(scored[0].score) > WIN - 100) break; // vitória/derrota forçada encontrada
            }
        } catch (err) {
            if (!(err instanceof TimeUp)) throw err;
        }
        return result;
    }

    // Níveis de dificuldade do computador.
    const LEVELS = {
        facil: { maxDepth: 2, timeMs: 400, noise: 60, randomChance: 0.3 },
        medio: { maxDepth: 4, timeMs: 700, noise: 18 },
        dificil: { maxDepth: 9, timeMs: 1200 },
        mestre: { maxDepth: 40, timeMs: 1500 },
        // Dica: pensa mais que qualquer nível, para orientar melhor do que o computador joga.
        dica: { maxDepth: 40, timeMs: 4000 },
    };

    /** history: posições anteriores [{ board, color }], para não andar em círculos. Devolve { move, score } ou null. */
    function study(board, color, level, history = []) {
        return search(board, color, { ...(LEVELS[level] || LEVELS.medio), history });
    }
    const bestMove = (board, color, level, history) => study(board, color, level, history)?.move ?? null;

    /** Nota da busca em palavras: "ganha", "melhor", "igual", "pior" ou "perde" (para quem joga). */
    const verdict = (score) => (score > WIN - 1000 ? "ganha" : score < 1000 - WIN ? "perde"
        : score > 130 ? "melhor" : score < -130 ? "pior" : "igual");

    const api = {
        N, WM, WK, BM, BK, WHITE, BLACK,
        idx, rowOf, colOf, isDark, side, isKing, sqName, onLongDiagonal,
        initialBoard, generateMoves, makeMove, unmakeMove, promotes, notation, count, endgameRule, evaluate,
        bestMove, study, search, verdict, LEVELS,
    };

    if (typeof window === "undefined" && typeof self !== "undefined" && typeof importScripts === "function") {
        // Web Worker: calcula o lance do computador sem travar a tela.
        self.onmessage = (event) => {
            const { id, board, color, level, history } = event.data;
            self.postMessage({ id, result: study(board, color, level, history) });
        };
    } else {
        root.DamasEngine = api;
    }
})(typeof self !== "undefined" ? self : this);
