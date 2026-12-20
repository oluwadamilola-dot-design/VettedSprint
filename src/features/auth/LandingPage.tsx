import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  FileCheck2,
  Globe,
  Timer,
  UserPlus,
  Menu,
  X,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';

const CANDIDATE_HERO_IMAGE = '/Sprintdashboardpreview.jpg';

const CANDIDATE_STEPS = [
  {
    number: '1.',
    title: 'Pick a sprint or open role',
    description:
      'Choose a 3–7 day simulation from our catalog or pick an employer-posted job opening with an attached sprint.',
    icon: Briefcase,
  },
  {
    number: '2.',
    title: 'Ship & get scored fairly',
    description:
      'Submit your GitHub repo or deliverable. Automated test suites and AI-assisted rubrics score your actual output.',
    icon: FileCheck2,
  },
  {
    number: '3.',
    title: 'Interview with global teams',
    description:
      'Hiring managers review your verified dossier and shortlist you directly based on proven competence.',
    icon: Globe,
  },
];

const HIGH_DEMAND_TRACKS = [
  {
    duration: '5 days',
    title: 'Backend Engineering',
    description: 'Rate limiters, webhook queues, and resilient API services.',
    teamsCount: '24 hiring teams',
    image:
      'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=600&q=80',
  },
  {
    duration: '4 days',
    title: 'Data Analysis',
    description: 'Funnel diagnostics, SQL event modeling, and experiment briefs.',
    teamsCount: '18 hiring teams',
    image:
      'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=600&q=80',
  },
  {
    duration: '5 days',
    title: 'Product Management',
    description: 'Discovery synthesis, scoped PRDs, and activation metrics.',
    teamsCount: '12 hiring teams',
    image:
      'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=600&q=80',
  },
  {
    duration: '3 days',
    title: 'Cybersecurity',
    description: 'Auth token audits, vulnerability patches, and regression suites.',
    teamsCount: '9 hiring teams',
    image:
      'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=600&q=80',
  },
];

const CANDIDATE_STORIES = [
  {
    quote:
      '“My CV got zero replies for six months because I had no formal title. Two weeks after finishing the Rate-Limiter sprint, KoraPay invited me straight to a technical interview.”',
    name: 'Amara Okafor',
    role: 'Backend Engineer • Lagos',
    score: '94/100',
    badgeClass: 'bg-[#0B7B71] text-white',
  },
  {
    quote:
      '“The 4-day Checkout Funnel sprint felt like a real week on a product analytics team. Having my SQL queries and write-up scored transparently gave me real confidence.”',
    name: 'Kwame Mensah',
    role: 'Data Analyst • Accra',
    score: '91/100',
    badgeClass: 'bg-[#0B7B71] text-white',
  },
  {
    quote:
      '“I transitioned from IT support into security. Being able to link an integrity-verified OAuth2 audit dossier made remote hiring managers take my application seriously.”',
    name: 'Fatima Diallo',
    role: 'Security Engineer • Dakar',
    score: '89/100',
    badgeClass: 'bg-[#1F53C4] text-white',
  },
];

