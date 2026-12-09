// External Data & Geo-Routing Adapters
// Clearly separates Simulated / Demonstration adapters from optional Live APIs (Open-Meteo, OSRM).

export interface RoadNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

export interface RoadEdge {
  id: string;
  from: string;
  to: string;
  name: string;
  distanceKm: number;
  baseMinutes: number;
  verifiedSafe: boolean;
}

export interface RouteCalculationResult {
  waypoints: [number, number][];
  nodeNames: string[];
  distanceKm: number;
  estimatedMinutes: number;
  riskLevel: 'low' | 'moderate' | 'high' | 'blocked';
  verificationStatus: 'verified_safe' | 'caution_unverified' | 'blocked';
  blockedSegments: string[];
  isAlternative: boolean;
  isSimulated: boolean;
  dataSource: string;
}

// Haversine distance in km
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Regional Krishna-Guntur Delta Graph for deterministic A*/Dijkstra safe routing
export const DELTA_NODES: RoadNode[] = [
  { id: 'wh_vja', name: 'Vijayawada Central Reserve', lat: 16.5193, lng: 80.6305 },
  { id: 'wh_gnt', name: 'Guntur Seva Hub', lat: 16.3067, lng: 80.4365 },
  { id: 'wh_mgl', name: 'Mangalagiri MedCare Depot', lat: 16.4307, lng: 80.568 },
  { id: 'wh_elr', name: 'Eluru Ration Warehouse', lat: 16.7107, lng: 81.0952 },
  { id: 'jnc_kanakadurga', name: 'Kanakadurga Flyover Bypass', lat: 16.512, lng: 80.611 },
  { id: 'jnc_prakasam', name: 'Prakasam Barrage Causeway', lat: 16.505, lng: 80.605 },
  { id: 'jnc_benz', name: 'Benz Circle NH-16 Junction', lat: 16.498, lng: 80.654 },
  { id: 'jnc_vuyyuru', name: 'Vuyyuru Elevated Highway', lat: 16.367, lng: 80.844 },
  { id: 'jnc_tenali', name: 'Tenali Canal Bridge', lat: 16.2428, lng: 80.64 },
  { id: 'jnc_kankipadu', name: 'Kankipadu Arterial', lat: 16.432, lng: 80.768 },
  { id: 'dst_lanka', name: 'Lanka Island Villages', lat: 16.462, lng: 80.715 },
  { id: 'dst_avanigadda', name: 'Avanigadda Delta Sector', lat: 16.096, lng: 80.864 },
  { id: 'dst_kondapalli', name: 'Kondapalli Riverbank', lat: 16.6188, lng: 80.531 },
  { id: 'dst_tenali', name: 'Tenali Lowlands', lat: 16.244, lng: 80.641 },
];

