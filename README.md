# Russell–McPherron Effect

An animated comparison of the solar wind and dayside magnetic geometry at
Earth, Saturn, Uranus and Neptune.
Visit [the GitHub Pages viewer](https://odonoghuespace.github.io/russell-mcpherron/).
For local use, serve this folder over HTTP (e.g. `python -m http.server`).
The viewer requires WebGL. Its pinned Three.js and Lucide dependencies, with
licenses, are served from `vendor/`; no third-party CDN requests are needed.

The daily Earth readout is the range of the magnitude of the GSEQ–GSM frame
rotation, |γ|, evaluated over each UTC day. The timestamp is the start of the
current three-hour UTC bin. Best case keeps the polarity-independent
θ = 90° + |γ| readout. Away and Toward model fixed sectors rather than
observed IMF polarity. Their clock angles are measured from the local
dayside dipole field, which is northward at Earth and southward at Saturn.
The daily ranges use signed projections before taking the extrema.
The optional Parker guides are twelve idealized field lines spaced around the
Sun at the planet's heliographic latitude, with the one passing through the
planet highlighted. They use 400 km/s radial wind and a fixed solar rotation
rate. Their winding does not change with polarity; the full field arrow reverses. The baseline
double-headed arrow shows only the transverse direction.
The geomagnetic axis comes from the
WMM2025 centered dipole; Earth
positions use JPL DE440s. The solar pole is the IAU J2000 direction. The overview
shows signed heliographic latitude. Planet and Sun sizes are schematic.

The Saturn view covers 27-Jun-1997 through 08-Dec-2026, one mean sidereal
Saturn year (10,755.699 days). It uses DE440s and SAT441 for Saturn's heliocentric
position and the NAIF IAU_SATURN pole. The dipole is treated as aligned with
the rotation axis; Cassini constrained its offset to less than 0.007 degrees.
The angle is the analogous geometry in a Saturn-centered frame, not a model
of measured Saturnian solar-wind coupling. There is no modeled spin-phase
variation in the angle. The texture's longitude is fixed rather than showing
an aliased sequence of the many thousands of daily rotations.
Uranus and Neptune each cover one mean sidereal orbit ending 31-Dec-2045.
Their positions use JPL DE440s system barycentres. Their spin axes and radii
come from NAIF pck00011. Uranus rotates retrograde: its rotation arrow shows
angular momentum, while the northern season labels use IAU north. The
[Voyager-based dipole tilts](https://doi.org/10.1029/95JE03437) are 58.6° and
46.9°, respectively. The display shows a centered dipole moment, not the
full off-centre, multipolar magnetic field. Set Spin phase to change the
magnetic longitude relative to the Sun (0° is closest to the Sun). Holding
that phase fixed isolates seasonal changes. The date does not predict
actual spin phase or solar-wind conditions. The exporter is
`python export_ice_giants.py <kernel-root> 2045-12-31`.

Giant planet maps by [Solar System Scope](https://www.solarsystemscope.com/textures/),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), mapped onto oblate
globes. Selected rings are schematic.

In Orbit view, drag to rotate around the selected Earth or Sun, and scroll or
pinch to zoom. By default the selected planet stays centered as it moves. Reset
restores the selected object's starting camera angle and zoom.

The orientation control changes the orbit colours, scale, and peak/trough jumps
without changing the clock angles or field arrows. Clock angle uses 90° to
180° for Best case and 0° to 180° for a fixed polarity. Original R–M shows
the southward IMF fraction, `max(0, -cos(theta))`. Lockwood shows the IMF
orientation factor, `sin(theta/2)^4`; multiplying it by the transverse field
strength gives the effective IMF in Eq. 2. On arrival the viewer selects
Lockwood. Neither readout is a measured reconnection rate. Giant-planet
versions are illustrative analogues referenced to the modeled dayside field.

Earth shows the daily range and colours the orbit by each UTC day's
peak value; the giant planets use the current sampled value. Best case marks
two seasonal peaks and two troughs for Earth and Saturn. For the ice giants,
or when one polarity is selected, the jumps mark the highest and lowest
values. In Original R–M the trough jumps to the first date with zero
opposing fraction if several are tied.
The four northern
season jumps use crossings and extrema of the Sun's planetocentric declination
in the model. The labels are also clickable in the Sun-centered orbit overview.

See [Lockwood et al., Figure 1](https://doi.org/10.1029/2025JA034732),
[JPL's DE440 ephemeris](https://ssd.jpl.nasa.gov/planets/eph_export.html)
and [NOAA's WMM2025 geomagnetic poles](https://www.ncei.noaa.gov/products/wandering-geomagnetic-poles).
Earth imagery: [NASA/Goddard Space Flight Center Scientific Visualization Studio](https://svs.gsfc.nasa.gov/2915/).
Blue Marble data courtesy of Reto Stöckli (NASA/GSFC) and NASA Earth Observatory.
This is an independent visualisation. The scientific citations and image
credits do not imply endorsement.
