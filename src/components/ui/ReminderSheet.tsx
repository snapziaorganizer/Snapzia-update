import React, { useEffect, useState } from "react";
import {
    Modal,
    View,
    Text,
    Pressable,
    TextInput,
    Platform,
    Alert,
    Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useReminders } from "../../store/useReminders";
import { useTranslation } from "../../i18n/useTranslation";
import { fg, themed } from "../../theme/theme";

type Props = {
    visible: boolean;
    screenshotId: string;
    screenshotUri: string;
    defaultTitle?: string;
    defaultDate?: Date | null; // metinden bulunan tarih
    onClose: () => void;
    onNoQuota: () => void; // kota yoksa parent'a bildir (video/premium modal açılır)
    onSuccess: () => void;
};

export default function ReminderSheet({
    visible,
    screenshotId,
    screenshotUri,
    defaultTitle = "",
    defaultDate,
    onClose,
    onNoQuota,
    onSuccess,
}: Props) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const { createReminder, quota, isPremium, hasQuota } = useReminders();

    const [title, setTitle] = useState(defaultTitle);
    const [date, setDate] = useState<Date>(() => {
        const d = new Date();
        d.setHours(d.getHours() + 1, 0, 0, 0); // varsayılan: 1 saat sonra
        return d;
    });
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [showTimePicker, setShowTimePicker] = useState(false);
    const [saving, setSaving] = useState(false);

    // Acilista onerilen tarihi doldur; oneri yoksa varsayilana don
    useEffect(() => {
        if (!visible) return;
        if (defaultDate) {
            setDate(new Date(defaultDate));
            return;
        }
        const d = new Date();
        d.setHours(d.getHours() + 1, 0, 0, 0);
        setDate(d);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible, defaultDate?.getTime()]);

    const handleSave = async () => {
        if (!hasQuota) {
            onNoQuota();
            return;
        }

        const trimmed = title.trim();
        if (!trimmed.length) {
            Alert.alert(t("common.errorTitle"), t("common.requiredField"));
            return;
        }

        if (date.getTime() <= Date.now()) {
            Alert.alert(t("common.errorTitle"), t("reminders.pastDateError"));
            return;
        }

        setSaving(true);
        const result = await createReminder({
            screenshotId,
            screenshotUri,
            title: trimmed,
            dueDate: date,
        });
        setSaving(false);

        if (result.success) {
            onSuccess();
            onClose();
        } else if (result.error === "no_quota") {
            onNoQuota();
        } else if (result.error === "permission_denied") {
            Alert.alert(
                t("reminders.permissionTitle"),
                t("reminders.permissionBody"),
                [
                    { text: t("common.cancel"), style: "cancel" },
                    {
                        text: t("reminders.openSettings"),
                        onPress: () => Linking.openSettings(),
                    },
                ]
            );
        } else {
            Alert.alert(t("common.errorTitle"), t("reminders.scheduleFailed"));
        }
    };

    const onDateChange = (_: DateTimePickerEvent, selected?: Date) => {
        setShowDatePicker(false);
        if (selected) {
            const next = new Date(date);
            next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
            setDate(next);
        }
    };

    const onTimeChange = (_: DateTimePickerEvent, selected?: Date) => {
        setShowTimePicker(false);
        if (selected) {
            const next = new Date(date);
            next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
            setDate(next);
        }
    };

    const formattedDate = date.toLocaleDateString(undefined, {
        day: "2-digit",
        month: "long",
        year: "numeric",
    });

    const formattedTime = date.toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
    });

    const quotaLabel = isPremium
        ? t("reminders.quotaUnlimited")
        : t("reminders.quotaRemaining", { count: quota });

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            presentationStyle="overFullScreen"
            statusBarTranslucent
            onRequestClose={onClose}
        >
            <Pressable style={styles.overlay} onPress={onClose}>
                <Pressable
                    style={[styles.sheet, { paddingBottom: Math.max(18, insets.bottom + 12) }]}
                    onPress={() => {}}
                >
                    {/* Header */}
                    <View style={styles.headerRow}>
                        <View style={styles.headerLeft}>
                            <View style={styles.headerIcon}>
                                <Ionicons name="alarm-outline" size={18} color={fg("#2F80ED")} />
                            </View>
                            <Text style={styles.headerTitle}>{t("reminders.createTitle")}</Text>
                        </View>
                        <Pressable onPress={onClose} hitSlop={10}>
                            <Ionicons name="close" size={22} color={fg("#111")} />
                        </Pressable>
                    </View>

                    {/* Kota badge */}
                    <View style={[styles.quotaBadge, isPremium && styles.quotaBadgePremium]}>
                        <Ionicons
                            name={isPremium ? "infinite" : "ticket-outline"}
                            size={13}
                            color={isPremium ? fg("#7C3AED") : fg("#2F80ED")}
                        />
                        <Text style={[styles.quotaText, isPremium && styles.quotaTextPremium]}>
                            {quotaLabel}
                        </Text>
                    </View>

                    {/* Başlık input */}
                    <Text style={styles.label}>{t("reminders.titleLabel")}</Text>
                    <TextInput
                        style={styles.input}
                        value={title}
                        onChangeText={setTitle}
                        placeholder={t("reminders.titlePlaceholder")}
                        placeholderTextColor="#9AA0A6"
                        maxLength={80}
                    />

                    {/* Tarih & Saat */}
                    <Text style={styles.label}>{t("reminders.dateTimeLabel")}</Text>
                    <View style={styles.dateRow}>
                        <Pressable style={styles.datePill} onPress={() => setShowDatePicker(true)}>
                            <Ionicons name="calendar-outline" size={16} color={fg("#2F80ED")} />
                            <Text style={styles.datePillText}>{formattedDate}</Text>
                        </Pressable>
                        <Pressable style={styles.datePill} onPress={() => setShowTimePicker(true)}>
                            <Ionicons name="time-outline" size={16} color={fg("#2F80ED")} />
                            <Text style={styles.datePillText}>{formattedTime}</Text>
                        </Pressable>
                    </View>

                    {/* Native pickers (Android: inline / iOS: spinner) */}
                    {showDatePicker && (
                        <DateTimePicker
                            value={date}
                            mode="date"
                            display={Platform.OS === "ios" ? "spinner" : "default"}
                            minimumDate={new Date()}
                            onChange={onDateChange}
                        />
                    )}
                    {showTimePicker && (
                        <DateTimePicker
                            value={date}
                            mode="time"
                            display={Platform.OS === "ios" ? "spinner" : "default"}
                            onChange={onTimeChange}
                        />
                    )}

                    {/* Kaydet */}
                    <Pressable
                        style={[styles.saveBtn, (!hasQuota || saving) && styles.saveBtnDisabled]}
                        onPress={handleSave}
                        disabled={saving}
                    >
                        <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                        <Text style={styles.saveBtnText}>
                            {saving ? t("common.saving") : t("reminders.save")}
                        </Text>
                    </Pressable>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

