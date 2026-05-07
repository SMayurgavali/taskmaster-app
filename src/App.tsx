import { useState, useEffect, useCallback, useRef, createContext, useContext } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

// ==================== TYPES ====================
type Role = 'owner' | 'user';
type Handler = 'personal' | 'business';
type TransactionType = 'income' | 'expense';
type TimePeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

interface User {
  username: string;
  password: string;
  role: Role;
  createdAt: string;
}

interface Transaction {
  id: string;
  amount: number;
  title: string;
  date: string;
  handler: Handler;
  type: TransactionType;
  user: string;
}

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface AuthContextType {
  user: User | null;
  login: (username: string, password: string) => boolean;
  logout: () => void;
  addToast: (message: string, type: Toast['type']) => void;
}

// ==================== UTILITIES ====================
const generateId = (): string => {
  return `txn_${Date.now()}_${Math.random().toString(36).substr(2, 9)}_${Math.random().toString(36).substr(2, 5)}`;
};

const formatCurrency = (amount: number): string => {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  
  if (abs >= 1e7) {
    return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  } else if (abs >= 1e5) {
    return `${sign}₹${(abs / 1e5).toFixed(2)}L`;
  }
  return `${sign}₹${abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatCurrencyShort = (amount: number): string => {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  
  if (abs >= 1e7) {
    return `${sign}₹${(abs / 1e7).toFixed(1)}Cr`;
  } else if (abs >= 1e5) {
    return `${sign}₹${(abs / 1e5).toFixed(1)}L`;
  }
  return `${sign}₹${abs.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-IN', { 
    day: '2-digit', 
    month: 'short', 
    year: 'numeric' 
  });
};

const getDateRange = (period: TimePeriod): { start: Date; end: Date } => {
  const now = new Date();
  const start = new Date();
  
  switch (period) {
    case 'daily':
      start.setHours(0, 0, 0, 0);
      break;
    case 'weekly':
      start.setDate(now.getDate() - 7);
      start.setHours(0, 0, 0, 0);
      break;
    case 'monthly':
      start.setMonth(now.getMonth() - 1);
      start.setHours(0, 0, 0, 0);
      break;
    case 'yearly':
      start.setFullYear(now.getFullYear() - 1);
      start.setHours(0, 0, 0, 0);
      break;
  }
  
  return { start, end: now };
};

const STORAGE_KEYS = {
  TRANSACTIONS: 'taskmaster_transactions',
  USERS: 'taskmaster_users',
  CURRENT_USER: 'taskmaster_current_user'
};

const DEFAULT_USERS: User[] = [
  { username: 'admin', password: 'admin123', role: 'owner', createdAt: new Date().toISOString() },
  { username: 'user1', password: 'user123', role: 'user', createdAt: new Date().toISOString() },
  { username: 'user2', password: 'user123', role: 'user', createdAt: new Date().toISOString() }
];

const generateSampleTransactions = (): Transaction[] => {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86400000);
  const twoDaysAgo = new Date(now.getTime() - 172800000);
  const threeDaysAgo = new Date(now.getTime() - 259200000);
  const weekAgo = new Date(now.getTime() - 604800000);
  const twoWeeksAgo = new Date(now.getTime() - 1209600000);
  const monthAgo = new Date(now.getTime() - 2592000000);
  
  return [
    // Owner transactions
    {
      id: generateId(),
      amount: 125000,
      title: 'Q4 Client Payment - Marketing Campaign',
      date: now.toISOString(),
      handler: 'business',
      type: 'income',
      user: 'admin'
    },
    {
      id: generateId(),
      amount: 8500,
      title: 'Office Rent',
      date: yesterday.toISOString(),
      handler: 'business',
      type: 'expense',
      user: 'admin'
    },
    {
      id: generateId(),
      amount: 45000,
      title: 'Freelance Design Project',
      date: twoDaysAgo.toISOString(),
      handler: 'personal',
      type: 'income',
      user: 'admin'
    },
    {
      id: generateId(),
      amount: 1200,
      title: 'Lunch Meeting',
      date: threeDaysAgo.toISOString(),
      handler: 'personal',
      type: 'expense',
      user: 'admin'
    },
    {
      id: generateId(),
      amount: 3500,
      title: 'Internet & Phone Bill',
      date: weekAgo.toISOString(),
      handler: 'business',
      type: 'expense',
      user: 'admin'
    },
    // User1 transactions
    {
      id: generateId(),
      amount: 55000,
      title: 'Monthly Salary',
      date: now.toISOString(),
      handler: 'personal',
      type: 'income',
      user: 'user1'
    },
    {
      id: generateId(),
      amount: 8500,
      title: 'Groceries & Essentials',
      date: yesterday.toISOString(),
      handler: 'personal',
      type: 'expense',
      user: 'user1'
    },
    {
      id: generateId(),
      amount: 25000,
      title: 'Social Media Management',
      date: twoDaysAgo.toISOString(),
      handler: 'business',
      type: 'income',
      user: 'user1'
    },
    {
      id: generateId(),
      amount: 15000,
      title: 'Software Subscriptions',
      date: threeDaysAgo.toISOString(),
      handler: 'business',
      type: 'expense',
      user: 'user1'
    },
    {
      id: generateId(),
      amount: 3200,
      title: 'Electricity Bill',
      date: weekAgo.toISOString(),
      handler: 'personal',
      type: 'expense',
      user: 'user1'
    },
    {
      id: generateId(),
      amount: 18000,
      title: 'Logo Design Work',
      date: twoWeeksAgo.toISOString(),
      handler: 'business',
      type: 'income',
      user: 'user1'
    },
    // User2 transactions
    {
      id: generateId(),
      amount: 42000,
      title: 'Salary Credit',
      date: now.toISOString(),
      handler: 'personal',
      type: 'income',
      user: 'user2'
    },
    {
      id: generateId(),
      amount: 6500,
      title: 'Rent Share',
      date: yesterday.toISOString(),
      handler: 'personal',
      type: 'expense',
      user: 'user2'
    },
    {
      id: generateId(),
      amount: 32000,
      title: 'Video Editing Project',
      date: threeDaysAgo.toISOString(),
      handler: 'business',
      type: 'income',
      user: 'user2'
    },
    {
      id: generateId(),
      amount: 2200,
      title: 'Transportation',
      date: weekAgo.toISOString(),
      handler: 'personal',
      type: 'expense',
      user: 'user2'
    },
    {
      id: generateId(),
      amount: 5000,
      title: 'Camera Equipment Rental',
      date: monthAgo.toISOString(),
      handler: 'business',
      type: 'expense',
      user: 'user2'
    }
  ];
};

