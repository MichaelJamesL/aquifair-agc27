/** The four filters a new roof has to pass to become a lead, in order. */
export const LEAD_FILTERS = [
  { key: "1", name: "New large roof", rule: "New since the 2022 zone map, at least 1,000 m²." },
  { key: "2", name: "Water-using class", rule: "A factory, hotel, mall or hospital." },
  { key: "3", name: "In a restricted zone", rule: "Inside a critical or damaged conservation zone, where new wells are limited or banned." },
  {
    key: "4",
    name: "Little piped water",
    rule: "District piped coverage below 50%. This is a stand-in, because the pipe map is not public. Factories skip it: the water utility sells industry almost no water.",
  },
] as const;

export const filterName = (key: string) => LEAD_FILTERS.find((filter) => filter.key === key)?.name.toLowerCase() ?? key;
