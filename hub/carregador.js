// Carregador das páginas: o texto do tutorial fica em tutoriais/*.html e só é baixado ao abrir (mesmo modelo do MathAcs).
// A seção no index.html fica vazia e aponta o arquivo em data-arquivo.
//   DinoPaginas.carregar(el)  busca o texto uma vez só; devolve uma promessa com true (pronto) ou false (falhou)
(() => {
    "use strict";
    // O mesmo ?v= deste script vai nas páginas, para o navegador não usar um arquivo antigo.
    const VERSAO = new URL(document.currentScript.src).search;
    const ESPERA_MS = 10000;
    const pedidos = new Map();

    /** Aberto como arquivo (file:) o fetch é bloqueado: a página abre num iframe escondido e manda o próprio texto. */
    const lerNoIframe = (arquivo) => new Promise((resolve, reject) => {
        const frame = document.createElement("iframe");
        const fim = (acao, valor) => {
            clearTimeout(relogio);
            window.removeEventListener("message", receber);
            frame.remove();
            acao(valor);
        };
        const receber = (ev) => ev.source === frame.contentWindow && typeof ev.data === "string" && fim(resolve, ev.data);
        const relogio = setTimeout(() => fim(reject, new Error("tempo esgotado")), ESPERA_MS);
        window.addEventListener("message", receber);
        frame.hidden = true;
        frame.src = arquivo;
        document.body.append(frame);
    });

    const ler = async (arquivo) => {
        if (location.protocol === "file:") return lerNoIframe(arquivo);
        const res = await fetch(arquivo + VERSAO);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
    };

    const buscar = async (el) => {
        el.innerHTML = '<div class="page-inner wide"><p class="lead" role="status">Carregando…</p></div>';
        try {
            const doc = new DOMParser().parseFromString(await ler(el.dataset.arquivo), "text/html");
            doc.querySelectorAll("script").forEach((s) => s.remove());
            el.innerHTML = doc.body.innerHTML;
            return true;
        } catch (err) {
            console.warn(`[DinoGames] Falha ao carregar ${el.dataset.arquivo}:`, err.message);
            pedidos.delete(el); // permite tentar de novo
            el.innerHTML = `<div class="page-inner wide"><p class="lead" role="alert">Não foi possível carregar a página. Verifique a conexão.</p>
                <button type="button" class="btn-primary" data-tentar>Tentar de novo</button></div>`;
            return false;
        }
    };

    const carregar = (el) => {
        if (!el.dataset.arquivo) return Promise.resolve(true);
        if (!pedidos.has(el)) pedidos.set(el, buscar(el));
        return pedidos.get(el);
    };

    window.DinoPaginas = { carregar };
})();
