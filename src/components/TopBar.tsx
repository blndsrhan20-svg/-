import React from 'react';
import {
  Camera,
  CloudRain,
  Coins,
  Droplets,
  Gem,
  Globe2,
  KeyRound,
  Maximize2,
  Moon,
  Pause,
  Play,
  Settings,
  Smile,
  Sun,
  Swords,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { CityMetricsSummary } from '../simulation/citySim';
import { CameraPreset } from '../three/CityEngine';
import { CitySettings } from '../types/game';
import { DrawerTab } from './SideDrawer';

interface TopBarProps {
  cityName: string;
  empireName: string;
  money: number;
  gems: number;
  keysCount: number;
  timeOfDay: number;
  summary: CityMetricsSummary;
  militaryPower: number;
  settings: CitySettings;
  onOpenDrawer: (tab: DrawerTab) => void;
  onOpenWarRoom: () => void;
  onCycleSpeed: () => void;
  onToggleMute: () => void;
  onCycleCamera: (preset: CameraPreset) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  cityName,
  money,
  gems,
  keysCount,
  timeOfDay,
  summary,
  militaryPower,
  settings,
  onOpenDrawer,
  onOpenWarRoom,
  onCycleSpeed,
  onToggleMute,
  onCycleCamera,
}) => {
  const isNight = timeOfDay < 6 || timeOfDay > 19;
  const powerSvc = summary.services.find((s) => s.key === 'power');
  const waterSvc = summary.services.find((s) => s.key === 'water');
  const powerOk = !powerSvc || powerSvc.demand === 0 || powerSvc.ratio >= 1;
  const waterOk = !waterSvc || waterSvc.demand === 0 || waterSvc.ratio >= 1;

  const [presetIdx, setPresetIdx] = React.useState(0);
  const presets: CameraPreset[] = ['overview', 'closeup', 'topdown'];

  const handleCameraClick = () => {
    const next = (presetIdx + 1) % presets.length;
    setPresetIdx(next);
    onCycleCamera(presets[next]);
  };

  const handleFullscreenLandscape = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        const orient = screen.orientation as unknown as { lock?: (mode: string) => Promise<void> };
        await orient?.lock?.('landscape').catch(() => {});
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if unsupported in iframe
    }
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-20 p-2 sm:p-3 flex items-start justify-between gap-2">
      {/* Top-Right (RTL Start): Level Circle + Active City + Pop/Happiness + Service Ratios */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 bg-slate-900/95 border border-white/10 rounded-xl px-2 py-1.5 shadow-xl">
        <button
          onClick={() => onOpenDrawer('cities')}
          className="flex items-center gap-2 pl-2 border-l border-white/10 hover:opacity-90"
          title="تبديل المدن"
        >
          <span className="w-8 h-8 rounded-full bg-rose-500 text-white font-display font-extrabold text-sm flex items-center justify-center tabular-nums shadow">
            {summary.cityLevel}
          </span>
          <div className="text-right leading-tight">
            <div className="flex items-center gap-1 text-xs font-bold text-white">
              <Globe2 className="w-3 h-3 text-emerald-400" />
              <span className="max-w-[100px] truncate">{cityName}</span>
            </div>
            <div className="text-[10px] text-slate-400 tabular-nums">
              خبرة {summary.cityLevel}
            </div>
          </div>
        </button>

        {/* Population */}
        <button
          onClick={() => onOpenDrawer('economy')}
          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-xs font-bold text-slate-100 tabular-nums"
        >
          <Users className="w-3.5 h-3.5 text-sky-400" />
          <span>{summary.population.toLocaleString('en-US')}</span>
        </button>

        {/* Happiness */}
        <button
          onClick={() => onOpenDrawer('economy')}
          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-xs font-bold text-slate-100 tabular-nums"
        >
          <Smile
            className={`w-3.5 h-3.5 ${
              summary.happiness >= 75
                ? 'text-emerald-400'
                : summary.happiness >= 50
                  ? 'text-amber-400'
                  : 'text-rose-400'
            }`}
          />
          <span>{summary.happiness}%</span>
        </button>

        {/* Power & Water Live Supply/Demand */}
        <button
          onClick={() => onOpenDrawer('economy')}
          className="hidden sm:flex items-center gap-2 px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-[11px] font-bold tabular-nums"
          title="إنتاج/استهلاك الكهرباء والمياه"
        >
          <span className={`flex items-center gap-0.5 ${powerOk ? 'text-amber-300' : 'text-rose-400'}`}>
            <Zap className="w-3 h-3" />
            {powerSvc?.demand ?? 0}/{powerSvc?.supply ?? 0}
          </span>
          <span className={`flex items-center gap-0.5 ${waterOk ? 'text-cyan-300' : 'text-rose-400'}`}>
            <Droplets className="w-3 h-3" />
            {waterSvc?.demand ?? 0}/{waterSvc?.supply ?? 0}
          </span>
        </button>

        {/* Military Power Quick Button */}
        <button
          onClick={onOpenWarRoom}
          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/35 text-xs font-bold text-rose-200 tabular-nums"
          title="غرفة الحرب والجيوش والدبلوماسية"
        >
          <Swords className="w-3.5 h-3.5 text-rose-400" />
          <span>{militaryPower}</span>
        </button>
      </div>

      {/* Top-Left (RTL End): Currencies (Coins, Gems, Keys) + Controls */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 bg-slate-900/95 border border-white/10 rounded-xl px-2 py-1.5 shadow-xl">
        {/* Coins */}
        <button
          onClick={() => onOpenDrawer('economy')}
          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/85 hover:bg-slate-800 text-xs font-bold text-amber-300 tabular-nums"
        >
          <Coins className="w-3.5 h-3.5 text-amber-400" />
          <span>{money.toLocaleString('en-US')}</span>
          <span
            className={`hidden md:inline text-[10px] ${
              summary.economy.netPerTick >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            ({summary.economy.netPerTick >= 0 ? '+' : ''}
            {summary.economy.netPerTick})
          </span>
        </button>

        {/* Gems */}
        <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/85 text-xs font-bold text-cyan-300 tabular-nums">
          <Gem className="w-3.5 h-3.5 text-cyan-400" />
          <span>{gems}</span>
        </div>

        {/* Golden Keys */}
        <div
          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/85 text-xs font-bold text-yellow-300 tabular-nums"
          title="المفاتيح الذهبية لفتح المعالم والمدن"
        >
          <KeyRound className="w-3.5 h-3.5 text-yellow-400" />
          <span>{keysCount}</span>
        </div>

        <button
          onClick={() => onOpenDrawer('settings')}
          className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800/85 hover:bg-slate-700 text-xs font-bold text-slate-200 tabular-nums"
          title="الوقت والطقس"
        >
          {settings.weather === 'rain' || settings.weather === 'storm' ? (
            <CloudRain className="w-3.5 h-3.5 text-sky-400" />
          ) : isNight ? (
            <Moon className="w-3.5 h-3.5 text-indigo-300" />
          ) : (
            <Sun className="w-3.5 h-3.5 text-amber-400" />
          )}
          <span className="hidden lg:inline">{String(Math.floor(timeOfDay)).padStart(2, '0')}:00</span>
        </button>

        <button
          onClick={onCycleSpeed}
          className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800/85 hover:bg-slate-700 text-xs font-bold text-white tabular-nums"
          title="سرعة المحاكاة"
        >
          {settings.simSpeed === 0 ? (
            <Pause className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <Play className="w-3.5 h-3.5 text-emerald-400" />
          )}
          <span>{settings.simSpeed === 0 ? 'إيقاف' : `${settings.simSpeed}x`}</span>
        </button>

        <button
          onClick={handleCameraClick}
          className="p-1.5 rounded-lg bg-slate-800/85 hover:bg-slate-700 text-slate-200"
          title="تغيير زاوية الكاميرا"
        >
          <Camera className="w-4 h-4" />
        </button>

        <button
          onClick={onToggleMute}
          className="p-1.5 rounded-lg bg-slate-800/85 hover:bg-slate-700 text-slate-200"
          title={settings.muted ? 'تشغيل الصوت' : 'كتم الصوت'}
        >
          {settings.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          onClick={handleFullscreenLandscape}
          className="p-1.5 rounded-lg bg-slate-800/85 hover:bg-slate-700 text-slate-200"
          title="وضع ملء الشاشة بالعرض"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        <button
          onClick={() => onOpenDrawer('settings')}
          className="p-1.5 rounded-lg bg-slate-800/85 hover:bg-slate-700 text-slate-200"
          title="الإعدادات والحفظ"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
