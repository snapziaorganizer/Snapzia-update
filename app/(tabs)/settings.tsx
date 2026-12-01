import { View, Text, StyleSheet, Switch, Pressable, Alert, Modal, ScrollView, Animated, Linking, AppState, AppStateStatus } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState, useRef, useEffect } from "react";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLanguage } from "../../src/i18n/LanguageProvider";
import { useTranslation } from "../../src/i18n/useTranslation";
import { useAppSettings } from "../../src/store/appSettings";
import { useScreenshotScanner } from "../../src/hooks/useScreenshotScanner";

import { useScreenshots } from "../../src/store/screenshots";
import { useFavorites } from "../../src/store/favorites";
import { useFolders } from "../../src/store/folders";
import { usePending } from "../../src/store/pending";
import EdgeSwipeTabs from "../../src/components/ui/EdgeSwipeTabs";
import { useAdManager } from "../../src/hooks/useAdManager";
import { usePurchases } from "../../src/hooks/usePurchases";
import PaywallModal from "../../src/components/ui/PaywallModal";
import * as MediaLibrary from "expo-media-library";
import { useTheme } from "../../src/theme/ThemeProvider";
import { clearIosSeen } from "../../src/services/screenshotScanner";
import { Platform } from "react-native";
import { fg, themed } from "../../src/theme/theme";
import { successHaptic } from "../../src/utils/haptics";

type IntervalOption = { labelKey: string; value: number };

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <View style={styles.sectionWrap}>
            <Text style={styles.sectionTitle}>{title}</Text>
            <View style={styles.card}>{children}</View>
        </View>
    );
}

function Row({
    icon,
    title,
    subtitle,
    right,
    onPress,
    disabled,
    danger,
    emphasize,
}: {
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    subtitle?: string;
    right?: React.ReactNode;
    onPress?: () => void;
    disabled?: boolean;
    danger?: boolean;
    emphasize?: boolean;
}) {
    return (
        <Pressable
            style={[
                styles.row,
                disabled && styles.rowDisabled,
                danger && styles.rowDanger,
                emphasize && styles.rowEmphasize,
            ]}
            onPress={onPress}
            disabled={disabled || !onPress}
        >
            <View style={styles.rowLeft}>
                <View
                    style={[
                        styles.rowIconWrap,
                        danger && styles.rowIconWrapDanger,
                        emphasize && styles.rowIconWrapEmphasize,
                    ]}
                >
                    <Ionicons name={icon} size={18} color={danger ? fg("#B42318") : emphasize ? fg("#2F80ED") : fg("#111")} />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, danger && styles.rowTitleDanger]} numberOfLines={1}>
                        {title}
                    </Text>
                    {!!subtitle?.length && (
                        <Text style={styles.rowSubtitle} numberOfLines={2}>
                            {subtitle}
                        </Text>
                    )}
                </View>
            </View>

            <View style={styles.rowRight}>{right}</View>
        </Pressable>
    );
}

function Divider() {
    return <View style={styles.divider} />;
}

