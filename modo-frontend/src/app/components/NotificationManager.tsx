import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { api } from "../api";

function toKey(d: Date) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function NotificationManager() {
  const [permission, setPermission] = useState<NotificationPermission>(
    "Notification" in window ? Notification.permission : "denied"
  );
  const firedRef = useRef<Set<string>>(new Set());
  const todayKeyRef = useRef(toKey(new Date()));
  const navigate = useNavigate();

  useEffect(() => {
    if (permission !== "granted") {
      Notification.requestPermission().then((result) => {
        setPermission(result);
      });
    }
  }, [permission]);

  useEffect(() => {
    if (permission !== "granted") return;

    const check = async () => {
      try {
        const today = toKey(new Date());
        if (today !== todayKeyRef.current) {
          firedRef.current.clear();
          todayKeyRef.current = today;
        }

        const data = await api.checkNotifications();

        data.todos.forEach((t) => {
          const key = `todo-${t.id}-${today}`;
          if (firedRef.current.has(key)) return;
          firedRef.current.add(key);

          const n = new Notification("橘子の待办", {
            body: `⏰ ${t.text}`,
            tag: key,
          });
          n.onclick = () => {
            window.focus();
            navigate("/today");
          };
        });

        if (data.daily.shouldNotify) {
          const key = `daily-${today}`;
          if (firedRef.current.has(key)) return;
          firedRef.current.add(key);

          const n = new Notification(
            `橘子の待办 — 今日 ${data.daily.total} 项 / ${data.daily.urgent} 项紧急`,
            {
              body: "早上好，来看看今天的计划吧",
              tag: key,
            }
          );
          n.onclick = () => {
            window.focus();
            navigate("/today");
          };
        }
      } catch (err) {
        console.error("Notification check failed:", err);
      }
    };

    check();
    const interval = setInterval(check, 30000);
    return () => clearInterval(interval);
  }, [permission, navigate]);

  return null;
}
