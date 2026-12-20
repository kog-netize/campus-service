import type { AcademicGateway } from './gateway.js';
import { MockAcademicAdapter } from './mock.adapter.js';
import { ZhengfangAcademicAdapter } from './zhengfang.adapter.js';
import { config } from '../config.js';
import { logger } from '../logger.js';

let instance: AcademicGateway | null = null;

export function getAcademicGateway(): AcademicGateway {
  if (instance) return instance;
  instance = config.ACADEMIC_ADAPTER === 'zhengfang' ? new ZhengfangAcademicAdapter() : new MockAcademicAdapter();
  logger.info({ adapter: config.ACADEMIC_ADAPTER }, 'academic gateway initialized');
  return instance;
}
