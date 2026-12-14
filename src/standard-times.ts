export type MOKind = 'curtainwall' | 'storefront' | 'frontset' | 'pbfc' | 'cassette' | 'door';

export interface TimeInputs {
  kind: MOKind;
  stockLengths: number;
  horizontals: number;
  joints: number;
  vinylFeet?: number;
  /** Cassette: units (one lite each unless given). */
  units?: number;
  lites?: number;
}

export interface StationTime {
  key: 'sr' | 'cut' | 'route' | 'assembly' | 'vinyl' | 'glaze';
  operation: string;
  workCenter: string;
  workers: number;
  base: number;
  minutes: number;
  formula: string;
}

const withCushion = (minutes: number) => Math.ceil(minutes * 1.2);

export function stationTimes(input: TimeInputs): StationTime[] {
  // Door unit progress is tracked individually in the Doors tab; no door labor standard was supplied.
  if (input.kind === 'door') return [];
  const times: StationTime[] = [{
    key: 'sr', operation: 'Complete Take Off', workCenter: 'Shipping and Receiving',
    workers: 2, base: 120, minutes: 120, formula: 'Flat 120 min, no cushion',
  }];
  if (input.kind === 'cassette') {
    // Cassette (set 10/28/2026): cut at the CW rate, assemble 10 min per joint (4 per unit), glaze 60 min per lite.
    const units = input.units ?? 0, joints = input.joints || units * 4, lites = input.lites ?? units;
    const cut = input.stockLengths * 9, asm = joints * 10, glaze = lites * 60;
    times.push(
      { key: 'cut', operation: 'Cut Cassette Material', workCenter: 'Rhino 1350', workers: 2, base: cut, minutes: withCushion(cut), formula: `${input.stockLengths} stock lengths Ã— 9 min + 20%` },
      { key: 'assembly', operation: 'Assemble Cassette', workCenter: 'Specialty', workers: 4, base: asm, minutes: withCushion(asm), formula: `${joints} joints Ã— 10 min + 20%` },
      { key: 'glaze', operation: 'Glaze Cassette', workCenter: 'Pre Glazed Systems', workers: 2, base: glaze, minutes: withCushion(glaze), formula: `${lites} lites Ã— 60 min + 20%` },
    );
    return times;
  }
  const cutRate = input.kind === 'curtainwall' ? 9 : 6;
  const cutBase = input.stockLengths * cutRate;
  times.push({
    key: 'cut',
    operation: input.kind === 'curtainwall' ? 'Cut Curtain Wall Material' : input.kind === 'pbfc' ? 'Cut Pressure Bar & Face Cap' : 'Cut Storefront',
    workCenter: 'Rhino 1350', workers: 2, base: cutBase, minutes: withCushion(cutBase),
    formula: `${input.stockLengths} stock lengths Ã— ${cutRate} min + 20%`,
  });
  if (input.kind === 'curtainwall') {
    const routeBase = input.horizontals * 5;
    times.push({
      key: 'route', operation: 'End Mill', workCenter: 'Rhino 1350', workers: 2,
      base: routeBase, minutes: withCushion(routeBase),
      formula: `${input.horizontals} horizontals Ã— 5 min + 20%`,
    });
  }
  if (input.kind !== 'pbfc') {
    const jointRate = input.kind === 'curtainwall' ? 20 : input.kind === 'frontset' ? 12 : 10;
    const assemblyBase = input.joints * jointRate;
    times.push({
      key: 'assembly',
      operation: input.kind === 'curtainwall' ? 'Assemble Curtain Wall' : 'Assemble Storefronts',
      workCenter: 'Assembly Team 1', workers: 4, base: assemblyBase, minutes: withCushion(assemblyBase),
      formula: `${input.joints} joints Ã— ${jointRate} min + 20%`,
    });
  } else {
    const vinylBase = (input.vinylFeet ?? 0) * 0.5;
    times.push({
      key: 'vinyl', operation: 'Vinyl & Bundling', workCenter: 'Specialty', workers: 2,
      base: vinylBase, minutes: withCushion(vinylBase),
      formula: `${input.vinylFeet ?? 0} lf of vinyl Ã— 0.5 min + 20%`,
    });
  }
  return times;
}

export function fmtMinutes(minutes: number) {
  if (minutes <= 0) return '0m';
  const hours = Math.floor(minutes / 60);
  const remainder = Math.round(minutes % 60);
  return hours ? (remainder ? `${hours}h ${remainder}m` : `${hours}h`) : `${remainder}m`;
}
