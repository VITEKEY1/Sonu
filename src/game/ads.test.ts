import { describe, expect, it, vi } from "vitest";
import { ADMOB_CONFIG, AdService, type CapacitorAdMobPlugin } from "./ads";

function createMockAdMob(overrides: Partial<CapacitorAdMobPlugin> = {}): CapacitorAdMobPlugin {
  return {
    initialize: vi.fn(async () => {}),
    prepareRewardVideoAd: vi.fn(async () => {}),
    showRewardVideoAd: vi.fn(async () => ({ type: "gold", amount: 1 })),
    prepareInterstitial: vi.fn(async () => {}),
    showInterstitial: vi.fn(async () => {}),
    addListener: vi.fn(() => ({ remove: vi.fn() })),
    ...overrides,
  };
}

describe("AdService", () => {
  it("runs web simulation for rewarded ads when not in native Capacitor", async () => {
    const lifecycle: boolean[] = [];
    const service = new AdService({
      isNativePlatform: () => false,
      getAdMobPlugin: () => null,
      onAdLifecycle: (showing) => lifecycle.push(showing),
    });

    const earned = await service.showRewarded(async () => true);
    const cancelled = await service.showRewarded(async () => false);

    expect(earned).toBe("rewarded");
    expect(cancelled).toBe("cancelled");
    expect(lifecycle).toEqual([true, false, true, false]);
  });

  it("grants reward on native AdMob only when reward is verified, and rejects cancel/error", async () => {
    const rewardAd = createMockAdMob({
      showRewardVideoAd: vi.fn(async () => ({ type: "coins", amount: 1 })),
    });
    const serviceRewarded = new AdService({
      isNativePlatform: () => true,
      getAdMobPlugin: () => rewardAd,
    });
    expect(await serviceRewarded.showRewarded(async () => true)).toBe("rewarded");
    expect(rewardAd.prepareRewardVideoAd).toHaveBeenCalledWith({
      adId: ADMOB_CONFIG.rewardedAdId,
      isTesting: ADMOB_CONFIG.isTesting,
    });

    const cancelledAd = createMockAdMob({
      showRewardVideoAd: vi.fn(async () => undefined),
    });
    const serviceCancelled = new AdService({
      isNativePlatform: () => true,
      getAdMobPlugin: () => cancelledAd,
    });
    expect(await serviceCancelled.showRewarded(async () => true)).toBe("cancelled");

    const failingAd = createMockAdMob({
      showRewardVideoAd: vi.fn(async () => {
        throw new Error("Ad failed to load");
      }),
    });
    const serviceError = new AdService({
      isNativePlatform: () => true,
      getAdMobPlugin: () => failingAd,
    });
    expect(await serviceError.showRewarded(async () => true)).toBe("error");
  });

  it("grants reward when native AdMob fires onRewardedVideoAdReward listener", async () => {
    const listeners = new Map<string, (payload: unknown) => void>();
    const adMob = createMockAdMob({
      addListener: vi.fn((eventName, cb) => {
        listeners.set(eventName, cb);
        return { remove: vi.fn() };
      }),
      showRewardVideoAd: vi.fn(async () => {
        listeners.get("onRewardedVideoAdReward")?.({ type: "reward", amount: 1 });
        return undefined;
      }),
    });

    const service = new AdService({
      isNativePlatform: () => true,
      getAdMobPlugin: () => adMob,
    });

    expect(await service.showRewarded(async () => false)).toBe("rewarded");
  });

  it("enforces every-2-games cadence and 90-second cooldown for interstitial ads", async () => {
    let clock = 1_000_000;
    const adMob = createMockAdMob();
    const service = new AdService({
      now: () => clock,
      isNativePlatform: () => true,
      getAdMobPlugin: () => adMob,
    });

    // Game 1 ends -> should not show
    service.recordRunCompleted();
    expect(await service.maybeShowInterstitial()).toBe(false);

    // Game 2 ends -> first eligible interstitial shows
    service.recordRunCompleted();
    expect(await service.maybeShowInterstitial()).toBe(true);
    expect(adMob.showInterstitial).toHaveBeenCalledTimes(1);

    // 2 quick games within 40 seconds (< 90s cooldown) -> blocked
    clock += 20_000;
    service.recordRunCompleted();
    expect(await service.maybeShowInterstitial()).toBe(false);

    clock += 20_000;
    service.recordRunCompleted();
    expect(await service.maybeShowInterstitial()).toBe(false);
    expect(adMob.showInterstitial).toHaveBeenCalledTimes(1);

    // Once 90s have elapsed since last interstitial -> shows on next check
    clock += 50_000;
    expect(await service.maybeShowInterstitial()).toBe(true);
    expect(adMob.showInterstitial).toHaveBeenCalledTimes(2);
  });
});
