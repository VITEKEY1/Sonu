import { describe, expect, it } from "vitest";
import {
  AD_SECONDS,
  BASE_META_LEVEL,
  CHAPTERS,
  CHAPTER_WAVES,
  CHEST_GOLD,
  KNIGHT_CLASSES,
  LOGIN_REWARDS,
  MAX_CLASS_MASTERY,
  MAX_META_LEVEL,
  REVIVE_SECONDS,
  addedProjectile,
  attackDamageMultiplier,
  bossWave,
  buyMeta,
  canClaimLoginReward,
  canClaimQuest,
  chapterVictoryGold,
  choices,
  claimLoginReward,
  claimQuest,
  collectedGold,
  completeChapter,
  damageReductionFraction,
  dashCooldownSeconds,
  evolutionUpgrades,
  goldBonusMultiplier,
  initialSave,
  isDifficultyUnlocked,
  isEndlessUnlocked,
  isEvolutionUpgrade,
  isFinalBossWave,
  isMiniBossWave,
  loadSave,
  masteryCost,
  metaCost,
  pyroBurnDamageMultiplier,
  pyroBurnDuration,
  recordRunProgress,
  reviveHealth,
  sentinelFireRateMultiplier,
  spectreCritBonus,
  spectreCritMultiplierBonus,
  startingHealth,
  syncDailyState,
  titanBlastRadius,
  titanExplosionDamageMultiplier,
  unlockOrSelectClass,
  upgradeClassMastery,
  upgradedFireRate,
  upgrades,
  valkyrieChainDamageMultiplier,
  valkyrieChainTargets,
  valkyrieSpeedMultiplier,
  vanguardCloseDamageMultiplier,
  vanguardKillHealAmount,
  xpBonusMultiplier,
} from "./rules";

describe("requested game rules", () => {
  it("increases fire rate by 20 percent", () => {
    expect(upgradedFireRate(2)).toBe(2.4);
  });
  it("adds one projectile per upgrade", () => {
    expect(addedProjectile(3)).toBe(4);
  });
  it("doubles collected run gold only after the reward", () => {
    expect(collectedGold(37, true)).toBe(74);
    expect(collectedGold(37, false)).toBe(37);
  });
  it("spawns a boss every 3 waves", () => {
    expect([1, 2, 3, 4, 5, 6].filter(bossWave)).toEqual([3, 6]);
  });
  it("revives with 50 percent health", () => {
    expect(reviveHealth(140)).toBe(70);
  });
  it("offers 250 gold in the free chest", () => {
    expect(CHEST_GOLD).toBe(250);
  });
  it("offers a 5 second second chance", () => {
    expect(REVIVE_SECONDS).toBe(5);
  });
  it("simulates a 2 second rewarded ad", () => {
    expect(AD_SECONDS).toBe(2);
  });
  it("cannot buy upgrades without gold", () => {
    expect(buyMeta(initialSave, "attack")).toBe(initialSave);
  });
  it("deducts a purchase and increases just the chosen upgrade", () => {
    const s = buyMeta({ ...initialSave, gold: 250 }, "attack");
    expect(s.gold).toBe(150);
    expect(s.meta).toEqual({ attack: 1, health: 0, magnet: 0, gold: 0 });
  });
});

