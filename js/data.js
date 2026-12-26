// Everything on the site comes from here. Edit this file to add or change achievements.
// Photos: put the image in assets/photos/ and add its file name to `photosReady` below.

// Paste full profile addresses here. A link (and the Contact menu item) only shows once it has one.
export const social = {
  instagram: '',
  linkedin: '',
};

// Photo files that exist in assets/photos/, e.g. ['makex.jpg', 'fll-2023.jpg']
export const photosReady = [];

export const categories = {
  robotics: { label: 'Robotics & Making' },
  maths: { label: 'Mathematics' },
  space: { label: 'Space & Rovers' },
  innovation: { label: 'Innovation' },
  debate: { label: 'Debate' },
  schools: { label: 'Schools' },
  skills: { label: 'Toolkit' },
  languages: { label: 'Languages' },
};

// kind: 'achievement' | 'school' | 'skill' | 'language'
// award: true marks the important points (the only things shown in red).
export const items = [
  { id: 'in3labs', kind: 'achievement', cat: 'robotics', year: 2018, when: 'Grade 2 · 2018',
    title: 'Robotics classes at In3Labs', result: 'Where it started', photo: 'in3labs.jpg',
    text: 'Robotics classes at In3Labs from Grade 2. The first time building something and making it move.' },
  { id: 'olympiad', kind: 'achievement', cat: 'maths', year: 2019, when: 'Grade 3–5 · 2019–2021',
    title: 'Math Olympiad', result: 'Three years', photo: 'math-olympiad.jpg',
    text: 'Three years of olympiad mathematics, from Grade 3 to Grade 5.' },
  { id: 'microbit', kind: 'achievement', cat: 'robotics', year: 2021, when: 'Grade 5 · 2021',
    title: 'micro:bit competition', result: 'Participation award', photo: 'microbit.jpg',
    text: 'Coded and built with the BBC micro:bit in a competition, and received a participation award.' },
  { id: 'makex', kind: 'achievement', cat: 'robotics', year: 2021, when: '2021',
    title: 'MakeX', result: 'Best Presentation', award: true, photo: 'makex.jpg',
    text: 'MakeX robotics competition. Won Best Presentation for explaining the robot as clearly as it was built.' },
  { id: 'fll21', kind: 'achievement', cat: 'robotics', year: 2021, when: '2021',
    title: 'FIRST LEGO League', result: 'Participation', photo: 'fll-2021.jpg',
    text: 'First season of FIRST LEGO League: robot game, research project and team presentation.' },
  { id: 'fll23', kind: 'achievement', cat: 'robotics', year: 2023, when: '2023',
    title: 'FIRST LEGO League', result: 'Medal & certificate', award: true, photo: 'fll-2023.jpg',
    text: 'Back at FIRST LEGO League for a second season, this time coming home with a medal and a certificate.' },
  { id: 'herc24', kind: 'achievement', cat: 'space', year: 2024, when: '2024',
    title: 'NASA HERC', result: 'Competitor', photo: 'nasa-herc-2024.jpg',
    text: 'NASA Human Exploration Rover Challenge, where teams design, build and drive a human-powered rover.' },
  { id: 'herc25', kind: 'achievement', cat: 'space', year: 2025, when: '2025',
    title: 'NASA HERC', result: 'Second season', photo: 'nasa-herc-2025.jpg',
    text: 'Returned to the NASA Human Exploration Rover Challenge for a second season.' },
  { id: 'arssdc25', kind: 'achievement', cat: 'space', year: 2025, when: '2025–26',
    title: 'ARSSDC', result: 'First season', photo: 'arssdc-2025.jpg',
    text: 'First time at the Asian Regional Space Settlement Design Competition, designing a settlement for people living in space.' },
  { id: 'arssdc26', kind: 'achievement', cat: 'space', year: 2026, when: '2026 · now',
    title: 'ARSSDC Bangkok', result: 'Selected for Bangkok', award: true, now: true, photo: 'arssdc-bangkok.jpg',
    text: 'Selected to go to Bangkok with ARSSDC. In progress right now.' },
  { id: 'conrad', kind: 'achievement', cat: 'innovation', year: 2026, when: '2026 · now',
    title: 'Conrad Challenge', result: 'Competing now', now: true, photo: 'conrad-challenge.jpg',
    text: 'Competing in the Conrad Challenge, an innovation competition for students building solutions to real-world problems.' },
  { id: 'lawcon', kind: 'achievement', cat: 'debate', year: 2026, when: '2026 · now',
    title: 'LawCon', result: 'Head Adjudicator', award: true, now: true, photo: 'lawcon.jpg',
    text: 'Head Adjudicator for LawCon, leading the judging of the debates.' },

  { id: 'mayflower', kind: 'school', cat: 'schools', year: 2017, when: '2017–2022', title: 'Mayflower Primary School', result: 'Primary 1–6', text: 'Six years of primary school in Singapore.' },
  { id: 'kcpss', kind: 'school', cat: 'schools', year: 2023, when: 'Jan 2023', title: 'Kuo Chuan Presbyterian Secondary', result: 'KCPSS', text: 'Started secondary school at KCPSS at the beginning of 2023.' },
  { id: 'nps', kind: 'school', cat: 'schools', year: 2023.4, when: 'May 2023 – now', title: 'National Public School', result: 'IB Grade 11', text: 'Joined NPS (25 Scotts Road) in May 2023. Now in IB Grade 11.' },

  { id: 'fusion', kind: 'skill', cat: 'skills', title: 'Fusion 360', result: '3D CAD', text: 'Designing parts and assemblies in Fusion 360.' },
  { id: 'modelling', kind: 'skill', cat: 'skills', title: '3D modelling', result: 'Design', text: 'Turning ideas into models that can be tested, printed and built.' },
  { id: 'coding', kind: 'skill', cat: 'skills', title: 'Coding', result: 'Software', text: 'Programming robots and micro:bits, and building projects in code.' },

  { id: 'english', kind: 'language', cat: 'languages', title: 'English', result: 'First language', text: 'Primary language.' },
  { id: 'hindi', kind: 'language', cat: 'languages', title: 'हिन्दी Hindi', result: 'Grade 1–10', text: 'Studied Hindi for ten years, from Grade 1 to Grade 10.' },
  { id: 'french', kind: 'language', cat: 'languages', title: 'Français', result: 'Since Grade 11', text: 'Started French in IB Grade 11. J’apprends encore.' },
];

// Extra links that aren't obvious from category or date.
export const extraLinks = [
  ['fusion', 'herc24'], ['fusion', 'arssdc25'], ['modelling', 'fll23'], ['coding', 'microbit'],
  ['coding', 'fll21'], ['in3labs', 'mayflower'], ['fll23', 'nps'], ['lawcon', 'nps'],
  ['french', 'nps'], ['makex', 'lawcon'],
];
