import { memo } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import type { UserCard } from "@/api/types";
import { Avatar } from "@/profile/Avatar";
import { Text } from "@/ui/Text";
import { colors } from "@/ui/theme";

type Face = Pick<UserCard, "id" | "name" | "avatarUrl" | "accent">;

/**
 * The people in a Shared Spice, overlapping, its maker first. Past `max` the last
 * one is a "+3". `pending` people (asked, not in yet) are greyed out.
 */
export const BlendFaces = memo(function BlendFaces({
  people,
  size,
  max = 4,
  pending,
  ring = colors.bg,
  ringWidth = Math.max(1.5, size * 0.07),
  style,
}: {
  people: Face[];
  size: number;
  max?: number;
  pending?: Set<string>;
  /** The colour around each face, to set it off from the one behind. */
  ring?: string;
  ringWidth?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const shown = people.slice(0, people.length > max ? max - 1 : max);
  const more = people.length - shown.length;
  const outer = size + ringWidth * 2;
  const overlap = size * 0.28;
  const slot = (i: number): ViewStyle => ({
    width: outer,
    height: outer,
    borderRadius: outer / 2,
    padding: ringWidth,
    backgroundColor: ring,
    marginLeft: i ? -overlap - ringWidth * 2 : 0,
  });
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", flexShrink: 0 }, style]} importantForAccessibility="no-hide-descendants">
      {shown.map((p, i) => (
        <View key={p.id} style={[slot(i), pending?.has(p.id) ? ({ filter: [{ grayscale: 1 }, { brightness: 0.55 }] } as object) : null]}>
          <Avatar name={p.name} url={p.avatarUrl} accent={p.accent} size={size} />
        </View>
      ))}
      {more > 0 ? (
        <View style={slot(shown.length)}>
          <View
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: colors.surface3,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text size={size * 0.36} weight={600} style={{ lineHeight: size * 0.44 }}>
              +{more}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
});
