/**
 * Offense calls are independent of the defense scheme.
 * Each entry is one distinct carrier path the old keeper sheet could run.
 * Stock Blast already is the blast path, so the list is 24 plays, not 25.
 * A called play keeps these steps. Nothing here advances a cursor.
 */
import type { BlockStyle, CellFacing, DefenseScheme, OffensePlay, OffensePlayId, PlayBookKey, RouteStep } from "./types";

export const OFF_PLAYS: readonly OffensePlay[] = [
  {
    id: "blastR",
    name: "Blast Right",
    arrow: [0.45, 0.55],
    blockStyle: "zoneR",
    family: "blast",
    lockFirst: false,
    steps: [
      { dx: 0.35, dy: 0.55, t: 0.16 },
      { dx: 0.4, dy: 0.9, t: 0.22 },
    ],
  },
  {
    id: "blastOzR",
    name: "Blast Outside Zone Right",
    arrow: [0.55, 0.7],
    blockStyle: "zoneR",
    family: "blast",
    lockFirst: false,
    steps: [
      { dx: 0.55, dy: 0.65, t: 0.18 },
      { dx: 0.7, dy: 0.85, t: 0.26 },
    ],
  },
  {
    id: "blastArrowR",
    name: "Blast Arrow Right",
    arrow: [0.85, 0.5],
    blockStyle: "zoneR",
    family: "blast",
    lockFirst: false,
    steps: [
      { dx: 0.85, dy: 0.45, t: 0.16 },
      { dx: 0.5, dy: 0.8, t: 0.2 },
    ],
    altSteps: [{ dx: -0.55, dy: 0.85, t: 0.2 }],
  },
  {
    id: "blastBounceR",
    name: "Blast Bounce Right",
    arrow: [0.84, 0.92],
    blockStyle: "zoneR",
    family: "blast",
    lockFirst: false,
    steps: [
      { dx: 0.84, dy: 0.91, t: 0.18 },
      { dx: 0.92, dy: 1.36, t: 0.22 },
    ],
    altSteps: [
      { dx: -0.83, dy: 0.94, t: 0.16 },
      { dx: 0.55, dy: 1.34, t: 0.22 },
    ],
  },
  {
    id: "blastDiveL",
    name: "Blast Dive",
    arrow: [-0.22],
    blockStyle: "zoneL",
    family: "blast",
    lockFirst: false,
    steps: [{ dx: -0.22, dy: 0.95, t: 0.28 }],
  },
  {
    id: "blastCutL",
    name: "Blast Left",
    arrow: [-0.35, -0.4],
    blockStyle: "zoneL",
    family: "blast",
    lockFirst: false,
    steps: [
      { dx: -0.35, dy: 0.55, t: 0.16 },
      { dx: -0.4, dy: 0.9, t: 0.22 },
    ],
    altSteps: [
      { dx: 0.35, dy: 0.55, t: 0.16 },
      { dx: 0.4, dy: 0.9, t: 0.22 },
    ],
  },
  {
    id: "blastPlungeL",
    name: "Blast Plunge",
    arrow: [-0.12, -0.5],
    blockStyle: "zoneL",
    family: "blast",
    lockFirst: false,
    steps: [
      { dx: -0.12, dy: 0.3, t: 0.12 },
      { dx: -0.5, dy: 0.95, t: 0.3 },
    ],
  },
  {
    id: "sweepL",
    name: "Pitch Left",
    arrow: [-1.15],
    blockStyle: "wallL",
    family: "pitch",
    lockFirst: false,
    steps: [{ dx: -0.9, dy: 0.5, t: 0.22 }],
  },
  {
    id: "pitchArrowL",
    name: "Pitch Arrow",
    arrow: [-0.85, -0.5],
    blockStyle: "wallL",
    family: "pitch",
    lockFirst: false,
    steps: [
      { dx: -0.85, dy: 0.45, t: 0.16 },
      { dx: -0.5, dy: 0.8, t: 0.2 },
    ],
  },
  {
    id: "pitchLeadL",
    name: "Pitch Lead",
    arrow: [-0.55, -0.4],
    blockStyle: "wallL",
    family: "pitch",
    lockFirst: false,
    steps: [
      { dx: -0.55, dy: 0.7, t: 0.2 },
      { dx: -0.4, dy: 0.85, t: 0.22 },
    ],
  },
  {
    id: "sweepR",
    name: "Sweep Right",
    arrow: [1.15],
    blockStyle: "wallR",
    family: "sweep",
    lockFirst: false,
    steps: [{ dx: 0.9, dy: 0.5, t: 0.22 }],
  },
  {
    id: "sweepOzL",
    name: "Sweep Outside Zone",
    arrow: [-0.55, -0.7],
    blockStyle: "wallL",
    family: "sweep",
    lockFirst: false,
    steps: [
      { dx: -0.55, dy: 0.65, t: 0.18 },
      { dx: -0.7, dy: 0.85, t: 0.26 },
    ],
    altSteps: [
      { dx: 0.55, dy: 0.65, t: 0.18 },
      { dx: 0.7, dy: 0.85, t: 0.26 },
    ],
  },
  {
    id: "river",
    name: "River Right",
    arrow: [-0.4, 0.55, -0.25, 0.7],
    blockStyle: "river",
    family: "river",
    lockFirst: true,
    steps: [
      { dx: -0.45, dy: 0.25, t: 0.14 },
      { dx: 0.5, dy: 0.45, t: 0.16 },
      { dx: -0.3, dy: 0.4, t: 0.14 },
      { dx: 0.55, dy: 0.7, t: 0.2 },
    ],
  },
  {
    id: "riverCounterR",
    name: "River Counter",
    arrow: [-0.4, 0.85],
    blockStyle: "river",
    family: "river",
    lockFirst: true,
    steps: [
      { dx: -0.4, dy: 0.2, t: 0.14 },
      { dx: 0.85, dy: 0.7, t: 0.22 },
    ],
  },
  {
    id: "riverStretchR",
    name: "River Stretch",
    arrow: [0.75, 0.85],
    blockStyle: "river",
    family: "river",
    lockFirst: true,
    steps: [
      { dx: 0.75, dy: 0.35, t: 0.16 },
      { dx: 0.85, dy: 0.7, t: 0.24 },
    ],
    altSteps: [
      { dx: -0.7, dy: 0.25, t: 0.16 },
      { dx: -0.55, dy: 0.5, t: 0.16 },
    ],
  },
  {
    id: "diveL",
    name: "Zig Zag Left",
    arrow: [-0.45, 0.55, -0.5, 0.5, -0.35],
    blockStyle: "zigzag",
    family: "zigzag",
    lockFirst: false,
    steps: [
      { dx: -0.42, dy: 0.72, t: 0.18 },
      { dx: 0.58, dy: 0.75, t: 0.18 },
      { dx: -0.52, dy: 0.78, t: 0.18 },
      { dx: 0.5, dy: 0.78, t: 0.18 },
      { dx: -0.38, dy: 0.85, t: 0.22 },
    ],
  },
  {
    id: "zigzagPressL",
    name: "Zig Zag Press",
    arrow: [-0.9, -0.15],
    blockStyle: "zigzag",
    family: "zigzag",
    lockFirst: false,
    steps: [
      { dx: -0.9, dy: 0.32, t: 0.16 },
      { dx: -0.15, dy: 0.8, t: 0.22 },
    ],
  },
  {
    id: "zigzagSweepR",
    name: "Zig Zag Sweep",
    arrow: [0.9, 0.7],
    blockStyle: "zigzag",
    family: "zigzag",
    lockFirst: false,
    steps: [
      { dx: 0.9, dy: 0.5, t: 0.22 },
      { dx: 0.7, dy: 0.75, t: 0.2 },
    ],
  },
  {
    id: "zigzagFloodR",
    name: "Zig Zag Flood",
    arrow: [0.5, 0.35],
    blockStyle: "zigzag",
    family: "zigzag",
    lockFirst: false,
    steps: [
      { dx: 0.5, dy: 0.6, t: 0.16 },
      { dx: 0.35, dy: 0.9, t: 0.22 },
    ],
    altSteps: [
      { dx: 0.85, dy: 0.45, t: 0.16 },
      { dx: 0.5, dy: 0.8, t: 0.2 },
    ],
  },
  {
    id: "zigzagDelay",
    name: "Zig Zag Delay",
    arrow: [0.04, 0.08],
    blockStyle: "zigzag",
    family: "zigzag",
    lockFirst: false,
    steps: [
      { dx: 0.04, dy: 0.12, t: 0.22 },
      { dx: 0.08, dy: 0.75, t: 0.24 },
    ],
  },
  {
    id: "wedgeL",
    name: "Wedge Left",
    arrow: [0.4, -1.35],
    blockStyle: "wedgeL",
    family: "wedge",
    lockFirst: false,
    steps: [
      { dx: 0.45, dy: 0.12, t: 0.13 },
      { dx: -1.15, dy: 0.5, t: 0.2 },
      { dx: -0.85, dy: 0.75, t: 0.2 },
      { dx: -0.55, dy: 0.9, t: 0.18 },
    ],
  },
  {
    id: "wedgeCounterL",
    name: "Wedge Counter",
    arrow: [0.4, -0.85],
    blockStyle: "wedgeL",
    family: "wedge",
    lockFirst: false,
    steps: [
      { dx: 0.4, dy: 0.2, t: 0.14 },
      { dx: -0.85, dy: 0.7, t: 0.22 },
    ],
  },
  {
    id: "wedgeFloodL",
    name: "Wedge Flood",
    arrow: [-0.5, -0.35],
    blockStyle: "wedgeL",
    family: "wedge",
    lockFirst: false,
    steps: [
      { dx: -0.5, dy: 0.6, t: 0.16 },
      { dx: -0.35, dy: 0.9, t: 0.22 },
    ],
    altSteps: [
      { dx: -0.35, dy: 0.55, t: 0.16 },
      { dx: -0.4, dy: 0.9, t: 0.22 },
    ],
  },
  {
    id: "wedgeSweepL",
    name: "Wedge Sweep",
    arrow: [-0.9, -0.7],
    blockStyle: "wedgeL",
    family: "wedge",
    lockFirst: false,
    steps: [
      { dx: -0.9, dy: 0.5, t: 0.22 },
      { dx: -0.7, dy: 0.75, t: 0.2 },
    ],
  },
];

