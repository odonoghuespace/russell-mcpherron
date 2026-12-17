/* Astronomy vectors are in heliocentric ECLIPJ2000, with north along +Z. */
(async () => {
  'use strict';
  const $ = id => document.getElementById(id);
  const earthData = window.RM_EPHEMERIS, saturnData = window.RM_SATURN;
  const jupiterData = window.RM_JUPITER, iceData = window.RM_ICE_GIANTS;
  function showError(message, error) {
    $('status').textContent = message;
    if (error) console.error(error);
  }
  if (!earthData?.utc_slots || !earthData?.mag?.length || !saturnData?.spin ||
      !jupiterData?.dipole_tilt || !iceData?.uranus?.dipole_tilt || !iceData?.neptune?.dipole_tilt) {
    showError('The orbital data did not load. Try refreshing this page.');
    return;
  }
  let THREE, OrbitControls;
  try {
    [THREE, { OrbitControls }] = await Promise.all([
      import('./vendor/three.module.js'),
      import('./vendor/OrbitControls.js'),
    ]);
  } catch (error) {
    showError('The local 3D libraries did not load. Try refreshing this page.', error);
    return;
  }
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch (error) {
    showError('WebGL is unavailable. Try a browser with hardware acceleration enabled.', error);
    return;
  }
  const v = xyz => new THREE.Vector3(...xyz);
  const z = v([0, 0, 1]);
  const solar = v(earthData.solar).normalize();
  const planets = {
    earth: { name: 'Earth', data: earthData, texture: window.RM_EARTH, color: 0x3d8fcc },
    jupiter: { name: 'Jupiter', data: jupiterData, texture: 'jupiter.jpg', color: 0xbe936e },
    saturn: { name: 'Saturn', data: saturnData, texture: 'saturn.jpg', color: 0xbca581 },
    uranus: { name: 'Uranus', data: iceData.uranus, texture: 'uranus.jpg', color: 0x94c9cb },
    neptune: { name: 'Neptune', data: iceData.neptune, texture: 'neptune.jpg', color: 0x5c86c3 },
  };
  let ep = earthData, selected = 'earth', isEarth = true;
  let polarity = 0, scoreMode = 'lockwood';
  let rotationMode = 'mean', spinPhase = 0;
  let rotating = false, spinHead = 0, lastSpinAnnotations = 0;
  const rotationLabels = { mean: 'Rotation mean', max: 'Rotation max', half: 'Best half-rotation', fixed: 'Fixed phase' };
  const rotationSuffixes = { mean: 'mean', max: 'max', half: 'best half-spin', fixed: 'fixed phase' };
  let spin, north, dipoleTilt, spinFrames, spinProjections, spinStats;
  const sampledSpins = new Map();
  let orbit, last;
  const globeBase = new THREE.Quaternion();
  const stage = $('stage');
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 600);
  const orbitCamera = camera.clone();
  camera.up.copy(z);
  orbitCamera.up.copy(z);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.domElement.setAttribute('aria-label', 'Sun–Earth geometry in three dimensions');
  stage.prepend(renderer.domElement);
  const orbitInk = document.createElement('canvas');
  orbitInk.className = 'orbit-ink';
  orbitInk.setAttribute('aria-hidden', 'true');
  stage.prepend(orbitInk);
  const ink = orbitInk.getContext('2d');

  const colors = { spin: 0x5bbcff, mag: 0xff739f, imf: 0x73eeb0, sun: 0xffbe55 };
  const mesh = (geometry, color) => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color }));
  function trace(points, color, cyclic = false) {
    const shape = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color });
    return cyclic ? new THREE.LineLoop(shape, material) : new THREE.Line(shape, material);
  }
  function rim(radius, color) {
    return trace(Array.from({ length: 128 }, (_, i) => {
      const angle = i * Math.PI / 64;
      return v([radius * Math.cos(angle), radius * Math.sin(angle), 0]);
    }), color, true);
  }
  function axis(length, width, color) {
    const group = new THREE.Group();
    const shaft = mesh(new THREE.CylinderGeometry(width, width, length - width*4, 12), color);
    const head = mesh(new THREE.ConeGeometry(width*2.8, width*4, 18), color);
    const half = new THREE.Group();
    shaft.rotation.x = head.rotation.x = Math.PI/2;
    shaft.position.z = (length - width*4)/2;
    head.position.z = length - width*2;
    half.add(shaft, head);
    group.add(half);
    return group;
  }
  function orient(group, direction) {
    group.quaternion.setFromUnitVectors(z, direction);
  }

  // This is a face-on view of the day side; preserve the texture's own shading.
  const globeMaterial = new THREE.MeshBasicMaterial({ color: 0x3d8fcc });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(.52, 72, 48), globeMaterial);
  globe.geometry.rotateX(Math.PI/2);
  const planet = new THREE.Group();
  const spinAxis = axis(1.48, .017, colors.spin);
  const northArrowLength = 1.23;
  const magAxis = axis(northArrowLength, .016, colors.mag);
  const fieldLines = new THREE.Group();
  const fieldArrowHead = new THREE.ConeGeometry(.026, .084, 10);
  const fieldArrowMaterial = new THREE.MeshBasicMaterial({ color: 0xf2bdff });
  const arrowUp = v([0, 1, 0]);
  let fieldModels, fieldRequest;
  const fieldObjects = new Map();
  const referenceMagDirection = new THREE.Vector3();
  const dipoleSweep = new THREE.Group();
  const imfArrow = axis(1.52, .016, colors.imf);
  const daysideArrow = axis(1.40, .015, 0xffcc72);
  spinAxis.add(rim(.76, colors.spin));
  planet.add(globe, spinAxis, magAxis, dipoleSweep, fieldLines, imfArrow, daysideArrow);
  const saturnRings = new THREE.Group();
  for (const [inner, outer, color] of [
    [74658, 91975, 0x786654], [91975, 117580, 0xb6a48a],
    [122170, 133589, 0x9c8d76], [133915, 136775, 0x90816b],
  ]) {
    const scale = .52 / 60268;
    const band = mesh(new THREE.RingGeometry(inner*scale, outer*scale, 128), color);
    band.material.side = THREE.DoubleSide;
    saturnRings.add(band);
  }
  const jupiterRings = new THREE.Group();
  const jupiterRingScale = .52 / jupiterData.equatorial_radius;
  // Galileo's main ring boundaries; the diffuse halo and gossamer rings are omitted.
  jupiterRings.add(new THREE.Mesh(
    new THREE.RingGeometry(123000*jupiterRingScale, 128940*jupiterRingScale, 128),
    new THREE.MeshBasicMaterial({ color: 0xa5927b, side: THREE.DoubleSide,
      transparent: true, opacity: .25, depthWrite: false }),
  ));
  const ringGroups = { saturn: saturnRings, jupiter: jupiterRings };
  for (const [key, radii] of Object.entries({
    uranus: [41837, 42571, 44718, 45661, 47176, 47627, 48300, 51149],
    neptune: [42000, 53200, 57200, 62933],
  })) {
    const group = new THREE.Group();
    radii.forEach((radius, i) => {
      group.add(rim(.52*radius/planets[key].data.equatorial_radius,
        i === radii.length-1 ? 0x50616c : 0x36434d));
    });
    ringGroups[key] = group;
  }
  planet.add(...Object.values(ringGroups));
  scene.add(planet);

  const overview = new THREE.Group();
  const sun = mesh(new THREE.SphereGeometry(2.5, 40, 24), colors.sun);
  const sunAxis = axis(10, .13, colors.sun);
  sunAxis.add(rim(60, 0x916b38), rim(11, colors.sun));
  orient(sunAxis, solar);
  const offset = trace([v([0, 0, 0]), v([0, 0, 0])], colors.sun);
  offset.frustumCulled = false;
  overview.add(sun, sunAxis, offset);
  const spiral = trace([v([0, 0, 0]), v([0, 0, 0])], 0x94a9ba);
  spiral.material.transparent = true;
  spiral.material.opacity = .40;
  spiral.material.depthWrite = false;
  const spiralFamily = new THREE.Group();
  const backgroundSpiral = spiral.material.clone();
  backgroundSpiral.opacity = .19;
  const spirals = [spiral];
  for (let i = 1; i < 12; i++) {
    const line = new THREE.Line(spiral.geometry, backgroundSpiral);
    spirals.push(line);
  }
  spiralFamily.add(...spirals);
  scene.add(spiralFamily);
  let spiralFrame = -1;
  scene.add(overview);
  const faintOrbit = trace([], 0x273640);
  // Draw before the opaque globe so the edge-on path never crosses its face.
  faintOrbit.material.depthWrite = false;
  faintOrbit.renderOrder = -1;
  scene.add(faintOrbit);
  const overviewDir = v([0, -142, 225]).normalize();
  // Give the modeled 90–126° range more contrast, retaining the 180° reference.
  const palette = ['#1d426d', '#339bff', '#e4eced', '#ffbf38', '#ff9825']
    .map(color => new THREE.Color(color));
  function makePalette(stops) {
    return Array.from({length: 361}, (_, i) => {
      const value = i/360;
      const j = stops.findIndex((stop, k) => k > 0 && value <= stop) - 1;
      const t = THREE.MathUtils.inverseLerp(stops[j], stops[j+1], value);
      return '#' + palette[j].clone().lerp(palette[j+1], t).getHexString();
    });
  }
  const angleColors = makePalette([0, 90/180, 108/180, 127/180, 1]);
  const scoreColors = makePalette([0, .25, .45, .65, 1]);
  let strokeColors = angleColors;
  let orbitSegments = [], orientationSeries = [], orientationLabel = '';
  const events = [
    ['springEquinox', 'N. spring equinox', 'Spring equinox'],
    ['summerSolstice', 'N. summer solstice', 'Summer solstice'],
    ['autumnEquinox', 'N. autumn equinox', 'Autumn equinox'],
    ['winterSolstice', 'N. winter solstice', 'Winter solstice'],
    ['peak1', 'Clock-angle peak 1', 'Peak 1'],
    ['trough1', 'Clock-angle trough 1', 'Trough 1'],
    ['peak2', 'Clock-angle peak 2', 'Peak 2'],
    ['trough2', 'Clock-angle trough 2', 'Trough 2'],
  ].map(([id, label, short]) => {
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.textContent = short;
    badge.className = 'season-marker';
    $('seasonMarkers').append(badge);
    const svg = name => document.createElementNS('http://www.w3.org/2000/svg', name);
    const leader = svg('line'), dot = svg('circle');
    dot.setAttribute('r', '3.2');
    $('seasonLeaders').append(leader, dot);
    const event = { id, label, badge, leader, dot, index: 0 };
    badge.addEventListener('click', () => seek(event.index));
    $(id).addEventListener('click', () => seek(event.index));
    return event;
  });
  const [spring, summer, autumn, winter, peak1, trough1, peak2, trough2] = events;
  const clockEvents = [peak1, trough1, peak2, trough2];

  let frame = earthData.peaks[0], playing = false, isOrbit = false, dirty = true;
  let playHead = frame, previousTime = performance.now();
  let centerOnEarth = true, followedFrame = frame;
  let renderWidth = 0, renderHeight = 0;
  const navigation = new OrbitControls(orbitCamera, renderer.domElement);
  navigation.enablePan = false;
  navigation.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
  navigation.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
  navigation.touches.ONE = THREE.TOUCH.ROTATE;
  navigation.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
  navigation.minZoom = .6;
  navigation.maxZoom = 28;
  navigation.enabled = false;
  renderer.domElement.style.touchAction = 'auto';
  navigation.addEventListener('change', () => { dirty = true; });
  function resetOrbit(earthCentered) {
    centerOnEarth = earthCentered;
    followedFrame = frame;
    navigation.target.copy(earthCentered ? orbit[frame] : v([0, 0, 0]));
    orbitCamera.position.copy(navigation.target).addScaledVector(overviewDir, 266);
    orbitCamera.zoom = earthCentered ? (isEarth ? 8 : 6) : 1;
    orbitCamera.updateProjectionMatrix();
    navigation.update();
    $('focusEarth').setAttribute('aria-pressed', String(earthCentered));
    $('focusSun').setAttribute('aria-pressed', String(!earthCentered));
    dirty = true;
  }
  const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  function formatted(day) {
    return day.slice(8) + '-' + months[Number(day.slice(5, 7))-1] + '-' + day.slice(0, 4);
  }
  const phaseCount = 360;
  function dipoleDirection(index, c, s, target) {
    const { axial, noon, dusk } = spinFrames[index];
    return target.copy(axial).addScaledVector(noon, c).addScaledVector(dusk, s);
  }
  function sampleRotation() {
    const cached = sampledSpins.get(selected);
    if (cached) return cached;
    const tilt = dipoleTilt;
    const axial = spin.clone().multiplyScalar(Math.cos(tilt));
    const frames = orbit.map((position, i) => {
      const sunward = position.clone().normalize().negate();
      const y = v(ep.gseq_y[i]).normalize();
      const noon = sunward.clone().addScaledVector(spin, -sunward.dot(spin));
      if (noon.lengthSq() < 1e-12) noon.copy(y).cross(spin);
      noon.normalize();
      const dusk = spin.clone().cross(noon);
      return { sunward, y, axial, noon: noon.multiplyScalar(Math.sin(tilt)), dusk: dusk.multiplyScalar(Math.sin(tilt)) };
    });
    const moment = new THREE.Vector3();
    const phases = Array.from({length: tilt === 0 ? 1 : phaseCount}, (_, j) => {
      const phase = 2*Math.PI*j/phaseCount;
      return [Math.cos(phase), Math.sin(phase)];
    });
    const projections = frames.map(({ sunward, y, noon, dusk }) =>
      Float32Array.from(phases, ([c, s]) => {
        moment.copy(axial).addScaledVector(noon, c).addScaledVector(dusk, s);
        moment.addScaledVector(sunward, -moment.dot(sunward));
        return moment.lengthSq() < 1e-14 ? NaN :
          THREE.MathUtils.clamp(moment.normalize().dot(y), -1, 1);
      }));
    const result = { frames, projections };
    sampledSpins.set(selected, result);
    return result;
  }
  function daysideSign() {
    // Earth uses geomagnetic north (dayside field direction). The giants
    // use the dipole moment, opposite to the transverse dayside field.
    return isEarth ? 1 : -1;
  }
  function clockCosine(projection) {
    return polarity === 0 ? -Math.abs(projection) : polarity*daysideSign()*projection;
  }
  function fixedClockCosine(index) {
    return clockCosine(spinProjections[index][dipoleTilt === 0 ? 0 : spinPhase]);
  }
  function spinMetric(index) {
    return rotationMode === 'fixed' ? metricFromCosine(fixedClockCosine(index))
      : spinStats[index][rotationMode];
  }
  function summarizeRotation(projections, values) {
    let sum = 0, count = 0, low = 1, high = -1, minAbs = 1, maxAbs = 0;
    for (let i = 0; i < projections.length; i++) {
      const projection = projections[i];
      if (!Number.isFinite(projection)) {
        values[i] = NaN;
        continue;
      }
      const abs = Math.abs(projection);
      minAbs = Math.min(minAbs, abs);
      maxAbs = Math.max(maxAbs, abs);
      const cosine = clockCosine(projection);
      low = Math.min(low, cosine);
      high = Math.max(high, cosine);
      values[i] = metricFromCosine(cosine);
      sum += values[i];
      count++;
    }
    const mean = sum/count;
    const range = [metricFromCosine(high), metricFromCosine(low)];
    const max = range[1];
    const windowSize = projections.length / 2;
    let windowSum = 0, windowCount = 0, bestHalf = mean;
    function addPhase(index, sign) {
      const value = values[index];
      if (!Number.isFinite(value)) return;
      windowSum += sign*value;
      windowCount += sign;
    }
    if (projections.length > 1) {
      for (let i = 0; i < windowSize; i++) addPhase(i, 1);
      // Slide through the full circle, including windows across the phase origin.
      for (let start = 0; start < projections.length; start++) {
        if (windowCount) bestHalf = Math.max(bestHalf, windowSum/windowCount);
        addPhase(start, -1);
        addPhase((start+windowSize)%projections.length, 1);
      }
    }
    const degrees = THREE.MathUtils.radToDeg;
    return {
      mean, max, half: Math.min(bestHalf, max), range,
      clock: [degrees(Math.acos(high)), degrees(Math.acos(low))],
      tilt: [degrees(Math.asin(minAbs)), degrees(Math.asin(maxAbs))],
    };
  }
  function metricFromCosine(cosine) {
    if (scoreMode === 'original') return Math.max(0, -cosine);
    if (scoreMode === 'lockwood') return ((1-cosine)/2)**2;
    return THREE.MathUtils.radToDeg(Math.acos(cosine));
  }
  function formatMetric(value) {
    return scoreMode === 'angle' ? value.toFixed(1) + '°' : value.toFixed(3);
  }
  function updateScale() {
    const angle = scoreMode === 'angle';
    const low = angle && polarity === 0 ? 180 : 0;
    strokeColors = angle ? angleColors : scoreColors;
    const stops = Array.from({length: 41}, (_, i) =>
      strokeColors[Math.round(low + i*(360-low)/40)]);
    $('scaleColors').style.background = 'linear-gradient(to right, ' + stops.join(',') + ')';
    const ticks = angle ? (polarity === 0 ? [90, 120, 150, 180] : [0, 60, 120, 180])
      : [0, .25, .5, .75, 1];
    $('scaleTicks').replaceChildren(...ticks.map(tick => {
      const node = document.createElement('span');
      node.textContent = angle ? tick + '°' : String(tick);
      return node;
    }));
  }
  function updateSpiral(pos, outward, yDirection) {
    spiralFamily.visible = $('spiralToggle').checked;
    const au = v(ep.orbit[frame]).length();
    const scale = pos.length()/au;
    // Parker spiral with constant radial wind at 400 km/s. The azimuthal
    // winding includes the cosine of heliographic latitude.
    const cosLatitude = solar.clone().cross(outward).length();
    const phasePerAU = 2.865e-6 * 149597870.7 / 400;
    const winding = phasePerAU * cosLatitude;
    if (spiralFamily.visible && spiralFrame !== frame) {
      const points = [];
      const latitudeSin = outward.dot(solar);
      const planeRadial = outward.clone().addScaledVector(solar,-latitudeSin);
      const steps = selected === 'neptune' ? 1200 : selected === 'uranus' ? 600 : 200;
      const beyond = steps/5;
      for (let i = 0; i <= steps+beyond; i++) {
        const radius = i <= steps ? THREE.MathUtils.lerp(.04,au,i/steps) :
          THREE.MathUtils.lerp(au,au*1.2,(i-steps)/beyond);
        const phase = (radius-au)*phasePerAU;
        const direction = planeRadial.clone().multiplyScalar(Math.cos(phase)).addScaledVector(
          yDirection,cosLatitude*Math.sin(phase)).addScaledVector(solar,latitudeSin);
        points.push(direction.multiplyScalar(radius*scale));
      }
      const previousGeometry = spiral.geometry;
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      for (const line of spirals) line.geometry = geometry;
      previousGeometry.dispose();
      spiralFrame = frame;
    }
    return winding*au;
  }
  function updateImfArrow(outward, yDirection, winding) {
    const dayside = referenceMagDirection.clone().addScaledVector(outward, -referenceMagDirection.dot(outward))
      .multiplyScalar(daysideSign());
    const defined = dayside.lengthSq() >= 1e-14;
    if (defined) dayside.normalize();
    daysideArrow.visible = defined && $('daysideToggle').checked;
    $('daysideLabel').hidden = !$('daysideToggle').checked;
    $('daysideLabel').textContent = defined ? 'Dayside field' : 'Dayside direction undefined';
    if (daysideArrow.visible) orient(daysideArrow, dayside);
    if (polarity) {
      imfArrow.visible = true;
      orient(imfArrow, outward.clone().addScaledVector(yDirection, winding)
        .normalize().multiplyScalar(polarity));
      return;
    }
    const projection = dayside.dot(yDirection);
    const sign = defined && Math.abs(projection) > 1e-8 ? -Math.sign(projection) : 0;
    imfArrow.visible = sign !== 0;
    if (sign) orient(imfArrow, yDirection.clone().multiplyScalar(sign));
    $('favouredSign').textContent = sign > 0 ? '+' : sign < 0 ? '−' : '';
    $('favouredNote').textContent = sign ?
      ' favoured · ' + THREE.MathUtils.radToDeg(Math.acos(-Math.min(1, Math.abs(projection)))).toFixed(1) + '°'
      : defined ? ' (tie)' : ' (undefined)';
  }
  function setOrbitAnnotations(refreshSpinStats = true) {
    const declination = orbit.map(pos => -pos.clone().normalize().dot(north));
    if (refreshSpinStats) {
      const values = new Float64Array(phaseCount);
      spinStats = spinProjections.map(projections => summarizeRotation(projections, values));
    }
    const scores = orientationSeries = spinStats.map((_, index) => spinMetric(index));
    function extremum(values, direction) {
      return values.reduce((best, value, i) =>
        Number.isFinite(value) && (!Number.isFinite(values[best]) ||
          direction * value > direction * values[best]) ? i : best, 0);
    }
    // The northern equinoxes are the northbound/southbound zero crossings.
    for (let i = 1; i <= last; i++) {
      const before = declination[i-1], after = declination[i];
      const nearest = Math.abs(before) < Math.abs(after) ? i-1 : i;
      if (before < 0 && after >= 0) spring.index = nearest;
      if (before > 0 && after <= 0) autumn.index = nearest;
    }
    summer.index = extremum(declination, 1);
    winter.index = extremum(declination, -1);
    const twoSeasonalPeaks = polarity === 0 && ep.peaks?.length >= 2;
    for (const event of [peak2, trough2]) {
      event.disabled = !twoSeasonalPeaks;
      $(event.id).hidden = event.disabled;
      if (event.disabled) event.badge.hidden = true;
    }
    if (twoSeasonalPeaks) {
      const [a, b] = [...ep.peaks].sort((l, r) => l-r);
      // Search each of the two arcs, including the one across the year boundary.
      function arcExtremum(start, end, sign) {
        const count = scores.length;
        const size = (end-start+count)%count;
        let best = start;
        for (let offset = 1; offset <= size; offset++) {
          const i = (start+offset)%count;
          if (sign * scores[i] > sign * scores[best]) best = i;
        }
        return best;
      }
      const [l, r] = [arcExtremum(a,b,-1), arcExtremum(b,a,-1)].sort((i,j) => i-j);
      [trough1.index, trough2.index] = [l,r];
      [peak1.index, peak2.index] = [arcExtremum(l,r,1), arcExtremum(r,l,1)].sort((i,j) => i-j);
    } else {
      peak1.index = extremum(scores, 1);
      trough1.index = extremum(scores, -1);
    }
    for (const event of events) {
      if (event.disabled) continue;
      const date = formatted(ep.days[event.index]);
      const isClock = clockEvents.includes(event);
      let title = !twoSeasonalPeaks && isClock ? event.label.slice(0, -2) : event.label;
      if (isClock) {
        if (scoreMode === 'original') title = title.replace('Clock-angle', 'Fraction');
        if (scoreMode === 'lockwood') title = title.replace('Clock-angle', 'Factor');
        $(event.id).textContent = title;
        event.badge.textContent = title.split(' ').slice(1).join(' ').replace(/^./, s => s.toUpperCase());
      }
      const metric = isClock
        ? ' · ' + rotationLabel().toLowerCase() + ' ' + formatMetric(scores[event.index])
        : '';
      const tied = event === trough1 && polarity !== 0 && scoreMode === 'original' &&
        scores[event.index] === 0 ? ' (first date with zero opposing fraction)' : '';
      event.badge.title = $(event.id).title = title + ' · ' + date + metric + tied;
      event.point = orbit[event.index];
    }
    orbitSegments = [];
    const scale = scoreMode === 'angle' ? 180 : 1;
    for (let start = 0; start < last; start += 3) {
      const end = Math.min(last, start+3);
      orbitSegments.push({ end, color: Math.round(180*(scores[start]+scores[end])/scale) });
    }
    const metricLabel = scoreMode === 'angle' ? 'clock angle' :
      scoreMode === 'original' ? (isEarth ? 'southward IMF fraction' : 'opposing IMF fraction')
        : 'IMF orientation factor';
    const capitalizedLabel = metricLabel[0].toUpperCase() + metricLabel.slice(1);
    orientationLabel = capitalizedLabel + (!isEarth && scoreMode !== 'angle' ? ' (analogue)' : '');
    $('scaleTitle').textContent = rotationLabel() + ': ' + metricLabel +
      (!isEarth && scoreMode !== 'angle' ? ' (analogue)' : '') +
      ' · ' + (polarity === 0 ? 'Best case' : polarity > 0 ? 'Away' : 'Toward');
    $('scoreRow').hidden = scoreMode === 'angle';
    $('couplingRange').hidden = scoreMode === 'angle';
    $('scoreLabel').textContent = capitalizedLabel + (isEarth ? '' : ' (analogue)');
    $('scoreRow').title = (scoreMode === 'original'
      ? 'Opposing component divided by the transverse field strength. '
      : 'sin⁴(θ/2), the unitless angular weighting in Lockwood et al., Eq. 2. ') +
      (isEarth ? '' : 'Illustrative analogue. ') +
      (dipoleTilt === 0 ? 'The aligned dipole does not change with spin phase.' :
        rotationMode === 'fixed' ? 'At the selected phase relative to the Sun.' :
          'Summary of 360 equally spaced spin phases with the orbit position and IMF held fixed.');
  }
  function rotationLabel() {
    return rotationLabels[rotationMode] + (rotationMode === 'fixed' && dipoleTilt > 0
      ? ' ' + spinPhase + '° (' + formatLocalTime(phaseLocalTime(spinPhase)) + ' LT)' : '');
  }
  // Spin phase 0° puts the reference magnetic pole toward the Sun (12 LT);
  // the phase grows in the rotation direction, so a phase of 90° is 18 LT.
  function phaseLocalTime(phase) {
    return ((12 + phase/15) % 24 + 24) % 24;
  }
  function phaseFromLocalTime(hours) {
    return ((Math.round((hours-12)*15) % phaseCount) + phaseCount) % phaseCount;
  }
  function formatLocalTime(hours) {
    const minutes = Math.round(hours*60) % 1440;
    return String(Math.floor(minutes/60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
  }
  const plotCanvas = $('orientationCanvas');
  const phaseCanvas = $('phaseCanvas');
  let plotBounds, phaseBounds, contourCache = null;
  function contourLevels() {
    // Filled bands with a darker contour at every second band edge.
    if (scoreMode === 'angle') return { step: 5, line: 10, scale: 180, low: polarity === 0 ? 90 : 0 };
    return { step: .05, line: .1, scale: 1, low: 0 };
  }
  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function contourImage(width, height) {
    const key = [selected, polarity, scoreMode, width, height].join('|');
    if (contourCache?.key === key) return contourCache.canvas;
    const { step, line, scale } = contourLevels();
    const bands = Math.round(scale/step);
    const bandColors = Array.from({length: bands}, (_, k) =>
      hexToRgb(strokeColors[Math.round(360*(k+.5)*step/scale)] ?? '#68717c'));
    const tilted = dipoleTilt > 0;
    const band = new Int16Array(width*height), edge = new Int16Array(width*height);
    for (let px = 0; px < width; px++) {
      const projections = spinProjections[Math.round(px*last/Math.max(1, width-1))];
      for (let py = 0; py < height; py++) {
        const hours = 24*(1 - (py+.5)/height);
        const projection = projections[tilted ? phaseFromLocalTime(hours) : 0];
        const value = Number.isFinite(projection) ? metricFromCosine(clockCosine(projection)) : NaN;
        const at = py*width + px;
        band[at] = Number.isFinite(value) ? Math.min(bands-1, Math.floor(value/step + 1e-9)) : -1;
        edge[at] = Number.isFinite(value) ? Math.min(Math.round(scale/line)-1, Math.floor(value/line + 1e-9)) : -1;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    const pixels = context.createImageData(width, height);
    for (let at = 0; at < band.length; at++) {
      const px = at % width;
      const rgb = band[at] < 0 ? [104, 113, 124] : bandColors[band[at]];
      const contour = (px+1 < width && edge[at+1] !== edge[at]) ||
        (at+width < band.length && edge[at+width] !== edge[at]);
      const shade = contour ? .45 : 1;
      pixels.data.set([rgb[0]*shade, rgb[1]*shade, rgb[2]*shade, 255], at*4);
    }
    context.putImageData(pixels, 0, 0);
    contourCache = { key, canvas };
    return canvas;
  }
  function paintContour(canvas, width, height, scale) {
    const { left, right, top, bottom } = window.phaseContourLayout(width, height);
    const image = contourImage(Math.max(1, Math.round((right-left)*scale)),
      Math.max(1, Math.round((bottom-top)*scale)));
    const { step, scale: full, low } = contourLevels();
    const angle = scoreMode === 'angle';
    const tilted = dipoleTilt > 0;
    const fixed = rotationMode === 'fixed';
    const colors = [];
    for (let value = low; value < full - 1e-9; value += step) {
      colors.push(strokeColors[Math.round(360*(value+step/2)/full)] ?? '#68717c');
    }
    return window.drawPhaseContour(canvas, {
      image, width, height, current: frame, frames: last+1,
      localTime: tilted ? phaseLocalTime(spinPhase) : NaN,
      active: tilted && fixed,
      title: (isEarth ? 'Geomagnetic N' : 'Magnetic pole') + ' local time × date',
      note: !tilted ? 'Aligned dipole: no local-time dependence'
        : fixed ? 'Scroll or drag to change local time; the timeline shows this LT'
          : 'Scroll or drag to pick a local time (switches to Fixed phase)',
      legend: { colors, low: angle ? low + '°' : String(low), high: angle ? '180°' : '1' },
    }, scale);
  }
  function paintTimeline(canvas, width, height, scale) {
    const angle = scoreMode === 'angle';
    const ticks = angle ? (polarity === 0 ? [90, 120, 150, 180] : [0, 60, 120, 180]) : [0, .25, .5, .75, 1];
    const values = orientationSeries;
    const date = $('date').textContent;
    return window.drawOrientationTimeline(canvas, {
      values, current: frame, width, height, ticks,
      title: planets[selected].name + ' · ' + orientationLabel,
      mode: rotationLabel() + ' · ' + (polarity === 0 ? 'Best case' : polarity > 0 ? 'Away' : 'Toward'),
      readout: date + '  ·  ' + (Number.isFinite(values[frame]) ? formatMetric(values[frame]) : 'Undefined'),
      day: index => isEarth ? formatted(ep.days[index]).slice(0,6) : ep.days[index].slice(0,4),
      format: value => angle ? value + '°' : String(value),
      color: value => strokeColors[Math.round(360*value/(angle ? 180 : 1))] ?? '#68717c',
    }, scale);
  }
  function updateTimelinePlot() {
    if ($('orientationPlot').hidden) return;
    const scale = Math.min(devicePixelRatio, 2);
    phaseBounds = paintContour(phaseCanvas, phaseCanvas.clientWidth, phaseCanvas.clientHeight, scale);
    plotBounds = paintTimeline(plotCanvas, plotCanvas.clientWidth, plotCanvas.clientHeight, scale);
  }
  // Scrolling the map moves the local-time line, which selects Fixed phase so
  // the timeline below and the planet in the scene follow it.
  function setLocalTimePhase(phase) {
    if (dipoleTilt === 0) return;
    if (rotating) stopRotation();
    if (rotationMode !== 'fixed') setRotationMode('fixed');
    showSpinPhase(((Math.round(phase) % phaseCount) + phaseCount) % phaseCount);
    setOrbitAnnotations(false);
  }
  let wheelRemainder = 0;
  phaseCanvas.addEventListener('wheel', event => {
    if (dipoleTilt === 0) return;
    event.preventDefault();
    wheelRemainder += event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 300 : 1);
    const notches = Math.trunc(wheelRemainder/100);
    if (!notches) return;
    wheelRemainder -= notches*100;
    // Up raises the line (later local time): 3° = 12 min per notch, Shift 1 h.
    setLocalTimePhase(spinPhase - notches*(event.shiftKey ? 15 : 3));
  }, { passive: false });
  function pickFromContour(event) {
    if (!phaseBounds) return;
    const { left, right, top, bottom } = phaseBounds;
    const fx = THREE.MathUtils.clamp((event.offsetX-left)/(right-left), 0, 1);
    const fy = THREE.MathUtils.clamp((bottom-event.offsetY)/(bottom-top), 0, 1);
    seek(Math.round(fx*last));
    setLocalTimePhase(phaseFromLocalTime(24*fy));
  }
  let contourDrag = false;
  phaseCanvas.addEventListener('pointerdown', event => {
    contourDrag = true;
    phaseCanvas.setPointerCapture(event.pointerId);
    pickFromContour(event);
  });
  phaseCanvas.addEventListener('pointermove', event => { if (contourDrag) pickFromContour(event); });
  for (const type of ['pointerup', 'pointercancel']) {
    phaseCanvas.addEventListener(type, () => { contourDrag = false; });
  }
  phaseCanvas.addEventListener('keydown', event => {
    const step = event.shiftKey ? 15 : 3;
    if (event.key === 'ArrowUp') setLocalTimePhase(spinPhase + step);
    else if (event.key === 'ArrowDown') setLocalTimePhase(spinPhase - step);
    else if (event.key === 'ArrowRight') seek(frame + 1);
    else if (event.key === 'ArrowLeft') seek(frame - 1);
    else return;
    event.preventDefault();
  });
  $('plotToggle').addEventListener('change', () => {
    $('orientationPlot').hidden = !$('plotToggle').checked;
    dirty = true;
  });
  plotCanvas.addEventListener('click', event => {
    if (!plotBounds) return;
    const fraction = (event.offsetX-plotBounds.left)/(plotBounds.right-plotBounds.left);
    seek(Math.round(fraction*last));
  });
  $('savePlot').addEventListener('click', () => {
    const map = document.createElement('canvas'), line = document.createElement('canvas');
    paintContour(map, 640, 230, 2);
    paintTimeline(line, 640, 270, 2);
    const output = document.createElement('canvas');
    output.width = map.width;
    output.height = map.height + line.height;
    const context = output.getContext('2d');
    context.drawImage(map, 0, 0);
    context.drawImage(line, 0, map.height);
    const a = document.createElement('a');
    a.download = selected + '-orientation-' + ep.days[frame] + '.png';
    a.href = output.toDataURL('image/png');
    a.click();
  });
  // The bottom plot's series as CSV: one row per frame, in the current settings.
  $('saveCsv').addEventListener('click', () => {
    const angle = scoreMode === 'angle';
    const column = angle ? 'clock_angle_deg' : scoreMode === 'original' ? 'opposing_fraction' : 'orientation_factor';
    const lines = [
      '# ' + planets[selected].name + ' - ' + orientationLabel,
      '# ' + rotationLabel() + ' - ' + (polarity === 0 ? 'Best case' : polarity > 0 ? 'Away' : 'Toward'),
      'frame,' + (isEarth ? 'utc_bin_start' : 'date') + ',' + column,
    ];
    orientationSeries.forEach((value, index) => {
      const day = ep.days[index];
      const time = isEarth ? day + 'T' + String(ep.utc_slots[index]*3).padStart(2, '0') + ':00Z' : day;
      lines.push(index + ',' + time + ',' + (Number.isFinite(value) ? (angle ? value.toFixed(3) : value.toFixed(6)) : ''));
    });
    const a = document.createElement('a');
    a.download = selected + '-timeline-' + scoreMode + (rotationMode === 'fixed' && dipoleTilt > 0
      ? '-' + formatLocalTime(phaseLocalTime(spinPhase)).replace(':', '') + 'LT' : '-' + rotationMode) + '.csv';
    a.href = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], { type: 'text/csv' }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  function drawOrbitGuide(width, height) {
    ink.clearRect(0, 0, width, height);
    const directions = new Map(), projected = new THREE.Vector3();
    function project(index) {
      projected.copy(orbit[index]).project(orbitCamera);
      return [(projected.x+1)*width/2, (1-projected.y)*height/2];
    }
    let previous = project(0);
    ink.beginPath();
    ink.moveTo(...previous);
    for (const segment of orbitSegments) {
      const end = project(segment.end);
      ink.lineTo(...end);
      if (!directions.has(segment.color)) directions.set(segment.color, new Path2D());
      const path = directions.get(segment.color);
      path.moveTo(...previous);
      path.lineTo(...end);
      previous = end;
    }
    ink.lineCap = 'round';
    ink.lineJoin = 'round';
    ink.strokeStyle = '#10141b';
    ink.lineWidth = 5;
    ink.stroke();
    ink.lineWidth = 3;
    for (const [color, path] of directions) {
      ink.strokeStyle = strokeColors[color] ?? '#68717c';
      ink.stroke(path);
    }
  }
  function placeOrbitBadges(width, height) {
    const reserved = [...stage.querySelectorAll('.readout, .legend, .orbit-tools, #magNorth'),
      $('orientationPlot')]
      .map(node => node.getBoundingClientRect());
    const bounds = stage.getBoundingClientRect();
    function screen(point) {
      const p = point.clone().project(orbitCamera);
      return [(p.x+1)*width/2, (1-p.y)*height/2, p.z];
    }
    const [sunX, sunY] = screen(sun.position);
    const planetPoint = screen(planet.position);
    const planetEdge = screen(planet.position.clone().addScaledVector(
      v([1, 0, 0]).applyQuaternion(orbitCamera.quaternion), planet.scale.x*1.64));
    const planetRadius = Math.abs(planetEdge[0] - planetPoint[0]) + 5;
    reserved.push({
      left: bounds.left + planetPoint[0] - planetRadius, right: bounds.left + planetPoint[0] + planetRadius,
      top: bounds.top + planetPoint[1] - planetRadius, bottom: bounds.top + planetPoint[1] + planetRadius,
    });
    const overlaps = (box, other) => box.left < other.right && box.right > other.left &&
      box.top < other.bottom && box.bottom > other.top;
    // Place the extrema first so nearby seasonal labels cannot crowd them out.
    for (const { badge, point, leader, dot, disabled } of [...clockEvents, ...events.slice(0,4)]) {
      if (disabled) {
        leader.style.display = dot.style.display = 'none';
        continue;
      }
      const [anchorX, anchorY, depth] = screen(point);
      badge.hidden = !(depth > -1 && depth < 1 && anchorX > 0 && anchorX < width &&
        anchorY > 0 && anchorY < height);
      leader.style.display = dot.style.display = 'none';
      if (badge.hidden) continue;
      const halfWidth = badge.offsetWidth/2, halfHeight = badge.offsetHeight/2;
      const angle = Math.atan2(anchorY-sunY, anchorX-sunX);
      let placed = false;
      for (const distance of [50, 75, 105, 140]) {
        for (const turn of [0, .55, -.55, 1.15, -1.15, 1.8, -1.8]) {
          const x = THREE.MathUtils.clamp(anchorX+distance*Math.cos(angle+turn),
            halfWidth+4, width-halfWidth-4);
          const y = THREE.MathUtils.clamp(anchorY+distance*Math.sin(angle+turn),
            halfHeight+4, height-halfHeight-4);
          const box = { left: bounds.left+x-halfWidth, right: bounds.left+x+halfWidth,
            top: bounds.top+y-halfHeight, bottom: bounds.top+y+halfHeight };
          if (reserved.some(other => overlaps(box, other))) continue;
          if (Math.hypot(x-anchorX, y-anchorY) < 24) continue;
          badge.style.left = x + 'px';
          badge.style.top = y + 'px';
          leader.setAttribute('x1', anchorX);
          leader.setAttribute('y1', anchorY);
          leader.setAttribute('x2', x);
          leader.setAttribute('y2', y);
          dot.setAttribute('cx', anchorX);
          dot.setAttribute('cy', anchorY);
          leader.style.display = dot.style.display = '';
          reserved.push(box);
          placed = true;
          break;
        }
        if (placed) break;
      }
      badge.hidden = !placed;
    }
  }
  function updateMagneticScene(active, width, height) {
    if (dipoleTilt === 0) {
      referenceMagDirection.copy(spin);
    } else if (isEarth && rotationMode !== 'fixed') {
      referenceMagDirection.copy(v(ep.mag[frame])).normalize();
    } else {
      const phase = rotationMode === 'fixed' ? 2*Math.PI*spinPhase/phaseCount : 0;
      dipoleDirection(frame, Math.cos(phase), Math.sin(phase), referenceMagDirection);
    }
    // Earth's GSM reference is geomagnetic north, opposite its dipole moment.
    const northDirection = referenceMagDirection.clone().multiplyScalar(isEarth ? -1 : 1);
    orient(magAxis, northDirection);
    magAxis.scale.z = dipoleTilt === 0 ? 1.36 : 1;
    const tip = northDirection.clone().multiplyScalar(planet.scale.x*(northArrowLength*magAxis.scale.z+.13))
      .add(planet.position).project(active);
    const marker = $('magNorth');
    marker.hidden = Math.abs(tip.x) > .96 || Math.abs(tip.y) > .96 || Math.abs(tip.z) >= 1;
    if (!marker.hidden) {
      marker.style.left = (tip.x+1)*width/2 + 'px';
      marker.style.top = (1-tip.y)*height/2 + 'px';
    }
    fieldLines.visible = $('fieldToggle').checked && fieldObjects.has(selected);
    if (!fieldLines.visible) return;
    const { pole, object } = fieldObjects.get(selected);
    // Match the overlay's reference pole (geomagnetic north at Earth).
    // The Voyager Uranus model's +Z is the spin vector, opposite to IAU north.
    fieldLines.quaternion.setFromUnitVectors(z, spin);
    if (dipoleTilt > 0) {
      const initial = pole.clone().setZ(0).normalize().applyQuaternion(fieldLines.quaternion);
      const target = referenceMagDirection.clone().addScaledVector(spin, -referenceMagDirection.dot(spin)).normalize();
      const longitude = Math.atan2(spin.dot(initial.clone().cross(target)), initial.dot(target));
      fieldLines.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(spin, longitude));
    }
    for (const child of fieldLines.children) child.visible = child === object;
  }
  function fieldLineArrow(path, flattening) {
    // Both ends must hit the same oblate surface used by the tracer, not its outer limit.
    function touchesSurface([x, y, z]) {
      return Math.abs(Math.hypot(x, y, z/flattening) - 1.012) < .001;
    }
    if (path.length < 2 || !touchesSurface(path[0]) || !touchesSurface(path.at(-1))) return null;
    const points = path.map(v);
    const lengths = points.slice(1).map((p, i) => p.distanceTo(points[i]));
    let remaining = lengths.reduce((a, b) => a+b, 0)/2;
    for (const [i, length] of lengths.entries()) {
      if (length > 0 && remaining <= length) {
        const position = points[i].clone().lerp(points[i+1], remaining/length).multiplyScalar(.52);
        // Exported paths run from the backward integration to the forward one (+B).
        const tangent = points[i+1].clone().sub(points[i]).normalize();
        return { position, tangent };
      }
      remaining -= length;
    }
    return null;
  }
  function syncFieldOverlay() {
    const label = $('fieldLabel');
    const enabled = $('fieldToggle').checked;
    label.hidden = !enabled;
    if (!enabled) { dirty = true; return; }
    if (!fieldModels) {
      label.textContent = 'Loading internal field';
      fieldRequest ??= fetch('magnetic-fields.json?v=2').then(response => {
        if (!response.ok) throw new Error('Magnetic field data unavailable');
        return response.json();
      }).then(data => {
        fieldModels = data;
        syncFieldOverlay();
      }).catch(error => {
        fieldRequest = null;
        if ($('fieldToggle').checked) label.textContent = 'Field data unavailable';
        console.warn(error);
      });
      return;
    }
    const model = fieldModels[selected];
    if (!model) { label.textContent = 'Field data unavailable'; dirty = true; return; }
    label.textContent = model.name;
    label.title = 'Arrows show the field direction on closed lines. Internal field only; no external currents.';
    if (!fieldObjects.has(selected)) {
      const points = [];
      for (const path of model.paths) {
        for (let i = 1; i < path.length; i++) points.push(...path[i-1], ...path[i]);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      geometry.scale(.52, .52, .52);
      const material = new THREE.LineBasicMaterial({ color: 0xe8a4f5, transparent: true, opacity: .50, depthWrite: false });
      const object = new THREE.Group();
      object.add(new THREE.LineSegments(geometry, material));
      const flattening = ep.flattening ?? (isEarth ? .99665 : .902);
      const markers = model.paths.map(path => fieldLineArrow(path, flattening)).filter(Boolean);
      const arrows = new THREE.InstancedMesh(fieldArrowHead, fieldArrowMaterial, markers.length);
      const marker = new THREE.Object3D();
      markers.forEach(({ position, tangent }, index) => {
        marker.position.copy(position);
        marker.quaternion.setFromUnitVectors(arrowUp, tangent);
        marker.updateMatrix();
        arrows.setMatrixAt(index, marker.matrix);
      });
      object.add(arrows);
      fieldLines.add(object);
      fieldObjects.set(selected, { pole: v(model.pole), object });
    }
    dirty = true;
  }
  function render() {
    const width = stage.clientWidth, height = stage.clientHeight, aspect = width/height;
    if (width !== renderWidth || height !== renderHeight) {
      renderer.setSize(width, height, false);
      const ratio = renderer.getPixelRatio();
      orbitInk.width = Math.round(width*ratio);
      orbitInk.height = Math.round(height*ratio);
      ink.setTransform(ratio, 0, 0, ratio, 0, 0);
      renderWidth = width;
      renderHeight = height;
    }
    const pos = orbit[frame];
    const sunward = pos.clone().normalize().negate();
    planet.position.copy(pos);
    globe.quaternion.copy(globeBase);
    if (isEarth) {
      globe.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(z, ep.greenwich[frame]));
    }
    if (dipoleTilt > 0 && rotationMode === 'fixed') {
      const phase = 2*Math.PI*spinPhase/phaseCount;
      const direction = dipoleDirection(frame, Math.cos(phase), Math.sin(phase), new THREE.Vector3());
      if (isEarth) {
        // Keep Earth's texture and its geomagnetic pole in the same phase.
        const geographicMoment = v(ep.mag[frame]).addScaledVector(spin, -Math.cos(dipoleTilt)).normalize();
        const selectedMoment = direction.clone().addScaledVector(spin, -Math.cos(dipoleTilt)).normalize();
        const change = Math.atan2(spin.dot(geographicMoment.clone().cross(selectedMoment)), geographicMoment.dot(selectedMoment));
        globe.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(spin, change));
      } else {
        globe.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(spin, phase));
      }
    }
    const yDirection = v(ep.gseq_y[frame]).normalize();
    const outward = sunward.clone().negate();
    const winding = updateSpiral(pos, outward, yDirection);
    overview.visible = isOrbit;
    faintOrbit.visible = !isOrbit;
    planet.scale.setScalar(isOrbit ? 3.5 : 1);
    $('latitudeRow').hidden = !isOrbit;
    const tall = aspect < 1.25;
    const compact = width <= 600;
    const viewHeight = isOrbit ? Math.max(137, 168/aspect)
      : Math.max(compact ? 6.1 : tall ? 5.4 : 4.1, ($('fieldToggle').checked ? 4.2 : 3.85)/aspect);
    const active = isOrbit ? orbitCamera : camera;
    active.left = -viewHeight*aspect/2;
    active.right = -active.left;
    active.top = viewHeight/2;
    active.bottom = -active.top;
    if (isOrbit) {
      const ground = pos.clone().addScaledVector(solar, -pos.dot(solar));
      const coords = offset.geometry.attributes.position;
      coords.setXYZ(0, pos.x, pos.y, pos.z);
      coords.setXYZ(1, ground.x, ground.y, ground.z);
      coords.needsUpdate = true;
      if (centerOnEarth && followedFrame !== frame) {
        const delta = pos.clone().sub(orbit[followedFrame]);
        navigation.target.add(delta);
        orbitCamera.position.add(delta);
        followedFrame = frame;
        navigation.update();
      }
      const latitude = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(pos.clone().normalize().dot(solar), -1, 1)));
      $('latitude').textContent = (latitude >= 0 ? '+' : '') + latitude.toFixed(2) + '°';
    } else {
      const padding = compact ? Math.max(0, stage.querySelector('.readout').offsetHeight - 93) : 0;
      const center = pos.clone().addScaledVector(z, tall ? .1 : 0);
      if (padding) {
        const screenUp = z.clone().addScaledVector(sunward, -z.dot(sunward)).normalize();
        center.addScaledVector(screenUp, padding*viewHeight/height);
      }
      camera.position.copy(center).addScaledVector(sunward, 8);
      camera.lookAt(center);
    }
    active.updateProjectionMatrix();
    active.updateMatrixWorld();
    updateMagneticScene(active, width, height);
    updateImfArrow(outward, yDirection, winding);
    const day = ep.days[frame];
    const hour = isEarth ? String(ep.utc_slots[frame] * 3).padStart(2, '0') + ':00' : '';
    const date = formatted(day) + (hour ? ' ' + hour : '') + ' UTC';
    $('date').dateTime = hour ? day + 'T' + hour + 'Z' : day;
    $('date').title = hour ? 'Start of the three-hour UTC bin for the orbital position. Spin phase is evaluated separately.' : '';
    $('date').textContent = date;
    const { tilt, clock, range } = spinStats[frame];
    const fixed = rotationMode === 'fixed';
    const value = spinMetric(frame);
    const summary = Number.isFinite(value) ? formatMetric(value) + ' ' + rotationSuffixes[rotationMode] : 'Undefined';
    const clockRange = formatRange(clock, angle => angle.toFixed(1)) + '°';
    const clockContext = clockRange + ' spin range';
    $('angle').textContent = formatRange(tilt, angle => angle.toFixed(1)) + '°';
    $('clockAngle').textContent = dipoleTilt === 0 ? clockRange :
      scoreMode === 'angle' ? summary + ' (' + clockContext + ')'
      : fixed ? formatMetricValue(THREE.MathUtils.radToDeg(Math.acos(fixedClockCosine(frame))), 1, '°') +
        ' (' + clockContext + ')' : clockRange;
    if (scoreMode !== 'angle') {
      $('couplingScore').textContent = summary;
      $('couplingRange').textContent = formatRange(range, formatMetric) +
        (dipoleTilt === 0 ? ' (aligned dipole)' : ' spin range');
    }
    $('time').value = frame;
    $('time').setAttribute('aria-valuetext', date);
    renderer.render(scene, active);
    if (isOrbit) {
      drawOrbitGuide(width, height);
      placeOrbitBadges(width, height);
    }
    updateTimelinePlot();
  }
  function formatRange(range, format) {
    return [...new Set(range.map(format))].join('–');
  }
  function formatMetricValue(value, decimals, unit) {
    return Number.isFinite(value) ? value.toFixed(decimals) + unit : 'Undefined';
  }
  function togglePlay(value = !playing) {
    if (value && rotating) stopRotation();
    playing = value;
    const text = value ? 'Pause' : 'Play';
    $('play').setAttribute('aria-label', text);
    $('play').title = text;
    $('play').innerHTML = window.lucide ? '<i data-lucide="' + text.toLowerCase() + '"></i>' : text;
    window.lucide?.createIcons();
    previousTime = performance.now();
  }
  function seek(value) {
    togglePlay(false);
    playHead = frame = Math.max(0, Math.min(last, Number(value)));
    dirty = true;
  }
  function switchView(value) {
    isOrbit = value;
    stage.dataset.orbit = String(value);
    navigation.enabled = value;
    renderer.domElement.style.touchAction = value ? 'none' : 'auto';
    $('orbitTools').hidden = !value;
    $('orbitScale').hidden = !value;
    orbitInk.hidden = !value;
    $('seasonMarkers').hidden = !value;
    $('close').setAttribute('aria-pressed', String(!value));
    $('orbit').setAttribute('aria-pressed', String(value));
    dirty = true;
  }
  $('play').addEventListener('click', () => togglePlay());
  for (const key of Object.keys(planets)) $(key).addEventListener('click', () => selectPlanet(key));
  $('time').addEventListener('input', event => seek(event.target.value));
  $('close').addEventListener('click', () => switchView(false));
  $('orbit').addEventListener('click', () => switchView(true));
  function setPolarity(value) {
    polarity = value;
    $('best').setAttribute('aria-pressed', String(value === 0));
    $('away').setAttribute('aria-pressed', String(value === 1));
    $('toward').setAttribute('aria-pressed', String(value === -1));
    $('polarityNote').textContent = value === 0 ? '(best case)' : value > 0 ? '(away)' : '(toward)';
    $('transverseLabel').hidden = value !== 0;
    $('parkerLabel').hidden = value === 0;
    $('gammaNote').hidden = value !== 0;
    updateScale();
    setOrbitAnnotations();
    dirty = true;
  }
  $('best').addEventListener('click', () => setPolarity(0));
  $('away').addEventListener('click', () => setPolarity(1));
  $('toward').addEventListener('click', () => setPolarity(-1));
  const scoreModes = ['angle', 'original', 'lockwood'];
  for (const mode of scoreModes) {
    $('score-' + mode).addEventListener('click', () => {
      if (scoreMode === mode) return;
      scoreMode = mode;
      for (const option of scoreModes) $('score-' + option).setAttribute('aria-pressed', String(option === mode));
      updateScale();
      setOrbitAnnotations();
      dirty = true;
    });
  }
  const rotationModes = Object.keys(rotationLabels);
  function setRotationMode(mode) {
    if (rotationMode === mode) return;
    if (rotating) stopRotation();
    rotationMode = mode;
    for (const option of rotationModes) $('spin-' + option).setAttribute('aria-pressed', String(option === mode));
    updateDipoleDisplay();
    setOrbitAnnotations(false);
    dirty = true;
  }
  for (const mode of rotationModes) {
    $('spin-' + mode).addEventListener('click', () => setRotationMode(mode));
  }
  function showSpinPhase(value) {
    spinPhase = value;
    $('spinPhase').value = spinPhase;
    $('phaseValue').textContent = spinPhase + '° · ' + formatLocalTime(phaseLocalTime(spinPhase)) + ' LT';
    $('spinPhase').setAttribute('aria-valuetext', spinPhase + ' degrees');
    dirty = true;
  }
  $('spinPhase').addEventListener('input', event => {
    const value = Number(event.target.value);
    if (rotating) stopRotation();
    if (dipoleTilt === 0 || rotationMode !== 'fixed') return;
    showSpinPhase(value);
    setOrbitAnnotations(false);
  });
  function stopRotation() {
    rotating = false;
    $('rotate').setAttribute('aria-pressed', 'false');
    $('rotate').setAttribute('aria-label', 'Rotate');
    $('rotateLabel').textContent = 'Rotate';
    $('rotate').title = 'Animate the spin without changing the orbital date';
    setOrbitAnnotations(false);
    dirty = true;
  }
  $('rotate').addEventListener('click', () => {
    if (rotating) { stopRotation(); return; }
    if (dipoleTilt === 0 || rotationMode !== 'fixed') return;
    togglePlay(false);
    rotating = true;
    spinHead = spinPhase;
    lastSpinAnnotations = performance.now();
    $('rotate').setAttribute('aria-pressed', 'true');
    $('rotate').setAttribute('aria-label', 'Pause rotation');
    $('rotateLabel').textContent = 'Pause spin';
    $('rotate').title = 'Pause rotation at the current phase';
  });
  function updateDipoleDisplay() {
    const tilted = dipoleTilt > 0;
    const fixed = rotationMode === 'fixed';
    $('phaseControl').hidden = !fixed;
    $('spinPhase').disabled = !tilted;
    $('rotate').disabled = !tilted;
    $('phaseValue').textContent = tilted ? spinPhase + '° · ' + formatLocalTime(phaseLocalTime(spinPhase)) + ' LT' : 'Aligned';
    dipoleSweep.visible = tilted && !fixed;
    $('magLabel').textContent = 'Magnetic N (field out)';
    $('magLabel').title = isEarth ? 'Field-outgoing dipole pole near geographic south; opposite geomagnetic north (GSM).' :
      !tilted ? 'Field-outgoing dipole pole, aligned with the spin axis.' :
        fixed ? 'Field-outgoing dipole pole at the selected phase.' :
          'Field-outgoing dipole pole at the reference phase; the pink sweep spans all phases.';
  }
  $('spiralToggle').addEventListener('change', () => {
    $('spiralLabel').hidden = !$('spiralToggle').checked;
    dirty = true;
  });
  $('fieldToggle').addEventListener('change', syncFieldOverlay);
  $('daysideToggle').addEventListener('change', () => { dirty = true; });
  $('focusEarth').addEventListener('click', () => resetOrbit(true));
  $('focusSun').addEventListener('click', () => resetOrbit(false));
  $('resetOrbit').addEventListener('click', () => resetOrbit(centerOnEarth));
  window.addEventListener('keydown', event => {
    if (event.code === 'Space' && event.target === document.body) {
      event.preventDefault();
      togglePlay();
    }
  });
  new ResizeObserver(() => { dirty = true; }).observe(stage);
  function update(now) {
    const elapsed = Math.min((now - previousTime)/1000, .15);
    if (playing) {
      playHead = (playHead + elapsed*earthData.fps*.5*Number($('speed').value)) % (last + 1);
      const next = Math.floor(playHead);
      if (frame !== next) { frame = next; dirty = true; }
    }
    if (rotating) {
      spinHead = (spinHead + elapsed*phaseCount/6) % phaseCount;
      const next = Math.floor(spinHead);
      if (next !== spinPhase) {
        showSpinPhase(next);
        // Keep the live dipole smooth without rebuilding orbit annotations every frame.
        if (now - lastSpinAnnotations >= 100) {
          setOrbitAnnotations(false);
          lastSpinAnnotations = now;
        }
      }
    }
    previousTime = now;
    if (dirty) { dirty = false; render(); }
    requestAnimationFrame(update);
  }
  const textures = new Map();
  function useTexture(key, source, fallback) {
    function apply(texture) {
      if (selected !== key) return;
      globeMaterial.map = texture;
      globeMaterial.color.set(texture ? 0xffffff : fallback);
      globeMaterial.needsUpdate = true;
      dirty = true;
    }
    if (textures.has(key)) { apply(textures.get(key)); return; }
    apply(null);
    new THREE.TextureLoader().load(source, texture => {
      texture.colorSpace = THREE.SRGBColorSpace;
      textures.set(key, texture);
      apply(texture);
    });
  }
  function selectPlanet(key) {
    if (rotating) stopRotation();
    selected = key;
    const { name, data, texture, color } = planets[key];
    ep = data;
    isEarth = key === 'earth';
    spiralFrame = -1;
    const spiralCount = key === 'neptune' ? 3 : key === 'uranus' ? 6 : 12;
    spirals.forEach((line, i) => {
      line.visible = i < spiralCount;
      line.quaternion.setFromAxisAngle(solar, 2*Math.PI*i/spiralCount);
    });
    orbit = ep.orbit.map(p => v(p).multiplyScalar(ep.scale ?? 60));
    last = orbit.length - 1;
    faintOrbit.geometry.dispose();
    faintOrbit.geometry = new THREE.BufferGeometry().setFromPoints(orbit);
    spin = v(ep.spin).normalize();
    north = key === 'uranus' ? spin.clone().negate() : spin;
    dipoleTilt = isEarth ? spin.angleTo(v(ep.mag[0])) : THREE.MathUtils.degToRad(ep.dipole_tilt ?? 0);
    ({ frames: spinFrames, projections: spinProjections } = sampleRotation());
    while (dipoleSweep.children.length) {
      const part = dipoleSweep.children[0];
      dipoleSweep.remove(part);
      part.geometry.dispose();
      part.material.dispose();
    }
    if (dipoleTilt > 0) {
      const radius = 1.22*Math.sin(dipoleTilt), height = 1.22*Math.cos(dipoleTilt);
      const edge = rim(radius, colors.mag);
      edge.position.z = height;
      const spokes = Array.from({length: 4}, (_, i) => trace([
        v([0, 0, 0]), v([radius*Math.cos(i*Math.PI/2), radius*Math.sin(i*Math.PI/2), height]),
      ], colors.mag));
      for (const part of [edge, ...spokes]) {
        part.material.transparent = true;
        part.material.opacity = part === edge ? .85 : .45;
        part.material.depthWrite = false;
      }
      dipoleSweep.add(edge, ...spokes);
      orient(dipoleSweep, isEarth ? spin.clone().negate() : spin);
    }
    setOrbitAnnotations();
    orient(spinAxis, spin);
    globeBase.setFromUnitVectors(z, north);
    globe.scale.z = ep.flattening ?? (key === 'saturn' ? .902 : 1);
    for (const [id, rings] of Object.entries(ringGroups)) {
      rings.visible = id === key;
      if (rings.visible) orient(rings, north);
    }
    updateDipoleDisplay();
    syncFieldOverlay();
    $('spinLabel').textContent = key === 'saturn' ? 'Spin and magnetic axis' : name + ' rotation';
    $('spinLabel').title = key === 'uranus' ? 'Angular momentum direction. Uranus rotates retrograde, so its IAU north is opposite this arrow.' : '';
    $('clockFrame').hidden = !isEarth;
    $('clockLabel').parentElement.title = 'Referenced to the projected dayside dipole field. 180° means the fields oppose. Range over one planetary rotation.';
    $('angleLabel').textContent = isEarth ? 'GSEQ–GSM rotation |γ| range'
      : dipoleTilt > 0 ? 'Frame rotation |γ| range' : 'Frame rotation |γ|';
    stage.setAttribute('aria-label', 'Animated ' + name + ' magnetic geometry');
    renderer.domElement.setAttribute('aria-label', 'Sun–' + name + ' geometry in three dimensions');
    $('subject').textContent = name.toUpperCase() + ' / SOLAR WIND';
    for (const id of Object.keys(planets)) $(id).setAttribute('aria-pressed', String(id === key));
    $('focusEarth').textContent = name;
    $('focusEarth').setAttribute('aria-label', 'Center on ' + name);
    $('time').max = last;
    $('time').setAttribute('aria-label', name + ' orbital date');
    for (const [index, tick] of [...$('ticks').children].entries()) {
      const day = ep.days[Math.round(index * last / 4)];
      tick.textContent = isEarth ? months[Number(day.slice(5,7))-1] : day.slice(0, 4);
    }
    seek(isEarth ? ep.peaks[0] : dipoleTilt > 0 ? last : 0);
    resetOrbit(centerOnEarth);
    useTexture(key, texture, color);
  }
  $('status').hidden = true;
  orbitInk.hidden = true;
  $('spiralLabel').hidden = !$('spiralToggle').checked;
  updateScale();
  selectPlanet('earth');
  requestAnimationFrame(update);
})();
