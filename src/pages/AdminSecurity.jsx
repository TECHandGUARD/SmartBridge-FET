import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/lib/AuthContext';

const codePattern = /^\d{6}$/;
function result(response) {
  if (response.error) throw response.error;
  return response.data;
}

// Secrets and codes exist only in this mounted component; never send them to analytics.
function AuthenticatorSetup({ accountId }) {
  const [snapshot, setSnapshot] = useState(null);
  const [pending, setPending] = useState(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [selected, setSelected] = useState('');
  const [checkedFactor, setCheckedFactor] = useState('');
  const [remove, setRemove] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const active = useRef(false);
  const running = useRef(false);

  const read = useCallback(async () => {
    if (!active.current) throw new Error('Page closed');
    const identity = result(await supabase.auth.getUser());
    if (!active.current || identity.user?.id !== accountId) throw new Error('Session changed');
    const factors = result(await supabase.auth.mfa.listFactors());
    const assurance = result(await supabase.auth.mfa.getAuthenticatorAssuranceLevel());
    if (!active.current) throw new Error('Page closed');
    return { factors: factors.all.filter(f => f.factor_type === 'totp'), level: assurance.currentLevel };
  }, [accountId]);
  const run = useCallback(async (action, failMessage) => {
    if (running.current) return;
    running.current = true; setBusy(true); setError(''); setNotice('');
    try { await action(); }
    catch { if (active.current) setError(failMessage); }
    finally { running.current = false; if (active.current) setBusy(false); }
  }, []);
  const refresh = useCallback(() => run(async () => {
    const next = await read(); if (active.current) setSnapshot(next);
  }, 'Could not check your authenticators. Retry before making changes.'), [read, run]);
  useEffect(() => {
    active.current = true;
    refresh();
    return () => { active.current = false; };
  }, [refresh]);

  const factors = snapshot?.factors || [];
  const verified = factors.filter(f => f.status === 'verified');
  const incomplete = factors.filter(f => f.status !== 'verified' && f.id !== pending?.id);
  const canEnroll = !!snapshot && (!verified.length || snapshot.level === 'aal2') && !pending;

  const enroll = () => run(async () => {
    const now = await read();
    if (now.factors.some(f => f.status === 'verified') && now.level !== 'aal2') throw new Error('Verify first');
    const setup = result(await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: name.trim() }));
    const qr = setup.totp.qr_code;
    // Only an inline image supplied by Auth; never load an external QR service.
    if (typeof qr !== 'string' || !qr.startsWith('data:image/svg+xml')) throw new Error('Invalid QR');
    if (active.current) { setPending({ id: setup.id, qr, secret: setup.totp.secret }); setCode(''); setName(''); setRemove(''); }
  }, 'Could not start setup. Refresh the list before retrying.');

  const verify = (factorId) => run(async () => {
    await read();
    try { result(await supabase.auth.mfa.challengeAndVerify({ factorId, code })); }
    finally { if (active.current) setCode(''); }
    if (active.current) { setPending(null); setSelected(''); }
    const next = await read();
    if (next.level !== 'aal2' || !next.factors.some(f => f.id === factorId && f.status === 'verified')) throw new Error('Verification not confirmed');
    if (active.current) {
      setSnapshot(next); setPending(null); setCode(''); setSelected(''); setRemove('');
      setCheckedFactor(factorId); setNotice(`${next.factors.find(f => f.id === factorId)?.friendly_name || 'Authenticator'} verified for this session.`);
    }
  }, 'Could not verify the code. Check your device time and enter a fresh six-digit code.');

  const discard = (factorId) => run(async () => {
    const now = await read();
    const factor = now.factors.find(f => f.id === factorId);
    if (!factor || factor.status === 'verified') throw new Error('Not incomplete');
    result(await supabase.auth.mfa.unenroll({ factorId }));
    if (active.current) { setPending(null); setCode(''); setRemove(''); }
    const next = await read();
    if (active.current) { setSnapshot(next); setNotice('Incomplete setup removed.'); }
  }, 'Could not discard setup. Refresh before retrying.');

  const removeVerified = (factorId) => run(async () => {
    const now = await read();
    const current = now.factors.filter(f => f.status === 'verified');
    // Deliberately require a different tested factor in this tab; never offer last-factor removal.
    if (now.level !== 'aal2' || current.length < 2 || checkedFactor === factorId ||
        !current.some(f => f.id === checkedFactor) || !current.some(f => f.id === factorId)) throw new Error('Backup required');
    result(await supabase.auth.mfa.unenroll({ factorId }));
    const next = await read();
    if (active.current) { setSnapshot(next); setRemove(''); setCheckedFactor(''); setNotice('Authenticator removed. Verify your remaining device and set up a replacement.'); }
  }, 'Could not remove this authenticator. Check your backup and refresh before retrying.');

  const codeField = <div className="space-y-2">
    <label htmlFor="authenticator-code" className="text-sm font-medium">Six-digit authenticator code</label>
    <Input id="authenticator-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
      inputMode="numeric" autoComplete="one-time-code" maxLength={6} disabled={busy} />
  </div>;

  return <div className="space-y-4">
    <Card><CardHeader><CardTitle>Current session</CardTitle></CardHeader><CardContent className="space-y-3">
      <p>{snapshot ? (snapshot.level === 'aal2' ? 'Second factor verified' : 'Signed in. SmartBridge authenticator not yet verified for this session.') : 'Authenticator status unavailable'}</p>
      <p className="text-sm text-muted-foreground">{verified.length} verified authenticator{verified.length === 1 ? '' : 's'} on this account. Before mandatory enforcement, use two independent devices and test both after signing in again.</p>
      <Button variant="outline" onClick={refresh} disabled={busy || !!pending}>Refresh status</Button>
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </CardContent></Card>
    {verified.length > 0 && !pending && <Card><CardHeader><CardTitle>Verify an existing authenticator</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <label htmlFor="existing-factor" className="text-sm font-medium">Authenticator</label>
        <select className="w-full rounded-md border bg-background p-2" id="existing-factor" value={selected} disabled={busy}
          onChange={e => { setSelected(e.target.value); setCode(''); setRemove(''); }}>
          <option value="">Choose your device</option>
          {verified.map(f => <option key={f.id} value={f.id}>{f.friendly_name || 'Authenticator'}</option>)}
        </select>
        {codeField}
        <Button onClick={() => verify(selected)} disabled={busy || !selected || !codePattern.test(code)}>Verify this device</Button>
        <ul className="space-y-2">
          {verified.map(f => <li key={f.id} className="rounded-md border p-3">
            <p className="break-words text-sm">{f.friendly_name || 'Authenticator'}</p>
            {verified.length > 1 && snapshot.level === 'aal2' && checkedFactor && checkedFactor !== f.id &&
              (remove === f.id ? <div className="mt-2 space-y-2">
                <p className="text-sm">Remove only if you can still use your other device.</p>
                <Button variant="destructive" size="sm" onClick={() => removeVerified(f.id)} disabled={busy}>Confirm remove device</Button>{' '}
                <Button variant="outline" size="sm" onClick={() => setRemove('')} disabled={busy}>Keep device</Button>
              </div> : <Button className="mt-2" variant="outline" size="sm" onClick={() => setRemove(f.id)} disabled={busy}>Remove this device</Button>)}
          </li>)}
        </ul>
      </CardContent></Card>}
    <Card><CardHeader><CardTitle>Add an authenticator</CardTitle></CardHeader><CardContent className="space-y-3">
      {!pending && <>
        <p className="text-sm text-muted-foreground">Use an authenticator app, preferably on a separate device for your backup. Never share setup keys, QR codes or one-time codes.</p>
        {verified.length > 0 && snapshot?.level !== 'aal2' && <p className="text-sm">Verify an existing device above first.</p>}
        <label htmlFor="device-name" className="text-sm font-medium">Device nickname</label>
        <Input id="device-name" value={name} onChange={e => setName(e.target.value)} maxLength={40} disabled={busy || !canEnroll} placeholder="Primary phone or backup device" />
        <Button onClick={enroll} disabled={!canEnroll || !name.trim() || busy}>Start setup</Button>
      </>}
      {pending && <>
        <p>Scan this code privately, or enter the setup key in your authenticator app. It is shown only during setup.</p>
        <img className="h-44 w-44 max-w-full rounded-md bg-white p-2" alt="Private authenticator setup QR code" src={pending.qr} />
        <details className="rounded-md border p-2"><summary className="cursor-pointer text-sm">Enter setup key manually</summary><code className="break-all text-sm">{pending.secret}</code></details>
        {codeField}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => verify(pending.id)} disabled={busy || !codePattern.test(code)}>Confirm setup</Button>
          <Button variant="outline" onClick={() => discard(pending.id)} disabled={busy}>Cancel setup</Button>
        </div>
      </>}
      {incomplete.map(f => <div key={f.id} className="flex flex-wrap items-center gap-2 border-t pt-2">
        <span className="text-sm">Incomplete setup: {f.friendly_name || 'Authenticator'}</span>
        <Button variant="outline" size="sm" onClick={() => discard(f.id)} disabled={busy || !!pending}>Discard incomplete setup</Button>
      </div>)}
    </CardContent></Card>
  </div>;
}