describe("5-chapter campaign, difficulty & balance rules", () => {
  it("defines 5 chapters with 10 waves each", () => {
    expect(CHAPTERS).toHaveLength(5);
    expect(CHAPTER_WAVES).toBe(10);
  });
  it("spawns a mini-boss on wave 5 and final boss on wave 10", () => {
    const waves = Array.from({ length: CHAPTER_WAVES }, (_, i) => i + 1);
    expect(waves.filter(isMiniBossWave)).toEqual([5]);
    expect(waves.filter(isFinalBossWave)).toEqual([10]);
  });
  it("unlocks difficulty tiers sequentially per chapter and scales bonus gold", () => {
    expect(isDifficultyUnlocked(initialSave, 1, "normal")).toBe(true);
    expect(isDifficultyUnlocked(initialSave, 1, "hard")).toBe(false);
    expect(isDifficultyUnlocked(initialSave, 1, "nightmare")).toBe(false);
    expect(isEndlessUnlocked(initialSave)).toBe(false);

    const clearedNormal = completeChapter(initialSave, 1, 50, false, 120, "normal");
    expect(clearedNormal.unlockedChapter).toBe(2);
    expect(isDifficultyUnlocked(clearedNormal, 1, "hard")).toBe(true);
    expect(isDifficultyUnlocked(clearedNormal, 1, "nightmare")).toBe(false);
    expect(isEndlessUnlocked(clearedNormal)).toBe(true);

    const clearedHard = completeChapter(clearedNormal, 1, 100, false, 150, "hard");
    expect(isDifficultyUnlocked(clearedHard, 1, "nightmare")).toBe(true);
    expect(chapterVictoryGold(1, "hard")).toBe(450);
    expect(chapterVictoryGold(1, "nightmare")).toBe(660);
  });
  it("caps permanent upgrades at max level 20", () => {
    expect(BASE_META_LEVEL).toBe(12);
    expect(MAX_META_LEVEL).toBe(20);
    const maxed = {
      ...initialSave,
      gold: 99999,
      meta: { ...initialSave.meta, attack: MAX_META_LEVEL },
    };
    expect(buyMeta(maxed, "attack")).toBe(maxed);
  });
  it("includes crit, regen, damage upgrades and excludes already-taken one-time cards", () => {
    expect(upgrades).toContain("crit");
    expect(upgrades).toContain("regen");
    expect(upgrades).toContain("damage");
    for (let i = 0; i < 20; i++) {
      expect(choices(["pierce"])).not.toContain("pierce");
    }
  });
});

describe("daily quests and knight loadouts", () => {
  it("tracks daily quest progress, resets on a new date, and supports 2x claims", () => {
    const progressed = recordRunProgress(initialSave, 260, 2, 310, "2026-12-02");
    expect(canClaimQuest(progressed, "kills")).toBe(true);
    expect(canClaimQuest(progressed, "bosses")).toBe(true);
    expect(canClaimQuest(progressed, "survive")).toBe(true);

    const claimed = claimQuest(progressed, "kills", true);
    expect(claimed.gold).toBe(400);
    expect(canClaimQuest(claimed, "kills")).toBe(false);

    const nextDay = syncDailyState(claimed, "2026-12-03");
    expect(nextDay.daily.progress.kills).toBe(0);
    expect(nextDay.daily.claimed.kills).toBe(false);
  });

  it("unlocks and equips Vanguard and Spectre classes with gold", () => {
    const rich = { ...initialSave, gold: 2000 };
    const withVanguard = unlockOrSelectClass(rich, "vanguard");
    expect(withVanguard.gold).toBe(1400);
    expect(withVanguard.selectedClass).toBe("vanguard");
    expect(withVanguard.unlockedClasses).toContain("vanguard");

    const withSpectre = unlockOrSelectClass(withVanguard, "spectre");
    expect(withSpectre.gold).toBe(200);
    expect(withSpectre.selectedClass).toBe("spectre");

    // Re-selecting an already unlocked class costs nothing
    const backToSentinel = unlockOrSelectClass(withSpectre, "sentinel");
    expect(backToSentinel.gold).toBe(200);
    expect(backToSentinel.selectedClass).toBe("sentinel");
  });

  it("persists and loads unlocked chapters, difficulties, classes, and endless wave", () => {
    localStorage.setItem(
      "void-knight-save",
      JSON.stringify({
        gold: 500,
        bestEndlessWave: 14,
        unlockedChapter: 3,
        completedChapters: [1, 2],
        selectedChapter: 2,
        selectedDifficulty: "hard",
        selectedMode: "endless",
        unlockedClasses: ["sentinel", "vanguard"],
        selectedClass: "vanguard",
      }),
    );
    const loaded = loadSave();
    expect(loaded.unlockedChapter).toBe(3);
    expect(loaded.bestEndlessWave).toBe(14);
    expect(loaded.selectedDifficulty).toBe("hard");
    expect(loaded.selectedMode).toBe("endless");
    expect(loaded.selectedClass).toBe("vanguard");
    expect(loaded.chapterClears[1].normal).toBe(true);
    localStorage.removeItem("void-knight-save");
  });
});

