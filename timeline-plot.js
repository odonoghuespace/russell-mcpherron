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
