# Russell–McPherron Effect

An animated comparison of the solar wind and dayside magnetic geometry at
Earth, Jupiter, Saturn, Uranus and Neptune.
Visit [the GitHub Pages viewer](https://odonoghuespace.github.io/russell-mcpherron/).
For local use, serve this folder over HTTP (e.g. `python -m http.server`).
The viewer requires WebGL. Its pinned Three.js and Lucide dependencies, with
licenses, are served from `vendor/`; no third-party CDN requests are needed.

The Earth timestamp is the start of the current three-hour UTC bin; the
spin summaries are calculated separately, holding the orbital position
fixed. Best case uses the polarity-independent θ = 90° + |γ| at each phase.
Away and Toward model fixed sectors rather than observed IMF polarity.
Clock angles are measured from the projected dayside dipole field, which
uses geomagnetic north at Earth and the opposite of the dipole moment at
the giant planets.
The optional Parker guides are idealized field lines spaced around the Sun at
the planet's heliographic latitude, with the one through the planet highlighted.
There are 12 guides at Earth, Jupiter and Saturn, 6 at Uranus and 3 at Neptune.
Uranus and Neptune have 721 and 1441 vertices per guide, respectively, to
resolve their longer winding curves. The guides use 400 km/s radial wind and a fixed solar rotation
rate. Their winding does not change with polarity; the full field arrow
reverses between Away and Toward. Best case shows a single transverse
B_Y arrow for whichever sign most opposes the displayed dayside field.
The arrow tracks the displayed phase, even when the plot summarizes an
entire spin. It is not a forecast of the incoming polarity.
The gold Dayside field arrow shows the projected field used in that comparison;
the angle in the green legend is measured to the gold arrow at the displayed
phase. The pink N arrow is the field-outgoing dipole pole, not the dayside field.
The geomagnetic axis comes from the
WMM2025 centered dipole; Earth
positions use JPL DE440s. The solar pole is the IAU J2000 direction. The overview
shows signed heliographic latitude. Planet and Sun sizes are schematic.

Jupiter covers one [mean sidereal orbit](https://ssd.jpl.nasa.gov/planets/phys_par.html)
ending 10-Dec-2026. Positions follow the DE440s system barycentre and the
spin axis and radii come from NAIF pck00011. The JRM33 degree-one coefficients
give a 10.25-degree dipole tilt from the spin axis. The outgoing pole is on
the northern side; the modeled equatorial dayside field points roughly south.
Only the [main ring](https://www.jpl.nasa.gov/images/pia00701-jupiters-main-ringring-halo/)
is drawn, with illustrative opacity. To regenerate the orbit asset, run
`python export_ice_giants.py <kernel-root> 2026-12-10 --jupiter-coefficients <jrm33.dat>`.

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
46.9°, respectively. The pink dipole sweep shows possible directions of a
centered dipole moment, not the full off-centre, multipolar magnetic field.
For every planet, the orbit colours, readout and jumps use the selected spin
summary. At each orbital position the selected metric is calculated for 360
equally spaced spin phases. Choose the mean across the full rotation, the maximum at any phase,
or the highest mean of any continuous half-rotation (including windows
that cross the phase origin). Fixed phase instead uses the slider to compare
the same Sun-relative spin phase throughout the orbit. At 0° the reference
magnetic axis leans toward the Sun as far as possible. At Earth this reference
is geomagnetic north, opposite the pink N arrow. The spin range always covers the full
rotation, including in Fixed phase. Rotate in Fixed phase animates the
planet's spin at the current orbital position; the date does not advance.
Saturn's aligned dipole has no spin
variation, so all four summaries coincide. The orbital geometry and transverse
IMF stay fixed for the calculation. Away and Toward hold polarity fixed;
Best case chooses the better polarity at each phase. This isolates the
seasonal geometry, not actual solar-wind conditions or heating. The exporter is
`python export_ice_giants.py <kernel-root> 2045-12-31`.

Giant planet maps by [Solar System Scope](https://www.solarsystemscope.com/textures/),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), mapped onto oblate
globes. Selected rings are schematic.

In Orbit view, drag to rotate around the selected Earth or Sun, and scroll or
pinch to zoom. By default the selected planet stays centered as it moves. Reset
restores the selected object's starting camera angle and zoom.

Magnetic N marks the field-outgoing end of the modeled dipole, not a surface
dip pole. At Earth it points near geographic south, while the GSM clock
angle still uses Arctic geomagnetic north. In aggregate spin modes it shows a
reference phase (Earth uses the displayed time); in Fixed phase it follows
the slider. **Magnetic field** traces intrinsic spherical-harmonic models:
[IGRF-14 (2025)](https://www.ncei.noaa.gov/products/international-geomagnetic-reference-field)
for Earth, [JRM33](https://doi.org/10.1029/2021JE007055) for Jupiter (through
degree 13), [Cassini 11](https://doi.org/10.1126/science.aat5434) for Saturn,
[Q3](https://doi.org/10.1029/JA092iA13p15329) for Uranus (resolved terms through
degree 2) and [O8](https://doi.org/10.1029/91JA01165) for Neptune (through
degree 3). The tilted giant-planet models are shown in their native longitude systems,
rotated to the displayed dipole azimuth rather than matched to a dated
planetographic longitude. Streamlines stop near the surface or at 3.65 equatorial
radii and do not include external currents, the magnetopause, or the magnetotail.
A small arrow halfway along each closed streamline points along the model's
field, not along the solar wind. Lines cut off at the outer limit have no arrow.
The field overlay does not change the simplified geometry used for the coupling
metric. To regenerate, run `python export_magnetic_fields.py <igrf14coeffs.txt>
<libinternalfield/data/coeffs>` with the [official IAGA table](https://www.ngdc.noaa.gov/IAGA/vmod/coeffs/igrf14coeffs.txt)
and [published giant-planet coefficients](https://github.com/mattkjames7/libinternalfield/tree/main/data/coeffs).

**Timeline plot** displays the metric used for orbit colours over the full
displayed date range. The dot follows the current date; click the trace to
jump in time. Above it, a local time × date map shows the same metric for
every spin phase. Its y axis is the local time of the reference magnetic pole
(geomagnetic north at Earth): spin phase 0° is 12 LT, and 90° is 18 LT. Filled
bands are 0.05 (5° for clock angle) wide, with darker lines every 0.1 (10°).
Scroll, drag or use the arrow keys on the map to move its local-time line.
This selects Fixed phase, so the timeline below and the planet in the scene
follow the chosen local time. Saturn's aligned dipole gives no local-time
dependence. The download control exports both panels to a 1280 × 1000 PNG.
The spreadsheet button on the timeline saves its curve as CSV, one row per
frame (Earth rows give the start of the 3-hour UTC bin), using the current
metric, rotation mode and polarity.

The orientation control changes the orbit colours, scale, and peak/trough jumps
without changing the clock angles or field arrows. Clock angle uses 90° to
180° for Best case and 0° to 180° for a fixed polarity. Original R–M shows
the southward IMF fraction, `max(0, -cos(theta))`. Lockwood shows the IMF
orientation factor, `sin(theta/2)^4`; multiplying it by the transverse field
strength gives the effective IMF in Eq. 2. On arrival the viewer selects
Lockwood. Neither readout is a measured reconnection rate. Giant-planet
versions are illustrative analogues referenced to the modeled dayside field.

Best case marks two seasonal peaks and two troughs for Earth and Saturn. For Jupiter and the ice giants,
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
