import { DatabaseSync } from 'node:sqlite';

export interface IndiaLocationEntry {
  name: string;
  state: string;
  district?: string;
  lat: number;
  lng: number;
  kind: 'state' | 'district' | 'mandal' | 'village' | 'national_hub';
}

export interface LocationSearchResult {
  name: string;
  state: string;
  lat: number;
  lng: number;
  kind: string;
  zoom: number;
  source: string;
}

export const INDIA_LOCATIONS: IndiaLocationEntry[] = [
  // States & Union Territories
  { name: 'Andhra Pradesh', state: 'India (State)', lat: 15.9129, lng: 79.74, kind: 'state' },
  { name: 'Arunachal Pradesh', state: 'India (State)', lat: 28.218, lng: 94.7278, kind: 'state' },
  { name: 'Assam', state: 'India (State)', lat: 26.2006, lng: 92.9376, kind: 'state' },
  { name: 'Bihar', state: 'India (State)', lat: 25.0961, lng: 85.3131, kind: 'state' },
  { name: 'Chhattisgarh', state: 'India (State)', lat: 21.2787, lng: 81.8661, kind: 'state' },
  { name: 'Goa', state: 'India (State)', lat: 15.2993, lng: 74.124, kind: 'state' },
  { name: 'Gujarat', state: 'India (State)', lat: 22.2587, lng: 71.1924, kind: 'state' },
  { name: 'Haryana', state: 'India (State)', lat: 29.0588, lng: 76.0856, kind: 'state' },
  { name: 'Himachal Pradesh', state: 'India (State)', lat: 31.1048, lng: 77.1734, kind: 'state' },
  { name: 'Jharkhand', state: 'India (State)', lat: 23.6102, lng: 85.2799, kind: 'state' },
  { name: 'Karnataka', state: 'India (State)', lat: 15.3173, lng: 75.7139, kind: 'state' },
  { name: 'Kerala', state: 'India (State)', lat: 10.8505, lng: 76.2711, kind: 'state' },
  { name: 'Madhya Pradesh', state: 'India (State)', lat: 22.9734, lng: 78.6569, kind: 'state' },
  { name: 'Maharashtra', state: 'India (State)', lat: 19.7515, lng: 75.7139, kind: 'state' },
  { name: 'Manipur', state: 'India (State)', lat: 24.6637, lng: 93.9063, kind: 'state' },
  { name: 'Meghalaya', state: 'India (State)', lat: 25.467, lng: 91.3662, kind: 'state' },
  { name: 'Mizoram', state: 'India (State)', lat: 23.1645, lng: 92.9376, kind: 'state' },
  { name: 'Nagaland', state: 'India (State)', lat: 26.1584, lng: 94.5624, kind: 'state' },
  { name: 'Odisha', state: 'India (State)', lat: 20.9517, lng: 85.0985, kind: 'state' },
  { name: 'Punjab', state: 'India (State)', lat: 31.1471, lng: 75.3412, kind: 'state' },
  { name: 'Rajasthan', state: 'India (State)', lat: 27.0238, lng: 74.2179, kind: 'state' },
  { name: 'Sikkim', state: 'India (State)', lat: 27.533, lng: 88.5122, kind: 'state' },
  { name: 'Tamil Nadu', state: 'India (State)', lat: 11.1271, lng: 78.6569, kind: 'state' },
  { name: 'Telangana', state: 'India (State)', lat: 18.1124, lng: 79.0193, kind: 'state' },
  { name: 'Tripura', state: 'India (State)', lat: 23.9408, lng: 91.9882, kind: 'state' },
  { name: 'Uttar Pradesh', state: 'India (State)', lat: 26.8467, lng: 80.9462, kind: 'state' },
  { name: 'Uttarakhand', state: 'India (State)', lat: 30.0668, lng: 79.0193, kind: 'state' },
  { name: 'West Bengal', state: 'India (State)', lat: 22.9868, lng: 87.855, kind: 'state' },
  { name: 'Delhi NCR', state: 'India (UT)', lat: 28.6139, lng: 77.209, kind: 'state' },
  { name: 'Jammu & Kashmir', state: 'India (UT)', lat: 33.7782, lng: 76.5762, kind: 'state' },
  { name: 'Ladakh', state: 'India (UT)', lat: 34.1526, lng: 77.577, kind: 'state' },
  { name: 'Puducherry', state: 'India (UT)', lat: 11.9416, lng: 79.8083, kind: 'state' },
  { name: 'Andaman & Nicobar Islands', state: 'India (UT)', lat: 11.7401, lng: 92.6586, kind: 'state' },

  // Major Districts across India
  { name: 'Krishna District', state: 'Andhra Pradesh', lat: 16.61, lng: 80.7214, kind: 'district' },
  { name: 'NTR District (Vijayawada)', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.648, kind: 'district' },
  { name: 'Guntur District', state: 'Andhra Pradesh', lat: 16.3067, lng: 80.4365, kind: 'district' },
  { name: 'Bapatla District', state: 'Andhra Pradesh', lat: 15.9044, lng: 80.4675, kind: 'district' },
  { name: 'Eluru District', state: 'Andhra Pradesh', lat: 16.7107, lng: 81.0952, kind: 'district' },
  { name: 'Visakhapatnam District', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185, kind: 'district' },
  { name: 'Tirupati District', state: 'Andhra Pradesh', lat: 13.6288, lng: 79.4192, kind: 'district' },
  { name: 'Kakinada District', state: 'Andhra Pradesh', lat: 16.9891, lng: 82.2475, kind: 'district' },
  { name: 'East Godavari District', state: 'Andhra Pradesh', lat: 17.0005, lng: 81.804, kind: 'district' },
  { name: 'Hyderabad District', state: 'Telangana', lat: 17.385, lng: 78.4867, kind: 'district' },
  { name: 'Warangal District', state: 'Telangana', lat: 17.9689, lng: 79.5941, kind: 'district' },
  { name: 'Khammam District', state: 'Telangana', lat: 17.2473, lng: 80.1514, kind: 'district' },
  { name: 'Mumbai Suburban', state: 'Maharashtra', lat: 19.076, lng: 72.8777, kind: 'district' },
  { name: 'Pune District', state: 'Maharashtra', lat: 18.5204, lng: 73.8567, kind: 'district' },
  { name: 'Bengaluru Urban', state: 'Karnataka', lat: 12.9716, lng: 77.5946, kind: 'district' },
  { name: 'Chennai District', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707, kind: 'district' },
  { name: 'Puri District', state: 'Odisha', lat: 19.8135, lng: 85.8312, kind: 'district' },
  { name: 'Khordha (Bhubaneswar)', state: 'Odisha', lat: 20.2961, lng: 85.8245, kind: 'district' },
  { name: 'Kamrup Metro (Guwahati)', state: 'Assam', lat: 26.1445, lng: 91.7362, kind: 'district' },
  { name: 'Majuli District', state: 'Assam', lat: 26.954, lng: 94.167, kind: 'district' },
  { name: 'Wayanad District', state: 'Kerala', lat: 11.6854, lng: 76.132, kind: 'district' },
  { name: 'Ernakulam (Kochi)', state: 'Kerala', lat: 9.9312, lng: 76.2673, kind: 'district' },
  { name: 'Dehradun District', state: 'Uttarakhand', lat: 30.3165, lng: 78.0322, kind: 'district' },
  { name: 'Chamoli District', state: 'Uttarakhand', lat: 30.408, lng: 79.32, kind: 'district' },
  { name: 'Patna District', state: 'Bihar', lat: 25.5941, lng: 85.1376, kind: 'district' },
  { name: 'Kolkata District', state: 'West Bengal', lat: 22.5726, lng: 88.3639, kind: 'district' },
  { name: 'Jaipur District', state: 'Rajasthan', lat: 26.9124, lng: 75.7873, kind: 'district' },
  { name: 'Ahmedabad District', state: 'Gujarat', lat: 23.0225, lng: 72.5714, kind: 'district' },

  // Mandals / Taluks / Tehsils
  { name: 'Avanigadda Mandal', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.0215, lng: 80.9182, kind: 'mandal' },
  { name: 'Kankipadu Mandal', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.432, lng: 80.768, kind: 'mandal' },
  { name: 'Vuyyuru Mandal', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.367, lng: 80.844, kind: 'mandal' },
  { name: 'Mangalagiri Mandal', state: 'Andhra Pradesh', district: 'Guntur', lat: 16.4307, lng: 80.568, kind: 'mandal' },
  { name: 'Tadepalli Mandal', state: 'Andhra Pradesh', district: 'Guntur', lat: 16.4667, lng: 80.6003, kind: 'mandal' },
  { name: 'Tenali Mandal', state: 'Andhra Pradesh', district: 'Guntur', lat: 16.2428, lng: 80.64, kind: 'mandal' },
  { name: 'Ibrahimpatnam Mandal', state: 'Andhra Pradesh', district: 'NTR', lat: 16.5882, lng: 80.526, kind: 'mandal' },
  { name: 'Mylavaram Mandal', state: 'Andhra Pradesh', district: 'NTR', lat: 16.759, lng: 80.641, kind: 'mandal' },
  { name: 'Nuzvid Mandal', state: 'Andhra Pradesh', district: 'Eluru', lat: 16.788, lng: 80.846, kind: 'mandal' },
  { name: 'Machilipatnam Mandal', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.1875, lng: 81.1389, kind: 'mandal' },
  { name: 'Gudivada Mandal', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.4355, lng: 80.9926, kind: 'mandal' },
  { name: 'Repalle Mandal', state: 'Andhra Pradesh', district: 'Bapatla', lat: 16.0189, lng: 80.8295, kind: 'mandal' },
  { name: 'Polavaram Mandal', state: 'Andhra Pradesh', district: 'Eluru', lat: 17.246, lng: 81.644, kind: 'mandal' },
  { name: 'Araku Valley Mandal', state: 'Andhra Pradesh', district: 'ASR', lat: 18.3273, lng: 82.8775, kind: 'mandal' },
  { name: 'Bhadrachalam Mandal', state: 'Telangana', district: 'Bhadradri', lat: 17.6688, lng: 80.8936, kind: 'mandal' },
  { name: 'Rishikesh Tehsil', state: 'Uttarakhand', district: 'Dehradun', lat: 30.0869, lng: 78.2676, kind: 'mandal' },
  { name: 'Joshimath Tehsil', state: 'Uttarakhand', district: 'Chamoli', lat: 30.555, lng: 79.566, kind: 'mandal' },

  // Villages & Island Habitations
  { name: 'Lanka Island Village', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.462, lng: 80.715, kind: 'village' },
  { name: 'Puligadda Village', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.058, lng: 80.901, kind: 'village' },
  { name: 'Kondapalli Village', state: 'Andhra Pradesh', district: 'NTR', lat: 16.6188, lng: 80.531, kind: 'village' },
  { name: 'Diviseema Hamsaladeevi Village', state: 'Andhra Pradesh', district: 'Krishna', lat: 15.973, lng: 81.078, kind: 'village' },
  { name: 'Nagayalanka Village', state: 'Andhra Pradesh', district: 'Krishna', lat: 15.948, lng: 80.922, kind: 'village' },
  { name: 'Koduru Village', state: 'Andhra Pradesh', district: 'Krishna', lat: 15.991, lng: 81.015, kind: 'village' },
  { name: 'Muppalla Village', state: 'Andhra Pradesh', district: 'NTR', lat: 16.705, lng: 80.382, kind: 'village' },
  { name: 'Mundakka / Chooralmala Village', state: 'Kerala', district: 'Wayanad', lat: 11.495, lng: 76.142, kind: 'village' },
  { name: 'Sundarbans Gosaba Village', state: 'West Bengal', district: 'South 24 Parganas', lat: 22.165, lng: 88.798, kind: 'village' },
];

