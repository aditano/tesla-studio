import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, advance } from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  Lightformer,
  MeshReflectorMaterial,
  OrbitControls,
  Html,
  useProgress,
} from "@react-three/drei";
import {
  Bloom,
  EffectComposer,
  N8AO,
  Vignette,
} from "@react-three/postprocessing";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { useStudio } from "../store";
import { ActiveVehicle } from "../vehicles/ActiveVehicle";
import { backdropById, lightRig, type Backdrop } from "./backdrops";
import { fillGroundImage } from "./ground";
import { BackdropScenery } from "./scenery";
import { StudioStage } from "./stage";

import { overviewOrbitTarget } from "./framing";
import { frameShot, minOrbitDistance } from "./shots";
import { prefersHighQuality } from "./quality";

function CinematicControls() {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  // Only a phone/desktop breakpoint change should re-frame the shot. Plain
  // resizes must not yank the camera away from where the user orbited it.
  const narrow = useThree((s) => s.size.width < 768);
  const feature = useStudio((s) => s.feature);
  const revision = useStudio((s) => s.cameraRevision);
  const model = useStudio((s) => s.modelId);
  const autoRotate = useStudio((s) => s.autoRotate);
  const steered = useRef(false);
  const flight = useRef<{
    start: THREE.Vector3;
    from: THREE.Vector3;
    end: THREE.Vector3;
    target: THREE.Vector3;
    elapsed: number;
    duration: number;
  } | null>(null);
  // OrbitControls defaults its target to (0,0,0) — the tire contact patch.
  // Seed the geometric center before the first frame so Safari never orbits
  // around the base of the car while the cinematic flight starts.
  useEffect(() => {
    const seed = overviewOrbitTarget(model);
    if (controls.current) {
      controls.current.target.set(...seed);
      controls.current.update();
    }
  }, [model]);
  useEffect(() => {
    steered.current = false;
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = feature === "interior" ? 50 : narrow ? 42 : 32;
    cam.updateProjectionMatrix();
    const framed = frameShot(model, feature ?? "overview", narrow ? 390 : 1024);
    const target = new THREE.Vector3(...framed.target);
    const end = new THREE.Vector3(...framed.position);
    const reduced =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      (window as unknown as { __teslaSnap?: boolean }).__teslaSnap === true;
    const from =
      controls.current?.target.clone() ??
      new THREE.Vector3(...overviewOrbitTarget(model));
    // First mount / hard snap: jump the look-at so we never interpolate from
    // the origin (base of the car).
    if (!controls.current || from.lengthSq() < 1e-6) {
      from.copy(target);
    }
    flight.current = {
      start: camera.position.clone(),
      from,
      end,
      target,
      elapsed: 0,
      duration: reduced ? 0 : 1.65,
    };
  }, [feature, revision, model, camera, narrow]);
  useEffect(() => {
    // Dev-only hook so scripted screenshots can frame arbitrary angles.
    if (!import.meta.env.DEV) return;
    const w = window as unknown as {
      __teslaCam?: (p: number[], t: number[]) => void;
      __teslaScene?: THREE.Scene;
    };
    w.__teslaScene = scene;
    w.__teslaCam = (p, t) => {
      flight.current = null;
      camera.position.set(p[0], p[1], p[2]);
      controls.current?.target.set(t[0], t[1], t[2]);
      controls.current?.update();
    };
    let clock = 0;
    (w as { __teslaStep?: (frames?: number) => void }).__teslaStep = (frames = 1) => {
      for (let i = 0; i < frames; i++) {
        clock += 50;
        advance(clock, true);
      }
    };
    return () => {
      delete w.__teslaCam;
      delete w.__teslaScene;
      delete (w as { __teslaStep?: unknown }).__teslaStep;
    };
  }, [camera, scene]);
  useFrame((_, delta) => {
    const snap = (window as unknown as { __teslaSnap?: boolean }).__teslaSnap === true;
    if (feature === "interior") {
      flight.current = null;
      return;
    }
    const f = flight.current,
      c = controls.current;
    if (!f || !c) return;
    f.elapsed += snap ? f.duration || 1 : Math.min(delta, 0.05);
    const t = f.duration === 0 || snap ? 1 : Math.min(1, f.elapsed / f.duration);
    const e = t * t * t * (t * (t * 6 - 15) + 10);
    camera.position.lerpVectors(f.start, f.end, e);
    camera.position.y = Math.max(camera.position.y, 0.45);
    c.target.lerpVectors(f.from, f.target, e);
    c.update();
    if (t === 1) flight.current = null;
  });
  // OrbitControls clamps a seated viewpoint back out of the cabin. Re-apply
  // the interior pose after that update until the user actually drags.
  useFrame(() => {
    if (feature !== "interior" || steered.current) return;
    const framed = frameShot(model, "interior", narrow ? 390 : 1024);
    camera.position.set(framed.position[0], framed.position[1], framed.position[2]);
    const look = controls.current?.target;
    if (look) look.set(framed.target[0], framed.target[1], framed.target[2]);
    camera.lookAt(framed.target[0], framed.target[1], framed.target[2]);
  }, 0.5);
  const inside = feature === "interior";
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      autoRotate={autoRotate && !feature}
      autoRotateSpeed={0.45}
      minDistance={minOrbitDistance(model, feature, narrow ? 390 : 1024)}
      maxDistance={18}
      minPolarAngle={inside ? 0.04 : 0.12}
      maxPolarAngle={inside ? 2.6 : Math.PI / 2 - 0.04}
      onStart={() => {
        steered.current = true;
        flight.current = null;
        useStudio.getState().setAutoRotate(false);
        useStudio.getState().setHover(null);
        window.dispatchEvent(new Event("studio-manual-orbit"));
      }}
    />
  );
}

