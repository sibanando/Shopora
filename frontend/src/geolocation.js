const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const STORAGE_KEY = 'shopora_delivery_location';

function getPosition(options = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported in this browser'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 60000,
      ...options,
    });
  });
}

function geolocationErrorMessage(err) {
  if (err.code === 1) return 'Location permission denied. Allow access in browser settings.';
  if (err.code === 2) return 'Could not detect your location. Try again outdoors.';
  if (err.code === 3) return 'Location request timed out. Please try again.';
  return err.message || 'Could not detect location';
}

function normalizePart(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function uniqueParts(parts) {
  const seen = new Set();
  return parts
    .map(normalizePart)
    .filter((part) => {
      if (!part) return false;
      const key = part.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function formatAddressParts({ street, area, city }) {
  return uniqueParts([street, area, city]).join(', ');
}

export function formatLocationLabel({ street, area, city, prefix = 'Current' }) {
  const address = formatAddressParts({ street, area, city });
  return address ? `${prefix} — ${address}` : `${prefix} — Unknown location`;
}

function isBroadAdminArea(area, city) {
  const normalized = normalizePart(area).toLowerCase();
  const cityLower = normalizePart(city).toLowerCase();
  if (!normalized || normalized === cityLower) return true;
  return /(corporation|district|taluk|region|authority|division|zone|metropolitan)/i.test(area);
}

function needsAreaFallback({ street, area, city }) {
  return isBroadAdminArea(area, city) || !normalizePart(street);
}

function parseBigDataCloud(data) {
  const city = normalizePart(data.city || data.locality || data.principalSubdivision);
  const admin = data.localityInfo?.administrative || [];
  const areaCandidate = admin
    .filter((entry) => entry.adminLevel >= 8 && entry.adminLevel <= 10)
    .map((entry) => normalizePart(entry.name))
    .find((name) => name && name.toLowerCase() !== city.toLowerCase());

  const area = areaCandidate || '';
  return { street: '', area, city };
}

function parseGoogleResult(result) {
  const parts = result.address_components || [];
  const get = (...types) => {
    for (const type of types) {
      const match = parts.find((part) => part.types.includes(type));
      if (match?.long_name) return normalizePart(match.long_name);
    }
    return '';
  };

  return {
    street: get('route', 'street_address'),
    area: get('sublocality_level_1', 'sublocality', 'neighborhood', 'sublocality_level_2'),
    city: get('locality', 'administrative_area_level_2', 'administrative_area_level_1'),
  };
}

function parseNominatim(data) {
  const address = data.address || {};
  return {
    street: normalizePart(address.road || address.pedestrian || address.footway),
    area: normalizePart(
      address.suburb || address.neighbourhood || address.city_district || address.quarter
    ),
    city: normalizePart(address.city || address.town || address.village || address.municipality),
  };
}

async function reverseGeocodeGoogle(lat, lng) {
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('latlng', `${lat},${lng}`);
  url.searchParams.set('key', GOOGLE_KEY);
  const res = await fetch(url);
  const data = await res.json();
  if (data.status !== 'OK' || !data.results?.[0]) {
    throw new Error(data.error_message || 'Google geocoding failed');
  }
  return parseGoogleResult(data.results[0]);
}

async function reverseGeocodeBigDataCloud(lat, lng) {
  const url = new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');
  url.searchParams.set('latitude', String(lat));
  url.searchParams.set('longitude', String(lng));
  url.searchParams.set('localityLanguage', 'en');
  const res = await fetch(url);
  if (!res.ok) throw new Error('Address lookup failed');
  const data = await res.json();
  return parseBigDataCloud(data);
}

async function reverseGeocodeNominatim(lat, lng) {
  const url = new URL('https://nominatim.openstreetmap.org/reverse');
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('lon', String(lng));
  url.searchParams.set('format', 'json');
  url.searchParams.set('addressdetails', '1');
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Shopora/1.0 (https://shopora.com)' },
  });
  if (!res.ok) throw new Error('OpenStreetMap lookup failed');
  const data = await res.json();
  return parseNominatim(data);
}

function mergeLocationParts(primary, secondary) {
  const merged = {
    street: primary.street || secondary.street || '',
    area: primary.area || secondary.area || '',
    city: primary.city || secondary.city || '',
  };

  if (isBroadAdminArea(merged.area, merged.city) && secondary.area) {
    merged.area = secondary.area;
  }

  if (!merged.street && secondary.street) {
    merged.street = secondary.street;
  }

  return merged;
}

async function reverseGeocode(lat, lng) {
  let parsed = { street: '', area: '', city: '' };

  if (GOOGLE_KEY) {
    try {
      parsed = mergeLocationParts(parsed, await reverseGeocodeGoogle(lat, lng));
    } catch {
      /* fall through */
    }
  }

  try {
    parsed = mergeLocationParts(parsed, await reverseGeocodeBigDataCloud(lat, lng));
  } catch {
    /* fall through */
  }

  if (needsAreaFallback(parsed)) {
    try {
      parsed = mergeLocationParts(parsed, await reverseGeocodeNominatim(lat, lng));
    } catch {
      /* keep best available result */
    }
  }

  if (!parsed.city && !parsed.area && !parsed.street) {
    parsed.city = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  }

  const address = formatAddressParts(parsed);
  return {
    ...parsed,
    address,
    label: formatLocationLabel({ ...parsed, prefix: 'Current' }),
  };
}

export async function detectCurrentLocation() {
  const pos = await getPosition();
  const { latitude: lat, longitude: lng } = pos.coords;
  const geo = await reverseGeocode(lat, lng);
  return {
    id: 'current',
    street: geo.street,
    area: geo.area,
    city: geo.city,
    label: geo.label,
    address: geo.address,
    lat,
    lng,
    mins: 12,
    isCurrent: true,
  };
}

export { geolocationErrorMessage, STORAGE_KEY };

export function saveDeliveryLocation(location) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(location));
  } catch {
    /* ignore quota errors */
  }
}

export function loadDeliveryLocation() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getLocationDisplayText(location) {
  if (!location) return '';
  const structured = formatAddressParts({
    street: location.street,
    area: location.area,
    city: location.city,
  });
  if (structured) return structured;
  if (location.address) return location.address;
  const label = location.label || '';
  return label.includes('—') ? label.split('—').pop().trim() : label;
}

export function getLocationOptionTitle(location) {
  if (!location) return '';
  if (location.isCurrent) {
    const address = getLocationDisplayText(location);
    return address ? `Current — ${address}` : location.label || 'Current location';
  }
  return location.label || getLocationDisplayText(location);
}
