import type {APIRoute} from 'astro'
import {editions} from '../publication/edition.ts'
import {url} from '../site/links.ts'
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export const GET:APIRoute=({site})=>{
 const g=editions.en
 const items=g.articles.map(a=>{
  const link=new URL(url('en','read/'+a.id+'/'),site).href
  return '<item><title>'+escape(a.title)+'</title><description>'+escape(a.summary??'')+'</description><link>'+link+'</link><guid>'+link+'</guid><pubDate>'+new Date(a.date).toUTCString()+'</pubDate></item>'
 })
 return new Response('<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>'+escape(g.name)+'</title><link>'+new URL(url('en'),site).href+'</link><description>'+escape(g.name)+'</description>'+items.join('')+'</channel></rss>',{headers:{'Content-Type':'application/rss+xml'}})
}
