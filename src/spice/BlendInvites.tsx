import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeInUp, FadeOut, LinearTransition } from "react-native-reanimated";

import { errorMessage } from "@/api/client";
import { Api } from "@/api/endpoints";
import type { BlendInvite } from "@/api/types";
import { libraryChanged } from "@/state/collections";
import { queryClient } from "@/state/query";
import { Button } from "@/ui/Button";
import { toast } from "@/ui/overlays";
import { Press } from "@/ui/Press";
import { Text } from "@/ui/Text";
import { colors, radius } from "@/ui/theme";
import { firstName } from "./blend";
import { SpiceArt } from "./SpiceArt";

/** Shared Spices you've been asked into and haven't answered. Looked at again when the app comes back. */
export const useSpiceInvites = () => useQuery({ queryKey: ["spice-invites"], queryFn: Api.spiceInvites });

/** Answering one: the invite goes, and joining puts the Spice in the library. */
export function invitesChanged(joined: boolean) {
  queryClient.invalidateQueries({ queryKey: ["spice-invites"] });
  if (joined) libraryChanged();
}

/**
 * Shared Spices they've been asked into, each with a yes and a no (Home and
 * Library, as the web has them). Tapping one opens it in full first.
 */
export function BlendInvites({ style }: { style?: StyleProp<ViewStyle> }) {
  const invites = useSpiceInvites();
  if (!invites.data?.length) return null;
  return (
    <Animated.View layout={LinearTransition.duration(220)} style={[{ gap: 10 }, style]} accessibilityLabel="Spice invites">
      {invites.data.map((invite) => (
        <InviteCard key={invite.id} invite={invite} />
      ))}
    </Animated.View>
  );
}

function InviteCard({ invite }: { invite: BlendInvite }) {
  const [busy, setBusy] = useState<"join" | "no">();
  const others = invite.people.filter((p) => p.id !== invite.from.id).map((p) => firstName(p.name));

  async function answer(yes: boolean) {
    setBusy(yes ? "join" : "no");
    try {
      if (yes) await Api.joinSpice(invite.id);
      else await Api.removeSpiceInvite(invite.id, "me");
      invitesChanged(yes);
      if (yes) router.push(`/spice/${invite.id}`);
    } catch (e) {
      toast(errorMessage(e) || "Couldn't answer that. Try again?", "error");
      setBusy(undefined);
    }
  }

  return (
    <Animated.View entering={FadeInUp.duration(260)} exiting={FadeOut.duration(160)} style={styles.card}>
      <Press
        onPress={() => router.push(`/spice/${invite.id}/join`)}
        feedback="tap"
        scaleTo={0.98}
        style={styles.what}
        accessibilityLabel={`${invite.from.name} wants to make a Spice with you: ${invite.name}`}
      >
        <View style={styles.art}>
          <SpiceArt name={invite.name} covers={invite.covers} people={invite.people} label={false} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="callout" weight={600} numberOfLines={2}>
            {firstName(invite.from.name)} wants to make a Spice with you
          </Text>
          <Text variant="footnote" color={colors.text2} numberOfLines={1}>
            {invite.name}
            {others.length ? ` · with ${others.join(", ")}` : ""}
          </Text>
        </View>
      </Press>
      <View style={styles.actions}>
        <Button label="Not now" variant="secondary" size="sm" onPress={() => answer(false)} loading={busy === "no"} disabled={!!busy} />
        <Button label="Join" icon="spice" size="sm" onPress={() => answer(true)} loading={busy === "join"} disabled={!!busy} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 12,
    gap: 10,
  },
  what: { flexDirection: "row", alignItems: "center", gap: 14 },
  art: { width: 64, height: 64, borderRadius: 8, overflow: "hidden" },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
