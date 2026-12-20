import type { AcademicGateway } from './gateway.js';
import type { Classroom, Course, EmptyClassroomQuery } from '../types.js';
import { UpstreamError } from '../errors.js';
import { config } from '../config.js';
import { logger } from '../logger.js';

/**
 * 正方教务适配器（对接骨架）。
 *
 * 真实对接步骤（拿到学校接口/凭证后补全）：
 * 1. 通过统一身份认证（CAS/OAuth）或正方登录接口建立会话，维护 Cookie/Token；
 * 2. 调用课表接口（如 /jwxt/student/getFaBukeInfo）解析 HTML/JSON 为 Course[]；
 * 3. 调用空教室接口（如空教室查询模块）解析为 Classroom[]；
 * 4. 增加会话缓存、失效重登、超时重试与页面结构变更告警。
 *
 * 未配置凭证时抛出 UpstreamError，业务层会返回统一的可读错误，不会泄露内部细节。
 */
export class ZhengfangAcademicAdapter implements AcademicGateway {
  private get baseUrl(): string {
    return config.ZHENGFANG_BASE_URL.replace(/\/$/, '');
  }

  private assertConfigured(): void {
    if (!this.baseUrl || !config.ZHENGFANG_USERNAME || !config.ZHENGFANG_PASSWORD) {
      logger.warn('正方教务适配器未配置完整凭证（ZHENGFANG_BASE_URL / USERNAME / PASSWORD）');
      throw new UpstreamError('教务系统尚未配置完成，请联系管理员');
    }
  }

  async authenticate(_studentId: string, _password: string): Promise<{ name: string } | null> {
    this.assertConfigured();
    // TODO: 实现正方统一身份认证登录并返回姓名
    throw new UpstreamError('正方教务认证接口尚未接入');
  }

  async getSchedule(_studentId: string, _term: string): Promise<Course[]> {
    this.assertConfigured();
    // TODO: 实现正方课表接口调用与字段映射
    throw new UpstreamError('正方教务课表接口尚未接入');
  }

  async getEmptyClassrooms(_query: EmptyClassroomQuery): Promise<Classroom[]> {
    this.assertConfigured();
    // TODO: 实现正方空教室接口调用与字段映射
    throw new UpstreamError('正方教务空教室接口尚未接入');
  }
}
