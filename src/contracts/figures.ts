import type { Params } from "../domain/model.ts";

// The keys are the entire executable allowlist. A manuscript can never supply
// module paths, HTML, shaders or JavaScript.
type Field = readonly [label: string, initial: number, minimum?: number];
interface Descriptor {
  label: string;
  caption: readonly [string, string];
  fields: Record<string, Field>;
  keyboard: string;
  fallback: "image";
}
export const figures = {
  space: {
    label: "理论智能空间",
    caption: ["Theoretical Intelligence Space", "理论智能空间"],
    fields: {},
    keyboard: "Arrow keys",
    fallback: "image",
  },
  playback: {
    label: "连续播放实验",
    caption: ["Continuous playback", "连续播放"],
    keyboard: "Range input",
    fallback: "image",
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
} as const satisfies Record<string, Descriptor>;

function registered(component: string): component is keyof typeof figures {
  return Object.hasOwn(figures, component);
}

export function parameters(
  component: "playback",
  values: Params,
): Record<keyof typeof figures.playback.fields, number>;
export function parameters(
  component: string,
  values: Params,
): Record<string, number>;
export function parameters(
  component: string,
  values: Params,
): Record<string, number> {
  if (!registered(component)) throw Error("未注册的演示组件 " + component);
  const fields: Record<string, Field> = figures[component].fields;
  for (const key of Object.keys(values))
    if (!Object.hasOwn(fields, key))
      throw Error(component + " 不支持参数 " + key);
  const params: Record<string, number> = {};
  for (const [k, [label, initial, min = 0]] of Object.entries(fields)) {
    const value = values[k] ?? initial;
    if (
      !/^\d+$/.test(String(value)) ||
      Number(value) < min ||
      Number(value) > 1e6
    )
      throw Error(label + " 应为 " + min + " 到 1000000 之间的整数");
    params[k] = Number(value);
  }
  return params;
}
