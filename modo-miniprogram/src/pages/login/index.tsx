import { View, Text } from "@tarojs/components";
import { FC, useState, useCallback } from "react";
import Taro from "@tarojs/taro";
import { api } from "../../services/api";
import { setAuth } from "../../store/auth";
import "./index.scss";

const Login: FC = () => {
  const [loading, setLoading] = useState(false);

  const handleLogin = useCallback(async () => {
    if (loading) return;
    setLoading(true);
    try {
      const { code } = await Taro.login();
      const res = await api.wechatLogin(code);
      setAuth(res.token, res.user);
      Taro.switchTab({ url: "/pages/index/index" });
    } catch (err) {
      Taro.showToast({
        title: "登录失败，请重试",
        icon: "none",
        duration: 2000,
      });
    } finally {
      setLoading(false);
    }
  }, [loading]);

  return (
    <View className="login">
      <View className="login__content">
        <Text className="login__logo">🍊</Text>
        <Text className="login__name">橘子待办</Text>
        <Text className="login__tagline">记录每一天的努力</Text>

        <View
          className={`login__btn ${loading ? "login__btn--loading" : ""}`}
          hoverClass="login-btn-hover"
          onClick={handleLogin}
        >
          <Text className="login__btn-text">
            {loading ? "登录中..." : "微信一键登录"}
          </Text>
        </View>
      </View>
    </View>
  );
};

export default Login;