export const DELTA_EDGES: RoadEdge[] = [
  { id: 'e_vja_prakasam', from: 'wh_vja', to: 'jnc_prakasam', name: 'Prakasam Barrage Causeway', distanceKm: 3.8, baseMinutes: 10, verifiedSafe: true },
  { id: 'e_prakasam_mgl', from: 'jnc_prakasam', to: 'wh_mgl', name: 'Tadepalli Causeway Link', distanceKm: 9.2, baseMinutes: 16, verifiedSafe: true },
  { id: 'e_vja_kana', from: 'wh_vja', to: 'jnc_kanakadurga', name: 'Kanakadurga Elevated Flyover', distanceKm: 2.6, baseMinutes: 6, verifiedSafe: true },
  { id: 'e_kana_mgl', from: 'jnc_kanakadurga', to: 'wh_mgl', name: 'NH-16 Elevated Bridge', distanceKm: 11.4, baseMinutes: 15, verifiedSafe: true },
  { id: 'e_mgl_gnt', from: 'wh_mgl', to: 'wh_gnt', name: 'NH-16 Mangalagiri-Guntur', distanceKm: 19.5, baseMinutes: 24, verifiedSafe: true },
  { id: 'e_vja_benz', from: 'wh_vja', to: 'jnc_benz', name: 'MG Road Arterial', distanceKm: 3.5, baseMinutes: 9, verifiedSafe: true },
  { id: 'e_benz_lanka_direct', from: 'jnc_benz', to: 'dst_lanka', name: 'Lanka Low-Level River Road', distanceKm: 8.1, baseMinutes: 15, verifiedSafe: false },
  { id: 'e_benz_kankipadu', from: 'jnc_benz', to: 'jnc_kankipadu', name: 'Bandar Highway NH-65', distanceKm: 14.8, baseMinutes: 20, verifiedSafe: true },
  { id: 'e_kankipadu_lanka', from: 'jnc_kankipadu', to: 'dst_lanka', name: 'Kankipadu High-Embankment Spur', distanceKm: 6.9, baseMinutes: 14, verifiedSafe: true },
  { id: 'e_kankipadu_vuyyuru', from: 'jnc_kankipadu', to: 'jnc_vuyyuru', name: 'Vuyyuru Elevated Corridor', distanceKm: 11.2, baseMinutes: 15, verifiedSafe: true },
  { id: 'e_vuyyuru_avanigadda', from: 'jnc_vuyyuru', to: 'dst_avanigadda', name: 'Puligadda-Avanigadda Bridge', distanceKm: 31.4, baseMinutes: 42, verifiedSafe: false },
  { id: 'e_tenali_avanigadda', from: 'jnc_tenali', to: 'dst_avanigadda', name: 'Repalle-Avanigadda Coastal Road', distanceKm: 34.0, baseMinutes: 46, verifiedSafe: true },
  { id: 'e_mgl_tenali', from: 'wh_mgl', to: 'jnc_tenali', name: 'Mangalagiri-Tenali Link', distanceKm: 23.0, baseMinutes: 30, verifiedSafe: true },
  { id: 'e_gnt_tenali', from: 'wh_gnt', to: 'jnc_tenali', name: 'Guntur-Tenali State Highway', distanceKm: 24.5, baseMinutes: 32, verifiedSafe: true },
  { id: 'e_tenali_dst', from: 'jnc_tenali', to: 'dst_tenali', name: 'Tenali Canal Approach', distanceKm: 1.5, baseMinutes: 5, verifiedSafe: true },
  { id: 'e_vja_kondapalli', from: 'wh_vja', to: 'dst_kondapalli', name: 'NH-30 Kondapalli Highway', distanceKm: 17.5, baseMinutes: 24, verifiedSafe: true },
  { id: 'e_elr_kankipadu', from: 'wh_elr', to: 'jnc_kankipadu', name: 'Eluru-Vijayawada NH-16', distanceKm: 47.0, baseMinutes: 56, verifiedSafe: true },
];

function buildAdjacencyIndex() {
  const nodeById = new Map<string, RoadNode>(DELTA_NODES.map((n) => [n.id, n]));
  const adj = new Map<string, RoadEdge[]>();
  for (const n of DELTA_NODES) adj.set(n.id, []);
  for (const e of DELTA_EDGES) {
    adj.get(e.from)?.push(e);
    adj.get(e.to)?.push(e);
  }
  return { nodeById, adj };
}

const { nodeById: DELTA_NODE_MAP, adj: DELTA_ADJACENCY } = buildAdjacencyIndex();

