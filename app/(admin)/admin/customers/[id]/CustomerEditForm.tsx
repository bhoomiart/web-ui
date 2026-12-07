'use client';

/**
 * CustomerEditForm — inline editable panel for admin to update customer details.
 * Calls PATCH /api/admin/customers/[id] on the server.
 */
import React from 'react';

interface Props {
  customerId: string;
  initialFullName: string | null;
  initialWhatsapp: string | null;
}

const inputClass =
  'w-full px-[var(--spacing-3)] py-[var(--spacing-2)] rounded-[var(--radius-md)] border border-[var(--color-earth-200)] bg-white text-sm text-[var(--color-earth-900)] focus:outline-none focus:border-[var(--color-brand-primary)] focus:ring-2 focus:ring-[var(--color-brand-primary)]/20';
const inputErrClass =
  'w-full px-[var(--spacing-3)] py-[var(--spacing-2)] rounded-[var(--radius-md)] border border-[var(--color-error)] bg-white text-sm text-[var(--color-earth-900)] focus:outline-none focus:border-[var(--color-error)] focus:ring-2 focus:ring-[var(--color-error)]/20';

export function CustomerEditForm({ customerId, initialFullName, initialWhatsapp }: Props) {
  const [editing, setEditing] = React.useState(false);
  const [fullName, setFullName] = React.useState(initialFullName ?? '');
  const [whatsapp, setWhatsapp] = React.useState(initialWhatsapp ?? '');
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{
    ok: boolean;
    text: string;
    field?: string;
  } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setMessage(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/customers/${customerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: fullName, whatsapp_number: whatsapp }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        field?: string;
        profile?: { full_name: string; whatsapp_number: string };
      };
      if (!res.ok || !data.profile) {
        setMessage({ ok: false, text: data.error ?? 'Could not save.', field: data.field });
        return;
      }
      setFullName(data.profile.full_name);
      setWhatsapp(data.profile.whatsapp_number);
      setMessage({ ok: true, text: 'Details updated.' });
      setEditing(false);
    } catch {
      setMessage({ ok: false, text: 'Network error. Please try again.' });
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setFullName(initialFullName ?? '');
    setWhatsapp(initialWhatsapp ?? '');
    setMessage(null);
    setEditing(false);
  }

  const fieldErr = (f: string) =>
    message && !message.ok && message.field === f ? message.text : null;

  return (
    <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-5)]">
      <div className="flex items-center justify-between mb-[var(--spacing-4)]">
        <h3 className="heading-6">Profile</h3>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setMessage(null);
              setEditing(true);
            }}
            className="text-xs font-semibold text-[var(--color-brand-primary)] hover:underline"
          >
            Edit
          </button>
        )}
      </div>

      {/* Avatar */}
      <div className="flex justify-center mb-[var(--spacing-4)]">
        <span className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-[var(--color-earth-100)] text-[var(--color-earth-600)] text-2xl font-bold">
          {(fullName || '?').charAt(0).toUpperCase()}
        </span>
      </div>

      {editing ? (
        <form onSubmit={save} noValidate className="flex flex-col gap-[var(--spacing-3)]">
          {/* Full name */}
          <div>
            <label className="block text-xs font-semibold text-[var(--color-earth-500)] uppercase tracking-wide mb-1">
              Name
            </label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="off"
              className={fieldErr('full_name') ? inputErrClass : inputClass}
            />
            {fieldErr('full_name') && (
              <p className="mt-0.5 text-xs text-[var(--color-error)]">{fieldErr('full_name')}</p>
            )}
          </div>

          {/* WhatsApp */}
          <div>
            <label className="block text-xs font-semibold text-[var(--color-earth-500)] uppercase tracking-wide mb-1">
              WhatsApp number
            </label>
            <input
              type="tel"
              inputMode="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="+91 98765 43210"
              className={fieldErr('whatsapp_number') ? inputErrClass : inputClass}
            />
            {fieldErr('whatsapp_number') && (
              <p className="mt-0.5 text-xs text-[var(--color-error)]">
                {fieldErr('whatsapp_number')}
              </p>
            )}
          </div>

          {/* Form-level error */}
          {message && !message.ok && !message.field && (
            <p role="alert" className="text-xs text-[var(--color-error)]">
              {message.text}
            </p>
          )}

          <div className="flex gap-[var(--spacing-2)] pt-[var(--spacing-1)]">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-9 rounded-[var(--radius-md)] bg-[var(--color-brand-primary)] text-white text-sm font-semibold hover:bg-[var(--color-earth-700)] disabled:opacity-60 transition-colors"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              onClick={cancel}
              disabled={saving}
              className="flex-1 h-9 rounded-[var(--radius-md)] border border-[var(--color-earth-200)] text-sm font-semibold text-[var(--color-earth-700)] hover:bg-[var(--color-earth-50)] disabled:opacity-60 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <dl className="flex flex-col gap-[var(--spacing-3)] text-sm">
          <InfoRow label="Name" value={fullName || '—'} />
          <InfoRow
            label="WhatsApp"
            value={whatsapp || '—'}
            href={whatsapp ? `https://wa.me/${whatsapp.replace(/\D/g, '')}` : undefined}
          />
        </dl>
      )}

      {!editing && message?.ok && (
        <p className="mt-[var(--spacing-3)] text-xs text-[var(--color-success)]">{message.text}</p>
      )}
    </div>
  );
}

function InfoRow({ label, value, href }: { label: string; value: string; href?: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-[var(--color-earth-500)] uppercase tracking-wide mb-0.5">
        {label}
      </dt>
      <dd className="text-[var(--color-earth-800)] break-all">
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--color-forest-500)] font-semibold hover:underline"
          >
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}
