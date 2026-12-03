export type HapticImpactStyle = "LIGHT" | "MEDIUM" | "HEAVY";

export interface CapacitorHapticsPlugin {
  impact(options: { style: HapticImpactStyle }): Promise<void>;
}

export interface HapticsServiceDependencies {
  getHapticsPlugin?: () => CapacitorHapticsPlugin | null;
  isNativePlatform?: () => boolean;
}

function defaultIsNativePlatform(): boolean {
  if (typeof window === "undefined") return false;
  const cap = window.Capacitor;
  if (!cap) return false;
  if (typeof cap.isNativePlatform === "function") return cap.isNativePlatform();
  const platform = cap.getPlatform?.();
  return platform === "android" || platform === "ios";
}

function defaultGetHapticsPlugin(): CapacitorHapticsPlugin | null {
  if (typeof window === "undefined") return null;
  return window.Capacitor?.Plugins?.Haptics ?? null;
}

/**
 * Lightweight Capacitor Haptics wrapper.
 * Uses `@capacitor/haptics` on Android/iOS and silently no-ops on Web.
 */
export class HapticsService {
  private readonly getHapticsPlugin: () => CapacitorHapticsPlugin | null;
  private readonly isNativePlatform: () => boolean;
  enabled = true;

  constructor(deps: HapticsServiceDependencies = {}) {
    this.getHapticsPlugin = deps.getHapticsPlugin ?? defaultGetHapticsPlugin;
    this.isNativePlatform = deps.isNativePlatform ?? defaultIsNativePlatform;
  }

  async impact(style: HapticImpactStyle = "LIGHT"): Promise<void> {
    if (!this.enabled || !this.isNativePlatform()) return;
    const plugin = this.getHapticsPlugin();
    if (!plugin) return;
    try {
      await plugin.impact({ style });
    } catch {
      /* Ignore haptics errors on unsupported devices. */
    }
  }
}

export const hapticsService = new HapticsService();
