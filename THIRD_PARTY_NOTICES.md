# Third-party components

This source release does not vendor model weights, installed packages or compiled third-party runtime binaries. `npm ci`, the runtime copy script and Python installation obtain dependencies separately. Those components retain their upstream copyrights and licenses; the workbench MIT license does not replace them.

| Component | Role | License / upstream |
| --- | --- | --- |
| DECIMER Image Transformer | Image-to-SMILES inference | [MIT, Kohulan Rajan](https://github.com/Kohulan/DECIMER-Image_Transformer/blob/master/LICENSE) |
| Ketcher | Chemical structure editor | [Apache-2.0, EPAM Systems](https://github.com/epam/ketcher/blob/master/LICENSE) |
| Indigo | Browser chemical engine | [Apache-2.0, EPAM Systems](https://github.com/epam/Indigo/blob/master/LICENSE) |
| React | Frontend framework | MIT |
| Vite | Frontend build tool | MIT |
| Lucide | Interface icons | ISC |
| FastAPI / Uvicorn | Local web service | MIT / BSD-3-Clause |
| Pillow | Image validation and conversion | HPND |
| TensorFlow (DECIMER dependency) | Inference runtime | Apache-2.0 |

If redistributing built artifacts, include the applicable dependency licenses and notices with those artifacts. Refer to the upstream distribution terms for separately downloaded model weights. No affiliation or endorsement by these projects is implied.
