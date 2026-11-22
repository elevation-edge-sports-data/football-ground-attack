import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { drawPracticeCard } from "./practicePreview";
import type { PlayDiagram } from "./snapArt";
import { DEF_SCHEMES, OFF_PLAYS, defenseCategories, offenseCategories, type CallCategory } from "./sim/plays";
import {
  previewSnapDiagram,
  readArmedCallIndex,
  readBoard,
  readPractice,
  setGameUserCall,
  setPracticePlay,
  setPracticeScheme,
  subscribeBoard,
  subscribePractice,
} from "./sim/boot";
import { readPersonnel, subscribePersonnel } from "./sim/personnel";
import { readAttackNorth } from "./sim/attack";
import { kitById, kitIdForSquad, getUniformSelection, subscribeUniforms } from "./uniforms";
import { versionArchiveMenuOpen } from "./VersionArchive";
import { radialDeadzone, readBasicPad } from "./input";
import { setPlaybookCapture } from "./playbookCapture";
import { FIELD } from "../field/spec";

const CARD_W = 188;
const ART_H = 96;

type Side = "off" | "def";
type Depth = "categories" | "plays";
type Dir = "up" | "down" | "left" | "right";

function wrapIndex(index: number, length: number) {
  if (length <= 0) return 0;
  return ((index % length) + length) % length;
}

function categoryOf(categories: readonly CallCategory[], playIndex: number) {
  const found = categories.findIndex((category) => category.indexes.includes(playIndex));
  return found < 0 ? 0 : found;
}

/** Center the selection. A two-play list shows the other play once. */
function windowSlots(selected: number, length: number): { index: number; picked: boolean }[] {
  if (length <= 0) return [];
  const at = wrapIndex(selected, length);
  if (length === 1) return [{ index: at, picked: true }];
  const above = wrapIndex(at - 1, length);
  if (length === 2) return [
    { index: above, picked: false },
    { index: at, picked: true },
  ];
  return [
    { index: above, picked: false },
    { index: at, picked: true },
    { index: wrapIndex(at + 1, length), picked: false },
  ];
}

function ArtCard({ side, diagram }: { side: Side; diagram: PlayDiagram | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    drawPracticeCard(ref.current, side, diagram);
  }, [side, diagram]);
  return (
    <canvas
      ref={ref}
      width={CARD_W * 2}
      height={ART_H * 2}
      aria-hidden
      style={{ display: "block", width: CARD_W, height: ART_H, background: "#0a1210" }}
    />
  );
}

function triangleStyle(): CSSProperties {
  return {
    width: 28,
    height: 18,
    padding: 0,
    border: 0,
    background: "transparent",
    color: "#e8ece6",
    fontSize: 14,
    lineHeight: 1,
    cursor: "pointer",
  };
}

