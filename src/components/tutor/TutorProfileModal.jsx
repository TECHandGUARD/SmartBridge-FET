import { tutorRate, rateLabel } from '@/lib/tutor-pricing';
import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Loader2, AlertCircle, Shield } from 'lucide-react';
import {
  CheckCircle, Star, GraduationCap, BookOpen, Mail,
  CalendarDays, MessageCircle, ShieldCheck, Award, Users, Sparkles, Globe, Video, User as UserIcon
} from 'lucide-react';
import { toast } from 'sonner';
import PropTypes from 'prop-types';

// ============================================================
// Configuration (Soft-coded for admin control)
// ============================================================

const appName = import.meta.env.VITE_APP_NAME || 'SmartBridge FET';

// ============================================================
// PropTypes
// ============================================================

const propTypes = {
  tutor: PropTypes.shape({
    id: PropTypes.string,
    user_email: PropTypes.string,
    full_name: PropTypes.string,
    avatar_url: PropTypes.string,
    video_url: PropTypes.string,
    bio: PropTypes.string,
    hourly_rate: PropTypes.number,
    rating: PropTypes.number,
    is_verified: PropTypes.bool,
    is_premium: PropTypes.bool,
    sace_number: PropTypes.string,
    institution: PropTypes.string,
    study_field: PropTypes.string,
    study_year: PropTypes.string,
    subjects: PropTypes.array,
    grades: PropTypes.array,
    qualifications: PropTypes.oneOfType([PropTypes.array, PropTypes.string]),
    specializations: PropTypes.oneOfType([PropTypes.array, PropTypes.string]),
    teaching_languages: PropTypes.array,
    total_reviews: PropTypes.number,
  }),
  user: PropTypes.object,
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onBook: PropTypes.func.isRequired,
  onChat: PropTypes.func.isRequired,
};

// ============================================================
// StarRating Component
// ============================================================

function StarRating({ rating }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map(i => (
        <Star
          key={i}
          className={`w-3.5 h-3.5 ${
            i <= Math.round(rating)
              ? 'fill-amber-400 text-amber-400'
              : 'text-muted-foreground/30'
          }`}
        />
      ))}
    </div>
  );
}

// ============================================================
// Helper Functions
// ============================================================

const getQualificationsArray = (qualifications) => {
  if (!qualifications) return [];
  if (Array.isArray(qualifications)) return qualifications;
  if (typeof qualifications === 'string') {
    if (qualifications.includes(',')) return qualifications.split(',').map(q => q.trim());
    return [qualifications];
  }
  return [];
};

const getSpecializationsArray = (specializations) => {
  if (!specializations) return [];
  if (Array.isArray(specializations)) return specializations;
  if (typeof specializations === 'string') {
    if (specializations.includes(',')) return specializations.split(',').map(s => s.trim());
    return [specializations];
  }
  return [];
};

// ============================================================
// Main Component
// ============================================================

