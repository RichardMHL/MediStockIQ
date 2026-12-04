import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Activity, ShieldCheck, Hospital, Truck, HeartHandshake, Lock, ArrowRight, ArrowLeft } from 'lucide-react';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

export const LoginPage: React.FC = () => {
  const { login, demoLogin } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showHospitalPicker, setShowHospitalPicker] = useState(false);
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
      key: 'hospital',
      title: 'Hospital Staff',
      org: 'Choose your hospital',
      desc: 'View facility stock, record receipts and issues, and submit urgent requests.',
      icon: Hospital,
      badge: '4 Facilities',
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

  const demoHospitals = [
    { key: 'harare', name: 'Harare Central Referral Teaching Hospital', location: 'Harare' },
    { key: 'bulawayo', name: 'Bulawayo Metropolitan District Hospital', location: 'Bulawayo' },
    { key: 'gweru', name: 'Gweru Provincial General Hospital', location: 'Midlands' },
    { key: 'mutare', name: 'Mutare District Healthcare Centre', location: 'Manicaland' },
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
              <div className="flex items-center gap-3">
                {showHospitalPicker && (
                  <button
                    type="button"
                    onClick={() => setShowHospitalPicker(false)}
                    className="p-2 rounded-md text-slate-600 hover:bg-slate-100"
                    aria-label="Back to roles"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <div>
                  <h2 className="text-lg font-bold text-slate-950">
                    {showHospitalPicker ? 'Choose your hospital' : 'Explore a sample role'}
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    {showHospitalPicker
                      ? 'Select a facility to open its demonstration workspace.'
                      : 'No account is needed. Choose a role to open its demonstration workspace.'}
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {showHospitalPicker ? demoHospitals.map((hospital) => (
                  <button
                    key={hospital.key}
                    type="button"
                    onClick={() => handleQuickDemo(hospital.key)}
                    disabled={loading}
                    className="w-full min-h-16 text-left p-3.5 rounded-lg border border-slate-300 hover:border-teal-700 hover:bg-white/90 transition-colors flex items-center justify-between group"
                  >
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 rounded-md bg-slate-100 text-slate-700 group-hover:bg-teal-800 group-hover:text-white transition-colors">
                        <Hospital className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                          {hospital.location}
                        </span>
                        <p className="text-sm font-semibold text-slate-800 mt-1">{hospital.name}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-1 transition-all shrink-0" />
                  </button>
                )) : demoRoles.map((role) => {
                  const Icon = role.icon;
                  return (
                    <button
                      key={role.key}
                      onClick={() => role.key === 'hospital' ? setShowHospitalPicker(true) : handleQuickDemo(role.key)}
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

          {/* Right Column: Standard Sign-in Form */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs">
              <div className="flex items-center gap-2 mb-4">
                <Lock className="w-5 h-5 text-teal-600" />
                <h3 className="font-bold text-slate-950 text-base">Team sign-in</h3>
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
                    placeholder="Enter your username"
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
                  <p className="text-xs text-slate-600 mt-2">Use your authorized account credentials.</p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-11 bg-teal-900 hover:bg-teal-950 text-white font-semibold py-2.5 px-4 rounded-md text-sm transition-colors disabled:opacity-50"
                >
                  {loading ? 'Authenticating...' : 'Sign In with Credentials'}
                </button>
              </form>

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

