# Explore the Application of Artificial Intelligence in Power Electronics

<!-- clone-stats:start -->
<p align="center">
  <a href="https://github.com/XinzeLee/AI4PE-explorer/graphs/traffic">
    <img src="https://img.shields.io/badge/Total_Clones-291-7c3aed?style=flat-square" alt="Total tracked repository clones: 291" />
  </a>
  <a href="https://github.com/XinzeLee/AI4PE-explorer/graphs/traffic">
    <img src="https://img.shields.io/badge/Unique_Clones-31-b45309?style=flat-square" alt="Unique repository cloners in the past 14 days: 31" />
  </a>
</p>

<p align="center"><sub>GitHub traffic (monitoring started on November 24, 2026) · cumulative tracked clones · Till 2026-12-22 UTC</sub></p>
<!-- clone-stats:end -->

Explore the basics of artificial intelligence for power electronics through an interactive 3D converter and hands-on neural-network examples. The site connects physical hardware to three areas where AI can support engineering: **design, control, and maintenance**.

## Explore the 3D model

<a href="https://xinzelee.github.io/AI4PE-explorer/"><img src="docs/images/play-3d-model.svg" width="320" alt="Play the interactive 3D model"></a>

[![Blender Cycles render of the dual-active-bridge converter with copper windings, DC-link capacitors and power switches](docs/rendering/cycles-assembly.png)](https://xinzelee.github.io/AI4PE-explorer/)

The image above is a Blender Cycles render. [Open the interactive viewer](https://xinzelee.github.io/AI4PE-explorer/) to rotate the converter, inspect its 31 components or separate the assembly. Select the transformer to see how it connects the two bridges, or isolate a gate driver to inspect its components.

[Interactive viewer screenshot](docs/rendering/viewer.png) · [Exploded assembly](docs/rendering/exploded.png) · [Magnetics close-up](docs/rendering/cycles-magnetics.png)

See the [Blender renders, model files and performance tests](docs/rendering/README.md) for close-ups, design assumptions and instructions for reproducing the results.

## Three ways to learn

| Case study | What you can explore |
| --- | --- |
| **Design** | See a conceptual AI-assisted design workflow, then change power-module geometry and explore a neural-network estimate of loop inductance in 2D and 3D. |
| **Control** | Follow an illustrated control workflow with triple-phase-shift waveforms, then use a companion DAB neural-network example to predict current stress and zero-voltage-switching counts. |
| **Maintenance** | Explore how operating signals can inform condition monitoring, then inspect recorded IGBT waveforms with a neural-network estimate of remaining life and a 90% prediction interval. |

The converter hardware and workflow diagrams are educational illustrations. The interactive neural-network playgrounds are separate research examples using fixed, locally evaluated models; their predictions are not measurements or validation of the pictured converter.

## Run locally

Install Node.js 22.12 or later, open a terminal in the project directory, and run:

```sh
npm ci
npm run dev -- --port 4173
```

Open the address printed in the terminal, usually [http://127.0.0.1:4173/](http://127.0.0.1:4173/). Drag to orbit the model, scroll to zoom, and click a component to learn about it. The application and its neural-network inference run in the browser; no separate inference server is required.

## Sources and further reading

- [Fundamentals of AI for Power Electronics](https://github.com/XinzeLee/Fundamentals_of_AI_for_PE)
- [ECCE2025 DAB tutorial and data](https://github.com/XinzeLee/ECCE2025/tree/1732da388f18b80e3fb6ad2ed0480c53f42c9250)
- [IGBT remaining-life case study](https://github.com/XinzeLee/Fundamentals_of_AI_for_PE/tree/0587acf5854b0127f696c13e0367663d24f6ae73/9_Case_Studies_PE/IGBT_Maintenance)
- [PowerSynth source and benchmark attribution](public/models/design-nn/source/THIRD_PARTY.md)

Created by **Xinze Li**. The project includes third-party materials with their own license notices, including the [PowerSynth GPL license](public/models/design-nn/source/LICENSE-GPL-3.0.txt) and the [IGBT case-study notice](public/models/rul-nn/source/NOTICE).