describe("active upgrades and combat helpers", () => {
  it("includes orbital, drone, and nova in upgrade pool", () => {
    expect(upgrades).toContain("orbital");
    expect(upgrades).toContain("drone");
    expect(upgrades).toContain("nova");
  });

  it("scales orbital shield count, cyclic durations, and laser segment distance", async () => {
    const {
      droneCycleForLevel,
      orbitalCountForLevel,
      orbitalCycleForLevel,
      pointToSegmentDistance,
    } = await import("./engine");
    expect(orbitalCountForLevel(0)).toBe(0);
    expect(orbitalCountForLevel(1)).toBe(2);
    expect(orbitalCountForLevel(2)).toBe(3);
    expect(orbitalCountForLevel(3)).toBe(4);
    expect(orbitalCycleForLevel(1)).toEqual({ active: 12, cooldown: 9 });
    expect(orbitalCycleForLevel(3)).toEqual({ active: 16, cooldown: 7 });
    expect(droneCycleForLevel(1)).toEqual({ active: 13, cooldown: 9 });
    expect(droneCycleForLevel(2)).toEqual({ active: 16, cooldown: 7.5 });
    expect(pointToSegmentDistance(5, 3, 0, 0, 10, 0)).toBeCloseTo(3);
  });

  it("offers available evolution cards and validates Aegis front shield angles", async () => {
    const { isFrontShieldHit } = await import("./engine");
    expect(evolutionUpgrades).toEqual(["evoStorm", "evoGlacial", "evoSniper"]);
    expect(isEvolutionUpgrade("evoStorm")).toBe(true);
    expect(isEvolutionUpgrade("orbital")).toBe(false);

    const picked = choices([], ["evoStorm"]);
    expect(picked).toHaveLength(3);
    expect(picked).toContain("evoStorm");
    expect(choices(["evoStorm"], ["evoStorm"])).not.toContain("evoStorm");

    // Bullet coming straight at Aegis front (same direction as Aegis faces) is blocked
    expect(isFrontShieldHit(0, 0.1)).toBe(true);
    // Bullet coming from behind Aegis (opposite angle PI) bypasses shield
    expect(isFrontShieldHit(0, Math.PI)).toBe(false);
  });

  it("triggers Capacitor haptics only when native and enabled", async () => {
    const { HapticsService } = await import("./haptics");
    let calls = 0;
    const svc = new HapticsService({
      isNativePlatform: () => true,
      getHapticsPlugin: () => ({
        impact: async () => {
          calls += 1;
        },
      }),
    });
    await svc.impact("LIGHT");
    expect(calls).toBe(1);

    svc.enabled = false;
    await svc.impact("HEAVY");
    expect(calls).toBe(1);

    const webSvc = new HapticsService({
      isNativePlatform: () => false,
      getHapticsPlugin: () => null,
    });
    await expect(webSvc.impact("MEDIUM")).resolves.toBeUndefined();
  });
});

