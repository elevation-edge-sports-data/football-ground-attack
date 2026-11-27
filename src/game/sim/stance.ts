/**
 * Presnap stances for one snap.
 * Set once after the roster is placed, assigned, looked, and spread.
 * Cleared the first time a halfback steps toward an aim.
 * After the snap, defenders (including the controlled user) and non-halfback
 * offensive players alternate Chase 1 and Chase 2, one flip per stride.
 * The controlled runner is not stored here.
 * The play sim rolls carry 1 or carry 2 onto that player when the formation is armed.
 */
import type { Player } from "../sim";
import { advanceStride, type StrideType } from "../carrierPose";

/** Names already saved in the pose editor. */
const STANCE_3 = "3 point stance";
const STANCE_2 = "2 point stance";
const CHASE_1 = "Chase 1";
const CHASE_2 = "Chase 2";
const STANCE_WR = "WR Set 1";
const STANCE_WR_LEFT = "WR Set 2";

const THREE_POINT = new Set(["OL", "DT"]);

const stances = new WeakMap<Player, string>();
/** Per chaser. `advanceStride` flips the pose once per stride, same length as carry. */
type ChaseClock = { type: StrideType; travel: number; x: number; yard: number };
const chaseClocks = new WeakMap<Player, ChaseClock>();
let revision = 0;
let dirty = false;
const listeners = new Set<() => void>();

/**
 * OL and DT crouch. A WR right of the snap uses WR Set 1. A WR left of the snap
 * uses WR Set 2. Every other player stands in a 2-point.
 * The runner is separate. +x is the right sideline, so left is x below the snap.
 */
export function presnapStance(player: { role: string; controlled: boolean; x: number }, snapX: number): string | null {
  if (player.controlled) return null;
  if (THREE_POINT.has(player.role)) return STANCE_3;
  if (player.role === "WR") return player.x < snapX ? STANCE_WR_LEFT : STANCE_WR;
  return STANCE_2;
}

function publish() {
  dirty = false;
  revision += 1;
  for (const listener of listeners) listener();
}

/** Write the lineup poses onto this roster. `snapX` is the snap at placement. Does not touch the carrier pose clock. */
export function applyPresnapStances(players: readonly Player[], snapX: number) {
  for (const player of players) {
    const name = presnapStance(player, snapX);
    if (name) stances.set(player, name);
    else stances.delete(player);
  }
  // The view reads these on the next render. A roster that is already mounted
  // still needs the notice, or it keeps the bind pose until somebody steps.
  publish();
}

export function stanceOf(player: Player): string | undefined {
  return stances.get(player);
}

function chasePose(type: StrideType): string {
  return type === 1 ? CHASE_1 : CHASE_2;
}

/** Fold this body's travel into the shared stride. The first sample does not count placement. */
function stepChaseClock(player: Player): StrideType {
  const prev = chaseClocks.get(player);
  if (!prev) {
    chaseClocks.set(player, { type: 1, travel: 0, x: player.x, yard: player.yard });
    return 1;
  }
  const distance = Math.hypot(player.x - prev.x, player.yard - prev.yard);
  const advanced = advanceStride(prev.type, prev.travel, distance);
  prev.type = advanced.type;
  prev.travel = advanced.travel;
  prev.x = player.x;
  prev.yard = player.yard;
  return prev.type;
}

/** Post-snap Chase stride. Halfbacks stay on the carrier pose. */
export function chaseEligible(player: { team: string; role: string; controlled: boolean }): boolean {
  if (player.controlled || player.role === "HB") return false;
  return player.team === "def" || player.team === "off";
}

/**
 * After the snap, eligible players alternate Chase 1 and Chase 2.
 * The flip uses the carrier stride length. That includes the controlled defender,
 * whose live input pose still wins in the view when one is set.
 * Halfbacks and the carrier pose stay as they are.
 */
export function applyDefenseChase(players: readonly Player[]) {
  for (const player of players) {
    if (!chaseEligible(player)) continue;
    const name = chasePose(stepChaseClock(player));
    if (stances.get(player) === name) continue;
    stances.set(player, name);
    dirty = true;
  }
  flushStanceReleases();
}

/** Drop the lineup pose once this body takes a step. One notice per frame, from `flushStanceReleases`. */
export function releaseStance(player: Player) {
  if (!stances.has(player)) return;
  stances.delete(player);
  dirty = true;
}

export function flushStanceReleases() {
  if (!dirty) return;
  publish();
}

export function subscribeStances(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function stanceRevision() {
  return revision;
}
