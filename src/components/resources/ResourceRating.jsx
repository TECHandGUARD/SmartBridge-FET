import { CheckCircle } from 'lucide-react';
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { Star, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
const STARS = [1, 2, 3, 4, 5];
export default function ResourceRating(props) {
  return <ResourceRatingForm key={`${props.resource?.id || ''}:${props.user?.id || ''}`} {...props} />;
}
function ResourceRatingForm({ resource, user, onRatingUpdate = undefined }) {
  const [myRating, setMyRating] = useState(0);
  const [avgRating, setAvgRating] = useState(0);
  const [totalRatings, setTotalRatings] = useState(0);
  const [hover, setHover] = useState(0);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const fetchRatings = useCallback(async () => {
    if (!resource?.id || !user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setMyRating(0); setAvgRating(0); setTotalRatings(0);
    try {
      const { data, error } = await supabase.rpc('resource_rating_summary', { p_resource_id: resource.id });
      if (error) throw error;
      setTotalRatings(Number(data?.count || 0));
      setAvgRating(Number(data?.average || 0));
      setMyRating(Number(data?.mine?.rating || 0));
    } catch (err) {
      console.error('Error fetching ratings:', err);
      toast.error('Failed to load ratings');
    } finally {
      setLoading(false);
    }
  }, [resource?.id, user?.id]);
  useEffect(() => {
    fetchRatings();
  }, [fetchRatings]);
  const rate = async val => {
    if (!user?.id) {
      toast.error('Sign in to rate resources.');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.rpc('save_resource_feedback', {
        p_resource_id: resource.id, p_rating: val, p_update_comment: false
      });
      if (error) throw error;
      toast.success('Rating saved!');
      setMyRating(val);
      await fetchRatings();
      if (onRatingUpdate) onRatingUpdate();
    } catch (err) {
      console.error('Error saving rating:', err);
      toast.error(`Failed to save: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };
  const avgDisplay = avgRating > 0 ? avgRating.toFixed(1) : '0.0';
  if (loading) {
    return <div className="flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
        <span className="text-xs text-muted-foreground">Loading ratings...</span>
      </div>;
  }
  return <div className="flex items-center gap-2">
      <div className="flex">
        {STARS.map(i => <button key={i} onClick={() => rate(i)} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(0)} disabled={saving} className="p-0.5 transition-transform hover:scale-110 focus:outline-none" aria-label={`Rate ${i} stars`}>
            <Star className={`w-4 h-4 ${(hover || myRating) >= i ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground'}`} />
          </button>)}
      </div>

      {saving && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />}

      {totalRatings > 0 && <span className="text-xs text-muted-foreground">
          {avgDisplay} ({totalRatings})
        </span>}

      {myRating > 0 && !saving && <span className="text-[10px] text-green-600 flex items-center gap-0.5">
          <CheckCircle className="w-3 h-3" /> Rated
        </span>}
    </div>;
}
