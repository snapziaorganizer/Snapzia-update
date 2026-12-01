import { SafeAreaView } from "react-native-safe-area-context";
import { ScrollView, Text, View, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Linking } from "react-native";
import { useTranslation } from "../../src/i18n/useTranslation";
import { fg, themed } from "../../src/theme/theme";

type SectionProps = {
    title: string;
    body: string;
    icon: keyof typeof Ionicons.glyphMap;
};

function Section({ title, body, icon }: SectionProps) {
    return (
        <View style={styles.section}>
            <View style={styles.sectionHeader}>
                <View style={styles.sectionIconWrap}>
                    <Ionicons name={icon} size={16} color={fg("#2F80ED")} />
                </View>
                <Text style={styles.sectionTitle}>{title}</Text>
            </View>
            <Text style={styles.sectionBody}>{body}</Text>
        </View>
    );
}

export default function PrivacyScreen() {
    const { t } = useTranslation();
    const router = useRouter();

    const sections: SectionProps[] = [
        { title: t("privacy.s1Title"), body: t("privacy.s1Body"), icon: "server-outline" },
        { title: t("privacy.s2Title"), body: t("privacy.s2Body"), icon: "images-outline" },
        { title: t("privacy.s3Title"), body: t("privacy.s3Body"), icon: "notifications-outline" },
        { title: t("privacy.s4Title"), body: t("privacy.s4Body"), icon: "share-social-outline" },
        { title: t("privacy.s5Title"), body: t("privacy.s5Body"), icon: "shield-checkmark-outline" },
        { title: t("privacy.s6Title"), body: t("privacy.s6Body"), icon: "people-outline" },
        { title: t("privacy.s7Title"), body: t("privacy.s7Body"), icon: "refresh-outline" },
    ];

    return (
        <SafeAreaView style={styles.safe}>
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* Header */}
                <View style={styles.header}>
                    <Pressable style={styles.closeBtn} onPress={() => router.back()}>
                        <Ionicons name="chevron-back" size={20} color={fg("#111")} />
                    </Pressable>

                    <View style={styles.heroWrap}>
                        <View style={styles.heroIconWrap}>
                            <Ionicons name="shield-checkmark" size={32} color={fg("#2F80ED")} />
                        </View>
                        <Text style={styles.title}>{t("privacy.title")}</Text>
                        <Text style={styles.lastUpdated}>{t("privacy.lastUpdated")}</Text>
                        <View style={styles.introBubble}>
                            <Text style={styles.introText}>{t("privacy.intro")}</Text>
                        </View>
                    </View>
                </View>

                {/* Sections */}
                <View style={styles.sectionsWrap}>
                    {sections.map((s, i) => (
                        <Section key={i} {...s} />
                    ))}
                </View>

                {/* Contact */}
                <View style={styles.contactCard}>
                    <View style={styles.contactIconWrap}>
                        <Ionicons name="mail-outline" size={20} color={fg("#2F80ED")} />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.contactLabel}>{t("privacy.s8Title")}</Text>
                        <Pressable onPress={() => Linking.openURL("mailto:snapziaorganizer@gmail.com")}>
                            <Text style={styles.contactEmail}>{t("privacy.contact")}</Text>
                        </Pressable>
                    </View>
                </View>

                <Text style={styles.footer}>SnapZia · {t("privacy.lastUpdated")}</Text>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = themed({
    safe: { flex: 1, backgroundColor: "#fff" },
    scroll: { flex: 1 },
    scrollContent: { paddingBottom: 48 },

    header: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 8,
    },
    closeBtn: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: "#F7F8FA",
        borderWidth: 0.5,
        borderColor: "#E5E7EB",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 20,
    },
    heroWrap: {
        alignItems: "center",
        paddingBottom: 8,
    },
    heroIconWrap: {
        width: 68,
        height: 68,
        borderRadius: 22,
        backgroundColor: "#EEF4FF",
        borderWidth: 1,
        borderColor: "#D6E4FF",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 14,
    },
    title: {
        fontSize: 22,
        fontWeight: "900",
        color: "#111",
        marginBottom: 4,
        textAlign: "center",
    },
    lastUpdated: {
        fontSize: 12,
        color: "#9AA0A6",
        fontWeight: "600",
        marginBottom: 16,
    },
    introBubble: {
        backgroundColor: "#F0F6FF",
        borderRadius: 14,
        borderWidth: 1,
        borderColor: "#D6E4FF",
        paddingHorizontal: 16,
        paddingVertical: 12,
        width: "100%",
    },
    introText: {
        fontSize: 13,
        color: "#1E4A8A",
        fontWeight: "600",
        lineHeight: 20,
        textAlign: "center",
    },

    sectionsWrap: {
        paddingHorizontal: 20,
        marginTop: 20,
        gap: 12,
    },
    section: {
        backgroundColor: "#F7F8FA",
        borderRadius: 16,
        borderWidth: 1,
        borderColor: "#EEF0F3",
        padding: 16,
    },
    sectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        marginBottom: 10,
    },
    sectionIconWrap: {
        width: 30,
        height: 30,
        borderRadius: 10,
        backgroundColor: "#EEF4FF",
        alignItems: "center",
        justifyContent: "center",
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: "800",
        color: "#111",
        flex: 1,
    },
    sectionBody: {
        fontSize: 13,
        color: "#4B5563",
        lineHeight: 21,
        fontWeight: "500",
    },

    contactCard: {
        marginHorizontal: 20,
        marginTop: 20,
        backgroundColor: "#EEF4FF",
        borderRadius: 16,
        borderWidth: 1,
        borderColor: "#D6E4FF",
        padding: 16,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
    },
    contactIconWrap: {
        width: 42,
        height: 42,
        borderRadius: 14,
        backgroundColor: "#fff",
        borderWidth: 1,
        borderColor: "#D6E4FF",
        alignItems: "center",
        justifyContent: "center",
    },
    contactLabel: {
        fontSize: 13,
        fontWeight: "700",
        color: "#374151",
        marginBottom: 2,
    },
    contactEmail: {
        fontSize: 14,
        fontWeight: "800",
        color: "#2F80ED",
    },

    footer: {
        textAlign: "center",
        fontSize: 12,
        color: "#9AA0A6",
        fontWeight: "600",
        marginTop: 28,
    },
});