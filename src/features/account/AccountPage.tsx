// /account: who I am here, how the app looks, my password, what I keep on this phone, sign-out. A
// guest gets the look, the phone and the way to sign in.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { atlasQueries, isApiError, useApiClient, useMyDistrict } from '../../api/index.ts';
import { useAuth, useAuthState } from '../../auth/index.ts';
import { toBnDigits } from '../../lib/format/index.ts';
import { PATHS } from '../../lib/paths/index.ts';
import {
  setDataSaver,
  setTheme,
  useDataSaver,
  useThemePref,
  type ThemePref,
} from '../../lib/prefs/index.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Coming } from '../../ui/kit/Coming.tsx';
import { Fold } from '../../ui/kit/Fold.tsx';
import { Field, Form, SelectField, type Errors } from '../../ui/kit/form.tsx';
import { Segments } from '../../ui/kit/Choice.tsx';
import { Switch } from '../../ui/kit/Switch.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import { toast } from '../../ui/kit/Toast.tsx';
import { PhoneData } from './PhoneData.tsx';

const LOOKS: { id: ThemePref; label: string }[] = [
  { id: 'light', label: 'দিন' },
  { id: 'dark', label: 'রাত' },
  { id: 'system', label: 'ফোনের মতো' },
];
const wrong = (e: unknown): Errors =>
  isApiError(e) && e.fields.length
    ? Object.fromEntries(e.fields.map((f) => [f.field, f.message.bn ?? undefined]))
    : { '': 'বদলানো গেল না। আবার চেষ্টা করুন।' };

export function AccountPage() {
  const auth = useAuth();
  const api = useApiClient();
  const cache = useQueryClient();
  const guest = useAuthState().status === 'signed-out';
  const look = useThemePref();
  const lite = useDataSaver();
  const home = useMyDistrict();
  const {
    data: me,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['account', 'profile'],
    queryFn: () => api.get('/account/profile'),
    enabled: !guest,
  });
  const { data: options } = useQuery({
    queryKey: ['account', 'options'],
    queryFn: () => api.get('/account/options'),
    enabled: !guest,
  });
  const { data: board } = useQuery({ ...atlasQueries.board(api), enabled: !guest });
  const [district, setDistrict] = useState<string>();
  const at = district ?? me?.posting_district_id ?? '';
  const upazilas = options?.districts.find((d) => d.id === at)?.upazilas ?? [];

  const saveWork = async (v: Record<string, string>): Promise<Errors | void> => {
    if (!v.posting_district_id) return { posting_district_id: 'জেলা বেছে নিন' };
    try {
      const next = await api.patch('/account/profile', {
        body: {
          programme: v.programme?.trim() || null,
          posting_district_id: v.posting_district_id,
          posting_upazila_id: v.posting_upazila_id || null,
        },
      });
      cache.setQueryData(['account', 'profile'], next);
      void cache.invalidateQueries({ queryKey: ['me'] });
      toast('রাখা হয়েছে');
    } catch (e) {
      return wrong(e);
    }
  };
  const savePassword = async (v: Record<string, string>): Promise<Errors | void> => {
    try {
      await api.put('/account/password', {
        body: { current_password: v.current_password ?? '', new_password: v.new_password ?? '' },
      });
      toast('পাসওয়ার্ড বদলানো হয়েছে');
    } catch (e) {
      return wrong(e);
    }
  };

  return (
    <div className="cards">
      <section className="card">
        <Title>{guest ? 'অ্যাকাউন্ট' : (me?.name ?? 'অ্যাকাউন্ট')}</Title>
        {guest ? (
          <>
            <p>সাইন ইন করলে আপনার ঘোরা জেলা আর খেলার পয়েন্ট থেকে যায়।</p>
            <Button kind="main" wide to={PATHS.signin}>
              সাইন ইন
            </Button>
          </>
        ) : me ? (
          <p>
            পিন {toBnDigits(me.pin)}
            {home ? `, ${home.name}` : ''}
            {me.email ? (
              <>
                <br />
                <span lang="en">{me.email}</span>
              </>
            ) : null}
          </p>
        ) : (
          <Coming
            what="আপনার তথ্য"
            why="নাম, পিন আর কর্মস্থল ফোনে রাখা হয় না। ইন্টারনেট এলে দেখা যাবে।"
            failed={isError}
            again={() => void refetch()}
          />
        )}
        {me && me.editable.length > 0 ? (
          <Fold title="কর্মস্থল বা কর্মসূচি বদলান">
            <Form send="রাখুন" onSend={saveWork}>
              {(errors) => (
                <>
                  <Field
                    label="কর্মসূচি বা বিভাগ"
                    name="programme"
                    maxLength={80}
                    defaultValue={me.programme ?? ''}
                  />
                  <SelectField
                    label="কর্মস্থলের জেলা"
                    name="posting_district_id"
                    value={at}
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
                    key={at + String(upazilas.length)}
                    label="উপজেলা (থাকলে)"
                    name="posting_upazila_id"
                    defaultValue={me.posting_upazila_id ?? ''}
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
          </Fold>
        ) : null}
        {me?.has_password ? (
          <Fold title="পাসওয়ার্ড বদলান">
            <Form send="পাসওয়ার্ড বদলান" onSend={savePassword}>
              {(errors) => (
                <>
                  <Field
                    label="এখনকার পাসওয়ার্ড"
                    name="current_password"
                    reveal
                    autoComplete="current-password"
                    error={errors.current_password}
                  />
                  <Field
                    label="নতুন পাসওয়ার্ড"
                    name="new_password"
                    reveal
                    autoComplete="new-password"
                    hint="অন্তত ১০ অক্ষর।"
                    error={errors.new_password}
                  />
                </>
              )}
            </Form>
          </Fold>
        ) : null}
      </section>
      <section className="card">
        <h2>অ্যাপ কেমন দেখাবে</h2>
        <Segments label="রং" options={LOOKS} value={look} onChange={setTheme} />
        <Switch on={lite} onChange={setDataSaver}>
          ডেটা বাঁচান
        </Switch>
        {guest || !board ? null : (
          <Switch
            on={board.hidden}
            onChange={(hidden) =>
              void api
                .put('/game/board', { body: { hidden } })
                .then((b) => cache.setQueryData(atlasQueries.board(api).queryKey, b))
                .catch(() => toast('বদলানো গেল না। আবার চেষ্টা করুন।'))
            }
          >
            সাপ্তাহিক তালিকায় আমার নাম গোপন রাখুন
          </Switch>
        )}
      </section>
      <PhoneData guest={guest} />
      {guest ? null : (
        <Button kind="plain" wide onClick={() => void auth.logout()}>
          সাইন আউট
        </Button>
      )}
    </div>
  );
}
