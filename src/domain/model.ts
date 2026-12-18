// Persisted author data. All IDs except block IDs are workspace-scoped.
export type Id = string;
export type Locale = "en" | "zh";
export type BookId = "research" | "engineering" | "writing";
export type Visibility = "private" | "draft" | "public";
export interface Translation {
  text: string;
  basedOn: string;
  state: "proposed" | "approved";
}
export interface Copy {
  source: string;
  translation?: Translation;
}
export interface Link {
  label: string;
  href: string;
}
export interface Site {
  name: string;
  links: Link[];
}
export interface Placement {
  kind: "entry";
  id: Id;
  articleId: Id;
}
export interface Section {
  kind: "section";
  id: Id;
  title: Copy;
  items: Placement[];
}
export type Item = Placement | Section;
export interface Chapter {
  id: Id;
  title: Copy;
  intro?: Copy;
  items: Item[];
}
export interface Book {
  id: BookId;
  sourceLang: Locale;
  preface?: Copy;
  chapters: Chapter[];
}
export interface IdeaLink {
  ideaId: Id;
  blockId?: Id;
}
export interface Md {
  kind: "md";
  id: Id;
  content: Copy;
}
export interface Figure {
  kind: "figure";
  id: Id;
  assetId: Id;
  alt: Copy;
  caption?: Copy;
}
export type Params = Record<string, boolean | string | number>;
export interface Demo {
  kind: "demo";
  id: Id;
  component: Id;
  params: Params;
  fallbackId: Id;
  alt: Copy;
  caption?: Copy;
}
export type Block = Md | Figure | Demo;
export type ImageMime =
  "image/png" | "image/jpeg" | "image/webp" | "image/avif";
export interface Asset {
  id: Id;
  digest: string;
  mime: ImageMime;
  file: string;
}
interface RecordBase {
  id: Id;
  visibility: Visibility;
  sourceLang: Locale;
  updatedAt: string;
}
export interface Article extends RecordBase {
  date: string;
  title?: Copy;
  blocks: Block[];
  leadEnd?: Id;
  summary?: Copy;
  links: Link[];
  ideas: IdeaLink[];
}
export interface Life extends RecordBase {
  title: Copy;
  start: string;
  end?: string;
  place?: Copy;
  description?: Copy;
  links: Link[];
}
export interface Idea extends RecordBase {
  date: string;
  text: Copy;
  title?: Copy;
  lifeId?: Id;
  parentIds: Id[];
  sources: Link[];
}
export interface Workspace {
  version: "1";
  site: Site;
  books: Book[];
  articles: Article[];
  lives: Life[];
  ideas: Idea[];
  assets: Asset[];
}

// Public values are constructed by explicit projection, never by spreading private objects.
export interface PublicSection {
  kind: "section";
  id: Id;
  title: string;
  items: Placement[];
}
export type PublicItem = Placement | PublicSection;
export interface PublicChapter {
  id: Id;
  title: string;
  intro?: string;
  items: PublicItem[];
}
export interface Volume {
  id: BookId;
  lang: Locale;
  preface?: string;
  chapters: PublicChapter[];
}
export interface SideNote {
  id: Id;
  html: string;
}
export interface RenderBlock {
  id: Id;
  kind: Block["kind"];
  html: string;
  heading?: string;
  level?: number;
  widget?: Id;
  params?: Params;
  notes: SideNote[];
}
export interface Entry {
  id: Id;
  lang: Locale;
  title: string;
  date: string;
  summary?: string;
  blocks: RenderBlock[];
  leadLast: Id;
  links: Link[];
  ideas: IdeaLink[];
}
export interface Moment {
  id: Id;
  lang: Locale;
  title: string;
  start: string;
  end?: string;
  place?: string;
  description?: string;
  links: Link[];
}
export interface Thought {
  id: Id;
  lang: Locale;
  date: string;
  title: string;
  detail?: string;
  lifeId?: Id;
  parentIds: Id[];
  sources: Link[];
}
export interface PublicGraph {
  locale: Locale;
  name: string;
  links: Link[];
  volumes: Volume[];
  articles: Entry[];
  lives: Moment[];
  ideas: Thought[];
}
export interface ReadingContext {
  articleId: Id;
  locale: Locale;
  via: "direct" | "latest" | "library" | "ideas" | "citation";
  positionId?: Id;
  ideaId?: Id;
  page?: number;
  intent: "start" | "continue" | "resume" | "anchor" | "restore";
  blockId?: Id;
  returnKey?: Id;
}
export interface ReturnFrame {
  key: Id;
  url: string;
  anchor?: string;
  offset: number;
  scrollY: number;
  focusId?: Id;
  expanded: Id[];
  selected?: Id;
  reader?: ReadingContext;
}
export interface Progress {
  articleId: Id;
  blockId: Id;
  within: number;
  fraction: number;
  at: string;
}
export interface BookMark {
  bookId: BookId;
  positionId: Id;
}
export interface Preferences {
  scale: number;
  focus: boolean;
  locale: Locale;
}
export interface Provider {
  endpoint: string;
  model: string;
  secretRef?: string;
}
export interface LocalConfig {
  contentRoot: string;
  engineRoot: string;
  previewRoot: string;
  liveBase: string;
  timeZone: string;
  port: number;
  translator?: Provider;
}
export interface Change {
  type: "article" | "idea" | "life" | "book" | "site";
  id: Id;
  action: "add" | "update";
  revision: string;
}
export interface ReleasePlan {
  id: Id;
  base?: string;
  changes: Change[];
  previewHash: string;
  warnings: string[];
  errors: string[];
}
export interface Cover {
  bookId: BookId;
  art: Id;
  depth: number;
  openAngle: number;
}
export interface Space {
  poster: Id;
  particleCount: number;
  overlap: number;
  speed: number;
  camera: number[];
}
export interface Motion {
  hoverMs: number;
  openMs: number;
  transitionMs: number;
}
export interface ArtPreset {
  version: "1";
  paper: string;
  ink: string;
  accent: string;
  textWidth: number;
  covers: Cover[];
  space: Space;
  motion: Motion;
}