export default function SettingsScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const { language, setLanguage } = useLanguage();
    const { preference: themePreference, setPreference: setThemePreference } = useTheme();
    const themeLabels = {
        system: t("settings.themeSystem"),
        light: t("settings.themeLight"),
        dark: t("settings.themeDark"),
    };
    const [themeModalVisible, setThemeModalVisible] = useState(false);
    const insets = useSafeAreaInsets();

    const {
        settings,
        setAutoScanEnabled,
        setScanIntervalSec,
        setSwipeTabsEnabled,
        setAutoSaveEnabled,
    } = useAppSettings();

    const { scanNow } = useScreenshotScanner();
    const { showInterstitialAd } = useAdManager();
    const { isPremium, restore: restorePurchases } = usePurchases();

    const { clearScreenshots } = useScreenshots();
    const { clearFavorites } = useFavorites();
    const { clearFolders } = useFolders();
    const { clearPending, setLastScanTime } = usePending();

    const [languageModalVisible, setLanguageModalVisible] = useState(false);
    const [intervalModalVisible, setIntervalModalVisible] = useState(false);
    const [clearConfirmVisible, setClearConfirmVisible] = useState(false);
    const [scanResultVisible, setScanResultVisible] = useState(false);
    const [scanResultCount, setScanResultCount] = useState(0);
    const [scanResultDated, setScanResultDated] = useState(0);
    const [scanResultCategories, setScanResultCategories] = useState<string[]>([]);
    const [scanning, setScanning] = useState(false);
    const [mediaPermission, setMediaPermission] = useState<"granted" | "denied" | "undetermined" | null>(null);
    const [howToUseVisible, setHowToUseVisible] = useState(false);
    const [permInfoExpanded, setPermInfoExpanded] = useState(false);
    const [paywallVisible, setPaywallVisible] = useState(false);

    const handleRateApp = () => {
        const url = "market://details?id=com.watson098.snapzia";
        Linking.openURL(url).catch(() => {
            // market:// açılamazsa tarayıcıya düş
            Linking.openURL("https://play.google.com/store/apps/details?id=com.watson098.snapzia");
        });
    };

    // İzin durumunu kontrol et
    const [limitedAccess, setLimitedAccess] = useState(false);

    const checkMediaPermission = async () => {
        const { status, accessPrivileges } = await MediaLibrary.getPermissionsAsync(false, ["photo"]);
        setLimitedAccess(Platform.OS === "ios" && accessPrivileges === "limited");
        setMediaPermission(status as any);
    };

    useEffect(() => {
        checkMediaPermission();
    }, []);

    // Uygulama foreground'a gelince yeniden kontrol et (kullanıcı ayarlardan izin vermiş olabilir)
    useEffect(() => {
        const sub = AppState.addEventListener("change", (state: AppStateStatus) => {
            if (state === "active") checkMediaPermission();
        });
        return () => sub.remove();
    }, []);

    const handleMediaPermission = async () => {
        if (mediaPermission === "granted") return;

        // Önce direkt iste — sistem popup'ı uygulama içinde çıkar
        const { status } = await MediaLibrary.requestPermissionsAsync(false, ["photo"]);
        setMediaPermission(status as any);

        // Popup çıkmadı ve hâlâ reddedilmiş = kalıcı red, ayarlara yönlendir
        if (status !== "granted") {
            Linking.openSettings();
        }
    };

    const intervalOptions: IntervalOption[] = useMemo(
        () => [
            { labelKey: "settings.scanInterval15", value: 15 },
            { labelKey: "settings.scanInterval30", value: 30 },
            { labelKey: "settings.scanInterval60", value: 60 },
            { labelKey: "settings.scanInterval300", value: 300 },
            { labelKey: "settings.scanInterval1800", value: 1800 },
            { labelKey: "settings.scanInterval3600", value: 3600 },
        ],
        []
    );

    const currentIntervalLabel = useMemo(() => {
        const opt = intervalOptions.find((o) => o.value === settings.scanIntervalSec);
        return opt ? t(opt.labelKey) : `${settings.scanIntervalSec}s`;
    }, [intervalOptions, settings.scanIntervalSec, t]);

    const handleManualScan = async () => {
        setScanning(true);
        const res = await scanNow();
        setScanning(false);
        setScanResultCount(res.added);
        setScanResultCategories(res.categories ?? []);
        setScanResultDated(res.dated ?? 0);
        if (res.added > 0) successHaptic();
        setScanResultVisible(true);
    };

    const handleClearData = () => {
        setClearConfirmVisible(true);
    };

    const handleConfirmClearData = async () => {
        clearScreenshots();
        clearFavorites();
        clearFolders();
        clearPending();
        setLastScanTime(0);
        await clearIosSeen();
        await AsyncStorage.multiRemove(["screenshots:v1", "favorites:v1", "folders:v1", "pending:v1"]);
        setClearConfirmVisible(false);
    };

    const scanNowDisabled = settings.autoScanEnabled;
    const scanNowEmphasize = !settings.autoScanEnabled;

    return (
        <EdgeSwipeTabs>
            <View style={styles.screen}>
                <Text style={[styles.header, { paddingTop: insets.top + 12 }]}>{t("settings.title")}</Text>

                <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={[
                        styles.scrollContent,
                        { paddingBottom: Math.max(28, insets.bottom + 28) },
                    ]}
                    showsVerticalScrollIndicator={false}
                >
                    {/* Navigation */}
                    <SectionCard title={t("settings.navigationSection")}>
                        <Row
                            icon="swap-horizontal-outline"
                            title={t("settings.swipeTabs")}
                            subtitle={t("settings.swipeTabsHint")}
                            onPress={() => setSwipeTabsEnabled(!settings.swipeTabsEnabled)}
                            right={
                                <View pointerEvents="none">
                                    <Switch value={!!settings.swipeTabsEnabled} />
                                </View>
                            }
                        />
                    </SectionCard>

                    {/* Permissions */}
                    <SectionCard title={t("settings.permissionsSection")}>
                        <Row
                            icon="images-outline"
                            title={t("settings.mediaPermission")}
                            subtitle={
                                mediaPermission === "granted"
                                    ? t("settings.permissionGranted")
                                    : t("settings.permissionDenied")
                            }
                            onPress={mediaPermission === "granted" ? undefined : handleMediaPermission}
                            disabled={mediaPermission === "granted"}
                            right={
                                mediaPermission === "granted" ? (
                                    <View style={styles.permGrantedBadge}>
                                        <Ionicons name="checkmark" size={13} color={fg("#16A34A")} />
                                        <Text style={styles.permGrantedText}>{t("settings.active")}</Text>
                                    </View>
                                ) : (
                                    <View style={styles.permDeniedBadge}>
                                        <Ionicons name="close" size={13} color={fg("#E53935")} />
                                        <Text style={styles.permDeniedText}>{t("settings.inactive")}</Text>
                                    </View>
                                )
                            }
                        />
                        {limitedAccess && (
                            <>
                                <Divider />
                                <Row
                                    icon="add-circle-outline"
                                    title={t("settings.limitedAccessMore")}
                                    subtitle={t("settings.limitedAccessHint")}
                                    onPress={async () => {
                                        await MediaLibrary.presentPermissionsPickerAsync();
                                        await checkMediaPermission();
                                        await scanNow();
                                    }}
                                    right={<Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />}
                                />
                            </>
                        )}
                        <Pressable style={styles.infoBox} onPress={() => setPermInfoExpanded(v => !v)}>
                            <Ionicons name="shield-checkmark-outline" size={15} color={fg("#2F80ED")} style={{ marginTop: 1 }} />
                            <View style={{ flex: 1 }}>
                                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                                    <Text style={[styles.infoBoxText, { fontWeight: "700", color: fg("#2F80ED") }]}>{t("settings.permissionInfoTitle")}</Text>
                                    <Ionicons name={permInfoExpanded ? "chevron-up" : "chevron-down"} size={14} color={fg("#2F80ED")} />
                                </View>
                                {permInfoExpanded && (
                                    <Text style={[styles.infoBoxText, { marginTop: 6 }]}>{t("settings.permissionInfoBody")}</Text>
                                )}
                            </View>
                        </Pressable>
                    </SectionCard>

                    {/* Scan */}
                    <SectionCard title={t("settings.scanSection")}>
                        <Row
                            icon="sync-outline"
                            title={t("settings.autoScan")}
                            subtitle={t("settings.autoScanHint")}
                            onPress={() => setAutoScanEnabled(!settings.autoScanEnabled)}
                            right={
                                <View pointerEvents="none">
                                    <Switch value={settings.autoScanEnabled} />
                                </View>
                            }
                        />
                        <Divider />
                        <Row
                            icon="time-outline"
                            title={t("settings.scanInterval")}
                            subtitle={
                                settings.autoScanEnabled ? currentIntervalLabel : t("settings.scanIntervalDisabledHint")
                            }
                            disabled={!settings.autoScanEnabled}
                            onPress={() => setIntervalModalVisible(true)}
                            right={
                                <Ionicons
                                    name="chevron-forward"
                                    size={18}
                                    color={settings.autoScanEnabled ? fg("#9AA0A6") : fg("#D0D5DD")}
                                />
                            }
                        />
                        <Divider />
                        <Row
                            icon="scan-outline"
                            title={scanning ? t("settings.scanNowScanning") : t("settings.scanNow")}
                            subtitle={scanNowDisabled ? t("settings.scanNowDisabledHint") : t("settings.scanNowHint")}
                            disabled={scanNowDisabled || scanning}
                            emphasize={scanNowEmphasize}
                            onPress={scanNowDisabled || scanning ? undefined : () => void handleManualScan()}
                            right={
                                <Ionicons
                                    name="chevron-forward"
                                    size={18}
                                    color={scanNowDisabled ? fg("#D0D5DD") : fg("#2F80ED")}
                                />
                            }
                        />
                    </SectionCard>

                    {/* General */}
                    <SectionCard title={t("settings.generalSection")}>
                        <Row
                            icon="moon-outline"
                            title={t("settings.theme")}
                            subtitle={themeLabels[themePreference]}
                            onPress={() => setThemeModalVisible(true)}
                            right={<Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />}
                        />
                        <Divider />
                        <Row
                            icon="language-outline"
                            title={t("settings.language")}
                            subtitle={
                                language === "tr"
                                    ? t("settings.turkish")
                                    : language === "es"
                                    ? t("settings.spanish")
                                    : language === "fr"
                                    ? t("settings.french")
                                    : language === "it"
                                    ? t("settings.italian")
                                    : language === "de"
                                    ? t("settings.german")
                                    : language === "ru"
                                    ? t("settings.russian")
                                    : t("settings.english")
                            }
                            onPress={() => setLanguageModalVisible(true)}
                            right={<Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />}
                        />
                    </SectionCard>

                    {/* Premium */}
                    <SectionCard title={t("settings.premiumSection")}>
                        {isPremium ? (
                            <Row
                                icon="checkmark-circle-outline"
                                title={t("settings.premiumActive")}
                                subtitle={t("settings.premiumActiveHint")}
                                emphasize
                                right={
                                    <View style={styles.premiumBadge}>
                                        <Text style={styles.premiumBadgeText}>{t("settings.premiumBadge")}</Text>
                                    </View>
                                }
                            />
                        ) : (
                            <>
                                <Row
                                    icon="sparkles-outline"
                                    title={t("settings.removeAds")}
                                    subtitle={t("settings.removeAdsHint")}
                                    emphasize
                                    onPress={() => setPaywallVisible(true)}
                                    right={<Ionicons name="chevron-forward" size={18} color={fg("#2F80ED")} />}
                                />
                                <Divider />
                                <Row
                                    icon="refresh-outline"
                                    title={t("settings.restorePurchase")}
                                    subtitle={t("settings.restorePurchaseHint")}
                                    onPress={async () => {
                                        const result = await restorePurchases();
                                        if (result.restored) {
                                            Alert.alert(t("paywall.restoreSuccessTitle"), t("paywall.restoreSuccessBody"));
                                        } else {
                                            Alert.alert(t("paywall.restoreNotFoundTitle"), t("paywall.restoreNotFoundBody"));
                                        }
                                    }}
                                    right={<Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />}
                                />
                            </>
                        )}
                    </SectionCard>

                    {/* Support */}
                    <SectionCard title={t("settings.supportSection")}>
                        <Row
                            icon="book-outline"
                            title={t("settings.howToUse")}
                            subtitle={t("settings.howToUseHint")}
                            onPress={() => setHowToUseVisible(true)}
                            right={<Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />}
                        />
                        <Divider />
                        {Platform.OS !== "ios" && (
                        <>
                        <Row
                            icon="star-outline"
                            title={t("settings.rateApp")}
                            subtitle={t("settings.rateAppHint")}
                            onPress={handleRateApp}
                            right={<Ionicons name="chevron-forward" size={18} color={fg("#F59E0B")} />}
                        />
                        <Divider />
                        {/* DeciSpin Promo Banner */}
                        <Pressable
                            style={({ pressed }) => [styles.deciSpinBanner, pressed && { opacity: 0.85 }]}
                            onPress={() =>
                                Linking.openURL("market://details?id=com.decispin.app").catch(() =>
                                    Linking.openURL("https://play.google.com/store/apps/details?id=com.decispin.app")
                                )
                            }
                        >
                            <View style={styles.deciSpinIconWrap}>
                                <Ionicons name="disc-outline" size={22} color={fg("#7C3AED")} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                                    <Text style={styles.deciSpinTitle}>DeciSpin</Text>
                                    <View style={styles.deciSpinBadge}>
                                        <Text style={styles.deciSpinBadgeText}>FREE</Text>
                                    </View>
                                </View>
                                <Text style={styles.deciSpinSubtitle}>
                                    {t("settings.deciSpinPromo")}
                                </Text>
                            </View>
                            <Ionicons name="open-outline" size={16} color={fg("#7C3AED")} />
                        </Pressable>
                        <Divider />
                        </>
                        )}
                        <Row
                            icon="help-circle-outline"
                            title={t("settings.feedback")}
                            onPress={() => router.push("/settings/feedback")}
                            right={<Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />}
                        />
                        <Divider />
                        <Row
                            icon="shield-checkmark-outline"
                            title={t("settings.privacyPolicy")}
                            onPress={() => router.push("/settings/privacy")}
                            right={<Ionicons name="chevron-forward" size={18} color={fg("#9AA0A6")} />}
                        />
                    </SectionCard>

                    {/* Storage */}
                    <SectionCard title={t("settings.storageSection")}>
                        <Row
                            icon="save-outline"
                            title={t("settings.autoSave")}
                            subtitle={t("settings.autoSaveHint")}
                            onPress={() => setAutoSaveEnabled(!settings.autoSaveEnabled)}
                            right={
                                <View pointerEvents="none">
                                    <Switch value={!!settings.autoSaveEnabled} />
                                </View>
                            }
                        />
                        <View style={styles.infoBox}>
                            <Ionicons name="lock-closed-outline" size={15} color={fg("#2F80ED")} style={{ marginTop: 1 }} />
                            <Text style={styles.infoBoxText}>{t("settings.autoSaveInfo")}</Text>
                        </View>
                        <Divider />
                        <Row
                            icon="trash-outline"
                            title={t("settings.clearDataButton")}
                            subtitle={t("settings.clearDataHint")}
                            danger
                            onPress={handleClearData}
                            right={<Ionicons name="chevron-forward" size={18} color={fg("#B42318")} />}
                        />
                    </SectionCard>
                </ScrollView>

                {/* Interval modal */}
                <Modal
                    transparent
                    animationType="slide"
                    visible={intervalModalVisible}
                    onRequestClose={() => setIntervalModalVisible(false)}
                >
                    <Pressable style={styles.overlay} onPress={() => setIntervalModalVisible(false)}>
                        <View style={[styles.bottomSheet, { paddingBottom: Math.max(20, insets.bottom + 12) }]}>
                            <Text style={styles.modalTitle}>{t("settings.scanInterval")}</Text>

                            {intervalOptions.map((opt) => (
                                <Pressable
                                    key={opt.value}
                                    style={styles.sheetItem}
                                    onPress={() => {
                                        setScanIntervalSec(opt.value as any);
                                        setIntervalModalVisible(false);
                                    }}
                                >
                                    <Text style={styles.sheetItemText}>{t(opt.labelKey)}</Text>
                                    {settings.scanIntervalSec === opt.value && (
                                        <Ionicons name="checkmark" size={18} color={fg("#2F80ED")} />
                                    )}
                                </Pressable>
                            ))}
                        </View>
                    </Pressable>
                </Modal>

                {/* Theme modal */}
                <Modal
                    transparent
                    animationType="slide"
                    visible={themeModalVisible}
                    onRequestClose={() => setThemeModalVisible(false)}
                >
                    <Pressable style={styles.overlay} onPress={() => setThemeModalVisible(false)}>
                        <View style={[styles.bottomSheet, { paddingBottom: Math.max(20, insets.bottom + 12) }]}>
                            <Text style={styles.modalTitle}>{t("settings.theme")}</Text>

                            {(["system", "light", "dark"] as const).map((value) => (
                                <Pressable
                                    key={value}
                                    style={styles.sheetItem}
                                    onPress={() => {
                                        setThemeModalVisible(false);
                                        // Ekranlar yeniden kurulmadan once pencere kapansin
                                        setTimeout(() => setThemePreference(value), 300);
                                    }}
                                >
                                    <Text style={styles.sheetItemText}>{themeLabels[value]}</Text>
                                    {themePreference === value && (
                                        <Ionicons name="checkmark" size={18} color={fg("#2F80ED")} />
                                    )}
                                </Pressable>
                            ))}
                        </View>
                    </Pressable>
                </Modal>

                {/* Language modal */}
                <Modal
                    transparent
                    animationType="slide"
                    visible={languageModalVisible}
                    onRequestClose={() => setLanguageModalVisible(false)}
                >
                    <Pressable style={styles.overlay} onPress={() => setLanguageModalVisible(false)}>
                        <View style={[styles.bottomSheet, { paddingBottom: Math.max(20, insets.bottom + 12) }]}>
                            <Text style={styles.modalTitle}>{t("settings.chooseLanguage")}</Text>

                            <Pressable
                                style={styles.sheetItem}
                                onPress={() => {
                                    setLanguage("tr");
                                    setLanguageModalVisible(false);
                                }}
                            >
                                <Text style={styles.sheetItemText}>{t("settings.turkish")}</Text>
                                {language === "tr" && <Ionicons name="checkmark" size={18} color={fg("#2F80ED")} />}
                            </Pressable>

                            <Pressable
                                style={styles.sheetItem}
                                onPress={() => {
                                    setLanguage("en");
                                    setLanguageModalVisible(false);
                                }}
                            >
                                <Text style={styles.sheetItemText}>{t("settings.english")}</Text>
                                {language === "en" && <Ionicons name="checkmark" size={18} color={fg("#2F80ED")} />}
                            </Pressable>

                            <Pressable
                                style={styles.sheetItem}
                                onPress={() => {
                                    setLanguage("es");
                                    setLanguageModalVisible(false);
                                }}
                            >
                                <Text style={styles.sheetItemText}>{t("settings.spanish")}</Text>
                                {language === "es" && <Ionicons name="checkmark" size={18} color={fg("#2F80ED")} />}
                            </Pressable>

                            <Pressable
                                style={styles.sheetItem}
                                onPress={() => {
                                    setLanguage("fr");
                                    setLanguageModalVisible(false);
                                }}
                            >
                                <Text style={styles.sheetItemText}>{t("settings.french")}</Text>
                                {language === "fr" && <Ionicons name="checkmark" size={18} color={fg("#2F80ED")} />}
                            </Pressable>

                            <Pressable
                                style={styles.sheetItem}
                                onPress={() => {
                                    setLanguage("it");
                                    setLanguageModalVisible(false);
                                }}
                            >
                                <Text style={styles.sheetItemText}>{t("settings.italian")}</Text>
                                {language === "it" && <Ionicons name="checkmark" size={18} color={fg("#2F80ED")} />}
                            </Pressable>

                            <Pressable
                                style={styles.sheetItem}
                                onPress={() => {
                                    setLanguage("de");
                                    setLanguageModalVisible(false);
                                }}
                            >
                                <Text style={styles.sheetItemText}>{t("settings.german")}</Text>
                                {language === "de" && <Ionicons name="checkmark" size={18} color={fg("#2F80ED")} />}
                            </Pressable>

                            <Pressable
                                style={styles.sheetItem}
                                onPress={() => {
                                    setLanguage("ru");
                                    setLanguageModalVisible(false);
                                }}
                            >
                                <Text style={styles.sheetItemText}>{t("settings.russian")}</Text>
                                {language === "ru" && <Ionicons name="checkmark" size={18} color={fg("#2F80ED")} />}
                            </Pressable>
                        </View>
                    </Pressable>
                </Modal>
                <ScanResultModal
                    visible={scanResultVisible}
                    count={scanResultCount}
                    categories={scanResultCategories}
                    dated={scanResultDated}
                    onClose={() => {
                        setScanResultVisible(false);
                        // Reklam, özet kapandıktan sonra (frekans kurallarına uyarsa); özetin üstüne gelmez
                        setTimeout(() => { showInterstitialAd(); }, 600);
                    }}
                />

                <HowToUseModal
                    visible={howToUseVisible}
                    onClose={() => setHowToUseVisible(false)}
                />

                <ClearDataConfirmModal
                    visible={clearConfirmVisible}
                    onConfirm={handleConfirmClearData}
                    onCancel={() => setClearConfirmVisible(false)}
                />

                <PaywallModal
                    visible={paywallVisible}
                    onClose={() => setPaywallVisible(false)}
                    onPurchaseSuccess={() => setPaywallVisible(false)}
                />
            </View>
        </EdgeSwipeTabs>
    );
}