describe("endgame progression: Overclock (13-20), Class Mastery (1-5), 7-Day Login", () => {
  it("calculates Overclock tier costs and stat bonuses accurately", () => {
    expect(metaCost(11)).toBe(925);
    expect(metaCost(12)).toBe(1000);
    expect(metaCost(13)).toBe(1400);
    expect(metaCost(19)).toBe(3800);

    expect(attackDamageMultiplier(12)).toBeCloseTo(2.44);
    expect(attackDamageMultiplier(13)).toBeCloseTo(2.59);
    expect(attackDamageMultiplier(20)).toBeCloseTo(3.64);

    expect(startingHealth(12, "sentinel")).toBe(340);
    expect(startingHealth(13, "sentinel")).toBe(375);
    expect(startingHealth(20, "sentinel")).toBe(620);

    expect(damageReductionFraction(12, "sentinel", 1)).toBeCloseTo(0);
    expect(damageReductionFraction(20, "sentinel", 1)).toBeCloseTo(0.12);

    expect(dashCooldownSeconds(12)).toBe(8);
    expect(dashCooldownSeconds(16)).toBe(7);
    expect(dashCooldownSeconds(20)).toBe(6);

    expect(xpBonusMultiplier(12)).toBeCloseTo(1);
    expect(xpBonusMultiplier(20)).toBeCloseTo(1.24);

    expect(goldBonusMultiplier(12)).toBeCloseTo(2.2);
    expect(goldBonusMultiplier(20)).toBeCloseTo(3.4);

    const atTwelve = {
      ...initialSave,
      gold: 5000,
      meta: { ...initialSave.meta, attack: 12 },
    };
    const atThirteen = buyMeta(atTwelve, "attack");
    expect(atThirteen.meta.attack).toBe(13);
    expect(atThirteen.gold).toBe(4000);
  });

  it("upgrades Class Mastery up to Lv 5 with exact costs and applies passive formulas", () => {
    expect(masteryCost(1)).toBe(500);
    expect(masteryCost(2)).toBe(900);
    expect(masteryCost(3)).toBe(1500);
    expect(masteryCost(4)).toBe(2400);
    expect(masteryCost(5)).toBe(0);

    // Locked class cannot be upgraded
    const rich = { ...initialSave, gold: 10000 };
    expect(upgradeClassMastery(rich, "vanguard")).toBe(rich);

    // Sentinel Lv 1 -> Lv 5
    let s = rich;
    for (let i = 1; i < MAX_CLASS_MASTERY; i++) {
      s = upgradeClassMastery(s, "sentinel");
    }
    expect(s.classMastery.sentinel).toBe(5);
    expect(s.gold).toBe(10000 - (500 + 900 + 1500 + 2400));
    expect(upgradeClassMastery(s, "sentinel")).toBe(s);

    expect(sentinelFireRateMultiplier(5)).toBeCloseTo(1.24);
    expect(damageReductionFraction(12, "sentinel", 5)).toBeCloseTo(0.08);
    expect(vanguardCloseDamageMultiplier(5)).toBeCloseTo(1.4);
    expect(vanguardKillHealAmount(1)).toBe(0);
    expect(vanguardKillHealAmount(2)).toBe(1);
    expect(vanguardKillHealAmount(5)).toBe(3);
    expect(spectreCritBonus(5)).toBeCloseTo(0.12);
    expect(spectreCritMultiplierBonus(5)).toBeCloseTo(0.6);
  });

  it("supports cumulative 7-day login rewards with 2x ad option and cycle wrap", () => {
    expect(LOGIN_REWARDS).toEqual([150, 250, 400, 550, 750, 1000, 2000]);
    let s = initialSave;
    expect(canClaimLoginReward(s, "2026-12-01")).toBe(true);

    // Day 1 normal claim
    s = claimLoginReward(s, false, "2026-12-01");
    expect(s.gold).toBe(150);
    expect(s.loginReward.day).toBe(1);
    expect(canClaimLoginReward(s, "2026-12-01")).toBe(false);

    // Missed several days -> still continues from Day 2 without resetting
    expect(canClaimLoginReward(s, "2026-12-10")).toBe(true);
    s = claimLoginReward(s, true, "2026-12-10");
    expect(s.gold).toBe(150 + 500);
    expect(s.loginReward.day).toBe(2);

    // Advance to Day 7 (index 6) and claim 2x -> wraps back to Day 1 (index 0)
    s = { ...s, loginReward: { day: 6, lastClaimDate: "2026-12-11" } };
    s = claimLoginReward(s, true, "2026-12-12");
    expect(s.gold).toBe(650 + 4000);
    expect(s.loginReward.day).toBe(0);
  });

  it("safely migrates legacy saves missing classMastery or loginReward", () => {
    localStorage.setItem(
      "void-knight-save",
      JSON.stringify({
        gold: 900,
        meta: { attack: 15, health: 12, magnet: 0, gold: 0 },
      }),
    );
    const loaded = loadSave("2026-12-03");
    expect(loaded.meta.attack).toBe(15);
    expect(loaded.classMastery).toEqual({
      sentinel: 1,
      vanguard: 1,
      spectre: 1,
      pyro: 1,
      valkyrie: 1,
      titan: 1,
    });
    expect(loaded.loginReward).toEqual({ day: 0, lastClaimDate: null });
    localStorage.removeItem("void-knight-save");
  });

  it("unlocks PYRO, VALKYRIE, TITAN with gold, sets distinct portraits, and scales mastery Lv 1..5", () => {
    expect(KNIGHT_CLASSES.pyro.cost).toBe(1500);
    expect(KNIGHT_CLASSES.valkyrie.cost).toBe(2500);
    expect(KNIGHT_CLASSES.titan.cost).toBe(4000);
    expect(KNIGHT_CLASSES.pyro.portrait).toBe("/pyro.jpg");
    expect(KNIGHT_CLASSES.valkyrie.portrait).toBe("/valkyrie.jpg");
    expect(KNIGHT_CLASSES.titan.portrait).toBe("/titan.jpg");

    expect(startingHealth(0, "pyro")).toBe(115);
    expect(startingHealth(0, "valkyrie")).toBe(100);
    expect(startingHealth(0, "titan")).toBe(180);

    // Insufficient gold cannot unlock PYRO
    const poor = { ...initialSave, gold: 1000 };
    expect(unlockOrSelectClass(poor, "pyro")).toBe(poor);

    // Unlock all 3 new characters sequentially
    let s = { ...initialSave, gold: 10000 };
    s = unlockOrSelectClass(s, "pyro");
    expect(s.gold).toBe(8500);
    expect(s.selectedClass).toBe("pyro");

    s = unlockOrSelectClass(s, "valkyrie");
    expect(s.gold).toBe(6000);
    expect(s.selectedClass).toBe("valkyrie");

    s = unlockOrSelectClass(s, "titan");
    expect(s.gold).toBe(2000);
    expect(s.selectedClass).toBe("titan");
    expect(s.unlockedClasses).toEqual(["sentinel", "pyro", "valkyrie", "titan"]);

    // Mastery upgrades work for new classes
    s = { ...s, gold: 20000 };
    for (let i = 1; i < MAX_CLASS_MASTERY; i++) {
      s = upgradeClassMastery(s, "pyro");
      s = upgradeClassMastery(s, "valkyrie");
      s = upgradeClassMastery(s, "titan");
    }
    expect(s.classMastery.pyro).toBe(5);
    expect(s.classMastery.valkyrie).toBe(5);
    expect(s.classMastery.titan).toBe(5);

    expect(pyroBurnDamageMultiplier(5)).toBeCloseTo(1.6);
    expect(pyroBurnDuration(5)).toBeCloseTo(4.0);
    expect(valkyrieChainTargets(1)).toBe(3);
    expect(valkyrieChainTargets(3)).toBe(4);
    expect(valkyrieChainTargets(5)).toBe(5);
    expect(valkyrieChainDamageMultiplier(5)).toBeCloseTo(1.4);
    expect(valkyrieSpeedMultiplier(5)).toBeCloseTo(1.16);
    expect(titanExplosionDamageMultiplier(5)).toBeCloseTo(1.48);
    expect(titanBlastRadius(5)).toBe(160);
    expect(damageReductionFraction(12, "titan", 5)).toBeCloseTo(0.08);
  });
});
