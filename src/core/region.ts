import region from "../../scripts/region.json";

/** WGS84 to local metres east and south of the Ángel, as in scripts/extract.py. */
export function project(lat: number, lon: number) {
  const [east, south] = region.metres_per_degree;
  return { x: (lon - region.origin[0]) * east, z: (region.origin[1] - lat) * south };
}

const [west, south, east, north] = region.bbox;
const { from_row, first_column, end_column } = region.south_corridor;
export const SIZE = region.chunk_m;
export const NW = project(north, west), SE = project(south, east);
export const corridor = { join: from_row * SIZE, west: first_column * SIZE, east: end_column * SIZE };