/**
 * Depths and cluster match the six authored schemes in game.js.
 * Storm and Base are appended after those six, so the first six calls stay in order.
 * Their landmarks come from `assignStorm` and `assignSpin`.
 */
export const DEF_SCHEMES: readonly DefenseScheme[] = [
  { id: "cover4Quarters", name: "Quarters", depthLB: 5.5, depthDB: 12, cluster: "spread" },
  { id: "overloadBlitz", name: "Overload", depthLB: 4.4, depthDB: 9.2, cluster: "left" },
  { id: "prevent", name: "Prevent / Cloud", depthLB: 6.8, depthDB: 13.5, cluster: "spread" },
  { id: "tight", name: "Bear", depthLB: 4.2, depthDB: 8, cluster: "middle" },
  { id: "wide", name: "Fire Zone", depthLB: 5.2, depthDB: 9.5, cluster: "wide" },
  { id: "goalLine", name: "Walk-Up", depthLB: 3.6, depthDB: 6.2, cluster: "middle" },
  { id: "stormBlitz", name: "Storm", depthLB: 4.2, depthDB: 9.5, cluster: "middle" },
  { id: "base", name: "Base", depthLB: 5, depthDB: 9, cluster: "spread" },
];

const STYLE_FLIP: Partial<Record<BlockStyle, BlockStyle>> = {
  wallL: "wallR",
  wallR: "wallL",
  pullL: "pullR",
  pullR: "pullL",
  zoneL: "zoneR",
  zoneR: "zoneL",
  swingL: "swingR",
  swingR: "swingL",
  wedgeL: "wedgeR",
  wedgeR: "wedgeL",
  river: "river",
  zigzag: "zigzag",
};

