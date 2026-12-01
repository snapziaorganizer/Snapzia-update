import { Pressable, Text, View } from "react-native";
import { themed } from "../../theme/theme";

type Props = {
  label: string;
  count?: number;
  active?: boolean;
  onPress?: () => void;
};

export default function CategoryChip({ label, count = 0, active, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        active && styles.activeChip,
        !active && styles.inactiveChip,
      ]}
    >
      <Text style={[styles.text, active && styles.activeText]}>{label}</Text>
      <View style={[styles.countBadge, active && styles.countBadgeActive]}>
        <Text style={[styles.countText, active && styles.countTextActive]}>
          {count}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = themed({
  chip: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
    flexDirection: "row",
    gap: 6,
  },
  inactiveChip: {
    backgroundColor: "#F5F7FA",
    borderWidth: 1,
    borderColor: "#E6E8EC",
  },
  activeChip: {
    backgroundColor: "#2F80ED",
    borderWidth: 1,
    borderColor: "#2F80ED",
    shadowColor: "#2F80ED",
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  text: {
    fontSize: 12,
    color: "#4B5563",
    fontWeight: "500",
    letterSpacing: 0.2,
  },
  activeText: {
    color: "#FFFFFF",
  },
  countBadge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: "#E6E8EC",
    alignItems: "center",
    justifyContent: "center",
  },
  countBadgeActive: {
    backgroundColor: "#FFFFFF",
  },
  countText: {
    fontSize: 10,
    color: "#4B5563",
    fontWeight: "700",
  },
  countTextActive: {
    color: "#2F80ED",
  },
});