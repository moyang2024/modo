import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Mail, Lock, User as UserIcon, Loader2, Sparkles, Send, ArrowLeft } from "lucide-react";
import { useNavigate, useLocation } from "react-router";
import { useAuth } from "./AuthContext";
import { api } from "../api";

type Mode = "login" | "register" | "reset";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const TAB_LABELS: Record<Mode, string> = { login: "登录", register: "注册", reset: "找回密码" };
const TABS: Mode[] = ["login", "register", "reset"];

const HEADER_TITLE: Record<Mode, string> = {
  login: "欢迎回来",
  register: "开启你的清单",
  reset: "找回密码",
};

const HEADER_SUB: Record<Mode, string> = {
  login: "继续记录每一份发光的努力",
  register: "注册后专属云端待办与你同行",
  reset: "输入注册邮箱，重置密码",
};

export function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);

  const clearError = () => { setError(null); setSuccess(null); };

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(null);
    setSuccess(null);
  };

  const handleSendCode = async () => {
    clearError();
    if (!email) {
      setError("请先输入邮箱");
      return;
    }
    if (!EMAIL_RE.test(email)) {
      setError("请输入正确的邮箱格式");
      return;
    }
    setSendingCode(true);
    try {
      await api.sendCode(email, mode === "reset" ? "reset" : "register");
      setCountdown(60);
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (e: any) {
      setError(e?.message ?? "发送失败");
    } finally {
      setSendingCode(false);
    }
  };

  const submit = async () => {
    clearError();

    if (!email || !password || (mode === "register" && !name)) {
      setError("请把信息填写完整哦");
      return;
    }

    if (mode === "reset") {
      if (!code) {
        setError("请输入验证码");
        return;
      }
      if (password !== confirmPassword) {
        setError("两次密码输入不一致");
        return;
      }
      if (!EMAIL_RE.test(email)) {
        setError("请输入正确的邮箱格式");
        return;
      }
      if (password.length < 6) {
        setError("密码至少需要 6 位");
        return;
      }
      setLoading(true);
      try {
        await api.resetPassword(email, code, password);
        setSuccess("密码已重置，请登录");
        setMode("login");
        setPassword("");
        setConfirmPassword("");
        setCode("");
      } catch (e: any) {
        setError(e?.message ?? "出错了，请稍后再试");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === "register" && !code) {
      setError("请输入验证码");
      return;
    }

    if (!EMAIL_RE.test(email)) {
      setError("请输入正确的邮箱格式");
      return;
    }

    if (password.length < 6) {
      setError("密码至少需要 6 位");
      return;
    }

    setLoading(true);
    try {
      if (mode === "login") await login(email, password);
      else await register(name, email, password, code);
      const from = new URLSearchParams(location.search).get("from") || "/today";
      navigate(from, { replace: true });
    } catch (e: any) {
      setError(e?.message ?? "出错了，请稍后再试");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-orange-50 via-amber-50/60 to-rose-50/50 px-6">
      <div className="pointer-events-none absolute -left-32 -top-20 h-96 w-96 rounded-full bg-orange-200/40 blur-[120px]" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-rose-200/40 blur-[120px]" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-100/40 blur-[100px]" />

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-orange-100/70 bg-white/80 p-8 shadow-[0_20px_60px_-20px_rgba(251,146,60,0.35)] backdrop-blur-xl"
      >
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-orange-300/20 blur-3xl" />

        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="relative mb-6 text-center"
        >
          <div className="mb-2 flex items-center justify-center gap-2 text-xs tracking-[0.4em] text-orange-400">
            <Sparkles className="h-3 w-3" />
            DAILY · WORKSPACE
          </div>
          <h1 className="bg-gradient-to-r from-orange-600 via-amber-500 to-rose-400 bg-clip-text text-transparent">
            {HEADER_TITLE[mode]}
          </h1>
          <p className="mt-1 text-sm text-stone-500">{HEADER_SUB[mode]}</p>
        </motion.div>

        <div className="relative mb-6 flex rounded-2xl bg-orange-50/70 p-1">
          {TABS.map((m) => (
            <button
              key={m}
              onClick={() => switchMode(m)}
              className="relative flex-1 rounded-xl px-2 py-2 text-xs transition"
            >
              {mode === m && (
                <motion.div
                  layoutId="auth-tab"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 shadow-md shadow-orange-300/40"
                />
              )}
              <span
                className={`relative whitespace-nowrap ${
                  mode === m ? "text-white" : "text-stone-500"
                }`}
              >
                {TAB_LABELS[m]}
              </span>
            </button>
          ))}
        </div>

        <div className="relative space-y-3">
          <AnimatePresence mode="popLayout">
            {mode === "register" && (
              <motion.div
                key="name"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25 }}
              >
                <InputField
                  icon={<UserIcon className="h-4 w-4" />}
                  placeholder="昵称"
                  value={name}
                  onChange={(v) => { setName(v); clearError(); }}
                />
              </motion.div>
            )}
          </AnimatePresence>

          <InputField
            icon={<Mail className="h-4 w-4" />}
            placeholder="邮箱"
            type="email"
            value={email}
            onChange={(v) => { setEmail(v); clearError(); }}
          />

          <AnimatePresence>
            {(mode === "register" || mode === "reset") && (
              <motion.div
                key="code"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25 }}
              >
                <div className="flex items-center gap-2">
                  <div className="group flex flex-1 items-center gap-2 rounded-2xl border border-orange-100 bg-white/70 px-4 py-3 transition focus-within:border-orange-300 focus-within:bg-white focus-within:shadow-md focus-within:shadow-orange-200/40">
                    <Send className="h-4 w-4 text-orange-400" />
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, 6)); clearError(); }}
                      placeholder="验证码"
                      maxLength={6}
                      className="flex-1 bg-transparent text-sm text-stone-700 outline-none placeholder:text-stone-400"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={countdown > 0 || sendingCode}
                    onClick={handleSendCode}
                    className="shrink-0 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-3 text-xs text-white shadow-md shadow-orange-200/50 transition disabled:opacity-50 disabled:shadow-none"
                  >
                    {sendingCode ? "发送中..." : countdown > 0 ? `${countdown}s` : "发送验证码"}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <InputField
            icon={<Lock className="h-4 w-4" />}
            placeholder={mode === "reset" ? "新密码" : "密码"}
            type="password"
            value={password}
            onChange={(v) => { setPassword(v); clearError(); }}
            onEnter={submit}
          />

          <AnimatePresence>
            {mode === "reset" && (
              <motion.div
                key="confirm"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25 }}
              >
                <InputField
                  icon={<Lock className="h-4 w-4" />}
                  placeholder="确认密码"
                  type="password"
                  value={confirmPassword}
                  onChange={(v) => { setConfirmPassword(v); clearError(); }}
                  onEnter={submit}
                />
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{
                  height: { duration: 0.3, ease: [0.4, 0, 0.2, 1] },
                  opacity: { duration: 0.25 },
                }}
                className="overflow-hidden"
              >
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-500">{error}</div>
              </motion.div>
            )}
            {success && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{
                  height: { duration: 0.3, ease: [0.4, 0, 0.2, 1] },
                  opacity: { duration: 0.25 },
                }}
                className="overflow-hidden"
              >
                <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-600">{success}</div>
              </motion.div>
            )}
          </AnimatePresence>

          {mode === "login" && (
            <p className="text-right">
              <button
                onClick={() => switchMode("reset")}
                className="text-xs text-orange-400 transition hover:text-orange-500"
              >
                忘记密码？
              </button>
            </p>
          )}

          {mode === "reset" && (
            <p className="text-center">
              <button
                onClick={() => { switchMode("login"); setConfirmPassword(""); }}
                className="inline-flex items-center gap-1 text-xs text-stone-400 transition hover:text-stone-600"
              >
                <ArrowLeft className="h-3 w-3" />
                返回登录
              </button>
            </p>
          )}

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            disabled={loading}
            onClick={submit}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 via-orange-500 to-amber-500 px-4 py-3 text-sm text-white shadow-lg shadow-orange-300/50 transition disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === "login" ? "登 录" : mode === "register" ? "创建账户" : "重置密码"}
          </motion.button>

          {mode !== "reset" && (
            <p className="pt-2 text-center text-xs text-stone-400">
              登录即代表你愿意每天都对自己温柔一点 🍊
            </p>
          )}
        </div>
      </motion.div>
    </div>
  );
}

function InputField({
  icon,
  placeholder,
  value,
  onChange,
  type = "text",
  onEnter,
}: {
  icon: React.ReactNode;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  onEnter?: () => void;
}) {
  return (
    <div className="group flex items-center gap-2 rounded-2xl border border-orange-100 bg-white/70 px-4 py-3 transition focus-within:border-orange-300 focus-within:bg-white focus-within:shadow-md focus-within:shadow-orange-200/40">
      <span className="text-orange-400">{icon}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
        placeholder={placeholder}
        className="flex-1 bg-transparent text-sm text-stone-700 outline-none placeholder:text-stone-400"
      />
    </div>
  );
}
