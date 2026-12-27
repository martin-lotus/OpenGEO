// SQLite table rebuild is needed only for old research.opportunity_id NOT NULL.
// Editorial research has no monitoring answer; never synthesize an opportunity.
export function migrateEditorialResearch(db){
 const column=db.prepare('PRAGMA table_info(research)').all().find(c=>c.name==='opportunity_id');
 if(!column?.notnull)return;
 db.exec('PRAGMA foreign_keys=OFF');let begun=false;
 try{
  db.exec('BEGIN IMMEDIATE');begun=true;
  db.exec(`CREATE TABLE research_editorial_migration(id TEXT PRIMARY KEY,opportunity_id TEXT UNIQUE REFERENCES opportunities(id),summary TEXT NOT NULL,outline TEXT NOT NULL,materials TEXT NOT NULL,missing TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
   INSERT INTO research_editorial_migration SELECT * FROM research;
   DROP TABLE research;
   ALTER TABLE research_editorial_migration RENAME TO research;`);
  if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Editorial migration foreign key check failed');
  db.exec('COMMIT');begun=false;
 }catch(e){if(begun)db.exec('ROLLBACK');throw e;}
 finally{db.exec('PRAGMA foreign_keys=ON');}
}
