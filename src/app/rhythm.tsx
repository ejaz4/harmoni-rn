import { router, useLocalSearchParams } from "expo-router";
import { useKeepAwake } from "expo-keep-awake";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import Animated, { FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import { serverOrigin } from "@/api/client";
import { Api } from "@/api/endpoints";
import { player, usePlayer } from "@/player/player";
import { parseRhythmMessage, rhythmYear, staysInRhythm } from "@/rhythm/messages";
import { shareRhythmCard } from "@/rhythm/share";
import { Button } from "@/ui/Button";
import { Icon } from "@/ui/Icon";
import { toast } from "@/ui/overlays";
import { Press } from "@/ui/Press";
import { Spinner } from "@/ui/Spinner";
import { Text } from "@/ui/Text";

/**
 * Rhythm, someone's year in music, is the web app's story played in a web
 * view (as Apple does with Replay): the server signs a short-lived ticket
 * for it, since a web view can't use the app's sign-in. The page plays its
 * own soundtrack, so the app's player pauses while it's open.
 */
export default function RhythmScreen() {
  useKeepAwake();
  const params = useLocalSearchParams<{ year?: string }>();
  const year = Number(params.year) || rhythmYear();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState<{ uri: string; origin: string } | { error: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState(false);
  const [crashes, setCrashes] = useState(0);

  useEffect(() => {
    let live = true;
    Api.rhythmTicket(year).then(
      (t) => {
        const origin = serverOrigin();
        if (live && origin) setPage({ uri: origin + t.path, origin });
      },
      (e: Error) => live && setPage({ error: e.message || "Rhythm couldn't load." }),
    );
    return () => {
      live = false;
    };
  }, [year, attempt]);

  // The story brings its own music.
  const pausedOnce = useRef(false);
  useEffect(() => {
    if (pausedOnce.current) return;
    pausedOnce.current = true;
    if (usePlayer.getState().playing) player.pause();
  }, []);

  // The page draws edge to edge; tell it where the status bar and gesture bar are.
  const insetScript = useMemo(
    () =>
      `(function(){var s=document.documentElement.style;s.setProperty('--app-inset-top','${Math.round(insets.top)}px');s.setProperty('--app-inset-bottom','${Math.round(insets.bottom)}px');})();true;`,
    [insets.top, insets.bottom],
  );

  const onMessage = (e: WebViewMessageEvent) => {
    const m = parseRhythmMessage(e.nativeEvent.data);
    if (!m) return;
    if (m.type === "ready") setShown(true);
    else if (m.type === "close") router.back();
    else if (m.type === "expired") {
      // Opened long ago (tickets last six hours): get a new one and start again.
      setShown(false);
      setAttempt((n) => n + 1);
    } else if (m.type === "share") shareRhythmCard(m.image, m.year).catch(() => toast("Couldn't share your Rhythm card.", "error"));
  };

  const error = page && "error" in page ? page.error : null;
  const ready = page && "uri" in page ? page : null;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      {ready ? (
        <WebView
          // A crashed renderer (low memory) gets a fresh web view.
          key={`${ready.uri}#${crashes}`}
          source={{ uri: ready.uri }}
          style={styles.web}
          containerStyle={styles.web}
          injectedJavaScriptBeforeContentLoaded={insetScript}
          onMessage={onMessage}
          onShouldStartLoadWithRequest={(req) => {
            if (staysInRhythm(req.url, ready.origin)) return true;
            Linking.openURL(req.url).catch(() => {});
            return false;
          }}
          onLoadEnd={() => setShown(true)}
          onError={() => setPage({ error: "Rhythm couldn't load. Check your connection." })}
          onRenderProcessGone={() => setCrashes((n) => n + 1)}
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback
          setSupportMultipleWindows={false}
          setBuiltInZoomControls={false}
          overScrollMode="never"
          androidLayerType="hardware"
          webviewDebuggingEnabled={__DEV__}
        />
      ) : null}

      {!shown || error ? (
        <Animated.View exiting={FadeOut.duration(320)} style={[StyleSheet.absoluteFill, styles.cover, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={styles.bar}>
            <Text size={18} weight={800}>
              Rhythm <Text size={18} weight={400} color="rgba(255,255,255,0.7)">{year}</Text>
            </Text>
            <Press onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}>
              <Icon name="close" size={20} />
            </Press>
          </View>
          <View style={styles.middle}>
            {error ? (
              <>
                <Text variant="title2" align="center">
                  Something skipped a beat.
                </Text>
                <Text color="rgba(255,255,255,0.75)" align="center" style={{ marginTop: 8, alignSelf: "stretch" }}>
                  {error}
                </Text>
                <Button
                  label="Try again"
                  icon="refresh"
                  style={{ marginTop: 24 }}
                  onPress={() => {
                    setPage(null);
                    setShown(false);
                    setAttempt((n) => n + 1);
                  }}
                />
              </>
            ) : (
              <>
                <Spinner size={28} />
                <Text color="rgba(255,255,255,0.75)" style={{ marginTop: 16 }}>
                  Gathering every play of your year…
                </Text>
              </>
            )}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" },
  web: { flex: 1, backgroundColor: "#000" },
  cover: { backgroundColor: "#000" },
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 12 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.12)" },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
});