export function flipPlayId(id: string): string {
  if (id.endsWith("L")) return `${id.slice(0, -1)}R`;
  if (id.endsWith("R")) return `${id.slice(0, -1)}L`;
  return id;
}

export function flipBlockStyle(style: BlockStyle): BlockStyle {
  return STYLE_FLIP[style] ?? style;
}

function flipPlayName(name: string): string {
  return name.replace(/Left/g, "§R§").replace(/Right/g, "Left").replace(/§R§/g, "Right");
}

function cloneSteps(steps: readonly RouteStep[]): RouteStep[] {
  return steps.map((step) => ({ ...step }));
}

/**
 * Family for the block and coverage tweaks.
 * `family` wins. Otherwise the id and name still name the old six rows.
 */
export function playBookKey(play: {
  family?: PlayBookKey;
  id?: string;
  baseId?: string;
  name?: string;
  blockStyle?: string;
} | null): PlayBookKey | "" {
  if (!play) return "";
  if (play.family) return play.family;
  const id = String(play.baseId || play.id || "");
  const name = String(play.name || "");
  if (id.startsWith("blast") || id === "blastR" || (name.startsWith("Blast") && !String(play.blockStyle || "").startsWith("wedge"))) {
    return "blast";
  }
  if (id === "sweepL" || id.startsWith("pitch") || name === "Pitch" || name.startsWith("Pitch ")) return "pitch";
  if (id === "sweepR" || id.startsWith("sweep") || name === "Sweep" || name.startsWith("Sweep ")) return "sweep";
  if (id.startsWith("river") || name === "River" || name.startsWith("River ")) return "river";
  if (id === "diveL" || id.startsWith("zigzag") || id.startsWith("dive") || name === "Zig Zag" || name.startsWith("Zig Zag ")) {
    return "zigzag";
  }
  if (id.startsWith("wedge") || name === "Wedge" || name.startsWith("Wedge ") || String(play.blockStyle || "").startsWith("wedge")) {
    return "wedge";
  }
  return "";
}

