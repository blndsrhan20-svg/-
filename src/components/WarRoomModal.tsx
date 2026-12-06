import React from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Coins,
  Crosshair,
  Globe2,
  Handshake,
  History,
  LogIn,
  MessageSquare,
  Plane,
  RefreshCw,
  Rocket,
  Send,
  Shield,
  Ship,
  Swords,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  BATTLE_DOCTRINES,
  OFFICER_ROLE_LABELS,
  UNIT_TRAINING_DEFS,
} from '../data/catalog';
import {
  createAllianceInCloud,
  fetchAlliances,
  fetchBattleReports,
  fetchPublicEmpires,
  joinAllianceInCloud,
  sendGlobalChatMessage,
  subscribeGlobalChat,
} from '../firebase/client';
import {
  DiplomaticActionKind,
  MilitaryFacilitySummary,
  previewBattlePlan,
} from '../simulation/citySim';
import {
  BattleDoctrineId,
  BattlePlanInput,
  CitySaveState,
  CloudAlliance,
  CloudBattleReport,
  CloudChatChannel,
  CloudChatMessage,
  CloudEmpireSummary,
  MilitaryArsenal,
  OfficerRole,
} from '../types/game';

export type WarRoomTab = 'forces' | 'planner' | 'diplomacy' | 'chat';

interface WarRoomModalProps {
  open: boolean;
  initialTab: WarRoomTab;
  state: CitySaveState;
  facilitySummary: MilitaryFacilitySummary;
  militaryPower: number;
  user: User | null;
  onClose: () => void;
  onTrainUnit: (unitKey: keyof MilitaryArsenal) => void;
  onRecruitOfficer: (officerId: string) => void;
  onAssignOfficer: (officerId: string, role: OfficerRole) => void;
  onExecuteAttack: (plan: BattlePlanInput) => void;
  onDiplomacyAction: (nationId: string, action: DiplomaticActionKind) => void;
  onSignInGoogle: () => void;
  onAllianceUpdated: (allianceId: string, allianceTag: string, allianceName: string) => void;
  onSyncCloud: () => void;
}

const STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  allied: { label: 'حليف استراتيجي', badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' },
  trade: { label: 'شريك تجاري', badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/40' },
  neutral: { label: 'محايد', badgeClass: 'bg-slate-700/70 text-slate-200 border-white/10' },
  tense: { label: 'توتر دبلوماسي', badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40' },
  war: { label: 'في حالة حرب', badgeClass: 'bg-rose-500/25 text-rose-300 border-rose-400/50' },
};

const CHANNEL_LABELS: { id: CloudChatChannel; label: string }[] = [
  { id: 'world', label: 'العالمية' },
  { id: 'war', label: 'غرفة الحرب' },
  { id: 'diplomacy', label: 'التحالفات والسياسة' },
];

export const WarRoomModal: React.FC<WarRoomModalProps> = ({
  open,
  initialTab,
  state,
  facilitySummary,
  militaryPower,
  user,
  onClose,
  onTrainUnit,
  onRecruitOfficer,
  onAssignOfficer,
  onExecuteAttack,
  onDiplomacyAction,
  onSignInGoogle,
  onAllianceUpdated,
  onSyncCloud,
}) => {
  const [activeTab, setActiveTab] = React.useState<WarRoomTab>(initialTab);
  const [targetKind, setTargetKind] = React.useState<'nation' | 'player'>('nation');
  const [selectedNationId, setSelectedNationId] = React.useState<string>(
    () => state.military.nations[0]?.id || 'nat_north_iron',
  );
  const [selectedPlayerUid, setSelectedPlayerUid] = React.useState<string>('');
  const [doctrine, setDoctrine] = React.useState<BattleDoctrineId>('combined_arms');
  const [troopsAlloc, setTroopsAlloc] = React.useState<number>(() =>
    Math.min(40, state.military.arsenal.troops),
  );
  const [tanksAlloc, setTanksAlloc] = React.useState<number>(() =>
    Math.min(3, state.military.arsenal.tanks),
  );
  const [jetsAlloc, setJetsAlloc] = React.useState<number>(() =>
    Math.min(2, state.military.arsenal.jets),
  );
  const [warshipsAlloc, setWarshipsAlloc] = React.useState<number>(() =>
    Math.min(1, state.military.arsenal.warships),
  );
  const [missilesAlloc, setMissilesAlloc] = React.useState<number>(() =>
    Math.min(1, state.military.arsenal.missiles),
  );
  const [callAllies, setCallAllies] = React.useState<boolean>(true);

  // Cloud states
  const [publicEmpires, setPublicEmpires] = React.useState<CloudEmpireSummary[]>([]);
  const [alliances, setAlliances] = React.useState<CloudAlliance[]>([]);
  const [cloudReports, setCloudReports] = React.useState<CloudBattleReport[]>([]);
  const [cloudLoading, setCloudLoading] = React.useState(false);

  // Alliance creation form
  const [newAllianceName, setNewAllianceName] = React.useState('');
  const [newAllianceTag, setNewAllianceTag] = React.useState('');
  const [newAllianceDoctrine, setNewAllianceDoctrine] =
    React.useState<CloudAlliance['doctrine']>('defense');
  const [allianceBusy, setAllianceBusy] = React.useState(false);

  // World chat
  const [chatMessages, setChatMessages] = React.useState<CloudChatMessage[]>([]);
  const [chatChannel, setChatChannel] = React.useState<CloudChatChannel>('world');
  const [chatInput, setChatInput] = React.useState('');
  const [chatSending, setChatSending] = React.useState(false);
  const [cloudError, setCloudError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  // Clamp allocations cleanly whenever arsenal updates (e.g. post-battle)
  React.useEffect(() => {
    setTroopsAlloc((v) => Math.min(v, state.military.arsenal.troops));
    setTanksAlloc((v) => Math.min(v, state.military.arsenal.tanks));
    setJetsAlloc((v) => Math.min(v, state.military.arsenal.jets));
    setWarshipsAlloc((v) => Math.min(v, state.military.arsenal.warships));
    setMissilesAlloc((v) => Math.min(v, state.military.arsenal.missiles));
  }, [state.military.arsenal]);

  const loadCloudDirectories = React.useCallback(async () => {
    if (!user || !user.emailVerified) return;
    setCloudLoading(true);
    setCloudError(null);
    try {
      const [empiresList, allianceList, reportsList] = await Promise.all([
        fetchPublicEmpires(user.uid),
        fetchAlliances(),
        fetchBattleReports(),
      ]);
      setPublicEmpires(empiresList);
      setAlliances(allianceList);
      setCloudReports(reportsList);
      if (empiresList.length > 0 && !selectedPlayerUid) {
        setSelectedPlayerUid(empiresList[0].ownerUid);
      }
    } catch {
      setCloudError('تعذر الاتصال بخوادم الإمبراطورية حالياً');
    } finally {
      setCloudLoading(false);
    }
  }, [selectedPlayerUid, user]);

  React.useEffect(() => {
    if (!open || !user || !user.emailVerified) return;
    void loadCloudDirectories();
  }, [open, user, loadCloudDirectories]);

  React.useEffect(() => {
    if (!open || activeTab !== 'chat' || !user || !user.emailVerified) return;
    const unsub = subscribeGlobalChat(
      (msgs) => setChatMessages(msgs),
      () => setCloudError('تعذر تحميل الدردشة العالمية المباشرة'),
    );
    return () => unsub();
  }, [open, activeTab, user]);

  const selectedNation = React.useMemo(
    () =>
      state.military.nations.find((n) => n.id === selectedNationId) ||
      state.military.nations[0],
    [selectedNationId, state.military.nations],
  );

  const selectedPlayer = React.useMemo(
    () => publicEmpires.find((p) => p.ownerUid === selectedPlayerUid) || publicEmpires[0] || null,
    [publicEmpires, selectedPlayerUid],
  );

  const currentPlan: BattlePlanInput = React.useMemo(() => {
    if (targetKind === 'player' && selectedPlayer) {
      return {
        targetId: selectedPlayer.ownerUid,
        targetName: selectedPlayer.empireName,
        targetKind: 'player',
        targetPower: Math.max(120, selectedPlayer.militaryPower),
        targetDefense: Math.min(6, Math.max(1, Math.round(selectedPlayer.cityLevel / 3))),
        doctrine,
        troops: troopsAlloc,
        tanks: tanksAlloc,
        jets: jetsAlloc,
        warships: warshipsAlloc,
        missiles: missilesAlloc,
        callAllies,
      };
    }
    const nat = selectedNation;
    return {
      targetId: nat.id,
      targetName: nat.nameAr,
      targetKind: 'nation',
      targetPower: nat.armyPower + nat.airPower + nat.navyPower,
      targetDefense: nat.defenseLevel,
      doctrine,
      troops: troopsAlloc,
      tanks: tanksAlloc,
      jets: jetsAlloc,
      warships: warshipsAlloc,
      missiles: missilesAlloc,
      callAllies,
    };
  }, [
    targetKind,
    selectedPlayer,
    selectedNation,
    doctrine,
    troopsAlloc,
    tanksAlloc,
    jetsAlloc,
    warshipsAlloc,
    missilesAlloc,
    callAllies,
  ]);

  const planPreview = React.useMemo(
    () => previewBattlePlan(state, currentPlan),
    [state, currentPlan],
  );

  if (!open) return null;

  const isAuthVerified = Boolean(user && user.emailVerified);
  const totalForcesSent =
    troopsAlloc + tanksAlloc + jetsAlloc + warshipsAlloc + missilesAlloc;

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified || !chatInput.trim() || chatSending) return;
    setChatSending(true);
    try {
      await sendGlobalChatMessage(
        user,
        state.empireName,
        state.military.allianceTag,
        chatChannel,
        chatInput,
      );
      setChatInput('');
    } catch {
      setCloudError('تعذر إرسال الرسالة');
    } finally {
      setChatSending(false);
    }
  };

  const handleCreateAlliance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified || !newAllianceName.trim() || allianceBusy) return;
    setAllianceBusy(true);
    try {
      const created = await createAllianceInCloud(
        user,
        state.empireName,
        newAllianceName.trim(),
        newAllianceTag.trim() || 'EMP',
        newAllianceDoctrine,
      );
      onAllianceUpdated(created.id, created.tag, created.name);
      setNewAllianceName('');
      setNewAllianceTag('');
      await loadCloudDirectories();
    } catch {
      setCloudError('تعذر إنشاء التحالف');
    } finally {
      setAllianceBusy(false);
    }
  };

  const handleJoinAlliance = async (alliance: CloudAlliance) => {
    if (!user || !user.emailVerified || allianceBusy) return;
    setAllianceBusy(true);
    try {
      await joinAllianceInCloud(
        user,
        alliance,
        state.empireName,
        state.military.allianceId || undefined,
      );
      onAllianceUpdated(alliance.id, alliance.tag, alliance.name);
      await loadCloudDirectories();
    } catch {
      setCloudError('تعذر الانضمام للتحالف');
    } finally {
      setAllianceBusy(false);
    }
  };

  const renderFacilityBadge = (label: string, levelSum: number, accent: string) => (
    <div className="rounded-xl bg-slate-800/90 border border-white/10 p-2.5 flex items-center justify-between">
      <span className="text-[11px] font-bold text-slate-200">{label}</span>
      <span
        className={`text-xs font-extrabold tabular-nums px-2 py-0.5 rounded-lg ${
          levelSum > 0 ? accent : 'bg-slate-900 text-slate-500'
        }`}
      >
        {levelSum > 0 ? `مستوى ${levelSum}` : 'غير مبني'}
      </span>
    </div>
  );

  const visibleChatMessages = chatMessages.filter(
    (m) => chatChannel === 'world' || m.channel === chatChannel,
  );

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] bg-slate-950 border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 bg-slate-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-600/20 border border-rose-500/40 flex items-center justify-center">
              <Swords className="w-5 h-5 text-rose-400" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-display font-extrabold text-white">
                غرفة القيادة العليا والدبلوماسية · {state.empireName}
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 tabular-nums">
                <span className="text-rose-300 font-bold">القوة العسكرية: {militaryPower}</span>
                <span className="text-sky-300 font-bold">الدفاع الجوي: {facilitySummary.defenseRating}</span>
                <span className="text-amber-300 font-bold">العدوانية: {state.military.aggressionScore}/100</span>
                {state.military.allianceTag && (
                  <span className="text-emerald-300 font-bold">
                    تحالف [{state.military.allianceTag}]
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAuthVerified ? (
              <button
                onClick={onSyncCloud}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-300 text-xs font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>مزامنة السحابة</span>
              </button>
            ) : (
              <button
                onClick={onSignInGoogle}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>دخول Google للعالمية</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 gap-1.5 p-2 bg-slate-900/70 border-b border-white/10">
          {(
            [
              { id: 'forces', label: 'القوات والقادة والمنشآت', icon: Shield },
              { id: 'planner', label: 'التخطيط والهجوم', icon: Crosshair },
              { id: 'diplomacy', label: 'السياسة والتحالفات', icon: Handshake },
              { id: 'chat', label: 'الدردشة العالمية', icon: MessageSquare },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isAct = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-colors ${
                  isAct
                    ? 'bg-rose-600 text-white shadow'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto custom-scroll p-3 sm:p-4 space-y-4">
          {cloudError && (
            <div className="rounded-xl bg-rose-950/70 border border-rose-500/40 px-3 py-2 text-xs text-rose-200 flex items-center justify-between">
              <span>{cloudError}</span>
              <button onClick={() => setCloudError(null)} className="text-rose-300 font-bold">
                إغلاق
              </button>
            </div>
          )}

          {/* TAB 1: FORCES, BASES & OFFICERS */}
          {activeTab === 'forces' && (
            <div className="space-y-4">
              {/* Military Bases Status */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-300">
                  القواعد والمنشآت العسكرية المبنية في مدنك (يتم بناؤها من قائمة القواعد والجيوش)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {renderFacilityBadge('مقر القيادة العليا', facilitySummary.hqLevel, 'bg-rose-500/20 text-rose-300')}
                  {renderFacilityBadge('ثكنة المشاة والمدرعات', facilitySummary.barracksCount, 'bg-lime-500/20 text-lime-300')}
                  {renderFacilityBadge('القاعدة الجوية', facilitySummary.airBaseCount, 'bg-sky-500/20 text-sky-300')}
                  {renderFacilityBadge('القاعدة البحرية', facilitySummary.navalBaseCount, 'bg-blue-500/20 text-blue-300')}
                  {renderFacilityBadge('صوامع الصواريخ', facilitySummary.siloCount, 'bg-red-500/20 text-red-300')}
                  {renderFacilityBadge('منظومة الرادار والدفاع', facilitySummary.radarCount, 'bg-violet-500/20 text-violet-300')}
                </div>
              </div>

              {/* Arsenal & Unit Production */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-white">تجنيد الجيوش وتسليح الأساطيل والطائرات</h3>
                  <span className="text-xs font-bold text-amber-300 tabular-nums">
                    الرصيد: {state.money.toLocaleString('en-US')} عملة · الذخيرة: {state.military.arsenal.armsStock}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {UNIT_TRAINING_DEFS.map((u) => {
                    const currentCount = state.military.arsenal[u.key];
                    const cap =
                      u.key === 'troops'
                        ? facilitySummary.maxTroops
                        : u.key === 'tanks'
                          ? facilitySummary.maxTanks
                          : u.key === 'jets'
                            ? facilitySummary.maxJets
                            : u.key === 'warships'
                              ? facilitySummary.maxWarships
                              : u.key === 'missiles'
                                ? facilitySummary.maxMissiles
                                : 2500;
                    const hasBase =
                      u.requiredBuilding === 'barracks'
                        ? facilitySummary.barracksCount > 0 || facilitySummary.hqLevel > 0
                        : u.requiredBuilding === 'air_base'
                          ? facilitySummary.airBaseCount > 0
                          : u.requiredBuilding === 'naval_base'
                            ? facilitySummary.navalBaseCount > 0
                            : u.requiredBuilding === 'missile_silo'
                              ? facilitySummary.siloCount > 0
                              : true;
                    const atCap = currentCount >= cap;
                    const canPay =
                      state.money >= u.coinCost && state.military.arsenal.armsStock >= u.armsCost;
                    const disabled = Boolean(!hasBase || atCap || !canPay);

                    return (
                      <div
                        key={u.key}
                        className="rounded-xl bg-slate-900 border border-white/10 p-3 flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-white">{u.nameAr}</span>
                            <span className="text-xs font-extrabold text-amber-300 tabular-nums">
                              {currentCount}
                              {u.key !== 'armsStock' ? ` / ${cap}` : ''}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1">
                            يتطلب: {u.requiredLabel} · دفعة (+{u.batch})
                          </div>
                        </div>

                        <button
                          disabled={disabled}
                          onClick={() => onTrainUnit(u.key)}
                          className={`w-full py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-between ${
                            disabled
                              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          }`}
                        >
                          <span>
                            {!hasBase
                              ? `ابنِ ${u.requiredLabel}`
                              : atCap
                                ? 'القدرة ممتلئة'
                                : `تجهيز +${u.batch}`}
                          </span>
                          <span className="tabular-nums">
                            {u.coinCost} عملة{u.armsCost > 0 ? ` + ${u.armsCost} سلاح` : ''}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Officers & Personnel Assignment */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-white">تعيين القادة والوزراء وتوزيع المناصب</h3>
                  <span className="text-[11px] text-slate-400">
                    تعيين كل قائد في تخصصه يمنح كامل المكافأة القتالية أو الاقتصادية
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {state.military.officers.map((off) => (
                    <div
                      key={off.id}
                      className={`rounded-xl border p-3 flex flex-col gap-2 ${
                        off.recruited
                          ? 'bg-slate-900 border-emerald-500/25'
                          : 'bg-slate-900/60 border-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                            {off.recruited ? (
                              <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <UserPlus className="w-4 h-4 text-amber-400 shrink-0" />
                            )}
                            <span>{off.nameAr}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {off.rankAr} · تخصص: {OFFICER_ROLE_LABELS[off.specialty]}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 text-[11px] font-bold tabular-nums shrink-0">
                          +{off.bonusPct}%
                        </span>
                      </div>

                      {off.recruited ? (
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-400 shrink-0">المنصب الحالي:</span>
                          <select
                            value={off.assignedRole}
                            onChange={(e) => onAssignOfficer(off.id, e.target.value as OfficerRole)}
                            className="flex-1 bg-slate-800 border border-white/15 rounded-lg px-2 py-1.5 text-xs font-bold text-white"
                          >
                            {(Object.keys(OFFICER_ROLE_LABELS) as OfficerRole[]).map((roleKey) => (
                              <option key={roleKey} value={roleKey}>
                                {OFFICER_ROLE_LABELS[roleKey]}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <button
                          disabled={Boolean(state.money < off.hireCost)}
                          onClick={() => onRecruitOfficer(off.id)}
                          className="w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-xs tabular-nums"
                        >
                          توظيف وتكليف ({off.hireCost} عملة)
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRE-ATTACK BATTLE PLANNER */}
          {activeTab === 'planner' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left Column: Target + Doctrine + Force Sliders */}
              <div className="lg:col-span-7 space-y-3">
                {/* Target Switcher */}
                <div className="rounded-xl bg-slate-900 border border-white/10 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">١. اختيار الهدف الاستراتيجي</span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setTargetKind('nation')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          targetKind === 'nation'
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        الدول الأجنبية
                      </button>
                      <button
                        onClick={() => setTargetKind('player')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          targetKind === 'player'
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        إمبراطوريات اللاعبين
                      </button>
                    </div>
                  </div>

                  {targetKind === 'nation' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {state.military.nations.map((nat) => (
                        <button
                          key={nat.id}
                          onClick={() => setSelectedNationId(nat.id)}
                          className={`text-right rounded-lg p-2 border transition-colors ${
                            selectedNationId === nat.id
                              ? 'bg-rose-500/20 border-rose-400'
                              : 'bg-slate-800/80 border-white/10 hover:bg-slate-800'
                          }`}
                        >
                          <div className="text-[11px] font-bold text-white truncate">{nat.nameAr}</div>
                          <div className="flex items-center justify-between text-[10px] text-slate-400 mt-0.5 tabular-nums">
                            <span>قوة: {nat.armyPower + nat.airPower + nat.navyPower}</span>
                            <span className={nat.status === 'war' ? 'text-rose-400 font-bold' : ''}>
                              {STATUS_META[nat.status]?.label}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : !isAuthVerified ? (
                    <div className="rounded-lg bg-slate-800/70 p-3 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-300">
                        سجّل دخولك بحساب Google لاستعراض إمبراطوريات اللاعبين الآخرين والهجوم عليها.
                      </span>
                      <button
                        onClick={onSignInGoogle}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs shrink-0"
                      >
                        تسجيل الدخول
                      </button>
                    </div>
                  ) : cloudLoading ? (
                    <div className="text-xs text-slate-400 py-2">جاري تحميل قائمة الإمبراطوريات...</div>
                  ) : publicEmpires.length === 0 ? (
                    <div className="text-xs text-slate-400 py-2">
                      لا توجد إمبراطوريات لاعبين مسجلة بعد — ادعُ أصدقاءك أو هاجم الدول الأجنبية!
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                      {publicEmpires.map((emp) => (
                        <button
                          key={emp.ownerUid}
                          onClick={() => setSelectedPlayerUid(emp.ownerUid)}
                          className={`text-right rounded-lg p-2 border ${
                            selectedPlayer?.ownerUid === emp.ownerUid
                              ? 'bg-rose-500/20 border-rose-400'
                              : 'bg-slate-800/80 border-white/10'
                          }`}
                        >
                          <div className="text-xs font-bold text-white truncate">
                            {emp.allianceTag ? `[${emp.allianceTag}] ` : ''}
                            {emp.empireName}
                          </div>
                          <div className="text-[10px] text-slate-400 tabular-nums">
                            القائد: {emp.commanderName} · قوة {emp.militaryPower}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Doctrine Selection */}
                <div className="rounded-xl bg-slate-900 border border-white/10 p-3 space-y-2">
                  <span className="text-xs font-bold text-white">٢. رسم خطة الهجوم والتكتيك العسكري</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {BATTLE_DOCTRINES.map((doc) => (
                      <button
                        key={doc.id}
                        onClick={() => setDoctrine(doc.id)}
                        className={`text-right rounded-lg p-2 border transition-colors ${
                          doctrine === doc.id
                            ? 'bg-amber-500/20 border-amber-400'
                            : 'bg-slate-800/80 border-white/10 hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-xs font-bold text-white">{doc.nameAr}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{doc.descAr}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Exact Force Allocation */}
                <div className="rounded-xl bg-slate-900 border border-white/10 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">٣. تعيين أعداد الجيوش والطائرات والسفن</span>
                    <button
                      onClick={() => {
                        setTroopsAlloc(state.military.arsenal.troops);
                        setTanksAlloc(state.military.arsenal.tanks);
                        setJetsAlloc(state.military.arsenal.jets);
                        setWarshipsAlloc(state.military.arsenal.warships);
                        setMissilesAlloc(state.military.arsenal.missiles);
                      }}
                      className="text-[11px] font-bold text-amber-300 hover:underline"
                    >
                      تعبئة كاملة
                    </button>
                  </div>

                  {(
                    [
                      { label: 'قوات المشاة', val: troopsAlloc, max: state.military.arsenal.troops, set: setTroopsAlloc, icon: Users },
                      { label: 'الدبابات والمدرعات', val: tanksAlloc, max: state.military.arsenal.tanks, set: setTanksAlloc, icon: Shield },
                      { label: 'الطائرات المقاتلة', val: jetsAlloc, max: state.military.arsenal.jets, set: setJetsAlloc, icon: Plane },
                      { label: 'السفن الحربية', val: warshipsAlloc, max: state.military.arsenal.warships, set: setWarshipsAlloc, icon: Ship },
                      { label: 'الصواريخ الباليستية', val: missilesAlloc, max: state.military.arsenal.missiles, set: setMissilesAlloc, icon: Rocket },
                    ] as const
                  ).map((row) => {
                    const Icon = row.icon;
                    return (
                      <div key={row.label} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="flex items-center gap-1.5 text-slate-200 font-bold">
                            <Icon className="w-3.5 h-3.5 text-amber-400" />
                            {row.label}
                          </span>
                          <span className="font-bold text-amber-300 tabular-nums">
                            {row.val} / {row.max}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={row.max}
                          value={row.val}
                          onChange={(e) => row.set(Number(e.target.value))}
                          className="w-full accent-rose-500"
                        />
                      </div>
                    );
                  })}

                  <label className="flex items-center gap-2 pt-1 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={callAllies}
                      onChange={(e) => setCallAllies(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    <span>استدعاء الدول الحليفة للمشاركة في الهجوم (+دعم عسكري مشترك)</span>
                  </label>
                </div>
              </div>

              {/* Right Column: Live Tactical Assessment + Execute + History */}
              <div className="lg:col-span-5 space-y-3">
                <div className="rounded-xl bg-slate-900 border border-rose-500/35 p-3.5 space-y-3">
                  <h3 className="text-xs font-extrabold text-rose-300 flex items-center gap-1.5">
                    <Crosshair className="w-4 h-4" />
                    تقدير غرفة العمليات قبل إطلاق الهجوم
                  </h3>

                  <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                    <div className="rounded-lg bg-slate-800 p-2.5">
                      <div className="text-[10px] text-slate-400">قوة هجومك المخطط</div>
                      <div className="text-base font-extrabold text-emerald-400">{planPreview.attackPower}</div>
                    </div>
                    <div className="rounded-lg bg-slate-800 p-2.5">
                      <div className="text-[10px] text-slate-400">دفاعات {currentPlan.targetName}</div>
                      <div className="text-base font-extrabold text-rose-400">{planPreview.defensePower}</div>
                    </div>
                    <div className="rounded-lg bg-slate-800 p-2.5">
                      <div className="text-[10px] text-slate-400">احتمال الانتصار</div>
                      <div className="text-base font-extrabold text-amber-300">{planPreview.winProbability}%</div>
                    </div>
                    <div className="rounded-lg bg-slate-800 p-2.5">
                      <div className="text-[10px] text-slate-400">الغنائم المتوقعة</div>
                      <div className="text-base font-extrabold text-cyan-300">+{planPreview.expectedLootCoins}</div>
                    </div>
                  </div>

                  {planPreview.alliedSupportPower > 0 && (
                    <div className="text-[11px] text-emerald-300 bg-emerald-950/50 border border-emerald-500/30 rounded-lg px-2.5 py-1.5">
                      مساندة الحلفاء النشطين: +{planPreview.alliedSupportPower} قوة إضافية
                    </div>
                  )}

                  {planPreview.warnings.length > 0 && (
                    <div className="space-y-1">
                      {planPreview.warnings.map((w, i) => (
                        <div
                          key={i}
                          className="flex items-start gap-1.5 text-[11px] text-amber-200 bg-amber-950/40 border border-amber-500/30 rounded-lg px-2.5 py-1.5"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    disabled={Boolean(totalForcesSent <= 0 || (targetKind === 'player' && !selectedPlayer))}
                    onClick={() => onExecuteAttack(currentPlan)}
                    className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg"
                  >
                    <Rocket className="w-4 h-4" />
                    <span>تنفيذ الهجوم المخطط وإطلاق الصواريخ</span>
                  </button>
                </div>

                {/* Recent Battle Logs */}
                <div className="rounded-xl bg-slate-900 border border-white/10 p-3 space-y-2">
                  <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-sky-400" />
                    سجل المعارك والعمليات العسكرية
                  </h4>
                  {state.military.battleLogs.length === 0 && cloudReports.length === 0 ? (
                    <p className="text-[11px] text-slate-400">لم تبدأ أي عمليات عسكرية بعد.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto custom-scroll">
                      {state.military.battleLogs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-lg bg-slate-800/80 border border-white/5 p-2 text-[11px] space-y-0.5"
                        >
                          <div className="flex items-center justify-between font-bold">
                            <span className="text-white">ضد {log.targetName} ({log.doctrineLabel})</span>
                            <span
                              className={
                                log.outcome === 'victory'
                                  ? 'text-emerald-400'
                                  : log.outcome === 'stalemate'
                                    ? 'text-amber-300'
                                    : 'text-rose-400'
                              }
                            >
                              {log.outcome === 'victory'
                                ? 'انتصار ساحق'
                                : log.outcome === 'stalemate'
                                  ? 'تعادل تكتيكي'
                                  : 'انسحاب'}
                            </span>
                          </div>
                          <div className="text-slate-400">{log.casualtiesSummary}</div>
                          {log.lootCoins > 0 && (
                            <div className="text-amber-300 font-bold tabular-nums">
                              الغنائم: +{log.lootCoins} عملة {log.lootGems > 0 ? `· +${log.lootGems} جوهرة` : ''}
                            </div>
                          )}
                        </div>
                      ))}
                      {cloudReports.slice(0, 5).map((rep) => (
                        <div
                          key={rep.id}
                          className="rounded-lg bg-slate-950/80 border border-sky-500/20 p-2 text-[10px] text-slate-300"
                        >
                          [تقرير عالمي] {rep.attackerEmpire} هاجم {rep.targetName} ({rep.doctrine}) ·{' '}
                          {rep.outcome === 'victory' ? 'انتصار' : 'معركة'}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: DIPLOMACY & CLOUD ALLIANCES */}
          {activeTab === 'diplomacy' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-bold text-white mb-2">
                  المفاوضات الدبلوماسية والعلاقات الدولية (سياسة، تجارة، تحالفات، عقوبات، وحرب)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {state.military.nations.map((nat) => {
                    const meta = STATUS_META[nat.status] || STATUS_META.neutral;
                    const relPct = Math.round(((nat.relation + 100) / 200) * 100);
                    return (
                      <div
                        key={nat.id}
                        className="rounded-xl bg-slate-900 border border-white/10 p-3 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: nat.colorHex }}
                              />
                              <h4 className="text-xs font-extrabold text-white">{nat.nameAr}</h4>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {nat.leaderAr} · {nat.ideologyAr}
                            </p>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] text-slate-400 tabular-nums">
                            <span>مستوى العلاقة: {nat.relation}</span>
                            <span>
                              جيش {nat.armyPower} · جو {nat.airPower} · بحر {nat.navyPower} · عدوانية {nat.aggression}%
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden">
                            <div
                              className={`h-full ${
                                nat.relation >= 25
                                  ? 'bg-emerald-500'
                                  : nat.relation >= -15
                                    ? 'bg-amber-400'
                                    : 'bg-rose-500'
                              }`}
                              style={{ width: `${relPct}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                          <button
                            onClick={() => onDiplomacyAction(nat.id, 'economic_aid')}
                            className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300"
                          >
                            منحة اقتصادية (٤٥٠)
                          </button>
                          <button
                            onClick={() => onDiplomacyAction(nat.id, 'trade_pact')}
                            className="px-2 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/30 text-sky-300"
                          >
                            {nat.tradePact ? 'اتفاقية تجارة ✓' : 'اتفاقية تجارة'}
                          </button>
                          <button
                            onClick={() => onDiplomacyAction(nat.id, 'non_aggression')}
                            className="px-2 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/30 text-indigo-300"
                          >
                            {nat.nonAggression ? 'عدم اعتداء ✓' : 'ميثاق عدم اعتداء'}
                          </button>
                          <button
                            onClick={() => onDiplomacyAction(nat.id, 'military_alliance')}
                            className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-amber-300"
                          >
                            {nat.militaryAlliance ? 'حليف عسكري ✓' : 'تحالف عسكري'}
                          </button>
                          {nat.status === 'war' ? (
                            <button
                              onClick={() => onDiplomacyAction(nat.id, 'peace_treaty')}
                              className="px-2 py-1 rounded-lg bg-teal-500/20 hover:bg-teal-500/35 text-teal-200"
                            >
                              معاهدة سلام (٦٠٠)
                            </button>
                          ) : (
                            <button
                              onClick={() => onDiplomacyAction(nat.id, 'sanctions')}
                              className="px-2 py-1 rounded-lg bg-orange-500/15 hover:bg-orange-500/30 text-orange-300"
                            >
                              عقوبات
                            </button>
                          )}
                          <button
                            onClick={() => onDiplomacyAction(nat.id, 'espionage')}
                            className="px-2 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/30 text-purple-300"
                          >
                            تجسس (٣٥٠)
                          </button>
                          {nat.status !== 'war' && (
                            <button
                              onClick={() => onDiplomacyAction(nat.id, 'declare_war')}
                              className="px-2 py-1 rounded-lg bg-rose-600/25 hover:bg-rose-600/45 text-rose-200"
                            >
                              إعلان الحرب
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setTargetKind('nation');
                              setSelectedNationId(nat.id);
                              setActiveTab('planner');
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white"
                          >
                            تخطيط هجوم
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* International Player Alliances (Firestore) */}
              <div className="rounded-xl bg-slate-900 border border-white/10 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Globe2 className="w-4 h-4 text-emerald-400" />
                    التحالفات الدولية المشتركة بين اللاعبين (قاعدة بيانات سحابية)
                  </h3>
                  {state.military.allianceName && (
                    <span className="text-xs font-bold text-emerald-300">
                      تحالفك: {state.military.allianceName} [{state.military.allianceTag}]
                    </span>
                  )}
                </div>

                {!isAuthVerified ? (
                  <div className="flex items-center justify-between gap-2 bg-slate-800/80 rounded-xl p-3">
                    <span className="text-xs text-slate-300">
                      سجّل دخولك بحساب Google لتأسيس تحالف دولي أو الانضمام لتحالفات اللاعبين.
                    </span>
                    <button
                      onClick={onSignInGoogle}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs shrink-0"
                    >
                      دخول Google
                    </button>
                  </div>
                ) : (
                  <>
                    <form onSubmit={handleCreateAlliance} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="text"
                        maxLength={40}
                        value={newAllianceName}
                        onChange={(e) => setNewAllianceName(e.target.value)}
                        placeholder="اسم التحالف الدولي..."
                        className="sm:col-span-2 bg-slate-800 border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
                      />
                      <input
                        type="text"
                        maxLength={6}
                        value={newAllianceTag}
                        onChange={(e) => setNewAllianceTag(e.target.value)}
                        placeholder="الرمز (مثل ARAB)"
                        className="bg-slate-800 border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
                      />
                      <div className="flex gap-1.5">
                        <select
                          value={newAllianceDoctrine}
                          onChange={(e) =>
                            setNewAllianceDoctrine(e.target.value as CloudAlliance['doctrine'])
                          }
                          className="bg-slate-800 border border-white/15 rounded-lg px-2 py-2 text-xs text-white"
                        >
                          <option value="defense">دفاع مشترك</option>
                          <option value="trade">اتحاد تجاري</option>
                          <option value="conquest">حلف عسكري</option>
                        </select>
                        <button
                          type="submit"
                          disabled={Boolean(!newAllianceName.trim() || allianceBusy)}
                          className="px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 text-slate-950 font-bold text-xs shrink-0"
                        >
                          تأسيس
                        </button>
                      </div>
                    </form>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {alliances.map((al) => {
                        const isMember = state.military.allianceId === al.id;
                        return (
                          <div
                            key={al.id}
                            className="rounded-lg bg-slate-800/80 border border-white/10 p-2.5 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="text-xs font-bold text-white">
                                [{al.tag}] {al.name}
                              </div>
                              <div className="text-[10px] text-slate-400 tabular-nums">
                                الأعضاء: {al.memberCount}
                              </div>
                            </div>
                            <button
                              disabled={Boolean(isMember || allianceBusy)}
                              onClick={() => handleJoinAlliance(al)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                                isMember
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                              }`}
                            >
                              {isMember ? 'منضم' : 'انضمام'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: REAL-TIME GLOBAL WORLD CHAT */}
          {activeTab === 'chat' && (
            <div className="flex flex-col h-[58vh] min-h-[340px] rounded-xl bg-slate-900 border border-white/10 overflow-hidden">
              <div className="px-3 py-2 border-b border-white/10 bg-slate-950/60 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {CHANNEL_LABELS.map((ch) => (
                    <button
                      key={ch.id}
                      onClick={() => setChatChannel(ch.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                        chatChannel === ch.id
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-400 hidden sm:inline">
                  دردشة مباشرة متزامنة عبر Firebase
                </span>
              </div>

              {!isAuthVerified ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <MessageSquare className="w-10 h-10 text-amber-400" />
                  <h3 className="text-sm font-bold text-white">الدردشة العالمية المباشرة بين القادة</h3>
                  <p className="text-xs text-slate-400 max-w-md">
                    سجّل الدخول بحساب Google للمشاركة في الدردشة العالمية، وتنسيق التحالفات، وحفظ إمبراطوريتك في السحابة، ومواجهة اللاعبين الآخرين.
                  </p>
                  <button
                    onClick={onSignInGoogle}
                    className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-2"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>تسجيل الدخول بحساب Google</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex-1 overflow-y-auto custom-scroll p-3 space-y-2">
                    {visibleChatMessages.length === 0 ? (
                      <div className="text-center text-xs text-slate-400 py-8">
                        لا توجد رسائل في هذه القناة بعد — كن أول قائد يرسل برقية دبلوماسية!
                      </div>
                    ) : (
                      visibleChatMessages.map((msg) => {
                        const mine = msg.senderUid === user?.uid;
                        return (
                          <div
                            key={msg.id}
                            className={`rounded-xl p-2.5 border max-w-[88%] ${
                              mine
                                ? 'mr-auto bg-amber-500/15 border-amber-400/30'
                                : 'ml-auto bg-slate-800/90 border-white/10'
                            }`}
                          >
                            <div className="flex items-center gap-2 text-[10px] font-bold">
                              <span className="text-amber-300">
                                {msg.allianceTag ? `[${msg.allianceTag}] ` : ''}
                                {msg.empireName}
                              </span>
                              <span className="text-slate-400">({msg.senderName})</span>
                              <span className="text-sky-400">
                                {CHANNEL_LABELS.find((c) => c.id === msg.channel)?.label}
                              </span>
                            </div>
                            <p className="text-xs text-white mt-1 leading-relaxed break-words">
                              {msg.text}
                            </p>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <form
                    onSubmit={handleSendChat}
                    className="p-2.5 border-t border-white/10 bg-slate-950/70 flex items-center gap-2"
                  >
                    <input
                      type="text"
                      maxLength={280}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="أرسل رسالة عالمية أو إعلان تحالف..."
                      className="flex-1 bg-slate-800 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={Boolean(!chatInput.trim() || chatSending)}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-xs flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>إرسال</span>
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
