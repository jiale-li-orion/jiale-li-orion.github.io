export function engraving(j) {
  let paths = "";
  for (let i = 0; i < 33; i++) {
    const v = (i / 32) * 2 - 1;
    let points = [];
    for (let k = 0; k <= 80; k++) {
      const u = k / 80,
        a = u * Math.PI * 2;
      let x, y;
      if (j === 0) {
        x = 80 + 53 * Math.cos(a) + 12 * v * Math.sin(a);
        y = 57 + 27 * Math.sin(a * 2) + v * 21 * Math.cos(a);
      }
      if (j === 1) {
        x = 80 + (u - 0.5) * 137;
        y = 57 + 11 * v + Math.sin(a * 1.06 - 0.6 + v) * Math.sin(a * 0.5) * 37;
      }
      if (j === 2) {
        x =
          80 +
          Math.cos(a) * Math.cos(v * 1.07) * 60 -
          Math.sin(a) * Math.sin(v * 1.07) * 17;
        y =
          57 +
          Math.sin(a) * Math.cos(v * 1.07) * 17 +
          Math.cos(a) * Math.sin(v * 1.07) * 60;
      }
      points.push(x.toFixed(1) + "," + y.toFixed(1));
    }
    paths += '<polyline points="' + points.join(" ") + '"/>';
  }
  return (
    '<svg class="engraving" viewBox="0 0 160 114" fill="none" stroke="currentColor" stroke-width=".58">' +
    paths +
    "</svg>"
  );
}
