/* ========================================================
   DinoGames — combobox.js (mesmo modelo do projeto PCF)
   No celular, troca a lista do sistema dos <select> por uma
   lista compacta com título e marca na opção escolhida.
   O <select> continua na página guardando valor e eventos.
   ======================================================== */
(() => {
    const MARGEM = 8;
    const LARGURA_MINIMA = 220;
    const TOQUE_TOLERANCIA = 10;
    const CHECK_SVG = '<svg class="dg-combo-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.8 10A10 10 0 1 1 17 3.34"/><path d="m9 11 3 3L22 4"/></svg>';
    const modoCelular = window.matchMedia("(pointer: coarse), (max-width: 760px)");
    let aberta = null;
    let toqueInicio = null;

    const elegivel = (el) => modoCelular.matches && el instanceof HTMLSelectElement && !el.disabled && !el.multiple && el.size <= 1;

    const fechar = (devolverFoco = false) => {
        if (!aberta) return;
        const { lista, select } = aberta;
        aberta = null;
        lista.remove();
        if (devolverFoco && select.isConnected) select.focus({ preventScroll: true });
    };

    const tituloDe = (select) => {
        const rotulo = (select.id && document.querySelector(`label[for="${CSS.escape(select.id)}"]`))
            || select.closest("label")?.querySelector("span");
        return (rotulo?.textContent || select.getAttribute("aria-label") || "").trim();
    };

    const posicionar = (lista, select) => {
        const r = select.getBoundingClientRect();
        const larguraTela = document.documentElement.clientWidth;
        const alturaTela = window.innerHeight;
        const largura = Math.min(Math.max(r.width, LARGURA_MINIMA), larguraTela - MARGEM * 2);
        lista.style.width = `${largura}px`;
        lista.style.left = `${Math.max(MARGEM, Math.min(r.left, larguraTela - largura - MARGEM))}px`;
        const abaixo = alturaTela - r.bottom - MARGEM * 2;
        const acima = r.top - MARGEM * 2;
        if (lista.scrollHeight <= abaixo || abaixo >= acima) {
            lista.style.top = `${r.bottom + MARGEM}px`;
            lista.style.maxHeight = `${abaixo}px`;
        } else {
            lista.style.bottom = `${alturaTela - r.top + MARGEM}px`;
            lista.style.maxHeight = `${acima}px`;
        }
    };

    const escolher = (select, valor) => {
        const mudou = select.value !== valor;
        fechar(true);
        if (!mudou || !select.isConnected) return;
        select.value = valor;
        select.dispatchEvent(new Event("input", { bubbles: true }));
        select.dispatchEvent(new Event("change", { bubbles: true }));
    };

    const abrir = (select, peloTeclado = false) => {
        if (aberta?.select === select) { fechar(true); return; }
        fechar();
        const lista = document.createElement("div");
        lista.className = "dg-combo-lista";
        lista.setAttribute("role", "listbox");
        const titulo = tituloDe(select);
        if (titulo) {
            const t = document.createElement("div");
            t.className = "dg-combo-titulo";
            t.textContent = titulo;
            lista.appendChild(t);
        }
        [...select.options].filter((o) => !o.hidden).forEach((o) => {
            const opt = document.createElement("button");
            opt.type = "button";
            opt.className = `dg-combo-opt${o.selected ? " selected" : ""}`;
            opt.setAttribute("role", "option");
            opt.setAttribute("aria-selected", String(o.selected));
            opt.disabled = o.disabled;
            // Ícone da opção (data-icon), quando a página registra os desenhos em window.DINO_SELECT_ICONS.
            const icone = o.dataset.icon && window.DINO_SELECT_ICONS?.[o.dataset.icon];
            if (icone) opt.insertAdjacentHTML("beforeend", `<span class="dg-combo-icone" aria-hidden="true">${icone}</span>`);
            const texto = document.createElement("span");
            // "Automático (muda a cada rodada)": o parêntese em letra menor.
            const m = /^(.*?\S)\s*(\([^()]*\))\s*$/.exec(o.textContent.trim());
            if (m) {
                texto.textContent = `${m[1]} `;
                const par = document.createElement("span");
                par.className = "dg-combo-par";
                par.textContent = m[2];
                texto.appendChild(par);
            } else texto.textContent = o.textContent;
            opt.appendChild(texto);
            if (o.selected) opt.insertAdjacentHTML("beforeend", CHECK_SVG);
            opt.onclick = () => escolher(select, o.value);
            lista.appendChild(opt);
        });
        document.body.appendChild(lista);
        posicionar(lista, select);
        aberta = { lista, select };
        const atual = lista.querySelector(".selected");
        if (atual) atual.scrollIntoView({ block: "nearest" });
        if (peloTeclado) (atual || lista.querySelector(".dg-combo-opt:not(:disabled)"))?.focus({ preventScroll: true });
    };

    const moverFoco = (e) => {
        const opcoes = [...aberta.lista.querySelectorAll(".dg-combo-opt:not(:disabled)")];
        if (!opcoes.length) return;
        const i = opcoes.indexOf(document.activeElement);
        const destino = { ArrowDown: Math.min(i + 1, opcoes.length - 1), ArrowUp: Math.max(i - 1, 0), Home: 0, End: opcoes.length - 1 }[e.key];
        e.preventDefault();
        opcoes[destino].focus();
    };

    // Mouse (tela estreita): impede a lista do sistema
    document.addEventListener("mousedown", (e) => {
        if (!elegivel(e.target)) return;
        e.preventDefault();
        e.target.focus({ preventScroll: true });
        abrir(e.target);
    });

    // Toque: arrastar o dedo sobre o campo é rolagem, não abre
    document.addEventListener("touchstart", (e) => {
        const t = e.changedTouches[0];
        toqueInicio = { x: t.clientX, y: t.clientY };
    }, { passive: true });
    document.addEventListener("touchend", (e) => {
        if (!elegivel(e.target) || !toqueInicio) return;
        const t = e.changedTouches[0];
        if (Math.abs(t.clientX - toqueInicio.x) > TOQUE_TOLERANCIA || Math.abs(t.clientY - toqueInicio.y) > TOQUE_TOLERANCIA) return;
        e.preventDefault();
        abrir(e.target);
    }, { passive: false });

    document.addEventListener("keydown", (e) => {
        if (aberta) {
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(true); }
            else if (e.key === "Tab") fechar(true);
            else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) { moverFoco(e); e.stopPropagation(); }
            else if (e.key === "Enter" || e.key === " ") e.stopPropagation(); // o botão focado escolhe; o jogo não reage
            return;
        }
        const abreLista = e.key === "Enter" || e.key === " " || e.key === "F4"
            || (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp"));
        if (abreLista && elegivel(e.target)) {
            e.preventDefault();
            e.stopPropagation();
            abrir(e.target, true);
        }
    }, true);

    document.addEventListener("pointerdown", (e) => {
        if (aberta && !aberta.lista.contains(e.target) && e.target !== aberta.select) fechar();
    }, true);
    window.addEventListener("scroll", (e) => {
        if (aberta && !aberta.lista.contains(e.target)) fechar();
    }, true);
    window.addEventListener("resize", () => fechar());
})();