export default function AdminSecurity() {
  const { user, signOut } = useAuth();
  const [enforcement, setEnforcement] = useState(null);
  useEffect(() => { let alive = true; Promise.resolve(supabase.rpc('admin_assurance_status')).then(({data,error}) => { if (alive && !error && typeof data?.required === 'boolean') setEnforcement(data.required); }).catch(() => {}); return () => { alive = false; }; }, [user?.id]);
  return <main className="mx-auto max-w-3xl space-y-4 px-4 py-6 sm:py-10">
    <div className="flex flex-wrap items-center justify-between gap-2"><Link to="/admin" className="text-sm font-semibold text-primary underline">Back to admin workspace</Link><Button variant="outline" size="sm" onClick={signOut}>Sign out</Button></div>
    <div className="space-y-2">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><ShieldCheck aria-hidden="true" /> Administrator security</h1>
      <p className="text-muted-foreground">Authenticator setup and verification</p>
    </div>
    <div className="rounded-lg border border-amber-500/50 p-4 text-sm">
      <strong>{enforcement === true ? 'Second factor required.' : enforcement === false ? 'Setup only.' : 'Security status unavailable.'}</strong> {enforcement === true ? 'Verify a registered authenticator before accessing the admin workspace.' : enforcement === false ? 'Admin enforcement is not enabled yet. Google sign-in will not automatically ask for your SmartBridge code while enforcement is off.' : 'Return to the workspace only after the security check succeeds.'} Keep two independent devices and confirm each works from a fresh sign-in. Contact the account owner if both are lost; there is no recovery-code or password-only bypass promised here.
    </div>
    {user?.id && <AuthenticatorSetup key={user.id} accountId={user.id} />}
  </main>;
}
