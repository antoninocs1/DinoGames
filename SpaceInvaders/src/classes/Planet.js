// Horizonte de um planeta na parte de baixo da tela, com o sol nascendo atrás
// (o desenho é feito uma vez numa tela de apoio e só é copiado a cada quadro).

export const PLANETS = {
    terra: {
        name: "Terra",
        ocean: ["#1d4f86", "#0c2748", "#040a16"],
        land: ["#6b5a3a", "#4f6b34", "#8a7350", "#3e5a2c"],
        landCover: 0.42,
        clouds: 0.5,
        atmosphere: "120, 190, 255",
        sun: "255, 150, 50",
    },
    marte: {
        name: "Marte",
        ocean: ["#b4532a", "#6e2a12", "#1e0a04"],
        land: ["#8c3a1a", "#c46a3a", "#5e2410", "#d08050"],
        landCover: 0.55,
        clouds: 0.08,
        atmosphere: "255, 160, 110",
        sun: "255, 180, 120",
    },
    lua: {
        name: "Lua",
        ocean: ["#9a9a9a", "#555559", "#141416"],
        land: ["#6f6f72", "#b4b4b4", "#58585c", "#8a8a8d"],
        landCover: 0.35,
        clouds: 0,
        craters: true,
        atmosphere: "220, 220, 235",
        sun: "255, 235, 200",
    },
    netuno: {
        name: "Netuno",
        ocean: ["#3d6fe0", "#1b3a8f", "#060f2c"],
        land: [],
        landCover: 0,
        clouds: 0.25,
        bands: ["#5a8af0", "#2c56c4", "#7aa4ff"],
        atmosphere: "120, 170, 255",
        sun: "200, 220, 255",
    },
};

export const PLANET_KEY = "space-invaders-fundo";

// Números "aleatórios" repetíveis: o planeta fica igual ao redimensionar.
const seeded = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

class Planet {
    constructor() {
        this.kind = "terra";
        this.canvas = document.createElement("canvas");
        this.width = 0;
        this.height = 0;
        this.time = 0;
    }

    setKind(kind) {
        this.kind = PLANETS[kind] ? kind : "nenhum";
        this.render(this.width, this.height);
    }

    resize(width, height) {
        this.render(width, height);
    }

