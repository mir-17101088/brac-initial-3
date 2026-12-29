// Form controls: the label above, the error beside the field, 48 px high. The inputs keep their own
// value (read with FormData on sending), so password managers work and typing never re-renders.
import { useId, useState, type ComponentPropsWithRef, type FormEvent, type ReactNode } from 'react';
import styles from './form.module.css';

interface Around {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
}

export function Field({
  label,
  hint,
  error,
  reveal = false,
  ...input
}: Around & { reveal?: boolean } & Omit<ComponentPropsWithRef<'input'>, 'className'>) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.row}>
        <input
          {...input}
          id={id}
          type={reveal ? (shown ? 'text' : 'password') : input.type}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-n`}
        />
        {reveal ? (
          <button type="button" aria-pressed={shown} onClick={() => setShown((s) => !s)}>
            {shown ? 'লুকান' : 'দেখুন'}
          </button>
        ) : null}
      </div>
      <p id={`${id}-n`} className={error ? styles.error : styles.hint}>
        {error ?? hint}
      </p>
    </div>
  );
}

export function SelectField({
  label,
  hint,
  error,
  children,
  ...select
}: Around & Omit<ComponentPropsWithRef<'select'>, 'className'>) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <select
        {...select}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-n`}
      >
        {children}
      </select>
      <p id={`${id}-n`} className={error ? styles.error : styles.hint}>
        {error ?? hint}
      </p>
    </div>
  );
}

export function AreaField({
  label,
  hint,
  error,
  ...area
}: Around & Omit<ComponentPropsWithRef<'textarea'>, 'className'>) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <textarea
        {...area}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-n`}
      />
      <p id={`${id}-n`} className={error ? styles.error : styles.hint}>
        {error ?? hint}
      </p>
    </div>
  );
}

export type Errors = Record<string, string | undefined>;

/** `onSend` gets the values as typed and returns errors by field name; '' is about the whole form. */
export function Form({
  send,
  onSend,
  children,
}: {
  send: string;
  onSend: (values: Record<string, string>) => Promise<Errors | void> | Errors | void;
  children: (errors: Errors) => ReactNode;
}) {
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const values: Record<string, string> = {};
    new FormData(form).forEach((v, k) => {
      if (typeof v === 'string') values[k] = v;
    });
    setBusy(true);
    const found = (await onSend(values)) ?? {};
    setBusy(false);
    setErrors(found);
    const first = Object.keys(found).find((k) => k && found[k]);
    if (first) form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };
  return (
    <form className={styles.form} noValidate onSubmit={(e) => void submit(e)}>
      {children(errors)}
      <p role="alert" className={styles.error}>
        {errors['']}
      </p>
      <button type="submit" className={styles.send} aria-disabled={busy}>
        {busy ? 'একটু অপেক্ষা করুন' : send}
      </button>
    </form>
  );
}
