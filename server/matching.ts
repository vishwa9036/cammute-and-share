export interface GeoPoint {
  name: string;
  address?: string;
  lat: number;
  lng: number;
}

export interface MatchBreakdown {
  totalScore: number;
  routeScore: number;
  timeScore: number;
  seatScore: number;
  pickupOffsetKm: number;
  dropOffsetKm: number;
  timeDiffMinutes: number;
}

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

export function estimateTravelMinutes(distanceKm: number): number {
  // Average urban + arterial speed ~28 km/h + 5 min pickup buffer
  return Math.max(8, Math.round((distanceKm / 28) * 60 + 5));
}

export function estimateCo2SavedKg(distanceKm: number, seats = 1): number {
  // ~0.17 kg CO2 per passenger-km displaced from solo driving
  return Math.round(distanceKm * 0.17 * seats * 10) / 10;
}

function parseMinutesFromTime(timeStr: string): number {
  const [h, m] = timeStr.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 540;
  return h * 60 + m;
}

function directionCosineSimilarity(
  o1: { lat: number; lng: number },
  d1: { lat: number; lng: number },
  o2: { lat: number; lng: number },
  d2: { lat: number; lng: number }
): number {
  const v1x = d1.lng - o1.lng;
  const v1y = d1.lat - o1.lat;
  const v2x = d2.lng - o2.lng;
  const v2y = d2.lat - o2.lat;
  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 === 0 || mag2 === 0) return 0.5;
  const cos = (v1x * v2x + v1y * v2y) / (mag1 * mag2);
  return Math.max(0, (cos + 1) / 2);
}

export interface MatchQuery {
  pickupText?: string;
  destinationText?: string;
  pickupLat?: number;
  pickupLng?: number;
  destLat?: number;
  destLng?: number;
  date?: string;
  time?: string;
  passengers?: number;
}

export function computeRideMatch(
  ride: {
    origin: GeoPoint;
    destination: GeoPoint;
    departureDate: string;
    departureTime: string;
    availableSeats: number;
  },
  driverMeta: { verifiedStatus?: string; ratingAverage?: number },
  query: MatchQuery
): MatchBreakdown {
  const passengers = query.passengers || 1;

  // 1. Route Similarity Score (0 - 50 points)
  let pickupOffsetKm = 0;
  let dropOffsetKm = 0;
  let routeScore = 40;

  const hasGeoPickup = typeof query.pickupLat === 'number' && typeof query.pickupLng === 'number';
  const hasGeoDest = typeof query.destLat === 'number' && typeof query.destLng === 'number';

  if (hasGeoPickup && hasGeoDest) {
    pickupOffsetKm = haversineDistanceKm(query.pickupLat!, query.pickupLng!, ride.origin.lat, ride.origin.lng);
    dropOffsetKm = haversineDistanceKm(query.destLat!, query.destLng!, ride.destination.lat, ride.destination.lng);
    const avgOffset = (pickupOffsetKm + dropOffsetKm) / 2;
    const proximityPoints = Math.max(0, 35 * (1 - Math.min(avgOffset, 20) / 20));
    const dirSim = directionCosineSimilarity(
      { lat: query.pickupLat!, lng: query.pickupLng! },
      { lat: query.destLat!, lng: query.destLng! },
      ride.origin,
      ride.destination
    );
    routeScore = Math.round(proximityPoints + dirSim * 15);
  } else {
    let textPts = 28;
    if (query.pickupText && query.pickupText.trim()) {
      const p = query.pickupText.trim().toLowerCase();
      const orig = `${ride.origin.name} ${ride.origin.address || ''}`.toLowerCase();
      if (orig.includes(p)) textPts += 11;
      else if (p.split(/\s+/).some((w) => w.length > 2 && orig.includes(w))) textPts += 6;
      else textPts -= 12;
    }
    if (query.destinationText && query.destinationText.trim()) {
      const d = query.destinationText.trim().toLowerCase();
      const dest = `${ride.destination.name} ${ride.destination.address || ''}`.toLowerCase();
      if (dest.includes(d)) textPts += 11;
      else if (d.split(/\s+/).some((w) => w.length > 2 && dest.includes(w))) textPts += 6;
      else textPts -= 12;
    }
    routeScore = Math.max(5, Math.min(50, textPts));
  }

  // 2. Time Compatibility Score (0 - 30 points)
  let timeScore = 24;
  let timeDiffMinutes = 0;
  if (query.date) {
    if (ride.departureDate === query.date) {
      if (query.time) {
        timeDiffMinutes = Math.abs(parseMinutesFromTime(ride.departureTime) - parseMinutesFromTime(query.time));
        if (timeDiffMinutes <= 20) timeScore = 30;
        else if (timeDiffMinutes <= 60) timeScore = 25;
        else if (timeDiffMinutes <= 120) timeScore = 18;
        else timeScore = 10;
      } else {
        timeScore = 28;
      }
    } else {
      const dayDiff = Math.abs(
        (new Date(ride.departureDate).getTime() - new Date(query.date).getTime()) / (1000 * 60 * 60 * 24)
      );
      timeScore = dayDiff <= 1 ? 12 : 4;
    }
  } else if (query.time) {
    timeDiffMinutes = Math.abs(parseMinutesFromTime(ride.departureTime) - parseMinutesFromTime(query.time));
    timeScore = timeDiffMinutes <= 45 ? 27 : 18;
  }

  // 3. Seat Availability & Driver Verification Score (0 - 20 points)
  let seatScore = 0;
  if (ride.availableSeats >= passengers) {
    seatScore += 10;
    if (ride.availableSeats - passengers >= 1) seatScore += 2;
  }
  if (driverMeta.verifiedStatus === 'approved' || driverMeta.verifiedStatus === 'verified') seatScore += 4;
  const rating = driverMeta.ratingAverage ?? 4.5;
  seatScore += Math.min(4, Math.round((rating / 5) * 4));

  const totalScore = Math.max(0, Math.min(100, routeScore + timeScore + seatScore));

  return {
    totalScore,
    routeScore,
    timeScore,
    seatScore,
    pickupOffsetKm,
    dropOffsetKm,
    timeDiffMinutes,
  };
}
