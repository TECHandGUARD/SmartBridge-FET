# Learner quiz verification and CAPS safeguards

There are two different paths. Learners practise published quizzes under **Practice Quiz**. The AI generator is currently reached from the tutor **Quiz Builder**, subject to the existing permissions. This change does not expose the generator to learners or change permissions, provider settings, the database schema or live records.

## Learner practice

- Start from the learner's saved school grade and a single saved subject. Show pinned subject choices for a multi-subject profile without picking a subject arbitrarily. Learners can still choose a different grade or subject, and retry another quiz without re-entering the context.
- Match published practice by subject, grade, term and set. A missing set must not be substituted with a different subject or term.
- Existing practice selector offers Terms 2–4. Term 1 is a separate content-coverage gap to map against official subject plans; this change does not claim published Term 1 materials or add placeholder content.

## AI-generated review drafts

- A grade/subject-scoped search must retrieve an excerpt indexed as a CAPS curriculum document. Without it, there is an actionable error and no provider call. This is a fail-closed documentation requirement, not proof the indexed copy is authentic or that a question is correctly mapped.
- Every draft question must have four distinct options, a valid single answer index, an explanation, and at least one in-range CAPS reference. The exact requested question count is required. Returning a source number does not prove that it supports a claim.
- Tutors can inspect the questions alongside source titles, pages and reference numbers, and download a review draft. The AI screen does not publish or save generated questions to the quiz database. A subject teacher should verify topic, grade, term where applicable, cognitive demand, distractors, answer and explanation before reuse.
- Indexing quality and real provider behavior remain hosted checks. No live AI request or real learner data is needed for the automated tests.

## First content acceptance sample

Use Grade 10 Mathematics factorisation. Confirm that the source comes from the DBE's [FET Mathematics CAPS Grade 10 Term 1 allocation](https://www.education.gov.za/Portals/0/CD/National%20Curriculum%20Statements%20and%20Vocational/CAPS%20FET%20_%20MATHEMATICS%20_%20GR%2010-12%20_%20Web_1133.pdf#page=26). A valid five-item draft should stay within the selected skill (for example, factorising trinomials), have unique answer choices, include mathematically correct feedback, and use the cited passage. This is a representative check, not validation of every subject, grade, or generated output.

Run the same test with missing indexed evidence and with malformed provider output: both must stop without showing a publishable quiz. Repeat with each Grade 10–12 subject and its official curriculum and teaching-plan sources before making a platform-wide claim.
