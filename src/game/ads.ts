/**
 * Centralized Advertising Abstraction Layer for Web Preview & Android (Capacitor + AdMob).
 *
 * GOOGLE PLAY SETUP INSTRUCTIONS:
 * 1. Install Capacitor & AdMob in your native project:
 *    npm install @capacitor/core @capacitor/android @capacitor-community/admob
 * 2. Replace the AdMob App ID below (and in android/app/src/main/AndroidManifest.xml)
 *    with your real Google AdMob App ID.
 * 3. Replace `rewardedAdId` and `interstitialAdId` with your production Ad Unit IDs
 *    from your AdMob console and set `isTesting: false` before publishing to Google Play.
 */

import type { CapacitorHapticsPlugin } from "./haptics";

export interface AdMobConfig {
  /** Your Google AdMob App ID (also configure in AndroidManifest.xml). */
  readonly androidAppId: string;
  /** Ad Unit ID for Rewarded Video ads. */
  readonly rewardedAdId: string;
  /** Ad Unit ID for Interstitial ads. */
  readonly interstitialAdId: string;
  /** Set to `false` in production builds for Google Play. */
  readonly isTesting: boolean;
  /** Show an interstitial at most once every N completed runs. */
  readonly interstitialEveryGames: number;
  /** Minimum cooldown between interstitial ads in milliseconds (90 seconds). */
  readonly interstitialCooldownMs: number;
}

export const ADMOB_CONFIG: AdMobConfig = {
  // Replace with your real AdMob App ID: ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY
  androidAppId: "ca-app-pub-3940256099942544~3347511713",
  // Replace with your real Rewarded Ad Unit ID: ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ
  rewardedAdId: "ca-app-pub-3940256099942544/5224354917",
  // Replace with your real Interstitial Ad Unit ID: ca-app-pub-XXXXXXXXXXXXXXXX/WWWWWWWWWW
  interstitialAdId: "ca-app-pub-3940256099942544/1033173712",
  isTesting: true,
  interstitialEveryGames: 2,
  interstitialCooldownMs: 90_000,
};

export interface AdMobRewardItem {
  type?: string;
  amount?: number;
}

export interface AdPluginListenerHandle {
  remove: () => Promise<void> | void;
}

export interface CapacitorAdMobPlugin {
  initialize(options?: {
    testingDevices?: string[];
    initializeForTesting?: boolean;
  }): Promise<void>;
  prepareRewardVideoAd(options: { adId: string; isTesting?: boolean }): Promise<unknown>;
  showRewardVideoAd(): Promise<AdMobRewardItem | undefined>;
  prepareInterstitial(options: { adId: string; isTesting?: boolean }): Promise<unknown>;
  showInterstitial(): Promise<void>;
  addListener?(
    eventName: string,
    listenerFunc: (info: unknown) => void,
  ): Promise<AdPluginListenerHandle> | AdPluginListenerHandle;
}

export interface CapacitorAppPlugin {
  addListener?(
    eventName: string,
    listenerFunc: (info: { isActive?: boolean; canGoBack?: boolean }) => void,
  ): Promise<AdPluginListenerHandle> | AdPluginListenerHandle;
}

export interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    AdMob?: CapacitorAdMobPlugin;
    App?: CapacitorAppPlugin;
    Haptics?: CapacitorHapticsPlugin;
  };
}

declare global {
  interface Window {
    Capacitor?: CapacitorBridge;
  }
}

export type RewardOutcome = "rewarded" | "cancelled" | "error";

export interface AdServiceDependencies {
  config?: AdMobConfig;
  now?: () => number;
  getAdMobPlugin?: () => CapacitorAdMobPlugin | null;
  isNativePlatform?: () => boolean;
  onAdLifecycle?: (showing: boolean) => void;
}

function defaultGetCapacitor(): CapacitorBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return window.Capacitor;
}

function defaultIsNativePlatform(): boolean {
  const cap = defaultGetCapacitor();
  if (!cap) return false;
  if (typeof cap.isNativePlatform === "function") return cap.isNativePlatform();
  const platform = cap.getPlatform?.();
  return platform === "android" || platform === "ios";
}

function defaultGetAdMobPlugin(): CapacitorAdMobPlugin | null {
  return defaultGetCapacitor()?.Plugins?.AdMob ?? null;
}

function isValidRewardItem(item: AdMobRewardItem | undefined): boolean {
  if (!item || typeof item !== "object") return false;
  if (typeof item.amount === "number") return item.amount > 0;
  return typeof item.type === "string" && item.type.length > 0;
}

export class AdService {
  private readonly config: AdMobConfig;
  private readonly now: () => number;
  private readonly getAdMobPlugin: () => CapacitorAdMobPlugin | null;
  private readonly isNativePlatform: () => boolean;
  private onAdLifecycle?: ((showing: boolean) => void) | undefined;

  private initialized = false;
  private gamesSinceInterstitial = 0;
  private lastInterstitialAt = 0;
  private activeRewardPromise: Promise<RewardOutcome> | null = null;

