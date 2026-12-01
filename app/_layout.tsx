import { Stack, useRouter } from "expo-router";
import { Fragment, useEffect, useRef, useState } from "react";
import { View, Text, Image, Animated, StyleSheet, Dimensions, AppState, Platform } from "react-native";
import * as TrackingTransparency from "expo-tracking-transparency";
import { FavoritesProvider } from "../src/store/favorites";
import { FoldersProvider } from "../src/store/folders";
import { ScreenshotsProvider } from "../src/store/screenshots";
import { PendingProvider } from "../src/store/pending";
import { useScreenshotScanner } from "../src/hooks/useScreenshotScanner";
import { LanguageProvider } from "../src/i18n/LanguageProvider";
import { AppSettingsProvider, useAppSettings } from "../src/store/appSettings";
import * as Notifications from "expo-notifications";
import * as SplashScreen from "expo-splash-screen";
import mobileAds, { AdsConsent } from "react-native-google-mobile-ads";
import { notifyAdsInitialized } from "../src/hooks/useAdManager";
// ── YENİ ──────────────────────────────────────────────────────────────────────
import { ReminderProvider, useReminderStore } from "../src/store/reminderStore";
import ReminderBanner from "../src/components/ui/ReminderBanner";
// ─────────────────────────────────────────────────────────────────────────────

import { ThemeProvider, useTheme } from "../src/theme/ThemeProvider";
import UndoToast from "../src/components/ui/UndoToast";
import LanguageDownloadModal from "../src/components/ui/LanguageDownloadModal";
import { UndoProvider, useUndo } from "../src/store/undo";
import { syncBackgroundTasks } from "../src/background/initBackgroundTasks";

SplashScreen.preventAutoHideAsync();

// Tema degisince ekranlar yeniden kurulur; boylece tum stiller guncellenir.
function ThemedScreens() {
    const { dark } = useTheme();
    return (
        <Fragment key={dark ? "dark" : "light"}>
            <Stack screenOptions={{ headerShown: false }} />
            <GlobalUndoToast />
            <LanguageDownloadModal />
            <ReminderBanner />
        </Fragment>
    );
}

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

function ScreenshotScanner() {
    useScreenshotScanner();
    return null;
}

function BackgroundTasksSync() {
    const { settings, ready } = useAppSettings();

    useEffect(() => {
        if (!ready) return;
        void syncBackgroundTasks({ autoScanEnabled: settings.autoScanEnabled });
    }, [ready, settings.autoScanEnabled]);

    return null;
}

function GlobalUndoToast() {
    const { visible, message, durationMs, undo, hideUndo } = useUndo();

    return (
        <UndoToast
            visible={visible}
            message={message}
            durationMs={durationMs}
            actionLabel="Geri Al"
            onAction={undo}
            onDismiss={hideUndo}
        />
    );
}

function NotificationResponseListener() {
    const router = useRouter();

    useEffect(() => {
        const sub = Notifications.addNotificationResponseReceivedListener((response) => {
            const data = response.notification.request.content.data;

            // Bildirime tap geldiğinde router henüz mount olmamış olabilir,
            // kısa bir gecikme ile push yapıyoruz.
            setTimeout(() => {
                if (data?.screenshotId) {
                    router.push(`/screenshot/${data.screenshotId}`);
                    return;
                }
                const screen = data?.screen;
                if (screen === "pending") {
                    router.push("/pending");
                }
            }, 300);
        });
        return () => sub.remove();
    }, [router]);

    return null;
}

