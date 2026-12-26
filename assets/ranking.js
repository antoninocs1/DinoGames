/* ========================================================
   DinoGames — ranking.js
   Ranking dos jogadores deste aparelho, comum a todos os
   jogos. Cada jogo avisa o resultado no fim da partida:

     DinoRanking.score("tetris", "Normal", 1200)
     DinoRanking.score("labirinto", "Tempo", 32.4, { lower: true, unit: "s" })
     DinoRanking.result("damas", "Nível Médio", "v")   // v, e ou d

   O resultado vai para quem está escolhido em "Quem está
   jogando" (menu Ranking), ou para o nome passado em name.
   Tudo fica no localStorage: nada sai do aparelho.
   ======================================================== */
(() => {
    "use strict";
    const KEY = "dinogames-ranking";
    const GUEST = "Visitante";
    const NAME_MAX = 14;
    const isMap = (v) => !!v && typeof v === "object" && !Array.isArray(v);
    const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

    const clean = (name) => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
    /** Mesmo nome com maiúsculas diferentes é a mesma pessoa. */
    const same = (a, b) => a.toLocaleLowerCase("pt-BR") === b.toLocaleLowerCase("pt-BR");

    const read = () => {
        let d = null;
        try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* vazio ou indisponível */ }
        if (!isMap(d)) d = {};
        return {
            players: Array.isArray(d.players) ? d.players.filter((n) => typeof n === "string") : [],
            current: typeof d.current === "string" ? d.current : GUEST,
            games: isMap(d.games) ? d.games : {},
        };
    };
    const write = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* indisponível */ } };

    /** Lista de um jogo + modalidade: { kind, lower, unit, rows: [{ name, … }] }. */
    const boardOf = (d, game, board, base) => {
        if (!own(d.games, game)) d.games[game] = {};
        const boards = d.games[game];
        if (!own(boards, board)) boards[board] = { ...base, rows: [] };
        return boards[board];
    };
    const rowOf = (list, name, base) => {
        let row = list.rows.find((r) => same(r.name, name));
        if (!row) list.rows.push(row = { name, ...base });
        return row;
    };
    /** Nome já cadastrado (com a grafia de lá); nome novo de um jogo entra na lista. */
    const playerFor = (d, name) => {
        const wanted = clean(name) || d.current;
        if (same(wanted, GUEST)) return GUEST;
        const known = d.players.find((n) => same(n, wanted));
        if (!known) d.players.push(wanted);
        return known || wanted;
    };

    /** Pontos (maior é melhor) ou tempo/jogadas (lower: menor é melhor). Guarda o melhor de cada pessoa. */
    const score = (game, board, value, { lower = false, unit = "pontos", name = "" } = {}) => {
        if (!Number.isFinite(value) || value <= 0) return;
        const d = read();
        const row = rowOf(boardOf(d, game, board, { kind: "score", lower, unit }), playerFor(d, name), { value: null, at: 0 });
        if (row.value === null || (lower ? value < row.value : value > row.value)) { row.value = value; row.at = Date.now(); }
        write(d);
    };

    /** Vitória ("v"), empate ("e") ou derrota ("d"). */
    const result = (game, board, r, { name = "" } = {}) => {
        const d = read();
        const row = rowOf(boardOf(d, game, board, { kind: "result" }), playerFor(d, name), { v: 0, e: 0, d: 0 });
        row[r]++;
        write(d);
    };

    const compare = (list) => (list.kind === "result"
        ? (a, b) => b.v - a.v || b.e - a.e || a.d - b.d
        : (a, b) => (list.lower ? a.value - b.value : b.value - a.value));

    /** Linhas em ordem, com o lugar (empatados dividem o lugar). */
    const ranked = (list) => {
        const order = compare(list);
        const rows = list.rows.slice().sort(order);
        rows.forEach((row, i) => { rows[i] = { ...row, place: i && order(rows[i - 1], row) === 0 ? rows[i - 1].place : i + 1 }; });
        return rows;
    };

    /** Medalhas de cada pessoa: conta só as listas com 2 pessoas ou mais (disputa de verdade). */
    const overall = (d = read()) => {
        const people = new Map();
        const get = (name) => {
            if (!people.has(name)) people.set(name, { name, medals: [0, 0, 0], wins: 0 });
            return people.get(name);
        };
        d.players.forEach(get);
        Object.values(d.games).forEach((boards) => Object.values(boards).forEach((list) => ranked(list).forEach((row) => {
            const p = get(row.name);
            if (list.kind === "result") p.wins += row.v;
            const counts = list.kind !== "result" || row.v > 0;
            if (counts && list.rows.length > 1 && row.place <= 3) p.medals[row.place - 1]++;
        })));
        const order = (a, b) => b.medals[0] - a.medals[0] || b.medals[1] - a.medals[1] || b.medals[2] - a.medals[2] || b.wins - a.wins;
        return [...people.values()].sort((a, b) => order(a, b) || a.name.localeCompare(b.name, "pt-BR"));
    };

    // ---------- Pessoas ----------
    const setCurrent = (name) => {
        const d = read();
        d.current = d.players.find((n) => same(n, clean(name))) || GUEST;
        write(d);
    };
    /** Cadastra (ou só escolhe, se já existe) e passa a ser quem está jogando. */
    const addPlayer = (name) => {
        if (!clean(name)) return false;
        const d = read();
        d.current = playerFor(d, name);
        write(d);
        return true;
    };
    /** Troca o nome em tudo; se o novo nome já existe, junta os resultados. */
    const rename = (from, to) => {
        const d = read();
        to = clean(to);
        if (!to || to === from || same(to, GUEST)) return false;
        const target = d.players.find((n) => n !== from && same(n, to)) || to;
        d.players = d.players.filter((n) => n !== from && n !== target).concat(target);
        if (d.current === from) d.current = target;
        Object.values(d.games).forEach((boards) => Object.values(boards).forEach((list) => {
            const mine = list.rows.find((r) => r.name === from);
            if (!mine) return;
            const other = list.rows.find((r) => r.name === target);
            if (!other) { mine.name = target; return; }
            list.rows = list.rows.filter((r) => r !== mine);
            if (list.kind === "result") { other.v += mine.v; other.e += mine.e; other.d += mine.d; }
            else if (list.lower ? mine.value < other.value : mine.value > other.value) { other.value = mine.value; other.at = mine.at; }
        }));
        write(d);
        return true;
    };
    const removePlayer = (name) => {
        const d = read();
        d.players = d.players.filter((n) => n !== name);
        if (d.current === name) d.current = GUEST;
        for (const [game, boards] of Object.entries(d.games)) {
            for (const [board, list] of Object.entries(boards)) {
                list.rows = list.rows.filter((r) => r.name !== name);
                if (!list.rows.length) delete boards[board];
            }
            if (!Object.keys(boards).length) delete d.games[game];
        }
        write(d);
    };

    const format = (list, value) => {
        if (list.unit === "tempo") {
            const s = Math.floor(value);
            const tenth = Math.floor((value - s) * 10 + 1e-6);
            return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}${Number.isInteger(value) ? "" : `,${tenth}`}`;
        }
        const unit = value === 1 ? list.unit.replace(/s$/, "") : list.unit;
        return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${unit}`;
    };

    window.DinoRanking = { GUEST, NAME_MAX, read, score, result, ranked, overall, setCurrent, addPlayer, rename, removePlayer, format };
})();