  constructor(deps: AdServiceDependencies = {}) {
    this.config = deps.config ?? ADMOB_CONFIG;
    this.now = deps.now ?? (() => Date.now());
    this.getAdMobPlugin = deps.getAdMobPlugin ?? defaultGetAdMobPlugin;
    this.isNativePlatform = deps.isNativePlatform ?? defaultIsNativePlatform;
    this.onAdLifecycle = deps.onAdLifecycle;
  }

  setLifecycleHandler(handler: ((showing: boolean) => void) | undefined) {
    this.onAdLifecycle = handler;
  }

  isNative(): boolean {
    return this.isNativePlatform() && this.getAdMobPlugin() !== null;
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    const adMob = this.isNativePlatform() ? this.getAdMobPlugin() : null;
    if (!adMob) {
      this.initialized = true;
      return;
    }
    try {
      await adMob.initialize({
        initializeForTesting: this.config.isTesting,
      });
      this.initialized = true;
    } catch {
      /* Allow retry on next ad request if AdMob init failed transiently. */
    }
  }

  /**
   * Shows a Rewarded Video ad.
   * - On Android/Capacitor: uses @capacitor-community/admob and returns "rewarded" ONLY when
   *   the reward callback or resolved AdMobRewardItem confirms completion.
   * - On Web Preview: delegates to `simulateWebReward()` (2-second reward modal simulation).
   */
  async showRewarded(simulateWebReward: () => Promise<boolean>): Promise<RewardOutcome> {
    if (this.activeRewardPromise) return this.activeRewardPromise;

    const run = async (): Promise<RewardOutcome> => {
      this.onAdLifecycle?.(true);
      try {
        if (!this.isNative()) {
          const completed = await simulateWebReward();
          return completed ? "rewarded" : "cancelled";
        }

        await this.init();
        const adMob = this.getAdMobPlugin();
        if (!adMob) return "error";

        let rewardEarned = false;
        let failed = false;
        const listeners: AdPluginListenerHandle[] = [];

        const register = async (event: string, cb: (payload: unknown) => void) => {
          if (!adMob.addListener) return;
          const handle = await adMob.addListener(event, cb);
          if (handle) listeners.push(handle);
        };

        try {
          await register("onRewardedVideoAdReward", () => {
            rewardEarned = true;
          });
          await register("onRewardedVideoAdFailedToLoad", () => {
            failed = true;
          });
          await register("onRewardedVideoAdFailedToShow", () => {
            failed = true;
          });

          await adMob.prepareRewardVideoAd({
            adId: this.config.rewardedAdId,
            isTesting: this.config.isTesting,
          });
          if (failed) return "error";

          const rewardItem = await adMob.showRewardVideoAd();
          if (failed) return "error";

          if (rewardEarned || isValidRewardItem(rewardItem)) {
            return "rewarded";
          }
          return "cancelled";
        } catch {
          return "error";
        } finally {
          await Promise.allSettled(listeners.map((listener) => Promise.resolve(listener.remove())));
        }
      } finally {
        this.onAdLifecycle?.(false);
        this.activeRewardPromise = null;
      }
    };

    this.activeRewardPromise = run();
    return this.activeRewardPromise;
  }

  /**
   * Records a completed run (end-of-chapter, game over, or retry) and determines
   * whether an Interstitial ad is eligible (every N games AND >= 90s cooldown).
   */
  recordRunCompleted(): void {
    this.gamesSinceInterstitial += 1;
  }

  canShowInterstitial(currentTime = this.now()): boolean {
    if (this.gamesSinceInterstitial < this.config.interstitialEveryGames) {
      return false;
    }
    if (this.lastInterstitialAt > 0) {
      return currentTime - this.lastInterstitialAt >= this.config.interstitialCooldownMs;
    }
    return true;
  }

  getInterstitialState() {
    return {
      gamesSinceInterstitial: this.gamesSinceInterstitial,
      lastInterstitialAt: this.lastInterstitialAt,
    };
  }

  /**
   * Checks eligibility (every 2 games + 90s cooldown) and displays an Interstitial ad
   * when running in Capacitor Android. Returns true if an interstitial was displayed.
   */
  async maybeShowInterstitial(): Promise<boolean> {
    const currentTime = this.now();
    if (!this.canShowInterstitial(currentTime)) {
      return false;
    }

    if (!this.isNative()) {
      return false;
    }

    const adMob = this.getAdMobPlugin();
    if (!adMob) return false;

    this.onAdLifecycle?.(true);
    try {
      await this.init();
      await adMob.prepareInterstitial({
        adId: this.config.interstitialAdId,
        isTesting: this.config.isTesting,
      });
      await adMob.showInterstitial();
      this.gamesSinceInterstitial = 0;
      this.lastInterstitialAt = this.now();
      return true;
    } catch {
      return false;
    } finally {
      this.onAdLifecycle?.(false);
    }
  }
}

export const adService = new AdService();
