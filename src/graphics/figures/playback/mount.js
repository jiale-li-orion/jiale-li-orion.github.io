import { experiment, difference } from "./model.mjs";
export default function mount(root, state, t) {
  const { a, b, initial } = experiment(JSON.parse(root.dataset.config));
  const unit = Number(root.dataset.unit);
  const input = root.querySelector("input");
  input.value = state.value ?? initial;
  const move = (selector, x) =>
    root
      .querySelector(selector)
      .setAttribute("transform", "translate(" + x * unit + " 0)");
  function update() {
    const v = Number(input.value);
    state.value = v;
    root.querySelector(".ms").textContent = v + " ms";
    move(".dynamic-run", b(v));
    move(".cursor", v);
    root.querySelector(".delta").textContent = difference(b(v) - a, t);
  }
  const reset = root.querySelector(".reset");
  input.oninput = update;
  reset.onclick = () => {
    input.value = initial;
    update();
  };
  update();
  return () => {
    input.oninput = null;
    reset.onclick = null;
  };
}