const styles = themed({
    screen: { flex: 1, backgroundColor: "#fff" },

    header: {
        paddingHorizontal: 16,
        fontSize: 20,
        fontWeight: "900",
        textAlign: "center",
        marginBottom: 12,
        color: "#111",
    },

    scroll: { flex: 1 },
    scrollContent: {
        paddingHorizontal: 16,
        paddingBottom: 28,
    },

    sectionWrap: { marginTop: 14 },
    sectionTitle: { marginBottom: 8, fontSize: 13, fontWeight: "900", color: "#6B7280" },

    card: {
        backgroundColor: "#fff",
        borderRadius: 16,
        borderWidth: 1,
        borderColor: "#EEF0F3",
        overflow: "hidden",
        shadowColor: "#000",
        shadowOpacity: 0.04,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 6 },
        elevation: 1,
    },

    row: {
        minHeight: 58,
        paddingHorizontal: 12,
        paddingVertical: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: "#fff",
    },
    rowDisabled: { opacity: 0.5 },
    rowDanger: { backgroundColor: "#FFF1F1" },
    rowEmphasize: { backgroundColor: "#EEF4FF" },

    rowLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, paddingRight: 12 },
    rowRight: { minWidth: 40, alignItems: "flex-end", justifyContent: "center" },

    rowIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 14,
        backgroundColor: "#F7F8FA",
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: "#EEF0F3",
    },
    rowIconWrapDanger: { backgroundColor: "#fff", borderColor: "#FEE4E2" },
    rowIconWrapEmphasize: { backgroundColor: "#fff", borderColor: "#D6E4FF" },

    rowTitle: { fontSize: 14, fontWeight: "900", color: "#111" },
    rowTitleDanger: { color: "#B42318" },
    rowSubtitle: { marginTop: 2, fontSize: 12, color: "#6B7280", fontWeight: "700" },

    divider: { height: 1, backgroundColor: "#EEF0F3", marginLeft: 58 },

    overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
    bottomSheet: { backgroundColor: "#fff", padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
    modalTitle: { fontSize: 16, fontWeight: "900", marginBottom: 16, color: "#111" },

    sheetItem: { height: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    sheetItemText: { fontSize: 15, color: "#111", fontWeight: "700" },

    permGrantedBadge: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: "#DCFCE7",
        borderRadius: 8,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    permGrantedText: {
        fontSize: 12,
        fontWeight: "700",
        color: "#16A34A",
    },
    permDeniedBadge: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: "#FFF0F0",
        borderRadius: 8,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    permDeniedText: {
        fontSize: 12,
        fontWeight: "700",
        color: "#E53935",
    },
    infoBox: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 8,
        backgroundColor: "#EEF4FF",
        borderRadius: 10,
        padding: 12,
        marginHorizontal: 12,
        marginBottom: 10,
    },
    infoBoxText: {
        flex: 1,
        fontSize: 12,
        color: "#2F80ED",
        fontWeight: "600",
        lineHeight: 17,
    },

    premiumBadge: {
        backgroundColor: "#EEF4FF",
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderWidth: 1,
        borderColor: "#D6E4FF",
    },
    premiumBadgeText: {
        fontSize: 11,
        fontWeight: "800",
        color: "#2F80ED",
    },

    // DeciSpin promo banner
    deciSpinBanner: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 12,
        paddingVertical: 12,
        backgroundColor: "#F5F0FF",
    },
    deciSpinIconWrap: {
        width: 42,
        height: 42,
        borderRadius: 13,
        backgroundColor: "#EDE9FE",
        alignItems: "center",
        justifyContent: "center",
    },
    deciSpinTitle: {
        fontSize: 14,
        fontWeight: "800",
        color: "#5B21B6",
    },
    deciSpinSubtitle: {
        fontSize: 12,
        color: "#7C3AED",
        fontWeight: "600",
        marginTop: 2,
    },
    deciSpinBadge: {
        backgroundColor: "#7C3AED",
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    deciSpinBadgeText: {
        fontSize: 9,
        fontWeight: "900",
        color: "#fff",
        letterSpacing: 0.5,
    },
});

