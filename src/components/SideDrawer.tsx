import React from 'react';
import type { User } from 'firebase/auth';
import {
  Anchor,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  CloudDownload,
  CloudUpload,
  Coins,
  Gem,
  Globe2,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Map as MapIcon,
  RotateCcw,
  Save,
  Settings,
  Unlock,
  X,
} from 'lucide-react';
import {
  ACHIEVEMENTS_LIST,
  BUILDING_CATALOG,
  CITY_REGIONS,
  INITIAL_DISTRICTS,
  MISSIONS_LIST,
} from '../data/catalog';
import {
  CityMetricsSummary,
  getActiveCity,
  getDistrictsState,
  getMissionProgress,
  getTerrainForBiome,
  isMissionUnlocked,
} from '../simulation/citySim';
import {
  CitySaveState,
  GRID_SIZE,
  TimeMode,
  WeatherType,
} from '../types/game';

export type DrawerTab = 'cities' | 'map' | 'missions' | 'economy' | 'achievements' | 'settings';

interface SideDrawerProps {
  open: boolean;
  activeTab: DrawerTab;
  state: CitySaveState;
  summary: CityMetricsSummary;
  onClose: () => void;
  onChangeTab: (tab: DrawerTab) => void;
  onSwitchCity: (cityId: string) => void;
  onUnlockCity: (cityId: string) => void;
  onUnlockDistrict: (districtId: string) => void;
  onClaimMission: (missionId: string) => void;
  onClaimAchievement: (achievementId: string) => void;
  onSendCargoShip: () => void;
  onUpdateTaxRate: (rate: number) => void;
  onUpdateWeather: (weather: WeatherType) => void;
  onUpdateTimeMode: (mode: TimeMode) => void;
  onManualSave: () => void;
  onResetCity: () => void;
  onFocusCoords: (gx: number, gz: number) => void;
  user: User | null;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onCloudSave: () => void;
  onCloudLoad: () => void;
}

