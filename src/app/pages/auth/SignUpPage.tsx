// /signup in short steps: who you are, where you work, password, code. The step sits in the history,
// so "back" goes one step back; what was typed (never the password) stays for this tab, and so does the
// code on its way. The server has the password by then, so a reload at the code asks for nothing twice.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useApiClient } from '../../../api/index.ts';
import { useEnter } from '../../../auth/index.ts';
import { toBnDigits, toLatinDigits } from '../../../lib/format/index.ts';
import { PATHS } from '../../../lib/paths/index.ts';
import { Field, Form, SelectField, type Errors } from '../../../ui/kit/form.tsx';
import { CodeStep, forgetSent, sentOf, useSent } from './CodeStep.tsx';
import { Frame } from './Frame.tsx';
import { returnOf } from './return.ts';
import { errorsOf } from './SignInPage.tsx';

const KEY = 'bd.signup';
type Draft = Record<string, string>;
const read = (): Draft => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Draft;
  } catch {
    return {};
  }
};
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SignUpPage() {
  const api = useApiClient();
  const enter = useEnter();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(read);
  const [wrong, setWrong] = useState<Errors>({});
  const [sent, setSent] = useSent('signup');
  const [waiting, setWaiting] = useState(false);
  const state: unknown = useLocation().state;
  const returnTo = returnOf(state);
  const asked = (state as { step?: number } | null)?.step ?? (sent ? 4 : 1);
  const step =
    asked === 4 && sent ? 4 : !draft.pin ? 1 : Math.min(asked, draft.posting_district_id ? 3 : 2);
  const { data: options } = useQuery({
    queryKey: ['account', 'options'],
    queryFn: () => api.get('/account/options'),
  });
  const [district, setDistrict] = useState(draft.posting_district_id ?? '');
  const least = options?.password_min_length ?? 10;

  const next = (to: number, more: Draft = {}) => {
    const all = { ...draft, ...more };
    setDraft(all);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(all));
    } catch {
      // No storage: the steps still work until the page is closed.
    }
    void navigate(PATHS.signup, { state: { step: to, returnTo } });
  };
  const who = (v: Draft): Errors | void => {
    const pin = toLatinDigits(v.pin ?? '').trim();
    const errors: Errors = {};
    if ((v.name ?? '').trim().length < 2) errors.name = 'আপনার নাম লিখুন';
    if (!/^\d{3,16}$/.test(pin)) errors.pin = 'পিন শুধু অঙ্কে লিখুন';
    if (!MAIL.test((v.email ?? '').trim())) errors.email = 'পুরো ইমেইল লিখুন, @ চিহ্নসহ';
    if (Object.keys(errors).length) return errors;
    setWrong({});
    next(2, { name: v.name!.trim(), pin, email: v.email!.trim() });
  };
  const where = (v: Draft): Errors | void => {
    if (!v.posting_district_id) return { posting_district_id: 'জেলা বেছে নিন' };
    next(3, v);
  };
  const open = async (v: Draft): Promise<Errors | void> => {
    if ((v.password ?? '').length < least)
      return { password: `অন্তত ${toBnDigits(String(least))} অক্ষর লিখুন` };
    try {
      const { data, response, error } = await api.raw.POST('/account/sign-up', {
        body: {
          name: draft.name!,
          pin: draft.pin!,
          email: draft.email!,
          programme: draft.programme?.trim() || null,
          posting_district_id: draft.posting_district_id!,
          posting_upazila_id: draft.posting_upazila_id || null,
          password: v.password!,
        },
      });
      if (data) {
        setSent(sentOf(data, response));
        next(4);
        return;
      }
      const list = Object.fromEntries((error.errors ?? []).map((e) => [e.field, e.message.bn]));
      if (list.password) return list;
      if (list.pin || list.email) {
        setWrong(list);
        next(1);
        return;
      }
      return { '': error.message?.bn ?? 'অ্যাকাউন্ট খোলা গেল না। আবার চেষ্টা করুন।' };
    } catch (e) {
      return errorsOf(e);
    }
  };

  if (waiting)
    return (
      <Frame title="অ্যাকাউন্ট তৈরি হয়েছে" intro="ব্র্যাকের অনুমোদন পেলে সাইন ইন করতে পারবেন।">
        {null}
      </Frame>
    );
  if (step === 4 && sent)
    return (
      <Frame title="ইমেইল দেখুন" intro={`${sent.challenge.sent_to} ঠিকানায় একটি কোড গেছে।`}>
        <CodeStep
          sent={sent}
          onSent={setSent}
          onRight={async (state) => {
            sessionStorage.removeItem(KEY);
            forgetSent('signup');
            if (state === 'waiting') return setWaiting(true);
            await enter();
            void navigate(returnTo.path, { replace: true });
          }}
          onRestart={() => {
            setSent();
            next(1);
          }}
        />
      </Frame>
    );
  if (step === 3)
    return (
      <Frame
        title="পাসওয়ার্ড দিন"
        {...(asked === 4 ? { intro: 'আগের কোডটি আর চলবে না। পাসওয়ার্ড দিলে নতুন কোড যাবে।' } : {})}
      >
        <Form key="3" send="অ্যাকাউন্ট খুলুন" onSend={open}>
          {(errors) => (
            <>
              <input
                className="vh"
                name="username"
                autoComplete="username"
                defaultValue={draft.email}
                readOnly
                tabIndex={-1}
                aria-hidden="true"
              />
              <Field
                label="নতুন পাসওয়ার্ড"
                name="password"
                reveal
                autoComplete="new-password"
                hint={`অন্তত ${toBnDigits(String(least))} অক্ষর। কয়েকটি শব্দ মিলিয়ে লিখলে মনে রাখা সহজ।`}
                error={errors.password}
              />
            </>
          )}
        </Form>
      </Frame>
    );
  if (step === 2) {
    const upazilas = options?.districts.find((d) => d.id === district)?.upazilas ?? [];
    return (
      <Frame title="কোথায় কাজ করেন">
        <Form key="2" send="এগিয়ে যান" onSend={where}>
          {(errors) => (
            <>
              <Field
                label="কর্মসূচি বা বিভাগ (না লিখলেও চলে)"
                name="programme"
                maxLength={80}
                defaultValue={draft.programme}
              />
              <SelectField
                label="কর্মস্থলের জেলা"
                name="posting_district_id"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                error={errors.posting_district_id}
              >
                <option value="">জেলা বেছে নিন</option>
                {options?.districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </SelectField>
              <SelectField
                key={district}
                label="উপজেলা (থাকলে)"
                name="posting_upazila_id"
                defaultValue={draft.posting_upazila_id}
              >
                <option value="">জেলা বা প্রধান কার্যালয়</option>
                {upazilas.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </SelectField>
            </>
          )}
        </Form>
      </Frame>
    );
  }
  return (
    <Frame title="নতুন অ্যাকাউন্ট">
      <Form key="1" send="এগিয়ে যান" onSend={who}>
        {(errors) => (
          <>
            <Field
              label="নাম"
              name="name"
              autoComplete="name"
              defaultValue={draft.name}
              error={errors.name}
            />
            <Field
              label="ব্র্যাক পিন"
              name="pin"
              inputMode="numeric"
              autoComplete="off"
              defaultValue={draft.pin}
              error={errors.pin ?? wrong.pin}
            />
            <Field
              label="অফিসের ইমেইল"
              name="email"
              type="email"
              autoComplete="email"
              hint="এখানে একটি কোড যাবে।"
              defaultValue={draft.email}
              error={errors.email ?? wrong.email}
            />
          </>
        )}
      </Form>
    </Frame>
  );
}
