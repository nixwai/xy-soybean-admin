import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import type { FormInst } from 'naive-ui';
import { useFormRules, useNaiveForm } from '@/hooks/common/form';

vi.mock('@/locales', () => ({ $t: (key: string) => key }));

describe('表单公开校验能力', () => {
  it('提供必填与格式规则，接受合法输入并拒绝不完整格式', () => {
    const { formRules, patternRules, defaultRequiredRule, createRequiredRule } = useFormRules();
    expect(defaultRequiredRule).toEqual({ required: true, message: 'form.required' });
    expect(createRequiredRule('请选择目标')).toEqual({ required: true, message: '请选择目标' });
    expect(formRules.email[0]).toMatchObject({ required: true, message: 'form.email.required' });
    expect(patternRules.email.pattern.test('operator@example.com')).toBe(true);
    expect(patternRules.email.pattern.test('not-an-email')).toBe(false);
    expect(patternRules.code.pattern.test('123456')).toBe(true);
    expect(patternRules.code.pattern.test('12345')).toBe(false);
    expect(formRules.phone[0]).toMatchObject({ required: true });
    expect(formRules.userName[0]).toMatchObject({ required: true });
    expect(formRules.pwd[0]).toMatchObject({ required: true });
  });

  it('确认密码跟随最新输入，空值由必填规则处理', async () => {
    const password = ref('Admin1234');
    const rules = useFormRules().createConfirmPwdRule(password);
    const validate = rules[1].asyncValidator!;
    expect(rules[0].required).toBe(true);
    await expect(validate(rules[1], 'Admin1234', vi.fn(), {}, {})).resolves.toBeUndefined();
    await expect(validate(rules[1], '', vi.fn(), {}, {})).resolves.toBeUndefined();
    await expect(validate(rules[1], 'Different123', vi.fn(), {}, {})).rejects.toBe('form.confirmPwd.invalid');
    password.value = 'Next12345';
    await expect(validate(rules[1], 'Next12345', vi.fn(), {}, {})).resolves.toBeUndefined();
    await expect(validate(rules[1], 'Admin1234', vi.fn(), {}, {})).rejects.toBe('form.confirmPwd.invalid');
  });

  it('未挂载表单时可安全调用，挂载后传递校验结果并恢复提示', async () => {
    const hook = useNaiveForm();
    await expect(hook.validate()).resolves.toBeUndefined();
    await expect(hook.restoreValidation()).resolves.toBeUndefined();
    const validate = vi.fn<FormInst['validate']>().mockResolvedValue({ warnings: undefined });
    const restoreValidation = vi.fn();
    hook.formRef.value = { validate, restoreValidation, invalidateLabelWidth: vi.fn() };
    await hook.validate();
    await hook.restoreValidation();
    expect(validate).toHaveBeenCalledOnce();
    expect(restoreValidation).toHaveBeenCalledOnce();
    const failure = new Error('表单无效');
    validate.mockRejectedValueOnce(failure);
    await expect(hook.validate()).rejects.toBe(failure);
  });
});
