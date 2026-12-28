// Placar pessoal (assets/ranking.js): o que fica guardado no fim de cada partida.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const CODIGO = fs.readFileSync(path.join(__dirname, "..", "assets", "ranking.js"), "utf8");

/** Abre o placar com o que já estava guardado no aparelho (sem tela: o cartão não abre). */
const abrir = (guardado) => {
    const dados = new Map(guardado ? [["dinogames-ranking", JSON.stringify(guardado)]] : []);
    const localStorage = { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v) };
    const window = { addEventListener() {}, dispatchEvent() {} };
    vm.runInNewContext(CODIGO, { window, document: {}, localStorage, performance, CustomEvent: class {} });
    const R = window.DinoRanking;
    const linha = (jogo, lista, nome) => JSON.parse(JSON.stringify(R.read().games[jogo]?.[lista]?.rows.find((r) => r.name === nome) ?? null));
    return { R, linha };
};
const valores = (linha) => linha.top.map((t) => t.value);

test("guarda as 5 melhores partidas da pessoa", () => {
    const { R, linha } = abrir();
    R.setName("Ana");
    [100, 300, 50, 200, 0, 400, 150].forEach((v) => R.score("tetris", "Normal", v));
    assert.deepEqual(valores(linha("tetris", "Normal", "Ana")), [400, 300, 200, 150, 100]);
    [40, 30.5, 60].forEach((v) => R.score("dino-rally", "Melhor volta", v, { lower: true, unit: "tempo" }));
    assert.equal(linha("dino-rally", "Melhor volta", "Ana").value, 30.5);
});

test("o que foi jogado sem nome passa para o primeiro nome escrito", () => {
    const { R, linha } = abrir();
    R.score("tetris", "Normal", 100);
    assert.equal(R.name(), "");
    R.giveLastTo("  Ana ");
    assert.equal(R.name(), "Ana");
    assert.deepEqual(valores(linha("tetris", "Normal", "Ana")), [100]);
    assert.equal(linha("tetris", "Normal", "Visitante"), null);
});

test("trocar de pessoa leva só a última partida", () => {
    const { R, linha } = abrir();
    R.setName("Ana");
    R.score("tetris", "Normal", 100);
    R.score("tetris", "Normal", 500);
    R.giveLastTo("Beto");
    assert.deepEqual(valores(linha("tetris", "Normal", "Ana")), [100]);
    assert.deepEqual(valores(linha("tetris", "Normal", "Beto")), [500]);
    assert.equal(R.name(), "Beto");
});

test("aproveita os resultados guardados pelo ranking antigo", () => {
    const { R, linha } = abrir({
        players: ["Ana"], current: "Ana",
        games: {
            tetris: { Normal: { kind: "score", lower: false, unit: "pontos", rows: [{ name: "Ana", value: 900, at: 1 }] } },
            damas: { "Nível Médio": { kind: "result", rows: [{ name: "Ana", v: 2, e: 0, d: 1 }] } },
        },
    });
    R.score("tetris", "Normal", 700);
    assert.deepEqual(valores(linha("tetris", "Normal", "Ana")), [900, 700]);
    ["v", "v", "d"].forEach((r) => R.result("damas", "Nível Médio", r));
    assert.deepEqual(linha("damas", "Nível Médio", "Ana"), { name: "Ana", v: 4, e: 0, d: 2, streak: 0, best: 2 });
});

test("escreve pontos e tempos", () => {
    const { R } = abrir();
    assert.equal(R.format({ unit: "pontos" }, 1), "1 ponto");
    assert.equal(R.format({ unit: "tempo" }, 75), "1:15");
    assert.equal(R.format({ unit: "tempo" }, 59.96), "1:00,0");
});
