import Taro from "@tarojs/taro";

const BASE_URL = typeof API_BASE !== "undefined" ? API_BASE : "http://localhost:3000";

interface RequestOptions {
  url: string;
  method?: "GET" | "POST" | "PUT" | "DELETE";
  data?: unknown;
}

export async function request<T>(options: RequestOptions): Promise<T> {
  const token = Taro.getStorageSync("modo_token");
  const header: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    header["Authorization"] = `Bearer ${token}`;
  }

  const res = await Taro.request({
    url: `${BASE_URL}/api${options.url}`,
    method: options.method || "GET",
    data: options.data,
    header,
    timeout: 10000,
  });

  if (res.statusCode === 401 && !options.url.startsWith("/auth/")) {
    Taro.removeStorageSync("modo_token");
    Taro.removeStorageSync("modo_user");
    Taro.redirectTo({ url: "/pages/login/index" });
    throw new Error("登录已过期");
  }

  if (res.statusCode >= 400) {
    const msg = res.data?.error || "请求失败";
    Taro.showToast({ title: msg, icon: "none", duration: 2000 });
    throw new Error(msg);
  }

  return res.data as T;
}
