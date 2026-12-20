import crypto from 'node:crypto';
import { config } from '../../config.js';

const SERVICE = 'ocr';
const HOST = 'ocr.tencentcloudapi.com';
const ENDPOINT = `https://${HOST}`;
const VERSION = '2018-11-19';
const ACTION = 'RecognizeGeneralText';

function sha256(message: string | Buffer): string {
  return crypto.createHash('sha256').update(message).digest('hex');
}

function hmacSHA256(key: Buffer | string, message: string): Buffer {
  return crypto.createHmac('sha256', key).update(message).digest();
}

function buildAuthorization(payload: string, timestamp: number): string {
  const secretId = config.TENCENT_OCR_SECRET_ID;
  const secretKey = config.TENCENT_OCR_SECRET_KEY;
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const algorithm = 'TC3-HMAC-SHA256';
  const credentialScope = `${date}/${SERVICE}/tc3_request`;
  const signedHeaders = 'content-type;host';
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${HOST}\n`;
  const canonicalRequest = [
    'POST', '/', '',
    canonicalHeaders, signedHeaders, sha256(payload),
  ].join('\n');
  const stringToSign = [
    algorithm, String(timestamp), credentialScope, sha256(canonicalRequest),
  ].join('\n');
  const secretDate = hmacSHA256(`TC3${secretKey}`, date);
  const secretService = hmacSHA256(secretDate, SERVICE);
  const secretSigning = hmacSHA256(secretService, 'tc3_request');
  const signature = crypto.createHmac('sha256', secretSigning).update(stringToSign).digest('hex');
  return `${algorithm} Credential=${secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
}

export interface OcrLine {
  text: string;
  x: number;
  y: number;
}

export class OcrError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

/** 调用腾讯云通用印刷体识别，返回带中心坐标的文字行。 */
export async function recognizeImage(imageBase64: string): Promise<OcrLine[]> {
  if (!config.TENCENT_OCR_SECRET_ID || !config.TENCENT_OCR_SECRET_KEY) {
    throw new OcrError('OCR_NOT_CONFIGURED', '服务器尚未配置腾讯云 OCR 密钥，照片识别暂不可用');
  }
  const payload = JSON.stringify({ ImageBase64: imageBase64 });
  const timestamp = Math.floor(Date.now() / 1000);
  const authorization = buildAuthorization(payload, timestamp);

  let json: any;
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Type': 'application/json; charset=utf-8',
        Host: HOST,
        'X-TC-Action': ACTION,
        'X-TC-Timestamp': String(timestamp),
        'X-TC-Version': VERSION,
        'X-TC-Region': config.TENCENT_OCR_REGION || 'ap-guangzhou',
      },
      body: payload,
    });
    json = (await res.json()) as any;
  } catch {
    throw new OcrError('OCR_NETWORK', '连接腾讯云识别服务失败，请稍后重试');
  }

  const resp = json?.Response;
  if (resp?.Error) {
    const code = String(resp.Error.Code ?? 'OCR_FAILED');
    throw new OcrError(code, `识别服务返回错误：${resp.Error.Message ?? code}`);
  }
  const detections = (resp?.TextDetections ?? []) as any[];
  return detections.map((d) => {
    const pts = (d.Polygon ?? []) as Array<{ X: number; Y: number }>;
    const xs = pts.map((p) => p.X);
    const ys = pts.map((p) => p.Y);
    const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
    return { text: String(d.Text ?? ''), x: avg(xs), y: avg(ys) };
  });
}
