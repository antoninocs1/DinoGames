"""Conversor de um subconjunto do LilyPond (Mutopia) para o código de notas do Siga o Dino.

Uso como biblioteca: parse_music(texto, lang) -> eventos com tempo absoluto; render(...) -> texto.
"""
import re
from fractions import Fraction as F

LETTERS = "cdefgab"
LETTER_OUT = "CDEFGAB"

# ---------------------------------------------------------------- tokenização
class Tok:
    def __init__(self, kind, val, extra=None):
        self.kind, self.val, self.extra = kind, val, extra
    def __repr__(self):
        return f"{self.kind}:{self.val}"

def skip_scheme(s, i):
    """s[i] == '#': pula o dado Scheme (#'(...), #(...), ##t, #2, #"x", #'sym)."""
    i += 1
    while i < len(s) and s[i] in "#'`":
        i += 1
    if i < len(s) and s[i] == "(":
        depth = 0
        while i < len(s):
            if s[i] == "(": depth += 1
            elif s[i] == ")":
                depth -= 1
                if depth == 0: return i + 1
            elif s[i] == '"':
                i = s.index('"', i + 1)
            i += 1
        return i
    if i < len(s) and s[i] == '"':
        return s.index('"', i + 1) + 1
    while i < len(s) and not s[i].isspace() and s[i] not in "{}<>|":
        i += 1
    return i

def skip_braces(s, i):
    depth = 0
    while i < len(s):
        c = s[i]
        if c == "{": depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0: return i + 1
        elif c == '"': i = s.index('"', i + 1)
        i += 1
    return i

