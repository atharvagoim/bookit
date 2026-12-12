import { CITIES } from './cities';

type City = (typeof CITIES)[number];

/** Latitude and longitude of each city centre; Goa is Panaji. */
const CENTRES: Record<City, [number, number]> = {
  Mumbai: [19.076, 72.878],
  Delhi: [28.614, 77.209],
  Bengaluru: [12.972, 77.595],
  Pune: [18.52, 73.857],
  Hyderabad: [17.385, 78.487],
  Chennai: [13.083, 80.27],
  Kolkata: [22.573, 88.364],
  Ahmedabad: [23.022, 72.571],
  Jaipur: [26.912, 75.787],
  Kochi: [9.931, 76.267],
  Goa: [15.491, 73.828],
};

/** Far enough for a city's suburbs and satellite towns, not for the next city's. */
const MAX_KM = 100;

/** Great-circle distance in kilometres (haversine). */
function distance([lat1, lon1]: [number, number], [lat2, lon2]: [number, number]) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const half =
    Math.sin(radians(lat2 - lat1) / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lon2 - lon1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(half));
}

/** The listed city closest to the position, or null when none is near. Nothing leaves the device. */
export function nearestCity(latitude: number, longitude: number): City | null {
  const [closest] = CITIES.map((city) => ({
    city,
    km: distance([latitude, longitude], CENTRES[city]),
  })).sort((a, b) => a.km - b.km);
  return closest && closest.km <= MAX_KM ? closest.city : null;
}
