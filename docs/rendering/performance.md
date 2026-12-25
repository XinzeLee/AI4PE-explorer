# Converter viewer performance report

**Component lookup reached 169× on the Intel laptop.** This is the calculation the viewer uses to identify the part under the pointer on hover or click. A separate test on identical geometry measured **220×** for the new search algorithm. The interactive viewer gained **16%** in median rotation throughput. The 100× result applies only to component lookup.

[Original data and rotation runs](measurements.json) · [Same-model comparison](picking.json) · [Blender renders and model files](README.md)

## Visual comparison

[Drag the divider to compare the renders](compare.html) in a local browser. Keep the HTML and PNG files together.

The two interactive views use the same camera angle and 1500 × 900 window. Open either image at full size to inspect the lettering, winding reflections, control card and shadow under the heatsink.

| Before · 63a908b | After · updated viewer |
| --- | --- |
| [![Original converter](before.png)](before.png) | [![Updated converter](after.png)](after.png) |

The new lighting separates ferrite from molded resin and gives the copper and aluminum different highlights. The printed capacitor references face the viewer. In the [C5 and C6 check](hidden.png), the rings and lead positions remain while both dark patches disappear. Contact shading also fades in the [exploded view](exploded.png). The [Blender Cycles reference](cycles-assembly.png) uses offline ray tracing. All performance figures below describe the web viewer.

## Measured results

The baseline was commit `63a908bf84ad70a64cf41036d0227984bb7e6f12`. Both builds ran on the same computer in headless Chrome with Intel Graphics through ANGLE Direct3D 11. Times are medians. A lower time means less waiting.

| Operation or resource | Before | After | Change |
| --- | ---: | ---: | ---: |
| Identify parts at 240 pointer positions | 279.45 ms | 1.65 ms | **169.4× faster** |
| Draw a changed camera view and wait for GPU completion | 17.65 ms | 7.90 ms | **2.23× faster** |
| Continuous auto-rotation | 59.7 frames/s | 69.3 frames/s | **16.2% higher** |
| Redraws in 3 seconds at rest | 181 | 0 | All idle redraws eliminated in the test |
| Navigation to first draw submission | 984.55 ms | 893.75 ms | 9.2% less time |
| Navigation to ready signal and GPU readback | 1,074.45 ms | 977.15 ms | 9.1% less time |
| Draw calls in the sampled frame | 815 | 212 | 74.0% fewer |
| Triangles in the sampled frame | 189,698 | 132,766 | 30.0% fewer |
| Three.js geometry objects | 792 | 184 | 76.8% fewer |
| Encoded local resource bodies | 269,769 B | 492,993 B | **82.7% larger** |
| Estimated assembly texture storage | 18.60 MiB | 19.81 MiB | **6.5% larger** |

### Which work became 100× faster?

The original viewer projected a ray from the camera through each pointer position. It searched the visible component hierarchies, collected intersections and used the nearest hit. The [new picker](../../src/picking.js) first rejects components whose bounding boxes the ray misses. A **bounding volume hierarchy (BVH)** groups nearby triangles into nested boxes. The search skips whole groups and stops checking surfaces beyond the closest hit. Repeated parts share an index. Moving a part updates its bounds without rebuilding its triangle index.

Dividing the batch medians by 240 gives about **1.16 ms per lookup before and 0.0069 ms after**. These are averages derived from batches. The timer did not measure individual microsecond events. A click also triggers input handling, state changes and drawing. Those steps are outside the lookup measurement. Scaled previews still use direct intersection tests while their geometry changes.

**Check with identical geometry.** I ran both production lookup paths against the same updated assembly in six fresh browser sessions. The direct path used the viewer's fallback on a wrapper that left the actual camera, scene, materials and geometry untouched. After one warm-up per path, I alternated the order across 30 pairs of 240-point batches.

| Same scene and camera | Direct intersection | BVH lookup | Ratio of medians |
| --- | ---: | ---: | ---: |
| 240 positions | 197.90 ms | 0.90 ms | **219.9×** |

Every timed pair agreed on all 240 positions, giving **7,200 matching comparisons**. The same positions repeat, so there are 240 unique test points. The 30 pairwise speedups ranged from 139× to 288×. This is a separate experiment isolating the lookup method. Its ratio cannot be multiplied by the original-to-updated result.

**Variation across builds.** The main 169.4× figure divides the pooled median before by the pooled median after, using 30 timed batches per build. Taking each session's median first gives 147.5×. Three alternating pairs of browser sessions yielded the following results.

| Session order | Original median | Updated median | Speedup |
| --- | ---: | ---: | ---: |
| Original, updated | 168.7 ms | 2.0 ms | 84.4× |
| Updated, original | 301.9 ms | 2.2 ms | 137.2× |
| Original, updated | 296.4 ms | 2.0 ms | 148.2× |

One paired run fell below 100×. The measured median is useful for this workload and hardware. It is not a minimum guarantee.

### Why the rotation gain is smaller