function useBackdrop() {
  const mode = useStudio((s) => s.environment);
  return backdropById(mode);
}

function ToneMap() {
  const backdrop = useBackdrop();
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = backdrop.exposure;
    gl.shadowMap.enabled = true;
    // three r18x deprecated PCFSoftShadowMap and downgrades it with a warning.
    gl.shadowMap.type = THREE.PCFShadowMap;
  }, [gl, backdrop.exposure]);
  return null;
}

function StudioEnvironment({
  backdrop,
}: {
  backdrop: Backdrop;
}) {
  const { day, night } = backdrop;
  return (
    <>
      <Lightformer
        form="rect"
        intensity={day ? 1.15 : night ? 0.85 : 0.55}
        position={[0, 9.2, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={day ? [28, 20, 1] : [22, 16, 1]}
        color="#ffffff"
      />
      <Lightformer
        form="rect"
        intensity={day ? 0.85 : night ? 1.2 : 0.55}
        position={[0, 8.6, -0.4]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[20, day ? 2.4 : 0.7, 1]}
        color="#ffffff"
      />
      <Lightformer
        form="rect"
        intensity={day ? 0.7 : night ? 1.1 : 0.7}
        position={[0, 8.5, 1.6]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[16, day ? 1.6 : 0.45, 1]}
        color="#f4f7fb"
      />
      <Lightformer
        form="rect"
        intensity={day ? 1.05 : night ? 1.4 : 1.15}
        position={backdrop.keyPosition}
        scale={[12, day ? 6 : 4.6, 1]}
        color={backdrop.keyColor}
      />
      <Lightformer
        form="rect"
        intensity={day ? 0.7 : night ? 0.55 : 0.42}
        position={backdrop.fillPosition}
        scale={[14, 4.2, 1]}
        color={backdrop.fillColor}
      />
      <Lightformer
        form="rect"
        intensity={day ? 1.1 : night ? 0.85 : 0.75}
        position={[0, 3.6, 10.5]}
        rotation={[0, Math.PI, 0]}
        scale={[14, 5, 1]}
        color="#ffffff"
      />
      <Lightformer
        form="rect"
        intensity={day ? 0.9 : night ? 1.05 : 0.65}
        position={[0, 3.2, -10.8]}
        scale={[12, 4.6, 1]}
        color="#ffffff"
      />
      {!day && (
        <Lightformer
          form="ring"
          intensity={night ? 0.85 : 0.55}
          position={[0, 6.4, -0.6]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={8}
          color="#ffffff"
        />
      )}
      <Lightformer
        form="rect"
        intensity={day ? 0.55 : night ? 0.14 : 0.28}
        position={[0, -0.4, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[18, 18, 1]}
        color={day ? "#c5cad0" : "#6e747c"}
      />
    </>
  );
}

function OutdoorEnvironment({ backdrop }: { backdrop: Backdrop }) {
  return (
    <>
      {/* Sky panel stays high so the hood mirror does not catch a white hotspot. */}
      <Lightformer
        form="rect"
        intensity={backdrop.day ? 2.2 : 0.7}
        position={[0, 11, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[18, 14, 1]}
        color={backdrop.hemiSky}
      />
      <Lightformer
        form="rect"
        intensity={backdrop.day ? 2.4 : 1.35}
        position={backdrop.keyPosition}
        scale={[9, 4.2, 1]}
        color={backdrop.keyColor}
      />
      <Lightformer
        form="rect"
        intensity={0.45}
        position={[backdrop.fillPosition[0], 2.4, backdrop.fillPosition[2]]}
        scale={[11, 3.2, 1]}
        color={backdrop.fillColor}
      />
      <Lightformer
        form="rect"
        intensity={backdrop.day ? 0.55 : 0.28}
        position={[0, 1.4, -14]}
        scale={[28, 3.4, 1]}
        color={backdrop.skyBottom}
      />
      <Lightformer
        form="rect"
        intensity={0.42}
        position={[0, -0.6, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[24, 24, 1]}
        color={backdrop.floor}
      />
    </>
  );
}

function CabinFill() {
  const feature = useStudio((s) => s.feature);
  const model = useStudio((s) => s.modelId);
  const inside = feature === "interior";
  const y =
    model === "cybertruck" ? 1.28 : model === "cybercab" ? 0.9 : model === "model-y" ? 1.12 : 1.02;
  const ceiling: [number, number, number] =
    model === "cybertruck" ? [0, 1.42, 0.2] : [0, y + 0.22, 0.2];
  const dash: [number, number, number] =
    model === "cybertruck" ? [0, 1.08, 0.02] : [0, y - 0.08, -0.55];
  return (
    <>
      <pointLight
        position={ceiling}
        intensity={inside ? (model === "cybertruck" ? 0.62 : 0.55) : 0.2}
        distance={2.4}
        decay={2}
        color="#fff4e8"
      />
      <pointLight
        position={dash}
        intensity={inside ? (model === "cybertruck" ? 0.36 : 0.28) : 0.08}
        distance={1.8}
        decay={2}
        color="#d5e7ef"
      />
    </>
  );
}
function Lighting({ high }: { high: boolean }) {
  const backdrop = useBackdrop();
  const rig = lightRig(backdrop);
  return (
    <>
      <color attach="background" args={[backdrop.background]} />
      <fog attach="fog" args={[backdrop.fog, backdrop.fogNear, backdrop.fogFar]} />
      <hemisphereLight
        intensity={backdrop.hemiIntensity}
        color={backdrop.hemiSky}
        groundColor={backdrop.hemiGround}
      />
      <CabinFill />
      <directionalLight
        position={rig.key.position}
        intensity={rig.key.intensity}
        color={rig.key.color}
        castShadow
        shadow-mapSize={[high ? 2048 : 1024, high ? 2048 : 1024]}
        shadow-bias={-0.00018}
        shadow-normalBias={0.03}
        shadow-radius={3}
        shadow-camera-near={1}
        shadow-camera-far={30}
        shadow-camera-left={-8.5}
        shadow-camera-right={8.5}
        shadow-camera-top={8.5}
        shadow-camera-bottom={-8.5}
      />
      <directionalLight
        position={rig.fill.position}
        intensity={rig.fill.intensity}
        color={rig.fill.color}
      />
      {rig.rim.intensity > 0 && (
        <directionalLight
          position={rig.rim.position}
          intensity={rig.rim.intensity}
          color={rig.rim.color}
        />
      )}
      <Environment
        resolution={high ? (backdrop.mirror ? 1024 : 512) : 256}
        environmentIntensity={backdrop.envIntensity}
        frames={1}
        key={backdrop.id}
      >
        {backdrop.mirror ? (
          <StudioEnvironment backdrop={backdrop} />
        ) : (
          <OutdoorEnvironment backdrop={backdrop} />
        )}
      </Environment>
      {backdrop.scenery !== "none" ? (
        <BackdropScenery backdrop={backdrop} />
      ) : (
        <StudioStage backdrop={backdrop} />
      )}
    </>
  );
}
function Floor({ high }: { high: boolean }) {
  const backdrop = useBackdrop();
  const { day, night } = backdrop;
  const bg = backdrop.fog;
  const floor = backdrop.floor;
  const fadeMap = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d")!;
    const grad = ctx.createRadialGradient(256, 256, 40, 256, 256, 256);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(0.58, "rgba(0,0,0,0.18)");
    grad.addColorStop(0.84, "rgba(0,0,0,0.7)");
    grad.addColorStop(1, "rgba(0,0,0,1)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.NoColorSpace;
    return texture;
  }, []);
  const floorMap = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#2f353c";
    ctx.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 14000; i++) {
      const n = 18 + Math.random() * 22;
      ctx.fillStyle = `rgba(${n},${n + 2},${n + 4},${0.08 + Math.random() * 0.12})`;
      ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
    }
    ctx.strokeStyle = "rgba(210,218,226,0.16)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 1024; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 1024);
      ctx.moveTo(0, i);
      ctx.lineTo(1024, i);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(230,236,242,0.28)";
    ctx.lineWidth = 1.4;
    for (let i = 0; i <= 1024; i += 256) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 1024);
      ctx.moveTo(0, i);
      ctx.lineTo(1024, i);
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(6, 6);
    texture.colorSpace = THREE.NoColorSpace;
    texture.anisotropy = 8;
    return texture;
  }, []);
  const groundNoise = useMemo(() => {
    if (backdrop.mirror) return null;
    const size = 512;
    const data = new Uint8ClampedArray(size * size * 4);
    fillGroundImage(backdrop.id, data, size);
    const texture = new THREE.DataTexture(data, size, size);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(4, 4);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.anisotropy = 8;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }, [backdrop.id, backdrop.mirror]);
  useEffect(() => () => floorMap.dispose(), [floorMap]);
  useEffect(() => () => fadeMap.dispose(), [fadeMap]);
  useEffect(() => () => groundNoise?.dispose(), [groundNoise]);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]}>
        <circleGeometry args={[2000, 64]} />
        <meshBasicMaterial color={bg} />
      </mesh>
      {backdrop.mirror ? (
        <>
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
            position={[0, -0.015, 0]}
          >
            <circleGeometry args={[32, 64]} />
            <MeshReflectorMaterial
              resolution={high ? 1024 : 512}
              blur={[300, 100]}
              mixBlur={0.86}
              mixStrength={night ? 0.5 : day ? 1.55 : 1.32}
              mixContrast={0.88}
              roughness={night ? 0.88 : day ? 0.8 : 0.84}
              metalness={night ? 0.06 : day ? 0.08 : 0.1}
              color={floor}
              mirror={night ? 0.025 : day ? 0.05 : 0.04}
              depthScale={0.34}
              minDepthThreshold={0.35}
              maxDepthThreshold={1.45}
            />
          </mesh>
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, -0.012, 0]}
            receiveShadow
          >
            <circleGeometry args={[28, 64]} />
            <meshStandardMaterial
              map={floorMap}
              color="#d8dee6"
              roughness={0.92}
              metalness={0.04}
              transparent
              opacity={night ? 0.42 : day ? 0.7 : 0.62}
              depthWrite={false}
            />
          </mesh>
        </>
      ) : (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
          position={[0, -0.012, 0]}
        >
          <circleGeometry args={[48, 64]} />
          <meshStandardMaterial
            color="#ffffff"
            map={groundNoise ?? undefined}
            roughness={0.92}
            metalness={0.03}
          />
        </mesh>
      )}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.011, 0]}>
        <circleGeometry args={[32, 64]} />
        <meshBasicMaterial
          color={bg}
          alphaMap={fadeMap}
          transparent
          depthWrite={false}
        />
      </mesh>
      <ContactShadows
        // Outdoor terrain and roads rise to about 0.03 under the car; a
        // shadow below them is hidden and the car looks like it floats.
        position={[0, backdrop.mirror ? 0.002 : 0.034, 0]}
        opacity={night ? 0.72 : day ? 0.48 : 0.58}
        scale={48}
        blur={high ? 2.1 : 2.6}
        far={4.2}
        resolution={high ? 1024 : 512}
        color="#000000"
      />
    </>
  );
}
const LOAD_WATCHDOG_MS = 60000;

