# Converte uma peça do Mutopia (LilyPond) com muitas vozes para o código de notas do Siga o Dino.
#   python scripts/ly2notas_vozes.py arquivo.ly saida.txt traumerei|noturno
# O jogo tem só 4 vozes (MD, MD2, ME, ME2). Cada nota vai para a mão da sua pauta (\change Staff
# conta) e entra na 1ª voz daquela mão onde cabe: junta num acorde com a nota que começa e acaba
# junto, ou ocupa a voz se ela estiver livre. As pausas só aparecem na 1ª voz (MD, ME).
# Depois é só pôr o cabeçalho e conferir com o MIDI do Mutopia. Usado na Träumerei e no Noturno op. 9 nº 2.
import re, sys
from fractions import Fraction as F
sys.path.insert(0, __import__("os").path.dirname(__file__))
from ly2notas import tokenize, Parser, timeline, split_at_bars, measure_items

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

PIECES = {
    "traumerei": dict(
        lang="dutch", L=F(1), partial=F(1, 4), key={"B": -1},
        # (variável, mão quando a pauta não diz, nome da pauta de cima)
        sources=[("viola", "R"), ("violatwo", "R"), ("bassvoices", "L"), ("bassvoicestwo", "L"), ("oboes", "R")],
        upstaff="up",
        unfold=(F(1, 4), F(8)),  # repetição dos compassos 1–8, escrita por extenso
    ),
    "noturno": dict(
        lang="english", L=F(3, 2), partial=F(1, 8), key={"B": -1, "E": -1, "A": -1},
        sources=[("upper", "R"), ("lower", "L")],
        upstaff=None,
        fix=[(r"\bef 4\.", "ef4.")],  # "ef 4." no .ly: a duração separada da nota
    ),
}

def events_of(src, name, lang):
    toks = tokenize(block(src, name), lang)
    p = Parser(toks, lang)
    items = []
    while p.peek() is not None:
        items.extend(p.parse_item())
    main, aux, partial, end = timeline(items)
    return main + aux, end

def pack(notes):
    """Distribui as notas de uma mão em até 2 vozes. Devolve (voz1, voz2, conflitos)."""
    voices = [[], []]
    free = [F(0), F(0)]
    bad = []
    tied_end = {(x["t"] + x["d"], st) for x in notes if x["tie"] for st in x["pitches"]}
    cont = lambda e: any((e["t"], st) in tied_end for st in e["pitches"])
    # no mesmo instante, as continuações de ligadura escolhem a voz primeiro
    for e in sorted(notes, key=lambda e: (e["t"], not cont(e), -e["order"])):
        e = dict(e)
        placed = False
        # continuação de uma nota ligada: fica na mesma voz da nota de antes
        pref = [v for v in range(2) if any(x["tie"] and x["t"] + x["d"] == e["t"] and set(x["pitches"]) & set(e["pitches"])
                                          for x in voices[v])]
        for v in pref + [v for v in range(2) if v not in pref]:
            same = [x for x in voices[v] if x["t"] == e["t"] and x["d"] == e["d"] and x["ratio"] == e["ratio"]
                    and x["tie"] == e["tie"]]
            if same:
                for st in e["pitches"]:
                    if st not in same[0]["pitches"]: same[0]["pitches"] = same[0]["pitches"] + [st]
                placed = True; break
            if free[v] <= e["t"]:
                voices[v].append(e); free[v] = e["t"] + e["d"]; placed = True; break
        if not placed: bad.append(e)
    return voices[0], voices[1], bad

def main():
    LY, OUT, which = sys.argv[1], sys.argv[2], sys.argv[3]
    cfg = PIECES[which]
    src = open(LY, encoding="utf8").read()
    for a, b in cfg.get("fix", []): src = re.sub(a, b, src)
    L = cfg["L"]
    hands = {"R": [], "L": []}
    end = F(0)
    for order, (name, hand) in enumerate(cfg["sources"]):
        evs, e_end = events_of(src, name, cfg["lang"])
        end = max(end, e_end)
        for e in evs:
            if e["kind"] != "note": continue
            h = hand
            if e.get("staff") and cfg["upstaff"]: h = "R" if e["staff"] == cfg["upstaff"] else "L"
            e["order"] = -order  # a voz que vem antes na lista tem prioridade
            hands[h].append(e)
    if "unfold" in cfg:
        a, n = cfg["unfold"]
        for h in hands:
            out = []
            for e in hands[h]:
                if e["t"] < a: out.append(e)
                elif e["t"] < a + n: out += [e, dict(e, t=e["t"] + n)]
                else: out.append(dict(e, t=e["t"] + n))
            hands[h] = out
        end += n
    pad = L - cfg["partial"] if cfg["partial"] else F(0)
    total = end + pad
    nbars = int(-(-total // L))
    streams = {}
    packed = {h: pack(hands[h]) for h in hands}
    # nota que não coube nas 2 vozes de uma mão: vai para a 2ª voz da outra mão, se lá estiver livre
    for h, o in (("R", "L"), ("L", "R")):
        for e in packed[h][2]:
            v2 = packed[o][1]
            if all(x["t"] + x["d"] <= e["t"] or x["t"] >= e["t"] + e["d"] for x in v2):
                v2.append(e); v2.sort(key=lambda x: x["t"])
                print("passou para a outra mão:", h, "->", o, "compasso", int((e["t"] + pad) // L) + 1, e["pitches"], file=sys.stderr)
            else:
                print("CONFLITO", h, "t=", e["t"] + pad, "compasso", int((e["t"] + pad) // L) + 1, e["pitches"], e["d"], file=sys.stderr)
    for h, (l1, l2) in (("R", ("MD", "MD2")), ("L", ("ME", "ME2"))):
        v1, v2, bad = packed[h]
        # buracos da 1ª voz viram pausas; ela vai de ponta a ponta
        streams[l1] = split_at_bars(fill_rests(v1, total - pad, cfg["partial"]), pad, L)
        if v2: streams[l2] = split_at_bars(v2, pad, L)
    order = [x for x in ("MD", "MD2", "ME", "ME2") if x in streams]
    lines = []
    for m in range(nbars):
        lines.append(f"Compasso {m + 1}:")
        for lab in order:
            txt = measure_items(streams[lab], m, L, cfg["key"])
            lines.append(f"{lab + ':':<5}{txt}")
        lines.append("")
    open(OUT, "w", encoding="utf8").write("\n".join(lines))
    print("compassos:", nbars, file=sys.stderr)
    for lab in order:
        st = [s for e in streams[lab] if e["kind"] == "note" for s, a in e["pitches"]]
        f = lambda s: f"{s // 7}{'CDEFGAB'[s % 7]}"
        print(lab, "de", f(min(st)), "a", f(max(st)), "notas:", len(st), file=sys.stderr)

def fill_rests(evs, end, partial):
    """Põe pausas nos buracos da voz (o começo antes da anacruse fica em silêncio)."""
    out, t = [], F(0)
    for e in sorted(evs, key=lambda e: e["t"]):
        if e["t"] > t: out.append({"t": t, "d": e["t"] - t, "w": e["t"] - t, "ratio": F(1), "kind": "rest", "pitches": None, "tie": False})
        out.append(e); t = max(t, e["t"] + e["d"])
    if end > t: out.append({"t": t, "d": end - t, "w": end - t, "ratio": F(1), "kind": "rest", "pitches": None, "tie": False})
    return out

if __name__ == "__main__":
    main()
