import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View, useWindowDimensions } from "react-native";

import { Api } from "@/api/endpoints";
import type { BlendInfo, Spice, SpiceCard, UserCard } from "@/api/types";
import { countdown, deviceTimeZone, whenPhrase } from "@/lib/day-part";
import { plural } from "@/lib/format";
import { copyLink } from "@/lib/share";
import { andList, blendDescription, firstName, waitingTitle } from "@/spice/blend";
import { BlendFaces } from "@/spice/BlendFaces";
import { InviteLink, openBlendSheet } from "@/spice/BlendSheet";
import { useDailySpice } from "@/spice/daily";
import { useSession } from "@/state/session";
import { Collection } from "@/song/Collection";
import { SongList } from "@/song/SongList";
import { SpiceArt } from "@/spice/SpiceArt";
import { GrindingNote, SpiceGrinder } from "@/spice/SpiceGrinder";
import { libraryChanged } from "@/state/collections";
import { queryClient } from "@/state/query";
import { Section, SmallButton } from "@/ui/bits";
import { Button } from "@/ui/Button";
import { Icon } from "@/ui/Icon";
import { confirm, prompt, toast, type MenuItem } from "@/ui/overlays";
import { IconButton, Press } from "@/ui/Press";
import { Text } from "@/ui/Text";
import { colors } from "@/ui/theme";

/** "New Spice in 3h 12m", ticking down. */
function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <Text variant="footnote" color={colors.text2} tabular>
      {countdown(Date.parse(to) - now)}
    </Text>
  );
}

function describe(s: Spice): string {
  if (s.blend) return blendDescription(s.blend);
  if (s.daily) return `What you play ${whenPhrase(s.daily.part)}${s.daily.source ? `, with a dash of ${s.daily.source.name}` : ""}.`;
  if (s.kind === "custom") return `Grown from ${plural(s.seeds.length || s.seedCount || 0, "seed song")}, and different every day.`;
  return "Picked for you from what you listen to, and different every day.";
}

