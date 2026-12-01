import * as Haptics from "expo-haptics";

// Titresim desteklenmiyorsa sessizce gecilir.
const safe = (run: () => Promise<void>) => void run().catch(() => {});

export const tapHaptic = () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
export const successHaptic = () =>
    safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
export const warningHaptic = () =>
    safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
