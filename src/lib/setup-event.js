// Local event only. Do not attach account details, a URL or a session ID.
export function reportSetup(role, target = window) {
  if (role === 'student') target.dispatchEvent(new Event('sb:learner-setup-complete'));
  if (role === 'sace_tutor' || role === 'student_tutor') target.dispatchEvent(new Event('sb:tutor-setup-complete'));
}