export default function SpiceScreen() {
  const { id, preview } = useLocalSearchParams<{ id: string; preview?: string }>();
  // Opening it is what remakes it: once a day, or (Daily) each part of the day.
  const q = useQuery({ queryKey: ["spice", id], queryFn: () => Api.spice(id, deviceTimeZone()) });
  const daily = useDailySpice();
  // Left open, a Spice turns over when it expires.
  const expiresAt = q.data?.expiresAt;
  const refetch = q.refetch;
  useEffect(() => {
    if (!expiresAt) return;
    const t = setTimeout(() => refetch(), Math.max(60_000, Date.parse(expiresAt) - Date.now() + 5000));
    return () => clearTimeout(t);
  }, [expiresAt, refetch]);
  // Dev only: ?preview=grind shows the page as if the Spice were still being made.
  const grinding = __DEV__ && preview === "grind";
  // Known from the library list before the Spice itself loads, so the grinder can wear its colours.
  const cached = (queryClient.getQueryData<SpiceCard[]>(["spices"]) ?? []).find((x) => x.id === id);
  const seedName = cached?.name ?? (id === "daily" ? daily?.label : undefined) ?? id;
  const { width } = useWindowDimensions();
  const artSize = Math.round(Math.min(width * 0.66, 280));
  const s = grinding ? undefined : q.data;
  const reload = () => {
    libraryChanged();
    q.refetch();
  };

  const rename = async () => {
    if (!s) return;
    const name = await prompt({ title: "Rename Spice", label: "Name", defaultValue: s.name, confirm: "Save" });
    if (!name) return;
    try {
      await Api.renameSpice(s.id, name);
      reload();
    } catch {
      toast("Couldn't rename it.", "error");
    }
  };

  const remove = async () => {
    if (!s) return;
    const others = (s.blend?.people.length ?? 0) > 1;
    if (!(await confirm({ title: `Delete “${s.name}”${others ? " for everyone in it" : ""}?`, note: "This can't be undone.", confirm: "Delete", danger: true }))) return;
    try {
      await Api.deleteSpice(s.id);
      toast(`Deleted ${s.name}`);
      queryClient.removeQueries({ queryKey: ["spice", id] });
      libraryChanged();
      router.back();
    } catch {
      toast("Couldn't delete it.", "error");
    }
  };

  // Leaving a Shared Spice: the last one out deletes it, and the maker hands it on.
  const leave = async () => {
    const blend = s?.blend;
    if (!s || !blend) return;
    if (blend.people.length === 1) return remove();
    const next = blend.owner ? ` ${blend.people[1].name} looks after it from now on.` : "";
    if (!(await confirm({ title: `Leave “${s.name}”?`, note: `Your listening leaves the mix.${next}`, confirm: "Leave", danger: true }))) return;
    try {
      await Api.removeSpiceMember(s.id, "me");
      toast(`You left ${s.name}`);
      queryClient.removeQueries({ queryKey: ["spice", id] });
      libraryChanged();
      router.back();
    } catch {
      toast("Couldn't leave it. Try again?", "error");
    }
  };

  const people = () => s && openBlendSheet(s, leave);

  const menu = (): MenuItem[] => {
    if (!s) return [];
    const items: MenuItem[] = [
      {
        label: "Save as playlist",
        icon: "snapshot",
        disabled: !s.songs.length,
        onPress: async () => {
          try {
            const p = await Api.snapshotSpice(s.id);
            libraryChanged();
            toast(`Saved as ${p.name}`);
          } catch {
            toast("Couldn't save it as a playlist.", "error");
          }
        },
      },
    ];
    const blend = s.blend;
    if (blend) {
      items.push(
        { label: "People and invites", icon: "users", onPress: people },
        {
          label: "Copy invite link",
          icon: "link",
          onPress: () => copyLink(blend.inviteUrl).then((ok) => toast(ok ? "Invite link copied" : "Couldn't copy the link.", ok ? "info" : "error")),
        },
        ...(blend.owner ? [{ label: "Rename", icon: "edit" as const, onPress: rename }] : []),
        "divider",
        blend.people.length === 1
          ? { label: "Delete Spice", icon: "trash", danger: true, onPress: remove }
          : { label: "Leave Spice", icon: "logout", danger: true, onPress: leave },
        ...(blend.owner && blend.people.length > 1 ? [{ label: "Delete for everyone", icon: "trash" as const, danger: true, onPress: remove }] : []),
      );
    } else if (s.kind === "custom" && s.owned) {
      items.push(
        { label: "Change its songs", icon: "spice", onPress: () => router.push(`/spice/${s.id}/seeds`) },
        { label: "Rename", icon: "edit", onPress: rename },
        { label: "Delete Spice", icon: "trash", danger: true, onPress: remove },
      );
    }
    return items;
  };

  const custom = s?.kind === "custom";
  const needsSP = !!s?.daily?.needsSuperProcessing;
  const blend = s?.blend;
  const shared = !!blend || !!cached?.blend;
  // Nobody's joined yet: the link, front and centre.
  const waiting = !!blend && blend.people.length < 2;
  const byId = new Map(blend?.people.map((p) => [p.id, p]));
  return (
    <Collection
      kind={shared ? "Shared Spice" : "Spice"}
      title={s?.name ?? ""}
      description={s ? describe(s) : undefined}
      meta={
        blend ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Press onPress={people} feedback="tap" scaleTo={0.96} hitSlop={6} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <BlendFaces people={blend.people} size={22} max={6} />
              <Text variant="footnote" color={colors.text2}>
                {plural(blend.people.length, "person", "people")}
              </Text>
            </Press>
            {s?.expiresAt && !waiting ? (
              <>
                <Text variant="footnote" color={colors.text3}>
                  ·
                </Text>
                <Countdown to={s.expiresAt} />
              </>
            ) : null}
          </View>
        ) : s?.expiresAt ? (
          <Countdown to={s.expiresAt} />
        ) : undefined
      }
      actions={
        blend ? (
          <IconButton label="Invite people" onPress={people} size={42}>
            <Icon name="user-plus" size={22} color={colors.text2} />
          </IconButton>
        ) : undefined
      }
      art={s ? <SpiceArt name={s.name} covers={s.covers} people={blend?.people} /> : <SpiceGrinder size={artSize} seed={seedName} />}
      artUrl={s?.covers[0]}
      songs={s?.songs}
      numbered
      sortKey={`spice:${id}`}
      orderLabel="Spice order"
      orderIcon="spice"
      findLabel="Find in Spice"
      menu={menu}
      menuLabel="Spice options"
      loadingNote={
        <GrindingNote
          body={id === "daily" ? "Picking what suits this time of day." : shared ? "Blending how you all listen into one mix." : undefined}
        />
      }
      emptyView={waiting && blend && s ? <BlendWaiting blend={blend} name={s.name} onPick={people} /> : undefined}
      rowBadge={blend ? (song) => <Credit people={(blend.credits[song.id] ?? []).flatMap((p) => byId.get(p) ?? [])} /> : undefined}
      error={q.isError ? { title: "Spice not found", body: "It may have been deleted, or it belongs to someone else." } : null}
      noMatch={(x) => `Nothing in this Spice matches “${x}”.`}
      empty={
        needsSP
          ? {
              title: "Made from how you listen",
              body: "Your Spice follows your day: what you play in the mornings, the afternoons and late at night. It needs Super Processing to learn that.",
              action: "Turn on Super Processing",
              onAction: async () => {
                try {
                  useSession.getState().setMe(await Api.updateMe({ superProcessing: true }));
                  q.refetch();
                } catch {
                  toast("Couldn't turn on Super Processing.", "error");
                }
              },
            }
          : blend
            ? { title: "Nothing to blend yet", body: "Harmoni doesn't know what you're each into yet. Play some music, like a few songs, and it fills in." }
            : s?.daily
            ? { title: "Still getting to know you", body: "Play some music and your Spice fills in with what suits each part of your day." }
            : custom
              ? {
                  title: "Plant a seed",
                  body: "Pick a few songs you love and Harmoni grows the rest from there.",
                  action: "Pick songs",
                  onAction: () => router.push(`/spice/${id}/seeds`),
                }
              : { title: "Nothing in this one yet", body: "Its sources didn't come back with anything. Try again in a little while." }
      }
      below={
        custom && s?.owned && s.seeds.length ? (
          <Section title="Grown from" action={<SmallButton label="Change" onPress={() => router.push(`/spice/${id}/seeds`)} />}>
            <Text size={13} color={colors.text2} style={{ marginTop: -6, marginBottom: 14, lineHeight: 19 }}>
              The songs this Spice grows from. Change them and it remakes itself next time you open it.
            </Text>
            <SongList
              songs={s.seeds}
              extras={(song) => [
                {
                  label: "Remove from seeds",
                  icon: "trash",
                  onPress: async () => {
                    try {
                      await Api.removeSeed(s.id, song.id);
                      reload();
                    } catch {
                      toast("Couldn't remove that seed.", "error");
                    }
                  },
                },
              ]}
            />
          </Section>
        ) : (
          <View />
        )
      }
      refreshing={q.isRefetching}
      onRefresh={() => q.refetch()}
    />
  );
}

