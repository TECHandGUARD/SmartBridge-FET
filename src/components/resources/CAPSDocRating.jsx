import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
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

  const fetchRatings = useCallback(async () => {
    if (!docId || !userId) return;

    setLoading(true);
    setReady(false);
    setError(null);
    setSummary({ count: 0, average: 0, mine: null });
    setSelected(0); setComment('');

    try {
      const { data, error: queryError } = await supabase.rpc('resource_rating_summary', { p_resource_id: docId });
      if (queryError) throw queryError;
      setSummary(data || { count: 0, average: 0, mine: null });
      setSelected(Number(data?.mine?.rating || 0));
      setComment(data?.mine?.comment || '');
      setReady(true);
    } catch (err) {
      console.error('Error fetching ratings:', err);
      setError('Failed to load ratings');
      toast.error('Failed to load ratings');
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
      const { error: saveError } = await supabase.rpc('save_resource_feedback', {
        p_resource_id: docId, p_rating: selected, p_comment: comment.trim() || null, p_update_comment: true
      });
      if (saveError) throw saveError;
      toast.success('Feedback saved — thank you!');
      // Refresh ratings
      await fetchRatings();

      // Notify parent if callback provided
      if (onRatingUpdate) onRatingUpdate();

    } catch (err) {
      console.error('Error saving rating:', err);
      setError(err.message);
      toast.error(`Failed to save: ${err.message}`);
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
        {avgDisplay ? (
          <span className="flex items-center gap-1 font-medium text-amber-500">
            <Star className="w-3.5 h-3.5 fill-amber-400 stroke-amber-500" />
            {avgDisplay} ({ratingCount} rating{ratingCount !== 1 ? 's' : ''})
          </span>
        ) : (
          <span className="flex items-center gap-1">
            <Star className="w-3.5 h-3.5" /> No ratings yet
          </span>
        )}
        <MessageSquare className="w-3.5 h-3.5 ml-1" />
        {showPanel ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span className="ml-auto text-[10px] text-muted-foreground">
          {showPanel ? 'Hide' : 'Rate & review'}
        </span>
      </button>

      {showPanel && (
        <div className="mt-3 space-y-3">
          {/* Error Display */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2">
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
                    disabled={submitting}
                    className="p-0.5 transition-transform hover:scale-110 focus:outline-none"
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
              disabled={submitting}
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