/**
 * River and Wedge tweaks follow the defense flip.
 * Every other family follows the offense flip.
 * This does not change the carrier steps.
 */
export function cellFacing(play: OffensePlay, offenseFlipped: boolean, defenseFlipped: boolean): CellFacing {
  const key = playBookKey(play);
  if (key === "river" || key === "wedge") return defenseFlipped ? "flipped" : "stock";
  return offenseFlipped ? "flipped" : "stock";
}

/**
 * Canvas `playSideSign`, including a flip that has not been written onto the play yet.
 * +1 is toward the right sideline. A resolved mirror can pass `offenseFlipped` false.
 */
export function playSideSign(play: { id: string; blockStyle: string }, offenseFlipped = false): -1 | 1 {
  const id = offenseFlipped ? flipPlayId(play.id) : play.id;
  const style = offenseFlipped ? flipBlockStyle(play.blockStyle as BlockStyle) : play.blockStyle;
  if (id.endsWith("L") || style === "wallL" || style === "pullL" || style === "zoneL" || style === "wedgeL" || style === "swingL") {
    return -1;
  }
  if (id.endsWith("R") || style === "wallR" || style === "pullR" || style === "zoneR" || style === "wedgeR" || style === "swingR") {
    return 1;
  }
  return 1;
}

export function mirrorPlay(play: OffensePlay): OffensePlay {
  const baseId = play.baseId || play.id;
  return {
    ...play,
    id: flipPlayId(play.id),
    name: flipPlayName(play.name),
    arrow: play.arrow.map((sample) => -sample),
    blockStyle: flipBlockStyle(play.blockStyle),
    steps: play.steps.map((step) => ({ ...step, dx: -step.dx })),
    altSteps: play.altSteps?.map((step) => ({ ...step, dx: -step.dx })) ?? null,
    baseId,
  };
}

