import {titleSimilarity} from './article-quality.mjs';

// Current稿件 and actually registered public titles belonging to the same brand.
export function titleHistory(s,brandId,{excludeArticleId=null}={}){
 const articles=s.all('SELECT v.title FROM articles a JOIN article_versions v ON v.article_id=a.id AND v.version=a.current_version WHERE a.brand_id=? AND (? IS NULL OR a.id<>?) ORDER BY v.created_at DESC',brandId,excludeArticleId,excludeArticleId);
 const published=s.all("SELECT title FROM published_urls WHERE brand_id=? AND title<>'' AND (? IS NULL OR article_id IS NULL OR article_id<>?) ORDER BY published_at DESC",brandId,excludeArticleId,excludeArticleId);
 return [...new Set([...articles,...published].map(row=>row.title).filter(Boolean))];
}
export function writingTitleHistory(s,brandId,question,options){
 const titles=titleHistory(s,brandId,options);
 const related=titles.map(title=>({title,similarity:titleSimilarity(title,question)})).sort((a,b)=>b.similarity-a.similarity).slice(0,80).map(row=>row.title);
 return [...new Set([...related,...titles.slice(0,20)])];
}
