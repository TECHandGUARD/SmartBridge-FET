import { useState } from 'react';
import useParentLinks from '@/hooks/useParentLinks';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

// Shared by the parent dashboard, reports and the learner's consent screen.
export default function ParentChildLink({user}) {
  if(!user?.id||!['student','parent'].includes(user.role))return null;
  return <ScopedParentChildLink key={user.id+':'+user.role} user={user}/>;
}
function ScopedParentChildLink({ user }) {
  const [email, setEmail] = useState('');
  const { links, loading, error, refresh, request, respond, busy } = useParentLinks(user);
  const parent = user?.role === 'parent';
  const act = async (id, decision) => {
    try { await respond(id, decision); toast.success(decision === 'approved' ? 'Report access approved.' : 'Report access removed.'); }
    catch (failure) { toast.error(failure.message); }
  };
  const invite = async event => {
    event.preventDefault();
    try { await request(email.trim()); setEmail(''); toast.success('If the learner account is eligible, the request will appear on their dashboard.'); }
    catch (failure) { toast.error(failure.message); }
  };
  return <Card className="mb-4 min-w-0 p-[8px] sm:p-6">
    <CardHeader className="min-w-0 px-[8px] pt-[12px] sm:px-6"><CardTitle className="text-base min-w-0 [overflow-wrap:anywhere]">{parent ? 'Learner report access' : 'Parent report requests'}</CardTitle></CardHeader>
    <CardContent className="space-y-3 min-w-0 px-[8px] sm:px-6">
      <p className="text-sm text-muted-foreground">The learner must approve access to study progress, quiz results and booking reports. Either person can remove access. Removing access stops future report access; an already downloaded copy cannot be recalled.</p>
      {parent && <form onSubmit={invite} className="space-y-2">
        <Label htmlFor="link-learner-email">Learner's email</Label>
        <Input id="link-learner-email" type="email" required value={email} onChange={event => setEmail(event.target.value)} />
        <Button className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]" type="submit" disabled={busy || loading || !!error || !email.trim()}>Request report access</Button>
      </form>}
      {loading && <p>Loading requests…</p>}
      {error && <div role="alert">Requests could not load. <Button className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]" variant="outline" disabled={busy||loading} onClick={() => refresh()}>Retry</Button></div>}
      {!loading && !error && links.length === 0 && <p className="text-sm">No report requests.</p>}
      {links.map(link => <div key={link.id} className="border rounded-lg p-3 space-y-2">
        <p>{parent ? link.student_email : link.parent_email} <Badge variant="outline">{link.status}</Badge></p>
        {!parent && link.status === 'pending' && <Button className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]" disabled={busy || loading || !!error} onClick={() => act(link.id, 'approved')}>Approve report access</Button>}
        {link.status !== 'revoked' && <Button className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]" variant="outline" disabled={busy || loading || !!error} onClick={() => act(link.id, 'revoked')}>{link.status === 'pending' ? 'Decline request' : 'Remove report access'}</Button>}
      </div>)}
    </CardContent>
  </Card>;
}
