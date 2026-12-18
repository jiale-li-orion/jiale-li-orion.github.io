// Only registered, local components can be placed in a manuscript.
export const figures = {
  space: {
    label: "理论智能空间",
    caption: ["Theoretical Intelligence Space", "理论智能空间"],
    fields: {},
  },
  playback: {
    label: "连续播放实验",
    legend: "实验参数（毫秒）",
    caption: ["Continuous playback", "连续播放"],
    fields: {
      period: ["每包时长（毫秒）", 80, 1],
      a1: ["A · 第一包到达", 40],
      a2: ["A · 第二包到达", 120],
      a3: ["A · 第三包到达", 200],
      b1: ["B · 第一包到达", 10],
      b2: ["B · 第二包到达", 60],
      b3: ["B · 第三包初值", 230],
    },
  },
};
export const isFigure = (b) => Object.hasOwn(figures, b.type);
export function parameters(block) {
  const config = figures[block.type],
    values = block.params ?? {};
  if (
    !isFigure(block) ||
    typeof values !== "object" ||
    Array.isArray(values) ||
    Object.keys(values).some((key) => !Object.hasOwn(config.fields, key))
  )
    throw Error("插图参数无效");
  const params = {};
  for (const [k, [label, initial, min = 0]] of Object.entries(config.fields)) {
    const value =
      values[k] === undefined || values[k] === "" ? initial : values[k];
    if (
      !["string", "number"].includes(typeof value) ||
      !/^\d+$/.test(String(value)) ||
      Number(value) < min ||
      Number(value) > 1e6
    )
      throw Error(label + " 应为 " + min + " 到 1000000 之间的整数");
    params[k] = Number(value);
  }
  return params;
}
export function checkFigures(blocks) {
  const ids = new Set();
  for (const b of blocks) {
    if (!isFigure(b)) continue;
    if (
      typeof b.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,80}$/.test(b.id) ||
      ids.has(b.id)
    )
      throw Error("插图标识无效或重复");
    ids.add(b.id);
    if (
      b.text !== "" ||
      Object.keys(b).some(
        (k) =>
          !["type", "id", "title", "caption", "params", "text"].includes(k),
      )
    )
      throw Error("插图只能使用已定义的字段");
    parameters(b);
  }
}
