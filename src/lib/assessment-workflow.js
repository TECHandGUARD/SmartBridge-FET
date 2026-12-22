export function assessmentNextStep(assessment, submissions) {
  const waiting = submissions.filter(row => row.assessment_id === assessment.id && row.status === 'submitted').length;
  if (waiting) return waiting === 1 ? '1 submission needs feedback.' : `${waiting} submissions need feedback.`;
  if (assessment.status === 'draft') {
    if (assessment.moderation_status === 'approved') return 'Approved. Publish when you are ready for the learner to see it.';
    if (assessment.moderation_status === 'rejected') return 'Not approved. Read the moderator’s note before requesting another review.';
    return 'Waiting for admin review. The learner cannot see this draft.';
  }
  if (assessment.status === 'published') return 'Published. Check here for learner submissions.';
  return '';
}
