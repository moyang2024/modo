import { PropsWithChildren } from "react";
import Taro from "@tarojs/taro";
import { api } from "./services/api";
import "./app.scss";

const SUBSCRIBE_TEMPLATE_ID = ""; // To be filled with actual template ID

function App({ children }: PropsWithChildren) {
  Taro.useLaunch(async () => {
    const token = Taro.getStorageSync("modo_token");
    if (!token) {
      Taro.reLaunch({ url: "/pages/login/index" });
      return;
    }

    try {
      const settings = await api.getSettings();
      if (settings.dailyReminderEnabled && SUBSCRIBE_TEMPLATE_ID) {
        Taro.requestSubscribeMessage({
          tmplIds: [SUBSCRIBE_TEMPLATE_ID],
          success: (res) => {
            const tickset = res[SUBSCRIBE_TEMPLATE_ID];
            if (tickset && tickset !== "reject") {
              api.subscribeNotification(tickset).catch(() => {});
            }
          },
          fail: () => {},
        });
      }
    } catch {
      // Settings fetch failed, skip subscription
    }
  });

  return children as React.ReactElement;
}

export default App;
