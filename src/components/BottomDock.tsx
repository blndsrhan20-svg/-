import React from 'react';
import {
  ArrowUpCircle,
  Building2,
  Check,
  Coins,
  Crosshair,
  Gem,
  Hammer,
  HardHat,
  KeyRound,
  Move,
  RotateCw,
  Route,
  ShieldAlert,
  ShoppingBag,
  Trash2,
  Trees,
  X,
} from 'lucide-react';
import { BUILDING_CATALOG, SHOP_ITEMS } from '../data/catalog';
import { ActiveToolMode, BuildingCategory, BuildingTypeId, ShopItem } from '../types/game';

interface BottomDockProps {
  cityLevel: number;
  money: number;
  gems: number;
  keysCount: number;
  activeTool: ActiveToolMode;
  purchasedShopIds: string[];
  onSelectTool: (tool: ActiveToolMode) => void;
  onBuyShopItem: (item: ShopItem) => void;
}

type TrayTab = 'build' | 'roads' | 'services' | 'parks' | 'military' | 'tools' | 'shop' | null;

const BUILDING_LIST = Object.values(BUILDING_CATALOG);

export const BottomDock: React.FC<BottomDockProps> = ({
  cityLevel,
  money,
  gems,
  keysCount,
  activeTool,
  purchasedShopIds,
  onSelectTool,
  onBuyShopItem,
}) => {
  const [openTray, setOpenTray] = React.useState<TrayTab>(null);
  const [buildSubFilter, setBuildSubFilter] = React.useState<BuildingCategory | 'all_zones'>('all_zones');

  const selectedBuildDef =
    activeTool.kind === 'build' ? BUILDING_CATALOG[activeTool.typeId] : null;

  const filteredBuildings = React.useMemo(() => {
    if (openTray === 'roads') return BUILDING_LIST.filter((b) => b.category === 'roads');
    if (openTray === 'services') return BUILDING_LIST.filter((b) => b.category === 'services');
    if (openTray === 'parks') return BUILDING_LIST.filter((b) => b.category === 'parks' || b.category === 'special');
    if (openTray === 'military') return BUILDING_LIST.filter((b) => b.category === 'military');
    if (openTray === 'build') {
      if (buildSubFilter === 'all_zones') {
        return BUILDING_LIST.filter(
          (b) => b.category === 'residential' || b.category === 'commercial' || b.category === 'industrial',
        );
      }
      return BUILDING_LIST.filter((b) => b.category === buildSubFilter);
    }
    return [];
  }, [openTray, buildSubFilter]);

  const handleSelectBuilding = (id: BuildingTypeId) => {
    onSelectTool({
      kind: 'build',
      typeId: id,
      rotation: activeTool.kind === 'build' ? activeTool.rotation : 0,
    });
  };

  const toggleTray = (tab: Exclude<TrayTab, null>) => {
    setOpenTray((prev) => (prev === tab ? null : tab));
  };

  return (
    <>
      {/* Active Placement Banner (Top-Center below TopBar, leaves 3D center open!) */}
      {activeTool.kind !== 'inspect' && (
        <div className="pointer-events-none fixed top-14 inset-x-0 z-20 flex justify-center px-3">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 bg-slate-900/95 border border-amber-400/40 rounded-xl px-3 py-1.5 shadow-xl max-w-[92vw]">
            {selectedBuildDef ? (
              <>
                <span className="text-xs font-bold text-white">{selectedBuildDef.nameAr}</span>
                <span className="text-xs font-bold text-amber-300 tabular-nums">
                  {selectedBuildDef.cost.toLocaleString('en-US')} عملة
                </span>
                {selectedBuildDef.keyCost && (
                  <span className="text-xs font-bold text-yellow-300 tabular-nums">
                    + {selectedBuildDef.keyCost} مفتاح
                  </span>
                )}
                <button
                  onClick={() =>
                    onSelectTool({
                      kind: 'build',
                      typeId: selectedBuildDef.id,
                      rotation: ((activeTool as { rotation: number }).rotation + 1) & 3,
                    })
                  }
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>تدوير</span>
                </button>
              </>
            ) : activeTool.kind === 'upgrade' ? (
              <span className="text-xs font-bold text-emerald-300">
                وضع التطوير · انقر على مبنى لترقيته
              </span>
            ) : activeTool.kind === 'demolish' ? (
              <span className="text-xs font-bold text-rose-300">
                وضع الهدم · انقر على منشأة لإزالتها
              </span>
            ) : (
              <span className="text-xs font-bold text-sky-300">
                وضع النقل · انقر على أرض فارغة لنقل المبنى
              </span>
            )}

            <button
              onClick={() => onSelectTool({ kind: 'inspect' })}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-rose-200 text-xs font-bold"
            >
              <X className="w-3.5 h-3.5" />
              <span>إلغاء</span>
            </button>
          </div>
        </div>
      )}

      {/* Compact Corner Launcher Buttons (SimCity BuildIt Style — Bottom-Left & Bottom-Right!) */}
      <div className="pointer-events-none fixed bottom-3 left-3 right-3 z-20 flex items-end justify-between gap-2">
        {/* Bottom-Right (RTL Start): Primary Build / Roads / Services / Parks / Tools Launcher */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1 sm:gap-1.5 bg-slate-900/95 border border-white/10 rounded-2xl p-1 sm:p-1.5 shadow-2xl">
          {(
            [
              { id: 'build', label: 'المباني', icon: HardHat, color: 'bg-amber-500 text-slate-950' },
              { id: 'roads', label: 'الطرق', icon: Route, color: 'bg-sky-500 text-slate-950' },
              { id: 'services', label: 'الخدمات', icon: ShieldAlert, color: 'bg-indigo-500 text-white' },
              { id: 'parks', label: 'المعالم', icon: Trees, color: 'bg-emerald-500 text-slate-950' },
              { id: 'military', label: 'الجيوش', icon: Crosshair, color: 'bg-rose-600 text-white' },
              { id: 'tools', label: 'التطوير', icon: Hammer, color: 'bg-slate-700 text-white' },
            ] as const
          ).map((btn) => {
            const Icon = btn.icon;
            const active = openTray === btn.id;
            return (
              <button
                key={btn.id}
                onClick={() => toggleTray(btn.id)}
                className={`flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[10px] sm:text-xs font-bold transition-colors min-h-[42px] ${
                  active ? btn.color : 'bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>

        {/* Bottom-Left (RTL End): Shop Bag Button */}
        <button
          onClick={() => toggleTray('shop')}
          className={`pointer-events-auto flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border shadow-2xl text-xs font-bold min-h-[48px] transition-colors ${
            openTray === 'shop'
              ? 'bg-cyan-500 border-cyan-300 text-slate-950'
              : 'bg-slate-900/95 border-white/15 text-amber-300 hover:bg-slate-800'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          <span className="hidden sm:inline">المتجر</span>
        </button>
      </div>

      {/* Expandable Vertical / Side-Corner Build Tray (ONLY open when player clicks a category!) */}
      {openTray && (
        <div className="pointer-events-auto fixed bottom-20 right-3 left-3 sm:left-auto sm:w-[440px] max-h-[55vh] z-20 bg-slate-900/95 border border-white/15 rounded-2xl p-3 shadow-2xl flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
            <div className="flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-bold text-white">
                {openTray === 'build'
                  ? 'المناطق والمباني'
                  : openTray === 'roads'
                    ? 'الطرق والجسور والقطار المعلق'
                    : openTray === 'services'
                      ? 'الخدمات الأساسية والمطار'
                      : openTray === 'parks'
                        ? 'الحدائق والمعالم العالمية'
                        : openTray === 'military'
                          ? 'القواعد العسكرية والدفاعات الصاروخية'
                          : openTray === 'tools'
                            ? 'أدوات التطوير والتعديل'
                            : 'متجر الإمبراطورية'}
              </span>
            </div>

            {openTray === 'build' && (
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'all_zones', label: 'الكل' },
                    { id: 'residential', label: 'سكني' },
                    { id: 'commercial', label: 'تجاري' },
                    { id: 'industrial', label: 'صناعي' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setBuildSubFilter(f.id)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                      buildSubFilter === f.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={() => setOpenTray(null)}
              className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-y-auto custom-scroll pr-0.5">
            {openTray === 'tools' ? (
              <div className="grid grid-cols-1 gap-2">
                <button
                  onClick={() => {
                    onSelectTool({ kind: 'upgrade' });
                    setOpenTray(null);
                  }}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-right border border-white/10"
                >
                  <ArrowUpCircle className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-white">ترقية المباني (المستوى ١ ← ٥)</div>
                    <div className="text-[11px] text-slate-400">انقر على أي مبنى لتطويره إلى ناطحة سحاب</div>
                  </div>
                </button>
                <button
                  onClick={() => {
                    onSelectTool({ kind: 'inspect' });
                    setOpenTray(null);
                  }}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-right border border-white/10"
                >
                  <Move className="w-5 h-5 text-sky-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-white">تحديد ونقل وتدوير</div>
                    <div className="text-[11px] text-slate-400">انقر على أي مبنى في المدينة لمعاينته أو تحريكه</div>
                  </div>
                </button>
                <button
                  onClick={() => {
                    onSelectTool({ kind: 'demolish' });
                    setOpenTray(null);
                  }}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 text-right border border-rose-500/30"
                >
                  <Trash2 className="w-5 h-5 text-rose-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-rose-200">هدم وإزالة المنشآت</div>
                    <div className="text-[11px] text-rose-300/80">استرداد ٥٠٪ من تكلفة البناء</div>
                  </div>
                </button>
              </div>
            ) : openTray === 'shop' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SHOP_ITEMS.map((item) => {
                  const owned =
                    item.kind !== 'coins' &&
                    item.kind !== 'keys' &&
                    purchasedShopIds.includes(item.id);
                  const canAfford = gems >= item.gemCost;
                  return (
                    <div
                      key={item.id}
                      className="bg-slate-800/85 border border-white/10 rounded-xl p-2.5 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{item.titleAr}</div>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{item.subtitleAr}</p>
                      </div>
                      <button
                        disabled={owned || !canAfford}
                        onClick={() => onBuyShopItem(item)}
                        className={`w-full py-1.5 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                          owned
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : canAfford
                              ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                              : 'bg-slate-700 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {owned ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>مملوك</span>
                          </>
                        ) : (
                          <>
                            <Gem className="w-3.5 h-3.5" />
                            <span className="tabular-nums">{item.gemCost} جوهرة</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {filteredBuildings.map((b) => {
                  const isLockedByLevel = cityLevel < b.unlockLevel;
                  const shopIdForBuilding = SHOP_ITEMS.find((s) => s.buildingId === b.id)?.id;
                  const isLockedByShop = Boolean(
                    b.isShopExclusive &&
                      shopIdForBuilding &&
                      !purchasedShopIds.includes(shopIdForBuilding),
                  );
                  const locked = isLockedByLevel || isLockedByShop;
                  const affordable = money >= b.cost && (!b.keyCost || keysCount >= b.keyCost);
                  const isSelected = activeTool.kind === 'build' && activeTool.typeId === b.id;

                  return (
                    <button
                      key={b.id}
                      disabled={locked}
                      onClick={() => {
                        handleSelectBuilding(b.id);
                        setOpenTray(null);
                      }}
                      className={`text-right rounded-xl p-2.5 border transition-colors flex flex-col justify-between gap-1 ${
                        isSelected
                          ? 'bg-amber-500/20 border-amber-400'
                          : locked
                            ? 'bg-slate-800/40 border-white/5 opacity-60 cursor-not-allowed'
                            : 'bg-slate-800/90 border-white/10 hover:border-white/25 hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: b.accentColor }}
                        />
                        <span className="text-[10px] text-slate-400 truncate">
                          {b.isRoad
                            ? 'طرق ومواصلات'
                            : b.basePopulation > 0
                              ? `+${b.basePopulation} سكان`
                              : b.baseIncome > 0
                                ? `+${b.baseIncome} دخل`
                                : 'خدمة عامة'}
                        </span>
                      </div>

                      <div className="text-xs font-bold text-white truncate">{b.nameAr}</div>

                      <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                        {locked ? (
                          <span className="text-amber-400">
                            {isLockedByShop ? 'من المتجر' : `مستوى ${b.unlockLevel}`}
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className={affordable ? 'text-amber-300' : 'text-rose-400'}>
                              <Coins className="w-3 h-3 inline ml-0.5" />
                              {b.cost.toLocaleString('en-US')}
                            </span>
                            {b.keyCost && (
                              <span className={keysCount >= b.keyCost ? 'text-yellow-300' : 'text-rose-400'}>
                                <KeyRound className="w-3 h-3 inline ml-0.5" />
                                {b.keyCost}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
