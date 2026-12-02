# Tesla Vehicle Studio

**Tech stack:** TypeScript, React 19, Three.js, React Three Fiber, Zustand, Vite, Tailwind CSS.

An independent, noncommercial browser vehicle studio with configurable finishes, studio lighting, and guided feature demonstrations.

**Live:** [Tesla Vehicle Studio](https://aditano.github.io/tesla-studio/)

![Tesla Vehicle Studio at 1280x800](docs/screenshots/studio-1280x800.png)

![Configure drawer with Backdrop and quality controls](docs/screenshots/studio-configure.png)

![Tesla Vehicle Studio at 1024x768](docs/screenshots/studio-1024x768.png)

![Tesla Vehicle Studio phone layout](docs/screenshots/studio-390x844.png)

## Experience

- Model and trim selection, exterior colors, interior finishes, and trim-specific sport hardware.
- Guided tours with eased camera moves and articulated panel demos. Individual features can be selected, revisited, or exited.
- Studio, daylight and midnight cyclorama stages plus Mars, forest, night city and desert backdrops. Outdoor scenes use a procedural sky, horizon or skyline, terrain, and a key, fill and rim light rig. Reflection maps are generated in Three.js. No remote HDRIs.
- Touch orbit and pinch zoom, collapsible mobile controls, and Auto / High / Low render quality. Loading and error states, keyboard-accessible controls, and a help/credits dialog.

## Vehicles and meshes

| Vehicle | Source | Notes |
| --- | --- | --- |
| Model 3 / Model S heritage | iSteven (CC BY-NC 4.0) | Artist original-generation meshes with presentation hinge cuts |
| Model 3 Highland | RBLXSupercars via brandonleong28 (CC BY 4.0), ~180k triangles | Original textures. Doors, hood and trunk cut from the shell |
| Model Y Juniper | BloxBloger Sketchfab (CC BY-NC), ~307k triangles | Hinged doors, hood and liftgate with a full-width light bar |
| Cybertruck | Nieve5677 Sketchfab (CC BY 4.0), ~73k triangles | Stainless, glass, tire and trim roles. Air suspension is camera-only because wheels are fused into the shell |
| Cybercab | Original concept study | The zwir3kk CC BY scan needs a Sketchfab login, so it is not bundled |

See [asset sourcing](docs/asset-sourcing.md) and the per-asset `CREDITS.md` files under `public/models/` for provenance.

## Controls

Drag to orbit. Scroll or pinch to zoom. Select **Explore features** for an individual demonstration or **Take a guided tour** for a sequence. Manually orbiting pauses a guided tour. **Reset view** or Escape closes the vehicle and returns the camera to its exterior shot. Orbit rotation is opt-in.

## Fidelity and scope

This is a real-time WebGL showcase, **not an Unreal Engine renderer or a factory CAD configurator**. Panel partitions are approximate demonstration rigs, not factory articulation meshes. Panel seams and interior detail can show limits at close range. Wheel and paint treatments are visualization choices, not guaranteed OEM option geometry. Heritage labels stay on older-generation designs. Trim, color and interior choices are illustrative rather than a current Tesla ordering guide. No live pricing, range or performance figures are fabricated. This is not a Tesla-endorsed project.

## In progress

Tesla Vehicle Studio is an active demo, not a finished product. Known unfinished items include:

- Highland A-pillar and side-window mesh noise under software GL (SwiftShader). Material depth and side flags were tightened. Remaining jagged edges look like shut-line cuts plus renderer limits, not a confirmed asset hole to rewrite.
- Phone-sized viewports can fail to show the car or lose the WebGL context under SwiftShader when the bottom sheet resizes. Layout and camera framing project the car into view. Hardware WebGL is the intended path.
- Photoreal paint, glass and interior fidelity still lag a factory CAD or Unreal configurator.
- Cybercab remains an original concept study until a redistributable CC BY scan can ship in-repo.

## Development

```sh
npm ci
npm run dev
npm test
npm run build
# Regenerate the four newer vehicle assets
npm run assets:build
```

The Vite base path remains `/tesla-studio/` for the existing GitHub Pages site. The rendering code is lazy-loaded separately from the interface. Imported meshes and textures are served from `public/models/`. Google Fonts is optional, with local system-font fallback.

`npm test` covers model/trim/feature selection, camera-shot coverage, state reset and invalid options, heritage and compressed GLB decode through Three.js, geometry budgets, hinge directions, Highland texture paths and scale, scenery clearance against studio cameras, and the headlight ground pool orientation. These are structural tests, not GPU screenshot or browser interaction tests.

GitHub Actions runs a clean install, TypeScript, the tests, and the production build on pull requests and on `main`. Only a push to `main` (or a manual run there) publishes `dist` to the existing `gh-pages` branch.

## Architecture

- `src/studio/catalog.ts`: vehicles, variants, palettes and feature availability.
- `src/studio/store.ts`: configuration, tour focus, animation state and reset behavior.
- `src/studio/Studio.tsx`: responsive configurator and guided-tour orchestration.
- `src/studio/scene/`: lighting, quality settings, camera shots, backdrops and clearance.
- `src/studio/vehicles/`: glTF loading, material adaptation, articulation and lamp beams.
- `scripts/assets/`: reproducible geometry authoring and lossless mesh compression.
- `public/models/`: heritage, Highland, Juniper, Cybertruck and authored Cybercab assets.

## Asset credits and license

Bundled third-party meshes keep their own terms. Runtime adaptations include transform normalization, materials, color configuration and approximate panel articulation. Noncommercial use only where the asset license requires it. This does not relicense unrelated source code.

- Highland by **RBLXSupercars**, shared by **brandonleong28**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [Highland credits](public/models/highland/CREDITS.md).
- Heritage Model 3 and Model S by **iSteven**, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), obtained via [Gregd713/TeslaFactory](https://github.com/Gregd713/TeslaFactory/tree/main/public). Original `license.txt` files stay with the assets.
- Juniper by **BloxBloger**, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). See [Juniper credits](public/models/juniper/CREDITS.md).
- Cybertruck by **Nieve5677**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [Cybertruck credits](public/models/cybertruck-import/CREDITS.md).
- The zwir3kk Cybercab scan is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and is not bundled. The in-app Cybercab is an original concept study.

Vehicle identity references: [Model 3](https://www.tesla.com/model3), [Model Y](https://www.tesla.com/modely), [Cybertruck](https://www.tesla.com/cybertruck). Catalog entries represent the designs in this showcase, not current availability.

Tesla and model names are trademarks of Tesla, Inc. This project is not affiliated with or endorsed by Tesla.

## License

Copyright 2026 Anthony DiTano.

Tesla Vehicle Studio's own source code and original materials are licensed under the GNU General Public License, version 3 or any later version (`GPL-3.0-or-later`). The full official text is in [LICENSE](LICENSE). The short copyright notice and asset-exception summary live in [NOTICE](NOTICE).

Third-party car models and assets keep their own terms listed under [Asset credits and license](#asset-credits-and-license). The project license does not relicense them. Tesla trademarks keep Tesla's own terms and are not granted by the GPL.
