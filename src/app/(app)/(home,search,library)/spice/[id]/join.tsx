import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { errorMessage } from "@/api/client";
import { Api } from "@/api/endpoints";
import { firstName } from "@/spice/blend";
import { BlendFaces } from "@/spice/BlendFaces";
import { invitesChanged } from "@/spice/BlendInvites";
import { SpiceArt } from "@/spice/SpiceArt";
import { EmptyState, Skeleton } from "@/ui/bits";
import { Button } from "@/ui/Button";
import { Icon } from "@/ui/Icon";
import { toast } from "@/ui/overlays";
import { Press } from "@/ui/Press";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { colors } from "@/ui/theme";

/**
 * Where an invite lands (a tap on one, or its link): who's in it and who asked,
 * and a yes or a no. Joining mixes in how they listen, for the others to see,
 * so it's asked rather than done.
 */
export default function JoinSpice() {
  const { id, key } = useLocalSearchParams<{ id: string; key?: string }>();
  const q = useQuery({ queryKey: ["spice-join", id, key ?? null], queryFn: () => Api.blendPreview(id, key) });
  const [busy, setBusy] = useState<"join" | "no">();
  const { width } = useWindowDimensions();
  const art = Math.round(Math.min(width * 0.56, 240));
  const data = q.data;

  // Already in it: straight there.
  useEffect(() => {
    if (data?.joined) router.replace(`/spice/${id}`);
  }, [data?.joined, id]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));

  async function join() {
    setBusy("join");
    try {
      await Api.joinSpice(id, key);
      invitesChanged(true);
      router.replace(`/spice/${id}`);
    } catch (e) {
      toast(errorMessage(e) || "Couldn't join it. Try again?", "error");
      setBusy(undefined);
    }
  }

  async function no() {
    setBusy("no");
    // Without an invite of their own (just the link) there's nothing to turn down.
    await Api.removeSpiceInvite(id, "me").catch(() => {});
    invitesChanged(false);
    leave();
  }

  if (q.isError)
    return (
      <Screen back>
        <EmptyState
          icon="link"
          title="That invite doesn't work any more"
          body="The link may have been changed, or the Spice deleted. Ask whoever sent it for a new one."
        />
      </Screen>
    );

  return (
    <Screen back>
      {!data || data.joined ? (
        <View style={[styles.join, { gap: 14 }]} accessibilityState={{ busy: true }}>
          <Skeleton width={art} height={art} radius={16} />
          <Skeleton width={160} height={14} />
          <Skeleton width={240} height={30} />
        </View>
      ) : (
        <Animated.View entering={FadeIn.duration(240)} style={styles.join}>
          <View style={{ width: art, height: art, borderRadius: 16, overflow: "hidden", marginBottom: 22 }}>
            <SpiceArt name={data.name} covers={data.covers} people={data.people} />
          </View>
          <Text variant="subhead" weight={600} color={colors.tint} align="center">
            {data.invitedBy ? `${data.invitedBy.name} asked you to join` : "You're invited to"}
          </Text>
          <Text variant="title1" align="center" style={{ marginTop: 4, marginBottom: 10 }}>
            {data.name}
          </Text>
          <Text variant="callout" color={colors.text2} align="center">
            Harmoni blends how you all listen into one mix you share, made fresh every day. Everyone in it can see what&apos;s in it, and
            whose taste each song came from.
          </Text>

          <View style={styles.people} accessibilityLabel="Who's in it">
            {data.people.map((p) => (
              <View key={p.id} style={styles.person}>
                <BlendFaces people={[p]} size={40} />
                <Text variant="footnote" color={colors.text2} numberOfLines={1}>
                  {firstName(p.name)}
                </Text>
              </View>
            ))}
            <View style={styles.person}>
              <View style={styles.you}>
                <Icon name="plus" size={18} color={colors.text2} />
              </View>
              <Text variant="footnote" color={colors.text2}>
                You
              </Text>
            </View>
          </View>

          <View style={{ alignSelf: "stretch", gap: 10 }}>
            <Button label="Join" icon="spice" size="lg" onPress={join} loading={busy === "join"} disabled={!!busy} />
            <Button label="Not now" variant="secondary" size="lg" onPress={no} loading={busy === "no"} disabled={!!busy} />
          </View>
          <Press
            onPress={() => router.push("/settings/recommendations")}
            feedback="tap"
            scaleTo={1}
            dim
            style={{ marginTop: 18, padding: 6 }}
          >
            <Text variant="footnote" color={colors.text2} style={{ textDecorationLine: "underline" }}>
              What Harmoni learns from your listening
            </Text>
          </Press>
        </Animated.View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  join: { alignItems: "center", paddingTop: 16, paddingBottom: 40 },
  people: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 14, marginTop: 24, marginBottom: 28 },
  person: { alignItems: "center", gap: 6, width: 56 },
  you: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.text3,
    alignItems: "center",
    justifyContent: "center",
  },
});
