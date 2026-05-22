import { Solar, HolidayUtil } from "lunar-javascript";

export interface LunarInfo {
  lunarDay: string;
  festival?: string;
  solarTerm?: string;
  isHoliday: boolean;
}

export function getLunarInfo(date: Date): LunarInfo {
  const solar = Solar.fromDate(date);
  const lunar = solar.getLunar();

  const solarTerm = lunar.getJieQi() || undefined;

  const solarFestivals = solar.getFestivals();
  const lunarFestivals = lunar.getFestivals();
  let festival: string | undefined;
  if (solarFestivals.length > 0) {
    festival = solarFestivals[0];
  } else if (lunarFestivals.length > 0) {
    festival = lunarFestivals[0];
  }

  const holiday = HolidayUtil.getHoliday(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate()
  );
  const isHoliday = holiday !== null && !holiday.isWork();

  const lunarDay = lunar.getDayInChinese();

  if (lunarDay === "初一") {
    return {
      lunarDay: lunar.getMonthInChinese() + "月",
      festival,
      solarTerm,
      isHoliday,
    };
  }

  return { lunarDay, festival, solarTerm, isHoliday };
}

export function getLunarDisplay(info: LunarInfo): string {
  return info.festival || info.solarTerm || info.lunarDay;
}
