// All coordinates are expressed in the same 700 × 460 space as the illustration.
export function controlPoints(opt, id, shift = 0, raise = 0) {
  const { sin, cos } = Math;
  const endX = opt.endX + 39 * sin(id * 2.13) + shift;
  return [
    [221 + shift, 287 + 17 * cos(id * 2.31)],
    [opt.bendX + 35 * sin(id * 2.13), opt.bendY + 52 * sin(id * 1.7) + raise],
    [endX + opt.exitX + 35 * cos(id * 1.5), opt.exitY + 23 * sin(id * 1.23)],
    [endX, opt.endY + 12 * cos(id * 2.6) + 0.19 * (endX - opt.endX) + raise],
  ];
}
