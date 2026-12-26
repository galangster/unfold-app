/**
 * The pictures behind Today's boxes: the lands of `day-lands` standing still,
 * and a few drawn for one place in the app. They are gold on night, which is
 * why their boxes are dark in every theme.
 */
export const TODAY_PICTURES = {
  aurora: require('../../assets/today/aurora.webp'),
  bethlehem: require('../../assets/today/bethlehem.webp'),
  bow: require('../../assets/today/bow.webp'),
  cup: require('../../assets/today/cup.webp'),
  dunes: require('../../assets/today/dunes.webp'),
  falls: require('../../assets/today/falls.webp'),
  field: require('../../assets/today/field.webp'),
  figure: require('../../assets/today/figure.webp'),
  hills: require('../../assets/today/hills.webp'),
  lake: require('../../assets/today/lake.webp'),
  lamps: require('../../assets/today/lamps.webp'),
  lilies: require('../../assets/today/lilies.webp'),
  lines: require('../../assets/today/lines.webp'),
  moon: require('../../assets/today/moon.webp'),
  morning: require('../../assets/today/morning.webp'),
  pass: require('../../assets/today/pass.webp'),
  path: require('../../assets/today/path.webp'),
  reeds: require('../../assets/today/reeds.webp'),
  river: require('../../assets/today/river.webp'),
  seed: require('../../assets/today/seed.webp'),
  snow: require('../../assets/today/snow.webp'),
  spring: require('../../assets/today/spring.webp'),
  stars: require('../../assets/today/stars.webp'),
  steps: require('../../assets/today/steps.webp'),
  tomb: require('../../assets/today/tomb.webp'),
  tree: require('../../assets/today/tree.webp'),
  wings: require('../../assets/today/wings.webp'),
  year: require('../../assets/today/year.webp'),
} as const satisfies Record<string, number>;

export type TodayPicture = keyof typeof TODAY_PICTURES;
