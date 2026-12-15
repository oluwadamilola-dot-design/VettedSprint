import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ShieldCheck,
  GitCommitHorizontal,
  FileSearch,
  Scale,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';

const EMPLOYER_AUTH_PATH = '/employer/signup';

const SPRINT_METRICS = [
  { label: 'Test & Event Logic', value: '96%' },
  { label: 'Experiment Design', value: '91%' },
  { label: 'SQL & Data Hygiene', value: '94%' },
];

const INTEGRITY_PILLARS = [
  {
    title: 'Incremental commit cadence',
    description:
      'Track how a candidate iteratively builds and debugs over time rather than pasting a single final blob.',
    icon: GitCommitHorizontal,
  },
  {
    title: 'Similarity & plagiarism scan',
    description:
      'Automated checks flag copied repositories or template reuse before a dossier ever reaches your team.',
    icon: FileSearch,
  },
  {
    title: 'Transparent rubric weights',
    description:
      'Inspect exact test pass rules and criteria-level feedback instead of opaque black-box scores.',
    icon: Scale,
  },
];

const TESTIMONIALS = [
  {
    quote:
      '"We used to spend 15 hours a week screening CVs for junior backend roles. With VettedSprint, we interviewed four candidates who had already shipped working code."',
    author: 'Zainab Bello',
    role: 'Hiring Lead · KoraPay',
  },
  {
    quote:
      '"The anti-malpractice telemetry gave our engineering managers real confidence hiring across Lagos, Accra, and Nairobi without extra coding rounds."',
    author: 'David Chen',
    role: 'VP Engineering · Credway',
  },
  {
    quote:
      '"Seeing how a candidate structures a 4-day funnel diagnostic before the first call is infinitely more reliable than a resume bullet point."',
    author: 'Nadia Mansour',
    role: 'Head of Data · Paypoint Africa',
  },
];

