export const GRID_SIZE = 24;
export const TILE_SIZE = 4;

export type TerrainType = 'grass' | 'forest' | 'river' | 'water' | 'beach' | 'mountain' | 'snow' | 'sand';

export type BiomeId = 'valley' | 'tropical' | 'arctic' | 'desert';

export type BuildingCategory =
  | 'roads'
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'services'
  | 'parks'
  | 'military'
  | 'special';

export type RoadVariant =
  | 'street'
  | 'avenue'
  | 'highway'
  | 'bridge'
  | 'tunnel'
  | 'parking'
  | 'monorail';

export type BuildingTypeId =
  | RoadVariant
  | 'house'
  | 'villa'
  | 'apartment'
  | 'res_skyscraper'
  | 'twin_towers'
  | 'cafe'
  | 'market'
  | 'hotel'
  | 'grand_mall'
  | 'factory_light'
  | 'factory_tech'
  | 'seaport'
  | 'power'
  | 'wind_farm'
  | 'water_plant'
  | 'sewage'
  | 'internet'
  | 'waste'
  | 'police'
  | 'fire'
  | 'hospital'
  | 'school'
  | 'transit'
  | 'heliport'
  | 'airport'
  | 'park'
  | 'ferris_wheel'
  | 'stadium'
  | 'heritage_palace'
  | 'space_center'
  | 'empire_tower'
  | 'solar_nexus'
  | 'luxury_resort'
  | 'military_hq'
  | 'barracks'
  | 'air_base'
  | 'naval_base'
  | 'missile_silo'
  | 'radar_defense';

export type ServiceKey =
  | 'power'
  | 'water'
  | 'sewage'
  | 'internet'
  | 'waste'
  | 'police'
  | 'fire'
  | 'health'
  | 'education'
  | 'transit';

export interface BuildingDefinition {
  id: BuildingTypeId;
  nameAr: string;
  category: BuildingCategory;
  cost: number;
  gemCost?: number;
  keyCost?: number;
  maintenance: number;
  unlockLevel: number;
  maxLevel: number;
  buildTimeSec: number;
  baseIncome: number;
  basePopulation: number;
  baseJobs: number;
  happinessBonus: number;
  xpReward: number;
  allowedTerrains: TerrainType[];
  isRoad?: boolean;
  isShopExclusive?: boolean;
  serviceDemand?: Partial<Record<ServiceKey, number>>;
  serviceSupply?: Partial<Record<ServiceKey, number>>;
  descriptionAr: string;
  accentColor: string;
}

export interface PlacedStructure {
  uid: string;
  typeId: BuildingTypeId;
  gx: number;
  gz: number;
  rotation: number;
  level: number;
  constructing: boolean;
  buildProgress: number;
  buildDuration: number;
  createdAt: number;
}

export interface DistrictZone {
  id: string;
  nameAr: string;
  descriptionAr: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cost: number;
  unlockLevel: number;
  unlocked: boolean;
}

export type WeatherType = 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog' | 'storm';
export type TimeMode = 'auto' | 'sunrise' | 'day' | 'sunset' | 'night';

export type ActiveToolMode =
  | { kind: 'inspect' }
  | { kind: 'build'; typeId: BuildingTypeId; rotation: number }
  | { kind: 'move'; structureUid: string }
  | { kind: 'upgrade' }
  | { kind: 'demolish' };

export interface MissionDef {
  id: string;
  chapter: number;
  chapterTitleAr: string;
  prerequisiteId?: string;
  titleAr: string;
  descriptionAr: string;
  rewardCoins: number;
  rewardGems: number;
  rewardKeys: number;
  rewardXp: number;
  target: number;
  metric:
    | 'population'
    | 'houses'
    | 'roads'
    | 'commercial'
    | 'factories'
    | 'powerSupply'
    | 'waterSupply'
    | 'hospitals'
    | 'schools'
    | 'airports'
    | 'parks'
    | 'maxBuildingLevel'
    | 'netIncome'
    | 'districts'
    | 'unlockedCities'
    | 'happiness'
    | 'landmarks';
}

export interface AchievementDef {
  id: string;
  titleAr: string;
  descriptionAr: string;
  rewardGems: number;
  rewardKeys: number;
  target: number;
  metric: MissionDef['metric'] | 'totalBuildings';
}

export interface ShopItem {
  id: string;
  titleAr: string;
  subtitleAr: string;
  kind: 'building' | 'coins' | 'keys' | 'vehicle_pack';
  gemCost: number;
  buildingId?: BuildingTypeId;
  coinsGrant?: number;
  keysGrant?: number;
}

export interface ServiceStatus {
  key: ServiceKey;
  labelAr: string;
  supply: number;
  demand: number;
  ratio: number;
}

export interface EconomySnapshot {
  taxIncome: number;
  commercialIncome: number;
  industrialIncome: number;
  tourismIncome: number;
  totalIncome: number;
  maintenanceCost: number;
  utilitiesCost: number;
  totalExpense: number;
  netPerTick: number;
  landValueAvg: number;
}