function Loading() {
  const { progress, active, errors, loaded, total } = useProgress();
  const [timedOut, setTimedOut] = useState(false);
  const [indeterminate, setIndeterminate] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setTimedOut(true), LOAD_WATCHDOG_MS);
    return () => window.clearTimeout(id);
  }, []);
  // When content-length is missing, drei reports total=0. Fall back to an
  // indeterminate bar instead of a stuck 0% reading.
  useEffect(() => {
    if (total > 0 || !active) {
      setIndeterminate(false);
      return;
    }
    const id = window.setTimeout(() => setIndeterminate(true), 400);
    return () => window.clearTimeout(id);
  }, [total, active]);
  const failed = errors.length > 0 || timedOut;
  // Prefer raw item counts over drei's offset progress, which can read as a
  // stuck mid-teens percentage while meshopt decode still owns the main thread.
  const known = total > 0;
  const pct = known
    ? Math.min(100, Math.max(0, Math.round((loaded / total) * 100)))
    : Number.isFinite(progress) && progress > 0
      ? Math.min(100, Math.max(0, Math.round(progress)))
      : 0;
  const showBar = !failed;
  return (
    <Html center>
      <div
        className={`scene-loading${failed ? " scene-loading-error" : ""}${
          indeterminate && !known ? " scene-loading-indeterminate" : ""
        }`}
        role="status"
        aria-live="polite"
        aria-busy={!failed}
      >
        {failed ? (
          <div className="scene-loading-copy">
            <strong>
              {errors.length > 0
                ? "Vehicle failed to load"
                : "Vehicle is taking too long"}
            </strong>
            <span>
              {errors.length > 0
                ? "Check your connection, then reload the studio."
                : "Software rendering or a slow network can stall here. Try Low quality, another browser, or reload."}
            </span>
            <button type="button" onClick={() => location.reload()}>
              Reload studio
            </button>
          </div>
        ) : (
          <>
            <div className="scene-loading-label">
              {active
                ? known
                  ? `Loading vehicle ${pct}%`
                  : "Loading vehicle"
                : "Preparing vehicle"}
            </div>
            {showBar && (
              <div
                className="scene-loading-track"
                aria-hidden={indeterminate && !known}
              >
                <span
                  className="scene-loading-fill"
                  style={
                    known || pct > 0
                      ? { width: `${Math.max(pct, known ? 4 : pct)}%` }
                      : undefined
                  }
                />
              </div>
            )}
          </>
        )}
      </div>
    </Html>
  );
}
function ContextGuard() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const canvas = gl.domElement;
    const handler = (e: Event) => {
      e.preventDefault();
      window.dispatchEvent(new Event("studio-context-lost"));
    };
    canvas.addEventListener("webglcontextlost", handler);
    return () => canvas.removeEventListener("webglcontextlost", handler);
  }, [gl]);
  return null;
}
function PostFX({ high }: { high: boolean }) {
  const backdrop = useBackdrop();
  const interior = useStudio((s) => s.feature) === "interior";
  if (!high) return null;
  return (
    // The composer renders offscreen, which discards the canvas MSAA. Without
    // it thin specular edges (panel creases, trim) sparkle and stair-step.
    <EffectComposer multisampling={4} enableNormalPass={false}>
      <N8AO aoRadius={0.24} intensity={backdrop.ao} halfRes />
      <Bloom
        luminanceThreshold={interior ? 0.98 : backdrop.bloomThreshold}
        luminanceSmoothing={0.22}
        intensity={interior ? backdrop.bloomIntensity * 0.12 : backdrop.bloomIntensity}
        mipmapBlur
      />
      <Vignette
        eskil={false}
        offset={backdrop.vignetteOffset}
        darkness={backdrop.vignetteDarkness}
      />
    </EffectComposer>
  );
}
export function VehicleCanvas() {
  const quality = useStudio((s) => s.quality);
  const [narrow, setNarrow] = useState(() => window.innerWidth < 768);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 767px)");
    const update = () => setNarrow(m.matches);
    m.addEventListener("change", update);
    return () => m.removeEventListener("change", update);
  }, []);
  const high = prefersHighQuality(quality, narrow ? 767 : 1024);
  return (
    <Canvas
      frameloop="always"
      // Percentage soft shadows are expensive. Skip them on Low / phone Auto so
      // software GL (SwiftShader) is less likely to stall or lose the context.
      shadows={high ? "percentage" : false}
      dpr={[1, high ? 1.75 : 1]}
      camera={{ position: [5.05, 1.95, -6.25], fov: 32, near: 0.035, far: 400 }}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1,
        alpha: false,
        // "high-performance" can make getContext fail on software GL
        // (llvmpipe / SwiftShader), which skips the Loading UI entirely.
        powerPreference: "default",
        failIfMajorPerformanceCaveat: false,
      }}
      onPointerMissed={() => {
        if (useStudio.getState().hoverPart) useStudio.getState().setHover(null);
      }}
      fallback={
        <div className="render-error">
          This studio needs WebGL. Try a browser with hardware acceleration
          enabled.
        </div>
      }
    >
      <ContextGuard />
      <ToneMap />
      <Lighting high={high} />
      <Suspense fallback={<Loading />}>
        <ActiveVehicle />
      </Suspense>
      <Floor high={high} />
      <CinematicControls />
      <PostFX high={high} />
    </Canvas>
  );
}
