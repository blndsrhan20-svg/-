import React from 'react';
import type { User } from 'firebase/auth';
import {
  Anchor,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Globe2,
  Handshake,
  Map as MapIcon,
  MessageSquare,
  RotateCw,
  Swords,
} from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { BottomDock } from './components/BottomDock';
import { BuildingInspector } from './components/BuildingInspector';
import { DrawerTab, SideDrawer } from './components/SideDrawer';
import { TitleOverlay } from './components/TitleOverlay';
import { TopBar } from './components/TopBar';
import { WarRoomModal, WarRoomTab } from './components/WarRoomModal';
import {
  ACHIEVEMENTS_LIST,
  BUILDING_CATALOG,
  CITY_REGIONS,
  INITIAL_DISTRICTS,
  MISSIONS_LIST,
  OFFICER_ROLE_LABELS,
  UNIT_TRAINING_DEFS,
  getUpgradeCost,
} from './data/catalog';
import {
  loadEmpireFromCloud,
  logBattleReportToCloud,
  saveEmpireToCloud,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
} from './firebase/client';
import {
  DiplomaticActionKind,
  canPlaceOnTile,
  computeMilitaryPower,
  createInitialSaveState,
  evaluateCityMetrics,
  executeBattlePlan,
  getActiveCity,
  getMilitaryFacilitySummary,
  getMissionProgress,
  getTerrainForBiome,
  isMissionUnlocked,
  loadSavedCity,
  performDiplomaticAction,
  saveCityToStorage,
} from './simulation/citySim';
import { CameraPreset, CityEngine } from './three/CityEngine';
import {
  ActiveToolMode,
  BattlePlanInput,
  CitySaveState,
  MilitaryArsenal,
  OfficerRole,
  PlacedStructure,
  ShopItem,
  TimeMode,
  WeatherType,
} from './types/game';

