import { Pressable, StyleSheet, Text, View } from "react-native";
import { Bookmark, ListChecks, Settings2, Store } from "lucide-react-native";

export type BottomTab = "catalogue" | "saved" | "list" | "preferences";

export interface BottomTabBarProps {
  active: BottomTab;
  onSelect(tab: BottomTab): void;
  uncheckedCount?: number;
  savedCount?: number;
}

interface TabDescriptor {
  key: BottomTab;
  label: string;
  Icon: typeof Store;
}

const tabs: readonly TabDescriptor[] = [
  { key: "catalogue", label: "Каталог", Icon: Store },
  { key: "saved", label: "Сохранённые", Icon: Bookmark },
  { key: "list", label: "Список", Icon: ListChecks },
  { key: "preferences", label: "Настройки", Icon: Settings2 },
];

export function BottomTabBar({ active, onSelect, uncheckedCount, savedCount }: BottomTabBarProps) {
  return (
    <View style={tabStyles.bar} accessibilityRole="tablist">
      {tabs.map(({ key, label, Icon }) => {
        const isActive = active === key;
        const badge = key === "list" && uncheckedCount ? uncheckedCount : key === "saved" && savedCount ? savedCount : 0;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: isActive }}
            onPress={() => onSelect(key)}
            style={tabStyles.tab}
          >
            <View style={tabStyles.iconWrap}>
              <Icon size={22} color={isActive ? "#1f6d4a" : "#667085"} />
              {badge > 0 ? (
                <View style={tabStyles.badge}>
                  <Text style={tabStyles.badgeText}>{badge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[tabStyles.label, isActive && tabStyles.labelActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const tabStyles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    minHeight: 64,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#d8dee8",
    backgroundColor: "#ffffff",
    paddingBottom: 8,
  },
  tab: { flex: 1, minWidth: 44, minHeight: 56, alignItems: "center", justifyContent: "center" },
  iconWrap: { position: "relative", minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 11, color: "#667085", marginTop: 2 },
  labelActive: { color: "#1f6d4a", fontWeight: "700" },
  badge: {
    position: "absolute", top: 2, right: 2, minWidth: 18, height: 18, paddingHorizontal: 4,
    borderRadius: 9, backgroundColor: "#a93226", alignItems: "center", justifyContent: "center",
  },
  badgeText: { color: "#ffffff", fontSize: 10, fontWeight: "700" },
});
