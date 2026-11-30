import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Atom,
  Bell,
  CheckCircle2,
  Dna,
  FlaskConical,
  GraduationCap,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { AcademyLogo } from '../../components/AcademyLogo';
import { useToast } from '../../context/ToastContext';
import { submitPublicAdmission, subscribePublicAnnouncements } from '../../services/firestoreService';
import type { AnnouncementRecord, ProgramType } from '../../types';
import { PREDEFINED_BATCHES } from '../../utils/batches';

const UnifiedScienceHero3D = lazy(() =>
  import('../../components/three/UnifiedScienceHero3D').then((m) => ({
    default: m.UnifiedScienceHero3D,
  }))
);

export function HomePage() {
  const { showToast } = useToast();
  const [selectedProgram, setSelectedProgram] = useState<ProgramType>('SSC');
  const [latestNotices, setLatestNotices] = useState<AnnouncementRecord[]>([]);

  useEffect(() => {
    const unsub = subscribePublicAnnouncements(
      (items) => setLatestNotices(items.slice(0, 3)),
      () => {}
    );
    return () => unsub();
  }, []);

  // Strict 3-field Online Admission Form State
  const [studentName, setStudentName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedAppId, setSubmittedAppId] = useState<string | null>(null);
  const [submittedPhones, setSubmittedPhones] = useState<string[]>([]);

  const filteredBatches = PREDEFINED_BATCHES.filter((b) => b.program === selectedProgram);

  const handleAdmissionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const normalizedPhone = phone.trim().replace(/\s+/g, '');
    if (submittedPhones.includes(normalizedPhone)) {
      showToast(
        'info',
        'Duplicate Submission Prevented',
        'An admission request with this phone number has already been submitted in this session.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitPublicAdmission({ studentName, phone, address });
      setSubmittedAppId(result.applicationId);
      setSubmittedPhones((prev) => [...prev, normalizedPhone]);
      setStudentName('');
      setPhone('');
      setAddress('');
      showToast(
        'success',
        'Admission Application Submitted',
        `Application ID: ${result.applicationId}`
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to submit application.';
      showToast('error', 'Submission Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#070B14] text-[#E5E7EB]">
      {/* 1. HERO SECTION + UNIFIED 3D SCIENTIFIC ECOSYSTEM */}
      <section className="relative border-b border-white/10 bg-sci-grid">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-5 space-y-6">
              <div className="flex items-center gap-4">
                <div className="rounded-2xl border border-white/15 bg-[#0D1525] p-2.5">
                  <AcademyLogo size="lg" />
                </div>
                <div>
                  <p className="font-bengali text-lg sm:text-xl font-semibold text-[#22D3EE]">
                    মায়ের দোয়া একাডেমি
                  </p>
                  <p className="text-xs text-slate-400">SSC & HSC Science Institution</p>
                </div>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-white tracking-tight leading-[1.12] [text-wrap:balance]">
                Maayer Doya Academy
              </h1>

              <p className="text-base text-slate-300 leading-relaxed max-w-xl">
                A dedicated science education laboratory for SSC and HSC students—uniting
                conceptual mastery in Physics, Chemistry, and Biology with structured batch
                routines, verified academic notices, and digital PDF homework workflows.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#admission"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0B3D91] px-5 py-3 text-sm font-semibold text-white hover:bg-[#134db3] transition-colors whitespace-nowrap"
                >
                  <span>Apply for Admission</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                <Link
                  to="/notices"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#10B981]/40 bg-[#0D1525] px-4 py-3 text-sm font-medium text-[#10B981] hover:border-[#10B981] hover:text-white transition-colors whitespace-nowrap"
                >
                  <Bell className="h-4 w-4" />
                  <span>Notice Board</span>
                </Link>
                <Link
                  to="/student/login"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0D1525] px-4 py-3 text-sm font-medium text-slate-200 hover:border-[#22D3EE]/50 hover:text-white transition-colors whitespace-nowrap"
                >
                  <GraduationCap className="h-4 w-4 text-[#22D3EE]" />
                  <span>Student Login</span>
                </Link>
                <Link
                  to="/admin/login"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0D1525] px-4 py-3 text-sm font-medium text-slate-200 hover:border-[#A855F7]/50 hover:text-white transition-colors whitespace-nowrap"
                >
                  <ShieldCheck className="h-4 w-4 text-[#A855F7]" />
                  <span>Admin Login</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7">
              <Suspense
                fallback={
                  <div className="w-full h-[380px] sm:h-[460px] lg:h-[520px] rounded-2xl border border-white/10 bg-[#0D1525] overflow-hidden">
                    <img
                      src="/src/assets/images/hero_science_ecosystem_1796020394591.jpg"
                      alt="Maayer Doya Academy 3D Science Ecosystem"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                }
              >
                <UnifiedScienceHero3D />
              </Suspense>
            </div>
          </div>

          {/* 4-Column Academic Overview Strip below Hero Split */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-white/10 bg-[#0D1525] p-4">
              <p className="text-xs text-slate-400">Official Cohorts</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-white">16 Batches</p>
              <p className="mt-1 text-xs text-slate-300">SSC & HSC 2028 – 2035</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0D1525] p-4">
              <p className="text-xs text-slate-400">Physics Focus</p>
              <p className="mt-1 font-display text-lg font-semibold text-[#22D3EE]">
                Quantum & Mechanics
              </p>
              <p className="mt-1 text-xs text-slate-300">Orbitals · Waves · Optics</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0D1525] p-4">
              <p className="text-xs text-slate-400">Chemistry Focus</p>
              <p className="mt-1 font-display text-lg font-semibold text-[#A855F7]">
                Molecular Synthesis
              </p>
              <p className="mt-1 text-xs text-slate-300">Lattices · Bonds · Kinetics</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0D1525] p-4">
              <p className="text-xs text-slate-400">Biology Focus</p>
              <p className="mt-1 font-display text-lg font-semibold text-[#10B981]">
                Genetics & Cytology
              </p>
              <p className="mt-1 text-xs text-slate-300">DNA Helix · Neural Systems</p>
            </div>
          </div>

          {/* Live Official Notices Preview Strip */}
          <div className="mt-8 rounded-2xl border border-white/10 bg-[#0D1525] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 text-[#10B981]" />
                <h2 className="font-display text-base sm:text-lg font-semibold text-white">
                  Official Academy Notices
                </h2>
                <span className="font-bengali text-xs text-slate-400">
                  (অফিশিয়াল নোটিশ বোর্ড)
                </span>
              </div>
              <Link
                to="/notices"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#22D3EE] hover:underline whitespace-nowrap"
              >
                <span>View All Notices</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {latestNotices.length === 0 ? (
              <p className="mt-3 text-xs sm:text-sm text-slate-400">
                No public notices published yet. Check the Notice Board page for updates.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                {latestNotices.map((notice) => (
                  <Link
                    key={notice.id}
                    to="/notices"
                    className="rounded-xl border border-white/10 bg-[#070B14] p-4 hover:border-[#22D3EE]/50 transition-colors flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 text-xs">
                        {notice.priority === 'important' ? (
                          <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>Important</span>
                          </span>
                        ) : (
                          <span className="text-[#10B981] font-medium">Official Notice</span>
                        )}
                      </div>
                      <h3 className="mt-1.5 font-display text-sm font-semibold text-white line-clamp-1">
                        {notice.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-300 line-clamp-2">{notice.content}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. ABOUT US SECTION */}
      <section id="about" className="border-b border-white/10 bg-[#0D1525]/55">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-[#22D3EE]">About The Institution</p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight [text-wrap:balance]">
                Academic Precision Built for Future Scientists
              </h2>
              <p className="mt-2 font-bengali text-base text-slate-300">
                মায়ের দোয়া একাডেমি — বিজ্ঞান শিক্ষায় উৎকর্ষ ও সুশৃঙ্খল একাডেমিক পরিচালনা।
              </p>
            </div>
            <div className="lg:col-span-7 space-y-5 text-sm sm:text-base text-slate-300 leading-relaxed">
              <p>
                Maayer Doya Academy provides focused, syllabus-aligned coaching for SSC and HSC
                science students. Every cohort follows a transparent class routine, receives
                instructor-curated PDF assignments with explicit submission deadlines, and stays
                informed through verified academy notices.
              </p>
              <p>
                Rather than overwhelming students with fragmented tools, our platform keeps each
                student connected exclusively to their assigned academic batch under direct teacher
                supervision.
              </p>

              {/* Lead Teacher / Sir Spotlight Card */}
              <div className="rounded-2xl border border-[#22D3EE]/30 bg-[#0D1525] p-5 flex flex-col sm:flex-row items-center sm:items-start gap-5">
                <img
                  src="/assets/aistudio/1796057166386_7bb98cc5.jpg"
                  alt="Sir Robin — Senior Science Instructor at Maayer Doya Academy"
                  className="h-28 w-28 sm:h-32 sm:w-32 rounded-2xl object-cover object-top border border-[#22D3EE]/40 shrink-0 shadow-lg"
                />
                <div className="text-center sm:text-left space-y-1.5">
                  <p className="text-xs font-medium text-[#22D3EE]">
                    Academy Instructor · একাডেমির শিক্ষক (স্যার)
                  </p>
                  <h3 className="font-display text-xl font-bold text-white">
                    Sir Robin <span className="font-bengali text-base font-semibold text-slate-300">(রবিন স্যার)</span>
                  </h3>
                  <p className="text-xs font-medium text-[#A855F7]">
                    Physics, Chemistry &amp; Science Mentor · SSC &amp; HSC
                  </p>
                  <p className="font-bengali text-xs sm:text-sm text-slate-300 leading-relaxed pt-1">
                    সহজ ব্যাখ্যা, বাস্তব উদাহরণ এবং নিয়মিত গাইডলাইনের মাধ্যমে বিজ্ঞান বিভাগের
                    শিক্ষার্থীদের বোর্ড পরীক্ষা ও উচ্চশিক্ষার শক্ত ভিত গড়ে তোলায় নিবেদিত।
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. ACADEMIC PROGRAMS: 16 PREDEFINED SSC & HSC BATCHES */}
      <section id="programs" className="border-b border-white/10 bg-[#070B14]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#22D3EE]">Academic Cohorts</p>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Official SSC & HSC Batches (2028 – 2035)
              </h2>
              <p className="mt-2 text-sm text-slate-300 max-w-2xl">
                Maayer Doya Academy operates 16 official predefined cohorts. Upon admission
                approval, each student is assigned directly to their target SSC or HSC batch.
              </p>
            </div>

            {/* Interactive Segmented Filter */}
            <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-white/10 bg-[#0D1525] shrink-0 self-start">
              <button
                type="button"
                onClick={() => setSelectedProgram('SSC')}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                  selectedProgram === 'SSC'
                    ? 'bg-[#0B3D91] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                SSC Batches (8)
              </button>
              <button
                type="button"
                onClick={() => setSelectedProgram('HSC')}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                  selectedProgram === 'HSC'
                    ? 'bg-[#0B3D91] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                HSC Batches (8)
              </button>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredBatches.map((batch) => (
              <div
                key={batch.id}
                className="rounded-xl border border-white/10 bg-[#0D1525] p-5 hover:border-[#22D3EE]/40 transition-colors"
              >
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{batch.program} Program</span>
                  <span className="font-mono-tabular">Cohort {batch.year}</span>
                </div>
                <h3 className="mt-2 font-display text-xl font-bold text-white">{batch.label}</h3>
                <p className="mt-2 text-xs text-slate-300 leading-relaxed">{batch.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. SUBJECT-SPECIFIC SCIENTIFIC SECTIONS (PRESENTATION ONLY) */}
      <section id="sciences" className="border-b border-white/10 bg-[#0D1525]/40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#22D3EE]">Core Scientific Disciplines</p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Physics, Chemistry & Biology Ecosystem
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Visualizing foundational science concepts with distinct laboratory disciplines across
              SSC and HSC curricula.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* PHYSICS CARD */}
            <article className="rounded-2xl border border-[#22D3EE]/30 bg-[#0D1525] overflow-hidden flex flex-col">
              <div className="aspect-[4/3] w-full bg-[#070B14] overflow-hidden border-b border-white/10">
                <img
                  src="/src/assets/images/physics_quantum_lab_1796020393744.jpg"
                  alt="Physics Quantum Atomic Orbitals and Spacetime Grid"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <div className="flex items-center gap-2 text-xs font-medium text-[#22D3EE]">
                  <Atom className="h-4 w-4" />
                  <span>Physics Division · Cyan Spectrum</span>
                </div>
                <h3 className="mt-2 font-display text-xl font-bold text-white">
                  Physics & Quantum Mechanics
                </h3>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed flex-1">
                  Master mechanics, wave optics, electromagnetism, atomic orbitals, and modern
                  relativity with clear mathematical derivations and structured problem sets.
                </p>
                <div className="mt-5 pt-4 border-t border-white/10 font-mono-tabular text-xs text-[#22D3EE] space-y-1">
                  <p>E = mc² · λ = h / p</p>
                  <p>∇ × E = −∂B/∂t · Ĥψ = Eψ</p>
                </div>
              </div>
            </article>

            {/* CHEMISTRY CARD */}
            <article className="rounded-2xl border border-[#A855F7]/30 bg-[#0D1525] overflow-hidden flex flex-col">
              <div className="aspect-[4/3] w-full bg-[#070B14] overflow-hidden border-b border-white/10">
                <img
                  src="/src/assets/images/chemistry_molecular_lab_1796020393477.jpg"
                  alt="Chemistry 3D Molecular Crystal Lattice and Laboratory Glassware"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <div className="flex items-center gap-2 text-xs font-medium text-[#A855F7]">
                  <FlaskConical className="h-4 w-4" />
                  <span>Chemistry Division · Violet Spectrum</span>
                </div>
                <h3 className="mt-2 font-display text-xl font-bold text-white">
                  Chemistry & Molecular Structure
                </h3>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed flex-1">
                  Explore 3D molecular geometry, chemical bonding, periodic trends, organic
                  mechanisms, and quantitative stoichiometry through precision academic instruction.
                </p>
                <div className="mt-5 pt-4 border-t border-white/10 font-mono-tabular text-xs text-[#A855F7] space-y-1">
                  <p>ΔG = ΔH − TΔS · PV = nRT</p>
                  <p>C₆H₆ · sp² Hybridization</p>
                </div>
              </div>
            </article>

            {/* BIOLOGY CARD */}
            <article className="rounded-2xl border border-[#10B981]/30 bg-[#0D1525] overflow-hidden flex flex-col">
              <div className="aspect-[4/3] w-full bg-[#070B14] overflow-hidden border-b border-white/10">
                <img
                  src="/src/assets/images/biology_dna_lab_1796020393920.jpg"
                  alt="Biology DNA Double Helix and Cellular Neural Network"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <div className="flex items-center gap-2 text-xs font-medium text-[#10B981]">
                  <Dna className="h-4 w-4" />
                  <span>Biology Division · Emerald Spectrum</span>
                </div>
                <h3 className="mt-2 font-display text-xl font-bold text-white">
                  Biology & Cellular Systems
                </h3>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed flex-1">
                  Understand DNA replication, cellular respiration, neural signaling, botany, and
                  human physiology supported by clear structural diagrams and board-focused notes.
                </p>
                <div className="mt-5 pt-4 border-t border-white/10 font-mono-tabular text-xs text-[#10B981] space-y-1">
                  <p>A ≡ T · G ≡ C Base Pairing</p>
                  <p>C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + ATP</p>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 5. ONLINE ADMISSION APPLICATION (STRICTLY 3 FIELDS) */}
      <section id="admission" className="border-b border-white/10 bg-[#070B14]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-medium text-[#22D3EE]">Online Admission</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight [text-wrap:balance]">
                Apply to Maayer Doya Academy
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Submit your admission request below. Once reviewed and approved by our academic
                administrators, you will be assigned to your official SSC or HSC batch and receive
                your Student ID credentials.
              </p>
              <div className="rounded-xl border border-white/10 bg-[#0D1525] p-4 text-xs text-slate-300 space-y-1.5">
                <p className="font-semibold text-white">Admission Process</p>
                <p>1. Submit your Name, Phone Number, and Address.</p>
                <p>2. Save your generated Application ID for verification.</p>
                <p>3. Admin reviews, assigns SSC/HSC batch, and activates Student Portal.</p>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-6 sm:p-8">
                {submittedAppId ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3 text-[#10B981]">
                      <CheckCircle2 className="h-6 w-6 shrink-0" />
                      <h3 className="font-display text-xl font-semibold text-white">
                        Application Submitted Successfully
                      </h3>
                    </div>
                    <p className="text-sm text-slate-300">
                      Your admission request has been recorded with status{' '}
                      <span className="font-semibold text-amber-400">Pending</span>. Keep your
                      Application ID for reference:
                    </p>
                    <div className="rounded-xl border border-[#22D3EE]/40 bg-[#070B14] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-xs text-slate-400">Application ID</span>
                      <span className="font-mono-tabular text-lg font-bold text-[#22D3EE]">
                        {submittedAppId}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubmittedAppId(null)}
                      className="inline-flex items-center justify-center rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/5 transition-colors"
                    >
                      Submit Another Application
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleAdmissionSubmit} className="space-y-5">
                    <div>
                      <label
                        htmlFor="admission-student-name"
                        className="block text-sm font-medium text-slate-200 mb-1.5"
                      >
                        Student Name
                      </label>
                      <input
                        id="admission-student-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={100}
                        value={studentName}
                        onChange={(e) => setStudentName(e.target.value)}
                        placeholder="Enter full student name"
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="admission-phone"
                        className="block text-sm font-medium text-slate-200 mb-1.5"
                      >
                        Phone Number
                      </label>
                      <input
                        id="admission-phone"
                        type="tel"
                        required
                        minLength={6}
                        maxLength={24}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="e.g. +880 17XX-XXXXXX"
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="admission-address"
                        className="block text-sm font-medium text-slate-200 mb-1.5"
                      >
                        Address
                      </label>
                      <textarea
                        id="admission-address"
                        required
                        rows={3}
                        minLength={3}
                        maxLength={300}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Enter current residential address"
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B3D91] px-6 py-3 text-sm font-semibold text-white hover:bg-[#134db3] disabled:opacity-60 transition-colors"
                    >
                      <span>{submitting ? 'Submitting Application...' : 'Submit Admission'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. CONTACT & PORTAL ACCESS */}
      <section id="contact" className="bg-[#0D1525]/50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
          <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                Need Admission or Academic Assistance?
              </h2>
              <p className="mt-1.5 text-sm text-slate-300">
                Reach Maayer Doya Academy directly via WhatsApp or sign in to your Student or
                Administrator portal.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href="https://wa.me/8801792587719"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-[#10B981] px-4 py-2.5 text-sm font-semibold text-[#070B14] hover:bg-[#34d399] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp Support</span>
              </a>
              <Link
                to="/student/login"
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/5 transition-colors whitespace-nowrap"
              >
                <span>Student Login</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
