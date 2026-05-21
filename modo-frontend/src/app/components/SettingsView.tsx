import { useState, useEffect, useRef, useCallback } from "react";
import { motion } from "motion/react";
import { Bell, BellOff, Clock } from "lucide-react";
import { api } from "../api";
import { TimePicker } from "./TimePicker";

export function SettingsView() {
  const [enabled, setEnabled] = useState(true);
  const [time, setTime] = useState("09:00");
  const [saved, setSaved] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout>>(null);

  const doSave = useCallback(async (newEnabled: boolean, newTime: string) => {
    try {
      const result = await api.updateSettings({
        dailyReminderEnabled: newEnabled,
        dailyReminderTime: newTime,
      });
      setEnabled(result.dailyReminderEnabled);
      setTime(result.dailyReminderTime);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (err) {
      console.error("Failed to save settings:", err);
    }
  }, []);

  const handleToggle = () => {
    const next = !enabled;
    setEnabled(next);
    doSave(next, time);
  };

  const handleTimeChange = (newTime: string | null) => {
    if (newTime) {
      setTime(newTime);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => doSave(enabled, newTime), 800);
    }
  };

  useEffect(() => {
    api.getSettings().then((s) => {
      setEnabled(s.dailyReminderEnabled);
      setTime(s.dailyReminderTime);
    }).catch(console.error);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="space-y-6"
    >
      <div className="overflow-hidden rounded-3xl border border-orange-100/70 bg-white/80 p-6 shadow-[0_10px_40px_-15px_rgba(251,146,60,0.2)] backdrop-blur">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-400 to-amber-400 text-white shadow-md shadow-orange-300/40">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-stone-800">每日提醒</h3>
            <p className="text-sm text-stone-500">每天定时推送今日待办汇总</p>
          </div>
          {saved && (
            <motion.span
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="ml-auto rounded-lg bg-emerald-50 px-2 py-0.5 text-xs text-emerald-500"
            >
              已保存
            </motion.span>
          )}
        </div>

        <div className="space-y-4">
          <label className="flex items-center justify-between rounded-2xl border border-orange-100 bg-orange-50/40 px-4 py-3">
            <div className="flex items-center gap-3">
              {enabled ? (
                <Bell className="h-4 w-4 text-orange-500" />
              ) : (
                <BellOff className="h-4 w-4 text-stone-400" />
              )}
              <span className="text-sm text-stone-700">
                {enabled ? "已开启" : "已关闭"}
              </span>
            </div>
            <button
              onClick={handleToggle}
              className={`relative h-6 w-11 rounded-full transition-colors ${
                enabled ? "bg-orange-400" : "bg-stone-300"
              }`}
            >
              <motion.div
                animate={{ x: enabled ? 20 : 2 }}
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
                className="absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm"
              />
            </button>
          </label>

          {enabled && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-3"
            >
              <div className="flex items-center gap-3 rounded-2xl border border-orange-100 bg-orange-50/40 px-4 py-3">
                <Clock className="h-4 w-4 text-orange-500" />
                <span className="text-sm text-stone-600">提醒时间</span>
                <button
                  onClick={() => setPickerOpen(!pickerOpen)}
                  className="ml-auto rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-1.5 text-sm font-medium text-white shadow-sm shadow-orange-300/40 transition hover:shadow-md"
                >
                  {time}
                </button>
              </div>
              {pickerOpen && (
                <TimePicker value={time} onChange={handleTimeChange} />
              )}
            </motion.div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-orange-100/70 bg-white/60 px-5 py-4 text-sm text-stone-500 backdrop-blur">
        <p>通知需要浏览器授权。如果未收到通知，请在浏览器设置中允许本站点的通知权限。</p>
      </div>
    </motion.div>
  );
}
