// Small, source-mapped pilot. Original SmartBridge activities; external sims are linked, not copied.
export const CAPS_PHYSICAL_SCIENCES_URL = 'https://www.education.gov.za/Portals/0/CD/National%20Curriculum%20Statements%20and%20Vocational/CAPS%20FET%20%20PHYSICAL%20SCIENCE%20WEB.pdf';
export const CAPS_LIFE_SCIENCES_URL='https://www.education.gov.za/Portals/0/CD/National%20Curriculum%20Statements%20and%20Vocational/CAPS%20FET%20_%20LIFE%20SCIENCES%20_%20GR%2010-12%20Web_2636.pdf?ver=2015-01-27-154429-123';
export const CAPS_MATHEMATICS_URL='https://www.education.gov.za/Portals/0/CD/National%20Curriculum%20Statements%20and%20Vocational/CAPS%20FET%20_%20MATHEMATICS%20_%20GR%2010-12%20_%20Web_1133.pdf?ver=2015-01-27-154314-253';
export const PHET_LICENSE_URL = 'https://phet.colorado.edu/en/licensing';
export const LAB_LIMITATION = 'These activities support learning and preparation. They do not replace prescribed physical practical work or formal school-based assessments. Follow your teacher’s instructions and current school assessment plan.';
export const STEM_ACTIVITIES = Object.freeze([
  {
    id: 'grade-10-transverse-waves', grade: 10, subject: 'Physical Sciences', title: 'Explore transverse waves',
    topic: 'Waves, sound and light: transverse waves', capsPage: 27, minutes: 20,
    simulation: 'Wave on a String', url: 'https://phet.colorado.edu/en/simulations/wave-on-a-string',
    goal: 'Identify amplitude and wavelength, then connect frequency, period and wave speed.',
    context: 'A class can share one screen: one learner operates the wave, another sketches it, and a third explains the changes.',
    steps: ['In the original model, set wave speed to 3 m/s and frequency to 2 Hz. Predict, reveal the wavelength and sketch a snapshot with crest, trough, amplitude and wavelength.', 'Keep speed and frequency fixed and change amplitude only. Compare the wave shape; record the settings and model values.', 'Hold speed and amplitude fixed. Increase frequency to 4 Hz, reveal the wavelength and compare the spacing of crests. Record and explain the change.'],
    record: 'Record at least three trials: frequency setting | amplitude setting | wavelength observation. Keep tension constant. If measuring, write the units shown by the simulation.',
    questions: ['A wave has frequency 2 Hz and wavelength 1.5 m. Find its speed and period.', 'At constant wave speed, what happens to wavelength when frequency doubles?'],
    answers: ['v = f × wavelength = 3 m/s; period = 1/f = 0.5 s.', 'Wavelength halves because v = f × wavelength.'],
    paper: 'Draw two waves with the same wavelength and different amplitudes. Then draw two waves with the same amplitude and different wavelengths. Use the supplied 2 Hz and 1.5 m values for the calculation; do not label these as measured results.',
  },
  {
    id: 'grade-11-ohms-law', grade: 11, subject: 'Physical Sciences', title: 'Investigate Ohm’s law',
    topic: 'Electricity and magnetism: electric circuits', capsPage: 88, minutes: 25,
    simulation: 'Ohm’s Law', url: 'https://phet.colorado.edu/en/simulations/ohms-law',
    goal: 'Investigate the relationship between potential difference, current and resistance in an ideal ohmic conductor.',
    context: 'Use a simple model to discuss battery-powered lighting. Real lamps and batteries may behave differently from the ideal model.',
    steps: ['Select one resistor in the original circuit model, set it to 500 ohms and choose 2 V, 4 V and 6 V. Predict the current before revealing and recording each trial.', 'Convert current from mA to A where needed and calculate V/I. Compare the generated current-versus-voltage graph for these same resistance settings.', 'Hold voltage constant and increase resistance. Then compare two identical resistors in series and parallel. Predict first and explain how total resistance changes current.'],
    record: 'Table headings: voltage (V) | current (mA) | current (A) | V/I (ohms). State which variable you changed and which you kept constant.',
    questions: ['An ideal resistor has 6 V across it and a current of 0.012 A. Calculate its resistance.', 'Why must temperature remain constant when testing Ohm’s law on a real conductor?'],
    answers: ['R = V/I = 6/0.012 = 500 ohms.', 'Changing temperature can change resistance, so the test would no longer isolate the voltage-current relationship.'],
    paper: 'Use this supplied ideal data instead of a simulation: 2 V → 4 mA, 4 V → 8 mA, 6 V → 12 mA. Convert units, calculate resistance and sketch the graph. Label these as supplied model values, not experimental measurements.',
  },
  {
    id: 'grade-12-acid-strength', grade: 12, subject: 'Physical Sciences', title: 'Acid strength and concentration',
    topic: 'Chemical change: acids and bases', capsPage: 127, minutes: 25,
    simulation: 'Acid-Base Solutions', url: 'https://phet.colorado.edu/en/simulations/acid-base-solutions',
    goal: 'Distinguish the strength of an acid from its concentration using particle models and pH.',
    context: 'Explore substances virtually. Do not taste, mix or handle household cleaners or acids as part of this activity.',
    steps: ['In the original model, choose a strong acid at a fixed concentration. Predict and reveal the pH and model ionisation. Repeat with the weak acid at the same concentration.', 'Keep acid strength fixed. Change concentration and record the model pH and expected ionisation for three settings.', 'Explain which comparison tested strength and which tested concentration. Use the generated model evidence and distinguish it from a measured laboratory result.'],
    record: 'Table headings: strength setting | concentration (mol/L) | pH | particle observations. Change one variable at a time.',
    questions: ['Is a concentrated acid always a strong acid? Explain.', 'What generally happens to the pH of an acidic solution when it is diluted with water?'],
    answers: ['No. Concentration describes solute amount per volume; strength concerns the extent of ionisation in water.', 'Its pH increases towards neutral as the hydronium ion concentration decreases.'],
    paper: 'Explain why strong/dilute and weak/concentrated describe different properties. Sketch a particle model for each and answer the questions. This is a conceptual task, not a titration or a formal practical.',
  },
  {
    id:'grade-10-diffusion',grade:10,subject:'Life Sciences',title:'Explore diffusion',
    topic:'Cells: movement across membranes and diffusion',capsPage:25,sourceURL:CAPS_LIFE_SCIENCES_URL+'#page=30',minutes:20,simulation:'SmartBridge two-region diffusion model',url:null,
    goal:'Explain how random movement leads to net movement down a concentration gradient and why dynamic balance is not the same as particles stopping.',
    context:'Compare the conceptual behaviour of particles in two equal regions; do not treat this virtual model as a cell membrane experiment.',
    steps:['Choose a high starting concentration on the left and the same exchange rate for both directions. Predict the direction of net movement.','Reveal the model, record the two regions and compare expected movement in both directions. Increase the number of steps while keeping the initial distribution fixed.','Reverse the starting concentrations and compare the direction of net movement. Repeat at equal concentrations. Explain why expected movement continues in both directions but the net change is zero.'],
    record:'Record initial particle distribution, exchange fraction, number of model steps, final totals and net movement. Label these as expected model values, not measured data.',
    questions:['What determines the direction of net movement in this conceptual model?', 'When concentrations become equal, what happens to movement in each direction?'],
    answers:['There is a net transfer from the region with greater concentration to the region with lower concentration.','Particles continue moving randomly in both directions; there is no expected net transfer.'],
    paper:'Sketch two equal-volume regions with 80 dots on the left and 20 on the right. Draw arrows in both directions, with a larger net arrow from left to right. After several conceptual steps, sketch a more balanced distribution. Label the drawings as qualitative model predictions.'
  },
  {
    id:'grade-11-population-growth',grade:11,subject:'Life Sciences',title:'Investigate population growth',
    topic:'Population ecology: limiting factors, carrying capacity and growth curves',capsPage:49,sourceURL:CAPS_LIFE_SCIENCES_URL+'#page=54',minutes:25,simulation:'SmartBridge population expectation model',url:null,
    goal:'Compare geometric and logistic growth and explain how limiting factors affect population size.',
    context:'Compare two hypothetical populations with the same starting size. Do not treat the model as a forecast for a real species or site.',
    steps:['Choose starting population and growth rate. Predict the difference between growth with and without resource limits.','Reveal the curves and compare the values after several steps while keeping both starting settings fixed.','Change carrying capacity and explain how the limited curve changes. Record evidence from at least two model trials.'],
    record:'Trial table: starting population, growth fraction per step, carrying capacity, number of steps and final expected population in both models. Label all values as model expectations.',
    questions:['Why does the resource-limited curve flatten as the population approaches carrying capacity?', 'Why can a real population change differently from these curves?'],
    answers:['Limiting resources reduce the rate of increase as the population grows.','Real populations are affected by changing resources, birth and death rates, migration and other environmental factors.'],
    paper:'Sketch one rising geometric curve and one S-shaped logistic curve with a horizontal carrying-capacity line. Label the axes and identify where growth slows. These are conceptual sketches, not field measurements.'
  },
  {
    id:'grade-10-quadratic-graphs',grade:10,subject:'Mathematics',title:'Explore parabolas',
    topic:'Functions: effects of a and q on y = ax² + q',sourceURL:CAPS_MATHEMATICS_URL,minutes:20,simulation:'SmartBridge quadratic graph model',url:null,
    goal:'Connect an equation, graph and table of values to explain a parabola.',
    context:'Use a shared phone or projector to predict a change in the curve and check it together.',
    steps:['Start with a = 1 and q = 0. Record the turning point.','Keep a fixed and vary q. Compare the position of the curve.','Keep q fixed and compare positive and negative a. Record the direction, range and intercepts.'],
    record:'Record a, q, turning point, direction and real x-intercepts. Explain each change in words.',
    questions:['For y = x² − 4, find the x-intercepts.','What happens to the shape and direction when a changes from 1 to −1 and q is unchanged?'],
    answers:['x = −2 or x = 2.','The opening changes from upward to downward while the turning point stays fixed.'],
    paper:'Calculate y at x = −2, −1, 0, 1 and 2 for y = x² − 4. Plot the points and sketch the curve.'
  },
]);

