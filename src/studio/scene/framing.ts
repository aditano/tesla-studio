import type { ModelId } from "../catalog";

/**
 * Geometric centers of prepared vehicle meshes (metres, +Y up, −Z forward).
 * Measured from runtime bounding boxes after normalize/articulate. Overview
 * OrbitControls targets lock here so the car pivots around its mass, not the
 * tire contact patch at y = 0.
 */
export const VEHICLE_CENTER: Record<ModelId, readonly [number, number, number]> = {
  "model-3": [0, 0.71, 0],
  "model-y": [0, 0.83, 0],
  cybertruck: [0, 0.9, 0],
  cybercab: [0, 0.62, 0],
  "model-3-heritage": [0, 0.72, 0],
  "model-s-heritage": [0, 0.74, 0],
};

/** Overview orbit look-at. Slight +Z bias keeps the nose from dominating. */
export function overviewOrbitTarget(
  model: ModelId,
): [number, number, number] {
  const [x, y, z] = VEHICLE_CENTER[model];
  return [x, y, z + 0.06];
}

/** How far an overview shot target may sit from the geometric center on Y. */
export const OVERVIEW_CENTER_TOLERANCE = 0.08;
