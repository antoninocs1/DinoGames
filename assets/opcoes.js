/* ========================================================
   DinoGames — opcoes.js
   No celular em pé, recolhe as opções do topo (header .settings)
   num botão "⚙ Opções" com o resumo do que está escolhido,
   como no Xadrez e no Siga o Dino: o jogo aparece logo.
   No computador as opções começam abertas e o botão
   "Ocultar opções" as esconde; a escolha vale para todos os
   jogos e fica guardada.
   ======================================================== */
(() => {
    const iniciar = () => {
        const settings = document.querySelector("header .settings");
        if (!settings) return;
        if (!settings.id) settings.id = "settings";
        // O Xadrez e o Siga o Dino já têm o próprio botão do celular.
        if (!document.getElementById("btn-opts")) noCelular(settings);
        noComputador(settings, document.getElementById("btn-opts"));
    };

    // Resumo: as duas primeiras escolhas visíveis (ex.: "Médio · Normal").
    const resumoDe = (settings) => {
        const visivel = (el) => {
            for (let n = el; n && n !== settings; n = n.parentElement) {
                if (n.hidden || getComputedStyle(n).display === "none") return false;
            }
            return true;
        };
        return [...settings.querySelectorAll("select")]
            .filter((s) => !s.disabled && visivel(s))
            .slice(0, 2)
            .map((s) => s.options[s.selectedIndex]?.text || "")
            .filter(Boolean).join(" · ");
    };

    const noCelular = (settings) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.id = "btn-opts";
        btn.className = "btn opts-toggle";
        btn.setAttribute("aria-expanded", "false");
        btn.setAttribute("aria-controls", settings.id);
        btn.innerHTML = '⚙ Opções <span class="opts-sum"></span>' +
            '<svg class="opts-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
        settings.before(btn);
        const resumo = btn.querySelector(".opts-sum");

        const atualizar = () => { resumo.textContent = resumoDe(settings); };

        btn.addEventListener("click", () => {
            const aberto = !document.body.classList.contains("opts-open");
            document.body.classList.toggle("opts-open", aberto);
            btn.setAttribute("aria-expanded", String(aberto));
            if (!aberto) atualizar();
        });
        settings.addEventListener("change", () => setTimeout(atualizar, 0));
        setTimeout(atualizar, 0);
        window.addEventListener("load", atualizar);
    };
    // ---------- Computador ----------
    const CHAVE = "dinogames-opcoes-ocultas";
    const ESTILO = `
        .btn.opts-pc { flex: none; display: inline-flex; align-items: center; gap: 8px; max-width: 100%; margin-left: auto; padding: 8px 12px; font-size: 13px; }
        .btn.opts-pc[hidden], .settings.opts-oculta { display: none !important; }
        .btn.opts-pc span { font-weight: 500; opacity: .75; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .btn.opts-pc:not([hidden]) + .settings, .btn.opts-pc:not([hidden]) + .btn + .settings { margin-left: 0; }`;

    const noComputador = (settings, btnCelular) => {
        const estilo = document.createElement("style");
        estilo.textContent = ESTILO;
        document.head.append(estilo);

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn opts-pc";
        btn.setAttribute("aria-controls", settings.id);
        const texto = document.createElement("b");
        const resumo = document.createElement("span");
        btn.append(texto, resumo);
        (btnCelular || settings).before(btn);

        let oculta = false;
        try { oculta = localStorage.getItem(CHAVE) === "1"; } catch { /* indisponível */ }

        const atualizar = () => {
            // Onde o botão do celular aparece, é ele quem manda.
            const celular = getComputedStyle(btnCelular).display !== "none";
            btn.hidden = celular;
            settings.classList.toggle("opts-oculta", oculta && !celular);
            btn.setAttribute("aria-expanded", String(!oculta));
            texto.textContent = oculta ? "⚙ Mostrar opções" : "⚙ Ocultar opções";
            resumo.textContent = oculta ? resumoDe(settings) : "";
            resumo.hidden = !oculta;
        };
        btn.addEventListener("click", () => {
            oculta = !oculta;
            try { localStorage.setItem(CHAVE, oculta ? "1" : "0"); } catch { /* indisponível */ }
            atualizar();
            window.dispatchEvent(new Event("resize")); // o jogo se ajusta ao espaço que sobrou
        });
        window.addEventListener("resize", atualizar);
        window.addEventListener("load", atualizar);
        atualizar();
    };

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
    else iniciar();
})();
