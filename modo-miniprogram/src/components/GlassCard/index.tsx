import { View } from "@tarojs/components";
import { FC, ReactNode } from "react";
import "./index.scss";

interface GlassCardProps {
  children: ReactNode;
  className?: string;
}

const GlassCard: FC<GlassCardProps> = ({ children, className = "" }) => {
  return <View className={`glass-card ${className}`}>{children}</View>;
};

export default GlassCard;
