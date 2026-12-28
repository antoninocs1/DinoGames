// Confere se os arquivos do app combinam entre si: jogos, ids, links, lista offline e versão.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");

const RAIZ = path.join(__dirname, "..");
const ler = (arquivo) => fs.readFileSync(path.join(RAIZ, arquivo), "utf8").replace(/\r/g, "");
const existe = (arquivo) => fs.existsSync(path.join(RAIZ, arquivo));
const todos = (re, texto) => [...texto.matchAll(re)].map((m) => m[1]);
const ids = (html) => todos(/\sid="([^"]+)"/g, html);
const repetidos = (lista) => lista.filter((x, i) => lista.indexOf(x) !== i);

const index = ler("index.html");
const secoes = [...index.matchAll(/<section[^>]*\sid="page-([\w-]+)"[^>]*\sdata-arquivo="([^"]+)"/g)].map(([, id, arquivo]) => ({ id, arquivo }));

const janela = {};
vm.runInNewContext(ler("hub/games.js"), { window: janela });
const jogos = [...janela.DINO_GAMES]; // copiado: o assert estrito recusa arrays de outro contexto
const paginas = ["index.html", ...jogos.map((j) => j.path)];

const contextoSw = { self: { addEventListener() {} } };
contextoSw.importScripts = (arquivo) => vm.runInNewContext(ler(arquivo), contextoSw);
const listaOffline = vm.runInNewContext(`${ler("sw.js")}\n;APP_FILES;`, contextoSw);

/** Arquivos do app que uma página ou um estilo cita, com o caminho a partir da raiz. */
const citados = (arquivo) => {
    const texto = ler(arquivo);
    const refs = arquivo.endsWith(".css")
        ? todos(/url\(["']?([^"')]+)["']?\)/g, texto)
        : todos(/<(?:script|link|img|audio|source)\b[^>]*?\s(?:src|href)="([^"]+)"/g, texto);
    // Os textos dos tutoriais entram no index.html: os caminhos deles partem da raiz.
    const pasta = arquivo.startsWith("tutoriais/") ? "." : path.posix.dirname(arquivo);
    return refs.filter((r) => !/^(?:%23|[a-z]+:|#|\/\/)/i.test(r)).map((r) => path.posix.join(pasta, r.replace(/[?#].*/, "")));
};

/** Módulos importados (import … from "./x.js"), seguindo os importados por eles. */
const importados = (arquivo, vistos = new Set()) => {
    todos(/^\s*(?:import|export)\b[^;"']*["'](\.[^"']+)["']/gm, ler(arquivo)).forEach((r) => {
        const alvo = path.posix.join(path.posix.dirname(arquivo), r);
        if (vistos.has(alvo)) return;
        vistos.add(alvo);
        if (existe(alvo)) importados(alvo, vistos);
    });
    return [...vistos];
};

test("cada tutorial tem um arquivo e uma seção", () => {
    assert.deepEqual(secoes.map((s) => s.arquivo).sort(), fs.readdirSync(path.join(RAIZ, "tutoriais")).map((f) => `tutoriais/${f}`).sort());
    // Sem esta linha a página não abre quando o app é usado como arquivo.
    secoes.forEach((s) => assert.match(ler(s.arquivo), /parent\.postMessage\(/, s.arquivo));
});

test("cada jogo do menu existe e está em um grupo só", () => {
    assert.deepEqual(jogos.filter((j) => !existe(j.path)).map((j) => j.path), []);
    assert.deepEqual(repetidos(jogos.map((j) => j.id)), []);
    assert.deepEqual([...janela.DINO_GROUPS].flatMap((g) => [...g.games]).sort(), [...jogos].map((j) => j.id).sort());
});

test("ids não se repetem", () => {
    assert.deepEqual(repetidos([index, ...secoes.map((s) => ler(s.arquivo))].flatMap(ids)), []);
    paginas.forEach((p) => assert.deepEqual(repetidos(ids(ler(p))), [], p));
});

test("links do índice dos tutoriais levam a um capítulo", () => {
    secoes.forEach((s) => {
        const html = ler(s.arquivo), capitulos = new Set(ids(html));
        assert.deepEqual(todos(/\sdata-ir="([^"]+)"/g, html).filter((alvo) => !capitulos.has(alvo)), [], s.arquivo);
    });
});

test("o modo offline guarda tudo o que o app usa", () => {
    const lista = new Set(listaOffline);
    const htmls = [...paginas, ...secoes.map((s) => s.arquivo)];
    const diretos = htmls.flatMap(citados);
    const estilos = diretos.filter((f) => f.endsWith(".css") && existe(f)).flatMap(citados);
    const modulos = diretos.filter((f) => f.endsWith(".js") && existe(f)).flatMap((f) => importados(f));
    const usados = [...new Set([...htmls, ...diretos, ...estilos, ...modulos])];
    assert.ok(modulos.length > 0, "nenhum módulo encontrado");
    assert.deepEqual(usados.filter((f) => !lista.has(f)), []);
    assert.deepEqual([...lista].filter((f) => !existe(f)), []);
    assert.deepEqual(repetidos([...listaOffline]), []);
});

test("a versão é a mesma em todos os arquivos", () => {
    const versao = /const APP_VERSION = "([\d.]+)"/.exec(ler("hub/hub.js"))[1];
    assert.equal(/const CACHE_VERSION = "dinogames-v([\d.]+)"/.exec(ler("sw.js"))[1], versao);
    paginas.forEach((p) => {
        const html = ler(p);
        assert.deepEqual([...new Set(todos(/\?v=([\w.]+)"/g, html))].filter((v) => v !== versao), [], p);
        // .js ou .css sem ?v=: o navegador poderia usar um arquivo antigo.
        assert.deepEqual(todos(/<(?:script|link)\b[^>]*?\s(?:src|href)="((?![a-z]+:)[^"?]+\.(?:js|css))"/g, html), [], p);
    });
});

test("os scripts não têm erro de sintaxe", () => {
    const pastas = ["hub", "assets", "scripts", ...jogos.map((j) => path.posix.dirname(j.path))];
    const scripts = ["server.js", "sw.js", ...pastas.flatMap((p) => fs.readdirSync(path.join(RAIZ, p)).filter((f) => f.endsWith(".js")).map((f) => `${p}/${f}`))];
    scripts.filter((f) => !/^\s*(?:import|export)\s/m.test(ler(f)))
        .forEach((f) => assert.doesNotThrow(() => new vm.Script(ler(f).replace(/^#!.*/, ""), { filename: f }), f));
});

test("os acordes de violão conferem", () => {
    execFileSync(process.execPath, [path.join(RAIZ, "scripts", "check-acordes.js")], { stdio: "pipe" });
});
