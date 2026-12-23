import {useEffect} from 'react';
import {useLocation} from 'react-router-dom';
import packs from '@/data/study-packs.json';
import {publicPages,metadata} from '@/lib/discovery';

const pages = publicPages(packs);
export default function PublicMetadata() {
  const {pathname} = useLocation();
  useEffect(() => {
    const page = metadata(pages, pathname.replace(/\/$/, ''));
    const title = page?.title ?? 'SmartBridge FET';
    const description = page?.description ?? 'South African learning support for Grades 10–12.';
    document.title = title;
    function set(selector, tag, attributes, json) {
      const element = document.head.querySelector(selector) || document.createElement(tag);
      for (const [key,value] of Object.entries(attributes)) element.setAttribute(key,value);
      if (json) element.textContent = JSON.stringify(json).replaceAll('<','\\u003c');
      if (!element.isConnected) document.head.append(element);
    }
    function meta(key,content) {
      const attr = key.startsWith('og:') ? 'property' : 'name';
      set('meta['+attr+'="'+key+'"]','meta',{[attr]:key,content});
    }
    const editorial = /^\/(news(\/[a-z0-9-]+)?|privacy|terms|about-tech-guard|account-deletion)\/?$/.test(pathname);
    meta('robots',page || editorial ? 'index, follow' : 'noindex, nofollow');
    meta('description',description);
    for (const prefix of ['og:', 'twitter:']) {
      meta(prefix+'title',title);
      meta(prefix+'description',description);
    }
    if (page) {
      meta('og:url',page.url);
      set('link[rel="canonical"]','link',{rel:'canonical',href:page.url});
      set('script#discovery','script',{id:'discovery',type:'application/ld+json'},page.schema);
    } else {
      document.head.querySelectorAll('link[rel="canonical"],meta[property="og:url"],script#discovery').forEach(el=>el.remove());
    }
  },[pathname]);
  return null;
}
