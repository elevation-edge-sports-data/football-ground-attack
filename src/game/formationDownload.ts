/** Pretty JSON the Download formation button writes, including the trailing newline. */
export function formationDownloadBody(data: unknown): string {
  return JSON.stringify(data, null, 2) + "\n";
}

/** `football-frame-0.json` for frame 0. */
export function formationDownloadName(frame: number): string {
  return `football-frame-${frame}.json`;
}

function saveBlob(body: string, filename: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([body], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Download one frame. The file keeps both original and adjusted. */
export function downloadFormationFrame(frame: { frame: number }): void {
  saveBlob(formationDownloadBody(frame), formationDownloadName(frame.frame));
}

/** `football-replay-12-40.json` for frames 12 through 40. */
export function replayDownloadName(first: number, last: number): string {
  return `football-replay-${first}-${last}.json`;
}

/** Download a marked range. The file is an array of formation frames. */
export function downloadReplayFrames(frames: readonly { frame: number }[]): void {
  const first = frames[0];
  const last = frames[frames.length - 1];
  if (!first || !last) return;
  saveBlob(formationDownloadBody(frames), replayDownloadName(first.frame, last.frame));
}
