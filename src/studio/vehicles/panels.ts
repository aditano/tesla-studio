import type { FeatureId, PartId } from "../catalog";

/** Open angles (radians) for hinged presentation panels. */
export function panelOpenAngle(
  model: string,
  panel: "hood" | "tailgate" | "door" | "tonneau",
): number {
  switch (panel) {
    case "hood":
      return 0.82;
    case "tailgate":
      // Sedan/hatch lift up and back; Cybertruck folds down.
      return model === "cybertruck" || model === "cybertruck-import"
        ? Math.PI / 2
        : -1.05;
    case "door":
      return model === "cybercab" ? 0.28 : 1.03;
    case "tonneau":
      return 0;
    default: {
      const _never: never = panel;
      return _never;
    }
  }
}

const FEATURE_PART: Partial<Record<FeatureId, PartId | PartId[]>> = {
  frunk: "frunk",
  trunk: "trunk",
  doors: ["door-fl", "door-fr", "door-rl", "door-rr"],
  butterfly: ["door-fl", "door-fr"],
  charge: "charge",
  tonneau: "tonneau",
};

/** Whether a part should animate open from click, feature demo, or hover. */
export function panelActive(
  part: PartId,
  open: Record<PartId, boolean>,
  demoFeature: FeatureId | null,
  hoverPart: PartId | null,
): boolean {
  if (open[part] || hoverPart === part) return true;
  if (!demoFeature) return false;
  const mapped = FEATURE_PART[demoFeature];
  if (!mapped) return false;
  return Array.isArray(mapped) ? mapped.includes(part) : mapped === part;
}
