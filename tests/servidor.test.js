// Confere o que o servidor local (server.js) entrega e o que ele bloqueia.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const server = require("../server.js");

const RAIZ = path.join(__dirname, "..");

test("servidor local", async (t) => {
    await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
    t.after(() => server.close());
    // http.request envia o caminho como está (o fetch resolveria o "..").
    const status = (caminho) => new Promise((ok, erro) => http.get({ port: server.address().port, host: "127.0.0.1", path: caminho, agent: false },
        (res) => { res.resume(); ok(res.statusCode); }).on("error", erro));

    for (const p of ["/", "/hub/hub.js?v=1", "/tutoriais/musica.html", "/Tetris/"]) await t.test(`entrega ${p}`, async () => assert.equal(await status(p), 200));
    await t.test("404", async () => assert.equal(await status("/nao-existe"), 404));
    await t.test("endereço malformado", async () => assert.equal(await status("/%E0%A4%A"), 400));
    const vizinha = `/..%2f${path.basename(RAIZ)}-copia%2fsegredo.txt`;
    for (const p of ["/.git/config", "/.github/", "/.gitignore", vizinha, "/..%2f"]) {
        await t.test(`bloqueia ${p}`, async () => assert.equal(await status(p), 403));
    }
});
