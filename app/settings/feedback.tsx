import { SafeAreaView } from "react-native-safe-area-context";
import {
    View,
    Text,
    TextInput,
    Pressable,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
    Animated,
} from "react-native";
import { useState, useRef } from "react";

const FORMSPREE_URL = "https://formspree.io/f/xojkkrqv";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "../../src/i18n/useTranslation";
import { fg, themed } from "../../src/theme/theme";

export default function FeedbackScreen() {
    const { t } = useTranslation();
    const router = useRouter();

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [message, setMessage] = useState("");
    const [errors, setErrors] = useState<{ name?: string; email?: string; message?: string }>({});
    const [sent, setSent] = useState(false);
    const [sending, setSending] = useState(false);

    const successScale = useRef(new Animated.Value(0.8)).current;
    const successOpacity = useRef(new Animated.Value(0)).current;

    const validate = () => {
        const e: typeof errors = {};
        if (!name.trim()) e.name = t("feedback.nameRequired");
        if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
            e.email = t("feedback.emailRequired");
        if (!message.trim()) e.message = t("feedback.messageRequired");
        setErrors(e);
        return Object.keys(e).length === 0;
    };

    const handleSend = async () => {
        if (!validate()) return;
        setSending(true);

        try {
            const res = await fetch(FORMSPREE_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json", Accept: "application/json" },
                body: JSON.stringify({ name, email, message }),
            });

            if (res.ok) {
                setSent(true);
                Animated.parallel([
                    Animated.spring(successScale, {
                        toValue: 1,
                        damping: 14,
                        stiffness: 180,
                        useNativeDriver: true,
                    }),
                    Animated.timing(successOpacity, {
                        toValue: 1,
                        duration: 250,
                        useNativeDriver: true,
                    }),
                ]).start();
            } else {
                alert(t("feedback.sendError"));
            }
        } catch {
            alert(t("feedback.sendError"));
        } finally {
            setSending(false);
        }
    };

    if (sent) {
        return (
            <SafeAreaView style={styles.safe}>
                <Animated.View
                    style={[styles.successWrap, { transform: [{ scale: successScale }], opacity: successOpacity }]}
                >
                    <View style={styles.successIconWrap}>
                        <Ionicons name="checkmark-circle" size={56} color={fg("#2F80ED")} />
                    </View>
                    <Text style={styles.successTitle}>{t("feedback.thanksTitle")}</Text>
                    <Text style={styles.successBody}>{t("feedback.thanksMessage")}</Text>
                    <Pressable
                        style={({ pressed }) => [styles.backBtn, pressed && styles.btnPressed]}
                        onPress={() => router.back()}
                    >
                        <Text style={styles.backBtnText}>{t("common.close")}</Text>
                    </Pressable>
                </Animated.View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safe}>
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Header */}
                    <View style={styles.header}>
                        <Pressable style={styles.closeBtn} onPress={() => router.back()}>
                            <Ionicons name="chevron-back" size={20} color={fg("#111")} />
                        </Pressable>
                        <View style={styles.headerIconWrap}>
                            <Ionicons name="chatbubble-ellipses-outline" size={28} color={fg("#2F80ED")} />
                        </View>
                        <Text style={styles.title}>{t("feedback.title")}</Text>
                        <Text style={styles.subtitle}>{t("feedback.subtitle")}</Text>
                    </View>

                    {/* Form */}
                    <View style={styles.form}>
                        {/* Name */}
                        <View style={styles.fieldWrap}>
                            <Text style={styles.label}>{t("feedback.fullName")}</Text>
                            <View style={[styles.inputWrap, !!errors.name && styles.inputWrapError]}>
                                <Ionicons name="person-outline" size={16} color={fg("#9AA0A6")} style={styles.inputIcon} />
                                <TextInput
                                    value={name}
                                    onChangeText={(v) => { setName(v); setErrors((e) => ({ ...e, name: undefined })); }}
                                    placeholder={t("feedback.fullNamePlaceholder")}
                                    placeholderTextColor="#9AA0A6"
                                    style={styles.input}
                                    returnKeyType="next"
                                />
                            </View>
                            {!!errors.name && <Text style={styles.errorText}>{errors.name}</Text>}
                        </View>

                        {/* Email */}
                        <View style={styles.fieldWrap}>
                            <Text style={styles.label}>{t("feedback.email")}</Text>
                            <View style={[styles.inputWrap, !!errors.email && styles.inputWrapError]}>
                                <Ionicons name="mail-outline" size={16} color={fg("#9AA0A6")} style={styles.inputIcon} />
                                <TextInput
                                    value={email}
                                    onChangeText={(v) => { setEmail(v); setErrors((e) => ({ ...e, email: undefined })); }}
                                    placeholder={t("feedback.emailPlaceholder")}
                                    placeholderTextColor="#9AA0A6"
                                    keyboardType="email-address"
                                    autoCapitalize="none"
                                    style={styles.input}
                                    returnKeyType="next"
                                />
                            </View>
                            {!!errors.email && <Text style={styles.errorText}>{errors.email}</Text>}
                        </View>

                        {/* Message */}
                        <View style={styles.fieldWrap}>
                            <Text style={styles.label}>{t("feedback.message")}</Text>
                            <View style={[styles.inputWrap, styles.textAreaWrap, !!errors.message && styles.inputWrapError]}>
                                <TextInput
                                    value={message}
                                    onChangeText={(v) => { setMessage(v); setErrors((e) => ({ ...e, message: undefined })); }}
                                    placeholder={t("feedback.messagePlaceholder")}
                                    placeholderTextColor="#9AA0A6"
                                    style={[styles.input, styles.textArea]}
                                    multiline
                                    textAlignVertical="top"
                                />
                            </View>
                            {!!errors.message && <Text style={styles.errorText}>{errors.message}</Text>}
                        </View>

                        {/* Send button */}
                        <Pressable
                            style={({ pressed }) => [styles.sendBtn, pressed && styles.btnPressed, sending && styles.sendingBtn]}
                            onPress={handleSend}
                            disabled={sending}
                        >
                            {sending ? (
                                <Text style={styles.sendBtnText}>{t("feedback.sending")}</Text>
                            ) : (
                                <>
                                    <Ionicons name="send-outline" size={16} color="#fff" />
                                    <Text style={styles.sendBtnText}>{t("feedback.send")}</Text>
                                </>
                            )}
                        </Pressable>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = themed({
    safe: { flex: 1, backgroundColor: "#fff" },
    scroll: { flex: 1 },
    scrollContent: { paddingBottom: 40 },

    header: {
        alignItems: "center",
        paddingTop: 20,
        paddingHorizontal: 24,
        paddingBottom: 28,
    },
    closeBtn: {
        alignSelf: "flex-start",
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
    headerIconWrap: {
        width: 64,
        height: 64,
        borderRadius: 20,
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
        marginBottom: 6,
    },
    subtitle: {
        fontSize: 14,
        color: "#6B7280",
        fontWeight: "500",
        textAlign: "center",
        lineHeight: 20,
    },

    form: {
        paddingHorizontal: 20,
        gap: 4,
    },
    fieldWrap: {
        marginBottom: 16,
    },
    label: {
        fontSize: 13,
        fontWeight: "700",
        color: "#374151",
        marginBottom: 8,
    },
    inputWrap: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#F7F8FA",
        borderRadius: 14,
        borderWidth: 1,
        borderColor: "#E5E7EB",
        paddingHorizontal: 12,
        minHeight: 50,
    },
    inputWrapError: {
        borderColor: "#E53935",
        backgroundColor: "#FFF8F8",
    },
    inputIcon: {
        marginRight: 8,
    },
    input: {
        flex: 1,
        fontSize: 14,
        color: "#111",
        paddingVertical: 12,
    },
    textAreaWrap: {
        alignItems: "flex-start",
        paddingTop: 4,
    },
    textArea: {
        height: 120,
        paddingTop: 10,
    },
    errorText: {
        fontSize: 12,
        color: "#E53935",
        fontWeight: "600",
        marginTop: 5,
        marginLeft: 4,
    },

    sendBtn: {
        height: 52,
        borderRadius: 16,
        backgroundColor: "#2F80ED",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        marginTop: 8,
        shadowColor: "#2F80ED",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 12,
        elevation: 4,
    },
    sendingBtn: {
        backgroundColor: "#7DB3F5",
    },
    btnPressed: { opacity: 0.8 },
    sendBtnText: {
        color: "#fff",
        fontSize: 15,
        fontWeight: "800",
    },

    // Success state
    successWrap: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 32,
        gap: 12,
    },
    successIconWrap: {
        width: 88,
        height: 88,
        borderRadius: 28,
        backgroundColor: "#EEF4FF",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 8,
    },
    successTitle: {
        fontSize: 22,
        fontWeight: "900",
        color: "#111",
        textAlign: "center",
    },
    successBody: {
        fontSize: 14,
        color: "#6B7280",
        fontWeight: "500",
        textAlign: "center",
        lineHeight: 22,
    },
    backBtn: {
        marginTop: 16,
        height: 50,
        paddingHorizontal: 32,
        borderRadius: 14,
        backgroundColor: "#111",
        alignItems: "center",
        justifyContent: "center",
    },
    backBtnText: {
        color: "#fff",
        fontWeight: "800",
        fontSize: 15,
    },
});