export function EmployerLandingPage() {
  const navigate = useNavigate();
  const goToEmployerAuth = () => navigate(EMPLOYER_AUTH_PATH);

  return (
    <div className="min-h-screen bg-white text-[#0F172A]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <BrandLogo to="/" />

          <nav className="hidden items-center gap-6 text-xs font-medium text-slate-600 md:flex">
            <a href="#workflow" className="hover:text-[#0F172A]">
              Vetted workflow
            </a>
            <a href="#integrity" className="hover:text-[#0F172A]">
              Anti-malpractice
            </a>
            <Link to="/candidate/dashboard" className="hover:text-[#0F172A]">
              For Candidate
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to="/employer/login"
              className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sign in
            </Link>
            <button
              type="button"
              onClick={goToEmployerAuth}
              className="rounded-lg bg-[#1F53C4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1944A3]"
            >
              Post a role
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="border-b border-slate-200/70 bg-[#F4F8F7] py-14">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <h1 className="text-4xl leading-[1.12] font-bold tracking-tight text-[#0F172A] sm:text-[42px]">
              Hire emerging talent on shipped work, not guesswork.
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-slate-600">
              Stop sifting through hundreds of unverified CVs. Attach a 30–60
              minute practical simulation to your job opening and review
              rubric-scored, integrity-checked candidate dossiers.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={goToEmployerAuth}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F53C4] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1944A3]"
              >
                <span>Post a role</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={goToEmployerAuth}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
              >
                <span>Explore vetted pool</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-slate-200/80 pt-5">
              <div>
                <p className="text-sm font-bold text-[#0F172A]">65% faster</p>
                <p className="text-[11px] text-slate-600">Interview shortlisting</p>
              </div>
              <div>
                <p className="text-sm font-bold text-[#0B7B71]">AI + Rubric</p>
                <p className="text-[11px] text-slate-600">Calibrated scoring</p>
              </div>
              <div>
                <p className="text-sm font-bold text-[#1F53C4]">100%</p>
                <p className="text-[11px] text-slate-600">Audit telemetry</p>
              </div>
            </div>
          </div>

          {/* Right Hero Visual Card */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              <div className="flex h-52 items-center justify-center bg-gradient-to-br from-[#DCECE9] via-[#EAF4F2] to-[#E6EEF9] p-6">
                <div className="flex w-full max-w-sm items-center gap-4 rounded-xl border border-white/80 bg-white/90 p-4 shadow-xs backdrop-blur">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0B7B71] text-sm font-bold text-white">
                    AB
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#0F172A]">
                      Amina Bello · Backend Track
                    </p>
                    <p className="truncate text-[11px] text-slate-600">
                      Shipped rate-limited API + unit test suite
                    </p>
                  </div>
                  <span className="rounded-full bg-[#DCECE9] px-2.5 py-1 text-[10px] font-bold text-[#0B7B71]">
                    94/100
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3.5">
                <div>
                  <p className="text-xs font-bold text-[#0F172A]">
                    Junior Backend Engineer · 14 vetted
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Top candidate: Amina Bello · Score 94/100
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCECE9] px-3 py-1 text-[11px] font-semibold text-[#0B7B71]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verified
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Workflow Section */}
      <section id="workflow" className="py-16">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <h2 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Screen on real deliverables before the first call.
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              Traditional resumes rarely reflect practical ability across
              borders. VettedSprint lets your team evaluate candidates on the
              exact tasks they will perform in week one.
            </p>

            <div className="space-y-3 pt-2">
              <div className="rounded-xl border border-slate-200 bg-[#FAFBFB] p-4">
                <p className="text-xs font-bold text-[#0F172A]">
                  1. Attach a sprint to your job post
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Pick from our verified practical sprint library or configure
                  custom rubric weights.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-[#FAFBFB] p-4">
                <p className="text-xs font-bold text-[#0F172A]">
                  2. Compare standardized dossiers
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Review automated test results, rubric notes, and commit
                  history side by side.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    Sample Dossier
                  </span>
                  <h3 className="text-base font-bold text-[#0F172A]">
                    Checkout Funnel Diagnostics Sprint
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCECE9] px-3 py-1 text-[11px] font-semibold text-[#0B7B71]">
                  <Sparkles className="h-3 w-3" />
                  Rubric Verified
                </span>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {SPRINT_METRICS.map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-slate-200/80 bg-[#F4F8F7] p-4"
                  >
                    <p className="text-[11px] font-medium text-slate-600">
                      {metric.label}
                    </p>
                    <p className="mt-1.5 text-2xl font-bold text-[#0B7B71]">
                      {metric.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-[#0F172A]">
                    Kwame Mensah
                  </span>{' '}
                  · Accra, GH · 28 mins
                </p>
                <button
                  type="button"
                  onClick={goToEmployerAuth}
                  className="rounded-lg bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09645C]"
                >
                  Open candidate dossier
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Assessment Integrity Section */}
      <section id="integrity" className="bg-[#F4F8F7] py-16">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mx-auto max-w-xl text-center">
            <h2 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Built-in assessment integrity
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Every sprint is backed by transparent anti-malpractice signals so
              your hiring team can trust remote submissions.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {INTEGRITY_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-xl border border-slate-200/80 bg-white p-6"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#DCECE9] text-[#0B7B71]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="mt-4 text-sm font-bold text-[#0F172A]">
                    {pillar.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="bg-white py-16">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mx-auto max-w-xl text-center">
            <h2 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Trusted by remote and onsite hiring teams
            </h2>
            <p className="mt-2 text-xs text-slate-600">
              What engineering leads and recruiters say after switching from CV
              screening to VettedSprint.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {TESTIMONIALS.map((item) => (
              <div
                key={item.author}
                className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-[#FAFBFB] p-6"
              >
                <p className="text-xs leading-relaxed text-slate-700">
                  {item.quote}
                </p>
                <div className="mt-5 border-t border-slate-200/70 pt-3.5">
                  <p className="text-xs font-bold text-[#0F172A]">
                    {item.author}
                  </p>
                  <p className="text-[11px] text-slate-500">{item.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="bg-[#1F53C4] py-12 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">
              Cut screening time on your next hire.
            </h2>
            <p className="mt-1 text-xs text-blue-100">
              Publish a role with a practical sprint or browse our pool of
              verified emerging-market talent.
            </p>
          </div>
          <button
            type="button"
            onClick={goToEmployerAuth}
            className="rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-[#1F53C4] hover:bg-blue-50"
          >
            Post a role
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-12 text-xs text-slate-600">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 px-6 sm:grid-cols-4">
          <div className="space-y-2">
            <BrandLogo to="/" />
            <p className="text-[11px] leading-relaxed text-slate-500">
              Connecting emerging-market talent with global teams through
              verifiable work samples.
            </p>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-[#0F172A]">Employers</p>
            <ul className="space-y-1.5 text-[11px]">
              <li>
                <Link to="/employers" className="hover:text-[#0F172A]">
                  VettedSprint for employers
                </Link>
              </li>
              <li>
                <Link
                  to={EMPLOYER_AUTH_PATH}
                  className="hover:text-[#0F172A]"
                >
                  Employer dashboard
                </Link>
              </li>
              <li>
                <Link
                  to={EMPLOYER_AUTH_PATH}
                  className="hover:text-[#0F172A]"
                >
                  Post a job &amp; sprint
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-[#0F172A]">Candidates</p>
            <ul className="space-y-1.5 text-[11px]">
              <li>
                <Link to="/candidate/openings" className="hover:text-[#0F172A]">
                  Micro-sprint catalog
                </Link>
              </li>
              <li>
                <Link to="/candidate/dashboard" className="hover:text-[#0F172A]">
                  Open roles
                </Link>
              </li>
              <li>
                <Link to="/candidate/profile" className="hover:text-[#0F172A]">
                  Verified profile
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-[#0F172A]">Account</p>
            <ul className="space-y-1.5 text-[11px]">
              <li>
                <Link to="/employer/login" className="hover:text-[#0F172A]">
                  Sign in
                </Link>
              </li>
              <li>
                <Link
                  to={EMPLOYER_AUTH_PATH}
                  className="hover:text-[#0F172A]"
                >
                  Create account
                </Link>
              </li>
              <li>
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <ShieldCheck className="h-3 w-3 text-[#0B7B71]" />
                  <span>Integrity assured</span>
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mx-auto mt-10 max-w-6xl border-t border-slate-100 pt-6 text-center text-[11px] text-slate-400">
          © 2026 VettedSprint. All Rights Reserved.
        </div>
      </footer>
    </div>
  );
}

export default EmployerLandingPage;