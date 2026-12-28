(() => {
    const games = window.DINO_GAMES || [];
    const icons = window.DINO_ICONS || {};

    const $ = (id) => document.getElementById(id);
    const root = document.documentElement;
    const app = document.querySelector(".app");
    const backdrop = $("backdrop");
    const gameList = $("game-list");
    const cards = $("cards");
    const player = $("player");
    const frame = $("game-frame");
    const loading = $("loading");
    const info = $("info");
    const gameWindow = $("game-window");
    const title = $("topbar-title");
    const actions = $("topbar-actions");
    const divider = $("topbar-divider");
    const menuToggle = $("menu-toggle");
    const themeMeta = document.querySelector('meta[name="theme-color"]');

    const PAGES = {
        home: { el: $("home"), title: "Início" },
        sobre: { el: $("page-sobre"), title: "Sobre" },
        apoie: { el: $("page-apoie"), title: "Nos apoie" },
        tutorial: { el: $("page-tutorial"), title: "Tutorial de Música" },
        ranking: { el: $("page-ranking"), title: "Ranking" },
    };

    // Versão do app (mostrada no rodapé do menu). Para publicar uma nova versão rode
    // "npm run versao": ele atualiza este número, o cache do sw.js e os ?v= dos arquivos.
    const APP_VERSION = "1.179";
    // Abre os jogos com ?v= para o navegador não usar arquivos de uma versão antiga.
    const withVersion = (path) => `${path}${path.includes("?") ? "&" : "?"}v=${APP_VERSION}`;
    $("app-version").innerHTML = `<span class="app-version-label">Versão </span>${APP_VERSION}`;

    const COLLAPSED_KEY = "dinogames-sidebar-collapsed";
    const THEME_KEY = "dinogames-theme";
    const GLOW_KEY = "dinogames-glow";
    const PIX_KEY = "71988177989";
    const mobileQuery = window.matchMedia("(max-width: 860px)");

    let currentGame = null;
    let lastGame = null; // último jogo aberto: o Ranking já abre nele

    const storage = {
        get(key) {
            try { return localStorage.getItem(key); } catch { return null; }
        },
        set(key, value) {
            try { localStorage.setItem(key, value); } catch { /* indisponível */ }
        },
    };

    const escapeHtml = (text) =>
        String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    // ---------- Ícones ----------

    const renderIcons = (scope = document) => {
        scope.querySelectorAll("[data-icon]").forEach((el) => {
            const icon = icons[el.dataset.icon];
            if (icon && !el.firstElementChild) el.innerHTML = icon;
        });
        scope.querySelectorAll("[data-dino]").forEach((el) => {
            if (!el.firstElementChild) el.innerHTML = window.DINO_LOGO || "";
        });
    };

    // ---------- Construção do menu e dos cartões ----------

    // Ícone SVG do jogo (cai para o texto do campo "icon" se não existir um SVG com esse nome).
    const gameIcon = (game) => icons[game.icon] || escapeHtml(game.icon);

    // Menu lateral: "Nome (complemento)" vira o nome com o complemento embaixo, em letra menor
    // (o menu não quebra linha e o nome comprido ficava cortado).
    const menuTitle = (title) => {
        const m = /^(.+?)\s*\((.+)\)$/.exec(title);
        return m ? `${escapeHtml(m[1])}<small>${escapeHtml(m[2])}</small>` : escapeHtml(title);
    };

    /** Jogos separados em grupos (window.DINO_GROUPS); os que não estão em nenhum vão para "Outros". */
    const gameGroups = () => {
        const byId = new Map(games.map((g) => [g.id, g]));
        const used = new Set();
        const groups = (window.DINO_GROUPS || []).map((grp) => ({
            ...grp,
            list: grp.games.map((id) => byId.get(id)).filter((g) => g && !used.has(g.id) && used.add(g.id)),
        })).filter((grp) => grp.list.length);
        const rest = games.filter((g) => !used.has(g.id));
        if (rest.length) groups.push({ id: "outros", title: "Outros", list: rest });
        return groups;
    };

    const renderMenu = () => {
        const groups = gameGroups();
        gameList.innerHTML = groups.map((grp) => `
            <p class="game-group" role="presentation"><span>${escapeHtml(grp.title)}</span></p>
            ${grp.list.map((game) => `
            <a class="game-link" href="#${game.id}" data-id="${game.id}" style="--accent:${game.color}" title="${escapeHtml(game.title)}">
                <span class="game-link-icon game-icon" aria-hidden="true">${gameIcon(game)}</span>
                <span class="game-link-title">${menuTitle(game.title)}</span>
            </a>`).join("")}
        `).join("");

        cards.innerHTML = groups.map((grp) => `
            <h3 class="cards-group">${escapeHtml(grp.title)} <small>${grp.list.length}</small></h3>
            ${grp.list.map((game) => `
            <a class="card" href="#${game.id}" style="--accent:${game.color}">
                <span class="card-icon game-icon" aria-hidden="true">${gameIcon(game)}</span>
                <span class="card-title">${escapeHtml(game.title)}</span>
                <span class="card-desc">${escapeHtml(game.description)}</span>
                <span class="card-play">Jogar ▶</span>
            </a>`).join("")}
        `).join("");

        $("stat-games").textContent = String(games.length);
    };

    const renderInfo = (game) => {
        info.innerHTML = `
            <h2><span class="info-icon game-icon" style="--accent:${game.color}" aria-hidden="true">${gameIcon(game)}</span> ${escapeHtml(game.title)}</h2>
            <p>${escapeHtml(game.description)}</p>
            <h3>Controles</h3>
            <dl class="controls">
                ${game.controls.map(([key, action]) => `
                    <div><dt><kbd>${escapeHtml(key)}</kbd></dt><dd>${escapeHtml(action)}</dd></div>
                `).join("")}
            </dl>
            <p class="hint">Clique dentro da janela do jogo se o teclado não responder.</p>
        `;
    };

    // ---------- Navegação ----------

    const focusGame = () => {
        try {
            frame.focus();
            frame.contentWindow?.focus();
        } catch { /* origem diferente: ignora */ }
    };

    const setGameUi = (visible) => {
        actions.hidden = !visible;
        divider.hidden = !visible;
        player.hidden = !visible;
    };

    const openTutorial = () => window.DinoPaginas.carregar(PAGES.tutorial.el).then((ok) => {
        if (ok) window.DinoTutorialMusica?.build();
    });
    PAGES.tutorial.el.addEventListener("click", (e) => e.target.closest("[data-tentar]") && openTutorial());

    const showPage = (name) => {
        Object.entries(PAGES).forEach(([key, page]) => {
            page.el.hidden = key !== name;
        });
        // Tutorial de Música: busca o texto e desenha as partituras na 1ª visita; cala o som ao sair.
        if (name === "tutorial") openTutorial();
        else window.DinoTutorialMusica?.stop();
        if (name === "ranking") window.DinoRankingPage?.render(lastGame);
    };

    // Índice dos tutoriais: rola até o capítulo sem trocar o endereço.
    document.addEventListener("click", (e) => {
        const link = e.target.closest("[data-ir]");
        if (!link) return;
        e.preventDefault();
        $(link.dataset.ir)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    /**
     * Troca a página do quadro do jogo. Antes, avisa o jogo que vai sair e espera um
     * instante: o jogo apaga o som suavemente (cortar o áudio no meio dava um estalo).
     */
    let swapTimer = 0;
    const setFrameSrc = (src) => {
        clearTimeout(swapTimer);
        const playing = frame.src && !frame.src.endsWith("about:blank");
        if (!playing) { frame.src = src; return; }
        try { frame.contentWindow?.postMessage({ type: "dinogames-sair" }, "*"); } catch { /* sem jogo */ }
        swapTimer = setTimeout(() => { frame.src = src; }, 160); // o jogo apaga o som antes (ver dinogames-sair)
    };

    /**
     * Abre um jogo. query: parâmetros de um link compartilhado (#siga-o-dino?musica=…),
     * passados ao jogo no endereço do quadro; com eles o jogo recarrega mesmo já aberto.
     */
    const openGame = (game, query = "") => {
        if (currentGame?.id === game.id && !query) {
            focusGame();
            return;
        }

        currentGame = game;
        lastGame = game.id;
        document.title = `${game.title} · DinoGames`;
        title.textContent = game.title;
        showPage(null);
        setGameUi(true);
        player.style.setProperty("--accent", game.color);
        loading.hidden = false;
        renderInfo(game);

        frame.title = game.title;
        setFrameSrc(withVersion(query ? `${game.path}?${query}` : game.path));
    };

    const openPage = (name) => {
        if (currentGame) {
            currentGame = null;
            setFrameSrc("about:blank");
        }
        setGameUi(false);
        showPage(name);
        title.textContent = PAGES[name].title;
        document.title = name === "home" ? "DinoGames" : `${PAGES[name].title} · DinoGames`;
        PAGES[name].el.scrollTop = 0;
    };

    const updateActiveLinks = (activeKey) => {
        document.querySelectorAll(".sidebar .game-link").forEach((link) => {
            const key = link.dataset.id || link.dataset.page;
            const active = key === activeKey;
            link.classList.toggle("active", active);
            if (active) link.setAttribute("aria-current", "page");
            else link.removeAttribute("aria-current");
        });
    };

    const route = () => {
        // Link compartilhado: #jogo?parâmetros (o jogo recebe os parâmetros; o endereço
        // fica só #jogo, para recarregar a página não aplicar o link de novo).
        const [hashId, query = ""] = location.hash.slice(1).split(/\?(.*)/s);
        const id = decodeURIComponent(hashId);
        const game = games.find((g) => g.id === id);

        if (game) {
            if (query) history.replaceState(history.state, "", `${location.pathname}${location.search}#${hashId}`);
            openGame(game, query);
            updateActiveLinks(game.id);
        } else {
            const page = PAGES[id] ? id : "home";
            openPage(page);
            updateActiveLinks(page);
        }
        // Casinha no canto direito do topo: só fora da tela inicial.
        $("btn-inicio").hidden = !game && !(PAGES[id] && id !== "home");
        closeMobileMenu();
    };

    frame.addEventListener("load", () => {
        if (frame.src.endsWith("about:blank")) return;
        loading.hidden = true;
        focusGame();
    });

    // ---------- Menu lateral ----------

    const setCollapsed = (collapsed) => {
        app.classList.toggle("collapsed", collapsed);
        storage.set(COLLAPSED_KEY, collapsed ? "1" : "0");
    };

    const openMobileMenu = () => {
        app.classList.add("menu-open");
        backdrop.hidden = false;
        menuToggle.setAttribute("aria-expanded", "true");
    };

    const closeMobileMenu = () => {
        app.classList.remove("menu-open");
        backdrop.hidden = true;
        menuToggle.setAttribute("aria-expanded", "false");
    };

    $("sidebar-collapse").addEventListener("click", () => setCollapsed(!app.classList.contains("collapsed")));
    menuToggle.addEventListener("click", () => {
        if (mobileQuery.matches) {
            app.classList.contains("menu-open") ? closeMobileMenu() : openMobileMenu();
        } else {
            setCollapsed(!app.classList.contains("collapsed"));
        }
    });
    backdrop.addEventListener("click", closeMobileMenu);
    mobileQuery.addEventListener("change", closeMobileMenu);

    document.querySelectorAll("[data-home]").forEach((link) =>
        link.addEventListener("click", (event) => {
            event.preventDefault();
            history.pushState(null, "", location.pathname);
            route();
        })
    );

    // ---------- Tema claro/escuro ----------

    const applyTheme = (theme) => {
        root.setAttribute("data-theme", theme);
        themeMeta?.setAttribute("content", theme === "light" ? "#f4f6fb" : "#0f1117");
        const btn = $("btn-theme");
        const label = theme === "light" ? "Mudar para tema escuro" : "Mudar para tema claro";
        btn.title = label;
        btn.setAttribute("aria-label", label);
    };

    $("btn-theme").addEventListener("click", () => {
        const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
        storage.set(THEME_KEY, next);
        applyTheme(next);
    });

    // Sem preferência salva, acompanha a mudança de tema do sistema.
    window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", (event) => {
        if (!storage.get(THEME_KEY)) applyTheme(event.matches ? "light" : "dark");
    });

    // ---------- Efeito lanterna ----------

    const glowBtn = $("btn-glow");

    const getLight = () => {
        let light = $("dino-luz");
        if (!light) {
            light = document.createElement("div");
            light.id = "dino-luz";
            light.className = "dino-luz";
            light.setAttribute("aria-hidden", "true");
            document.body.appendChild(light);
        }
        return light;
    };

    const onGlowMove = (event) => {
        const light = getLight();
        light.style.setProperty("--glow-x", `${event.clientX}px`);
        light.style.setProperty("--glow-y", `${event.clientY}px`);
        light.style.opacity = "1";
    };

    const hideGlow = () => {
        const light = $("dino-luz");
        if (light) light.style.opacity = "0";
    };

    const setGlow = (enabled) => {
        glowBtn.setAttribute("aria-pressed", String(enabled));
        glowBtn.title = enabled ? "Desativar efeito lanterna" : "Ativar efeito lanterna";
        storage.set(GLOW_KEY, enabled ? "1" : "0");

        if (enabled) {
            document.addEventListener("mousemove", onGlowMove, { passive: true });
            root.addEventListener("mouseleave", hideGlow);
            // O mouse sobre o jogo não gera eventos no hub: apaga a luz para não ficar parada.
            frame.addEventListener("mouseenter", hideGlow);
        } else {
            document.removeEventListener("mousemove", onGlowMove);
            root.removeEventListener("mouseleave", hideGlow);
            frame.removeEventListener("mouseenter", hideGlow);
            $("dino-luz")?.remove();
        }
    };

    glowBtn.addEventListener("click", () => setGlow(glowBtn.getAttribute("aria-pressed") !== "true"));

    // ---------- Nos apoie ----------

    $("support-copy-pix").addEventListener("click", async () => {
        const feedback = $("support-copy-feedback");
        try {
            await navigator.clipboard.writeText(PIX_KEY);
            feedback.textContent = "Chave PIX copiada. Obrigado pelo seu apoio!";
        } catch {
            feedback.textContent = `Chave PIX: ${PIX_KEY}`;
        }
        feedback.classList.add("show");
    });

    // ---------- Ações do jogo ----------

    $("btn-reload").addEventListener("click", () => {
        if (!currentGame) return;
        loading.hidden = false;
        frame.src = withVersion(currentGame.path);
    });

    $("btn-fullscreen").addEventListener("click", () => {
        if (document.fullscreenElement) {
            document.exitFullscreen();
        } else {
            gameWindow.requestFullscreen?.().then(focusGame).catch(() => {});
        }
    });

    $("btn-close").addEventListener("click", () => {
        history.pushState(null, "", location.pathname);
        route();
    });

    document.addEventListener("fullscreenchange", focusGame);

    // ---------- PWA: modo offline e instalação ----------

    // ---------- Limpar o cache e carregar a versão atual ----------
    // Só o que é do DinoGames: PCF, DinoGames, MathAcs, SSena e EvangLar ficam no mesmo endereço e dividem caches e cookies.
    const clearCacheAndReload = async () => {
        if (!confirm("Limpar o cache do DinoGames e recarregar a versão atual?")) return;
        try {
            if (window.caches) {
                const keys = await caches.keys();
                await Promise.all(keys.filter((key) => key.startsWith("dinogames-")).map((key) => caches.delete(key)));
            }
            if ("serviceWorker" in navigator) {
                const regs = await navigator.serviceWorker.getRegistrations();
                const escopo = new URL("./", location.href).href;
                await Promise.all(regs.filter((reg) => reg.scope === escopo).map((reg) => reg.unregister()));
            }
        } catch (err) {
            console.warn("[DinoGames] Falha ao limpar o cache:", err);
        } finally {
            const url = new URL(window.location.href);
            url.searchParams.set("refresh", Date.now().toString());
            window.location.replace(url.toString());
        }
    };
    $("btn-refresh-cache").addEventListener("click", clearCacheAndReload);

    // Tira o ?refresh= da barra de endereço depois de recarregar.
    if (new URLSearchParams(location.search).has("refresh")) {
        const url = new URL(location.href);
        url.searchParams.delete("refresh");
        history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    }

    // ---------- Aviso de nova versão ----------
    // Quando uma versão nova do service worker assume o controle, oferece recarregar.
    const updateToast = $("update-toast");
    $("btn-update").addEventListener("click", () => window.location.reload());

    if ("serviceWorker" in navigator && location.protocol !== "file:") {
        const hadController = !!navigator.serviceWorker.controller;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
            if (hadController) updateToast.hidden = false;
        });
        window.addEventListener("load", () => {
            navigator.serviceWorker.register("sw.js").then((reg) => {
                // Procura atualização ao voltar para o app (útil quando ele fica aberto muito tempo).
                document.addEventListener("visibilitychange", () => {
                    if (!document.hidden) reg.update().catch(() => {});
                });
            }).catch(() => { /* sem modo offline */ });
        });
    }

    // ---------- Instalar como app (mesmo modelo do PCF) ----------
    // Os botões ficam visíveis enquanto o DinoGames não estiver rodando instalado.
    // Com o pedido de instalação do navegador (Chrome/Edge/Android) instala direto;
    // sem ele (iPhone, Firefox…) mostra as instruções.
    const installBtns = [$("btn-install"), $("home-install")];
    const installBox = $("install-box");
    const installModal = $("install-modal");
    let installPrompt = null;

    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isAndroid = /android/i.test(navigator.userAgent);
    const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

    const syncInstall = () => {
        const hide = isStandalone();
        installBtns.forEach((btn) => (btn.hidden = hide));
        installBox.hidden = hide;
    };

    const siteUrl = location.origin + location.pathname;
    const copyText = async (text) => {
        try {
            // Há navegadores que nem copiam nem recusam: depois de 1 s, tenta o modo antigo.
            await Promise.race([
                navigator.clipboard.writeText(text),
                new Promise((_, reject) => setTimeout(() => reject(new Error("sem resposta")), 1000)),
            ]);
            return true;
        } catch {
            // Janelas de dentro de outros apps podem bloquear a área de transferência.
            const area = document.createElement("textarea");
            area.value = text;
            area.style.cssText = "position:fixed;opacity:0";
            document.body.appendChild(area);
            area.select();
            let ok = false;
            try { ok = document.execCommand("copy"); } catch { /* sem suporte */ }
            area.remove();
            return ok;
        }
    };

    const showInstallSteps = () => {
        $("install-steps").innerHTML = isIos
            ? `<li>Toque no botão <strong>Compartilhar</strong> <span aria-hidden="true">⎋</span> do Safari.</li>
               <li>Escolha <strong>Adicionar à Tela de Início</strong>.</li>
               <li>Confirme em <strong>Adicionar</strong>.</li>`
            : isAndroid
            ? `<li>Toque em <strong>Abrir no Chrome</strong>, aqui embaixo.</li>
               <li>No Chrome, toque de novo em <strong>Instalar</strong> (a setinha no topo) ou no menu <strong>⋮</strong> → <strong>Adicionar à tela inicial</strong>.</li>
               <li>Confirme em <strong>Instalar</strong>.</li>`
            : `<li>Abra o menu do navegador (<strong>⋮</strong> ou <strong>…</strong>).</li>
               <li>Escolha <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.</li>
               <li>Confirme a instalação.</li>`;
        $("install-note").textContent = isIos ? "" : isAndroid
            ? "Se há um ✕ no canto de cima, o DinoGames está aberto dentro de outro app (WhatsApp, por exemplo), e ali o Android não deixa instalar. Se o botão não funcionar, copie o link e cole no Chrome."
            : "Se a opção não aparecer, use o Chrome, Edge ou Samsung Internet com o site aberto em HTTPS.";
        // Android: abre este mesmo endereço no Chrome, saindo da janela de dentro de outro app.
        const chrome = $("install-chrome");
        const copy = $("install-copy");
        chrome.hidden = copy.hidden = !isAndroid;
        copy.textContent = "Copiar o link";
        $("install-ok").className = isAndroid ? "btn-plain" : "btn-primary";
        if (isAndroid) {
            chrome.href = `intent://${siteUrl.replace(/^https?:\/\//, "")}#Intent;scheme=${location.protocol.slice(0, -1)};package=com.android.chrome;end`;
        }
        installModal.hidden = false;
        $("install-ok").focus();
    };
    const closeInstallSteps = () => (installModal.hidden = true);
    $("install-ok").addEventListener("click", closeInstallSteps);
    $("install-copy").addEventListener("click", async () => {
        $("install-copy").textContent = await copyText(siteUrl) ? "Link copiado" : "Não foi possível copiar";
    });
    installModal.addEventListener("click", (event) => event.target === installModal && closeInstallSteps());
    document.addEventListener("keydown", (event) => event.key === "Escape" && !installModal.hidden && closeInstallSteps());

    const install = async () => {
        if (!installPrompt) {
            showInstallSteps();
            return;
        }
        const prompt = installPrompt;
        installPrompt = null;
        prompt.prompt();
        await prompt.userChoice.catch(() => null);
        syncInstall();
    };

    window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        installPrompt = event;
        syncInstall();
    });
    window.addEventListener("appinstalled", () => {
        installPrompt = null;
        syncInstall();
    });
    installBtns.forEach((btn) => btn.addEventListener("click", install));
    window.matchMedia("(display-mode: standalone)").addEventListener?.("change", syncInstall);
    syncInstall();

    // ---------- Contador de acessos ----------
    // Usa o Abacus (abacus.jasoncameron.dev), um contador gratuito sem cadastro:
    // cada abertura do DinoGames soma 1 e devolve o total. Sem internet ou com o
    // serviço fora do ar, a linha do contador fica oculta e o resto funciona normal.
    const countVisit = async () => {
        if (location.protocol === "file:") return;
        try {
            const res = await fetch("https://abacus.jasoncameron.dev/hit/dinogames-app/visits", { cache: "no-store" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const count = Number((await res.json()).value) || 1;
            $("visit-count-label").textContent = count === 1 ? "1 acesso registrado" : `${count.toLocaleString("pt-BR")} acessos registrados`;
            $("visit-counter").hidden = false;
            $("visitas").hidden = false;
        } catch (err) {
            console.warn("[DinoGames] Contador de acessos indisponível:", err.message);
        }
    };

    // ---------- Flag Counter (visitantes por país) ----------
    // Servidor e código do contador do DinoGames, criado em flagcounter.com. Estão no endereço
    // que o site fornece: https://s05.flagcounter.com/more/AbCd/ -> "s05/AbCd".
    // Não repita o do EvangLar (s05/2GiF): os visitantes dos dois sites se misturariam.
    // Vazio, o quadro não aparece.
    const FLAG_COUNTER = "s05/SfoX";
    const flagCounter = () => {
        // Só no site publicado: abrir no computador não conta visita.
        if (!FLAG_COUNTER || location.protocol === "file:" || ["localhost", "127.0.0.1"].includes(location.hostname)) return;
        const [server, code] = FLAG_COUNTER.split("/");
        const base = `https://${server}.flagcounter.com`;
        const box = $("flag-counter");
        const img = box.querySelector("img");
        box.querySelectorAll("a").forEach((a) => (a.href = `${base}/more/${code}/`));
        // Só aparece quando a imagem chega (sem internet, continua oculto).
        img.addEventListener("load", () => {
            box.hidden = false;
            $("visitas").hidden = false;
        }, { once: true });
        img.src = `${base}/count2/${code}/bg_FFFFFF/txt_000000/border_CCCCCC/columns_2/maxflags_10/viewers_0/labels_1/pageviews_1/flags_0/percent_0/`;
    };

    // ---------- Inicialização ----------

    if (location.protocol === "file:") {
        $("server-warning").hidden = false;
    }

    renderMenu();
    renderIcons();
    applyTheme(root.getAttribute("data-theme") || "dark");
    setGlow(storage.get(GLOW_KEY) === "1");
    setCollapsed(storage.get(COLLAPSED_KEY) === "1");
    window.addEventListener("hashchange", route);
    window.addEventListener("popstate", route);
    route();
    countVisit();
    flagCounter();
})();
