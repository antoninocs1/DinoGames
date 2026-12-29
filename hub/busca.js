// Busca da tela inicial: filtra os cartões dos jogos (e o Tutorial de Música) enquanto a pessoa digita.
// Procura no título, na descrição e nas palavras-chave (campo "busca" de hub/games.js ou data-busca),
// sem diferenciar acentos nem maiúsculas. Carregado depois do hub.js, que monta os cartões.
(() => {
    const $ = (id) => document.getElementById(id);
    const LIGACOES = new Set("a o e as os de da do das dos em no na com para por um uma sobre jogo jogos jogar".split(" "));
    const palavras = (texto) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    /** Todos os termos precisam aparecer, no começo de alguma palavra: "pac" acha Paciência. */
    const combina = (termos, texto) => termos.every((t) => texto.some((p) => p.startsWith(t)));

    /** Itens ({ titulo, texto }) que combinam com o que foi digitado; quem tem a palavra no título vem primeiro. */
    const achar = (digitado, itens) => {
        const termos = palavras(digitado).filter((p) => !LIGACOES.has(p));
        const nota = ({ titulo }) => {
            const t = palavras(titulo);
            return termos.every((x) => t.includes(x)) ? 0 : combina(termos, t) ? 1 : 2;
        };
        return itens.filter((i) => combina(termos, palavras(`${i.titulo} ${i.texto}`))).sort((a, b) => nota(a) - nota(b));
    };
    window.DinoBusca = { achar };

    const campo = $("busca"), aviso = $("busca-aviso");
    if (!campo) return;

    const itens = [...document.querySelectorAll("#cards .card, .home-extras .tut-btn")].map((el) => ({
        el,
        titulo: el.querySelector(".card-title, strong").textContent,
        texto: `${el.querySelector(".card-desc, strong + span").textContent} ${el.dataset.busca ?? ""}`,
    }));
    // Cada título de grupo com os cartões que vêm depois dele.
    const grupos = [];
    [...$("cards").children].forEach((el) => {
        if (el.classList.contains("cards-group")) grupos.push({ el, cartoes: [] });
        else grupos.at(-1)?.cartoes.push(el);
    });

    let achados = [];
    const filtrar = () => {
        const buscando = palavras(campo.value).length > 0;
        achados = achar(campo.value, itens);
        const visiveis = new Set(achados.map((i) => i.el));
        itens.forEach(({ el }) => { el.hidden = !visiveis.has(el); });
        grupos.forEach(({ el, cartoes }) => {
            const n = cartoes.filter((c) => !c.hidden).length;
            el.hidden = !n;
            el.querySelector("small").textContent = String(n);
        });
        $("home").classList.toggle("buscando", buscando); // esconde outros apps, instalar e visitantes (hub.css)
        const n = achados.length;
        aviso.textContent = !buscando ? ""
            : n ? `${n} ${n === 1 ? "resultado" : "resultados"}. Enter abre: ${achados[0].titulo}.`
                : "Nada encontrado. Tente outra palavra, como “cartas”, “corrida” ou “online”.";
    };

    campo.addEventListener("input", filtrar);
    campo.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") { campo.value = ""; filtrar(); }
        if (ev.key !== "Enter" || !campo.value.trim()) return;
        ev.preventDefault();
        achados[0]?.el.click();
    });
})();
