const MAHARASHTRA_BOUNDARY: ReadonlyArray<readonly [number, number]> = [
  [72.65, 20.9],
  [73.1, 21.6],
  [74.0, 22.0],
  [75.5, 22.0],
  [77.0, 21.7],
  [78.5, 21.5],
  [80.9, 21.0],
  [80.5, 20.0],
  [79.5, 19.2],
  [78.8, 18.3],
  [77.8, 17.9],
  [76.5, 16.5],
  [75.5, 15.7],
  [74.0, 15.7],
  [73.3, 16.5],
  [72.8, 18.0],
  [72.7, 19.2],
];

export function isWithinMaharashtraBoundary(latitude: number, longitude: number): boolean {
  let inside = false;
  for (
    let index = 0, previous = MAHARASHTRA_BOUNDARY.length - 1;
    index < MAHARASHTRA_BOUNDARY.length;
    previous = index++
  ) {
    const [longitudeA, latitudeA] = MAHARASHTRA_BOUNDARY[index]!;
    const [longitudeB, latitudeB] = MAHARASHTRA_BOUNDARY[previous]!;
    const intersects =
      latitudeA > latitude !== latitudeB > latitude &&
      longitude <
        ((longitudeB - longitudeA) * (latitude - latitudeA)) /
          (latitudeB - latitudeA) +
          longitudeA;
    if (intersects) inside = !inside;
  }
  return inside;
}
