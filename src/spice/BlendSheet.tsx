import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";

import { errorMessage } from "@/api/client";
import { Api } from "@/api/endpoints";
import type { UserCard } from "@/api/types";
import { deviceTimeZone } from "@/lib/day-part";
import { absolute, copyLink, shareLink } from "@/lib/share";
import { Avatar } from "@/profile/Avatar";
import { PillButton, sheetStyles } from "@/profile/ShareSheet";
import { libraryChanged } from "@/state/collections";
import { queryClient } from "@/state/query";
import { useSession } from "@/state/session";
import { CenterSpinner } from "@/ui/bits";
import { Icon } from "@/ui/Icon";
import { closeSheet, confirm, openSheet, toast } from "@/ui/overlays";
import { Press } from "@/ui/Press";
import { Text } from "@/ui/Text";
import { colors, fonts } from "@/ui/theme";
import { firstName } from "./blend";

/** Everything about who's in a Shared Spice. `onLeave` runs once the sheet's closed. */
export function openBlendSheet(spice: { id: string; name: string }, onLeave: () => void) {
  openSheet({
    title: `People in “${spice.name}”`,
    render: () => (
      <BlendSheet
        id={spice.id}
        name={spice.name}
        onLeave={() => {
          closeSheet();
          onLeave();
        }}
      />
    ),
  });
}

/**
 * The link to send, who's in it, who's been asked, and asking more people.
 * Each change saves as it's made, and the Spice behind it follows.
 */
function BlendSheet({ id, name, onLeave }: { id: string; name: string; onLeave: () => void }) {
  const me = useSession((s) => s.me);
  // The same query as the Spice page, so both show each change.
  const q = useQuery({ queryKey: ["spice", id], queryFn: () => Api.spice(id, deviceTimeZone()) });
  const blend = q.data?.blend;
  const [busy, setBusy] = useState(false);
  if (!blend) return <CenterSpinner />;

  async function run(work: () => Promise<unknown>, failed: string, members = false) {
    setBusy(true);
    try {
      await work();
      // Who's in it changes the cards (faces, "3 people") as well as the Spice.
      if (members) libraryChanged();
      else await queryClient.invalidateQueries({ queryKey: ["spice", id] });
    } catch (e) {
      toast(errorMessage(e) || failed, "error");
    } finally {
      setBusy(false);
    }
  }

  const ask = (u: UserCard) => run(() => Api.inviteToSpice(id, [u.username]), "Couldn't ask them.");
  const callOff = (u: UserCard) => run(() => Api.removeSpiceInvite(id, u.id), "Couldn't call that off.");
  const takeOut = async (u: UserCard) => {
    const ok = await confirm({
      title: `Take ${u.name} out of “${name}”?`,
      note: "Their listening leaves the mix the next time it's made.",
      confirm: "Take out",
      danger: true,
    });
    if (ok) await run(() => Api.removeSpiceMember(id, u.id), "Couldn't take them out.", true);
  };
  const newLink = () =>
    run(async () => {
      await Api.resetSpiceLink(id);
      toast("New link made. The old one no longer works.");
    }, "Couldn't make a new link.");
  const open = (u: UserCard) => {
    closeSheet();
    router.push(`/u/${encodeURIComponent(u.username)}`);
  };

  return (
    <Animated.View layout={LinearTransition.springify().damping(24)} style={{ gap: 16, paddingTop: 6 }}>
      <InviteLink path={blend.inviteUrl} name={name} />
      {blend.owner ? (
        <Press onPress={newLink} disabled={busy} feedback="tap" scaleTo={1} dim style={styles.reset}>
          <Icon name="refresh" size={16} color={colors.tint} />
          <Text variant="footnote" color={colors.tint}>
            Make a new link (the old one stops working)
          </Text>
        </Press>
      ) : null}

      <View>
        {blend.people.map((u, i) => (
          <Person
            key={u.id}
            user={u}
            note={i === 0 ? "Made it" : `@${u.username}`}
            you={u.id === me?.id}
            onOpen={() => open(u)}
            remove={blend.owner && u.id !== me?.id ? { label: `Take ${u.name} out`, onPress: () => takeOut(u) } : undefined}
            busy={busy}
          />
        ))}
        {blend.invited.map((u) => (
          <Person
            key={u.id}
            user={u}
            note="Asked, hasn't answered yet"
            dimmed
            onOpen={() => open(u)}
            remove={{ label: `Stop asking ${u.name}`, onPress: () => callOff(u) }}
            busy={busy}
          />
        ))}
      </View>

      <AskPeople skip={new Set([...blend.people, ...blend.invited].map((u) => u.id))} onAsk={ask} busy={busy} />

      <Press onPress={onLeave} disabled={busy} feedback="tap" scaleTo={0.98} style={styles.leave}>
        <Icon name="logout" size={18} color={colors.danger} />
        <Text variant="subhead" weight={600} color={colors.danger}>
          {blend.people.length === 1
            ? "Delete this Spice"
            : blend.owner
              ? `Leave (${firstName(blend.people[1].name)} takes it over)`
              : "Leave this Spice"}
        </Text>
      </Press>
    </Animated.View>
  );
}

