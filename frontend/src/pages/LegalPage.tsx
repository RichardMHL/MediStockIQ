import React, { useEffect } from 'react';
import { Activity, ArrowLeft } from 'lucide-react';

type LegalPageKind = 'privacy' | 'terms';

interface LegalPageProps {
  page: LegalPageKind;
}

const PageLink: React.FC<{ page: LegalPageKind; children: React.ReactNode }> = ({ page, children }) => (
  <a href={`/?page=${page}`} className="underline underline-offset-4 hover:text-teal-900">
    {children}
  </a>
);

export const LegalPage: React.FC<LegalPageProps> = ({ page }) => {
  const isPrivacy = page === 'privacy';

  useEffect(() => {
    document.title = `${isPrivacy ? 'Privacy notice' : 'Terms of use'} | MediStockIQ`;
  }, [isPrivacy]);

  return (
    <div className="min-h-screen px-4 py-8 sm:px-8">
      <header className="mx-auto flex max-w-4xl items-center justify-between border-b border-slate-300/70 pb-5">
        <a href="/" className="flex items-center gap-3 no-underline">
          <span className="flex h-9 w-9 items-center justify-center rounded-md border border-teal-800/20 text-teal-800">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-bold tracking-tight text-slate-900">MediStockIQ</span>
        </a>
        <a href="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-teal-800 no-underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to the app
        </a>
      </header>

      <main className="mx-auto my-8 max-w-4xl rounded-xl border border-white/70 bg-white/70 p-6 shadow-sm backdrop-blur-xl sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-800">MediStockIQ demonstration</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950">
          {isPrivacy ? 'Privacy notice' : 'Terms of use'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">Effective 17 October 2026</p>

        {isPrivacy ? (
          <div className="legal-copy mt-8">
            <p>
              MediStockIQ is a demonstration application for medical supply coordination. It is not approved for
              managing real patients, facilities, procurement, or clinical decisions. The records preloaded in this
              prototype are fictional.
            </p>

            <h2>Information this prototype handles</h2>
            <ul>
              <li>
                Sign-in details entered on the login form, which are sent to the application server to authenticate
                the session.
              </li>
              <li>
                A session access token saved in this browser&apos;s local storage so the app can keep you signed in.
                Signing out removes that token from this browser.
              </li>
              <li>
                Records created while using the app, such as inventory changes, requests, supplier responses, and
                activity history. The server stores these in its SQLite database.
              </li>
            </ul>

            <h2>How information is used</h2>
            <p>
              Information is used to provide sign-in, role-based screens, inventory workflows, reports, and the
              demonstration audit history. The current frontend does not include advertising or third-party
              analytics. The person or organization hosting the server may also process routine technical logs.
            </p>

            <h2>Demo accounts and sensitive information</h2>
            <p>
              Demo usernames and passwords are shown on the sign-in screen and are not private credentials. Do not
              enter real patient, staff, supplier, financial, or other confidential information. Do not reuse a
              password from another service.
            </p>

            <h2>Storage, access, and deletion</h2>
            <p>
              App records are stored by the server hosting this demonstration. Storage location, backups, retention,
              and access depend on the deployment operator. Records may remain in the database until the operator
              removes or resets them. Signing out clears only the browser session token; it does not delete server
              records. Contact the project maintainer through the channel where you received this demonstration
              for privacy questions or a data removal request.
            </p>

            <h2>Changes and scope</h2>
            <p>
              This notice describes the prototype as currently built. A deployed version may have different hosting
              services or practices. The deployment operator must review and update this notice before using the app
              with real data.
            </p>
          </div>
        ) : (
          <div className="legal-copy mt-8">
            <p>
              These terms apply to your use of the MediStockIQ demonstration application. By using it, you agree to
              these terms. If you do not agree, do not use the app.
            </p>

            <h2>Demonstration only</h2>
            <p>
              MediStockIQ is a prototype for evaluation and demonstration. It is not a production hospital,
              inventory, procurement, payment, or clinical system. Example people, facilities, suppliers, inventory,
              alerts, and transactions are fictional. Figures and recommendations are estimates based on sample
              records, not live supply information.
            </p>

            <h2>No clinical or procurement reliance</h2>
            <p>
              Do not use the application to make patient-care decisions, dispense medicines, place binding orders,
              authorize transfers, or make financial commitments. Verify information independently. Authorized
              personnel remain responsible for physical stock checks, approvals, and compliance with applicable
              procedures.
            </p>

            <h2>Acceptable use</h2>
            <ul>
              <li>Use the app only for lawful evaluation and demonstration.</li>
              <li>Do not enter real patient records, confidential business information, or production credentials.</li>
              <li>Do not attempt to access data or accounts you are not authorized to use.</li>
              <li>Do not disrupt, reverse engineer for unlawful purposes, or misuse the service.</li>
            </ul>

            <h2>Availability and data</h2>
            <p>
              The demonstration may change, reset, or stop without notice. The host makes no promise that records
              will be retained, backed up, complete, or available. Do not rely on it as the only copy of any
              information.
            </p>

            <h2>Warranty and liability</h2>
            <p>
              To the extent permitted by applicable law, the prototype is provided as is, without warranties of
              accuracy, availability, fitness for a particular purpose, or non-infringement. To the extent permitted
              by law, its authors and operators are not liable for losses arising from reliance on demonstration
              data or interruption of the prototype. Nothing in these terms limits rights or liability that cannot
              legally be excluded.
            </p>

            <h2>Privacy and updates</h2>
            <p>
              The <PageLink page="privacy">Privacy notice</PageLink> explains how the prototype handles information.
              These terms may be updated when the application or its deployment changes. The effective date above
              indicates the current version.
            </p>
          </div>
        )}
      </main>

      <footer className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 border-t border-slate-300/70 pt-4 text-sm text-slate-600">
        <span>Fictional demonstration data only. Not for operational use.</span>
        <nav aria-label="Legal">
          <PageLink page="privacy">Privacy</PageLink>
          <span className="px-2 text-slate-400" aria-hidden="true">|</span>
          <PageLink page="terms">Terms</PageLink>
        </nav>
      </footer>
    </div>
  );
};