export default function App() {
  const [state, setState] = React.useState<CitySaveState>(() => loadSavedCity());
  const [activeTool, setActiveTool] = React.useState<ActiveToolMode>({ kind: 'inspect' });
  const [selectedUid, setSelectedUid] = React.useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [drawerTab, setDrawerTab] = React.useState<DrawerTab>('missions');
  const [warRoomOpen, setWarRoomOpen] = React.useState(false);
  const [warRoomTab, setWarRoomTab] = React.useState<WarRoomTab>('forces');
  const [user, setUser] = React.useState<User | null>(null);
  const [toast, setToast] = React.useState<{ text: string; tone: 'info' | 'warn' | 'ok' } | null>(null);
  const [isPortraitMobile, setIsPortraitMobile] = React.useState(false);

  const canvasMountRef = React.useRef<HTMLDivElement | null>(null);
  const engineRef = React.useRef<CityEngine | null>(null);
  const toastTimerRef = React.useRef<number>(0);

  React.useEffect(() => {
    const check = () => {
      setIsPortraitMobile(window.innerHeight > window.innerWidth && window.innerWidth < 768);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  React.useEffect(() => {
    const unsub = subscribeAuth((u) => setUser(u));
    return () => unsub();
  }, []);

  const showToast = React.useCallback((text: string, tone: 'info' | 'warn' | 'ok' = 'info') => {
    setToast({ text, tone });
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const activeCity = React.useMemo(() => getActiveCity(state), [state]);
  const summary = React.useMemo(() => evaluateCityMetrics(state), [state]);
  const facilitySummary = React.useMemo(() => getMilitaryFacilitySummary(state), [state]);
  const militaryPower = React.useMemo(() => computeMilitaryPower(state), [state]);

  // Next active (unlocked & unclaimed) mission for the side tracker card!
  const currentActiveMission = React.useMemo(() => {
    return (
      MISSIONS_LIST.find(
        (m) =>
          !state.claimedMissionIds.includes(m.id) &&
          isMissionUnlocked(m, state.claimedMissionIds),
      ) || null
    );
  }, [state.claimedMissionIds]);

  const currentMissionProg = React.useMemo(() => {
    if (!currentActiveMission) return { prog: 0, done: false };
    const prog = getMissionProgress(
      currentActiveMission.metric,
      summary,
      activeCity.unlockedDistrictIds.length,
      state.unlockedCityIds.length,
    );
    return { prog, done: prog >= currentActiveMission.target };
  }, [activeCity.unlockedDistrictIds.length, currentActiveMission, state.unlockedCityIds.length, summary]);

  const tileTapRef = React.useRef<(gx: number, gz: number, hitUid: string | null) => void>(() => {});

  const handleUpgrade = React.useCallback(
    (uid: string) => {
      setState((prev) => {
        const city = getActiveCity(prev);
        const idx = city.structures.findIndex((s) => s.uid === uid);
        if (idx === -1) return prev;
        const target = city.structures[idx];
        const def = BUILDING_CATALOG[target.typeId];
        if (target.constructing) {
          showToast('المبنى قيد الإنشاء حالياً', 'warn');
          return prev;
        }
        if (target.level >= def.maxLevel) {
          showToast('المبنى وصل إلى أعلى مستوى تطوير', 'info');
          return prev;
        }
        const cost = getUpgradeCost(def, target.level);
        if (prev.money < cost) {
          soundEngine.playError();
          showToast(`رصيد غير كافٍ! الترقية تتطلب ${cost} عملة`, 'warn');
          return prev;
        }
        soundEngine.playUpgradeFanfare();
        engineRef.current?.spawnBurst(target.gx, target.gz, 0xfacc15);
        const nextLevel = target.level + 1;
        const updatedStructures = [...city.structures];
        updatedStructures[idx] = {
          ...target,
          level: nextLevel,
          constructing: true,
          buildProgress: 0,
          buildDuration: Math.max(2.2, def.buildTimeSec * 0.8),
        };
        showToast(`بدأت ترقية ${def.nameAr} إلى المستوى ${nextLevel}`, 'ok');
        return {
          ...prev,
          money: prev.money - cost,
          xp: prev.xp + def.xpReward * nextLevel,
          cities: {
            ...prev.cities,
            [city.id]: { ...city, structures: updatedStructures },
          },
        };
      });
    },
    [showToast],
  );

  const handleDemolish = React.useCallback(
    (uid: string) => {
      setState((prev) => {
        const city = getActiveCity(prev);
        const target = city.structures.find((s) => s.uid === uid);
        if (!target) return prev;
        const def = BUILDING_CATALOG[target.typeId];
        const refund = Math.round(def.cost * 0.5);
        soundEngine.playDemolish();
        engineRef.current?.spawnBurst(target.gx, target.gz, 0xef4444);
        showToast(`تمت إزالة ${def.nameAr} (+${refund} عملة)`, 'info');
        return {
          ...prev,
          money: prev.money + refund,
          cities: {
            ...prev.cities,
            [city.id]: {
              ...city,
              structures: city.structures.filter((s) => s.uid !== uid),
            },
          },
        };
      });
      setSelectedUid((cur) => (cur === uid ? null : cur));
    },
    [showToast],
  );

  tileTapRef.current = (gx, gz, hitUid) => {
    if (!state.started) return;
    const terrainMap = getTerrainForBiome(activeCity.biome);

    if (activeTool.kind === 'build') {
      const def = BUILDING_CATALOG[activeTool.typeId];
      if (state.money < def.cost) {
        soundEngine.playError();
        showToast(`تحتاج إلى ${def.cost.toLocaleString('en-US')} عملة لبناء ${def.nameAr}`, 'warn');
        return;
      }
      if (def.keyCost && state.keys < def.keyCost) {
        soundEngine.playError();
        showToast(`تحتاج إلى ${def.keyCost} مفاتيح ذهبية`, 'warn');
        return;
      }
      const check = canPlaceOnTile(
        activeTool.typeId,
        gx,
        gz,
        activeCity.structures,
        activeCity.unlockedDistrictIds,
        terrainMap,
      );
      if (!check.ok) {
        soundEngine.playError();
        showToast(check.reason || 'لا يمكن البناء هنا', 'warn');
        return;
      }

      const newStruct: PlacedStructure = {
        uid: `b_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        typeId: activeTool.typeId,
        gx,
        gz,
        rotation: activeTool.rotation,
        level: 1,
        constructing: def.buildTimeSec > 0,
        buildProgress: def.buildTimeSec > 0 ? 0 : 1,
        buildDuration: def.buildTimeSec,
        createdAt: Date.now(),
      };

      soundEngine.playPlaceBuilding();
      engineRef.current?.spawnBurst(gx, gz, 0x38bdf8);
      setState((prev) => {
        const c = getActiveCity(prev);
        return {
          ...prev,
          money: prev.money - def.cost,
          keys: prev.keys - (def.keyCost || 0),
          xp: prev.xp + def.xpReward,
          cities: {
            ...prev.cities,
            [c.id]: { ...c, structures: [...c.structures, newStruct] },
          },
        };
      });
      if (!def.isRoad) {
        setSelectedUid(newStruct.uid);
      }
      return;
    }

    if (activeTool.kind === 'move') {
      const moving = activeCity.structures.find((s) => s.uid === activeTool.structureUid);
      if (!moving) {
        setActiveTool({ kind: 'inspect' });
        return;
      }
      const check = canPlaceOnTile(
        moving.typeId,
        gx,
        gz,
        activeCity.structures,
        activeCity.unlockedDistrictIds,
        terrainMap,
        moving.uid,
      );
      if (!check.ok) {
        soundEngine.playError();
        showToast(check.reason || 'موقع غير صالح', 'warn');
        return;
      }
      soundEngine.playPlaceBuilding();
      setState((prev) => {
        const c = getActiveCity(prev);
        return {
          ...prev,
          cities: {
            ...prev.cities,
            [c.id]: {
              ...c,
              structures: c.structures.map((s) => (s.uid === moving.uid ? { ...s, gx, gz } : s)),
            },
          },
        };
      });
      setActiveTool({ kind: 'inspect' });
      setSelectedUid(moving.uid);
      showToast('تم نقل المبنى بنجاح', 'ok');
      return;
    }

    if (activeTool.kind === 'upgrade') {
      if (hitUid) handleUpgrade(hitUid);
      return;
    }

    if (activeTool.kind === 'demolish') {
      if (hitUid) handleDemolish(hitUid);
      return;
    }

    if (hitUid) {
      soundEngine.playClick();
      setSelectedUid(hitUid);
    } else {
      setSelectedUid(null);
    }
  };

  React.useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new CityEngine(mount, {
      onTileTap: (gx, gz, uid) => tileTapRef.current(gx, gz, uid),
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    engineRef.current?.setTitleMode(!state.started);
    engineRef.current?.syncState({
      biome: activeCity.biome,
      structures: activeCity.structures,
      unlockedDistrictIds: activeCity.unlockedDistrictIds,
      tool: activeTool,
      selectedUid,
      timeOfDay: state.timeOfDay,
      weather: state.settings.weather,
      simSpeed: state.settings.simSpeed,
      population: summary.population,
      vehicleSkin: state.settings.vehicleSkin,
    });
  }, [
    state.started,
    activeCity,
    state.timeOfDay,
    state.settings.weather,
    state.settings.simSpeed,
    state.settings.vehicleSkin,
    activeTool,
    selectedUid,
    summary.population,
  ]);

  React.useEffect(() => {
    soundEngine.setMuted(state.settings.muted);
    soundEngine.setRainAmbience(
      state.started &&
        !state.settings.muted &&
        (state.settings.weather === 'rain' || state.settings.weather === 'storm'),
    );
  }, [state.settings.muted, state.settings.weather, state.started]);

  const economyAccumRef = React.useRef(0);
  const saveAccumRef = React.useRef(0);
  const summaryRef = React.useRef(summary);
  summaryRef.current = summary;

  React.useEffect(() => {
    if (!state.started) return;
    const interval = window.setInterval(() => {
      setState((prev) => {
        if (prev.settings.simSpeed === 0) return prev;
        const dt = 0.25 * prev.settings.simSpeed;
        const city = getActiveCity(prev);

        let changed = false;
        let completedOne = false;
        const nextStructures = city.structures.map((s) => {
          if (!s.constructing) return s;
          changed = true;
          const dur = Math.max(0.5, s.buildDuration || 3);
          const nextProg = Math.min(1, s.buildProgress + dt / dur);
          if (nextProg >= 1) {
            completedOne = true;
            return { ...s, constructing: false, buildProgress: 1 };
          }
          return { ...s, buildProgress: nextProg };
        });

        if (completedOne) {
          soundEngine.playConstructComplete();
        }

        let nextTime = prev.timeOfDay;
        if (prev.settings.timeMode === 'auto') {
          nextTime = (prev.timeOfDay + dt * 0.16) % 24;
          changed = true;
        }

        economyAccumRef.current += dt;
        let nextMoney = prev.money;
        if (economyAccumRef.current >= 3.5) {
          economyAccumRef.current = 0;
          const net = summaryRef.current.economy.netPerTick;
          nextMoney = Math.max(0, prev.money + net);
          changed = true;
        }

        saveAccumRef.current += 0.25;
        const nextState: CitySaveState = {
          ...prev,
          money: nextMoney,
          timeOfDay: nextTime,
          population: summaryRef.current.population,
          happiness: summaryRef.current.happiness,
          cityLevel: summaryRef.current.cityLevel,
          cities: {
            ...prev.cities,
            [city.id]: { ...city, structures: nextStructures },
          },
        };
        if (saveAccumRef.current >= 8) {
          saveAccumRef.current = 0;
          saveCityToStorage(nextState);
        }

        return changed ? nextState : prev;
      });
    }, 250);

    return () => clearInterval(interval);
  }, [state.started]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveTool({ kind: 'inspect' });
        setSelectedUid(null);
        setDrawerOpen(false);
        setWarRoomOpen(false);
      } else if ((e.key === 'r' || e.key === 'R') && activeTool.kind === 'build') {
        setActiveTool((prev) =>
          prev.kind === 'build' ? { ...prev, rotation: (prev.rotation + 1) & 3 } : prev,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool.kind]);

  const selectedStructure = React.useMemo(
    () => (selectedUid ? activeCity.structures.find((s) => s.uid === selectedUid) || null : null),
    [selectedUid, activeCity.structures],
  );

  const handleStartGame = (customName?: string) => {
    soundEngine.playConstructComplete();
    setState((prev) => {
      const updated = {
        ...prev,
        started: true,
        empireName: customName || prev.empireName,
      };
      saveCityToStorage(updated);
      return updated;
    });
    engineRef.current?.setCameraPreset('overview');
  };

  const handleFinishInstant = (uid: string) => {
    setState((prev) => {
      if (prev.gems < 1) return prev;
      const city = getActiveCity(prev);
      soundEngine.playConstructComplete();
      return {
        ...prev,
        gems: prev.gems - 1,
        cities: {
          ...prev.cities,
          [city.id]: {
            ...city,
            structures: city.structures.map((s) =>
              s.uid === uid ? { ...s, constructing: false, buildProgress: 1 } : s,
            ),
          },
        },
      };
    });
  };

  const handleRotateStructure = (uid: string) => {
    soundEngine.playClick();
    setState((prev) => {
      const city = getActiveCity(prev);
      return {
        ...prev,
        cities: {
          ...prev.cities,
          [city.id]: {
            ...city,
            structures: city.structures.map((s) =>
              s.uid === uid ? { ...s, rotation: (s.rotation + 1) & 3 } : s,
            ),
          },
        },
      };
    });
  };

  const handleUnlockDistrict = (districtId: string) => {
    const d = INITIAL_DISTRICTS.find((item) => item.id === districtId);
    if (!d) return;
    setState((prev) => {
      const city = getActiveCity(prev);
      if (city.unlockedDistrictIds.includes(districtId)) return prev;
      if (prev.money < d.cost) {
        soundEngine.playError();
        return prev;
      }
      soundEngine.playUpgradeFanfare();
      showToast(`تم فتح ${d.nameAr}!`, 'ok');
      return {
        ...prev,
        money: prev.money - d.cost,
        xp: prev.xp + 95,
        cities: {
          ...prev.cities,
          [city.id]: {
            ...city,
            unlockedDistrictIds: [...city.unlockedDistrictIds, districtId],
          },
        },
      };
    });
  };

  const handleSwitchCity = (cityId: string) => {
    if (!state.unlockedCityIds.includes(cityId)) return;
    soundEngine.playConstructComplete();
    setSelectedUid(null);
    setActiveTool({ kind: 'inspect' });
    setState((prev) => ({ ...prev, activeCityId: cityId }));
    const reg = CITY_REGIONS.find((r) => r.id === cityId);
    if (reg) showToast(`مرحباً بك في ${reg.nameAr}!`, 'ok');
  };

  const handleUnlockCity = (cityId: string) => {
    const reg = CITY_REGIONS.find((r) => r.id === cityId);
    if (!reg) return;
    setState((prev) => {
      if (prev.unlockedCityIds.includes(cityId)) return prev;
      if (prev.money < reg.unlockCost || prev.keys < reg.unlockKeys) {
        soundEngine.playError();
        return prev;
      }
      soundEngine.playUpgradeFanfare();
      showToast(`تم فتح مدينة ${reg.nameAr} الجديدة!`, 'ok');
      return {
        ...prev,
        money: prev.money - reg.unlockCost,
        keys: prev.keys - reg.unlockKeys,
        xp: prev.xp + 250,
        activeCityId: cityId,
        unlockedCityIds: [...prev.unlockedCityIds, cityId],
      };
    });
  };

  const handleClaimMission = (missionId: string) => {
    const m = MISSIONS_LIST.find((item) => item.id === missionId);
    if (!m) return;
    setState((prev) => {
      if (prev.claimedMissionIds.includes(missionId)) return prev;
      if (!isMissionUnlocked(m, prev.claimedMissionIds)) return prev;
      soundEngine.playCoins();
      showToast(`مهمة مكتملة! +${m.rewardCoins} عملة و+${m.rewardKeys} مفتاح`, 'ok');
      return {
        ...prev,
        money: prev.money + m.rewardCoins,
        gems: prev.gems + m.rewardGems,
        keys: prev.keys + m.rewardKeys,
        xp: prev.xp + m.rewardXp,
        claimedMissionIds: [...prev.claimedMissionIds, missionId],
      };
    });
  };

  const handleClaimAchievement = (achievementId: string) => {
    const a = ACHIEVEMENTS_LIST.find((item) => item.id === achievementId);
    if (!a) return;
    setState((prev) => {
      if (prev.claimedAchievementIds.includes(achievementId)) return prev;
      soundEngine.playCoins();
      showToast(`إنجاز "${a.titleAr}": +${a.rewardGems} جوهرة`, 'ok');
      return {
        ...prev,
        gems: prev.gems + a.rewardGems,
        keys: prev.keys + a.rewardKeys,
        claimedAchievementIds: [...prev.claimedAchievementIds, achievementId],
      };
    });
  };

  const handleSendCargoShip = () => {
    if (Date.now() < state.cargoCooldownUntil) return;
    soundEngine.playCoins();
    showToast('وصلت سفينة الشحن! +٤٠٠ عملة و+١ مفتاح ذهبي', 'ok');
    setState((prev) => ({
      ...prev,
      money: prev.money + 400,
      keys: prev.keys + 1,
      xp: prev.xp + 35,
      cargoCooldownUntil: Date.now() + 25000,
    }));
  };

  const handleBuyShopItem = (item: ShopItem) => {
    setState((prev) => {
      if (prev.gems < item.gemCost) {
        soundEngine.playError();
        showToast('لا توجد جواهر كافية', 'warn');
        return prev;
      }
      soundEngine.playCoins();
      if (item.kind === 'coins' && item.coinsGrant) {
        showToast(`تمت إضافة ${item.coinsGrant.toLocaleString('en-US')} عملة`, 'ok');
        return { ...prev, gems: prev.gems - item.gemCost, money: prev.money + item.coinsGrant };
      }
      if (item.kind === 'keys' && item.keysGrant) {
        showToast(`تمت إضافة ${item.keysGrant} مفاتيح ذهبية`, 'ok');
        return { ...prev, gems: prev.gems - item.gemCost, keys: prev.keys + item.keysGrant };
      }
      const nextSkin =
        item.id === 'shop_vehicle_luxury'
          ? 'luxury'
          : item.id === 'shop_vehicle_futuristic'
            ? 'futuristic'
            : prev.settings.vehicleSkin;

      showToast(`تم شراء ${item.titleAr} بنجاح!`, 'ok');
      return {
        ...prev,
        gems: prev.gems - item.gemCost,
        purchasedShopIds: [...prev.purchasedShopIds, item.id],
        settings: { ...prev.settings, vehicleSkin: nextSkin },
      };
    });
    if (item.buildingId) {
      setActiveTool({ kind: 'build', typeId: item.buildingId, rotation: 0 });
    }
  };

  const handleTimeMode = (mode: TimeMode) => {
    soundEngine.playClick();
    const fixedHour: Record<Exclude<TimeMode, 'auto'>, number> = {
      sunrise: 6.4,
      day: 12.5,
      sunset: 17.8,
      night: 22.5,
    };
    setState((prev) => ({
      ...prev,
      timeOfDay: mode === 'auto' ? prev.timeOfDay : fixedHour[mode],
      settings: { ...prev.settings, timeMode: mode },
    }));
  };

  const handleWeather = (weather: WeatherType) => {
    soundEngine.playClick();
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, weather },
    }));
  };

  const handleSignInGoogle = async () => {
    try {
      const signedUser = await signInWithGoogle();
      showToast(`مرحباً بالقائد ${signedUser.displayName || 'الأعلى'}!`, 'ok');
    } catch {
      soundEngine.playError();
      showToast('تعذر تسجيل الدخول بحساب Google', 'warn');
    }
  };

  const handleSignOutGoogle = async () => {
    try {
      await signOutUser();
      showToast('تم تسجيل الخروج من الحساب السحابي', 'info');
    } catch {
      // ignore
    }
  };

  const handleCloudSave = async (overrideState?: CitySaveState) => {
    if (!user || !user.emailVerified) {
      await handleSignInGoogle();
      return;
    }
    const target = overrideState || state;
    try {
      await saveEmpireToCloud(user, target, computeMilitaryPower(target));
      soundEngine.playCoins();
      showToast('تمت مزامنة وحفظ الإمبراطورية في السحابة (Firebase)!', 'ok');
    } catch {
      soundEngine.playError();
      showToast('تعذر الحفظ في السحابة حالياً', 'warn');
    }
  };

  const handleCloudLoad = async () => {
    if (!user || !user.emailVerified) {
      await handleSignInGoogle();
      return;
    }
    try {
      const cloudSave = await loadEmpireFromCloud(user);
      if (!cloudSave) {
        showToast('لا توجد نسخة محفوظة سابقاً لهذا الحساب', 'info');
        return;
      }
      const hydrated = { ...cloudSave, started: true };
      saveCityToStorage(hydrated);
      setState(hydrated);
      soundEngine.playUpgradeFanfare();
      showToast(`تم استرجاع إمبراطورية ${hydrated.empireName} من السحابة!`, 'ok');
    } catch {
      soundEngine.playError();
      showToast('تعذر استرجاع البيانات من السحابة', 'warn');
    }
  };

  const handleTrainUnit = (unitKey: keyof MilitaryArsenal) => {
    const def = UNIT_TRAINING_DEFS.find((u) => u.key === unitKey);
    if (!def) return;
    setState((prev) => {
      const fac = getMilitaryFacilitySummary(prev);
      const cap =
        unitKey === 'troops'
          ? fac.maxTroops
          : unitKey === 'tanks'
            ? fac.maxTanks
            : unitKey === 'jets'
              ? fac.maxJets
              : unitKey === 'warships'
                ? fac.maxWarships
                : unitKey === 'missiles'
                  ? fac.maxMissiles
                  : 2500;
      const cur = prev.military.arsenal[unitKey];
      if (cur >= cap) {
        soundEngine.playError();
        showToast('السعة الاستيعابية للقواعد ممتلئة — طوّر القاعدة لزيادتها', 'warn');
        return prev;
      }
      if (prev.money < def.coinCost || prev.military.arsenal.armsStock < def.armsCost) {
        soundEngine.playError();
        showToast('الموارد أو الذخيرة غير كافية للتسليح', 'warn');
        return prev;
      }
      soundEngine.playUpgradeFanfare();
      const nextVal = Math.min(cap, cur + def.batch);
      showToast(`تم تجهيز +${def.batch} من ${def.nameAr}!`, 'ok');
      return {
        ...prev,
        money: prev.money - def.coinCost,
        xp: prev.xp + 30,
        military: {
          ...prev.military,
          arsenal: {
            ...prev.military.arsenal,
            armsStock: prev.military.arsenal.armsStock - def.armsCost,
            [unitKey]: nextVal,
          },
        },
      };
    });
  };

  const handleRecruitOfficer = (officerId: string) => {
    const off = state.military.officers.find((o) => o.id === officerId);
    if (!off || off.recruited) return;
    if (state.money < off.hireCost) {
      soundEngine.playError();
      showToast(`يتطلب توظيف ${off.nameAr} مبلغ ${off.hireCost} عملة`, 'warn');
      return;
    }
    soundEngine.playDiplomacyChime();
    showToast(`تم تعيين ${off.nameAr} في القيادة العسكرية!`, 'ok');
    setState((prev) => ({
      ...prev,
      money: prev.money - off.hireCost,
      xp: prev.xp + 45,
      military: {
        ...prev.military,
        officers: prev.military.officers.map((o) =>
          o.id === officerId ? { ...o, recruited: true, assignedRole: o.specialty } : o,
        ),
      },
    }));
  };

  const handleAssignOfficer = (officerId: string, role: OfficerRole) => {
    soundEngine.playClick();
    setState((prev) => ({
      ...prev,
      military: {
        ...prev.military,
        officers: prev.military.officers.map((o) =>
          o.id === officerId ? { ...o, assignedRole: role } : o,
        ),
      },
    }));
    showToast(`تم تحديث المنصب إلى: ${OFFICER_ROLE_LABELS[role]}`, 'info');
  };

  const handleExecuteAttack = (plan: BattlePlanInput) => {
    const res = executeBattlePlan(state, plan);
    saveCityToStorage(res.nextState);
    setState(res.nextState);
    setWarRoomOpen(false);

    // Real-time 3D Combat Missiles + Sound Choreography (Gunfire, Missiles, Bombs!)
    soundEngine.playAirRaidSiren();
    soundEngine.playMissileLaunch();
    window.setTimeout(() => soundEngine.playGunfireBurst(), 320);
    window.setTimeout(() => soundEngine.playBombExplosion(), 1250);
    window.setTimeout(() => soundEngine.playBombExplosion(), 1650);
    engineRef.current?.triggerCombatStrikeEffects(plan.missiles, plan.jets);

    if (res.outcome === 'victory') {
      showToast(
        `انتصار عسكري ضد ${plan.targetName}! غنائم: +${res.lootCoins} عملة و+${res.lootGems} جوهرة`,
        'ok',
      );
    } else if (res.outcome === 'stalemate') {
      showToast(`معركة متكافئة ضد ${plan.targetName} · غنائم +${res.lootCoins} عملة`, 'info');
    } else {
      showToast(`تراجع تكتيكي أمام دفاعات ${plan.targetName} — أعد التخطيط!`, 'warn');
    }

    if (user && user.emailVerified) {
      void logBattleReportToCloud(user, {
        attackerEmpire: res.nextState.empireName,
        targetName: plan.targetName,
        targetKind: plan.targetKind,
        doctrine: res.doctrineLabel,
        troopsSent: plan.troops,
        jetsSent: plan.jets,
        warshipsSent: plan.warships,
        missilesSent: plan.missiles,
        outcome: res.outcome,
        lootCoins: res.lootCoins,
      });
      void saveEmpireToCloud(user, res.nextState, computeMilitaryPower(res.nextState));
    }
  };

  const handleDiplomacyAction = (nationId: string, action: DiplomaticActionKind) => {
    const res = performDiplomaticAction(state, nationId, action);
    if (!res.ok) {
      soundEngine.playError();
      showToast(res.message, 'warn');
      return;
    }
    if (action === 'declare_war') {
      soundEngine.playAirRaidSiren();
    } else {
      soundEngine.playDiplomacyChime();
    }
    saveCityToStorage(res.nextState);
    setState(res.nextState);
    showToast(res.message, action === 'declare_war' ? 'warn' : 'ok');
  };

  const handleAllianceUpdated = (allianceId: string, allianceTag: string, allianceName: string) => {
    soundEngine.playDiplomacyChime();
    setState((prev) => {
      const updated: CitySaveState = {
        ...prev,
        military: {
          ...prev.military,
          allianceId,
          allianceTag,
          allianceName,
        },
      };
      saveCityToStorage(updated);
      if (user && user.emailVerified) {
        void saveEmpireToCloud(user, updated, computeMilitaryPower(updated));
      }
      return updated;
    });
    showToast(`أصبحت الآن عضواً في تحالف ${allianceName} [${allianceTag}]`, 'ok');
  };

  const requestLandscapeFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen?.();
      const orient = screen.orientation as unknown as { lock?: (mode: string) => Promise<void> };
      await orient?.lock?.('landscape').catch(() => {});
    } catch {
      // ignore
    }
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Isolated 3D WebGL Viewport */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {!state.started && (
        <TitleOverlay
          cityName={state.empireName}
          hasExistingProgress={activeCity.structures.length > 6}
          onStart={handleStartGame}
        />
      )}

      {state.started && (
        <>
          <TopBar
            cityName={activeCity.nameAr}
            empireName={state.empireName}
            money={state.money}
            gems={state.gems}
            keysCount={state.keys}
            timeOfDay={state.timeOfDay}
            summary={summary}
            militaryPower={militaryPower}
            settings={state.settings}
            onOpenDrawer={(tab) => {
              soundEngine.playClick();
              setDrawerTab(tab);
              setDrawerOpen(true);
            }}
            onOpenWarRoom={() => {
              soundEngine.playClick();
              setWarRoomTab('forces');
              setWarRoomOpen(true);
            }}
            onCycleSpeed={() => {
              soundEngine.playClick();
              const order: (0 | 1 | 2 | 4)[] = [1, 2, 4, 0];
              const next = order[(order.indexOf(state.settings.simSpeed) + 1) % order.length];
              setState((prev) => ({ ...prev, settings: { ...prev.settings, simSpeed: next } }));
            }}
            onToggleMute={() => {
              setState((prev) => ({
                ...prev,
                settings: { ...prev.settings, muted: !prev.settings.muted },
              }));
            }}
            onCycleCamera={(preset: CameraPreset) => {
              soundEngine.playClick();
              engineRef.current?.setCameraPreset(preset);
            }}
          />

          {/* Landscape Orientation Prompt when on narrow Portrait Mobile */}
          {isPortraitMobile && activeTool.kind === 'inspect' && (
            <div className="pointer-events-none fixed top-14 inset-x-0 z-20 flex justify-center px-3">
              <button
                onClick={requestLandscapeFullscreen}
                className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/95 text-slate-950 text-[11px] font-bold shadow-lg"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>تدوير للوضع العرضي الأفضل</span>
              </button>
            </div>
          )}

          {/* Right-Edge SimCity-Style Vertical Rail (Missions Tracker + Cities + Cargo + Map + Stats) */}
          <div className="pointer-events-none fixed right-2.5 top-20 z-20 flex flex-col items-start gap-2">
            {/* Active Sequential Mission Card */}
            {currentActiveMission && (
              <button
                onClick={() => {
                  if (currentMissionProg.done) {
                    handleClaimMission(currentActiveMission.id);
                  } else {
                    soundEngine.playClick();
                    setDrawerTab('missions');
                    setDrawerOpen(true);
                  }
                }}
                className={`pointer-events-auto text-right rounded-xl p-2 border shadow-xl max-w-[185px] transition-colors ${
                  currentMissionProg.done
                    ? 'bg-emerald-950/95 border-emerald-400 text-emerald-100'
                    : 'bg-slate-900/95 border-amber-400/35 text-slate-100 hover:border-amber-400'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-amber-300">
                  <span className="flex items-center gap-1">
                    <ClipboardList className="w-3 h-3" />
                    المهمة النشطة
                  </span>
                  {currentMissionProg.done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                </div>
                <div className="text-[11px] font-bold mt-0.5 truncate">{currentActiveMission.titleAr}</div>
                <div className="text-[10px] text-slate-300 tabular-nums mt-0.5">
                  {currentMissionProg.done
                    ? 'اضغط للاستلام!'
                    : `${Math.min(currentMissionProg.prog, currentActiveMission.target)} / ${currentActiveMission.target}`}
                </div>
              </button>
            )}

            {/* Quick Side Action Icons */}
            <div className="pointer-events-auto flex flex-col gap-1.5 bg-slate-900/95 border border-white/10 rounded-xl p-1.5 shadow-xl">
              <button
                onClick={() => {
                  soundEngine.playClick();
                  setDrawerTab('missions');
                  setDrawerOpen(true);
                }}
                className="p-2 rounded-lg bg-slate-800/85 hover:bg-slate-700 text-amber-300"
                title="المهام المتسلسلة"
              >
                <ClipboardList className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  soundEngine.playClick();
                  setDrawerTab('cities');
                  setDrawerOpen(true);
                }}
                className="p-2 rounded-lg bg-slate-800/85 hover:bg-slate-700 text-emerald-300"
                title="مدن الإمبراطورية"
              >
                <Globe2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  soundEngine.playClick();
                  setDrawerTab('map');
                  setDrawerOpen(true);
                }}
                className="p-2 rounded-lg bg-slate-800/85 hover:bg-slate-700 text-sky-300"
                title="خريطة المدينة وتوسيع الأراضي"
              >
                <MapIcon className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  soundEngine.playClick();
                  setDrawerTab('economy');
                  setDrawerOpen(true);
                }}
                className="p-2 rounded-lg bg-slate-800/85 hover:bg-slate-700 text-indigo-300"
                title="الإحصاء والاقتصاد"
              >
                <BarChart3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  soundEngine.playClick();
                  setDrawerTab('achievements');
                  setDrawerOpen(true);
                }}
                className="p-2 rounded-lg bg-slate-800/85 hover:bg-slate-700 text-yellow-300"
                title="الإنجازات"
              >
                <Award className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  soundEngine.playClick();
                  setWarRoomTab('planner');
                  setWarRoomOpen(true);
                }}
                className="p-2 rounded-lg bg-rose-600/25 hover:bg-rose-600/45 text-rose-300"
                title="غرفة الحرب وتخطيط الهجمات"
              >
                <Swords className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  soundEngine.playClick();
                  setWarRoomTab('diplomacy');
                  setWarRoomOpen(true);
                }}
                className="p-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300"
                title="المفاوضات الدبلوماسية والتحالفات"
              >
                <Handshake className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  soundEngine.playClick();
                  setWarRoomTab('chat');
                  setWarRoomOpen(true);
                }}
                className="p-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/40 text-amber-300"
                title="الدردشة العالمية المباشرة"
              >
                <MessageSquare className="w-4 h-4" />
              </button>
              {Date.now() >= state.cargoCooldownUntil && (
                <button
                  onClick={handleSendCargoShip}
                  className="p-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950"
                  title="سفينة الشحن جاهزة!"
                >
                  <Anchor className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {toast && (
            <div className="pointer-events-none fixed top-24 inset-x-0 z-30 flex justify-center px-4">
              <div
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-xl border ${
                  toast.tone === 'warn'
                    ? 'bg-rose-950/95 border-rose-500/40 text-rose-200'
                    : toast.tone === 'ok'
                      ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-200'
                      : 'bg-slate-900/95 border-white/15 text-slate-100'
                }`}
              >
                {toast.text}
              </div>
            </div>
          )}

          {selectedStructure && activeTool.kind === 'inspect' && (
            <BuildingInspector
              structure={selectedStructure}
              allStructures={activeCity.structures}
              money={state.money}
              gems={state.gems}
              onClose={() => setSelectedUid(null)}
              onUpgrade={handleUpgrade}
              onFinishConstructionInstant={handleFinishInstant}
              onRotate={handleRotateStructure}
              onMove={(uid) => {
                setActiveTool({ kind: 'move', structureUid: uid });
                setSelectedUid(null);
              }}
              onDemolish={handleDemolish}
            />
          )}

          <BottomDock
            cityLevel={summary.cityLevel}
            money={state.money}
            gems={state.gems}
            keysCount={state.keys}
            activeTool={activeTool}
            purchasedShopIds={state.purchasedShopIds}
            onSelectTool={(tool) => {
              soundEngine.playClick();
              setActiveTool(tool);
              if (tool.kind !== 'inspect') setSelectedUid(null);
            }}
            onBuyShopItem={handleBuyShopItem}
          />

          <SideDrawer
            open={drawerOpen}
            activeTab={drawerTab}
            state={state}
            summary={summary}
            onClose={() => setDrawerOpen(false)}
            onChangeTab={(t) => {
              soundEngine.playClick();
              setDrawerTab(t);
            }}
            onSwitchCity={handleSwitchCity}
            onUnlockCity={handleUnlockCity}
            onUnlockDistrict={handleUnlockDistrict}
            onClaimMission={handleClaimMission}
            onClaimAchievement={handleClaimAchievement}
            onSendCargoShip={handleSendCargoShip}
            onUpdateTaxRate={(rate) =>
              setState((prev) => ({ ...prev, settings: { ...prev.settings, taxRate: rate } }))
            }
            onUpdateWeather={handleWeather}
            onUpdateTimeMode={handleTimeMode}
            onManualSave={() => {
              saveCityToStorage(state);
              soundEngine.playCoins();
              showToast('تم حفظ بيانات الإمبراطورية بنجاح', 'ok');
            }}
            onResetCity={() => {
              const fresh = { ...createInitialSaveState(), started: true };
              saveCityToStorage(fresh);
              setState(fresh);
              setSelectedUid(null);
              setActiveTool({ kind: 'inspect' });
              showToast('تم بدء إمبراطورية جديدة من الصفر', 'info');
            }}
            onFocusCoords={(gx, gz) => engineRef.current?.focusOnTile(gx, gz)}
            user={user}
            onSignInGoogle={() => void handleSignInGoogle()}
            onSignOutGoogle={() => void handleSignOutGoogle()}
            onCloudSave={() => void handleCloudSave()}
            onCloudLoad={() => void handleCloudLoad()}
          />

          <WarRoomModal
            open={warRoomOpen}
            initialTab={warRoomTab}
            state={state}
            facilitySummary={facilitySummary}
            militaryPower={militaryPower}
            user={user}
            onClose={() => setWarRoomOpen(false)}
            onTrainUnit={handleTrainUnit}
            onRecruitOfficer={handleRecruitOfficer}
            onAssignOfficer={handleAssignOfficer}
            onExecuteAttack={handleExecuteAttack}
            onDiplomacyAction={handleDiplomacyAction}
            onSignInGoogle={() => void handleSignInGoogle()}
            onAllianceUpdated={handleAllianceUpdated}
            onSyncCloud={() => void handleCloudSave()}
          />
        </>
      )}
    </main>
  );
}
