import { View } from "@tarojs/components";
import { FC, useRef, useEffect, useCallback, memo } from "react";
import "./index.scss";

interface EChartProps {
  option: Record<string, any>;
  height?: string;
}

const EChart: FC<EChartProps> = ({ option, height = "400px" }) => {
  const chartRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (chartRef.current && option) {
      chartRef.current.setOption(option, true);
    }
  }, [option]);

  const onInit = useCallback(
    (canvas, width, height, dpr) => {
      // echarts is loaded internally by ec-canvas native component
      // We receive the canvas proxy and create the chart here
      const echarts = (canvas as any).__echarts__;
      if (echarts) {
        const chart = echarts.init(canvas, null, {
          width,
          height,
          devicePixelRatio: dpr,
        });
        canvas.setChart(chart);
        chart.setOption(option);
        chartRef.current = chart;
        return chart;
      }
      return null;
    },
    [option]
  );

  return (
    <View className="echart" style={{ height }}>
      <ec-canvas
        id="echart-canvas"
        ec={{ onInit }}
      />
    </View>
  );
};

export default memo(EChart);
