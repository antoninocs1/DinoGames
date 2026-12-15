/* ========================================================
   DinoGames — opcoes.js
   No celular em pé, recolhe as opções do topo (header .settings)
   num botão "⚙ Opções" com o resumo do que está escolhido,
   como no Xadrez e no Siga o Dino: o jogo aparece logo.
   ======================================================== */
(() => {
    const iniciar = () => {
        const settings = document.querySelector("header .settings");
        if (!settings || document.getElementById("btn-opts")) return;
        if (!settings.id) settings.id = "settings";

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

        // Resumo: as duas primeiras escolhas visíveis (ex.: "Médio · Normal").
        const visivel = (el) => {
            for (let n = el; n && n !== settings; n = n.parentElement) {
                if (n.hidden || getComputedStyle(n).display === "none") return false;
            }
            return true;
        };
        const atualizar = () => {
            resumo.textContent = [...settings.querySelectorAll("select")]
                .filter((s) => !s.disabled && visivel(s))
                .slice(0, 2)
                .map((s) => s.options[s.selectedIndex]?.text || "")
                .filter(Boolean).join(" · ");
        };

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
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
    else iniciar();
})();
