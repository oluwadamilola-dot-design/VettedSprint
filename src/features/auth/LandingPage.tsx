import { Link } from 'react-router-dom';
import {
  Briefcase,
  FileCheck2,
  Globe,
  ShieldCheck,
  Clock,
  Timer,
  UserPlus,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';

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
  return (
    <div className="min-h-screen bg-[#F3F6F4] font-sans text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <BrandLogo to="/" />

          <nav className="hidden items-center gap-7 text-xs font-medium text-slate-600 md:flex">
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

          <div className="flex items-center gap-2.5">
            <Link
              to="/login"
              className="rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Sign in
            </Link>
            <Link
              to="/signup"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0B7B71] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#09645C]"
            >
              <Timer className="h-3.5 w-3.5" />
              <span>Start a sprint</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-6 py-16 lg:grid-cols-12 lg:py-20">
        <div className="lg:col-span-6">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
            Prove your craft in five days, not a two-page CV.
          </h1>
          <p className="mt-4 max-w-md text-xs leading-relaxed text-slate-600 sm:text-sm">
            Complete short, real-world work simulations built for emerging-market
            professionals. Earn verified skill scores and apply directly to
            remote-first global employers.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/signup"
              className="inline-flex items-center gap-2 rounded-md bg-[#0B7B71] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#09645C]"
            >
              <Timer className="h-3.5 w-3.5" />
              <span>Start a Sprint</span>
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center rounded-md border border-slate-300 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Browse open roles
            </Link>
          </div>

          <div className="mt-8 grid max-w-md grid-cols-3 gap-4 border-t border-slate-200/80 pt-5 text-xs">
            <div>
              <p className="font-bold text-[#0B7B71]">30 mins – 3 days</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Sprint window</p>
            </div>
            <div>
              <p className="font-bold text-[#0B7B71]">AI + Rubric</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Rubric scoring</p>
            </div>
            <div>
              <p className="font-bold text-[#0B7B71]">Remote-first</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Global teams</p>
            </div>
          </div>
        </div>

        {/* Right Hero Dossier Card */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl border border-slate-200/80 bg-[#F4F8F7] p-5 shadow-md">
            <div className="relative mr-6 rounded-xl border border-[#2C4A47] bg-white/80 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    PRODUCT DESIGN SPRINT:
                  </p>
                  <h2 className="mt-0.5 text-base font-bold text-[#0F172A]">
                    FinTech Dashboard
                  </h2>
                </div>
                <span className="rounded-full bg-[#DCE6EC] px-3 py-1 text-[11px] font-medium text-slate-700">
                  5-Day Sprint
                </span>
              </div>

              <div className="mt-3 border-t border-slate-200/80 pt-3">
                <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  Active Countdown:{' '}
                  <strong className="font-bold text-slate-800">02d : 14h : 32m</strong>
                </p>
              </div>

              <div className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-[#0B7B71] px-3.5 py-1.5 text-[10px] font-bold tracking-wide text-white shadow-sm sm:absolute sm:-right-6 sm:bottom-2.5 sm:mt-0">
                <ShieldCheck className="h-3.5 w-3.5" />
                INTEGRITY VERIFIED
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200/70 bg-white p-4 shadow-2xs">
                <div className="relative mx-auto flex h-24 w-40 flex-col items-center justify-end">
                  <svg viewBox="0 0 160 90" className="w-full overflow-visible">
                    <path
                      d="M 16 80 A 64 64 0 0 1 144 80"
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth="12"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 16 80 A 64 64 0 0 1 139 58"
                      fill="none"
                      stroke="#4338CA"
                      strokeWidth="12"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute bottom-1 text-center">
                    <div className="flex items-baseline justify-center gap-1">
                      <span className="text-2xl font-extrabold text-[#0F172A]">92</span>
                      <span className="text-[11px] text-slate-400">/ 100</span>
                    </div>
                    <p className="text-[10px] text-slate-500">Overall Score</p>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5 text-[11px]">
                  <div>
                    <div className="flex justify-between text-slate-700">
                      <span>Problem Solving:</span>
                      <span className="font-bold text-slate-900">94%</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                      <div className="h-1.5 w-[94%] rounded-full bg-[#4338CA]" />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-700">
                      <span>Execution &amp; UI:</span>
                      <span className="font-bold text-slate-900">91%</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                      <div className="h-1.5 w-[91%] rounded-full bg-[#4338CA]" />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-700">
                      <span>Rationale:</span>
                      <span className="font-bold text-slate-900">92%</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                      <div className="h-1.5 w-[92%] rounded-full bg-[#4338CA]" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200/70 bg-white shadow-2xs">
                <div className="flex-1 bg-[#DCE3E8] p-3">
                  <div className="h-full rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <span className="h-2 w-12 rounded bg-[#1F53C4]/80" />
                      <span className="h-2 w-8 rounded bg-[#1F53C4]" />
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      <div className="h-6 rounded bg-indigo-50" />
                      <div className="h-6 rounded bg-teal-50" />
                      <div className="h-6 rounded bg-amber-50" />
                    </div>
                    <div className="mt-2 h-14 rounded bg-gradient-to-t from-indigo-100/70 to-slate-50 p-1.5">
                      <svg viewBox="0 0 120 35" className="h-full w-full">
                        <path
                          d="M0 28 Q 25 12, 45 22 T 90 10 T 120 18"
                          fill="none"
                          stroke="#6366F1"
                          strokeWidth="2"
                        />
                      </svg>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 bg-[#E6ECEF] px-3.5 py-2.5">
                  <div className="grid h-6 w-5 shrink-0 grid-cols-2 gap-0.5">
                    <span className="rounded-l-full bg-[#F24E1E]" />
                    <span className="rounded-r-full bg-[#FF7262]" />
                    <span className="rounded-l-full bg-[#A259FF]" />
                    <span className="rounded-full bg-[#1ABCFE]" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Verified Artifact:</p>
                    <p className="text-xs font-bold text-[#0F172A]">
                      Prototype &amp; Rationale
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Workflow Section */}
      <section id="how-it-works" className="border-y border-slate-200/70 bg-[#EEF4F0] py-16">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-lg">
            <h2 className="text-2xl font-bold text-slate-900">
              From zero prior experience to verified proof.
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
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
                  <h3 className="mt-4 text-sm font-bold text-slate-900">
                    {step.number} {step.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {step.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* High-Demand Tracks Grid */}
      <section className="bg-white py-16">
        <div className="mx-auto max-w-6xl px-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-slate-900">High-demand tracks</h2>
            <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-500">
              Each track reflects real workplace deliverables requested by startups and
              global hiring teams.
            </p>
          </div>

          <div className="mt-9 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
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
                  <span className="text-[11px] font-semibold text-[#0B7B71]">
                    {track.duration}
                  </span>
                  <h3 className="mt-1 text-sm font-bold text-slate-900">{track.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {track.description}
                  </p>
                  <p className="mt-4 text-[11px] text-slate-400">{track.teamsCount}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 text-center">
            <Link
              to="/signup"
              className="inline-flex items-center rounded-md bg-[#0B7B71] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#09645C]"
            >
              View all open roles
            </Link>
          </div>
        </div>
      </section>

      {/* Stories from Vetted Candidates */}
      <section id="reviews" className="border-t border-slate-200/70 bg-[#EEF4F0] py-16">
        <div className="mx-auto max-w-6xl px-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-slate-900">
              Stories from vetted candidates
            </h2>
            <p className="mt-1.5 text-xs text-slate-500">
              How graduates and early-career builders turned 3–7 day sprints into global
              interviews and offers.
            </p>
          </div>

          <div className="mt-9 grid grid-cols-1 gap-5 md:grid-cols-3">
            {CANDIDATE_STORIES.map((story) => (
              <div
                key={story.name}
                className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-6"
              >
                <p className="text-xs leading-relaxed text-slate-600">{story.quote}</p>
                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-xs font-bold text-slate-900">{story.name}</p>
                    <p className="text-[11px] text-slate-500">{story.role}</p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${story.badgeClass}`}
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
      <section className="bg-[#0B7B71] py-12 text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 md:flex-row md:items-center">
          <div>
            <h2 className="text-xl font-bold">Ready to show what you can ship?</h2>
            <p className="mt-1 text-xs text-teal-100">
              Create your free candidate account and start your first 3–7 day
              micro-sprint today.
            </p>
          </div>
          <Link
            to="/signup"
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0B7B71] hover:bg-teal-50"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Create candidate account</span>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white pt-12 pb-8 text-xs text-slate-500">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-6 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <BrandLogo to="/" />
            <p className="mt-3 max-w-xs text-[11px] leading-relaxed text-slate-500">
              Connecting emerging-market talent with global teams through verifiable work
              simulations.
            </p>
          </div>

          <div>
            <h3 className="font-bold text-slate-900">Candidates</h3>
            <ul className="mt-3 space-y-2 text-[11px]">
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
            <ul className="mt-3 space-y-2 text-[11px]">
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
            <ul className="mt-3 space-y-2 text-[11px]">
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

        <div className="mx-auto mt-10 max-w-6xl border-t border-slate-200 px-6 pt-6 text-center text-[11px] text-[#1F53C4]">
          © 2026 VettedSprint. All Rights Reserved.
        </div>
      </footer>
    </div>
  );
}