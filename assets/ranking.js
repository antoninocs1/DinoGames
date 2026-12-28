/* ========================================================
   DinoGames — ranking.js
   Placar pessoal, comum a todos os jogos: cada pessoa disputa
   só com ela mesma. No fim da partida o jogo avisa o resultado
   e um cartão mostra os pontos, o recorde da pessoa e as suas
   melhores partidas:

     DinoRanking.score("tetris", "Normal", 1200)
     DinoRanking.score("campo-minado", "Iniciante", 32, { lower: true, unit: "tempo" })
     DinoRanking.result("damas", "Nível Médio", "v")   // v, e ou d

   Opções: show: false guarda sem mostrar o cartão; name é o
   nome escrito no próprio jogo, usado se ainda não há um salvo.

   Na primeira partida o cartão pede o nome; depois aparece
   sozinho. Quando o nome muda, a janela recebe o evento
   "dinoranking:nome". Tudo fica no localStorage: nada sai do
   aparelho.
   ======================================================== */
(() => {
    "use strict";
    const KEY = "dinogames-ranking";
    const SKIP_KEY = "dinogames-ranking-sem-nome"; // "Agora não": só pergunta de novo na próxima visita
    const GUEST = "Visitante"; // resultados de quem ainda não escreveu o nome
    const NAME_MAX = 14;
    const TOP = 5;
    const isMap = (v) => !!v && typeof v === "object" && !Array.isArray(v);
    const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

    const clean = (name) => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim();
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

    // ---------- Resultados ----------
    /** Lista de um jogo + modalidade: { kind, lower, unit, rows: [{ name, … }] }. */
    const boardOf = (d, game, board, base) => {
        if (!own(d.games, game)) d.games[game] = {};
        const boards = d.games[game];
        if (!own(boards, board)) boards[board] = { ...base, rows: [] };
        return boards[board];
    };
    const better = (list, a, b) => (list.lower ? a < b : a > b);
    /** Melhores partidas da pessoa (versões antigas guardavam só a melhor). */
    const topOf = (row) => (Array.isArray(row.top) ? row.top : row.value > 0 ? [{ value: row.value, at: row.at || 0 }] : []);
    const setTop = (list, row, entries) => {
        row.top = entries.sort((a, b) => (list.lower ? a.value - b.value : b.value - a.value) || a.at - b.at).slice(0, TOP);
        row.value = row.top[0].value;
        row.at = row.top[0].at;
    };

    let last = null; // última partida: { game, board, base, play, before, name }

    /** Guarda a partida para quem está jogando e devolve o que o cartão mostra. */
    const record = (game, board, base, play) => {
        const d = read();
        const list = boardOf(d, game, board, base);
        let row = list.rows.find((r) => same(r.name, d.current));
        const before = row ? JSON.stringify(row) : null;
        if (!row) row = { name: d.current };
        const view = { board, list, value: play.value, r: play.r };
        if (play.r) {
            for (const k of ["v", "e", "d", "streak", "best"]) row[k] = row[k] || 0;
            row[play.r]++;
            row.streak = play.r === "v" ? row.streak + 1 : 0;
            view.record = row.streak > row.best && row.streak > 1;
            row.best = Math.max(row.best, row.streak);
        } else {
            const old = topOf(row);
            view.old = old.length ? old[0].value : null;
            view.record = play.value > 0 && view.old !== null && better(list, play.value, view.old);
            view.entry = { value: play.value, at: Date.now() };
            if (play.value > 0) setTop(list, row, [...old, view.entry]);
        }
        view.row = row;
        // Zero ponto aparece no cartão, mas não entra na lista.
        if (play.r || play.value > 0) {
            if (!before) list.rows.push(row);
            write(d);
        }
        last = { game, board, base, play, before, name: d.current };
        return view;
    };

    /** Tira a última partida de quem a recebeu (para passar a outra pessoa). */
    const undoLast = () => {
        const d = read();
        const boards = d.games[last.game];
        const list = boards?.[last.board];
        if (!list) return;
        const i = list.rows.findIndex((r) => r.name === last.name);
        if (i < 0) return;
        if (last.before) list.rows[i] = JSON.parse(last.before);
        else list.rows.splice(i, 1);
        if (!list.rows.length) delete boards[last.board];
        write(d);
    };

    const finish = (game, board, base, play, { show = true, name = "" } = {}) => {
        if (clean(name) && read().current === GUEST) setName(name);
        const view = record(game, board, base, play);
        if (show) card.open(view);
    };

    /** Pontos (maior é melhor) ou tempo/jogadas (lower: menor é melhor). */
    const score = (game, board, value, { lower = false, unit = "pontos", ...options } = {}) => {
        if (!Number.isFinite(value) || value < 0 || (lower && !value)) return;
        finish(game, board, { kind: "score", lower, unit }, { value }, options);
    };
    /** Vitória ("v"), empate ("e") ou derrota ("d"). */
    const result = (game, board, r, options) => finish(game, board, { kind: "result" }, { r }, options);

    // ---------- Nome ----------
    /** Nome salvo ("" se a pessoa ainda não escreveu). */
    const name = () => { const { current } = read(); return current === GUEST ? "" : current; };
    const announce = () => window.dispatchEvent(new CustomEvent("dinoranking:nome", { detail: name() }));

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
            if (list.kind === "result") {
                for (const k of ["v", "e", "d"]) other[k] = (other[k] || 0) + (mine[k] || 0);
                other.best = Math.max(other.best || 0, mine.best || 0);
            } else setTop(list, other, [...topOf(other), ...topOf(mine)]);
        }));
        write(d);
        announce();
        return true;
    };
    /** Quem está jogando. O que foi jogado sem nome passa para o primeiro nome escrito. */
    const setName = (value) => {
        const wanted = clean(value);
        if (!wanted || same(wanted, GUEST)) return false;
        const d = read();
        if (d.current === GUEST) return rename(GUEST, wanted);
        d.current = d.players.find((n) => same(n, wanted)) || wanted;
        if (!d.players.includes(d.current)) d.players.push(d.current);
        write(d);
        announce();
        return true;
    };
    /** Outra pessoa jogou: a última partida vai para ela. */
    const giveLastTo = (value) => {
        if (!last || !clean(value) || same(clean(value), GUEST)) return null;
        undoLast();
        setName(value);
        return record(last.game, last.board, last.base, last.play);
    };

    const format = (list, value) => {
        if (list.unit === "tempo") {
            const tenths = Math.round(value * 10);
            const s = Math.floor(tenths / 10);
            return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}${tenths % 10 || !Number.isInteger(value) ? `,${tenths % 10}` : ""}`;
        }
        const unit = value === 1 ? list.unit.replace(/s$/, "") : list.unit;
        return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${unit}`;
    };

    // ---------- Cartão do fim da partida ----------
    const card = (() => {
        const GRACE = 1300; // ms: quem ainda aperta as teclas do jogo não fecha o cartão sem querer
        const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
        const plural = (n, one, many) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;
        const CSS = `
            /* Os "* { … }" do estilo de cada jogo também pegam o cartão: o que é da moldura vai com !important. */
            :host { all: initial; position: fixed; inset: 0; z-index: 2147483000; display: flex; justify-content: center; align-items: flex-start;
                margin: 0 !important; padding: 10px !important; box-sizing: border-box !important; pointer-events: none; }
            :host([data-ask]) { align-items: center; pointer-events: auto; animation: fundo .25s .5s both; }
            * { box-sizing: border-box; }
            [hidden] { display: none !important; }
            .card { position: relative; font: 400 14px/1.4 system-ui, "Segoe UI", Roboto, sans-serif; letter-spacing: normal; width: min(400px, 100%); max-height: 100%; overflow: auto; padding: 14px 16px; border: 1px solid #3a4157; border-radius: 16px;
                background: #171b27; color: #eef1f8; box-shadow: 0 14px 40px #000a; text-align: center; pointer-events: auto; outline: none;
                user-select: none; -webkit-user-select: none; animation: entrar .3s .5s both; }
            .record { border-color: #f5c451; }
            .kicker { margin: 0 28px; color: #aab2c8; font-size: 13px; overflow-wrap: anywhere; }
            .kicker b { color: #fff; }
            .value { margin: 2px 0; font-size: 30px; font-weight: 800; line-height: 1.15; font-variant-numeric: tabular-nums; }
            .record .value { color: #f5c451; }
            .line { margin: 2px 0 0; font-size: 14px; }
            ol { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin: 10px 0 0; padding: 0; list-style: none; font-size: 13px; font-variant-numeric: tabular-nums; }
            li { padding: 3px 9px; border: 1px solid #3a4157; border-radius: 99px; color: #c5ccdd; }
            li.now { border-color: #34cca3; background: #34cca326; color: #fff; font-weight: 700; }
            form { margin: 12px 0 0; }
            label { display: block; margin-bottom: 6px; font-size: 14px; }
            input { width: 100%; height: 44px; padding: 0 12px; border: 1px solid #59627d; border-radius: 10px; background: #0f1219; color: #fff; font: inherit; font-size: 16px; text-align: center; user-select: text; -webkit-user-select: text; }
            .buttons { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 8px; }
            button { min-height: 40px; padding: 0 14px; border: 1px solid #4a5370; border-radius: 10px; background: transparent; color: #eef1f8; font: inherit; font-size: 14px; cursor: pointer; }
            button:hover { background: #ffffff14; }
            .main { border-color: #34cca3; background: #34cca3; color: #06251c; font-weight: 700; }
            .main:hover { background: #4fdcb6; }
            .link { min-height: 32px; margin-top: 6px; padding: 0 8px; border: 0; color: #aab2c8; font-size: 13px; text-decoration: underline; }
            .close { position: absolute; top: 4px; right: 4px; width: 40px; padding: 0; border: 0; font-size: 20px; }
            input:focus-visible, button:focus-visible { outline: 2px solid #34cca3; outline-offset: 2px; }
            @keyframes entrar { from { opacity: 0; transform: translateY(-12px); } }
            @keyframes fundo { from { background: transparent; } to { background: #000a; } }
            @media (max-height: 480px) { .card { padding: 8px 14px; } .value { font-size: 24px; } }
            @media (prefers-reduced-motion: reduce) { .card, :host([data-ask]) { animation-duration: .01s; } }`;
        let host = null, view = null, openedAt = 0, mode = "", focusTimer = 0;

        const skipped = () => { try { return !!sessionStorage.getItem(SKIP_KEY); } catch { return false; } };
        const skip = () => { try { sessionStorage.setItem(SKIP_KEY, "1"); } catch { /* indisponível */ } };

        const scoreHtml = () => {
            const { list, row, value, old, entry } = view;
            const gap = old === null ? 0 : Math.abs(value - old);
            const line = !value ? (old === null ? "Na próxima vai!" : `Seu recorde: ${format(list, old)}`)
                : old === null ? "Sua primeira marca. Agora é superar!"
                    : view.record ? `🏆 Novo recorde seu! Antes: ${format(list, old)}`
                        : !gap ? "Você igualou o seu recorde!"
                            : `Seu recorde: ${format(list, old)} · ${list.lower ? "falta baixar" : "faltou"} ${format(list, gap)}`;
            const top = topOf(row);
            return `<p class="value">${esc(format(list, value))}</p><p class="line">${esc(line)}</p>` + (top.length > 1
                ? `<ol aria-label="Suas melhores partidas">${top.map((t, i) =>
                    `<li${t.at === entry.at && t.value === entry.value ? ' class="now"' : ""}>${i + 1}º ${esc(format(list, t.value))}</li>`).join("")}</ol>` : "");
        };
        const resultHtml = () => {
            const { row, r } = view;
            const total = row.v + row.e + row.d;
            const streak = view.record ? `🏆 Sua melhor sequência: ${row.streak} vitórias seguidas!`
                : row.streak > 1 ? `🔥 ${row.streak} vitórias seguidas`
                    : row.best > 1 ? `Sua melhor sequência: ${row.best} vitórias` : "";
            return `<p class="value">${{ v: "Vitória!", e: "Empate", d: "Derrota" }[r]}</p>
                <p class="line">${plural(row.v, "vitória", "vitórias")} em ${plural(total, "partida", "partidas")}</p>${streak ? `<p class="line">${streak}</p>` : ""}`;
        };

        /** mode: "ask" (primeira vez, pede o nome), "show" (só mostra) ou "change" (trocar o nome). */
        const render = (next) => {
            mode = next;
            const me = name();
            const others = read().players.filter((n) => n !== me).slice(-6);
            const pick = others.length ? `<div class="buttons">${others.map((n) => `<button type="button" data-pick="${esc(n)}">${esc(n)}</button>`).join("")}</div>` : "";
            const field = `<input id="nome" maxlength="${NAME_MAX}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" required>`;
            const form = mode === "ask"
                ? `<form><label for="nome">Escreva seu nome para guardar o placar</label>${field}${pick}
                    <div class="buttons"><button class="main">Salvar</button><button type="button" data-act="skip">Agora não</button></div></form>`
                : mode === "change"
                    ? `<form><label for="nome">${me ? "Quem jogou esta partida?" : "Seu nome"}</label>${field}${pick}
                        <div class="buttons"><button class="main">${me ? "É outra pessoa" : "Salvar"}</button>${me ? '<button type="button" data-act="fix">Só corrigir o nome</button>' : ""}<button type="button" data-act="back">Cancelar</button></div></form>`
                    : `<button type="button" class="link" data-act="change">${me ? `Não é ${esc(me)}? Trocar nome` : "Colocar meu nome"}</button>`;
            host.toggleAttribute("data-ask", mode !== "show");
            const box = host.shadowRoot.querySelector(".card");
            box.className = `card${view.record ? " record" : ""}`;
            box.innerHTML = `${mode === "show" ? '<button type="button" class="close" data-act="close" aria-label="Fechar">×</button>' : ""}
                <p class="kicker">${me ? `<b>${esc(me)}</b> · ` : ""}${esc(view.board)}</p>${view.r ? resultHtml() : scoreHtml()}${form}`;
        };
        const input = () => host?.shadowRoot.querySelector("input");

        const close = () => {
            clearTimeout(focusTimer);
            host?.remove();
            host = null;
        };
        const save = (value, fix = false) => {
            const me = name();
            if (!clean(value) || same(clean(value), GUEST)) { input()?.focus(); return; }
            if (fix) {
                // A última partida acompanha o nome corrigido (e junta com ele, se já existia).
                undoLast();
                rename(me, value);
                view = record(last.game, last.board, last.base, last.play);
            } else view = giveLastTo(value);
            openedAt = performance.now();
            render("show");
        };

        const onClick = (e) => {
            const btn = e.target.closest?.("button");
            if (!btn) return;
            if (btn.dataset.pick) save(btn.dataset.pick);
            const act = btn.dataset.act;
            if (act === "close") close();
            else if (act === "skip") { skip(); close(); }
            else if (act === "back") render("show");
            else if (act === "fix") save(input().value, true);
            else if (act === "change") { render("change"); input().focus(); }
        };

        const open = (next) => {
            if (!document.body) return;
            close();
            view = next;
            host = document.createElement("dino-placar");
            host.setAttribute("role", "dialog");
            host.setAttribute("aria-label", "Seu placar");
            host.attachShadow({ mode: "open" }).innerHTML = `<style>${CSS}</style><div class="card" tabindex="-1" aria-live="polite"></div>`;
            host.shadowRoot.addEventListener("click", onClick);
            host.shadowRoot.addEventListener("submit", (e) => { e.preventDefault(); save(input().value); });
            // O que acontece no cartão não chega ao jogo (as letras do nome são teclas de vários jogos).
            ["keydown", "keypress", "pointerdown", "mousedown", "mouseup", "touchstart", "touchend", "click"]
                .forEach((type) => host.addEventListener(type, (e) => e.stopPropagation()));
            render(name() || skipped() ? "show" : "ask");
            openedAt = performance.now();
            document.body.append(host);
            // No celular o teclado só abre quando a pessoa toca no campo.
            if (mode === "ask" && !window.matchMedia("(pointer: coarse)").matches) focusTimer = setTimeout(() => input()?.focus(), GRACE);
        };

        const inside = (e) => e.composedPath().includes(host);
        window.addEventListener("keydown", (e) => {
            if (!host) return;
            if (mode !== "show") {
                if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    if (performance.now() - openedAt < GRACE) return;
                    if (mode === "ask") { skip(); close(); } else render("show");
                } else if (!inside(e) && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(Tab|F\d+)$/.test(e.key)) {
                    // Pedindo o nome: o jogo por baixo não recomeça.
                    e.preventDefault();
                    e.stopImmediatePropagation();
                }
                return;
            }
            // Só mostrando: a tecla vale para o jogo (Enter já joga de novo) e o cartão sai da frente.
            if (inside(e) ? e.key === "Escape" : !e.repeat && e.key !== "Tab" && (e.key === "Enter" || performance.now() - openedAt > GRACE)) close();
        }, true);
        window.addEventListener("pointerdown", (e) => {
            if (host && mode === "show" && !inside(e) && performance.now() - openedAt > GRACE) close();
        }, true);

        return { open };
    })();

    window.DinoRanking = { NAME_MAX, read, score, result, name, setName, rename, giveLastTo, format };
})();