The [renderer](../../src/scene.js) stops drawing once motion settles, reuses shadow maps on camera-only changes and [combines compatible meshes](../../src/surfaces.js) within each independently movable part. When the camera rotates, the browser still has to project geometry, shade pixels and update labels. The synchronized frame test forces the CPU to wait for each frame. Normal rotation can overlap work, so its throughput needs a separate measurement.

| Auto-rotation run | Original frames/s | Updated frames/s |
| --- | ---: | ---: |
| 1 | 59.66 | 85.35 |
| 2 | 62.95 | 69.31 |
| 3 | 46.66 | 53.28 |

The ranges overlap. These counts measure frames submitted by Three.js during actual camera movement in headless Chrome. Display refresh, input latency and physical phone performance were outside the test. The viewer stopped drawing in all six updated Intel idle runs. A zero frame count supports an absolute saving, with no finite speedup ratio or measured battery-life claim.

### Software rendering and costs

Chrome's SwiftShader software renderer ran three sessions per build, with 15 timed lookup batches and 30 timed frames per build. The same JavaScript lookup function runs on the CPU in both environments.

| Software rendering | Before | After | Change |
| --- | ---: | ---: | ---: |
| 240 pointer positions | 296.60 ms | 1.30 ms | **228.2× faster** |
| Synchronized frame | 846.55 ms | 347.60 ms | 2.44× faster |
| Idle redraws in about 3 seconds | 6 | 0 | 6 fewer |
| First draw submission | 776.8 ms | 1,320.1 ms | **69.9% slower** |
| Ready signal and GPU readback | 2,989.0 ms | 2,762.5 ms | 7.6% less time |

Software rendering remains slow. The extra model data also matters over a slow connection. The optimized IC file accounts for 181,440 of the 223,224 extra resource bytes. Resource Timing counted encoded same-origin bodies, excluding the HTML document and off-site resources. Texture storage assumes four bytes per pixel with a one-third allowance for mipmaps where generated. It excludes shadow maps, framebuffers and driver allocations. Actual GPU memory and energy consumption were not measured.

## Test conditions and verification

- Windows, Chrome 159.0.8154.110, Playwright 1.62.1, Node 24.18.0, Vite 7.3.7, Three.js 0.180.0 and three-mesh-bvh 0.9.2. Local production builds, 1280 × 800 window, 1030 × 680 canvas, device pixel ratio 1. Off-site requests were blocked. Network latency and external services were outside the benchmark.
- The [benchmark](../../scripts/benchmark.mjs) instrumented temporary builds. Each Intel build ran in six fresh sessions, three initial and three alternating pairs. Each session sampled 3 seconds of idle time after settling, warmed up one lookup batch and timed five. The 24 × 10 grid included 121 hits on 25 different parts and 119 misses. All 18 Intel and software sessions returned the same recorded first-batch IDs. The JSON stores the shared ID sequence once.
- The camera moved in increments of 0.035 radians. Each session discarded two warm-up frames, then timed ten frames with a one-pixel WebGL readback after each. Startup includes waiting for the ready flag and synchronizing with the GPU. It approximates readiness, with browser polling overhead.
- The [rotation test](../../scripts/orbit.mjs) enabled motion and clicked Rotate. It checked that the camera moved, allowed 500 ms for warm-up and divided the frame count by actual elapsed time over about three seconds. Run order was original, updated, updated, original, original, updated. Laptop power state and background load were uncontrolled. The timing samples within a session share process state.
- [Viewer verification](../../scripts/verify-viewer.mjs) compared 440 other rays with direct triangle intersections, with zero disagreements, and confirmed each of the 31 isolated parts could be picked. Checks covered C5/C6 mask pixels, explosion, removal, isolation, reset, orbit, zoom, power flow, all three lab pages and a 390 × 844 phone viewport. The final production preview also loaded the IC file and opened the three prediction panels. These are UI and geometry checks. They do not establish electrical accuracy.

## Reproduce locally

Use separate working copies for the original commit and the updated viewer. Install each copy's locked dependencies with `npm ci`. Copy only `scripts/benchmark.mjs` from the update to the original copy. Use the same Chrome installation, an absolute Playwright package path and one fresh scratch directory outside both copies. PowerShell examples follow. Replace the two example paths.

```powershell
$out = 'D:/scratch/converter-bench'
$pw = 'D:/tools/node_modules/playwright'
# From the original copy
$env:RUN_SUFFIX = 'gpu1'
node scripts/benchmark.mjs $out before $pw
# From the updated copy
node scripts/benchmark.mjs $out final $pw
node scripts/compare-picking.mjs $out $pw
node scripts/orbit.mjs $out $pw before final final before before final
node scripts/verify-viewer.mjs $out $pw
```

For additional sessions, give `RUN_SUFFIX` a unique value each time and append `--reuse` to the corresponding benchmark command. Alternate the builds for paired runs. Append `--reuse --software` for SwiftShader. Each benchmark invocation writes a JSON file in the scratch directory. Pool the five `pickMs` and ten `times` entries per session by build and renderer, then divide the original median by the updated median. The [same-model test](../../scripts/compare-picking.mjs) reads the instrumented final build and fails on any selection mismatch. The scripts leave instrumentation out of the shipped website.
