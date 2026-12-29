// The six digits from the e-mail, for a new account and for a forgotten password. What it takes to type
// them stays in this tab: an old phone drops the page while somebody reads the e-mail.
import { useEffect, useState } from 'react';
import { useApiClient } from '../../../api/index.ts';
import type { Schema } from '../../../api/types.ts';
import { bn, toBnDigits, toLatinDigits } from '../../../lib/format/index.ts';
import { Button } from '../../../ui/kit/Button.tsx';
import { Field, Form, type Errors } from '../../../ui/kit/form.tsx';
import styles from './Auth.module.css';
import { DEMO } from './Frame.tsx';
import { errorsOf } from './SignInPage.tsx';

export interface Sent {
  challenge: Schema<'CodeChallenge'>;
  /** Demo builds only: the mock server's code, because no e-mail is sent. */
  demo: string | null;
  /** When another code may be asked for and when this one ends, by the clock of this phone. */
  again: number;
  ends: number;
}
/** The challenge and, in a demo, its code from the response header. */
export function sentOf(data: Schema<'CodeChallenge'>, response: Response): Sent {
  // An old phone's clock can be hours off, so the server's times are moved over to it. A few seconds
  // are only the way there.
  const off = Date.now() - Date.parse(response.headers.get('Date') ?? '');
  const move = Math.abs(off) > 5000 ? off : 0;
  return {
    challenge: data,
    demo: DEMO ? response.headers.get('X-Demo-Code') : null,
    again: Date.parse(data.resend_at) + move,
    ends: Date.parse(data.expires_at) + move,
  };
}

type Page = 'signup' | 'forgot';
const keyOf = (page: Page) => `bd.code.${page}`;
function readSent(page: Page): Sent | undefined {
  try {
    const sent = JSON.parse(sessionStorage.getItem(keyOf(page)) ?? 'null') as Sent | null;
    if (sent?.challenge.challenge_id && sent.ends > Date.now()) return sent;
    sessionStorage.removeItem(keyOf(page));
  } catch {
    // No storage, or nothing readable: the page begins at its beginning.
  }
  return undefined;
}
/** The code was right, or nobody wants it any more: the next time the page begins at its beginning. */
export function forgetSent(page: Page): void {
  try {
    sessionStorage.removeItem(keyOf(page));
  } catch {
    // No storage: there was nothing to forget.
  }
}
/** The code that is on its way for a page, also after a reload; one that has ended is dropped. */
export function useSent(page: Page): [Sent | undefined, (sent?: Sent) => void] {
  const [sent, setSent] = useState(() => readSent(page));
  const keep = (next?: Sent) => {
    forgetSent(page);
    try {
      if (next) sessionStorage.setItem(keyOf(page), JSON.stringify(next));
    } catch {
      // No storage: the step works until the page is closed.
    }
    setSent(next);
  };
  return [sent, keep];
}

export function CodeStep({
  sent,
  onSent,
  onRight,
  onRestart,
}: {
  sent: Sent;
  onSent: (s: Sent) => void;
  onRight: (state: Schema<'CodeResult'>['state'], code: string) => Promise<void> | void;
  /** Back to the beginning, for another address. */
  onRestart: () => void;
}) {
  const api = useApiClient();
  const [again, setAgain] = useState<string>();
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((sent.again - now) / 1000));
  const counting = left > 0;
  useEffect(() => {
    if (!counting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [counting]);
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
      const { data, error, response } = await api.raw.POST('/account/codes', {
        body: { challenge_id: sent.challenge.challenge_id },
      });
      const later = error?.code === 'too_many_tries';
      if (data) onSent(sentOf(data, response));
      else if (later) onSent({ ...sent, again: Date.now() + (error.retry_after ?? 60) * 1000 });
      setNow(Date.now());
      setAgain(
        data
          ? 'নতুন কোড পাঠানো হয়েছে।'
          : later
            ? 'আরেকটি কোড একটু পরে চাইতে পারবেন।'
            : 'কোডটির সময় শেষ। আবার শুরু করুন।',
      );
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
      <div className={styles.after}>
        <Button kind="text" disabled={counting} onClick={() => void resend()}>
          আবার কোড পাঠান{counting ? ` (${bn(left)} সেকেন্ড পরে)` : ''}
        </Button>
        <Button kind="text" onClick={onRestart}>
          ইমেইল ভুল? আবার শুরু করুন
        </Button>
      </div>
      <p role="status">{again}</p>
    </>
  );
}