def tokenize(s, lang):
    # comentários
    s = re.sub(r"%\{.*?%\}", " ", s, flags=re.S)
    s = re.sub(r"%[^\n]*", " ", s)
    toks = []
    i = 0
    if lang == "english":
        acc_re = r"(?:ss|ff|x|s|f)?"
    else:
        acc_re = r"(?:isis|eses|is|es|s)?"
    note_re = re.compile(r"([a-g])(" + acc_re + r")([',]*)([!?]?)(\\breve|\d+)?(\.*)(\*\d+(?:/\d+)?)?")
    rest_re = re.compile(r"([rRs])(\\breve|\d+)?(\.*)(\*\d+(?:/\d+)?)?(?![a-zA-Z])")
    while i < len(s):
        c = s[i]
        if c.isspace() or c in "|[]()": i += 1; continue
        if c == '"': i = s.index('"', i + 1) + 1; continue
        if c == "#": i = skip_scheme(s, i); continue
        if s.startswith("<<", i): toks.append(Tok("sim<", "<<")); i += 2; continue
        if s.startswith(">>", i): toks.append(Tok("sim>", ">>")); i += 2; continue
        if s.startswith("\\\\", i): toks.append(Tok("sep", "\\\\")); i += 2; continue
        if c == "{": toks.append(Tok("{", "{")); i += 1; continue
        if c == "}": toks.append(Tok("}", "}")); i += 1; continue
        if c == "~": toks.append(Tok("tie", "~")); i += 1; continue
        if c in "-_^":
            j = i + 1
            if j < len(s) and s[j] == "\\":
                m = re.match(r"\\([a-zA-Z]+|[<>!()])", s[j:])
                word = m.group(1)
                if word == "markup":
                    i = skip_markup(s, j + len(m.group(0)))
                elif word == "tweak":
                    i = j + len(m.group(0))
                else:
                    i = j + len(m.group(0))
                continue
            if j < len(s) and s[j] == '"': i = s.index('"', j + 1) + 1; continue
            m = re.match(r"\d+", s[j:])
            if m: i = j + len(m.group(0)); continue
            if j < len(s) and s[j] in ".>^+_!-|": i = j + 1; continue
            i = j; continue
        if c == "<":
            toks.append(Tok("chord<", "<")); i += 1; continue
        if c == ">":
            m = re.match(r">(\\breve|\d+)?(\.*)(\*\d+(?:/\d+)?)?", s[i:])
            toks.append(Tok("chord>", m.group(0), (m.group(1), m.group(2), m.group(3))))
            i += len(m.group(0)); continue
        if c == "\\":
            m = re.match(r"\\([a-zA-Z]+|[<>!()\[\]])", s[i:])
            word = m.group(1)
            i += len(m.group(0))
            if word == "markup":
                i = skip_markup(s, i); continue
            if word in ("override", "set"):
                eq = s.index("=", i)
                i = eq + 1
                while s[i].isspace(): i += 1
                if s[i] == "#": i = skip_scheme(s, i)
                elif s.startswith("\\markup", i): i = skip_markup(s, i + 7)
                continue
            if word == "revert":
                m2 = re.match(r"\s*[A-Za-z.\-]+", s[i:]); i += len(m2.group(0)); continue
            if word == "clef":
                m2 = re.match(r'\s*("[^"]*"|[A-Za-z_]+)', s[i:]); i += len(m2.group(0)); continue
            if word == "key":
                m2 = re.match(r"\s*([a-g][a-z]*)\s*\\(major|minor)", s[i:]); i += len(m2.group(0)); continue
            if word == "time":
                m2 = re.match(r"\s*\d+/\d+", s[i:]); i += len(m2.group(0)); continue
            if word == "partial":
                m2 = re.match(r"\s*(\d+)(\.*)", s[i:]); i += len(m2.group(0))
                toks.append(Tok("partial", dur_of(m2.group(1), m2.group(2), None))); continue
            if word == "change":
                m2 = re.match(r'\s*Staff\s*=\s*("[^"]*"|[A-Za-z]+)', s[i:]); i += len(m2.group(0))
                toks.append(Tok("staff", m2.group(1).strip('"'))); continue
            if word == "context":
                m2 = re.match(r'\s*[A-Za-z]+\s*(=\s*("[^"]*"|[A-Za-z]+))?', s[i:]); i += len(m2.group(0))
                toks.append(Tok("context", "voice")); continue
            if word == "new":
                m2 = re.match(r'\s*[A-Za-z]+', s[i:]); i += len(m2.group(0)); continue
            if word == "relative":
                m2 = re.match(r"\s*([a-g](?:" + acc_re[3:-2] + r")?[',]*)?", s[i:])
                i += len(m2.group(0))
                toks.append(Tok("relative", (m2.group(1) or "c").strip())); continue
            if word in ("times", "tuplet"):
                m2 = re.match(r"\s*(\d+)/(\d+)", s[i:]); i += len(m2.group(0))
                a, b = int(m2.group(1)), int(m2.group(2))
                ratio = F(a, b) if word == "times" else F(b, a)
                toks.append(Tok("tuplet", ratio)); continue
            if word == "repeat":
                m2 = re.match(r"\s*(volta|unfold|percent)\s*(\d+)", s[i:]); i += len(m2.group(0))
                toks.append(Tok("repeat", (m2.group(1), int(m2.group(2))))); continue
            if word == "alternative": toks.append(Tok("alternative", None)); continue
            if word == "rest": toks.append(Tok("pitchedrest", None)); continue
            if word == "acciaccatura" or word == "appoggiatura" or word == "grace":
                toks.append(Tok("grace", None)); continue
            if word == "bar":
                m2 = re.match(r'\s*"[^"]*"', s[i:]); i += len(m2.group(0)); continue
            if word == "barNumberCheck": continue
            # resto: comandos sem argumento (dinâmicas, \stemUp, \fermata, \turn…)
            continue
        m = rest_re.match(s, i)
        if m and (i == 0 or not s[i - 1].isalpha()):
            toks.append(Tok("rest", m.group(1), (m.group(2), m.group(3), m.group(4))))
            i = m.end(); continue
        m = note_re.match(s, i)
        if m:
            toks.append(Tok("note", m.group(1), (m.group(2), m.group(3), m.group(5), m.group(6), m.group(7))))
            i = m.end(); continue
        if c.isdigit():
            m = re.match(r"\d+", s[i:]); i += len(m.group(0)); continue
        if c.isalpha():
            m = re.match(r"[A-Za-z]+", s[i:]); i += len(m.group(0)); continue
        i += 1
    return toks

def skip_markup(s, i):
    while i < len(s) and s[i].isspace(): i += 1
    if s[i] == "{": return skip_braces(s, i)
    # \markup \italic "x" ou \markup \column { … }
    while True:
        while s[i].isspace(): i += 1
        if s[i] == "\\":
            m = re.match(r"\\[a-zA-Z\-]+", s[i:]); i += len(m.group(0)); continue
        if s[i] == "{": return skip_braces(s, i)
        if s[i] == '"': return s.index('"', i + 1) + 1
        if s[i] == "#": i = skip_scheme(s, i); continue
        m = re.match(r"[^\s{}]+", s[i:]); return i + len(m.group(0))

def dur_of(num, dots, mult):
    if num is None: return None
    base = F(2) if num == "\\breve" else F(1, int(num))
    d = base
    for k in range(len(dots or "")):
        d += base / (2 ** (k + 1))
    if mult:
        mm = mult[1:]
        d *= F(mm) if "/" in mm else int(mm)
    return d

