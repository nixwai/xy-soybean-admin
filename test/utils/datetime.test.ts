import { describe, expect, it } from 'vitest';
import { formatDateTime } from '@/utils/datetime';

describe('时间展示格式', () => {
  it('以本地时区显示 ISO 时间并保留秒数', () => {
    const local = new Date(2024, 0, 2, 3, 4, 5);
    expect(formatDateTime(local.toISOString())).toBe('2024-01-02 03:04:05');
  });

  it('空值显示占位符，非法非空值保留原文本', () => {
    expect(formatDateTime()).toBe('-');
    expect(formatDateTime(null)).toBe('-');
    expect(formatDateTime('')).toBe('-');
    expect(formatDateTime('invalid')).toBe('invalid');
  });
});
