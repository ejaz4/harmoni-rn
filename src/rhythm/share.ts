import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

/** Shares the card the story drew (a PNG, as base64) through Android's share sheet. */
export async function shareRhythmCard(base64: string, year: number): Promise<void> {
  const file = new File(Paths.cache, `rhythm-${year}.png`);
  file.create({ overwrite: true });
  await file.write(base64, { encoding: "base64" });
  await Sharing.shareAsync(file.uri, { mimeType: "image/png", dialogTitle: `My Rhythm ${year}` });
}
