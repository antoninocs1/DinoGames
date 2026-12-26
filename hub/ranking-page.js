// Página Ranking: quem está jogando, classificação geral e as listas de cada jogo.
// Os dados vêm de assets/ranking.js (os jogos gravam lá no fim de cada partida).
(() => {
    const R = window.DinoRanking;
    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
    const MEDAL = { 1: "🥇", 2: "🥈", 3: "🥉" };
    const place = (n) => MEDAL[n] || `${n}º`;
    let chosen = null; // jogo aberto na página
    let asking = null; // nome esperando a confirmação para excluir
    let editing = null; // nome sendo trocado

    const renderPlayers = (d) => {
        $("rank-current").innerHTML = [R.GUEST, ...d.players].map((n) =>
            `<option value="${esc(n)}"${n === d.current ? " selected" : ""}>${esc(n)}</option>`).join("");
        const guestPlayed = Object.values(d.games).some((b) => Object.values(b).some((l) => l.rows.some((r) => r.name === R.GUEST)));
        const canEdit = d.current !== R.GUEST || guestPlayed;
        $("rank-rename").hidden = $("rank-remove").hidden = !canEdit || !!asking || !!editing;
        $("rank-ask").hidden = !asking;
        if (asking) $("rank-ask-text").textContent = `Excluir ${asking} e todos os seus resultados do ranking?`;
        $("rank-new").placeholder = editing ? `Novo nome de ${editing}` : "Nome do jogador";
        $("rank-add").textContent = editing ? "Salvar nome" : "Adicionar";
        $("rank-cancel").hidden = !editing;
    };

    const renderOverall = (d) => {
        const people = R.overall(d);
        $("rank-overall").innerHTML = people.length ? `
            <table class="rank-table">
                <thead><tr><th>Jogador</th><th title="Primeiros lugares">🥇</th><th title="Segundos lugares">🥈</th><th title="Terceiros lugares">🥉</th><th>Vitórias</th></tr></thead>
                <tbody>${people.map((p) => `<tr${p.name === d.current ? ' class="me"' : ""}><td>${esc(p.name)}</td>${p.medals.map((m) => `<td>${m}</td>`).join("")}<td>${p.wins}</td></tr>`).join("")}</tbody>
            </table>` : '<p>Ninguém no ranking ainda. Adicione um jogador e termine uma partida.</p>';
    };

    const table = (list, me) => {
        const rows = R.ranked(list).slice(0, 10);
        const isResult = list.kind === "result";
        return `<table class="rank-table">
            <thead><tr><th>Lugar</th><th>Jogador</th>${isResult ? '<th title="Vitórias">V</th><th title="Empates">E</th><th title="Derrotas">D</th>' : `<th>${list.unit === "tempo" ? "Tempo" : "Melhor"}</th>`}</tr></thead>
            <tbody>${rows.map((r) => `<tr${r.name === me ? ' class="me"' : ""}><td>${place(r.place)}</td><td>${esc(r.name)}</td>${
                isResult ? `<td>${r.v}</td><td>${r.e}</td><td>${r.d}</td>` : `<td>${esc(R.format(list, r.value))}</td>`}</tr>`).join("")}</tbody>
        </table>`;
    };

    const renderGames = (d) => {
        const games = (window.DINO_GAMES || []).filter((g) => d.games[g.id]);
        if (!games.some((g) => g.id === chosen)) chosen = games[0]?.id ?? null;
        $("rank-game-field").hidden = !games.length;
        $("rank-game").innerHTML = games.map((g) => `<option value="${g.id}"${g.id === chosen ? " selected" : ""}>${esc(g.title)}</option>`).join("");
        $("rank-boards").innerHTML = chosen
            ? Object.entries(d.games[chosen]).sort(([a], [b]) => a.localeCompare(b, "pt-BR", { numeric: true }))
                .map(([name, list]) => `<div class="rank-board"><h4>${esc(name)}</h4>${table(list, d.current)}</div>`).join("")
            : "<p>As listas de cada jogo aparecem aqui depois da primeira partida terminada.</p>";
    };

    /** Mostra a página. gameId: jogo que já abre escolhido. */
    const render = (gameId) => {
        if (gameId) chosen = gameId;
        const d = R.read();
        renderPlayers(d);
        renderOverall(d);
        renderGames(d);
    };

    $("rank-current").addEventListener("change", (e) => { asking = editing = null; R.setCurrent(e.target.value); render(); });
    $("rank-game").addEventListener("change", (e) => render(e.target.value));
    $("rank-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const input = $("rank-new");
        const ok = editing ? R.rename(editing, input.value) : R.addPlayer(input.value);
        if (!ok) { input.focus(); return; }
        editing = null;
        input.value = "";
        render();
    });
    $("rank-rename").addEventListener("click", () => {
        editing = R.read().current;
        $("rank-new").value = editing === R.GUEST ? "" : editing;
        render();
        $("rank-new").focus();
    });
    $("rank-cancel").addEventListener("click", () => { editing = null; $("rank-new").value = ""; render(); });
    $("rank-remove").addEventListener("click", () => { asking = R.read().current; render(); $("rank-no").focus(); });
    $("rank-no").addEventListener("click", () => { asking = null; render(); });
    $("rank-yes").addEventListener("click", () => { R.removePlayer(asking); asking = null; render(); });
    // Outra aba terminou uma partida: atualiza a página aberta.
    window.addEventListener("storage", (e) => { if (e.key === "dinogames-ranking" && !$("page-ranking").hidden) render(); });

    window.DinoRankingPage = { render };
})();