def written_of(num, dots):
    if num is None: return None
    return dur_of(num, dots, None)

# ---------------------------------------------------------------- análise
ACC_DUTCH = {"": 0, "is": 1, "isis": 2, "es": -1, "s": -1, "eses": -2}
ACC_ENG = {"": 0, "s": 1, "ss": 2, "x": 2, "f": -1, "ff": -2}

def pitch_abs(letter, octmarks_count):
    """Passo absoluto: c (sem marcas) = C3."""
    return 3 * 7 + LETTERS.index(letter) + 7 * octmarks_count

def rel_step(prev_step, letter, marks):
    li = LETTERS.index(letter)
    base_oct = prev_step // 7
    best = None
    for o in (base_oct - 1, base_oct, base_oct + 1):
        st = o * 7 + li
        if best is None or abs(st - prev_step) < abs(best - prev_step):
            best = st
    return best + 7 * (marks.count("'") - marks.count(","))

class Parser:
    def __init__(self, toks, lang):
        self.t = toks; self.i = 0; self.lang = lang
        self.acc = ACC_ENG if lang == "english" else ACC_DUTCH
        self.rel = None      # passo de referência (None = absoluto)
        self.lastdur = F(1, 4)
        self.lastwritten = (F(1, 4), F(1))
    def peek(self):
        return self.t[self.i] if self.i < len(self.t) else None
    def next(self):
        tk = self.t[self.i]; self.i += 1; return tk

    def parse_seq_until_close(self):
        out = []
        while True:
            tk = self.peek()
            if tk is None or tk.kind == "}":
                if tk: self.i += 1
                return out
            if tk.kind in ("sep", "sim>"):
                return out
            out.extend(self.parse_item())

    def parse_block(self):
        tk = self.next()
        assert tk.kind == "{", tk
        return self.parse_seq_until_close()

    def pitch(self, tk):
        letter = tk.val
        acc, marks = tk.extra[0], tk.extra[1]
        alter = self.acc[acc]
        if self.rel is None:
            step = pitch_abs(letter, marks.count("'") - marks.count(","))
        else:
            step = rel_step(self.rel, letter, marks)
        return (step, alter)

    def duration(self, num, dots, mult):
        if num is None:
            d = self.lastdur_written_base
        else:
            d = written_of(num, dots)
        m = F(1)
        if mult:
            mm = mult[1:]
            m = F(mm) if "/" in mm else F(int(mm))
        if num is not None:
            self.lastdur_written_base = d
            self.lastmult = m
        else:
            m = self.lastmult if mult is None else m
        return d, m

    lastdur_written_base = F(1, 4)
    lastmult = F(1)

    def parse_item(self):
        tk = self.next()
        k = tk.kind
        if k == "relative":
            saved = self.rel
            v = tk.val
            mm = re.match(r"([a-g])([a-z]*)([',]*)", v)
            self.rel = pitch_abs(mm.group(1), mm.group(3).count("'") - mm.group(3).count(","))
            body = self.parse_block()
            self.rel = saved
            return body
        if k == "{":
            return self.parse_seq_until_close()
        if k == "note" or k == "rest":
            return [self.parse_note(tk)]
        if k == "chord<":
            pitches = []
            first = None
            prev = self.rel
            while True:
                t2 = self.next()
                if t2.kind == "chord>": break
                if t2.kind == "note":
                    if self.rel is None:
                        p = self.pitch(t2)
                    else:
                        p = (rel_step(prev, t2.val, t2.extra[1]), self.acc[t2.extra[0]])
                        prev = p[0]
                    pitches.append(p)
                    if first is None: first = p
            num, dots, mult = t2.extra
            w, m = self.duration(num, dots, mult)
            if self.rel is not None: self.rel = first[0]
            ev = {"kind": "note", "pitches": pitches, "w": w, "m": m, "tie": False}
            self.after_note(ev)
            return [ev]
        if k == "tie":
            return [{"kind": "tiemark"}]
        if k == "tuplet":
            ratio = tk.val
            body = self.parse_item()
            for ev in flatten_simple(body):
                if "m" in ev: ev["m"] = ev["m"] * ratio
            return body
        if k == "repeat":
            kind, n = tk.val
            body = self.parse_item()
            alts = None
            if self.peek() and self.peek().kind == "alternative":
                self.next()
                assert self.next().kind == "{"
                alts = []
                while self.peek().kind != "}":
                    alts.append(self.parse_item())
                self.next()
            return [{"kind": "repeat", "n": n, "body": body, "alts": alts}]
        if k == "sim<":
            branches = []
            cur = []
            aux_flags = []
            is_aux = False
            while True:
                t2 = self.peek()
                if t2.kind == "sim>":
                    self.next(); break
                if t2.kind == "sep":
                    self.next(); branches.append(cur); aux_flags.append(is_aux); cur = []; is_aux = False; continue
                if t2.kind == "context":
                    self.next(); is_aux = True
                    blk = self.parse_item()  # no LilyPond a próxima voz continua daqui (modo relativo)
                    branches.append(blk); aux_flags.append(True); is_aux = False
                    continue
                cur.extend(self.parse_item())
            if cur: branches.append(cur); aux_flags.append(is_aux)
            return [{"kind": "sim", "branches": branches, "aux": aux_flags}]
        if k == "partial":
            return [{"kind": "partial", "d": tk.val}]
        if k == "grace":
            g = self.next()
            if g.kind == "{":
                # enfeites entre chaves: contam para o modo relativo, mas não tocam
                self.parse_seq_until_close()
            elif g.kind == "chord<":
                while self.next().kind != "chord>": pass
            elif g.kind == "note" and self.rel is not None:
                # nota de enfeite: conta para o modo relativo
                self.rel = rel_step(self.rel, g.val, g.extra[1])
            return []
        if k == "pitchedrest":
            return [{"kind": "pitchedrest"}]
        if k == "staff":
            return [{"kind": "staff", "v": tk.val}]
        if k in ("}", "sep", "sim>"):
            raise ValueError(f"inesperado {tk}")
        return []

    def parse_note(self, tk):
        if tk.kind == "rest":
            num, dots, mult = tk.extra
            w, m = self.duration(num, dots, mult)
            kind = {"r": "rest", "R": "rest", "s": "space"}[tk.val]
            return {"kind": kind, "w": w, "m": m}
        num, dots, mult = tk.extra[2], tk.extra[3], tk.extra[4]
        p = self.pitch(tk)
        if self.rel is not None: self.rel = p[0]
        w, m = self.duration(num, dots, mult)
        ev = {"kind": "note", "pitches": [p], "w": w, "m": m, "tie": False}
        self.after_note(ev)
        return ev

    def after_note(self, ev):
        # \rest logo depois: vira pausa
        if self.peek() and self.peek().kind == "pitchedrest":
            self.next()
            ev["kind"] = "rest"; ev.pop("pitches", None)

