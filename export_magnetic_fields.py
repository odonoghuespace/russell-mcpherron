"""Trace internal planetary fields for the viewer. Requires NumPy and SciPy.

Pass the official igrf14coeffs.txt and the libinternalfield data/coeffs folder.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp
from scipy.special import assoc_legendre_p_all, factorial


MODELS = {
    "earth": ("IGRF-14 (2025)", 6371.2, 6378.137, 0.99665, None, 13, -1),
    "jupiter": ("Juno JRM33", 71492, 71492, 66854 / 71492, "jrm33", 13, 1),
    "saturn": ("Cassini 11", 60268, 60268, 0.902, "cassini11", 12, 1),
    "uranus": ("Voyager Q3", 25600, 25559, 24973 / 25559, "gsfcq3", 2, 1),
    "neptune": ("Voyager O8", 24765, 24764, 24341 / 24764, "gsfco8", 3, 1),
}


def coefficients(path, degree, igrf=False):
    g = np.zeros((degree + 1, degree + 1))
    h = np.zeros_like(g)
    for line in path.read_text(encoding="ascii").splitlines():
        parts = line.split()
        if not parts or parts[0] not in ("g", "h"):
            continue
        kind, n, m = parts[:3]
        n, m = int(n), int(m)
        if n <= degree:
            (g if kind == "g" else h)[m, n] = float(parts[-2] if igrf else parts[3])
    return g, h


def evaluator(g, h, reference_ratio):
    degree = g.shape[0] - 1
    m, n = np.indices(g.shape)
    norm = (-1.0)**m * np.sqrt((2 - (m == 0)) * factorial(n-m) / factorial(n+m))
    g, h = g*norm, h*norm

    def field(point):
        x, y, z = point
        r = np.linalg.norm(point)
        azimuth = np.arctan2(y, x)
        c = np.clip(z/r, -1 + 1e-12, 1 - 1e-12)
        s = np.sqrt(1-c*c)
        p, dp = [part[:, :degree+1].T for part in assoc_legendre_p_all(degree, degree, c, diff_n=1)]
        cos_m, sin_m = np.cos(m*azimuth), np.sin(m*azimuth)
        radial = (reference_ratio/r)**(n + 2)
        q = radial * (g*cos_m + h*sin_m)
        br = np.sum((n+1)*q*p)
        bt = np.sum(q*dp*s)
        bp = np.sum(m*radial*(g*sin_m-h*cos_m)*p)/s
        ca, sa = np.cos(azimuth), np.sin(azimuth)
        return np.array([(br*s+bt*c)*ca-bp*sa, (br*s+bt*c)*sa+bp*ca, br*c-bt*s])

    return field


def trace_model(g, h, reference_ratio, flattening, pole_sign):
    field = evaluator(g, h, reference_ratio)
    moment = np.array([g[1, 1], h[1, 1], g[0, 1]])
    moment /= np.linalg.norm(moment)
    pole = pole_sign*moment
    u = np.cross(pole, [0, 0, 1] if abs(pole[2]) < 0.99 else [1, 0, 0])
    u /= np.linalg.norm(u)
    v = np.cross(pole, u)

    def surface(_, point):
        return np.linalg.norm(point / [1, 1, flattening]) - 1.012

    def limit(_, point):
        return 3.65 - np.linalg.norm(point)

    for event in (surface, limit):
        event.terminal = True
        event.direction = -1

    def trace(seed, sign):
        def tangent(_, point):
            b = field(point)
            return sign*b / np.linalg.norm(b)

        return solve_ivp(tangent, (0, 14), seed, events=(surface, limit),
                         max_step=0.075, rtol=2e-6, atol=1e-7).y.T

    paths = []
    for radius in (1.5, 2.15, 2.95):
        for longitude in np.linspace(0, 2*np.pi, 8, endpoint=False):
            seed = radius*(u*np.cos(longitude) + v*np.sin(longitude))
            back, forward = trace(seed, -1), trace(seed, 1)
            # Vertex order follows +B, including the reversed backward trace.
            paths.append(np.vstack((back[:0:-1], forward)).round(5).tolist())
    return {"pole": pole.tolist(), "paths": paths}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("igrf_table", type=Path)
    parser.add_argument("coefficient_root", type=Path)
    parser.add_argument("--planet", choices=MODELS, help="Update only one planet")
    args = parser.parse_args()
    output = Path(__file__).with_name("magnetic-fields.json")
    data = json.loads(output.read_text(encoding="ascii")) if args.planet else {}
    keys = (args.planet,) if args.planet else MODELS
    for key in keys:
        name, a, equator, flat, file, degree, sign = MODELS[key]
        path = args.coefficient_root / key / f"{file}.dat" if file else args.igrf_table
        g, h = coefficients(path, degree, igrf=file is None)
        data[key] = {"name": name, **trace_model(g, h, a/equator, flat, sign)}
    output.write_text(
        json.dumps(data, separators=(",", ":")) + "\n", encoding="ascii")
