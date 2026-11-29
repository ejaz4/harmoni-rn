import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Keyboard, KeyboardAvoidingView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, LinearTransition, useAnimatedStyle, withSpring, ZoomIn, ZoomOut } from "react-native-reanimated";

import { errorMessage } from "@/api/client";
import { Api } from "@/api/endpoints";
import type { UserCard } from "@/api/types";
import { haptic } from "@/lib/haptics";
import { Avatar } from "@/profile/Avatar";
import { useDockHeight } from "@/shell/layout";
import { libraryChanged } from "@/state/collections";
import { useSession } from "@/state/session";
import { Skeleton } from "@/ui/bits";
import { Icon, type IconName } from "@/ui/Icon";
import { toast } from "@/ui/overlays";
import { Press } from "@/ui/Press";
import { Screen } from "@/ui/Screen";
import { Spinner } from "@/ui/Spinner";
import { Text } from "@/ui/Text";
import { colors, fonts } from "@/ui/theme";
import { askedList, blendName } from "./blend";
import { SpiceArt } from "./SpiceArt";

export type SpiceMode = "songs" | "people";

/** Grow a new Spice from songs, or make it with friends. */
export function ModeSwitch({ mode, onChange }: { mode: SpiceMode; onChange: (m: SpiceMode) => void }) {
  const [w, setW] = useState(0);
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: withSpring(mode === "people" ? w / 2 : 0, { damping: 22, stiffness: 260 }) }],
  }));
  const tab = (m: SpiceMode, icon: IconName, label: string) => {
    const on = mode === m;
    return (
      <Press
        onPress={() => !on && onChange(m)}
        feedback="select"
        scaleTo={1}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        style={styles.tab}
      >
        <Icon name={icon} size={17} color={on ? colors.text : colors.text2} />
        <Text variant="subhead" weight={600} color={on ? colors.text : colors.text2}>
          {label}
        </Text>
      </Press>
    );
  };
  return (
    <View
      style={styles.modes}
      accessibilityRole="tablist"
      accessibilityLabel="Grow it from"
      onLayout={(e) => setW(e.nativeEvent.layout.width - 8)}
    >
      {w > 0 ? <Animated.View style={[styles.thumb, { width: w / 2 }, thumb]} /> : null}
      {tab("songs", "music", "Songs")}
      {tab("people", "users", "With friends")}
    </View>
  );
}

/**
 * Picking who a Shared Spice is made with, the way songs are picked for one: the
 * people they know to tap, a search for anyone else, and the Spice taking shape
 * at the bottom with their faces on it. Nobody has to be picked: it can be made
 * straight away and its link shared.
 */
