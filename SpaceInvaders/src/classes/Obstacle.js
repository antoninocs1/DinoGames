// Barra fixa (modo antigo): segura os tiros e não se desfaz.
class Obstacle {
    constructor(position, width, height, color) {
        this.position = position;
        this.width = width;
        this.height = height;
        this.color = color;
    }

    draw(ctx) {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.position.x, this.position.y, this.width, this.height);
    }

    hit(projectile) {
        const projectilePositionY =
            projectile.velocity < 0
                ? projectile.position.y
                : projectile.position.y + projectile.height;

        return projectile.position.x + projectile.width > this.position.x &&
            projectile.position.x < this.position.x + this.width &&
            projectilePositionY >= this.position.y &&
            projectilePositionY <= this.position.y + this.height;
    }

    // Invasor encostou: a barra some inteira.
    erase(x, y, w, h) {
        return x < this.position.x + this.width && x + w > this.position.x &&
            y < this.position.y + this.height && y + h > this.position.y;
    }

    get empty() {
        return false;
    }
}

// Abrigo feito de blocos pequenos: cada tiro (dos inimigos ou seu) arranca um pedaço.
const COLS = 22;
const ROWS = 16;

export class Bunker {
    constructor(x, y, cell, color = "#3ddc84") {
        this.cell = cell;
        this.position = { x, y };
        this.width = COLS * cell;
        this.height = ROWS * cell;
        this.color = color;
        this.cells = new Uint8Array(COLS * ROWS);
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const fromEdge = Math.min(c, COLS - 1 - c);
                const cornerCut = r < 4 && fromEdge < 4 - r; // cantos de cima chanfrados
                // arco embaixo, no meio
                const dx = (c - (COLS - 1) / 2) / 4.2;
                const dy = (ROWS - r) / 6;
                const arch = r >= ROWS - 6 && dx * dx + dy * dy * 0.6 < 1;
                this.cells[r * COLS + c] = cornerCut || arch ? 0 : 1;
            }
        }
        this.alive = this.cells.reduce((s, v) => s + v, 0);
    }

    get empty() {
        return this.alive <= 0;
    }

    draw(ctx) {
        const { cell } = this;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (this.cells[r * COLS + c]) ctx.rect(this.position.x + c * cell, this.position.y + r * cell, cell + 0.4, cell + 0.4);
            }
        }
        ctx.fill();
    }

    /** Faixa de blocos que o retângulo cobre (ou null se estiver fora). */
    range(x, y, w, h) {
        const c0 = Math.max(0, Math.floor((x - this.position.x) / this.cell));
        const c1 = Math.min(COLS - 1, Math.floor((x + w - this.position.x) / this.cell));
        const r0 = Math.max(0, Math.floor((y - this.position.y) / this.cell));
        const r1 = Math.min(ROWS - 1, Math.floor((y + h - this.position.y) / this.cell));
        return c0 > c1 || r0 > r1 ? null : { c0, c1, r0, r1 };
    }

    /** O tiro bateu num bloco? Se bateu, abre um buraco irregular em volta do ponto. */
    hit(projectile) {
        const p = projectile.position;
        const box = this.range(p.x - 1, p.y, projectile.width + 2, projectile.height);
        if (!box) return false;
        const down = projectile.velocity > 0; // tiro inimigo desce, o seu sobe
        for (let i = 0; i <= box.r1 - box.r0; i++) {
            const r = down ? box.r0 + i : box.r1 - i;
            for (let c = box.c0; c <= box.c1; c++) {
                if (!this.cells[r * COLS + c]) continue;
                this.blast(c, r, down);
                return true;
            }
        }
        return false;
    }

    blast(c, r, down) {
        // Buraco com bordas irregulares, avançando um pouco na direção do tiro.
        const depth = down ? 1 : -1;
        for (let dr = -2; dr <= 3; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
                const rr = r + dr * depth, cc = c + dc;
                if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue;
                const dist = Math.hypot(dc, dr * 0.8);
                const chance = dist < 1.2 ? 1 : dist < 2.2 ? 0.6 : 0.25;
                if (Math.random() < chance) this.kill(rr * COLS + cc);
            }
        }
    }

    kill(i) {
        if (this.cells[i]) {
            this.cells[i] = 0;
            this.alive--;
        }
    }

    /** Apaga os blocos tocados por um invasor que desceu até aqui. Devolve se tocou em algum. */
    erase(x, y, w, h) {
        const box = this.range(x, y, w, h);
        if (!box) return false;
        let touched = false;
        for (let r = box.r0; r <= box.r1; r++) {
            for (let c = box.c0; c <= box.c1; c++) {
                const i = r * COLS + c;
                if (this.cells[i]) { this.kill(i); touched = true; }
            }
        }
        return touched;
    }
}

export const BUNKER_COLS = COLS;
export const BUNKER_ROWS = ROWS;
export const BARRIER_KEY = "space-invaders-barreiras";

export default Obstacle;
