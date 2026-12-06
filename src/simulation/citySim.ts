import {
  ACHIEVEMENTS_LIST,
  BATTLE_DOCTRINES,
  BUILDING_CATALOG,
  CITY_REGIONS,
  INITIAL_DISTRICTS,
  INITIAL_FOREIGN_NATIONS,
  INITIAL_OFFICERS,
  MISSIONS_LIST,
  SERVICE_LABELS,
  computeCityLevel,
  generateTerrainMapForBiome,
  getLevelMultiplier,
} from '../data/catalog';
import {
  BattlePlanInput,
  BiomeId,
  CityRegionData,
  CitySaveState,
  DistrictZone,
  EconomySnapshot,
  ForeignNationState,
  GRID_SIZE,
  LocalBattleLog,
  MilitaryEmpireState,
  MissionDef,
  PlacedStructure,
  ServiceKey,
  ServiceStatus,
  TerrainType,
} from '../types/game';

export const SAVE_STORAGE_KEY = 'city_empire_3d_save_v2';

function makeStarterStructures(cityId: string): PlacedStructure[] {
  const now = Date.now();
  if (cityId === 'capital_valley') {
    // Rich starter crossroads with 2 starter houses, a park, and road strip so traffic & citizens move right away!
    return [
      { uid: 'st_r1', typeId: 'avenue', gx: 11, gz: 17, rotation: 0, level: 1, constructing: false, buildProgress: 1, buildDuration: 0, createdAt: now },
      { uid: 'st_r2', typeId: 'avenue', gx: 11, gz: 16, rotation: 0, level: 1, constructing: false, buildProgress: 1, buildDuration: 0, createdAt: now },
      { uid: 'st_r3', typeId: 'avenue', gx: 11, gz: 15, rotation: 0, level: 1, constructing: false, buildProgress: 1, buildDuration: 0, createdAt: now },
      { uid: 'st_r4', typeId: 'street', gx: 12, gz: 15, rotation: 0, level: 1, constructing: false, buildProgress: 1, buildDuration: 0, createdAt: now },
      { uid: 'st_h1', typeId: 'house', gx: 10, gz: 15, rotation: 1, level: 1, constructing: false, buildProgress: 1, buildDuration: 0, createdAt: now },
      { uid: 'st_p1', typeId: 'park', gx: 10, gz: 16, rotation: 0, level: 1, constructing: false, buildProgress: 1, buildDuration: 0, createdAt: now },
    ];
  }
  return [
    { uid: `${cityId}_r1`, typeId: 'avenue', gx: 11, gz: 17, rotation: 0, level: 1, constructing: false, buildProgress: 1, buildDuration: 0, createdAt: now },
    { uid: `${cityId}_r2`, typeId: 'avenue', gx: 11, gz: 16, rotation: 0, level: 1, constructing: false, buildProgress: 1, buildDuration: 0, createdAt: now },
  ];
}

export function createInitialMilitaryState(): MilitaryEmpireState {
  return {
    arsenal: {
      troops: 60,
      tanks: 4,
      jets: 2,
      warships: 1,
      missiles: 2,
      armsStock: 90,
    },
    officers: INITIAL_OFFICERS.map((o) => ({ ...o })),
    nations: INITIAL_FOREIGN_NATIONS.map((n) => ({ ...n })),
    aggressionScore: 12,
    victoryPoints: 0,
    allianceId: '',
    allianceTag: '',
    allianceName: '',
    battleLogs: [],
    lastEnemyActionAt: Date.now(),
  };
}

export function createInitialSaveState(): CitySaveState {
  const cities: Record<string, CityRegionData> = {};
  CITY_REGIONS.forEach((reg) => {
    cities[reg.id] = {
      id: reg.id,
      nameAr: reg.nameAr,
      biome: reg.biome,
      structures: makeStarterStructures(reg.id),
      unlockedDistrictIds: ['core'],
    };
  });

  return {
    version: 3,
    empireName: 'إمبراطورية الأمل',
    started: false,
    activeCityId: 'capital_valley',
    unlockedCityIds: ['capital_valley'],
    cities,
    money: 9500,
    gems: 45,
    keys: 2,
    xp: 0,
    cityLevel: 1,
    population: 0,
    happiness: 84,
    timeOfDay: 11.0,
    claimedMissionIds: [],
    claimedAchievementIds: [],
    purchasedShopIds: [],
    cargoCooldownUntil: 0,
    settings: {
      muted: false,
      simSpeed: 1,
      timeMode: 'auto',
      weather: 'clear',
      autoWeather: true,
      taxRate: 9,
      vehicleSkin: 'classic',
    },
    military: createInitialMilitaryState(),
  };
}

