import { AcademyLogo } from './AcademyLogo';

export function LoadingScreen({ label = 'Initializing Maayer Doya Academy...' }: { label?: string }) {
  return (
    <div className="min-h-screen bg-[#070B14] text-[#E5E7EB] flex flex-col items-center justify-center p-6">
      <div className="flex flex-col items-center gap-4">
        <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-5">
          <AcademyLogo size="xl" />
        </div>
        <div className="text-center">
          <p className="text-lg font-display font-semibold text-white tracking-tight">
            Maayer Doya Academy
          </p>
          <p className="font-bengali text-sm text-[#22D3EE] mt-0.5">মায়ের দোয়া একাডেমি</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="h-4 w-4 rounded-full border-2 border-[#22D3EE]/30 border-t-[#22D3EE] animate-spin" />
          <span>{label}</span>
        </div>
      </div>
    </div>
  );
}
