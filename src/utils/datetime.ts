import dayjs from 'dayjs';

/** 后台统一的时间展示格式。 */
const DATETIME_FORMAT = 'YYYY-MM-DD HH:mm:ss';

/** 将后端 ISO 时间格式化为本地可读文本，空值显示占位符，非法值保留原文本。 */
export function formatDateTime(value?: string | null) {
  if (!value) return '-';

  const time = dayjs(value);

  return time.isValid() ? time.format(DATETIME_FORMAT) : value;
}

/** 将日期区间展开为本地全天的起止 ISO 时间，未选择时返回空数组。 */
export function getLocalDayRangeBounds(range: readonly [number, number] | null): [] | [string, string] {
  return range ? [dayjs(range[0]).startOf('day').toISOString(), dayjs(range[1]).endOf('day').toISOString()] : [];
}