    render(width, height) {
        this.width = width;
        this.height = height;
        const p = PLANETS[this.kind];
        if (!p || !width || !height) return;
        const c = this.canvas;
        c.width = width;
        c.height = height;
        const ctx = c.getContext("2d");
        ctx.clearRect(0, 0, width, height);

        // Círculo enorme cujo topo aparece como um arco perto do pé da tela.
        const R = Math.max(width * 0.95, height * 1.1);
        const top = height * 0.78;
        const cx = width / 2;
        const cy = top + R;
        this.geom = { cx, cy, R, top };
        const rand = seeded(this.kind.length * 9973 + 17);

        // Sol nascendo atrás do horizonte.
        const sun = ctx.createRadialGradient(cx, top, 0, cx, top, height * 0.55);
        sun.addColorStop(0, `rgba(${p.sun}, 0.55)`);
        sun.addColorStop(0.25, `rgba(${p.sun}, 0.18)`);
        sun.addColorStop(1, `rgba(${p.sun}, 0)`);
        ctx.fillStyle = sun;
        ctx.fillRect(0, 0, width, height);

        // Corpo do planeta.
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.clip();
        const body = ctx.createLinearGradient(0, top, 0, height);
        body.addColorStop(0, p.ocean[0]);
        body.addColorStop(0.35, p.ocean[1]);
        body.addColorStop(1, p.ocean[2]);
        ctx.fillStyle = body;
        ctx.fillRect(0, top, width, height - top);

        // Faixas (planeta gasoso).
        if (p.bands) {
            for (let i = 0; i < 14; i++) {
                const y = top + (i / 14) * (height - top) * 1.2;
                ctx.strokeStyle = p.bands[i % p.bands.length];
                ctx.globalAlpha = 0.18 + rand() * 0.15;
                ctx.lineWidth = 4 + rand() * 14;
                ctx.beginPath();
                ctx.arc(cx, cy, R - (y - top), Math.PI * 1.05, Math.PI * 1.95);
                ctx.stroke();
            }
            ctx.globalAlpha = 1;
        }

        // Continentes / manchas: muitos borrões achatados (vistos de lado).
        const blob = (x, y, r, color, alpha) => {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.ellipse(x, y, r, r * (0.25 + 0.5 * ((y - top) / (height - top))), 0, 0, Math.PI * 2);
            ctx.fill();
        };
        if (p.landCover) {
            const groups = Math.round(16 * p.landCover) + 4;
            for (let g = 0; g < groups; g++) {
                const gx = rand() * width;
                const gy = top + Math.pow(rand(), 0.8) * (height - top);
                const size = width * (0.04 + rand() * 0.07);
                // Cada continente: muitos pontinhos em volta de um "caminho" torto.
                let x = gx, y = gy;
                for (let k = 0; k < 140; k++) {
                    x += (rand() - 0.5) * size * 0.18;
                    y += (rand() - 0.5) * size * 0.05;
                    if (Math.abs(x - gx) > size * 1.6) x = gx;
                    const color = p.land[(rand() * p.land.length) | 0];
                    blob(x + (rand() - 0.5) * size * 0.4, y, size * (0.03 + rand() * 0.1), color, 0.3 + rand() * 0.35);
                }
            }
        }
        // Crateras (Lua).
        if (p.craters) {
            for (let i = 0; i < 70; i++) {
                const x = rand() * width;
                const y = top + rand() * (height - top);
                const r = 2 + rand() * width * 0.018;
                const sy = 0.3 + 0.5 * ((y - top) / (height - top));
                ctx.globalAlpha = 0.5;
                ctx.fillStyle = "#3a3a3e";
                ctx.beginPath();
                ctx.ellipse(x, y, r, r * sy, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.globalAlpha = 0.35;
                ctx.strokeStyle = "#d8d8dc";
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.ellipse(x, y - 1, r, r * sy, 0, Math.PI * 1.05, Math.PI * 1.95);
                ctx.stroke();
            }
        }
        // Nuvens.
        if (p.clouds) {
            const n = Math.round(90 * p.clouds);
            for (let i = 0; i < n; i++) {
                const x = rand() * width;
                const y = top + rand() * (height - top);
                for (let k = 0; k < 6; k++) blob(x + (rand() - 0.5) * width * 0.05, y + (rand() - 0.5) * 6, width * (0.004 + rand() * 0.012), "#ffffff", 0.05 + rand() * 0.1 * p.clouds);
            }
        }
        ctx.globalAlpha = 1;

        // Lado da noite: escurece para baixo e para as pontas.
        const night = ctx.createLinearGradient(0, top, 0, height);
        night.addColorStop(0, "rgba(0, 0, 0, 0)");
        night.addColorStop(0.5, "rgba(0, 0, 0, 0.35)");
        night.addColorStop(1, "rgba(0, 0, 0, 0.75)");
        ctx.fillStyle = night;
        ctx.fillRect(0, top, width, height - top);
        const sides = ctx.createRadialGradient(cx, top, width * 0.05, cx, top, width * 0.75);
        sides.addColorStop(0, `rgba(${p.sun}, 0.28)`);
        sides.addColorStop(0.35, "rgba(0, 0, 0, 0)");
        sides.addColorStop(1, "rgba(0, 0, 0, 0.6)");
        ctx.fillStyle = sides;
        ctx.fillRect(0, top, width, height - top);
        ctx.restore();

        // Atmosfera: borda brilhante, mais forte perto do sol.
        for (const [w, a] of [[14, 0.08], [7, 0.18], [3, 0.45], [1.2, 0.9]]) {
            ctx.strokeStyle = `rgba(${p.atmosphere}, ${a})`;
            ctx.lineWidth = w;
            ctx.beginPath();
            ctx.arc(cx, cy, R + w / 3, Math.PI, Math.PI * 2);
            ctx.stroke();
        }
        // Brilho do sol espalhado ao longo do horizonte (gradiente achatado).
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.translate(cx, top);
        ctx.scale(1, 0.16);
        const flare = ctx.createRadialGradient(0, 0, 0, 0, 0, width * 0.5);
        flare.addColorStop(0, `rgba(${p.sun}, 0.9)`);
        flare.addColorStop(0.1, `rgba(${p.sun}, 0.35)`);
        flare.addColorStop(0.5, `rgba(${p.sun}, 0.08)`);
        flare.addColorStop(1, `rgba(${p.sun}, 0)`);
        ctx.fillStyle = flare;
        ctx.fillRect(-width, -width, width * 2, width * 2);
        ctx.restore();
        // Núcleo do sol.
        const core = ctx.createRadialGradient(cx, top - 2, 0, cx, top - 2, Math.min(width, height) * 0.06);
        core.addColorStop(0, "rgba(255, 255, 240, 0.95)");
        core.addColorStop(1, `rgba(${p.sun}, 0)`);
        ctx.fillStyle = core;
        ctx.fillRect(0, 0, width, height);
    }

    draw(ctx) {
        if (!PLANETS[this.kind] || !this.width) return;
        // Sol "respirando" bem de leve.
        this.time += 0.016;
        ctx.save();
        ctx.globalAlpha = 0.92 + Math.sin(this.time * 0.8) * 0.08;
        ctx.drawImage(this.canvas, 0, 0);
        ctx.restore();
    }
}

export default Planet;
