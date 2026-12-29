// /forgot: office e-mail, code, new password, and straight back in. After a reload the page opens at the
// code, which has to be typed again: it is not kept.
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useApiClient } from '../../../api/index.ts';
import { useEnter } from '../../../auth/index.ts';
import { Field, Form, type Errors } from '../../../ui/kit/form.tsx';
import { CodeStep, forgetSent, sentOf, useSent } from './CodeStep.tsx';
import { Frame } from './Frame.tsx';
import { returnOf } from './return.ts';
import { errorsOf } from './SignInPage.tsx';

export function ForgotPage() {
  const api = useApiClient();
  const enter = useEnter();
  const navigate = useNavigate();
  const returnTo = returnOf(useLocation().state);
  const [sent, setSent] = useSent('forgot');
  const [code, setCode] = useState<string>();

  const ask = async (v: Record<string, string>): Promise<Errors | void> => {
    const email = (v.email ?? '').trim();
    if (!email.includes('@')) return { email: 'অফিসের ইমেইল লিখুন' };
    try {
      const { data, response } = await api.raw.POST('/account/password-reset', { body: { email } });
      if (!data) return { '': 'এখন কোড পাঠানো গেল না। একটু পরে আবার চেষ্টা করুন।' };
      setSent(sentOf(data, response));
    } catch (e) {
      return errorsOf(e);
    }
  };
  const finish = async (v: Record<string, string>): Promise<Errors | void> => {
    try {
      await api.post('/account/password-reset/finish', {
        body: {
          challenge_id: sent!.challenge.challenge_id,
          code: code!,
          password: v.password ?? '',
        },
      });
      forgetSent('forgot');
      await enter();
      void navigate(returnTo.path, { replace: true });
    } catch (e) {
      return errorsOf(e);
    }
  };

  if (sent && code)
    return (
      <Frame title="নতুন পাসওয়ার্ড দিন">
        <Form key="new" send="পাসওয়ার্ড বদলান" onSend={finish}>
          {(errors) => (
            <Field
              label="নতুন পাসওয়ার্ড"
              name="password"
              reveal
              autoComplete="new-password"
              hint="অন্তত ১০ অক্ষর।"
              error={errors.password}
            />
          )}
        </Form>
      </Frame>
    );
  if (sent)
    return (
      <Frame
        title="ইমেইল দেখুন"
        intro={`${sent.challenge.sent_to} ঠিকানায় অ্যাকাউন্ট থাকলে সেখানে একটি কোড গেছে।`}
      >
        <CodeStep
          sent={sent}
          onSent={setSent}
          onRight={(_, right) => setCode(right)}
          onRestart={() => setSent()}
        />
      </Frame>
    );
  return (
    <Frame title="পাসওয়ার্ড ভুলে গেছেন?" intro="অফিসের ইমেইল লিখুন। সেখানে একটি কোড যাবে।">
      <Form key="mail" send="কোড পাঠান" onSend={ask}>
        {(errors) => (
          <Field
            label="অফিসের ইমেইল"
            name="email"
            type="email"
            autoComplete="username"
            error={errors.email}
          />
        )}
      </Form>
    </Frame>
  );
}
