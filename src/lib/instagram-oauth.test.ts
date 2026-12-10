import { describe, expect, it } from 'vitest';
import { ESCOPOS_INSTAGRAM_LOGIN } from './instagram-oauth';

describe('escopos do login do Instagram', () => {
  it('só instagram_business_*: escopo do login do Facebook (ads_*, business_management) faz a Meta recusar o link', () => {
    for (const e of ESCOPOS_INSTAGRAM_LOGIN) expect(e).toMatch(/^instagram_business_(basic|manage_messages|manage_comments|manage_insights|content_publish)$/);
    expect(ESCOPOS_INSTAGRAM_LOGIN).toContain('instagram_business_basic');
    expect(ESCOPOS_INSTAGRAM_LOGIN).toHaveLength(5);
  });
});
