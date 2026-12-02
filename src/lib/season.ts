// Seasonal look of the whole site. Winter/Christmas: falling snow on the dark sections,
// string lights, Gifty in a winter hat, a snowy footer and the Advent link in the top bar.
// Set to false and deploy to go back to the regular look (the Advent calendar itself shows
// only from 1 to 31 December either way).
export const WINTER_THEME = true;

/** Gifty images for the current season. */
export const GIFTY = WINTER_THEME
  ? { hero: "/img/gifty-hero-winter.svg", thinking: "/img/gifty-thinking-winter.svg" }
  : { hero: "/img/gifty-hero.svg", thinking: "/img/gifty-thinking.svg" };
