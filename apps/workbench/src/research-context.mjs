import * as C from './core.mjs';
const {row,need}=C;
export function researchContext(s,researchId){
 const research=row(s,'research',researchId);
 if(research.opportunity_id){const o=row(s,'opportunities',research.opportunity_id),q=s.get('SELECT * FROM question_versions WHERE question_id=? AND version=?',o.question_id,o.question_version);return {research,brand_id:o.brand_id,title:o.title,question:q.text,question_id:o.question_id,question_version:o.question_version,gap:o.gap,answer_id:o.answer_id,baseline:'monitor',genre:null};}
 const imported=s.get('SELECT * FROM editorial_requests WHERE research_id=?',researchId);if(imported)return {research,brand_id:imported.brand_id,title:research.summary,question:research.summary,question_id:null,question_version:null,gap:research.missing,answer_id:null,baseline:'none',genre:null};
 const b=s.get('SELECT b.* FROM research_briefs r JOIN content_briefs b ON b.id=r.brief_id WHERE r.research_id=?',researchId);need(b,'创作简报缺失',409);return {research,brand_id:b.brand_id,title:b.question_snapshot,question:b.question_snapshot,question_id:b.question_id,question_version:b.question_version,gap:b.intent,answer_id:null,baseline:'none',genre:b.genre,brief_id:b.id};
}
