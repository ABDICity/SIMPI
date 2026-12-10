import { CemeteryPlot } from '../types/simpi';

export interface RouteOriginOption {
  id: 'masjid' | 'gerbang_utara' | 'parkir_selatan' | 'gps';
  label: string;
  shortLabel: string;
  lat: number;
  lng: number;
}

export interface PlotNavigationRoute {
  originLabel: string;
  originLat: number;
  originLng: number;
  targetPlot: CemeteryPlot;
  waypoints: Array<[number, number]>;
  distanceMeters: number;
  estimatedMinutes: number;
  compassBearingDeg: number;
  compassDirection: string;
  steps: string[];
  externalMapsUrl: string;
}

export const CEMETERY_ORIGINS: RouteOriginOption[] = [
  {
    id: 'masjid',
    label: 'Masjid Al-Ikhlas & Pos GIS',
    shortLabel: 'Masjid Al-Ikhlas',
    lat: -6.28412,
    lng: 106.82438,
  },
  {
    id: 'gerbang_utara',
    label: 'Gerbang Utama Utara',
    shortLabel: 'Gerbang Utara',
    lat: -6.28392,
    lng: 106.82495,
  },
  {
    id: 'parkir_selatan',
    label: 'Area Parkir Peziarah Selatan',
    shortLabel: 'Parkir Selatan',
    lat: -6.28612,
    lng: 106.82535,
  },
];

