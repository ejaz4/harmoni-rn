import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { sized } from "@/lib/art";
import { Icon } from "@/ui/Icon";
import { Press } from "@/ui/Press";
import { Kicker, Text } from "@/ui/Text";
import { radius } from "@/ui/theme";
import { rhythmYear } from "./messages";

/** Rhythm's door on Home, like the web's banner: loud colour that drifts, so it reads as an event. */
export function RhythmCard({ covers, style }: { covers: string[]; style?: object }) {
  const year = rhythmYear();
  const drift = useSharedValue(0);
  useEffect(() => {
    drift.value = withRepeat(withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [drift]);
  const wash = useAnimatedStyle(() => ({ transform: [{ translateX: -120 * drift.value }, { rotate: `${-8 + 6 * drift.value}deg` }] }));
  const shown = covers.slice(0, 3);
  return (
    <Press onPress={() => router.push({ pathname: "/rhythm", params: { year: String(year) } })} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={`Rhythm ${year}: your year in music`} style={[styles.card, style]}>
      <Animated.View style={[styles.wash, wash]}>
        <LinearGradient colors={["#6d28d9", "#e11d48", "#f59e0b", "#16a34a", "#1d4ed8", "#6d28d9"]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <LinearGradient colors={["rgba(8,6,20,0.82)", "rgba(8,6,20,0.35)", "rgba(8,6,20,0)"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      {shown.length ? (
        <View style={styles.fan} pointerEvents="none">
          {shown.map((src, i) => (
            <Image
              key={`${src}-${i}`}
              source={{ uri: sized(src, 160) }}
              style={[styles.cover, { transform: [{ translateX: (i - 1) * 26 }, { rotate: `${(i - 1) * 9}deg` }], zIndex: 3 - i }]}
              contentFit="cover"
              transition={200}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.body}>
        <Kicker color="rgba(255,255,255,0.85)">Your year in music</Kicker>
        <Text size={38} weight={800} style={styles.title}>
          Rhythm <Text size={38} weight={400}>{year}</Text>
        </Text>
        <Text size={15} color="rgba(255,255,255,0.9)" style={{ alignSelf: "stretch" }}>
          Your top songs, artists and the moments in between, set to your own soundtrack.
        </Text>
        <View style={styles.cta}>
          <Icon name="play" size={16} color="#111" />
          <Text size={15} weight={700} color="#111">
            Play your Rhythm
          </Text>
        </View>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { overflow: "hidden", borderRadius: radius.xl, backgroundColor: "#0c0820", minHeight: 210 },
  wash: { position: "absolute", top: -80, bottom: -80, left: -60, width: 760 },
  body: { padding: 22, paddingRight: 120, gap: 6 },
  title: { letterSpacing: -1.6, lineHeight: 42, marginTop: 2 },
  cta: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", marginTop: 12, paddingHorizontal: 18, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: "#fff" },
  fan: { position: "absolute", right: 46, top: 0, bottom: 0, justifyContent: "center", alignItems: "center" },
  cover: { position: "absolute", width: 74, height: 74, borderRadius: 10 },
});
