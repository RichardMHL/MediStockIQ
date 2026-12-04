import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Activity, ShieldCheck, Hospital, Truck, HeartHandshake, Lock, ArrowRight } from 'lucide-react';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

export const LoginPage: React.FC = () => {
  const { login, demoLogin } = useAuth();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('demo123');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(username, password);
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async (key: string) => {
    setError(null);
    setLoading(true);
    try {
      await demoLogin(key);
    } catch (err: any) {
      setError(err.message || 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  const demoRoles = [
    {
      key: 'harare',
      title: 'Hospital Staff',
      org: 'Harare Central Referral Teaching Hospital',
      desc: 'Monitor facility stock, record receipts/issues, submit emergency requisitions.',
      icon: Hospital,
      badge: 'Harare Facility',
    },
    {
      key: 'bulawayo',
      title: 'Hospital Staff',
      org: 'Bulawayo Metropolitan District Hospital',
      desc: 'District level inventory monitoring, acute shortage tracking & oxygen reserves.',
      icon: Hospital,
      badge: 'Bulawayo Facility',
    },
    {
      key: 'zimpharma',
      title: 'Medical Supplier',
      org: 'ZimPharma Logistics Ltd',
      desc: 'View hospital supply requests, declare available quantities and lead times.',
      icon: Truck,
      badge: 'Logistics Partner',
    },
    {
      key: 'sponsor',
      title: 'Sponsor & Donor',
      org: 'African Healthcare Resilience Initiative',
      desc: 'Review unmet supply gaps, identify high-priority hospital shortages, pledge support.',
      icon: HeartHandshake,
      badge: 'International NGO',
    },
    {
      key: 'admin',
      title: 'System Administrator',
      org: 'National Oversight & Prototype Control',
      desc: 'System-wide monitoring, threshold parameter configuration, demo dataset reset.',
      icon: ShieldCheck,
      badge: 'Full Access',
    },
  ];

  return (
    <div className="login-shell min-h-screen flex flex-col justify-between">
      {/* Top Brand Header */}
      <div className="border-b border-slate-300/70 bg-white/65 py-4 px-6 backdrop-blur-xl sm:px-12">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-md border border-teal-800/20 flex items-center justify-center text-teal-800">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-xl tracking-tight text-slate-950">MediStockIQ</span>
              <p className="text-xs text-slate-600">Inventory and supply coordination demonstration</p>
            </div>
          </div>
          <span className="hidden sm:inline text-xs font-semibold px-2.5 py-1 border border-slate-300 text-slate-700">
            Zimbabwe · Sample data
          </span>
        </div>
      </div>

      <main className="flex-1 max-w-7xl mx-auto p-4 sm:p-8 w-full">
        {/* Prominent Mandatory Disclaimer */}
        <div className="mb-6">
          <DisclaimerBanner />
        </div>

        <div className="mb-7 max-w-3xl">
          <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            Inventory, expiry, and requisitions in one shared view.
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-700">
            Explore how healthcare teams can coordinate supply requests and review fictional stock records.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: 1-Click Demonstration Accounts */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs">
              <h2 className="text-lg font-bold text-slate-950">
                Explore a sample role
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                No account is needed. Choose a role to open its demonstration workspace.
              </p>

              <div className="mt-4 space-y-3">
                {demoRoles.map((role) => {
                  const Icon = role.icon;
                  return (
                    <button
                      key={role.key}
                      onClick={() => handleQuickDemo(role.key)}
                      disabled={loading}
                      className="w-full min-h-16 text-left p-3.5 rounded-lg border border-slate-300 hover:border-teal-700 hover:bg-white/90 transition-colors flex items-center justify-between group"
                    >
                      <div className="flex items-start gap-3">
                        <div className="p-2.5 rounded-md bg-slate-100 text-slate-700 group-hover:bg-teal-800 group-hover:text-white transition-colors">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-slate-800">{role.title}</span>
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                              {role.badge}
                            </span>
                          </div>
                          <p className="text-sm font-medium text-teal-900 mt-0.5">{role.org}</p>
                          <p className="text-sm text-slate-600 mt-0.5">{role.desc}</p>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-1 transition-all shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Design Decision Highlight */}
            <div className="bg-white/55 rounded-lg p-4 border border-slate-300/80 text-sm text-slate-700 leading-relaxed">
              <p className="font-bold text-slate-900 flex items-center gap-1.5 mb-1">
                <ShieldCheck className="w-4 h-4 text-teal-800" />
                Designed to complement existing systems
              </p>
              This prototype demonstrates shared supply visibility. It does not replace hospital information systems,
              established procurement processes, or authorized human review.
            </div>
          </div>

          {/* Right Column: Standard Login Form & Demo Credentials */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs">
              <div className="flex items-center gap-2 mb-4">
                <Lock className="w-5 h-5 text-teal-600" />
                <h3 className="font-bold text-slate-950 text-base">Sign in with demo credentials</h3>
              </div>

              {error && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                  {error}
                </div>
              )}

              <form onSubmit={handleManualLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    className="w-full min-h-11 px-3 py-2 text-base rounded-md border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    placeholder="e.g. admin or harare.staff"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full min-h-11 px-3 py-2 text-base rounded-md border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    placeholder="••••••••"
                  />
                  <p className="text-xs text-slate-600 mt-2">Shared demonstration password: <code className="bg-slate-100 px-1 py-0.5 rounded font-mono">demo123</code></p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-11 bg-teal-900 hover:bg-teal-950 text-white font-semibold py-2.5 px-4 rounded-md text-sm transition-colors disabled:opacity-50"
                >
                  {loading ? 'Authenticating...' : 'Sign In with Credentials'}
                </button>
              </form>

              <div className="mt-6 pt-4 border-t border-slate-100">
                <p className="text-sm font-semibold text-slate-800 mb-2">Demo account usernames</p>
                <div className="space-y-1.5 text-xs font-mono text-slate-700 bg-slate-50/75 p-3 rounded-md border border-slate-300">
                  <div>• <span className="font-semibold text-slate-800">admin</span> / demo123 (Administrator)</div>
                  <div>• <span className="font-semibold text-slate-800">harare.staff</span> / demo123 (Harare Hospital)</div>
                  <div>• <span className="font-semibold text-slate-800">bulawayo.staff</span> / demo123 (Bulawayo Hospital)</div>
                  <div>• <span className="font-semibold text-slate-800">zimpharma</span> / demo123 (Medical Supplier)</div>
                  <div>• <span className="font-semibold text-slate-800">sponsor.resilience</span> / demo123 (Donor / Sponsor)</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-300/70 bg-white/45 px-4 py-4 text-sm text-slate-600">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <span>Fictional sample data only. Do not enter real or confidential information.</span>
          <nav aria-label="Legal" className="flex items-center gap-4">
            <a href="/?page=privacy" className="underline underline-offset-4">Privacy</a>
            <a href="/?page=terms" className="underline underline-offset-4">Terms</a>
          </nav>
        </div>
      </footer>
    </div>
  );
};
