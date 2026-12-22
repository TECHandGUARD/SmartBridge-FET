const normalize = value => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const normalizeGrade = value => normalize(value).replace(/^grade\s*/, '');

export function filterPublicTutors(tutors, { query = '', grade = '', subject = '' } = {}) {
  const term = normalize(query);
  return tutors.filter(tutor => {
    const subjects = (tutor.subjects ?? []).map(normalize);
    const grades = (tutor.grades ?? []).map(normalizeGrade);
    return (!subject || subjects.includes(normalize(subject))) &&
      (!grade || grades.includes(normalizeGrade(grade))) &&
      (!term || normalize(tutor.full_name).includes(term) || subjects.some(name => name.includes(term)));
  });
}
