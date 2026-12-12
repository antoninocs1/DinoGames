# Converte uma peça do Mutopia (LilyPond) para o código de notas do Siga o Dino.
#   python scripts/ly2notas_pecas.py arquivo.ly saida.txt gymnopedie|chopin|luar
# Cada peça diz quais variáveis do .ly vão para MD, MD2, ME e ME2, o compasso e a armadura
# (PIECES abaixo). Depois é só pôr o cabeçalho (Música, Tom, Compasso, Andamento…) e conferir
# com o MIDI do próprio Mutopia. Usado na Gymnopédie nº 1, no Prelúdio op. 28 nº 4 e na Sonata ao Luar.
import re, sys
from fractions import Fraction as F
sys.path.insert(0, __import__("os").path.dirname(__file__))
from ly2notas import tokenize, Parser, timeline, split_at_bars, measure_items, fig_text

LY = sys.argv[1]
OUT = sys.argv[2]

def block(src, name):
    m = re.search(r"^\s*" + name + r"\s*=", src, re.M)
    i = m.end()
    j = src.index("{", i)
    depth = 0
    k = j
    while True:
        c = src[k]
        if c == "{": depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0: break
        elif c == '"': k = src.index('"', k + 1)
        elif c == "%":
            k = src.index("\n", k)
        k += 1
    return src[i:k + 1]

def voice(src, name, lang):
    toks = tokenize(block(src, name), lang)
    p = Parser(toks, lang)
    items = []
    while p.peek() is not None:
        items.extend(p.parse_item())
    main, aux, partial, end = timeline(items)
    norm = lambda evs: [dict(e, w=e["w"] * e["ratio"], ratio=F(1)) if e["ratio"].denominator == 1 else e for e in evs]
    return norm(main), norm(aux), partial, end

PIECES = {
    "gymnopedie": dict(
        file="gymnopedie_1.ly", lang="dutch", L=F(3, 4),
        voices=[("MD", "top", "main"), ("ME", "middle", "main"), ("ME2", "bottom", "main"), ("ME3", "bottom", "aux")],
        key={"F": 1, "C": 1},
    ),
    "chopin": dict(
        file="Chop-28-4.ly", lang="english", L=F(1),
        voices=[("MD", "playRH", "main"), ("ME", "playLH", "main"), ("ME2", "playRH", "aux")],
        key={"F": 1},
    ),
    "luar": dict(
        file="moon/moonlight1-a4.ly", lang="dutch", L=F(1),
        voices=[("MD", "topmain", "main"), ("MD2", "topsecondary", "main"), ("ME", "bottom", "main"), ("ME2", "bottom", "aux")],
        key={"F": 1, "C": 1, "G": 1, "D": 1},
    ),
}

cfg = PIECES[sys.argv[3]]
src = open(LY, encoding="utf8").read()
L = cfg["L"]
streams = {}
partial = None
ends = {}
cache = {}
for label, name, which in cfg["voices"]:
    if name not in cache: cache[name] = voice(src, name, cfg["lang"])
    main, aux, part, end = cache[name]
    if part: partial = part
    streams[label] = main if which == "main" else aux
    ends[label] = end
pad = (L - partial) if partial else F(0)
total = max(ends.values()) + pad
nbars = int(-(-total // L))
print("compassos:", nbars, "fim por voz:", {k: float(v + pad) for k, v in ends.items()}, file=sys.stderr)
for k in streams:
    streams[k] = split_at_bars(streams[k], pad, L)
    if pad: pass
# ME3 (voz extra) entra nos acordes da ME no mesmo instante
if "ME3" in streams:
    for e in streams.pop("ME3"):
        if e["kind"] != "note": continue
        tgt = [x for x in streams["ME"] if x["t"] == e["t"] and x["kind"] == "note"]
        assert tgt and tgt[0]["d"] == e["d"], e
        tgt[0]["pitches"] = tgt[0]["pitches"] + e["pitches"]
    cfg["voices"] = [v for v in cfg["voices"] if v[0] != "ME3"]
order = [lab for lab, _, _ in cfg["voices"]]
lines = []
for m in range(nbars):
    lines.append(f"Compasso {m + 1}:")
    for lab in order:
        txt = measure_items(streams[lab], m, L, cfg["key"])
        lines.append(f"{lab + ':':<5}{txt}")
    lines.append("")
open(OUT, "w", encoding="utf8").write("\n".join(lines))
# faixa de alturas por voz (para conferir as oitavas)
for lab in order:
    st = [s for e in streams[lab] if e["kind"] == "note" for s, a in e["pitches"]]
    if st:
        f = lambda s: f"{s // 7}{'CDEFGAB'[s % 7]}"
        print(lab, "de", f(min(st)), "a", f(max(st)), "notas:", len(st), file=sys.stderr)
