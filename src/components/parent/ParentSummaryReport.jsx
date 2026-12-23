import { Link } from 'react-router-dom';
import { BarChart2, ArrowRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ParentSummaryReport() {
  return <Card className="border-border">
    <CardHeader className="pb-3">
      <CardTitle className="text-lg font-playfair flex items-center gap-2">
        <BarChart2 className="w-5 h-5 text-primary" /> Learner Progress Report
      </CardTitle>
    </CardHeader>
    <CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">Review activity, practice quiz results and tutoring history for learners who have approved your access. Download the learning activity snapshot from the same workspace.</p>
      <Link to="/parent-dashboard?section=progress" className="inline-flex min-h-11 items-center gap-2 rounded-md px-4 py-2 bg-primary text-primary-foreground font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Open linked learner reports <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </Link>
    </CardContent>
  </Card>;
}