export function loadSavedCity(): CitySaveState {
  const fallback = createInitialSaveState();
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CitySaveState>;
    if (!parsed || !parsed.cities || !parsed.activeCityId) return fallback;
    const baseMil = fallback.military;
    const mil = parsed.military;
    return {
      ...fallback,
      ...parsed,
      settings: { ...fallback.settings, ...(parsed.settings || {}) },
      military: mil
        ? {
            ...baseMil,
            ...mil,
            arsenal: { ...baseMil.arsenal, ...(mil.arsenal || {}) },
            officers: Array.isArray(mil.officers) && mil.officers.length > 0 ? mil.officers : baseMil.officers,
            nations: Array.isArray(mil.nations) && mil.nations.length > 0 ? mil.nations : baseMil.nations,
            battleLogs: Array.isArray(mil.battleLogs) ? mil.battleLogs : [],
          }
        : baseMil,
    };
  } catch {
    return fallback;
  }
}

export function saveCityToStorage(state: CitySaveState) {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota
  }
}

export function getActiveCity(state: CitySaveState): CityRegionData {
  return state.cities[state.activeCityId] || Object.values(state.cities)[0];
}

const TERRAIN_CACHE = new Map<BiomeId, TerrainType[][]>();
export function getTerrainForBiome(biome: BiomeId): TerrainType[][] {
  if (!TERRAIN_CACHE.has(biome)) {
    TERRAIN_CACHE.set(biome, generateTerrainMapForBiome(biome));
  }
  return TERRAIN_CACHE.get(biome)!;
}

export function getDistrictsState(unlockedIds: string[]): DistrictZone[] {
  return INITIAL_DISTRICTS.map((d) => ({
    ...d,
    unlocked: unlockedIds.includes(d.id),
  }));
}

export function isTileUnlocked(gx: number, gz: number, unlockedIds: string[]): boolean {
  if (gx < 0 || gz < 0 || gx >= GRID_SIZE || gz >= GRID_SIZE) return false;
  for (const d of INITIAL_DISTRICTS) {
    if (unlockedIds.includes(d.id) && gx >= d.minX && gx <= d.maxX && gz >= d.minZ && gz <= d.maxZ) {
      return true;
    }
  }
  return false;
}

export function canPlaceOnTile(
  typeId: PlacedStructure['typeId'],
  gx: number,
  gz: number,
  structures: PlacedStructure[],
  unlockedIds: string[],
  terrainMap: TerrainType[][],
  ignoreUid?: string,
): { ok: boolean; reason?: string } {
  if (gx < 0 || gz < 0 || gx >= GRID_SIZE || gz >= GRID_SIZE) {
    return { ok: false, reason: 'خارج حدود الخريطة' };
  }
  if (!isTileUnlocked(gx, gz, unlockedIds)) {
    return { ok: false, reason: 'منطقة مغلقة · اشترِها من الخريطة' };
  }
  const terrain = terrainMap[gz][gx];
  const def = BUILDING_CATALOG[typeId];
  if (!def.allowedTerrains.includes(terrain)) {
    if (terrain === 'river' && typeId !== 'bridge' && typeId !== 'monorail') {
      return { ok: false, reason: 'نهر · يتطلب جسراً نهرياً أو قطاراً معلقاً' };
    }
    if (terrain === 'mountain' && typeId !== 'tunnel' && typeId !== 'internet' && typeId !== 'wind_farm') {
      return { ok: false, reason: 'جبل · مناسب للأنفاق أو توربينات الرياح' };
    }
    if (terrain === 'water' && typeId !== 'bridge') {
      return { ok: false, reason: 'مياه عميقة · يتطلب جسراً' };
    }
    return { ok: false, reason: 'التضاريس غير مناسبة لهذا المبنى' };
  }

  const occupied = structures.find((s) => s.gx === gx && s.gz === gz && s.uid !== ignoreUid);
  if (occupied) {
    return { ok: false, reason: 'المربع مشغول بمبنى آخر' };
  }
  return { ok: true };
}

export function hasAdjacentRoad(gx: number, gz: number, structures: PlacedStructure[]): boolean {
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  return dirs.some(([dx, dz]) => {
    const s = structures.find((item) => item.gx === gx + dx && item.gz === gz + dz);
    return s ? Boolean(BUILDING_CATALOG[s.typeId].isRoad) : false;
  });
}