/* ========================================================
   Texto entre parênteses menor no combobox fechado
   Ex.: "Automático (muda a cada rodada)" mostra "Automático"
   na fonte do campo e "(muda a cada rodada)" menor, para não
   ficar cortado. O <select> nativo não aceita dois tamanhos de
   fonte, então um rótulo por cima mostra o texto e o próprio
   <select> fica com a letra transparente (a lista não muda).
   ======================================================== */
(() => {
    const PARENTESE = /^(.*?\S)\s*(\([^()]*\))\s*$/;
    const ESPACO_SETA = 20; // seta do <select> do sistema
    const RECUO_SISTEMA = 4; // o <select> do sistema recua o texto um pouco
    const preparados = new Set();
    let pendente = false;

    const partes = (texto) => {
        const m = PARENTESE.exec(texto.trim());
        return m ? [m[1], m[2]] : null;
    };

    const desenhar = (select) => {
        const caixa = select._dgParenteses;
        if (!caixa) return;
        const p = select.selectedIndex >= 0 ? partes(select.options[select.selectedIndex].textContent) : null;
        select.classList.toggle("dg-par-on", !!p);
        if (!p) { caixa.hidden = true; return; }
        caixa.hidden = false;
        caixa.firstChild.textContent = `${p[0]} `;
        caixa.lastChild.textContent = p[1];
        const cs = getComputedStyle(select);
        const pai = caixa.parentElement.getBoundingClientRect();
        const r = select.getBoundingClientRect();
        const bl = parseFloat(cs.borderLeftWidth) || 0;
        const br = parseFloat(cs.borderRightWidth) || 0;
        const pl = parseFloat(cs.paddingLeft) || 0;
        const pr = parseFloat(cs.paddingRight) || 0;
        const sistema = cs.appearance !== "none";
        const seta = sistema ? Math.max(pr, ESPACO_SETA) : pr;
        const recuo = sistema ? RECUO_SISTEMA : 0;
        const largura = Math.max(0, r.width - bl - br - pl - recuo - seta);
        caixa.style.left = `${r.left - pai.left + bl + pl + recuo}px`;
        caixa.style.width = `${largura}px`;
        caixa.style.font = cs.font;
        // Cabe numa linha? Se não, o parêntese vai para a 2ª linha e o campo cresce o necessário.
        caixa.classList.remove("dg-par-2l");
        caixa.firstChild.style.fontSize = "";
        caixa.style.height = "";
        select.style.minHeight = "";
        const r1 = select.getBoundingClientRect();
        const precisa = caixa.firstChild.scrollWidth + caixa.lastChild.scrollWidth;
        if (precisa > largura + 1) {
            caixa.classList.add("dg-par-2l");
            const principal = caixa.firstChild;
            principal.style.maxWidth = "none";
            const larguraTexto = principal.getBoundingClientRect().width;
            principal.style.maxWidth = "";
            if (larguraTexto > largura) principal.style.fontSize = `${Math.max(0.8, (largura / larguraTexto) * 0.97).toFixed(3)}em`;
            const alto = caixa.scrollHeight + 4;
            if (alto > r1.height) select.style.minHeight = `${Math.ceil(alto)}px`;
        }
        const r2 = select.getBoundingClientRect();
        caixa.style.top = `${r2.top - pai.top}px`;
        caixa.style.height = `${r2.height}px`;
        caixa.style.letterSpacing = cs.letterSpacing;
        caixa.style.color = select.style.getPropertyValue("--dg-par-cor") || cs.color;
        caixa.style.opacity = select.disabled ? "0.5" : "";
    };

    const desenharTodos = () => {
        pendente = false;
        preparados.forEach((s) => (s.isConnected ? desenhar(s) : preparados.delete(s)));
        procurar();
    };
    const agendar = () => {
        if (pendente) return;
        pendente = true;
        requestAnimationFrame(desenharTodos);
    };

    const preparar = (select) => {
        if (select._dgParenteses || select.multiple || select.size > 1) return;
        if (![...select.options].some((o) => partes(o.textContent))) return;
        // Usa o envoltório que já existe (ícones do Siga o Dino) ou cria um.
        let caixaPai = select.parentElement;
        if (!caixaPai.classList.contains("sel-wrap")) {
            caixaPai = document.createElement("span");
            caixaPai.className = "dg-par-wrap";
            select.parentNode.insertBefore(caixaPai, select);
            caixaPai.appendChild(select);
        }
        caixaPai.classList.add("dg-par-pai");
        const cor = getComputedStyle(select).color;
        select.style.setProperty("--dg-par-cor", cor);
        const caixa = document.createElement("span");
        caixa.className = "dg-par-texto";
        caixa.setAttribute("aria-hidden", "true");
        caixa.append(document.createElement("span"), document.createElement("small"));
        caixaPai.appendChild(caixa);
        select._dgParenteses = caixa;
        preparados.add(select);
        select.addEventListener("change", agendar);
        select.addEventListener("input", agendar);
        new MutationObserver(agendar).observe(select, { childList: true, subtree: true, characterData: true });
        if (window.ResizeObserver) new ResizeObserver(agendar).observe(select);
        desenhar(select);
    };

    const procurar = () => document.querySelectorAll("select").forEach(preparar);

    // Valor trocado pelo código (select.value = ...) não dispara "change": avisa também.
    const vigiar = (proto, nome) => {
        const d = Object.getOwnPropertyDescriptor(proto, nome);
        if (!d?.set) return;
        Object.defineProperty(proto, nome, {
            ...d,
            set(v) { d.set.call(this, v); if (preparados.size) agendar(); },
        });
    };
    vigiar(HTMLSelectElement.prototype, "value");
    vigiar(HTMLSelectElement.prototype, "selectedIndex");
    vigiar(HTMLOptionElement.prototype, "selected");

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", procurar);
    else procurar();
    window.addEventListener("load", agendar);
    window.addEventListener("resize", agendar);
    document.fonts?.ready.then(agendar);
    window.DinoSelectParenteses = { refresh: agendar };
})();
