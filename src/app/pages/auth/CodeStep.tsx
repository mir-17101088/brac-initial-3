// The six digits from the e-mail, for a new account and for a forgotten password.
import { useState } from 'react';
import { useApiClient } from '../../../api/index.ts';
import type { Schema } from '../../../api/types.ts';
import { toBnDigits, toLatinDigits } from '../../../lib/format/index.ts';
import { Button } from '../../../ui/kit/Button.tsx';
import { Field, Form, type Errors } from '../../../ui/kit/form.tsx';
import styles from './Auth.module.css';
import { DEMO } from './Frame.tsx';
import { errorsOf } from './SignInPage.tsx';

export interface Sent {
  challenge: Schema<'CodeChallenge'>;
  /** Demo builds only: the mock server's code, because no e-mail is sent. */
  demo: string | null;
}
/** The challenge and, in a demo, its code from the response header. */
export const sentOf = (data: Schema<'CodeChallenge'>, response: Response): Sent => ({
  challenge: data,
  demo: DEMO ? response.headers.get('X-Demo-Code') : null,
});

export function CodeStep({
  sent,
  onSent,
  onRight,
}: {
  sent: Sent;
  onSent: (s: Sent) => void;
  onRight: (state: Schema<'CodeResult'>['state'], code: string) => Promise<void> | void;
}) {
  const api = useApiClient();
  const [again, setAgain] = useState<string>();
  const send = async (v: Record<string, string>): Promise<Errors | void> => {
    const code = toLatinDigits(v.code ?? '').replace(/\s/g, '');
    if (!/^\d{6}$/.test(code)) return { code: 'ইমেইলের ৬টি অঙ্ক লিখুন' };
    try {
      const body = { challenge_id: sent.challenge.challenge_id, code };
      const { state } = await api.post('/account/codes/check', { body });
      await onRight(state, code);
    } catch (e) {
      return { code: errorsOf(e)[''] ?? errorsOf(e).code };
    }
  };
  const resend = async () => {
    try {
      const { data, response } = await api.raw.POST('/account/codes', {
        body: { challenge_id: sent.challenge.challenge_id },
      });
      if (data) onSent(sentOf(data, response));
      setAgain(data ? 'নতুন কোড পাঠানো হয়েছে।' : 'এক মিনিট পরে আবার কোড চাইতে পারবেন।');
    } catch {
      setAgain('লাইন পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।');
    }
  };
  return (
    <>
      {DEMO ? (
        <p className={styles.code}>
          {sent.demo
            ? `নমুনায় ইমেইল যায় না। কোডটি এখানে: ${toBnDigits(sent.demo)}`
            : 'নমুনা: এই ফোনে এই ইমেইলের অ্যাকাউন্ট নেই, তাই কোডও নেই।'}
        </p>
      ) : null}
      <Form send="এগিয়ে যান" onSend={send}>
        {(errors) => (
          <Field
            label="৬ অঙ্কের কোড"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            error={errors.code}
          />
        )}
      </Form>
      <Button kind="text" onClick={() => void resend()}>
        আবার কোড পাঠান
      </Button>
      <p role="status">{again}</p>
    </>
  );
}