export function filterStemActivities(grade, query = '', activities = STEM_ACTIVITIES,subject='all') {
  const needle = query.trim().toLowerCase();
  return activities.filter(activity => (grade === 'all' || activity.grade === Number(grade)) && (subject==='all'||activity.subject===subject) &&
    `${activity.title} ${activity.topic} ${activity.subject}`.toLowerCase().includes(needle));
}

export function isPilotSimulationUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'phet.colorado.edu' && !parsed.username && !parsed.password &&
      !parsed.port && STEM_ACTIVITIES.some(activity => activity.url === url);
  } catch { return false; }
}

export function buildLabWorksheet(activity, notes = '', classroom = false, generatedModelTrials = '') {
  return [
    'SmartBridge FET • SmartBridge Lab', `Grade ${activity.grade} • ${activity.subject}`, activity.title,
    `CAPS topic: ${activity.topic}${activity.capsPage?' (printed CAPS p. '+activity.capsPage+')':''}`, `Aim: ${activity.goal}`,
    classroom ? 'Classroom mode: predict together, rotate operator/recorder/reporter roles and discuss evidence. One screen is enough.' : 'Independent activity: predict, investigate, record and explain.',
    'INVESTIGATE', ...activity.steps.map((step, index) => `${index + 1}. ${step}`), 'RECORD', activity.record,
    'QUESTIONS', ...activity.questions.map((question, index) => `${index + 1}. ${question}\nAnswer: __________________________`),
    'WITHOUT THE SIMULATION', activity.paper, ...(generatedModelTrials?['ORIGINAL SMARTBRIDGE MODEL TRIALS',generatedModelTrials]:[]), 'MY NOTES', notes || '__________________________',
    'Sources',  `DBE CAPS: ${activity.sourceURL||CAPS_PHYSICAL_SCIENCES_URL}`, ...(activity.url?[`PhET Interactive Simulations, University of Colorado Boulder: ${activity.url}`,`PhET licensing: ${PHET_LICENSE_URL}`]:['Original SmartBridge conceptual model; no external simulation required.']), 'Activity questions written by SmartBridge FET; no DBE or PhET endorsement implied.', LAB_LIMITATION,
  ].join('\n\n');
}
