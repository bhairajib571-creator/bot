import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { 
  Bot, 
  Terminal, 
  Activity,
  RefreshCw,
  Power,
  User,
  LogOut,
  Mail,
  Lock,
  Phone,
  Tag,
  CheckCircle2,
  AlertTriangle
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface UserProfile {
  name: string;
  email: string;
  phone?: string;
  telegramId?: string;
  username?: string;
}

export default function App() {
  // Authentication State
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem("user");
    return saved ? JSON.parse(saved) : null;
  });
  const [authView, setAuthView] = useState<"login" | "register">("login");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Form Fields
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    password: "",
    confirm_password: ""
  });

  // Bot Dashboard State
  const [logs, setLogs] = useState<string[]>([]);
  const [logsLoading, setLogsLoading] = useState(true);
  const [botEnabled, setBotEnabled] = useState<boolean>(true);
  const [toggling, setToggling] = useState<boolean>(false);
  const logsEndRef = useRef<HTMLDivElement>(null);

  // Load active bot log and status if logged in
  const fetchLogs = async () => {
    if (!currentUser) return;
    try {
      const res = await axios.get("/api/bot/logs");
      setLogs(res.data.logs);
    } catch (error) {
      console.error("Error fetching logs:", error);
    } finally {
      setLogsLoading(false);
    }
  };

  const fetchStatus = async () => {
    if (!currentUser) return;
    try {
      const res = await axios.get("/api/bot/status");
      setBotEnabled(res.data.enabled);
    } catch (error) {
      console.error("Error fetching bot status:", error);
    }
  };

  useEffect(() => {
    if (currentUser) {
      fetchLogs();
      fetchStatus();
      const interval = setInterval(() => {
        fetchLogs();
        fetchStatus();
      }, 2000);
      return () => clearInterval(interval);
    }
  }, [currentUser]);

  // Dynamically inject Telegram Login Widget when auth view or user changes
  useEffect(() => {
    if (!currentUser) {
      // Register global callback
      (window as any).onTelegramAuth = (user: any) => {
        setAuthLoading(true);
        axios.post("/api/telegram-auth", { user })
          .then(res => {
            if (res.data.success) {
              setCurrentUser(res.data.user);
              localStorage.setItem("user", JSON.stringify(res.data.user));
              setAuthSuccess("টেলিগ্রামের মাধ্যমে সফলভাবে লগইন করা হয়েছে!");
            } else {
              setAuthError(res.data.error || "টেলিগ্রাম লগইন ব্যর্থ হয়েছে।");
            }
          })
          .catch(err => {
            setAuthError(err.response?.data?.error || "সার্ভার কানেকশন সমস্যা।");
          })
          .finally(() => {
            setAuthLoading(false);
          });
      };

      // Find the widget container and render widget
      const timer = setTimeout(() => {
        const container = document.getElementById("telegram-widget-container");
        if (container) {
          container.innerHTML = "";
          const script = document.createElement("script");
          script.src = "https://telegram.org/js/telegram-widget.js?22";
          script.setAttribute("data-telegram-login", "super_link_login_official_bot");
          script.setAttribute("data-size", "large");
          script.setAttribute("data-radius", "6");
          script.setAttribute("data-onauth", "onTelegramAuth(user)");
          script.setAttribute("data-request-access", "write");
          script.async = true;
          container.appendChild(script);
        }
      }, 100);

      return () => clearTimeout(timer);
    }
  }, [currentUser, authView]);

  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleLocalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);
    setAuthLoading(true);

    try {
      if (authView === "login") {
        const res = await axios.post("/api/login", {
          email: formData.email,
          password: formData.password
        });
        if (res.data.success) {
          setCurrentUser(res.data.user);
          localStorage.setItem("user", JSON.stringify(res.data.user));
          setAuthSuccess("সফলভাবে লগইন করা হয়েছে!");
        }
      } else {
        if (formData.password !== formData.confirm_password) {
          setAuthError("পাসওয়ার্ড দুটি মিলছে না!");
          setAuthLoading(false);
          return;
        }
        const res = await axios.post("/api/register", formData);
        if (res.data.success) {
          setAuthSuccess("রজিস্ট্রেশন সফল হয়েছে! এখন লগইন করুন।");
          setAuthView("login");
          // Clear inputs but keep email
          setFormData(prev => ({
            ...prev,
            password: "",
            confirm_password: ""
          }));
        }
      }
    } catch (err: any) {
      setAuthError(err.response?.data?.error || "প্রক্রিয়াটি ব্যর্থ হয়েছে। পুনরায় চেষ্টা করুন।");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("user");
    setCurrentUser(null);
    setFormData({
      name: "",
      phone: "",
      email: "",
      password: "",
      confirm_password: ""
    });
  };

  const handleToggle = async () => {
    if (toggling) return;
    setToggling(true);
    const targetState = !botEnabled;
    try {
      const res = await axios.post("/api/bot/toggle", { enabled: targetState });
      setBotEnabled(res.data.enabled);
      fetchLogs();
    } catch (error) {
      console.error("Error toggling bot status:", error);
    } finally {
      setToggling(false);
    }
  };

  const handleRestart = async () => {
    try {
      await axios.post("/api/bot/restart");
      fetchLogs();
    } catch (error) {
      console.error("Error restarting bot:", error);
    }
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#f0f4f9] flex flex-col justify-center items-center p-4 sm:p-6 transition-colors duration-300">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white p-8 sm:p-10 rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-slate-100 w-full max-w-md"
        >
          {/* Header */}
          <div className="text-center mb-6">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900">
              {authView === "login" ? "Login - fftopbd" : "Register - fftopbd"}
            </h2>
            <p className="text-slate-500 text-sm mt-1">
              {authView === "login" ? "অফিসিয়াল টেলিগ্রাম বটের মাধ্যমে প্রবেশ করুন" : "নতুন অ্যাকাউন্ট তৈরি করুন"}
            </p>
          </div>

          {/* User Messages */}
          <AnimatePresence mode="popLayout">
            {authError && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex items-center space-x-2 bg-red-50 text-red-700 p-3 rounded-lg text-sm mb-4 border border-red-100"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="font-medium">{authError}</span>
              </motion.div>
            )}
            {authSuccess && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex items-center space-x-2 bg-emerald-50 text-emerald-700 p-3 rounded-lg text-sm mb-4 border border-emerald-100"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="font-medium">{authSuccess}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Telegram Login/Registration Button Wrapper */}
          <div className="telegram-widget-wrapper bg-slate-50/50 p-4 rounded-xl border border-dashed border-slate-200 flex flex-col items-center justify-center min-h-[58px] mb-6">
            <div id="telegram-widget-container" className="flex justify-center w-full min-h-[40px] items-center" />
          </div>

          <div className="separator flex items-center text-center text-slate-400 text-xs font-semibold tracking-wider uppercase my-5">
            <span className="flex-1 border-b border-slate-200"></span>
            <span className="px-3">Or continue with credentials</span>
            <span className="flex-1 border-b border-slate-200"></span>
          </div>

          {/* Form */}
          <form onSubmit={handleLocalSubmit} className="space-y-4">
            {authView === "register" && (
              <>
                <div className="input-group">
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Name</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                      <User className="w-4 h-4" />
                    </span>
                    <input 
                      type="text" 
                      name="name" 
                      value={formData.name} 
                      onChange={handleInputChange}
                      placeholder="Enter full name" 
                      required 
                      className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-lg text-sm bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:border-black transition-colors"
                    />
                  </div>
                </div>

                <div className="input-group">
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Phone</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                      <Phone className="w-4 h-4" />
                    </span>
                    <input 
                      type="text" 
                      name="phone" 
                      value={formData.phone} 
                      onChange={handleInputChange}
                      placeholder="Enter phone number" 
                      required 
                      className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-lg text-sm bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:border-black transition-colors"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="input-group">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Email</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                  <Mail className="w-4 h-4" />
                </span>
                <input 
                  type="email" 
                  name="email" 
                  value={formData.email} 
                  onChange={handleInputChange}
                  placeholder="Enter email address" 
                  required 
                  className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-lg text-sm bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:border-black transition-colors"
                />
              </div>
            </div>

            <div className="input-group">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Password</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                  <Lock className="w-4 h-4" />
                </span>
                <input 
                  type="password" 
                  name="password" 
                  value={formData.password} 
                  onChange={handleInputChange}
                  placeholder="Password" 
                  required 
                  className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-lg text-sm bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:border-black transition-colors"
                />
              </div>
            </div>

            {authView === "register" && (
              <div className="input-group">
                <label className="block text-sm font-semibold text-slate-700 mb-1">Confirm Password</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input 
                    type="password" 
                    name="confirm_password" 
                    value={formData.confirm_password} 
                    onChange={handleInputChange}
                    placeholder="Confirm Password" 
                    required 
                    className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-lg text-sm bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:border-black transition-colors"
                  />
                </div>
              </div>
            )}

            <button 
              type="submit" 
              disabled={authLoading}
              className="w-full py-3 bg-black hover:bg-zinc-900 disabled:bg-zinc-400 text-white font-bold rounded-lg text-sm cursor-pointer transition-transform hover:scale-[1.01] active:scale-95 shadow-md flex items-center justify-center space-x-2"
            >
              {authLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin text-white" />
              ) : (
                <span>{authView === "login" ? "Login" : "Register"}</span>
              )}
            </button>
          </form>

          {/* Footer view switcher */}
          <div className="footer-text text-center mt-6 text-sm text-slate-600 font-medium">
            {authView === "login" ? (
              <>
                New user to fftopbd?{" "}
                <button 
                  onClick={() => {
                    setAuthView("register");
                    setAuthError(null);
                    setAuthSuccess(null);
                  }}
                  className="text-black font-bold underline hover:text-slate-800 ml-1 cursor-pointer"
                >
                  Register Now
                </button>
              </>
            ) : (
              <>
                Already member?{" "}
                <button 
                  onClick={() => {
                    setAuthView("login");
                    setAuthError(null);
                    setAuthSuccess(null);
                  }}
                  className="text-black font-bold underline hover:text-slate-800 ml-1 cursor-pointer"
                >
                  Login Now
                </button>
              </>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  // Dashboard View (Logged In)
  return (
    <div className="min-h-screen bg-[#0a0a0a] text-zinc-300 font-sans selection:bg-emerald-500/30">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8 pb-6 border-b border-zinc-800/60">
          <div className="flex items-center space-x-3">
            <div className="bg-emerald-500/10 p-2.5 rounded-xl ring-1 ring-inset ring-emerald-500/20">
              <Bot className="w-7 h-7 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
                Telegram Bot Host
              </h1>
              <p className="text-sm text-zinc-500 mt-0.5">
                Running Python File Host Bot
              </p>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            {/* User Badge */}
            <div className="flex items-center space-x-2 bg-zinc-900 border border-zinc-800 px-3.5 py-1.5 rounded-xl">
              <div className="w-6 h-6 rounded-full bg-emerald-500/15 flex items-center justify-center border border-emerald-500/30">
                <User className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="max-w-[140px] truncate">
                <p className="text-xs font-bold text-zinc-200 leading-none">{currentUser.name}</p>
                {currentUser.username && (
                  <p className="text-[10px] text-zinc-500 truncate mt-0.5 font-mono">@{currentUser.username}</p>
                )}
              </div>
              <button 
                onClick={handleLogout}
                className="ml-2 p-1 hover:bg-zinc-800 text-zinc-400 hover:text-red-400 rounded-lg transition-colors cursor-pointer"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

            <div className={cn(
              "flex items-center space-x-2 px-3 py-1.5 rounded-full border transition-colors duration-300",
              botEnabled 
                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" 
                : "bg-red-500/10 border-red-500/20 text-red-400"
            )}>
              <Activity className={cn("w-4 h-4", botEnabled && "animate-pulse")} />
              <span className="text-xs font-semibold">{botEnabled ? "Online" : "Offline"}</span>
            </div>
          </div>
        </header>

        <main className="space-y-6">
          {/* Controls Panel */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className={cn(
              "rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition-all duration-300",
              botEnabled 
                ? "border-emerald-500/30 bg-emerald-950/5 shadow-[0_0_30px_rgba(16,185,129,0.03)]" 
                : "border-red-500/20 bg-red-950/5 shadow-[0_0_30px_rgba(239,68,68,0.02)]"
            )}
          >
            <div className="flex items-start space-x-4">
              <div className={cn(
                "p-3 rounded-xl ring-1 ring-inset transition-colors duration-300",
                botEnabled 
                  ? "bg-emerald-500/10 ring-emerald-500/25 text-emerald-400" 
                  : "bg-red-500/10 ring-red-500/20 text-red-400"
              )}>
                <Power className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h2 className="text-lg font-semibold text-zinc-100">
                    {botEnabled ? "বট সচল আছে (ON)" : "বট বন্ধ আছে (OFF)"}
                  </h2>
                  <span className={cn(
                    "inline-block w-2.5 h-2.5 rounded-full",
                    botEnabled ? "bg-emerald-500 shadow-[0_0_8px_#10b981]" : "bg-red-500"
                  )} />
                </div>
                <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed max-w-2xl">
                  {botEnabled 
                    ? "বট ২৪/৭ (সারা জীবন) সম্পূর্ণ সচল থাকবে। সার্ভার ক্র্যাশ বা সিস্টেম অফলাইন হলেও মাত্র ৫ সেকেন্ডে অটোমেটিক রি-স্টার্ট হবে।" 
                    : "বট বর্তমানে নিষ্ক্রিয় রাখা হয়েছে। টেলিগ্রামে বটটি চালু করতে চাইলে পাশের সুইচটি অন করুন।"}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-3 self-start sm:self-center bg-zinc-900/50 p-2.5 rounded-xl border border-zinc-800/60 min-w-[140px] justify-between">
              <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider select-none pl-1">
                {botEnabled ? "সচল (ON)" : "বন্ধ (OFF)"}
              </span>
              <button
                onClick={handleToggle}
                disabled={toggling}
                className={cn(
                  "relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-1 focus:ring-emerald-500",
                  botEnabled ? "bg-emerald-500" : "bg-zinc-800"
                )}
              >
                <span className="sr-only">Toggle Telegram Bot Status</span>
                <span
                  className={cn(
                    "pointer-events-none relative inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out flex items-center justify-center text-zinc-800 font-bold",
                    botEnabled ? "translate-x-5" : "translate-x-0"
                  )}
                >
                  {toggling ? (
                    <RefreshCw className="w-3 h-3 text-zinc-800 animate-spin" />
                  ) : (
                    <span className={cn(
                      "w-1 h-1 rounded-full",
                      botEnabled ? "bg-emerald-500" : "bg-zinc-400"
                    )} />
                  )}
                </span>
              </button>
            </div>
          </motion.div>

          {/* Main Terminal Window */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-zinc-800 bg-[#111] overflow-hidden shadow-2xl flex flex-col h-[60vh]"
          >
            {/* Window Header */}
            <div className="px-4 py-3 border-b border-zinc-800 bg-[#18181b] flex items-center justify-between flex-shrink-0">
              <div className="flex items-center space-x-2">
                <Terminal className="w-4 h-4 text-zinc-500" />
                <span className="text-xs font-medium text-zinc-400 font-mono">bot_process.log</span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handleRestart}
                  disabled={!botEnabled}
                  className={cn(
                    "flex items-center space-x-1.5 px-2.5 py-1 text-xs font-semibold rounded transition-colors",
                    botEnabled 
                      ? "text-zinc-300 hover:text-zinc-100 bg-zinc-800/80 hover:bg-zinc-700/80 cursor-pointer" 
                      : "text-zinc-600 bg-zinc-900/30 cursor-not-allowed"
                  )}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>রিস্টার্ট প্রসেস</span>
                </button>
              </div>
            </div>
            
            {/* Logs Area */}
            <div className="flex-1 p-4 overflow-y-auto font-mono text-sm leading-relaxed custom-scrollbar bg-black text-zinc-300">
              {logsLoading && logs.length === 0 ? (
                <div className="flex items-center space-x-3 text-zinc-500 p-2">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Connecting to bot process stream...</span>
                </div>
              ) : (
                <div className="space-y-1 bg-black">
                  {logs.map((log, index) => {
                    const isError = log.toLowerCase().includes("error") || log.toLowerCase().includes("fail") || log.toLowerCase().includes("exception") || log.includes("🚨");
                    const isWarning = log.toLowerCase().includes("warn") || log.includes("❌") || log.includes("🔴");
                    const isSystem = log.includes("[bootstrap") || log.includes("Initializing") || log.includes("Dependency") || log.includes("🟢") || log.includes("Bootstrapping");
                    
                    return (
                      <div 
                        key={index} 
                        className={cn(
                          "py-0.5 break-words font-medium",
                          isError ? "text-red-400 font-semibold" :
                          isWarning ? "text-yellow-400" :
                          isSystem ? "text-zinc-500" : "text-emerald-300/85"
                        )}
                      >
                        {log}
                      </div>
                    );
                  })}
                  <div ref={logsEndRef} />
                </div>
              )}
            </div>
          </motion.div>
        </main>
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 14px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #000;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background-color: #27272a;
          border-radius: 10px;
          border: 3px solid #000;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background-color: #3f3f46;
        }
      `}} />
    </div>
  );
}
