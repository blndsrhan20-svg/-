import React from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Coins,
  Gem,
  Move,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  BUILDING_CATALOG,
  UPGRADE_LEVEL_NAMES,
  getLevelMultiplier,
  getUpgradeCost,
} from '../data/catalog';
import { hasAdjacentRoad } from '../simulation/citySim';
import { PlacedStructure } from '../types/game';

interface BuildingInspectorProps {
  structure: PlacedStructure;
  allStructures: PlacedStructure[];
  money: number;
  gems: number;
  onClose: () => void;
  onUpgrade: (uid: string) => void;
  onFinishConstructionInstant: (uid: string) => void;
  onRotate: (uid: string) => void;
  onMove: (uid: string) => void;
  onDemolish: (uid: string) => void;
}

export const BuildingInspector: React.FC<BuildingInspectorProps> = ({
  structure,
  allStructures,
  money,
  gems,
  onClose,
  onUpgrade,
  onFinishConstructionInstant,
  onRotate,
  onMove,
  onDemolish,
}) => {
  const def = BUILDING_CATALOG[structure.typeId];
  const canUpgrade = !structure.constructing && structure.level < def.maxLevel;
  const upgradeCost = getUpgradeCost(def, structure.level);
  const mult = getLevelMultiplier(structure.level);
  const roadOk = def.isRoad || hasAdjacentRoad(structure.gx, structure.gz, allStructures);
  const refund = Math.round(def.cost * 0.5);

  return (
    <div className="pointer-events-auto fixed left-3 right-3 sm:right-auto sm:left-4 bottom-20 z-20 sm:w-[330px] bg-slate-900/95 border border-white/15 rounded-2xl p-3.5 shadow-2xl">
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-white/10">
        <div>
          <h3 className="text-sm font-bold text-white">{def.nameAr}</h3>
          <p className="text-[11px] text-slate-400">
            {def.maxLevel > 1 ? UPGRADE_LEVEL_NAMES[structure.level] : 'منشأة بنية تحتية'}
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Construction Progress */}
      {structure.constructing ? (
        <div className="py-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-amber-300">
            <span>جارٍ البناء بالرافعات...</span>
            <span className="tabular-nums">{Math.round(structure.buildProgress * 100)}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-150"
              style={{ width: `${Math.round(structure.buildProgress * 100)}%` }}
            />
          </div>
          <button
            disabled={gems < 1}
            onClick={() => onFinishConstructionInstant(structure.uid)}
            className="w-full py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <Gem className="w-3.5 h-3.5" />
            <span>إنهاء فوري (١ جوهرة)</span>
          </button>
        </div>
      ) : (
        <>
          <p className="text-xs text-slate-300 mt-2 leading-relaxed">{def.descriptionAr}</p>

          {/* Metrics Grid */}
          <div className="grid grid-cols-3 gap-1.5 mt-2.5 text-center">
            <div className="bg-slate-800/80 rounded-lg p-1.5">
              <div className="text-[10px] text-slate-400">الدخل</div>
              <div className="text-xs font-bold text-amber-300 tabular-nums">
                +{Math.round(def.baseIncome * mult)}
              </div>
            </div>
            <div className="bg-slate-800/80 rounded-lg p-1.5">
              <div className="text-[10px] text-slate-400">السكان</div>
              <div className="text-xs font-bold text-sky-300 tabular-nums">
                {Math.round(def.basePopulation * mult)}
              </div>
            </div>
            <div className="bg-slate-800/80 rounded-lg p-1.5">
              <div className="text-[10px] text-slate-400">الوظائف</div>
              <div className="text-xs font-bold text-emerald-300 tabular-nums">
                {Math.round(def.baseJobs * mult)}
              </div>
            </div>
          </div>

          {!roadOk && (
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-amber-500/15 border border-amber-400/30 px-2.5 py-1.5 text-[11px] text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>لا يوجد شارع مجاور! وصّل طريقاً للعمل بكامل الطاقة.</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-3 space-y-1.5">
            {canUpgrade && (
              <button
                disabled={money < upgradeCost}
                onClick={() => onUpgrade(structure.uid)}
                className="w-full py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-bold text-xs flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <ArrowUpCircle className="w-4 h-4" />
                  <span>ترقية إلى المستوى {structure.level + 1}</span>
                </span>
                <span className="flex items-center gap-1 tabular-nums">
                  <Coins className="w-3.5 h-3.5" />
                  {upgradeCost.toLocaleString('en-US')}
                </span>
              </button>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => onRotate(structure.uid)}
                className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>تدوير</span>
              </button>
              <button
                onClick={() => onMove(structure.uid)}
                className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1"
              >
                <Move className="w-3.5 h-3.5" />
                <span>نقل</span>
              </button>
              <button
                onClick={() => onDemolish(structure.uid)}
                className="py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-xs font-bold flex items-center justify-center gap-1"
                title={`استرداد ${refund} عملة`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>هدم</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
