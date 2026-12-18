import { experiment, difference } from "./model.mjs";
export default function mount(root, state, t) {
  const { initial, a, b, width } = experiment(JSON.parse(root.dataset.config));
  const find = (selector) => root.querySelector(selector);
  const input = find("input");
  input.value = state.value ?? initial;
  function update() {
    const v = Number(input.value),
      lag = b(v);
    state.value = v;
    find(".ms").textContent = v + " ms";
    find(".cobalt i").style.width = width(lag);
    find(".lag").textContent = lag + " ms";
    find(".delta").textContent = difference(lag - a, t);
  }
  input.oninput = update;
  find(".reset").onclick = () => {
    input.value = initial;
    update();
  };
  update();
  return () => {
    input.oninput = null;
    find(".reset").onclick = null;
  };
}
