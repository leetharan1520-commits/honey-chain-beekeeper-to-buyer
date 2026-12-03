import { useState } from 'react';
import { CheckCircle2, KeyRound, ShieldAlert, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    user,
    systemStatus,
    demoSignIn,
    loginWithPassword,
    registerAccount,
    signOut,
    apiFetch,
    refreshAll,
  } = useApp();

  const [mode, setMode] = useState<'demo' | 'login' | 'register' | 'reset'>('demo');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'beekeeper' | 'buyer'>('beekeeper');
  const [clusterName, setClusterName] = useState('');
  const [district, setDistrict] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!authModalOpen) return null;

  const handleDemo = async (userId: string) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await demoSignIn(userId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await loginWithPassword(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const msg = await registerAccount({ name, email, password, role, clusterName, district });
      if (msg) setNotice(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmail = async () => {
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/verify-email', { method: 'POST' });
      await refreshAll();
      setNotice('Email marked verified in Demo Preview session.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white border border-[#E6E2D8] rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="font-display text-xl font-bold text-[#1C1917]">
              Account & Role Access
            </h2>
            <p className="text-xs text-[#57534E] mt-1">
              {systemStatus?.firebaseConfigured
                ? 'Firebase Authentication configured'
                : 'Demo Preview mode — Firebase not configured. In-memory sessions are for evaluation only.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#E6E2D8] text-[#57534E] hover:text-[#1C1917]"
            aria-label="Close account modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {user && (
          <div className="p-4 rounded-lg bg-[#F3F1EC] border border-[#E6E2D8] space-y-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#1C1917]">{user.name}</span>
              <span className="font-mono text-xs text-[#78350F] uppercase">{user.role}</span>
            </div>
            <p className="text-xs text-[#57534E]">
              {user.email} · Approval: {user.approved ? 'Approved' : 'Pending Coordinator Approval'} · Email:{' '}
              {user.emailVerified ? 'Verified' : 'Unverified'}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {!user.emailVerified && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleVerifyEmail}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#15803D] text-[#15803D] hover:bg-[#15803D]/10"
                >
                  Verify Email (Demo)
                </button>
              )}
              <button
                type="button"
                onClick={signOut}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E6E2D8] bg-white text-[#1C1917] hover:bg-[#FAF9F6]"
              >
                Sign Out
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-1 p-1 bg-[#F3F1EC] rounded-lg text-xs font-medium">
          {(
            [
              ['demo', 'Demo Roles'],
              ['login', 'Sign In'],
              ['register', 'Register'],
              ['reset', 'Reset Password'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMode(id);
                setError(null);
                setNotice(null);
              }}
              className={`flex-1 py-2 px-2 rounded-md transition-colors whitespace-nowrap ${
                mode === id ? 'bg-white text-[#1C1917] font-semibold' : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D]">
            {notice}
          </div>
        )}

        {mode === 'demo' && (
          <div className="space-y-3">
            <div className="p-3 rounded-lg bg-[#FEF3C7] border border-[#F59E0B]/40 flex items-start gap-2 text-xs text-[#78350F]">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                These are fictional <strong>DEMO PREVIEW</strong> accounts. Do not treat Demo Preview as production Firebase authentication.
              </span>
            </div>
            <div className="space-y-2">
              {[
                {
                  id: 'bk-karthik',
                  title: 'Karthik Rajan · Beekeeper (Sathyamangalam)',
                  sub: 'Owns Bhavani Foothill Apiary, 2 hives, 1 demo scale, HC-2026-SAT-001',
                },
                {
                  id: 'bk-meena',
                  title: 'Meena Sundaram · Beekeeper (Kolli Hills)',
                  sub: 'Owns Kolli Slope Apiary, manual pin & move history, HC-2026-KOL-002',
                },
                {
                  id: 'buyer-anand',
                  title: 'Anandhi Krishnan · Buyer / Customer',
                  sub: 'Can submit purchase requests & feedback; blocked from beekeeper workspace',
                },
                {
                  id: 'coord-selvam',
                  title: 'Selvam Natarajan · Cluster Coordinator / Admin',
                  sub: 'Approves beekeepers, verifies lab reports & packer licenses, sets quality thresholds',
                },
              ].map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemo(acc.id)}
                  className="w-full text-left p-3.5 rounded-lg border border-[#E6E2D8] hover:border-[#B45309] hover:bg-[#FAF9F6] transition-colors flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#1C1917]">{acc.title}</div>
                    <div className="text-xs text-[#57534E] mt-0.5">{acc.sub}</div>
                  </div>
                  <span className="text-xs font-semibold text-[#B45309] shrink-0">Use Role</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[#1C1917] mb-1">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label htmlFor="login-pass" className="block text-xs font-medium text-[#1C1917] mb-1">
                Password
              </label>
              <input
                id="login-pass"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#B45309] hover:bg-[#92400E] rounded-lg"
            >
              Sign In
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3">
            <p className="text-xs text-[#57534E]">
              Coordinator/Admin rights cannot be self-selected during registration; only Beekeeper or Buyer accounts can be created here.
            </p>
            <div>
              <label htmlFor="reg-role" className="block text-xs font-medium text-[#1C1917] mb-1">
                Account Role
              </label>
              <select
                id="reg-role"
                value={role}
                onChange={(e) => setRole(e.target.value as 'beekeeper' | 'buyer')}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white"
              >
                <option value="beekeeper">Beekeeper (requires coordinator approval)</option>
                <option value="buyer">Buyer / Customer</option>
              </select>
            </div>
            <div>
              <label htmlFor="reg-name" className="block text-xs font-medium text-[#1C1917] mb-1">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-email" className="block text-xs font-medium text-[#1C1917] mb-1">
                  Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="reg-pass" className="block text-xs font-medium text-[#1C1917] mb-1">
                  Password (min 8 chars)
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-cluster" className="block text-xs font-medium text-[#1C1917] mb-1">
                  Cluster Name (Public Area)
                </label>
                <input
                  id="reg-cluster"
                  type="text"
                  value={clusterName}
                  onChange={(e) => setClusterName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
                  placeholder="e.g. Gobichettipalayam Cluster"
                />
              </div>
              <div>
                <label htmlFor="reg-district" className="block text-xs font-medium text-[#1C1917] mb-1">
                  District / State
                </label>
                <input
                  id="reg-district"
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
                  placeholder="e.g. Erode, Tamil Nadu"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#B45309] hover:bg-[#92400E] rounded-lg flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Create Account</span>
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleReset} className="space-y-3">
            <div>
              <label htmlFor="reset-email" className="block text-xs font-medium text-[#1C1917] mb-1">
                Account Email
              </label>
              <input
                id="reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1C1917] hover:bg-[#44403C] rounded-lg flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" />
              <span>Request Password Reset</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