function PlayStrip({
  side,
  jersey,
  focused,
  depth,
  cursor,
  armedIndex,
  otherIndex,
  categories,
  names,
  live,
  los,
  snapX,
  personnelKey,
  attackNorth,
  top,
  onFocus,
  onCursor,
  onDepth,
  onPick,
}: {
  side: Side;
  jersey: string;
  focused: boolean;
  depth: Depth;
  cursor: number;
  armedIndex: number;
  otherIndex: number;
  categories: readonly CallCategory[];
  names: readonly string[];
  live: PlayDiagram | null;
  los: number;
  snapX: number;
  personnelKey: string;
  attackNorth: boolean;
  top: number;
  onFocus: () => void;
  onCursor: (index: number) => void;
  onDepth: (depth: Depth) => void;
  onPick: (index: number) => void;
}) {
  const category = categories[wrapIndex(cursor, categories.length)] ?? categories[0];
  const playIndexes = category?.indexes ?? [];
  const inPlays = depth === "plays" && playIndexes.length > 0;
  const selectedPos = inPlays ? Math.max(0, playIndexes.indexOf(armedIndex)) : wrapIndex(cursor, categories.length);
  const length = inPlays ? playIndexes.length : categories.length;
  const slots = windowSlots(selectedPos, length);
  const more = length > 3;
  const cache = useRef(new Map<string, PlayDiagram>());
  const [previews, setPreviews] = useState<Record<string, PlayDiagram | null>>({});

  useEffect(() => {
    if (!inPlays) return;
    const next: Record<string, PlayDiagram | null> = {};
    for (const slot of slots) {
      const callIndex = playIndexes[slot.index] ?? 0;
      const playIndex = side === "off" ? callIndex : otherIndex;
      const schemeIndex = side === "def" ? callIndex : otherIndex;
      if (live && playIndex === (side === "off" ? armedIndex : otherIndex) && schemeIndex === (side === "def" ? armedIndex : otherIndex)) {
        continue;
      }
      const key = `${playIndex}|${schemeIndex}|${los}|${snapX}|${personnelKey}|${attackNorth ? 1 : 0}`;
      const cached = cache.current.get(key);
      if (cached) {
        next[key] = cached;
        continue;
      }
      const diagram = previewSnapDiagram(playIndex, schemeIndex, los, snapX);
      if (diagram) {
        cache.current.set(key, diagram);
        if (cache.current.size > 36) {
          const oldest = cache.current.keys().next().value;
          if (oldest) cache.current.delete(oldest);
        }
      }
      next[key] = diagram;
    }
    setPreviews((prev) => {
      const keys = Object.keys(next);
      if (keys.length === Object.keys(prev).length && keys.every((key) => prev[key] === next[key])) return prev;
      return next;
    });
  }, [inPlays, side, armedIndex, otherIndex, los, snapX, personnelKey, attackNorth, selectedPos, playIndexes.join(","), live]);

  const move = (delta: number) => {
    if (!length) return;
    if (!inPlays) {
      onCursor(wrapIndex(cursor + delta, categories.length));
      return;
    }
    const pos = playIndexes.indexOf(armedIndex);
    const from = pos < 0 ? 0 : pos;
    onPick(playIndexes[wrapIndex(from + delta, playIndexes.length)] ?? playIndexes[0] ?? 0);
  };

  const enter = (categoryIndex = cursor) => {
    const next = categories[wrapIndex(categoryIndex, categories.length)];
    if (!next || !next.indexes.length) return;
    onCursor(wrapIndex(categoryIndex, categories.length));
    if (!next.indexes.includes(armedIndex)) onPick(next.indexes[0] ?? 0);
    onDepth("plays");
  };

  const diagramFor = (callIndex: number) => {
    const playIndex = side === "off" ? callIndex : otherIndex;
    const schemeIndex = side === "def" ? callIndex : otherIndex;
    const armedPlay = side === "off" ? armedIndex : otherIndex;
    const armedScheme = side === "def" ? armedIndex : otherIndex;
    if (live && playIndex === armedPlay && schemeIndex === armedScheme) return live;
    const key = `${playIndex}|${schemeIndex}|${los}|${snapX}|${personnelKey}|${attackNorth ? 1 : 0}`;
    return previews[key] ?? cache.current.get(key) ?? null;
  };

  return (
    <div
      style={{
        position: "absolute",
        top,
        ...(side === "def" ? { left: 12 } : { right: 12 }),
        zIndex: 4,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 2,
        pointerEvents: "auto",
        userSelect: "none",
        fontFamily: '"Barlow Condensed", sans-serif',
        color: "#e8ece6",
      }}
      onMouseDown={() => onFocus()}
    >
      {side === "off" && inPlays && category ? (
        <div
          style={{
            width: CARD_W,
            marginBottom: 2,
            fontSize: 18,
            fontWeight: 700,
            letterSpacing: "0.06em",
            textAlign: "center",
            textTransform: "uppercase",
            color: "#e8ece6",
          }}
        >
          {category.name}
        </div>
      ) : null}
      {more ? (
        <button type="button" aria-label={inPlays ? "More plays above" : "More categories above"} onMouseDown={(event) => event.preventDefault()} onClick={() => move(-1)} style={triangleStyle()}>
          ▲
        </button>
      ) : (
        <span style={{ height: 18 }} />
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        {inPlays ? (
          <button
            type="button"
            aria-label="Back to categories"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onDepth("categories")}
            style={{ ...triangleStyle(), width: 22, height: 36, fontSize: 18 }}
          >
            ◀
          </button>
        ) : null}
        <div
          role="listbox"
          aria-label={side === "off" ? "Offense plays" : "Defense plays"}
          aria-activedescendant={focused ? `${side}-strip-selected` : undefined}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            padding: 4,
            borderRadius: 8,
            border: `2px solid ${focused ? jersey : "rgba(255,255,255,0.16)"}`,
            background: "rgba(10, 18, 16, 0.94)",
          }}
        >
          {slots.map((slot) => {
            const picked = slot.picked;
            if (!inPlays) {
              const item = categories[slot.index];
              if (!item) return null;
              return (
                <button
                  key={`${side}-cat-${item.id}`}
                  id={picked ? `${side}-strip-selected` : undefined}
                  type="button"
                  role="option"
                  aria-selected={picked}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => enter(slot.index)}
                  style={{
                    width: CARD_W,
                    minHeight: 36,
                    padding: "6px 8px",
                    borderRadius: 4,
                    border: picked ? "2px solid #fb4f14" : "2px solid rgba(255,255,255,0.16)",
                    background: picked ? "rgba(251, 79, 20, 0.22)" : "#0a1210",
                    color: "#e8ece6",
                    font: "inherit",
                    fontSize: 18,
                    fontWeight: 700,
                    letterSpacing: "0.04em",
                    textTransform: "uppercase",
                    cursor: "pointer",
                  }}
                >
                  {item.name}
                </button>
              );
            }
            const callIndex = playIndexes[slot.index] ?? 0;
            const label = names[callIndex] ?? "";
            return (
              <button
                key={`${side}-play-${callIndex}`}
                id={picked ? `${side}-strip-selected` : undefined}
                type="button"
                role="option"
                aria-selected={picked}
                title={label}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onPick(callIndex)}
                style={{
                  width: CARD_W,
                  padding: 0,
                  borderRadius: 4,
                  overflow: "hidden",
                  border: picked ? "2px solid #fb4f14" : "2px solid rgba(255,255,255,0.16)",
                  background: picked ? "rgba(251, 79, 20, 0.22)" : "#0a1210",
                  color: "#e8ece6",
                  font: "inherit",
                  cursor: "pointer",
                  textAlign: "center",
                }}
              >
                <span
                  style={{
                    display: "block",
                    padding: "4px 6px 2px",
                    fontSize: 15,
                    fontWeight: 700,
                    letterSpacing: "0.04em",
                    textTransform: "uppercase",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {label}
                </span>
                <ArtCard side={side} diagram={diagramFor(callIndex)} />
              </button>
            );
          })}
        </div>
      </div>
      {more ? (
        <button type="button" aria-label={inPlays ? "More plays below" : "More categories below"} onMouseDown={(event) => event.preventDefault()} onClick={() => move(1)} style={triangleStyle()}>
          ▼
        </button>
      ) : (
        <span style={{ height: 18 }} />
      )}
    </div>
  );
}