export function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const closeDrawer = () => setMobileMenuOpen(false);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F3F6F4] font-sans text-slate-900">
      {/* Fixed Top Navbar */}
      <header className="fixed inset-x-0 top-0 z-40 h-16 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="min-w-0 shrink">
            <BrandLogo to="/" />
          </div>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 lg:flex">
            <a href="#how-it-works" className="hover:text-slate-900">
              How sprints work
            </a>
            <a href="#reviews" className="hover:text-slate-900">
              Reviews
            </a>
            <Link to="/employers" className="hover:text-slate-900">
              For Employers
            </Link>
          </nav>

          <div className="hidden items-center gap-2.5 lg:flex">
            <Link
              to="/login"
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Sign in
            </Link>
            <Link
              to="/signup"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0B7B71] px-4 py-2 text-sm font-semibold text-white hover:bg-[#09645C]"
            >
              <Timer className="h-4 w-4" />
              <span>Start a sprint</span>
            </Link>
          </div>

          {/* Mobile & Tablet Hamburger Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="candidate-mobile-drawer"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile & Tablet Right-Aligned Hamburger Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            onClick={closeDrawer}
            aria-hidden="true"
            className="fixed inset-0 z-0 bg-slate-950/40"
          />

          <nav
            id="candidate-mobile-drawer"
            aria-label="Mobile candidate navigation"
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 flex h-full w-80 max-w-[88vw] flex-col justify-between border-l border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="min-w-0 shrink origin-left scale-125 [&_span]:text-lg">
                  <BrandLogo to="/" />
                </div>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeDrawer();
                  }}
                  className="relative z-20 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-6 flex flex-col space-y-2 text-base font-medium text-slate-700">
                <a
                  href="#how-it-works"
                  onClick={closeDrawer}
                  className="rounded-md px-3 py-2.5 hover:bg-slate-50 hover:text-slate-900"
                >
                  How sprints work
                </a>
                <a
                  href="#reviews"
                  onClick={closeDrawer}
                  className="rounded-md px-3 py-2.5 hover:bg-slate-50 hover:text-slate-900"
                >
                  Reviews
                </a>
                <Link
                  to="/employers"
                  onClick={closeDrawer}
                  className="rounded-md px-3 py-2.5 hover:bg-slate-50 hover:text-slate-900"
                >
                  For Employers
                </Link>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-slate-100 pt-5">
              <Link
                to="/login"
                onClick={closeDrawer}
                className="flex w-full items-center justify-center rounded-md border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Sign in
              </Link>
              <Link
                to="/signup"
                onClick={closeDrawer}
                className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#0B7B71] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#09645C]"
              >
                <Timer className="h-4 w-4" />
                <span>Start a sprint</span>
              </Link>
            </div>
          </nav>
        </div>
      )}

      {/* Hero Section */}
      <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 pt-24 pb-10 sm:gap-10 sm:px-6 sm:pt-28 sm:pb-16 lg:grid-cols-12 lg:pt-32 lg:pb-20">
        <div className="lg:col-span-6">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
            Prove your craft in 3–7 days, not a two-page CV.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-600 sm:text-base">
            Complete short, real-world work simulations built for emerging-market
            professionals. Earn verified skill scores and apply directly to
            remote-first global employers.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              to="/signup"
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#0B7B71] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#09645C] sm:w-auto"
            >
              <Timer className="h-4 w-4" />
              <span>Start a Sprint</span>
            </Link>
            <Link
              to="/login"
              className="inline-flex w-full items-center justify-center rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:w-auto"
            >
              Browse open roles
            </Link>
          </div>

          <div className="mt-8 grid max-w-md grid-cols-3 gap-3 border-t border-slate-200/80 pt-5 text-sm sm:gap-4">
            <div>
              <p className="font-bold text-[#0B7B71]">3–7 days</p>
              <p className="mt-0.5 text-xs text-slate-500">Sprint window</p>
            </div>
            <div>
              <p className="font-bold text-[#0B7B71]">AI + Rubric</p>
              <p className="mt-0.5 text-xs text-slate-500">Rubric scoring</p>
            </div>
            <div>
              <p className="font-bold text-[#0B7B71]">Remote-first</p>
              <p className="mt-0.5 text-xs text-slate-500">Global teams</p>
            </div>
          </div>
        </div>

        {/* Right Hero Dashboard Preview */}
        <div className="lg:col-span-6">
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-md">
            <img
              src={CANDIDATE_HERO_IMAGE}
              alt="FinTech Dashboard sprint score and artifact preview"
              className="w-full rounded-xl object-cover object-center"
            />
          </div>
        </div>
      </section>

      {/* 3-Step Workflow Section */}
      <section
        id="how-it-works"
        className="scroll-mt-20 border-y border-slate-200/70 bg-[#EEF4F0] py-12 sm:py-16"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-lg">
            <h2 className="text-2xl font-bold text-slate-900">
              From zero prior experience to verified proof.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              You do not need a famous university or years of formal titles to prove you
              can do the work. Follow three focused steps to build a portable dossier.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            {CANDIDATE_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.number}
                  className="rounded-xl border border-slate-200/80 bg-white p-6"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B7B71]/10 text-[#0B7B71]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <h3 className="mt-4 text-base font-bold text-slate-900">
                    {step.number} {step.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {step.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* High-Demand Tracks Grid */}
      <section className="bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-slate-900">High-demand tracks</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
              Each track reflects real workplace deliverables requested by startups and
              global hiring teams.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:mt-9 sm:grid-cols-2 lg:grid-cols-4">
            {HIGH_DEMAND_TRACKS.map((track) => (
              <div
                key={track.title}
                className="overflow-hidden rounded-xl border border-slate-200 bg-[#F8FAFC] transition hover:shadow-sm"
              >
                <img
                  src={track.image}
                  alt={track.title}
                  className="h-32 w-full object-cover"
                />
                <div className="p-4">
                  <span className="text-xs font-semibold text-[#0B7B71]">
                    {track.duration}
                  </span>
                  <h3 className="mt-1 text-base font-bold text-slate-900">{track.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {track.description}
                  </p>
                  <p className="mt-4 text-xs text-slate-400">{track.teamsCount}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 text-center">
            <Link
              to="/signup"
              className="inline-flex w-full items-center justify-center rounded-md bg-[#0B7B71] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#09645C] sm:w-auto"
            >
              View all open roles
            </Link>
          </div>
        </div>
      </section>

      {/* Stories from Vetted Candidates */}
      <section
        id="reviews"
        className="scroll-mt-20 border-t border-slate-200/70 bg-[#EEF4F0] py-12 sm:py-16"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-slate-900">
              Stories from vetted candidates
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              How graduates and early-career builders turned 3–7 day sprints into global
              interviews and offers.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:mt-9 md:grid-cols-3">
            {CANDIDATE_STORIES.map((story) => (
              <div
                key={story.name}
                className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-6"
              >
                <p className="text-sm leading-relaxed text-slate-600">{story.quote}</p>
                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{story.name}</p>
                    <p className="text-xs text-slate-500">{story.role}</p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${story.badgeClass}`}
                  >
                    {story.score}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom Teal CTA Banner */}
      <section className="bg-[#0B7B71] py-10 text-white sm:py-12">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center">
          <div>
            <h2 className="text-xl font-bold">Ready to show what you can ship?</h2>
            <p className="mt-1 text-sm text-teal-100">
              Create your free candidate account and start your first 3–7 day
              micro-sprint today.
            </p>
          </div>
          <Link
            to="/signup"
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#0B7B71] hover:bg-teal-50 sm:w-auto"
          >
            <UserPlus className="h-4 w-4" />
            <span>Create candidate account</span>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white pt-12 pb-8 text-sm text-slate-500">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div>
            <div className="min-w-0 shrink">
              <BrandLogo to="/" />
            </div>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-slate-500">
              Connecting emerging-market talent with global teams through verifiable work
              simulations.
            </p>
          </div>

          <div>
            <h3 className="font-bold text-slate-900">Candidates</h3>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link to="/signup" className="hover:text-slate-900">
                  Micro-sprint catalog
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-slate-900">
                  Open roles
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-slate-900">
                  Verified profile
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-bold text-slate-900">Employers</h3>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link to="/employers" className="hover:text-slate-900">
                  VettedSprint for employers
                </Link>
              </li>
              <li>
                <Link to="/employer/login" className="hover:text-slate-900">
                  Employer dashboard
                </Link>
              </li>
              <li>
                <Link to="/employer/signup" className="hover:text-slate-900">
                  Post a job &amp; sprint
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-bold text-slate-900">Account</h3>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link to="/login" className="hover:text-slate-900">
                  Sign in
                </Link>
              </li>
              <li>
                <Link to="/signup" className="hover:text-slate-900">
                  Create account
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-slate-900">
                  Sign out
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mx-auto mt-10 max-w-6xl border-t border-slate-200 px-4 pt-6 text-center text-xs text-[#1F53C4] sm:px-6">
          © 2026 VettedSprint. All Rights Reserved.
        </div>
      </footer>
    </div>
  );
}