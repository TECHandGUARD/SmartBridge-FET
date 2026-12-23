import fs from 'node:fs';
import {origin, publicPages, metadata} from '../src/lib/discovery.js';

const pages = publicPages(JSON.parse(fs.readFileSync('src/data/study-packs.json','utf8')));
const shell = fs.readFileSync('dist/index.html','utf8');
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const links = [...pages.keys()].map(path => '<li><a href="'+path+'">'+escape(pages.get(path)[0])+'</a></li>').join('');
for (const [path, [name]] of pages) {
  const {url,title,description,schema} = metadata(pages,path);
  const tags = [
    '<title>'+escape(title)+'</title>',
    '<link rel="canonical" href="'+url+'">',
    '<meta name="description" content="'+escape(description)+'">',
    '<meta property="og:url" content="'+url+'">',
    '<meta property="og:title" content="'+escape(title)+'">',
    '<meta property="og:description" content="'+escape(description)+'">',
    '<meta name="twitter:title" content="'+escape(title)+'">',
    '<meta name="twitter:description" content="'+escape(description)+'">',
    '<script id="discovery" type="application/ld+json">'+JSON.stringify(schema).replaceAll('<','\\u003c')+'</script>'
  ];
  const html = shell.replace(/<title>.*?<\/title>|<meta (?:name="(?:description|twitter:title|twitter:description)"|property="og:(?:url|title|description)") [^>]*>/g,'')
    .replace('</head>', () => tags.join('\n')+'</head>')
    .replace('<div id="root"></div>', () => '<div id="root"><main><h1>'+escape(name)+'</h1><p>'+escape(description)+'</p>'+
      (path==='/learn' ? '<ul>'+links+'</ul>' : '<a href="/learn">Explore study guides</a>')+'</main></div>');
  fs.mkdirSync('dist'+path,{recursive:true});
  fs.writeFileSync('dist'+path+'/index.html',html);
}
fs.writeFileSync('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
  [...pages.keys()].map(path => '  <url><loc>'+origin+path+'</loc></url>').join('\n')+'\n</urlset>\n');
// Amplify's SPA rewrite can intercept .xml, but passes .txt through.
fs.writeFileSync('dist/sitemap.txt',[...pages.keys()].map(path => origin+path).join('\n')+'\n');
fs.writeFileSync('dist/robots.txt','User-agent: *\nAllow: /\nSitemap: '+origin+'/sitemap.txt\n');
