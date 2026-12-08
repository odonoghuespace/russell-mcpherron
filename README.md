# Russell–McPherron Effect

An animated comparison of the GSEQ transverse field direction and GSM north.
Visit [the GitHub Pages viewer](https://odonoghuespace.github.io/russell-mcpherron/).
For local use, serve this folder over HTTP (e.g. `python -m http.server`).
The viewer requires WebGL. Its pinned Three.js and Lucide dependencies, with
licenses, are served from `vendor/`; no third-party CDN requests are needed.

The daily readout is the range of the magnitude of the GSEQ–GSM frame rotation,
|γ|, evaluated over each UTC day. Neither IMF polarity nor magnetic field strength
is prescribed. The geomagnetic axis comes from the WMM2025 centered dipole; Earth
positions use JPL DE440s. The solar pole is the IAU J2000 direction. The overview
shows signed heliographic latitude. Sun and Earth sizes are schematic.

In Orbit view, drag to rotate around the selected Earth or Sun, and scroll or
pinch to zoom. The default is Earth, which stays centered as it moves. Reset
restores the selected object's starting camera angle and zoom.

See [Lockwood et al., Figure 1](https://doi.org/10.1029/2025JA034732),
[JPL's DE440 ephemeris](https://ssd.jpl.nasa.gov/planets/eph_export.html)
and [NOAA's WMM2025 geomagnetic poles](https://www.ncei.noaa.gov/products/wandering-geomagnetic-poles).
Earth imagery: [NASA/Goddard Space Flight Center Scientific Visualization Studio](https://svs.gsfc.nasa.gov/2915/).
Blue Marble data courtesy of Reto Stöckli (NASA/GSFC) and NASA Earth Observatory.
