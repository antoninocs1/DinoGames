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

// Parede de blocos no lugar da barra fixa: cada bloco aguenta 2 tiros
// (no 1º racha e escurece, no 2º some), dos inimigos ou seus.
export class BrickWall {
    constructor(x, y, cols, rows, brickW, brickH, color = [220, 20, 60]) {
        this.position = { x, y };
        this.cols = cols;
        this.rows = rows;
        this.brickW = brickW;
        this.brickH = brickH;
        this.width = cols * brickW;
        this.height = rows * brickH;
        this.color = color;
        this.hp = new Uint8Array(cols * rows).fill(2);
        this.alive = cols * rows;
    }

    get empty() {
        return this.alive <= 0;
    }

    draw(ctx) {
        const { brickW: w, brickH: h } = this;
        const line = Math.max(1, Math.round(w / 14));
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                const hp = this.hp[r * this.cols + c];
                if (!hp) continue;
                const x = this.position.x + c * w, y = this.position.y + r * h;
                const k = hp === 2 ? 1 : 0.62;
                ctx.fillStyle = `rgb(${this.color[0] * k}, ${this.color[1] * k}, ${this.color[2] * k})`;
                ctx.fillRect(x, y, w, h);
                // relevo: luz em cima, sombra embaixo
                ctx.fillStyle = `rgba(255, 255, 255, ${hp === 2 ? 0.28 : 0.12})`;
                ctx.fillRect(x + line, y + line, w - line * 2, Math.max(1, h * 0.18));
                ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
                ctx.fillRect(x + line, y + h - line - Math.max(1, h * 0.16), w - line * 2, Math.max(1, h * 0.16));
                // contorno escuro de cada bloco
                ctx.strokeStyle = "#3a0612";
                ctx.lineWidth = line;
                ctx.strokeRect(x + line / 2, y + line / 2, w - line, h - line);
                if (hp === 1) {
                    // rachadura
                    ctx.beginPath();
                    ctx.moveTo(x + w * 0.2, y + h * 0.25);
                    ctx.lineTo(x + w * 0.45, y + h * 0.55);
                    ctx.lineTo(x + w * 0.35, y + h * 0.8);
                    ctx.moveTo(x + w * 0.45, y + h * 0.55);
                    ctx.lineTo(x + w * 0.75, y + h * 0.4);
                    ctx.stroke();
                }
            }
        }
    }

    /** Blocos que o retângulo cobre (ou null se estiver fora). */
    range(x, y, w, h) {
        const c0 = Math.max(0, Math.floor((x - this.position.x) / this.brickW));
        const c1 = Math.min(this.cols - 1, Math.floor((x + w - this.position.x) / this.brickW));
        const r0 = Math.max(0, Math.floor((y - this.position.y) / this.brickH));
        const r1 = Math.min(this.rows - 1, Math.floor((y + h - this.position.y) / this.brickH));
        return c0 > c1 || r0 > r1 ? null : { c0, c1, r0, r1 };
    }

    /** O tiro acertou um bloco? O tiro inimigo pega primeiro a fileira de cima; o seu, a de baixo. */
    hit(projectile) {
        const p = projectile.position;
        const box = this.range(p.x, p.y, projectile.width, projectile.height);
        if (!box) return false;
        const down = projectile.velocity > 0;
        for (let i = 0; i <= box.r1 - box.r0; i++) {
            const r = down ? box.r0 + i : box.r1 - i;
            // coluna mais perto do meio do tiro primeiro
            const mid = Math.min(box.c1, Math.max(box.c0, Math.floor((p.x + projectile.width / 2 - this.position.x) / this.brickW)));
            for (const c of [mid, ...Array.from({ length: box.c1 - box.c0 + 1 }, (_, k) => box.c0 + k).filter((c) => c !== mid)]) {
                const idx = r * this.cols + c;
                if (!this.hp[idx]) continue;
                this.hp[idx]--;
                if (!this.hp[idx]) this.alive--;
                this.lastHit = { x: this.position.x + (c + 0.5) * this.brickW, y: this.position.y + (r + 0.5) * this.brickH, broke: !this.hp[idx] };
                return true;
            }
        }
        return false;
    }

    /** Invasor que desce até a parede derruba os blocos em que encosta. */
    erase(x, y, w, h) {
        const box = this.range(x, y, w, h);
        if (!box) return false;
        let touched = false;
        for (let r = box.r0; r <= box.r1; r++) {
            for (let c = box.c0; c <= box.c1; c++) {
                const idx = r * this.cols + c;
                if (this.hp[idx]) { this.hp[idx] = 0; this.alive--; touched = true; }
            }
        }
        return touched;
    }
}

export const BARRIER_KEY = "space-invaders-barreiras";

export default Obstacle;
