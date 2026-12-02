import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  Sun,
  X,
} from "lucide-react";
import { VEHICLES, vehicleById, featuresForVehicle } from "./catalog";
import { BACKDROPS } from "./scene/backdrops";
import type { RenderQuality } from "./scene/quality";
import { useStudio } from "./store";
const VehicleCanvas = lazy(() =>
  import("./scene/VehicleCanvas").then((m) => ({ default: m.VehicleCanvas })),
);

class RenderBoundary extends Component<
  { children: ReactNode; modelId: string },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("Tesla Studio renderer failed", error);
  }
  componentDidUpdate(previous: Readonly<{ children: ReactNode; modelId: string }>) {
    if (this.state.failed && previous.modelId !== this.props.modelId) {
      this.setState({ failed: false });
    }
  }
  render() {
    return this.state.failed ? (
      <div className="render-error">
        <h2>The studio couldn’t load.</h2>
        <p>Choose another vehicle, or check your connection and reload.</p>
        <button onClick={() => location.reload()}>Reload studio</button>
      </div>
    ) : (
      this.props.children
    );
  }
}
const featureCopy: Record<string, string> = {
  performance:
    "This trim adds a distinct sport treatment. Move closer to inspect its wheels and brake hardware.",
  headlights:
    "Explore the shape and detail of the front lighting. The studio camera brings the lamps into focus.",
  lightbar:
    "A continuous light signature defines the front of the vehicle. Watch the illuminated blade come to life.",
  doors:
    "The camera moves alongside the vehicle as the doors open, revealing the cabin beyond.",
  frunk:
    "With no engine under the hood, the front compartment creates another place to carry your essentials.",
  trunk: "See the rear cargo area from above as the rear opening lifts.",
  charge:
    "The charge port sits behind a small flap on the driver-side rear quarter.",
  suspension:
    "Watch the body change ride height while the wheels stay planted on the studio floor.",
  tonneau:
    "The powered cover retracts toward the cabin to reveal the pickup bed.",
  butterfly: "The doors lift up and outward to reveal the two-seat cabin.",
  interior:
    "Step inside for a closer view of the seating and dashboard. Drag to look around, then return to the exterior.",
};
const cameraOnlyCopy: Record<string, string> = {
  doors:
    "Frameless doors, a flush beltline, and the cabin behind the glass. This mesh stays closed.",
  frunk:
    "The front storage lid, seen from above. This mesh has no separate hood, so the panel stays closed.",
  trunk:
    "The rear opening and the tail lamps. This mesh has no separate liftgate, so the panel stays closed.",
  charge:
    "The charge port sits on the driver-side rear quarter. This view stays on the closed body.",
  tonneau:
    "The bed cover, seen from above. This mesh has no separate tonneau, so the panel stays closed.",
  suspension:
    "The wheels are part of the closed body, so this view stays on the stance instead of lifting the tires.",
};

function featureCaption(
  feature: { id: string; cameraOnly?: boolean },
  modelId: string,
) {
  if (feature.cameraOnly)
    return cameraOnlyCopy[feature.id] ?? featureCopy[feature.id];
  if (feature.id === "trunk" && modelId === "cybertruck")
    return "Explore the pickup bed as the tailgate lowers and the tonneau cover retracts.";
  if (feature.id === "charge" && modelId === "cybertruck")
    return "The charge port sits on the driver-side bed wall. Watch the inlet cover open.";
  return featureCopy[feature.id];
}