// ── Clear Data Confirm Modal ──────────────────────────────────────────────────

function ClearDataConfirmModal({
    visible,
    onConfirm,
    onCancel,
}: {
    visible: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}) {
    const { t } = useTranslation();
    const scaleAnim = useRef(new Animated.Value(0.85)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
            scaleAnim.setValue(0.85);
            opacityAnim.setValue(0);
            Animated.parallel([
                Animated.spring(scaleAnim, {
                    toValue: 1,
                    damping: 18,
                    stiffness: 200,
                    useNativeDriver: true,
                }),
                Animated.timing(opacityAnim, {
                    toValue: 1,
                    duration: 180,
                    useNativeDriver: true,
                }),
            ]).start();
        }
    }, [visible]);

    if (!visible) return null;

    return (
        <Modal transparent animationType="none" visible={visible} onRequestClose={onCancel}>
            <Pressable style={dc.overlay} onPress={onCancel}>
                <Animated.View style={[dc.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
                    <Pressable onPress={() => { }}>
                        <View style={dc.iconWrap}>
                            <Ionicons name="trash-outline" size={26} color={fg("#E53935")} />
                        </View>
                        <Text style={dc.title}>{t("common.confirmClearData")}</Text>
                        <Text style={dc.body}>{t("common.clearDataBody")}</Text>
                        <View style={dc.btnRow}>
                            <Pressable
                                style={({ pressed }) => [dc.btn, dc.btnCancel, pressed && dc.btnPressed]}
                                onPress={onCancel}
                            >
                                <Text style={dc.btnCancelText}>{t("common.cancelBtn")}</Text>
                            </Pressable>
                            <Pressable
                                style={({ pressed }) => [dc.btn, dc.btnDelete, pressed && dc.btnPressed]}
                                onPress={onConfirm}
                            >
                                <Text style={dc.btnDeleteText}>{t("common.deleteBtn")}</Text>
                            </Pressable>
                        </View>
                    </Pressable>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

const dc = themed({
    overlay: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.45)",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 32,
    },
    card: {
        width: "100%",
        backgroundColor: "#fff",
        borderRadius: 22,
        padding: 24,
        alignItems: "center",
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 24,
        elevation: 12,
    },
    iconWrap: {
        width: 58,
        height: 58,
        borderRadius: 18,
        backgroundColor: "#FFF0F0",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 16,
        alignSelf: "center",
    },
    title: {
        fontSize: 16,
        fontWeight: "800",
        color: "#111",
        textAlign: "center",
        marginBottom: 8,
    },
    body: {
        fontSize: 13,
        color: "#6B7280",
        fontWeight: "500",
        textAlign: "center",
        marginBottom: 24,
    },
    btnRow: {
        flexDirection: "row",
        gap: 10,
        width: "100%",
    },
    btn: {
        flex: 1,
        height: 46,
        borderRadius: 13,
        alignItems: "center",
        justifyContent: "center",
    },
    btnPressed: { opacity: 0.75 },
    btnCancel: {
        backgroundColor: "#F7F8FA",
        borderWidth: 0.5,
        borderColor: "#E5E7EB",
    },
    btnDelete: {
        backgroundColor: "#E53935",
    },
    btnCancelText: {
        fontSize: 14,
        fontWeight: "700",
        color: "#374151",
    },
    btnDeleteText: {
        fontSize: 14,
        fontWeight: "700",
        color: "#fff",
    },
});

// ── Scan Result Modal ─────────────────────────────────────────────────────────

function ScanResultModal({
    visible,
    count,
    categories,
    dated,
    onClose,
}: {
    visible: boolean;
    count: number;
    categories: string[];
    dated: number;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const scaleAnim = useRef(new Animated.Value(0.85)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
            scaleAnim.setValue(0.85);
            opacityAnim.setValue(0);
            Animated.parallel([
                Animated.spring(scaleAnim, {
                    toValue: 1,
                    damping: 18,
                    stiffness: 200,
                    useNativeDriver: true,
                }),
                Animated.timing(opacityAnim, {
                    toValue: 1,
                    duration: 180,
                    useNativeDriver: true,
                }),
            ]).start();
        }
    }, [visible]);

    if (!visible) return null;

    const found = count > 0;
    // Bulunanların kategori dağılımı, çoktan aza
    const summary = Object.entries(
        categories.reduce<Record<string, number>>((acc, key) => {
            acc[key] = (acc[key] ?? 0) + 1;
            return acc;
        }, {})
    ).sort((a, b) => b[1] - a[1]);

    return (
        <Modal transparent animationType="none" visible={visible} onRequestClose={onClose}>
            <Pressable style={sr.overlay} onPress={onClose}>
                <Animated.View style={[sr.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
                    <Pressable onPress={() => { }}>
                        <View style={[sr.iconWrap, found ? sr.iconWrapGreen : sr.iconWrapBlue]}>
                            <Ionicons
                                name={found ? "images-outline" : "checkmark-circle-outline"}
                                size={28}
                                color={found ? fg("#16A34A") : fg("#2F80ED")}
                            />
                        </View>
                        <Text style={sr.title}>{t("settings.scanTitle")}</Text>
                        <Text style={sr.body}>
                            {found
                                ? t("settings.scanFound", { count })
                                : t("settings.scanNotFound")}
                        </Text>
                        {summary.length > 0 && (
                            <View style={sr.summary}>
                                {summary.map(([key, n]) => (
                                    <View key={key} style={sr.summaryRow}>
                                        <Text style={sr.summaryLabel}>{t(`categories.${key}`)}</Text>
                                        <Text style={sr.summaryCount}>{n}</Text>
                                    </View>
                                ))}
                            </View>
                        )}
                        {dated > 0 && (
                            <Text style={sr.body}>📅 {t("settings.scanDates", { count: dated })}</Text>
                        )}
                        <Pressable
                            style={({ pressed }) => [sr.btn, pressed && sr.btnPressed]}
                            onPress={onClose}
                        >
                            <Text style={sr.btnText}>{t("common.ok")}</Text>
                        </Pressable>
                    </Pressable>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

const sr = themed({
    summary: {
        alignSelf: "stretch",
        backgroundColor: "#F5F7FA",
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 6,
        marginBottom: 16,
    },
    summaryRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 5 },
    summaryLabel: { fontSize: 14, fontWeight: "600", color: "#374151" },
    summaryCount: { fontSize: 14, fontWeight: "900", color: "#111" },
    overlay: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.45)",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 32,
    },
    card: {
        width: "100%",
        backgroundColor: "#fff",
        borderRadius: 22,
        padding: 24,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 24,
        elevation: 12,
    },
    iconWrap: {
        width: 58,
        height: 58,
        borderRadius: 18,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 16,
        alignSelf: "center",
    },
    iconWrapGreen: {
        backgroundColor: "#DCFCE7",
    },
    iconWrapBlue: {
        backgroundColor: "#EEF4FF",
    },
    title: {
        fontSize: 16,
        fontWeight: "800",
        color: "#111",
        textAlign: "center",
        marginBottom: 8,
    },
    body: {
        fontSize: 13,
        color: "#6B7280",
        fontWeight: "500",
        textAlign: "center",
        marginBottom: 24,
    },
    btn: {
        width: "100%",
        height: 46,
        borderRadius: 13,
        backgroundColor: "#111",
        alignItems: "center",
        justifyContent: "center",
    },
    btnPressed: { opacity: 0.75 },
    btnText: {
        fontSize: 14,
        fontWeight: "700",
        color: "#fff",
    },
});

// ── How To Use Modal ──────────────────────────────────────────────────────────

const HOW_TO_VIDEO_URL = "https://www.youtube.com/watch?v=bhGcRgHWeUc";

function HowToUseModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
    const { t } = useTranslation();

    const steps = [
        { icon: "camera-outline" as const, title: t("settings.howStep1Title"), desc: t("settings.howStep1Desc") },
        { icon: "albums-outline" as const, title: t("settings.howStep2Title"), desc: t("settings.howStep2Desc") },
        { icon: "folder-outline" as const, title: t("settings.howStep3Title"), desc: t("settings.howStep3Desc") },
        { icon: "star-outline" as const, title: t("settings.howStep4Title"), desc: t("settings.howStep4Desc") },
        { icon: "lock-closed-outline" as const, title: t("settings.howStep5Title"), desc: t("settings.howStep5Desc") },
    ];

    return (
        <Modal
            transparent
            animationType="slide"
            visible={visible}
            onRequestClose={onClose}
        >
            <View style={hw.overlay}>
                <Pressable style={hw.backdrop} onPress={onClose} />
                <View style={hw.sheet}>
                    {/* Handle */}
                    <View style={hw.handle} />

                    {/* Header */}
                    <View style={hw.header}>
                        <View style={hw.iconWrap}>
                            <Ionicons name="book-outline" size={22} color={fg("#2F80ED")} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={hw.title}>{t("settings.howToUse")}</Text>
                            <Text style={hw.subtitle}>{t("settings.howToUseSubtitle")}</Text>
                        </View>
                        <Pressable onPress={onClose} hitSlop={14}>
                            <Ionicons name="close" size={22} color={fg("#9AA0A6")} />
                        </Pressable>
                    </View>

                    {/* Steps — hepsi tek ScrollView içinde */}
                    <ScrollView
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={hw.scrollContent}
                        bounces={false}
                    >
                        {steps.map((step, i) => (
                            <View key={i} style={hw.step}>
                                <View style={hw.stepLeft}>
                                    <View style={hw.stepNumWrap}>
                                        <Text style={hw.stepNum}>{i + 1}</Text>
                                    </View>
                                    {i < steps.length - 1 && <View style={hw.stepLine} />}
                                </View>
                                <View style={hw.stepIconWrap}>
                                    <Ionicons name={step.icon} size={20} color={fg("#2F80ED")} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={hw.stepTitle}>{step.title}</Text>
                                    <Text style={hw.stepDesc}>{step.desc}</Text>
                                </View>
                            </View>
                        ))}

                        {/* Video butonu — link gizli, sadece buton görünür */}
                        <Pressable
                            style={({ pressed }) => [hw.videoBtn, pressed && { opacity: 0.75 }]}
                            onPress={() => Linking.openURL(HOW_TO_VIDEO_URL).catch(() => {})}
                        >
                            <Ionicons name="logo-youtube" size={22} color={fg("#FF0000")} />
                            <Text style={hw.videoBtnText}>{t("settings.watchVideo")}</Text>
                        </Pressable>

                        {/* Close button — ScrollView içinde, her zaman görünür */}
                        <Pressable
                            style={({ pressed }) => [hw.closeBtn, pressed && { opacity: 0.75 }]}
                            onPress={onClose}
                        >
                            <Text style={hw.closeBtnText}>{t("common.close")}</Text>
                        </Pressable>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

const hw = themed({
    overlay: {
        flex: 1,
        justifyContent: "flex-end",
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: "rgba(0,0,0,0.45)",
    },
    sheet: {
        backgroundColor: "#fff",
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: 0,
        maxHeight: "80%",
        shadowColor: "#000",
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.1,
        shadowRadius: 16,
        elevation: 16,
    },
    handle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: "#E0E0E0",
        alignSelf: "center",
        marginBottom: 16,
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 20,
        paddingBottom: 16,
        borderBottomWidth: 1,
        borderBottomColor: "#EEF0F3",
    },
    iconWrap: {
        width: 42,
        height: 42,
        borderRadius: 13,
        backgroundColor: "#EEF4FF",
        alignItems: "center",
        justifyContent: "center",
    },
    title: { fontSize: 16, fontWeight: "900", color: "#111" },
    subtitle: { fontSize: 12, color: "#9AA0A6", fontWeight: "600", marginTop: 2 },
    scrollContent: { paddingBottom: 32 },
    step: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        marginBottom: 20,
    },
    stepLeft: {
        alignItems: "center",
        width: 22,
    },
    stepNumWrap: {
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: "#2F80ED",
        alignItems: "center",
        justifyContent: "center",
    },
    stepLine: {
        width: 2,
        flex: 1,
        minHeight: 24,
        backgroundColor: "#D6E4FF",
        marginTop: 4,
    },
    stepNum: { fontSize: 11, fontWeight: "900", color: "#fff" },
    stepIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 12,
        backgroundColor: "#EEF4FF",
        alignItems: "center",
        justifyContent: "center",
        marginTop: -7,
    },
    stepTitle: { fontSize: 13, fontWeight: "800", color: "#111", marginBottom: 3 },
    stepDesc: { fontSize: 12, color: "#6B7280", fontWeight: "600", lineHeight: 17 },
    videoBtn: {
        height: 48,
        borderRadius: 14,
        backgroundColor: "#FFF1F0",
        borderWidth: 1,
        borderColor: "#FFD6D2",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        marginTop: 4,
        marginBottom: 12,
    },
    videoBtnText: { fontSize: 14, fontWeight: "800", color: "#D93025" },
    closeBtn: {
        height: 48,
        borderRadius: 14,
        backgroundColor: "#111",
        alignItems: "center",
        justifyContent: "center",
        marginTop: 4,
        marginBottom: 16,
    },
    closeBtnText: { fontSize: 14, fontWeight: "700", color: "#fff" },
});