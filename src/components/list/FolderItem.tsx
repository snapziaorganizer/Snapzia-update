import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "../../i18n/useTranslation";
import { fg, themed } from "../../theme/theme";

type Props = {
  title: string;
  count: number;
  isCustom?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
};

export default function FolderItem({ title, count, isCustom, onPress, onLongPress }: Props) {
  const { language } = useTranslation();
  const itemLabel = language === "tr" ? "öğe" : count === 1 ? "item" : "items";

  return (
    <Pressable
      style={[styles.row, isCustom && styles.customRow]}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
    >
      <Ionicons name="folder-open-outline" size={22} color={fg("#4F4F4F")} />
      <View style={styles.textWrap}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{title}</Text>
          <Ionicons
            name={isCustom ? "create-outline" : "layers-outline"}
            size={14}
            color={fg("#9AA0A6")}
          />
        </View>
        <Text style={styles.count}>{count} {itemLabel}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={fg("#BDBDBD")} />
    </Pressable>
  );
}

const styles = themed({
  row: {
    height: 54,
    borderRadius: 12,
    backgroundColor: "#F7F8FA",
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  customRow: { backgroundColor: "#F5F9FF", borderWidth: 1, borderColor: "#E3EEFF" },
  textWrap: { flex: 1 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { fontSize: 15, fontWeight: "600", color: "#333" },
  count: { fontSize: 12, color: "#777", marginTop: 2 },
});