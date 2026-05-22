export default defineAppConfig({
  pages: [
    "pages/index/index",
    "pages/calendar/index",
    "pages/stats/index",
    "pages/login/index",
  ],
  tabBar: {
    color: "#999999",
    selectedColor: "#FF8C42",
    backgroundColor: "#FFF5EB",
    list: [
      {
        pagePath: "pages/index/index",
        text: "今日",
        iconPath: "assets/tab-todo.png",
        selectedIconPath: "assets/tab-todo-active.png"
      },
      {
        pagePath: "pages/calendar/index",
        text: "日历",
        iconPath: "assets/tab-calendar.png",
        selectedIconPath: "assets/tab-calendar-active.png"
      },
      {
        pagePath: "pages/stats/index",
        text: "统计",
        iconPath: "assets/tab-stats.png",
        selectedIconPath: "assets/tab-stats-active.png"
      },
    ],
  },
  window: {
    backgroundTextStyle: "light",
    navigationBarBackgroundColor: "#FFF5EB",
    navigationBarTitleText: "橘子待办",
    navigationBarTextStyle: "black",
  },
});
