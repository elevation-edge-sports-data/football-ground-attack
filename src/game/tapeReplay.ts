/**
 * In-game replay tape. Hockey stores 1800 sim frames (30 seconds at 60 Hz).
 * Pre-snap stance frames sit on top of that cap while their play is still recorded.
 * Playback is a copy of the buffer. The live roster is not rewritten, so exit
 * puts the pause menu back on the real players.
 */
import { clamp, playMaxX, PLAY_MAX_YARD, PLAY_MIN_X, PLAY_MIN_YARD, readFieldWidth } from "../field/spec";
import { yawFromFacing } from "./frame";
import type {
  FormationFrame,
  FormationPlayer,
  FormationRole,
  FormationSide,
  ReplayKitSnapshot,
  ReplayMotionSnapshot,
  ReplaySettingsSnapshot,
} from "./formationLibrary";
import { readBoard, readMode, readPlaySide } from "./sim/boot";
import { poseForReplay } from "./sim/defense";
import { readPersonnel } from "./sim/personnel";
import { readTuning } from "./sim/tuning";
import { BALL_CARRY_Y, type Sim } from "./sim";
import { getUniformSelection, kitById, PLAYER_NUMBERS } from "./uniforms";

export const TAPE_HZ = 60;
export const TAPE_SECONDS = 30;
export const TAPE_CAP = TAPE_HZ * TAPE_SECONDS;
/** Hockey will not open a replay shorter than this. */
export const TAPE_MIN = 12;
export const TAPE_FAST = 3.4;
export const TAPE_SLOW = 0.28;

export type TapeBody = {
  id: string;
  x: number;
  yard: number;
  hop: number;
  facingX: number;
  facingYard: number;
  /** Set on the carrier, and on anyone posed while the frame is locked. */
  pose: string | null;
  team: "off" | "def";
  role: string;
  /** Ball carrier. A downloaded frame uses this player as the controlled id. */
  controlled: boolean;
};

export type TapeFrame = {
  pose: string;
  los: number;
  ballX: number;
  ballYard: number;
  /** User role when the frame was live. Kits stay with that lineup. */
  side: "off" | "def";
  bodies: TapeBody[];
  /** Pre-snap lineup. The 30s cap does not drop this while its play is still on the tape. */
  opening?: boolean;
  /** Armed play this frame belongs to. */
  playId?: number;
  /** Rules at this frame. A download emits the first frame of a range only. */
  settings?: ReplaySettingsSnapshot;
  /** Carrier motion at this frame. A download keeps every frame. */
  motion?: ReplayMotionSnapshot;
};

/** -2 and 2 are the triggers. -1 and 1 are the bumpers. */
export type TapeScrub = -2 | -1 | 0 | 1 | 2;

/** Chronological tape. Opening frames can make this longer than `TAPE_CAP`. */
const order: TapeFrame[] = [];
/** Live frames only. Opening stances do not count toward `TAPE_CAP`. */
let liveCount = 0;
let count = 0;
let acc = 0;
/** Bumps when a new lineup is armed, so a later cap can tell plays apart. */
let currentPlay = 0;

let play: TapeFrame[] = [];
let on = false;
let playing = false;
let locked = false;
let time = 0;
/** On-screen shuttle. 0 when the buttons are up. Pad and keys still win. */
let heldScrub: TapeScrub = 0;

/** Working copy while locked. Unlock puts the recorded frame back. */
let edit: TapeFrame | null = null;
let editBase: TapeFrame | null = null;
let editIndex = -1;
let selectedId: string | null = null;
let editRev = 0;

type TapeAdj = {
  id: string;
  x0: number;
  yard0: number;
  fx0: number;
  fy0: number;
  pose0: string | null;
  x1: number;
  yard1: number;
  fx1: number;
  fy1: number;
  pose1: string | null;
};

let undoStack: TapeAdj[] = [];
let redoStack: TapeAdj[] = [];
let gesture: TapeAdj | null = null;
const editListeners = new Set<() => void>();