export interface CityMetricsSummary {
  population: number;
  jobs: number;
  happiness: number;
  services: ServiceStatus[];
  economy: EconomySnapshot;
  cityLevel: number;
  nextXp: number;
  currentLevelXp: number;
  counts: {
    houses: number;
    roads: number;
    commercial: number;
    factories: number;
    hospitals: number;
    schools: number;
    airports: number;
    parks: number;
    landmarks: number;
    maxBuildingLevel: number;
    totalBuildings: number;
    powerSupply: number;
    waterSupply: number;
  };
}

export function evaluateCityMetrics(state: CitySaveState): CityMetricsSummary {
  const activeCity = getActiveCity(state);
  const serviceSupply: Record<ServiceKey, number> = {
    power: 0,
    water: 0,
    sewage: 0,
    internet: 0,
    waste: 0,
    police: 0,
    fire: 0,
    health: 0,
    education: 0,
    transit: 0,
  };
  const serviceDemand: Record<ServiceKey, number> = {
    power: 0,
    water: 0,
    sewage: 0,
    internet: 0,
    waste: 0,
    police: 0,
    fire: 0,
    health: 0,
    education: 0,
    transit: 0,
  };

  let rawPop = 0;
  let jobs = 0;
  let taxIncome = 0;
  let commercialIncome = 0;
  let industrialIncome = 0;
  let tourismIncome = 0;
  let maintenanceCost = 0;
  let utilitiesCost = 0;
  let happinessBoost = 0;

  let houses = 0;
  let roads = 0;
  let commercial = 0;
  let factories = 0;
  let hospitals = 0;
  let schools = 0;
  let airports = 0;
  let parks = 0;
  let landmarks = 0;
  let maxBuildingLevel = 1;
  let totalBuildings = 0;

  // Evaluate active city's detailed metrics + passive income from other unlocked cities
  for (const s of activeCity.structures) {
    const def = BUILDING_CATALOG[s.typeId];
    if (def.isRoad) {
      roads++;
      maintenanceCost += def.maintenance;
      if (def.serviceSupply) {
        (Object.keys(def.serviceSupply) as ServiceKey[]).forEach((k) => {
          serviceSupply[k] += def.serviceSupply![k] || 0;
        });
      }
      continue;
    }

    if (s.constructing) continue;
    totalBuildings++;
    if (s.level > maxBuildingLevel) maxBuildingLevel = s.level;

    if (def.category === 'residential') houses++;
    if (def.category === 'commercial') commercial++;
    if (def.category === 'industrial') factories++;
    if (s.typeId === 'hospital') hospitals++;
    if (s.typeId === 'school') schools++;
    if (s.typeId === 'airport') airports++;
    if (s.typeId === 'park' || s.typeId === 'stadium' || s.typeId === 'ferris_wheel') parks++;
    if (
      s.typeId === 'stadium' ||
      s.typeId === 'ferris_wheel' ||
      s.typeId === 'heritage_palace' ||
      s.typeId === 'space_center' ||
      s.typeId === 'empire_tower'
    ) {
      landmarks++;
    }

    const mult = getLevelMultiplier(s.level);
    const roadConnected = hasAdjacentRoad(s.gx, s.gz, activeCity.structures);
    const connFactor = roadConnected ? 1 : 0.45;

    rawPop += Math.round(def.basePopulation * mult * connFactor);
    jobs += Math.round(def.baseJobs * mult);
    happinessBoost += def.happinessBonus * (1 + (s.level - 1) * 0.25);

    if (def.category === 'residential') {
      taxIncome += def.baseIncome * mult * (state.settings.taxRate / 9) * connFactor;
    } else if (def.category === 'commercial') {
      commercialIncome += def.baseIncome * mult * connFactor;
    } else if (def.category === 'industrial') {
      industrialIncome += def.baseIncome * mult * connFactor;
    } else if (def.category === 'special' || s.typeId === 'airport' || s.typeId === 'stadium' || s.typeId === 'space_center' || s.typeId === 'heritage_palace' || s.typeId === 'ferris_wheel') {
      tourismIncome += def.baseIncome * mult;
    } else {
      commercialIncome += def.baseIncome * mult;
    }

    if (def.category === 'services') {
      utilitiesCost += def.maintenance * (1 + (s.level - 1) * 0.3);
    } else {
      maintenanceCost += def.maintenance * (1 + (s.level - 1) * 0.25);
    }

    if (def.serviceDemand) {
      (Object.keys(def.serviceDemand) as ServiceKey[]).forEach((k) => {
        serviceDemand[k] += Math.round((def.serviceDemand![k] || 0) * (1 + (s.level - 1) * 0.35));
      });
    }
    if (def.serviceSupply) {
      (Object.keys(def.serviceSupply) as ServiceKey[]).forEach((k) => {
        serviceSupply[k] += Math.round((def.serviceSupply![k] || 0) * mult);
      });
    }
  }

  // Add passive income from other unlocked cities in the Empire
  for (const city of Object.values(state.cities)) {
    if (city.id === activeCity.id) continue;
    for (const s of city.structures) {
      if (s.constructing) continue;
      const def = BUILDING_CATALOG[s.typeId];
      if (!def.isRoad) {
        const mult = getLevelMultiplier(s.level);
        tourismIncome += def.baseIncome * mult * 0.6;
        rawPop += Math.round(def.basePopulation * mult * 0.6);
      }
    }
  }

  // International Trade Pacts & Economy Officer Bonus
  const tradePactsCount = state.military?.nations?.filter((n) => n.tradePact && n.status !== 'war').length || 0;
  const econOfficerBonus =
    state.military?.officers?.reduce(
      (acc, off) =>
        off.recruited && off.assignedRole === 'economy'
          ? acc + (off.specialty === 'economy' ? off.bonusPct : off.bonusPct * 0.5)
          : acc,
      0,
    ) || 0;
  commercialIncome += tradePactsCount * 45;
  commercialIncome *= 1 + econOfficerBonus / 100;

  const services: ServiceStatus[] = (Object.keys(SERVICE_LABELS) as ServiceKey[]).map((key) => {
    const sup = serviceSupply[key];
    const dem = serviceDemand[key];
    const ratio = dem === 0 ? 1 : Math.min(1.5, sup / dem);
    return {
      key,
      labelAr: SERVICE_LABELS[key],
      supply: sup,
      demand: dem,
      ratio,
    };
  });

  let deficitPenalty = 0;
  services.forEach((sv) => {
    if (sv.demand > 0 && sv.ratio < 1) {
      const shortfall = 1 - sv.ratio;
      const weight = sv.key === 'power' || sv.key === 'water' ? 20 : 11;
      deficitPenalty += shortfall * weight;
    }
  });

  const taxDelta = (9 - state.settings.taxRate) * 1.8;
  const baseHappiness = 75 + Math.min(25, happinessBoost * 0.65) + taxDelta - deficitPenalty;
  const happiness = Math.max(15, Math.min(100, Math.round(baseHappiness)));

  const population = Math.round(rawPop * (0.65 + (happiness / 100) * 0.5));
  const economyFactor = 0.7 + (happiness / 100) * 0.45;

  const totalIncome = Math.round((taxIncome + commercialIncome + industrialIncome + tourismIncome) * economyFactor);
  const totalExpense = Math.round(maintenanceCost + utilitiesCost);
  const netPerTick = totalIncome - totalExpense;
  const landValueAvg = Math.round(130 + parks * 40 + schools * 45 + hospitals * 50 + landmarks * 80 + maxBuildingLevel * 50);

  const lvlInfo = computeCityLevel(state.xp);

  return {
    population,
    jobs,
    happiness,
    services,
    economy: {
      taxIncome: Math.round(taxIncome * economyFactor),
      commercialIncome: Math.round(commercialIncome * economyFactor),
      industrialIncome: Math.round(industrialIncome * economyFactor),
      tourismIncome: Math.round(tourismIncome * economyFactor),
      totalIncome,
      maintenanceCost: Math.round(maintenanceCost),
      utilitiesCost: Math.round(utilitiesCost),
      totalExpense,
      netPerTick,
      landValueAvg,
    },
    cityLevel: lvlInfo.level,
    nextXp: lvlInfo.nextXp,
    currentLevelXp: lvlInfo.currentLevelXp,
    counts: {
      houses,
      roads,
      commercial,
      factories,
      hospitals,
      schools,
      airports,
      parks,
      landmarks,
      maxBuildingLevel,
      totalBuildings,
      powerSupply: serviceSupply.power,
      waterSupply: serviceSupply.water,
    },
  };
}

