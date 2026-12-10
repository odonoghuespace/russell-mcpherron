"""Export one sidereal orbit per planet from local NAIF kernels.

Run with the directory containing naif0012.tls, pck00011.tpc and de440s.bsp.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import spiceypy as spice

from export_magnetic_fields import MODELS, coefficients


PLANETS = {
    # DE440s tracks system barycentres. Uranus rotates about -IAU_URANUS Z.
    "uranus": (7, 799, 30685.4, -1, 58.6),
    "neptune": (8, 899, 60189.0, 1, 46.9),
}
JUPITER_ORBIT_DAYS = 11.862615 * 365.25  # JPL SSD, Julian years


def sample(end_date, planets=PLANETS):
    end = spice.str2et(end_date + "T00:00:00")
    solar = spice.latrec(1.0, *np.deg2rad([286.13, 63.87]))
    solar = spice.pxform("J2000", "ECLIPJ2000", 0.0) @ solar
    data = {}
    for name, (body, center, period, spin_sign, dipole_tilt) in planets.items():
        times = np.linspace(end - period * 86400, end, 3655)
        orbit = np.asarray(spice.spkpos(str(body), times, "ECLIPJ2000", "NONE", "SUN")[0])
        orbit /= spice.convrt(1.0, "AU", "KM")
        x = -orbit / np.linalg.norm(orbit, axis=1)[:, None]
        y = np.cross(solar, x)
        y /= np.linalg.norm(y, axis=1)[:, None]
        spin = spin_sign * spice.pxform("IAU_" + name.upper(), "ECLIPJ2000", end)[:, 2]
        _, radii = spice.bodvcd(center, "RADII", 3)
        data[name] = dict(
            orbit=orbit.round(8).tolist(),
            gseq_y=y.round(8).tolist(),
            spin=spin.tolist(),
            scale=60 / float(np.linalg.norm(orbit, axis=1).mean()),
            days=[value[:10] for value in spice.et2utc(times, "ISOC", 0)],
            dipole_tilt=dipole_tilt,
            flattening=float(radii[2] / radii[0]),
            equatorial_radius=float(radii[0]),
        )
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kernel_root", type=Path)
    parser.add_argument("end_date")
    parser.add_argument("--jupiter-coefficients", type=Path,
                        help="Export Jupiter only, using JRM33 coefficients")
    args = parser.parse_args()
    planets = PLANETS
    asset, global_name = "ice-giant-ephemeris.js", "RM_ICE_GIANTS"
    if args.jupiter_coefficients:
        g, h = coefficients(args.jupiter_coefficients, MODELS['jupiter'][5])
        tilt = np.rad2deg(np.arctan2(np.hypot(g[1, 1], h[1, 1]), g[0, 1]))
        planets = {"jupiter": (5, 599, JUPITER_ORBIT_DAYS, 1, float(tilt))}
        asset, global_name = "jupiter-ephemeris.js", "RM_JUPITER"
    for filename in ("naif0012.tls", "pck00011.tpc", "de440s.bsp"):
        spice.furnsh(str(next(args.kernel_root.rglob(filename))))
    try:
        geometry = sample(args.end_date, planets)
    finally:
        spice.kclear()
    output = Path(__file__).with_name(asset)
    if args.jupiter_coefficients:
        geometry = geometry["jupiter"]
    output.write_text(
        f"window.{global_name} = " + json.dumps(geometry, separators=(",", ":")) + ";\n",
        encoding="ascii",
    )
