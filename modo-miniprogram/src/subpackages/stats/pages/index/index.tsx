import { View, Text } from "@tarojs/components";
import { FC, useState, useCallback, useMemo } from "react";
import { useDidShow } from "@tarojs/taro";
import Taro from "@tarojs/taro";
import { api, TodoResponse } from "../../../../services/api";
import StatCard from "../../../../components/StatCard";
import GlassCard from "../../../../components/GlassCard";
import EChart from "../../components/EChart";
import "./index.scss";

const StatsView: FC = () => {
  const [todosByDate, setTodosByDate] = useState<Record<string, TodoResponse[]>>({});

  const fetchTodos = useCallback(async () => {
    try {
      const data = await api.getTodos();
      setTodosByDate(data);
    } catch {
      Taro.showToast({ title: "加载失败", icon: "none" });
    }
  }, []);

  useDidShow(() => {
    fetchTodos();
  });

  // weekData: last 7 days, stacked bar chart
  const weekData = useMemo(() => {
    const days = ["日", "一", "二", "三", "四", "五", "六"];
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const list = todosByDate[key] || [];
      const doneCount = list.filter(t => t.done).length;
      return { day: days[d.getDay()], 完成: doneCount, 待办: list.length - doneCount };
    });
  }, [todosByDate]);

  // monthTrend: last 14 days, line/area chart
  const monthTrend = useMemo(() => {
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (13 - i));
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const list = todosByDate[key] || [];
      const doneCount = list.filter(t => t.done).length;
      const rate = list.length > 0 ? Math.round(doneCount / list.length * 100) : 0;
      return { date: `${d.getMonth() + 1}/${d.getDate()}`, 完成率: rate };
    });
  }, [todosByDate]);

  // priorityData: all-time, pie chart
  const priorityData = useMemo(() => {
    const counts = { low: 0, mid: 0, high: 0 };
    Object.values(todosByDate).forEach(list => {
      list.forEach(t => { counts[t.priority]++; });
    });
    return [
      { name: "悠闲", value: counts.low, color: "#fcd34d" },
      { name: "常规", value: counts.mid, color: "#fb923c" },
      { name: "紧急", value: counts.high, color: "#f43f5e" },
    ].filter(d => d.value > 0);
  }, [todosByDate]);

  // Summary stats
  const allTodos = Object.values(todosByDate).flat();
  const totalTodos = allTodos.length;
  const totalDone = allTodos.filter(t => t.done).length;
  const overallRate = totalTodos > 0 ? Math.round(totalDone / totalTodos * 100) : 0;
  const activeDays = Object.keys(todosByDate).filter(k => todosByDate[k].length > 0).length;

  // ECharts options
  const weeklyOption = {
    grid: { left: 10, right: 10, top: 20, bottom: 30, containLabel: false },
    xAxis: {
      type: "category",
      data: weekData.map(d => d.day),
      axisLine: { show: false },
      axisTick: { show: false },
    },
    yAxis: { type: "value", show: false },
    series: [
      {
        name: "完成",
        type: "bar",
        stack: "a",
        data: weekData.map(d => d["完成"]),
        itemStyle: { color: "#fb923c", borderRadius: [0, 0, 0, 0] },
        barWidth: "40%",
      },
      {
        name: "待办",
        type: "bar",
        stack: "a",
        data: weekData.map(d => d["待办"]),
        itemStyle: { color: "#fed7aa", borderRadius: [6, 6, 0, 0] },
        barWidth: "40%",
      },
    ],
  };

  const trendOption = {
    grid: { left: 5, right: 5, top: 20, bottom: 30, containLabel: false },
    xAxis: {
      type: "category",
      data: monthTrend.map(d => d.date),
      axisLine: { show: false },
      axisTick: { show: false },
    },
    yAxis: { type: "value", min: 0, max: 100, show: false },
    series: [{
      type: "line",
      data: monthTrend.map(d => d["完成率"]),
      smooth: true,
      areaStyle: { color: "rgba(251,146,60,0.15)" },
      lineStyle: { color: "#fb923c", width: 2 },
      itemStyle: { color: "#fb923c" },
      symbol: "circle",
      symbolSize: 4,
    }],
  };

  const priorityOption = {
    series: [{
      type: "pie",
      radius: ["40%", "70%"],
      center: ["50%", "50%"],
      data: priorityData.map(p => ({
        name: p.name,
        value: p.value,
        itemStyle: { color: p.color },
      })),
      label: { show: true, fontSize: 10, color: "#78716c" },
      padAngle: 4,
    }],
  };

  return (
    <View className="stats">
      <View className="stats__header">
        <Text className="stats__title">统计</Text>
      </View>

      <View className="stats__summary">
        <StatCard label="整体完成率" value={overallRate} gradient="done" />
        <StatCard label="累计完成" value={totalDone} gradient="remaining" />
        <StatCard label="活跃天数" value={activeDays} gradient="urgent" />
      </View>

      <View className="stats__section">
        <GlassCard>
          <Text className="stats__section-label">WEEKLY</Text>
          <Text className="stats__chart-title">本周完成情况</Text>
          <EChart option={weeklyOption} height="380px" />
        </GlassCard>
      </View>

      <View className="stats__bottom-row">
        <View className="stats__trend">
          <GlassCard>
            <Text className="stats__section-label">TREND</Text>
            <Text className="stats__chart-title">14天完成率走势</Text>
            <EChart option={trendOption} height="350px" />
          </GlassCard>
        </View>
        <View className="stats__priority">
          <GlassCard>
            <Text className="stats__section-label">PRIORITY</Text>
            <Text className="stats__chart-title">优先级分布</Text>
            <EChart option={priorityOption} height="350px" />
          </GlassCard>
        </View>
      </View>
    </View>
  );
};

export default StatsView;
