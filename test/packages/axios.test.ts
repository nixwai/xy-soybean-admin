import { describe, expect, it, vi } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import {
  getContentType,
  isHttpSuccess,
  isResponseJson,
  transformArrayBufferToJson,
  transformBlobToJson,
  transformResponse
} from '../../packages/axios/src/shared';
import { createFlatRequest, createRequest } from '../../packages/axios/src';
import { createAxiosConfig, createDefaultOptions, createRetryOptions } from '../../packages/axios/src/options';

function response(
  data: unknown,
  responseType?: InternalAxiosRequestConfig['responseType'],
  contentType = 'application/json'
): AxiosResponse {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: { 'content-type': contentType },
    config: { headers: new AxiosHeaders(), responseType }
  };
}

function adapter(data: unknown): AxiosAdapter {
  return async config => ({ ...response(data), config });
}

describe('Axios workspace请求的公开契约', () => {
  it.each([
    [199, false],
    [200, true],
    [299, true],
    [300, false],
    [304, true],
    [401, false]
  ])('HTTP %s 成功判定为 %s', (status, success) => {
    expect(isHttpSuccess(status)).toBe(success);
  });

  it('默认配置保留JSON与超时语义，查询序列化保留0和中文空格', () => {
    const config = createAxiosConfig();
    expect(config.timeout).toBe(10_000);
    expect(config.headers).toMatchObject({ 'Content-Type': 'application/json' });
    const serializer = config.paramsSerializer;
    const serialize = typeof serializer === 'function' ? serializer : serializer?.serialize;
    if (!serialize) throw new Error('缺少查询序列化能力');
    const decoded = new URLSearchParams(serialize({ page: 0, title: '中文 空格' }));
    expect(decoded.get('page')).toBe('0');
    expect(decoded.get('title')).toBe('中文 空格');
    expect(createAxiosConfig({ timeout: 500, headers: { Accept: 'text/plain' } })).toMatchObject({
      timeout: 500,
      headers: { Accept: 'text/plain' }
    });
    expect(createRetryOptions().retries).toBe(0);
    expect(getContentType({ headers: new AxiosHeaders() } as InternalAxiosRequestConfig)).toBe('application/json');
    expect(
      getContentType({ headers: new AxiosHeaders({ 'Content-Type': 'text/plain' }) } as InternalAxiosRequestConfig)
    ).toBe('text/plain');
    expect(isResponseJson(response({}))).toBe(true);
    expect(isResponseJson(response('', 'text'))).toBe(false);
  });

  it('Blob及ArrayBuffer响应支持JSON错误体，解析失败保留原值', async () => {
    for (const data of ['{"ok":true}', new Blob(['{"ok":true}'])]) {
      const item = response(data, 'blob');
      await transformBlobToJson(item);
      expect(item.data).toEqual({ ok: true });
    }
    const bytes = new TextEncoder().encode('{"value":2}').buffer;
    const binary = response(bytes, 'arraybuffer');
    await transformArrayBufferToJson(binary);
    expect(binary.data).toEqual({ value: 2 });
    const text = response('{"value":3}', 'arraybuffer');
    await transformArrayBufferToJson(text);
    expect(text.data).toEqual({ value: 3 });
    const invalidBlob = new Blob(['not json']);
    const invalid = response(invalidBlob, 'blob');
    await transformBlobToJson(invalid);
    expect(invalid.data).toBe(invalidBlob);
    const invalidBuffer = response('not json', 'arraybuffer');
    await transformArrayBufferToJson(invalidBuffer);
    expect(invalidBuffer.data).toBe('not json');
  });

  it('只转换JSON类型的二进制响应，不改文本下载或已解析对象', async () => {
    const binary = response(new Blob(['{"value":4}']), 'blob');
    await transformResponse(binary);
    expect(binary.data).toEqual({ value: 4 });
    const raw = new Blob(['download']);
    const download = response(raw, 'blob', 'text/plain');
    await transformResponse(download);
    expect(download.data).toBe(raw);
    const json = response({ value: 5 });
    await transformResponse(json);
    expect(json.data).toEqual({ value: 5 });
  });

  it('普通请求使用默认转换，兼容旧转换选项且显式transform优先', async () => {
    const ordinary = createRequest({ adapter: adapter({ value: 6 }) });
    await expect(ordinary({ url: '/fixture' })).resolves.toEqual({ value: 6 });
    const legacy = createFlatRequest<{ value: number }, number, Record<string, never>>(
      { adapter: adapter({ value: 7 }) },
      { transformBackendResponse: async item => item.data.value }
    );
    expect((await legacy({ url: '/fixture' })).data).toBe(7);
    const preferred = createFlatRequest<{ value: number }, number, Record<string, never>>(
      { adapter: adapter({ value: 8 }) },
      { transform: async item => item.data.value * 2, transformBackendResponse: async () => -1 }
    );
    expect((await preferred({ url: '/fixture' })).data).toBe(16);
    const plain = createRequest({ adapter: adapter('download') });
    await expect(plain({ url: '/fixture', responseType: 'text' })).resolves.toBe('download');
  });

  it('网络错误与业务错误按公开扁平结果返回，恢复钩子可提供替代响应', async () => {
    const failure = new AxiosError('offline');
    const rejected = createFlatRequest({
      adapter: async () => {
        throw failure;
      }
    });
    expect(await rejected({ url: '/fixture' })).toMatchObject({ data: null, error: failure });
    const backend = createFlatRequest({ adapter: adapter({ code: 9 }) }, { isBackendSuccess: () => false });
    const result = await backend({ url: '/fixture' });
    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(AxiosError);
    const recovered = createFlatRequest(
      { adapter: adapter({ code: 9 }) },
      { isBackendSuccess: () => false, onBackendFail: async item => ({ ...item, data: { recovered: true } }) }
    );
    expect((await recovered({ url: '/fixture' })).data).toEqual({ recovered: true });
    const options = createDefaultOptions();
    expect(await options.onRequest({ headers: new AxiosHeaders() } as InternalAxiosRequestConfig)).toMatchObject({
      headers: expect.any(AxiosHeaders)
    });
  });

  it('批量取消只中止由请求实例管理的信号，保留调用方信号的控制权', async () => {
    const signals: NonNullable<InternalAxiosRequestConfig['signal']>[] = [];
    const releases: Array<() => void> = [];
    const hold: AxiosAdapter = config =>
      new Promise(resolve => {
        if (!config.signal) throw new Error('请求缺少取消信号');
        signals.push(config.signal);
        releases.push(() => resolve({ ...response({ ok: true }), config }));
      });
    const client = createFlatRequest({ adapter: hold });
    const external = new AbortController();
    const a = client({ url: '/a' });
    const b = client({ url: '/b', signal: external.signal });
    await vi.waitFor(() => expect(signals).toHaveLength(2));
    client.cancelAllRequest();
    expect(signals[0].aborted).toBe(true);
    expect(external.signal.aborted).toBe(false);
    releases.forEach(release => release());
    const [cancelled, completed] = await Promise.all([a, b]);
    expect(cancelled.error).not.toBeNull();
    expect(completed.data).toEqual({ ok: true });
  });
});
