import { useEffect, useState } from "react";
import { Sparkles, Mail } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { api, type ChangelogEntry } from "../api";

interface AboutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AboutDialog({ open, onOpenChange }: AboutDialogProps) {
  const [entries, setEntries] = useState<ChangelogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(false);
    api
      .getChangelogs()
      .then(setEntries)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm" hideClose>
        <DialogHeader>
          <DialogTitle className="flex items-center justify-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-orange-400 to-amber-400 text-white shadow-md shadow-orange-300/40">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="bg-gradient-to-r from-orange-600 to-amber-500 bg-clip-text text-transparent">
              橘子の待办
            </span>
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-sm text-stone-500">
          <p className="text-center">一个温馨的待办事项应用，帮你轻松管理每一天。</p>

          <div>
            <h4 className="mb-2 text-xs font-medium text-stone-400">更新日志</h4>
            {loading ? (
              <p className="text-center text-xs text-stone-300">加载中...</p>
            ) : error ? (
              <p className="text-center text-xs text-stone-300">加载失败</p>
            ) : (
              <div className="space-y-1.5">
                {entries.map((e) => (
                  <div key={e.version + e.text} className="flex gap-2 text-xs">
                    <span className="shrink-0 text-stone-300">{e.date}</span>
                    <span className="text-stone-500">{e.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-center gap-1.5 text-xs text-stone-400">
            <Mail className="h-3 w-3" />
            <span>反馈与意见：</span>
            <a
              href="mailto:moyanghualing@163.com"
              className="text-orange-500 hover:text-orange-600"
            >
              moyanghualing@163.com
            </a>
          </div>

          <DialogClose asChild>
            <button className="w-full rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 py-2 text-sm text-white shadow-md shadow-orange-300/40 transition hover:from-orange-600 hover:to-amber-600">
              关闭
            </button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