// ==================== CONTEXT ====================
const AuthContext = createContext<AuthContextType>({
  user: null,
  login: () => false,
  logout: () => {},
  addToast: () => {}
});

const useAuth = () => useContext(AuthContext);

// ==================== COMPONENTS ====================

// Toast Notification System
const ToastContainer = ({ toasts, removeToast }: { toasts: Toast[]; removeToast: (id: string) => void }) => {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map(toast => (
        <ToastItem key={toast.id} toast={toast} onRemove={removeToast} />
      ))}
    </div>
  );
};

const ToastItem = ({ toast, onRemove }: { toast: Toast; onRemove: (id: string) => void }) => {
  const [exiting, setExiting] = useState(false);
  
  useEffect(() => {
    const timer = setTimeout(() => {
      setExiting(true);
      setTimeout(() => onRemove(toast.id), 300);
    }, 2600);
    
    return () => clearTimeout(timer);
  }, [toast.id, onRemove]);
  
  const icons: Record<string, string> = {
    success: '✓',
    error: '✕',
    info: 'ℹ'
  };
  
  const colors: Record<string, string> = {
    success: 'border-[#00e5a0]/40 bg-[#00e5a0]/10',
    error: 'border-[#ff4757]/40 bg-[#ff4757]/10',
    info: 'border-blue-400/40 bg-blue-500/10'
  };
  
  const textColors: Record<string, string> = {
    success: 'text-[#00e5a0]',
    error: 'text-[#ff4757]',
    info: 'text-blue-400'
  };
  
  return (
    <div className={`pointer-events-auto glass-strong rounded-xl p-4 border ${colors[toast.type]} ${exiting ? 'toast-exit' : 'toast-enter'} shadow-lg`}>
      <div className="flex items-center gap-3">
        <span className={`text-lg font-bold ${textColors[toast.type]}`}>{icons[toast.type]}</span>
        <p className="flex-1 text-sm text-white">{toast.message}</p>
        <button 
          onClick={() => onRemove(toast.id)}
          className="text-[#6b6b80] hover:text-white transition-colors ml-2"
        >
          ×
        </button>
      </div>
    </div>
  );
};