export function BlendPicker({ startWith, switcher }: { startWith?: string; switcher?: ReactNode }) {
  const dock = useDockHeight();
  const me = useSession((s) => s.me);
  const [picks, setPicks] = useState<UserCard[]>([]);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [nameFocus, setNameFocus] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);
  const found = useQuery({ queryKey: ["users", q], queryFn: () => Api.users(q), enabled: !!q });
  const following = useQuery({
    queryKey: ["profile", me?.username?.toLowerCase(), "following"],
    queryFn: () => Api.following(me!.username),
    enabled: !!me,
  });
  const followers = useQuery({
    queryKey: ["profile", me?.username?.toLowerCase(), "followers"],
    queryFn: () => Api.followers(me!.username),
    enabled: !!me,
  });

  // From someone's profile: they're in from the start.
  useEffect(() => {
    if (!startWith) return;
    let live = true;
    Api.users(startWith).then(
      (users) => {
        const them = users.find((u) => u.username.toLowerCase() === startWith.toLowerCase());
        if (live && them) setPicks((p) => (p.some((x) => x.id === them.id) ? p : [them, ...p]));
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [startWith]);

  const picked = new Set(picks.map((p) => p.id));
  const toggle = (u: UserCard) => {
    if (picked.has(u.id)) {
      haptic.toggleOff();
      setPicks((p) => p.filter((x) => x.id !== u.id));
    } else {
      haptic.toggleOn();
      setPicks((p) => [...p, u]);
    }
  };
  // People they follow, then people who follow them.
  const known =
    following.data && followers.data
      ? [...following.data, ...followers.data.filter((f) => !following.data.some((x) => x.id === f.id))]
      : undefined;
  const list = ((q ? found.data : known) ?? []).filter((u) => u.id !== me?.id);
  const loading = q ? found.isLoading : !known && (following.isLoading || followers.isLoading);
  const meCard = me ? { id: me.id, name: me.name, avatarUrl: me.avatarUrl, accent: me.accent ?? colors.surface3 } : null;
  const auto = blendName([me?.name ?? "", ...picks.map((p) => p.name)]);
  const hint = !picks.length ? "Or make it now and share a link" : `Asks ${askedList(picks)} to join`;

  const done = async () => {
    if (busy || !me) return;
    setBusy(true);
    Keyboard.dismiss();
    try {
      const s = await Api.createBlend(
        picks.map((p) => p.username),
        name.trim() || undefined,
      );
      libraryChanged();
      router.replace(`/spice/${s.id}`);
    } catch (e) {
      toast(errorMessage(e) || "Couldn't make the Spice.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="height" style={{ flex: 1 }}>
      <Screen back keyboardShouldPersistTaps="handled">
        <View style={{ paddingTop: 8, marginBottom: 24 }}>
          <Text variant="subhead" weight={600} color={colors.tint}>
            New Spice
          </Text>
          <Text variant="title1" style={{ marginTop: 4, marginBottom: 8 }}>
            Who&apos;s it with?
          </Text>
          <Text variant="callout" color={colors.text2}>
            Make it with friends, as many as you like. Harmoni blends how you all listen into one mix you share, fresh every day.
          </Text>
          {switcher}
        </View>

        {picks.length ? (
          <Animated.View
            layout={LinearTransition.duration(200)}
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}
          >
            {picks.map((u) => (
              <Animated.View
                key={u.id}
                entering={ZoomIn.springify().damping(18)}
                exiting={ZoomOut.duration(160)}
                layout={LinearTransition.springify().damping(20)}
                style={styles.chip}
              >
                <Avatar name={u.name} url={u.avatarUrl} accent={u.accent} size={28} />
                <Text variant="subhead" weight={500} numberOfLines={1} style={{ maxWidth: 170 }}>
                  {u.name}
                </Text>
                <Press
                  onPress={() => toggle(u)}
                  feedback={false}
                  scaleTo={0.85}
                  accessibilityLabel={`Remove ${u.name}`}
                  style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" }}
                >
                  <Icon name="close" size={14} color={colors.text2} />
                </Press>
              </Animated.View>
            ))}
          </Animated.View>
        ) : null}

        <Animated.View layout={LinearTransition.duration(220)}>
          <View style={styles.search}>
            <Icon name="search" size={17} color={colors.text2} />
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Search by name or username"
              placeholderTextColor={colors.text3}
              selectionColor={colors.tint}
              cursorColor={colors.tint}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Search for people"
              onSubmitEditing={() => Keyboard.dismiss()}
              style={{ flex: 1, color: colors.text, fontFamily: fonts[400], fontSize: 17, paddingVertical: 0 }}
            />
            {q && found.isFetching ? <Spinner size={18} color={colors.text2} /> : null}
            {text ? (
              <Press
                onPress={() => setText("")}
                accessibilityLabel="Clear"
                scaleTo={0.85}
                style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}
              >
                <Icon name="close" size={18} color={colors.text2} />
              </Press>
            ) : null}
          </View>

          {loading || list.length ? (
            <Text variant="title2" style={{ marginBottom: 8 }}>
              {q ? "People" : "People you know"}
            </Text>
          ) : null}
          {loading ? (
            <View style={{ gap: 18, paddingVertical: 8 }}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                  <Skeleton width={44} height={44} radius={22} delay={i * 80} />
                  <View style={{ flex: 1, gap: 8 }}>
                    <Skeleton width={`${30 + ((i * 17) % 25)}%`} height={13} delay={i * 80} />
                    <Skeleton width={`${18 + ((i * 11) % 15)}%`} height={11} delay={i * 80} />
                  </View>
                </View>
              ))}
            </View>
          ) : list.length ? (
            <Animated.View entering={FadeIn.duration(200)}>
              {list.map((u) => (
                <PersonRow key={u.id} user={u} picked={picked.has(u.id)} onPress={() => toggle(u)} />
              ))}
            </Animated.View>
          ) : (
            <Text variant="callout" color={colors.text2} style={{ paddingVertical: 24 }}>
              {q ? `Nobody here matches “${q}”.` : "Search for someone by name or username, or make it now and send them the link."}
            </Text>
          )}
          <View style={{ height: 120 }} />
        </Animated.View>
      </Screen>

      <View style={[styles.tray, { bottom: dock + 10 }]}>
        <View style={{ width: 48, height: 48, borderRadius: 8, overflow: "hidden" }}>
          <SpiceArt name={name.trim() || auto} label={false} people={meCard ? [meCard, ...picks] : picks} />
        </View>
        <View style={{ flex: 1 }}>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={60}
            placeholder={auto}
            placeholderTextColor={nameFocus ? colors.text3 : colors.text}
            onFocus={() => setNameFocus(true)}
            onBlur={() => setNameFocus(false)}
            selectionColor={colors.accent}
            cursorColor={colors.accent}
            accessibilityLabel="Name (optional)"
            style={{
              color: colors.text,
              fontFamily: fonts[600],
              fontSize: 16,
              paddingVertical: 0,
              borderBottomWidth: nameFocus ? 1 : 0,
              borderColor: colors.borderStrong,
            }}
          />
          <Text variant="footnote" color={colors.text2} numberOfLines={1}>
            {hint}
          </Text>
        </View>
        <Press
          onPress={done}
          disabled={busy || !me}
          feedback="confirm"
          scaleTo={0.95}
          style={[styles.go, { opacity: busy || !me ? 0.4 : 1 }]}
        >
          {busy ? <Spinner size={18} color={colors.accentInk} /> : <Icon name="spice" size={18} color={colors.accentInk} />}
          <Text variant="callout" weight={600} color={colors.accentInk}>
            Make it
          </Text>
        </Press>
      </View>
    </KeyboardAvoidingView>
  );
}