function Person({
  user,
  note,
  you,
  dimmed,
  onOpen,
  remove,
  busy,
}: {
  user: UserCard;
  note: string;
  you?: boolean;
  dimmed?: boolean;
  onOpen: () => void;
  remove?: { label: string; onPress: () => void };
  busy: boolean;
}) {
  return (
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.person}>
      <Press
        onPress={onOpen}
        feedback="tap"
        scaleTo={1}
        highlight="rgba(255,255,255,0.06)"
        style={styles.who}
        accessibilityLabel={`${user.name}, ${note}`}
      >
        <View style={dimmed ? { opacity: 0.55 } : null}>
          <Avatar name={user.name} url={user.avatarUrl} accent={user.accent} size={40} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="body" numberOfLines={1}>
            {user.name}
            {you ? (
              <Text variant="body" color={colors.text2}>
                {" "}
                (you)
              </Text>
            ) : null}
          </Text>
          <Text variant="footnote" color={colors.text2} numberOfLines={1}>
            {note}
          </Text>
        </View>
      </Press>
      {remove ? (
        <Press
          onPress={remove.onPress}
          disabled={busy}
          feedback="tap"
          scaleTo={0.85}
          hitSlop={6}
          accessibilityLabel={remove.label}
          style={styles.remove}
        >
          <Icon name="close" size={16} color={colors.text2} />
        </Press>
      ) : null}
    </Animated.View>
  );
}

/** The link to send, with the phone's share sheet and copy. */
export function InviteLink({ path, name }: { path: string; name: string }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={sheetStyles.linkField}>
        <Text variant="subhead" color={colors.text2} numberOfLines={1} ellipsizeMode="middle" style={{ flex: 1 }} selectable>
          {absolute(path)}
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <PillButton icon="share" label="Share…" primary onPress={() => shareLink(path, `Join “${name}” on Harmoni`)} />
        <PillButton
          icon="copy"
          label="Copy link"
          onPress={() => copyLink(path).then((ok) => toast(ok ? "Invite link copied" : "Couldn't copy the link.", ok ? "info" : "error"))}
        />
      </View>
      <Text variant="footnote" color={colors.text2}>
        Anyone on this server with the link can ask to join.
      </Text>
    </View>
  );
}

/** Asking someone in by name; people they follow come up first. */
function AskPeople({ skip, onAsk, busy }: { skip: Set<string>; onAsk: (u: UserCard) => void; busy: boolean }) {
  const me = useSession((s) => s.me);
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);
  const found = useQuery({ queryKey: ["users", q], queryFn: () => Api.users(q), enabled: !!q });
  const following = useQuery({
    queryKey: ["profile", me?.username?.toLowerCase(), "following"],
    queryFn: () => Api.following(me!.username),
    enabled: !!me,
  });
  const options = ((q ? found.data : following.data) ?? []).filter((u) => u.id !== me?.id && !skip.has(u.id)).slice(0, 5);

  return (
    <View style={{ gap: 10 }}>
      <View style={sheetStyles.search}>
        <Icon name="user-plus" size={18} color={colors.text3} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Ask someone in, by name or username"
          placeholderTextColor={colors.text3}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Ask someone in"
          style={{ flex: 1, color: colors.text, fontFamily: fonts[400], fontSize: 16, paddingVertical: 0 }}
        />
      </View>
      {options.length ? (
        <View>
          {!q ? (
            <Text variant="footnote" weight={600} color={colors.text2} style={{ marginBottom: 4, marginLeft: 4 }}>
              People you follow
            </Text>
          ) : null}
          {options.map((u) => (
            <Press
              key={u.id}
              onPress={() => {
                onAsk(u);
                setQuery("");
              }}
              disabled={busy}
              feedback="tap"
              scaleTo={1}
              highlight="rgba(255,255,255,0.06)"
              style={styles.option}
            >
              <Avatar name={u.name} url={u.avatarUrl} accent={u.accent} size={34} />
              <View style={{ flex: 1 }}>
                <Text variant="subhead" weight={500} numberOfLines={1}>
                  {u.name}
                </Text>
                <Text variant="footnote" color={colors.text2} numberOfLines={1}>
                  @{u.username}
                </Text>
              </View>
              <Text variant="subhead" weight={600} color={colors.tint}>
                Ask
              </Text>
            </Press>
          ))}
        </View>
      ) : q && found.data ? (
        <Text variant="footnote" color={colors.text2} style={{ marginLeft: 4 }}>
          Nobody else here matches “{q}”.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  reset: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 2, marginTop: -6 },
  person: { flexDirection: "row", alignItems: "center", gap: 4 },
  who: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 12 },
  remove: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  option: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 12 },
  leave: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(255,138,122,0.12)",
    marginTop: 4,
  },
});