export interface CitySettings {
  muted: boolean;
  simSpeed: 0 | 1 | 2 | 4;
  timeMode: TimeMode;
  weather: WeatherType;
  autoWeather: boolean;
  taxRate: number;
  vehicleSkin: 'classic' | 'luxury' | 'futuristic';
}

export interface CityRegionTemplate {
  id: string;
  nameAr: string;
  subtitleAr: string;
  biome: BiomeId;
  unlockLevel: number;
  unlockCost: number;
  unlockKeys: number;
  accentColor: string;
}

export interface CityRegionData {
  id: string;
  nameAr: string;
  biome: BiomeId;
  structures: PlacedStructure[];
  unlockedDistrictIds: string[];
}

export interface FloatingPopup {
  id: string;
  text: string;
  color: string;
  gx: number;
  gz: number;
  createdAt: number;
}

export type OfficerRole =
  | 'ground'
  | 'air'
  | 'navy'
  | 'defense'
  | 'diplomacy'
  | 'economy'
  | 'unassigned';

export interface OfficerProfile {
  id: string;
  nameAr: string;
  rankAr: string;
  specialty: Exclude<OfficerRole, 'unassigned'>;
  assignedRole: OfficerRole;
  bonusPct: number;
  hireCost: number;
  recruited: boolean;
}

export interface MilitaryArsenal {
  troops: number;
  tanks: number;
  jets: number;
  warships: number;
  missiles: number;
  armsStock: number;
}

export type DiplomaticStatus = 'allied' | 'trade' | 'neutral' | 'tense' | 'war';

export interface ForeignNationState {
  id: string;
  nameAr: string;
  leaderAr: string;
  ideologyAr: string;
  colorHex: string;
  economyPower: number;
  armyPower: number;
  airPower: number;
  navyPower: number;
  defenseLevel: number;
  relation: number;
  aggression: number;
  status: DiplomaticStatus;
  tradePact: boolean;
  nonAggression: boolean;
  militaryAlliance: boolean;
  conquered: boolean;
}

export type BattleDoctrineId =
  | 'combined_arms'
  | 'air_blitz'
  | 'naval_blockade'
  | 'missile_salvo'
  | 'covert_strike';

export interface BattlePlanInput {
  targetId: string;
  targetName: string;
  targetKind: 'nation' | 'player';
  targetPower: number;
  targetDefense: number;
  doctrine: BattleDoctrineId;
  troops: number;
  tanks: number;
  jets: number;
  warships: number;
  missiles: number;
  callAllies: boolean;
}

export interface LocalBattleLog {
  id: string;
  targetName: string;
  doctrineLabel: string;
  outcome: 'victory' | 'defeat' | 'stalemate';
  winProb: number;
  lootCoins: number;
  lootGems: number;
  casualtiesSummary: string;
  timestamp: number;
}

export interface MilitaryEmpireState {
  arsenal: MilitaryArsenal;
  officers: OfficerProfile[];
  nations: ForeignNationState[];
  aggressionScore: number;
  victoryPoints: number;
  allianceId: string;
  allianceTag: string;
  allianceName: string;
  battleLogs: LocalBattleLog[];
  lastEnemyActionAt: number;
}

export type CloudChatChannel = 'world' | 'war' | 'diplomacy';

export interface CloudChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  empireName: string;
  allianceTag: string;
  channel: CloudChatChannel;
  text: string;
  createdAtMs: number;
}

export interface CloudEmpireSummary {
  ownerUid: string;
  empireName: string;
  commanderName: string;
  cityLevel: number;
  population: number;
  militaryPower: number;
  aggressionScore: number;
  allianceId: string;
  allianceTag: string;
  updatedAtMs: number;
}

export interface CloudAlliance {
  id: string;
  leaderUid: string;
  name: string;
  tag: string;
  doctrine: 'defense' | 'trade' | 'conquest';
  memberCount: number;
}

export interface CloudBattleReport {
  id: string;
  attackerUid: string;
  attackerEmpire: string;
  targetName: string;
  targetKind: 'nation' | 'player';
  doctrine: string;
  troopsSent: number;
  jetsSent: number;
  warshipsSent: number;
  missilesSent: number;
  outcome: 'victory' | 'defeat' | 'stalemate';
  lootCoins: number;
  createdAtMs: number;
}

export interface CitySaveState {
  version: number;
  empireName: string;
  started: boolean;
  activeCityId: string;
  unlockedCityIds: string[];
  cities: Record<string, CityRegionData>;
  money: number;
  gems: number;
  keys: number;
  xp: number;
  cityLevel: number;
  population: number;
  happiness: number;
  timeOfDay: number;
  claimedMissionIds: string[];
  claimedAchievementIds: string[];
  purchasedShopIds: string[];
  cargoCooldownUntil: number;
  settings: CitySettings;
  military: MilitaryEmpireState;
}