export function isMissionUnlocked(mission: MissionDef, claimedMissionIds: string[]): boolean {
  if (!mission.prerequisiteId) return true;
  return claimedMissionIds.includes(mission.prerequisiteId);
}

export function getMissionProgress(
  metric: MissionDef['metric'] | (typeof ACHIEVEMENTS_LIST)[number]['metric'],
  summary: CityMetricsSummary,
  unlockedDistrictsCount: number,
  unlockedCitiesCount: number,
): number {
  switch (metric) {
    case 'population':
      return summary.population;
    case 'houses':
      return summary.counts.houses;
    case 'roads':
      return summary.counts.roads;
    case 'commercial':
      return summary.counts.commercial;
    case 'factories':
      return summary.counts.factories;
    case 'powerSupply':
      return summary.counts.powerSupply;
    case 'waterSupply':
      return summary.counts.waterSupply;
    case 'hospitals':
      return summary.counts.hospitals;
    case 'schools':
      return summary.counts.schools;
    case 'airports':
      return summary.counts.airports;
    case 'parks':
      return summary.counts.parks;
    case 'landmarks':
      return summary.counts.landmarks;
    case 'maxBuildingLevel':
      return summary.counts.maxBuildingLevel;
    case 'netIncome':
      return summary.economy.netPerTick;
    case 'districts':
      return unlockedDistrictsCount;
    case 'unlockedCities':
      return unlockedCitiesCount;
    case 'totalBuildings':
      return summary.counts.totalBuildings;
    case 'happiness':
      return summary.happiness;
    default:
      return 0;
  }
}