export type PlayCallInput = {
  id: OffensePlayId | string;
  blockStyle?: BlockStyle;
  family?: PlayBookKey;
  name?: string;
  arrow?: readonly number[];
  lockFirst?: boolean;
  steps?: readonly RouteStep[];
  altSteps?: readonly RouteStep[] | null;
  baseId?: string;
};

/**
 * Stock row, then an optional mirror.
 * The returned steps are a copy of that play. The defense scheme is not consulted.
 * `OFF_PLAYS` stays unchanged.
 */
export function resolveCalledPlay(play: PlayCallInput, offenseFlipped = false): OffensePlay {
  const stock = OFF_PLAYS.find((row) => row.id === play.id);
  const base: OffensePlay = stock
    ? {
        ...stock,
        steps: cloneSteps(stock.steps),
        arrow: [...stock.arrow],
        altSteps: stock.altSteps ? cloneSteps(stock.altSteps) : null,
        baseId: stock.id,
      }
    : {
        id: play.id,
        name: play.name ?? play.id,
        arrow: play.arrow ? [...play.arrow] : [],
        blockStyle: play.blockStyle ?? "tight",
        family: play.family || playBookKey(play) || "blast",
        lockFirst: play.lockFirst ?? false,
        steps: cloneSteps(play.steps ?? []),
        altSteps: play.altSteps ? cloneSteps(play.altSteps) : null,
        baseId: play.baseId ?? play.id,
      };
  return offenseFlipped ? mirrorPlay(base) : base;
}

export function schemeById(id: string): DefenseScheme | null {
  return DEF_SCHEMES.find((scheme) => scheme.id === id) ?? null;
}

export type CallCategory = {
  id: string;
  name: string;
  /** Indexes into `OFF_PLAYS` or `DEF_SCHEMES`. */
  indexes: readonly number[];
};

const FAMILY_NAME: Record<PlayBookKey, string> = {
  blast: "Blast",
  pitch: "Pitch",
  sweep: "Sweep",
  river: "River",
  zigzag: "Zig Zag",
  wedge: "Wedge",
};

/** Offense categories follow the play family, in playbook order. */
export function offenseCategories(): readonly CallCategory[] {
  const order: PlayBookKey[] = [];
  const buckets = new Map<PlayBookKey, number[]>();
  OFF_PLAYS.forEach((play, index) => {
    const bucket = buckets.get(play.family);
    if (bucket) bucket.push(index);
    else {
      order.push(play.family);
      buckets.set(play.family, [index]);
    }
  });
  return order.map((id) => ({ id, name: FAMILY_NAME[id], indexes: buckets.get(id) ?? [] }));
}

const CLUSTER_NAME = {
  spread: "Spread",
  left: "Left",
  right: "Right",
  middle: "Middle",
  wide: "Wide",
} as const;

/** Defense categories follow each scheme's alignment cluster, in scheme order. */
export function defenseCategories(): readonly CallCategory[] {
  const order: string[] = [];
  const buckets = new Map<string, number[]>();
  DEF_SCHEMES.forEach((scheme, index) => {
    const id = scheme.cluster;
    const bucket = buckets.get(id);
    if (bucket) bucket.push(index);
    else {
      order.push(id);
      buckets.set(id, [index]);
    }
  });
  return order.map((id) => ({
    id,
    name: CLUSTER_NAME[id as keyof typeof CLUSTER_NAME] ?? id,
    indexes: buckets.get(id) ?? [],
  }));
}
