// /signin: PIN or office e-mail and password, or BRAC's single sign-on, whichever is switched on.
import { useNavigate } from 'react-router';
import { isApiError, useApiClient } from '../../../api/index.ts';
import {
  PERSONAS,
  useAuth,
  useAuthState,
  useEnter,
  type ReturnState,
} from '../../../auth/index.ts';
import { toLatinDigits } from '../../../lib/format/index.ts';
import { PATHS } from '../../../lib/paths/index.ts';
import { Button } from '../../../ui/kit/Button.tsx';
import { Field, Form, type Errors } from '../../../ui/kit/form.tsx';
import styles from './Auth.module.css';
import { DEMO, Frame } from './Frame.tsx';

/** Plain words for whatever went wrong, by field where the server names one. */
export function errorsOf(e: unknown): Errors {
  if (!isApiError(e)) return { '': 'সাইন ইন হলো না। আবার চেষ্টা করুন।' };
  if (e.fields.length)
    return Object.fromEntries(e.fields.map((f) => [f.field, f.message.bn ?? undefined]));
  if (e.status === 0 || e.retryable) return { '': 'লাইন পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।' };
  return { '': `${e.userMessage.bn}।` };
}

/** `onDone`: signed in inside a sheet, the page underneath stays; otherwise go to `returnTo`. */
export function SignInForm({ returnTo, onDone }: { returnTo: ReturnState; onDone?: () => void }) {
  const auth = useAuth();
  const api = useApiClient();
  const enter = useEnter();
  const navigate = useNavigate();
  const send = async (v: Record<string, string>): Promise<Errors | void> => {
    const login = toLatinDigits(v.login ?? '').trim();
    if (!login) return { login: 'পিন বা অফিসের ইমেইল লিখুন' };
    if (!v.password) return { password: 'পাসওয়ার্ড লিখুন' };
    try {
      await api.post('/account/session', { body: { login, password: v.password } });
      await enter();
      if (onDone) onDone();
      else void navigate(returnTo.path, { replace: true });
    } catch (e) {
      return errorsOf(e);
    }
  };
  return (
    <>
      {auth.methods.password ? (
        <>
          <Form send="সাইন ইন করুন" onSend={send}>
            {(errors) => (
              <>
                <Field
                  label="পিন বা অফিসের ইমেইল"
                  name="login"
                  type="text"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  error={errors.login}
                />
                <Field
                  label="পাসওয়ার্ড"
                  name="password"
                  reveal
                  autoComplete="current-password"
                  error={errors.password}
                />
              </>
            )}
          </Form>
          <div className={styles.links}>
            <Button
              kind="text"
              to={PATHS.forgot}
              state={{ returnTo }}
              onClick={() => auth.gate.leave()}
            >
              পাসওয়ার্ড ভুলে গেছি
            </Button>
            <Button
              kind="text"
              to={PATHS.signup}
              state={{ returnTo }}
              onClick={() => auth.gate.leave()}
            >
              নতুন অ্যাকাউন্ট
            </Button>
          </div>
        </>
      ) : null}
      {auth.methods.sso ? (
        <Button
          kind={auth.methods.password ? 'plain' : 'main'}
          wide
          onClick={() => void auth.login({ returnTo })}
        >
          ব্র্যাক অ্যাকাউন্ট দিয়ে সাইন ইন করুন
        </Button>
      ) : null}
      {DEMO && auth.kind === 'mock' ? (
        <Button
          kind="plain"
          wide
          onClick={() => void auth.login({ returnTo, persona: PERSONAS[0].id })}
        >
          নমুনা কর্মী হিসেবে দেখুন
        </Button>
      ) : null}
    </>
  );
}

export function SignInPage({
  returnTo = { path: '/', scrollY: 0 },
  noAccess = false,
}: {
  returnTo?: ReturnState;
  noAccess?: boolean;
}) {
  const { error } = useAuthState();
  return (
    <Frame title="সাইন ইন">
      {noAccess || error ? (
        <p role="alert">
          {noAccess
            ? 'এই অ্যাকাউন্টে অ্যাপটি ব্যবহারের অনুমতি নেই।'
            : 'সাইন ইন সেবা এখন পাওয়া যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।'}
        </p>
      ) : null}
      <SignInForm returnTo={returnTo} />
    </Frame>
  );
}