/** At most two. A later press moves the nearer one. */
type TapeMark = { frame: number; born: number };
let rangeMarks: TapeMark[] = [];
let rangePcts: readonly number[] = [];
let rangeBorn = 0;

const listeners = new Set<() => void>();
const readyListeners = new Set<() => void>();
let ready = false;

function publish() {
  for (const listener of listeners) listener();
}

function publishReady() {
  const next = count >= TAPE_MIN;
  if (next === ready) return;
  ready = next;
  for (const listener of readyListeners) listener();
}

export function subscribeTape(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function subscribeTapeReady(listener: () => void) {
  readyListeners.add(listener);
  return () => readyListeners.delete(listener);
}

export function subscribeTapeEdit(listener: () => void) {
  editListeners.add(listener);
  return () => editListeners.delete(listener);
}

export function tapeEditRev() {
  return editRev;
}

function publishEdit() {
  editRev += 1;
  for (const listener of editListeners) listener();
}

export function readTapeOn() {
  return on;
}

export function readTapeReady() {
  return count >= TAPE_MIN;
}

export function readTapeLocked() {
  return locked;
}

export function readTapePlaying() {
  return playing && !locked;
}

function scrubForRate(rate: number): TapeScrub {
  if (rate <= -1) return -2;
  if (rate < 0) return -1;
  if (rate >= 1) return 2;
  if (rate > 0) return 1;
  return 0;
}

export function readTapeHeldScrub(): TapeScrub {
  return heldScrub;
}

export function pressTapeShuttle(rate: number) {
  if (!on || locked) return;
  heldScrub = scrubForRate(rate);
  if (heldScrub !== 0) playing = false;
  publish();
}

export function releaseTapeShuttle(rate: number) {
  const scrub = scrubForRate(rate);
  if (heldScrub !== scrub) return;
  heldScrub = 0;
  publish();
}

export function tapeSpan() {
  return play.length > 1 ? (play.length - 1) / TAPE_HZ : 0;
}

export function tapeFraction() {
  const span = tapeSpan();
  if (span <= 1e-8) return 1;
  return Math.max(0, Math.min(1, time / span));
}

export function tapeFrameIndex() {
  if (!play.length) return 0;
  return Math.min(play.length - 1, Math.max(0, Math.floor(time * TAPE_HZ)));
}

export function tapeFrame(): TapeFrame | null {
  return play[tapeFrameIndex()] ?? null;
}

function kitSnapshot(id: number): ReplayKitSnapshot {
  const kit = kitById(id);
  return {
    id: kit.id,
    helmet: kit.helmet,
    jersey: kit.jersey,
    pants: kit.pants,
  };
}

/** Rules at this sim frame. A later slider change does not rewrite frames already stored. */
function captureSettings(): ReplaySettingsSnapshot {
  const tuning = readTuning();
  const personnel = readPersonnel();
  const board = readBoard();
  const kits = getUniformSelection();
  return {
    tuning: {
      you: tuning.you,
      mates: tuning.mates,
      cpu: tuning.cpu,
      speed: tuning.speed,
      breakBlock: tuning.breakBlock,
      breakTackle: tuning.breakTackle,
    },
    personnel: { ...personnel },
    mode: readMode(),
    side: readPlaySide(),
    profile: board.profile,
    fieldWidth: readFieldWidth(),
    kits: {
      off: kitSnapshot(kits.offId),
      def: kitSnapshot(kits.defId),
    },
    board: {
      youScore: board.youScore,
      cpuScore: board.cpuScore,
      quarter: board.quarter,
      clock: board.clock,
      downText: board.downText,
      ballOn: board.ballOn,
      playName: board.playName,
      schemeName: board.schemeName,
    },
  };
}

function captureMotion(sim: Sim): ReplayMotionSnapshot {
  return {
    pose: sim.pose,
    action: sim.action,
    scriptKind: sim.scriptKind,
    diveRecover: sim.diveRecover,
    diveChain: sim.diveChain,
    jukeChain: sim.jukeChain,
    moveSpent: sim.moveSpent,
  };
}

function capture(sim: Sim): TapeFrame {
  return {
    pose: sim.pose,
    los: sim.los,
    ballX: sim.ballX,
    ballYard: sim.ballYard,
    side: readPlaySide(),
    bodies: sim.players.map((player) => ({
      id: player.id,
      x: player.x,
      yard: player.yard,
      hop: player.hop,
      facingX: player.facingX,
      facingYard: player.facingYard,
      pose: poseForReplay(player, sim.pose),
      team: player.team === "def" ? "def" : "off",
      role: player.role ?? "",
      controlled: player.controlled === true,
    })),
    settings: captureSettings(),
    motion: captureMotion(sim),
  };
}

function dropDeadOpenings() {
  const livePlays = new Set<number>();
  for (const frame of order) {
    if (!frame.opening && frame.playId != null) livePlays.add(frame.playId);
  }
  for (let i = order.length - 1; i >= 0; i -= 1) {
    const frame = order[i];
    if (!frame?.opening) continue;
    const playId = frame.playId ?? 0;
    if (playId === currentPlay || livePlays.has(playId)) continue;
    order.splice(i, 1);
  }
}

function push(frame: TapeFrame, opening = false) {
  if (opening) frame.opening = true;
  frame.playId = currentPlay;
  order.push(frame);
  if (!opening) liveCount += 1;
  while (liveCount > TAPE_CAP) {
    const idx = order.findIndex((item) => !item.opening);
    if (idx < 0) break;
    order.splice(idx, 1);
    liveCount -= 1;
  }
  dropDeadOpenings();
  count = order.length;
  publishReady();
}

/**
 * A new lineup. Opening frames already stored for a play that has no live
 * footage left are released. The new play's stances are kept.
 */
export function beginTapePlay() {
  currentPlay += 1;
  dropDeadOpenings();
  count = order.length;
  publishReady();
}

/** One sample per 60 Hz tick while the play is live. A hitch does not flood the tape. */
export function noteTape(dt: number, sim: Sim, opening = false) {
  if (on) return;
  acc += Math.max(0, dt);
  if (acc < 1 / TAPE_HZ) return;
  acc = Math.min(acc - 1 / TAPE_HZ, 1 / TAPE_HZ);
  push(capture(sim), opening);
}

/** Lineup poses at the snap, before anyone steps. Kept even when the 30s cap trims the play. */
export function snapTapeOpening(sim: Sim) {
  if (on) return;
  acc = 0;
  push(capture(sim), true);
}

function dump(): TapeFrame[] {
  return order.slice();
}

export function beginTape(): boolean {
  if (on || count < TAPE_MIN) return false;
  play = dump();
  if (!play.length) return false;
  on = true;
  playing = false;
  locked = false;
  time = tapeSpan();
  clearTapeRangeMarks();
  publish();
  return true;
}

function cloneFrame(frame: TapeFrame): TapeFrame {
  return {
    pose: frame.pose,
    los: frame.los,
    ballX: frame.ballX,
    ballYard: frame.ballYard,
    side: frame.side,
    bodies: frame.bodies.map((body) => ({ ...body })),
    ...(frame.opening ? { opening: true } : {}),
    ...(frame.playId != null ? { playId: frame.playId } : {}),
    ...(frame.settings ? { settings: { ...frame.settings } } : {}),
    ...(frame.motion ? { motion: { ...frame.motion } } : {}),
  };
}

function clearEdit() {
  edit = null;
  editBase = null;
  editIndex = -1;
  selectedId = null;
  undoStack = [];
  redoStack = [];
  gesture = null;
}

/** Leave the replay on the pause menu. The ring buffer stays. */
export function stopTape() {
  if (!on) return;
  on = false;
  playing = false;
  locked = false;
  heldScrub = 0;
  play = [];
  time = 0;
  clearEdit();
  clearTapeRangeMarks();
  publish();
  publishEdit();
}

function editedBody(id: string) {
  return edit?.bodies.find((body) => body.id === id) ?? null;
}

function sameAdj(adj: TapeAdj) {
  return (
    adj.x0 === adj.x1 &&
    adj.yard0 === adj.yard1 &&
    adj.fx0 === adj.fx1 &&
    adj.fy0 === adj.fy1 &&
    adj.pose0 === adj.pose1
  );
}

function closeGesture() {
  const current = gesture;
  if (!current) return;
  gesture = null;
  if (sameAdj(current)) return;
  const prev = undoStack[undoStack.length - 1];
  if (prev && prev.id === current.id && prev.pose0 === prev.pose1 && current.pose0 === current.pose1) {
    prev.x1 = current.x1;
    prev.yard1 = current.yard1;
    prev.fx1 = current.fx1;
    prev.fy1 = current.fy1;
  } else {
    undoStack.push(current);
  }
  redoStack = [];
  publishEdit();
}

function openGesture(body: TapeBody) {
  if (gesture?.id === body.id) return;
  closeGesture();
  gesture = {
    id: body.id,
    x0: body.x,
    yard0: body.yard,
    fx0: body.facingX,
    fy0: body.facingYard,
    pose0: body.pose,
    x1: body.x,
    yard1: body.yard,
    fx1: body.facingX,
    fy1: body.facingYard,
    pose1: body.pose,
  };
}

function syncGesture(body: TapeBody) {
  if (!gesture || gesture.id !== body.id) return;
  gesture.x1 = body.x;
  gesture.yard1 = body.yard;
  gesture.fx1 = body.facingX;
  gesture.fy1 = body.facingYard;
  gesture.pose1 = body.pose;
}

function applyAdj(adj: TapeAdj, forward: boolean) {
  const body = editedBody(adj.id);
  if (!body || !edit) return;
  body.x = forward ? adj.x1 : adj.x0;
  body.yard = forward ? adj.yard1 : adj.yard0;
  body.facingX = forward ? adj.fx1 : adj.fx0;
  body.facingYard = forward ? adj.fy1 : adj.fy0;
  body.pose = forward ? adj.pose1 : adj.pose0;
  if (body.pose) edit.pose = body.pose;
}

/** Freeze the current frame and open the formation editor. Unlock reverts that frame. */
export function toggleTapeLock() {
  if (!on || !play.length) return;
  if (locked) {
    closeGesture();
    if (editIndex >= 0 && editBase) play[editIndex] = editBase;
    clearEdit();
    locked = false;
    publish();
    publishEdit();
    return;
  }
  const index = tapeFrameIndex();
  const snap = play[index];
  if (!snap) return;
  editBase = cloneFrame(snap);
  edit = cloneFrame(snap);
  editIndex = index;
  play[index] = edit;
  locked = true;
  playing = false;
  selectedId = edit.bodies.find((body) => body.pose)?.id ?? edit.bodies[0]?.id ?? null;
  undoStack = [];
  redoStack = [];
  gesture = null;
  publish();
  publishEdit();
}

export function readTapeSelected() {
  return selectedId;
}

export function tapeEditOwnsMove() {
  return locked && selectedId !== null && edit !== null;
}

export function tapeUndoDepth() {
  return undoStack.length + (gesture && !sameAdj(gesture) ? 1 : 0);
}

export function tapeRedoDepth() {
  return redoStack.length;
}

export function tapeBodyPose(id: string) {
  if (!locked || !edit) return null;
  return editedBody(id)?.pose ?? null;
}

export function selectTapeBody(id: string | null) {
  if (!locked || !edit) return;
  closeGesture();
  if (id && !editedBody(id)) return;
  if (selectedId === id) return;
  selectedId = id;
  publishEdit();
}

/** Nearest player within 1.6 yards. An empty click clears the selection. */
export function pickTapeBody(x: number, yard: number) {
  if (!locked || !edit) return;
  let best: string | null = null;
  let bestD = 1.6;
  for (const body of edit.bodies) {
    const dist = Math.hypot(body.x - x, body.yard - yard);
    if (dist <= bestD) {
      bestD = dist;
      best = body.id;
    }
  }
  selectTapeBody(best);
}

export function cycleTapeSelect(dir: 1 | -1) {
  if (!locked || !edit || !edit.bodies.length) return;
  const ids = edit.bodies.map((body) => body.id);
  const at = selectedId ? ids.indexOf(selectedId) : -1;
  const next = at < 0 ? 0 : (at + dir + ids.length) % ids.length;
  selectTapeBody(ids[next] ?? null);
}

/** Slide the selected player. Consecutive slides fold into one undo step. */
export function slideTapeSelection(dx: number, dyard: number) {
  if (!locked || !edit || !selectedId || (dx === 0 && dyard === 0)) return;
  const body = editedBody(selectedId);
  if (!body) return;
  openGesture(body);
  body.x = clamp(body.x + dx, PLAY_MIN_X, playMaxX());
  body.yard = clamp(body.yard + dyard, PLAY_MIN_YARD, PLAY_MAX_YARD);
  syncGesture(body);
}

/** Turn the selected player in the field plane. Positive is toward the left sideline from north. */
export function turnTapeSelection(radians: number) {
  if (!locked || !edit || !selectedId || radians === 0) return;
  const body = editedBody(selectedId);
  if (!body) return;
  openGesture(body);
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  const fx = body.facingX;
  const fy = body.facingYard;
  body.facingX = fx * c - fy * s;
  body.facingYard = fx * s + fy * c;
  const mag = Math.hypot(body.facingX, body.facingYard) || 1;
  body.facingX /= mag;
  body.facingYard /= mag;
  syncGesture(body);
}

/**
 * Face the selected player toward a field direction.
 * A cap eases the turn. Null snaps, which is the gamepad A hold.
 */
export function aimTapeSelection(dx: number, dyard: number, maxStep: number | null) {
  if (!locked || !edit || !selectedId) return;
  const body = editedBody(selectedId);
  if (!body) return;
  const mag = Math.hypot(dx, dyard);
  if (mag < 1e-8) return;
  const desired = Math.atan2(-dx / mag, dyard / mag);
  const current = Math.atan2(-body.facingX, body.facingYard);
  let delta = desired - current;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  if (maxStep !== null) {
    if (delta > maxStep) delta = maxStep;
    else if (delta < -maxStep) delta = -maxStep;
  }
  turnTapeSelection(delta);
}

export function endTapeNudge() {
  closeGesture();
}

export function setTapeBodyPose(pose: string) {
  if (!locked || !edit || !selectedId) return;
  const body = editedBody(selectedId);
  if (!body || body.pose === pose) return;
  closeGesture();
  const adj: TapeAdj = {
    id: body.id,
    x0: body.x,
    yard0: body.yard,
    fx0: body.facingX,
    fy0: body.facingYard,
    pose0: body.pose,
    x1: body.x,
    yard1: body.yard,
    fx1: body.facingX,
    fy1: body.facingYard,
    pose1: pose,
  };
  body.pose = pose;
  edit.pose = pose;
  undoStack.push(adj);
  redoStack = [];
  publishEdit();
}

export function undoTapeEdit() {
  if (!locked || !edit) return;
  closeGesture();
  const adj = undoStack.pop();
  if (!adj) return;
  applyAdj(adj, false);
  redoStack.push(adj);
  publishEdit();
}

export function redoTapeEdit() {
  if (!locked || !edit) return;
  closeGesture();
  const adj = redoStack.pop();
  if (!adj) return;
  applyAdj(adj, true);
  undoStack.push(adj);
  publishEdit();
}

export function toggleTapePlay() {
  if (!on || locked || !play.length) return;
  heldScrub = 0;
  const atEnd = play.length > 1 && time >= tapeSpan() - 1e-4;
  if (playing && !atEnd) {
    playing = false;
    publish();
    return;
  }
  if (atEnd) time = 0;
  playing = true;
  publish();
}

export function seekTape(fraction: number) {
  if (!on || locked || !play.length) return;
  const span = tapeSpan();
  time = span * Math.max(0, Math.min(1, fraction));
  playing = false;
  publish();
}

/** Same pools SimView paints, so a downloaded frame keeps the on-field numbers. */
const JERSEY: Record<string, readonly number[]> = {
  QB: [12],
  HB: [28],
  FB: [44],
  TE: [80, 81, 84, 85, 86, 87, 88],
  WR: [11, 15, 16, 17, 18],
  OL: [60, 61, 63, 65, 70, 72, 74, 76],
  DT: [90, 92, 95, 97, 98],
  LB: [54, 55, 56, 58],
  DB: [20, 21, 24, 26, 31, 32],
};

const FORMATION_ROLES: readonly FormationRole[] = ["QB", "HB", "FB", "TE", "WR", "OL", "DT", "LB", "DB"];

function formationRole(role: string): FormationRole | undefined {
  return (FORMATION_ROLES as readonly string[]).includes(role) ? (role as FormationRole) : undefined;
}

function jerseyNumber(id: string, role: string): number {
  const listed = PLAYER_NUMBERS[id];
  if (listed !== undefined) return listed;
  const pool = JERSEY[role];
  if (!pool) return 0;
  const index = Number(id.split("-")[1] ?? 0);
  const at = Number.isFinite(index) && index > 0 ? index : 0;
  return pool[at % pool.length] ?? pool[0] ?? 0;
}

function formationSide(source: TapeFrame): FormationSide {
  let owner: string | null = null;
  const players: FormationPlayer[] = source.bodies.map((body, index) => {
    if (body.controlled) owner = body.id;
    const role = formationRole(body.role);
    return {
      index,
      id: body.id,
      x: body.x,
      yard: body.yard,
      yaw: yawFromFacing(body.facingX, body.facingYard),
      side: body.team,
      ...(role ? { role } : {}),
      number: jerseyNumber(body.id, body.role),
      pose: body.pose,
    };
  });
  return {
    ball: {
      x: source.ballX,
      yard: source.ballYard,
      y: owner ? BALL_CARRY_Y : 0,
      owner,
    },
    players,
  };
}

function formationFrame(
  index: number,
  at: number,
  original: TapeFrame,
  adjusted: TapeFrame,
  settings?: ReplaySettingsSnapshot,
): FormationFrame {
  const controlled = original.bodies.findIndex((body) => body.controlled);
  const controlledId = controlled >= 0 ? original.bodies[controlled]!.id : undefined;
  return {
    frame: index,
    time: at,
    ...(controlled >= 0 && controlledId ? { userId: controlled, controlledId } : {}),
    original: formationSide(original),
    adjusted: formationSide(adjusted),
    ...(settings ? { settings } : {}),
    ...(original.motion ? { motion: original.motion } : {}),
  };
}

function clearTapeRangeMarks() {
  if (!rangeMarks.length && rangePcts.length === 0) return;
  rangeMarks = [];
  rangePcts = [];
}

function syncTapeRangePcts() {
  const denom = play.length - 1;
  rangePcts = denom > 0 ? rangeMarks.map((mark) => mark.frame / denom) : rangeMarks.map(() => 0);
}

/** Mark positions along the scrubber, in the order they were dropped. */
export function tapeRangeMarkPcts(): readonly number[] {
  return rangePcts;
}

/**
 * Drop a mark on the frame the scrubber is showing.
 * The first two presses add marks. A later press replaces the nearer mark,
 * or the one placed earlier when both are the same distance away.
 */
export function markTapeRange(): void {
  if (!on || !play.length) return;
  const frame = tapeFrameIndex();
  const born = ++rangeBorn;
  if (rangeMarks.length < 2) {
    rangeMarks.push({ frame, born });
  } else {
    const a = rangeMarks[0]!;
    const b = rangeMarks[1]!;
    const da = Math.abs(a.frame - frame);
    const db = Math.abs(b.frame - frame);
    const idx = da < db ? 0 : db < da ? 1 : a.born <= b.born ? 0 : 1;
    rangeMarks[idx] = { frame, born };
  }
  syncTapeRangePcts();
  publish();
}

/** Locked-frame positions. Null until the frame is locked. */
export function exportTapeFrame(): FormationFrame | null {
  if (!locked || !edit || !editBase || editIndex < 0) return null;
  return formationFrame(editIndex, time, editBase, edit, editBase.settings);
}

function recordedFrame(index: number): TapeFrame | null {
  if (locked && index === editIndex && editBase) return editBase;
  return play[index] ?? null;
}

/** Recorded frames from the earlier mark through the later mark, inclusive. */
export function exportTapeRange(): FormationFrame[] | null {
  if (rangeMarks.length < 2 || !play.length) return null;
  const last = play.length - 1;
  const lo = Math.max(0, Math.min(last, Math.min(rangeMarks[0]!.frame, rangeMarks[1]!.frame)));
  const hi = Math.max(0, Math.min(last, Math.max(rangeMarks[0]!.frame, rangeMarks[1]!.frame)));
  const out: FormationFrame[] = [];
  for (let i = lo; i <= hi; i += 1) {
    const snap = recordedFrame(i);
    if (!snap) continue;
    out.push(formationFrame(i, i / TAPE_HZ, snap, snap, out.length === 0 ? snap.settings : undefined));
  }
  return out.length ? out : null;
}

export function stepTape(dt: number, scrub: TapeScrub) {
  if (!on || !play.length || locked) return;
  let rate = 0;
  if (scrub === -2) rate = -TAPE_FAST;
  else if (scrub === 2) rate = TAPE_FAST;
  else if (scrub === -1) rate = -TAPE_SLOW;
  else if (scrub === 1) rate = TAPE_SLOW;
  else if (playing) rate = 1;
  if (rate === 0) return;
  const span = tapeSpan();
  const next = Math.max(0, Math.min(span, time + Math.max(0, dt) * rate));
  if (next === time) return;
  time = next;
  publish();
}

export function selfTestTape() {
  order.length = 0;
  liveCount = 0;
  currentPlay = 0;
  count = 0;
  acc = 0;
  play = [];
  on = false;
  playing = false;
  locked = false;
  time = 0;
  heldScrub = 0;
  ready = false;
  clearEdit();
  clearTapeRangeMarks();
  const sim = {
    pose: "carry 1",
    los: 50,
    ballX: 37,
    ballYard: 25,
    players: [{ id: "hb-0", x: 0, yard: 0, hop: 0, facingX: 0, facingYard: 1 }],
  } as Sim;
  if (beginTape()) throw new Error("tape opened before it had footage");
  for (let i = 0; i < TAPE_CAP + 1; i += 1) {
    sim.players[0]!.x = i;
    noteTape(1 / TAPE_HZ, sim);
  }
  if (count !== TAPE_CAP) throw new Error(`tape count ${count}`);
  if (!beginTape()) throw new Error("tape did not open");
  seekTape(0);
  const oldest = tapeFrame();
  if (!oldest || oldest.bodies[0]?.x !== 1) throw new Error("oldest frame was not dropped");
  if (tapeFrameIndex() !== 0 || readTapePlaying()) throw new Error("seek to the start");
  toggleTapeLock();
  seekTape(1);
  stepTape(1, 2);
  if (tapeFrameIndex() !== 0 || !readTapeLocked()) throw new Error("lock did not hold the frame");
  slideTapeSelection(2, 0);
  endTapeNudge();
  if (tapeFrame()?.bodies[0]?.x !== 3) throw new Error("slide");
  const shot = exportTapeFrame();
  const adjusted = shot?.adjusted.players[0];
  const original = shot?.original.players[0];
  if (!shot || !adjusted || !original || adjusted.x !== 3 || original.x !== 1 || adjusted.id !== "hb-0") {
    throw new Error("formation export");
  }
  if (shot.original.ball.x !== 37 || shot.original.ball.owner !== null) throw new Error("formation ball");
  undoTapeEdit();
  if (tapeFrame()?.bodies[0]?.x !== 1) throw new Error("undo");
  redoTapeEdit();
  if (tapeFrame()?.bodies[0]?.x !== 3) throw new Error("redo");
  undoTapeEdit();
  toggleTapeLock();
  if (tapeFrame()?.bodies[0]?.x !== 1) throw new Error("unlock should revert the frame");
  stepTape(1, 2);
  const moved = time;
  if (moved < TAPE_FAST - 0.01 || moved > TAPE_FAST + 0.01) throw new Error(`fast scrub ${moved}`);
  toggleTapePlay();
  if (!readTapePlaying()) throw new Error("play");
  const at = time;
  stepTape(0.5, 0);
  if (Math.abs(time - (at + 0.5)) > 1e-6) throw new Error("playback rate");
  seekTape(0);
  markTapeRange();
  seekTape(1);
  const endIndex = tapeFrameIndex();
  markTapeRange();
  const range = exportTapeRange();
  if (tapeRangeMarkPcts().length !== 2) throw new Error("two marks");
  if (!range || range.length !== endIndex + 1) throw new Error("range download");
  if (range[0]?.frame !== 0 || range[range.length - 1]?.frame !== endIndex) throw new Error("range ends");
  if (exportTapeFrame()) throw new Error("unlocked frame should not download");
  seekTape(0.04);
  markTapeRange();
  const marked = tapeRangeMarkPcts();
  if (marked.length !== 2) throw new Error("third mark moves the nearer one");
  if (!marked.some((pct) => Math.abs(pct - 1) < 1e-6)) throw new Error("far mark stayed");
  if (marked.some((pct) => pct === 0)) throw new Error("near mark should leave the start");
  const shorter = exportTapeRange();
  if (!shorter || shorter.length >= range.length) throw new Error("moved mark shortens the range");
  if (shorter[shorter.length - 1]?.frame !== endIndex) throw new Error("far mark stayed in the file");
  stopTape();
  if (readTapeOn() || readTapeLocked()) throw new Error("stop");
  if (tapeRangeMarkPcts().length !== 0) throw new Error("marks cleared");
  markTapeRange();
  if (tapeRangeMarkPcts().length !== 0) throw new Error("mark while closed");
  if (!readTapeReady()) throw new Error("buffer was cleared");
  order.length = 0;
  liveCount = 0;
  count = 0;
  acc = 0;
  beginTapePlay();
  for (let i = 0; i < 5; i += 1) {
    sim.players[0]!.x = -1 - i;
    noteTape(1 / TAPE_HZ, sim, true);
  }
  for (let i = 0; i < TAPE_CAP + 3; i += 1) {
    sim.players[0]!.x = 1000 + i;
    noteTape(1 / TAPE_HZ, sim);
  }
  if (liveCount !== TAPE_CAP) throw new Error("live cap");
  if (!beginTape()) throw new Error("opening tape");
  seekTape(0);
  const first = tapeFrame();
  if (!first?.opening || first.bodies[0]?.x !== -1) throw new Error("opening frame was trimmed");
  stopTape();
  beginTapePlay();
  for (let i = 0; i < TAPE_CAP; i += 1) {
    sim.players[0]!.x = 5000 + i;
    noteTape(1 / TAPE_HZ, sim);
  }
  if (order.some((frame) => frame.opening && (frame.bodies[0]?.x ?? 0) < 0)) {
    throw new Error("old opening stayed after its play left the tape");
  }
  const kept = order.find((frame) => frame.opening);
  if (kept) throw new Error("a finished play kept its lineup after the cap");
}