export interface MilitaryFacilitySummary {
  hqLevel: number;
  barracksCount: number;
  airBaseCount: number;
  navalBaseCount: number;
  siloCount: number;
  radarCount: number;
  maxTroops: number;
  maxTanks: number;
  maxJets: number;
  maxWarships: number;
  maxMissiles: number;
  defenseRating: number;
  roleBonuses: Record<'ground' | 'air' | 'navy' | 'defense' | 'diplomacy' | 'economy', number>;
}

export function getMilitaryFacilitySummary(state: CitySaveState): MilitaryFacilitySummary {
  let hqLevel = 0;
  let barracksCount = 0;
  let airBaseCount = 0;
  let navalBaseCount = 0;
  let siloCount = 0;
  let radarCount = 0;

  for (const city of Object.values(state.cities)) {
    for (const s of city.structures) {
      if (s.constructing) continue;
      if (s.typeId === 'military_hq') hqLevel += s.level;
      if (s.typeId === 'barracks') barracksCount += s.level;
      if (s.typeId === 'air_base') airBaseCount += s.level;
      if (s.typeId === 'naval_base') navalBaseCount += s.level;
      if (s.typeId === 'missile_silo') siloCount += s.level;
      if (s.typeId === 'radar_defense') radarCount += s.level;
    }
  }

  const roleBonuses: Record<'ground' | 'air' | 'navy' | 'defense' | 'diplomacy' | 'economy', number> = {
    ground: 0,
    air: 0,
    navy: 0,
    defense: 0,
    diplomacy: 0,
    economy: 0,
  };

  for (const off of state.military.officers) {
    if (!off.recruited || off.assignedRole === 'unassigned') continue;
    const matchMult = off.assignedRole === off.specialty ? 1 : 0.5;
    roleBonuses[off.assignedRole] += Math.round(off.bonusPct * matchMult);
  }

  const defenseRating =
    radarCount * 45 + hqLevel * 30 + Math.round((roleBonuses.defense / 100) * 120);

  return {
    hqLevel,
    barracksCount,
    airBaseCount,
    navalBaseCount,
    siloCount,
    radarCount,
    maxTroops: 80 + barracksCount * 120 + hqLevel * 40,
    maxTanks: 6 + barracksCount * 12 + hqLevel * 4,
    maxJets: 3 + airBaseCount * 8 + hqLevel * 2,
    maxWarships: 2 + navalBaseCount * 6 + hqLevel * 2,
    maxMissiles: 3 + siloCount * 6 + hqLevel * 2,
    defenseRating,
    roleBonuses,
  };
}

export function computeMilitaryPower(state: CitySaveState): number {
  const fac = getMilitaryFacilitySummary(state);
  const a = state.military.arsenal;
  const raw =
    a.troops * 2 +
    a.tanks * 18 +
    a.jets * 38 +
    a.warships * 55 +
    a.missiles * 70 +
    a.armsStock * 0.3 +
    fac.defenseRating;
  const officerAvg =
    1 +
    (fac.roleBonuses.ground + fac.roleBonuses.air + fac.roleBonuses.navy + fac.roleBonuses.defense) /
      350;
  return Math.round(raw * officerAvg);
}

export interface BattlePlanPreview {
  attackPower: number;
  defensePower: number;
  alliedSupportPower: number;
  winProbability: number;
  expectedLootCoins: number;
  expectedCasualtyRate: number;
  warnings: string[];
}

