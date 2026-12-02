import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { AcademyLogo } from './AcademyLogo';

export function AcademyFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#070B14] text-[#E5E7EB]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-3.5">
            <div className="rounded-xl border border-white/10 bg-[#0D1525] p-2">
              <AcademyLogo size="md" />
            </div>
            <div>
              <p className="font-display text-base font-semibold text-white tracking-tight">
                Maayer Doya Academy
              </p>
              <p className="font-bengali text-sm text-slate-300">মায়ের দোয়া একাডেমি</p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-300">
            <Link to="/" className="hover:text-[#22D3EE] transition-colors whitespace-nowrap">
              Home
            </Link>
            <Link to="/notices" className="hover:text-[#22D3EE] transition-colors whitespace-nowrap">
              Notice Board
            </Link>
            <Link to="/#programs" className="hover:text-[#22D3EE] transition-colors whitespace-nowrap">
              SSC & HSC Batches
            </Link>
            <Link to="/#admission" className="hover:text-[#22D3EE] transition-colors whitespace-nowrap">
              Online Admission
            </Link>
            <Link to="/student/login" className="hover:text-[#22D3EE] transition-colors whitespace-nowrap">
              Student Login
            </Link>
            <Link to="/admin/login" className="hover:text-[#22D3EE] transition-colors whitespace-nowrap">
              Admin Login
            </Link>
          </nav>
        </div>

        <div className="mt-8 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm">
          <p className="text-slate-300 font-medium">
            This Website Powered By Safiul Islam and Sir Rabin
          </p>

          <a
            href="https://wa.me/8801792587719"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-[#22D3EE] hover:text-white transition-colors font-medium"
          >
            <MessageCircle className="h-4 w-4 shrink-0" />
            <span>Contact Us: +880 1792-587719 (WhatsApp)</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