export function Studio() {
  const s = useStudio();
  const def = useMemo(() => {
    const base = vehicleById(s.modelId);
    return { ...base, features: featuresForVehicle(base, s.variantId) };
  }, [s.modelId, s.variantId]);
  const variant =
    def.variants.find((v) => v.id === s.variantId) ?? def.variants[0];
  const paint =
    def.exteriors.find((p) => p.id === s.exteriorId) ?? def.exteriors[0];
  const active = def.features.find((f) => f.id === s.feature);
  const [panel, setPanel] = useState<"configure" | "explore">("configure");
  const [tour, setTour] = useState(false);
  const [help, setHelp] = useState(false);
  const [lost, setLost] = useState(false);
  const [sheet, setSheet] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    if (!help && !lost) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>(".help-modal");
    const getFocusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button,a[href],select,[tabindex="0"]',
        ) ?? [],
      );
    getFocusable()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = getFocusable(),
        first = items[0],
        last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, [help, lost]);
  useEffect(() => {
    const stop = () => setTour(false);
    window.addEventListener("studio-manual-orbit", stop);
    return () => window.removeEventListener("studio-manual-orbit", stop);
  }, []);
  const heritage = s.modelId.includes("heritage");
  useEffect(() => {
    if (!s.feature) {
      s.setDemoFeature(null);
      return;
    }
    const timer = window.setTimeout(
      () => s.setDemoFeature(s.feature),
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1200,
    );
    return () => window.clearTimeout(timer);
  }, [s.feature, s.cameraRevision, s.setDemoFeature]);
  useEffect(() => {
    setTour(false);
  }, [s.modelId, s.variantId]);
  useEffect(() => {
    if (s.demoFeature !== "headlights") return;
    // Flash the lamps for the demo, then hand back whatever the user had chosen.
    // Skip persistence so a mid-demo reload keeps the real preference.
    const previous = useStudio.getState().lightsOn;
    s.setLightsOn(false, false);
    const timer = window.setTimeout(() => s.setLightsOn(true, false), 350);
    return () => {
      window.clearTimeout(timer);
      s.setLightsOn(previous, false);
    };
  }, [s.demoFeature, s.setLightsOn]);
  useEffect(() => {
    if (!tour) return;
    const timer = window.setTimeout(() => {
      const index = def.features.findIndex((f) => f.id === s.feature);
      if (index === def.features.length - 1) {
        setTour(false);
        s.resetPose();
      } else s.setFeature(def.features[index + 1].id);
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [tour, s.feature, def, s.setFeature, s.resetPose]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Escape dismisses an open dialog first; it only resets the view when
      // nothing is layered over the stage.
      if (help) {
        setHelp(false);
        return;
      }
      if (lost) return;
      setTour(false);
      s.resetPose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [help, lost, s.resetPose]);
  useEffect(() => {
    const loss = () => setLost(true);
    window.addEventListener("studio-context-lost", loss);
    return () => window.removeEventListener("studio-context-lost", loss);
  }, []);
  useEffect(() => {
    const update = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  function next(direction: number) {
    setTour(false);
    const i = def.features.findIndex((f) => f.id === s.feature);
    s.setFeature(
      def.features[(i + direction + def.features.length) % def.features.length]
        .id,
    );
  }
  return (
    <main
      className={`studio-app environment-${s.environment} ${sheet ? "sheet-open" : "sheet-closed"}`}
    >
      <div className="vehicle-stage">
        <RenderBoundary modelId={s.modelId}>
          <Suspense
            fallback={
              <div className="boot">
                <span className="eyebrow">TESLA STUDIO</span>
                <p>Setting the scene</p>
              </div>
            }
          >
            <VehicleCanvas />
          </Suspense>
        </RenderBoundary>
      </div>
      <header className="studio-header">
        <a
          href={import.meta.env.BASE_URL}
          className="wordmark"
          aria-label="Tesla Studio home"
        >
          TESLA<span>STUDIO</span>
        </a>
        <div className="header-caption">
          An independent automotive experience
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="icon-button"
            title="Help and credits"
            aria-label="Help and credits"
            onClick={() => setHelp(true)}
          >
            <CircleHelp size={18} aria-hidden="true" />
          </button>
          {document.fullscreenEnabled && (
            <button
              type="button"
              className="icon-button fullscreen"
              title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
              aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              aria-pressed={fullscreen}
              onClick={() => {
                if (document.fullscreenElement)
                  void document.exitFullscreen().catch(() => {});
                else
                  void document.documentElement
                    .requestFullscreen()
                    .catch(() => {});
              }}
            >
              {fullscreen ? (
                <Minimize size={18} aria-hidden="true" />
              ) : (
                <Maximize size={18} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </header>
      <nav className="model-nav" aria-label="Vehicle selection">
        {VEHICLES.map((v) => (
          <button
            key={v.id}
            className={v.id === s.modelId ? "selected" : ""}
            aria-pressed={v.id === s.modelId}
            onClick={() => {
              s.setModel(v.id);
              setTour(false);
            }}
          >
            {v.name}
            <span>{v.tag}</span>
          </button>
        ))}
      </nav>
      <section className="vehicle-title" aria-label="Selected vehicle">
        <p className="eyebrow">
          {heritage
            ? "HERITAGE COLLECTION"
            : s.modelId === "cybercab"
              ? "CONCEPT COLLECTION"
              : "DESIGN COLLECTION"}
        </p>
        <h1>
          {def.name}
          <span>{def.tag}</span>
        </h1>
        <p className="trim-line">
          {variant.name}
          {" · "}
          {paint.name}
        </p>
      </section>
      <div className="stage-tools">
        <button
          type="button"
          className={`tool-pill ${s.autoRotate ? "active" : ""}`}
          aria-pressed={s.autoRotate}
          onClick={() => {
            setTour(false);
            if (s.feature) s.setFeature(null);
            s.setAutoRotate(!s.autoRotate);
          }}
        >
          {s.autoRotate ? (
            <Pause size={14} aria-hidden="true" />
          ) : (
            <Play size={14} aria-hidden="true" />
          )}
          <span>Orbit</span>
        </button>
        <button
          type="button"
          className="tool-pill"
          onClick={() => {
            setTour(false);
            s.resetPose();
          }}
        >
          <RotateCcw size={14} aria-hidden="true" />
          <span>Reset view</span>
        </button>
        <span className="orbit-hint">Drag to rotate · Scroll to zoom</span>
      </div>
      {active && (
        <section className="feature-caption" aria-live="polite">
          <p className="eyebrow">
            FEATURE {String(def.features.indexOf(active) + 1).padStart(2, "0")}{" "}
            / {String(def.features.length).padStart(2, "0")}
          </p>
          <h2>{active.label}</h2>
          <p>{featureCaption(active, s.modelId)}</p>
          <div className="caption-actions">
            <button onClick={() => next(-1)} aria-label="Previous feature">
              <ChevronLeft size={17} />
            </button>
            <button onClick={() => next(1)} aria-label="Next feature">
              <ChevronRight size={17} />
            </button>
            <button
              onClick={() => {
                setTour(false);
                s.resetPose();
              }}
            >
              Return to exterior <ArrowRight size={15} />
            </button>
          </div>
          {tour && (
            <div className="tour-progress" key={`${s.modelId}-${s.feature}`}>
              <span />
            </div>
          )}
        </section>
      )}
      <aside className="control-panel" aria-label="Vehicle studio controls">
        <button
          className="sheet-handle"
          aria-label={sheet ? "Collapse controls" : "Expand controls"}
          aria-expanded={sheet}
          onClick={() => setSheet(!sheet)}
        >
          <span />
        </button>
        <div
          className="panel-tabs"
          role="tablist"
          aria-label="Studio controls"
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            const tabs = ["configure", "explore"] as const;
            const index = tabs.indexOf(panel);
            const next =
              tabs[
                e.key === "ArrowRight"
                  ? (index + 1) % tabs.length
                  : (index - 1 + tabs.length) % tabs.length
              ];
            setPanel(next);
            setSheet(true);
            document.getElementById(`${next}-tab`)?.focus();
          }}
        >
          <button
            type="button"
            role="tab"
            id="configure-tab"
            aria-controls="configure-panel"
            aria-selected={panel === "configure"}
            tabIndex={panel === "configure" ? 0 : -1}
            onClick={() => {
              setPanel("configure");
              setSheet(true);
            }}
          >
            Configure
          </button>
          <button
            type="button"
            role="tab"
            id="explore-tab"
            aria-controls="explore-panel"
            aria-selected={panel === "explore"}
            tabIndex={panel === "explore" ? 0 : -1}
            onClick={() => {
              setPanel("explore");
              setSheet(true);
            }}
          >
            Explore features <span>{def.features.length}</span>
          </button>
        </div>
        <div className="panel-content">
          <div className="panel-scroll">
            {panel === "configure" ? (
              <div
                role="tabpanel"
                id="configure-panel"
                aria-labelledby="configure-tab"
              >
                <div className="section-label">
                  <span>Variant</span>
                  <span>
                    {def.variants.length} options
                  </span>
                </div>
                <div className="variant-options">
                  {def.variants.map((v) => (
                    <button
                      key={v.id}
                      aria-pressed={v.id === variant.id}
                      className={v.id === variant.id ? "selected" : ""}
                      onClick={() => s.setVariant(v.id)}
                    >
                      <span>
                        <strong>{v.name}</strong>
                        <small>{v.subtitle}</small>
                      </span>
                      <i />
                    </button>
                  ))}
                </div>
                <div className="section-label">
                  <span>Paint</span>
                  <span>{paint.name}</span>
                </div>
                <div className="paint-options" role="group" aria-label="Paint">
                  {def.exteriors.map((p) => (
                    <button
                      key={p.id}
                      aria-label={p.name}
                      title={p.name}
                      aria-pressed={p.id === paint.id}
                      className={p.id === paint.id ? "selected" : ""}
                      style={{ "--paint": p.hex } as React.CSSProperties}
                      onClick={() => s.setExterior(p.id)}
                    >
                      <span />
                    </button>
                  ))}
                </div>
                <div className="section-label">
                  <span>Interior</span>
                  <span>
                    {def.interiors.find((i) => i.id === s.interiorId)?.name}
                  </span>
                </div>
                <div className="interior-options" role="group" aria-label="Interior">
                  {def.interiors.map((i) => (
                    <button
                      key={i.id}
                      aria-pressed={i.id === s.interiorId}
                      className={i.id === s.interiorId ? "selected" : ""}
                      onClick={() => s.setInterior(i.id)}
                    >
                      <span style={{ background: i.leather }} />
                      {i.name}
                    </button>
                  ))}
                </div>
                <button
                  className="primary-action"
                  onClick={() => {
                    setPanel("explore");
                    s.setFeature(def.features[0].id);
                    setTour(true);
                  }}
                >
                  Take a guided tour <ArrowRight size={17} />
                </button>
              </div>
            ) : (
              <div
                role="tabpanel"
                id="explore-panel"
                aria-labelledby="explore-tab"
              >
                <div className="section-label">
                  <span>DISCOVER {def.name.toUpperCase()}</span>
                  <button
                    className="text-button"
                    onClick={() => {
                      if (!tour) {
                        s.setFeature(def.features[0].id);
                      }
                      setTour(!tour);
                    }}
                  >
                    {tour ? "Pause tour" : "Play all"}{" "}
                    {tour ? <Pause size={12} /> : <Play size={12} />}
                  </button>
                </div>
                <div className="feature-options">
                  {def.features.map((f, i) => (
                    <button
                      key={f.id}
                      className={s.feature === f.id ? "selected" : ""}
                      aria-pressed={s.feature === f.id}
                      onClick={() => {
                        setTour(false);
                        s.setFeature(s.feature === f.id ? null : f.id);
                      }}
                    >
                      <span className="feature-number">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span>
                        <strong>{f.label}</strong>
                        <small>{f.hint}</small>
                      </span>
                      <ArrowDownLeft size={17} />
                    </button>
                  ))}
                </div>
                <p className="feature-note">
                  Select a feature to move the camera and open that panel. Charge
                  ports stay a camera study, and Cybertruck air suspension does
                  not lift the body.
                </p>
              </div>
            )}
          </div>
          <div className="lighting-controls">
            <div className="section-label">
              <span>
                <Sun size={13} /> Backdrop
              </span>
              <select
                aria-label="Render quality"
                value={s.quality}
                onChange={(e) =>
                  s.setQuality(e.target.value as RenderQuality)
                }
              >
                <option value="auto">Auto quality</option>
                <option value="high">High quality</option>
                <option value="low">Low quality</option>
              </select>
            </div>
            <div className="backdrop-chips" role="group" aria-label="Background">
              {BACKDROPS.map((backdrop) => (
                <button
                  key={backdrop.id}
                  className={s.environment === backdrop.id ? "selected" : ""}
                  aria-pressed={s.environment === backdrop.id}
                  onClick={() => s.setEnvironment(backdrop.id)}
                >
                  {backdrop.label}
                </button>
              ))}
            </div>
            <div className="lamp-toggle">
              <button
                type="button"
                className={s.lightsOn ? "selected" : ""}
                aria-pressed={s.lightsOn}
                aria-label={`Headlights ${s.lightsOn ? "on" : "off"}`}
                onClick={() => s.setLightsOn(!s.lightsOn)}
              >
                Headlights {s.lightsOn ? "on" : "off"}
              </button>
            </div>
          </div>
        </div>
      </aside>
      <footer className="studio-footer">
        <span>
          <i /> LIVE 3D
        </span>
        <span title={def.marketNote}>
          {heritage
            ? "Artist-built mesh · Original-generation design"
            : s.modelId === "model-3"
              ? "Artist-built mesh · Highland"
              : s.modelId === "model-y"
                ? "Sketchfab mesh · Juniper"
                : s.modelId === "cybertruck"
                  ? "Sketchfab mesh · Nieve5677 · CC BY 4.0"
              : s.modelId === "cybercab"
                ? "Authored concept study · CC BY scan pending"
                : "Original authored 3D asset"}
          <b> / </b>Unofficial Tesla visualization
        </span>
      </footer>
      {(help || lost) && (
        <div className="modal-backdrop" onClick={() => !lost && setHelp(false)}>
          <section
            className="help-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-title"
            onClick={(e) => e.stopPropagation()}
          >
            {!lost && (
              <button
                type="button"
                autoFocus
                className="icon-button close-modal"
                aria-label="Close help"
                onClick={() => setHelp(false)}
              >
                <X size={20} aria-hidden="true" />
              </button>
            )}
            <p className="eyebrow">TESLA STUDIO</p>
            <h2 id="help-title">
              {lost ? "Let’s restart the renderer." : "Made to be explored."}
            </h2>
            {lost ? (
              <>
                <p>
                  Your browser interrupted the graphics context. Reload to
                  restore the studio.
                </p>
                <button
                  className="primary-action"
                  onClick={() => location.reload()}
                >
                  Reload studio
                </button>
              </>
            ) : (
              <>
                <p>
                  Drag to orbit. Pinch or scroll to zoom. Select a feature for a
                  camera move. Articulated vehicles also play a short
                  demonstration. Press Escape to return to the exterior.
                </p>
                <p>
                  Highland, Juniper, and Cybertruck use licensed artist meshes.
                  Doors, hoods and rear openings are cut along their shut lines
                  and swing on those hinges. Cybertruck is the Nieve5677
                  Sketchfab model under CC BY 4.0, scaled to the owner-manual
                  length. Air suspension stays a camera study: the tires are part of
                  that shell, so the body is not raised.
                  Cybercab is a rebuilt original concept study used because
                  the CC BY scan could not be downloaded without a Sketchfab
                  account. It is not a production specification. Paint and
                  wheel names follow the North America 2026 Design Studio;
                  trim availability is illustrative. This project is not
                  endorsed by Tesla.
                </p>
                <p>
                  Original-generation Model 3 and Model S meshes by{" "}
                  <a
                    href="https://sketchfab.com/Steven007"
                    target="_blank"
                    rel="noreferrer"
                  >
                    iSteven
                  </a>
                  , licensed{" "}
                  <a
                    href="https://creativecommons.org/licenses/by-nc/4.0/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    CC BY-NC 4.0
                  </a>
                  . Adapted with new materials, normalization and demonstration
                  rigs.{" "}
                  <a
                    href={`${import.meta.env.BASE_URL}models/model-3-heritage/license.txt`}
                  >
                    Model 3 credit
                  </a>{" "}
                  ·{" "}
                  <a
                    href={`${import.meta.env.BASE_URL}models/model-s-heritage/license.txt`}
                  >
                    Model S credit
                  </a>
                  .
                </p>
                <p>
                  Highland mesh by{" "}
                  <a
                    href="https://sketchfab.com/RBLXSupercars"
                    target="_blank"
                    rel="noreferrer"
                  >
                    RBLXSupercars
                  </a>
                  , shared by brandonleong28, under{" "}
                  <a
                    href="https://creativecommons.org/licenses/by/4.0/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    CC BY 4.0
                  </a>
                  . Adapted with compression, material controls and
                  presentation hinges.{" "}
                  <a
                    href={`${import.meta.env.BASE_URL}models/highland/CREDITS.md`}
                  >
                    Highland credits
                  </a>
                  .
                </p>
                <p>
                  Juniper mesh by{" "}
                  <a
                    href="https://sketchfab.com/3d-models/2025-tesla-model-y-619601e7800d418da5922c4fa7833f74"
                    target="_blank"
                    rel="noreferrer"
                  >
                    BloxBloger
                  </a>
                  , licensed{" "}
                  <a
                    href="https://creativecommons.org/licenses/by-nc/4.0/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    CC BY-NC 4.0
                  </a>
                  . Adapted with scale, materials and compression.
                </p>
                <p>
                  Cybertruck mesh by{" "}
                  <a
                    href="https://sketchfab.com/niev"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Nieve5677
                  </a>{" "}
                  —{" "}
                  <a
                    href="https://sketchfab.com/3d-models/tesla-cybertruck-2025-0fe4980c8cbc441382bfb7d4cf9f092e"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Tesla Cybertruck 2025
                  </a>
                  , licensed{" "}
                  <a
                    href="https://creativecommons.org/licenses/by/4.0/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    CC BY 4.0
                  </a>
                  . The higher-detail Sketcher production mesh (
                  <a
                    href="https://sketchfab.com/3d-models/tesla-cybertruck-587a0833e60f465090145b139f6c1bfc"
                    target="_blank"
                    rel="noreferrer"
                  >
                    CC BY 4.0
                  </a>
                  ) and the zwir3kk Cybercab scan (
                  <a
                    href="https://sketchfab.com/3d-models/tesla-cybercab-3d-model-45c25fd8442b45129e47be2e66449ca3"
                    target="_blank"
                    rel="noreferrer"
                  >
                    CC BY 4.0
                  </a>
                  ) need a Sketchfab account to download and are not bundled.{" "}
                  <a
                    href={`${import.meta.env.BASE_URL}models/cybertruck-import/CREDITS.md`}
                  >
                    Cybertruck credits
                  </a>
                  .
                </p>
                <p>
                  Tesla and vehicle names are trademarks of Tesla, Inc. This
                  independent, noncommercial fan project is not affiliated with
                  Tesla.
                </p>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