interface WalkwayNode {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

const WALKWAY_NODES: WalkwayNode[] = [
  { id: 'masjid', label: 'Masjid Al-Ikhlas & Pos GIS', lat: -6.28412, lng: 106.82438 },
  { id: 'gerbang_utara', label: 'Gerbang Utama Utara', lat: -6.28392, lng: 106.82495 },
  { id: 'parkir_selatan', label: 'Area Parkir Peziarah Selatan', lat: -6.28612, lng: 106.82535 },

  // North-South West Spine & Central Spine Walkways
  { id: 'w_a_west', label: 'Jalur Pejalan Kaki Blok A (Barat)', lat: -6.28426, lng: 106.82448 },
  { id: 'w_a_east', label: 'Jalur Pejalan Kaki Blok A (Timur)', lat: -6.28426, lng: 106.82525 },
  { id: 'w_b_west', label: 'Persimpangan Jalur Blok B', lat: -6.28478, lng: 106.82452 },
  { id: 'w_b_east', label: 'Jalur Utama Blok B (Timur)', lat: -6.28478, lng: 106.82535 },
  { id: 'w_c_west', label: 'Jalur Pejalan Kaki Blok C', lat: -6.28538, lng: 106.82452 },
  { id: 'w_c_east', label: 'Persimpangan Tengah Blok C', lat: -6.28538, lng: 106.82535 },
  { id: 'w_d_west', label: 'Jalur Akses Blok D Barat', lat: -6.28588, lng: 106.82458 },
  { id: 'w_d_east', label: 'Jalur Utama Blok D (Wakaf Umat)', lat: -6.28588, lng: 106.82545 },
];

const WALKWAY_EDGES: Array<[string, string]> = [
  ['masjid', 'w_a_west'],
  ['masjid', 'gerbang_utara'],
  ['gerbang_utara', 'w_a_west'],
  ['gerbang_utara', 'w_a_east'],
  ['w_a_west', 'w_a_east'],
  ['w_a_west', 'w_b_west'],
  ['w_a_east', 'w_b_east'],
  ['w_b_west', 'w_b_east'],
  ['w_b_west', 'w_c_west'],
  ['w_b_east', 'w_c_east'],
  ['w_c_west', 'w_c_east'],
  ['w_c_west', 'w_d_west'],
  ['w_c_east', 'w_d_east'],
  ['w_d_west', 'w_d_east'],
  ['w_d_east', 'parkir_selatan'],
  ['w_d_west', 'parkir_selatan'],
];

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function computeBearingDeg(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return Math.round((toDeg(Math.atan2(y, x)) + 360) % 360);
}

function bearingToIndonesian(deg: number): string {
  const dirs = [
    'Utara',
    'Timur Laut',
    'Timur',
    'Tenggara',
    'Selatan',
    'Barat Daya',
    'Barat',
    'Barat Laut',
  ];
  return dirs[Math.round(deg / 45) % 8];
}

function runDijkstra(startId: string, endId: string): string[] {
  const nodeMap = new Map(WALKWAY_NODES.map((n) => [n.id, n]));
  const adj = new Map<string, Array<{ to: string; weight: number }>>();
  WALKWAY_NODES.forEach((n) => adj.set(n.id, []));

  WALKWAY_EDGES.forEach(([u, v]) => {
    const nu = nodeMap.get(u);
    const nv = nodeMap.get(v);
    if (!nu || !nv) return;
    const dist = haversineMeters(nu.lat, nu.lng, nv.lat, nv.lng);
    adj.get(u)?.push({ to: v, weight: dist });
    adj.get(v)?.push({ to: u, weight: dist });
  });

  const distMap = new Map<string, number>();
  const prevMap = new Map<string, string | null>();
  const unvisited = new Set<string>(WALKWAY_NODES.map((n) => n.id));

  WALKWAY_NODES.forEach((n) => {
    distMap.set(n.id, n.id === startId ? 0 : Infinity);
    prevMap.set(n.id, null);
  });

  while (unvisited.size > 0) {
    let current: string | null = null;
    let bestDist = Infinity;
    unvisited.forEach((id) => {
      const d = distMap.get(id) ?? Infinity;
      if (d < bestDist) {
        bestDist = d;
        current = id;
      }
    });

    if (!current || current === endId || bestDist === Infinity) break;
    unvisited.delete(current);

    const neighbors = adj.get(current) || [];
    neighbors.forEach(({ to, weight }) => {
      if (!unvisited.has(to)) return;
      const alt = bestDist + weight;
      if (alt < (distMap.get(to) ?? Infinity)) {
        distMap.set(to, alt);
        prevMap.set(to, current);
      }
    });
  }

  const path: string[] = [];
  let cursor: string | null = endId;
  while (cursor) {
    path.unshift(cursor);
    cursor = prevMap.get(cursor) ?? null;
  }
  return path.length > 0 ? path : [startId, endId];
}

function findNearestNode(lat: number, lng: number, excludeIds: string[] = []): WalkwayNode {
  let best = WALKWAY_NODES[0];
  let bestDist = Infinity;
  WALKWAY_NODES.forEach((n) => {
    if (excludeIds.includes(n.id)) return;
    const d = haversineMeters(lat, lng, n.lat, n.lng);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  });
  return best;
}

export function computeShortestPlotRoute(params: {
  origin: RouteOriginOption;
  targetPlot: CemeteryPlot;
}): PlotNavigationRoute {
  const { origin, targetPlot } = params;
  const nodeMap = new Map(WALKWAY_NODES.map((n) => [n.id, n]));

  const startNode =
    origin.id === 'gps'
      ? findNearestNode(origin.lat, origin.lng)
      : nodeMap.get(origin.id) || WALKWAY_NODES[0];

  const targetEntryNode = findNearestNode(targetPlot.lat, targetPlot.lng, [
    'gerbang_utara',
    'parkir_selatan',
  ]);

  const rawDistFromGps = haversineMeters(origin.lat, origin.lng, targetPlot.lat, targetPlot.lng);

  // If pilgrim GPS is far outside cemetery (> 800m), connect cleanly to nearest cemetery gate first
  const gateOriginNode =
    origin.id === 'gps' && rawDistFromGps > 800
      ? findNearestNode(origin.lat, origin.lng, [
          'w_a_west',
          'w_a_east',
          'w_b_west',
          'w_b_east',
          'w_c_west',
          'w_c_east',
          'w_d_west',
          'w_d_east',
        ])
      : startNode;

  const nodeIds = runDijkstra(gateOriginNode.id, targetEntryNode.id);
  const pathNodes = nodeIds
    .map((id) => nodeMap.get(id))
    .filter((n): n is WalkwayNode => Boolean(n));

  const waypoints: Array<[number, number]> = [];
  if (origin.id === 'gps') {
    waypoints.push([origin.lat, origin.lng]);
  }
  pathNodes.forEach((n) => {
    const last = waypoints[waypoints.length - 1];
    if (!last || last[0] !== n.lat || last[1] !== n.lng) {
      waypoints.push([n.lat, n.lng]);
    }
  });
  waypoints.push([targetPlot.lat, targetPlot.lng]);

  let totalMeters = 0;
  for (let i = 1; i < waypoints.length; i++) {
    totalMeters += haversineMeters(
      waypoints[i - 1][0],
      waypoints[i - 1][1],
      waypoints[i][0],
      waypoints[i][1]
    );
  }
  const distanceMeters = Math.max(5, Math.round(totalMeters));
  const estimatedMinutes = Math.max(1, Math.ceil(distanceMeters / 65));

  const compassBearingDeg = computeBearingDeg(
    origin.lat,
    origin.lng,
    targetPlot.lat,
    targetPlot.lng
  );
  const compassDirection = bearingToIndonesian(compassBearingDeg);

  const steps: string[] = [];
  steps.push(
    `Mulai dari ${origin.label} (${origin.lat.toFixed(5)}, ${origin.lng.toFixed(5)}) menghadap arah ${compassDirection} (${compassBearingDeg}°).`
  );
  if (origin.id === 'gps' && rawDistFromGps > 800) {
    steps.push(
      `Menuju pintu masuk terdekat (${gateOriginNode.label}) lalu lanjutkan menyusuri jalur pejalan kaki kompleks.`
    );
  }
  for (let i = 1; i < pathNodes.length; i++) {
    const prev = pathNodes[i - 1];
    const curr = pathNodes[i];
    const segM = Math.max(4, Math.round(haversineMeters(prev.lat, prev.lng, curr.lat, curr.lng)));
    const segDir = bearingToIndonesian(computeBearingDeg(prev.lat, prev.lng, curr.lat, curr.lng));
    steps.push(`Susuri jalur ${segDir} menuju ${curr.label} (±${segM} m).`);
  }
  const finalM = Math.max(
    3,
    Math.round(
      haversineMeters(
        targetEntryNode.lat,
        targetEntryNode.lng,
        targetPlot.lat,
        targetPlot.lng
      )
    )
  );
  steps.push(
    `Masuk ke area ${targetPlot.zone} barisan ke-${targetPlot.row}, tiba di Kavling ${targetPlot.code} (±${finalM} m).`
  );

  return {
    originLabel: origin.label,
    originLat: origin.lat,
    originLng: origin.lng,
    targetPlot,
    waypoints,
    distanceMeters,
    estimatedMinutes,
    compassBearingDeg,
    compassDirection,
    steps,
    externalMapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${targetPlot.lat},${targetPlot.lng}&travelmode=walking`,
  };
}
