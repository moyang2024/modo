import { PropsWithChildren } from "react";
import Taro from "@tarojs/taro";
import "./app.scss";

function App({ children }: PropsWithChildren) {
  Taro.useLaunch(() => {
    const token = Taro.getStorageSync("modo_token");
    if (!token) {
      Taro.redirectTo({ url: "/pages/login/index" });
    }
  });

  return children as React.ReactElement;
}

export default App;
