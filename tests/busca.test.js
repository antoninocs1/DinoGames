// Busca da tela inicial (hub/busca.js): acha os jogos por título, descrição e palavras-chave.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ler = (arquivo) => fs.readFileSync(path.join(__dirname, "..", arquivo), "utf8");
const window = {};
const ctx = vm.createContext({ window, document: { getElementById: () => null } }); // sem tela: só a procura
["hub/games.js", "hub/busca.js"].forEach((f) => vm.runInContext(ler(f), ctx, { filename: f }));

const itens = window.DINO_GAMES.map((g) => ({ id: g.id, titulo: g.title, texto: `${g.description} ${g.busca}` }));
const buscar = (texto) => [...window.DinoBusca.achar(texto, itens)].map((i) => i.id);

test("busca: ignora acentos e maiúsculas, aceita começo de palavra e exige todos os termos", () => {
    assert.equal(buscar("DOMINO")[0], "domino");
    assert.equal(buscar("pacienc")[0], "paciencia");
    assert.deepEqual(buscar("jogo de xadrez"), buscar("xadrez"));
    assert.deepEqual(buscar("tabuleiro mate"), ["xadrez"]);
    assert.deepEqual(buscar("xyzxyz"), []);
    assert.equal(buscar("").length, itens.length);
});

test("busca: quem tem a palavra no título vem primeiro", () => {
    for (const [texto, id] of [["memória", "memoria"], ["labirinto", "labirinto"], ["corrida", "corrida-dados"], ["piano", "siga-o-dino"], ["canhão", "canhao"]]) {
        assert.equal(buscar(texto)[0], id, texto);
    }
});

test("busca: acha pelos outros nomes dos jogos", () => {
    for (const [texto, id] of [["snake", "cobrinha"], ["pacman", "dino-come-come"], ["pac-man", "dino-come-come"], ["solitaire", "paciencia"], ["termo", "palavra"], ["minesweeper", "campo-minado"], ["chess", "xadrez"], ["genius", "siga-o-dino"], ["bolha", "estoura-baloes"], ["bexiga", "estoura-baloes"], ["tangram", "desafio-triangulos"], ["puzzle", "desafio-triangulos"]]) {
        assert.ok(buscar(texto).includes(id), texto);
    }
});

test("busca: todo jogo tem palavras-chave", () => {
    assert.deepEqual([...window.DINO_GAMES].filter((g) => !g.busca).map((g) => g.id), []);
});
