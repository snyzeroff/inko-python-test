// Throwaway test: one Python start per worker, so each measure starts from nothing and
// ending the worker frees all its memory (what the app would do when the code mode closes).
const CDN = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs";

const BASIC = `
import hashlib
class Rational:
    def __init__(self, n, d): self.n, self.d = n, d
    def __repr__(self): return f"{self.n}/{self.d}"
with open("note.txt", "w") as f: f.write("inko")
hashlib.sha256(open("note.txt").read().encode()).hexdigest()[:8] + " " + repr(Rational(1, 3))
`;
const LIBS_IMPORT = `
import os
os.environ["MPLBACKEND"] = "AGG"
import numpy, matplotlib
import matplotlib.pyplot as plt
`;
const LIBS_USE = `
import io, numpy as np, matplotlib.pyplot as plt
x = np.linspace(0, 6.28, 200)
fig = plt.figure(); plt.plot(x, np.sin(x)); buf = io.BytesIO(); fig.savefig(buf, format="png"); plt.close(fig)
f"numpy {np.__version__}, figure PNG {len(buf.getvalue())} octets, somme {float(np.sin(x).sum()):.3f}"
`;

const ms = (t) => Math.round(performance.now() - t);
const heapMB = (py) => Math.round(py._module.HEAPU8.length / 1048576);

self.onmessage = async ({ data }) => {
  const out = { steps: [] };
  const step = (name, value) => out.steps.push([name, value]);
  try {
    let t = performance.now();
    const options = { indexURL: CDN };
    if (data.make) options._makeSnapshot = true;
    if (data.snapshot) options._loadSnapshot = data.snapshot;
    const py = await loadPyodide(options);
    step("Démarrage de Python", `${ms(t)} ms`);

    if (data.libs === "load") {
      t = performance.now();
      await py.loadPackage(data.packages ?? ["numpy", "matplotlib"]);
      step("Téléchargement + installation numpy et matplotlib", `${ms(t)} ms`);
      t = performance.now();
      py.runPython(data.importCode ?? LIBS_IMPORT);
      step("import numpy, matplotlib", `${ms(t)} ms`);
    }
    if (data.run === "basic") {
      t = performance.now();
      step("Code de séminaire (fichier, classe, hashlib)", `${py.runPython(BASIC)} · ${ms(t)} ms`);
    }
    if (data.run === "libs") {
      t = performance.now();
      step("Tracer une courbe (numpy + matplotlib)", `${py.runPython(LIBS_USE)} · ${ms(t)} ms`);
    }
    step("Mémoire de Python", `${heapMB(py)} Mo`);
    if (data.make) {
      t = performance.now();
      const bytes = py.makeMemorySnapshot();
      step("Création du snapshot", `${ms(t)} ms · ${(bytes.length / 1048576).toFixed(1)} Mo`);
      out.snapshot = bytes;
    }
  } catch (error) {
    out.error = String(error?.message ?? error).slice(0, 400);
  }
  self.postMessage(out, out.snapshot ? [out.snapshot.buffer] : []);
};