// Welcome Screen / Landing Page
const WelcomeScreen = ({ onGetStarted }: { onGetStarted: () => void }) => {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden" 
         style={{ background: 'linear-gradient(135deg, #0a0a12 0%, #101018 50%, #1a1a2e 100%)' }}>
      
      {/* Background decorations */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-[#00e5a0]/5 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-[#00e5a0]/5 rounded-full blur-3xl"></div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-[#00e5a0]/3 rounded-full blur-3xl"></div>
      </div>
      
      <div className="relative z-10 max-w-2xl w-full text-center animate-fade-in">
        {/* Logo */}
        <div className="inline-flex h-20 w-20 items-center justify-center rounded-3xl mb-6 animate-pulse-slow" 
             style={{ background: 'linear-gradient(135deg, #00e5a0, #00c98d)' }}>
          <span className="text-4xl">💰</span>
        </div>
        
        {/* Title */}
        <h1 className="text-5xl md:text-6xl font-heading font-bold text-white mb-4 tracking-tight">
          TaskMaster
        </h1>
        <p className="text-xl md:text-2xl text-[#00e5a0] font-heading font-medium mb-2">
          Premium Expense Manager
        </p>
        <p className="text-[#6b6b80] mb-8 max-w-md mx-auto">
          Anish Creation — The ultimate financial management tool for individuals and businesses
        </p>
        
        {/* Features Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
          {[
            { icon: '🔐', label: 'Secure RBAC' },
            { icon: '📊', label: 'Real-time Analytics' },
            { icon: '💼', label: 'Dual Channels' },
            { icon: '📄', label: 'PDF Reports' }
          ].map((feature, i) => (
            <div key={feature.label} 
                 className="glass rounded-xl p-4 animate-slide-up"
                 style={{ animationDelay: `${i * 0.1}s` }}>
              <span className="text-2xl block mb-2">{feature.icon}</span>
              <span className="text-sm text-[#a0a0b8]">{feature.label}</span>
            </div>
          ))}
        </div>
        
        {/* CTA Button */}
        <button 
          onClick={onGetStarted}
          className="btn-primary text-lg px-10 py-4 animate-pulse-slow"
        >
          Get Started
          <svg className="w-5 h-5 ml-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </button>
        
        <p className="text-xs text-[#6b6b80] mt-6">
          Free forever • No credit card required • Works offline
        </p>
      </div>
    </div>
  );
};

// Login Screen
const LoginScreen = ({ 
  onLogin, 
  onBack
}: { 
  onLogin: (username: string, password: string) => boolean;
  onBack: () => void;
}) => {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<Role>('user');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const usernameRef = useRef<HTMLInputElement>(null);
  
  useEffect(() => {
    setTimeout(() => usernameRef.current?.focus(), 100);
  }, [isRegister]);
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    if (isRegister) {
      // Registration
      if (!username.trim() || !password.trim()) {
        setError('Please fill in all fields');
        return;
      }
      
      if (username.length < 3) {
        setError('Username must be at least 3 characters');
        return;
      }
      
      if (password.length < 6) {
        setError('Password must be at least 6 characters');
        return;
      }
      
      if (password !== confirmPassword) {
        setError('Passwords do not match');
        return;
      }
      
      // Check if user exists
      const storedUsers = localStorage.getItem(STORAGE_KEYS.USERS);
      const users: User[] = storedUsers ? JSON.parse(storedUsers) : DEFAULT_USERS;
      
      if (users.find(u => u.username.toLowerCase() === username.toLowerCase())) {
        setError('Username already exists');
        return;
      }
      
      // Add new user
      const newUser: User = {
        username: username.trim(),
        password,
        role,
        createdAt: new Date().toISOString()
      };
      
      users.push(newUser);
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
      
      setSuccess('Account created successfully! You can now login.');
      setIsRegister(false);
      setPassword('');
      setConfirmPassword('');
      return;
    }
    
    // Login
    if (!username.trim() || !password.trim()) {
      setError('Please enter both username and password');
      return;
    }
    
    const success = onLogin(username, password);
    if (!success) {
      setError('Invalid credentials. Try the demo accounts below!');
    }
  };
  
  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative" 
         style={{ background: 'linear-gradient(135deg, #0a0a12 0%, #101018 50%, #1a1a2e 100%)' }}>
      
      {/* Background decorations */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-[#00e5a0]/5 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-[#00e5a0]/5 rounded-full blur-3xl"></div>
      </div>
      
      <div className="w-full max-w-md relative z-10">
        {/* Back Button */}
        <button 
          onClick={onBack}
          className="mb-6 flex items-center gap-2 text-[#6b6b80] hover:text-white transition-colors"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          Back
        </button>
        
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl mb-4" 
               style={{ background: 'linear-gradient(135deg, #00e5a0, #00c98d)' }}>
            <span className="text-2xl">💰</span>
          </div>
          <h1 className="text-3xl font-heading font-bold text-white mb-2">TaskMaster</h1>
          <p className="text-[#6b6b80]">Anish Creation — Premium Expense Manager</p>
        </div>
        
        {/* Login Card */}
        <div className="glass-strong rounded-2xl p-8">
          <h2 className="text-xl font-heading font-semibold text-white mb-6 text-center">
            {isRegister ? 'Create Account' : 'Welcome Back'}
          </h2>
          
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-[#ff4757]/10 border border-[#ff4757]/30 text-[#ff4757] text-sm text-center animate-fade-in">
              {error}
            </div>
          )}
          
          {success && (
            <div className="mb-4 p-3 rounded-lg bg-[#00e5a0]/10 border border-[#00e5a0]/30 text-[#00e5a0] text-sm text-center animate-fade-in">
              {success}
            </div>
          )}
          
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm text-[#a0a0b8] mb-2">Username</label>
              <input
                ref={usernameRef}
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={isRegister ? "Choose a username" : "Enter your username"}
                className="input-field"
                autoComplete="username"
              />
            </div>
            
            <div>
              <label className="block text-sm text-[#a0a0b8] mb-2">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isRegister ? "Create a password" : "Enter your password"}
                className="input-field"
                autoComplete={isRegister ? "new-password" : "current-password"}
              />
            </div>
            
            {isRegister && (
              <>
                <div>
                  <label className="block text-sm text-[#a0a0b8] mb-2">Confirm Password</label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm your password"
                    className="input-field"
                    autoComplete="new-password"
                  />
                </div>
                
                <div>
                  <label className="block text-sm text-[#a0a0b8] mb-2">Account Type</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setRole('user')}
                      className={`p-4 rounded-xl border transition-all text-left ${
                        role === 'user' 
                          ? 'bg-[#101018] border-[#a0a0b8] text-white' 
                          : 'bg-transparent border-[#252535] text-[#6b6b80] hover:border-[#353550]'
                      }`}
                    >
                      <span className="text-xl block mb-1">👤</span>
                      <span className="text-sm font-medium block">Personal</span>
                      <span className="text-xs text-[#6b6b80] block">For individuals</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole('owner')}
                      className={`p-4 rounded-xl border transition-all text-left ${
                        role === 'owner' 
                          ? 'bg-[#101018] border-[#00e5a0] text-[#00e5a0]' 
                          : 'bg-transparent border-[#252535] text-[#6b6b80] hover:border-[#353550]'
                      }`}
                    >
                      <span className="text-xl block mb-1">👑</span>
                      <span className="text-sm font-medium block">Business</span>
                      <span className="text-xs text-[#6b6b80] block">Full access</span>
                    </button>
                  </div>
                </div>
              </>
            )}
            
            <button type="submit" className="btn-primary w-full py-3 mt-2">
              {isRegister ? 'Create Account' : 'Sign In'}
            </button>
          </form>
          
          <div className="mt-6 text-center">
            <button 
              onClick={() => {
                setIsRegister(!isRegister);
                setError('');
                setSuccess('');
                setPassword('');
                setConfirmPassword('');
              }}
              className="text-sm text-[#00e5a0] hover:underline"
            >
              {isRegister ? 'Already have an account? Sign in' : "Don't have an account? Create one"}
            </button>
          </div>
          
          {!isRegister && (
            <div className="mt-6 pt-6 border-t border-[#252535]">
              <p className="text-xs text-[#6b6b80] text-center mb-3 font-medium">🚀 Demo Accounts (Click to auto-fill)</p>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <button 
                  onClick={() => { setUsername('admin'); setPassword('admin123'); }}
                  className="p-3 rounded-lg bg-[#101018] hover:bg-[#1a1a2e] border border-[#252535] hover:border-[#00e5a0] transition-all text-left"
                >
                  <p className="text-[#00e5a0] font-semibold">👑 Owner Access</p>
                  <p className="text-[#a0a0b8] mt-1">admin / admin123</p>
                  <p className="text-[#6b6b80] text-[10px] mt-1">See all users' data</p>
                </button>
                <button 
                  onClick={() => { setUsername('user1'); setPassword('user123'); }}
                  className="p-3 rounded-lg bg-[#101018] hover:bg-[#1a1a2e] border border-[#252535] hover:border-[#a0a0b8] transition-all text-left"
                >
                  <p className="text-[#a0a0b8] font-semibold">👤 User Access</p>
                  <p className="text-[#a0a0b8] mt-1">user1 / user123</p>
                  <p className="text-[#6b6b80] text-[10px] mt-1">Personal view only</p>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Header Component
const Header = ({ onExportPDF }: { onExportPDF: () => void }) => {
  const { user, logout } = useAuth();
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  
  return (
    <header className="sticky top-0 z-50 glass-strong border-b border-[#252535]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl flex items-center justify-center" 
                 style={{ background: 'linear-gradient(135deg, #00e5a0, #00c98d)' }}>
              <span className="text-lg">💰</span>
            </div>
            <div className="hidden sm:block">
              <h1 className="font-heading font-bold text-white text-lg leading-tight">TaskMaster</h1>
              <p className="text-[10px] text-[#6b6b80] -mt-0.5">Anish Creation</p>
            </div>
          </div>
          
          {/* Desktop Actions */}
          <div className="hidden md:flex items-center gap-4">
            <div className="flex items-center gap-2 bg-[#101018] rounded-lg px-3 py-2">
              <span className="text-[#6b6b80] text-sm">Welcome,</span>
              <span className="font-semibold text-white text-sm">{user?.username}</span>
              <span className={`badge ${user?.role === 'owner' ? 'badge-owner' : 'badge-user'}`}>
                {user?.role === 'owner' ? '👑 Owner' : '👤 User'}
              </span>
            </div>
            
            <button 
              onClick={onExportPDF}
              className="btn-secondary"
              title="Export PDF (Ctrl+P)"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
              <span>Export</span>
              <span className="kbd">⌘P</span>
            </button>
            
            <button 
              onClick={logout} 
              className="btn-secondary text-[#ff4757] border-[#ff4757]/30 hover:bg-[#ff4757]/10 hover:border-[#ff4757]"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Logout</span>
            </button>
          </div>
          
          {/* Mobile Menu Button */}
          <div className="md:hidden flex items-center gap-2">
            <span className={`badge ${user?.role === 'owner' ? 'badge-owner' : 'badge-user'}`}>
              {user?.role === 'owner' ? '👑' : '👤'}
            </span>
            <button 
              onClick={() => setShowMobileMenu(!showMobileMenu)}
              className="p-2 text-[#a0a0b8] hover:text-white"
            >
              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                {showMobileMenu ? (
                  <path d="M18 6L6 18M6 6l12 12" />
                ) : (
                  <>
                    <line x1="3" y1="12" x2="21" y2="12" />
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <line x1="3" y1="18" x2="21" y2="18" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>
        
        {/* Mobile Menu */}
        {showMobileMenu && (
          <div className="md:hidden mt-4 pt-4 border-t border-[#252535] animate-fade-in">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-[#6b6b80] text-sm">Logged in as</span>
              <span className="font-semibold text-white">{user?.username}</span>
            </div>
            <div className="flex flex-col gap-2">
              <button 
                onClick={() => { onExportPDF(); setShowMobileMenu(false); }}
                className="btn-secondary justify-start"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
                Export PDF Report
              </button>
              <button 
                onClick={logout} 
                className="btn-danger justify-start"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                Logout
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};

// Stats Cards
const StatsCards = ({ transactions }: { transactions: Transaction[] }) => {
  const totalIncome = transactions
    .filter(t => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  
  const totalExpense = transactions
    .filter(t => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  
  const netBalance = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 
    ? Math.min(100, ((totalIncome - totalExpense) / totalIncome) * 100)
    : 0;
  const isOverBudget = totalExpense > totalIncome;
  
  const stats = [
    {
      label: 'Total Income',
      value: formatCurrencyShort(totalIncome),
      subtext: `${transactions.filter(t => t.type === 'income').length} entries`,
      color: '#00e5a0',
      icon: '📈',
      bg: 'from-[#00e5a0]/10 to-transparent'
    },
    {
      label: 'Total Expense',
      value: formatCurrencyShort(totalExpense),
      subtext: `${transactions.filter(t => t.type === 'expense').length} entries`,
      color: '#ff4757',
      icon: '📉',
      bg: 'from-[#ff4757]/10 to-transparent'
    },
    {
      label: 'Net Balance',
      value: formatCurrencyShort(netBalance),
      subtext: netBalance >= 0 ? 'Positive balance' : 'Negative balance',
      color: netBalance >= 0 ? '#00e5a0' : '#ff4757',
      icon: netBalance >= 0 ? '💎' : '⚠️',
      bg: netBalance >= 0 ? 'from-[#00e5a0]/10 to-transparent' : 'from-[#ff4757]/10 to-transparent'
    }
  ];
  
  return (
    <div className="space-y-4">
      <div className="stats-grid">
        {stats.map((stat, index) => (
          <div 
            key={stat.label} 
            className={`stat-card animate-slide-up bg-gradient-to-br ${stat.bg}`}
            style={{ animationDelay: `${index * 0.1}s` }}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-[#a0a0b8] font-medium">{stat.label}</span>
              <span className="text-xl">{stat.icon}</span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold" style={{ color: stat.color }}>
              {stat.value}
            </p>
            <p className="text-xs text-[#6b6b80] mt-1">{stat.subtext}</p>
          </div>
        ))}
      </div>
      
      {/* Savings Rate Card */}
      <div className="stat-card animate-slide-up" style={{ animationDelay: '0.3s' }}>
        <div className="flex items-center justify-between mb-3">
          <div>
            <span className="text-sm text-[#a0a0b8] font-medium block">Savings Rate</span>
            <span className="text-xs text-[#6b6b80]">
              {isOverBudget ? 'Spending more than earning' : 'Amount saved from income'}
            </span>
          </div>
          <span className={`text-2xl font-bold ${isOverBudget ? 'text-[#ff4757]' : 'text-[#00e5a0]'}`}>
            {isOverBudget ? `-${Math.abs(100 - savingsRate).toFixed(1)}%` : `${savingsRate.toFixed(1)}%`}
          </span>
        </div>
        <div className="progress-bar">
          <div 
            className={`progress-fill ${isOverBudget ? 'over-budget' : ''}`}
            style={{ width: `${Math.min(100, Math.abs(isOverBudget ? 100 + (100 - savingsRate) : savingsRate))}%` }}
          />
        </div>
        <div className="flex justify-between mt-2 text-xs text-[#6b6b80]">
          <span>0%</span>
          <span className={savingsRate >= 50 ? 'text-[#00e5a0]' : savingsRate >= 20 ? 'text-[#ffa726]' : 'text-[#ff4757]'}>
            {savingsRate >= 50 ? '🎉 Excellent savings!' : savingsRate >= 20 ? '👍 Good progress' : '💡 Try to save more'}
          </span>
          <span>100%</span>
        </div>
      </div>
    </div>
  );
};

// Control Bar
const ControlBar = ({
  handler,
  setHandler,
  period,
  setPeriod,
  searchQuery,
  setSearchQuery,
  showAddModal,
  transactionCount
}: {
  handler: Handler | 'all';
  setHandler: (h: Handler | 'all') => void;
  period: TimePeriod;
  setPeriod: (p: TimePeriod) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  showAddModal: () => void;
  transactionCount: number;
}) => {
  const searchInputRef = useRef<HTMLInputElement>(null);
  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  
  const handlers: { value: Handler | 'all'; label: string; icon: string }[] = [
    { value: 'all', label: 'All', icon: '📊' },
    { value: 'personal', label: 'Personal', icon: '👤' },
    { value: 'business', label: 'Business', icon: '💼' }
  ];
  
  const periods: { value: TimePeriod; label: string }[] = [
    { value: 'daily', label: 'Today' },
    { value: 'weekly', label: '7 Days' },
    { value: 'monthly', label: '30 Days' },
    { value: 'yearly', label: 'Year' }
  ];
  
  return (
    <div className="space-y-4 animate-slide-up" style={{ animationDelay: '0.2s' }}>
      {/* Filters Row */}
      <div className="glass rounded-xl p-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-4">
          {/* Handler Toggle */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <span className="text-sm text-[#a0a0b8] font-medium whitespace-nowrap">Channel:</span>
            <div className="flex gap-1 bg-[#101018] rounded-lg p-1">
              {handlers.map(h => (
                <button
                  key={h.value}
                  onClick={() => setHandler(h.value)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5 ${
                    handler === h.value
                      ? 'bg-[#00e5a0] text-[#101018]'
                      : 'text-[#a0a0b8] hover:text-white hover:bg-[#252535]'
                  }`}
                >
                  <span className="text-sm">{h.icon}</span>
                  <span className="hidden sm:inline">{h.label}</span>
                </button>
              ))}
            </div>
          </div>
          
          {/* Period Toggle */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 lg:ml-auto">
            <span className="text-sm text-[#a0a0b8] font-medium whitespace-nowrap">Period:</span>
            <div className="flex gap-1 bg-[#101018] rounded-lg p-1">
              {periods.map(p => (
                <button
                  key={p.value}
                  onClick={() => setPeriod(p.value)}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                    period === p.value
                      ? 'bg-[#00e5a0] text-[#101018]'
                      : 'text-[#a0a0b8] hover:text-white hover:bg-[#252535]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      
      {/* Search and Add Row */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 relative">
          <svg 
            className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#6b6b80]"
            viewBox="0 0 24 24" 
            fill="none" 
            stroke="currentColor" 
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search transactions..."
            className="input-field pl-12 pr-16"
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 hidden sm:block">
            <span className="kbd">⌘F</span>
          </span>
        </div>
        
        <button onClick={showAddModal} className="btn-primary whitespace-nowrap">
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          <span>Add Transaction</span>
        </button>
      </div>
      
      {/* Results Info */}
      {(searchQuery || handler !== 'all' || period !== 'monthly') && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-[#6b6b80]">
            Showing <span className="text-white font-medium">{transactionCount}</span> 
            {transactionCount === 1 ? ' result' : ' results'}
            {searchQuery && <span> for "<span className="text-[#00e5a0]">{searchQuery}</span>"</span>}
          </span>
          {(searchQuery || handler !== 'all' || period !== 'monthly') && (
            <button 
              onClick={() => { setSearchQuery(''); setHandler('all'); setPeriod('monthly'); }}
              className="text-[#00e5a0] hover:underline text-sm"
            >
              Clear filters
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// Transaction List
const TransactionList = ({
  transactions,
  currentUser,
  onDelete,
  searchQuery
}: {
  transactions: Transaction[];
  currentUser: User;
  onDelete: (id: string) => void;
  searchQuery: string;
}) => {
  if (transactions.length === 0) {
    return (
      <div className="empty-state glass rounded-xl py-16">
        <div className="text-6xl mb-4">{searchQuery ? '🔍' : '📭'}</div>
        <h3 className="text-xl font-heading font-semibold text-white mb-2">
          {searchQuery ? 'No Results Found' : 'No Transactions Yet'}
        </h3>
        <p className="text-[#6b6b80] max-w-sm">
          {searchQuery 
            ? `No transactions match "${searchQuery}". Try a different search term.`
            : 'Start by adding your first transaction to track your finances!'}
        </p>
      </div>
    );
  }
  
  // Group by date
  const groupedTransactions: { date: string; transactions: Transaction[] }[] = [];
  const dateGroups = new Map<string, Transaction[]>();
  
  transactions.forEach(t => {
    const dateKey = new Date(t.date).toDateString();
    if (!dateGroups.has(dateKey)) {
      dateGroups.set(dateKey, []);
    }
    dateGroups.get(dateKey)!.push(t);
  });
  
  dateGroups.forEach((txns, date) => {
    groupedTransactions.push({ date, transactions: txns });
  });
  
  return (
    <div className="space-y-6">
      {groupedTransactions.map((group, groupIndex) => (
        <div key={group.date} className="animate-slide-up" style={{ animationDelay: `${groupIndex * 0.05}s` }}>
          <h3 className="text-sm font-medium text-[#6b6b80] mb-3 px-1">
            {formatDate(new Date(group.date).toISOString())}
          </h3>
          <div className="space-y-2">
            {group.transactions.map((transaction, index) => {
              const isIncome = transaction.type === 'income';
              const canDelete = currentUser.role === 'owner' || transaction.user === currentUser.username;
              
              return (
                <div 
                  key={transaction.id}
                  className="transaction-item animate-fade-in"
                  style={{ animationDelay: `${index * 0.03}s` }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        isIncome ? 'bg-[#00e5a0]/10' : 'bg-[#ff4757]/10'
                      }`}>
                        <span className="text-lg">{isIncome ? '↑' : '↓'}</span>
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-medium text-white truncate">{transaction.title}</h4>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className={`text-xs px-2 py-0.5 rounded-full ${
                            transaction.handler === 'personal' 
                              ? 'bg-[#a0a0b8]/10 text-[#a0a0b8]' 
                              : 'bg-blue-500/10 text-blue-400'
                          }`}>
                            {transaction.handler === 'personal' ? '👤 Personal' : '💼 Business'}
                          </span>
                          {currentUser.role === 'owner' && (
                            <span className="text-xs text-[#6b6b80]">
                              by {transaction.user}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    <div className="text-right flex-shrink-0">
                      <p className={`text-lg font-bold ${isIncome ? 'text-[#00e5a0]' : 'text-[#ff4757]'}`}>
                        {isIncome ? '+' : '-'}{formatCurrency(transaction.amount)}
                      </p>
                      
                      {canDelete && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm('Delete this transaction?')) {
                              onDelete(transaction.id);
                            }
                          }}
                          className="mt-1 text-xs text-[#6b6b80] hover:text-[#ff4757] transition-colors px-2 py-1 rounded hover:bg-[#ff4757]/10"
                          title="Delete transaction"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};

// Add Transaction Modal
const AddTransactionModal = ({
  isOpen,
  onClose,
  onSave
}: {
  isOpen: boolean;
  onClose: () => void;
  onSave: (transaction: Omit<Transaction, 'id'>) => void;
}) => {
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [handler, setHandler] = useState<Handler>('personal');
  const [type, setType] = useState<TransactionType>('expense');
  const [errors, setErrors] = useState<{ title?: string; amount?: string }>({});
  
  const titleRef = useRef<HTMLInputElement>(null);
  
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => titleRef.current?.focus(), 150);
      // Reset form
      setTitle('');
      setAmount('');
      setDate(new Date().toISOString().split('T')[0]);
      setHandler('personal');
      setType('expense');
      setErrors({});
    }
  }, [isOpen]);
  
  // Keyboard shortcut
  useEffect(() => {
    if (!isOpen) return;
    
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSubmit(new Event('submit') as any);
      }
      if (e.key === 'Escape') {
        onClose();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, title, amount, date, handler, type, onClose]);
  
  const validate = (): boolean => {
    const newErrors: { title?: string; amount?: string } = {};
    
    if (!title.trim()) {
      newErrors.title = 'Title is required';
    } else if (title.length > 60) {
      newErrors.title = 'Title must be 60 characters or less';
    }
    
    const amountNum = parseFloat(amount);
    if (!amount || isNaN(amountNum)) {
      newErrors.amount = 'Amount is required';
    } else if (amountNum <= 0) {
      newErrors.amount = 'Amount must be greater than 0';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validate()) return;
    
    onSave({
      amount: parseFloat(amount),
      title: title.trim(),
      date: new Date(date).toISOString(),
      handler,
      type,
      user: user?.username || 'unknown'
    });
  };
  
  if (!isOpen) return null;
  
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content mx-4 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="p-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-heading font-bold text-white">Add Transaction</h2>
              <p className="text-sm text-[#6b6b80] mt-0.5">Track your income or expense</p>
            </div>
            <button 
              onClick={onClose} 
              className="p-2 text-[#6b6b80] hover:text-white hover:bg-[#252535] rounded-lg transition-all"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Title */}
            <div>
              <label className="block text-sm font-medium text-[#a0a0b8] mb-2">Title</label>
              <input
                ref={titleRef}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Office Supplies, Client Payment"
                className={`input-field ${errors.title ? 'error' : ''}`}
                maxLength={60}
              />
              {errors.title && (
                <p className="text-xs text-[#ff4757] mt-1.5 flex items-center gap-1">
                  <span>⚠️</span> {errors.title}
                </p>
              )}
              <p className="text-xs text-[#6b6b80] mt-1">{title.length}/60 characters</p>
            </div>
            
            {/* Amount */}
            <div>
              <label className="block text-sm font-medium text-[#a0a0b8] mb-2">Amount (₹)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6b6b80] text-lg">₹</span>
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className={`input-field pl-10 text-lg font-semibold ${errors.amount ? 'error' : ''}`}
                  step="0.01"
                  min="0"
                />
              </div>
              {errors.amount && (
                <p className="text-xs text-[#ff4757] mt-1.5 flex items-center gap-1">
                  <span>⚠️</span> {errors.amount}
                </p>
              )}
            </div>
            
            {/* Date */}
            <div>
              <label className="block text-sm font-medium text-[#a0a0b8] mb-2">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="input-field"
                max={new Date().toISOString().split('T')[0]}
              />
            </div>
            
            {/* Type Selection */}
            <div>
              <label className="block text-sm font-medium text-[#a0a0b8] mb-2">Transaction Type</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setType('income')}
                  className={`p-4 rounded-xl border-2 transition-all text-center ${
                    type === 'income'
                      ? 'bg-[#00e5a0]/10 border-[#00e5a0] text-[#00e5a0]'
                      : 'bg-transparent border-[#252535] text-[#a0a0b8] hover:border-[#353550]'
                  }`}
                >
                  <span className="text-2xl block mb-1">📈</span>
                  <span className="font-medium block">Income</span>
                  <span className="text-xs opacity-70">Money coming in</span>
                </button>
                <button
                  type="button"
                  onClick={() => setType('expense')}
                  className={`p-4 rounded-xl border-2 transition-all text-center ${
                    type === 'expense'
                      ? 'bg-[#ff4757]/10 border-[#ff4757] text-[#ff4757]'
                      : 'bg-transparent border-[#252535] text-[#a0a0b8] hover:border-[#353550]'
                  }`}
                >
                  <span className="text-2xl block mb-1">📉</span>
                  <span className="font-medium block">Expense</span>
                  <span className="text-xs opacity-70">Money going out</span>
                </button>
              </div>
            </div>
            
            {/* Handler Selection */}
            <div>
              <label className="block text-sm font-medium text-[#a0a0b8] mb-2">Account Handler</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setHandler('personal')}
                  className={`p-4 rounded-xl border-2 transition-all text-center ${
                    handler === 'personal'
                      ? 'bg-[#a0a0b8]/10 border-[#a0a0b8] text-white'
                      : 'bg-transparent border-[#252535] text-[#a0a0b8] hover:border-[#353550]'
                  }`}
                >
                  <span className="text-2xl block mb-1">👤</span>
                  <span className="font-medium block">Personal</span>
                  <span className="text-xs opacity-70">Individual expenses</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHandler('business')}
                  className={`p-4 rounded-xl border-2 transition-all text-center ${
                    handler === 'business'
                      ? 'bg-blue-500/10 border-blue-500 text-blue-400'
                      : 'bg-transparent border-[#252535] text-[#a0a0b8] hover:border-[#353550]'
                  }`}
                >
                  <span className="text-2xl block mb-1">💼</span>
                  <span className="font-medium block">Business</span>
                  <span className="text-xs opacity-70">Professional expenses</span>
                </button>
              </div>
            </div>
            
            {/* Actions */}
            <div className="flex gap-3 pt-4">
              <button type="button" onClick={onClose} className="btn-secondary flex-1 py-3">
                Cancel
              </button>
              <button type="submit" className="btn-primary flex-1 py-3">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 6L9 17l-5-5" />
                </svg>
                Save Transaction
                <span className="kbd hidden sm:inline-flex">⌘↵</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

// ==================== MAIN APP ====================
export default function App() {
  // State
  const [appState, setAppState] = useState<'welcome' | 'auth' | 'dashboard'>('welcome');
  const [user, setUser] = useState<User | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [handler, setHandler] = useState<Handler | 'all'>('all');
  const [period, setPeriod] = useState<TimePeriod>('monthly');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Initialize app
  useEffect(() => {
    // Initialize users if not exists
    const storedUsers = localStorage.getItem(STORAGE_KEYS.USERS);
    if (!storedUsers) {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(DEFAULT_USERS));
    }
    
    // Initialize with sample data if empty
    const storedTransactions = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    if (!storedTransactions) {
      const sampleTransactions = generateSampleTransactions();
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(sampleTransactions));
      setTransactions(sampleTransactions);
    } else {
      setTransactions(JSON.parse(storedTransactions));
    }
    
    // Load current user from storage
    const storedUser = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    if (storedUser) {
      setUser(JSON.parse(storedUser));
      setAppState('dashboard');
    }
    
    setIsLoading(false);
  }, []);
  
  // Save transactions to storage
  useEffect(() => {
    if (transactions.length > 0) {
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
    }
  }, [transactions]);
  
  // Toast helper
  const addToast = useCallback((message: string, type: Toast['type'] = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    setToasts(prev => [...prev, { id, message, type }]);
  }, []);
  
  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);
  
  // Login handler
  const handleLogin = useCallback((username: string, password: string): boolean => {
    const storedUsers = localStorage.getItem(STORAGE_KEYS.USERS);
    if (!storedUsers) return false;
    
    const users: User[] = JSON.parse(storedUsers);
    const foundUser = users.find(u => 
      u.username.toLowerCase() === username.toLowerCase() && u.password === password
    );
    
    if (foundUser) {
      setUser(foundUser);
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(foundUser));
      setAppState('dashboard');
      addToast(`Welcome back, ${foundUser.username}! 👋`, 'success');
      return true;
    }
    return false;
  }, [addToast]);
  
  // Logout handler
  const handleLogout = useCallback(() => {
    setUser(null);
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    setAppState('welcome');
  }, []);
  
  // Delete transaction
  const handleDelete = useCallback((id: string) => {
    if (!user) return;
    
    const transaction = transactions.find(t => t.id === id);
    if (!transaction) return;
    
    // Security check
    if (user.role !== 'owner' && transaction.user !== user.username) {
      addToast('Permission Denied: You cannot delete this transaction.', 'error');
      return;
    }
    
    setTransactions(prev => prev.filter(t => t.id !== id));
    addToast('Transaction deleted successfully! 🗑️', 'success');
  }, [user, transactions, addToast]);
  
  // Add transaction
  const handleAddTransaction = useCallback((transactionData: Omit<Transaction, 'id'>) => {
    const newTransaction: Transaction = {
      ...transactionData,
      id: generateId()
    };
    
    setTransactions(prev => [newTransaction, ...prev]);
    setShowAddModal(false);
    addToast(
      `${transactionData.type === 'income' ? 'Income' : 'Expense'} of ${formatCurrency(transactionData.amount)} added! 🎉`, 
      'success'
    );
  }, [addToast]);
  
  // Filter transactions
  const filteredTransactions = transactions.filter(t => {
    // Role gate
    if (user?.role !== 'owner' && t.user !== user?.username) {
      return false;
    }
    
    // Handler filter
    if (handler !== 'all' && t.handler !== handler) {
      return false;
    }
    
    // Period filter
    const { start, end } = getDateRange(period);
    const txDate = new Date(t.date);
    if (txDate < start || txDate > end) {
      return false;
    }
    
    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        t.title.toLowerCase().includes(query) ||
        t.user.toLowerCase().includes(query) ||
        t.handler.toLowerCase().includes(query) ||
        t.type.toLowerCase().includes(query) ||
        formatCurrency(t.amount).toLowerCase().includes(query)
      );
    }
    
    return true;
  });
  
  // Sort by date (newest first)
  const sortedTransactions = [...filteredTransactions].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
  
  // PDF Export
  const handleExportPDF = useCallback(() => {
    if (!user) return;
    
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    
    // Calculate stats
    const totalIncome = filteredTransactions
      .filter(t => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);
    
    const totalExpense = filteredTransactions
      .filter(t => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);
    
    const personalIncome = filteredTransactions
      .filter(t => t.handler === 'personal' && t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);
    
    const personalExpense = filteredTransactions
      .filter(t => t.handler === 'personal' && t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);
    
    const businessIncome = filteredTransactions
      .filter(t => t.handler === 'business' && t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);
    
    const businessExpense = filteredTransactions
      .filter(t => t.handler === 'business' && t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);
    
    // Brand Header
    doc.setFillColor(16, 16, 24);
    doc.rect(0, 0, pageWidth, 45, 'F');
    
    doc.setFillColor(0, 229, 160);
    doc.rect(0, 43, pageWidth, 2, 'F');
    
    doc.setTextColor(0, 229, 160);
    doc.setFontSize(26);
    doc.setFont('helvetica', 'bold');
    doc.text('TaskMaster', 20, 22);
    
    doc.setTextColor(160, 160, 184);
    doc.setFontSize(11);
    doc.text('Anish Creation — Expense Report', 20, 34);
    
    doc.setTextColor(100, 100, 120);
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}`, pageWidth - 70, 22);
    doc.text(`Account: ${user.username} (${user.role})`, pageWidth - 70, 34);
    
    // Summary Cards
    let y = 58;
    
    const summaryCards = [
      { label: 'Total Income', value: formatCurrencyShort(totalIncome), color: [0, 229, 160] },
      { label: 'Total Expense', value: formatCurrencyShort(totalExpense), color: [255, 71, 87] },
      { label: 'Net Balance', value: formatCurrencyShort(totalIncome - totalExpense), color: totalIncome - totalExpense >= 0 ? [0, 229, 160] : [255, 71, 87] }
    ];
    
    const cardWidth = (pageWidth - 50) / 3;
    summaryCards.forEach((card, i) => {
      const x = 20 + (i * (cardWidth + 5));
      
      doc.setFillColor(26, 26, 46);
      doc.roundedRect(x, y, cardWidth, 28, 3, 3, 'F');
      
      doc.setTextColor(160, 160, 184);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text(card.label, x + 10, y + 12);
      
      doc.setTextColor(card.color[0], card.color[1], card.color[2]);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(card.value, x + 10, y + 22);
    });
    
    y += 38;
    
    // Handler Breakdown
    doc.setFillColor(26, 26, 46);
    doc.roundedRect(20, y, pageWidth - 40, 30, 3, 3, 'F');
    
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(200, 200, 220);
    doc.text('BREAKDOWN BY CHANNEL', 30, y + 10);
    
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    
    // Personal
    doc.setTextColor(160, 160, 184);
    doc.text('👤 Personal:', 30, y + 22);
    doc.setTextColor(0, 229, 160);
    doc.text(`+${formatCurrencyShort(personalIncome)}`, 75, y + 22);
    doc.setTextColor(255, 71, 87);
    doc.text(`-${formatCurrencyShort(personalExpense)}`, 115, y + 22);
    doc.setTextColor(personalIncome - personalExpense >= 0 ? 0 : 255, personalIncome - personalExpense >= 0 ? 229 : 71, personalIncome - personalExpense >= 0 ? 160 : 87);
    doc.setFont('helvetica', 'bold');
    doc.text(`= ${formatCurrencyShort(personalIncome - personalExpense)}`, 155, y + 22);
    
    // Business
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(160, 160, 184);
    doc.text('💼 Business:', 30, y + 28);
    doc.setTextColor(0, 229, 160);
    doc.text(`+${formatCurrencyShort(businessIncome)}`, 75, y + 28);
    doc.setTextColor(255, 71, 87);
    doc.text(`-${formatCurrencyShort(businessExpense)}`, 115, y + 28);
    doc.setTextColor(businessIncome - businessExpense >= 0 ? 0 : 255, businessIncome - businessExpense >= 0 ? 229 : 71, businessIncome - businessExpense >= 0 ? 160 : 87);
    doc.setFont('helvetica', 'bold');
    doc.text(`= ${formatCurrencyShort(businessIncome - businessExpense)}`, 155, y + 28);
    
    y += 38;
    
    // Transaction Table
    const tableData = sortedTransactions.map(t => [
      formatDate(t.date),
      t.title.length > 30 ? t.title.substring(0, 27) + '...' : t.title,
      t.handler === 'personal' ? '👤 Personal' : '💼 Business',
      t.type === 'income' ? '↑ Income' : '↓ Expense',
      t.type === 'income' ? `+${formatCurrency(t.amount)}` : `-${formatCurrency(t.amount)}`,
      t.user
    ]);
    
    autoTable(doc, {
      startY: y,
      head: [['Date', 'Title', 'Channel', 'Type', 'Amount', 'By']],
      body: tableData,
      theme: 'grid',
      styles: {
        fillColor: [26, 26, 46],
        textColor: [200, 200, 220],
        lineColor: [37, 37, 53],
        lineWidth: 0.5,
        fontSize: 8,
        cellPadding: 4
      },
      headStyles: {
        fillColor: [0, 229, 160],
        textColor: [16, 16, 24],
        fontStyle: 'bold',
        fontSize: 9
      },
      alternateRowStyles: {
        fillColor: [36, 36, 64]
      },
      columnStyles: {
        4: {
          fontStyle: 'bold',
          cellWidth: 35
        }
      },
      didParseCell: function(data) {
        if (data.column.index === 4 && data.section === 'body') {
          const value = data.cell.raw as string;
          if (value.startsWith('+')) {
            data.cell.styles.textColor = [0, 229, 160];
          } else if (value.startsWith('-')) {
            data.cell.styles.textColor = [255, 71, 87];
          }
        }
      }
    });
    
    // Footer
    const finalY = (doc as any).lastAutoTable?.finalY || y + 40;
    const footerY = Math.min(finalY + 15, doc.internal.pageSize.height - 15);
    
    doc.setDrawColor(37, 37, 53);
    doc.line(20, footerY - 5, pageWidth - 20, footerY - 5);
    
    doc.setTextColor(107, 107, 128);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text('TaskMaster Premium Expense Manager © 2026 Anish Creation', pageWidth / 2, footerY, { align: 'center' });
    doc.text('Report generated automatically', pageWidth / 2, footerY + 5, { align: 'center' });
    
    doc.save(`TaskMaster_Report_${user.username}_${new Date().toISOString().split('T')[0]}.pdf`);
    addToast('PDF report exported successfully! 📄', 'success');
  }, [user, filteredTransactions, sortedTransactions, addToast]);
  
  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!user) return;
      
      // Ctrl/Cmd + P: Export PDF
      if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
        e.preventDefault();
        handleExportPDF();
      }
      
      // Ctrl/Cmd + Enter: Quick save (open modal if not open)
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !showAddModal) {
        e.preventDefault();
        setShowAddModal(true);
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleExportPDF, showAddModal, user]);
  
  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#101018' }}>
        <div className="text-center">
          <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl mb-4 animate-pulse" 
               style={{ background: 'linear-gradient(135deg, #00e5a0, #00c98d)' }}>
            <span className="text-2xl">💰</span>
          </div>
          <p className="text-[#6b6b80]">Loading TaskMaster...</p>
        </div>
      </div>
    );
  }
  
  // Welcome screen
  if (appState === 'welcome') {
    return (
      <>
        <WelcomeScreen onGetStarted={() => setAppState('auth')} />
        <ToastContainer toasts={toasts} removeToast={removeToast} />
      </>
    );
  }
  
  // Auth screen
  if (appState === 'auth') {
    return (
      <>
        <LoginScreen 
          onLogin={handleLogin} 
          onBack={() => setAppState('welcome')}
        />
        <ToastContainer toasts={toasts} removeToast={removeToast} />
      </>
    );
  }
  
  // Dashboard
  return (
    <AuthContext.Provider value={{ user, login: handleLogin, logout: handleLogout, addToast }}>
      <div className="min-h-screen" style={{ background: 'linear-gradient(180deg, #101018 0%, #1a1a2e 50%, #101018 100%)' }}>
        <Header onExportPDF={handleExportPDF} />
        
        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* Welcome Message */}
          <div className="glass rounded-xl p-4 animate-fade-in">
            <div className="flex items-center gap-3">
              <span className="text-2xl">👋</span>
              <div>
                <h2 className="text-lg font-heading font-semibold text-white">
                  Welcome, {user?.username}!
                </h2>
                <p className="text-sm text-[#6b6b80]">
                  {user?.role === 'owner' 
                    ? "You have full access to view and manage all transactions." 
                    : "Your personal finance dashboard. Add your first transaction to get started!"}
                </p>
              </div>
            </div>
          </div>
          
          <StatsCards transactions={filteredTransactions} />
          
          <ControlBar
            handler={handler}
            setHandler={setHandler}
            period={period}
            setPeriod={setPeriod}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            showAddModal={() => setShowAddModal(true)}
            transactionCount={sortedTransactions.length}
          />
          
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-heading font-semibold text-white text-lg flex items-center gap-2">
                <span>📋</span>
                Transactions
                <span className="text-sm font-normal text-[#6b6b80]">
                  ({sortedTransactions.length} {sortedTransactions.length === 1 ? 'entry' : 'entries'})
                </span>
              </h2>
            </div>
            
            <TransactionList
              transactions={sortedTransactions}
              currentUser={user!}
              onDelete={handleDelete}
              searchQuery={searchQuery}
            />
          </div>
        </main>
        
        {/* Footer */}
        <footer className="border-t border-[#252535] mt-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="text-[#00e5a0]">💰</span>
                <span className="text-sm text-[#6b6b80]">
                  TaskMaster by <span className="text-[#00e5a0]">Anish Creation</span>
                </span>
              </div>
              <div className="flex items-center gap-4 text-xs text-[#6b6b80]">
                <span>Data stored locally in your browser</span>
                <span>•</span>
                <span>v1.0.0</span>
              </div>
            </div>
          </div>
        </footer>
      </div>
      
      <AddTransactionModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSave={handleAddTransaction}
      />
      
      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </AuthContext.Provider>
  );
}
