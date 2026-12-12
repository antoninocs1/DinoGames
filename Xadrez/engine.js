/* =====================================================================
   Xadrez — regras completas, notação e computador
   ---------------------------------------------------------------------
   Funciona no navegador (window.XadrezEngine), como Web Worker (o lance
   do computador é calculado sem travar a tela) e no Node (servidor online
   confere os lances: module.exports).

   Casas: 0 = a8, 7 = h8, 56 = a1, 63 = h1 (a mesma ordem do FEN).
   Peças: letras do FEN — maiúscula = brancas (P N B R Q K), minúscula = pretas.
   Lance: { from, to, piece, captured, promo, flag }  flag: "" | "ep" | "double" | "K" | "Q" (roque)
   ===================================================================== */
(function (root) {
    "use strict";

    const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    const FILES = "abcdefgh";
    const sqName = (i) => FILES[i & 7] + (8 - (i >> 3));
    const sqIndex = (name) => {
        const f = FILES.indexOf(name[0]), r = Number(name[1]);
        return f < 0 || !(r >= 1 && r <= 8) ? -1 : (8 - r) * 8 + f;
    };
    const colorOf = (p) => (p ? (p === p.toUpperCase() ? "w" : "b") : null);
    const other = (c) => (c === "w" ? "b" : "w");

    // ---------------- FEN ----------------
    const parseFen = (fen) => {
        const parts = String(fen || "").trim().split(/\s+/);
        const rows = (parts[0] || "").split("/");
        if (rows.length !== 8) throw new Error("FEN inválido: são 8 linhas separadas por /");
        const board = [];
        rows.forEach((row) => {
            let n = 0;
            for (const ch of row) {
                if (/[1-8]/.test(ch)) { for (let k = 0; k < Number(ch); k++) board.push(null); n += Number(ch); }
                else if (/[pnbrqkPNBRQK]/.test(ch)) { board.push(ch); n++; }
                else throw new Error(`FEN inválido: caractere "${ch}"`);
            }
            if (n !== 8) throw new Error("FEN inválido: cada linha precisa ter 8 casas");
        });
        if (board.filter((p) => p === "K").length !== 1 || board.filter((p) => p === "k").length !== 1)
            throw new Error("A posição precisa de exatamente um rei de cada cor");
        const turn = parts[1] === "b" ? "b" : "w";
        let castling = parts[2] && parts[2] !== "-" ? parts[2].replace(/[^KQkq]/g, "") : "";
        // Só vale o roque se o rei e a torre estão nas casas iniciais.
        if (board[60] !== "K") castling = castling.replace(/[KQ]/g, "");
        if (board[4] !== "k") castling = castling.replace(/[kq]/g, "");
        if (board[63] !== "R") castling = castling.replace("K", "");
        if (board[56] !== "R") castling = castling.replace("Q", "");
        if (board[7] !== "r") castling = castling.replace("k", "");
        if (board[0] !== "r") castling = castling.replace("q", "");
        const ep = parts[3] && parts[3] !== "-" ? sqIndex(parts[3]) : -1;
        return { board, turn, castling, ep, half: Number(parts[4]) || 0, full: Number(parts[5]) || 1 };
    };
    const toFen = (st) => {
        let s = "";
        for (let r = 0; r < 8; r++) {
            let empty = 0;
            for (let f = 0; f < 8; f++) {
                const p = st.board[r * 8 + f];
                if (!p) empty++;
                else { if (empty) s += empty; empty = 0; s += p; }
            }
            if (empty) s += empty;
            if (r < 7) s += "/";
        }
        return `${s} ${st.turn} ${st.castling || "-"} ${st.ep >= 0 ? sqName(st.ep) : "-"} ${st.half} ${st.full}`;
    };
    /** Chave da posição para a repetição (sem os contadores). */
    const posKey = (st) => toFen(st).split(" ").slice(0, 4).join(" ");

    // ---------------- Geração de lances ----------------
    const N_OFF = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    const K_OFF = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const at = (r, f) => (r >= 0 && r < 8 && f >= 0 && f < 8 ? r * 8 + f : -1);

    /** A casa sq é atacada pela cor `by`? */
    const attacked = (board, sq, by) => {
        const r = sq >> 3, f = sq & 7;
        const up = by === "w" ? 1 : -1; // peão branco ataca "para cima" (linha menor)
        for (const df of [-1, 1]) {
            const i = at(r + up, f + df);
            if (i >= 0 && board[i] === (by === "w" ? "P" : "p")) return true;
        }
        const N = by === "w" ? "N" : "n", K = by === "w" ? "K" : "k";
        for (const [dr, df] of N_OFF) { const i = at(r + dr, f + df); if (i >= 0 && board[i] === N) return true; }
        for (const [dr, df] of K_OFF) { const i = at(r + dr, f + df); if (i >= 0 && board[i] === K) return true; }
        const BQ = by === "w" ? "BQ" : "bq", RQ = by === "w" ? "RQ" : "rq";
        for (const [dr, df] of DIAG) {
            for (let k = 1; ; k++) {
                const i = at(r + dr * k, f + df * k);
                if (i < 0) break;
                if (board[i]) { if (BQ.includes(board[i])) return true; break; }
            }
        }
        for (const [dr, df] of ORTH) {
            for (let k = 1; ; k++) {
                const i = at(r + dr * k, f + df * k);
                if (i < 0) break;
                if (board[i]) { if (RQ.includes(board[i])) return true; break; }
            }
        }
        return false;
    };
    const kingSq = (board, c) => board.indexOf(c === "w" ? "K" : "k");
    const inCheck = (st, c = st.turn) => attacked(st.board, kingSq(st.board, c), other(c));

    const pseudoMoves = (st) => {
        const { board, turn } = st;
        const moves = [];
        const add = (from, to, flag = "") => {
            const piece = board[from];
            const captured = flag === "ep" ? (turn === "w" ? "p" : "P") : board[to];
            const lastRank = turn === "w" ? to < 8 : to >= 56;
            if ((piece === "P" || piece === "p") && lastRank) {
                for (const pr of "qrbn") moves.push({ from, to, piece, captured, promo: turn === "w" ? pr.toUpperCase() : pr, flag });
            } else moves.push({ from, to, piece, captured, promo: null, flag });
        };
        for (let sq = 0; sq < 64; sq++) {
            const p = board[sq];
            if (!p || colorOf(p) !== turn) continue;
            const r = sq >> 3, f = sq & 7, t = p.toLowerCase();
            if (t === "p") {
                const dir = turn === "w" ? -1 : 1, startRank = turn === "w" ? 6 : 1;
                const one = at(r + dir, f);
                if (one >= 0 && !board[one]) {
                    add(sq, one);
                    const two = at(r + 2 * dir, f);
                    if (r === startRank && !board[two]) add(sq, two, "double");
                }
                for (const df of [-1, 1]) {
                    const i = at(r + dir, f + df);
                    if (i < 0) continue;
                    if (board[i] && colorOf(board[i]) !== turn) add(sq, i);
                    else if (i === st.ep) add(sq, i, "ep");
                }
            } else if (t === "n" || t === "k") {
                for (const [dr, df] of t === "n" ? N_OFF : K_OFF) {
                    const i = at(r + dr, f + df);
                    if (i >= 0 && colorOf(board[i]) !== turn) add(sq, i);
                }
                if (t === "k") {
                    const enemy = other(turn);
                    const home = turn === "w" ? 60 : 4;
                    const [kc, qc] = turn === "w" ? ["K", "Q"] : ["k", "q"];
                    if (sq === home && !attacked(board, home, enemy)) {
                        if (st.castling.includes(kc) && !board[home + 1] && !board[home + 2]
                            && !attacked(board, home + 1, enemy) && !attacked(board, home + 2, enemy)) add(sq, home + 2, "K");
                        if (st.castling.includes(qc) && !board[home - 1] && !board[home - 2] && !board[home - 3]
                            && !attacked(board, home - 1, enemy) && !attacked(board, home - 2, enemy)) add(sq, home - 2, "Q");
                    }
                }
            } else {
                const dirs = t === "b" ? DIAG : t === "r" ? ORTH : DIAG.concat(ORTH);
                for (const [dr, df] of dirs) {
                    for (let k = 1; ; k++) {
                        const i = at(r + dr * k, f + df * k);
                        if (i < 0) break;
                        if (!board[i]) { add(sq, i); continue; }
                        if (colorOf(board[i]) !== turn) add(sq, i);
                        break;
                    }
                }
            }
        }
        return moves;
    };

    /** Posição depois do lance (não altera a original). */
    const makeMove = (st, m) => {
        const board = st.board.slice();
        board[m.to] = m.promo || board[m.from];
        board[m.from] = null;
        if (m.flag === "ep") board[m.to + (st.turn === "w" ? 8 : -8)] = null;
        if (m.flag === "K") { board[m.to - 1] = board[m.to + 1]; board[m.to + 1] = null; }
        if (m.flag === "Q") { board[m.to + 1] = board[m.to - 2]; board[m.to - 2] = null; }
        let castling = st.castling;
        if (castling) {
            if (m.piece === "K") castling = castling.replace(/[KQ]/g, "");
            if (m.piece === "k") castling = castling.replace(/[kq]/g, "");
            const drop = { 63: "K", 56: "Q", 7: "k", 0: "q" };
            if (drop[m.from]) castling = castling.replace(drop[m.from], "");
            if (drop[m.to]) castling = castling.replace(drop[m.to], "");
        }
        const pawn = m.piece === "P" || m.piece === "p";
        return {
            board, turn: other(st.turn), castling,
            ep: m.flag === "double" ? (m.from + m.to) / 2 : -1,
            half: pawn || m.captured ? 0 : st.half + 1,
            full: st.full + (st.turn === "b" ? 1 : 0),
        };
    };

    const legalMoves = (st) => pseudoMoves(st).filter((m) => !inCheck(makeMove(st, m), st.turn));

    // ---------------- Notação (SAN) ----------------
    const toSan = (st, m, legal = legalMoves(st)) => {
        let san;
        if (m.flag === "K") san = "O-O";
        else if (m.flag === "Q") san = "O-O-O";
        else {
            const t = m.piece.toUpperCase();
            const cap = m.captured ? "x" : "";
            if (t === "P") san = (cap ? FILES[m.from & 7] : "") + cap + sqName(m.to) + (m.promo ? "=" + m.promo.toUpperCase() : "");
            else {
                const twins = legal.filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from);
                let dis = "";
                if (twins.length) {
                    const sameFile = twins.some((o) => (o.from & 7) === (m.from & 7));
                    const sameRank = twins.some((o) => (o.from >> 3) === (m.from >> 3));
                    if (!sameFile) dis = FILES[m.from & 7];
                    else if (!sameRank) dis = String(8 - (m.from >> 3));
                    else dis = sqName(m.from);
                }
                san = t + dis + cap + sqName(m.to);
            }
        }
        const next = makeMove(st, m);
        if (inCheck(next)) san += legalMoves(next).length ? "+" : "#";
        return san;
    };
    /** Lance em texto livre: "e2e4", "e7e8q", "Nf3", "O-O", "exd5"… (null se não achar). */
    const parseMove = (st, text) => {
        const legal = legalMoves(st);
        const t = String(text || "").trim().replace(/[!?]+$/, "").replace(/0/g, "O");
        const uci = /^([a-h][1-8])\s*[-x]?\s*([a-h][1-8])\s*=?([qrbnQRBN])?$/.exec(t);
        if (uci) {
            const from = sqIndex(uci[1]), to = sqIndex(uci[2]);
            const promo = (uci[3] || "q").toLowerCase();
            return legal.find((m) => m.from === from && m.to === to && (!m.promo || m.promo.toLowerCase() === promo)) || null;
        }
        const clean = t.replace(/[+#]/g, "");
        return legal.find((m) => toSan(st, m, legal).replace(/[+#]/g, "") === clean) || null;
    };
    const uciOf = (m) => sqName(m.from) + sqName(m.to) + (m.promo ? m.promo.toLowerCase() : "");

    // ---------------- Fim de jogo ----------------
    const insufficient = (board) => {
        const pieces = board.map((p, i) => [p, i]).filter(([p]) => p && p.toLowerCase() !== "k");
        if (!pieces.length) return true;
        if (pieces.length === 1 && "bnBN".includes(pieces[0][0])) return true;
        // Só bispos, todos na mesma cor de casa.
        if (pieces.every(([p]) => p.toLowerCase() === "b")) {
            const colors = new Set(pieces.map(([, i]) => ((i >> 3) + (i & 7)) % 2));
            return colors.size === 1;
        }
        return false;
    };
    /** { over, result: "1-0" | "0-1" | "1/2-1/2", reason } — keys = chaves das posições já vistas. */
    const status = (st, keys = []) => {
        const legal = legalMoves(st);
        const check = inCheck(st);
        if (!legal.length) {
            if (check) return { over: true, result: st.turn === "w" ? "0-1" : "1-0", reason: "xeque-mate", check };
            return { over: true, result: "1/2-1/2", reason: "afogamento (rei sem lance e sem xeque)", check };
        }
        if (insufficient(st.board)) return { over: true, result: "1/2-1/2", reason: "material insuficiente para dar mate", check };
        if (st.half >= 100) return { over: true, result: "1/2-1/2", reason: "regra dos 50 lances", check };
        const key = posKey(st);
        if (keys.filter((k) => k === key).length >= 3) return { over: true, result: "1/2-1/2", reason: "mesma posição pela 3ª vez", check };
        return { over: false, check, legal };
    };

    // ---------------- Computador ----------------
    const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
    // Tabelas de posição (do ponto de vista das brancas; casa 0 = a8).
    const PST = {
        p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
            0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
        n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
            -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
        b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
            -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
        r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
            -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
        q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
            0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
        k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
            -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
        kEnd: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
            -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
    };
    /** Avaliação do ponto de vista de quem joga. */
    const PASSED = [0, 10, 15, 25, 45, 75, 120, 0]; // bônus do peão passado por casas avançadas
    const evaluate = (st) => {
        const board = st.board;
        let material = 0;
        let mg = 0; // termos que só valem no meio-jogo (segurança do rei)
        let score = 0;
        const pawnsW = [0, 0, 0, 0, 0, 0, 0, 0], pawnsB = [0, 0, 0, 0, 0, 0, 0, 0];
        let bishopsW = 0, bishopsB = 0, kW = -1, kB = -1;
        for (let i = 0; i < 64; i++) {
            const p = board[i];
            if (!p) continue;
            if (p === "P") pawnsW[i & 7]++;
            else if (p === "p") pawnsB[i & 7]++;
            else if (p === "K") kW = i;
            else if (p === "k") kB = i;
            else {
                material += VAL[p.toLowerCase()];
                if (p === "B") bishopsW++;
                else if (p === "b") bishopsB++;
            }
        }
        const endgame = material <= 2600;
        for (let i = 0; i < 64; i++) {
            const p = board[i];
            if (!p) continue;
            const t = p.toLowerCase();
            const white = p !== t;
            const r = i >> 3, f = i & 7;
            const idx = white ? i : (7 - r) * 8 + f; // espelha para as pretas
            let v = VAL[t] + (t === "k" && endgame ? PST.kEnd : PST[t])[idx];
            if (t === "p") {
                const own = white ? pawnsW : pawnsB, opp = white ? pawnsB : pawnsW;
                if (own[f] > 1) v -= 12; // dobrado
                if ((f === 0 || !own[f - 1]) && (f === 7 || !own[f + 1])) v -= 14; // isolado
                // Passado: nenhum peão adversário à frente nesta coluna nem nas vizinhas.
                let passed = true;
                for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1) && passed; ff++) {
                    if (!opp[ff]) continue;
                    for (let rr = white ? r - 1 : r + 1; rr >= 0 && rr < 8; rr += white ? -1 : 1) {
                        if (board[rr * 8 + ff] === (white ? "p" : "P")) { passed = false; break; }
                    }
                }
                if (passed) {
                    const adv = white ? 7 - r : r;
                    v += endgame ? PASSED[adv] * 1.5 : PASSED[adv];
                }
            } else if (t === "r") {
                const own = white ? pawnsW : pawnsB, opp = white ? pawnsB : pawnsW;
                if (!own[f]) v += opp[f] ? 10 : 20; // coluna semiaberta / aberta
            }
            score += white ? v : -v;
        }
        if (bishopsW >= 2) score += 30;
        if (bishopsB >= 2) score -= 30;
        // Rei no meio-jogo: falta de peões na frente dele custa caro.
        if (!endgame) {
            const shield = (k, white) => {
                if (k < 0) return 0;
                const r = k >> 3, f = k & 7;
                let miss = 0;
                for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1); ff++) {
                    const r1 = white ? r - 1 : r + 1, r2 = white ? r - 2 : r + 2;
                    const P = white ? "P" : "p";
                    const has = (r1 >= 0 && r1 < 8 && board[r1 * 8 + ff] === P) || (r2 >= 0 && r2 < 8 && board[r2 * 8 + ff] === P);
                    if (!has) miss++;
                }
                return miss * 14;
            };
            mg = -shield(kW, true) + shield(kB, false);
            score += mg;
        }
        return (st.turn === "w" ? score : -score) + 10; // +10: vantagem de ter a vez
    };
    const orderScore = (m) => (m.captured ? 10 * VAL[m.captured.toLowerCase()] - VAL[m.piece.toLowerCase()] + 10000 : 0) + (m.promo ? 8000 : 0);

    // ---------------- Busca ----------------
    // Chave Zobrist da posição (número de 53 bits): bem mais rápida que o FEN.
    const PIDX = { P: 0, N: 1, B: 2, R: 3, Q: 4, K: 5, p: 6, n: 7, b: 8, r: 9, q: 10, k: 11 };
    const ZA = new Int32Array(800), ZB = new Int32Array(800);
    {
        let s = 0x9e3779b9;
        const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return (t ^ (t >>> 14)) | 0; };
        for (let i = 0; i < 800; i++) { ZA[i] = rnd(); ZB[i] = rnd(); }
    }
    const castleBits = (c) => (c.includes("K") ? 1 : 0) | (c.includes("Q") ? 2 : 0) | (c.includes("k") ? 4 : 0) | (c.includes("q") ? 8 : 0);
    const hashOf = (st) => {
        let a = 0, b = 0;
        const board = st.board;
        for (let i = 0; i < 64; i++) {
            const p = board[i];
            if (p) { const k = PIDX[p] * 64 + i; a ^= ZA[k]; b ^= ZB[k]; }
        }
        const cb = 768 + castleBits(st.castling || "");
        a ^= ZA[cb]; b ^= ZB[cb];
        if (st.ep >= 0) { a ^= ZA[784 + (st.ep & 7)]; b ^= ZB[784 + (st.ep & 7)]; }
        if (st.turn === "b") { a ^= ZA[792]; b ^= ZB[792]; }
        return (a >>> 0) * 2097152 + (b & 0x1fffff);
    };
    const keyHash = (key) => { try { return hashOf(parseFen(`${key} 0 1`)); } catch { return -1; } };
    /** Material insuficiente (versão rápida para a busca). */
    const fastInsufficient = (board) => {
        let n = 0, minor = 0;
        for (let i = 0; i < 64; i++) {
            const p = board[i];
            if (!p || p === "K" || p === "k") continue;
            if (++n > 1) return false;
            if ("bnBN".includes(p)) minor++;
        }
        return n === 0 || minor === 1;
    };
    const hasPieces = (board, turn) => {
        for (let i = 0; i < 64; i++) {
            const p = board[i];
            if (p && colorOf(p) === turn && p.toLowerCase() !== "p" && p.toLowerCase() !== "k") return true;
        }
        return false;
    };

    const EXACT = 0, LOWER = 1, UPPER = 2;
    const search = (root, { depth = 3, timeMs = 1500, noise = 0, history = [], scored = false } = {}) => {
        const t0 = Date.now();
        let nodes = 0, stop = false;
        const MATE = 100000;
        const tt = new Map();
        const killers = [];
        const hist = new Int32Array(64 * 64);
        const path = history.map(keyHash).filter((h) => h >= 0); // posições já vistas (repetição = empate)
        const timeUp = () => { if ((++nodes & 1023) === 0 && Date.now() - t0 > timeMs) stop = true; return stop; };
        const sameMove = (a, b) => a && b && a.from === b.from && a.to === b.to && a.promo === b.promo;

        const quiesce = (st, alpha, beta, ply) => {
            if (timeUp()) return 0;
            const stand = evaluate(st);
            if (stand >= beta) return beta;
            if (stand > alpha) alpha = stand;
            if (ply > 10) return alpha;
            const caps = pseudoMoves(st).filter((m) => m.captured || m.promo === "Q" || m.promo === "q");
            caps.sort((a, b) => orderScore(b) - orderScore(a));
            for (const m of caps) {
                // Poda delta: nem ganhando a peça chega perto de alpha.
                if (!m.promo && stand + VAL[m.captured.toLowerCase()] + 200 < alpha) continue;
                const next = makeMove(st, m);
                if (inCheck(next, st.turn)) continue;
                const s = -quiesce(next, -beta, -alpha, ply + 1);
                if (stop) return 0;
                if (s >= beta) return beta;
                if (s > alpha) alpha = s;
            }
            return alpha;
        };

        const negamax = (st, d, alpha, beta, ply, allowNull) => {
            if (timeUp()) return 0;
            if (st.half >= 100 || fastInsufficient(st.board)) return 0;
            const h = hashOf(st);
            if (path.includes(h)) return 0; // repetição = empate
            const chk = inCheck(st);
            if (d <= 0 && !chk) return quiesce(st, alpha, beta, 0);
            if (d < 0) d = 0;
            const alpha0 = alpha;
            const e = tt.get(h);
            if (e && e.d >= d) {
                if (e.f === EXACT) return e.s;
                if (e.f === LOWER && e.s >= beta) return e.s;
                if (e.f === UPPER && e.s <= alpha) return e.s;
            }
            // Lance nulo: se mesmo passando a vez a posição já passa de beta, corta.
            if (allowNull && !chk && d >= 3 && beta < MATE / 2 && hasPieces(st.board, st.turn) && evaluate(st) >= beta) {
                const nul = { board: st.board, turn: other(st.turn), castling: st.castling, ep: -1, half: st.half + 1, full: st.full };
                path.push(h);
                const s = -negamax(nul, d - 3, -beta, -beta + 1, ply + 1, false);
                path.pop();
                if (stop) return 0;
                if (s >= beta) return beta;
            }
            const moves = pseudoMoves(st);
            const ttMove = e && e.m;
            const k = killers[ply] || [];
            for (const m of moves) {
                m.o = sameMove(m, ttMove) ? 1e9
                    : m.captured || m.promo ? 1e6 + orderScore(m)
                    : sameMove(m, k[0]) ? 9e5 : sameMove(m, k[1]) ? 8e5
                    : hist[m.from * 64 + m.to];
            }
            moves.sort((a, b) => b.o - a.o);
            path.push(h);
            let legal = 0, best = -Infinity, bestMove = null;
            for (const m of moves) {
                const next = makeMove(st, m);
                if (inCheck(next, st.turn)) continue;
                legal++;
                const givesCheck = inCheck(next);
                const ext = givesCheck && ply < 12 ? 1 : 0;
                const quiet = !m.captured && !m.promo;
                let s;
                if (legal === 1) {
                    s = -negamax(next, d - 1 + ext, -beta, -alpha, ply + 1, true);
                } else {
                    // Lances tardios e quietos: olha mais raso primeiro.
                    const r = legal > 3 && d >= 3 && quiet && !chk && !ext ? (legal > 8 ? 2 : 1) : 0;
                    s = -negamax(next, d - 1 + ext - r, -alpha - 1, -alpha, ply + 1, true);
                    if (!stop && s > alpha && (r || s < beta)) s = -negamax(next, d - 1 + ext, -beta, -alpha, ply + 1, true);
                }
                if (stop) { path.pop(); return 0; }
                if (s > best) { best = s; bestMove = m; }
                if (s > alpha) alpha = s;
                if (alpha >= beta) {
                    if (quiet) {
                        if (!sameMove(m, k[0])) killers[ply] = [m, k[0]];
                        hist[m.from * 64 + m.to] += d * d;
                    }
                    break;
                }
            }
            path.pop();
            if (!legal) return chk ? -MATE + ply : 0;
            if (tt.size > 400000) tt.clear();
            tt.set(h, { d, s: best, f: best <= alpha0 ? UPPER : best >= beta ? LOWER : EXACT, m: bestMove });
            return best;
        };

        const moves = legalMoves(root);
        if (!moves.length) return null;
        let ranked = moves.map((m) => ({ m, s: orderScore(m) }));
        let best = ranked[0];
        path.push(hashOf(root));
        // Aprofundamento iterativo: termina a profundidade que der dentro do tempo.
        for (let d = 1; d <= depth; d++) {
            ranked.sort((a, b) => b.s - a.s);
            const results = [];
            let alpha = -Infinity;
            for (const r of ranked) {
                const next = makeMove(root, r.m);
                const ext = inCheck(next) ? 1 : 0;
                let s;
                if (noise || !results.length) {
                    // Níveis com sorteio precisam do valor (quase) exato de cada lance.
                    s = -negamax(next, d - 1 + ext, -Infinity, -alpha + (noise || 0), 1, true);
                } else {
                    s = -negamax(next, d - 1 + ext, -alpha - 1, -alpha, 1, true);
                    if (!stop && s > alpha) s = -negamax(next, d - 1 + ext, -Infinity, -alpha, 1, true);
                }
                if (stop) break;
                results.push({ m: r.m, s });
                if (s > alpha) alpha = s;
            }
            if (stop && results.length < ranked.length) {
                if (results.length) {
                    results.sort((a, b) => b.s - a.s);
                    if (results[0].s > best.s || d > 1) best = results[0];
                }
                break;
            }
            ranked = results;
            ranked.sort((a, b) => b.s - a.s);
            best = ranked[0];
            if (best.s > MATE / 2) break; // achou mate
        }
        // Níveis mais fáceis: escolhe entre os lances quase tão bons quanto o melhor.
        if (noise && ranked.length > 1 && ranked[0].s !== undefined) {
            const pool = ranked.filter((r) => r.s > ranked[0].s - noise); // ">": lances podados voltam com o valor exato do limite
            best = pool[Math.floor(Math.random() * pool.length)];
        }
        return scored ? { m: best.m, s: best.s } : best.m;
    };

    const LEVELS = {
        iniciante: { depth: 1, timeMs: 300, noise: 220 },
        facil: { depth: 2, timeMs: 600, noise: 90 },
        medio: { depth: 3, timeMs: 1200, noise: 25 },
        dificil: { depth: 6, timeMs: 2500, noise: 0 },
        mestre: { depth: 9, timeMs: 4500, noise: 0 },
        // Dica: o melhor lance que der para achar em ~3 s (sem sorteio).
        dica: { depth: 12, timeMs: 3000, noise: 0 },
        dicaMestre: { depth: 14, timeMs: 5000, noise: 0 },
    };
    const bestMove = (st, level = "medio", history = []) => {
        const legal = legalMoves(st);
        if (!legal.length) return null;
        if (level === "iniciante" && Math.random() < 0.35) return legal[Math.floor(Math.random() * legal.length)];
        return search(st, { ...(LEVELS[level] || LEVELS.medio), history });
    };

    /** Análise: melhor lance e valor (centipeões, do lado de quem joga; mate = ±100000). */
    const MATE_SCORE = 100000;
    const analyze = (st, timeMs = 300, history = []) => {
        if (!legalMoves(st).length) return { move: null, score: inCheck(st) ? -MATE_SCORE : 0 };
        const r = search(st, { depth: 30, timeMs, noise: 0, history, scored: true });
        return { move: uciOf(r.m), score: r.s };
    };

    const api = {
        START, FILES, sqName, sqIndex, colorOf, other, parseFen, toFen, posKey, legalMoves, makeMove,
        inCheck, attacked, toSan, parseMove, uciOf, status, bestMove, analyze, evaluate, VAL, LEVELS, MATE_SCORE,
    };

    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else if (typeof window !== "undefined") window.XadrezEngine = api;
    else if (typeof self !== "undefined" && typeof importScripts === "function") {
        // Web Worker: calcula o lance do computador sem travar a tela.
        self.onmessage = (e) => {
            const { id, fen, level, history } = e.data;
            const st = parseFen(fen);
            if (e.data.analyze) { const r = analyze(st, e.data.timeMs, history || []); self.postMessage({ id, move: r.move, score: r.score }); return; }
            const m = bestMove(st, level, history || []);
            self.postMessage({ id, move: m ? uciOf(m) : null });
        };
    }
})(this);