/** Whose taste a song is there for: their faces, before its artists. */
function Credit({ people }: { people: UserCard[] }) {
  if (!people.length) return null;
  return (
    <View accessible accessibilityLabel={`For ${andList(people.map((p) => firstName(p.name)))}`}>
      <BlendFaces people={people} size={14} max={3} ringWidth={1} />
    </View>
  );
}

/** A Shared Spice nobody's joined yet: who's been asked, and the link to send. */
function BlendWaiting({ blend, name, onPick }: { blend: BlendInfo; name: string; onPick: () => void }) {
  return (
    <View style={{ alignItems: "center", gap: 12, paddingTop: 12, paddingBottom: 24 }}>
      <BlendFaces
        people={[...blend.people, ...blend.invited]}
        pending={new Set(blend.invited.map((p) => p.id))}
        size={44}
        max={6}
      />
      <Text variant="title3" align="center">
        {waitingTitle(blend.invited)}
      </Text>
      <Text variant="callout" color={colors.text2} align="center" style={{ marginBottom: 6 }}>
        Send the link to {blend.invited.length ? "anyone else you'd like in" : "your friends"}. As soon as someone joins, Harmoni blends how you
        listen into one mix you share, made fresh every day.
      </Text>
      <View style={{ alignSelf: "stretch" }}>
        <InviteLink path={blend.inviteUrl} name={name} />
      </View>
      <Button label="Ask people by name" icon="user-plus" variant="secondary" onPress={onPick} style={{ alignSelf: "stretch" }} />
    </View>
  );
}
