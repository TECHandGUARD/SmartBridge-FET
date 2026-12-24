import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import {withTimeout} from '@/lib/auth-utils';
import {Link} from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Star, MessageSquare, ChevronDown, ChevronUp, Loader2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';

// ============================================================
// Configuration (Soft-coded for admin control)
// ============================================================

const STARS = [1, 2, 3, 4, 5];

// ============================================================
// Main Component
// ============================================================

export default function CAPSDocRating(props) {
  return <PrivateRatingForm key={`${props.docId || ''}:${props.user?.id || ''}`} {...props} />;
}
function PrivateRatingForm({ docId, user, onRatingUpdate = undefined }) {
  const [summary, setSummary] = useState({ count: 0, average: 0, mine: null });
  const [showPanel, setShowPanel] = useState(false);
  const [hovered, setHovered] = useState(0);
  const [selected, setSelected] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);

  const userId = user?.id;
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);

  const fetchRatings = useCallback(async () => {
    if (!docId || !userId) return;

    setLoading(true);
    setReady(false);
    setError(null);
    setSummary({ count: 0, average: 0, mine: null });
    setSelected(0); setComment('');

    try {
      const { data, error: queryError } = await withTimeout(supabase.rpc('resource_rating_summary', { p_resource_id: docId }),10000);
      if(queryError||!data||!Number.isSafeInteger(Number(data.count))||Number(data.count)<0||data.count===null||!Number.isFinite(Number(data.average))||data.average===null||Number(data.average)<0||Number(data.average)>5||(Number(data.count)===0?Number(data.average)!==0:Number(data.average)<1))throw new Error('Feedback unavailable');
      setSummary(data);
      setSelected(Number(data?.mine?.rating || 0));
      setComment(data?.mine?.comment || '');
      setReady(true);
    } catch (err) {
      setError('Feedback could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [docId, userId]);

  useEffect(() => {
    if (showPanel) fetchRatings();
  }, [showPanel, fetchRatings]);

  const avgRating = Number(summary.average || 0);
  const ratingCount = Number(summary.count || 0);
  const avgDisplay = avgRating > 0 ? avgRating.toFixed(1) : null;

  const handleSubmit = async () => {
    if (!userId) {
      toast.error('Please log in to rate documents.');
      return;
    }

    if (!ready || !selected) {
      toast.error('Please select a star rating.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const {data,error:saveError}=await withTimeout(supabase.rpc('save_resource_feedback', {
        p_resource_id: docId, p_rating: selected, p_comment: comment.trim() || null, p_update_comment: true
      }),10000);
      if(saveError||data!==true)throw new Error('Feedback confirmation unavailable');
      if(!mounted.current)return;
      toast.success('Feedback saved — thank you!');
      // Refresh ratings
      await fetchRatings();

      // Notify parent if callback provided
      if (onRatingUpdate) onRatingUpdate();

    } catch (err) {
      if(mounted.current)setError('Feedback could not be confirmed. Retry when connected.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-3 border-t border-border pt-3">
      {/* Toggle Button */}
      <button
        className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors w-full text-left"
        onClick={() => setShowPanel(v => !v)}
        aria-expanded={showPanel}
      >
        {ready&&avgDisplay ? (
          <span className="flex items-center gap-1 font-medium text-amber-500">
            <Star className="w-3.5 h-3.5 fill-amber-400 stroke-amber-500" />
            {avgDisplay} ({ratingCount} rating{ratingCount !== 1 ? 's' : ''})
          </span>
        ) : (
          <span className="flex items-center gap-1">
            <Star className="w-3.5 h-3.5" /> {loading?'Loading feedback…':ready?'No ratings yet':error?'Feedback unavailable':'View feedback'}
          </span>
        )}
        <MessageSquare className="w-3.5 h-3.5 ml-1" />
        {showPanel ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span className="ml-auto text-[10px] text-muted-foreground">
          {showPanel ? 'Hide' : 'Rate & review'}
        </span>
      </button>

      {showPanel&&!userId&&<p className="mt-3 text-sm"><Link className="underline text-primary" to="/login">Sign in</Link> to view and submit feedback.</p>}
      {showPanel&&userId && (
        <div className="mt-3 space-y-3">
          {/* Error Display */}
          {error && (
            <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
              <div><p className="text-xs text-red-700">{error}</p>{!ready && <Button size="sm" variant="outline" onClick={fetchRatings}>Retry loading feedback</Button>}</div>
            </div>
          )}

          {/* Rating Form */}
          <div className="bg-muted/40 rounded-xl p-3 space-y-2">
            <p className="text-xs font-semibold text-foreground">
              Rate this document
              <span className="text-muted-foreground font-normal ml-1">(private feedback to authorised administrators)</span>
            </p>

            <div className="flex items-center gap-2">
              <div className="flex gap-1">
                {STARS.map(n => (
                  <button
                    key={n}
                    onMouseEnter={() => setHovered(n)}
                    onMouseLeave={() => setHovered(0)}
                    onClick={() => setSelected(n)}
                    disabled={submitting||loading||!ready}
                    className="p-1 min-h-9 min-w-7 transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-primary"
                    aria-label={`Rate ${n} stars`}
                  >
                    <Star
                      className={`w-5 h-5 transition-colors ${
                        n <= (hovered || selected)
                          ? 'fill-amber-400 stroke-amber-500'
                          : 'fill-transparent stroke-muted-foreground'
                      }`}
                    />
                  </button>
                ))}
              </div>
              {selected > 0 && (
                <span className="text-xs text-muted-foreground">
                  {selected} star{selected !== 1 ? 's' : ''}
                </span>
              )}
            </div>

            <Textarea
              placeholder="Optional private comment — what was helpful? Do not include personal details."
              maxLength={1000}
              className="text-xs min-h-[60px] resize-none"
              value={comment}
              onChange={e => setComment(e.target.value)}
              disabled={submitting||loading||!ready}
            />

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                className="h-7 text-xs bg-primary gap-1"
                onClick={handleSubmit}
                disabled={submitting || loading || !ready || !selected || !userId}
              >
                {submitting ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                {submitting ? 'Saving...' : 'Submit Rating'}
              </Button>
              {selected > 0 && summary.mine != null && (
                <span className="text-[10px] text-muted-foreground">
                  Update your rating
                </span>
              )}
            </div>
          </div>

          {loading && <div className="flex justify-center py-2"><Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /></div>}
          <p className="text-xs text-muted-foreground">Other learners see only combined star ratings, never your name, email or written feedback.</p>
        </div>
      )}
    </div>
  );
}
