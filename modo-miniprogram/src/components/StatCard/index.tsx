import { View, Text } from "@tarojs/components";
import { FC } from "react";
import GlassCard from "../GlassCard";
import "./index.scss";

interface StatCardProps {
  label: string;
  value: number;
  gradient: string;
  bounce?: boolean;
}

const StatCard: FC<StatCardProps> = ({ label, value, gradient, bounce }) => {
  return (
    <GlassCard className="stat-card">
      <View className={`stat-card__icon stat-card__icon--${gradient}`}>
        <View className={`stat-card__icon-dot stat-card__icon-dot--${gradient}`} />
      </View>
      <Text className="stat-card__label">{label}</Text>
      <Text className={`stat-card__value${bounce ? " stat-card__value--bounce" : ""}`}>{value}</Text>
    </GlassCard>
  );
};

export default StatCard;
