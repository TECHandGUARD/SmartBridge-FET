# SmartBridge Lab — expanded catalogue review (2 January 2027)

Status: owner-supplied 34-module HTML concept reviewed; not a release or a claim of 34 working CAPS laboratories. Six original SmartBridge models are in draft PR #264. Keep the native React route, auth and release controls, deterministic model separation, visit-only evidence, and mobile-first accessible components. Do not import the prototype, its CDN scripts/fonts, or global localStorage. Use its subject wings, optional teacher guidance and unified evidence view as design direction. Retain SmartBridge's actual branding and legibility over small decorative text.

## Educational sources and gate
- DBE [FET Mathematics CAPS](https://www.education.gov.za/Portals/0/CD/National%20Curriculum%20Statements%20and%20Vocational/CAPS%20FET%20_%20MATHEMATICS%20_%20GR%2010-12%20_%20Web_1133.pdf), [Grade 12 exam guidelines](https://www.education.gov.za/Portals/0/CD/2021%20Exam%20Guidelines/Mathematics%20GR%2012%20Exam%20Guidelines%202021%20Eng.pdf): prioritize differentiation, graphs, counting/probability, statistics/regression, sequences and finance. Do not market definite integration/Riemann sums or normal distribution/z-scores as required Grade 12 CAPS; enrichment only unless a current official source establishes otherwise.
- DBE [Circular S19 of 2026](https://www.education.gov.za/Portals/0/Documents/curriculum%20docs/2027%20ATPs/S19%20OF%202026.pdf): reinforce Grade 10 Ohm's Law in Grade 11, term 2; explain internal resistance, then verify exact grade/term for quantitative internal-resistance scenarios. [Physical Sciences exam guidelines](https://www.education.gov.za/Portals/0/CD/2017%20NSC%20Exam%20Guidelines/Physical%20Sciences%20GR%2012%20Exam%20Guidelines%202017%20Eng.pdf) distinguish ohmic from non-ohmic conductors and include internal resistance.
- DBE [Life Sciences CAPS](https://www.education.gov.za/Portals/0/CD/National%20Curriculum%20Statements%20and%20Vocational/CAPS%20FET%20_%20LIFE%20SCIENCES%20_%20GR%2010-12%20Web_2636.pdf): grade progression includes cell biology, population ecology, and Grade 12 genetics, reproduction and homeostasis. No Grade 12 Life Sciences experiment in prototype. 
- Every new experiment needs grade/term/objective linked to current source, explicit model assumptions, numerical tests, visual and accessible interaction tests, educator evaluation; publish only independently verified modules. Digital practical preparation complements required physical practicals.

## 34-module intake (not implementation)
| Proposed module | Decision or required correction |
|---|---|
| Transverse waves | Existing; add controlled time and measurement, not per-frame full DOM rebuild. |
| Wave superposition | Candidate; ensure distinct pulses and signed displacement, avoid classifying zero amplitude as destructive. |
| Motion & v–t | Candidate; actual labelled v–t and position-time plots, unclipped trolley range. |
| Heating curve | Candidate; distinguish phase mixture and constant-pressure assumption; extend above boiling only if supported by model range. |
| Density/buoyancy | Verify curriculum placement; distinguish neutral buoyancy from surface floating; label approximate fluid density and units. |
| Ohm's Law | Existing flagship; keep correct series/parallel topology, signed probe measurements, open switch and constant-R fit. Ohmic resistor differs from filament lamp; real battery feature separate. |
| Refraction | Candidate; correct angle and medium geometry, critical-angle boundary. |
| Newton's second law | Candidate; distinguish static friction/rest from kinetic friction/motion; do not clamp all negative acceleration to zero. |
| Boyle's Law | Candidate; label constant temperature and amount of gas, units and pressure–volume graph. |
| Hooke's Law | Verify grade/term; model elastic range, force and extension, avoid graphical clipping. |
| Acid strength | Existing; explicit equilibrium assumptions, distinguish ionization and concentration, avoid forcing a minimum one ion in a rounded schematic. |
| Projectile motion | Validate required Grade 12 vertical projectile emphasis; label equal-height range and angled launch as enrichment if unmapped. |
| Photoelectric effect | Candidate; work function assumptions, threshold, intensity vs maximum kinetic energy, meaningful visual emission. |
| Doppler effect | Candidate; specify stationary observer and signed source motion, appropriate wavefront representation. |
| Simple pendulum | Enrichment until exact CAPS mapping; specify small-angle approximation, animate real swing. |
| Linear functions | Candidate; zero slope and zero intercept give infinitely many roots, label scales. |
| Parabolas | Existing; fix common domain and accessible direct interaction. |
| Hyperbolas | Candidate; no silently substitute a=1 for zero; split at asymptote and clip curves not values. |
| Exponential graphs | Candidate; exclude b=1 from exponential growth/decay; include a and q consistently or label limited model. |
| Linear number patterns | Candidate; show zero correctly and fixed scales. |
| Discriminant | Candidate; exclude a=0 or handle linear case explicitly; repeated root vs two distinct roots. |
| Trig waves | Candidate; grade appropriate parameters and degree axis, display midline. |
| Analytic geometry | Candidate; equal points degenerate, use equal axis scale to represent actual Euclidean geometry. |
| Compound growth/decay | Candidate; include decay, distinguish compounding period; avoid personal finance claims. |
| Circle geometry | Candidate; constrain point to appropriate arc or compute correct subtended angle; handle reflex angles. |
| Derivative & tangent | High priority Grade 12; labelled axes and derivative linkage. |
| Logarithmic functions | Candidate; equal axis scales for inverse reflection, positive domain, permitted base. |
| Riemann sum | Enrichment only; use CAPS Grade 12 probability/counting or optimisation in core instead. |
| Normal distribution | Enrichment only; use CAPS statistics/regression in core instead. |
| Arithmetic/geometric series | Candidate; include both series and limiting cases, no misleading infinite sum at r=1. |
| Diffusion | Existing; expectation vs actual stochastic motion explicit, same species colour and conservation. |
| Population growth | Existing; model assumptions, capacity and time axes. |
| Enzyme activity | Candidate; illustrative activity curve not measured data; temperature/history-dependent denaturation, avoid blanket irreversible threshold. |
| Cognitive Lab | Optional reasoning activities, not a verified experiment count; fix bulb simplification, string conditions, and grade filter for range 10–12. |

## Implementation order
1. Finish one flagship with scientifically valid instruments, accessible direct manipulation, play/pause where warranted, teacher review and phone QA.
2. Reuse the shared lab shell and add subject wings, grade/term filtering, concise teacher guide (objective, misconception, investigation), evidence view with accurate trial context.
3. Expand in small, source-mapped batches, beginning with missing core curriculum: maths functions/graphs and data/probability, physical sciences mechanics and electricity, Grade 12 Life Sciences genetics and homeostasis. Avoid arbitrary per-grade parity or claiming complete syllabus coverage. Enrichment clearly separate.
4. Keep shared school devices safe. Account-scoped opt-in durable storage, schema validation, safe rendering/CSV escaping, deletion/logout cleanup and honest save errors before any persistence. Offline cache only static resources; do not cache private learner data. 
5. Continue platform security and store readiness in parallel with bounded lab work. R0, review branches only; no production or payment changes.
