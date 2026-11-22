/**
 * The types a project can be. This is the list the database column is checked
 * against on the way in, so it is a value rather than only a type — a row
 * whose `kind` is not one of these has not been described and the showcase
 * cannot draw it.
 */
export const PROJECT_KINDS = ['ecommerce', 'marketplace', 'app', 'game', 'brand'] as const;
export type ProjectKind = (typeof PROJECT_KINDS)[number];

/**
 * What a project scores on each metric, 1 to 5 — the scale the meter draws, so
 * there is no number behind the segments finer than the segments themselves.
 *
 * `null` where the metric does not apply to the project: a brand with no
 * interface of its own is not judged on design. That is a different statement
 * from a low score, and the list draws, orders and announces it as one. Every
 * key stays required so that leaving a project off a scale has to be written
 * down rather than forgotten.
 */
export type ProjectScores = Record<ScoreKey, number | null>;

/** The segments a meter draws, and the top of the scale a score is out of. */
export const SCORE_MAX = 5;

export interface Project {
  slug: string;
  name: string;
  active: boolean;
  start: number;
  end: number | null;
  /**
   * The day the project started and the day it stopped, as the database keeps
   * them. The page prints years — a portfolio does not date its work to the
   * afternoon — but "how long did it run" is a question years cannot answer
   * once half the work started in the same one, so the exact dates are carried
   * alongside for the ordering to measure with.
   */
  started: string;
  ended: string | null;
  kind: ProjectKind;
  url: string | null;
  logo: string;
  blurb: string;
  scores: ProjectScores;
  stack: string[];
}

/**
 * A single project with the long-form fields the list never asks for: the story
 * split into paragraphs, and the repository behind it. Both are missing from
 * plenty of projects, so a detail page has to be able to draw without them.
 */
export interface ProjectDetail extends Project {
  history: string[];
  repo: string | null;
}

export type ScoreKey = 'design' | 'engineering' | 'impact' | 'maturity';
export const SCORE_META: ReadonlyArray<{ key: ScoreKey }> = [
  { key: 'design' },
  { key: 'engineering' },
  { key: 'impact' },
  { key: 'maturity' },
];

export type SortField = 'default' | 'date' | 'span' | 'name' | ScoreKey;
export type SortDirection = 'desc' | 'asc';
export type ProjectStatus = 'all' | 'active' | 'archived';

export const SORT_FIELDS: ReadonlyArray<{ key: SortField }> = [
  { key: 'default' },
  { key: 'date' },
  { key: 'span' },
  { key: 'name' },
  { key: 'design' },
  { key: 'engineering' },
  { key: 'impact' },
  { key: 'maturity' },
];

export const DEFAULT_PROJECT_STATE = {
  field: 'default',
  direction: 'desc',
  kind: 'all',
  status: 'all',
} as const satisfies {
  field: SortField;
  direction: SortDirection;
  kind: ProjectKind | 'all';
  status: ProjectStatus;
};

/** The metrics a project is on, in the order the card draws them. */
function ratedScores(project: Pick<Project, 'scores'>): number[] {
  return SCORE_META.map((metric) => project.scores[metric.key]).filter(
    (score): score is number => score !== null,
  );
}

/** How many of the four metrics apply to a project. */
export function getRatedScoreCount(project: Pick<Project, 'scores'>): number {
  return ratedScores(project).length;
}

/**
 * The average of a project's ratings over every metric, or null when it carries
 * none at all. A metric left unrated counts as a zero: the scales are the same
 * four for every project, so a blank is a gap in the project rather than a
 * scale it was never on.
 *
 * Left unrounded, to two places. Nothing prints this — it is the key the list
 * orders by — and on a scale with five stops, rounding it would put half the
 * portfolio on the same rung and leave the order to the tie-break.
 */
export function getOverallScore(project: Pick<Project, 'scores'>): number | null {
  const scores = ratedScores(project);
  if (scores.length === 0) return null;
  const mean = scores.reduce((total, score) => total + score, 0) / SCORE_META.length;
  return Math.round(mean * 100) / 100;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * How long a project ran, in days. A project with no end is still running, so
 * it is measured up to the day being asked about — which is today, passed in
 * so that the server and the browser can be made to agree on it rather than
 * each reading its own clock.
 *
 * Days rather than years because the years are what everything is bunched in:
 * measured by year, everything started in the same one runs for "one year" and
 * the order collapses into the alphabet. Nothing prints this number — it is a
 * key the list sorts on — so it costs nothing to keep it exact. A project that
 * began and ended on the same day still counts as a day of work.
 */
export function getProjectSpan(
  project: Pick<Project, 'started' | 'ended'>,
  through: number = Date.now(),
): number {
  const start = Date.parse(project.started);
  const end = project.ended === null ? through : Date.parse(project.ended);
  if (Number.isNaN(start) || Number.isNaN(end)) return 1;
  return Math.max(1, Math.round((end - start) / DAY));
}

export interface ActiveDuration {
  years: number;
  months: number;
  days: number;
}

/**
 * How long a project has run, in the largest units that still say something:
 * days for a weekend build, months for a season, years and months beyond that.
 *
 * Months are counted on the calendar rather than as a share of the days, so
 * January to January is a year and not the eleven-and-a-bit months 365 days
 * come to at an average month's length. Under a month it falls back to the
 * same span in days the list sorts by. A project still running is measured up
 * to `through`, which is today.
 */
export function getActiveDuration(
  project: Pick<Project, 'started' | 'ended'>,
  through: number = Date.now(),
): ActiveDuration {
  const start = new Date(project.started);
  const end = project.ended === null ? new Date(through) : new Date(project.ended);
  const days = getProjectSpan(project, through);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return { years: 0, months: 0, days };

  const months =
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (end.getUTCMonth() - start.getUTCMonth()) -
    (end.getUTCDate() < start.getUTCDate() ? 1 : 0);
  if (months <= 0) return { years: 0, months: 0, days };
  return { years: Math.floor(months / 12), months: months % 12, days: 0 };
}

export function formatProjectRange(project: Project): string {
  if (!project.end) return `${project.start} —`;
  return project.end === project.start ? `${project.start}` : `${project.start}–${project.end}`;
}
