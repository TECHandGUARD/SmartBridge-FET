import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Bookmark, Trash2, BookOpen, Loader2, Shield, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SUBJECTS } from '@/lib/subjects';
import { toast } from 'sonner';

// ============================================================
// Configuration (Soft-coded for admin control)
// ============================================================

const appName = import.meta.env.VITE_APP_NAME || 'SmartBridge FET';

// ============================================================
// Main Component
// ============================================================

export default function ResourceBookmarks({ user }) {
  const [bookmarks, setBookmarks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [removing,setRemoving]=useState(null);

  // ============================================================
  // Load Bookmarks
  // ============================================================

  const loadBookmarks = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { data, error: queryError } = await supabase
        .from('resource_bookmarks')
        .select('id,resource_id,resource_uuid,resource_title,subject,grade,created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (queryError) throw queryError;
      setBookmarks(data || []);
    } catch (err) {
      console.error('Error loading bookmarks:', err);
      setError('Failed to load bookmarks');
      toast.error('Failed to load bookmarks');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadBookmarks();
  }, [loadBookmarks]);

  // ============================================================
  // Remove Bookmark
  // ============================================================

  const removeBookmark = async (id) => {
    if(removing || !user?.id)return;
    setRemoving(id);
    try {
      const { data, error: deleteError }=await supabase.from('resource_bookmarks').delete().eq('id',id).eq('user_id',user.id).select('id');
      if(deleteError||data?.length!==1)throw new Error('Bookmark could not be removed');
      setBookmarks(prev=>prev.filter(b=>b.id!==id));toast.success('Bookmark removed');
    } catch(err){console.error('Error removing bookmark:',err);toast.error('Failed to remove bookmark. Please retry.');}
    finally{setRemoving(null);}
  };

  // ============================================================
  // Loading State
  // ============================================================

  if (loading) {
    return (
      <Card className="border-border">
        <CardContent className="flex justify-center py-8">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }

  // ============================================================
  // Render
  // ============================================================

  return (
    <Card className="border-border">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-playfair flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-primary fill-primary" /> Saved Resources
            <Badge variant="outline" className="text-xs ml-auto">{bookmarks.length}</Badge>
          </CardTitle>
          <Badge variant="outline" className="text-[9px] text-muted-foreground flex items-center gap-1">
            <Shield className="w-3 h-3 text-green-500" /> Private
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          Resources you've saved for quick access.
        </p>
      </CardHeader>

      <CardContent>
        {/* Error Display */}
        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2 dark:bg-red-950/20 dark:border-red-800">
            <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
            <button
              onClick={loadBookmarks}
              className="ml-auto text-primary hover:underline text-xs font-medium"
            >
              Retry
            </button>
          </div>
        )}

        {error && bookmarks.length===0 ? null : bookmarks.length === 0 ? (
          <div className="text-center py-8">
            <Bookmark className="w-10 h-10 text-muted-foreground mx-auto mb-2 opacity-40" />
            <p className="text-sm text-muted-foreground">No saved resources yet.</p>
            <p className="text-xs text-muted-foreground mt-1">
              Bookmark resources you want to revisit later.
            </p>
            <Link to="/resources-library">
              <Button size="sm" variant="outline" className="mt-3 text-xs gap-1">
                <BookOpen className="w-3 h-3" /> Browse Resources
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-1.5 max-h-[400px] overflow-y-auto pr-1">
            {bookmarks.map(b => {
              const sub = SUBJECTS.find(s => s.name === b.subject);
              const target=b.resource_uuid||b.resource_id;
              const canOpen=typeof target==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target);
              return (
                <div key={b.id} className="flex items-center gap-2 p-2.5 rounded-xl bg-muted/40 hover:bg-muted transition-colors group">
                  <span className="text-base flex-shrink-0">{sub?.icon || '📄'}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium break-words">{b.resource_title || 'Resource'}</p>
                    {canOpen?<Link className="text-xs font-medium text-primary underline" to={'/search?resource='+encodeURIComponent(target)}>Open saved resource</Link>:<Link className="text-xs font-medium text-primary underline" to="/resources-library">Find resource in library</Link>}
                    <div className="flex items-center gap-2">
                      {(b.subject || b.grade) && (
                        <p className="text-xs text-muted-foreground">
                          {b.subject}{b.grade ? ` • ${b.grade}` : ''}
                        </p>
                      )}
                      {b.created_at && (
                        <span className="text-[10px] text-muted-foreground">
                          Saved {new Date(b.created_at).toLocaleDateString('en-ZA')}
                        </span>
                      )}
                    </div>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-10 w-10 text-muted-foreground hover:text-destructive hover:bg-red-50 dark:hover:bg-red-950/20 transition-all"
                    onClick={() => removeBookmark(b.id)}
                    aria-label={`Remove bookmark ${b.resource_title||"Resource"}`}
                    disabled={removing!==null}
                    title="Remove bookmark"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
