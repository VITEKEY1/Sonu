import { GameLoop, init } from "kontra";
import { GameAudio } from "./audio";
import { hapticsService } from "./haptics";
import {
  CHAPTER_WAVES,
  DIFFICULTIES,
  KNIGHT_CLASSES,
  WAVE_DURATION_SECONDS,
  addedProjectile,
  attackDamageMultiplier,
  damageReductionFraction,
  dashCooldownSeconds,
  getChapterConfig,
  goldBonusMultiplier,
  isFinalBossWave,
  isMiniBossWave,
  magnetRangeForLevel,
  orbitalDamageMultiplier,
  pyroBurnDamageMultiplier,
  pyroBurnDuration,
  reviveHealth,
  sentinelFireRateMultiplier,
  spectreCritBonus,
  spectreCritMultiplierBonus,
  startingHealth,
  titanBlastRadius,
  titanExplosionDamageMultiplier,
  upgradedFireRate,
  valkyrieChainDamageMultiplier,
  valkyrieChainTargets,
  valkyrieSpeedMultiplier,
  vanguardCloseDamageMultiplier,
  vanguardKillHealAmount,
  xpBonusMultiplier,
  type ChapterId,
  type Difficulty,
  type GameMode,
  type KnightClass,
  type Save,
  type Upgrade,
} from "./rules";

export interface SupplyArrow {
  xPct: number;
  yPct: number;
  angle: number;
}

export type SupplyNotice = "incoming" | "heal" | "gold" | "overdrive" | "magnet";

export interface Stats {
  hp: number;
  maxHp: number;
  xp: number;
  xpMax: number;
  level: number;
  wave: number;
  kills: number;
  bossKills: number;
  gold: number;
  time: number;
  bossHp: number;
  bossMax: number;
  bossKind: "mini" | "final" | "endless" | null;
  warning: boolean;
  warningKind: "mini" | "final" | "endless" | null;
  slowed: boolean;
  overdriveTimer: number;
  magnetTimer: number;
  orbitalActive: boolean;
  orbitalTimer: number;
  droneActive: boolean;
  droneTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  dashActive: boolean;
  hasMoved: boolean;
  supplyNotice: SupplyNotice | null;
  supplyArrow: SupplyArrow | null;
}

type EnemyKind = "swarm" | "brute" | "drone" | "creeper" | "aegis" | "stalker" | "boss";
type BulletStyle =
  | "plasma"
  | "shotgun"
  | "laser"
  | "flame"
  | "lightning"
  | "rocket"
  | "hostile"
  | "fire"
  | "ice"
  | "acid";

interface LightningArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
}

interface BossLaserState {
  phase: "aim" | "fire";
  angle: number;
  timer: number;
  sweepDir: 1 | -1;
}

interface StalkerState {
  phase: "aim" | "lunge";
  timer: number;
  angle: number;
  tx: number;
  ty: number;
}

interface Enemy {
  id: number;
  x: number;
  y: number;
  hp: number;
  max: number;
  kind: EnemyKind;
  isFinal?: boolean;
  elite?: boolean;
  trait?: "standard" | "fire" | "ice" | "acid" | "crimson";
  r: number;
  timer: number;
  angle: number;
  flash: number;
  shieldFlash?: number;
  freeze?: number;
  stormSlow?: number;
  burnTimer?: number;
  burnDps?: number;
  burnTick?: number;
  fuse?: number;
  detonated?: boolean;
  aoeTimer?: number;
  laserTimer?: number;
  laserState?: BossLaserState | undefined;
  stalkerTimer?: number;
  stalkerState?: StalkerState | undefined;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hostile: boolean;
  style: BulletStyle;
  damage: number;
  slow?: boolean;
  piercing?: boolean;
  guaranteedCrit?: boolean;
  isWeapon?: boolean;
  hit: Set<number>;
}

interface HazardPuddle {
  x: number;
  y: number;
  r: number;
  life: number;
  maxLife: number;
}

interface TelegraphZone {
  x: number;
  y: number;
  r: number;
  elapsed: number;
  delay: number;
  damage: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
}

interface SupplyPod {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dropTimer: number;
  life: number;
}

