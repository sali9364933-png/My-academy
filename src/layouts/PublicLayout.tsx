import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { GraduationCap, Menu, ShieldCheck, X } from 'lucide-react';
import { AcademyLogo } from '../components/AcademyLogo';
import { AcademyFooter } from '../components/AcademyFooter';

export function PublicLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [portalModalOpen, setPortalModalOpen] = useState(false);

  const navLinks: Array<{ href: string; label: string; isRoute?: boolean }> = [
    { href: '/notices', label: 'Notices', isRoute: true },
    { href: '/#about', label: 'About' },
    { href: '/#programs', label: 'Batches' },
    { href: '/#sciences', label: 'Sciences' },
    { href: '/#admission', label: 'Admission' },
    { href: '/#contact', label: 'Contact' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#070B14] text-[#E5E7EB]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070B14]/95">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Mark (single-line) */}
          <Link
            to="/"
            className="flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE] rounded-lg"
          >
            <AcademyLogo size="sm" />
            <span className="font-display text-base sm:text-lg font-semibold text-white tracking-tight">
              Maayer Doya Academy
            </span>
          </Link>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            {navLinks.map((link) =>
              link.isRoute ? (
                <Link
                  key={link.href}
                  to={link.href}
                  className="hover:text-[#22D3EE] transition-colors whitespace-nowrap shrink-0"
                >
                  {link.label}
                </Link>
              ) : (
                <a
                  key={link.href}
                  href={link.href}
                  className="hover:text-[#22D3EE] transition-colors whitespace-nowrap shrink-0"
                >
                  {link.label}
                </a>
              )
            )}
          </nav>

          {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setPortalModalOpen(true)}
              className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[#0B3D91] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#134db3] transition-colors whitespace-nowrap shrink-0"
            >
              Academy Portal
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="md:hidden inline-flex items-center justify-center rounded-lg border border-white/15 p-2 text-slate-200 hover:text-white hover:bg-white/5 min-h-[40px] min-w-[40px]"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#0D1525] px-4 py-4 space-y-2">
            {navLinks.map((link) =>
              link.isRoute ? (
                <Link
                  key={link.href}
                  to={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5 hover:text-[#22D3EE]"
                >
                  {link.label}
                </Link>
              ) : (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5 hover:text-[#22D3EE]"
                >
                  {link.label}
                </a>
              )
            )}
            <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-2.5">
              <Link
                to="/student/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-[#0B3D91] px-3 py-2.5 text-sm font-semibold text-white"
              >
                <GraduationCap className="h-4 w-4" />
                <span>Student Login</span>
              </Link>
              <Link
                to="/admin/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#070B14] px-3 py-2.5 text-sm font-semibold text-slate-200"
              >
                <ShieldCheck className="h-4 w-4 text-[#22D3EE]" />
                <span>Admin Login</span>
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <AcademyFooter />

      {/* Portal Role Selector Modal */}
      {portalModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="portal-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0D1525] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AcademyLogo size="sm" />
                <div>
                  <h2 id="portal-modal-title" className="text-lg font-display font-semibold text-white">
                    Academy Portal Access
                  </h2>
                  <p className="text-xs text-slate-400">Select your designated workspace</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPortalModalOpen(false)}
                aria-label="Close portal selector"
                className="text-slate-400 hover:text-white p-1.5 rounded-lg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 grid gap-3">
              <Link
                to="/student/login"
                onClick={() => setPortalModalOpen(false)}
                className="flex items-center gap-4 rounded-xl border border-white/10 bg-[#070B14] p-4 hover:border-[#22D3EE]/60 transition-colors"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#22D3EE]/15 text-[#22D3EE] shrink-0">
                  <GraduationCap className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-white">Student Portal Login</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Access your SSC/HSC batch routine, PDF homework, and notices
                  </p>
                </div>
              </Link>

              <Link
                to="/admin/login"
                onClick={() => setPortalModalOpen(false)}
                className="flex items-center gap-4 rounded-xl border border-white/10 bg-[#070B14] p-4 hover:border-[#A855F7]/60 transition-colors"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#A855F7]/15 text-[#A855F7] shrink-0">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-white">Teacher / Admin Panel</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Manage students, 16 batches, routines, PDF homework, and admissions
                  </p>
                </div>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
