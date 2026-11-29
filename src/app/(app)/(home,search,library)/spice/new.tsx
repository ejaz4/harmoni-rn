import { useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { BlendPicker, ModeSwitch, type SpiceMode } from "@/spice/BlendPicker";
import { SeedPicker } from "@/spice/SeedPicker";

/**
 * A Spice grows from songs, or from people: `?with=people` starts on people,
 * `?with=<username>` with them picked (from their profile).
 */
export default function NewSpice() {
  const params = useLocalSearchParams<{ with?: string }>();
  const withParam = typeof params.with === "string" && params.with ? params.with : undefined;
  const [mode, setMode] = useState<SpiceMode>(withParam ? "people" : "songs");
  const switcher = <ModeSwitch mode={mode} onChange={setMode} />;
  return mode === "songs" ? (
    <SeedPicker switcher={switcher} />
  ) : (
    <BlendPicker startWith={withParam && withParam !== "people" ? withParam : undefined} switcher={switcher} />
  );
}