export function previewBattlePlan(state: CitySaveState, plan: BattlePlanInput): BattlePlanPreview {
  const fac = getMilitaryFacilitySummary(state);
  const doc = BATTLE_DOCTRINES.find((d) => d.id === plan.doctrine) || BATTLE_DOCTRINES[0];

  const groundBonus = 1 + fac.roleBonuses.ground / 100;
  const airBonus = 1 + fac.roleBonuses.air / 100;
  const navyBonus = 1 + fac.roleBonuses.navy / 100;
  const defBonus = 1 + fac.roleBonuses.defense / 100;

  const groundScore =
    (plan.troops * 2.2 * doc.troopsMult + plan.tanks * 22 * doc.tanksMult) * groundBonus;
  const airScore = plan.jets * 45 * doc.jetsMult * airBonus;
  const navyScore = plan.warships * 62 * doc.warshipsMult * navyBonus;
  const missileScore = plan.missiles * 78 * doc.missilesMult * defBonus;

  let alliedSupportPower = 0;
  if (plan.callAllies) {
    state.military.nations.forEach((n) => {
      if (n.militaryAlliance && n.id !== plan.targetId && !n.conquered) {
        alliedSupportPower += Math.round((n.armyPower + n.airPower + n.navyPower) * 0.28);
      }
    });
  }

  const armsNeeded =
    Math.ceil(plan.troops * 0.25) + plan.tanks * 2 + plan.jets * 3 + plan.warships * 4;
  const supplyRatio =
    armsNeeded <= 0 ? 1 : Math.min(1.05, Math.max(0.45, state.military.arsenal.armsStock / armsNeeded));

  const attackPower = Math.round(
    (groundScore + airScore + navyScore + missileScore) * supplyRatio + alliedSupportPower,
  );
  const defensePower = Math.max(60, Math.round(plan.targetPower + plan.targetDefense * 45));

  const ratio = attackPower / Math.max(1, defensePower);
  const winProbability = Math.max(5, Math.min(97, Math.round((ratio / (ratio + 0.92)) * 100)));

  const warnings: string[] = [];
  if (plan.troops + plan.tanks + plan.jets + plan.warships + plan.missiles === 0) {
    warnings.push('يجب تحديد عدد القوات أو الطائرات أو السفن قبل تنفيذ الهجوم');
  }
  if (fac.hqLevel === 0) {
    warnings.push('بناء مقر القيادة العسكرية العليا يرفع كفاءة الخطط الحربية');
  }
  if (supplyRatio < 0.85) {
    warnings.push('مخزون الذخيرة والأسلحة منخفض بالنسبة لحجم القوة المرسلة');
  }
  if (plan.doctrine === 'air_blitz' && plan.jets === 0) {
    warnings.push('الخطة الجوية تتطلب إرسال طائرات مقاتلة لتحقيق التفوق');
  }
  if (plan.doctrine === 'naval_blockade' && plan.warships === 0) {
    warnings.push('الحصار البحري يتطلب إرسال سفن حربية');
  }

  return {
    attackPower,
    defensePower,
    alliedSupportPower,
    winProbability,
    expectedLootCoins: Math.round((320 + defensePower * 1.45) * doc.lootMult),
    expectedCasualtyRate: Math.round(doc.casualtyFactor * (winProbability > 60 ? 0.7 : 1.35) * 100),
    warnings,
  };
}

