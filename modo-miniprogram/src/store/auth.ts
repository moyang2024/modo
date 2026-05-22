import Taro from "@tarojs/taro";

export function getToken(): string | null {
  return Taro.getStorageSync("modo_token") || null;
}

export function setAuth(token: string, user: unknown): void {
  Taro.setStorageSync("modo_token", token);
  Taro.setStorageSync("modo_user", JSON.stringify(user));
}

export function clearAuth(): void {
  Taro.removeStorageSync("modo_token");
  Taro.removeStorageSync("modo_user");
}

export function getUser(): { id: string; name: string } | null {
  const raw = Taro.getStorageSync("modo_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