function personnelKey() {
  const counts = readPersonnel();
  return `${counts.ol},${counts.fb},${counts.te},${counts.wr},${counts.qb},${counts.hb},${counts.dt},${counts.lb},${counts.db}`;
}

/** Practice shows both strips. Game shows the controlled side. Three calls at a time. */
export function PracticeBooks() {
  const ui = useSyncExternalStore(subscribePractice, readPractice);
  const board = useSyncExternalStore(subscribeBoard, readBoard);
  const kits = useSyncExternalStore(subscribeUniforms, getUniformSelection);
  useSyncExternalStore(subscribePersonnel, readPersonnel);
  const hide = board.replay && (ui.mode === "practice" || board.mode === "game");
  const practice = ui.mode === "practice";
  const game = board.mode === "game";
  const userSide: Side = board.side === "def" ? "def" : "off";
  const shown: Side[] = hide ? [] : practice ? ["def", "off"] : game ? [userSide] : [];
  const [focus, setFocus] = useState<Side>(userSide);
  const active: Side = shown.includes(focus) ? focus : (shown[0] ?? "off");
  const [browse, setBrowse] = useState<Record<Side, { depth: Depth; cursor: number }>>({
    off: { depth: "categories", cursor: 0 },
    def: { depth: "categories", cursor: 0 },
  });
  const armedPlay = practice ? ui.playIndex : readArmedCallIndex("off");
  const armedScheme = practice ? ui.schemeIndex : readArmedCallIndex("def");
  const offCategories = offenseCategories();
  const defCategories = defenseCategories();
  const livePlay = !board.awaitSnap && !board.over;
  const keysOn =
    shown.length > 0 &&
    !hide &&
    !ui.aiming &&
    !livePlay &&
    (practice || (board.awaitSnap && !board.over));
  const armedRef = useRef<{ play: number; scheme: number } | null>(null);

  useEffect(() => {
    const playMoved = !armedRef.current || armedRef.current.play !== armedPlay;
    const schemeMoved = !armedRef.current || armedRef.current.scheme !== armedScheme;
    armedRef.current = { play: armedPlay, scheme: armedScheme };
    if (!playMoved && !schemeMoved) return;
    setBrowse((current) => ({
      off: playMoved ? { ...current.off, cursor: categoryOf(offCategories, armedPlay) } : current.off,
      def: schemeMoved ? { ...current.def, cursor: categoryOf(defCategories, armedScheme) } : current.def,
    }));
  }, [armedPlay, armedScheme, offCategories, defCategories]);

  useEffect(() => {
    setPlaybookCapture(keysOn);
    return () => setPlaybookCapture(false);
  }, [keysOn]);

  const pick = (side: Side, index: number) => {
    if (practice) {
      if (side === "off") setPracticePlay(index);
      else setPracticeScheme(index);
      return;
    }
    if (side === userSide) setGameUserCall(index);
  };

  const command = (dir: Dir) => {
    const side = active;
    const categories = side === "off" ? offCategories : defCategories;
    const state = browse[side];
    const armed = side === "off" ? armedPlay : armedScheme;
    if (dir === "left") {
      if (state.depth === "plays") {
        setBrowse((current) => ({ ...current, [side]: { ...current[side], depth: "categories" } }));
      }
      return;
    }
    if (dir === "right") {
      const category = categories[wrapIndex(state.cursor, categories.length)];
      if (!category || !category.indexes.length) return;
      if (!category.indexes.includes(armed)) pick(side, category.indexes[0] ?? 0);
      setBrowse((current) => ({ ...current, [side]: { ...current[side], depth: "plays" } }));
      return;
    }
    const delta = dir === "up" ? -1 : 1;
    if (state.depth === "categories") {
      setBrowse((current) => ({
        ...current,
        [side]: { ...current[side], cursor: wrapIndex(current[side].cursor + delta, categories.length) },
      }));
      return;
    }
    const category = categories[wrapIndex(state.cursor, categories.length)];
    if (!category || !category.indexes.length) return;
    const pos = category.indexes.indexOf(armed);
    const from = pos < 0 ? 0 : pos;
    pick(side, category.indexes[wrapIndex(from + delta, category.indexes.length)] ?? 0);
  };

  const commandRef = useRef(command);
  commandRef.current = command;

  useEffect(() => {
    if (!keysOn) return;
    const onKey = (event: KeyboardEvent) => {
      if (versionArchiveMenuOpen()) return;
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      let dir: Dir | null = null;
      if (event.code === "ArrowUp") dir = "up";
      else if (event.code === "ArrowDown") dir = "down";
      else if (event.code === "ArrowLeft") dir = "left";
      else if (event.code === "ArrowRight") dir = "right";
      if (!dir) return;
      if ((dir === "left" || dir === "right") && event.repeat) return;
      event.preventDefault();
      commandRef.current(dir);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keysOn]);

  useEffect(() => {
    if (!keysOn) return;
    let held: Dir | null = null;
    let nextAt = 0;
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (versionArchiveMenuOpen()) return;
      const pad = readBasicPad();
      const stick = pad ? radialDeadzone(pad.x, -pad.y) : { x: 0, y: 0 };
      let dir: Dir | null = null;
      if (Math.abs(stick.y) >= 0.55 || Math.abs(stick.x) >= 0.55) {
        dir = Math.abs(stick.y) >= Math.abs(stick.x) ? (stick.y > 0 ? "up" : "down") : stick.x > 0 ? "right" : "left";
      }
      const now = performance.now();
      if (dir !== held) {
        held = dir;
        if (dir) {
          commandRef.current(dir);
          nextAt = now + (dir === "up" || dir === "down" ? 280 : 100000);
        }
        return;
      }
      if ((dir === "up" || dir === "down") && now >= nextAt) {
        commandRef.current(dir);
        nextAt = now + 160;
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [keysOn]);

  const offJersey = kitById(practice ? kitIdForSquad("off", userSide, kits) : kits.offId).jersey;
  const defJersey = kitById(practice ? kitIdForSquad("def", userSide, kits) : kits.defId).jersey;
  const los = ui.diagram?.los ?? board.ballOn;
  const snapX = ui.diagram?.snapX ?? FIELD.width / 2;
  const countsKey = personnelKey();
  const attackNorth = readAttackNorth();
  const offNames = OFF_PLAYS.map((play) => play.name);
  const defNames = DEF_SCHEMES.map((scheme) => scheme.name);
  // Clears the bottom-right button row (44px icons, 16px from the edge) at 100% zoom.
  const offTop = 236;
  // Scoreboard starts at 82 and runs through the stat lines. The defense book sits under that.
  const defTop = 292;

  const strip = (side: Side) => (
    <PlayStrip
      side={side}
      jersey={side === "off" ? offJersey : defJersey}
      focused={active === side}
      depth={browse[side].depth}
      cursor={browse[side].cursor}
      armedIndex={side === "off" ? armedPlay : armedScheme}
      otherIndex={side === "off" ? armedScheme : armedPlay}
      categories={side === "off" ? offCategories : defCategories}
      names={side === "off" ? offNames : defNames}
      live={ui.diagram}
      los={los}
      snapX={snapX}
      personnelKey={countsKey}
      attackNorth={attackNorth}
      top={side === "off" ? offTop : defTop}
      onFocus={() => setFocus(side)}
      onCursor={(index) => setBrowse((current) => ({ ...current, [side]: { ...current[side], cursor: index } }))}
      onDepth={(depth) => setBrowse((current) => ({ ...current, [side]: { ...current[side], depth } }))}
      onPick={(index) => pick(side, index)}
    />
  );

  return (
    <>
      {shown.includes("def") ? strip("def") : null}
      {shown.includes("off") ? strip("off") : null}
    </>
  );
}
