// Content structure shared by Studio, validation and static routes.
export const volumes = {
  research: { labels: ["Research", "研究"], cover: 0, folder: "work" },
  engineering: { labels: ["Engineering", "工程"], cover: 1, folder: "work" },
  writing: { labels: ["Writing", "写作"], cover: 2, folder: "notes" },
};
export const pages = {
  trajectory: ["Trajectory", "轨迹"],
  about: ["About", "关于"],
};
export const volumeIds = Object.keys(volumes);
export const sections = {
  ...Object.fromEntries(volumeIds.map((id) => [id, volumes[id].labels])),
  ...pages,
};