function nearestNode(lat: number, lng: number): RoadNode {
  let best = DELTA_NODES[0];
  let bestDist = Infinity;
  for (const n of DELTA_NODES) {
    const d = haversineKm(lat, lng, n.lat, n.lng);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

export function computeSimulatedSafeRoute(params: {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  blockedEdgeNames: string[];
  allowUnverified?: boolean;
}): RouteCalculationResult {
  const startNode = nearestNode(params.originLat, params.originLng);
  const endNode = nearestNode(params.destLat, params.destLng);
  const blockedLower = params.blockedEdgeNames.map((b) => b.toLowerCase());

  const runDijkstra = (avoidBlocked: boolean, avoidUnverified: boolean) => {
    const dist = new Map<string, number>();
    const mins = new Map<string, number>();
    const prev = new Map<string, { nodeId: string; edge: RoadEdge } | null>();
    const unvisited = new Set<string>(DELTA_NODES.map((n) => n.id));

    for (const n of DELTA_NODES) {
      dist.set(n.id, Infinity);
      mins.set(n.id, Infinity);
      prev.set(n.id, null);
    }
    dist.set(startNode.id, 0);
    mins.set(startNode.id, 0);

    while (unvisited.size > 0) {
      let current: string | null = null;
      let minVal = Infinity;
      for (const id of unvisited) {
        const d = dist.get(id)!;
        if (d < minVal) {
          minVal = d;
          current = id;
        }
      }
      if (!current || minVal === Infinity || current === endNode.id) break;
      unvisited.delete(current);

      const adjacent = DELTA_ADJACENCY.get(current) ?? [];
      for (const edge of adjacent) {
        const isBlocked = blockedLower.some((b) => edge.name.toLowerCase().includes(b) || edge.id.toLowerCase().includes(b));
        if (avoidBlocked && isBlocked) continue;
        if (avoidUnverified && !edge.verifiedSafe) continue;

        const nextId = edge.from === current ? edge.to : edge.from;
        if (!unvisited.has(nextId)) continue;

        const penalty = edge.verifiedSafe ? 0 : 12; // Prefer verified safe corridors
        const alt = dist.get(current)! + edge.distanceKm + penalty;
        if (alt < dist.get(nextId)!) {
          dist.set(nextId, alt);
          mins.set(nextId, mins.get(current)! + edge.baseMinutes);
          prev.set(nextId, { nodeId: current, edge });
        }
      }
    }

    if (dist.get(endNode.id) === Infinity) return null;

    const pathNodes: RoadNode[] = [];
    const usedEdges: RoadEdge[] = [];
    let curr: string | null = endNode.id;
    while (curr) {
      const node = DELTA_NODE_MAP.get(curr)!;
      pathNodes.unshift(node);
      const step = prev.get(curr);
      if (!step) break;
      usedEdges.unshift(step.edge);
      curr = step.nodeId;
    }

    return { pathNodes, usedEdges };
  };

  // Attempt 1: Avoid blocked AND unverified segments
  let result = runDijkstra(true, true);
  let usedUnverified = false;
  let isAlternative = false;

  // Attempt 2: Avoid blocked only (marks route caution_unverified!)
  if (!result) {
    result = runDijkstra(true, false);
    usedUnverified = true;
    isAlternative = true;
  }

  // Check if shortest naive path would have hit a blocked road
  const naive = runDijkstra(false, false);
  const naiveBlocked =
    naive?.usedEdges
      .filter((e) => blockedLower.some((b) => e.name.toLowerCase().includes(b)))
      .map((e) => e.name) ?? [];
  if (naiveBlocked.length > 0) {
    isAlternative = true;
  }

  if (!result) {
    // No ground route possible without crossing blocked zone -> return caution/blocked warning
    const straightKm = Math.round(haversineKm(params.originLat, params.originLng, params.destLat, params.destLng) * 10) / 10;
    return {
      waypoints: [
        [params.originLat, params.originLng],
        [params.destLat, params.destLng],
      ],
      nodeNames: [startNode.name, endNode.name],
      distanceKm: straightKm,
      estimatedMinutes: Math.max(15, Math.round((straightKm / 25) * 60)),
      riskLevel: 'blocked',
      verificationStatus: 'blocked',
      blockedSegments: params.blockedEdgeNames,
      isAlternative: false,
      isSimulated: true,
      dataSource: 'Simulated Road Network Graph (All ground links blocked — air/boat required)',
    };
  }

  const anyUnverified = result.usedEdges.some((e) => !e.verifiedSafe);
  const totalKm = Math.round(result.usedEdges.reduce((s, e) => s + e.distanceKm, 0) * 10) / 10;
  const totalMin = result.usedEdges.reduce((s, e) => s + e.baseMinutes, 0);
  const waypoints: [number, number][] = [
    [params.originLat, params.originLng],
    ...result.pathNodes.map((n): [number, number] => [n.lat, n.lng]),
    [params.destLat, params.destLng],
  ];

  // Safety rule: NEVER mark an unverified route as safe
  const verificationStatus: 'verified_safe' | 'caution_unverified' =
    anyUnverified || usedUnverified ? 'caution_unverified' : 'verified_safe';

  return {
    waypoints,
    nodeNames: result.pathNodes.map((n) => n.name),
    distanceKm: Math.max(totalKm, Math.round(haversineKm(params.originLat, params.originLng, params.destLat, params.destLng) * 10) / 10),
    estimatedMinutes: Math.max(totalMin, 12),
    riskLevel: verificationStatus === 'verified_safe' ? (isAlternative ? 'moderate' : 'low') : 'high',
    verificationStatus,
    blockedSegments: naiveBlocked.length > 0 ? naiveBlocked : params.blockedEdgeNames,
    isAlternative,
    isSimulated: true,
    dataSource: 'Simulated Delta Road Graph (A*/Dijkstra Safety Router)',
  };
}

export async function fetchWeatherAdapter(lat: number, lng: number, useLive: boolean) {
  if (!useLive) {
    return {
      isSimulated: true,
      dataSource: 'Simulated Meteorological Adapter',
      rainfallMmHr: 64.5,
      windSpeedKmh: 52.0,
      temperatureC: 26.4,
      observedAt: new Date().toISOString(),
    };
  }
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation,wind_speed_10m`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const json = (await resp.json()) as {
      current?: { temperature_2m?: number; precipitation?: number; wind_speed_10m?: number; time?: string };
    };
    return {
      isSimulated: false,
      dataSource: 'Open-Meteo Live Weather API',
      rainfallMmHr: json.current?.precipitation ?? 0,
      windSpeedKmh: json.current?.wind_speed_10m ?? 0,
      temperatureC: json.current?.temperature_2m ?? 28,
      observedAt: json.current?.time || new Date().toISOString(),
    };
  } catch (err) {
    return {
      isSimulated: true,
      dataSource: `Simulated Fallback (Live Open-Meteo unreachable: ${(err as Error).message})`,
      rainfallMmHr: 64.5,
      windSpeedKmh: 52.0,
      temperatureC: 26.4,
      observedAt: new Date().toISOString(),
    };
  }
}

export async function fetchRoutingAdapter(params: {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  blockedEdgeNames: string[];
  useLive: boolean;
}): Promise<RouteCalculationResult> {
  if (!params.useLive) {
    return computeSimulatedSafeRoute(params);
  }
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${params.originLng},${params.originLat};${params.destLng},${params.destLat}?overview=full&geometries=geojson`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!resp.ok) throw new Error(`OSRM HTTP ${resp.status}`);
    const json = (await resp.json()) as {
      routes?: Array<{ distance: number; duration: number; geometry: { coordinates: [number, number][] } }>;
    };
    const r = json.routes?.[0];
    if (!r) throw new Error('No OSRM route returned');
    const waypoints = r.geometry.coordinates.map(([lng, lat]): [number, number] => [lat, lng]);
    // Even with OSRM live geometry, road flood safety is NOT verified unless checked against flood reports!
    return {
      waypoints,
      nodeNames: ['OSRM Origin', 'OSRM Live Corridor', 'OSRM Destination'],
      distanceKm: Math.round((r.distance / 1000) * 10) / 10,
      estimatedMinutes: Math.max(5, Math.round(r.duration / 60)),
      riskLevel: 'moderate',
      verificationStatus: 'caution_unverified',
      blockedSegments: params.blockedEdgeNames,
      isAlternative: false,
      isSimulated: false,
      dataSource: 'OSRM Public Routing API (Road flood passability unverified)',
    };
  } catch {
    return computeSimulatedSafeRoute(params);
  }
}