def flatten_simple(items):
    for it in items:
        if isinstance(it, dict):
            if it["kind"] == "repeat":
                yield from flatten_simple(it["body"])
                for a in it["alts"] or []: yield from flatten_simple(a)
            elif it["kind"] == "sim":
                for b in it["branches"]: yield from flatten_simple(b)
            else:
                yield it

# ---------------------------------------------------------------- linha do tempo
def timeline(items, unfold=True):
    """Devolve (principal, aux): listas de eventos {t, d, w, ratio, kind, pitches, tie}."""
    main, aux = [], []
    state = {"t": F(0), "partial": None, "staff": None}

    def emit(target, ev, t):
        d = ev["w"] * ev["m"]
        e = {"t": t, "d": d, "w": ev["w"], "ratio": ev["m"], "kind": ev["kind"], "pitches": ev.get("pitches"), "tie": False,
             "staff": state["staff"]}
        target.append(e)
        return d

    def walk(seq, target, t):
        for it in seq:
            k = it["kind"]
            if k == "tiemark":
                for e in reversed(target):
                    if e["kind"] == "note": e["tie"] = True; break
                continue
            if k == "partial":
                state["partial"] = it["d"]; continue
            if k == "staff":
                state["staff"] = it["v"]; continue
            if k == "repeat":
                n = it["n"]
                alts = it["alts"] or []
                for r in range(n):
                    t = walk(it["body"], target, t)
                    if alts:
                        a = alts[min(r, len(alts) - 1)] if len(alts) >= n else (alts[0] if r < n - len(alts) + 1 else alts[r - (n - len(alts))])
                        t = walk(a, target, t)
                continue
            if k == "sim":
                ends = []
                main_done = False
                for b, isaux in zip(it["branches"], it["aux"]):
                    if not isaux and not main_done:
                        ends.append(walk(b, target, t)); main_done = True
                    else:
                        ends.append(walk(b, aux, t))
                t = max(ends)
                continue
            if k in ("note", "rest", "space"):
                t += emit(target, it, t)
        return t

    end = walk(items, main, F(0))
    return main, aux, state["partial"], end