export default function TutorProfileModal(props) {
  return <TutorProfileReview key={`${props.tutor?.id || ''}:${props.user?.id || ''}`} {...props} />;
}
function TutorProfileReview({ tutor, user, open, onClose, onBook, onChat }) {
  const [reviewSummary, setReviewSummary] = useState(null);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [error, setError] = useState(null);

  // ============================================================
  // Load Reviews
  // ============================================================

  const loadReviews = useCallback(async () => {
    if (!tutor?.id || !open) return;

    setLoadingReviews(true);
    setError(null);

    try {
      const { data, error: reviewsError } = await supabase.rpc('public_tutor_review_summary', { p_profile_ids: [tutor.id] });
      if (reviewsError) throw reviewsError;
      const row = data?.find(item => item.profile_id === tutor.id);
      if (!row) throw new Error('Ratings unavailable');
      setReviewSummary(row);
    } catch (err) {
      console.error('Failed to load reviews:', err);
      setError('Failed to load reviews');
      toast.error('Failed to load reviews');
    } finally {
      setLoadingReviews(false);
    }
  }, [tutor?.id, open]);

  useEffect(() => { loadReviews(); }, [loadReviews]);

  if (!tutor) return null;

  const qualificationsList = getQualificationsArray(tutor.qualifications);
  const specializationsList = getSpecializationsArray(tutor.specializations);
  const totalReviews = Number(reviewSummary?.review_count || tutor.total_reviews || 0);

  // ============================================================
  // Render
  // ============================================================

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-start justify-between pt-1">
            <div className="flex items-start gap-4 flex-1">
              {/* Avatar */}
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary font-bold text-2xl flex-shrink-0 overflow-hidden">
                {tutor.avatar_url ? (
                  <img src={tutor.avatar_url} alt={tutor.full_name} className="w-full h-full object-cover" />
                ) : (
                  <UserIcon className="w-6 h-6 text-muted-foreground" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <DialogTitle className="font-playfair text-xl truncate">
                    {tutor.full_name}
                  </DialogTitle>
                  {tutor.is_verified && (
                    tutor.sace_number ? (
                      <ShieldCheck className="w-5 h-5 text-green-600 flex-shrink-0" />
                    ) : (
                      <CheckCircle className="w-5 h-5 text-blue-600 flex-shrink-0" />
                    )
                  )}
                </div>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  {tutor.is_verified && (
                    tutor.sace_number ? (
                      <Badge className="bg-green-100 text-green-700 border-green-200 text-xs gap-1 dark:bg-green-950/30 dark:text-green-300 dark:border-green-800">
                        <ShieldCheck className="w-3 h-3" /> SACE Verified
                      </Badge>
                    ) : (
                      <Badge className="bg-blue-100 text-blue-700 border-blue-200 text-xs gap-1 dark:bg-blue-950/30 dark:text-blue-300 dark:border-blue-800">
                        <CheckCircle className="w-3 h-3" /> Admin Verified
                      </Badge>
                    )
                  )}
                  {tutor.is_premium && (
                    <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-xs gap-1 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-800">
                      <Award className="w-3 h-3" /> Premium Tutor
                    </Badge>
                  )}
                </div>
                {tutor.rating && tutor.rating > 0 && (
                  <div className="flex items-center gap-2 mt-1.5">
                    <StarRating rating={tutor.rating} />
                    <span className="text-xs text-muted-foreground">
                      {tutor.rating.toFixed(1)} ({totalReviews} review{totalReviews !== 1 ? 's' : ''})
                    </span>
                  </div>
                )}
              </div>
            </div>
            <Badge variant="outline" className="text-[9px] text-muted-foreground flex items-center gap-1 ml-2 flex-shrink-0">
              <Shield className="w-3 h-3 text-green-500" /> Secure
            </Badge>
          </div>
        </DialogHeader>

        <div className="space-y-5 mt-2">
          {/* Introduction Video */}
          {tutor.video_url && (
            <div className="bg-muted/20 rounded-xl p-3 dark:bg-muted/10">
              <h3 className="text-sm font-semibold flex items-center gap-1.5 mb-2">
                <Video className="w-4 h-4 text-primary" /> Meet {tutor.full_name?.split(' ')[0]}
              </h3>
              <video src={tutor.video_url} controls className="w-full rounded-xl border border-border" poster={tutor.avatar_url || undefined} />
              <p className="text-[10px] text-muted-foreground mt-2 text-center">
                Watch this short intro to learn about {tutor.full_name?.split(' ')[0]}'s teaching style
              </p>
            </div>
          )}

          {/* Hourly Rate */}
          {(
            <div className="flex items-center justify-between bg-primary/5 border border-primary/15 rounded-xl px-4 py-3 dark:bg-primary/10">
              <span className="text-sm font-medium">Hourly Rate</span>
              <span className="font-playfair text-xl font-bold text-primary">
                {rateLabel(tutorRate(tutor))}
              </span>
            </div>
          )}

          {(tutor.subjects || []).filter(subject => Object.hasOwn(tutor.subject_rates || {}, subject)).map(subject => <p key={subject} className="text-sm">{subject}: {rateLabel(tutorRate(tutor, subject))}</p>)}
          {tutor.offers_free_intro && <p className="text-sm text-primary">Free 30-minute introduction available — one per learner and tutor.</p>}
          {/* Bio */}
          {tutor.bio && (
            <div>
              <h3 className="text-sm font-semibold flex items-center gap-1.5 mb-1.5">
                <BookOpen className="w-4 h-4 text-primary" /> About Me
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{tutor.bio}</p>
            </div>
          )}

          <Separator />

          {/* Academic Background */}
          {(tutor.institution || tutor.study_field) && (
            <div className="bg-muted/40 rounded-xl px-4 py-3 flex items-start gap-3 dark:bg-muted/20">
              <GraduationCap className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
              <div>
                {tutor.institution && <p className="text-sm font-semibold">{tutor.institution}</p>}
                {tutor.study_field && <p className="text-xs text-muted-foreground">{tutor.study_field}{tutor.study_year ? ` · ${tutor.study_year}` : ''}</p>}
              </div>
            </div>
          )}

          {/* SACE number */}
          {tutor.sace_number && (
            <div className="flex items-center gap-3 bg-green-50 border border-green-200 rounded-xl px-4 py-3 dark:bg-green-950/20 dark:border-green-800">
              <ShieldCheck className="w-5 h-5 text-green-600 flex-shrink-0 dark:text-green-400" />
              <div>
                <p className="text-xs font-semibold text-green-700 dark:text-green-400">SACE Registration Number</p>
                <p className="text-sm font-mono font-bold text-green-800 dark:text-green-300">{tutor.sace_number}</p>
              </div>
            </div>
          )}

          {/* Qualifications */}
          {qualificationsList.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold flex items-center gap-1.5 mb-2">
                <GraduationCap className="w-4 h-4 text-primary" /> Qualifications
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {qualificationsList.map((q, i) => (
                  <Badge key={i} variant="secondary" className="text-xs dark:bg-muted/30">🎓 {q}</Badge>
                ))}
              </div>
            </div>
          )}

          {/* Specializations */}
          {specializationsList.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold flex items-center gap-1.5 mb-2">
                <Sparkles className="w-4 h-4 text-primary" /> Specializations
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {specializationsList.map((s, i) => (
                  <Badge key={i} className="bg-primary/10 text-primary border-primary/20 text-xs dark:bg-primary/20">✨ {s}</Badge>
                ))}
              </div>
            </div>
          )}

          <Separator />

          {/* Subjects */}
          {tutor.subjects?.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold flex items-center gap-1.5 mb-2">
                <BookOpen className="w-4 h-4 text-primary" /> Subjects
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {tutor.subjects.map(s => (
                  <Badge key={s} variant="secondary" className="text-xs dark:bg-muted/30">{s}</Badge>
                ))}
              </div>
            </div>
          )}

          {/* Grades */}
          {tutor.grades?.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold flex items-center gap-1.5 mb-2">
                <Users className="w-4 h-4 text-primary" /> Grades Taught
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {tutor.grades.map(g => (
                  <Badge key={g} className="bg-primary/10 text-primary border-primary/20 text-xs dark:bg-primary/20">{g}</Badge>
                ))}
              </div>
            </div>
          )}

          {/* Teaching Languages */}
          {tutor.teaching_languages?.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold flex items-center gap-1.5 mb-2">
                <Globe className="w-4 h-4 text-primary" /> Teaching Languages
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {tutor.teaching_languages.map(l => (
                  <Badge key={l} className="bg-amber-100 text-amber-700 border-amber-200 text-xs dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-800">🌍 {l}</Badge>
                ))}
              </div>
            </div>
          )}

          {/* Reviews Section */}
          {loadingReviews && (
            <div className="text-center py-4">
              <Loader2 className="w-6 h-6 border-2 border-primary/20 border-t-primary rounded-full animate-spin mx-auto" />
              <p className="text-xs text-muted-foreground mt-2">Loading reviews...</p>
            </div>
          )}

          {error && !loadingReviews && (
            <div className="text-center py-4">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-xs text-muted-foreground">{error}</p>
              <Button variant="outline" size="sm" className="mt-2" onClick={loadReviews}>
                Retry
              </Button>
            </div>
          )}

          {!loadingReviews && !error && reviewSummary && (
            <>
              <Separator />
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-1.5 mb-2"><Star className="w-4 h-4 text-amber-500" /> Verified Session Ratings</h3>
                {totalReviews > 0 ? <p className="text-sm">{Number(reviewSummary.average).toFixed(1)} / 5 · {totalReviews} verified review{totalReviews === 1 ? '' : 's'}</p> : <p className="text-xs text-muted-foreground">No verified reviews yet.</p>}
                <p className="text-xs text-muted-foreground mt-1">Written learner feedback is private, not published on tutor profiles.</p>
              </div>
            </>
          )}

          {/* Action Buttons */}
          <div className="flex gap-2 pt-1">
            {tutor.user_email && (
              <a href={`mailto:${tutor.user_email}`} className="flex-1">
                <Button variant="outline" className="w-full gap-1.5 text-sm h-10">
                  <Mail className="w-4 h-4" /> Email
                </Button>
              </a>
            )}
            <Button
              variant="outline"
              className="flex-1 gap-1.5 text-sm h-10"
              onClick={() => { onClose(); onChat(tutor); }}
            >
              <MessageCircle className="w-4 h-4" /> Chat
            </Button>
            <Button
              className="flex-1 gap-1.5 text-sm h-10 bg-primary hover:bg-primary/90"
              onClick={() => { onClose(); onBook(tutor); }}
            >
              <CalendarDays className="w-4 h-4" /> Book
            </Button>
          </div>

          {/* Privacy Footer */}
          <div className="text-center border-t border-border pt-2 mt-1">
            <p className="text-[9px] text-muted-foreground flex items-center justify-center gap-1">
              <Shield className="w-3 h-3 text-green-500" />
              Your personal information is secure and private
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Add PropTypes
TutorProfileModal.propTypes = propTypes;
