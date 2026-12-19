import { sampler } from "./particle-flow.mjs";

let sample, configuration;
self.onmessage = ({ data }) => {
  const { side, key, tick, t, values, buffer } = data;
  if (values) {
    configuration = values;
    sample = sampler(values, side);
  }
  sample(buffer, configuration, t);
  self.postMessage({ key, tick, buffer }, [buffer.buffer]);
};
