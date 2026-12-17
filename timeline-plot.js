/* Shared renderer for the inset and its high-resolution PNG export. */
window.drawOrientationTimeline = (canvas, data, scale = 1) => {
  const { values, day, current, title, mode, readout, ticks, format, color, width, height } = data;
  canvas.width = Math.round(width*scale);
  canvas.height = Math.round(height*scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  const left = 39, right = width-14, top = 55, bottom = height-32;
  const first = ticks[0], last = ticks.at(-1);
  const x = index => left + (right-left)*index/(values.length-1);
  const y = value => bottom - (bottom-top)*(value-first)/(last-first);
  ctx.fillStyle = '#111923';
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f0f3f9';
  ctx.font = '600 13px system-ui';
  ctx.fillText(title, 12, 15, width-52);
  ctx.fillStyle = '#b1bfce';
  ctx.font = '11px system-ui';
  ctx.fillText(mode, 12, 33, width-24);
  ctx.textAlign = 'right';
  for (const t of ticks) {
    const yy = y(t);
    ctx.strokeStyle = '#334153';
    ctx.beginPath();
    ctx.moveTo(left, yy);
    ctx.lineTo(right, yy);
    ctx.stroke();
    ctx.fillText(format(t), left-5, yy);
  }
  ctx.lineWidth = 1.7;
  const paths = new Map();
  for (let i = 1; i < values.length; i++) {
    if (!Number.isFinite(values[i-1]) || !Number.isFinite(values[i])) continue;
    const stroke = color((values[i-1]+values[i])/2);
    if (!paths.has(stroke)) paths.set(stroke, new Path2D());
    const path = paths.get(stroke);
    path.moveTo(x(i-1), y(values[i-1]));
    path.lineTo(x(i), y(values[i]));
  }
  for (const [stroke, path] of paths) {
    ctx.strokeStyle = stroke;
    ctx.stroke(path);
  }
  const selected = values[current];
  if (Number.isFinite(selected)) {
    const xx = x(current), yy = y(selected);
    ctx.strokeStyle = '#aebed0';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(xx, top);
    ctx.lineTo(xx, bottom);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(xx, yy, 4, 0, 2*Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#111923';
    ctx.stroke();
  }
  ctx.fillStyle = '#b1bfce';
  ctx.textAlign = 'left';
  ctx.fillText(day(0), left, bottom+11);
  ctx.textAlign = 'center';
  ctx.fillText(day(Math.round((values.length-1)/2)), (left+right)/2, bottom+11);
  ctx.textAlign = 'right';
  ctx.fillText(day(values.length-1), right, bottom+11);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8edf5';
  ctx.fillText(readout, 12, height-8, width-24);
  return {left, right};
};

/* Local time x date map drawn above the timeline; its x axis matches the timeline's. */
window.phaseContourLayout = (width, height) => ({ left: 39, right: width-14, top: 38, bottom: height-10 });
window.drawPhaseContour = (canvas, data, scale = 1) => {
  const { image, width, height, current, frames, localTime, active, title, note, legend } = data;
  canvas.width = Math.round(width*scale);
  canvas.height = Math.round(height*scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  const { left, right, top, bottom } = window.phaseContourLayout(width, height);
  const y = hours => bottom - (bottom-top)*hours/24;
  ctx.fillStyle = '#111923';
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f0f3f9';
  ctx.font = '600 13px system-ui';
  ctx.fillText(title, 12, 15, width-52-(legend ? 125 : 0));
  if (legend) {
    // Colour key for the filled levels, left of the save button: low [bar] high.
    ctx.font = '10px system-ui';
    const highRight = width-48, barRight = highRight - ctx.measureText(legend.high).width - 5;
    const barLeft = barRight-72, keyY = 15;
    legend.colors.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(barLeft + 72*i/legend.colors.length, keyY-4, 72/legend.colors.length+.5, 8);
    });
    ctx.fillStyle = '#b1bfce';
    ctx.textAlign = 'right';
    ctx.fillText(legend.high, highRight, keyY);
    ctx.fillText(legend.low, barLeft-5, keyY);
    ctx.textAlign = 'left';
  }
  ctx.imageSmoothingEnabled = false;
  if (image) ctx.drawImage(image, left, top, right-left, bottom-top);
  ctx.strokeStyle = '#465467';
  ctx.lineWidth = 1;
  ctx.strokeRect(left+.5, top+.5, right-left-1, bottom-top-1);
  ctx.font = '11px system-ui';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#b1bfce';
  for (const hours of [0, 6, 12, 18, 24]) {
    ctx.fillText(String(hours).padStart(2, '0'), left-5, y(hours));
  }
  ctx.save();
  ctx.translate(11, (top+bottom)/2);
  ctx.rotate(-Math.PI/2);
  ctx.textAlign = 'center';
  ctx.font = '10px system-ui';
  ctx.fillText('LT (h)', 0, 0);
  ctx.restore();
  const xx = left + (right-left)*current/Math.max(1, frames-1);
  ctx.strokeStyle = 'rgba(240,243,249,.75)';
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(xx, top);
  ctx.lineTo(xx, bottom);
  ctx.stroke();
  if (Number.isFinite(localTime)) {
    const yy = y(localTime);
    ctx.setLineDash(active ? [] : [5, 4]);
    ctx.lineWidth = active ? 1.6 : 1;
    ctx.strokeStyle = active ? '#ffffff' : 'rgba(255,255,255,.55)';
    ctx.beginPath();
    ctx.moveTo(left, yy);
    ctx.lineTo(right, yy);
    ctx.stroke();
    ctx.setLineDash([]);
    if (active) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(xx, yy, 4, 0, 2*Math.PI);
      ctx.fill();
      ctx.strokeStyle = '#111923';
      ctx.stroke();
    }
    const hhmm = String(Math.floor(localTime)).padStart(2, '0') + ':' +
      String(Math.round((localTime % 1)*60) % 60).padStart(2, '0');
    ctx.font = '600 11px system-ui';
    const label = hhmm + ' LT';
    const labelWidth = ctx.measureText(label).width + 8;
    const labelX = right - labelWidth - 3;
    const labelY = Math.min(bottom-9, Math.max(top+9, yy - 10));
    ctx.fillStyle = 'rgba(17,25,35,.82)';
    ctx.fillRect(labelX, labelY-8, labelWidth, 16);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.fillText(label, labelX+4, labelY);
  }
  ctx.setLineDash([]);
  if (note) {
    ctx.font = '10px system-ui';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#b1bfce';
    ctx.fillText(note, left, top-9, right-left);
  }
  return { left, right, top, bottom };
};