interface WingmanDrone {
  x: number;
  y: number;
  aim: number;
  fire: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

interface Loot {
  x: number;
  y: number;
  gold: boolean;
  amount: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  crit: boolean;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  color: string;
}

export const ARENA_WIDTH = 720;
export const ARENA_HEIGHT = 1100;
export const DASH_COOLDOWN_SECONDS = 8;
export const DASH_DURATION_SECONDS = 0.2;
export const DASH_INVULN_SECONDS = 0.4;

export function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function isFrontShieldHit(
  enemyFacingAngle: number,
  bulletIncomingFromAngle: number,
): boolean {
  const diff = Math.abs(
    Math.atan2(
      Math.sin(bulletIncomingFromAngle - enemyFacingAngle),
      Math.cos(bulletIncomingFromAngle - enemyFacingAngle),
    ),
  );
  return diff < 1.05;
}

export function orbitalCountForLevel(level: number): number {
  return level <= 0 ? 0 : Math.min(4, level + 1);
}

export function orbitalCycleForLevel(level: number): { active: number; cooldown: number } {
  if (level <= 0) return { active: 0, cooldown: 0 };
  if (level === 1) return { active: 12, cooldown: 9 };
  if (level === 2) return { active: 14, cooldown: 8 };
  return { active: 16, cooldown: 7 };
}

export function droneCycleForLevel(level: number): { active: number; cooldown: number } {
  if (level <= 0) return { active: 0, cooldown: 0 };
  if (level === 1) return { active: 13, cooldown: 9 };
  return { active: 16, cooldown: 7.5 };
}

function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Arena {
  stats: Stats;
  paused = false;
  private dead = false;
  private won = false;
  private victoryDelay = 0;
  private loop: ReturnType<typeof GameLoop>;
  private ctx: CanvasRenderingContext2D;
  private width = 420;
  private height = 746;
  private scale = 1;
  private player = { x: 360, y: 560, aim: -Math.PI / 2, step: 0, hurt: 0 };
  private enemies: Enemy[] = [];
  private bullets: Bullet[] = [];
  private puddles: HazardPuddle[] = [];
  private particles: Particle[] = [];
  private loot: Loot[] = [];
  private texts: FloatText[] = [];
  private keys = new Set<string>();
  private joy: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private observer: ResizeObserver;
  private palette: Record<string, string> = {};
  private time = 0;
  private fire = 0;
  private spawn = 0;
  private report = 0;
  private nextWave = WAVE_DURATION_SECONDS;
  private warningTimer = 0;
  private slowTimer = 0;
  private acidTick = 0;
  private nextId = 0;
  private projectiles: number;
  private rate: number;
  private speed: number;
  private aura = 0;
  private piercing: boolean;
  private critChance = 0.12;
  private critMult = 2;
  private regenRate = 0;
  private damageBonus = 1;
  private damageReduction = 0;
  private dashMaxCooldown = DASH_COOLDOWN_SECONDS;
  private xpMult = 1;
  private xpExact = 0;
  private closeDmgMult = 1;
  private killHeal = 0;
  private pyroBurnMult = 1;
  private pyroBurnDur = 2.4;
  private valkyrieChainMax = 3;
  private valkyrieArcMult = 1;
  private titanBlastMult = 1;
  private titanRadius = 112;
  private lightningArcs: LightningArc[] = [];
  private shake = 0;
  private camera = { x: 0, y: 0 };
  private floor: HTMLCanvasElement;
  private accentGlowSprite: HTMLCanvasElement | null = null;
  private hiveCoreGlowSprite: HTMLCanvasElement | null = null;
  private mistSprite: HTMLCanvasElement | null = null;
  private beacons: Array<{ x: number; y: number; phase: number }> = [];
  private pulsePaths: Path2D[] = [];
  private motes: AmbientMote[] = [];
  private chapterCfg;
  private diffCfg;
  private classCfg;
  private endlessTraitCycle = 0;

  // Active abilities, evolutions, dash, events & game feel state
  private orbitalLevel = 0;
  private orbitalActive = false;
  private orbitalTimer = 0;
  private orbitalAngle = 0;
  private orbHitCooldown = new Map<number, number>();
  private droneLevel = 0;
  private droneActive = false;
  private droneTimer = 0;
  private wingmen: WingmanDrone[] = [];
  private novaLevel = 0;
  private novaTimer = 0;
  private critTaken = false;
  private evoStorm = false;
  private evoGlacial = false;
  private evoSniper = false;
  private dashTimer = 0;
  private dashInvuln = 0;
  private dashCooldown = 0;
  private dashAngle = -Math.PI / 2;
  private lastMoveAngle = -Math.PI / 2;
  private dashTrail: Array<{ x: number; y: number; aim: number; life: number; maxLife: number }> =
    [];
  private shockwaves: ShockwaveRing[] = [];
  private telegraphs: TelegraphZone[] = [];
  private supplyPod: SupplyPod | null = null;
  private supplyNoticeTimer = 0;
  private overdriveTimer = 0;
  private magnetTimer = 0;
  private slowMoTimer = 0;
  private lastCritSound = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private save: Save,
    private chapter: ChapterId,
    private difficulty: Difficulty,
    private mode: GameMode,
    private knightClass: KnightClass,
    private floorTag: string,
    private audio: GameAudio,
    private onStats: (s: Stats) => void,
    private onLevel: () => void,
    private onDeath: () => void,
    private onVictory: () => void,
    private onRadio: (kind: "wave1" | "wave10") => void,
  ) {
    const { context } = init(canvas);
    this.ctx = context;
    this.chapterCfg = getChapterConfig(chapter);
    this.diffCfg = DIFFICULTIES[difficulty];
    this.classCfg = KNIGHT_CLASSES[knightClass];

    const masteryLevel = save.classMastery?.[knightClass] ?? 1;
    this.projectiles = this.classCfg.baseProjectiles;
    this.rate =
      this.classCfg.fireRateMult *
      (knightClass === "sentinel" ? sentinelFireRateMultiplier(masteryLevel) : 1);
    this.speed =
      this.classCfg.speedMult *
      (knightClass === "valkyrie" ? valkyrieSpeedMultiplier(masteryLevel) : 1);
    this.piercing = this.classCfg.piercing;
    this.critChance = 0.12 + (knightClass === "spectre" ? spectreCritBonus(masteryLevel) : 0);
    this.critMult = 2 + (knightClass === "spectre" ? spectreCritMultiplierBonus(masteryLevel) : 0);
    this.damageReduction = damageReductionFraction(save.meta.health, knightClass, masteryLevel);
    this.dashMaxCooldown = dashCooldownSeconds(save.meta.magnet);
    this.xpMult = xpBonusMultiplier(save.meta.magnet);
    this.closeDmgMult =
      knightClass === "vanguard" ? vanguardCloseDamageMultiplier(masteryLevel) : 1;
    this.killHeal = knightClass === "vanguard" ? vanguardKillHealAmount(masteryLevel) : 0;
    this.pyroBurnMult = knightClass === "pyro" ? pyroBurnDamageMultiplier(masteryLevel) : 1;
    this.pyroBurnDur = knightClass === "pyro" ? pyroBurnDuration(masteryLevel) : 2.4;
    this.valkyrieChainMax = knightClass === "valkyrie" ? valkyrieChainTargets(masteryLevel) : 3;
    this.valkyrieArcMult =
      knightClass === "valkyrie" ? valkyrieChainDamageMultiplier(masteryLevel) : 1;
    this.titanBlastMult =
      knightClass === "titan" ? titanExplosionDamageMultiplier(masteryLevel) : 1;
    this.titanRadius = knightClass === "titan" ? titanBlastRadius(masteryLevel) : 112;

    const maxHp = startingHealth(save.meta.health, knightClass);
    this.stats = {
      hp: maxHp,
      maxHp,
      xp: 0,
      xpMax: 7,
      level: 1,
      wave: 1,
      kills: 0,
      bossKills: 0,
      gold: 0,
      time: 0,
      bossHp: 0,
      bossMax: 0,
      bossKind: null,
      warning: false,
      warningKind: null,
      slowed: false,
      overdriveTimer: 0,
      magnetTimer: 0,
      orbitalActive: false,
      orbitalTimer: 0,
      droneActive: false,
      droneTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: this.dashMaxCooldown,
      dashActive: false,
      hasMoved: false,
      supplyNotice: null,
      supplyArrow: null,
    };
    const style = getComputedStyle(canvas);
    for (const name of [
      "deck",
      "deck-line",
      "floor-accent",
      "metal",
      "metal-light",
      "metal-dark",
      "energy",
      "energy-soft",
      "danger",
      "gold",
      "ice",
      "ink",
      "text",
      "magma",
      "toxic",
      "crimson",
      "violet",
    ])
      this.palette[name] = style.getPropertyValue("--game-" + name).trim();
    this.floor = document.createElement("canvas");
    this.floor.width = ARENA_WIDTH;
    this.floor.height = ARENA_HEIGHT;
    this.initCachedSprites();
    this.paintFloor();
    this.initAmbientMotes();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.up);
    window.addEventListener("keydown", this.keyDown);
    window.addEventListener("keyup", this.keyUp);
    window.addEventListener("blur", this.blur);
    this.loop = GameLoop({
      update: (dt) => this.update(dt),
      render: () => this.render(),
      clearCanvas: false,
      blur: true,
    });
    this.loop.start();
    this.onStats({ ...this.stats });
    this.onRadio("wave1");
  }

  private c(name: string) {
    return this.palette[name] || this.palette["energy"] || "#4ade80";
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = 420;
    this.height = (this.width * rect.height) / Math.max(1, rect.width);
    this.scale = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.scale);
    this.canvas.height = Math.round(this.height * this.scale);
  }

  private coords(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * this.width) / r.width,
      y: ((e.clientY - r.top) * this.height) / r.height,
    };
  }

  private down = (e: PointerEvent) => {
    if (this.joy || this.paused) return;
    if (!this.stats.hasMoved) this.stats.hasMoved = true;
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.coords(e);
    this.joy = { id: e.pointerId, ...p, dx: 0, dy: 0 };
  };

  private move = (e: PointerEvent) => {
    if (this.joy?.id !== e.pointerId) return;
    if (!this.stats.hasMoved) this.stats.hasMoved = true;
    const p = this.coords(e);
    const dx = p.x - this.joy.x;
    const dy = p.y - this.joy.y;
    const d = Math.hypot(dx, dy);
    const limit = Math.max(1, d / 42);
    this.joy.dx = dx / limit;
    this.joy.dy = dy / limit;
  };

  private up = (e: PointerEvent) => {
    if (this.joy?.id === e.pointerId) this.joy = null;
  };

  private keyDown = (e: KeyboardEvent) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key))
      e.preventDefault();
    if (e.key === " " || e.key === "Shift") {
      this.triggerDash();
    }
    this.keys.add(e.key.toLowerCase());
  };

  private keyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private blur = () => {
    this.keys.clear();
    this.joy = null;
  };

  setPaused(value: boolean) {
    this.paused = value;
    this.joy = null;
    this.keys.clear();
  }

  private currentMoveInput(): { dx: number; dy: number } {
    let dx =
      (this.keys.has("d") || this.keys.has("arrowright") ? 1 : 0) -
      (this.keys.has("a") || this.keys.has("arrowleft") ? 1 : 0);
    let dy =
      (this.keys.has("s") || this.keys.has("arrowdown") ? 1 : 0) -
      (this.keys.has("w") || this.keys.has("arrowup") ? 1 : 0);
    if (this.joy) {
      dx = this.joy.dx / 42;
      dy = this.joy.dy / 42;
    }
    return { dx, dy };
  }

  triggerDash(): boolean {
    if (this.paused || this.dead || this.won || this.victoryDelay > 0 || this.dashCooldown > 0) {
      return false;
    }
    const { dx, dy } = this.currentMoveInput();
    this.dashAngle = Math.hypot(dx, dy) > 0.12 ? Math.atan2(dy, dx) : this.player.aim;
    this.dashTimer = DASH_DURATION_SECONDS;
    this.dashInvuln = DASH_INVULN_SECONDS;
    this.dashCooldown = this.dashMaxCooldown;
    this.stats.dashCooldown = this.dashMaxCooldown;
    this.stats.dashActive = true;
    this.audio.play("dash");
    void hapticsService.impact("LIGHT");
    this.shockwaves.push({
      x: this.player.x,
      y: this.player.y,
      r: 8,
      maxR: 64,
      life: 0.25,
      maxLife: 0.25,
      color: this.c("energy"),
      width: 3,
    });
    this.directionalBurst(
      this.player.x,
      this.player.y,
      this.dashAngle + Math.PI,
      this.c("energy"),
      14,
      0.85,
    );
    this.onStats({ ...this.stats });
    return true;
  }

  getExcludedUpgrades(): Upgrade[] {
    const excluded: Upgrade[] = [];
    if (this.piercing) excluded.push("pierce");
    if (this.orbitalLevel >= 3) excluded.push("orbital");
    if (this.droneLevel >= 2) excluded.push("drone");
    if (this.novaLevel >= 3) excluded.push("nova");
    if (this.evoStorm) excluded.push("evoStorm");
    if (this.evoGlacial) excluded.push("evoGlacial");
    if (this.evoSniper) excluded.push("evoSniper");
    return excluded;
  }

  getAvailableEvolutions(): Upgrade[] {
    const ready: Upgrade[] = [];
    if (!this.evoStorm && this.orbitalLevel > 0 && this.aura > 0) ready.push("evoStorm");
    if (!this.evoGlacial && this.novaLevel > 0 && this.piercing) ready.push("evoGlacial");
    if (!this.evoSniper && this.droneLevel > 0 && this.critTaken) ready.push("evoSniper");
    return ready;
  }

  apply(upgrade: Upgrade) {
    if (upgrade === "projectile") {
      this.projectiles =
        this.knightClass === "vanguard" ? this.projectiles + 2 : addedProjectile(this.projectiles);
    }
    if (upgrade === "rate") this.rate = upgradedFireRate(this.rate);
    if (upgrade === "speed") this.speed *= 1.15;
    if (upgrade === "aura") this.aura++;
    if (upgrade === "pierce") this.piercing = true;
    if (upgrade === "crit") {
      this.critTaken = true;
      this.critChance = Math.min(0.85, this.critChance + 0.15);
    }
    if (upgrade === "regen") this.regenRate += 2;
    if (upgrade === "damage") this.damageBonus += 0.25;
    if (upgrade === "heal") {
      this.stats.maxHp += 25;
      this.stats.hp = this.stats.maxHp;
    }
    if (upgrade === "orbital") {
      this.orbitalLevel = Math.min(3, this.orbitalLevel + 1);
      this.orbitalActive = true;
      this.orbitalTimer = orbitalCycleForLevel(this.orbitalLevel).active;
      this.stats.orbitalActive = true;
      this.stats.orbitalTimer = this.orbitalTimer;
    }
    if (upgrade === "drone") {
      this.droneLevel = Math.min(2, this.droneLevel + 1);
      this.droneActive = true;
      this.droneTimer = droneCycleForLevel(this.droneLevel).active;
      this.stats.droneActive = true;
      this.stats.droneTimer = this.droneTimer;
      while (this.wingmen.length < this.droneLevel) {
        const side = this.wingmen.length === 0 ? -1 : 1;
        this.wingmen.push({
          x: this.player.x + side * 34,
          y: this.player.y - 24,
          aim: this.player.aim,
          fire: 0.2,
        });
      }
    }
    if (upgrade === "nova") {
      this.novaLevel = Math.min(3, this.novaLevel + 1);
      this.novaTimer = 0.25;
    }
    if (upgrade === "evoStorm") {
      this.evoStorm = true;
      this.orbitalActive = true;
      this.orbitalTimer = orbitalCycleForLevel(this.orbitalLevel).active;
      this.stats.orbitalActive = true;
      this.stats.orbitalTimer = this.orbitalTimer;
    }
    if (upgrade === "evoGlacial") {
      this.evoGlacial = true;
      this.novaTimer = Math.min(this.novaTimer, 0.35);
    }
    if (upgrade === "evoSniper") {
      this.evoSniper = true;
      this.droneActive = true;
      this.droneTimer = droneCycleForLevel(this.droneLevel).active;
      this.stats.droneActive = true;
      this.stats.droneTimer = this.droneTimer;
    }
    this.setPaused(false);
    this.audio.play("level");
    this.onStats({ ...this.stats });
  }

  revive() {
    this.dead = false;
    this.slowTimer = 0;
    this.stats.slowed = false;
    this.puddles = [];
    this.telegraphs = [];
    this.bullets = [];
    const activeFinal = this.enemies.find((e) => e.isFinal);
    if (activeFinal) {
      activeFinal.laserState = undefined;
      const dx = activeFinal.x - this.player.x;
      const dy = activeFinal.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 220) {
        const a = Math.atan2(dy || 1, dx || 1);
        activeFinal.x = Math.max(80, Math.min(640, this.player.x + Math.cos(a) * 260));
        activeFinal.y = Math.max(80, Math.min(1020, this.player.y + Math.sin(a) * 260));
      }
      this.enemies = [activeFinal];
      this.stats.bossHp = activeFinal.hp;
      this.stats.bossMax = activeFinal.max;
      this.stats.bossKind = "final";
    } else {
      this.enemies = [];
      this.stats.bossHp = 0;
      this.stats.bossMax = 0;
      this.stats.bossKind = null;
    }
    this.stats.hp = reviveHealth(this.stats.maxHp);
    this.player.hurt = 3;
    this.setPaused(false);
    this.burst(this.player.x, this.player.y, this.c("energy"), 40);
    this.onStats({ ...this.stats });
  }

  dispose() {
    this.loop.stop();
    this.observer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.down);
    this.canvas.removeEventListener("pointermove", this.move);
    this.canvas.removeEventListener("pointerup", this.up);
    this.canvas.removeEventListener("pointercancel", this.up);
    window.removeEventListener("keydown", this.keyDown);
    window.removeEventListener("keyup", this.keyUp);
    window.removeEventListener("blur", this.blur);
  }

  private effectiveTrait(e?: Enemy): "standard" | "fire" | "ice" | "acid" | "crimson" {
    if (e?.trait) return e.trait;
    if (this.mode === "endless") {
      const traits = ["standard", "fire", "ice", "acid", "crimson"] as const;
      return traits[this.endlessTraitCycle % traits.length] ?? "crimson";
    }
    if (this.chapter === 2) return "fire";
    if (this.chapter === 3) return "ice";
    if (this.chapter === 4) return "acid";
    if (this.chapter === 5) return "crimson";
    return "standard";
  }

  private addEnemy(kind?: EnemyKind, isFinal = false) {
    const angle = Math.random() * Math.PI * 2;
    const p = this.player;
    const trait = this.effectiveTrait();
    const ch3Plus = this.chapter >= 3 || (this.mode === "endless" && this.stats.wave >= 4);
    const droneBias = trait === "ice" ? 0.28 : 0.2;
    const roll = Math.random();
    const type: EnemyKind =
      kind ??
      (this.stats.wave > 1 && roll < droneBias
        ? "drone"
        : this.stats.wave > 1 && roll < droneBias + 0.14
          ? "creeper"
          : ch3Plus && roll < droneBias + 0.27
            ? "stalker"
            : ch3Plus && roll < droneBias + 0.39
              ? "aegis"
              : roll < droneBias + 0.54
                ? "brute"
                : "swarm");
    const r =
      type === "boss"
        ? isFinal
          ? 58
          : 44
        : type === "aegis"
          ? 24
          : type === "brute"
            ? 23
            : type === "drone"
              ? 17
              : type === "stalker"
                ? 16
                : type === "creeper"
                  ? 15
                  : 14;
    const baseHp =
      type === "boss"
        ? isFinal
          ? 1350
          : 680
        : type === "aegis"
          ? 112
          : type === "brute"
            ? 92
            : type === "drone"
              ? 42
              : type === "stalker"
                ? 40
                : type === "creeper"
                  ? 28
                  : 23;
    const hpScale = this.mode === "endless" ? 1.15 : this.chapterCfg.hpScale;
    const waveScale = 1 + this.stats.wave * (this.mode === "endless" ? 0.16 : 0.13);
    const hp = baseHp * hpScale * this.diffCfg.enemyScale * waveScale;
    const spawnX = Math.max(r + 14, Math.min(706 - r, p.x + Math.cos(angle) * 300));
    const spawnY = Math.max(r + 14, Math.min(1086 - r, p.y + Math.sin(angle) * 400));
    const enemy: Enemy = {
      id: this.nextId++,
      x: spawnX,
      y: spawnY,
      hp,
      max: hp,
      kind: type,
      isFinal,
      elite:
        this.mode === "endless" ? type === "boss" || this.stats.wave >= 10 : this.chapter === 5,
      trait,
      r,
      timer: Math.random() * 1.8,
      angle: Math.atan2(p.y - spawnY, p.x - spawnX),
      flash: 0,
    };
    if (type === "boss") {
      enemy.aoeTimer = isFinal ? 3.2 : 4.2;
      if (isFinal) enemy.laserTimer = 5.5;
    }
    if (type === "stalker") {
      enemy.stalkerTimer = 1.4 + Math.random() * 1.4;
    }
    this.enemies.push(enemy);
  }

  private burst(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 30 + Math.random() * 120;
      const life = 0.2 + Math.random() * 0.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life,
        max: life,
        color,
        size: 1 + Math.random() * 4,
      });
    }
    if (this.particles.length > 360) this.particles.splice(0, this.particles.length - 360);
  }

  private directionalBurst(
    x: number,
    y: number,
    dirAngle: number,
    color: string,
    count: number,
    spread = 0.65,
  ) {
    for (let i = 0; i < count; i++) {
      const a = dirAngle + (Math.random() - 0.5) * spread * 2;
      const v = 95 + Math.random() * 145;
      const life = 0.16 + Math.random() * 0.28;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life,
        max: life,
        color,
        size: 2 + Math.random() * 2.6,
      });
    }
    if (this.particles.length > 360) this.particles.splice(0, this.particles.length - 360);
  }

  private spawnPuddle(x: number, y: number, radius = 34) {
    if (this.puddles.length >= 16) this.puddles.shift();
    this.puddles.push({
      x,
      y,
      r: radius,
      life: 5.5,
      maxLife: 5.5,
    });
  }

  private spawnSupplyPod() {
    if (this.supplyPod) return;
    let sx = 120 + Math.random() * (ARENA_WIDTH - 240);
    let sy = 150 + Math.random() * (ARENA_HEIGHT - 300);
    for (let tries = 0; tries < 6; tries++) {
      if (Math.hypot(sx - this.player.x, sy - this.player.y) > 190) break;
      sx = 120 + Math.random() * (ARENA_WIDTH - 240);
      sy = 150 + Math.random() * (ARENA_HEIGHT - 300);
    }
    this.supplyPod = {
      x: sx,
      y: sy,
      hp: 3,
      maxHp: 3,
      dropTimer: 0.85,
      life: 28,
    };
    this.stats.supplyNotice = "incoming";
    this.supplyNoticeTimer = 2.6;
    this.audio.play("supply", 0.85);
  }

  private openSupplyPod(pod: SupplyPod) {
    this.supplyPod = null;
    this.audio.play("supply");
    this.shake = Math.max(this.shake, 5);
    this.shockwaves.push({
      x: pod.x,
      y: pod.y,
      r: 10,
      maxR: 120,
      life: 0.4,
      maxLife: 0.4,
      color: this.c("gold"),
      width: 4,
    });
    this.burst(pod.x, pod.y, this.c("gold"), 26);

    const lowHp = this.stats.hp < this.stats.maxHp * 0.82;
    const roll = Math.random();
    if (lowHp && roll < 0.36) {
      this.stats.hp = this.stats.maxHp;
      this.stats.supplyNotice = "heal";
      this.supplyNoticeTimer = 2.6;
      this.burst(this.player.x, this.player.y, this.c("energy"), 20);
    } else if (roll < 0.64) {
      this.stats.supplyNotice = "gold";
      this.supplyNoticeTimer = 2.6;
      const coinAmount = Math.round(
        18 * goldBonusMultiplier(this.save.meta.gold) * this.diffCfg.goldScale,
      );
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        this.loot.push({
          x: pod.x + Math.cos(a) * 20,
          y: pod.y + Math.sin(a) * 20,
          gold: true,
          amount: coinAmount,
        });
      }
    } else if (roll < 0.84) {
      this.overdriveTimer = 8.0;
      this.stats.overdriveTimer = 8.0;
      this.stats.supplyNotice = "overdrive";
      this.supplyNoticeTimer = 2.6;
    } else {
      this.magnetTimer = 8.0;
      this.stats.magnetTimer = 8.0;
      this.stats.supplyNotice = "magnet";
      this.supplyNoticeTimer = 2.6;
    }
  }

  private detonateCreeper(e: Enemy, hurtPlayer: boolean) {
    if (e.detonated) return;
    e.detonated = true;
    e.hp = 0;
    const blastR = 88;
    this.audio.play("boom");
    this.shake = Math.max(this.shake, 7);
    this.burst(e.x, e.y, this.c("magma"), 26);
    this.shockwaves.push({
      x: e.x,
      y: e.y,
      r: 8,
      maxR: blastR,
      life: 0.32,
      maxLife: 0.32,
      color: this.c("magma"),
      width: 4,
    });
    if (hurtPlayer && Math.hypot(this.player.x - e.x, this.player.y - e.y) < 68) {
      this.hurt(20 * (0.75 + Math.min(2.4, this.diffCfg.enemyScale) * 0.25));
    }
    const blastDmg = 45 * (this.mode === "endless" ? 1.2 : this.chapterCfg.hpScale);
    for (const other of this.enemies) {
      if (other.id === e.id || other.hp <= 0) continue;
      if (Math.hypot(other.x - e.x, other.y - e.y) < blastR + other.r) {
        this.damageEnemy(other, blastDmg);
      }
    }
  }

  private enemyAccentColor(e: Enemy): string {
    if (e.kind === "creeper") return this.c("magma");
    if (e.kind === "aegis") return this.c("ice");
    if (e.kind === "stalker") return this.c("danger");
    const trait = this.effectiveTrait(e);
    if (trait === "fire") return this.c("magma");
    if (trait === "ice") return this.c("ice");
    if (trait === "acid") return this.c("toxic");
    if (trait === "crimson") return this.c("crimson");
    return this.c(e.kind === "brute" ? "magma" : e.kind === "drone" ? "ice" : "danger");
  }

  private damageEnemy(
    e: Enemy,
    damage: number,
    opts: {
      guaranteedCrit?: boolean;
      impactAngle?: number;
      skipDirectionalSpark?: boolean;
      isWeapon?: boolean;
    } = {},
  ) {
    const closeToPlayer =
      this.knightClass === "vanguard"
        ? Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 220
        : false;
    const effectiveDamage =
      opts.isWeapon && closeToPlayer && this.closeDmgMult > 1 ? damage * this.closeDmgMult : damage;
    const crit = Boolean(opts.guaranteedCrit) || Math.random() < this.critChance;
    const value = Math.round(effectiveDamage * (crit ? this.critMult : 1));
    e.hp -= value;
    e.flash = 0.08;
    if (crit && this.time - this.lastCritSound > 0.065) {
      this.lastCritSound = this.time;
      this.audio.play("crit");
      this.shake = Math.max(this.shake, 1.8);
    }
    if (this.texts.length < 35)
      this.texts.push({
        x: e.x,
        y: e.y - 20,
        text: crit ? "CRIT " + value : "" + value,
        life: 0.65,
        crit,
      });
    if (opts.impactAngle !== undefined && !opts.skipDirectionalSpark) {
      this.directionalBurst(
        e.x,
        e.y,
        opts.impactAngle,
        crit ? this.c("gold") : this.enemyAccentColor(e),
        crit ? 7 : 5,
      );
    } else {
      this.burst(e.x, e.y, crit ? this.c("gold") : this.enemyAccentColor(e), crit ? 5 : 3);
    }
    if (e.hp <= 0) {
      this.stats.kills++;
      if (closeToPlayer && this.killHeal > 0 && this.stats.hp < this.stats.maxHp) {
        this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + this.killHeal);
      }

      if (e.kind === "boss") {
        this.stats.bossKills++;
        this.slowMoTimer = 0.8;
        this.telegraphs = [];
        e.laserState = undefined;
        this.shockwaves.push({
          x: e.x,
          y: e.y,
          r: 18,
          maxR: e.isFinal ? 360 : 250,
          life: 0.72,
          maxLife: 0.72,
          color: e.isFinal ? this.c("gold") : this.c("danger"),
          width: e.isFinal ? 8 : 6,
        });
        this.audio.play("nova");
        void hapticsService.impact("MEDIUM");
      }

      if (this.evoGlacial && (e.freeze ?? 0) > 0) {
        const shardCount = 6;
        const shardDmg = 28 * this.damageBonus * (this.overdriveTimer > 0 ? 2 : 1);
        this.burst(e.x, e.y, this.c("ice"), 16);
        for (let s = 0; s < shardCount; s++) {
          const sa = (s * Math.PI * 2) / shardCount + Math.random() * 0.25;
          this.bullets.push({
            x: e.x + Math.cos(sa) * 10,
            y: e.y + Math.sin(sa) * 10,
            vx: Math.cos(sa) * 460,
            vy: Math.sin(sa) * 460,
            life: 0.45,
            hostile: false,
            style: "ice",
            damage: shardDmg,
            piercing: true,
            hit: new Set([e.id]),
          });
        }
      }

      this.shake = Math.max(this.shake, e.isFinal ? 18 : e.kind === "boss" ? 13 : 2);
      this.audio.play(e.kind === "swarm" ? "hit" : "boom");
      this.burst(e.x, e.y, this.enemyAccentColor(e), e.isFinal ? 90 : e.kind === "boss" ? 56 : 14);
      if (e.kind === "creeper" && !e.detonated) {
        this.detonateCreeper(e, false);
      }
      const trait = this.effectiveTrait(e);
      if (trait === "acid" || (trait === "crimson" && e.kind !== "swarm")) {
        this.spawnPuddle(
          e.x,
          e.y,
          e.kind === "boss" ? 56 : e.kind === "brute" || e.kind === "aegis" ? 40 : 28,
        );
      }
      this.loot.push({
        x: e.x,
        y: e.y,
        gold: false,
        amount: e.isFinal
          ? 20
          : e.kind === "boss"
            ? 12
            : e.kind === "brute" || e.kind === "aegis"
              ? 3
              : 1,
      });
      this.loot.push({
        x: e.x + 8,
        y: e.y + 8,
        gold: true,
        amount: Math.round(
          (e.isFinal
            ? 120
            : e.kind === "boss"
              ? 55
              : e.kind === "brute" || e.kind === "aegis"
                ? 5
                : 2) *
            goldBonusMultiplier(this.save.meta.gold) *
            this.diffCfg.goldScale,
        ),
      });
      if (this.mode === "campaign" && e.isFinal && !this.won && this.victoryDelay <= 0) {
        this.victoryDelay = 0.95;
        this.bullets = [];
        this.puddles = [];
        this.telegraphs = [];
        for (const other of this.enemies) {
          if (other.id !== e.id && other.hp > 0) {
            other.hp = 0;
            this.burst(other.x, other.y, this.enemyAccentColor(other), 10);
          }
        }
      }
    }
  }

  private hurt(amount: number, ignoreInvuln = false) {
    if (
      this.dashInvuln > 0 ||
      (!ignoreInvuln && this.player.hurt > 0) ||
      this.dead ||
      this.won ||
      this.victoryDelay > 0
    )
      return;
    const mitigated = Math.max(1, amount * (1 - this.damageReduction));
    this.stats.hp = Math.max(0, this.stats.hp - mitigated);
    if (!ignoreInvuln) this.player.hurt = 0.7;
    this.shake = Math.max(this.shake, ignoreInvuln ? 3 : 7);
    this.audio.play("hit");
    this.burst(this.player.x, this.player.y, this.c(ignoreInvuln ? "toxic" : "danger"), 8);
    if (this.stats.hp <= 0) {
      this.dead = true;
      this.paused = true;
      this.onStats({ ...this.stats });
      this.onDeath();
    }
  }

  private update(rawDt: number) {
    if (this.paused || this.dead || this.won) return;

    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
    }
    const dt = this.slowMoTimer > 0 ? rawDt * 0.25 : rawDt;

    if (this.victoryDelay > 0) {
      this.victoryDelay -= rawDt;
      for (const particle of this.particles) {
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.life -= dt;
      }
      this.particles = this.particles.filter((q) => q.life > 0);
      for (const sw of this.shockwaves) {
        sw.life -= rawDt;
        const prog = 1 - Math.max(0, sw.life / sw.maxLife);
        sw.r = sw.maxR * prog;
      }
      this.shockwaves = this.shockwaves.filter((sw) => sw.life > 0);
      this.shake = Math.max(0, this.shake - rawDt * 14);
      if (this.victoryDelay <= 0) {
        this.won = true;
        this.paused = true;
        this.stats.bossHp = 0;
        this.stats.bossMax = 0;
        this.stats.bossKind = null;
        this.audio.play("level");
        this.onStats({ ...this.stats });
        this.onVictory();
      }
      return;
    }

    this.time += dt;
    this.stats.time = this.time;
    this.player.hurt = Math.max(0, this.player.hurt - dt);
    this.shake = Math.max(0, this.shake - rawDt * 20);
    this.slowTimer = Math.max(0, this.slowTimer - dt);
    this.stats.slowed = this.slowTimer > 0;
    this.acidTick = Math.max(0, this.acidTick - dt);
    this.overdriveTimer = Math.max(0, this.overdriveTimer - rawDt);
    this.magnetTimer = Math.max(0, this.magnetTimer - rawDt);
    this.dashCooldown = Math.max(0, this.dashCooldown - rawDt);
    this.dashInvuln = Math.max(0, this.dashInvuln - dt);
    this.stats.overdriveTimer = this.overdriveTimer;
    this.stats.magnetTimer = this.magnetTimer;
    this.stats.dashCooldown = this.dashCooldown;
    this.stats.dashActive = this.dashInvuln > 0;

    for (const ghost of this.dashTrail) {
      ghost.life -= rawDt;
    }
    this.dashTrail = this.dashTrail.filter((g) => g.life > 0);

    if (this.supplyNoticeTimer > 0) {
      this.supplyNoticeTimer -= rawDt;
      if (this.supplyNoticeTimer <= 0) {
        this.stats.supplyNotice = null;
      }
    }

    if (this.regenRate > 0 && this.stats.hp < this.stats.maxHp) {
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + this.regenRate * dt);
    }

    const p = this.player;
    let { dx, dy } = this.currentMoveInput();
    const length = Math.max(1, Math.hypot(dx, dy));
    dx /= length;
    dy /= length;
    if (Math.hypot(dx, dy) > 0.1) {
      this.lastMoveAngle = Math.atan2(dy, dx);
    }
    const overdriveSpeedMult = this.overdriveTimer > 0 ? 1.25 : 1;
    const overdriveFireMult = this.overdriveTimer > 0 ? 1.35 : 1;
    const overdriveDmgMult = this.overdriveTimer > 0 ? 2 : 1;
    const slowMult = this.slowTimer > 0 ? 0.58 : 1;

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      p.x = Math.max(32, Math.min(688, p.x + Math.cos(this.dashAngle) * 740 * dt));
      p.y = Math.max(42, Math.min(1058, p.y + Math.sin(this.dashAngle) * 740 * dt));
      this.dashTrail.push({
        x: p.x,
        y: p.y,
        aim: p.aim,
        life: 0.24,
        maxLife: 0.24,
      });
      if (this.dashTrail.length > 10) this.dashTrail.shift();
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 14,
        y: p.y + (Math.random() - 0.5) * 14,
        vx: -Math.cos(this.dashAngle) * 110,
        vy: -Math.sin(this.dashAngle) * 110,
        life: 0.28,
        max: 0.28,
        color: this.c("ice"),
        size: 3.5,
      });
    } else {
      p.x = Math.max(
        32,
        Math.min(688, p.x + dx * 125 * this.speed * slowMult * overdriveSpeedMult * dt),
      );
      p.y = Math.max(
        42,
        Math.min(1058, p.y + dy * 125 * this.speed * slowMult * overdriveSpeedMult * dt),
      );
    }
    if (dx || dy) {
      if (!this.stats.hasMoved) this.stats.hasMoved = true;
      p.step += dt * 12;
      if (Math.random() < 0.45)
        this.particles.push({
          x: p.x - dx * 16 + (Math.random() - 0.5) * 8,
          y: p.y - dy * 16,
          vx: -dx * 35,
          vy: -dy * 35,
          life: 0.25,
          max: 0.25,
          color:
            this.overdriveTimer > 0
              ? this.c("gold")
              : this.slowTimer > 0
                ? this.c("ice")
                : this.c("energy"),
          size: 3,
        });
    }

    const canAdvanceWave = this.mode === "endless" || this.stats.wave < CHAPTER_WAVES;
    if (canAdvanceWave && this.time >= this.nextWave) {
      this.stats.wave++;
      if (this.stats.wave % 2 === 0 && !this.supplyPod) {
        this.spawnSupplyPod();
      }
      if (this.mode === "endless") {
        this.nextWave += WAVE_DURATION_SECONDS;
        if (this.stats.wave % 5 === 0) {
          this.endlessTraitCycle++;
          this.addEnemy("boss", false);
          this.stats.warning = true;
          this.stats.warningKind = "endless";
          this.warningTimer = 3.0;
          this.shake = 9;
          this.audio.play("siren");
          void hapticsService.impact("HEAVY");
        }
      } else {
        if (this.stats.wave < CHAPTER_WAVES) {
          this.nextWave += WAVE_DURATION_SECONDS;
        } else {
          this.nextWave = Infinity;
        }
        if (isMiniBossWave(this.stats.wave)) {
          this.addEnemy("boss", false);
          this.stats.warning = true;
          this.stats.warningKind = "mini";
          this.warningTimer = 3.0;
          this.audio.play("siren");
          void hapticsService.impact("HEAVY");
        } else if (isFinalBossWave(this.stats.wave)) {
          this.onRadio("wave10");
          this.addEnemy("boss", true);
          this.stats.warning = true;
          this.stats.warningKind = "final";
          this.warningTimer = 3.5;
          this.shake = 10;
          this.audio.play("siren");
          void hapticsService.impact("HEAVY");
        }
      }
    }

    if (this.warningTimer > 0) {
      this.warningTimer -= dt;
      if (this.warningTimer <= 0) {
        this.stats.warning = false;
        this.stats.warningKind = null;
      }
    }

    this.spawn -= dt;
    const maxEnemies = this.mode === "campaign" && this.stats.wave === CHAPTER_WAVES ? 42 : 65;
    if (this.spawn <= 0 && this.enemies.length < maxEnemies) {
      this.addEnemy();
      this.spawn = Math.max(0.2, 1.0 - this.stats.wave * 0.055 - (this.chapter - 1) * 0.035);
    }

    let nearest: Enemy | undefined;
    let distance = Infinity;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < distance) {
        distance = d;
        nearest = e;
      }
    }

    this.fire -= dt;
    const aimRange =
      this.knightClass === "vanguard" ? 310 : this.knightClass === "pyro" ? 280 : 470;
    const shotDamage =
      19 *
      attackDamageMultiplier(this.save.meta.attack) *
      this.classCfg.damageMult *
      this.damageBonus *
      overdriveDmgMult *
      (this.knightClass === "pyro" ? this.pyroBurnMult : 1);
    if (nearest && distance < aimRange) {
      const target = Math.atan2(nearest.y - p.y, nearest.x - p.x);
      const diff = Math.atan2(Math.sin(target - p.aim), Math.cos(target - p.aim));
      p.aim += diff * Math.min(1, dt * 15);
      if (this.fire <= 0) {
        this.fire = 0.42 / (this.rate * overdriveFireMult);
        this.audio.play("shot");
        const count = Math.min(12, this.projectiles);
        const bulletStyle: BulletStyle =
          this.knightClass === "vanguard"
            ? "shotgun"
            : this.knightClass === "spectre"
              ? "laser"
              : this.knightClass === "pyro"
                ? "flame"
                : this.knightClass === "valkyrie"
                  ? "lightning"
                  : this.knightClass === "titan"
                    ? "rocket"
                    : "plasma";
        for (let i = 0; i < count; i++) {
          const jitter = this.knightClass === "pyro" ? (Math.random() - 0.5) * 0.08 : 0;
          const a = p.aim + (i - (count - 1) / 2) * this.classCfg.spread + jitter;
          const lateral = this.knightClass === "titan" ? (i - (count - 1) / 2) * 14 : 0;
          const perpX = -Math.sin(p.aim) * lateral;
          const perpY = Math.cos(p.aim) * lateral;
          this.bullets.push({
            x: p.x + Math.cos(a) * 27 + perpX,
            y: p.y + Math.sin(a) * 27 + perpY,
            vx: Math.cos(a) * this.classCfg.bulletSpeed,
            vy: Math.sin(a) * this.classCfg.bulletSpeed,
            life: this.classCfg.bulletLife,
            hostile: false,
            style: bulletStyle,
            damage: shotDamage,
            isWeapon: true,
            hit: new Set(),
          });
        }
        this.burst(
          p.x + Math.cos(p.aim) * 30,
          p.y + Math.sin(p.aim) * 30,
          this.c(
            this.knightClass === "spectre" || this.knightClass === "valkyrie"
              ? "ice"
              : this.knightClass === "vanguard"
                ? "gold"
                : this.knightClass === "pyro"
                  ? "magma"
                  : this.knightClass === "titan"
                    ? "violet"
                    : "energy",
          ),
          4,
        );
      }
    }

    // Active Ability 1: Orbital Plasma Shields (cyclic active duration + cooldown)
    const orbCount = orbitalCountForLevel(this.orbitalLevel);
    if (orbCount > 0) {
      this.orbitalTimer -= dt;
      if (this.orbitalTimer <= 0) {
        this.orbitalActive = !this.orbitalActive;
        const cycle = orbitalCycleForLevel(this.orbitalLevel);
        this.orbitalTimer = this.orbitalActive ? cycle.active : cycle.cooldown;
        if (!this.orbitalActive) {
          this.orbHitCooldown.clear();
          this.burst(p.x, p.y, this.c("ice"), 8);
        } else {
          this.burst(p.x, p.y, this.c("energy"), 12);
        }
      }
      this.stats.orbitalActive = this.orbitalActive;
      this.stats.orbitalTimer = Math.max(0, this.orbitalTimer);

      if (this.orbitalActive) {
        this.orbitalAngle += dt * (2.6 + this.orbitalLevel * 0.28);
        for (const [eid, cd] of this.orbHitCooldown.entries()) {
          if (cd - dt <= 0) this.orbHitCooldown.delete(eid);
          else this.orbHitCooldown.set(eid, cd - dt);
        }
        const orbDmg =
          26 * orbitalDamageMultiplier(this.save.meta.attack) * this.damageBonus * overdriveDmgMult;
        for (let i = 0; i < orbCount; i++) {
          const a = this.orbitalAngle + (i * Math.PI * 2) / orbCount;
          const ox = p.x + Math.cos(a) * 60;
          const oy = p.y + Math.sin(a) * 60;
          for (const e of this.enemies) {
            if (e.hp <= 0 || this.orbHitCooldown.has(e.id)) continue;
            if (Math.hypot(e.x - ox, e.y - oy) < e.r + 13) {
              this.orbHitCooldown.set(e.id, 0.35);
              this.damageEnemy(e, orbDmg);
              if (e.kind !== "boss") {
                const kd = Math.max(1, Math.hypot(e.x - p.x, e.y - p.y));
                e.x += ((e.x - p.x) / kd) * 10;
                e.y += ((e.y - p.y) / kd) * 10;
              }
            }
          }
          for (const b of this.bullets) {
            if (!b.hostile || b.life <= 0) continue;
            if (Math.hypot(b.x - ox, b.y - oy) < 16) {
              b.life = 0;
              this.burst(b.x, b.y, this.c("ice"), 4);
            }
          }
        }
      }
    }

    // Active Ability 2: Autonomous Wingman Drones (cyclic active duration + cooldown)
    if (this.wingmen.length > 0 && this.droneLevel > 0) {
      this.droneTimer -= dt;
      if (this.droneTimer <= 0) {
        this.droneActive = !this.droneActive;
        const cycle = droneCycleForLevel(this.droneLevel);
        this.droneTimer = this.droneActive ? cycle.active : cycle.cooldown;
        for (let idx = 0; idx < this.wingmen.length; idx++) {
          const drone = this.wingmen[idx];
          if (!drone) continue;
          const side = idx === 0 ? -1 : 1;
          if (this.droneActive) {
            drone.x = p.x + side * 34;
            drone.y = p.y - 24;
            drone.fire = 0.15;
            this.burst(drone.x, drone.y, this.c("ice"), 6);
          } else {
            this.burst(drone.x, drone.y, this.c("metal-light"), 5);
          }
        }
      }
      this.stats.droneActive = this.droneActive;
      this.stats.droneTimer = Math.max(0, this.droneTimer);

      if (this.droneActive) {
        const droneDmg =
          (this.evoSniper ? 19 : 14) *
          attackDamageMultiplier(this.save.meta.attack) *
          this.damageBonus *
          overdriveDmgMult;
        for (let idx = 0; idx < this.wingmen.length; idx++) {
          const drone = this.wingmen[idx];
          if (!drone) continue;
          const side = idx === 0 ? -1 : 1;
          const targetX = p.x + side * 34;
          const targetY = p.y - 24 + Math.sin(this.time * 4 + idx * 2.1) * 5;
          drone.x += (targetX - drone.x) * Math.min(1, dt * 10);
          drone.y += (targetY - drone.y) * Math.min(1, dt * 10);
          drone.fire -= dt;
          let dNearest: Enemy | undefined;
          let dBest = this.evoSniper ? 520 : 430;
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            const ed = Math.hypot(e.x - drone.x, e.y - drone.y);
            if (ed < dBest) {
              dBest = ed;
              dNearest = e;
            }
          }
          if (dNearest) {
            drone.aim = Math.atan2(dNearest.y - drone.y, dNearest.x - drone.x);
            if (drone.fire <= 0) {
              drone.fire = (this.evoSniper ? 0.62 : 0.56) / overdriveFireMult;
              const speed = this.evoSniper ? 860 : 620;
              this.bullets.push({
                x: drone.x + Math.cos(drone.aim) * 12,
                y: drone.y + Math.sin(drone.aim) * 12,
                vx: Math.cos(drone.aim) * speed,
                vy: Math.sin(drone.aim) * speed,
                life: 0.78,
                hostile: false,
                style: this.evoSniper ? "shotgun" : "laser",
                damage: droneDmg,
                piercing: this.evoSniper,
                guaranteedCrit: this.evoSniper,
                hit: new Set(),
              });
            }
          }
        }
      }
    }

    // Active Ability 3: Cryo Shockwave (Frost Nova every 7s -> freezes enemies for 2s)
    if (this.novaLevel > 0) {
      this.novaTimer -= dt;
      if (this.novaTimer <= 0) {
        const cooldown = this.novaLevel === 3 ? 5.0 : this.novaLevel === 2 ? 6.0 : 7.0;
        this.novaTimer = cooldown;
        const maxR = 160 + (this.novaLevel - 1) * 32;
        const novaDmg = (22 + (this.novaLevel - 1) * 14) * this.damageBonus * overdriveDmgMult;
        this.shockwaves.push({
          x: p.x,
          y: p.y,
          r: 14,
          maxR,
          life: 0.48,
          maxLife: 0.48,
          color: this.c("ice"),
          width: 5,
        });
        this.audio.play("nova");
        this.burst(p.x, p.y, this.c("ice"), 22);
        for (const e of this.enemies) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= maxR + e.r) {
            e.freeze = e.kind === "boss" ? 1.4 : 2.0;
            this.damageEnemy(e, novaDmg);
          }
        }
      }
    }

    // Supply Drop update & edge directional arrow
    if (this.supplyPod) {
      const pod = this.supplyPod;
      if (pod.dropTimer > 0) {
        pod.dropTimer = Math.max(0, pod.dropTimer - dt);
        if (pod.dropTimer === 0) {
          this.burst(pod.x, pod.y, this.c("gold"), 14);
        }
      } else {
        pod.life -= dt;
        if (Math.hypot(p.x - pod.x, p.y - pod.y) < 38 || pod.hp <= 0) {
          this.openSupplyPod(pod);
        } else if (pod.life <= 0) {
          this.supplyPod = null;
        }
      }
    }
    if (this.supplyPod) {
      const sx = this.supplyPod.x - this.camera.x;
      const sy = this.supplyPod.y - this.camera.y;
      const margin = 30;
      const offscreen =
        sx < margin || sx > this.width - margin || sy < margin || sy > this.height - margin;
      if (offscreen) {
        const cx = Math.max(margin, Math.min(this.width - margin, sx));
        const cy = Math.max(92, Math.min(this.height - 96, sy));
        this.stats.supplyArrow = {
          xPct: (cx / this.width) * 100,
          yPct: (cy / this.height) * 100,
          angle: Math.atan2(sy - this.height / 2, sx - this.width / 2),
        };
      } else {
        this.stats.supplyArrow = null;
      }
    } else {
      this.stats.supplyArrow = null;
    }

    // Update enemies (including Aegis Brute, Stalker, Volatile Creeper & Boss)
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const ex = p.x - e.x,
        ey = p.y - e.y,
        d = Math.max(1, Math.hypot(ex, ey));
      const targetAngle = Math.atan2(ey, ex);
      if (e.kind === "aegis") {
        // Limited rotation speed so flanking or dashing behind the front shield works cleanly
        const diff = Math.atan2(Math.sin(targetAngle - e.angle), Math.cos(targetAngle - e.angle));
        const maxTurn = 1.45 * dt;
        e.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
      } else if (e.kind !== "stalker" || !e.stalkerState) {
        e.angle = targetAngle;
      }
      e.flash = Math.max(0, e.flash - dt);
      e.shieldFlash = Math.max(0, (e.shieldFlash ?? 0) - dt);
      e.freeze = Math.max(0, (e.freeze ?? 0) - dt);
      e.stormSlow = Math.max(0, (e.stormSlow ?? 0) - dt);
      if ((e.burnTimer ?? 0) > 0) {
        e.burnTimer = Math.max(0, (e.burnTimer ?? 0) - dt);
        e.burnTick = (e.burnTick ?? 0) + dt;
        if (e.burnTick >= 0.35) {
          e.burnTick -= 0.35;
          this.damageEnemy(e, (e.burnDps ?? 10) * 0.35, { skipDirectionalSpark: true });
          if (e.hp <= 0) continue;
        }
        if (Math.random() < 0.22) {
          this.particles.push({
            x: e.x + (Math.random() - 0.5) * e.r,
            y: e.y + (Math.random() - 0.5) * e.r,
            vx: (Math.random() - 0.5) * 18,
            vy: -32 - Math.random() * 24,
            life: 0.28,
            max: 0.28,
            color: Math.random() < 0.5 ? this.c("magma") : this.c("gold"),
            size: 3,
          });
        }
      }

      const frozen = (e.freeze ?? 0) > 0;
      const stormMult = (e.stormSlow ?? 0) > 0 ? (e.kind === "boss" ? 0.72 : 0.52) : 1;
      const freezeMoveMult = (frozen ? (e.kind === "boss" ? 0.35 : 0) : 1) * stormMult;

      if (!frozen) {
        e.timer += dt;
      }

      const trait = this.effectiveTrait(e);
      const baseSpeed =
        e.kind === "swarm"
          ? (48 + this.stats.wave * 1.8) * (trait === "fire" ? 1.24 : 1)
          : e.kind === "creeper"
            ? 68 + this.stats.wave * 2.0
            : e.kind === "stalker"
              ? 52 + this.stats.wave * 1.5
              : e.kind === "aegis"
                ? 24
                : e.kind === "brute"
                  ? 26
                  : e.kind === "boss"
                    ? e.laserState
                      ? 5
                      : e.isFinal
                        ? 24
                        : 21
                    : 34;
      const speedCap =
        this.mode === "endless"
          ? Math.min(1.45, 1 + this.stats.wave * 0.015)
          : this.chapterCfg.speedScale;
      const moveSpeed = baseSpeed * speedCap * freezeMoveMult;

      if (e.kind === "stalker") {
        if (frozen) {
          e.stalkerState = undefined;
        } else if (e.stalkerState) {
          e.stalkerState.timer -= dt;
          if (e.stalkerState.phase === "aim") {
            e.angle = e.stalkerState.angle;
            if (e.stalkerState.timer <= 0) {
              e.stalkerState.phase = "lunge";
              e.stalkerState.timer = 0.34;
              this.audio.play("dash", 1.25);
            }
          } else {
            e.x = Math.max(
              e.r + 14,
              Math.min(ARENA_WIDTH - e.r - 14, e.x + Math.cos(e.stalkerState.angle) * 560 * dt),
            );
            e.y = Math.max(
              e.r + 14,
              Math.min(ARENA_HEIGHT - e.r - 14, e.y + Math.sin(e.stalkerState.angle) * 560 * dt),
            );
            if (Math.random() < 0.65) {
              this.particles.push({
                x: e.x,
                y: e.y,
                vx: -Math.cos(e.stalkerState.angle) * 60,
                vy: -Math.sin(e.stalkerState.angle) * 60,
                life: 0.22,
                max: 0.22,
                color: this.c("danger"),
                size: 3.5,
              });
            }
            if (e.stalkerState.timer <= 0) {
              e.stalkerState = undefined;
              e.stalkerTimer = 2.8;
            }
          }
        } else {
          e.x += (ex / d) * moveSpeed * dt;
          e.y += (ey / d) * moveSpeed * dt;
          e.stalkerTimer = (e.stalkerTimer ?? 2.2) - dt;
          if (e.stalkerTimer <= 0 && d < 285 && d > 55) {
            const aimAngle = Math.atan2(ey, ex);
            e.stalkerState = {
              phase: "aim",
              timer: 1.0,
              angle: aimAngle,
              tx: Math.max(36, Math.min(ARENA_WIDTH - 36, e.x + Math.cos(aimAngle) * 235)),
              ty: Math.max(46, Math.min(ARENA_HEIGHT - 46, e.y + Math.sin(aimAngle) * 235)),
            };
          }
        }
      } else if (e.kind !== "drone" || d > 200) {
        e.x += (ex / d) * moveSpeed * dt;
        e.y += (ey / d) * moveSpeed * dt;
      }

      // Volatile Creeper fuse & explosion
      if (e.kind === "creeper" && !frozen) {
        if (e.fuse === undefined && d < 92) {
          e.fuse = 0.72;
        }
        if (e.fuse !== undefined) {
          e.fuse -= dt;
          if (e.fuse <= 0) {
            this.detonateCreeper(e, true);
            continue;
          }
        }
      }

      const dmgScale = Math.min(2.4, this.diffCfg.enemyScale);
      if (d < e.r + 16) {
        if (e.kind === "creeper") {
          this.detonateCreeper(e, true);
          continue;
        }
        this.hurt(
          (e.isFinal
            ? 34
            : e.kind === "boss"
              ? 26
              : e.kind === "aegis"
                ? 20
                : e.kind === "brute"
                  ? 18
                  : e.kind === "stalker"
                    ? 16
                    : 11) *
            (0.75 + dmgScale * 0.25),
        );
      }

      // Boss Telegraphed Red Danger Zones
      if (e.kind === "boss" && !frozen) {
        e.aoeTimer = (e.aoeTimer ?? 4.2) - dt;
        if (e.aoeTimer <= 0) {
          e.aoeTimer = e.isFinal ? 3.8 : 4.8;
          const zoneCount = e.isFinal ? 3 : 2;
          const zoneDmg = (e.isFinal ? 30 : 24) * (0.75 + dmgScale * 0.25);
          for (let z = 0; z < zoneCount; z++) {
            const spreadA = (z - (zoneCount - 1) / 2) * 1.1 + Math.random() * 0.6;
            const spreadDist = z === 0 ? 18 : 75 + Math.random() * 45;
            this.telegraphs.push({
              x: Math.max(60, Math.min(ARENA_WIDTH - 60, p.x + Math.cos(spreadA) * spreadDist)),
              y: Math.max(60, Math.min(ARENA_HEIGHT - 60, p.y + Math.sin(spreadA) * spreadDist)),
              r: e.isFinal ? 58 : 50,
              elapsed: 0,
              delay: 1.5,
              damage: zoneDmg,
            });
          }
        }

        // Wave 10 Final Boss Phase 2 Sweeping Laser (< 50% HP)
        if (e.isFinal && e.hp <= e.max * 0.5) {
          if (!e.laserState) {
            e.laserTimer = (e.laserTimer ?? 5.0) - dt;
            if (e.laserTimer <= 0) {
              const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
              e.laserState = {
                phase: "aim",
                angle: e.angle - dir * 0.55,
                timer: 1.1,
                sweepDir: dir,
              };
            }
          } else {
            e.laserState.timer -= dt;
            if (e.laserState.phase === "aim") {
              if (e.laserState.timer <= 0) {
                e.laserState.phase = "fire";
                e.laserState.timer = 2.0;
                this.audio.play("nova");
              }
            } else {
              e.laserState.angle += e.laserState.sweepDir * 0.65 * dt;
              const beamLen = 540;
              const bx = e.x + Math.cos(e.laserState.angle) * beamLen;
              const by = e.y + Math.sin(e.laserState.angle) * beamLen;
              if (pointToSegmentDistance(p.x, p.y, e.x, e.y, bx, by) < 22) {
                this.hurt(26 * (0.75 + dmgScale * 0.25));
              }
              if (Math.random() < 0.35) {
                const distSpark = 80 + Math.random() * 340;
                this.burst(
                  e.x + Math.cos(e.laserState.angle) * distSpark,
                  e.y + Math.sin(e.laserState.angle) * distSpark,
                  this.c("danger"),
                  1,
                );
              }
              if (e.laserState.timer <= 0) {
                e.laserState = undefined;
                e.laserTimer = 5.8;
              }
            }
          }
        }
      }

      const fireInterval = e.isFinal
        ? 2.4
        : e.kind === "boss"
          ? 3.0
          : trait === "crimson"
            ? 2.6
            : 3.2;
      if ((e.kind === "drone" || e.kind === "boss") && !frozen && e.timer > fireInterval) {
        e.timer = 0;
        const count = e.isFinal ? 12 : e.kind === "boss" ? 8 : trait === "crimson" ? 3 : 1;
        for (let j = 0; j < count; j++) {
          const a =
            e.kind === "boss"
              ? e.angle + (j * Math.PI * 2) / count
              : trait === "crimson"
                ? e.angle + (j - 1) * 0.24
                : e.angle;
          let style: BulletStyle = "hostile";
          let slow = false;
          let dmg = (14 + (this.chapter - 1) * 2) * (0.75 + dmgScale * 0.25);
          let bulletSpeed = 135;

          if (trait === "fire") {
            style = "fire";
            dmg += 3;
            bulletSpeed = 160;
          } else if (trait === "ice") {
            style = "ice";
            slow = true;
            bulletSpeed = 145;
          } else if (trait === "acid") {
            style = "acid";
          } else if (trait === "crimson") {
            style = j % 2 === 0 ? "fire" : "ice";
            slow = style === "ice";
            bulletSpeed = 165;
          }

          this.bullets.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * bulletSpeed,
            vy: Math.sin(a) * bulletSpeed,
            life: 5,
            hostile: true,
            style,
            damage: dmg,
            slow,
            hit: new Set(),
          });
        }
        if (trait === "acid" && e.kind === "boss") {
          this.spawnPuddle(e.x, e.y, 44);
        }
      }

      if (this.aura && d < 78 + this.aura * 10) {
        this.damageEnemy(e, dt * 28 * this.aura * this.damageBonus * overdriveDmgMult, {
          skipDirectionalSpark: true,
        });
      }
      if (this.evoStorm && this.orbitalActive && orbCount > 0 && d < 92) {
        e.stormSlow = 1.15;
        this.damageEnemy(e, dt * 34 * this.damageBonus * overdriveDmgMult, {
          skipDirectionalSpark: true,
        });
      }
    }

    // Update Telegraphed AoE zones
    for (const tz of this.telegraphs) {
      tz.elapsed += dt;
      if (tz.elapsed >= tz.delay) {
        this.audio.play("boom");
        this.shake = Math.max(this.shake, 9);
        this.burst(tz.x, tz.y, this.c("danger"), 28);
        this.shockwaves.push({
          x: tz.x,
          y: tz.y,
          r: 10,
          maxR: tz.r,
          life: 0.35,
          maxLife: 0.35,
          color: this.c("danger"),
          width: 4,
        });
        if (Math.hypot(p.x - tz.x, p.y - tz.y) < tz.r + 6) {
          this.hurt(tz.damage);
        }
      }
    }
    this.telegraphs = this.telegraphs.filter((tz) => tz.elapsed < tz.delay);

    for (const puddle of this.puddles) {
      puddle.life -= dt;
      if (Math.random() < 0.08) {
        this.particles.push({
          x: puddle.x + (Math.random() - 0.5) * puddle.r * 1.2,
          y: puddle.y + (Math.random() - 0.5) * puddle.r * 1.2,
          vx: (Math.random() - 0.5) * 14,
          vy: -18 - Math.random() * 14,
          life: 0.35,
          max: 0.35,
          color: this.c("toxic"),
          size: 3,
        });
      }
      if (Math.hypot(p.x - puddle.x, p.y - puddle.y) < puddle.r + 8 && this.acidTick <= 0) {
        this.acidTick = 0.65;
        this.hurt(9 * (0.75 + this.diffCfg.enemyScale * 0.25), true);
      }
    }
    this.puddles = this.puddles.filter((pd) => pd.life > 0);

    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.hostile) {
        if (Math.hypot(b.x - p.x, b.y - p.y) < 18) {
          if (b.slow) {
            this.slowTimer = 2.2;
            this.burst(p.x, p.y, this.c("ice"), 10);
          }
          this.hurt(b.damage);
          b.life = 0;
        }
      } else {
        if (
          this.supplyPod &&
          this.supplyPod.dropTimer <= 0 &&
          this.supplyPod.hp > 0 &&
          Math.hypot(b.x - this.supplyPod.x, b.y - this.supplyPod.y) < 24
        ) {
          this.supplyPod.hp--;
          this.directionalBurst(b.x, b.y, Math.atan2(-b.vy, -b.vx), this.c("gold"), 6);
          if (!this.piercing && !b.piercing) b.life = 0;
          if (this.supplyPod.hp <= 0) {
            this.openSupplyPod(this.supplyPod);
          }
          continue;
        }
        for (const e of this.enemies) {
          if (e.hp <= 0 || b.hit.has(e.id) || b.life <= 0) continue;
          if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + 5) {
            b.hit.add(e.id);
            const isPiercing = this.piercing || Boolean(b.piercing);
            const incomingFrom = Math.atan2(-b.vy, -b.vx);
            const blockedFront =
              e.kind === "aegis" && !isPiercing && isFrontShieldHit(e.angle, incomingFrom);
            const hitDamage = blockedFront ? b.damage * 0.5 : b.damage;
            if (blockedFront) {
              e.shieldFlash = 0.14;
              this.directionalBurst(
                e.x + Math.cos(e.angle) * (e.r + 3),
                e.y + Math.sin(e.angle) * (e.r + 3),
                e.angle,
                this.c("ice"),
                7,
              );
            }
            const directDamage = b.style === "rocket" ? hitDamage * this.titanBlastMult : hitDamage;
            this.damageEnemy(e, directDamage, {
              ...(b.guaranteedCrit ? { guaranteedCrit: true } : {}),
              ...(b.isWeapon ? { isWeapon: true } : {}),
              impactAngle: Math.atan2(b.vy, b.vx),
            });
            if (b.style === "flame" && e.hp > 0) {
              e.burnTimer = this.pyroBurnDur;
              e.burnDps = Math.max(e.burnDps ?? 0, hitDamage * 0.9);
            }
            if (b.style === "lightning") {
              let sourceX = e.x;
              let sourceY = e.y;
              const visited = new Set<number>([e.id]);
              const maxBounces = Math.max(0, this.valkyrieChainMax - 1);
              const arcDmg = hitDamage * 0.78 * this.valkyrieArcMult;
              for (let jump = 0; jump < maxBounces; jump++) {
                let nextTarget: Enemy | undefined;
                let bestDist = 215;
                for (const other of this.enemies) {
                  if (other.hp <= 0 || visited.has(other.id)) continue;
                  const dist = Math.hypot(other.x - sourceX, other.y - sourceY);
                  if (dist < bestDist) {
                    bestDist = dist;
                    nextTarget = other;
                  }
                }
                if (!nextTarget) break;
                visited.add(nextTarget.id);
                b.hit.add(nextTarget.id);
                this.lightningArcs.push({
                  x1: sourceX,
                  y1: sourceY,
                  x2: nextTarget.x,
                  y2: nextTarget.y,
                  life: 0.16,
                  maxLife: 0.16,
                });
                this.damageEnemy(nextTarget, arcDmg, { skipDirectionalSpark: true });
                this.burst(nextTarget.x, nextTarget.y, this.c("ice"), 4);
                sourceX = nextTarget.x;
                sourceY = nextTarget.y;
              }
            }
            if (b.style === "rocket") {
              const blastR = this.titanRadius;
              const splashDmg = hitDamage * 0.85 * this.titanBlastMult;
              this.audio.play("boom");
              this.shake = Math.max(this.shake, 4.5);
              this.burst(b.x, b.y, this.c("violet"), 16);
              this.burst(b.x, b.y, this.c("gold"), 8);
              this.shockwaves.push({
                x: b.x,
                y: b.y,
                r: 10,
                maxR: blastR,
                life: 0.32,
                maxLife: 0.32,
                color: this.c("violet"),
                width: 4.5,
              });
              for (const other of this.enemies) {
                if (other.id === e.id || other.hp <= 0) continue;
                if (Math.hypot(other.x - b.x, other.y - b.y) <= blastR + other.r) {
                  b.hit.add(other.id);
                  this.damageEnemy(other, splashDmg, { skipDirectionalSpark: true });
                }
              }
            }
            if (!isPiercing) b.life = 0;
          }
        }
      }
    }

    this.enemies = this.enemies.filter((e) => e.hp > 0);
    this.bullets = this.bullets.filter((b) => b.life > 0);

    const boss = this.enemies.find((e) => e.isFinal) ?? this.enemies.find((e) => e.kind === "boss");
    this.stats.bossHp = boss?.hp ?? 0;
    this.stats.bossMax = boss?.max ?? 0;
    this.stats.bossKind = boss
      ? boss.isFinal
        ? "final"
        : this.mode === "endless"
          ? "endless"
          : "mini"
      : null;

    const magnet = this.magnetTimer > 0 ? 1500 : magnetRangeForLevel(this.save.meta.magnet);
    const pullSpeed = this.magnetTimer > 0 ? 520 : 260;
    this.loot = this.loot.filter((l) => {
      const lx = p.x - l.x,
        ly = p.y - l.y,
        d = Math.hypot(lx, ly);
      if (d < magnet) {
        l.x += (lx / Math.max(1, d)) * pullSpeed * dt;
        l.y += (ly / Math.max(1, d)) * pullSpeed * dt;
      }
      if (d < 22) {
        if (l.gold) {
          this.stats.gold += l.amount;
          this.audio.play("coin");
        } else {
          this.xpExact += l.amount * this.xpMult;
          this.stats.xp = Math.floor(this.xpExact);
        }
        return false;
      }
      return true;
    });
    if (this.loot.length > 200) this.loot.splice(0, this.loot.length - 200);

    if (this.xpExact >= this.stats.xpMax && !this.dead && this.victoryDelay <= 0) {
      this.xpExact -= this.stats.xpMax;
      this.stats.xp = Math.floor(this.xpExact);
      this.stats.level++;
      this.stats.xpMax = Math.round(this.stats.xpMax * 1.35);
      this.paused = true;
      this.joy = null;
      this.audio.play("level");
      this.onStats({ ...this.stats });
      this.onLevel();
    }

    for (const sw of this.shockwaves) {
      sw.life -= rawDt;
      const prog = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.r = sw.maxR * prog;
    }
    this.shockwaves = this.shockwaves.filter((sw) => sw.life > 0);

    for (const arc of this.lightningArcs) {
      arc.life -= rawDt;
    }
    this.lightningArcs = this.lightningArcs.filter((a) => a.life > 0);

    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
    }
    this.particles = this.particles.filter((q) => q.life > 0);

    for (const t of this.texts) {
      t.y -= dt * 26;
      t.life -= dt;
    }
    this.texts = this.texts.filter((t) => t.life > 0);

    for (const m of this.motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.phase += dt * 3;
      if (m.x < 16) m.x = ARENA_WIDTH - 16;
      else if (m.x > ARENA_WIDTH - 16) m.x = 16;
      if (m.y < 16) m.y = ARENA_HEIGHT - 16;
      else if (m.y > ARENA_HEIGHT - 16) m.y = 16;
    }

    this.report -= rawDt;
    if (this.report <= 0) {
      this.onStats({ ...this.stats });
      this.report = 0.08;
    }
  }

  private path(points: number[][], fill: string, stroke?: string) {
    const c = this.ctx;
    c.beginPath();
    points.forEach(([x = 0, y = 0], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 1;
      c.stroke();
    }
  }

  private createGlowSprite(color: string, radius: number): HTMLCanvasElement {
    const size = radius * 2;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const gctx = canvas.getContext("2d");
    if (gctx) {
      const grad = gctx.createRadialGradient(radius, radius, 1, radius, radius, radius);
      grad.addColorStop(0, color);
      grad.addColorStop(0.45, color);
      grad.addColorStop(1, "transparent");
      gctx.globalAlpha = 0.85;
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, size, size);
    }
    return canvas;
  }

  private createMistSprite(color: string): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 90;
    const mctx = canvas.getContext("2d");
    if (mctx) {
      mctx.save();
      mctx.scale(2.2, 1);
      const grad = mctx.createRadialGradient(45, 45, 4, 45, 45, 44);
      grad.addColorStop(0, color);
      grad.addColorStop(0.55, color);
      grad.addColorStop(1, "transparent");
      mctx.globalAlpha = 0.3;
      mctx.fillStyle = grad;
      mctx.fillRect(0, 0, 92, 90);
      mctx.restore();
    }
    return canvas;
  }

  private initCachedSprites() {
    const accent = this.c("floor-accent");
    this.accentGlowSprite = this.createGlowSprite(accent, 22);
    if (this.mode !== "endless" && this.chapter === 5) {
      this.hiveCoreGlowSprite = this.createGlowSprite(this.c("crimson"), 20);
    }
    if (this.mode !== "endless" && this.chapter === 3) {
      this.mistSprite = this.createMistSprite(this.c("ice"));
    }
  }

  private initAmbientMotes() {
    const rng = createRng(this.mode === "endless" ? 999 : this.chapter * 137);
    const count = 20;
    const isCryo = this.mode !== "endless" && this.chapter === 3;
    const isMagma = this.mode !== "endless" && this.chapter === 2;
    const isSwamp = this.mode !== "endless" && this.chapter === 4;
    const isHive = this.mode !== "endless" && this.chapter === 5;
    const isEndless = this.mode === "endless";

    const color = isEndless
      ? this.c("gold")
      : isMagma
        ? this.c("magma")
        : isCryo
          ? this.c("ice")
          : isSwamp
            ? this.c("toxic")
            : isHive
              ? this.c("crimson")
              : this.c("energy");

    this.motes = [];
    for (let i = 0; i < count; i++) {
      this.motes.push({
        x: 24 + rng() * (ARENA_WIDTH - 48),
        y: 24 + rng() * (ARENA_HEIGHT - 48),
        vx: isCryo ? 12 + rng() * 14 : (rng() - 0.5) * 14,
        vy: isMagma || isSwamp ? -(16 + rng() * 20) : isCryo ? 18 + rng() * 18 : (rng() - 0.5) * 12,
        size: isCryo ? 2 + rng() * 2.5 : isSwamp ? 2.5 + rng() * 3 : 1.8 + rng() * 2.2,
        alpha: 0.25 + rng() * 0.4,
        phase: rng() * Math.PI * 2,
        color: isMagma && i % 3 === 0 ? this.c("gold") : color,
      });
    }
  }

  private paintTechFloor(c: CanvasRenderingContext2D) {
    const rng = createRng(101);
    const accent = this.c("floor-accent");
    this.beacons = [];

    // Asymmetric modular armored hull plates
    const colWidths = [120, 160, 160, 160, 120];
    let curX = 0;
    for (let col = 0; col < colWidths.length; col++) {
      const w = colWidths[col] ?? 144;
      let curY = 0;
      while (curY < ARENA_HEIGHT) {
        const h = Math.min(ARENA_HEIGHT - curY, col === 2 ? 110 : 88 + Math.floor(rng() * 3) * 44);
        if (rng() > 0.45) {
          c.fillStyle = this.c("metal-dark");
          c.globalAlpha = 0.35;
          c.fillRect(curX + 3, curY + 3, w - 6, h - 6);
          c.globalAlpha = 1;
        }
        c.strokeStyle = this.c("deck-line");
        c.lineWidth = 2;
        c.strokeRect(curX + 2, curY + 2, w - 4, h - 4);
        c.fillStyle = this.c("metal");
        c.fillRect(curX + 7, curY + 7, 3, 3);
        c.fillRect(curX + w - 10, curY + 7, 3, 3);
        c.fillRect(curX + 7, curY + h - 10, 3, 3);
        c.fillRect(curX + w - 10, curY + h - 10, 3, 3);
        curY += h;
      }
      curX += w;
    }

    // Sub-floor recessed power cable conduits
    for (const cx of [145, 575]) {
      c.fillStyle = this.c("ink");
      c.fillRect(cx - 10, 24, 20, ARENA_HEIGHT - 48);
      c.strokeStyle = accent;
      c.globalAlpha = 0.3;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(cx - 3, 24);
      c.lineTo(cx - 3, ARENA_HEIGHT - 24);
      c.moveTo(cx + 3, 24);
      c.lineTo(cx + 3, ARENA_HEIGHT - 24);
      c.stroke();
      c.globalAlpha = 1;
      c.fillStyle = this.c("metal-dark");
      for (let gy = 48; gy < ARENA_HEIGHT - 48; gy += 32) {
        c.fillRect(cx - 11, gy, 22, 6);
      }
    }

    // Horizontal tactical hazard corridor stripes
    for (const hy of [220, 880]) {
      c.fillStyle = this.c("gold");
      c.globalAlpha = 0.16;
      for (let sx = 32; sx < ARENA_WIDTH - 48; sx += 24) {
        c.beginPath();
        c.moveTo(sx, hy);
        c.lineTo(sx + 10, hy);
        c.lineTo(sx + 2, hy + 12);
        c.lineTo(sx - 8, hy + 12);
        c.closePath();
        c.fill();
      }
      c.globalAlpha = 1;
    }

    // Blast scorch marks & battle damage debris
    for (let i = 0; i < 6; i++) {
      const sx = 90 + rng() * (ARENA_WIDTH - 180);
      const sy = 100 + rng() * (ARENA_HEIGHT - 200);
      const sr = 18 + rng() * 22;
      const grad = c.createRadialGradient(sx, sy, 2, sx, sy, sr);
      grad.addColorStop(0, this.c("ink"));
      grad.addColorStop(1, "transparent");
      c.globalAlpha = 0.55;
      c.fillStyle = grad;
      c.beginPath();
      c.arc(sx, sy, sr, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 0.6;
      c.strokeStyle = this.c("metal-light");
      c.lineWidth = 1;
      for (let k = 0; k < 3; k++) {
        const ang = rng() * Math.PI * 2;
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx + Math.cos(ang) * sr * 0.9, sy + Math.sin(ang) * sr * 0.9);
        c.stroke();
      }
      c.globalAlpha = 1;
    }

    // Warning beacons positions for live blinking
    for (const [bx, by, phase] of [
      [34, 34, 0],
      [ARENA_WIDTH - 34, 34, 1.5],
      [34, 550, 0.8],
      [ARENA_WIDTH - 34, 550, 2.3],
      [34, ARENA_HEIGHT - 34, 1.5],
      [ARENA_WIDTH - 34, ARENA_HEIGHT - 34, 0],
    ] as const) {
      this.beacons.push({ x: bx, y: by, phase });
    }
  }

  private paintMagmaFloor(c: CanvasRenderingContext2D) {
    const rng = createRng(202);
    this.pulsePaths = [];

    // Jittered basalt stone slabs (no square grid!)
    const cols = 8;
    const rows = 12;
    const cw = ARENA_WIDTH / cols;
    const ch = ARENA_HEIGHT / rows;
    const pts: Array<Array<[number, number]>> = [];
    for (let r = 0; r <= rows; r++) {
      const rowPts: Array<[number, number]> = [];
      for (let col = 0; col <= cols; col++) {
        const jitterX = col === 0 || col === cols ? 0 : (rng() - 0.5) * cw * 0.46;
        const jitterY = r === 0 || r === rows ? 0 : (rng() - 0.5) * ch * 0.46;
        rowPts.push([col * cw + jitterX, r * ch + jitterY]);
      }
      pts.push(rowPts);
    }

    for (let r = 0; r < rows; r++) {
      const rowA = pts[r];
      const rowB = pts[r + 1];
      if (!rowA || !rowB) continue;
      for (let col = 0; col < cols; col++) {
        const p1 = rowA[col];
        const p2 = rowA[col + 1];
        const p3 = rowB[col + 1];
        const p4 = rowB[col];
        if (!p1 || !p2 || !p3 || !p4) continue;
        c.beginPath();
        c.moveTo(p1[0], p1[1]);
        c.lineTo(p2[0], p2[1]);
        c.lineTo(p3[0], p3[1]);
        c.lineTo(p4[0], p4[1]);
        c.closePath();
        c.fillStyle = rng() > 0.5 ? this.c("metal-dark") : this.c("deck");
        c.globalAlpha = 0.25 + rng() * 0.45;
        c.fill();
        c.globalAlpha = 0.85;
        c.strokeStyle = this.c("ink");
        c.lineWidth = 2.5;
        c.stroke();
        c.globalAlpha = 1;
      }
    }

    // Glowing jagged magma fissures with cached Path2D for pulse animation
    const fissureY = [145, 430, 680, 955];
    for (const baseY of fissureY) {
      const path = new Path2D();
      let fx = 28;
      let fy = baseY + (rng() - 0.5) * 35;
      path.moveTo(fx, fy);
      while (fx < ARENA_WIDTH - 40) {
        fx += 34 + rng() * 38;
        fy += (rng() - 0.5) * 44;
        path.lineTo(Math.min(ARENA_WIDTH - 24, fx), fy);
      }
      this.pulsePaths.push(path);

      c.save();
      c.lineCap = "round";
      c.lineJoin = "round";
      c.strokeStyle = this.c("ink");
      c.lineWidth = 9;
      c.stroke(path);
      c.strokeStyle = this.c("magma");
      c.globalAlpha = 0.55;
      c.lineWidth = 5;
      c.stroke(path);
      c.strokeStyle = this.c("gold");
      c.globalAlpha = 0.8;
      c.lineWidth = 1.8;
      c.stroke(path);
      c.restore();
    }

    // Diagonal mine rail tracks with sleepers
    const drawRail = (x1: number, y1: number, x2: number, y2: number) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      const nx = -dy / len;
      const ny = dx / len;
      const steps = Math.floor(len / 20);
      c.strokeStyle = this.c("metal-dark");
      c.lineWidth = 5;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const cx = x1 + dx * t;
        const cy = y1 + dy * t;
        c.beginPath();
        c.moveTo(cx - nx * 16, cy - ny * 16);
        c.lineTo(cx + nx * 16, cy + ny * 16);
        c.stroke();
      }
      c.strokeStyle = this.c("metal-light");
      c.lineWidth = 2.5;
      for (const offset of [-11, 11]) {
        c.beginPath();
        c.moveTo(x1 + nx * offset, y1 + ny * offset);
        c.lineTo(x2 + nx * offset, y2 + ny * offset);
        c.stroke();
      }
    };

    drawRail(44, 180, 320, 30);
    drawRail(410, 1070, 680, 910);
  }

  private paintCryoFloor(c: CanvasRenderingContext2D) {
    const rng = createRng(303);
    const ice = this.c("ice");

    // Deep under-floor coolant pipes beneath frosted glass panels
    c.save();
    for (const px of [125, 360, 595]) {
      c.strokeStyle = this.c("metal");
      c.lineWidth = 14;
      c.globalAlpha = 0.35;
      c.beginPath();
      c.moveTo(px, 24);
      c.lineTo(px, ARENA_HEIGHT - 24);
      c.stroke();
      c.strokeStyle = ice;
      c.lineWidth = 4;
      c.globalAlpha = 0.25;
      c.stroke();
    }
    c.restore();

    // Frosted translucent cryo glass bays
    const bays = [
      [44, 52, 290, 210],
      [386, 52, 290, 210],
      [44, 380, 632, 340],
      [44, 838, 290, 210],
      [386, 838, 290, 210],
    ] as const;

    for (const [bx, by, bw, bh] of bays) {
      c.fillStyle = ice;
      c.globalAlpha = 0.08;
      c.fillRect(bx, by, bw, bh);
      c.globalAlpha = 0.35;
      c.strokeStyle = ice;
      c.lineWidth = 2;
      c.strokeRect(bx, by, bw, bh);
      // Frost sheen diagonal highlight
      c.fillStyle = this.c("text");
      c.globalAlpha = 0.06;
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(bx + bw * 0.45, by);
      c.lineTo(bx, by + bh * 0.45);
      c.closePath();
      c.fill();
      c.globalAlpha = 1;
    }

    // Sharp glacial crack networks
    for (let i = 0; i < 14; i++) {
      let cx = 60 + rng() * (ARENA_WIDTH - 120);
      let cy = 60 + rng() * (ARENA_HEIGHT - 120);
      c.strokeStyle = i % 2 === 0 ? this.c("text") : ice;
      c.globalAlpha = 0.26 + rng() * 0.22;
      c.lineWidth = 1.2 + rng() * 1.1;
      c.beginPath();
      c.moveTo(cx, cy);
      const segs = 3 + Math.floor(rng() * 4);
      for (let s = 0; s < segs; s++) {
        cx += (rng() - 0.5) * 90;
        cy += (rng() - 0.5) * 90;
        c.lineTo(cx, cy);
      }
      c.stroke();
    }
    c.globalAlpha = 1;

    // Etched 6-point frost crystal rosettes
    for (const [rx, ry, rad] of [
      [96, 155, 22],
      [624, 155, 22],
      [96, 945, 22],
      [624, 945, 22],
    ] as const) {
      c.strokeStyle = ice;
      c.globalAlpha = 0.35;
      c.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        c.beginPath();
        c.moveTo(rx - Math.cos(a) * rad, ry - Math.sin(a) * rad);
        c.lineTo(rx + Math.cos(a) * rad, ry + Math.sin(a) * rad);
        c.stroke();
      }
      c.globalAlpha = 1;
    }
  }

  private paintSwampFloor(c: CanvasRenderingContext2D) {
    const rng = createRng(404);
    const toxic = this.c("toxic");

    // Organic curved mud & moss islands (zero grid!)
    for (let i = 0; i < 16; i++) {
      const cx = 50 + rng() * (ARENA_WIDTH - 100);
      const cy = 50 + rng() * (ARENA_HEIGHT - 100);
      const rx = 38 + rng() * 64;
      const ry = 28 + rng() * 52;
      c.beginPath();
      const lobes = 10;
      for (let j = 0; j <= lobes; j++) {
        const a = (j / lobes) * Math.PI * 2;
        const wave = 0.8 + rng() * 0.35;
        const px = cx + Math.cos(a) * rx * wave;
        const py = cy + Math.sin(a) * ry * wave;
        if (j === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.closePath();
      c.fillStyle = i % 3 === 0 ? this.c("metal-dark") : this.c("deck-line");
      c.globalAlpha = 0.35;
      c.fill();
      c.strokeStyle = toxic;
      c.globalAlpha = 0.14;
      c.lineWidth = 2;
      c.stroke();
    }
    c.globalAlpha = 1;

    // Decorative muted bio-sludge pools (subtle so gameplay puddles stand out clearly)
    for (const [px, py, pr] of [
      [115, 225, 44],
      [605, 470, 50],
      [110, 660, 42],
      [590, 930, 48],
    ] as const) {
      const grad = c.createRadialGradient(px, py, 6, px, py, pr);
      grad.addColorStop(0, toxic);
      grad.addColorStop(0.7, this.c("deck-line"));
      grad.addColorStop(1, "transparent");
      c.globalAlpha = 0.24;
      c.fillStyle = grad;
      c.beginPath();
      c.arc(px, py, pr, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 0.22;
      c.strokeStyle = toxic;
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(px, py, pr * 0.82, 0, Math.PI * 2);
      c.stroke();
    }
    c.globalAlpha = 1;

    // Leaking corroded bio-pipes protruding from walls
    for (const [x1, y1, x2, y2] of [
      [18, 225, 86, 225],
      [ARENA_WIDTH - 18, 470, ARENA_WIDTH - 96, 470],
      [18, 660, 82, 660],
      [ARENA_WIDTH - 18, 930, ARENA_WIDTH - 88, 930],
    ] as const) {
      c.strokeStyle = this.c("metal");
      c.lineWidth = 12;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
      c.strokeStyle = this.c("metal-dark");
      c.lineWidth = 4;
      c.stroke();
    }

    // Bioluminescent mutant mushroom clusters
    for (let i = 0; i < 12; i++) {
      const mx = 65 + rng() * (ARENA_WIDTH - 130);
      const my = 65 + rng() * (ARENA_HEIGHT - 130);
      for (let k = 0; k < 3; k++) {
        c.fillStyle = toxic;
        c.globalAlpha = 0.38;
        c.beginPath();
        c.arc(mx + (k - 1) * 7, my + (k % 2) * 5, 3.5 + rng() * 3, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  private paintHiveFloor(c: CanvasRenderingContext2D) {
    const rng = createRng(505);
    const crimson = this.c("crimson");
    this.pulsePaths = [];

    // Organic chitin hex-cell carapace texture
    const hexR = 46;
    const dx = hexR * 1.5;
    const dy = hexR * Math.sqrt(3);
    for (let col = -1; col <= Math.ceil(ARENA_WIDTH / dx) + 1; col++) {
      for (let row = -1; row <= Math.ceil(ARENA_HEIGHT / dy) + 1; row++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
        c.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          const vx = cx + Math.cos(a) * (hexR - 3);
          const vy = cy + Math.sin(a) * (hexR - 3);
          if (k === 0) c.moveTo(vx, vy);
          else c.lineTo(vx, vy);
        }
        c.closePath();
        c.fillStyle = rng() > 0.5 ? this.c("metal-dark") : this.c("deck");
        c.globalAlpha = 0.25 + rng() * 0.35;
        c.fill();
        c.strokeStyle = this.c("deck-line");
        c.globalAlpha = 0.65;
        c.lineWidth = 2;
        c.stroke();
      }
    }
    c.globalAlpha = 1;

    // Radiating biomechanical artery / vein network cached as Path2D for heartbeat pulse
    for (let a = 0; a < 10; a++) {
      const ang = (a / 10) * Math.PI * 2 + 0.12;
      const vein = new Path2D();
      const ctrlX = 360 + Math.cos(ang + (a % 2 === 0 ? 0.35 : -0.35)) * 190;
      const ctrlY = 550 + Math.sin(ang + (a % 2 === 0 ? 0.35 : -0.35)) * 250;
      const endX = 360 + Math.cos(ang) * 355;
      const endY = 550 + Math.sin(ang) * 520;
      vein.moveTo(360, 550);
      vein.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      this.pulsePaths.push(vein);

      c.strokeStyle = this.c("ink");
      c.lineWidth = 8;
      c.stroke(vein);
      c.strokeStyle = crimson;
      c.globalAlpha = 0.42;
      c.lineWidth = 3.5;
      c.stroke(vein);
      c.globalAlpha = 1;
    }

    // Organic spore nodes along hive floor
    for (let i = 0; i < 16; i++) {
      const sx = 60 + rng() * (ARENA_WIDTH - 120);
      const sy = 60 + rng() * (ARENA_HEIGHT - 120);
      c.fillStyle = this.c("ink");
      c.beginPath();
      c.arc(sx, sy, 6 + rng() * 5, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = crimson;
      c.globalAlpha = 0.45;
      c.lineWidth = 1.5;
      c.stroke();
      c.globalAlpha = 1;
    }
  }

  private paintEndlessFloor(c: CanvasRenderingContext2D) {
    const rng = createRng(999);
    const gold = this.c("gold");

    // Subtle void stardust + astral coordinate circles
    for (let i = 0; i < 85; i++) {
      const sx = 24 + rng() * (ARENA_WIDTH - 48);
      const sy = 24 + rng() * (ARENA_HEIGHT - 48);
      c.fillStyle = i % 4 === 0 ? gold : this.c("ice");
      c.globalAlpha = 0.16 + rng() * 0.32;
      const s = rng() > 0.7 ? 2.5 : 1.5;
      c.fillRect(sx, sy, s, s);
    }

    c.strokeStyle = gold;
    c.lineWidth = 2;
    c.globalAlpha = 0.2;
    for (let r = 165; r <= 435; r += 90) {
      c.beginPath();
      c.arc(360, 550, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.globalAlpha = 0.16;
    c.strokeStyle = this.c("ice");
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const px = 360 + Math.cos(a) * 255;
      const py = 550 + Math.sin(a) * 255;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.stroke();
    c.globalAlpha = 1;
  }

  private paintFloor() {
    const c = this.floor.getContext("2d");
    if (!c) return;
    c.fillStyle = this.c("deck");
    c.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    const accent = this.c("floor-accent");
    if (this.mode === "endless") {
      this.paintEndlessFloor(c);
    } else if (this.chapter === 2) {
      this.paintMagmaFloor(c);
    } else if (this.chapter === 3) {
      this.paintCryoFloor(c);
    } else if (this.chapter === 4) {
      this.paintSwampFloor(c);
    } else if (this.chapter === 5) {
      this.paintHiveFloor(c);
    } else {
      this.paintTechFloor(c);
    }

    // Outer arena containment frame
    c.strokeStyle = this.c("metal");
    c.lineWidth = 14;
    c.strokeRect(10, 10, ARENA_WIDTH - 20, ARENA_HEIGHT - 20);

    c.strokeStyle = accent;
    c.lineWidth = 2;
    for (let x = 30; x < ARENA_WIDTH - 30; x += 36) {
      c.beginPath();
      c.moveTo(x, 18);
      c.lineTo(x + 12, 30);
      c.stroke();
      c.beginPath();
      c.moveTo(x, ARENA_HEIGHT - 18);
      c.lineTo(x + 12, ARENA_HEIGHT - 30);
      c.stroke();
    }

    for (let y = 90; y < ARENA_HEIGHT - 50; y += 180) {
      c.shadowBlur = 12;
      c.shadowColor = accent;
      c.fillStyle = accent;
      c.fillRect(15, y, 4, 38);
      c.fillRect(ARENA_WIDTH - 19, y, 4, 38);
      c.shadowBlur = 0;
    }

    // Central sector ring & watermark
    c.strokeStyle = this.c("deck-line");
    c.lineWidth = 2;
    c.beginPath();
    c.arc(360, 550, 120, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(360, 550, 105, 0, Math.PI * 2);
    c.stroke();

    c.font = "bold 22px monospace";
    c.fillStyle = accent;
    c.globalAlpha = 0.28;
    c.textAlign = "center";
    c.fillText(this.floorTag.split("//")[0]?.trim() ?? "SECTOR 07", 360, 546);
    c.font = "12px monospace";
    c.fillText(this.floorTag.split("//")[1]?.trim() ?? "CONTAINMENT ZONE", 360, 572);
    c.globalAlpha = 1;
  }

  private hero() {
    const c = this.ctx,
      p = this.player;
    const trimColor =
      this.knightClass === "vanguard"
        ? this.c("gold")
        : this.knightClass === "spectre" || this.knightClass === "valkyrie"
          ? this.c("ice")
          : this.knightClass === "pyro"
            ? this.c("magma")
            : this.knightClass === "titan"
              ? this.c("violet")
              : this.c("energy");
    c.save();
    c.translate(p.x, p.y);
    if (this.knightClass === "titan") {
      c.scale(1.14, 1.14);
    }
    c.shadowColor = this.c("ink");
    c.shadowBlur = 8;
    c.fillStyle = this.c("ink");
    c.beginPath();
    c.ellipse(0, 7, 21, 13, 0, 0, Math.PI * 2);
    c.fill();
    c.shadowBlur = 0;
    if (p.hurt > 0 && Math.floor(p.hurt * 16) % 2 === 0) c.globalAlpha = 0.55;

    // Class-specific back gear (wings / fuel tanks / rocket pods)
    if (this.knightClass === "valkyrie") {
      const wingPulse = Math.sin(this.time * 6) * 2.5;
      c.save();
      for (const side of [-1, 1]) {
        c.globalAlpha = 0.42;
        this.path(
          [
            [side * 8, -7],
            [side * (31 + wingPulse), -24],
            [side * (26 + wingPulse * 0.6), -6],
            [side * (20 + wingPulse * 0.4), 5],
            [side * 9, 3],
          ],
          this.c("ice"),
          this.c("gold"),
        );
        c.globalAlpha = 0.9;
        c.strokeStyle = this.c("gold");
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(side * 8, -5);
        c.lineTo(side * (27 + wingPulse), -19);
        c.stroke();
      }
      c.restore();
    } else if (this.knightClass === "pyro") {
      for (const side of [-1, 1]) {
        c.fillStyle = this.c("metal-dark");
        c.strokeStyle = this.c("magma");
        c.lineWidth = 1.5;
        c.fillRect(side * 12 - 4, -18, 8, 17);
        c.strokeRect(side * 12 - 4, -18, 8, 17);
        c.fillStyle = this.c("magma");
        c.fillRect(side * 12 - 3, -15, 6, 3);
      }
    } else if (this.knightClass === "titan") {
      for (const side of [-1, 1]) {
        c.fillStyle = this.c("metal-dark");
        c.strokeStyle = this.c("violet");
        c.lineWidth = 1.6;
        c.fillRect(side * 17 - 5, -19, 10, 15);
        c.strokeRect(side * 17 - 5, -19, 10, 15);
        c.fillStyle = this.c("violet");
        c.fillRect(side * 17 - 3, -21, 2, 3);
        c.fillRect(side * 17 + 1, -21, 2, 3);
      }
    }

    const leg = Math.sin(p.step) * 4;
    this.path(
      [
        [-11, 8],
        [-3, 8],
        [-2, 22 + leg],
        [-12, 22 + leg],
        [-14, 18 + leg],
      ],
      this.c("metal-dark"),
      this.c("metal"),
    );
    this.path(
      [
        [3, 8],
        [11, 8],
        [14, 18 - leg],
        [12, 22 - leg],
        [2, 22 - leg],
      ],
      this.c("metal-dark"),
      this.c("metal"),
    );
    this.path(
      [
        [-14, -12],
        [-20, -7],
        [-18, 6],
        [-11, 9],
        [11, 9],
        [18, 6],
        [20, -7],
        [14, -12],
      ],
      this.c("metal"),
      this.knightClass === "sentinel" ? this.c("metal-light") : trimColor,
    );
    this.path(
      [
        [-9, -14],
        [9, -14],
        [12, -4],
        [8, 11],
        [-8, 11],
        [-12, -4],
      ],
      this.c("metal-dark"),
      this.c("metal-light"),
    );
    this.path(
      [
        [-6, -10],
        [6, -10],
        [8, 1],
        [0, 7],
        [-8, 1],
      ],
      this.knightClass === "valkyrie" ? this.c("gold") : this.c("metal"),
      this.knightClass === "sentinel" ? this.c("metal-light") : trimColor,
    );
    this.path(
      [
        [-18, -9],
        [-12, -13],
        [-9, -4],
        [-17, 0],
      ],
      this.knightClass === "valkyrie" ? this.c("gold") : this.c("metal-light"),
    );
    this.path(
      [
        [18, -9],
        [12, -13],
        [9, -4],
        [17, 0],
      ],
      this.knightClass === "valkyrie" ? this.c("gold") : this.c("metal-light"),
    );
    this.path(
      [
        [-8, -16],
        [-4, -21],
        [4, -21],
        [8, -16],
        [7, -5],
        [0, -1],
        [-7, -5],
      ],
      this.c("metal-dark"),
      this.knightClass === "sentinel" ? this.c("metal-light") : trimColor,
    );
    const visorColor = this.slowTimer > 0 ? this.c("ice") : trimColor;
    c.shadowColor = visorColor;
    c.shadowBlur = 10;
    this.path(
      [
        [-6, -13],
        [0, -10],
        [6, -13],
        [5, -8],
        [0, -6],
        [-5, -8],
      ],
      visorColor,
    );
    c.shadowBlur = 0;
    c.save();
    c.rotate(p.aim);
    this.path(
      [
        [3, -5],
        [17, -7],
        [23, -5],
        [23, 5],
        [17, 7],
        [3, 5],
      ],
      this.c("metal-dark"),
      this.c("metal-light"),
    );
    c.fillStyle = this.c("metal-light");
    if (this.knightClass === "spectre") {
      c.fillRect(18, -3, 24, 6);
      c.fillStyle = trimColor;
      c.fillRect(22, -1, 20, 2);
    } else if (this.knightClass === "vanguard") {
      c.fillRect(17, -7, 14, 14);
      c.fillStyle = trimColor;
      c.fillRect(23, -5, 8, 2);
      c.fillRect(23, 3, 8, 2);
    } else if (this.knightClass === "pyro") {
      c.fillRect(17, -6, 17, 4);
      c.fillRect(17, 2, 17, 4);
      c.fillStyle = trimColor;
      c.fillRect(32, -5, 4, 2);
      c.fillRect(32, 3, 4, 2);
      c.fillStyle = this.c("gold");
      c.beginPath();
      c.arc(38, 0, 3.2 + Math.sin(this.time * 24) * 0.8, 0, Math.PI * 2);
      c.fill();
    } else if (this.knightClass === "valkyrie") {
      c.fillStyle = this.c("gold");
      c.fillRect(16, -2, 12, 4);
      c.fillStyle = trimColor;
      c.shadowColor = trimColor;
      c.shadowBlur = 8;
      this.path(
        [
          [26, -4],
          [43, 0],
          [26, 4],
        ],
        trimColor,
      );
      c.shadowBlur = 0;
    } else if (this.knightClass === "titan") {
      c.fillStyle = this.c("metal");
      c.fillRect(15, -8, 18, 6);
      c.fillRect(15, 2, 18, 6);
      c.fillStyle = trimColor;
      c.fillRect(28, -7, 6, 4);
      c.fillRect(28, 3, 6, 4);
    } else {
      c.fillRect(18, -6, 17, 3);
      c.fillRect(18, 3, 17, 3);
      c.fillStyle = trimColor;
      c.fillRect(25, -5, 11, 1);
      c.fillRect(25, 4, 11, 1);
    }
    c.restore();
    if (this.slowTimer > 0) {
      c.strokeStyle = this.c("ice");
      c.lineWidth = 2;
      c.globalAlpha = 0.6;
      c.beginPath();
      c.arc(0, 0, 26, 0, Math.PI * 2);
      c.stroke();
    }
    if (this.overdriveTimer > 0) {
      c.strokeStyle = this.c("gold");
      c.lineWidth = 2.5;
      c.globalAlpha = 0.55 + 0.35 * Math.sin(this.time * 12);
      c.beginPath();
      c.arc(0, 0, 31, 0, Math.PI * 2);
      c.stroke();
    }
    if (this.dashInvuln > 0) {
      c.strokeStyle = this.c("ice");
      c.lineWidth = 3;
      c.globalAlpha = 0.8;
      c.beginPath();
      c.arc(0, 0, 29, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }

  private monster(e: Enemy) {
    const c = this.ctx;
    const chGlow = this.enemyAccentColor(e);
    const trait = this.effectiveTrait(e);
    c.save();
    c.translate(e.x, e.y);
    c.rotate(e.angle + Math.PI / 2);
    c.shadowColor = this.c("ink");
    c.shadowBlur = 6;
    c.fillStyle = this.c("ink");
    c.beginPath();
    c.ellipse(0, 4, e.r, e.r * 0.7, 0, 0, Math.PI * 2);
    c.fill();
    c.shadowBlur = 0;
    if (e.flash > 0) c.globalAlpha = 0.6;

    if (e.elite) {
      c.strokeStyle = this.c("gold");
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(0, 0, e.r + 3, 0, Math.PI * 2);
      c.stroke();
    }

    if (e.kind === "swarm") {
      c.strokeStyle = this.c("metal-light");
      c.lineWidth = 2;
      for (let j = 0; j < 3; j++)
        for (const side of [-1, 1]) {
          const s = Math.sin(this.time * 15 + j * 2) * 4;
          c.beginPath();
          c.moveTo(side * 6, j * 7 - 8);
          c.lineTo(side * (16 + s), j * 7 - 13);
          c.lineTo(side * (19 + s), j * 7 - 4);
          c.stroke();
        }
      this.path(
        [
          [0, -19],
          [-5, -12],
          [-9, -7],
          [-8, 7],
          [-4, 14],
          [0, 10],
          [4, 14],
          [8, 7],
          [9, -7],
          [5, -12],
        ],
        this.c("metal-dark"),
        trait === "standard" ? this.c("metal-light") : chGlow,
      );
      this.path(
        [
          [0, -10],
          [-4, -3],
          [0, 8],
          [4, -3],
        ],
        chGlow,
      );
      c.shadowBlur = 8;
      c.shadowColor = chGlow;
      c.fillStyle = chGlow;
      c.fillRect(-6, -10, 3, 3);
      c.fillRect(3, -10, 3, 3);
    } else if (e.kind === "drone") {
      const ringColor =
        trait === "fire"
          ? this.c("magma")
          : trait === "acid"
            ? this.c("toxic")
            : trait === "crimson"
              ? this.c("crimson")
              : this.c("ice");
      c.rotate(this.time);
      c.strokeStyle = ringColor;
      c.lineWidth = 2;
      c.shadowColor = ringColor;
      c.shadowBlur = 10;
      c.beginPath();
      c.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
      c.stroke();
      c.rotate(-this.time);
      this.path(
        [
          [-15, -3],
          [-7, -12],
          [7, -12],
          [15, -3],
          [8, 10],
          [-8, 10],
        ],
        this.c("metal"),
        this.c("metal-light"),
      );
      c.fillStyle = e.timer > 2.2 ? this.c("danger") : ringColor;
      c.beginPath();
      c.arc(0, -2, e.timer > 2.2 ? 7 : 4, 0, Math.PI * 2);
      c.fill();
    } else if (e.kind === "creeper") {
      const blink = e.fuse !== undefined && Math.floor(this.time * 22) % 2 === 0;
      const coreColor = blink ? this.c("text") : this.c("magma");
      if (e.fuse !== undefined) {
        c.strokeStyle = this.c("danger");
        c.lineWidth = 1.5;
        c.globalAlpha = 0.55;
        c.beginPath();
        c.arc(0, 0, 24 + (0.72 - e.fuse) * 58, 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha = 1;
      }
      for (const side of [-1, 1]) {
        c.strokeStyle = this.c("metal-light");
        c.lineWidth = 2;
        for (let k = -1; k <= 1; k += 2) {
          c.beginPath();
          c.moveTo(side * 6, k * 5);
          c.lineTo(side * 16, k * 10);
          c.stroke();
        }
      }
      this.path(
        [
          [0, -15],
          [11, -5],
          [13, 6],
          [0, 14],
          [-13, 6],
          [-11, -5],
        ],
        this.c("metal-dark"),
        this.c("magma"),
      );
      c.fillStyle = coreColor;
      c.beginPath();
      c.arc(0, 2, e.fuse !== undefined ? 7 : 5, 0, Math.PI * 2);
      c.fill();
    } else if (e.kind === "stalker") {
      // Sleek swept-wing Stalker assassin
      for (const side of [-1, 1]) {
        this.path(
          [
            [side * 4, -15],
            [side * 17, 2],
            [side * 11, 14],
            [side * 3, 6],
          ],
          this.c("metal"),
          this.c("danger"),
        );
      }
      this.path(
        [
          [0, -19],
          [7, -4],
          [5, 13],
          [0, 17],
          [-5, 13],
          [-7, -4],
        ],
        this.c("metal-dark"),
        e.stalkerState ? this.c("gold") : this.c("danger"),
      );
      c.fillStyle = e.stalkerState ? this.c("gold") : this.c("danger");
      c.fillRect(-3, -11, 6, 4);
    } else if (e.kind === "aegis") {
      // Heavy Shieldbearer Brute + glowing front energy barrier
      this.path(
        [
          [-15, -14],
          [15, -14],
          [19, -2],
          [14, 15],
          [-14, 15],
          [-19, -2],
        ],
        this.c("metal-dark"),
        this.c("metal-light"),
      );
      this.path(
        [
          [-9, -10],
          [9, -10],
          [11, 6],
          [-11, 6],
        ],
        this.c("metal"),
        this.c("ice"),
      );
      c.fillStyle = this.c("ice");
      c.fillRect(-7, -14, 14, 4);
      // Curved front energy shield facing local -Y (which maps to e.angle)
      c.save();
      c.strokeStyle = (e.shieldFlash ?? 0) > 0 ? this.c("text") : this.c("ice");
      c.shadowColor = this.c("ice");
      c.shadowBlur = (e.shieldFlash ?? 0) > 0 ? 16 : 9;
      c.lineWidth = (e.shieldFlash ?? 0) > 0 ? 5.5 : 4;
      c.beginPath();
      c.arc(0, 0, e.r + 5, -Math.PI / 2 - 1.0, -Math.PI / 2 + 1.0);
      c.stroke();
      c.restore();
    } else {
      const boss = e.kind === "boss";
      const f = e.isFinal ? 2.65 : boss ? 2.0 : 1;
      c.scale(f, f);
      const coreColor =
        trait === "ice"
          ? this.c("ice")
          : trait === "acid"
            ? this.c("toxic")
            : trait === "crimson"
              ? this.c("crimson")
              : this.c("magma");
      for (const side of [-1, 1]) {
        this.path(
          [
            [side * 8, 9],
            [side * 19, 8],
            [side * 19, 21],
            [side * 7, 21],
          ],
          this.c("metal-dark"),
          this.c("metal"),
        );
        this.path(
          [
            [side * 10, -14],
            [side * 23, -9],
            [side * 25, 8],
            [side * 12, 11],
          ],
          this.c("metal"),
          this.c("metal-light"),
        );
      }
      this.path(
        [
          [-12, -17],
          [12, -17],
          [16, -8],
          [12, 15],
          [-12, 15],
          [-16, -8],
        ],
        this.c("metal-dark"),
        e.isFinal ? coreColor : this.c("metal-light"),
      );
      this.path(
        [
          [-9, -10],
          [-2, -3],
          [-5, 3],
          [2, 8],
          [5, 15],
          [8, 0],
          [2, -5],
          [4, -13],
        ],
        coreColor,
      );
      this.path(
        [
          [-8, -20],
          [8, -20],
          [10, -12],
          [5, -6],
          [-5, -6],
          [-10, -12],
        ],
        this.c("metal"),
        this.c("metal-light"),
      );
      c.fillStyle = e.isFinal ? this.c("gold") : this.c("danger");
      c.shadowBlur = 8;
      c.shadowColor = c.fillStyle;
      c.fillRect(-6, -14, 12, 3);
      c.shadowBlur = 0;
      if (boss) {
        for (const side of [-1, 1]) {
          c.fillStyle = this.c("metal-light");
          c.fillRect(side * 18 - 3, -26, 6, 21);
          c.fillStyle = coreColor;
          c.fillRect(side * 18 - 2, -27, 4, 4);
        }
        c.strokeStyle = coreColor;
        c.strokeRect(-22, -8, 9, 16);
        c.strokeRect(13, -8, 9, 16);
      }
    }
    if ((e.burnTimer ?? 0) > 0) {
      c.strokeStyle = this.c("magma");
      c.fillStyle = this.c("magma");
      c.globalAlpha = 0.28;
      c.beginPath();
      c.arc(0, 0, e.r + 2, 0, Math.PI * 2);
      c.fill();
    }
    if ((e.freeze ?? 0) > 0) {
      c.strokeStyle = this.c("ice");
      c.fillStyle = this.c("ice");
      c.globalAlpha = 0.35;
      c.beginPath();
      c.arc(0, 0, e.r + 2, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 0.85;
      c.lineWidth = 2;
      c.stroke();
    }
    c.restore();
    if (
      e.hp < e.max &&
      e.kind !== "boss" &&
      (e.kind === "brute" || e.kind === "aegis" || e.elite)
    ) {
      const barW = Math.max(30, e.r * 2.1);
      const bx = e.x - barW / 2;
      const by = e.y - e.r - 12;
      const pct = Math.max(0, e.hp / e.max);
      c.fillStyle = this.c("ink");
      c.fillRect(bx - 1, by - 1, barW + 2, 6);
      c.strokeStyle = e.elite ? this.c("gold") : this.c("metal-light");
      c.lineWidth = 1;
      c.strokeRect(bx - 1, by - 1, barW + 2, 6);
      c.fillStyle = e.elite
        ? this.c("gold")
        : e.kind === "aegis"
          ? this.c("ice")
          : this.c("danger");
      c.fillRect(bx, by, barW * pct, 4);
    }
  }

  private render() {
    const c = this.ctx;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    c.fillStyle = this.c("deck");
    c.fillRect(0, 0, this.width, this.height);
    this.camera.x = Math.max(0, Math.min(720 - this.width, this.player.x - this.width / 2));
    this.camera.y = Math.max(
      0,
      Math.min(Math.max(0, 1100 - this.height), this.player.y - this.height / 2),
    );
    c.save();
    c.translate(
      -this.camera.x + (Math.random() - 0.5) * this.shake,
      -this.camera.y + (Math.random() - 0.5) * this.shake,
    );
    c.drawImage(this.floor, 0, 0);

    // Lightweight animated floor overlays (cached Path2D & pre-rendered glow/mist sprites)
    if (this.mode === "endless") {
      c.save();
      c.translate(360, 550);
      c.rotate(this.time * 0.18);
      c.strokeStyle = this.c("gold");
      c.globalAlpha = 0.22;
      c.lineWidth = 1.5;
      c.setLineDash([14, 10]);
      c.beginPath();
      c.arc(0, 0, 138, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    } else if (this.chapter === 1 && this.accentGlowSprite) {
      for (const b of this.beacons) {
        if (
          b.x < this.camera.x - 30 ||
          b.x > this.camera.x + this.width + 30 ||
          b.y < this.camera.y - 30 ||
          b.y > this.camera.y + this.height + 30
        )
          continue;
        const pulse = 0.35 + 0.65 * Math.max(0, Math.sin(this.time * 3.8 + b.phase));
        c.globalAlpha = pulse * 0.75;
        c.drawImage(this.accentGlowSprite, b.x - 22, b.y - 22);
      }
      c.globalAlpha = 1;
    } else if (this.chapter === 2 && this.pulsePaths.length > 0) {
      c.save();
      c.lineCap = "round";
      c.lineJoin = "round";
      c.strokeStyle = this.c("gold");
      c.lineWidth = 3;
      c.globalAlpha = 0.22 + 0.2 * Math.sin(this.time * 2.5);
      for (const p of this.pulsePaths) c.stroke(p);
      c.restore();
    } else if (this.chapter === 3 && this.mistSprite) {
      c.save();
      for (let i = 0; i < 3; i++) {
        const mx = ((this.time * (18 + i * 6) + i * 260) % (ARENA_WIDTH + 240)) - 120;
        const my = 180 + i * 320;
        if (my + 90 < this.camera.y || my > this.camera.y + this.height) continue;
        c.globalAlpha = 0.24;
        c.drawImage(this.mistSprite, mx, my);
      }
      c.restore();
    } else if (this.chapter === 5 && this.pulsePaths.length > 0) {
      const beat = Math.pow(Math.max(0, Math.sin(this.time * 2.6)), 3);
      c.save();
      c.strokeStyle = this.c("crimson");
      c.lineWidth = 4;
      c.globalAlpha = 0.14 + beat * 0.42;
      for (const p of this.pulsePaths) c.stroke(p);
      if (this.hiveCoreGlowSprite) {
        c.globalAlpha = 0.25 + beat * 0.4;
        c.drawImage(this.hiveCoreGlowSprite, 340, 530);
      }
      c.restore();
    }

    // Viewport-culled ambient atmospheric motes
    for (const m of this.motes) {
      if (
        m.x < this.camera.x - 12 ||
        m.x > this.camera.x + this.width + 12 ||
        m.y < this.camera.y - 12 ||
        m.y > this.camera.y + this.height + 12
      )
        continue;
      c.globalAlpha = m.alpha * (0.65 + 0.35 * Math.sin(m.phase));
      c.fillStyle = m.color;
      c.fillRect(m.x - m.size * 0.5, m.y - m.size * 0.5, m.size, m.size);
    }
    c.globalAlpha = 1;

    for (const puddle of this.puddles) {
      const fade = Math.min(1, puddle.life / 1.2);
      c.save();
      c.globalAlpha = 0.45 * fade;
      c.fillStyle = this.c("toxic");
      c.shadowColor = this.c("toxic");
      c.shadowBlur = 12;
      c.beginPath();
      c.arc(puddle.x, puddle.y, puddle.r, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 0.75 * fade;
      c.strokeStyle = this.c("energy");
      c.lineWidth = 1.5;
      c.stroke();
      c.restore();
    }

    for (const l of this.loot) {
      c.save();
      c.translate(l.x, l.y);
      c.shadowBlur = 9;
      c.shadowColor = this.c(l.gold ? "gold" : "ice");
      if (l.gold) {
        c.scale(0.65 + 0.35 * Math.abs(Math.cos(this.time * 4 + l.x)), 1);
        c.fillStyle = this.c("gold");
        c.beginPath();
        c.arc(0, 0, 5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = this.c("magma");
        c.lineWidth = 1;
        c.stroke();
        c.fillStyle = this.c("ink");
        c.fillRect(-1, -3, 2, 6);
      } else {
        this.path(
          [
            [0, -6],
            [4, 0],
            [0, 7],
            [-4, 0],
          ],
          this.c("ice"),
        );
      }
      c.restore();
    }

    // Boss Telegraphed Red Danger Zones
    for (const tz of this.telegraphs) {
      const prog = Math.min(1, tz.elapsed / tz.delay);
      c.save();
      c.fillStyle = this.c("danger");
      c.globalAlpha = 0.14 + prog * 0.22;
      c.beginPath();
      c.arc(tz.x, tz.y, tz.r, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 0.8;
      c.strokeStyle = this.c("danger");
      c.lineWidth = 2;
      c.stroke();
      c.globalAlpha = 0.34;
      c.beginPath();
      c.arc(tz.x, tz.y, tz.r * prog, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // Supply Drop Pod & orbital light beam
    if (this.supplyPod) {
      const pod = this.supplyPod;
      c.save();
      if (pod.dropTimer > 0) {
        const dropProgress = 1 - pod.dropTimer / 0.85;
        c.strokeStyle = this.c("gold");
        c.lineWidth = 14 * (1 - dropProgress * 0.5);
        c.globalAlpha = 0.35;
        c.beginPath();
        c.moveTo(pod.x, pod.y - 380);
        c.lineTo(pod.x, pod.y);
        c.stroke();
        c.globalAlpha = 0.9;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(pod.x, pod.y, 38 * (1 - dropProgress), 0, Math.PI * 2);
        c.stroke();
      } else {
        c.translate(pod.x, pod.y);
        c.strokeStyle = this.c("gold");
        c.globalAlpha = 0.45 + 0.3 * Math.sin(this.time * 5);
        c.lineWidth = 2;
        c.beginPath();
        c.arc(0, 0, 26, 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha = 1;
        this.path(
          [
            [-14, -14],
            [14, -14],
            [18, 0],
            [14, 14],
            [-14, 14],
            [-18, 0],
          ],
          this.c("metal-dark"),
          this.c("gold"),
        );
        c.fillStyle = this.c("gold");
        c.fillRect(-7, -3, 14, 6);
        c.fillRect(-3, -7, 6, 14);
        if (pod.hp < pod.maxHp) {
          c.fillStyle = this.c("ink");
          c.fillRect(-16, -24, 32, 4);
          c.fillStyle = this.c("gold");
          c.fillRect(-16, -24, 32 * (pod.hp / pod.maxHp), 4);
        }
      }
      c.restore();
    }

    if (this.aura) {
      c.save();
      c.translate(this.player.x, this.player.y);
      c.strokeStyle = this.c("ice");
      c.shadowColor = this.c("ice");
      c.shadowBlur = 10;
      c.globalAlpha = 0.65;
      c.beginPath();
      const r = 78 + this.aura * 10;
      for (let j = 0; j <= 40; j++) {
        const a = (j / 40) * Math.PI * 2;
        const radius = r + Math.sin(j * 3 + this.time * 18) * 5;
        if (j) c.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
        else c.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
      }
      c.stroke();
      c.restore();
    }

    // Shockwave rings (Frost Nova, Supply Drop, Boss Finisher, Telegraphed Explosions)
    for (const sw of this.shockwaves) {
      c.save();
      c.strokeStyle = sw.color;
      c.lineWidth = sw.width;
      c.globalAlpha = Math.max(0, sw.life / sw.maxLife) * 0.85;
      c.beginPath();
      c.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    for (const e of this.enemies) {
      if (e.kind === "stalker" && e.stalkerState?.phase === "aim") {
        c.save();
        c.strokeStyle = this.c("danger");
        c.lineWidth = 2.5;
        c.globalAlpha = 0.6 + 0.35 * Math.sin(this.time * 24);
        c.setLineDash([8, 6]);
        c.beginPath();
        c.moveTo(e.x, e.y);
        c.lineTo(e.stalkerState.tx, e.stalkerState.ty);
        c.stroke();
        c.setLineDash([]);
        c.beginPath();
        c.arc(e.stalkerState.tx, e.stalkerState.ty, 9, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
      this.monster(e);
      if (e.kind === "boss" && e.laserState) {
        const ls = e.laserState;
        const beamLen = 540;
        const bx = e.x + Math.cos(ls.angle) * beamLen;
        const by = e.y + Math.sin(ls.angle) * beamLen;
        c.save();
        if (ls.phase === "aim") {
          c.strokeStyle = this.c("danger");
          c.lineWidth = 2;
          c.globalAlpha = 0.55 + 0.35 * Math.sin(this.time * 24);
          c.setLineDash([8, 6]);
          c.beginPath();
          c.moveTo(e.x, e.y);
          c.lineTo(bx, by);
          c.stroke();
        } else {
          c.lineCap = "round";
          c.strokeStyle = this.c("danger");
          c.lineWidth = 18;
          c.globalAlpha = 0.45;
          c.beginPath();
          c.moveTo(e.x, e.y);
          c.lineTo(bx, by);
          c.stroke();
          c.strokeStyle = this.c("gold");
          c.lineWidth = 7;
          c.globalAlpha = 0.95;
          c.stroke();
          c.strokeStyle = this.c("text");
          c.lineWidth = 2.5;
          c.stroke();
        }
        c.restore();
      }
    }

    // Neon Dash afterimages
    for (const ghost of this.dashTrail) {
      const alpha = (ghost.life / ghost.maxLife) * 0.42;
      c.save();
      c.translate(ghost.x, ghost.y);
      c.globalAlpha = alpha;
      c.fillStyle = this.c("ice");
      c.beginPath();
      c.arc(0, 0, 16, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = this.c("energy");
      c.lineWidth = 2;
      c.stroke();
      c.restore();
    }

    this.hero();

    // Render Wingman Drones (only while active; blink softly in final 2s)
    if (this.droneLevel > 0 && this.droneActive) {
      const droneFade =
        this.droneTimer < 2.0 ? 0.45 + 0.55 * Math.abs(Math.sin(this.time * 16)) : 1;
      for (const drone of this.wingmen) {
        c.save();
        c.globalAlpha = droneFade;
        c.translate(drone.x, drone.y);
        c.rotate(drone.aim);
        this.path(
          [
            [11, 0],
            [-7, -7],
            [-4, 0],
            [-7, 7],
          ],
          this.c("metal"),
          this.evoSniper ? this.c("gold") : this.c("ice"),
        );
        c.fillStyle = this.evoSniper ? this.c("gold") : this.c("energy");
        c.fillRect(-1, -2, 6, 4);
        c.restore();
      }
    }

    // Render Orbital Plasma Shield Spheres (+ Magnetic Storm electric arcs)
    const orbCount = orbitalCountForLevel(this.orbitalLevel);
    if (orbCount > 0 && this.orbitalActive) {
      const orbFade = this.orbitalTimer < 2.0 ? 0.4 + 0.6 * Math.abs(Math.sin(this.time * 16)) : 1;
      c.save();
      c.strokeStyle = this.evoStorm ? this.c("gold") : this.c("ice");
      c.globalAlpha = (this.evoStorm ? 0.28 : 0.16) * orbFade;
      c.lineWidth = this.evoStorm ? 2 : 1.5;
      c.beginPath();
      c.arc(this.player.x, this.player.y, 60, 0, Math.PI * 2);
      c.stroke();

      const orbCoords: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < orbCount; i++) {
        const a = this.orbitalAngle + (i * Math.PI * 2) / orbCount;
        orbCoords.push({
          x: this.player.x + Math.cos(a) * 60,
          y: this.player.y + Math.sin(a) * 60,
        });
      }

      if (this.evoStorm && orbCoords.length >= 2) {
        c.strokeStyle = this.c("ice");
        c.lineWidth = 2.5;
        c.globalAlpha = 0.85 * orbFade;
        for (let i = 0; i < orbCoords.length; i++) {
          const a = orbCoords[i]!;
          const b = orbCoords[(i + 1) % orbCoords.length]!;
          const midX = (a.x + b.x) * 0.5 + (Math.random() - 0.5) * 14;
          const midY = (a.y + b.y) * 0.5 + (Math.random() - 0.5) * 14;
          c.beginPath();
          c.moveTo(a.x, a.y);
          c.lineTo(midX, midY);
          c.lineTo(b.x, b.y);
          c.stroke();
        }
      }

      for (const pos of orbCoords) {
        c.globalAlpha = 0.35 * orbFade;
        c.fillStyle = this.evoStorm ? this.c("gold") : this.c("ice");
        c.beginPath();
        c.arc(pos.x, pos.y, 13, 0, Math.PI * 2);
        c.fill();
        c.globalAlpha = 0.95 * orbFade;
        c.fillStyle = this.c("energy");
        c.beginPath();
        c.arc(pos.x, pos.y, 7, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = this.c("text");
        c.beginPath();
        c.arc(pos.x, pos.y, 3, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    for (const arc of this.lightningArcs) {
      const alpha = Math.max(0, arc.life / arc.maxLife);
      const midX = (arc.x1 + arc.x2) * 0.5 + (Math.random() - 0.5) * 18;
      const midY = (arc.y1 + arc.y2) * 0.5 + (Math.random() - 0.5) * 18;
      c.save();
      c.globalAlpha = alpha;
      c.strokeStyle = this.c("ice");
      c.shadowColor = this.c("ice");
      c.shadowBlur = 10;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(arc.x1, arc.y1);
      c.lineTo(midX, midY);
      c.lineTo(arc.x2, arc.y2);
      c.stroke();
      c.strokeStyle = this.c("text");
      c.lineWidth = 1.2;
      c.stroke();
      c.restore();
    }

    for (const b of this.bullets) {
      c.save();
      const bulletColor =
        b.style === "fire" || b.style === "flame"
          ? this.c("magma")
          : b.style === "ice" || b.style === "laser" || b.style === "lightning"
            ? this.c("ice")
            : b.style === "acid"
              ? this.c("toxic")
              : b.style === "shotgun"
                ? this.c("gold")
                : b.style === "rocket"
                  ? this.c("violet")
                  : b.hostile
                    ? this.c("danger")
                    : this.c("energy");
      c.strokeStyle = bulletColor;
      c.fillStyle = bulletColor;
      c.shadowColor = bulletColor;
      c.shadowBlur = b.style === "laser" || b.style === "lightning" ? 14 : 10;
      if (b.style === "flame") {
        const radius = 5 + (0.52 - Math.min(0.52, b.life)) * 18;
        c.globalAlpha = Math.min(0.9, b.life * 2.5);
        c.beginPath();
        c.arc(b.x, b.y, radius, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = this.c("gold");
        c.beginPath();
        c.arc(b.x, b.y, radius * 0.45, 0, Math.PI * 2);
        c.fill();
      } else if (b.style === "rocket") {
        const angle = Math.atan2(b.vy, b.vx);
        c.translate(b.x, b.y);
        c.rotate(angle);
        c.fillStyle = this.c("metal-light");
        c.fillRect(-8, -3, 14, 6);
        c.fillStyle = bulletColor;
        c.beginPath();
        c.moveTo(9, 0);
        c.lineTo(3, -4);
        c.lineTo(3, 4);
        c.closePath();
        c.fill();
        c.fillStyle = this.c("gold");
        c.beginPath();
        c.arc(-9, 0, 3 + Math.random() * 1.5, 0, Math.PI * 2);
        c.fill();
      } else {
        c.lineWidth = b.hostile ? 4 : b.style === "laser" || b.style === "lightning" ? 4 : 3;
        c.beginPath();
        c.moveTo(b.x, b.y);
        c.lineTo(
          b.x - b.vx * (b.style === "laser" || b.style === "lightning" ? 0.038 : 0.025),
          b.y - b.vy * (b.style === "laser" || b.style === "lightning" ? 0.038 : 0.025),
        );
        c.stroke();
        if (b.style === "lightning") {
          c.strokeStyle = this.c("gold");
          c.lineWidth = 1.4;
          c.stroke();
        }
        if (b.hostile) {
          c.beginPath();
          c.arc(b.x, b.y, b.style === "ice" || b.style === "fire" ? 6 : 5, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.restore();
    }

    for (const q of this.particles) {
      c.globalAlpha = Math.max(0, q.life / q.max);
      c.fillStyle = q.color;
      c.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    c.globalAlpha = 1;
    c.textAlign = "center";
    for (const t of this.texts) {
      c.globalAlpha = Math.min(1, t.life * 3);
      c.fillStyle = this.c(t.crit ? "gold" : "text");
      c.font = (t.crit ? "bold 14" : "11") + "px monospace";
      c.fillText(t.text, t.x, t.y);
    }
    c.globalAlpha = 1;
    c.restore();

    const v = c.createRadialGradient(
      this.width / 2,
      this.height / 2,
      this.width * 0.15,
      this.width / 2,
      this.height / 2,
      this.height * 0.65,
    );
    v.addColorStop(0, "transparent");
    v.addColorStop(1, this.c("ink"));
    c.globalAlpha = 0.48;
    c.fillStyle = v;
    c.fillRect(0, 0, this.width, this.height);
    c.globalAlpha = 1;

    if (this.joy) {
      const j = this.joy;
      c.save();
      c.globalAlpha = 0.3;
      c.strokeStyle = this.c("text");
      c.fillStyle = this.c("metal");
      c.lineWidth = 1;
      c.beginPath();
      c.arc(j.x, j.y, 44, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.globalAlpha = 0.65;
      c.fillStyle = this.c("energy");
      c.beginPath();
      c.arc(j.x + j.dx, j.y + j.dy, 16, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }
}