// ── Animasyonlu Splash ────────────────────────────────────────────────────────
function AnimatedSplash({ onFinish }: { onFinish: () => void }) {
    const iconScale = useRef(new Animated.Value(0.6)).current;
    const iconOpacity = useRef(new Animated.Value(0)).current;
    const textTranslateY = useRef(new Animated.Value(20)).current;
    const textOpacity = useRef(new Animated.Value(0)).current;
    const screenOpacity = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        SplashScreen.hideAsync();

        Animated.sequence([
            Animated.parallel([
                Animated.spring(iconScale, { toValue: 1, useNativeDriver: true, tension: 60, friction: 8 }),
                Animated.timing(iconOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
            ]),
            Animated.delay(200),
            Animated.parallel([
                Animated.timing(textTranslateY, { toValue: 0, duration: 350, useNativeDriver: true }),
                Animated.timing(textOpacity, { toValue: 1, duration: 350, useNativeDriver: true }),
            ]),
            Animated.delay(800),
            Animated.timing(screenOpacity, { toValue: 0, duration: 350, useNativeDriver: true }),
        ]).start(() => onFinish());
    }, []);

    return (
        <Animated.View style={[styles.splash, { opacity: screenOpacity }]}>
            <Animated.Image
                source={require("../assets/splash-logo.png")}
                style={[styles.splashIcon, { transform: [{ scale: iconScale }], opacity: iconOpacity }]}
                resizeMode="contain"
            />
            <Animated.View
                style={{
                    transform: [{ translateY: textTranslateY }],
                    opacity: textOpacity,
                    flexDirection: "row",
                    alignItems: "baseline",
                    marginTop: 20,
                }}
            >
                <Text style={styles.splashTextSnap}>Snap</Text>
                <Text style={styles.splashTextZia}>Zia</Text>
            </Animated.View>
        </Animated.View>
    );
}

// ── Root Layout ───────────────────────────────────────────────────────────────
export default function RootLayout() {
    const [splashDone, setSplashDone] = useState(false);

    useEffect(() => {
        const initAds = async () => {
            try {
                await AdsConsent.requestInfoUpdate();
                await AdsConsent.loadAndShowConsentFormIfRequired();
            } catch (e) {
                console.log("[AdMob] Consent hatası (önemli değil):", e);
            }

            // ── YENİ: ATT (App Tracking Transparency) — sadece iOS ────────────
            if (Platform.OS === "ios") {
                try {
                    const { status } = await TrackingTransparency.getTrackingPermissionsAsync();
                    if (status === TrackingTransparency.PermissionStatus.UNDETERMINED) {
                        await TrackingTransparency.requestTrackingPermissionsAsync();
                    }
                } catch (e) {
                    console.log("[ATT] Hata (önemli değil):", e);
                }
            }
            // ─────────────────────────────────────────────────────────────────

            try {
                await mobileAds().initialize();
                console.log("[AdMob] ✅ Initialize tamam");
                notifyAdsInitialized();
            } catch (e) {
                console.log("[AdMob] ❌ Initialize hatası:", e);
            }
        };

        initAds();
    }, []);

    return (
        <ThemeProvider>
        <LanguageProvider>
            <AppSettingsProvider>
                <FoldersProvider>
                    <FavoritesProvider>
                        <ScreenshotsProvider>
                            <PendingProvider>
                                <UndoProvider>
                                    {/* ── YENİ ─────────────────────────────── */}
                                    <ReminderProvider>
                                    {/* ──────────────────────────────────────── */}
                                        <BackgroundTasksSync />
                                        <ScreenshotScanner />
                                        <NotificationResponseListener />
                                        <ThemedScreens />
                                        {!splashDone && (
                                            <AnimatedSplash onFinish={() => setSplashDone(true)} />
                                        )}
                                    {/* ── YENİ ─────────────────────────────── */}
                                    </ReminderProvider>
                                    {/* ──────────────────────────────────────── */}
                                </UndoProvider>
                            </PendingProvider>
                        </ScreenshotsProvider>
                    </FavoritesProvider>
                </FoldersProvider>
            </AppSettingsProvider>
        </LanguageProvider>
        </ThemeProvider>
    );
}

const { width } = Dimensions.get("window");

const styles = StyleSheet.create({
    splash: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: "#111727",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 999,
    },
    splashIcon: { width: width * 0.45, height: width * 0.45 },
    splashTextSnap: { fontSize: 32, fontWeight: "300", color: "#2F80ED", letterSpacing: -1 },
    splashTextZia: { fontSize: 32, fontWeight: "900", color: "#FFFFFF", letterSpacing: -1 },
});