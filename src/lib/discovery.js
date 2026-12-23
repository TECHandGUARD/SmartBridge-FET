export const origin = 'https://www.smartbridge-fet.co.za';

export function publicPages(packs) {
  const pages = new Map([
    ['/learn', ['Grade 10–12 Study Guides for South Africa', 'Explore free study guides, visual examples and practice questions for South African learners in Grades 10–12.']],
    ['/find-tutors', ['Find a Tutor for Grades 10–12', 'Explore public tutor profiles and search by subject on SmartBridge FET.']],
  ]);
  for (const p of packs) {
    if (!/^[a-z0-9-]+$/.test(p.id)) throw new Error('Invalid public guide path');
    const path = '/study-packs/' + p.id;
    if (pages.has(path)) throw new Error('Duplicate public guide');
    pages.set(path, [`Grade ${p.grade} ${p.subject} | ${p.title}`, p.goals.join('. ')]);
  }
  return pages;
}

export function metadata(pages, path) {
  const page = pages.get(path);
  if (!page) return null;
  const url = origin + path;
  const title = page[0] + ' | SmartBridge FET';
  const description = page[1];
  const site = {'@type':'WebSite', name:'SmartBridge FET', url:origin + '/',
    publisher:{'@type':'Organization',name:'Tech & Guard',url:'https://www.techandguard.co.za/'}};
  return { title, description, url, schema: {
    '@context':'https://schema.org',
    '@type':path.startsWith('/study-packs/') ? 'LearningResource' : 'CollectionPage',
    name:page[0], url, description, isPartOf:site
  }};
}
