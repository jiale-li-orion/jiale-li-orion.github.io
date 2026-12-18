import {editions} from '../publication/edition.ts'
import {buildTarget} from '../contracts/workspace.mjs'
export const getStaticPaths=()=>buildTarget().catalog?[{params:{index:'entries'}}]:[]
export const GET=()=>Response.json(editions.en.articles.map((a,i)=>({path:'read/'+a.id,title:a.title,titleZh:editions.zh.articles[i].title})))
