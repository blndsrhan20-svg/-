import React from 'react';
import { Building2, Play } from 'lucide-react';

interface TitleOverlayProps {
  cityName: string;
  hasExistingProgress: boolean;
  onStart: (customName?: string) => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  cityName,
  hasExistingProgress,
  onStart,
}) => {
  const [nameInput, setNameInput] = React.useState(cityName);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        if ((e.target as HTMLElement)?.tagName !== 'INPUT') {
          e.preventDefault();
          onStart(nameInput.trim() || cityName);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cityName, nameInput, onStart]);

  return (
    <div className="fixed inset-0 z-30 flex flex-col items-center justify-between py-10 px-4 pointer-events-none bg-gradient-to-b from-slate-950/65 via-transparent to-slate-950/80">
      {/* Top Emblem & Title */}
      <div className="pointer-events-auto text-center mt-4 space-y-3 max-w-lg">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-slate-900/90 border border-amber-400/40 flex items-center justify-center shadow-2xl">
          <svg
            viewBox="0 0 64 64"
            className="w-10 h-10 text-amber-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
          >
            <path d="M12 54V28l10-6v32M26 54V14l12-6v46M42 54V22l10 5v27" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M6 54h52" strokeLinecap="round" />
            <path d="M32 8V4" strokeLinecap="round" />
          </svg>
        </div>

        <div>
          <h1 className="text-3xl sm:text-5xl font-display font-extrabold text-white tracking-tight">
            CITY EMPIRE
          </h1>
          <p className="text-base sm:text-xl font-display font-bold text-amber-400 mt-1">
            إمبراطورية المدينة ثلاثية الأبعاد
          </p>
        </div>
      </div>

      {/* Bottom Start Card */}
      <div className="pointer-events-auto w-full max-w-sm bg-slate-900/95 border border-white/15 rounded-2xl p-5 shadow-2xl space-y-3.5 text-center">
        <div className="space-y-1.5 text-right">
          <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-amber-400" />
            <span>اسم مدينتك</span>
          </label>
          <input
            type="text"
            maxLength={26}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            className="w-full rounded-xl bg-slate-800 border border-white/10 px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
            placeholder="أدخل اسم المدينة..."
          />
        </div>

        <button
          onClick={() => onStart(nameInput.trim() || cityName)}
          className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-base flex items-center justify-center gap-2 transition-colors shadow-lg"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>{hasExistingProgress ? 'متابعة بناء مدينتك' : 'ابدأ البناء من الصفر'}</span>
        </button>

        <p className="text-[11px] text-slate-400">
          اسحب للتدوير ٣٦٠° · قرّب بالإصبعين · انقر على الأرض للبناء
        </p>
      </div>
    </div>
  );
};
