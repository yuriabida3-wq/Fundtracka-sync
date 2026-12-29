import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOtpEmailTemplate } from '../emailTemplates';

test('Branded OTP email template renders code, expiry, branding, and plain-text fallback', () => {
  const result = buildOtpEmailTemplate({
    code: '482910',
    expiresMinutes: 10,
    recipientEmail: 'owner@savannahsalon.ke',
    supportEmail: 'help@fundtracka.store',
    appUrl: 'https://fundtracka.store',
  });

  assert.equal(result.subject, '482910 is your FundTracka verification code');
  assert.match(result.text, /482910/);
  assert.match(result.text, /10 minutes/);
  assert.match(result.text, /help@fundtracka\.store/);
  assert.match(result.html, /Fund<span[^>]*>Tracka<\/span>/);
  assert.match(result.html, /aria-label="482910"/);
  assert.match(result.html, />\s*482910\s*</);
  assert.match(result.html, /owner@savannahsalon\.ke/);
  assert.match(result.html, /help@fundtracka\.store/);
  assert.match(result.html, /Expires in 10 minutes/);
});

test('Branded OTP email template HTML-escapes dynamic inputs and rejects non-http URLs', () => {
  const result = buildOtpEmailTemplate({
    code: '123456',
    expiresMinutes: 5,
    recipientEmail: '<script>alert(1)</script>@test.ke',
    supportEmail: 'a"b@test.ke',
    appUrl: 'javascript:alert(1)',
  });

  assert.equal(result.html.includes('<script>'), false);
  assert.equal(result.html.includes('javascript:alert(1)'), false);
  assert.match(result.html, /&lt;script&gt;/);
  assert.match(result.html, /a&quot;b@test\.ke/);
  assert.match(result.html, /https:\/\/fundtracka\.store/);
});