function PersonRow({ user, picked, onPress }: { user: UserCard; picked: boolean; onPress: () => void }) {
  const relation = user.youFollow && user.followsYou ? " · You follow each other" : user.followsYou ? " · Follows you" : "";
  return (
    <Press
      onPress={onPress}
      feedback={false}
      scaleTo={1}
      highlight="rgba(255,255,255,0.06)"
      accessibilityRole="checkbox"
      accessibilityState={{ checked: picked }}
      style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64, paddingHorizontal: 20, marginHorizontal: -20 }}
    >
      <Avatar name={user.name} url={user.avatarUrl} accent={user.accent} size={44} />
      <View style={{ flex: 1, alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="callout" weight={500} numberOfLines={1}>
            {user.name}
          </Text>
          <Text variant="subhead" color={colors.text2} numberOfLines={1}>
            @{user.username}
            {relation}
          </Text>
        </View>
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 14,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: picked ? colors.tint : "transparent",
            borderWidth: picked ? 0 : 1.5,
            borderColor: colors.text3,
          }}
        >
          <Icon name={picked ? "check" : "plus"} size={15} color={picked ? colors.accentInk : colors.text2} />
        </View>
        <View
          style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.border }}
        />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  modes: {
    flexDirection: "row",
    marginTop: 18,
    padding: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  thumb: { position: "absolute", top: 4, bottom: 4, left: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.14)" },
  tab: { flex: 1, height: 38, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 999 },
  chip: {
    height: 36,
    borderRadius: 999,
    backgroundColor: colors.surface2,
    paddingLeft: 4,
    paddingRight: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    maxWidth: "100%",
  },
  search: {
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.1)",
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 10,
    paddingRight: 4,
    gap: 6,
    marginBottom: 28,
  },
  tray: {
    position: "absolute",
    left: 12,
    right: 12,
    borderRadius: 22,
    backgroundColor: "#242321",
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    elevation: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
  },
  go: {
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 999,
    backgroundColor: colors.accent,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
});
