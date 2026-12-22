/** Which danger the HUD announces: the nearest one, held for a moment so the plate never flickers. */
import type { ThreatKind, VehicleState } from '../core/types';

/** The words on the plate. A mine lies ahead, everything else comes from behind; half a screen has no room to say so. */
export const THREAT_TEXT: Record<ThreatKind, string> = { missile: 'Missile<i> behind</i>', emp: 'Shockwave<i> behind</i>', comet: 'Comet<i> behind</i>', mine: 'Mine ahead' };
/** How early each one is worth a warning, in seconds. Also the scale of the closing brackets. */
export const THREAT_LEAD: Record<ThreatKind, number> = { missile: 3, emp: 1.6, comet: 2.6, mine: 1.6 };
const KINDS: ThreatKind[] = ['missile', 'emp', 'comet', 'mine'];

export class ThreatWatch {
  kind: ThreatKind | null = null;
  /** Seconds until it arrives. */
  time = 0;
  /** Metres to the right of the car, negative = left. */
  side = 0;

  read(v: VehicleState): void {
    const was = this.kind, t = v.threats;
    this.kind = null; this.time = Infinity; this.side = 0;
    if (v.finished || v.respawnTime > 0 || v.falling) return;
    if (v.threat > 0 && !t?.missile) { this.kind = 'missile'; this.time = v.threat; }
    if (!t) return;
    // A new danger has to be clearly nearer than the one on screen before it takes the plate.
    for (const k of KINDS) { const s = t[k]; if (s > 0 && s < THREAT_LEAD[k] * 1.4 && s < this.time - (this.kind === was && was ? 0.25 : 0)) { this.kind = k; this.time = s; } }
    this.side = this.kind === 'missile' ? t.missileX : this.kind === 'comet' ? t.cometX : this.kind === 'mine' ? t.mineX : 0;
  }
}
