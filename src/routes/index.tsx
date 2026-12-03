import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  Crosshair,
  Shield,
  Magnet,
  Coins,
  Volume2,
  VolumeX,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Gift,
  Trophy,
  Zap,
  Heart,
  ChevronsRight,
  Plus,
  Flame,
  Radio,
  Skull,
  RotateCcw,
  Target,
  Video,
  ArrowUpRight,
  Lock,
  Check,
  Snowflake,
  Biohazard,
  Crown,
  Infinity as InfinityIcon,
  ClipboardList,
  Sparkles,
  HeartPulse,
  Swords,
  SlidersHorizontal,
  ShieldCheck,
  Orbit,
  Cpu,
  Package,
  Navigation,
  Vibrate,
  VibrateOff,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { copy } from "@/game/copy";
import { GameAudio } from "@/game/audio";
import { adService } from "@/game/ads";
import { hapticsService } from "@/game/haptics";
import {
  AD_SECONDS,
  BASE_DASH_COOLDOWN,
  CHAPTER_WAVES,
  CHEST_COOLDOWN,
  CHEST_GOLD,
  DAILY_QUESTS,
  DIFFICULTIES,
  KNIGHT_CLASSES,
  LOGIN_REWARDS,
  MAX_CLASS_MASTERY,
  MAX_META_LEVEL,
  REVIVE_SECONDS,
  TOTAL_CHAPTERS,
  buyMeta,
  canClaimLoginReward,
  canClaimQuest,
  chapterVictoryGold,
  choices,
  claimLoginReward,
  claimQuest,
  collectedGold,
  completeChapter,
  getChapterConfig,
  initialSave,
  isDifficultyUnlocked,
  isEndlessUnlocked,
  isEvolutionUpgrade,
  isOverclockTier,
  loadSave,
  masteryCost,
  masteryUpgradeSteps,
  metaCost,
  pyroBurnDamageMultiplier,
  pyroBurnDuration,
  recordRunProgress,
  syncDailyState,
  titanBlastRadius,
  titanExplosionDamageMultiplier,
  unlockOrSelectClass,
  upgradeClassMastery,
  valkyrieChainDamageMultiplier,
  valkyrieChainTargets,
  valkyrieSpeedMultiplier,
  vanguardKillHealAmount,
  type ChapterId,
  type Difficulty,
  type GameMode,
  type KnightClass,
  type MetaKey,
  type QuestId,
  type Save,
  type Upgrade,
} from "@/game/rules";
import type { Arena, Stats } from "@/game/engine";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Void Knight — Roguelike Survival" },
      {
        name: "description",
        content:
          "Deploy your cyber-knight into a relentless sci-fi arena. Survive enemy waves, defeat behemoths, and build your own arsenal in this touch-first roguelike.",
      },
      { property: "og:title", content: "Void Knight — Roguelike Survival" },
      {
        property: "og:description",
        content:
          "One knight. Endless enemies. A touch-first sci-fi survival game with evolving weapons and permanent upgrades.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

type View = "lobby" | "battle" | "upgrade" | "pause" | "revive" | "over" | "victory";

const icons = { attack: Crosshair, health: Shield, magnet: Magnet, gold: Coins };
const chapterIcons: Record<ChapterId, typeof Radio> = {
  1: Radio,
  2: Flame,
  3: Snowflake,
  4: Biohazard,
  5: Crown,
};
const upgradeIcons: Record<Upgrade, typeof Plus> = {
  projectile: Plus,
  rate: ChevronsRight,
  aura: Zap,
  pierce: Target,
  speed: Flame,
  heal: Heart,
  crit: Sparkles,
  regen: HeartPulse,
  damage: Swords,
  orbital: Orbit,
  drone: Cpu,
  nova: Snowflake,
  evoStorm: Zap,
  evoGlacial: Snowflake,
  evoSniper: Crosshair,
};
const difficultyList: Difficulty[] = ["normal", "hard", "nightmare"];
const classList: KnightClass[] = ["sentinel", "vanguard", "spectre", "pyro", "valkyrie", "titan"];
const showcasePortraits: Array<{ src: string; alt: string }> = [
  {
    src: "/void-knight.jpg",
    alt: "An emerald-visored cyber-knight with a dual-barrel plasma rifle in an industrial space station",
  },
  {
    src: "/pyro.jpg",
    alt: "Pyro flame armored cyber-knight wielding a dual-nozzle flamethrower in an industrial station",
  },
  {
    src: "/valkyrie.jpg",
    alt: "Valkyrie lightning warrior with glowing turquoise energy wings and plasma lance",
  },
  {
    src: "/titan.jpg",
    alt: "Titan heavy juggernaut knight with dark violet armor and dual shoulder rocket pods",
  },
];

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;

const emptyStats: Stats = {
  hp: 100,
  maxHp: 100,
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
  dashMaxCooldown: BASE_DASH_COOLDOWN,
  dashActive: false,
  hasMoved: false,
  supplyNotice: null,
  supplyArrow: null,
};

function Meter({ value, max, className = "" }: { value: number; max: number; className?: string }) {
  return (
    <div
      className={`meter ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      style={{ "--fill": `${Math.min(100, Math.max(0, (value / max) * 100))}%` } as CSSProperties}
    >
      <i />
    </div>
  );
}

function Index() {
  const [save, setSave] = useState<Save>(initialSave);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>("lobby");
  const [lobbyModal, setLobbyModal] = useState<
    "none" | "quests" | "calendar" | "loadouts" | "privacy"
  >("none");
  const [browseChapter, setBrowseChapter] = useState<ChapterId>(1);
  const [activeChapter, setActiveChapter] = useState<ChapterId>(1);
  const [activeDifficulty, setActiveDifficulty] = useState<Difficulty>("normal");
  const [activeMode, setActiveMode] = useState<GameMode>("campaign");
  const [session, setSession] = useState(0);
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [cards, setCards] = useState<Upgrade[]>([]);
  const [countdown, setCountdown] = useState(REVIVE_SECONDS);
  const [ad, setAd] = useState(false);
  const [adPending, setAdPending] = useState(false);
  const [adProgress, setAdProgress] = useState(0);
  const [adNotice, setAdNotice] = useState<string | null>(null);
  const [doubled, setDoubled] = useState(false);
  const [now, setNow] = useState(0);
  const [radioMessage, setRadioMessage] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const arena = useRef<Arena | null>(null);
  const audio = useRef<GameAudio | null>(null);
  const webAdResolver = useRef<((completed: boolean) => void) | null>(null);
  const radioTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const adNoticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const collectingRef = useRef(false);
  const revived = useRef(false);
  const runRecorded = useRef(false);
  const latestStats = useRef<Stats>(emptyStats);
  const startSave = useRef(save);
  const startChapterRef = useRef<ChapterId>(1);
  const startDiffRef = useRef<Difficulty>("normal");
  const startModeRef = useRef<GameMode>("campaign");
  const startClassRef = useRef<KnightClass>("sentinel");

  latestStats.current = stats;

  const t = copy[save.language];
  const remaining = Math.max(0, Math.ceil((save.chestAt + CHEST_COOLDOWN - now) / 1000));
  const endlessOpen = isEndlessUnlocked(save);
  const displayMode = view === "lobby" ? save.selectedMode : activeMode;
  const displayChapter = view === "lobby" ? browseChapter : activeChapter;
  const displayDifficulty = view === "lobby" ? save.selectedDifficulty : activeDifficulty;
  const chapterCfg = getChapterConfig(displayChapter);
  const chapterText = t.chapters[displayChapter];
  const ChapterIcon = displayMode === "endless" ? InfinityIcon : chapterIcons[displayChapter];
  const isChapterLocked = displayMode === "campaign" && browseChapter > save.unlockedChapter;
  const isDiffLocked =
    displayMode === "campaign" &&
    !isDifficultyUnlocked(save, browseChapter, save.selectedDifficulty);
  const isDeployLocked = isChapterLocked || isDiffLocked;
  const isCleared =
    displayMode === "campaign" && save.chapterClears[browseChapter][save.selectedDifficulty];
  const threatLabel = t.threatLevels[chapterCfg.threatLevel - 1] ?? t.normal;
  const currentClassCopy = t.classes[save.selectedClass];
  const currentClassMastery = save.classMastery[save.selectedClass] ?? 1;
  const hasClaimableQuest = DAILY_QUESTS.some((q) => canClaimQuest(save, q.id));
  const hasLoginReward = canClaimLoginReward(save);

  useEffect(() => {
    const loadedSave = loadSave();
    hapticsService.enabled = loadedSave.haptics;
    setSave(loadedSave);
    setBrowseChapter(loadedSave.selectedChapter);
    setActiveChapter(loadedSave.selectedChapter);
    setActiveDifficulty(loadedSave.selectedDifficulty);
    setActiveMode(loadedSave.selectedMode);
    setLoaded(true);
    setNow(Date.now());
    void adService.init();
    adService.setLifecycleHandler((showing) => {
      if (showing) {
        arena.current?.setPaused(true);
        audio.current?.suspend();
      } else if (!document.hidden) {
        audio.current?.resume();
      }
    });
    const id = setInterval(() => {
      setNow(Date.now());
      setSave((s) => syncDailyState(s));
    }, 1000);
    return () => {
      clearInterval(id);
      adService.setLifecycleHandler(undefined);
    };
  }, []);

  useEffect(() => {
    hapticsService.enabled = save.haptics;
    if (loaded)
      try {
        localStorage.setItem("void-knight-save", JSON.stringify(save));
      } catch {
        /* Offline storage may be restricted by the host. */
      }
    if (audio.current) audio.current.muted = save.muted;
  }, [save, loaded]);

  function showRadio(
    kind: "wave1" | "wave10",
    chapter: ChapterId,
    mode: GameMode,
    lang: Save["language"],
  ) {
    if (radioTimer.current) clearTimeout(radioTimer.current);
    if (mode === "endless") {
      setRadioMessage(copy[lang].endlessRadio1);
    } else {
      const chCopy = copy[lang].chapters[chapter];
      setRadioMessage(kind === "wave1" ? chCopy.radioWave1 : chCopy.radioWave10);
    }
    radioTimer.current = setTimeout(() => {
      setRadioMessage(null);
      radioTimer.current = null;
    }, 3000);
  }

  function showAdNotice(message: string) {
    if (adNoticeTimer.current) clearTimeout(adNoticeTimer.current);
    setAdNotice(message);
    adNoticeTimer.current = setTimeout(() => {
      setAdNotice(null);
      adNoticeTimer.current = null;
    }, 3000);
  }

  function recordSessionQuests(finalStats: Stats, mode: GameMode) {
    if (runRecorded.current) return;
    runRecorded.current = true;
    setSave((s) => {
      const updated = recordRunProgress(s, finalStats.kills, finalStats.bossKills, finalStats.time);
      if (mode === "endless") {
        return {
          ...updated,
          bestEndlessWave: Math.max(updated.bestEndlessWave, finalStats.wave),
          best: Math.max(updated.best, finalStats.kills),
        };
      }
      return updated;
    });
  }

  useEffect(() => {
    if (!session || !canvas.current) return;
    let cancelled = false;
    let current: Arena | null = null;
    const element = canvas.current;
    const ch = startChapterRef.current;
    const diff = startDiffRef.current;
    const mode = startModeRef.current;
    const kClass = startClassRef.current;
    const lang = startSave.current.language;
    const floorTag =
      mode === "endless" ? copy[lang].endlessFloorTag : copy[lang].chapters[ch].floorTag;
    if (!audio.current) audio.current = new GameAudio();
    const sound = audio.current;
    sound.muted = startSave.current.muted;
    void import("@/game/engine").then(({ Arena }) => {
      if (cancelled) return;
      current = new Arena(
        element,
        startSave.current,
        ch,
        diff,
        mode,
        kClass,
        floorTag,
        sound,
        setStats,
        () => {
          setCards(
            choices(current?.getExcludedUpgrades() ?? [], current?.getAvailableEvolutions() ?? []),
          );
          setView("upgrade");
        },
        () => {
          setCountdown(REVIVE_SECONDS);
          if (revived.current) {
            recordSessionQuests(latestStats.current, mode);
            setView("over");
          } else {
            setView("revive");
          }
        },
        () => {
          setRadioMessage(null);
          recordSessionQuests(latestStats.current, mode);
          setView("victory");
        },
        (kind) => {
          showRadio(kind, ch, mode, startSave.current.language);
        },
      );
      arena.current = current;
    });
    return () => {
      cancelled = true;
      current?.dispose();
      arena.current = null;
    };
  }, [session]);

  useEffect(
    () => () => {
      if (radioTimer.current) clearTimeout(radioTimer.current);
      if (adNoticeTimer.current) clearTimeout(adNoticeTimer.current);
      webAdResolver.current?.(false);
      webAdResolver.current = null;
      audio.current?.dispose();
    },
    [],
  );

  useEffect(() => {
    if (view !== "revive" || ad || adPending) return;
    const id = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(id);
  }, [view, ad, adPending]);

  useEffect(() => {
    if (view === "revive" && countdown === 0 && !ad && !adPending) {
      recordSessionQuests(latestStats.current, activeMode);
      setView("over");
    }
  }, [countdown, view, ad, adPending, activeMode]);

  useEffect(() => {
    if (!ad) return;
    const began = performance.now();
    const id = setInterval(() => {
      const progress = Math.min(1, (performance.now() - began) / (AD_SECONDS * 1000));
      setAdProgress(progress);
      if (progress >= 1) {
        clearInterval(id);
        const resolve = webAdResolver.current;
        webAdResolver.current = null;
        setAd(false);
        resolve?.(true);
      }
    }, 40);
    return () => clearInterval(id);
  }, [ad]);

  useEffect(() => {
    const handleAppActive = (active: boolean) => {
      if (!active) {
        audio.current?.suspend();
        if (view === "battle") {
          arena.current?.setPaused(true);
          setView("pause");
        }
      } else if (!ad && !adPending) {
        audio.current?.resume();
      }
    };

    const onVisibilityChange = () => handleAppActive(!document.hidden);
    const onPageHide = () => handleAppActive(false);

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);

    const appPlugin = window.Capacitor?.Plugins?.App;
    const stateHandle = appPlugin?.addListener?.("appStateChange", ({ isActive }) => {
      if (typeof isActive === "boolean") handleAppActive(isActive);
    });
    const backHandle = appPlugin?.addListener?.("backButton", () => {
      if (ad || adPending) return;
      if (lobbyModal !== "none") {
        setLobbyModal("none");
      } else if (view === "battle") {
        arena.current?.setPaused(true);
        setView("pause");
      } else if (view === "pause") {
        arena.current?.setPaused(false);
        setView("battle");
      }
    });

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      if (stateHandle) void Promise.resolve(stateHandle).then((h) => h.remove());
      if (backHandle) void Promise.resolve(backHandle).then((h) => h.remove());
    };
  }, [view, ad, adPending, lobbyModal]);

  function soundOn() {
    if (!audio.current) audio.current = new GameAudio();
    audio.current.muted = save.muted;
    audio.current.unlock();
  }

  function stepChapter(delta: -1 | 1) {
    soundOn();
    setBrowseChapter((prev) => {
      const next = Math.min(TOTAL_CHAPTERS, Math.max(1, prev + delta)) as ChapterId;
      if (next <= save.unlockedChapter) {
        setSave((s) => ({
          ...s,
          selectedChapter: next,
          selectedDifficulty: isDifficultyUnlocked(s, next, s.selectedDifficulty)
            ? s.selectedDifficulty
            : "normal",
        }));
      }
      return next;
    });
  }

  function selectDifficulty(diff: Difficulty) {
    soundOn();
    setSave((s) => ({ ...s, selectedDifficulty: diff }));
  }

  function selectMode(mode: GameMode) {
    if (mode === "endless" && !endlessOpen) return;
    soundOn();
    setSave((s) => ({ ...s, selectedMode: mode }));
  }

  function start() {
    if (isDeployLocked) return;
    soundOn();
    const mode = save.selectedMode;
    const diff = mode === "endless" ? "normal" : save.selectedDifficulty;
    startSave.current = save;
    startChapterRef.current = browseChapter;
    startDiffRef.current = diff;
    startModeRef.current = mode;
    startClassRef.current = save.selectedClass;
    setActiveChapter(browseChapter);
    setActiveDifficulty(diff);
    setActiveMode(mode);
    revived.current = false;
    runRecorded.current = false;
    setDoubled(false);
    setRadioMessage(null);
    setStats({ ...emptyStats });
    setView("battle");
    setSession((s) => s + 1);
  }

  async function reward(action: () => void) {
    if (ad || adPending || collectingRef.current) return;
    soundOn();
    setAdPending(true);
    try {
      const outcome = await adService.showRewarded(
        () =>
          new Promise<boolean>((resolve) => {
            webAdResolver.current = resolve;
            setAdProgress(0);
            setAd(true);
          }),
      );
      if (outcome === "rewarded") {
        action();
      } else {
        showAdNotice(copy[save.language].adCancelled);
      }
    } finally {
      setAdPending(false);
    }
  }

  async function collect() {
    if (collectingRef.current) return;
    collectingRef.current = true;
    try {
      recordSessionQuests(stats, activeMode);
      setSave((s) => ({
        ...s,
        gold: s.gold + collectedGold(stats.gold, doubled),
        best: Math.max(s.best, stats.kills),
        bestEndlessWave:
          activeMode === "endless" ? Math.max(s.bestEndlessWave, stats.wave) : s.bestEndlessWave,
      }));
      setRadioMessage(null);
      setSession(0);
      setView("lobby");
      adService.recordRunCompleted();
      await adService.maybeShowInterstitial();
    } finally {
      collectingRef.current = false;
    }
  }

  async function collectVictory() {
    if (collectingRef.current) return;
    collectingRef.current = true;
    try {
      recordSessionQuests(stats, activeMode);
      const nextChapter = Math.min(TOTAL_CHAPTERS, activeChapter + 1) as ChapterId;
      const wasNewUnlock = activeChapter < TOTAL_CHAPTERS && save.unlockedChapter <= activeChapter;
      setSave((s) => {
        const updated = completeChapter(
          s,
          activeChapter,
          stats.gold,
          doubled,
          stats.kills,
          activeDifficulty,
        );
        return wasNewUnlock
          ? { ...updated, selectedChapter: nextChapter, selectedDifficulty: "normal" }
          : updated;
      });
      if (wasNewUnlock) {
        setBrowseChapter(nextChapter);
      }
      setRadioMessage(null);
      setSession(0);
      setView("lobby");
      adService.recordRunCompleted();
      await adService.maybeShowInterstitial();
    } finally {
      collectingRef.current = false;
    }
  }

  function pause() {
    arena.current?.setPaused(true);
    setView("pause");
  }

  function resume() {
    soundOn();
    arena.current?.setPaused(false);
    setView("battle");
  }

  const toggleLanguage = () =>
    setSave((s) => {
      const nextLang = s.language === "en" ? "tr" : "en";
      startSave.current = { ...startSave.current, language: nextLang };
      return { ...s, language: nextLang };
    });

  const toggleSound = () => {
    soundOn();
    setSave((s) => ({ ...s, muted: !s.muted }));
  };

  const toggleHaptics = () => {
    soundOn();
    setSave((s) => {
      const next = !s.haptics;
      hapticsService.enabled = next;
      if (next) void hapticsService.impact("LIGHT");
      return { ...s, haptics: next };
    });
  };

  function Settings() {
    return (
      <>
        {view === "lobby" && (
          <>
            <Button
              variant="ghost"
              className="quest-btn"
              onClick={() => {
                soundOn();
                setLobbyModal("quests");
              }}
              aria-label={t.dailyQuests}
              title={t.dailyQuests}
            >
              <ClipboardList />
              <span>{t.dailyQuests.split(" ")[0]}</span>
              {hasClaimableQuest && <i className="quest-dot" />}
            </Button>
            <Button
              variant="ghost"
              className="icon-control calendar-btn"
              onClick={() => {
                soundOn();
                setLobbyModal("calendar");
              }}
              aria-label={t.loginCalendar}
              title={t.loginCalendar}
            >
              <Calendar />
              {hasLoginReward && <i className="quest-dot" />}
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          className="icon-control"
          onClick={toggleHaptics}
          aria-label={t.haptics}
          title={t.haptics}
        >
          {save.haptics ? <Vibrate /> : <VibrateOff />}
        </Button>
        <Button
          variant="ghost"
          className="icon-control"
          onClick={toggleSound}
          aria-label={t.sound}
          title={t.sound}
        >
          {save.muted ? <VolumeX /> : <Volume2 />}
        </Button>
        <Button
          variant="ghost"
          className="lang-control"
          onClick={toggleLanguage}
          aria-label={t.language}
        >
          <b>{save.language.toUpperCase()}</b>
          <span>/ {save.language === "en" ? "TR" : "EN"}</span>
        </Button>
      </>
    );
  }

  const bossLabel =
    stats.bossKind === "final"
      ? t.chapters[activeChapter].finalBossName
      : stats.bossKind === "endless"
        ? t.endlessBossName
        : stats.bossKind === "mini"
          ? t.chapters[activeChapter].miniBossName
          : t.elite;

  const victoryBonus = chapterVictoryGold(activeChapter, activeDifficulty);
  const victoryTotalGold = (stats.gold + victoryBonus) * (doubled ? 2 : 1);
  const shellChapterAttr = displayMode === "endless" ? "endless" : displayChapter;

  const formatQuestProgress = (id: QuestId, val: number, target: number) =>
    id === "survive"
      ? `${formatTime(Math.min(val, target))} / ${formatTime(target)}`
      : `${Math.min(val, target)} / ${target}`;

  return (
    <main
      className="game-stage"
      data-chapter-code={displayMode === "endless" ? "∞" : chapterCfg.code}
    >
      <div className="game-shell" data-chapter={shellChapterAttr}>
        {view === "lobby" ? (
          <div className="lobby">
            <div className="hero-art">
              {showcasePortraits.map((portrait) => {
                const isActive = KNIGHT_CLASSES[save.selectedClass].portrait === portrait.src;
                return (
                  <img
                    key={portrait.src}
                    src={portrait.src}
                    alt={portrait.alt}
                    referrerPolicy="no-referrer"
                    aria-hidden={!isActive}
                    className={isActive ? "is-active" : ""}
                  />
                );
              })}
            </div>
            <header className="lobby-top">
              <div className="brand-mark">
                <Crosshair />
                <span>
                  VOID<span className="text-muted-foreground"> / </span>KNIGHT
                </span>
              </div>
              <div className="top-actions">
                <Settings />
              </div>
            </header>
            <section className="hero-copy">
              <div className="eyebrow">
                <span className="signal" />
                {t.ready}
              </div>
              <h1 className="game-title">
                VOID
                <br />
                <span>KNIGHT</span>
              </h1>
              <p className="tagline">{t.subtitle}</p>
              <button
                type="button"
                className="hero-spec-btn"
                data-character={save.selectedClass}
                onClick={() => {
                  soundOn();
                  setLobbyModal("loadouts");
                }}
                aria-label={t.loadouts}
              >
                <div>
                  <strong>
                    {currentClassCopy.code} · {t.levelLabel} {currentClassMastery}/
                    {MAX_CLASS_MASTERY}
                  </strong>
                  <span>{currentClassCopy.weapon}</span>
                </div>
                <SlidersHorizontal />
              </button>
            </section>
            <div className="lobby-content">
              <div className="mode-tabs">
                <button
                  type="button"
                  className={`mode-tab ${displayMode === "campaign" ? "active" : ""}`}
                  onClick={() => selectMode("campaign")}
                >
                  <Radio />
                  {t.campaignMode}
                </button>
                <button
                  type="button"
                  className={`mode-tab ${displayMode === "endless" ? "active" : ""}`}
                  disabled={!endlessOpen}
                  onClick={() => selectMode("endless")}
                >
                  {endlessOpen ? <InfinityIcon /> : <Lock />}
                  {t.endlessMode}
                </button>
              </div>
              {displayMode === "campaign" ? (
                <div className={`chapter-panel ${isDeployLocked ? "is-locked" : ""}`}>
                  <div className="chapter-selector">
                    <Button
                      variant="ghost"
                      className="chapter-nav-btn"
                      disabled={browseChapter <= 1}
                      onClick={() => stepChapter(-1)}
                      aria-label={t.previousChapter}
                      title={t.previousChapter}
                    >
                      <ChevronLeft />
                    </Button>
                    <div className="chapter-center">
                      <div className="mission-name">
                        <span className="mission-icon">
                          {isChapterLocked ? <Lock /> : <ChapterIcon />}
                        </span>
                        <div className="chapter-meta-text">
                          <div className="chapter-top-line">
                            <span className="small-label">
                              {t.chapterLabel} {chapterCfg.code} / 0{TOTAL_CHAPTERS}
                            </span>
                            {isChapterLocked ? (
                              <span className="chapter-badge locked">
                                <Lock />
                                {t.locked}
                              </span>
                            ) : isCleared ? (
                              <span className="chapter-badge cleared">
                                <Check />
                                {t.cleared}
                              </span>
                            ) : null}
                          </div>
                          <strong>{chapterText.name}</strong>
                        </div>
                      </div>
                      <div className="threat">
                        <span className="small-label">{t.difficulty}</span>
                        <strong>{threatLabel}</strong>
                        <div className="threat-bars">
                          {[1, 2, 3, 4, 5].map((bar) => (
                            <i
                              key={bar}
                              className={bar <= chapterCfg.threatLevel ? "active" : ""}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      className="chapter-nav-btn"
                      disabled={browseChapter >= TOTAL_CHAPTERS}
                      onClick={() => stepChapter(1)}
                      aria-label={t.nextChapter}
                      title={t.nextChapter}
                    >
                      <ChevronRight />
                    </Button>
                  </div>
                  <div className="difficulty-pills">
                    {difficultyList.map((diff) => {
                      const unlocked = isDifficultyUnlocked(save, browseChapter, diff);
                      const cleared = save.chapterClears[browseChapter][diff];
                      const mult = DIFFICULTIES[diff].goldScale;
                      return (
                        <button
                          key={diff}
                          type="button"
                          className={`diff-pill ${save.selectedDifficulty === diff ? "active" : ""} ${!unlocked ? "is-locked" : ""}`}
                          onClick={() => selectDifficulty(diff)}
                        >
                          {!unlocked ? <Lock /> : cleared ? <Check /> : null}
                          <span>
                            {t.difficulties[diff]}
                            {mult > 1 ? ` ${mult}×` : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="chapter-panel">
                  <div className="chapter-selector">
                    <div className="chapter-center">
                      <div className="mission-name">
                        <span className="mission-icon">
                          <InfinityIcon />
                        </span>
                        <div className="chapter-meta-text">
                          <span className="small-label">{t.endlessMode}</span>
                          <strong>{t.endlessTitle}</strong>
                          <span className="small-label">{t.endlessSub}</span>
                        </div>
                      </div>
                      <div className="threat">
                        <span className="small-label">{t.bestWave}</span>
                        <strong>
                          {t.wave} {String(save.bestEndlessWave).padStart(2, "0")}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              <Button
                className="deploy-button"
                onClick={start}
                disabled={!loaded || isDeployLocked}
              >
                {isDeployLocked ? <Lock /> : <Play />}
                {isDeployLocked ? t.locked : t.deploy}
                {!isDeployLocked && <ChevronRight className="ml-auto absolute right-4" />}
              </Button>
              <section>
                <div className="section-head">
                  <h2>{t.armory}</h2>
                  <div className="balance">
                    <Coins />
                    <span>{save.gold.toLocaleString(save.language)}</span>
                  </div>
                </div>
                <div className="upgrade-grid">
                  {(["attack", "health", "magnet", "gold"] as MetaKey[]).map((key) => {
                    const Icon = icons[key];
                    const lvl = save.meta[key];
                    const isMax = lvl >= MAX_META_LEVEL;
                    const isOverclock = isOverclockTier(lvl);
                    const cost = metaCost(lvl);
                    return (
                      <Button
                        variant="ghost"
                        key={key}
                        className={`meta-upgrade ${isOverclock ? "is-overclock" : ""}`}
                        disabled={isMax || save.gold < cost}
                        onClick={() => {
                          soundOn();
                          audio.current?.play("level");
                          setSave((s) => buyMeta(s, key));
                        }}
                        aria-label={`${t[key]} ${t.levelLabel} ${lvl} — ${isMax ? t.maxLevel : `${cost} ${t.coin}`}`}
                        title={
                          isOverclock ? `${t.overclockRange}: ${t.overclockBonus[key]}` : undefined
                        }
                      >
                        <span className="upgrade-symbol">
                          <Icon />
                        </span>
                        <div className="meta-detail">
                          <strong>{t[key]}</strong>
                          {isOverclock && (
                            <>
                              <span className="overclock-tag">{t.overclockRange}</span>
                              <span className="overclock-bonus">{t.overclockBonus[key]}</span>
                            </>
                          )}
                          <div className="meta-bottom">
                            <span>
                              {t.levelLabel} {String(lvl).padStart(2, "0")}/{MAX_META_LEVEL}
                            </span>
                            <b className="purchase-cost">
                              {isMax ? (
                                t.maxLevel
                              ) : (
                                <>
                                  <Coins />
                                  {cost}
                                  <Plus className="ml-1" />
                                </>
                              )}
                            </b>
                          </div>
                        </div>
                      </Button>
                    );
                  })}
                </div>
              </section>
              <div className="chest-strip">
                <div className="chest-detail">
                  <Gift />
                  <div>
                    <strong>{t.chest}</strong>
                    <span>+{t.chestReward}</span>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  className="reward-button"
                  disabled={remaining > 0 || !loaded}
                  onClick={() =>
                    reward(() =>
                      setSave((s) => ({ ...s, gold: s.gold + CHEST_GOLD, chestAt: Date.now() })),
                    )
                  }
                >
                  <Video />
                  {remaining > 0 ? formatTime(remaining) : t.watch}
                </Button>
              </div>
              <footer className="lobby-footer">
                <button
                  type="button"
                  className="privacy-link"
                  onClick={() => {
                    soundOn();
                    setLobbyModal("privacy");
                  }}
                >
                  <ShieldCheck />
                  <span>{t.privacyPolicy}</span>
                </button>
                <span className="best-run">
                  <Trophy />
                  {endlessOpen ? (
                    <>
                      {t.bestWave} <strong>{String(save.bestEndlessWave).padStart(2, "0")}</strong>
                      {" · "}
                    </>
                  ) : null}
                  {t.best} <strong>{String(save.best).padStart(3, "0")}</strong>
                </span>
              </footer>
            </div>
          </div>
        ) : (
          <div className="combat">
            <canvas
              ref={canvas}
              className="arena-canvas"
              aria-label={
                save.language === "en"
                  ? "Survival arena. Drag to move or use WASD and arrow keys."
                  : "Hayatta kalma arenası. Hareket etmek için sürükle veya yön tuşlarını kullan."
              }
            />
            <div className="hud">
              <div className="hud-top">
                <div className="wave-label">
                  {t.wave} {String(stats.wave).padStart(2, "0")}
                  {activeMode === "campaign" ? ` / ${CHAPTER_WAVES}` : ""}
                </div>
                <div className="hud-controls">
                  <span className="timer">{formatTime(stats.time)}</span>
                  <Button
                    variant="ghost"
                    className="icon-control"
                    onClick={pause}
                    aria-label={t.pause}
                    title={t.pause}
                  >
                    <Pause />
                  </Button>
                </div>
              </div>
              {radioMessage && (
                <div className="radio-comm" role="status" aria-live="polite">
                  <span className="radio-comm-icon">
                    <Radio />
                  </span>
                  <div className="radio-comm-body">
                    <span className="radio-comm-tag">{t.radioTag}</span>
                    <p className="radio-comm-text">{radioMessage}</p>
                  </div>
                </div>
              )}
              <div className="hp-group">
                <div className="hp-label">
                  <Heart />
                  {Math.ceil(stats.hp)} / {stats.maxHp}
                </div>
                <Meter value={stats.hp} max={stats.maxHp} />
                {(stats.overdriveTimer > 0 ||
                  stats.magnetTimer > 0 ||
                  stats.orbitalTimer > 0 ||
                  stats.droneTimer > 0) && (
                  <div className="hud-buffs">
                    {stats.overdriveTimer > 0 && (
                      <span className="hud-buff overdrive">
                        <Zap />
                        {t.buffOverdrive} {Math.ceil(stats.overdriveTimer)}s
                      </span>
                    )}
                    {stats.magnetTimer > 0 && (
                      <span className="hud-buff magnet">
                        <Magnet />
                        {t.buffMagnet} {Math.ceil(stats.magnetTimer)}s
                      </span>
                    )}
                    {stats.orbitalTimer > 0 && (
                      <span
                        className={`hud-buff orbital ${stats.orbitalActive ? "" : "is-cooldown"}`}
                      >
                        <Orbit />
                        {t.buffOrbital} {Math.ceil(stats.orbitalTimer)}s
                      </span>
                    )}
                    {stats.droneTimer > 0 && (
                      <span className={`hud-buff drone ${stats.droneActive ? "" : "is-cooldown"}`}>
                        <Cpu />
                        {t.buffDrone} {Math.ceil(stats.droneTimer)}s
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="hud-resources">
                <span>
                  <Crosshair />
                  {stats.kills}
                </span>
                <span className="text-gold">
                  <Coins />
                  {stats.gold}
                </span>
              </div>
              {stats.supplyNotice && (
                <div className="supply-banner" role="status" aria-live="polite">
                  <Package />
                  <span>
                    {stats.supplyNotice === "incoming"
                      ? t.supplyIncoming
                      : stats.supplyNotice === "heal"
                        ? t.supplyHeal
                        : stats.supplyNotice === "gold"
                          ? t.supplyGold
                          : stats.supplyNotice === "overdrive"
                            ? t.buffOverdrive
                            : t.buffMagnet}
                  </span>
                </div>
              )}
              {stats.supplyArrow && (
                <div
                  className="supply-arrow"
                  style={
                    {
                      left: `${stats.supplyArrow.xPct}%`,
                      top: `${stats.supplyArrow.yPct}%`,
                    } as CSSProperties
                  }
                >
                  <Package className="supply-arrow-crate" />
                  <Navigation
                    className="supply-arrow-dir"
                    style={
                      {
                        transform: `rotate(${stats.supplyArrow.angle + Math.PI / 2}rad)`,
                      } as CSSProperties
                    }
                  />
                </div>
              )}
              {stats.bossHp > 0 && (
                <div className={`boss-health ${stats.bossKind === "final" ? "is-final" : ""}`}>
                  {bossLabel}
                  <Meter value={stats.bossHp} max={stats.bossMax} />
                </div>
              )}
              {stats.warning && (
                <div className={`boss-warning ${stats.warningKind === "final" ? "is-final" : ""}`}>
                  {stats.warningKind === "final"
                    ? t.finalBossWarning
                    : stats.warningKind === "endless"
                      ? t.endlessBossWarning
                      : t.miniBossWarning}
                </div>
              )}
              <button
                type="button"
                className={`dash-btn ${stats.dashCooldown <= 0 ? "is-ready" : ""} ${stats.dashActive ? "is-dashing" : ""}`}
                disabled={stats.dashCooldown > 0}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  arena.current?.triggerDash();
                }}
                aria-label={t.dashLabel}
                title={t.dashLabel}
              >
                <svg className="dash-ring" viewBox="0 0 60 60" aria-hidden="true">
                  <circle className="dash-ring-track" cx="30" cy="30" r="26" />
                  <circle
                    className="dash-ring-fill"
                    cx="30"
                    cy="30"
                    r="26"
                    strokeDasharray={163.36}
                    strokeDashoffset={
                      163.36 *
                      Math.min(
                        1,
                        Math.max(
                          0,
                          stats.dashCooldown / (stats.dashMaxCooldown || BASE_DASH_COOLDOWN),
                        ),
                      )
                    }
                  />
                </svg>
                {stats.dashCooldown > 0 ? (
                  <strong className="dash-cd">{Math.ceil(stats.dashCooldown)}s</strong>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M3 8h6M2 12h5M4 16h5"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      opacity="0.65"
                    />
                    <path
                      d="M13.5 4.5 9.5 12h4.2l-1.7 7.5 8.5-9.5h-4.4l2.1-5.5Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                      fill="currentColor"
                      fillOpacity="0.22"
                    />
                  </svg>
                )}
              </button>
              <div className="hud-bottom">
                <div className="xp-label">
                  <span className="text-primary">
                    {t.levelLabel} {stats.level}
                  </span>
                  <span>
                    {stats.xp} / {stats.xpMax} XP
                  </span>
                </div>
                <Meter value={stats.xp} max={stats.xpMax} />
                <p className={`touch-hint ${stats.hasMoved ? "is-hidden" : ""}`}>{t.hint}</p>
              </div>
            </div>
          </div>
        )}
        {view === "lobby" && lobbyModal === "quests" && !ad && (
          <div className="modal-backdrop">
            <section
              className="game-modal"
              role="dialog"
              aria-modal="true"
              aria-label={t.dailyQuests}
            >
              <div className="eyebrow justify-center">
                <ClipboardList />
                {t.dailyQuests}
              </div>
              <h2 className="mt-2">{t.dailyQuests}</h2>
              <p>{t.dailySub}</p>
              <div className="quest-list">
                {DAILY_QUESTS.map((quest) => {
                  const prog = save.daily.progress[quest.id];
                  const isDone = prog >= quest.target;
                  const isClaimed = save.daily.claimed[quest.id];
                  return (
                    <div key={quest.id} className="quest-card">
                      <div className="quest-head">
                        <strong>{t.quests[quest.id]}</strong>
                        <span className="quest-reward-tag">
                          <Coins />+{quest.reward}
                        </span>
                      </div>
                      <div className="quest-progress-row">
                        <span>{formatQuestProgress(quest.id, prog, quest.target)}</span>
                        <span>{Math.min(100, Math.round((prog / quest.target) * 100))}%</span>
                      </div>
                      <Meter value={prog} max={quest.target} />
                      <div className="quest-actions">
                        <Button
                          variant="ghost"
                          className="quest-claim-btn primary"
                          disabled={!isDone || isClaimed}
                          onClick={() => {
                            soundOn();
                            audio.current?.play("coin");
                            setSave((s) => claimQuest(s, quest.id, false));
                          }}
                        >
                          {isClaimed ? t.claimed : t.claim}
                        </Button>
                        <Button
                          variant="ghost"
                          className="quest-claim-btn"
                          disabled={!isDone || isClaimed}
                          onClick={() =>
                            reward(() => {
                              audio.current?.play("level");
                              setSave((s) => claimQuest(s, quest.id, true));
                            })
                          }
                        >
                          <Video className="w-3 h-3 mr-1" />
                          {isClaimed ? t.claimed : t.doubleClaim}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <Button
                variant="ghost"
                className="modal-secondary mt-4"
                onClick={() => setLobbyModal("none")}
              >
                {t.close}
              </Button>
            </section>
          </div>
        )}
        {view === "lobby" && lobbyModal === "calendar" && !ad && (
          <div className="modal-backdrop">
            <section
              className="game-modal"
              role="dialog"
              aria-modal="true"
              aria-label={t.loginCalendar}
            >
              <div className="eyebrow justify-center">
                <Calendar />
                {t.loginCalendar}
              </div>
              <h2 className="mt-2">{t.loginCalendar}</h2>
              <p className="mb-2">{t.loginCalendarSub}</p>
              <div className="balance justify-center">
                <Coins />
                <span>{save.gold.toLocaleString(save.language)}</span>
              </div>
              <div className="login-grid">
                {LOGIN_REWARDS.map((amount, idx) => {
                  const currentDay = save.loginReward.day;
                  const completedWeekToday = !hasLoginReward && currentDay === 0;
                  const isClaimed = completedWeekToday || idx < currentDay;
                  const isReady = hasLoginReward && idx === currentDay;
                  const isNext = !hasLoginReward && currentDay > 0 && idx === currentDay;
                  const stateLabel = isClaimed
                    ? t.claimed
                    : isReady
                      ? t.loginReady
                      : isNext
                        ? t.loginNext
                        : "";
                  return (
                    <div
                      key={idx}
                      className={`login-day ${idx === LOGIN_REWARDS.length - 1 ? "is-grand" : ""} ${isClaimed ? "is-claimed" : ""} ${isReady ? "is-ready" : ""} ${isNext ? "is-next" : ""}`}
                    >
                      <span className="login-day-label">
                        {t.dayLabel} {idx + 1}
                      </span>
                      <strong className="login-day-amount">
                        <Coins />+{amount}
                      </strong>
                      {stateLabel ? <span className="login-day-state">{stateLabel}</span> : null}
                    </div>
                  );
                })}
              </div>
              {hasLoginReward ? (
                <div className="quest-actions mt-3">
                  <Button
                    variant="ghost"
                    className="quest-claim-btn primary"
                    onClick={() => {
                      soundOn();
                      audio.current?.play("coin");
                      setSave((s) => claimLoginReward(s, false));
                    }}
                  >
                    {t.loginClaim}
                  </Button>
                  <Button
                    variant="ghost"
                    className="quest-claim-btn"
                    onClick={() =>
                      reward(() => {
                        audio.current?.play("level");
                        setSave((s) => claimLoginReward(s, true));
                      })
                    }
                  >
                    <Video className="w-3 h-3 mr-1" />
                    {t.loginDoubleClaim}
                  </Button>
                </div>
              ) : (
                <div className="login-claimed-banner">
                  <strong>{t.loginClaimedToday}</strong>
                  <span>{t.loginComeBack}</span>
                </div>
              )}
              <Button
                variant="ghost"
                className="modal-secondary mt-3"
                onClick={() => setLobbyModal("none")}
              >
                {t.close}
              </Button>
            </section>
          </div>
        )}
        {view === "lobby" && lobbyModal === "loadouts" && !ad && (
          <div className="modal-backdrop">
            <section className="game-modal" role="dialog" aria-modal="true" aria-label={t.loadouts}>
              <div className="eyebrow justify-center">
                <SlidersHorizontal />
                {t.loadouts}
              </div>
              <h2 className="mt-2">{t.loadouts}</h2>
              <p className="mb-2">{t.loadoutSub}</p>
              <div className="balance justify-center">
                <Coins />
                <span>{save.gold.toLocaleString(save.language)}</span>
              </div>
              <div className="loadout-list">
                {classList.map((classId) => {
                  const cfg = KNIGHT_CLASSES[classId];
                  const classCopy = t.classes[classId];
                  const unlocked = save.unlockedClasses.includes(classId);
                  const equipped = save.selectedClass === classId;
                  const mastery = save.classMastery[classId] ?? 1;
                  const steps = masteryUpgradeSteps(mastery);
                  const nextCost = masteryCost(mastery);
                  const isMasteryMax = mastery >= MAX_CLASS_MASTERY;
                  const activeBonusSummary =
                    steps === 0
                      ? t.masteryBaseTag
                      : classId === "sentinel"
                        ? save.language === "tr"
                          ? `Aktif: +%${steps * 6} Atış Hızı · +%${steps * 2} Hasar Azaltma`
                          : `Active: +${steps * 6}% Fire Rate · +${steps * 2}% DMG Reduction`
                        : classId === "vanguard"
                          ? save.language === "tr"
                            ? `Aktif: +%${steps * 10} Yakın Hasar · +${vanguardKillHealAmount(mastery)} Can Çalma`
                            : `Active: +${steps * 10}% Close DMG · +${vanguardKillHealAmount(mastery)} HP Kill Heal`
                          : classId === "spectre"
                            ? save.language === "tr"
                              ? `Aktif: +%${steps * 3} Kritik Şans · +${(steps * 0.15).toFixed(2)}× Kritik Hasar`
                              : `Active: +${steps * 3}% Crit · +${(steps * 0.15).toFixed(2)}× Crit DMG`
                            : classId === "pyro"
                              ? save.language === "tr"
                                ? `Aktif: +%${Math.round((pyroBurnDamageMultiplier(mastery) - 1) * 100)} Yanma Hasarı · ${pyroBurnDuration(mastery).toFixed(1)}sn Süre`
                                : `Active: +${Math.round((pyroBurnDamageMultiplier(mastery) - 1) * 100)}% Burn DMG · ${pyroBurnDuration(mastery).toFixed(1)}s Burn`
                              : classId === "valkyrie"
                                ? save.language === "tr"
                                  ? `Aktif: ${valkyrieChainTargets(mastery)} Hedef Sekme · +%${Math.round((valkyrieChainDamageMultiplier(mastery) - 1) * 100)} Ark Hasarı · +%${Math.round((valkyrieSpeedMultiplier(mastery) - 1) * 100)} Hız`
                                  : `Active: ${valkyrieChainTargets(mastery)}-Target Arc · +${Math.round((valkyrieChainDamageMultiplier(mastery) - 1) * 100)}% Arc DMG · +${Math.round((valkyrieSpeedMultiplier(mastery) - 1) * 100)}% SPD`
                                : save.language === "tr"
                                  ? `Aktif: +%${Math.round((titanExplosionDamageMultiplier(mastery) - 1) * 100)} Patlama · ${titanBlastRadius(mastery)}px Alan · +%${steps * 2} Zırh`
                                  : `Active: +${Math.round((titanExplosionDamageMultiplier(mastery) - 1) * 100)}% Blast · ${titanBlastRadius(mastery)}px AoE · +${steps * 2}% DR`;
                  return (
                    <div
                      key={classId}
                      data-character={classId}
                      className={`loadout-card ${equipped ? "active" : ""}`}
                    >
                      <div className="loadout-head">
                        <div className="loadout-id">
                          <div className="loadout-thumb">
                            <img
                              src={cfg.portrait}
                              alt={classCopy.name}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                            />
                          </div>
                          <div>
                            <span className="small-label">{classCopy.code}</span>
                            <strong>{classCopy.weapon}</strong>
                          </div>
                        </div>
                        {unlocked ? (
                          <span className={`mastery-badge ${isMasteryMax ? "is-max" : ""}`}>
                            {t.levelLabel} {mastery}/{MAX_CLASS_MASTERY}
                          </span>
                        ) : (
                          <span className="quest-reward-tag">
                            <Coins />
                            {cfg.cost}
                          </span>
                        )}
                      </div>
                      <p className="loadout-desc">{classCopy.desc}</p>
                      {unlocked && (
                        <div className="mastery-box">
                          <div className="mastery-top">
                            <span>
                              {t.masteryLabel} · {t.levelLabel} {mastery}/{MAX_CLASS_MASTERY}
                            </span>
                            <div className="mastery-pips" aria-hidden="true">
                              {[1, 2, 3, 4, 5].map((pip) => (
                                <i key={pip} className={pip <= mastery ? "filled" : ""} />
                              ))}
                            </div>
                          </div>
                          <div className="mastery-passive">
                            <span>{t.masteryPassive[classId]}</span>
                            <strong className="mastery-active-stat">{activeBonusSummary}</strong>
                          </div>
                          <Button
                            variant="ghost"
                            className="mastery-upgrade-btn"
                            disabled={isMasteryMax || save.gold < nextCost}
                            onClick={() => {
                              soundOn();
                              audio.current?.play("level");
                              setSave((s) => upgradeClassMastery(s, classId));
                            }}
                          >
                            {isMasteryMax ? (
                              t.masteryMax
                            ) : (
                              <>
                                <span>
                                  {t.upgradeMastery} (Lv {mastery}/{MAX_CLASS_MASTERY})
                                </span>
                                <Coins />
                                <span>{nextCost}</span>
                              </>
                            )}
                          </Button>
                        </div>
                      )}
                      <Button
                        variant="ghost"
                        className={`loadout-action-btn ${equipped ? "primary" : ""}`}
                        disabled={equipped || (!unlocked && save.gold < cfg.cost)}
                        onClick={() => {
                          soundOn();
                          audio.current?.play("level");
                          setSave((s) => unlockOrSelectClass(s, classId));
                        }}
                      >
                        {equipped ? (
                          <>
                            <Check className="w-4 h-4 mr-1" />
                            {t.equipped}
                          </>
                        ) : unlocked ? (
                          t.equip
                        ) : (
                          <>
                            <Lock className="w-3 h-3 mr-1" />
                            {t.unlock} ({cfg.cost})
                          </>
                        )}
                      </Button>
                    </div>
                  );
                })}
              </div>
              <Button
                variant="ghost"
                className="modal-secondary mt-4"
                onClick={() => setLobbyModal("none")}
              >
                {t.close}
              </Button>
            </section>
          </div>
        )}
        {view === "lobby" && lobbyModal === "privacy" && !ad && (
          <div className="modal-backdrop">
            <section
              className="game-modal"
              role="dialog"
              aria-modal="true"
              aria-label={t.privacyPolicy}
            >
              <div className="eyebrow justify-center">
                <ShieldCheck />
                {t.privacyPolicy}
              </div>
              <h2 className="mt-2">{t.privacyPolicy}</h2>
              <p className="mb-0">{t.privacySub}</p>
              <div className="privacy-body">
                {t.privacySections.map((sec) => (
                  <div key={sec.title} className="privacy-section">
                    <h3>{sec.title}</h3>
                    <p>{sec.body}</p>
                  </div>
                ))}
                <span className="small-label text-center mt-1">{t.credits}</span>
              </div>
              <Button
                variant="ghost"
                className="modal-secondary mt-4"
                onClick={() => setLobbyModal("none")}
              >
                {t.close}
              </Button>
            </section>
          </div>
        )}
        {view === "upgrade" && !ad && (
          <div className="modal-backdrop">
            <section className="game-modal" role="dialog" aria-modal="true" aria-label={t.level}>
              <div className="eyebrow justify-center">
                <Zap />
                {t.levelLabel} {stats.level}
              </div>
              <h2 className="mt-3">{t.level}</h2>
              <p>{t.levelSub}</p>
              <div className="upgrade-choices">
                {cards.map((card) => {
                  const Icon = upgradeIcons[card];
                  const isEvo = isEvolutionUpgrade(card);
                  return (
                    <Button
                      variant="ghost"
                      className={`upgrade-choice ${isEvo ? "is-evolution" : ""}`}
                      key={card}
                      onClick={() => {
                        arena.current?.apply(card);
                        setView("battle");
                      }}
                    >
                      <span className="choice-icon">
                        <Icon />
                      </span>
                      <div className="choice-copy">
                        {isEvo && <em className="evo-badge">{t.evoBadge}</em>}
                        <strong>{t[card]}</strong>
                        <span>{t[`${card}Desc`]}</span>
                      </div>
                      <ArrowUpRight />
                    </Button>
                  );
                })}
              </div>
            </section>
          </div>
        )}
        {view === "pause" && !ad && (
          <div className="modal-backdrop">
            <section className="game-modal" role="dialog" aria-modal="true" aria-label={t.pause}>
              <div className="modal-emblem">
                <Pause />
              </div>
              <h2>{t.pause}</h2>
              <p>
                {activeMode === "endless" ? t.endlessTitle : chapterText.name} / {t.wave}{" "}
                {stats.wave}
              </p>
              <div className="flex justify-center gap-2 mb-5">
                <Settings />
              </div>
              <Button className="modal-primary" onClick={resume}>
                <Play />
                {t.resume}
              </Button>
              <Button
                variant="ghost"
                className="modal-secondary"
                onClick={() => {
                  recordSessionQuests(stats, activeMode);
                  setView("over");
                }}
              >
                {t.abandon}
              </Button>
            </section>
          </div>
        )}
        {view === "revive" && !ad && (
          <div className="modal-backdrop">
            <section className="game-modal" role="dialog" aria-modal="true" aria-label={t.chance}>
              <div className="modal-emblem">
                <RotateCcw />
              </div>
              <h2>{t.chance}</h2>
              <p>{t.reviveSub}</p>
              <div className="countdown">0{countdown}</div>
              <Button
                className="modal-primary"
                onClick={() =>
                  reward(() => {
                    revived.current = true;
                    arena.current?.revive();
                    setView("battle");
                  })
                }
              >
                <Video />
                {t.revive}
              </Button>
              <Button
                variant="ghost"
                className="modal-secondary"
                onClick={() => {
                  recordSessionQuests(stats, activeMode);
                  setView("over");
                }}
              >
                {t.no}
              </Button>
            </section>
          </div>
        )}
        {view === "over" && !ad && (
          <div className="modal-backdrop">
            <section className="game-modal" role="dialog" aria-modal="true" aria-label={t.over}>
              <div className="modal-emblem">
                <Skull />
              </div>
              <div className="eyebrow justify-center mb-3">
                {activeMode === "endless"
                  ? t.endlessTitle
                  : `${chapterText.name} · ${t.difficulties[activeDifficulty]}`}
              </div>
              <h2>{t.over}</h2>
              <div className="run-results">
                <div>
                  <span className="small-label">{t.survived}</span>
                  <strong className="result-number">{formatTime(stats.time)}</strong>
                </div>
                <div>
                  <span className="small-label">{t.kills}</span>
                  <strong className="result-number">{stats.kills}</strong>
                </div>
                <div>
                  <span className="small-label">{t.wave}</span>
                  <strong className="result-number">{stats.wave}</strong>
                </div>
                <div>
                  <span className="small-label">{t.earned}</span>
                  <strong className="result-number gold">{stats.gold * (doubled ? 2 : 1)}</strong>
                </div>
              </div>
              <Button
                className="modal-primary"
                disabled={doubled}
                onClick={() => reward(() => setDoubled(true))}
              >
                <Video />
                {t.double}
                {doubled ? " ✓" : ` / ${t.watch}`}
              </Button>
              <Button variant="ghost" className="modal-secondary" onClick={collect}>
                <Coins />
                {t.collect}
              </Button>
            </section>
          </div>
        )}
        {view === "victory" && !ad && (
          <div className="modal-backdrop">
            <section
              className="game-modal"
              role="dialog"
              aria-modal="true"
              aria-label={t.chapterVictory}
            >
              <div className="modal-emblem victory-emblem">
                <Trophy />
              </div>
              <div className="eyebrow justify-center mb-3">
                {chapterText.name} · {t.difficulties[activeDifficulty]}
              </div>
              <h2>{t.chapterVictory}</h2>
              <p className="mb-0">{t.victorySub}</p>
              <div className="victory-unlock">
                <Check className="w-3 h-3" />
                {activeChapter < TOTAL_CHAPTERS ? t.nextUnlocked : t.campaignComplete}
              </div>
              <div className="run-results">
                <div>
                  <span className="small-label">{t.survived}</span>
                  <strong className="result-number">{formatTime(stats.time)}</strong>
                </div>
                <div>
                  <span className="small-label">{t.kills}</span>
                  <strong className="result-number">{stats.kills}</strong>
                </div>
                <div>
                  <span className="small-label">{t.chapterBonus}</span>
                  <strong className="result-number gold">+{victoryBonus}</strong>
                </div>
                <div>
                  <span className="small-label">{t.earned}</span>
                  <strong className="result-number gold">{victoryTotalGold}</strong>
                </div>
              </div>
              <Button
                className="modal-primary"
                disabled={doubled}
                onClick={() => reward(() => setDoubled(true))}
              >
                <Video />
                {t.doubleReward}
                {doubled ? " ✓" : ""}
              </Button>
              <Button variant="ghost" className="modal-secondary" onClick={collectVictory}>
                <Coins />
                {t.collect}
              </Button>
            </section>
          </div>
        )}
        {ad && (
          <div className="modal-backdrop">
            <section
              className="game-modal"
              role="dialog"
              aria-modal="true"
              aria-label={t.simulation}
            >
              <div className="ad-emblem">
                <Gift />
              </div>
              <h2>{t.simulation}</h2>
              <Meter value={adProgress} max={1} className="ad-progress" />
              <span className="ad-caption">
                {Math.round(adProgress * 100)}% / {AD_SECONDS}s
              </span>
            </section>
          </div>
        )}
        {adNotice && (
          <div className="ad-notice" role="status" aria-live="polite">
            {adNotice}
          </div>
        )}
      </div>
    </main>
  );
}