# ---------------------------------------------------------------- texto
FIGS = [F(2), F(1), F(1, 2), F(1, 4), F(1, 8), F(1, 16), F(1, 32), F(1, 64)]

def fig_text(w):
    for b in FIGS:
        for dots in range(0, 3):
            v = b * (2 - F(1, 2 ** dots))
            if v == w:
                base = "n2" if b == 2 else "n1" if b == 1 else f"n1/{b.denominator}"
                return base + "." * dots
    return None

def split_expressible(d):
    out = []
    while d > 0:
        for b in FIGS:
            for dots in (2, 1, 0):
                v = b * (2 - F(1, 2 ** dots))
                if v <= d:
                    out.append(v); d -= v; break
            else:
                continue
            break
        else:
            raise ValueError(d)
    return out

def note_name(step, alter, keyacc):
    octave = step // 7
    li = step % 7
    letter = LETTER_OUT[li]
    inkey = keyacc.get(letter, 0)
    if alter == inkey: acc = ""
    elif alter == 0: acc = "="
    else: acc = {1: "#", 2: "##", -1: "b", -2: "bb"}[alter]
    return f"{octave}{letter}{acc}"

def split_at_bars(events, start_pad, L):
    """Corta eventos que passam da barra (notas viram ligadas). Tempo já deslocado por start_pad."""
    out = []
    for e in events:
        t = e["t"] + start_pad
        d = e["d"]
        while True:
            bar_end = (t // L + 1) * L
            if t + d <= bar_end or e["ratio"] != 1:
                ne = dict(e, t=t, d=d, w=d if e["ratio"] == 1 else e["w"])
                out.append(ne); break
            first = bar_end - t
            ne = dict(e, t=t, d=first, w=first)
            if e["kind"] == "note": ne["tie"] = True
            out.append(ne)
            t, d = bar_end, d - first
    return out

def measure_items(events, m, L, keyacc):
    """Texto de uma voz no compasso m (eventos já cortados nas barras)."""
    a, b = m * L, (m + 1) * L
    evs = []
    for e in (e for e in events if a <= e["t"] < b):
        # silêncios [s…] seguidos viram um só
        if e["kind"] == "space" and e["ratio"] == 1 and evs and evs[-1]["kind"] == "space" and evs[-1]["ratio"] == 1 \
                and evs[-1]["t"] + evs[-1]["d"] == e["t"]:
            evs[-1] = dict(evs[-1], d=evs[-1]["d"] + e["d"], w=evs[-1]["w"] + e["w"])
            continue
        evs.append(e)
    parts = []
    t = a
    i = 0
    def piece(e, inside_tuplet=False):
        w = e["w"]
        if e["kind"] in ("rest", "space"):
            tag = "p" if e["kind"] == "rest" else "s"
            if inside_tuplet:
                return f"[{tag}{fig_text(w)[1:]}]"
            return "; ".join(f"[{tag}{fig_text(x)[1:]}]" for x in split_expressible(w))
        notes = [f"{note_name(st, al, keyacc)}[{fig_text(w)}]" for st, al in sorted(e["pitches"])]
        s = ", ".join(notes)
        if e["tie"]: s += "~"
        return s
    while i < len(evs):
        e = evs[i]
        if e["t"] > t:
            parts.append(piece({"kind": "space", "w": e["t"] - t}))
        if e["ratio"] != 1:
            # grupo de quiáltera: até completar um tempo de semínima (ou o grupo acabar)
            grp = [e]; acc = e["d"]; j = i + 1
            while acc % F(1, 4) != 0 and j < len(evs) and evs[j]["ratio"] == e["ratio"]:
                grp.append(evs[j]); acc += evs[j]["d"]; j += 1
            if all(g["kind"] == "space" for g in grp):
                parts.append(piece({"kind": "space", "w": acc}))
            else:
                r = e["ratio"]
                n, mm = r.denominator, r.numerator  # 2/3 -> {3 …} (3 no tempo de 2)
                head = f"{{{n}" if (n, mm) in ((3, 2), (2, 3)) else f"{{{n}:{mm}"
                inner = "; ".join(piece(g, True) for g in grp)
                parts.append(f"{head} {inner};}}")
            t = grp[-1]["t"] + grp[-1]["d"]; i = j
            continue
        parts.append(piece(e))
        t = e["t"] + e["d"]; i += 1
    if t < b:
        parts.append(piece({"kind": "space", "w": b - t}))
    txt = "; ".join(parts) + ";"
    return txt.replace(";;", ";")
