// Efeitos gravados (tiro, acerto, explosão, próxima fase). Tocam pelo assets/som.js (Web Audio,
// com os filtros e o limitador comuns): cada tiro é uma voz nova, sem "rebobinar" o anterior
// no meio (currentTime = 0 dava estalo).
const AUDIO = "src/assets/audios/";
const SOUNDS = {
    shoot: { file: "shoot.mp3", volume: 0.5, max: 5 },
    hit: { file: "hit.mp3", volume: 0.2, max: 5 },
    explosion: { file: "explosion.mp3", volume: 0.2, max: 2 },
    nextLevel: { file: "next_level.mp3", volume: 0.4, max: 1 },
};

class SoundEffects {
    constructor() {
        this.muted = false;
        // já baixa e decodifica os arquivos (o 1º tiro não atrasa)
        Object.values(SOUNDS).forEach((s) => window.DinoSom?.load(AUDIO + s.file).catch(() => {}));
    }

    isMuted() {
        return this.muted;
    }

    toggleMute() {
        this.muted = !this.muted;
    }

    play(name) {
        if (this.muted) return;
        const s = SOUNDS[name];
        if (window.DinoSom) window.DinoSom.play(AUDIO + s.file, { volume: s.volume, max: s.max });
        else {
            const a = new Audio(AUDIO + s.file);
            a.volume = s.volume;
            a.play().catch(() => {});
        }
    }

    playShootSound() { this.play("shoot"); }
    playHitSound() { this.play("hit"); }
    playExplosionSound() { this.play("explosion"); }
    playNextLevelSound() { this.play("nextLevel"); }
}

export default SoundEffects;
