import { test, eq } from './harness.js';
import { installHint } from '../app/js/ui/install.js';

test('banner pasang aplikasi', () => {
  eq(installHint({ standalone: true, canPrompt: true, isIOS: false, dismissed: false }), null);
  eq(installHint({ standalone: false, canPrompt: true, isIOS: false, dismissed: false }), 'prompt');
  eq(installHint({ standalone: false, canPrompt: false, isIOS: true, dismissed: false }), 'ios');
  eq(installHint({ standalone: false, canPrompt: false, isIOS: false, dismissed: false }), null);
  eq(installHint({ standalone: false, canPrompt: true, isIOS: false, dismissed: true }), null);
});