const styles = themed({
    overlay: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.35)",
        justifyContent: "flex-end",
    },
    sheet: {
        backgroundColor: "#fff",
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 16,
    },
    headerRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 12,
    },
    headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
    headerIcon: {
        width: 36,
        height: 36,
        borderRadius: 12,
        backgroundColor: "#EEF4FF",
        alignItems: "center",
        justifyContent: "center",
    },
    headerTitle: { fontSize: 16, fontWeight: "800", color: "#111" },

    quotaBadge: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        alignSelf: "flex-start",
        backgroundColor: "#EEF4FF",
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 5,
        marginBottom: 16,
    },
    quotaBadgePremium: { backgroundColor: "#F5F0FF" },
    quotaText: { fontSize: 12, fontWeight: "700", color: "#2F80ED" },
    quotaTextPremium: { color: "#7C3AED" },

    label: {
        fontSize: 12,
        fontWeight: "800",
        color: "#6B7280",
        marginBottom: 8,
        textTransform: "uppercase",
        letterSpacing: 0.4,
    },
    input: {
        height: 48,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#E5E7EB",
        paddingHorizontal: 14,
        fontSize: 14,
        color: "#111",
        fontWeight: "600",
        marginBottom: 16,
        backgroundColor: "#F9FAFB",
    },

    dateRow: { flexDirection: "row", gap: 10, marginBottom: 20 },
    datePill: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#D6E4FF",
        backgroundColor: "#EEF4FF",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
    },
    datePillText: { fontSize: 13, fontWeight: "700", color: "#2F80ED" },

    saveBtn: {
        height: 50,
        borderRadius: 14,
        backgroundColor: "#2F80ED",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
    },
    saveBtnDisabled: { backgroundColor: "#9AA0A6" },
    saveBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});