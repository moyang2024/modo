import { View } from "@tarojs/components";
import { FC, useRef, useEffect, useCallback, memo } from "react";
import * as echarts from "echarts";
import "./index.scss";

interface EChartProps {
  option: Record<string, any>;
  height?: string;
}

const EChart: FC<EChartProps> = ({ option, height = "400px" }) => {
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    return () => {
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  // Update chart option when prop changes
  useEffect(() => {
    if (chartRef.current && option) {
      chartRef.current.setOption(option, true);
    }
  }, [option]);

  const onInit = useCallback(
    (canvas, width, height, dpr) => {
      const chart = echarts.init(canvas, null, {
        width,
        height,
        devicePixelRatio: dpr,
      });
      canvas.setChart(chart);
      chart.setOption(option);
      chartRef.current = chart;
      return chart;
    },
    [option]
  );

  return (
    <View className="echart" style={{ height }}>
      <ec-canvas
        id="echart-canvas"
        echarts={echarts}
        ec={{ onInit }}
      />
    </View>
  );
};

export default memo(EChart);