export function executeBattlePlan(
  state: CitySaveState,
  plan: BattlePlanInput,
): {
  nextState: CitySaveState;
  outcome: 'victory' | 'defeat' | 'stalemate';
  lootCoins: number;
  lootGems: number;
  casualtiesSummary: string;
  winProb: number;
  doctrineLabel: string;
} {
  const prev = previewBattlePlan(state, plan);
  const doc = BATTLE_DOCTRINES.find((d) => d.id === plan.doctrine) || BATTLE_DOCTRINES[0];

  // Deterministic-weighted roll around winProbability so planning heavily matters
  const roll = Math.random() * 100;
  let outcome: 'victory' | 'defeat' | 'stalemate' = 'stalemate';
  if (roll <= prev.winProbability) outcome = 'victory';
  else if (roll <= prev.winProbability + 14) outcome = 'stalemate';
  else outcome = 'defeat';

  const lossScale = outcome === 'victory' ? 0.55 : outcome === 'stalemate' ? 0.9 : 1.35;
  const lostTroops = Math.min(plan.troops, Math.round(plan.troops * doc.casualtyFactor * lossScale));
  const lostTanks = Math.min(plan.tanks, Math.floor(plan.tanks * doc.casualtyFactor * 0.65 * lossScale));
  const lostJets = Math.min(plan.jets, Math.floor(plan.jets * doc.casualtyFactor * 0.5 * lossScale));
  const lostWarships = Math.min(
    plan.warships,
    Math.floor(plan.warships * doc.casualtyFactor * 0.45 * lossScale),
  );
  const usedMissiles = plan.missiles;
  const usedArms = Math.min(
    state.military.arsenal.armsStock,
    Math.ceil(plan.troops * 0.25) + plan.tanks * 2 + plan.jets * 3 + plan.warships * 4,
  );

  const lootCoins =
    outcome === 'victory'
      ? prev.expectedLootCoins
      : outcome === 'stalemate'
        ? Math.round(prev.expectedLootCoins * 0.35)
        : 0;
  const lootGems = outcome === 'victory' ? Math.max(2, Math.round(prev.defensePower / 240)) : 0;
  const lootKeys = outcome === 'victory' && prev.defensePower >= 450 ? 1 : 0;

  const casualtiesSummary = `خسائر: ${lostTroops} جندي، ${lostTanks} دبابة، ${lostJets} مقاتلة، ${lostWarships} سفينة، ${usedMissiles} صاروخ`;

  const updatedNations: ForeignNationState[] = state.military.nations.map((n) => {
    if (n.id === plan.targetId) {
      const dmgFactor = outcome === 'victory' ? 0.68 : outcome === 'stalemate' ? 0.85 : 0.94;
      return {
        ...n,
        relation: Math.max(-100, n.relation - 45),
        status: 'war',
        tradePact: false,
        nonAggression: false,
        militaryAlliance: false,
        armyPower: Math.max(40, Math.round(n.armyPower * dmgFactor)),
        airPower: Math.max(30, Math.round(n.airPower * dmgFactor)),
        navyPower: Math.max(25, Math.round(n.navyPower * dmgFactor)),
        conquered: outcome === 'victory' && n.armyPower < 140 ? true : n.conquered,
      };
    }
    // Global diplomatic ripple: allies stay happy, peaceful nations worry about aggression
    if (n.militaryAlliance) return n;
    return {
      ...n,
      relation: Math.max(-100, n.relation - (plan.doctrine === 'covert_strike' ? 3 : 8)),
    };
  });

  const newLog: LocalBattleLog = {
    id: `bat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    targetName: plan.targetName,
    doctrineLabel: doc.nameAr,
    outcome,
    winProb: prev.winProbability,
    lootCoins,
    lootGems,
    casualtiesSummary,
    timestamp: Date.now(),
  };

  const nextState: CitySaveState = {
    ...state,
    money: state.money + lootCoins,
    gems: state.gems + lootGems,
    keys: state.keys + lootKeys,
    xp: state.xp + (outcome === 'victory' ? 140 : outcome === 'stalemate' ? 55 : 25),
    military: {
      ...state.military,
      arsenal: {
        troops: Math.max(0, state.military.arsenal.troops - lostTroops),
        tanks: Math.max(0, state.military.arsenal.tanks - lostTanks),
        jets: Math.max(0, state.military.arsenal.jets - lostJets),
        warships: Math.max(0, state.military.arsenal.warships - lostWarships),
        missiles: Math.max(0, state.military.arsenal.missiles - usedMissiles),
        armsStock: Math.max(0, state.military.arsenal.armsStock - usedArms),
      },
      nations: updatedNations,
      aggressionScore: Math.min(
        100,
        state.military.aggressionScore + (plan.doctrine === 'covert_strike' ? 5 : 12),
      ),
      victoryPoints: state.military.victoryPoints + (outcome === 'victory' ? 100 : 15),
      battleLogs: [newLog, ...state.military.battleLogs].slice(0, 20),
    },
  };

  return {
    nextState,
    outcome,
    lootCoins,
    lootGems,
    casualtiesSummary,
    winProb: prev.winProbability,
    doctrineLabel: doc.nameAr,
  };
}

export type DiplomaticActionKind =
  | 'trade_pact'
  | 'non_aggression'
  | 'military_alliance'
  | 'economic_aid'
  | 'sanctions'
  | 'espionage'
  | 'peace_treaty'
  | 'declare_war';

export function performDiplomaticAction(
  state: CitySaveState,
  nationId: string,
  action: DiplomaticActionKind,
): { nextState: CitySaveState; message: string; ok: boolean } {
  const nation = state.military.nations.find((n) => n.id === nationId);
  if (!nation) return { nextState: state, message: 'الدولة غير موجودة', ok: false };

  const fac = getMilitaryFacilitySummary(state);
  const diploBonus = fac.roleBonuses.diplomacy;

  let nextMoney = state.money;
  let nextAggression = state.military.aggressionScore;
  let updated = { ...nation };
  let message = '';

  if (action === 'economic_aid') {
    const cost = 450;
    if (state.money < cost) {
      return { nextState: state, message: `تحتاج إلى ${cost} عملة لتقديم منحة دبلوماسية`, ok: false };
    }
    nextMoney -= cost;
    updated.relation = Math.min(100, updated.relation + 22 + Math.round(diploBonus * 0.4));
    nextAggression = Math.max(0, nextAggression - 6);
    if (updated.status === 'tense' && updated.relation >= 0) updated.status = 'neutral';
    message = `تم إرسال حزمة دعم اقتصادي إلى ${nation.nameAr} وتحسّنت العلاقات`;
  } else if (action === 'trade_pact') {
    if (updated.status === 'war') {
      return { nextState: state, message: 'يجب عقد معاهدة سلام أولاً قبل توقيع اتفاقية التجارة', ok: false };
    }
    if (updated.relation + diploBonus * 0.5 < -10) {
      return { nextState: state, message: 'العلاقات متوترة جداً — حسّن العلاقة بالمنح أولاً', ok: false };
    }
    updated.tradePact = true;
    updated.relation = Math.min(100, updated.relation + 15);
    if (updated.status === 'neutral' || updated.status === 'tense') updated.status = 'trade';
    nextMoney += 350;
    message = `تم توقيع اتفاقية تجارية مع ${nation.nameAr} (+٣٥٠ عملة فورية وزيادة الدخل)`;
  } else if (action === 'non_aggression') {
    if (updated.status === 'war') {
      return { nextState: state, message: 'لا يمكن توقيع عدم الاعتداء أثناء الحرب', ok: false };
    }
    updated.nonAggression = true;
    updated.relation = Math.min(100, updated.relation + 12);
    nextAggression = Math.max(0, nextAggression - 5);
    message = `تم توقيع ميثاق عدم اعتداء مع ${nation.nameAr}`;
  } else if (action === 'military_alliance') {
    if (updated.status === 'war' || updated.relation + diploBonus < 30) {
      return {
        nextState: state,
        message: 'التحالف العسكري يتطلب علاقة إيجابية (+٣٠) أو تعيين وزير خارجية',
        ok: false,
      };
    }
    updated.militaryAlliance = true;
    updated.nonAggression = true;
    updated.tradePact = true;
    updated.status = 'allied';
    updated.relation = Math.min(100, updated.relation + 20);
    message = `تم توقيع تحالف عسكري استراتيجي مع ${nation.nameAr}! ستساندك في المعارك`;
  } else if (action === 'peace_treaty') {
    const cost = 600;
    if (state.money < cost) {
      return { nextState: state, message: `معاهدة السلام تتطلب تعويضاً بقيمة ${cost} عملة`, ok: false };
    }
    nextMoney -= cost;
    updated.status = 'neutral';
    updated.relation = Math.max(-5, updated.relation + 35 + Math.round(diploBonus * 0.5));
    nextAggression = Math.max(0, nextAggression - 12);
    message = `تم توقيع معاهدة سلام رسمية وإنهاء الحرب مع ${nation.nameAr}`;
  } else if (action === 'sanctions') {
    updated.tradePact = false;
    updated.militaryAlliance = false;
    updated.economyPower = Math.max(25, updated.economyPower - 14);
    updated.relation = Math.max(-100, updated.relation - 25);
    updated.status = updated.relation <= -35 ? 'war' : 'tense';
    nextAggression = Math.min(100, nextAggression + 5);
    message = `تم فرض عقوبات اقتصادية صارمة على ${nation.nameAr}`;
  } else if (action === 'espionage') {
    const cost = 350;
    if (state.money < cost) {
      return { nextState: state, message: `العملية الاستخباراتية تتطلب ${cost} عملة`, ok: false };
    }
    nextMoney -= cost;
    updated.defenseLevel = Math.max(1, updated.defenseLevel - 1);
    updated.armyPower = Math.max(40, Math.round(updated.armyPower * 0.88));
    updated.relation = Math.max(-100, updated.relation - 16);
    message = `نجحت الاستخبارات في إضعاف دفاعات ${nation.nameAr} بنسبة ١٢٪!`;
  } else if (action === 'declare_war') {
    updated.status = 'war';
    updated.tradePact = false;
    updated.nonAggression = false;
    updated.militaryAlliance = false;
    updated.relation = -90;
    nextAggression = Math.min(100, nextAggression + 15);
    message = `تم إعلان الحرب الرسمية على ${nation.nameAr}! جهّز خطة الهجوم في غرفة الحرب`;
  }

  const nextState: CitySaveState = {
    ...state,
    money: nextMoney,
    xp: state.xp + 25,
    military: {
      ...state.military,
      aggressionScore: nextAggression,
      nations: state.military.nations.map((n) => (n.id === nationId ? updated : n)),
    },
  };

  return { nextState, message, ok: true };
}