export const SideDrawer: React.FC<SideDrawerProps> = ({
  open,
  activeTab,
  state,
  summary,
  onClose,
  onChangeTab,
  onSwitchCity,
  onUnlockCity,
  onUnlockDistrict,
  onClaimMission,
  onClaimAchievement,
  onSendCargoShip,
  onUpdateTaxRate,
  onUpdateWeather,
  onUpdateTimeMode,
  onManualSave,
  onResetCity,
  onFocusCoords,
  user,
  onSignInGoogle,
  onSignOutGoogle,
  onCloudSave,
  onCloudLoad,
}) => {
  const [confirmReset, setConfirmReset] = React.useState(false);

  if (!open) return null;

  const activeCity = getActiveCity(state);
  const terrainMap = getTerrainForBiome(activeCity.biome);
  const districts = getDistrictsState(activeCity.unlockedDistrictIds);
  const cargoReady = Date.now() >= state.cargoCooldownUntil;

  // Group missions by chapter
  const chapters = [1, 2, 3, 4, 5];

  return (
    <div className="fixed inset-0 z-30 flex justify-start bg-black/55" onClick={onClose}>
      <aside
        className="w-full max-w-[440px] h-full bg-slate-900 border-l border-white/10 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-bold text-white">{state.empireName}</h2>
            <p className="text-xs text-slate-400">
              {activeCity.nameAr} · المستوى {summary.cityLevel}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-6 gap-1 p-2 border-b border-white/10 bg-slate-950/40">
          {(
            [
              { id: 'missions', label: 'المهام', icon: ClipboardList },
              { id: 'cities', label: 'المدن', icon: Globe2 },
              { id: 'map', label: 'الخريطة', icon: MapIcon },
              { id: 'economy', label: 'الإحصاء', icon: BarChart3 },
              { id: 'achievements', label: 'الإنجاز', icon: Award },
              { id: 'settings', label: 'الطقس', icon: Settings },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onChangeTab(t.id)}
                className={`flex flex-col items-center gap-1 py-2 px-1 rounded-xl text-[10px] font-bold transition-colors ${
                  active ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4">
          {/* 1. SEQUENTIAL LOCKED MISSIONS + CARGO SHIP */}
          {activeTab === 'missions' && (
            <div className="space-y-4">
              {/* Cargo Ship Delivery Card */}
              <div className="rounded-xl bg-sky-950/50 border border-sky-400/30 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/20 flex items-center justify-center">
                    <Anchor className="w-5 h-5 text-sky-400" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">سفينة الشحن والتصدير</div>
                    <div className="text-[11px] text-sky-200">أرسل شحنة تجارية واحصل على +٤٠٠ عملة ومفتاح ذهبي!</div>
                  </div>
                </div>
                <button
                  disabled={!cargoReady}
                  onClick={onSendCargoShip}
                  className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-bold text-xs shrink-0"
                >
                  {cargoReady ? 'إرسال الشحنة' : 'في البحر...'}
                </button>
              </div>

              {chapters.map((ch) => {
                const chMissions = MISSIONS_LIST.filter((m) => m.chapter === ch);
                const chTitle = chMissions[0]?.chapterTitleAr;
                const anyUnlocked = chMissions.some((m) =>
                  isMissionUnlocked(m, state.claimedMissionIds),
                );
                return (
                  <div key={ch} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-amber-300">{chTitle}</h3>
                      {!anyUnlocked && (
                        <span className="flex items-center gap-1 text-[11px] text-slate-400">
                          <Lock className="w-3 h-3" />
                          فصل مقفل
                        </span>
                      )}
                    </div>

                    {chMissions.map((m) => {
                      const unlocked = isMissionUnlocked(m, state.claimedMissionIds);
                      const claimed = state.claimedMissionIds.includes(m.id);
                      const progress = getMissionProgress(
                        m.metric,
                        summary,
                        activeCity.unlockedDistrictIds.length,
                        state.unlockedCityIds.length,
                      );
                      const done = unlocked && progress >= m.target;
                      const pct = unlocked ? Math.min(100, Math.round((progress / m.target) * 100)) : 0;

                      return (
                        <div
                          key={m.id}
                          className={`rounded-xl border p-3 space-y-2 ${
                            !unlocked
                              ? 'bg-slate-950/60 border-white/5 opacity-55'
                              : claimed
                                ? 'bg-slate-800/35 border-emerald-500/20 opacity-70'
                                : 'bg-slate-800/90 border-amber-400/30'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2">
                              {!unlocked ? (
                                <Lock className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                              ) : claimed ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                              ) : null}
                              <div>
                                <div className="text-xs font-bold text-white">{m.titleAr}</div>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  {unlocked ? m.descriptionAr : 'أكمل المهمة السابقة لفتح هذه المهمة'}
                                </p>
                              </div>
                            </div>
                            {unlocked && (
                              <span className="text-[11px] font-bold text-slate-300 tabular-nums shrink-0">
                                {Math.min(progress, m.target).toLocaleString('en-US')} /{' '}
                                {m.target.toLocaleString('en-US')}
                              </span>
                            )}
                          </div>

                          {unlocked && (
                            <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden">
                              <div
                                className={`h-full ${done ? 'bg-emerald-400' : 'bg-amber-400'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}

                          <div className="flex items-center justify-between text-[11px]">
                            <div className="flex items-center gap-2.5 text-slate-300 tabular-nums">
                              <span className="flex items-center gap-0.5 text-amber-300 font-bold">
                                <Coins className="w-3 h-3" />+{m.rewardCoins}
                              </span>
                              <span className="flex items-center gap-0.5 text-cyan-300 font-bold">
                                <Gem className="w-3 h-3" />+{m.rewardGems}
                              </span>
                              <span className="flex items-center gap-0.5 text-yellow-300 font-bold">
                                <KeyRound className="w-3 h-3" />+{m.rewardKeys}
                              </span>
                            </div>

                            {!unlocked ? (
                              <span className="text-slate-500 font-bold">مقفلة</span>
                            ) : claimed ? (
                              <span className="text-emerald-400 font-bold">تم الإنجاز</span>
                            ) : done ? (
                              <button
                                onClick={() => onClaimMission(m.id)}
                                className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
                              >
                                استلام المكافأة
                              </button>
                            ) : (
                              <span className="text-amber-300 font-bold">مهمة نشطة</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {/* 2. MULTI-CITY EMPIRE SWITCHER */}
          {activeTab === 'cities' && (
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-bold text-white">مدن الإمبراطورية</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  ابنِ عدة مدن ببيئات مختلفة وتنقل بينها! تشارك جميع المدن الخزينة والمفاتيح والخبرة.
                </p>
              </div>
              {CITY_REGIONS.map((reg) => {
                const unlocked = state.unlockedCityIds.includes(reg.id);
                const isCurrent = state.activeCityId === reg.id;
                const cityData = state.cities[reg.id];
                const bCount = cityData ? cityData.structures.length : 0;
                const canAfford =
                  state.money >= reg.unlockCost &&
                  state.keys >= reg.unlockKeys &&
                  summary.cityLevel >= reg.unlockLevel;

                return (
                  <div
                    key={reg.id}
                    className={`rounded-2xl border p-3.5 space-y-2.5 ${
                      isCurrent
                        ? 'bg-emerald-950/40 border-emerald-400/50'
                        : 'bg-slate-800/80 border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: reg.accentColor }}
                          />
                          <h4 className="text-sm font-bold text-white">{reg.nameAr}</h4>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">{reg.subtitleAr}</p>
                      </div>
                      {unlocked && (
                        <span className="text-[11px] text-slate-300 tabular-nums shrink-0">
                          {bCount} منشأة
                        </span>
                      )}
                    </div>

                    {unlocked ? (
                      <button
                        disabled={isCurrent}
                        onClick={() => {
                          onSwitchCity(reg.id);
                          onClose();
                        }}
                        className={`w-full py-2 rounded-xl text-xs font-bold ${
                          isCurrent
                            ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        }`}
                      >
                        {isCurrent ? 'المدينة النشطة حالياً' : 'الانتقال إلى هذه المدينة'}
                      </button>
                    ) : (
                      <button
                        disabled={!canAfford}
                        onClick={() => onUnlockCity(reg.id)}
                        className="w-full py-2 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 tabular-nums"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>
                          {summary.cityLevel < reg.unlockLevel
                            ? `يتطلب مستوى ${reg.unlockLevel}`
                            : `فتح المدينة (${reg.unlockCost.toLocaleString('en-US')} عملة + ${reg.unlockKeys} مفتاح)`}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 3. MAP & DISTRICTS */}
          {activeTab === 'map' && (
            <>
              <div>
                <h3 className="text-sm font-bold text-white mb-2">خريطة {activeCity.nameAr}</h3>
                <div
                  className="grid gap-[1px] bg-slate-800 p-1.5 rounded-xl border border-white/10 aspect-square"
                  style={{ gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0, 1fr))` }}
                >
                  {terrainMap.map((row, gz) =>
                    row.map((terrain, gx) => {
                      const struct = activeCity.structures.find((s) => s.gx === gx && s.gz === gz);
                      const unlocked = INITIAL_DISTRICTS.some(
                        (d) =>
                          activeCity.unlockedDistrictIds.includes(d.id) &&
                          gx >= d.minX &&
                          gx <= d.maxX &&
                          gz >= d.minZ &&
                          gz <= d.maxZ,
                      );
                      let bg =
                        terrain === 'water' || terrain === 'river'
                          ? '#0284c7'
                          : terrain === 'mountain'
                            ? '#475569'
                            : terrain === 'beach' || terrain === 'sand'
                              ? '#eab308'
                              : terrain === 'snow'
                                ? '#cbd5e1'
                                : '#3f7d3a';
                      if (struct) {
                        const def = BUILDING_CATALOG[struct.typeId];
                        bg = def.isRoad ? '#1e293b' : def.accentColor;
                      }
                      return (
                        <button
                          key={`${gx}-${gz}`}
                          onClick={() => {
                            onFocusCoords(gx, gz);
                            onClose();
                          }}
                          style={{ backgroundColor: bg, opacity: unlocked ? 1 : 0.35 }}
                          className="w-full h-full rounded-[1px]"
                        />
                      );
                    }),
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-white">توسيع أراضي المدينة</h3>
                {districts.map((d) => {
                  const canAfford = state.money >= d.cost;
                  const levelOk = summary.cityLevel >= d.unlockLevel;
                  return (
                    <div
                      key={d.id}
                      className="rounded-xl bg-slate-800/80 border border-white/10 p-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                          {d.unlocked ? (
                            <Unlock className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-amber-400" />
                          )}
                          <span>{d.nameAr}</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{d.descriptionAr}</p>
                      </div>
                      {d.unlocked ? (
                        <span className="text-xs font-bold text-emerald-400 shrink-0">مفتوحة</span>
                      ) : (
                        <button
                          disabled={!canAfford || !levelOk}
                          onClick={() => onUnlockDistrict(d.id)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-bold text-xs shrink-0 tabular-nums"
                        >
                          {!levelOk ? `مستوى ${d.unlockLevel}` : `${d.cost.toLocaleString('en-US')} عملة`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* 4. ECONOMY & SERVICES */}
          {activeTab === 'economy' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">معدل الضرائب</span>
                  <span className="text-xs font-bold text-amber-300 tabular-nums">{state.settings.taxRate}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={20}
                  value={state.settings.taxRate}
                  onChange={(e) => onUpdateTaxRate(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>٥٪ (سعادة أعلى)</span>
                  <span>٩٪ (متوازن)</span>
                  <span>٢٠٪ (دخل أعلى)</span>
                </div>
              </div>

              <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3 space-y-1.5 text-xs">
                <h4 className="font-bold text-white mb-1">الميزانية الدورية</h4>
                <div className="flex justify-between text-slate-300">
                  <span>ضرائب السكان</span>
                  <span className="text-emerald-400 tabular-nums">+{summary.economy.taxIncome}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>أرباح التجارة والمطاعم</span>
                  <span className="text-emerald-400 tabular-nums">+{summary.economy.commercialIncome}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>عوائد المصانع والموانئ</span>
                  <span className="text-emerald-400 tabular-nums">+{summary.economy.industrialIncome}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>السياحة والمدن الأخرى</span>
                  <span className="text-emerald-400 tabular-nums">+{summary.economy.tourismIncome}</span>
                </div>
                <div className="flex justify-between text-slate-300 pt-1 border-t border-white/10">
                  <span>تكاليف الصيانة والخدمات</span>
                  <span className="text-rose-400 tabular-nums">-{summary.economy.totalExpense}</span>
                </div>
                <div className="flex justify-between font-bold text-white pt-1 border-t border-white/10">
                  <span>صافي الدخل</span>
                  <span className={`tabular-nums ${summary.economy.netPerTick >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {summary.economy.netPerTick >= 0 ? '+' : ''}
                    {summary.economy.netPerTick} عملة
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3 space-y-2">
                <h4 className="text-xs font-bold text-white">تغطية الخدمات (١٠ خدمات)</h4>
                {summary.services.map((sv) => {
                  const pct = sv.demand === 0 ? 100 : Math.min(100, Math.round(sv.ratio * 100));
                  const ok = sv.demand === 0 || sv.ratio >= 1;
                  return (
                    <div key={sv.key} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-200 font-medium">{sv.labelAr}</span>
                        <span className={`tabular-nums font-bold ${ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {sv.supply} / {sv.demand}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden">
                        <div className={`h-full ${ok ? 'bg-emerald-500' : 'bg-rose-500'}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. ACHIEVEMENTS */}
          {activeTab === 'achievements' && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-white">إنجازات الإمبراطورية</h3>
              {ACHIEVEMENTS_LIST.map((ach) => {
                const claimed = state.claimedAchievementIds.includes(ach.id);
                const progress = getMissionProgress(
                  ach.metric,
                  summary,
                  activeCity.unlockedDistrictIds.length,
                  state.unlockedCityIds.length,
                );
                const done = progress >= ach.target;
                return (
                  <div
                    key={ach.id}
                    className="rounded-xl bg-slate-800/80 border border-white/10 p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{ach.titleAr}</div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{ach.descriptionAr}</p>
                      <span className="text-[11px] text-cyan-300 font-bold tabular-nums">
                        +{ach.rewardGems} جوهرة · +{ach.rewardKeys} مفتاح
                      </span>
                    </div>
                    {claimed ? (
                      <span className="text-xs font-bold text-emerald-400">تم الاستلام</span>
                    ) : done ? (
                      <button
                        onClick={() => onClaimAchievement(ach.id)}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shrink-0"
                      >
                        استلام
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400 tabular-nums shrink-0">
                        {progress}/{ach.target}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 6. SETTINGS & WEATHER */}
          {activeTab === 'settings' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3 space-y-2">
                <h4 className="text-xs font-bold text-white">الوقت والإضاءة</h4>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: 'تلقائي' },
                      { id: 'sunrise', label: 'الشروق' },
                      { id: 'day', label: 'النهار' },
                      { id: 'sunset', label: 'الغروب' },
                      { id: 'night', label: 'الليل' },
                    ] as const
                  ).map((tm) => (
                    <button
                      key={tm.id}
                      onClick={() => onUpdateTimeMode(tm.id)}
                      className={`py-2 rounded-lg text-xs font-bold ${
                        state.settings.timeMode === tm.id
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-900 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {tm.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3 space-y-2">
                <h4 className="text-xs font-bold text-white">حالة الطقس</h4>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'clear', label: 'صافي' },
                      { id: 'cloudy', label: 'غائم' },
                      { id: 'rain', label: 'ممطر' },
                      { id: 'snow', label: 'ثلوج' },
                      { id: 'fog', label: 'ضباب' },
                      { id: 'storm', label: 'عاصفة' },
                    ] as const
                  ).map((w) => (
                    <button
                      key={w.id}
                      onClick={() => onUpdateWeather(w.id)}
                      className={`py-2 rounded-lg text-xs font-bold ${
                        state.settings.weather === w.id
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-900 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-slate-800/80 border border-white/10 p-3 space-y-2">
                <h4 className="text-xs font-bold text-white">حفظ الإمبراطورية والربط السحابي (Firebase)</h4>
                {user && user.emailVerified ? (
                  <div className="space-y-2 pb-1">
                    <div className="text-[11px] text-emerald-300 font-bold">
                      متصل بحساب: {user.displayName || user.email}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={onCloudSave}
                        className="py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-[11px] flex items-center justify-center gap-1"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        <span>حفظ بالسحابة</span>
                      </button>
                      <button
                        onClick={onCloudLoad}
                        className="py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-[11px] flex items-center justify-center gap-1"
                      >
                        <CloudDownload className="w-3.5 h-3.5" />
                        <span>استرجاع السحابة</span>
                      </button>
                    </div>
                    <button
                      onClick={onSignOutGoogle}
                      className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-700 text-slate-300 text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>تسجيل الخروج</span>
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={onSignInGoogle}
                    className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>تسجيل الدخول بحساب Google (الحفظ والدردشة العالمية)</span>
                  </button>
                )}

                <button
                  onClick={onManualSave}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>حفظ التقدم محلياً الآن</span>
                </button>

                {!confirmReset ? (
                  <button
                    onClick={() => setConfirmReset(true)}
                    className="w-full py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-bold text-xs flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>بدء إمبراطورية جديدة من الصفر</span>
                  </button>
                ) : (
                  <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 space-y-2">
                    <p className="text-xs text-rose-200">هل أنت متأكد؟ سيتم مسح جميع المدن.</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => {
                          setConfirmReset(false);
                          onResetCity();
                          onClose();
                        }}
                        className="py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold"
                      >
                        تأكيد المسح
                      </button>
                      <button
                        onClick={() => setConfirmReset(false)}
                        className="py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-bold"
                      >
                        تراجع
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