export function zoomForKind(kind: string): number {
  if (kind === 'state') return 7;
  if (kind === 'district') return 10;
  if (kind === 'mandal') return 12;
  if (kind === 'village') return 14;
  return 11;
}

/**
 * Searches the curated Pan-India directory + active database locations, then enriches with live OpenStreetMap Nominatim results.
 */
export async function searchIndiaLocations(
  db: DatabaseSync,
  query: string,
  level: string
): Promise<LocationSearchResult[]> {
  const q = query.trim().toLowerCase();
  const normalizedLevel = level.toLowerCase();

  if (!q) {
    return INDIA_LOCATIONS.filter((l) => normalizedLevel === 'all' || l.kind === normalizedLevel)
      .slice(0, 12)
      .map((c) => ({
        name: c.name,
        state: c.district ? `${c.district}, ${c.state}` : c.state,
        lat: c.lat,
        lng: c.lng,
        kind: c.kind,
        zoom: zoomForKind(c.kind),
        source: 'india_directory',
      }));
  }

  const dbZones = (
    db.prepare('SELECT name, center_lat as lat, center_lng as lng FROM DisasterZones').all() as Array<{
      name: string;
      lat: number;
      lng: number;
    }>
  ).map((z) => ({
    name: z.name,
    state: 'Disaster Zone',
    lat: z.lat,
    lng: z.lng,
    kind: 'disaster_zone',
    zoom: 12,
    source: 'reliefai_db',
  }));

  const dbWarehouses = (
    db.prepare('SELECT name, region as state, lat, lng FROM Warehouses').all() as Array<{
      name: string;
      state: string;
      lat: number;
      lng: number;
    }>
  ).map((w) => ({
    ...w,
    kind: 'warehouse',
    zoom: 12,
    source: 'reliefai_db',
  }));

  const dbShelters = (
    db.prepare('SELECT name, region as state, lat, lng FROM Shelters').all() as Array<{
      name: string;
      state: string;
      lat: number;
      lng: number;
    }>
  ).map((s) => ({
    ...s,
    kind: 'shelter',
    zoom: 13,
    source: 'reliefai_db',
  }));

  const localMatches: LocationSearchResult[] = [
    ...INDIA_LOCATIONS.map((c) => ({
      name: c.name,
      state: c.district ? `${c.district}, ${c.state}` : c.state,
      lat: c.lat,
      lng: c.lng,
      kind: c.kind,
      zoom: zoomForKind(c.kind),
      source: 'india_directory',
    })),
    ...dbZones,
    ...dbWarehouses,
    ...dbShelters,
  ].filter((item) => {
    const matchesText = item.name.toLowerCase().includes(q) || item.state.toLowerCase().includes(q);
    const matchesLevel = normalizedLevel === 'all' || item.kind === normalizedLevel;
    return matchesText && matchesLevel;
  });

  let nomResults: LocationSearchResult[] = [];
  if (q.length >= 2) {
    try {
      const levelHint = normalizedLevel !== 'all' ? ` ${normalizedLevel}` : '';
      const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=in&limit=8&q=${encodeURIComponent(
        q + levelHint
      )}`;
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'RELIEFAI-Disaster-Platform/1.0' },
        signal: AbortSignal.timeout(4000),
      });
      if (resp.ok) {
        const nom = (await resp.json()) as Array<{
          display_name: string;
          lat: string;
          lon: string;
          type?: string;
          addresstype?: string;
          address?: {
            state?: string;
            state_district?: string;
            county?: string;
            subdistrict?: string;
            town?: string;
            village?: string;
            hamlet?: string;
            city?: string;
          };
        }>;
        nomResults = nom
          .map((n) => {
            const addr = n.address || {};
            const at = n.addresstype || n.type || '';
            let kind = 'village';
            if (at === 'state' || (!addr.state_district && !addr.county && !addr.village && !addr.town && !addr.city && addr.state)) {
              kind = 'state';
            } else if (at === 'state_district' || at === 'district' || at === 'city') {
              kind = 'district';
            } else if (at === 'county' || at === 'subdistrict' || at === 'tehsil' || at === 'taluk') {
              kind = 'mandal';
            } else if (addr.village || addr.hamlet || addr.town || at === 'village' || at === 'hamlet' || at === 'town') {
              kind = 'village';
            }

            const primaryName =
              n.display_name.split(',')[0]?.trim() || addr.village || addr.county || addr.state_district || addr.state || q;
            const hierarchy = [addr.county, addr.state_district, addr.state]
              .filter(Boolean)
              .filter((v, idx, arr) => arr.indexOf(v) === idx && v !== primaryName)
              .join(', ');

            return {
              name: primaryName,
              state: hierarchy || 'India',
              lat: Number(n.lat),
              lng: Number(n.lon),
              kind,
              zoom: zoomForKind(kind),
              source: 'openstreetmap_india',
            };
          })
          .filter((item) => normalizedLevel === 'all' || item.kind === normalizedLevel);
      }
    } catch {
      // Offline or blocked fallback gracefully preserves local India directory matches
    }
  }

  const merged: LocationSearchResult[] = [];
  const seen = new Set<string>();
  for (const item of [...localMatches, ...nomResults]) {
    const key = `${item.name.toLowerCase()}|${item.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
    if (merged.length >= 15) break;
  }

  return merged;
}
