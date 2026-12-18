import type {APIRoute} from 'astro'
import {pages} from '../publication/edition.ts'
import {url} from '../site/links.ts'
export const GET:APIRoute=({site})=>new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+pages.map(p=>'<url><loc>'+new URL(url(p.locale,p.path),site).href+'</loc></url>').join('')+'</urlset>',{headers:{'Content-Type':'application/xml'}})
