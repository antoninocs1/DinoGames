/* ========================================================
   DinoGames — online-help.js
   Janela "Como jogar online" dos jogos com modo Online
   (Xadrez, Damas, AeroHockey e Labirinto). No Xadrez tem
   também a aba "Por link (WhatsApp)".

   Uso: <script src="../assets/online-help.js" data-game="xadrez"></script>
   e qualquer botão com o atributo data-online-help abre a
   janela (data-online-help="link" abre na aba do link;
   "auto" abre na aba do modo escolhido no jogo).
   ======================================================== */
(() => {
    "use strict";
    const script = document.currentScript;
    const game = (script && script.dataset.game) || "";

    // Avisos que valem para todo jogo online (servidor do DinoGames)
    const common = [
        "Todos precisam estar com o jogo <b>aberto e com internet</b> durante a partida.",
        "Na primeira vez do dia o servidor pode estar “dormindo”: aparece <i>Acordando o servidor online…</i> e leva até 1 minuto. Se não conseguir, toque em <b>↻ Tentar de novo</b>.",
        "Se a internet cair, o jogo reconecta sozinho e volta para a mesma partida.",
    ];
    const boardGame = (name) => ({
        lead: `Os dois jogam <b>ao mesmo tempo</b>, cada um no seu aparelho, como numa partida ao vivo. O lance aparece na hora na tela do outro.`,
        steps: [
            `Escolha o modo <b>Online (código)</b> e a cor das suas peças.`,
            `Toque em <b>Criar partida</b>. Aparece um <b>código de 4 letras</b> (ex.: <code>KXPT</code>).`,
            `Mande o código para o amigo (WhatsApp, ligação, mensagem…).`,
            `O amigo abre ${name} do DinoGames, escolhe <b>Online (código)</b>, digita o código e toca em <b>Entrar</b>.`,
            `Pronto: é só jogar. Não precisa mandar mais nada.`,
        ],
        notes: [...common, "Dá para <b>propor empate</b>, <b>desistir</b> e pedir <b>revanche</b> (com as cores trocadas)."],
        best: "jogar agora, os dois ao mesmo tempo.",
    });
    const GAMES = {
        xadrez: {
            online: boardGame("o Xadrez"),
            link: {
                lead: `Funciona como <b>xadrez por correspondência</b>: cada um joga quando puder. <b>Sim, a cada lance você envia um novo link</b>, e o amigo responde com outro.`,
                steps: [
                    `Escolha o modo <b>Por link (WhatsApp)</b> e faça o seu lance no tabuleiro.`,
                    `Toque em <b>📤 Enviar lance</b> e escolha o WhatsApp (no computador, o link é copiado: cole na conversa).`,
                    `O amigo toca no link: o Xadrez abre com a partida <b>até o seu lance</b>, na vez dele.`,
                    `Ele faz o lance dele, toca em <b>📤 Enviar lance</b> e manda o link de volta para você.`,
                    `Você abre o link que recebeu, joga e envia de novo… e assim até o fim.`,
                ],
                notes: [
                    "O link leva <b>a partida inteira</b> (todos os lances). Por isso use sempre o <b>link mais recente</b>; os antigos abrem a partida como estava naquela hora.",
                    "Não precisa de servidor nem de ficar com o jogo aberto: dá para responder horas ou dias depois.",
                    "Se o link abrir no navegador errado, copie e cole no campo <b>“Recebeu um link? Cole aqui”</b>.",
                    "Sem relógio: cada um pensa o tempo que quiser.",
                ],
                best: "jogar sem pressa, cada um no seu tempo.",
            },
        },
        damas: {
            online: (() => {
                const g = boardGame("as Damas");
                g.notes.splice(common.length, 0, "O servidor confere cada lance e as regras (captura obrigatória, empates), então ninguém joga errado sem querer.");
                return g;
            })(),
        },
        aero: {
            online: {
                lead: "Os dois jogam <b>ao mesmo tempo</b>, cada um no seu aparelho: o disco anda igual nas duas telas.",
                steps: [
                    "Em <b>Jogadores</b>, escolha <b>Online (código)</b>.",
                    "Na mesa, toque em <b>Criar partida</b>. Aparece um <b>código de 4 letras</b> (ex.: <code>KXPT</code>).",
                    "Mande o código para o amigo (WhatsApp, ligação, mensagem…).",
                    "O amigo abre o AeroHockey do DinoGames, escolhe <b>Online (código)</b>, digita o código e toca em <b>Entrar</b>.",
                    "Depois da contagem, a partida começa. Não precisa mandar mais nada.",
                ],
                notes: [
                    ...common,
                    "Cada um vê o <b>próprio gol à esquerda</b> (ou embaixo, com o celular em pé).",
                    "Valem as opções (pontos, velocidade…) de <b>quem criou</b> a partida. No fim, dá para pedir revanche.",
                ],
                best: "jogar agora, os dois ao mesmo tempo.",
            },
        },
        maze: {
            online: {
                lead: "De <b>2 a 4 jogadores</b> correm no mesmo labirinto, cada um no seu aparelho, ao mesmo tempo.",
                steps: [
                    "Em <b>Modo</b>, escolha <b>Online: criar partida</b> e toque em <b>▶ Criar partida</b>. Aparece um <b>código de 4 letras</b> (ex.: <code>KXPT</code>).",
                    "Mande o código para os amigos (WhatsApp, ligação, mensagem…).",
                    "Cada amigo abre o Labirinto do DinoGames, escolhe <b>Online: entrar</b>, digita o código e toca em <b>▶ Entrar</b>.",
                    "Assim que o segundo jogador entra, começa a contagem e a corrida. Ganha a rodada quem achar a saída primeiro.",
                ],
                notes: [...common, "Até 4 jogadores: quem entra no meio da corrida joga a partir da próxima rodada.", "No computador, <b>Tab</b> mostra quem está na partida."],
                best: "jogar agora, todos ao mesmo tempo.",
            },
        },
    };
    const info = GAMES[game];
    if (!info) return;

    const pane = (tab, d) => `
        <section class="oh-pane" data-pane="${tab}">
            <p class="oh-lead">${d.lead}</p>
            <ol>${d.steps.map((s) => `<li>${s}</li>`).join("")}</ol>
            <ul class="oh-notes">${d.notes.map((s) => `<li>${s}</li>`).join("")}</ul>
            <p class="oh-best">👍 Melhor para: ${d.best}</p>
        </section>`;
    const tabs = info.link ? `
        <div class="oh-tabs" role="tablist">
            <button type="button" role="tab" data-tab="online">🌐 Online (código)</button>
            <button type="button" role="tab" data-tab="link">💬 Por link (WhatsApp)</button>
        </div>` : "";

    const dlg = document.createElement("dialog");
    dlg.className = "online-help";
    dlg.setAttribute("aria-labelledby", "oh-title");
    dlg.innerHTML = `
        <form method="dialog" class="oh-card">
            <div class="oh-head">
                <h2 id="oh-title">${info.link ? "Jogar à distância" : "Como jogar online"}</h2>
                <button class="oh-x" type="submit" aria-label="Fechar">✕</button>
            </div>
            ${tabs}
            ${pane("online", info.online)}
            ${info.link ? pane("link", info.link) : ""}
            <div class="oh-foot"><button class="oh-ok" type="submit">Entendi</button></div>
        </form>`;

    const show = (tab) => {
        dlg.querySelectorAll(".oh-tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
        dlg.querySelectorAll(".oh-pane").forEach((p) => (p.hidden = p.dataset.pane !== tab));
    };
    const open = (tab = "online") => {
        if (tab === "auto") tab = document.body.dataset.mode === "link" ? "link" : "online";
        show(info[tab] ? tab : "online");
        if (dlg.showModal) dlg.showModal();
        else dlg.setAttribute("open", "");
    };
    const mount = () => {
        document.body.appendChild(dlg);
        dlg.querySelectorAll(".oh-tabs button").forEach((b) => b.addEventListener("click", () => show(b.dataset.tab)));
        dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); // toque fora fecha
        // Com a janela aberta, as teclas não comandam o jogo (Esc fecha a janela)
        window.addEventListener("keydown", (e) => { if (dlg.open) e.stopPropagation(); }, true);
        document.addEventListener("click", (e) => {
            const b = e.target.closest && e.target.closest("[data-online-help]");
            if (!b) return;
            e.preventDefault();
            e.stopPropagation();
            open(b.dataset.onlineHelp || "online");
        }, true);
    };
    if (document.body) mount();
    else document.addEventListener("DOMContentLoaded", mount);

    window.DinoOnlineHelp = { open, isOpen: () => dlg.open };
})();
